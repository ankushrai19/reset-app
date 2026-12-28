// Serve the repo (python3 -m http.server 8790) then: node tests/safety-check.js
// Safety notes, focus habits, repeat week, weight and waist, calendar reminders. Made-up data only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ ...devices["Pixel 7"] }), _i = await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}")), p = await ctx.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(400);
  let fail = 0;
  const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(60), ok ? "" : JSON.stringify(info)); };
  // fresh start each scenario: day 1 = start, no reports, no profile
  const reset = (o = {}) => p.evaluate(o => {
    state = shape({ start: o.start ? add(TODAY, o.start) : TODAY, reports: o.reports || [], profile: o.profile || {}, plan: { focusFrom: o.focusFrom ? add(TODAY, o.focusFrom) : add(TODAY, -100) } });
    view = TODAY; persist(); render(); show("today");
  }, o);
  const rep = (rows) => [{ id: "r", date: "2026-01-01", added: "2026-01-01", lab: "T", tests: rows.map(([k, v, lo, hi]) => ({ key: k, name: k, value: v, unit: "", low: lo ?? null, high: hi ?? null })) }];

  // ---- focus habits ----
  await reset();
  let r = await p.evaluate(() => ({ focus: [...habits(TODAY).focus].sort().join(), ring: document.getElementById("ringTxt").textContent, opt: document.querySelectorAll("#optList .item").length }));
  check("no report, day 1: focus is walk, water, sleep", r.focus === "sleep,walk,water", r);
  check("ring counts focus habits (0/3)", r.ring === "0/3", r);
  check("other habits are listed as optional", r.opt >= 2, r);
  r = await p.evaluate(() => { state.days[TODAY] = ["walk", "water"]; return Math.round(score(TODAY) * 100); });
  check("2 of 3 focus habits = 67% (optional ones don't count)", r === 67, r);
  r = await p.evaluate(() => { state.days[TODAY] = ["walk", "water", "sleep"]; return Math.round(score(TODAY) * 100); });
  check("all 3 focus habits = 100%", r === 100, r);
  await reset({ focusFrom: 5 });
  r = await p.evaluate(() => { state.days[TODAY] = ["walk", "water", "sleep"]; return { s: Math.round(score(TODAY) * 100), n: habits(TODAY).list.length }; });
  check("days before focus scoring keep the old rule (all habits)", r.s === Math.round(3 / r.n * 100), r);
  await reset({ reports: rep([["vitd", 12, 30, 100], ["hba1c", 6.1, null, 5.7], ["hdl", 35, 40, 60], ["tg", 190, null, 150]]), start: -15 });  // Build phase: walk every day (from day 22 Sunday is a rest day)
  r = await p.evaluate(() => { const h = habits(TODAY); return { n: h.focus.size, ids: [...h.focus] }; });
  check("with report problems: 3 to 5 focus habits, report-linked first", r.n >= 3 && r.n <= 5 && r.ids.includes("walk"), r);

  // ---- pregnancy pause ----
  await reset({ reports: rep([["vitd", 12, 30, 100]]), profile: { sex: "f", preg: "yes" }, start: -30 });
  r = await p.evaluate(() => ({ ids: habits(TODAY).list.map(h => h.id), today: document.getElementById("safety").textContent, results: document.getElementById("hSafety").textContent, plan: document.getElementById("phases").textContent }));
  check("pregnancy: only gentle basics (water, walk, sleep)", r.ids.every(i => ["water", "walk", "sleep"].includes(i)) && r.ids.length > 0, r.ids);
  check("pregnancy: note on Today, Results and Plan", /pregnancy/i.test(r.today) && /pregnancy/i.test(r.results) && /pregnancy/i.test(r.plan));
  await reset({ profile: { sex: "m", preg: "yes" } });
  r = await p.evaluate(() => habits(TODAY).list.length);
  check("pregnancy answer is ignored unless sex is female", r > 3, r);

  // ---- diabetes ----
  await reset({ profile: { diab: "yes" } });
  r = await p.evaluate(() => document.getElementById("safety").textContent);
  check("diabetes medicines: doctor note with low-sugar signs", /medicines for diabetes/.test(r) && /shaking/.test(r), r);
  await p.click('#safety [data-ack="diab"]'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ t: document.getElementById("safety").textContent, ack: state.plan.ack }));
  check("'I've talked to my doctor' hides the note", !/medicines for diabetes/.test(r.t) && r.ack && r.ack.diab, r);
  await reset({ reports: rep([["hba1c", 7.1, null, 5.7]]) });
  r = await p.evaluate(() => document.getElementById("safety").textContent);
  check("HbA1c 7.1 without medicines: 'see your doctor' note", /diabetes range/.test(r), r);
  await reset({ reports: rep([["hba1c", 6.0, null, 5.7]]) });
  r = await p.evaluate(() => document.getElementById("safety").textContent);
  check("HbA1c 6.0 (prediabetes): no diabetes note", !/diabetes range/.test(r), r);

  // ---- adults only ----
  await reset({ profile: { age: 16 } });
  r = await p.evaluate(() => document.getElementById("safety").textContent);
  check("age 16: 'made for adults' note", /adults/.test(r), r);

  // ---- kidney: protein as the doctor advises ----
  await reset({ reports: rep([["egfr", 52, 90, null]]), start: -12 });
  r = await p.evaluate(() => ({ t: (habits(TODAY).list.find(h => h.id === "protein") || {}).t, plan: document.getElementById("phases").textContent }));
  check("low eGFR: protein habit becomes 'as your doctor advises'", r.t === "Protein as your doctor advises", r.t);
  check("low eGFR: Plan shows the same", /Protein as your doctor advises/.test(r.plan));
  await reset({ reports: rep([["egfr", 104, 90, null]]), start: -12 });
  r = await p.evaluate(() => (habits(TODAY).list.find(h => h.id === "protein") || {}).t);
  check("normal eGFR: protein habit unchanged", r === "Protein at breakfast", r);

  // ---- repeat a week ----
  await reset({ start: -8 });
  r = await p.evaluate(() => ({ offer: document.getElementById("offer").textContent, n: dayN(TODAY) }));
  check("week 1 under 60%: offer to repeat it on day 2 of week 2", /Repeat last week/.test(r.offer) && r.n === 9, r);
  await p.click('#offer [data-week="repeat"]'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ n: dayN(TODAY), past: [0, 3, 6].map(i => dayN(add(state.start, i))), len: calLen(), offer: document.getElementById("offer").textContent, cells: document.querySelectorAll("#grid .cell").length }));
  check("after repeat: today is plan day 2 again", r.n === 2, r);
  check("after repeat: past days keep their numbers (1, 4, 7)", r.past.join() === "1,4,7", r.past);
  check("after repeat: plan is one week longer (91 days)", r.len === 91 && r.cells === 91, r);
  check("after repeat: offer is gone", !r.offer, r.offer);
  await reset({ start: -8 });
  await p.evaluate(() => { for (let i = 0; i < 7; i++) state.days[add(state.start, i)] = habits(add(state.start, i)).list.map(h => h.id); persist(); render(); });
  r = await p.evaluate(() => document.getElementById("offer").textContent);
  check("good week: no offer", !r, r);
  await reset({ start: -12 });
  r = await p.evaluate(() => document.getElementById("offer").textContent);
  check("no offer after the first 3 days of a week", !r, r);

  // ---- weight and waist ----
  await reset();
  await p.evaluate(() => openBody(TODAY)); await p.fill("#bodyW", "82.4"); await p.fill("#bodyWaist", "94"); await p.click('#bodyForm [type="submit"]'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ b: state.body[TODAY], w: state.profile.weight, open: !document.getElementById("bodySheet").hidden }));
  check("weight and waist saved, profile weight updated", r.b && r.b.w === 82.4 && r.b.waist === 94 && r.w === 82.4 && !r.open, r);
  await p.evaluate(() => { state.body[add(TODAY, -14)] = { w: 84, waist: 96 }; state.profile.sex = "m"; persist(); render(); show("trends"); });
  r = await p.evaluate(() => document.getElementById("charts").textContent);
  check("Trends: weight and waist graph with change and target", /Weight 82.4 kg \(-1.6 kg since/.test(r) && /Target under 90 cm/.test(r), r.slice(0, 200));
  await p.evaluate(() => openBody(TODAY)); await p.fill("#bodyW", "500"); await p.click('#bodyForm [type="submit"]'); await p.waitForTimeout(50);
  r = await p.evaluate(() => ({ b: state.body[TODAY], open: !document.getElementById("bodySheet").hidden }));
  check("impossible weight is rejected", r.b.w === 82.4 && r.open, r);
  await p.evaluate(() => { document.getElementById("bodySheet").hidden = true; });
  await reset({ start: -50 });
  await p.evaluate(() => { const sun = [...Array(7)].map((_, i) => add(TODAY, -i)).find(d => parse(d).getDay() === 0); view = sun; renderToday(); });
  await p.evaluate(() => document.querySelector('#list .item[data-id="weigh"], #optList .item[data-id="weigh"]').click()); await p.waitForTimeout(80);
  r = await p.evaluate(() => !document.getElementById("bodySheet").hidden);
  check("ticking the weekly weigh-in asks for the numbers", r);
  await p.evaluate(() => { document.getElementById("bodySheet").hidden = true; });

  // ---- calendar reminders ----
  await reset({ start: -50 });
  r = await p.evaluate(() => { const f = icsFile(), n = habits(TODAY).list.length; return { ev: (f.match(/BEGIN:VEVENT/g) || []).length, alarm: (f.match(/TRIGGER:PT0M/g) || []).length, weekly: /RRULE:FREQ=WEEKLY;BYDAY=/.test(f), until: /UNTIL=\d{8}T235900/.test(f), crlf: f.includes("\r\n"), all: calHabits().length }; });
  check("calendar file: one event with a reminder per habit", r.ev === r.all && r.alarm === r.all && r.ev >= 8, r);
  check("calendar file: weekday habits weekly, ends with the phase", r.weekly && r.until && r.crlf, r);

  // ---- sources ----
  await reset({ reports: rep([["vitd", 12, 30, 100], ["hdl", 35, 40, 60], ["hb", 11, null, null]]), start: -30 });
  r = await p.evaluate(() => { const R = ResetRules, ids = new Set(); PHASES.forEach(ph => ph.habits.forEach(h => ids.add(h.id))); Object.keys(R.EXTRA).forEach(i => ids.add(i));
    const missing = [...ids].filter(i => i !== "meds" && !R.refsFor(i).length);
    const badUrl = [...Object.values(R.REF), ...Object.keys(R.CATALOG).flatMap(k => R.testRefs(k))].filter(x => !/^https:\/\//.test(x.url));
    const noTest = Object.keys(R.CATALOG).filter(k => !R.testRefs(k).length);
    show("plan"); const li = document.querySelectorAll("#phases li"), withSrc = [...li].filter(l => l.querySelector(".srcs")).length;
    return { missing, badUrl: badUrl.length, noTest, li: li.length, withSrc }; });
  check("every habit has a source (supplements: your prescription)", !r.missing.length, r.missing);
  check("every test has a source page, all links https", !r.noTest.length && !r.badUrl, r);
  check("Plan shows a source line under every habit", r.li > 0 && r.li === r.withSrc, r);
  r = await p.evaluate(() => { HealthUI.openPanel("hb"); const el = document.querySelector("#panelIn .srcs"); return el ? el.textContent : ""; });
  check("result panel shows its sources (haemoglobin: MedlinePlus + WHO)", /WHO/.test(r) && /MedlinePlus/.test(r), r);
  await p.evaluate(() => { document.querySelector(".pclose") && document.querySelector("[data-x=pclose]").click(); show("settings"); });
  r = await p.evaluate(() => ({ n: document.querySelectorAll("#srcList a").length, sum: document.getElementById("srcSum").textContent, disc: document.getElementById("aboutCard").textContent }));
  check("Settings lists all sources and the disclaimer", r.n >= 25 && /All sources \(\d+\)/.test(r.sum) && /not .*replace your doctor|does not replace your doctor/.test(r.disc), r);

  // ---- body map (3.5) ----
  await p.evaluate(() => { show("health"); HealthUI.showPane("ov"); });
  r = await p.evaluate(() => {
    const card = document.getElementById("bmCard"); if (!card) return { card: false };
    const pins = [...card.querySelectorAll(".bmpin")].map(b => b.className), L = ResetRules.latest(state.reports);
    const hdl = BodyMap.sysState(BodyMap.SYS.find(s => s.id === "heart"), L);
    return { card: true, pins: pins.length, note: /not a scan/.test(card.textContent), heart: hdl.st, heartPin: card.querySelector('[data-bm="heart"]').className };
  });
  check("body map: 7 organ pins, illustration note, colours follow results", r.card && r.pins === 7 && r.note && r.heartPin.includes("s-" + (r.heart === "maint" ? "ok" : r.heart)), r);
  r = await p.evaluate(() => { document.querySelector('#bmCard [data-bm="tour"]').click(); const n = document.querySelectorAll("#bmTour .bmprog span").length; BodyMap.close(); BodyMap.open(true); const t = document.getElementById("bmTour").innerText, q = [...document.querySelectorAll("#bmTour .bmqs li")].map(x => x.textContent).join(" | "); BodyMap.close(); return { n, t, q, closed: document.getElementById("bmTour").hidden }; });
  check("body map tour: stops, doctor questions, no medicine advice", r.n >= 2 && /Questions for your doctor/.test(r.t) && /only your doctor can advise on medicines/.test(r.t) && r.q.length > 0 && !/\b(take|start|stop|dose|tablet|medicine|supplement|injection)/i.test(r.q) && r.closed, r);

  // ---- body map card shows only what to look at (3.48) ----
  {
    const RR = rows => ({ id: "bm", date: "2026-02-01", added: "2026-02-01", lab: "T", tests: rows.map(([k, v, lo, hi]) => ({ key: k, name: k, value: v, unit: "", low: lo, high: hi })) });
    await reset({ reports: [RR([["hb", 11, 13, 17], ["rbc", 4.8, 4.5, 5.5], ["wbc", 7, 4, 10], ["plt", 250, 150, 410], ["mcv", 88, 83, 101], ["tsh", 2, 0.4, 4.5], ["tg", 210, 0, 150], ["ldl", 90, 0, 100]])] });
    const sysOf = id => p.evaluate(id => { show("health"); HealthUI.showPane("ov"); document.querySelector(`#bmCard [data-bm="${id}"]`).click();
      const c = document.querySelector("#bmCard .bmsel"); return { h: c.querySelector("h3").textContent, line: c.querySelector(".bmselh .note").textContent, rows: [...c.querySelectorAll(".rrow")].map(x => x.dataset.m), all: (c.querySelector('[data-bm="all"]') || {}).textContent || null, text: c.textContent }; }, id);
    let b = await sysOf("blood");
    check("body map: tapping Blood (haemoglobin 11 low, 4 others in range) shows '1 to look at, 4 in range', only the haemoglobin row and 'See all 5 in All results'",
      b.line === "1 to look at, 4 in range" && JSON.stringify(b.rows) === '["hb"]' && b.all === "See all 5 in All results", b);
    b = await sysOf("heart");
    check("body map: Heart with triglycerides high and LDL in range shows '1 to look at, 1 in range' and only the triglycerides row", b.line === "1 to look at, 1 in range" && JSON.stringify(b.rows) === '["tg"]' && b.all === "See all 2 in All results", b);
    b = await sysOf("thyroid");
    check("body map: Thyroid with only TSH in range shows 'In range', no rows, and 'See it in All results'", b.line === "In range" && !b.rows.length && b.all === "See it in All results", b);
    b = await sysOf("bones");
    check("body map: an untested system (Bones and muscles) names the tests to ask about and has no 'See all' button", b.line === "Not tested yet" && /None of your reports has these tests/.test(b.text) && b.all === null, b);
    const go = await p.evaluate(() => { show("health"); HealthUI.showPane("ov"); document.querySelector('#bmCard [data-bm="blood"]').click(); document.querySelector('#bmCard [data-bm="all"]').click();
      const v = d => !document.querySelector(`#hBody [data-pane="${d}"]`).hidden; return { all: v("all"), ov: v("ov"), tab: document.querySelector('#hSeg [data-pane="all"]').getAttribute("aria-selected"), hb: !!document.querySelector('#hBody [data-pane="all"] [data-m="hb"]') }; });
    check("body map: 'See all' opens Results → All results (the tab is selected and haemoglobin is listed)", go.all && !go.ov && go.tab === "true" && go.hb, go);
    // 3.49: All results opened from the body map shows only that system, with a bar to show everything
    const vis = () => p.evaluate(() => { const box = document.querySelector('#hBody [data-pane="all"]'), bar = box.querySelector(".fbar");
      return { bar: bar ? bar.querySelector("span").textContent : null, rows: [...box.querySelectorAll(".rrow[data-m]")].filter(r => !r.hidden).map(r => r.dataset.m).sort(),
        groups: [...box.querySelectorAll(":scope > details.rgroup")].filter(g => !g.hidden).map(g => g.querySelector("summary .eyebrow").textContent + " " + g.querySelector("summary .note").textContent + (g.open ? " open" : " closed")) }; });
    let f = await vis();
    check("body map: 'See all 5' from Blood shows only the 5 blood results on All results, each group open with its own count, and a bar 'Showing Blood, iron and B12: 5 results'",
      f.bar === "Showing Blood, iron and B12: 5 results" && JSON.stringify(f.rows) === '["hb","mcv","plt","rbc","wbc"]' && JSON.stringify(f.groups) === '["Needs attention 1 open","Normal 4 open"]', f);
    await p.evaluate(() => document.querySelector("#hBody [data-fclear]").click());
    f = await vis();
    check("body map: 'Show all results' brings back every result (8), the usual counts, Normal closed again and no bar", f.bar === null && f.rows.length === 8 && JSON.stringify(f.groups) === '["Needs attention 2 open","Normal 6 closed"]', f);
    await p.evaluate(() => { HealthUI.showPane("ov"); document.querySelector('#bmCard [data-bm="heart"]').click(); document.querySelector('#bmCard [data-bm="all"]').click(); document.querySelector('#hSeg [data-pane="ov"]').click(); document.querySelector('#hSeg [data-pane="all"]').click(); });
    f = await vis();
    check("body map: switching tabs (Overview, then All results) clears the body-system filter", f.bar === null && f.rows.length === 8 && JSON.stringify(f.groups) === '["Needs attention 2 open","Normal 6 closed"]', f);
    await reset({ reports: [RR([["alt", 60, 0, 50], ["ggt", 63, 0, 60], ["ast", 30, 0, 40], ["alb", 4.5, 3.5, 5], ["ibili", 0.5, null, null]])] });
    b = await sysOf("liver");
    check("body map: Liver with 2 high, 2 in range and indirect bilirubin with no range shows '2 to look at, 2 in range, 1 with no range' (a result with no range isn't counted as in range)",
      b.line === "2 to look at, 2 in range, 1 with no range" && JSON.stringify(b.rows) === '["alt","ggt"]' && b.all === "See all 5 in All results", b);
    await reset({ reports: [RR([["ast", 30, 0, 40], ["ibili", 0.5, null, null]])] });
    b = await sysOf("liver");
    check("body map: Liver with AST in range and one result with no range shows '1 in range, 1 with no range', not 'All 2 in range'", b.line === "1 in range, 1 with no range", b);
  }

  // ---- one "Questions for your doctor" list (3.14; it replaced "Tests to ask your doctor about") ----
  const R2 = (id, date, rows) => ({ id, date, added: date, lab: "T", tests: rows.map(([k, v, lo, hi]) => ({ key: k, name: k, value: v, unit: "", low: lo ?? null, high: hi ?? null })) });
  const qsOf = sel => [...document.querySelectorAll(sel + " .bmqs li")].map(x => x.textContent);
  await reset({ reports: [R2("a", "2026-01-01", [["vitd", 12, 30, 100], ["glucose", 130, 70, 100], ["hdl", 35, 40, null]]), R2("b", "2026-03-01", [["vitd", 40, 30, 100], ["glucose", 125, 70, 100]])] });
  r = await p.evaluate(qsOf => { show("health"); HealthUI.showPane("ov"); const ov = eval(qsOf)("#v-health .qcard"), page = document.getElementById("v-health").innerText;
    BodyMap.open(true); const tour = eval(qsOf)("#bmTour"); BodyMap.close(); return { ov, tour, page }; }, qsOf.toString());
  check("Results → Overview has 'Questions for your doctor', the same list in the same order as the body map tour", r.ov.length > 0 && JSON.stringify(r.ov) === JSON.stringify(r.tour), r);
  check("'Tests to ask your doctor about' is gone from Results", !/Tests to ask your doctor about/.test(r.page), "");
  const once = await p.evaluate(() => ({ btn: !!document.querySelector('#bmCard [data-bm="qs"]'), n: [...document.querySelectorAll("#v-health button, #v-health summary b")].filter(e => /Questions for your doctor/.test(e.textContent)).length, tour: !!document.querySelector('#bmCard [data-bm="tour"]') }));
  check("Results shows 'Questions for your doctor' once (the card), not also as a body map button", !once.btn && once.n === 1 && once.tour, once);
  check("questions: out of range asks the cause, back in range asks when to test again", r.ov.some(q => /^My Fasting glucose result was 125 mg\/dL/.test(q)) && r.ov.some(q => /^My Vitamin D.* is back in range/.test(q)), r.ov);
  check("glucose high without an HbA1c result: asks about HbA1c", r.ov.includes("Do I need these tests too: HbA1c?"), r.ov);
  check("no question suggests a medicine or a dose", !r.ov.some(q => /\b(take|start|stop|dose|tablet|medicine|supplement|injection)/i.test(q)), r.ov);
  await reset({ reports: [R2("a", "2026-01-01", [["glucose", 130, 70, 100], ["hba1c", 5.9, null, 5.7], ["iron", 40, 60, 170], ["ferritin", 50, 30, 300]])] });
  r = await p.evaluate(qsOf => { show("health"); HealthUI.showPane("ov"); const ov = eval(qsOf)("#v-health .qcard"); BodyMap.open(true); const tour = eval(qsOf)("#bmTour"); BodyMap.close();
    HealthUI.showSummary("a"); const sum = eval(qsOf)("#sheet .qcard"), st = document.getElementById("sheetIn").innerText; document.querySelector('#sheet [data-x="close"]').click(); return { ov, tour, sum, st }; }, qsOf.toString());
  check("a test already on your reports (HbA1c, Ferritin) is not suggested again: Results, tour and Summary", [r.ov, r.tour, r.sum].every(l => l.length && !l.some(q => /these tests too: .*(HbA1c|Ferritin)/.test(q))), r);
  check("report Summary has the same questions, open, with no 'Tests to ask' card", JSON.stringify(r.sum) === JSON.stringify(r.ov) && !/Tests to ask your doctor about/.test(r.st), r);
  await reset({ reports: [R2("a", "2026-01-01", [["vitd", 12, 30, 100]]), R2("b", "2026-03-01", [["vitd", 40, 30, 100], ["glucose", 130, 70, 100]])] });
  r = await p.evaluate(qsOf => { HealthUI.showSummary("a"); const a = eval(qsOf)("#sheet .qcard"); document.querySelector('#sheet [data-x="close"]').click(); return a; }, qsOf.toString());
  check("an older report's Summary asks about its own results only", r.length && r.every(q => !/glucose/i.test(q)) && r.some(q => /Vitamin D/.test(q)), r);
  await reset({ reports: [R2("a", "2026-01-01", [["vitd", 40, 30, 100], ["glucose", 90, 70, 100]])] });
  r = await p.evaluate(() => { show("health"); HealthUI.showPane("ov"); return !!document.querySelector("#v-health .qcard"); });
  check("all results in range, never out before: no questions card", !r, r);
  await reset({ reports: [R2("a", "2026-01-01", [["vitd", 12, 30, 100]])] });
  r = await p.evaluate(async () => { let sent = null; navigator.share = async o => { sent = o.text; }; show("health"); HealthUI.showPane("ov");
    const d = document.querySelector("#v-health .qcard"); d.open = true; d.querySelector("[data-qs-share]").click(); await new Promise(f => setTimeout(f, 50)); return sent; });
  check("Share list sends the title and the numbered questions", /^Questions for your doctor\n\n1\. My Vitamin D/.test(r || ""), r);

  // ---- gaps closed (Dec 2026) ----
  await reset({ reports: rep([["vitd", 12, 30, 100]]), profile: { sex: "f", preg: "yes" }, start: -15 });  // Build phase: walk every day (from day 22 Sunday is a rest day)
  r = await p.evaluate(() => { const before = habits(TODAY).list.length; state.profile.preg = ""; persist(); render(); return { before, after: habits(TODAY).list.length, ids: habits(TODAY).list.map(h => h.id), note: document.getElementById("safety").textContent }; });
  check("pregnancy answer turned off: the full plan and report habits come back", r.before === 3 && r.after > 3 && r.ids.includes("sun") && !/pregnancy/i.test(r.note), r);
  await reset({ reports: rep([["glucose", 130, 70, 100]]) });
  r = await p.evaluate(() => document.getElementById("safety").textContent);
  check("fasting glucose 130 without medicines: 'see your doctor' note", /diabetes range/.test(r), r);
  await reset({ reports: rep([["glucose", 118, 70, 100]]) });
  r = await p.evaluate(() => document.getElementById("safety").textContent);
  check("fasting glucose 118 (prediabetes): no diabetes note", !/diabetes range/.test(r), r);
  await reset({ profile: { age: 18 } });
  r = await p.evaluate(() => document.getElementById("safety").textContent);
  check("age exactly 18: no 'made for adults' note", !/adults/.test(r), r);
  await reset({ reports: rep([["creatinine", 1.6, 0.7, 1.2], ["egfr", 95, 90, null]]), start: -12 });
  r = await p.evaluate(() => (habits(TODAY).list.find(h => h.id === "protein") || {}).t);
  check("high creatinine with normal eGFR: protein 'as your doctor advises'", r === "Protein as your doctor advises", r);
  await reset({ start: -36 });
  r = await p.evaluate(() => { state.plan.repeats = [7, 14, 21, 28].map(i => add(state.start, i)); persist(); render(); return { offer: document.getElementById("offer").textContent, len: calLen() }; });
  check("after 4 repeats no fifth repeat is offered", !r.offer && r.len === 84 + 28, r);
  await reset({ start: -8 });
  await p.click('#offer [data-week="keep"]'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ offer: document.getElementById("offer").textContent, asked: state.plan.asked || [], reps: state.plan.repeats || [], n: dayN(TODAY) }));
  check("'Keep going': offer closes, isn't asked again that week, plan unchanged", !r.offer && r.asked.length === 1 && !r.reps.length && r.n === 9, r);
  await p.evaluate(() => { render(); });
  r = await p.evaluate(() => document.getElementById("offer").textContent);
  check("... and stays closed after the screen redraws", !r, r);
  await reset({ profile: { sex: "f" } });
  r = await p.evaluate(() => { state.body = { [TODAY]: { w: 60, waist: 84 }, [add(TODAY, -7)]: { w: 61, waist: 85 } }; persist(); render(); show("trends"); return document.getElementById("charts").textContent; });
  check("Trends: waist target for women is under 80 cm", /Target under 80 cm/.test(r) && !/Target under 90 cm/.test(r), (r.match(/Target[^.]{0,30}/) || [""])[0]);
  await reset({ start: -50 });
  r = await p.evaluate(() => { show("settings"); renderCal(); const links = [...document.querySelectorAll("#calList a")].map(a => a.href), n = calHabits().length;
    return { n, links: links.length, ok: links.filter(u => /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=[^&]+&dates=\d{8}T\d{6}\/\d{8}T\d{6}&recur=RRULE%3AFREQ%3D(DAILY|WEEKLY)/.test(u) && /UNTIL%3D\d{8}/.test(u)).length, first: links[0] }; });
  check("'Add to Google Calendar': a link per habit with time, repeat and end date", r.n >= 8 && r.links >= r.n && r.ok >= r.n, r);

  // ---- 3.28: "This week's focus" card on Today ----
  {
    const wf = () => p.evaluate(() => { const e = document.getElementById("weekFocus"); return { shown: !e.hidden, text: e.innerText.replace(/\s+/g, " ") }; });
    await reset({ start: -9 });
    r = await wf(); check("no report: no 'This week's focus' card", !r.shown, r);
    await reset({ start: -9, reports: [{ id: "r", date: add0(-20), added: add0(-20), lab: "T", tests: [{ key: "hba1c", name: "HbA1c", value: 6.1, unit: "%", low: null, high: 5.7 }, { key: "vitd", name: "D", value: 14, unit: "ng/mL", low: 30, high: 100 }] }] });
    r = await wf();
    const top = await p.evaluate(() => { const { list, focus } = habits(TODAY), rk = h => (PRI.indexOf(h.id) + 1) || 99; const h = list.filter(x => focus.has(x.id) && !x.med && x.pk && !x.maint).sort((a, b) => rk(a) - rk(b))[0]; return h && h.t; });
    const k = await p.evaluate(() => { const k = Math.floor(diff(state.start, TODAY) / 7); let of = 0; for (let i = 0; i < 7; i++) { const d = add(state.start, k * 7 + i); if (d > TODAY) break; of++; } return of; });
    check("HbA1c 6.1 and vitamin D 14: Today names one habit for the week, the first one the report asks for, with the reason from the report", r.shown && top && r.text.includes(top) && /HbA1c was 6.1/.test(r.text), { r, top });
    check(`it counts this plan week's days so far: 'Done on 0 of ${k} days this week'`, r.text.includes(`Done on 0 of ${k} days this week`), r.text);
    const id = await p.evaluate(() => { const { list, focus } = habits(TODAY), rk = h => (PRI.indexOf(h.id) + 1) || 99; return list.filter(x => focus.has(x.id) && !x.med && x.pk && !x.maint).sort((a, b) => rk(a) - rk(b))[0].id; });
    await p.evaluate(id => { state.days[TODAY] = [id]; state.days[add(TODAY, -1)] = [id]; persist(); render(); }, id);
    r = await wf(); check(`ticking it today and yesterday: 'Done on 2 of ${k} days this week'`, r.text.includes(`Done on 2 of ${k} days this week`), r.text);
    await p.evaluate(() => { view = add(TODAY, -1); render(); }); r = await wf();
    check("looking at another day: no card (it is about today's week)", !r.shown, r);
    await p.evaluate(() => { view = TODAY; state.profile = { sex: "f", preg: "yes" }; persist(); render(); }); r = await wf();
    check("pregnant or breastfeeding: no card (the report-based plan is paused)", !r.shown, r);
    await p.evaluate(() => { state.profile = {}; persist(); render(); I18N.setLang("hi"); }); await p.waitForTimeout(120); r = await wf();
    check("Hindi: the card is in Hindi", /इस हफ़्ते का फ़ोकस/.test(r.text) && /दिन किया/.test(r.text) && !/This week|Done on/.test(r.text), r.text);
    await p.evaluate(() => I18N.setLang("en"));
  }

  // ---- first-time notice (fresh phone, no agreement yet) ----
  {
    const c2 = await b.newContext({ ...devices["Pixel 7"] }), q = await c2.newPage();
    q.on("pageerror", e => errs.push(e.message));
    await q.goto(URL); await q.waitForTimeout(400);
    let s = await q.evaluate(() => ({ shown: !document.getElementById("consent").hidden, go: document.getElementById("consentGo").disabled }));
    check("first open: notice is shown, Continue waits for the tick", s.shown && s.go, s);
    await q.click("#consentChk"); await q.click("#consentGo"); await q.waitForTimeout(80);
    s = await q.evaluate(() => ({ hidden: document.getElementById("consent").hidden, saved: !!localStorage.getItem("reset84agree") }));
    check("after agreeing: notice closes and is remembered", s.hidden && s.saved, s);
    s = await q.evaluate(() => ({ shown: !document.getElementById("welcome").hidden, busy: appBusy(), text: document.getElementById("welcome").innerText }));
    check("a new phone with no reports: after the notice, 'Start with your blood report' asks for the report first", s.shown && s.busy && /Add your report/.test(s.text) && /Try with a sample report/.test(s.text) && /Start with basic habits/.test(s.text), s);
    await q.click('[data-welcome="basic"]'); await q.waitForTimeout(80);
    s = await q.evaluate(() => ({ hidden: document.getElementById("welcome").hidden, today: !document.getElementById("v-today").hidden, saved: localStorage.getItem("reset84welcome"), reports: state.reports.length }));
    check("'Start with basic habits' closes it, stays on Today with no report, and is remembered", s.hidden && s.today && s.saved === "1" && s.reports === 0, s);
    await q.reload(); await q.waitForTimeout(400);
    s = await q.evaluate(() => document.getElementById("consent").hidden);
    check("next open: notice not shown again", s, s);
    await q.evaluate(() => { show("settings"); document.getElementById("agreeShow").click(); });
    s = await q.evaluate(() => !document.getElementById("consent").hidden);
    check("Settings can show the notice again", s, s);
    await q.evaluate(() => localStorage.removeItem("reset84welcome")); await q.click("#consentGo"); await q.waitForTimeout(80);
    s = await q.evaluate(() => document.getElementById("welcome").hidden);
    check("reading the notice again from Settings doesn't bring the report screen back", s, s);
    await c2.close();
    // "Try with a sample report", "Add your report", and a phone that already has reports (signed in on a new phone)
    for (const act of ["sample", "upload", "synced"]) {
      const c4 = await b.newContext({ ...devices["Galaxy S8"] }), w = await c4.newPage();
      w.on("pageerror", e => errs.push(e.message)); await w.goto(URL); await w.waitForTimeout(400);
      if (act === "synced") await w.evaluate(() => { state.reports = [{ id: "x", date: "2026-01-01", added: "2026-01-01", lab: "T", tests: [{ key: "ldl", name: "LDL", value: 120, unit: "mg/dL", low: null, high: 100 }] }]; persist(); });
      await w.click("#consentChk"); await w.click("#consentGo"); await w.waitForTimeout(80);
      if (act === "synced") { s = await w.evaluate(() => document.getElementById("welcome").hidden); check("a phone that already has reports (synced from another phone) skips the report screen", s, s); }
      if (act === "sample") { await w.click('[data-welcome="sample"]'); await w.waitForTimeout(150);
        s = await w.evaluate(() => ({ health: !document.getElementById("v-health").hidden, samples: state.reports.filter(r => r.sample).length, hidden: document.getElementById("welcome").hidden }));
        check("'Try with a sample report' opens Results with the two sample reports", s.health && s.samples === 2 && s.hidden, s); }
      if (act === "upload") { const [fc] = await Promise.all([w.waitForEvent("filechooser", { timeout: 2000 }).catch(() => null), w.click('[data-welcome="upload"]')]);
        s = await w.evaluate(() => ({ health: !document.getElementById("v-health").hidden, hidden: document.getElementById("welcome").hidden }));
        check("'Add your report' opens Results and the phone's file picker (PDF, photo or screenshot)", !!fc && fc.isMultiple() && s.health && s.hidden, { ...s, picker: !!fc }); }
      s = await w.evaluate(() => document.documentElement.scrollWidth > innerWidth); check(`report screen (${act}): no sideways scroll on a narrow phone`, !s, s);
      await c4.close();
    }
  }

  // ---- 3D body (3.5): software WebGL; and the drawing as the fallback without WebGL ----
  {
    const sample = () => {
      const t = (k, v, lo, hi) => ({ key: k, name: k, value: v, unit: "", low: lo, high: hi });
      state = shape({ start: add(TODAY, -20), reports: [{ id: "r", date: add(TODAY, -3), added: add(TODAY, -3), lab: "T", tests: [t("ldl", 128, null, 100), t("hb", 11.2, 13, 17), t("tsh", 2, 0.4, 4.5)] }], profile: {}, plan: { focusFrom: add(TODAY, -100) } });
      persist(); render(); show("health"); HealthUI.showPane("ov");
    };
    const b3 = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    const c3 = await b3.newContext({ ...devices["Pixel 7"] }); await c3.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const q = await c3.newPage(); q.on("pageerror", e => errs.push(e.message));
    await q.goto(URL); await q.waitForTimeout(400); await q.evaluate(sample);
    await q.waitForFunction(() => document.querySelector("#bmCard .bmstage.is3d canvas"), null, { timeout: 20000 }).catch(() => {});
    await q.waitForTimeout(400);
    let s = await q.evaluate(() => {
      const c = document.getElementById("bmCard"), lab = id => (c.querySelector(`.bmlab[data-lab="${id}"]`) || {}).className || "";
      return { is3d: !!c.querySelector(".bmstage.is3d canvas"), labs: c.querySelectorAll(".bmlab").length, heart: lab("heart"), blood: lab("blood"), thyroid: lab("thyroid"), kidney: lab("kidney"),
        cred: /BodyParts3D \(CC BY-SA\)/.test(c.textContent), note: /not a scan/.test(c.textContent), drawingHidden: getComputedStyle(c.querySelector(".bmfig")).display === "none" };
    });
    check("3D body: loads, 7 labels, credit and illustration note", s.is3d && s.labs === 7 && s.cred && s.note && s.drawingHidden, s);
    check("3D body: label colours follow results (high, low, ok, not tested)", /s-high/.test(s.heart) && /s-low/.test(s.blood) && /s-ok/.test(s.thyroid) && /s-none/.test(s.kidney), s);
    await q.evaluate(() => document.querySelector('#bmCard .bmlab[data-lab="blood"]').click()); await q.waitForTimeout(300);
    s = await q.evaluate(() => ({ h: document.querySelector("#bmCard .bmselh h3").textContent, sel: document.querySelector('#bmCard .bmlab[data-lab="blood"]').classList.contains("sel"), iso: !document.querySelector('#bmCard [data-b3="iso"]').hidden }));
    check("3D body: tapping a label shows that system's results", /Blood, iron and B12/.test(s.h) && s.sel && s.iso, s);
    await q.evaluate(() => document.querySelector('#bmCard [data-bm="tour"]').click()); await q.waitForTimeout(300);
    s = await q.evaluate(() => ({ t: !!document.querySelector("#bmTour .bmzoom.is3d canvas") }));
    await q.evaluate(() => BodyMap.close()); await q.waitForTimeout(200);
    s.back = await q.evaluate(() => !!document.querySelector("#bmCard .bm3d canvas"));
    check("3D body: shown in the tour, back on the card after closing", s.t && s.back, s);
    await c3.close();
    const c4 = await b3.newContext({ ...devices["Pixel 7"] });
    await c4.addInitScript(() => { localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"); const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
    const q4 = await c4.newPage(); q4.on("pageerror", e => errs.push(e.message));
    await q4.goto(URL); await q4.waitForTimeout(400); await q4.evaluate(sample); await q4.waitForTimeout(800);
    s = await q4.evaluate(() => ({ is3d: !!document.querySelector("#bmCard .is3d"), pins: document.querySelectorAll("#bmCard .bmpin").length, shown: getComputedStyle(document.querySelector("#bmCard .bmfig")).display !== "none" }));
    check("no WebGL: the drawing is shown instead (7 pins)", !s.is3d && s.pins === 7 && s.shown, s);
    // reduced motion (Dec 2026): the drawing's heartbeat and scan line stop
    const c5 = await b3.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
    await c5.addInitScript(() => { localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"); const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
    const q5 = await c5.newPage(); q5.on("pageerror", e => errs.push(e.message));
    await q5.goto(URL); await q5.waitForTimeout(400); await q5.evaluate(sample); await q5.waitForTimeout(600);
    s = await q5.evaluate(() => { const a = [...document.querySelectorAll("#bmCard .heart, #bmCard .bmscan")]; return { n: a.length, moving: a.filter(e => getComputedStyle(e).animationName !== "none" && getComputedStyle(e).display !== "none").length }; });
    check("reduced motion: the body drawing's heartbeat and scan line stop", s.n > 0 && s.moving === 0, s);
    await c5.close();
    // ... and the 3D body stands still (two pictures 10+ drawn frames apart are the same, and the camera keeps its angle); without the setting it turns.
    // Waits for the view itself, not a fixed time: on a slow machine (GitHub's runners draw WebGL in software) the model loads late
    // and few frames are drawn, so the pictures are taken only once the view is on screen and has drawn 10 frames (Dec 2026, 3.42 run 52280506733).
    const still = async (rm) => {
      const cx = await b3.newContext({ ...devices["Pixel 7"], reducedMotion: rm }); await cx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
      const qx = await cx.newPage(); qx.on("pageerror", e => errs.push(e.message));
      const warn = []; qx.on("console", m => { if (/3D body unavailable/.test(m.text())) warn.push(m.text().slice(0, 200)); });
      const out = { webgl: null };
      try {
        await qx.goto(URL); await qx.waitForTimeout(400);
        out.webgl = await qx.evaluate(() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } });
        await qx.evaluate(sample);
        const ok = await qx.waitForFunction(() => document.querySelector("#bmCard .bmstage.is3d canvas") && window.Body3D, null, { timeout: 30000 }).then(() => true, () => false);
        if (!ok) { out.why = out.webgl ? "the 3D view didn't start within 30 s" : "no WebGL on this machine"; if (warn.length) out.warn = warn; return out; }
        const el = await qx.$("#bmCard .bmstage.is3d canvas"); await el.scrollIntoViewIfNeeded();
        const f0 = await qx.evaluate(() => Body3D.frames);
        const drew = n => qx.waitForFunction(n => Body3D.frames >= n, n, { timeout: 30000, polling: 50 }).then(() => true, () => false);
        if (!await drew(f0 + 10)) { Object.assign(out, await qx.evaluate(() => ({ frames: Body3D.frames, looping: Body3D.looping })), { why: "the 3D view drew fewer than 10 frames in 30 s" }); return out; }
        const at = () => qx.evaluate(() => ({ f: Body3D.frames, turn: Body3D.turn }));
        const s1 = await at(), a = await el.screenshot();
        await qx.waitForTimeout(600); await drew(s1.f + 10);
        const bb = await el.screenshot(), s2 = await at();
        Object.assign(out, { same: a.equals(bb), frames: s2.f - s1.f, turned: +(s2.turn - s1.turn).toFixed(4) });
        return out;
      } finally { await cx.close(); }
    };
    const [sReduce, sNormal] = [await still("reduce"), await still("no-preference")];
    if (sReduce.webgl === false || sNormal.webgl === false) console.log("3D body: this machine has no WebGL, so the 3D checks can't run here");
    // drawn: frames were drawn between the two pictures, so a stopped view can't pass as standing still
    const drawn = o => o.frames >= 10;
    check("reduced motion: the 3D body stands still (it turns without the setting)",
      drawn(sReduce) && sReduce.same === true && sReduce.turned === 0 && drawn(sNormal) && sNormal.same === false && sNormal.turned !== 0, { sReduce, sNormal });
    await b3.close();
  }

  require("./log")(!errs.length, "no page errors", JSON.stringify(errs)); console.log("page errors:", errs.length ? errs : "none");
  await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
function add0(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
