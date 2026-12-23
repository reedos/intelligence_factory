// The campus ground: grass, in world space (12/22/2026, Reed: graphics that stand beside the best games; from near the
// ground the campus read as a model on a flat green sheet). One shader on the four things that make up the ground:
//   terrain   the 9 km plane with the crop patchwork (campus-detail.js terrainTexture)
//   meadow    the feathered quad over the compound, 8 cm up, which people and tufts stand on
//   lawn      the planted beds and mounds (campus-landscape-plan.js), through the Builder, which strips UVs
// What grows is worked out from the world position alone, so the three agree where they meet, at three scales:
//   blades    fine streaks with a lean, one tile every few metres, drawn twice at two sizes and two turns so the tile
//             does not show; they also bend the normal, so the low sun rakes across them
//   patches   0.2 to 40 m: clumps, drier and greener growth, low relief, small bare spots in the dry patches
//   fields    the picture each material already had (the crop patchwork, the meadow's feathered edge), untouched
// Lawns are mown: finer blades, a third of the meadow's spread, no bare ground, and mowing stripes, which like real ones
// come from the lean of the blades and so are light looking one way along them and dark the other. A lawn's rim takes
// the meadow's look below 17 cm, so a bed rises out of the meadow with no outline.
// Every scale is a mipmapped, anisotropically filtered texture whose channels all average one half, and every term
// multiplies the colour by one plus or minus: far off each fades to exactly the colour the material had, so the view
// from the air keeps its tone, and nothing shimmers. The stripes, which are worked out, fade by the pixel's size.
// Phones get the patches only: two lookups, no relief, no blades.
import * as THREE from 'three';
import { TEX } from '../app/render-quality.js';

export const GROUND = {
  meadow: { x: -70, y: 0.08, z: -40, w: 1160, d: 660, feather: [30 / 512, 24 / 256] },   // as campusMeadow drew it
  patch: [31, 173, 6.3],         // metres a patch tile covers: clumps and relief, wide patches, bare spots
  blade: { meadow: [3.1, 8.3], lawn: [1.9, 5.1] },   // metres a blade tile covers, fine and coarse
  clump: 0.34, dry: [0.25, 0.09, -0.19],             // tone a clump shifts; what dry growth adds to each channel
  soften: 0.8,                   // mip levels the patch tile is read blurrier by: from the air its smallest clumps
                                 // would sit at a pixel or two, which reads as grain rather than as land
  lift: 1.2,                     // light added where the blades show, for the dark between them (see growth())
  blades: [0.5, 0.34], relief: [0.5, 0.42, 0.3],     // blade tone, fine and coarse; slope from fine and coarse blades and from clumps
  lawnWild: 0.22,                // how much of the meadow's spread a lawn keeps
  rim: [0.08, 0.17],             // heights (m) between which a bed turns from meadow to lawn
  stripe: 1.6, stripeTone: [0.02, 0.085], stripeLean: 0.07,   // a mower's width (m); tone either way, plain and by view; lean
  stripeAcross: [0.5, 0.866],    // the way the bands repeat (unit, x and z): the mower ran 30 degrees off east-west
  soil: [0.040, 0.035, 0.026],   // bare ground, linear: a dark, dull brown
  meadowColor: [48, 67, 58],     // the meadow's own colour, sRGB bytes (its picture adds a slow wave of +-5)
};

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// tileable value noise: octaves [cells across the tile, weight], summed into a Float32Array n x n
function fbm(n, octaves, r) {
  const out = new Float32Array(n * n), sm = t => t * t * (3 - 2 * t);
  for (const [cells, w] of octaves) {
    const v = Float32Array.from({ length: cells * cells }, () => r()), k = cells / n;
    for (let y = 0; y < n; y++) {
      const fy = y * k, y0 = Math.floor(fy), ty = sm(fy - y0), r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < n; x++) {
        const fx = x * k, x0 = Math.floor(fx), tx = sm(fx - x0), c0 = x0 % cells, c1 = (x0 + 1) % cells;
        out[y * n + x] += w * ((v[r0 + c0] * (1 - tx) + v[r0 + c1] * tx) * (1 - ty) + (v[r1 + c0] * (1 - tx) + v[r1 + c1] * tx) * ty);
      }
    }
  }
  return out;
}
// to a mean of one half and the given spread, so "one plus or minus" in the shader is exact
function centered(a, spread) {
  const n = a.length; let m = 0, s = 0;
  for (let i = 0; i < n; i++) m += a[i]; m /= n;
  for (let i = 0; i < n; i++) s += (a[i] - m) ** 2; s = Math.sqrt(s / n) || 1;
  for (let i = 0; i < n; i++) a[i] = 0.5 + (a[i] - m) / s * spread;
  for (let pass = 0; pass < 4; pass++) {         // the clamp moves the mean a hair: centre again
    let sum = 0;
    for (let i = 0; i < n; i++) { a[i] = Math.min(1, Math.max(0, a[i])); sum += a[i]; }
    const d = 0.5 - sum / n; if (Math.abs(d) < 1e-5) break;
    for (let i = 0; i < n; i++) a[i] = Math.min(1, Math.max(0, a[i] + d));
  }
  return a;
}
// the slope of a height field (it wraps), both ways, to the given spread about one half
function slopes(h, n, spread) {
  const sx = new Float32Array(n * n), sz = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    sx[i] = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n];
    sz[i] = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
  }
  let s = 0; for (let i = 0; i < sx.length; i++) s += sx[i] * sx[i] + sz[i] * sz[i]; s = Math.sqrt(s / (2 * sx.length)) || 1;
  for (let i = 0; i < sx.length; i++) { sx[i] = Math.min(1, Math.max(0, 0.5 + sx[i] / s * spread)); sz[i] = Math.min(1, Math.max(0, 0.5 + sz[i] / s * spread)); }
  return [sx, sz];
}
function pack(n, channels) {
  const data = new Uint8Array(n * n * 4);
  // rounded down after a spread-out offset, so a flat stretch still averages its true value
  for (let c = 0; c < 4; c++) { const a = channels[c]; for (let i = 0; i < n * n; i++) data[i * 4 + c] = Math.min(255, Math.floor(a[i] * 255 + ((i + c * 7919) * 0.6180339887) % 1)); }
  return data;
}
// The patch tile. R clumps (a quarter metre to two metres at the first size), G slow change (dryness), B and A the slope
// of the clumps' height.
export function patchPixels(n = 512, seed = 4127) {
  const r = rng(seed);
  const clump = centered(fbm(n, [[16, 0.34], [32, 0.3], [64, 0.22], [128, 0.14]], r), 0.17);
  const slow = centered(fbm(n, [[3, 0.5], [6, 0.3], [12, 0.2]], r), 0.17);
  const [sx, sz] = slopes(fbm(n, [[12, 0.4], [24, 0.3], [48, 0.2], [96, 0.1]], r), n, 0.16);
  return pack(n, [clump, slow, sx, sz]);
}
// The blade tile: some tens of thousands of blades laid over one another, the higher hiding the lower, each a tapering,
// slightly curved streak that rises from root to tip; over half lean one way, as grass does. R tone (deep between the
// blades is dark, tips are light), G how dry the blade is, B and A the slope of the blades' height. It wraps, and it
// is even at every scale above a hand's width, so its small mipmaps are flat and the tile cannot be seen from far off.
export function bladePixels(n = 1024, seed = 1222) {
  const r = rng(seed), N = n * n, height = new Float32Array(N), tone = new Float32Array(N).fill(0.16), dry = new Float32Array(N).fill(0.62);
  const k = n / 1024, count = Math.round(N / 36 * 2.6), lean = 0.9;
  for (let b = 0; b < count; b++) {
    const x0 = r() * n, y0 = r() * n, len = (10 + 20 * r() * r()) * k, w = (1.1 + 1.3 * r()) * k;
    const a = r() < 0.58 ? lean + (r() + r() + r() - 1.5) * 0.9 : r() * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    const curve = (r() - 0.5) * 0.7, h0 = 0.12 + 0.25 * r(), h1 = 0.5 + 0.5 * r(), shade = 0.55 + 0.5 * r(), straw = r() < 0.14 ? 0.75 + 0.25 * r() : 0.3 * r();
    const steps = Math.ceil(len / 0.85), tint = shade, mask = n - 1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, side = curve * t * t * len;
      const cx = x0 + dx * len * t - dy * side - 0.5, cy = y0 + dy * len * t + dx * side - 0.5;
      const hw = w * 0.5 * (1 - 0.8 * t * t) + 0.5, hgt = h0 + (h1 - h0) * t, lit = tint * (0.45 + 0.75 * hgt);
      const ix = Math.round(cx), iy = Math.round(cy);
      for (let oy = -1; oy <= 1; oy++) {
        const py = iy + oy, ey = py - cy, row = (py & mask) * n;       // n is a power of two: the tile wraps by masking
        for (let ox = -1; ox <= 1; ox++) {
          const px = ix + ox, ex = px - cx, cov = hw - Math.sqrt(ex * ex + ey * ey);
          if (cov <= 0.15) continue;
          const c = cov < 1 ? cov : 1, i = row + (px & mask), hh = hgt * (0.55 + 0.45 * c);
          if (hh > height[i]) { height[i] = hh; tone[i] = lit * (0.6 + 0.4 * c); dry[i] = straw; }
        }
      }
    }
  }
  const [sx, sz] = slopes(height, n, 0.17);
  return pack(n, [centered(tone, 0.2), centered(dry, 0.17), sx, sz]);
}
// The meadow's picture, pixel for pixel as campusMeadow (campus-landscape.js) drew it on a canvas: one green with a
// slow wave, fading to nothing at the quad's edge.
export function meadowPixels(w = 512, h = 256) {
  const data = new Uint8Array(w * h * 4), [c0, c1, c2] = GROUND.meadowColor;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i & ~1, y = (h - 1 - j) & ~1;                 // the canvas drew 2 x 2 blocks, and a canvas's first row is the top
    const edge = Math.min(x / 30, (w - x) / 30, y / 24, (h - y) / 24, 1);
    const v = Math.round(c0 + Math.sin(x * .071 + y * .12) * Math.sin(y * .047 - x * .035) * 5), k = (j * w + i) * 4;
    data[k] = v; data[k + 1] = v + c1 - c0; data[k + 2] = v + c2 - c0; data[k + 3] = Math.round(Math.max(0, edge) * 255);
  }
  return data;
}
const tiles = new Map();
function tile(name, n, pixels) {
  if (!tiles.has(name)) {
    const t = new THREE.DataTexture(pixels(n), n, n, THREE.RGBAFormat);
    t.name = `Campus ground ${name}`; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = Math.max(TEX.anisotropy, 8); t.needsUpdate = true;
    tiles.set(name, t);
  }
  return tiles.get(name);
}
export const groundTiles = mobile => mobile ? { patch: tile('patches (phone)', 256, patchPixels) } : { patch: tile('patches', 512, patchPixels), blade: tile('blades', 1024, bladePixels) };

const f = v => Number(v).toFixed(4), v3 = a => `vec3(${a.map(f).join(', ')})`;
const srgb = b => { const c = b / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
// The growth at a point, as GLSL. `kind` is terrain, meadow or lawn; a phone leaves out the blades, the relief and the
// bare spots. Declares gSlope (dh/dx, dh/dz), which the normal takes after three's own normal code.
function growth(kind, mobile) {
  const G = GROUND, lawn = kind === 'lawn', [t1, t2] = lawn ? G.blade.lawn : G.blade.meadow;
  const lines = [`
    vec2 gp = vGrPos.xz;
    float gLawn = ${lawn ? `smoothstep(${f(G.rim[0])}, ${f(G.rim[1])}, vGrPos.y)` : '0.0'};
    float gWild = 1.0 - ${f(1 - G.lawnWild)} * gLawn;
    vec3 gCol = ${lawn ? `mix(${v3(G.meadowColor.map(srgb))}, diffuseColor.rgb, gLawn)` : 'diffuseColor.rgb'};
    vec4 gA = texture2D(uGrPatch, gp / ${f(G.patch[0])}, ${f(G.soften)});
    vec4 gB = texture2D(uGrPatch, vec2(gp.y, -gp.x) / ${f(G.patch[1])} + vec2(0.37, 0.11), ${f(G.soften)});
    float gDry = (gB.g - 0.5) * 0.5 + (gA.g - 0.5) * 1.4;
    gCol *= 1.0 + ((gA.r - 0.5) + (gB.r - 0.5) * 0.8) * ${f(G.clump * 2)} * gWild;
    vec2 gSlope = vec2(0.0);`];
  if (!mobile) lines.push(`
    vec4 g1 = texture2D(uGrBlade, gp / ${f(t1)});
    vec4 g2 = texture2D(uGrBlade, vec2(0.8 * gp.x + 0.6 * gp.y, 0.8 * gp.y - 0.6 * gp.x) / ${f(t2)} + vec2(0.21, 0.57));
    gDry += ((g1.g - 0.5) * 0.9 + (g2.g - 0.5) * 0.6);
    // the tone the blades add, and a lift by its square: deep between the blades reads darker than the flat colour did,
    // and the square is nothing once the blades have blurred away, so it changes no far view
    float gBl = ((g1.r - 0.5) * ${f(G.blades[0] * 2)} + (g2.r - 0.5) * ${f(G.blades[1] * 2)}) * mix(1.0, 0.75, gLawn);
    gCol *= 1.0 + gBl + ${f(G.lift)} * gBl * gBl;
    vec2 gS2 = g2.ba - 0.5;
    gSlope = (g1.ba - 0.5) * ${f(G.relief[0] * 2)} + vec2(0.8 * gS2.x - 0.6 * gS2.y, 0.6 * gS2.x + 0.8 * gS2.y) * ${f(G.relief[1] * 2)}
      + (gA.ba - 0.5) * ${f(G.relief[2] * 2)} * gWild;`);
  lines.push(`
    gCol *= 1.0 + gDry * gWild * ${v3(G.dry)};`);
  if (!mobile && !lawn) lines.push(`
    vec4 gC = texture2D(uGrPatch, vec2(-gp.y, gp.x) / ${f(G.patch[2])} + vec2(0.61, 0.83), ${f(G.soften)});
    float gBare = smoothstep(0.74, 0.82, gC.r) * smoothstep(0.03, 0.2, (gB.g - 0.5) * 0.5 + (gA.g - 0.5) * 1.4);
    gCol = mix(gCol, ${v3(G.soil)} * (0.6 + 0.8 * g1.r), gBare * 0.7);
    gSlope *= 1.0 - 0.5 * gBare;`);
  if (lawn) lines.push(`
    // mowing stripes: bands a mower wide where the blades lean one way and then the other
    vec2 gAcross = vec2(${f(G.stripeAcross[0])}, ${f(G.stripeAcross[1])}); vec2 gAlong = vec2(gAcross.y, -gAcross.x);
    float gU = dot(gp, gAcross);
    float gPx = max(fwidth(gU), 1e-5) / ${f(G.stripe)};
    float gTri = abs(fract((gU + (gB.r - 0.5) * 1.4) / ${f(G.stripe * 2)}) - 0.5) * 4.0 - 1.0;
    float gBand = clamp(gTri / max(gPx * 3.0, 0.08), -1.0, 1.0) * (1.0 - smoothstep(0.3, 0.8, gPx)) * gLawn;
    vec2 gView = normalize(cameraPosition.xz - gp + vec2(1e-4));
    gCol *= 1.0 + gBand * (${f(G.stripeTone[0])} - ${f(G.stripeTone[1])} * dot(gView, gAlong));${mobile ? '' : `
    gSlope += gAlong * gBand * ${f(G.stripeLean)};`}`);
  // a bent normal is shorter along the light than the flat one by its own length: give that back, so the relief shifts
  // light from one side of a blade to the other and takes none away
  if (!mobile) lines.push(`
    gCol *= sqrt(1.0 + dot(gSlope, gSlope));`);
  lines.push(`
    diffuseColor.rgb = gCol;`);
  return lines.join('');
}
// Adds the growth to a compiled standard shader. Exported for the test: the hooks are three's own chunk names, and a
// three update that moved them would otherwise leave the ground plain without a word.
export function patchGroundShader(shader, { kind = 'meadow', mobile = false } = {}) {
  const T = groundTiles(mobile);
  shader.uniforms.uGrPatch = { value: T.patch };
  if (!mobile) shader.uniforms.uGrBlade = { value: T.blade };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGrPos;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 grp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        grp = instanceMatrix * grp;
      #endif
      vGrPos = (modelMatrix * grp).xyz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vGrPos;\nuniform sampler2D uGrPatch;${mobile ? '' : '\nuniform sampler2D uGrBlade;'}`)
    .replace('#include <map_fragment>', `#include <map_fragment>${growth(kind, mobile)}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${mobile ? '' : '\n    normal = normalize(normal - mat3(viewMatrix) * vec3(gSlope.x, 0.0, gSlope.y));'}`);
  const V = shader.vertexShader, F = shader.fragmentShader;
  if (!V.includes('vGrPos = (modelMatrix * grp).xyz') || !F.includes('diffuseColor.rgb = gCol') || (!mobile && !F.includes('vec3(gSlope.x, 0.0, gSlope.y)'))) throw new Error('campus ground: shader hooks moved');
  return shader;
}
// Puts the growth on a standard material that has no shader patch of its own.
export function groundMaterial(mat, { kind = 'meadow', mobile = false } = {}) {
  mat.onBeforeCompile = shader => { patchGroundShader(shader, { kind, mobile }); };
  mat.customProgramCacheKey = () => `campus-ground-1-${kind}-${mobile ? 'phone' : 'full'}`;
  mat.userData = { ...mat.userData, campusGround: { kind, mobile } };
  return mat;
}

// The terrain plane and the meadow over the compound. `terrainMap` is the crop patchwork.
export function campusGround(scene, { terrainMap, mobile = false } = {}) {
  const M = GROUND.meadow;
  groundTiles(mobile);          // drawn now, with the level, rather than at the first frame
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000),
    groundMaterial(new THREE.MeshStandardMaterial({ map: terrainMap, roughness: 0.97 }), { kind: 'terrain', mobile }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.name = 'Campus terrain';
  const picture = new THREE.DataTexture(meadowPixels(), 512, 256, THREE.RGBAFormat);
  picture.colorSpace = THREE.SRGBColorSpace; picture.wrapS = picture.wrapT = THREE.ClampToEdgeWrapping;
  picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.generateMipmaps = true;
  picture.anisotropy = TEX.anisotropy; picture.needsUpdate = true;
  const meadow = new THREE.Mesh(new THREE.PlaneGeometry(M.w, M.d),
    groundMaterial(new THREE.MeshStandardMaterial({ map: picture, transparent: true, depthWrite: false, roughness: 1 }), { kind: 'meadow', mobile }));
  meadow.rotation.x = -Math.PI / 2; meadow.position.set(M.x, M.y, M.z); meadow.receiveShadow = true;
  meadow.name = 'Feathered campus meadow';
  // Before every other see-through thing, whatever the camera's side: the lamp pools, the contact shade and the power
  // glow lie on it and write no depth either, so drawn after them the meadow would paint them out.
  meadow.renderOrder = -1;
  scene.add(ground, meadow);
  return { ground, meadow };
}
