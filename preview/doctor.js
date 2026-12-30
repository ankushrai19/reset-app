// ResetDoctor (3.6): what your doctor said. Medicines, advice, tests the doctor asked for, next visit.
// Saved in state.plan.doctor = { visits:[{id, date, doctor, why, note, reports:[ids looked at]}], meds:[], advice:[], tests:[],
//   asked:[report ids], visit (3.6-3.8: one next-visit date, read as a visit when there is no visits list) }.
// 3.9: each medicine, advice and test keeps the visit it came from (visit: id); a report links to a visit
// when the doctor looked at it, and as a follow-up when it has a test that visit asked for.
// Nothing is ever deleted: "removed" (a date) ends an item from that day on, so past days keep the plan they had
// and two phones can merge by id (sync.js). An item counts from the day it was added, never earlier.
// The doctor's word wins over the app's own plan. The app never suggests or changes a medicine or dose.
(function () {
  const app = window.resetApp;
  const T = s => (window.I18N ? I18N.t(s) : s);
  const today = () => TODAY;
  const loc = () => (window.I18N && I18N.loc) || undefined;
  const fmtD = (d, year) => parse(d).toLocaleDateString(loc(), year ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" });
  const wdName = i => new Date(2026, 0, 4 + i).toLocaleDateString(loc(), { weekday: "long" });
  const hhmm = t => Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const D = () => app.getState().plan.doctor || {};
  const on = (x, d) => (x.added || "") <= d && (!x.removed || x.removed > d);

  // ---------- visits ----------
  function visits() { // newest first
    const dd = D();
    let v = (dd.visits || []).filter(x => !x.removed);
    if (!dd.visits && dd.visit && dd.visit.date) v = [{ id: "v0", date: dd.visit.date, note: dd.visit.note || "", reports: [] }];
    return v.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  }
  const visitById = id => visits().find(v => v.id === id) || null;
  const upcoming = () => visits().filter(v => v.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
  const lastPast = () => visits().find(v => v.date <= today()) || null;
  const visitName = v => fmtD(v.date, true) + (v.doctor ? " · " + v.doctor : "");
  const reports = () => [...(app.getState().reports || [])].sort((a, b) => a.date < b.date ? 1 : -1);
  const repById = id => (app.getState().reports || []).find(r => r.id === id);
  // reports a new visit on this date probably looked at: those dated after the visit before it, up to this date
  function likelyReports(date) {
    const prev = visits().find(v => v.date < date);
    return reports().filter(r => r.date <= date && (!prev || r.date > prev.date)).map(r => r.id);
  }

  // ---------- medicines ----------
  // How often, with the shorthand written on Indian prescriptions. Slots: m breakfast, a lunch, n dinner, hs bedtime.
  const PAT = [
    ["100", "Once a day, morning (1-0-0, OD)", ["m"]],
    ["001", "Once a day, night (0-0-1)", ["n"]],
    ["010", "Once a day, afternoon (0-1-0)", ["a"]],
    ["101", "Twice a day (1-0-1, BD)", ["m", "n"]],
    ["110", "Morning and afternoon (1-1-0)", ["m", "a"]],
    ["011", "Afternoon and night (0-1-1)", ["a", "n"]],
    ["111", "Three times a day (1-1-1, TDS)", ["m", "a", "n"]],
    ["hs", "At bedtime (HS)", ["hs"]],
    ["week", "Once a week", ["m"]],
    ["sos", "Only when needed (SOS)", []]];
  const SLOTS = Object.fromEntries(PAT.map(p => [p[0], p[2]]));
  const PATNAME = Object.fromEntries(PAT.map(p => [p[0], p[1]]));
  const MEAL = { m: ["breakfast", "8:15"], a: ["lunch", "13:00"], n: ["dinner", "20:30"] };
  const FOOD = [["after", "After food"], ["before", "Before food"], ["any", "With food or as written"]];
  function slotAt(s, food) { if (s === "hs") return "22:30"; return hhmm(mins(MEAL[s][1]) + (food === "before" ? -30 : food === "after" ? 15 : 0)); }
  function slotText(s, food) {
    if (s === "hs") return "At bedtime";
    const meal = MEAL[s][0];
    return (food === "before" ? "Before " : food === "after" ? "After " : "With ") + meal;
  }
  const medEnd = m => (m.days ? add(m.from, m.days) : null); // first day it is no longer taken
  // a course runs from its start (or the day it was added, if later) until it ends or is stopped
  const medRuns = (m, d) => on(m, d) && m.from <= d && (!medEnd(m) || d < medEnd(m));
  const medToday = (m, d) => medRuns(m, d) && m.pat !== "sos" && (m.pat !== "week" || parse(d).getDay() === m.wd);
  const medLabel = m => m.name + (m.str ? " " + m.str : "");
  // Medicines that run on at least one day from a to b (inclusive), with their first and last day (last null: until stopped).
  // Used by Plan (each phase lists the courses it overlaps) and by the calendar reminders.
  function courses(a, b) {
    return (D().meds || []).filter(m => m.pat !== "sos").map(m => {
      const s = m.from > (m.added || "") ? m.from : m.added, ends = [medEnd(m), m.removed].filter(Boolean).sort()[0];
      return { m, s, e: ends ? add(ends, -1) : null };
    }).filter(c => c.s <= b && (!c.e || c.e >= a) && (!c.e || c.e >= c.s))
      .map(c => ({ ...c, slots: SLOTS[c.m.pat].map(sl => ({ id: "dr-" + c.m.id + "-" + sl, at: slotAt(sl, c.m.food), w: slotText(sl, c.m.food) })) }));
  }
  // one line in a Plan phase: "Vitamin D3 60,000 IU · medicine (After breakfast · Every Wednesday · Until 13 Feb)"
  function courseLi(c, phaseStart) {
    const parts = [c.slots.map(x => T(x.w)).join(", ")];
    if (c.m.pat === "week") parts.push(T(`Every ${wdName(c.m.wd)}`));
    if (c.s > phaseStart) parts.push(T(`Starts ${fmtD(c.s)}`));
    parts.push(c.e ? T(`Until ${fmtD(c.e)}`) : T("Until your doctor stops it"));
    return `<li><span translate="no">${esc(medLabel(c.m))}</span> <span class="mk dr">${esc(T("medicine"))}</span> <span class="note">(${esc(parts.join(" · "))})</span></li>`;
  }
  function medHabits(d) {
    return (D().meds || []).filter(m => medToday(m, d)).flatMap(m => SLOTS[m.pat].map(s => ({
      id: "dr-" + m.id + "-" + s, at: slotAt(s, m.food), t: medLabel(m), w: slotText(s, m.food), dr: "med", med: m.id })));
  }

  // ---------- advice ----------
  const ADV = [
    ["salt", "Less salt"],
    ["sugar", "No added sugar"],
    ["oil", "Less oil and fried food"],
    ["alcohol", "No alcohol"],
    ["veg", "More vegetables and fibre"],
    ["avoid", "Foods to avoid"],
    ["eat", "Foods to eat"],
    ["protein", "Protein only as much as your doctor says"],
    ["walk", "Walk a set number of minutes a day"],
    ["rest", "No exercise for now"],
    ["custom", "Something else"]];
  const ADVNAME = Object.fromEntries(ADV);
  const advLabel = a => a.kind === "walk" ? T(`Walk ${a.n} minutes a day`) : a.kind === "custom" ? a.text
    : a.kind === "avoid" ? T("Avoid:") + " " + a.text : a.kind === "eat" ? T("Eat:") + " " + a.text : T(ADVNAME[a.kind]);
  // advice runs from the day it was added, for a number of days if the doctor gave one
  const advLast = a => (a.days ? add(a.from || a.added, a.days - 1) : null); // from: kept when advice is edited (3.10)
  const advOn = (a, d) => on(a, d) && (!a.days || d <= advLast(a));
  const advOver = (a, from, to) => (a.added || "") <= to && (!a.days || advLast(a) >= from) && (!a.removed || a.removed > from);
  // The doctor's advice changes the day's habits. Runs after the report rules and before the weekday filter.
  function advice(list, d) {
    let out = [...list];
    const adv = (D().advice || []).filter(a => advOn(a, d)), has = k => adv.find(a => a.kind === k);
    const mk = (a, h) => ({ ...h, w: "", dr: "adv", drUntil: advLast(a) });
    // a doctor habit takes the place of the app's own habit on the same thing
    const swap = (a, appIds, h) => { out = out.filter(x => !appIds.includes(x.id)); out.push(mk(a, h)); };
    if (has("rest")) out = out.filter(h => h.id !== "walk" && h.id !== "strength");
    else if (has("walk")) {
      const a = has("walk"), n = a.n, i = out.findIndex(h => h.id === "walk");
      const h = mk(a, { ...(i >= 0 ? out[i] : { id: "walk", at: "18:00" }), min: n, t: `${n}-min walk, as your doctor advised` });
      if (i >= 0) out[i] = h; else out.push(h);
    }
    if (has("protein")) out = out.map(h => h.id === "protein" ? mk(has("protein"), { ...h, t: "Protein as your doctor advises" }) : h);
    if (has("sugar")) {
      out = out.map(h => h.id === "chai" ? mk(has("sugar"), { ...h, t: "Chai without sugar" }) : h);
      out.push(mk(has("sugar"), { id: "dr-sugar", at: "13:00", t: "No added sugar, as your doctor advised" }));
    }
    if (has("salt")) out.push(mk(has("salt"), { id: "dr-salt", at: "13:00", t: "Less salt, as your doctor advised" }));
    if (has("oil")) swap(has("oil"), ["nofried"], { id: "dr-oil", at: "17:00", t: "Less oil and fried food, as your doctor advised" });
    if (has("alcohol")) swap(has("alcohol"), ["noalcohol"], { id: "dr-alcohol", at: "19:00", t: "No alcohol, as your doctor advised" });
    if (has("veg")) swap(has("veg"), ["plate"], { id: "dr-veg", at: "13:00", t: "More vegetables and fibre, as your doctor advised" });
    if (has("avoid")) out.push(mk(has("avoid"), { id: "dr-avoid", at: "13:00", t: T("Avoid:") + " " + has("avoid").text }));
    if (has("eat")) out.push(mk(has("eat"), { id: "dr-eat", at: "8:15", t: T("Eat:") + " " + has("eat").text }));
    adv.filter(a => a.kind === "custom").forEach(a => out.push(mk(a, { id: "dr-" + a.id, at: a.at || "9:00", t: a.text, ...(a.wds ? { days: a.wds } : {}) })));
    return out;
  }
  function apply(list, d) {
    let out = advice(list, d);
    // prescribed medicines take the place of the general "Supplements as prescribed"
    if ((D().meds || []).some(m => medRuns(m, d))) out = out.filter(h => h.id !== "meds");
    return out.concat(medHabits(d));
  }

  // ---------- tests the doctor asked for ----------
  // done when a report saved on or after the day it was added has that test (or ticked by hand for other tests)
  function testReport(t) {
    if (!t.key || t.done) return null;
    return (app.getState().reports || []).filter(r => !r.sample && (r.added || r.date) >= t.added && r.tests.some(x => x.key === t.key))
      .sort((a, b) => (a.added || a.date) < (b.added || b.date) ? -1 : 1)[0] || null;
  }
  function testDone(t) {
    if (t.done) return t.done;
    const r = testReport(t);
    return r ? (r.added || r.date) : null;
  }
  const testName = t => (t.key && window.ResetRules ? T(ResetRules.CATALOG[t.key].name) : t.name);
  const openTests = () => (D().tests || []).filter(t => on(t, today()) && !testDone(t));

  // ---------- saving ----------
  function put(k, v) {
    const st = app.getState();
    st.plan = { ...st.plan, doctor: { ...(st.plan.doctor || {}), [k]: v } };
    app.save({ plan: true }); app.render(); render();
  }
  const upsert = (k, item) => put(k, [...(D()[k] || []).filter(x => x.id !== item.id), { ...item, upd: Date.now() }]);
  function saveVisit(v) {
    const list = D().visits || visits().map(x => ({ ...x, added: x.added || today(), upd: Date.now() }));
    put("visits", [...list.filter(x => x.id !== v.id), { ...v, upd: Date.now() }]);
  }
  function remove(k, id) {
    if (k === "visits") { const v = visitById(id); if (v) saveVisit({ ...v, removed: today() }); return; }
    const x = (D()[k] || []).find(x => x.id === id); if (!x) return;
    // kept with an end date (not deleted), so past days keep it and another phone's copy can't bring it back
    upsert(k, { ...x, removed: today() });
  }

  // ---------- the Doctor visit screen ----------
  let confirm = null;
  const rowBtns = (k, id) => confirm === k + id
    ? `<button class="btn" type="button" data-dr-keep>Keep</button><button class="btn danger" type="button" data-dr-del="${k}:${id}">Remove</button>`
    : `<button class="btn" type="button" data-dr-ed="${k}:${id}">Edit</button><button class="btn" type="button" data-dr-ask="${k}:${id}">Remove</button>`;
  function medLine(m) {
    const parts = [T(PATNAME[m.pat]) + (m.pat === "week" ? " (" + wdName(m.wd) + ")" : "")];
    if (m.pat !== "sos" && m.pat !== "hs") parts.push(T(FOOD.find(f => f[0] === m.food)[1]));
    const end = medEnd(m);
    parts.push(end ? T(`Until ${fmtD(add(end, -1))}`) : T("Until your doctor stops it"));
    if (m.from > today()) parts.push(T(`Starts ${fmtD(m.from)}`));
    return parts.join(" · ");
  }
  // Preview (M1, M2): the salt typed from the strip, a medicine sharing it, and the Jan Aushadhi medicine with exactly the same salts.
  // Never a suggestion to switch: the doctor or pharmacist decides.
  const link = s => `<a href="${esc(s.u)}" target="_blank" rel="noopener" translate="no">${esc(s.t)}</a>`;
  function medInfo(m, twins) {
    const M = window.ResetMeds; if (!M || !m.salt) return "";
    const r = M.match(m.salt), p = r.p, rs = M.rupees, r0 = v => "₹" + Math.round(v).toLocaleString("en-IN"), out = [];
    if (!p.salts.length) return `<div class="medinfo"><p class="note">${esc(T("Salt not recognised. Write each salt with its strength, as on the strip: Metformin 500 mg."))}</p></div>`;
    out.push(`<p><span class="note">${esc(T("Contains:"))}</span> <span translate="no">${esc(p.salts.map(M.amtText).join(" + "))}</span>${p.slow ? ` <span class="note">${esc(T("(slow release)"))}</span>` : ""}</p>`);
    (twins[m.id] || []).forEach(t => { const o = (D().meds || []).find(x => x.id === t.id); if (o) out.push(`<p class="medwarn">${esc(T(`${medLabel(o)} also contains ${t.salts.join(", ")}. Ask your doctor whether you should take both.`))}</p>`); });
    const c = M.course(m), each = m.mrp && m.pack ? m.mrp / m.pack : null;
    const howMany = c ? T(c.month ? `For a month (${c.n} tablets, one each time):` : `For your course (${c.n} tablets, one each time):`) : "";
    if (r.kind === "keep") out.push(`<p class="note">${esc(T("Ask your doctor before changing the brand of this medicine: even small differences between brands can matter."))} ${link(M.SRC[r.src])}</p>`);
    else if (r.kind === "form") out.push(`<p class="note">${esc(T("Jan Aushadhi prices are shown for tablets and capsules only."))}</p>`);
    else if (r.kind === "wait") out.push(`<p class="note">${esc(T("Loading Jan Aushadhi prices…"))}</p>`);
    else if (r.kind === "nomatch") out.push(`<p class="note">${esc(T("No Jan Aushadhi medicine with exactly the same salts, strengths and type."))}</p>`);
    else {
      const h = r.hits[0];
      out.push(`<div class="medja"><p><b>${esc(T("Jan Aushadhi"))}</b> <span translate="no">${esc(h.name)}</span></p><p class="note">${esc(T(`${h.n} for ${rs(h.mrp)} (${rs(h.mrp / h.n)} each)`))}</p>
        ${r.hits.slice(1).map(x => `<p class="note"><span translate="no">${esc(x.name)}</span>: ${esc(T(`${x.n} for ${rs(x.mrp)} (${rs(x.mrp / x.n)} each)`))}</p>`).join("")}
        ${h.p.gr && !p.gr ? `<p class="note">${esc(T("This one is gastro-resistant. Check with your pharmacist that it is the same type as yours."))}</p>` : ""}</div>`);
      if (c) out.push(`<p>${esc(howMany)} ${esc(T(`about ${r0(c.n * h.mrp / h.n)} at Jan Aushadhi`))}${each ? esc(", " + T(`about ${r0(c.n * each)} with your brand`)) : ""}.</p>`);
    }
    if (r.kind !== "match" && each && c) out.push(`<p>${esc(howMany)} ${esc(T(`about ${r0(c.n * each)} with your brand`))}.</p>`);
    return `<div class="medinfo">${out.join("")}</div>`;
  }
  // once under the medicines: before switching, and where the prices come from
  function medNote(meds) {
    const M = window.ResetMeds; if (!M || !M.loaded() || !meds.some(m => m.salt && M.match(m.salt).kind === "match")) return "";
    return `<p class="note">${esc(T(`Ask your doctor or pharmacist before you switch. Jan Aushadhi MRP as of ${fmtD(M.asOf(), true)}; shops may sell for less.`))} ${link(M.SRC.ja)} · ${link(M.SRC.kendra)} · ${link(M.SRC.msd)}</p>`;
  }
  const fromVisit = x => { const v = x.visit && visitById(x.visit); return v ? T(`From the visit on ${fmtD(v.date)}`) : ""; };
  const sumBtn = id => `<button class="btn" type="button" data-dr-sum="${esc(id)}">${esc(T("Summary"))}</button>`;
  const repName = r => T(`Report of ${fmtD(r.date, true)}`);
  // the medicines card: on Doctor visit and on the Medicines page (3.24)
  const curMeds = () => { const d = today(); return (D().meds || []).filter(m => on(m, d) && (!medEnd(m) || d < medEnd(m))); };
  function medsCard() {
    const d = today(), dd = D(), meds = curMeds();
    const done = (dd.meds || []).filter(m => on(m, d) && medEnd(m) && d >= medEnd(m) && diff(medEnd(m), d) <= 30);
    const sub = (x, line) => esc([line, fromVisit(x)].filter(Boolean).join(" · "));
    const twins = window.ResetMeds ? ResetMeds.same(meds.filter(m => m.salt)) : {};
    if (window.ResetMeds && meds.some(m => m.salt) && !ResetMeds.loaded()) ResetMeds.load().then(render).catch(() => {});
    return `<div class="card drcard"><h3>Medicines</h3>
        ${meds.length ? meds.map(m => `<div class="rep"><div><b>${esc(medLabel(m))}</b><div class="note">${sub(m, medLine(m))}</div></div><div class="row">${rowBtns("meds", m.id)}</div>${medInfo(m, twins)}</div>`).join("") + medNote(meds) : `<p class="note">No medicines added. Each one you add shows on Today at the right meal, to tick like your other habits.</p>`}
        ${done.length ? `<p class="note"><b>${esc(T("Finished:"))}</b> <span translate="no">${done.map(m => esc(medLabel(m))).join(", ")}</span></p>` : ""}
        <button class="btn primary" type="button" data-dr="addmed">Add a medicine</button></div>`;
  }
  function render() {
    if (window.MedsPage) MedsPage.render();
    const el = document.getElementById("drBody"); if (!el) return;
    const d = today(), dd = D();
    const adv = (dd.advice || []).filter(a => advOn(a, d));
    const tests = (dd.tests || []).filter(t => on(t, d)).sort((a, b) => a.due < b.due ? -1 : 1);
    const up = upcoming(), past = visits().filter(v => v.date < d || (v.date === d && v !== up));
    const sub = (x, line) => esc([line, fromVisit(x)].filter(Boolean).join(" · "));
    el.innerHTML = `
      <p class="note">Add what your doctor told you. Your plan follows your doctor's advice over the app's own. The app never suggests or changes medicines or doses.</p>
      ${up ? upcomingCard(up) : ""}
      <button class="btn primary drwide" type="button" data-dr="addvisit">Add a visit</button>
      ${medsCard()}
      <button class="btn drwide" type="button" data-meds-open="search">Search medicine: salt and Jan Aushadhi price</button>
      <div class="card drcard"><h3>Your doctor's advice</h3>
        ${adv.length ? adv.map(a => `<div class="rep"><div><b>${esc(advLabel(a))}</b><div class="note">${sub(a, advLine(a))}</div></div><div class="row">${rowBtns("advice", a.id)}</div></div>`).join("") : `<p class="note">No advice added. Advice changes your daily habits, for example less salt, or no exercise for now.</p>`}
        <button class="btn primary" type="button" data-dr="addadv">Add advice</button></div>
      <div class="card drcard"><h3>Tests your doctor asked for</h3>
        ${tests.length ? tests.map(t => `<div class="rep"><div><b>${esc(testName(t))}</b><div class="note">${sub(t, testState(t))}</div></div><div class="row">${!t.key && !testDone(t) ? `<button class="btn" type="button" data-dr-done="${t.id}">Done</button>` : ""}${rowBtns("tests", t.id)}</div></div>`).join("") : `<p class="note">No tests added. When you upload a report with these tests, they are ticked off by themselves.</p>`}
        <button class="btn primary" type="button" data-dr="addtest">Add a test</button></div>
      ${past.length || loose().length ? `<h2 class="h3">${esc(T("Your visits"))}</h2>${past.map(visitCard).join("")}${loose().length ? visitCard(null) : ""}` : ""}`;
  }
  // items not linked to a recorded visit (added before 3.9, or with "No visit recorded")
  const loose = () => ["meds", "advice", "tests"].flatMap(k => (D()[k] || []).filter(x => !x.removed && !(x.visit && visitById(x.visit))));
  // what one visit holds: the reports it looked at, what was prescribed and advised, the tests asked and the report that answered them
  function visitCard(v) {
    // a visit keeps everything it prescribed, also what later changed or stopped (not items removed the day they were added: mistakes)
    const dd = D(), mine = k => (dd[k] || []).filter(x => v ? x.visit === v.id && (!x.removed || x.removed > (x.added || "")) : !x.removed && !(x.visit && visitById(x.visit)));
    const ended = (x, k) => !x.removed ? "" : ` <span class="note">(${esc(x.replacedBy ? T(`Changed on ${fmtD(x.removed)}`) : k === "tests" ? T(`Removed on ${fmtD(x.removed)}`) : T(`Stopped on ${fmtD(x.removed)}`))})</span>`;
    const reps = v ? (v.reports || []).map(repById).filter(Boolean) : [];
    const meds = mine("meds"), adv = mine("advice"), tests = mine("tests");
    const line = (label, body) => body ? `<div class="drline"><span class="note">${esc(T(label))}</span>${body}</div>` : "";
    return `<div class="card drcard drvisit">${v ? `<h3>${esc(visitName(v))}</h3>${v.why ? `<p>${esc(v.why)}</p>` : ""}${v.note ? `<p class="note">${esc(v.note)}</p>` : ""}` : `<h3>${esc(T("Earlier advice"))}</h3><p class="note">${esc(T("Added before visits were recorded, or without a visit."))}</p>`}
      ${line("Looked at:", reps.map(r => `<div class="drrow"><span>${esc(repName(r))}</span>${sumBtn(r.id)}</div>`).join(""))}
      ${line("Prescribed:", meds.map(m => `<p><span translate="no">${esc(medLabel(m))}</span>${ended(m, "meds")}</p>`).join(""))}
      ${line("Advice:", adv.map(a => `<p>${esc(advLabel(a))}${ended(a, "advice")}</p>`).join(""))}
      ${line("Tests asked:", tests.map(t => { const rp = testReport(t); return `<div class="drrow"><span><b>${esc(testName(t))}</b> <span class="note">${esc(rp ? T(`Done in the report of ${fmtD(rp.date, true)}`) : testState(t))}</span>${ended(t, "tests")}</span>${rp ? sumBtn(rp.id) : ""}</div>`; }).join(""))}
      ${v ? `<div class="row">${confirm === "visits" + v.id ? `<button class="btn" type="button" data-dr-keep>Keep</button><button class="btn danger" type="button" data-dr-del="visits:${v.id}">Remove</button>` : `<button class="btn" type="button" data-dr-edit="${v.id}">Edit</button><button class="btn" type="button" data-dr-ask="visits:${v.id}">Remove</button>`}</div>` : ""}</div>`;
  }
  // the coming visit: when, and what to take
  function upcomingCard(v) {
    const reps = (v.reports && v.reports.length ? v.reports : likelyReports(v.date)).map(repById).filter(Boolean);
    const open = openTests();
    return `<div class="card drcard drnext"><span class="eyebrow">${esc(T("Next visit"))}</span><h3>${esc(visitWhen(v.date))}</h3>
      <p class="note">${esc(visitName(v))}${v.why ? " · " + esc(v.why) : ""}</p>${v.note ? `<p class="note">${esc(v.note)}</p>` : ""}
      ${reps.length ? `<div class="drline"><span class="note">${esc(T("Take these reports:"))}</span>${reps.map(r => `<div class="drrow"><span>${esc(repName(r))}</span>${sumBtn(r.id)}</div>`).join("")}</div>` : ""}
      ${open.length ? `<div class="drline"><span class="note">${esc(T("Tests not done yet:"))}</span><p>${open.map(t => esc(testName(t))).join(", ")}</p></div>` : ""}
      <div class="row"><button class="btn" type="button" data-dr-edit="${v.id}">Edit</button></div></div>`;
  }
  const wdShort = i => new Date(2026, 0, 4 + i).toLocaleDateString(loc(), { weekday: "short" });
  function advLine(a) {
    const parts = [];
    if (a.kind === "custom") { parts.push(fmt(a.at || "9:00")); if (a.wds) parts.push(a.wds.map(wdShort).join(", ")); }
    parts.push(a.days ? T(`Until ${fmtD(advLast(a))}`) : T("Until your doctor says"));
    return parts.join(" · ");
  }
  function visitWhen(date) {
    const n = diff(today(), date);
    return n === 0 ? T("Doctor visit today") : n === 1 ? T("Doctor visit tomorrow") : T(`Doctor visit in ${n} days`);
  }
  function testState(t) {
    const dn = testDone(t);
    if (dn) return T(`Done on ${fmtD(dn)}`);
    return t.due < today() ? T(`Was due ${fmtD(t.due)}`) : T(`Due by ${fmtD(t.due)}`);
  }

  // ---------- forms (one slide-up sheet) ----------
  const sheet = document.createElement("div");
  sheet.className = "addsheet"; sheet.id = "drSheet"; sheet.hidden = true;
  document.body.appendChild(sheet);
  const opt = (v, label, sel) => `<option value="${v}"${sel ? " selected" : ""}>${esc(T(label))}</option>`;
  // which visit a medicine, advice or test came from (the latest visit up to today is picked if it was in the last 60 days)
  function visitPick(cur) {
    const lp = lastPast(), pick = cur !== undefined ? (cur && visitById(cur) ? cur : "") : lp && diff(lp.date, today()) <= 60 ? lp.id : "";
    const vs = visits().filter(v => v.date <= today() || v.id === pick);
    return `<label class="f" for="drFromVis">From which visit<select id="drFromVis">${vs.map(v => `<option value="${esc(v.id)}"${v.id === pick ? " selected" : ""}>${esc(visitName(v))}</option>`).join("")}<option value=""${pick ? "" : " selected"}>${esc(T("No visit recorded"))}</option></select></label>`;
  }
  function repTicks(ids) {
    const rs = reports();
    if (!rs.length) return `<p class="note">${esc(T("No reports uploaded yet."))}</p>`;
    return rs.map(r => `<label><input type="checkbox" name="drVRep" value="${esc(r.id)}"${ids.includes(r.id) ? " checked" : ""}><span>${esc(repName(r))}${r.lab ? ` <span class="note" translate="no">${esc(r.lab)}</span>` : ""}</span></label>`).join("");
  }
  let forceRep = null; // a report the visit form must keep ticked (after an upload)
  function form(kind, opts) {
    const d = today(), wd = parse(d).getDay(), ed = opts && opts.item, vp = () => visitPick(ed ? ed.visit || "" : undefined);
    let title = "", body = "";
    if (kind === "visit") {
      const v = opts && opts.id ? visitById(opts.id) : null;
      forceRep = opts && opts.report || null;
      const date = v ? v.date : d, ticks = v ? (v.reports || []) : [...new Set([...likelyReports(date), ...(forceRep ? [forceRep] : [])])];
      title = v ? "Edit visit" : "Add a visit";
      body = `<input type="hidden" id="drVId" value="${v ? esc(v.id) : ""}">
        <label class="f" for="drVDate">Date<input type="date" id="drVDate" value="${date}"></label>
        <label class="f" for="drVDoc">Doctor's name (optional)<input type="text" id="drVDoc" maxlength="40" autocomplete="off" value="${v && v.doctor ? esc(v.doctor) : ""}"></label>
        <label class="f" for="drVWhy">Reason (optional)<input type="text" id="drVWhy" maxlength="60" autocomplete="off" placeholder="${esc(T("Check-up, sugar, thyroid"))}" value="${v && v.why ? esc(v.why) : ""}"></label>
        <label class="f" for="drVNote">Note (optional)<input type="text" id="drVNote" maxlength="80" autocomplete="off" value="${v && v.note ? esc(v.note) : ""}"></label>
        <fieldset class="drreps"><legend>Reports the doctor looked at</legend><div id="drVReps">${repTicks(ticks)}</div></fieldset>
        <p class="note">After saving, add what the doctor said: medicines, advice and tests. They are linked to this visit.</p>`;
    } else if (kind === "med") {
      title = ed ? "Edit medicine" : "Add a medicine";
      body = `${vp()}<p class="note">Copy it exactly as written on your prescription. If anything is unclear, ask your doctor or pharmacist.</p>
        <label class="f" for="drName">Medicine name<input type="text" id="drName" maxlength="60" required autocomplete="off"></label>
        <label class="f" for="drStr">Strength (optional)<input type="text" id="drStr" maxlength="30" placeholder="500 mg, 60,000 IU" autocomplete="off"></label>
        <label class="f" for="drSalt">What's in it (optional)<input type="text" id="drSalt" maxlength="120" placeholder="Metformin 500 mg SR" autocomplete="off" translate="no"></label>
        <p class="note">Copy the salt and strength printed on the strip or box, with letters like SR or ER. The app then shows the Jan Aushadhi medicine with exactly the same salts, and its price.</p>
        <div class="fields"><label class="f" for="drMrp">Price on the strip, ₹ (optional)<input type="number" inputmode="decimal" id="drMrp" min="0" max="100000" step="0.01"></label>
        <label class="f" for="drPack">Tablets in the strip<input type="number" inputmode="numeric" id="drPack" min="1" max="1000"></label></div>
        <label class="f" for="drPat">How often<select id="drPat">${PAT.map((p, i) => opt(p[0], p[1], i === 0)).join("")}</select></label>
        <label class="f" for="drWd" id="drWdBox" hidden>Day of the week<select id="drWd">${[0, 1, 2, 3, 4, 5, 6].map(i => `<option value="${i}"${i === wd ? " selected" : ""}>${esc(wdName(i))}</option>`).join("")}</select></label>
        <label class="f" for="drFood" id="drFoodBox">Food<select id="drFood">${FOOD.map((f, i) => opt(f[0], f[1], i === 0)).join("")}</select></label>
        <div class="fields"><label class="f" for="drFrom">Start date<input type="date" id="drFrom" value="${d}"></label>
        <label class="f" for="drDays">For how many days<input type="number" inputmode="numeric" id="drDays" min="1" max="365" placeholder="${esc(T("Until stopped"))}"></label></div>
        <p class="note">Leave days empty if your doctor said to keep taking it.</p>`;
    } else if (kind === "adv") {
      title = ed ? "Edit advice" : "Add advice";
      body = `${vp()}<div class="drpick" role="radiogroup" aria-label="${esc(T("Advice"))}">${ADV.map((a, i) => `<label class="drrad"><input type="radio" name="drAdv" value="${a[0]}"${i === 0 ? " checked" : ""}><span>${esc(T(a[1]))}</span></label>`).join("")}</div>
        <label class="f" for="drMin" id="drMinBox" hidden>Minutes a day<input type="number" inputmode="numeric" id="drMin" min="5" max="120" value="30"></label>
        <div id="drCustomBox" hidden class="drcol"><label class="f" for="drText">What your doctor said<input type="text" id="drText" maxlength="70" autocomplete="off"></label>
        <label class="f" for="drAt">Time to remind you<input type="time" id="drAt" value="09:00"></label>
        <fieldset class="drdays"><legend>Which days</legend>${[1, 2, 3, 4, 5, 6, 0].map(i => `<label><input type="checkbox" name="drWds" value="${i}" checked><span>${esc(wdShort(i))}</span></label>`).join("")}</fieldset></div>
        <label class="f" for="drFoods" id="drFoodsBox" hidden>Foods, as your doctor said<input type="text" id="drFoods" maxlength="80" autocomplete="off" placeholder="${esc(T("Separate them with commas"))}"></label>
        <label class="f" for="drAdvDays">For how many days<input type="number" inputmode="numeric" id="drAdvDays" min="1" max="365" placeholder="${esc(T("Until your doctor says"))}"></label>
        <p class="note">Your doctor's advice replaces the app's own habit where they overlap.</p>`;
    } else {
      title = ed ? "Edit test" : "Add a test";
      const R = window.ResetRules, keys = R ? Object.keys(R.CATALOG).sort((a, b) => T(R.CATALOG[a].name).localeCompare(T(R.CATALOG[b].name))) : [];
      body = `${vp()}<label class="f" for="drTest">Test<select id="drTest">${keys.map(k => `<option value="${k}">${esc(T(R.CATALOG[k].name))}</option>`).join("")}<option value="">${esc(T("Another test"))}</option></select></label>
        <label class="f" for="drTestName" id="drTestNameBox" hidden>Test name<input type="text" id="drTestName" maxlength="50" autocomplete="off"></label>
        <label class="f" for="drDue">Due by<input type="date" id="drDue" value="${add(d, 28)}" min="${d}"></label>`;
    }
    sheet.innerHTML = `<div class="backdrop" data-dr="close"></div><form class="addpanel drform" data-kind="${kind}" role="dialog" aria-modal="true" aria-labelledby="drTitle">
      <div class="top"><h2 id="drTitle">${esc(T(title))}</h2><button class="iconbtn" type="button" data-dr="close" aria-label="${esc(T("Close"))}">×</button></div>
      ${ed ? `<input type="hidden" id="drEditId" value="${esc(ed.id)}">` : ""}${body}${ed && kind !== "test" ? `<p class="note">${esc(T("A change counts from today. Past days keep what you had."))}</p>` : ""}<div class="row"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-dr="close">Cancel</button></div></form>`;
    sheet.hidden = false;
    if (ed) fill(kind, ed);
    const first = sheet.querySelector("input:not([type=radio]),select"); if (first) first.focus();
  }
  // an edit form starts with the item as it is
  function fill(kind, x) {
    const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined && v !== null) { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); } };
    const hm = t => (t || "9:00").padStart(5, "0");
    if (kind === "med") { set("drName", x.name); set("drStr", x.str || ""); set("drSalt", x.salt || ""); set("drMrp", x.mrp || ""); set("drPack", x.pack || ""); set("drPat", x.pat); set("drWd", x.wd); set("drFood", x.food); set("drFrom", x.from); set("drDays", x.days || ""); }
    else if (kind === "adv") {
      const rb = sheet.querySelector(`input[name=drAdv][value="${x.kind}"]`); if (rb) { rb.checked = true; rb.dispatchEvent(new Event("change", { bubbles: true })); }
      if (x.kind === "walk") set("drMin", x.n);
      if (x.kind === "custom") { set("drText", x.text); set("drAt", hm(x.at)); sheet.querySelectorAll("input[name=drWds]").forEach(c => { c.checked = !x.wds || x.wds.includes(Number(c.value)); }); }
      if (x.kind === "avoid" || x.kind === "eat") set("drFoods", x.text);
      set("drAdvDays", x.days || "");
    } else { set("drTest", x.key || ""); set("drTestName", x.name || ""); set("drDue", x.due); const due = document.getElementById("drDue"); if (due && x.due < due.min) due.min = x.due; }
  }
  // Saving an edit. A change to what is taken or done ends the old item yesterday and starts the new one today,
  // so past days keep what they had. Only the visit link, the name or a test's details: corrected in place.
  const SAME = { meds: ["str", "pat", "food", "wd", "from", "days"], advice: ["kind", "n", "text", "at", "wds", "days"], tests: [] };
  function saveEdit(k, old, nu) {
    const d = today(), eq = f => JSON.stringify(old[f] ?? null) === JSON.stringify(nu[f] ?? null);
    if (old.added >= d || SAME[k].every(eq)) { upsert(k, { ...old, ...nu, id: old.id, added: old.added }); return; }
    const id = newId(), item = { ...nu, id, added: d, replaces: old.id, ...(k === "advice" ? { from: old.from || old.added } : {}) };
    // today's ticks move to the new item's habits
    const st = app.getState(), done = st.days[d];
    const moved = done && done.some(h => h.startsWith("dr-" + old.id));
    if (moved) st.days[d] = done.map(h => h.startsWith("dr-" + old.id) ? "dr-" + id + h.slice(3 + old.id.length) : h);
    upsert(k, { ...old, removed: d, replacedBy: id }); upsert(k, item);
    if (moved) app.save({ day: d });
  }
  const close = () => { sheet.hidden = true; sheet.innerHTML = ""; };
  sheet.addEventListener("change", e => {
    if (e.target.id === "drPat") { const p = e.target.value; document.getElementById("drWdBox").hidden = p !== "week"; document.getElementById("drFoodBox").hidden = p === "sos" || p === "hs"; }
    if (e.target.name === "drAdv") { const k = e.target.value; document.getElementById("drMinBox").hidden = k !== "walk"; document.getElementById("drCustomBox").hidden = k !== "custom"; document.getElementById("drFoodsBox").hidden = k !== "avoid" && k !== "eat"; }
    if (e.target.id === "drTest") document.getElementById("drTestNameBox").hidden = e.target.value !== "";
    // a new visit's date picks the reports since the visit before it
    if (e.target.id === "drVDate" && !document.getElementById("drVId").value && e.target.value) {
      const ids = new Set([...likelyReports(e.target.value), ...(forceRep ? [forceRep] : [])]);
      document.querySelectorAll("input[name=drVRep]").forEach(c => { c.checked = ids.has(c.value); });
    }
  });
  sheet.addEventListener("click", e => { if (e.target.closest("[data-dr='close']")) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !sheet.hidden) close(); });
  sheet.addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, kind = f.dataset.kind, val = id => document.getElementById(id).value.trim(), d = today();
    const vis = document.getElementById("drFromVis") ? val("drFromVis") || null : null;
    const eid = document.getElementById("drEditId") ? val("drEditId") : "", key3 = { med: "meds", adv: "advice", test: "tests" }[kind];
    const old = eid ? (D()[key3] || []).find(x => x.id === eid) : null;
    if (kind === "visit") {
      const date = val("drVDate"); if (!date) { app.toast(T("Add the date")); return; }
      const id = val("drVId") || newId(), old = visitById(id) || {};
      saveVisit({ ...old, id, date, doctor: val("drVDoc"), why: val("drVWhy"), note: val("drVNote"), reports: [...f.querySelectorAll("input[name=drVRep]:checked")].map(c => c.value), added: old.added || d });
      app.toast(T(date > d ? "Visit saved. It shows on Today 3 days before." : "Visit saved"));
    } else if (kind === "med") {
      const name = val("drName"), days = val("drDays"), from = val("drFrom") || d, pat = val("drPat");
      if (!name) { app.toast(T("Add the medicine name")); return; }
      if (days && !(Number(days) >= 1 && Number(days) <= 365)) { app.toast(T("Days: 1 to 365, or leave it empty")); return; }
      const mrp = val("drMrp"), pack = val("drPack");
      if ((mrp && !(Number(mrp) > 0)) || (pack && !(Number(pack) >= 1))) { app.toast(T("Check the price and the number of tablets")); return; }
      const m = { name, str: val("drStr"), salt: val("drSalt"), mrp: mrp ? Number(mrp) : null, pack: pack ? Math.round(Number(pack)) : null, pat, food: val("drFood"), wd: pat === "week" ? Number(val("drWd")) : null, from, days: days ? Number(days) : null, visit: vis };
      if (old) { saveEdit("meds", old, m); app.toast(T("Saved")); }
      else { upsert("meds", { ...m, id: newId(), added: d }); app.toast(T("Medicine added. It shows on Today.")); }
    } else if (kind === "adv") {
      const k = f.querySelector("input[name=drAdv]:checked").value, item = { id: newId(), kind: k, added: d, visit: vis };
      if (k === "walk") { const n = Number(val("drMin")); if (!(n >= 5 && n <= 120)) { app.toast(T("Minutes: 5 to 120")); return; } item.n = Math.round(n); }
      if (k === "custom") {
        item.text = val("drText"); item.at = val("drAt").replace(/^0(\d)/, "$1") || "9:00"; if (!item.text) { app.toast(T("Write what your doctor said")); return; }
        const w = [...f.querySelectorAll("input[name=drWds]:checked")].map(x => Number(x.value)).sort();
        if (!w.length) { app.toast(T("Pick at least one day")); return; }
        if (w.length < 7) item.wds = w;
      }
      if (k === "avoid" || k === "eat") { item.text = val("drFoods"); if (!item.text) { app.toast(T("Write the foods")); return; } }
      const ad = val("drAdvDays");
      if (ad && !(Number(ad) >= 1 && Number(ad) <= 365)) { app.toast(T("Days: 1 to 365, or leave it empty")); return; }
      if (ad) item.days = Number(ad);
      // one of each kind: a new one replaces the old
      (D().advice || []).filter(a => k !== "custom" && a.kind === k && advOn(a, d) && (!old || a.id !== old.id)).forEach(a => remove("advice", a.id));
      if (old) { const { id, added, ...nu } = item; saveEdit("advice", old, nu); app.toast(T("Saved")); }
      else { upsert("advice", item); app.toast(T("Advice added. Your plan follows it from today.")); }
    } else {
      const key = val("drTest"), name = val("drTestName"), due = val("drDue");
      if (!key && !name) { app.toast(T("Add the test name")); return; }
      if (!due) { app.toast(T("Add the date")); return; }
      const t = { key: key || null, name: key ? "" : name, due, visit: vis };
      if (old) { saveEdit("tests", old, t); app.toast(T("Saved")); }
      else { upsert("tests", { ...t, id: newId(), added: d }); app.toast(T("Test added")); }
    }
    close();
  });

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-dr],[data-dr-ask],[data-dr-del],[data-dr-keep],[data-dr-done],[data-dr-open],[data-dr-asked],[data-dr-edit],[data-dr-sum],[data-dr-ed]");
    if (!b || b.closest("#drSheet")) return;
    if (b.dataset.drOpen !== undefined) { open(); return; }
    if (b.dataset.drAsked) { // "Did a doctor ask for these tests?" after an upload
      const [ans, id] = b.dataset.drAsked.split(":");
      put("asked", [...new Set([...(D().asked || []), id])]);
      if (ans === "yes") { open(); form("visit", { report: id }); }
      return;
    }
    if (b.dataset.drEd) {
      const [k, id] = b.dataset.drEd.split(":"), x = (D()[k] || []).find(x => x.id === id);
      if (x) form({ meds: "med", advice: "adv", tests: "test" }[k], { item: x });
      return;
    }
    if (b.dataset.drEdit) { form("visit", { id: b.dataset.drEdit }); return; }
    if (b.dataset.drSum) { if (window.HealthUI && HealthUI.showSummary) HealthUI.showSummary(b.dataset.drSum); return; }
    if (b.dataset.drAsk) { confirm = b.dataset.drAsk.replace(":", ""); render(); return; }
    if (b.dataset.drKeep !== undefined) { confirm = null; render(); return; }
    if (b.dataset.drDel) { const [k, id] = b.dataset.drDel.split(":"); confirm = null; remove(k, id); return; }
    if (b.dataset.drDone) { const t = (D().tests || []).find(x => x.id === b.dataset.drDone); if (t) upsert("tests", { ...t, done: today() }); return; }
    const a = b.dataset.dr;
    if (a === "addmed") form("med");
    else if (a === "addadv") form("adv");
    else if (a === "addtest") form("test");
    else if (a === "addvisit") form("visit");
  });

  function open() { confirm = null; render(); app.show("doctor"); }

  // ---------- cards used on other screens ----------
  // Today: the visit in the next 3 days, and tests the doctor asked for that are due within a week
  function todayHTML() {
    const d = today(), v = upcoming(), parts = [];
    const soon = v && diff(d, v.date) <= 3;
    if (soon) {
      const reps = (v.reports && v.reports.length ? v.reports : likelyReports(v.date)).map(repById).filter(Boolean);
      parts.push(`<h3>${esc(visitWhen(v.date))}</h3>${v.doctor || v.why ? `<p class="note">${esc([v.doctor, v.why].filter(Boolean).join(" · "))}</p>` : ""}${v.note ? `<p class="note">${esc(v.note)}</p>` : ""}
        ${reps.length ? `<p><span class="note">${esc(T("Take these reports:"))}</span> ${reps.map(r => esc(repName(r))).join(", ")}</p>` : ""}`);
    }
    const due = openTests().filter(t => diff(d, t.due) <= 7);
    if (due.length) parts.push(`<p><span class="note">${esc(T("Tests your doctor asked for"))}:</span><br>${due.map(t => `<b>${esc(testName(t))}</b> <span class="note">${esc(testState(t))}</span>`).join("<br>")}</p>`);
    if (!parts.length) return "";
    const q = soon && window.BodyMap && (app.getState().reports || []).length;
    return `<div class="card drtoday"><span class="eyebrow">${esc(T("Your doctor"))}</span>${parts.join("")}
      <div class="row">${q ? `<button class="btn" type="button" data-dr-q>${esc(T("Questions for your doctor"))}</button>` : ""}<button class="btn" type="button" data-dr-open>${esc(T("Doctor visit"))}</button></div></div>`;
  }
  // Results → Tests: the doctor's list comes before the app's own schedule
  function testsHTML() {
    const t = (D().tests || []).filter(x => on(x, today())).sort((a, b) => a.due < b.due ? -1 : 1);
    if (!t.length) return `<button type="button" class="planline" data-dr-open>${esc(T("Did your doctor ask for tests? Add them in Doctor visit."))}</button>`;
    return `<div class="sect"><h2 class="h3">${esc(T("Tests your doctor asked for"))}</h2><div class="card" style="padding:2px 14px">
      ${t.map(x => `<div class="rep"><div><b>${esc(testName(x))}</b><div class="note">${esc(testState(x))}</div></div></div>`).join("")}
      <p class="note" style="padding:8px 0">${esc(T("Your doctor's dates come first. The dates below are general guidance."))}</p></div></div>`;
  }
  // Results, right after an upload
  function askHTML(reportId) {
    if (!reportId || (D().asked || []).includes(reportId)) return "";
    return `<div class="card drask"><b>${esc(T("Did a doctor ask for these tests?"))}</b><span class="note">${esc(T("Add what your doctor said: medicines, advice and the next tests. Your plan follows it."))}</span>
      <div class="row"><button class="btn primary" type="button" data-dr-asked="yes:${esc(reportId)}">${esc(T("Yes, add it"))}</button><button class="btn" type="button" data-dr-asked="no:${esc(reportId)}">${esc(T("No, my own tests"))}</button></div></div>`;
  }
  // Plan: what the doctor said, above the phases
  function planHTML() {
    const d = today(), dd = D();
    const meds = (dd.meds || []).filter(m => on(m, d) && (!medEnd(m) || d < medEnd(m))), adv = (dd.advice || []).filter(a => advOn(a, d));
    if (!meds.length && !adv.length) return "";
    return `<div class="card ph"><span class="eyebrow">${esc(T("From your doctor"))}</span><h3>${esc(T("Your doctor's advice comes first"))}</h3>
      ${meds.length ? `<p class="note"><b>${esc(T("Medicines:"))}</b> ${meds.map(m => esc(medLabel(m)) + " (" + esc(medLine(m)) + ")").join("; ")}.</p>` : ""}
      ${adv.length ? `<p class="note"><b>${esc(T("Advice:"))}</b> ${adv.map(a => esc(advLabel(a))).join("; ")}.</p>` : ""}
      <button type="button" class="linkbtn" data-dr-open>${esc(T("Open Doctor visit"))}</button></div>`;
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-dr-q]") && window.BodyMap) BodyMap.open(true); });

  // Plan: extra lines for a phase (dates a..b): "no exercise" while it lasts, and the tests due in it.
  // Open tests count from today (an overdue one shows in the current phase); done ones stay in the phase they were due.
  function phaseExtras(a, b) {
    const d = today(), out = [], dr = `<span class="mk dr">${esc(T("from your doctor"))}</span>`;
    const rest = (D().advice || []).find(x => x.kind === "rest" && advOver(x, a > d ? a : d, b));
    if (rest && b >= d) out.push(`<li>${esc(T("No exercise for now"))} ${dr} <span class="note">(${esc(advLast(rest) ? T(`Until ${fmtD(advLast(rest))}`) : T("Until your doctor says"))})</span></li>`);
    (D().tests || []).filter(t => on(t, d) || (testDone(t) && !t.removed)).forEach(t => {
      const dn = testDone(t), at = dn ? t.due : (t.due > d ? t.due : d);
      if (at >= a && at <= b) out.push(`<li>${esc(T(`${testName(t)} test`))} ${dr} <span class="note">(${esc(testState(t))})</span></li>`);
    });
    return out.join("");
  }
  // calendar: open tests the doctor asked for, as an all-day event on the due date with alarms 3 days before and on the day
  const calTests = () => openTests().filter(t => t.due >= today()).map(t => ({ id: t.id, name: testName(t), due: t.due }));
  // Results → Overview: the doctor's food advice, above the app's general eat / avoid lists
  function foodHTML() {
    const d = today(), adv = (D().advice || []).filter(a => advOn(a, d) && ["avoid", "eat", "oil", "alcohol", "veg", "salt", "sugar"].includes(a.kind));
    if (!adv.length) return "";
    return `<div class="card drcard"><span class="eyebrow">${esc(T("Your doctor says"))}</span>${adv.map(a => `<p>${esc(advLabel(a))} <span class="note">(${esc(advLine(a))})</span></p>`).join("")}
      <p class="note">${esc(T("Your doctor's advice comes first. The lists below are general guidance."))}</p></div>`;
  }
  // A report's link to visits: looked at in a visit, and a follow-up to the visits whose tests it has
  function reportLinks(id) {
    const out = visits().filter(v => (v.reports || []).includes(id)).map(v => T(`Seen at the visit on ${visitName(v)}`));
    const by = new Map();
    (D().tests || []).filter(t => !t.removed && t.visit && visitById(t.visit)).forEach(t => {
      const rp = testReport(t); if (!rp || rp.id !== id) return;
      const e = by.get(t.visit) || []; e.push(testName(t)); by.set(t.visit, e);
    });
    by.forEach((names, vid) => out.push(T(`Follow-up to the visit on ${visitName(visitById(vid))}`) + ": " + names.join(", ")));
    return out;
  }
  const reportLinksHTML = id => { const l = reportLinks(id); return l.length ? `<div class="drlinks">${l.map(x => `<p class="note">${esc(x)}</p>`).join("")}</div>` : ""; };
  // a name for a doctor habit id, for Trends
  function name(id) {
    if (id === "dr-salt") return T("Less salt");
    if (id === "dr-sugar") return T("No added sugar");
    if (id === "dr-oil") return T("Less oil and fried food");
    if (id === "dr-alcohol") return T("No alcohol");
    if (id === "dr-veg") return T("More vegetables and fibre");
    if (id === "dr-avoid") return T("Foods to avoid");
    if (id === "dr-eat") return T("Foods to eat");
    const dd = D(), m = (dd.meds || []).find(m => id.startsWith("dr-" + m.id + "-"));
    if (m) return medLabel(m) + (m.replacedBy && m.removed ? " (" + T(`Until ${fmtD(add(m.removed, -1))}`) + ")" : "");
    const a = (dd.advice || []).find(a => id === "dr-" + a.id);
    return a ? a.text : "";
  }

  window.addEventListener("langchange", () => { render(); if (!sheet.hidden) close(); });

  window.ResetDoctor = { medsCard, curMeds, visits, reportLinks, reportLinksHTML, phaseExtras, calTests, foodHTML, courses, courseLi, medLabel, name, apply, advice, medHabits, open, render, todayHTML, testsHTML, askHTML, planHTML, PAT, ADV, testDone };
})();
