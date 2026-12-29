// ResetMeds (3.23): what is in a prescribed medicine, and the Jan Aushadhi generic with the same salts.
// Pure rules (parse, same, match, course), also usable in node; the Jan Aushadhi list loads on demand.
// The app never suggests, switches or doses a medicine: it shows the salt the user typed from the strip,
// warns when two medicines share a salt, and shows the government's generic price for exactly the same thing.
(function (root) {
  "use strict";
  // Sources: Jan Aushadhi product list (PMBI, the government's price list); MedlinePlus and the MSD Manual on brand switching.
  const SRC = {
    ja: { t: "Jan Aushadhi product list with MRP (PMBI)", u: "https://janaushadhi.gov.in/product-portfolio/product-mrp-list" },
    kendra: { t: "Find a Jan Aushadhi Kendra (PMBI)", u: "https://janaushadhi.gov.in/locate-kendra" },
    msd: { t: "Bioequivalence and Interchangeability of Generic Medications (MSD Manual)", u: "https://www.msdmanuals.com/home/drugs/brand-name-and-generic-medications/bioequivalence-and-interchangeability-of-generic-medications" },
    levo: { t: "Levothyroxine (MedlinePlus)", u: "https://medlineplus.gov/druginfo/meds/a682461.html" },
    phen: { t: "Phenytoin (MedlinePlus)", u: "https://medlineplus.gov/druginfo/meds/a682022.html" },
    dig: { t: "Digoxin (MedlinePlus)", u: "https://medlineplus.gov/druginfo/meds/a682301.html" }
  };
  // Medicines whose brand should not be changed without the doctor (each named by its source).
  const KEEP = { levothyroxine: "levo", phenytoin: "phen", digoxin: "dig" };
  // Same medicine, different names.
  const ALIAS = { "thyroxine": "levothyroxine", "levo thyroxine": "levothyroxine", "l thyroxine": "levothyroxine", "acetaminophen": "paracetamol",
    "vitamin d3": "cholecalciferol", "vit d3": "cholecalciferol", "salicylic acid acetyl": "aspirin", "acetylsalicylic acid": "aspirin", "acetylsalicylic acid aspirin": "aspirin" };
  // Words that name the salt form or the product, not the medicine (removed from a salt's name).
  const SALTFORM = /\b(hydrochloride|hcl|hydrobromide|sodium|potassium|besylate|besilate|mesylate|dihydrate|monohydrate|trihydrate|anhydrous)\b/g;
  const FORMWORDS = /\b(tablets?|tabs?|capsules?|caps?|film[- ]?coated|uncoated|chewable|dispersible|soft gelatin|hard gelatin|ip|bp|usp|i\.p\.?|b\.p\.?|and|with|plus|each|contains?|per)\b/g;
  const SLOW = /\b(sr|er|xr|xl|cr|pr|mr|la|sustained|prolonged|extended|controlled|modified)\b|[-\s]release\b|\bretard\b/;
  const GR = /\b(ec|dr|gastro[- ]?resistan(?:t|ce)|enteric[- ]?coated|enteric|delayed)\b/;
  const SOLID = /\b(tablets?|tabs?|capsules?|caps?)\b/i;
  const NOTSOLID = /\b(injection|vial|syrup|suspension|drops?|gel|cream|ointment|lotion|solution|inhaler|spray|sachet|granules|powder|respules|nebuli[sz]er|eye|ear|nasal|oral liquid|shampoo|soap|patch)\b|\bml\b|per\s*(ml|gm?)\b|%|w\/w|w\/v/i;
  const AMT = /(\d+(?:[.,]\d+)*)\s*(mg|mcg|µg|ug|g|gm|iu|i\.u\.)(?![a-z])/gi;

  const norm = s => String(s || "").toLowerCase().replace(/[()\[\]+&;:]/g, " ").replace(/\s+/g, " ").trim();
  function saltName(seg) {
    let s = " " + norm(seg).replace(/-/g, " ").replace(new RegExp(SLOW.source, "g"), " ").replace(new RegExp(GR.source, "g"), " ").replace(/\brelease\b/g, " ") + " ";
    s = s.replace(FORMWORDS, " ").replace(/,/g, " ").replace(/\s+/g, " ").trim();
    // salt-form words go only after the medicine's own name ("calcium carbonate" keeps "calcium")
    const w = s.split(" "); if (w.length > 1) s = w[0] + (" " + w.slice(1).join(" ")).replace(SALTFORM, "").replace(/\s+/g, " ").trimEnd();
    s = s.trim();
    return ALIAS[s] || s;
  }
  function toMg(v, u) {
    u = u.toLowerCase().replace(/\./g, "");
    if (u === "iu") return [v, "IU"];
    if (u === "g" || u === "gm") return [v * 1000, "mg"];
    if (u === "mcg" || u === "µg" || u === "ug") return [v / 1000, "mg"];
    return [v, "mg"];
  }
  // "Metformin 500 mg SR", "Telmisartan 40mg and Hydrochlorothiazide 12.5mg Tablets IP" →
  // { salts: [{ n, amt, unit }] sorted by name, slow, gr, solid, liquid }
  function parse(text) {
    const t = String(text || ""), low = norm(t), salts = [];
    const am = [...t.matchAll(AMT)];
    let prev = 0;
    am.forEach((m, i) => {
      const [amt, unit] = toMg(Number(m[1].replace(/,/g, "")), m[2]);
      let seg = t.slice(prev, m.index);
      // "Metformin Hydrochloride Tablets IP 500mg": the name comes before the form words
      let n = saltName(seg);
      if (!n && i === 0) n = saltName(t.slice(m.index + m[0].length).split(/\band\b|,/i)[0]);
      if (!n && salts.length) n = salts[salts.length - 1].n; // "500 mg / 1000 mg" belongs to the same salt: ignored below
      prev = m.index + m[0].length;
      if (n && !salts.some(s => s.n === n)) salts.push({ n, amt: Math.round(amt * 1e4) / 1e4, unit });
    });
    salts.sort((a, b) => a.n < b.n ? -1 : 1);
    return { salts, slow: SLOW.test(low), gr: GR.test(low), solid: SOLID.test(t), liquid: NOTSOLID.test(t) };
  }
  const key = p => p.salts.map(s => `${s.n}:${s.amt}${s.unit}`).join("+");
  const amtText = s => `${s.n} ${s.amt >= 1 || s.unit === "IU" ? s.amt.toLocaleString("en-IN") + (s.unit === "IU" ? " IU" : " mg") : Math.round(s.amt * 1000 * 100) / 100 + " mcg"}`;
  const keep = p => { for (const s of p.salts) if (KEEP[s.n]) return KEEP[s.n]; return null; };

  // Two medicines with a salt in common (each by its id)
  function same(meds) {
    const out = {};
    meds.forEach(a => {
      const pa = parse(a.salt);
      meds.forEach(b => {
        if (a === b) return;
        const pb = parse(b.salt), both = pa.salts.filter(s => pb.salts.some(x => x.n === s.n)).map(s => s.n);
        if (both.length) (out[a.id] = out[a.id] || []).push({ id: b.id, salts: both });
      });
    });
    return out;
  }

  // Tablets in a pack: "10's", "100's in Bottle", "4'S", "1's"
  const count = u => { const m = String(u).match(/^\s*(\d+)\s*['’]?\s*s\b/i) || String(u).match(/^\s*(\d+)\s*(tablets?|capsules?)\b/i); return m ? Number(m[1]) : null; };
  let LIST = null, ASOF = null, loading = null;
  function setList(data) { ASOF = data.asOf; LIST = data.items.map(([code, name, unit, mrp]) => ({ code, name, unit, mrp, n: count(unit), p: parse(name) })); return LIST; }
  function load(base) {
    if (LIST) return Promise.resolve(LIST);
    if (!loading) loading = fetch((base || "") + "data/janaushadhi.json").then(r => r.json()).then(setList).catch(e => { loading = null; throw e; });
    return loading;
  }
  // Jan Aushadhi products with exactly the same salts and strengths, the same slow-release type,
  // tablets or capsules only. A medicine whose brand should not be changed gets none.
  function match(text, list) {
    list = list || LIST; const p = parse(text);
    if (!p.salts.length) return { kind: "none", p };
    const k = keep(p); if (k) return { kind: "keep", src: k, p };
    if (p.liquid) return { kind: "form", p };
    if (!list) return { kind: "wait", p };
    const want = key(p);
    const hits = list.filter(x => x.n && x.p.solid && !x.p.liquid && key(x.p) === want && x.p.slow === p.slow && (!p.gr || x.p.gr))
      .map(x => ({ ...x, each: x.mrp / x.n })).sort((a, b) => a.each - b.each);
    return hits.length ? { kind: "match", p, hits: hits.slice(0, 3) } : { kind: "nomatch", p };
  }
  // Tablets for a course: doses a day from how often, for the days prescribed (else 30 days), one tablet each time
  const PERDAY = { "100": 1, "001": 1, "010": 1, "101": 2, "110": 2, "011": 2, "111": 3, hs: 1 };
  function course(m) {
    if (m.pat === "sos") return null;
    const days = m.days || 30, n = m.pat === "week" ? Math.ceil(days / 7) : (PERDAY[m.pat] || 1) * days;
    return { n, days, month: !m.days };
  }
  // Search medicine (3.24): what the user typed (a salt, with or without its strength, or a brand they added) →
  // the user's own medicines that match, and the Jan Aushadhi medicines grouped by what is in them
  // (same salts and strengths, same release type), cheapest per tablet first. Tablets and capsules only (prices per tablet).
  // A medicine whose brand should not be changed (levothyroxine, phenytoin, digoxin) gets a note, never other brands.
  // Indian market only: the Jan Aushadhi list and the user's own strips; other brands are not in the app.
  const groupKey = p => key(p) + (p.slow ? "|slow" : "") + (p.gr ? "|gr" : "");
  function groupsOf(items) {
    const g = new Map();
    items.forEach(x => { const k = groupKey(x.p); if (!g.has(k)) g.set(k, { key: k, salts: x.p.salts, slow: x.p.slow, gr: x.p.gr, items: [] }); g.get(k).items.push({ ...x, each: x.mrp / x.n }); });
    return [...g.values()].map(G => ({ ...G, items: G.items.sort((a, b) => a.each - b.each) }))
      .sort((a, b) => a.salts.length - b.salts.length || (a.salts.map(s => s.n).join() < b.salts.map(s => s.n).join() ? -1 : a.salts.map(s => s.n).join() > b.salts.map(s => s.n).join() ? 1 : 0)
        || a.salts.reduce((t, s) => t + s.amt, 0) - b.salts.reduce((t, s) => t + s.amt, 0) || a.slow - b.slow || a.gr - b.gr);
  }
  const words = q => saltName(q).split(" ").filter(w => w.length >= 2 && !/^\d/.test(w));
  // every word typed starts a salt's name, or a later word of it ("metformin", "atorva", "d3" in "vitamin d3"); never the middle of another medicine's name
  const hasWords = (p, ws) => ws.length && ws.every((w, i) => p.salts.some(s => s.n.startsWith(w) || (i > 0 && s.n.split(" ").some(x => x.startsWith(w)))));
  const MAXG = 15;
  const BARE = /(?<![a-z\d.,])(\d[\d,]*(?:\.\d+)?)(?!\d|[.,]\d|\s*(?:mg|mcg|µg|ug|gm|g|iu|i\.u|ml|%|'s|’s)\b)/gi;
  const unsure = x => /\d\s*\/\s*\d/.test(x.name); // "Amlodipine and Enalapril 5/5 mg": strengths the reader can't pair with salts
  function search(q, own, list) {
    list = list || LIST; own = own || [];
    const text = String(q || "").trim(), low = norm(text);
    if (low.replace(/[^a-z0-9]/g, "").length < 3) return { kind: "short" };
    // "metformin 500" (no unit) is read as 500 mg, as people type it; "vit d3 60000" as IU when mg finds nothing
    const bare = BARE.test(text); BARE.lastIndex = 0;
    const pMg = parse(text.replace(BARE, "$1 mg")), pIu = parse(text.replace(BARE, "$1 iu")), ws = words(text);
    const mine = own.filter(m => norm(m.name).includes(low) || (m.salt && (norm(m.salt).includes(low) || (pMg.salts.length ? key(parse(m.salt)) === key(pMg) || key(parse(m.salt)) === key(pIu) : hasWords(parse(m.salt), ws)))))
      .map(m => ({ id: m.id, name: m.name, str: m.str || "", salt: m.salt || "", p: m.salt ? parse(m.salt) : null, each: m.mrp && m.pack ? m.mrp / m.pack : null, mrp: m.mrp || null, pack: m.pack || null }));
    // a brand the user added stands for its salt
    const byBrand = mine.find(m => m.p && m.p.salts.length && norm(m.name).includes(low));
    if (!list) return { kind: "wait", mine };
    const ok = x => x.n && x.p.solid && !x.p.liquid;
    const exact = w => w.salts.length ? list.filter(x => ok(x) && !unsure(x) && key(x.p) === key(w)) : [];
    let want = byBrand ? byBrand.p : pMg, hits = exact(want), how = "exact";
    if (!hits.length && !byBrand && bare && pIu.salts.length) { const h = exact(pIu); if (h.length) { want = pIu; hits = h; } }
    let others = [];
    if (!hits.length) {
      // no strength, or nothing with exactly this salt and strength: medicines with a salt named like the words typed
      const w2 = byBrand ? [] : ws, all = w2.length ? list.filter(x => ok(x) && hasWords(x.p, w2)) : [];
      hits = all.filter(x => !unsure(x)); others = all.filter(unsure).map(x => ({ ...x, each: x.mrp / x.n }));
      how = want.salts.length ? "near" : "word";
      // a word that is only the start of a salt's name ("atorva", "pan"): say so
      if (how === "word" && hits.concat(others).some(x => !w2.every(w => x.p.salts.some(s => s.n === w || s.n.split(" ").includes(w))))) how = "start";
    }
    let groups = groupsOf(hits);
    if (how === "exact" && (want.slow || want.gr)) groups = [...groups.filter(G => G.slow === want.slow && (!want.gr || G.gr)), ...groups.filter(G => !(G.slow === want.slow && (!want.gr || G.gr)))];
    if (how === "exact") groups.forEach(G => { G.same = G.slow === want.slow && (!want.gr || G.gr); });
    const keepSrc = [...new Set(groups.concat(others.map(x => ({ salts: x.p.salts }))).flatMap(G => G.salts.map(s => KEEP[s.n]).filter(Boolean))
      .concat(want.salts.map(s => KEEP[s.n]).filter(Boolean)).concat(ws.map(w => Object.keys(KEEP).find(k => w.length >= 4 && k.startsWith(w))).filter(Boolean).map(k => KEEP[k])))];
    groups = groups.filter(G => !G.salts.some(s => KEEP[s.n])); others = others.filter(x => !x.p.salts.some(s => KEEP[s.n]) && !Object.keys(KEEP).some(k => norm(x.name).includes(k)));
    const liquid = want.liquid || /\b(syrup|drops?|injection|cream|gel|ointment|suspension)\b/.test(low), total = groups.length;
    return { kind: groups.length || others.length || mine.length || keepSrc.length ? "found" : (liquid ? "form" : "none"), how, mine, groups: groups.slice(0, MAXG), total, more: total > MAXG,
      others: others.slice(0, 10), brand: byBrand ? byBrand.name : null, keep: keepSrc, want: want.salts.length ? want : null, liquid };
  }
  const rupees = v => "₹" + (v >= 100 ? Math.round(v).toLocaleString("en-IN") : (Math.round(v * 100) / 100).toFixed(2));
  root.ResetMeds = { parse, key, same, match, search, course, count, load, setList, amtText, rupees, keep, SRC, KEEP, asOf: () => ASOF, loaded: () => !!LIST };
  if (typeof module !== "undefined") module.exports = root.ResetMeds;
})(typeof window !== "undefined" ? window : globalThis);
