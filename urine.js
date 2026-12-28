// Batch 3: the urine routine test (urinalysis). Most urine results are words ("Negative", "Nil", "Trace", "1+",
// "Pale yellow") or counts under the microscope ("2-4 /hpf"), so they are kept as printed in report.urine, apart from
// the blood tests. Each result is judged by fixed words and the lab's range; the default ranges and what a finding can
// mean come from MedlinePlus (Medical Encyclopedia and Lab Tests pages, checked Dec 2026). No habits change.
(function () {
  const ENC = n => `https://medlineplus.gov/ency/article/${n}.htm`, LT = s => `https://medlineplus.gov/lab-tests/${s}/`;
  const SRC = {
    ua: { name: "MedlinePlus: Urinalysis", url: ENC("003579") },
    ph: { name: "MedlinePlus: Urine pH test", url: ENC("003583") },
    sg: { name: "MedlinePlus: Urine specific gravity test", url: ENC("003587") },
    prot: { name: "MedlinePlus: Protein in urine", url: LT("protein-in-urine") },
    glu: { name: "MedlinePlus: Glucose in urine test", url: LT("glucose-in-urine-test") },
    ket: { name: "MedlinePlus: Ketones urine test", url: ENC("003585") },
    bld: { name: "MedlinePlus: Blood in urine", url: LT("blood-in-urine") },
    bili: { name: "MedlinePlus: Bilirubin in urine", url: LT("bilirubin-in-urine") },
    ubg: { name: "MedlinePlus: Urobilinogen in urine", url: LT("urobilinogen-in-urine") },
    nit: { name: "MedlinePlus: Nitrites in urine", url: LT("nitrites-in-urine") },
    le: { name: "MedlinePlus: Leukocyte esterase urine test", url: ENC("003584") },
    rbc: { name: "MedlinePlus: RBC urine test", url: ENC("003582") },
    epi: { name: "MedlinePlus: Epithelial cells in urine", url: LT("epithelial-cells-in-urine") },
    cast: { name: "MedlinePlus: Urinary casts", url: ENC("003586") },
    crys: { name: "MedlinePlus: Crystals in urine", url: LT("crystals-in-urine") },
    mucus: { name: "MedlinePlus: Mucus in urine", url: LT("mucus-in-urine") }
  };
  // kind: look (shown, never judged), num (number with a range), word (not normally found), count (under the
  // microscope, per high power field). strong: the name means urine even outside a urine section.
  const CAT = {
    ucolor: { name: "Colour", kind: "look", re: /^colou?r$/, src: ["ua"] },
    uapp: { name: "Appearance", kind: "look", re: /^(appearance|clarity|turbidity|transparency)$/, src: ["ua"] },
    usg: { name: "Specific gravity", kind: "num", low: 1.005, high: 1.030, re: /^(specific gravity|sp\.? ?gr(avity)?\.?|s\.? ?g\.?)$/, strong: /specific gravity/, src: ["sg"],
      high_: "A high value can come from not drinking enough fluids, and sometimes from other problems. Ask your doctor what it means for you.",
      low_: "A low value can come from drinking a lot of fluids, and sometimes from a kidney or hormone problem. Ask your doctor what it means for you." },
    uph: { name: "pH", kind: "num", low: 4.6, high: 8.0, re: /^(ph|reaction|reaction ph|reaction \(ph\)|ph reaction)$/, strong: /^reaction/, src: ["ph"],
      high_: "A high pH can come from a urinary tract infection, vomiting or a kidney problem. Ask your doctor what it means for you.",
      low_: "A low pH can come from diarrhoea, starving or too much acid in the body, as in uncontrolled diabetes. Ask your doctor what it means for you." },
    uprot: { name: "Protein", kind: "word", re: /^(protein|proteins|albumin|albumin protein|protein albumin)$/, src: ["prot"],
      found: "Protein in urine can be high for a short time after hard exercise, dehydration, stress or in pregnancy. If it stays high, it can be a sign of a kidney problem. Ask your doctor whether to test again." },
    uglu: { name: "Glucose (sugar)", kind: "word", re: /^(glucose|sugar|glucose sugar|sugar glucose|reducing sugar|reducing substances?)$/, src: ["glu"],
      found: "Sugar in urine may be a sign of diabetes, or of diabetes that isn't well controlled. This test alone can't diagnose it: ask your doctor whether you need a blood sugar test." },
    uket: { name: "Ketones", kind: "word", re: /^(ketones?|ketone bodies|acetone)$/, strong: /^ketone bodies$/, src: ["ket"],
      found: "Ketones in urine can come from fasting, a low-carbohydrate diet, long vomiting or a high fever. In people with diabetes they can be a sign of a serious problem. Talk to your doctor soon." },
    ubld: { name: "Blood", kind: "word", re: /^(blood|occult blood|haemoglobin|hemoglobin|hb)$/, src: ["bld"],
      found: "Blood in urine has many causes, and most aren't serious: some medicines, hard exercise or periods. It can also be a sign of an infection, stones or another problem. Ask your doctor." },
    ubili: { name: "Bilirubin", kind: "word", re: /^(bilirubin|bile pigments?)$/, strong: /^bile pigments?$/, src: ["bili"],
      found: "Bilirubin in urine may be a sign of a liver problem or a blocked bile duct. Ask your doctor." },
    uubg: { name: "Urobilinogen", kind: "word", re: /^urobilinogen$/, strong: /^urobilinogen$/, src: ["ubg"],
      found: "Urobilinogen higher or lower than normal may be a sign of a liver problem or of red blood cells breaking down. Ask your doctor." },
    unit: { name: "Nitrite", kind: "word", re: /^(nitrites?|nitrates?)$/, strong: /^nitrite/, src: ["nit"],
      found: "Nitrite in urine may mean a urinary tract infection. Ask your doctor." },
    ule: { name: "Leukocyte esterase", kind: "word", re: /^(leu[ck]o?cytes? esterase|wbc esterase|leu[ck]ocytes?)$/, strong: /esterase/, src: ["le"],
      found: "This may mean a urinary tract infection. Ask your doctor." },
    upus: { name: "Pus cells (white blood cells)", kind: "count", re: /^(pus cells?|pus|wbc|wbcs|white blood cells?|leu[ck]ocytes? \/? ?pus cells?|pus cells? \/? ?wbc)$/, strong: /^pus/, src: ["ua", "nit"],
      found: "More white blood cells (pus cells) than the lab's range may be a sign of an infection. Ask your doctor." },
    urbc: { name: "Red blood cells", kind: "count", high: 4, re: /^(rbc|rbcs|rbc's|red blood cells?|red cells|erythrocytes)$/, src: ["rbc"],
      found: "More red blood cells than normal can come from an infection, stones, inflammation or another problem. Ask your doctor." },
    uepi: { name: "Epithelial cells", kind: "count", re: /^(epithelial cells?|epithelial|squamous epithelial cells?|epi cells)$/, strong: /^(squamous )?epithelial/, src: ["epi"],
      found: "Moderate or many epithelial cells may be a sign of an infection or another problem, but not always. Ask your doctor." },
    ucast: { name: "Casts", kind: "word", re: /^(casts?|hyaline casts?|granular casts?)$/, strong: /casts?$/, src: ["cast"],
      found: "Casts other than a few hyaline casts can be a sign of a kidney problem. Ask your doctor." },
    ucrys: { name: "Crystals", kind: "word", re: /^(crystals?|calcium oxalate( crystals)?|uric acid crystals|amorphous( deposits| crystals)?)$/, strong: /crystals?$/, src: ["crys"],
      found: "Crystals don't always mean a problem. Some kinds can form kidney stones. Ask your doctor what your result means." },
    ubact: { name: "Bacteria", kind: "word", re: /^bacteria$/, src: ["ua"], found: "Ask your doctor what this finding means." },
    uyeast: { name: "Yeast cells", kind: "word", re: /^(yeast|yeast cells?|budding yeast)$/, src: ["epi"], found: "Ask your doctor what this finding means." },
    umucus: { name: "Mucus", kind: "word", re: /^(mucus|mucus threads?)$/, strong: /^mucus/, src: ["mucus"],
      found: "A large amount of mucus may be a sign of an infection or another problem. Ask your doctor." }
  };
  const ORDER = Object.keys(CAT);

  // the name as written, without a serial number, "Urine", a bracket or a colon
  const clean = s => String(s || "").toLowerCase().replace(/<[^>]*>/g, " ").replace(/[<>]/g, " ").replace(/^\s*\d+[.)]\s*/, "").replace(/[()]/g, " ").replace(/[:*#]+/g, " ")
    .replace(/\burine\b|\burinary\b/g, " ").replace(/\s+/g, " ").trim();
  // which urine test a name is; strict: only names that can't be a blood test (outside a urine section)
  function key(name, strict) {
    const raw = String(name || "").toLowerCase(), c = clean(name), urine = /\burin/.test(raw);
    if (!c) return null;
    for (const k of ORDER) {
      const e = CAT[k];
      if (!e.re.test(c)) continue;
      if (!strict || urine || (e.strong && e.strong.test(c))) return k;
      return null;
    }
    return null;
  }

  // the words labs print
  const NEG = /^(nil|negative|neg|-ve|absent|not detected|not seen|not present|none|none seen|no|normal|not increased|within normal limits|wnl|0)$/;
  const POS = /^(trace|traces|\+{1,4}|[1-4] ?\+|positive|\+ve|pos|present|detected|seen|small|moderate|large|few|occasional|occ|rare|many|plenty|plenty of|numerous|increased|abnormal|full field|packed)$/;
  const FEW = /^(few|occasional|occ|rare|small|moderate)$/;
  const LOOK = /^(pale yellow|light yellow|dark yellow|straw( colou?red)?|yellow|colou?rless|amber|red|reddish|brown|orange|green|milky|clear|slightly turbid|turbid|hazy|slightly hazy|cloudy|slightly cloudy)$/;
  const num = t => { const m = /^(\d+(?:\.\d+)?)$/.exec(t); return m ? Number(m[1]) : null; };
  const cnt = t => { const m = /^(\d+) ?(?:-|–|to) ?(\d+)$/.exec(t); return m ? Number(m[2]) : num(t); };

  // ok, found, high, low or none (not judged): by the lab's range first, then MedlinePlus
  function status(u) {
    const e = CAT[u && u.key]; if (!e) return "none";
    const t = String(u.text ?? u.value ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    if (!t || e.kind === "look") return "none";
    const lo = u.low ?? (e.kind === "num" ? e.low : null), hi = u.high ?? e.high ?? null;
    if (e.kind === "num") {
      const v = num(t); if (v == null) return "none";
      return lo != null && v < lo ? "low" : hi != null && v > hi ? "high" : lo == null && hi == null ? "none" : "ok";
    }
    if (NEG.test(t)) return "ok";
    if (e.kind === "count") {
      const v = cnt(t);
      if (v != null) return hi != null ? (v > hi ? "high" : "ok") : "none";
      if (u.key === "uepi") return /^(few|occasional|occ|rare)$/.test(t) ? "ok" : POS.test(t) ? "found" : "none";
      return POS.test(t) ? "found" : "none";
    }
    if (u.key === "uubg") { const v = num(t); if (v != null) return hi != null ? (v > hi ? "high" : lo != null && v < lo ? "low" : "ok") : "none"; }
    if (u.key === "ucast" && /hyaline/.test(t) && /few|occasional|rare/.test(t)) return "ok";
    if (u.key === "umucus") return /^(few|occasional|occ|rare|small|moderate|present|\+|1 ?\+)$/.test(t) ? "ok" : POS.test(t) ? "found" : "none";
    if (u.key === "uprot" || u.key === "uglu") { const v = num(t); if (v != null) return hi != null ? (v > hi ? "high" : "ok") : "none"; }
    return POS.test(t) ? "found" : "none";
  }
  // what a finding can mean (only for found, high or low)
  function meaning(u, st) {
    const e = CAT[u && u.key]; st = st || status(u);
    if (!e) return "";
    if (st === "high") return e.high_ || e.found || "";
    if (st === "low") return e.low_ || e.found || "";
    return st === "found" ? e.found || "" : "";
  }
  const sources = k => (CAT[k] ? CAT[k].src : []).map(s => SRC[s]);
  const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const title = s => { s = String(s).replace(/\s+/g, " ").trim(); return /^[A-Z0-9 +\-/().]+$/.test(s) && /[A-Z]{3}/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s; };

  // reading a line: "Pus cells 1-2 /hpf 0-5", "Urine Sugar NIL NIL", "Colour PALE YELLOW Pale Yellow", "pH 6.0 4.6 - 8.0"
  const VAL = /^(not detected|not seen|not present|not increased|none seen|within normal limits|pale yellow|light yellow|dark yellow|straw colou?red|slightly turbid|slightly hazy|slightly cloudy|full field|plenty of|\d+ ?(?:-|–|to) ?\d+|\d+(?:\.\d+)?|\+{1,4}|[1-4] ?\+|[a-z]+|-ve|\+ve)(?=\s|$|,|\/)/;
  const UNITS = /^(\/hpf|\/lpf|cells\/hpf|cells\/lpf|\/h\.p\.f\.?|\/l\.p\.f\.?|hpf|lpf|mg\/dl|mg\/l|\/ul|\/µl|cells\/ul|cells\/µl|eu\/dl|e\.u\.\/dl|mg%)(?=\s|$)/;
  function line(text, inSec, next) {
    const s = String(text || "").replace(/\s+/g, " ").trim();
    if (!s || s.length > 120) return null;
    // the name: up to the first value word
    const low = s.toLowerCase();
    const words = low.split(" ");
    for (let n = Math.min(6, words.length); n >= 1; n--) {
      const name = words.slice(0, n).join(" ").replace(/[:\-]+$/, "");
      const k = key(name, false);
      if (!k) continue;
      // outside a urine section: a look or a plain number only with "Urine" in the name or a name that can't be a blood test
      const sure = inSec || /\burin/.test(name) || !!key(name, true);
      if (!sure && CAT[k].kind !== "word" && CAT[k].kind !== "count") return null;
      let rest = low.slice(words.slice(0, n).join(" ").length).replace(/^[\s:\-]+/, "");
      let used = 0;
      // a lab's method or a bracket after the name, then the value on the next line ("METHOD : ... Negative Negative")
      if (!rest && next && /^\s*method\b/i.test(next)) {
        const m = /\b(negative|nil|absent|positive|present|trace|normal|not detected|not seen|\d+ ?\+|\++)\b/i.exec(next);
        if (m) { rest = next.toLowerCase().slice(m.index).trim(); used = 1; }
      }
      const v = VAL.exec(rest); if (!v) return null;
      let val = v[1];
      // a number is a value only for tests that are numbers or counts
      if (!LOOK.test(val) && !NEG.test(val) && !POS.test(val) && cnt(val) == null) {
        // "Colour Straw" and other look words: kept as printed for colour and appearance only
        if (CAT[k].kind !== "look") return null;
      }
      if (CAT[k].kind === "look" && !LOOK.test(val) && !/^[a-z]+$/.test(val)) return null;
      // outside a urine section an ambiguous name only counts with a word result or a count per field
      let after = rest.slice(v[0].length).trim();
      // a two-word look ("Slightly yellow") or "not seen"
      if (CAT[k].kind === "look" && /^(yellow|turbid|hazy|cloudy|coloured|colored)\b/.test(after)) { val += " " + after.split(" ")[0]; after = after.split(" ").slice(1).join(" "); }
      const u = UNITS.exec(after); let unit = "";
      if (u) { unit = u[1].replace(/\./g, "").replace(/^cells\/(hpf|lpf)$/, "/$1").replace(/^(hpf|lpf)$/, "/$1"); after = after.slice(u[0].length).trim(); }
      // "WBC No abnormal cells seen" (a blood smear) is not a result
      if (val === "no" && after) return null;
      if (!sure && !(NEG.test(val) || POS.test(val) || /hpf/.test(unit))) return null;
      // a count under the microscope is a whole number or "2-4", never "7.2" (a blood count)
      if (CAT[k].kind === "count" && /\./.test(val) && !/hpf|lpf/.test(unit)) return null;
      // the range: numbers ("0-5", "4.6 - 8.0", "< 5"), else the lab's words ("Negative", "Pale Yellow", "Few")
      let lo = null, hi = null, ref = "";
      const r = /^(\d+(?:\.\d+)?) ?(?:-|–|to) ?(\d+(?:\.\d+)?)/.exec(after) || null, lt = /^(?:<|upto|up to|less than) ?(\d+(?:\.\d+)?)/.exec(after);
      if (r) { lo = Number(r[1]); hi = Number(r[2]); if (lo > hi) { lo = hi = null; } }
      else if (lt) hi = Number(lt[1]);
      else { const w = /^([a-z][a-z ]{1,24}?)(?=\s{2,}|$|\s(?:[a-z]+-|method|visual|dipstick|microscop|strip))/.exec(after); if (w && (NEG.test(w[1].trim()) || LOOK.test(w[1].trim()) || POS.test(w[1].trim()))) ref = w[1].trim(); }
      const out = { key: k, name: title(s.split(" ").slice(0, n).join(" ").replace(/[:\-]+$/, "")), text: cap(val) };
      if (unit) out.unit = unit;
      if (lo != null) out.low = lo; if (hi != null) out.high = hi; if (ref) out.ref = cap(ref);
      if (used) out.used = 1;
      return out;
    }
    return null;
  }
  // which lines are inside a urine section: from a urine heading to the next other section (or 40 lines with nothing read)
  const START = /\b(urine (routine|examination|analysis|r ?\/ ?[em]|re|rm|complete|test|exam)|complete urine|urinalysis|routine urine|urine c\/?e|cue\b)|sample type ?:? ?urine|specimen ?:? ?urine|sample ?:? ?(random |spot )?urine\b|\(random urine\)/i;
  const END = /\b(stool|faec|feces|fecal|semen|sputum|csf|haematology|hematology|biochemistry|serology|immunology|lipid|thyroid|liver function|kidney function|renal function|complete blood|blood count|\bcbc\b|hba1c|glycosylated|glycated|vitamin|iron studies|electrolytes|hormone|end of report)\b|sample type ?:? ?(serum|plasma|whole blood|edta|blood|fluoride)|specimen ?:? ?(serum|plasma|whole blood|edta|blood)/i;
  function sections(texts) {
    const inSec = new Array(texts.length).fill(false);
    let on = false, quiet = 0;
    for (let n = 0; n < texts.length; n++) {
      const t = String(texts[n] || "");
      if (START.test(t) && !/\b(24|twenty four)[- ]?h|spot urine (protein|albumin|creatinine)|microalbumin|urine (creatinine|calcium|culture)/i.test(t)) { on = true; quiet = 0; }
      else if (on && END.test(t) && !/\d/.test(t.replace(/\b(vitamin|b12|d3|t3|t4|\d+[.)])\b/gi, ""))) on = false;
      else if (on && END.test(t) && /end of report|sample type|specimen/i.test(t)) on = false;
      if (on) { inSec[n] = true; if (++quiet > 40) on = false; }
      if (on && key(t.split(/\s{2,}|\s(?=[A-Z0-9]{2,}\b)/)[0])) quiet = 0;
    }
    return inSec;
  }
  // the newest urine results of one kind (own or sample), newest report first
  function latest(reports) {
    const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
    // newest test date first, then the one saved later (same day: the later one in the list)
    const rs = (reports || []).map((r, i) => [r, i]).filter(x => x[0])
      .sort((a, b) => cmp(b[0].date, a[0].date) || cmp(b[0].added || b[0].date, a[0].added || a[0].date) || b[1] - a[1]).map(x => x[0]);
    const all = rs.filter(r => Array.isArray(r.urine) && r.urine.length);
    if (!all.length || !rs.length) return null;
    const kind = !!rs[0].sample, r = all.find(x => !!x.sample === kind);
    if (!r) return null;
    const ord = { found: 0, high: 0, low: 0, ok: 1, none: 2 };
    const list = r.urine.filter(u => CAT[u.key]).map(u => ({ ...u, st: status(u) }));
    return { date: r.date, id: r.id, list: list.sort((a, b) => (ord[a.st] - ord[b.st]) || ORDER.indexOf(a.key) - ORDER.indexOf(b.key)) };
  }
  // 3.39 and 3.40 kept some urine rows with a number as "other" results (pH, specific gravity, pus cells): move them
  function promote(r) {
    if (!r || !Array.isArray(r.other) || !r.other.length) return r;
    const have = new Set((r.urine || []).map(u => u.key)), add = [], keep = [];
    // with another urine-only name on the same report (specific gravity, pus cells), "pH" is the urine pH too
    const ctx = r.other.some(o => o && key(o.name, true));
    for (const o of r.other) {
      const k = o && key(o.name, !ctx);
      if (!k || CAT[k].kind === "look" || have.has(k)) { keep.push(o); continue; }
      have.add(k);
      const u = { key: k, name: String(o.name).slice(0, 60), text: String(o.value) };
      if (o.unit) u.unit = String(o.unit).slice(0, 20); if (o.low != null) u.low = o.low; if (o.high != null) u.high = o.high;
      add.push(u);
    }
    if (!add.length) return r;
    const out = { ...r, urine: [...(r.urine || []), ...add] };
    if (keep.length) out.other = keep; else delete out.other;
    return out;
  }
  // what is saved: plain values only
  function tidy(u) {
    if (!u || !CAT[u.key]) return null;
    const text = String(u.text ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!text) return null;
    const out = { key: u.key, name: String(u.name || CAT[u.key].name).replace(/[<>]/g, "").slice(0, 60), text };
    if (u.unit) out.unit = String(u.unit).replace(/[<>]/g, "").slice(0, 20);
    const n = x => (x == null || x === "" || !isFinite(Number(x)) ? null : Number(x));
    if (n(u.low) != null) out.low = n(u.low); if (n(u.high) != null) out.high = n(u.high);
    if (u.ref) out.ref = String(u.ref).replace(/[<>]/g, "").slice(0, 30);
    return out;
  }
  // the urine card: Results -> All results (details, newest urine test) and a report's Summary (card)
  const esc = x => String(x ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PILL = { found: "Found", high: "high", low: "low", ok: "OK", none: "" };
  const CLS = { found: "high", high: "high", low: "low", ok: "ok", none: "none" };
  function rangeOf(u) {
    if (u.low != null && u.high != null) return { lab: true, t: `${u.low}–${u.high}` };
    if (u.high != null) return { lab: true, t: typeof window !== "undefined" && window.I18N && window.I18N.lang === "hi" ? `${u.high} से कम` : `under ${u.high}` };
    if (u.ref) return { lab: true, t: word(u.ref), w: 1 };
    return null;
  }
  // MedlinePlus: glucose, ketones, protein and bilirubin are usually not detectable; blood, nitrites, red and white
  // blood cells are not normally found (Urinalysis); a negative leukocyte esterase test is normal; no cellular casts
  const NNF = /^(uprot|uglu|uket|ubld|ubili|unit|ule|urbc|upus|ucast)$/;
  // the result words in Hindi (kept apart from the app's dictionary: "Clear" there is a button, "मिटाएँ")
  const HI = { negative: "नेगेटिव", neg: "नेगेटिव", nil: "शून्य", absent: "नहीं मिला", "not seen": "नहीं दिखा", "not detected": "नहीं मिला", "not present": "नहीं मिला", none: "कोई नहीं",
    "none seen": "कोई नहीं दिखा", normal: "सामान्य", "not increased": "बढ़ा हुआ नहीं", trace: "बहुत थोड़ा (ट्रेस)", positive: "पॉज़िटिव", present: "मौजूद", detected: "मिला",
    few: "कुछ", occasional: "कभी-कभार", rare: "बहुत कम", many: "बहुत", plenty: "बहुत ज़्यादा", numerous: "बहुत ज़्यादा", small: "थोड़ा", moderate: "मध्यम", large: "ज़्यादा",
    increased: "बढ़ा हुआ", "pale yellow": "हल्का पीला", "light yellow": "हल्का पीला", "dark yellow": "गहरा पीला", yellow: "पीला", straw: "हल्का पीला", "straw coloured": "हल्का पीला",
    colourless: "रंगहीन", colorless: "रंगहीन", amber: "गहरा पीला", red: "लाल", reddish: "लाल-सा", brown: "भूरा", orange: "नारंगी", clear: "साफ़", "slightly turbid": "थोड़ा धुंधला",
    turbid: "धुंधला", hazy: "धुंधला", "slightly hazy": "थोड़ा धुंधला", cloudy: "धुंधला", "slightly cloudy": "थोड़ा धुंधला", milky: "दूधिया" };
  const word = x => { const k = String(x ?? "").toLowerCase().replace(/\s+/g, " ").trim(); return typeof window !== "undefined" && window.I18N && window.I18N.lang === "hi" && HI[k] ? HI[k] : x; };
  function rowHTML(u) {
    const st = u.st || status(u), e = CAT[u.key], r = rangeOf(u), m = meaning(u, st);
    return `<div class="rrow orow urow st-${CLS[st]}" data-u="${esc(u.key)}"><span class="rn">${esc(e.name)}</span><span class="rv2"><b translate="no">${esc(word(u.text))}</b>${u.unit ? ` <small translate="no">${esc(u.unit)}</small>` : ""}</span><span class="pill2">${PILL[st]}</span>
      <span class="rr"><span class="rrg">${r ? `<span>Lab range</span> <span translate="no">${esc(r.t)}</span>` : e.kind === "look" ? `<span>Shown as on your report</span>` : st === "ok" && NNF.test(u.key) ? `<span>Not normally found</span>` : `<span>No range on your report</span>`}</span></span>${m ? `<p class="umean">${esc(m)}</p>` : ""}</div>`;
  }
  function cardHTML(list, opts) {
    opts = opts || {};
    list = (list || []).filter(u => CAT[u.key]).map(u => ({ ...u, st: u.st || status(u) }));
    if (!list.length) return "";
    const bad = list.filter(u => /^(found|high|low)$/.test(u.st));
    const src = [...new Set(["ua", ...bad.flatMap(u => CAT[u.key].src)])].map(k => SRC[k]);
    const body = `<p class="note">${esc(bad.length ? (bad.length === 1 ? "1 finding to ask your doctor about." : `${bad.length} findings to ask your doctor about.`) : "Nothing unusual found on this urine test.")} <span>Colour and appearance are shown as they are on your report.</span></p>
      <div class="card rlist">${list.map(rowHTML).join("")}</div>
      <p class="srcs">${src.length > 1 ? "Sources:" : "Source:"} ${src.map(r => `<a href="${esc(r.url)}" target="_blank" rel="noopener" translate="no">${esc(r.name)}</a>${window.ResetRules ? ResetRules.usTag(r) : ""}`).join(", ")}</p>`;
    if (opts.bare) return body;
    if (opts.card) return `<div class="card ucard"><h3 style="margin-bottom:4px">Urine test</h3>${body}</div>`;
    return `<details class="rgroup rurine"${bad.length ? " open" : ""}><summary><span class="eyebrow">Urine test</span><span class="note">${opts.date ? esc(opts.date) : list.length}</span></summary>${body}</details>`;
  }
  const api = { CAT, word, rowHTML, cardHTML, SRC, ORDER, key, status, meaning, sources, line, sections, latest, promote, tidy, NEG, POS };
  if (typeof window !== "undefined") window.ResetUrine = api;
  if (typeof module !== "undefined") module.exports = api;
})();
