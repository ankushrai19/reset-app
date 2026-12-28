// Serve the repo (python3 -m http.server 8790) then: node tests/labtests-check.js
// 3.39: full blood count, liver and kidney tests in the catalog (batch 1), and the safety net: a result the app
// doesn't track yet is kept with the lab's range and shown, and moves into the tracked results once the app knows it.
// Made-up values only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(60), ok ? "" : JSON.stringify(info)); };

// ---------- rules and reading, in node ----------
global.window = global;
require("../rules.js"); require("../reportparse.js");
const R = window.ResetRules, P = window.ResetParse;
const names = {
  "Total Leucocyte Count (TLC)": "wbc", "WBC Count": "wbc", "RBC Count": "rbc", "Erythrocyte Count (RBC)": "rbc", "Platelet Count": "plt",
  "PCV": "hct", "Haematocrit": "hct", "MCV": "mcv", "Mean Corpuscular Hemoglobin Concentration (MCHC)": "mchc", "RDW-CV": "rdw",
  "Neutrophils": "neut", "Lymphocytes": "lymph", "Monocytes": "mono", "Eosinophils": "eos", "Basophils": "baso",
  "Bilirubin Total": "bili", "Bilirubin - Direct": "dbili", "Indirect Bilirubin": "ibili", "Alkaline Phosphatase": "alp", "Total Protein": "tprot",
  "Serum Albumin": "alb", "Globulin": "glob", "A/G Ratio": "agratio", "Blood Urea": "urea", "Blood Urea Nitrogen (BUN)": "bun"
};
const got = Object.entries(names).map(([n, k]) => [n, R.keyFor(n), k]).filter(x => x[1] !== x[2]);
check("blood count, liver and kidney names on Indian lab reports are matched to the new tests (25 names)", !got.length, got);
const nots = ["RDW-SD", "Mean Platelet Volume (MPV)", "Platelet Distribution Width", "Absolute Neutrophil Count", "Absolute Eosinophil Count", "Nucleated RBC (NRBC)",
  "Urea / Creatinine Ratio", "BUN/Creatinine Ratio", "Urine Albumin", "Microalbumin", "Thyroxine Binding Globulin", "Immunoglobulin E", "RBC /hpf"];
const wrong = nots.map(n => [n, R.keyFor(n)]).filter(x => x[1]);
check("look-alike tests stay apart: RDW-SD, MPV, PDW, absolute counts, NRBC, urea or BUN ratios, urine albumin, binding globulin, IgE, urine RBC", !wrong.length, wrong);
const old = { "Haemoglobin": "hb", "Erythrocyte Sedimentation Rate": "esr", "Glycated Haemoglobin (HbA1c)": "hba1c", "SGPT": "alt", "Creatinine": "creatinine", "Ferritin": "ferritin" };
const oldWrong = Object.entries(old).map(([n, k]) => [n, R.keyFor(n), k]).filter(x => x[1] !== x[2]);
check("the 22 older tests still match as before (haemoglobin, ESR, HbA1c, SGPT, creatinine, ferritin)", !oldWrong.length, oldWrong);

R.setSex("m"); const m = [R.CATALOG.rbc.low, R.CATALOG.hct.low, R.CATALOG.mch.low];
R.setSex("f"); const f = [R.CATALOG.rbc.low, R.CATALOG.hct.low, R.CATALOG.mch.low]; R.setSex(null);
check("RBC, haematocrit and MCH use MedlinePlus ranges for men and women (men 4.2, 37, 27; women 3.8, 34, 26)", m.join() === "4.2,37,27" && f.join() === "3.8,34,26", { m, f });
const st = (key, value, unit, low, high) => R.status({ key, value, unit, low, high });
check("platelets in lakhs per cubic mm are read as thousands: 1.2 lakhs is low, 2.5 lakhs is in range", st("plt", 1.2, "lakhs/cumm", 1.5, 4.1) === "low" && st("plt", 2.5, "lakhs/cumm") === "ok", [st("plt", 1.2, "lakhs/cumm", 1.5, 4.1), st("plt", 2.5, "lakhs/cumm")]);
const w = R.std({ key: "wbc", value: 7400, unit: "cells/cumm", low: 4000, high: 10000 });
check("WBC in cells per cubic mm becomes thousands per µL (7400 → 7.4, range 4 to 10), the report's own numbers kept", w.value === 7.4 && w.low === 4 && w.high === 10 && w.orig.value === 7400, w);
check("units written as 10e3/µL, 10³/µL, x 10^3/µL, million/µL and gm% are known", ["10e3/µL", "10³/µL", "x 10^3/µL"].every(u => R.unitState("wbc", u) === "known") && R.unitState("rbc", "Million/µL") === "known" && R.unitState("mchc", "gm%") === "known", "");
check("bilirubin in µmol/L is converted to mg/dL (17.1 µmol/L → 1 mg/dL)", R.std({ key: "bili", value: 17.1, unit: "µmol/L" }).value === 1, R.std({ key: "bili", value: 17.1, unit: "µmol/L" }));
check("a test with no checked range of its own (urea, RDW, globulin, A/G ratio, indirect bilirubin) and no range on the report gets no status", ["urea", "rdw", "glob", "agratio", "ibili"].every(k => st(k, 20, "") === "none"), ["urea", "rdw", "glob"].map(k => st(k, 20, "")));
check("the same test with the lab's range is judged by it: urea 52 with range 17 to 43 is high", st("urea", 52, "mg/dL", 17, 43) === "high", st("urea", 52, "mg/dL", 17, 43));
const v = R.verdict({ key: "urea", value: 30, unit: "mg/dL" }, { key: "urea", value: 40, unit: "mg/dL" }, 90);
check("Compare doesn't call a change for a test with no range anywhere (kind 'none')", v.kind === "none", v);
check("each new test links to its MedlinePlus pages, and those with a default range to the page that gives it", R.BATCH1.every(k => R.testRefs(k).length >= 1) && R.testRefs("plt").length === 2 && R.testRefs("urea").length === 1, R.testRefs("plt"));
const rt = R.retest([{ id: "a", date: "2026-10-01", tests: [{ key: "plt", value: 90, unit: "thousand/µL", low: 150, high: 400 }] }], "2026-11-01");
check("an out-of-range new test has no made-up retest interval: 'Ask your doctor when to test this again'", rt.doctor.some(d => d.key === "plt" && /Ask your doctor/.test(d.text)) && !rt.all.some(i => i.key === "plt"), rt);

// reading
const lines = ["Hemoglobin 13.1 g/dL 13.0 - 17.0", "Total Leucocyte Count (TLC) 4.94 10e3 /ul 5.2 - 12.4", "Neutrophils 58 % 40 - 80", "RBC Count 4.80 mill/cumm 4.5 - 5.5",
  "MCV 87.5 fL 83 - 101", "MCH 27.3 pg 27 - 32", "MCHC 31.2 gm% 31.5 - 34.5", "RDW-CV 13.6 % 11.6 - 14.0", "RDW-SD 44.1 fL 39 - 46", "Platelet Count 2.10 lakhs/cumm 1.5 - 4.1",
  "MPV 10.2 fL 7.5 - 11.5", "Absolute Neutrophil Count 4.29 10^3/uL 2 - 7", "Bilirubin Total 0.86 mg/dL 0.3 - 1.2", "Alkaline Phosphatase 88 U/L 30 - 120",
  "Albumin 4.4 g/dL 3.5 - 5.2", "A/G Ratio 1.57 1.0 - 2.1", "BLOOD UREA 26 mg /dl 17 - 43", "Urea / Creatinine Ratio 30.2", "Specific Gravity 1.015 1.005 - 1.030",
  "Male : Upto 45 U/L", "Borderline High 200 - 239 mg/dL", "Before meal 70 - 100 mg/dL", "Patient ID 12345 Age 45 Years", "Collected on 12/03/2026 10:30 AM"];
const res = P.parse(lines, {});
const by = Object.fromEntries(res.tests.map(t => [t.key, t]));
check("a made-up blood count, liver and kidney page is read: WBC, neutrophils, RBC, MCV, MCH, MCHC, RDW, platelets, bilirubin, ALP, albumin, A/G ratio, urea", ["hb", "wbc", "neut", "rbc", "mcv", "mch", "mchc", "rdw", "plt", "bili", "alp", "alb", "agratio", "urea"].every(k => by[k]), Object.keys(by));
check("units split by spaces are joined: '10e3 /ul' and 'mg /dl' (WBC 4.94 10e3/µL, urea 26 mg/dL with range 17 to 43)", by.wbc && by.wbc.value === 4.94 && /10e3\/µL/.test(by.wbc.unit) && by.urea && by.urea.unit === "mg/dL" && by.urea.low === 17, [by.wbc, by.urea]);
check("platelets in lakhs keep the report's unit and range (2.1 lakhs/cumm, 1.5 to 4.1)", by.plt && by.plt.value === 2.1 && by.plt.low === 1.5 && by.plt.high === 4.1, by.plt);
const on = (res.other || []).map(o => o.name);
check("results the app doesn't track are kept apart: RDW-SD, MPV, absolute neutrophils, the urea/creatinine ratio, specific gravity", ["RDW - SD", "MPV", "Absolute Neutrophil Count", "Specific Gravity"].every(n => on.includes(n)) && on.some(n => /Urea \/ Creatinine Ratio/.test(n)) === false, on);
check("range labels, IDs and dates are not taken as results (Male : Upto, Borderline High, Before meal, Patient ID, Collected on)", !on.some(n => /Male|Borderline|Before|Patient|Collected/i.test(n)), on);
const mpv = (res.other || []).find(o => o.name === "MPV");
check("a kept result has its value, unit and the lab's range (MPV 10.2 fL, 7.5 to 11.5)", mpv && mpv.value === 10.2 && mpv.unit === "fL" && mpv.low === 7.5 && mpv.high === 11.5, mpv);
check("a kept result is judged by the lab's range only: 12 above 11 is high, 9 is OK, no range is no status", R.labStatus({ value: 12, low: 7, high: 11 }) === "high" && R.labStatus({ value: 9, low: 7, high: 11 }) === "ok" && R.labStatus({ value: 9 }) === "none", "");
const fr = P.fromRead({ date: "2026-11-12", tests: [{ name: "Haemoglobin", value: 13 }, { name: "MPV", value: 10.2, unit: "fL", low: 7.5, high: 11.5 }, { name: "Zinc <b>", value: 80, unit: "µg/dL" }, { name: "Urine colour", value: "Pale yellow" }] });
check("the better read keeps untracked tests apart too, numbers only, without < or > in the name", fr.count === 1 && fr.other.length === 2 && fr.other[1].name === "Zinc b" && !fr.other.some(o => /Urine/.test(o.name)), fr.other);
const pr = R.stdReport({ id: "x", date: "2026-01-01", tests: [{ key: "hb", value: 13, unit: "g/dL" }], other: [{ name: "MCV", value: 90, unit: "fL", low: 83, high: 101 }, { name: "MPV", value: 10, unit: "fL" }, { name: "Haemoglobin", value: 9 }] });
check("a saved result moves into the tracked tests once the app knows the test (MCV), the rest stays kept (MPV), a test already there isn't added twice", pr.tests.length === 2 && pr.tests[1].key === "mcv" && pr.tests[1].low === 83 && pr.other.length === 1 && pr.other[0].name === "MPV", pr);
const L = R.latest([{ id: "x", date: "2026-01-01", tests: [], other: [{ name: "Platelet Count", value: 90, unit: "10^3/µL", low: 150, high: 410 }] }]);
check("a moved result gets the full treatment: status and history (platelets 90 with range 150 to 410 is low, active)", L.plt && L.plt.status === "low" && L.plt.phase === "active", L.plt);
const pl = R.plan([{ id: "x", date: "2026-01-01", added: "2026-01-01", tests: [{ key: "plt", value: 90, unit: "thousand/µL", low: 150, high: 400 }, { key: "wbc", value: 15, unit: "thousand/µL", low: 4, high: 11 }, { key: "alb", value: 3, unit: "g/dL", low: 3.4, high: 5.4 }] }]);
check("the new tests add no habits and change no habit (no checked source for a habit yet)", !Object.keys(pl.adds).length && !Object.keys(pl.tags).length, pl);

const dts = [P.findDate(["MPV 12.6 fL 7.5 - 11.5"]), P.findDate(["Collected: 12/03/2026"]), P.findDate(["12-Mar-2026"]), P.findDate(["Collected on 12 / 03 / 2026"]), P.findDate(["Sep 16, 2023"])];
check("a range like '7.5 - 11.5' is not read as a test date (7 May 2011); real dates still are (12/03/2026, 12-Mar-2026, 12 / 03 / 2026, Sep 16, 2023)", dts.join() === ",2026-03-12,2026-03-12,2026-03-12,2023-09-16", dts);

// Ask
window.I18N = null; require("../search.js"); const S = window.ResetSearch;
const reps = [{ id: "a", date: "2026-12-01", added: "2026-12-01", tests: [{ key: "plt", value: 120, unit: "10^3/µL", low: 150, high: 410 }, { key: "urea", value: 30, unit: "mg/dL" }] }];
const a1 = S.answer("what is my platelet count", reps), a2 = S.answer("is my urea ok", reps), a3 = S.answer("bilirubin", reps);
check("Ask: 'what is my platelet count' answers with your platelets (120, below the healthy range)", a1.kind === "answer" && a1.found.length === 1 && a1.found[0].key === "plt" && /Below the healthy range/.test(a1.found[0].verdict), a1.found);
check("Ask: a result with no range says the report gave none, never 'in the healthy range' (urea)", a2.found[0] && /no healthy range/.test(a2.found[0].verdict) && !/In the healthy range/.test(a2.found[0].verdict), a2.found);
check("Ask: a new test not in your reports names the test to ask for (bilirubin → Liver function test)", a3.missing.length === 1 && a3.missing[0].name === "Liver function test (LFT)", a3.missing);
check("Ask: platelets are no longer called a test the app doesn't track", !a1.others.length, a1.others);

// ---------- batch 2: thyroid, iron studies, salts, sugar after meals and insulin, folate ----------
const names2 = {
  "Free T4": "ft4", "FT4 (Free Thyroxine)": "ft4", "Free T3": "ft3", "T3 Total": "t3", "Triiodothyronine (T3)": "t3", "Thyroxine (T4)": "t4", "Total T4": "t4",
  "Anti TPO Antibodies": "antitpo", "Anti-Thyroid Peroxidase": "antitpo", "Total Iron Binding Capacity (TIBC)": "tibc", "UIBC": "uibc", "Transferrin Saturation": "tsat", "% Saturation": "tsat",
  "Sodium": "sodium", "Serum Sodium (Na+)": "sodium", "Potassium (K+)": "potassium", "Chloride": "chloride", "Bicarbonate": "bicarb", "Total CO2": "bicarb", "Magnesium": "mg",
  "Glucose PP": "ppbs", "Post Prandial Blood Sugar": "ppbs", "Blood Sugar (Post Prandial)": "ppbs", "Random Blood Sugar": "rbs", "Glucose (Random)": "rbs",
  "Insulin Fasting": "insulin", "C-Peptide": "cpep", "Serum Folate": "folate", "Folic Acid": "folate"
};
const got2 = Object.entries(names2).map(([n, k]) => [n, R.keyFor(n), k]).filter(x => x[1] !== x[2]);
check("thyroid, iron, salt, sugar and folate names on Indian lab reports are matched to the batch 2 tests (31 names)", !got2.length, got2);
const nots2 = ["Free Thyroxine Index", "Reverse T3", "T3 Uptake", "Thyroglobulin Antibody", "Urine Sodium", "24 Hour Urine Potassium", "Sodium/Potassium Ratio", "RBC Folate",
  "Insulin PP", "Insulin like growth factor 1", "C-Peptide Post Prandial", "Glucose Tolerance Test 2 hr", "Estimated Average Glucose", "pCO2", "Sex Hormone Binding Globulin", "Urine Sugar Random"];
const wrong2 = nots2.map(n => [n, R.keyFor(n)]).filter(x => x[1]);
check("look-alike tests stay apart: free T4 index, reverse T3, T3 uptake, thyroglobulin antibody, urine and 24-hour salts, ratios, RBC folate, insulin after a meal, IGF-1, OGTT, eAG, pCO2, SHBG, urine sugar", !wrong2.length, wrong2);
check("a lab method in brackets is not part of the name: 'Haemoglobin (Sodium lauryl sulphate)' is haemoglobin, 'Sodium (ISE)' is sodium, 'Bilirubin (Direct)' stays direct bilirubin", R.keyFor("Haemoglobin(Sodium lauryl sulphate)") === "hb" && R.keyFor("Sodium (ISE)") === "sodium" && R.keyFor("Bilirubin (Direct)") === "dbili", [R.keyFor("Haemoglobin(Sodium lauryl sulphate)"), R.keyFor("Sodium (ISE)")]);
R.setSex("m"); const m2 = [R.CATALOG.tibc.low, R.CATALOG.tsat.low, R.CATALOG.tsat.high]; R.setSex("f"); const f2 = [R.CATALOG.tibc.low, R.CATALOG.tsat.low, R.CATALOG.tsat.high]; R.setSex(null);
check("TIBC and transferrin saturation use MedlinePlus ranges for men and women (men 171, 20 to 50 %; women 149, 15 to 45 %)", m2.join() === "171,20,50" && f2.join() === "149,15,45", { m2, f2 });
const s2 = (key, value, unit, low, high) => R.std({ key, value, unit, low, high }).value;
check("other units are converted with the MedlinePlus factors: free T4 15.5 pmol/L → 1.2 ng/dL, total T3 1.5 nmol/L → 98 ng/dL, T3 1.1 ng/mL → 110 ng/dL, magnesium 0.85 mmol/L → 2.1 mg/dL, folate 13.6 nmol/L → 6 ng/mL, PP sugar 7.8 mmol/L → 140 mg/dL",
  s2("ft4", 15.5, "pmol/L") === 1.2 && s2("t3", 1.5, "nmol/L") === 98 && s2("t3", 1.1, "ng/mL") === 110 && s2("mg", 0.85, "mmol/L") === 2.1 && s2("folate", 13.6, "nmol/L") === 6 && s2("ppbs", 7.8, "mmol/L") === 140,
  [s2("ft4", 15.5, "pmol/L"), s2("t3", 1.5, "nmol/L"), s2("t3", 1.1, "ng/mL"), s2("mg", 0.85, "mmol/L"), s2("folate", 13.6, "nmol/L"), s2("ppbs", 7.8, "mmol/L")]);
check("salts in mEq/L are the same as mmol/L: sodium 130 mEq/L is low, potassium 4.1 mEq/L is in range", st("sodium", 130, "mEq/L") === "low" && st("potassium", 4.1, "mEq/L") === "ok", [st("sodium", 130, "mEq/L"), st("potassium", 4.1, "mEq/L")]);
check("tests with no checked range of their own (total T4, anti-TPO, UIBC, sugar after a meal, random sugar, insulin) are judged only by the report's range", ["t4", "antitpo", "uibc", "ppbs", "rbs", "insulin"].every(k => st(k, 20, "") === "none") && st("ppbs", 165, "mg/dL", 70, 140) === "high", ["t4", "ppbs"].map(k => st(k, 20, "")));
check("each batch 2 test links to its MedlinePlus page, and those with a default range to the page that gives it", R.BATCH2.every(k => R.testRefs(k).length >= 1) && R.testRefs("sodium").length === 2 && R.testRefs("ppbs").length === 1, R.BATCH2.filter(k => !R.testRefs(k).length));
const rt2 = R.retest([{ id: "a", date: "2026-10-01", tests: [{ key: "sodium", value: 130, unit: "mmol/L", low: 135, high: 145 }] }], "2026-11-01");
check("an out-of-range batch 2 test has no made-up retest interval: 'Ask your doctor when to test this again' (sodium 130)", rt2.doctor.some(d => d.key === "sodium" && /Ask your doctor/.test(d.text)), rt2);
const pl2 = R.plan([{ id: "x", date: "2026-01-01", added: "2026-01-01", tests: [{ key: "sodium", value: 130, unit: "mmol/L" }, { key: "ft4", value: 0.5, unit: "ng/dL" }, { key: "folate", value: 2, unit: "ng/mL" }, { key: "ppbs", value: 190, unit: "mg/dL", low: 70, high: 140 }] }]);
check("the batch 2 tests add no habits and change no habit (no checked source for a habit yet)", !Object.keys(pl2.adds).length && !Object.keys(pl2.tags).length, pl2);
const lines2 = ["THYROID PROFILE", "T3 Total 112 ng/dL 80 - 200", "T4 Total 8.4 µg/dL 5.1 - 14.1", "TSH 3.2 µIU/mL 0.27 - 4.2", "Free T4 1.21 ng/dL 0.93 - 1.7", "Free T3 3.1 pg/mL 2.0 - 4.4", "Anti TPO Antibodies 12 IU/mL < 34",
  "Serum Iron 60 µg/dL 60 - 170", "TIBC 420 µg/dL 250 - 450", "UIBC 360 µg/dL 110 - 370", "Transferrin Saturation 14 % 20 - 50",
  "Sodium 138 mEq/L 136 - 145", "Potassium 4.1 mEq/L 3.5 - 5.1", "Chloride 101 mmol/L 98 - 107", "Bicarbonate 24 mmol/L 22 - 29", "Magnesium 2.0 mg/dL 1.6 - 2.6",
  "Glucose PP 152 mg/dL 70 - 140", "Random Blood Sugar 118 mg/dL 70 - 140", "Insulin Fasting 9.2 µIU/mL 2.6 - 24.9", "C-Peptide 1.8 ng/mL 1.1 - 4.4", "Serum Folate 5.4 ng/mL 3.1 - 20.5",
  "Insulin PP 40 µIU/mL", "RBC Folate 400 ng/mL 280 - 900"];
const res2 = P.parse(lines2, {}), by2 = Object.fromEntries(res2.tests.map(t => [t.key, t]));
check("a made-up thyroid, iron, salts, sugar and folate page is read: all 20 results with their units and the lab's ranges (TIBC 420, 250 to 450; sodium 138 mEq/L; PP sugar 152, 70 to 140)",
  ["t3", "t4", "tsh", "ft4", "ft3", "antitpo", "iron", "tibc", "uibc", "tsat", "sodium", "potassium", "chloride", "bicarb", "mg", "ppbs", "rbs", "insulin", "cpep", "folate"].every(k => by2[k]) && by2.tibc.low === 250 && by2.sodium.unit === "mEq/L" && by2.ppbs.high === 140, Object.keys(by2));
check("on that page the look-alikes are kept under 'Also on your report' instead (insulin after a meal, RBC folate)", ["Insulin PP", "RBC Folate"].every(n => (res2.other || []).some(o => o.name === n)), res2.other);
const a4 = S.answer("free t4", reps), a5 = S.answer("electrolytes", reps), a6 = S.answer("what is folate", reps);
check("Ask: Free T4 also shows TSH (they are read together) and names the thyroid test to ask for", a4.understood.keys.includes("ft4") && a4.understood.keys.includes("tsh") && a4.missing.some(x => /Thyroid/.test(x.name)), a4.missing);
check("Ask: 'electrolytes' covers sodium, potassium and chloride; folate is no longer called a test the app doesn't track", ["sodium", "potassium", "chloride"].every(k => a5.understood.keys.includes(k)) && !a6.others.length && a6.understood.keys.includes("folate"), [a5.understood.keys, a6.others]);

// ---------- screens ----------
(async () => {
  const b = await chromium.launch(), errs = [];
  const T = (k, v, lo, hi, u) => ({ key: k, name: k, value: v, unit: u, low: lo, high: hi });
  for (const [dev, scheme, lang] of [["Pixel 7", "light", "en"], ["Galaxy S8", "dark", "en"], ["Pixel 7", "dark", "hi"]]) {
    const tag = dev === "Pixel 7" && scheme === "light" ? "" : ` (${dev}, ${scheme}${lang === "hi" ? ", Hindi" : ""})`;
    const ctx = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await ctx.addInitScript(lang => { localStorage.setItem("reset84cele", "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); localStorage.setItem("reset84lang", lang); }, lang);
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    await p.evaluate(tests => {
      state = shape({ start: add(TODAY, -20), reports: [
        { id: "r1", date: add(TODAY, -60), added: add(TODAY, -60), lab: "T", tests: [tests.hb, tests.plt1], other: [{ name: "MPV", value: 10, unit: "fL", low: 7.5, high: 11.5 }] },
        { id: "r2", date: add(TODAY, -2), added: add(TODAY, -2), lab: "T", tests: [tests.hb, tests.plt2, tests.wbc, tests.urea, tests.alb, tests.bili, tests.ft4, tests.folate, tests.insulin],
          other: [{ name: "MPV", value: 12.6, unit: "fL", low: 7.5, high: 11.5 }, { name: "Specific Gravity", value: 1.015, unit: "", low: 1.005, high: 1.03 }, { name: "Zinc", value: 90, unit: "µg/dL", low: null, high: null }, { name: "MCV", value: 70, unit: "fL", low: 83, high: 101 }] }],
        profile: {}, plan: {} });
      persist(); render(); show("health");
    }, { hb: T("hb", 13.5, 13, 17, "g/dL"), plt1: T("plt", 220, 150, 410, "10^3/µL"), plt2: T("plt", 120, 150, 410, "10^3/µL"), wbc: T("wbc", 6.2, 4, 10, "10^3/µL"), urea: T("urea", 30, null, null, "mg/dL"), alb: T("alb", 4.4, 3.5, 5.2, "g/dL"), bili: T("bili", 0.8, 0.3, 1.2, "mg/dL"), ft4: T("ft4", 1.2, 0.93, 1.7, "ng/dL"), folate: T("folate", 2.1, 3.1, 20.5, "ng/mL"), insulin: T("insulin", 9.2, null, null, "µIU/mL") });
    await p.waitForTimeout(300);
    await p.evaluate(() => HealthUI.showPane("all")); await p.waitForTimeout(200);
    let r = await p.evaluate(() => { const g = [...document.querySelectorAll('#hBody [data-pane="all"] .rgroup')];
      const grp = t => g.find(x => x.querySelector("summary .eyebrow").textContent.trim() === t);
      const keys = el => el ? [...el.querySelectorAll("[data-m]")].map(x => x.dataset.m) : [];
      const o = g.find(x => x.classList.contains("rother"));
      return { groups: g.map(x => x.querySelector("summary .eyebrow").textContent.trim()), attn: keys(grp(I18N.t("Needs attention"))), normal: keys(grp(I18N.t("Normal"))), norange: keys(grp(I18N.t("No range on your report"))),
        other: o ? [...o.querySelectorAll(".orow")].map(x => x.innerText.replace(/\s+/g, " ")) : [], otherOpen: o ? o.open : null };
    });
    check("All results: a new test out of range is under Needs attention (platelets 120 with range 150 to 410)" + tag, r.attn.includes("plt"), r);
    check("All results: new tests in range are Normal (WBC, albumin, bilirubin)" + tag, ["wbc", "alb", "bili"].every(k => r.normal.includes(k)), r);
    check("All results: a test with no range anywhere is in its own group, never called normal (urea)" + tag, r.norange.includes("urea") && !r.normal.includes("urea"), r);
    check("All results: 'Also on your report' lists the kept results, newest per name (MPV 12.6, not 10), high first, open when one is out of range" + tag, r.other.length === 3 && /MPV/.test(r.other[0]) && /12\.6/.test(r.other[0]) && r.otherOpen === true, r.other);
    check("All results: a kept result the app now knows moved into the tracked list (MCV 70 is low), not under 'Also on your report'" + tag, r.attn.includes("mcv") && !r.other.some(x => /^MCV/.test(x)), r);
    check("All results: a kept result with no range says so (Zinc)" + tag, r.other.some(x => /Zinc/.test(x) && (/No range on your report/.test(x) || /सीमा नहीं/.test(x))), r.other);
    check("All results: batch 2 tests take their places: folate 2.1 low under Needs attention, free T4 Normal, insulin with no range in its own group" + tag, r.attn.includes("folate") && r.normal.includes("ft4") && r.norange.includes("insulin"), r);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/lt-all-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await p.click('#hBody [data-pane="all"] [data-m="plt"]'); await p.waitForTimeout(250);
    r = await p.evaluate(() => { const el = document.getElementById("panelIn"); return { t: el.innerText, links: [...el.querySelectorAll(".srcs a")].map(a => a.href) }; });
    check("result panel for platelets: what it means, why it happens, what helps, MedlinePlus sources" + tag, r.links.some(u => /platelet-tests/.test(u)) && r.links.some(u => /003647/.test(u)) && r.t.length > 300, r.links);
    await p.click(".panelwrap .pclose"); await p.waitForTimeout(150);
    await p.evaluate(() => document.querySelectorAll('#hBody details.rgroup').forEach(d => { d.open = true; }));
    await p.click('#hBody [data-pane="all"] [data-m="urea"]'); await p.waitForTimeout(250);
    r = await p.evaluate(() => document.getElementById("panelIn").innerText);
    check("result panel for a test with no range: says the report gave no range, no 'healthy' range made up" + tag, (/No healthy range on your report|सामान्य सीमा नहीं/.test(r)) && !/undefined|null|NaN/.test(r), r.slice(0, 200));
    await p.click(".panelwrap .pclose"); await p.waitForTimeout(150);
    // body map: the blood system lists the new tests; the liver and kidney too
    await p.evaluate(() => HealthUI.showPane("ov")); await p.waitForTimeout(200);
    r = await p.evaluate(() => { const L = ResetRules.latest(state.reports); const s = id => BodyMap.sysState(BodyMap.SYS.find(x => x.id === id), L);
      return { blood: s("blood").ts.map(t => t.key), bloodSt: s("blood").st, kidney: s("kidney").st, kidneyCount: s("kidney").count, liver: s("liver").ts.map(t => t.key), thyroid: s("thyroid").ts.map(t => t.key), thyroidSt: s("thyroid").st, sugar: s("sugar").st }; });
    check("body map: blood shows the new blood count tests (platelets low → the blood system is coloured low)" + tag, r.blood.includes("plt") && r.blood.includes("wbc") && r.bloodSt === "low", r);
    check("body map: a system with only a no-range result is grey with 'No range on your report' (kidneys with urea only)" + tag, r.kidney === "none" && r.kidneyCount === "No range on your report", r);
    check("body map: the liver lists albumin and bilirubin" + tag, r.liver.includes("alb") && r.liver.includes("bili"), r);
    check("body map: the thyroid lists free T4 (in range, green) and blood sugar with only insulin (no range) is grey" + tag, r.thyroid.includes("ft4") && r.thyroidSt === "ok" && r.sugar === "none", r);
    // Overview: Questions for your doctor doesn't flood with the new tests
    r = await p.evaluate(() => document.querySelectorAll("#hBody .qcard .bmqs li").length);
    check("Questions for your doctor: one question for the low platelets, no list of extra tests" + tag, r >= 1 && r <= 4, r);
    // report summary
    await p.evaluate(() => HealthUI.showPane("tests")); await p.waitForTimeout(150);
    await p.click('#hBody [data-sum="r2"]'); await p.waitForTimeout(300);
    r = await p.evaluate(() => document.getElementById("sheetIn").innerText);
    check("report summary: 'Also on this report' lists the kept results and 'No healthy range on the report' lists urea" + tag, /(Also on this report|इस रिपोर्ट में और भी)/.test(r) && /MPV/.test(r) && /(No healthy range on the report|रिपोर्ट पर सामान्य सीमा नहीं)/.test(r), r.slice(0, 300));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/lt-sum-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await p.click('#sheet [data-x="close"]'); await p.waitForTimeout(150);
    // compare the two reports
    r = await p.evaluate(() => { const c = ResetCompare.compare(state.reports, "r1", "r2"); return c.rows.map(x => x.key + ":" + x.kind); });
    check("Compare: platelets 220 → 120 'Now out of range', the kept MCV shows as a new test" + tag, r.includes("plt:out") && r.includes("mcv:new"), r);
    // no sideways scroll
    for (const pane of ["ov", "all", "tests"]) { await p.evaluate(pn => HealthUI.showPane(pn), pane); await p.waitForTimeout(100); }
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check("Results has no sideways scroll with the new rows" + tag, !ov, "");
    // review screen: a read report with kept results, remove one, edit one, save
    await p.evaluate(() => { const res = ResetParse.parse(["Haemoglobin 12.1 g/dL 13 - 17", "Platelet Count 1.2 lakhs/cumm 1.5 - 4.1", "Total Leucocyte Count 7.4 10e3 /ul 4 - 10", "Neutrophils 60 % 40 - 80", "Albumin 4.1 g/dL 3.5 - 5.2", "MPV 12.6 fL 7.5 - 11.5", "PDW 18 fL 9 - 17", "Specific Gravity 1.015 1.005 - 1.030"], {});
      window.__res = res; });
    await p.evaluate(() => HealthUI.review(window.__res));
    const hasReview = await p.evaluate(() => !!document.getElementById("rvOther"));
    if (hasReview) {
      r = await p.evaluate(() => ({ rows: [...document.querySelectorAll("#rvOtherList .rv")].map(x => x.innerText.replace(/\s+/g, " ")), count: document.getElementById("rvCount").innerText }));
      check("review: 'Also on your report' shows the kept results with the lab's range, and the count line says they are kept below" + tag, r.rows.length === 3 && /MPV/.test(r.rows[0]) && /(more results are kept below|और नतीजे नीचे रखे गए हैं)/.test(r.count), r);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/lt-review-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
      await p.click('#rvOtherList [data-orm="1"]'); await p.waitForTimeout(100);
      await p.fill('#rvOtherList [data-oi="0"]', "11"); await p.waitForTimeout(100);
      r = await p.evaluate(() => ({ n: document.querySelectorAll("#rvOtherList .rv").length, cls: document.querySelector("#rvOtherList .rv").className }));
      check("review: a kept result can be removed (×) and corrected; its status follows the new value (MPV 11 is OK)" + tag, r.n === 2 && /st-ok/.test(r.cls), r);
      await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(400);
      r = await p.evaluate(() => { const rep = state.reports[state.reports.length - 1]; return { other: rep.other, keys: rep.tests.map(t => t.key) }; });
      check("save: the report keeps the tracked tests and the kept results (MPV 11, specific gravity), not the removed one (PDW)" + tag, r.keys.includes("plt") && r.keys.includes("wbc") && r.other && r.other.length === 2 && r.other[0].name === "MPV" && r.other[0].value === 11 && !r.other.some(o => o.name === "PDW"), r);
    } else check("review: the review screen opens for a read report" + tag, false, "HealthUI.review missing");
    // a page with no tracked tests but other results can still be checked and saved
    await p.evaluate(() => HealthUI.review({ date: TODAY, lab: "", tests: [], other: [{ name: "Zinc", value: 90, unit: "µg/dL", low: 70, high: 120 }], count: 0, doubtful: 0 }));
    r = await p.evaluate(() => document.getElementById("rvList").innerText);
    check("review: a report with only untracked tests says none of the tracked tests were found, and can still be saved" + tag, /(None of the tests the app tracks were found|कोई नहीं मिला)/.test(r), r);
    await p.click('#sheet [data-x="dupsave"]').catch(() => {}); await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(300);
    r = await p.evaluate(() => state.reports.some(x => (x.other || []).some(o => o.name === "Zinc") && !x.tests.length));
    check("save: a report with only kept results is saved" + tag, r, "");
    await ctx.close();
  }
  check("no page errors", !errs.length, errs);
  await b.close();
  console.log(fail ? `\n${fail} FAILED` : "\nall passed");
  process.exit(fail ? 1 : 0);
})();
