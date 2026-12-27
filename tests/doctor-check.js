// Serve the repo (python3 -m http.server 8790) then: node tests/doctor-check.js
// Doctor visit (3.6 to 3.9): medicines, advice, tests the doctor asked for, visit records and report links, sync merge. Made-up data only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ ...devices["Pixel 7"] });
  await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
  const p = await ctx.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  let fail = 0;
  const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(62), ok ? "" : JSON.stringify(info)); };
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
  r = await p.evaluate(() => { const c = [...document.querySelectorAll("#phases .card.ph")].find(c => /Phase/.test(c.textContent) && /Course sample/.test(c.textContent)); const li = c && [...c.querySelectorAll("li")]; return li ? li.filter(l => /Course sample|Weekly sample/.test(l.textContent)).map(l => l.textContent).join(" | ") : ""; });
  check("phase line shows meal times and end date", /After breakfast, After dinner/.test(r) && /Until/.test(r) && /Every Wednesday/.test(r), r.slice(0, 200));
  r = await p.evaluate(() => icsFile());
  const until = await p.evaluate(() => icsDate(add(TODAY, 7), "2359"));
  check("calendar file: course doses until its last day", (r.match(/SUMMARY:Course sample/g) || []).length === 2 && r.includes("UNTIL=" + until), r.slice(-600));
  check("calendar file: weekly medicine on its weekday", /BYDAY=WE;UNTIL=[^\r]*\r\nSUMMARY:Weekly sample/.test(r), r.slice(-400));

  // ---- advice ----
  await reset({ start: -15 });  // Build phase: walk every day (from day 22 Sunday is a rest day, which broke these checks on Sundays and Mondays)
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
  // day 4 must be back to that day's usual plan (Sunday has no walk in the plan, so compare with the plan without advice)
  const usual = []; for (let i = 0; i < 8; i++) usual.push(await ids(i));
  await p.evaluate(() => ResetDoctor.open());
  await p.click('[data-dr="addadv"]'); await p.check('input[name=drAdv][value=rest]'); await p.fill("#drAdvDays", "3");
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = []; for (let i = 0; i < 8; i++) r.push(await ids(i));
  check("'No exercise' for 3 days: no walk today and day 3, walk back on day 4", !r[0].includes("walk") && !r[2].includes("walk") && r.slice(3).every((x, i) => x.join() === usual[i + 3].join()) && usual.slice(3).some(x => x.includes("walk")), r.map(x => x.includes("walk")));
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
  r = await p.evaluate(() => ({ open: !document.getElementById("v-doctor").hidden, again: ResetDoctor.askHTML("up1"), form: !document.getElementById("drSheet").hidden && document.querySelector('#drSheet input[name=drVRep][value="up1"]').checked }));
  check("'Yes' opens the visit form with the new report ticked; asked once", r.open && r.again === "" && r.form, r);
  await p.evaluate(() => document.querySelector('#drSheet [data-dr="close"]').click());

  // ---- 3.9: visit records link reports, what was prescribed, and the follow-up report ----
  await reset({ reports: [
    { id: "old", date: await p.evaluate(() => add(TODAY, -60)), added: await p.evaluate(() => add(TODAY, -60)), lab: "T", tests: [{ key: "hb", name: "Hb", value: 11, unit: "g/dL", low: 13, high: 17 }] },
    { id: "new", date: await p.evaluate(() => add(TODAY, -5)), added: await p.evaluate(() => add(TODAY, -5)), lab: "T", tests: [{ key: "vitd", name: "Vitamin D", value: 12, unit: "ng/mL", low: 30, high: 100 }] }] });
  await p.evaluate(() => { state.plan.doctor = { visits: [{ id: "first", date: add(TODAY, -50), doctor: "", reports: ["old"], added: add(TODAY, -50) }] }; persist(); ResetDoctor.open(); });
  await p.click('[data-dr="addvisit"]');
  await p.fill("#drVDate", await p.evaluate(() => add(TODAY, -2))); await p.dispatchEvent("#drVDate", "change");
  r = await p.evaluate(() => [...document.querySelectorAll("input[name=drVRep]")].map(c => c.value + ":" + c.checked).join());
  check("new visit ticks the reports since the visit before it", r === "new:true,old:false", r);
  await p.fill("#drVDoc", "Sample doctor"); await p.fill("#drVWhy", "Sample reason");
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  await p.click('[data-dr="addmed"]');
  r = await p.evaluate(() => document.querySelector("#drFromVis option:checked").textContent);
  check("a new medicine is linked to the latest visit by default", /Sample doctor/.test(r), r);
  await p.fill("#drName", "Sample tablet"); await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(40);
  await p.click('[data-dr="addtest"]'); await p.selectOption("#drTest", "vitd"); await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(40);
  r = await p.evaluate(() => [...document.querySelectorAll("#drBody .drvisit")].map(c => c.textContent.replace(/\s+/g, " ")));
  check("visit card: reports looked at, prescribed, tests asked", r.length >= 2 && /Sample doctor/.test(r[0]) && /Report of/.test(r[0]) && /Sample tablet/.test(r[0]) && /Vitamin D/.test(r[0]), r);
  check("the earlier visit keeps its own report", /Report of/.test(r[1]) && !/Sample tablet/.test(r[1]), r[1]);
  // the follow-up report arrives
  await p.evaluate(() => { state.reports.push({ id: "fu", date: TODAY, added: TODAY, lab: "T", tests: [{ key: "vitd", name: "Vitamin D", value: 35, unit: "ng/mL", low: 30, high: 100 }] }); save({ reports: true }); render(); ResetDoctor.render(); });
  r = await p.evaluate(() => ({ card: document.querySelector("#drBody .drvisit").textContent, seen: ResetDoctor.reportLinks("new"), fu: ResetDoctor.reportLinks("fu") }));
  check("visit shows the test done in the follow-up report", /Done in the report of/.test(r.card), r.card);
  check("report links: 'Seen at the visit' and 'Follow-up to the visit'", /^Seen at the visit on .*Sample doctor/.test(r.seen[0]) && /^Follow-up to the visit on .*: Vitamin D$/.test(r.fu[0]), r);
  await p.evaluate(() => { show("health"); HealthUI.render(); HealthUI.showSummary("fu"); });
  r = await p.evaluate(() => document.getElementById("sheetIn").textContent);
  check("report summary shows which visit it follows up", /Follow-up to the visit on/.test(r), r.slice(0, 200));
  await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());
  r = await p.evaluate(() => document.querySelector('#hBody [data-pane="tests"]').textContent);
  check("Results → Tests: each report shows its visit", /Seen at the visit on/.test(r) && /Follow-up to the visit on/.test(r), r.slice(0, 300));
  // upcoming visit: Today card with the reports to take
  await p.evaluate(() => { ResetDoctor.open(); });
  await p.click('[data-dr="addvisit"]'); await p.fill("#drVDate", await p.evaluate(() => add(TODAY, 2))); await p.dispatchEvent("#drVDate", "change");
  await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  await p.evaluate(() => { show("today"); render(); });
  r = await p.evaluate(() => document.getElementById("offer").textContent);
  check("visit in 2 days shows on Today with the reports to take", /Doctor visit in 2 days/.test(r) && /Take these reports:/.test(r) && /Report of/.test(r), r);
  // the earlier single "next visit" (3.6 to 3.8) still works and becomes a record when edited
  await reset();
  await p.evaluate(() => { state.plan.doctor = { visit: { date: add(TODAY, 1), note: "Sample note", upd: 1 } }; persist(); render(); });
  r = await p.evaluate(() => document.getElementById("offer").textContent);
  check("older saved next visit still shows", /Doctor visit tomorrow/.test(r), r);
  await p.evaluate(() => { ResetDoctor.open(); document.querySelector("[data-dr-edit]").click(); });
  await p.fill("#drVDoc", "Sample doctor"); await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = await p.evaluate(() => state.plan.doctor.visits);
  check("editing it turns it into a visit record", r && r.length === 1 && r[0].doctor === "Sample doctor" && r[0].note === "Sample note", r);

  // ---- 3.10: edit a medicine, advice or test ----
  await reset();
  await p.evaluate(() => { const y = add(TODAY, -10);
    state.plan.doctor = { visits: [{ id: "va", date: y, reports: [] }, { id: "vb", date: add(TODAY, -100), reports: [] }],
      meds: [{ id: "m1", name: "Sampletab", str: "500 mg", pat: "101", food: "after", wd: null, from: y, days: 30, added: y, visit: "va" }],
      advice: [{ id: "a1", kind: "custom", text: "Sample stretch", at: "7:00", days: 20, added: y }],
      tests: [{ id: "t1", key: "vitd", name: "", due: add(TODAY, 20), added: y }] };
    state.days[TODAY] = ["dr-m1-m"]; persist(); ResetDoctor.open(); });
  await p.click('[data-dr-ed="meds:m1"]');
  r = await p.evaluate(() => ({ t: document.getElementById("drTitle").textContent, n: drName.value, s: drStr.value, pat: drPat.value, from: drFrom.value, days: drDays.value, vis: drFromVis.value }));
  check("Edit opens the medicine form filled in", r.t === "Edit medicine" && r.n === "Sampletab" && r.s === "500 mg" && r.pat === "101" && r.days === "30" && r.vis === "va", r);
  await p.selectOption("#drPat", "100"); await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = await p.evaluate(() => { const ms = state.plan.doctor.meds, o = ms.find(m => m.id === "m1"), n = ms.find(m => m.id !== "m1");
    return { o, n, past: habits(add(TODAY, -1)).list.filter(h => h.dr === "med").map(h => h.id.split("-").pop()).join(), now: habits(TODAY).list.filter(h => h.dr === "med").map(h => h.id.split("-").pop()).join(), ticks: state.days[TODAY], nid: n && n.id }; });
  check("dose change: old one ends yesterday, new one from today, same course end and visit", r.o.removed === await p.evaluate(() => TODAY) && r.n && r.n.pat === "100" && r.n.from === r.o.from && r.n.days === 30 && r.n.visit === "va", r);
  check("the new version remembers which one it replaced (so two phones can't both add one)", r.n && r.n.replaces === "m1" && r.o.replacedBy === r.n.id, { replaces: r.n && r.n.replaces, replacedBy: r.o.replacedBy });
  check("past days keep 1-0-1, today follows 1-0-0", r.past === "m,n" && r.now === "m", r);
  check("today's tick moves to the edited medicine", r.ticks.join() === "dr-" + r.nid + "-m", r.ticks);
  // name or visit only: corrected in place
  await p.evaluate(nid => document.querySelector(`[data-dr-ed="meds:${nid}"]`).click(), r.nid);
  await p.fill("#drName", "Sampletab XR"); await p.selectOption("#drFromVis", "vb"); await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = await p.evaluate(() => state.plan.doctor.meds.filter(m => !m.removed));
  check("medicine name or visit fixed in place (added today: no new item)", r.length === 1 && r[0].name === "Sampletab XR" && r[0].visit === "vb", r);
  // advice: time change keeps the original end date
  await p.click('[data-dr-ed="advice:a1"]');
  r = await p.evaluate(() => ({ text: drText.value, at: drAt.value, days: drAdvDays.value, kind: document.querySelector("input[name=drAdv]:checked").value, custom: !drCustomBox.hidden }));
  check("Edit opens the advice form filled in", r.text === "Sample stretch" && r.at === "07:00" && r.days === "20" && r.kind === "custom" && r.custom, r);
  await p.fill("#drAt", "18:30"); await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = await p.evaluate(() => { const a = state.plan.doctor.advice, n = a.find(x => !x.removed);
    return { n, old: a.find(x => x.id === "a1"), at: habits(TODAY).list.find(h => h.t === "Sample stretch").at, past: habits(add(TODAY, -1)).list.find(h => h.t === "Sample stretch").at, last: habits(add(TODAY, 9)).list.some(h => h.t === "Sample stretch"), over: habits(add(TODAY, 10)).list.some(h => h.t === "Sample stretch") }; });
  check("advice time change: today 18:30, past days 7:00, still ends on day 20", r.old.removed && r.n.at === "18:30" && r.at === "18:30" && r.past === "7:00" && r.last && !r.over, r);
  // test: due date changed in place
  await p.click('[data-dr-ed="tests:t1"]');
  await p.fill("#drDue", await p.evaluate(() => add(TODAY, 40))); await p.click("#drSheet button[type=submit]"); await p.waitForTimeout(60);
  r = await p.evaluate(() => state.plan.doctor.tests);
  check("test due date changed in place", r.length === 1 && r[0].id === "t1" && r[0].due === await p.evaluate(() => add(TODAY, 40)), r);

  // ---- QA pass (3.11): visit history, removed visits, calendar text, Trends names ----
  await reset({ reports: [{ id: "r1", date: await p.evaluate(() => add(TODAY, -20)), added: await p.evaluate(() => add(TODAY, -20)), lab: "T", tests: [{ key: "vitd", name: "Vitamin D", value: 12, unit: "ng/mL", low: 30, high: 100 }] }] });
  await p.evaluate(() => { const y = add(TODAY, -15);
    state.plan.doctor = { visits: [{ id: "v1", date: y, reports: ["r1"], added: y }, { id: "v2", date: add(TODAY, -2), doctor: "Second", reports: [], added: add(TODAY, -2) }],
      meds: [{ id: "m1", name: "Sampletab", str: "500 mg", pat: "101", food: "after", wd: null, from: y, days: 60, added: y, visit: "v1" }],
      advice: [{ id: "a1", kind: "salt", added: y, visit: "v1" }, { id: "a2", kind: "veg", added: TODAY, visit: "v1" }],
      tests: [{ id: "t1", key: "hba1c", name: "", due: add(TODAY, 10), added: y, visit: "v1" }] };
    persist(); render(); ResetDoctor.open(); });
  // the dose changes at the second visit; salt advice stops; veg advice was a mistake (removed the day it was added)
  await p.click('[data-dr-ed="meds:m1"]'); await p.selectOption("#drPat", "100"); await p.selectOption("#drFromVis", "v2");
  await p.evaluate(() => document.querySelector("#drSheet button[type=submit]").click()); await p.waitForTimeout(60);
  for (const id of ["a1", "a2"]) { await p.click(`[data-dr-ask="advice:${id}"]`); await p.click(`[data-dr-del="advice:${id}"]`); await p.waitForTimeout(40); }
  r = await p.evaluate(() => [...document.querySelectorAll(".drvisit")].map(c => c.textContent.replace(/\s+/g, " ")));
  const v1 = r.find(x => !/Second/.test(x)) || "", v2 = r.find(x => /Second/.test(x)) || "";
  check("an earlier visit still shows the medicine it prescribed, marked when it changed", /Sampletab 500 mg \(Changed on/.test(v1), v1);
  check("an earlier visit still shows advice that later stopped, marked when it stopped", /Less salt \(Stopped on/.test(v1), v1);
  check("advice removed on the day it was added is not kept in the visit history", !/More vegetables/.test(v1), v1);
  check("the later visit shows the new dose without an end mark", /Sampletab 500 mg/.test(v2) && !/Changed on/.test(v2), v2);
  // a removed visit: editing its medicine does not move it to another visit
  await p.evaluate(() => { const d = state.plan.doctor; d.visits.find(v => v.id === "v2").removed = TODAY; persist(); render(); ResetDoctor.open(); });
  const nid = await p.evaluate(() => state.plan.doctor.meds.find(m => !m.removed).id);
  await p.click(`[data-dr-ed="meds:${nid}"]`);
  r = await p.evaluate(() => document.getElementById("drFromVis").value);
  check("editing an item whose visit was removed offers 'No visit recorded', not another visit", r === "", r);
  await p.evaluate(() => document.querySelector('#drSheet [data-dr="close"]').click());
  // Trends: the version before a change has its own name
  r = await p.evaluate(() => [ResetDoctor.name("dr-m1-m"), ResetDoctor.name(state.plan.doctor.meds.find(m => !m.removed).id ? "dr-" + state.plan.doctor.meds.find(m => !m.removed).id + "-m" : "")]);
  check("Trends names the medicine before a change with its last day", /^Sampletab 500 mg \(Until /.test(r[0]) && r[1] === "Sampletab 500 mg", r);
  // calendar: commas, semicolons and backslashes in your own text are escaped
  await p.evaluate(() => { state.plan.doctor.advice.push({ id: "a9", kind: "custom", text: "Stretch, rest; back\\slash", at: "9:00", added: TODAY }); persist(); });
  r = await p.evaluate(() => icsFile().split(/\r?\n/).find(l => l.startsWith("SUMMARY:Stretch")));
  check("calendar file escapes commas, semicolons and backslashes in your text", r === "SUMMARY:Stretch\\, rest\\; back\\\\slash", r);

  // ---- gaps closed (Dec 2026) ----
  await reset({ doctor: { meds: [{ id: "f", name: "Future sample", str: "", pat: "101", food: "after", wd: null, from: "2000-01-01", days: 5, added: "2000-01-01" }] } });
  r = await p.evaluate(() => { const m = state.plan.doctor.meds[0]; m.from = add(TODAY, 3); m.added = TODAY; persist(); render(); ResetDoctor.open();
    return { days: [0, 2, 3, 7, 8].map(i => habits(add(TODAY, i)).list.filter(h => h.med).length), list: document.getElementById("drBody").textContent }; });
  check("medicine starting in 3 days: none before, both doses for its 5 days, none after", r.days.join() === "0,0,2,2,0", r.days);
  check("medicine starting later: the list shows when it starts", /Future sample[\s\S]*Starts /.test(r.list), r.list.slice(0, 300));
  await reset({ doctor: { tests: [{ id: "q", key: null, name: "Sample scan", due: "2000-01-01", added: "2000-01-01" }] } });
  r = await p.evaluate(() => { const t = state.plan.doctor.tests[0]; t.due = add(TODAY, 3); t.added = TODAY; persist(); render(); show("today"); render();
    const before = /Sample scan/.test(document.getElementById("offer").textContent); ResetDoctor.open(); const btn = !!document.querySelector('[data-dr-done="q"]');
    document.querySelector('[data-dr-done="q"]').click(); show("today"); render();
    return { before, btn, done: state.plan.doctor.tests[0].done, after: /Sample scan/.test(document.getElementById("offer").textContent), again: !!document.querySelector('[data-dr-done="q"]') }; });
  check("a test not in the app's list has a Done button; ticking it marks it done today", r.btn && r.done === (await p.evaluate(() => TODAY)) && !r.again, r);
  check("... and it leaves Today", r.before && !r.after, r);
  await reset();
  r = await p.evaluate(() => { state.reports = [{ id: "up2", date: TODAY, added: TODAY, lab: "T", tests: [{ key: "hb", name: "Hb", value: 11, unit: "g/dL", low: 13, high: 17 }] }]; persist(); render(); show("health"); HealthUI.render();
    const box = document.createElement("div"); box.innerHTML = ResetDoctor.askHTML("up2"); document.body.appendChild(box); box.querySelector('[data-dr-asked="no:up2"]').click(); box.remove();
    const D = state.plan.doctor || {}; return { asked: D.asked || [], again: ResetDoctor.askHTML("up2"), visits: (D.visits || []).length, form: !document.getElementById("drSheet").hidden }; });
  check("'No, my own tests': not asked again, no visit added, no form opened", r.asked.includes("up2") && !r.again && !r.visits && !r.form, r);
  await reset({ reports: [{ id: "r1", date: "2000-01-01", added: "2000-01-01", lab: "T", tests: [{ key: "hb", name: "Hb", value: 11, unit: "g/dL", low: 13, high: 17 }] }],
    doctor: { visits: [{ id: "v1", date: "2000-01-02", doctor: "Sample doctor", why: "", note: "", reports: ["r1"], added: "2000-01-02", upd: 1 }] } });
  r = await p.evaluate(() => { const v = state.plan.doctor.visits[0], rp = state.reports[0]; rp.date = rp.added = add(TODAY, -10); v.date = v.added = add(TODAY, -5);
    persist(); render(); show("health"); HealthUI.render();
    document.querySelector('#hBody [data-del="r1"]').click(); document.querySelector('#hBody [data-del-yes="r1"]').click();
    ResetDoctor.open(); const t = document.getElementById("drBody").textContent;
    return { reports: state.reports.length, visit: /Sample doctor/.test(t), broken: /undefined|null|NaN|Invalid Date/.test(t), repLine: /Report of/.test(t) }; });
  check("deleting a report a visit looked at: the visit stays, with no broken report line", r.reports === 0 && r.visit && !r.broken && !r.repLine, r);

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
    a.plan.doctor.visits = [{ id: "v1", upd: 2, date: "2026-03-01" }]; c.plan.doctor.visits = [{ id: "v2", upd: 1, date: "2026-02-01" }, { id: "v1", upd: 1, date: "2026-02-28" }];
    const v = merge(a, c).plan.doctor.visits;
    check("sync: visit records from both phones, newer edit wins", v.length === 2 && v.find(x => x.id === "v1").date === "2026-03-01", v);
    // the same medicine changed on two phones on the same day, before they synced
    const d = "2026-12-23";
    const p1 = { start: "2026-01-01", days: {}, plan: { doctor: { meds: [{ id: "m1", pat: "101", added: "2026-12-01", removed: d, replacedBy: "m2", upd: 10 }, { id: "m2", pat: "100", added: d, replaces: "m1", upd: 10 }] } } };
    const p2 = { start: "2026-01-01", days: {}, plan: { doctor: { meds: [{ id: "m1", pat: "101", added: "2026-12-01", removed: d, replacedBy: "m3", upd: 12 }, { id: "m3", pat: "001", added: d, replaces: "m1", upd: 12 }] } } };
    for (const [x, y] of [[p1, p2], [p2, p1]]) {
      const ms = merge(x, y).plan.doctor.meds, live = ms.filter(m => !m.removed || m.removed > d);
      check("sync: one medicine changed on two phones the same day: only the newer change counts" + (x === p2 ? " (either phone first)" : ""), live.length === 1 && live[0].id === "m3" && ms.find(m => m.id === "m2").removed === "2026-12-23", ms);
    }
    a.plan.doctor.future = { x: 1 };
    check("sync keeps doctor data from a newer app version it doesn't know", JSON.stringify(merge(a, c).plan.doctor.future) === '{"x":1}', merge(a, c).plan.doctor);
  } else check("sync merge function found", false);

  check("no page errors", !errs.length, errs);
  await b.close();
  if (fail) process.exit(1);
})();
