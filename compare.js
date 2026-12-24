// Compare two reports (3.16): ResetCompare.compare() is pure (rules only, also usable in node with ResetRules);
// open() shows it in the report sheet, from Results -> Tests and the "New report saved" banner.
// The app names a change only when a result crosses its healthy range (ResetRules.verdict): no checked
// source gives how big a smaller change must be to mean something, so those show the numbers only.
(function () {
  const R = (typeof window !== "undefined" ? window : global).ResetRules;
  const ORDER = { out: 0, back: 1, still: 2, soon: 3, ok: 4, new: 5, gone: 6, unit: 7, paused: 8 };
  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  const older = (a, b) => cmp(a.date, b.date) || cmp(a.added || a.date, b.added || b.date);
  const firsts = r => { const m = {}; for (const t of R.stdReport(r).tests || []) if (t.key && R.CATALOG[t.key] && !m[t.key]) m[t.key] = t; return m; };

  // the two reports compared by default: the newest and the one before it, never mixing sample and own reports
  function pair(reports) {
    const own = (reports || []).filter(r => !r.sample), list = (own.length >= 2 ? own : (reports || []).filter(r => r.sample)).slice().sort(older);
    return list.length >= 2 ? [list[list.length - 2].id, list[list.length - 1].id] : null;
  }

  // opts: { paused } (pregnant or breastfeeding: numbers only)
  function compare(reports, aId, bId, opts = {}) {
    let a = (reports || []).find(r => r.id === aId), b = (reports || []).find(r => r.id === bId);
    if (!a || !b) return { error: "missing" };
    if (a.id === b.id) return { error: "same" };
    if (!!a.sample !== !!b.sample) return { error: "sample" };
    if (older(a, b) > 0) [a, b] = [b, a];
    const days = R.daysApart(a.date, b.date), A = firsts(a), B = firsts(b), rows = [];
    for (const k of Object.keys(R.CATALOG)) {
      const x = A[k], y = B[k]; if (!x && !y) continue;
      let v;
      if (x && y) v = opts.paused ? { kind: "paused", d: Math.round((Number(y.value) - Number(x.value)) * 1000) / 1000 } : R.verdict(x, y, days);
      else v = { kind: y ? "new" : "gone", sb: y ? R.status(y) : null };
      rows.push({ key: k, a: x || null, b: y || null, ...v });
    }
    const n = k => rows.filter(r => r.kind === k).length;
    return { a, b, days, rows, counts: { back: n("back"), out: n("out"), still: n("still"), ok: n("ok"), soon: n("soon"), new: n("new"), gone: n("gone"), unit: n("unit") }, differ: rows.some(r => r.differ) };
  }

  // ---------- screen ----------
  if (typeof window === "undefined" || !window.HealthUI) { if (typeof module !== "undefined") module.exports = { compare, pair }; return; }
  const H = window.HealthUI, app = window.resetApp, $ = id => document.getElementById(id);
  const LABEL = { back: "Back in range", out: "Now out of range", still: "Still out of range", ok: "In range both times", soon: "Too soon to judge", new: "New test", gone: "Not in the later report", unit: "Unit not recognised", paused: "Numbers only" };
  const CLS = { back: "good", out: "bad", still: "warn", ok: "", soon: "info", new: "info", gone: "", unit: "warn", paused: "" };
  let cur = null;

  const num = t => t ? `${t.value}` : "–";
  const sign = d => d > 0 ? "+" + d : String(d);
  function row(r) {
    const c = R.CATALOG[r.key], unit = (r.b || r.a).unit || c.unit;
    const vals = r.kind === "unit" ? `<span translate="no">${esc(num(r.a))} ${esc(r.a.unit || "")} → ${esc(num(r.b))} ${esc(r.b.unit || "")}</span>`
      : r.a && r.b ? `<span translate="no">${esc(num(r.a))} → ${esc(num(r.b))}</span> ${esc(unit)}${r.kind !== "unit" && Math.abs(r.d) > 1e-9 ? ` <span class="note" translate="no">(${esc(sign(r.d))})</span>` : ""}`
      : `<span translate="no">${esc(num(r.b || r.a))}</span> ${esc(unit)}`;
    const notes = [];
    if (r.differ) notes.push("The two labs use different healthy ranges. Both results are checked against the later report's range.");
    if (r.kind === "soon") notes.push("HbA1c shows your average blood sugar over the past two to three months, so this test came too soon to show the full change.");
    if (r.kind === "unit") notes.push("One of these results is in a unit the app doesn't know, so it can't compare them. Check the report.");
    if (r.kind === "new" && (r.sb === "low" || r.sb === "high")) notes.push("Out of range.");
    return `<div class="cmprow" data-k="${r.key}"><div class="cmpn"><b>${esc(c.name)}</b><div class="cmpv">${vals}</div>${notes.map(x => `<p class="note">${esc(x)}</p>`).join("")}</div><span class="cmpk ${CLS[r.kind]}">${esc(LABEL[r.kind])}</span></div>`;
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

  function html() {
    const reports = app.getState().reports || [], res = compare(reports, cur[0], cur[1], { paused: typeof paused === "function" && paused() });
    const opt = sel => [...reports].sort(older).reverse().map(r => `<option value="${r.id}"${r.id === sel ? " selected" : ""}>${esc(H.fmtDate(r.date))}${r.lab ? " · " + esc(r.lab) : ""}${r.sample ? " · sample" : ""}</option>`).join("");
    const pick = `<div class="cmppick"><label>Earlier report<select id="cmpA">${opt(res.a ? res.a.id : cur[0])}</select></label><label>Later report<select id="cmpB">${opt(res.b ? res.b.id : cur[1])}</select></label></div>`;
    const head = `<div class="shead"><div><span class="eyebrow">Compare reports</span><h2 id="sheetTitle">What changed</h2></div><button class="btn" type="button" data-x="close">Close</button></div>`;
    if (res.error) {
      const msg = { missing: "One of these reports was deleted. Pick another.", same: "Pick two different reports.", sample: "Sample reports can't be compared with your own reports." }[res.error];
      return `${head}${pick}<div class="card"><p>${esc(msg)}</p></div><div class="sfoot"><button class="btn primary" type="button" data-x="close">Done</button></div>`;
    }
    const { a, b, days, rows, counts: k } = res, paused_ = rows.some(r => r.kind === "paused");
    const sum = [k.back && `${k.back} back in range`, k.out && `${k.out} now out of range`, k.still && `${k.still} still out of range`, k.ok && `${k.ok} in range both times`].filter(Boolean);
    const gd = goodDays(a, b), meds = medsBetween(a, b);
    const groups = Object.keys(ORDER).map(kind => rows.filter(r => r.kind === kind)).filter(g => g.length);
    const ctx = [];
    if (gd && gd.n) ctx.push(`<p>Between these tests you had ${gd.g} good days out of ${gd.n} on your plan.</p>`);
    if (meds.length) ctx.push(`<p><span>Started between these tests:</span> <span translate="no">${meds.map(m => esc(window.ResetDoctor ? ResetDoctor.medLabel(m) : m.name)).join(", ")}</span>. <span>Ask your doctor how this affects these results.</span></p>`);
    return `${head}${pick}
      <div class="card cmpsum"><p><b>${esc(H.fmtDate(a.date))} → ${esc(H.fmtDate(b.date))}</b> <span class="note">${days === 1 ? "1 day apart" : `${days} days apart`}</span></p>
        ${paused_ ? `<p class="note">While you are pregnant or breastfeeding, the app shows the numbers only. Your doctor will explain them.</p>` : sum.length ? `<p class="cmpcount">${sum.map(x => `<span>${x}</span>`).join(", ")}</p>` : ""}
        <p class="note">Small ups and downs between tests are normal. The app names a change only when a result crosses its healthy range.</p></div>
      ${ctx.length ? `<div class="card cmpctx">${ctx.join("")}<p class="note">Results can change for many reasons. This shows what happened, not why.</p></div>` : ""}
      <div class="card cmplist">${groups.map(g => g.map(row).join("")).join("")}</div>
      <p class="note cmpnote">This compares numbers only. It doesn't diagnose anything. Talk to your doctor about your results.</p>
      <div class="sfoot"><button class="btn" type="button" data-cmp-share>Share</button><button class="btn primary" type="button" data-x="close">Done</button></div>`;
  }
  function render() { $("sheetIn").innerHTML = html(); }
  function open(aId, bId) {
    const reports = app.getState().reports || [];
    let p = aId && bId ? [aId, bId] : pair(reports);
    // from the banner: this report and the one before it (same kind: sample or own)
    if (!aId && bId) { const r = reports.find(x => x.id === bId), prev = r && reports.filter(x => x.id !== bId && !!x.sample === !!r.sample && older(x, r) < 0).sort(older).pop(); p = prev ? [prev.id, bId] : null; }
    if (!p) return false;
    cur = p; H.openSheet(html()); $("sheet").scrollTop = 0; return true;
  }
  document.addEventListener("change", e => {
    if (!cur || !e.target.closest("#cmpA, #cmpB")) return;
    cur = [$("cmpA").value, $("cmpB").value]; render();
  });
  document.addEventListener("click", async e => {
    if (!e.target.closest("[data-cmp-share]")) return;
    const box = $("sheetIn"), lines = [...box.querySelectorAll(".cmprow")].map(r => `${r.querySelector("b").innerText}: ${r.querySelector(".cmpv").innerText} (${r.querySelector(".cmpk").innerText})`);
    const text = `${box.querySelector("#sheetTitle").innerText}\n${box.querySelector(".cmpsum b").innerText}\n\n${lines.join("\n")}\n\n${box.querySelector(".cmpnote").innerText}`;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); app.toast("Copied");
    } catch (err) { if (err && err.name !== "AbortError") app.toast("Couldn't share. Try again."); }
  });
  window.ResetCompare = { compare, pair, open };
})();
