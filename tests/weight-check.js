// Serve the repo (python3 -m http.server 8790) then: node tests/weight-check.js
// Weight goal (3.13): BMI with the Indian cut-offs (ICMR–NIN 2024), healthy target, progress, speed, unplanned weight loss
// (MedlinePlus), Settings, Trends, Today, pregnancy, sync, narrow screens. Made-up values only.
const fs = require("fs"), path = require("path");
const { chromium, devices } = require("playwright");
const W = require("../weight.js");
const URL = process.env.URL || "http://localhost:8790/";
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(!!ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(72), ok ? "" : JSON.stringify(info)); };
const T = "2026-12-24", add = (d, n) => W.plus(d, n);
const weeks = (from, list) => Object.fromEntries(list.map((w, i) => [add(from, 7 * i), { w }]));

// ---- the rules (no browser) ----
check("BMI 80 kg at 170 cm is 27.7, in the obesity range for Indians (over 27.5)", W.bmi(80, 170) === 27.7 && W.band(27.7) === "obese", W.bmi(80, 170));
check("BMI bands for Indians: 18 under, 22.5 healthy, 23 overweight, 27.5 overweight", [18, 22.5, 23, 27.5].map(W.band).join() === "under,healthy,over,over", [18, 22.5, 23, 27.5].map(W.band));
check("a healthy weight at 170 cm is 53.5 to 66.4 kg (BMI 18.5 to 23)", JSON.stringify(W.healthy(170)) === '{"lo":53.5,"hi":66.4}', W.healthy(170));
const S = (pf, body) => ({ profile: { height: 170, weight: 80, ...pf }, body: body || {} });
check("lose: a target below a healthy weight is refused (50 kg at 170 cm)", JSON.stringify(W.check("lose", 50, S())) === '{"k":"low","lo":53.5}', W.check("lose", 50, S()));
check("lose: a target above your weight now is refused", (W.check("lose", 85, S()) || {}).k === "notbelow", W.check("lose", 85, S()));
check("lose: 65 kg from 80 kg at 170 cm is accepted", W.check("lose", 65, S()) === null, W.check("lose", 65, S()));
check("gain: a target above a healthy weight is refused", (W.check("gain", 70, S({ weight: 55 })) || {}).k === "high", W.check("gain", 70, S({ weight: 55 })));
check("gain: a target below your weight now is refused", (W.check("gain", 50, S({ weight: 55 })) || {}).k === "notabove", W.check("gain", 50, S({ weight: 55 })));
check("lose or gain needs your height first", (W.check("lose", 65, S({ height: "" })) || {}).k === "height", W.check("lose", 65, S({ height: "" })));
check("any goal needs your weight first", (W.check("keep", 0, S({ weight: "" })) || {}).k === "weight", W.check("keep", 0, S({ weight: "" })));
check("keep my weight needs no height or target", W.check("keep", NaN, S({ height: "" })) === null, W.check("keep", NaN, S({ height: "" })));
check("the latest weigh-in counts as your weight now, not the profile's", W.current(S({}, { [add(T, -7)]: { w: 78 } })) === 78, W.current(S({}, { [add(T, -7)]: { w: 78 } })));
let s = S(); s.profile.goal = W.make("lose", 65, s, add(T, -35));
check("a new goal starts from your weight now and today's date", JSON.stringify(s.profile.goal) === `{"kind":"lose","target":65,"from":"${add(T, -35)}","startW":80}`, s.profile.goal);
check("a new target for the same goal keeps where you started", JSON.stringify(W.make("lose", 68, s, T)) === `{"kind":"lose","target":68,"from":"${add(T, -35)}","startW":80}`, W.make("lose", 68, s, T));
check("keep my weight keeps your weight now", W.make("keep", NaN, s, T).target === 80, W.make("keep", NaN, s, T));

s.body = weeks(add(T, -35), [80, 79.4, 78.8, 78.2, 77.6, 77]);
let o = W.progress(s, T);
check("progress: now is the average of the last 3 weigh-ins (77.6 kg), 2.4 kg lost, 12.6 left", o.now === 77.6 && o.n === 3 && o.done === 2.4 && o.left === 12.6, o);
check("losing 0.6 kg a week says 'steady'", o.rate === 0.6 && o.notes.includes("steady"), o);
s.body = weeks(add(T, -35), [80, 78.5, 77, 75.5, 74, 72.5]); o = W.progress(s, T);
check("losing 1.5 kg a week warns: gradual, about half a kilogram a week is safe", o.rate === 1.5 && o.notes.includes("fast"), o);
s.body = weeks(add(T, -35), [80, 80.2, 79.9, 80.1, 80, 80]); o = W.progress(s, T);
check("no change for 4 weeks points to the habits that help most", o.notes.includes("stall") && !o.notes.includes("steady"), o);
s.body = weeks(add(T, -35), [80, 72, 66, 64.5, 64.8, 64.6]); o = W.progress(s, T);
check("target reached suggests changing the goal to keep your weight", o.reached && o.notes[0] === "reached" && o.pct === 1, o);
s.body = { [add(T, -35)]: { w: 80 } }; o = W.progress(s, T);
check("with no weigh-in since the start, progress waits for one", o.n === 1 && o.now === 80 && o.done === 0, o);
s.body = {}; o = W.progress(s, T);
check("with no weigh-ins at all, the start weight is used", o.n === 0 && o.now === 80, o);
const g = S({ weight: 52, height: 165 }); g.profile.goal = W.make("gain", 56, g, add(T, -28)); g.body = weeks(add(T, -28), [52, 52.6, 53, 53.4, 54]);
o = W.progress(g, T);
check("gain: 53.5 kg (average) is 1.5 kg gained, 2.5 kg to go, no speed advice", o.done === 1.5 && o.left === 2.5 && !o.notes.includes("fast") && !o.notes.includes("steady"), o);
const k = S({ weight: 60 }); k.profile.goal = W.make("keep", NaN, k, add(T, -14));
k.body = weeks(add(T, -14), [60, 61, 61.5]); check("keep: within 2 kg says 'keeping steady'", W.progress(k, T).notes.join() === "keeping", W.progress(k, T));
k.body = weeks(add(T, -14), [60, 63, 63.5]); check("keep: more than 2 kg above says so", W.progress(k, T).notes.join() === "above", W.progress(k, T));
k.body = weeks(add(T, -14), [60, 56, 55.5]); check("keep: more than 2 kg below asks you to talk to your doctor if not trying", W.progress(k, T).notes.join() === "below", W.progress(k, T));
k.body = weeks(add(T, -14), [52, 52, 52]); k.profile.goal = { kind: "keep", target: 52, from: add(T, -14), startW: 52 };
check("keep with a weight under a healthy weight asks you to see your doctor", W.progress(k, T).notes.includes("under"), W.progress(k, T));
const dm = S({ diab: "yes" }); dm.profile.goal = W.make("lose", 65, dm, T);
check("lose on diabetes medicines: talk to your doctor first", W.progress(dm, T).notes.includes("diab"), W.progress(dm, T));
const u = (goal, body) => W.unplanned({ profile: { height: 170, goal }, body }, T);
check("unplanned: 70 to 66.4 kg in 7 months (5%) without a goal is flagged", !!u(null, { [add(T, -200)]: { w: 70 }, [T]: { w: 66.4 } }), u(null, { [add(T, -200)]: { w: 70 }, [T]: { w: 66.4 } }));
check("unplanned: 100 to 95.5 kg (4.5 kg, 4.5%) is flagged", !!u(null, { [add(T, -90)]: { w: 100 }, [T]: { w: 95.5 } }), 0);
check("unplanned: 70 to 68 kg (3%) is not flagged", u(null, { [add(T, -90)]: { w: 70 }, [T]: { w: 68 } }) === null, 0);
check("unplanned: a drop over more than a year is not flagged", u(null, { [add(T, -400)]: { w: 70 }, [T]: { w: 66 } }) === null, 0);
check("unplanned: not flagged when the goal is to lose weight", u({ kind: "lose", target: 60, from: add(T, -200), startW: 70 }, { [add(T, -200)]: { w: 70 }, [T]: { w: 66 } }) === null, 0);
check("unplanned: flagged with a goal to keep the weight", !!u({ kind: "keep", target: 70, from: add(T, -200), startW: 70 }, { [add(T, -200)]: { w: 70 }, [T]: { w: 66 } }), 0);

// sync: the goal lives in profile, which the merge keeps
const src = fs.readFileSync(path.join(__dirname, "../sync.js"), "utf8"), fn = src.match(/function merge\(local, cloud\) \{[\s\S]*?\n\}/);
const merge = new Function("return " + fn[0])();
const goal = { kind: "lose", target: 65, from: "2026-12-01", startW: 80 };
const m = merge({ start: "2026-12-01", days: {}, profile: { height: 170, goal } }, { start: "2026-12-01", days: {}, profile: { height: 170, weight: 79 } });
check("sync keeps the goal set on this phone", JSON.stringify(m.profile.goal) === JSON.stringify(goal) && m.profile.weight === 79, m.profile);

// ---- the screens ----
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const [dev, scheme] of [["Pixel 7", "light"], ["Galaxy S8", "dark"]]) {
    const ctx = await b.newContext({ ...devices[dev], colorScheme: scheme });
    await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    const set = st => p.evaluate(st => { state = shape({ start: add(TODAY, -40), profile: { height: 170, weight: 80, ...st.profile }, plan: { focusFrom: add(TODAY, -100) }, body: st.body || {} }); view = TODAY; persist(); render(); }, st);
    const tag = ` (${dev}, ${scheme})`;
    await set({});
    const before = await p.evaluate(() => { const o = []; for (let i = -40; i < 44; i++) o.push(habits(add(TODAY, i)).list.map(h => h.id).join()); return o; });
    await p.evaluate(() => show("settings"));
    let r = await p.evaluate(() => document.getElementById("goalHint").innerText);
    check("Settings shows your weight, BMI and a healthy weight for your height" + tag, /80 kg \(BMI 27\.7\)/.test(r) && /53\.5 to 66\.4 kg/.test(r), r);
    await p.selectOption("#goalKind", "lose");
    r = await p.evaluate(() => !document.getElementById("goalWWrap").hidden); check("choosing 'Lose weight' asks for a target" + tag, r, r);
    await p.fill("#goalW", "50"); await p.click("#goalSave");
    r = await p.evaluate(() => ({ msg: document.getElementById("goalMsg").innerText, goal: state.profile.goal }));
    check("a target below a healthy weight shows why and isn't saved" + tag, /below a healthy weight for your height\. Choose 53\.5 kg or more/.test(r.msg) && !r.goal, r);
    await p.fill("#goalW", "68"); await p.click("#goalSave");
    r = await p.evaluate(() => ({ msg: document.getElementById("goalMsg").innerText, goal: state.profile.goal, ls: JSON.parse(localStorage.getItem("reset84")).profile.goal }));
    check("a healthy target is saved (on this phone too)" + tag, r.goal && r.goal.kind === "lose" && r.goal.target === 68 && r.goal.startW === 80 && r.ls && r.ls.target === 68 && r.msg === "", r);
    r = await p.evaluate(() => { const o = []; for (let i = -40; i < 44; i++) o.push(habits(add(TODAY, i)).list.map(h => h.id).join()); return o; });
    check("setting a goal changes no habits, on past or later days" + tag, r.every((x, i) => x === before[i]), r.findIndex((x, i) => x !== before[i]));
    await set({ profile: { goal: { kind: "lose", target: 68, from: "2026-11-19", startW: 80 } }, body: { "2026-11-19": { w: 80 }, "2026-11-26": { w: 79.4 }, "2026-12-03": { w: 78.8 }, "2026-12-10": { w: 78.2 }, "2026-12-17": { w: 77.6 } } });
    await p.evaluate(() => show("trends")); await p.waitForTimeout(150);
    r = await p.evaluate(() => { const c = document.getElementById("wGoal"); return c ? { t: c.innerText, w: c.querySelector(".wbar span").style.width, src: [...c.querySelectorAll(".srcs a")].map(a => a.href) } : null; });
    check("Trends: goal card with start, target, kg lost, kg left, BMI and a progress bar" + tag, r && /Lose weight: from 80 kg to 68 kg/.test(r.t) && /1\.8 kg lost so far/.test(r.t) && /10\.2 kg left/.test(r.t) && /BMI 27\.1: overweight for Indians/.test(r.t) && r.w === "15%", r);
    check("Trends: the goal card links ICMR–NIN and MedlinePlus" + tag, r && r.src.some(u => /nin\.res\.in/.test(u)) && r.src.some(u => /003107/.test(u)), r && r.src);
    check("Trends: steady loss of 0.6 kg a week" + tag, r && /Losing about 0\.6 kg a week/.test(r.t), r && r.t);
    // Today: on weigh-in days or the day you log a weight
    r = await p.evaluate(() => { show("today"); render(); return { card: !!document.querySelector("#offer #wGoal"), weighDay: habits(TODAY).list.some(h => h.id === "weigh") }; });
    check("Today: the goal card shows only on weigh-in days" + tag, r.card === r.weighDay, r);
    await p.evaluate(() => { state.body[TODAY] = { w: 77 }; render(); });
    r = await p.evaluate(() => !!document.querySelector("#offer #wGoal"));
    check("Today: the goal card shows the day you log a weight" + tag, r, r);
    // remove the goal
    await p.evaluate(() => show("settings")); await p.selectOption("#goalKind", ""); await p.click("#goalSave");
    r = await p.evaluate(() => { show("trends"); return { goal: state.profile.goal, card: !!document.getElementById("wGoal") }; });
    check("'Not set' removes the goal and its card" + tag, !r.goal && !r.card, r);
    // pregnancy: goals off
    await set({ profile: { sex: "f", preg: "yes", goal: { kind: "lose", target: 60, from: "2026-12-01", startW: 70 } }, body: { "2026-06-01": { w: 75 }, [await p.evaluate(() => TODAY)]: { w: 69 } } });
    r = await p.evaluate(() => { show("settings"); const s = { hidden: document.getElementById("goalFields").hidden, hint: document.getElementById("goalHint").innerText }; show("trends"); s.card = !!document.getElementById("wGoal"); show("today"); s.safe = document.getElementById("safety").innerText; return s; });
    check("pregnant or breastfeeding: goals are off, no goal card, no weight-loss note" + tag, r.hidden && /off during pregnancy/.test(r.hint) && !r.card && !/didn't plan/.test(r.safe), r);
    // unplanned weight loss note on Today, dismissed with "I've talked to my doctor"
    await set({ body: { "2026-06-01": { w: 75 }, [await p.evaluate(() => TODAY)]: { w: 70 } } });
    r = await p.evaluate(() => { show("today"); return document.getElementById("safety").innerText; });
    check("Today: 5 kg lost without a goal shows 'Weight loss you didn't plan' with MedlinePlus" + tag, /Weight loss you didn't plan/.test(r) && /75 kg on .* and 70 kg now, 5 kg less/.test(r) && /MedlinePlus/.test(r), r.slice(0, 300));
    await p.click('[data-ack="wloss"]');
    r = await p.evaluate(() => ({ s: document.getElementById("safety").innerText, ack: state.plan.ack.wloss === TODAY }));
    check("'I've talked to my doctor' hides it until a later weigh-in" + tag, !/didn't plan/.test(r.s) && r.ack, r);
    r = await p.evaluate(() => { state.plan.ack.wloss = add(TODAY, -1); render(); return document.getElementById("safety").innerText; });
    check("a note dismissed before the latest weigh-in shows again" + tag, /Weight loss you didn't plan/.test(r), r.slice(0, 200));
    // no overflow on Settings, Trends, Today with everything showing
    await set({ profile: { diab: "yes", goal: { kind: "lose", target: 68, from: "2026-11-19", startW: 80 } }, body: { "2026-11-19": { w: 80 }, "2026-11-26": { w: 78.5 }, "2026-12-03": { w: 77 }, "2026-12-10": { w: 75.5 }, "2026-12-17": { w: 74 } } });
    for (const v of ["settings", "trends"]) {
      r = await p.evaluate(v => { show(v); return { over: document.documentElement.scrollWidth > innerWidth, fast: /losing about 1\.5 kg a week/.test(document.body.innerText) }; }, v);
      check(`no sideways scroll on ${v} with the goal card` + tag, !r.over, r);
    }
    check("Trends: losing 1.5 kg a week warns, and diabetes medicines say talk to your doctor" + tag, await p.evaluate(() => /You are losing about 1\.5 kg a week/.test(document.body.innerText) && /medicines for diabetes: talk to your doctor before trying to lose weight/.test(document.body.innerText)), "");
    r = await p.evaluate(() => { show("settings"); return [...document.querySelectorAll("#srcList a")].map(a => a.href); });
    check("Settings → sources lists the MedlinePlus page on weight loss" + tag, r.some(u => /003107/.test(u)), r.length);
    // Hindi
    if (dev === "Pixel 7") {
      await p.evaluate(() => I18N.setLang("hi")); await p.waitForTimeout(150);
      r = await p.evaluate(() => { show("trends"); return document.getElementById("wGoal").innerText; });
      check("Hindi: the goal card is in Hindi", /वज़न घटाना: 80 kg से 68 kg तक/.test(r) && /भारतीयों के लिए/.test(r) && !/Lose weight|so far|kg left|Started on/.test(r), r.slice(0, 300));
      r = await p.evaluate(() => { show("settings"); return document.getElementById("goalCard").innerText; });
      check("Hindi: the Settings goal card is in Hindi", /वज़न का लक्ष्य/.test(r) && /स्वस्थ वज़न/.test(r) && !/healthy weight|Save goal|Lose weight/.test(r), r.slice(0, 300));
      await p.evaluate(() => I18N.setLang("en"));
    }
    // ---- Weight progress page (3.25) ----
    const TD = await p.evaluate(() => TODAY), wk = i => W.plus(TD, -35 + 7 * i);
    const B0 = Object.fromEntries([80, 79.4, 78.8, 78.2, 77.6].map((w, i) => [wk(i), { w, waist: 96 - i * 0.5 }]));
    await set({ profile: { sex: "m", goal: { kind: "lose", target: 68, from: wk(0), startW: 80 } }, body: B0 });
    const hab0 = await p.evaluate(() => { const o = []; for (let i = -40; i < 44; i++) o.push(habits(add(TODAY, i)).list.map(h => h.id).join()); return o; });
    await p.evaluate(() => show("trends"));
    await p.click("#addBtn"); await p.click('[data-add="body"]'); await p.waitForTimeout(100);
    r = await p.evaluate(() => ({ page: !document.getElementById("v-wt").hidden, sheet: !document.getElementById("bodySheet").hidden, focus: document.activeElement && document.activeElement.id }));
    check("+ → Weight and waist opens the Weight progress page with the weight box ready" + tag, r.page && !r.sheet && r.focus === "wtW", r);
    r = await p.evaluate(() => [...document.querySelectorAll("#wtBody .wtsum tr")].map(t => t.innerText.replace(/\s+/g, " ").trim()));
    check("summary table: start 80 kg, now 78.2 kg (average of the last 3), target 68, lost 1.8, left 10.2, pace 0.6 kg a week, BMI 27.1" + tag,
      /^Start 80 kg on /.test(r[0]) && r[1] === "Now 78.2 kg" && r[2] === "Target 68 kg" && r[3] === "Lost so far 1.8 kg" && r[4] === "Left 10.2 kg" && r[5] === "Pace, last 4 weeks 0.6 kg a week lost" && r[6] === "BMI now 27.1", r);
    r = await p.evaluate(() => [...document.querySelectorAll("#wtBody .wtlog tbody tr")].map(t => [...t.cells].slice(1, 4).map(c => c.innerText).join(" ")));
    check("entries table: newest first, with the change from the weigh-in before (−0.6) and waist" + tag, r.length === 5 && r[0] === "77.6 −0.6 94" && r[4] === "80 – 96", r);
    // a weigh-in you forgot: an earlier date
    await p.fill("#wtDate", wk(4) < W.plus(TD, -3) ? W.plus(TD, -3) : W.plus(TD, -1)); await p.dispatchEvent("#wtDate", "change");
    const dForgot = await p.inputValue("#wtDate");
    await p.fill("#wtW", "77.2"); await p.fill("#wtWaist", "93.5"); await p.click("#wtForm [type=submit]"); await p.waitForTimeout(100);
    r = await p.evaluate(d => ({ e: state.body[d], ls: JSON.parse(localStorage.getItem("reset84")).body[d], rows: document.querySelectorAll("#wtBody .wtlog tbody tr").length, pw: state.profile.weight, date: document.getElementById("wtDate").value }), dForgot);
    check("an entry for an earlier day you forgot is saved for that day, listed, and becomes your weight now" + tag, r.e && r.e.w === 77.2 && r.e.waist === 93.5 && r.ls && r.ls.w === 77.2 && r.rows === 6 && r.pw === 77.2 && r.date === TD, r);
    r = await p.evaluate(() => { const o = []; for (let i = -40; i < 44; i++) o.push(habits(add(TODAY, i)).list.map(h => h.id).join()); return o; });
    check("adding or changing weights changes no habits, on past or later days" + tag, r.every((x, i) => x === hab0[i]), r.findIndex((x, i) => x !== hab0[i]));
    // edit an older entry
    await p.click(`#wtBody [data-wt-day="${wk(1)}"]`); await p.waitForTimeout(50);
    r = await p.evaluate(() => ({ d: document.getElementById("wtDate").value, w: document.getElementById("wtW").value, c: document.getElementById("wtWaist").value, h: document.querySelector("#wtFormCard h3").innerText, note: document.querySelector("#wtFormCard .note").innerText }));
    check("Edit on a row fills the form with that day's numbers and says saving replaces it" + tag, r.d === wk(1) && r.w === "79.4" && r.c === "95.5" && r.h === "Change an entry" && /Saving replaces it/.test(r.note), r);
    await p.fill("#wtW", "79.1"); await p.click("#wtForm [type=submit]"); await p.waitForTimeout(50);
    r = await p.evaluate(d => state.body[d], wk(1));
    check("Save changes replaces that day's weight and keeps its waist" + tag, r.w === 79.1 && r.waist === 95.5, r);
    // wrong numbers and dates
    await p.fill("#wtW", "300"); await p.click("#wtForm [type=submit]"); await p.waitForTimeout(50);
    r = await p.evaluate(() => ({ t: (document.getElementById("toast") || {}).innerText || "", today: state.body[TODAY] }));
    check("a weight of 300 kg is refused with the allowed range, nothing saved" + tag, /weight 25–250 kg/.test(r.t) && !r.today, r);
    r = await p.evaluate(() => { document.getElementById("wtDate").value = add(TODAY, 3); document.getElementById("wtW").value = "77"; document.getElementById("wtForm").requestSubmit(); return { e: state.body[add(TODAY, 3)], t: (document.getElementById("toast") || {}).innerText || "" }; });
    check("a date in the future is refused" + tag, !r.e && /not in the future/.test(r.t), r);
    await p.evaluate(() => { ResetWeight.openPage(false); });
    await p.click("#wtForm [type=submit]"); await p.waitForTimeout(50);
    r = await p.evaluate(() => ({ e: state.body[TODAY], t: (document.getElementById("toast") || {}).innerText || "" }));
    check("Save with both boxes empty asks for a weight or waist and saves nothing" + tag, !r.e && /Enter your weight or waist/.test(r.t), r);
    // delete: asks first
    await p.click(`#wtBody [data-wt-day="${dForgot}"]`); await p.click("[data-wt-del]");
    r = await p.evaluate(() => ({ q: document.querySelector("#wtFormCard .note").innerText, keep: !!document.querySelector("[data-wt-keep]") }));
    check("Delete this entry asks first, with Keep and Delete" + tag, /^Delete the entry for /.test(r.q) && r.keep, r);
    await p.click("[data-wt-keep]");
    r = await p.evaluate(d => !!state.body[d], dForgot); check("Keep leaves the entry as it was" + tag, r, r);
    await p.click(`#wtBody [data-wt-day="${dForgot}"]`); await p.click("[data-wt-del]"); await p.click("[data-wt-del-yes]"); await p.waitForTimeout(50);
    r = await p.evaluate(d => ({ has: d in state.body, v: state.body[d], ls: JSON.parse(localStorage.getItem("reset84")).body[d], rows: document.querySelectorAll("#wtBody .wtlog tbody tr").length, pw: state.profile.weight }), dForgot);
    check("Delete removes the entry from the list, keeps it as removed for sync, and your weight goes back to the one before (77.6 kg)" + tag, r.has && r.v === null && r.ls === null && r.rows === 5 && r.pw === 77.6, r);
    r = await p.evaluate(() => { show("trends"); render(); return { t: document.body.innerText.includes("Weight and waist"), btn: !!document.querySelector("#v-trends [data-wt-open]") }; });
    check("Trends still shows the weight graph after a delete (an old bug: a removed day synced from the other phone broke it)" + tag, r.t && r.btn, r);
    // the buttons that open it, and Back
    await p.click("#v-trends #wGoal [data-wt-open]"); r = await p.evaluate(() => !document.getElementById("v-wt").hidden);
    check("the Weight goal card has 'See progress and entries', which opens the page" + tag, r, r);
    await p.click("#wtBack"); r = await p.evaluate(() => !document.getElementById("v-trends").hidden);
    check("Back returns to the screen you came from (Trends)" + tag, r, r);
    // no goal
    await set({ body: B0 });
    await p.evaluate(() => ResetWeight.openPage(false));
    r = await p.evaluate(() => ({ rows: [...document.querySelectorAll("#wtBody .wtsum tr")].map(t => t.innerText.replace(/\s+/g, " ").trim()), btn: !!document.querySelector("[data-wt-goal]") }));
    check("without a goal: latest, first entry, change (−2.4 kg), BMI and 'Set a weight goal'" + tag, /^Latest 77\.6 kg on /.test(r.rows[0]) && /^First entry 80 kg on /.test(r.rows[1]) && r.rows[2] === "Change −2.4 kg" && r.rows[3] === "BMI now 26.9" && r.btn, r);
    await p.click("[data-wt-goal]"); r = await p.evaluate(() => ({ s: !document.getElementById("v-settings").hidden, f: document.activeElement.id }));
    check("'Set a weight goal' opens Settings at the goal form" + tag, r.s && r.f === "goalKind", r);
    await set({}); await p.evaluate(() => ResetWeight.openPage(false));
    r = await p.evaluate(() => ({ t: document.getElementById("wtBody").innerText, log: !!document.querySelector(".wtlog") }));
    check("with no entries: 'No entries yet' and no empty table" + tag, /No entries yet/.test(r.t) && !r.log, r);
    await set({ profile: { sex: "f", preg: "yes", goal: { kind: "lose", target: 60, from: wk(0), startW: 70 } }, body: B0 });
    await p.evaluate(() => ResetWeight.openPage(false));
    r = await p.evaluate(() => document.getElementById("wtBody").innerText);
    check("pregnant or breastfeeding: numbers only, no BMI, goals off, no goal button" + tag, /Latest\s+77\.6 kg/.test(r) && /off during pregnancy/.test(r) && !/Set a weight goal|Lost so far|BMI/.test(r), r.slice(0, 200));
    await set({ profile: { goal: { kind: "keep", target: 78, from: wk(0), startW: 80 } }, body: B0 });
    await p.evaluate(() => ResetWeight.openPage(false));
    r = await p.evaluate(() => [...document.querySelectorAll("#wtBody .wtsum tr")].map(t => t.innerText.replace(/\s+/g, " ").trim()));
    check("keep my weight: weight to keep, now and the difference (+0.2 kg)" + tag, r[0] === "Weight to keep 78 kg" && r[1] === "Now 78.2 kg" && r[2] === "Difference +0.2 kg", r);
    r = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    check("no sideways scroll on the Weight progress page" + tag, !r, r);
    // the weekly weigh-in tick still opens the quick sheet
    r = await p.evaluate(() => { show("today"); openBody(TODAY); const o = !document.getElementById("bodySheet").hidden; document.getElementById("bodySheet").hidden = true; return o; });
    check("the quick Weight and waist sheet still works (weekly weigh-in)" + tag, r, r);
    if (dev === "Pixel 7") {
      await p.evaluate(() => I18N.setLang("hi")); await p.evaluate(() => ResetWeight.openPage(false)); await p.waitForTimeout(150);
      r = await p.evaluate(() => document.getElementById("v-wt").innerText);
      check("Hindi: the Weight progress page is in Hindi", /वज़न की प्रगति/.test(r) && /जो वज़न बनाए रखना है/.test(r) && /आपके लिखे वज़न/.test(r) && !/Weight|Now|Edit|Change|entr/.test(r), r.slice(0, 400));
      await p.evaluate(() => I18N.setLang("en"));
    }
    await ctx.close();
  }
  // sync: a removed day is kept as null, so a phone with unsent changes doesn't bring it back
  const mm = merge({ start: "2026-12-01", days: {}, body: { "2026-12-10": null, "2026-12-17": { w: 77 } } }, { start: "2026-12-01", days: {}, body: { "2026-12-10": { w: 78 }, "2026-12-03": { w: 79 } } });
  check("sync: a weight deleted on this phone stays deleted when merged with the cloud copy", mm.body["2026-12-10"] === null && mm.body["2026-12-03"].w === 79 && mm.body["2026-12-17"].w === 77, mm.body);
  check("no page errors", !errs.length, errs);
  await b.close(); process.exit(fail ? 1 : 0);
})();
