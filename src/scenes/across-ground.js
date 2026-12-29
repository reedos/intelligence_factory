// The Scale across ground: a night view from orbit over real land (12/12/2026, Reed: the site's map did not resemble
// the Unreal build's). The pictures are baked by tools/across-ground.py from the Unreal build's ground textures, in this
// level's own map frame (Albers km, x east, z south), so the campuses, plants and lines sit where they did:
//   ground-col   the land and sea at night: Blue Marble colour, moonlit relief, the coast's glow (LIFT times brighter)
//   ground-emit  R town and city lights (VIIRS, square root of their energy)
//   far-col      the same night picture out to the horizon
// The transmission grid, the borders and the coast are vectors over it (across-lines.js).
// The material is the Unreal ground's (if_unreal_59 Tools/geo/ue_across_ground.py BASE and EMIT) in three's terms: the
// states' carbon colours tint the land from far off and fade close in, where farmland and streets appear.
// Close in (12/27/2026, close-up review L0.5: the fields were square camouflage, the cities gold glitter) farmland and
// fallback streets come from one tile (across-tile.js) laid along the meridians and parallels, as the country's mile
// grid is; around all eight campuses on the US map, real OpenStreetMap road networks (tools/across-roads.py, ODbL)
// carry the satellite's light instead, so each city keeps its real highways, beltways and street grid.
import * as THREE from 'three';
import META from './across-ground.json';
import { acrossLines, preloadAcrossLines } from './across-lines.js';
import { landTile, preloadLandTile, TILE_KM } from './across-tile.js';
import { albers } from '../model/sites.ts';

export const GROUND = { inner: META.inner, far: META.far, rect: META.rect, lift: META.lift };
// the night sea as drawn (tools/across-ground.py WATER): the plane past the far ground carries it to the horizon
export const SEA = [0.0025, 0.0040, 0.0120];
// one site km is 1 m in the Unreal build, so its distances and cell sizes carry over divided by 100
export const LOOK = {
  lights: { color: [1.0, 0.62, 0.30], gain: 1.7, roll: 1.1 },   // roll: how soon a dense city's centre stops getting brighter
  carbon: { amt: 0.4, level: 0.07, glow: 0.016, near: 150, far: 600 },
  fields: { amt: 1.25, hue: 0.16, moon: [2.0, 2.2, 2.9], near: 150, far: 620 },          // tone and colour of the blocks; km from the camera they fade over
  // main and side: a street's light over the city's own at that place; floor: what is left between streets; the web fades
  // out as a pixel grows from `fine` to `coarse` km, before its lines are too thin to draw
  streets: { main: 4.4, side: 3.8, floor: 0.14, fine: 0.13, coarse: 0.42, white: 0.25 },
  arterials: { scale: 0.21, near: 0.8, far: 1.5 },            // tile scale; km a pixel over which they give way to the districts
  // from about 150 km up (km a pixel it comes in over): sharp is how far a place stands out from the 20 km round it, quarter how
  // unlike the city's quarters are, town the lone town's soft glow and the light of the road or two through it
  city: { from: 0.1, full: 0.3, sharp: 1.7, quarter: 6, town: [0.42, 1.5] },
  districts: { cell: 2.7, sharp: 9, gain: 2.6, amt: 0.8 },   // farther off: a city as a web of brighter and darker districts
  roads: { gain: 1.32, sharp: 0.9 },                        // real OpenStreetMap roads weighted by VIIRS (tools/across-roads.py)
};
// the layer sets how far the real grid stands out: it is the Power layer's subject, context in the other two
export const LINE_BY_MODE = { power: 1, data: 0.35, heat: 0.35 };
// the states' carbon tint shows where their "XX nnn g/kWh" tags do: the Power layer, and the Heat layer, which keeps the
// grid for reference. The Data layer has neither tag nor legend entry, and unexplained colour reads as data.
export const CARBON_BY_MODE = { power: 1, data: 0, heat: 1 };

const cache = new Map();
const url = file => `${import.meta.env?.BASE_URL || '/'}textures/across/${file}.webp?v=2`;
// the point the map's meridians meet at (Albers is a cone unrolled), in this map's frame: round it, a circle is a parallel
export const APEX = (() => {
  const at = (lon, lat) => { const a = albers(lon, lat), o = albers(-92, 37); return [a[0] - o[0], o[1] - a[1]]; }, [x0, z0] = at(-96, 30), [x1, z1] = at(-76, 30), [x2, z2] = at(-76, 45);
  return [x0, z1 + (z2 - z1) * (x0 - x1) / (x2 - x1), Math.hypot(at(-96, 39)[0] - x0, at(-96, 39)[1] - (z1 + (z2 - z1) * (x0 - x1) / (x2 - x1)))];
})();
export function picture(file, srgb) {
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
  if (!cache.has(tag)) cache.set(tag, { col: picture(`ground-col${tag}`, true), emit: picture(`ground-emit${tag}`, false), far: picture(`far-col${tag}`, true), roads: picture(`roads${tag}`, false) });
  return cache.get(tag);
}
// before the level is built, so its first frame has the ground; a picture that fails to load leaves that part dark
export function preloadAcrossGround(mobile = false) {
  const p = pictures(mobile);
  return Promise.all([preloadAcrossLines(), preloadLandTile(mobile), ...[p.col, p.emit, p.far, p.roads].map(t => t.userData.ready)]);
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
    // a lake, not a river: still water in the picture averaged over a few km. Lakes keep their own dark; a tint over them read as a red lake
    vec3 gWide = textureLod(map, vMapUv, 1.0).rgb;
    float gLake = gWater * smoothstep(2.0, 3.2, gWide.b / max(gWide.r, 1e-5));
    // the states' grid carbon: a tint from far off that fades close in
    vec4 gCarbon = texture2D(uCarbon, vMapUv);
    float gFade = clamp((gD - uCarbonK.x) / max(1.0, uCarbonK.y - uCarbonK.x), 0.0, 1.0);
    gC = mix(gC, gCarbon.rgb * uCarbonLook.y, gCarbon.a * uCarbonLook.x * gFade * (1.0 - gLake));
    // close range: farmland and streets, on a grid that follows the meridians
    vec2 gA = vGroundPos.xz - uApex.xy; float gR = length(gA);
    vec2 gT = vec2(atan(gA.x, gA.y) * uApex.z, gR) / uTileKm;
    float gPix = max(fwidth(vGroundPos.x), fwidth(vGroundPos.z));                        // km under a pixel
    float gNear = clamp((uField.w - gD) / (uField.w - uField.z), 0.0, 1.0) * (1.0 - gWater);
    float sK = 1.0 - smoothstep(uStreet.w, uStreetB.x, gPix);
    float gQuiet = 1.0 - smoothstep(0.42, 0.53, texture2D(uQuiet, vMapUv).r);           // no town's light under a plant's yard
    vec2 gX = dFdx(gT), gY = dFdy(gT);                                                   // taken here: inside a branch they are undefined
    vec2 gPosDx = dFdx(vGroundPos.xz), gPosDy = dFdy(vGroundPos.xz);
    vec3 gTile = vec3(0.5, 0.0, 0.0);
    if (gNear > 0.001 || sK > 0.001) gTile = textureGrad(uLand, gT, gX, gY).rgb;
    if (gNear > 0.001) {
      float gBroad = textureGrad(uLand, gT * 0.137 + 0.31, gX * 0.137, gY * 0.137).r - 0.49;                       // the same blocks far larger: crops change from one county to the next
      gC *= max(0.25, 1.0 + ((gTile.r - 0.49) * 2.0 * uField.x + gBroad * 0.8) * gNear);
      gC *= mix(vec3(1.0), uMoon, gNear);                                                // moonlight on the land, seen from low down
      gC *= mix(vec3(1.0), vec3(1.0 + uField.y, 1.0, 1.0 - uField.y), clamp(gBroad * 7.0, -1.0, 1.0) * gNear);
    }
    // what glows: towns, the carbon tint
    vec3 gE = texture2D(uEmit, vMapUv).rgb;
    float lit = gE.r * gE.r; lit *= uLights.a / (1.0 + uLightRoll * lit);      // bright centres keep their streets
    // real OpenStreetMap road networks around every campus (tools/across-roads.py, ODbL): blends in below 1.5 km/px
    float farRoad = 1.0 - smoothstep(uArterial.y, uArterial.z, gPix);
    vec2 rData = vec2(0.0);
    vec2 rAu = vec2(0.0), rMin = vec2(0.0), rMax = vec2(1.0);
    if (farRoad > 0.001) {
      for (int k = 0; k < 6; k++) {
        vec4 b = uRoadRect[k];
        if (b.w < 0.5) continue;
        vec2 ru = (vGroundPos.xz - b.xy) * b.z;
        if (ru.x > 0.0 && ru.x < 1.0 && ru.y > 0.0 && ru.y < 1.0) {
          float col = mod(float(k), uRoadGrid.x);
          float row = floor(float(k) / uRoadGrid.x);
          vec2 au = vec2((col + clamp(ru.x, 0.001, 0.999)) / uRoadGrid.x, 1.0 - (row + clamp(ru.y, 0.001, 0.999)) / uRoadGrid.y);
          vec2 rdx = vec2(gPosDx.x * b.z / uRoadGrid.x, -gPosDx.y * b.z / uRoadGrid.y);
          vec2 rdy = vec2(gPosDy.x * b.z / uRoadGrid.x, -gPosDy.y * b.z / uRoadGrid.y);
          vec2 s = textureGrad(uRoads, au, rdx, rdy).rg;
          if (s.g > rData.g) {
            rData = s; rAu = au;
            rMin = vec2(col / uRoadGrid.x, 1.0 - (row + 1.0) / uRoadGrid.y);
            rMax = vec2((col + 1.0) / uRoadGrid.x, 1.0 - row / uRoadGrid.y);
          }
        }
      }
    }
    float inR = rData.g * farRoad;
    vec3 gLamp = uLights.rgb;
    if (inR < 0.999 && lit > 0.0) {
      // from the middle distance a city is no even mat: its bright and dark quarters are the satellite's own, brought out against
      // the light round about; and a lone town is a glow with a road or two through it, too small for a web of streets
      float cK = smoothstep(uCity.x, uCity.y, gPix) * farRoad;
      float gRound = textureLod(uEmit, vMapUv, 3.6).r, gTown = 1.0 - smoothstep(0.14, 0.34, gRound);
      lit *= mix(1.0, clamp(pow(gE.r / max(gRound, 0.05), uCity.z), 0.2, 1.35), cK * (1.0 - gTown));
      // from orbit the streets are under a pixel, and a dense city's picture is one flat bright patch: broken into districts
      // between the two, a city is a web of its great roads: the same tile laid out five times larger
      float mK = (1.0 - sK) * farRoad * smoothstep(0.12, 0.5, gE.r);
      vec3 gGreat = vec3(0.0);
      if (mK + sK > 0.001) {
        gGreat = textureGrad(uLand, gT * uArterial.x + 0.17, gX * uArterial.x, gY * uArterial.x).rgb;
        float gRoad = max(0.0, gGreat.g - 0.05);                                          // thinned: only the great roads' own middles
        float gQuarter = clamp(1.0 + (textureGrad(uLand, gT * 0.29 + 0.53, gX * 0.29, gY * 0.29).r - 0.49) * uCity.w, 0.3, 1.7);
        lit *= mix(1.0, mix(0.72 * gQuarter, 1.0, gTown), cK);
        gGreat.g = mix(gGreat.g, gRoad, cK); gGreat.b *= 1.0 - cK;
        lit *= mix(1.0, mix(mix(0.3, 0.19, cK) + gGreat.g * 5.6 + gGreat.b * 3.6, uCityTown.x + gGreat.g * uCityTown.y, gTown * cK), mK);
      }
      vec2 dP = vGroundPos.xz / uDistrict.x;
      float dK = uDistrict.w * (1.0 - sK) * (1.0 - mK) * (1.0 - smoothstep(0.4, 1.0, max(fwidth(dP.x), fwidth(dP.y)))) * smoothstep(0.12, 0.6, gE.r);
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
      if (sK > 0.001) {                 // close range: the glow is its streets. Only main ones where a town is thin
        float web = uStreet.z + gTile.g * uStreet.x * mix(0.55, 1.0, smoothstep(0.05, 0.3, gE.r)) + gTile.b * uStreet.y * smoothstep(0.16, 0.5, gE.r);
        web *= mix(1.0, mix(0.42, 0.26, cK) + gGreat.g * mix(3.8, 5.0, cK) + gGreat.b * 1.2, smoothstep(0.2, 0.55, gE.r));      // and the great roads run through the streets of a large one
        web = mix(web, uCityTown.x + gGreat.g * uCityTown.y + gTile.g * 0.8, gTown * cK);
        lit *= mix(1.0, web, sK);
        gLamp = mix(gLamp, vec3(1.0, 0.86, 0.70) * 0.85, sK * uStreetB.y * smoothstep(0.35, 0.75, gTile.b));      // lots and side streets lit white
      }
    }
    if (inR > 0.001) {
      vec2 rStep = 1.0 / vec2(textureSize(uRoads, 0));
      vec2 lo = rMin + rStep, hi = rMax - rStep, dA = rStep * 2.5;
      float rAvg = 0.25 * (
        textureLod(uRoads, clamp(rAu + vec2( dA.x,  dA.y), lo, hi), 1.0).r +
        textureLod(uRoads, clamp(rAu + vec2(-dA.x,  dA.y), lo, hi), 1.0).r +
        textureLod(uRoads, clamp(rAu + vec2( dA.x, -dA.y), lo, hi), 1.0).r +
        textureLod(uRoads, clamp(rAu + vec2(-dA.x, -dA.y), lo, hi), 1.0).r
      );
      float rr = clamp(rData.r, 0.0, 1.0);
      // Contrast against the local neighborhood so real OSM highways and beltways stand out from dense urban cores
      float rRel = clamp(rr / max(rAvg, 0.16), 0.25, 1.45);
      float rSharp = mix(1.0, pow(rRel, 2.0), uRoadLook.y);
      float rBase = pow(rr, 2.7) * rSharp * uRoadLook.x;
      // Close up (where atlas texels exceed a screen pixel), carve fine street detail inside the OSM urban footprint
      float rClose = 1.0 - smoothstep(0.08, 0.24, gPix);
      if (rClose > 0.001) {
        float fine = 0.16 + gTile.g * 2.6 + gTile.b * 1.7;
        float hwy = smoothstep(1.08, 1.38, rRel) * smoothstep(0.28, 0.68, rr);
        rBase *= mix(1.0, mix(fine, max(fine, 1.15), hwy), rClose * 0.92);
      }
      float rLit = rBase / (1.0 + uLightRoll * rBase);
      lit = mix(lit, rLit, inR);
      gLamp = mix(gLamp, mix(uLights.rgb, vec3(1.0, 0.86, 0.70) * 0.85, rClose * uStreetB.y * smoothstep(0.35, 0.75, gTile.b)), inR);
    }
    lit *= gQuiet * (1.0 - gLake);                                                       // nor does a town's glow lie on one
    vec3 e = gLamp * lit;
    e += gCarbon.rgb * gCarbon.a * uCarbonLook.z * gFade * (1.0 - gLake);
    diffuseColor.rgb = gC + e;
  }
`;

// Where a plant's or a campus's yard covers the ground, the town's lights go out under it and at its edge. A small
// picture of the distance to the nearest yard, 4 km a pixel: 0.5 at the edge, up inside, 16 km either way.
let yardsOnce = null;                                   // the level's own, kept: a new scenario draws its yards over the last
export function quietGround() {
  const [x0, x1, z0, z1] = GROUND.inner, W = 1536, H = 1024, kx = (x1 - x0) / W, kz = (z1 - z0) / H, a = new Uint8Array(W * H);
  const texture = new THREE.DataTexture(a, W, H, THREE.RedFormat); texture.name = 'Yards'; texture.flipY = false;
  texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.unpackAlignment = 1; texture.needsUpdate = true;
  return { texture, set(yards) {
    a.fill(0);
    for (const { x, z, ry = 0, s = 1, rect: [a0, a1, c0, c1] } of yards) {
      const c = Math.cos(ry), n = Math.sin(ry), far = s * Math.hypot(Math.max(-a0, a1), Math.max(-c0, c1)) + 17;
      for (let j = Math.max(0, Math.floor((z - far - z0) / kz)); j <= Math.min(H - 1, (z + far - z0) / kz); j++) for (let i = Math.max(0, Math.floor((x - far - x0) / kx)); i <= Math.min(W - 1, (x + far - x0) / kx); i++) {
        const dx = x0 + (i + .5) * kx - x, dz = z0 + (j + .5) * kz - z, lx = (dx * c - dz * n) / s, lz = (dx * n + dz * c) / s;
        const qx = Math.max(a0 - lx, lx - a1), qz = Math.max(c0 - lz, lz - c1), d = (Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0)) * s;
        // rows run south to north in the texture, as the ground's own pictures do (v = 1 at the north edge)
        const at = (H - 1 - j) * W + i; a[at] = Math.max(a[at], Math.round(255 * Math.max(0, Math.min(1, .5 - d / 32))));
      }
    }
    texture.needsUpdate = true;
  } };
}

// `unit()` is a 1 x 1 km sheet in the map's plane, UV v = 1 at its north edge (the level's Blender surface, or a plain
// plane in a unit test); `carbon` is a picture of the states' carbon colours over the inner ground, alpha where a state
// is shaded
export function acrossGround({ mobile = false, unit, carbon }) {
  const p = pictures(mobile), L = LOOK, quiet = yardsOnce ||= quietGround();
  const night = new THREE.Color().setRGB(1 / GROUND.lift, 1 / GROUND.lift, 1 / GROUND.lift, THREE.LinearSRGBColorSpace);
  const uniforms = {
    uEmit: { value: p.emit }, uCarbon: { value: carbon },
    uLights: { value: new THREE.Vector4(...L.lights.color, L.lights.gain) },
    uLightRoll: { value: L.lights.roll },
    uCarbonLook: { value: new THREE.Vector3(L.carbon.amt, L.carbon.level, L.carbon.glow) },
    uCarbonK: { value: new THREE.Vector2(L.carbon.near, L.carbon.far) },
    uField: { value: new THREE.Vector4(L.fields.amt, L.fields.hue, L.fields.near, L.fields.far) },
    uMoon: { value: new THREE.Vector3(...L.fields.moon) },
    uStreet: { value: new THREE.Vector4(L.streets.main, L.streets.side, L.streets.floor, L.streets.fine) },
    uStreetB: { value: new THREE.Vector2(L.streets.coarse, L.streets.white) },
    uLand: { value: landTile(mobile) }, uTileKm: { value: TILE_KM }, uApex: { value: new THREE.Vector3(...APEX) }, uQuiet: { value: quiet.texture },
    uArterial: { value: new THREE.Vector3(L.arterials.scale, L.arterials.near, L.arterials.far) },
    uCity: { value: new THREE.Vector4(L.city.from, L.city.full, L.city.sharp, L.city.quarter) }, uCityTown: { value: new THREE.Vector2(...L.city.town) },
    uDistrict: { value: new THREE.Vector4(L.districts.cell, L.districts.sharp, L.districts.gain, L.districts.amt) },
    uRoads: { value: p.roads },
    uRoadGrid: { value: new THREE.Vector2(META.roads?.cols || 3, META.roads?.rows || 2) },
    uRoadRect: { value: Array.from({ length: 6 }, (_, k) => { const t = META.roads?.tiles?.[k]; return t ? new THREE.Vector4(t.rect[0], t.rect[2], 1 / (t.rect[1] - t.rect[0]), 1) : new THREE.Vector4(0, 0, 1, 0); }) },
    uRoadLook: { value: new THREE.Vector2(L.roads.gain, L.roads.sharp) },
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
        uniform sampler2D uEmit; uniform sampler2D uCarbon; uniform sampler2D uRoads;
        uniform vec4 uLights; uniform float uLightRoll;
        uniform vec3 uCarbonLook; uniform vec2 uCarbonK; uniform vec4 uField; uniform vec4 uStreet; uniform vec2 uStreetB; uniform vec4 uDistrict;
        uniform sampler2D uLand; uniform sampler2D uQuiet; uniform float uTileKm; uniform vec3 uApex; uniform vec3 uMoon; uniform vec3 uArterial; uniform vec4 uCity; uniform vec2 uCityTown;
        uniform vec2 uRoadGrid; uniform vec4 uRoadRect[6]; uniform vec2 uRoadLook;`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAGMENT}`);
  };
  material.customProgramCacheKey = () => 'across-night-ground-6';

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
  const lines = acrossLines({ inner: GROUND.inner, mobile, quiet: quiet.texture });
  let lineK = null, carbonK = null;
  const ease = (now, goal, dt) => now == null ? goal : now + (goal - now) * Math.min(1, dt * 4);
  return {
    group, inner, far, sea, material, uniforms, lines, extent: GROUND.inner, quiet: quiet.set,
    // the grid lines and the carbon tint ease to the layer's level
    update(mode, dt = 0.016) {
      lineK = ease(lineK, LINE_BY_MODE[mode] ?? 1, dt); carbonK = ease(carbonK, CARBON_BY_MODE[mode] ?? 1, dt);
      lines.setGrid(lineK);
      uniforms.uCarbonLook.value.x = L.carbon.amt * carbonK; uniforms.uCarbonLook.value.z = L.carbon.glow * carbonK;
    },
  };
}
