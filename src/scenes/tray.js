// Scene 4: one compute tray, lid off. World unit = 10 cm (the tray is 4.4 units wide).
// Front faces +z. NVL72 racks: two superchip boards, each one CPU and two GPUs.
// H100: a DGX H100 server cut open along one side: the GPU tray on top, the motherboard tray under it, the supplies
// across the bottom of the rear and a midplane behind the front fans (dgx-h100-layout.js).
import { THREE, MAT, Builder, flow, canvasTex, texMat, glowMat, spinners } from '../kit.js';
import { rbox, tube, bundle, blinkers, plumes } from '../fx.js';
import { buildRubin, TRAY_BLACKS } from './tray-rubin.js';
import { computeMaterials, finishCompute, coldPlateDetail, boardFinish } from './compute-finish.js';
import { frameCompute } from './compute-framing.js';
import { componentView } from '../app/housing-frame.js';
import { rolledSteel } from './rolled-steel.js';
import { printDecals, textTexture } from './print-kit.js';
import { nicLabel, labelLines, modulePorts } from './lid-labels.js';
import { OSFP_U, QSFP_U, OSFP } from './osfp-size.js';
import { etch, GPU_NAME, RING_INK } from './package-marks.js';
import { DGX } from './dgx-h100-layout.js';
import { tagHeat, balanceHeat, heatIntensity, PART_W } from '../heat.js';
import { FABRICS } from '../model/engine.ts';
import { trayPackage, packageLog, PACKAGE_HEIGHTS, TRAY_PER_CM } from './gpu-package.js';
import { coolingLift } from './cooling-lift.js';

// Printed lid labels on the modules seated in the NIC cages: the scenario's NIC-side class (lid-labels.js).
export function trayLidLabels(scene, accel, placements, size = [OSFP.label[0] * 10, OSFP.label[1] * 10]) {
  return printDecals(scene, { texture: textTexture(labelLines(nicLabel(accel)), { px: 96, aspect: 2, ink: '#474d55', pad: .05 }),
    size, placements, lift: .0006, name: 'NIC module lid labels', material: { roughness: .7, metalness: .25 } });
}

// Package top: dark molded substrate, a laser-etched field and a generic name
// (no logos or part numbers). 512 px so the text stays crisp at part cameras.
export function pkgTex(label) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#16181c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f2227'; g.fillRect(18, 18, w - 36, h - 36);
    g.strokeStyle = 'rgba(160,170,182,0.35)'; g.lineWidth = 2; g.strokeRect(34, 34, w - 68, h - 68);
    g.fillStyle = 'rgba(150,160,172,0.18)'; for (let i = 0; i < 3; i++) g.fillRect(48, h - 150 + i * 16, 150 - i * 30, 5);
    g.fillStyle = '#9aa3ae'; g.font = '600 40px system-ui, sans-serif'; g.fillText(label, 48, h - 52);
  });
}
// Bare die backside: near-black polished silicon with a faint thin-film tint
// that shifts across the face, and a thin seal-ring border. Representative
// appearance, matching published package photos (dark and specular, not blue).
export function dieTex() {
  return canvasTex(512, 640, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#121419'); gr.addColorStop(0.42, '#1b1e2a'); gr.addColorStop(0.58, '#1f1c2b'); gr.addColorStop(1, '#101216');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const sheen = g.createLinearGradient(0, h, w, 0);
    sheen.addColorStop(0.2, 'rgba(90,110,190,0)'); sheen.addColorStop(0.5, 'rgba(120,100,200,0.10)'); sheen.addColorStop(0.8, 'rgba(90,150,170,0)');
    g.fillStyle = sheen; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(170,176,196,0.28)'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
    g.strokeStyle = 'rgba(170,176,196,0.08)'; g.lineWidth = 1; g.strokeRect(16, 16, w - 32, h - 32);
  });
}

// ---------- shared decoration helpers (product-shot detail; no logos, no invented numbers) ----------
// stiffener frame around a package (the die and memory stay visible), with corner screws
function ihsLid(S, N, x, y, z, w, d, heavy, band = 0.035) {
  for (const s of [-1, 1]) { S.box(w, 0.022, band, MAT.nickel, x, y, z + s * (d / 2 - band / 2)); S.box(band, 0.022, d - 2 * band, MAT.nickel, x + s * (w / 2 - band / 2), y, z); }
  if (heavy) for (const sx of [-1, 1]) for (const sz of [-1, 1]) N.cyl(0.014, 0.01, MAT.black, x + sx * (w / 2 - 0.03), y + 0.014, z + sz * (d / 2 - 0.03), 8);
}
// The closed GPU package round its silicon (gpu-package.js; the drawn hardware's own is tools/patch-tray-packages.mjs): dark mold ground
// flat with the dies and the stacks, and the wide matt metal ring on the substrate, a little below them.
function packageRing(S, PKG, x, z, base, top) {
  const { w, d, band, bandD } = PKG.ring, h = top - TRAY_PER_CM * PACKAGE_HEIGHTS.ringBelow - base, y = base + h / 2;
  S.box(PKG.interposer.w, top - 0.002 - base, PKG.interposer.d, MAT.black, x, (base + top - 0.002) / 2, z);
  for (const s of [-1, 1]) { S.box(w, h, bandD, MAT.nickel, x, y, z + s * (d - bandD) / 2); S.box(band, h, d - 2 * bandD, MAT.nickel, x + s * (w - band) / 2, y, z); }
}
// a ring of small decoupling capacitors around a package footprint
function capField(N, x, z, y, r, n, size = 0.02) {
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; N.cyl(size, size * 1.4, MAT.black, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 6); }
}
// a row of gold SXM / board-to-board connector pins along one edge
function connectorPins(N, x0, x1, y, z, n) {
  for (let i = 0; i < n; i++) N.box(0.018, 0.014, 0.05, MAT.gold, x0 + (x1 - x0) * (i / (n - 1)), y, z);
}
// a bright metal cap on top of a VRM inductor can (no labels)
function inductorTop(N, x, y, z, s) { N.box(s * 0.72, 0.012, s * 0.72, MAT.alu, x, y, z); }
// small heatsink fins on top of an OSFP cage
function cageFins(N, x, y, z, w, d, count = 4) {
  for (let f = 0; f < count; f++) N.box(w / count * 0.62, 0.09, d * 0.9, MAT.alu, x - w / 2 + (f + 0.5) * (w / count), y, z);
}
// a couple of light chip packages on the outward face of a memory module
function dimmChips(N, x, y0, z0, dz, n, side) {
  for (let i = 0; i < n; i++) N.box(0.012, 0.1, dz * 0.6, MAT.hbm, x + side * 0.017, y0, z0 + (i - (n - 1) / 2) * dz * 1.15, 0);
}

// Flat twinax flyover ribbon: conductor pairs side by side under one jacket,
// swept along a smooth path in a y-z plane (its width runs along x). The top
// carries one shallow lobe per pair so the ribbon reads as cable, not a strip.
const twinaxJacket = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.42, metalness: 0.15 });
twinaxJacket.name = 'Twinax flyover jacket';
function ribbon(B, pts, width, thick, { pairs = 8, steps = 26 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  const hw = width / 2, per = 3, prof = [[-hw, -thick / 2], [hw, -thick / 2]];
  for (let k = 0; k <= pairs * per; k++) {
    const s = hw - width * k / (pairs * per), f = (k % per) / per;
    prof.push([s, thick / 2 * (0.62 + 0.38 * Math.sin(Math.PI * f))]);
  }
  const X = new THREE.Vector3(1, 0, 0), pos = [], idx = [], n = prof.length;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = curve.getPointAt(t), up = curve.getTangentAt(t).cross(X).normalize();
    if (up.y < 0) up.negate();
    for (const [s, h] of prof) pos.push(p.x + s, p.y + up.y * h, p.z + up.z * h);
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return B.addM(g, twinaxJacket, new THREE.Matrix4());
}
// ---------- the NVL72 tray's high-speed cables (cables redrawn 10/31/2026; nvl-tray-layout.js nvlCables) ----------
// research/tray-internal-cables-2026-10-31.md: the NIC lanes ride Amphenol DensiLink OverPass cables (round, black braided
// sleeve, black heat-shrink boots, plugged vertically into the mezzanine's front edge); PCIe rides MCIO (and SlimSAS) twinax in
// round braided sleeves (the photo's plugged board receptacle); cable ties hold the bundles.
// Each material is named for what it is (the flow audit's conduit pattern reads 'cable' and 'twinax'; Blender rebuilds the
// braided sleeve by its name) and keeps a look of its own, so Blender's material merge cannot fold it into another part.
const std = (name, color, roughness, metalness = 0.05) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness }), { name });
export const CABLE_MATS = {
  sleeve: std('DensiLink twinax cable braided sleeve', 0x0e0f11, 0.6, 0.08),
  boot: std('DensiLink cable heat-shrink boot', 0x0c0d0f, 0.78, 0.02),
  plug: std('DensiLink cable plug housing', 0x18191c, 0.56, 0.03),
  tab: std('DensiLink cable plug pull tab (polypropylene)', 0xd8d4c6, 0.62, 0),
  header: std('DensiLink header housing', 0xe2ddcf, 0.52, 0.01),
  frame: std('DensiLink header stainless frame', 0xa6adb4, 0.36, 0.92),
  term: std('OverPass cable termination overmold', 0x111215, 0.5, 0.06),
  mcioSleeve: std('MCIO twinax cable braided sleeve', 0x101113, 0.62, 0.06),
  splitBoot: std('MCIO cable heat-shrink split boot', 0x0b0c0e, 0.76, 0.02),
  tie: std('Cable tie (nylon 6/6)', 0x17181b, 0.46, 0.01),
  mcio: std('MCIO receptacle housing', 0x0e0f11, 0.62, 0.02),
  slimsas: std('SlimSAS receptacle housing', 0x101114, 0.6, 0.03),
  mcioPlug: std('MCIO cable plug overmold', 0x1a1b1e, 0.5, 0.04),
  latch: std('MCIO plug stainless latch', 0xb3b9bf, 0.34, 0.92),
  mirror: std('Mirror Mezz connector housing', 0x121316, 0.58, 0.02),
};
const _v = (a) => new THREE.Vector3(...a);
// tangents and a side vector along a dense polyline; w0 starts the side vector. Where the run is not steep the side vector is
// kept level; on steep runs (a plug's vertical exit) it is carried along by parallel transport. It never flips.
function cableFrames(pts, w0) {
  const n = pts.length, P = pts.map(_v), T = P.map((_, i) => P[Math.min(i + 1, n - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize());
  let w = w0 ? _v(w0) : new THREE.Vector3(0, 1, 0).cross(T[0]);
  if (w.lengthSq() < 1e-8) w = new THREE.Vector3(1, 0, 0);
  w.addScaledVector(T[0], -w.dot(T[0])).normalize();
  const W = [w.clone()], level = new THREE.Vector3();
  for (let i = 1; i < n; i++) {
    const axis = new THREE.Vector3().crossVectors(T[i - 1], T[i]), s = axis.length();
    if (s > 1e-9) w.applyAxisAngle(axis.divideScalar(s), Math.atan2(s, T[i - 1].dot(T[i])));
    w.addScaledVector(T[i], -w.dot(T[i])).normalize();
    const steep = Math.abs(T[i].y);
    if (steep < 0.85) {
      level.set(T[i].z, 0, -T[i].x).normalize(); if (level.dot(w) < 0) level.negate();
      const k = steep < 0.6 ? 1 : (0.85 - steep) / 0.25;   // ease from transported to level between 0.85 and 0.6
      w.lerp(level, k).addScaledVector(T[i], -w.dot(T[i])).normalize();
    }
    W.push(w.clone());
  }
  return { P, T, W };
}
// the part of a polyline between arc lengths a and b (tray units)
function polySpan(pts, a, b) {
  const out = []; let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const L = i ? Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]) : 0, prev = acc; acc += L;
    const at = s => pts[i - 1].map((v, k) => v + (pts[i][k] - v) * (s - prev) / L);
    if (i && prev < a && acc > a) out.push(at(a));
    if (acc >= a && acc <= b) out.push(pts[i]);
    if (i && prev < b && acc > b) { out.push(at(b)); break; }
  }
  return out;
}
const spanLength = pts => pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0, 0);
// a round sweep along a polyline, its radius a number or r(u) over the arc fraction u (closed rings, no end caps)
function sweepRound(B, pts, r, mat, seg = 12) {
  const { P, T, W } = cableFrames(pts), n = P.length, L = spanLength(pts), pos = [], idx = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    if (i) acc += P[i].distanceTo(P[i - 1]);
    const rr = typeof r === 'function' ? r(L ? acc / L : 0) : r, N = new THREE.Vector3().crossVectors(T[i], W[i]);
    for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2; pos.push(...P[i].clone().addScaledVector(W[i], Math.cos(a) * rr).addScaledVector(N, Math.sin(a) * rr).toArray()); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return B.addM(g, mat, new THREE.Matrix4());
}
// the samples of a polyline a sweep needs: wherever it has turned more than maxDeg since the last kept one, or run maxLen
function thinPoly(pts, maxDeg = 3, maxLen = 0.15) {
  const out = [pts[0]], dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return d.map(v => v / l); };
  let last = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = dir(pts[last], pts[last + 1]), b = dir(pts[i], pts[i + 1]), turn = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;
    if (turn > maxDeg || Math.hypot(pts[i][0] - pts[last][0], pts[i][1] - pts[last][1], pts[i][2] - pts[last][2]) > maxLen) { out.push(pts[i]); last = i; }
  }
  out.push(pts.at(-1));
  return out;
}
// the sweeps and frames, for the cable tests (tray-cables.test.ts)
export const cableSweeps = { cableFrames, sweepRound, polySpan, spanLength, thinPoly };
// A cable-to-board connector: low receptacle on the board, the cable plug
// seated in it, and a latch (GB300) or a pull tab (GB200, DensiLink-style).
function cableHead(S, N, x, yTop, z, style, w = 0.15, dir = 1) {
  S.box(w, 0.022, 0.075, MAT.black, x, yTop + 0.011, z);
  S.box(w - 0.02, 0.03, 0.068, MAT.pcbBlack, x, yTop + 0.037, z);
  if (style === 'densilink') N.box(w / 3, 0.004, 0.07, MAT.polymer, x, yTop + 0.054, z + 0.03 * dir);
  else N.box(w * 0.66, 0.004, 0.045, MAT.nickel, x, yTop + 0.054, z);
}
// NIC SerDes leave the NIC board on internal cable assemblies and land on the
// board that carries the front optical cages (GB300: one per OSFP board port;
// GB200: DensiLink from the mezzanine). Routing and connector shapes are
// representative; the cable count is one assembly per port.
function nicFlyovers(S, N, ports, { nicTop, cageTop, zNic, zCage, style, clips, width = 0.1, clipZ }) {
  const dir = Math.sign(zCage - zNic);
  for (const x of ports) {
    cableHead(S, N, x, nicTop, zNic, style, width + 0.05, dir);
    cableHead(S, N, x, cageTop, zCage, style, width + 0.05, -dir);
    const a = nicTop + 0.052, b = cageTop + 0.052, crest = Math.max(a, b) + 0.03;
    ribbon(N, [[x, a, zNic + 0.02 * dir], [x, crest, zNic + 0.08 * dir], [x, crest - 0.008, (zNic + zCage) / 2 + 0.03 * dir], [x, b + 0.03, zCage - 0.035 * dir], [x, b, zCage - 0.01 * dir]], width, 0.012);
  }
  // dressing: a molded tie-bar over the ribbons, its legs on the NIC board's front edge
  for (const [x0, x1] of clips) {
    const y = Math.max(nicTop, cageTop) + 0.052 + 0.03 + 0.012, z = clipZ ?? zNic + 0.075 * dir;
    N.box(x1 - x0, 0.01, 0.028, MAT.black, (x0 + x1) / 2, y, z);
    for (const x of [x0, x1]) N.box(0.014, y - nicTop, 0.022, MAT.black, x, (y + nicTop) / 2, z);
  }
}

// Surface-mount passives: 0402 and 0201 ceramic capacitors (tan body) and thick-
// film resistors (black body) with tinned end terminations, placed in the rows
// and clusters a board designer puts around packages and regulator phases.
// Positions are representative; see assumption 'tray-mechanical-detail'.
const passiveMats = {
  cap: Object.assign(new THREE.MeshStandardMaterial({ color: 0x8a7556, roughness: 0.55, metalness: 0.02 }), { name: 'PCB passive body' }),
  res: Object.assign(new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.5, metalness: 0.05 }), { name: 'PCB passive resistor' }),
  term: Object.assign(new THREE.MeshStandardMaterial({ color: 0xb4b8bb, roughness: 0.32, metalness: 0.9 }), { name: 'PCB passive termination' }),
};
function smd(N, x, y, z, alongZ, small, resistor) {
  const L = small ? 0.006 : 0.01, w = small ? 0.003 : 0.005, h = small ? 0.0025 : 0.0035;
  const [bw, bd] = alongZ ? [w, L * 0.6] : [L * 0.6, w];
  N.box(bw, h, bd, resistor ? passiveMats.res : passiveMats.cap, x, y + h / 2, z);
  for (const s of [-1, 1]) {
    const [tw, td] = alongZ ? [w * 1.02, L * 0.2] : [L * 0.2, w * 1.02];
    N.box(tw, h * 1.04, td, passiveMats.term, x + (alongZ ? 0 : s * L * 0.4), y + h * 0.52, z + (alongZ ? s * L * 0.4 : 0));
  }
}
// a row of n parts from a to b; every third one a resistor, a few 0201s mixed in
function smdRow(N, y, [x0, z0], [x1, z1], n, alongZ, seed = 1) {
  let s = seed * 9301 + 49297;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    if (r() < 0.12) continue;
    smd(N, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, alongZ, r() < 0.3, i % 3 === 2);
  }
}
// decoupling rows around a package footprint (w x d), g = gap outside its edge
function smdFrame(N, y, x, z, w, d, g, pitch, seed) {
  const nx = Math.max(2, Math.round(w / pitch)), nz = Math.max(2, Math.round(d / pitch));
  for (const s of [-1, 1]) {
    smdRow(N, y, [x - w / 2, z + s * (d / 2 + g)], [x + w / 2, z + s * (d / 2 + g)], nx, true, seed + s);
    smdRow(N, y, [x + s * (w / 2 + g), z - d / 2], [x + s * (w / 2 + g), z + d / 2], nz, false, seed + 3 + s);
  }
}

// Representative folded sheet-metal lip on an intact chassis side. Cutaway
// edges intentionally do not get this finish. Fine captive screws are desktop
// detail only; the lip stays clear of the central airflow and all board routes.
function chassisLip(N, wallX, topY, depth, inward, heavy) {
  const x = wallX + inward * 0.014;
  rbox(N, 0.058, 0.016, depth - 0.06, MAT.galv, x, topY - 0.006, 0, { r: 0.35 });
  if (heavy) for (const z of [-depth / 2 + 0.3, depth / 2 - 0.3]) {
    N.cyl(0.018, 0.007, MAT.nickel, x, topY + 0.005, z, 10);
    N.box(0.022, 0.002, 0.004, MAT.black, x, topY + 0.009, z);
  }
}

// Rear NVLink connector (shared by the NVL72 builders): black housing, a thin
// shroud, recessed contact rows on the rear mating face, guide pins.
export function nvConnector(S, N, x, y, z, w = 0.5, h = 0.24, d = 0.32) {
  S.box(w - 0.04, h - 0.04, d, MAT.black, x, y, z);
  for (const s of [-1, 1]) { S.box(w, 0.016, d, MAT.galv, x, y + s * (h / 2 - 0.008), z); S.box(0.016, h - 0.032, d, MAT.galv, x + s * (w / 2 - 0.008), y, z); }
  for (let r = 0; r < 3; r++) N.box(w - 0.16, 0.012, 0.012, MAT.gold, x, y - 0.05 + r * 0.05, z - d / 2 + 0.004);
  for (const s of [-1, 1]) N.cylZ(0.012, 0.07, MAT.nickel, x + s * (w / 2 - 0.05), y, z - d / 2 - 0.02, 10);
}

export function build(opts) {
  const result = opts.model.accel.id === 'rubin' ? buildRubin(opts, { lights, pkgTex, dieTex, nvConnector, trayLidLabels }) : opts.model.accel.gpusPerRack === 72 ? buildNVL(opts) : buildHGX(opts);
  frameCompute(result, 'tray', opts.model.accel.id);
  modeAccents(result, opts.state);
  result.rolledSteel = rolledSteel;
  return result;
}

// Heat mode already has warm volumetric glow; power and data sat on a flatter,
// darker board. Two low accent lights (a cool edge rim from the rear and a soft
// warm counter-fill) give those layers the same depth. Off in heat mode.
function modeAccents(result, state) {
  const rim = new THREE.DirectionalLight(0x8fd0ff, 0), warm = new THREE.DirectionalLight(0xe6ba82, 0);
  rim.name = 'Tray layer rim'; warm.name = 'Tray layer counter-fill';
  rim.position.set(7, 3.2, -8); warm.position.set(-7, 2.4, 6);
  result.scene.add(rim, warm);
  // userData.base: the light's own strength, for the art direction to scale from by where the camera stands
  const set = (light, value) => { light.intensity = light.userData.base = value; };
  const apply = () => { const mode = state?.mode; set(rim, mode === 'heat' ? 0 : 0.95); set(warm, mode === 'power' ? 0.55 : mode === 'data' ? 0.3 : 0); };
  apply();
  const update = result.update;
  result.update = (t, dt) => { apply(); return update?.(t, dt); };
}

const STATUS_LIGHT = { k: 1.5, deep: 1.9, halo: 0.075, haloK: 0.55 };   // green stays green, with a small glow of its own (close-up review 12/25/2026)
function lights(scene, quality) {
  scene.background = new THREE.Color(0x0a0d13);
  scene.add(new THREE.HemisphereLight(0xb8c6e4, 0x121418, 0.85));
  // product-shot macro lighting: a strong key for crisp speculars on copper and nickel, plus a cool rim
  const key = new THREE.DirectionalLight(0xfff2df, 2.5); key.position.set(4, 9, 6); key.target.position.set(0, 0, 0);
  if (quality.shadows) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; }
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x7fa8ff, 1.2); rim.position.set(-6, 4, -7); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffdcb0, 0.55); fill.position.set(-3, 3.5, 5); scene.add(fill);
  const under = new THREE.DirectionalLight(0x6f7f9c, 0.5); under.position.set(2, -3, -4); scene.add(under);
}

// ---------- DGX H100: 8U, air-cooled ----------
// NVIDIA's DGX H100 user guide figures (research/dgx-h100-2026-10-01.md): seen from the rear, the GPU tray fills the
// top, the motherboard tray sits under it and the six supplies run across the bottom. Twelve fan modules cover the
// front above a strip of eight U.2 drives and the console board. Both trays slide in from the rear and plug into a
// midplane behind the fans ("Midplane connectivity: Power, PCIe, sensors and signaling communications"). Inside the
// motherboard tray, rear to front: PCIe risers and the four OSFP cages, the two CPUs with 32 DIMMs, the two
// network modules (four ConnectX-7 each) on the interposer board, the midplane connectors. Inside the GPU tray,
// rear to front: four NVSwitches, the 2 x 4 GPU grid, the midplane. Depths, the midplane's openings, the power
// distribution under the motherboard tray and the PCIe switch positions are representative.

function buildHGX({ quality, model }) {
  const scene = new THREE.Scene();
  lights(scene, quality);
  const flows = [], dataFlows = [], heatFlows = [];
  const S = new Builder(), N = new Builder();
  const finish = computeMaterials();
  const { W, D, H, ZF, ZB, ZM, my, gy, gpuX, gpuZ, swX, swZ, connX, cpuX, cpuZ, bankX, modX, modZ, ny, pcieX, pcieZ, cageX, cageY, psuX, psuY, fanX, fanY, driveX, driveY, busX } = DGX;
  const heavy = !quality.mobile;
  const statusLeds = [], hotTops = [];
  // Vertical boards (midplane, risers, backplanes) keep a plain mask: the painted atlas is a top-down projection.
  const vBoard = Object.assign(new THREE.MeshStandardMaterial({ color: 0x0f3a2b, roughness: 0.55, metalness: 0.08 }), { name: 'Vertical board mask' });

  // ---------- chassis: floor, far wall, rear frame; lid off, the near wall cut down to the supplies, like a section ----------
  S.box(W, 0.03, D, MAT.galv, 0, 0.015, 0);
  S.box(0.03, H, D, MAT.galv, -W / 2, H / 2, 0);
  const CUT = 0.45;
  S.box(0.03, CUT, D, MAT.galv, W / 2, CUT / 2, 0); N.box(0.034, 0.02, D, glowMat('#d9dde2', 0.8), W / 2, CUT + 0.01, 0);
  S.box(W, .08, .03, MAT.galv, 0, H - .04, ZB);
  for (const x of [-W / 2 + .03, W / 2 - .03]) S.box(.06, H - .08, .03, MAT.galv, x, (H - .08) / 2, ZB);
  chassisLip(N, -W / 2, H, D, 1, heavy);

  // ---------- front: twelve fan modules (4 x 3) over eight U.2 drives and the console board ----------
  const rotors = [];
  for (const y of fanY) for (const x of fanX) {
    for (const s of [-1, 1]) { S.box(1.04, 0.03, 0.7, MAT.fan, x, y + s * 0.48, ZF - 0.36); S.box(0.03, 0.93, 0.7, MAT.fan, x + s * 0.505, y, ZF - 0.36); }
    S.box(0.07, 0.93, 0.7, MAT.fan, x, y, ZF - 0.36);                                         // center web, behind the handle
    N.box(0.05, 0.8, 0.035, MAT.beige, x, y, ZF + 0.02);                                      // pull handle
    for (const s of [-1, 1]) {
      const fx = x + s * 0.255;
      N.cylZ(0.07, 0.07, MAT.fan, fx, y, ZF - 0.42, 12);                                       // motor hub on its struts
      for (const a of [0.5, 2.6, 4.7]) N.box(0.4, 0.016, 0.016, MAT.fan, fx + Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, ZF - 0.44, 0, 0, a);
      rotors.push({ p: [fx, y, DGX.fanRotorZ], axis: 'z', r: DGX.fanRotorR });
    }
  }
  const fanSpin = spinners(rotors, MAT.darkSteel, { speed: 9 }); fanSpin.mesh.userData.computeDynamic = 'rotor'; scene.add(fanSpin.mesh);
  for (const x of driveX) for (const y of driveY) {
    S.box(0.74, 0.14, 1.0, MAT.alu, x, y, ZF - 0.62);                                          // 15 mm U.2 drive in its carrier
    S.box(0.76, 0.15, 0.12, MAT.fan, x, y, ZF - 0.06);                                         // carrier front with its lever
    statusLeds.push({ p: [x + 0.33, y + 0.045, ZF + 0.002], color: '#5cf29a', rate: 1.1 + x * 0.2, duty: 0.6 });
  }
  S.box(0.8, 0.38, 0.06, MAT.fan, 0, 0.24, ZF - 0.03);                                        // front console board: 2 x USB, VGA, sensor
  for (const x of [-0.27, -0.13]) N.box(0.1, 0.035, 0.02, MAT.black, x, 0.18, ZF + 0.005);
  N.box(0.16, 0.07, 0.02, MAT.black, 0.2, 0.18, ZF + 0.005);
  S.box(W - 0.1, 0.4, 0.03, vBoard, 0, 0.24, ZM + 0.09);                                       // drive backplane

  // ---------- midplane: one board behind the fans with openings for the air, connectors for both trays ----------
  const mpY = [0.03, 3.48];
  S.box(W - 0.1, 0.47, 0.03, vBoard, 0, 0.255, ZM);                                            // lower band, behind the drives
  S.box(W - 0.1, 0.24, 0.03, vBoard, 0, 0.62, ZM);                                             // motherboard-tray connector band
  S.box(W - 0.1, 0.24, 0.03, vBoard, 0, 1.5, ZM);                                              // GPU-tray connector band
  S.box(W - 0.1, 0.06, 0.03, vBoard, 0, mpY[1] - 0.03, ZM);
  for (const x of [-2.12, -1.08, 0, 1.08, 2.12]) S.box(0.14, mpY[1] - 0.49, 0.03, vBoard, x, (mpY[1] + 0.49) / 2, ZM);
  // 54 V blades up the outer and center stiles; PCIe lanes run down the stiles at +-1.08 (DGX.pciStileX)
  for (const x of DGX.pwrStileX) S.box(0.09, 1.42, 0.012, MAT.copper, x, 0.8, ZM - 0.022);
  const mid = (x, y, w, h = 0.18) => S.box(w, h, 0.06, MAT.black, x, y, ZM - 0.045);
  for (const x of connX) mid(x, 1.5, 0.4); for (const x of DGX.gpuPwrX) mid(x, 1.5, x ? 0.2 : 0.3); for (const x of DGX.sigX) mid(x, 1.5, 0.2, 0.12);
  for (const x of DGX.mbPcieX) mid(x, 0.62, 0.36); for (const x of DGX.mbPwrX) mid(x, 0.62, 0.18); for (const x of DGX.nvmeX) mid(x, 0.62, 0.2);

  // ---------- supplies at the rear bottom, power distribution and 54 V copper forward to the midplane ----------
  for (let i = 0; i < 6; i++) {
    const px = psuX(i);
    S.box(0.68, 0.4, 2.4, MAT.darkSteel, px, psuY, ZB + 1.2);
    N.box(0.18, 0.16, 0.03, MAT.black, px - 0.15, psuY + 0.03, ZB - 0.01);                    // C20 inlet
    S.box(0.4, 0.06, 0.3, MAT.black, px, 0.11, ZB + 2.55);                                      // card-edge into the distribution board
    statusLeds.push({ p: [px + 0.26, psuY + 0.14, ZB - 0.012], color: '#5cf29a', rate: 0 });
  }
  S.box(W - 0.2, 0.03, 0.5, MAT.pcbBlack, 0, 0.06, ZB + 2.75);                                 // power distribution board
  // three 54 V bars straight forward from the distribution board to the midplane's power stiles
  DGX.busX.forEach((x, k) => {
    S.box(0.14, 0.06, ZM - (ZB + 2.75) - 0.05, MAT.copper, x, 0.105, (ZM + ZB + 2.75) / 2 - 0.03);
    S.box(0.1, 0.5, 0.06, MAT.copper, DGX.pwrStileX[k], 0.33, ZM - 0.06);
  });
  if (heavy) for (const i of [1, 4]) bundle(N, [psuX(i) - 0.15, psuY + 0.03, ZB - 0.03], [psuX(i) - 0.15, 0.03, ZB - 0.7], { n: 1, r: 0.016, sag: 0.1, mats: [MAT.black], seed: i + 3 });

  // ---------- motherboard tray: pan, motherboard (rear) and interposer board (front) ----------
  const trayZ0 = -4.48, trayZ1 = ZM - 0.05, trayD = trayZ1 - trayZ0, trayC = (trayZ0 + trayZ1) / 2;
  S.box(W - 0.1, 0.03, trayD, MAT.galv, 0, 0.495, trayC);
  S.box(0.03, 0.14, trayD, MAT.galv, -W / 2 + 0.07, 0.58, trayC);
  S.box(0.03, 0.05, trayD, MAT.galv, W / 2 - 0.07, 0.535, trayC); N.box(0.034, 0.012, trayD, glowMat('#d9dde2', 0.8), W / 2 - 0.07, 0.566, trayC);
  S.box(4.2, 0.03, 4.44, MAT.pcb, 0, my - 0.015, -2.1);                                        // motherboard, z -4.32 .. 0.12
  boardFinish(N, finish, 0, my - 0.006, -2.1, 4.2, 4.44);
  S.box(4.2, 0.03, 3.02, MAT.pcb, 0, my - 0.015, 1.71);                                        // interposer board, z 0.2 .. 3.22
  boardFinish(N, finish, 0, my - 0.006, 1.71, 4.2, 3.02);
  for (const x of cpuX) S.box(0.3, 0.05, 0.14, MAT.black, x - Math.sign(x) * DGX.cpuPcieDX, my + 0.025, 0.16);   // interposer to CPU connectors, in line with each CPU's PCIe
  const mbc = (x, w) => S.box(w, 0.14, 0.08, MAT.black, x, my + 0.07, ZM - 0.115);           // to the midplane
  for (const x of DGX.mbPcieX) mbc(x, 0.36); for (const x of DGX.mbPwrX) mbc(x, 0.18); for (const x of DGX.nvmeX) mbc(x, 0.2);
  // CPUs: socket frame, package, a finned sink with the fins along the airflow
  const cpuTexM = texMat(pkgTex('XEON'), { rough: 0.5 });
  cpuX.forEach(x => {
    S.box(0.74, 0.03, 0.7, MAT.nickel, x, my + 0.015, cpuZ);
    const cp = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.56), [MAT.hbm, MAT.hbm, cpuTexM, MAT.hbm, MAT.hbm, MAT.hbm]); cp.position.set(x, my + 0.05, cpuZ); scene.add(cp);
    S.box(0.7, 0.05, 0.92, MAT.copper, x, my + 0.095, cpuZ);
    // a dense fin stack along the airflow, a pocket at each corner for its captive nut, and a wire bail over the top
    // (NVIDIA's service manual, DIMM Replacement figure; 12/04/2026: it was thirteen plain fins, a white box up close)
    for (let f = 0; f < 27; f++) { const fx = x - 0.325 + f * 0.025, corner = Math.abs(fx - x) > 0.27; N.box(0.008, 0.5, corner ? 0.72 : 0.9, MAT.alu, fx, my + 0.37, cpuZ); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { S.cyl(0.022, 0.06, MAT.nickel, x + sx * 0.31, my + 0.15, cpuZ + sz * 0.41, 12); N.cyl(0.03, 0.02, MAT.darkSteel, x + sx * 0.31, my + 0.19, cpuZ + sz * 0.41, 6); }
    for (const sz of [-1, 1]) { N.box(0.66, 0.008, 0.008, MAT.nickel, x, my + 0.626, cpuZ + sz * 0.2); for (const sx of [-1, 1]) N.box(0.008, 0.06, 0.008, MAT.nickel, x + sx * 0.33, my + 0.6, cpuZ + sz * 0.2); }
    // point-of-load regulators in a row along the CPU's front edge, fed straight back from the power connector
    const s = Math.sign(x);
    for (let k = 0; k < 5; k++) { const vx = x + s * (DGX.cpuVrmX[0] + k * 0.09); S.box(0.07, 0.06, 0.07, MAT.inductor, vx, my + 0.03, cpuZ + 0.53); inductorTop(N, vx, my + 0.061, cpuZ + 0.53, 0.07); }
    hotTops.push([x, my + 0.65, cpuZ]);
  });
  // 32 DDR5 RDIMMs, eight either side of each CPU, slots along the airflow
  bankX.forEach(bx => { for (let k = 0; k < 8; k++) {
    const x = bx + (k - 3.5) * DGX.dimmPitch;
    S.box(0.028, 0.04, DGX.dimmLen + 0.08, MAT.black, x, my + 0.02, cpuZ);
    S.box(0.022, 0.3, DGX.dimmLen, MAT.darkSteel, x, my + 0.19, cpuZ);
    for (const s of [-1, 1]) N.box(0.03, 0.06, 0.03, MAT.white, x, my + 0.07, cpuZ + s * (DGX.dimmLen / 2 + 0.03));
    // each module's memory packages on both faces, the register between them and a label along the top of one face
    // (12/04/2026: the modules were plain boards; the Unreal build's h100_board_detail.py draws them so)
    for (const s of [-1, 1]) {
      for (const half of [-1, 1]) dimmChips(N, x, my + 0.2, cpuZ + half * 0.34, DGX.dimmLen / 11, 5, s);
      N.box(0.012, 0.05, 0.06, MAT.hbm, x + s * 0.017, my + 0.2, cpuZ);
    }
    N.box(0.002, 0.05, 0.3, MAT.white, x + 0.0125, my + 0.3, cpuZ - 0.3);
  } });
  // PCIe switches between the CPUs and the network modules (drives and storage NICs), small finned sinks
  pcieX.forEach(x => { S.box(0.3, 0.03, 0.3, MAT.pcbBlack, x, my + 0.015, pcieZ); S.box(0.32, 0.03, 0.32, MAT.alu, x, my + 0.045, pcieZ); for (let f = 0; f < 7; f++) N.box(0.014, 0.16, 0.3, MAT.alu, x - 0.135 + f * 0.045, my + 0.14, pcieZ); });
  // two network modules on the interposer, four ConnectX-7 each under finned sinks
  const cxPts = [];
  modX.forEach(mx => {
    for (const s of [-1, 1]) S.box(0.5, 0.055, 0.14, MAT.black, mx + s * 0.3, my + 0.0275, modZ);
    S.box(1.42, 0.025, 1.3, MAT.pcb, mx, ny - 0.0125, modZ);
    boardFinish(N, finish, mx, ny - 0.004, modZ, 1.42, 1.3, 0.6);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      const x = mx + dx * DGX.cxD[0], z = modZ + dz * DGX.cxD[1];
      cxPts.push([x, z]);
      S.box(0.26, 0.02, 0.26, MAT.silicon, x, ny + 0.01, z);
      S.box(0.6, 0.03, 0.56, finish.graphite, x, ny + 0.035, z);
      for (let f = 0; f < 10; f++) S.box(0.014, 0.26, 0.54, finish.graphite, x - 0.27 + f * 0.06, ny + 0.18, z);
    }
    statusLeds.push({ p: [mx - 0.66, ny + 0.03, modZ - 0.6], color: '#5cf29a', rate: 0.4 }, { p: [mx - 0.6, ny + 0.03, modZ - 0.6], color: '#3fa8ff', rate: 1.6 });
  });
  // four DensiLink cables, two ports each, from the module's rear edge back over the CPU field to the OSFP cages
  const cbl = [], cageBoardTop = 0.87, cageZ0 = ZB + 0.25;
  modX.forEach((mx, m) => [-1, 1].forEach((dx, k) => {
    const x0 = mx + dx * DGX.cxD[0], cx = cageX[m * 2 + k], a = ny + 0.052, b = cageBoardTop + 0.052;
    cableHead(S, N, x0, ny, modZ - 0.62, 'densilink', 0.13, -1);
    cableHead(S, N, cx, cageBoardTop, cageZ0 + 0.33, 'densilink', 0.13, 1);
    // the four run as one flat bundle down the center, over the inner DIMMs and clear of the CPU sinks, in cage order
    const pts = [[x0, a, modZ - 0.6], [x0, 1.04, modZ - 0.82], [cx, 1.12, 0.55], [cx, 1.12, -2.3], [cx, 1.05, -3.0], [cx, b + 0.03, cageZ0 + 0.43], [cx, b, cageZ0 + 0.34]];
    ribbon(N, pts, 0.09, 0.014, { pairs: 8, steps: 40 });
    cbl.push(pts);
  }));
  // two molded ties hold the bundle, each on a post in the board's center channel
  for (const z of [-0.8, -2.0]) { N.box(0.92, 0.012, 0.035, MAT.black, 0, 1.172, z); N.box(0.03, 1.166 - my, 0.03, MAT.black, 0, (1.166 + my) / 2, z); }
  // rear: OSFP cage board and four cages with their seated twin-port modules
  S.box(1.15, 0.016, 0.62, MAT.pcb, 0, cageBoardTop - 0.008, ZB + 0.33);
  for (const sx of [-1, 1]) for (const z of [ZB + 0.08, ZB + 0.58]) N.cyl(0.012, cageBoardTop - my, MAT.nickel, sx * 0.53, (cageBoardTop + my) / 2, z, 8);
  const lidAt = [];
  cageX.forEach(x => {
    // the OSFP cage (osfp-size.js): a sheet-metal frame around the 23.0 x 13.2 mm opening the 22.58 x 13.0 mm module slides into
    for (const dy of [-1, 1]) S.box(OSFP_U.cageW, OSFP_U.wall, 0.5, MAT.galv, x, cageY + dy * (OSFP_U.innerH + OSFP_U.wall) / 2, ZB + 0.25);
    for (const dx of [-1, 1]) S.box(OSFP_U.wall, OSFP_U.innerH, 0.5, MAT.galv, x + dx * (OSFP_U.innerW + OSFP_U.wall) / 2, cageY, ZB + 0.25);
    N.box(OSFP_U.w, OSFP_U.h, 0.25, MAT.nickel, x, cageY, ZB - 0.025);                          // seated module nose, flat top
    // one MPO-12 face per optical port (lid-labels.js modulePorts: the DGX H100's modules are twin-port)
    const ports = modulePorts('h100');
    for (let k = 0; k < ports; k++) N.box(ports > 1 ? 0.07 : 0.1, 0.045, 0.006, MAT.polymer, x + (k - (ports - 1) / 2) * 0.09, cageY, DGX.cageFaceZ + 0.003);
    N.box(0.04, 0.008, 0.07, MAT.black, x, cageY - OSFP_U.h / 2 - 0.007, ZB - 0.175);
    lidAt.push({ p: [x, cageY + OSFP_U.h / 2 + 0.001, DGX.cageLidZ], face: 'top', yaw: Math.PI });
    statusLeds.push({ p: [x - 0.08, cageY + 0.1, ZB - 0.01], color: '#5cf29a', rate: 0 });
  });
  if (heavy) cageX.forEach(x => cageFins(N, x, cageY + 0.115, ZB + 0.3, 0.2, 0.4, 4));
  // rear I/O on the motherboard's edge. NVIDIA's port-view figure, seen from the rear left to right: 2 x USB, VGA, BMC RJ45,
  // 10 GbE RJ45, UID, power, BMC reset, code display, serial; seen from the rear the left is the server's right (+x), so USB
  // and VGA sit near +1.8 and the RJ45s at +0.2 to +0.4 (they were drawn mirrored before 10/30/2026)
  for (const x of [0.42, 0.2]) S.box(0.16, 0.13, 0.2, MAT.galv, x, my + 0.065, ZB + 0.12);
  S.box(0.28, 0.1, 0.05, MAT.black, -0.33, my + 0.07, ZB + 0.03);
  for (const x of [1.92, 1.74]) S.box(0.14, 0.07, 0.18, MAT.galv, x, my + 0.035, ZB + 0.1);
  S.box(0.26, 0.11, 0.1, MAT.pcbBlack, 1.4, my + 0.055, ZB + 0.06);
  S.box(0.26, 0.11, 0.1, MAT.pcbBlack, -1.45, my + 0.055, ZB + 0.06);
  statusLeds.push({ p: [-0.08, my + 0.08, ZB - 0.005], color: '#4aa8ff', rate: 0 }, { p: [-0.15, my + 0.08, ZB - 0.005], color: '#5cf29a', rate: 0 });
  // two PCIe risers (NVIDIA's rear and motherboard-tray figures): slots 1 (storage ConnectX-7) and 3 (100 GbE) on the server's
  // right (+x), 2 (storage ConnectX-7) and 4 (M.2 boot pair) on its left
  const cards = [];
  for (const s of [-1, 1]) {
    S.box(0.02, 0.74, 1.9, vBoard, s * DGX.riserX, my + 0.37, DGX.cardZ + 0.25);
    S.box(0.06, 0.74, 0.12, MAT.black, s * DGX.riserX, my + 0.37, DGX.cardZ + 1.2);
    DGX.cardY.forEach((y, k) => {
      const x = s * DGX.cardX, slot = s > 0 ? (k ? 3 : 1) : (k ? 4 : 2);
      S.box(1.3, 0.02, 1.68, MAT.pcb, x, y, DGX.cardZ);
      S.box(1.3, 0.2, 0.015, MAT.galv, x, y + 0.08, ZB + 0.03);                              // bracket
      S.box(0.06, 0.04, 1.5, MAT.gold, s * (DGX.riserX + 0.04), y, DGX.cardZ);                // edge fingers in the riser slot
      if (slot === 4) for (const dx of [-0.2, 0.2]) { S.box(0.22, 0.012, 0.8, MAT.pcbBlack, x + dx, y + 0.016, DGX.cardZ + 0.1); S.box(0.2, 0.02, 0.7, MAT.alu, x + dx, y + 0.032, DGX.cardZ + 0.1); }
      else {
        S.box(0.24, 0.02, 0.24, MAT.silicon, x + s * 0.15, y + 0.02, DGX.cardZ + 0.35);
        S.box(0.34, 0.025, 0.34, finish.graphite, x + s * 0.15, y + 0.043, DGX.cardZ + 0.35);
        for (let f = 0; f < 6; f++) S.box(0.014, 0.08, 0.32, finish.graphite, x + s * 0.15 - 0.15 + f * 0.06, y + 0.095, DGX.cardZ + 0.35);
        for (const sx of DGX.storageX.filter(v => Math.sign(v) === s)) S.box(QSFP_U.cageW, QSFP_U.cageH, 0.42, MAT.galv, sx, y + DGX.storageDY, ZB + 0.25);     // QSFP112 cages at the bracket (dgx-h100-layout.js)
      }
      cards.push({ x, y, slot });
    });
  }

  // ---------- GPU tray: pan, rear grille, HGX baseboard ----------
  S.box(W - 0.1, 0.03, trayD, MAT.galv, 0, DGX.deck + 0.015, trayC);
  S.box(0.03, 0.22, trayD, MAT.galv, -W / 2 + 0.07, DGX.deck + 0.11, trayC);
  S.box(0.03, 0.05, trayD, MAT.galv, W / 2 - 0.07, DGX.deck + 0.04, trayC); N.box(0.034, 0.012, trayD, glowMat('#d9dde2', 0.8), W / 2 - 0.07, DGX.deck + 0.071, trayC);
  {
    const y0 = DGX.deck + 0.03, y1 = H - 0.08, zg = ZB + 0.03;
    for (const y of [y0 + 0.03, y1 - 0.03]) S.box(W - 0.16, 0.06, 0.03, MAT.galv, 0, y, zg);
    for (let i = 1; i < 14; i++) N.box(W - 0.2, 0.014, 0.02, MAT.galv, 0, y0 + i * (y1 - y0) / 14, zg);
    for (let i = 0; i <= 16; i++) N.box(0.014, y1 - y0, 0.02, MAT.galv, -2.08 + i * 0.26, (y0 + y1) / 2, zg);
  }
  S.box(4.2, 0.03, 6.6, MAT.pcb, 0, gy - 0.015, -0.05);                                        // HGX baseboard, z -3.35 .. 3.25
  boardFinish(N, finish, 0, gy - 0.006, -0.05, 4.2, 6.6);
  // to the midplane: PCIe in front of each column, 54 V and sideband between them (DGX)
  for (const x of connX) S.box(0.4, 0.16, 0.08, MAT.black, x, gy + 0.08, ZM - 0.115);
  for (const x of DGX.gpuPwrX) { S.box(x ? 0.2 : 0.3, 0.16, 0.08, MAT.black, x, gy + 0.08, ZM - 0.115); S.box(x ? 0.22 : 0.3, 0.012, 0.75, MAT.copper, x, gy + 0.006, 2.78); }   // 54 V straps into the converters
  for (const x of DGX.sigX) S.box(0.2, 0.12, 0.08, MAT.black, x, gy + 0.06, ZM - 0.115);
  DGX.ibcs.forEach(([x, z, w]) => { S.box(w, 0.12, 0.36, MAT.darkSteel, x, gy + 0.072, z); for (let f = 0; f < 5; f++) N.box(0.012, 0.08, 0.34, MAT.alu, x - w / 2 + 0.03 + f * (w - 0.06) / 4, gy + 0.172, z); });
  { const [hx, hz] = DGX.hgxPcie; S.box(0.3, 0.03, 0.3, MAT.pcbBlack, hx, gy + 0.015, hz); S.box(0.36, 0.04, 0.36, MAT.alu, hx, gy + 0.05, hz); for (let f = 0; f < 7; f++) N.box(0.014, 0.16, 0.34, MAT.alu, hx - 0.15 + f * 0.05, gy + 0.15, hz); }
  const gpus = [], PKG = trayPackage('h100'), pkgLog = packageLog(0.1);
  gpuZ.forEach(z => gpuX.forEach(x => gpus.push([x, z])));
  // Every GPU heat sink sits on its package (12/03/2026). The front-right one is the server's cooling layer: its own
  // meshes, which the viewer lifts LIFT straight up to show the package under it (cooling-lift.js). Until then the site
  // drew that sink lifted on four guide posts all the time; the posts are gone, as in the Unreal build (seat_plates.py
  // seat_h100, 11/02/2026). Under every sink the package is one plane, SINK_TIM below the copper base: the dies, the HBM
  // stacks and the regulator inductors at the base's edges all end there (the stacks and the inductors stood 0.005 to 0.011 into
  // the base, and the dies 0.005 under it); the package's metal ring ends a little lower, clear of the base.
  const LIFT = 1.0, SINK_TIM = 0.004, CL = new Builder(), CLN = new Builder(), coolingFlows = [];
  const coolMat = (base, name) => Object.assign(base.clone(), { name: `Cooling layer: ${name}` });
  const sinkMat = { copper: coolMat(MAT.copper, 'sink copper'), fins: coolMat(MAT.alu, 'sink fins'), shroud: coolMat(MAT.galv, 'sink shroud'), screw: coolMat(MAT.nickel, 'sink screw') };
  const dieM = texMat(dieTex(), { rough: 0.22, metal: 0.3 });
  const finFaces = scene.userData.finFaces = [];
  scene.userData.finStacks = { above: gy + 0.02, stacks: [...gpus.map(([x, z]) => ({ x, z, half: 0.4605, deep: 0.84 })), ...swX.map(x => ({ x, z: swZ, half: 0.42, deep: 0.55 }))] };
  gpus.forEach(([x, z], i) => {
    const fy = gy - 0.03;                               // the former baseboard top; the module stack is unchanged above it
    S.box(0.9, 0.03, 1.4, MAT.pcbBlack, x, fy + 0.05, z);
    boardFinish(N, finish, x, fy + 0.06, z, 0.9, 1.4, 0.5);
    // the package, from the descriptor the chip level draws too (gpu-package.js): substrate, dies, six HBM sites
    const slab = (kind, w, h, d, mat, px, py, pz) => { pkgLog.note(i, kind, w, d, px - x, pz - z); S.box(w, h, d, mat, px, py, pz); };
    slab('substrate', PKG.substrate.w, 0.024, PKG.substrate.d, MAT.pcbBlack, x, fy + 0.077, z);
    slab('interposer', PKG.interposer.w, 0.006, PKG.interposer.d, MAT.silicon, x, fy + 0.092, z);   // CoWoS-S silicon under the die and stacks
    const top = fy + 0.12 - SINK_TIM;                    // the package's top plane, one interface layer under the sink base
    for (const D of PKG.dies) { pkgLog.note(i, 'die', D.w, D.d, D.x, D.z); const d = new THREE.Mesh(new THREE.BoxGeometry(D.w, 0.02, D.d), [MAT.silicon, MAT.silicon, dieM, MAT.silicon, MAT.silicon, MAT.silicon]); d.position.set(x + D.x, top - 0.01, z + D.z); scene.add(d); }
    for (const h of PKG.hbm) slab(h.spare ? 'spacer' : 'hbm', h.w, 0.021, h.d, h.spare ? MAT.silicon : MAT.hbm, x + h.x, top - 0.0105, z + h.z);
    packageRing(S, PKG, x, z, fy + 0.089, top);
    if (heavy) { capField(N, x, z, fy + 0.04, 0.32, 10); connectorPins(N, x - 0.42, x + 0.42, fy + 0.065, z - 0.68, 14); }
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const vx = x + s * 0.4, vz = z - 0.56 + k * 0.14; S.box(0.07, 0.04, 0.07, MAT.inductor, vx, fy + 0.09, vz); inductorTop(N, vx, fy + 0.11, vz, 0.07); }
    // heat sink: copper base, 20 fins front to back, heat pipes up through the stack
    // (the cooling layer's sink goes to its own builders and materials; the other seven stay with the server)
    const mine = i === DGX.lifted, y0 = fy + 0.12, B = mine ? CL : S, BN = mine ? CLN : N;
    const M = mine ? sinkMat : { copper: MAT.copper, fins: MAT.alu, shroud: MAT.galv, screw: MAT.nickel };
    B.box(0.96, 0.08, 1.7, M.copper, x, y0 + 0.04, z);
    for (let f = 0; f < 20; f++) BN.box(0.016, 1.55, 1.66, M.fins, x - 0.456 + f * 0.048, y0 + 0.855, z);
    for (const [k, zz] of [-0.6, -0.2, 0.2, 0.6].entries()) {
      const sx = k % 2 ? 1 : -1, top = y0 + 0.9 + (k % 2) * 0.4;
      tube(B, [[x + sx * 0.2, y0 + 0.06, z + zz], [x + sx * 0.49, y0 + 0.18, z + zz], [x + sx * 0.5, top - 0.15, z + zz], [x + sx * 0.36, top, z + zz], [x - sx * 0.4, top, z + zz]], 0.028, M.copper, { seg: 10, steps: 18 });
    }
    for (const sz of [-1, 1]) { B.box(0.96, 0.014, 0.1, M.shroud, x, y0 + 1.635, z + sz * 0.6); B.box(0.96, 0.14, 0.014, M.shroud, x, y0 + 1.56, z + sz * 0.843); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl(0.022, 0.05, M.screw, x + sx * 0.38, y0 + 0.105, z + sz * 0.58, 12);
    // the stack's front, rear and top as the far view draws them (fin-faces.js), against the fins' own edges
    for (const f of [{ corner: [x - 0.464, y0 + 0.08, z + 0.8312], across: [0.048, 0, 0], along: [0, 1.47, 0] }, { corner: [x + 0.464, y0 + 0.08, z - 0.8312], across: [-0.048, 0, 0], along: [0, 1.47, 0] },
      { corner: [x - 0.464, y0 + 1.6312, z + 0.83], across: [0.048, 0, 0], along: [0, 0, -1.66] }]) finFaces.push({ ...f, fins: 20, share: 1 / 3, lifted: mine });
    hotTops.push([x, y0 + 1.65, z]);
  });
  // NVSwitch chips behind the GPUs, under wide finned sinks
  swX.forEach(x => { S.box(0.42, 0.03, 0.42, MAT.pcbBlack, x, gy + 0.015, swZ); S.box(0.9, 0.06, 1.1, MAT.copper, x, gy + 0.06, swZ); for (let f = 0; f < 16; f++) N.box(0.014, 0.9, 1.08, MAT.alu, x - 0.42 + f * 0.056, gy + 0.54, swZ); });
  // board population: decoupling rows around the NVSwitches, the SXM modules, the CPUs and the PCIe switches
  swX.forEach((x, k) => { smdFrame(N, gy, x, swZ, 0.42, 0.42, 0.04, 0.03, k); smdFrame(N, gy, x, swZ, 0.42, 0.42, 0.058, 0.045, k + 20); });
  gpus.forEach(([x, z], k) => smdRow(N, gy + 0.005, [x - 0.36, z + 0.3], [x + 0.36, z + 0.3], 16, true, k + 40));
  cpuX.forEach((x, k) => { for (const s of [-1, 1]) smdRow(N, my, [x - 0.33, cpuZ + s * 0.39], [x + 0.33, cpuZ + s * 0.39], 22, true, k + 60 + s); });
  pcieX.forEach((x, k) => smdFrame(N, my, x, pcieZ, 0.3, 0.3, 0.03, 0.03, k + 70));

  scene.add(S.build()); scene.add(N.build({ cast: false }));
  { const layer = new THREE.Group(); layer.name = 'Cooling layer';
    for (const g of [CL.build(), CLN.build({ cast: false })]) for (const m of [...g.children]) { m.name = m.material.name; layer.add(m); }
    scene.add(layer); scene.userData.cooling = { layer, flows: coolingFlows, lift: LIFT }; }
  trayLidLabels(scene, 'h100', lidAt);

  // ---------- power: AC in, 54 V along the floor copper, up the midplane into both trays, 12 V to the GPU modules ----------
  for (let i = 0; i < 6; i++) flows.push(flow([[psuX(i) - 0.15, psuY + 0.03, ZB - 0.8], [psuX(i) - 0.15, psuY + 0.03, ZB + 0.05]], 'lv', { count: 4, speed: 0.6, size: 0.03, trailR: 0.01 }));
  const nearest = (xs, x) => xs.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a);
  for (let i = 0; i < 6; i++) { const px = psuX(i), bx = nearest(DGX.busX, px); flows.push(flow([[px, 0.15, ZB + 2.42], [px, 0.1, ZB + 2.75], [bx, 0.1, ZB + 2.75]], 'dc', { count: 4, speed: 0.6, size: 0.03, trailR: 0.01 })); }
  DGX.busX.forEach((x, k) => {
    const sx = DGX.pwrStileX[k], [toStile, upStile] = dgxPowerRoute(k);
    flows.push(flow(toStile, 'dc', { count: 14, speed: 1.0, size: 0.04, trailR: 0.014 }));
    // up the stile's copper blade to the GPU tray's 54 V connector, along its strap through the two converters behind it (dgxPowerRoute)
    flows.push(flow(upStile, 'dc', { count: 10, speed: 0.9, size: 0.035, trailR: 0.012 }));
    // outer stiles also feed the motherboard tray's power connectors, straight down the interposer's outer strip, across
    // behind the network modules and straight back to the CPU's regulator row (never through a signal channel)
    if (x) { const s = Math.sign(x), mp = s * DGX.mbPwrX[1], run = s * DGX.mbPwrRunX;
      flows.push(flow([[sx, 0.62, ZM - 0.04], [mp, my + 0.02, ZM - 0.2], [mp, my + 0.02, 0.3], [run, my + 0.02, 0.3], [run, my + 0.02, cpuZ + 0.6]], 'dc', { count: 8, speed: 0.8, size: 0.028, trailR: 0.009 })); }
  });
  // 12 V: each converter feeds the regulator row of the modules on its side, front module first, then straight back
  // along that row's line (the power plane under the front module) to the rear module's row
  gpus.forEach(([x, z], i) => {
    const ib = DGX.ibcs.find(([bx, bz]) => bz < 2.5 && bx === nearest([-1.95, 0, 1.95], x)), front = z > 0, rx = x + Math.sign(ib[0] - x) * 0.4;
    const pts = front ? [[ib[0], gy + 0.04, ib[1] - 0.2], [rx, gy + 0.04, z + 0.75], [rx, gy + 0.06, z + 0.56]]
      : [[ib[0], gy + 0.04, ib[1] - 0.2], [rx, gy + 0.005, 1.2 + 0.72], [rx, gy + 0.005, z + 0.8], [rx, gy + 0.06, z + 0.56]];
    flows.push(flow(pts, 'bus12', { count: front ? 6 : 9, speed: 0.9, size: 0.03, trailR: 0.01 }));
    if (i === DGX.lifted) for (const s of [-1, 1]) for (const dz of [-0.3, 0, 0.3]) flows.push(flow([[x + s * 0.36, gy + 0.05, z + dz], [x + s * 0.22, gy + 0.05, z + dz * 0.8]], 'core', { count: 3, speed: 0.35, size: 0.018, trailR: 0.006, k: 2.6, trailK: 0.2 }));
  });
  flows.forEach(f => scene.add(f.group));

  // ---------- data: NVLink on the baseboard; PCIe from each GPU through the midplane to its ConnectX-7;
  // each ConnectX-7 to a CPU; DensiLink to the cages; drives and storage NICs through the PCIe switches ----------
  const gapOf = dgxGap;
  gpus.forEach(([x, z], i) => {
    const c = i % 4, sx = swX[c], front = z > 0, gap = gapOf(x);
    dataFlows.push(flow(dgxNvlRoute(i), 'nvl', { count: 6, speed: 0.8, size: 0.03, k: 2.4, trailR: 0.01 }));
    // PCIe: forward to the midplane connector, down the midplane, into the interposer, to this GPU's ConnectX-7
    const m = c < 2 ? 0 : 1, mx = modX[m], cxX = mx + (c % 2 ? 1 : -1) * DGX.cxD[0], cxZ = modZ + (front ? 1 : -1) * DGX.cxD[1], cn = connX[c];
    // straight forward along the column to the connector in front of it (the rear module's lanes under the front
    // module, on an inner layer), down the midplane on a PCIe stile, straight back to this GPU's ConnectX-7
    const lx = x + Math.sign(x) * (front ? -0.06 : 0.06), st = DGX.pciStileX[m], mc = DGX.mbPcieX[c];
    const under = front ? [] : [[lx, gy + 0.005, 0.45], [lx, gy + 0.005, 1.95]];
    const f = flow([[lx, gy + 0.04, z + 0.72], ...under, [lx, gy + 0.04, 2.1], [lx, gy + 0.04, ZM - 0.2], [cn, gy + 0.04, ZM - 0.04], [st, 1.5, ZM - 0.04], [st, 0.58, ZM - 0.04], [mc, 0.58, ZM - 0.04], [mc, my + 0.02, ZM - 0.2], [mc, my + 0.02, modZ + 0.7], [cxX, ny + 0.01, cxZ + (front ? 0.13 : -0.13)]], 'pcie', { count: 6, speed: 0.75, size: 0.028, k: 2.2, trailR: 0.009 });
    f.dgxPcie = { gpu: i, module: m }; dataFlows.push(f);
  });
  modX.forEach((mx, m) => { const s = Math.sign(mx), lx = s * (cpuX[1] - DGX.cpuPcieDX), f = flow([[lx, ny + 0.01, modZ - 0.5], [lx, my + 0.02, modZ - 0.7], [lx, my + 0.02, cpuZ + 0.3]], 'pcie', { count: 5, speed: 0.6, size: 0.026, k: 2.0, trailR: 0.008 }); f.dgxCpuLink = m; dataFlows.push(f); });
  cbl.forEach((pts, i) => dataFlows.push(flow([...pts.map(([x, y, z]) => [x, y + 0.03, z]), [cageX[i], cageY, ZB + 0.3], [cageX[i], cageY, ZB - 0.9]], 'eth', { count: 7, speed: 0.9, size: 0.03, k: 2.3, trailR: 0.01 })));
  for (const s of [-1, 1]) {
    const px = s * 0.35, card = cards.find(c => Math.sign(c.x) === s && (c.slot === 1 || c.slot === 2));
    const cx0 = s * (cpuX[1] - DGX.cpuSwDX);
    dataFlows.push(flow([[cx0, my + 0.02, cpuZ + 0.2], [cx0, my + 0.02, -0.37], [px, my + 0.02, -0.37], [px, my + 0.02, pcieZ - 0.05]], 'pcie', { count: 3, speed: 0.5, size: 0.024, k: 2.0, trail: false }));
    // switch to the storage NIC: out the switch's inner side, back down the center channel between the inner DIMM banks,
    // behind them to the riser's foot, up the riser to the card
    dataFlows.push(flow([[s * 0.27, my + 0.02, pcieZ - 0.05], [s * 0.06, my + 0.02, pcieZ - 0.05], [s * 0.06, my + 0.02, -2.05], [s * 0.62, my + 0.02, -2.05], [s * DGX.riserX, my + 0.02, -2.5], [s * DGX.riserX, card.y, -2.8], [card.x, card.y + 0.02, DGX.cardZ + 0.35]], 'pcie', { count: 4, speed: 0.6, size: 0.024, k: 2.0, trailR: 0.008 }));
    // NVMe: the inner drives through the backplane, along the midplane's solid lower band to the center channel,
    // up into the motherboard tray and straight back to the switch
    const nx = DGX.nvmeX[s < 0 ? 0 : 1];
    dataFlows.push(flow([[s * 0.87, 0.43, ZF - 1.0], [s * 0.87, 0.43, ZM + 0.12], [s * 0.87, 0.3, ZM - 0.04], [nx, 0.3, ZM - 0.04], [nx, my + 0.1, ZM - 0.04], [nx, my + 0.02, ZM - 0.2], [nx, my + 0.02, 0.2], [px, my + 0.02, pcieZ + 0.15]], 'pcie', { count: 6, speed: 0.6, size: 0.024, k: 2.0, trailR: 0.008 }));
  }
  // Flow-path audit (tools/flow-audit.mjs): each route may share space only with the conductors it stands for (dgxFlowAudit)
  const AUDIT = dgxFlowAudit();
  for (const f of flows) if (f.cls === 'dc' || f.cls === 'bus12') f.audit = AUDIT.power;
  for (const f of dataFlows) f.audit = AUDIT.data;
  dataFlows.forEach(f => scene.add(f.group));

  // ---------- heat: every source tagged with its part and watts, drawn on the site's log rule (src/heat.js) ----------
  const PW = PART_W.dgxH100, cpuW = PW.cpu, srcHot = (f, part, watts) => heatFlows.push(tagHeat(f, part, watts));
  gpus.forEach(([x, z], i) => {
    const y0 = gy + 0.09;
    srcHot(flow([[x, gy + 0.09, z], [x, y0 + 0.1, z]], 'hot', { count: 3, speed: 0.4, size: 0.035, k: 2.6, trail: false }), `gpu-${i}`, model.accel.gpuW);
    for (const dx of [-0.25, 0.25]) {
      const air = tagHeat(flow([[x + dx, y0 + 0.9, z + 1.0], [x + dx, y0 + 0.9, z - 0.8], [x + dx * 1.1, y0 + 0.95, z - 2.2]], 'air', { count: 4, speed: 1.0, size: 0.045, k: 2.2, opacity: 0.85, trail: false }), `gpu-${i}-sink-air`, model.accel.gpuW, 'carrier');
      heatFlows.push(air); if (i === DGX.lifted) coolingFlows.push(air);   // the air through the lifting sink's fins rides with it
    }
  });
  swX.forEach((x, k) => srcHot(flow([[x, gy + 0.05, swZ], [x, gy + 0.7, swZ]], 'hot', { count: 2, speed: 0.35, size: 0.03, k: 2.4, trail: false }), `nvswitch-${k}`, PW.nvswitch));
  cpuX.forEach((x, k) => srcHot(flow([[x, my + 0.07, cpuZ], [x, my + 0.62, cpuZ]], 'hot', { count: 3, speed: 0.4, size: 0.032, k: 2.4, trail: false }), `cpu-${k}`, cpuW));
  bankX.forEach((bx, k) => srcHot(flow([[bx, my + 0.2, cpuZ + 0.7], [bx, my + 0.2, cpuZ - 0.75], [bx, my + 0.25, cpuZ - 1.6]], 'air', { count: 3, speed: 0.8, size: 0.03, k: 2.0, opacity: 0.8, trail: false }), `dimm-bank-${k}`, 8 * PW.dimm));
  cxPts.forEach(([x, z], k) => srcHot(flow([[x, ny + 0.02, z], [x, ny + 0.3, z]], 'hot', { count: 2, speed: 0.35, size: 0.026, k: 2.2, trail: false }), `connectx7-${k}`, PW.connectx7));
  for (let i = 0; i < 6; i++) srcHot(flow([[psuX(i), psuY, ZB + 2.3], [psuX(i), psuY, ZB + 0.3], [psuX(i), psuY + 0.05, ZB - 0.7]], 'air', { count: 3, speed: 0.8, size: 0.035, k: 2.0, opacity: 0.8, trail: false }), `psu-${i}-loss`, PW.psuLoss);
  // the fan wall: each module's air through the midplane openings and out the rear; together they carry the server's heat
  const serverW = model.rack.kw * 1000 / (model.accel.gpusPerRack / 8);
  fanY.forEach((y, r) => fanX.forEach(x => heatFlows.push(tagHeat(flow([[x, y, ZF - 0.5], [x, y, ZM - 0.3], [x * 0.95, y, -2.0], [x * 0.9, y + (r ? 0.1 : 0), ZB - 0.8]], 'air', { count: 5, speed: 1.1, size: 0.05, k: 2.0, opacity: 0.75, trail: false }), 'server-air', serverW, 'carrier'))));
  balanceHeat(heatFlows);
  heatFlows.forEach(f => scene.add(f.group));

  const leds = blinkers(statusLeds, STATUS_LIGHT); scene.add(leds.mesh);
  const shimmer = heavy ? plumes(hotTops.map(p => ({ p, dir: [0, 1, 0] })), { perEmitter: 10, size: 0.16, grow: 2.2, life: 2.2, rise: 0.35, drift: [0.04, 0, 0.02], spread: 0.18, color: '#ffddb0', opacity: 0.12, additive: true }) : null;
  if (shimmer) scene.add(shimmer.points);

  const [g0x, g0z] = gpus[DGX.lifted], [g5x, g5z] = gpus[5];
  const fy = gy - 0.03;
  // Under the lifted sink from the open near side (section cut): the package is the subject. Picking the part lifts the sink.
  const cooling = coolingLift(scene, { liftOnPick: ['gpu', 'gpuheat'], seatOnPick: ['heatsinks'] });
  const hsGpu = { pos: [g0x, fy + 0.4, g0z], view: componentView([g0x, fy + 0.13, g0z - 0.05], [0.95, 0.55, 0.45], [0.8, 0.3, 0.75]) };
  // From the cut-away side above the fin tops: both rows of sinks, the lifted one included.
  const hsSink = { pos: [g5x, gy + 1.85, g5z], view: { pos: [g5x + 4.2, 4.8, g5z + 1.4], target: [g5x - 0.2, gy + 1.2, g5z + 0.6] } };
  const cpuV = { pos: [cpuX[1], my + 0.62, cpuZ], view: { pos: [4.2, 1.3, -0.4], target: [cpuX[1], my + 0.35, cpuZ] } };
  const nicV = { pos: [modX[1] + DGX.cxD[0], ny + 0.3, modZ - DGX.cxD[1]], view: { pos: [4.0, 1.2, 2.3], target: [modX[1], ny + 0.15, modZ] } };
  const cageV = { pos: [cageX[2], cageY + 0.12, ZB + 0.25], view: { pos: [1.3, 1.75, -7.0], target: [0.1, cageY, ZB + 0.25] } };
  const psuV = { pos: [psuX(4), psuY + 0.2, ZB + 0.3], view: { pos: [3.2, 1.0, -8.2], target: [0.6, psuY, ZB + 0.6] } };
  const midV = { pos: [connX[3], 1.05, ZM - 0.05], view: { pos: [4.2, 1.6, 2.0], target: [1.2, 1.0, ZM - 0.05] } };
  const nvmeV = { pos: [driveX[3], 0.4, ZF], view: { pos: [2.6, 0.9, 7.6], target: [1.2, 0.27, ZF - 0.2] } };
  const card2 = cards.find(c => c.slot === 1);   // the storage card on the +x riser, the side the camera looks from
  // The power layer's glow (src/power-glow.js), on the heat layer's watts: GPUs and their regulator columns,
  // NVSwitches, PCIe switches, bus converters, CPUs with their regulator rows, DIMM banks, ConnectX-7s, the PCIe
  // cards' NICs, the supplies' loss, and the rack's drive, fan and management power over the fans and drives evenly.
  const PD = [], A_ = model.accel, perServer = A_.gpusPerRack / 8, gpuLoss = A_.gpuW * (1 / A_.vrmEff - 1);
  gpus.forEach(([x, z], i) => {
    PD.push({ id: `gpu-${i}`, part: 'gpu', watts: A_.gpuW, volt: 'core', at: [x, gy + 0.004, z], size: [0.9, 1.4] });
    for (const s of [-1, 1]) PD.push({ id: `vrm-${i}-${s}`, part: 'vrm', watts: gpuLoss / 2, at: [x + s * 0.4, fy + 0.067, z], size: [0.1, 1.26] });
  });
  swX.forEach((x, k) => PD.push({ id: `nvswitch-${k}`, watts: PW.nvswitch, at: [x, gy + 0.004, swZ], size: [0.9, 1.1] }));
  PD.push({ id: 'pcie-hgx', watts: PW.pcieSwitch, at: [DGX.hgxPcie[0], gy + 0.004, DGX.hgxPcie[1]], size: [0.36, 0.36] });
  pcieX.forEach((x, k) => PD.push({ id: `pcie-${k}`, watts: PW.pcieSwitch, at: [x, my + 0.004, pcieZ], size: [0.32, 0.32] }));
  DGX.ibcs.forEach(([x, z, w], k) => PD.push({ id: `ibc-${k}`, part: 'ibc', watts: model.rack.ibcLossKW * 1000 / perServer / DGX.ibcs.length, at: [x, gy + 0.004, z], size: [w, 0.36] }));
  cpuX.forEach((x, k) => {
    PD.push({ id: `cpu-${k}`, part: 'cpu', watts: PW.cpu, volt: 'core', at: [x, my + 0.004, cpuZ], size: [0.74, 0.7] });
    PD.push({ id: `cpu-vrm-${k}`, part: 'vrm', watts: PW.cpu * (1 / A_.vrmEff - 1), at: [x + Math.sign(x) * (DGX.cpuVrmX[0] + 0.18), my + 0.004, cpuZ + 0.53], size: [0.45, 0.1] });
  });
  bankX.forEach((bx, k) => PD.push({ id: `dimm-bank-${k}`, part: 'dimm', watts: 8 * PW.dimm, at: [bx, my + 0.004, cpuZ], size: [8 * DGX.dimmPitch, DGX.dimmLen] }));
  cxPts.forEach(([x, z], k) => PD.push({ id: `connectx7-${k}`, part: 'nic', watts: PW.connectx7, at: [x, ny + 0.004, z], size: [0.6, 0.56] }));
  cards.filter(c => c.slot !== 4).forEach((c, k) => PD.push({ id: `card-nic-${k}`, part: 'nic', watts: PW.connectx7, at: [c.x + Math.sign(c.x) * 0.15, c.y + 0.012, DGX.cardZ + 0.35], size: [0.34, 0.34] }));
  for (let i = 0; i < 6; i++) PD.push({ id: `psu-${i}`, part: 'psu', watts: PW.psuLoss, volt: 'lv', at: [psuX(i), 0.032, ZB + 1.2], size: [0.68, 2.4] });
  const fansDrives = fanX.length * fanY.length + DGX.driveX.length * DGX.driveY.length, otherEach = A_.otherKW * 1000 / perServer / fansDrives;
  fanY.forEach((y, r) => fanX.forEach((x, k) => PD.push({ id: `fan-${r}-${k}`, part: 'fans', watts: otherEach, at: [x, y, ZF - 0.36], size: [1.04, 0.96], normal: [0, 0, 1], fill: 0.04 })));
  DGX.driveX.forEach((x, k) => DGX.driveY.forEach((y, r) => PD.push({ id: `drive-${k}-${r}`, part: 'nvme', watts: otherEach, at: [x, y - 0.068, ZF - 0.62], size: [0.74, 1.0] })));
  finishCompute(scene, finish);
  scene.userData.dgxCables = cbl;
  scene.userData.gpuPackageDrawn = pkgLog;
  scene.userData.computeGeneration = { id: 'h100', gpus: 8, cpus: 2, fans: 12, fanRotors: rotors.length, dimms: 32, drives: 8, psus: 6, dpuCount: 0, nicCount: 8, networkModules: 2, densiLinkCables: cbl.length, storageNicCount: 2, opticalPorts: 4, pcieSwitches: 3, midplane: true, trays: ['GPU tray (top)', 'motherboard tray', 'power supplies (bottom)'], representative: true };
  return {
    printSpots: [etch('GPU package marking', GPU_NAME.h100, [.16, .036], gpus.map(([x, z]) => ({ from: [x, fy + .114, z + (PKG.ring.d - PKG.ring.bandD) / 2], dir: [0, -1, 0] })), { ink: RING_INK })],
    scene, flows, powerDraw: PD,
    // the glow stays inside the chassis: the supplies' reached past the rear and the side wall onto the floor, and the fans' stays
    // inside the fan modules' own walls (0.52 out from a module's middle): a hair past them it ruled a green line across the closed boxes
    powerDrawBounds: { min: [fanX[0] - 0.49, -0.06, ZB], max: [fanX.at(-1) + 0.49, fanY.at(-1) + 0.46, ZF] },
    look: { env: 'studio', envIntensity: 0.5, exposure: 0.95, bloom: 0.38, threshold: 2.0, ao: 0.14, dof: true },
    camera: { pos: [9.2, 6.4, 6.6], target: [0, 1.4, -0.2], near: 0.02, far: 400, min: 1, max: 30 },
    hotspots: {
      osfp: cageV,
      psu: psuV,
      ibc: { pos: [DGX.ibcs[4][0], gy + 0.2, DGX.ibcs[4][1]], view: { pos: [3.6, 3.7, 3.1], target: [DGX.ibcs[4][0] - 0.3, gy, 2.5] } },
      vrm: { pos: [g0x + 0.4, gy + 0.12, g0z], view: { pos: [g0x + 1.1, gy + 0.75, g0z + 0.8], target: [g0x + 0.4, gy + 0.05, g0z] } },
      gpu: hsGpu,
      cpu: cpuV,
      dimm: { pos: [bankX[3], my + 0.34, cpuZ], view: { pos: [4.2, 1.25, -0.2], target: [bankX[3], my + 0.2, cpuZ] } },
      heatsinks: hsSink,
      nvswitch: { pos: [swX[2], gy + 0.95, swZ], view: { pos: [1.6, 3.9, -3.5], target: [swX[2], gy + 0.4, swZ] } },
      nic: nicV,
      midplane: midV,
    },
    dataFlows, heatFlows,
    heatHotspots: {
      heatsinks: hsSink,
      gpuheat: hsGpu,
      cpuheat: cpuV,
      psuheat: psuV,
      osfp: cageV,
      fans: { pos: [fanX[3], fanY[2] + 0.3, ZF - 0.3], view: { pos: [1.6, 3.8, 8.6], target: [0.2, 1.8, ZF - 0.5] } },
    },
    dataHotspots: {
      nvswitch: { pos: [swX[1], gy + 0.95, swZ], view: { pos: [-.5, 3.9, -3.5], target: [swX[1], gy + 0.4, swZ] } },
      pcie: { pos: [pcieX[1], my + 0.2, pcieZ], view: { pos: [4.0, 1.25, 0.9], target: [pcieX[1], my + 0.1, pcieZ] } },
      cx: nicV,
      osfp: cageV,
      dpu: { pos: [card2.x - 0.15, card2.y + 0.12, DGX.cardZ + 0.35], view: { pos: [3.8, 1.3, -4.9], target: [card2.x, card2.y, DGX.cardZ + 0.2] } },
      gpu: hsGpu,
      midplane: midV,
      nvme: nvmeV,
    },
    cooling,
    update(t, dt) { fanSpin.update(t); leds.update(t); if (shimmer) shimmer.update(t); return cooling.step(dt); },
  };
}

// Flow-path audit regions of the DGX H100 (tools/flow-audit.mjs): each route may share space only with the conductors it stands for.
// Boxes [x0, y0, z0, x1, y1, z1] in tray units: the midplane (its connectors on both faces, the board's own lanes and 54 V blades), the PSU
// card edges into the distribution board, the 54 V straps running into their converters, the inner-layer lanes and 12 V plane under each
// SXM module, the network modules' mezzanine connectors, the CPU-to-interposer connectors, the storage risers and their cards, the drives'
// own connectors, and the seated OSFP modules the electrical lanes end in. The rack's pulled server flows along the same routes
// (dgxPowerRoute, dgxNvlRoute) and declares the same regions, mapped to its frame.
export function dgxFlowAudit() {
  const { ZF, ZB, ZM, my, gy, gpuX, gpuZ, modX, modZ, ny, cpuX, cageX, cageY } = DGX;
  const gpus = gpuZ.flatMap(z => gpuX.map(x => [x, z]));
  const box = (x, y, z, w, h, d) => [x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2];
  const MID = [[-2.2, 0.03, ZM - 0.16, 2.2, 3.48, ZM + 0.11]];
  const PDB = [[-2.2, 0.03, ZB + 2.38, 2.2, 0.2, ZB + 3.0]];
  const STRAP = DGX.ibcs.map(([x, z, w]) => box(x, gy + 0.07, z, w + 0.02, 0.15, 0.38)).concat(DGX.gpuPwrX.map(x => box(x, gy + 0.04, 2.78, 0.32, 0.08, 0.8)));
  const SXM = gpus.map(([x, z]) => box(x, gy + 0.02, z, 0.92, 0.08, 1.42));
  const MEZZ = modX.map(mx => box(mx, (my + ny) / 2, modZ, 1.44, 0.1, 1.32)).concat(cpuX.map(x => box(x - Math.sign(x) * DGX.cpuPcieDX, my + 0.03, 0.16, 0.32, 0.08, 0.16)));
  const RISER = [-1, 1].flatMap(s => [box(s * DGX.riserX, my + 0.37, DGX.cardZ + 0.35, 0.1, 0.78, 2.2), ...DGX.cardY.map(y => box(s * DGX.cardX, y, DGX.cardZ, 1.32, 0.05, 1.7))]);
  const DRIVES = DGX.driveX.flatMap(x => DGX.driveY.map(y => box(x, y, ZF - 0.62, 0.76, 0.16, 1.02)));
  const CAGE = cageX.map(x => box(x, cageY, ZB + 0.02, 0.24, 0.16, 0.96));   // the cage and the seated module to the end of its pull tab (parts kit, 12/10/2026)
  const why = 'inside the connector, board, copper or module it runs through: midplane, PSU card edge, 54 V strap into its converters, inner layers under an SXM module, mezzanine and CPU connectors, risers, drive connectors, seated OSFP module';
  return { power: { within: [...MID, ...PDB, ...STRAP, ...SXM, ...MEZZ], why }, data: { within: [...MID, ...SXM, ...MEZZ, ...RISER, ...DRIVES, ...CAGE], why } };
}

// The DGX H100's 54 V route into the GPU tray and its NVLink routes from each GPU to the NVSwitch row (tray units, tray frame): the
// server level flows along them and the rack's pulled server flows along the same paths, so neither can run through the other's parts.
const dgxGap = x => x < -1 ? -1.08 : x < 0 ? -0.02 : x < 1 ? 0.02 : 1.08;
export function dgxPowerRoute(k) {
  const { ZB, ZM, gy, busX, pwrStileX, gpuPwrX } = DGX, x = busX[k], sx = pwrStileX[k], px = gpuPwrX[k];
  // up from the floor copper to the stile; up the stile's copper blade to the GPU tray's 54 V connector, along its strap through the two converters behind it
  return [[[x, 0.15, ZB + 2.75], [x, 0.15, ZM - 0.1], [sx, 0.5, ZM - 0.1]], [[sx, 0.5, ZM - 0.04], [sx, gy + 0.04, ZM - 0.04], [px, gy + 0.04, ZM - 0.12], [px, gy + 0.04, 2.15]]];
}
export function dgxNvlRoute(i) {   // GPU i in the order the server level lists them: rows of gpuZ, each across gpuX
  const { gy, gpuX, gpuZ, swX, swZ } = DGX, c = i % 4, x = gpuX[c], z = gpuZ[Math.floor(i / 4)], sx = swX[c], gap = dgxGap(x);
  return z > 0
    ? [[x - Math.sign(x) * 0.15, gy + 0.04, z - 0.72], [gap, gy + 0.04, z - 0.88], [gap, gy + 0.04, -1.55], [sx, gy + 0.04, swZ + 0.25]]
    : [[x - Math.sign(x) * 0.15, gy + 0.04, z - 0.72], [x - Math.sign(x) * 0.15, gy + 0.04, -1.55], [sx, gy + 0.04, swZ + 0.25]];
}

// ---------- NVL72 compute tray (GB200, GB300): two superchip boards, liquid-cooled ----------
// Layout: nvl-tray-layout.js (NVIDIA's DGX GB top and front views, Lenovo LP2357), shared with the board atlas, the rack and Blender.
import { NVL_TRAY, NVL_ZF, NVL_ZB, NVL_FLOOR_Y, NVL_PLATE_LIFT, NVL_BOARD_X, NVL_BOARD, NVL_GPU, NVL_CPU, NVL_LPDDR, NVL_NIC, NVL_NIC_LINK, NVL_COLD_PLATES, NVL_FANS, NVL_FAN_ROTORS, NVL_MANIFOLD, NVL_PDB, NVL_BMC, NVL_FRONT, NVL_REAR, NVL_MEZZ, DENSILINK, MCIO, NVL_SIDE_CHANNEL, nvlHose, nvlWallTube } from './nvl-tray-layout.js';
import { nvlCoolingParts, PLUMB } from './nvl-cooling-parts.js';
export { NVL_TRAY, NVL_BOARD_X, NVL_BOARD, NVL_GPU, NVL_CPU, NVL_LPDDR, NVL_NIC, NVL_NIC_LINK, NVL_COLD_PLATES, NVL_FANS, NVL_FAN_ROTORS, NVL_MANIFOLD, NVL_PDB, NVL_BMC, NVL_FRONT, NVL_REAR, NVL_MEZZ, DENSILINK, MCIO, nvlHose, nvlWallTube, nvlFrontForBlender } from './nvl-tray-layout.js';

// Material by material, as Vera Rubin's tray has it (tray-rubin.js SKINS): the shared kit's names, so the same black mirrors the same way.
// The superchip boards are green in NVIDIA's top views of both trays; the painted board's own colour is a neutral dark.
const NVL_SKINS = { ...TRAY_BLACKS, 'Tray solder mask': { tone: [.62, 1.12, .42] }, 'Tray board green': { tone: .6 },
  'Tray bronze': { mirror: 1.6, direct: .8, tone: .7, rough: .34 }, 'Tray bronze carrier': { mirror: 1.6, direct: .8, tone: .74, rough: .32 }, 'Tray bronze shade': { mirror: 1.4, direct: .6, tone: .8 },
  'Tray hose gray': { tone: .72 }, 'Tray frame white': { tone: .5 }, 'Tray power orange': { tone: [.82, .6, .55] },
};

function buildNVL({ quality, model }) {
  const cpuLabel = 'GRACE', ultra = model.accel.id === 'gb300';
  const scene = new THREE.Scene();
  lights(scene, quality);

  const flows = [], dataFlows = [], heatFlows = [];
  const S = new Builder(), N = new Builder();
  const finish = computeMaterials();
  const { W, D, H } = NVL_TRAY, ZF = NVL_ZF, ZB = NVL_ZB;
  const floorY = NVL_FLOOR_Y, boardTop = floorY + 0.02;
  // NVIDIA's champagne front (DGX GB figures: a champagne perforated face and curved end handles)
  const champagne = Object.assign(new THREE.MeshStandardMaterial({ color: 0x9c8c66, roughness: 0.42, metalness: 0.62 }), { name: 'Tray front champagne' });
  const dcCable = Object.assign(new THREE.MeshStandardMaterial({ color: 0xb8432a, roughness: 0.5, metalness: 0.05 }), { name: 'Busbar-to-PDB power cable' });
  const cable12 = Object.assign(new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.55, metalness: 0.05 }), { name: '12 V power cable' });
  // the front half's signal cables (fan leads, BMC, drive cables) and the I/O modules' black insulator sheets
  const harness = Object.assign(new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.6, metalness: 0.04 }), { name: 'Signal cable jacket' });
  // (a black plastic film is about 3 % reflective, with a soft sheen; at 0x0f1012 and roughness 0.82 the sheets read as
  // openings in the chassis floor: the Unreal build's review, 11/11/2026)
  const insulator = Object.assign(new THREE.MeshStandardMaterial({ color: 0x303133, roughness: 0.6, metalness: 0 }), { name: 'I/O module insulator sheet' });
  const heavy = !quality.mobile;
  const statusLeds = [], warmTops = [];

  // bench surface
  const bench = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.85 }));
  bench.name = 'Studio floor';   // the stage lays its tiled floor at this height (studio-stage.js)
  bench.rotation.x = -Math.PI / 2; bench.position.y = -0.01; bench.receiveShadow = true; scene.add(bench);

  // chassis: floor, side walls, rear wall (lid off)
  S.box(W, 0.03, D, MAT.galv, 0, 0.015, 0);
  S.box(0.03, H, D, MAT.galv, -W / 2, H / 2, 0); S.box(0.03, H, D, MAT.galv, W / 2, H / 2, 0);
  S.box(W, H, 0.03, MAT.galv, 0, H / 2, ZB);
  for (const side of [-1, 1]) chassisLip(N, side * W / 2, H, D, -side, heavy);

  // ---------- rear: busbar clip, power cables forward to the PDB ----------
  // Busbar clip: two rows of sprung copper fingers either side of an empty slot, in a dark glass-filled polymer housing
  // (finger count representative).
  const clipPoly = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.62, metalness: 0.05 });
  for (const side of [-1, 1]) {
    N.box(0.014, 0.3, 0.08, MAT.copper, side * 0.062, 0.2, ZB - 0.02);
    for (let k = 0; k < 8; k++) N.box(0.012, 0.026, 0.22, MAT.copper, side * 0.044, 0.08 + k * 0.034, ZB - 0.15, side * 0.07);
  }
  S.box(0.5, 0.2, 0.3, clipPoly, 0, 0.13, ZB + 0.1);
  // two heavy DC cables (positive and return) from the clip straight forward down the center, between the boards and through
  // the fan row's center channel, over the PDB between its two converters into the 48 V input block ahead of them (NVIDIA's
  // top views: thick cables down the center ending in a black block between the finned converters)
  const P = NVL_PDB, pdbRear = P.z - P.d / 2, dcY = 0.17;
  // straight up the middle, across ahead of the fans and beside the right converter to the input block, as the parts kit runs them
  const dcPath = s => [[s * 0.04, 0.17, ZB + 0.25], [s * 0.04, dcY, ZB + 0.6], [s * 0.04, dcY, 0.3], [s * 0.04 + P.inX * 0.35, 0.165, 0.62], [P.inX + s * 0.05, 0.155, 0.95], [P.inX + s * 0.05, 0.155, 1.6], [P.inX + s * 0.05, floorY + 0.1, P.inZ - 0.08]];
  for (const s of [-1, 1]) tube(N, dcPath(s), 0.03, dcCable, { seg: 14 });
  const dcBox = [[-0.25, 0.03, ZB - 0.3, 0.25, 0.33, ZB + 0.3], [-0.08, 0.1, ZB + 0.2, P.inX + 0.1, 0.22, P.inZ]];

  // ---------- two superchip boards ----------
  const gpus = [], cpus = [], PKG = trayPackage(model.accel.id), pkgLog = packageLog(0.1);
  const dieM = texMat(dieTex(), { rough: 0.22, metal: 0.3 }), cpuTex = texMat(pkgTex(cpuLabel), { rough: 0.5 });
  const B = NVL_BOARD, bz = (B.z0 + B.z1) / 2, bd = B.z1 - B.z0;
  for (const bx of NVL_BOARD_X) {
    S.box(B.w, 0.02, bd, MAT.pcb, bx, floorY + 0.01, bz);
    boardFinish(N, finish, bx, floorY + 0.014, bz, B.w, bd);
  }
  NVL_CPU.forEach(([cx, cz]) => {
    cpus.push([cx, cz]);
    const cp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.62), [MAT.hbm, MAT.hbm, cpuTex, MAT.hbm, MAT.hbm, MAT.hbm]); cp.position.set(cx, floorY + 0.045, cz); cp.castShadow = true; scene.add(cp);
    if (heavy) ihsLid(S, N, cx, floorY + 0.071, cz, 0.66, 0.66, heavy);
    // sixteen soldered LPDDR5X packages, two columns of four either side (NVL_LPDDR)
    for (const side of [-1, 1]) for (const dx of NVL_LPDDR.dx) for (const dz of NVL_LPDDR.dz) {
      const lx = cx + side * dx, lz = cz + dz;
      S.box(NVL_LPDDR.w, 0.025, NVL_LPDDR.d, MAT.black, lx, floorY + 0.03, lz);                              // LPDDR5X package
      if (heavy) N.box(NVL_LPDDR.w * 0.62, 0.008, NVL_LPDDR.d * 0.62, MAT.hbm, lx, floorY + 0.043, lz);      // die-side detail, one shade lighter
    }
  });
  // GPU regulators: one row of inductors across each package's front edge with its power stages behind them (a rear row
  // has no room: the NVLink connector sits right behind the package). The slot facing the board's Grace stays open for C2C.
  const c2cSide = gx => Math.sign((gx < 0 ? NVL_BOARD_X[0] : NVL_BOARD_X[1]) - gx);
  const VRM_DZ = 0.62;
  NVL_GPU.forEach(([gx, gz]) => {
    gpus.push([gx, gz]);
    // the package, from the descriptor the chip level draws too (gpu-package.js)
    const gi = gpus.length - 1, slab = (kind, w, h, d, mat, px, py, pz) => { pkgLog.note(gi, kind, w, d, px - gx, pz - gz); S.box(w, h, d, mat, px, py, pz); };
    slab('substrate', PKG.substrate.w, 0.04, PKG.substrate.d, MAT.pcbBlack, gx, floorY + 0.04, gz);
    slab('interposer', PKG.interposer.w, 0.012, PKG.interposer.d, MAT.silicon, gx, floorY + 0.066, gz);
    for (const D_ of PKG.dies) { pkgLog.note(gi, 'die', D_.w, D_.d, D_.x, D_.z); const d = new THREE.Mesh(new THREE.BoxGeometry(D_.w, 0.02, D_.d), [MAT.silicon, MAT.silicon, dieM, MAT.silicon, MAT.silicon, MAT.silicon]); d.position.set(gx + D_.x, floorY + 0.082, gz + D_.z); scene.add(d); }
    // the HBM stacks end at the dies' height (0.122): a CoWoS package is ground co-planar, so one cold plate meets both
    // (they stood 0.010 higher until 12/03/2026, which no flat plate could sit on)
    for (const h of PKG.hbm) slab('hbm', h.w, 0.02, h.d, MAT.hbm, gx + h.x, floorY + 0.082, gz + h.z);
    packageRing(S, PKG, gx, gz, floorY + 0.06, floorY + 0.092);
    if (heavy) capField(N, gx, gz, floorY + 0.03, PKG.substrate.w / 2 - 0.04, 8, 0.016);
    const skip = c2cSide(gx) > 0 ? 5 : 1;
    for (let k = 0; k < 7; k++) {
      if (k === skip) continue;
      const x = gx - 0.36 + k * 0.12, z = gz + VRM_DZ;
      S.box(0.1, 0.07, 0.09, MAT.inductor, x, floorY + 0.055, z);
      inductorTop(N, x, floorY + 0.091, z, 0.1);
      N.box(0.06, 0.012, 0.05, MAT.black, x, floorY + 0.026, z - 0.085);                                // power stage, toward the package
    }
    N.box(0.08, 0.01, 0.08, MAT.black, gx - c2cSide(gx) * 0.42, floorY + 0.025, gz + VRM_DZ);            // controller
    // core power from the regulator row into the substrate's front edge, below the die and HBM tops
    for (const dx of [-0.24, 0, 0.24]) flows.push(flow([[gx + dx, floorY + 0.05, gz + VRM_DZ - 0.1], [gx + dx * 0.9, floorY + 0.05, gz + PKG.substrate.d / 2 - 0.05]], 'core', { count: 3, speed: 0.35, size: 0.018, trailR: 0.006, k: 2.6, trailK: 0.2 }));
  });
  // NICs: one black mezzanine per Grace carrying its two ConnectX chips (SemiAnalysis' GB200 and GB300 board diagrams and the
  // HighYield GB200 photo; NVIDIA NVL72 reference architecture: "2 Mezzanine Network Boards with 2 ConnectX-8"), standing on
  // Molex Mirror Mezz connectors, one per chip, 5.00 mm stack (nvl-tray-layout.js NVL_MEZZ); each chip under its own cold plate,
  // its host PCIe from Grace up through its Mirror Mezz, its lanes out on two DensiLink cables from the mezzanine's front edge
  const nicCardX = NVL_NIC.map(([x]) => x), nicZ = NVL_NIC[0][1], MZ = NVL_MEZZ, mezzY = +(MZ.top - MZ.t / 2).toFixed(4), mezzZ = (MZ.z0 + MZ.z1) / 2, mezzD = MZ.z1 - MZ.z0;
  for (const bx of NVL_BOARD_X) {
    S.box(MZ.w, MZ.t, mezzD, MAT.pcbBlack, bx, mezzY, mezzZ);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) N.cyl(0.014, MZ.stack, MAT.nickel, bx + sx * (MZ.w / 2 - 0.04), boardTop + MZ.stack / 2, mezzZ + sz * (mezzD / 2 - 0.04), 10);   // standoffs
  }
  for (const l of NVL_NIC_LINK) S.box(l.mmW, MZ.stack, l.mmD, CABLE_MATS.mirror, l.connX, boardTop + MZ.stack / 2, l.connZ);   // Mirror Mezz pair
  // What a mezzanine carries besides its two chips (12/04/2026: it was a bare black slab). Decoupling rows round each
  // chip, under its plate's rim and along its front; each chip's point-of-load stage on the side toward the other chip
  // (two inductors and a controller, with their own parts); an oscillator, a small part and a blank label mid-board.
  // Representative: no part is a named device ('tray-mechanical-detail').
  if (heavy) for (const bx of NVL_BOARD_X) {
    const top = MZ.top;
    nicCardX.filter(x => Math.abs(x - bx) < MZ.w / 2).forEach((x, n) => {
      const inn = Math.sign(bx - x);
      smdRow(N, top, [x - 0.12, nicZ + 0.165], [x + 0.12, nicZ + 0.165], 9, true, 31 + n);
      for (const s of [-1, 1]) smdRow(N, top, [x + s * 0.165, nicZ - 0.1], [x + s * 0.165, nicZ + 0.1], 7, false, 37 + n + s);
      for (const k of [0, 1]) { const ix = x + inn * (0.27 + k * 0.08); S.box(0.06, 0.045, 0.06, MAT.inductor, ix, top + 0.0225, nicZ - 0.06); inductorTop(N, ix, top + 0.046, nicZ - 0.06, 0.06); }
      S.box(0.05, 0.012, 0.05, MAT.black, x + inn * 0.31, top + 0.006, nicZ + 0.05);
      smdRow(N, top, [x + inn * 0.24, nicZ + 0.11], [x + inn * 0.4, nicZ + 0.11], 6, true, 43 + n);
    });
    S.box(0.045, 0.012, 0.06, MAT.black, bx, top + 0.006, mezzZ + 0.12);
    N.box(0.03, 0.012, 0.02, MAT.nickel, bx + 0.07, top + 0.006, mezzZ + 0.12);
    N.box(0.14, 0.001, 0.05, MAT.white, bx, top + 0.0006, mezzZ - 0.12);
    smdRow(N, top, [bx - 0.05, mezzZ + 0.05], [bx + 0.05, mezzZ + 0.05], 5, true, 53);
  }
  for (const x of nicCardX) {
    S.box(0.26, 0.02, 0.26, MAT.silicon, x, mezzY + 0.02, nicZ);
    statusLeds.push({ p: [x + 0.06, mezzY + 0.02, nicZ - 0.165], color: '#5cf29a', rate: 0.5 }, { p: [x + 0.1, mezzY + 0.02, nicZ - 0.165], color: '#3fa8ff', rate: 1.8 });
  }
  // one M.2 boot drive (2242) on the right board ("1x 1.92TB M.2 NVMe"; NVIDIA's top view labels it beside the NICs)
  S.box(0.22, 0.02, 0.42, MAT.pcbBlack, 1.885, floorY + 0.03, -1.0); S.box(0.18, 0.012, 0.22, MAT.black, 1.885, floorY + 0.046, -1.04);
  // RapidLock 12 V and return lugs at each board's front edge, cabled from the PDB
  for (const bx of NVL_BOARD_X) for (const dx of [-0.12, 0.12]) { S.box(0.1, 0.06, 0.08, MAT.copper, bx + dx, floorY + 0.05, P.lugZ); N.box(0.06, 0.02, 0.05, MAT.black, bx + dx, floorY + 0.09, P.lugZ); }
  // out of a connector on the PDB's rear edge, back through the fan row's center channel beside the DC cables, on back between
  // the boards and out along the boards' front strip, under the NIC cables' fan-out, to the lug
  const cable12Path = (bx, dx) => { const s = Math.sign(bx), cx = s * 0.15 + dx * 0.25; return [[cx, floorY + 0.08, P.outZ], [cx, 0.13, P.outZ - 0.2], [cx, 0.13, -0.3], [cx, 0.13, -0.56], [cx + s * 0.1, 0.13, -0.62], [bx + dx - s * 0.08, 0.13, -0.62], [bx + dx, floorY + 0.09, P.lugZ + 0.02]]; };
  for (const bx of NVL_BOARD_X) for (const dx of [-0.12, 0.12]) {
    tube(N, cable12Path(bx, dx), 0.022, cable12, { seg: 8 });
    S.box(0.055, 0.05, 0.08, MAT.black, cable12Path(bx, dx)[0][0], floorY + 0.075, P.outZ);              // its connector on the PDB
  }

  // ---------- the in-tray manifold, wall tubes and quick disconnects ----------
  const M = NVL_MANIFOLD;
  for (const s of [-1, 1]) {
    rbox(S, M.w, M.h, M.d, MAT.nickel, s * M.x, floorY + M.h / 2, M.z, { r: 0.12 });
    S.cylZ(0.07, 0.2, MAT.nickel, s < 0 ? NVL_REAR.qd.inlet : NVL_REAR.qd.outlet, NVL_REAR.qd.y, ZB - 0.1, 24);   // rear quick disconnect
  }
  const plumbing = nvlCoolingParts(), here = new THREE.Matrix4();   // hoses, couplers, cross pipes and wall pipes (nvl-cooling-parts.js)
  const hoseGray = name => Object.assign(new THREE.MeshStandardMaterial({ color: 0xcbccca, roughness: 0.46, metalness: 0 }), { name });
  const pipeGray = hoseGray('Coolant pipe gray'), collarYellow = Object.assign(new THREE.MeshStandardMaterial({ color: 0xe4d97b, roughness: 0.42, metalness: 0 }), { name: 'Coupler collar yellow' });
  N.addM(plumbing.wall, pipeGray, here); N.addM(plumbing.cross, pipeGray, here); N.addM(plumbing.fitting, MAT.nickel, here); N.addM(plumbing.collar, collarYellow, here);

  // ---------- the cooling layer: cold plates seated on their chips and each board's two hoses ----------
  // Its own builder and its own named materials, so it stays one separate set of meshes through the reference export and
  // the Blender build (build-compute.py gathers them under the node IFX_COOLING_LAYER) and the viewer can lift it as one
  // piece to show the chips (NVL_PLATE_LIFT; compute-blender.js). The plate bodies themselves are authored in Blender.
  const CL = new Builder(), { gpuW, cpuW } = model.accel;
  const coolMat = (base, name) => Object.assign(base.clone(), { name: `Cooling layer: ${name}` });
  // Hoses are light gray and unbanded, as NVIDIA's top views show them (Reed, 12/25/2026; braided stainless until then): neutral,
  // so the blue and red stay the coolant layers' own.
  const cool = { hose: hoseGray('Cooling layer: gray hose') };
  const nicEach = model.accel.nicKW * 1000 / 18 / (NVL_NIC.length + NVL_FRONT[model.accel.id].dpuX.length);
  const plateWatts = p => p.kind === 'gpu' ? gpuW : p.kind === 'cpu' ? cpuW : nicEach;
  NVL_COLD_PLATES.forEach((p, k) => {
    coldPlateDetail(S, finish, p.x, p.y, p.z, p.w, heavy && p.kind !== 'nic', p.d);
    const part = `${p.kind}-${k}`;
    // heat out of the package top into the plate's copper face
    for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) heatFlows.push(tagHeat(flow([[p.x + dx * p.w, floorY + 0.09, p.z + dz * p.d], [p.x + dx * p.w, p.y - 0.04, p.z + dz * p.d]], 'hot', { count: 3, speed: 0.5, size: 0.028, k: 2.6, trail: false }), part, plateWatts(p)));
  });
  // Two hoses a board, from the manifold's couplers or a cross pipe to the blocks on its covers (nvl-tray-layout.js nvlHose).
  CL.addM(plumbing.hose, cool.hose, here);
  const coolingFlows = [];                                 // the beads that ride in the hoses lift with the layer
  for (const bx of NVL_BOARD_X) {
    const boardW = 2 * gpuW + cpuW + 2 * nicEach;
    const { sup: supAll, ret: retAll, hoseSup: supHose, hoseRet: retHose, cross, crossKind } = nvlHose(bx);
    // the beads keep inside the drawn tube: they start and stop a hose's width short of its open end, which shows once the layer is lifted
    const short = L => { const [a, b] = L, d = Math.hypot(...b.map((v, k) => v - a[k])), u = Math.min(.9, .075 / d); return [a.map((v, k) => v + (b[k] - v) * u), ...L.slice(1)]; };
    const back = L => short(L.slice().reverse()).reverse(), sup = short(supAll), hoseSup = short(supHose), ret = back(retAll), hoseRet = back(retHose);
    // power-mode coolant beads stay small and below clipping: the heat layer carries the coolant story, and only it draws the water under
    // the closed covers (thin bright lines over black covers looked like cracks in them)
    const beads = [flow(hoseSup, 'cool', { count: 14, speed: 0.8, size: 0.022, k: 1.5, trail: false }), flow(hoseRet, 'warm', { count: 14, speed: 0.8, size: 0.022, k: 1.5, trail: false })];
    const carriers = [tagHeat(flow(sup, 'cool', { count: 20, speed: 0.8, size: 0.045, k: 2.4, trailR: 0.034, trailK: 0.45 }), `water-${bx}`, boardW, 'carrier'),
      tagHeat(flow(ret, 'warm', { count: 20, speed: 0.8, size: 0.045, k: 2.4, trailR: 0.034, trailK: 0.45 }), `water-${bx}`, boardW, 'carrier')];
    for (const f of [...beads, ...carriers]) f.skin = PLUMB.hose * 1.5;   // drawn on the hose they run in (kit.js filmLift)
    // the far side's water on its cross pipe, which stays on the tray's floor when the layer lifts
    const under = [flow(cross, crossKind, { count: 8, speed: 0.8, size: 0.022, k: 1.5, trail: false }), tagHeat(flow(cross, crossKind, { count: 10, speed: 0.8, size: 0.045, k: 2.4, trailR: 0.034, trailK: 0.45 }), `water-${bx}`, boardW, 'carrier')];
    for (const f of under) f.skin = M.cross.r * 1.5;
    flows.push(under[0]); heatFlows.push(under[1]);
    flows.push(...beads); heatFlows.push(...carriers); coolingFlows.push(...beads, ...carriers);
  }
  const trayWaterW = 4 * gpuW + 2 * cpuW + 4 * nicEach;
  for (const s of [-1, 1]) {
    const pts = nvlWallTube(s);
    flows.push(flow(pts, s < 0 ? 'cool' : 'warm', { count: 10, speed: 0.8, size: 0.022, k: 1.5, trail: false }));
    heatFlows.push(tagHeat(flow(pts, s < 0 ? 'cool' : 'warm', { count: 18, speed: 0.8, size: 0.045, k: 2.4, trailR: 0.034, trailK: 0.45 }), 'water-tray', trayWaterW, 'carrier'));
  }

  // ---------- rear NVLink connectors: one behind each GPU, seated on the board's rear edge ----------
  for (const x of NVL_REAR.connectorX) nvConnector(S, N, x, 0.17, NVL_REAR.connectorZ);

  // ---------- fans: eight dual-rotor modules at mid-depth ----------
  const trayFans = [];
  NVL_FANS.forEach(f => {
    const y = floorY + f.h / 2;
    for (const s of [-1, 1]) { S.box(f.w, 0.03, f.d, MAT.fan, f.x, y + s * (f.h / 2 - 0.015), f.z); S.box(0.03, f.h - 0.06, f.d, MAT.fan, f.x + s * (f.w / 2 - 0.015), y, f.z); }
    S.box(f.w - 0.06, f.h - 0.06, 0.04, MAT.fan, f.x, y, f.z);                                    // the motor bulkhead between the two rotors
    for (const s of [-1, 1]) N.cylZ(0.05, 0.08, MAT.darkSteel, f.x, y, f.z + s * 0.08, 14);         // motor hubs
  });
  NVL_FAN_ROTORS.forEach(r => trayFans.push({ p: [r.x, r.y, r.z], axis: 'z', r: r.r }));
  const nvlFans = spinners(trayFans, MAT.darkSteel, { speed: 9 }); nvlFans.mesh.userData.computeDynamic = 'rotor'; scene.add(nvlFans.mesh);

  // ---------- power distribution board, its two bus converters and the 48 V input block ----------
  // Right ahead of the fan row's center channel (NVIDIA's top views): two finned converter bricks, fins along the depth, one
  // either side of the DC cables, which end in the black input block ahead of them.
  S.box(P.w, 0.02, P.d, MAT.pcbBlack, P.x, floorY + 0.04, P.z);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) N.cyl(0.012, 0.03, MAT.nickel, P.x + sx * (P.w / 2 - 0.05), floorY + 0.015, P.z + sz * (P.d / 2 - 0.05), 8);
  const IBC = P.ibc;
  P.ibcX.forEach(x => {
    S.box(IBC.w, 0.08, IBC.d, MAT.darkSteel, x, floorY + 0.09, P.ibcZ);
    for (let f = 0; f < 9; f++) N.box(0.016, 0.18, IBC.d - 0.02, MAT.alu, x - 0.136 + f * 0.034, floorY + 0.22, P.ibcZ);
    warmTops.push([x, floorY + 0.33, P.ibcZ]);
    statusLeds.push({ p: [x, floorY + 0.1, P.ibcZ + IBC.d / 2 + 0.01], color: '#5cf29a', rate: 0 });
  });
  S.box(0.28, 0.1, 0.26, MAT.black, P.inX, floorY + 0.1, P.inZ);                                       // 48 V input block
  for (const s of [-1, 1]) N.box(0.08, 0.012, 0.2, MAT.copper, P.inX + s * 0.07, floorY + 0.156, P.inZ);   // its two lug plates
  // bulk capacitors and the controller along the board's front edge
  if (heavy) for (let k = 0; k < 4; k++) N.cylZ(0.035, 0.12, MAT.darkSteel, P.x - 0.58 + k * 0.08, floorY + 0.085, P.z + P.d / 2 - 0.09, 12);
  N.box(0.12, 0.012, 0.12, MAT.black, P.x + 0.4, floorY + 0.056, P.z + P.d / 2 - 0.1);

  // ---------- the tray BMC board, beside the PDB ----------
  // NVIDIA's top views label it along the PDB's left side: a long narrow board, a module card standing in a slot along it.
  const BM = NVL_BMC, bmcCard = Object.assign(new THREE.MeshStandardMaterial({ color: 0x1d3b2c, roughness: 0.55, metalness: 0.05 }), { name: 'BMC module card' });
  S.box(BM.w, 0.014, BM.d, MAT.pcb, BM.x, floorY + 0.022, BM.z);
  S.box(0.035, 0.03, BM.d - 0.2, MAT.white, BM.x + 0.07, floorY + 0.044, BM.z);                         // the module slot
  S.box(0.012, 0.11, BM.d - 0.24, bmcCard, BM.x + 0.07, floorY + 0.11, BM.z);                         // the BMC module, on edge
  N.box(0.1, 0.012, 0.1, MAT.black, BM.x - 0.06, floorY + 0.035, BM.z - 0.25);                         // BMC SoC and memory
  N.box(0.06, 0.01, 0.1, MAT.black, BM.x - 0.06, floorY + 0.034, BM.z - 0.08);
  // its cable headers: the front one to the console board, the rear one (at the board's inner corner) to the superchip boards
  for (const [x, z] of [[BM.x + 0.08, BM.z - BM.d / 2 + 0.06], [BM.x - 0.07, BM.z + BM.d / 2 - 0.06]]) S.box(0.09, 0.04, 0.06, MAT.black, x, floorY + 0.049, z);
  statusLeds.push({ p: [BM.x - 0.06, floorY + 0.045, BM.z + 0.1], color: '#3fa8ff', rate: 1.1 });

  // ---------- front I/O ----------
  const FRONT = NVL_FRONT[model.accel.id], dpuX = FRONT.dpuX, cageY = FRONT.cageY, nicX = FRONT.cageX;
  const IO = FRONT.io, CB = FRONT.cageBoard, DCARD = FRONT.dpuCard, DSINK = FRONT.dpuSink, CV = FRONT.cover;
  // Each bay is an open-top sheet-metal I/O module from just ahead of the fan row to the front (NVIDIA's GB200 and GB300 top
  // views: "BlueField 3 and OSFP Transceivers"): a floor pan with a black insulator sheet on it, a tall inner wall the front
  // cover rests on, a lower outer wall under the chassis runner and a low rear wall the cables pass over, folded lips along the
  // wall tops. In it: the board under the two OSFP cages, the cages and their seated modules; where the bay has one, the
  // BlueField-3 card (FHHL, 111 x 168 mm) above them with its heat sink on the card's rear half (air-cooled, NVIDIA:
  // "networking and storage devices are air cooled"). The bay's cables come in through a notch at the module's rear inner
  // corner, from the fan row's side channel (cables redrawn 10/31/2026; the notch is representative sheet-metal practice).
  const ioLen = IO.z1 - IO.z0, ioZ = (IO.z0 + IO.z1) / 2, NO = IO.notch, lowZ0 = IO.z0 + NO.d;
  for (const bx of FRONT.bays) {
    const sIn = -Math.sign(bx);                                                                       // toward the center
    S.box(IO.w, 0.006, ioLen, MAT.galv, bx, floorY + 0.003, ioZ);                                       // floor pan
    S.box(IO.w - 0.08, 0.003, CB.z0 - IO.z0 - 0.1, insulator, bx, floorY + 0.0075, (IO.z0 + CB.z0) / 2);   // insulator sheet
    // inner wall: full height under the cover, lower behind it, so the module's inside stays in view; open at the rear notch
    S.box(0.012, IO.wallH, IO.z1 - CV.z0, MAT.galv, bx + sIn * (IO.w / 2 - 0.006), floorY + IO.wallH / 2, (CV.z0 + IO.z1) / 2);
    S.box(0.012, IO.lowH, CV.z0 - lowZ0, MAT.galv, bx + sIn * (IO.w / 2 - 0.006), floorY + IO.lowH / 2, (lowZ0 + CV.z0) / 2);
    S.box(0.012, IO.outerH, ioLen, MAT.galv, bx - sIn * (IO.w / 2 - 0.006), floorY + IO.outerH / 2, ioZ);   // outer wall
    const rearW = IO.w - NO.w, rearX = bx - sIn * NO.w / 2;
    S.box(rearW, IO.rearH, 0.012, MAT.galv, rearX, floorY + IO.rearH / 2, IO.z0 + 0.006);                 // rear wall, up to the notch
    N.box(0.035, 0.006, IO.z1 - CV.z0, MAT.galv, bx + sIn * (IO.w / 2 - 0.0235), floorY + IO.wallH - 0.003, (CV.z0 + IO.z1) / 2);   // folded lips
    N.box(0.035, 0.006, CV.z0 - lowZ0, MAT.galv, bx + sIn * (IO.w / 2 - 0.0235), floorY + IO.lowH - 0.003, (lowZ0 + CV.z0) / 2);
    N.box(0.035, 0.006, ioLen, MAT.galv, bx - sIn * (IO.w / 2 - 0.0235), floorY + IO.outerH - 0.003, ioZ);
    N.box(rearW - 0.024, 0.006, 0.03, MAT.galv, rearX, floorY + IO.rearH - 0.003, IO.z0 + 0.027);
    // the notch's rolled edges: a short return on the rear wall's end and on the inner wall's end
    N.box(0.012, IO.rearH, 0.03, MAT.galv, bx + sIn * (IO.w / 2 - NO.w), floorY + IO.rearH / 2, IO.z0 + 0.021);
    N.box(0.03, IO.lowH, 0.012, MAT.galv, bx + sIn * (IO.w / 2 - 0.021), floorY + IO.lowH / 2, lowZ0 + 0.006);
    if (heavy) for (const z of [IO.z0 + 0.12, CB.z0 - 0.12, IO.z1 - 0.25]) for (const s of [-1, 1]) N.cyl(0.016, 0.01, MAT.nickel, bx + s * (IO.w / 2 - 0.06), floorY + 0.011, z, 10);   // pan screws
    S.box(CB.w, 0.012, CB.z1 - CB.z0, MAT.pcb, bx, floorY + 0.012, (CB.z0 + CB.z1) / 2);                   // the cage board
    for (const sx of [-1, 1]) for (const z of [CB.z0 + 0.27, CB.z1 - 0.05]) N.cyl(0.014, 0.008, MAT.nickel, bx + sx * (CB.w / 2 - 0.04), floorY + 0.022, z, 8);
  }
  for (const x of dpuX) {
    // a green card under a bright aluminum sink, as NVIDIA's top views render it
    S.box(DCARD.w, 0.02, DCARD.z1 - DCARD.z0, MAT.pcb, x, DCARD.y, (DCARD.z0 + DCARD.z1) / 2);
    S.box(0.36, 0.02, 0.36, MAT.silicon, x + DSINK.dx, DCARD.y + 0.02, DSINK.z);
    S.box(DSINK.w, 0.03, DSINK.d, MAT.alu, x + DSINK.dx, DCARD.y + 0.045, DSINK.z);
    for (let f = 0; f < 9; f++) S.box(0.014, 0.13, DSINK.d - 0.02, MAT.alu, x + DSINK.dx - 0.23 + f * 0.0575, DCARD.y + 0.125, DSINK.z);
    for (const sx of [-1, 1]) N.cyl(0.012, 0.17, MAT.nickel, x + sx * 0.5, 0.12, DCARD.z0 + 0.5, 8);    // card standoffs (clear of the cable connectors on its rear edge)
    N.box(0.18, 0.012, 0.1, MAT.black, x + 0.3, DCARD.y + 0.016, DSINK.z - 0.1);                        // the card's DDR5 and BMC parts
    N.box(0.1, 0.012, 0.18, MAT.black, x + 0.3, DCARD.y + 0.016, DSINK.z + 0.16);
    statusLeds.push({ p: [x + 0.3, DCARD.y + 0.02, ZF - 0.3], color: '#e8b23d', rate: 2.4 });
  }
  // the center column's floor between the modules, from the fan gap to the backplane housing: a black insulator sheet under
  // the PDB and the BMC (NVIDIA's top views show it dark around them)
  { const xi = FRONT.bays[1] - IO.w / 2; S.box(2 * xi - 0.01, 0.003, FRONT.bpHousing.z0 - IO.z0, insulator, 0, floorY + 0.0015, (IO.z0 + FRONT.bpHousing.z0) / 2); }
  // The champagne front: a perforated face plate in each bay and over the center, the port and drive openings left in it,
  // and NVIDIA's curved pull handles at both ends (the face's posts, cross members and handles are refined in Blender)
  const face = (x0, x1, y0, y1) => { if (x1 - x0 > 0.003 && y1 - y0 > 0.003) S.box(x1 - x0, y1 - y0, 0.01, champagne, (x0 + x1) / 2, (y0 + y1) / 2, ZF - 0.007); };
  const openings = [];   // [x0, x1, y0, y1] of every port and drive opening, for the perforation
  for (const x of nicX) openings.push([x - OSFP_U.cageW / 2, x + OSFP_U.cageW / 2, cageY - OSFP_U.cageH / 2, cageY + OSFP_U.cageH / 2]);
  for (const x of FRONT.storageX) openings.push([x - QSFP_U.cageW / 2, x + QSFP_U.cageW / 2, FRONT.storageY - QSFP_U.cageH / 2, FRONT.storageY + QSFP_U.cageH / 2]);
  const rj45 = [...FRONT.mgmt.map(m => [m.x, m.y]), [FRONT.inband.x, FRONT.inband.y]];
  for (const [x, y] of rj45) openings.push([x - 0.08, x + 0.08, y - 0.07, y + 0.07]);
  const dv = FRONT.drives, cageX0 = dv.x[0] - dv.pitch / 2, cageX1 = dv.x.at(-1) + dv.pitch / 2;
  openings.push([cageX0, cageX1, floorY + 0.01, floorY + 0.36]);
  // face strips: top band, bottom band, and the posts between the openings
  face(-W / 2, W / 2, H - 0.035, H); face(-W / 2, W / 2, 0, floorY + 0.006);
  for (const bx of FRONT.bays) {
    const x0 = bx - 0.62, x1 = bx + 0.62;
    // the bay's face: everything but its openings (rows of narrow plates between them)
    const mine = openings.filter(o => o[0] > x0 - 0.01 && o[1] < x1 + 0.01).sort((a, b) => a[0] - b[0]);
    for (const [y0, y1] of [[floorY + 0.006, 0.28 - 0.0], [0.28, H - 0.035]]) {
      let x = x0;
      const row = mine.filter(o => o[2] < y1 && o[3] > y0);
      for (const o of row) { if (o[0] > x + 0.005) face(x, o[0], y0, y1); face(o[0], o[1], y0, Math.max(y0, o[2])); face(o[0], o[1], Math.min(y1, o[3]), y1); x = o[1]; }
      if (x < x1 - 0.005) face(x, x1, y0, y1);
    }
  }
  // center: the posts either side of the E1.S cage, then the BMC panel
  face(-0.855, cageX0, floorY + 0.006, H - 0.035); face(cageX1, 0.5, floorY + 0.006, H - 0.035);
  face(0.66, 0.78, floorY + 0.006, H - 0.035); face(0.86, 0.88, floorY + 0.006, H - 0.035);
  face(0.5, 0.66, floorY + 0.006, 0.1); face(0.5, 0.66, 0.24, 0.26); face(0.5, 0.66, 0.4, H - 0.035);
  // perforation: a hex field of small dark holes over the plain face (between the openings)
  if (heavy) {
    const clear = (x, y) => openings.every(o => x < o[0] - 0.03 || x > o[1] + 0.03 || y < o[2] - 0.03 || y > o[3] + 0.03);
    for (const [x0, x1] of [[-2.08, -0.88], [0.92, 2.08]]) for (let r = 0; r < 9; r++) for (let x = x0 + (r % 2) * 0.022; x < x1; x += 0.044) {
      const y = 0.06 + r * 0.038;
      if (y < H - 0.05 && clear(x, y)) N.box(0.024, 0.018, 0.003, MAT.black, x, y, ZF - 0.001);
    }
  }
  // the two curved pull handles at the ends, proud of the face
  for (const s of [-1, 1]) {
    rbox(S, 0.07, H * 0.86, 0.05, champagne, s * 2.22, H / 2, ZF + 0.03, { r: 0.3 });
    for (const dy of [-0.13, 0.13]) S.box(0.06, 0.05, 0.08, champagne, s * 2.19, H / 2 + dy, ZF + 0.005);
  }
  // the E1.S cage: eight bays, four drives fitted (bays 0, 2, 4, 6), blank fillers in the others, backplane behind
  S.box(cageX1 - cageX0, 0.012, dv.d + 0.08, MAT.galv, (cageX0 + cageX1) / 2, floorY + 0.37, dv.z);
  for (let i = 0; i <= 8; i++) S.box(0.008, 0.33, dv.d, MAT.galv, cageX0 + i * dv.pitch, floorY + 0.2, dv.z);
  S.box(cageX1 - cageX0, 0.36, 0.02, MAT.pcb, (cageX0 + cageX1) / 2, floorY + 0.19, FRONT.backplaneZ);
  // the sheet-metal housing over the backplane's rear and the drive cable connectors on its rear face, one per fitted drive, a
  // light plug in each (NVIDIA's top views: a grey housing behind the cage, four connectors with light plugs across it); a
  // small board to its right (unlabeled in the figures)
  const BPH = FRONT.bpHousing, DCN = FRONT.driveConn, AUX = FRONT.auxBoard;
  S.box(cageX1 - cageX0, 0.012, BPH.z1 - BPH.z0, MAT.galv, (cageX0 + cageX1) / 2, floorY + 0.364, (BPH.z0 + BPH.z1) / 2);
  S.box(cageX1 - cageX0, 0.33, 0.012, MAT.galv, (cageX0 + cageX1) / 2, floorY + 0.2, BPH.z0 + 0.006);
  for (const x of [cageX0, cageX1]) S.box(0.012, 0.36, BPH.z1 - BPH.z0, MAT.galv, x, floorY + 0.18, (BPH.z0 + BPH.z1) / 2);
  if (heavy) for (let k = 0; k < 7; k++) N.cyl(0.012, 0.003, MAT.black, cageX0 + 0.1 + k * 0.17, floorY + 0.371, (BPH.z0 + BPH.z1) / 2, 10);
  DCN.x.forEach(x => { S.box(0.11, 0.07, 0.1, MAT.black, x, DCN.y, DCN.z); S.box(0.07, 0.04, 0.06, MAT.white, x, DCN.y + 0.005, DCN.z - 0.075); });
  S.box(AUX.w, 0.012, AUX.d, MAT.pcb, AUX.x, floorY + 0.03, AUX.z);
  S.box(0.08, 0.035, 0.14, MAT.black, AUX.x - 0.04, floorY + 0.054, AUX.z - 0.1); N.box(0.06, 0.01, 0.06, MAT.black, AUX.x + 0.06, floorY + 0.041, AUX.z + 0.12);
  dv.x.forEach((x, i) => {
    if (dv.fitted.includes(i)) {
      S.box(dv.w, dv.h, dv.d, MAT.darkSteel, x, dv.y, dv.z);
      N.box(dv.w * 0.8, dv.h * 0.9, 0.012, champagne, x, dv.y, ZF + 0.004);                          // the sled's front and latch
      statusLeds.push({ p: [x - 0.03, dv.y + 0.13, ZF + 0.012], color: '#5cf29a', rate: 0.3 });
    } else N.box(dv.w * 0.9, dv.h * 0.9, 0.01, MAT.darkSteel, x, dv.y, ZF - 0.02);                    // blank filler
  });
  // the console board behind its ports (the BMC RJ45 over USB, DisplayPort, console; cabled from the BMC board), the pull tab
  S.box(0.3, 0.016, 0.8, MAT.pcb, 0.65, floorY + 0.05, ZF - 0.45);
  const C = FRONT.console;
  S.box(0.1, 0.05, 0.12, MAT.galv, C.usbX, C.usbY, ZF - 0.05); N.box(0.08, 0.025, 0.005, MAT.black, C.usbX, C.usbY, ZF + 0.012);
  S.box(0.08, 0.05, 0.1, MAT.galv, C.dpX, 0.3, ZF - 0.04); N.box(0.06, 0.03, 0.005, MAT.black, C.dpX, 0.3, ZF + 0.012);
  S.box(0.07, 0.04, 0.1, MAT.galv, C.dpX, 0.17, ZF - 0.04); N.box(0.05, 0.02, 0.005, MAT.black, C.dpX, 0.17, ZF + 0.012);
  N.box(0.025, 0.28, 0.06, MAT.black, C.pullX, 0.22, ZF + 0.03);
  // RJ45 jacks: the out-of-band management jacks (tray BMC, BlueField-3 BMCs) and the in-band 10GbE jack: a shielded frame
  // around a dark mouth, link LEDs, a few millimetres proud of the face
  for (const [x, y] of rj45) {
    S.box(0.16, 0.135, 0.2, MAT.galv, x, y, ZF - 0.1);
    for (const s of [-1, 1]) { N.box(0.16, 0.012, 0.012, MAT.nickel, x, y + s * 0.0615, ZF + 0.012); N.box(0.012, 0.135, 0.012, MAT.nickel, x + s * 0.074, y, ZF + 0.012); }
    N.box(0.13, 0.11, 0.004, MAT.black, x, y, ZF + 0.008);
    const ly = y + 0.0285;   // the authored jack's two lamps
    statusLeds.push({ p: [x - 0.0665, ly, ZF + 0.03], color: '#5cf29a', rate: 1.2 }, { p: [x + 0.0665, ly, ZF + 0.03], color: '#f2b84a', rate: 2.1 });
  }
  // A module seated in each OSFP cage: its nose stands 15 mm proud of the face with the MPO receptacle on it, a pull tab
  // below and the lid label on the exposed top. The module is the OSFP MSA's 22.58 x 13.0 mm and the cage the 24.6 x 14.8 mm
  // frame around it (osfp-size.js), as the rack and hall draw them.
  const lidAt = [], nicPorts = modulePorts(model.accel);
  nicX.forEach(x => {
    S.box(OSFP_U.cageW, OSFP_U.cageH, 0.5, MAT.galv, x, cageY, FRONT.cageZ);
    N.box(OSFP_U.w, OSFP_U.h, .15, MAT.nickel, x, cageY, ZF + .045);
    for (let k = 0; k < nicPorts; k++) N.box(nicPorts > 1 ? .07 : .10, .05, .006, MAT.polymer, x + (k - (nicPorts - 1) / 2) * .09, cageY, FRONT.faceZ - .003);
    N.box(.04, .008, .07, MAT.black, x, cageY - OSFP_U.h / 2 - .007, ZF + .135);
    statusLeds.push({ p: [x + .06, cageY + .006, ZF + .1215], color: '#5cf29a', rate: 0 });
    lidAt.push({ p: [x, cageY + OSFP_U.h / 2 + .001, FRONT.lidZ], face: 'top', yaw: 0 });
  });
  // The DPUs' QSFP112 cages (two per BlueField-3) on the card's front edge, their mouths at the face; empty (the cabling is the
  // data center's, not this tray's).
  FRONT.storageX.forEach(x => {
    const qy = FRONT.storageY, o = QSFP_U;
    for (const dy of [-1, 1]) S.box(o.cageW, o.wall, 0.3, MAT.galv, x, qy + dy * (o.innerH + o.wall) / 2, FRONT.storageZ);
    for (const dx of [-1, 1]) S.box(o.wall, o.innerH, 0.3, MAT.galv, x + dx * (o.innerW + o.wall) / 2, qy, FRONT.storageZ);
    N.box(o.innerW - 0.01, o.innerH - 0.01, 0.01, MAT.black, x, qy, ZF - 0.06);
  });
  // ---------- the tray's high-speed cables (cables redrawn 10/31/2026; research/tray-internal-cables-2026-10-31.md) ----------
  // NIC to cage: two Amphenol DensiLink OverPass cables per NIC (nvl-tray-layout.js DENSILINK, nvlCables; SemiAnalysis: the lanes
  // are "routed to the OSFP cages at the front of the chassis with DensiLink connectors"; the HighYield GB200 photo: four braided
  // cables per mezzanine, their heat-shrunk heads plugged vertically into its front edge, through the gaps in the fan row). Each
  // header a light housing in a stainless frame on the mezzanine's front edge with the plug down in it and its polypropylene pull
  // tab; a heat-shrink boot over the plug end and the bend; the round braided cable over and down into the fan row's side channel,
  // through the module's rear notch, along its floor (under the BlueField-3 card) to the OverPass termination at the cage's rear
  // (a cable-terminated cage, the research note's lean: assumption tray-nic-cage-cabling), a second boot into it.
  const CBL = FRONT.cables, DL = DENSILINK, CM = CABLE_MATS, mezzTop = MZ.top;
  for (const c of CBL.densilink) {
    const [hx, hz] = c.head, H = DL.header, Pg = DL.plug, ht = mezzTop + H.h;
    S.box(H.w - 0.016, H.h - 0.004, H.d - 0.016, CM.header, hx, mezzTop + (H.h - 0.004) / 2, hz);
    for (const s of [-1, 1]) { N.box(H.w, H.h, 0.008, CM.frame, hx, mezzTop + H.h / 2, hz + s * (H.d / 2 - 0.004)); N.box(0.008, H.h, H.d - 0.016, CM.frame, hx + s * (H.w / 2 - 0.004), mezzTop + H.h / 2, hz); }
    S.box(Pg.w, Pg.h + 0.015, Pg.d, CM.plug, hx, ht + (Pg.h - 0.015) / 2, hz);                          // the plug, seated in the header
    N.box(0.05, 0.1, 0.006, CM.tab, hx, ht + Pg.h + 0.04, hz - Pg.d / 2 - 0.014, 0, -0.3);             // pull tab, up the plug's rear face
    N.box(0.05, 0.006, 0.026, CM.tab, hx, ht + Pg.h + 0.088, hz - Pg.d / 2 - 0.036, 0, -0.3);          // and its finger loop
    const L = spanLength(c.poly), B0 = DL.boot, B1 = DL.endBoot, rIn = DL.r + 0.003;
    // (Blender rebuilds the sleeve along the same polyline with its braid, build-compute.py densilink_braid)
    sweepRound(N, thinPoly(c.poly, 6, 0.2), DL.r, CM.sleeve, 12);
    sweepRound(N, polySpan(c.poly, 0, B0.len), u => u > 0.88 ? B0.r - (B0.r - rIn) * (u - 0.88) / 0.12 : B0.r, CM.boot, 16);
    sweepRound(N, polySpan(c.poly, L - B1.len, L), u => u < 0.12 ? rIn + (B1.r - rIn) * u / 0.12 : B1.r, CM.boot, 16);
  }
  for (const x of nicX) S.box(OSFP_U.cageW - 0.006, OSFP_U.cageH - 0.006, DL.term.d, CM.term, x, cageY, CBL.termZ + DL.term.d / 2);   // OverPass termination

  // ---------- the front half's other cables ----------
  // NVIDIA's top views show the front half laced with black cables. Drawn after them (assumption tray-front-fill): what each
  // cable joins is the usual server practice, the routes are not taken from a cabling plan.
  // Fan leads: from each module's front face along the gap ahead of the fan row to a header on the PDB's rear edge.
  const fanRank = x => [0.42, 1.02, 1.44, 1.86].findIndex(a => Math.abs(Math.abs(x) - a) < 1e-6);
  NVL_FANS.forEach(f => {
    const s = Math.sign(f.x), j = fanRank(f.x), hx = s * (0.25 + j * 0.055) + (s > 0 ? 0.08 : 0), z = 0.51 + j * 0.022, sx = f.x - s * 0.12;
    tube(N, [[sx, floorY + 0.05, f.z + f.d / 2 + 0.01], [sx, floorY + 0.03, z], [hx, floorY + 0.03, z], [hx, floorY + 0.06, pdbRear + 0.025]], 0.009, harness, { seg: 6 });
    S.box(0.04, 0.025, 0.04, MAT.white, hx, floorY + 0.0625, pdbRear + 0.035);                             // its header
  });
  // 12 V to each I/O module: from a connector on the PDB's side edge, over the BMC board (left) or beside the right converter,
  // in over the module's low inner wall, down along it to the floor and forward to the cage board's rear edge (clear of the
  // cables coming in through the module's rear notch).
  for (const bx of FRONT.bays) {
    const s = Math.sign(bx), ex = s < 0 ? P.x - P.w / 2 + 0.03 : P.x + P.w / 2 - 0.06, wx = s * 0.93, ez = 1.0;
    tube(N, [[ex, floorY + 0.08, ez], [s < 0 ? -0.6 : 0.78, 0.25, 1.2], [s * 0.82, 0.27, 1.42], [wx, 0.23, 1.52], [wx, floorY + 0.045, 1.7], [wx, floorY + 0.045, CB.z0]], 0.018, cable12, { seg: 8 });
    S.box(0.05, 0.045, 0.07, MAT.black, ex, floorY + 0.072, ez);
    S.box(0.08, 0.04, 0.05, MAT.black, wx, floorY + 0.038, CB.z0 + 0.025);
  }
  // The BMC: forward to the console board behind the front ports, and back through the fan row's center channel, over the
  // other cables, to a connector at each superchip board's front edge.
  const bmcRear = [BM.x + 0.08, floorY + 0.06, BM.z - BM.d / 2 + 0.06], bmcFront = [BM.x - 0.07, floorY + 0.06, BM.z + BM.d / 2 - 0.06];
  tube(N, [bmcFront, [BM.x - 0.02, 0.12, BM.z + BM.d / 2 + 0.1], [0, 0.12, 2.1], [0.6, 0.11, 2.22], [0.62, 0.09, 2.85], [0.62, floorY + 0.07, 3.0]], 0.013, harness, { seg: 6 });
  S.box(0.08, 0.03, 0.05, MAT.black, 0.62, floorY + 0.073, 3.02);
  for (const s of [-1, 1]) tube(N, [bmcRear, [BM.x + 0.1, 0.25, 0.8], [BM.x + 0.16, 0.4, 0.72], [-0.3, 0.4, 0.62], [s * 0.18, 0.4, 0.46], [s * 0.18, 0.4, -0.1], [s * 0.36, 0.38, -0.38], [s * 0.46, 0.22, -0.57], [s * 0.46, 0.12, -0.68], [s * 0.46, floorY + 0.07, P.lugZ + 0.02]], 0.012, harness, { seg: 6 });
  // PCIe on MCIO (nvl-tray-layout.js MCIO, boardPcie, nvlCables; research note Q2; SemiAnalysis' board diagrams): each
  // superchip board's receptacles stand in its inner strip beside the mezzanine, vertical, black, a latch window either side of
  // each long face (GB200: one MCIO x16 as two 8X and two SlimSAS x8, empty as in the HighYield photo; GB300: two MCIO x16). The
  // BlueField-3 host's two plugs, each with its stainless latch and release tab, carry the two x8 legs of one braided x16 cable
  // through the fan row's center channel, behind the bus converter and over the NIC cables to two right-angle receptacles on
  // the card's rear edge. The E1.S drives' 6 mm braided x4 cables leave plugs on the backplane housing's rear face: GB200 into
  // right-angle receptacles on the card's rear edge, GB300 back through the center channel to a vertical 4X receptacle on the
  // mezzanine beside each ConnectX-8 (NVIDIA's block diagrams). Receptacle positions on the cards and the mezzanine, and the
  // routes, are representative.
  const recV = (R, x, y0, z, kind, alongZ = false) => {
    const w = alongZ ? R.d : R.w, d = alongZ ? R.w : R.d, mat = kind === 'slimsas8' ? CM.slimsas : CM.mcio;
    S.box(w, R.h, d, mat, x, y0 + R.h / 2, z);
    N.box(alongZ ? w * 0.4 : w - 0.04, 0.002, alongZ ? d - 0.04 : d * 0.4, MAT.black, x, y0 + R.h + 0.001, z);                 // the mating slot
    for (const s of [-1, 1]) for (const t of [-1, 1]) N.box(alongZ ? 0.002 : 0.03, R.h * 0.34, alongZ ? 0.03 : 0.002, MAT.black,
      x + (alongZ ? s * (w / 2 + 0.001) : t * R.w * 0.32), y0 + R.h * 0.62, z + (alongZ ? t * R.w * 0.32 : s * (d / 2 + 0.001)));   // latch windows
    if (kind === 'slimsas8') for (const t of [-1, 1]) N.box(0.016, R.h * 0.8, d * 0.6, CM.slimsas, x + t * (w / 2 + 0.008), y0 + R.h * 0.4, z);   // its end ears
  };
  const plugV = (R, x, y0, z, alongZ = false) => {
    const Pl = MCIO.plug, w = R.w * 0.98, y1 = y0 + R.h, y2 = y0 + Pl.top - Pl.relief, mid = (y1 + y2) / 2;
    // a box with its long side along the receptacle's (a), its short side across it (b), offset dl along and dn across
    const box = (B, a, h, b, mat, yy, dn = 0, dl = 0) => alongZ ? B.box(b, h, a, mat, x + dn, yy, z + dl) : B.box(a, h, b, mat, x + dl, yy, z + dn);
    box(S, w, y2 - y1, Pl.t, CM.mcioPlug, mid);
    box(S, w * 0.8, Pl.relief, Pl.t * 0.75, CM.mcioPlug, y2 + Pl.relief / 2);
    box(N, w * 0.2, (y2 - y1) * 0.8, 0.004, CM.latch, mid, Pl.t / 2 + 0.002);                                                   // stainless latch
    box(N, 0.035, 0.026, 0.005, MAT.black, y2 + 0.01, Pl.t / 2 + 0.004, w * 0.3);                                               // its release tab
  };
  const raRec = (R, x, cardTop, zFace) => {
    const Pl = MCIO.plug, py = cardTop + R.cl;
    S.box(R.w, R.h, R.d, CM.mcio, x, cardTop + R.h / 2, zFace + R.d / 2);
    S.box(R.w + 0.002, Pl.t, Pl.out, CM.mcioPlug, x, py, zFace - Pl.out / 2);
    S.box(R.w * 0.8, Pl.t * 0.75, Pl.relief, CM.mcioPlug, x, py, zFace - Pl.out - Pl.relief / 2);
    N.box(R.w * 0.2, 0.004, Pl.out * 0.75, CM.latch, x, py + Pl.t / 2 + 0.002, zFace - Pl.out * 0.5);                     // stainless latch
  };
  for (const b of FRONT.boardPcie) { recV(MCIO.v8, b.x, boardTop, b.z, b.kind); if (b.use !== 'spare') plugV(MCIO.v8, b.x, boardTop, b.z); }
  const cardTop = DCARD.y + 0.01, raFace = DCARD.z0 + 0.005;
  for (const h of FRONT.dpuHost) for (const [x] of h.card) raRec(MCIO.ra8, x, cardTop, raFace);
  for (const st of FRONT.storage) {
    if (st.to === 'dpu') raRec(MCIO.ra4, st.land[0], cardTop, raFace);
    else { recV(MCIO.v4, st.land[0], mezzTop, st.land[1], 'mcio4', true); plugV(MCIO.v4, st.land[0], mezzTop, st.land[1], true); }
  }
  // the cables: braided round bundles (the photo's), the x16 host cable split at each end under a heat-shrink boot into two x8
  // legs, one per plug
  const MB = MCIO.bundle, SB = MCIO.split;
  for (const h of CBL.host) {
    sweepRound(N, thinPoly(h.trunk, 4, 0.12), h.r, CM.mcioSleeve, 14);
    for (const leg of h.legs) sweepRound(N, thinPoly(leg, 4, 0.12), h.legR, CM.mcioSleeve, 12);
    const L = spanLength(h.trunk), tip = h.r + 0.003;
    sweepRound(N, polySpan(h.trunk, 0, SB.len), u => u > 0.7 ? SB.r - (SB.r - tip) * (u - 0.7) / 0.3 : SB.r, CM.splitBoot, 16);
    sweepRound(N, polySpan(h.trunk, L - SB.len, L), u => u < 0.3 ? tip + (SB.r - tip) * u / 0.3 : SB.r, CM.splitBoot, 16);
  }
  for (const c of CBL.drive) sweepRound(N, thinPoly(c.poly, 4, 0.12), c.r, CM.mcioSleeve, 12);
  // cable ties: a nylon band round each DensiLink bundle just behind the fan row and round each NIC's pair before its cage, its
  // locking head on it (nvl-tray-layout.js ties)
  for (const t of CBL.ties) {
    const b = 0.013, w = 0.046, cx = (t.x0 + t.x1) / 2, cy = (t.y0 + t.y1) / 2, iw = t.x1 - t.x0, ih = t.y1 - t.y0;
    for (const sy of [-1, 1]) N.box(iw + 2 * b, b, w, CM.tie, cx, cy + sy * (ih / 2 + b / 2), t.z);
    for (const sx of [-1, 1]) N.box(b, ih, w, CM.tie, cx + sx * (iw / 2 + b / 2), cy, t.z);
    if (t.z < 0) N.box(0.05, 0.07, 0.062, CM.tie, cx + Math.sign(cx) * (iw / 2 + b + 0.025), t.y0 + 0.05, t.z);   // beside it: the drive cables pass over this one
    else N.box(0.07, 0.05, 0.062, CM.tie, cx + iw / 2 - 0.035, t.y1 + b + 0.025, t.z);
  }
  // the connectors at each superchip board's front edge: the BMC's
  for (const x of FRONT.edgeConn.x) S.box(0.1, 0.04, 0.05, MAT.black, x, floorY + 0.04, FRONT.edgeConn.z);

  // ---------- the front cover ----------
  // NVIDIA's top views: a full-width sheet-metal cover over the front bays, from the E1.S cage's rear to the front bezel,
  // resting on the I/O modules' inner walls and the cage, with a sparse grid of holes and a few slots. Drawn in place: from
  // above it hides the cages, the BlueField-3 cards' front halves and the drives (already under the cage's top sheet); the
  // front views show their faces.
  const cvD = CV.z1 - CV.z0, cvZ = (CV.z0 + CV.z1) / 2;
  S.box(CV.w, CV.t, cvD, MAT.galv, 0, CV.y, cvZ);
  N.box(CV.w, 0.005, 0.03, MAT.galv, 0, CV.y + CV.t / 2 + 0.0025, CV.z0 + 0.015);                      // the hemmed rear edge
  if (heavy) {
    const top = CV.y + CV.t / 2 + 0.0008;
    for (let c = 0; c < 14; c++) for (let r = 0; r < 5; r++) {
      const x = -1.95 + c * 0.3, z = CV.z0 + 0.16 + r * 0.22;
      if ((c + r) % 3 === 1) N.box(0.024, 0.0016, 0.08, MAT.black, x, top, z);                          // slot
      else N.cyl(0.011, 0.0016, MAT.black, x, top, z, 10);                                               // hole
    }
    for (const x of [-2.0, -IO.w / 2 - 0.25, IO.w / 2 + 0.25, 2.0]) for (const z of [CV.z0 + 0.08, CV.z1 - 0.08]) N.cyl(0.02, 0.008, MAT.nickel, x, CV.y + CV.t / 2 + 0.004, z, 12);   // captive screws
  }
  // board population: decoupling around the GPUs, Grace and LPDDR5X, and bypass rows by each NIC chip
  const top = boardTop;
  gpus.forEach(([gx, gz], k) => {
    for (const [g, pitch] of [[0.03, 0.03], [0.05, 0.045]]) for (const sx of [-1, 1]) smdRow(N, top, [gx + sx * (PKG.substrate.w / 2 + g), gz - 0.38], [gx + sx * (PKG.substrate.w / 2 + g), gz + 0.38], Math.round(0.76 / pitch), false, k * 13 + sx + g * 100);
  });
  cpus.forEach(([cx, cz], k) => {
    smdFrame(N, top, cx, cz, 0.58, 0.58, 0.05, 0.032, 90 + k);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) smdRow(N, top, [cx + side * 0.76, cz + NVL_LPDDR.dz[i] - 0.04], [cx + side * 0.76, cz + NVL_LPDDR.dz[i] + 0.04], 3, false, 95 + i + k * 4);
  });

  scene.add(S.build()); scene.add(N.build({ cast: false }));
  const coolingLayer = CL.build(); coolingLayer.name = 'Cooling layer';
  for (const m of coolingLayer.children) m.name = m.material.name;
  scene.add(coolingLayer);
  // what lifts together (compute-blender.js swaps the layer for the authored one; stage.js drives the lift)
  scene.userData.cooling = { layer: coolingLayer, flows: coolingFlows, lift: NVL_PLATE_LIFT };
  trayLidLabels(scene, model.accel, lidAt);

  // ---------- power: busbar clip -> DC cables -> PDB converters -> 12 V cables -> each board's regulators ----------
  const inPdb = [P.x - P.w / 2, floorY, P.z - P.d / 2, P.x + P.w / 2, floorY + 0.35, P.z + P.d / 2];
  for (const s of [-1, 1]) flows.push(flow([[0, 0.2, ZB - 0.2], [0, 0.2, ZB + 0.2], ...dcPath(s), [P.ibcX[s < 0 ? 0 : 1], floorY + 0.1, P.ibcZ]], 'dc',
    { count: 12, speed: 1.2, size: 0.028, k: 1.8, trailR: 0.01, audit: { within: [...dcBox, inPdb], why: 'through the busbar clip contacts in their housing, then inside the drawn DC cable to the PDB input block and across the board to its converter' } }));
  const bars12 = [];
  NVL_BOARD_X.forEach(bx => {
    const path = cable12Path(bx, 0.12 * Math.sign(bx));
    flows.push(flow([[P.ibcX[bx < 0 ? 0 : 1], floorY + 0.1, P.ibcZ], ...path], 'bus12', { count: 14, speed: 1.1, size: 0.03, trailR: 0.01, audit: { through: true, why: 'out of the converter onto the PDB, then inside the drawn 12 V cable to the board lug' } }));
    // on the board: from the lug back along the 12 V plane to each GPU's regulator row (an inner-layer pour)
    const lug = [bx + 0.12 * Math.sign(bx), floorY + 0.02, P.lugZ];
    for (const [gx, gz] of NVL_GPU.filter(([gx]) => Math.sign(gx) === Math.sign(bx))) {
      const pts = [lug, [lug[0], floorY + 0.02, gz + VRM_DZ + 0.12], [gx, floorY + 0.02, gz + VRM_DZ + 0.12], [gx, floorY + 0.05, gz + VRM_DZ]];
      bars12.push([Math.min(lug[0], gx) - 0.05, floorY, gz + VRM_DZ, Math.max(lug[0], gx) + 0.05, floorY + 0.06, P.lugZ + 0.05]);
      flows.push(flow(pts, 'bus12', { count: 6, speed: 0.9, size: 0.026, trailR: 0.009, audit: { within: bars12.slice(-1), why: 'inside the board\'s 12 V plane, an inner layer' } }));
    }
  });
  flows.forEach(f => scene.add(f.group));

  // ---------- data: NVLink out the back, C2C to the CPU, PCIe to the NICs, the NICs' lanes out the front ----------
  // Every route follows its board bus (tray-pcb.js nvlLayout): NVLink leaves each GPU's rear edge on an inner layer, up a via
  // and straight back into the connector behind it; C2C leaves Grace's rear edge 0.12 toward each GPU, one diagonal, in
  // through the open slot in that GPU's regulator row; PCIe leaves Grace's front edge to each NIC. The boards mirror each other.
  const yT = floorY + 0.07, yIn = floorY + 0.01;
  const inBoard = { within: [[-2.1, floorY, B.z0, 2.1, floorY + 0.02, B.z1]], why: 'escape on an inner layer under the package edge, up a via to the top layer' };
  gpus.forEach(([gx, gz]) => {
    dataFlows.push(flow([[gx, yIn, gz - 0.3], [gx, yIn, gz - 0.5], [gx, yT, gz - 0.5], [gx, yT, NVL_REAR.connectorZ + 0.1]], 'nvl', { count: 10, speed: 0.9, size: 0.026, k: 2.4, trailR: 0.009, audit: inBoard }));
  });
  const opts = { count: 5, speed: 0.6, size: 0.022, k: 2.2, trailR: 0.008, audit: inBoard };
  cpus.forEach(([cx, cz]) => {
    for (const [gx, gz] of gpus.filter(([gx]) => Math.sign(gx) === Math.sign(cx))) {
      const a = Math.sign(gx - cx) * 0.12, b = c2cSide(gx) * 0.24;
      for (const o of [-0.012, 0.012]) {
        const pts = [[cx + a + o, yIn, cz - 0.25], [cx + a + o, yIn, -2.24], [cx + a + o, yT, -2.24], [gx + b + o, yT, -2.32], [gx + b + o, yT, -2.51], [gx + b + o, yIn, -2.51], [gx + b + o, yIn, gz + 0.3]];
        dataFlows.push(flow(o > 0 ? pts.reverse() : pts, 'c2c', opts));
      }
    }
    NVL_NIC.forEach(([nx], i) => {
      if (Math.sign(nx) !== Math.sign(cx)) return;
      const l = NVL_NIC_LINK[i];
      // behind the mezzanine on the top layer, under its rear edge into the Mirror Mezz connector, up through it to the chip
      dataFlows.push(flow([[l.escapeX, yIn, cz + 0.25], [l.escapeX, yIn, l.viaZ], [l.escapeX, yT, l.viaZ], [l.connX, yT, l.endZ], [l.connX, boardTop + 0.006, l.connZ - l.mmD / 2], [l.connX, boardTop + MZ.stack / 2, l.connZ], [nx, mezzY + 0.02, nicZ - 0.08]], 'pcie',
        { count: 6, speed: 0.75, size: 0.026, k: 2.2, trailR: 0.009, audit: { within: [...inBoard.within, [Math.min(l.connX, nx) - l.mmW / 2 - 0.02, floorY, l.endZ - 0.02, Math.max(l.connX, nx) + l.mmW / 2 + 0.02, MZ.top + 0.03, nicZ]], why: inBoard.why + '; under the mezzanine into its Mirror Mezz connector and up through it to the chip' } }));
    });
  });
  // Along a drawn cable (nvl-tray-layout.js nvlCables poly), just over it: lifted clear of the round cable,
  // every few samples.
  const SC = NVL_SIDE_CHANNEL, chanZ0 = SC.z0 - 0.08, chanZ1 = SC.z1 + 0.08;
  const overRound = (c, lift) => c.poly.filter((_, j) => j % 3 === 0 || j === c.poly.length - 1).map(([px, py, pz]) => [px, py + c.r + lift, pz]);
  const overPoly = (poly, r, lift) => poly.filter((_, j) => j % 3 === 0 || j === poly.length - 1).map(([px, py, pz]) => [px, py + r + lift, pz]);
  // each NIC's lanes: out of the chip into its DensiLink header, along its cable (in the fan row's side channel near the channel's
  // middle, just over one cable of the bundle), through the OverPass termination into its cage and the module seated there
  const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  nicCardX.forEach((x, i) => {
    const s = Math.sign(x), c = CBL.densilink.find(c => c.nic === i && Math.abs(c.head[0]) < Math.abs(x)), cx = nicX[i];
    const top = DL.rows[1] + DL.r + 0.015 + (c.row === 'high' ? 0.012 : 0);
    const ride = overRound(c, 0.012).map(([px, py, pz]) => {
      const w = smooth((pz - (chanZ0 - 0.22)) / 0.22) * smooth(((chanZ1 + 0.22) - pz) / 0.22);   // 1 inside the channel, easing out over 22 mm
      return [px + (s * (SC.x + 0.015) - px) * w, py + (top - py) * w, pz];
    });
    const [mx] = c.cage, termZ = CBL.termZ;
    dataFlows.push(flow([[x, mezzY + 0.03, nicZ], [c.head[0], mezzTop + 0.02, c.head[1]], ...ride, [mx, cageY, termZ + DL.term.d], [cx, cageY, ZF - 0.3], [cx, cageY, ZF + 0.1]], 'eth', { count: 10, speed: 0.9, size: 0.03, k: 2.3, trailR: 0.01,
      audit: { within: [[c.head[0] - DL.header.w / 2 - 0.02, mezzY - 0.02, c.head[1] - DL.header.d / 2 - 0.03, c.head[0] + DL.header.w / 2 + 0.02, mezzTop + DL.header.h + 0.02, c.head[1] + DL.header.d / 2 + 0.02],
        [Math.min(mx, cx) - OSFP_U.cageW / 2 - 0.02, cageY - OSFP_U.cageH / 2 - 0.02, termZ - 0.03, Math.max(mx, cx) + OSFP_U.cageW / 2 + 0.02, cageY + OSFP_U.cageH / 2 + 0.02, ZF + 0.15]],
        why: 'out of the chip into its DensiLink header and plug; at the front through the OverPass termination into the cage and the module seated in it' } }));
  });
  // Storage (NVIDIA's block diagrams): each fitted E1.S drive's lanes out of the drive through its backplane and housing
  // connector, along its MCIO 4X cable to its BlueField-3 (GB200) or ConnectX-8 (GB300): into the card's right-angle receptacle
  // and across the card to the chip, or down through the mezzanine's receptacle and across the mezzanine to the chip. Each
  // BlueField-3's host link: from Grace's front edge on an inner layer to its MCIO receptacle in the board's inner strip, up its
  // plug and along one x8 leg and the x16 cable to the card, across the card to the chip. (Each ConnectX's own host link to Grace is the
  // Mirror Mezz route above.)
  const plugY = CBL.plugY, plugZ = CBL.plugZ;
  CBL.drive.forEach((c, k) => {
    const st = FRONT.storage[k], x = DCN.x[k], [lx, lz] = st.land;
    const chip = st.to === 'dpu' ? [dpuX[st.index] + DSINK.dx, DCARD.y + 0.02, DSINK.z] : [NVL_NIC[st.index][0], mezzY + 0.02, nicZ];
    const end = st.to === 'dpu' ? [Math.min(lx, chip[0]) - MCIO.ra4.w / 2 - 0.02, DCARD.y - 0.02, plugZ - 0.02, Math.max(lx, chip[0]) + MCIO.ra4.w / 2 + 0.02, plugY + MCIO.plug.t, DSINK.z + 0.05]
      : [Math.min(lx, chip[0]) - 0.06, mezzY - 0.02, Math.min(lz, nicZ) - MCIO.v4.w / 2 - 0.02, Math.max(lx, chip[0]) + 0.06, mezzTop + MCIO.plug.top + 0.02, Math.max(lz, nicZ) + MCIO.v4.w / 2 + 0.02];
    const tail = st.to === 'dpu' ? [[lx, plugY, DCARD.z0 + 0.03], chip] : [[lx, mezzTop + 0.01, lz], chip];
    const f = flow([[x, dv.y, dv.z], [x, DCN.y, dv.z - dv.d / 2 - 0.03], ...overPoly(c.poly, c.r, 0.01), ...tail], 'pcie', { count: 5, speed: 0.6, size: 0.024, k: 2.0, trailR: 0.008,
      audit: { within: [[x - 0.08, floorY, DCN.z - 0.16, x + 0.08, floorY + 0.36, dv.z + 0.6], end], why: 'out of the drive through its backplane, housing and cable plug; at the far end through its MCIO plug and receptacle and across the card or mezzanine to the chip' } });
    f.storageDrive = k; dataFlows.push(f);
  });
  FRONT.dpuHost.forEach((h, d) => {
    const s = Math.sign(h.board[0][0]), gx = NVL_BOARD_X[s < 0 ? 0 : 1], cz = NVL_CPU[0][1], chip = [dpuX[d] + DSINK.dx, DCARD.y + 0.02, DSINK.z];
    const c = CBL.host.find(c => c.dpu === d), [[bx, bz], [, zB]] = c.board, [hx] = c.card;
    const f = flow([[gx, yIn, cz + 0.25], [bx, yIn, bz], [bx, boardTop + MCIO.v8.h, bz], ...overPoly(c.x8[0], c.legR, 0.01), [hx, plugY, DCARD.z0 + 0.03], chip], 'pcie', { count: 6, speed: 0.6, size: 0.024, k: 2.0, trailR: 0.008,
      audit: { within: [...inBoard.within, [bx - MCIO.v8.w / 2 - 0.02, floorY, Math.min(bz, zB) - 0.06, bx + MCIO.v8.w / 2 + 0.02, boardTop + MCIO.plug.top + 0.03, Math.max(bz, zB) + 0.06],
        ...c.splits.map(([sx, sy, sz]) => [sx - 0.1, sy - 0.08, sz - 0.1, sx + 0.1, sy + 0.08, sz + 0.1]),
        [Math.min(hx, chip[0]) - MCIO.ra8.w / 2 - 0.02, DCARD.y - 0.02, plugZ - 0.02, Math.max(hx, chip[0]) + MCIO.ra8.w / 2 + 0.02, plugY + MCIO.plug.t, DSINK.z + 0.05]],
        why: inBoard.why + '; up through its MCIO receptacle and plug, along the cable through the boot at each split; at the card through the right-angle plug and receptacle and across the card to the chip' } });
    f.dpuHost = d; dataFlows.push(f);
  });
  // the DPU's ports: out of the chip under its sink, forward over its card to its QSFP112 cages
  // (into the first cage, ending behind its mouth: a path out through the front face crossed the face plate between the cages)
  for (const x of dpuX) {
    const cx = FRONT.storageX.find(q => Math.abs(q - x) < 0.6), chipX = x + DSINK.dx, cy = FRONT.storageY;
    dataFlows.push(flow([[chipX, 0.25, DSINK.z], [chipX, 0.25, ZF - 0.7], [cx, cy, ZF - 0.4], [cx, cy, ZF - 0.08]], 'eth', { count: 5, speed: 0.6, size: 0.028, k: 1.6, trailR: 0.01,
      audit: { within: [[chipX - 0.1, DCARD.y - 0.02, DSINK.z - 0.05, chipX + 0.1, 0.3, ZF - 0.62], [cx - 0.11, cy - 0.06, ZF - 0.5, cx + 0.11, cy + 0.06, ZF - 0.05]],
        why: 'out of the chip under its heat sink, over the card, into the QSFP112 cage through its rear connector' } }));
  }
  dataFlows.forEach(f => scene.add(f.group));
  // air over the parts water does not reach, front to back through the fan row: one tray's share of the rack's NICs, DPUs,
  // drives, fans and management, and of its bus-converter losses
  const trayAirW = (model.accel.nicKW + model.accel.otherKW + model.rack.ibcLossKW) * 1000 / 18;
  NVL_FANS.forEach(f => heatFlows.push(tagHeat(flow([[f.x * 0.9, 0.3, ZF - 0.8], [f.x, 0.25, f.z + 0.4], [f.x, 0.25, f.z - 0.4], [f.x * 0.9, 0.3, ZB + 1.2]], 'air', { count: 6, speed: 0.9, size: 0.04, k: 2.0, opacity: 0.8, trail: false }), 'tray-air', trayAirW, 'carrier')));
  balanceHeat(heatFlows);
  heatFlows.forEach(f => scene.add(f.group));

  // status LEDs on the NICs, DPUs, drives and converters; a faint warm-air shimmer over the bus converters. The front frame's top and
  // bottom rails stand ahead of the face the jack and drive lights sit on (their round edges left out of the boxes).
  const rail = (y0, y1) => [[-2.2, y0, ZF - 0.028], [2.2, y1, ZF + 0.038]];
  const leds = blinkers(statusLeds, { ...STATUS_LIGHT, behind: [rail(0.388, 0.434), rail(0.012, 0.059)] }); scene.add(leds.mesh);
  // each bus converter's loss (the rack's over 18 trays and two converters) against a GPU: on the one log rule
  const ibcW = model.rack.ibcLossKW * 1000 / 18 / P.ibcX.length;
  const shimmer = heavy ? plumes(warmTops.map(p => ({ p, dir: [0, 1, 0] })), { perEmitter: 8, size: 0.13, grow: 2.0, life: 1.8, rise: 0.3, drift: [0.03, 0, 0.015], spread: 0.14, color: '#ffddb0', opacity: heatIntensity(0.1, ibcW, gpuW), additive: true }) : null;
  if (shimmer) scene.add(shimmer.points);

  // The power layer's glow (src/power-glow.js): every part on the tray that draws power, on its own watts. The GPUs, Grace and
  // its memory from the model; each regulator row its GPU's conversion loss; each bus converter its share of the rack's; the
  // rack's NIC and DPU power over the tray's NIC chips and DPUs, its drive, fan and management power over the drives and fans,
  // evenly; each module its fabric allowance.
  const PD = [], A_ = model.accel, onBoard = floorY + 0.022;
  const lp = PART_W.superchip.lpddr, nLp = 2 * NVL_LPDDR.dx.length * NVL_LPDDR.dz.length;
  gpus.forEach(([x, z], i) => {
    PD.push({ id: `gpu-${i}`, part: 'gpu', watts: A_.gpuW, volt: 'core', at: [x, onBoard, z], size: [PKG.substrate.w, PKG.substrate.d] });
    PD.push({ id: `vrm-${i}`, part: 'vrm', watts: A_.gpuW * (1 / A_.vrmEff - 1), at: [x, onBoard, z + VRM_DZ], size: [0.82, 0.22] });
  });
  cpus.forEach(([x, z], i) => {
    PD.push({ id: `cpu-${i}`, part: 'grace', watts: A_.cpuW - nLp * lp, volt: 'core', at: [x, onBoard, z], size: [0.62, 0.62] });
    for (const side of [-1, 1]) NVL_LPDDR.dx.forEach((dx, c) => NVL_LPDDR.dz.forEach((dz, k) => PD.push({ id: `lpddr-${i}-${side}-${c}-${k}`, part: 'lpddr', watts: lp, at: [x + side * dx, onBoard, z + dz], size: [NVL_LPDDR.w, NVL_LPDDR.d] })));
  });
  P.ibcX.forEach((x, i) => PD.push({ id: `ibc-${i}`, part: 'ibc', watts: ibcW, at: [x, floorY + 0.06, P.ibcZ], size: [0.5, 0.45] }));
  const otherEach = A_.otherKW * 1000 / 18 / (dv.fitted.length + NVL_FANS.length);
  nicCardX.forEach((x, i) => PD.push({ id: `nic-${i}`, part: 'nic', watts: nicEach, at: [x, mezzY + 0.012, nicZ], size: [0.3, 0.3] }));
  dpuX.forEach((x, i) => PD.push({ id: `dpu-${i}`, part: 'nic', watts: nicEach, at: [x + DSINK.dx, DCARD.y + 0.012, DSINK.z], size: [0.4, 0.45] }));
  dv.fitted.forEach((b, i) => PD.push({ id: `drive-${i}`, part: 'nic', watts: otherEach, at: [dv.x[b], floorY + 0.002, dv.z], size: [dv.w, dv.d] }));
  NVL_FANS.forEach((f, i) => PD.push({ id: `fan-${i}`, watts: otherEach, at: [f.x, floorY + 0.002, f.z], size: [f.w, f.d] }));
  nicX.forEach((x, i) => PD.push({ id: `osfp-${i}`, part: 'osfp', watts: FABRICS[A_.nicPortGbps].gpuModuleW, volt: 'v33', at: [x, cageY + OSFP_U.cageH / 2 + 0.002, FRONT.cageZ], size: [0.2, 0.5] }));

  const [g0x, g0z] = gpus[1];
  // The cooling layer's control: seated to start; picking a part that lies under a plate lifts it, picking the plates
  // seats it. The plates' pin rides with the layer.
  const cooling = coolingLift(scene, { liftOnPick: ['gpu', 'grace', 'nic', 'gpuheat', 'cx', 'vrm', 'lpddr', 'c2c'], seatOnPick: ['coldplates'] });
  const coldplatesHot = { pos: [NVL_GPU[1][0], 0.42, NVL_GPU[1][1]], rides: 'cooling', view: { pos: [-3.2, 2.3, -0.4], target: [-0.9, 0.22, -2.4] } };
  // Picking a part under the covers lifts them first (cooling-lift.js), 16 cm up, clear of these views: each looks down over the front of
  // its part from under the lifted layer (its copper stands 0.12 + NVL_PLATE_LIFT over the floor, its hoses' free ends as high), steep
  // enough to see over the walls and the fan row. A phone stands farther back on the same line.
  const under = (at, from, far, more = {}) => ({ exact: true, pos: from, target: at, portrait: { pos: far, target: at }, ...more });
  const gpuAt = [gpus[3][0], 0.07, gpus[3][1] - 0.02];
  const gpuClose = { pos: [gpus[3][0], 0.2, gpus[3][1]], exposure: 0.9, view: under(gpuAt, [gpuAt[0] - 0.16, 1.02, gpuAt[2] + 1.18], [gpuAt[0] - 0.12, 1.42, gpuAt[2] + 1.5]) };
  const c0 = cpus[0][0], vrmAt = [g0x, 0.07, g0z + VRM_DZ];
  const graceView = under([c0, 0.07, cpus[0][1] - 0.02], [c0 + 0.2, 1.42, cpus[0][1] + 1.5], [c0 + 0.16, 1.5, cpus[0][1] + 1.75]);
  const c2cView = under([c0 + 0.1, 0.06, -2.36], [c0 + 0.32, 1.4, -0.86], [c0 + 0.2, 1.52, -0.72]);
  const vrmView = under(vrmAt, [g0x + 0.14, 0.98, vrmAt[2] + 1.12], [g0x + 0.1, 1.4, vrmAt[2] + 1.5]);
  const heatView = under([gpus[3][0] - 0.1, 0.5, gpus[3][1] + 0.05], [gpus[3][0] + 2.3, 1.45, gpus[3][1] + 1.3], [gpus[3][0] + 2.7, 1.5, gpus[3][1] + 1.6]);
  scene.userData.traySkins = NVL_SKINS;   // how the authored model's blacks, bronze and boards sit in the level's light (compute-art-direction.js)
  finishCompute(scene, finish);
  scene.userData.gpuPackageDrawn = pkgLog;
  scene.userData.computeGeneration = { id: model.accel.id, gpus: 4, cpus: 2, fans: NVL_FANS.length, fanRotors: NVL_FAN_ROTORS.length, dpuCount: dpuX.length, nicCount: 4, nic: ultra ? 'ConnectX-8' : 'ConnectX-7',
    memoryModules: 'soldered LPDDR5X', lpddrPerCpu: nLp, nicBoards: 2, densiLinkCables: FRONT.cables.densilink.length, mcioCables: 2 * FRONT.cables.host.length + FRONT.cables.drive.length, cableTies: FRONT.cables.ties.length, quickDisconnects: 2, mgmtJacks: FRONT.mgmt.length, driveBays: dv.x.length, drivesFitted: dv.fitted.length, depthMm: D * 100, representative: true };
  const hs = (p, off) => ({ pos: p, view: { pos: p.map((v, i) => v + off[i]), target: p } });
  // the NICs are seen with the cooling lifted, from the front over the fan row
  const nicHot = hs([nicCardX[2], 0.3, nicZ], [0.3, 1.15, 1.2]);
  const osfpHot = { pos: [nicX[2], 0.46, ZF - 0.2], view: { pos: [nicX[2] + 0.6, 1.4, ZF + 3.0], target: [nicX[2], 0.2, ZF - 0.3] } };
  const fansHot = hs([0.42, 0.5, NVL_FANS[0].z], [1.9, 1.9, 3.2]);
  const qdHot = { pos: [NVL_REAR.qd.outlet, 0.4, ZB - 0.1], view: { pos: [3.4, 2.2, ZB - 2.6], target: [1.6, 0.2, ZB] } };
  const nvconnHot = { pos: [NVL_REAR.connectorX[3], 0.4, NVL_REAR.connectorZ], view: { pos: [3.4, 2.2, ZB - 2.6], target: [1.3, 0.2, ZB] } };
  return {
    // the GPU name etched on each package's front substrate margin, clear of its capacitor ring (package-marks.js)
    printSpots: [etch('GPU package marking', GPU_NAME[model.accel.id], [.2, .055], gpus.map(([x, z]) => ({ from: [x - .15, floorY + .0895, z + (PKG.ring.d - PKG.ring.bandD) / 2], dir: [0, -1, 0] })), { ink: RING_INK }),
      // each E1.S sled's front carries its capacity: NVIDIA's DGX GB guide lists "4x 3.84TB E1.S NVMe per compute tray" for both
      // generations (Lenovo's reference BOM fits 3.84 TB as well; 7.68 TB is an option)
      { name: 'E1.S drive capacity', lines: [{ text: 'E1.S', size: .34, weight: 700 }, { text: '3.84 TB', size: .4, weight: 700 }],
        text: { px: 96, aspect: 0.6, ink: '#2a2620', align: 'center', pad: .04 }, size: [.084, .14],
        spots: dv.fitted.map(b => ({ from: [dv.x[b] - .0245, dv.y + .02, ZF + .7], dir: [0, 0, -1] })), material: { roughness: .5 } }],
    scene, flows, powerDraw: PD,
    look: { env: 'studio', envIntensity: 0.5, exposure: 0.98, bloom: 0.36, threshold: 2.0, ao: 0.12, dof: true },
    camera: { pos: [5.9, 6.4, 7.6], target: [0, 0.1, -0.4], near: 0.02, far: 400, min: 1, max: 30 },
    hotspots: {
      osfp: osfpHot,
      clip: { pos: [0, 0.4, ZB - 0.15], view: { pos: [2.4, 2.2, ZB - 3.0], target: [0, 0.2, ZB] } },
      ibc: hs([P.ibcX[0], 0.35, P.ibcZ], [-1.4, 2.2, 1.6]),
      vrm: { pos: [g0x, 0.2, g0z + VRM_DZ], view: vrmView },
      gpu: gpuClose,
      grace: { pos: [cpus[0][0], 0.18, cpus[0][1]], view: graceView },
      // Close on the outboard LPDDR5X columns beside Grace; the pin sits on a package, not bare board.
      lpddr: { pos: [cpus[1][0] + NVL_LPDDR.dx[1], 0.12, cpus[1][1] + NVL_LPDDR.dz[1]], view: { pos: [cpus[1][0] + 1.6, 1.4, cpus[1][1] + 1.4], target: [cpus[1][0] + 0.5, 0.05, cpus[1][1]] } },
      coldplates: coldplatesHot,
      nic: nicHot,
      nvconn: nvconnHot,
    },
    dataFlows, heatFlows,
    // tools/flows.mjs: NVLink and C2C stay over a board: the two superchip boards
    flowAudit: { floatR: 0.25, boardCls: ['nvl', 'c2c'], boards: NVL_BOARD_X.map(bx => [bx - B.w / 2, bx + B.w / 2, B.z0, B.z1]) },
    heatHotspots: {
      osfp: osfpHot,
      coldplates: coldplatesHot,
      gpuheat: { pos: [gpus[3][0], 0.2, gpus[3][1]], view: heatView },
      fans: fansHot,
      qd: qdHot,
    },
    dataHotspots: {
      nvconn: nvconnHot,
      c2c: { pos: [cpus[0][0], 0.3, -2.3], view: c2cView },
      cx: nicHot,
      osfp: osfpHot,
      dpu: hs([dpuX.at(-1) + DSINK.dx, 0.42, DSINK.z], [-1.2, 1.6, 2.6]),
      gpu: gpuClose,
    },
    cooling,
    update(t, dt) { nvlFans.update(t); leds.update(t); if (shimmer) shimmer.update(t); return cooling.step(dt); },
  };
}
