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
    await ctx.addInitScript(([h, lang]) => { localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); if (lang) localStorage.setItem("reset84lang", lang);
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
  check("every habit on Today has a coloured icon tile", r.n > 3 && r.tiles === r.n && r.sameColour, r);
  check("habits get their kind: water → water, walk → move, sleep → sleep, sun → sun, plate → food, a medicine → medicine, an unknown one → other", r.water === "k-water" && r.walk === "k-move" && r.sleep === "k-sleep" && r.sun === "k-sun" && r.plate === "k-food" && r.med === "med" && r.other === "other", r);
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
  check("no page errors", !errs.length, errs);
  await b.close(); process.exit(fail ? 1 : 0);
})();
