# Release notes

What changed in each version of 12-Week Reset, newest first. The version shows in Plan → Settings.

## Going back to a version

Every version below is one saved point in the code history. To go back, ask Claude to "restore version 3.24": it restores that version's files as a new change, so newer work stays in the history and can come back. Phone data is not touched. (Versions before 1.4 had no version number.)

<details><summary>Version and its saved point</summary>

| Version | Saved point (commit) | Date |
|---|---|---|
| 3.57 | `5d73d3e` | 31 Dec 2026 |
| 3.56 | `7f72edf` | 31 Dec 2026 |
| 3.55 | `353cb0e` | 30 Dec 2026 |
| 3.54 | `3ff198f` | 30 Dec 2026 |
| 3.53 | `5f9ad3b` | 29 Dec 2026 |
| 3.52 | `0e210bd` | 29 Dec 2026 |
| 3.51 | `f09b15a` | 29 Dec 2026 |
| 3.50 | `15ffb75` | 28 Dec 2026 |
| 3.49 | `a66003c` | 28 Dec 2026 |
| 3.48 | `d6165af` | 28 Dec 2026 |
| 3.47 | `f4b2e1a` | 28 Dec 2026 |
| 3.46 | `f3b79bc` | 28 Dec 2026 |
| 3.45 | `b3643f4` | 28 Dec 2026 |
| 3.44 | `d278f33` | 28 Dec 2026 |
| 3.43 | `408b8e4` | 28 Dec 2026 |
| 3.42 | `4aacea4` | 28 Dec 2026 |
| 3.41 | `2d8cd3e` | 28 Dec 2026 |
| 3.40 | `db4de44` | 2026-12-28 |
| 3.39 | `cde9ec8` | 2026-12-27 |
| 3.38 | `586f5bd` | 2026-12-27 |
| 3.37 | `4d000b8` | 2026-12-27 |
| 3.36 | `27f0684` | 2026-12-26 |
| 3.35 | `d5a8a22` | 2026-12-26 |
| 3.34 | `9732bbc` | 2026-12-26 |
| 3.33 | `b2a0550` | 2026-12-26 |
| 3.32 | `e2bb955` | 2026-12-26 |
| 3.31 | `502b2da` | 2026-12-26 |
| 3.30 | `dc5c459` | 2026-12-26 |
| 3.29 | `d62716b` | 2026-12-26 |
| 3.28 | `682790a` | 2026-12-26 |
| 3.27 | `34c0f5c` | 2026-12-26 |
| 3.26 | `b46883e` | 2026-12-25 |
| 3.25 | `f7206b5` | 2026-12-25 |
| 3.24 | `39d6e5d` | 2026-12-25 |
| 3.23 | `d0bc001` | 2026-12-25 |
| 3.22 | `37375a7` | 2026-12-25 |
| 3.21 | `f1208f4` | 2026-12-24 |
| 3.20 | `8bf72ad` | 2026-12-24 |
| 3.19 | `65f9ece` | 2026-12-24 |
| 3.18 | `c10f1f6` | 2026-12-24 |
| 3.17 | `f78feec` | 2026-12-24 |
| 3.16 | `969fc61` | 2026-12-24 |
| 3.15 | `fab6d12` | 2026-12-24 |
| 3.14 | `958e1b3` | 2026-12-24 |
| 3.13 | `ce560ca` | 2026-12-24 |
| 3.12 | `8bdd3fb` | 2026-12-24 |
| 3.11 | `57ea814` | 2026-12-23 |
| 3.10 | `b5abf06` | 2026-12-23 |
| 3.9 | `42845d1` | 2026-12-23 |
| 3.8 | `1319dc8` | 2026-12-23 |
| 3.7 | `f4f6d80` | 2026-12-23 |
| 3.6 | `a6c847b` | 2026-12-23 |
| 3.5 | `022e832` | 2026-12-23 |
| 3.4 | `6b181a6` | 2026-12-23 |
| 3.3 | `853afb3` | 2026-11-14 |
| 3.2 | `af8e4e9` | 2026-11-14 |
| 3.1 | `fad45a5` | 2026-11-14 |
| 3.0 | `9d73e8c` | 2026-11-14 |
| 2.3 | `5eceb56` | 2026-11-14 |
| 2.2 | `2749482` | 2026-11-13 |
| 2.1 | `b917888` | 2026-11-13 |
| 2.0 | `21a38b1` | 2026-11-13 |
| 1.9 | `981069c` | 2026-11-13 |
| 1.8 | `94876c4` | 2026-11-13 |
| 1.7 | `fa6d2e8` | 2026-11-13 |
| 1.6 | `0141de1` | 2026-11-13 |
| 1.5 | `4e56d56` | 2026-11-13 |
| 1.4 | `a62486e` | 2026-11-13 |

</details>

## 3.57 · 31 Dec 2026

- MPV (platelet size) is now a tracked test: judged by the lab's range on both sides, with what a high or low result may mean (MedlinePlus) and "ask your doctor". No habits change.
- Under "Also on your report", % microcytes, % macrocytes, % hypochromic, the micro/hypo ratio and NRBC now have a short line on what they measure, with an MSD Manual link. Results with no checked source (LUC, HDW, CH, CHCM, PDW, PCT) stay as before.

## 3.56 · 31 Dec 2026

- Tests that look like haemoglobin on some blood count machines (HDW, "Corpuscular Haemoglobin", CHCM) are no longer read as haemoglobin; they are kept under "Also on your report".
- A range given by age ("<50 year: 19-44", ">50 year: 18-55") is now used for your age (from the report, else your profile). Ranges for children, newborns or pregnancy are still never used.
- A decimal printed with a space ("3 .2") is read as 3.2, and the patient's name no longer picks up a word from the next column ("Order").

## 3.55 · 30 Dec 2026

- When a report prints no normal range, more tests now use a range from a checked source instead of showing "No range on your report".
- Absolute counts of white cells (MSD Manual): basophils 0 to 0.3, eosinophils 0.1 to 0.5, monocytes 0.2 to 0.6 thousand/µL. Neutrophils and lymphocytes: under 1.5 is low; above it the app doesn't judge, since the source gives no upper limit.
- Testosterone by your sex and age, and FSH, LH and estradiol for men (MedlinePlus). Women's FSH, LH and estradiol still use the report's range, since they change with the cycle and menopause.
- The report's own range still wins. No habits change.

## 3.54 · 30 Dec 2026

- The review now says how its count is made up, e.g. "32 results the app tracks: 31 with a range, 1 with no range on your report", so it matches the boxes on Results.
- Under the boxes, the note about results with no range names them (e.g. "RDW"); tap the name to open them in All results.
- Each report's Summary names them too.

## 3.53 · 29 Dec 2026

- A result in a unit the app doesn't know now counts the same on every screen: Your reports said "All in range" where Overview said "1 needs attention".
- Such a result is judged only by the range printed beside it on the report. With no range there, it goes under "No range on your report" instead of being compared with the app's own range (a different unit).
- For the plan it counts as not tested, so it never switches a habit off.

## 3.52 · 29 Dec 2026
- Sample reports no longer count once you have your own report: Results, Today, Plan and Ask use only your own reports. The samples stay listed, marked "Not counted". Days before your own report keep the plan they had.
- A result that comes from an older report than your newest says so: "From your report of …".
- Each report's Summary now uses the same boxes as Overview (need attention, back in range, normal), and both show a small line under a box: how many are high and low, and how many are near the limit.

## 3.51 · 29 Dec 2026
- Each report now keeps the patient's name (read from the report, and you can correct it) and the file's name. Both show under the report's date in Your reports, in its Summary, on Compare, and in the Results header.
- If a new report names someone other than your earlier reports, the app asks before saving it, because someone else's results would change your plan.
- Reports saved before keep showing date and lab only.

## 3.50 · 28 Dec 2026
- Results → Overview shows only what needs attention: a "Needs attention" list of the high and low results, with "See all … results" to open All results.
- The counts on Overview match All results, with a note for results that have no range on the report.
- Body map: tapping an organ no longer lists results. It shows the organ's name and "Explain …", which starts the guided tour there. The lists and filter from 3.48 and 3.49 are gone.

## 3.49 · 28 Dec 2026
- Body map: a result with no range on your report is now counted on its own ("3 to look at, 7 in range, 1 with no range"). Before, it was counted as in range.
- "See all … in All results" now opens All results showing only that organ's results, with a "Show all results" button. Switching tabs shows everything again.

## 3.48 · 28 Dec 2026
- Results → Overview, body map: tapping an organ now shows a short line ("2 to look at, 16 in range"), only the results that are high or low, and a "See all … in All results" button. Before, it listed every result again (up to 25 for blood). The guided tour is unchanged.

## 3.47 · 28 Dec 2026
- Chai and "No alcohol" no longer share the food icon on Today: chai has a tea cup, no alcohol (also the doctor's) a crossed-out glass. Both keep the food colour; other food habits keep the bowl.

## 3.46 · 28 Dec 2026
- Sources: Indian ones come first (ICMR treatment guides for diabetes, hypothyroidism and kidney disease, ICMR–NIN 2024), then WHO and the MSD Manual. MedlinePlus links say "(US source)".
- Haemoglobin, creatinine and blood sugar are now judged on both sides of the lab's range: haemoglobin 18 with a range of 13–17 shows High (it showed OK before). A high haemoglobin or a low creatinine or sugar has its own explanation and changes no habit.
- HbA1c and fasting sugar: when your lab's range goes above ICMR's prediabetes cut-off (5.7%, 100 mg/dL), the app tells you, and a result in ICMR's prediabetes range shows "ICMR: prediabetes range". The lab's range still decides OK, high or low.
- Absolute neutrophil, lymphocyte, monocyte, eosinophil and basophil counts are now tracked tests with explanations.
- Results the app doesn't explain yet have a "Look it up" link (MSD Manual; only the test name is sent, when you tap it).
- Food lists are backed by checked sources (ICMR–NIN 2024 first); new lists for low folate, potassium and magnesium; lines no source backed were removed.

## 3.45 · 28 Dec 2026
- One report can now be up to 12 photos or screenshots (was 4). If you pick more, the first 12 are read and the app says so.
- Photos are read one at a time, like a scanned PDF, so a long report doesn't fill the phone's memory. "See your photo" shows every page.
- "Get a better read" still sends at most 4 pictures, only the pages where results were found, so its cost per report is unchanged.

## 3.44 · 28 Dec 2026
- Settings has a "Start fresh on this phone" button, for testing. It asks first ("Keep my data" or "Erase everything"), then removes everything the app keeps on this phone, signs you out and reopens like a new install. A copy backed up to your Google account stays and comes back if you sign in again.
- The live app and the preview copy erase only their own data. This card is temporary and comes out before the app goes public.

## 3.43 · 28 Dec 2026
- No change you can see. A test of the 3D body with reduced motion failed once on GitHub's slower machines and passed when run again. It now waits until the 3D view has drawn before comparing pictures, also checks the camera's angle, and says clearly if a machine can't show 3D.

## 3.42 · 28 Dec 2026
- 18 more tests are read and explained: heart extras (Lp(a), ApoB, homocysteine, CK, LDH), hormones (testosterone, FSH, LH, estradiol, prolactin, cortisol, PTH), pancreas (amylase, lipase) and clotting (PT, INR, APTT, fibrinogen). Ranges and sources from MedlinePlus; shown on Results, the body map, Compare and Ask, in Hindi too. They don't change your habits.
- Tests whose normal level depends on age, sex, the cycle or the time of day (testosterone, FSH, LH, estradiol, cortisol), homocysteine and CK are judged only by the range on the report.
- Look-alikes are kept apart: CK-MB, free testosterone, the PT control and similar lines go under "Also on your report".
- INR and PT explain that warfarin keeps them higher on purpose and say not to change a blood thinner on your own. Ask understands "clotting" and "pancreas".

## 3.41 · 28 Dec 2026
- The urine routine test is read and explained: colour, appearance, specific gravity, pH, protein, sugar, ketones, blood, bilirubin, urobilinogen, nitrite, leukocyte esterase, pus cells, red cells, epithelial cells, casts, crystals, bacteria, yeast and mucus. Word results ("Negative", "Nil", "Trace", "1+") and counts ("2-4 /hpf") are kept as printed.
- Each result is judged by the lab's range first, then MedlinePlus; a finding says what it may mean and to ask your doctor. Colour and appearance are shown without a judgment. No habits change.
- Shown on Results → All results ("Urine test"), each report's Summary, the review before saving (correct or remove), and Ask ("pus cells in urine", "पेशाब की जांच"). A report with only a urine test can be saved. In Hindi too.
- Urine rows kept as other results in 3.39–3.40 (pH, specific gravity, pus cells) now show under the urine test. Fixed: "WBC No abnormal cells seen" (a blood smear) is not read as a result.

## 3.40 · 28 Dec 2026
- 18 more tests are read and explained: thyroid (free T4, free T3, total T3 and T4, anti-TPO), iron studies (TIBC, transferrin saturation, UIBC), salts (sodium, potassium, chloride, bicarbonate, magnesium), sugar after a meal, random sugar, fasting insulin, C-peptide and folate. Ranges from MedlinePlus; they show on Results, the body map, Compare and Ask, in Hindi too. They don't change your habits.
- Tests without a checked range of their own (total T4, anti-TPO, UIBC, sugar after a meal, random sugar, insulin) are judged only by the range on the report.
- Fixed: a test name with the lab's method in brackets ("Haemoglobin (Sodium lauryl sulphate)") was read as sodium.
- Ask understands "electrolytes", "PP sugar" and "folic acid"; a T3 or T4 question also shows your TSH.

## 3.39 · 27 Dec 2026
- The app now reads and explains 23 more tests: the full blood count (red and white cells, platelets, haematocrit, MCV, MCH, MCHC, RDW and the white cell types), liver tests (bilirubin, ALP, total protein, albumin, globulin, A/G ratio) and kidney tests (urea, BUN). Healthy ranges from MedlinePlus, for men and women where they differ; they show on Results, the body map, Compare, Ask and the report summary, in Hindi too. They don't change your habits.
- A test with no range on the report and none the app has checked (urea, RDW, globulin, A/G ratio, indirect bilirubin) is never called normal: it goes under "No range on your report".
- Nothing on a report is thrown away: other results (MPV, absolute counts, urine pH, Free T3…) are kept under "Also on your report", judged by the range printed on the report, and join the full analysis once the app learns the test.
- Units Indian labs use (lakhs/cumm, cells/cumm, 10e3/µL, gm%) are understood, and a range like "7.5 - 11.5" is no longer read as the test date.

## 3.38 · 27 Dec 2026

Reading fixes, from 10 real reports (built as a preview, merged by the owner).
- Fasting sugar is read under more names ("Fasting Plasma Glucose", "BSF"); a page with only one result is read too, so TSH, vitamin D, ESR and fasting sugar are no longer missed.
- "180 Borderline : 200 - 239" keeps 180 and never uses the Borderline band as the healthy range.
- Ranges in brackets, on the line above or below, and for men and women (from your profile) are read; ranges for children or pregnancy never are.
- Plain CRP is no longer saved as hs-CRP. A half-read unit keeps the number and asks you to check it.
- Scanned PDFs: up to 12 pages are read (was 4). Dates like "Sep 16, 2023" are found; "Lab No" lines are never the lab's name.
- A report for someone under 18 says the app is made for adults: ask the child's doctor.

## 3.37 · 27 Dec 2026

- **What to eat:** a result that is low or high now shows "What to eat" and "Cut down" in its panel, with the source (MedlinePlus or ICMR–NIN) and a note where food alone isn't enough (vitamin D) or plant foods lack it (B12).
- **Ask answers food questions** in English, Hinglish and Hindi ("what should I eat for low vitamin D", "kya khaye", "क्या खाएं"); "what should I eat" lists foods for the results out of range. Medicine questions still go to your doctor.
- Vitamin D foods now match MedlinePlus (salmon, mackerel, tuna; mushrooms).
- Tests: five walk checks no longer fail on Sundays (from day 22 Sunday is the rest day).

## 3.36 · 26 Dec 2026

- **Week strip on Today:** each square now shows the real date (like a calendar), with the plan day in small text under it ("Day 2"). Before, the square showed only the plan day, which looked like a date.

## 3.35 · 26 Dec 2026

- **Start card:** right after you save your first report (or the first time you open Today in days 1 to 7), a yellow card says "Your 12 weeks start today", with your step goal and today's first 3 focus habits, and See Plan. Once per phone; not for later reports or the sample reports.

## 3.34 · 26 Dec 2026

- **Start date:** can't be earlier than the day you saved your first own report (with no report, not in the past). Settings says the earliest date; an earlier one is refused with a message. A start already set earlier is kept. (Found by the owner's test: moving the start back and filling in past days.)
- **Milestones:** a streak that jumps past 7, 21 or 42 (filling in a missed day) still celebrates, when you come back to today. The new-phase card shows the first time the app is open in that phase, on any day, once. A broken streak doesn't celebrate.

## 3.33 · 26 Dec 2026

- **Rewards when you tick:** a small burst in the habit's colour where you tapped and a short buzz; reaching 70% of today's focus habits shows "Good day" once, the habits ring glows and the phone buzzes twice. Days in the week strip fill part of the way as habits are done.
- **Milestones:** a card at 7, 21 and 42 good days in a row (the streak bar sweeps to its new mark), and on the first days of a new phase ("Build has started", with the new step goal and habits, and See Plan). Each shows once.
- **Settings → Buzz** (On / Off), kept on this phone. Everything stops moving when the phone asks for less motion; the cards still show.

## 3.32 · 26 Dec 2026

- **Easy start is sunny yellow** (was teal) in the Progress grid, phase card, colour key and the start of the streak bar (now yellow, lime, then orange). Day numbers stay readable on every shade.

## 3.31 · 26 Dec 2026

- **Progress shows how much you did each day:** each day's square has one of 5 shades by the share of that day's habits done (1 of 5 is faint, 3 of 5 is stronger, all is the full phase colour); before, 1 and 3 of 5 looked the same.
- One key ("None … All habits done", plus Blood test due) instead of two; the day number is readable on every shade, light and dark.

## 3.30 · 26 Dec 2026

- **Phase cards on Progress:** four cards at the top (Easy start, Build, Strengthen, Lifestyle) with their colours; the phase you're in is highlighted; tap one to jump to its weeks. The "Less … More habits done" key uses your phase's colour.
- **Fewer line breaks:** on Next up, "Your report" sits above its sentence so the sentence uses the full width; the Results tiles keep "need attention" on one line, also with larger text on Samsung phones; "1 day left in phase" instead of "1 days".

## 3.29 · 26 Dec 2026

- **Colour by habit:** each kind of habit on Today has its own colour and icon (water, move, sleep, sun, food, medicine, weigh-in); a ticked habit's box pops and its row is tinted. Results opens with three tiles; high and low results are tinted with an up or down arrow.
- **Living Today:** the Next up card is warm in the morning, green in the afternoon, deep blue at night; the rings sweep and the water ring fills; good days glow in the week strip.
- **Progress:** each phase has its own colour in the 84-day grid, with a "Less … More habits done" key; the streak card has a bar that grows and warms up.
- Nothing new is stored; scoring is unchanged. Animations stop when the phone asks for less motion.

## 3.28 · 26 Dec 2026

- **This week's focus (Today):** one card names the habit your report asks for most, with the reason, and how many days you did it this week. Not shown without a report, on other days, or while pregnant or breastfeeding.
- **Ask:** the example questions start with your own results out of range ("Why is my Vitamin D low?"); each gets a real answer, in English and Hindi.
- **Results → Tests:** your reports are a timeline with doctor visits in between; each report says how many results need attention. Tick boxes, Compare, Summary and delete are unchanged.
- Nothing new is stored; nothing leaves the phone.

## 3.27 · 26 Dec 2026
- Results → All results: each result's bar now shows low (blue), healthy (green) and high (red), with a round dot for your value, and the healthy range in words ("Healthy under 100 mg/dL").
- A test on 2 or more of your reports shows a small line of its earlier values and "3 reports". Numbers only: it never says better or worse. Sample reports, results in a unit the app doesn't know, and a second report on the same date are left out.
- A new phone with no reports now starts with "Start with your blood report" after the first-time notice: add your report, try a sample, or start with basic habits. Once per phone; existing users and phones with synced reports skip it.
- Built as a preview, merged by the owner.

## 3.26 · 25 Dec 2026
- Upload now reads photos, screenshots and PDFs of your report on the phone itself. Nothing is sent anywhere. Pick up to 4 photos or screenshots of one report; they become one report.
- The review fills in the test date and lab, and marks any value the phone wasn't sure of: "Check this value". "See your photo" lets you compare.
- A poor photo says "Some results need a closer look": check them yourself or tap "Get a better read". A picture with no report says "No results found", with tips for a clearer photo.
- "Get a better read" sends the pictures to Claude (by Anthropic) through the app's own server, only after sign-in and a one-time notice; only the numbers come back, at most 10 pictures a day. It says "Not set up yet" until the owner switches the server on (steps in functions/README.md).
- The reader (about 7 MB) downloads the first time a photo is read, then works offline.
- Upload wording now says "PDF, photo or screenshot. Up to 4 pages."

## 3.25 · 25 Dec 2026
- New Weight progress page (+ → Weight and waist, or from the Weight goal and Weight and waist cards):
  - a summary table: start, now, target, lost or gained so far, left, pace over the last 4 weeks and BMI (with a keep goal: the weight to keep and the difference; with no goal: latest, first entry and change);
  - add an entry for any day, including a weigh-in you forgot, and edit or delete any entry (Delete asks first);
  - every entry in a list, newest first, with the change from the weigh-in before.
- During pregnancy or breastfeeding the page shows the weights only, with no BMI or goal.
- Fixed: a weight cleared on one phone could stop the Trends weight card working on the other. A deleted entry now stays deleted after a sync.

## 3.24 · 25 Dec 2026
- New Medicines page (+ → Medicines, or Doctor visit → Search medicine) with two parts:
  - My medicines: your prescribed medicines in one place, with what's in each, the same-salt warning and Jan Aushadhi prices. Add, edit and remove work as in Doctor visit.
  - Search medicine: type a salt ("metformin 500") or a brand you've added, and see the Jan Aushadhi medicines with exactly that salt and strength, marked same type or different type (slow release), cheapest per tablet first, next to your own strip price. Only Indian prices: Jan Aushadhi MRPs and your own strips; other brands aren't in the app yet.
- Thyroid tablets, phenytoin and digoxin still show only "Ask your doctor before changing the brand".
- Fixed: aspirin sold as "Acetylsalicylic Acid (Aspirin)" now matches aspirin.

## 3.23 · 25 Dec 2026
- Doctor visit → each medicine can now have "What's in it" (the salt and strength printed on the strip, for example "Metformin 500 mg SR"), the price on the strip and the number of tablets in it. All three are optional.
- The app then shows what the medicine contains, and warns when two of your medicines contain the same salt ("Ask your doctor whether you should take both").
- It also shows the Jan Aushadhi medicine with exactly the same salts, strength and type (slow release stays slow release), its price, and about what your course costs there and with your brand. Prices are the official Jan Aushadhi MRPs as of 24 Dec 2026; links to the price list and the Kendra finder.
- Thyroid tablets (levothyroxine), phenytoin and digoxin never show another brand: "Ask your doctor before changing the brand". Always ask your doctor or pharmacist before you switch; your plan and reminders don't change.

## 3.22 · 25 Dec 2026
- Behind the scenes: the app now leaves a separate preview copy (ankushrai19.github.io/reset-app/preview/, used to try new features before they reach the app) alone, so opening a preview never changes the app's offline copy or its data. Nothing changes on screen.

## 3.21 · 24 Dec 2026
- Compare is easier to find: after you save a report, the "New report saved" message has a Compare button, and Results → Overview keeps a "Your last two reports" card with what changed and a Compare button, also after you close the message or open the app again.

## 3.20 · 24 Dec 2026
- Updates now reach you even if the app stays open in the background: it looks for a new version whenever you come back to it (and every hour), and updates once you're not in the middle of something (a walk timer, an open screen, typing). It then says "Updated to version …". Before, a new version could show up only after Android restarted the app, which is why Compare sometimes didn't appear.

## 3.19 · 24 Dec 2026
- Compare reports: tick the reports you want on Results → Tests (your newest two are ticked to start) and tap Compare. Pick 2 to 4 reports; with 3 or 4 you see a column per report date, so you can follow a result over time. Ticking is instant. "Change reports" takes you back to the tick boxes.
- Fixed: with one report of your own and the sample reports, Compare compared the two samples and left your report out.

## 3.18 · 24 Dec 2026
- Compare reports: Share now sends a picture of the comparison as a table (test, earlier to later, what changed, with the notes and plan changes), so it looks the same in WhatsApp as in the app. In English or Hindi, always on a white background. Phones that can't share pictures get tidier text, one line per test.

## 3.17 · 24 Dec 2026
- A habit a new report adds in the middle of the 12 weeks now starts easy for its first week: 10 minutes of sun, and chai sugar cut down over a week (half, a quarter, then none). The 12 weeks carry on; nothing restarts. Plan shows the easy start.
- Compare reports now says what happens next when the later report is your newest: what changed in your plan (added, lighter, back to full, left out), when to test each changed result again, and, for a result out of range on 2 or more tests in a row, to ask your doctor what it means (MedlinePlus).

## 3.16 · 24 Dec 2026
- New **Compare reports** (Results → Tests, or "Compare with your earlier report" after an upload): each test's before and after, the change, and whether it came back into range, left it, stayed out or stayed in. Pick any two reports; Share sends it to your doctor.
- Fair comparisons: different lab ranges are checked on one yardstick, HbA1c retested within 8 weeks is "Too soon to judge", unknown units are never compared, sample reports never mix with yours, numbers only while pregnant or breastfeeding.
- Shows the plan days you kept and any medicine started between the two tests, as context only.
- Small changes are no longer called "improving" or "getting worse" anywhere (banner, result panel, report summary, Ask); only crossing the healthy range counts.
- Fixed: some Hindi doctor questions (Free T3 and T4) stayed in English.

## 3.15 · 24 Dec 2026
- Results shows "Questions for your doctor" once: the body map card no longer has its own Questions button, since the card further down shows the same list with Share. The guided tour still ends with the questions.

## 3.14 · 24 Dec 2026
- One list of **Questions for your doctor** everywhere: Results → Overview, each report's Summary, the body map and its guided tour. It replaces "Tests to ask your doctor about".
- The list no longer suggests a test you already have on your reports (for example HbA1c or Ferritin).
- New **Share list** button on Results, to send the questions before an appointment.
- The questions go head to toe in every place, so the list reads the same wherever you open it.

## 3.13 · 24 Dec 2026
- New: **weight goal** in Settings. Choose lose, gain or keep your weight, with a target. The app only accepts a target within a healthy weight for your height (BMI 18.5 to 23 for Indians, ICMR–NIN).
- Trends shows your progress: start, kg lost or gained, kg left, and your BMI. Today shows it on weigh-in days.
- Losing faster than about 1 kg a week shows a gentle warning (about half a kilogram a week is safe). No change for 4 weeks points to the habits that help most.
- If you lose 4.5 kg or 5% of your weight in a year without a goal to lose it, Today suggests seeing your doctor (MedlinePlus).
- Off during pregnancy and breastfeeding. No calories or diets; your doctor's target comes first.

## 3.12 · 24 Dec 2026
- Results in other units are now read correctly. A report that gives glucose, cholesterol, HbA1c, vitamin D, B12, creatinine, haemoglobin and others in units like mmol/L, mmol/mol, nmol/L, µmol/L or g/L is converted to the app's units, with the lab's own range. Before, 7.5 mmol/L glucose could look normal.
- Reports you saved earlier are fixed when the app opens. Nothing to re-upload.
- The review screen still shows what is printed on your report and adds "The app uses …". The result panel shows "On your report: …".
- A unit the app doesn't know is never guessed: the review screen asks you to check the value.
- Fixes: "S.G.P.T" style names are recognised; with two reports from the same test date, the one saved later counts; medicine and dose questions in Ask ("how much d3 should i take", "can i stop metformin", "kitni goli") always say "ask your doctor"; a medicine edited on two phones on the same day is no longer listed twice after sync.

## 3.11 · 23 Dec 2026
Fixes from a QA pass on Doctor visit:
- A visit keeps what it prescribed even after the doctor changes it later: "(Changed on …)" or "(Stopped on …)".
- Editing an item whose visit was removed no longer moves it to another visit.
- Trends shows a medicine's earlier dose as "(Until …)" instead of two rows with the same name.
- Calendar reminders handle a backslash in your own text.
- Sync keeps doctor data from newer app versions.
- Save and Cancel stay visible at the bottom of long forms.

Also new: every change is tested automatically on GitHub, and the test register (all test cases and their status) is at /reset-app/tests.html.

## 3.10 · 23 Dec 2026
- Doctor visit: every medicine, piece of advice and test has an **Edit** button. The form opens filled in.
- Changing what you take or do (dose, timing, food, number of days, reminder time) counts from today. Past days and your streak keep the old version. A medicine keeps its start date and course length, and today's tick moves to the edited medicine.
- Fixing a spelling, the visit an item belongs to, or a test's due date simply corrects it.

## 3.9 · 23 Dec 2026
- Visit records: each doctor visit keeps its date, the doctor's name, the reason, a note and the reports the doctor looked at.
- Medicines, advice and tests are linked to the visit they came from.
- Each visit shows the follow-up report that did the tests the doctor asked for. Each report shows "Seen at the visit on …" or "Follow-up to the visit on …".
- Before an appointment, Today lists the reports to take along.
- After an upload, "Yes, a doctor asked" opens a new visit with that report ticked.

## 3.8 · 23 Dec 2026
- Tests your doctor asked for appear in Plan, in the phase they're due, and in calendar reminders (3 days before and on the day).
- Advice can last a set number of days; your own advice can be on chosen weekdays.
- Food advice: less oil and fried food, no alcohol, more vegetables and fibre, foods to avoid and foods to eat. Results → Overview shows "Your doctor says" above the app's own lists.
- Calendar reminders follow the doctor's advice.

## 3.7 · 23 Dec 2026
- Medicines appear in each Plan phase they run in, with meal times and "Until …".
- Calendar reminders include each dose at its meal time until the last prescribed day.

## 3.6 · 23 Dec 2026
- New **Doctor visit** screen (from +, Results, Plan, Today) for what your doctor told you.
- Medicines with Indian prescription shorthand (1-0-1 BD, HS, weekly, SOS), before or after food, for a number of days. Each dose is a habit at its meal.
- Doctor's advice changes your habits: less salt, no added sugar, protein as advised, walk minutes, no exercise for now, or your own.
- Tests your doctor asked for, ticked off by themselves when a report has them. Next visit card on Today.
- The doctor's word always wins over the app's plan. The app never suggests or changes a medicine or dose.

## 3.5 · 23 Dec 2026
- 3D body map on Results → Overview: organs glow by your results (high red, low blue, normal green, not tested grey).
- Tap an organ for its results, guided tour head to toe, questions for your doctor, read aloud.
- Phones without 3D support get a 2D drawing. Anatomy: BodyParts3D (CC BY-SA).

## 3.4 · 23 Dec 2026
- Every habit and test links to the guidance behind it (ICMR–NIN, WHO, MedlinePlus, MSD Manual).
- Settings → Medical disclaimer and sources.
- First-time notice: general wellness, not medical advice.

## 3.3 · 14 Nov 2026
- Safety notes: diabetes medicines, diabetes-range sugar, pregnancy or breastfeeding pauses the report-based plan, adults only, kidney-safe protein.
- Focus habits: 3 to 5 a day count toward a good day; the rest are optional.
- Repeat last week after a week under 60%.
- Weight and waist logging with a graph in Trends.
- Calendar reminders for habit times.
- Women's healthy ranges for HDL and haemoglobin when the report gives none.

## 3.2 · 14 Nov 2026
- Hindi for the whole app: results, summaries, upload, Ask (also understands Hindi and Hinglish questions), Trends.
- Health text checked against MedlinePlus and the MSD Manual.

## 3.1 · 14 Nov 2026
- Hindi, first version: language setting in Settings, Hindi dates and font.

## 3.0 · 14 Nov 2026
- New "Night" look (graphite with lime), with a matching light version and a theme setting.
- Floating bar Today · Results · + · Progress · Plan; + for quick add.
- New Today: week strip, Next up card, rings for habits, steps and water.
- Results in three sections: Overview, All results, Tests. Settings has its own screen.

## 2.3 · 14 Nov 2026
- Ask about your results: everyday questions and misspellings answered from your latest results (fixed answers, no AI). Never says yes or no to a condition.

## 2.2 · 13 Nov 2026
- Past days keep the plan they had when a new report is added.
- Chai sugar tapers faster when sugar is high.
- Better report name matching; sync no longer brings back deleted items.

## 2.1 · 13 Nov 2026
- Step counting during walks, daily steps from your watch, step goals per phase, profile, steps and calories graphs.

## 2.0 · 13 Nov 2026
- Simpler Health tab: live summary of the latest results, slide-up result details, "What changed" after an upload.

## 1.9 · 13 Nov 2026
- Graphs moved to a new Trends tab.

## 1.8 · 13 Nov 2026
- Progress graphs: weekly, daily, by habit, time of day, water.

## 1.7 · 13 Nov 2026
- Lighter "maintenance" habits before a habit is removed, duplicate report check, when to test again (with sources).

## 1.6 · 13 Nov 2026
- Plan shows weekday-only habits.

## 1.5 · 13 Nov 2026
- The plan follows your results: unneeded habits drop out, phases and reasons are personalised.

## 1.4 · 13 Nov 2026
- Updates arrive on next open; version shown in Settings.

## 1.0 to 1.3 · 13 Nov 2026
- The 12-week habit app, Google sign-in with cloud backup, Today with timers and water, report upload (test mode) with review, report summary and the big-picture cause map.
