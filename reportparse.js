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
  const UNIT = /^(?:mg\/dl|g\/dl|gm\/dl|gms\/dl|gm%|g%|mg%|ng\/ml|pg\/ml|ng\/dl|pg\/dl|meq\/l|iu\/ml|u\/ml|[µuμ]g\/dl|[µuμ]gm\/dl|mcg\/dl|units?\/l|mmol\/l|mmol\/mol|[µuμ]mol\/l|nmol\/l|pmol\/l|mg\/l|ng\/l|[µuμ]g\/l|u\/l|iu\/l|[µuμp]iu\/ml|[µuμp]u\/ml|miu\/l|mu\/l|mm\/hr|mm\/h|mm\/1st ?hr|mm\/1hr|miu\/ml|fl|pg|cells?\/(?:cumm|[µuμ]l|cu\.?mm|cmm|mm3)|\/(?:cumm|[µuμ]l|cmm|mm3|cu\.?mm)|(?:x ?)?10(?:\^|\*|e)?(?:3|6|9|12|³|⁶|⁹|¹²)\/(?:[µuμ]l|l|cumm|mm3|cmm)|mill?(?:ions?)?\/(?:cumm|[µuμ]l|cu\.?mm|cmm|mm3)|thou(?:sands?)?\/(?:cumm|[µuμ]l|mm3)|lakhs?\/(?:cumm|[µuμ]l|cu\.?mm|cmm|mm3)|sec|secs|seconds|ml\/min(?:\/1\.73 ?(?:sq\.? ?)?m(?:2|²|\^2)?)?|%)$/i;
  const FLAG = /^(?:h|l|high|low|\*|\*h|\*l|\(h\)|\(l\)|↑|↓)$/i;
  // how far a result can plausibly be, in the app's units: outside this the number was most likely misread
  const SANE = { mpv: [3, 25], vitd: [2, 200], b12: [50, 4000], hba1c: [3, 20], glucose: [20, 700], chol: [40, 700], hdl: [5, 150], ldl: [5, 500], tg: [10, 5000],
    alt: [1, 3000], ast: [1, 3000], ggt: [1, 3000], crp: [0, 400], esr: [0, 160], calcium: [3, 18], phosphorus: [0.5, 15], tsh: [0.001, 200],
    creatinine: [0.1, 25], egfr: [2, 200], uric: [0.5, 25], hb: [3, 25], iron: [5, 600], ferritin: [1, 10000],
    // 3.39, in the app's units (counts in thousand/µL)
    // batch 2
    ft4: [0.05, 10], ft3: [0.3, 30], t3: [10, 800], t4: [0.5, 30], antitpo: [0, 5000], tibc: [50, 800], tsat: [1, 100], uibc: [10, 700],
    sodium: [100, 180], potassium: [1.5, 9], chloride: [60, 140], bicarb: [5, 50], mg: [0.3, 6], ppbs: [30, 800], rbs: [20, 800],
    insulin: [0.1, 500], cpep: [0.01, 30], folate: [0.3, 60],
    // batch 4
    lpa: [0, 500], apob: [10, 400], homocys: [1, 200], ck: [5, 50000], ldh: [30, 10000], testo: [1, 3000], fsh: [0, 300], lh: [0, 300],
    e2: [0, 5000], prl: [0, 1000], cortisol: [0, 100], pth: [0, 3000], amylase: [1, 5000], lipase: [0, 10000], pt: [5, 150], inr: [0.5, 15],
    aptt: [10, 250], fibrinogen: [30, 1500],
    rbc: [1, 9], wbc: [0.5, 200], plt: [5, 2000], hct: [10, 75], mcv: [50, 140], mch: [12, 50], mchc: [20, 45], rdw: [8, 35],
    neut: [0, 100], lymph: [0, 100], mono: [0, 40], eos: [0, 60], baso: [0, 20], bili: [0, 40], dbili: [0, 30], ibili: [0, 30],
    alp: [10, 3000], tprot: [2, 14], alb: [1, 7], glob: [0.5, 9], agratio: [0.1, 5], bun: [1, 200], urea: [2, 400] };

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
  // 3.38: the phone lost part of a unit ("15.2 dl" for g/dl, "43.0 UL"): the number still counts; the unit stays
  // as read, so the review screen says it isn't recognised and asks to check it
  const BROKEN = /^(dl|ul|\/dl|\/l|gdl|mgdl)$/i;
  function unitText(t) {
    t = unitFix(t);
    return t.replace(/^[pu]iu/i, "µIU").replace(/^[pu]u\/ml/i, "µU/mL").replace(/^u(g|mol)/i, "µ$1").replace(/^gms?\/dl$/i, "g/dL").replace(/\/dl$/i, "/dL").replace(/\/ml$/i, "/mL")
      .replace(/^mg\/dL$/, "mg/dL").replace(/^iu\/l$/i, "IU/L").replace(/^u\/l$/i, "U/L").replace(/mmol\/l$/i, "mmol/L").replace(/mol\/l$/i, "mol/L").replace(/^mg\/l$/i, "mg/L").replace(/^ng\/l$/i, "ng/L")
      .replace(/^mm\/hr$/i, "mm/hr").replace(/^ml\/min/i, "mL/min").replace(/^fl$/i, "fL").replace(/^pg$/i, "pg").replace(/\/[µuμ]l$/i, "/µL");
  }
  function norm(s) {
    // 3.56: a decimal point printed with a space before it ("2.2 - 3 .2", "0 .8") is one number
    return String(s || "").replace(/(\d) \.(\d)/g, "$1.$2").replace(/[\[\]]/g, " ").replace(/[–—−]/g, "-").replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/\s*-\s*/g, " - ")
      .replace(/([<>]=?)\s+(?=\d)/g, "$1")
      // 3.39: units written with spaces: "10e3 /ul", "10e6 / uL", "mg /dl", "x 10^3/µL"
      .replace(/(^|\s)(10(?:e|\^)?\d{1,2}|10[³⁶⁹]|10¹²|mg|gm?s?|mill?|million|cells|lakhs?|thou)\s*\/\s*(?=[a-zµμ])/gi, "$1$2/")
      .replace(/(^|\s)[x×]\s+(?=10)/gi, "$1")
      .replace(/\s+/g, " ").trim();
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
  // 3.38: words that start a range, not a test's name ("180 Borderline : 200 - 239", "35 Male : Upto 41")
  const RW = /^(to|upto|up|less|than|more|above|below|desir\w*|normal|optimal|ref\.?|reference|range|borderline|risk|adults?|male|female|men|women|healthy)[:.,]*$/i;
  // a range given for another band ("Borderline : 200 - 239", "Prediabetes: 5.7 - 6.4") is not the healthy range
  const BAND = /\b(borderline|elevated|risk|diabet\w*|prediabet\w*|deficien\w*|insufficien\w*|toxic\w*|very high|high\s*:)/i;
  const OKBAND = /\b(desir\w*|normal|optimal|healthy|ref\w*|adults?)\b/i;
  const isWord = t => /^[A-Za-z][A-Za-z().,'-]*$/.test(t) && /[A-Za-z]{2}/.test(t);

  // one line can hold one result, or two side by side (two-column reports)
  function parseLine(line, conf, words, opts) {
    opts = opts || {};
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
        if (isWord(nx) && !isUnit(nx) && !BROKEN.test(nx) && !FLAG.test(nx) && !RW.test(nx)) continue;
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
      let ui = rest.findIndex(isUnit), broken = false;
      if (ui < 0) { ui = rest.findIndex(x => BROKEN.test(x)); broken = ui >= 0; }
      const unit = ui >= 0 ? (broken ? rest[ui] : unitText(rest[ui])) : "";
      const restTxt = rest.filter((_, n) => n !== ui).join(" ");
      let rg = sexRange(restTxt, opts.sex) || range(restTxt);
      const firstNum = restTxt.search(/\d/), before = firstNum < 0 ? restTxt : restTxt.slice(0, firstNum);
      if (BAND.test(before) && !OKBAND.test(before)) rg = { low: null, high: null };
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
      const why = found.unread ? "unread" : doubt(t, conf) || (found.val.cmp || broken ? "unsure" : "") || (valConf != null && valConf < VAL_CONF ? "unsure" : "") || (odd ? "lab" : "");
      if (why) t.doubt = why;
      out.push(t);
      start = end;
    }
    return out;
  }
  // 3.38: a range given for men and for women ("13-18(Male) 11.5-15(Female)", "Male : Upto 41  Female : Upto 31"):
  // the one for the person's sex (women: "f"; men, or not set: the men's one, as the app's own ranges do)
  const NUMR = "((?:<=?|>=?|up ?to|upto|less than|below|more than)?\\s*\\d+(?:\\.\\d+)?(?:\\s*-\\s*\\d+(?:\\.\\d+)?)?)";
  const SEXW = "(male|men|m|female|women|f)";
  function sexSegs(txt) {
    const out = [], s1 = new RegExp("\\b" + SEXW + "\\b\\s*[:\\-]?\\s*" + NUMR, "gi"), s2 = new RegExp(NUMR + "\\s*\\(\\s*" + SEXW + "\\s*\\)", "gi");
    let m;
    while ((m = s1.exec(txt))) if (!/^[mf]$/i.test(m[1]) || /:/.test(m[0])) out.push({ f: /^(f|female|women)$/i.test(m[1]), r: m[2] });
    while ((m = s2.exec(txt))) out.push({ f: /^(f|female|women)$/i.test(m[2]), r: m[1] });
    return out;
  }
  function sexRange(txt, sex) {
    const segs = sexSegs(txt); if (!segs.length) return null;
    const want = sex === "f", seg = segs.find(x => x.f === want);
    return seg ? range(seg.r) : { low: null, high: null };
  }
  // a line that only gives a range ("Male : Upto 35 U/L", "Adult : 2.6 - 4.5 mg/dl", "Desirable : < 200 mg/dl"):
  // { sexed, f, low, high } or null. Lines for an age group or for pregnancy are not used.
  function rangeLine(text) {
    const s = norm(text);
    if (!/\d/.test(s) || s.length > 90) return null;
    // 3.56: a range for an age band in years ("<50 year : 19-44 mg/dl", "20 - 40 years : …") is kept with its band;
    // parse() uses it only when the age (on the report, else in the profile) is inside the band
    if (!/\b(days?|months?|weeks?|neonates?|newborns?|infants?|child(ren)?|trimester|pregnan\w*|interpretation)\b/i.test(s)) { const a = ageBand(s); if (a) return [a]; }
    if (/\b(years?|yrs?|days?|months?|neonates?|infants?|child(ren)?|trimester|pregnan\w*|interpretation)\b/i.test(s)) return null;
    if (BAND.test(s.slice(0, Math.max(0, s.search(/\d/))))) return null;
    const segs = sexSegs(s);
    if (segs.length) return segs.map(x => ({ sexed: true, f: x.f, ...range(x.r) }));
    const lab = /^(adults?|desir\w*|normal|ref\w*(?: range)?|reference(?: range| interval)?|optimal|healthy)\b\s*[:\-]?\s*(.*)$/i.exec(s);
    if (lab) { const r = range(lab[2]); return r.low != null || r.high != null ? [{ sexed: false, ...r }] : null; }
    return null;
  }
  // 3.56: "<50 year:19 - 44", ">50 years : 18 - 55", "20 - 40 yrs: 10 - 30", "above 60 years: …" → { aged, amin, amax, low, high }
  // (amin and amax inclusive). Two ranges on the line (male and female columns) are left out: which is which is unclear.
  function ageBand(s) {
    const m = /^\s*(?:(<=?|>=?|below|under|less than|up ?to|upto|above|over|more than)\s*(\d{1,3})|(\d{1,3})\s*-\s*(\d{1,3}))\s*(?:years?|yrs?|y)\b\.?\s*(?:old)?\s*[:\-]?\s*(.*)$/i.exec(s);
    if (!m) return null;
    const rest = m[5] || "";
    if ((rest.match(/\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?/g) || []).length > 1) return null;
    const r = range(rest); if (r.low == null && r.high == null) return null;
    let amin, amax;
    if (m[3] != null) { amin = +m[3]; amax = +m[4]; if (amin > amax) return null; }
    else { const op = m[1].toLowerCase().replace(/\s+/g, " "), n = +m[2];
      if (op === "<" || op === "below" || op === "under" || op === "less than") { amin = 0; amax = n - 1; }
      else if (op === "<=" || /^up ?to$|^upto$/.test(op)) { amin = 0; amax = n; }
      else if (op === ">" || op === "above" || op === "over" || op === "more than") { amin = n + 1; amax = 150; }
      else { amin = n; amax = 150; } }
    return { aged: true, amin, amax, ...r };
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
    // 3.39: the same separator both times, and not inside a decimal number ("12.6 fL 7.5 - 11.5" is not 7 May 2011)
    const D = /(?<![\d.])(\d{1,2})( ?[\/\-.] ?| )(\d{1,2}|[A-Za-z]{3,9})\2,? ?(\d{4}|\d{2})\b|(?<![\d.])(\d{1,2}) ([A-Za-z]{3,9}),? (\d{4})\b|(\d{4})-(\d{2})-(\d{2})|\b([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})\b/g;
    const cand = [];
    lines.forEach((l, n) => {
      let m; D.lastIndex = 0;
      while ((m = D.exec(l))) {
        let y, mo, d;
        const mon = x => MON[x.slice(0, 4).toLowerCase()] || MON[x.slice(0, 3).toLowerCase()];
        if (m[8]) { y = +m[8]; mo = +m[9]; d = +m[10]; }
        else if (m[11]) { mo = mon(m[11]); d = +m[12]; y = +m[13]; }
        else if (m[5]) { d = +m[5]; mo = mon(m[6]); y = +m[7]; }
        else { if (m[2] === " " && /\d/.test(m[3])) continue; d = +m[1]; mo = /\d/.test(m[3]) ? +m[3] : mon(m[3]); y = +m[4]; if (y < 100) y += 2000; }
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
      // 3.38: never a line of numbers such as "Lab No 1622505", "Registration No …"
      if (/\b(lab|labs|laborator(y|ies)|diagnostics?|patholog(y|ies)|healthcare|hospitals?)\b/i.test(s) && !/report|patient|name|test|\bno\b|number|\bid\b|regist|date|uhid|barcode/i.test(s) && (s.match(/\d/g) || []).length < 4 && s.length <= 60) return s;
    }
    return "";
  }

  // 3.51: the patient's name as printed ("Patient Name : Mr. A B", "Name: A B Age: 34", "Pt. Name"); "" if not found.
  // Never "Test Name", "Lab Name", "Ref. by Dr …"; titles (Mr, Mrs, Ms, Miss, Master, Baby) are dropped; letters only.
  const NAME_LBL = /(?:^|[\s|])(?:patient'?\s?s?\s*name|pt\.?\s*name|name\s+of\s+(?:the\s+)?patient|^\s*name)\s*[:.\-]?\s*(.*)$/i;
  const NAME_END = /\s*(?:\b(?:age|sex|gender|years?|yrs?|y\/|uhid|mrn|id|lab|ref(?:erred)?|dr|doctor|date|sample\s*(?:type|id|no|collected|drawn|date)|collected|received|reg(?:istration)?|patient\s*id|bill|visit|phone|mobile|barcode|no|order|profile|package|panel|accession|specimen|case|client|cent(?:re|er)|branch|location|report(?:ed)?|invoice|receipt|srf|token)\b|[|/(\d:]|\s{3,}).*$/i;
  function findName(lines) {
    for (const l of lines.slice(0, 40)) {
      if (/\b(test|lab|doctor|referr\w*|consultant|hospital|investigation|parameter|father|husband|guardian|mother)\s*'?s?\s*name/i.test(l) && !/patient'?\s?s?\s*name/i.test(l)) continue;
      if (/\bname\s+of\s+(?!(?:the\s+)?patient)/i.test(l)) continue;
      const m = NAME_LBL.exec(l); if (!m) continue;
      let n = m[1].replace(NAME_END, "").replace(/^(?:mr|mrs|ms|miss|master|baby|smt|shri|kumari|km)\b\.?\s*/i, "").replace(/[^A-Za-z .'-]/g, " ").replace(/\s+/g, " ").trim().replace(/[ .'-]+$/, "");
      if (/^(?:mr|mrs|ms|miss|master|baby|smt|shri)\.?$/i.test(n)) n = "";
      if (n.replace(/[^A-Za-z]/g, "").length >= 2 && n.length <= 40) return n;
    }
    return "";
  }

  // 3.38: the person's age as the report gives it, in whole years (months or days only: 0); null if not found
  function findAge(lines) {
    for (const l of lines.slice(0, 40)) {
      const m = /\bage\b[^0-9\n]{0,30}?(\d{1,3})\s*(y\b|yr|yrs|years?|m\b|mon|months?|d\b|days?)?/i.exec(l);
      if (!m) continue;
      const n = +m[1], u = (m[2] || "y").toLowerCase();
      if (n > 120) continue;
      return /^(m|mon|month|months|d|day|days)$/.test(u) ? 0 : n;
    }
    return null;
  }
  function parse(lines, opts) {
    opts = opts || {};
    const L = (lines || []).map(l => (typeof l === "string" ? { text: l } : l)).filter(l => l && l.text && l.text.trim());
    const tests = [], seen = new Map(), isRes = new Array(L.length).fill(false);
    // 3.56: the age for age-band ranges: on the report, else in the profile (whole years; under 1 year: none)
    const a0 = findAge(L.map(l => l.text)), ap = Number(opts.age), age = a0 != null ? (a0 > 0 ? a0 : null) : (isFinite(ap) && ap > 0 ? ap : null);
    // batch 3: urine results (words and counts), inside a urine section or with a name that can only be urine
    const U = typeof window !== "undefined" && window.ResetUrine ? window.ResetUrine : (typeof require === "function" ? require("./urine.js") : null);
    const inUrine = U ? U.sections(L.map(l => l.text)) : [], urine = [], ukeys = new Set();
    for (let n = 0; n < L.length; n++) {
      const nameAt = n;
      const u = U && U.line(L[n].text, inUrine[n], L[n + 1] && L[n + 1].text);
      if (u) {
        isRes[n] = true;
        if (u.used) { isRes[n + 1] = true; n++; delete u.used; }
        if (!ukeys.has(u.key)) { ukeys.add(u.key); if (L[n].conf != null && L[n].conf < 70) u.doubt = "unsure"; urine.push(u); }
        continue;
      }
      let got = parseLine(L[n].text, L[n].conf, L[n].words, opts);
      // a long name on its own line, the value on the next line
      if (!got.length && n + 1 < L.length && R().keyFor(L[n].text) && /^\s*[<>]?\d/.test(L[n + 1].text)) {
        got = parseLine(L[n].text + " " + L[n + 1].text, Math.min(L[n].conf ?? 100, L[n + 1].conf ?? 100), [...(L[n].words || []), ...(L[n + 1].words || [])], opts);
        if (got.length) { isRes[n] = true; n++; }
      }
      if (got.length) isRes[n] = true;
      for (const t of got) {
        if (L[n].p) t.page = L[n].p;
        // 3.38: no range on the line: a range-only line just after it, or just before its name (when that line isn't
        // the end of the result above it)
        if (t.low == null && t.high == null && !t.rangeDropped) {
          const near = [];
          for (let k = n + 1; k <= Math.min(L.length - 1, n + 3); k++) {
            if (parseLine(L[k].text, null, null, opts).length) break;
            const r = rangeLine(L[k].text); if (r) near.push(...r);
          }
          const up = [];
          for (let k = nameAt - 1; k >= Math.max(0, nameAt - 3); k--) {
            if (isRes[k]) { up.length = 0; break; }
            const r = rangeLine(L[k].text); if (r) up.push(...r); else if (L[k].text.trim()) break;
          }
          near.push(...up);
          const pick = near.find(x => x.sexed && x.f === (opts.sex === "f")) || near.find(x => x.aged && age != null && age >= x.amin && age <= x.amax) || near.find(x => !x.sexed && !x.aged);
          if (pick) { t.low = pick.low; t.high = pick.high; if (oddRange(t)) { t.low = null; t.high = null; } }
        }
        // if a report lists a test twice, the first value counts (as for reports read before);
        // 3.38: but a value that was read wins over an empty one (an interpretation table can name the test first)
        const had = seen.get(t.key);
        if (!had) { seen.set(t.key, t); tests.push(t); }
        else if (had.value == null && t.value != null) { tests[tests.indexOf(had)] = t; seen.set(t.key, t); }
      }
    }
    const texts = L.map(l => l.text);
    const doubtful = tests.filter(t => t.doubt).length;
    // 3.39: what else is on the report (not a tracked test), first of each name, at most 60
    const other = [], names = new Set();
    for (let n = 0; n < L.length && other.length < 60; n++) {
      if (isRes[n] || inUrine[n]) continue;
      const o = otherLine(L[n].text); if (!o) continue;
      const k = o.name.toLowerCase(); if (names.has(k) || R().keyFor(o.name)) continue;
      names.add(k); if (L[n].p) o.page = L[n].p; if (L[n].conf != null && L[n].conf < 70) o.doubt = "unsure";
      other.push(o);
    }
    return { date: findDate(texts, opts.today), lab: findLab(texts), name: findName(texts), age: findAge(texts), tests, other, urine, count: tests.length, doubtful };
  }
  // 3.39, safety net: a result the app doesn't track yet ("MPV 10.2 fL 7.5 - 11.5"), kept with the lab's own range so
  // nothing on a report is thrown away. Needs a name, one number, and a unit or a range (so narrative text isn't caught).
  const JUNK = /\b(age|sex|gender|years?|yrs|date|time|page|phone|mobile|tel|fax|email|www|pin|reg\w*|id|uhid|no|number|sample|patient|name|ref(?:erred)? by|dr|doctor|collected|received|reported|printed|barcode|lab|hospital|address|road|floor|city|sector|branch|visit|bill|invoice|order|accession|test name|result|units?|reference|interval|method|specimen|status|signature|pathologist|consultant|technician|note|remarks?|comment|interpretation|page of|scan|qr|limit|level|grade|stage|years old)\b/i;
  const LOOSEUNIT = t => isUnit(t) || /^[a-zµμ%]{1,6}\/[a-z0-9µμ.^³⁶⁹]{1,10}$/i.test(t) || /^(fl|pg|ratio|index|sec|seconds|mins?|meq\/l|copies\/ml)$/i.test(t);
  function otherLine(text) {
    const tk = norm(text).split(" ").filter(Boolean);
    const i = tk.findIndex((t, n) => n > 0 && value(t));
    if (i < 1 || i > 8) return null;
    const nameTk = tk.slice(0, i).filter((t, j) => !(j === 0 && /^\d+[.)]?$/.test(t)));
    const name = nameTk.join(" ").replace(/[:\-*#]+$/, "").replace(/\s+/g, " ").trim();
    if (!name || name.length > 60 || !/[A-Za-z]{2}/.test(name) || /\d{3,}/.test(name) || JUNK.test(name) || /[@]/.test(name)) return null;
    if (nameTk.some(t => value(t) && !/^\d{1,2}$/.test(t))) return null;
    // range labels and table words, not a test ("Male : Upto 45", "Borderline High 200", "Before meal 70")
    if (nameTk.some(t => RW.test(t.replace(/[:.,]+$/, ""))) || BAND.test(name) || /\b(meal|support|negative|positive|absent|present|nil|trace|high|low|less|more|than|hours?|minutes?|after|before|between|over|under)\b/i.test(name)) return null;
    const val = value(tk[i]); if (!val || val.cmp) return null;
    let rest = tk.slice(i + 1);
    if (rest[0] && FLAG.test(rest[0])) rest = rest.slice(1);
    const ui = rest.findIndex(LOOSEUNIT), unit = ui >= 0 && ui <= 2 ? unitText(rest[ui]) : "";
    const restTxt = rest.filter((_, n) => n !== ui).join(" ");
    const r = range(restTxt);
    if (!unit && r.low == null && r.high == null) return null;
    // a second result on the same line (two columns) or a long sentence: not one result
    if (rest.filter(t => value(t)).length > 3 || rest.filter(isWord).length > 4) return null;
    return { name, value: val.v, unit, low: r.low, high: r.high };
  }
  // when the phone's reading isn't good enough: under 5 results, or more than half of them to check
  const MIN = 5;
  const unsure = r => r.count < MIN || r.doubtful * 2 > r.count;

  // what the better read (Claude, through the Cloud Function) returned, checked the same way: only tracked tests,
  // numbers only, the first of a test counts, values outside what a result can be are marked to check
  function fromRead(j, today) {
    j = j || {};
    const tests = [], seen = new Set(), n = x => (x == null || x === "" || !isFinite(Number(x)) ? null : Number(x));
    const other = [], names = new Set(), urine = [], ukeys = new Set();
    const U = typeof window !== "undefined" && window.ResetUrine ? window.ResetUrine : (typeof require === "function" ? require("./urine.js") : null);
    for (const x of Array.isArray(j.tests) ? j.tests.slice(0, 80) : []) {
      // batch 3: a urine result ("Urine pus cells" 2-4, "Glucose" Negative): kept as text in urine
      const nm0 = x && String(x.name || "").slice(0, 80), txt = x && x.value != null ? String(x.value).trim() : "";
      const uk = U && nm0 && txt && (U.key(nm0, true) || (!/^\d+(\.\d+)?$/.test(txt) && U.key(nm0, false)));
      if (uk) {
        const u = U.tidy({ key: uk, name: nm0.replace(/^urine\s+/i, ""), text: txt, unit: x.unit, low: n(x.low), high: n(x.high) });
        if (u && !ukeys.has(uk) && urine.length < 30) { ukeys.add(uk); urine.push(u); }
        continue;
      }
      const key = x && R().keyFor(String(x.name || "").slice(0, 80));
      // 3.39: a test the app doesn't track is kept as it is (numbers only)
      if (!key && x && x.name && n(x.value) != null && other.length < 60) {
        const nm = String(x.name).replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
        if (nm && !names.has(nm.toLowerCase())) { names.add(nm.toLowerCase()); other.push({ name: nm, value: n(x.value), unit: String(x.unit || "").replace(/[<>]/g, "").slice(0, 20), low: n(x.low), high: n(x.high) }); }
        continue;
      }
      if (!key || seen.has(key)) continue;
      const t = { key, name: String(x.name).slice(0, 80), value: n(x.value), unit: String(x.unit || "").slice(0, 20), low: n(x.low), high: n(x.high) };
      if (oddRange(t)) { t.low = null; t.high = null; t.rangeDropped = true; }
      const why = doubt(t) || (t.rangeDropped ? "lab" : "");
      if (why) t.doubt = why;
      seen.add(key); tests.push(t);
    }
    const d = /^\d{4}-\d{2}-\d{2}$/.test(j.date || "") && j.date >= "2000-01-01" && (!today || j.date <= today) ? j.date : "";
    return { date: d, lab: String(j.lab || "").replace(/[<>]/g, "").slice(0, 60), tests, other, urine, count: tests.length, doubtful: tests.filter(t => t.doubt).length };
  }

  const api = { otherLine, fromRead, parse, parseLine, unsure, MIN, value, range, findDate, findLab, findName, findAge, rangeLine, sexRange };
  if (typeof window !== "undefined") window.ResetParse = api;
  if (typeof module !== "undefined") module.exports = api;
})();
