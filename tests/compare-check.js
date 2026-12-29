// Serve the repo (python3 -m http.server 8790) then: node tests/compare-check.js
// Compare reports (3.16): the rules (what counts as a change), the screen, the banner after an upload,
// and the trend lines that used to say "improving" for any small change. Made-up values only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(70), ok ? "" : JSON.stringify(info)); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ ...devices["Pixel 7"] });
  await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(600);

  // ---------- rules ----------
  let r = await p.evaluate(() => {
    const T = (key, value, unit, low = null, high = null) => ({ key, name: key, value, unit, low, high });
    const C = ResetCompare.compare, rep = (id, date, tests, x = {}) => ({ id, date, added: date, lab: "Sample Lab", tests, ...x });
    const kind = (a, bb, opts) => { const res = C([a, bb], a.id, bb.id, opts); return res.error || Object.fromEntries(res.rows.map(r => [r.key, r.kind])); };
    const o = {};
    o.basic = kind(rep("a", "2026-09-01", [T("vitd", 12, "ng/mL", 30, 100), T("tsh", 3, "µIU/mL", 0.5, 4.5), T("glucose", 118, "mg/dL", 70, 100), T("chol", 180, "mg/dL", 0, 200)]),
                   rep("b", "2026-12-01", [T("vitd", 34, "ng/mL", 30, 100), T("tsh", 5, "µIU/mL", 0.5, 4.5), T("glucose", 112, "mg/dL", 70, 100), T("chol", 190, "mg/dL", 0, 200)]));
    // the earlier lab's range would make 25 look normal; on the later lab's range both are low
    const d1 = C([rep("a", "2026-09-01", [T("vitd", 25, "ng/mL", 20, 100)]), rep("b", "2026-12-01", [T("vitd", 25, "ng/mL", 30, 100)])], "a", "b");
    o.differ1 = [d1.rows[0].kind, d1.rows[0].differ];
    // the earlier lab's range would make 25 look low; on the later lab's range both are in range
    const d2 = C([rep("a", "2026-09-01", [T("vitd", 25, "ng/mL", 30, 100)]), rep("b", "2026-12-01", [T("vitd", 25, "ng/mL", 20, 100)])], "a", "b");
    o.differ2 = [d2.rows[0].kind, d2.rows[0].differ];
    o.soon = kind(rep("a", "2026-11-01", [T("hba1c", 6.1, "%", 4, 5.6)]), rep("b", "2026-12-01", [T("hba1c", 5.5, "%", 4, 5.6)])).hba1c;
    o.notSoon = kind(rep("a", "2026-09-01", [T("hba1c", 6.1, "%", 4, 5.6)]), rep("b", "2026-12-01", [T("hba1c", 5.5, "%", 4, 5.6)])).hba1c;
    o.unit = kind(rep("a", "2026-09-01", [T("b12", 300, "xyz", 200, 900)]), rep("b", "2026-12-01", [T("b12", 150, "pg/mL", 200, 900)])).b12;
    const cv = C([rep("a", "2026-09-01", [T("glucose", 6.5, "mmol/L", 3.9, 5.5)]), rep("b", "2026-12-01", [T("glucose", 112, "mg/dL", 70, 100)])], "a", "b").rows[0];
    o.conv = [cv.kind, cv.d, cv.a.value, cv.a.unit];
    o.newGone = kind(rep("a", "2026-09-01", [T("iron", 50, "µg/dL", 60, 170)]), rep("b", "2026-12-01", [T("ldl", 140, "mg/dL", 0, 100)]));
    const A = rep("a", "2026-09-01", [T("vitd", 12, "ng/mL", 30, 100)]), B = rep("b", "2026-12-01", [T("vitd", 34, "ng/mL", 30, 100)]);
    const fwd = C([A, B], "a", "b"), rev = C([A, B], "b", "a");
    o.order = [rev.a.id, rev.b.id, rev.rows[0].kind, fwd.rows[0].kind];
    // same test date: the one saved later counts as the later report
    const s1 = { ...rep("s1", "2026-12-01", [T("vitd", 12, "ng/mL", 30, 100)]), added: "2026-12-05" }, s2 = { ...rep("s2", "2026-12-01", [T("vitd", 40, "ng/mL", 30, 100)]), added: "2026-12-02" };
    const sd = C([s1, s2], "s1", "s2"); o.sameDate = [sd.a.id, sd.b.id, sd.rows[0].kind];
    o.sample = C([A, { ...B, sample: true }], "a", "b").error;
    o.pair = ResetCompare.pair([A, B, { ...rep("x", "2026-12-20", []), sample: true }, { ...rep("y", "2026-12-21", []), sample: true }]);
    o.pairSamples = ResetCompare.pair([A, { ...rep("x", "2026-12-20", []), sample: true }, { ...rep("y", "2026-12-21", []), sample: true }]);
    o.missing = C([A, B], "a", "gone").error; o.same = C([A, B], "a", "a").error;
    const pz = C([A, B], "a", "b", { paused: true }); o.paused = [pz.rows[0].kind, pz.rows[0].d, pz.counts.back];
    o.twice = C([rep("a", "2026-09-01", [T("vitd", 12, "ng/mL", 30, 100), T("vitd", 50, "ng/mL", 30, 100)]), B], "a", "b").rows[0].a.value;
    ResetRules.setSex("f"); o.hdlF = kind(rep("a", "2026-09-01", [T("hdl", 45, "mg/dL")]), rep("b", "2026-12-01", [T("hdl", 47, "mg/dL")])).hdl;
    ResetRules.setSex("m"); o.hdlM = kind(rep("a", "2026-09-01", [T("hdl", 45, "mg/dL")]), rep("b", "2026-12-01", [T("hdl", 47, "mg/dL")])).hdl;
    ResetRules.setSex(null);
    return o;
  });
  check("a result that comes back into its healthy range is 'Back in range'", r.basic.vitd === "back", r.basic);
  check("a result that leaves its healthy range is 'Now out of range'", r.basic.tsh === "out", r.basic);
  check("a small change in a result still out of range is 'Still out of range', not 'better'", r.basic.glucose === "still", r.basic);
  check("a result in range both times is 'In range both times'", r.basic.chol === "ok", r.basic);
  check("different lab ranges: both values are checked against the later lab's range (25 low both times)", r.differ1[0] === "still" && r.differ1[1] === true, r.differ1);
  check("different lab ranges: an earlier 'low' on a stricter range doesn't count as 'Back in range'", r.differ2[0] === "ok" && r.differ2[1] === true, r.differ2);
  check("HbA1c retested 30 days later is 'Too soon to judge'", r.soon === "soon", r.soon);
  check("HbA1c retested 3 months later gets a normal verdict", r.notSoon === "back", r.notSoon);
  check("a unit the app doesn't know is 'Unit not recognised', never compared", r.unit === "unit", r.unit);
  check("a result in mmol/L is compared in the app's units (6.5 mmol/L = 117 mg/dL, change -5)", r.conv.join() === "still,-5,117,mg/dL", r.conv);
  check("a test only in the later report is 'New test'; only in the earlier one 'Not in the later report'", r.newGone.ldl === "new" && r.newGone.iron === "gone", r.newGone);
  check("the reports can be picked in either order: the older one is always the earlier", r.order.join() === "a,b,back,back", r.order);
  check("two reports with the same test date: the one saved later is the later report", r.sameDate.join() === "s2,s1,out", r.sameDate);
  check("a sample report is never compared with your own report", r.sample === "sample", r.sample);
  check("by default your own newest two reports are compared, not sample reports", r.pair && r.pair.join() === "a,b", r.pair);
  check("with only one own report and two sample reports, nothing is picked to compare (your own report isn't hidden behind the samples)", r.pairSamples === null, r.pairSamples);
  check("a deleted report or the same report twice gives a message, not a crash", r.missing === "missing" && r.same === "same", [r.missing, r.same]);
  check("pregnant or breastfeeding: numbers only, no verdicts", r.paused[0] === "paused" && r.paused[1] === 22 && r.paused[2] === 0, r.paused);
  check("a report that lists a test twice: the first value counts", r.twice === 12, r.twice);
  check("HDL 45 without a lab range: low both times for a woman (under 50), in range for a man", r.hdlF === "still" && r.hdlM === "ok", [r.hdlF, r.hdlM]);

  // ---------- screen ----------
  const seed = (reports, extra = {}) => p.evaluate(([reports, extra]) => {
    state = shape({ start: add(TODAY, -60), profile: extra.profile || {}, days: extra.days || {}, plan: { focusFrom: add(TODAY, -100), ...(extra.plan || {}) }, reports: reports.map(r => ({ ...r, date: add(TODAY, r.date), added: add(TODAY, r.added ?? r.date) })) });
    persist(); render(); show("health"); HealthUI.showPane("tests");
  }, [reports, extra]);
  const T = (key, value, unit, low = null, high = null) => ({ key, name: key, value, unit, low, high });
  const R1 = [{ id: "r1", date: -50, lab: "Lab One", tests: [T("vitd", 12, "ng/mL", 30, 100), T("glucose", 118, "mg/dL", 70, 100), T("iron", 50, "µg/dL", 60, 170)] },
              { id: "r2", date: -5, lab: "Lab Two", tests: [T("vitd", 34, "ng/mL", 30, 100), T("glucose", 112, "mg/dL", 70, 100), T("ldl", 140, "mg/dL", 0, 100)] }];
  await seed([R1[0]]);
  check("Results -> Tests has no 'Compare reports' button with only one report", !(await p.evaluate(() => !!document.querySelector("[data-cmp]"))), "");
  // good days: 3 days ticked fully between the tests; days before the programme started don't count
  await seed(R1, { days: {} });
  await p.evaluate(() => { for (const d of [-40, -30, -20]) state.days[add(TODAY, d)] = scored(add(TODAY, d)).map(h => h.id); persist(); render(); });
  r = await p.evaluate(() => { document.querySelector("[data-cmp]").click(); const s = document.getElementById("sheetIn");
    return { open: !document.getElementById("sheet").hidden, a: ResetCompare.current()[0], b: ResetCompare.current()[1], sum: s.querySelector(".cmpsum").innerText.replace(/\s+/g, " "), ctx: (s.querySelector(".cmpctx") || {}).innerText || "",
      rows: [...s.querySelectorAll(".cmprow")].map(e => [e.dataset.k, e.querySelector(".cmpk").innerText]) }; });
  check("'Compare reports' opens the newest report against the one before it", r.open && r.a === "r1" && r.b === "r2", [r.a, r.b]);
  check("the summary gives the dates, days apart and counts: 1 back in range, 1 still out of range", /45 days apart/.test(r.sum) && /1 back in range/.test(r.sum) && /1 still out of range/.test(r.sum) && !/improv|better|worse/i.test(r.sum), r.sum);
  check("rows are ordered: back in range, still out of range, new test, not in the later report", r.rows.map(x => x[0]).join() === "vitd,glucose,ldl,iron", r.rows);
  check("it shows the plan days kept between the two tests (3 good days of 45), as context only", /3 good days out of 45/.test(r.ctx) && /not why/.test(r.ctx), r.ctx);
  // a medicine started between the two tests is listed; one started before isn't
  await seed(R1, { plan: { doctor: { meds: [{ id: "m1", name: "Medicine A", str: "500 mg", pat: "100", food: "after", from: add0(-20), days: 0, added: add0(-20) }, { id: "m2", name: "Medicine B", str: "", pat: "100", food: "after", from: add0(-55), days: 0, added: add0(-55) }] } } });
  r = await p.evaluate(() => { ResetCompare.open(); return document.querySelector(".cmpctx").innerText; });
  check("a medicine started between the two tests is named, with 'ask your doctor'; one started earlier isn't", /Medicine A/.test(r) && !/Medicine B/.test(r) && /Ask your doctor/.test(r), r);
  check("no row or note on the screen says a result improved or got worse", !(await p.evaluate(() => /improv|better|worse/i.test(document.getElementById("sheetIn").innerText))), "");
  // pick another pair
  await seed([{ id: "r0", date: -80, lab: "Lab Zero", tests: [T("vitd", 40, "ng/mL", 30, 100)] }, ...R1]);
  // tick boxes (3.19): newest two ticked to start; tick another for 3 reports; a 5th is refused
  const ticks = () => p.evaluate(() => ({ on: [...document.querySelectorAll("#hBody [data-pick]")].filter(c => c.checked).map(c => c.dataset.pick).sort(), n: document.querySelectorAll("#hBody [data-pick]").length,
    btn: document.querySelector("#hBody [data-cmp]").innerText, dis: document.querySelector("#hBody [data-cmp]").disabled, hint: document.querySelector("#hBody [data-cmphint]").innerText }));
  await p.evaluate(() => { const x = document.querySelector('#sheet [data-x="close"]'); if (x && !document.getElementById("sheet").hidden) x.click(); show("health"); HealthUI.showPane("tests"); });
  r = await ticks();
  check("Results -> Tests: each report has a tick box, the newest two are ticked, the button says 'Compare (2)'", r.n === 3 && r.on.join() === "r1,r2" && r.btn === "Compare (2)" && !r.dis, r);
  await p.evaluate(() => { document.querySelector('#hBody [data-pane="tests"]').dataset.mark = "kept"; });
  await p.click('#hBody [data-pick="r0"]'); r = await ticks();
  check("ticking a third report: 'Compare (3)', without redrawing Results", r.on.join() === "r0,r1,r2" && r.btn === "Compare (3)" && await p.evaluate(() => document.querySelector('#hBody [data-pane="tests"]').dataset.mark === "kept"), r);
  await p.click('#hBody [data-cmp]');
  r = await p.evaluate(() => { const s = document.getElementById("sheetIn"); return { cur: ResetCompare.current(), head: [...s.querySelectorAll(".cmphead span")].map(x => x.innerText), sum: s.querySelector(".cmpsum").innerText.replace(/\s+/g, " "),
    vitd: (s.querySelector('.cmprow[data-k="vitd"]') || {}).innerText.replace(/\s+/g, " "), cells: [...s.querySelectorAll('.cmprow[data-k="vitd"] .cmpc')].map(c => [c.innerText, c.className]), overflow: document.getElementById("sheet").scrollWidth > innerWidth }; });
  check("3 reports: a column per report date, oldest first, '3 reports' in the summary", r.cur.join() === "r0,r1,r2" && r.head.length === 3 && /3 reports/.test(r.sum) && !r.overflow, r);
  check("3 reports: vitamin D shows 40, 12, 34 (12 in blue as low) and 'In range both times' (first and last both in range)", r.cells.map(c => c[0]).join() === "40,12,34" && /lo/.test(r.cells[1][1]) && /In range both times/.test(r.vitd), r);
  check("3 reports: a test only in the newest report is a 'New test'; one missing from the newest is 'Not in the latest report'", await p.evaluate(() => /New test/.test(document.querySelector('.cmprow[data-k="ldl"]').innerText) && /Not in the latest report/.test(document.querySelector('.cmprow[data-k="iron"]').innerText)), "");
  r = await p.evaluate(() => { document.querySelector("[data-cmp-change]").click(); return { sheet: document.getElementById("sheet").hidden, pane: !!document.querySelector('#hBody [data-pane="tests"]:not([hidden])') && document.querySelector('#hBody [data-pane="tests"]').offsetParent !== null, on: [...document.querySelectorAll("#hBody [data-pick]:checked")].length }; });
  check("'Change reports' closes the comparison, opens Results -> Tests and keeps your ticks", r.sheet && r.pane && r.on === 3, r);
  await p.click('#hBody [data-pick="r1"]'); await p.click('#hBody [data-pick="r2"]'); r = await ticks();
  check("with fewer than 2 ticked the button is off and says 'Tick 2 to 4 reports to compare.'", r.dis && r.hint === "Tick 2 to 4 reports to compare.", r);
  r = await p.evaluate(() => { const T = (key, value, low, high) => ({ key, name: key, value, unit: "", low, high });
    for (let i = 3; i < 6; i++) state.reports.push({ id: "r" + i, date: add(TODAY, -4 + i * 0), added: add(TODAY, -4), lab: "Sample Lab", tests: [T("vitd", 30 + i, 30, 100)] });
    persist(); render(); show("health"); HealthUI.showPane("tests"); let msg = ""; const t = resetApp.toast; resetApp.toast = m => { msg = m; };
    const boxes = [...document.querySelectorAll("#hBody [data-pick]")]; boxes.forEach(b => { if (!b.checked) b.click(); });
    resetApp.toast = t; return { on: boxes.filter(b => b.checked).length, msg, btn: document.querySelector("#hBody [data-cmp]").innerText }; });
  check("a 5th tick is refused: 'You can compare up to 4 reports.'", r.on === 4 && r.btn === "Compare (4)" && /up to 4 reports/.test(r.msg), r);
  r = await p.evaluate(() => { document.querySelector("#hBody [data-cmp]").click(); return { n: document.querySelectorAll("#sheetIn .cmphead span").length, overflow: document.getElementById("sheet").scrollWidth > innerWidth }; });
  check("4 reports: 4 columns, no sideways scroll", r.n === 4 && !r.overflow, r);
  r = await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]').click(); state.reports = state.reports.filter(x => x.id === "r2"); state.reports.push({ id: "smp1", sample: true, date: add(TODAY, -100), added: add(TODAY, -1), lab: "Sample Lab", tests: [] }, { id: "smp2", sample: true, date: add(TODAY, -50), added: add(TODAY, -1), lab: "Sample Lab", tests: [] });
    persist(); render(); show("health"); HealthUI.showPane("tests"); const before = [...document.querySelectorAll("#hBody [data-pick]:checked")].length;
    document.querySelector('#hBody [data-pick="r2"]').click(); document.querySelector('#hBody [data-pick="smp1"]').click();
    return { before, dis: document.querySelector("#hBody [data-cmp]").disabled, hint: document.querySelector("#hBody [data-cmphint]").innerText }; });
  check("1 own report + 2 samples: nothing ticked at first; ticking own and sample says they can't be compared", r.before === 0 && r.dis && /can't be compared with your own/.test(r.hint), r);
  r = await p.evaluate(() => { state.reports = state.reports.filter(x => x.id === "r2"); persist(); render(); return { box: document.querySelectorAll("#hBody [data-pick]").length, t: document.querySelector('#hBody [data-pane="tests"]').innerText }; });
  check("one report: no tick boxes, 'Upload one more report to compare them.'", r.box === 0 && /Upload one more report to compare them\./.test(r.t), r.box);
  // share
  await seed(R1);
  r = await p.evaluate(async () => { ResetCompare.open("r1", "r2"); let sent = null; navigator.canShare = () => false; navigator.share = async x => { sent = x.text; };
    document.querySelector("[data-cmp-share]").click(); for (let i = 0; i < 50 && !sent; i++) await new Promise(r => setTimeout(r, 100)); return sent; });
  check("Share sends the title, the dates and one line per test", r && /^\*What changed\*\n/.test(r) && /\*Vitamin D\*: 12 → 34 ng\/mL \(\+22\) - Back in range/.test(r) && /doesn't diagnose/.test(r), r);
  // pregnant
  await seed(R1, { profile: { sex: "f", preg: "yes" } });
  r = await p.evaluate(() => { ResetCompare.open(); return document.getElementById("sheetIn").innerText; });
  check("pregnant or breastfeeding: the screen shows numbers only and says why", /numbers only/.test(r) && !/Back in range|Still out of range/.test(r) && /12 → 34/.test(r), r.slice(0, 300));
  // the banner after an upload
  await seed([R1[0]]);
  await p.evaluate(() => { document.querySelector('#sheet [data-x="close"]') && document.querySelector('#sheet [data-x="close"]').click();
    HealthUI.review({ date: add(TODAY, -1), lab: "Lab Two", tests: [{ key: "vitd", name: "Vitamin D", value: 34, unit: "ng/mL", low: 30, high: 100 }, { key: "glucose", name: "Glucose", value: 112, unit: "mg/dL", low: 70, high: 100 }] }); });
  await p.click('#sheet [data-x="save"]'); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const bn = document.querySelector(".banner"); return { t: bn ? bn.innerText.replace(/\s+/g, " ") : "", btn: !!document.querySelector("[data-cmp-new]") }; });
  check("after saving a second report the banner counts 1 back in range, 1 still out of range (not 'improved')", /1 back in range/.test(r.t) && /1 still out of range/.test(r.t) && !/improved/.test(r.t), r.t);
  r = await p.evaluate(() => { document.querySelector("[data-cmp-new]").click(); return [ResetCompare.current()[0], ResetCompare.current()[1], state.reports.find(x => x.lab === "Lab Two").id]; });
  check("'Compare with your earlier report' on the banner compares the new report with the one before it", r[0] === "r1" && r[1] === r[2], r);

  // ---------- 3.21: Compare on Overview ----------
  r = await p.evaluate(() => { const bt = document.querySelector("[data-cmp-new]"); return { cls: bt ? bt.className : "", card: !!document.querySelector('#hBody [data-pane="ov"] .cmpcard') }; });
  check("after a second upload the banner has a real 'Compare with your earlier report' button, and no second Compare card", /btn primary/.test(r.cls) && !r.card, r);
  r = await p.evaluate(() => { const x = document.querySelector('#sheet [data-x="close"]'); if (x && !document.getElementById("sheet").hidden) x.click();
    document.querySelector('[data-x="banner"]').click(); HealthUI.showPane("ov"); const c = document.querySelector('#hBody [data-pane="ov"] .cmpcard');
    return c ? c.innerText.replace(/\s+/g, " ") : ""; });
  check("after closing the banner, Overview keeps 'Your last two reports' with the counts and a Compare button", /Your last two reports/.test(r) && /1 back in range/.test(r) && /1 still out of range/.test(r) && /Compare/.test(r), r);
  r = await p.evaluate(() => { document.querySelector("[data-cmp-ov]").click(); const cur = ResetCompare.current(), s = [...state.reports].sort((a, b) => a.date < b.date ? -1 : 1).map(x => x.id).slice(-2);
    document.querySelector('#sheet [data-x="close"]').click(); return [cur.join(), s.join()]; });
  check("the Overview Compare button opens your newest two reports", r[0] === r[1], r);
  r = await p.evaluate(() => { resetApp.applyRemote({ ...state }); HealthUI.showPane("ov"); return !!document.querySelector('#hBody [data-pane="ov"] .cmpcard'); });
  check("the card is still there after the app is opened again (no banner then)", r, "");
  r = await p.evaluate(() => { const own = state.reports.filter(x => !x.sample)[0]; state.reports = [own]; persist(); render(); const one = !!document.querySelector(".cmpcard");
    document.getElementById("hSample").click(); const withS = !!document.querySelector(".cmpcard");
    state.reports = state.reports.filter(x => x.sample); persist(); render(); const c = document.querySelector(".cmpcard"); return { one, withS, samples: c ? c.innerText : "" }; });
  check("no card with one report, or one own report plus samples; two sample reports say 'Your two sample reports'", !r.one && !r.withS && /Your two sample reports/.test(r.samples), r);

  // ---------- trend lines elsewhere ----------
  await p.evaluate(() => { if (!document.getElementById("sheet").hidden) document.querySelector('#sheet [data-x="close"]').click(); });
  await seed(R1);
  r = await p.evaluate(() => { HealthUI.openPanel("glucose"); const g = document.getElementById("panelIn").innerText; document.querySelector("[data-x=pclose]").click();
    HealthUI.openPanel("vitd"); const v = document.getElementById("panelIn").innerText; document.querySelector("[data-x=pclose]").click();
    HealthUI.showSummary("r2"); const s = document.getElementById("sheetIn").innerText; document.querySelector('#sheet [data-x="close"]').click();
    ResetSearch.open("fasting glucose"); return { g, v, s }; });
  await p.waitForTimeout(400);
  r.at = await p.evaluate(() => { const t = document.getElementById("askScreen").innerText; ResetSearch.close && ResetSearch.close(); return t; });
  check("result panel: glucose 118 -> 112, still high, says 'from 118' without 'improving'", /from 118/.test(r.g) && !/improving|getting worse/.test(r.g), r.g.slice(0, 200));
  check("result panel: vitamin D 12 -> 34 says 'back in range'", /from 12 on .*back in range/.test(r.v), r.v.slice(0, 200));
  check("report summary: no 'improving' or 'getting worse' for a small change", !/improving|getting worse/.test(r.s) && /Up from 12 on .*, back in range\./.test(r.s), r.s.slice(0, 300));
  check("Ask: 'fasting glucose' gives the earlier value without 'improving'", /Earlier: 118/.test(r.at) && !/improving|getting worse/.test(r.at), r.at.slice(0, 300));

  // ---------- 3.17: a habit that starts mid-programme starts easy ----------
  // programme started 14 days ago (today is day 15); report 1 on day 1, report 2 saved today
  const mid = (t1, t2, extra = {}) => p.evaluate(([t1, t2, extra]) => {
    const T = (key, value, low, high) => ({ key, name: key, value, unit: "", low, high });
    state = shape({ start: add(TODAY, -14), profile: {}, plan: { focusFrom: add(TODAY, -100) }, reports: [
      ...(t1 ? [{ id: "m1", date: add(TODAY, -14), added: add(TODAY, -14), lab: "Sample Lab", tests: t1.map(x => T(...x)) }] : []),
      { id: "m2", date: TODAY, added: TODAY, lab: "Sample Lab", tests: t2.map(x => T(...x)) }], ...extra });
    persist(); render(); const o = {};
    for (let d = -1; d <= 8; d++) o[dayN(add(TODAY, d))] = Object.fromEntries(habits(add(TODAY, d)).list.filter(h => ["sun", "chai"].includes(h.id)).map(h => [h.id, h.t]));
    o.today = dayN(TODAY); o.phase = phaseOf(dayN(TODAY)).name;
    show("plan"); o.plan = [...document.querySelectorAll("#phases li")].map(l => l.innerText.replace(/\s+/g, " ")).filter(t => /to start easy/.test(t));
    return o; }, [t1, t2, extra]);
  r = await mid([["vitd", 40, 30, 100], ["hba1c", 5.2, 4, 5.6]], [["vitd", 12, 30, 100], ["hba1c", 6.1, 4, 5.6]]);
  check("vitamin D found low on day 15 (normal before): the sun habit is 10 min on days 15 to 21", [15, 16, 18, 21].every(d => r[d].sun === "10 min of sun on bare arms"), r);
  check("from day 22 the sun habit is the phase's full 20 to 30 min", r[22].sun === "20–30 min of sun", r[22]);
  check("high sugar found on day 15: chai with half the sugar days 15 to 17, a quarter 18 to 20, none on day 21", [15, 17].every(d => r[d].chai === "Chai with half the usual sugar") && [18, 20].every(d => r[d].chai === "Chai with a quarter of the usual sugar") && r[21].chai === "Chai without sugar", r);
  check("the day before the report keeps its plan: no sun or chai habit on day 14", !r[14].sun && !r[14].chai, r[14]);
  check("the 12 weeks carry on after a report: today is still day 15, phase Build", r.today === 15 && r.phase === "Build", [r.today, r.phase]);
  check("Plan shows when the new habit starts easy: 'Days 15–21: 10 min of sun on bare arms, to start easy'", r.plan.some(t => /Days 15–21: 10 min of sun on bare arms, to start easy/.test(t)) && r.plan.some(t => /Days 15–21: half the usual sugar for 3 days, a quarter for 3 days, then none/.test(t)), r.plan);
  r = await mid(null, [["vitd", 12, 30, 100]]);
  check("a habit already on the plan (first report confirms it) doesn't restart easy: sun stays 20 min", r[15].sun === "20 min of sun on arms and legs" && !r.plan.length, [r[15], r.plan]);
  r = await mid([["tg", 120, 0, 150]], [["tg", 200, 0, 150]]);
  check("chai switched on by high triglycerides (sugar normal): half the sugar in its first week", r[15].chai === "Chai with half the usual sugar" && r[21].chai === "Chai with half the usual sugar", [r[15], r[21]]);

  // ---------- 3.17: Compare reports: plan changes, next test, out of range again ----------
  const three = (vals, extra = {}) => p.evaluate(([vals, extra]) => {
    const T = (key, value, low, high) => ({ key, name: key, value, unit: "", low, high });
    state = shape({ start: add(TODAY, -30), profile: extra.profile || {}, plan: { focusFrom: add(TODAY, -100) }, reports: vals.map((t, i) => ({ id: "t" + i, date: add(TODAY, -90 + 40 * i), added: add(TODAY, -90 + 40 * i), lab: "Sample Lab", tests: t.map(x => T(...x)) })) });
    persist(); render(); ResetCompare.open(extra.a, extra.b); const s = document.getElementById("sheetIn");
    return { plan: (s.querySelector(".cmpplan") || {}).innerText || "", rows: Object.fromEntries([...s.querySelectorAll(".cmprow")].map(e => [e.dataset.k, e.innerText.replace(/\s+/g, " ")])), text: s.innerText,
      due: (ResetRules.retest(state.reports, TODAY).all.find(i => i.key === "vitd") || {}).due }; }, [vals, extra]);
  r = await three([[["vitd", 40, 30, 100]], [["vitd", 12, 30, 100]]]);
  check("the newest report finds vitamin D low: 'What this changes in your plan' lists the sun habit as added", /What this changes in your plan/.test(r.plan) && /Added:.*sun/.test(r.plan.replace(/\n/g, " ")), r.plan);
  check("the plan section says the 12 weeks carry on and new habits start easy", /Your 12 weeks carry on/.test(r.plan) && /starts easy/.test(r.plan), r.plan);
  r = await three([[["vitd", 12, 30, 100]], [["vitd", 34, 30, 100]]]);
  check("vitamin D back in range: the sun habit is listed as 'Lighter for now'", /Lighter for now:/.test(r.plan), r.plan);
  check("the back-in-range row says when to test again, the same date as 'When to test again'", r.due && r.rows.vitd.includes("Test again around " + (await p.evaluate(d => HealthUI.fmtDate(d), r.due))), [r.rows.vitd, r.due]);
  r = await three([[["chol", 150, 0, 200]], [["chol", 160, 0, 200]]]);
  check("nothing crossed its range: 'Your plan stays the same.'", /Your plan stays the same\./.test(r.plan), r.plan);
  r = await three([[["vitd", 12, 30, 100]], [["vitd", 14, 30, 100]], [["vitd", 18, 30, 100]]]);
  check("vitamin D low on 3 tests in a row: 'Out of range on 3 tests in a row. Ask your doctor…', with the MedlinePlus source", /Out of range on 3 tests in a row\. Ask your doctor/.test(r.rows.vitd) && /How to understand your lab results/.test(r.text), r.rows.vitd);
  r = await three([[["vitd", 40, 30, 100]], [["vitd", 40, 30, 100]], [["vitd", 18, 30, 100]]]);
  check("out of range for the first time: no 'tests in a row' note", !/in a row/.test(r.rows.vitd), r.rows.vitd);
  r = await three([[["vitd", 12, 30, 100]], [["vitd", 14, 30, 100]], [["vitd", 18, 30, 100]]], { a: "t0", b: "t1" });
  check("comparing two older reports: 'Your plan follows your newest report…' and no next-test dates", /Your plan follows your newest report/.test(r.plan) && !/Test again around/.test(r.text) && /Out of range on 2 tests in a row/.test(r.rows.vitd), [r.plan, r.rows.vitd]);
  r = await three([[["hba1c", 6.0, 4, 5.6]], [["hba1c", 6.8, 4, 5.6]]]);
  check("HbA1c in the diabetes range: 'Your doctor will set when to test again.'", /Your doctor will set when to test again\./.test(r.rows.hba1c), r.rows.hba1c);
  check("nothing in the comparison suggests a medicine or dose", !/\b(dose|tablet|supplement|medicine to take|start taking|stop taking)\b/i.test(r.text), "");
  r = await three([[["vitd", 12, 30, 100]], [["vitd", 14, 30, 100]]], { profile: { sex: "f", preg: "yes" } });
  check("pregnant or breastfeeding: no plan changes, no 'in a row' notes, numbers only", !r.plan && !/in a row|Test again/.test(r.text), r.text.slice(0, 200));
  r = await p.evaluate(() => { state.profile = {}; persist(); render(); ResetCompare.open(); document.querySelector("[data-cmp-plan]").click(); return [document.getElementById("sheet").hidden, document.getElementById("v-plan").hidden === false || document.querySelector("#v-plan.on, #v-plan:not([hidden])") != null]; });
  check("'See Plan' closes the comparison and opens Plan", r[0] === true && r[1] === true, r);

  // ---------- 3.18: Share sends a picture (a table), so WhatsApp shows it as it looks in the app ----------
  const shareRun = canFiles => p.evaluate(async canFiles => {
    const T = (key, value, low, high) => ({ key, name: key, value, unit: "", low, high });
    state = shape({ start: add(TODAY, -30), profile: {}, plan: { focusFrom: add(TODAY, -100) }, reports: [
      { id: "s1", date: add(TODAY, -60), added: add(TODAY, -60), lab: "Sample Lab", tests: [T("vitd", 40, 30, 100), T("chol", 150, 0, 200)] },
      { id: "s2", date: TODAY, added: TODAY, lab: "Sample Lab", tests: [T("vitd", 12, 30, 100), T("chol", 160, 0, 200)] }] });
    persist(); render(); ResetCompare.open();
    let got = null; navigator.canShare = () => canFiles; navigator.share = async x => { got = x; };
    document.querySelector("[data-cmp-share]").click();
    for (let i = 0; i < 50 && !got; i++) await new Promise(r => setTimeout(r, 100));
    if (!got) return null;
    if (!got.files) return { text: got.text };
    const f = got.files[0], bmp = await createImageBitmap(f);
    return { name: f.name, type: f.type, w: bmp.width, h: bmp.height, title: got.title };
  }, canFiles);
  r = await shareRun(true);
  check("Share sends a picture: a PNG 1080 pixels wide, tall enough for the table", r && r.type === "image/png" && r.w === 1080 && r.h > 600, r);
  r = await p.evaluate(async () => { const { data } = await ResetCompare.image(); return data; });
  check("the picture has one table row per test, with the values and what changed", r.rows.length === 2 && r.rows.some(x => x.name === "Vitamin D" && /40 → 12/.test(x.vals) && x.label === "Now out of range" && x.cls === "bad"), r.rows);
  check("the picture keeps the notes, the plan changes and the 'doesn't diagnose' note", r.rows.find(x => x.name === "Vitamin D").notes.some(n => /Test again around/.test(n)) && r.plan && /Added:/.test(r.plan.lines.join(" ")) && /doesn't diagnose/.test(r.foot), r);
  r = await shareRun(false);
  check("a phone that can't share pictures gets tidy text: one line per test, names in bold", r && /^\*What changed\*/.test(r.text) && /\n\*Vitamin D\*: 40 → 12 ng\/mL \(-28\) - Now out of range/.test(r.text) && /doesn't diagnose/.test(r.text), r);
  r = await p.evaluate(() => ["Test", "Earlier → later", "What changed", "Picture saved"].filter(s => !I18N.tr(s)));
  check("the picture's column names have Hindi", r.length === 0, r);

  // ---------- 3.27: result rows on All results (range text, coloured bar, trend line) ----------
  {
    const T = (k, v, lo, hi, u) => ({ key: k, name: k, value: v, unit: u || "", low: lo ?? null, high: hi ?? null });
    const R = (id, d, tests, o = {}) => ({ id, date: add0(d), added: add0(o.added ?? d), lab: "L", tests, ...o.x });
    const rowsOf = reps => p.evaluate(reps => { state.reports = reps; persist(); render(); show("health"); HealthUI.showPane("all");
      return Object.fromEntries([...document.querySelectorAll('#hBody [data-pane="all"] .rrow')].map(b => [b.dataset.m, {
        range: (b.querySelector(".rrg") || {}).textContent || "", count: (b.querySelector(".rrn") || {}).textContent || "",
        pts: ((b.querySelector(".spark path") ? b.querySelector(".spark path").getAttribute("d") : "").match(/[ML]/g) || []).length,
        lo: !!b.querySelector(".zlo"), hi: !!b.querySelector(".zhi"), text: b.innerText }])); }, reps);
    let x = await rowsOf([R("a", -200, [T("ldl", 150, null, 100), T("tsh", 2.1, 0.4, 4.0), T("vitd", 14, 30, 100)]), R("b", -100, [T("ldl", 140, null, 100), T("vitd", 18, 30, 100)]), R("c", -10, [T("ldl", 128, null, 100), T("vitd", 22, 30, 100)])]);
    check("each result row shows its healthy range with the unit (LDL: 'Healthy under 100 mg/dL'; TSH: 'Healthy 0.4–4 µIU/mL'; vitamin D: 'Healthy 30+ ng/mL')", x.ldl.range === "Healthy under 100\u00a0mg/dL" && x.tsh.range === "Healthy 0.4–4\u00a0µIU/mL" && x.vitd.range === "Healthy 30+\u00a0ng/mL", { ldl: x.ldl.range, tsh: x.tsh.range, vitd: x.vitd.range });
    check("a test on 3 reports shows a line through 3 values and '3 reports'; on 1 report: no line and '1 report'", x.ldl.pts === 3 && x.ldl.count === "3 reports" && x.tsh.pts === 0 && x.tsh.count === "1 report", { ldl: [x.ldl.pts, x.ldl.count], tsh: [x.tsh.pts, x.tsh.count] });
    check("the bar colours low (blue) and high (red) beyond the healthy part (TSH); only an upper limit (LDL): no low part; only a lower limit (vitamin D): no high part", x.tsh.lo && x.tsh.hi && !x.ldl.lo && x.ldl.hi && x.vitd.lo && !x.vitd.hi, { tsh: [x.tsh.lo, x.tsh.hi], ldl: [x.ldl.lo, x.ldl.hi], vitd: [x.vitd.lo, x.vitd.hi] });
    check("the row never calls a change better or worse (numbers only, 3.16 rule)", !/better|worse|improv/i.test(Object.values(x).map(v => v.text).join(" ")), "");
    x = await rowsOf([R("a", -100, [T("ldl", 150, null, 100)]), R("b", -30, [T("ldl", 135, null, 100)], { added: -30 }), R("b2", -30, [T("ldl", 131, null, 100)], { added: -5 }), R("s1", -300, [T("ldl", 170, null, 100)], { x: { sample: true } }), R("u", -60, [T("ldl", 3.9, null, 2.6, "furlongs")])]);
    check("the line uses your own reports only (not the samples), one value per test date (the one saved later), and skips a unit the app doesn't know", x.ldl.pts === 2 && x.ldl.count === "2 reports", [x.ldl.pts, x.ldl.count]);
    await p.evaluate(() => I18N.setLang("hi")); await p.waitForTimeout(150);
    x = await p.evaluate(() => [...document.querySelectorAll('#hBody [data-pane="all"] .rr')].map(e => e.innerText).join(" | "));
    check("Hindi: the range and the report count are in Hindi", /सामान्य/.test(x) && /रिपोर्ट/.test(x) && !/Healthy|reports?\b/.test(x), x);
    await p.evaluate(() => I18N.setLang("en")); await p.waitForTimeout(100);
  }

  // ---------- 3.28: Your reports as a timeline with doctor visits ----------
  {
    const T = (k, v, lo, hi, u) => ({ key: k, name: k, value: v, unit: u || "", low: lo ?? null, high: hi ?? null });
    const r = await p.evaluate(([a, b, c, d]) => {
      state.reports = [{ id: "t1", date: a, added: a, lab: "Lab A", tests: [{ key: "ldl", name: "LDL", value: 90, unit: "mg/dL", low: null, high: 100 }] },
        { id: "t2", date: b, added: b, lab: "Lab B", tests: [{ key: "ldl", name: "LDL", value: 130, unit: "mg/dL", low: null, high: 100 }, { key: "vitd", name: "D", value: 12, unit: "ng/mL", low: 30, high: 100 }, { key: "tsh", name: "TSH", value: 2, unit: "µIU/mL", low: 0.4, high: 4 }, { key: "hb", name: "Hb", value: 2, unit: "furlongs", low: 13, high: 17 }] }];
      state.plan.doctor = { visits: [{ id: "v1", date: c, doctor: "Dr Test", why: "", note: "", reports: [], added: c, upd: 1 }, { id: "v2", date: d, doctor: "", why: "", note: "", reports: [], added: c, upd: 1 }, { id: "v3", date: c, doctor: "Gone", removed: c, reports: [], added: c, upd: 1 }], meds: [], advice: [], tests: [] };
      persist(); render(); show("health"); HealthUI.showPane("tests");
      const els = [...document.querySelectorAll('#hBody [data-pane="tests"] .tl')];
      return { order: els.map(e => e.classList.contains("tlv") ? "visit:" + e.innerText.replace(/\s+/g, " ") : "report:" + (e.querySelector("[data-pick]") || {}).dataset?.pick),
        att: els.filter(e => !e.classList.contains("tlv")).map(e => (e.querySelector(".tlbad,.tlok") || {}).textContent), picks: document.querySelectorAll('#hBody [data-pick]').length };
    }, [add0(-100), add0(-10), add0(-50), add0(12)]);
    check("Your reports is a timeline, newest first, with doctor visits between the reports (a coming visit on top, a removed one left out)", r.order.length === 4 && /^visit:.*Coming doctor visit/.test(r.order[0]) && r.order[1] === "report:t2" && /^visit:.*Doctor visit · Dr Test/.test(r.order[2]) && r.order[3] === "report:t1", r.order);
    check("each report says how many results need attention, counted like Overview ('3 need attention': LDL 130, vitamin D 12, and haemoglobin 2 in a unit the app doesn't know, below the lab's range 13 to 17; TSH in range doesn't count) or 'All in range'", r.att[0] === "3 need attention" && r.att[1] === "All in range", r.att);
    check("the tick boxes to compare stay on each report (2)", r.picks === 2, r.picks);
    const v = await p.evaluate(() => { document.querySelector('#hBody .tlv [data-x="doctor"]').click(); return !document.getElementById("v-doctor").hidden; });
    check("tapping a doctor visit opens the Doctor visit screen", v, v);
    await p.evaluate(() => { show("health"); HealthUI.showPane("tests"); I18N.setLang("hi"); }); await p.waitForTimeout(150);
    const h = await p.evaluate(() => [...document.querySelectorAll('#hBody [data-pane="tests"] .tl')].map(e => e.innerText).join(" | "));
    check("Hindi: visits and counts are in Hindi", /डॉक्टर विज़िट/.test(h) && /पर ध्यान चाहिए/.test(h) && !/Doctor visit|need attention|All in range/.test(h), h.slice(0, 300));
    await p.evaluate(() => { I18N.setLang("en"); state.plan.doctor = {}; persist(); render(); }); await p.waitForTimeout(100);
  }

  // ---------- narrow screen, dark ----------
  for (const [dev, scheme] of [["Galaxy S8", "dark"], ["Galaxy S8", "light"]]) {
    const c2 = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await c2.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const q = await c2.newPage(); q.on("pageerror", e => errs.push(e.message)); await q.goto(URL); await q.waitForTimeout(500);
    const o = await q.evaluate(R1 => { state = shape({ start: add(TODAY, -60), profile: {}, plan: { focusFrom: add(TODAY, -100) }, reports: R1.map(r => ({ ...r, date: add(TODAY, r.date), added: add(TODAY, r.date) })) }); persist(); render(); show("health"); HealthUI.showPane("tests");
      ResetCompare.open(); return document.documentElement.scrollWidth > innerWidth || document.getElementById("sheet").scrollWidth > innerWidth; }, R1);
    check(`Compare reports fits a ${dev} screen in ${scheme} mode (no sideways scroll)`, !o, o);
    await c2.close();
  }
  check("no page errors", errs.length === 0, errs);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
function add0(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
