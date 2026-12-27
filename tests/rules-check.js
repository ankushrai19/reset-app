// node tests/rules-check.js — result-name matching and the week-1 chai taper. Made-up values only.
global.window = {};
require("../rules.js");
const R = window.ResetRules;
let fail = 0;
const log = require("./log");
const check = (label, got, want) => { const ok = got === want; if (!ok) fail++; log(ok, label, `got ${got}, want ${want}`); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(40), ok ? "" : `got ${got}, want ${want}`); };

// names on real lab reports -> tracked marker (null = a different test we don't track)
const NAMES = {
  "Haemoglobin": "hb", "Hemoglobin (Hb)": "hb", "Mean Corpuscular Hemoglobin (MCH)": "mch", "MCHC": "mchc",
  "HbA1c": "hba1c", "Hb A1c": "hba1c", "Glycated Hemoglobin": "hba1c",
  "Fasting Blood Sugar": "glucose", "Glucose, Fasting": "glucose", "Glucose (Random)": "rbs",
  "HDL Cholesterol": "hdl", "Non-HDL Cholesterol": null, "VLDL Cholesterol": null, "LDL Cholesterol Direct": "ldl",
  "Cholesterol, Total": "chol", "HDL/LDL ratio": null,
  "Iron, Serum": "iron", "Total Iron Binding Capacity (TIBC)": "tibc", "Transferrin Saturation": "tsat", "Serum Ferritin": "ferritin",
  "Calcium, Total": "calcium", "Ionized Calcium": null,
  "Creatinine, Serum": "creatinine", "Urine Creatinine": null, "Creatinine clearance": null, "Microalbumin/Creatinine": null,
  "25-OH Vitamin D (Total)": "vitd", "1,25-Dihydroxy Vitamin D": null,
  "Vitamin B12": "b12", "Holo-transcobalamin": null,
  "SGPT/ALT": "alt", "ALT (SGPT)": "alt", "SGOT/SGPT": null, "AST/ALT Ratio": null,
  "hs-CRP": "crp", "TSH - Ultrasensitive": "tsh", "Free T4": "ft4", "eGFR": "egfr",
  // 3.38: names seen on real reports
  "Fasting Plasma Glucose": "glucose", "BLOOD SUGAR FASTING (BSF)": "glucose", "BLOOD SUGAR (FASTING)": "glucose", "Estimated Average Glucose": null,
  "Post Prandial Blood Sugar": "ppbs", "CRP (C-Reactive Protein)": null, "C-Reactive Protein": null, "CRP Quantitative": null,
  "hsCRP": "crp", "High Sensitivity CRP": "crp", "C-Reactive Protein (hs-CRP)": "crp", "Serum Vitamin D3": "vitd",
  "Erythrocyte Sedimentation Rate": "esr", "GGTP (Gamma GT), Serum": "ggt"
};
for (const [n, k] of Object.entries(NAMES)) check("name: " + n, R.keyFor(n), k);

// a report that lists the same test twice: the first value counts
const L = R.latest([{ id: "a", date: "2026-01-01", tests: [{ key: "hb", value: 12 }, { key: "hb", value: 31 }] }]);
check("duplicate test in one report", L.hb.value, 12);

// chai taper: high sugar tapers to none by day 7; normal sugar stays at half in week 1
const high = [{ id: "s", date: "2026-01-01", tests: [{ key: "hba1c", value: 6.2, low: null, high: 5.7 }] }];
const ok = [{ id: "s", date: "2026-01-01", tests: [{ key: "hba1c", value: 5.2, low: null, high: 5.7 }, { key: "tg", value: 190, low: null, high: 150 }] }];
const P1 = [{ id: "chai", at: "16:30", t: "Chai with half the usual sugar", w: "" }];
const chai = (n, reps) => (R.apply(P1, n, 1, reps).find(h => h.id === "chai") || {}).t;
check("high sugar, day 2", chai(2, high), "Chai with half the usual sugar");
check("high sugar, day 5", chai(5, high), "Chai with a quarter of the usual sugar");
check("high sugar, day 7", chai(7, high), "Chai without sugar");
check("sugar normal, day 7", chai(7, ok), "Chai with half the usual sugar");
// women's limits apply only when the lab gives no range of its own
const st = (key, value, sex, low) => { R.setSex(sex); const s = R.status({ key, value, low: low ?? null, high: null }); R.setSex(null); return s; };
check("HDL 45, woman, no lab range: low", st("hdl", 45, "f"), "low");
check("HDL 45, man, no lab range: ok", st("hdl", 45, "m"), "ok");
check("HDL 45, sex not set: ok", st("hdl", 45, null), "ok");
check("Haemoglobin 12.5, woman: ok", st("hb", 12.5, "f"), "ok");
check("Haemoglobin 12.5, man: low", st("hb", 12.5, "m"), "low");
check("Haemoglobin 12.5, woman, lab range 13: low (lab wins)", st("hb", 12.5, "f", 13), "low");
// ---- gaps closed (Dec 2026) ----
// names in capitals, extra spaces, or letters with dots
for (const [n, k] of Object.entries({ "HAEMOGLOBIN  ": "hb", "  vitamin   b12 ": "b12", "S.G.P.T": "alt", "S.G.O.T.": "ast" })) check(`name: ${JSON.stringify(n)}`, R.keyFor(n), k);
// two reports with the same test date: the one saved later counts, whatever order they are stored in
const sameDay = (order) => R.latest(order.map(([id, added, v]) => ({ id, date: "2026-10-01", added, tests: [{ key: "vitd", value: v, low: 30, high: 100 }] }))).vitd.value;
check("same date: the report saved later counts", sameDay([["b", "2026-10-03", 40], ["a", "2026-10-02", 12]]), 40);
check("same date, stored the other way round: same answer", sameDay([["a", "2026-10-02", 12], ["b", "2026-10-03", 40]]), 40);
// chai taper when only fasting glucose is high (HbA1c normal)
const glu = [{ id: "g", date: "2026-01-01", tests: [{ key: "glucose", value: 130, low: 70, high: 100 }, { key: "hba1c", value: 5.2, low: null, high: 5.7 }] }];
check("high fasting glucose, day 2", chai(2, glu), "Chai with half the usual sugar");
check("high fasting glucose, day 5", chai(5, glu), "Chai with a quarter of the usual sugar");
check("high fasting glucose, day 7", chai(7, glu), "Chai without sugar");
// ---- results in other units (3.12): converted to the app's unit, factors from MedlinePlus and the MSD Manual ----
const U = (key, value, unit, low = null, high = null) => R.std({ key, value, unit, low, high });
for (const [key, v, unit, want, st] of [
  ["glucose", 7.5, "mmol/L", 135, "high"], ["glucose", 5.0, "mmol/l", 90, "ok"], ["chol", 5.2, "mmol/L", 201, "high"], ["hdl", 1.0, "mmol/L", 39, "low"],
  ["ldl", 3.4, "mmol/L", 131, "high"], ["tg", 1.7, "mmol/L", 151, "high"], ["hba1c", 42, "mmol/mol", 6.0, "high"], ["hba1c", 53, "mmol/mol", 7.0, "high"],
  ["vitd", 50, "nmol/L", 20, "low"], ["b12", 150, "pmol/L", 203, "ok"], ["calcium", 2.3, "mmol/L", 9.2, "ok"], ["phosphorus", 1.1, "mmol/L", 3.4, "ok"],
  ["creatinine", 106, "µmol/L", 1.2, "ok"], ["creatinine", 106, "μmol/L", 1.2, "ok"], ["creatinine", 106, "umol/L", 1.2, "ok"], ["creatinine", 150, "micromol/L", 1.7, "high"],
  ["uric", 500, "µmol/L", 8.4, "high"], ["hb", 125, "g/L", 12.5, "low"], ["iron", 15, "µmol/L", 84, "ok"], ["crp", 0.5, "mg/dL", 5, "high"]]) {
  const t = U(key, v, unit), cat = R.CATALOG[key].unit;
  check(`unit: ${key} ${v} ${unit} = ${want} ${cat} (${st})`, `${t.value} ${t.unit} ${R.status({ key, value: v, unit })}`, `${want} ${cat} ${st}`);
}
const lab = U("glucose", 5.0, "mmol/L", 3.9, 5.5);
check("unit: the lab's range converts too (3.9 to 5.5 mmol/L = 70 to 99)", `${lab.low}-${lab.high}`, "70-99");
check("unit: what the report said is kept", JSON.stringify(lab.orig), '{"value":5,"unit":"mmol/L","low":3.9,"high":5.5}');
check("unit: HbA1c 48 mmol/mol is 6.5% (diabetes range)", U("hba1c", 48, "mmol/mol").value, 6.5);
for (const [key, v, unit] of [["glucose", 110, "mg/dL"], ["glucose", 110, "mg/dl"], ["glucose", 110, "mg%"], ["hb", 14, "gm/dl"], ["egfr", 95, "mL/min/1.73m²"], ["tsh", 2, "mIU/L"], ["vitd", 25, ""]])
  check(`unit: ${key} in ${unit || "no unit"} is used as it is`, U(key, v, unit).value === v && !U(key, v, unit).orig, true);
check("unit: an unknown unit is not guessed (kept as written)", JSON.stringify(U("glucose", 110, "xyz")), JSON.stringify({ key: "glucose", value: 110, unit: "xyz", low: null, high: null }));
check("unit: an unknown unit is flagged for checking", R.unitState("glucose", "xyz"), "unknown");
check("unit: a known unit is not flagged", R.unitState("glucose", "mmol/L") + R.unitState("glucose", "mg/dL") + R.unitState("glucose", ""), "knownknownknown");
const once = U("glucose", 7.5, "mmol/L");
check("unit: converting twice gives the same result", JSON.stringify(R.std(once)), JSON.stringify(once));
const Lm = R.latest([{ id: "a", date: "2026-01-01", tests: [{ key: "glucose", value: 7.5, unit: "mmol/L", low: 3.9, high: 5.5 }] }, { id: "b", date: "2026-03-01", tests: [{ key: "glucose", value: 110, unit: "mg/dL", low: 70, high: 100 }] }]);
check("unit: a later report in mg/dL compares with an earlier one in mmol/L", `${Lm.glucose.value} prev ${Lm.glucose.prev.value}`, "110 prev 135");
process.exit(fail ? 1 : 0);
