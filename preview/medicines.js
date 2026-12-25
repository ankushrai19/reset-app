// ResetMeds (preview): what is in a prescribed medicine, and the Jan Aushadhi generic with the same salts.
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
    "vitamin d3": "cholecalciferol", "vit d3": "cholecalciferol", "salicylic acid acetyl": "aspirin", "acetylsalicylic acid": "aspirin" };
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
  const rupees = v => "₹" + (v >= 100 ? Math.round(v).toLocaleString("en-IN") : (Math.round(v * 100) / 100).toFixed(2));
  root.ResetMeds = { parse, key, same, match, course, count, load, setList, amtText, rupees, keep, SRC, KEEP, asOf: () => ASOF, loaded: () => !!LIST };
  if (typeof module !== "undefined") module.exports = root.ResetMeds;
})(typeof window !== "undefined" ? window : globalThis);
