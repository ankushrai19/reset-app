// The parts of "Get a better read" that need no Firebase or network, so tests/read-check.js can check them in node.
// What comes in: { images: ["data:image/jpeg;base64,..."] (1 to 4) } or { text: "the PDF's text" }.
// What goes out: { date, lab, tests: [{ name, value, unit, low, high }] }: numbers only, nothing about the person.
"use strict";

const MAX_IMAGES = 4, MAX_IMAGE_BYTES = 1.6e6, MAX_TEXT = 60000, DAILY = 10;

function checkBody(b) {
  if (!b || typeof b !== "object") return "bad-request";
  if (Array.isArray(b.images)) {
    if (!b.images.length || b.images.length > MAX_IMAGES) return "bad-request";
    for (const x of b.images) {
      const m = typeof x === "string" && /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(x);
      if (!m || m[2].length * 0.75 > MAX_IMAGE_BYTES) return "bad-request";
    }
    return "";
  }
  if (typeof b.text === "string" && b.text.trim() && b.text.length <= MAX_TEXT) return "";
  return "bad-request";
}

// how many pictures (or 1 for a PDF's text) a request uses from the daily limit
const cost = b => (Array.isArray(b.images) ? b.images.length : 1);

const SYSTEM = `You read Indian blood test reports. Copy the test results exactly as printed: the test name, the result, its unit, and the lab's reference range. Copy only what is printed; never guess, calculate or correct a value. If a value can't be read clearly, leave it out. Leave out the patient's name, age, ID, doctor and address. "date" is the sample collection date (else the report date) as YYYY-MM-DD, or "" if none. "lab" is the laboratory's name, or "". For a range like "13.0 - 17.0" give low 13 and high 17; "< 200" gives low null and high 200; "> 40" gives low 40 and high null; no range gives both null. Ignore ratios, calculated averages (eAG) and comments. For a urine test, start each name with "Urine" (for example "Urine pH", "Urine pus cells") and give word results such as Negative, Nil, Trace, 1+ or Pale yellow, and counts such as 2-4, as text.`;

const num = { anyOf: [{ type: "number" }, { type: "null" }] };
const SCHEMA = {
  type: "object", additionalProperties: false, required: ["date", "lab", "tests"],
  properties: {
    date: { type: "string" }, lab: { type: "string" },
    tests: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "value", "unit", "low", "high"],
      properties: { name: { type: "string" }, value: { anyOf: [{ type: "number" }, { type: "string" }] }, unit: { type: "string" }, low: num, high: num } } },
  },
};

function content(b) {
  if (Array.isArray(b.images)) {
    const parts = b.images.map(x => {
      const [, type, data] = /^data:(image\/\w+);base64,(.+)$/.exec(x);
      return { type: "image", source: { type: "base64", media_type: type, data } };
    });
    parts.push({ type: "text", text: b.images.length > 1 ? `These ${b.images.length} pictures are pages of one report. Read the results.` : "Read the results on this report." });
    return parts;
  }
  return [{ type: "text", text: "Read the results in this report's text:\n\n" + b.text }];
}

const URINE = /\burin|pus cell|epithelial|urobilinogen|nitrite|esterase|specific gravity/i;

// the reply is checked again here (and again on the phone): only plain values of the right types go back
function clean(j) {
  const s = (x, n) => (typeof x === "string" ? x.replace(/[<>]/g, "").slice(0, n) : "");
  const n = x => (typeof x === "number" && isFinite(x) ? x : null);
  // a urine result can be a word or a count ("Negative", "2-4"): kept as short text, only for urine names
  const word = t => typeof t.value === "string" && URINE.test(t.name) && t.value.trim() && t.value.length <= 40;
  const tests = (j && Array.isArray(j.tests) ? j.tests : []).slice(0, 80)
    .filter(t => t && typeof t.name === "string" && t.name.trim() && (n(t.value) != null || word(t)))
    .map(t => ({ name: s(t.name, 80), value: n(t.value) ?? s(t.value, 40).trim(), unit: s(t.unit, 20), low: n(t.low), high: n(t.high) }));
  const date = j && /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? j.date : "";
  return { date, lab: s(j && j.lab, 60), tests };
}

module.exports = { checkBody, cost, content, clean, SYSTEM, SCHEMA, DAILY, MAX_IMAGES };
