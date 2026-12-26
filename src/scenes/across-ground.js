// The Scale across ground: a night view from orbit over real land (12/12/2026, Reed: the site's map did not resemble
// the Unreal build's). The pictures are baked by tools/across-ground.py from the Unreal build's ground textures, in this
// level's own map frame (Albers km, x east, z south), so the campuses, plants and lines sit where they did:
//   ground-col   the land and sea at night: Blue Marble colour, moonlit relief, the coast's glow (LIFT times brighter)
//   ground-emit  R town and city lights (VIIRS, square root of their energy), G transmission lines of 220 kV and up,
//                B state and national borders
//   far-col      the same night picture out to the horizon
// The material is the Unreal ground's (if_unreal_59 Tools/geo/ue_across_ground.py BASE and EMIT) in three's terms: the
// states' carbon colours tint the land from far off and fade close in, where half-mile fields with section roads appear
// and each town's glow breaks into points of light.
import * as THREE from 'three';
import META from './across-ground.json';

export const GROUND = { inner: META.inner, far: META.far, rect: META.rect, lift: META.lift };
// the night sea as drawn (tools/across-ground.py WATER): the plane past the far ground carries it to the horizon
export const SEA = [0.0025, 0.0040, 0.0120];
// one site km is 1 m in the Unreal build, so its distances and cell sizes carry over divided by 100
export const LOOK = {
  lights: { color: [1.0, 0.62, 0.30], gain: 1.7, roll: 1.1 },   // roll: how soon a dense city's centre stops getting brighter
  carbon: { amt: 0.4, level: 0.07, glow: 0.016, near: 150, far: 600 },
  fields: { cell: 0.8, road: 0.02, near: 120, far: 600 },
  specks: { cell: 0.7, sharp: 20, gain: 4.5, near: 150, far: 700 },
  districts: { cell: 2.7, sharp: 9, gain: 2.6, amt: 0.8 },   // farther off: a city as a web of brighter and darker districts
};
// the layer sets how far the real grid stands out: it is the Power layer's subject, context in the other two
export const LINE_BY_MODE = { power: 1, data: 0.35, heat: 0.35 };
// the states' carbon tint shows where their "XX nnn g/kWh" tags do: the Power layer, and the Heat layer, which keeps the
// grid for reference. The Data layer has neither tag nor legend entry, and unexplained colour reads as data.
export const CARBON_BY_MODE = { power: 1, data: 0, heat: 1 };

const cache = new Map();
const url = file => `${import.meta.env?.BASE_URL || '/'}textures/across/${file}.webp?v=1`;
function picture(file, srgb) {
  const t = new THREE.Texture();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
  t.userData.ready = new Promise(resolve => {
    if (typeof document === 'undefined') { resolve(false); return; }          // a unit test: no pictures, the shader still builds
    try {
      new THREE.ImageLoader().load(url(file), image => { t.image = image; t.needsUpdate = true; resolve(true); }, undefined, () => resolve(false));
    } catch { resolve(false); }
  });
  return t;
}
function pictures(mobile) {
  const tag = mobile ? '-s' : '';
  if (!cache.has(tag)) cache.set(tag, { col: picture(`ground-col${tag}`, true), emit: picture(`ground-emit${tag}`, false), far: picture(`far-col${tag}`, true) });
  return cache.get(tag);
}
// before the level is built, so its first frame has the ground; a picture that fails to load leaves that part dark
export function preloadAcrossGround(mobile = false) {
  const p = pictures(mobile);
  return Promise.all([p.col, p.emit, p.far].map(t => t.userData.ready));
}

const VERTEX = /* glsl */`
  vGroundPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;
const FRAGMENT = /* glsl */`
  {
    float gD = distance(cameraPosition, vGroundPos);
    vec3 gC = diffuseColor.rgb;
    // the sea, lakes and rivers are one flat colour in the picture: bluer than any land
    float gWater = smoothstep(2.6, 4.0, gC.b / max(gC.r, 1e-5));
    // the states' grid carbon: a tint from far off that fades close in
    vec4 gCarbon = texture2D(uCarbon, vMapUv);
    float gFade = clamp((gD - uCarbonK.x) / max(1.0, uCarbonK.y - uCarbonK.x), 0.0, 1.0);
    gC = mix(gC, gCarbon.rgb * uCarbonLook.y, gCarbon.a * uCarbonLook.x * gFade);
    // close range: farm fields at their real size (half-mile fields, section roads every mile), on land only
    vec2 gP = vGroundPos.xz / uField.x;
    float gFine = 1.0 - smoothstep(0.3, 0.8, max(fwidth(gP.x), fwidth(gP.y)));      // gone before a field is under a pixel
    float gNear = clamp((uField.w - gD) / max(1.0, uField.w - uField.z), 0.0, 1.0) * (1.0 - gWater) * gFine;
    if (gNear > 0.001) {
      uvec2 q = uvec2(ivec2(floor(gP)) + 1000000);
      uint h = (q.x * 73856093u) ^ (q.y * 19349663u);
      h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15;
      float r1 = float(h & 0xffffu) / 65535.0, r2 = float(h >> 16) / 65535.0;
      vec3 crop = mix(vec3(0.9, 1.05, 0.85), vec3(1.15, 1.0, 0.8), r2) * mix(0.7, 1.3, r1);
      vec2 fr = fract(vGroundPos.xz / (uField.x * 2.0));
      vec2 e2 = min(fr, 1.0 - fr) * uField.x * 2.0;
      float road = 1.0 - clamp(min(e2.x, e2.y) / max(0.001, uField.y), 0.0, 1.0);
      gC = mix(gC, gC * crop * mix(1.0, 0.55, road), gNear);
    }
    // what glows: towns, the transmission grid, borders, the carbon tint
    vec3 gE = texture2D(uEmit, vMapUv).rgb;
    float lit = gE.r * gE.r; lit *= uLights.a / (1.0 + uLightRoll * lit);      // bright centres keep their streets
    vec2 sP = vGroundPos.xz / uSpeck.x;
    float sK = clamp((uSpeckK.y - gD) / max(1.0, uSpeckK.y - uSpeckK.x), 0.0, 1.0) * (1.0 - smoothstep(0.45, 1.0, max(fwidth(sP.x), fwidth(sP.y))));
    // from orbit the streets are under a pixel, and a dense city's picture is one flat bright patch: broken into districts
    vec2 dP = vGroundPos.xz / uDistrict.x;
    float dK = uDistrict.w * (1.0 - sK) * (1.0 - smoothstep(0.4, 1.0, max(fwidth(dP.x), fwidth(dP.y)))) * smoothstep(0.12, 0.6, gE.r);
    if (dK > 0.001) {
      vec2 ip = floor(dP), fp = dP - ip;
      float acc = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        uvec2 q = uvec2(ivec2(ip) + ivec2(i, j) + 1000000);
        uint h = (q.x * 73856093u) ^ (q.y * 19349663u);
        h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15;
        vec2 o = vec2(float(h & 0xffffu), float(h >> 16)) / 65535.0;
        vec2 d = vec2(float(i), float(j)) + o - fp;
        float b = fract(o.x * 7.31 + o.y * 3.17);
        acc += b * b * exp(-dot(d, d) * uDistrict.y);
      }
      lit *= mix(1.0, 0.25 + acc * uDistrict.z, dK);
    }
    if (sK > 0.001 && lit > 0.0) {                 // close range: the glow breaks into points, one jittered point a cell
      vec2 ip = floor(sP), fp = sP - ip;
      float acc = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        uvec2 q = uvec2(ivec2(ip) + ivec2(i, j) + 1000000);
        uint h = (q.x * 73856093u) ^ (q.y * 19349663u);
        h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15;
        vec2 o = vec2(float(h & 0xffffu), float(h >> 16)) / 65535.0;
        vec2 d = vec2(float(i), float(j)) + o - fp;
        float b = fract(o.x * 7.31 + o.y * 3.17);
        acc += b * b * exp(-dot(d, d) * uSpeck.y);
      }
      lit *= mix(1.0, acc * uSpeck.z, sK);
    }
    float gLineFade = clamp((gD - uLineK.x) / max(1.0, uLineK.y - uLineK.x), 0.0, 1.0);
    vec3 e = uLights.rgb * lit;
    e += uLines.rgb * gE.g * uLines.a * mix(uLineK.z, 1.0, gLineFade);
    e += uBorders.rgb * gE.b * uBorders.a * mix(uLineK.w, 1.0, gFade);
    e += gCarbon.rgb * gCarbon.a * uCarbonLook.z * gFade;
    diffuseColor.rgb = gC + e;
  }
`;

// `unit()` is a 1 x 1 km sheet in the map's plane, UV v = 1 at its north edge (the level's Blender surface, or a plain
// plane in a unit test); `carbon` is a picture of the states' carbon colours over the inner ground, alpha where a state
// is shaded
export function acrossGround({ mobile = false, unit, carbon }) {
  const p = pictures(mobile), L = LOOK;
  const night = new THREE.Color().setRGB(1 / GROUND.lift, 1 / GROUND.lift, 1 / GROUND.lift, THREE.LinearSRGBColorSpace);
  const uniforms = {
    uEmit: { value: p.emit }, uCarbon: { value: carbon },
    uLights: { value: new THREE.Vector4(...L.lights.color, L.lights.gain) },
    uLightRoll: { value: L.lights.roll },
    uCarbonLook: { value: new THREE.Vector3(L.carbon.amt, L.carbon.level, L.carbon.glow) },
    uCarbonK: { value: new THREE.Vector2(L.carbon.near, L.carbon.far) },
    uField: { value: new THREE.Vector4(L.fields.cell, L.fields.road, L.fields.near, L.fields.far) },
    uSpeck: { value: new THREE.Vector3(L.specks.cell, L.specks.sharp, L.specks.gain) },
    uDistrict: { value: new THREE.Vector4(L.districts.cell, L.districts.sharp, L.districts.gain, L.districts.amt) },
    uSpeckK: { value: new THREE.Vector2(L.specks.near, L.specks.far) },
  };
  const material = new THREE.MeshBasicMaterial({ map: p.col, color: night });
  material.name = 'Scale across night ground';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGroundPos;
        uniform sampler2D uEmit; uniform sampler2D uCarbon;
        uniform vec4 uLights; uniform float uLightRoll;
        uniform vec3 uCarbonLook; uniform vec2 uCarbonK; uniform vec4 uField; uniform vec3 uSpeck; uniform vec2 uSpeckK; uniform vec4 uDistrict;`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAGMENT}`);
  };
  material.customProgramCacheKey = () => 'across-night-ground-1';

  const sheet = (ext, mat, y, name) => {
    const m = new THREE.Mesh(unit(), mat);
    m.scale.set(ext[1] - ext[0], 1, ext[3] - ext[2]);
    m.position.set((ext[0] + ext[1]) / 2, y, (ext[2] + ext[3]) / 2);
    m.name = name; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  };
  // three sheets, the nearer always in front: at the horizon a depth step is hundreds of metres, so the two under
  // the inner ground are pushed back in depth as well as set lower
  const back = (mat, units) => Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: units });
  const inner = sheet(GROUND.inner, material, 0, 'Scale across ground');
  const far = sheet(GROUND.far, back(new THREE.MeshBasicMaterial({ map: p.far, color: night }), 40), -0.4, 'Scale across far ground');
  const R = 60000;
  const sea = sheet([-R, R, -R, R], back(new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...SEA, THREE.LinearSRGBColorSpace) }), 80), -0.5, 'Scale across sea');
  const group = new THREE.Group(); group.name = 'Scale across ground'; group.add(sea, far, inner);
  let lineK = null, carbonK = null;
  const ease = (now, goal, dt) => now == null ? goal : now + (goal - now) * Math.min(1, dt * 4);
  return {
    group, inner, far, sea, material, uniforms,
    // the grid lines and the carbon tint ease to the layer's level
    update(mode, dt = 0.016) {
      lineK = ease(lineK, LINE_BY_MODE[mode] ?? 1, dt); carbonK = ease(carbonK, CARBON_BY_MODE[mode] ?? 1, dt);
      uniforms.uLines.value.w = L.lines.gain * lineK;
      uniforms.uCarbonLook.value.x = L.carbon.amt * carbonK; uniforms.uCarbonLook.value.z = L.carbon.glow * carbonK;
    },
  };
}
