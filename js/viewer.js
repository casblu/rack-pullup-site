// Interactive 3D model: built procedurally to the research concept dimensions (inches → metres).
import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";
import { RoundedBoxGeometry } from "./vendor/RoundedBoxGeometry.js";

const IN = 0.0254;
const $ = (s) => document.querySelector(s);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (t) => t * t * (3 - 2 * t);

/* ───────────────────────── procedural textures ───────────────────────── */
function canvasTex(w, h, draw, srgb = false) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noiseTex() {
  return canvasTex(128, 128, (g, w, h) => {
    const d = g.createImageData(w, h);
    for (let i = 0; i < d.data.length; i += 4) { const v = 110 + Math.random() * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  });
}
function woodTex() {
  return canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = "#c9985f"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const n = Math.sin(y * 0.19 + Math.sin(y * 0.047) * 3.1) * 0.5 + Math.sin(y * 0.53) * 0.2 + (Math.random() - 0.5) * 0.35;
      g.fillStyle = n > 0 ? `rgba(120,72,30,${0.05 + n * 0.16})` : `rgba(255,214,160,${0.04 + -n * 0.1})`;
      g.fillRect(0, y, w, 1);
    }
    g.lineWidth = 1;
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * h, x = Math.random() * w, len = 120 + Math.random() * 520, a = 0.05 + Math.random() * 0.12;
      g.strokeStyle = `rgba(92,52,20,${a})`; g.beginPath(); g.moveTo(x, y);
      g.bezierCurveTo(x + len * 0.3, y + (Math.random() - 0.5) * 4, x + len * 0.7, y + (Math.random() - 0.5) * 4, x + len, y + (Math.random() - 0.5) * 3);
      g.stroke();
    }
  }, true);
}
function knurlTex() {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = "#555"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#fff"; g.lineWidth = 5;
    for (let k = -3; k <= 3; k++) {
      g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 64, 64); g.stroke();
      g.beginPath(); g.moveTo(k * 32 + 64, 0); g.lineTo(k * 32, 64); g.stroke();
    }
  });
}

/* ───────────────────────── materials & mesh helpers ───────────────────────── */
function makeMaterials() {
  const noise = noiseTex(); noise.repeat.set(3, 3);
  const knurl = knurlTex(); knurl.repeat.set(16, 22);
  const wood = woodTex();
  return {
    steel: new THREE.MeshPhysicalMaterial({ color: 0x1a1b1e, roughness: 0.6, metalness: 0.5, bumpMap: noise, bumpScale: 0.35, clearcoat: 0.06, clearcoatRoughness: 0.7 }),
    bar: new THREE.MeshPhysicalMaterial({ color: 0x232427, roughness: 0.36, metalness: 0.78, clearcoat: 0.1, clearcoatRoughness: 0.5 }),
    knurl: new THREE.MeshStandardMaterial({ color: 0x2c2d31, roughness: 0.46, metalness: 0.85, bumpMap: knurl, bumpScale: 2.4 }),
    oak: new THREE.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: 0.5, roughness: 0.56, metalness: 0 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.95, metalness: 0 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xb98563, roughness: 0.7 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x1d1612, roughness: 0.9 }),
    tee: new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.92 }),
    shorts: new THREE.MeshStandardMaterial({ color: 0x232427, roughness: 0.9 }),
    hanger: new THREE.MeshStandardMaterial({ color: 0xb98a58, roughness: 0.55 }),
    dimline: new THREE.LineBasicMaterial({ color: 0x9a6a38, depthTest: false, transparent: true }),
  };
}
let M;

function shadowed(m) { m.castShadow = true; m.receiveShadow = true; return m; }
function rbox(w, h, d, mat, r = 0.14) {
  const rad = Math.max(0.005, Math.min(r, Math.min(w, h, d) / 2 - 0.005));
  return shadowed(new THREE.Mesh(new RoundedBoxGeometry(w * IN, h * IN, d * IN, 2, rad * IN), mat));
}
function place(m, x, y, z) { m.position.set(x * IN, y * IN, z * IN); return m; }
function cyl(r, len, axis, mat, seg = 36) {
  const g = new THREE.CylinderGeometry(r * IN, r * IN, len * IN, seg, 1);
  if (axis === "x") g.rotateZ(Math.PI / 2); else if (axis === "z") g.rotateX(Math.PI / 2);
  return shadowed(new THREE.Mesh(g, mat));
}
function between(a, b, make) {
  const A = V3(...a).multiplyScalar(IN), B = V3(...b).multiplyScalar(IN);
  const len = A.distanceTo(B), m = make(len / IN);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V3(0, 1, 0), B.sub(A).normalize());
  return m;
}
const strut = (a, b, w, mat = M.steel) => between(a, b, (l) => rbox(w, l, w, mat, 0.12));
const rod = (a, b, r, mat = M.steel) => between(a, b, (l) => cyl(r, l, "y", mat, 28));

// triangular gusset plate in the XY plane, thickness along z (inches). pts are [x,y] pairs.
function gusset(pts, thick = 0.3) {
  const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x * IN, y * IN) : sh.moveTo(x * IN, y * IN)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick * IN, bevelEnabled: false });
  g.translate(0, 0, -thick * IN / 2);
  return shadowed(new THREE.Mesh(g, M.steel));
}
// gusset between foot and upright in the YZ plane (thickness along x)
function footGusset(zdir, yBase, w = 8, h = 11, thick = 0.3) {
  const m = gusset([[0, 0], [w, 0], [0, h]], thick);
  m.geometry.rotateY(-Math.PI / 2); // shape x -> world +z
  if (zdir < 0) m.geometry.rotateY(Math.PI);
  m.position.set(0, yBase * IN, zdir * 1 * IN);
  return m;
}

function knurlPair(group, y, z, halfSpan = 22) {
  for (const s of [-1, 1]) group.add(place(cyl(0.965, 8, "x", M.knurl), s * 14, y, z));
}
function barWithGussets(group, { y, z, xin, gy = 7 }) {
  group.add(place(cyl(0.95, xin * 2, "x", M.bar), 0, y, z));
  knurlPair(group, y, z);
  for (const s of [-1, 1]) {
    const g = gusset([[s * xin, y - 0.95], [s * xin, y - 0.95 - gy], [s * (xin - 6), y - 0.95]]);
    g.position.z = z * IN; group.add(g);
  }
}

/* ───────────────────────── clothes ───────────────────────── */
function garmentGeometry(kind) {
  const sh = new THREE.Shape();
  const P = kind === "coat"
    ? [[-4, -0.6], [-10.2, -3.4], [-13.2, -27], [-10.2, -28], [-9.2, -10.5], [-10.4, -40], [10.4, -40], [9.2, -10.5], [10.2, -28], [13.2, -27], [10.2, -3.4], [4, -0.6]]
    : [[-3.4, -0.6], [-9.6, -3.4], [-15.2, -13.2], [-12.6, -14.8], [-8.6, -9], [-8.8, -27], [8.8, -27], [8.6, -9], [12.6, -14.8], [15.2, -13.2], [9.6, -3.4], [3.4, -0.6]];
  sh.moveTo(P[0][0] * IN, P[0][1] * IN);
  for (let i = 1; i < P.length; i++) sh.lineTo(P[i][0] * IN, P[i][1] * IN);
  const n = P.length - 1;
  sh.quadraticCurveTo(0, -3.4 * IN, P[0][0] * IN, P[0][1] * IN);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.55 * IN, bevelEnabled: true, bevelThickness: 0.28 * IN, bevelSize: 0.28 * IN, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, -3.0 * IN, -0.27 * IN);
  return g;
}
function hangerGroup() {
  const g = new THREE.Group();
  const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.78 * IN, 0.1 * IN, 8, 24, Math.PI * 1.5), M.hanger));
  ring.rotation.z = -Math.PI / 4; // opening faces down
  g.add(ring);
  const neck = cyl(0.1, 2.3, "y", M.hanger, 8); neck.position.set(0, -1.8 * IN, 0); g.add(neck);
  for (const s of [-1, 1]) g.add(rod([0, -2.9, 0], [s * 8, -3.9, 0], 0.11, M.hanger));
  g.add(place(cyl(0.11, 16, "x", M.hanger, 8), 0, -3.9, 0));
  return g;
}
const PALETTE = [0xe9e4d8, 0x3a4150, 0xb8a58a, 0x6f7f72, 0x2b2c30, 0x9aa7b4, 0xc2b8a6, 0x7a4b3a, 0xd8d2c4, 0x4d5560];
let GEO, HGEO;
function buildClothes(spec) {
  if (!GEO) { GEO = { shirt: garmentGeometry("shirt"), coat: garmentGeometry("coat") }; }
  const group = new THREE.Group();
  const items = [];
  const span = spec.x1 - spec.x0, n = Math.floor(span / 2.45);
  const step = span / n;
  for (let i = 0; i < n; i++) {
    const it = new THREE.Group();
    it.add(hangerGroup());
    const kind = i % 6 === 2 ? "coat" : "shirt";
    const col = PALETTE[(i * 3 + (i >> 1)) % PALETTE.length];
    const mat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.92, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.35) });
    const mesh = shadowed(new THREE.Mesh(GEO[kind], mat));
    it.add(mesh);
    it.rotation.y = Math.PI / 2 + (Math.random() - 0.5) * 0.12;
    const home = spec.x0 + step * (i + 0.5);
    const half = Math.ceil(n / 2);
    const aside = i < half ? spec.x0 + 0.9 + i * 1.2 : spec.x1 - 0.9 - (n - 1 - i) * 1.2;
    it.position.x = home * IN;
    items.push({ obj: it, home: home * IN, aside: aside * IN });
    group.add(it);
  }
  group.position.set(0, spec.y * IN, spec.z * IN);
  return { group, items };
}
function folded(group, x, y, z) {
  const cols = [0xd9d1bf, 0x4b5563, 0x8a6d55];
  cols.forEach((c, i) => { const b = rbox(14, 2.4, 11, new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }), 0.8); group.add(place(b, x + (i % 2) * 0.4, y + 1.2 + i * 2.4, z)); });
}
function sneakers(group, x, y, z) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.8 });
  for (const s of [-1, 1]) {
    group.add(place(rbox(3.9, 1, 10.5, M.rubber, 0.4), x + s * 2.6, y + 0.5, z));
    group.add(place(rbox(3.6, 2.6, 9.6, mat, 1), x + s * 2.6, y + 2.2, z - 0.3));
  }
}

/* ───────────────────────── dimension callouts ───────────────────────── */
function makeDims(group, layer, defs) {
  const dg = new THREE.Group(); dg.renderOrder = 5; group.add(dg);
  const labels = [];
  for (const d of defs) {
    const el = document.createElement("div"); el.className = "dim" + (d.pt ? " pt" : ""); el.textContent = d.label; layer.appendChild(el);
    let line = null;
    if (d.a) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(18), 3));
      line = new THREE.LineSegments(geo, M.dimline); line.renderOrder = 5; line.frustumCulled = false; dg.add(line);
    }
    labels.push({ d, el, line });
  }
  return { dg, labels };
}
function updateDimLine(L, depthExt = 0) {
  const d = L.d; if (!L.line) return;
  const a = d.a(depthExt).clone(), b = d.b(depthExt).clone();
  const t = d.tick.clone().multiplyScalar(2.2 * IN);
  const arr = L.line.geometry.attributes.position.array;
  [a, b, a.clone().sub(t), a.clone().add(t), b.clone().sub(t), b.clone().add(t)].forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
  L.line.geometry.attributes.position.needsUpdate = true;
  L.mid = a.add(b).multiplyScalar(0.5);
}

/* ───────────────────────── concept builders ───────────────────────── */
function buildA(layer) {
  const g = new THREE.Group(); const FY = 0.45;
  const outriggers = [];
  for (const s of [-1, 1]) {
    const x = s * 23;
    g.add(place(rbox(3, 2, 36, M.steel), x, FY + 1, 0));
    for (const z of [-16.4, 16.4]) g.add(place(cyl(0.95, FY, "y", M.rubber, 20), x, FY / 2, z));
    const uh = 86 - FY - 2;
    g.add(place(rbox(2, uh, 2, M.steel), x, FY + 2 + uh / 2, 0));
    for (const z of [-1, 1]) { const fg = footGusset(z, FY + 2, 7, 10); fg.position.x = x * IN; g.add(fg); }
    // rail arm + brace
    g.add(place(rbox(1.5, 1.5, 9, M.steel), x, 68, -5.5));
    g.add(strut([x, 57, -1], [x, 67, -9], 1.2));
    // outriggers (telescoping, front and back)
    for (const dir of [-1, 1]) {
      const o = new THREE.Group();
      o.add(place(rbox(2, 1.5, 11, M.steel), 0, FY + 1, 0));
      o.add(place(rbox(2.3, 1.7, 0.5, M.rubber, 0.2), 0, FY + 1, dir * 5.6));
      o.add(place(cyl(0.9, FY + 0.3, "y", M.rubber, 20), 0, (FY + 0.3) / 2, dir * 4.2));
      o.userData = { x: x * IN, dir, stowed: dir * 12.5 * IN, out: dir * 22.5 * IN, t: 0 };
      o.position.set(o.userData.x, 0, o.userData.stowed);
      outriggers.push(o); g.add(o);
    }
  }
  barWithGussets(g, { y: 84, z: 0, xin: 22 });
  g.add(place(cyl(0.625, 46, "x", M.bar), 0, 68, -9));
  for (const z of [-12.5, 12.5]) g.add(place(rbox(44, 1.5, 1.5, M.steel), 0, 11, z));
  g.add(place(rbox(43.8, 1, 28, M.oak, 0.12), 0, 12.25, 0));
  folded(g, -11, 12.75, 1); sneakers(g, 12, 12.75, 1);
  const clothes = buildClothes({ x0: -21.4, x1: 21.4, y: 68, z: -9 });
  g.add(clothes.group);
  const dimsDef = [
    { label: "86 in", a: () => V3(31 * IN, 0, 20 * IN), b: () => V3(31 * IN, 86 * IN, 20 * IN), tick: V3(1, 0, 0) },
    { label: "48 in", a: () => V3(-24 * IN, 0, 23 * IN), b: () => V3(24 * IN, 0, 23 * IN), tick: V3(0, 0, 1) },
    { label: "36 in", dyn: (e) => (e ? "56 in with outriggers" : "36 in deep"), a: (e) => V3(-32 * IN, 0, -(18 + e) * IN), b: (e) => V3(-32 * IN, 0, (18 + e) * IN), tick: V3(1, 0, 0) },
    { label: "Pull-up bar Ø1.9 in, 12 ga", pt: 1, p: V3(0, 84 * IN, 0) },
    { label: "Clothes rail Ø1.25 in, at 68 in", pt: 1, p: V3(0, 68 * IN, -9 * IN) },
    { label: "2×2 in uprights, 11 ga", pt: 1, p: V3(23 * IN, 40 * IN, 1.2 * IN) },
    { label: "2×3 in feet", pt: 1, p: V3(-23 * IN, 1.4 * IN, 17 * IN) },
    { label: "Oak shelf", pt: 1, p: V3(0, 12.8 * IN, 11 * IN) },
  ];
  const dims = makeDims(g, layer, dimsDef);
  return { id: "A", group: g, clothes, dims, outriggers, bar: { y: 84, z: 0 }, hasOutriggers: true,
    title: "A · Frame — heavy H-frame",
    blurb: "Two steel uprights on deep feet, a thick bar on top, a lower rail on rear arms and an oak shelf. The lead concept.",
    facts: ["48 × 36 × 86 in (about 56 in deep with outriggers)", "2×2 in 11 ga uprights; 1.9 in OD 12 ga bar", "About 80 lb of steel (estimate)"] };
}

function buildB(layer) {
  const g = new THREE.Group();
  g.add(place(rbox(46, 0.5, 24, M.steel, 0.2), 0, 0.25, 0));
  for (const s of [-1, 1]) {
    g.add(place(rbox(1.5, 66, 26, M.oak, 0.2), s * 24.25, 33, 0));
    const x = s * 22.5;
    g.add(place(rbox(2, 86, 2, M.steel), x, 43, 11.5));
    g.add(place(rbox(0.9, 1.4, 5, M.steel), s * 23, 63, -4));
    g.add(place(rbox(0.75, 1.5, 13, M.oak, 0.1), s * 23.1, 13.25, -5));
  }
  barWithGussets(g, { y: 84, z: 11.5, xin: 21.5 });
  g.add(place(cyl(0.625, 47, "x", M.bar), 0, 63, -4));
  g.add(place(rbox(46.4, 1, 15, M.oak, 0.12), 0, 14.4, -5));
  folded(g, -10, 14.9, -5); sneakers(g, 11, 14.9, -4);
  const clothes = buildClothes({ x0: -22.3, x1: 22.3, y: 63, z: -4 });
  g.add(clothes.group);
  const dimsDef = [
    { label: "86 in", a: () => V3(31 * IN, 0, 15 * IN), b: () => V3(31 * IN, 86 * IN, 15 * IN), tick: V3(1, 0, 0) },
    { label: "50 in", a: () => V3(-25 * IN, 0, 19 * IN), b: () => V3(25 * IN, 0, 19 * IN), tick: V3(0, 0, 1) },
    { label: "26 in", a: () => V3(-32 * IN, 0, -13 * IN), b: () => V3(-32 * IN, 0, 13 * IN), tick: V3(1, 0, 0) },
    { label: "Pull-up bar Ø1.9 in, 12 ga", pt: 1, p: V3(0, 84 * IN, 11.5 * IN) },
    { label: "Oak side panels", pt: 1, p: V3(25 * IN, 40 * IN, 0) },
    { label: "Steel ballast plate", pt: 1, p: V3(0, 0.5 * IN, 12 * IN) },
    { label: "2×2 in steel uprights", pt: 1, p: V3(-22.5 * IN, 60 * IN, 12.8 * IN) },
  ];
  const dims = makeDims(g, layer, dimsDef);
  return { id: "B", group: g, clothes, dims, outriggers: [], bar: { y: 84, z: 11.5 }, hasOutriggers: false,
    title: "B · Console — wardrobe furniture",
    blurb: "Oak side panels and shelves with steel uprights rising to the bar. A steel plate in the base adds ballast. The most furniture-like option.",
    facts: ["50 × 26 × 86 in", "Steel ballast plate in the base", "About 60 lb of steel plus wood (estimate)"] };
}

function buildC(layer) {
  const g = new THREE.Group(); const X = 23.05;
  const zRear = (y) => -17 + 14.5 * (y - 0.3) / 87.7, zFront = (y) => 17 - 14.5 * (y - 0.3) / 87.7;
  for (const s of [-1, 1]) {
    const x = s * X;
    g.add(rod([x, 0.45, 17], [x, 87.5, 2.5], 0.95));
    g.add(rod([x, 0.45, -17], [x, 87.5, -2.5], 0.95));
    g.add(place(rbox(2.6, 1.6, 8, M.steel, 0.3), x, 87.8, 0));
    for (const z of [-17, 17]) g.add(place(cyl(1.05, 0.5, "y", M.rubber, 20), x, 0.25, z));
    for (const y of [12]) {
      g.add(place(cyl(0.625, 2, "x", M.bar), x, y, zRear(y)));
    }
  }
  g.add(place(cyl(0.95, 48.2, "x", M.bar), 0, 86, 0));
  knurlPair(g, 86, 0);
  g.add(place(cyl(0.625, 46.2, "x", M.bar), 0, 62, zRear(62)));
  for (const z of [zRear(12), zFront(12)]) g.add(place(cyl(0.625, 46.2, "x", M.bar), 0, 12, z));
  g.add(place(rbox(45.8, 1, 29.8, M.oak, 0.12), 0, 13.1, 0));
  folded(g, -11, 13.6, -1); sneakers(g, 12, 13.6, 0);
  const clothes = buildClothes({ x0: -21.9, x1: 21.9, y: 62, z: zRear(62) });
  g.add(clothes.group);
  const dimsDef = [
    { label: "88 in", a: () => V3(31 * IN, 0, 20 * IN), b: () => V3(31 * IN, 88 * IN, 20 * IN), tick: V3(1, 0, 0) },
    { label: "48 in", a: () => V3(-24 * IN, 0, 23 * IN), b: () => V3(24 * IN, 0, 23 * IN), tick: V3(0, 0, 1) },
    { label: "34 in deep", a: () => V3(-32 * IN, 0, -17 * IN), b: () => V3(-32 * IN, 0, 17 * IN), tick: V3(1, 0, 0) },
    { label: "Pull-up bar Ø1.9 in, 12 ga", pt: 1, p: V3(0, 86 * IN, 0) },
    { label: "Splayed legs, 1.9 in OD", pt: 1, p: V3(-X * IN, 40 * IN, zFront(40) * IN) },
    { label: "Clothes rail Ø1.25 in", pt: 1, p: V3(8 * IN, 62 * IN, zRear(62) * IN) },
  ];
  const dims = makeDims(g, layer, dimsDef);
  return { id: "C", group: g, clothes, dims, outriggers: [], bar: { y: 86, z: 0 }, hasOutriggers: false,
    title: "C · Ladder — splayed A-frame",
    blurb: "Ladder-style side frames with legs splayed front and back for a deep stance at the floor and a narrow top. Rungs and a rail take hangers.",
    facts: ["48 × 34 × 88 in", "1.9 in OD round legs, 12 ga", "About 65 lb (estimate)"] };
}

/* ───────────────────────── athlete figure (faceless, pull-up animation) ───────────────────────── */
function buildFigure() {
  const root = new THREE.Group();
  const cap = (r, len, mat) => shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat));
  const torso = cap(0.15, 0.3, M.tee); torso.scale.set(1.3, 1, 0.78); root.add(torso);
  const lats = cap(0.12, 0.2, M.tee); lats.scale.set(1.6, 1, 0.6); root.add(lats);
  const hips = cap(0.13, 0.08, M.shorts); hips.scale.set(1.2, 1, 0.8); root.add(hips);
  const head = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 18), M.skin)); root.add(head);
  const hair = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.113, 24, 18), M.hair)); root.add(hair);
  const neck = cap(0.05, 0.05, M.skin); root.add(neck);
  const parts = { torso, lats, hips, head, hair, neck, limbs: [] };
  for (const s of [-1, 1]) {
    const delt = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), M.skin)); root.add(delt);
    const up = cap(0.052, 0.2, M.skin), lo = cap(0.042, 0.17, M.skin);
    const hand = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), M.skin));
    const th = cap(0.085, 0.3, M.shorts), sh = cap(0.058, 0.3, M.skin), foot = rboxM(0.09, 0.07, 0.24, M.hair);
    root.add(up, lo, hand, th, sh, foot);
    parts.limbs.push({ s, delt, up, lo, hand, th, sh, foot });
  }
  function rboxM(w, h, d, mat) { return shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.025), mat)); }
  function link(mesh, a, b, rawLen) {
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize());
    mesh.scale.y = a.distanceTo(b) / rawLen;
  }
  const L1 = 0.30, L2 = 0.27;
  root.userData.pose = (k) => { // k in 0..1: 0 hang, 1 chin over bar. Bar is at local origin; person faces -z.
    const shY = -0.54 + 0.42 * k, bz = 0.14;
    const S = V3(0, shY, bz), hipsP = V3(0, shY - 0.5, bz + 0.02);
    torso.position.copy(S).add(hipsP).multiplyScalar(0.5);
    lats.position.set(0, shY - 0.12, bz);
    hips.position.copy(hipsP).add(V3(0, 0.02, 0));
    head.position.set(0, shY + 0.205, bz + 0.005); hair.position.set(0, shY + 0.212, bz + 0.016);
    neck.position.set(0, shY + 0.1, bz);
    for (const l of parts.limbs) {
      const s = l.s;
      const sh0 = V3(s * 0.2, shY, bz), hand = V3(s * 0.235, 0, 0);
      l.delt.position.copy(sh0);
      const dv = hand.clone().sub(sh0); let d = Math.min(dv.length(), L1 + L2 - 0.004); const dir = dv.clone().normalize();
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      const pole = V3(s * 0.35, -0.2, 0.9); pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const el = sh0.clone().add(dir.clone().multiplyScalar(a)).add(pole.multiplyScalar(h));
      link(l.up, sh0, el, 0.2 + 0.104); link(l.lo, el, hand, 0.17 + 0.084); l.hand.position.copy(hand);
      // legs: knees bent, shins behind (+z)
      const hip = V3(s * 0.09, hipsP.y - 0.02, bz + 0.02), knee = hip.clone().add(V3(0, -0.4, -0.04)), ankle = knee.clone().add(V3(s * 0.01, 0.1, 0.4));
      link(l.th, hip, knee, 0.3 + 0.17); link(l.sh, knee, ankle, 0.3 + 0.116);
      l.foot.position.copy(ankle).add(V3(0, -0.03, 0.05)); l.foot.rotation.x = 0.4;
    }
  };
  root.userData.pose(0);
  return root;
}

/* ───────────────────────── main ───────────────────────── */
export async function initViewer({ reduceMotion }) {
  const stage = $("#stage"), canvas = $("#gl"), layer = $("#dimlayer");
  const coarse = matchMedia("(pointer: coarse)").matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) { throw new Error("WebGL unavailable"); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  M = makeMaterials();

  const key = new THREE.DirectionalLight(0xfff1de, 2.4);
  key.position.set(2.6, 4.6, 3.2); key.castShadow = true;
  key.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.6, bottom: -2, near: 0.5, far: 12 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.9); rim.position.set(-3, 2.5, -3); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcdb89a, 0.35));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.26 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const concepts = { A: buildA(layer), B: buildB(layer), C: buildC(layer) };
  const figure = buildFigure(); scene.add(figure);
  for (const c of Object.values(concepts)) { scene.add(c.group); c.group.visible = false; }

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  const target = V3(0, 1.08, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target); controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false; controls.minDistance = 1.6; controls.maxDistance = 9;
  controls.minPolarAngle = 0.04; controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.autoRotate = !reduceMotion; controls.autoRotateSpeed = 0.7;
  canvas.style.touchAction = coarse ? "pan-y" : "none"; // let one-finger vertical swipes scroll the page on phones

  const state = { concept: "A", mode: "clothes", dims: true, outrig: false, spin: !reduceMotion, view: "iso", figT: 0, clothT: 0, outT: 0 };
  const dirs = { iso: V3(0.62, 0.3, 0.72), front: V3(0, 0.14, 1), side: V3(1, 0.14, 0), top: V3(0, 1, 0.09) };
  let tween = null;
  function fitDist() {
    const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    return Math.max(1.42 / Math.sin(vf / 2), 1.0 / Math.sin(hf / 2));
  }
  function goView(name, instant) {
    state.view = name;
    const d = fitDist(), to = dirs[name].clone().normalize().multiplyScalar(d).add(target);
    if (instant || reduceMotion) { camera.position.copy(to); controls.update(); tween = null; return; }
    tween = { from: camera.position.clone(), to, t: 0 };
  }
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => { resize(); if (!interacted) goView(state.view, true); }).observe(stage);
  let interacted = false;
  controls.addEventListener("start", () => { interacted = true; tween = null; state.spin = false; controls.autoRotate = false; $("#t-spin").checked = false; $("#stagehint").classList.add("hide"); });
  resize(); goView("iso", true);

  /* UI */
  const info = $("#cinfo");
  function setConcept(id) {
    state.concept = id;
    for (const c of Object.values(concepts)) {
      const on = c.id === id; c.group.visible = on;
      c.dims.labels.forEach((L) => (L.el.style.display = on && state.dims ? "" : "none"));
      c.dims.dg.visible = state.dims;
    }
    const c = concepts[id];
    info.innerHTML = `<b>${c.title}</b>${c.blurb}<ul>${c.facts.map((f) => `<li>${f}</li>`).join("")}</ul>`;
    document.querySelectorAll("#seg-concept button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.concept === id)));
    $("#lbl-outrig").classList.toggle("off", !c.hasOutriggers);
    figure.position.set(0, c.bar.y * IN, c.bar.z * IN);
    // reset clothes pose to the current mode instantly
    c.clothes.items.forEach((it) => (it.obj.position.x = THREE.MathUtils.lerp(it.home, it.aside, state.clothT)));
  }
  document.querySelectorAll("#seg-concept button").forEach((b) => b.addEventListener("click", () => setConcept(b.dataset.concept)));
  document.querySelectorAll("#seg-mode button").forEach((b) => b.addEventListener("click", () => {
    state.mode = b.dataset.mode;
    document.querySelectorAll("#seg-mode button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));
  document.querySelectorAll("#seg-view button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("#seg-view button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    controls.autoRotate = false; state.spin = false; $("#t-spin").checked = false; goView(b.dataset.view);
  }));
  $("#t-dims").addEventListener("change", (e) => { state.dims = e.target.checked; setConcept(state.concept); });
  $("#t-outrig").addEventListener("change", (e) => (state.outrig = e.target.checked));
  $("#t-spin").addEventListener("change", (e) => { state.spin = e.target.checked; controls.autoRotate = state.spin; });
  setConcept("A");
  $("#stagemsg").classList.add("hide");
  $("#viewer").dataset.state = "ready";
  window.__viewer = { state, setConcept, goView, concepts, controls, camera };

  /* loop */
  let visible = true, last = performance.now(), clock = 0;
  new IntersectionObserver((es) => (visible = es[0].isIntersecting)).observe(stage);
  const tmp = V3(0, 0, 0);
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
    const c = concepts[state.concept];
    // clothes slide
    const goal = state.mode === "workout" ? 1 : 0;
    state.clothT += (goal - state.clothT) * Math.min(1, dt * 4.5);
    if (Math.abs(goal - state.clothT) < 0.0005) state.clothT = goal;
    const ct = ease(state.clothT);
    for (const it of c.clothes.items) it.obj.position.x = THREE.MathUtils.lerp(it.home, it.aside, ct);
    // figure
    state.figT += ((goal === 1 && state.clothT > 0.55 ? 1 : 0) - state.figT) * Math.min(1, dt * 6);
    figure.visible = state.figT > 0.02; figure.scale.setScalar(Math.max(0.001, ease(state.figT)));
    if (figure.visible) figure.userData.pose(0.5 - 0.5 * Math.cos(clock * (Math.PI * 2) / 3.4));
    // outriggers
    const og = state.outrig && c.hasOutriggers ? 1 : 0;
    state.outT += (og - state.outT) * Math.min(1, dt * 5);
    for (const o of concepts.A.outriggers) o.position.z = THREE.MathUtils.lerp(o.userData.stowed, o.userData.out, ease(state.outT));
    // camera tween
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / 0.9);
      camera.position.lerpVectors(tween.from, tween.to, ease(tween.t));
      if (tween.t >= 1) tween = null;
    }
    controls.update();
    // dimension labels
    if (state.dims) {
      const rect = stage.getBoundingClientRect();
      for (const L of c.dims.labels) {
        const d = L.d;
        if (d.a) { updateDimLine(L, 10 * IN * state.outT / IN * 1); if (d.dyn) L.el.textContent = d.dyn(state.outT > 0.5 ? 10 : 0); }
        const p = d.a ? L.mid : d.p;
        tmp.copy(p).project(camera);
        const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.15;
        L.el.style.opacity = vis ? "1" : "0";
        L.el.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * rect.width).toFixed(1)}px,${((-tmp.y * 0.5 + 0.5) * rect.height).toFixed(1)}px) translate(-50%,-50%)`;
      }
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
