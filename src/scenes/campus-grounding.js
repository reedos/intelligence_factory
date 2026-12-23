// What makes the campus's small things stand on the ground: a soft shade under every standing person, walker, parked
// car, moving car, truck and lamp pole, and for people and poles a soft shadow lying away from the key light.
//
// The sun's one shadow map covers the whole compound, so a texel is about 0.38 by 0.26 m and its normal bias is 0.6 m:
// a hall casts a shadow, a person or a 0.24 m pole does not, and nothing has the dark patch where it meets the
// ground. From the air that does not show; at eye level it is why people float. Everything here is painted: one
// unlit mesh of flat pieces that multiply the picture under them, drawn in one call, with no light added.
//
//   contact shade   a rounded patch under the body, darkest inside the outline, gone a pace outside it
//   cast shadow     people and poles only: a strip from the foot, 1.25 times the height long (the sun stands 38.7
//                   degrees up), toward +x and -z. It takes away the sun's share of the ground's light and no more,
//                   worked out from the scene's own lights, so it is as dark and as blue as the halls' real shadows,
//                   and it is masked by the real shadow map, so it fades out where a hall's shadow already lies.
//
// The pieces lie on whatever is under them. Once the scene is whole, the flat low surfaces in it are read once (the
// terrain, the meadow at 0.08 m, paving at 0.27, kerbs at 0.30, yards at 0.19 and 0.4, pads): a strip steps up a
// kerb and across a road with it. What moves is followed every frame from the movers' own instance matrices.
// Phones get the contact shade alone: their build has no sun shadows for a painted one to agree with.
import { THREE, Builder } from '../kit.js';
import { parkedCarBuild } from './campus-detail.js';

export const GROUNDING = {
  lift: 0.015,              // above the surface, m: with the polygon offset, clear of z-fighting and unseen at eye level
  climb: 0.5,               // a shadow steps up onto a surface this far above its caster's foot, m; higher hides it
  fade: [400, 700],         // all there within 400 m of the camera, gone by 700 m: the opening view is 790 m from the nearest
  // contact shade: [how far inside the outline it reaches full strength, how far outside it ends, corner radius, strength]
  person: { half: [0.16, 0.2], inner: 0.16, outer: 0.26, peak: 0.62 },
  pole: { inner: 0.05, outer: 0.5, peak: 0.42 },
  car: { inset: [0.15, 0.1], inner: 0.5, outer: 0.5, corner: 0.45, peak: 0.78 },
  truck: { inset: [0.2, 0.1], inner: 0.6, outer: 0.55, corner: 0.5, peak: 0.62 },
  // cast shadows: the blur at the foot and what it gains per meter along the ground, m
  personShadow: { blur: [0.035, 0.04], peak: 1 },
  poleShadow: { blur: [0.05, 0.022], peak: 0.9, head: 0.45 },
};
const KIND = { contact: 0, person: 1, pole: 2 };

// ---------- the ground as built ----------
// Every flat, up-facing triangle of a lit, placed-once mesh whose top is within `top` of the ground, in a grid for
// point queries. at(x, z, max) is the highest such surface at that point at or below `max`, or null.
export function groundSurfaces(scene, { top = 1.2, minArea = 0.01, cell = 8 } = {}) {
  const tris = [], cells = new Map(), wide = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.printed || !o.geometry?.attributes?.position) return;
    for (let q = o; q; q = q.parent) if (!q.visible) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some(m => m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial))) return;
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    if (!g.boundingBox) g.computeBoundingBox();
    if (box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).min.y > top) return;
    const n = idx ? idx.count : pos.count, M = o.matrixWorld;
    for (let i = 0; i + 2 < n; i += 3) {
      a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(M);
      if (a.y > top) continue;
      b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(M);
      c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(M);
      if (Math.abs(a.y - b.y) > 2e-3 || Math.abs(a.y - c.y) > 2e-3) continue;
      // twice the area, signed: positive when the face looks up
      const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      if (up < 2 * minArea) continue;
      const t = tris.length; tris.push(a.x, a.z, b.x, b.z, c.x, c.z, (a.y + b.y + c.y) / 3);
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
  const at = (x, z, max = Infinity) => {
    let y = null;
    const look = t => { const h = T[t + 6]; if (h <= max && (y === null || h > y) && inside(t, x, z)) y = h; };
    for (const t of wide) look(t);
    const list = cells.get(Math.floor(x / cell) * 65536 + Math.floor(z / cell));
    if (list) for (const t of list) look(t);
    return y;
  };
  return { at, count: T.length / 7 };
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
  vNear = 1.0 - smoothstep(uFade.x, uFade.y, distance(cameraPosition, (modelMatrix * vec4(transformed, 1.0)).xyz));`;
const FRAGMENT_PARS = /* glsl */`
varying vec2 vAt; varying vec4 vShape; varying vec4 vDims; varying float vNear;
uniform vec3 uSunShare; uniform vec3 uContact;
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
}`;
const FRAGMENT_MAIN = /* glsl */`
  float gKind = vShape.x, gA = (gKind < 0.5 ? gContact() : gKind < 1.5 ? gPerson() : gPole()) * vShape.y * vNear * opacity;
  // a cast shadow takes the sun's share, and only where the sun still reaches; the shade under a body takes the sky's too
  vec3 gKeep = uContact;
  if (gKind > 0.5) { gA *= getShadowMask(); gKeep = uSunShare; }
  gl_FragColor = vec4(1.0 - gA * (1.0 - gKeep), 1.0);`;
const SHADOW_LINE = 'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );';
// the shadow material's own shaders, with the shapes put in; null if this three.js no longer has the line they replace
export function groundingShaders(vertexShader, fragmentShader) {
  if (!fragmentShader.includes(SHADOW_LINE) || !vertexShader.includes('#include <common>') || !vertexShader.includes('#include <fog_vertex>')) return null;
  return {
    vertexShader: vertexShader.replace('#include <common>', `#include <common>${VERTEX_PARS}`).replace('#include <fog_vertex>', `#include <fog_vertex>${VERTEX_MAIN}`),
    fragmentShader: fragmentShader.replace('#include <common>', `#include <common>${FRAGMENT_PARS}`).replace(SHADOW_LINE, FRAGMENT_MAIN),
  };
}
function groundingMaterial() {
  const uniforms = { uFade: { value: new THREE.Vector2(...GROUNDING.fade) }, uSunShare: { value: new THREE.Vector3(.33, .49, .67) }, uContact: { value: new THREE.Vector3(.05, .06, .08) } };
  const mat = new THREE.ShadowMaterial({ depthWrite: false, fog: false, toneMapped: false });
  // multiply: the frame keeps (1 - shade) of what is already there, channel by channel
  Object.assign(mat, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  mat.userData.grounding = uniforms; mat.userData.patched = true;
  mat.onBeforeCompile = shader => {
    const patched = groundingShaders(shader.vertexShader, shader.fragmentShader);
    mat.userData.patched = !!patched;
    if (!patched) return;
    Object.assign(shader.uniforms, uniforms); shader.vertexShader = patched.vertexShader; shader.fragmentShader = patched.fragmentShader;
  };
  mat.customProgramCacheKey = () => 'campus-grounding-v1';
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
}
// Where to put a static strip's rows: about every `step` meters, and a pair close either side of each place the ground
// under its middle line changes height, so it climbs a kerb where the kerb is.
function stripRows(x, z, dir, s0, s1, ground, step = 1) {
  const h = s => ground(x + dir[0] * s, z + dir[1] * s), rows = new Set([s0, s1]);
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let k = 1; k < n; k++) rows.add(s0 + (s1 - s0) * k / n);
  let last = h(s0);
  for (let s = s0 + .1; s <= s1; s += .1) {
    const now = h(s);
    if (Math.abs(now - last) > .01) {
      let lo = s - .1, hi = s;
      for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (Math.abs(h(mid) - last) > .01) hi = mid; else lo = mid; }
      rows.add(Math.max(s0, lo - .01)); rows.add(Math.min(s1, hi + .01));
      last = now;
    }
  }
  return [...rows].sort((p, q) => p - q);
}

// The one call campus.js makes, once its people, cars and poles are placed and its movers are in the scene.
//   sun          the key light (a DirectionalLight with its target)
//   moverGroups  fx.movers() results; the shade joins the list, so the campus's update moves it after them
//   parked       Matrix4[] of the parked cars (campus-detail.js parkedCarBuild)
//   crew         [who, x, z, ry, y] of the standing people, as campus.js places them
//   poles        the lamps that stand on a pole: { p: [x, y of the lamp, z], w: the fitting's width }
/** @param {THREE.Scene} scene @param {{ quality?: any, sun?: any, moverGroups?: any[], parked?: any[], crew?: any[], poles?: any[] }} [options] */
export function campusGrounding(scene, { quality = {}, sun, moverGroups = [], parked = [], crew = [], poles = [] } = {}) {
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
  // people's heights, from the figures placed (people.js names them by asset); 1.8 m for the kit's stand-in
  const figures = new Map();
  scene.traverse(o => { if (o.isInstancedMesh && o.userData.blenderAsset) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); figures.set(o.userData.blenderAsset, o.geometry.boundingBox.max.y); } });
  // what moves: each group's first instanced mesh carries the matrices; its geometry says what it is
  const movers = moverGroups.map(m => {
    const meshes = m.group.children.filter(o => o.isInstancedMesh);
    if (!meshes.length) return null;
    const box = sizeOf(meshes.map(o => o.geometry)), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const kind = size.y < 2.3 && size.x < 2 ? 'person' : size.x > 8 ? 'truck' : 'car';
    return { source: meshes[0], kind, size, mid, height: box.max.y, slots: [] };
  }).filter(Boolean);

  let ground = null, moving = null;
  const heading = (e, o = 0) => { const l = Math.hypot(e[o], e[o + 2]) || 1; return [e[o] / l, e[o + 2] / l]; };
  const widthFor = along => reach ? .62 + .38 * Math.abs(along[0] * reach.dir[0] + along[1] * reach.dir[1]) : 1;   // seen from the sun: front on is wide, side on narrow
  const vehicle = (P, kind, x, y, z, along, size, mid) => {
    const K = G[kind], hx = size.x / 2 - K.inset[0], hz = size.z / 2 - K.inset[1];
    const cx = x + along[0] * mid.x - along[1] * mid.z, cz = z + along[1] * mid.x + along[0] * mid.z;
    return P.quad(cx, (ground?.at(cx, cz, y + .3) ?? y - .01) + G.lift, cz, along, hx + K.outer, hz + K.outer, [KIND.contact, K.peak, K.inner, K.outer], [hx, hz, Math.min(K.corner, hx, hz), 0]);
  };
  const personShade = (P, x, y, z, along) => {
    const K = G.person, [hx, hz] = K.half;
    return P.quad(x, (ground?.at(x, z, y + .3) ?? y) + G.lift, z, along, hx + K.outer, hz + K.outer, [KIND.contact, K.peak, K.inner, K.outer], [hx, hz, Math.min(hx, hz), 0]);
  };
  // a person's shadow: from just behind the foot to just past the head, wide enough for the shoulders and the blur
  const personShadow = (P, x, y, z, along, height, rows) => {
    const K = G.personShadow, L = height * reach.perMeter, w = widthFor(along), s1 = L + .05;
    const half = .26 * w + (K.blur[0] + K.blur[1] * s1) * 1.05, on = (px, pz) => (ground?.at(px, pz, y + G.climb) ?? y) + G.lift;
    return P.strip(x, z, reach.dir, rows ?? stripRows(x, z, reach.dir, -.12, s1, on, .5), half, on, [KIND.person, K.peak, L, w], [K.blur[0], K.blur[1], 0, 0]);
  };
  const MOVING_ROWS = 9;
  function build() {
    const P = new Pieces();
    // ---- what stands still
    const car = parkedCar(), carSize = car.getSize(new THREE.Vector3()), carMid = car.getCenter(new THREE.Vector3());
    for (const m of parked) { const e = m.elements; vehicle(P, 'car', e[12], e[13], e[14], heading(e), carSize, carMid); }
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
      const half = Math.max(r, head) + (S.blur[0] + S.blur[1] * s1) * 1.05, on = (px, pz) => (ground?.at(px, pz, y + G.climb) ?? y) + G.lift;
      P.strip(x, z, reach.dir, stripRows(x, z, reach.dir, -.15, s1, on, 1.5), half, on, [KIND.pole, S.peak, L, head], [S.blur[0], S.blur[1], r, S.head]);
    }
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
        } else M.slots.push({ shade: vehicle(P, M.kind, x, y, z, along, M.size, M.mid) });
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.position.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(P.at, 2));
    g.setAttribute('aShape', new THREE.Float32BufferAttribute(P.shape, 4));
    g.setAttribute('aDims', new THREE.Float32BufferAttribute(P.dims, 4));
    g.setIndex(P.index);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.dispose(); mesh.geometry = g;
    moving = { start, count: P.count - start };
    mesh.userData.grounding = { pieces: { parked: parked.length, crew: crew.length, poles: poles.length, movers: movers.reduce((n, M) => n + M.slots.length, 0) }, cast, triangles: P.index.length / 3, surfaces: ground?.count ?? 0 };
  }
  // put the movers' pieces where their movers are now
  const _p = new Pieces();
  function follow() {
    if (!moving?.count) return;
    const pos = mesh.geometry.attributes.position;
    // each piece is laid out again by the function that built it, and only its positions are kept
    const again = first => { pos.array.set(_p.position, first * 3); _p.position.length = _p.at.length = _p.shape.length = _p.dims.length = _p.index.length = 0; };
    for (const M of movers) M.slots.forEach((slot, i) => {
      const e = M.source.instanceMatrix.array, o = i * 16, along = heading(e, o), x = e[o + 12], y = e[o + 13], z = e[o + 14];
      if (M.kind === 'person') {
        personShade(_p, x, y, z, along); again(slot.shade);
        if (slot.shadow !== undefined) { personShadow(_p, x, y, z, along, M.height, slot.rows); again(slot.shadow); }
      } else { vehicle(_p, M.kind, x, y, z, along, M.size, M.mid); again(slot.shade); }
    });
    pos.clearUpdateRanges(); pos.addUpdateRange(moving.start * 3, moving.count * 3); pos.needsUpdate = true;
  }
  build();
  let whole = false, lastT = NaN;
  const update = t => {
    // the first frame: the scene is whole now (campus.js builds its slabs and roads after this was called), so read
    // the ground as built and the lights as lit, and lay everything on it
    if (!whole) {
      whole = true;
      ground = groundSurfaces(scene);
      if (sun) material.userData.grounding.uSunShare.value.set(...sunShare(scene, sun));
      build();
    } else if (t !== lastT) follow();             // reduced motion holds the clock, and the movers with it
    lastT = t;
  };
  moverGroups.push({ group: mesh, update });
  scene.add(mesh);
  return { mesh, update };
}
