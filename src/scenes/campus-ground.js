// The campus ground: grass, in world space (12/22/2026, Reed: graphics that stand beside the best games; from near the
// ground the campus read as a model on a flat green sheet). One shader on the four things that make up the ground:
//   terrain   the 9 km plane with the crop patchwork (campus-detail.js terrainTexture)
//   meadow    the feathered quad over the compound, 8 cm up, which people and tufts stand on
//   lawn      the planted beds and mounds (campus-landscape-plan.js), through the Builder, which strips UVs
// What grows is worked out from the world position alone, so the three agree where they meet, at three scales:
//   blades    fine streaks with a lean, one tile every few metres, drawn twice at two sizes and two turns so the tile
//             does not show; they also bend the normal, so the low sun rakes across them
//   patches   5 cm to 40 m: tufts, clumps, drier and greener growth, low relief, small bare spots in the dry patches;
//             the clumps and the wide growth fade to a third beyond a few hundred metres, so the air view stays calm
//   fields    the picture each material already had (the crop patchwork, the meadow's feathered edge), untouched
// Lawns are mown: finer blades, a third of the meadow's spread, no bare ground, and mowing stripes, which like real ones
// come from the lean of the blades and so are light looking one way along them and dark the other. A lawn's rim takes
// the meadow's look below 17 cm, so a bed rises out of the meadow with no outline.
// Every scale is a mipmapped, anisotropically filtered texture whose channels all average one half, and every term
// multiplies the colour by one plus or minus: far off each fades to exactly the colour the material had, so the view
// from the air keeps its tone, and nothing shimmers. The stripes, which are worked out, fade by the pixel's size.
// Phones get the patches only: two lookups, no relief, no blades.
// Near a low camera, on a desktop at the two best render tiers, the grass also grows: a quarter of a million blades
// that follow the camera (grassBlades below), each the colour of the ground under its root. They stand on the meadow
// and, short and even, on the lawns and mounds (lawnHeights below says how high those stand). The blades are drawn after
// every other solid thing and mark their pixels in the stencil, so the shade and soft shadows painted on the ground
// under people, cars and poles can be painted over the blades too (campus-grounding.js).
import * as THREE from 'three';
import { TEX } from '../app/render-quality.js';
import { hasSiteConstruction, siteConstructionGeometry } from './site-blender-construction.js';
import { groundTop } from './campus-landscape-plan.js';

export const GROUND = {
  meadow: { x: -70, y: 0.08, z: -40, w: 1160, d: 660, feather: [30 / 512, 24 / 256] },   // as the old canvas meadow was drawn
  patch: [31, 173, 6.3],         // metres a patch tile covers: clumps and relief, wide patches, bare spots
  blade: { meadow: [3.1, 8.3], lawn: [1.9, 5.1] },   // metres a blade tile covers, fine and coarse
  clump: 0.34, dry: [0.25, 0.09, -0.19],             // tone a clump shifts; what dry growth adds to each channel
  soften: 0.8,                   // mip levels the patch tile is read blurrier by: from the air its smallest clumps
                                 // would sit at a pixel or two, which reads as grain rather than as land
  // From the air the patches calm down: full strength within `air[0]` metres of the camera, `air[2]` of it beyond
  // `air[1]`. The widest patches are tens of metres across and no filter averages those away, so at full strength the
  // opening view's ground moved up to 3.3 percent from today's patch by patch in sRGB, 5 in linear light (the limit
  // is 3); at a third it is within 2.
  air: [200, 700, 0.3],
  // Tufts, 5 to 40 cm: the tone and slope the smallest patch tile adds. Past the standing blades, and from a few
  // metres up, the blade tile has blurred to nothing and the clumps are metres wide; without this the grass between
  // read as a cloudy sheet.
  tuft: 0.5, tuftRelief: 0.34, lawnTuft: 0.45,
  // Seen within a few degrees of the ground a clump or a patch a metre across is a streak a pixel tall, and a field of
  // those streaks reads as ripples on water (the meadow beyond the standing blades did, 12/23/2026). So the clumps,
  // the dry and green patches, the tufts and their relief fade to `low[2]` of themselves as the sine of the view's
  // angle to the ground falls from `low[1]` to `low[0]` (0.03 is 1.7 degrees, 0.14 is 8). From the air nothing changes.
  low: [0.03, 0.14, 0.33],
  lift: 1.2,                     // light added where the blades show, for the dark between them (see growth())
  blades: [0.5, 0.34], relief: [0.5, 0.42, 0.3],     // blade tone, fine and coarse; slope from fine and coarse blades and from clumps
  lawnWild: 0.22,                // how much of the meadow's spread a lawn keeps
  rim: [0.08, 0.17],             // heights (m) between which a bed turns from meadow to lawn
  stripe: 1.6, stripeTone: [0.02, 0.085], stripeLean: 0.07,   // a mower's width (m); tone either way, plain and by view; lean
  stripeAcross: [0.5, 0.866],    // the way the bands repeat (unit, x and z): the mower ran 30 degrees off east-west
  soil: [0.036, 0.034, 0.027],   // bare ground, linear: a dark, dull brown
  meadowColor: [48, 67, 58],     // the meadow's own colour, sRGB bytes (its picture adds a slow wave of +-5)
  lawnColor: [48, 78, 67],       // the lawns' and mounds' own colour (campus-architecture.js `planted`, 0x304e43)
  // The blades near a low camera. Three squares of them move with the camera, each wider and sparser than the one
  // inside it, the widest out to 64 m with broad blades that fade into the ground's own colour; each blade
  // is one triangle. `cap` is the height no tip passes: the paving's top is at 0.19 m everywhere and the contact shade
  // round the halls lies at 0.17, so blades that stop below both need no map of where the paving is. Off the meadow
  // the cap is `capOff`: a bigger campus lays the pads of its further halls on the terrain east of the meadow, their
  // tops at 0.15 (measured 12/22/2026 on every chip generation, 300 MW, 1 GW, 5 GW and the battery and chiller sites).
  // `sway`: how far a tip moves in the wind, as a share of the blade's height; `gust`: the wave that crosses the field
  // (radians a metre east and south, radians a second). `pixel`: a blade is never drawn thinner than this many radians
  // of the view (a pixel and a half at 1080p); one held wider than it is loses its own tone by the same share, and
  // every blade loses it toward the square's edge, so the last blades are the colour of the ground they stand on.
  // The third square is sparse and wide: tufts, out to about 64 m. A blade standing 13 cm tall covers three times the
  // height on screen that a metre of ground does at that distance, so ten to the square metre still cover the ground;
  // without them the blades ended on a line 24 m out and the meadow beyond was a smooth sheet (12/23/2026). `far`:
  // between these distances a blade loses up to `farTone` of its own tone, so the last ones are faint.
  ring: { tiles: [9, 26, 70], count: [88000, 124000, 36000], ahead: 0.42, height: 0.1, cap: 0.165, capOff: 0.13, width: [0.011, 0.021, 0.05],
    // On a lawn or a mound the same blades stand on its surface, short and even: `lawn` their height (m), `lawnTip`
    // the most a tip stands over the surface, `lawnWidth` their width as a share of a meadow blade's, `lawnLean` their
    // lean likewise. `lawnTexel`: metres a texel of the map of the lawns' heights covers at its finest.
    lawn: 0.05, lawnTip: 0.065, lawnWidth: 0.75, lawnLean: 0.45, lawnTexel: 0.75,
    low: 7, high: 12, tone: [0.86, 1.2], sway: 0.16, gust: [0.21, 0.13, 1.25], pixel: 0.0011, far: [18, 60], farTone: 0.6,
    mark: 1, order: 20 },        // the stencil value a blade's pixel carries; the blades' place among the solid things (last)
};

export const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// tileable value noise: octaves [cells across the tile, weight], summed into a Float32Array n x n
export function fbm(n, octaves, r) {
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
export function centered(a, spread) {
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
export function slopes(h, n, spread) {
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
export function pack(n, channels) {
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
// The meadow's picture, pixel for pixel as the old meadow (campusMeadow, removed 12/23/2026) drew it on a canvas: one green with a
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
// metres one pixel covers a metre away, at the stage's 45 degree lens and 1080 rows: what a blade's lookups are sized by
const BLADE_PIXEL = 2 * Math.tan(Math.PI / 8) / 1080;
const srgb = b => { const c = b / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
// The growth at a point, as GLSL. `kind` is terrain, meadow or lawn; a phone leaves out the blades, the relief and the
// bare spots. Declares gSlope (dh/dx, dh/dz), which the normal takes after three's own normal code.
function growth(kind, mobile) {
  const G = GROUND, lawn = kind === 'lawn', blade = kind === 'blade', [t1, t2] = lawn ? G.blade.lawn : G.blade.meadow;
  const mown = lawn || blade;      // a blade may stand on a lawn: its root's height says so, as a lawn's own height does
  // a blade stands where the meadow lies over the terrain, part see-through at its edge: its ground is the two mixed
  const lines = [blade ? `
    diffuseColor.rgb = mix(texture2D(uGrTerrain, vGrTer).rgb, diffuseColor.rgb, vGrBlade.y);` : '', `
    vec2 gp = vGrPos.xz;
    vec3 gTo = cameraPosition - vGrPos; float gFar = max(length(gTo), 1e-4);
    float gLow = mix(${f(G.low[2])}, 1.0, smoothstep(${f(G.low[0])}, ${f(G.low[1])}, abs(gTo.y) / gFar));
    float gLawn = ${mown ? `smoothstep(${f(G.rim[0])}, ${f(G.rim[1])}, vGrPos.y)` : '0.0'};
    float gWild = 1.0 - ${f(1 - G.lawnWild)} * gLawn;
    vec3 gCol = ${lawn ? `mix(${v3(G.meadowColor.map(srgb))}, diffuseColor.rgb, gLawn)` : blade ? `mix(diffuseColor.rgb, ${v3(G.lawnColor.map(srgb))}, gLawn)` : 'diffuseColor.rgb'};
    vec4 gA = texture2D(uGrPatch, gp / ${f(G.patch[0])}, ${f(G.soften)});
    vec4 gB = texture2D(uGrPatch, vec2(gp.y, -gp.x) / ${f(G.patch[1])} + vec2(0.37, 0.11), ${f(G.soften)});
    float gAir = (1.0 - ${f(1 - G.air[2])} * smoothstep(${f(G.air[0])}, ${f(G.air[1])}, gFar)) * gLow;
    float gDry = ((gB.g - 0.5) * 0.5 + (gA.g - 0.5) * 1.4) * gAir;
    gCol *= 1.0 + ((gA.r - 0.5) + (gB.r - 0.5) * 0.8) * ${f(G.clump * 2)} * gWild * gAir;
    vec2 gSlope = vec2(0.0);`];
  // A blade is one colour from root to tip, read at its root, so the lookups have no footprint to choose a mipmap by
  // and would take the sharpest: every blade a random pick from the tile, which sparkles as the camera moves. It
  // reads the tile as blurred as the ground under it is seen (by distance), and flat as it fades out (vGrBlade.w).
  const look = blade ? (tex, at, m, lod) => `textureLod(${tex}, ${at}, mix(${lod}, max(0.0, log2(gFar * ${f(BLADE_PIXEL * m)})), vGrBlade.w))` : (tex, at) => `texture2D(${tex}, ${at})`;
  if (!mobile) lines.push(`
    vec4 g1 = ${look('uGrBlade', `gp / ${f(t1)}`, 1024 / t1, '8.0')};
    vec4 g2 = ${look('uGrBlade', `vec2(0.8 * gp.x + 0.6 * gp.y, 0.8 * gp.y - 0.6 * gp.x) / ${f(t2)} + vec2(0.21, 0.57)`, 1024 / t2, '8.0')};
    gDry += ((g1.g - 0.5) * 0.9 + (g2.g - 0.5) * 0.6);
    // the tone the blades add, and a lift by its square: deep between the blades reads darker than the flat colour did,
    // and the square is nothing once the blades have blurred away, so it changes no far view
    float gBl = ((g1.r - 0.5) * ${f(G.blades[0] * 2)} + (g2.r - 0.5) * ${f(G.blades[1] * 2)}) * mix(1.0, 0.75, gLawn);
    gCol *= 1.0 + gBl + ${f(G.lift)} * gBl * gBl;
    vec2 gS2 = g2.ba - 0.5;
    gSlope = (g1.ba - 0.5) * ${f(G.relief[0] * 2)} + vec2(0.8 * gS2.x - 0.6 * gS2.y, 0.6 * gS2.x + 0.8 * gS2.y) * ${f(G.relief[1] * 2)}
      + (gA.ba - 0.5) * ${f(G.relief[2] * 2)} * gWild * gLow;`);
  lines.push(`
    gCol *= 1.0 + gDry * gWild * ${v3(G.dry)};`);
  // tufts: on a lawn, mown, a share of the meadow's
  if (!mobile) lines.push(`
    vec4 gC = ${look('uGrPatch', `vec2(-gp.y, gp.x) / ${f(G.patch[2])} + vec2(0.61, 0.83)`, 512 / G.patch[2], '4.0')};
    float gTuft = mix(1.0, ${f(G.lawnTuft)}, gLawn) * gLow;
    gCol *= 1.0 + (gC.r - 0.5) * ${f(G.tuft)} * gTuft;
    gSlope += vec2(gC.a - 0.5, 0.5 - gC.b) * ${f(G.tuftRelief * 2)} * gTuft;`);
  if (!mobile && !lawn) lines.push(`
    float gBare = smoothstep(0.74, 0.82, gC.r) * smoothstep(0.03, 0.2, (gB.g - 0.5) * 0.5 + (gA.g - 0.5) * 1.4)${blade ? ' * (1.0 - gLawn)' : ''};
    gCol = mix(gCol, ${v3(G.soil)} * (0.6 + 0.8 * g1.r), gBare * 0.55);
    gSlope *= 1.0 - 0.5 * gBare;`);
  if (mown) lines.push(`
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
  // a blade: the ground's colour at its root, dark at the root and light at the tip, and a tone of its own
  if (blade) lines.push(`
    gCol *= mix(1.0, mix(${f(G.ring.tone[0])}, ${f(G.ring.tone[1])}, vGrBlade.x) * vGrBlade.z, vGrBlade.w);`);
  lines.push(`
    diffuseColor.rgb = gCol;`);
  return lines.join('');
}
// Adds the growth to a compiled standard shader. Exported for the test: the hooks are three's own chunk names, and a
// three update that moved them would otherwise leave the ground plain without a word.
export function patchGroundShader(shader, { kind = 'meadow', mobile = false, terrainMap = null, time = { value: 0 }, lawns = null } = {}) {
  const T = groundTiles(mobile), blade = kind === 'blade';
  shader.uniforms.uGrPatch = { value: T.patch };
  if (!mobile) shader.uniforms.uGrBlade = { value: T.blade };
  if (blade) {
    const m = terrainMap;
    shader.uniforms.uGrTerrain = { value: m };
    shader.uniforms.uGrTime = time;
    const L = lawns || lawnHeights();
    shader.uniforms.uGrLawn = { value: L.texture };
    shader.uniforms.uGrLawnBox = { value: new THREE.Vector4(L.x0, L.z0, 1 / L.w, 1 / L.d) };
    shader.uniforms.uGrLawnStep = { value: L.texel };
    shader.uniforms.uGrTerUv = { value: new THREE.Vector4(m?.repeat.x ?? 1, m?.repeat.y ?? 1, m?.offset.x ?? 0, m?.offset.y ?? 0) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrPos;\nvarying vec4 vGrBlade;\nvarying vec2 vGrTer;\nattribute vec4 aBlade;\nuniform sampler2D uGrPatch;\nuniform vec4 uGrTerUv;\nuniform float uGrTime;\nuniform sampler2D uGrLawn;\nuniform vec4 uGrLawnBox;\nuniform float uGrLawnStep;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>${bladeVertex()}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n      transformed = grVert;\n      vGrPos = grRoot;');
  } else shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGrPos;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 grp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        grp = instanceMatrix * grp;
      #endif
      vGrPos = (modelMatrix * grp).xyz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vGrPos;\nuniform sampler2D uGrPatch;${mobile ? '' : '\nuniform sampler2D uGrBlade;'}${blade ? '\nvarying vec4 vGrBlade;\nvarying vec2 vGrTer;\nuniform sampler2D uGrTerrain;' : ''}`)
    .replace('#include <map_fragment>', `#include <map_fragment>${growth(kind, mobile)}`)
    // a blade is lit as the ground under it is, whichever of its faces is seen
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${blade ? '\n    normal = normalize(vNormal);' : ''}${mobile ? '' : '\n    normal = normalize(normal - mat3(viewMatrix) * vec3(gSlope.x, 0.0, gSlope.y));'}`);
  const V = shader.vertexShader, F = shader.fragmentShader;
  if (!V.includes(blade ? 'vGrPos = grRoot' : 'vGrPos = (modelMatrix * grp).xyz') || (blade && !V.includes('vec3 grVert')) || !F.includes('diffuseColor.rgb = gCol')
    || (!mobile && !F.includes('vec3(gSlope.x, 0.0, gSlope.y)'))) throw new Error('campus ground: shader hooks moved');
  return shader;
}
// Puts the growth on a standard material that has no shader patch of its own.
export function groundMaterial(mat, { kind = 'meadow', mobile = false, terrainMap = null, time, lawns } = {}) {
  mat.onBeforeCompile = shader => { patchGroundShader(shader, { kind, mobile, terrainMap, time, lawns }); };
  mat.customProgramCacheKey = () => `campus-ground-3-${kind}-${mobile ? 'phone' : 'full'}`;
  mat.userData = { ...mat.userData, campusGround: { kind, mobile } };
  return mat;
}

// How high the lawns and mounds stand, as a picture the blades read: one value a texel, metres, 0 where there is
// neither. `plan` is campus-landscape-plan.js's (beds and mounds); with none, a single texel of 0. The surfaces are
// smooth and run out to nothing at their rims, so a texel three quarters of a metre wide follows them to within a
// centimetre or two. One picture per plan is kept, like the tiles: a rebuilt campus of the same size reuses it.
const lawnMaps = new Map();
export function lawnHeights(plan = null) {
  const shapes = plan ? [...plan.beds, ...plan.mounds] : [];
  const key = JSON.stringify(shapes.map(p => [p.kind, p.shape, p.x, p.y, p.z, p.w, p.d, p.h, p.ry]));
  if (lawnMaps.has(key)) return lawnMaps.get(key);
  let x0 = 0, z0 = 0, x1 = 1, z1 = 1;
  if (shapes.length) {
    const reach = p => Math.hypot(p.w, p.d) / 2 + 3;
    x0 = Math.min(...shapes.map(p => p.x - reach(p))); x1 = Math.max(...shapes.map(p => p.x + reach(p)));
    z0 = Math.min(...shapes.map(p => p.z - reach(p))); z1 = Math.max(...shapes.map(p => p.z + reach(p)));
  }
  const texel = shapes.length ? Math.max(GROUND.ring.lawnTexel, (x1 - x0) / 1024, (z1 - z0) / 1024) : 1;
  const nx = Math.max(1, Math.ceil((x1 - x0) / texel)), nz = Math.max(1, Math.ceil((z1 - z0) / texel)), heights = new Float32Array(nx * nz);
  for (const p of shapes) {
    const r = Math.hypot(p.w, p.d) / 2;
    const i0 = Math.max(0, Math.floor((p.x - r - x0) / texel)), i1 = Math.min(nx - 1, Math.ceil((p.x + r - x0) / texel));
    const j0 = Math.max(0, Math.floor((p.z - r - z0) / texel)), j1 = Math.min(nz - 1, Math.ceil((p.z + r - z0) / texel));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const h = groundTop(p, x0 + (i + 0.5) * texel, z0 + (j + 0.5) * texel);      // a texel's value is its middle's
      if (h > heights[j * nx + i]) heights[j * nx + i] = h;
    }
  }
  const data = new Uint16Array(nx * nz); for (let i = 0; i < data.length; i++) data[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  const texture = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.HalfFloatType);
  texture.name = 'Campus lawn heights'; texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping; texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.generateMipmaps = false; texture.needsUpdate = true;
  const map = { texture, heights, nx, nz, texel, x0, z0, w: nx * texel, d: nz * texel };
  lawnMaps.set(key, map); return map;
}

// Where one blade's corner goes, as GLSL. The blades of a tile repeat across the whole campus, and each is drawn at the
// copy of itself nearest a point a little ahead of the camera, so the square of grass moves with the camera while every
// blade stays where it grows. Height falls to nothing toward the square's edge, as the camera rises and on bare
// ground, so no blade appears or goes at any size but nothing. A root stands on the meadow where there is meadow, on
// a lawn or mound where one rises above it (short and even there: mown), and on the terrain where there is neither;
// nothing else in the campus has a top below the paving's (measured 12/22/2026).
function bladeVertex() {
  const G = GROUND, R = G.ring, M = G.meadow;
  return `
      float grTile = aBlade.w < 0.5 ? ${f(R.tiles[0])} : aBlade.w < 1.5 ? ${f(R.tiles[1])} : ${f(R.tiles[2])};
      vec2 grMid = cameraPosition.xz - vec2(viewMatrix[0][2], viewMatrix[2][2]) * (${f(R.ahead)} * grTile);
      vec2 grP = aBlade.xy * grTile;
      vec2 grXZ = grP + grTile * floor((grMid - grP) / grTile + 0.5);
      float grEdge = 1.0 - smoothstep(0.5, 0.97, length(grXZ - grMid) / (0.5 * grTile));
      vec2 grUv = (grXZ - vec2(${f(M.x)}, ${f(M.z)})) / vec2(${f(M.w)}, ${f(M.d)}) + 0.5;
      vec2 grE = min(grUv, 1.0 - grUv) / vec2(${f(M.feather[0])}, ${f(M.feather[1])});
      float grAlpha = clamp(min(grE.x, grE.y), 0.0, 1.0);
      vec4 grA = textureLod(uGrPatch, grXZ / ${f(G.patch[0])}, 1.0);
      float grBare = textureLod(uGrPatch, vec2(-grXZ.y, grXZ.x) / ${f(G.patch[2])} + vec2(0.61, 0.83), 1.0).r;
      float grR1 = fract(aBlade.z * 7.13 + 0.31), grR2 = fract(aBlade.z * 23.71 + 0.17), grR3 = fract(aBlade.z * 61.3 + 0.59);
      // the lawns and mounds: how high their surface stands here (0 where there is none), and which way it slopes
      vec2 grLuv = (grXZ - uGrLawnBox.xy) * uGrLawnBox.zw, grLd = uGrLawnStep * uGrLawnBox.zw;
      float grLH = textureLod(uGrLawn, grLuv, 0.0).r;
      float grLawn = smoothstep(${f(G.rim[0])}, ${f(G.rim[1])}, grLH);
      objectNormal = normalize(vec3((grLH - textureLod(uGrLawn, grLuv + vec2(grLd.x, 0.0), 0.0).r) * grLawn / uGrLawnStep, 1.0,
        (grLH - textureLod(uGrLawn, grLuv + vec2(0.0, grLd.y), 0.0).r) * grLawn / uGrLawnStep));
      float grY0 = max(${f(M.y)} * grAlpha, grLH);
      float grH = mix(${f(R.height)} * (0.5 + 0.5 * grR1) * (0.65 + 0.7 * grA.r) * (1.0 - smoothstep(0.72, 0.8, grBare)), ${f(R.lawn)} * (0.7 + 0.3 * grR1), grLawn)
        * grEdge * (1.0 - smoothstep(${f(R.low)}, ${f(R.high)}, cameraPosition.y));
      grH = min(grH, max(mix(${f(R.capOff)}, ${f(R.cap)}, grAlpha), grLH + ${f(R.lawnTip)} * grLawn) - grY0);
      vec3 grRoot = vec3(grXZ.x, grY0, grXZ.y);
      float grUp = 1.0 - uv.y;                          // 0 at the root's two corners, 1 at the tip
      float grSide = (uv.x - 0.5) * (1.0 - grUp);       // the tip is a point
      float grAng = aBlade.z * 18.85;
      vec2 grDir = vec2(cos(grAng), sin(grAng));
      vec2 grTo = cameraPosition.xz - grXZ;
      float grFar = length(vec3(grTo.x, cameraPosition.y - grY0, grTo.y));
      vec2 grFace = normalize(vec2(-grTo.y, grTo.x) + 1e-4);
      vec2 grAcross = normalize(mix(grDir, grFace * (dot(grDir, grFace) < 0.0 ? -1.0 : 1.0), 0.65));
      // never thinner than a pixel and a half: a blade far off is a wider, fainter thing rather than a flicker. A blade
      // that is going narrows as it shortens, so none is left lying in the meadow's own plane as a speck.
      float grTrue = (aBlade.w < 0.5 ? ${f(R.width[0])} : aBlade.w < 1.5 ? ${f(R.width[1])} : ${f(R.width[2])}) * (0.7 + 0.6 * grR2) * mix(1.0, ${f(R.lawnWidth)}, grLawn);
      float grHeld = max(grTrue, ${f(R.pixel)} * grFar);
      float grW = grHeld * smoothstep(0.0, ${f(R.height * 0.3)}, grH);
      // the wind: a slow wave across the field and a quicker stir of each blade's own (still when the clock is)
      float grGust = dot(grXZ, vec2(${f(R.gust[0])}, ${f(R.gust[1])})) - uGrTime * ${f(R.gust[2])};
      float grSway = sin(grGust) * 0.65 + sin(grGust * 2.3 + aBlade.z * 6.2832 + uGrTime * 0.9) * 0.35;
      vec2 grLean = (grDir * 0.4 + vec2(0.62, 0.78) * 0.3 + vec2(0.86, 0.5) * (${f(R.sway)} * grSway)) * grH * mix(1.0, ${f(R.lawnLean)}, grLawn);
      vec3 grVert = grRoot + vec3(grAcross.x, 0.0, grAcross.y) * (grSide * grW) + vec3(grLean.x, grH, grLean.y) * grUp;
      vGrBlade = vec4(grUp, grAlpha, 0.88 + 0.24 * grR3, grTrue / grHeld * smoothstep(0.0, 0.6, grEdge) * (1.0 - ${f(R.farTone)} * smoothstep(${f(R.far[0])}, ${f(R.far[1])}, grFar)));
      vGrTer = (grXZ / ${f(9000)} + 0.5) * uGrTerUv.xy + uGrTerUv.zw;
      #ifdef USE_MAP
        vMapUv = grUv;
      #endif`;
}
// The blades: one draw, a triangle each, drawn only for a camera below GROUND.ring.high at a render tier that asks for
// them. The triangle is the authored plane's (site-construction PLANE), three of its four corners, which the vertex
// code above stands up as a blade.
export function grassBlades(scene, { terrainMap, picture, lawns = null }) {
  const R = GROUND.ring, base = hasSiteConstruction() ? siteConstructionGeometry('PLANE') : new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry(), uv = base.getAttribute('uv');
  for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, base.getAttribute(k));
  const corner = (u, v) => { for (let i = 0; i < uv.count; i++) if (Math.abs(uv.getX(i) - u) < 0.01 && Math.abs(uv.getY(i) - v) < 0.01) return i; throw new Error('campus ground: the plane has no such corner'); };
  geo.setIndex([corner(0, 1), corner(1, 1), corner(1, 0)]);
  geo.userData = { ...base.userData };
  const count = R.count.reduce((a, b) => a + b, 0), at = new Float32Array(count * 4), r = rng(90211);
  for (let i = 0; i < count; i++) at.set([r(), r(), r(), i < R.count[0] ? 0 : i < R.count[0] + R.count[1] ? 1 : 2], i * 4);
  geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(at, 4));
  geo.instanceCount = count;
  const time = { value: 0 };
  const mat = groundMaterial(new THREE.MeshStandardMaterial({ map: picture, roughness: 1, side: THREE.DoubleSide }), { kind: 'blade', terrainMap, time, lawns: lawnHeights(lawns) });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Campus grass blades'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
  mesh.raycast = () => {};
  mesh.visible = false;
  // What is painted on the ground (the shade under people, cars and poles) stops at a blade, which stands in front of
  // it. So a blade's pixel is marked, and that paint is laid once more on the marked pixels. Last of the solid things:
  // nothing solid drawn later can then stand on a marked pixel.
  Object.assign(mat, { stencilWrite: true, stencilRef: R.mark, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  mesh.renderOrder = R.order;
  // The soft focus and the contact darkening read the ground's depth, not the blades': those passes draw with a
  // material of their own, which would leave every blade a metre-wide triangle at the origin. They hide whatever is
  // marked an overlay (hardware-depth.js) and then render, which runs the hook below; so the mark is on a holder the
  // hook never touches, and the hook shows or hides the blades inside it.
  const holder = new THREE.Group(); holder.name = 'Campus grass (near a low camera)'; holder.userData.runtimeOverlay = true;
  holder.add(mesh);
  let asked = true;
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    const camera = args[2];
    mesh.visible = asked && !!camera?.isPerspectiveCamera && camera.position.y < R.high;
  };
  scene.add(holder);
  return { mesh, setRenderTier(tier) { asked = !!(tier?.ao && tier?.msaa); }, update(t) { time.value = t; } };
}

// The terrain plane and the meadow over the compound. `terrainMap` is the crop patchwork.
// `lawns`: the planting plan (campus-landscape-plan.js), so the blades can stand on the lawns and mounds too.
export function campusGround(scene, { terrainMap, mobile = false, blades = !mobile, lawns = null } = {}) {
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
  const grass = blades && !mobile ? grassBlades(scene, { terrainMap, picture, lawns }) : null;
  // update(t): the wind in the blades; the campus does not call it under reduced motion, so the grass stands still
  return { ground, meadow, blades: grass?.mesh ?? null, setRenderTier: tier => grass?.setRenderTier(tier), update: t => grass?.update(t) };
}
