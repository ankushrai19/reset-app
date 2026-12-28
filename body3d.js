// 3D body (3.5): a see-through body with real organ shapes (BodyParts3D, CC BY-SA 2.1 JP, see vendor/anatomy/LICENSE.txt).
// Loaded only when the body map card is on screen and the phone supports WebGL; bodymap.js keeps the 2D drawing as
// the fallback. One renderer is moved between the Overview card and the guided tour. Each system glows in the colour of
// its results; organs keep their natural colours. Illustration only, not a scan of the user. No data is stored.
import * as THREE from "./vendor/three/three.module.min.js";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import { GLTFLoader } from "./vendor/three/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/three/meshopt_decoder.module.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const GLOWC = { high: 0xff7a6b, low: 0x6f9bff, ok: 0x4fc48a, maint: 0x4fc48a, none: 0x8a94a6 };
const HOLO = 0x5fd4f4;
// where each system's label points, how the camera looks at it, and which side its label sits
const SYS = {
  thyroid: { short: "Thyroid", anchor: [0.02, 1.392, 0.05], focus: [0, 1.4, 0.03], dist: 0.9, az: 0.3, side: "R" },
  heart: { short: "Heart", anchor: [0.05, 1.24, 0.08], focus: [0.02, 1.234, 0.043], dist: 1.1, az: 0.35, side: "R" },
  liver: { short: "Liver", anchor: [-0.08, 1.14, 0.09], focus: [-0.04, 1.13, 0.045], dist: 1.25, az: -0.5, side: "L" },
  sugar: { short: "Sugar", anchor: [0.04, 1.065, 0.06], focus: [0, 1.06, 0.05], dist: 1.05, az: 0.45, side: "R" },
  kidney: { short: "Kidneys", anchor: [-0.07, 1.05, -0.03], focus: [0, 1.06, -0.01], dist: 1.2, az: Math.PI, side: "L" },
  blood: { short: "Blood", anchor: [0.04, 0.96, 0.02], focus: [0, 1.0, 0.02], dist: 2.0, az: 0.3, side: "R" },
  bones: { short: "Bones", anchor: [-0.1, 0.5, 0.03], focus: [0, 0.62, 0], dist: 1.7, az: -0.3, side: "L" },
  whole: { short: "Whole body", anchor: [0, 1.6, 0], focus: [0, 0.88, 0], dist: 3.5, az: 0, side: "L", nolabel: true }
};
const IDS = Object.keys(SYS);
const HOME = SYS.whole;

// ---------- renderer, camera, controls ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const canvas = renderer.domElement;
canvas.className = "bm3dcv";
canvas.setAttribute("aria-hidden", "true");
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.enablePan = false;
controls.minDistance = 0.45; controls.maxDistance = 4.2;
controls.minPolarAngle = 0.6; controls.maxPolarAngle = 2.3;
controls.autoRotateSpeed = 0.6;
canvas.style.touchAction = "pan-y";   // a vertical swipe still scrolls the page; sideways turns the body

// overlay: labels with leader lines, and the view buttons
const ICON = {
  home: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  iso: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  skin: '<path d="M12 3a4 4 0 0 1 4 4c0 2-1 3-1 4l3 2v8H6v-8l3-2c0-1-1-2-1-4a4 4 0 0 1 4-4z"/>'
};
const btn = (a, label) => `<button type="button" class="bm3b" data-b3="${a}" aria-label="${label}" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[a]}</svg></button>`;
const over = document.createElement("div");
over.className = "bm3dover";
over.innerHTML = `<svg class="bm3dlines" aria-hidden="true">${IDS.map(id => `<path data-ln="${id}" fill="none" stroke-width="1" stroke-opacity=".75"/>`).join("")}</svg>` +
  IDS.filter(id => !SYS[id].nolabel).map(id => `<button type="button" class="bmlab" data-bm="${id}" data-lab="${id}"><i></i><span>${SYS[id].short}</span></button>`).join("") +
  `<a class="bm3dcred" href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en" target="_blank" rel="noopener">Anatomy: BodyParts3D (CC BY-SA)</a>` +
  `<div class="bm3dbtns">${btn("iso", "Isolate organ")}${btn("skin", "Hide skin")}${btn("home", "Whole body view")}</div>`;
const labEl = {}, lnEl = {};
over.querySelectorAll("[data-lab]").forEach(b => { labEl[b.dataset.lab] = b; });
over.querySelectorAll("[data-ln]").forEach(p => { lnEl[p.dataset.ln] = p; });

// ---------- materials ----------
const shared = { uScan: { value: -1 } }, tU = { value: 0 };
const holoVert = `varying vec3 vN; varying vec3 vV; varying float vY; varying vec2 vUv;
  void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0);
  vV = normalize(-mv.xyz); vY = (modelMatrix * vec4(position,1.0)).y; gl_Position = projectionMatrix * mv; }`;
const holoFrag = `uniform vec3 uColor; uniform float uBase, uRim, uOp, uScan, uLines;
  varying vec3 vN; varying vec3 vV; varying float vY;
  void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  float lines = step(0.82, fract(vY * uLines)) * 0.12;
  float scan = smoothstep(0.05, 0.0, abs(vY - uScan));
  float a = (uBase + f * uRim + lines * (0.4 + f) + scan * (0.1 + 0.4 * f)) * uOp;
  gl_FragColor = vec4(uColor * (1.0 + scan * 0.8), a); }`;
function holo(color, base, rim, lines) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uBase: { value: base }, uRim: { value: rim }, uOp: { value: 1 }, uScan: shared.uScan, uLines: { value: lines } },
    vertexShader: holoVert, fragmentShader: holoFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}
const organVert = `varying vec3 vN; varying vec3 vV; varying vec3 vW;
  void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0);
  vV = normalize(-mv.xyz); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * mv; }`;
// lit organ in its natural colour; detail 1 = muscle fibres, 2 = lobules, 3 = smooth gloss; flow = light pulses in vessels
const organFrag = `uniform vec3 uColor, uRim; uniform float uOp, uScan, uFlow, uT, uDetail;
  varying vec3 vN; varying vec3 vV; varying vec3 vW;
  void main(){ vec3 n = normalize(vN), v = normalize(vV);
  vec3 L1 = normalize(vec3(0.4, 0.8, 0.7)), L2 = normalize(vec3(-0.6, 0.2, -0.5));
  float d1 = max(dot(n, L1), 0.0), d2 = max(dot(n, L2), 0.0);
  float f = pow(1.0 - abs(dot(n, v)), 2.5);
  float gloss = uDetail == 3.0 ? 60.0 : 24.0;
  float spec = pow(max(dot(reflect(-L1, n), v), 0.0), gloss) * (uDetail == 3.0 ? 0.55 : 0.3);
  float tex = 1.0;
  if (uDetail == 1.0) tex = 0.86 + 0.14 * sin((vW.y * 0.6 + vW.x * 0.8 + vW.z * 0.3) * 900.0);
  if (uDetail == 2.0) { vec3 q = vW * 260.0; tex = 0.82 + 0.18 * smoothstep(0.2, 0.9, abs(sin(q.x) * sin(q.y) * sin(q.z)) * 2.0); }
  vec3 c = uColor * tex * (0.32 + 0.85 * d1 + 0.3 * d2) + vec3(spec) + uRim * f * 0.55;
  float pulse = uFlow * smoothstep(0.93, 1.0, fract(vW.y * 9.0 - uT * 0.9 + sin(vW.x * 40.0) * 0.2));
  c += vec3(1.0, 0.95, 0.9) * pulse * 0.8;
  c += uRim * smoothstep(0.04, 0.0, abs(vW.y - uScan)) * 0.35;
  gl_FragColor = vec4(c, uOp); }`;
function organMat(color, detail, flow) {
  return new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(color) }, uRim: { value: new THREE.Color(GLOWC.none) }, uOp: { value: 1 }, uScan: shared.uScan, uFlow: { value: flow ? 1 : 0 }, uT: tU, uDetail: { value: detail || 0 } },
    vertexShader: organVert, fragmentShader: organFrag, transparent: true, depthWrite: true });
}
const NAT = { heart: [0xb3313a, 1], liver: [0xa04a38, 3], pancreas: [0xdcae7c, 2], kidneys: [0xa8443c, 3], thyroid: [0xc25c55, 2], arteries: [0xd2303a, 0], veins: [0x3566d8, 0] };
const glowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,0.9)"); r.addColorStop(0.35, "rgba(255,255,255,0.25)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();

// ---------- the body ----------
const V = (x, y, z) => new THREE.Vector3(x, y, z || 0);
const body = new THREE.Group(); scene.add(body);
const bodyMat = holo(HOLO, 0.012, 0.6, 70);
const organs = {};
for (const id of IDS) { organs[id] = { mats: [], glows: [], meshes: [], group: new THREE.Group(), st: "none", op: 1, target: 1 }; body.add(organs[id].group); }
function glow(o, pos, size) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: GLOWC.none, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.position.set(...pos); sp.scale.setScalar(size); o.group.add(sp); o.glows.push(sp);
}
const sphere = new THREE.SphereGeometry(1, 32, 24);
// the thyroid gland is not in BodyParts3D: two small lobes drawn just below the thyroid cartilage
{ const o = organs.thyroid, m = organMat(NAT.thyroid[0], NAT.thyroid[1]); o.mats.push(m);
  const lobe = (pos, scale, rz) => { const x = new THREE.Mesh(sphere, m); x.position.set(...pos); x.scale.set(...scale); x.rotation.z = rz; x.userData.sys = "thyroid"; o.group.add(x); o.meshes.push(x); };
  lobe([-0.017, 1.392, 0.04], [0.012, 0.022, 0.01], 0.25); lobe([0.017, 1.392, 0.04], [0.012, 0.022, 0.01], -0.25); lobe([0, 1.385, 0.047], [0.012, 0.006, 0.006], 0);
  glow(o, [0, 1.39, 0.045], 0.1); }
const GLOW = { heart: [[0.02, 1.234, 0.045], 0.26], liver: [[-0.045, 1.134, 0.05], 0.3], sugar: [[0, 1.06, 0.05], 0.2], kidney: [[0, 1.06, -0.01], 0.3], bones: [[0, 0.6, 0], 0.5], whole: [[0, 1.6, 0], 0.32] };
for (const [id, [p, sz]] of Object.entries(GLOW)) glow(organs[id], p, sz);
// the dataset's vessels stop at the trunk: arm and leg vessels are drawn along the bones
{ const o = organs.blood;
  const vFrag = `uniform vec3 uColor; uniform float uT, uOp; varying vec2 vUv; varying vec3 vN;
    void main(){ float l = 0.35 + 0.65 * max(dot(normalize(vN), normalize(vec3(0.4,0.8,0.7))), 0.0);
    float p = smoothstep(0.9, 1.0, fract(vUv.x * 7.0 - uT * 0.8));
    gl_FragColor = vec4(uColor * l + vec3(1.0, 0.95, 0.9) * p * 0.9, uOp); }`;
  const tube = (pts, color, r) => {
    const m = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(color) }, uT: tU, uOp: { value: 1 } }, vertexShader: holoVert, fragmentShader: vFrag, transparent: true });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), 48, r, 8), m);
    mesh.userData.sys = "blood"; o.group.add(mesh); o.meshes.push(mesh); o.mats.push(m);
  };
  for (const sx of [-1, 1]) {
    const x = v => v * -sx;   // the body's right side is negative x
    tube([[x(0.07), 1.36, 0], [x(0.14), 1.34, 0], [x(0.18), 1.2, 0], [x(0.205), 1.04, 0.012], [x(0.235), 0.93, 0.03], [x(0.26), 0.8, 0.04], [x(0.264), 0.74, 0.045]], NAT.arteries[0], 0.0035);
    tube([[x(0.075), 1.355, -0.012], [x(0.145), 1.33, -0.014], [x(0.19), 1.2, -0.016], [x(0.215), 1.04, -0.006], [x(0.25), 0.93, 0.012], [x(0.272), 0.8, 0.02], [x(0.272), 0.74, 0.03]], NAT.veins[0], 0.0033);
    tube([[x(0.06), 0.93, 0.03], [x(0.08), 0.82, 0.03], [x(0.07), 0.62, 0.015], [x(0.06), 0.42, -0.02], [x(0.07), 0.25, -0.02], [x(0.075), 0.08, -0.01], [x(0.09), 0.03, 0.05]], NAT.arteries[0], 0.0042);
    tube([[x(0.045), 0.93, 0.02], [x(0.065), 0.82, 0.018], [x(0.058), 0.62, 0], [x(0.048), 0.42, -0.035], [x(0.058), 0.25, -0.034], [x(0.062), 0.08, -0.022], [x(0.08), 0.03, 0.04]], NAT.veins[0], 0.004);
  } }
let heartPivot = null, lungPivot = null, skin = null;
const ctx = [];   // lungs and thyroid cartilage: shown for context, hidden when one organ is isolated
const MAP = { heart: "heart", liver: "liver", pancreas: "sugar", kidneys: "kidney", arteries: "blood", veins: "blood", skeleton: "bones" };
const ready = new Promise((res, rej) => {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(new URL("./vendor/anatomy/body.glb", import.meta.url).href, gltf => {
    const parts = {}; gltf.scene.traverse(n => { if (n.isMesh) parts[n.parent && n.parent.name ? n.parent.name : n.name] = n; });
    const take = (name, mat, parent) => { const m = parts[name]; if (!m) throw new Error("missing " + name); m.material = mat; parent.attach(m); return m; };
    try {
      skin = take("skin", bodyMat, body); skin.renderOrder = 3;
      const lung = take("lungs", holo(0xd88f9a, 0.015, 0.35, 0), body); ctx.push(lung);
      lungPivot = new THREE.Group(); lungPivot.position.set(0, 1.23, 0.015); body.add(lungPivot); lungPivot.attach(lung);
      ctx.push(take("thyroidcart", holo(0x8fb8d8, 0.02, 0.5, 0), body));
      for (const [name, id] of Object.entries(MAP)) {
        const o = organs[id];
        const mat = id === "bones" ? holo(0xcfd8e6, 0.008, 0.38, 0) : organMat(NAT[name][0], NAT[name][1], id === "blood");
        o.mats.push(mat);
        const m = take(name, mat, o.group); m.userData.sys = id; o.meshes.push(m);
        if (id === "bones") m.renderOrder = 1;
        if (id === "heart") { heartPivot = new THREE.Group(); heartPivot.position.set(0.02, 1.234, 0.043); o.group.add(heartPivot); heartPivot.attach(m); }
      }
      paint(); dim(); res();
    } catch (e) { rej(e); }
  }, undefined, rej);
});
// floating particles and scanner rings
let dust;
{ const n = 220, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = 0.4 + Math.random() * 0.9, a = Math.random() * Math.PI * 2; pos.set([Math.cos(a) * r, Math.random() * 1.9, Math.sin(a) * r], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  dust = new THREE.Points(g, new THREE.PointsMaterial({ color: HOLO, size: 0.006, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust); }
const flat = (geo, op, pos, rx, sc) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: HOLO, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(...pos); m.rotation.x = rx; if (sc) m.scale.set(...sc); scene.add(m); return m; };
const scanRing = flat(new THREE.TorusGeometry(0.36, 0.0035, 8, 120), 0.55, [0, 1, 0], Math.PI / 2, [1, 1, 0.75]);
flat(new THREE.RingGeometry(0.42, 0.44, 96), 0.25, [0, 0.01, 0], -Math.PI / 2);
flat(new THREE.CircleGeometry(0.42, 64), 0.05, [0, 0.008, 0], -Math.PI / 2);

// ---------- state ----------
let host = null, mode = "card", focusId = null, iso = false, skinOff = false, onPick = null, fly = null, spin = !reduce.matches, visible = true;
const states = Object.fromEntries(IDS.map(id => [id, "none"]));
function paint() {
  for (const id of IDS) {
    const o = organs[id], c = new THREE.Color(GLOWC[states[id]]);
    o.st = states[id];
    for (const g of o.glows) g.material.color.copy(c);
    for (const m of o.mats) if (m.uniforms.uRim && m.uniforms.uRim.value.isColor) m.uniforms.uRim.value.copy(c);
    const lab = labEl[id];
    if (lab) lab.className = "bmlab s-" + (states[id] === "maint" ? "ok" : states[id]);
    if (lnEl[id]) lnEl[id].setAttribute("class", "s-" + (states[id] === "maint" ? "ok" : states[id]));
  }
}
function dim() {
  const sel = focusId && focusId !== "whole" ? focusId : null;
  for (const id of IDS) organs[id].target = !sel || id === sel ? 1 : iso ? 0 : id === "bones" ? 0.08 : 0.18;
  bodyMat.uniforms.uOp.value = skinOff || (sel && iso) ? 0 : sel ? 0.22 : 1;
  if (skin) skin.visible = bodyMat.uniforms.uOp.value > 0;
  for (const m of ctx) { m.visible = !(sel && iso); m.material.uniforms.uOp.value = sel ? 0.5 : 1; }
  const ib = over.querySelector('[data-b3="iso"]'), sb = over.querySelector('[data-b3="skin"]');
  ib.hidden = !sel; ib.setAttribute("aria-pressed", String(!!(sel && iso)));
  sb.setAttribute("aria-pressed", String(skinOff));
  sb.setAttribute("aria-label", skinOff ? "Show skin" : "Hide skin");
}
function goTo(v, now) {
  const t = V(...v.focus), p = new THREE.Vector3().setFromSpherical(new THREE.Spherical(v.dist, Math.PI / 2 - 0.08, v.az)).add(t);
  if (now || reduce.matches) { camera.position.copy(p); controls.target.copy(t); fly = null; return; }
  fly = { t0: performance.now(), from: camera.position.clone(), to: p, ft: controls.target.clone(), tt: t, d: 1100 };
}
const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
function focus(id, now) {
  if (id !== focusId) iso = false;
  focusId = id && id !== "whole" ? id : null;
  spin = !focusId && !reduce.matches && mode === "card";
  dim(); goTo(focusId ? SYS[focusId] : HOME, now);
}

// ---------- labels ----------
const tmp = new THREE.Vector3();
function placeLabels() {
  if (!host) return;
  const w = host.clientWidth, h = host.clientHeight, cols = { L: [], R: [] }, pts = {};
  for (const id of IDS) {
    const s = SYS[id]; if (s.nolabel) continue;
    tmp.set(...s.anchor).applyMatrix4(body.matrixWorld).project(camera);
    const p = pts[id] = { id, side: s.side, sx: (tmp.x * 0.5 + 0.5) * w, sy: (-tmp.y * 0.5 + 0.5) * h };
    const inView = tmp.z < 1 && p.sx > -20 && p.sx < w + 20 && p.sy > 20 && p.sy < h - 20;
    const show = mode === "tour" ? id === focusId : inView && (!focusId || id === focusId);
    if (show && inView) cols[s.side].push(p);
  }
  const top = mode === "tour" ? 14 : 64, gap = 40, bottom = mode === "tour" ? h - 14 : h - 64;
  for (const side of ["L", "R"]) {
    const list = cols[side].sort((a, b) => a.sy - b.sy);
    let y = top + 18; for (const p of list) { p.ly = Math.max(y, Math.min(p.sy, bottom - 18)); y = p.ly + gap; }
    for (let i = list.length - 1; i >= 0; i--) { const lim = i === list.length - 1 ? bottom - 18 : list[i + 1].ly - gap; if (list[i].ly > lim) list[i].ly = lim; }
  }
  for (const id of IDS) {
    const el = labEl[id], ln = lnEl[id], p = pts[id];
    if (!el) { ln.setAttribute("d", ""); continue; }
    const shown = p && cols[p.side].includes(p);
    el.hidden = !shown; el.classList.toggle("sel", id === focusId);
    el.tabIndex = mode === "tour" ? -1 : 0;
    if (!shown) { ln.setAttribute("d", ""); continue; }
    const lw = el.offsetWidth, lx = p.side === "L" ? 10 : w - 10 - lw;
    el.style.transform = `translate(${lx}px,${p.ly - el.offsetHeight / 2}px)`;
    const ex = p.side === "L" ? lx + lw : lx;
    ln.setAttribute("d", `M${ex},${p.ly} L${(ex + p.sx) / 2},${p.ly} L${p.sx},${p.sy}`);
  }
}

// ---------- input ----------
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || mode !== "card") return;
  const r = canvas.getBoundingClientRect();
  ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(IDS.flatMap(id => organs[id].op > 0.05 ? organs[id].meshes : []), false)[0];
  if (hit && onPick) onPick(hit.object.userData.sys);
});
controls.addEventListener("start", () => { fly = null; spin = false; });
over.addEventListener("click", e => {
  const b = e.target.closest("[data-b3]"); if (!b) return;
  const a = b.dataset.b3;
  if (a === "home") { if (mode === "card" && onPick) onPick("whole"); else goTo(focusId ? SYS[focusId] : HOME); }
  else if (a === "iso") { iso = !iso; dim(); }
  else if (a === "skin") { skinOff = !skinOff; dim(); }
});

// ---------- loop: runs only while the 3D view is on screen ----------
function resize() { if (!host) return; const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
const ro = new ResizeObserver(resize);
const io = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); loop(); });
const clock = new THREE.Clock();
let frames = 0;   // frames drawn so far (tests wait for the view to draw before they compare pictures)
function frame() {
  const t = clock.getElapsedTime(), still = reduce.matches;
  tU.value = still ? 0 : t;
  if (fly) {
    const k = Math.min(1, (performance.now() - fly.t0) / fly.d), e = ease(k);
    camera.position.lerpVectors(fly.from, fly.to, e); controls.target.lerpVectors(fly.ft, fly.tt, e);
    if (k >= 1) fly = null;
  }
  controls.autoRotate = spin && !fly && !still;
  controls.update();
  const y = still ? -1 : 0.05 + (Math.sin(t * 0.55) * 0.5 + 0.5) * 1.7;
  shared.uScan.value = y; scanRing.position.y = y; scanRing.visible = !still && !focusId;
  for (const id of IDS) {
    const o = organs[id];
    o.op += (o.target - o.op) * (still ? 1 : 0.12);
    const pulse = still || o.st === "ok" || o.st === "maint" || o.st === "none" ? 1 : 0.8 + 0.2 * Math.sin(t * 3);
    for (const m of o.mats) m.uniforms.uOp.value = o.op;
    o.group.visible = o.op > 0.01;
    for (const g of o.glows) g.material.opacity = (o.st === "none" ? 0.12 : o.st === "ok" || o.st === "maint" ? 0.22 : 0.45) * o.op * pulse;
  }
  if (heartPivot && !still) { const b = t * 1.2 % 1; heartPivot.scale.setScalar(1 + (b < 0.12 ? Math.sin(b / 0.12 * Math.PI) * 0.06 : 0)); }
  if (lungPivot && !still) { const k = Math.sin(t * 1.3); lungPivot.scale.set(1 + k * 0.015, 1 + k * 0.02, 1 + k * 0.015); }
  if (!still) dust.rotation.y = t * 0.02;
  renderer.render(scene, camera);
  placeLabels();
  frames++;
}
let looping = false;
function loop() { looping = !!(host && host.isConnected && visible && !document.hidden); renderer.setAnimationLoop(looping ? frame : null); }
document.addEventListener("visibilitychange", loop);
reduce.addEventListener("change", () => { spin = !reduce.matches && !focusId && mode === "card"; });

// Put the 3D view into `el` (an empty box). opts: { states: {id: "high"|"low"|"ok"|"maint"|"none"}, focus, mode: "card"|"tour", onPick }
function attach(el, opts = {}) {
  if (host && host !== el) { ro.unobserve(host); io.unobserve(host); }
  const first = !host;
  host = el; mode = opts.mode || "card"; onPick = opts.onPick || null;
  Object.assign(states, opts.states || {});
  el.append(canvas, over);
  over.classList.toggle("tour", mode === "tour");
  ro.observe(el); io.observe(el); resize(); paint();
  focus(opts.focus || null, first || opts.now);
  loop();
}
function detach(el) { if (host === el) { ro.unobserve(el); io.unobserve(el); host = null; loop(); } }

window.Body3D = { ready, attach, detach, focus, SYS, // for tests: frames drawn, whether the loop runs, and which way the camera faces (radians)
  get frames() { return frames; }, get looping() { return looping; }, get turn() { return controls.getAzimuthalAngle(); } };
