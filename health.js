// Health tab: upload a report, review the extracted results, save, and see trends.
// 3.26: reports are read on the phone (reportparse.js, ocr.js); "Get a better read" sends them to the Cloud Function.
(function () {
  // the app's Cloud Function that asks Claude for the numbers (functions/index.js); answers 404 until it is deployed
  const BETTER_URL = "https://asia-south1-reset-app-17bdb.cloudfunctions.net/readReport";
  const R = window.ResetRules, app = window.resetApp;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const isoToday = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const fmtDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(window.I18N&&I18N.loc, { day: "numeric", month: "short", year: "numeric" }); };
  const shortDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(window.I18N&&I18N.loc, { day: "numeric", month: "short" }); };
  const rid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = v => { if (v == null || v === "") return null; const n = Number(v); return isFinite(n) ? n : null; };

  // Made-up sample reports for trying the feature. Not anyone's real results.
  const SAMPLE_A = { date: "2026-08-12", lab: "Sample Lab", tests: [
    ["Vitamin D (25-OH)", 11.2, "ng/mL", 30, 100], ["Vitamin B12", 236, "pg/mL", 197, 771], ["HbA1c", 6.2, "%", null, 5.7],
    ["HDL Cholesterol", 34, "mg/dL", 40, 60], ["LDL Cholesterol", 128, "mg/dL", null, 100], ["Triglycerides", 196, "mg/dL", null, 150],
    ["SGPT (ALT)", 58, "U/L", null, 45], ["Haemoglobin", 14.1, "g/dL", 13, 17], ["TSH", 2.3, "µIU/mL", 0.54, 5.3], ["Calcium", 8.9, "mg/dL", 8.8, 10.6]] };
  const SAMPLE_B = { date: "2026-11-05", lab: "Sample Lab", tests: [
    ["Vitamin D (25-OH)", 24.6, "ng/mL", 30, 100], ["Vitamin B12", 312, "pg/mL", 197, 771], ["HbA1c", 5.9, "%", null, 5.7],
    ["HDL Cholesterol", 38, "mg/dL", 40, 60], ["LDL Cholesterol", 112, "mg/dL", null, 100], ["Triglycerides", 158, "mg/dL", null, 150],
    ["SGPT (ALT)", 44, "U/L", null, 45], ["hs-CRP", 1.8, "mg/L", null, 3], ["Fasting glucose", 96, "mg/dL", 70, 100],
    ["Haemoglobin", 14.4, "g/dL", 13, 17], ["TSH", 2.1, "µIU/mL", 0.54, 5.3], ["Calcium", 9.1, "mg/dL", 8.8, 10.6], ["eGFR", 104, "mL/min", 90, null]] };
  const toTests = s => s.tests.map(([name, value, unit, low, high]) => ({ key: R.keyFor(name), name, value, unit, low, high }));

  // ---------- reading (3.26) ----------
  // On the phone first (free, nothing sent): a PDF's own text, or the text the phone reads in photos and screenshots
  // (ocr.js), then fixed rules (reportparse.js) find the results. When the phone isn't sure, "Get a better read" can send
  // the pictures to Claude through the app's Cloud Function (needs sign-in and a one-time consent).
  const MAXP = 4;   // pages sent for a better read (cost)
  const MAXPH = 12;   // 3.45: photos or screenshots read on the phone (was 4, the same number as MAXP)
  const MAXSCAN = 12;   // 3.38: pages of a scanned PDF read on the phone
  const isPdf = f => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  async function canvasOf(file) {
    const bmp = await createImageBitmap(file);
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); return c;
  }
  // a smaller copy: for the thumbnail and for the better read (keeps the cost down)
  function small(c, max) {
    const f = Math.min(1, max / Math.max(c.width, c.height)), d = document.createElement("canvas");
    d.width = Math.round(c.width * f); d.height = Math.round(c.height * f); d.getContext("2d").drawImage(c, 0, 0, d.width, d.height);
    return d.toDataURL("image/jpeg", 0.85);
  }
  async function prepare(files, onStep) {
    const pdf = files.find(isPdf), imgs = files.filter(f => f.type.startsWith("image/")).slice(0, MAXPH);
    if (pdf) {
      onStep("open", "ok"); onStep("pages", "run");
      const pdfjs = await import("./vendor/pdf.min.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = "./vendor/pdf.worker.min.mjs";
      const data = new Uint8Array(await pdf.arrayBuffer());
      const { extractResults } = await import("./pdftext.js");
      const r = await extractResults(data.slice(), pdfjs);
      if (r.kept.length) {
        onStep("pages", "ok", `Found results on ${r.kept.length} of ${r.pages} page${r.pages > 1 ? "s" : ""}`);
        return { kind: "pdf", text: r.text, lines: r.text.split("\n").filter(l => !/^--- page \d+ ---$/.test(l)) };
      }
      // a scanned PDF (pictures of pages): read its pages like photos. 3.38: every page up to MAXSCAN (a hospital file
      // often has its blood tests after the X-ray and the discharge papers), drawn one at a time so the phone keeps little in memory
      const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise, n = Math.min(doc.numPages, MAXSCAN);
      if (!n) throw new Error("no-text");
      const render = async i => { const pg = await doc.getPage(i), vp = pg.getViewport({ scale: 2 }), c = document.createElement("canvas");
        c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; return c; };
      const first = await render(1);
      onStep("pages", "ok", n > 1 ? `${n} scanned pages prepared` : "Scanned page prepared", small(first, 600));
      return { kind: "image", pages: [first], scan: { n, render } };
    }
    if (imgs.length) {
      onStep("open", "ok"); onStep("pages", "run");
      // 3.45: up to 12 photos, read one at a time like a scanned PDF (12 full-size photos at once could fill a phone's memory);
      // a small copy of each is kept, and a better read gets the pages with results (up to MAXP)
      const first = await canvasOf(imgs[0]);
      onStep("pages", "ok", imgs.length > 1 ? `${imgs.length} photos prepared` : "Photo prepared", small(first, 600));
      return { kind: "image", pages: [first], scan: { n: imgs.length, render: i => canvasOf(imgs[i - 1]) } };
    }
    throw new Error("type");
  }
  async function readOnPhone(payload, onStep) {
    const opts = { today: isoToday(), sex: ((app.getState().profile || {}).sex) || "", age: ((app.getState().profile || {}).age) || null };
    if (payload.kind === "pdf") return ResetParse.parse(payload.lines, opts);
    onStep("read", "run", "Getting the reader ready (the first time only, about 7 MB)");
    const prog = (pg, of, f) => onStep("read", "run", of > 1 ? `Reading page ${pg} of ${of}: ${Math.round(f * 100)}%` : `Reading your results: ${Math.round(f * 100)}%`);
    let lines;
    if (payload.scan) {
      // one page at a time; only a small copy of each page is kept (for "See your photo" and a better read)
      const { n, render } = payload.scan; lines = []; payload.pics = [];
      for (let i = 1; i <= n; i++) {
        const c = i === 1 ? payload.pages[0] : await render(i);
        const got = await ResetOCR.read([c], (pg, of, f) => prog(i, n, f));
        for (const l of got) lines.push({ ...l, p: i });
        payload.pics.push(small(c, 1600)); c.width = c.height = 0;
      }
      payload.pages = [];
    } else lines = await ResetOCR.read(payload.pages, prog);
    const res = ResetParse.parse(lines, opts);
    if (payload.pics) {
      // a better read gets the pages the phone found results on (up to MAXP), else the first pages
      const withRes = [...new Set(res.tests.map(t => t.page).filter(Boolean))].sort((a, b) => a - b);
      payload.send = (withRes.length ? withRes : payload.pics.map((_, i) => i + 1)).slice(0, MAXP).map(i => payload.pics[i - 1]);
    }
    return res;
  }

  // ---------- upload sheet ----------
  let draft = null, last = null;   // last: what was picked and what the phone read (for "Get a better read")
  function openSheet(html) { $("sheetIn").innerHTML = html; $("sheet").hidden = false; document.body.style.overflow = "hidden"; }
  function closeSheet() { $("sheet").hidden = true; $("sheetIn").innerHTML = ""; document.body.style.overflow = ""; draft = null; }

  // 3.51: whose report and which file, under a report's date (Your reports, Summary, Compare); nothing for older or sample reports
  function who(r) {
    return r.name || r.file ? `<div class="rwho">${r.name ? `<span class="rname" translate="no">${esc(r.name)}</span>` : ""}${r.file ? `<span class="rfile" translate="no">${esc(r.file)}</span>` : ""}</div>` : "";
  }
  // 3.51: the file the report came from, kept in small text so the person can tell reports apart
  function fileLabel(files) {
    const pdf = files.find(isPdf), imgs = files.filter(f => f.type.startsWith("image/")).slice(0, MAXPH);
    const names = (pdf ? [pdf] : imgs).map(f => String(f.name || "").slice(0, 60)).filter(Boolean);
    return names.length > 1 ? `${names[0]} + ${names.length - 1}` : names[0] || "";
  }
  // 3.51: two spellings of one person's name ("ANKUSH RAI", "Ankush Kumar Rai") match; "Ravi" and "Asha" don't
  function sameName(a, b) {
    const w = x => String(x || "").toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(t => t.length > 1);
    const A = w(a), B = w(b); if (!A.length || !B.length) return true;
    return A[0] === B[0] || A.every(t => B.includes(t)) || B.every(t => A.includes(t));
  }
  async function startUpload(files) {
    files = [...files];
    const many = files.filter(f => f.type.startsWith("image/")).length, extra = !files.some(isPdf) && many > MAXPH;
    const steps = { open: "Opening file", pages: isPdf(files[0]) ? "Finding the pages with results" : many > 1 ? "Preparing photos" : "Preparing photo", read: "Reading your results on this phone" };
    openSheet(`<div class="shead"><h2 id="sheetTitle">Reading your report</h2><button class="btn" type="button" data-x="close">Cancel</button></div>
      <p class="note">${files.length > 1 ? esc(T(`${Math.min(files.length, MAXPH)} files`)) : esc(files[0].name)}</p>
      <ul class="steps">${Object.entries(steps).map(([k, t]) => `<li id="st-${k}"><i></i><span>${esc(T(t))}</span></li>`).join("")}</ul>
      <div id="thumbWrap"></div>
      <p class="note">${esc(T("Read on this phone: nothing is sent anywhere."))}${extra ? " " + esc(T(`Only the first ${MAXPH} photos are read.`)) : ""}</p>`);
    const step = (k, st, label, img) => {
      const li = $("st-" + k); if (!li) return;
      li.className = st; if (label) li.querySelector("span").textContent = T(label);
      if (img) $("thumbWrap").innerHTML = `<img class="thumb" src="${img}" alt="${esc(T("Your report photo"))}">`;
    };
    try {
      step("open", "run");
      const payload = await prepare(files, step);
      if ($("sheet").hidden) return;
      step("read", "run");
      const res = await readOnPhone(payload, step);
      if ($("sheet").hidden) return;
      step("read", "ok", res.count === 1 ? "Found 1 result" : `Found ${res.count} results`);
      last = { payload, res, file: fileLabel(files) };
      setTimeout(() => afterRead(res), 350);
    } catch (e) {
      const msg = e.message === "type" ? "That file type isn't supported. Choose a PDF or a photo (JPG or PNG)."
        : e.message === "no-text" ? "This PDF has no readable text (it may be a scan). Try taking a clear photo of the results page instead."
        : e.message === "ocr-load" ? "The reader couldn't be downloaded. Connect to the internet once and try again; after that it works offline."
        : "Something went wrong reading this file. Please try again, or try a photo of the results page.";
      openSheet(`<div class="shead"><h2 id="sheetTitle">Couldn't read the report</h2></div><p>${esc(T(msg))}</p><div class="sfoot"><button class="btn primary" type="button" data-x="close">Close</button></div>`);
    }
  }
  const TIPS = "For a clearer read: lay the page flat in good light, hold the phone straight above it, and fit the whole table in the photo. A screenshot of the lab's PDF reads best.";
  // what the phone read decides the next screen: the review, or a choice to check it or get a better read
  function afterRead(res) {
    const nOther = (res.other || []).length + (res.urine || []).length;
    // batch 3: a urine test on its own (5 or more urine results read): straight to the review
    if (!res.count && (res.urine || []).length >= 5) { review(res); return; }
    // 3.39: none of the tracked tests, but other results: they can still be checked and saved
    if (!res.count && nOther) {
      openSheet(`<div class="shead"><h2 id="sheetTitle">Some results need a closer look</h2></div>
        <p>${esc(T(nOther === 1 ? "The phone didn't find any of the tests the app tracks, but it found 1 other result." : `The phone didn't find any of the tests the app tracks, but it found ${nOther} other results.`))}</p>
        <p class="note">${esc(T("You can check them yourself against your report, or get a better read."))}</p><p class="note">${esc(T(TIPS))}</p>
        <div class="sfoot"><button class="btn" type="button" data-x="check">Check what was read</button><button class="btn primary" type="button" data-x="better">Get a better read</button></div>`);
      return;
    }
    if (!res.count) {
      openSheet(`<div class="shead"><h2 id="sheetTitle">No results found</h2></div>
        <p>${esc(T("The phone couldn't find any test results on this picture."))}</p><p class="note">${esc(T(TIPS))}</p>
        <div class="sfoot"><button class="btn" type="button" data-x="again">Try another photo</button><button class="btn primary" type="button" data-x="better">Get a better read</button></div>`);
      return;
    }
    if (ResetParse.unsure(res)) {
      openSheet(`<div class="shead"><h2 id="sheetTitle">Some results need a closer look</h2></div>
        <p>${esc(T(res.count === 1 ? (res.doubtful ? "The phone read only 1 result, and it needs checking." : "The phone read only 1 result.") : res.doubtful === 1 ? `The phone read ${res.count} results, and 1 of them needs checking.` : res.doubtful ? `The phone read ${res.count} results, and ${res.doubtful} of them need checking.` : `The phone read only ${res.count} results.`))}</p>
        <p class="note">${esc(T("You can check them yourself against your report, or get a better read."))}</p><p class="note">${esc(T(TIPS))}</p>
        <div class="sfoot"><button class="btn" type="button" data-x="check">Check what was read</button><button class="btn primary" type="button" data-x="better">Get a better read</button></div>`);
      return;
    }
    review(res);
  }
  // ---------- a better read with Claude (3.26) ----------
  function msgSheet(title, text, back) {
    openSheet(`<div class="shead"><h2 id="sheetTitle">${esc(T(title))}</h2></div><p>${esc(T(text))}</p>
      <div class="sfoot">${back && last && (last.res.count || (last.res.other || []).length || (last.res.urine || []).length) ? `<button class="btn" type="button" data-x="check">Check what the phone read</button>` : ""}<button class="btn primary" type="button" data-x="close">Close</button></div>`);
  }
  async function betterRead() {
    if (!last) return;
    const A = window.ResetAuth;
    if (!A) return msgSheet("Get a better read", "This copy of the app can't sign in, so a better read isn't available here.", true);
    if (!A.signedIn()) return msgSheet("Sign in first", "A better read needs Google sign-in, so only you can use it and there is a daily limit. Sign in from Settings, then try again.", true);
    if (!navigator.onLine) return msgSheet("You're offline", "A better read needs the internet. Try again when you're connected.", true);
    let ok = false; try { ok = localStorage.getItem("reset84aiok") === "1"; } catch (e) {}
    if (!ok) {
      openSheet(`<div class="shead"><h2 id="sheetTitle">Before a better read</h2></div>
        <p>${esc(T("To read it better, your report pictures (or the PDF's text) are sent through the app's server to Claude, an AI made by Anthropic."))}</p>
        <ul class="plain"><li>${esc(T("Only the test results come back. You check every value before anything is saved."))}</li>
        <li>${esc(T("The app doesn't keep your pictures. Anthropic may keep them for up to 30 days, then deletes them."))}</li>
        <li>${esc(T("Your name and other details on the report are sent too, as they are on the page. You can crop them out first."))}</li></ul>
        <div class="sfoot"><button class="btn" type="button" data-x="close">Not now</button><button class="btn primary" type="button" data-x="betterok">Send for a better read</button></div>`);
      return;
    }
    openSheet(`<div class="shead"><h2 id="sheetTitle">Getting a better read</h2><button class="btn" type="button" data-x="close">Cancel</button></div>
      <ul class="steps"><li id="st-send" class="run"><i></i><span>${esc(T("Sending your report"))}</span></li><li id="st-claude"><i></i><span>${esc(T("Reading your results"))}</span></li></ul>`);
    const p = last.payload, body = p.kind === "pdf" ? { text: p.text } : { images: p.send || p.pages.map(c => small(c, 1600)) };
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 120000);
    let res;
    try {
      const token = await A.token();
      const set = (id, c) => { const li = $(id); if (li) li.className = c; };
      set("st-send", "ok"); set("st-claude", "run");
      const r = await fetch(BETTER_URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body), signal: ctl.signal });
      if ($("sheet").hidden) return;
      const j = await r.json().catch(() => ({}));
      if (r.status === 404 || j.error === "not-configured") return msgSheet("Not set up yet", "Getting a better read isn't switched on yet. For now, check what the phone read, or type the values in.", true);
      if (r.status === 429 || j.error === "limit") return msgSheet("Today's limit reached", `You've used today's better reads (${j.limit || 10} pictures). Try again tomorrow.`, true);
      if (!r.ok) throw new Error("http");
      res = ResetParse.fromRead(j, isoToday());
    } catch (e) {
      if ($("sheet").hidden) return;
      return msgSheet("Couldn't get a better read", e.name === "AbortError" ? "It took too long. Please try again." : "Something went wrong. Please try again in a while.", true);
    } finally { clearTimeout(timer); }
    if (!res.count && !(res.other || []).length && !(res.urine || []).length) return msgSheet("No results found", "The better read didn't find any test results either. Check that the picture shows the results table.", true);
    res.by = "claude";
    if (!res.name && last && last.res) res.name = last.res.name;   // 3.51: the better read returns no name; keep the phone's
    review(res);
  }

  function statusOf(t) { return num(t.value) == null ? "none" : R.status({ ...t, value: num(t.value) }); }   // no value yet: no status
  // the review screen for what the reader returned: { date, lab, tests:[{ key, name, value, unit, low, high }], test? }
  function review(res) {
    draft = { id: rid(), date: res.date || isoToday(), lab: res.lab || "", tests: res.tests, sample: !!res.test, test: !!res.test, by: res.by || "phone", noDate: !res.date, age: res.age ?? null, name: res.test ? "" : res.name || "", file: !res.test && last && last.file || "", other: (res.other || []).map(o => ({ ...o })), urine: (res.urine || []).map(u => ({ ...u })) };
    showReview();
  }
  function showReview() {
    const d = draft;
    openSheet(`<div class="shead"><h2 id="sheetTitle">Check your results</h2><button class="btn" type="button" data-x="close">Cancel</button></div>
      ${d.test ? `<p class="testmode">Test mode: these are <b>sample results</b>, not read from your file.</p>` : `<p class="note">Compare these with your report and fix anything that was read wrongly before saving.</p>`}
      ${!d.test && d.age != null && d.age < 18 ? `<p class="note warnline" id="rvChild">${esc(T("This report looks like it is for someone under 18. The app's healthy ranges and plan are made for adults. Ask the child's doctor what these results mean."))}</p>` : ""}
      ${!d.test && d.noDate ? `<p class="note warnline">${esc(T("The test date wasn't found. Check it below."))}</p>` : ""}
      ${!d.test && last && last.payload.kind === "image" ? `<details class="rvpics"><summary>${esc(T("See your photo"))}</summary>${(last.payload.pics || last.payload.pages.map(c => small(c, 1400))).map((src, n) => `<img src="${src}" alt="${esc(T(`Page ${n + 1} of your report`))}">`).join("")}</details>` : ""}
      <div class="fields">
        <label class="f" for="rvDate">Test date<input type="date" id="rvDate" value="${esc(d.date)}" max="${isoToday()}"></label>
        <label class="f" for="rvLab">Lab<input type="text" id="rvLab" value="${esc(d.lab)}" placeholder="e.g. Thyrocare"></label>
        <label class="f" for="rvName">Patient name<input type="text" id="rvName" value="${esc(d.name || "")}" maxlength="60" autocomplete="off" translate="no"></label>
      </div>
      ${d.file ? `<p class="note rvfile"><span>File:</span> <span translate="no">${esc(d.file)}</span></p>` : ""}
      <div class="dup" id="dupBox" hidden></div>
      <div class="card" style="padding:4px 14px" id="rvList"></div>
      <p class="note" id="rvCount"></p>
      <div id="rvUrine"></div>
      <div id="rvOther"></div>
      <div class="sfoot"><button class="btn" type="button" data-x="close">Cancel</button><button class="btn primary" type="button" data-x="save">Save report</button></div>`);
    renderReviewRows();
  }
  function renderReviewRows() {
    const known = draft.tests.filter(t => t.key);
    $("rvList").innerHTML = known.map(t => {
      const i = draft.tests.indexOf(t), st = statusOf(t), c = R.CATALOG[t.key];
      // in the report's own units when it gave a range; else the app's range, with its unit when the units differ
      const conv = !!R.std({ key: t.key, value: 1, unit: t.unit }).orig, labRange = t.low != null || t.high != null;
      const range = conv && labRange ? rangeText(t, true) : rangeText(t) + (conv ? " " + c.unit : "");
      return `<div class="rv st-${st}${t.doubt ? " doubt" : ""}"><div><div style="font-weight:700">${esc(c.name)}<span class="pill2">${st === "ok" ? "OK" : st === "none" ? "" : st}</span></div>
        <div class="sm">${esc(t.unit || c.unit)} · healthy ${esc(range)}</div>${unitNote(t)}${doubtNote(t)}</div>
        <input type="number" inputmode="decimal" step="any" id="rv-${i}" data-i="${i}" value="${esc(t.value)}" aria-label="${esc(c.name)} value">
        <button class="x" type="button" data-rm="${i}" aria-label="Remove ${esc(c.name)}">×</button></div>`;
    }).join("") || ((draft.other || []).length || (draft.urine || []).length ? `<p class="note" style="padding:10px 0">None of the tests the app tracks were found.</p>` : `<p class="note" style="padding:10px 0">No results left. Cancel and try again.</p>`);
    renderOther(); renderUrine();
    const other = (draft.other || []).length, ur = (draft.urine || []).length, check = known.filter(t => t.doubt).length;
    // 3.54: say how many have a range, so the count matches Results (need attention + back in range + normal, and no range apart)
    const nr = known.filter(t => statusOf(t) === "none").length, wr = known.length - nr;
    $("rvCount").innerHTML = `<span>${esc(nr ? `${known.length} results the app tracks: ${wr} with a range, ${nr} with no range on your report.` : `${known.length} result${known.length === 1 ? "" : "s"} the app tracks.`)}</span>` + (ur ? ` <span>${esc(ur === 1 ? "1 urine result is kept below." : `${ur} urine results are kept below.`)}</span>` : "") + (other ? ` <span>${esc(other === 1 ? "1 more result is kept below." : `${other} more results are kept below.`)}</span>` : "") + (check ? ` <span>${esc(check === 1 ? "1 value is marked to check." : `${check} values are marked to check.`)}</span>` : "");
  }
  // 3.39, safety net: results the app doesn't track yet, kept with the lab's range and shown under "Also on your report"
  function renderOther() {
    const box = $("rvOther"); if (!box) return;
    const list = draft.other || [];
    box.innerHTML = list.length ? `<div class="sect"><h3 class="h3">Also on your report</h3>
      <p class="note">The app doesn't explain these tests yet. They are saved with your report and judged only by the range printed on it. Check them too.</p>
      <div class="card" style="padding:4px 14px" id="rvOtherList">${list.map((o, i) => {
        const st = R.labStatus(o), lr = o.low != null || o.high != null;
        return `<div class="rv st-${st === "unknown" ? "none" : st}"><div><div style="font-weight:700" translate="no">${esc(o.name)}<span class="pill2">${st === "ok" ? "OK" : /^(low|high)$/.test(st) ? st : ""}</span></div>
          <div class="sm">${o.unit ? `<span translate="no">${esc(o.unit)}</span> · ` : ""}${lr ? `<span>Lab range</span> <span translate="no">${esc(labRange(o))}</span>` : `<span>No range on your report</span>`}</div>${o.doubt ? `<div class="sm doubtw">${esc(T(DOUBT.unsure))}</div>` : ""}</div>
          <input type="number" inputmode="decimal" step="any" data-oi="${i}" value="${esc(o.value)}" aria-label="${esc(o.name)}">
          <button class="x" type="button" data-orm="${i}" aria-label="${esc(T("Remove this result"))}">×</button></div>`;
      }).join("")}</div></div>` : "";
  }
  // batch 3: urine results, as words or counts; the person can correct or remove each one
  function renderUrine() {
    const box = $("rvUrine"); if (!box) return;
    const U = window.ResetUrine, list = draft.urine || [];
    box.innerHTML = U && list.length ? `<div class="sect"><h3 class="h3">Urine test</h3>
      <p class="note">Check each result against your report. Type it as printed, for example Negative, Nil, Trace, 1+ or 2‑4.</p>
      <div class="card" style="padding:4px 14px" id="rvUrineList">${list.map((u, i) => {
        const st = U.status(u), e = U.CAT[u.key], cls = { found: "high", high: "high", low: "low", ok: "ok", none: "none" }[st];
        return `<div class="rv st-${cls}"><div><div style="font-weight:700">${esc(e.name)}<span class="pill2">${{ found: "Found", high: "high", low: "low", ok: "OK", none: "" }[st]}</span></div>
          <div class="sm">${u.unit ? `<span translate="no">${esc(u.unit)}</span> · ` : ""}${u.low != null || u.high != null || u.ref ? `<span>Lab range</span> <span translate="no">${esc(u.low != null && u.high != null ? `${u.low}–${u.high}` : u.high != null ? T(`under ${u.high}`) : U.word(u.ref))}</span>` : e.kind === "look" ? `<span>Shown as on your report</span>` : `<span>No range on your report</span>`}</div>${u.doubt ? `<div class="sm doubtw">${esc(T(DOUBT.unsure))}</div>` : ""}</div>
          <input type="text" data-ui="${i}" value="${esc(u.text)}" maxlength="40" autocomplete="off" aria-label="${esc(e.name)}">
          <button class="x" type="button" data-urm="${i}" aria-label="${esc(T("Remove this result"))}">×</button></div>`;
      }).join("")}</div></div>` : "";
  }
  const labRange = o => o.low != null && o.high != null ? `${o.low}–${o.high}` : o.high != null ? `under ${o.high}` : `${o.low}+`;
  // why a value the phone read should be checked (3.26)
  const DOUBT = { unread: "Couldn't read this value. Type it from your report.", unsure: "Check this value: it was hard to read.", range: "Check this value: it looks unusual for this test.", unit: "", lab: "" };
  function doubtNote(t) {
    if (!t.doubt) return "";
    let h = DOUBT[t.doubt] ? `<div class="sm doubtw">${esc(T(DOUBT[t.doubt]))}</div>` : "";
    if (t.rangeDropped) h += `<div class="sm doubtw">${esc(T("The range on the report couldn't be read, so the app's healthy range is used."))}</div>`;
    return h;
  }
  // other units: show what the app will use; a unit it doesn't know: ask the person to check
  function unitNote(t) {
    const c = R.CATALOG[t.key], v = num(t.value);
    if (R.unitState(t.key, t.unit) === "unknown") return `<div class="sm unitw">${esc(T(`Unit not recognised. Check that this value is in ${c.unit}.`))}</div>`;
    const s = v == null ? null : R.std({ key: t.key, value: v, unit: t.unit });
    return s && s.orig ? `<div class="sm unitc">${esc(T(`The app uses ${s.value} ${c.unit}`))}</div>` : "";
  }
  function rangeText(t, asWritten) {
    t = asWritten ? { ...t, low: num(t.low), high: num(t.high) } : R.std({ ...t, value: num(t.value) ?? 0, low: num(t.low), high: num(t.high) });
    const c = R.CATALOG[t.key] || {}, lo = t.low ?? c.low ?? R.floorLo(t), hi = t.high ?? c.high;
    if (lo == null && hi == null) return "not given on your report";
    if (hi == null) return `${lo}+`;
    if (c.dir === "high" || !lo) return `under ${hi}`;
    if (c.dir === "low") return `${lo}+`;
    return `${lo}–${hi}`;
  }

  $("sheet").addEventListener("click", e => {
    const x = e.target.closest("[data-x]"), rm = e.target.closest("[data-rm]"), orm = e.target.closest("[data-orm]"), urm = e.target.closest("[data-urm]");
    if (urm) { draft.urine.splice(+urm.dataset.urm, 1); renderReviewRows(); return; }
    if (rm) { draft.tests.splice(+rm.dataset.rm, 1); renderReviewRows(); return; }
    if (orm) { draft.other.splice(+orm.dataset.orm, 1); renderReviewRows(); return; }
    if (!x) return;
    if (x.dataset.x === "close") closeSheet();
    if (x.dataset.x === "save") saveDraft();
    if (x.dataset.x === "dupsave") { draft.dupOk = true; saveDraft(); }
    if (x.dataset.x === "namesave") { draft.nameOk = true; saveDraft(); }
    if (x.dataset.x === "check" && last) review(last.res);
    if (x.dataset.x === "again") { closeSheet(); $("hFile").value = ""; $("hFile").click(); }
    if (x.dataset.x === "better") betterRead();
    if (x.dataset.x === "betterok") { try { localStorage.setItem("reset84aiok", "1"); } catch (e) {} betterRead(); }
  });
  $("sheet").addEventListener("input", e => {
    if (e.target.dataset.ui != null && draft && draft.urine && window.ResetUrine) {
      const u = draft.urine[+e.target.dataset.ui]; u.text = e.target.value; delete u.doubt;
      const st = ResetUrine.status(u), row = e.target.closest(".rv");
      row.className = "rv st-" + { found: "high", high: "high", low: "low", ok: "ok", none: "none" }[st];
      row.querySelector(".pill2").textContent = T({ found: "Found", high: "high", low: "low", ok: "OK", none: "" }[st]);
      row.querySelectorAll(".doubtw").forEach(w => w.remove());
    }
    if (e.target.dataset.oi != null && draft && draft.other) {
      const o = draft.other[+e.target.dataset.oi]; o.value = e.target.value; delete o.doubt;
      const row = e.target.closest(".rv"), st = R.labStatus({ ...o, value: num(o.value) });
      row.className = "rv st-" + (st === "unknown" ? "none" : st); row.querySelector(".pill2").textContent = st === "ok" ? "OK" : /^(low|high)$/.test(st) ? st : "";
      row.querySelectorAll(".doubtw").forEach(w => w.remove());
    }
    if (e.target.dataset.i != null) {
      const t = draft.tests[+e.target.dataset.i]; t.value = e.target.value;
      if (t.doubt && t.doubt !== "unit") { delete t.doubt; delete t.rangeDropped; const w = e.target.closest(".rv").querySelectorAll(".doubtw"); w.forEach(x => x.remove()); }
      const row = e.target.closest(".rv"), st = statusOf(t);
      row.className = "rv st-" + st; row.querySelector(".pill2").textContent = st === "ok" ? "OK" : st === "none" ? "" : st;
      const n = row.querySelector(".unitc"); if (n) n.outerHTML = unitNote(t);
    }
  });
  function saveDraft() {
    const date = $("rvDate").value, lab = $("rvLab").value.trim(), name = ($("rvName") ? $("rvName").value : "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!date) { app.toast("Add the test date first"); $("rvDate").focus(); return; }
    const urine = window.ResetUrine ? (draft.urine || []).map(ResetUrine.tidy).filter(Boolean).slice(0, 30) : [];
    if (!draft.tests.some(t => t.key) && !(draft.other || []).some(o => num(o.value) != null) && !urine.length) { app.toast("No results to save"); return; }
    const bad = draft.tests.find(t => t.key && num(t.value) == null);
    if (bad) { app.toast("One value is empty. Fix it or remove that row."); return; }
    const sv = x => R.std({ key: x.key, value: num(x.value), unit: x.unit }).value;  // compared in the app's units, like saved reports
    const vals = t => draft.tests.filter(x => x.key).map(x => x.key + "=" + sv(x)).sort().join("|");
    if (!draft.dupOk) {
      const mine = vals(), keysMine = new Set(draft.tests.filter(x => x.key).map(x => x.key + "=" + sv(x)));
      const dup = (app.getState().reports || []).find(r => {
        const theirs = (r.tests || []).map(x => x.key + "=" + x.value);
        const same = theirs.filter(x => keysMine.has(x)).length, n = Math.max(theirs.length, keysMine.size);
        return n && (r.date === date ? same / n >= 0.8 : same === n && n >= 5);
      });
      if (dup) {
        $("dupBox").hidden = false;
        $("dupBox").innerHTML = `<b>Did you already upload this?</b><span>${dup.date === date ? "A report from " + esc(fmtDate(dup.date)) + " with the same results is already saved." : "A report with exactly the same results is already saved for " + esc(fmtDate(dup.date)) + ". Check the test date."}</span>
          <div class="row"><button class="btn" type="button" data-x="close">Don't save</button><button class="btn primary" type="button" data-x="dupsave">Save anyway</button></div>`;
        $("dupBox").scrollIntoView({ block: "center" });
        return;
      }
    }
    // 3.51: a report that names someone else would change this person's plan: ask first
    if (!draft.nameOk && !draft.sample && name) {
      const mine = (app.getState().reports || []).filter(r => !r.sample && r.name);
      const other = mine.length && !mine.some(r => sameName(r.name, name)) ? mine[mine.length - 1].name : null;
      if (other) {
        $("dupBox").hidden = false;
        $("dupBox").innerHTML = `<b>This report seems to be for someone else</b><span><span>Your earlier reports are for</span> <b translate="no">${esc(other)}</b>. <span>This one says</span> <b translate="no">${esc(name)}</b>. <span>The app makes one plan from your own reports, so someone else's results would change it.</span></span>
          <div class="row"><button class="btn" type="button" data-x="close">Don't save</button><button class="btn primary" type="button" data-x="namesave">Save as mine</button></div>`;
        $("dupBox").scrollIntoView({ block: "center" });
        return;
      }
    }
    const report = { id: draft.id, date, added: isoToday(), lab, tests: draft.tests.filter(t => t.key).map(t => R.std({ key: t.key, name: t.name, value: num(t.value), unit: t.unit || R.CATALOG[t.key].unit, low: num(t.low), high: num(t.high) })) };
    if (draft.sample) report.sample = true;
    if (name && !draft.sample) report.name = name;
    if (draft.file && !draft.sample) report.file = String(draft.file).slice(0, 80);
    // 3.39: the other results (an empty value is left out); the names are kept as read, without < or >
    const other = (draft.other || []).filter(o => num(o.value) != null).slice(0, 60)
      .map(o => ({ name: String(o.name).replace(/[<>]/g, "").slice(0, 60), value: num(o.value), unit: String(o.unit || "").slice(0, 20), low: num(o.low), high: num(o.high) }));
    if (other.length) report.other = other;
    if (urine.length) report.urine = urine;
    const st = app.getState(), before = [...(st.reports || [])];
    st.reports = [...before, report];
    const kind = l => l.filter(r => !!r.sample === !!report.sample);   // 3.52: an own report is never compared with the samples
    banner = { date: report.date, id: report.sample ? null : report.id, ...changesSince(kind(before), kind(st.reports)) }; pane = "ov";
    app.save({ reports: true }); closeSheet(); app.show("health"); app.render(); window.scrollTo(0, 0);
    // 3.35: the first own report starts the plan: show "Your 12 weeks start today" once (Easy start only)
    if (!report.sample && !before.some(r => !r.sample) && typeof window.checkMilestone === "function") setTimeout(() => window.checkMilestone(true), 1200);
  }

  function showSummary(id) {
    const all = app.getState().reports || [], r = all.find(x => x.id === id);
    if (!r || !window.ReportSummary) { closeSheet(); return; }
    openSheet(window.ReportSummary.html(r, all.filter(x => !!x.sample === !!r.sample), bar));
    // 3.9: which doctor visit looked at this report, and which visit's tests it answers
    const links = window.ResetDoctor ? ResetDoctor.reportLinksHTML(id) : "", head = $("sheetIn").querySelector(".shead");
    if (links) head ? head.insertAdjacentHTML("afterend", links) : $("sheetIn").insertAdjacentHTML("afterbegin", links);
    $("sheet").scrollTop = 0;
  }

  // ---------- Health tab ----------
  let open = null, confirmDel = null;
  function domain(t) {
    const c = R.CATALOG[t.key], v = t.value; let lo = t.low ?? c.low ?? R.floorLo(t), hi = t.high ?? c.high;
    // 3.39: a lab-only range can have one end only
    if (lo == null) lo = 0; if (hi == null) hi = Math.max(lo * 2, v * 1.2, 1);
    if (c.dir === "high") return [0, Math.max(hi * 1.6, v * 1.15)];
    if (c.dir === "low") return [0, Math.max((hi ?? lo * 2) * 1.1, v * 1.15, lo * 1.6)];
    const span = hi - lo; return [Math.max(0, Math.min(lo - span * .5, v - span * .1)), Math.max(hi + span * .5, v + span * .1)];
  }
  const pct = (x, a, b) => Math.max(0, Math.min(100, (x - a) / (b - a) * 100));
  function bar(t) {
    const c = R.CATALOG[t.key], lo = t.low ?? c.low ?? R.floorLo(t), hi = t.high ?? c.high, [a, b] = domain(t);
    if (lo == null && hi == null) return `<div class="rlab"><span></span><span>No healthy range on your report</span><span></span></div>`;
    const bl = c.dir === "high" || lo == null ? 0 : pct(lo, a, b), br = c.dir === "low" || hi == null ? 100 : pct(hi, a, b);
    return `<div class="rbar" aria-hidden="true">${bl > 0 ? `<span class="z zlo" style="width:${bl}%"></span>` : ""}${br < 100 ? `<span class="z zhi" style="left:${br}%"></span>` : ""}<span class="band" style="left:${bl}%;width:${br - bl}%"></span><span class="pin" style="left:${pct(t.value, a, b)}%"></span></div>
      <div class="rlab"><span>${c.dir === "high" || lo == null ? "" : "low"}</span><span>healthy ${esc(rangeText(t))}</span><span>${c.dir === "low" || hi == null ? "" : "high"}</span></div>`;
  }
  function trend(t) {
    if (!t.prev) return "";
    const d = t.value - t.prev.value;
    if (Math.abs(d) < 1e-9) return `<span class="trend">Same as ${fmtDate(t.prev.date)} (${t.prev.value})</span>`;
    // 3.16: named only when the result crossed its healthy range (no source for a meaningful smaller change)
    const k = (R.trend(t) || {}).kind, arrow = d > 0 ? "↑" : "↓";
    return `<span class="trend ${k === "back" ? "better" : k === "out" ? "worse" : ""}">${arrow} from ${t.prev.value} on ${fmtDate(t.prev.date)}${k === "back" ? ", back in range" : k === "out" ? ", now out of range" : ""}</span>`;
  }
  function history(key, reports) {
    const pts = [...reports].sort((a, b) => a.date < b.date ? -1 : 1).map(r => ({ date: r.date, t: (r.tests || []).find(x => x.key === key) })).filter(p => p.t);
    if (pts.length < 2) return "";
    const c = R.CATALOG[key], W = 300, H = 110, L = 8, Rr = 8, T = 18, B = 22;
    const vals = pts.map(p => p.t.value), lo = pts.at(-1).t.low ?? c.low, hi = pts.at(-1).t.high ?? c.high;
    const ymin = Math.min(...vals, c.dir === "high" ? 0 : lo) * 0.9, ymax = Math.max(...vals, c.dir === "low" ? lo * 1.3 : hi) * 1.1;
    const y = v => T + (H - T - B) * (1 - (v - ymin) / (ymax - ymin)), x = i => L + (W - L - Rr) * (pts.length === 1 ? .5 : i / (pts.length - 1));
    const bandTop = c.dir === "low" ? T : y(Math.min(hi, ymax)), bandBot = c.dir === "high" ? H - B : y(Math.max(lo, ymin));
    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.t.value).toFixed(1)}`).join(" ");
    return `<div class="hist"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.name)} over time">
      <rect x="${L}" y="${bandTop.toFixed(1)}" width="${W - L - Rr}" height="${Math.max(0, bandBot - bandTop).toFixed(1)}" fill="var(--done-soft)"/>
      <path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2"/>
      ${pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.t.value).toFixed(1)}" r="4" fill="var(--sun)"/>
        <text x="${x(i).toFixed(1)}" y="${(y(p.t.value) - 8).toFixed(1)}" font-size="11" text-anchor="${i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"}" fill="var(--ink)">${p.t.value}</text>
        <text x="${x(i).toFixed(1)}" y="${H - 6}" font-size="10" text-anchor="${i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"}" fill="var(--muted)">${esc(shortDate(p.date))}</text>`).join("")}
    </svg><span class="note">Green band: healthy range</span></div>`;
  }
  function markerCard(k, t, reports) {
    const c = R.CATALOG[k], ef = R.effects(k, t.status), isOpen = open === k;
    const habitNames = ef.habits.map(h => window.resetHabitName ? window.resetHabitName(h) : h);
    const plan = [...habitNames.map(h => `Your “${h}” habit now shows why it matters for this.`), ...ef.adds.map(a => `Adds a habit: ${a.t}${a.from > 1 ? ` (from day ${a.from})` : ""}.`)];
    const maint = t.phase === "maintain";
    if (maint) { const ef2 = R.effects(k, t.wasStatus); plan.splice(0, plan.length, `Back in range: the habits that helped stay in a lighter form until one more normal test confirms it.`, ...ef2.habits.map(h => `“${window.resetHabitName ? window.resetHabitName(h) : h}” continues in a lighter form.`)); }
    return `<div class="mcard st-${maint ? "maint" : t.status}"><button type="button" class="mhead" data-m="${k}" aria-expanded="${isOpen}">
      <div class="mtop"><span class="nm">${esc(c.name)}<span class="pill2">${maint ? "back in range" : t.status === "ok" ? "OK" : t.status}</span></span>
        <span class="mval"><b>${t.value}</b> ${esc(t.unit || c.unit)}</span></div>
      ${bar(t)}${trend(t)}</button>
      ${isOpen ? `<div class="mmore"><p>${esc(c.about)}</p>
        ${ef.note ? `<p><b>${esc(ef.note)}</b></p>` : ""}
        ${plan.length ? `<div><b>What changes in your plan</b><ul>${plan.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div>` : ""}
        ${history(k, reports)}</div>` : ""}
    </div>`;
  }

  // ---------- Health tab: a live summary of the latest results ----------
  let showAllPrio = false, banner = null, pane = "ov";
  // Results has three sections; switching only shows/hides, nothing re-renders
  function showPane(p) {
    pane = p;
    document.querySelectorAll("#hSeg [data-pane]").forEach(b => b.setAttribute("aria-selected", b.dataset.pane === p));
    document.querySelectorAll("#hBody [data-pane]").forEach(d => { d.hidden = d.dataset.pane !== p; });
  }
  function changesSince(before, after) {
    const Lb = R.latest(before), La = R.latest(after), out = { worse: 0, back: 0, still: 0, newOut: 0, first: !before.length };
    const bad = t => t && (t.status === "low" || t.status === "high");
    // 3.16: the same rule as Compare reports: only a result that crossed its healthy range counts as a change
    for (const [k, t] of Object.entries(La)) {
      const b = Lb[k]; if (!b || t.date === b.date && t.value === b.value) { if (!b && bad(t)) out.newOut++; continue; }
      const v = R.verdict(b, t, R.daysApart(b.date, t.date)) || {};
      if (v.kind === "back") out.back++; else if (v.kind === "out") out.worse++; else if (bad(t)) out.still++;
    }
    out.needs = Object.values(La).filter(bad).length;
    return out;
  }
  function bannerHTML() {
    if (!banner) return "";
    const b = banner, parts = [];
    if (b.first) parts.push(`${b.needs} result${b.needs === 1 ? "" : "s"} need${b.needs === 1 ? "s" : ""} attention. Your plan is now personalised.`);
    else {
      if (b.back) parts.push(`${b.back} back in range`);
      if (b.worse) parts.push(`${b.worse} now out of range`);
      if (b.newOut) parts.push(`${b.newOut} new out of range`);
      if (b.still) parts.push(`${b.still} still out of range`);
      if (!parts.length) parts.push("No big changes");
    }
    const T = x => (window.I18N ? I18N.t(x) : x);
    return `<div class="banner" role="status"><div><b>New report saved (${esc(fmtDate(b.date))}).</b> ${esc(b.first ? T(parts[0]) : parts.map(T).join(", ") + T(". Your plan was updated."))}${!b.first && b.id && window.ResetCompare ? `<div class="row" style="margin-top:8px"><button class="btn primary" type="button" data-cmp-new="${b.id}">Compare with your earlier report</button></div>` : ""}</div><button class="x" type="button" data-x="banner" aria-label="Close">×</button></div>`;
  }
  // 3.21: Overview keeps a way to compare your newest two reports (the banner above goes away once closed)
  function compareCardHTML(reports) {
    if (banner || !window.ResetCompare) return "";
    const pr = ResetCompare.pair(reports); if (!pr) return "";
    const res = ResetCompare.compare(reports, pr[0], pr[1], { paused: typeof paused === "function" && paused() }); if (res.error) return "";
    const k = res.counts, num = res.rows.some(r => r.kind === "paused");
    const sum = num ? [] : [k.back && `${k.back} back in range`, k.out && `${k.out} now out of range`, k.still && `${k.still} still out of range`, k.ok && `${k.ok} in range both times`].filter(Boolean);
    return `<div class="card cmpcard"><div><b>${res.a.sample ? "Your two sample reports" : "Your last two reports"}</b> <span class="note">· ${esc(fmtDate(res.a.date))} → ${esc(fmtDate(res.b.date))}</span></div>
      ${sum.length ? `<p class="cmpcount">${sum.map(x => `<span>${x}</span>`).join(", ")}</p>` : ""}
      <div class="row"><button class="btn primary" type="button" data-cmp-ov>Compare</button></div></div>`;
  }
  // 3.27: the values of one test over your reports (same kind: your own or the sample ones), oldest first; one per test date
  function points(key) {
    const reps = R.counted(app.getState().reports || []).filter(r => (r.tests || []).some(x => x.key === key));
    if (!reps.length) return [];
    const newest = [...reps].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.added || "") < (b.added || "") ? 1 : -1)[0];
    const byDate = {};
    reps.filter(r => !!r.sample === !!newest.sample).sort((a, b) => (a.added || a.date) < (b.added || b.date) ? -1 : 1).forEach(r => {
      const t = r.tests.find(x => x.key === key);
      if (t && typeof t.value === "number" && R.unitState(key, t.unit) !== "unknown") byDate[r.date] = t.value;
    });
    return Object.keys(byDate).sort().map(d => ({ date: d, value: byDate[d] }));
  }
  // a small line of the earlier values: numbers only, never "better" or "worse" (3.16 rule); scaled like the bar so a small change looks small
  function spark(t, pts) {
    if (pts.length < 2) return "";
    let [a, b] = domain(t); a = Math.min(a, ...pts.map(p => p.value)); b = Math.max(b, ...pts.map(p => p.value));
    const W = 64, H = 22, x = i => 3 + (W - 6) * i / (pts.length - 1), y = v => H - 3 - (H - 6) * (b > a ? (v - a) / (b - a) : .5);
    const d = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${d}"/><circle cx="${x(pts.length - 1).toFixed(1)}" cy="${y(pts.at(-1).value).toFixed(1)}" r="2.6"/></svg>`;
  }
  // 3.52: the date of the newest counted report; a result from an earlier report says so under its row
  let newest = "";
  function row(k, t) {
    const c = R.CATALOG[k], maint = t.phase === "maintain", st = maint ? "maint" : t.status, pts = points(k), n = Math.max(pts.length, 1);
    return `<button type="button" class="rrow st-${st}" data-m="${k}"><span class="rn">${esc(c.name)}</span><span class="rv2"><b>${t.value}</b> <small>${esc(t.unit || c.unit)}</small></span><span class="pill2">${maint ? "back in range" : t.status === "ok" ? "OK" : t.status === "none" ? "no range" : t.status}</span><span class="rb">${bar(t).split('<div class="rlab">')[0]}</span><span class="rr"><span class="rrg">${esc(t.status === "none" ? "No healthy range on your report" : `Healthy ${rangeText(t)}\u00a0${t.unit || c.unit}`)}</span>${spark(t, pts)}<span class="rrn">${n === 1 ? "1 report" : `${n} reports`}</span></span>${(() => { const ni = R.indiaNote({ ...t, key: k }); return ni && ni.flag ? `<span class="rin">${esc(ni.short)}</span>` : ""; })()}${newest && t.date && t.date !== newest ? `<span class="rfrom">${esc(T("From your report of {date}").replace("{date}", fmtDate(t.date)))}</span>` : ""}</button>`;
  }
  // 3.39, safety net: results the app doesn't track yet, newest per name, from reports of the same kind as the newest
  // (own or sample); judged by the lab's range only
  function others(reports) {
    const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
    const all = [...reports].sort((a, b) => cmp(a.date, b.date) || cmp(a.added || a.date, b.added || b.date));
    if (!all.length) return [];
    const kind = !!all[all.length - 1].sample, m = new Map();
    for (const r of all.filter(r => !!r.sample === kind)) for (const o of (R.stdReport(r).other || [])) {
      if (!o || !o.name || num(o.value) == null) continue;
      m.set(String(o.name).toLowerCase(), { ...o, date: r.date, st: R.labStatus(o) });
    }
    const ord = { high: 0, low: 0, ok: 1, none: 2 };
    return [...m.values()].sort((a, b) => (ord[a.st] ?? 3) - (ord[b.st] ?? 3));
  }
  function otherHTML(reports) {
    const list = others(reports); if (!list.length) return "";
    return `<details class="rgroup rother"${list.some(o => o.st === "low" || o.st === "high") ? " open" : ""}><summary><span class="eyebrow">Also on your report</span><span class="note">${list.length}</span></summary>
      <p class="note">The app doesn't track these tests yet. They are judged only by the range printed on your report. Where a checked source says what a test measures, a short line says so. Ask your doctor what they mean for you.</p>
      <p class="note" style="margin-top:6px">"Look it up" searches the MSD Manual for the test's name. Only the name is sent, and only when you tap it.</p>
      <div class="card rlist">${list.map(o => `<div class="rrow orow st-${o.st === "unknown" ? "none" : o.st}"><span class="rn" translate="no">${esc(o.name)}</span><span class="rv2"><b>${esc(o.value)}</b> <small translate="no">${esc(o.unit || "")}</small></span><span class="pill2">${o.st === "ok" ? "OK" : /^(low|high)$/.test(o.st) ? o.st : "no range"}</span>
        <span class="rr"><span class="rrg">${o.low != null || o.high != null ? `<span>Lab range</span> <span translate="no">${esc(labRange(o))}</span>` : `<span>No range on your report</span>`}</span><span class="rrn">${esc(shortDate(o.date))}</span></span>${(() => { const a = R.otherAbout(o.name); return a ? `<span class="oabout">${esc(a.text)} <a href="${a.src.url}" target="_blank" rel="noopener">${esc(a.src.short)}</a></span>` : ""; })()}<a class="lookup" href="https://www.msdmanuals.com/home/searchresults?query=${encodeURIComponent(o.name)}" target="_blank" rel="noopener">Look it up</a></div>`).join("")}</div></details>`;
  }
  // batch 3: the newest urine test (same kind as the newest report: own or sample)
  function urineHTML(reports) {
    const u = window.ResetUrine && ResetUrine.latest(reports);
    return u ? ResetUrine.cardHTML(u.list, { date: shortDate(u.date) }) : "";
  }
  // 3.28: Your reports as a timeline, newest first, with doctor visits between them
  function timeline(reports) {
    const vs = window.ResetDoctor ? ResetDoctor.visits() : [];
    return [...reports.map(r => ({ d: r.date, r })), ...vs.map(v => ({ d: v.date, v }))]
      .sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : a.v ? -1 : 1);   // same day: the visit after the test
  }
  function visitHTML(v) {
    const soon = v.date > isoToday();
    return `<div class="tl tlv"><button type="button" class="tlvb" data-x="doctor"><b>${esc(fmtDate(v.date))}</b><span class="note"><span>${soon ? "Coming doctor visit" : "Doctor visit"}</span>${v.doctor ? `<span> · ${esc(v.doctor)}</span>` : ""}</span></button></div>`;
  }
  function attention(r) {
    // 3.53: counted like Overview and the Summary (a result in a unit the app doesn't know is judged by the lab's range printed beside it)
    const n = (r.tests || []).filter(t => /^(low|high)$/.test(R.status(t))).length;
    return n ? `<span class="tlbad">${n === 1 ? "1 needs attention" : `${n} need attention`}</span>` : `<span class="tlok">All in range</span>`;
  }
  function render() {
    const st = app.getState(), reports = st.reports || [];
    syncPicked(reports); const canPick = !!window.ResetCompare && reports.length >= 2;
    const hasSample = reports.some(r => r.sample);
    $("hSample").textContent = hasSample ? "Remove sample reports" : "Try sample reports";
    $("hSample").hidden = reports.length > 0 && !hasSample;
    $("hSeg").hidden = !reports.length;
    if (!reports.length) {
      $("hSub").textContent = "";
      $("hBody").innerHTML = `<div class="card empty"><h2>Read your blood report</h2>
        <p class="note">Upload a PDF, photo or screenshot of a lab report (up to 12 pages). The app picks out each result, shows which are out of range, and adjusts your daily habits to match. You can check and correct every number before it's saved.</p>
        <p class="note">Want to see how it works first? Tap <b>Try sample reports</b> for two made-up reports.</p></div>`;
      return;
    }
    // 3.52: once you have your own report, the sample reports are listed but not counted
    const use = R.counted(reports), skipped = reports.length - use.length;
    const S = window.ReportSummary, p = R.plan(use), L = p.latest, keys = Object.keys(L);
    const active = S.sortBad(keys.filter(k => L[k].phase === "active").map(k => ({ ...L[k], key: k })));
    const maint = keys.filter(k => L[k].phase === "maintain"), normal = keys.filter(k => L[k].status === "ok" && L[k].phase !== "maintain"), norange = keys.filter(k => L[k].status === "none");
    const last = [...use].sort((a, b) => a.date < b.date ? 1 : -1)[0]; newest = last.date;
    $("hSub").textContent = `${fmtDate(last.date)}${last.lab ? " · " + last.lab : ""}${last.name ? " · " + last.name : ""}`;
    const today = isoToday(), rt = R.retest(use, today);
    const chip = rt && (rt.due || rt.doctor.length) ? `<button type="button" class="ntchip" data-x="nt"><span class="eyebrow">Next test</span><b>${rt.routine ? "Yearly check-up" : rt.due ? esc((n => n.length > 3 ? n.slice(0, 3).join(", ") + " + " + (n.length - 3) + " more" : n.join(", "))(rt.together.map(i => R.CATALOG[i.key].name.replace(/ \(.*\)/, "")))) : "Ask your doctor"}</b><span>${rt.due ? (rt.overdue ? "overdue · " : "around ") + esc(shortDate(rt.due)) : "doctor's schedule"}</span></button>` : "";
    const adds = Object.values(p.adds), lighter = Object.values(p.tags).filter(t => t.maint).length;
    const planLine = adds.length || lighter || active.length ? `<button type="button" class="planline" data-x="plan">Your plan follows these results${adds.length ? `: ${adds.length} habit${adds.length > 1 ? "s" : ""} added` : ""}${lighter ? `${adds.length ? "," : ":"} some lighter for now` : ""}. <b>See Plan</b></button>` : "";
    const group = (title, ks, openIt, g) => ks.length ? `<details class="rgroup"${g ? ` data-g="${g}"` : ""}${openIt ? " open" : ""}><summary><span class="eyebrow">${title}</span><span class="note">${ks.length}</span></summary><div class="card rlist">${ks.map(k => row(k, L[k])).join("")}</div></details>` : "";
    const rtFull = window.ReportSummary.retestHTML(rt, today, "");
    const ov = `
      ${bannerHTML()}${compareCardHTML(reports)}${banner && window.ResetDoctor ? ResetDoctor.askHTML(banner.id) : ""}
      <div class="glance">
        <div class="stat gt gbad"><svg class="gi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8v5M12 16.5v.5M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg><b class="c-bad">${active.length}</b><span>need attention</span>${S.tileSub("bad", active.filter(t => t.status === "high").length, active.filter(t => t.status === "low").length)}</div>
        <div class="stat gt ggood"><svg class="gi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/></svg><b class="c-good">${maint.length}</b><span>back in range</span></div>
        <div class="stat gt gok"><svg class="gi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg><b>${normal.length}</b><span>normal</span>${S.tileSub("ok", normal.filter(k => S.near({ ...L[k], key: k })).length)}</div>
        ${chip}
      </div>
      ${skipped ? `<p class="note gtnote">${esc(T("Sample reports are not counted now that you have your own report."))}</p>` : ""}
      ${norange.length ? `<p class="note gtnote">${esc((norange.length === 1 ? T("Also 1 result with no range on your report.") : T("Also {n} results with no range on your report.").replace("{n}", norange.length)))} <button type="button" class="nrlink" data-x="norange">${norange.map(k => `<span>${esc(R.CATALOG[k].name)}</span>`).join(", ")}</button></p>` : ""}
      ${active.length ? `<div class="sect crit"><h2 class="h3">Needs attention</h2><div class="card rlist">${active.map(t => row(t.key, L[t.key])).join("")}</div>
        <button type="button" class="btn crall" data-x="all">${esc(T("See all {n} results").replace("{n}", keys.length))}</button></div>` : ""}
      ${window.BodyMap ? window.BodyMap.card(L, row) : ""}
      ${S.prioHTML(active, showAllPrio)}
      ${p.notes.map(n => `<div class="notice"><span><b>${esc(R.CATALOG[n.key].name)}:</b> ${esc(n.text)}</span></div>`).join("")}
      ${S.bigPicture(active)}
      ${window.ResetDoctor ? ResetDoctor.foodHTML() : ""}
      ${S.eatAvoidHTML(active)}
      ${S.questionsHTML(window.BodyMap ? BodyMap.questionsFor(L) : S.questions(Object.values(L), Object.keys(L)))}
      ${planLine}`;
    const all = `<p class="note">Tap a result for what it means, why it happens and what helps.</p>
      ${group("Needs attention", active.map(t => t.key), true)}${group("Back in range", maint, true)}${group("Normal", normal, false)}${group("No range on your report", norange, false, "none")}${urineHTML(use)}${otherHTML(use)}`;
    const tests = `${window.ResetDoctor ? ResetDoctor.testsHTML() : ""}<div id="nextTest" class="sect"><h2 class="h3">When to test again</h2>
        ${rt && rt.due ? `<div class="card ntmini"><div class="big">${rt.overdue ? "Overdue since " : "Around "}${esc(fmtDate(rt.due))}</div><p>${rt.routine ? "A yearly check-up is common practice." : esc(rt.together.map(i => R.CATALOG[i.key].name).join(", "))}</p>
          <details><summary class="linkbtn">See all dates and sources</summary>${rtFull}</details></div>` : rtFull}</div>
      <div class="sect"><h2 class="h3">Your reports <span class="note">${reports.length}</span></h2>${canPick ? `<div class="cmpbar" data-cmpbar><button type="button" class="btn" data-cmp></button><span class="note" data-cmphint></span></div>` : window.ResetCompare && reports.length === 1 ? `<p class="note">Upload one more report to compare them.</p>` : ""}<div class="card" style="padding:2px 14px">
        ${timeline(reports).map(e => e.v ? visitHTML(e.v) : (r => `<div class="tl"><div class="rep">${canPick ? `<label class="pick"><input type="checkbox" data-pick="${r.id}"${picked.includes(r.id) ? " checked" : ""} aria-label="Compare the report from ${esc(fmtDate(r.date))}"></label>` : ""}<div style="flex:1;min-width:0"><b>${esc(fmtDate(r.date))}</b>${r.sample ? '<span class="tag">sample</span>' : ""}<div class="note">${esc(r.lab || "Lab not named")} · ${r.tests.length} results${(r.urine || []).length ? " · <span>urine test</span>" : ""}</div>${who(r)}${attention(r)}${r.sample && skipped ? `<div class="note">${esc(T("Not counted: you have your own report."))}</div>` : ""}${window.ResetDoctor ? ResetDoctor.reportLinksHTML(r.id) : ""}</div>
          <div class="row">${confirmDel === r.id ? `<button class="btn" type="button" data-del-no>Keep</button><button class="btn danger" type="button" data-del-yes="${r.id}">Delete</button>` : `<button class="btn" type="button" data-sum="${r.id}">Summary</button><button class="btn" type="button" data-del="${r.id}" aria-label="Delete report from ${esc(fmtDate(r.date))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>`}</div></div></div>`)(e.r)).join("")}
        <p class="note" style="padding:8px 0">Each report's summary shows it as it was on that date.</p></div></div>
      <button type="button" class="upcard" data-x="upload"><b>Upload a new report</b><span class="note">PDF, photo or screenshot. Up to 12 pages. You check every number before it's saved.</span></button>`;
    $("hBody").innerHTML = `<div class="view" data-pane="ov">${ov}</div><div class="view" data-pane="all">${all}</div><div class="view" data-pane="tests">${tests}</div>`;
    showPane(pane); pickState();
  }

  // 3.19: tick 2 to 4 reports to compare. Ticking only updates the button (no redraw of Results).
  // Starts with your newest two; starts again when a report is added or removed.
  let picked = [], pickedFor = "";
  function syncPicked(reports) {
    const ids = reports.map(r => r.id).sort().join();
    if (ids !== pickedFor) { pickedFor = ids; picked = (window.ResetCompare && ResetCompare.pair(reports)) || []; }
  }
  function pickState() {
    const btn = document.querySelector("#hBody [data-cmp]"), hint = document.querySelector("#hBody [data-cmphint]"); if (!btn) return;
    const reports = app.getState().reports || [], sel = picked.map(id => reports.find(r => r.id === id)).filter(Boolean);
    const mixed = new Set(sel.map(r => !!r.sample)).size > 1, ok = sel.length >= 2 && !mixed;
    btn.textContent = sel.length >= 2 ? `Compare (${sel.length})` : "Compare";
    btn.disabled = !ok; btn.classList.toggle("primary", ok);
    hint.textContent = mixed ? "Sample reports can't be compared with your own reports." : sel.length < 2 ? "Tick 2 to 4 reports to compare." : "";
  }

  // detail panel that slides up from the bottom
  const panel = document.createElement("div");
  panel.className = "panelwrap"; panel.hidden = true;
  panel.innerHTML = `<div class="backdrop" data-x="pclose"></div><div class="panel" role="dialog" aria-modal="true" aria-label="Result details"><div class="grab" aria-hidden="true"></div><button class="btn pclose" type="button" data-x="pclose">Close</button><div id="panelIn"></div></div>`;
  document.body.appendChild(panel);
  function openPanel(k) {
    const reports = R.counted(app.getState().reports || []), L = R.latest(reports), t = { ...L[k], key: k };
    $("panelIn").innerHTML = window.ReportSummary.detailHTML(t, bar, trend, history, reports);
    panel.hidden = false; document.body.style.overflow = "hidden";
    panel.querySelector(".panel").scrollTop = 0; panel.querySelector(".pclose").focus();
  }
  function closePanel() { panel.hidden = true; document.body.style.overflow = ""; }
  panel.addEventListener("click", e => { if (e.target.closest("[data-x='pclose']")) closePanel(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { e.preventDefault(); closePanel(); } });

  $("hBody").addEventListener("click", e => {
    const x = e.target.closest("[data-x]"), sum = e.target.closest("[data-sum]");
    if (x && x.dataset.x === "banner") { banner = null; render(); return; }
    if (x && x.dataset.x === "prio") { showAllPrio = !showAllPrio; render(); return; }
    if (x && x.dataset.x === "nt") { showPane("tests"); return; }
    if (x && x.dataset.x === "all") { showPane("all"); window.scrollTo({ top: 0 }); return; }
    // 3.54: the named results under the count tiles open their group in All results
    if (x && x.dataset.x === "norange") { showPane("all"); const g = document.querySelector('#hBody details[data-g="none"]'); if (g) { g.open = true; g.scrollIntoView({ block: "start" }); } return; }
    if (x && x.dataset.x === "upload") { $("hUpload").click(); return; }
    if (x && x.dataset.x === "doctor" && window.ResetDoctor) { ResetDoctor.open(); return; }
    if (x && x.dataset.x === "plan") { app.show("plan"); return; }
    if (sum) { showSummary(sum.dataset.sum); return; }
    if (e.target.closest("[data-cmp]")) { const reports = app.getState().reports || []; ResetCompare.open([...picked].sort((a, b) => { const x = reports.find(r => r.id === a), y = reports.find(r => r.id === b); return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; })); return; }
    if (e.target.closest("[data-cmp-ov]")) { ResetCompare.open(); return; }
    const cn = e.target.closest("[data-cmp-new]"); if (cn) { ResetCompare.open(null, cn.dataset.cmpNew); return; }
    const m = e.target.closest("[data-m]"), del = e.target.closest("[data-del]"), yes = e.target.closest("[data-del-yes]"), no = e.target.closest("[data-del-no]");
    if (del) { confirmDel = del.dataset.del; render(); return; }
    if (no) { confirmDel = null; render(); return; }
    if (yes) { const st = app.getState(); st.reports = st.reports.filter(r => r.id !== yes.dataset.delYes); confirmDel = null; banner = null; app.save({ reports: true }); app.render(); app.toast("Report deleted"); return; }
    if (m) openPanel(m.dataset.m);
  });
  $("hBody").addEventListener("change", e => {
    const c = e.target.closest("[data-pick]"); if (!c) return;
    const id = c.dataset.pick;
    if (c.checked) {
      if (picked.length >= ResetCompare.MAX) { c.checked = false; app.toast(`You can compare up to ${ResetCompare.MAX} reports.`); return; }
      if (!picked.includes(id)) picked.push(id);
    } else picked = picked.filter(x => x !== id);
    pickState();
  });
  $("hUpload").onclick = () => { $("hFile").value = ""; $("hFile").click(); };
  $("hFile").addEventListener("change", e => { const f = e.target.files; if (f && f.length) startUpload(f); });
  $("hSample").onclick = () => {
    const st = app.getState();
    if ((st.reports || []).some(r => r.sample)) { st.reports = st.reports.filter(r => !r.sample); app.save({ reports: true }); app.render(); app.toast("Sample reports removed"); return; }
    st.reports = [...(st.reports || []), { id: rid(), date: SAMPLE_A.date, added: isoToday(), lab: SAMPLE_A.lab, sample: true, tests: toTests(SAMPLE_A) }, { id: rid(), date: SAMPLE_B.date, added: isoToday(), lab: SAMPLE_B.lab, sample: true, tests: toTests(SAMPLE_B) }];
    app.save({ reports: true }); app.render(); app.toast("Two sample reports added");
  };
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("sheet").hidden) closeSheet(); });

  $("hSeg").addEventListener("click", e => { const b = e.target.closest("[data-pane]"); if (b) showPane(b.dataset.pane); });
  window.HealthUI = { render, openPanel, bar, rangeText, fmtDate, showPane, showSummary, review, openSheet, who };
  render();
})();
