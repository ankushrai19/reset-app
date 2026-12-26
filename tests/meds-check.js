// node tests/meds-check.js (needs: python3 -m http.server 8790)
// Medicines: the salt typed from the strip and the Jan Aushadhi medicine with the same salts and its price (3.23),
// and the Medicines page with My medicines and Search medicine (3.24).
// Uses the real Jan Aushadhi list in data/ and made-up medicines.
const { chromium, devices } = require("playwright");
const M = require("../medicines.js"), DATA = require("../data/janaushadhi.json");
let fail = 0;
const check = (label, ok, info) => { if (!ok) fail++; require("./log")(ok, label, JSON.stringify(info)); console.log((ok ? "PASS " : "FAIL ") + label.padEnd(70), ok ? "" : JSON.stringify(info)); };
M.setList(DATA);
const names = t => M.parse(t).salts.map(M.amtText).join(" + ");
const first = t => { const r = M.match(t); return r.hits ? r.hits[0].code : r.kind; };

// ---------- reading what is in a medicine ----------
check("'Metformin Hydrochloride 500 mg SR' is read as metformin 500 mg, slow release", names("Metformin Hydrochloride 500 mg SR") === "metformin 500 mg" && M.parse("Metformin Hydrochloride 500 mg SR").slow, names("Metformin Hydrochloride 500 mg SR"));
check("two salts in any order and with '+' are the same medicine", M.key(M.parse("Glimepiride 2 mg + Metformin 500 mg")) === M.key(M.parse("Metformin 500mg and Glimepiride 2mg Tablets")), "");
check("units: 1500 mcg = 1.5 mg, 1 g = 1000 mg, 60,000 IU stays IU", M.parse("Methylcobalamin 1500 mcg").salts[0].amt === 1.5 && M.parse("Paracetamol 1 g").salts[0].amt === 1000 && names("Vitamin D3 60,000 IU") === "cholecalciferol 60,000 IU", "");
check("other names: thyroxine = levothyroxine, vitamin D3 = cholecalciferol", names("Thyroxine sodium 50 mcg") === "levothyroxine 50 mcg" && names("Vit D3 60000 IU") === "cholecalciferol 60,000 IU", [names("Thyroxine sodium 50 mcg")]);
check("'calcium carbonate' keeps 'calcium' (only salt-form words after the name are dropped)", names("Calcium carbonate 500 mg") === "calcium carbonate 500 mg", names("Calcium carbonate 500 mg"));
check("without a strength nothing is read (never guessed)", M.parse("Metformin SR").salts.length === 0 && M.match("Cough syrup").kind === "none", "");
check("every Jan Aushadhi name reads without leftover words (release, tablets, IP)", DATA.items.every(x => M.parse(x[1]).salts.every(s => !/release|tablet|capsule|\bip\b|gastro|enteric|resistan/.test(s.n))), "");

// ---------- the Jan Aushadhi match ----------
check("Metformin 500 mg finds 'Metformin Hydrochloride Tablets IP 500mg' (10 for ₹6.81)", first("Metformin 500 mg") === 145, first("Metformin 500 mg"));
check("Metformin 500 mg SR finds the prolonged-release one, never the plain one", first("Metformin 500 mg SR") === 372, first("Metformin 500 mg SR"));
check("plain metformin never matches a slow-release one, and the other way round", M.match("Metformin 1000 mg").hits === undefined || M.match("Metformin 1000 mg").hits.every(h => !h.p.slow), "");
check("Glimepiride 2 mg + Metformin 500 mg SR finds the same two salts in one tablet", first("Glimepiride 2 mg + Metformin 500 mg SR") === 34, first("Glimepiride 2 mg + Metformin 500 mg SR"));
check("one salt never matches a combination that has it (Atorvastatin 10 mg)", M.match("Atorvastatin 10 mg").hits.every(h => h.p.salts.length === 1), "");
check("a different strength is no match (Atorvastatin 15 mg)", M.match("Atorvastatin 15 mg").kind === "nomatch", M.match("Atorvastatin 15 mg").kind);
check("levothyroxine, phenytoin and digoxin: no other brand, 'ask your doctor' with its source", ["Thyroxine 50 mcg", "Phenytoin 100 mg", "Digoxin 0.25 mg"].every(t => M.match(t).kind === "keep"), "");
check("syrups, drops and injections get no price (tablets and capsules only)", M.match("Cholecalciferol drops 800 IU per ml").kind === "form", M.match("Cholecalciferol drops 800 IU per ml").kind);
check("several matches are sorted by price per tablet (vitamin D3 60,000 IU)", (r => r.hits.length === 2 && r.hits[0].mrp / r.hits[0].n <= r.hits[1].mrp / r.hits[1].n)(M.match("Cholecalciferol 60000 IU")), "");
check("a typed gastro-resistant medicine matches only a gastro-resistant one", M.match("Aspirin 75 mg EC").hits.every(h => h.p.gr), "");

// ---------- course and the same salt twice ----------
check("course: twice a day for 30 days = 60 tablets; once a week for 56 days = 8; no end = a month", M.course({ pat: "101", days: 30 }).n === 60 && M.course({ pat: "week", days: 56 }).n === 8 && M.course({ pat: "100", days: null }).month, "");
check("course: 'only when needed' has no course", M.course({ pat: "sos" }) === null, "");
const tw = M.same([{ id: "a", salt: "Metformin 500 mg SR" }, { id: "b", salt: "Glimepiride 2 mg + Metformin 500 mg" }, { id: "c", salt: "Atorvastatin 10 mg" }]);
check("two medicines with metformin warn each other, the third doesn't", tw.a && tw.b && !tw.c && tw.a[0].salts[0] === "metformin", tw);

// ---------- Search medicine (3.24) ----------
const S = (q, own) => M.search(q, own || []);
const gl = r => (r.groups || []).map(G => G.salts.map(M.amtText).join(" + ") + (G.slow ? " SR" : "") + (G.gr ? " GR" : "") + (G.same ? " same" : ""));
const OWN = [{ id: "a", name: "Glycomet SR", salt: "Metformin 500 mg SR", mrp: 34.5, pack: 10 }, { id: "b", name: "Thyronorm", salt: "Thyroxine 50 mcg" }];
let r = S("metformin 500");
check("search 'metformin 500' (no mg) finds exactly metformin 500 mg: plain one 'same type', slow-release one 'different type'", r.how === "exact" && gl(r).join("|") === "metformin 500 mg same|metformin 500 mg SR", gl(r));
r = S("metformin 500 sr");
check("search 'metformin 500 sr' puts the slow-release one first, marked 'same type'", gl(r)[0] === "metformin 500 mg SR same" && r.groups[0].items[0].code === 372, gl(r));
r = S("glycomet", OWN);
check("a brand you added (Glycomet SR, metformin 500 mg SR) finds the Jan Aushadhi ones with the same salt and strength", r.brand === "Glycomet SR" && r.mine.length === 1 && r.how === "exact" && gl(r)[0] === "metformin 500 mg SR same", [r.brand, gl(r)]);
r = S("metformin", OWN);
check("search by salt also lists your own medicines with it, with your strip price (₹3.45 each)", r.mine.length === 1 && r.mine[0].name === "Glycomet SR" && Math.abs(r.mine[0].each - 3.45) < 1e-9, r.mine);
check("a salt alone ('metformin') lists every Jan Aushadhi medicine with it by what is in them: first 15 of 67", r.how === "word" && r.groups.length === 15 && r.total === 67 && r.more && gl(r)[0] === "metformin 250 mg", [r.total, gl(r).slice(0, 3)]);
const sameG = ["metformin", "amlodipine", "telmisartan", "atorvastatin", "paracetamol"].every(q => S(q).groups.every(G => G.items.every(x => M.key(x.p) === M.key({ salts: G.salts }) && x.p.slow === G.slow) && G.items.every((x, i, a) => !i || a[i - 1].each <= x.each)));
check("each group holds only medicines with exactly the same salts, strengths and release type, cheapest per tablet first", sameG, "");
r = S("calcium 500");
check("'calcium 500' never calls another calcium medicine the same (calcium dobesilate is shown as 'may be a different medicine')", r.how === "near" && r.groups.every(G => !G.same), [r.how, gl(r).slice(0, 3)]);
r = S("amlodipine");
check("combination tablets written '5/5 mg' are listed by their own name, never grouped as understood", r.others.length > 0 && r.others.every(x => /\d\s*\/\s*\d/.test(x.name)) && r.groups.every(G => G.items.every(x => !/\d\s*\/\s*\d/.test(x.name))), r.others.map(x => x.name));
check("levothyroxine, phenytoin, digoxin: 'ask your doctor' only, no other brands (also by your own brand Thyronorm)", ["thyroxine", "levothyroxine 50 mcg", "phenytoin", "digoxin 0.25"].every(q => S(q).keep.length && !S(q).groups.length && !S(q).others.length) && S("thyronorm", OWN).keep[0] === "levo" && !S("thyronorm", OWN).groups.length, ["thyroxine", "phenytoin", "digoxin"].map(q => [S(q).keep, S(q).total]));
r = S("vit d3 60000");
check("'vit d3 60000' is read as 60,000 IU (cholecalciferol), two medicines", gl(r)[0] === "cholecalciferol 60,000 IU same" && r.groups[0].items.length === 2, gl(r));
check("a brand not in the app ('dolo 650') says so and asks for the salt on the strip", S("dolo 650").kind === "none", S("dolo 650").kind);
check("syrups: 'tablets and capsules only'; fewer than 3 letters: nothing searched", S("cough syrup").kind === "form" && S("pa").kind === "short", [S("cough syrup").kind, S("pa").kind]);
check("'Acetylsalicylic Acid (Aspirin)' is read as aspirin (also fixes the Doctor visit match for aspirin 325 mg)", M.match("Aspirin 325 mg EC").kind === "match" && gl(S("aspirin 325"))[0] === "aspirin 325 mg GR same", [M.match("Aspirin 325 mg EC").kind, gl(S("aspirin 325"))]);
check("the search is Indian market only: Jan Aushadhi prices in ₹ and your own strips", S("telmisartan 40").groups[0].items.every(x => typeof x.mrp === "number" && x.code), "");

(async () => {
  const b = await chromium.launch(), errs = [];
  for (const dev of ["Pixel 7", "Galaxy S8"]) {
    const ctx = await b.newContext({ ...devices[dev] });
    await ctx.addInitScript(() => localStorage.setItem("reset84cele", localStorage.getItem("reset84cele") || "[\"start\",\"phase2\",\"phase3\",\"phase4\"]") || localStorage.setItem("reset84agree", "{\"v\":1}"));
    const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto("http://localhost:8790/"); await p.waitForTimeout(500);
    const seed = meds => p.evaluate(meds => { state.plan.doctor = { meds: meds.map(m => ({ str: "", food: "after", wd: null, from: TODAY, added: TODAY, visit: null, upd: 1, ...m })) }; persist(); render(); ResetDoctor.open(); }, meds);
    await seed([{ id: "m1", name: "Brand A", salt: "Metformin 500 mg SR", mrp: 34.5, pack: 10, pat: "101", days: 30 },
      { id: "m2", name: "Brand B", salt: "Glimepiride 2 mg + Metformin 500 mg SR", pat: "100", days: null },
      { id: "m3", name: "Brand C", salt: "Thyroxine 50 mcg", pat: "100", days: null }, { id: "m4", name: "Brand D", str: "10", pat: "001", days: null }]);
    await p.waitForFunction(() => !document.querySelector("#drBody").innerText.includes("Loading"), null, { timeout: 10000 });
    const txt = id => p.evaluate(id => { const r = [...document.querySelectorAll("#drBody .rep")].find(x => x.querySelector(`[data-dr-ed="meds:${id}"]`)); return r ? r.innerText.replace(/\s+/g, " ") : ""; }, id);
    const a = await txt("m1"), bb = await txt("m2"), c = await txt("m3"), d = await txt("m4");
    if (dev === "Pixel 7") {
      check("Doctor visit shows 'Contains: metformin 500 mg (slow release)' and the Jan Aushadhi one: 10 for ₹10.79 (₹1.08 each)", /Contains: metformin 500 mg \(slow release\)/.test(a) && /Metformin Hydrochloride Prolonged release Tablets IP 500 mg/.test(a) && /10 for ₹10\.79 \(₹1\.08 each\)/.test(a), a);
      check("course cost: 60 tablets, about ₹65 at Jan Aushadhi and about ₹207 with your brand (₹34.50 for 10)", /For your course \(60 tablets, one each time\): about ₹65 at Jan Aushadhi, about ₹207 with your brand/.test(a), a);
      check("both metformin medicines say the other also contains metformin, ask your doctor", /Brand B also contains metformin\. Ask your doctor/.test(a) && /Brand A also contains metformin/.test(bb), [a, bb]);
      check("no end date: 'For a month (30 tablets…)'", /For a month \(30 tablets, one each time\): about ₹54 at Jan Aushadhi/.test(bb), bb);
      check("thyroid tablets: 'Ask your doctor before changing the brand' with the MedlinePlus link, no price", /Ask your doctor before changing the brand/.test(c) && /Levothyroxine \(MedlinePlus\)/.test(c) && !/Jan Aushadhi/.test(c), c);
      check("a medicine without 'What's in it' looks as before", !/Contains|Jan Aushadhi/.test(d), d);
      const note = await p.evaluate(() => { const n = [...document.querySelectorAll("#drBody .drcard > p.note")].map(x => x.innerText).join(" "); return { n, links: document.querySelectorAll("#drBody .drcard a[href*='janaushadhi.gov.in']").length }; });
      check("once under the medicines: 'Ask your doctor or pharmacist before you switch', the price date, the price list and Kendra links", /Ask your doctor or pharmacist before you switch\. Jan Aushadhi MRP as of Dec 24, 2026/.test(note.n) && note.links === 2, note);
      // the form: add, edit in place
      await p.evaluate(() => document.querySelector('[data-dr="addmed"]').click());
      await p.fill("#drName", "Brand E"); await p.fill("#drSalt", "Telmisartan 40 mg"); await p.fill("#drMrp", "120"); await p.fill("#drPack", "15");
      await p.click('#drSheet button[type=submit]'); await p.waitForTimeout(300);
      const e = await p.evaluate(() => state.plan.doctor.meds.find(m => m.name === "Brand E"));
      check("the form saves what's in it, the price and the tablets in the strip", e && e.salt === "Telmisartan 40 mg" && e.mrp === 120 && e.pack === 15, e);
      check("…and shows the Jan Aushadhi telmisartan 40 mg (10 for ₹12.38)", /Telmisartan Tablets IP 40mg/.test(await txt(e.id)) && /10 for ₹12\.38/.test(await txt(e.id)), await txt(e.id));
      await p.evaluate(() => { state.plan.doctor.meds.forEach(m => { if (m.id === "m1") m.added = add(TODAY, -5); }); persist(); ResetDoctor.open(); document.querySelector('[data-dr-ed="meds:m1"]').click(); });
      await p.fill("#drSalt", "Metformin 1000 mg SR"); await p.click('#drSheet button[type=submit]'); await p.waitForTimeout(300);
      const m1 = await p.evaluate(() => state.plan.doctor.meds.filter(m => m.name === "Brand A"));
      check("correcting what's in it edits in place (no new medicine, past days unchanged)", m1.length === 1 && m1[0].id === "m1" && !m1[0].removed && m1[0].salt === "Metformin 1000 mg SR", m1);
      await p.evaluate(() => document.querySelector('[data-dr="addmed"]').click());
      await p.fill("#drName", "Brand F"); await p.fill("#drMrp", "-3"); await p.click('#drSheet button[type=submit]'); await p.waitForTimeout(200);
      check("a negative price is refused: nothing is saved and the form stays open", !(await p.evaluate(() => state.plan.doctor.meds.some(m => m.name === "Brand F"))) && !(await p.evaluate(() => document.getElementById("drSheet").hidden)), "");
      await p.evaluate(() => document.querySelector('#drSheet [data-dr="close"]').click());
      // Hindi
      await p.evaluate(() => I18N.setLang("hi")); await p.waitForTimeout(400);
      const hi = await p.evaluate(() => document.querySelector("#drBody").innerText);
      const left = ["Contains:", "also contains", "For your course", "For a month", "at Jan Aushadhi", "with your brand", "Ask your doctor or pharmacist", "changing the brand", " each)"].filter(x => hi.includes(x));
      check("in Hindi none of the new medicine text stays English (names of medicines and sources stay as printed)", !left.length, left);
      await p.evaluate(() => I18N.setLang("en"));
    }
    check(`${dev}: no sideways scroll on the Doctor visit screen`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "");
    // ---------- the Medicines page (3.24) ----------
    await p.evaluate(() => show("today")); await p.click("#addBtn"); await p.click("[data-add=meds]"); await p.waitForTimeout(300);
    const pg = () => p.evaluate(() => document.querySelector("#v-meds").innerText.replace(/\s+/g, " "));
    const mine = await pg();
    if (dev === "Pixel 7") {
      check("+ → Medicines opens the page on 'My medicines' with the same medicines as Doctor visit, salt and Jan Aushadhi price", !(await p.evaluate(() => document.getElementById("v-meds").hidden)) && /My medicines/.test(mine) && /Brand B/.test(mine) && /Brand C/.test(mine) && /Ask your doctor before changing the brand/.test(mine) && /about ₹54 at Jan Aushadhi/.test(mine), mine.slice(0, 300));
      await p.evaluate(() => document.querySelector('#mdBody [data-dr-ask="meds:m4"]').click()); await p.waitForTimeout(100);
      await p.evaluate(() => document.querySelector('#mdBody [data-dr-del="meds:m4"]').click()); await p.waitForTimeout(200);
      const m4 = await p.evaluate(() => state.plan.doctor.meds.find(m => m.id === "m4"));
      check("Remove on the Medicines page ends the medicine today (kept for past days), as on Doctor visit", m4.removed === await p.evaluate(() => TODAY) && !/Brand D/.test(await pg()), m4);
      await p.click("[data-md=search]"); await p.fill("#mdQ", "glimepiride 2 metformin 500 sr"); await p.waitForTimeout(500);
      const s1 = await pg();
      check("Search medicine 'glimepiride 2 metformin 500 sr' shows your Brand B and the Jan Aushadhi tablet with both salts (code 34)", /Your medicines/.test(s1) && /Brand B/.test(s1) && /Same type/.test(s1) && /Metformin Hydrochloride Prolonged-release 500mg and Glimepiride 2mg Tablets IP/.test(s1) && /15 for ₹27\.23/.test(s1), s1.slice(0, 400));
      await p.fill("#mdQ", "Brand A"); await p.waitForTimeout(400);
      const s2 = await pg();
      check("searching your brand 'Brand A' (now metformin 1000 mg SR) shows its price and the Jan Aushadhi ones with the same salt", /Brand A/.test(s2) && /10 for ₹34\.50 \(₹3\.45 each\)/.test(s2) && /exactly the same salts and strength as Brand A/.test(s2) && /1,000 mg/.test(s2), s2.slice(0, 400));
      await p.fill("#mdQ", "dolo 650"); await p.waitForTimeout(400);
      check("a brand not in the app says 'Not found… type the salt printed on the strip'", /Not found\. The app knows Jan Aushadhi medicines by their salt/.test(await pg()), "");
      check("the search text is never saved with your data", !(await p.evaluate(() => (localStorage.getItem("reset84") || "").includes("dolo"))), "");
      check("while typing in the search box the app doesn't reload for an update", await p.evaluate(() => { document.getElementById("mdQ").focus(); return appBusy(); }), "");
      await p.fill("#mdQ", "metformin 500"); await p.evaluate(() => I18N.setLang("hi")); await p.waitForTimeout(500);
      const hi = await pg(), leftE = ["My medicines", "Search medicine", "Your medicines", "Same type", "Different type", "Slow release", "exactly this salt", "Ask your doctor or pharmacist", " each)", "Search by salt"].filter(x => hi.includes(x));
      check("Medicines page in Hindi: no English left (medicine names and sources stay as printed)", !leftE.length, leftE);
      await p.evaluate(() => I18N.setLang("en")); await p.click("#mdBack"); await p.waitForTimeout(200);
      check("Back returns to where you were (Today)", !(await p.evaluate(() => document.getElementById("v-today").hidden)), "");
      await p.evaluate(() => ResetDoctor.open()); await p.evaluate(() => document.querySelector("[data-meds-open=search]").click()); await p.waitForTimeout(300);
      check("Doctor visit has 'Search medicine' that opens the search", !(await p.evaluate(() => document.getElementById("v-meds").hidden)) && await p.evaluate(() => !!document.getElementById("mdQ")), "");
    } else { await p.click("[data-md=search]"); await p.fill("#mdQ", "metformin"); await p.waitForTimeout(500); }
    check(`${dev}: no sideways scroll on the Medicines page (both sections)`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "");
    await ctx.close();
  }
  check("no page errors", !errs.length, errs);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
