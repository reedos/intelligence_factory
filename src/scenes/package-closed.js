// The GPU package as it ships (12/26/2026, close-up findings L5.1, L5.5, L5.6): one black mirror. The dies and the memory
// end in one plane, ground and polished, dark mold fills what is between them, and a single soft reflection runs across the lot
// (ServeTheHome's photo of Blackwell and H100 in hand, GTC 2024). Bare silicon mirrors about a third of the light at every angle,
// so it is as bright as what it mirrors: black in a dark room, white where a lamp stands in it. Here it mirrors a room of its own
// (app/stage.js 'mirror': near dark, with a few leaning soft lights round it), followed from the point itself to a sphere round
// the package, as near-reflections.js does, so the light crosses the surface and slides over it as the view goes round.
//
// Taken apart, every part wears its own explaining finish. `shut` runs from 0 (open) to 1 (closed) and mixes the two in the shader:
// one program, no swap, so the change is as smooth as the move.
//
// A polished package on a turntable goes black wherever no lamp stands in its mirror angle, so the room turns with the view (12/26/2026,
// second review): `follow` keeps one of its lights where the eye looks on the package, whatever the angle, the height or the part, and lets
// it swing a little to and fro as the view goes round, so it slides over the surface as a reflection does.
import * as THREE from 'three';

export const MIRROR_ROOM = { radius: 17, center: [0, .6, 0] };
// closed looks: base colour (the share of light it mirrors, for the metal-like silicon), roughness, metalness
export const SILICON_CLOSED = { color: [.30, .315, .335], roughness: .05, metalness: 1, ground: true };
// `field`: the mold between the dies and the stacks is ground and polished with them and mirrors as they do; only its border round them is matt
export const MOLD_CLOSED = { color: [.034, .035, .037], roughness: .42, metalness: 0, field: true };
export const INTERPOSER_CLOSED = { color: [.02, .021, .023], roughness: .6, metalness: 0 };   // what is left of its edge to see under the mold
const BETWEEN = .94;   // the ground mold mirrors a little less than the silicon beside it
export const MOLD_BETWEEN = { color: SILICON_CLOSED.color.map(v => v * BETWEEN), roughness: SILICON_CLOSED.roughness + .02, metalness: 1, ground: true };
export const MIRROR_LIGHT = { at: .73, lean: 1.9 };   // one of the room's lights: its angle round from the front, and how it leans (app/stage.js 'mirror')
const HIGHLIGHT = .3;   // the most a hard light adds to an open die, linear
const SWING = .13, DIE_TURN = .09;   // DIE_TURN: how far apart (radians) the light may stand on two dies

/** One set of uniforms for every surface of one package. */
// `turn`: how far the room is turned (follow). `haze`: an even light over the whole room, for the layers that draw on the silicon.
// `between`: how the mold between dies and stacks compares with its own closed look.
export const mirrorState = ({ shut = 0, glow = 1, room = MIRROR_ROOM } = {}) => ({ map: { value: null }, shut: { value: shut }, gain: { value: 1 }, glow: { value: glow }, turn: { value: 0 }, haze: { value: 0 }, between: { value: 1 }, room: { value: new THREE.Vector4(...room.center, room.radius) }, field: { value: new THREE.Vector2() } });

const gaze = { eye: new THREE.Vector3(), way: new THREE.Vector3(), at: new THREE.Vector3() };
/**
 * Turns the room so that its light at MIRROR_LIGHT stands where the eye looks on the package.
 * @param {ReturnType<typeof mirrorState>} state @param {THREE.Camera} camera @param {number} y the polished surface's height
 * @param {[number, number, number, number]} reach the part of the surface it may be looked at: x0, z0, x1, z1
 */
export function followView(state, camera, y, [x0, z0, x1, z1], swing = SWING) {
  const { eye, way, at } = gaze, { x: cx, y: cy, z: cz, w: radius } = state.room.value, clamp = THREE.MathUtils.clamp;
  eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(way);
  if (eye.y <= y + 1e-4) return;
  const far = way.y < -.02 ? (eye.y - y) / -way.y : 50 * (eye.y - y);
  at.set(clamp(eye.x + way.x * far, x0, x1), y, clamp(eye.z + way.z * far, z0, z1));
  way.copy(at).sub(eye).normalize(); way.y = -way.y;              // the mirrored ray, and where it meets the room
  at.x -= cx; at.y -= cy; at.z -= cz;
  const b = at.dot(way), far2 = Math.sqrt(Math.max(0, b * b - at.lengthSq() + radius * radius)) - b;
  way.multiplyScalar(far2).add(at).normalize();
  const round = Math.atan2(way.x, way.z);
  state.turn.value = MIRROR_LIGHT.at + swing * Math.sin(2 * round) - way.y * MIRROR_LIGHT.lean - round;
}

// Dies are set down one by one: each sits a hair differently and takes the light a little apart from its neighbors (12/27/2026). Every solid
// of a ground part gets one number from -1 to 1, by where its middle is, so a die and the stack beside it keep theirs; the mold between has none.
/** Writes `mirrorDie` into a mesh's geometry. @param {THREE.Mesh} mesh */
export function markDies(mesh) {
  const g = mesh.geometry, pos = g.attributes.position; if (!pos || g.attributes.mirrorDie) return;
  const up = [], id = new Int32Array(pos.count), same = new Map(), n = g.index ? g.index.count : pos.count, at = k => g.index ? g.index.getX(k) : k;
  const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  g.computeBoundingSphere(); const fine = 1e4 / (g.boundingSphere.radius || 1);
  for (let i = 0; i < pos.count; i++) { const k = `${Math.round(pos.getX(i) * fine)},${Math.round(pos.getY(i) * fine)},${Math.round(pos.getZ(i) * fine)}`; let q = same.get(k); if (q === undefined) { same.set(k, q = up.length); up.push(q); } id[i] = q; }
  for (let t = 0; t + 2 < n; t += 3) for (const k of [1, 2]) up[top(id[at(t + k)])] = top(id[at(t)]);
  const box = new Map(), val = new Map(), out = new Float32Array(pos.count), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { const r = top(id[i]); v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); (box.get(r) || box.set(r, new THREE.Box3()).get(r)).expandByPoint(v); }
  for (const [r, b] of box) { b.getCenter(v); const h = Math.sin(Math.round(v.x * 50) * 12.9898 + Math.round(v.z * 50) * 78.233) * 43758.5453; val.set(r, (h - Math.floor(h)) * 2 - 1); }
  for (let i = 0; i < pos.count; i++) out[i] = val.get(top(id[i]));
  g.setAttribute('mirrorDie', new THREE.BufferAttribute(out, 1));
}

/** Gives a material its closed look beside its own. `state`: mirrorState(), shared; `look`: one of the above. */
export function mirrorSkin(material, state, look) {
  if (material.userData.mirrorSkin) return;
  material.userData.mirrorSkin = true;
  const own = Object.hasOwn(material, 'onBeforeCompile') ? material.onBeforeCompile : null, ownKey = own ? material.customProgramCacheKey() : material.type;
  const uniforms = { uMirrorMap: state.map, uShut: state.shut, uMirrorGain: state.gain, uShutGlow: state.glow, uMirrorRoom: state.room, uMirrorField: state.field, uMirrorTurn: state.turn, uMirrorHaze: state.haze, uMirrorBetween: state.between,
    uShutColor: { value: new THREE.Color(...look.color) }, uShutFinish: { value: new THREE.Vector2(look.roughness, look.metalness) } };
  material.onBeforeCompile = (shader, renderer) => {
    own?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float mirrorDie; varying vec3 vMirrorAt; varying float vMirrorDie;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMirrorAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirrorDie = mirrorDie;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMirrorAt; varying float vMirrorDie; uniform sampler2D uMirrorMap; uniform float uShut, uMirrorGain, uShutGlow, uMirrorTurn, uMirrorHaze, uMirrorBetween; uniform vec4 uMirrorRoom; uniform vec2 uMirrorField; uniform vec3 uShutColor; uniform vec2 uShutFinish;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  vec3 shutColor = uShutColor; vec2 shutFinish = uShutFinish;
  float mirrorFlat = ${look.ground ? '1.0' : '0.0'};
  ${look.field ? `{ vec2 inside = step(abs(vMirrorAt.xz - uMirrorRoom.xz), uMirrorField); float field = inside.x * inside.y; mirrorFlat = field;
    shutColor = mix(shutColor, vec3(${MOLD_BETWEEN.color.map(v => v.toFixed(4)).join(', ')}) * uMirrorBetween, field); shutFinish = mix(shutFinish, vec2(${MOLD_BETWEEN.roughness.toFixed(3)}, 1.0), field); }` : ''}
  diffuseColor.rgb = mix(diffuseColor.rgb, shutColor, uShut); roughnessFactor = mix(roughnessFactor, shutFinish.x, uShut); metalnessFactor = mix(metalnessFactor, shutFinish.y, uShut);
  totalEmissiveRadiance *= mix(1.0, uShutGlow, uShut);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoat *= 1.0 - uShut;
  #endif`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  if (uShut > 0.0) {
    // ground flat: what shows of the edges of a die or a stack mirrors what its top does, so no part has a rim of its own
    vec3 mirrorUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    geometryNormal = normalize(mix(geometryNormal, mirrorUp, uShut * mirrorFlat * step(-0.3, dot(geometryNormal, mirrorUp))));
    vec3 mirrorRay = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    vec3 mirrorFrom = vMirrorAt - uMirrorRoom.xyz; float mirrorB = dot(mirrorFrom, mirrorRay);
    mirrorRay = normalize(mirrorFrom + mirrorRay * (sqrt(max(0.0, mirrorB * mirrorB - dot(mirrorFrom, mirrorFrom) + uMirrorRoom.w * uMirrorRoom.w)) - mirrorB));
    float mirrorTurn = uMirrorTurn + ${DIE_TURN} * vMirrorDie, mirrorCos = cos(mirrorTurn), mirrorSin = sin(mirrorTurn);
    mirrorRay.xz = vec2(mirrorRay.x * mirrorCos + mirrorRay.z * mirrorSin, mirrorRay.z * mirrorCos - mirrorRay.x * mirrorSin);
    radiance = mix(radiance, textureCubeUV(uMirrorMap, mirrorRay, material.roughness).rgb * uMirrorGain * (1.0 + 0.12 * vMirrorDie) + uMirrorHaze, uShut);
    iblIrradiance *= 1.0 - 0.8 * uShut;
  }
  #endif`)
      // the hard lights' own highlight on a mirror this smooth is a white-hot point: closed, the room's own lamps are the reflection
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directSpecular *= 1.0 - uShut;
  // open, the same lamps on a polished die still whitened a whole area of it at some angles: it keeps its highlight and its hue, but
  // rolls off below white, so what lies on the die stays readable (12/27/2026)
  reflectedLight.directSpecular /= 1.0 + max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b)) / ${HIGHLIGHT.toFixed(2)};
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect /= 1.0 + max(clearcoatSpecularDirect.r, max(clearcoatSpecularDirect.g, clearcoatSpecularDirect.b)) / ${HIGHLIGHT.toFixed(2)};
  #endif`);
  };
  material.customProgramCacheKey = () => `${ownKey}|mirror${look.field ? '|field' : look.ground ? '|ground' : ''}`;
  material.needsUpdate = true;
}

// The packages a tray carries are always closed: their silicon and the mold between it mirror the same room. Each kind of package has
// one room, round the middle of all of its kind, so the light falls a little differently on every one.
const TRAY_LOOKS = [[/^GPU die silicon backside|^HBM molded top/, SILICON_CLOSED, 'gpu'], [/^Package mold, between the dies/, MOLD_BETWEEN, 'gpu'], [/^Vera die silicon/, SILICON_CLOSED, 'cpu']];
/** Returns follow(camera): call it before each frame. @param {THREE.Object3D} root @param {THREE.Texture} map the 'mirror' environment @param {{ radius: number, glow?: number }} options the room's radius in the level's units */
export function polishPackages(root, map, { radius, glow }) {
  const kinds = {}, rooms = [], box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) {
    if (/^Package mold/.test(m.name)) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 8 });   // it ends a hair under the silicon: the silicon wins
    const [, look, kind] = TRAY_LOOKS.find(([name]) => name.test(m.name)) || []; if (!look) continue;
    const k = kinds[kind] ||= { box: new THREE.Box3(), made: [] }; k.box.union(box.setFromObject(o)); k.made.push([m, look]); if (look !== MOLD_BETWEEN) markDies(o); } });
  for (const { box: all, made } of Object.values(kinds)) {
    const state = mirrorState({ shut: 1, glow, room: { radius, center: all.getCenter(new THREE.Vector3()).toArray() } }); state.map.value = map;
    for (const [m, look] of made) mirrorSkin(m, state, look);
    rooms.push([state, all.max.y, [all.min.x, all.min.z, all.max.x, all.max.z]]);
  }
  return camera => { for (const [state, y, reach] of rooms) followView(state, camera, y, reach); };
}
