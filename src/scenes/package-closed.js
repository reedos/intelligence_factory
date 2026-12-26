// The GPU package as it ships (12/26/2026, close-up findings L5.1, L5.5, L5.6): one black mirror. The dies and the memory
// end in one plane, ground and polished, dark mold fills what is between them, and a single clean reflection runs across the lot
// (ServeTheHome's photo of Blackwell and H100 in hand, GTC 2024). Bare silicon mirrors about a third of the light at every angle,
// so it is as bright as what it mirrors: black in a dark room, white where a lamp stands in it. Here it mirrors a room of its own
// (app/stage.js 'mirror': near dark, with a few leaning soft lights round it), followed from the point itself to a sphere round
// the package, as near-reflections.js does, so the light crosses the surface and slides over it as the view goes round.
//
// Taken apart, every part wears its own explaining finish. `shut` runs from 0 (open) to 1 (closed) and mixes the two in the shader:
// one program, no swap, so the change is as smooth as the move.
import * as THREE from 'three';

export const MIRROR_ROOM = { radius: 17, center: [0, .6, 0] };
// closed looks: base colour (the share of light it mirrors, for the metal-like silicon), roughness, metalness
export const SILICON_CLOSED = { color: [.30, .315, .335], roughness: .05, metalness: 1 };
// `field`: the mold between the dies and the stacks is ground and polished with them and mirrors as they do; only its border round them is matt
export const MOLD_CLOSED = { color: [.034, .035, .037], roughness: .42, metalness: 0, field: true };
const BETWEEN = .8;   // the ground mold mirrors a little less than the silicon beside it
export const MOLD_BETWEEN = { color: SILICON_CLOSED.color.map(v => v * BETWEEN), roughness: SILICON_CLOSED.roughness + .03, metalness: 1 };

/** One set of uniforms for every surface of one package. */
export const mirrorState = ({ shut = 0, glow = 1, room = MIRROR_ROOM } = {}) => ({ map: { value: null }, shut: { value: shut }, gain: { value: 1 }, glow: { value: glow }, room: { value: new THREE.Vector4(...room.center, room.radius) }, field: { value: new THREE.Vector2() } });

/** Gives a material its closed look beside its own. `state`: mirrorState(), shared; `look`: one of the above. */
export function mirrorSkin(material, state, look) {
  if (material.userData.mirrorSkin) return;
  material.userData.mirrorSkin = true;
  const own = Object.hasOwn(material, 'onBeforeCompile') ? material.onBeforeCompile : null, ownKey = own ? material.customProgramCacheKey() : material.type;
  const uniforms = { uMirrorMap: state.map, uShut: state.shut, uMirrorGain: state.gain, uShutGlow: state.glow, uMirrorRoom: state.room, uMirrorField: state.field,
    uShutColor: { value: new THREE.Color(...look.color) }, uShutFinish: { value: new THREE.Vector2(look.roughness, look.metalness) } };
  material.onBeforeCompile = (shader, renderer) => {
    own?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMirrorAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMirrorAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vMirrorAt; uniform sampler2D uMirrorMap; uniform float uShut, uMirrorGain, uShutGlow; uniform vec4 uMirrorRoom; uniform vec2 uMirrorField; uniform vec3 uShutColor; uniform vec2 uShutFinish;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  vec3 shutColor = uShutColor; vec2 shutFinish = uShutFinish;
  ${look.field ? `{ vec2 inside = step(abs(vMirrorAt.xz - uMirrorRoom.xz), uMirrorField); float field = inside.x * inside.y;
    shutColor = mix(shutColor, vec3(${MOLD_BETWEEN.color.map(v => v.toFixed(4)).join(', ')}), field); shutFinish = mix(shutFinish, vec2(${MOLD_BETWEEN.roughness.toFixed(3)}, 1.0), field); }` : ''}
  diffuseColor.rgb = mix(diffuseColor.rgb, shutColor, uShut); roughnessFactor = mix(roughnessFactor, shutFinish.x, uShut); metalnessFactor = mix(metalnessFactor, shutFinish.y, uShut);
  totalEmissiveRadiance *= mix(1.0, uShutGlow, uShut);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoat *= 1.0 - uShut;
  #endif`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
  #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  if (uShut > 0.0) {
    vec3 mirrorRay = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    vec3 mirrorFrom = vMirrorAt - uMirrorRoom.xyz; float mirrorB = dot(mirrorFrom, mirrorRay);
    mirrorRay = normalize(mirrorFrom + mirrorRay * (sqrt(max(0.0, mirrorB * mirrorB - dot(mirrorFrom, mirrorFrom) + uMirrorRoom.w * uMirrorRoom.w)) - mirrorB));
    radiance = mix(radiance, textureCubeUV(uMirrorMap, mirrorRay, material.roughness).rgb * uMirrorGain, uShut);
    iblIrradiance *= 1.0 - 0.8 * uShut;
  }
  #endif`)
      // the hard lights' own highlight on a mirror this smooth is a white-hot point: closed, the room's own lamps are the reflection
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directSpecular *= 1.0 - uShut;`);
  };
  material.customProgramCacheKey = () => `${ownKey}|mirror${look.field ? '|field' : ''}`;
  material.needsUpdate = true;
}

// The packages a tray carries are always closed: their silicon and the mold between it mirror the same room. Each kind of package has
// one room, round the middle of all of its kind, so the light falls a little differently on every one.
const TRAY_LOOKS = [[/^GPU die silicon backside|^HBM molded top/, SILICON_CLOSED, 'gpu'], [/^Package mold, between the dies/, MOLD_BETWEEN, 'gpu'], [/^Vera die silicon/, SILICON_CLOSED, 'cpu']];
/** @param {THREE.Object3D} root @param {THREE.Texture} map the 'mirror' environment @param {{ radius: number, glow?: number }} options the room's radius in the level's units */
export function polishPackages(root, map, { radius, glow }) {
  const kinds = {}, box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) {
    const [, look, kind] = TRAY_LOOKS.find(([name]) => name.test(m.name)) || []; if (!look) continue;
    const k = kinds[kind] ||= { box: new THREE.Box3(), made: [] }; k.box.union(box.setFromObject(o)); k.made.push([m, look]); } });
  for (const { box: all, made } of Object.values(kinds)) {
    const state = mirrorState({ shut: 1, glow, room: { radius, center: all.getCenter(new THREE.Vector3()).toArray() } }); state.map.value = map;
    for (const [m, look] of made) mirrorSkin(m, state, look);
  }
}
