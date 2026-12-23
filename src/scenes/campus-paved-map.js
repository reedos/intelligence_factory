// The campus's map of everything that is not open ground (12/23/2026): roads, kerbs, pads, yards, the car park, and
// the foot of every building and machine. The meadow's taller grass reads it, so a blade knows it stands on open
// meadow and not in a road or through a wall (campus-ground.js).
// It is worked out once from the built scene itself, not from a list kept beside it: every solid, lit thing the
// campus has drawn that comes within reach of a blade's height leaves its outline, seen from straight above. So a
// bigger campus, another chip generation or a different plant needs no second plan to keep in step.
// What it holds: for each texel's middle, the distance in metres to the nearest such thing (0 on or inside one), up
// to `reach`. Read between texel middles, as the graphics card reads it, that distance is never more than `slack`
// too long (the proof is one line: a texel's value is true at its middle, distance changes by no more than a metre
// a metre, and no point is further than 0.71 texel from the four middles round it; the test checks it against the
// scene). A blade that keeps `slack` plus its own lean away from a reading of zero therefore touches nothing.
import * as THREE from 'three';

export const PAVED = {
  band: [0.02, 0.45],      // a triangle counts if it has a corner between these heights (m): the tallest blade's tip is at 0.38
  cells: 1000000,          // texels at most: one byte each, so the map is a megabyte at most
  rings: 3,                // texels round a thing within which the distance is worked out; beyond, it is `reach`
  small: 0.3,              // a triangle whose outline is no bigger than this (m) counts as the box round it
  thin: 0.5,               // a thing no wider than this (m), standing alone, is left off: a post, a pole
};

// Is this mesh part of the ground a blade may stand on or something that moves or sways over it, and so not on the map?
function open(o) {
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (o.name === 'Fence chain-link') return false;                            // the woven wire is see-through, but a blade through it is not right: its line is kept short, as a fence line is
  if (!m || !m.isMeshStandardMaterial || m.transparent) return true;          // glows, decals, flows, glass, sky
  if (m.userData?.campusGround) return true;                                   // terrain, meadow, lawns, the blades
  for (let q = o; q; q = q.parent) {
    if (q.userData?.treeLevel || q.userData?.flowAuditIgnore || q.userData?.runtimeOverlay) return true;   // trees; cars, trucks, walkers
    if (/^Campus woodland|^Blender SITE_/.test(q.name || '')) return true;      // trees; the people who stand on the grass
  }
  return false;
}

// The outlines, from straight above: [x0, z0, x1, z1, x2, z2] a triangle, in world metres. `rect` {x0, z0, x1, z1}
// is the part of the campus the map covers; what lies wholly outside it (by `pad`) is left out.
export function pavedFootprints(scene, rect, pad = 4) {
  const [lo, hi] = PAVED.band, out = [];
  const X0 = rect.x0 - pad, X1 = rect.x1 + pad, Z0 = rect.z0 - pad, Z1 = rect.z1 + pad;
  const push = (ax, az, bx, bz, cx, cz) => {
    if (Math.max(ax, bx, cx) < X0 || Math.min(ax, bx, cx) > X1 || Math.max(az, bz, cz) < Z0 || Math.min(az, bz, cz) > Z1) return;
    out.push(ax, az, bx, bz, cx, cz);
  };
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || open(o)) return;
    const g = o.geometry, pos = g.attributes.position; if (!pos) return;
    if (o.isInstancedMesh) {
      // one machine among many: the box round it, as it stands. Its feet, skids and lower panels all lie inside.
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); m.premultiply(o.matrixWorld);
        box.copy(b).applyMatrix4(m);
        if (box.min.y >= hi || box.max.y <= lo) continue;
        const e = m.elements, upright = Math.abs(e[1]) + Math.abs(e[9]) + Math.abs(e[4]) + Math.abs(e[6]) < 1e-4;
        if (!upright) { push(box.min.x, box.min.z, box.max.x, box.min.z, box.max.x, box.max.z); push(box.min.x, box.min.z, box.max.x, box.max.z, box.min.x, box.max.z); continue; }
        const c = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([x, z]) => { v.set(x, b.min.y, z).applyMatrix4(m); return [v.x, v.z]; });
        push(...c[0], ...c[1], ...c[2]); push(...c[0], ...c[2], ...c[3]);
      }
      return;
    }
    const fast = !pos.isInterleavedBufferAttribute && !pos.normalized && pos.itemSize === 3, a = pos.array;
    const e = o.matrixWorld.elements, index = g.index?.array;
    const plain = e[0] === 1 && e[5] === 1 && e[10] === 1 && e[15] === 1 && !e[1] && !e[2] && !e[4] && !e[6] && !e[8] && !e[9] && !e[12] && !e[13] && !e[14];
    const n = index ? index.length : pos.count, P = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let t = 0; t + 2 < n; t += 3) {
      let below = false, above = false;
      for (let k = 0; k < 3; k++) {
        const i = index ? index[t + k] : t + k, x = fast ? a[i * 3] : pos.getX(i), y = fast ? a[i * 3 + 1] : pos.getY(i), z = fast ? a[i * 3 + 2] : pos.getZ(i);
        const wy = plain ? y : e[1] * x + e[5] * y + e[9] * z + e[13];
        P[k * 3] = plain ? x : e[0] * x + e[4] * y + e[8] * z + e[12]; P[k * 3 + 1] = wy; P[k * 3 + 2] = plain ? z : e[2] * x + e[6] * y + e[10] * z + e[14];
        if (wy < hi) below = true; if (wy > lo) above = true;
      }
      if (below && above) push(P[0], P[2], P[3], P[5], P[6], P[8]);
    }
  });
  return Float32Array.from(out);
}

// distance squared from a point to a segment, in the plan
function seg2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  const ex = px - ax - dx * t, ez = pz - az - dz * t; return ex * ex + ez * ez;
}
// distance from a point to a triangle, in the plan: 0 on or inside it
export function triangleDistance(px, pz, ax, az, bx, bz, cx, cz) {
  const s1 = (bx - ax) * (pz - az) - (bz - az) * (px - ax), s2 = (cx - bx) * (pz - bz) - (cz - bz) * (px - bx), s3 = (ax - cx) * (pz - cz) - (az - cz) * (px - cx);
  if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) { if (s1 || s2 || s3) return 0; }
  return Math.sqrt(Math.min(seg2(px, pz, ax, az, bx, bz), seg2(px, pz, bx, bz, cx, cz), seg2(px, pz, cx, cz, ax, az)));
}

// Which outlines are a thin thing standing alone: a fence post, a lamp pole, a marker. Grass grows round a post, so
// those stay off the map. A thing is thin when all of it fits in a square `PAVED.thin` metres wide and nothing bigger
// touches the texels it stands in or the ones round them. Returns one flag an outline (1: left off).
export function thinOutlines(tris, rect, texel) {
  const nx = Math.ceil((rect.x1 - rect.x0) / texel), nz = Math.ceil((rect.z1 - rect.z0) / texel), ix = 1 / texel, n = tris.length / 6;
  const occ = new Uint8Array(nx * nz), drop = new Uint8Array(n), cellOf = new Int32Array(n).fill(-1), thin = PAVED.thin;
  for (let t = 0; t < n; t++) {
    const o = t * 6, x0 = Math.min(tris[o], tris[o + 2], tris[o + 4]), x1 = Math.max(tris[o], tris[o + 2], tris[o + 4]), z0 = Math.min(tris[o + 1], tris[o + 3], tris[o + 5]), z1 = Math.max(tris[o + 1], tris[o + 3], tris[o + 5]);
    const i0 = Math.max(0, Math.floor((x0 - rect.x0) * ix)), i1 = Math.min(nx - 1, Math.floor((x1 - rect.x0) * ix)), j0 = Math.max(0, Math.floor((z0 - rect.z0) * ix)), j1 = Math.min(nz - 1, Math.floor((z1 - rect.z0) * ix));
    if (i0 > i1 || j0 > j1) continue;
    const small = x1 - x0 <= thin && z1 - z0 <= thin, mark = small ? 1 : 2;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (occ[j * nx + i] < mark) occ[j * nx + i] = mark;
    if (small) cellOf[t] = j0 * nx + i0;
  }
  // groups of texels that touch (corners count), each with the box round its small outlines
  const group = new Int32Array(nx * nz).fill(-1), groups = [];
  for (let k = 0; k < occ.length; k++) {
    if (occ[k] !== 1 || group[k] >= 0) continue;
    const id = groups.length, g = { big: false, cells: 0, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }, stack = [k]; group[k] = id; groups.push(g);
    while (stack.length) {
      const c = stack.pop(), ci = c % nx, cj = (c - ci) / nx; g.cells++;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        const q = j * nx + i;
        if (occ[q] === 2) g.big = true; else if (occ[q] === 1 && group[q] < 0 && g.cells + stack.length < 64) { group[q] = id; stack.push(q); } else if (occ[q] === 1 && group[q] < 0) g.big = true;
      }
    }
  }
  for (let t = 0; t < n; t++) {
    if (cellOf[t] < 0 || group[cellOf[t]] < 0) continue;      // no group: something bigger stands in its texel
    const g = groups[group[cellOf[t]]], o = t * 6;
    g.x0 = Math.min(g.x0, tris[o], tris[o + 2], tris[o + 4]); g.x1 = Math.max(g.x1, tris[o], tris[o + 2], tris[o + 4]);
    g.z0 = Math.min(g.z0, tris[o + 1], tris[o + 3], tris[o + 5]); g.z1 = Math.max(g.z1, tris[o + 1], tris[o + 3], tris[o + 5]);
  }
  for (let t = 0; t < n; t++) if (cellOf[t] >= 0 && group[cellOf[t]] >= 0) { const g = groups[group[cellOf[t]]]; if (!g.big && g.x1 - g.x0 <= thin && g.z1 - g.z0 <= thin) drop[t] = 1; }
  return drop;
}

// The map of `rect` ({x0, z0, x1, z1}, world metres) from outlines (pavedFootprints). `data` one byte a texel:
// distance / reach * 255, rounded down. `thin`: how many outlines were left off as thin things standing alone.
export function pavedField(tris, rect) {
  const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0, texel = Math.sqrt(w * d / PAVED.cells) * 1.0008;
  const nx = Math.ceil(w / texel), nz = Math.ceil(d / texel), reach = PAVED.rings * texel, K = PAVED.rings;
  const f = new Float32Array(nx * nz).fill(reach), ix = 1 / texel, drop = thinOutlines(tris, rect, texel);
  let thin = 0;
  for (let t = 0; t < tris.length; t += 6) {
    if (drop[t / 6]) { thin++; continue; }
    const ax = tris[t], az = tris[t + 1], bx = tris[t + 2], bz = tris[t + 3], cx = tris[t + 4], cz = tris[t + 5];
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
    // texels whose middles lie within `rings` texels of the triangle's box
    const i0 = Math.max(0, Math.ceil((x0 - rect.x0) * ix - 0.5) - K), i1 = Math.min(nx - 1, Math.floor((x1 - rect.x0) * ix - 0.5) + K);
    const j0 = Math.max(0, Math.ceil((z0 - rect.z0) * ix - 0.5) - K), j1 = Math.min(nz - 1, Math.floor((z1 - rect.z0) * ix - 0.5) + K);
    if (i0 > i1 || j0 > j1) continue;
    const small = x1 - x0 <= PAVED.small && z1 - z0 <= PAVED.small;
    for (let j = j0; j <= j1; j++) {
      const pz = rect.z0 + (j + 0.5) * texel, row = j * nx, ez = pz < z0 ? z0 - pz : pz > z1 ? pz - z1 : 0;
      if (ez >= reach) continue;
      for (let i = i0; i <= i1; i++) {
        const k = row + i, have = f[k]; if (have === 0) continue;
        const px = rect.x0 + (i + 0.5) * texel, ex = px < x0 ? x0 - px : px > x1 ? px - x1 : 0, far = Math.sqrt(ex * ex + ez * ez);
        if (far >= have) continue;                         // the box round it is already no nearer than what is known
        const dist = small ? far : triangleDistance(px, pz, ax, az, bx, bz, cx, cz);
        if (dist < have) f[k] = dist;
      }
    }
  }
  const data = new Uint8Array(nx * nz), full = reach * 0.9999;
  for (let i = 0; i < f.length; i++) data[i] = f[i] >= full ? 255 : Math.floor(f[i] / reach * 255);
  return { data, nx, nz, texel, reach, x0: rect.x0, z0: rect.z0, w: nx * texel, d: nz * texel, slack: Math.SQRT1_2 * texel, thin, drop };
}

// The distance the map gives at a point, as the graphics card reads it: between the four texel middles round it,
// held at the map's edge. For the tests, and for anything else that must agree with the blades.
export function pavedDistance(map, x, z) {
  const u = Math.min(map.nx - 1, Math.max(0, (x - map.x0) / map.texel - 0.5)), v = Math.min(map.nz - 1, Math.max(0, (z - map.z0) / map.texel - 0.5));
  const i = Math.min(map.nx - 2, Math.floor(u)), j = Math.min(map.nz - 2, Math.floor(v)), tx = u - i, tz = v - j, at = (a, b) => map.data[Math.max(0, b) * map.nx + Math.max(0, a)];
  return ((at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz) / 255 * map.reach;
}

const texture = (data, nx, nz) => {
  const t = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
  t.name = 'Campus paved map'; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
};
// Until a scene's map is made, and wherever there is no scene to make it from: one texel that says "paved".
let none = null;
export function noPavedMap() {
  return none ||= { data: new Uint8Array(1), nx: 1, nz: 1, texel: 1, reach: 1, x0: 0, z0: 0, w: 1, d: 1, slack: Math.SQRT1_2, texture: texture(new Uint8Array(1), 1, 1) };
}
// The map of a built campus, with its texture.
export function pavedMap(scene, rect) {
  const map = pavedField(pavedFootprints(scene, rect), rect);
  map.texture = texture(map.data, map.nx, map.nz);
  return map;
}
