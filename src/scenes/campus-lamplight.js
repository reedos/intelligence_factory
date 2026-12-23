// Light from the campus's lamps onto what stands near them (12/23/2026, Reed: graphics that stand beside the best
// games; a fresh judge: "No light really falls from the lamps or canopies. The pools are painted on the ground. Walls,
// cars and people beside a lamp are not lit by it.").
//
// The pools on the ground are painted (campus-atmosphere.js) and stay. This is the other half: a warm light on the
// walls, cars, people, posts and tree trunks within reach of a lamp, falling off with distance, so the pool on the
// ground has something standing in it that is lit by the same lamp.
//
// It is not a three.js light. The number of lights three.js sees is part of every shader, so a light that comes and
// goes recompiles them all (a hitch), and a fixed pool of lights is paid for by every lit pixel of every frame, from
// the air as well (measured: research/campus-ground-level/R2-A.md). Instead each lit material's own shader gets one
// more term: a loop over a small table of the lamps nearest the camera, each run through three's own direct-light
// routine (RE_Direct), so a lamp lights a surface exactly as a point light would, matte or glossy. The table is
// uniforms. Nothing is compiled when it changes, and when the strength is 0 the term is one test of one number.
//
//   where       near the ground only. The stage says how near (soft-focus.js nearGroundStrength): nothing above 25 m
//               of camera height or beyond 150 m of orbit distance, so the opening view is drawn as it was.
//   who         desktop at the two best render tiers. A phone gets none of this: its materials are not touched.
//   sources     every lamp the campus hangs (the same list the pools are painted from), and the lit strips under
//               the car park canopies and the arrival portal, read from the fixtures' own mesh as line sources.
//   the ground  flat, low surfaces take nothing from this term: the painted pools are their light. The strips had
//               no pool; they get one here (campus-atmosphere.js paints it, near the ground only).
//   no shadows  these lamps cast none (the brief's condition). A fitting shines downward, so nothing above it is lit.
//
// Materials are shared with other levels (kit.js MAT, the people, the catalog). A material's shader gets the term only
// while this campus's scene is the one being drawn: its program key and its text are what they were for every other
// scene, so no other level compiles or draws anything new.
import * as THREE from 'three';
import { palette } from './campus-palette.js';

export const LAMP_LIGHT = {
  slots: 8,                    // lamps in the table: the nearest to where the camera looks
  ahead: 14,                   // the table is centred this far in front of the camera, m
  fade: 14,                    // a lamp's light fades out over this many meters of rank before it leaves the table
  tint: [1, 0.87, 0.68],       // warm white, a third cooler than the pools' paint (as the pools now are near the ground)
  lux: 6.5,                    // what a lamp adds straight under itself, in the scene's light units (the sky and sun
                               // together give a lit lawn about 2.4, a shaded one 1.2: a pool is about twice the dusk)
  reach: [3.4, 14, 46],        // how far a lamp's light carries: times its height, and no less or more than these, m
  strip: { perMeter: 30, reach: 19, gap: 6, long: 2 },   // lit strips: light at 1 m, reach, the gap two join across, shortest counted
  low: [0.45, 0.6],            // flat surfaces below the first height are the pools' (m); above the second they are lit here
  most: 8,                     // no lamp gives more than this, however near: a white car or a hard hat right under one glowed like a lamp itself
  glint: 1.6,                  // the brightest a lamp's reflection gets, in the scene's light units: a car's gloss catches the
                               // strips, but a mirror-sharp one bloomed into a white ball
  floor: [0.3, 0.6],           // and nothing at all below the first: the bevelled edge of a painted line or a kerb is ground too (they
                               // caught the strips as rows of sparks), and a wall's last hand's breadth is in its own shade
};

// One table for the page: only one campus is on screen at a time, and the scene being drawn fills it.
const SLOTS = LAMP_LIGHT.slots;
const UNIFORMS = {
  uLampOn: { value: 0 },
  uLampA: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },   // xyz: the lamp, or a strip's first end; w: reach
  uLampB: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },   // xyz: a strip's run (0 for a lamp); w: candela, or minus a strip's light at 1 m
  uLampTint: { value: new THREE.Vector3(...LAMP_LIGHT.tint) },
};
let drawing = false;           // true while a campus scene with lamp light is being drawn
const wrapped = new WeakSet();
const KEY = '|campus-lamps-1';

const PARS = /* glsl */`
uniform float uLampOn; uniform vec4 uLampA[ ${SLOTS} ]; uniform vec4 uLampB[ ${SLOTS} ]; uniform vec3 uLampTint;`;
const TERM = /* glsl */`
if ( uLampOn > 0.0 ) {
	vec3 lampAt = cameraPosition + geometryPosition * mat3( viewMatrix );   // this point in the world
	vec3 lampUp = geometryNormal * mat3( viewMatrix );
	// the ground is lit by the painted pools: flat, low surfaces take nothing here
	float lampTake = uLampOn * ( 1.0 - smoothstep( 0.75, 0.95, lampUp.y ) * ( 1.0 - smoothstep( ${LAMP_LIGHT.low[0].toFixed(2)}, ${LAMP_LIGHT.low[1].toFixed(2)}, lampAt.y ) ) ) *
		smoothstep( ${LAMP_LIGHT.floor[0].toFixed(2)}, ${LAMP_LIGHT.floor[1].toFixed(2)}, lampAt.y );
	if ( lampTake > 0.0 ) for ( int i = 0; i < ${SLOTS}; i ++ ) {
		vec4 lampA = uLampA[ i ], lampB = uLampB[ i ];
		if ( lampB.w == 0.0 ) continue;
		vec3 lampRel = lampAt - lampA.xyz;
		vec3 lampTo = lampB.xyz * clamp( dot( lampRel, lampB.xyz ) / max( dot( lampB.xyz, lampB.xyz ), 1e-4 ), 0.0, 1.0 ) - lampRel;   // to the nearest point of the strip
		float lampD = length( lampTo );
		if ( lampD >= lampA.w ) continue;
		float lampWin = 1.0 - pow4( lampD / lampA.w );
		float lampFall = lampB.w > 0.0 ? lampB.w / max( lampD * lampD, 1.0 ) : - lampB.w / max( lampD, 3.0 );   // a lamp by the square, a long strip by the distance
		lampFall /= 1.0 + lampFall / ${LAMP_LIGHT.most.toFixed(1)};
		float lampDown = smoothstep( - 0.02, 0.3, lampTo.y / max( lampD, 1e-3 ) );                             // a fitting shines down
		directLight.color = uLampTint * ( lampFall * lampWin * lampWin * lampDown * lampTake );
		directLight.direction = ( viewMatrix * vec4( lampTo / max( lampD, 1e-3 ), 0.0 ) ).xyz;
		directLight.visible = true;
		vec3 lampGloss = reflectedLight.directSpecular;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		vec3 lampShine = reflectedLight.directSpecular - lampGloss;
		reflectedLight.directSpecular = lampGloss + lampShine / ( 1.0 + max( lampShine.r, max( lampShine.g, lampShine.b ) ) / ${LAMP_LIGHT.glint.toFixed(2)} );
	}
}`;
const HOOK = '#include <lights_fragment_begin>';
// the fragment shader with the lamp term in, or null if this three.js no longer has the lines it hangs on
export function lampShader(fragmentShader) {
  if (!fragmentShader.includes(HOOK) || !fragmentShader.includes('#include <common>')) return null;
  return fragmentShader.replace('#include <common>', `#include <common>${PARS}`).replace(HOOK, `${HOOK}${TERM}`);
}
// does three's own standard shader still have what the term uses?
export const lampShaderFits = () => {
  const lib = THREE.ShaderLib.physical.fragmentShader, begin = THREE.ShaderChunk.lights_fragment_begin, pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  return !!lampShader(lib) && begin.includes('vec3 geometryPosition') && begin.includes('IncidentLight directLight') && begin.includes('geometryClearcoatNormal') &&
    pars.includes('void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight )');
};

// Give one material the term. Its own patch runs first and is left as it was; the program key and the shader text
// change only while a campus is being drawn. The uniforms are always handed over, so whichever program three.js
// compiled last, the table reaches the one that reads it.
function light(material) {
  if (wrapped.has(material)) return;
  wrapped.add(material);
  // campus-palette.js folds finishes whose patch is three's plain one. It remembers what it decided about a material
  // the first time it is asked, so it is asked now, before this patch makes the material look patched.
  palette({ parts: new Map([[material, []]]) });
  const compile = material.onBeforeCompile, ownKey = material.customProgramCacheKey;
  const plainKey = ownKey === THREE.Material.prototype.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    Object.assign(shader.uniforms, UNIFORMS);
    if (!drawing) return;
    const lit = lampShader(shader.fragmentShader);
    if (lit) shader.fragmentShader = lit;
  };
  // three's plain key is the patch function's own text: keep the text it had
  material.customProgramCacheKey = function () { return (plainKey ? compile.toString() : ownKey.call(this)) + (drawing ? KEY : ''); };
}
const takesLight = m => m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.userData.campusGround && !m.userData.campusPaving;

// ---------- the sources ----------
// The lamps campus.js hangs: { p: [x, y, z], spill } as the pools are painted from.
export function lampSources(lamps) {
  const L = LAMP_LIGHT;
  return lamps.map(({ p, spill = 28 }) => {
    const h = Math.max(2, p[1]);
    return { a: [p[0], p[1], p[2]], run: [0, 0, 0], power: L.lux * h * h, reach: Math.min(L.reach[2], Math.max(L.reach[1], L.reach[0] * h, Math.hypot(h, spill / 2) * 1.25)) };
  });
}
// The lit strips of a fixtures mesh (boxes, as campus-architecture.js builds them): each box that is long one way, with
// the boxes that lie end to end joined into one run. Returns [{ a, run, power, reach, length }], power negative (a strip).
export function stripSources(mesh) {
  const L = LAMP_LIGHT.strip, pos = mesh?.geometry?.attributes?.position;
  if (!pos) return [];
  mesh.updateWorldMatrix(true, false);
  // the boxes: vertices that share a place are one, and what is joined by a triangle is one box
  const parent = new Int32Array(pos.count), at = new Map(), v = new THREE.Vector3();
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const world = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); world.set([v.x, v.y, v.z], i * 3);
    const k = `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`;
    if (at.has(k)) parent[i] = at.get(k); else { at.set(k, i); parent[i] = i; }
  }
  const index = mesh.geometry.index, n = index ? index.count : pos.count, corner = i => index ? index.getX(i) : i;
  for (let i = 0; i + 2 < n; i += 3) { const a = find(corner(i)); for (const j of [i + 1, i + 2]) { const b = find(corner(j)); if (a !== b) parent[b] = a; } }
  const boxes = new Map();
  for (let i = 0; i < pos.count; i++) {
    const r = find(i); let b = boxes.get(r); if (!b) boxes.set(r, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], world[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], world[i * 3 + k]); }
  }
  // long boxes, by the line they lie on
  const lines = new Map();
  for (const b of boxes.values()) {
    const sx = b[3] - b[0], sz = b[5] - b[2], axis = sx >= sz ? 0 : 2, long = Math.max(sx, sz), across = axis ? (b[0] + b[3]) / 2 : (b[2] + b[5]) / 2;
    if (long < L.long || Math.min(sx, sz) > long / 4) continue;
    const k = `${axis},${Math.round(b[1] * 20)},${Math.round(across * 4)}`;
    if (!lines.has(k)) lines.set(k, { axis, y: b[1], across, runs: [] });
    lines.get(k).runs.push([b[axis], b[axis + 3]]);
  }
  const out = [];
  for (const { axis, y, across, runs } of lines.values()) {
    runs.sort((p, q) => p[0] - q[0]);
    const joined = [];
    for (const r of runs) { const last = joined[joined.length - 1]; if (last && r[0] - last[1] <= L.gap) last[1] = Math.max(last[1], r[1]); else joined.push([...r]); }
    for (const [s0, s1] of joined) out.push({ a: axis ? [across, y, s0] : [s0, y, across], run: axis ? [0, 0, s1 - s0] : [s1 - s0, 0, 0], power: -L.perMeter, reach: L.reach, length: s1 - s0 });
  }
  return out;
}

// Which lamps are in the table for a camera, and how much of each: the `slots` nearest the point `ahead` of the camera.
// A lamp's share falls to nothing as it becomes the next one out, so none switches on or off.
const _p = new THREE.Vector3(), _d = new THREE.Vector3();
export function lampTable(sources, camera, { slots = SLOTS, ahead = LAMP_LIGHT.ahead, fade = LAMP_LIGHT.fade } = {}) {
  camera.getWorldDirection(_d); _d.y = 0; if (_d.lengthSq() > 1e-6) _d.normalize();
  _p.setFromMatrixPosition(camera.matrixWorld).addScaledVector(_d, ahead);
  const ranked = sources.map(s => {
    // to the nearest point of the source, less its reach: how far the camera's spot is from where its light ends
    const l2 = s.run[0] ** 2 + s.run[1] ** 2 + s.run[2] ** 2, rx = _p.x - s.a[0], ry = _p.y - s.a[1], rz = _p.z - s.a[2];
    const t = l2 > 0 ? Math.min(1, Math.max(0, (rx * s.run[0] + ry * s.run[1] + rz * s.run[2]) / l2)) : 0;
    return { s, d: Math.hypot(rx - s.run[0] * t, ry - s.run[1] * t, rz - s.run[2] * t) - s.reach };
  }).sort((p, q) => p.d - q.d);
  const edge = ranked.length > slots ? ranked[slots].d : Infinity;
  return ranked.slice(0, slots).map(({ s, d }) => ({ s, share: edge === Infinity ? 1 : Math.min(1, Math.max(0, (edge - d) / fade)) }));
}

// The one call campus.js makes, once its lamps are hung and its architecture is in the scene.
//   lamps      the lamp list the pools are painted from
//   fixtures   the material of the lit strips (campus-architecture.js `fixture`): the meshes that wear it are read
/** @param {THREE.Scene} scene @param {{ quality?: any, lamps?: any[], fixtures?: any }} [options] */
export function campusLampLight(scene, { quality = {}, lamps = [], fixtures = null } = {}) {
  const off = { strips: [], sources: [], strength: () => 0, near() {}, setTier() {}, lit: 0 };
  if (quality.mobile || !lampShaderFits()) return off;
  const strips = [];
  if (fixtures) scene.traverse(o => { if (o.isMesh && o.material === fixtures) strips.push(...stripSources(o)); });
  const sources = [...lampSources(lamps), ...strips];
  let near = 0, tierOn = true, strength = 0, ready = false, lit = 0;
  const api = {
    strips, sources,
    strength: () => strength,
    // from the stage, every frame: how near the ground the camera is, 0 to 1 (soft-focus.js nearGroundStrength)
    near(k) { near = Math.min(1, Math.max(0, +k || 0)); strength = tierOn ? near : 0; },
    // the two best render tiers only (render-quality.js TIERS: they are the two with soft focus)
    setTier(tier) { tierOn = !tier || tier.dof !== false; strength = tierOn ? near : 0; },
    get lit() { return lit; },
  };
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function (renderer, s, camera, ...rest) {
    before.call(this, renderer, s, camera, ...rest);
    if (!ready) {
      // the scene is whole now: every lit material in it gets the term before its first program is made
      ready = true;
      const seen = new Set();
      scene.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (takesLight(m)) seen.add(m); });
      for (const m of seen) light(m);
      lit = seen.size;
    }
    drawing = true;
    UNIFORMS.uLampOn.value = strength;
    if (!(strength > 0) || !camera?.isPerspectiveCamera) return;
    const table = lampTable(sources, camera);
    for (let i = 0; i < SLOTS; i++) {
      const e = table[i], A = UNIFORMS.uLampA.value[i], B = UNIFORMS.uLampB.value[i];
      if (!e || !(e.share > 0)) { B.w = 0; continue; }
      A.set(e.s.a[0], e.s.a[1], e.s.a[2], e.s.reach); B.set(e.s.run[0], e.s.run[1], e.s.run[2], e.s.power * e.share);
    }
  };
  scene.onAfterRender = function (...args) { drawing = false; UNIFORMS.uLampOn.value = 0; after.call(this, ...args); };
  scene.userData.campusLampLight = api;
  return api;
}
export const lampUniforms = UNIFORMS;
