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
  await ctx.addInitScript(() => localStorage.setItem("reset84agree", "{\"v\":1}"));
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
  check("with only one own report, the two sample reports are compared", r.pairSamples && r.pairSamples.join() === "x,y", r.pairSamples);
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
    return { open: !document.getElementById("sheet").hidden, a: s.querySelector("#cmpA").value, b: s.querySelector("#cmpB").value, sum: s.querySelector(".cmpsum").innerText.replace(/\s+/g, " "), ctx: (s.querySelector(".cmpctx") || {}).innerText || "",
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
  r = await p.evaluate(() => { ResetCompare.open(); const a = document.getElementById("cmpA"); a.value = "r0"; a.dispatchEvent(new Event("change", { bubbles: true }));
    const one = document.querySelector(".cmpsum b").innerText; const b2 = document.getElementById("cmpB"); b2.value = "r0"; b2.dispatchEvent(new Event("change", { bubbles: true }));
    return { one, msg: document.getElementById("sheetIn").innerText }; });
  check("changing the earlier report compares the new pair", /→/.test(r.one) && r.one.startsWith(await p.evaluate(() => HealthUI.fmtDate(add(TODAY, -80)))), r.one);
  check("picking the same report twice says 'Pick two different reports.'", /Pick two different reports\./.test(r.msg), r.msg.slice(0, 200));
  // share
  r = await p.evaluate(async () => { document.querySelector('#sheet [data-x="close"]').click(); ResetCompare.open("r1", "r2"); let sent = null; navigator.share = async x => { sent = x.text; };
    document.querySelector("[data-cmp-share]").click(); await new Promise(r => setTimeout(r, 50)); return sent; });
  check("Share sends the title, the dates and one line per test", r && /^What changed\n/.test(r) && /Vitamin D: 12 → 34 ng\/mL \(\+22\) \(Back in range\)/.test(r) && /doesn't diagnose/.test(r), r);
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
  r = await p.evaluate(() => { document.querySelector("[data-cmp-new]").click(); return [document.getElementById("cmpA").value, document.getElementById("cmpB").value, state.reports.find(x => x.lab === "Lab Two").id]; });
  check("'Compare with your earlier report' on the banner compares the new report with the one before it", r[0] === "r1" && r[1] === r[2], r);

  // ---------- trend lines elsewhere ----------
  await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());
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

  // ---------- narrow screen, dark ----------
  for (const [dev, scheme] of [["Galaxy S8", "dark"], ["Galaxy S8", "light"]]) {
    const c2 = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await c2.addInitScript(() => localStorage.setItem("reset84agree", "{\"v\":1}"));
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
