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
check("look-alike tests are ignored: MCHC, VLDL, the cholesterol ratio, eAG", ["MCHC 33.2 g/dL 31.5 - 34.5", "VLDL Cholesterol 32 mg/dL", "Total Cholesterol / HDL Ratio 5.6", "eAG (Estimated Average Glucose) 126 mg/dL"].every(l => !one(l)), ["MCHC 33.2", "VLDL 32", "ratio", "eAG"].map((x, i) => one(["MCHC 33.2 g/dL 31.5 - 34.5", "VLDL Cholesterol 32 mg/dL", "Total Cholesterol / HDL Ratio 5.6", "eAG (Estimated Average Glucose) 126 mg/dL"][i])));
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

// what the better read returned is checked again on the phone
const fr = P.fromRead({ date: "2026-11-12", lab: "Lab <script>", tests: [{ name: "HbA1c", value: 6.2, unit: "%", low: 4, high: 5.6 }, { name: "MCHC", value: 33 }, { name: "HbA1c", value: 9.9 }, { name: "Vitamin D", value: "abc" }, { name: "TSH", value: 2300, unit: "µIU/mL", low: 0.5, high: 5 }] }, "2026-12-25");
check("better read: only tracked tests, the first of each, numbers only", fr.count === 3 && fr.tests[0].value === 6.2 && !fr.tests.find(x => x.name === "MCHC") && fr.tests.find(x => x.key === "vitd").value == null, fr.tests);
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
    let calls = 0, reply = { status: 200, body: { date: "2026-11-12", lab: "Sample Diagnostics", tests: [{ name: "Haemoglobin", value: 13.5, unit: "g/dL", low: 13, high: 17 }, { name: "HbA1c", value: 6.2, unit: "%", low: 4, high: 5.6 }, { name: "MCHC", value: 33, unit: "g/dL" }, { name: "Vitamin D (25-OH)", value: 11.2, unit: "ng/mL", low: 30, high: 100 }, { name: "TSH", value: "2.3x" }] } };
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
    check("better read: tests the app doesn't track (MCHC) are left out, a value that isn't a number must be typed" + tag, !Object.keys(r.vals).some(k => /MCHC/.test(k)) && (Object.entries(r.vals).find(([k]) => /^TSH/.test(k)) || [])[1] === "", r.vals);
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
