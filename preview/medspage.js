// MedsPage (3.24): the Medicines page, with two sections.
// "My medicines": the medicines the doctor prescribed (the same card, form and buttons as Doctor visit; nothing new is stored).
// "Search medicine": type a salt (with or without its strength) or a brand you added, and see the Jan Aushadhi medicines
// with that salt, grouped by exactly what is in them, with their prices. Indian market only. The search text is not saved.
// Never "best" or "recommended": the doctor or pharmacist decides any switch.
(function () {
  const app = window.resetApp;
  const T = s => (window.I18N ? I18N.t(s) : s);
  const M = () => window.ResetMeds;
  const $ = id => document.getElementById(id);
  let pane = "mine", q = "";
  const link = s => `<a href="${esc(s.u)}" target="_blank" rel="noopener" translate="no">${esc(s.t)}</a>`;
  const fmtD = d => parse(d).toLocaleDateString((window.I18N && I18N.loc) || undefined, { day: "numeric", month: "short", year: "numeric" });
  const price = x => esc(T(`${x.n} for ${M().rupees(x.mrp)} (${M().rupees(x.mrp / x.n)} each)`));
  // a group's heading: what is in it, when the reader understood the name; else the product's own name
  const clean = G => G.salts.every(s => s.n.split(" ").length <= 3 && !/\d/.test(s.n));
  function groupHTML(G, r) {
    const type = G.slow ? T("Slow release") : G.gr ? T("Gastro-resistant") : "";
    const tag = r.how === "exact" && r.want ? (G.same ? `<span class="mk ok">${esc(T("Same type"))}</span>` : `<span class="mk">${esc(T("Different type"))}</span>`) : "";
    const head = clean(G) ? G.salts.map(M().amtText).join(" + ") : G.items[0].name;
    return `<div class="mdgroup"><p><b translate="no">${esc(head)}</b>${type ? ` <span class="note">· ${esc(type)}</span>` : ""} ${tag}</p>
      ${G.items.map(x => `<div class="mdrow"><span translate="no">${esc(x.name)}</span><span class="note">${price(x)}</span></div>`).join("")}</div>`;
  }
  function results() {
    const el = $("mdRes"); if (!el) return;
    const own = window.ResetDoctor ? ResetDoctor.curMeds() : [];
    if (!M().loaded()) { el.innerHTML = `<p class="note">${esc(T("Loading Jan Aushadhi prices…"))}</p>`; M().load().then(results).catch(() => { el.innerHTML = `<p class="note">${esc(T("Couldn't load the Jan Aushadhi list. Check your internet and try again."))}</p>`; }); return; }
    const r = M().search(q, own);
    if (r.kind === "short") { el.innerHTML = `<p class="note">${esc(T("Type at least 3 letters."))}</p>`; return; }
    const out = [];
    if (r.mine.length) out.push(`<div class="card"><h3>${esc(T("Your medicines"))}</h3>${r.mine.map(m => `<div class="mdrow"><span><b translate="no">${esc(m.name + (m.str ? " " + m.str : ""))}</b>${m.p && m.p.salts.length ? `<br><span class="note">${esc(T("Contains:"))}</span> <span translate="no" class="note">${esc(m.p.salts.map(M().amtText).join(" + "))}</span>${m.p.slow ? ` <span class="note">${esc(T("(slow release)"))}</span>` : ""}` : ""}</span><span class="note">${m.each ? esc(T(`${m.pack} for ${M().rupees(m.mrp)} (${M().rupees(m.each)} each)`)) : esc(T("No price added"))}</span></div>`).join("")}</div>`);
    if (r.keep.length) out.push(`<div class="card"><p class="medwarn">${esc(T("Ask your doctor before changing the brand of this medicine: even small differences between brands can matter."))}</p><p class="note">${r.keep.map(k => link(M().SRC[k])).join(" · ")}</p></div>`);
    if (r.groups.length || r.others.length) {
      const intro = r.how === "exact" ? (r.brand ? T(`Jan Aushadhi medicines with exactly the same salts and strength as ${r.brand}:`) : T("Jan Aushadhi medicines with exactly this salt and strength:"))
        : r.how === "near" ? T("No Jan Aushadhi medicine with exactly this salt and strength. These have a salt with this name; they may be a different medicine or strength. Check them against the salt printed on your strip.")
        : r.how === "start" ? T("These have a salt whose name starts with what you typed. Check it against the salt printed on your strip.")
        : T("Jan Aushadhi medicines with this salt, by what is in them:");
      out.push(`<div class="card"><h3>${esc(T("Jan Aushadhi"))}</h3><p class="note">${esc(intro)}</p>${r.groups.map(G => groupHTML(G, r)).join("")}
        ${r.others.length ? `<div class="mdgroup"><p><b>${esc(T("Other medicines with this salt"))}</b></p>${r.others.map(x => `<div class="mdrow"><span translate="no">${esc(x.name)}</span><span class="note">${price(x)}</span></div>`).join("")}</div>` : ""}
        ${r.more ? `<p class="note">${esc(T(`Showing ${r.groups.length} of ${r.total}. Add the strength to see fewer, for example metformin 500.`))}</p>` : ""}</div>`);
    } else if (r.kind !== "found" || (!r.keep.length && r.mine.length)) {
      out.push(`<div class="card"><p class="note">${esc(T(r.kind === "form" ? "Jan Aushadhi prices are shown for tablets and capsules only." : r.mine.length ? "No Jan Aushadhi medicine with exactly the same salts, strengths and type." : "Not found. The app knows Jan Aushadhi medicines by their salt, and brand names only for medicines you have added. Type the salt printed on the strip, for example metformin 500."))}</p></div>`);
    }
    out.push(`<p class="note">${esc(T(`Ask your doctor or pharmacist before you switch. Jan Aushadhi MRP as of ${fmtD(M().asOf())}; shops may sell for less.`))} ${link(M().SRC.ja)} · ${link(M().SRC.kendra)} · ${link(M().SRC.msd)}</p>`);
    el.innerHTML = out.join("");
  }
  function render() {
    const el = $("mdBody"); if (!el || !window.ResetDoctor) return;
    document.querySelectorAll("#mdSeg [data-md]").forEach(b => b.setAttribute("aria-selected", b.dataset.md === pane));
    if (pane === "mine") {
      el.innerHTML = `<p class="note">Medicines your doctor prescribed. Each one shows on Today at the right meal. The app never suggests or changes medicines or doses.</p>
        ${ResetDoctor.medsCard()}
        <button class="btn drwide" type="button" data-dr-open>Doctor visit: advice, tests and visits</button>`;
    } else if (!$("mdQ")) {
      el.innerHTML = `<p class="note">Search by salt (for example metformin 500) or by a brand you have added. Prices are Jan Aushadhi MRPs (the government's generic medicines in India); other brands aren't in the app yet.</p>
        <input class="mdsearch" id="mdQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="Salt or brand, e.g. metformin 500" aria-label="Search medicine">
        <div id="mdRes" class="view" style="gap:12px"></div>`;
      $("mdQ").value = q; results();
    } else results();
  }
  function open(p) {
    pane = p === "search" ? "search" : "mine";
    if ($("mdBody")) $("mdBody").innerHTML = "";
    render(); app.show("meds");
    if (pane === "search") setTimeout(() => $("mdQ") && $("mdQ").focus(), 50);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-md],[data-meds-open]"); if (!b) return;
    if (b.dataset.medsOpen !== undefined) { open(b.dataset.medsOpen); return; }
    if (b.dataset.md !== pane) { pane = b.dataset.md; $("mdBody").innerHTML = ""; render(); }
  });
  let t = null;
  document.addEventListener("input", e => { if (e.target.id !== "mdQ") return; q = e.target.value; clearTimeout(t); t = setTimeout(results, 150); });
  window.MedsPage = { open, render, results };
})();
