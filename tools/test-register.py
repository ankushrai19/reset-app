#!/usr/bin/env python3
"""Builds the test register from the last run (tests/results.json, written by tests/run-all.js).

tests/cases.json keeps every test case ever, with a fixed ID, the version it was added in and,
once a case is no longer run, the version it was removed in. Only a --release run changes it
(so cases written during development get the version they are released in).
Details (scenarios, steps, expected results, manual cases, gaps) come from tests/details.json, which is edited by hand.
Outputs: tests.html (the page on the site) and tests/register.xlsx (Scenarios, Test cases, Gaps, History).
A --release run fails if a case has no details or no scenario.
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
    "weight-check": ("WGT", "Weight goal", "Weight goal: BMI for Indians, healthy target, progress, speed, unplanned weight loss"),
    "doctor-check": ("DOC", "Doctor visit", "Medicines, advice, tests, visits, editing, sync"),
    "ask-screen-check": ("ASK", "Ask (search)", "The Ask screen: open, type, tap a result, close"),
    "units-check": ("RUL", "Report reading and plan rules", "Results in other units on screen: review, save, panel, notes"),
    "compare-check": ("CMP", "Compare reports", "Two reports side by side: what counts as a change, lab ranges, units, banner, trend lines"),
    "meds-check": ("MED", "Medicines", "What's in each medicine, the same salt twice, and the Jan Aushadhi medicine with the same salts and its price"),
    "read-check": ("RDP", "Reading photos and screenshots", "Reports read from photos, screenshots and PDFs on the phone; a better read with Claude when the phone isn't sure"),
    "urine-check": ("URI", "Urine test", "The urine routine test read from words and counts, kept apart from blood tests, judged by the lab's range and MedlinePlus, and shown on Results, the review, the report summary and Ask"),
    "labtests-check": ("LAB", "More blood tests", "Full blood count, liver and kidney tests read and explained, and results the app does not track yet kept and shown with the lab's range"),
    "update-check": ("UPD", "App updates", "A new version reaches a phone that keeps the app open; never reloads in the middle of something"),
    "look-check": ("LOK", "Look and colour", "Colour and icon for each kind of habit, Next up by time of day, rings, streak bar, phase colours, result tiles"),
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
if RELEASE:  # cases removed since the last release are recorded as removed in this one
    for c in reg["cases"]:
        if c.get("removed") == "next":
            c["removed"] = ver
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
# written on every run, so a new case keeps its ID (its details in tests/details.json are keyed by it)
json.dump(reg, open(reg_path, "w", encoding="utf8"), indent=1, ensure_ascii=False)

def area(c):
    return AREAS.get(c["suite"], ("", "Other", ""))[1]

def added_txt(c):
    return "not released yet" if c.get("added") == "next" else c.get("added", "")

state = f"version {ver}" + ("" if RELEASE else " plus unreleased changes")

# ---------- details: scenarios, steps, expected results, manual cases ----------
det = json.load(open(P("tests", "details.json"), encoding="utf8"))
DC, SCN, MAN = det["cases"], det["scenarios"], det["manual"]
scen_of = {i: s for s in SCN for i in s["cases"]}
man_scen = {i: s for s in SCN for i in s["manual"]}
no_detail = [c["id"] for c in live if c["id"] not in DC]
no_scen = [c["id"] for c in live if c["id"] not in scen_of]
if no_detail or no_scen:
    print("Test cases without details:", ", ".join(no_detail) or "none", "| without a scenario:", ", ".join(no_scen) or "none")
    if RELEASE:
        print("Write them in tests/details.json before releasing."); sys.exit(1)
byid = {c["id"]: c for c in reg["cases"]}

def mstat(m):
    r = m["runs"][-1] if m.get("runs") else None
    return (r["result"], f'{r["date"]}' + (f' by {r["by"]}' if r.get("by") else "")) if r else ("Not run yet", "")

def title(c):
    return DC.get(c["id"], {}).get("title") or c["name"]

def flat(x):
    return x if isinstance(x, str) else "\n".join(f"{n}. {t}" for n, t in enumerate(x, 1))

def bullets(x):
    return x if isinstance(x, str) else "\n".join("• " + t for t in x)

areas = []
for s in SCN:
    if s["area"] not in areas:
        areas.append(s["area"])
nman = len(MAN)
nman_run = sum(1 for m in MAN.values() if m.get("runs"))
ngaps = sum(len(s["gaps"]) for s in SCN)

# ---------- Excel ----------
try:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.utils import get_column_letter
    wb = Workbook()
    head, wrap = Font(bold=True, color="FFFFFF"), Alignment(wrap_text=True, vertical="top")
    hfill = PatternFill("solid", fgColor="2B2F36")
    fills = {"Pass": "D8F0DF", "Fail": "F8D7D3", "Removed": "E6E6E6", "Not run yet": "FFF1CC", "Not covered yet": "FFF1CC"}

    def sheet(ws, cols, rows, widths, stcol=None):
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
            if stcol is not None and row[stcol].value in fills:
                row[stcol].fill = PatternFill("solid", fgColor=fills[row[stcol].value])
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions

    ws = wb.active
    ws.title = "Scenarios"
    rows = []
    for s in SCN:
        cs = [byid[i] for i in s["cases"] if i in byid and not byid[i].get("removed")]
        rows.append([s["id"], s["area"], s["title"], s["why"], len(cs), sum(c["status"] == "Pass" for c in cs), sum(c["status"] == "Fail" for c in cs),
                     len(s["manual"]), sum(1 for i in s["manual"] if MAN[i].get("runs")), len(s["gaps"])])
    sheet(ws, ["Scenario ID", "Area", "Main scenario", "Why it matters", "Automated cases", "Pass", "Fail", "Manual cases", "Manual run", "Not covered yet"], rows, [12, 24, 36, 50, 11, 7, 7, 9, 9, 10])
    ws.append([])
    ws.append([f"Last run: {today}, {state}" + (f", commit {sha}" if sha else "") + f". {len(live)} automated cases: {npass} pass, {nfail} fail. {nman} manual cases, {nman_run} run. {ngaps} gaps."])

    ws = wb.create_sheet("Test cases")
    rows = []
    for s in SCN:
        for i in s["cases"]:
            c, d = byid.get(i), DC.get(i, {})
            if not c:
                continue
            rows.append([i, s["area"], s["id"], s["title"], title(c), d.get("type", ""), d.get("priority", ""), d.get("pre", ""), flat(d.get("steps", "")), bullets(d.get("expected", "")),
                         c.get("status", ""), f'{c.get("last", "")} ({c.get("ver", "")})', added_txt(c), (c.get("removed") or "").replace("next", "not released yet"),
                         f'tests/{c["suite"]}.js: "{c["name"]}"', c.get("info", "") if c.get("status") == "Fail" else ""])
        for i in s["manual"]:
            mm = MAN[i]; st, when = mstat(mm)
            rows.append([i, s["area"], s["id"], s["title"], mm["title"], "Manual", mm["priority"], mm["pre"], flat(mm["steps"]), bullets(mm["expected"]), st, when, "", "", "By hand on a real phone",
                         (mm["runs"][-1].get("note", "") if mm.get("runs") else "")])
    for c in reg["cases"]:  # removed cases (no longer in a scenario)
        if c.get("removed") and c["id"] not in scen_of:
            rows.append([c["id"], AREAS.get(c["suite"], ("", "Other", ""))[1], "", "", title(c), "", "", "", "", "", "Removed", c.get("last", ""), added_txt(c), c["removed"], f'tests/{c["suite"]}.js', ""])
    sheet(ws, ["ID", "Area", "Scenario ID", "Main scenario", "Test case", "Type", "Priority", "Preconditions", "Steps", "Expected result", "Status", "Last run", "Added in", "Removed in", "Automated in", "Details if it failed"],
          rows, [10, 20, 11, 26, 44, 10, 8, 36, 44, 44, 11, 18, 9, 9, 30, 30], stcol=10)

    ws = wb.create_sheet("Gaps")
    sheet(ws, ["Scenario ID", "Area", "Main scenario", "Not covered yet", "Status"],
          [[s["id"], s["area"], s["title"], g, "Not covered yet"] for s in SCN for g in s["gaps"]], [12, 24, 36, 70, 14], stcol=4)

    ws = wb.create_sheet("History")
    sheet(ws, ["Version", "Date", "Commit", "Pass", "Fail", "Cases added", "Cases removed"],
          [[h["version"], h["date"], h["commit"], h["pass"], h["fail"], ", ".join(h["added"]) or "-", ", ".join(h["removed"]) or "-"] for h in reversed(reg["history"])],
          [10, 12, 10, 8, 8, 60, 40])
    wb.save(P("tests", "register.xlsx"))
except ImportError:
    print("openpyxl is not installed: skipped tests/register.xlsx (pip install openpyxl)")

# ---------- the page ----------
e = lambda s: html.escape(str(s or ""))
def detail(d, extra):
    if not d:
        return '<div class="det"><p class="mut">Details to be written.</p></div>'
    steps = d.get("steps") or []
    exp = d.get("expected") or []
    return (f'<div class="det"><dl><dt>Preconditions</dt><dd>{e(d.get("pre"))}</dd>'
            f'<dt>Steps</dt><dd><ol>{"".join(f"<li>{e(x)}</li>" for x in steps)}</ol></dd>'
            f'<dt>Expected result</dt><dd><ul>{"".join(f"<li>{e(x)}</li>" for x in exp)}</ul></dd>{extra}</dl></div>')

def case_li(c):
    st, d = c.get("status", ""), DC.get(c["id"], {})
    rem = c.get("removed")
    extra = (f'<dt>Actual (last run)</dt><dd>{e(st)} · {e(c.get("last"))} · version {e(c.get("ver"))}</dd>'
             + (f'<dt>What went wrong</dt><dd class="bad">{e(c.get("info"))}</dd>' if st == "Fail" and c.get("info") else "")
             + f'<dt>Automated in</dt><dd><code>tests/{e(c["suite"])}.js</code> · check "{e(c["name"])}"</dd>'
             + f'<dt>History</dt><dd>Added in {e(added_txt(c))}' + (f' · removed in {e(rem.replace("next", "the next release"))}' if rem else "") + '</dd>')
    tags = f'<span class="tag">{e(d.get("type", ""))}</span><span class="tag">{e(d.get("priority", ""))}</span>' if d else ""
    return (f'<li class="case {st.lower()}" data-st="{st.lower()}"><details><summary><span class="st">{e(st)}</span>'
            f'<span class="ct"><b>{e(title(c))}</b><span class="meta">{e(c["id"])} {tags}</span></span></summary>{detail(d, extra)}</details></li>')

def man_li(i):
    mm = MAN[i]; st, when = mstat(mm)
    k = "manual" if st == "Not run yet" else st.lower()
    runs = "".join(f'<li>{e(r["date"])}: {e(r["result"])}{(" by " + e(r["by"])) if r.get("by") else ""}{(" · " + e(r["note"])) if r.get("note") else ""}</li>' for r in reversed(mm.get("runs", [])))
    extra = f'<dt>Runs</dt><dd>{"<ul>" + runs + "</ul>" if runs else "Not run yet. Run it on a real phone and tell Claude the result."}</dd>'
    return (f'<li class="case {k}" data-st="manual"><details><summary><span class="st">{e("Manual" if st == "Not run yet" else st)}</span>'
            f'<span class="ct"><b>{e(mm["title"])}</b><span class="meta">{e(i)} <span class="tag">Manual</span><span class="tag">{e(mm["priority"])}</span>{(" · last run " + e(when)) if when else " · not run yet"}</span></span></summary>{detail(mm, extra)}</details></li>')

slug = lambda a: 'a-' + re.sub(r'[^a-z0-9]+', '-', a.lower()).strip('-')
area_stat = {}
blocks = []
for a in areas:
    ss = [s for s in SCN if s["area"] == a]
    acs = [byid[i] for s in ss for i in s["cases"] if i in byid and not byid[i].get("removed")]
    af = sum(c["status"] == "Fail" for c in acs)
    inner = []
    for s in ss:
        cs = [byid[i] for i in s["cases"] if i in byid]
        lv = [c for c in cs if not c.get("removed")]
        f = sum(c["status"] == "Fail" for c in lv)
        cs.sort(key=lambda c: ({"Fail": 0}.get(c.get("status"), 1), c["id"]))
        gaps = "".join(f'<li class="case gap" data-st="gap"><div class="gapr"><span class="st">Not covered yet</span><span class="ct">{e(g)}</span></div></li>' for g in s["gaps"])
        cnt = f'{len(lv) - f}/{len(lv)} pass' if lv else "manual only"
        extra = " · ".join(x for x in [f'{len(s["manual"])} manual' if s["manual"] else "", f'{len(s["gaps"])} not covered' if s["gaps"] else ""] if x)
        inner.append(f'<details class="scn"{" open" if f else ""}><summary><span><b>{e(s["title"])}</b><small>{e(s["id"])} · {e(s["why"])}</small></span>'
                     f'<span class="cnt{" bad" if f else ""}">{cnt}{("<small>" + e(extra) + "</small>") if extra else ""}</span></summary>'
                     f'<ul>{"".join(case_li(c) for c in cs)}{"".join(man_li(i) for i in s["manual"])}{gaps}</ul></details>')
    area_stat[a] = (len(acs) - af, len(acs))
    blocks.append(f'<section class="area" id="{slug(a)}"><h2>{e(a)} <span class="cnt{" bad" if af else ""}">{len(acs) - af}/{len(acs)}</span></h2>{"".join(inner)}</section>')
removed = [c for c in reg["cases"] if c.get("removed")]
if removed:
    blocks.append(f'<section class="area"><h2>Removed test cases</h2><details class="scn"><summary><span><b>No longer run</b><small>Kept so you can see what changed</small></span><span class="cnt">{len(removed)}</span></summary><ul>{"".join(case_li(c) for c in removed)}</ul></details></section>')

hist = "".join(f'<tr><td>{e(h["version"])}</td><td>{e(h["date"])}</td><td>{h["pass"]}</td><td>{h["fail"]}</td><td>{len(h["added"])}</td><td>{len(h["removed"])}</td></tr>' for h in reversed(reg["history"]))
ok = nfail == 0
page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>12-Week Reset · Test register</title>
<style>
:root{{--bg:#f4f5f7;--card:#fff;--ink:#16181d;--mut:#5d6470;--line:#e3e5ea;--ok:#2f8a5b;--okbg:#e2f3e8;--bad:#c0392b;--badbg:#fbe4e1;--gr:#8a9099;--am:#8a5a00;--ambg:#fff1cc}}
@media (prefers-color-scheme:dark){{:root{{--bg:#0f1115;--card:#181b21;--ink:#eef0f3;--mut:#9aa1ad;--line:#2a2e36;--ok:#36a56b;--okbg:#16281f;--bad:#e06a5c;--badbg:#2e1a18;--gr:#6b717b;--am:#e0b04a;--ambg:#2c2410}}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}}
main{{max-width:900px;margin:0 auto;padding:20px 14px 60px}}h1{{font-size:1.5rem;margin:0 0 4px}}
.sub{{color:var(--mut);margin:0 0 16px}}.top{{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:14px}}
.big{{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px}}.big b{{display:block;font-size:1.5rem}}
.big.okb b{{color:var(--ok)}}.big.badb b{{color:var(--bad)}}.big.amb b{{color:var(--am)}}
.bar{{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 14px}}
.bar button,.bar a{{font:inherit;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:8px 14px;min-height:40px;cursor:pointer;text-decoration:none}}
.bar button[aria-pressed=true]{{background:var(--ink);color:var(--bg)}}.bar input{{font:inherit;flex:1 1 100%;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink)}}
.area h2{{font-size:1.15rem;margin:26px 0 10px;display:flex;gap:10px;align-items:baseline}}
.scn{{background:var(--card);border:1px solid var(--line);border-radius:14px;margin-bottom:10px}}
.scn>summary{{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;cursor:pointer;list-style:none}}
summary::-webkit-details-marker{{display:none}}.scn>summary small{{display:block;color:var(--mut)}}
.cnt{{font-weight:700;color:var(--ok);white-space:nowrap;text-align:right}}.cnt.bad{{color:var(--bad)}}.cnt small{{display:block;font-weight:500;color:var(--am)}}
ul{{list-style:none;margin:0;padding:0 14px 8px}}.case{{border-top:1px solid var(--line)}}
.case>details>summary,.gapr{{display:flex;gap:10px;padding:10px 0;cursor:pointer;list-style:none}}.gapr{{cursor:default}}
.ct b{{font-weight:500;overflow-wrap:anywhere}}.meta{{display:block;color:var(--mut);font-size:.84rem}}
.tag{{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:0 7px;margin-left:4px;font-size:.76rem}}
.st{{flex:none;font-size:.76rem;font-weight:700;border-radius:999px;padding:2px 9px;height:fit-content;margin-top:2px;white-space:nowrap}}
.pass .st{{background:var(--okbg);color:var(--ok)}}.fail .st{{background:var(--badbg);color:var(--bad)}}.removed .st{{background:var(--line);color:var(--gr)}}
.manual .st,.gap .st{{background:var(--ambg);color:var(--am)}}.removed b{{color:var(--gr);text-decoration:line-through}}
.det{{padding:0 0 12px 8px;margin-left:4px;border-left:3px solid var(--line)}}.det dl{{margin:0}}.det dt{{font-weight:700;font-size:.84rem;color:var(--mut);margin-top:8px}}
.det dd{{margin:2px 0 0}}.det ol,.det ul{{margin:0;padding-left:20px}}.det li{{list-style:revert}}.det code{{font-size:.82rem;overflow-wrap:anywhere}}.bad{{color:var(--bad)}}.mut{{color:var(--mut)}}
[hidden]{{display:none!important}}
table{{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line)}}th,td{{text-align:left;padding:8px 10px;border-top:1px solid var(--line)}}th{{color:var(--mut)}}
.foot{{color:var(--mut);font-size:.85rem;margin-top:24px}}
</style></head><body><main>
<h1>Test register</h1>
<p class="sub">12-Week Reset · {e(state)} · last run {e(today)}{(" · commit " + e(sha)) if sha else ""}</p>
<div class="top"><div class="big {"okb" if ok else "badb"}"><b>{"All pass" if ok else f"{nfail} failing"}</b>{len(live)} automated cases</div>
<div class="big"><b>{len(SCN)}</b>main scenarios</div>
<div class="big amb"><b>{nman - nman_run}</b>manual cases not run yet</div>
<div class="big amb"><b>{ngaps}</b>not covered yet</div></div>
<div class="bar"><input type="search" id="q" placeholder="Search scenarios and test cases" aria-label="Search scenarios and test cases">
<button type="button" data-f="all" aria-pressed="true">All</button><button type="button" data-f="fail" aria-pressed="false">Failing</button>
<button type="button" data-f="manual" aria-pressed="false">Manual</button><button type="button" data-f="gap" aria-pressed="false">Not covered</button>
<button type="button" data-f="removed" aria-pressed="false">Removed</button><a href="tests/register.xlsx" download>Download Excel</a></div>
{"".join(blocks)}
<h2>History</h2>
<table><thead><tr><th>Version</th><th>Date</th><th>Pass</th><th>Fail</th><th>Added</th><th>Removed</th></tr></thead><tbody>{hist or '<tr><td colspan="6">Starts with the next release.</td></tr>'}</tbody></table>
<p class="foot">Tap a main scenario to see its test cases, and a test case to see its steps and expected result. Types: Positive (normal use), Negative (wrong input or something that must not happen), Edge case (boundaries such as past days, today, two phones), Manual (checked by hand on a real phone). Automated cases run on every change to the app, with made-up sample data only.</p>
</main><script>
let f="all";const q=document.getElementById("q");
function apply(){{const t=q.value.trim().toLowerCase();document.querySelectorAll(".scn").forEach(g=>{{const head=g.querySelector("summary").textContent.toLowerCase();let n=0;g.querySelectorAll(".case").forEach(c=>{{const st=c.dataset.st;const okF=f==="all"?st!=="removed":st===f;const show=okF&&(!t||head.includes(t)||c.textContent.toLowerCase().includes(t));c.hidden=!show;if(show)n++}});g.hidden=!n;if(t||f!=="all")g.open=n>0}});document.querySelectorAll(".area").forEach(a=>{{a.hidden=![...a.querySelectorAll(".scn")].some(s=>!s.hidden)}})}}
document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{{f=b.dataset.f;document.querySelectorAll("[data-f]").forEach(x=>x.setAttribute("aria-pressed",x===b));apply()}});
q.oninput=apply;apply();
</script></body></html>
"""
open(P("tests.html"), "w", encoding="utf8").write(page)

# ---------- private full page: tests + features + costs ----------
# tests/features.json is private (gitignored; its saved copy is a file in the owner's private Claude artifact).
# When it is here, tests/register-full.html (gitignored) adds Features and Costs; it is published only as that private artifact.
fp = P("tests", "features.json")
if os.path.exists(fp):
    F = json.load(open(fp, encoding="utf8"))
    known = {x for f in F["features"] for x in f.get("areas", [])}
    missing = [a for a in areas if a not in known]
    if missing:
        print("Test areas with no feature in tests/features.json:", ", ".join(missing))
        if RELEASE:
            print("Add them to tests/features.json before releasing."); sys.exit(1)
    def tests_of(f):
        out = []
        for a in f.get("areas", []):
            if a in area_stat:
                ok_, n_ = area_stat[a]
                out.append(f'<a href="#{slug(a)}" class="{"" if ok_ == n_ else "bad"}">{e(a)}: {ok_}/{n_}</a>')
        return "<br>".join(out) or '<span class="mut">None</span>'
    free = lambda c: str(c).strip().startswith("₹0")
    rows = "".join(f'<tr><td><b>{e(f["name"])}</b>{("<small>" + e(f["status"]) + "</small>") if f.get("status") else ""}</td><td>{e(f["version"])}</td><td>{e(f["runs"])}</td><td>{e(f["service"])}</td>'
                   f'<td class="{"okc" if free(f["cost"]) else "amc"}">{e(f["cost"])}</td><td>{e(f["leaves"])}</td><td>{e(f["upkeep"])}</td><td>{tests_of(f)}</td></tr>' for f in F["features"])
    prow = "".join(f'<tr><td><b>{e(f["name"])}</b></td><td>{e(f["stage"])}</td><td>{e(f["runs"])}</td><td>{e(f["service"])}</td><td class="{"okc" if free(f["cost"]) else "amc"}">{e(f["cost"])}</td><td>{e(f["leaves"])}</td><td>{e(f["setup"])}</td></tr>' for f in F["planned"])
    srow = "".join(f'<tr><td><b>{e(x["name"])}</b></td><td>{e(x["for"])}</td><td>{e(x["free"])}</td><td>{e(x["now"])}</td><td>{e(x["when"])}</td></tr>' for x in F["services"])
    order = ["Waiting on you", "Before going public"]
    allideas = F.get("ideas", [])
    ideas = sorted([x for x in allideas if x.get("state") != "Done"], key=lambda x: (order.index(x["status"]) if x["status"] in order else 2, x["added"]))
    done_ideas = sorted([x for x in allideas if x.get("state") == "Done"], key=lambda x: x["id"])
    irow = "".join(f'<div class="idea" id="idea-{x["id"]}"><div class="ih"><b><span class="num">Idea {x["id"]}</span>{e(x["name"])}</b><span class="chip{" wait" if x["status"] == "Waiting on you" else ""}">{e(x["status"])}</span></div><p>{e(x["note"])}</p><p class="mut">Cost: {e(x["cost"])} · added {e(x["added"])}</p></div>' for x in ideas)
    drow = "".join(f'<div class="idea done" id="idea-{x["id"]}"><div class="ih"><b><span class="num">Idea {x["id"]}</span>{e(x["name"])}</b><span class="chip ok">Done{(" · " + e(x["done"])) if x.get("done") else ""}</span></div><p>{e(x["note"])}</p><p class="mut">Raised {e(x["added"])}</p></div>' for x in done_ideas)
    paid = [f for f in F["features"] if not free(f["cost"])]
    # limitations: what the app can't do yet, each with a fixed number (L1, L2…), never removed
    lims = F.get("limits", [])
    lopen = [x for x in lims if x.get("state") != "Fixed"]
    lfixed = [x for x in lims if x.get("state") == "Fixed"]
    lareas = []
    for x in lopen:
        if x["area"] not in lareas: lareas.append(x["area"])
    def lrow(x, done=False):
        chip = f'<span class="chip ok">Fixed{(" · " + e(x["fixed"])) if x.get("fixed") else ""}</span>' if done else f'<span class="chip{" wait" if x["needs"] in ("You", "Your setup", "Your reports", "Your browser") else ""}">Needs: {e(x["needs"])}</span>'
        return f'<div class="idea{" done" if done else ""}" id="lim-{x["id"]}"><div class="ih"><b><span class="num">L{x["id"]} · {e(x["area"])}</span>{e(x["what"])}</b>{chip}</div><p><span class="mut">What would fix it:</span> {e(x["fix"])}</p><p class="mut">Found: {e(x["found"])} · added {e(x["added"])}</p></div>'
    lblock = "".join(f'<h3>{e(a)} ({sum(1 for x in lopen if x["area"] == a)})</h3><div class="ideas">' + "".join(lrow(x) for x in lopen if x["area"] == a) + '</div>' for a in lareas)
    extra = f"""<section id="features"><h2>Features</h2>
<p class="sub">{len(F["features"])} features in the app, {len(paid)} with a cost per use. As of {e(F["asOf"])}. Each feature links to its tests above.</p>
<div class="tw"><table><thead><tr><th>Feature</th><th>Version</th><th>Runs on</th><th>Outside service</th><th>Cost per use</th><th>Leaves the phone</th><th>Upkeep</th><th>Tests</th></tr></thead><tbody>{rows}</tbody></table></div>
<h3>Planned</h3>
<div class="tw"><table><thead><tr><th>Feature</th><th>Stage</th><th>Runs on</th><th>Outside service</th><th>Cost</th><th>Leaves the phone</th><th>Your setup</th></tr></thead><tbody>{prow}</tbody></table></div></section>
<section id="ideas"><h2>Open ideas and to-dos</h2>
<p class="sub">Everything you raised: pending (waiting on you first) and done. Nothing is removed; a built idea moves to Done. Each idea keeps its number for good: tell Claude "idea 7".</p>
<h3>Pending ({len(ideas)})</h3><div class="ideas">{irow}</div>
<h3>Done ({len(done_ideas)})</h3><div class="ideas">{drow or '<p class="mut">None yet.</p>'}</div></section>
<section id="limits"><h2>Limitations</h2>
<p class="sub">What the app can't do yet, so nothing is forgotten: {len(lopen)} open, {len(lfixed)} fixed. Each keeps its number for good: tell Claude "L12". Nothing is removed; a fixed one moves to Fixed with its version. "Needs" says what would unblock it: a checked source, code, a reviewer, or you.</p>
{lblock or '<p class="mut">None open.</p>'}
<h3>Fixed ({len(lfixed)})</h3><div class="ideas">{"".join(lrow(x, True) for x in lfixed) or '<p class="mut">None yet.</p>'}</div></section>
<section id="costs"><h2>Running costs</h2>
<p class="sub">Every outside service. Free allowances are approximate: check the Firebase and Claude pricing pages. Keep a Google Cloud budget alert at ₹200 a month.</p>
<div class="tw"><table><thead><tr><th>Service</th><th>Used for</th><th>Free allowance</th><th>You pay now</th><th>Starts costing when</th></tr></thead><tbody>{srow}</tbody></table></div></section>
"""
    nav = ('<div class="bar jump"><a href="#tests">Tests</a><a href="#features">Features</a><a href="#ideas">Open ideas</a><a href="#limits">Limitations</a><a href="#costs">Running costs</a></div>'
           f'<p class="sub">Private page: only you can open it. Paid features: {len(paid)} of {len(F["features"])}.</p>')
    full = (page.replace("<title>12-Week Reset · Test register</title>", "<title>12-Week Reset · Tests, features and costs</title><meta name=\"claude:search\" content=\"A register page for a habit app: every automated and manual test case grouped by area and scenario, then a table of the app's features with where each runs and what it costs, a list of open ideas and to-dos, and a table of running costs per outside service. Search and filter the tests; tables scroll sideways on a phone. Also called a test register, QA dashboard or cost sheet.\">")
                .replace("<h1>Test register</h1>", '<h1 id="tests">Tests, features and costs</h1>')
                .replace('<div class="top">', nav + '<div class="top">', 1)
                .replace('<h2>History</h2>', extra + '<h2>History</h2>', 1)
                .replace('<a href="tests/register.xlsx" download>Download Excel</a>', '')
                .replace("</style>", ".tw{overflow-x:auto;border-radius:14px;border:1px solid var(--line);margin-bottom:14px}.tw table{border:0;min-width:760px}td small{display:block;color:var(--am)}"
                         "td{vertical-align:top;font-size:.9rem}.okc{color:var(--ok);font-weight:600}.amc{color:var(--am);font-weight:600}td a{color:inherit}td a.bad{color:var(--bad)}"
                         "h3{font-size:1rem;margin:18px 0 8px}#features h2,#costs h2,#limits h2,#ideas h2{font-size:1.15rem;margin:26px 0 6px}.jump a{font-weight:600}.ideas{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))}.idea{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px}.idea p{margin:6px 0 0}.ih{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.chip{flex:none;font-size:.76rem;font-weight:700;border-radius:999px;padding:2px 9px;background:var(--line);color:var(--ink)}.chip.wait{background:var(--ambg);color:var(--am)}.num{display:block;font-size:.78rem;font-weight:700;color:var(--mut)}.chip.ok{background:var(--okbg);color:var(--ok)}</style>", 1))
    open(P("tests", "register-full.html"), "w", encoding="utf8").write(full)
    print(f"Private page: tests/register-full.html ({len(F['features'])} features, {len(F['planned'])} planned, {len(ideas)} pending and {len(done_ideas)} done ideas, {len(lopen)} open limitations, {len(F['services'])} services)")
print(f"Test register: {len(SCN)} scenarios, {len(live)} automated cases ({npass} pass, {nfail} fail), {nman} manual ({nman_run} run), {ngaps} gaps" + (f" (recorded for {ver})" if RELEASE else ""))
