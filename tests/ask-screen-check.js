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
  check("no page errors", !errs.length, errs);
  await b.close(); process.exit(fail ? 1 : 0);
})();
