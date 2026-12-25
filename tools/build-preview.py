#!/usr/bin/env python3
"""Build a preview copy of the app in a folder (default: preview/), to try changes before they reach the live app.

The preview keeps its own data on the phone and never signs in, so it can't touch the live app's data or account:
- every localStorage / sessionStorage key "reset84…" becomes "rpv84…";
- sync.js (Google sign-in and cloud sync) is not loaded, and Settings says so;
- its service worker uses its own cache names ("reset-preview-…") and deletes only those;
- a bar at the top says it is a preview.
Usage: python3 tools/build-preview.py [out-dir] [label]
"""
import os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "preview"))
LABEL = sys.argv[2] if len(sys.argv) > 2 else "Medicines: salt and Jan Aushadhi prices"
SKIP = {".git", ".github", "tests", "tools", "node_modules", "preview", "functions", "firebase.json", ".firebaserc", "tests.html", "RELEASES.md", "CLAUDE.md", "README.md"}

if os.path.exists(OUT):
    shutil.rmtree(OUT)
os.makedirs(OUT)
# only files tracked by git (no stray screenshots), without tests, tools and docs, and not the raw data download
import subprocess
for f in subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split("\n"):
    if not f or f.split("/")[0] in SKIP or f.startswith(".") or f == "data/janaushadhi-raw.json":
        continue
    os.makedirs(os.path.join(OUT, os.path.dirname(f)), exist_ok=True)
    shutil.copy(os.path.join(ROOT, f), os.path.join(OUT, f))

def edit(name, fn):
    p = os.path.join(OUT, name)
    s = open(p, encoding="utf8").read()
    t = fn(s)
    open(p, "w", encoding="utf8").write(t)
    return s != t

# 1. own storage keys in every script
n = 0
for dirpath, _, files in os.walk(OUT):
    if "vendor" in dirpath:
        continue
    for f in files:
        if f.endswith((".js", ".html")):
            rel = os.path.relpath(os.path.join(dirpath, f), OUT)
            n += edit(rel, lambda s: re.sub(r"""(["'`])reset84""", r"\1rpv84", s))
assert n >= 3, "storage keys not found"

# 2. index.html: no sign-in, a preview bar, a preview version
BAR = ('<div class="pvbar" translate="no" data-noi18n>Preview: ' + LABEL + '. Separate test data, no sign-in. '
       '<a href="../">Open the app</a></div>')
CSS = ('<style>.pvbar{position:sticky;top:0;z-index:50;background:#ffd24d;color:#1a1a1a;font:600 13px/1.35 Inter,system-ui,sans-serif;'
       'padding:6px 12px;text-align:center}.pvbar a{color:#1a1a1a}</style>')
def idx(s):
    assert '<script type="module" src="sync.js"></script>' in s
    s = s.replace('<script type="module" src="sync.js"></script>', "<!-- preview: no sign-in or cloud sync -->")
    s = re.sub(r'const APP_VERSION="([^"]+)";', lambda m: 'const APP_VERSION="' + m.group(1) + ' preview";', s, count=1)
    s = s.replace("<title>", "<title>Preview · ", 1)
    s = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + BAR, s, count=1)
    s = s.replace("</head>", CSS + "</head>", 1)
    s = s.replace("Sign in with Google to back up your progress and use it on more than one device.",
                  "This is a preview: sign-in is off, and everything stays on this phone.")
    s = s.replace('<button class="btn primary" id="signIn" type="button">', '<button class="btn primary" id="signIn" type="button" disabled>')
    return s
edit("index.html", idx)

# 3. service worker: own caches only
def sw(s):
    s = re.sub(r'const CACHE = "reset-v(\d+)";', r'const CACHE = "reset-preview-v\1";', s)
    s = s.replace('const OCR = "reset-ocr-', 'const OCR = "reset-preview-ocr-')
    s = s.replace('keys.filter(k => k !== CACHE && k !== OCR && !k.startsWith("reset-preview-"))', 'keys.filter(k => k !== CACHE && k !== OCR && k.startsWith("reset-preview-"))')
    s = s.replace('"./sync.js", "./firebase.js", ', "")
    assert "reset-preview-v" in s and 'k.startsWith("reset-preview-")' in s and "reset-preview-ocr-" in s
    return s
edit("sw.js", sw)

# 4. installable as its own app
edit("manifest.webmanifest", lambda s: re.sub(r'"name"\s*:\s*"([^"]+)"', r'"name": "\1 (preview)"', s, count=1)
     .replace('"short_name": "', '"short_name": "Preview ', 1))
print("Preview built in", OUT)
