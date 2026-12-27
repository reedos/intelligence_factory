// The GB200/GB300 tray's coolant plumbing as geometry (12/25/2026, close-up review L4.5; redrawn 12/26/2026 from NVIDIA's top views,
// L4.6): the light gray hoses, the quick couplers they end in with their yellow collars, the cross pipes on the floor and the two
// wall pipes. Everything that belongs to a hose is swept along the hose's own curve. tray.js draws these as its plain stand-ins; the
// shared Blender kit (tools/blender/gb_tray_compute.py) draws the visible ones from the same lines (nvl-tray-layout.js).
// Tray units (10 cm), tray frame. Representative: the fittings follow no one product.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NVL_BOARD_X, NVL_HOSE_R, NVL_MANIFOLD, NVL_WALL_R, nvlHose, nvlWallTube } from './nvl-tray-layout.js';

export const PLUMB = {
  hose: NVL_HOSE_R, wall: NVL_WALL_R,                                  // outer radii of the board hoses and the wall pipes
  coupler: { r: 0.074, ring: 0.089, collar: 0.081 },                  // the quick coupler's body, its knurled ring and the yellow collar
  wallNut: { r: 0.078, len: 0.05 },
};

const UP = new THREE.Vector3(0, 1, 0);
/** A hose's centre line by distance: at(s) gives the point there and the two axes square to the hose. */
export function hoseLine(pts) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));   // the curve the coolant beads follow (kit.js flow)
  curve.arcLengthDivisions = 600;
  const length = curve.getLength();
  return { curve, length, at(s) {
    const u = THREE.MathUtils.clamp(s / length, 0, 1), p = curve.getPointAt(u), t = curve.getTangentAt(u), n = new THREE.Vector3().crossVectors(UP, t).normalize();
    return { p, t, n, b: new THREE.Vector3().crossVectors(t, n) };
  } };
}
// A turned profile [[distance along the hose, radius], ...] swept along the hose. Each step of the profile is its own strip with
// its own slope, so shoulders stay crisp; `flat` gives a nut its flats; `smooth` one strip with shared rings (a hose).
function sweep(line, profile, sides, { flat = false, smooth = false } = {}) {
  const pos = [], nor = [], idx = [], ring = (s, r, slope, a0 = 0) => {
    const f = line.at(s), base = pos.length / 3, L = Math.hypot(1, slope);
    for (let k = 0; k <= sides; k++) {
      const a = a0 + k / sides * Math.PI * 2, d = f.n.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.b, Math.sin(a));
      const q = f.p.clone().addScaledVector(d, r), m = d.addScaledVector(f.t, -slope).divideScalar(L);
      pos.push(q.x, q.y, q.z); nor.push(m.x, m.y, m.z);
    }
    return base;
  };
  const stitch = (a, b) => { for (let k = 0; k < sides; k++) idx.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k); };
  if (smooth) { let prev = null; for (const [s, r] of profile) { const b = ring(s, r, 0); if (prev !== null) stitch(prev, b); prev = b; } }
  else for (let i = 1; i < profile.length; i++) {
    const [s0, r0] = profile[i - 1], [s1, r1] = profile[i], ds = s1 - s0, slope = Math.abs(ds) < 1e-6 ? (r1 < r0 ? -1 : 1) * 1e3 : (r1 - r0) / ds;
    stitch(ring(s0, r0, slope, flat ? Math.PI / 6 : 0), ring(s1, r1, slope, flat ? Math.PI / 6 : 0));
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  if (flat) { g = g.toNonIndexed(); g.computeVertexNormals(); }
  return g;
}
const hose = (line, r, step = 0.05) => { const n = Math.ceil(line.length / step); return sweep(line, Array.from({ length: n + 1 }, (_, i) => [i / n * line.length, r]), 16, { smooth: true }); };
/** Every piece, by the material it wears: { hose, fitting, collar, cross, wall } (BufferGeometry each). Hoses lift with the cooling layer;
    the couplers, collars, cross pipes and wall pipes stay in the tray. */
export function nvlCoolingParts() {
  const out = { hose: [], fitting: [], collar: [], cross: [], wall: [] }, M = NVL_MANIFOLD, C = M.coupler, R = PLUMB.coupler;
  for (const bx of NVL_BOARD_X) {
    const h = nvlHose(bx);
    for (const pts of [h.hoseSup, h.hoseRet]) out.hose.push(hose(hoseLine(pts), PLUMB.hose));
    out.cross.push(hose(hoseLine(h.cross), M.cross.r));
  }
  // two couplers on each block's inner face, lying across the tray: a body, a ring, and the yellow collar at its inner end
  for (const s of [-1, 1]) for (const z of C.z) {
    const face = M.x - M.w / 2, line = hoseLine([[s * face, C.y, z], [s * (face + C.collar[0]) / 2, C.y, z], [s * C.collar[0], C.y, z]]), end = face - C.collar[1];
    out.fitting.push(sweep(line, [[0, 0.056], [0.056, 0.056], [0.07, R.ring], [0.285, R.ring], [0.3, R.r], [end, R.r]], 20));
    out.collar.push(sweep(line, [[end, R.r - 0.004], [end + 0.006, R.collar], [line.length - 0.006, R.collar], [line.length, 0]], 20));
  }
  for (const side of [-1, 1]) {
    // from the rear: the pipe's last stretch runs straight into the manifold block's rear face, through a nut
    const pts = nvlWallTube(side), line = hoseLine(side < 0 ? pts : pts.slice().reverse()), face = M.z - M.d / 2, W = PLUMB.wallNut, e = 0.006;
    out.wall.push(hose(line, PLUMB.wall, 0.06));
    let s = line.length; while (line.at(s).p.z > face) s -= 0.002;
    out.wall.push(sweep(line, [[s - W.len, PLUMB.wall], [s - W.len, W.r - e], [s - W.len + e, W.r], [s, W.r]], 6, { flat: true }));
  }
  const strip = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; };
  return Object.fromEntries(Object.entries(out).map(([k, list]) => [k, mergeGeometries(list.map(strip), false)]));
}
