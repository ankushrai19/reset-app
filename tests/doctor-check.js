// Serve the repo (python3 -m http.server 8790) then: node tests/doctor-check.js
// Doctor visit (3.6): medicines, advice, tests the doctor asked for, next visit, sync merge. Made-up data only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ ...devices["Pixel 7"] });
  await ctx.addInitScript(() => localStorage.setItem("reset84agree", "{\"v\":1}"));
  const p = await ctx.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  let fail = 0;
  const check = (label, ok, info) => { if (!ok) fail++; console.log((ok ? "PASS " : "FAIL ") + label.padEnd(62), ok ? "" : JSON.stringify(info)); };
  const reset = (o = {}) => p.evaluate(o => {
    state = shape({ start: add(TODAY, o.start || -30), reports: o.reports || [], profile: {}, plan: { focusFrom: add(TODAY, -100), doctor: o.doctor } });
    view = TODAY; persist(); render(); show("today");
  }, o);
  const ids = d => p.evaluate(d => habits(d ? add(TODAY, d) : TODAY).list.map(h => h.id), d);

  // ---- adding a medicine through the screen ----
  await reset();
  await p.click("#addBtn"); await p.click('[data-add="doctor"]'); await p.waitForTimeout(80);
  check("+ opens the Doctor visit screen", await p.isVisible("#v-doctor"));
  await p.click('[data-dr="addmed"]');
  await p.fill("#drName", "Sample tablet"); await p.fill("#drStr", "500 mg");
  await p.selectOption("#drPat", "101"); await p.selectOption("#drFood", "after"); await p.fill("#drDays", "5");
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(80);
  let r = await p.evaluate(() => { const h = habits(TODAY); return { meds: h.list.filter(x => x.med).map(x => x.at + " " + x.w), focus: h.list.filter(x => x.med).every(x => h.focus.has(x.id)), generic: h.list.some(x => x.id === "meds") }; });
  check("1-0-1 after food: after breakfast and after dinner", r.meds.join() === "8:30 After breakfast,20:45 After dinner", r);
  check("medicines are always focus habits", r.focus, r);
  check("prescribed medicine replaces 'Supplements as prescribed'", !r.generic, r);
  r = await p.evaluate(() => ({ list: document.getElementById("drBody").textContent, today: [...document.querySelectorAll("#list .item,#nextCard")].map(e => e.textContent).join("|") }));
  check("listed with how often and end date", /Sample tablet 500 mg/.test(r.list) && /Twice a day/.test(r.list) && /Until/.test(r.list), r.list);
  r = await ids(5);
  check("5-day course ends after day 5", !r.some(i => i.startsWith("dr-")), r);
  r = await ids(-1);
  check("past days keep their plan (no medicine yesterday)", !r.some(i => i.startsWith("dr-")), r);

  // ---- weekly and SOS ----
  await reset({ doctor: { meds: [
    { id: "w", name: "Weekly sample", str: "", pat: "week", food: "after", wd: 0, from: "2000-01-01", days: null, added: "2000-01-01" },
    { id: "s", name: "When needed sample", str: "", pat: "sos", food: "any", wd: null, from: "2000-01-01", days: null, added: "2000-01-01" }] } });
  r = await p.evaluate(() => { const out = {}; for (let i = 0; i < 7; i++) { const d = add(TODAY, i); out[parse(d).getDay()] = habits(d).list.filter(h => h.med).map(h => h.med).join(); } return out; });
  check("weekly medicine only on its day (Sunday)", r[0] === "w" && [1, 2, 3, 4, 5, 6].every(i => r[i] === ""), r);
  r = await ids();
  check("SOS medicine is not a daily habit", !r.some(i => i.startsWith("dr-s-")), r);

  // ---- medicines in Plan's phases and in the calendar file, only for the prescribed days ----
  await reset({ start: -3, doctor: { meds: [
    { id: "c", name: "Course sample", str: "", pat: "101", food: "after", wd: null, from: "2000-01-01", days: null, added: "2000-01-01" },
    { id: "w", name: "Weekly sample", str: "", pat: "week", food: "after", wd: 3, from: "2000-01-01", days: null, added: "2000-01-01" }] } });
  await p.evaluate(() => { const st = state.plan.doctor.meds; st[0].from = add(TODAY, -2); st[0].days = 10; st[0].added = add(TODAY, -2); st[1].from = st[1].added = add(TODAY, -2); persist(); render(); show("plan"); });
  r = await p.evaluate(() => [...document.querySelectorAll("#phases .card.ph")].filter(c => /Phase/.test(c.textContent)).map(c => [/Course sample/.test(c.textContent), /Weekly sample/.test(c.textContent)]));
  check("10-day course: in phase 1 and 2 (days 1 to 13), not 3 and 4", JSON.stringify(r.map(x => x[0])) === "[true,true,false,false]", r);
  check("ongoing medicine: in every phase", r.every(x => x[1]), r);
  r = await p.evaluate(() => /Supplements as prescribed/.test(document.getElementById("phases").textContent));
  check("Plan hides 'Supplements as prescribed' while medicines run", !r, r);
  r = await p.evaluate(() => document.querySelector("#phases .card.ph:not(.cur) ~ .card, #phases").textContent);
  check("phase line shows meal times and end date", /After breakfast, After dinner/.test(r) && /Until/.test(r) && /Every Wednesday/.test(r), r.slice(0, 200));
  r = await p.evaluate(() => icsFile());
  const until = await p.evaluate(() => icsDate(add(TODAY, 7), "2359"));
  check("calendar file: course doses until its last day", (r.match(/SUMMARY:Course sample/g) || []).length === 2 && r.includes("UNTIL=" + until), r.slice(-600));
  check("calendar file: weekly medicine on its weekday", /BYDAY=WE;UNTIL=[^\r]*\r\nSUMMARY:Weekly sample/.test(r), r.slice(-400));

  // ---- advice ----
  await reset({ start: -25 });
  await p.evaluate(() => ResetDoctor.open()); await p.click('[data-dr="addadv"]');
  await p.check('input[name=drAdv][value=walk]'); await p.fill("#drMin", "45");
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(80);
  r = await p.evaluate(() => { const w = habits(TODAY).list.find(h => h.id === "walk"); return w && { t: w.t, min: w.min }; });
  check("walk advice sets the walk minutes", r && r.min === 45 && /45-min walk, as your doctor advised/.test(r.t), r);
  r = await p.evaluate(() => document.getElementById("phases").textContent);
  check("Plan shows the doctor card and the changed walk", /Your doctor's advice comes first/.test(r) && /45-min walk/.test(r), r.slice(0, 300));
  await p.click('[data-dr="addadv"]'); await p.check('input[name=drAdv][value=rest]');
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(80);
  r = await ids(); const r1 = await ids(-1);
  check("'No exercise for now' removes walk and strength", !r.includes("walk") && !r.includes("strength"), r);
  check("... from today only", r1.includes("walk"), r1);
  await p.click('[data-dr="addadv"]'); await p.check('input[name=drAdv][value=salt]'); await p.click("#drSheet button[type=submit]");
  await p.click('[data-dr="addadv"]'); await p.check('input[name=drAdv][value=protein]'); await p.click("#drSheet button[type=submit]");
  await p.click('[data-dr="addadv"]'); await p.check('input[name=drAdv][value=custom]'); await p.fill("#drText", "Sample advice text"); await p.fill("#drAt", "18:30");
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(80);
  r = await p.evaluate(() => habits(TODAY).list.map(h => h.t));
  check("salt, protein and own advice show as habits", r.includes("Less salt, as your doctor advised") && r.includes("Protein as your doctor advises") && r.includes("Sample advice text"), r);
  // remove the rest advice: walk comes back tomorrow, today keeps what it had
  await p.evaluate(() => { const a = state.plan.doctor.advice.find(a => a.kind === "rest"); document.querySelector(`[data-dr-ask="advice:${a.id}"]`).click(); });
  await p.evaluate(() => { const a = state.plan.doctor.advice.find(a => a.kind === "rest"); document.querySelector(`[data-dr-del="advice:${a.id}"]`).click(); });
  r = await ids();
  check("removed advice ends (walk back)", r.includes("walk"), r);
  r = await p.evaluate(() => resetHabitName("dr-salt"));
  check("Trends name for a doctor habit", r === "Less salt", r);

  // ---- 3.8: advice for a number of days, own advice on chosen days, food advice ----
  await reset({ start: -25 });
  await p.evaluate(() => ResetDoctor.open());
  await p.click('[data-dr="addadv"]'); await p.check('input[name=drAdv][value=rest]'); await p.fill("#drAdvDays", "3");
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = [await ids(), await ids(2), await ids(3)];
  check("'No exercise' for 3 days: no walk today and day 3, walk back on day 4", !r[0].includes("walk") && !r[1].includes("walk") && r[2].includes("walk"), r.map(x => x.includes("walk")));
  r = await p.evaluate(() => document.getElementById("drBody").textContent);
  check("advice shows its end date", /No exercise for now/.test(r) && /Until /.test(r), r.slice(0, 400));
  await p.click('[data-dr="addadv"]'); await p.check('input[name=drAdv][value=custom]'); await p.fill("#drText", "Sample yoga"); await p.fill("#drAt", "07:00");
  for (const d of ["0", "2", "4", "6"]) await p.uncheck(`input[name=drWds][value="${d}"]`);
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = await p.evaluate(() => { const o = {}; for (let i = 0; i < 7; i++) { const d = add(TODAY, i); o[parse(d).getDay()] = habits(d).list.some(h => h.t === "Sample yoga"); } return o; });
  check("own advice only on the chosen days (Mon, Wed, Fri)", r[1] && r[3] && r[5] && !r[0] && !r[2] && !r[4] && !r[6], r);
  for (const [k, txt] of [["oil"], ["alcohol"], ["veg"], ["avoid", "Sample food one, sample food two"], ["eat", "Sample curd"]]) {
    await p.click('[data-dr="addadv"]'); await p.check(`input[name=drAdv][value=${k}]`);
    if (txt) await p.fill("#drFoods", txt);
    await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(40);
  }
  r = await p.evaluate(() => habits(TODAY).list.map(h => h.id + "|" + h.t));
  check("food advice replaces the app's own habit (oil, alcohol, vegetables)", ["dr-oil", "dr-alcohol", "dr-veg"].every(i => r.some(x => x.startsWith(i + "|"))) && !r.some(x => /^(nofried|noalcohol|plate)\|/.test(x)), r);
  check("foods to avoid and to eat show as habits", r.includes("dr-avoid|Avoid: Sample food one, sample food two") && r.includes("dr-eat|Eat: Sample curd"), r);
  await p.evaluate(() => { state.reports = [{ id: "x", date: add(TODAY, -40), added: add(TODAY, -40), lab: "T", tests: [{ key: "hdl", name: "HDL", value: 30, unit: "mg/dL", low: 40, high: 60 }] }]; save({ reports: true }); render(); HealthUI.render(); });
  r = await p.evaluate(() => document.querySelector('#hBody [data-pane="ov"]').textContent);
  check("Results shows 'Your doctor says' with the food advice", /Your doctor says/.test(r) && /Sample curd/.test(r), r.slice(0, 300));
  r = await p.evaluate(() => { show("plan"); return [...document.querySelectorAll("#phases .card.ph")].filter(c => / now/i.test(c.querySelector(".eyebrow").textContent)).map(c => c.textContent)[0] || ""; });
  check("Plan: 'No exercise for now' with its end date in this phase", /No exercise for now[^(]*\(Until /.test(r), r.slice(-600));
  r = await p.evaluate(() => icsFile());
  check("calendar file: own advice on its days, food advice included", /BYDAY=MO,WE,FR;UNTIL=[^\r]*\r\nSUMMARY:Sample yoga/.test(r) && /SUMMARY:Less oil and fried food/.test(r), r.slice(0, 300));

  // ---- tests the doctor asked for ----
  await reset();
  await p.evaluate(() => ResetDoctor.open()); await p.click('[data-dr="addtest"]');
  await p.selectOption("#drTest", "vitd"); await p.fill("#drDue", await p.evaluate(() => add(TODAY, 5)));
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(80);
  await p.evaluate(() => { show("today"); render(); });
  r = await p.evaluate(() => document.getElementById("offer").textContent);
  check("Today shows a test due within a week", /Tests your doctor asked for/.test(r) && /Vitamin D/.test(r), r);
  await p.evaluate(() => { state.reports = [{ id: "x", date: TODAY, added: TODAY, lab: "T", tests: [{ key: "vitd", name: "Vitamin D", value: 40, unit: "ng/mL", low: 30, high: 100 }] }]; save({ reports: true }); render(); HealthUI.render(); });
  r = await p.evaluate(() => ({ today: document.getElementById("offer").textContent, tests: document.querySelector('#hBody [data-pane="tests"]').textContent }));
  check("uploading a report with the test ticks it off", !/Tests your doctor asked for/.test(r.today) && /Done on/.test(r.tests), r);

  await reset({ start: -3 });
  await p.evaluate(() => { state.plan.doctor = { tests: [{ id: "p", key: "hba1c", name: "", due: add(TODAY, 60), added: TODAY }, { id: "q", key: null, name: "Sample scan", due: add(TODAY, 4), added: TODAY }], advice: [{ id: "w", kind: "walk", n: 45, added: TODAY }] }; persist(); render(); show("plan"); });
  r = await p.evaluate(() => [...document.querySelectorAll("#phases .card.ph")].filter(c => /Phase/.test(c.textContent)).map(c => [/HbA1c test/.test(c.textContent), /Sample scan test/.test(c.textContent)]));
  check("Plan: each test in the phase its due date falls in", JSON.stringify(r) === "[[false,false],[false,true],[false,false],[true,false]]", r);
  r = await p.evaluate(() => icsFile());
  check("calendar file: tests on their due date with alarms; walk at the doctor's minutes", /DTSTART;VALUE=DATE:\d{8}\r\nDTEND;VALUE=DATE:\d{8}\r\nSUMMARY:HbA1c test/.test(r) && /TRIGGER:-P2DT15H/.test(r) && /SUMMARY:45-min walk/.test(r), r.slice(-700));

  // ---- after an upload: "Did a doctor ask for these tests?" ----
  await reset();
  await p.evaluate(() => show("health"));
  r = await p.evaluate(async () => {
    // the upload path's banner, with a made-up report id
    const st = resetApp.getState(); st.reports = [{ id: "up1", date: TODAY, added: TODAY, lab: "T", tests: [{ key: "hb", name: "Hb", value: 11, unit: "g/dL", low: 13, high: 17 }] }];
    return ResetDoctor.askHTML("up1");
  });
  check("after an upload the app asks if a doctor asked for the tests", /Did a doctor ask for these tests\?/.test(r), r);
  await p.evaluate(html => { const d = document.createElement("div"); d.id = "tmpAsk"; d.innerHTML = html; document.getElementById("hBody").prepend(d); }, r);
  await p.click('#tmpAsk [data-dr-asked^="yes"]'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ open: !document.getElementById("v-doctor").hidden, again: ResetDoctor.askHTML("up1") }));
  check("'Yes' opens Doctor visit and the question isn't asked again", r.open && r.again === "", r);

  // ---- next visit ----
  await reset();
  await p.evaluate(() => ResetDoctor.open());
  await p.fill("#drVisit", await p.evaluate(() => add(TODAY, 2))); await p.click('[data-dr="visit"]'); await p.waitForTimeout(80);
  await p.evaluate(() => { show("today"); render(); });
  r = await p.evaluate(() => document.getElementById("offer").textContent);
  check("visit in 2 days shows on Today", /Doctor visit in 2 days/.test(r), r);

  // ---- sync merge (two phones) ----
  const src = require("fs").readFileSync(__dirname + "/../sync.js", "utf8");
  const fn = src.match(/function merge\(local, cloud\) \{[\s\S]*?\n\}/);
  if (fn) {
    const merge = new Function("return " + fn[0])();
    const a = { start: "2026-01-01", days: {}, plan: { doctor: { meds: [{ id: "1", upd: 1, name: "A" }, { id: "2", upd: 5, name: "B", removed: "2026-02-01" }], asked: ["r1"], visit: { date: "2026-03-01", upd: 9 } } } };
    const c = { start: "2026-01-01", days: {}, plan: { doctor: { meds: [{ id: "2", upd: 3, name: "B" }, { id: "3", upd: 2, name: "C" }], asked: ["r2"], visit: { date: "2026-02-01", upd: 4 } } } };
    const out = merge(a, c).plan.doctor;
    check("sync: medicines from both phones, newer edit wins", out.meds.length === 3 && out.meds.find(x => x.id === "2").removed === "2026-02-01", out.meds);
    check("sync: newer visit wins; asked from both", out.visit.date === "2026-03-01" && out.asked.length === 2, out);
  } else check("sync merge function found", false);

  check("no page errors", !errs.length, errs);
  await b.close();
  if (fail) process.exit(1);
})();
