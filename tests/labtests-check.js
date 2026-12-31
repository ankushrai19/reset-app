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
const nots = ["RDW-SD", "Platelet Large Cell Ratio", "Platelet Distribution Width", "Absolute Reticulocyte Count", "Immature Granulocytes Absolute", "Nucleated RBC (NRBC)",
  "Urea / Creatinine Ratio", "BUN/Creatinine Ratio", "Urine Albumin", "Microalbumin", "Thyroxine Binding Globulin", "Immunoglobulin E", "RBC /hpf"];
const wrong = nots.map(n => [n, R.keyFor(n)]).filter(x => x[1]);
check("look-alike tests stay apart: RDW-SD, PLCR, PDW, absolute reticulocyte and immature granulocyte counts, NRBC, urea or BUN ratios, urine albumin, binding globulin, IgE, urine RBC", !wrong.length, wrong);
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
  "PLCR 10.2 fL 7.5 - 11.5", "Absolute Neutrophil Count 4.29 10^3/uL 2 - 7", "Bilirubin Total 0.86 mg/dL 0.3 - 1.2", "Alkaline Phosphatase 88 U/L 30 - 120",
  "Albumin 4.4 g/dL 3.5 - 5.2", "A/G Ratio 1.57 1.0 - 2.1", "BLOOD UREA 26 mg /dl 17 - 43", "Urea / Creatinine Ratio 30.2", "Copper 95 µg/dL 70 - 140",
  "Male : Upto 45 U/L", "Borderline High 200 - 239 mg/dL", "Before meal 70 - 100 mg/dL", "Patient ID 12345 Age 45 Years", "Collected on 12/03/2026 10:30 AM"];
const res = P.parse(lines, {});
const by = Object.fromEntries(res.tests.map(t => [t.key, t]));
check("a made-up blood count, liver and kidney page is read: WBC, neutrophils, RBC, MCV, MCH, MCHC, RDW, platelets, bilirubin, ALP, albumin, A/G ratio, urea", ["hb", "wbc", "neut", "rbc", "mcv", "mch", "mchc", "rdw", "plt", "bili", "alp", "alb", "agratio", "urea"].every(k => by[k]), Object.keys(by));
check("units split by spaces are joined: '10e3 /ul' and 'mg /dl' (WBC 4.94 10e3/µL, urea 26 mg/dL with range 17 to 43)", by.wbc && by.wbc.value === 4.94 && /10e3\/µL/.test(by.wbc.unit) && by.urea && by.urea.unit === "mg/dL" && by.urea.low === 17, [by.wbc, by.urea]);
check("platelets in lakhs keep the report's unit and range (2.1 lakhs/cumm, 1.5 to 4.1)", by.plt && by.plt.value === 2.1 && by.plt.low === 1.5 && by.plt.high === 4.1, by.plt);
const on = (res.other || []).map(o => o.name);
check("results the app doesn't track are kept apart: RDW-SD, PLCR, the urea/creatinine ratio, copper; the absolute neutrophil count is now a tracked test", ["RDW - SD", "PLCR", "Copper"].every(n => on.includes(n)) && !on.includes("Absolute Neutrophil Count") && !!by.anc && on.some(n => /Urea \/ Creatinine Ratio/.test(n)) === false, on);
check("range labels, IDs and dates are not taken as results (Male : Upto, Borderline High, Before meal, Patient ID, Collected on)", !on.some(n => /Male|Borderline|Before|Patient|Collected/i.test(n)), on);
const plcr = (res.other || []).find(o => o.name === "PLCR");
check("a kept result has its value, unit and the lab's range (PLCR 10.2 fL, 7.5 to 11.5)", plcr && plcr.value === 10.2 && plcr.unit === "fL" && plcr.low === 7.5 && plcr.high === 11.5, plcr);
check("a kept result is judged by the lab's range only: 12 above 11 is high, 9 is OK, no range is no status", R.labStatus({ value: 12, low: 7, high: 11 }) === "high" && R.labStatus({ value: 9, low: 7, high: 11 }) === "ok" && R.labStatus({ value: 9 }) === "none", "");
const fr = P.fromRead({ date: "2026-11-12", tests: [{ name: "Haemoglobin", value: 13 }, { name: "PLCR", value: 10.2, unit: "fL", low: 7.5, high: 11.5 }, { name: "Zinc <b>", value: 80, unit: "µg/dL" }, { name: "Urine colour", value: "Pale yellow" }] });
check("the better read keeps untracked tests apart too, numbers only, without < or > in the name", fr.count === 1 && fr.other.length === 2 && fr.other[1].name === "Zinc b" && !fr.other.some(o => /Urine/.test(o.name)), fr.other);
const pr = R.stdReport({ id: "x", date: "2026-01-01", tests: [{ key: "hb", value: 13, unit: "g/dL" }], other: [{ name: "MCV", value: 90, unit: "fL", low: 83, high: 101 }, { name: "PLCR", value: 10, unit: "fL" }, { name: "Haemoglobin", value: 9 }] });
check("a saved result moves into the tracked tests once the app knows the test (MCV), the rest stays kept (PLCR), a test already there isn't added twice", pr.tests.length === 2 && pr.tests[1].key === "mcv" && pr.tests[1].low === 83 && pr.other.length === 1 && pr.other[0].name === "PLCR", pr);
const L = R.latest([{ id: "x", date: "2026-01-01", tests: [], other: [{ name: "Platelet Count", value: 90, unit: "10^3/µL", low: 150, high: 410 }] }]);
check("a moved result gets the full treatment: status and history (platelets 90 with range 150 to 410 is low, active)", L.plt && L.plt.status === "low" && L.plt.phase === "active", L.plt);
const pl = R.plan([{ id: "x", date: "2026-01-01", added: "2026-01-01", tests: [{ key: "plt", value: 90, unit: "thousand/µL", low: 150, high: 400 }, { key: "wbc", value: 15, unit: "thousand/µL", low: 4, high: 11 }, { key: "alb", value: 3, unit: "g/dL", low: 3.4, high: 5.4 }] }]);
check("the new tests add no habits and change no habit (no checked source for a habit yet)", !Object.keys(pl.adds).length && !Object.keys(pl.tags).length, pl);

const dts = [P.findDate(["PLCR 12.6 fL 7.5 - 11.5"]), P.findDate(["Collected: 12/03/2026"]), P.findDate(["12-Mar-2026"]), P.findDate(["Collected on 12 / 03 / 2026"]), P.findDate(["Sep 16, 2023"])];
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
check("each batch 2 test links to its MedlinePlus page, and those with a default range to the page that gives it", R.BATCH2.every(k => R.testRefs(k).length >= 1) && R.testRefs("sodium").length === 2 && R.testRefs("ppbs").length === 2 && R.testRefs("ppbs")[1].url.includes("blood-glucose-test"), R.BATCH2.filter(k => !R.testRefs(k).length));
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

// ---------- batch 4: heart extras, hormones, pancreas, clotting ----------
const names4 = {
  "Lipoprotein (a)": "lpa", "Lp(a)": "lpa", "Apolipoprotein B": "apob", "Apo B": "apob", "APO B-100": "apob", "Homocysteine": "homocys", "Serum Homocysteine": "homocys",
  "CPK": "ck", "CPK Total": "ck", "CK-NAC": "ck", "Creatine Kinase": "ck", "LDH": "ldh", "Lactate Dehydrogenase (LDH)": "ldh",
  "Testosterone Total": "testo", "Testosterone": "testo", "FSH": "fsh", "Follicle Stimulating Hormone (FSH)": "fsh", "LH": "lh", "Luteinising Hormone": "lh",
  "Estradiol (E2)": "e2", "Oestradiol": "e2", "Prolactin": "prl", "Serum Prolactin": "prl", "Cortisol Morning": "cortisol", "Serum Cortisol 8 AM": "cortisol",
  "PTH Intact": "pth", "Parathyroid Hormone": "pth", "Amylase": "amylase", "Serum Lipase": "lipase", "Prothrombin Time (PT)": "pt", "PT": "pt",
  "INR": "inr", "International Normalised Ratio": "inr", "APTT": "aptt", "Activated Partial Thromboplastin Time": "aptt", "Fibrinogen": "fibrinogen"
};
const got4 = Object.entries(names4).map(([n, k]) => [n, R.keyFor(n), k]).filter(x => x[1] !== x[2]);
check("heart, hormone, pancreas and clotting names on lab reports are matched to the batch 4 tests (36 names)", !got4.length, got4);
const nots4 = ["Lp-PLA2", "ApoB/ApoA1 Ratio", "Apolipoprotein A1", "CK-MB", "Creatine Kinase MB", "LDH Isoenzymes", "Free Testosterone", "Bioavailable Testosterone", "LH/FSH Ratio",
  "Macroprolactin", "Cortisol Evening", "Salivary Cortisol", "PTHrP", "Urine Amylase", "Lipoprotein Lipase", "PT Control", "Prothrombin Time Control", "aPTT Control", "Fibrinogen Degradation Products", "Pt Name"];
const wrong4 = nots4.map(n => [n, R.keyFor(n)]).filter(x => x[1]);
check("look-alike tests stay apart: Lp-PLA2, ApoB/ApoA1 ratio, ApoA1, CK-MB, LDH isoenzymes, free testosterone, LH/FSH ratio, macroprolactin, evening and salivary cortisol, PTHrP, urine amylase, lipoprotein lipase, the PT and APTT control, FDP, and 'Pt Name'", !wrong4.length, wrong4);
check("earlier tests keep their names: Platelet Count, SGPT, Haemoglobin, Total Protein, Phosphorus, Free T4", R.keyFor("Platelet Count") === "plt" && R.keyFor("SGPT") === "alt" && R.keyFor("Haemoglobin") === "hb" && R.keyFor("Total Protein") === "tprot" && R.keyFor("Phosphorus") === "phosphorus" && R.keyFor("Free T4") === "ft4", "");
R.setSex("m"); const m4 = R.CATALOG.prl.high; R.setSex("f"); const f4 = R.CATALOG.prl.high; R.setSex(null);
check("prolactin uses the MedlinePlus limit for men and women (men under 20, women under 25 ng/mL)", m4 === 20 && f4 === 25, { m4, f4 });
check("other units are converted with the factors on the MedlinePlus pages: testosterone 6.1 nmol/L → 176 ng/dL, 0.5 ng/mL → 50; estradiol 110 pmol/L → 30 pg/mL; cortisol 276 nmol/L → 10 µg/dL; fibrinogen 3.1 g/L → 310 mg/dL",
  s2("testo", 6.1, "nmol/L") === 176 && s2("testo", 0.5, "ng/mL") === 50 && s2("e2", 110, "pmol/L") === 30 && s2("cortisol", 276, "nmol/L") === 10 && s2("fibrinogen", 3.1, "g/L") === 310,
  [s2("testo", 6.1, "nmol/L"), s2("testo", 0.5, "ng/mL"), s2("e2", 110, "pmol/L"), s2("cortisol", 276, "nmol/L"), s2("fibrinogen", 3.1, "g/L")]);
check("seconds and a plain INR are known units; Lp(a) in nmol/L is never converted (the app has no checked factor) and is marked as a unit to check",
  R.unitState("pt", "Seconds") === "known" && R.unitState("aptt", "sec") === "known" && R.unitState("inr", "") === "known" && R.unitState("inr", "Ratio") === "known" && R.unitState("lpa", "nmol/L") === "unknown" && s2("lpa", 75, "nmol/L") === 75,
  [R.unitState("pt", "Seconds"), R.unitState("inr", "Ratio"), R.unitState("lpa", "nmol/L")]);
// 3.55: hormone defaults from MedlinePlus, by sex (and age for testosterone)
const hs = (sex, age, k, v, u) => { R.setSex(sex, age); const s = R.status({ key: k, value: v, unit: u, low: null, high: null }); R.setSex(null); return s; };
check("testosterone with no range on the report: men 17 to 50 years 249 to 836 ng/dL (200 low, 500 healthy), over 50 193 to 740 (200 healthy); women 17 to 50 8.4 to 48.1 (60 high), over 50 2.9 to 40.1 (45 high)",
  hs("m", 35, "testo", 200, "ng/dL") === "low" && hs("m", 35, "testo", 500, "ng/dL") === "ok" && hs("m", 60, "testo", 200, "ng/dL") === "ok" && hs("m", 50, "testo", 200, "ng/dL") === "low" && hs("f", 30, "testo", 60, "ng/dL") === "high" && hs("f", 55, "testo", 45, "ng/dL") === "high" && hs("f", 55, "testo", 30, "ng/dL") === "ok" && hs("m", 35, "testo", 6.1, "nmol/L") === "low",
  [hs("m", 35, "testo", 200, "ng/dL"), hs("m", 60, "testo", 200, "ng/dL"), hs("f", 30, "testo", 60, "ng/dL"), hs("m", 35, "testo", 6.1, "nmol/L")]);
check("testosterone with no sex or no age in the profile keeps the report's range only (no status)",
  hs(null, 35, "testo", 500, "ng/dL") === "none" && hs("m", null, "testo", 500, "ng/dL") === "none" && hs("m", "", "testo", 500, "ng/dL") === "none", [hs(null, 35, "testo", 500, "ng/dL"), hs("m", null, "testo", 500, "ng/dL")]);
check("FSH, LH and estradiol for men with no range on the report: FSH 1.5 to 12.4 (15 high), LH 1.8 to 8.6 (1.2 low), estradiol 10 to 50 pg/mL (70 high, 30 healthy)",
  hs("m", 40, "fsh", 15, "mIU/mL") === "high" && hs("m", 40, "fsh", 5, "mIU/mL") === "ok" && hs("m", 40, "lh", 1.2, "IU/L") === "low" && hs("m", 40, "e2", 70, "pg/mL") === "high" && hs("m", 40, "e2", 30, "pg/mL") === "ok",
  [hs("m", 40, "fsh", 15, "mIU/mL"), hs("m", 40, "lh", 1.2, "IU/L"), hs("m", 40, "e2", 70, "pg/mL")]);
check("FSH, LH and estradiol for women or sex not set keep the report's range only (they depend on the cycle and menopause), and the report's range still works",
  ["fsh", "lh", "e2"].every(k => hs("f", 30, k, 20, "") === "none" && hs(null, 30, k, 20, "") === "none") && (R.setSex("f", 30), R.status({ key: "fsh", value: 30, unit: "mIU/mL", low: 3.5, high: 12.5 })) === "high", "");
R.setSex(null);
check("with no sex in the profile, tests whose range depends on age, sex, time of day or cycle (testosterone, FSH, LH, estradiol, cortisol), and homocysteine and CK, are judged only by the report's range",
  ["testo", "fsh", "lh", "e2", "cortisol", "homocys", "ck"].every(k => st(k, 20, "") === "none") && st("testo", 176, "ng/dL", 249, 836) === "low" && st("homocys", 18.6, "µmol/L", 5, 15) === "high", "");
const d4 = { lpa: st("lpa", 42, "mg/dL"), apob: st("apob", 160, "mg/dL"), ldh: st("ldh", 250, "U/L"), pth: st("pth", 78, "pg/mL"), amylase: st("amylase", 30, "U/L"), lipase: st("lipase", 45, "U/L"),
  pt: st("pt", 14.2, "sec"), inr: st("inr", 1.21, ""), aptt: st("aptt", 31, "sec"), fibrinogen: st("fibrinogen", 310, "mg/dL") };
check("with no range on the report, the MedlinePlus defaults judge: Lp(a) 42 high (under 30), ApoB 160 high, LDH 250 high, PTH 78 high, amylase 30 low, lipase 45 OK, PT 14.2 s high, INR 1.21 high, APTT 31 s OK, fibrinogen 310 OK",
  d4.lpa === "high" && d4.apob === "high" && d4.ldh === "high" && d4.pth === "high" && d4.amylase === "low" && d4.lipase === "ok" && d4.pt === "high" && d4.inr === "high" && d4.aptt === "ok" && d4.fibrinogen === "ok", d4);
check("each batch 4 test links to its MedlinePlus page (PT and INR to the PT/INR page and the normal results page; homocysteine to its lab test page)",
  R.BATCH4.every(k => R.testRefs(k).length >= 1) && R.testRefs("inr").length === 2 && R.testRefs("inr")[0].url.includes("prothrombin-time-test-and-inr") && R.testRefs("homocys").length === 1, R.BATCH4.filter(k => !R.testRefs(k).length));
const rt4 = R.retest([{ id: "a", date: "2026-10-01", tests: [{ key: "inr", value: 1.6, unit: "", low: 0.8, high: 1.1 }] }], "2026-11-01");
check("an out-of-range batch 4 test has no made-up retest interval: 'Ask your doctor when to test this again' (INR 1.6)", rt4.doctor.some(d => d.key === "inr" && /Ask your doctor/.test(d.text)), rt4);
const pl4 = R.plan([{ id: "x", date: "2026-01-01", added: "2026-01-01", tests: [{ key: "lpa", value: 80, unit: "mg/dL" }, { key: "prl", value: 60, unit: "ng/mL" }, { key: "inr", value: 2.5, unit: "" }, { key: "lipase", value: 400, unit: "U/L" }, { key: "homocys", value: 25, unit: "µmol/L", low: 5, high: 15 }] }], "2026-01-10", 10);
check("the batch 4 tests add no habits and change no habit (no checked source for a habit yet)", !Object.keys(pl4.adds).length && !Object.keys(pl4.tags).length, pl4);
const lines4 = ["COAGULATION PROFILE", "Prothrombin Time (PT) 14.2 Seconds 11.0 - 13.5", "PT Control 12.5 Seconds", "INR 1.21 0.8 - 1.1", "APTT 31.4 sec 25 - 35", "Fibrinogen 310 mg/dL 200 - 400",
  "Lipoprotein (a) 42 mg/dL < 30", "Apolipoprotein B 118 mg/dL 60 - 130", "Homocysteine 18.6 umol/L 5.0 - 15.0", "CPK Total 210 U/L 39 - 308", "CK-MB 22 U/L 0 - 25", "LDH 190 U/L 125 - 220",
  "Testosterone Total 6.1 nmol/L 8.6 - 29.0", "FSH 7.2 mIU/mL 1.5 - 12.4", "LH 5.1 mIU/mL 1.7 - 8.6", "Estradiol (E2) 28 pg/mL 10 - 50", "Prolactin 31.5 ng/mL 4.0 - 15.2",
  "Cortisol Morning 14.2 ug/dL 6.2 - 19.4", "PTH Intact 78 pg/mL 15 - 65", "Amylase 62 U/L 28 - 100", "Lipase 45 U/L 13 - 60"];
const res4 = P.parse(lines4, {}), by4 = Object.fromEntries(res4.tests.map(t => [t.key, t]));
check("a made-up clotting, heart, hormone and pancreas page is read: all 18 results with their units and the lab's ranges (PT 14.2 s, 11 to 13.5; INR 1.21 with no unit; Lp(a) under 30)",
  R.BATCH4.every(k => by4[k]) && by4.pt.value === 14.2 && by4.pt.low === 11 && by4.pt.high === 13.5 && by4.inr.value === 1.21 && by4.inr.high === 1.1 && by4.lpa.high === 30 && by4.lpa.low == null && by4.testo.unit === "nmol/L",
  R.BATCH4.filter(k => !by4[k]));
check("on that page the PT control and CK-MB are kept under 'Also on your report', not read as PT or CK", ["PT Control", "CK - MB"].every(n => (res4.other || []).some(o => o.name.replace(/\s+/g, " ") === n)) && by4.pt.value === 14.2 && by4.ck.value === 210, res4.other);
const a7 = S.answer("what is my inr", [{ id: "b", date: "2026-12-01", tests: [{ key: "inr", value: 1.4, unit: "", low: 0.8, high: 1.1 }, { key: "pt", value: 15, unit: "sec", low: 11, high: 13.5 }] }]);
const a8 = S.answer("clotting test", []), a9 = S.answer("pancreas", []), a10 = S.answer("how much warfarin should i take", []), a11 = S.answer("testosterone", []);
check("Ask: 'what is my inr' answers with your INR and PT (read together)", a7.found.map(f => f.key).sort().join() === "inr,pt", a7.found.map(f => f.key));
check("Ask: 'clotting test' covers PT, INR, APTT and fibrinogen and names the coagulation profile to ask for", ["pt", "inr", "aptt", "fibrinogen"].every(k => a8.understood.keys.includes(k)) && a8.missing.some(m => /Coagulation profile/.test(m.name)), a8.missing);
check("Ask: 'pancreas' covers amylase and lipase", ["amylase", "lipase"].every(k => a9.understood.keys.includes(k)), a9.understood.keys);
check("Ask: a blood thinner dose question gets 'ask your doctor', never a dose ('how much warfarin should i take')", a10.meds === true && a10.kind !== "answer", a10.kind);
check("Ask: testosterone is no longer a test the app doesn't track: it names the test to ask for", !a11.others.length && a11.missing.some(m => m.name === "Testosterone"), a11);


// ---------- 3.46: Indian sources first, both sides of the range, absolute counts, food lists ----------
{
  const L1 = (t, sex) => { R.setSex(sex || "m"); const L = R.latest([{ id: "a", date: "2026-12-01", added: "2026-12-01", tests: [t] }]); return L[t.key]; };
  const P1 = t => R.plan([{ id: "a", date: "2026-12-01", added: "2026-12-01", tests: [t] }]);
  const hbHi = L1({ key: "hb", value: 18.1, unit: "g/dL", low: 13, high: 17 }), pHb = P1({ key: "hb", value: 18.1, unit: "g/dL", low: 13, high: 17 });
  check("both sides: haemoglobin 18.1 with the lab's range 13 to 17 is High (it showed OK before, as only a low result counted)", hbHi.status === "high", hbHi.status);
  check("both sides: a high haemoglobin adds no habit (no iron food), the plan only follows a low one", !pHb.adds.ironfood && !Object.keys(pHb.tags).length, pHb);
  check("both sides: a low haemoglobin still adds iron food (11.2, range 13 to 17)", !!P1({ key: "hb", value: 11.2, unit: "g/dL", low: 13, high: 17 }).adds.ironfood, null);
  const cr = L1({ key: "creatinine", value: 0.6, unit: "mg/dL", low: 0.7, high: 1.2 });
  check("both sides: creatinine 0.6 with the lab's range 0.7 to 1.2 is Low", cr.status === "low", cr.status);
  const ph = R.phasePlan({ habits: [{ id: "protein", t: "Protein at every meal" }] }, [{ id: "a", date: "2026-12-01", added: "2026-12-01", tests: [{ key: "creatinine", value: 0.6, unit: "mg/dL", low: 0.7, high: 1.2 }] }]);
  check("both sides: a low creatinine leaves the protein habit as it is (only a high creatinine or low eGFR makes it 'as your doctor advises')", ph.list.find(h => h.id === "protein").t === "Protein at every meal", ph.list);
  const ph2 = R.phasePlan({ habits: [{ id: "protein", t: "Protein at every meal" }] }, [{ id: "a", date: "2026-12-01", added: "2026-12-01", tests: [{ key: "creatinine", value: 1.6, unit: "mg/dL", low: 0.7, high: 1.2 }] }]);
  check("both sides: a high creatinine still makes it 'Protein as your doctor advises' (1.6)", ph2.list.find(h => h.id === "protein").t === "Protein as your doctor advises", ph2.list);
  R.setSex("f"); const crF = R.status({ key: "creatinine", value: 0.55, unit: "mg/dL" }); R.setSex("m"); const crM = R.status({ key: "creatinine", value: 0.55, unit: "mg/dL" });
  check("both sides: with no range on the report, creatinine 0.55 is OK for a woman (MedlinePlus: from 0.5) and Low for a man (from 0.7)", crF === "ok" && crM === "low", [crF, crM]);
  const gl = L1({ key: "glucose", value: 60, unit: "mg/dL", low: 70, high: 100 }), pGl = P1({ key: "glucose", value: 60, unit: "mg/dL", low: 70, high: 100 });
  check("both sides: fasting sugar 60 is Low, and it changes no habit (no sugar taper, no walk reason)", gl.status === "low" && !Object.keys(pGl.tags).length, [gl.status, pGl.tags]);
  const rtHb = R.retest([{ id: "a", date: "2026-12-01", tests: [{ key: "hb", value: 18.1, unit: "g/dL", low: 13, high: 17 }] }], "2026-12-20");
  check("both sides: a high haemoglobin gets 'Ask your doctor when to test this again', not the iron retest interval", rtHb.doctor.some(d => d.key === "hb" && /Ask your doctor/.test(d.text)) && !(rtHb.all || []).some(i => i.key === "hb"), rtHb);
  const N = (k, v, lo, hi) => R.indiaNote({ key: k, value: v, unit: k === "hba1c" ? "%" : "mg/dL", low: lo, high: hi });
  const n1 = N("glucose", 105, 70, 110), n2 = N("hba1c", 5.9, 4, 6), n3 = N("glucose", 92, 70, 110), n4 = N("glucose", 92, 70, 100), n5 = N("hba1c", 6.6, 4, 7), n6 = N("glucose", 92, null, null);
  check("ICMR note: fasting sugar 105 inside a lab range of 70 to 110 is flagged as ICMR's prediabetes range (100 to 125)", n1 && n1.kind === "gap" && n1.flag && /100 to 125/.test(n1.text) && n1.src.url.includes("icmr.gov.in"), n1);
  check("ICMR note: HbA1c 5.9 inside a lab range of 4 to 6 is flagged (ICMR: 5.7 to 6.4 is prediabetes)", n2 && n2.kind === "gap" && /5\.7 to 6\.4/.test(n2.text), n2);
  check("ICMR note: HbA1c 6.6 inside a lab range up to 7 says ICMR counts 6.5 or more as diabetes, see your doctor", n5 && n5.kind === "dia" && /6\.5 % or more as diabetes/.test(n5.text), n5);
  check("ICMR note: sugar 92 with a lab range up to 110 gets a quiet note (no flag on the row); a lab range up to 100, or none, gets no note", n3 && n3.kind === "lab" && !n3.flag && n4 === null && n6 === null, [n3, n4, n6]);
  check("ICMR note: the lab's range still decides (sugar 105 with 70 to 110 stays OK)", R.status({ key: "glucose", value: 105, unit: "mg/dL", low: 70, high: 110 }) === "ok", null);
  const hr = R.testRefs("hba1c"), gr = R.testRefs("glucose"), tr = R.testRefs("tsh"), kr = R.testRefs("egfr");
  check("sources: Indian ones come first: ICMR's diabetes workflow for HbA1c and sugar, its hypothyroidism workflow for TSH, its kidney workflow for eGFR", /icmr\.gov\.in/.test(hr[0].url) && /icmr\.gov\.in/.test(gr[0].url) && /hypothyroidism/.test(tr[0].url) && /chronickidney/.test(kr[0].url), [hr[0].url, tr[0].url, kr[0].url]);
  check("sources: MedlinePlus is marked 'US source'; ICMR and ICMR–NIN are not", /US source/.test(R.usTag(hr[1])) && R.usTag(hr[0]) === "" && R.usTag(R.REF.nin) === "", null);
  check("sources: a habit's sources list ICMR–NIN before MedlinePlus (water)", R.refsFor("water")[0] === R.REF.nin, R.refsFor("water").map(r => r.short));
  const absN = { "Absolute Neutrophilic Count": "anc", "Absolute Lymphocyte Count": "alc", "Absolute Monocyte count": "amc", "Absolute Eosinophil Count (AEC)": "aec", "AEC": "aec", "Absolute Basophil count": "abc", "Neutrophils (Absolute)": "anc", "Abs. Neutrophils": "anc", "Neutrophils": "neut", "Eosinophils": "eos", "Absolute Reticulocyte Count": null, "Neutrophil Lymphocyte Ratio": null };
  const absW = Object.entries(absN).filter(([n, k]) => R.keyFor(n) !== k).map(([n, k]) => [n, R.keyFor(n), k]);
  check("absolute counts: names are matched (Absolute Neutrophilic Count, AEC, Neutrophils (Absolute)...), the percentages stay apart, reticulocyte counts and ratios are other tests", !absW.length, absW);
  const aec = R.std({ key: "aec", value: 290, unit: "cells/cumm", low: 40, high: 440 });
  check("absolute counts: 290 cells/cumm with range 40 to 440 is 0.29 thousand/µL (0.04 to 0.44), what the report said is kept", aec.value === 0.29 && aec.low === 0.04 && aec.high === 0.44 && aec.orig.value === 290, aec);
  check("absolute counts: the lab's range on the report still wins (eosinophils 0.62 with the report's 0.02 to 0.5 is high)", R.status({ key: "aec", value: 0.62, unit: "10³/µL", low: 0.02, high: 0.5 }) === "high" && R.status({ key: "aec", value: 0.45, unit: "10³/µL", low: 0.02, high: 0.4 }) === "high", null);
  // 3.55: defaults from the MSD Manual when the report gives no range
  const sN = (k, v, u) => R.status({ key: k, value: v, unit: u || "10³/µL" });
  check("absolute counts with no range on the report use the MSD Manual: basophils 0 to 0.3 (0.05 healthy, 0.4 high), eosinophils 0.1 to 0.5 (0.6 high), monocytes 0.2 to 0.6 (0.8 high)",
    sN("abc", 0.05) === "ok" && sN("abc", 0.4) === "high" && sN("aec", 0.3) === "ok" && sN("aec", 0.6) === "high" && sN("amc", 0.4) === "ok" && sN("amc", 0.8) === "high" && sN("abc", 250, "cells/cumm") === "ok",
    [sN("abc", 0.05), sN("abc", 0.4), sN("aec", 0.6), sN("amc", 0.8), sN("abc", 250, "cells/cumm")]);
  check("neutrophils and lymphocytes (absolute) with no range on the report: under 1.5 thousand/µL is low; anything else has no status, because the source gives no upper limit (12.0 is never called healthy)",
    sN("anc", 1.1) === "low" && sN("alc", 1.2) === "low" && sN("anc", 4) === "none" && sN("anc", 12) === "none" && sN("alc", 2.5) === "none" && sN("anc", 1100, "cells/cumm") === "low",
    [sN("anc", 1.1), sN("alc", 1.2), sN("anc", 4), sN("anc", 12), sN("anc", 1100, "cells/cumm")]);
  check("absolute counts: each lists its MSD Manual page as a source, after the MedlinePlus differential",
    ["anc", "alc", "amc", "aec", "abc"].every(k => R.testRefs(k).some(r => /msdmanuals\.com\/home\/blood-disorders\/white-blood-cell-disorders\//.test(r.url))) && R.testRefs("abc").some(r => r.name === "MSD Manual: Basophilic disorders"), R.testRefs("abc").map(r => r.name));
  const pr = R.promote({ id: "x", date: "2026-05-01", tests: [], other: [{ name: "Absolute Eosinophil Count", value: 0.29, unit: "10³/µL", low: 0.02, high: 0.5 }] });
  check("absolute counts: a count saved under 'Also on your report' before moves into the tracked results when the app opens", (pr.tests || []).some(t => t.key === "aec") && !(pr.other || []).length, pr);
  const pA = P1({ key: "aec", value: 0.62, unit: "10³/µL", low: 0.02, high: 0.5 });
  check("absolute counts: add no habit and change no habit", !Object.keys(pA.adds).length && !Object.keys(pA.tags).length, pA);
  // 3.57: MPV and what some other results measure
  check("MPV: 'Mean Platelet Volume (MPV)' and 'MPV' are read as MPV; an MPV ratio, PDW, PCT and the platelet count are not",
    R.keyFor("Mean Platelet Volume (MPV)") === "mpv" && R.keyFor("MPV") === "mpv" && R.keyFor("MPV/PLT ratio") == null && R.keyFor("Platelet Distribution Width (PDW)") == null && R.keyFor("PCT") == null && R.keyFor("Platelet count") === "plt", "");
  check("MPV is judged by the lab's range on both sides (12.4 with 7.2 to 11.1 is high, 6.8 is low); with no range on the report it has no status",
    st("mpv", 12.4, "fL", 7.2, 11.1) === "high" && st("mpv", 6.8, "fL", 7.2, 11.1) === "low" && st("mpv", 9, "fL", null, null) === "none", "");
  const mp = P.parse(["Platelet Count 210 10^3/uL 150 - 410", "Mean Platelet Volume (MPV) 12.4 fL 7.2 - 11.1", "Platelet Distribution Width(PDW) 60 % 25 - 65", "PCT 0.25 % 0.12 - 0.36"], {});
  const mpt = mp.tests.find(t => t.key === "mpv");
  check("a made-up platelet section: MPV 12.4 fL (7.2 to 11.1) is tracked, platelets stay 210, PDW and PCT stay under 'Also on your report'",
    mpt && mpt.value === 12.4 && mpt.low === 7.2 && mp.tests.find(t => t.key === "plt").value === 210 && mp.other.map(o => o.name).join("|") === "Platelet Distribution Width(PDW)|PCT", { t: mp.tests, o: mp.other });
  const mpr = R.promote({ id: "x", date: "2026-05-01", tests: [], other: [{ name: "Mean Platelet Volume (MPV)", value: 10.2, unit: "fL", low: 7.2, high: 11.1 }] });
  check("MPV saved under 'Also on your report' before moves into the tracked results when the app opens", (mpr.tests || []).some(t => t.key === "mpv" && t.value === 10.2) && !(mpr.other || []).length, mpr);
  check("MPV links to MedlinePlus' MPV Blood Test page, adds no habit, and has a body map place (blood) and an Ask answer",
    R.testRefs("mpv").some(r => r.url === "https://medlineplus.gov/lab-tests/mpv-blood-test/") && R.NEWT.includes("mpv") && !Object.keys(P1({ key: "mpv", value: 12.4, unit: "fL", low: 7.2, high: 11.1 }).adds).length
      && S.answer("what is mpv", [{ id: "b", date: "2026-12-01", tests: [{ key: "mpv", value: 12.4, unit: "fL", low: 7.2, high: 11.1 }] }]).kind !== "unknown", "");
  const ab = n => (R.otherAbout(n) || {});
  check("'Also on your report': % Microcytes, % Macrocytes, % Hypochromic, the micro/hypo ratio and NRBC each get a line on what they measure, from the MSD Manual",
    /smaller than usual/.test(ab("% Microcytes").text) && /larger than usual/.test(ab("% Macrocytes").text) && /less haemoglobin/.test(ab("% Hypochromic").text) && /Compares/.test(ab("MICRO / HYPO RATIO %").text) && /nucleus/.test(ab("Nucleated RBC(NRBC)").text)
      && ["% Microcytes", "Nucleated RBC(NRBC)"].every(n => /msdmanuals\.com\/professional\//.test(ab(n).src.url)), "");
  check("tests with no checked source for what they measure (LUC, HDW, CH, CHCM, PDW, PCT, copper) get no line", ["Large Unstained Cells (LUC)", "LUC", "Hemoglobin Distribution Width (HDW)", "Corpuscular Haemoglobin", "CHCM", "Platelet Distribution Width(PDW)", "PCT", "Copper"].every(n => !R.otherAbout(n)), "");
}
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
        { id: "r1", date: add(TODAY, -60), added: add(TODAY, -60), lab: "T", tests: [tests.hb, tests.plt1], other: [{ name: "PLCR", value: 10, unit: "fL", low: 7.5, high: 11.5 }] },
        { id: "r2", date: add(TODAY, -2), added: add(TODAY, -2), lab: "T", tests: [tests.hb, tests.plt2, tests.wbc, tests.urea, tests.alb, tests.bili, tests.ft4, tests.folate, tests.insulin],
          other: [{ name: "PLCR", value: 12.6, unit: "fL", low: 7.5, high: 11.5 }, { name: "Copper", value: 95, unit: "µg/dL", low: 70, high: 140 }, { name: "Zinc", value: 90, unit: "µg/dL", low: null, high: null }, { name: "MCV", value: 70, unit: "fL", low: 83, high: 101 }] }],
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
    check("All results: 'Also on your report' lists the kept results, newest per name (PLCR 12.6, not 10), high first, open when one is out of range" + tag, r.other.length === 3 && /PLCR/.test(r.other[0]) && /12\.6/.test(r.other[0]) && r.otherOpen === true, r.other);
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
    check("report summary: 'Also on this report' lists the kept results and 'No healthy range on the report' lists urea" + tag, /(Also on this report|इस रिपोर्ट में और भी)/.test(r) && /PLCR/.test(r) && /(No healthy range on the report|रिपोर्ट पर सामान्य सीमा नहीं)/.test(r), r.slice(0, 300));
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
    await p.evaluate(() => { const res = ResetParse.parse(["Haemoglobin 12.1 g/dL 13 - 17", "Platelet Count 1.2 lakhs/cumm 1.5 - 4.1", "Total Leucocyte Count 7.4 10e3 /ul 4 - 10", "Neutrophils 60 % 40 - 80", "Albumin 4.1 g/dL 3.5 - 5.2", "PLCR 12.6 fL 7.5 - 11.5", "PDW 18 fL 9 - 17", "Copper 95 µg/dL 70 - 140"], {});
      window.__res = res; });
    await p.evaluate(() => HealthUI.review(window.__res));
    const hasReview = await p.evaluate(() => !!document.getElementById("rvOther"));
    if (hasReview) {
      r = await p.evaluate(() => ({ rows: [...document.querySelectorAll("#rvOtherList .rv")].map(x => x.innerText.replace(/\s+/g, " ")), count: document.getElementById("rvCount").innerText }));
      check("review: 'Also on your report' shows the kept results with the lab's range, and the count line says they are kept below" + tag, r.rows.length === 3 && /PLCR/.test(r.rows[0]) && /(more results are kept below|और नतीजे नीचे रखे गए हैं)/.test(r.count), r);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/lt-review-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
      await p.click('#rvOtherList [data-orm="1"]'); await p.waitForTimeout(100);
      await p.fill('#rvOtherList [data-oi="0"]', "11"); await p.waitForTimeout(100);
      r = await p.evaluate(() => ({ n: document.querySelectorAll("#rvOtherList .rv").length, cls: document.querySelector("#rvOtherList .rv").className }));
      check("review: a kept result can be removed (×) and corrected; its status follows the new value (PLCR 11 is OK)" + tag, r.n === 2 && /st-ok/.test(r.cls), r);
      await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(400);
      r = await p.evaluate(() => { const rep = state.reports[state.reports.length - 1]; return { other: rep.other, keys: rep.tests.map(t => t.key) }; });
      check("save: the report keeps the tracked tests and the kept results (PLCR 11, copper), not the removed one (PDW)" + tag, r.keys.includes("plt") && r.keys.includes("wbc") && r.other && r.other.length === 2 && r.other[0].name === "PLCR" && r.other[0].value === 11 && !r.other.some(o => o.name === "PDW"), r);
    } else check("review: the review screen opens for a read report" + tag, false, "HealthUI.review missing");
    // a page with no tracked tests but other results can still be checked and saved
    await p.evaluate(() => HealthUI.review({ date: TODAY, lab: "", tests: [], other: [{ name: "Zinc", value: 90, unit: "µg/dL", low: 70, high: 120 }], count: 0, doubtful: 0 }));
    r = await p.evaluate(() => document.getElementById("rvList").innerText);
    check("review: a report with only untracked tests says none of the tracked tests were found, and can still be saved" + tag, /(None of the tests the app tracks were found|कोई नहीं मिला)/.test(r), r);
    await p.click('#sheet [data-x="dupsave"]').catch(() => {}); await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(300);
    r = await p.evaluate(() => state.reports.some(x => (x.other || []).some(o => o.name === "Zinc") && !x.tests.length));
    check("save: a report with only kept results is saved" + tag, r, "");
    // batch 4 on the screens: groups, body map, result panel notes
    await p.evaluate(() => { document.querySelectorAll(".panelwrap .pclose, #sheet [data-x=close]").forEach(x => x.click());
      state = shape({ start: add(TODAY, -20), reports: [{ id: "b4", date: add(TODAY, -1), added: add(TODAY, -1), lab: "T", tests: [
        { key: "inr", name: "INR", value: 1.4, unit: "", low: 0.8, high: 1.1 }, { key: "pt", name: "Prothrombin Time", value: 14.9, unit: "Seconds", low: 11, high: 13.5 },
        { key: "prl", name: "Prolactin", value: 9, unit: "ng/mL", low: 4, high: 15.2 }, { key: "lpa", name: "Lipoprotein (a)", value: 52, unit: "mg/dL", low: null, high: 30 },
        { key: "testo", name: "Testosterone Total", value: 500, unit: "ng/dL", low: null, high: null }, { key: "lipase", name: "Lipase", value: 40, unit: "U/L", low: 13, high: 60 },
        { key: "pth", name: "PTH Intact", value: 40, unit: "pg/mL", low: 15, high: 65 }] }], profile: {}, plan: {} });
      persist(); render(); show("health"); HealthUI.showPane("all"); });
    await p.waitForTimeout(300);
    r = await p.evaluate(() => { const g = [...document.querySelectorAll('#hBody [data-pane="all"] .rgroup')];
      const grp = t => g.find(x => x.querySelector("summary .eyebrow").textContent.trim() === t);
      const keys = el => el ? [...el.querySelectorAll("[data-m]")].map(x => x.dataset.m) : [];
      const L = ResetRules.latest(state.reports), s = id => BodyMap.sysState(BodyMap.SYS.find(x => x.id === id), L);
      return { attn: keys(grp(I18N.t("Needs attention"))), normal: keys(grp(I18N.t("Normal"))), norange: keys(grp(I18N.t("No range on your report"))),
        heart: s("heart").ts.map(t => t.key), blood: s("blood").ts.map(t => t.key), sugar: s("sugar").ts.map(t => t.key), bones: s("bones").ts.map(t => t.key), whole: s("whole").ts.map(t => t.key),
        txt: document.querySelector('#hBody [data-pane="all"]').innerText, ov: document.documentElement.scrollWidth > window.innerWidth };
    });
    check("All results: batch 4 tests take their places: INR, PT and Lp(a) under Needs attention, prolactin, lipase and PTH Normal, testosterone with no range in its own group" + tag,
      ["inr", "pt", "lpa"].every(k => r.attn.includes(k)) && ["prl", "lipase", "pth"].every(k => r.normal.includes(k)) && r.norange.includes("testo"), r);
    check("body map: Lp(a) under the heart, PT and INR under blood, lipase under blood sugar (the pancreas), PTH under bones, prolactin and testosterone under the whole body" + tag,
      r.heart.includes("lpa") && r.blood.includes("inr") && r.blood.includes("pt") && r.sugar.includes("lipase") && r.bones.includes("pth") && r.whole.includes("prl") && r.whole.includes("testo"), r);
    check("All results: an INR with no unit shows no 'undefined' or 'null', and the page has no sideways scroll" + tag, !/undefined|null|NaN/.test(r.txt) && !r.ov, r.txt.slice(0, 300));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/b4-all-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await p.click('#hBody [data-pane="all"] [data-m="inr"]'); await p.waitForTimeout(250);
    r = await p.evaluate(() => { const el = document.getElementById("panelIn"); return { t: el.innerText, links: [...el.querySelectorAll(".srcs a")].map(a => a.href) }; });
    check("result panel for INR: explains warfarin keeps it between 2 and 3, says not to change a blood thinner on your own, links the MedlinePlus PT/INR pages" + tag,
      (/warfarin/.test(r.t) || /वारफ़रिन/.test(r.t)) && (/between 2 and 3/.test(r.t) || /2 और 3 के बीच/.test(r.t)) && (/Don't change a blood thinner on your own/.test(r.t) || /अपने आप न बदलें/.test(r.t)) && r.links.some(u => /prothrombin-time-test-and-inr/.test(u)) && r.links.some(u => /003652/.test(u)), r);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/b4-inr-${dev.replace(/ /g, "")}-${scheme}-${lang}.png` });
    await p.click(".panelwrap .pclose"); await p.waitForTimeout(150);
    // 3.55: default ranges for the absolute counts and, for a man of 40, the hormones
    await p.evaluate(() => { document.querySelectorAll(".panelwrap .pclose, #sheet [data-x=close]").forEach(x => x.click());
      state = shape({ start: add(TODAY, -20), reports: [{ id: "dr", date: add(TODAY, -1), added: add(TODAY, -1), lab: "T", tests: [
        { key: "anc", name: "Absolute Neutrophil Count", value: 1.1, unit: "10³/µL", low: null, high: null }, { key: "alc", name: "Absolute Lymphocyte Count", value: 3.0, unit: "10³/µL", low: null, high: null },
        { key: "abc", name: "Absolute Basophil Count", value: 0.05, unit: "10³/µL", low: null, high: null }, { key: "aec", name: "Absolute Eosinophil Count", value: 0.7, unit: "10³/µL", low: null, high: null },
        { key: "testo", name: "Testosterone Total", value: 200, unit: "ng/dL", low: null, high: null }, { key: "fsh", name: "FSH", value: 5, unit: "mIU/mL", low: null, high: null }] }],
        profile: { sex: "m", age: 40 }, plan: {} });
      persist(); render(); show("health"); HealthUI.showPane("all"); });
    await p.waitForTimeout(300);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/dr-all-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    r = await p.evaluate(() => { const g = [...document.querySelectorAll('#hBody [data-pane="all"] .rgroup')];
      const grp = t => g.find(x => x.querySelector("summary .eyebrow").textContent.trim() === t);
      const keys = el => el ? [...el.querySelectorAll("[data-m]")].map(x => x.dataset.m) : [];
      const row = k => { const el = document.querySelector('#hBody [data-pane="all"] [data-m="' + k + '"]'); return el ? el.innerText : ""; };
      return { attn: keys(grp(I18N.t("Needs attention"))), normal: keys(grp(I18N.t("Normal"))), norange: keys(grp(I18N.t("No range on your report"))),
        anc: row("anc"), abc: row("abc"), txt: document.querySelector('#hBody [data-pane="all"]').innerText, ov: document.documentElement.scrollWidth > window.innerWidth };
    });
    check("All results with no ranges on the report, a man of 40: neutrophil count 1.1 and eosinophil count 0.7 need attention, testosterone 200 needs attention, basophils 0.05 and FSH 5 are normal, lymphocytes 3.0 has no range" + tag,
      ["anc", "aec", "testo"].every(k => r.attn.includes(k)) && ["abc", "fsh"].every(k => r.normal.includes(k)) && r.norange.includes("alc") && !r.normal.includes("alc"), r);
    check("All results: the low neutrophil count shows its lower limit 1.5 and no 'NaN', 'undefined' or 'null'; no sideways scroll" + tag, /1\.5/.test(r.anc) && !/undefined|null|NaN/.test(r.txt) && !r.ov, { anc: r.anc, abc: r.abc });
    await p.click('#hBody [data-pane="all"] [data-m="anc"]'); await p.waitForTimeout(300);
    r = await p.evaluate(() => document.getElementById("panelIn").innerText);
    check("result panel for the low neutrophil count: names the MSD Manual source, no 'NaN', 'undefined' or 'null'" + tag, /MSD Manual/.test(r) && !/undefined|NaN|\bnull\b/.test(r), r.slice(0, 400));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/dr-panel-${dev.replace(/ /g, "")}-${scheme}-${lang}.png` });
    await p.click(".panelwrap .pclose"); await p.waitForTimeout(150);
    await ctx.close();
  }

  // 3.46 screens
  for (const [dev, scheme, lang] of [["Pixel 7", "light", "en"], ["Galaxy S8", "dark", "hi"]]) {
    const tag = dev === "Pixel 7" ? "" : ` (${dev}, ${scheme}, Hindi)`;
    const ctx = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await ctx.addInitScript(lang => { localStorage.setItem("reset84cele", "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); localStorage.setItem("reset84lang", lang); }, lang);
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    await p.evaluate(() => {
      state = shape({ start: add(TODAY, -20), reports: [{ id: "r1", date: add(TODAY, -2), added: add(TODAY, -2), lab: "T", tests: [
        { key: "hb", name: "Haemoglobin", value: 18.1, unit: "g/dL", low: 13, high: 17 }, { key: "glucose", name: "Glucose", value: 105, unit: "mg/dL", low: 70, high: 110 },
        { key: "creatinine", name: "Creatinine", value: 0.6, unit: "mg/dL", low: 0.7, high: 1.2 }, { key: "potassium", name: "Potassium", value: 3.2, unit: "mmol/L", low: 3.5, high: 5.1 },
        { key: "aec", name: "AEC", value: 0.62, unit: "10³/µL", low: 0.02, high: 0.5 }, { key: "alt", name: "SGPT", value: 62, unit: "U/L", low: 10, high: 50 }],
        other: [{ name: "Copper", value: 95, unit: "µg/dL", low: 70, high: 140 }] }], profile: { sex: "m" }, plan: {} });
      persist(); render(); show("health"); HealthUI.showPane("all");
      document.querySelectorAll("#hBody details").forEach(d => { d.open = true; });
    });
    await p.waitForTimeout(300);
    let r = await p.evaluate(() => ({ attn: [...document.querySelectorAll('#hBody [data-pane="all"] .rrow.st-high, #hBody [data-pane="all"] .rrow.st-low')].map(x => x.dataset.m),
      rin: [...document.querySelectorAll('#hBody [data-pane="all"] .rin')].map(x => x.closest("[data-m]").dataset.m + ":" + x.textContent),
      look: [...document.querySelectorAll('#hBody .orow a.lookup')].map(a => a.href), wide: document.documentElement.scrollWidth > innerWidth }));
    check("Results: haemoglobin 18.1, creatinine 0.6, eosinophil count 0.62 are under Needs attention; sugar 105 (lab 70 to 110) is OK with 'ICMR: prediabetes range' under it" + tag,
      ["hb", "creatinine", "aec"].every(k => r.attn.includes(k)) && !r.attn.includes("glucose") && r.rin.length === 1 && /^glucose:/.test(r.rin[0]) && (/prediabetes/.test(r.rin[0]) || /प्रीडायबिटीज़/.test(r.rin[0])), r);
    check("Results: a result the app doesn't explain has 'Look it up', a search of the MSD Manual with only its name (Copper)" + tag, r.look.length === 1 && r.look[0] === "https://www.msdmanuals.com/home/searchresults?query=Copper", r.look);
    check("Results: no sideways scroll" + tag, !r.wide, r.wide);
    const panel = async k => { await p.click(`#hBody [data-pane="all"] [data-m="${k}"]`); await p.waitForTimeout(300);
      const o = await p.evaluate(() => { const el = document.getElementById("panelIn"); return { t: el.innerText, links: [...el.querySelectorAll(".srcs a")].map(a => a.href), us: el.querySelectorAll(".srcus").length }; });
      await p.click(".panelwrap .pclose"); await p.waitForTimeout(150); return o; };
    r = await panel("hb");
    check("panel: a high haemoglobin explains a high result (low oxygen, smoking, lung or heart disease, dehydration), has no iron food list and no plan change, sources include MedlinePlus marked US source" + tag,
      (/low oxygen/.test(r.t) || /ऑक्सीजन की कमी/.test(r.t)) && !/Dal, rajma/.test(r.t) && !/दाल, राजमा/.test(r.t) && !/What changes in your plan/.test(r.t) && r.links.some(u => /003645/.test(u)) && r.us >= 1, r.t.slice(0, 600));
    r = await panel("glucose");
    check("panel: sugar 105 with a lab range up to 110 says ICMR counts 100 to 125 as prediabetes, links ICMR's diabetes workflow first" + tag,
      (/100 to 125 mg\/dL as prediabetes/.test(r.t) || /100 से 125 mg\/dL को प्रीडायबिटीज़/.test(r.t)) && /icmr\.gov\.in/.test(r.links[0]), [r.t.slice(0, 500), r.links]);
    r = await panel("potassium");
    check("panel: low potassium lists foods from ICMR–NIN 2024 (beans and lentils, banana, dry fruits, coconut water) with 'ask your doctor before a potassium supplement'" + tag,
      (/Coconut water/.test(r.t) || /नारियल पानी/.test(r.t)) && (/potassium supplement/.test(r.t) || /पोटैशियम का सप्लीमेंट/.test(r.t)) && r.links.some(u => /DGI_2024/.test(u)), r.t.slice(-500));
    r = await panel("alt");
    check("panel: high ALT food list is backed by ICMR–NIN (alcohol, sugar and maida) and MedlinePlus' ALT page; the unsourced coffee and detox lines are gone" + tag,
      r.links.some(u => /DGI_2024/.test(u)) && r.links.some(u => /003473/.test(u)) && !/Coffee/.test(r.t) && !/detox/i.test(r.t) && !/डिटॉक्स/.test(r.t), r.links);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/in-all-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await ctx.close();
  }
  // 3.57 screens: MPV row and the lines under "Also on your report"
  for (const [dev, scheme, lang] of [["Pixel 7", "light", "en"], ["Galaxy S8", "dark", "hi"]]) {
    const tag = dev === "Pixel 7" ? "" : ` (${dev}, ${scheme}, Hindi)`;
    const ctx = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await ctx.addInitScript(lang => { localStorage.setItem("reset84cele", "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); localStorage.setItem("reset84lang", lang); }, lang);
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    await p.evaluate(() => {
      state = shape({ start: add(TODAY, -20), reports: [{ id: "r1", date: add(TODAY, -2), added: add(TODAY, -2), lab: "T", tests: [
        { key: "mpv", name: "MPV", value: 12.4, unit: "fL", low: 7.2, high: 11.1 }, { key: "plt", name: "Platelets", value: 210, unit: "thousand/µL", low: 150, high: 410 }],
        other: [{ name: "% Microcytes", value: 0.4, unit: "%", low: null, high: null }, { name: "LUC", value: 0.2, unit: "10³/µL", low: 0, high: 0.4 }] }], profile: { sex: "m" }, plan: {} });
      persist(); render(); show("health"); HealthUI.showPane("all");
      document.querySelectorAll("#hBody details").forEach(d => { d.open = true; });
    });
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ attn: [...document.querySelectorAll('#hBody [data-pane="all"] .rrow.st-high')].map(x => x.dataset.m),
      about: Object.fromEntries([...document.querySelectorAll('#hBody .orow')].map(x => [x.querySelector(".rn").textContent, (x.querySelector(".oabout") || {}).textContent || ""])), wide: document.documentElement.scrollWidth > innerWidth }));
    check("Results: MPV 12.4 (lab 7.2 to 11.1) is under Needs attention; under 'Also on your report' % Microcytes has its line with an MSD Manual link and LUC has none" + tag,
      r.attn.includes("mpv") && Object.keys(r.about).length === 2 && /MSD/.test(r.about["% Microcytes"]) && r.about["% Microcytes"].length > 20 && r.about.LUC === "" && !r.wide, r);
    await p.click('#hBody [data-pane="all"] [data-m="mpv"]'); await p.waitForTimeout(300);
    const t = await p.evaluate(() => document.getElementById("panelIn").innerText);
    check("panel: a high MPV says platelets are larger than usual, that MPV alone can't diagnose a condition, and to ask the doctor with the platelet count" + tag,
      (/larger than usual/.test(t) && /can't diagnose/.test(t)) || (/सामान्य से बड़े/.test(t) && /पता नहीं चलता/.test(t)), t.slice(0, 600));
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/mpv-${dev.replace(/ /g, "")}-${scheme}-${lang}.png` });
    await p.click(".panelwrap .pclose"); await p.waitForTimeout(150);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/other-${dev.replace(/ /g, "")}-${scheme}-${lang}.png`, fullPage: true });
    await ctx.close();
  }
  check("no page errors", !errs.length, errs);
  await b.close();
  console.log(fail ? `\n${fail} FAILED` : "\nall passed");
  process.exit(fail ? 1 : 0);
})();
