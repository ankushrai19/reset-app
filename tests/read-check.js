// Serve the repo (python3 -m http.server 8790) then: node tests/read-check.js
// Reading reports from photos, screenshots and PDFs (3.26): the rules that turn read lines into results (reportparse.js),
// the phone's reader (ocr.js) on made-up report pictures drawn here, the upload screens, and "Get a better read" with a
// stand-in for the Cloud Function (no real Claude call). Made-up values only.
const fs = require("fs"), path = require("path"), os = require("os");
const { chromium, devices } = require("playwright");
global.window = {}; require("../rules.js"); global.window.ResetRules = window.ResetRules;
const P = require("../reportparse.js"), F = require("../functions/read.js");
const URL = process.env.URL || "http://localhost:8790/";
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(!!ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(72), ok ? "" : JSON.stringify(info)); };
const one = (line, conf, words) => (P.parseLine(line, conf, words) || [])[0];   // the first test on the line

// ---------- 1. lines to results (no browser) ----------
let t = one("HbA1c (Glycated Haemoglobin) 5.6 % 4.0 - 5.6");
check("'HbA1c 5.6 % 4.0 - 5.6' reads as HbA1c 5.6 %, range 4 to 5.6", t && t.key === "hba1c" && t.value === 5.6 && t.unit === "%" && t.low === 4 && t.high === 5.6 && !t.doubt, t);
t = one("Total Cholesterol 212 H mg/dL < 200");
check("a result with an H flag and a '< 200' range: 212 mg/dL, under 200", t && t.key === "chol" && t.value === 212 && t.high === 200 && t.low == null && !t.doubt, t);
t = one("HDL Cholesterol 38 L mg/dL > 40");
check("a '> 40' range: HDL 38, healthy from 40", t && t.key === "hdl" && t.value === 38 && t.low === 40 && t.high == null, t);
t = one("SGPT (ALT) 58 U/L Up to 45");
check("'Up to 45' is a range with a top only", t && t.key === "alt" && t.value === 58 && t.high === 45, t);
t = one("Glucose Fasting 1,020 mg/dL 70 - 100");
check("'1,020' is one thousand and twenty (and is marked to check: too high to be likely)", t && t.value === 1020 && t.doubt === "range", t);
t = one("C-Reactive Protein (hs-CRP) <0.5 mg/L 0 - 3");
check("'<0.5' keeps the number 0.5 and is marked to check", t && t.key === "crp" && t.value === 0.5 && t.doubt === "unsure", t);
t = one("Haemoglobin 13.5H g/dL 13.0 - 17.0");
check("a flag stuck to the number ('13.5H') is split off", t && t.value === 13.5 && t.low === 13 && t.high === 17, t);
check("S.G.P.T, SGPT and ALT are the same test", ["S.G.P.T 40 U/L", "SGPT 40 U/L", "ALT 40 U/L"].every(l => (one(l) || {}).key === "alt"), ["S.G.P.T 40 U/L", "SGPT 40 U/L", "ALT 40 U/L"].map(l => (one(l) || {}).key));
check("look-alike tests are ignored: PLCR, VLDL, the cholesterol ratio, eAG", ["PLCR 10.2 fL 7.5 - 11.5", "VLDL Cholesterol 32 mg/dL", "Total Cholesterol / HDL Ratio 5.6", "eAG (Estimated Average Glucose) 126 mg/dL"].every(l => !one(l)), ["PLCR 10.2", "VLDL 32", "ratio", "eAG"].map((x, i) => one(["PLCR 10.2 fL 7.5 - 11.5", "VLDL Cholesterol 32 mg/dL", "Total Cholesterol / HDL Ratio 5.6", "eAG (Estimated Average Glucose) 126 mg/dL"][i])));
t = one("Haemoglobin 13.5 g/dL 13.0 - 17.0 Platelet Count 2.5 lakh/cumm");
check("two columns on one line: the first test keeps only its own unit and range", t && t.key === "hb" && t.value === 13.5 && t.unit === "g/dL" && t.low === 13 && t.high === 17, t);
t = one("Vitamin D (25-OH) 30 - 100 ng/mL");
check("a line with only the range (the result unread) asks you to type the value", t && t.key === "vitd" && t.value == null && t.doubt === "unread", t);
t = one("TSH 2.30 plU/mL 0.54 - 5.30");
check("a misread unit 'plU/mL' is read as µIU/mL", t && t.key === "tsh" && /µIU\/mL/i.test(t.unit), t);
t = one("HbAlc 6.2 % 4.0 - 5.6");
check("'HbAlc' (l for 1) is read as HbA1c", t && t.key === "hba1c" && t.value === 6.2, t);
t = one("Creatinine 0.9O mg/dL 0.70 - 1.20");
check("a letter O at the end of a number is read as 0", t && t.value === 0.9, t);
// 3.51: the name and file stay with the report when two phones merge (sync.js merge, run in node)
{
  const src = fs.readFileSync(path.join(__dirname, "../sync.js"), "utf8"), fn = src.match(/function merge\(local, cloud\) \{[\s\S]*?\n\}/);
  const merge = fn && new Function("return " + fn[0])();
  const rep = (id, name, file) => ({ id, date: "2026-10-10", added: "2026-10-10", lab: "L", name, file, tests: [{ key: "hb", value: 14 }] });
  const out = merge && merge({ start: "2026-01-01", days: {}, reports: [rep("a", "Ravi Sample", "ravi.pdf")] }, { start: "2026-01-01", days: {}, reports: [rep("b", "Ravi Sample", "IMG_2041.jpg")] }).reports;
  check("sync: a report's patient name and file name reach the other phone (reports from both phones keep theirs)", out && out.length === 2 && out.every(r => r.name === "Ravi Sample") && out.map(r => r.file).sort().join() === "IMG_2041.jpg,ravi.pdf", out);
}
// 3.51: the patient's name near the top of the report (made-up names)
const NM = l => P.findName([l]);
check("patient name: 'Patient Name : Mr. Ravi Kumar Sample' reads as 'Ravi Kumar Sample' (title dropped)", NM("Patient Name : Mr. Ravi Kumar Sample") === "Ravi Kumar Sample", NM("Patient Name : Mr. Ravi Kumar Sample"));
check("patient name: 'Name: Asha Sample Age: 34 Yrs Sex: F' stops before the age", NM("Name: Asha Sample Age: 34 Yrs Sex: F") === "Asha Sample", NM("Name: Asha Sample Age: 34 Yrs Sex: F"));
check("patient name: 'Pt. Name : MRS. SUNITA SAMPLE   Age/Sex : 45/F' and 'Patient Name: Rahul Sample | UHID: 12345'", NM("Pt. Name : MRS. SUNITA SAMPLE       Age/Sex : 45/F") === "SUNITA SAMPLE" && NM("Patient Name: Rahul Sample | UHID: 12345") === "Rahul Sample", [NM("Pt. Name : MRS. SUNITA SAMPLE       Age/Sex : 45/F"), NM("Patient Name: Rahul Sample | UHID: 12345")]);
check("patient name: 'Patient s Name' (a misread apostrophe) and 'Name of the patient - Kiran Sample' are read", NM("Patient s Name: Neha Sample (F)") === "Neha Sample" && NM("Name of the patient - Kiran Sample") === "Kiran Sample", [NM("Patient s Name: Neha Sample (F)"), NM("Name of the patient - Kiran Sample")]);
check("patient name: never the doctor, the lab, a test heading or an empty label ('Ref. By Dr. A', 'Referring Doctor Name: Dr B', 'Lab Name: X Diagnostics', 'Test Name Result Unit', 'Name of Test', 'Patient Name :', 'Name : Mr.')",
  ["Ref. By Dr. Anil Sample", "Referring Doctor Name: Dr Paul", "Lab Name: City Diagnostics", "Test Name Result Unit", "Name of Test Result Unit", "Patient Name :", "Name : Mr.", "Haemoglobin 13.2 g/dL"].every(l => NM(l) === ""), ["Ref. By Dr. Anil Sample", "Lab Name: City Diagnostics", "Test Name Result Unit", "Name : Mr."].map(NM));
check("patient name: a whole report finds the name line among the others", P.parse(["SAMPLE DIAGNOSTICS LABORATORY", "Patient Name : Mr. Ravi Sample   Age : 40 Yrs", "Ref. By : Dr. Self", "Haemoglobin 13.5 g/dL 13.0 - 17.0"], { today: "2026-12-01" }).name === "Ravi Sample", "");

t = one("Vitamin D (25-OH) 112 ng/mL 30 - 100", 92, [{ t: "112", c: 41 }]);
check("a number the phone wasn't sure of (missed decimal point) is marked to check", t && t.doubt === "unsure", t);
t = one("HbA1c 6.2 % 40 - 56");
check("a lab range far off the usual one is dropped (the app's range is used) and marked", t && t.low == null && t.high == null && t.rangeDropped, t);
t = one("Glucose Fasting 5.4 mmol/L 3.9 - 5.5");
check("a result in mmol/L is kept as read (converted on save, as in 3.12)", t && t.value === 5.4 && /mmol\/L/i.test(t.unit), t);
t = one("Haemoglobin 13.5 g/dL 13.0 - 17.0", 55);
check("a line the phone read with low confidence is marked to check", t && t.doubt === "unsure", t);

const rep = P.parse([
  "SAMPLE DIAGNOSTICS LABORATORY", "Patient: Test Person   Age: 40 Y   DOB: 01/01/1986",
  "Sample Collected On: 12/11/2026 08:10   Reported On: 13/11/2026", "Haemoglobin 13.5 g/dL 13.0 - 17.0",
  "Vitamin B12", "236 pg/mL 197 - 771", "Haemoglobin 9.9 g/dL 13.0 - 17.0", "TSH 2.30 µIU/mL 0.54 - 5.30", "Creatinine 0.90 mg/dL 0.70 - 1.20",
  "Total Cholesterol 180 mg/dL < 200", "Triglycerides 140 mg/dL < 150"], { today: "2026-12-25" });
check("the collection date is found (12 Nov 2026), not the birth date or report date", rep.date === "2026-11-12", rep.date);
check("the lab's name is found at the top", rep.lab === "SAMPLE DIAGNOSTICS LABORATORY", rep.lab);
check("a test listed twice: the first value counts", rep.tests.filter(x => x.key === "hb").length === 1 && rep.tests.find(x => x.key === "hb").value === 13.5, rep.tests.filter(x => x.key === "hb"));
check("a name on one line and its result on the next are joined (B12 236)", (rep.tests.find(x => x.key === "b12") || {}).value === 236, rep.tests.find(x => x.key === "b12"));
check("6 results found, none to check, so the review opens straight away", rep.count === 6 && rep.doubtful === 0 && !P.unsure(rep), rep);
check("a date in the future is never used", P.parse(["Collected On: 12/11/2030", "Haemoglobin 13.5 g/dL"], { today: "2026-12-25" }).date === "", "");
check("fewer than 5 results: the phone isn't sure, and offers a better read", P.unsure({ count: 4, doubtful: 0 }) && !P.unsure({ count: 5, doubtful: 2 }) && P.unsure({ count: 6, doubtful: 4 }), "");
check("a page with no results gives nothing", P.parse(["Happy birthday", "Call 98xxxxxx01", "Thank you"]).count === 0, "");

// ---------- 3.38: layouts found on real lab reports (copied with made-up values, no names) ----------
const tests = (lines, opts) => P.parse(lines, Object.assign({ today: "2026-12-27" }, opts)).tests;
const get = (lines, key, opts) => tests(lines, opts).find(x => x.key === key);
t = get(["Fasting Plasma Glucose", "118  H  74  -  106  mg/dl"], "glucose");
check("'Fasting Plasma Glucose' with the value on the next line: 118, range 74 to 106", t && t.value === 118 && t.low === 74 && t.high === 106, t);
t = get(["BLOOD SUGAR FASTING (BSF)  91.6  mg/dl  74 - 110"], "glucose");
check("'BLOOD SUGAR FASTING (BSF)' is fasting glucose: 91.6, range 74 to 110", t && t.value === 91.6 && t.low === 74 && t.high === 110, t);
t = get(["Fasting Blood Sugar Level  Interpretation", "74-106  mg/dL  Normal", "Fasting Plasma Glucose", "103  74  -  106  mg/dl"], "glucose");
check("a table that names the test first, then the real result: the result with a value wins (103)", t && t.value === 103, t);
t = get(["Desirable : Upto 200", "Total Cholesterol", "176  Borderline : 200 - 239  mg/dl", "High : More than 240"], "chol");
check("'176 Borderline : 200 - 239': the value is 176 and the healthy range is 'Desirable: up to 200'", t && t.value === 176 && t.high === 200 && t.low == null, t);
t = get(["Total Cholesterol", "176  Borderline : 200 - 239  mg/dl"], "chol");
check("a 'Borderline' band alone is never used as the healthy range (the app's own range is used)", t && t.value === 176 && t.low == null && t.high == null, t);
t = get(["Thyroid Stimulating Hor-", "2.84  0.45 - 5.5  µIU/mL"], "tsh");
check("a test name broken over two lines ('Thyroid Stimulating Hor-'): TSH 2.84", t && t.value === 2.84 && t.high === 5.5, t);
t = one("TSH  2.84  0.45 - 5.5  mIU/mL");
check("TSH in 'mIU/mL' (not a unit the app knows for TSH) keeps the number and is marked to check", t && t.value === 2.84 && t.unit === "mIU/mL" && t.doubt === "unit", t);
t = one("Serum Vitamin D3  27.40  30 - 100  ng/ml");
check("'Serum Vitamin D3' is vitamin D: 27.4 ng/mL, 30 to 100", t && t.key === "vitd" && t.value === 27.4 && t.low === 30, t);
t = one("Erythrocyte Sedimentation Rate  26  mm/hr  <=14");
check("ESR with the range after the unit ('mm/hr <=14'): 26, healthy up to 14", t && t.key === "esr" && t.value === 26 && t.high === 14, t);
t = one("SERUM CREATININE(Kinetic  mod.Jaffe)  0.91  mg/dl  [0.70-1.20]");
check("a range in brackets '[0.70-1.20]' is read: creatinine 0.91, 0.7 to 1.2", t && t.key === "creatinine" && t.value === 0.91 && t.low === 0.7 && t.high === 1.2, t);
t = one("*eGFR (Calculated)  98.2  ml/min/1.73sq.m  [>60.0]");
check("'[>60.0]' in brackets and the unit 'ml/min/1.73sq.m': eGFR 98.2, healthy from 60", t && t.key === "egfr" && t.value === 98.2 && t.low === 60 && /ml\/min/i.test(t.unit), t);
const sexed = ["SGPT  62.10  IU/L", "MALE : UPTO 41.0", "FEMALE : UPTO 31.0"];
t = get(sexed, "alt"); const tf = get(sexed, "alt", { sex: "f" });
check("ranges for men and women on the lines below: a man (or sex not set) gets up to 41, a woman up to 31", t && t.high === 41 && tf && tf.high === 31, { t, tf });
t = get(["Male : Upto 35 U/L", "SGOT (AST) - Serum", "39.2  H  U/L", "METHOD :  IFCC  Female : Upto 31 U/L"], "ast");
check("a men's range on the line above the name and a women's below: up to 35 for a man", t && t.value === 39.2 && t.high === 35, t);
t = get(["Haemoglobin 11.8 g/dl 13-18(Male) 11.5-15(Female)"], "hb", { sex: "f" });
const tm = get(["Haemoglobin 11.8 g/dl 13-18(Male) 11.5-15(Female)"], "hb");
check("'13-18(Male) 11.5-15(Female)' on one line: a woman gets 11.5 to 15, a man 13 to 18", t && t.low === 11.5 && t.high === 15 && tm && tm.low === 13 && tm.high === 18, { t, tm });
t = get(["INORGANIC PHOSPHORUS  3.4  mg/dl", "Adult : 2.6 - 4.5 mg/dl", "Calcium  9.1  mg/dl"], "calcium");
const ph = get(["INORGANIC PHOSPHORUS  3.4  mg/dl", "Adult : 2.6 - 4.5 mg/dl", "Calcium  9.1  mg/dl"], "phosphorus");
check("a range line belongs to the result above it, never to the next test (phosphorus 2.6 to 4.5, calcium none)", ph && ph.low === 2.6 && ph.high === 4.5 && t && t.low == null && t.high == null, { ph, t });
check("a range for children or for pregnancy is never used ('Children : 4.0 - 7.0', 'Pregnancy …')", P.rangeLine("Children (1-12 years) : 4.0 - 7.0") === null && P.rangeLine("Pregnancy 1st trimester : 0.1 - 2.5") === null, "");
// 3.56: from a 2017 "full body" report layout (made-up values)
const ab = ["Age 36 Yrs.", "BLOOD UREA 17.5 mg /dl", "<50 year:19-44 mg/dl", ">50 year:18-55 mg/dl", "SERUM CREATININE 0.9 mg/dl 0.7 - 1.3"];
const ab1 = get(ab, "urea"), ab2 = get(ab.map(l => l.replace("Age 36", "Age 62")), "urea"), ab3 = get(ab.slice(1), "urea"), ab4 = get(ab.slice(1), "urea", { age: 55 }), ab5 = get(ab.map(l => l.replace("Age 36", "Age 50")), "urea");
check("a range by age band ('<50 year:19-44', '>50 year:18-55') uses the band of the age on the report: 36 gets 19 to 44, 62 gets 18 to 55",
  ab1 && ab1.low === 19 && ab1.high === 44 && ab2 && ab2.low === 18 && ab2.high === 55, { ab1, ab2 });
check("age bands: with no age on the report the profile's age is used (55 gets 18 to 55); with no age at all, or an age in no band (exactly 50), no range is used",
  ab4 && ab4.low === 18 && ab4.high === 55 && ab3 && ab3.low == null && ab3.high == null && ab5 && ab5.low == null && ab5.high == null, { ab3, ab4, ab5 });
const ab6 = get(["Age 17 Yrs", "ALKALINE PHOSPHATASE 110 U/L", "16 - 18 years : 52 - 171 U/I 47 - 119 U/I"], "alp"), ab7 = get(["Age 33 Yrs", "INORGANIC PHOSPHORUS 3.4 mg/dl", "Adult : 2.6 - 4.5 mg/dl", "16 - 18 years :2.7 - 4.9 mg/dl"], "phosphorus");
check("age bands: a band with two ranges (male and female columns) is never used; an adult outside every band keeps the 'Adult' range (phosphorus 2.6 to 4.5)",
  ab6 && ab6.low == null && ab7 && ab7.low === 2.6 && ab7.high === 4.5, { ab6, ab7 });
check("age bands for newborns, infants, children, days or months are never used", P.rangeLine("1 - 30 Days : 3.9 - 7.7 mg/dl") === null && P.rangeLine("Neonate:0.30-1.0") === null && P.rangeLine("Child (1-12 years) : 0.3 - 0.7") === null && P.rangeLine("1 Month - 1 year :3.5 - 6.6 mg/dl") === null, "");
const hl = P.parse(["Hemoglobin Distribution Width (HDW) 2.61 gm/dL 2.2 - 3 .2", "Corpuscular Haemoglobin 28.9 pg 24.0 - 35.0", "CHCM 31.0 gm/dl 33.0 - 37.0", "Haemoglobin (Hb) 13.9 gm/dl 14.0 - 18.0", "Mean Corpuscular Hb (MCH) 30.1 Pg. 27.0 - 31.0"], {});
const hb1 = hl.tests.find(x => x.key === "hb"), hdw = hl.other.find(o => /HDW/.test(o.name));
check("look-alikes of haemoglobin printed before it (HDW 2.61, Corpuscular Haemoglobin 28.9, CHCM) are never read as haemoglobin: haemoglobin is 13.9, MCH 30.1, and the three are kept under 'Also on your report'",
  hb1 && hb1.value === 13.9 && hl.tests.find(x => x.key === "mch").value === 30.1 && hl.other.length === 3 && !hl.tests.some(x => x.value === 2.61 || x.value === 28.9), { tests: hl.tests.map(x => x.key + "=" + x.value), other: hl.other.map(o => o.name) });
check("a decimal point printed with a space ('2.2 - 3 .2') is read as 3.2", hdw && hdw.low === 2.2 && hdw.high === 3.2, hdw);
check("patient name: a word from the next column ('Order ID', 'Profile') is not part of the name", NM("Name Mr. Ravi  Sample Order ID 1234567C") === "Ravi Sample" && NM("Patient Name : Ms. Asha Kumari Profile Full body") === "Asha Kumari", [NM("Name Mr. Ravi  Sample Order ID 1234567C"), NM("Patient Name : Ms. Asha Kumari Profile Full body")]);
check("plain CRP is not hs-CRP: 'CRP (C-Reactive Protein) <5.0 mg/l' is not saved as hs-CRP", !get(["CRP (C-Reactive Protein ) <5.0 mg/l <5.0 Negative >5.0 Positive"], "crp"), "");
t = one("hs-CRP  2.1  mg/L  0 - 3");
check("hs-CRP is still read: 2.1 mg/L", t && t.key === "crp" && t.value === 2.1, t);
t = one("Haemoglobin  14.6  dl");
check("a unit the phone half-read ('14.6 dl' for g/dl) keeps the number and is marked to check", t && t.key === "hb" && t.value === 14.6 && t.doubt === "unit", t);
t = one("Alanine Transaminase (SGPT)  34.7  unit/L");
check("'unit/L' is read as U/L", t && t.key === "alt" && t.value === 34.7 && /^units?\/L$/i.test(t.unit) && !t.doubt && window.ResetRules.std(t).value === 34.7, t);
t = one("SERUM IRON $  88.4  ugm/dl  40 - 155");
check("'ugm/dl' is read as a unit (iron 88.4, 40 to 155)", t && t.key === "iron" && t.value === 88.4 && /gm\/dL/i.test(t.unit) && !t.doubt, t);
let rd = P.parse(["Lab No. : 2025-26/10234 Date : Sep 16, 2026", "Sample Collection: Sep 16, 2026", "Haemoglobin 12.4 g/dl"], { today: "2026-12-27" });
check("a date written 'Sep 16, 2026' is found; a lab number like '2025-26/10234' is not a date", rd.date === "2026-09-16", rd.date);
check("a line with 'Lab No.' or 'Registration No' is never taken as the lab's name", P.findLab(["Registration No AB012345 Lab No 4455", "Lab No. : 2025-26/10234 Date : Sep 16, 2026", "SUNRISE PATHOLOGY LAB"]) === "SUNRISE PATHOLOGY LAB", P.findLab(["Registration No AB012345 Lab No 4455", "SUNRISE PATHOLOGY LAB"]));
const ages = [["Age/ Sex: 4 Years 11 Months / Male", 4], ["DOB/Age/Gender : 7 Y/Male", 7], ["Age/Gender : 62/Male", 62], ["Age : 8 Months", 0], ["Patient Name : Sample", null]].map(([l, want]) => ({ l, want, got: P.findAge([l]) }));
check("the age on the report is read in several layouts (4 years 11 months is 4; 8 months is 0)", ages.every(a => a.got === a.want), ages.filter(a => a.got !== a.want));

// what the better read returned is checked again on the phone
const fr = P.fromRead({ date: "2026-11-12", lab: "Lab <script>", tests: [{ name: "HbA1c", value: 6.2, unit: "%", low: 4, high: 5.6 }, { name: "PLCR", value: 10.2, unit: "fL" }, { name: "HbA1c", value: 9.9 }, { name: "Vitamin D", value: "abc" }, { name: "TSH", value: 2300, unit: "µIU/mL", low: 0.5, high: 5 }] }, "2026-12-25");
check("better read: only tracked tests, the first of each, numbers only", fr.count === 3 && fr.tests[0].value === 6.2 && !fr.tests.find(x => x.name === "PLCR") && fr.tests.find(x => x.key === "vitd").value == null, fr.tests);
check("better read: a value that can't be right (TSH 2300) is still marked to check", (fr.tests.find(x => x.key === "tsh") || {}).doubt === "range", fr.tests.find(x => x.key === "tsh"));
check("better read: no HTML gets through in the lab's name", !/[<>]/.test(fr.lab), fr.lab);
check("better read: a date in the future or not a date is dropped", P.fromRead({ date: "2031-01-01", tests: [] }, "2026-12-25").date === "" && P.fromRead({ date: "12/11/2026", tests: [] }).date === "", "");

// the Cloud Function's own checks (functions/read.js)
const img = "data:image/jpeg;base64," + "A".repeat(4000);
check("server: 1 to 4 JPEG or PNG pictures, or a PDF's text, are accepted", !F.checkBody({ images: [img] }) && !F.checkBody({ images: [img, img, img, img] }) && !F.checkBody({ text: "Hb 13.5" }), "");
check("server: 5 pictures, a picture too big, another file type or nothing are refused", ["images5", "big", "gif", "none"].every((k, i) => F.checkBody([{ images: [img, img, img, img, img] }, { images: ["data:image/jpeg;base64," + "A".repeat(2.2e6)] }, { images: ["data:image/gif;base64,AAAA"] }, {}][i]) === "bad-request"), "");
check("server: each picture counts toward the daily limit of 10; a PDF's text counts as 1", F.cost({ images: [img, img, img] }) === 3 && F.cost({ text: "x" }) === 1 && F.DAILY === 10, "");
const cl = F.clean({ date: "2026-11-12", lab: "<b>Lab</b>", tests: [{ name: "HbA1c", value: 6.2, unit: "%", low: 4, high: 5.6 }, { name: "X", value: "9" }, { name: "", value: 1 }], extra: "patient name" });
check("server: only date, lab and tests go back, numbers as numbers, no HTML", JSON.stringify(Object.keys(cl)) === '["date","lab","tests"]' && cl.tests.length === 1 && !/[<>]/.test(cl.lab), cl);
check("server: Claude is told to leave out the patient's name, age, ID, doctor and address", /Leave out the patient's name, age, ID, doctor and address/.test(F.SYSTEM), "");
const fnSrc = fs.readFileSync(path.join(__dirname, "../functions/index.js"), "utf8");
check("server: needs a signed-in user, the key comes from Firebase secrets, limit counted before the call", /verifyIdToken/.test(fnSrc) && /defineSecret\("ANTHROPIC_API_KEY"\)/.test(fnSrc) && fnSrc.indexOf("runTransaction") < fnSrc.indexOf("messages.create"), "");
check("server: refused answers fall back to another model, and anything but a finished answer is dropped", /fallbacks: "default"/.test(fnSrc) && /stop_reason !== "end_turn"/.test(fnSrc), "");
// no API key anywhere in the repo
const files = [], walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (/^(\.git|node_modules|vendor|preview)$/.test(f.name)) continue; const p = path.join(d, f.name); f.isDirectory() ? walk(p) : /\.(js|json|html|md|yml|py|txt)$/.test(f.name) && files.push(p); } };
walk(path.join(__dirname, ".."));
const leaked = files.filter(f => /sk-ant-[A-Za-z0-9_-]{10,}/.test(fs.readFileSync(f, "utf8")));
check("no Anthropic API key is written in any file of the repo", leaked.length === 0, leaked);

// ---------- 2. on the phone (browser) ----------
// a made-up report drawn on a canvas, and harder copies of it (tests/fixtures/draw-report.js)
const DRAW = require("./fixtures/draw-report.js");
const TRUE = { hb: 13.5, hba1c: 6.2, glucose: 96, chol: 212, hdl: 38, ldl: 130, tg: 158, alt: 58, vitd: 11.2, b12: 236, tsh: 2.3, creatinine: 0.9 };

// 3.38: a PDF of several pages: each page is a list of lines (text) or { jpg: Buffer, w, h } (a scanned page)
function pdfPages(pages) {
  const esc = s => s.replace(/[\\()]/g, m => "\\" + m).replace(/µ/g, "u");
  const objs = [], kids = [];
  objs[0] = "<< /Type /Catalog /Pages 2 0 R >>"; objs[1] = null; objs[2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  for (const pg of pages) {
    let stream, res;
    if (Array.isArray(pg)) { stream = "BT /F1 11 Tf 40 800 Td 14 TL " + pg.map(l => "(" + esc(l) + ") '").join(" ") + " ET"; res = "/Font << /F1 3 0 R >>"; }
    else { objs.push({ img: pg }); const im = objs.length; stream = "q 595 0 0 842 0 0 cm /Im1 Do Q"; res = "/XObject << /Im1 " + im + " 0 R >>"; }
    objs.push("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream"); const c = objs.length;
    objs.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << " + res + " >> /Contents " + c + " 0 R >>"); kids.push(objs.length);
  }
  objs[1] = "<< /Type /Pages /Kids [" + kids.map(k => k + " 0 R").join(" ") + "] /Count " + kids.length + " >>";
  const parts = [Buffer.from("%PDF-1.4\n", "latin1")], offs = []; let len = parts[0].length;
  objs.forEach((o, i) => {
    offs.push(len);
    const b = o.img ? Buffer.concat([Buffer.from((i + 1) + " 0 obj\n<< /Type /XObject /Subtype /Image /Width " + o.img.w + " /Height " + o.img.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + o.img.jpg.length + " >>\nstream\n", "latin1"), o.img.jpg, Buffer.from("\nendstream\nendobj\n", "latin1")])
      : Buffer.from((i + 1) + " 0 obj\n" + o + "\nendobj\n", "latin1");
    parts.push(b); len += b.length;
  });
  const x = len;
  parts.push(Buffer.from("xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + x + "\n%%EOF", "latin1"));
  return Buffer.concat(parts);
}
// a text PDF of the same made-up report (hand-made, one page)
function pdf(lines) {
  const esc = s => s.replace(/[\\()]/g, m => "\\" + m).replace(/µ/g, "u");
  const stream = "BT /F1 11 Tf 40 800 Td 14 TL " + lines.map(l => "(" + esc(l) + ") '").join(" ") + " ET";
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream"];
  let out = "%PDF-1.4\n", offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
  const x = out.length; out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("");
  return out + "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + x + "\n%%EOF";
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "read-check-"));
  const b = await chromium.launch(), errs = [];
  const shots = process.env.SHOTS;
  for (const [dev, scheme] of [["Pixel 7", "light"], ["Galaxy S8", "dark"]]) {
    const ctx = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await ctx.addInitScript(() => { localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84lang", "en"); });
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(dev + ": " + e.message));
    await p.goto(URL); await p.waitForTimeout(400);
    const tag = dev === "Pixel 7" ? "" : " (Galaxy S8, dark)";
    let imgs = {};
    if (dev === "Pixel 7") {
      imgs = await p.evaluate(DRAW);
      for (const [k, v] of Object.entries(imgs)) fs.writeFileSync(path.join(dir, k + (v.startsWith("data:image/png") ? ".png" : ".jpg")), Buffer.from(v.split(",")[1], "base64"));
      fs.writeFileSync(path.join(dir, "report.pdf"), pdf(["SAMPLE DIAGNOSTICS LABORATORY", "Sample Collected On: 12/11/2026", "Test Result Unit Reference Range", "Haemoglobin 13.5 g/dL 13.0 - 17.0", "HbA1c 6.2 H % 4.0 - 5.6", "Glucose Fasting 96 mg/dL 70 - 100", "Total Cholesterol 212 H mg/dL < 200", "HDL Cholesterol 38 L mg/dL > 40", "Triglycerides 158 H mg/dL < 150", "Vitamin D (25-OH) 11.2 L ng/mL 30 - 100", "TSH 2.30 uIU/mL 0.54 - 5.30"]));
    }
    const F_ = k => path.join(dir, k);
    const upload = async (files, wait) => { await p.evaluate(() => { const s = document.querySelector('#sheet [data-x="close"]'); if (s && !document.getElementById("sheet").hidden) s.click(); document.getElementById("hFile").value = ""; show("health"); });
      await p.setInputFiles("#hFile", files); await p.waitForSelector(wait || '#rvList, [data-x="better"], #sheet [data-x="again"]', { timeout: 90000 }); await p.waitForTimeout(200); };
    const sheet = () => p.evaluate(() => document.getElementById("sheetIn").innerText);
    const reviewed = () => p.evaluate(() => ({ date: document.getElementById("rvDate").value, lab: document.getElementById("rvLab").value,
      vals: Object.fromEntries([...document.querySelectorAll("#rvList input[data-i]")].map(i => [i.closest(".rv").querySelector("div").innerText.split("\n")[0].trim(), i.value])),
      n: document.querySelectorAll("#rvList .rv").length, check: document.querySelectorAll("#rvList .rv.doubt").length, over: document.documentElement.scrollWidth > innerWidth }));

    // a clear screenshot
    await upload(F_("clear.png"));
    let r = await reviewed();
    check("a clear screenshot: all 12 results read, the date and the lab found" + tag, r.n === 12 && r.date === "2026-11-12" && /SAMPLE DIAGNOSTICS/.test(r.lab), r);
    const vals = await p.evaluate(() => [...document.querySelectorAll("#rvList input[data-i]")].map(i => +i.value));
    check("a clear screenshot: every value shown matches the report, or is marked to check" + tag, await p.evaluate(TRUE => [...document.querySelectorAll("#rvList .rv")].every((row, n) => row.classList.contains("doubt") || Object.values(TRUE).includes(+row.querySelector("input[data-i]").value)), TRUE), vals);
    check("the review shows 'See your photo' to compare against" + tag, /See your photo/.test(await sheet()), "");
    check("no sideways scroll on the review" + tag, !r.over, r);
    if (shots) await p.screenshot({ path: path.join(shots, `read-review-${dev.replace(/ /g, "")}-${scheme}.png`) });
    // typing a value clears its 'check' mark; saving keeps no picture
    await p.evaluate(() => { const row = document.querySelector("#rvList .rv.doubt"); if (row) { const i = row.querySelector("input[data-i]"); i.value = "6.2"; i.dispatchEvent(new Event("input", { bubbles: true })); } });
    check("typing a value yourself clears its 'check this value' note" + tag, await p.evaluate(n => document.querySelectorAll("#rvList .rv.doubt").length === n - 1 || n === 0, r.check), r.check);
    await p.evaluate(() => { const fill = [...document.querySelectorAll("#rvList input[data-i]")].filter(i => !i.value); fill.forEach(i => { i.value = "30"; i.dispatchEvent(new Event("input", { bubbles: true })); }); });
    await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(300);
    const saved = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("reset84")); return { n: s.reports.length, t: s.reports[0].tests.length, date: s.reports[0].date, raw: localStorage.getItem("reset84").length, pic: /data:image|base64/.test(localStorage.getItem("reset84")) }; });
    check("saved as one report of 12 results, and no picture is kept" + tag, saved.n === 1 && saved.t === 12 && saved.date === "2026-11-12" && !saved.pic, saved);

    // a report in two screenshots
    await upload([F_("p1.png"), F_("p2.png")]);
    r = await reviewed();
    check("two screenshots of one report make one report with all 12 results" + tag, r.n === 12 && r.date === "2026-11-12", r);

    // a text PDF
    await upload(F_("report.pdf"));
    r = await reviewed();
    check("a text PDF: 8 results read from its own text, the same values" + tag, r.n === 8 && r.date === "2026-11-12" && r.check === 0, r);

    // 3.51: patient name and file name: read, edited, saved, shown; a report naming someone else asks first
    if (dev === "Pixel 7") {
      const body = (date, name, glu) => ["SAMPLE DIAGNOSTICS LABORATORY", name, `Sample Collected On: ${date}`, "Test Result Unit Reference Range", "Haemoglobin 13.5 g/dL 13.0 - 17.0", `Glucose Fasting ${glu} mg/dL 70 - 100`, "Total Cholesterol 182 mg/dL < 200", "HDL Cholesterol 48 mg/dL > 40", "Triglycerides 140 mg/dL < 150"];
      fs.writeFileSync(F_("ravi.pdf"), pdf(body("10/10/2026", "Patient Name : Mr. Ravi Sample   Age : 40 Yrs", 96)));
      fs.writeFileSync(F_("asha.pdf"), pdf(body("11/10/2026", "Name: Asha Sample Age: 34 Yrs Sex: F", 99)));
      fs.writeFileSync(F_("ravi2.pdf"), pdf(body("12/10/2026", "Patient Name : RAVI KUMAR SAMPLE", 101)));
      await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]')?.click(); state.reports = []; persist(); render(); });
      await upload(F_("ravi.pdf"));
      let v = await p.evaluate(() => ({ name: document.getElementById("rvName").value, file: (document.querySelector("#sheetIn .rvfile") || {}).textContent }));
      check("review: the patient name 'Ravi Sample' is filled in from the report and the file 'ravi.pdf' is shown in small text", v.name === "Ravi Sample" && /File:\s*ravi\.pdf/.test(v.file || ""), v);
      await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(300);
      v = await p.evaluate(() => { const r = state.reports[0]; HealthUI.showPane("tests"); const tl = document.querySelector('#hBody [data-pane="tests"] .tl .rwho'); return { name: r.name, file: r.file, sub: document.getElementById("hSub").textContent, tl: tl && tl.innerText }; });
      check("saved: the report keeps name 'Ravi Sample' and file 'ravi.pdf'; Results shows '… · Ravi Sample' and Your reports shows both", v.name === "Ravi Sample" && v.file === "ravi.pdf" && / · Ravi Sample$/.test(v.sub) && /Ravi Sample/.test(v.tl || "") && /ravi\.pdf/.test(v.tl || ""), v);
      v = await p.evaluate(() => { HealthUI.showSummary(state.reports[0].id); const t = document.querySelector("#sheetIn .shead").innerText; document.querySelector('#sheet [data-x="close"]').click(); return t; });
      check("the report Summary shows the name and the file under its date", /Ravi Sample/.test(v) && /ravi\.pdf/.test(v), v);
      await upload(F_("asha.pdf"));
      await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(300);
      v = await p.evaluate(() => ({ n: state.reports.length, box: (document.getElementById("dupBox") || {}).innerText || "", hidden: document.getElementById("dupBox").hidden }));
      check("a report for 'Asha Sample' after reports for 'Ravi Sample' asks 'This report seems to be for someone else' and saves nothing yet", v.n === 1 && !v.hidden && /someone else/.test(v.box) && /Ravi Sample/.test(v.box) && /Asha Sample/.test(v.box), v);
      await p.click('#sheet [data-x="namesave"]'); await p.waitForTimeout(300);
      v = await p.evaluate(() => state.reports.map(r => r.name));
      check("'Save as mine' saves it with the name as read", JSON.stringify(v) === '["Ravi Sample","Asha Sample"]', v);
      await p.evaluate(() => { state.reports = state.reports.slice(0, 1); persist(); render(); });
      await upload(F_("ravi2.pdf"));
      await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(300);
      v = await p.evaluate(() => ({ n: state.reports.length, names: state.reports.map(r => r.name) }));
      check("'RAVI KUMAR SAMPLE' counts as the same person as 'Ravi Sample': saved without asking", v.n === 2 && v.names[1] === "RAVI KUMAR SAMPLE", v);
      v = await p.evaluate(() => { const [a, b] = state.reports; ResetCompare.open(a.id, b.id); const w = document.querySelector("#sheetIn .cmpwho"); const t = w && w.innerText; document.querySelector('#sheet [data-x="close"]').click(); return t; });
      check("Compare shows each report's date, lab, name and file", /Ravi Sample/.test(v || "") && /RAVI KUMAR SAMPLE/.test(v || "") && /ravi2\.pdf/.test(v || ""), v);
      await p.evaluate(() => { state.reports = state.reports.slice(0, 1); persist(); render(); });
      await upload(F_("asha.pdf"));
      await p.evaluate(() => { const i = document.getElementById("rvName"); i.value = ""; });
      await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(300);
      v = await p.evaluate(() => ({ n: state.reports.length, last: state.reports[1] && { name: state.reports[1].name ?? null, file: state.reports[1].file } }));
      check("a name cleared on the review is not saved and doesn't ask (the file name is still kept)", v.n === 2 && v.last && v.last.name === null && v.last.file === "asha.pdf", v);
      v = await p.evaluate(() => { HealthUI.loadSample ? 0 : 0; state.reports = [{ id: "old", date: "2026-01-05", added: "2026-01-05", lab: "Old Lab", tests: [{ key: "hb", name: "hb", value: 14, unit: "g/dL", low: 13, high: 17 }] }]; persist(); render(); HealthUI.showPane("tests");
        return { who: document.querySelectorAll('#hBody [data-pane="tests"] .rwho').length, sub: document.getElementById("hSub").textContent }; });
      check("a report saved before 3.51 (no name or file) shows date and lab only, with no empty name line", v.who === 0 && /Old Lab$/.test(v.sub), v);
      await p.evaluate(() => { state.reports = []; persist(); render(); });
    }

    if (dev === "Pixel 7") {
      // 3.38: a page with only one result is still read; a child's report gets a note
      fs.writeFileSync(F_("two.pdf"), pdfPages([["SAMPLE DIAGNOSTICS LABORATORY", "Sample Collected On: 12/11/2026", "Age / Sex : 7 Years / Male", "Haemoglobin 12.2 g/dL 11.5 - 15.5", "HbA1c 5.2 % 4.0 - 5.6"],
        ["THYROID PROFILE", "TSH 3.10 uIU/mL 0.7 - 6.0"]]));
      const toReview = async () => { if (await p.$('#sheet [data-x="check"]')) { await p.click('#sheet [data-x="check"]'); await p.waitForSelector("#rvList"); await p.waitForTimeout(150); } };
      await upload(F_("two.pdf")); await toReview();
      r = await reviewed();
      const child = await p.evaluate(() => (document.getElementById("rvChild") || {}).innerText || "");
      check("a PDF whose second page has only one result (TSH): that page is read too", r.n === 3 && Object.keys(r.vals).some(k => /TSH/.test(k)), r);
      check("a report for a 7-year-old: the review says the app is made for adults and to ask the child's doctor", /under 18/.test(child) && /child's doctor/.test(child), child);
      if (shots) await p.screenshot({ path: path.join(shots, `read-child-${dev.replace(/ /g, "")}-${scheme}.png`) });
      await upload(F_("report.pdf"));
      check("an adult's report shows no child note", await p.evaluate(() => !document.getElementById("rvChild")), "");
      // 3.38: a scanned PDF of 6 pages with the results on the last page (before, only the first 4 pages were read)
      const scan = await p.evaluate(() => {
        const page = lines => { const c = document.createElement("canvas"); c.width = 1240; c.height = 1754; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
          g.fillStyle = "#000"; g.font = "40px Arial"; lines.forEach((l, i) => g.fillText(l, 90, 160 + i * 70)); return c.toDataURL("image/jpeg", 0.9).split(",")[1]; };
        const out = [];
        for (let i = 1; i <= 5; i++) out.push(page(["DISCHARGE SUMMARY", "Page " + i + " of 6", "The patient was advised rest and fluids."]));
        out.push(page(["BIOCHEMISTRY", "Test Result Unit Range", "SGOT 33.0 U/L 0 - 40", "SGPT 47.5 U/L 0 - 41", "Creatinine 0.92 mg/dl 0.7 - 1.2"]));
        return out;
      });
      fs.writeFileSync(F_("scan6.pdf"), pdfPages(scan.map(b64 => ({ jpg: Buffer.from(b64, "base64"), w: 1240, h: 1754 }))));
      await upload(F_("scan6.pdf"), '#sheet [data-x="check"], #rvList');
      await p.waitForFunction(() => document.getElementById("rvList") || document.querySelector('#sheet [data-x="check"]'), null, { timeout: 180000 });
      await toReview();
      r = await reviewed();
      check("a scanned PDF of 6 pages with the results on page 6: those results are read", ["SGOT", "SGPT", "Creatinine"].every(k => Object.keys(r.vals).some(n => n.includes(k))), r);
      const pics = await p.evaluate(() => document.querySelectorAll(".rvpics img").length);
      check("'See your photo' shows every scanned page (6)", pics === 6, pics);
      // 3.45: up to 12 photos or screenshots, read one at a time; a 13th is left out and the sheet says so;
      // a better read sends only the photos with results (at most 4)
      const photos = await p.evaluate(() => {
        const page = lines => { const c = document.createElement("canvas"); c.width = 1240; c.height = 1754; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
          g.fillStyle = "#000"; g.font = "40px Arial"; lines.forEach((l, i) => g.fillText(l, 90, 160 + i * 70)); return c.toDataURL("image/jpeg", 0.9).split(",")[1]; };
        const out = [];
        for (let i = 1; i <= 13; i++) out.push(page(i === 9 ? ["BIOCHEMISTRY", "Test Result Unit Range", "SGOT 33.0 U/L 0 - 40", "SGPT 47.5 U/L 0 - 41", "Creatinine 0.92 mg/dl 0.7 - 1.2"]
          : i === 13 ? ["THYROID PROFILE", "TSH 3.10 uIU/mL 0.7 - 6.0"] : ["DISCHARGE SUMMARY", "Page " + i + " of 13", "The patient was advised rest and fluids."]));
        return out;
      });
      const pf = photos.map((b64, i) => { const f = F_(`photo${String(i + 1).padStart(2, "0")}.jpg`); fs.writeFileSync(f, Buffer.from(b64, "base64")); return f; });
      await upload(pf, "#sheet .steps");
      const note13 = await sheet();
      await p.waitForFunction(() => document.getElementById("rvList") || document.querySelector('#sheet [data-x="check"]'), null, { timeout: 240000 });
      const s13 = await sheet();
      await toReview();
      r = await reviewed();
      const pics13 = await p.evaluate(() => document.querySelectorAll(".rvpics img").length);
      check("13 photos picked: the sheet says only the first 12 are read", /Only the first 12 photos are read/.test(note13) && /12 files/.test(note13), note13.slice(0, 200));
      check("12 photos with the results on photo 9: those results are read, the 13th photo (TSH) is not", ["SGOT", "SGPT", "Creatinine"].every(k => Object.keys(r.vals).some(n => n.includes(k))) && !Object.keys(r.vals).some(n => /TSH/.test(n)), r);
      check("'See your photo' shows the 12 photos that were read", pics13 === 12, pics13);
      let sent = null;
      await p.route("**/readReport", route => { sent = JSON.parse(route.request().postData() || "{}"); route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ date: "2026-11-12", lab: "Sample Lab", tests: [{ name: "SGPT", value: 47.5, unit: "U/L", low: 0, high: 41 }] }) }); });
      await p.evaluate(() => { window.__auth = window.ResetAuth; window.ResetAuth = { signedIn: () => true, token: async () => "test-token" }; localStorage.setItem("reset84aiok", "1"); });
      await upload(pf.slice(0, 12), '#sheet [data-x="better"], #rvList');
      if (await p.$('#sheet [data-x="better"]')) { await p.click('#sheet [data-x="better"]'); await p.waitForSelector("#rvList", { timeout: 15000 }); }
      check("a better read of 12 photos sends only the photo with results (1 picture, never more than 4)", !!sent && Array.isArray(sent.images) && sent.images.length === 1, sent && sent.images ? sent.images.length : /better/.test(s13) ? "not sent" : "no better button");
      await p.unroute("**/readReport");
      await p.evaluate(() => { window.ResetAuth = window.__auth; localStorage.removeItem("reset84aiok"); });
    }

    // a rough photo: the phone isn't sure
    await upload(F_("rough.jpg"));
    let s = await sheet();
    await p.click('#sheet [data-x="check"]'); await p.waitForTimeout(150);
    const blank = await p.evaluate(() => [...document.querySelectorAll("#rvList .rv")].filter(r => !r.querySelector("input[data-i]").value).map(r => r.querySelector(".pill2").textContent));
    check("a value the phone couldn't read shows no High or Low label until you type it" + tag, blank.every(x => x === ""), blank);
    await upload(F_("rough.jpg"));
    s = await sheet();
    check("a rough photo: the phone says some results need a closer look and offers a better read" + tag, /need a closer look/.test(s) && /Get a better read/.test(s) && /Check what was read/.test(s), s.slice(0, 200));
    if (shots) await p.screenshot({ path: path.join(shots, `read-unsure-${dev.replace(/ /g, "")}-${scheme}.png`) });
    // a picture with no results
    await upload(F_("selfie.jpg"));
    s = await sheet();
    check("a picture with no results: 'No results found', try another photo or a better read" + tag, /No results found/.test(s) && /Try another photo/.test(s), s.slice(0, 200));
    if (shots) await p.screenshot({ path: path.join(shots, `read-none-${dev.replace(/ /g, "")}-${scheme}.png`) });

    // ---- Get a better read, with a stand-in for the Cloud Function ----
    let calls = 0, reply = { status: 200, body: { date: "2026-11-12", lab: "Sample Diagnostics", tests: [{ name: "Haemoglobin", value: 13.5, unit: "g/dL", low: 13, high: 17 }, { name: "HbA1c", value: 6.2, unit: "%", low: 4, high: 5.6 }, { name: "PLCR", value: 10.2, unit: "fL" }, { name: "Vitamin D (25-OH)", value: 11.2, unit: "ng/mL", low: 30, high: 100 }, { name: "TSH", value: "2.3x" }] } };
    await p.route("**/readReport", route => { calls++; route.fulfill({ status: reply.status, contentType: "application/json", body: JSON.stringify(reply.body) }); });
    await upload(F_("rough.jpg"));
    await p.click('#sheet [data-x="better"]'); await p.waitForTimeout(150);
    s = await sheet();
    check("better read when not signed in: asks you to sign in, nothing is sent" + tag, /Sign in first/.test(s) && calls === 0, s.slice(0, 120));
    await p.click('#sheet [data-x="check"]'); await p.waitForTimeout(150);
    check("'Check what the phone read' opens the review with what the phone found" + tag, (await reviewed()).n >= 1, "");
    await p.evaluate(() => { window.ResetAuth = { signedIn: () => true, token: async () => "test-token" }; });
    await upload(F_("rough.jpg"));
    await p.click('#sheet [data-x="better"]'); await p.waitForTimeout(150);
    s = await sheet();
    check("the first time, a notice says what is sent to Claude (Anthropic) and what is kept" + tag, /Before a better read/.test(s) && /Anthropic/.test(s) && /30 days/.test(s) && calls === 0, s.slice(0, 160));
    if (shots) await p.screenshot({ path: path.join(shots, `read-consent-${dev.replace(/ /g, "")}-${scheme}.png`) });
    await p.click('#sheet [data-x="close"]'); await p.waitForTimeout(100);
    check("'Not now' sends nothing" + tag, calls === 0 && await p.evaluate(() => localStorage.getItem("reset84aiok") === null), calls);
    await upload(F_("rough.jpg"));
    await p.click('#sheet [data-x="better"]'); await p.waitForTimeout(100);
    await p.click('#sheet [data-x="betterok"]'); await p.waitForSelector("#rvList", { timeout: 15000 }); await p.waitForTimeout(150);
    r = await reviewed();
    const sent = calls;
    check("after you agree, the better read's results open in the same review screen" + tag, sent === 1 && r.n === 4 && r.date === "2026-11-12", { sent, r });
    check("better read: tests the app doesn't track (PLCR) are left out of the list, a value that isn't a number must be typed" + tag, !Object.keys(r.vals).some(k => /PLCR/.test(k)) && (Object.entries(r.vals).find(([k]) => /^TSH/.test(k)) || [])[1] === "", r.vals);
    await upload(F_("rough.jpg")); await p.click('#sheet [data-x="better"]'); await p.waitForTimeout(400);
    check("the notice is shown only once" + tag, !/Before a better read/.test(await sheet()) && calls === 2, calls);
    await p.waitForSelector("#rvList", { timeout: 15000 });
    for (const [st, body, label, re] of [[404, {}, "before the Cloud Function is set up: 'Not set up yet'", /Not set up yet/], [429, { error: "limit", limit: 10 }, "over the daily limit: 'Today's limit reached'", /limit reached/],
      [500, { error: "no-read" }, "if it fails: says so, and what the phone read can still be checked", /Couldn't get a better read/], [200, { tests: [] }, "if it finds nothing: 'No results found'", /No results found/]]) {
      reply = { status: st, body };
      await upload(F_("rough.jpg")); await p.click('#sheet [data-x="better"]'); await p.waitForSelector('#sheet [data-x="close"]', { timeout: 15000 }); await p.waitForTimeout(200);
      s = await sheet();
      check("better read " + label + tag, re.test(s) && /Check what the phone read/.test(s), s.slice(0, 160));
    }
    if (shots) await p.screenshot({ path: path.join(shots, `read-notset-${dev.replace(/ /g, "")}-${scheme}.png`) });
    await p.unroute("**/readReport");
    check("no page errors" + tag, !errs.length, errs);
    await ctx.close();
  }

  // works offline the second time (the reader is kept by the service worker)
  {
    const ctx = await b.newContext({ ...devices["Pixel 7"] });
    await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const p = await ctx.newPage();
    await p.goto(URL); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500);
    const go = async () => { await p.evaluate(() => { document.getElementById("hFile").value = ""; show("health"); }); await p.setInputFiles("#hFile", path.join(dir, "clear.png")); await p.waitForFunction(() => !document.getElementById("st-read"), null, { timeout: 90000 }); await p.waitForTimeout(500); return p.evaluate(() => document.querySelectorAll("#rvList .rv").length); };
    await go(); await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());
    const cached = await p.evaluate(async () => { const k = await caches.keys(); const c = k.find(x => x.startsWith("reset-ocr-")); return c ? (await (await caches.open(c)).keys()).length : 0; });
    await p.evaluate(() => ResetOCR.stop()); await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(500);
    const n = await go();
    check("the reader is kept in its own cache and works offline the second time", cached >= 3 && n === 12, { cached, n });
    await ctx.close();
  }
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(fail ? `\n${fail} FAILED` : "\nAll read checks passed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
