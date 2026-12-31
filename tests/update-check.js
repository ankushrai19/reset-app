// node tests/update-check.js (serves its own copy of the app on port 8791, so it can change the version)
// 3.20: a new version reaches a phone that keeps the app open in the background: the app looks for
// updates when it comes back on screen, and reloads only when nothing is in progress. Made-up values only.
const { chromium, devices } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process"), http = require("http");
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(70), ok ? "" : JSON.stringify(info)); };
const root = path.join(__dirname, ".."), dir = fs.mkdtempSync(path.join(os.tmpdir(), "reset-upd-")), PORT = 8791, URL = `http://localhost:${PORT}/`;
const up = () => new Promise(r => http.get(URL, res => { res.resume(); r(true); }).on("error", () => r(false)));
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // a copy of the app files (no git, no tests)
  for (const f of fs.readdirSync(root)) if (!/^(\.git|tests|tools|node_modules)$/.test(f)) fs.cpSync(path.join(root, f), path.join(dir, f), { recursive: true });
  const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: dir, stdio: "ignore" });
  for (let i = 0; i < 50 && !(await up()); i++) await wait(100);
  const b = await chromium.launch(), errs = [];
  try {
    const ctx = await b.newContext({ ...devices["Pixel 7"] });
    await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(URL);
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 });
    await p.reload(); await p.waitForTimeout(800);   // the app has been opened before: a version is installed
    const old = await p.evaluate(() => APP_VERSION);
    // the app comes back on screen (Android keeps it alive in the background)
    const back = () => p.evaluate(() => { Object.defineProperty(document, "visibilityState", { get: () => "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    const mark = () => p.evaluate(() => { window.__same = 1; });
    const same = () => p.evaluate(() => window.__same === 1).catch(() => false);

    await mark(); await back(); await p.waitForTimeout(2500);
    check("no new version: coming back to the app doesn't reload it", await same() && (await p.evaluate(() => APP_VERSION)) === old, old);

    // a new version is published while the app is open in the background
    const sw = path.join(dir, "sw.js"), ix = path.join(dir, "index.html");
    fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/const CACHE = "reset-v\d+";/, 'const CACHE = "reset-vtest";'));
    fs.writeFileSync(ix, fs.readFileSync(ix, "utf8").replace(/const APP_VERSION="[^"]+";/, 'const APP_VERSION="9.99 (test)";'));

    // busy: the comparison sheet is open
    await p.evaluate(() => { const T = (key, value, low, high) => ({ key, name: key, value, unit: "", low, high });
      state.reports = [0, 1].map(i => ({ id: "u" + i, date: add(TODAY, -60 + i * 50), added: add(TODAY, -60 + i * 50), lab: "Sample Lab", tests: [T("vitd", 12 + i * 20, 30, 100)] })); persist(); render();
      ResetCompare.open(); });
    await mark(); await back();
    await p.waitForTimeout(5000);
    check("new version found while a sheet is open: no reload, the sheet stays open", await same() && await p.evaluate(() => !document.getElementById("sheet").hidden), "");

    // the sheet is closed: the app reloads once into the new version and says so
    await p.evaluate(() => document.querySelector('#sheet [data-x="close"]').click());
    let v = null;
    for (let i = 0; i < 40; i++) { await wait(250); v = await p.evaluate(() => typeof APP_VERSION !== "undefined" ? APP_VERSION : null).catch(() => null); if (v && v !== old) break; }
    check("after the sheet is closed the app reloads into the new version", v === "9.99 (test)", [old, v]);
    await p.waitForTimeout(500);
    const t = await p.evaluate(() => document.getElementById("toast").hidden ? "" : document.getElementById("toast").innerText).catch(() => "");
    check("it says 'Updated to version 9.99'", /Updated to version 9\.99/.test(t), t);
    check("your data is still there after the update (2 reports)", (await p.evaluate(() => state.reports.length)) === 2, "");

    // a walk timer running: no reload until it stops
    fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace('const CACHE = "reset-vtest";', 'const CACHE = "reset-vtest2";'));
    fs.writeFileSync(ix, fs.readFileSync(ix, "utf8").replace('const APP_VERSION="9.99 (test)";', 'const APP_VERSION="9.98 (test)";'));
    await p.evaluate(() => { timer = { id: "walk", start: Date.now(), end: Date.now() + 600000 }; });
    await mark(); await back(); await p.waitForTimeout(5000);
    check("new version found during a walk timer: no reload while it runs", await same() && (await p.evaluate(() => APP_VERSION)) === "9.99 (test)", "");
    await p.evaluate(() => { timer = null; });
    v = null; for (let i = 0; i < 40; i++) { await wait(250); v = await p.evaluate(() => APP_VERSION).catch(() => null); if (v === "9.98 (test)") break; }
    check("when the timer stops the app updates", v === "9.98 (test)", v);
    // 3.22: a preview copy in ./preview/ never replaces the app's offline copy, and an app update leaves its caches alone
    fs.mkdirSync(path.join(dir, "preview"), { recursive: true });
    fs.writeFileSync(path.join(dir, "preview", "index.html"), "<!doctype html><title>Preview</title><p class=pvbar>Preview page</p>");
    await p.goto(URL + "preview/"); await p.waitForTimeout(800);
    const off = await p.evaluate(async () => { const out = []; for (const k of (await caches.keys()).filter(k => k.startsWith("reset-v"))) { const r = await (await caches.open(k)).match(new URL("../index.html", location).href); out.push(r ? (await r.text()).includes("Preview page") : null); } return out; });
    check("opening the preview copy doesn't replace the app's offline copy", off.length > 0 && off.every(x => x === false), off);
    await p.evaluate(() => caches.open("reset-preview-v1").then(c => c.put("/x", new Response("x"))));
    await p.goto(URL); await p.waitForTimeout(800);
    fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace('const CACHE = "reset-vtest2";', 'const CACHE = "reset-vtest3";'));
    fs.writeFileSync(ix, fs.readFileSync(ix, "utf8").replace('const APP_VERSION="9.98 (test)";', 'const APP_VERSION="9.97 (test)";'));
    await back();
    v = null; for (let i = 0; i < 40; i++) { await wait(250); v = await p.evaluate(() => APP_VERSION).catch(() => null); if (v === "9.97 (test)") break; }
    const keys = await p.evaluate(() => caches.keys());
    check("an app update keeps the preview copy's own cache", v === "9.97 (test)" && keys.includes("reset-preview-v1") && !keys.includes("reset-vtest2"), [v, keys]);
    // Start fresh (Settings): erases only this copy's data and caches, then opens like a new install
    const ctx2 = await b.newContext({ ...devices["Pixel 7"] });
    const q = await ctx2.newPage(); q.on("pageerror", e => errs.push(e.message));
    await q.goto(URL); await q.waitForTimeout(600);
    await q.evaluate(async () => {
      localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84welcome", "1"); localStorage.setItem("reset84theme", "dark");
      localStorage.setItem("reset84cele", "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("rpv84", "{\"keep\":1}");
      const T = (key, value, low, high) => ({ key, name: key, value, unit: "", low, high });
      localStorage.setItem("reset84", JSON.stringify({ start: "2026-01-05", days: { "2026-01-05": ["water"] }, reports: [{ id: "f1", date: "2026-01-04", added: "2026-01-04", lab: "Sample Lab", tests: [T("vitd", 14, 30, 100)] }] }));
      await caches.open("reset-vold").then(c => c.put("/x", new Response("x")));
      await caches.open("reset-preview-v1").then(c => c.put("/x", new Response("x")));
    });
    await q.reload(); await q.waitForTimeout(800);
    const before = await q.evaluate(() => ({ n: state.reports.length, consent: !document.getElementById("consent").hidden, theme: document.documentElement.dataset.theme }));
    await q.evaluate(() => resetApp.showSettings());
    const fresh = q.locator("#freshAsk");
    check("Settings has a 'Start fresh' button", await fresh.isVisible(), before);
    await fresh.click();
    check("Start fresh asks first: 'Keep my data' or 'Erase everything'", await q.locator("#freshKeep").isVisible() && await q.locator("#freshGo").isVisible(), "");
    await q.locator("#freshKeep").click();
    check("'Keep my data' changes nothing (1 report, button back)", await q.locator("#freshAsk").isVisible() && (await q.evaluate(() => state.reports.length)) === 1, "");
    await q.locator("#freshAsk").click(); await q.locator("#freshGo").click();
    await q.waitForFunction(() => typeof state !== "undefined" && state.reports.length === 0 && !document.getElementById("consent").hidden, null, { timeout: 15000 }).catch(() => {});
    await q.waitForTimeout(1000);
    const after = await q.evaluate(async () => ({ n: state.reports.length, ticks: Object.keys(state.days).length, consent: !document.getElementById("consent").hidden,
      theme: localStorage.getItem("reset84theme"), keep: localStorage.getItem("rpv84"), caches: await caches.keys() }));
    check("after Erase everything: no reports, no ticks, the first-time notice shows again", before.n === 1 && !before.consent && after.n === 0 && after.ticks === 0 && after.consent, [before, after]);
    check("after Erase everything: settings such as the dark theme are gone", before.theme === "dark" && after.theme === null, [before.theme, after.theme]);
    check("Start fresh leaves the preview copy's data and cache alone and drops the app's old cache", after.keep === "{\"keep\":1}" && after.caches.includes("reset-preview-v1") && !after.caches.includes("reset-vold"), after);
    await ctx2.close();

    // the whole app starts with no internet (a phone in Airplane mode), after it was opened once online
    const ctx3 = await b.newContext({ ...devices["Galaxy S8"] }), offErr = [];
    await ctx3.addInitScript(() => { localStorage.setItem("reset84agree", "{\"v\":1}"); localStorage.setItem("reset84cele", "[\"start\",\"phase2\",\"phase3\",\"phase4\"]"); localStorage.setItem("reset84welcome", "1"); });
    const o = await ctx3.newPage(); o.on("pageerror", e => offErr.push(e.message));
    await o.goto(URL);
    await o.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 });
    await o.evaluate(() => { state.start = add(TODAY, -10); persist(); });
    await o.waitForTimeout(1500);                         // let the service worker finish keeping every file
    await o.close();
    await ctx3.setOffline(true);
    const n = await ctx3.newPage(); n.on("pageerror", e => offErr.push(e.message));
    const opened = await n.goto(URL).then(r => !!r, () => false);
    await n.waitForTimeout(1200);
    const today = await n.evaluate(() => ({ online: navigator.onLine, items: document.querySelectorAll("#list .item").length, ver: APP_VERSION })).catch(e => ({ err: String(e) }));
    check("with no internet the app opens from the phone's copy and shows today's habits", opened && today.online === false && today.items > 0, today);
    const first = await n.evaluate(() => { const li = document.querySelector("#list .item"); const id = li.dataset.id; li.click(); return { id, on: (state.days[TODAY] || []).includes(id) }; });
    await n.reload(); await n.waitForTimeout(1000);
    const kept = await n.evaluate(id => (state.days[TODAY] || []).includes(id), first.id);
    check("with no internet a habit can be ticked, and the tick is still there after reopening", first.on && kept, [first, kept]);
    const tabs = await n.evaluate(() => { const r = {}; for (const v of ["health", "plan", "progress", "today"]) { show(v); const el = document.getElementById("v-" + v); r[v] = !!el && !el.hidden && el.innerText.trim().length > 20; } return r; });
    check("with no internet Results, Plan and Progress open too", Object.values(tabs).every(Boolean), tabs);
    await n.evaluate(() => localStorage.setItem("reset84lang", "hi")); await n.reload(); await n.waitForTimeout(1200);
    const hi = await n.evaluate(() => /[\u0900-\u097F]/.test(document.body.innerText) && document.fonts.status === "loaded");
    check("with no internet the app shows Hindi, with its own fonts", hi, hi);
    await ctx3.setOffline(false); await ctx3.close();
    check("no page errors while offline", offErr.length === 0, offErr);
    check("no page errors", errs.length === 0, errs);
  } finally {
    await b.close(); server.kill(); fs.rmSync(dir, { recursive: true, force: true });
  }
  process.exit(fail ? 1 : 0);
})();
