const CACHE = "reset-v59";
// 3.26: the photo reader (about 7 MB) is not fetched at install: only when a photo is first read, then kept in its own
// cache that app updates leave alone (bump OCR only when vendor/tesseract changes)
const OCR = "reset-ocr-1";
const FILES = ["./", "./index.html", "./i18n.js", "./i18n-hi.js", "./sync.js", "./firebase.js", "./rules.js", "./steps.js", "./charts.js", "./summary.js", "./bodymap.js", "./doctor.js", "./medicines.js", "./medspage.js", "./data/janaushadhi.json", "./weight.js", "./body3d.js", "./vendor/three/three.module.min.js", "./vendor/three/OrbitControls.js", "./vendor/three/GLTFLoader.js", "./vendor/three/BufferGeometryUtils.js", "./vendor/three/meshopt_decoder.module.js", "./vendor/anatomy/body.glb", "./health.js", "./urine.js", "./reportparse.js", "./ocr.js", "./compare.js", "./search.js", "./pdftext.js", "./vendor/pdf.min.mjs", "./vendor/pdf.worker.min.mjs", "./vendor/fonts/inter-latin.woff2", "./vendor/fonts/space-grotesk-latin.woff2", "./vendor/fonts/noto-sans-devanagari.woff2", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-192-maskable.png", "./icon-512-maskable.png", "./icon-180.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  // 3.22: a preview copy (./preview/) keeps its own caches: only the app's own old caches are deleted
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== OCR && !k.startsWith("reset-preview-")).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Only the app's own files are cached. Google sign-in and database traffic go straight to the network.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // 3.22: the preview copy in ./preview/ has its own service worker; never mix its pages into the app's offline copy
  if (url.pathname.startsWith(new URL("./preview/", location).pathname)) return;
  // the photo reader's files never change under the same name: from its own cache when there, else fetched once
  if (url.pathname.includes("/vendor/tesseract/")) {
    e.respondWith(caches.open(OCR).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put("./index.html", copy)); } return r; })
      .catch(() => caches.match("./index.html")));
    return;
  }
  // Network first for app code so updates arrive; cache as the offline fallback.
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
