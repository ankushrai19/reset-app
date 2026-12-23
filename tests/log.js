// Records each test case for the test register when TEST_LOG is set (tests/run-all.js sets it).
const fs = require("fs"), path = require("path");
module.exports = (ok, name, info) => {
  if (!process.env.TEST_LOG) return;
  const suite = path.basename(process.argv[1], ".js");
  fs.appendFileSync(process.env.TEST_LOG, JSON.stringify({ suite, name: String(name).trim(), ok: !!ok, info: ok ? "" : String(info ?? "").slice(0, 300) }) + "\n");
};
