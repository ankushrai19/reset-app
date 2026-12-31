// Serve the repo (python3 -m http.server 8790) then: node tests/i18n-check.js
// Hindi coverage: switches to Hindi, visits every screen in many states (Today, Results and its panels,
// report summaries, upload and review, Ask answers, Trends with tooltips, Plan, Progress, Settings)
// and lists any English left. Then switches back and checks no Hindi remains. Made-up sample data only.
const { chromium, devices } = require("playwright");
const path = require("path"), fs = require("fs"), os = require("os");
const URL = process.env.URL || "http://localhost:8790/";
// Words that stay as they are in Hindi too: test codes, units, brands, the sample lab's name, week labels
const KEEP = /^(HbA1c|ApoB|APTT|FSH|LH|INR|PT|CK|LDH|Lp|E2|DIC|CK-MB|PCOS|PT\/INR|FT4|FT3|T4|TIBC|UIBC|TPO|CO2|PP|RBC|WBC|PCV|MCV|MCH|MCHC|RDW|MPV|ALP|BUN|fL|SR|ER|MRP|metformin|HDL|LDL|ALT|AST|GGT|TSH|SGPT|SGOT|B12|eGFR|hs-CRP|CRP|ESR|PTH|HOMA|BMI|IR|hs|LFT|KFT|CBC|PSA|T3|T4|OH|PDF|JPG|PNG|AI|Google|Samsung|Calendar|Galaxy|Watch|Android|Chrome|Firebase|Thyrocare|kcal|km|cm|kg|ng|pg|mg|µg|mL|dL|µIU|min|U|L|mmol|µmol|umol|nmol|pmol|mol|mIU|English|Week|Reset|ICMR|NIN|WHO|MedlinePlus|MSD|Manual|am|pm|AM|PM|Sample|Lab|BodyParts3D|DBCLS|CC|BY|SA|BY-SA|IU|OD|BD|TDS|HS|SOS|W\d+|report|Claude|Anthropic|SAMPLE|DIAGNOSTICS|LABORATORY)$/;
// Not checked: source titles on links (citations stay in their original language), the file name, user-typed lab names
const SKIP = "script,style,textarea,[hidden],[translate='no'],a[href^='http'],.steps + p.note,#sheetIn > p.note:first-of-type";
// one English phrase must have one Hindi meaning (a later entry would silently replace an earlier one)
{ const src = fs.readFileSync(path.join(__dirname, "..", "i18n-hi.js"), "utf8"), seen = {};
  for (const m of src.matchAll(/"((?:[^"\\]|\\.)*)":\s*"((?:[^"\\]|\\.)*)"/g)) (seen[m[1]] = seen[m[1]] || new Set()).add(m[2]);
  const clash = Object.entries(seen).filter(([, s]) => s.size > 1);
  require("./log")(!clash.length, "every English phrase has one Hindi meaning", clash.slice(0, 5).map(c => c[0]).join("; "));
  console.log(clash.length ? "FAIL same English, different Hindi: " + clash.map(([e, s]) => e + " → " + [...s].join(" | ")).join("; ") : "PASS every English phrase has one Hindi meaning");
  if (clash.length) process.exitCode = 1; }
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ ...devices["Pixel 7"] }), _i = await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}")), p = await ctx.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  const left = new Map();
  const grab = async where => {
    await p.waitForTimeout(40);
    const xs = await p.evaluate(SKIP => {
      const out = [], skip = el => !el || el.closest(SKIP);
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {
        if (n.nodeType === 3) { const s = n.nodeValue.trim(); if (/[A-Za-z]{2}/.test(s) && !skip(n.parentElement)) out.push(s); }
        else if (!skip(n)) for (const a of ["placeholder", "aria-label"]) { const v = n.getAttribute(a); if (v && /[A-Za-z]{2}/.test(v)) out.push("[" + a + "] " + v); }
      }
      return out;
    }, SKIP);
    for (const x of xs) {
      const words = x.replace(/^\[[a-z-]+\] /, "").split(/[\s,.:;·()+\/–—\-↑↓"“”'।]+/).filter(w => /[A-Za-z]{2}/.test(w) && !KEEP.test(w));
      if (words.length && !left.has(x)) left.set(x, where);
    }
  };
  await p.evaluate(() => I18N.setLang("hi"));
  const views = async tag => { for (const v of ["today", "health", "progress", "trends", "plan", "settings"]) { await p.evaluate(v => show(v), v); await grab(tag + ":" + v); } };
  const ask = async qs => { for (const q of qs) { await p.evaluate(q => ResetSearch.open(q), q); await grab("ask: " + q); } await p.evaluate(() => ResetSearch.close()); };
  await views("empty");
  await p.evaluate(() => showConsent(true)); await grab("first-time notice"); await p.evaluate(() => { document.getElementById("consent").hidden = true; });
  await p.evaluate(() => { document.getElementById("addSheet").hidden = false; }); await grab("add"); await p.evaluate(() => { document.getElementById("addSheet").hidden = true; });
  await ask(["vitamin d", "thyroid", "what does my report say", "kidney"]);
  // upload a (made-up) report picture: read on the phone (3.26), then reviewed
  const pics = await p.evaluate(require("./fixtures/draw-report.js")), dir = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-read-"));
  for (const k of ["clear", "rough", "selfie"]) fs.writeFileSync(path.join(dir, k + ".img"), Buffer.from(pics[k].split(",")[1], "base64"));
  const up = async (k, wait) => { await p.evaluate(() => { const s = document.getElementById("sheet"); if (!s.hidden) s.querySelector('[data-x="close"]').click(); document.getElementById("hFile").value = ""; show("health"); });
    await p.setInputFiles("#hFile", { name: k + (k === "clear" ? ".png" : ".jpg"), mimeType: k === "clear" ? "image/png" : "image/jpeg", buffer: fs.readFileSync(path.join(dir, k + ".img")) });
    if (wait) await p.waitForSelector(wait, { timeout: 90000 }); await p.waitForTimeout(250); };
  await up("clear"); await p.waitForTimeout(150); await grab("upload: reading");
  await p.waitForSelector("#rvList", { timeout: 90000 }); await p.waitForTimeout(200); await grab("upload: review");
  await p.evaluate(() => { document.querySelectorAll("#rvList input[data-i]").forEach(i => { if (!i.value) { i.value = "30"; i.dispatchEvent(new Event("input", { bubbles: true })); } }); });
  await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(200); await grab("after save: banner");
  await up("clear", "#rvList"); await p.evaluate(() => { document.querySelectorAll("#rvList input[data-i]").forEach(i => { if (!i.value) { i.value = "30"; i.dispatchEvent(new Event("input", { bubbles: true })); } }); });
  await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(150); await grab("upload: duplicate");
  await up("rough", '#sheet [data-x="better"]'); await grab("upload: needs a closer look");
  await p.click('#sheet [data-x="better"]'); await p.waitForTimeout(150); await grab("better read: sign in first");
  await up("selfie", '#sheet [data-x="again"]'); await grab("upload: no results found");
  await p.evaluate(() => { window.ResetAuth = { signedIn: () => true, token: async () => "t" }; localStorage.removeItem("reset84aiok"); });
  await p.route("**/readReport", r => r.fulfill({ status: 404, body: "{}" }));
  await p.click('#sheet [data-x="better"]'); await p.waitForTimeout(150); await grab("better read: notice");
  await p.click('#sheet [data-x="betterok"]'); await p.waitForFunction(() => !document.getElementById("st-send"), null, { timeout: 15000 }); await p.waitForTimeout(150); await grab("better read: not set up yet");
  await p.unroute("**/readReport"); await p.evaluate(() => { delete window.ResetAuth; localStorage.removeItem("reset84aiok"); });
  fs.rmSync(dir, { recursive: true, force: true });
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); });
  // 3.12: results in other units on the review screen (with and without the lab's range, and an unknown unit)
  await p.evaluate(() => HealthUI.review({ date: TODAY, lab: "Sample Lab", tests: [
    { key: "glucose", name: "Glucose", value: 7.5, unit: "mmol/L", low: 3.9, high: 5.5 }, { key: "hb", name: "Hb", value: 125, unit: "g/L", low: null, high: null },
    { key: "vitd", name: "Vitamin D", value: 50, unit: "mg/L", low: null, high: null }] }));
  await p.waitForTimeout(150); await grab("upload: review in other units");
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); });
  // sample reports, mid-plan, ticks on earlier days so Trends has data
  await p.evaluate(() => { state.reports = []; state.start = add(TODAY, -20); for (let i = 0; i < 20; i++) state.days[add(TODAY, -20 + i)] = i % 3 ? ["water", "walk", "meds", "sun"] : ["water"]; state.water[add(TODAY, -2)] = 6; state.steps[add(TODAY, -1)] = 6400; persist(); render(); show("health"); });
  await p.click("#hSample"); await p.waitForTimeout(150);
  await views("samples");
  // 3.14: one "Questions for your doctor" list on Results → Overview and in each report's Summary
  await p.evaluate(() => { show("health"); HealthUI.showPane("ov"); document.querySelectorAll(".qcard").forEach(d => { d.open = true; }); }); await grab("results: questions for your doctor");
  for (const i of [0, 1]) { await p.evaluate(i => HealthUI.showSummary(state.reports[i].id), i); await grab("summary " + i + ": questions"); await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click()); }
  // 3.16: Compare reports with every kind of row, its notes and messages, and the trend lines
  await p.evaluate(() => { ResetCompare.open(); }); await grab("compare: sample reports");
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click();
    const T = (key, value, unit, low = null, high = null) => ({ key, name: key, value, unit, low, high }), keep = state.reports;
    state.reports = [{ id: "c1", date: add(TODAY, -50), added: add(TODAY, -50), lab: "Sample Lab", tests: [T("vitd", 12, "ng/mL", 30, 100), T("tsh", 3, "µIU/mL", 0.5, 4.5), T("glucose", 118, "mg/dL", 70, 100), T("hba1c", 6.1, "%", 4, 5.6), T("chol", 180, "mg/dL", 0, 200), T("b12", 300, "xyz", 200, 900), T("iron", 50, "µg/dL", 60, 170)] },
      { id: "c2", date: add(TODAY, -5), added: add(TODAY, -5), lab: "Sample Lab", tests: [T("vitd", 34, "ng/mL", 30, 100), T("tsh", 5, "µIU/mL", 0.4, 4.0), T("glucose", 112, "mg/dL", 70, 100), T("hba1c", 5.8, "%", 4, 5.6), T("chol", 190, "mg/dL", 0, 200), T("b12", 350, "pg/mL", 200, 900), T("ldl", 140, "mg/dL", 0, 100)] }, ...keep];
    state.plan.doctor = { meds: [{ id: "m1", name: "Medicine A", str: "500 mg", pat: "100", food: "after", from: add(TODAY, -20), days: 0, added: add(TODAY, -20) }] }; persist(); render();
    ResetCompare.open("c1", "c2"); });
  await grab("compare: every kind of row, medicine, good days");
  await p.evaluate(() => ResetCompare.open("c1", "c1")); await grab("compare: same report twice");
  await p.evaluate(() => ResetCompare.open(state.reports.find(r => r.sample).id, "c2")); await grab("compare: sample with own report");
  await p.evaluate(() => ResetCompare.open(["c1", "c2", "c1", "c2", "c1"])); await grab("compare: too many");
  // 3.19 tick boxes: hints, and a comparison of 3 reports
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); show("health"); HealthUI.showPane("tests");
    document.querySelectorAll("#hBody [data-pick]:checked").forEach(c => c.click()); }); await grab("tick boxes: none ticked");
  await p.evaluate(() => { const boxes = [...document.querySelectorAll("#hBody [data-pick]")]; boxes.forEach(c => c.click()); }); await grab("tick boxes: sample with own");
  await p.evaluate(() => { const own = state.reports.filter(r => !r.sample).map(r => r.id); state.reports.push({ id: "c0", date: add(TODAY, -200), added: add(TODAY, -200), lab: "Sample Lab", tests: [{ key: "vitd", name: "Vitamin D", value: 22, unit: "ng/mL", low: 30, high: 100 }] });
    persist(); render(); ResetCompare.open(["c0", ...own]); }); await grab("compare: 3 reports");
  await p.evaluate(() => { state.reports = state.reports.filter(r => r.id !== "c0"); persist(); render(); });
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); state.profile.sex = "f"; state.profile.preg = "yes"; persist(); render(); ResetCompare.open("c1", "c2"); }); await grab("compare: pregnant, numbers only");
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); delete state.profile.preg; persist(); render(); show("health"); HealthUI.showPane("tests"); }); await grab("results: tests with Compare reports");
  for (const k of ["vitd", "tsh", "glucose"]) { await p.evaluate(k => HealthUI.openPanel(k), k); await grab("panel trend: " + k); await p.evaluate(() => document.querySelector("[data-x=pclose]").click()); }
  await p.evaluate(() => HealthUI.showSummary("c2")); await grab("summary: trend lines"); await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());
  await ask(["vitamin d", "tsh"]);
  await p.evaluate(() => { state.reports = state.reports.filter(r => r.sample); delete state.plan.doctor; persist(); render(); });
  // 3.17: a habit that starts easy mid-programme (Today, Plan), and the comparison's plan changes, next test and "in a row" notes
  await p.evaluate(() => { const T = (key, value, low, high) => ({ key, name: key, value, unit: "", low, high }), keep = state.reports, st = state.start;
    window.__keep = [keep, st]; state.start = add(TODAY, -14);
    state.reports = [{ id: "e1", date: add(TODAY, -90), added: add(TODAY, -90), lab: "Sample Lab", tests: [T("vitd", 12, 30, 100), T("hba1c", 5.2, 4, 5.6), T("chol", 150, 0, 200)] },
      { id: "e2", date: add(TODAY, -14), added: add(TODAY, -14), lab: "Sample Lab", tests: [T("vitd", 18, 30, 100), T("hba1c", 5.3, 4, 5.6), T("chol", 150, 0, 200)] },
      { id: "e3", date: TODAY, added: TODAY, lab: "Sample Lab", tests: [T("vitd", 20, 30, 100), T("hba1c", 6.8, 4, 5.6), T("chol", 210, 0, 200)] }];
    persist(); render(); show("today"); });
  await grab("today: new habit starts easy");
  await p.evaluate(() => show("plan")); await grab("plan: start easy notes");
  await p.evaluate(() => { show("health"); ResetCompare.open("e2", "e3"); }); await grab("compare: plan changes, next test, in a row, doctor sets");
  await p.evaluate(() => ResetCompare.open("e1", "e2")); await grab("compare: older pair");
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); [state.reports, state.start] = window.__keep; persist(); render(); });
  // 3.13 weight goal: each goal kind with its notes, the Settings form and its messages, and weight loss you didn't plan
  for (const [goal, body, pf] of [
    [{ kind: "lose", target: 68, startW: 80 }, [80, 79.4, 78.8, 78.2, 77.6, 77], {}], [{ kind: "lose", target: 68, startW: 80 }, [80, 78.5, 77, 75.5, 74, 72.5], { diab: "yes" }],
    [{ kind: "lose", target: 78, startW: 80 }, [80, 80, 80.1, 79.9, 80, 80], {}], [{ kind: "lose", target: 78, startW: 80 }, [80, 79, 78, 77.5, 77.2, 77], {}],
    [{ kind: "gain", target: 56, startW: 52 }, [52, 52.6, 53, 53.4, 54, 54], {}], [{ kind: "keep", target: 60, startW: 60 }, [60, 60, 61, 61, 60.5, 61], {}],
    [{ kind: "keep", target: 60, startW: 60 }, [60, 61, 62, 63, 63, 64], {}], [{ kind: "keep", target: 52, startW: 52 }, [52, 51, 50, 49.5, 49, 48], {}]]) {
    await p.evaluate(([goal, body, pf]) => { state.profile = { height: 170, ...pf, goal: { ...goal, from: add(TODAY, -35) } }; state.body = Object.fromEntries(body.map((w, i) => [add(TODAY, -35 + 7 * i), { w }])); render(); show("trends"); }, [goal, body, pf]);
    await grab("weight goal: " + goal.kind + " " + body.join("/"));
  }
  await p.evaluate(() => { state.profile = { height: 170, goal: { kind: "lose", target: 68, startW: 80, from: TODAY } }; state.body = {}; render(); show("trends"); }); await grab("weight goal: just set");
  await p.evaluate(() => { state.profile = { height: 170, weight: 80 }; render(); show("settings"); document.getElementById("goalKind").value = "lose"; document.getElementById("goalKind").dispatchEvent(new Event("change")); });
  for (const v of ["50", "85", "", "68"]) { await p.fill("#goalW", v); await p.click("#goalSave"); await p.waitForTimeout(60); await grab("goal form: " + (v || "empty")); }
  await p.evaluate(() => { state.profile = { height: 165, weight: 55 }; render(); show("settings"); document.getElementById("goalKind").value = "gain"; document.getElementById("goalKind").dispatchEvent(new Event("change")); });
  for (const v of ["70", "50"]) { await p.fill("#goalW", v); await p.click("#goalSave"); await p.waitForTimeout(60); await grab("goal form gain: " + v); }
  await p.evaluate(() => { state.profile = { weight: 80 }; render(); document.getElementById("goalKind").value = "lose"; document.getElementById("goalW").value = "70"; document.getElementById("goalSave").click(); }); await grab("goal form: no height");
  await p.evaluate(() => { state.profile = {}; state.body = {}; render(); document.getElementById("goalKind").value = "keep"; document.getElementById("goalSave").click(); }); await grab("goal form: no weight");
  await p.evaluate(() => { state.profile = { sex: "f", preg: "yes" }; render(); show("settings"); }); await grab("goal form: pregnant");
  await p.evaluate(() => { state.profile = { height: 170 }; state.body = { [add(TODAY, -100)]: { w: 75 }, [TODAY]: { w: 70 } }; render(); show("today"); }); await grab("weight loss you didn't plan");
  await p.evaluate(() => { state.profile = {}; state.body = {}; render(); });
  // body map: each system on the card, every tour stop, the doctor questions
  await p.evaluate(() => show("health"));
  for (const id of ["thyroid", "kidney", "whole"]) { await p.evaluate(id => document.querySelector(`#bmCard [data-bm="${id}"]`).click(), id); await grab("body map: " + id); }
  await p.evaluate(() => { const e = document.querySelector('#bmCard [data-bm="here"]'); if (e) e.click(); }); await grab("tour from Explain"); await p.evaluate(() => BodyMap.close());
  await p.evaluate(() => { state.reports = state.reports.map(r => ({ ...r, tests: r.tests.filter(t => !["tsh"].includes(t.key)) })); render(); show("health"); document.querySelector('#bmCard [data-bm="thyroid"]').click(); });
  await grab("body map: not tested");
  await p.evaluate(() => document.querySelector('#bmCard [data-bm="tour"]').click());
  for (let i = 0; i < 12 && await p.$('#bmTour [data-bt="next"]'); i++) { await grab("tour stop " + (i + 1)); await p.click('#bmTour [data-bt="next"]'); }
  await grab("tour: questions"); await p.evaluate(() => BodyMap.close());
  await p.evaluate(() => { document.getElementById("hSample").click(); document.getElementById("hSample").click(); });
  for (const pane of ["ov", "all", "tests"]) { await p.evaluate(x => { show("health"); HealthUI.showPane(x); }, pane); await p.evaluate(() => document.querySelectorAll("#hBody details").forEach(d => d.open = true)); await grab("results:" + pane); }
  await p.evaluate(() => { const b = document.querySelector('#hBody [data-x="prio"]'); if (b) b.click(); }); await grab("results: all priorities");
  // the detail panel for every result in the samples
  const keys = await p.evaluate(() => Object.keys(ResetRules.latest(state.reports)));
  for (const k of keys) { await p.evaluate(k => HealthUI.openPanel(k), k); await grab("panel: " + k); }
  await p.evaluate(() => document.querySelector('.panelwrap [data-x="pclose"]').click());
  // report summaries
  for (const i of [0, 1]) { await p.evaluate(i => { show("health"); HealthUI.showPane("tests"); document.querySelectorAll("#hBody [data-sum]")[i].click(); }, i); await grab("summary " + i); await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click()); }
  // Doctor visit: every kind of medicine and advice, both kinds of test, a visit in 2 days, the three forms
  await p.evaluate(() => {
    const d = add(TODAY, -3), m = (id, pat, food, x) => ({ id, name: "Sample", str: "", pat, food, wd: 0, from: d, days: null, added: d, ...x });
    state.plan.doctor = { meds: ["100", "001", "010", "101", "110", "011", "111", "hs", "week", "sos"].map((pt, i) => m("m" + i, pt, ["after", "before", "any"][i % 3], i === 1 ? { days: 10, str: "500 mg" } : i === 2 ? { from: add(TODAY, 2) } : {})).concat([m("old", "100", "after", { days: 2 })]),
      advice: ["salt", "sugar", "protein", "walk", "custom", "oil", "alcohol", "veg", "avoid", "eat", "rest"].map((k, i) => ({ id: "a" + i, kind: k, n: 40, text: "Sample", at: "18:30", added: d, ...(i % 2 ? { days: 20 } : {}), ...(k === "custom" ? { wds: [1, 3, 5] } : {}) })),
      tests: [{ id: "t1", key: "vitd", name: "", due: add(TODAY, 3), added: d }, { id: "t2", key: null, name: "Sample", due: add(TODAY, -1), added: d }, { id: "t3", key: "hb", name: "", due: add(TODAY, 20), added: d, done: TODAY }],
      visits: [{ id: "v1", date: d, doctor: "Sample", why: "Sample", note: "Sample", reports: state.reports.map(r => r.id) }, { id: "v2", date: add(TODAY, 2), doctor: "Sample", reports: [] }], asked: [] };
    state.plan.doctor.meds[0].visit = "v1"; state.plan.doctor.meds.push({ ...state.plan.doctor.meds[0], id: "old1", removed: TODAY, replacedBy: "x" }, { ...state.plan.doctor.meds[0], id: "old2", removed: TODAY }); state.plan.doctor.tests.push({ ...state.plan.doctor.tests[0], id: "old3", removed: TODAY }); state.plan.doctor.tests[0].visit = "v1"; state.plan.doctor.tests[2].visit = "v1"; state.plan.doctor.advice[0].visit = "v1";
    persist(); render(); show("today"); });
  await grab("doctor: today");
  for (const v of ["plan", "progress", "trends", "settings"]) { await p.evaluate(v => show(v), v); await grab("doctor: " + v); }
  await p.evaluate(() => { show("health"); HealthUI.showPane("tests"); }); await grab("doctor: results tests");
  await p.evaluate(() => { show("health"); HealthUI.showPane("ov"); }); await grab("doctor: results overview");
  await p.evaluate(() => { const d = document.createElement("div"); d.innerHTML = ResetDoctor.askHTML("sample-id"); document.getElementById("hBody").prepend(d); }); await grab("doctor: asked after upload");
  await p.evaluate(() => ResetDoctor.open()); await grab("doctor: screen");
  for (const k of ["meds", "advice", "tests"]) { await p.evaluate(k => document.querySelector(`[data-dr-ed^="${k}:"]`).click(), k); await grab("doctor: edit " + k); await p.evaluate(() => document.querySelector('#drSheet [data-dr="close"]').click()); }
  await p.evaluate(() => document.querySelector('[data-dr="addvisit"]').click()); await grab("doctor: visit form");
  await p.evaluate(() => { document.querySelector('#drSheet [data-dr="close"]').click(); document.querySelector("[data-dr-edit]").click(); }); await grab("doctor: edit visit");
  await p.evaluate(() => { document.querySelector('#drSheet [data-dr="close"]').click(); document.querySelector('[data-dr-ask^="visits:"]').click(); }); await grab("doctor: remove visit");
  await p.evaluate(() => { document.querySelector("[data-dr-keep]").click(); state.reports.push({ id: "fu", date: TODAY, added: TODAY, lab: "Sample", tests: [{ key: "vitd", name: "Vitamin D", value: 35, unit: "ng/mL", low: 30, high: 100 }, { key: "hb", name: "Hb", value: 14, unit: "g/dL", low: 13, high: 17 }] }); persist(); render(); ResetDoctor.render(); });
  await grab("doctor: screen with follow-up");
  await p.evaluate(() => HealthUI.showSummary("fu")); await grab("doctor: summary links"); await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());
  await p.evaluate(() => { show("health"); HealthUI.render(); HealthUI.showPane("tests"); }); await grab("doctor: results tests links");
  await p.evaluate(() => { state.reports = state.reports.filter(r => r.id !== "fu"); persist(); render(); ResetDoctor.open(); });
  await p.evaluate(() => document.querySelector('[data-dr-ask^="meds:"]').click()); await grab("doctor: remove");
  await p.evaluate(() => { document.querySelector("[data-dr-keep]").click(); document.querySelector('[data-dr="addmed"]').click(); }); await grab("doctor: medicine form");
  for (const pt of ["week", "sos"]) { await p.selectOption("#drPat", pt); await grab("doctor: medicine form " + pt); }
  await p.evaluate(() => { document.querySelector('#drSheet [data-dr="close"]').click(); document.querySelector('[data-dr="addadv"]').click(); });
  for (const k of ["walk", "custom", "avoid"]) { await p.check(`input[name=drAdv][value=${k}]`); await grab("doctor: advice form " + k); }
  await p.evaluate(() => { document.querySelector('#drSheet [data-dr="close"]').click(); document.querySelector('[data-dr="addtest"]').click(); });
  await p.selectOption("#drTest", ""); await grab("doctor: test form");
  // 3.24: the Medicines page: My medicines, and Search medicine with each kind of answer
  await p.evaluate(() => { document.querySelector('#drSheet [data-dr="close"]').click(); state.plan.doctor.meds.push({ id: "ms1", name: "Sample", str: "", salt: "Metformin 500 mg SR", mrp: 30, pack: 10, pat: "101", food: "after", from: TODAY, days: 30, added: TODAY }, { id: "ms2", name: "Sample", str: "2", salt: "Thyroxine 50 mcg", pat: "100", food: "before", from: TODAY, days: null, added: TODAY }); persist(); MedsPage.open(); });
  await p.waitForTimeout(600); await grab("medicines: my medicines");
  for (const q of ["metformin 500", "metformin 500 sr", "metformin", "atorva", "calcium 500", "amlodipine", "thyroxine", "Sample", "dolo 650", "cough syrup", "pa"]) { await p.evaluate(q => { MedsPage.open("search"); const i = document.getElementById("mdQ"); i.value = q; i.dispatchEvent(new Event("input", { bubbles: true })); }, q); await p.waitForTimeout(400); await grab("medicines: search " + q); }
  await p.evaluate(() => { document.querySelector("#addBtn").click(); }); await grab("medicines: + sheet"); await p.evaluate(() => document.querySelector('#addSheet [data-add="close"]').click());
  await p.evaluate(() => { state.plan.doctor = undefined; delete state.plan.doctor; persist(); render(); });
  // 3.25: the Weight progress page: lose, keep, gain, no goal, editing and deleting an entry
  for (const [name, goal] of [["lose", { kind: "lose", target: 68, startW: 80 }], ["keep", { kind: "keep", target: 78, startW: 80 }], ["gain", { kind: "gain", target: 82, startW: 76 }], ["no goal", null]]) {
    await p.evaluate(goal => { const B = {}; [80, 79.4, 78.8, 78.2, 77.6].forEach((w, i) => B[add(TODAY, -35 + 7 * i)] = { w, waist: 96 - i }); state.body = B;
      state.profile = { ...(state.profile || {}), height: 170 }; if (goal) state.profile.goal = { ...goal, from: add(TODAY, -35) }; else delete state.profile.goal; persist(); render(); ResetWeight.openPage(false); }, goal);
    await grab("weight progress: " + name);
  }
  await p.evaluate(() => document.querySelector(`#wtBody [data-wt-day="${add(TODAY, -7)}"]`).click()); await grab("weight progress: edit");
  await p.evaluate(() => document.querySelector("[data-wt-del]").click()); await grab("weight progress: delete?");
  await p.evaluate(() => { state.body = {}; delete state.profile.goal; persist(); render(); ResetWeight.openPage(false); }); await grab("weight progress: empty");
  await p.evaluate(() => { document.querySelector("#addBtn").click(); }); await grab("weight progress: + sheet"); await p.evaluate(() => document.querySelector('#addSheet [data-add="close"]').click());
  // Ask answers, typed in English, Hindi and Hinglish
  await ask(["what is my vitamin results", "do i have thyroid", "heamoglobin range", "do i have anemia", "what does my report say", "which tests haven't I done", "folate", "which vitamin d tablet should i take", "hello there", "cholesterol", "liver", "kidney", "bones",
    "क्या मुझे थायरॉइड की समस्या है?", "मेरे विटामिन के नतीजे?", "हीमोग्लोबिन की सीमा", "मेरी रिपोर्ट क्या कहती है?", "कौन से टेस्ट नहीं हुए?", "vitamin ki kami hai kya", "khoon ki kami", "sugar kitni hai"]);
  // Trends in every range, with tooltips
  for (const r of ["2w", "4w", "all"]) {
    await p.evaluate(r => { show("trends"); const b = document.querySelector(`#charts [data-r="${r}"]`); if (b) b.click(); }, r); await grab("trends " + r);
    const tips = await p.evaluate(() => [...document.querySelectorAll("#charts .hit")].map(h => h.dataset.tip));
    for (const t of tips) { const tr = await p.evaluate(t => I18N.t(t), t); if (/[A-Za-z]{3}/.test(tr.replace(/\b(kcal|km|W\d+|HbA1c)\b/g, "")) && !left.has(tr)) left.set(tr, "trends tooltip"); }
  }
  // safety notes, focus and optional habits, repeat week, weight and waist, reminders
  const scene = o => p.evaluate(o => { state = shape({ ...JSON.parse(JSON.stringify(state)), ...o.set, profile: o.profile || {}, plan: { focusFrom: add(TODAY, -100) }, start: o.start != null ? add(TODAY, o.start) : state.start }); view = TODAY; persist(); render(); }, o);
  await scene({ profile: { diab: "yes", age: 16 } }); await p.evaluate(() => show("today")); await grab("today: diabetes + under 18");
  await p.evaluate(() => show("plan")); await grab("plan: safety notes");
  await scene({ profile: { sex: "f", preg: "yes" } }); for (const v of ["today", "health", "plan"]) { await p.evaluate(v => show(v), v); await grab("pregnancy: " + v); }
  await scene({ profile: {}, set: { reports: [{ id: "k", date: "2026-01-01", added: "2026-01-01", lab: "T", tests: [{ key: "egfr", name: "eGFR", value: 50, unit: "", low: 90, high: null }, { key: "hba1c", name: "HbA1c", value: 7.2, unit: "%", low: null, high: 5.7 }] }] }, start: -12 });
  await p.evaluate(() => show("today")); await grab("today: kidney + sugar note");
  await scene({ profile: {}, set: { reports: [], days: {} }, start: -8 }); await p.evaluate(() => show("today")); await grab("today: repeat offer");
  await p.click('#offer [data-week="repeat"]'); await p.evaluate(() => show("progress")); await grab("progress: repeated week");
  await scene({ profile: { sex: "m" }, set: { body: { [await p.evaluate(() => add(TODAY, -14))]: { w: 84, waist: 96 }, [await p.evaluate(() => TODAY)]: { w: 82.4, waist: 94 } } } });
  await p.evaluate(() => { show("trends"); openBody(TODAY); }); await grab("weight and waist");
  await p.evaluate(() => { document.getElementById("bodySheet").hidden = true; state.body = { [TODAY]: { w: 82.4, waist: null } }; state.profile = {}; render(); show("trends"); }); await grab("trends: weight only");
  await p.evaluate(() => { show("settings"); document.getElementById("calLinks").open = true; }); await grab("settings: reminders");
  // Today in many states
  for (const off of [-20, -3, 0, 3, 12, 30, 50, 63]) { await p.evaluate(o => { show("today"); view = add(TODAY, o); renderToday(); }, off); await grab("today+" + off); }
  const habitLeft = await p.evaluate(() => { const o = []; for (let n = 1; n <= 84; n++) for (const h of habits(add(state.start, n - 1)).list) for (const s of [h.t, h.w, h.pw]) if (s && I18N.t(s) === s) o.push(s); return [...new Set(o)]; });
  habitLeft.forEach(s => left.set(s, "habit text"));
  // every health text the app can show, for all 22 tests (not only those in the samples)
  const content = await p.evaluate(() => { const R = ResetRules, o = []; for (const c of Object.values(R.CATALOG)) o.push(c.name, c.about); for (const r of Object.values(R.RETEST)) { o.push(r.text); if (r.diabetes) o.push(r.diabetes); } for (const r of Object.values(R.RULES)) for (const st of Object.values(r)) if (st.note) o.push(st.note); return o.filter(s => I18N.t(s) === s && /[a-z]{3}/.test(s)); });
  content.forEach(s => left.set(s, "health content"));
  let fail = 0;
  for (const [s, where] of left) { fail++; console.log("FAIL untranslated (" + where + "): " + s); }
  require("./log")(!left.size, "no English left on any screen", [...left].slice(0, 5).map(([s, w]) => w + ": " + s).join("; "));
  if (!left.size) console.log("PASS no English left on any screen");
  await p.evaluate(() => I18N.setLang("en")); await p.waitForTimeout(100);
  const hiLeft = await p.evaluate(() => { const o = []; for (const v of ["today", "health", "progress", "trends", "plan", "settings"]) { show(v); const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/[ऀ-ॿ]/.test(n.nodeValue) && !n.parentElement.closest("[translate='no'],script")) o.push(n.nodeValue.trim()); } return [...new Set(o)]; });
  require("./log")(!hiLeft.length, "switching back to English restores everything", hiLeft.slice(0, 5).join("; "));
  if (hiLeft.length) { fail++; console.log("FAIL Hindi left after switching back:", hiLeft.slice(0, 10)); } else console.log("PASS switching back to English restores everything");
  require("./log")(!errs.length, "no page errors", JSON.stringify(errs)); console.log("page errors:", errs.length ? errs : "none");
  await b.close(); process.exit(fail || errs.length || process.exitCode ? 1 : 0);
})();
