// The hall's floor, and the lamps' light and the cabinets' shade on it (12/22/2026, after the Unreal build's aisle).
//
// The floor was one dark, even slab with a sheet of joint lines floating over it, lit almost wholly by light that
// nothing blocks, so an aisle between two rows read as bright as open floor. This puts on the slab's own material, in
// world space (built geometry has no UVs) and on top of three's physical shader:
//   tiles     east of the partition: 600 mm tiles, each its own small step of tone and sheen and a hair out of level,
//             thin dark joints between them. A joint thinner than a pixel is drawn by the share of the pixel it covers
//             and a tile smaller than two pixels loses its step, so the far floor neither shimmers nor goes blotchy.
//             The power room, west of the partition, keeps its plain slab.
//   light     one small generated map over the whole slab (floorLightMap below). Its red is the strip lamps' light on
//             the floor: a pool under every fitting that hall-aisle-plan.js marks `pool`, less under the dimmed ones,
//             cut off by the rows of cabinets, so it stays in the lamp's own aisle and fans out past the row ends. Its
//             green is how much of the room's own light reaches the floor: less between two rows, least at the foot of
//             a cabinet, which is the soft dark edge where a cabinet meets the floor. No light is added to the scene.
//   lamps     the strip lamps' image in the polished tiles: the line of sight is mirrored in the tile, and where it
//             meets a fitting the tile shows it, spread by the tile's roughness (a narrow band across the line of
//             sight, a long streak along it) and weighted by the angle, as a polished floor does. It needs no second
//             pass, so every render tier and the phone have it.
//   rails     the two "Aisle light rail" area lights hang at the lamps' height and shine through cabinets as every
//             area light does. On the floor their light is the map's red already (with the cabinets' shade), so the
//             floor leaves them out; the rear fixtures' light it keeps.
// tileMirror() gives the hall's floor mirror (fx.js floorMirror, desktop tier 0) the same tiles: it reflects by the
// angle instead of evenly, each tile shows the picture a little shifted, and a joint shows none.
//
// The hooks are three's own chunk names: patchFloorShader() throws if a three update moves one, which fails the unit
// test (the pattern of panel-finish.js). In the page hallFloor() catches it, says so once in the console and leaves the
// floor plain: thrown inside the render call it left a visitor on the level's title screen for good.
import * as THREE from 'three';

export const FLOOR = Object.freeze({
  tile: 0.6,                    // m
  joint: 0.005,                 // m (the Unreal build's joint is 4.2 mm)
  jointTone: 0.42,              // the color's factor in a joint
  tone: 0.04, sheen: 0.035,     // each tile: how far its tone and its roughness step either way
  tilt: 0.003,                  // and how far it lies out of level (radians)
  color: 0x626467,              // the tiles: a neutral mid gray, between the Unreal tile (#4d4f51) and the pale gray this
                                // began with (0x86888a). That one read 141 of 255 from the opening view, lighter than
                                // anything in the Unreal overview, and the layers' additive overlays (the power glow
                                // at every row's foot, the water routes on the floor) washed out on it.
  roughness: 0.2, metalness: 0,
  plain: { color: 0x343e49, roughness: 0.3, metalness: 0.2 },   // the power room's slab, as it was
  pool: [0.86, 0.93, 1.0],      // the lamps' light on the floor (linear, a cool white) ...
  poolGain: 2.2,                // ... and its strength right under a lit fitting, as irradiance. With the mid gray tile
                                // the lamps carry the aisle (it was 1.1 on the pale one); open floor far from a lamp is darker.
  dim: 0.3,                     // a dimmed fitting's share of a lit one's light
  beam: 4,                      // how tight a fitting throws its light down: (cos of the angle off straight down)^(2 * beam)
  lampGlow: 22.0,               // a lit fitting's brightness in the floor's polish
  spread: 2.8, streak: 1.2,     // the image's width across the line of sight (x roughness^2 x the lamps' height), and its
                                // least length along it, in fittings' spacings
  shade: [0.22, 0.2, 0.9],      // the cabinets' shade, spread 0.12 m, 0.45 m and 1.5 m from a foot: the first two are
  shadeM: [0.12, 0.45, 1.5],    // the dark edge at the foot, the third the aisle between two rows as a whole
  pod: 0.3,                     // a contained hot aisle: this much less of the room's light
  shadeDirect: 0.45, shadeSpec: 0.7,   // how much of the shade the lights with a direction, and the reflections, take
  eye: [0.99, 0.93, 0.895],      // the tiles to a camera at eye level: without the blue the hall's sky light and the lamps
                                // give them. The Unreal aisle's open tiles are a neutral gray of 108 to 118 of 255 (its
                                // 84 to 91 counted the walker in the frame); these stand at 96 to 108. From the overview
                                // the floor keeps its tone.
  near: { rough: 0.16, direct: 0.0, pool: 1.35, mirror: 0.4, blur: 2.5, grain: 0.05 },   // and near by it is a honed tile, not
                                // a polished one: rougher by this much, its mirror picture weaker and softer, a fine
                                // grain in its tone. The lights with a direction reached an aisle's floor only through
                                // the slots between cabinets and the baskets' wires: bright scratches and dashes. To a
                                // visitor in an aisle the floor takes this share of them, and the lamps' pools a little more.
  night: [0.22, 0.29, 0.36],    // tone(): what is left of the tiles' red, green and blue. The slab the hall had until
                                // 12/22/2026, dark and a little blue, on which every line stood out.
  foot: { dark: 0.62, touch: 0.5 },    // the soft shade under who and what stands on the floor (stand() below): how much of its
                                // light it takes in the middle, and again close in
  route: { width: 0.38, dark: 0.68, from: [9, 26] },   // the backing behind a layer's lines over the floor (routes() below): how far it
                                // reaches either side of the line, and how much of the floor's light it takes at the line;
                                // from the first distance to the camera on, whole at the second (nearer it was a smudge)
});

const FEET = 10;                 // as many things as can stand on the floor with a shade of their own
const f = v => Number(v).toFixed(4);
const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b].map(f).join(', '); };

// ---------- the light map ----------
// Pure numbers, no canvas: it builds wherever the hall does (the tests build the hall with a stub document).
//   rect      [x0, z0, x1, z1] of the slab, meters
//   size      [w, h] texels (x along w)
//   lampY, floorY
//   lamps     [{ x, z, len, pool }]: strip fittings along x
//   blockers  [[x0, z0, x1, z1, top]]: what stands in the lamps' light
//   feet      [[x0, z0, x1, z1]]: footprints that shade the floor round them
//   pods      [[x0, z0, x1, z1]]: floor under a roof (the contained hot aisles)
// Returns { data, width, height }: two bytes a texel, the lamps' light (0..1 is 0..1.5 of the light right under one lit
// fitting) and the share of the room's light that reaches the floor.
export const POOL_RANGE = 1.5;
const boxBlur = (src, dst, n, stride, lines, lineStride, r, edge) => {
  const k = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const o = l * lineStride; let s = 0;
    for (let i = -r; i <= r; i++) s += i < 0 || i >= n ? edge : src[o + i * stride];
    for (let i = 0; i < n; i++) {
      dst[o + i * stride] = s * k;
      const inn = i + r + 1, out = i - r;
      s += (inn >= n ? edge : src[o + inn * stride]) - (out < 0 ? edge : src[o + out * stride]);
    }
  }
};
// a soft spread of radius r meters either way (two box passes each way: a tent), the slab's edge counted as `edge`
function spread(src, W, H, sx, sz, r, edge, tmp, out) {
  const rx = Math.max(1, Math.round(r / sx)), rz = Math.max(1, Math.round(r / sz));
  boxBlur(src, tmp, W, 1, H, W, rx, edge); boxBlur(tmp, out, W, 1, H, W, rx, edge);
  boxBlur(out, tmp, H, W, W, 1, rz, edge); boxBlur(tmp, out, H, W, W, 1, rz, edge);
  return out;
}
export function floorLightMap({ rect, size = [512, 512], lampY, floorY, lamps = [], blockers = [], feet = [], pods = [], finish = FLOOR }) {
  const [x0, z0, x1, z1] = rect, [W, H] = size, sx = (x1 - x0) / W, sz = (z1 - z0) / H;
  // the lamps' light, on a coarser grid of its own (it changes over meters), then laid into the map
  const CW = 128, CH = 128, cx = (x1 - x0) / CW, cz = (z1 - z0) / CH, coarse = new Float32Array(CW * CH);
  const h = lampY - floorY, h2 = h * h, REACH = 7.5, PARTS = 3;
  for (const lamp of lamps) {
    const half = lamp.len / 2, wt = (lamp.pool ? 1 : finish.dim) / PARTS;
    const near = blockers.filter(b => b[0] < lamp.x + half + REACH && b[2] > lamp.x - half - REACH && b[1] < lamp.z + REACH && b[3] > lamp.z - REACH);
    const i0 = Math.max(0, Math.floor((lamp.x - half - REACH - x0) / cx)), i1 = Math.min(CW - 1, Math.ceil((lamp.x + half + REACH - x0) / cx));
    const j0 = Math.max(0, Math.floor((lamp.z - REACH - z0) / cz)), j1 = Math.min(CH - 1, Math.ceil((lamp.z + REACH - z0) / cz));
    for (let part = 0; part < PARTS; part++) {
      const lx = lamp.x + ((part + 0.5) / PARTS - 0.5) * lamp.len, lz = lamp.z;
      for (let j = j0; j <= j1; j++) {
        const pz = z0 + (j + 0.5) * cz, dz = pz - lz;
        for (let i = i0; i <= i1; i++) {
          const px = x0 + (i + 0.5) * cx, dx = px - lx, c = h2 / (h2 + dx * dx + dz * dz);
          if (c < 0.2) continue;
          let open = true;
          for (const b of near) {
            if (px > b[0] && px < b[2] && pz > b[1] && pz < b[3]) continue;      // the floor under a cabinet is never seen
            let t0 = 0, t1 = 1;
            if (Math.abs(dx) < 1e-9) { if (lx <= b[0] || lx >= b[2]) continue; }
            else { const p = (b[0] - lx) / dx, q = (b[2] - lx) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 >= t1) continue; }
            if (Math.abs(dz) < 1e-9) { if (lz <= b[1] || lz >= b[3]) continue; }
            else { const p = (b[1] - lz) / dz, q = (b[3] - lz) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 >= t1) continue; }
            if (lampY - h * t1 < b[4]) { open = false; break; }                  // still under its top where the ray leaves it
          }
          if (open) coarse[j * CW + i] += wt * Math.pow(c, finish.beam);
        }
      }
    }
  }
  // the cabinets' shade: what stands on the floor, spread at three widths
  const N = W * H, mask = new Float32Array(N), tmp = new Float32Array(N), blur = new Float32Array(N), occ = new Float32Array(N);
  const paint = (list, into) => { for (const [ax, az, bx, bz] of list) {
    const i0 = Math.max(0, Math.round((ax - x0) / sx)), i1 = Math.min(W, Math.round((bx - x0) / sx)), j0 = Math.max(0, Math.round((az - z0) / sz)), j1 = Math.min(H, Math.round((bz - z0) / sz));
    for (let j = j0; j < j1; j++) into.fill(1, j * W + i0, j * W + i1);
  } };
  paint(feet, mask);
  finish.shadeM.forEach((r, n) => { spread(mask, W, H, sx, sz, r, 1, tmp, blur); for (let i = 0; i < N; i++) occ[i] += finish.shade[n] * blur[i]; });
  if (pods.length) { mask.fill(0); paint(pods, mask); spread(mask, W, H, sx, sz, 0.2, 0, tmp, blur); for (let i = 0; i < N; i++) occ[i] += finish.pod * blur[i]; }
  const data = new Uint8Array(N * 2);
  for (let j = 0; j < H; j++) {
    const v = Math.min(CH - 1, Math.max(0, (j + 0.5) * CH / H - 0.5)), vj = Math.min(CH - 2, Math.floor(v)), tv = v - vj;
    for (let i = 0; i < W; i++) {
      const u = Math.min(CW - 1, Math.max(0, (i + 0.5) * CW / W - 0.5)), ui = Math.min(CW - 2, Math.floor(u)), tu = u - ui, o = vj * CW + ui;
      const pool = (coarse[o] * (1 - tu) + coarse[o + 1] * tu) * (1 - tv) + (coarse[o + CW] * (1 - tu) + coarse[o + CW + 1] * tu) * tv;
      const k = (j * W + i) * 2;
      data[k] = Math.round(Math.min(1, pool / POOL_RANGE) * 255);
      data[k + 1] = Math.round(Math.min(1, Math.max(0.12, 1 - occ[j * W + i])) * 255);
    }
  }
  return { data, width: W, height: H };
}

// ---------- the shader ----------
const HELPERS = `
float hfHash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
// the share of a pixel a line of width w covers: d the distance to its center, a the pixel's size, s the spacing
vec2 hfCover(vec2 d, vec2 a, float w, vec2 s) {
  vec2 m = clamp((min(d + 0.5 * a, vec2(0.5 * w)) - max(d - 0.5 * a, vec2(-0.5 * w))) / a, 0.0, 1.0);
  return mix(m, vec2(w) / s, clamp(a / s * 4.0 - 1.0, 0.0, 1.0));
}
// the share of a window d - s .. d + s that a strip -w .. w fills
float hfFill(float d, float s, float w) { return clamp((min(d + s, w) - max(d - s, -w)) / (2.0 * s), 0.0, 1.0); }
// the same share with a soft edge: a bell of the window's width in place of the window (the strip much narrower than it)
float hfBell(float d, float s, float w) { float g = 0.6 * s; return min(1.0, 0.7979 * w / g) * exp(-0.5 * d * d / (g * g)); }`;
const NOISE = `
float hfNoise(vec2 p) { vec2 i = floor(p), u = fract(p); u = u * u * (3.0 - 2.0 * u); return mix(mix(hfHash(i), hfHash(i + vec2(1.0, 0.0)), u.x), mix(hfHash(i + vec2(0.0, 1.0)), hfHash(i + vec2(1.0)), u.x), u.y); }`;
// one tile's values, shared by the floor and its mirror: P is the world position's xz, hall whether it is the data hall
const tileBody = o => `
    vec2 hfQ = hfP / ${f(o.tile)}; vec2 hfCell = floor(hfQ);
    vec2 hfD = (0.5 - abs(fract(hfQ) - 0.5)) * ${f(o.tile)};
    vec2 hfPx = max(vec2(length(vec2(dFdx(hfP.x), dFdy(hfP.x))), length(vec2(dFdx(hfP.y), dFdy(hfP.y)))), vec2(1e-5));
    vec2 hfJ2 = hfCover(hfD, hfPx, ${f(o.joint)}, vec2(${f(o.tile)}));
    float hfJoint = max(hfJ2.x, hfJ2.y) * hfHall;
    float hfSeen = clamp(1.5 - 2.0 * max(hfPx.x, hfPx.y) / ${f(o.tile)}, 0.0, 1.0) * hfHall;
    vec2 hfTilt = (vec2(hfHash(hfCell + 41.9), hfHash(hfCell + 77.7)) - 0.5) * 2.0 * ${f(o.tilt)} * hfSeen;`;

/** Adds the floor to a compiled physical shader's source. `s` is the floor's state (hallFloor below). Exported for the test. */
export function patchFloorShader(shader, s) {
  const o = s.finish, n = Math.max(1, s.aisles.length);
  Object.assign(shader.uniforms, s.uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vHfPos;\nvarying float vHfUp;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 hfp = vec4(transformed, 1.0); vec3 hfn = objectNormal;
      #ifdef USE_INSTANCING
        hfp = instanceMatrix * hfp; hfn = mat3(instanceMatrix) * hfn;
      #endif
      vHfPos = (modelMatrix * hfp).xyz; vHfUp = normalize(mat3(modelMatrix) * hfn).y;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
varying vec3 vHfPos; varying float vHfUp;
uniform sampler2D uHfMap; uniform vec4 uHfRect; uniform vec4 uHfAisle[${n}]; uniform vec4 uHfLamp; uniform vec3 uHfPool; uniform vec3 uHfGlow; uniform float uHfEye; uniform float uHfNear; uniform vec3 uHfTone; uniform vec4 uHfRoute; uniform vec4 uHfFoot[${FEET}]; uniform float uHfFeet;${HELPERS}${NOISE}`)
    // the two rails' light is in the map, with the cabinets' shade: the floor takes the rear fixtures' only
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
#if NUM_RECT_AREA_LIGHTS > 0
void hfRectArea( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float hfLightY = cameraPosition.y + dot(viewMatrix[1].xyz, rectAreaLight.position);   // its height in the world
  if (hfLightY < ${f(s.lampY + 1.2)}) return;
  RE_Direct_RectArea_Physical( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#undef RE_Direct_RectArea
#define RE_Direct_RectArea hfRectArea
#endif`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    float hfTop = step(0.5, vHfUp);
    float hfHall = hfTop * step(${f(s.part)}, vHfPos.x);
    vec2 hfP = vHfPos.xz;${tileBody(o)}
    diffuseColor.rgb = mix(vec3(${lin(o.plain.color)}), diffuseColor.rgb * (1.0 + (hfHash(hfCell) - 0.5) * 2.0 * ${f(o.tone)} * hfSeen) * mix(1.0, ${f(o.jointTone)}, hfJoint), hfHall);
    if (uHfNear > 0.0) {                                    // the grain: 6 mm and 22 mm, gone where a pixel is wider than it
      float hfFine = max(hfPx.x, hfPx.y);
      diffuseColor.rgb *= 1.0 + uHfNear * hfHall * ${f(o.near.grain)} * ((hfHash(floor(hfP / 0.006)) - 0.5) * 2.0 * clamp(1.5 - hfFine / 0.006, 0.0, 1.0) + (hfNoise(hfP / 0.022) - 0.5) * 2.0 * clamp(1.5 - hfFine / 0.022, 0.0, 1.0));
    }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    roughnessFactor = mix(${f(o.plain.roughness)}, clamp(roughnessFactor + (hfHash(hfCell + 17.3) - 0.5) * 2.0 * ${f(o.sheen)} * hfSeen + uHfNear * ${f(o.near.rough)} + hfJoint * 0.5, 0.04, 1.0), hfHall);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
    metalnessFactor = mix(${f(o.plain.metalness)}, metalnessFactor, hfHall);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    normal = normalize(normal + mat3(viewMatrix) * vec3(hfTilt.x, 0.0, hfTilt.y));`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    {
      vec4 hfMap = texture2D(uHfMap, (vHfPos.xz - uHfRect.xy) * uHfRect.zw);
      float hfOpen = mix(1.0, hfMap.g, hfTop);
      reflectedLight.indirectDiffuse *= hfOpen;
      reflectedLight.directDiffuse *= mix(1.0, hfOpen, ${f(o.shadeDirect)});
      reflectedLight.indirectSpecular *= mix(1.0, hfOpen, ${f(o.shadeSpec)});
      reflectedLight.directSpecular *= mix(1.0, hfOpen, ${f(o.shadeSpec)});
      reflectedLight.directDiffuse *= mix(1.0, ${f(o.near.direct)}, uHfNear * hfHall);
      reflectedLight.directSpecular *= mix(1.0, ${f(o.near.direct)}, uHfNear * hfHall);
      reflectedLight.directDiffuse += uHfPool * (hfMap.r * hfTop * mix(1.0, ${f(o.near.pool)}, uHfNear * hfHall)) * BRDF_Lambert(material.diffuseContribution);
      // the lamps' image: the line of sight mirrored in the tile, followed up to the lamps' height
      vec3 hfV = normalize(cameraPosition - vHfPos);
      vec3 hfN = normalize(vec3(hfTilt.x, 1.0, hfTilt.y));
      vec3 hfR = reflect(-hfV, hfN);
      float hfRise = max(hfR.y, 0.02), hfDrop = ${f(s.lampY)} - vHfPos.y;
      vec2 hfHit = vHfPos.xz + hfR.xz * (hfDrop / hfRise);
      vec2 hfLevel = vHfPos.xz - hfV.xz * (hfDrop / max(hfV.y, 0.02));      // where a level tile would show (for the pixel's size)
      // a rough tile spreads it: across the line of sight by the same width at any distance, along it into a streak
      // long enough that the fittings run together into one line down the aisle
      float hfAcross = ${f(o.spread)} * material.roughness * material.roughness * hfDrop, hfAlong = max(hfAcross / (hfRise * hfRise), ${f(o.streak)} * uHfLamp.y);
      vec2 hfDir = abs(normalize(hfR.xz + vec2(1e-5)));
      vec2 hfS = max(vec2(hfDir.x * hfAlong + hfDir.y * hfAcross, hfDir.y * hfAlong + hfDir.x * hfAcross), 0.5 * fwidth(hfLevel) + 1e-4);
      hfS.x = min(hfS.x, 2.0 * uHfLamp.y);
      float hfU = (hfHit.x - uHfLamp.x) / uHfLamp.y, hfK0 = floor(hfU + 0.5), hfRow = 0.0;
      for (int i = -2; i <= 2; i++) {
        float k = hfK0 + float(i);
        float lit = step(0.0, k) * step(k, uHfLamp.w - 0.5) * mix(${f(o.dim)}, 1.0, 1.0 - mod(k, 2.0));
        hfRow += lit * hfFill((hfU - k) * uHfLamp.y, hfS.x, uHfLamp.z);
      }
      float hfLine = 0.0;
      for (int a = 0; a < ${n}; a++) {
        vec4 A = uHfAisle[a];
        hfLine += hfBell(hfHit.y - A.x, hfS.y, ${f(s.lampW / 2)}) * smoothstep(A.y - 0.04, A.y + 0.04, vHfPos.z) * (1.0 - smoothstep(A.z - 0.04, A.z + 0.04, vHfPos.z));
      }
      float hfFresnel = 0.04 + 0.96 * pow(1.0 - clamp(dot(hfN, hfV), 0.0, 1.0), 5.0);
      reflectedLight.indirectSpecular += uHfGlow * (hfFresnel * hfRow * hfLine * hfHall * (1.0 - hfJoint) * smoothstep(0.02, 0.05, hfR.y));
    }`)
    // last, on the lit floor as a whole: its tone at eye level, and the backing behind the lines a layer draws over it
    .replace('#include <opaque_fragment>', `
    outgoingLight *= mix(vec3(1.0), vec3(${o.eye.map(f).join(', ')}), uHfEye * hfHall) * mix(vec3(1.0), uHfTone, hfHall);
    if (uHfFeet > 0.0 && vHfUp > 0.5) {
      float hfShade = 1.0;
      for (int i = 0; i < ${FEET}; i++) {
        vec2 hfF = (vHfPos.xz - uHfFoot[i].xy) * uHfFoot[i].zw; float hfF2 = dot(hfF, hfF);
        if (hfF2 < 9.0) hfShade *= (1.0 - ${f(o.foot.dark)} * exp(-hfF2)) * (1.0 - ${f(o.foot.touch)} * exp(-5.0 * hfF2));
      }
      outgoingLight *= mix(1.0, hfShade, uHfFeet);
    }
    if (uHfRoute.x > 0.0) {
      // where the line of sight to this point of the floor crosses the lines' height: the backing lies behind the line
      // as the camera sees it, from wherever it looks
      vec3 hfTo = cameraPosition - vHfPos;
      vec2 hfAt = vHfPos.xz + hfTo.xz * ((uHfRoute.y - vHfPos.y) / max(hfTo.y, 0.1));
      float hfBack = 0.0;
      for (int a = 0; a < ${n}; a++) hfBack = max(hfBack, uHfAisle[a].w * exp(-pow((hfAt.y - uHfAisle[a].x) / ${f(o.route.width)}, 2.0)));
      hfBack *= smoothstep(uHfRoute.z - 0.6, uHfRoute.z, hfAt.x) * (1.0 - smoothstep(uHfRoute.w, uHfRoute.w + 0.6, hfAt.x)) * smoothstep(${f(o.route.from[0])}, ${f(o.route.from[1])}, length(hfTo));
      outgoingLight *= 1.0 - uHfRoute.x * hfBack * hfHall;
    }
    #include <opaque_fragment>`);
  const V = shader.vertexShader, G = shader.fragmentShader;
  if (!V.includes('vHfPos = (modelMatrix') || !G.includes('uniform sampler2D uHfMap') || !G.includes('#define RE_Direct_RectArea hfRectArea')
    || !G.includes('float hfTop = step') || !G.includes('+ hfJoint * 0.5') || !G.includes('metalnessFactor = mix(')
    || !G.includes('vec3(hfTilt.x, 0.0, hfTilt.y)') || !G.includes('vec4 hfMap = texture2D') || !G.includes('uHfEye * hfHall')) throw new Error('hall floor: shader hooks moved');
  return shader;
}

/** The hall's floor material and what follows it. rect: the slab [x0, z0, x1, z1]; part: the partition's x. */
export function hallFloor({ rect, part, mobile = false, finish = FLOOR } = {}) {
  const [x0, z0, x1, z1] = rect;
  const blank = new THREE.DataTexture(new Uint8Array([0, 255]), 1, 1, THREE.RGFormat); blank.needsUpdate = true;
  const s = {
    finish, part, lampY: 3.52, lampW: 0.072, aisles: [],
    uniforms: {
      uHfMap: { value: blank }, uHfRect: { value: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) },
      uHfAisle: { value: [new THREE.Vector4(0, 1, 0, 0)] }, uHfLamp: { value: new THREE.Vector4(0, 1, 1, 0) },
      uHfPool: { value: new THREE.Vector3() }, uHfGlow: { value: new THREE.Vector3() },
      uHfEye: { value: 0 }, uHfNear: { value: 0 }, uHfTone: { value: new THREE.Vector3(1, 1, 1) }, uHfRoute: { value: new THREE.Vector4(0, 0, 0, 0) },
      uHfFeet: { value: 0 }, uHfFoot: { value: Array.from({ length: FEET }, () => new THREE.Vector4(1e4, 0, 1, 1)) },   // x, z, 1 / half length, 1 / half width
    },
  };
  const material = new THREE.MeshStandardMaterial({ color: finish.color, roughness: finish.roughness, metalness: finish.metalness, envMapIntensity: 0.85 });
  material.name = 'Hall floor';
  material.onBeforeCompile = shader => {
    const { vertexShader, fragmentShader } = shader;
    try { patchFloorShader(shader, s); }
    catch (e) { Object.assign(shader, { vertexShader, fragmentShader }); if (!s.plain) console.error('The hall floor is drawn plain:', e); s.plain = true; }
  };
  material.customProgramCacheKey = () => `hall-floor-${s.aisles.length}-${part}-${s.lampY}-${JSON.stringify(finish)}`;
  material.userData.hallFloor = s;
  const night = new THREE.Vector3(...finish.night);
  let texture = blank;
  return {
    material, state: s,
    /** The lamps over the floor and what stands on it, once the hall's layout is known.
     *  fitting: AISLE_KIT.fitting; lampXs: fittingXs(); aisles: [{ z, from, to }] the lamps' line and the floor that sees it */
    light({ fitting, lampXs, aisles, floorY, blockers, feet, pods }) {
      const lamps = aisles.flatMap(a => lampXs.map(l => ({ x: l.x, z: a.z, len: fitting.length, pool: l.pool })));
      const map = floorLightMap({ rect, size: mobile ? [256, 512] : [512, 512], lampY: fitting.y, floorY, lamps, blockers, feet, pods, finish });
      if (texture !== blank) texture.dispose();
      texture = new THREE.DataTexture(map.data, map.width, map.height, THREE.RGFormat);
      texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
      const U = s.uniforms;
      s.lampY = fitting.y; s.lampW = fitting.width; s.aisles = aisles;
      U.uHfMap.value = texture;
      U.uHfAisle.value = aisles.map(a => new THREE.Vector4(a.z, a.from, a.to, 0));
      U.uHfLamp.value.set(lampXs[0].x, lampXs.length > 1 ? lampXs[1].x - lampXs[0].x : 1, fitting.length / 2, lampXs.length);
      U.uHfPool.value.set(...finish.pool).multiplyScalar(finish.poolGain * POOL_RANGE);
      U.uHfGlow.value.set(...finish.pool).multiplyScalar(finish.lampGlow);
      material.needsUpdate = true;
      return map;
    },
    /** How much of its eye-level tone the floor shows: 0 from the overview, 1 to a camera standing in an aisle. */
    eye(share, near = share) { s.uniforms.uHfEye.value = share; s.uniforms.uHfNear.value = near; },
    /** A soft shade under what stands on the floor. at: [[x, z, half length, half width]]. A figure's shadow comes from
     *  the lights with a direction, and a phone draws none, nor does an aisle's floor take those lights (`near`): without
     *  this they stood on nothing. Returns their places for a caller that moves them; show(share) turns the shade up. */
    stand(at) {
      at.slice(0, FEET).forEach(([x, z, l, w], i) => s.uniforms.uHfFoot.value[i].set(x, z, 1 / l, 1 / w));
      return { places: s.uniforms.uHfFoot.value, show(share) { s.uniforms.uHfFeet.value = share; } };
    },
    /** The hall's tiles darker as a whole, for a layer whose lines need it: from their own tone (0) to `finish.night`. */
    tone(share) { s.uniforms.uHfTone.value.set(1, 1, 1).lerp(night, share); },
    /** The layer's lines that run over the floor down an aisle's middle: a dark backing behind them, as the camera sees
     *  them. zs: the lines' z (each an aisle's own); y: their height; x0, x1: their ends. Off until `share` is set. */
    routes({ zs, y, x0, x1 }) {
      const R = s.uniforms.uHfRoute.value; R.set(0, y, x0, x1);
      for (const a of s.uniforms.uHfAisle.value) a.w = zs.some(z => Math.abs(z - a.x) < 0.3) ? 1 : 0;
      return share => { R.x = share * finish.route.dark; };
    },
    dispose() { if (texture !== blank) texture.dispose(); blank.dispose(); },
  };
}

/** The hall's floor mirror, with the tiles: `mirror` is fx.js floorMirror()'s own (its uniforms and vertex shader stay).
 *  West of the partition it reflects evenly, as it did; on the tiles by the angle, from `near` straight down to `far`
 *  at a glancing one. `without` returns the objects the floor does not reflect (the layers' overlays: a polished floor
 *  mirrored the route lines and the pulses as smears); they are asked for once, at the first frame. */
export function tileMirror(mirror, { part, near = 0.06, far = 0.5, finish = FLOOR, without = null, state = null } = {}) {
  const m = mirror.material;
  // asked before anything is changed, so that a caller who catches this still has the mirror it came with
  if (!m.vertexShader.includes('varying vec3 vW') || !m.uniforms.uStrength || !m.uniforms.uBlur) throw new Error('hall floor: the floor mirror changed');
  m.fragmentShader = `uniform vec3 color; uniform sampler2D tDiffuse; uniform float uStrength; uniform float uBlur; uniform float uHfNear; varying vec4 vUv; varying vec3 vW;${HELPERS}
    void main() {
      float hfHall = step(${f(part)}, vW.x);
      vec2 hfP = vW.xz;${tileBody(finish)}
      // A tile a hair out of level shows the picture shifted: by no more than a twelfth of the tile's own depth on
      // screen. A far tile is a few pixels deep, and with the whole shift each showed a different picture, so the
      // floor down an aisle broke into blocks along every bright edge it mirrored.
      vec2 uv = vUv.xy / vUv.w;
      vec2 hfOne = fwidth(uv);                              // one pixel, in the mirror picture's units
      uv += hfTilt * 2.5 * min(1.0, ${f(finish.tile)} / max(hfPx.x, hfPx.y) * max(hfOne.x, hfOne.y) / (12.0 * 2.5 * ${f(finish.tilt)}));
      vec3 c = vec3(0.0);
      for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) c += texture2D(tDiffuse, uv + vec2(float(i), float(j)) * uBlur * mix(1.0, ${f(finish.near.blur)}, uHfNear * hfHall)).rgb;
      c /= 25.0;
      float glance = pow(1.0 - clamp(normalize(cameraPosition - vW).y, 0.0, 1.0), 5.0);
      gl_FragColor = vec4(c * color, mix(uStrength, mix(${f(near)}, ${f(far)}, glance) * (1.0 - hfJoint) * mix(1.0, ${f(finish.near.mirror)}, uHfNear), hfHall));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  m.uniforms.uHfNear = state?.uniforms.uHfNear ?? { value: 0 };   // the floor's own: both change together
  m.needsUpdate = true;
  mirror.userData.tiles = true;
  if (without) {
    // both of the mirror's ways in: its own hook, and the stage's call ahead of the view (fx.js floorMirror says why)
    let list = null;
    const bare = draw => function (...a) {
      list ||= without().filter(Boolean);
      const shown = list.filter(o => o.visible);
      for (const o of shown) o.visible = false;
      try { return draw.apply(this, a); } finally { for (const o of shown) o.visible = true; }
    };
    mirror.onBeforeRender = bare(mirror.onBeforeRender);
    if (mirror.userData.renderMirror) mirror.userData.renderMirror = bare(mirror.userData.renderMirror);
    mirror.userData.withoutOverlays = true;
  }
  return mirror;
}
