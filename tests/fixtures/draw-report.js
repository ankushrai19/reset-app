// A made-up blood report drawn in the browser (page.evaluate(DRAW)): clear, in two pages, a rough photo, and a picture
// with no results. Returns data URLs. Used by read-check.js and i18n-check.js. Made-up values only.
module.exports = `(() => {
  const ROWS = [["Haemoglobin (Hb)","13.5","g/dL","13.0 - 17.0"],["HbA1c (Glycated Haemoglobin)","6.2 H","%","4.0 - 5.6"],["Glucose Fasting","96","mg/dL","70 - 100"],["Total Cholesterol","212 H","mg/dL","< 200"],["HDL Cholesterol","38 L","mg/dL","> 40"],["LDL Cholesterol","130 H","mg/dL","< 100"],["Triglycerides","158 H","mg/dL","< 150"],["SGPT (ALT)","58 H","U/L","Up to 45"],["Vitamin D (25-OH)","11.2 L","ng/mL","30 - 100"],["Vitamin B12","236","pg/mL","197 - 771"],["TSH","2.30","µIU/mL","0.54 - 5.30"],["Creatinine","0.90","mg/dL","0.70 - 1.20"]];
  const page = (rows, head) => { const c = document.createElement("canvas"); c.width = 1080; c.height = 300 + rows.length * 52; const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#111";
    if (head) { x.font = "bold 34px Arial"; x.fillText("SAMPLE DIAGNOSTICS LABORATORY", 40, 70); x.font = "22px Arial"; x.fillText("Sample Collected On: 12/11/2026   Reported On: 13/11/2026", 40, 155); }
    x.font = "22px Arial"; rows.forEach((r, n) => r.forEach((v, i) => x.fillText(v, [40, 470, 640, 800][i], 250 + n * 52))); return c; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rough = (c, tilt, blur, noise) => { const d = document.createElement("canvas"); d.width = c.width; d.height = c.height; const y = d.getContext("2d");
    y.fillStyle = "#bbb"; y.fillRect(0, 0, d.width, d.height); y.translate(d.width / 2, d.height / 2); y.rotate(tilt); y.translate(-d.width / 2, -d.height / 2);
    y.filter = "blur(" + blur + "px)"; y.drawImage(c, 0, 0); y.setTransform(1, 0, 0, 1, 0, 0); y.filter = "none";
    const im = y.getImageData(0, 0, d.width, d.height); for (let i = 0; i < im.data.length; i += 4) { const n = (rnd() - 0.5) * noise; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; } y.putImageData(im, 0, 0); return d; };
  const selfie = () => { const c = document.createElement("canvas"); c.width = 900; c.height = 1200; const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, 900, 1200); g.addColorStop(0, "#d9a066"); g.addColorStop(1, "#5b6ee1"); x.fillStyle = g; x.fillRect(0, 0, 900, 1200); x.fillStyle = "#f2c9a0"; x.beginPath(); x.arc(450, 520, 260, 0, 7); x.fill(); return c; };
  const png = c => c.toDataURL("image/png"), jpg = c => c.toDataURL("image/jpeg", 0.85);
  return { clear: png(page(ROWS, true)), p1: png(page(ROWS.slice(0, 6), true)), p2: png(page(ROWS.slice(6), false)), rough: jpg(rough(page(ROWS, true), 0.05, 1.6, 70)), selfie: jpg(selfie()) };
})()`;
