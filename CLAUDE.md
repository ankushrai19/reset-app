# 12-Week Reset

A habit app that turns a blood report into a 12-week daily routine that starts easy and builds up. Installable web app (PWA) for Android, hosted on GitHub Pages. Owner: Anki (GitHub `ankushrai19`).

- Live: https://ankushrai19.github.io/reset-app/
- Current version: 3.15 (24 Dec 2026), offline cache `reset-v32`
- Owner's phone: Android, Samsung Galaxy Watch

## How to work on this repo

- Plain HTML/CSS/JS, no framework, no build step (except `firebase.js`, see below). Keep it that way unless asked.
- Test every change on an emulated phone with Playwright (`devices['Pixel 7']`, plus `'Galaxy S8'` for narrow screens), in light **and** dark mode. Check: no page errors, no horizontal overflow (`scrollWidth > innerWidth`), and look at screenshots.
- Never put the owner's real health results in the repo. The repo is public. Use made-up sample values in code and tests.
- Explain changes to the owner in plain language, step by step. He prefers brief questions and thorough answers, and wants to approve direction before big changes.

## Work as QA (owner's standing rule, Dec 2026)

Always act as the app's tester, not only its builder:
- **Before building:** list the test cases for the change, including edge cases (past days, a change made today, two phones, Hindi, narrow screens, empty data, removed items) and what must not change. For a big change, show the owner this list with the plan.
- **While building:** write the checks with the code, as plain sentences the owner can read; each goes into the register.
- **After every change, not just at release:** run `node tests/run-all.js`, check light and dark, Pixel 7 and Galaxy S8, English and Hindi, no page errors, no sideways scroll, and look at the screenshots.
- **Look for regressions:** re-test the features the change touches, not only the new one.
- **Report honestly:** say what was tested and what wasn't, and name any bug found, including old ones and my own mistakes. Never call something done or ask for a release while a case fails.
- **Not covered by automated tests** (check by hand or say so): real Google sign-in and Firestore sync between two phones (only the merge is tested), the service worker update on a real phone, calendar files opening in Samsung Calendar, the 3D body on a real phone's GPU, motion sensors on a real walk, sharing and read aloud.

## Checks to run before every release

`node tests/run-all.js` runs all of them (starts the server itself) and builds the test register. GitHub Actions (`.github/workflows/tests.yml`) runs the same on every push; the run must be green before a release. The suites one by one:

```
node tests/rules-check.js                         # report name matching, chai taper
node tests/units-check.js                         # results in other units: saved earlier, review, save, result panel, duplicates, notes, Hindi
node tests/compare-check.js                       # Compare reports: what counts as a change, lab ranges, units, which pair, screen, banner, trend lines
node tests/search-check.js                        # Health tab search: everyday questions, misspellings, missing tests, dose questions
node tests/steps-check.js                         # step detection on simulated movement
python3 -m http.server 8790 &                     # then:
node tests/ask-screen-check.js                    # the Ask screen: open, type, tap a result, close (Pixel 7 and Galaxy S8)
node tests/plan-sync-check.js                     # Plan and Today match, past days keep their plan, 8 result sets
node tests/safety-check.js                        # safety notes, focus habits, repeat week, weight and waist, calendar file, sources, first-time notice, body map
node tests/weight-check.js                        # weight goal: BMI for Indians, healthy target, progress, speed, weight loss you didn't plan, Settings, Trends, Today
node tests/doctor-check.js                        # Doctor visit: medicines, advice, tests asked for, visit, sync merge
node tests/i18n-check.js                          # Hindi (also: one Hindi meaning per English phrase): no English left on any screen (incl. panels, summary, upload, Ask, Trends); switching back is clean
```
Also `python3 tools/check-links.py` opens every source link (not in run-all, since websites go down; GitHub runs it after the tests as a report that doesn't fail the run). All use made-up data and must print only PASS. A new check goes through the suite's `check()` (which calls `tests/log.js`) so it appears in the register; write its label as a plain sentence the owner can read. Then add its details to `tests/details.json`: put its ID in a main scenario's `cases` (or add a scenario with a one-line `why`), and under `cases` give a title, priority (High/Medium/Low), type (Positive/Negative/Edge case), preconditions, steps and expected result, with the real values compared; add anything still untested to the scenario's `gaps`. `run-all` lists cases without details, and `--release` stops on them. `cases.json` is written on every run so a new case keeps its ID; `--release` turns "next" into the version. Also take light and dark screenshots of anything you changed.

## Releasing (do all of these every time)

1. Bump `APP_VERSION` in `index.html` (Plan → Settings shows it).
2. Bump `CACHE` in `sw.js` (`reset-vNN`), and add any new file to its `FILES` list.
3. Run `node tests/run-all.js --release` (after the version bump): records the run in the test register (`tests/cases.json`, `tests.html`, `tests/register.xlsx`; new cases get this version, missing ones are marked removed). Commit those three files (and `tests/details.json` if changed).
4. Add the version to `RELEASES.md` (newest first, plain language, a few lines). Keep screenshots out of the repo.
5. Commit and push to `main`. Commit trailer:
   ```
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   ```
6. Confirm GitHub Pages published **this** commit:
   `gh api "repos/ankushrai19/reset-app/actions/runs?per_page=3"`, then find the run whose `head_sha` matches HEAD with `conclusion: success`.
   **Known quirk:** Pages sometimes skips a push (the newest run shows the previous sha). If so, push an empty commit (`git commit --allow-empty -m "Trigger Pages rebuild for version X"`) and check again.
7. The service worker fetches app files with `cache: "no-cache"` and reloads once when a new version takes over, so users get updates on next open.

The GitHub API through this environment can't create repos or change Pages settings; the owner does those in the browser.

## Files

| File | What it does |
|---|---|
| `index.html` | All markup, CSS (tokens at the top: light, then `:root[data-theme="dark"]`), a tiny head script that sets the theme before first paint, and the main script: `PHASES`, state, Today (week strip, Next up, rings), Progress grid, Plan, Settings screen, theme, + quick-add sheet, timers, water, steps, `show()` navigation. |
| `i18n.js` | `I18N`: language (`reset84lang` in localStorage, per device; default from the phone's language), English → Hindi swap of on-screen text with a MutationObserver, `{placeholder}` templates, `I18N.t()`, `I18N.loc` for dates, `setLang()` fires `langchange`. |
| `i18n-hi.js` | The Hindi dictionary, keyed by the app's exact English text. |
| `rules.js` | `ResetRules`: results catalog (22 markers, ranges, aliases), name matching, status, history phases, rules that turn results into habits, maintenance versions, retest intervals with sources. |
| `health.js` | Results tab (was Health): three sections `ov` / `all` / `tests` switched by `HealthUI.showPane()` without re-rendering, upload flow, review screen, duplicate check, slide-up result panel, after-upload "What changed" banner. `READER_MODE = "test"`. |
| `search.js` | `ResetSearch`: the full-screen Ask screen (`#askScreen`, opened from the Results search bar or the + sheet; `ResetSearch.open(q)`). Fixed answers (no AI): everyday words and misspellings → tests (`MARKER`, `TOPICS`), untracked tests (`OTHER`), test to ask for when missing (`TEST_NAME`), overview, "which tests haven't I done" (`BASIC`). `answer()` returns plain data; the screen part is separate. |
| `bodymap.js` | `BodyMap` (3.5): body map card on Results → Overview (`card(L, row)`, called from `health.js`), full-screen guided tour `#bmTour` (`open(toEnd)`), doctor questions (`questions()`), read aloud with the phone's speech. Systems in `SYS`. Loads `body3d.js` when the card shows and the phone has WebGL; the 2D drawing stays as the fallback. |
| `body3d.js` | `Body3D` (3.5, ES module, loaded on demand): the 3D body with Three.js. One renderer moved between the card and the tour (`attach(el, {states, focus, mode, onPick})`); labels with leader lines, tap an organ, isolate organ, hide skin, whole body view; draws only while on screen. Model `vendor/anatomy/body.glb`. |
| `compare.js` | `ResetCompare` (3.16): Compare reports. `compare(reports, aId, bId, {paused})` is pure (rows with a `kind` from `ResetRules.verdict`), `pair()` picks the default pair, `open(a, b)` shows it in `#sheet` (from Results → Tests and the "New report saved" banner), with the plan days and medicines between the tests as context, and Share. |
| `weight.js` | `ResetWeight` (3.13): weight goal in `profile.goal`. Pure rules (`bmi`, `band`, `healthy`, `check`, `make`, `progress`, `unplanned`, also usable in node) and screens: Settings → Weight goal form (`renderForm`), goal card on Trends (`cardHTML`) and on Today on weigh-in days (`todayHTML`), "Weight loss you didn't plan" note in `safetyHTML` (`unplannedHTML`). |
| `doctor.js` | `ResetDoctor` (3.6): the Doctor visit screen `#v-doctor` (from +, Results → Tests, Plan, Today), forms in `#drSheet`. `apply(list, date)` changes a day's habits (called in `habits()`), `advice()` for Plan phases, cards `todayHTML` / `testsHTML` / `askHTML` (after an upload) / `planHTML`, `name(id)` for Trends. |
| `summary.js` | `ReportSummary`: per-report summary sheet, big-picture cause map, "What to fix" list, eat/avoid, "Questions for your doctor" (`questions(ts, have)` / `questionsHTML`, the one list used by Results, Summary, the body map and its tour; 3.14, replaced "Tests to ask your doctor about"), result detail panel content, "When to test again" block. |
| `charts.js` | `ResetCharts`: Trends tab graphs, hand-drawn SVG, range switch, tooltips, table views. |
| `steps.js` | `ResetSteps`: motion-sensor step counting during walk timers, screen wake lock, stride/distance/calorie estimates. |
| `sync.js` | Firebase Google sign-in and Firestore sync (ES module). |
| `pdftext.js` | Reads PDF text on the device with pdf.js and keeps only pages with results (cuts AI tokens). |
| `firebase.js` | Bundled Firebase SDK (app, auth, firestore) built with esbuild from `firebase@11`. Rebuild only if needed. |
| `vendor/` | pdf.js 4.10.38 (`pdf.min.mjs`, `pdf.worker.min.mjs`); `fonts/` Inter and Space Grotesk (Latin) and Noto Sans Devanagari (Hindi), variable, OFL, self-hosted so the app works offline and makes no Google font requests. `three/`: Three.js 0.170.0 (MIT) with OrbitControls, GLTFLoader, BufferGeometryUtils, meshopt decoder (imports rewritten to relative paths). `anatomy/body.glb`: BodyParts3D (CC BY-SA 2.1 JP, credit required, see `LICENSE.txt`), about 450 KB, rebuilt with `tools/build-anatomy.py`. |
| `tools/check-links.py` | Opens every source link the app shows; lists any that fail or refuse automated visits. |
| `tests.html`, `tests/register.xlsx`, `tests/cases.json`, `tests/details.json` | Test register: Area → main scenario (with why it matters, pass count, "Not covered yet" gaps) → test case (ID, title, priority, type, preconditions, steps, expected, last result, version added / removed, the automated check behind it). `details.json` is written by hand (scenarios, case details, manual cases); `cases.json` holds IDs and history. Manual cases (`MAN-NN`, things only a real phone can check) show "Not run yet" until a run is added to their `runs` list (`{date, result: "Pass"/"Fail", by, note}`) when the owner reports one. Excel sheets: Scenarios, Test cases, Gaps, History. Page at `/reset-app/tests.html` (not cached by the service worker). Built by `tools/test-register.py`, called from `tests/run-all.js`. |
| `RELEASES.md` | Release notes for every version, newest first. |
| `sw.js` | Service worker: offline cache, network-first for app files. |

Script order in `index.html`: in `<head>` the theme script, `i18n.js`, `i18n-hi.js`; then `sync.js` (module), `rules.js`, `steps.js`, main inline script, `weight.js`, `charts.js`, `summary.js`, `bodymap.js` (imports `body3d.js` on demand), `doctor.js`, `health.js`, `compare.js`, `search.js` (uses `HealthUI.openPanel/bar/fmtDate`). Top-level `const`s in the main script (`state`, `habits`, `add`, `diff`, `parse`, `TODAY`, `PHASES`, `mins`, `esc`...) are used by the later scripts.

## Data model

One object in `localStorage` (`reset84`) and, when signed in, one Firestore doc `users/{uid}`:

```
{ start: "YYYY-MM-DD",
  days:   { "YYYY-MM-DD": [habitIds ticked] },
  water:  { date: glasses },
  reports:[{ id, date, added?, lab, sample?, tests:[{ key, name, value, unit, low, high, orig?:{ value, unit, low, high } }] }],
  steps:  { date: total from watch },          // a watch total wins over counted walks
  walks:  [{ id, date, start, end, steps, km, kcal }],
  profile:{ weight, height, age, sex, diab: "yes"|"no", preg: "yes", goal?:{ kind: "lose"|"gain"|"keep", target, from, startW } },
  plan:   { focusFrom: date, repeats: [week start dates], asked: [week start dates], ack: { diab, sugar: date },
            doctor: { visits:[{ id, date, doctor, why, note, reports:[report ids], added, removed?, upd }],
                      meds:[{ id, name, str, pat, food, wd, from, days, added, visit?, removed?, replacedBy?, replaces?, upd }],
                      advice:[{ id, kind: salt|sugar|oil|alcohol|veg|avoid|eat|protein|walk|rest|custom, n?, text?, at?, wds?, days?, added, visit?, removed?, upd }],
                      tests:[{ id, key|null, name, due, added, visit?, done?, removed?, upd }], visit:{ date, note, upd } (3.6–3.8, read as a visit while there is no visits list), asked:[report ids] } },
  body:   { date: { w: kg, waist: cm } } }
```

Firestore rules the owner must keep in sync with these keys (Firestore → Rules):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read, delete: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['start', 'days', 'water', 'reports', 'steps', 'walks', 'profile', 'plan', 'body', 'updatedAt'])
        && request.resource.data.start is string
        && request.resource.data.days is map;
    }
  }
}
```

Adding a new top-level key means: update load/applyRemote/restore in `index.html`, merge + write in `sync.js`, and tell the owner to update these rules.

Sync: a phone with no unsent changes (`reset84insync` in localStorage = account id) takes the cloud copy as it is on start, so deletions and un-ticks made on another device stick; a phone with unsent changes merges both (union).

Firebase project: `reset-app-17bdb`, Blaze plan, Firestore in asia-south1, Google sign-in, authorized domain `ankushrai19.github.io`. The web config in `sync.js` is public by design.

## Product rules (decided with the owner)

**Phases:** days 1–7 Easy start, 8–21 Build, 22–42 Strengthen, 43–84 Lifestyle. Step goals 5,000 / 6,500 / 8,000 / 9,000.

**Focus habits (3.3):** each day has 3 to 5 focus habits (`focusIds()`): habits the report asks for first (not "until confirmed" ones), ordered by `PRI`, then walk, water, sleep. The rest are "Also good to do" (optional). A good day is 70%+ of the **focus** habits, from `plan.focusFrom` (the day 3.3 first ran) on; earlier days keep the old rule (all habits). `scored(date)` gives the habits a day is scored on; Today's ring, Progress, streak and Trends use it. Plan marks focus habits with a "focus" chip.

**Repeat a week (3.3):** in the first 3 days of a calendar week, if the previous 7 days averaged under 60%, Today offers "Repeat last week" (asked once per week, at most 4 repeats). A repeat adds the week start to `plan.repeats`; `dayN(date)` subtracts 7 for each repeat on or before the date, so past days keep their numbers and the calendar (`calLen()`, `endDate()`) gets 7 days longer. Progress shows the repeated week; milestones (`MILE`) are keyed by date.

**Safety (3.3):** profile asks "Medicines for diabetes?" and, for women, "Pregnant or breastfeeding?"; age starts at 18. Notes (`safetyHTML`) on Today and Plan: diabetes medicines → talk to your doctor before changing diet or exercise, low-sugar signs (shaking, sweating, sudden hunger, confusion; MedlinePlus); HbA1c ≥ 6.5 or fasting glucose ≥ 126 without medicines → see your doctor; under 18 → made for adults. The two diabetes notes can be dismissed ("I've talked to my doctor", `plan.ack`). Pregnant or breastfeeding (women only) → the report-based plan pauses: only water, walk, sleep; note on Today, Plan and Results. Low eGFR or high creatinine (active) → the protein habit becomes "Protein as your doctor advises" with a note (`kidneySafe` in rules.js).

**Weight and waist (3.3):** logged from the + button or when the weekly weigh-in is ticked (`openBody`), saved in `body`; the latest weight updates `profile.weight`. Trends has a "Weight and waist" card (line graphs, table, waist target under 90 cm men / 80 cm women when sex is set).

**Weight goal (3.13):** Settings → Weight goal: lose, gain or keep, with a target (`profile.goal`, so the Firestore rules don't change; no habits change, so past days keep their plan). BMI uses the ICMR–NIN 2024 Asian cut-offs (18.5 to 23 healthy, 23 to 27.5 overweight, over 27.5 obesity); a lose target below a healthy weight for the height, or a gain target above it, is refused; lose and gain need height. Progress on Trends (and Today on weigh-in days or the day a weight is logged): start, target, kg lost or gained, kg left, bar, now = average of the last 3 weigh-ins since the goal began. Losing faster than 1 kg a week over 2 to 4 weeks warns (ICMR–NIN: "half a kilogram… per week is considered to be safe"); no change for 4 weeks points to plate, walk, fried food and sugar; diabetes medicines → talk to your doctor first. No speed advice for gaining (no checked source). "Weight loss you didn't plan" on Today and Plan when weight dropped 4.5 kg or 5% within a year without a lose goal (MedlinePlus 003107), dismissed with "I've talked to my doctor" (`plan.ack.wloss`) until a later weigh-in. Pregnant or breastfeeding: goals off. Never calories or diets.

**Reminders (3.3):** Settings → Reminders makes a calendar file (.ics) of the current phase's habits, one repeating event with an alarm per habit until the phase ends (weekday habits weekly); shared to the calendar app where possible (Samsung Calendar opens it), else downloaded. Also "Add to Google Calendar" links per habit. Real notifications come with the Android app.

**Plan follows results (rules.js):**
- Core habits always stay: water, walk, sleep, protein, plate, strength, screens, weigh-in.
- Conditional habits (`NEED`) stay only if a matching result is out of range, or untested: sun, meds, chai, millet, nuts, nofried, dinner.
- Extras added for problems: B12 food, No alcohol (days 1–21), Calcium at dinner (from day 8), Iron food (from day 8).
- History per marker: `active` (out of range), `maintain` (first normal after out of range → lighter version: sun 3 days a week, "maintenance dose as prescribed", B12 food 3 days a week), `resolved` (normal on two tests in a row → removed), `never`.
- Ranges: the lab's own range on the report always wins. Without one, the catalog default is used; for women (profile sex "f") HDL is low under 50 mg/dL (MSD Manual) and haemoglobin under 12 g/dL (WHO); for men or sex not set, 40 and 13. `ResetRules.setSex()` is called at the start of every `render()`.
- Newest result per test wins; a later report that skips a test keeps the earlier value. Two reports with the same test date: the one saved later (`added`) counts. Names with dotted letters ("S.G.P.T") are read as the plain abbreviation.
- Past days keep the plan they had: a day uses only reports whose `added` date (save day; falls back to test `date` for older reports) is on or before it, so a new report never re-scores history or breaks a streak.
- Plan and Today must show the same habits for today and every later day. There is a test for this (compare `habits(date)` with `ResetRules.phasePlan` filtered by weekday and extra day ranges, over all 84 days and several result sets, plus a report added mid-programme). Run it after any rules change.
- After a new report the 12 weeks continue (no restart); the plan updates from that day on.
- Chai with high sugar (HbA1c or fasting glucose out of range): half sugar days 1–3, a quarter days 4–6, none from day 7. Otherwise half in week 1, none from day 8.
- Report name matching (`keyFor`) ignores look-alike tests (MCH/MCHC, non-HDL, VLDL, TIBC, ionised calcium, urine creatinine, 1,25-dihydroxy vitamin D, ratios such as AST/ALT). If a report lists a test twice, the first value counts. Add new names to `tests/rules-check.js`.

**Retest intervals (checked against sources, Nov 2026)** are in `rules.js` → `RETEST` and `SRC`, shown with links in the app. Vitamin D ~3 months (AAFP/FPIN 2013), B12 2–3 months (GPnotebook), hs-CRP ~2 weeks (AHA/CDC), HbA1c prediabetes yearly (ADA), lipids ~3 months (ACC/AHA 2018), ALT 3–6 months (ACG 2017), Hb/iron ~4 weeks on iron (NHS), TSH 3 months to confirm (NICE NG145), kidney 3 months (KDIGO 2024). Diabetes-range HbA1c → "doctor sets the schedule". Always "or as your doctor advises".

**Units (3.12):** results are kept in the app's units (mg/dL, %, ng/mL, pg/mL, g/dL, µg/dL, mg/L). A result in another unit (glucose, cholesterol, HDL, LDL, triglycerides, calcium, phosphorus in mmol/L; HbA1c mmol/mol; vitamin D nmol/L; B12 pmol/L; creatinine, uric acid, iron µmol/L; haemoglobin g/L; CRP mg/dL) is converted with the lab's range when the report is saved, and reports saved earlier are converted when the app opens (`ResetRules.std` / `stdReport`, called in `shape()` and `latest()`); what the report said stays in `orig`, shown on the review screen ("The app uses …", range in the report's units) and in the result panel ("On your report: …"). A unit it doesn't know is never guessed: the value is kept and the review screen says "Unit not recognised. Check that this value is in …". Factors checked Dec 2026 against MedlinePlus (ency pages: blood sugar, triglycerides, calcium, creatinine, serum iron, 25-hydroxy vitamin D, haemoglobin, B12) and the MSD Manual (desirable lipid levels, dyslipidemia, gout, hypophosphatemia, type 1 diabetes: 7% = 53 mmol/mol). The duplicate check compares in the app's units. Add a new unit with a case in `tests/rules-check.js`.

**Compare reports (3.16):** what changed between two reports (default: your newest two, never mixing sample and own reports; pick any two). One rule, `ResetRules.verdict(a, b, days)`, used by the comparison, the "New report saved" banner, the result panel's trend line, the report Summary and Ask: the earlier value is checked against the later result's range (one yardstick, so a lab with a different range doesn't look like a change), and a change is named only when a result crosses its healthy range: back in range, now out of range, still out of range, in range both times. No checked source gives how big a smaller change must be to mean something (the EFLM biological variation database doesn't allow reuse without written permission; PubMed Central blocks automated visits), so smaller changes show the numbers only, never "improving" or "getting worse" (before 3.16 any change was called that). HbA1c retested within 8 weeks is "Too soon to judge" (MedlinePlus: it shows the past two to three months). A unit the app doesn't know is never compared. Pregnant or breastfeeding: numbers only. Context, never the cause: good plan days between the two tests and medicines started between them ("Ask your doctor how this affects these results."). No new data is stored.

**Report reading:** AI only extracts numbers; fixed rules decide everything else. Only extracted numbers are kept, never the file. The user reviews and can correct every value before saving. Duplicate check on save.

**Results tab** (was Health; element ids still `v-health`, `t-health`, `hBody`) is a live summary of the latest results in three sections: **Overview** (What changed banner after an upload, glance counts + next test chip, What to fix top 3, notes, big picture cause map, eat/avoid folded, "Questions for your doctor" folded with Share, link to Plan), **All results** (grouped Needs attention / Back in range / Normal, tap for the slide-up detail panel), **Tests** (When to test again, reports history with Summary and delete, Compare reports, upload card). The search bar at the top opens the Ask screen. After an upload, Results opens on Overview.

**Health search (decided: fixed answers now, AI later):** answers come from the user's latest results plus fixed text. "Do I have…" questions always show a note that one test can't confirm or rule out a condition; never yes/no on a condition. Medicine or dose questions → "ask your doctor", also when worded without "medicine" ("how much d3 should i take", "can i stop metformin", Hindi/Hinglish "kitni goli", "बंद कर दूं"; `dose` in `search.js`, unless the question is about tests). A test not in the reports → its healthy range and the test to ask for, "Ask your doctor whether you need it". After Stage 2, AI may answer only the questions the fixed answers can't match (`kind: "unknown"`).

**Languages (3.2: English and Hindi, whole app):** the app is written in English. When Hindi is on, `i18n.js` swaps every on-screen phrase that has an entry in `i18n-hi.js`; anything without one stays English. So **any new or changed English text on screen needs a matching Hindi entry** (same exact English, `{name}` for numbers, dates and names), then run `tests/i18n-check.js`. Text the app builds can also go through `T()` / `I18N.t()`. Dates use `toLocaleDateString(I18N.loc, …)`. Everything on screen is translated: navigation, Today, Plan, habits and report reasons, Results (test names, what each result means, causes, what can follow, what helps, eat/avoid, big picture, when to test again), result panel, report summary, upload and review, Ask answers, Trends sentences and tooltips, Settings, messages. Lists of known phrases ("A, B, C.") are translated part by part; general templates like `{a} to {b}` can catch more than intended, so prefer exact entries. Ask understands Hindi and Hinglish words (`MARKER`/`TOPICS` in `search.js`, Hindi letters kept, nukta ignored) and Hindi/Hinglish "do I have", medicine and "which tests" questions; add new words with a case in `tests/search-check.js`. Owner-chosen wording: "{n} मुख्य कारण लगभग हर बात को स्पष्ट कर देते हैं". Hindi medical terms follow the MSD Manual Consumer Version in Hindi (msdmanuals.com/hi, checked Nov 2026): धमनी for arteries (not नस), तंत्रिका for nerves, गठिया (गाउट) for gout, किडनी की पथरी, सांस लेने में तकलीफ़, अवशोषण, एनीमिया (खून की कमी), सूजन, इंसुलिन रेज़िस्टेंस, फ़ाइब्रोसिस / सिरोसिस, डिहाइड्रेशन, स्टेटिन, प्रतिरक्षा. English explanations for all 22 tests were checked (Nov 2026) against MedlinePlus Lab Tests (medlineplus.gov/lab-tests) and the MSD Manual Consumer Version in English: B12 "mainly" (not only) from animal foods, plus metformin and antacids as causes; prediabetes "lifestyle changes can delay or prevent it" (not "very reversible"); ferritin: removed "hair fall"; vitamin D effects; fatty liver; calcium. Not confirmed from a source that could be opened: "tea or coffee with meals" lowers iron absorption (widely accepted; the NIH fact sheet blocks automated access). New health text should be checked the same way. Source titles on citation links stay in English. Hindi is a draft: a native speaker should review it, especially health text, before a public release. Simple everyday Hindi; keep common words (वॉक, प्रोटीन, विटामिन D, HbA1c).

**Body map (3.5):** the owner first chose a 2D "glowing scan" (design canvas https://claude.ai/artifact/FXUQpGBVLzygbWnMKpzFRa), then asked for 3D like the "Body Atlas" prompt (Three.js + GSAP; it names no model). The app now shows a 3D see-through body (preview: https://claude.ai/artifact/9DSiKXz7rhkziTQBZhNrjY) made from BodyParts3D anatomy: skin, skeleton, heart, liver, pancreas, kidneys, lungs, arteries (red) and veins (blue) with moving pulses; the thyroid lobes and arm and leg vessels are drawn by hand. Organs keep natural colours; each system's glow, label dot and leader line show its results. Drag sideways to turn (a vertical swipe scrolls the page), tap an organ or label to fly to it, isolate organ, hide skin, whole body view. The canvas is dark in both themes. Credit "Anatomy: BodyParts3D (CC BY-SA)" on the 3D view and in Settings → Medical disclaimer and sources (the licence requires it). Phones without WebGL, or if the model fails to load, get the 2D drawing. GSAP is not used (own camera easing). Below is the shared behaviour, first written for the 2D map: a body on Results → Overview, after the glance counts. Seven organ systems (thyroid; heart and blood vessels; liver; blood sugar; kidneys; blood, iron and B12; bones and muscles) plus a "Whole body" button (hs-CRP, ESR). Each glows by its results: high red, low blue, in range or back in range green, not tested grey. Tap one for its results (rows open the result panel); untested systems say which tests to ask the doctor about. "Start guided tour" walks the tested systems head to toe (close-up, results, what it means, what helps, ask your doctor, sources) and ends with "Questions for your doctor" (fixed templates, shareable; never medicines or doses). 3.14: this is the only doctor-questions list: Results → Overview and each report's Summary show the same list (`ReportSummary.questions`), head to toe, without tests already in the reports. 3.15: the body map card has no "Questions for your doctor" button any more (Results shows the card instead; the tour still ends with the list; Today's visit card keeps its button). Read aloud uses the phone's own speech in the app's language. Labelled "Illustration, not a scan of you". Scan line, spin, heartbeat, breathing and pulses stop under reduced motion. No new data is stored.

**Doctor visit (3.6):** for users whose tests, medicines and advice come from a doctor. Typed in by hand for now (reading a prescription photo comes after Stage 2a). Saved inside `plan.doctor`, so the Firestore rules don't change; sync merges items by id (newer `upd` wins), the newer visit wins. Items are never deleted: Remove sets `removed` = today, and an item counts only from its `added` day, so past days keep their plan. **The doctor's word wins over the app's plan; the app never suggests or changes a medicine or dose.**
- Medicines: name, strength, how often with Indian shorthand (1-0-0 OD, 1-0-1 BD, 1-1-1 TDS, HS, weekly on a chosen day, SOS), before/after/with food, start date, number of days or "until your doctor stops it". Each dose is a habit at its meal (breakfast 8:15, lunch 13:00, dinner 20:30; before food −30 min, after +15; bedtime 22:30), chip "medicine", always a focus habit on top of the 3 to 5. SOS medicines are listed but not daily habits. While a course runs, "Supplements as prescribed" is hidden. Plan lists each course inside every phase it overlaps (meal times, weekday, start if mid-phase, "Until {last day}" or "Until your doctor stops it") and hides "Supplements as prescribed" there; Settings → Reminders adds each dose at its meal time until the last prescribed day (ongoing ones until the 12 weeks end), weekly ones on their weekday (`courses()`, `calMeds()`).
- Advice: less salt and no added sugar add habits (sugar also makes chai sugar-free); protein → "Protein as your doctor advises"; walk N minutes replaces the walk; no exercise for now removes walk and strength; own text at a chosen time. One of each kind at a time. Plan shows a "From your doctor" card and applies advice to the current and later phases; doctor habits show "From your doctor." instead of sources.
- 3.8: advice can last a number of days (`days`, from its `added` day; else "Until your doctor says"); own advice can be on chosen weekdays (`wds`). Food advice: less oil and fried food (replaces `nofried`), no alcohol (replaces `noalcohol`), more vegetables and fibre (replaces `plate`), foods to avoid / to eat (typed lists, habits at lunch / breakfast). Results → Overview shows "Your doctor says" above the app's eat / avoid. Plan applies advice as it stands on each phase's first coming day, marks changed habits "(Until …)" when the advice ends mid-phase, and lists "No exercise for now" and the doctor's tests in the phase their due date falls in (`phaseExtras`). Settings → Reminders follows the doctor's advice (ending with it) and adds each open test as an all-day event on its due date with alarms 3 days before and on the day (`calTests`).
- Tests the doctor asked for: catalog test (ticked off by itself when a report saved later has it) or another test (ticked by hand), due date. Shown on Results → Tests above the app's own schedule, and on Today when due within a week.
- Next visit: Today card in the 3 days before, with "Questions for your doctor" (body map) and the screen link.
- After an upload: "Did a doctor ask for these tests?" Yes opens the Add a visit form with that report ticked; asked once per report (`asked`).
- 3.9 visit records (`visits`): date, doctor's name, reason, note, and the reports the doctor looked at (a new visit ticks the reports dated after the visit before it). Medicines, advice and tests keep the visit they came from (`visit`; the form picks the latest visit in the last 60 days, or "No visit recorded"). Doctor visit shows the coming visit (reports to take, tests not done yet), then "Your visits" newest first: looked at, prescribed, advice, tests asked and the report that did each one (Summary buttons), plus "Earlier advice" for items without a visit. A report links back: "Seen at the visit on …" and "Follow-up to the visit on …: tests" in its Summary and on Results → Tests (`reportLinks`). The old single next-visit date still works and becomes a record when edited. Visits merge by id in sync.
- 3.10 edit: each medicine, advice and test has Edit (same form, filled in). A change to what is taken or done (meds: strength, how often, food, weekday, start, days; advice: kind, minutes, text, time, weekdays, days) ends the old item today (`removed`) and adds a new one from today, so past days keep the old version; a medicine keeps its start and course length, advice keeps its first day in `from` (advice `days` count from it), and today's ticks move to the new ids. Name, visit link and any test edit are corrected in place, as is anything added today (`saveEdit`).
- 3.11 (QA pass): a visit keeps what it prescribed after it changed or stopped, marked "Changed on" (`replacedBy`) / "Stopped on" / "Removed on" (items removed the day they were added are hidden as mistakes); an item whose visit was removed edits as "No visit recorded"; Trends names a medicine's earlier version "(Until …)"; the calendar file escapes backslashes too; sync keeps doctor fields it doesn't know (from newer versions); form Save buttons stay visible at the bottom. 3.12: a changed item records the one it replaced (`replaces`); if two phones change the same item on the same day before syncing, the merge keeps the change the old item points to and ends the other the day it began, so a medicine is never listed twice. Known, not fixed: a phone still running 3.8 or older that merges with the open page would drop `visits` (fixed from 3.9 on, the old copy updates on next open).

**Safety and tone:** general wellness, not diagnosis. Never suggest medicines or doses. Plain language, no emoji, keep "not medical advice" notes.

**Sources and disclaimer (3.4):** every habit (except supplements, which follow the user's prescription) and every test links to the guidance behind it: `REF`, `HABIT_REF`, `refsFor()`, `testRefs()` in `rules.js` (checked 23 Dec 2026). Main sources: ICMR–NIN Dietary Guidelines for Indians 2024 (plate half vegetables and fruit, protein, millets and whole grains, oil and fried food, sugar 20–25 g, about 2 L water, 6–8 h sleep, less screen time, waist over 90 cm men / 80 cm women, 30–60 min activity 5 days, strength 2+ days), WHO fact sheets (physical activity, healthy diet, alcohol) and the WHO 2024 haemoglobin cut-off guideline, MedlinePlus (lab test pages for all 22 tests; sleep, water, protein, vitamin D, B12, calcium, iron, HDL, triglycerides, cholesterol diet, diabetes and exercise), MSD Manual (metabolic syndrome HDL by sex, lipid levels). CDC and NIH ODS pages refuse automated access, so they are not linked. Plan shows "Source(s): …" under each habit; the result panel and report summary show the test's sources; Settings → "Medical disclaimer and sources" lists all of them (plus the retest `SRC`). Habit and reason wording was trimmed to what the sources say (water about 2 L, "regular walking helps lower blood sugar", no claims about late dinners). **Any new habit or health claim needs a checked source added to `REF`/`HABIT_REF`; `tests/safety-check.js` fails if a habit has none.** First-time notice (`#consent`): shown once per device until the user ticks "I have read this…" (`reset84agree` in localStorage, not synced); can be reread from Settings. It says: general wellness, not medical advice or diagnosis; doesn't replace your doctor; ask your doctor first if on diabetes/BP/heart medicines, pregnant, or with kidney/liver/heart disease; check values; adults only; emergency 112. Tests set `reset84agree` with `addInitScript`. Sources reduce risk but are not legal protection: before going public, have an Indian lawyer review the notice, a privacy policy, and whether medical-device software rules (CDSCO) apply.

**Design (3.0, "Night" look chosen on the design canvas https://claude.ai/artifact/6FgSUqBEddMLxt3VSKKqfN):** dark graphite with a lime accent (`--acc #c6f24e`, text on it `--acc-ink`; accent as text uses `--acc-fg`: lime in dark, olive `#4a6600` in light), Space Grotesk headings, Inter body. A matching light version exists. Theme setting in Settings, kept per device in `localStorage` `reset84theme` (not synced): `auto` (match phone, default), `time` (light 6:30 am to 6:30 pm), `dark`, `light`; re-checked every minute and on return to the app. Navigation: floating bar Today · Results · **+** · Progress · Plan. **+** opens quick add (upload report, start walk, watch steps, add water, ask). Progress has Days / Trends switch (Trends is `v-trends`). Settings opens from the profile button on Today (and the sync chip), with a back button. Today: week strip of the current plan week (tap a day to open it), "Next up" card, rings for habits / steps / water (water has −/+), still to do as cards, streak card. Status colours: low blue `--sky`, high `--bad`, back in range / OK green `--done`, caution amber `--sun`. Chart colours validated for colour-blind readers: light `#3a5a9c` / `#c8740f` / `#2f8a5b`, dark `#5a82e0` / `#d07a22` / `#36a56b` (tokens `--ch1 --ch2 --chg`). Every chart has a tooltip, a key for orange, and a table view.

## Related documents (owner's private Claude artifacts; ask the owner if you can't open them)

- Roadmap and open items (Claude Doc): https://claude.ai/artifact/9boCjr8UVbqqUaQkzCMwiq
- Today screen design options; option A was chosen (design canvas): https://claude.ai/artifact/FWssz4vkqHy6usY2nmChyu
- History: the app was built in one long claude.ai chat (13 Nov 2026) in the owner's "Personal" project. This file replaces that chat as the source of truth.

## Status and next steps

Done (on the branch, not released): Compare reports, one rule for what counts as a change (3.16). Done: body map Questions button removed (3.15); one "Questions for your doctor" list (3.14); weight goal (3.13); results in other units converted, gap tests and their fixes (3.12); QA pass fixes for Doctor visit, automatic GitHub test runs and test register (3.11); Edit medicines, advice and tests, past days keep the old version (3.10); Doctor visit records linking reports, prescriptions and follow-up tests to each visit (3.9); Doctor visit: medicines, doctor's advice, tests the doctor asked for, next visit (3.6), medicines in Plan and calendar reminders until their end date (3.7), doctor's tests in Plan and calendar, timed advice, food advice (3.8); 3D body map with guided tour and doctor questions (3.5); sources for every habit and test, medical disclaimer, first-time notice (3.4); safety notes, focus habits, repeat week, weight and waist, calendar reminders (3.3), Health tab search (2.3), Stage 1 report upload in test mode, summaries, personalised plan, maintenance step, retest schedule, Trends graphs, step counting during walks, daily steps from watch, profile, sync.

**Before going public (owner asked to be reminded, Nov 2026):**
- Privacy law: India's DPDP Act 2023 treats health data as sensitive personal data. Needs a clear consent step, a privacy policy, and an in-app "Delete my account and data" (Google Play requires account deletion too).
- Share with your doctor: a one-page PDF of results, trends and habits followed, to take to an appointment.

Open (owner decides order):
1. **Stage 2 (owner decided, 23 Dec 2026: two parts).**
   a. **Real report reading:** a Firebase Cloud Function (Blaze plan is on) that sends the trimmed PDF text or photo to Claude and returns `{date, lab, tests:[{name, value, unit, low, high}]}`; the Anthropic API key goes in Firebase Secret Manager, never in the repo or chat. Then set `READER_MODE = "live"` in `health.js`. Owner still needs to add API credit.
   b. **Android app with Health Connect** (was "Option B"): wrap the app with Capacitor + `@capgo/capacitor-health` to read steps, distance, active calories and heart rate (Galaxy Watch via Samsung Health). Exact steps for Start walk even with the screen off. Build the APK with GitHub Actions (this environment can't download the Android SDK). This replaces the PWABuilder route for the Play Store.
2. (Decided in 2.2, see Product rules: chai taper, continue after a new report, past days keep their plan.) Idea for later: when day 84 has passed, offer "Start a new 12 weeks".
3. Public readiness: first-launch disclaimer, privacy policy page, Play Console health/data-safety declarations, 12 testers for 14 days.
4. Roadmap (after the base app is final): doctor's prescriptions in the plan (done as Doctor visit); repeat-test comparison report (done in 3.16; a source for meaningful changes per test would let it say more).
