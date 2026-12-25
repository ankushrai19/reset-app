// "Get a better read" (3.26): the phone sends report pictures (or a PDF's text) with the user's Google sign-in token;
// this asks Claude for the numbers and sends back only { date, lab, tests }. Nothing is stored except a count per day
// (aiuse/{uid}), for the daily limit. The Anthropic key is a Firebase secret (ANTHROPIC_API_KEY), never in the repo.
"use strict";
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const Anthropic = require("@anthropic-ai/sdk");
const R = require("./read.js");

admin.initializeApp();
const KEY = defineSecret("ANTHROPIC_API_KEY");

exports.readReport = onRequest(
  { region: "asia-south1", secrets: [KEY], cors: ["https://ankushrai19.github.io"], timeoutSeconds: 150, memory: "512MiB", maxInstances: 5 },
  async (req, res) => {
    if (req.method !== "POST") return res.status(405).json({ error: "method" });
    // 1. who is asking: a signed-in user of this app
    const m = /^Bearer (.+)$/.exec(req.get("Authorization") || "");
    let uid;
    try { uid = (await admin.auth().verifyIdToken(m ? m[1] : "")).uid; } catch (e) { return res.status(401).json({ error: "sign-in" }); }
    const key = KEY.value();
    if (!key) return res.status(503).json({ error: "not-configured" });
    const body = req.body || {};
    if (R.checkBody(body)) return res.status(400).json({ error: "bad-request" });

    // 2. the daily limit (India time), counted before the call so two requests at once can't pass it
    const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), ref = admin.firestore().doc("aiuse/" + uid), use = R.cost(body);
    const ok = await admin.firestore().runTransaction(async tx => {
      const d = (await tx.get(ref)).data() || {}, n = d.day === day ? d.n || 0 : 0;
      if (n + use > R.DAILY) return false;
      tx.set(ref, { day, n: n + use }); return true;
    });
    if (!ok) return res.status(429).json({ error: "limit", limit: R.DAILY });

    // 3. ask Claude for the numbers
    try {
      const client = new Anthropic({ apiKey: key });
      const msg = await client.beta.messages.create({
        model: "claude-opus-5-6",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: R.SCHEMA } },
        system: R.SYSTEM,
        messages: [{ role: "user", content: R.content(body) }],
      });
      if (msg.stop_reason !== "end_turn") return res.status(502).json({ error: "no-read" });
      const text = msg.content.filter(b => b.type === "text").map(b => b.text).join("");
      return res.json(R.clean(JSON.parse(text)));
    } catch (e) {
      console.error("readReport failed", e && e.status, e && e.message);   // never logs the report
      return res.status(502).json({ error: "no-read" });
    }
  });
