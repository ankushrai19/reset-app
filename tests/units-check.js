// Serve the repo (python3 -m http.server 8790) then: node tests/units-check.js
// Results in other units (3.12): reports saved earlier, the review screen, saving, the result panel, duplicates, notes. Made-up values only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(70), ok ? "" : JSON.stringify(info)); };
const T = (key, name, value, unit, low = null, high = null) => ({ key, name, value, unit, low, high });
(async () => {
  const b = await chromium.launch(), errs = [];
  // a phone that saved a report in mmol/L before 3.12
  const old = { start: "2026-12-01", days: {}, reports: [{ id: "o1", date: "2026-11-20", added: "2026-11-20", lab: "T", tests: [T("glucose", "Glucose", 7.5, "mmol/L", 3.9, 5.5), T("hb", "Hb", 125, "g/L", 130, 170)] }] };
  const ctx = await b.newContext({ ...devices["Pixel 7"] });
  await ctx.addInitScript(o => { localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"); if (!sessionStorage.getItem("seeded")) { localStorage.setItem("reset84", JSON.stringify(o)); sessionStorage.setItem("seeded", "1"); } }, old);
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(600);
  let r = await p.evaluate(() => { const t = state.reports[0].tests; return { g: [t[0].value, t[0].unit, t[0].low, t[0].high], hb: [t[1].value, t[1].unit, t[1].low], orig: t[0].orig, safety: document.getElementById("safety").textContent }; });
  check("a report saved earlier in mmol/L is in mg/dL when the app opens, with the original kept", r.g.join() === "135,mg/dL,70,99" && r.hb.join() === "12.5,g/dL,13" && r.orig && r.orig.value === 7.5 && r.orig.unit === "mmol/L", r);
  check("glucose 7.5 mmol/L without medicines shows the 'see your doctor' note", /diabetes range/.test(r.safety), r.safety);

  const set = reps => p.evaluate(reps => { state = shape({ start: add(TODAY, -20), reports: reps, profile: {}, plan: { focusFrom: add(TODAY, -100) } }); view = TODAY; persist(); render(); }, reps);
  for (const [v, note] of [[48, true], [42, false]]) {
    await set([{ id: "h", date: "2026-11-01", added: "2026-11-01", lab: "T", tests: [T("hba1c", "HbA1c", v, "mmol/mol")] }]);
    r = await p.evaluate(() => document.getElementById("safety").textContent);
    check(`HbA1c ${v} mmol/mol ${note ? "shows" : "doesn't show"} the diabetes-range note`, /diabetes range/.test(r) === note, r);
  }
  // the same results in other units give the same habits on every day
  const si = [T("vitd", "Vit D", 30, "nmol/L"), T("hdl", "HDL", 0.9, "mmol/L"), T("tg", "TG", 2.0, "mmol/L"), T("hba1c", "A1c", 44, "mmol/mol"), T("hb", "Hb", 110, "g/L"), T("creatinine", "Creat", 150, "µmol/L")];
  const conv = [T("vitd", "Vit D", 12, "ng/mL"), T("hdl", "HDL", 35, "mg/dL"), T("tg", "TG", 177, "mg/dL"), T("hba1c", "A1c", 6.2, "%"), T("hb", "Hb", 11, "g/dL"), T("creatinine", "Creat", 1.7, "mg/dL")];
  const days = async tests => { await set([{ id: "s", date: "2026-11-01", added: "2026-11-01", lab: "T", tests }]); return p.evaluate(() => { const o = []; for (let i = -20; i < 64; i++) o.push(habits(add(TODAY, i)).list.map(h => h.id + ":" + h.t).join()); return o; }); };
  const [a, c] = [await days(si), await days(conv)];
  check("the same results in mmol/L and mg/dL give the same habits on all 84 days", a.length === 84 && a.every((x, i) => x === c[i]), a.findIndex((x, i) => x !== c[i]));

  // review screen, save, panel, duplicate, Ask
  await set([]);
  const res = { date: "2026-12-20", lab: "Sample Lab", tests: [T("glucose", "Fasting Glucose", 7.5, "mmol/L", 3.9, 5.5), T("hb", "Haemoglobin", 14.1, "g/dL", 13, 17), T("vitd", "Vitamin D", 50, "xyz")] };
  const review = () => p.evaluate(res => { show("health"); HealthUI.review(JSON.parse(JSON.stringify(res))); }, res);
  await review(); await p.waitForTimeout(150);
  r = await p.evaluate(() => [...document.querySelectorAll("#rvList .rv")].map(e => ({ t: e.innerText.replace(/\s+/g, " "), v: e.querySelector("input").value })));
  check("review shows the report's own value, unit and range, and what the app will use", r[0].v === "7.5" && /mmol\/L/.test(r[0].t) && /The app uses 135 mg\/dL/.test(r[0].t) && /high/i.test(r[0].t) && /healthy 3\.9–5\.5\b/.test(r[0].t), r[0]);
  check("review: a result already in the app's unit has no extra line", !/The app uses|Unit not recognised/.test(r[1].t), r[1]);
  check("review: an unknown unit asks you to check the value", /Unit not recognised\. Check that this value is in ng\/mL\./.test(r[2].t), r[2]);
  await p.fill("#rv-0", "5.0"); await p.waitForTimeout(80);
  r = await p.evaluate(() => document.querySelector("#rvList .rv").innerText.replace(/\s+/g, " "));
  check("review: fixing the value updates the line and the status", /The app uses 90 mg\/dL/.test(r) && /OK/.test(r), r);
  await p.fill("#rv-0", "7.5");
  await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const t = state.reports[0].tests; return t.map(x => [x.key, x.value, x.unit, x.orig ? x.orig.value + " " + x.orig.unit : ""].join(" ")); });
  check("saved in the app's units, with what the report said", r[0] === "glucose 135 mg/dL 7.5 mmol/L" && r[1] === "hb 14.1 g/dL " && r[2] === "vitd 50 xyz ", r);
  await p.evaluate(() => { HealthUI.openPanel("glucose"); }); await p.waitForTimeout(200);
  r = await p.evaluate(() => document.getElementById("panelIn").innerText);
  check("result panel: 135 mg/dL and 'On your report: 7.5 mmol/L'", /135/.test(r) && /On your report: 7\.5 mmol\/L/.test(r), r.slice(0, 160));
  await p.evaluate(() => document.querySelector("[data-x=pclose]").click());
  await review(); await p.waitForTimeout(150); await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(150);
  r = await p.evaluate(() => ({ dup: !document.getElementById("dupBox").hidden, n: state.reports.length }));
  check("uploading the same mmol/L report again is caught as a duplicate", r.dup && r.n === 1, r);
  await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());
  r = await p.evaluate(() => ResetSearch.answer("sugar", state.reports).found.map(f => f.key + " " + f.t.value).join());
  check("Ask uses the converted value (glucose 135)", r === "glucose 135", r);

  // 3.53: a unit the app doesn't know: judged only by the lab's range beside it, the same on every screen, and never drops a habit
  r = await p.evaluate(() => {
    const keep = JSON.stringify(state), T_ = (key, value, low, high, unit) => ({ key, name: key, value, low, high, unit });
    const S = R => ResetRules.status(R);
    const out = { lab: S(T_("vitd", 12, 30, 100, "weird/L")), noRange: S(T_("vitd", 75, null, null, "weird/L")), noRangeLow: S(T_("vitd", 12, null, null, "weird/L")), known: S(T_("vitd", 12, null, null, "ng/mL")) };
    state = shape({ start: add(TODAY, -10), profile: { sex: "m" }, plan: {}, reports: [{ id: "u1", date: add(TODAY, -6), added: add(TODAY, -5), lab: "L", tests: [T_("vitd", 12, 30, 100, "weird/L"), T_("hb", 14, 13, 17, "g/dL")] }] }); persist(); render(); show("health");
    const ov = document.querySelector('#hBody [data-pane="ov"]');
    out.tiles = [...ov.querySelectorAll(".glance .gt b")].map(x => x.textContent).join();
    out.list = (document.querySelector('#hBody [data-pane="tests"] .tlbad, #hBody [data-pane="tests"] .tlok') || {}).textContent;
    HealthUI.showSummary("u1"); out.sum = [...document.querySelectorAll("#sheetIn .hsum .stat b")].map(x => x.textContent).join();
    document.querySelector('#sheet [data-x="close"]') && document.querySelector('#sheet [data-x="close"]').click();
    // no range and an unknown unit: vitamin D counts as not tested, so the sun habit stays (as with no vitamin D test)
    state = shape({ start: add(TODAY, -10), profile: { sex: "m" }, plan: {}, reports: [{ id: "u2", date: add(TODAY, -6), added: add(TODAY, -5), lab: "L", tests: [T_("vitd", 75, null, null, "weird/L"), T_("hb", 14, 13, 17, "g/dL")] }] }); persist(); render();
    out.sun = habits(TODAY).list.some(h => h.id === "sun");
    state = shape({ start: add(TODAY, -10), profile: { sex: "m" }, plan: {}, reports: [{ id: "u3", date: add(TODAY, -6), added: add(TODAY, -5), lab: "L", tests: [T_("hb", 14, 13, 17, "g/dL")] }] }); persist(); render();
    out.sunNoTest = habits(TODAY).list.some(h => h.id === "sun");
    state = JSON.parse(keep); persist(); render();
    return out;
  });
  check("unknown unit with the lab's range: vitamin D 12 (range 30 to 100 on the report) is low", r.lab === "low", r);
  check("unknown unit with no range on the report: no status, never judged by the app's own range", r.noRange === "none" && r.noRangeLow === "none" && r.known === "low", r);
  check("unknown unit: Overview, Your reports and the Summary all count it as needing attention", r.tiles === "1,0,1" && r.sum === "1,0,1" && r.list === "1 needs attention", r);
  check("unknown unit with no range: the sun habit stays, as if vitamin D wasn't tested", r.sun === true && r.sunNoTest === true, r);

  // 3.54: the counts add up and the result with no range is named
  r = await p.evaluate(async () => {
    const keep = JSON.stringify(state), T_ = (key, value, low, high, unit) => ({ key, name: key, value, low, high, unit });
    state = shape({ start: add(TODAY, -10), profile: { sex: "m" }, plan: {}, reports: [{ id: "c1", date: add(TODAY, -6), added: add(TODAY, -5), lab: "L", tests: [T_("ldl", 130, null, 100, "mg/dL"), T_("hb", 14, 13, 17, "g/dL"), T_("rdw", 13, null, null, "%")] }] }); persist(); render(); show("health"); HealthUI.showPane("ov");
    const ov = document.querySelector('#hBody [data-pane="ov"]'), note = [...ov.querySelectorAll(".gtnote")].map(e => e.innerText).join(" | ");
    const tiles = [...ov.querySelectorAll(".glance .gt b")].map(x => +x.textContent), btn = ov.querySelector('[data-x="norange"]');
    btn.click(); await new Promise(f => setTimeout(f, 150));
    const g = document.querySelector('#hBody details[data-g="none"]'), all = document.querySelector('#hBody [data-pane="all"]');
    const out = { note, sum: tiles.reduce((a, b) => a + b, 0), open: !!g && g.open, shown: !!all && !all.hidden && all.offsetParent !== null, rows: g ? g.querySelectorAll(".rrow").length : 0 };
    HealthUI.showSummary("c1"); out.sumNote = (document.querySelector("#sheetIn .sumsplit") || {}).innerText || "";
    document.querySelector('#sheet [data-x="close"]') && document.querySelector('#sheet [data-x="close"]').click();
    state = JSON.parse(keep); persist(); render();
    return out;
  });
  check("Overview names the result with no range under the tiles ('Also 1 result with no range on your report. RDW'), and the tiles plus it make the total (2 + 1 = 3)", /Also 1 result with no range on your report\. RDW/.test(r.note) && r.sum === 2, r);
  check("tapping the named result opens All results with the 'No range on your report' group open (1 row)", r.open && r.shown && r.rows === 1, r);
  check("the report Summary names it too ('… on your report. RDW')", /no range on your report\. RDW/.test(r.sumNote), r);
  await review(); await p.waitForTimeout(150);
  r = await p.evaluate(() => document.getElementById("rvCount").innerText);
  check("review says how many have a range: '3 results the app tracks: 2 with a range, 1 with no range on your report.' (vitamin D in an unknown unit with no range)", /^3 results the app tracks: 2 with a range, 1 with no range on your report\./.test(r), r);
  await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());

  // Hindi and narrow screens
  await p.evaluate(() => I18N.setLang("hi")); await review(); await p.waitForTimeout(200);
  r = await p.evaluate(() => document.getElementById("rvList").innerText);
  check("Hindi: the unit lines are in Hindi", /ऐप 135 mg\/dL इस्तेमाल करेगा/.test(r) && /यूनिट पहचानी नहीं गई/.test(r) && !/The app uses|Unit not recognised/.test(r), r.slice(0, 300));
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); HealthUI.openPanel("glucose"); }); await p.waitForTimeout(200);
  r = await p.evaluate(() => document.getElementById("panelIn").innerText);
  check("Hindi: 'On your report' in the result panel", /आपकी रिपोर्ट में: 7\.5 mmol\/L/.test(r), r.slice(0, 200));
  await p.evaluate(() => { document.querySelector("[data-x=pclose]").click(); I18N.setLang("en"); });
  await ctx.close();
  for (const dev of ["Galaxy S8"]) {
    const cx = await b.newContext({ ...devices[dev] }); await cx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const q = await cx.newPage(); q.on("pageerror", e => errs.push(e.message)); await q.goto(URL); await q.waitForTimeout(500);
    await q.evaluate(res => { show("health"); HealthUI.review(res); }, res); await q.waitForTimeout(200);
    r = await q.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, rows: [...document.querySelectorAll("#rvList .rv")].map(e => e.scrollWidth > e.clientWidth + 1) }));
    check(`review with unit lines fits on a ${dev} (no sideways scroll)`, !r.over && !r.rows.some(Boolean), r);
    await cx.close();
  }
  check("no page errors", !errs.length, errs);
  await b.close(); process.exit(fail ? 1 : 0);
})();
