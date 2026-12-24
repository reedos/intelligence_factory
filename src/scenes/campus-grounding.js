// What makes the campus's things stand on the ground: a soft shade under every standing person, walker, parked car,
// moving car, truck and lamp pole, a soft shade along the foot of every hall, tank, post and piece of yard equipment,
// and for people, poles and vehicles a soft shadow lying away from the key light.
//
// The sun's one shadow map covers the whole compound, so a texel is about 0.38 by 0.26 m and its normal bias is 0.6 m:
// a hall casts a shadow, a person or a 0.24 m pole does not, and nothing has the dark patch where it meets the
// ground. From the air that does not show; at eye level it is why people float. Everything here is painted: one
// unlit mesh of flat pieces that multiply the picture under them, drawn in one call, with no light added.
// A desktop puts them together first (one more call, near the ground only): the pieces are drawn into a small picture
// of their own that keeps the darkest of what lands on each spot, and the ground takes that once. So where two
// shadows cross, or two shades meet, the ground is as dark as the darker one and no darker.
//
//   contact shade   a rounded patch under the body, darkest inside the outline, gone a pace outside it
//   foot            the same along the outline of anything that stands there (campus-footprints.js reads it from the
//                   geometry): darkest against the wall, wider the taller the thing is
//   cast shadow     people, poles, cars and trucks: a strip from the foot, 1.25 times the height long (the sun stands 38.7
//                   degrees up), toward +x and -z. It takes away the sun's share of the ground's light and no more,
//                   worked out from the scene's own lights, so it is as dark and as blue as the halls' real shadows,
//                   and it is masked by the real shadow map, so it fades out where a hall's shadow already lies.
//
// The pieces lie on whatever is under them. Once the scene is whole, the flat low surfaces in it are read once (the
// terrain, the meadow at 0.08 m, paving at 0.27, kerbs at 0.30, yards at 0.19 and 0.4, pads). A standing person's or
// a pole's shadow is cut along the edges of every surface it crosses and each part is laid on its own surface, so it
// steps up a kerb and across a road exactly where they are, at whatever angle it meets them. What moves is followed
// every frame from the movers' own instance matrices.
// The people (and, nearer, the vehicles) stop casting into the sun's shadow map while the camera is near enough for
// their painted shadows to show: the map's two or three texels of a person showed as a faint dithered block beside the painted figure. From
// farther off (the opening view) they cast into it as they always have.
// Phones get the contact shade under people, cars and poles alone: their build has no sun shadows for a painted one to agree with.
// The grass blades near a low camera (campus-ground.js) are solid and stand in front of the ground the pieces are
// painted on, so the pieces stop at them: a blade inside a shadow stayed as bright as open grass, brighter still in a
// lamp's pool, and hid the shadow. The blades mark their pixels in the stencil, and the same pieces are drawn once more
// over those pixels alone, where a piece lies behind the blade, so a blade takes the shade of the ground seen past it.
// A piece in front of a blade (its foot, below the height the pieces lie at) is the first drawing's: never both.
import { THREE, Builder } from '../kit.js';
import { parkedCarBuild } from './campus-detail.js';
import { TIERS } from '../app/render-quality.js';
import { standingParts, footOutline, upright } from './campus-footprints.js';

export const GROUNDING = {
  lift: 0.015,              // above the surface, m: with the polygon offset, clear of z-fighting and unseen at eye level
  climb: 0.5,               // a shadow steps up onto a surface this far above its caster's foot, m; higher hides it
  fade: [400, 700],         // all there within 400 m of the camera, gone by 700 m: the opening view is 790 m from the nearest
  contactLeft: [0.04, 0.09, 0.17],  // what is left of the light under a body: sky before lamp and sun. An even grey turned pavers in a lamp's pool orange
  // contact shade: [how far inside the outline it reaches full strength, how far outside it ends, corner radius, strength]
  person: { half: [0.16, 0.2], inner: 0.16, outer: 0.26, peak: 0.62 },
  pole: { inner: 0.05, outer: 0.5, peak: 0.42 },
  car: { inset: [0.15, 0.1], inner: 0.5, outer: 0.5, corner: 0.45, peak: 0.78 },
  truck: { inset: [0.2, 0.1], inner: 0.6, outer: 0.55, corner: 0.5, peak: 0.62 },
  // cast shadows: the blur at the foot and what it gains per meter along the ground, m
  personShadow: { blur: [0.035, 0.04], peak: 1 },
  poleShadow: { blur: [0.05, 0.022], peak: 0.9, head: 0.45 },
  // body: how high the wide part of a car is and how long its cabin is, as shares of the whole
  carShadow: { peak: 0.95, body: 0.62, cabin: 0.5 },
  truckShadow: { peak: 0.95, body: 1, cabin: 1 },
  // the shade along a foot. A thing `h` tall (at most `slim` times its own width) shades the ground for
  // width[0] + width[1] * h ^ width[2] meters, as dark at the wall as peak[0] for a kerb and peak[1] from 3 m up.
  // `box`: a plain box no longer than this is one piece, m.
  // `tucked`: the shade goes on this far under the thing, for the grass in front of its foot alone (see footRun).
  // It is all there within half the reach of the rest and gone at `far` of it, well inside the opening view's distance.
  foot: { far: 0.64, width: [0.18, 0.72, 0.62], widest: 4, slim: 3, peak: [0.5, 0.8], tall: 0.12, step: 0.35, tucked: 0.7, box: 9 },
  trunk: { radius: 0.17, outer: 0.75, peak: 0.5 },     // a tree's, at scale 1
  mask: 0.5,                // the pieces' own picture, as a share of the frame's width and height: everything in it is soft
  slice: 3,                 // ms of a frame the feet may take while they are worked out, after the first frame
};
const KIND = { contact: 0, person: 1, pole: 2, vehicle: 3, foot: 4 };

// ---------- the ground as built ----------
// Every flat, up-facing triangle of a lit, placed-once mesh whose top is within `top` of the ground, in a grid for
// point queries. at(x, z, max) is the highest such surface at that point at or below `max`, or null; grass(x, z, max) says
// whether that is ground that grows.
// over(x0, z0, x1, z1) lists the triangles that may reach into that box, each as { t, h, open, xz: [ax, az, bx, bz,
// cx, cz], pale }; `open` marks a surface that writes no depth (the feathered meadow), which hides nothing drawn under
// it; `pale` is how light its paint is, 0 to 1 (white road paint 0.67, a kerb 0.26, asphalt 0.02), and 0 where a
// picture colours it; `green` marks ground that grows.
export function groundSurfaces(scene, { top = 1.2, minArea = 0.01, cell = 8 } = {}) {
  const tris = [], cells = new Map(), wide = [], see = [], paint = [], soil = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.geometry?.isInstancedBufferGeometry || o.userData.printed || !o.geometry?.attributes?.position) return;
    for (let q = o; q; q = q.parent) if (!q.visible) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some(m => m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial))) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    if (!g.boundingBox) g.computeBoundingBox();
    if (box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).min.y > top) return;
    const n = idx ? idx.count : pos.count, M = o.matrixWorld, open = mats.some(m => m && m.depthWrite === false) ? 1 : 0, own = mats[0], green = own?.userData?.campusGround ? 1 : 0;
    const vc = own?.vertexColors ? g.attributes.color : null, light = i => { const c = own?.color; if (!c || own.map) return 0; const k = (n, j) => vc ? vc.getComponent(i, j) * n : n; return k(c.r, 0) * .2126 + k(c.g, 1) * .7152 + k(c.b, 2) * .0722; };
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(M);
      if (a.y > top) continue;
      b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(M);
      c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(M);
      if (Math.abs(a.y - b.y) > 2e-3 || Math.abs(a.y - c.y) > 2e-3) continue;
      // twice the area, signed: positive when the face looks up
      const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      if (up < 2 * minArea) continue;
      const t = tris.length; tris.push(a.x, a.z, b.x, b.z, c.x, c.z, (a.y + b.y + c.y) / 3); see.push(open); paint.push(light(idx ? idx.getX(i) : i)); soil.push(green);
      const i0 = Math.floor(Math.min(a.x, b.x, c.x) / cell), i1 = Math.floor(Math.max(a.x, b.x, c.x) / cell);
      const j0 = Math.floor(Math.min(a.z, b.z, c.z) / cell), j1 = Math.floor(Math.max(a.z, b.z, c.z) / cell);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4096) { wide.push(t); continue; }   // the terrain and the meadow: asked every time
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 65536 + j; let list = cells.get(k); if (!list) cells.set(k, list = []); list.push(t); }
    }
  });
  const T = Float32Array.from(tris);
  const inside = (t, x, z) => {
    const ax = T[t], az = T[t + 1], bx = T[t + 2], bz = T[t + 3], cx = T[t + 4], cz = T[t + 5];
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  const highest = (x, z, max) => {
    let y = null, found = -1;
    const look = t => { const h = T[t + 6]; if (h <= max && (y === null || h > y) && inside(t, x, z)) { y = h; found = t; } };
    for (const t of wide) look(t);
    const list = cells.get(Math.floor(x / cell) * 65536 + Math.floor(z / cell));
    if (list) for (const t of list) look(t);
    return found;
  };
  const at = (x, z, max = Infinity) => { const t = highest(x, z, max); return t < 0 ? null : T[t + 6]; };
  const grass = (x, z, max = Infinity) => { const t = highest(x, z, max); return t < 0 || !!soil[t / 7]; };   // where blades grow: meadow, lawn, bare terrain
  const over = (x0, z0, x1, z1) => {
    const found = new Set(wide);
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const list = cells.get(i * 65536 + j); if (list) for (const t of list) found.add(t); }
    return [...found].sort((p, q) => p - q).map(t => ({ t, h: T[t + 6], open: !!see[t / 7], green: !!soil[t / 7], pale: paint[t / 7], xz: [T[t], T[t + 1], T[t + 2], T[t + 3], T[t + 4], T[t + 5]] }));
  };
  return { at, over, grass, count: T.length / 7 };
}

// ---------- flat polygons ----------
// A polygon is a flat list of points [u0, v0, u1, v1, ...], counterclockwise, convex.
const polyArea = p => { let s = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } return s / 2; };
// the part of `p` where a*u + b*v + c >= 0. Where an edge crosses the line the point is worked out from the edge's
// two ends in a fixed order, so two neighbors cut by the same line get the same point to the last bit (no crack).
function clipHalf(p, a, b, c) {
  const out = [], n = p.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, pu = p[i], pv = p[i + 1], qu = p[j], qv = p[j + 1], fp = a * pu + b * pv + c, fq = a * qu + b * qv + c;
    if (fp >= 0) out.push(pu, pv);
    if ((fp >= 0) !== (fq >= 0)) {
      const first = pu < qu || (pu === qu && pv < qv), [su, sv, fs, eu, ev, fe] = first ? [pu, pv, fp, qu, qv, fq] : [qu, qv, fq, pu, pv, fp], k = fs / (fs - fe);
      out.push(su + (eu - su) * k, sv + (ev - sv) * k);
    }
  }
  return out;
}
// the half-plane to the left of the edge from (pu, pv) to (qu, qv): inside, for a counterclockwise polygon
const leftOf = (pu, pv, qu, qv) => [pv - qv, qu - pu, (qv - pv) * pu - (qu - pu) * pv];
function clipConvex(p, convex) {
  for (let i = 0, n = convex.length; i < n && p.length; i += 2) { const j = (i + 2) % n; p = clipHalf(p, ...leftOf(convex[i], convex[i + 1], convex[j], convex[j + 1])); }
  return p;
}
// `p` without the part of it inside `convex`: convex pieces, or `p` itself when the two do not overlap
const SLIVER = 1e-6;   // m2
export function polygonWithout(p, convex) {
  if (polyArea(clipConvex(p, convex)) <= SLIVER) return [p];
  const pieces = [];
  for (let i = 0, n = convex.length; i < n && p.length; i += 2) {
    const j = (i + 2) % n, [a, b, c] = leftOf(convex[i], convex[i + 1], convex[j], convex[j + 1]);
    const outside = clipHalf(p, -a, -b, -c);
    if (polyArea(outside) > SLIVER) pieces.push(outside);
    p = clipHalf(p, a, b, c);
  }
  return pieces;
}

// Convex pieces that share a whole edge and make one convex piece between them, put together: a slab is two triangles, and
// a shade across it need not be. Points left in the middle of a straight side go. `parts` counterclockwise.
/** @param {number[][]} parts @returns {number[][]} */
export function joinPolygons(parts, eps = 1e-4) {
  const same = (p, i, q, j) => Math.abs(p[i] - q[j]) < eps && Math.abs(p[i + 1] - q[j + 1]) < eps;
  const joined = (p, q) => {
    for (let i = 0, n = p.length; i < n; i += 2) for (let j = 0, m = q.length; j < m; j += 2) {
      if (!same(p, i, q, (j + 2) % m) || !same(p, (i + 2) % n, q, j)) continue;
      const all = []; for (let k = 2; k <= n; k += 2) all.push(p[(i + k) % n], p[(i + k + 1) % n]);   // p from the edge's far end round to its near one
      for (let k = 4; k < m; k += 2) all.push(q[(j + k) % m], q[(j + k + 1) % m]);                     // then q's other corners
      const out = [];
      for (let k = 0, c = all.length; k < c; k += 2) {
        const a = (k + c - 2) % c, b = (k + 2) % c, ux = all[k] - all[a], uv = all[k + 1] - all[a + 1], wx = all[b] - all[k], wv = all[b + 1] - all[k + 1], turn = ux * wv - uv * wx, size = Math.hypot(ux, uv) * Math.hypot(wx, wv);
        if (turn < -1e-6 * size - 1e-9) return null;                                                   // a corner that turns in: not convex
        if (turn > 1e-6 * size + 1e-9) out.push(all[k], all[k + 1]);
      }
      return out.length >= 6 ? out : null;
    }
    return null;
  };
  // a cut can leave the same point twice: once is enough, and a side of no length is no side to join along
  const once = p => { const o = []; for (let i = 0, n = p.length; i < n; i += 2) if (!same(p, i, p, (i + 2) % n)) o.push(p[i], p[i + 1]); return o; };
  const list = parts.map(once).filter(p => p.length >= 6);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const one = joined(list[i], list[j]); if (one) { list[i] = one; list.splice(j, 1); j = i; } }
  return list;
}

// ---------- the light ----------
// Which way a shadow falls on the ground and how long it is for each meter of height.
export function shadowReach(sun) {
  const d = sun.target.position.clone().sub(sun.position), flat = Math.hypot(d.x, d.z);
  return { dir: [d.x / flat, d.z / flat], perMeter: flat / -d.y };
}
// What is left of the ground's light where the sun is blocked, per channel: (sky + fills) / (sky + fills + sun) on a
// surface facing up, from the scene's own lights. On the meadow the live page measures 0.31, 0.47, 0.64 against this
// rule's 0.33, 0.49, 0.67 (12/22/2026): the difference is the sun's sheen, which a shadow also takes.
export function sunShare(scene, sun) {
  const rest = new THREE.Color(0, 0, 0), key = new THREE.Color(0, 0, 0), d = new THREE.Vector3();
  const add = (to, color, k) => { to.r += color.r * k; to.g += color.g * k; to.b += color.b * k; };
  scene.traverse(o => {
    if (!o.isLight || !o.visible) return;
    if (o.isHemisphereLight || o.isAmbientLight) add(rest, o.color, o.intensity);
    else if (o.isDirectionalLight) add(o === sun ? key : rest, o.color, o.intensity * Math.max(0, d.copy(o.position).sub(o.target.position).normalize().y));
  });
  return ['r', 'g', 'b'].map(k => rest[k] + key[k] > 0 ? rest[k] / (rest[k] + key[k]) : 1);
}

// ---------- the material ----------
// three's shadow-only material, turned from "dark where the shadow map is dark" into "my own soft shapes, times the
// shadow map's lit share": it brings the light and shadow uniforms of whatever three.js this is with it.
const VERTEX_PARS = /* glsl */`
attribute vec2 aAt; attribute vec4 aShape; attribute vec4 aDims;
varying vec2 vAt; varying vec4 vShape; varying vec4 vDims; varying float vNear;
uniform vec2 uFade;`;
const VERTEX_MAIN = /* glsl */`
  vAt = aAt; vShape = aShape; vDims = aDims;
  vNear = 1.0 - smoothstep(uFade.x, uFade.y, distance(cameraPosition, (modelMatrix * vec4(transformed, 1.0)).xyz) / (aShape.x > 3.5 ? ${GROUNDING.foot.far.toFixed(2)} : 1.0));`;
const SHAPES = /* glsl */`
varying vec2 vAt; varying vec4 vShape; varying vec4 vDims; varying float vNear;
float gSoft(float t) { return smoothstep(-1.0, 1.0, t); }
// a bar of half-width h blurred by b: its middle thins out by itself once the blur is wider than the bar
float gBar(float x, float h, float b) { return gSoft((x + h) / b) - gSoft((x - h) / b); }
// under a body. vAt: meters from its middle; vShape: -, strength, reach inside, reach outside; vDims: half size, corner
float gContact() {
  vec2 q = abs(vAt) - (vDims.xy - vDims.z);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vDims.z;
  return 1.0 - smoothstep(-vShape.z, vShape.w, d);
}
// a standing figure laid along the ground. vAt: meters across, meters from the foot; vShape: -, strength, length, width
float gPerson() {
  float u = vAt.y / vShape.z, b = vDims.x + vDims.y * max(vAt.y, 0.0);
  float hw = mix(0.13, 0.17, smoothstep(0.0, 0.45, u));              // legs
  hw = mix(hw, 0.24, smoothstep(0.42, 0.62, u));                      // hips to chest, arms at the sides
  hw = mix(hw, 0.26, smoothstep(0.62, 0.78, u));                      // shoulders
  hw = mix(hw, 0.07, smoothstep(0.80, 0.85, u));                      // neck
  float hq = (u - 0.925) / 0.075, head = 0.15 * sqrt(max(0.0, 1.0 - hq * hq));   // a head under a hard hat
  hw = u > 0.86 ? head : max(hw, head);
  return gBar(vAt.x, hw * vShape.w, b) * gSoft(vAt.y / b) * step(u, 1.0);
}
// a pole and the fitting on top of it. vShape: -, strength, length, the fitting's half size; vDims: blur, blur, radius, the fitting's strength
float gPole() {
  float b = vDims.x + vDims.y * max(vAt.y, 0.0), L = vShape.z;
  float shaft = gBar(vAt.x, vDims.z, b) * (gSoft(vAt.y / b) - gSoft((vAt.y - L) / b));
  float fitting = gBar(vAt.x, vShape.w, b) * gBar(vAt.y - L, vShape.w, b) * vDims.w;
  return max(shaft, fitting);
}
// how far p is outside a box of half size h swept from its place to s
float gRound(float a, float b) { float k = max(0.45 - abs(a - b), 0.0); return max(a, b) + k * k / 1.8; }   // the larger, its corner rounded
float gSwept(vec2 p, vec2 h, vec2 s) {
  vec2 a = max(min(s, 0.0) - h - p, p - max(s, 0.0) - h), n = vec2(-s.y, s.x) / max(length(s), 1e-4);
  return gRound(gRound(a.x, a.y), abs(dot(p, n)) - dot(abs(n), h));
}
// a car or a truck. vAt: meters from its middle; vShape: -, strength, where the shadow of its top falls;
// vDims: half size, half the cabin's length, the wide part's height as a share
float gVehicle() {
  vec2 h = vDims.xy, s = vShape.zw, out2 = max(abs(vAt) - h, 0.0);
  float b = 0.09 + 0.055 * length(out2);
  float body = 1.0 - gSoft(gSwept(vAt, h, s * vDims.w) / b);
  float cabin = 1.0 - gSoft(gSwept(vAt - vec2((vShape.x - 3.0) * 4.0 * h.x, 0.0), vec2(vDims.z, h.y * 0.92), s) / b);   // the cabin's middle rides in the kind's fraction
  return max(body, cabin);
}
// along a foot. vAt: meters along the wall from its middle, meters out from it; vDims: half the wall's length, how far
// the shade reaches, a round foot's radius, half the depth of a box taken whole
float gFoot() {
  float d = length(vec2(max(abs(vAt.x) - vDims.x, 0.0), vDims.z > 0.0 ? vAt.y : max(vDims.w > 0.0 ? abs(vAt.y) - vDims.w : vAt.y, 0.0))) - vDims.z;
  float t = clamp(1.0 - max(d, 0.0) / vDims.y, 0.0, 1.0);
  return 0.66 * t * sqrt(t) + 0.34 * (1.0 - smoothstep(0.0, 0.1 + 0.14 * vDims.y, d));
}
// x: what a cast shadow takes here, y: what the shade under or beside a body takes, z: the shade that goes on under a
// thing's foot, for the grass blades in front of it alone. It is kept apart: seen through the thing, it laid a hard-edged
// dark patch wherever another piece's shade stood in front of it.
vec3 gShade() {
  float k = vShape.x, a = (k < 0.5 ? gContact() : k < 1.5 ? gPerson() : k < 2.5 ? gPole() : k < 3.5 ? gVehicle() : gFoot()) * vShape.y * vNear;
  return k < 0.5 ? vec3(0.0, a, 0.0) : k > 3.5 ? (vShape.z > 0.5 ? vec3(0.0, 0.0, a) : vec3(0.0, a, 0.0)) : vec3(a, 0.0, 0.0);
}`;
const FRAGMENT_PARS = /* glsl */`${SHAPES}
uniform vec3 uSunShare; uniform vec3 uContact; uniform sampler2D uMask; uniform vec3 uMaskPx; uniform float uOver;`;
const FRAGMENT_MAIN = /* glsl */`
  if (vShape.x > 3.5 && vShape.z > 0.5 && uOver < 0.5) discard;   // the part under a thing's foot: for the blades in front of it
  // from the pieces' own picture where there is one (uMaskPx.z), else this piece alone
  vec3 gB = (uMaskPx.z > 0.5 ? texture2D(uMask, gl_FragCoord.xy * uMaskPx.xy).rgb : gShade()) * opacity;
  vec2 gA = vec2(gB.x, uOver > 0.5 ? max(gB.y, gB.z) : gB.y);
  // a cast shadow takes the sun's share, and only where the sun still reaches; the shade under a body takes the sky's too
  gl_FragColor = vec4((1.0 - gA.x * getShadowMask() * (1.0 - uSunShare)) * (1.0 - gA.y * (1.0 - uContact)), 1.0);`;
const SHADOW_LINE = 'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );';
// the shadow material's own shaders, with the shapes put in; null if this three.js no longer has the line they replace
export function groundingShaders(vertexShader, fragmentShader) {
  if (!fragmentShader.includes(SHADOW_LINE) || !vertexShader.includes('#include <common>') || !vertexShader.includes('#include <fog_vertex>')) return null;
  return {
    vertexShader: vertexShader.replace('#include <common>', `#include <common>${VERTEX_PARS}`).replace('#include <fog_vertex>', `#include <fog_vertex>${VERTEX_MAIN}`),
    fragmentShader: fragmentShader.replace('#include <common>', `#include <common>${FRAGMENT_PARS}`).replace(SHADOW_LINE, FRAGMENT_MAIN),
  };
}
// `uniforms`: another grounding material's, to draw the same shade with (the pass over the grass blades)
function groundingMaterial(uniforms = { uFade: { value: new THREE.Vector2(...GROUNDING.fade) }, uSunShare: { value: new THREE.Vector3(.33, .49, .67) }, uContact: { value: new THREE.Vector3(...GROUNDING.contactLeft) }, uMask: { value: null }, uMaskPx: { value: new THREE.Vector3() } }) {
  const mat = new THREE.ShadowMaterial({ depthWrite: false, fog: false, toneMapped: false });
  // multiply: the frame keeps (1 - shade) of what is already there, channel by channel
  Object.assign(mat, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const own = { uOver: { value: 0 } };              // 1 in the pass over the blades
  mat.userData.grounding = uniforms; mat.userData.own = own; mat.userData.patched = true;
  mat.onBeforeCompile = shader => {
    const patched = groundingShaders(shader.vertexShader, shader.fragmentShader);
    mat.userData.patched = !!patched;
    if (!patched) return;
    Object.assign(shader.uniforms, uniforms, own); shader.vertexShader = patched.vertexShader; shader.fragmentShader = patched.fragmentShader;
  };
  mat.customProgramCacheKey = () => 'campus-grounding-v3';
  return mat;
}

// The pieces' own picture: red is the cast shadows, green the shade, blue the shade under a foot, each the darkest of what lies on that spot.
function shadeMaskMaterial(uniforms) {
  const mat = new THREE.ShaderMaterial({ uniforms: { uFade: uniforms.uFade }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `${VERTEX_PARS}\nvoid main() {\n  vec3 transformed = position;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);${VERTEX_MAIN}\n}`,
    fragmentShader: `${SHAPES}\nvoid main() { gl_FragColor = vec4(gShade(), 1.0); }` });
  mat.name = 'Ground shade, put together';
  return mat;
}

// ---------- the pieces ----------
const sizeOf = geometries => {
  const box = new THREE.Box3();
  for (const g of geometries) { if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox); }
  return box;
};
let parkedBox;
const parkedCar = () => { if (!parkedBox) { const B = new Builder(); parkedCarBuild(B); parkedBox = sizeOf(B.geometries().values()); } return parkedBox; };
// a lamp pole's radius by its height, as campus.js stands them (14 m yard masts 0.18, 12 m floodlights 0.16, 8 and
// 10 m street poles 0.12, 5 m car park poles 0.09)
const poleRadius = h => h > 13 ? .18 : h > 11 ? .16 : h > 6 ? .12 : .09;

// Writes quads and strips into one geometry's arrays. A vertex: position, where it is in its shape (meters), and the
// shape's numbers (aShape, aDims: see the shader).
class Pieces {
  constructor() { this.position = []; this.at = []; this.shape = []; this.dims = []; this.index = []; }
  get count() { return this.position.length / 3; }
  append(P) {
    const n = this.count;
    for (const k of ['position', 'at', 'shape', 'dims']) { const to = this[k], from = P[k]; for (let i = 0; i < from.length; i++) to.push(from[i]); }
    for (let i = 0; i < P.index.length; i++) this.index.push(P.index[i] + n);
  }
  vertex(x, y, z, u, v, shape, dims) { this.position.push(x, y, z); this.at.push(u, v); this.shape.push(...shape); this.dims.push(...dims); return this.count - 1; }
  // a flat patch about (x, z): `along` its unit heading, hx by hz its half size along and across that heading
  quad(x, y, z, along, hx, hz, shape, dims) {
    const n = this.count;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.vertex(x + along[0] * u * hx - along[1] * v * hz, y, z + along[1] * u * hx + along[0] * v * hz, u * hx, v * hz, shape, dims);
    this.index.push(n, n + 2, n + 1, n, n + 3, n + 2);
    return n;
  }
  // a strip from (x, z) along `dir`: one pair of vertices per row of `rows` (meters from the foot), `half` wide each
  // side, each vertex on the ground under it
  strip(x, z, dir, rows, half, ground, shape, dims) {
    const n = this.count;
    rows.forEach((s, k) => {
      for (const side of [-1, 1]) {
        const px = x + dir[0] * s - dir[1] * side * half, pz = z + dir[1] * s + dir[0] * side * half;
        this.vertex(px, ground(px, pz), pz, side * half, s, shape, dims);
      }
      if (k) { const q = n + k * 2; this.index.push(q - 2, q - 1, q, q, q - 1, q + 1); }
    });
    return n;
  }
  // The same strip for what stands still, laid exactly on the ground as built: the strip's rectangle is cut along the
  // edges of every flat surface under it, and each part lies on its own surface. Where two surfaces lie over one
  // another the lower part is cut away, so no ground is shaded twice. (Under a solid surface depth would hide it, but
  // not in the pieces' own picture, which has no depth: it would show through beside the road as a ghost.) `max` is
  // the highest surface the shadow climbs onto.
  drape(x, z, dir, s0, s1, half, surfaces, max, lift, shape, dims) {
    return this.lay(x, z, dir, [-half, s0, half, s0, half, s1, -half, s1], surfaces, max, lift, shape, dims);
  }
  // Any flat convex shape, the same way. `shapeAt`: its corners (u, v), counterclockwise, u across `dir` and v along it.
  // `turned`: the piece's own axes are v and u (a vehicle's: along it first). `dims` may be a function of the surface.
  // What lies under a surface higher than `max` is cut away too, unless `under`: the shade goes on beneath a thing's foot.
  lay(x, z, dir, shapeAt, surfaces, max, lift, shape, dims, turned = false, under = false) {
    const xs = [], zs = [];
    for (let i = 0; i < shapeAt.length; i += 2) { const u = shapeAt[i], v = shapeAt[i + 1]; xs.push(x + dir[0] * v - dir[1] * u); zs.push(z + dir[1] * v + dir[0] * u); }
    const all = surfaces.over(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)).filter(s => s.h <= max || !under).map(s => {
      // into the shape's own frame: u across, v along. A face that looks up comes out counterclockwise there.
      const p = []; for (let i = 0; i < 6; i += 2) { const dx = s.xz[i] - x, dz = s.xz[i + 1] - z; p.push(dz * dir[0] - dx * dir[1], dx * dir[0] + dz * dir[1]); }
      const q = s.xz; return { ...s, x0: Math.min(q[0], q[2], q[4]), x1: Math.max(q[0], q[2], q[4]), z0: Math.min(q[1], q[3], q[5]), z1: Math.max(q[1], q[3], q[5]), poly: polyArea(p) < 0 ? [p[4], p[5], p[2], p[3], p[0], p[1]] : p };
    });
    // A painted line lies 3 cm over its asphalt and hides nothing of it from standing height: what is laid on the asphalt goes
    // on under it. Cut out there, a lamp's light left a dark strip along every stall line and the paint read as a thin board.
    const painted = (o, s) => o.pale > .5 && o.h > s.h && o.h < s.h + .05;
    const first = this.count, level = new Map();      // the pieces, by the surface they lie on: its height and its paint
    for (const s of all) {
      if (s.h > max) continue;
      let parts = [clipConvex(s.poly, shapeAt)];
      if (polyArea(parts[0]) <= SLIVER) continue;
      for (const o of all) {
        if (o.x1 <= s.x0 || o.x0 >= s.x1 || o.z1 <= s.z0 || o.z0 >= s.z1) continue;
        if (o === s || painted(o, s) || !(o.h > s.h + 1e-3 || (Math.abs(o.h - s.h) <= 1e-3 && o.t < s.t))) continue;
        parts = parts.flatMap(p => polygonWithout(p, o.poly));
        if (!parts.length) break;
      }
      const k = `${Math.round(s.h * 2000)},${s.pale}`; if (parts.length) { if (!level.has(k)) level.set(k, { s, parts: [] }); level.get(k).parts.push(...parts); }
    }
    for (const { s, parts } of level.values()) {
      for (const p of joinPolygons(parts)) {
        const n = this.count, own = typeof dims === 'function' ? dims(s) : dims;
        for (let i = 0; i < p.length; i += 2) this.vertex(x + dir[0] * p[i + 1] - dir[1] * p[i], s.h + lift, z + dir[1] * p[i + 1] + dir[0] * p[i], turned ? p[i + 1] : p[i], turned ? p[i] : p[i + 1], shape, own);
        for (let k = 1; k + 1 < p.length / 2; k++) this.index.push(n, n + k, n + k + 1);   // counterclockwise in (u, v) is face up in the world
      }
    }
    return first;
  }
  // The same on faces that are not level (the lawns' edges and mounds): `faces` as [ax, ay, az, bx, by, bz, cx, cy, cz]
  // each, all of them looking up. They cover one another nowhere, so nothing is cut away.
  laySlopes(x, z, dir, shapeAt, faces, lift, shape, dims) {
    let far = 0; for (let i = 0; i < shapeAt.length; i += 2) far = Math.max(far, Math.hypot(shapeAt[i], shapeAt[i + 1]));
    for (const f of faces) {
      if (Math.min(f[0], f[3], f[6]) > x + far || Math.max(f[0], f[3], f[6]) < x - far || Math.min(f[2], f[5], f[8]) > z + far || Math.max(f[2], f[5], f[8]) < z - far) continue;
      const p = []; for (let i = 0; i < 9; i += 3) { const dx = f[i] - x, dz = f[i + 2] - z; p.push(dz * dir[0] - dx * dir[1], dx * dir[0] + dz * dir[1]); }
      const turned = polyArea(p) < 0, cut = clipConvex(turned ? [p[4], p[5], p[2], p[3], p[0], p[1]] : p, shapeAt); if (polyArea(cut) <= SLIVER) continue;
      // the face's own plane, over (u, v)
      const det = (p[2] - p[0]) * (p[5] - p[1]) - (p[4] - p[0]) * (p[3] - p[1]), h1 = f[4] - f[1], h2 = f[7] - f[1], n = this.count;
      const du = (h1 * (p[5] - p[1]) - h2 * (p[3] - p[1])) / det, dv = (h2 * (p[2] - p[0]) - h1 * (p[4] - p[0])) / det;
      for (let i = 0; i < cut.length; i += 2) this.vertex(x + dir[0] * cut[i + 1] - dir[1] * cut[i], f[1] + du * (cut[i] - p[0]) + dv * (cut[i + 1] - p[1]) + lift, z + dir[1] * cut[i + 1] + dir[0] * cut[i], cut[i], cut[i + 1], shape, dims);
      for (let k = 1; k + 1 < cut.length / 2; k++) this.index.push(n, n + k, n + k + 1);
    }
  }
}

// The one call campus.js makes, once its people, cars and poles are placed and its movers are in the scene.
//   sun          the key light (a DirectionalLight with its target)
//   moverGroups  fx.movers() results; the shade joins the list, so the campus's update moves it after them
//   parked       Matrix4[] of the parked cars (campus-detail.js parkedCarBuild)
//   crew         [who, x, z, ry, y] of the standing people, as campus.js places them
//   poles        the lamps that stand on a pole: { p: [x, y of the lamp, z], w: the fitting's width }
//   blades       the grass blades' mesh (campus-ground.js), if this build grows them: it marks its pixels in the stencil
//   shapes       (kind, index) => { size, mid, cabin: [middle, half length], body } of one parked car, moving car or truck as it
//                is drawn (campus-vehicles.js), or null for the catalog's; `shapes.version` changes when the answers do
//   pools        campusLightPools' result (campus-atmosphere.js): it lays its pools on the same ground, once that is read
/** @param {THREE.Scene} scene @param {{ quality?: any, sun?: any, moverGroups?: any[], parked?: any[], crew?: any[], poles?: any[], blades?: any, shapes?: any, pools?: any }} [options] */
export function campusGrounding(scene, { quality = {}, sun, moverGroups = [], parked = [], crew = [], poles = [], blades = null, shapes = null, pools = null } = {}) {
  const G = GROUNDING, mobile = !!quality.mobile;
  const reach = sun?.isDirectionalLight ? shadowReach(sun) : null, cast = !!reach && !mobile && sun.castShadow;
  const material = groundingMaterial();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = 'Ground contact shade and soft shadows';
  mesh.renderOrder = 0.5;                       // over the meadow and the lamps' pools, under the flows
  mesh.frustumCulled = false;                   // one mesh spread over the whole compound
  mesh.receiveShadow = cast;                    // the real shadow map masks the painted shadows
  mesh.userData.printed = true;                 // a decal flush on surfaces that already count (stage.js clearance, site geometry)
  mesh.userData.flowAuditIgnore = 'ground shade';
  // If this three.js no longer has the line the shade's shader replaces, the material would stay three's plain shadow
  // material with the multiply blend still on: a black rectangle under every car, person and pole. Then nothing is
  // drawn at all, here or over the blades.
  const fits = !!groundingShaders(THREE.ShaderLib.shadow.vertexShader, THREE.ShaderLib.shadow.fragmentShader);
  mesh.visible = fits; mesh.userData.groundingFits = fits;
  // in a holder, so the stage's depth passes (which hide and show the meshes themselves) never undo the choice below
  const holder = new THREE.Group(); holder.name = 'Ground shade near the camera'; holder.add(mesh);
  const shared = material.userData.grounding;
  // Where the picture keeps a stencil (a desktop's), the ground takes the pieces put together, once per pixel: the first
  // piece to reach a pixel lays the lot and turns a stencil bit, the rest find it turned. The other bit is the blades'.
  const ONCE = 2, once = m => Object.assign(m, { stencilWrite: true, stencilZPass: THREE.InvertStencilOp, stencilWriteMask: ONCE });
  if (!mobile) Object.assign(once(material), { stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilFuncMask: ONCE });
  // The same pieces once more, on the grass blades' pixels. It is drawn only while the blades are, and only into a
  // picture that keeps a stencil: without one the test would pass everywhere and the ground would be shaded twice.
  let over = null;
  if (blades?.isMesh && blades.material?.stencilWrite) {
    const again = groundingMaterial(shared);
    // The depth test is the first drawing's turned round, with the same offset: a piece on a blade's pixel is drawn by
    // one of the two and never by both. (Drawn by both, the feet of the blades in a shadow showed as dark specks.)
    const mark = blades.material.stencilRef; again.userData.own.uOver.value = 1;
    Object.assign(once(again), { depthFunc: THREE.GreaterDepth, stencilFunc: THREE.EqualStencilFunc, stencilRef: mark, stencilFuncMask: mark | ONCE });
    over = new THREE.Mesh(mesh.geometry, again);
    over.name = 'Ground shade over the grass blades';
    over.renderOrder = mesh.renderOrder + 0.01; over.frustumCulled = false; over.receiveShadow = cast; over.visible = false;
    over.userData.printed = true; over.userData.flowAuditIgnore = 'ground shade';
  }
  // people's heights, from the figures placed (people.js names them by asset); 1.8 m for the kit's stand-in
  const figures = new Map(), standing = new Set(crew.map(c => c[0])), people = [], vehicles = [];   // the meshes of everyone, and of everything on wheels, with a painted shadow
  scene.traverse(o => {
    if (o.isInstancedMesh && o.parent?.name === 'Parked cars' && parked.length) vehicles.push(o);
    if (!o.isInstancedMesh || !o.userData.blenderAsset) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    figures.set(o.userData.blenderAsset, o.geometry.boundingBox.max.y);
    if (standing.has(o.userData.blenderAsset)) people.push(o);
  });
  // what moves: each group's first instanced mesh carries the matrices; its geometry says what it is
  const movers = moverGroups.map(m => {
    const meshes = m.group.children.filter(o => o.isInstancedMesh);
    if (!meshes.length) return null;
    const box = sizeOf(meshes.map(o => o.geometry)), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const kind = size.y < 2.3 && size.x < 2 ? 'person' : size.x > 8 ? 'truck' : 'car';
    (kind === 'person' ? people : vehicles).push(...meshes);
    return { source: meshes[0], kind, size, mid, height: box.max.y, slots: [] };
  }).filter(Boolean);
  // Before each picture of the campus. Three things hang on where the camera is:
  //   the pieces are drawn at all only while one of them is near enough to show, so the opening view draws none;
  //   they are put together in their own picture first, if this picture keeps a stencil to lay them down once with;
  //   and the people and vehicles stop casting into the sun's map while their painted shadows stand in for the map's.
  // A person is two or three texels of the sun's map, a car a dozen: a faint dithered block on the ground beside the
  // painted figure. From farther off they cast into the map as before, so the opening view is drawn as it always was.
  const eye = new THREE.Vector3(), casters = [people, vehicles].map(list => ({ list: cast ? list.filter(o => o.castShadow) : [], painted: false }));
  const within = (x, y, z, far) => Math.hypot(eye.x - x, eye.y - y, eye.z - z) < far;
  const moverWithin = (kind, far) => movers.some(M => { if ((M.kind === 'person') !== kind) return false; const e = M.source.instanceMatrix.array; for (let i = 0; i < M.source.count; i++) if (within(e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14], far)) return true; return false; });
  const CELL = 32; let cells = [];                 // where the still pieces are, by the corner of a 32 m square
  const paint = (who, near, renderer) => {
    if (near === who.painted || !who.list.length) return;
    who.painted = near;
    for (const o of who.list) o.castShadow = !near;
    if (renderer?.shadowMap) renderer.shadowMap.needsUpdate = true;   // a map that is kept (lower tiers) is drawn once more
  };
  let mask = null, footless = false;
  // the picture is not in the scene's graph, so it goes when the shade's own material does (stage.js disposeScene)
  material.addEventListener('dispose', () => { if (!mask) return; mask.map.dispose(); mask.mesh.material.dispose(); mask = null; shared.uMask.value = null; shared.uMaskPx.value.z = 0; });
  const _size = new THREE.Vector2(), _clear = new THREE.Color();
  function putTogether(renderer, camera, target) {
    if (target) _size.set(target.width, target.height); else renderer.getDrawingBufferSize(_size);
    const w = Math.max(1, Math.round(_size.x * G.mask)), h = Math.max(1, Math.round(_size.y * G.mask));
    if (!mask) {
      const map = new THREE.WebGLRenderTarget(w, h, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false });
      mask = { map, scene: new THREE.Scene(), mesh: new THREE.Mesh(mesh.geometry, shadeMaskMaterial(shared)) };
      mask.mesh.frustumCulled = false; mask.scene.add(mask.mesh);
      map.texture.name = 'Ground shade, put together';
    }
    mask.map.setSize(w, h); mask.mesh.geometry = mesh.geometry;
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel(), auto = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(_clear);
    renderer.setRenderTarget(mask.map); renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
    renderer.clear(true, false, false); renderer.render(mask.scene, camera);
    renderer.setRenderTarget(target, face, level); renderer.setClearColor(_clear, alpha); renderer.autoClear = auto;
    shared.uMask.value = mask.map.texture; shared.uMaskPx.value.set(1 / _size.x, 1 / _size.y, 1);
  }
  const earlier = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, camera, target, ...rest) {
    earlier.call(this, renderer, s, camera, target, ...rest);   // the blades' own hook comes first: it says whether they are drawn
    const stencil = !!(target ? target.stencilBuffer : renderer?.getContextAttributes?.()?.stencil);
    eye.setFromMatrixPosition(camera.matrixWorld);
    const far = G.fade[1], walkers = moverWithin(true, far), drive = moverWithin(false, far);
    const near = fits && (walkers || drive || cells.some(([x, z, share]) => within(x, 0, z, far * share + CELL * 0.75)));
    paint(casters[0], walkers || crew.some(([, x, z, , y = 0]) => within(x, y, z, far)), renderer);
    paint(casters[1], moverWithin(false, G.fade[0]) || parked.some(({ elements: e }) => within(e[12], e[13], e[14], G.fade[0])), renderer);
    holder.visible = near;
    if (over) over.visible = near && blades.visible && stencil;
    shared.uMaskPx.value.z = 0;
    if (near && stencil && !mobile && !footless && renderer?.setRenderTarget && camera.isPerspectiveCamera) putTogether(renderer, camera, target);
  };

  let ground = null, moving = null, shaped;
  const heading = (e, o = 0) => { const l = Math.hypot(e[o], e[o + 2]) || 1; return [e[o] / l, e[o + 2] / l]; };
  const widthFor = along => reach ? .62 + .38 * Math.abs(along[0] * reach.dir[0] + along[1] * reach.dir[1]) : 1;   // seen from the sun: front on is wide, side on narrow
  const vehicle = (P, kind, x, y, z, along, size, mid) => {
    const K = G[kind], hx = size.x / 2 - K.inset[0], hz = size.z / 2 - K.inset[1];
    const cx = x + along[0] * mid.x - along[1] * mid.z, cz = z + along[1] * mid.x + along[0] * mid.z;
    return P.quad(cx, (ground?.at(cx, cz, y + .3) ?? y - .01) + G.lift, cz, along, hx + K.outer, hz + K.outer, [KIND.contact, K.peak, K.inner, K.outer], [hx, hz, Math.min(K.corner, hx, hz), 0]);
  };
  // a vehicle's shadow: its box swept the way the sun throws it, in the vehicle's own frame (along it, across it). A
  // parked one is laid on the ground as built; one that moves is a single flat piece at the height of its wheels.
  // The wide part (bonnet, boot, bed) is `body` of its height; the cabin stands on it where the vehicle has it.
  const vehicleShadow = (P, kind, x, y, z, along, { size, mid, cabin, body }, still) => {
    const K = G[kind], S = G[`${kind}Shadow`], L = size.y * reach.perMeter, sx = (reach.dir[0] * along[0] + reach.dir[1] * along[1]) * L, sz = (reach.dir[1] * along[0] - reach.dir[0] * along[1]) * L;
    const hx = size.x / 2 - K.inset[0], hz = size.z / 2 - K.inset[1], pad = .12 + .06 * L;
    const cx = x + along[0] * mid.x - along[1] * mid.z, cz = z + along[1] * mid.x + along[0] * mid.z;
    const x0 = Math.min(0, sx) - hx - pad, x1 = Math.max(0, sx) + hx + pad, z0 = Math.min(0, sz) - hz - pad, z1 = Math.max(0, sz) + hz + pad;
    const shape = [KIND.vehicle + (cabin ? .25 * Math.max(-1, Math.min(1, cabin[0] / hx)) : 0), S.peak, sx, sz], dims = [hx, hz, cabin ? cabin[1] : hx * S.cabin, body ?? S.body];
    if (still && ground) return P.lay(cx, cz, along, [z0, x0, z1, x0, z1, x1, z0, x1], ground, y + G.climb, G.lift, shape, dims, true);
    const n = P.count, h = (ground?.at(cx, cz, y + .3) ?? y - .01) + G.lift;
    for (const [u, v] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) P.vertex(cx + along[0] * u - along[1] * v, h, cz + along[1] * u + along[0] * v, u, v, shape, dims);
    P.index.push(n, n + 2, n + 1, n, n + 3, n + 2);
    return n;
  };
  const personShade = (P, x, y, z, along) => {
    const K = G.person, [hx, hz] = K.half;
    return P.quad(x, (ground?.at(x, z, y + .3) ?? y) + G.lift, z, along, hx + K.outer, hz + K.outer, [KIND.contact, K.peak, K.inner, K.outer], [hx, hz, Math.min(hx, hz), 0]);
  };
  // a person's shadow: from just behind the foot to just past the head, wide enough for the shoulders and the blur
  // (a walker's follows it as a strip of fixed rows, each vertex on the ground under it; a standing person's is draped)
  const personShadow = (P, x, y, z, along, height, rows) => {
    const K = G.personShadow, L = height * reach.perMeter, w = widthFor(along), s1 = L + .05;
    const half = .26 * w + (K.blur[0] + K.blur[1] * s1) * 1.05, on = (px, pz) => (ground?.at(px, pz, y + G.climb) ?? y) + G.lift;
    const shape = [KIND.person, K.peak, L, w], dims = [K.blur[0], K.blur[1], 0, 0];
    if (!rows && ground) return P.drape(x, z, reach.dir, -.12, s1, half, ground, y + G.climb, G.lift, shape, dims);
    return P.strip(x, z, reach.dir, rows ?? [-.12, s1], half, on, shape, dims);
  };
  // ---- the feet: the outline of everything solid that stands on the ground, a little work a frame until it is done
  // (nothing of it shows from the opening view, and reading every hall and yard at once would hold a frame up)
  const feet = new Pieces(); let footWork = null, footCount = 0, laidFootless = false;
  const footOf = (h, w, d) => {
    const F = G.foot, tall = Math.min(h, F.slim * Math.sqrt(Math.max(w, .05) * Math.max(d, .05))), k = Math.min(1, tall / 3);
    return { reach: Math.min(F.widest, F.width[0] + F.width[1] * tall ** F.width[2]), peak: F.peak[0] + (F.peak[1] - F.peak[0]) * k * (2 - k) };
  };
  // one run of a foot: from the wall out to its reach, cut on the slant at each corner so two runs meet and never overlap
  function footRun(P, a, b, n, e0, e1, { reach: w, peak }, max) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .02) return;
    // the frame looks out along n; u runs to its left, so the end with the smaller u comes first
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], turn = (a[1] - mid[1]) * n[0] - (a[0] - mid[0]) * n[1] > 0, [s0, s1] = turn ? [e1, e0] : [e0, e1], half = len / 2;
    // At an inner corner both walls' shade runs the whole way to the other wall: the picture keeps the darker of the two. (Cut on
    // the slant there, a short run beside a long one left a bright wedge with hard edges on the walk by the operations building.)
    const o0 = Math.max(s0, 0), o1 = Math.max(s1, 0), dims = [half, w, 0, 0];
    P.lay(mid[0], mid[1], n, [-half, 0, half, 0, half + o1 * w, w, -half - o0 * w, w], ground, max, G.lift, [KIND.foot, peak, 0, 0], dims);
    // A blade of grass at the wall stands in front of the wall, not of the ground, so nothing of the above lies behind it
    // and it stayed bright against the shade. For those pixels alone the shade goes on under the thing. A thing whose
    // foot hangs a few centimeters over the ground shows that ground too: there the shade goes on for every pixel.
    // The ground is read just outside the wall: a post sunk a few centimeters into the paving stands on the paving.
    const y = max - G.foot.step, level = ground.at(mid[0] + n[0] * .1, mid[1] + n[1] * .1, max) ?? y, gap = y - level > .03;
    // (a foot sunk below the ground beside it is not seen at all: no shade under it)
    const sunk = (ground.at(mid[0] + n[0] * .1, mid[1] + n[1] * .1) ?? 0) > max, grows = over && !sunk && [0, -1, 1].some(k => ground.grass(mid[0] + n[0] * .3 - n[1] * k * half * .9, mid[1] + n[1] * .3 + n[0] * k * half * .9, max));   // no blade stands on paving
    if (grows || (gap && !sunk)) { const t = Math.min(G.foot.tucked, half * .9); P.lay(mid[0], mid[1], n, [-half + s0 * t, -t, half - s1 * t, -t, half, 0, -half, 0], ground, Math.max(y, level) + .06, G.lift, [KIND.foot, peak, gap ? 0 : 1, 0], dims, false, true); }
    footCount++;
  }
  function footRound(P, x, z, r, { reach: w, peak }, max) {
    const h = r + w; P.lay(x, z, [1, 0], [-h, -h, h, -h, h, h, -h, h], ground, max, G.lift, [KIND.foot, peak, 0, 0], [0, w, r, 0]); footCount++;
  }
  // a plain box, all round in one piece, from the four runs of its outline: a few triangles where the runs took twenty
  function footBox(P, x, z, dir, w, d, { reach: far, peak }, max) {
    const u = w / 2 + far, v = d / 2 + far; P.lay(x, z, dir, [-u, -v, u, -v, u, v, -u, v], ground, max, G.lift, [KIND.foot, peak, 0, 0], [w / 2, far, 0, d / 2]); footCount++;
  }
  function* findFeet() {
    const F = G.foot, moving = new Set([...people, ...vehicles]), list = [];
    scene.traverse(o => {
      if (!o.isMesh || !o.geometry?.attributes?.position || o.geometry.isInstancedBufferGeometry || o.userData.printed || o.userData.flowAuditIgnore || moving.has(o)) return;
      if (o.userData.treeLevel ? mobile || !o.castShadow : !o.castShadow || o.userData.blenderAsset?.startsWith('SITE_')) return;
      for (let q = o; q; q = q.parent) if (!q.visible) return;
      if (![].concat(o.material).some(m => m?.isMeshStandardMaterial)) return;
      if ([].concat(o.material).some(m => m?.userData.campusGround || (m?.userData.campusPaving && m.userData.campusPaving !== 'concrete'))) return;   // a lawn or a mound is ground: its rim lies under the meadow, and shaded it drew a straight dark line across open grass
      list.push(o);
    });
    const box = new THREE.Box3(), M = new THREE.Matrix4(), trees = new Set();
    for (const o of list) {
      if (o.userData.treeLevel) {                                       // a trunk: the levels share their matrices, one round foot a tree
        if (trees.has(o.instanceMatrix)) continue; trees.add(o.instanceMatrix);
        for (let i = 0; i < o.count; i++) { const e = o.instanceMatrix.array, k = i * 16, size = Math.hypot(e[k], e[k + 1], e[k + 2]); footRound(feet, e[k + 12], e[k + 14], G.trunk.radius * size, { reach: G.trunk.outer * size, peak: G.trunk.peak }, e[k + 13] + F.step); if (i % 16 === 15) yield; }
        continue;
      }
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (!o.isInstancedMesh && box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).min.y > 1.2) continue;
      const parts = standingParts(o.geometry, { tall: F.tall }); yield;
      if (!parts.length || parts.length > 900) continue;
      // a part is as tall as whatever stands on it: a base slab shades the ground for the machine it carries
      const over = (p, q) => Math.min(p.rect[2], q.max[0]) - Math.max(p.rect[0], q.min[0]) > .1 && Math.min(p.rect[3], q.max[2]) - Math.max(p.rect[1], q.min[2]) > .1;
      const low = Math.min(...parts.map(p => p.min[1])), down = o.isInstancedMesh ? parts.filter(p => p.min[1] <= low + .25) : parts;
      const top = p => { let y = p.max[1]; for (const q of parts) if (q.max[1] > y && q.min[1] < y + .6 && over(p, q)) y = q.max[1]; return y; };
      const stand = down.map(p => ({ p, h: top(p) - p.min[1], w: p.rect[2] - p.rect[0], d: p.rect[3] - p.rect[1] }));
      yield;
      const put = matrix => {
        const U = upright(matrix); if (!U) return;
        const e = matrix.elements, at = (x, z) => [e[0] * x + e[8] * z + e[12], e[2] * x + e[10] * z + e[14]], way = (x, z) => { const a = e[0] * x + e[8] * z, b = e[2] * x + e[10] * z, l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
        // on the ground, or on something that is: no more than a step above the surface under its middle
        const here = stand.filter(({ p }) => { const y = p.min[1] * e[5] + e[13], [x, z] = at((p.rect[0] + p.rect[2]) / 2, (p.rect[1] + p.rect[3]) / 2), g = ground.at(x, z, y + F.step); return g !== null && y - g < F.step && y > -F.step; });
        if (!here.length) return;
        const max = y => y * e[5] + e[13] + F.step, square = here.filter(({ p }) => !p.round);
        for (const { p, h, w, d } of here) if (p.round) { const [x, z] = at((p.rect[0] + p.rect[2]) / 2, (p.rect[1] + p.rect[3]) / 2); footRound(feet, x, z, (w + d) / 4 * U.sx, footOf(h * U.sy, w * U.sx, d * U.sx), max(p.min[1])); }
        // things at one height share an outline; each run is as wide as the tallest thing it borders asks for
        const groups = new Map(); for (const s of square) { const k = Math.round(s.p.min[1] * 4); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
        for (const group of groups.values()) {
          const runs = footOutline(group.map(({ p, h, w, d }) => ({ x0: p.rect[0], z0: p.rect[1], x1: p.rect[2], z1: p.rect[3], corner: p.corner, h: Math.min(h * U.sy, F.slim * Math.sqrt(Math.max(w, .05) * Math.max(d, .05)) * U.sx) })));
          // four runs are a box. Not a big one (its piece runs under all of it), nor a slab so low that the shade would climb onto it
          if (runs.length === 4 && runs.every(q => Math.abs(q.h - runs[0].h) < .01) && (o.isInstancedMesh || group.every(({ p }) => (p.max[1] - p.min[1]) * U.sy > F.step))) {
            const x0 = Math.min(...runs.map(q => q.ax)), x1 = Math.max(...runs.map(q => q.bx)), z0 = Math.min(...runs.map(q => q.az)), z1 = Math.max(...runs.map(q => q.bz)), w = (x1 - x0) * U.sx, d = (z1 - z0) * U.sz;
            if (Math.max(w, d) < F.box) { const [x, z] = at((x0 + x1) / 2, (z0 + z1) / 2); footBox(feet, x, z, way(0, 1), w, d, footOf(runs[0].h, 99, 99), max(group[0].p.min[1])); continue; }
          }
          for (const r of runs) footRun(feet, at(r.ax, r.az), at(r.bx, r.bz), way(r.nx, r.nz), r.e0, r.e1, footOf(r.h, 99, 99), max(group[0].p.min[1]));
        }
      };
      if (!o.isInstancedMesh) { put(o.matrixWorld); yield; continue; }
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); put(M.premultiply(o.matrixWorld)); if (i % 4 === 3) yield; }
    }
  }
  // a phone gets no shade at the foot of things: reading every hall and yard took it half a second of its first moments
  function* groundWork() { if (!mobile) yield* findFeet(); if (pools?.lay) yield* pools.lay(ground, Pieces); }
  function footStep() {
    if (!footWork) return;
    const end = performance.now() + G.slice;
    do { if (footWork.next().done) { footWork = null; build(); return; } } while (performance.now() < end);
  }
  const MOVING_ROWS = 9, FOLLOWED = ['position', 'aAt', 'aShape'];
  function build() {
    const P = new Pieces();
    // ---- what stands still
    shaped = shapes?.version; laidFootless = footless;
    const box = parkedCar(), plain = { size: box.getSize(new THREE.Vector3()), mid: box.getCenter(new THREE.Vector3()) };
    parked.forEach((m, i) => { const e = m.elements, is = shapes?.('parked', i) ?? plain; vehicle(P, 'car', e[12], e[13], e[14], heading(e), is.size, is.mid); if (cast) vehicleShadow(P, 'car', e[12], e[13], e[14], heading(e), is, true); });
    for (const [who, x, z, ry, y = 0] of crew) {
      const a = ry - Math.PI / 2, along = [Math.cos(a), -Math.sin(a)];    // campus.js stands a figure at ry - 90 degrees; it faces +x
      personShade(P, x, y, z, along);
      if (cast) personShadow(P, x, y, z, along, figures.get(who) ?? 1.8);
    }
    for (const { p, w = 1 } of poles) {
      const [x, lampY, z] = p, height = lampY + .1, r = poleRadius(height), K = G.pole;
      const y = ground?.at(x, z, .7) ?? 0;                                   // a pole stands through the grass or the gravel from y 0
      P.quad(x, y + G.lift, z, [1, 0], r + K.outer, r + K.outer, [KIND.contact, K.peak, K.inner, K.outer], [r, r, r, 0]);
      if (!cast) continue;
      const S = G.poleShadow, L = (height - y) * reach.perMeter, head = w / 2, s1 = L + head + (S.blur[0] + S.blur[1] * L) * 1.05;
      const half = Math.max(r, head) + (S.blur[0] + S.blur[1] * s1) * 1.05, shape = [KIND.pole, S.peak, L, head], dims = [S.blur[0], S.blur[1], r, S.head];
      if (ground) P.drape(x, z, reach.dir, -.15, s1, half, ground, y + G.climb, G.lift, shape, dims);
      else P.strip(x, z, reach.dir, [-.15, s1], half, () => y + G.lift, shape, dims);
    }
    if (!footWork && !footless) P.append(feet);
    const spots = new Map(); for (let i = 0; i < P.position.length; i += 3) { const x = Math.floor(P.position[i] / CELL), z = Math.floor(P.position[i + 2] / CELL); spots.set(x * 65536 + z, [(x + .5) * CELL, (z + .5) * CELL, Math.max(spots.get(x * 65536 + z)?.[2] ?? 0, P.shape[i / 3 * 4] === KIND.foot ? G.foot.far : 1)]); }
    cells = [...spots.values()];
    // ---- what moves: its pieces come last, so one stretch of the buffer is rewritten each frame
    const start = P.count;
    for (const M of movers) {
      M.slots.length = 0;
      for (let i = 0; i < M.source.count; i++) {
        const e = M.source.instanceMatrix.array, o = i * 16, along = heading(e, o), x = e[o + 12], y = e[o + 13], z = e[o + 14];
        if (M.kind === 'person') {
          const slot = { shade: personShade(P, x, y, z, along) };
          if (cast) { const s1 = M.height * reach.perMeter + .05; slot.rows = Array.from({ length: MOVING_ROWS }, (_, k) => -.12 + (s1 + .12) * k / (MOVING_ROWS - 1)); slot.shadow = personShadow(P, x, y, z, along, M.height, slot.rows); }
          M.slots.push(slot);
        } else { const is = shapes?.(M.kind, i) ?? M, slot = { is, shade: vehicle(P, M.kind, x, y, z, along, is.size, is.mid) }; if (cast) slot.shadow = vehicleShadow(P, M.kind, x, y, z, along, is); M.slots.push(slot); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.position.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(P.at, 2));
    g.setAttribute('aShape', new THREE.Float32BufferAttribute(P.shape, 4));
    g.setAttribute('aDims', new THREE.Float32BufferAttribute(P.dims, 4));
    g.setIndex(P.index);
    for (const k of FOLLOWED) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.dispose(); mesh.geometry = g; if (over) over.geometry = g;
    moving = { start, count: P.count - start };
    mesh.userData.grounding = { pieces: { parked: parked.length, crew: crew.length, poles: poles.length, movers: movers.reduce((n, M) => n + M.slots.length, 0), feet: footWork ? 0 : footCount }, cast, triangles: P.index.length / 3, surfaces: ground?.count ?? 0 };
  }
  // put the movers' pieces where their movers are now. A vehicle's shadow changes shape as it turns, so its corners'
  // own numbers go with it; every other piece keeps its shape and only moves.
  const _p = new Pieces();   // one piece at a time, laid out here and copied over
  function follow() {
    if (!moving?.count) return;
    const A = mesh.geometry.attributes;
    // each piece is laid out again by the function that built it
    const again = first => { A.position.array.set(_p.position, first * 3); A.aAt.array.set(_p.at, first * 2); A.aShape.array.set(_p.shape, first * 4); _p.position.length = _p.at.length = _p.shape.length = _p.dims.length = _p.index.length = 0; };
    for (const M of movers) M.slots.forEach((slot, i) => {
      const e = M.source.instanceMatrix.array, o = i * 16, along = heading(e, o), x = e[o + 12], y = e[o + 13], z = e[o + 14];
      if (M.kind === 'person') {
        personShade(_p, x, y, z, along); again(slot.shade);
        if (slot.shadow !== undefined) { personShadow(_p, x, y, z, along, M.height, slot.rows); again(slot.shadow); }
      } else { vehicle(_p, M.kind, x, y, z, along, slot.is.size, slot.is.mid); again(slot.shade); if (slot.shadow !== undefined) { vehicleShadow(_p, M.kind, x, y, z, along, slot.is); again(slot.shadow); } }
    });
    for (const k of FOLLOWED) { const a = A[k]; a.clearUpdateRanges(); a.addUpdateRange(moving.start * a.itemSize, moving.count * a.itemSize); a.needsUpdate = true; }
  }
  build();
  // Render tiers 3 and up keep the shade under cars, people and poles, and go without the shade at the foot of things. The
  // few pieces left are laid straight on the ground, as on a phone: their own picture is a pass a slow machine can do without.
  const setTier = tier => { footless = TIERS.indexOf(tier) > 2; if (!mobile) material.stencilWrite = !footless; };
  let whole = false, lastT = NaN;
  const update = t => {
    // the first frame: the scene is whole now (campus.js builds its slabs and roads after this was called), so read
    // the ground as built and the lights as lit, and lay everything on it
    if (!whole) {
      whole = true;
      ground = groundSurfaces(scene);
      if (sun) material.userData.grounding.uSunShare.value.set(...sunShare(scene, sun));
      footWork = groundWork(); footStep();
      if (footWork) build();                       // (the last of the feet builds it all)
    } else {
      footStep();                                  // the feet, a slice at a time, until they are all found
      if (!footWork && (shaped !== shapes?.version || laidFootless !== footless)) build();   // the render tier changed which cars are drawn: their shade is laid out once more
      if (t !== lastT) follow();                   // reduced motion holds the clock, and the movers with it
    }
    lastT = t;
  };
  moverGroups.push({ group: holder, update });
  scene.add(holder); if (over) scene.add(over);
  return { mesh, update, over, holder, setTier };
}
