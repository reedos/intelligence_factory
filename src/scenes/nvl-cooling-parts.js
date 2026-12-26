// The GB200/GB300 tray's coolant plumbing as geometry: the hoses, the fittings they run through, their colored ID bands and
// the two wall tubes (12/25/2026, close-up review L4.5). Everything that belongs to a hose is swept along the hose's own
// curve, so a band wraps its hose and a nut sits square on it wherever the hose bends; before, each was a short straight
// piece laid along the hose's direction at the fitting, and the hose had curved away from it. tray.js draws these, and
// tools/patch-tray-cooling.mjs puts the same pieces into the authored tray files, so there is one drawing.
// Tray units (10 cm), tray frame. Representative: the fittings follow no one product.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NVL_BOARD_X, NVL_COLD_PLATES, NVL_FLOOR_Y, NVL_MANIFOLD, nvlHose, nvlWallTube } from './nvl-tray-layout.js';

export const PLUMB = {
  hose: 0.034,                                                         // outer radius of every hose and wall tube
  barrel: { r: 0.056, over: 0.05, cap: 0.012, foot: [0.066, 0.018] },   // the upright fitting a hose runs through: radius, height over the hose's axis, cap, foot (radius, height)
  nut: { r: 0.052, from: 0.05, to: 0.088 },                           // hex nut, along the hose from the fitting's axis (r across corners)
  band: { r: 0.0395, from: 0.092, to: 0.142, lip: 0.005 },             // the ID band: a snug sleeve on the hose right outside the nut
  lid: 0.1,                                                            // a cold plate's lid top above its drawing datum (compute-finish.js coldPlateDetail)
  wallNut: { r: 0.054, len: 0.05 },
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
// an upright turned piece at (x, z) from a profile [[y, radius], ...], bottom to top
function turned(x, z, profile, sides = 28) {
  const pos = [], nor = [], idx = [];
  for (let i = 1; i < profile.length; i++) {
    const [y0, r0] = profile[i - 1], [y1, r1] = profile[i], L = Math.hypot(y1 - y0, r1 - r0) || 1, nr = (y1 - y0) / L, ny = (r0 - r1) / L, a = pos.length / 3;
    for (const [y, r] of [[y0, r0], [y1, r1]]) for (let k = 0; k <= sides; k++) { const w = k / sides * Math.PI * 2, c = Math.cos(w), s = Math.sin(w); pos.push(x + c * r, y, z + s * r); nor.push(c * nr, ny, s * nr); }
    for (let k = 0; k < sides; k++) { const p = a + k, q = a + sides + 1 + k; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
const barrel = (x, z, foot, axis) => {
  const B = PLUMB.barrel, top = axis + B.over, e = 0.006;
  return turned(x, z, [[foot, B.foot[0]], [foot + B.foot[1] - e, B.foot[0]], [foot + B.foot[1], B.foot[0] - e], [foot + B.foot[1], B.r], [top - e, B.r], [top, B.r - e], [top, B.r - 0.012], [top + B.cap, B.r - 0.016], [top + B.cap, 0]]);
};
const nut = (line, s, sgn) => { const N = PLUMB.nut, a = s + sgn * N.from, b = s + sgn * N.to, [lo, hi] = a < b ? [a, b] : [b, a], e = 0.005; return sweep(line, [[lo, PLUMB.hose], [lo, N.r - e], [lo + e, N.r], [hi - e, N.r], [hi, N.r - e], [hi, PLUMB.hose]], 6, { flat: true }); };
const band = (line, s, sgn) => { const N = PLUMB.band, a = s + sgn * N.from, b = s + sgn * N.to, [lo, hi] = a < b ? [a, b] : [b, a], mid = (lo + hi) / 2; return sweep(line, [[lo, PLUMB.hose - 0.001], [lo + N.lip * 0.4, N.r - 0.002], [lo + N.lip, N.r], [mid, N.r], [hi - N.lip, N.r], [hi - N.lip * 0.4, N.r - 0.002], [hi, PLUMB.hose - 0.001]], 20); };

/** Where along a hose its control point i lies. */
export function distanceAt(line, pts, i) {
  const target = new THREE.Vector3(...pts[i]); let best = 0, d = Infinity;
  for (let k = 0; k <= 2000; k++) { const s = k / 2000 * line.length, q = line.curve.getPointAt(k / 2000).distanceTo(target); if (q < d) { d = q; best = s; } }
  return best;
}
/** Every piece, by the material it wears: { hose, fitting, supply, return, wall } (BufferGeometry each). `board` limits it to one board. */
export function nvlCoolingParts() {
  const out = { hose: [], fitting: [], supply: [], return: [], wall: [] };
  const lidUnder = (x, z) => { const p = NVL_COLD_PLATES.find(q => Math.abs(x - q.x) < q.w / 2 && Math.abs(z - q.z) < q.d / 2); return p ? p.y + PLUMB.lid : NVL_FLOOR_Y + NVL_MANIFOLD.h; };
  for (const bx of NVL_BOARD_X) {
    const { sup, ret, supFit, retFit } = nvlHose(bx), upright = new Map();
    for (const [pts, fits, name] of [[sup, supFit, 'supply'], [ret, retFit, 'return']]) {
      const line = hoseLine(pts);
      out.hose.push(hose(line, PLUMB.hose));
      for (const i of fits) {
        const [x, y, z] = pts[i], key = `${x.toFixed(3)},${z.toFixed(3)}`, s = distanceAt(line, pts, i);
        upright.set(key, { x, z, y: Math.max(y, upright.get(key)?.y ?? -Infinity) });   // the two hoses meet in one fitting over the inner GPU
        for (const sgn of [-1, 1]) {
          if ((i === 0 && sgn < 0) || (i === pts.length - 1 && sgn > 0)) continue;          // nothing past a hose's end
          out.fitting.push(nut(line, s, sgn)); out[name].push(band(line, s, sgn));
        }
      }
    }
    for (const u of upright.values()) out.fitting.push(barrel(u.x, u.z, lidUnder(u.x, u.z), u.y));
  }
  for (const side of [-1, 1]) {
    // from the rear: the tube's last stretch runs straight into the manifold block's rear face, through a nut
    const pts = nvlWallTube(side), line = hoseLine(side < 0 ? pts : pts.slice().reverse()), face = NVL_MANIFOLD.z - NVL_MANIFOLD.d / 2, W = PLUMB.wallNut, e = 0.006;
    out.wall.push(hose(line, PLUMB.hose, 0.06));
    let s = line.length; while (line.at(s).p.z > face) s -= 0.002;
    out.wall.push(sweep(line, [[s - W.len, PLUMB.hose], [s - W.len, W.r - e], [s - W.len + e, W.r], [s, W.r]], 6, { flat: true }));
    out.wall.push(sweep(line, [[s - W.len - 0.03, PLUMB.hose], [s - W.len - 0.03 + e, PLUMB.hose + 0.006], [s - W.len, PLUMB.hose + 0.006]], 16));
  }
  const strip = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; };
  return Object.fromEntries(Object.entries(out).map(([k, list]) => [k, mergeGeometries(list.map(strip), false)]));
}
