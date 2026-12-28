// Serve the repo (python3 -m http.server 8790) then: node tests/look-check.js
// 3.29 look: a colour and icon per kind of habit, Next up by time of day, rings that fill, streak bar,
// phase colours in Progress, result tiles and tinted rows. Made-up values only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(60), ok ? "" : JSON.stringify(info)); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (o = {}) => {
    const ctx = await b.newContext({ ...devices[o.dev || "Pixel 7"], colorScheme: o.scheme || "dark", reducedMotion: o.reduced ? "reduce" : "no-preference" });
    await ctx.addInitScript(([h, lang]) => { localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); if (lang) localStorage.setItem("reset84lang", lang);
      if (h != null) { const D = Date, now = new D(); now.setHours(h, 10, 0, 0); const off = now - D.now(); window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } }; } }, [o.hour ?? null, o.lang || null]);
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    await p.evaluate(start => { const t = (k, v, lo, hi, u) => ({ key: k, name: k, value: v, unit: u, low: lo, high: hi });
      state = shape({ start: add(TODAY, start), reports: [{ id: "r", date: add(TODAY, -40), added: add(TODAY, -40), lab: "T", tests: [t("vitd", 18, 30, 100, "ng/mL"), t("hba1c", 6.1, null, 5.7, "%"), t("tsh", 2, 0.4, 4, "µIU/mL")] }], profile: {}, plan: { focusFrom: add(TODAY, -100) } });
      persist(); render(); show("today"); }, o.start ?? -30);
    return { ctx, p };
  };
  let { ctx, p } = await open({ hour: 9 });
  // ---- A: a colour and icon for each kind of habit
  let r = await p.evaluate(() => { const all = [...document.querySelectorAll("#list .item, #optList .item")];
    const k = id => { const e = all.find(x => x.dataset.id === id); return e ? [...e.classList].find(c => c.startsWith("k-")) : null; };
    return { n: all.length, tiles: all.filter(e => e.querySelector(".kt svg path")).length, water: k("water"), walk: k("walk"), sleep: k("sleep"), sun: k("sun"), plate: k("plate"),
      other: kindOf({ id: "zzz" }), med: kindOf({ id: "x", med: true }), sameColour: getComputedStyle(all[0].querySelector(".kt")).backgroundColor !== getComputedStyle(document.body).backgroundColor }; });
  const kindWalk = await p.evaluate(() => kindOf({ id: "walk" }));  // from day 22 Sunday has no walk on Today
  check("every habit on Today has a coloured icon tile", r.n > 3 && r.tiles === r.n && r.sameColour, r);
  check("habits get their kind: water → water, walk → move, sleep → sleep, sun → sun, plate → food, a medicine → medicine, an unknown one → other", r.water === "k-water" && (r.walk === "k-move" || (r.walk === null && kindWalk === "move")) && r.sleep === "k-sleep" && r.sun === "k-sun" && r.plate === "k-food" && r.med === "med" && r.other === "other", r);
  const ic = await p.evaluate(() => { const d = h => { const x = document.createElement("ul"); x.innerHTML = itemHTML(h, false, false, false, false); return [x.querySelector(".kt path").getAttribute("d"), [...x.firstElementChild.classList].find(c => c.startsWith("k-"))]; };
    return { chai: d({ id: "chai", t: "Chai with half the sugar", at: "08:00" }), alc: d({ id: "noalcohol", t: "No alcohol", at: "20:00" }), drAlc: d({ id: "dr-alcohol-1", t: "No alcohol (your doctor)", at: "20:00", dr: true }), plate: d({ id: "plate", t: "Half plate vegetables", at: "13:00" }) }; });
  check("chai has a tea cup, no alcohol a crossed-out glass (also the doctor's no alcohol advice) and the other food habits a bowl; all keep the food colour",
    ic.chai[0] !== ic.alc[0] && ic.chai[0] !== ic.plate[0] && ic.alc[0] !== ic.plate[0] && ic.drAlc[0] === ic.alc[0] && [ic.chai, ic.alc, ic.drAlc, ic.plate].every(x => x[1] === "k-food"), ic);
  r = await p.evaluate(() => { const li = document.querySelector('#list .item:not(.on), #optList .item:not(.on)'), id = li.dataset.id; li.click();
    const now = document.querySelector(`[data-id="${id}"]`); const pop = !!(now && now.querySelector(".box.pop")); render();
    const after = document.querySelector(`[data-id="${id}"]`); return { id, ticked: (state.days[TODAY] || []).includes(id), pop, popAfter: !!(after && after.querySelector(".box.pop")), bg: after ? getComputedStyle(after).backgroundColor : "" }; });
  check("ticking a habit ticks it, its box pops once, and the row is tinted in its colour", r.ticked && r.pop && !r.popAfter && r.bg !== "rgba(0, 0, 0, 0)", r);
  check("ticking a habit still counts it the same way (score unchanged by the new look)", await p.evaluate(id => scored(TODAY).some(h => h.id === id) ? score(TODAY) > 0 : true, r.id), r.id);
  // ---- B: Next up by time of day
  const tod = () => p.evaluate(() => [...document.getElementById("nextCard").classList].filter(c => c.startsWith("tod-") || c === "alldone").join(","));
  check("at 9 am the Next up card is the morning one", (await tod()) === "tod-morn", await tod());
  await ctx.close();
  for (const [h, want] of [[14, "tod-aft"], [20, "tod-eve"], [3, "tod-eve"]]) {
    ({ ctx, p } = await open({ hour: h }));
    const got = await tod();
    check(`at ${h === 14 ? "2 pm" : h === 20 ? "8 pm" : "3 am"} the Next up card is the ${want === "tod-aft" ? "afternoon" : "night"} one`, got === want, got);
    if (h === 20) {
      const done = await p.evaluate(() => { state.days[TODAY] = habits(TODAY).list.map(h => h.id); persist(); render(); return [...document.getElementById("nextCard").classList].join(","); });
      check("when every habit is ticked the card says All done, with no time-of-day colour", /alldone/.test(done) && !/tod-/.test(done), done);
      const fut = await p.evaluate(() => { view = add(TODAY, 1); render(); const c = document.getElementById("nextCard"); const x = { hidden: c.hidden, cls: c.className }; view = TODAY; render(); return x; });
      check("on another day there is no Next up card and no time-of-day colour", fut.hidden && !/tod-/.test(fut.cls), fut);
    }
    await ctx.close();
  }
  // ---- B: rings and water
  ({ ctx, p } = await open({ hour: 9 }));
  r = await p.evaluate(() => { const y = () => +document.getElementById("waterFill").getAttribute("y"); const out = [];
    for (const n of [0, 4, 8]) { state.water[TODAY] = n; persist(); render(); out.push(y()); } return out; });
  check("the water inside the ring rises with each glass (0 glasses: empty, 4: half, 8: full)", r[0] === 47 && r[1] === 28 && r[2] === 9, r);
  r = await p.evaluate(() => ["arc", "stepsArc", "waterArc"].map(id => getComputedStyle(document.getElementById(id)).transitionDuration));
  check("the three rings sweep to their new value (not jump)", r.every(t => parseFloat(t) > 0), r);
  // ---- C: streak bar
  const bar = () => p.evaluate(() => { const e = document.getElementById("streakBar"); return { w: e.style.width, bg: e.style.background, n: +document.getElementById("streakN").textContent }; });
  await p.evaluate(() => { state.days = {}; persist(); render(); });
  r = await bar(); check("no streak: the streak bar is empty", r.n === 0 && r.w === "0%", r);
  await p.evaluate(() => { for (let i = 1; i <= 12; i++) { const d = add(TODAY, -i); state.days[d] = scored(d).map(h => h.id); } persist(); render(); });
  r = await bar(); check("a 12-day streak fills the bar to 12 of 42 days (29%) in two colours", r.n === 12 && Math.abs(parseFloat(r.w) - 12 / 42 * 100) < .5 && /gradient/.test(r.bg) && (r.bg.match(/var\(--ph/g) || []).length === 2, r);
  await p.evaluate(() => { for (let i = 1; i <= 29; i++) { const d = add(TODAY, -i); state.days[d] = scored(d).map(h => h.id); } persist(); render(); });
  r = await bar(); check("a 29-day streak warms the bar to three colours", r.n === 29 && (r.bg.match(/var\(--ph/g) || []).length === 3, r);
  // ---- C: phase colours in Progress
  await p.evaluate(() => show("progress"));
  r = await p.evaluate(() => { const c = [...document.querySelectorAll("#grid .cell")]; const ph = d => [...c.find(x => x.dataset.d === add(state.start, d - 1)).classList].find(x => /^p\d$/.test(x));
    const done = c.find(x => x.classList.contains("s5")), fut = c.find(x => x.classList.contains("future"));
    return { n: c.length, p1: ph(1), p2: ph(8), p3: ph(22), p4: ph(43), key: !!document.querySelector(".hkey"), dots: document.querySelectorAll("#grid .pb i").length,
      doneBg: done && getComputedStyle(done).backgroundColor, futBg: fut && getComputedStyle(fut).backgroundColor }; });
  check("Progress colours each day by its phase (day 1 Easy start, 8 Build, 22 Strengthen, 43 Lifestyle)", r.n === 84 && r.p1 === "p1" && r.p2 === "p2" && r.p3 === "p3" && r.p4 === "p4", r);
  check("a fully done day is the phase colour, a future day stays grey, and a key explains 'None … All habits done'", r.doneBg && r.doneBg !== r.futBg && r.key && r.dots === 4, r);
  r = await p.evaluate(() => { const d = add(TODAY, -2), ids = scored(d).map(h => h.id), out = [];
    for (let k = 0; k <= ids.length; k++) { state.days[d] = ids.slice(0, k); render(); const c = document.querySelector(`#grid .cell[data-d="${d}"]`); out.push({ k, of: ids.length, s: (c.className.match(/\bs(\d)\b/) || [0, "0"])[1], bg: getComputedStyle(c).backgroundColor }); }
    return out; });
  check("each extra habit done makes the day's square one step stronger: none, then 5 steps up to all done (1 of 5 and 3 of 5 never look the same)", r.length >= 4 && r.every((x, i) => i === 0 || +x.s > +r[i - 1].s) && new Set(r.map(x => x.bg)).size === r.length && r[0].s === "0" && r[r.length - 1].s === "5", r);
  r = await p.evaluate(() => [...document.querySelectorAll("#v-progress .hkey i")].length + " | " + document.querySelector("#v-progress .hkey").innerText.replace(/\s+/g, " "));
  check("the key shows the 6 shades from 'None' to 'All habits done', and Blood test due", /^7 \| None All habits done Blood test due/.test(r), r);

  r = await p.evaluate(() => { const b = [...document.querySelectorAll("#phCards button")]; return { n: b.length, t: b.map(x => x.innerText.replace(/\n/g, " / ")), on: b.filter(x => x.classList.contains("on")).map(x => x.dataset.ph), key: document.querySelector("#v-progress .hkey").style.getPropertyValue("--pc") }; });
  check("Progress shows four phase cards (Easy start Days 1–7 … Lifestyle Days 43–84) with today's phase highlighted (day 31: Strengthen)", r.n === 4 && r.t[0] === "Easy start / Days 1–7" && r.t[3] === "Lifestyle / Days 43–84" && r.on.join() === "3", r);
  check("the 'None … All habits done' key uses the colour of today's phase", r.key === "var(--ph3)", r);
  r = await p.evaluate(async () => { scrollTo(0, 0); document.querySelector('#phCards button[data-ph="4"]').click(); await new Promise(f => setTimeout(f, 900)); const h = document.querySelector('#grid .pb[data-ph="4"]').getBoundingClientRect(); return { top: Math.round(h.top), vh: innerHeight, y: Math.round(scrollY) }; });
  check("tapping the Lifestyle card scrolls the grid to the Lifestyle weeks", r.y > 0 && r.top > 0 && r.top < r.vh, r);
  check("tapping a day in Progress still opens that day on Today", await p.evaluate(() => { const c = document.querySelector('#grid .cell:not(.future)'); c.click(); return view === c.dataset.d && !document.getElementById("v-today").hidden; }), "");
  await p.evaluate(() => { view = TODAY; render(); });
  // ---- A: result tiles and tinted rows
  await p.evaluate(() => { show("health"); HealthUI.showPane("ov"); });
  r = await p.evaluate(() => ({ tiles: document.querySelectorAll(".glance .gt .gi").length, t: [...document.querySelectorAll(".glance .gt")].map(e => e.innerText.replace(/\s+/g, " ").trim()) }));
  check("Results opens with three tiles with icons: 2 need attention, 0 back in range, 1 normal", r.tiles === 3 && /^2 need attention/.test(r.t[0]) && /^0 back in range/.test(r.t[1]) && /^1 normal/.test(r.t[2]), r);
  await p.evaluate(() => HealthUI.showPane("all"));
  r = await p.evaluate(() => { const row = k => document.querySelector(`#hBody .rrow[data-m="${k}"]`); const bg = k => getComputedStyle(row(k)).backgroundColor;
    const arrow = k => getComputedStyle(row(k).querySelector(".pill2"), "::before").content;
    return { hb: bg("hba1c"), vd: bg("vitd"), tsh: bg("tsh"), ha: arrow("hba1c"), va: arrow("vitd"), ta: arrow("tsh") }; });
  check("a high result row is tinted red with an up arrow, a low one blue with a down arrow, a normal one plain", r.hb !== r.tsh && r.vd !== r.tsh && r.hb !== r.vd && /↑/.test(r.ha) && /↓/.test(r.va) && !/[↑↓]/.test(r.ta), r);
  await ctx.close();
  // ---- reduced motion, narrow screens, light, Hindi
  ({ ctx, p } = await open({ hour: 9, reduced: true }));
  r = await p.evaluate(() => ({ ring: getComputedStyle(document.getElementById("arc")).transitionDuration, bar: getComputedStyle(document.getElementById("streakBar")).transitionDuration }));
  check("when the phone asks for less motion, the rings and streak bar don't animate", parseFloat(r.ring) === 0 && parseFloat(r.bar) === 0, r);
  await ctx.close();
  for (const o of [{ dev: "Galaxy S8", scheme: "light", hour: 14 }, { dev: "Galaxy S8", scheme: "dark", hour: 20, lang: "hi" }]) {
    ({ ctx, p } = await open(o));
    const views = ["today", "progress", "health"]; const over = [];
    for (const v of views) { await p.evaluate(v => show(v), v); await p.waitForTimeout(80); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) over.push(v); }
    check(`Galaxy S8 ${o.scheme}${o.lang ? ", Hindi" : ""}: no sideways scroll on Today, Progress or Results`, !over.length, over);
    await p.addStyleTag({ content: "html{font-size:115%}" });   // Samsung's larger default text
    await p.evaluate(() => { show("health"); HealthUI.showPane("ov"); });
    const one = await p.evaluate(() => [...document.querySelectorAll(".glance .gt span")].map(s => ({ t: s.textContent, one: s.getBoundingClientRect().height < parseFloat(getComputedStyle(s).fontSize) * 1.8, fits: s.parentElement.scrollWidth <= s.parentElement.clientWidth + 1 })));
    check(`Galaxy S8 with larger text${o.lang ? ", Hindi" : ""}: each Results tile label stays on one line and inside its tile`, one.length === 3 && one.every(x => x.one && x.fits), one);
    await p.evaluate(() => show("progress"));
    const pc = await p.evaluate(() => [...document.querySelectorAll("#phCards b, #phCards span")].map(e => ({ t: e.textContent, one: e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 1.8 || document.documentElement.dataset.lang === "hi" && e.tagName === "B" && e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 3, fits: e.parentElement.scrollWidth <= e.parentElement.clientWidth + 1 })));
    check(`Galaxy S8 with larger text${o.lang ? ", Hindi" : ""}: the phase cards' names and days fit inside the cards, never broken in the middle of a word`, pc.length === 8 && pc.every(x => x.one && x.fits), pc.filter(x => !x.one || !x.fits));
    await p.evaluate(() => { state.start = add(TODAY, -20); persist(); render(); show("today"); });
    const pw = await p.evaluate(() => { let b = document.querySelector("#nextCard .pw"), made = !b; if (made) { b = document.createElement("div"); b.className = "pw"; document.getElementById("nextCard").appendChild(b); } const d = getComputedStyle(b).flexDirection; if (made) b.remove(); return d; });
    check(`Galaxy S8${o.lang ? ", Hindi" : ""}: on Next up, "Your report" sits above its sentence so the sentence uses the full width`, pw === "column", pw);
    if (o.lang) {
      const t = await p.evaluate(() => { show("today"); const s = document.querySelector(".sbarl").innerText; show("progress"); return s + " | " + document.querySelector(".hkey").innerText; });
      check("Hindi: the streak bar and Progress key are in Hindi", /हफ़्ता/.test(t) && /कोई नहीं/.test(t) && /सारी आदतें पूरी/.test(t) && !/week|None|All habits/.test(t), t);
    }
    await ctx.close();
  }
  ({ ctx, p } = await open({ start: -20 }));
  const left = await p.evaluate(() => document.getElementById("phaseOf").textContent);
  check("one day left in a phase says '1 day left in phase 2' (not '1 days')", left === "1 day left in phase 2", left);
  await ctx.close();
  for (const scheme of ["dark", "light"]) {
    ({ ctx, p } = await open({ scheme }));
    const cr = await p.evaluate(() => { const L = x => { const m = x.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
      const g = document.getElementById("grid"), cv = document.createElement("canvas").getContext("2d"), out = [];
      for (const ph of [1, 2, 3, 4]) for (const n of [1, 2, 3, 4, 5]) { const e = document.createElement("button"); e.className = `cell p${ph} s${n}`; e.textContent = "8"; g.appendChild(e); const cs = getComputedStyle(e);
        cv.fillStyle = cs.backgroundColor; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; const a = L(`rgb(${d[0]},${d[1]},${d[2]})`), t = L(cs.color);
        out.push({ ph, n, r: +((Math.max(a, t) + .05) / (Math.min(a, t) + .05)).toFixed(1) }); e.remove(); }
      return out; });
    check(`${scheme}: the day number is readable on every shade of every phase (contrast 4.5 or more)`, cr.length === 20 && cr.every(x => x.r >= 4.5), cr.filter(x => x.r < 4.5));
    await ctx.close();
  }
  // ---- 3.33 rewards and milestones
  const openR = async (o = {}) => {
    const ctx = await b.newContext({ ...devices[o.dev || "Pixel 7"], colorScheme: "dark", reducedMotion: o.reduced ? "reduce" : "no-preference" });
    await ctx.addInitScript(([lang, seed]) => { localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); if (lang) localStorage.setItem("reset84lang", lang);
      if (seed) localStorage.setItem("reset84", seed); window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true; }; }, [o.lang || null, o.seed || null]);
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.goto(URL); await p.waitForTimeout(o.wait || 500); return { ctx, p };
  };
  const PH = ["start", "phase2", "phase3", "phase4"];
  const setup = (start, good, seen = PH) => p.evaluate(([start, good, seen]) => { localStorage.setItem("reset84cele", JSON.stringify(seen)); state = shape({ start: add(TODAY, start), profile: {}, plan: { focusFrom: add(TODAY, -200) } });
    for (let i = 1; i <= good; i++) { const d = add(TODAY, -i); state.days[d] = scored(d).map(h => h.id); } persist(); view = TODAY; render(); show("today"); __vib.length = 0; }, [start, good, seen])
    // show("today") checks for a card 400 ms later; wait for it, then put the setup back, so a slow run can't open one early
    .then(() => p.waitForTimeout(450)).then(() => p.evaluate(seen => { document.getElementById("cele").hidden = true; localStorage.setItem("reset84cele", JSON.stringify(seen)); __vib.length = 0; }, seen));
  ({ ctx, p } = await openR());
  await setup(-12, 0);
  r = await p.evaluate(async () => { const li = document.querySelector("#list .item"), col = getComputedStyle(li).getPropertyValue("--k").trim(); li.click();
    const bu = document.querySelector(".burst"), dots = bu ? bu.querySelectorAll("i").length : 0, bc = bu ? bu.style.getPropertyValue("--bc") : ""; await new Promise(f => setTimeout(f, 800));
    return { dots, same: bc === col, gone: !document.querySelector(".burst"), vib: JSON.stringify(__vib) }; });
  check("ticking a habit on Today bursts 8 dots in the habit's colour from its box, gone after a moment, with a short buzz (15 ms)", r.dots === 8 && r.same && r.gone && r.vib === "[15]", r);
  r = await p.evaluate(async () => { __vib.length = 0; const ids = scored(TODAY).map(h => h.id), need = Math.ceil(ids.length * .7); let pops = 0;
    const tk = id => (document.querySelector(`#list .item[data-id="${id}"], #optList .item[data-id="${id}"]`) || document.querySelector(`#nextCard [data-act="done"][data-id="${id}"]`)).click();
    for (const id of ids.slice(0, need)) { if ((state.days[TODAY] || []).includes(id)) continue; tk(id); if (document.getElementById("goodPop")) pops++; }
    const g = document.getElementById("goodPop"), txt = g ? g.textContent : "", oneLine = g ? g.getBoundingClientRect().height < 60 : false, glow = document.getElementById("arc").closest(".rtile").classList.contains("glow"), v = JSON.stringify(__vib);
    const last = ids[need - 1]; document.getElementById("doneBar").click(); await new Promise(f => setTimeout(f, 50));
    document.querySelector(`#doneList .item[data-id="${last}"]`).click(); tk(last);
    return { pops, txt, oneLine, glow, v, again: __vib.slice(-1)[0], score: score(TODAY) }; });
  check("reaching 70% of today's focus habits shows 'Good day' once (on one line), the habits ring glows and the phone buzzes 30 · 60 · 30", r.pops === 1 && /^Good day: 70%/.test(r.txt) && r.oneLine && r.glow && /\[30,60,30\]\]$/.test(r.v), r);
  check("unticking and ticking again the same day doesn't celebrate a second time (just the short buzz)", r.again === 15, r);
  r = await p.evaluate(() => { localStorage.removeItem("reset84cele"); const d = add(TODAY, -1); state.days[d] = []; view = d; render(); __vib.length = 0;
    for (const id of scored(d).map(h => h.id)) document.querySelector(`.item[data-id="${id}"]`).click(); const x = { pop: !!document.getElementById("goodPop") && document.getElementById("goodPop").isConnected }; view = TODAY; render(); return x; });
  r = await p.evaluate(() => { document.getElementById("goodPop") && document.getElementById("goodPop").remove(); localStorage.removeItem("reset84cele"); const d = add(TODAY, -1); state.days[d] = []; view = d; render();
    for (const id of scored(d).map(h => h.id)) document.querySelector(`.item[data-id="${id}"]`).click(); const pop = !!document.getElementById("goodPop"); view = TODAY; render(); return pop; });
  check("filling in a past day to 70% doesn't show Good day (it's for today only)", r === false, r);
  // buzz switch
  r = await p.evaluate(() => { show("settings"); const on = document.querySelector('[data-buzz="1"]').getAttribute("aria-checked"); document.querySelector('[data-buzz="0"]').click();
    const off = document.querySelector('[data-buzz="0"]').getAttribute("aria-checked"), st = localStorage.getItem("reset84buzz"); show("today"); __vib.length = 0;
    document.querySelector("#list .item, #optList .item").click(); const v = __vib.length; localStorage.setItem("reset84buzz", "1"); return { on, off, st, v }; });
  check("Settings → Buzz is On by default; Off turns every buzz off (kept on this phone)", r.on === "true" && r.off === "true" && r.st === "0" && r.v === 0, r);
  // week strip fill
  r = await p.evaluate(() => { const d = add(TODAY, -1), ids = scored(d).map(h => h.id); state.days[d] = ids.slice(0, 1); view = TODAY; render();
    const i = document.querySelector(`#week button[data-d="${d}"] i`); return { f: i.style.getPropertyValue("--f"), want: Math.round(1 / ids.length / .7 * 100) + "%", some: i.parentElement.classList.contains("some") }; });
  check("in the week strip a day with some habits done fills up part of its square (1 of 5: 29% of the way to a good day)", r.some && r.f === r.want, r);
  // streak milestones
  for (const [n, from, to] of [[7, 0, 17], [21, 17, 50], [42, 50, 100]]) {
    await setup(-60, n);
    r = await p.evaluate(() => { checkMilestone(); const c = document.getElementById("cele"), card = document.getElementById("celeCard"), i = card.querySelector(".csbar i");
      return { open: !c.hidden, h: (card.querySelector("#celeH") || {}).textContent, line: card.querySelector(".cs > span") && card.querySelector(".cs > span").textContent, from: i && i.style.getPropertyValue("--from"), to: i && i.style.getPropertyValue("--to"), vib: JSON.stringify(__vib), busy: appBusy() }; });
    check(`a ${n}-day streak opens a celebration card once: '${n} days', the streak bar sweeps from ${from}% to ${to}%, a longer buzz`, r.open && r.h === `${n} days` && r.from === `${from}%` && r.to === `${to}%` && r.vib === "[[40,80,40,80,120]]" && r.busy, r);
    r = await p.evaluate(() => { document.querySelector('[data-cele="close"]').click(); __vib.length = 0; checkMilestone(); return { open: !document.getElementById("cele").hidden, vib: __vib.length }; });
    check(`after closing, the ${n}-day card doesn't come back`, !r.open && r.vib === 0, r);
  }
  await setup(-60, 8, PH.concat("streak7:" + "x"));
  r = await p.evaluate(() => { const r0 = streakRun(); markCele("streak7:" + r0.from); checkMilestone(); return !document.getElementById("cele").hidden; });
  check("an 8-day streak whose 7-day card was already shown doesn't show anything new", r === false, r);
  await setup(-60, 9);
  r = await p.evaluate(() => { checkMilestone(); return { open: !document.getElementById("cele").hidden, h: document.getElementById("celeH") && document.getElementById("celeH").textContent, line: document.querySelector("#celeCard .cs > span") && document.querySelector("#celeCard .cs > span").textContent }; });
  check("a 9-day streak that never showed its 7-day card shows it now ('9 days', the one-week line)", r.open && r.h === "9 days" && /One full week/.test(r.line), r);
  await p.evaluate(() => document.querySelector('[data-cele="close"]').click());
  // filling in a missed day joins two runs and jumps past 7
  await setup(-8, 0);
  r = await p.evaluate(async () => { document.querySelector('[data-cele="close"]') && document.querySelector('[data-cele="close"]').click(); for (const i of [0, 1, 2, 3, 5, 6, 7]) { const d = add(state.start, i); state.days[d] = scored(d).map(h => h.id); }
    persist(); view = TODAY; render(); const before = streakRun().n; const d5 = add(state.start, 4); view = d5; render();
    for (const id of scored(d5).map(h => h.id)) document.querySelector(`#list .item[data-id="${id}"], #optList .item[data-id="${id}"]`).click();
    await new Promise(f => setTimeout(f, 700)); const onPast = !document.getElementById("cele").hidden;
    document.getElementById("todayBtn").click(); await new Promise(f => setTimeout(f, 700));
    return { before, after: streakRun().n, onPast, open: !document.getElementById("cele").hidden, h: document.getElementById("celeH") && document.getElementById("celeH").textContent }; });
  check("filling in a missed day (streak jumps from 3 to 8) shows the 7-day card when you tap Back to today ('8 days'), not while on the past day", r.before === 3 && r.after === 8 && !r.onPast && r.open && r.h === "8 days", r);
  await p.evaluate(() => document.querySelector('[data-cele="close"]').click());
  // a broken streak and a phase that began a few days ago (start date moved back): the owner's case
  await setup(-25, 0, []);
  r = await p.evaluate(() => { document.getElementById("cele").hidden = true; for (let i = 0; i < 22; i++) { const d = add(state.start, i); state.days[d] = scored(d).map(h => h.id); }
    for (let i = 22; i < 26; i++) { const d = add(state.start, i); state.days[d] = scored(d).map(h => h.id).slice(0, 1); } persist(); render(); localStorage.setItem("reset84cele", "[]");
    checkMilestone(); const h = document.getElementById("celeH").textContent; document.querySelector('[data-cele="close"]').click(); checkMilestone();
    return { day: dayN(TODAY), h, streak: streakRun().n, second: !document.getElementById("cele").hidden }; });
  check("day 26 with good days 1 to 22 and a broken streak: 'Strengthen has started' shows (first open in the phase), no streak card", r.day === 26 && r.h === "Strengthen has started" && r.streak === 0 && !r.second, r);
  r = await p.evaluate(() => { state.start = add(TODAY, -23); persist(); render(); checkMilestone(); return { day: dayN(TODAY), open: !document.getElementById("cele").hidden }; });
  check("moving the start date after the phase card was shown doesn't show it again", r.day === 24 && !r.open, r);
  r = await p.evaluate(() => { localStorage.setItem("reset84cele", JSON.stringify(["phase3:2026-01-01"])); checkMilestone(); return !document.getElementById("cele").hidden; });
  check("a phase card seen in 3.33 (saved with the start date) counts as seen", r === false, r);
  // new phase
  await setup(-7, 0, []);
  r = await p.evaluate(() => { checkMilestone(); const card = document.getElementById("celeCard"); return { day: dayN(TODAY), open: !document.getElementById("cele").hidden, h: (card.querySelector("#celeH") || {}).textContent, li: [...card.querySelectorAll("li")].map(e => e.textContent) }; });
  check("on day 8 a card says 'Build has started' and lists the step goal 5,000 → 6,500 and new habits", r.day === 8 && r.open && r.h === "Build has started" && r.li[0] === "↑Step goal: 5,000 → 6,500" && r.li.length >= 1, r);
  r = await p.evaluate(() => { document.querySelector('[data-cele="plan"]').click(); return { plan: !document.getElementById("v-plan").hidden, closed: document.getElementById("cele").hidden }; });
  check("See Plan on the new-phase card opens Plan", r.plan && r.closed, r);
  await setup(-10, 0, []);
  r = await p.evaluate(() => { checkMilestone(); return { day: dayN(TODAY), open: !document.getElementById("cele").hidden, h: document.getElementById("celeH").textContent }; });
  check("on day 11 (the app not opened since Build began) the Build card still shows once", r.day === 11 && r.open && r.h === "Build has started", r);
  await p.evaluate(() => document.querySelector('[data-cele="close"]').click());
  await setup(-21, 7, ["phase2"]);
  r = await p.evaluate(() => { checkMilestone(); const a = document.getElementById("celeH").textContent; document.querySelector('[data-cele="close"]').click(); return new Promise(f => setTimeout(() => f([a, document.getElementById("cele").hidden ? "" : document.getElementById("celeH").textContent]), 500)); });
  check("on day 22 with a 7-day streak: first 'Strengthen has started', then after closing it the 7-day card", r[0] === "Strengthen has started" && r[1] === "7 days", r);
  await ctx.close();
  // shown when the app opens, once
  const seed = await (async () => { const c = await b.newContext(); const q = await c.newPage(); await q.goto(URL); const v = await q.evaluate(() => { const st = { start: add(TODAY, -7), days: {}, water: {}, reports: [], profile: {}, plan: { focusFrom: add(TODAY, -200) } }; return JSON.stringify(st); }); await c.close(); return v; })();
  ({ ctx, p } = await openR({ seed, wait: 1800 }));
  r = await p.evaluate(() => ({ open: !document.getElementById("cele").hidden, h: document.getElementById("celeH") && document.getElementById("celeH").textContent }));
  check("opening the app on day 8 shows 'Build has started' by itself", r.open && r.h === "Build has started", r);
  await p.reload(); await p.waitForTimeout(1800);
  r = await p.evaluate(() => !document.getElementById("cele").hidden);
  check("opening the app again the same day doesn't show it again", r === false, r);
  await ctx.close();
  // less motion
  ({ ctx, p } = await openR({ reduced: true }));
  await setup(-60, 7);
  r = await p.evaluate(() => { document.querySelector("#list .item").click(); const burst = !!document.querySelector(".burst"); document.getElementById("cele").hidden = true; localStorage.removeItem("reset84cele"); checkMilestone();
    return { burst, anim: getComputedStyle(document.getElementById("celeCard")).animationName, open: !document.getElementById("cele").hidden, vib: __vib.length }; });
  check("with less motion: no burst and the card appears without moving, but it still shows and buzzes", !r.burst && r.anim === "none" && r.open && r.vib > 0, r);
  await ctx.close();
  // Galaxy S8, Hindi
  ({ ctx, p } = await openR({ dev: "Galaxy S8", lang: "hi" }));
  await setup(-7, 0, []);
  r = await p.evaluate(async () => { checkMilestone(); await new Promise(f => setTimeout(f, 200)); const c = document.getElementById("celeCard"); return { t: c.innerText, over: document.documentElement.scrollWidth > innerWidth, fits: c.getBoundingClientRect().right <= innerWidth }; });
  check("Galaxy S8 in Hindi: the new-phase card is in Hindi and fits the screen", /आगे बढ़ें चरण शुरू हो गया है/.test(r.t) && /कदमों का लक्ष्य/.test(r.t) && !/has started|Step goal|You finished/.test(r.t) && !r.over && r.fits, r);
  r = await p.evaluate(() => { document.getElementById("cele").hidden = true; goodDay(); const g = document.getElementById("goodPop"); return { t: g.textContent, h: Math.round(g.getBoundingClientRect().height) }; });
  check("Galaxy S8 in Hindi: the Good day pill is in Hindi on one line", r.t === "अच्छा दिन: 70% मुख्य आदतें पूरी" && r.h < 60, r);
  await ctx.close();
  // ---- 3.36 week strip: calendar date in the square, plan day under it
  ({ ctx, p } = await openR());
  await setup(-1, 0);
  r = await p.evaluate(() => [...document.querySelectorAll("#week button")].map(b => ({ d: b.dataset.d, sq: b.querySelector("i").textContent, pd: b.querySelector(".pd").textContent, wd: b.querySelector("span").textContent })));
  check("the week strip shows each day's calendar date in its square and 'Day 1' to 'Day 7' under it, under the right weekday", r.length === 7 && r.every((x, i) => x.sq === String(+x.d.slice(8)) && x.pd === "Day " + (i + 1) && x.wd === ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(x.d + "T12:00").getDay()]), r);
  r = await p.evaluate(() => { const b = document.querySelector(`#week button[data-d="${TODAY}"]`); return { sq: b.querySelector("i").textContent, pd: b.querySelector(".pd").textContent, head: document.querySelector("#v-today .eyebrow, #v-today header .eyebrow") && document.querySelector("#v-today .eyebrow, #v-today header .eyebrow").textContent }; });
  check("today's square shows today's date and 'Day 2', matching the heading", r.sq === String(new Date().getDate()) && r.pd === "Day 2", r);
  await setup(-30, 0);
  r = await p.evaluate(() => { const bs = [...document.querySelectorAll("#week button")]; return { ok: bs.every(b => b.querySelector("i").textContent === String(+b.dataset.d.slice(8))), pds: bs.map(b => b.querySelector(".pd").textContent) }; });
  check("a later week shows its calendar dates and plan days 29 to 35", r.ok && r.pds[0] === "Day 29" && r.pds[6] === "Day 35", r);
  r = await p.evaluate(() => { state.start = "2026-01-29"; render(); view = "2026-02-01"; render(); const bs = [...document.querySelectorAll("#week button")]; view = TODAY; return bs.map(b => b.querySelector("i").textContent + "/" + b.querySelector(".pd").textContent); });
  check("a week from 29 Jan to 4 Feb shows 29, 30, 31, 1, 2, 3, 4 with Day 1 to Day 7", r.join(",") === "29/Day 1,30/Day 2,31/Day 3,1/Day 4,2/Day 5,3/Day 6,4/Day 7", r);
  r = await p.evaluate(() => { const b = document.querySelector("#week button"); return b.getAttribute("aria-label"); });
  check("the strip's spoken label still says the plan day and weekday", /^Day 1, /.test(r), r);
  await ctx.close();
  for (const [dev, lang] of [["Galaxy S8", "en"], ["Galaxy S8", "hi"]]) {
    ({ ctx, p } = await openR({ dev, lang }));
    await setup(-40, 0);
    r = await p.evaluate(() => { const bs = [...document.querySelectorAll("#week button")]; return { over: document.documentElement.scrollWidth > innerWidth, fit: bs.every(b => { const e = b.querySelector(".pd"); return e.scrollWidth <= b.getBoundingClientRect().width + 1; }), pd: bs[0].querySelector(".pd").textContent }; });
    check(`${dev}${lang === "hi" ? " in Hindi" : ""}: 'Day 36' fits under each square (no sideways scroll)`, !r.over && r.fit && r.pd === (lang === "hi" ? "दिन 36" : "Day 36"), r);
    await ctx.close();
  }
  // ---- 3.35 start card
  ({ ctx, p } = await openR());
  await setup(0, 0, []);
  r = await p.evaluate(() => { checkMilestone(); const card = document.getElementById("celeCard"); return { day: dayN(TODAY), open: !document.getElementById("cele").hidden, h: (card.querySelector("#celeH") || {}).textContent,
    li: [...card.querySelectorAll("li")].map(e => e.textContent), focus: scored(TODAY).slice(0, 3).map(h => h.t), vib: JSON.stringify(__vib), cc: card.style.getPropertyValue("--cc") }; });
  check("on day 1 a yellow card says 'Your 12 weeks start today' with the step goal (5,000 a day) and today's first 3 focus habits", r.day === 1 && r.open && r.h === "Your 12 weeks start today" && r.li[0] === "↑Step goal: 5,000 steps a day" && r.li.slice(1).join("|") === r.focus.map(t => "+" + t).join("|") && r.cc === "var(--ph1)" && r.vib === "[[40,80,40,80,120]]", r);
  r = await p.evaluate(() => { document.querySelector('[data-cele="plan"]').click(); const plan = !document.getElementById("v-plan").hidden; show("today"); checkMilestone(); return { plan, again: !document.getElementById("cele").hidden }; });
  check("See Plan opens Plan, and the start card doesn't show again", r.plan && !r.again, r);
  await setup(-2, 0, []);
  r = await p.evaluate(() => { checkMilestone(); return { day: dayN(TODAY), h: document.getElementById("celeH") && !document.getElementById("cele").hidden ? document.getElementById("celeH").textContent : "" }; });
  check("opening the app first on day 3 says 'Your 12 weeks have started'", r.day === 3 && r.h === "Your 12 weeks have started", r);
  await p.evaluate(() => document.querySelector('[data-cele="close"]').click());
  await setup(-8, 0, []);
  r = await p.evaluate(() => { checkMilestone(); const a = document.getElementById("celeH").textContent; document.querySelector('[data-cele="close"]').click(); checkMilestone(); return { a, again: !document.getElementById("cele").hidden, seenStart: celeList().includes("start") }; });
  check("on day 9 (Build) there is no start card, only 'Build has started'", r.a === "Build has started" && !r.again && !r.seenStart, r);
  await setup(10, 0, []);
  r = await p.evaluate(() => { checkMilestone(); return !document.getElementById("cele").hidden; });
  check("a plan that starts in the future shows no start card yet", r === false, r);
  // right after saving the first own report
  await setup(0, 0, []);
  const res = { date: "2026-12-20", lab: "Sample Lab", tests: [{ key: "vitd", name: "Vitamin D", value: 12, unit: "ng/mL", low: 30, high: 100 }, { key: "hb", name: "Haemoglobin", value: 14.1, unit: "g/dL", low: 13, high: 17 }] };
  r = await p.evaluate(async res => { state.reports = []; persist(); show("health"); HealthUI.review(JSON.parse(JSON.stringify(res))); await new Promise(f => setTimeout(f, 150));
    document.querySelector('#sheet [data-x="save"]').click(); await new Promise(f => setTimeout(f, 1600));
    return { res: !document.getElementById("v-health").hidden, open: !document.getElementById("cele").hidden, h: document.getElementById("celeH") && document.getElementById("celeH").textContent, n: state.reports.length }; }, res);
  check("saving the first report opens 'Your 12 weeks start today' over Results", r.n === 1 && r.res && r.open && r.h === "Your 12 weeks start today", r);
  r = await p.evaluate(async res => { document.querySelector('[data-cele="close"]').click(); localStorage.setItem("reset84cele", "[]"); res.date = "2026-12-22"; HealthUI.review(res); await new Promise(f => setTimeout(f, 150));
    document.querySelector('#sheet [data-x="save"]').click(); await new Promise(f => setTimeout(f, 1600)); return { n: state.reports.length, open: !document.getElementById("cele").hidden }; }, res);
  check("saving a second report doesn't open the start card on Results", r.n === 2 && !r.open, r);
  r = await p.evaluate(async () => { state.reports = []; persist(); localStorage.setItem("reset84cele", "[]"); show("health"); document.getElementById("hSample").click();
    await new Promise(f => setTimeout(f, 1600)); return { sample: state.reports.filter(r => r.sample).length, open: !document.getElementById("cele").hidden }; });
  check("adding the sample reports doesn't open the start card on Results", r.sample === 2 && !r.open, r);
  await ctx.close();
  ({ ctx, p } = await openR({ dev: "Galaxy S8", lang: "hi" }));
  await setup(0, 0, []);
  r = await p.evaluate(async () => { checkMilestone(); await new Promise(f => setTimeout(f, 200)); const c = document.getElementById("celeCard"); return { t: c.innerText, over: document.documentElement.scrollWidth > innerWidth, fits: c.getBoundingClientRect().right <= innerWidth }; });
  check("Galaxy S8 in Hindi: the start card is in Hindi and fits the screen", /आपके 12 हफ़्ते आज से शुरू/.test(r.t) && /रोज़ 5,000 कदम/.test(r.t) && /दिन 1 · चरण 1/.test(r.t) && !/start today|Step goal|Small steps/.test(r.t) && !r.over && r.fits, r);
  await ctx.close();
  check("no page errors", !errs.length, errs);
  await b.close(); process.exit(fail ? 1 : 0);
})();
