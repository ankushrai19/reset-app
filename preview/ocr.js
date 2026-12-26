// ResetOCR (3.26): reads the text of a report photo or screenshot on the phone, with Tesseract (vendor/tesseract,
// Apache 2.0). Nothing is sent anywhere. The library (about 7 MB) is fetched the first time a photo is read and then
// kept for offline use (sw.js keeps it in its own cache, so app updates don't fetch it again).
//   ResetOCR.read(images, onProgress) → [{ text, conf }] lines, top to bottom, page after page
// images: canvases (one per page). onProgress(page, of, fraction).
(function () {
  const BASE = new URL("./vendor/tesseract/", document.baseURI).href;
  let lib = null, worker = null;
  function loadLib() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!lib) lib = new Promise((ok, no) => {
      const s = document.createElement("script"); s.src = BASE + "tesseract.min.js";
      s.onload = () => (window.Tesseract ? ok(window.Tesseract) : no(new Error("ocr-load")));
      s.onerror = () => { lib = null; no(new Error("ocr-load")); };
      document.head.appendChild(s);
    });
    return lib;
  }
  let report = () => {};
  async function getWorker() {
    if (worker) return worker;
    const T = await loadLib();
    worker = await T.createWorker("eng", 1, {
      workerPath: BASE + "worker.min.js", corePath: BASE, langPath: BASE, gzip: true, workerBlobURL: false,
      cacheMethod: "write", logger: m => { if (m && m.status === "recognizing text") report(m.progress || 0); }
    });
    // one block of rows: keeps a test's name, value, unit and range on one line (tables read row by row)
    await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    return worker;
  }
  // grey, and big enough for small screenshot text (Tesseract reads best at about 2000 px wide)
  function prep(src) {
    const w0 = src.width, h0 = src.height, f = Math.max(1, Math.min(2.5, 2000 / w0));
    const c = document.createElement("canvas"); c.width = Math.round(w0 * f); c.height = Math.round(h0 * f);
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.filter = "grayscale(1) contrast(1.2)"; x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  async function read(images, onProgress) {
    const out = [];
    for (let p = 0; p < images.length; p++) {
      report = f => onProgress && onProgress(p + 1, images.length, f);
      report(0);
      const w = await getWorker();
      const { data } = await w.recognize(prep(images[p]), {}, { blocks: true, text: true });
      for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const l of para.lines || []) {
        const text = (l.text || "").replace(/\s+/g, " ").trim();
        // how sure it was of each word: a number it was unsure of (a missed decimal point) is flagged for checking
        if (text) out.push({ text, conf: Math.round(l.confidence), words: (l.words || []).map(w => ({ t: (w.text || "").trim(), c: Math.round(w.confidence) })) });
      }
      report(1);
    }
    return out;
  }
  async function stop() { if (worker) { const w = worker; worker = null; await w.terminate(); } }
  window.ResetOCR = { read, stop };
})();
