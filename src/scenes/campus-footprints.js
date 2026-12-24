// Where the campus's solid things meet the ground, worked out from their own geometry (12/23/2026; a fresh judge:
// "buildings meet the ground with no darkening at the foot"). campus-grounding.js paints a soft shade along these
// outlines. Nothing here draws.
//
//   standingParts(geometry)   the separate solid parts of one geometry (vertices that share a place are one vertex,
//                             and what is joined by a triangle is one part), each with the rectangle its lowest
//                             35 cm covers: a wall panel, a fin, a skid, a post. A part on thin legs, or a frame,
//                             is told from a part with a solid foot by how much of that rectangle's edge it touches.
//   footOutline(rects)        the outline of several such rectangles taken together, as straight runs with a mark at
//                             each end saying whether the outline turns away there (an outer corner) or back on
//                             itself (an inner one). Rectangles that overlap or touch give one outline, so a hall
//                             made of forty panels and fins gets one band along its foot and none is laid twice.
import * as THREE from 'three';

export const FOOT = {
  slice: 0.35,        // the lowest stretch of a part that counts as its foot, m
  tall: 0.6,          // a part lower than this is a slab or a kerb: ground, not something standing on it
  small: 0.25,        // a foot shorter than this both ways is a rod or a bolt: left out
  solid: 0.5,         // share of the foot rectangle's edge the part must touch to be a solid foot
  thin: 0.05,         // a wall with no thickness still gets this much, m
  snap: 0.01,         // outline corners closer than this are one corner, m
  round: [0.6, 8],    // a foot with corners rounded wider than this keeps them, each as this many straight pieces (the modeled wall's own count)
};

// ---------- the parts of a geometry ----------
/** @returns {{ min: number[], max: number[], rect: number[], round: boolean, cover: number }[]} rect: [x0, z0, x1, z1] */
export function standingParts(geometry, { slice = FOOT.slice, tall = FOOT.tall, small = FOOT.small, solid = FOOT.solid } = {}) {
  const pos = geometry?.attributes?.position;
  if (!pos || !pos.count) return [];
  const n = pos.count, P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i); }
  // vertices at one place become one: a table of first comers, by place to the nearest 2 mm
  const size = 1 << Math.ceil(Math.log2(n * 2 + 1)), table = new Int32Array(size).fill(-1), parent = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const x = Math.round(P[i * 3] * 500), y = Math.round(P[i * 3 + 1] * 500), z = Math.round(P[i * 3 + 2] * 500);
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) {
      const j = table[h];
      if (j < 0) { table[h] = i; parent[i] = i; break; }
      if (Math.round(P[j * 3] * 500) === x && Math.round(P[j * 3 + 1] * 500) === y && Math.round(P[j * 3 + 2] * 500) === z) { parent[i] = j; break; }
      h = (h + 1) & (size - 1);
    }
  }
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const index = geometry.index, count = index ? index.count : n, corner = i => index ? index.getX(i) : i;
  for (let i = 0; i + 2 < count; i += 3) { const a = find(corner(i)); for (const j of [i + 1, i + 2]) { const b = find(corner(j)); if (a !== b) parent[b] = a; } }
  // each part's box
  const parts = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i); let p = parts.get(r);
    if (!p) parts.set(r, p = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], rect: [Infinity, Infinity, -Infinity, -Infinity], low: [], edges: [] });
    for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < p.min[k]) p.min[k] = v; if (v > p.max[k]) p.max[k] = v; }
  }
  const standing = [...parts.entries()].filter(([, p]) => p.max[1] - p.min[1] >= tall);
  if (!standing.length) return [];
  const keep = new Map(standing);
  // each part's foot: its vertices in the lowest slice, and the triangle edges that lie wholly in it
  for (let i = 0; i < n; i++) {
    const p = keep.get(find(i)); if (!p || P[i * 3 + 1] > p.min[1] + slice) continue;
    const x = P[i * 3], z = P[i * 3 + 2];
    p.low.push(x, z);
    if (x < p.rect[0]) p.rect[0] = x; if (z < p.rect[1]) p.rect[1] = z; if (x > p.rect[2]) p.rect[2] = x; if (z > p.rect[3]) p.rect[3] = z;
  }
  for (let i = 0; i + 2 < count; i += 3) {
    const a = corner(i), b = corner(i + 1), c = corner(i + 2), p = keep.get(find(a)); if (!p) continue;
    const top = p.min[1] + slice, la = P[a * 3 + 1] <= top, lb = P[b * 3 + 1] <= top, lc = P[c * 3 + 1] <= top;
    if (la && lb) p.edges.push(a, b); if (lb && lc) p.edges.push(b, c); if (lc && la) p.edges.push(c, a);
  }
  const out = [];
  for (const p of keep.values()) {
    const [x0, z0, x1, z1] = p.rect, w = x1 - x0, d = z1 - z0;
    if (!(Math.max(w, d) >= small)) continue;
    // round: the foot's vertices all lie about as far from its middle (a tank, a pier)
    // and no farther than half its width, which a square post's corners are; a cap's middle vertex does not count
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, half = Math.max(w, d) / 2; let near = Infinity, far = 0;
    for (let i = 0; i < p.low.length; i += 2) { const r = Math.hypot(p.low[i] - cx, p.low[i + 1] - cz); if (r > half * 0.2 && r < near) near = r; if (r > far) far = r; }
    const round = p.low.length >= 12 && far > 0 && far < half * 1.2 && (far - near) / far < 0.16 && Math.abs(w - d) < 0.16 * Math.max(w, d);
    // solid: how much of the rectangle's edge the foot's own edges run along (a box all of it, four legs a little)
    const BINS = 16, seen = new Uint8Array(BINS * 4), tolX = Math.max(0.03, w * 0.06), tolZ = Math.max(0.03, d * 0.06);
    const mark = (side, a, b, lo, span) => { if (!(span > 1e-6)) { seen.fill(1, side * BINS, side * BINS + BINS); return; } const i0 = Math.max(0, Math.floor((Math.min(a, b) - lo) / span * BINS)), i1 = Math.min(BINS - 1, Math.floor((Math.max(a, b) - lo) / span * BINS - 1e-6)); for (let i = i0; i <= i1; i++) seen[side * BINS + i] = 1; };
    for (let i = 0; i < p.edges.length; i += 2) {
      const a = p.edges[i], b = p.edges[i + 1], ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2];
      if (az - z0 <= tolZ && bz - z0 <= tolZ) mark(0, ax, bx, x0, w);
      if (z1 - az <= tolZ && z1 - bz <= tolZ) mark(1, ax, bx, x0, w);
      if (ax - x0 <= tolX && bx - x0 <= tolX) mark(2, az, bz, z0, d);
      if (x1 - ax <= tolX && x1 - bx <= tolX) mark(3, az, bz, z0, d);
    }
    let touched = 0; for (const v of seen) touched += v;
    const cover = touched / seen.length;
    if (!round && cover < solid) continue;
    out.push({ min: p.min, max: p.max, rect: p.rect, round, cover, corner: round ? 0 : cornerRadius(p.low, p.rect) });
  }
  return out;
}

// How far a foot's corners are rounded, all four alike (a building with rounded corners), or 0. Its straight sides end that
// far short of the rectangle's corner, and its points in between lie on the arc.
function cornerRadius(low, [x0, z0, x1, z1]) {
  let radius = 0, out = 0;
  for (const [x, z, sx, sz] of [[x0, z0, 1, 1], [x1, z0, -1, 1], [x0, z1, 1, -1], [x1, z1, -1, -1]]) {
    let u = Infinity, v = Infinity;                       // where the two sides that meet here end
    for (let i = 0; i < low.length; i += 2) { const a = (low[i] - x) * sx, b = (low[i + 1] - z) * sz; if (b < 0.004 && a < u) u = a; if (a < 0.004 && b < v) v = b; }
    if (!(u >= FOOT.round[0] && Math.abs(u - v) < 0.05 * u) || (radius && Math.abs(u - radius) > 0.05 * radius)) return 0;
    radius ||= u;
    for (let i = 0; i < low.length; i += 2) { const a = u - (low[i] - x) * sx, b = u - (low[i + 1] - z) * sz; if (a > 0 && b > 0) out = Math.max(out, Math.hypot(a, b) / u); }
  }
  return out > 0.97 && out < 1.03 ? radius : 0;
}
// Brings the foot of every part that ends a little over the ground down to it: a part whose lowest point is between `to`
// and `from` has the vertices of its lowest `slice` moved down together, so its bevel keeps its shape. In place; returns
// how many parts were moved.
export function reachGround(geometry, { from = 0.35, to = 0.05, slice = 0.1 } = {}) {
  const pos = geometry.attributes.position, n = pos.count, index = geometry.index, count = index ? index.count : n, corner = i => index ? index.getX(i) : i;
  const parent = Int32Array.from({ length: n }, (_, i) => i), at = new Map();
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`; if (at.has(k)) parent[i] = at.get(k); else at.set(k, i); }
  for (let i = 0; i + 2 < count; i += 3) { const a = find(corner(i)); for (const j of [i + 1, i + 2]) { const b = find(corner(j)); if (a !== b) parent[b] = a; } }
  const low = new Map(); for (let i = 0; i < n; i++) { const r = find(i), y = pos.getY(i); if (!(low.get(r) <= y)) low.set(r, y); }
  let moved = 0; for (const y of low.values()) if (y > to && y <= from) moved++;
  for (let i = 0; i < n; i++) { const y = low.get(find(i)); if (y > to && y <= from && pos.getY(i) < y + slice) pos.setY(i, pos.getY(i) - y + to); }
  if (moved) { pos.needsUpdate = true; geometry.boundingBox = geometry.boundingSphere = null; }
  return moved;
}

// ---------- the outline of several rectangles ----------
// rects: [{ x0, z0, x1, z1, h }] in one frame, sides along its axes. `h` (the part's height) rides along: each run
// carries the tallest of the parts it borders. Returns runs [{ ax, az, bx, bz, nx, nz, e0, e1, h }]: from a to b, with
// (nx, nz) pointing out of the shape; e0 and e1 are +1 where the outline turns away at that end (an outer corner) and
// -1 where it turns back toward the outside (an inner corner).
export function footOutline(rects, { snap = FOOT.snap, thin = FOOT.thin } = {}) {
  if (!rects.length) return [];
  const q = v => Math.round(v / snap) * snap;
  const R = rects.map(r => {
    let x0 = q(r.x0), x1 = q(r.x1), z0 = q(r.z0), z1 = q(r.z1);
    if (x1 - x0 < thin) { const m = (x0 + x1) / 2; x0 = q(m - thin / 2); x1 = x0 + q(thin); }
    if (z1 - z0 < thin) { const m = (z0 + z1) / 2; z0 = q(m - thin / 2); z1 = z0 + q(thin); }
    return { x0, x1, z0, z1, h: r.h ?? 1, corner: r.corner ?? 0 };
  });
  const uniq = a => { a.sort((p, s) => p - s); const o = []; for (const v of a) if (!o.length || v - o[o.length - 1] > snap / 2) o.push(v); return o; };
  const xs = uniq(R.flatMap(r => [r.x0, r.x1])), zs = uniq(R.flatMap(r => [r.z0, r.z1]));
  const at = (a, v) => { let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v - snap / 2) lo = m + 1; else hi = m; } return lo; };
  const nx = xs.length - 1, nz = zs.length - 1;
  if (nx < 1 || nz < 1 || nx * nz > 4e6) return [];
  const tall = new Float32Array(nx * nz);        // 0: empty; else the tallest part over the cell
  for (const r of R) { const i0 = at(xs, r.x0), i1 = at(xs, r.x1), j0 = at(zs, r.z0), j1 = at(zs, r.z1); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (r.h > tall[j * nx + i]) tall[j * nx + i] = r.h; }
  const cell = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz ? 0 : tall[j * nx + i];
  // a grid line's stretch is outline where one side of it is filled and the other is not: +1 filled on the low side
  const H = (i, j) => (cell(i, j - 1) > 0 ? 1 : 0) - (cell(i, j) > 0 ? 1 : 0);      // along x at z = zs[j], between cells (i, j-1) and (i, j)
  const V = (i, j) => (cell(i - 1, j) > 0 ? 1 : 0) - (cell(i, j) > 0 ? 1 : 0);      // along z at x = xs[i], between cells (i-1, j) and (i, j)
  const runs = [];
  // the end of a run: the outline goes on along the crossing line, either on the outer side (an inner corner) or on the
  // inner side (an outer corner); where two shapes touch at a point it does both, and the corner counts as an outer one
  const end = (outer, inner) => outer && !inner ? -1 : 1;
  for (let j = 0; j <= nz; j++) for (let i = 0; i < nx;) {
    const s = H(i, j); if (!s) { i++; continue; }
    let k = i, h = 0; while (k < nx && H(k, j) === s) { h = Math.max(h, s > 0 ? cell(k, j - 1) : cell(k, j)); k++; }
    // s > 0: filled below (smaller z), outside is +z, so the outer side of the line is row j and the inner side row j-1
    const jo = s > 0 ? j : j - 1, ji = s > 0 ? j - 1 : j;
    runs.push({ ax: xs[i], az: zs[j], bx: xs[k], bz: zs[j], nx: 0, nz: s, e0: end(V(i, jo) !== 0, V(i, ji) !== 0), e1: end(V(k, jo) !== 0, V(k, ji) !== 0), h });
    i = k;
  }
  for (let i = 0; i <= nx; i++) for (let j = 0; j < nz;) {
    const s = V(i, j); if (!s) { j++; continue; }
    let k = j, h = 0; while (k < nz && V(i, k) === s) { h = Math.max(h, s > 0 ? cell(i - 1, k) : cell(i, k)); k++; }
    const io = s > 0 ? i : i - 1, ii = s > 0 ? i - 1 : i;
    runs.push({ ax: xs[i], az: zs[j], bx: xs[i], bz: zs[k], nx: s, nz: 0, e0: end(H(io, j) !== 0, H(ii, j) !== 0), e1: end(H(io, k) !== 0, H(ii, k) !== 0), h });
    j = k;
  }
  // a rectangle with rounded corners: where a corner of it is a corner of the outline, the two runs stop short and short
  // pieces go round the arc. Where one piece turns into the next each is cut on half the turn.
  const steps = FOOT.round[1], half = Math.tan(Math.PI / 8 / steps), full = Math.tan(Math.PI / 4 / steps), same = (a, b) => Math.abs(a - b) < snap / 2;
  for (const { x0, x1, z0, z1, h, corner: c } of R) if (c > 0) for (const [x, z, sx, sz] of [[x0, z0, 1, 1], [x1, z0, -1, 1], [x0, z1, 1, -1], [x1, z1, -1, -1]]) {
    const along = runs.find(r => r.nz === -sz && same(r.az, z) && same(sx > 0 ? r.ax : r.bx, x)), down = runs.find(r => r.nx === -sx && same(r.ax, x) && same(sz > 0 ? r.az : r.bz, z));
    if (!along || !down || along.bx - along.ax < c || down.bz - down.az < c) continue;
    if (sx > 0) { along.ax += c; along.e0 = half; } else { along.bx -= c; along.e1 = half; }
    if (sz > 0) { down.az += c; down.e0 = half; } else { down.bz -= c; down.e1 = half; }
    const cx = x + sx * c, cz = z + sz * c, on = k => { const a = Math.PI / 2 * k / steps; return [cx - sx * c * Math.cos(a), cz - sz * c * Math.sin(a)]; };
    for (let k = 0; k < steps; k++) {
      const [ax, az] = on(k), [bx, bz] = on(k + 1), a = Math.PI / 2 * (k + 0.5) / steps;
      runs.push({ ax, az, bx, bz, nx: -sx * Math.cos(a), nz: -sz * Math.sin(a), e0: k ? full : half, e1: k < steps - 1 ? full : half, h });
    }
  }
  return runs;
}

// A matrix that only turns a thing about the vertical and sizes it: [cos, sin, sx, sy, sz], or null if it leans.
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
export function upright(matrix) {
  matrix.extractBasis(_x, _y, _z);
  const sx = _x.length(), sy = _y.length(), sz = _z.length();
  if (!(sx > 0 && sy > 0 && sz > 0) || Math.abs(_y.y) / sy < 0.999 || Math.abs(_x.y) / sx > 0.03 || Math.abs(_z.y) / sz > 0.03 || _y.y < 0) return null;
  return { cos: _x.x / sx, sin: _x.z / sx, sx, sy, sz, flip: _x.x * _z.z - _x.z * _z.x < 0 };
}
