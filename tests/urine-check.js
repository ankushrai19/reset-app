// Batch 3: the urine routine test. Reading words and counts, telling urine apart from blood tests, judging each
// result by the lab's range and MedlinePlus, keeping it with the report, and the screens (Results, review, Summary, Ask).
// All values are made up.
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path");
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(60), ok ? "" : JSON.stringify(info)); };
const URL = process.env.URL || "http://localhost:8790/";

global.window = global;
require("../rules.js"); require("../urine.js"); require("../reportparse.js");
const R = window.ResetRules, U = window.ResetUrine, P = window.ResetParse;
require("../search.js");
const S = window.ResetSearch;

// ---------- names ----------
const sec = ["Colour", "Appearance", "Specific gravity", "pH", "Reaction (pH)", "Protein", "Albumin", "Glucose", "Sugar", "Ketones", "Blood", "Bilirubin", "Urobilinogen",
  "Nitrite", "Leucocyte Esterase", "Pus cells", "WBC", "Red Blood Cells", "RBC's", "Epithelial cells", "Casts", "Crystals", "Bacteria", "Yeast cells", "Mucus"];
const want = ["ucolor", "uapp", "usg", "uph", "uph", "uprot", "uprot", "uglu", "uglu", "uket", "ubld", "ubili", "uubg", "unit", "ule", "upus", "upus", "urbc", "urbc", "uepi", "ucast", "ucrys", "ubact", "uyeast", "umucus"];
const got = sec.map(n => U.key(n, false));
check("inside a urine section, 25 names are read as urine tests (pus cells, WBC, RBC's, sugar, albumin, reaction (pH) and more)", got.every((k, i) => k === want[i]), sec.map((n, i) => got[i] !== want[i] ? n + "→" + got[i] : "").filter(Boolean));
const strict = ["Urine Sugar", "Urine Protein (Albumin)", "Pus cells", "Specific Gravity", "Urobilinogen", "Nitrite", "Leukocyte esterase", "Epithelial cells", "Ketone bodies"].map(n => U.key(n, true));
check("outside a urine section, only names that can't be a blood test count (urine sugar, pus cells, specific gravity, urobilinogen…)", strict.every(Boolean), strict);
const blood = ["Glucose", "Protein", "Albumin", "Bilirubin", "WBC", "Red Blood Cells", "Haemoglobin", "Colour", "pH"].map(n => U.key(n, true));
check("outside a urine section, glucose, protein, albumin, bilirubin, WBC, RBC, haemoglobin, colour and pH are not taken as urine", blood.every(k => !k), blood);

// ---------- reading lines ----------
const L = (t, s, nx) => U.line(t, s, nx);
const a1 = L("Pus cells 1-2 /hpf 0-5", true), a2 = L("Red Blood Cells NIL /hpf 0-2", true), a3 = L("pH 6.0 4.6 - 8.0", true), a4 = L("Protein NEGATIVE Negative", true);
check("a count with its unit and range is read: pus cells 1-2 /hpf, lab range 0 to 5", a1 && a1.key === "upus" && a1.text === "1-2" && a1.unit === "/hpf" && a1.low === 0 && a1.high === 5, a1);
check("words are kept as printed, tidied: NIL → Nil, NEGATIVE → Negative, with the lab's word range", a2 && a2.text === "Nil" && a4 && a4.text === "Negative" && a4.ref === "Negative", [a2, a4]);
check("a number with a range is read: pH 6.0, 4.6 to 8.0", a3 && a3.key === "uph" && a3.text === "6.0" && a3.low === 4.6 && a3.high === 8, a3);
const a5 = L("Pus cells 1-2/hpf 1 - 2 Cells/hpf", true), a6 = L("RBC's NIL Cells/hpf NIL", true);
check("a value glued to its unit (1-2/hpf) and 'Cells/hpf' are read", a5 && a5.text === "1-2" && a5.unit === "/hpf" && a6 && a6.key === "urbc" && a6.unit === "/hpf", [a5, a6]);
const a7 = L("Urine Glucose (Sugar)", true, "METHOD : GLUCOSE OXIDASE PEROXIDASE CHROMOGEN RE- Negative Negative");
check("a name on one line and its value after the lab's method on the next line is read (Urine glucose: Negative)", a7 && a7.key === "uglu" && a7.text === "Negative" && a7.used === 1, a7);
const a8 = L("Colour PALE YELLOW Pale Yellow", true), a9 = L("Albumin Trace", true), a10 = L("Sugar 2+", true), a11 = L("Urine Albumin ++", false);
check("colour, Trace, 2+ and ++ are read (Pale yellow; protein Trace; sugar 2+; urine albumin ++)", a8 && a8.text === "Pale yellow" && a9 && a9.text === "Trace" && a10 && a10.text === "2+" && a11 && a11.key === "uprot" && a11.text === "++", [a8, a9, a10, a11]);
const notU = ["Glucose 95 mg/dL 70-100", "Albumin 4.2 g/dL 3.5 - 5.2", "Protein 7.1 g/dL", "Bilirubin 0.8 mg/dL", "WBC 7.2 10^3/uL", "WBC No abnormal cells seen", "Colour Yellow", "pH 7.4"].map(t => L(t, false));
check("outside a urine section, blood results and a smear note are not read as urine (glucose 95, albumin 4.2, WBC 7.2, 'WBC No abnormal cells seen')", notU.every(x => !x), notU);
check("outside a urine section, a word result with a urine-only meaning is read (Blood Negative, Pus cells 2-3 /hpf)", (L("Blood Negative", false) || {}).key === "ubld" && (L("Pus cells 2-3 /hpf", false) || {}).key === "upus", "");
check("inside a urine section, a blood count like 'WBC 7.2 10^3/uL' is still not a urine count", !L("WBC 7.2 10^3/uL", true), L("WBC 7.2 10^3/uL", true));

// ---------- judging ----------
const st = (key, text, x) => U.status({ key, text, ...(x || {}) });
check("Negative, Nil, Absent, Not seen are normal (OK)", ["Negative", "Nil", "Absent", "Not seen", "Not detected"].every(t => st("uprot", t) === "ok"), "");
check("Trace, 1+, ++, Positive, Present are 'Found' for protein, sugar, ketones, blood, nitrite", ["Trace", "1+", "++", "Positive", "Present"].every(t => ["uprot", "uglu", "uket", "ubld", "unit"].every(k => st(k, t) === "found")), "");
check("pus cells 8-10 with the lab's range 0 to 5 are high; 1-2 are OK", st("upus", "8-10", { high: 5, low: 0 }) === "high" && st("upus", "1-2", { high: 5, low: 0 }) === "ok", "");
check("pus cells 6-8 with no range on the report: no judgment (no checked number to compare with)", st("upus", "6-8") === "none", st("upus", "6-8"));
check("red blood cells with no range: up to 4 per field is OK, 6-8 is high (MedlinePlus: 4 or less)", st("urbc", "2-3") === "ok" && st("urbc", "6-8") === "high", [st("urbc", "2-3"), st("urbc", "6-8")]);
check("pH with no range uses 4.6 to 8.0 (MedlinePlus): 8.5 high, 4.2 low, 6 OK; the lab's range wins (8.5 with 5 to 9 is OK)", st("uph", "8.5") === "high" && st("uph", "4.2") === "low" && st("uph", "6") === "ok" && st("uph", "8.5", { low: 5, high: 9 }) === "ok", "");
check("specific gravity with no range uses 1.005 to 1.030 (MedlinePlus): 1.040 high, 1.002 low, 1.015 OK", st("usg", "1.040") === "high" && st("usg", "1.002") === "low" && st("usg", "1.015") === "ok", "");
check("epithelial cells: Few is OK, Many is Found (MedlinePlus); a count with no number range isn't judged", st("uepi", "Few") === "ok" && st("uepi", "Many") === "found" && st("uepi", "1-2") === "none", "");
check("casts: a few hyaline casts are normal, granular casts present are Found (MedlinePlus)", st("ucast", "Hyaline few") === "ok" && st("ucast", "Present") === "found", "");
check("mucus: small or moderate is normal, large is Found (MedlinePlus)", st("umucus", "Small") === "ok" && st("umucus", "Large") === "found", "");
check("colour and appearance are never judged (shown as on the report)", st("ucolor", "Red") === "none" && st("uapp", "Turbid") === "none", "");
check("an unknown word is not judged (no guessing)", st("uprot", "See note") === "none", "");
const m1 = U.meaning({ key: "unit", text: "Positive" }), m2 = U.meaning({ key: "uprot", text: "Negative" }), m3 = U.meaning({ key: "uket", text: "Large" });
check("a finding says what it may mean and to ask the doctor (nitrite: urinary tract infection); a normal result says nothing", /urinary tract infection/.test(m1) && /doctor/.test(m1) && m2 === "", [m1, m2]);
check("ketones found: says to talk to your doctor soon, mentions diabetes (MedlinePlus)", /doctor soon/.test(m3) && /diabetes/.test(m3), m3);
const srcs = U.ORDER.flatMap(k => U.sources(k)).map(s => s.url);
check("every urine test has a MedlinePlus source", U.ORDER.every(k => U.sources(k).length && U.sources(k).every(s => /^https:\/\/medlineplus\.gov\//.test(s.url))), srcs.length);

// ---------- a whole report ----------
const page = ["Name : Test Person Age : 35 Years", "HAEMATOLOGY", "Haemoglobin  13.6  g/dL  13 - 17", "Red Blood Cells  4.9  million/cumm  4.5 - 5.5",
  "URINE ROUTINE EXAMINATION", "Sample Type : Urine", "Physical Examination", "Colour  PALE YELLOW  Pale Yellow", "Appearance  CLEAR  Clear",
  "Specific gravity  1.020  1.005 - 1.030", "pH  6.5  4.6 - 8.0", "Chemical Examination", "Protein  TRACE  Negative", "Glucose  NEGATIVE  Negative",
  "Ketones  NEGATIVE  Negative", "Blood  NEGATIVE  Negative", "Bilirubin  NEGATIVE  Negative", "Urobilinogen  NORMAL  Normal", "Nitrite  POSITIVE  Negative",
  "Leucocyte Esterase  POSITIVE  Negative", "Microscopic Examination", "Pus cells  10-12  /hpf  0-5", "Red Blood Cells  1-2  /hpf  0-2", "Epithelial cells  2-3  /hpf  Few",
  "Casts  NIL  /lpf  Nil", "Crystals  NIL  Nil", "Bacteria  PRESENT  Nil", "BIOCHEMISTRY", "Sample Type : Serum", "Glucose Fasting  96  mg/dL  70 - 100", "Bilirubin Total  0.8  mg/dL  0.3 - 1.2",
  "Albumin  4.3  g/dL  3.5 - 5.2", "*** End Of Report ***"];
const res = P.parse(page, {}), uk = res.urine.map(u => u.key), tk = res.tests.map(t => t.key);
check("a made-up urine routine page is read: all 18 urine results, each once", uk.length === 18 && new Set(uk).size === 18, uk);
check("blood tests around the urine section are read as before (haemoglobin and RBC count above; fasting glucose, bilirubin and albumin below)", ["hb", "rbc", "glucose", "bili", "alb"].every(k => tk.includes(k)) && res.tests.find(t => t.key === "rbc").value === 4.9, tk);
check("no urine row is read as a blood test or kept under 'Also on your report' (urine RBC 1-2, urine bilirubin, protein Trace)", !res.tests.some(t => t.key === "bili" && t.value !== 0.8) && !(res.other || []).some(o => /gravity|pus|epithelial|ph/i.test(o.name)), res.other);
const by = Object.fromEntries(res.urine.map(u => [u.key, u]));
check("on that page: protein Trace, nitrite and leukocyte esterase Positive and bacteria Present are Found; pus cells 10-12 above 0 to 5 are high",
  U.status(by.uprot) === "found" && U.status(by.unit) === "found" && U.status(by.ule) === "found" && U.status(by.ubact) === "found" && U.status(by.upus) === "high", res.urine.map(u => u.key + ":" + U.status(u)));
// OCR: single spaces, no headings in capitals
const ocr = ["Urine Routine", "Colour Pale yellow", "Specific Gravity 1.025", "Albumin Nil", "Sugar Nil", "Pus Cells 2-4 /hpf", "Epithelial Cells Few", "RBC Nil",
  "Lipid Profile", "Total Cholesterol 182 mg/dL < 200", "HDL Cholesterol 48 mg/dL > 40"];
const ro = P.parse(ocr, {});
check("a photo read with single spaces: 7 urine results, then the lipid profile is read as blood tests (cholesterol 182, HDL 48)", ro.urine.length === 7 && ro.tests.some(t => t.key === "chol" && t.value === 182) && ro.tests.some(t => t.key === "hdl" && t.value === 48), [ro.urine.map(u => u.key), ro.tests.map(t => t.key)]);
const only = P.parse(["Urine Sugar NIL NIL", "Haemoglobin 14.1 g/dL 13 - 17"], {});
check("'Urine Sugar NIL' outside any section is urine; the haemoglobin after it is blood", only.urine.length === 1 && only.urine[0].key === "uglu" && only.tests.some(t => t.key === "hb"), [only.urine, only.tests]);
// the better read
const fr = P.fromRead({ date: "2026-11-12", tests: [{ name: "Urine pH", value: 6.5, low: 4.6, high: 8 }, { name: "Urine Pus cells", value: "8-10", unit: "/hpf", low: 0, high: 5 }, { name: "Glucose", value: "Negative" },
  { name: "Glucose Fasting", value: 96, unit: "mg/dL", low: 70, high: 100 }, { name: "Urine <b>Protein", value: "Trace" }] });
check("the better read: urine results come back as text (pus cells 8-10, glucose Negative) and stay apart from the blood glucose (96)", fr.urine.length === 4 && fr.urine.some(u => u.key === "upus" && u.text === "8-10") && fr.urine.some(u => u.key === "uglu" && u.text === "Negative") && fr.tests.some(t => t.key === "glucose" && t.value === 96) && !fr.urine.some(u => /[<>]/.test(u.name)), fr);
const F = require("../functions/read.js"), cl = F.clean({ tests: [{ name: "X", value: "9" }, { name: "Urine pus cells", value: "2-4" }, { name: "Haemoglobin", value: 13 }] });
check("server: a word or count is kept only for a urine name ('Urine pus cells' 2-4); other text values are still dropped", cl.tests.length === 2 && cl.tests[0].value === "2-4" && /Urine/.test(F.SYSTEM) && /urine/i.test(JSON.stringify(F.SCHEMA)) === false && JSON.stringify(F.SCHEMA).includes('"string"'), cl);
// saved earlier as other results (3.39, 3.40): pH, specific gravity, pus cells move into urine
const old = { id: "o", date: "2026-10-01", tests: [], other: [{ name: "pH", value: 6, unit: "", low: 4.6, high: 8 }, { name: "Specific gravity", value: 1.02, unit: "", low: 1.005, high: 1.03 }, { name: "Pus cells", value: 3, unit: "/hpf", low: 0, high: 5 }, { name: "PLCR", value: 10, unit: "fL", low: 7.5, high: 11.5 }] };
const up = R.stdReport(old);
check("a report saved before (pH, specific gravity, pus cells kept as other results) shows them as urine results; PLCR stays", up.urine && up.urine.length === 3 && up.other.length === 1 && up.other[0].name === "PLCR" && U.status(up.urine.find(u => u.key === "upus")) === "ok", up);
check("saved values are plain: no < or >, at most 40 letters, numbers as numbers", JSON.stringify(U.tidy({ key: "uprot", name: "<i>Protein", text: "x".repeat(60), low: "1", high: "" })) === JSON.stringify({ key: "uprot", name: "iProtein", text: "x".repeat(40), low: 1 }), U.tidy({ key: "uprot", name: "<i>Protein", text: "x".repeat(60), low: "1", high: "" }));
// the PDF page filter keeps a urine-only page
const pdf = fs.readFileSync(path.join(__dirname, "../pdftext.js"), "utf8").replace(/^export /gm, "").replace(/export async function[\s\S]*$/, "");
const score = new Function(pdf + "; return scorePage;")();
check("a PDF page with only a urine test is kept for reading (it has words, not numbers)", score(["Urine Routine", "Ketones Negative Negative", "Nitrite Negative Negative"]) >= 1 && score(["Thank you", "Terms and conditions"]) === 0, "");

// ---------- Ask ----------
const withU = [{ id: "a", date: "2026-12-01", added: "2026-12-01", tests: [{ key: "hb", value: 14, unit: "g/dL", low: 13, high: 17 }], urine: [{ key: "upus", text: "10-12", unit: "/hpf", low: 0, high: 5 }, { key: "uglu", text: "Nil" }] }];
const noU = [{ id: "b", date: "2026-12-01", added: "2026-12-01", tests: [{ key: "hb", value: 14, unit: "g/dL", low: 13, high: 17 }] }];
const q1 = S.answer("pus cells in urine", withU), q2 = S.answer("sugar in urine", withU), q3 = S.answer("urine test", noU), q4 = S.answer("पेशाब की जांच", withU), q5 = S.answer("which medicine for urine infection", withU);
check("Ask: 'pus cells in urine' and 'sugar in urine' answer from the urine test, not the blood sugar test", q1.kind === "urine" && q1.urine && q1.urine.list.length === 2 && q2.kind === "urine" && !q2.found.length, [q1.kind, q2.kind]);
check("Ask: no urine test in the reports → names the test to ask for (urine routine)", q3.kind === "urine" && q3.urine === null, q3);
check("Ask: Hindi 'पेशाब की जांच' is understood as the urine test", q4.kind === "urine", q4.kind);
check("Ask: a medicine question about urine gets the ask-your-doctor note, never a medicine", q5.meds === true && q5.kind !== "urine", [q5.kind, q5.meds]);
check("Ask: a finding on the urine test is listed first (pus cells high before glucose Nil)", q1.urine.list[0].key === "upus" && q1.urine.list[0].st === "high", q1.urine.list);

// ---------- screens ----------
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const [dev, scheme, lang] of [["Pixel 7", "light", "en"], ["Galaxy S8", "dark", "en"], ["Pixel 7", "dark", "hi"]]) {
    const tag = dev === "Pixel 7" && scheme === "light" ? "" : ` (${dev}, ${scheme}${lang === "hi" ? ", Hindi" : ""})`;
    const ctx = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await ctx.addInitScript(lang => { localStorage.setItem("reset84cele", "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); localStorage.setItem("reset84lang", lang); }, lang);
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    await p.evaluate(() => {
      state = shape({ start: add(TODAY, -20), reports: [
        { id: "u1", date: add(TODAY, -40), added: add(TODAY, -40), lab: "T", tests: [{ key: "hb", name: "Haemoglobin", value: 13.8, unit: "g/dL", low: 13, high: 17 }], urine: [{ key: "uprot", text: "Negative" }] },
        { id: "u2", date: add(TODAY, -3), added: add(TODAY, -3), lab: "T", tests: [{ key: "hb", name: "Haemoglobin", value: 14.1, unit: "g/dL", low: 13, high: 17 }],
          urine: [{ key: "ucolor", name: "Colour", text: "Pale yellow" }, { key: "uph", name: "pH", text: "6.0", low: 4.6, high: 8 }, { key: "uprot", name: "Protein", text: "Trace", ref: "Negative" },
            { key: "uglu", name: "Glucose", text: "Negative", ref: "Negative" }, { key: "upus", name: "Pus cells", text: "10-12", unit: "/hpf", low: 0, high: 5 }, { key: "urbc", name: "Red Blood Cells", text: "Nil", unit: "/hpf", low: 0, high: 2 }],
          other: [{ name: "Specific gravity", value: 1.02, unit: "", low: 1.005, high: 1.03 }] }],
        profile: {}, plan: {} });
      persist(); render(); show("health");
    });
    await p.waitForTimeout(300);
    await p.evaluate(() => HealthUI.showPane("all")); await p.waitForTimeout(200);
    let r = await p.evaluate(() => { const g = document.querySelector('#hBody [data-pane="all"] .rurine');
      return g ? { open: g.open, rows: [...g.querySelectorAll(".urow")].map(x => ({ k: x.dataset.u, cls: x.className, t: x.innerText.replace(/\s+/g, " ") })), note: g.querySelector("p.note").innerText, src: [...g.querySelectorAll(".srcs a")].map(a => a.href) } : null; });
    check("All results: a 'Urine test' group shows the newest urine test, open when something was found" + tag, r && r.open === true && r.rows.length === 7, r);
    check("All results: findings come first (pus cells high, protein Trace Found), each with what it may mean" + tag, r && /upus|uprot/.test(r.rows[0].k) && /upus|uprot/.test(r.rows[1].k) && r.rows.slice(0, 2).every(x => /st-high/.test(x.cls) && /doctor|डॉक्टर/.test(x.t)), r && r.rows.slice(0, 2));
    check("All results: the specific gravity saved before as an other result is in the urine group now, not under 'Also on your report'" + tag, r && r.rows.some(x => x.k === "usg") && !(await p.evaluate(() => !!document.querySelector('#hBody .rother'))), r && r.rows.map(x => x.k));
    check("All results: colour is shown without a judgment, glucose Negative is OK" + tag, r && /st-none/.test(r.rows.find(x => x.k === "ucolor").cls) && /st-ok/.test(r.rows.find(x => x.k === "uglu").cls), r && r.rows.map(x => x.k + ":" + x.cls));
    check("All results: the urine group links its MedlinePlus sources (urinalysis, protein, nitrite pages)" + tag, r && r.src.some(u => /003579/.test(u)) && r.src.some(u => /protein-in-urine/.test(u)), r && r.src);
    check("All results: the blood tests are unchanged (haemoglobin 14.1 Normal)" + tag, await p.evaluate(() => !!document.querySelector('#hBody [data-pane="all"] [data-m="hb"]')), "");
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ur-all-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    // reports list and summary
    await p.evaluate(() => HealthUI.showPane("tests")); await p.waitForTimeout(150);
    r = await p.evaluate(() => document.querySelector('#hBody [data-pane="tests"]').innerText);
    check("Your reports: a report with a urine test says so" + tag, /urine test|यूरिन टेस्ट/.test(r), r.slice(0, 300));
    await p.click('#hBody [data-sum="u2"]'); await p.waitForTimeout(300);
    r = await p.evaluate(() => { const c = document.querySelector("#sheetIn .ucard"); return c ? c.innerText : ""; });
    check("report summary: the urine test card lists that report's urine results with what a finding may mean" + tag, /Pus cells|पस सेल/.test(r) && /(doctor|डॉक्टर)/.test(r), r.slice(0, 200));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ur-sum-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await p.click('#sheet [data-x="close"]'); await p.waitForTimeout(150);
    // review: read a page, correct one, remove one, save
    await p.evaluate(() => { window.__res = ResetParse.parse(["Haemoglobin 12.1 g/dL 13 - 17", "Albumin 4.1 g/dL 3.5 - 5.2", "Total Cholesterol 182 mg/dL < 200", "HDL Cholesterol 48 mg/dL > 40", "Triglycerides 140 mg/dL < 150",
      "URINE ROUTINE", "Colour Pale yellow", "Protein Negative Negative", "Glucose Negative Negative", "Pus cells 2-4 /hpf 0-5", "Epithelial cells Few"], {}); });
    await p.evaluate(() => HealthUI.review(window.__res)); await p.waitForTimeout(200);
    r = await p.evaluate(() => ({ rows: [...document.querySelectorAll("#rvUrineList .rv")].map(x => x.innerText.replace(/\s+/g, " ")), count: document.getElementById("rvCount").innerText }));
    check("review: the urine results are listed to check, and the count line says they are kept below" + tag, r.rows.length === 5 && /(urine results are kept below|यूरिन के \d+ नतीजे नीचे रखे गए हैं)/.test(r.count), r);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ur-review-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await p.fill('#rvUrineList [data-ui="1"]', "1+"); await p.waitForTimeout(100);
    r = await p.evaluate(() => document.querySelectorAll("#rvUrineList .rv")[1].className);
    check("review: correcting protein to 1+ turns it into a finding at once" + tag, /st-high/.test(r), r);
    await p.click('#rvUrineList [data-urm="0"]'); await p.waitForTimeout(100);
    await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(400);
    r = await p.evaluate(() => { const rep = state.reports[state.reports.length - 1]; return { urine: rep.urine, keys: rep.tests.map(t => t.key) }; });
    check("save: the report keeps its urine results as corrected (protein 1+), without the removed one (colour), next to the blood tests" + tag, r.urine && r.urine.length === 4 && r.urine.find(u => u.key === "uprot").text === "1+" && !r.urine.some(u => u.key === "ucolor") && r.keys.includes("hb"), r);
    // a urine-only report can be saved
    await p.evaluate(() => HealthUI.review({ date: TODAY, lab: "", tests: [], other: [], urine: [{ key: "uglu", name: "Glucose", text: "Nil" }], count: 0, doubtful: 0 })); await p.waitForTimeout(150);
    await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(400);
    r = await p.evaluate(() => { const rep = state.reports[state.reports.length - 1]; return { n: state.reports.length, urine: rep.urine, tests: rep.tests.length }; });
    check("save: a report with only a urine test can be saved" + tag, r.n === 4 && r.urine && r.urine.length === 1 && r.tests === 0, r);
    // Results still works with a urine-only report as the newest
    await p.evaluate(() => HealthUI.showPane("all")); await p.waitForTimeout(150);
    r = await p.evaluate(() => [...document.querySelectorAll('#hBody .rurine .urow')].map(x => x.dataset.u));
    check("All results: after a urine-only report, the urine group shows that newest urine test (glucose Nil)" + tag, r.length === 1 && r[0] === "uglu", r);
    // Ask
    await p.evaluate(() => ResetSearch.open(I18N.lang === "hi" ? "पेशाब में पस सेल" : "pus cells in urine")); await p.waitForTimeout(300);
    r = await p.evaluate(() => document.getElementById("askOut").innerText);
    check("Ask: 'pus cells in urine' shows your urine test with its date" + tag, /(Your urine test from|आपका यूरिन टेस्ट)/.test(r) && /(Glucose|ग्लूकोज़)/.test(r), r.slice(0, 200));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ur-ask-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await p.evaluate(() => ResetSearch.close());
    // no sideways scroll; Hindi: no English left in the urine group
    await p.evaluate(() => { state.reports = state.reports.slice(0, 2); persist(); render(); HealthUI.showPane("all"); }); await p.waitForTimeout(200);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check("Results has no sideways scroll with the urine group" + tag, !ov, "");
    if (lang === "hi") {
      r = await p.evaluate(() => { const g = document.querySelector("#hBody .rurine"); const c = g.cloneNode(true); c.querySelectorAll("[translate=no], .srcs").forEach(x => x.remove()); return c.innerText; });
      const left = (r.match(/[A-Za-z]{3,}/g) || []).filter(w => !/^(pH|hpf|lpf|MedlinePlus)$/i.test(w));
      check("Hindi: the urine group has no English left (apart from pH and units)", !left.length, left);
    }
    await ctx.close();
  }
  check("no page errors", !errs.length, errs);
  await b.close();
  console.log(fail ? `\n${fail} FAILED` : "\nAll urine checks passed");
  process.exit(fail ? 1 : 0);
})();
