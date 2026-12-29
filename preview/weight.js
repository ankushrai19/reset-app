// ResetWeight (3.13): a weight goal (lose, gain or keep) on top of the weigh-ins in state.body.
// Saved as profile.goal = { kind: "lose"|"gain"|"keep", target, from, startW } (inside profile, so the Firestore rules don't change).
// No habits change, so past days keep their plan. Never calories or diets: only progress against the target.
// Sources (checked 24 Dec 2026):
//  - ICMR–NIN Dietary Guidelines for Indians 2024, pp. 62–67: for Asians a BMI of 18.5 to 23 is normal, 23 to 27.5 overweight,
//    above 27.5 obesity; "Weight reduction should be gradual… A reduction of half a kilogram body weight per week is considered
//    to be safe. Approaches of rapid weight loss… should be avoided." Under 18.5 is undernourished (underweight).
//  - MedlinePlus, Weight loss - unintentional: see your provider after losing more than 4.5 kg or 5% of your normal body weight
//    over 6 to 12 months without knowing the reason.
// No source that can be opened gives a safe rate for gaining weight, so a gain goal shows progress only.
(function () {
  const r1 = x => Math.round(x * 10) / 10;
  const fmt = x => String(r1(x));
  const LO = 18.5, HI = 23, OBESE = 27.5, FAST = 1;   // FAST: kg a week, twice the 0.5 kg ICMR–NIN calls safe (weekly weigh-ins jump around)
  const dd = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const plus = (d, n) => { const t = new Date(Date.parse(d) + n * 864e5); return t.toISOString().slice(0, 10); };

  const bmi = (w, hcm) => (w > 0 && hcm > 0 ? r1(w / (hcm / 100) ** 2) : null);
  const band = b => (b == null ? null : b < LO ? "under" : b < HI ? "healthy" : b <= OBESE ? "over" : "obese");
  // a healthy weight for a height (BMI 18.5 to 23)
  const healthy = hcm => (hcm > 0 ? { lo: Math.ceil(LO * (hcm / 100) ** 2 * 10) / 10, hi: Math.floor(HI * (hcm / 100) ** 2 * 10) / 10 } : null);
  const weighins = body => Object.keys(body || {}).filter(d => body[d] && body[d].w != null).sort().map(d => ({ d, w: body[d].w }));
  const current = s => { const w = weighins(s.body); return w.length ? w.at(-1).w : (s.profile || {}).weight || null; };

  // why a goal can't be saved (null = fine)
  function check(kind, target, s) {
    const pf = s.profile || {}, w = current(s), h = healthy(pf.height);
    if (!kind) return null;
    if (!w) return { k: "weight" };
    if (kind === "keep") return null;
    if (!h) return { k: "height" };
    if (!(target >= 25 && target <= 250)) return { k: "number" };
    if (kind === "lose" && target >= w) return { k: "notbelow", w };
    if (kind === "gain" && target <= w) return { k: "notabove", w };
    if (target < h.lo) return { k: "low", lo: h.lo };
    if (target > h.hi && kind === "gain") return { k: "high", hi: h.hi };
    return null;
  }
  function make(kind, target, s, today) {
    const old = (s.profile || {}).goal, w = current(s);
    if (old && old.kind === kind && kind !== "keep") return { ...old, target: r1(target) };   // a new target keeps the start
    return { kind, target: kind === "keep" ? w : r1(target), from: today, startW: w };
  }

  // progress since the goal was set
  function progress(s, today) {
    const g = (s.profile || {}).goal; if (!g || !g.kind) return null;
    const after = weighins(s.body).filter(p => p.d >= g.from && p.d <= today);
    const last = after.slice(-3), n = last.length;
    const now = n ? r1(last.reduce((a, p) => a + p.w, 0) / n) : g.startW;
    const pts = [{ d: g.from, w: g.startW }, ...after], end = pts.at(-1);
    const win = pts.filter(p => dd(p.d, end.d) <= 28), span = dd(win[0].d, end.d);
    const rate = span >= 14 ? r1((win[0].w - end.w) / (span / 7)) : null;   // kg lost a week, last 4 weeks
    const o = { kind: g.kind, target: g.target, from: g.from, startW: g.startW, now, n, rate, span, notes: [] };
    const hcm = (s.profile || {}).height; o.bmi = bmi(now, hcm); o.band = band(o.bmi);
    if (g.kind === "lose" || g.kind === "gain") {
      const sign = g.kind === "lose" ? 1 : -1;
      o.done = r1(sign * (g.startW - now)); o.left = r1(Math.max(0, sign * (now - g.target)));
      o.pct = Math.max(0, Math.min(1, o.done / Math.abs(g.startW - g.target) || 0)); o.reached = sign * (now - g.target) <= 0;
      if (o.reached) o.notes.push("reached");
      else if (g.kind === "lose" && rate != null && rate > FAST) o.notes.push("fast");
      else if (g.kind === "lose" && span >= 28 && win[0].w - end.w < 0.3) o.notes.push("stall");
      else if (g.kind === "lose" && rate != null && rate > 0.1) o.notes.push("steady");
    } else { o.off = r1(now - g.target); if (o.off > 2) o.notes.push("above"); else if (o.off < -2) o.notes.push("below"); else o.notes.push("keeping"); }
    if (g.kind !== "gain" && o.band === "under") o.notes.push("under");
    if (g.kind === "lose" && (s.profile || {}).diab === "yes") o.notes.push("diab");
    return o;
  }

  // weight lost without a goal to lose it: 4.5 kg or 5% within a year (MedlinePlus)
  function unplanned(s, today) {
    const g = (s.profile || {}).goal; if (g && g.kind === "lose") return null;
    const w = weighins(s.body).filter(p => p.d <= today); if (w.length < 2) return null;
    const end = w.at(-1), year = w.filter(p => dd(p.d, end.d) <= 365 && p.d < end.d);
    if (!year.length) return null;
    const top = year.reduce((a, p) => (p.w > a.w ? p : a));
    const drop = r1(top.w - end.w);
    return drop >= 4.5 || drop >= top.w * 0.05 ? { drop, from: top.d, w: top.w, now: end.w, d: end.d } : null;
  }

  // ---- screens (browser only) ----
  const T = x => (window.I18N ? I18N.t(x) : x);
  const E = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const D = d => new Date(Date.parse(d)).toLocaleDateString(window.I18N && I18N.loc, { day: "numeric", month: "short" });
  function srcs(keys) {
    const R = window.ResetRules; if (!R) return "";
    const rs = keys.map(k => R.REF[k]).filter(Boolean);
    return `<span class="srcs">${E(T(rs.length > 1 ? "Sources:" : "Source:"))} ${(window.ResetRules ? ResetRules.byOrigin(rs) : rs).map(r => `<a href="${E(r.url)}" target="_blank" rel="noopener" title="${E(r.name)}" translate="no">${E(r.short)}</a>${window.ResetRules ? ResetRules.usTag(r) : ""}`).join(", ")}</span>`;
  }
  const P = (t, cls) => `<p class="${cls || "note"}">${E(T(t))}</p>`;
  const BAND = { under: "BMI {b}: below a healthy weight (under 18.5)", healthy: "BMI {b}: a healthy weight for Indians (18.5 to 23)", over: "BMI {b}: overweight for Indians (23 to 27.5)", obese: "BMI {b}: in the obesity range for Indians (over 27.5)" };
  const NOTE = {
    reached: o => [`You've reached your target of ${fmt(o.target)} kg. To stay here, change your goal to keep your weight.`, "good"],
    steady: o => [`Losing about ${fmt(o.rate)} kg a week. Slow and steady is the safe way.`, "good"],
    fast: o => [`You are losing about ${fmt(o.rate)} kg a week. Weight loss should be gradual: about half a kilogram a week is considered safe. If you keep losing this fast, talk to your doctor.`, "warn"],
    stall: () => ["No change in the last 4 weeks. What helps most: half your plate vegetables, the daily walk, and less fried food and sugar.", ""],
    keeping: o => [`Keeping steady: within 2 kg of ${fmt(o.target)} kg.`, "good"],
    above: o => [`${fmt(o.off)} kg above the weight you want to keep (${fmt(o.target)} kg).`, ""],
    below: o => [`${fmt(-o.off)} kg below the weight you want to keep (${fmt(o.target)} kg). If you aren't trying to lose weight, talk to your doctor.`, "warn"],
    under: () => ["Your weight is below a healthy weight for your height. Please talk to your doctor.", "warn"],
    diab: () => ["You take medicines for diabetes: talk to your doctor before trying to lose weight.", "warn"]
  };
  function cardHTML(today) {
    if (typeof paused === "function" && paused()) return "";
    const o = progress(state, today || TODAY); if (!o) return "";
    const head = o.kind === "lose" ? `Lose weight: from ${fmt(o.startW)} kg to ${fmt(o.target)} kg` : o.kind === "gain" ? `Gain weight: from ${fmt(o.startW)} kg to ${fmt(o.target)} kg` : `Keep my weight: around ${fmt(o.target)} kg`;
    let h = `<div class="card wgoal" id="wGoal"><h3>${E(T("Weight goal"))}</h3>${P(head, "lead")}`;
    if (o.kind !== "keep") {
      h += `<div class="wbar" role="img" aria-label="${E(T(`${Math.round(o.pct * 100)}% of the way`))}"><span style="width:${Math.round(o.pct * 100)}%"></span></div>`;
      h += `<p class="wnum"><b>${E(T(o.kind === "lose" ? `${fmt(Math.max(0, o.done))} kg lost so far` : `${fmt(Math.max(0, o.done))} kg gained so far`))}</b> <span>${E(T(`${fmt(o.left)} kg left`))}</span></p>`;
    }
    h += P(o.n === 0 ? `Weigh yourself each week to see your progress. Started on ${D(o.from)}.` : o.n === 1 ? `Now ${fmt(o.now)} kg (your last weigh-in). Started on ${D(o.from)}.` : `Now ${fmt(o.now)} kg (average of your last ${o.n} weigh-ins). Started on ${D(o.from)}.`);
    if (o.bmi != null) h += P(BAND[o.band].replace("{b}", fmt(o.bmi)));
    for (const k of o.notes) { const [t, c] = NOTE[k](o); h += `<p class="wnote ${c}">${E(T(t))}</p>`; }
    return h + `<p class="note">${srcs(["nin", "mpwtloss"])}</p><button class="btn" type="button" data-wt-open>${E(T("See progress and entries"))}</button></div>`;
  }
  // Today: on weigh-in days, and the day a weight is logged
  function todayHTML() {
    const o = progress(state, TODAY); if (!o) return "";
    const weighDay = typeof habits === "function" && habits(TODAY).list.some(h => h.id === "weigh");
    return weighDay || ((state.body || {})[TODAY] || {}).w != null ? cardHTML(TODAY) : "";
  }
  // safety note on Today and Plan (habits' safety notes come from safetyHTML in index.html)
  function unplannedHTML(withButtons) {
    if (typeof paused === "function" && paused()) return "";
    const u = unplanned(state, TODAY), ack = (state.plan && state.plan.ack) || {};
    if (!u || (ack.wloss && ack.wloss >= u.d)) return "";
    return `<div class="safe" role="note"><h3>${E(T("Weight loss you didn't plan"))}</h3>` +
      P(`You weighed ${fmt(u.w)} kg on ${D(u.from)} and ${fmt(u.now)} kg now, ${fmt(u.drop)} kg less, without a goal to lose weight.`, "") +
      P("Losing 4.5 kg or 5% of your weight in 6 to 12 months without knowing why is a reason to see your doctor.", "") +
      `<p>${srcs(["mpwtloss"])}</p>` +
      (withButtons ? `<button class="btn" type="button" data-ack="wloss">I've talked to my doctor</button>` : "") + "</div>";
  }

  // ---- Weight progress page (3.25): summary table, add or change an entry for any day, every entry ----
  let wtDay = null, wtAsk = false;   // the day the form is on; asking "Delete?"
  const entries = s => { const b = s.body || {}; return Object.keys(b).filter(d => b[d] && (b[d].w != null || b[d].waist != null)).sort(); };
  const sgn = x => (x > 0 ? "+" : x < 0 ? "−" : "") + fmt(Math.abs(x));
  function summaryHTML(today) {
    const off = typeof paused === "function" && paused(), o = off ? null : progress(state, today);
    const rows = [], w = weighins(state.body).filter(p => p.d <= today), hcm = (state.profile || {}).height;
    const row = (k, v) => rows.push(`<tr><th scope="row">${E(T(k))}</th><td>${E(T(v))}</td></tr>`);
    let h = "";
    if (o) {
      if (o.kind === "keep") {
        h += P(`Keep my weight: around ${fmt(o.target)} kg`, "lead");
        row("Weight to keep", `${fmt(o.target)} kg`);
        row("Now", o.n ? `${fmt(o.now)} kg` : "No weigh-in yet");
        if (o.n) row("Difference", `${sgn(o.off)} kg`);
      } else {
        h += P(o.kind === "lose" ? `Lose weight: from ${fmt(o.startW)} kg to ${fmt(o.target)} kg` : `Gain weight: from ${fmt(o.startW)} kg to ${fmt(o.target)} kg`, "lead");
        row("Start", `${fmt(o.startW)} kg on ${D(o.from)}`);
        row("Now", o.n ? `${fmt(o.now)} kg` : "No weigh-in yet");
        row("Target", `${fmt(o.target)} kg`);
        row(o.kind === "lose" ? "Lost so far" : "Gained so far", `${fmt(Math.max(0, o.done))} kg`);
        row("Left", `${fmt(o.left)} kg`);
        // pace over the last 4 weeks, once there are 2 weeks of weigh-ins (the same number the notes use)
        const pace = o.rate == null ? "After 2 weeks of weigh-ins" : o.kind === "lose" ? (o.rate > 0 ? `${fmt(o.rate)} kg a week lost` : o.rate < 0 ? `${fmt(-o.rate)} kg a week gained` : "No change") : (o.rate < 0 ? `${fmt(-o.rate)} kg a week gained` : o.rate > 0 ? `${fmt(o.rate)} kg a week lost` : "No change");
        row("Pace, last 4 weeks", pace);
      }
      if (o.bmi != null) row("BMI now", fmt(o.bmi));
      h += `<table class="wtsum">${rows.join("")}</table>`;
      if (o.kind !== "keep") h += `<div class="wbar" role="img" aria-label="${E(T(`${Math.round(o.pct * 100)}% of the way`))}"><span style="width:${Math.round(o.pct * 100)}%"></span></div>`;
      if (o.n > 1) h += P(`"Now" is the average of your last ${o.n} weigh-ins, so one day's change doesn't move it much.`);
      for (const k of o.notes) { const [t, c] = NOTE[k](o); h += `<p class="wnote ${c}">${E(T(t))}</p>`; }
      h += `<p class="note">${srcs(["nin", "mpwtloss"])}</p>`;
    } else {
      if (w.length) {
        row("Latest", `${fmt(w.at(-1).w)} kg on ${D(w.at(-1).d)}`);
        if (w.length > 1) { row("First entry", `${fmt(w[0].w)} kg on ${D(w[0].d)}`); row("Change", `${sgn(w.at(-1).w - w[0].w)} kg`); }
        const b = off ? null : bmi(w.at(-1).w, hcm); if (b != null) row("BMI now", fmt(b));   // BMI means little in pregnancy
        h += `<table class="wtsum">${rows.join("")}</table>`;
      } else h += P("No entries yet. Add your weight below.");
      if (off) h += P("Weight goals are off during pregnancy and breastfeeding.");
      else h += P("Set a weight goal to see how far you've come and how much is left.") + `<button class="btn" type="button" data-wt-goal>${E(T("Set a weight goal"))}</button>`;
    }
    return `<div class="card wgoal"><h3>${E(T(o ? "Weight goal" : "Your weight"))}</h3>${h}</div>`;
  }
  function formHTML(today) {
    const d = wtDay || today, e = (state.body || {})[d] || {}, has = e.w != null || e.waist != null;
    const min = plus(today, -730);
    return `<div class="card" id="wtFormCard"><h3>${E(T(has ? "Change an entry" : "Add an entry"))}</h3>
      <form class="wtform" id="wtForm" novalidate>
        <label class="full">${E(T("Date"))}<input type="date" id="wtDate" value="${d}" min="${min}" max="${today}" required></label>
        <label>${E(T("Weight (kg)"))}<input type="number" id="wtW" inputmode="decimal" step="0.1" min="25" max="250" value="${e.w ?? ""}"></label>
        <label>${E(T("Waist (cm)"))}<input type="number" id="wtWaist" inputmode="decimal" step="0.1" min="40" max="200" value="${e.waist ?? ""}"></label>
        <div class="row"><button class="btn primary" type="submit">${E(T(has ? "Save changes" : "Save"))}</button>${has ? (wtAsk ? `<button class="btn" type="button" data-wt-keep>${E(T("Keep"))}</button><button class="btn danger" type="button" data-wt-del-yes>${E(T("Delete"))}</button>` : `<button class="btn" type="button" data-wt-del>${E(T("Delete this entry"))}</button>`) : ""}${wtDay && wtDay !== today ? `<button class="btn" type="button" data-wt-day="${today}">${E(T("Back to today"))}</button>` : ""}</div>
      </form>
      <p class="note">${E(T(wtAsk ? `Delete the entry for ${D(d)}?` : has ? "This day already has an entry. Saving replaces it." : "Pick an earlier date to add a weigh-in you forgot."))}</p></div>`;
  }
  function logHTML() {
    const ds = entries(state).reverse(), b = state.body || {};
    if (!ds.length) return "";
    const prevW = {}; let last = null;
    for (const d of [...ds].reverse()) { if (b[d].w != null) { if (last != null) prevW[d] = b[d].w - last; last = b[d].w; } }
    const rows = ds.map(d => { const c = prevW[d]; return `<tr><td>${E(D(d))}</td><td>${b[d].w != null ? fmt(b[d].w) : "–"}</td><td class="${c < 0 ? "dn" : c > 0 ? "up" : ""}">${c == null ? "–" : sgn(c)}</td><td>${b[d].waist != null ? fmt(b[d].waist) : "–"}</td><td><button type="button" data-wt-day="${d}" aria-label="${E(T(`Change the entry for ${D(d)}`))}">${E(T("Edit"))}</button></td></tr>`; });
    return `<div class="card"><h3>${E(T("Your entries"))}</h3><table class="wtlog"><thead><tr><th scope="col">${E(T("Date"))}</th><th scope="col">${E(T("kg"))}</th><th scope="col">${E(T("Change"))}</th><th scope="col">${E(T("Waist (cm)"))}</th><th><span class="sr">${E(T("Edit"))}</span></th></tr></thead><tbody>${rows.join("")}</tbody></table>
      <p class="note">${E(T("Change is from the weigh-in before. Weigh yourself at the same time of day, once a week, for numbers you can compare."))}</p></div>`;
  }
  function renderPage() {
    const el = $("wtBody"); if (!el) return;
    el.innerHTML = summaryHTML(TODAY) + formHTML(TODAY) + logHTML();
  }
  function openPage(focus, day) {
    wtDay = day || null; wtAsk = false; show("wt"); renderPage();
    if (focus) { const i = $("wtW"); if (i) i.focus(); }
  }
  function wirePage() {
    const el = $("wtBody"); if (!el) return;
    document.addEventListener("click", e => {
      if (e.target.closest("[data-wt-open]")) { openPage(false); return; }
      if (!el.contains(e.target)) return;
      const day = e.target.closest("[data-wt-day]");
      if (day) { wtAsk = false; wtDay = day.dataset.wtDay === TODAY ? null : day.dataset.wtDay; renderPage(); const c = $("wtFormCard"); if (c && c.scrollIntoView) c.scrollIntoView({ block: "start", behavior: "smooth" }); $("wtW").focus({ preventScroll: true }); return; }
      if (e.target.closest("[data-wt-del]")) { wtAsk = true; renderPage(); return; }
      if (e.target.closest("[data-wt-keep]")) { wtAsk = false; renderPage(); return; }
      if (e.target.closest("[data-wt-del-yes]")) {
        const d = wtDay || TODAY; wtAsk = false;
        if (setBody(d, "", "")) { wtDay = null; render(); renderPage(); toast("Entry deleted"); }
        return;
      }
      if (e.target.closest("[data-wt-goal]")) { show("settings"); const g = $("goalKind"); if (g) { g.scrollIntoView({ block: "center" }); g.focus(); } }
    });
    window.addEventListener("langchange", () => { if (el.innerHTML) renderPage(); });   // also while hidden, so no old language is left
    el.addEventListener("change", e => { if (e.target.id === "wtDate") { const v = e.target.value; if (v && v <= TODAY) { wtAsk = false; wtDay = v === TODAY ? null : v; renderPage(); } } });
    el.addEventListener("submit", e => {
      if (e.target.id !== "wtForm") return; e.preventDefault();
      const d = $("wtDate").value;
      if (!d || d > TODAY || d < plus(TODAY, -730)) { toast("Choose a date in the last two years, not in the future"); return; }
      const w = $("wtW").value, c = $("wtWaist").value;
      if (String(w).trim() === "" && String(c).trim() === "") { toast("Enter your weight or waist"); return; }
      if (!setBody(d, w, c)) return;
      wtDay = null; render(); renderPage(); toast("Weight and waist saved");
    });
  }
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wirePage); else wirePage(); }

  // Settings: the goal form
  const $ = id => document.getElementById(id);
  const MSG = {
    weight: () => "Add your weight first, in Your profile or from the + button.",
    height: () => "Add your height in Your profile first, so the app can check the target is healthy.",
    number: () => "Enter a target weight between 25 and 250 kg.",
    notbelow: e => `To lose weight, choose a target below your weight now (${fmt(e.w)} kg).`,
    notabove: e => `To gain weight, choose a target above your weight now (${fmt(e.w)} kg).`,
    low: e => `That is below a healthy weight for your height. Choose ${fmt(e.lo)} kg or more.`,
    high: e => `That is above a healthy weight for your height. Choose ${fmt(e.hi)} kg or less.`
  };
  function renderForm() {
    if (!$("goalKind")) return;
    const pf = state.profile || {}, g = pf.goal, h = healthy(pf.height), off = typeof paused === "function" && paused(), w = current(state);
    $("goalFields").hidden = off;
    const hint = [];
    if (off) hint.push("Weight goals are off during pregnancy and breastfeeding.");
    else {
      if (w) hint.push(pf.height ? `Your weight now: ${fmt(w)} kg (BMI ${fmt(bmi(w, pf.height))}).` : `Your weight now: ${fmt(w)} kg.`);
      hint.push(h ? `A healthy weight for your height is ${fmt(h.lo)} to ${fmt(h.hi)} kg (BMI 18.5 to 23 for Indians).` : "Add your height in Your profile to see a healthy weight for your height.");
    }
    $("goalHint").innerHTML = hint.map(t => `<span>${E(T(t))}</span>`).join(" ") + (off ? "" : " " + srcs(["nin"]));
    if (document.activeElement !== $("goalKind")) $("goalKind").value = g ? g.kind : "";
    if (document.activeElement !== $("goalW")) $("goalW").value = g && g.kind !== "keep" ? g.target : "";
    $("goalWWrap").hidden = !["lose", "gain"].includes($("goalKind").value);
  }
  function wire() {
    if (!$("goalKind")) return;
    $("goalKind").addEventListener("change", () => { $("goalWWrap").hidden = !["lose", "gain"].includes($("goalKind").value); $("goalMsg").textContent = ""; });
    $("goalSave").addEventListener("click", () => {
      const kind = $("goalKind").value, v = $("goalW").value.trim(), target = v === "" ? NaN : Number(v);
      const err = check(kind, target, state);
      if (err) { $("goalMsg").textContent = MSG[err.k](err); return; }   // in English: the language switch translates it, and can switch it back
      $("goalMsg").textContent = "";
      const pf = { ...(state.profile || {}) };
      if (!kind) { if (!pf.goal) return; delete pf.goal; state.profile = pf; save({ profile: true }); render(); toast("Weight goal removed"); return; }
      pf.goal = make(kind, target, state, TODAY); state.profile = pf; save({ profile: true }); render(); toast("Weight goal saved");
    });
  }
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire(); }

  const api = { bmi, band, healthy, weighins, current, check, make, progress, unplanned, cardHTML, todayHTML, unplannedHTML, renderForm, plus, openPage, renderPage };
  if (typeof window !== "undefined") window.ResetWeight = api;
  if (typeof module !== "undefined") module.exports = api;
})();
