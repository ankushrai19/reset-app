// Body map (3.5): an illustrated body on Results → Overview. Each body system glows in the colour of its
// results (high, low, in range, not tested). Tap a glow for that system's results; the guided tour walks
// through each tested system head to toe and ends with questions to take to the doctor. Read aloud uses the
// phone's own speech (no network). Fixed text only; it never suggests medicines or doses.
(function () {
  const R = window.ResetRules;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const T = s => (window.I18N ? I18N.t(s) : s);

  // x, y: where the tap target sits on the 200 x 440 drawing; box: the close-up shown in the tour
  const SYS = [
    { id: "thyroid", name: "Thyroid", keys: ["tsh", "ft4", "ft3", "t3", "t4", "antitpo"], x: 100, y: 74, box: "70 56 60 40" },
    { id: "heart", name: "Heart and blood vessels", keys: ["chol", "ldl", "hdl", "tg", "lpa", "apob", "homocys"], x: 110, y: 122, box: "76 98 68 48" },
    { id: "liver", name: "Liver", keys: ["alt", "ast", "ggt", "bili", "dbili", "ibili", "alp", "alb", "tprot", "glob", "agratio"], x: 80, y: 163, box: "56 140 70 50" },
    { id: "sugar", name: "Blood sugar", keys: ["hba1c", "glucose", "ppbs", "rbs", "insulin", "cpep", "amylase", "lipase"], x: 124, y: 181, box: "86 160 60 44" },
    { id: "kidney", name: "Kidneys", keys: ["creatinine", "egfr", "uric", "urea", "bun", "sodium", "potassium", "chloride", "bicarb", "mg"], x: 84, y: 206, box: "66 180 68 48" },
    { id: "blood", name: "Blood, iron and B12", keys: ["hb", "iron", "ferritin", "b12", "rbc", "hct", "mcv", "mch", "mchc", "rdw", "wbc", "neut", "lymph", "mono", "eos", "baso", "anc", "alc", "amc", "aec", "abc", "plt", "tibc", "tsat", "uibc", "folate", "pt", "inr", "aptt", "fibrinogen"], x: 152, y: 150, box: "20 80 160 200" },
    { id: "bones", name: "Bones and muscles", keys: ["vitd", "calcium", "phosphorus", "pth", "ck"], x: 82, y: 300, box: "50 250 100 110" },
    { id: "whole", name: "Whole body", keys: ["crp", "esr", "ldh", "testo", "fsh", "lh", "e2", "prl", "cortisol"], whole: true, box: "0 0 200 440" }
  ];
  const ORDER = { high: 0, low: 1, maint: 2, ok: 3, none: 4 };

  function sysState(s, L) {
    const ts = s.keys.filter(k => L[k]).map(k => ({ ...L[k], key: k }));
    const bad = ts.filter(t => t.phase === "active" && (t.status === "low" || t.status === "high"));
    // 3.39: a result with no range anywhere (report or app) can't colour the system
    const judged = ts.filter(t => t.status !== "none");
    if (ts.length && !judged.length) return { ...s, ts, bad, st: "none", count: "No range on your report" };
    const st = !ts.length ? "none" : bad.some(t => t.status === "high") ? "high" : bad.length ? "low" : ts.some(t => t.phase === "maintain") ? "maint" : "ok";
    const count = !ts.length ? "Not tested yet" : bad.length ? `${bad.length} to look at` : st === "maint" ? "Back in range" : "All in range";
    return { ...s, ts, bad, st, count };
  }
  const cls = st => "s-" + (st === "maint" ? "ok" : st);

  // the drawing: outline, vessels, organs; `focus` dims everything but one system
  function figure(map, focus, box) {
    const c = id => cls(map[id].st) + (focus && focus !== id && focus !== "whole" ? " dim" : "") + (focus === id ? " on" : "");
    return `<svg class="bmsvg" viewBox="${box || "0 0 200 440"}" aria-hidden="true" focusable="false">
      <g class="bmbody ${focus === "whole" || !focus ? cls(map.whole.st) : "s-none"}">
        <circle cx="100" cy="38" r="26"/>
        <path d="M90 63 L110 63 L112 80 C130 82 146 86 152 98 L164 170 L172 236 C173 244 166 246 163 240 L150 176 L146 150 L144 210 L148 250 L142 330 L140 410 C140 420 126 422 124 412 L118 330 L104 256 L100 252 L96 256 L82 330 L76 412 C74 422 60 420 60 410 L58 330 L52 250 L56 210 L54 150 L50 176 L37 240 C34 246 27 244 28 236 L36 170 L48 98 C54 86 70 82 88 80 Z"/>
      </g>
      <g class="org lungs"><ellipse cx="82" cy="124" rx="13" ry="24"/><ellipse cx="120" cy="124" rx="13" ry="24"/></g>
      <g class="org vessels ${c("blood")}"><path d="M104 134 L102 242 L86 330 L78 404 M102 242 L114 330 L122 404 M94 96 L54 150 L38 230 M106 96 L146 150 L162 230"/></g>
      <g class="org ${c("thyroid")}"><ellipse cx="95" cy="74" rx="5" ry="4"/><ellipse cx="105" cy="74" rx="5" ry="4"/></g>
      <g class="org heart ${c("heart")}"><path d="M110 114 c6 -8 18 -4 16 6 c-1 8 -10 14 -16 20 c-6 -6 -15 -12 -16 -20 c-2 -10 10 -14 16 -6 z"/></g>
      <g class="org ${c("liver")}"><path d="M68 160 C80 150 104 152 112 160 C108 172 92 178 74 176 C66 172 64 166 68 160 Z"/></g>
      <g class="org ${c("sugar")}"><ellipse cx="114" cy="182" rx="15" ry="4.5" transform="rotate(-12 114 182)"/></g>
      <g class="org ${c("kidney")}"><ellipse cx="84" cy="204" rx="6" ry="10"/><ellipse cx="116" cy="204" rx="6" ry="10"/></g>
      <g class="org ${c("bones")}"><rect x="78" y="264" width="8" height="62" rx="4"/><rect x="114" y="264" width="8" height="62" rx="4"/><circle cx="82" cy="334" r="6"/><circle cx="118" cy="334" r="6"/></g>
    </svg>`;
  }

  // ---------- 3D body (body3d.js), loaded when the card first shows; the drawing above stays as the fallback ----------
  let ok3d = null, load3d = null;
  function webgl() {
    try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; }
  }
  function get3d() {
    if (!load3d) load3d = (webgl() ? import("./body3d.js").then(() => window.Body3D.ready) : Promise.reject(new Error("no WebGL")))
      .then(() => { ok3d = true; }, e => { ok3d = false; console.warn("3D body unavailable, showing the drawing", e); });
    return load3d;
  }
  const states = map => Object.fromEntries(Object.values(map).map(s => [s.id, s.st]));
  function mount() {
    const host = document.querySelector("#bmCard .bm3d");
    if (!host || !last || ok3d === false || !wrap.hidden) return;
    get3d().then(() => {
      if (!ok3d || !host.isConnected || !wrap.hidden) return;
      const map = Object.fromEntries(SYS.map(s => [s.id, sysState(s, last.L)]));
      host.closest(".bmstage").classList.add("is3d");
      window.Body3D.attach(host, { states: states(map), focus: picked ? sel : null, mode: "card", onPick: id => pick(id) });
    });
  }
  function pick(id) {
    sel = id; picked = true; redraw();
    const p = $("bmCard") && $("bmCard").querySelector(`[data-bm="${id}"]`); if (p) p.focus({ preventScroll: true });
  }

  // ---------- card on Overview ----------
  let sel = null, last = null, picked = false;
  function card(L, rowFn) {
    last = { L, rowFn };
    const list = SYS.map(s => sysState(s, L)), map = Object.fromEntries(list.map(s => [s.id, s]));
    if (!sel || !map[sel]) sel = ([...list].sort((a, b) => ORDER[a.st] - ORDER[b.st])[0] || list[0]).id;
    const cur = map[sel], tested = list.filter(s => s.ts.length).length;
    const pins = list.filter(s => !s.whole).map(s => `<button type="button" class="bmpin ${cls(s.st)}${s.id === sel ? " sel" : ""}" data-bm="${s.id}" style="left:${s.x / 2}%;top:${s.y / 4.4}%" aria-label="${esc(T(s.name))}" aria-pressed="${s.id === sel}"><i></i></button>`).join("");
    const whole = map.whole;
    return `<div class="card bmcard" id="bmCard">
      <div><span class="eyebrow">Body map</span><h2>Your body at a glance</h2></div>
      <div class="bmkey" aria-hidden="true"><span><i class="s-high"></i>High</span><span><i class="s-low"></i>Low</span><span><i class="s-ok"></i>In range</span><span><i class="s-none"></i>Not tested</span></div>
      <div class="bmstage${ok3d ? " is3d" : ""}">
        <div class="bm3d"></div>
        <button type="button" class="bmwhole ${cls(whole.st)}${sel === "whole" ? " sel" : ""}" data-bm="whole" aria-pressed="${sel === "whole"}"><i></i>Whole body</button>
        <div class="bmfig">${figure(map, null)}${pins}</div>
        <div class="bmscan" aria-hidden="true"></div>
        <span class="bmnote">Illustration, not a scan of you</span>
      </div>
      <div class="bmsel" aria-live="polite">
        <div class="bmselh"><h3>${esc(cur.name)}</h3><span class="note">${esc(sysLine(cur))}</span></div>
        ${cur.ts.length ? sysList(cur, L, rowFn)
          : `<p class="note">None of your reports has these tests: ${esc(cur.keys.filter(k => !R.NEWT.includes(k)).map(k => R.CATALOG[k].name).join(", "))}. Ask your doctor whether you need them.</p>`}
      </div>
      <div class="bmbtns"><button type="button" class="btn primary" data-bm="tour"${tested ? "" : " disabled"}>Start guided tour</button></div>
    </div>`;
  }
  // 3.48: only the results to look at; the full list is on All results (a system can hold 25 tests)
  function sysLine(cur) {
    const n = cur.ts.length, look = cur.bad.length, none = cur.ts.filter(t => t.status === "none").length, ok = n - look - none;
    if (!n) return T(cur.count);
    if (!look && !ok) return T("No range on your report");
    if (!look && !none) return n === 1 ? T("In range") : T("All {n} in range").replace("{n}", n);
    // 3.49: a result with no range is neither "to look at" nor "in range"
    const parts = [];
    if (look) parts.push(T("{n} to look at").replace("{n}", look));
    if (ok) parts.push(T("{n} in range").replace("{n}", ok));
    if (none) parts.push(T("{n} with no range").replace("{n}", none));
    return parts.join(", ");
  }
  function sysList(cur, L, rowFn) {
    const n = cur.ts.length;
    const all = n === 1 ? T("See it in All results") : T("See all {n} in All results").replace("{n}", n);
    return `${cur.bad.length ? `<div class="rlist">${cur.bad.map(t => rowFn(t.key, L[t.key])).join("")}</div>` : ""}
      <button type="button" class="btn bmall" data-bm="all" data-sys="${esc(cur.id)}">${esc(all)}</button>`;
  }
  // card() returns HTML that health.js puts on the page; the 3D view moves in once it is there
  const card3d = (L, rowFn) => { requestAnimationFrame(mount); return card(L, rowFn); };
  function redraw() {
    const el = $("bmCard"); if (!el || !last) return;
    el.outerHTML = card(last.L, last.rowFn);
    mount();
  }

  // ---------- guided tour (full screen) ----------
  const wrap = document.createElement("div");
  wrap.className = "bmtour"; wrap.id = "bmTour"; wrap.hidden = true;
  wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", "Guided tour of your results");
  document.body.appendChild(wrap);
  let stops = [], at = 0, prevFocus = null;
  const canSpeak = "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";

  // the same list as Results → Overview and the report Summary (ReportSummary.questions), in head-to-toe order
  function questions(list) {
    const have = list.flatMap(s => s.ts.map(t => t.key)).concat(last ? Object.keys(last.L) : []);
    return window.ReportSummary.questions(list.flatMap(s => s.ts), have);
  }
  // every system, for Results → Overview
  const questionsFor = L => window.ReportSummary.questions(SYS.map(s => sysState(s, L)).flatMap(s => s.ts), Object.keys(L));
  function stopHTML(s, i) {
    const S = window.ReportSummary, H = window.HealthUI, n = stops.length;
    const prog = Array.from({ length: n }, (_, j) => `<span class="${j <= i ? "on" : ""}"></span>`).join("");
    const head = `<div class="bmthead"><button type="button" class="iconbtn" data-bt="close" aria-label="Close tour"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="bmprog" aria-hidden="true">${prog}</div><span class="note">${i + 1} of ${n}</span></div>`;
    const say = canSpeak ? `<button type="button" class="btn bmsay" data-bt="say" aria-label="Read aloud" aria-pressed="false"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg></button>` : "";
    const back = i ? `<button type="button" class="btn" data-bt="back">Back</button>` : "";
    if (s.end) {
      const qs = questions(s.list);
      return `${head}<div class="bmtbody" id="bmSay">
        <span class="eyebrow">Last stop</span><h2>Questions for your doctor</h2>
        ${qs.length ? `<ol class="bmqs">${qs.map(q => `<li>${esc(q)}</li>`).join("")}</ol>` : `<p>Your results are all in range. At your next check-up, ask when to test again.</p>`}
        <p class="note">Take these to your next appointment. One test can't confirm or rule out a condition, and only your doctor can advise on medicines.</p>
        </div>
        <div class="bmtfoot">${back}${say}${qs.length ? `<button type="button" class="btn" data-bt="share">Share list</button>` : ""}<button type="button" class="btn primary" data-bt="close">Finish</button></div>`;
    }
    const map = s.map, info = (k, t) => S.info(k, t);
    const next = stops[i + 1];
    const helps = s.bad.map(t => info(t.key, t).act).filter(Boolean);
    return `${head}<div class="bmtbody" id="bmSay">
      <span class="eyebrow c-${cls(s.st)}">${esc(s.name)}</span>
      <h2>${esc(s.count)}</h2>
      <div class="bmzoom ${s.whole ? "whole" : ""}${ok3d ? " is3d" : ""}">${ok3d ? `<div class="bm3d"></div>` : figure(map, s.id, s.box)}<span class="bmnote">Illustration</span></div>
      <div class="card rlist">${s.ts.map(t => s.rowFn(t.key, s.L[t.key])).join("")}</div>
      <p class="note">Tap a result for more.</p>
      ${s.bad.map(t => `<div><b>${esc(R.CATALOG[t.key].name)}</b><p>${esc(R.CATALOG[t.key].about)}</p></div>`).join("")}
      ${helps.length ? `<div class="card bmhelp"><b class="c-acc">What helps</b><ul class="clean">${[...new Set(helps)].map(h => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}
      ${s.bad.length || s.st === "maint" ? `<div class="card bmhelp"><b>Ask your doctor</b><ul class="clean">${questions([s]).map(q => `<li>${esc(q)}</li>`).join("")}</ul></div>` : ""}
      ${S.srcLine([...new Map(s.ts.flatMap(t => R.testRefs(t.key)).map(r => [r.url, r])).values()])}
      </div>
      <div class="bmtfoot">${back}${say}<button type="button" class="btn primary" data-bt="next">${next.end ? "Next: Questions for your doctor" : "Next: " + esc(next.name)}</button></div>`;
  }
  function draw() {
    stopSpeech();
    wrap.innerHTML = `<div class="in">${stopHTML(stops[at], at)}</div>`;
    wrap.scrollTop = 0;
    const h = wrap.querySelector(".bm3d"), s = stops[at];
    if (h && ok3d) window.Body3D.attach(h, { states: states(s.map), focus: s.whole ? null : s.id, mode: "tour" });
    const f = wrap.querySelector("[data-bt='next'],[data-bt='close']:not(.iconbtn)"); if (f) f.focus({ preventScroll: true });
  }
  function open(toEnd) {
    if (!last) return;
    const list = SYS.map(s => sysState(s, last.L)), map = Object.fromEntries(list.map(s => [s.id, s]));
    const tested = list.filter(s => s.ts.length).map(s => ({ ...s, map, L: last.L, rowFn: last.rowFn }));
    stops = [...tested, { end: true, list: tested }];
    at = toEnd ? stops.length - 1 : 0;
    prevFocus = document.activeElement;
    wrap.hidden = false; document.body.style.overflow = "hidden";
    draw();
  }
  function close() {
    stopSpeech(); wrap.hidden = true; wrap.innerHTML = ""; document.body.style.overflow = "";
    mount();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  }

  // read aloud: the phone's own voice, in the app's language
  function stopSpeech() {
    if (!canSpeak) return;
    speechSynthesis.cancel();
    const b = wrap.querySelector("[data-bt='say']"); if (b) b.setAttribute("aria-pressed", "false");
  }
  function speak() {
    const b = wrap.querySelector("[data-bt='say']");
    if (speechSynthesis.speaking) { stopSpeech(); return; }
    const box = $("bmSay"); if (!box) return;
    const clone = box.cloneNode(true);
    clone.querySelectorAll(".bmzoom,.srcs,.rbar,.rlab,.note").forEach(x => x.remove());
    const text = clone.innerText.replace(/\s*\n\s*/g, ". ").replace(/\.\s*\./g, ".");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = window.I18N && I18N.lang === "hi" ? "hi-IN" : "en-IN";
    const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.replace("_", "-").toLowerCase().startsWith(u.lang.slice(0, 2)));
    if (v) u.voice = v;
    u.rate = 0.95;
    u.onend = u.onerror = () => { if (b && b.isConnected) b.setAttribute("aria-pressed", "false"); };
    b.setAttribute("aria-pressed", "true");
    speechSynthesis.speak(u);
  }
  async function share() {
    const items = [...wrap.querySelectorAll(".bmqs li")].map((li, i) => `${i + 1}. ${li.innerText}`);
    const text = `${wrap.querySelector("h2").innerText}\n\n${items.join("\n")}`;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); window.resetApp.toast("List copied");
    } catch (e) { if (e && e.name !== "AbortError") window.resetApp.toast("Couldn't share. Try again."); }
  }

  wrap.addEventListener("click", e => {
    const b = e.target.closest("[data-bt]"), m = e.target.closest("[data-m]");
    if (m) { stopSpeech(); window.HealthUI.openPanel(m.dataset.m); return; }
    if (!b) return;
    const a = b.dataset.bt;
    if (a === "close") close();
    else if (a === "next" && at < stops.length - 1) { at++; draw(); }
    else if (a === "back" && at > 0) { at--; draw(); }
    else if (a === "say") speak();
    else if (a === "share") share();
  });
  document.addEventListener("keydown", e => {
    if (wrap.hidden || e.key !== "Escape") return;
    const panel = document.querySelector(".panelwrap"); if (panel && !panel.hidden) return;   // the result panel closes first
    e.preventDefault(); close();
  });
  $("hBody").addEventListener("click", e => {
    const b = e.target.closest("[data-bm]"); if (!b || !b.closest("#bmCard")) return;
    const a = b.dataset.bm;
    if (a === "tour") open(false);
    else if (a === "all") { const sy = SYS.find(x => x.id === b.dataset.sys); window.HealthUI.showPane("all", sy ? { keys: sy.keys, name: sy.name } : null); $("v-health").scrollIntoView({ block: "start" }); window.scrollTo({ top: 0 }); }
    else pick(a);
  });
  window.addEventListener("langchange", () => { if (!wrap.hidden) draw(); });

  window.BodyMap = { card: card3d, open, close, SYS, sysState, questions, questionsFor };
})();
