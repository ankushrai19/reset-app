#!/usr/bin/env python3
"""Builds the test register from the last run (tests/results.json, written by tests/run-all.js).

tests/cases.json keeps every test case ever, with a fixed ID, the version it was added in and,
once a case is no longer run, the version it was removed in. Only a --release run changes it
(so cases written during development get the version they are released in).
Outputs: tests.html (the page on the site) and tests/register.xlsx (Test cases, Summary, History).
"""
import json, re, subprocess, sys, html, datetime, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
RELEASE = "--release" in sys.argv

AREAS = {  # suite: (ID prefix, area, what it covers)
    "rules-check": ("RUL", "Report reading and plan rules", "Report test names, healthy ranges, chai taper"),
    "search-check": ("ASK", "Ask (search)", "Everyday questions, misspellings, Hindi and Hinglish, missing tests"),
    "steps-check": ("STP", "Step counting", "Steps counted from simulated phone movement"),
    "plan-sync-check": ("PLN", "Plan and Today", "Plan and Today show the same habits; past days keep their plan"),
    "safety-check": ("SAF", "Safety, habits and body map", "Safety notes, focus habits, repeat week, weight, calendar, sources, notice, body map"),
    "doctor-check": ("DOC", "Doctor visit", "Medicines, advice, tests, visits, editing, sync"),
    "i18n-check": ("HIN", "Hindi", "No English left on any screen; switching back is clean"),
}

def version():
    m = re.search(r'APP_VERSION\s*=\s*"([^" ]+)', open(P("index.html"), encoding="utf8").read())
    return m.group(1) if m else "?"

def commit():
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    except Exception:
        return ""

def vkey(v):
    return [int(x) for x in re.findall(r"\d+", v or "0")]

results = json.load(open(P("tests", "results.json"), encoding="utf8"))
reg_path = P("tests", "cases.json")
reg = json.load(open(reg_path, encoding="utf8")) if os.path.exists(reg_path) else {"cases": [], "history": []}
ver, today, sha = version(), datetime.date.today().isoformat(), commit()

by_key = {(c["suite"], c["name"]): c for c in reg["cases"]}
ran_suites = {r["suite"] for r in results if r["name"] != "suite runs to the end"}
seen = set()
for r in results:
    k = (r["suite"], r["name"])
    seen.add(k)
    c = by_key.get(k)
    if not c:
        pre = AREAS.get(r["suite"], ("OTH", "Other", ""))[0]
        n = 1 + max([int(x["id"].split("-")[1]) for x in reg["cases"] if x["id"].startswith(pre + "-")] or [0])
        c = {"id": f"{pre}-{n:03d}", "suite": r["suite"], "name": r["name"], "added": ver if RELEASE else "next"}
        reg["cases"].append(c)
        by_key[k] = c
    if c.get("added") == "next" and RELEASE:
        c["added"] = ver
    c.pop("removed", None)
    c.update(status="Pass" if r["ok"] else "Fail", info=r.get("info", ""), last=today, ver=ver)
for c in reg["cases"]:
    if (c["suite"], c["name"]) not in seen and c["suite"] in ran_suites and not c.get("removed"):
        if c.get("added") == "next":  # written and dropped before any release
            c["drop"] = True
        else:
            c["removed"] = ver if RELEASE else "next"
            c["status"] = "Removed"
reg["cases"] = [c for c in reg["cases"] if not c.get("drop")]
reg["cases"].sort(key=lambda c: c["id"])

live = [c for c in reg["cases"] if not c.get("removed")]
npass = sum(c["status"] == "Pass" for c in live)
nfail = sum(c["status"] == "Fail" for c in live)
if RELEASE:
    prev = [h for h in reg["history"] if h["version"] != ver]
    reg["history"] = prev + [{
        "version": ver, "date": today, "commit": sha, "pass": npass, "fail": nfail,
        "added": [c["id"] for c in reg["cases"] if c.get("added") == ver],
        "removed": [c["id"] for c in reg["cases"] if c.get("removed") == ver]}]
    reg["history"].sort(key=lambda h: vkey(h["version"]))
    json.dump(reg, open(reg_path, "w", encoding="utf8"), indent=1, ensure_ascii=False)

def area(c):
    return AREAS.get(c["suite"], ("", "Other", ""))[1]

def added_txt(c):
    return "not released yet" if c.get("added") == "next" else c.get("added", "")

state = f"version {ver}" + ("" if RELEASE else " plus unreleased changes")

# ---------- Excel ----------
try:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.utils import get_column_letter
    wb = Workbook()
    head, wrap = Font(bold=True, color="FFFFFF"), Alignment(wrap_text=True, vertical="top")
    hfill = PatternFill("solid", fgColor="2B2F36")
    fills = {"Pass": PatternFill("solid", fgColor="D8F0DF"), "Fail": PatternFill("solid", fgColor="F8D7D3"), "Removed": PatternFill("solid", fgColor="E6E6E6")}

    def sheet(ws, cols, rows, widths):
        ws.append(cols)
        for c in ws[1]:
            c.font, c.fill = head, hfill
        for r in rows:
            ws.append(r)
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w
        for row in ws.iter_rows(min_row=2):
            for c in row:
                c.alignment = wrap
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions

    ws = wb.active
    ws.title = "Test cases"
    order = sorted(reg["cases"], key=lambda c: (bool(c.get("removed")), c["id"]))
    sheet(ws, ["ID", "Area", "Test case", "Added in", "Removed in", "Status", "Last run", "Details if it failed"],
          [[c["id"], area(c), c["name"], added_txt(c), c.get("removed", "").replace("next", "not released yet"), c.get("status", ""),
            f'{c.get("last", "")} ({c.get("ver", "")})', c.get("info", "") if c.get("status") == "Fail" else ""] for c in order],
          [10, 24, 70, 12, 12, 10, 20, 50])
    for row in ws.iter_rows(min_row=2):
        f = fills.get(row[5].value)
        if f:
            row[5].fill = f

    ws = wb.create_sheet("Summary")
    rows = []
    for s, (pre, name, what) in AREAS.items():
        cs = [c for c in live if c["suite"] == s]
        rows.append([name, what, len(cs), sum(c["status"] == "Pass" for c in cs), sum(c["status"] == "Fail" for c in cs), f"tests/{s}.js"])
    rows.append(["Total", "", len(live), npass, nfail, ""])
    sheet(ws, ["Area", "What it covers", "Test cases", "Pass", "Fail", "Test file"], rows, [28, 60, 11, 8, 8, 24])
    ws.append([])
    ws.append([f"Last run: {today}, {state}" + (f", commit {sha}" if sha else "")])

    ws = wb.create_sheet("History")
    sheet(ws, ["Version", "Date", "Commit", "Pass", "Fail", "Cases added", "Cases removed"],
          [[h["version"], h["date"], h["commit"], h["pass"], h["fail"], ", ".join(h["added"]) or "-", ", ".join(h["removed"]) or "-"] for h in reversed(reg["history"])],
          [10, 12, 10, 8, 8, 60, 40])
    wb.save(P("tests", "register.xlsx"))
except ImportError:
    print("openpyxl is not installed: skipped tests/register.xlsx (pip install openpyxl)")

# ---------- the page ----------
e = lambda s: html.escape(str(s or ""))
def row(c):
    st = c.get("status", "")
    rem = c.get("removed")
    meta = f'Added in {e(added_txt(c))}' + (f' · removed in {e(rem.replace("next", "next release"))}' if rem else "")
    info = f'<div class="info">{e(c.get("info"))}</div>' if st == "Fail" and c.get("info") else ""
    return (f'<li class="case {st.lower()}" data-st="{st.lower()}" data-area="{e(c["suite"])}">'
            f'<span class="st">{e(st)}</span><div><b>{e(c["name"])}</b><div class="meta">{e(c["id"])} · {meta}</div>{info}</div></li>')

groups = []
for s, (pre, name, what) in AREAS.items():
    cs = [c for c in reg["cases"] if c["suite"] == s]
    lv = [c for c in cs if not c.get("removed")]
    f = sum(c["status"] == "Fail" for c in lv)
    cs.sort(key=lambda c: ({"Fail": 0, "Pass": 1, "Removed": 2}.get(c.get("status"), 3), c["id"]))
    groups.append(f'<details class="grp"{" open" if f else ""} data-area="{s}"><summary><span><b>{e(name)}</b><small>{e(what)}</small></span>'
                  f'<span class="cnt{" bad" if f else ""}">{len(lv) - f}/{len(lv)}</span></summary><ul>{"".join(row(c) for c in cs)}</ul></details>')
hist = "".join(f'<tr><td>{e(h["version"])}</td><td>{e(h["date"])}</td><td>{h["pass"]}</td><td>{h["fail"]}</td><td>{len(h["added"])}</td><td>{len(h["removed"])}</td></tr>' for h in reversed(reg["history"]))
ok = nfail == 0
page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>12-Week Reset · Test register</title>
<style>
:root{{--bg:#f4f5f7;--card:#fff;--ink:#16181d;--mut:#5d6470;--line:#e3e5ea;--ok:#2f8a5b;--okbg:#e2f3e8;--bad:#c0392b;--badbg:#fbe4e1;--gr:#8a9099}}
@media (prefers-color-scheme:dark){{:root{{--bg:#0f1115;--card:#181b21;--ink:#eef0f3;--mut:#9aa1ad;--line:#2a2e36;--ok:#36a56b;--okbg:#16281f;--bad:#e06a5c;--badbg:#2e1a18;--gr:#6b717b}}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}}
main{{max-width:860px;margin:0 auto;padding:20px 16px 60px}}h1{{font-size:1.5rem;margin:0 0 4px}}h2{{font-size:1.1rem;margin:28px 0 10px}}
.sub{{color:var(--mut);margin:0 0 16px}}.top{{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}}
.big{{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 16px;flex:1;min-width:130px}}
.big b{{display:block;font-size:1.6rem}}.big.okb b{{color:var(--ok)}}.big.badb b{{color:var(--bad)}}
.bar{{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 14px}}
.bar button,.bar a{{font:inherit;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:8px 14px;min-height:40px;cursor:pointer;text-decoration:none}}
.bar button[aria-pressed=true]{{background:var(--ink);color:var(--bg)}}.bar input{{font:inherit;flex:1;min-width:160px;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink)}}
.grp{{background:var(--card);border:1px solid var(--line);border-radius:14px;margin-bottom:10px}}
.grp summary{{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;cursor:pointer;list-style:none}}
.grp summary::-webkit-details-marker{{display:none}}.grp summary small{{display:block;color:var(--mut)}}
.cnt{{font-weight:700;color:var(--ok);white-space:nowrap}}.cnt.bad{{color:var(--bad)}}
ul{{list-style:none;margin:0;padding:0 16px 8px}}.case{{display:flex;gap:10px;padding:9px 0;border-top:1px solid var(--line)}}
.case b{{font-weight:500;overflow-wrap:anywhere}}.meta{{color:var(--mut);font-size:.85rem}}.info{{color:var(--bad);font-size:.85rem;overflow-wrap:anywhere}}
.st{{flex:none;font-size:.78rem;font-weight:700;border-radius:999px;padding:2px 9px;height:fit-content;margin-top:2px}}
.pass .st{{background:var(--okbg);color:var(--ok)}}.fail .st{{background:var(--badbg);color:var(--bad)}}.removed .st{{background:var(--line);color:var(--gr)}}
.removed b{{color:var(--gr);text-decoration:line-through}}[hidden]{{display:none!important}}
table{{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}}
th,td{{text-align:left;padding:8px 12px;border-top:1px solid var(--line)}}th{{color:var(--mut);font-weight:600;border-top:0}}
.foot{{color:var(--mut);font-size:.85rem;margin-top:24px}}
</style></head><body><main>
<h1>Test register</h1>
<p class="sub">12-Week Reset · {e(state)} · last run {e(today)}{(" · commit " + e(sha)) if sha else ""}</p>
<div class="top"><div class="big {"okb" if ok else "badb"}"><b>{"All pass" if ok else f"{nfail} failing"}</b>{len(live)} test cases</div>
<div class="big okb"><b>{npass}</b>pass</div><div class="big {"badb" if nfail else ""}"><b>{nfail}</b>fail</div>
<div class="big"><b>{sum(1 for c in reg["cases"] if c.get("removed"))}</b>removed over time</div></div>
<div class="bar"><input type="search" id="q" placeholder="Search test cases" aria-label="Search test cases">
<button type="button" data-f="all" aria-pressed="true">All</button><button type="button" data-f="fail" aria-pressed="false">Failing</button>
<button type="button" data-f="removed" aria-pressed="false">Removed</button><a href="tests/register.xlsx" download>Download Excel</a></div>
{"".join(groups)}
<h2>History</h2>
<table><thead><tr><th>Version</th><th>Date</th><th>Pass</th><th>Fail</th><th>Added</th><th>Removed</th></tr></thead><tbody>{hist or '<tr><td colspan="6">Starts with the next release.</td></tr>'}</tbody></table>
<p class="foot">Built from the tests themselves each time they run (tests/run-all.js), with made-up sample data only. Every change pushed to GitHub also runs these tests automatically.</p>
</main><script>
let f="all";const q=document.getElementById("q");
function apply(){{const t=q.value.trim().toLowerCase();document.querySelectorAll(".grp").forEach(g=>{{let n=0;g.querySelectorAll(".case").forEach(c=>{{const show=(f==="all"?c.dataset.st!=="removed":c.dataset.st===f)&&(!t||c.textContent.toLowerCase().includes(t));c.hidden=!show;if(show)n++}});g.hidden=!n;if(t||f!=="all")g.open=n>0}})}}
document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{{f=b.dataset.f;document.querySelectorAll("[data-f]").forEach(x=>x.setAttribute("aria-pressed",x===b));apply()}});
q.oninput=apply;apply();
</script></body></html>
"""
open(P("tests.html"), "w", encoding="utf8").write(page)
print(f"Test register: {len(live)} cases, {npass} pass, {nfail} fail" + (f" (recorded for {ver})" if RELEASE else ""))
