// The finish of the halls' big flat faces (12/19/2026, Reed: the Unreal build's hall finish, on the site too).
// The hall's wall panels, its roof deck and the pads around it were each one even colour and sheen. This adds, in
// world space (built geometry has no UVs) and on top of whatever shader the material already has:
//   panels    joints every `module` metres along the wall and up it; each panel between them its own small step of tone
//             and sheen, set a hair out of plane and pillowed, the joint's two edges rounded
//   drift     a slow change of tone and sheen metres wide (the kit's grain tile, laid large)
//   weather   rain streaks, strongest under the wall's top, and dust in a band at its foot and thinly over the face
//   ribs      a ribbed-deck profile on faces that look up or down
//   slab      saw-cut joints on faces that look up, each bay its own small step of tone
// The numbers and the rules are the Unreal build's (its Tools/if_build/if_surface_fx.py and ue_if_surface_finish.py):
// the same module, the same cell hash, the same heights, in metres here and centimetres there, so a given panel is the
// lighter or the darker one in both. Two things it has that this leaves out: the screw heads along the inside joints
// and the paint's orange peel, both smaller than a pixel from where the site's cameras stand.
// A joint thinner than a pixel is drawn by the share of the pixel it covers, and a panel smaller than two pixels
// loses its step, so a far wall neither shimmers nor goes blotchy.
// Near the camera (12/23/2026, the campus at eye level): the values above were set for the view from the air, and from
// the ground the walls read as clean flat sheets. `near` gives more of each within `range` metres of the camera and
// nothing more beyond it, so the view from the air is the one it was; `splash` is the dirt thrown up from the ground
// onto the foot of everything finished (the plinth included), also near the camera only.
import * as THREE from 'three';
import { detailTexture } from '../kit.js';

const DEFAULTS = {
  attribute: false,           // read each vertex's strength from ifxFinish (tagFinish): > 0 a wall panel, < 0 drift only
  module: null,               // [along, up] metres between joints; null: no panels
  diag: false,                // joints where x + z is a multiple of the module (walls facing either way share one rule)
  joint: [0.016, 0.45, 0.3],  // the joint: width (m), the colour's factor in it, roughness added in it
  tone: 0, sheen: 0,          // per panel: how far its tone and its roughness step either way
  tilt: 0, pillow: 0,         // per panel: out of plane, and pillowed
  bevel: [0, 0.01],           // the joint's edges: how far they round, over what width (m)
  drift: null,                // [tile (m), tone, roughness]
  streak: null,               // [amount, length under the top (m), the wall's top (m)]
  dust: null,                 // [amount, band height (m), the wall's foot (m)]
  weatherTile: 14,            // metres of wall one weather tile covers
  dirt: [0.32, 0.30, 0.26],   // what streaks and dust blend the colour towards (linear)
  ribs: null,                 // [pitch (m), depth, shade]
  slab: null,                 // [pitch (m), joint width (m), the colour's factor in the joint, bay tone]
  near: null,                 // { tone, sheen, joint, streak, dust: how many times as much beside the camera; drip: runs under the joints; range: { value: Vector2(full within, none beyond) } }
  splash: null,               // [amount, band height (m), the ground (m)]: needs `near`
  plinth: null,               // the poured or precast foot below the panels: [joints every (m), joint width (m), tone a piece, runs from its top edge]: needs `near`, `splash`, `drift` and `dust` (whose foot is its top)
  soil: [0.125, 0.108, 0.086], // what the splash blends the colour towards (linear)
};
// The values. Heights are the building's own (tools/blender/build-campus-architecture.py): the plinth's top at 1.85 m,
// the wall's at the model height plus 0.15 m.
// range: the campus's own near range (campus-wear.js), on a desktop; without it the wall is as it was from everywhere
export const hallFacade = (height, range = null) => ({
  attribute: true, module: [6, 1.2], joint: [0.016, 0.45, 0.3], tone: 0.033, sheen: 0.06, tilt: 0.02, pillow: 0.012, bevel: [0.4, 0.01],
  drift: [40, 0.03, 0.07], streak: [0.17, 6, height + 0.15], dust: [0.12, 1.1, 1.85],
  ...(range ? { near: { tone: 3.4, sheen: 1.8, joint: 2.2, streak: 2.4, dust: 2.6, drip: 0.6, range }, splash: [0.62, 0.8, 0.15], plinth: [3, 0.014, 0.07, 0.5] } : {}),
});
// which of the hall's finishes take it, and how strongly (the pearl cladding about two thirds of the graphite's; the
// roof membrane and the plinth only the drift)
export const HALL_FINISHES = { 'Hall graphite wall panels': 1, 'Ceramic-coated pearl aluminum': 0.65, 'Hall roof membrane': -2, 'Honed concrete plinth': -1.5 };
// inside: the walls above the cut (panels every 3 m, joints at 2.3 m rises) and the roof deck
export const SHELL_WALL = { module: [3, 2.3], diag: true, joint: [0.018, 0.5, 0], tone: 0.045, sheen: 0.05, tilt: 0.012, pillow: 0.006, bevel: [0.35, 0.008], drift: [30, 0.05, 0.1] };
export const SHELL_DECK = { ribs: [0.2, 0.6, 0.3], drift: [20, 0.08, 0.1] };
export const HALL_PAD = { slab: [4.5, 0.02, 0.45, 0.06] };

const f = v => Number(v).toFixed(4);
const HELPERS = `
float pfHash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
// the share of a pixel a joint of width w covers: d the distance to its centre, a the pixel's size, s the spacing
vec2 pfCover(vec2 d, vec2 a, float w, vec2 s) {
  vec2 m = clamp((min(d + 0.5 * a, vec2(0.5 * w)) - max(d - 0.5 * a, vec2(-0.5 * w))) / a, 0.0, 1.0);
  return mix(m, vec2(w) / s, clamp(a / s * 4.0 - 1.0, 0.0, 1.0));
}`;
function body(o) {
  const lines = [`
    vec3 pfN = normalize(vPfNormal); vec3 pfA = abs(pfN);
    float pfVert = 1.0 - smoothstep(0.45, 0.6, pfA.y);
    float pfTone = 1.0; float pfRough = 0.0; float pfDirt = 0.0; float pfSoil = 0.0; vec3 pfBump = vec3(0.0);
    float pfK = ${o.attribute ? 'max(vPfK, 0.0)' : '1.0'}; float pfKd = ${o.attribute ? 'abs(vPfK)' : '1.0'};
    float pfU = ${o.diag ? 'vPfPos.x + vPfPos.z' : '(pfA.x > pfA.z ? vPfPos.z : vPfPos.x)'}; float pfY = vPfPos.y;
    vec2 pfPx = max(vec2(fwidth(pfU), fwidth(pfY)), vec2(1e-5));
    float pfNear = ${o.near ? '1.0 - smoothstep(uPfNear.x, uPfNear.y, length(vViewPosition))' : '0.0'};`];
  const more = k => o.near && o.near[k] > 1 ? ` * (1.0 + ${f(o.near[k] - 1)} * pfNear)` : '';
  if (o.module) {
    const [w, dark, rough] = o.joint, [bevel, bevelW] = o.bevel;
    lines.push(`
    vec2 pfM = vec2(${f(o.module[0])}, ${f(o.module[1])});
    vec2 pfQ = vec2(pfU, pfY) / pfM; vec2 pfCell = floor(pfQ); vec2 pfL = fract(pfQ) - 0.5;
    float pfSeen = clamp(1.5 - 2.0 * max(pfPx.x / pfM.x, pfPx.y / pfM.y), 0.0, 1.0) * pfVert * pfK;
    vec2 pfDj = (0.5 - abs(pfL)) * pfM;
    vec2 pfJ = pfCover(pfDj, pfPx, ${f(w)}${more('joint')}, pfM);
    float pfSeam = max(pfJ.x, pfJ.y) * pfVert * pfK;
    pfTone *= mix(1.0, ${f(dark)}, pfSeam) * (1.0 + (pfHash(pfCell) - 0.5) * 2.0 * ${f(o.tone)}${more('tone')} * pfSeen);
    pfRough += (pfHash(pfCell + 17.3) - 0.5) * 2.0 * ${f(o.sheen)}${more('sheen')} * pfSeen + pfSeam * ${f(rough)};
    vec3 pfT = pfA.x > pfA.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
    vec2 pfO = (vec2(pfHash(pfCell + 41.9), pfHash(pfCell + 77.7)) - 0.5) * 2.0 * ${f(o.tilt)} * pfSeen + pfL * 2.0 * ${f(o.pillow)} * pfSeen;
    vec2 pfE = 1.0 - smoothstep(vec2(${f(w / 2)}), vec2(${f(w / 2 + bevelW)}), pfDj);
    pfO += sign(pfL) * pfE * (1.0 - pfE) * 4.0 * clamp(1.5 - pfPx / ${f(bevelW)}, 0.0, 1.0) * ${f(bevel)} * pfVert * pfK;
    pfBump += pfT * pfO.x + vec3(0.0, 1.0, 0.0) * pfO.y;`);
  }
  if (o.drift) {
    lines.push(`
    vec2 pfW = mix(vPfPos.xz, vec2(pfU, pfY), pfVert) / ${f(o.drift[0])};
    pfTone *= 1.0 + (texture2D(uPfNoise, pfW).r - 0.5) * 2.0 * ${f(o.drift[1])} * pfKd;
    pfRough += (texture2D(uPfNoise, pfW + 0.37).r - 0.5) * 2.0 * ${f(o.drift[2])} * pfKd;`);
  }
  if (o.streak || o.dust || o.splash) {
    const [sa, sl, top] = o.streak || [0, 1, 0], [da, dh, base] = o.dust || [0, 1, 0], [pa, ph, ground] = (o.near && o.splash) || [0, 1, 0];
    lines.push(`
    vec4 pfWx = texture2D(uPfWeather, vec2(pfU, pfY) / ${f(o.weatherTile)});
    float pfTop = clamp(1.0 - (${f(top)} - pfY) / ${f(sl)}, 0.0, 1.0);
    float pfFoot = clamp(1.0 - (pfY - ${f(base)}) / ${f(dh)}, 0.0, 1.0);
    float pfStreak = pfWx.r * (0.25 + 0.75 * pfTop * pfTop) * ${f(sa)}${more('streak')} * pfVert;
    float pfDust = (pfFoot * pfFoot * (0.35 + 1.3 * pfWx.g) * pfVert + 0.25 * pfWx.g) * ${f(da)}${more('dust')};
    pfDirt = clamp((pfStreak + pfDust) * (0.75 + 0.5 * pfWx.b), 0.0, 1.0) * pfK;${pa ? `
    float pfLow = clamp(1.0 - (pfY - ${f(ground)}) / ${f(ph)}, 0.0, 1.0);
    pfSoil = clamp(pfLow * pfLow * (0.55 + 0.9 * pfWx.g) * (0.75 + 0.5 * pfWx.b) * ${f(pa)}, 0.0, 1.0) * pfVert * min(pfKd, 1.0) * pfNear;` : ''}${pa && o.plinth ? `
    // the plinth: cast in pieces, each its own tone, a joint between them, a mottled face, and runs from its top edge
    float pfPl = pfVert * pfNear * min(pfKd, 1.0) * step(pfK, 0.001) * step(pfY, ${f(base)});
    float pfPm = texture2D(uPfNoise, vec2(pfU, pfY) / 5.3).r * 0.6 + texture2D(uPfNoise, vec2(pfU, pfY) / 1.27 + 0.31).r * 0.4 - 0.5;
    float pfPq = pfU / ${f(o.plinth[0])};
    float pfPj = pfCover(vec2((0.5 - abs(fract(pfPq) - 0.5)) * ${f(o.plinth[0])}), vec2(pfPx.x), ${f(o.plinth[1])}, vec2(${f(o.plinth[0])})).x * pfPl;
    float pfPw = pfWx.r * (0.35 + 0.65 * clamp(1.0 - (${f(base)} - pfY) / 1.3, 0.0, 1.0)) * ${f(o.plinth[3])} * pfPl;
    pfTone *= mix(1.0, 0.42, pfPj) * (1.0 + ((pfHash(vec2(floor(pfPq), 5.0)) - 0.5) * 2.0 * ${f(o.plinth[2])} + pfPm * 0.3) * pfPl * clamp(1.5 - 2.0 * pfPx.x / ${f(o.plinth[0])}, 0.0, 1.0));
    pfTone *= 1.0 - 0.45 * pfPw;
    pfRough += pfPj * 0.2;` : ''}${o.near?.drip && o.module ? `
    // short runs under some of the horizontal joints, where water sheds off the panel above
    float pfDrip = pfWx.r * pow(clamp(pfL.y + 0.5, 0.0, 1.0), 1.5) * smoothstep(0.42, 0.62, pfWx.g) * ${f(o.near.drip)} * pfVert * pfK * pfNear;
    pfDirt = clamp(pfDirt + pfDrip * (0.75 + 0.5 * pfWx.b), 0.0, 1.0);` : ''}
    pfRough += max(pfDirt, pfSoil) * 0.25;`);
  }
  if (o.ribs) {
    const [pitch, depth, shade] = o.ribs;
    lines.push(`
    float pfLvl = 1.0 - pfVert; float pfRr = fract(vPfPos.x / ${f(pitch)});
    float pfRs = clamp(1.5 - 3.0 * max(fwidth(vPfPos.x), 1e-5) / ${f(pitch)}, 0.0, 1.0) * pfLvl;
    pfTone *= 1.0 - ${f(shade)} * pfLvl * mix(0.4, smoothstep(0.25, 0.35, pfRr) - smoothstep(0.65, 0.75, pfRr), pfRs);
    pfBump += vec3(1.0, 0.0, 0.0) * ${f(depth)} * pfRs * (smoothstep(0.25, 0.30, pfRr) * (1.0 - smoothstep(0.30, 0.35, pfRr))
      - smoothstep(0.65, 0.70, pfRr) * (1.0 - smoothstep(0.70, 0.75, pfRr)));`);
  }
  if (o.slab) {
    const [pitch, w, dark, bay] = o.slab;
    lines.push(`
    float pfUp = smoothstep(0.8, 0.95, pfN.y);
    vec2 pfSq = vPfPos.xz / ${f(pitch)}; vec2 pfSd = abs(fract(pfSq + 0.5) - 0.5) * ${f(pitch)};
    vec2 pfSa = max(vec2(length(vec2(dFdx(vPfPos.x), dFdy(vPfPos.x))), length(vec2(dFdx(vPfPos.z), dFdy(vPfPos.z)))), vec2(1e-5));
    vec2 pfSm = pfCover(pfSd, pfSa, ${f(w)}, vec2(${f(pitch)}));
    float pfSs = clamp(1.5 - 2.0 * max(pfSa.x, pfSa.y) / ${f(pitch)}, 0.0, 1.0);
    pfTone *= mix(1.0, ${f(dark)}, max(pfSm.x, pfSm.y) * pfUp) * (1.0 + (pfHash(floor(pfSq)) - 0.5) * 2.0 * ${f(bay)} * pfSs * pfUp);`);
  }
  lines.push(`
    diffuseColor.rgb *= pfTone;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${o.dirt.map(f).join(', ')}), pfDirt);${o.near && o.splash ? `
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${o.soil.map(f).join(', ')}), pfSoil);` : ''}`);
  return lines.join('');
}
// Adds the finish to a compiled shader's source. Exported for the test: the hooks are three's own chunk names, and a
// three update that moved them would otherwise leave the walls plain without a word.
export function patchShader(shader, o) {
  if (o.drift) shader.uniforms.uPfNoise = { value: detailTexture('grain') };
  if (o.streak || o.dust || o.splash) shader.uniforms.uPfWeather = { value: weatherTexture() };
  if (o.near) shader.uniforms.uPfNear = o.near.range;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vPfPos;\nvarying vec3 vPfNormal;${o.attribute ? '\nattribute float ifxFinish;\nvarying float vPfK;' : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 pfp = vec4(transformed, 1.0); vec3 pfn = objectNormal;
      #ifdef USE_INSTANCING
        pfp = instanceMatrix * pfp; pfn = mat3(instanceMatrix) * pfn;
      #endif
      pfp = modelMatrix * pfp; vPfPos = pfp.xyz; vPfNormal = normalize(mat3(modelMatrix) * pfn);${o.attribute ? '\n      vPfK = ifxFinish;' : ''}`);
  const F = shader.fragmentShader;
  // a palette material (campus-palette.js) has already replaced the roughness chunk with its own line
  const rough = F.includes('#include <roughnessmap_fragment>') ? '#include <roughnessmap_fragment>' : 'float roughnessFactor = vIfxRM.x;';
  shader.fragmentShader = F
    .replace('#include <common>', `#include <common>\nvarying vec3 vPfPos;\nvarying vec3 vPfNormal;${o.attribute ? '\nvarying float vPfK;' : ''}`
      + `${o.drift ? '\nuniform sampler2D uPfNoise;' : ''}${o.streak || o.dust || o.splash ? '\nuniform sampler2D uPfWeather;' : ''}${o.near ? '\nuniform vec2 uPfNear;' : ''}${HELPERS}`)
    .replace('#include <color_fragment>', `#include <color_fragment>${body(o)}`)
    .replace(rough, `${rough}\n    roughnessFactor = clamp(roughnessFactor + pfRough, 0.04, 1.0);`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n    normal = normalize(normal + mat3(viewMatrix) * pfBump);');
  const V = shader.vertexShader, G = shader.fragmentShader;
  if (!V.includes('vPfPos = pfp.xyz') || !G.includes('pfCover(vec2 d') || !G.includes('diffuseColor.rgb *= pfTone')
    || !G.includes('roughnessFactor + pfRough') || !G.includes('* pfBump')) throw new Error('panel finish: shader hooks moved');
  return shader;
}
// Puts the finish on a material, after any shader patch it already carries (the kit's surface detail, a palette).
export function panelFinish(mat, options) {
  const o = { ...DEFAULTS, ...options }, before = mat.onBeforeCompile, keyBefore = mat.customProgramCacheKey;
  // the near range is a uniform the campus moves with the render tier: the program is the same whatever it holds
  const key = JSON.stringify(o, (k, v) => k === 'range' ? undefined : v);
  mat.onBeforeCompile = function (shader, renderer) { before.call(this, shader, renderer); patchShader(shader, o); };
  mat.customProgramCacheKey = function () { return `${keyBefore.call(this)}|panel-finish-${key}`; };
  mat.userData = { ...mat.userData, panelFinish: o };
  return mat;
}
// The strength each vertex of a part takes (see `attribute`). Every part of an assembly needs it, the plain ones 0,
// since parts merge only when they carry the same attributes.
export function tagFinish(geometry, strength) {
  geometry.setAttribute('ifxFinish', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(strength), 1));
  return geometry;
}

// The weather tile: R rain streaks (thin runs down the wall, in groups, with clean wall between), G dust blotches
// around a mean of one half, B a fine grain that breaks a streak's edge. Drawn once, when a shader first asks: it tiles
// (every run and every blotch wraps), and its mipmaps average the streaks away at a distance.
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function lattice(cells, seed) {
  const r = rng(seed), v = Array.from({ length: cells * cells }, () => r()), sm = t => t * t * (3 - 2 * t);
  const at = (i, j) => v[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
  return (x, y) => {
    const fx = x * cells, fy = y * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
}
export function weatherPixels(n = 512) {
  const r = rng(1218), streak = new Float32Array(n * n), group = lattice(3, 5), blot = lattice(5, 7), mid = lattice(22, 9), fine = lattice(96, 11);
  for (let i = 0; i < 420; i++) {
    const wide = i % 6 === 0, x = r() * n, y0 = r() * n, len = (0.12 + r() * 0.3) * n, w = wide ? 3 + r() * 5 : 0.6 + r() * 1.2;
    const k = (wide ? 0.25 : 0.55) * (0.4 + 0.6 * r()) * Math.max(0, Math.min(1, (group(x / n, y0 / n) - 0.38) * 5));
    if (k <= 0.01) continue;
    const half = Math.ceil(w * 2);
    for (let yy = 0; yy < len; yy++) {      // a run starts sharp at its head and thins out down the wall
      const a = k * Math.min(1, yy / 4) * (1 - yy / len) ** 1.5, row = (Math.floor(y0 + yy) % n + n) % n;
      for (let dx = -half; dx <= half; dx++) streak[row * n + ((Math.floor(x) + dx) % n + n) % n] += a * Math.exp(-(dx * dx) / (w * w));
    }
  }
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = (y * n + x) * 4, u = x / n, v = y / n;
    data[k] = Math.min(1, streak[y * n + x]) * 255;
    data[k + 1] = (0.5 + (blot(u, v) - 0.5) + 0.4 * (mid(u, v) - 0.5)) * 255;
    data[k + 2] = (0.5 + 0.8 * (fine(u, v) - 0.5)) * 255;
    data[k + 3] = 255;
  }
  return data;
}
let weather;
export function weatherTexture() {
  if (weather) return weather;
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n);
  img.data.set(weatherPixels(n)); g.putImageData(img, 0, 0);
  weather = new THREE.CanvasTexture(c); weather.wrapS = weather.wrapT = THREE.RepeatWrapping; weather.anisotropy = 8;
  return weather;
}
