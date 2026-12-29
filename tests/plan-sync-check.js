// Serve the repo (python3 -m http.server 8790) then: node tests/plan-sync-check.js
// For every day of the 84 and several made-up result sets, Plan and Today must list the same habits.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ ...devices["Pixel 7"] }), _i = await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}")), p = await ctx.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(800);
  const scen = {
    none: null,
    manyProblems: [["Vitamin D", 8, 30, 100], ["B12", 170, 197, 771], ["HbA1c", 6.1, null, 5.7], ["HDL", 33, 40, 60], ["Triglycerides", 170, null, 150], ["SGPT", 60, null, 45], ["Calcium", 8.5, 8.8, 10.6]],
    onlyLowVitD: [["Vitamin D", 12, 30, 100], ["HbA1c", 5.2, null, 5.7], ["HDL", 55, 40, 60], ["LDL", 90, null, 100], ["Triglycerides", 120, null, 150], ["SGPT", 30, null, 45]],
    onlyHighSugar: [["Vitamin D", 45, 30, 100], ["HbA1c", 6.3, null, 5.7]],
    allNormal: [["Vitamin D", 45, 30, 100], ["HbA1c", 5.2, null, 5.7], ["HDL", 55, 40, 60], ["LDL", 90, null, 100], ["Triglycerides", 120, null, 150], ["SGPT", 30, null, 45], ["B12", 400, 197, 771], ["Calcium", 9.5, 8.8, 10.6]],
    anaemia: [["Haemoglobin", 11.2, 13, 17], ["Ferritin", 12, 30, 400]],
    history: "H",
    addedMidway: "M",   // report added on day 21: days before it keep the general plan
    twoAddedSameDay: "M2",   // two reports saved on the same day, mid-programme
    reportDeleted: "D"   // a report deleted: its habits are gone on every day, Plan and Today still agree
  };
  let fail = 0;
  for (const [name, rows] of Object.entries(scen)) {
    const r = await p.evaluate(rows => {
      const R = ResetRules, mk = (id, date, rr) => ({ id, date, lab: "T", tests: rr.map(([n, v, lo, hi]) => ({ key: R.keyFor(n), name: n, value: v, low: lo, high: hi })) });
      const start0 = state.start;
      if (rows === "M" || rows === "M2") state.start = add(TODAY, -20);
      if (rows === "M2") state.reports = [{ ...mk("m1", add(TODAY, -60), [["Vitamin D", 8, 30, 100], ["Haemoglobin", 11, 13, 17]]), added: TODAY }, { ...mk("m2", add(TODAY, -5), [["Vitamin D", 45, 30, 100], ["Ferritin", 12, 30, 400], ["HbA1c", 6.2, null, 5.7]]), added: TODAY }];
      if (rows === "D") { state.reports = [mk("d1", "2026-08-20", [["Vitamin D", 8, 30, 100]]), mk("d2", "2026-08-25", [["Ferritin", 12, 30, 400], ["Haemoglobin", 11, 13, 17]])]; state.reports = state.reports.filter(r => r.id !== "d2"); }
      if (rows !== "M2" && rows !== "D") state.reports = rows === "M" ? [{ ...mk("m", add(TODAY, -40), [["Vitamin D", 45, 30, 100], ["HbA1c", 5.2, null, 5.7], ["Haemoglobin", 11, 13, 17]]), added: TODAY }] : rows === "H" ? [mk("a", "2026-08-20", [["Vitamin D", 5, 30, 100], ["B12", 180, 197, 771], ["SGPT", 60, null, 45]]), mk("b", "2026-11-09", [["Vitamin D", 34, 30, 100], ["B12", 420, 197, 771], ["SGPT", 38, null, 45], ["HbA1c", 5.9, null, 5.7]])] : rows ? [mk("t", "2026-11-09", rows)] : [];
      let plan = 0, screen = 0, past = 0;
      for (let n = 1; n <= 84; n++) {
        const date = add(state.start, n - 1), wd = parse(date).getDay(), today = habits(date).list.map(h => h.id).sort();
        if (rows === "D" && habits(date).list.some(h => h.id === "ironfood")) past++;
        if ((rows === "M" || rows === "M2") && date < TODAY) {
          // before the report was added: the general plan, unchanged
          const gen = phaseOf(n).habits.filter(h => !h.days || h.days.includes(wd)).map(h => h.id).sort();
          if (today.join() !== gen.join()) past++;
          continue;
        }
        const pp = R.phasePlan(phaseOf(n), state.reports);
        const pl = pp.list.filter(h => (!h.days || h.days.includes(wd)) && (!h.extra || (n >= h.from && (!h.to || n <= h.to)))).map(h => h.id).sort();
        if (today.join() !== pl.join()) plan++;
        view = date; renderToday();
        const shown = [...document.querySelectorAll('#nextCard:not([hidden]) [data-act="done"],#list .item,#optList .item,#doneList .item')].map(e => e.dataset.id).sort();
        if (shown.join() !== today.join()) screen++;
      }
      state.start = start0; view = TODAY; render(); return { plan, screen, past };
    }, rows);
    const ok = !r.plan && !r.screen && !r.past; if (!ok) fail++; require("./log")(ok, "Plan, Today and past days agree: " + name, JSON.stringify(r));
    console.log((ok ? "PASS " : "FAIL ") + name.padEnd(14), "plan≠today days:", r.plan, "screen≠today days:", r.screen, "past days changed:", r.past);
  }
  // after day 84: Today keeps the Lifestyle habits and says the plan is complete
  {
    const r = await p.evaluate(() => {
      const R = ResetRules, start0 = state.start, rep0 = state.reports;
      state.start = add(TODAY, -99); state.reports = [{ id: "z", date: "2026-08-20", lab: "T", tests: [{ key: "vitd", name: "Vitamin D", value: 12, low: 30, high: 100 }] }];
      persist(); render();
      let bad = 0; const last = phaseOf(84);
      for (let n = 85; n <= 100; n++) {
        const date = add(state.start, n - 1), wd = parse(date).getDay(), today = habits(date).list.map(h => h.id).sort();
        const pl = R.phasePlan(last, state.reports).list.filter(h => (!h.days || h.days.includes(wd)) && (!h.extra || (n >= h.from && (!h.to || n <= h.to)))).map(h => h.id).sort();
        if (!today.length || today.join() !== pl.join()) bad++;
      }
      view = TODAY; renderToday(); const label = /plan complete/i.test(document.getElementById("v-today").innerText);
      state.start = start0; state.reports = rep0; view = TODAY; render();
      return { bad, label, phase: last.name };
    });
    const ok = !r.bad && r.label; if (!ok) fail++;
    require("./log")(ok, "after day 84: Lifestyle habits continue and Today says the plan is complete", JSON.stringify(r));
    console.log((ok ? "PASS " : "FAIL ") + "after day 84", JSON.stringify(r));
  }
  // 3.34: the start date can't be earlier than the day the first own report was saved
  const ck = (ok, label, info) => { require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label, ok ? "" : JSON.stringify(info)); if (!ok) fail++; };
  const sd = async (setupFn, value) => p.evaluate(async ([f, value]) => { eval(f)(); persist(); render(); show("settings"); const el = document.getElementById("start");
    const before = state.start; el.value = value; el.dispatchEvent(new Event("change")); await new Promise(r => setTimeout(r, 50));
    return { before, after: state.start, field: el.value, min: el.min, note: document.getElementById("startNote").textContent, toast: (document.getElementById("toast") || {}).textContent }; }, [setupFn.toString(), value]);
  const own = () => { state.start = add(TODAY, -2); state.reports = [{ id: "o1", date: add(TODAY, -30), added: add(TODAY, -5), lab: "T", tests: [] }, { id: "o2", date: add(TODAY, -2), added: add(TODAY, -2), lab: "T", tests: [] }]; };
  let q = await sd(own, (() => { const d = new Date(); d.setDate(d.getDate() - 9); return d.toISOString().slice(0, 10); })());
  ck(q.after === q.before && q.field === q.before && /can't start before/.test(q.toast) && /the day you saved your first report/.test(q.note), "a start date earlier than the day the first report was saved (5 days ago) is refused, the field goes back and a message says why", q);
  q = await sd(own, (() => { const d = new Date(); d.setDate(d.getDate() - 5); return d.toISOString().slice(0, 10); })());
  ck(q.after === q.min && q.after !== q.before, "the day the first report was saved is allowed as the start (the report's own test date, 30 days ago, doesn't count)", q);
  q = await sd(() => { state.start = TODAY; state.reports = [{ id: "s1", sample: true, date: add(TODAY, -40), added: add(TODAY, -40), lab: "S", tests: [] }]; }, (() => { const d = new Date(); d.setDate(d.getDate() - 3); return d.toISOString().slice(0, 10); })());
  ck(q.after === q.before && q.min === q.before && /Earliest start: today/.test(q.note), "with only a sample report (or none), the start can't be in the past", q);
  q = await sd(() => { state.start = add(TODAY, -20); state.reports = [{ id: "o3", date: add(TODAY, -3), added: add(TODAY, -3), lab: "T", tests: [] }]; }, (() => { const d = new Date(); d.setDate(d.getDate() - 25); return d.toISOString().slice(0, 10); })());
  ck(q.after === q.before && q.min === q.before && /your current start date/.test(q.note), "a start set earlier before this rule (20 days ago) is kept, but can't be moved further back", q);
  q = await sd(() => { state.start = TODAY; state.reports = []; }, (() => { const d = new Date(); d.setDate(d.getDate() + 3); return d.toISOString().slice(0, 10); })());
  ck(q.after !== q.before && q.after > q.before, "a start date in the future is still allowed", q);
  // 3.52: Results, Summary and the plan agree; sample reports count only until you have your own report (made-up values)
  const g = await p.evaluate(() => {
    const T_ = (key, value, low, high, unit) => ({ key, name: key, value, low, high, unit });
    const smp = [{ id: "s1", sample: true, date: add(TODAY, -200), added: add(TODAY, -15), lab: "Sample Lab", tests: [T_("vitd", 14, 30, 100, "ng/mL"), T_("b12", 150, 211, 911, "pg/mL"), T_("hba1c", 6.1, null, 5.6, "%")] }];
    const own = { id: "o1", date: add(TODAY, -40), added: add(TODAY, -5), lab: "Own Lab", tests: [T_("vitd", 45, 30, 100, "ng/mL"), T_("alt", 60, 0, 50, "U/L"), T_("hb", 14.2, 13, 17, "g/dL")] };
    const ids = d => habits(d).list.map(h => h.id).sort().join();
    const setR = r => { state = shape({ ...state, start: add(TODAY, -20), reports: r, plan: {} }); persist(); render(); };
    const out = {};
    setR([own]); out.ownToday = ids(TODAY); out.ownPast = ids(add(TODAY, -8));
    setR(smp); out.smpPast = ids(add(TODAY, -8));
    setR([...smp, own]); out.bothToday = ids(TODAY); out.bothPast = ids(add(TODAY, -8));
    const wd = parse(TODAY).getDay(), n = dayN(TODAY), ph = phaseOf(n);
    out.planToday = ResetRules.phasePlan(ph, ResetRules.counted(state.reports)).list.filter(h => (!h.days || h.days.includes(wd)) && (!h.extra || (n >= h.from && (!h.to || n <= h.to)))).map(h => h.id).sort().join();
    show("health"); const ov = document.querySelector('#hBody [data-pane="ov"]');
    out.crit = [...ov.querySelectorAll(".crit .rrow")].map(r => r.dataset.m).join();
    out.note = ov.innerText; out.sub = document.getElementById("hSub").textContent;
    out.tl = [...document.querySelectorAll('#hBody [data-pane="tests"] .tl')].map(t => t.innerText);
    out.ask = ResetSearch && ResetSearch.suggest ? 1 : 0;
    setR(smp); show("health"); out.smpCrit = [...document.querySelectorAll('#hBody [data-pane="ov"] .crit .rrow')].map(r => r.dataset.m).sort().join();
    // older result: ALT high on March report, June report skips it
    setR([{ id: "a", date: "2026-03-01", added: "2026-03-02", lab: "L1", tests: [T_("vitd", 12, 30, 100, "ng/mL"), T_("alt", 70, 0, 50, "U/L"), T_("hb", 14, 13, 17, "g/dL")] },
          { id: "b", date: "2026-06-01", added: "2026-06-02", lab: "L2", tests: [T_("vitd", 40, 30, 100, "ng/mL"), T_("hb", 14.5, 13, 17, "g/dL")] }]); show("health");
    const rw = k => { const r = document.querySelector(`#hBody [data-pane="all"] .rrow[data-m="${k}"]`); return r ? (r.querySelector(".rfrom") || {}).textContent || "" : null; };
    out.fromAlt = rw("alt"); out.fromVitd = rw("vitd"); out.fromHb = rw("hb");
    const tiles = () => [...document.querySelectorAll('#hBody [data-pane="ov"] .glance .gt')].map(x => x.querySelector("b").textContent).join();
    const sumStats = id => { HealthUI.showSummary(id); const s = [...document.querySelectorAll("#sheetIn .hsum .stat b")].map(x => x.textContent).join(); const t = document.getElementById("sheetIn").innerText; document.querySelector('#sheet [data-x="close"]').click(); return { s, t }; };
    out.tiles2 = tiles(); out.sumB = sumStats("b"); out.sumA = sumStats("a");
    // one report with a near-limit result and a result with no range
    setR([{ id: "c", date: "2026-05-28", added: "2026-06-01", lab: "L", tests: [T_("alt", 60, 0, 50, "U/L"), T_("ggt", 63, 0, 60, "U/L"), T_("ast", 38, 0, 40, "U/L"), T_("alb", 4.6, 3.5, 5.2, "g/dL"), T_("ibili", 0.6, null, null, "mg/dL"), T_("hb", 14.2, 13, 17, "g/dL")] }]); show("health");
    out.tiles1 = tiles(); out.subOv = [...document.querySelectorAll('#hBody [data-pane="ov"] .glance .gt')].map(x => (x.querySelector(".gsub") || {}).textContent || "").join("|");
    HealthUI.showSummary("c"); out.subSum = [...document.querySelectorAll("#sheetIn .hsum .stat")].map(x => (x.querySelector(".gsub") || {}).textContent || "").join("|"); document.querySelector('#sheet [data-x="close"]').click();
    out.sumC = sumStats("c"); out.ovC = document.querySelector('#hBody [data-pane="ov"]').innerText;
    setR([{ id: "d", date: "2026-05-28", added: "2026-06-01", lab: "L", tests: [T_("hb", 14.2, 13, 17, "g/dL"), T_("vitd", 50, 30, 100, "ng/mL")] }]); show("health");
    out.subNone = document.querySelectorAll('#hBody [data-pane="ov"] .glance .gsub').length;
    setR([{ id: "e", date: "2026-05-28", added: "2026-06-01", lab: "L", tests: [T_("hb", 11, 13, 17, "g/dL"), T_("vitd", 12, 30, 100, "ng/mL"), T_("alt", 70, 0, 50, "U/L")] }]); show("health");
    out.subLow = (document.querySelector('#hBody [data-pane="ov"] .glance .gt .gsub') || {}).textContent;
    // the Summary of an own report never uses a sample report's values
    setR([...smp, own]); out.sumOwn = sumStats("o1");
    return out;
  });
  ck(g.bothToday === g.ownToday && !/b12food|sun|meds/.test(g.bothToday), "with your own report, the sample reports add no habits today (no B12 food, sun or supplements from the samples; same habits as with your own report alone)", g);
  ck(g.planToday === g.bothToday, "Plan and Today still list the same habits when sample reports sit next to your own", { plan: g.planToday, today: g.bothToday });
  ck(g.bothPast === g.smpPast && g.bothPast !== g.ownToday, "a day before your own report was saved keeps the plan it had from the sample reports", g);
  ck(g.crit === "alt" && /Sample reports are not counted now that you have your own report/.test(g.note) && / · Own Lab$/.test(g.sub), "Results → Overview lists only your own results, says the samples aren't counted, and the header shows your own report", { crit: g.crit, sub: g.sub });
  ck(g.tl.some(t => /sample/.test(t) && /Not counted: you have your own report/.test(t)) && g.tl.some(t => /Own Lab/.test(t) && !/Not counted/.test(t)), "Your reports still lists the sample report, marked 'Not counted'", g.tl);
  ck(g.smpCrit === "b12,hba1c,vitd", "with only the sample reports, their results are shown as before", g.smpCrit);
  ck(/From your report of Mar 1, 2026/.test(g.fromAlt) && g.fromVitd === "" && g.fromHb === "", "a result from an earlier report (ALT, 1 Mar) says 'From your report of Mar 1, 2026'; results from the newest report don't", { alt: g.fromAlt, vitd: g.fromVitd, hb: g.fromHb });
  ck(g.tiles1 === "2,0,3" && g.sumC.s === "2,0,3" && /Also 1 result with no range/.test(g.sumC.t) && /Also 1 result with no range/.test(g.ovC), "one report: the Summary's boxes match Overview (2 need attention, 0 back in range, 3 normal), with the no-range note on both", { tiles: g.tiles1, sum: g.sumC.s });
  ck(g.subOv === "2 high · 0 low||1 near the limit" && g.subSum === g.subOv, "under the tiles, on Overview and the Summary alike: '2 high · 0 low' under need attention, nothing under back in range (0), '1 near the limit' under normal (AST 38, limit 40)", { overview: g.subOv, summary: g.subSum });
  ck(g.tiles2 === "1,1,1" && g.sumB.s === "0,1,1" && g.sumA.s === "2,0,1", "two reports: Overview counts ALT from the March report (1, 1, 1); June's Summary has only June's tests (0 need attention, vitamin D back in range, 1 normal); March's Summary 2, 0, 1", { ov: g.tiles2, june: g.sumB.s, march: g.sumA.s });
  ck(g.subNone === 0, "everything comfortably in range: no small lines under the tiles", g.subNone);
  ck(g.subLow === "1 high · 2 low", "a report with ALT high and haemoglobin and vitamin D low shows '1 high · 2 low'", g.subLow);
  ck(g.sumOwn.s === "1,0,2" && !/Sample Lab/.test(g.sumOwn.t), "your own report's Summary never counts a sample report's values (vitamin D isn't 'back in range' from the sample's 14)", g.sumOwn.s);
  const h = await p.evaluate(async () => {
    const T_ = (key, value, low, high, unit) => ({ key, name: key, value, low, high, unit });
    state = shape({ ...state, start: add(TODAY, -20), plan: {}, reports: [{ id: "s1", sample: true, date: add(TODAY, -200), added: add(TODAY, -15), lab: "Sample Lab", tests: [T_("vitd", 14, 30, 100, "ng/mL"), T_("b12", 150, 211, 911, "pg/mL")] },
      { id: "o1", date: add(TODAY, -40), added: add(TODAY, -5), lab: "Own Lab", tests: [T_("vitd", 45, 30, 100, "ng/mL"), T_("alt", 60, 0, 50, "U/L")] }] }); persist(); render();
    ResetSearch.open(""); await new Promise(r => setTimeout(r, 100)); const chips = document.getElementById("askSuggest").innerText; ResetSearch.close();
    // first own report saved next to the sample reports: the banner treats it as your first report, not a change from the samples
    state.reports = state.reports.filter(r => r.sample); persist(); render(); show("health");
    HealthUI.review({ date: add(TODAY, -3), lab: "Own Lab", tests: [T_("vitd", 45, 30, 100, "ng/mL"), T_("alt", 60, 0, 50, "U/L")], count: 2 });
    await new Promise(r => setTimeout(r, 200)); document.querySelector('#sheet [data-x="save"]').click(); await new Promise(r => setTimeout(r, 300));
    document.querySelector("#cele [data-x], #cele button")?.click();
    const ban = (document.querySelector('#hBody [data-pane="ov"] .banner, #hBody [data-pane="ov"] .wbanner') || document.querySelector('#hBody [data-pane="ov"]')).innerText;
    return { chips, ban: ban.slice(0, 300) };
  });
  ck(/Why is my ALT/i.test(h.chips) && !/Vitamin D|B12/i.test(h.chips.split("\n").filter(x => /^Why is my/.test(x)).join(" ")), "Ask's suggested questions come from your own results, not the sample reports (ALT, not vitamin D or B12)", h.chips);
  ck(/Your plan is now personalised/.test(h.ban) && !/back in range/.test(h.ban.split("\n").slice(0, 4).join(" ")), "saving your first own report next to the sample reports: 'What changed' treats it as your first report (no 'back in range' from the sample's vitamin D)", h.ban);
  require("./log")(!errs.length, "no page errors", JSON.stringify(errs)); console.log("page errors:", errs.length ? errs : "none"); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
