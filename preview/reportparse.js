// ResetParse (3.26): turns the lines of a lab report (from a photo read on the phone, or a PDF's text) into results,
// with fixed rules only: no AI. The person checks every value on the review screen before anything is saved.
//   parse(lines, { conf }) → { date, lab, tests:[{ key, name, value, unit, low, high, doubt? }], count, doubtful }
// lines: array of strings, or of { text, conf } (conf = how sure the phone was of the line, 0 to 100).
// Test names are matched with ResetRules.keyFor (so "S.G.P.T" is ALT and look-alikes such as MCHC are ignored).
// A value is marked doubtful (`doubt`) when the phone was unsure of it, its unit isn't known, or it is far outside
// what a person's result can be (a missed decimal point, for example), so the review screen can ask to check it.
(function () {
  const R = () => window.ResetRules;   // rules.js loads first (in node: set window and require it before this file)

  const VAL_CONF = 85;   // below this the phone wasn't sure of a number
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  // units the app's conversions know, as they are printed (case doesn't matter); µ is often read as u or p
  const UNIT = /^(?:mg\/dl|g\/dl|gm\/dl|gms\/dl|gm%|g%|mg%|ng\/ml|pg\/ml|[µuμ]g\/dl|mcg\/dl|mmol\/l|mmol\/mol|[µuμ]mol\/l|nmol\/l|pmol\/l|mg\/l|ng\/l|[µuμ]g\/l|u\/l|iu\/l|[µuμp]iu\/ml|[µuμp]u\/ml|miu\/l|mu\/l|mm\/hr|mm\/h|mm\/1st ?hr|mm\/1hr|ml\/min(?:\/1\.73 ?m(?:2|²|\^2))?|%)$/i;
  const FLAG = /^(?:h|l|high|low|\*|\*h|\*l|\(h\)|\(l\)|↑|↓)$/i;
  // how far a result can plausibly be, in the app's units: outside this the number was most likely misread
  const SANE = { vitd: [2, 200], b12: [50, 4000], hba1c: [3, 20], glucose: [20, 700], chol: [40, 700], hdl: [5, 150], ldl: [5, 500], tg: [10, 5000],
    alt: [1, 3000], ast: [1, 3000], ggt: [1, 3000], crp: [0, 400], esr: [0, 160], calcium: [3, 18], phosphorus: [0.5, 15], tsh: [0.001, 200],
    creatinine: [0.1, 25], egfr: [2, 200], uric: [0.5, 25], hb: [3, 25], iron: [5, 600], ferritin: [1, 10000] };

  // "1O.5" → "10.5", "l3.5" → "13.5" (letters the phone mixes up with digits, only inside a number)
  function fixNum(t) {
    if (/\d/.test(t) && /^[<>≤≥=]*[\dOoIl|]+(?:[.,][\dOoIl|]+)?$/.test(t)) t = t.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1");
    return t;
  }
  // a number on its own (with < or > before it): returns { v, cmp } or null; "1,020" is 1020, "5,6" is 5.6
  function value(t) {
    const m = /^([<>≤≥]=?)?(\d{1,5}(?:[.,]\d+)?)$/.exec(fixNum(t)); if (!m) return null;
    const s = /,\d{3}$/.test(m[2]) ? m[2].replace(",", "") : m[2].replace(",", ".");
    const v = Number(s); return isFinite(v) ? { v, cmp: m[1] || "" } : null;
  }
  // the phone reads I as l or 1 in units: "plU/mL", "lU/L"
  const unitFix = t => t.replace(/[.,;:)]+$/, "").replace(/^\(/, "").replace(/^([µuμp]?)[l1|]U/, "$1IU");
  const isUnit = t => UNIT.test(unitFix(t));
  function unitText(t) {
    t = unitFix(t);
    return t.replace(/^[pu]iu/i, "µIU").replace(/^[pu]u\/ml/i, "µU/mL").replace(/^u(g|mol)/i, "µ$1").replace(/^gms?\/dl$/i, "g/dL").replace(/\/dl$/i, "/dL").replace(/\/ml$/i, "/mL")
      .replace(/^mg\/dL$/, "mg/dL").replace(/^iu\/l$/i, "IU/L").replace(/^u\/l$/i, "U/L").replace(/mmol\/l$/i, "mmol/L").replace(/mol\/l$/i, "mol/L").replace(/^mg\/l$/i, "mg/L").replace(/^ng\/l$/i, "ng/L")
      .replace(/^mm\/hr$/i, "mm/hr").replace(/^ml\/min/i, "mL/min");
  }
  function norm(s) {
    return String(s || "").replace(/[–—−]/g, "-").replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/\s*-\s*/g, " - ")
      .replace(/([<>]=?)\s+(?=\d)/g, "$1").replace(/\s+/g, " ").trim();
  }
  // the healthy range written after the value: "13.0 - 17.0", "13 to 17", "< 200", "Up to 45", "> 40", "Desirable: <200"
  function range(s) {
    s = " " + s.replace(/([<>]=?)(\d)/g, "$1 $2") + " ";
    let m = /\s(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s/i.exec(s);
    const lt = /(?:<=?|up ?to|upto|less than|below)\s*(\d+(?:\.\d+)?)/i.exec(s), gt = /(?:>=?|more than|above|greater than)\s*(\d+(?:\.\d+)?)/i.exec(s);
    const first = [m, lt, gt].filter(Boolean).sort((a, b) => a.index - b.index)[0];
    if (!first) return { low: null, high: null };
    if (first === m && Number(m[1]) <= Number(m[2])) return { low: Number(m[1]), high: Number(m[2]) };
    if (first === lt) return { low: null, high: Number(lt[1]) };
    if (first === gt) return { low: Number(gt[1]), high: null };
    return { low: null, high: null };
  }
  const isWord = t => /^[A-Za-z][A-Za-z().,'-]*$/.test(t) && /[A-Za-z]{2}/.test(t);

  // one line can hold one result, or two side by side (two-column reports)
  function parseLine(line, conf, words) {
    const tk = norm(line).split(" ").filter(Boolean), out = [];
    let start = 0;
    while (start < tk.length) {
      let found = null;
      for (let i = start + 1; i < tk.length; i++) {
        // a value glued to its flag ("6.2H", "38L", "130*") is split
        const glued = /^([<>]?\d[\d.,]*\d)(H|L|\*)$/.exec(tk[i]);
        if (glued) { tk.splice(i, 1, glued[1], glued[2]); }
        let val = value(tk[i]);
        // the first number-like word after a test's name that can't be read as a number: ask the person to type it
        if (!val && /^[<>]?\d[\d.,]*[A-Za-z]{0,2}$/.test(tk[i]) && !/^\d+[.)]?$/.test(tk[i])) {
          const nm = tk.slice(start, i).join(" ").replace(/[:\-]+$/, "").trim(), k = nm && R().keyFor(nm);
          if (k) { found = { i, val: { v: null, cmp: "" }, name: nm, key: k, unread: true }; break; }
        }
        if (!val) continue;
        const nx = tk[i + 1] || "";
        // "Vitamin D 25 OH", "25 Hydroxy": a number followed by a word is part of the name
        if (isWord(nx) && !isUnit(nx) && !FLAG.test(nx) && !/^(to|upto)$/i.test(nx)) continue;
        // the name is the words just before the value (at most 8), without a leading serial number
        const nameTk = tk.slice(start, i).filter((t, j, a) => !(j === 0 && /^\d+[.)]?$/.test(t) && a.length > 1));
        const name = nameTk.join(" ").replace(/[:\-]+$/, "").replace(/\bHbA[l|I]c\b/i, "HbA1c").trim();
        const key = name ? R().keyFor(name) : null;
        if (!key) { continue; }
        // "30 - 100" or "30 to 100" right after the name is the range: the result itself wasn't read
        if (/^(-|to)$/i.test(nx) && value(tk[i + 2] || "")) { found = { i: i - 1, val: { v: null, cmp: "" }, name, key, unread: true }; break; }
        found = { i, val, name, key, raw: tk[i] }; break;
      }
      if (!found) break;
      // what follows: flag, unit, range, up to the next test's name
      let j = found.i + 1, end = tk.length;
      for (let k = j; k < tk.length; k++) {
        if (isWord(tk[k]) && !isUnit(tk[k]) && !FLAG.test(tk[k]) && !/^(to|upto|up|less|than|more|above|below|desirable|normal|optimal|ref|range|borderline|high|low|risk|adult|adults|male|female|men|women)$/i.test(tk[k].replace(/[:.,]+$/, ""))) {
          // a later word starting another tracked test with a value after it ends this result
          for (let n = k + 1; n < Math.min(tk.length, k + 9); n++) if (value(tk[n]) && R().keyFor(tk.slice(k, n).join(" "))) { end = k; break; }
          if (end !== tk.length) break;
        }
      }
      const rest = tk.slice(j, end);
      let flag = "";
      if (rest[0] && FLAG.test(rest[0])) flag = rest.shift();
      const ui = rest.findIndex(isUnit);
      const unit = ui >= 0 ? unitText(rest[ui]) : "";
      const rg = range(rest.filter((_, n) => n !== ui).join(" "));
      const t = { key: found.key, name: found.name, value: found.val.v, unit, low: rg.low, high: rg.high };
      if (found.val.cmp) t.cmp = found.val.cmp;
      if (flag) t.flag = flag;
      // a range that can't be this test's (a dropped decimal point: "40-56" for HbA1c) is left out: the app's range is used
      const odd = oddRange(t);
      if (odd) { t.low = null; t.high = null; t.rangeDropped = true; }
      // the phone's confidence in the number itself (a word under 85 is often a missed or extra digit)
      const raw = found.raw || "", wc = (words || []).filter(w => w.t && raw && (w.t === raw || w.t.startsWith(raw) || raw.startsWith(w.t))).map(w => w.c);
      const valConf = wc.length ? Math.min(...wc) : null;
      if (valConf != null) t.vconf = valConf;
      const why = found.unread ? "unread" : doubt(t, conf) || (found.val.cmp ? "unsure" : "") || (valConf != null && valConf < VAL_CONF ? "unsure" : "") || (odd ? "lab" : "");
      if (why) t.doubt = why;
      out.push(t);
      start = end;
    }
    return out;
  }
  // a lab range more than 8 times off the usual range for the test (in the same unit) was misread
  function oddRange(t) {
    const c = R().CATALOG[t.key]; if (!c || (t.low == null && t.high == null)) return false;
    const s = R().std({ key: t.key, value: 1, unit: t.unit || c.unit, low: t.low, high: t.high });
    if (t.unit && R().unitState(t.key, t.unit) === "unknown") return false;
    const off = (x, ref) => x != null && ref != null && ref > 0 && (x > ref * 8 || (x > 0 && x < ref / 8));
    return off(s.high, c.high) || off(s.low, c.low);
  }
  // why a value should be checked by the person (or "" if it looks fine)
  function doubt(t, conf) {
    if (t.value == null) return "unread";
    if (conf != null && conf < 70) return "unsure";
    const c = R().CATALOG[t.key]; if (!c) return "";
    if (t.unit && R().unitState(t.key, t.unit) === "unknown") return "unit";
    const s = R().std({ key: t.key, value: t.value, unit: t.unit || c.unit, low: t.low, high: t.high });
    const b = SANE[t.key], v = s.value;
    if (b && (v < b[0] || v > b[1])) return "range";
    if (t.low != null && t.high != null && t.high > 0 && (t.value > t.high * 20 || (t.value > 0 && t.value < t.low / 20))) return "range";
    return "";
  }

  // the date the sample was taken (else reported), Indian order dd/mm/yyyy; never in the future
  function findDate(lines, today) {
    const D = /(\d{1,2})[\/\-. ]+(\d{1,2}|[A-Za-z]{3,9})[\/\-., ]+(\d{4}|\d{2})\b|(\d{4})-(\d{2})-(\d{2})/g;
    const cand = [];
    lines.forEach((l, n) => {
      let m; D.lastIndex = 0;
      while ((m = D.exec(l))) {
        let y, mo, d;
        if (m[4]) { y = +m[4]; mo = +m[5]; d = +m[6]; }
        else { d = +m[1]; mo = /\d/.test(m[2]) ? +m[2] : MON[m[2].slice(0, 4).toLowerCase()] || MON[m[2].slice(0, 3).toLowerCase()]; y = +m[3]; if (y < 100) y += 2000; }
        if (!mo || mo > 12 || d < 1 || d > 31 || y < 2000) continue;
        const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        if (today && iso > today) continue;
        const pre = l.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
        const w = /collect|sample|drawn|specimen/.test(pre) ? 3 : /regist|receiv/.test(pre) ? 2 : /report|print/.test(pre) ? 1 : /birth|dob/.test(pre) ? -9 : 0;
        cand.push({ iso, w, n });
      }
    });
    cand.sort((a, b) => b.w - a.w || a.n - b.n);
    return cand.length && cand[0].w > -9 ? cand[0].iso : "";
  }
  // the lab's name: a line near the top that names a lab
  function findLab(lines) {
    for (const l of lines.slice(0, 12)) {
      const s = l.replace(/[^A-Za-z0-9&.,' -]/g, " ").replace(/\s+/g, " ").trim();
      if (/\b(lab|labs|laborator(y|ies)|diagnostics?|patholog(y|ies)|healthcare|hospital)\b/i.test(s) && !/report|patient|name|test/i.test(s) && s.length <= 60) return s;
    }
    return "";
  }

  function parse(lines, opts) {
    opts = opts || {};
    const L = (lines || []).map(l => (typeof l === "string" ? { text: l } : l)).filter(l => l && l.text && l.text.trim());
    const tests = [], seen = new Set();
    for (let n = 0; n < L.length; n++) {
      let got = parseLine(L[n].text, L[n].conf, L[n].words);
      // a long name on its own line, the value on the next line
      if (!got.length && n + 1 < L.length && R().keyFor(L[n].text) && /^\s*[<>]?\d/.test(L[n + 1].text)) {
        got = parseLine(L[n].text + " " + L[n + 1].text, Math.min(L[n].conf ?? 100, L[n + 1].conf ?? 100), [...(L[n].words || []), ...(L[n + 1].words || [])]);
        if (got.length) n++;
      }
      // if a report lists a test twice, the first value counts (as for reports read before)
      for (const t of got) if (!seen.has(t.key)) { seen.add(t.key); tests.push(t); }
    }
    const texts = L.map(l => l.text);
    const doubtful = tests.filter(t => t.doubt).length;
    return { date: findDate(texts, opts.today), lab: findLab(texts), tests, count: tests.length, doubtful };
  }
  // when the phone's reading isn't good enough: under 5 results, or more than half of them to check
  const MIN = 5;
  const unsure = r => r.count < MIN || r.doubtful * 2 > r.count;

  // what the better read (Claude, through the Cloud Function) returned, checked the same way: only tracked tests,
  // numbers only, the first of a test counts, values outside what a result can be are marked to check
  function fromRead(j, today) {
    j = j || {};
    const tests = [], seen = new Set(), n = x => (x == null || x === "" || !isFinite(Number(x)) ? null : Number(x));
    for (const x of Array.isArray(j.tests) ? j.tests.slice(0, 80) : []) {
      const key = x && R().keyFor(String(x.name || "").slice(0, 80)); if (!key || seen.has(key)) continue;
      const t = { key, name: String(x.name).slice(0, 80), value: n(x.value), unit: String(x.unit || "").slice(0, 20), low: n(x.low), high: n(x.high) };
      if (oddRange(t)) { t.low = null; t.high = null; t.rangeDropped = true; }
      const why = doubt(t) || (t.rangeDropped ? "lab" : "");
      if (why) t.doubt = why;
      seen.add(key); tests.push(t);
    }
    const d = /^\d{4}-\d{2}-\d{2}$/.test(j.date || "") && j.date >= "2000-01-01" && (!today || j.date <= today) ? j.date : "";
    return { date: d, lab: String(j.lab || "").replace(/[<>]/g, "").slice(0, 60), tests, count: tests.length, doubtful: tests.filter(t => t.doubt).length };
  }

  const api = { fromRead, parse, parseLine, unsure, MIN, value, range, findDate, findLab };
  if (typeof window !== "undefined") window.ResetParse = api;
  if (typeof module !== "undefined") module.exports = api;
})();
