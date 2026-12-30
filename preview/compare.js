// Compare two reports (3.16): ResetCompare.compare() is pure (rules only, also usable in node with ResetRules);
// open() shows it in the report sheet, from Results -> Tests and the "New report saved" banner.
// The app names a change only when a result crosses its healthy range (ResetRules.verdict): no checked
// source gives how big a smaller change must be to mean something, so those show the numbers only.
(function () {
  const R = (typeof window !== "undefined" ? window : global).ResetRules;
  const ORDER = { out: 0, back: 1, still: 2, soon: 3, ok: 4, new: 5, gone: 6, unit: 7, none: 8, paused: 9 };
  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  const older = (a, b) => cmp(a.date, b.date) || cmp(a.added || a.date, b.added || b.date);
  const firsts = r => { const m = {}; for (const t of R.stdReport(r).tests || []) if (t.key && R.CATALOG[t.key] && !m[t.key]) m[t.key] = t; return m; };

  // the two reports compared by default: the newest and the one before it, never mixing sample and own reports.
  // With only one own report there is no default (3.19: before, the two sample reports were picked, which hid your own report).
  function pair(reports) {
    const own = (reports || []).filter(r => !r.sample), list = (own.length ? own : (reports || []).filter(r => r.sample)).slice().sort(older);
    return list.length >= 2 ? [list[list.length - 2].id, list[list.length - 1].id] : null;
  }
  const MAX = 4;

  // 2 to 4 reports (3.19). Each row has every report's value (vals, oldest first); the verdict compares the
  // first and the last report that have the test. opts: { paused } (pregnant or breastfeeding: numbers only)
  function compareMany(reports, ids, opts = {}) {
    const list = (ids || []).map(id => (reports || []).find(r => r.id === id));
    if (list.length < 2 || list.some(r => !r)) return { error: "missing" };
    if (new Set(ids).size !== ids.length) return { error: "same" };
    if (list.length > MAX) return { error: "many" };
    if (new Set(list.map(r => !!r.sample)).size > 1) return { error: "sample" };
    list.sort(older);
    const F = list.map(firsts), n = list.length, rows = [];
    for (const k of Object.keys(R.CATALOG)) {
      const vals = F.map(f => f[k] || null), have = vals.map((v, i) => v ? i : -1).filter(i => i >= 0);
      if (!have.length) continue;
      const fi = have[0], li = have[have.length - 1], x = vals[fi], y = vals[li];
      let v;
      if (!vals[n - 1]) v = { kind: "gone", sb: null };
      else if (have.length === 1) v = { kind: "new", sb: R.status(y) };
      else if (opts.paused) v = { kind: "paused", d: Math.round((Number(y.value) - Number(x.value)) * 1000) / 1000 };
      else v = R.verdict(x, y, R.daysApart(list[fi].date, list[li].date));
      rows.push({ key: k, a: vals[n - 1] ? (have.length > 1 ? x : null) : vals[li], b: vals[n - 1], vals, ...v });
    }
    const c = k => rows.filter(r => r.kind === k).length;
    return { a: list[0], b: list[n - 1], list, days: R.daysApart(list[0].date, list[n - 1].date), rows,
      counts: { back: c("back"), out: c("out"), still: c("still"), ok: c("ok"), soon: c("soon"), new: c("new"), gone: c("gone"), unit: c("unit") }, differ: rows.some(r => r.differ) };
  }
  // two reports (3.16); the earlier one is always first
  function compare(reports, aId, bId, opts = {}) { return compareMany(reports, [aId, bId], opts); }

  // ---------- screen ----------
  if (typeof window === "undefined" || !window.HealthUI) { if (typeof module !== "undefined") module.exports = { compare, compareMany, pair, MAX }; return; }
  const H = window.HealthUI, app = window.resetApp, $ = id => document.getElementById(id);
  const LABEL = { none: "No range to compare", back: "Back in range", out: "Now out of range", still: "Still out of range", ok: "In range both times", soon: "Too soon to judge", new: "New test", gone: "Not in the later report", gone3: "Not in the latest report", unit: "Unit not recognised", paused: "Numbers only" };
  const CLS = { none: "", back: "good", out: "bad", still: "warn", ok: "", soon: "info", new: "info", gone: "", unit: "warn", paused: "" };
  let cur = null;

  const num = t => t ? `${t.value}` : "–";
  const sign = d => d > 0 ? "+" + d : String(d);
  // 3.17, for the newest report: when to test again, and results out of range on 2+ tests in a row
  let extra = {};
  // a value coloured by its own report's range (low blue, high red)
  const cell = t => t ? `<span class="cmpc ${({ low: "lo", high: "hi" })[R.status(t)] || ""}" translate="no">${esc(num(t))}</span>` : `<span class="cmpc none" translate="no">–</span>`;
  function row(r, many) {
    const c = R.CATALOG[r.key], unit = (r.b || r.a || r.vals.find(Boolean)).unit || c.unit;
    const vals = r.kind === "unit" ? `<span translate="no">${esc(num(r.a))} ${esc(r.a.unit || "")} → ${esc(num(r.b))} ${esc(r.b.unit || "")}</span>`
      : r.a && r.b ? `<span translate="no">${esc(num(r.a))} → ${esc(num(r.b))}</span> ${esc(unit)}${r.kind !== "unit" && Math.abs(r.d) > 1e-9 ? ` <span class="note" translate="no">(${esc(sign(r.d))})</span>` : ""}`
      : `<span translate="no">${esc(num(r.b || r.a))}</span> ${esc(unit)}`;
    const notes = [];
    if (r.differ) notes.push("The two labs use different healthy ranges. Both results are checked against the later report's range.");
    if (r.kind === "soon") notes.push("HbA1c shows your average blood sugar over the past two to three months, so this test came too soon to show the full change.");
    if (r.kind === "unit") notes.push("One of these results is in a unit the app doesn't know, so it can't compare them. Check the report.");
    if (r.kind === "new" && (r.sb === "low" || r.sb === "high")) notes.push("Out of range.");
    const run = extra.run && extra.run[r.key];
    if (run >= 2 && r.kind !== "paused") notes.push(`Out of range on ${run} tests in a row. Ask your doctor what this means for you and whether anything should change.`);
    const due = extra.due && extra.due[r.key];
    if (due && ["out", "still", "back", "new", "soon"].includes(r.kind)) notes.push(due === "doctor" ? "Your doctor will set when to test again." : `Test again around ${H.fmtDate(due)}.`);
    const label = esc(LABEL[r.kind === "gone" && many ? "gone3" : r.kind]);
    if (many) return `<div class="cmprow many" data-k="${r.key}"><div class="cmpn"><b>${esc(c.name)}</b> <span class="note">${esc(unit)}</span></div><span class="cmpk ${CLS[r.kind]}">${label}</span>
      <div class="cmpvals" style="--n:${r.vals.length}">${r.vals.map(cell).join("")}</div>${notes.map(x => `<p class="note">${esc(x)}</p>`).join("")}</div>`;
    return `<div class="cmprow" data-k="${r.key}"><div class="cmpn"><b>${esc(c.name)}</b><div class="cmpv">${vals}</div>${notes.map(x => `<p class="note">${esc(x)}</p>`).join("")}</div><span class="cmpk ${CLS[r.kind]}">${label}</span></div>`;
  }

  // habits kept between the two test dates (context only, never shown as the cause)
  function goodDays(a, b) {
    if (typeof score !== "function" || !state.start) return null;
    const from = a.date >= state.start ? add(a.date, 1) : state.start, to = [b.date, TODAY, add(state.start, calLen() - 1)].sort()[0];
    if (to < from) return null;
    let n = 0, g = 0; for (let d = from; d <= to; d = add(d, 1)) { n++; if (score(d) >= .7) g++; }
    return { n, g };
  }
  function medsBetween(a, b) {
    const meds = ((state.plan || {}).doctor || {}).meds || [];
    return meds.filter(m => m.from > a.date && m.from <= b.date && !(m.removed && m.removed === m.added) && !m.replaces);
  }

  // how many tests in a row each result has been out of range, up to report b
  function runs(reports, b) {
    const L = R.latest(reports.filter(r => !!r.sample === !!b.sample && older(r, b) <= 0)), out = {};
    for (const [k, t] of Object.entries(L)) { let n = 0; for (let i = t.hist.length - 1; i >= 0 && (t.hist[i].status === "low" || t.hist[i].status === "high"); i--) n++; out[k] = n; }
    return out;
  }
  // what the newest report changed in the current phase's plan: habits added, made lighter, back to full, left out
  function planChanges(reports, b) {
    if (typeof phaseOf !== "function" || typeof dayN !== "function") return null;
    const ph = phaseOf(Math.max(1, dayN(TODAY))), before = reports.filter(r => r.id !== b.id);
    const A = R.phasePlan(ph, before).list, B = R.phasePlan(ph, reports).list;
    const ia = new Map(A.map(h => [h.id, h])), ib = new Map(B.map(h => [h.id, h]));
    const name = h => h.maint && R.MAINT[h.id] ? R.MAINT[h.id].t : h.t;
    return { added: B.filter(h => !ia.has(h.id)).map(name), lighter: B.filter(h => ia.has(h.id) && h.maint && !ia.get(h.id).maint).map(name),
      full: B.filter(h => ia.has(h.id) && !h.maint && ia.get(h.id).maint).map(name), out: A.filter(h => !ib.has(h.id)).map(h => window.resetHabitName ? resetHabitName(h.id) : h.t) };
  }
  function planHTML(reports, b, newest) {
    if (!newest) return `<div class="card cmpplan"><h3>What this changes in your plan</h3><p class="note">Your plan follows your newest report, so comparing these two doesn't change it.</p></div>`;
    const c = planChanges(reports, b); if (!c) return "";
    const line = (lab, xs) => xs.length ? `<p><b>${lab}</b> ${xs.map(x => `<span>${esc(x)}</span>`).join("; ")}</p>` : "";
    const any = c.added.length + c.lighter.length + c.full.length + c.out.length;
    return `<div class="card cmpplan"><h3>What this changes in your plan</h3>
      ${any ? line("Added:", c.added) + line("Lighter for now:", c.lighter) + line("Back to the full habit:", c.full) + line("Left out:", c.out) : `<p>Your plan stays the same.</p>`}
      <p class="note">From the day this report was saved. Your 12 weeks carry on; a habit that is new to you starts easy for its first week.</p>
      <div class="row"><button class="btn" type="button" data-cmp-plan>See Plan</button></div></div>`;
  }

  function html() {
    const reports = app.getState().reports || [], res = compareMany(reports, cur, { paused: typeof paused === "function" && paused() });
    const pick = `<div class="row"><button class="btn" type="button" data-cmp-change>Change reports</button></div>`;
    const head = `<div class="shead"><div><span class="eyebrow">Compare reports</span><h2 id="sheetTitle">What changed</h2></div><button class="btn" type="button" data-x="close">Close</button></div>`;
    if (res.error) {
      const msg = { missing: "One of these reports was deleted. Pick another.", same: "Pick two different reports.", many: "You can compare up to 4 reports.", sample: "Sample reports can't be compared with your own reports." }[res.error];
      return `${head}${pick}<div class="card"><p>${esc(msg)}</p></div><div class="sfoot"><button class="btn primary" type="button" data-x="close">Done</button></div>`;
    }
    const { a, b, list, days, rows, counts: k } = res, many = list.length > 2, paused_ = rows.some(r => r.kind === "paused");
    const same = [...reports].filter(r => !!r.sample === !!b.sample).sort(older), newest = same.length > 0 && same[same.length - 1].id === b.id;
    const rt = newest && !paused_ ? R.retest(reports.filter(r => !!r.sample === !!b.sample), TODAY) : null;
    extra = { run: paused_ ? {} : runs(reports, b), due: rt ? Object.fromEntries([...rt.all.map(i => [i.key, i.due]), ...rt.doctor.map(i => [i.key, "doctor"])]) : {} };
    const anyRun = rows.some(r => (extra.run[r.key] || 0) >= 2 && r.a && r.b);
    const sum = [k.back && `${k.back} back in range`, k.out && `${k.out} now out of range`, k.still && `${k.still} still out of range`, k.ok && `${k.ok} in range both times`].filter(Boolean);
    const gd = goodDays(a, b), meds = medsBetween(a, b);
    const groups = Object.keys(ORDER).map(kind => rows.filter(r => r.kind === kind)).filter(g => g.length);
    const ctx = [];
    if (gd && gd.n) ctx.push(`<p>Between these tests you had ${gd.g} good days out of ${gd.n} on your plan.</p>`);
    if (meds.length) ctx.push(`<p><span>Started between these tests:</span> <span translate="no">${meds.map(m => esc(window.ResetDoctor ? ResetDoctor.medLabel(m) : m.name)).join(", ")}</span>. <span>Ask your doctor how this affects these results.</span></p>`);
    return `${head}${pick}
      <div class="card cmpsum"><p><b>${esc(H.fmtDate(a.date))} → ${esc(H.fmtDate(b.date))}</b> <span class="note">${days === 1 ? "1 day apart" : `${days} days apart`}</span>${many ? ` <span class="note">· <span>${list.length} reports</span></span>` : ""}</p>
        ${list.some(r => r.name || r.file) ? `<div class="cmpwho">${list.map(r => `<div><b>${esc(H.fmtDate(r.date))}</b>${r.lab ? ` <span class="note" translate="no">${esc(r.lab)}</span>` : ""}${H.who ? H.who(r) : ""}</div>`).join("")}</div>` : ""}
        ${paused_ ? `<p class="note">While you are pregnant or breastfeeding, the app shows the numbers only. Your doctor will explain them.</p>` : sum.length ? `<p class="cmpcount">${sum.map(x => `<span>${x}</span>`).join(", ")}</p>` : ""}
        <p class="note">Small ups and downs between tests are normal. The app names a change only when a result crosses its healthy range.</p>
        ${many ? `<p class="note">What changed compares your first and last report with each result.</p>` : ""}</div>
      ${ctx.length ? `<div class="card cmpctx">${ctx.join("")}<p class="note">Results can change for many reasons. This shows what happened, not why.</p></div>` : ""}
      <div class="card cmplist">${many ? `<div class="cmphead" style="--n:${list.length}">${list.map(r => `<span>${esc(H.fmtDate(r.date))}</span>`).join("")}</div>` : ""}${groups.map(g => g.map(r => row(r, many)).join("")).join("")}</div>
      ${anyRun ? `<p class="note">Source: <a href="${R.REF.mplabres.url}" target="_blank" rel="noopener" translate="no">${esc(R.REF.mplabres.name)}</a>${R.usTag(R.REF.mplabres)}</p>` : ""}
      ${paused_ ? "" : planHTML(reports, b, newest)}
      <p class="note cmpnote">This compares numbers only. It doesn't diagnose anything. Talk to your doctor about your results.</p>
      <div class="sfoot"><button class="btn" type="button" data-cmp-share>Share</button><button class="btn primary" type="button" data-x="close">Done</button></div>`;
  }
  function render() { $("sheetIn").innerHTML = html(); }
  // open(ids) for 2 to 4 reports, open(a, b) for two, open() for the default pair, open(null, id) from the banner
  function open(aId, bId) {
    const reports = app.getState().reports || [];
    let p = Array.isArray(aId) ? aId.slice() : aId && bId ? [aId, bId] : pair(reports);
    // from the banner: this report and the one before it (same kind: sample or own)
    if (!aId && bId) { const r = reports.find(x => x.id === bId), prev = r && reports.filter(x => x.id !== bId && !!x.sample === !!r.sample && older(x, r) < 0).sort(older).pop(); p = prev ? [prev.id, bId] : null; }
    if (!p) return false;
    cur = p; H.openSheet(html()); $("sheet").scrollTop = 0; return true;
  }
  // "Change reports": back to the tick boxes on Results -> Tests
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-cmp-change]")) return;
    document.querySelector('#sheet [data-x="close"]').click(); app.show("health"); H.showPane("tests");
    const l = document.querySelector("#hBody [data-cmpbar]"); if (l) l.scrollIntoView({ block: "start" });
  });
  // ---------- Share: a picture of the comparison as a table (WhatsApp shows plain text as one long block) ----------
  // Built from what is on screen, so it is in the app's language. Always light, whatever the theme.
  const T = s => window.I18N && I18N.lang === "hi" ? (I18N.tr(s) ?? s) : s;
  const INK = "#0f1218", MUTED = "#596173", LINE = "#e1e4ea", HEAD = "#f1f3f6";
  const PILL = { good: ["#ddf2e6", "#1e7f57"], bad: ["#fbe4e1", "#b4362a"], warn: ["#fcebd3", "#9a5a0b"], info: ["#e3ebf8", "#2f5fb3"], "": ["#e6e9ef", "#596173"] };
  const FONT = '"Inter", "Noto Sans Devanagari", system-ui, sans-serif';
  function shareData(box) {
    const q = (s, el = box) => { const x = el.querySelector(s); return x ? x.innerText.replace(/\s+/g, " ").trim() : ""; };
    const sum = box.querySelector(".cmpsum");
    return {
      title: q("#sheetTitle"), eyebrow: (box.querySelector(".shead .eyebrow") || {}).textContent || "", dates: q("b", sum), days: q(".note", sum), counts: q(".cmpcount"),
      cols: [...box.querySelectorAll(".cmphead span")].map(x => x.innerText.trim()),
      rows: [...box.querySelectorAll(".cmprow")].map(r => ({ name: q("b", r), vals: r.querySelector(".cmpvals") ? [...r.querySelectorAll(".cmpc")].map(x => x.innerText.trim()) : q(".cmpv", r),
        tone: [...r.querySelectorAll(".cmpc")].map(x => x.classList.contains("lo") ? "lo" : x.classList.contains("hi") ? "hi" : ""), unit: q(".cmpn > span.note", r), label: q(".cmpk", r),
        cls: ["good", "bad", "warn", "info"].find(c => r.querySelector(".cmpk").classList.contains(c)) || "", notes: [...r.querySelectorAll(":scope > p.note, .cmpn > p.note")].map(n => n.innerText.replace(/\s+/g, " ").trim()) })),
      plan: box.querySelector(".cmpplan") ? { head: q(".cmpplan h3"), lines: [...box.querySelectorAll(".cmpplan > p:not(.note)")].map(p => p.innerText.replace(/\s+/g, " ").trim()) } : null,
      foot: q(".cmpnote"),
    };
  }
  function wrap(ctx, text, w) {
    const out = []; let line = "";
    for (const word of String(text).split(" ")) {
      const t = line ? line + " " + word : word;
      if (ctx.measureText(t).width <= w || !line) line = t; else { out.push(line); line = word; }
    }
    if (line) out.push(line);
    return out;
  }
  // draws twice: once to measure the height, once for real
  function paint(d, ctx, W) {
    const many = d.cols.length > 2, P = 56, C1 = many ? 270 : 360, C2 = many ? 470 : 330, GAP = 24, x2 = P + C1 + GAP, x3 = x2 + C2 + GAP, C3 = W - P - x3;
    const CW = many ? Math.floor(C2 / d.cols.length) : C2;
    let y = P;
    const font = (sz, wt) => { ctx.font = `${wt || 400} ${sz}px ${FONT}`; };
    const text = (s, x, yy, col) => { ctx.fillStyle = col || INK; ctx.fillText(s, x, yy); };
    const para = (s, x, w, sz, wt, col, lh) => { font(sz, wt); for (const l of wrap(ctx, s, w)) { text(l, x, y + sz, col); y += lh || Math.round(sz * 1.4); } };
    ctx.textBaseline = "alphabetic";
    para("12-Week Reset · " + d.eyebrow, P, W - 2 * P, 26, 600, MUTED);
    y += 4; para(d.title, P, W - 2 * P, 52, 700, INK, 64);
    y += 8; para(d.dates + (d.days ? "  ·  " + d.days : ""), P, W - 2 * P, 30, 600, INK);
    if (d.counts) para(d.counts, P, W - 2 * P, 28, 400, MUTED);
    y += 24;
    // table head
    font(24, 700);
    const heads = many ? d.cols.map(c => wrap(ctx, c, CW - 12)) : [[T("Earlier → later")]], hh = Math.max(56, 22 + Math.max(...heads.map(h => h.length)) * 30);
    ctx.fillStyle = HEAD; ctx.fillRect(P - 16, y, W - 2 * P + 32, hh);
    text(T("Test"), P, y + 37, MUTED); text(T("What changed"), x3, y + 37, MUTED);
    heads.forEach((h, i) => h.forEach((l, j) => text(l, x2 + i * CW, y + 37 + j * 30, MUTED)));
    y += hh;
    for (const r of d.rows) {
      const top = y + 22;
      font(30, 700); const n = wrap(ctx, r.name, C1);
      if (many && r.unit) { font(22, 400); n.unitLines = wrap(ctx, r.unit, C1); }
      font(28, 400); const v = many ? [r.vals] : wrap(ctx, r.vals, C2);
      font(24, 700); const k = wrap(ctx, r.label, C3 - 28);
      const ul = n.unitLines || [], h = Math.max(n.length * 40 + ul.length * 30, v.length * 38, k.length * 32 + 14);
      font(30, 700); n.forEach((l, i) => text(l, P, top + 30 + i * 40));
      font(22, 400); ul.forEach((l, i) => text(l, P, top + 30 + n.length * 40 + i * 30 - 6, MUTED));
      font(28, 400); if (many) r.vals.forEach((x, i) => { font(28, r.tone[i] ? 700 : 400); text(x, x2 + i * CW, top + 30, { lo: "#2f5fb3", hi: "#b4362a" }[r.tone[i]] || INK); }); else v.forEach((l, i) => text(l, x2, top + 30 + i * 38));
      const [bg, fg] = PILL[r.cls]; font(24, 700);
      const pw = Math.min(C3, Math.max(...k.map(l => ctx.measureText(l).width)) + 28);
      ctx.fillStyle = bg; roundRect(ctx, x3, top, pw, k.length * 32 + 14, 18); ctx.fill();
      k.forEach((l, i) => text(l, x3 + 14, top + 30 + i * 32, fg));
      y = top + h + 8;
      for (const note of r.notes) { para(note, P, W - 2 * P, 24, 400, MUTED, 34); }
      y += 18; ctx.fillStyle = LINE; ctx.fillRect(P - 16, y, W - 2 * P + 32, 2); y += 2;
    }
    if (d.plan) {
      y += 32; para(d.plan.head, P, W - 2 * P, 32, 700, INK);
      y += 4; for (const l of d.plan.lines) para(l, P, W - 2 * P, 28, 400, INK);
    }
    y += 28; para(d.foot, P, W - 2 * P, 24, 400, MUTED, 34);
    return y + P;
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  async function image() {
    const box = $("sheetIn"), d = shareData(box), W = 1080;
    try { await Promise.all([document.fonts.load(`400 28px Inter`), document.fonts.load(`700 28px Inter`), document.fonts.load(`400 28px "Noto Sans Devanagari"`, "अ"), document.fonts.load(`700 28px "Noto Sans Devanagari"`, "अ")]); } catch (e) {}
    const c = document.createElement("canvas"); c.width = W; c.height = 10;
    c.height = Math.ceil(paint(d, c.getContext("2d"), W));
    const ctx = c.getContext("2d"); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, c.height); paint(d, ctx, W);
    const blob = await new Promise(res => c.toBlob(res, "image/png"));
    return { blob, canvas: c, data: d };
  }
  // the text version, for apps that can't take a picture: one line per test, bold names in WhatsApp
  function shareText(d) {
    return [`*${d.title}*`, d.dates + (d.days ? " (" + d.days + ")" : ""), d.counts, "",
      ...d.rows.map(r => `*${r.name}*: ${Array.isArray(r.vals) ? r.vals.join(" → ") + (r.unit ? " " + r.unit : "") : r.vals} - ${r.label}`), "", d.foot].filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");
  }
  document.addEventListener("click", async e => {
    if (e.target.closest("[data-cmp-plan]")) { document.querySelector('#sheet [data-x="close"]').click(); app.show("plan"); return; }
    if (!e.target.closest("[data-cmp-share]")) return;
    try {
      const { blob, data } = await image(), text = shareText(data);
      const file = blob && new File([blob], "compare-reports.png", { type: "image/png" });
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: data.title }); return; }
      if (navigator.share) { await navigator.share({ text }); return; }
      if (file) { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); app.toast("Picture saved"); return; }
      await navigator.clipboard.writeText(text); app.toast("Copied");
    } catch (err) { if (err && err.name !== "AbortError") app.toast("Couldn't share. Try again."); }
  });
  window.ResetCompare = { compare, compareMany, pair, open, image, shareText, MAX, current: () => cur && cur.slice() };
})();
