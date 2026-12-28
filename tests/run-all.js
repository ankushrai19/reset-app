// node tests/run-all.js — runs every test suite, then builds the test register:
// tests.html (the page on the site) and tests/register.xlsx, from tests/cases.json (every case ever, with its ID).
// Starts a local server on port 8790 if none is running. Exit code 1 if any case fails.
// Options: --no-register (only run), --release (record this run in the register's history).
const { spawnSync, spawn } = require("child_process");
const fs = require("fs"), path = require("path"), http = require("http");
const root = path.join(__dirname, "..");
const SUITES = ["rules-check", "units-check", "compare-check", "search-check", "ask-screen-check", "steps-check", "plan-sync-check", "safety-check", "weight-check", "doctor-check", "meds-check", "read-check", "labtests-check", "urine-check", "update-check", "look-check", "i18n-check"];
const up = () => new Promise(r => http.get("http://localhost:8790/", res => { res.resume(); r(true); }).on("error", () => r(false)));

(async () => {
  let server = null;
  if (!(await up())) {
    server = spawn("python3", ["-m", "http.server", "8790"], { cwd: root, stdio: "ignore" });
    for (let i = 0; i < 50 && !(await up()); i++) await new Promise(r => setTimeout(r, 100));
  }
  const log = path.join(require("os").tmpdir(), "reset-test-log-" + process.pid + ".jsonl");
  fs.writeFileSync(log, "");
  const crashed = [];
  for (const s of SUITES) {
    const t0 = Date.now();
    const r = spawnSync("node", [path.join(__dirname, s + ".js")], { cwd: root, env: { ...process.env, TEST_LOG: log }, encoding: "utf8", maxBuffer: 64 << 20 });
    const lines = fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse).filter(x => x.suite === s);
    const failed = lines.filter(x => !x.ok).length;
    // a suite that stopped part-way (an error, not a failed check) counts as a failed case
    if (r.status !== 0 && !failed) {
      crashed.push(s);
      fs.appendFileSync(log, JSON.stringify({ suite: s, name: "suite runs to the end", ok: false, info: (r.stderr || r.stdout || "").split("\n").filter(l => !/agent-proxy|apis\.google|If a host|Use the Read/.test(l)).slice(0, 4).join(" ").slice(0, 300) }) + "\n");
    }
    console.log(`${s.padEnd(16)} ${String(lines.length - failed).padStart(3)} pass  ${String(failed).padStart(2)} fail  ${((Date.now() - t0) / 1000).toFixed(0)}s${crashed.includes(s) ? "  (stopped with an error)" : ""}`);
  }
  if (server) server.kill();
  const results = fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
  fs.unlinkSync(log);
  const fails = results.filter(x => !x.ok);
  fs.writeFileSync(path.join(__dirname, "results.json"), JSON.stringify(results, null, 1));
  console.log(`\n${results.length - fails.length} passed, ${fails.length} failed`);
  fails.forEach(f => console.log(`FAIL [${f.suite}] ${f.name}  ${f.info}`));
  if (!process.argv.includes("--no-register")) {
    const r = spawnSync("python3", [path.join(root, "tools", "test-register.py"), ...(process.argv.includes("--release") ? ["--release"] : [])], { cwd: root, stdio: "inherit" });
    if (r.status !== 0) process.exitCode = 1;
  }
  if (fails.length) process.exitCode = 1;
})();
