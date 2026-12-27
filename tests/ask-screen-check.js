// Serve the repo (python3 -m http.server 8790) then: node tests/ask-screen-check.js
// The Ask screen itself: open it, type a question, tap a result, close it. Made-up values only.
const { chromium, devices } = require("playwright");
const URL = process.env.URL || "http://localhost:8790/";
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(60), ok ? "" : JSON.stringify(info)); };
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const dev of ["Pixel 7", "Galaxy S8"]) {
    const ctx = await b.newContext({ ...devices[dev] });
    await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    await p.evaluate(() => {
      const t = (k, v, lo, hi, u) => ({ key: k, name: k, value: v, unit: u, low: lo, high: hi });
      state = shape({ start: add(TODAY, -20), reports: [{ id: "r", date: add(TODAY, -3), added: add(TODAY, -3), lab: "T", tests: [t("vitd", 18, 30, 100, "ng/mL"), t("hb", 14.2, 13, 17, "g/dL")] }], profile: {}, plan: { focusFrom: add(TODAY, -100) } });
      persist(); render(); show("health");
    });
    const on = dev === "Pixel 7" ? "" : ` (${dev})`;
    await p.click("#askOpen"); await p.waitForTimeout(150);
    let r = await p.evaluate(() => ({ open: !document.getElementById("askScreen").hidden, focus: document.activeElement && document.activeElement.id, chips: document.querySelectorAll("#askSuggest [data-ask]").length }));
    check("the Results search bar opens Ask with the cursor in the box and example questions" + on, r.open && r.focus === "askQ" && r.chips > 0, r);
    await p.fill("#askQ", "vitamin d"); await p.press("#askQ", "Enter"); await p.waitForTimeout(150);
    r = await p.evaluate(() => ({ t: document.getElementById("askOut").innerText, over: document.documentElement.scrollWidth > innerWidth }));
    check("typing 'vitamin d' shows your value 18 and 'Below the healthy range'" + on, /18/.test(r.t) && /Below the healthy range/.test(r.t) && !r.over, r.t.slice(0, 200));
    await p.click('#askOut [data-m="vitd"]'); await p.waitForTimeout(300);
    r = await p.evaluate(() => ({ panel: document.getElementById("panelIn") && document.getElementById("panelIn").innerText.slice(0, 120) }));
    check("tapping the result opens its details panel" + on, /Vitamin D/.test(r.panel || ""), r);
    await p.evaluate(() => document.querySelector("[data-x=pclose]").click()); await p.waitForTimeout(200);
    await p.click("#askClear"); await p.waitForTimeout(100);
    r = await p.evaluate(() => ({ q: document.getElementById("askQ").value, out: document.getElementById("askOut").innerText.trim(), x: document.getElementById("askClear").hidden }));
    check("Clear empties the box and the answer" + on, r.q === "" && r.out === "" && r.x, r);
    await p.click("#askSuggest [data-ask]"); await p.waitForTimeout(150);
    r = await p.evaluate(() => ({ q: document.getElementById("askQ").value, out: document.getElementById("askOut").innerText.length }));
    check("tapping an example question asks it" + on, r.q.length > 0 && r.out > 20, r);
    await p.click("#askBack"); await p.waitForTimeout(150);
    r = await p.evaluate(() => ({ hidden: document.getElementById("askScreen").hidden, scroll: document.body.style.overflow }));
    check("Back closes Ask and the page scrolls again" + on, r.hidden && r.scroll === "", r);
    await ctx.close();
  }
  // 3.28: the example questions start from your own results
  {
    const ctx = await b.newContext({ ...devices["Galaxy S8"] });
    await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    const chips = () => p.evaluate(() => { ResetSearch.open(); const c = [...document.querySelectorAll("#askSuggest [data-ask]")].map(b => b.dataset.ask); ResetSearch.close(); return c; });
    let r = await chips();
    check("no reports: Ask shows the general example questions", r.length === 5 && r[0] === "What are my vitamin results?", r);
    await p.evaluate(() => { const t = (k, v, lo, hi, u) => ({ key: k, name: k, value: v, unit: u, low: lo, high: hi });
      state = shape({ start: add(TODAY, -20), reports: [{ id: "r", date: add(TODAY, -3), added: add(TODAY, -3), lab: "T", tests: [t("vitd", 18, 30, 100, "ng/mL"), t("ldl", 150, null, 100, "mg/dL"), t("tsh", 2.1, 0.4, 4, "µIU/mL"), t("hb", 14.2, 13, 17, "g/dL")] }], profile: {}, plan: { focusFrom: add(TODAY, -100) } }); persist(); render(); });
    r = await chips();
    const kinds = await p.evaluate(c => c.slice(0, 2).map(q => { const a = ResetSearch.answer(q, state.reports); return a.kind + ":" + (a.found || []).map(f => f.key).join(); }), r);
    check("with results: the first questions are about your own results out of range ('Why is my LDL (bad) cholesterol high?', 'Why is my Vitamin D low?'), never one in range", r.length === 5 && r.slice(0, 2).sort().join("|") === ["Why is my LDL (bad) cholesterol high?", "Why is my Vitamin D low?"].sort().join("|") && !r.some(q => /TSH|Haemoglobin/.test(q)), r);
    check("each of your own questions gets an answer about that test (not 'couldn't match')", kinds.every(k => /^answer:(ldl|vitd)$/.test(k)), kinds);
    await p.evaluate(() => ResetSearch.open()); await p.click('#askSuggest [data-ask^="Why is my Vitamin D"]'); await p.waitForTimeout(150);
    r = await p.evaluate(() => document.getElementById("askOut").innerText);
    check("tapping 'Why is my Vitamin D low?' shows your vitamin D value 18 and 'Below the healthy range'", /18/.test(r) && /Below the healthy range/.test(r), r.slice(0, 160));
    await p.evaluate(() => { ResetSearch.close(); I18N.setLang("hi"); }); await p.waitForTimeout(150);
    await p.evaluate(() => ResetSearch.open()); await p.waitForTimeout(150);
    r = await p.evaluate(() => [...document.querySelectorAll("#askSuggest [data-ask]")].map(b => b.innerText));
    const hk = await p.evaluate(c => c.slice(0, 2).map(q => ResetSearch.answer(q, state.reports).kind), r);
    check("Hindi: your own questions are in Hindi and Ask understands them", r.slice(0, 2).every(q => /क्यों है/.test(q)) && hk.every(k => k === "answer"), { r, hk });
    await ctx.close();
  }
  // 3.37: what to eat, in the result panel and in Ask
  for (const [dev, lang] of [["Pixel 7", "en"], ["Galaxy S8", "en"], ["Galaxy S8", "hi"]]) {
    const ctx = await b.newContext({ ...devices[dev], colorScheme: "dark" });
    await ctx.addInitScript(l => { localStorage.setItem("reset84cele", "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84lang", l); }, lang);
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL); await p.waitForTimeout(500);
    await p.evaluate(() => {
      const t = (k, v, lo, hi, u) => ({ key: k, name: k, value: v, unit: u, low: lo, high: hi });
      state = shape({ start: add(TODAY, -20), reports: [{ id: "r", date: add(TODAY, -3), added: add(TODAY, -3), lab: "T", tests: [t("vitd", 9.8, 30, 100, "ng/mL"), t("hb", 14.2, 13, 17, "g/dL"), t("ldl", 150, null, 100, "mg/dL")] }], profile: {}, plan: { focusFrom: add(TODAY, -100) } });
      persist(); render(); show("health");
    });
    const on = ` (${dev}${lang === "hi" ? ", Hindi" : ""})`, hi = lang === "hi";
    await p.evaluate(() => HealthUI.openPanel("vitd")); await p.waitForTimeout(400);
    let r = await p.evaluate(() => { const el = document.getElementById("panelIn"); return { t: el.innerText, src: [...el.querySelectorAll(".food ~ .srcs a, .srcs a")].map(a => a.href), over: document.documentElement.scrollWidth > innerWidth || el.scrollWidth > el.clientWidth + 1 }; });
    check("low vitamin D panel shows what to eat (fatty fish, egg yolks, mushrooms, fortified milk), that food alone is rarely enough, and the MedlinePlus source" + on,
      (hi ? /क्या खाएँ/.test(r.t) && /अंडे की ज़र्दी/.test(r.t) && /सिर्फ़ खाने से/.test(r.t) : /What to eat/i.test(r.t) && /Egg yolks/.test(r.t) && /Fatty fish \(salmon, mackerel, tuna\)/.test(r.t) && /Mushrooms/.test(r.t) && /Fortified milk/.test(r.t) && /food alone is rarely enough/.test(r.t))
      && r.src.includes("https://medlineplus.gov/ency/article/002405.htm") && !r.over, { t: r.t.slice(0, 900), src: r.src, over: r.over });
    await p.screenshot({ path: `${process.env.QA || "/tmp"}/eat-panel-${dev.replace(/ /g, "")}-${lang}.png` });
    await p.evaluate(() => document.querySelector("[data-x=pclose]").click()); await p.waitForTimeout(200);
    await p.evaluate(() => HealthUI.openPanel("hb")); await p.waitForTimeout(300);
    r = await p.evaluate(() => document.getElementById("panelIn").innerHTML);
    check("an in-range result's panel has no food list" + on, !/class="sx food"/.test(r), r.slice(0, 200));
    await p.evaluate(() => document.querySelector("[data-x=pclose]").click()); await p.waitForTimeout(200);
    await p.evaluate(() => ResetSearch.open(document.documentElement.lang === "hi" ? "विटामिन D के लिए क्या खाएं" : "what should i eat in case of low vitamin D")); await p.waitForTimeout(300);
    r = await p.evaluate(() => ({ t: document.getElementById("askOut").innerText, food: document.querySelectorAll("#askOut .sx.food").length, over: document.documentElement.scrollWidth > innerWidth }));
    check("Ask: 'what should I eat for low vitamin D' answers with your value and the food list" + on, /9\.8/.test(r.t) && r.food === 1 && (hi ? /अंडे की ज़र्दी/.test(r.t) : /Egg yolks/.test(r.t)) && !r.over, { t: r.t.slice(0, 600), food: r.food });
    await p.screenshot({ path: `${process.env.QA || "/tmp"}/eat-ask-${dev.replace(/ /g, "")}-${lang}.png` });
    await p.evaluate(() => ResetSearch.open(document.documentElement.lang === "hi" ? "मुझे क्या खाना चाहिए" : "what should i eat")); await p.waitForTimeout(300);
    r = await p.evaluate(() => ({ t: document.getElementById("askOut").innerText, keys: [...document.querySelectorAll("#askOut .mcard [data-m]")].map(x => x.dataset.m) }));
    check("Ask: 'what should I eat' lists foods for the results out of range (vitamin D, LDL), not the normal one" + on, r.keys.sort().join() === "ldl,vitd", r);
    await ctx.close();
  }
  check("no page errors", !errs.length, errs);
  await b.close(); process.exit(fail ? 1 : 0);
})();
