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
//
// The level opens with the shaders it always had. The longer ones with the term in took a first-time visitor about a
// second more to compile, in the one frame that opens the level, for a light the opening view does not use. So they are
// made once the camera comes down (below `warm.height`), one or so a frame, compiled by the browser off the main thread while
// the plain ones go on drawing, and each material changes over when its own is ready. Then the light fades up.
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
  warm: { height: 120, frames: 5, fade: 0.6 },   // camera height the shaders start being made under, m, and for how many frames in a row
                               // (a level's first frame is drawn from the last level's camera); seconds the light takes to come up after
  floor: [0.3, 0.6],           // and nothing at all below the first: the bevelled edge of a painted line or a kerb is ground too (they
                               // caught the strips as rows of sparks), and a wall's last hand's breadth is in its own shade
  bounce: 0.14,                // what of the light on the ground beside it comes back onto such a face, so its far side is dark and not black
  kerb: [0.02, 0.1],           // but the upright face of a kerb, a pad or a yard's edge is a wall, only a low one: concrete and yard rock
                               // take the light on such faces from here up. Left out, a kerb in a pool had a face as black as a gap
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
let warming = false;            // true while a shader with the term in is being made ahead of its use
const wrapped = new WeakSet(), warm = new WeakSet();   // materials that have the term; those whose shader with it is ready to draw
const plain = new WeakMap();    // each of those materials' own patch and program key, from before the term
const withTerm = m => warming || (drawing && warm.has(m));
const KEY = '|campus-lamps-1';

const PARS = /* glsl */`
uniform float uLampOn; uniform vec4 uLampA[ ${SLOTS} ]; uniform vec4 uLampB[ ${SLOTS} ]; uniform vec3 uLampTint;`;
const TERM = low => /* glsl */`
if ( uLampOn > 0.0 ) {
	vec3 lampAt = cameraPosition + geometryPosition * mat3( viewMatrix );   // this point in the world
	vec3 lampUp = geometryNormal * mat3( viewMatrix );
	// the ground is lit by the painted pools: flat, low surfaces take nothing here
	float lampTake = uLampOn * ( 1.0 - smoothstep( 0.75, 0.95, lampUp.y ) * ( 1.0 - smoothstep( ${LAMP_LIGHT.low[0].toFixed(2)}, ${LAMP_LIGHT.low[1].toFixed(2)}, lampAt.y ) ) ) *
		${low ? `mix( smoothstep( ${LAMP_LIGHT.kerb[0].toFixed(2)}, ${LAMP_LIGHT.kerb[1].toFixed(2)}, lampAt.y ), ` : ''}smoothstep( ${LAMP_LIGHT.floor[0].toFixed(2)}, ${LAMP_LIGHT.floor[1].toFixed(2)}, lampAt.y )${low ? ', smoothstep( 0.2, 0.6, abs( lampUp.y ) ) )' : ''};
${low ? '	float lampGround = 0.0;\n' : ''}	if ( lampTake > 0.0 ) for ( int i = 0; i < ${SLOTS}; i ++ ) {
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
${low ? '		lampGround += lampFall * lampWin * lampWin * lampDown * max( lampTo.y / max( lampD, 1e-3 ), 0.0 );\n' : ''}		directLight.color = uLampTint * ( lampFall * lampWin * lampWin * lampDown * lampTake );
		directLight.direction = ( viewMatrix * vec4( lampTo / max( lampD, 1e-3 ), 0.0 ) ).xyz;
		directLight.visible = true;
		vec3 lampGloss = reflectedLight.directSpecular;
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		vec3 lampShine = reflectedLight.directSpecular - lampGloss;
		reflectedLight.directSpecular = lampGloss + lampShine / ( 1.0 + max( lampShine.r, max( lampShine.g, lampShine.b ) ) / ${LAMP_LIGHT.glint.toFixed(2)} );
	}
${low ? `	reflectedLight.indirectDiffuse += uLampTint * ( ${LAMP_LIGHT.bounce.toFixed(2)} * lampGround * lampTake * ( 1.0 - smoothstep( 0.2, 0.6, abs( lampUp.y ) ) ) ) * BRDF_Lambert( material.diffuseContribution );
` : ''}}`;
const HOOK = '#include <lights_fragment_begin>';
// the fragment shader with the lamp term in, or null if this three.js no longer has the lines it hangs on.
// low: a paving material's, whose upright faces are lit from the ground up
export function lampShader(fragmentShader, low = false) {
  if (!fragmentShader.includes(HOOK) || !fragmentShader.includes('#include <common>')) return null;
  return fragmentShader.replace('#include <common>', `#include <common>${PARS}`).replace(HOOK, `${HOOK}${TERM(low)}`);
}
// does three's own standard shader still have what the term uses?
export const lampShaderFits = () => {
  const lib = THREE.ShaderLib.physical.fragmentShader, begin = THREE.ShaderChunk.lights_fragment_begin, pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  return !!lampShader(lib) && begin.includes('vec3 geometryPosition') && begin.includes('IncidentLight directLight') && begin.includes('geometryClearcoatNormal') &&
    pars.includes('void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight )');
};

// A material's own patch and program key, without the term: what a copy of it must take. The kit's materials outlive a
// campus, so after a change of chip or size the next campus copies ones that carry the term already; copied with it and
// given it again, the shader declared the term twice, did not compile, and everything of galvanized steel was gone.
/** @returns {{ compile?: any, key?: any }} */
export function ownPatch(material) {
  const has = k => Object.prototype.hasOwnProperty.call(material, k);
  return plain.get(material) ?? { compile: has('onBeforeCompile') ? material.onBeforeCompile : undefined, key: has('customProgramCacheKey') ? material.customProgramCacheKey : undefined };
}
// Give one material the term. Its own patch runs first and is left as it was; the program key and the shader text
// change only while a campus is being drawn. The uniforms are always handed over, so whichever program three.js
// compiled last, the table reaches the one that reads it.
function light(material) {
  if (wrapped.has(material)) return;
  wrapped.add(material); plain.set(material, ownPatch(material));
  // campus-palette.js folds finishes whose patch is three's plain one. It remembers what it decided about a material
  // the first time it is asked, so it is asked now, before this patch makes the material look patched.
  palette({ parts: new Map([[material, []]]) });
  const compile = material.onBeforeCompile, ownKey = material.customProgramCacheKey;
  const plainKey = ownKey === THREE.Material.prototype.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    Object.assign(shader.uniforms, UNIFORMS);
    if (!withTerm(this) || shader.fragmentShader.includes(PARS)) return;   // (a patch copied from a lit material brings the term with it)
    const lit = lampShader(shader.fragmentShader, !!this.userData.campusPaving);
    if (lit) shader.fragmentShader = lit;
  };
  // three's plain key is the patch function's own text: keep the text it had
  material.customProgramCacheKey = function () { return (plainKey ? compile.toString() : ownKey.call(this)) + (withTerm(this) ? KEY : ''); };
}
const takesLight = m => m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.userData.campusGround && m.userData.campusPaving !== 'asphalt';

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

// Make the shaders with the term in, a little each frame, without the picture waiting for one. `step` is called at the
// end of a drawn frame (three's lights, fog and render target are still that frame's, so the shaders made are the ones
// the next frame would ask for) and returns true when every material has changed over.
const now = () => performance.now();
function warmer(scene, materials) {
  const jobs = [], waiting = new Map(), seen = new Set(), drawn = new Set();
  const look = (o, seen) => { seen &&= o.visible; if (o.isMesh && (seen || o.userData.vehicleLevel === 'near')) of(o); for (const child of o.children) look(child, seen); };   // a car's too, though none is near yet
  const of = o => {
    const a = o.geometry.attributes, kind = `${!!o.isInstancedMesh},${!!o.instanceColor},${a.color?.itemSize},${!!a.tangent},${!!o.geometry.morphAttributes.position}`;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!materials.has(m)) continue;
      drawn.add(m);
      const k = `${m.uuid},${kind}`; if (!warm.has(m) && !seen.has(k)) { seen.add(k); jobs.push({ of: o, material: m }); }
    }
  };
  look(scene, true);
  for (const m of materials) if (!drawn.has(m)) warm.add(m);   // on nothing in the picture: made when it is first drawn, as any shader is
  return function step(renderer, camera) {
    if (jobs.length) {
      const made = new Set(), count = renderer.info.programs.length, end = now() + 2;
      warming = true;
      try {
        // compile() asks its first argument only for its objects: these, until one new shader has been sent off
        renderer.compile({ traverseVisible() {}, traverse(each) {
          do { const { of, material } = jobs.shift(), all = of.material; made.add(material); of.material = material; try { each(of); } finally { of.material = all; } }
          while (jobs.length && renderer.info.programs.length === count && now() < end);
        } }, camera, scene);
      } finally { warming = false; }
      for (const m of made) { m.needsUpdate = true; waiting.set(m, true); }   // back to the plain one, which three.js kept
    }
    const until = now() + 2;
    for (const m of waiting.keys()) {
      if (jobs.some(j => j.material === m)) continue;
      const own = [...(renderer.properties.get(m).programs?.values() ?? [])].filter(p => p.cacheKey.includes(KEY));
      if (!own.every(p => p.isReady())) continue;
      for (const p of own) p.getUniforms();
      waiting.delete(m); warm.add(m); m.needsUpdate = true;
      if (now() > until) break;                    // the rest next frame
    }
    return !jobs.length && !waiting.size;
  };
}

// The one call campus.js makes, once its lamps are hung and its architecture is in the scene.
//   lamps      the lamp list the pools are painted from
//   fixtures   the material of the lit strips (campus-architecture.js `fixture`): the meshes that wear it are read
//   slots      lit strips that are part of a Blender model and so are not read: { a, run, wide }, wide: beside a car park strip
/** @param {THREE.Scene} scene @param {{ quality?: any, lamps?: any[], fixtures?: any, slots?: any[] }} [options] */
export function campusLampLight(scene, { quality = {}, lamps = [], fixtures = null, slots = [] } = {}) {
  const off = { strips: [], sources: [], strength: () => 0, near() {}, setTier() {}, lit: 0 };
  if (quality.mobile || !lampShaderFits()) return off;
  const strips = [];
  if (fixtures) scene.traverse(o => { if (o.isMesh && o.material === fixtures) strips.push(...stripSources(o)); });
  for (const { a, run, wide } of slots) strips.push({ a, run, wide, power: -LAMP_LIGHT.strip.perMeter * wide, reach: LAMP_LIGHT.strip.reach * wide, length: Math.hypot(...run) });
  const sources = [...lampSources(lamps), ...strips];
  let near = 0, tierOn = true, strength = 0, ready = false, lit = 0, step = null, low = 0, shown = 0, lastDrawn = 0;
  const seen = new Set();
  const api = {
    strips, sources,
    strength: () => strength,
    // from the stage, every frame: how near the ground the camera is, 0 to 1 (soft-focus.js nearGroundStrength)
    near(k) { near = Math.min(1, Math.max(0, +k || 0)); strength = tierOn ? near : 0; },
    // the two best render tiers only (render-quality.js TIERS: they are the two with soft focus)
    setTier(tier) { tierOn = !tier || tier.dof !== false; strength = tierOn ? near : 0; },
    get lit() { return lit; },
    get shown() { return shown; },                 // 0 until the shaders are ready, then up to 1
  };
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function (renderer, s, camera, ...rest) {
    before.call(this, renderer, s, camera, ...rest);
    if (!ready) {
      // the scene is whole now: every lit material in it gets the term before its first program is made
      // (not the catalog's trees: they are drawn at tier 3 and below alone, where there is no lamp light)
      ready = true;
      scene.traverse(o => { if (o.isMesh && o.userData.treeLevel !== 'cat') for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (takesLight(m)) seen.add(m); });
      for (const m of seen) light(m);
      lit = seen.size;
    }
    drawing = true;
    if (step === true && shown < 1) { const t = now(); shown = strength > 0 ? Math.min(1, shown + Math.min(.1, (t - lastDrawn) / 1000) / LAMP_LIGHT.warm.fade) : 1; lastDrawn = t; }
    UNIFORMS.uLampOn.value = strength * shown;
    if (!(strength * shown > 0) || !camera?.isPerspectiveCamera) return;
    const table = lampTable(sources, camera);
    for (let i = 0; i < SLOTS; i++) {
      const e = table[i], A = UNIFORMS.uLampA.value[i], B = UNIFORMS.uLampB.value[i];
      if (!e || !(e.share > 0)) { B.w = 0; continue; }
      A.set(e.s.a[0], e.s.a[1], e.s.a[2], e.s.reach); B.set(e.s.run[0], e.s.run[1], e.s.run[2], e.s.power * e.share);
    }
  };
  scene.onAfterRender = function (renderer, s, camera, ...rest) {
    drawing = false; UNIFORMS.uLampOn.value = 0;
    after.call(this, renderer, s, camera, ...rest);
    if (step === true || !tierOn || !camera?.isPerspectiveCamera || scene.overrideMaterial || !renderer?.compile) return;
    low = camera.matrixWorld.elements[13] > LAMP_LIGHT.warm.height ? 0 : low + 1;
    if (!step && low < LAMP_LIGHT.warm.frames) return;
    step ??= warmer(scene, seen);
    if (step(renderer, camera)) { step = true; lastDrawn = now(); }
  };
  scene.userData.campusLampLight = api;
  return api;
}
export const lampUniforms = UNIFORMS;
