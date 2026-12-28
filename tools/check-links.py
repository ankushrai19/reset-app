#!/usr/bin/env python3
"""Opens every source link the app shows (habits, tests, retest schedule) and reports the ones that fail.

Run: python3 tools/check-links.py
Not part of tests/run-all.js: websites move or block automated visits now and then, which says nothing
about the app. Run it before a release and after changing sources; fix or replace a link that fails.
A site that refuses automated visits (HTTP 403) is listed separately: open those in a browser to check.
"""
import json, subprocess, sys, urllib.request, urllib.error, concurrent.futures, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = """global.window={};require('./rules.js');const R=window.ResetRules,u=new Map();
const add=x=>x&&x.url&&!u.has(x.url)&&u.set(x.url,x.title||x.name||'');
Object.values(R.REF).forEach(add);Object.keys(R.CATALOG).forEach(k=>R.testRefs(k).forEach(add));Object.values(R.SRC||{}).forEach(add);require('./urine.js');Object.values(window.ResetUrine.SRC).forEach(add);
console.log(JSON.stringify([...u]))"""
links = json.loads(subprocess.run(["node", "-e", JS], cwd=ROOT, capture_output=True, text=True, check=True).stdout)

def check(item):
    url, title = item
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(url, method=method, headers={"User-Agent": "Mozilla/5.0 (link check)"})
            with urllib.request.urlopen(req, timeout=25) as r:
                return url, title, r.status, r.geturl()
        except urllib.error.HTTPError as e:
            if method == "GET" or e.code not in (403, 405, 501):
                return url, title, e.code, ""
        except Exception as e:
            if method == "GET":
                return url, title, type(e).__name__, ""
    return url, title, "?", ""

with concurrent.futures.ThreadPoolExecutor(8) as ex:
    res = list(ex.map(check, links))
ok = [r for r in res if isinstance(r[2], int) and 200 <= r[2] < 300]
blocked = [r for r in res if r[2] in (401, 403, 429)]
bad = [r for r in res if r not in ok and r not in blocked]
print(f"{len(res)} links: {len(ok)} open, {len(blocked)} refuse automated visits, {len(bad)} failed")
for url, title, st, _ in blocked:
    print(f"  REFUSED {st}  {title}  {url}")
for url, title, st, _ in bad:
    print(f"  FAILED  {st}  {title}  {url}")
sys.exit(1 if bad else 0)
