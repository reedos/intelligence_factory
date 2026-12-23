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
// On open meadow the grass is taller and mixed (12/23/2026): the carpet rises, and a second draw of taller blades in
// three shapes stands among it, singly and in tufts. "Open" is read from a map of everything paved or built
// (campus-paved-map.js), so no tall blade stands in a road, on a pad or through a wall, and a strip beside every kerb
// stays short, as a mown verge does. In the shade the grass is tinted warmer, so the blue light there no longer
// reads as frost on it.
import * as THREE from 'three';
import { TEX } from '../app/render-quality.js';
import { hasSiteConstruction, siteConstructionGeometry } from './site-blender-construction.js';
import { groundTop } from './campus-landscape-plan.js';
import { pavedMap, noPavedMap } from './campus-paved-map.js';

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
  ring: { tiles: [9, 26, 70], count: [70000, 94000, 28000], ahead: 0.42, height: 0.1, cap: 0.165, capOff: 0.13, width: [0.012, 0.023, 0.055],
    // On a lawn or a mound the same blades stand on its surface, short and even: `lawn` their height (m), `lawnTip`
    // the most a tip stands over the surface, `lawnWidth` their width as a share of a meadow blade's, `lawnLean` their
    // lean likewise, `lawnTone` their tip's tone (near their root's: a mown lawn is a nap, not a bed of spikes).
    // `lawnTexel`: metres a texel of the map of the lawns' heights covers at its finest.
    lawn: 0.05, lawnTip: 0.065, lawnWidth: 0.5, lawnLean: 0.45, lawnTone: 1.08, lawnTexel: 0.75,
    low: 7, high: 12, tone: [0.86, 1.2], sway: 0.16, gust: [0.21, 0.13, 1.25], pixel: 0.0011, far: [18, 60], farTone: 0.6,
    // On open meadow the carpet stands taller: by `openGain` of itself, its tips no higher than `openCap` (m).
    // `root`: a blade's tone at its root from a low view (dark between the blades) and from above (where a dark root
    // reads as a shard on the lighter ground); between the two as the view's sine to the ground goes over `rootView`.
    openGain: 0.7, openCap: 0.3, root: [0.7, 0.86], rootView: [0.4, 0.85], rootFar: [14, 36],
    // `slim`: a blade within the first distance of `slimFar` (m) is this share of its width, whole by the second. The
    // widths are for covering ground a few metres off; at an arm's length two centimetres is a leek, not grass.
    slim: 0.66, slimFar: [1, 7],
    mark: 1, order: 20 },        // the stencil value a blade's pixel carries; the blades' place among the solid things (last)
  // The taller grass of the open meadow: a second draw, two triangles a blade (a bent blade, not a spike), in two
  // squares that move with the camera as the carpet's do. `shapes`: a leaf that arches over, a narrow upright blade
  // and a stalk with a seed head, each [share of the blades, shortest and tallest (m), width (m), how far its tip
  // leans out as a share of its height]. `tuft`: this share of the blades stand in tufts of `tuftSize` blades within
  // `tuftSpread` metres; the rest stand singly. `open`: metres from anything on the paved map, beyond the map's own
  // slack, at which the tall grass starts and at which it is whole. The first is the furthest a blade's tip leans
  // from its root, so a blade that stands clear by it touches nothing. `tone`: root and tip. `tints`: what a blade's
  // own green is multiplied by, picked blade by blade, and the straw of a seed head.
  tall: { tiles: [14, 44], count: [17000, 11900], ahead: 0.42, max: 0.3,
    shapes: [[0.5, 0.12, 0.24, 0.0095, 0.5], [0.34, 0.14, 0.27, 0.006, 0.2], [0.16, 0.2, 0.3, 0.005, 0.25]],
    tuft: 0.6, tuftSize: [16, 34], tuftSpread: [0.07, 0.24],
    open: [0.33, 1.3], tone: [0.62, 1.2], sway: 0.2, pixel: 0.0011, far: [14, 42], farTone: 0.55,
    tints: [[1, 1, 1], [1.12, 1.03, 0.82], [0.84, 0.96, 0.92]], straw: [1.7, 1.42, 0.92] },
  // In shade the only light is the sky's, which is blue, and on pale blade tips that read as frost. Where the sun
  // does not reach (told from the colour of the light that does), the grass is multiplied by `shade`, and a blade's
  // light tip loses `shadeTip` of itself. Whole within `shadeNear[0]` metres of the camera and gone by the second, so
  // the view from the air keeps the colours it had.
  shade: [1.05, 0.96, 0.72], shadeTip: 0.22, shadeNear: [70, 180], shadeLight: [0.55, 1.15],
  // Most of the light the eye got from the grass at a low angle was not its own green but a sheen: three's standard
  // surface, seen along itself, mirrors the blue sky and the two blue lamps of the evening, and that gave the grass
  // three parts of its light looking east (measured 12/23/2026). Blades do not lie flat, and grass hides that sheen in
  // itself. So near the ground the sheen keeps these shares of its red, green and blue, and the grass's own colour is
  // lit brighter by `sheenGain` (red, green, blue; a lawn by `sheenLawn`, whose own green is stronger), which leaves it
  // about as bright as it was. Bare ground has its own share (`sheenBare`): lit as the grass is, under this blue light it
  // read red, and lit evenly it read mauve. A lawn's stripes are toned down by `sheenStripe`, since less sheen lies over them. Whole
  // with the camera below the first height of `sheenEye` (m), gone by the second: the air view keeps its colours.
  sheen: [0.6, 0.55, 0.34], sheenGain: [1.6, 1.42, 1.18], sheenLawn: [1.75, 1.32, 1.02], sheenBare: [1.42, 1.46, 1.16], sheenStripe: 0.3, sheenEye: [12, 60],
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
    ${mobile ? '' : `float gEye = 1.0 - smoothstep(${f(G.sheenEye[0])}, ${f(G.sheenEye[1])}, cameraPosition.y);
    `}float gLawn = ${mown ? `smoothstep(${f(G.rim[0])}, ${f(G.rim[1])}, vGrPos.y)` : '0.0'};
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
    float gBand = clamp(gTri / max(gPx * 3.0, 0.08), -1.0, 1.0) * (1.0 - smoothstep(0.3, 0.8, gPx)) * gLawn${mobile ? '' : ` * (1.0 - ${f(G.sheenStripe)} * gEye)`};
    vec2 gView = normalize(cameraPosition.xz - gp + vec2(1e-4));
    gCol *= 1.0 + gBand * (${f(G.stripeTone[0])} - ${f(G.stripeTone[1])} * dot(gView, gAlong));${mobile ? '' : `
    gSlope += gAlong * gBand * ${f(G.stripeLean)};`}`);
  // a bent normal is shorter along the light than the flat one by its own length: give that back, so the relief shifts
  // light from one side of a blade to the other and takes none away
  if (!mobile) lines.push(`
    gCol *= sqrt(1.0 + dot(gSlope, gSlope));`);
  // a blade: the ground's colour at its root, dark at the root and light at the tip, and a tone of its own
  if (blade) lines.push(`
    gCol *= mix(vec3(1.0), vGrBlade.x * vGrBlade.z * vGrTint, vGrBlade.w);`);
  lines.push(`
    diffuseColor.rgb = gCol;`);
  return lines.join('');
}
// Adds the growth to a compiled standard shader. Exported for the test: the hooks are three's own chunk names, and a
// three update that moved them would otherwise leave the ground plain without a word.
export function patchGroundShader(shader, { kind = 'meadow', mobile = false, terrainMap = null, time = { value: 0 }, lawns = null, paved = null, tall = false } = {}) {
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
    const P = paved || pavedUniforms();
    shader.uniforms.uGrPaved = P.map; shader.uniforms.uGrPavedBox = P.box;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGrPos;\nvarying vec4 vGrBlade;\nvarying vec3 vGrTint;\nvarying vec2 vGrTer;\nattribute vec4 aBlade;${tall ? '\nattribute vec4 aTuft;' : ''}\nuniform sampler2D uGrPatch;\nuniform vec4 uGrTerUv;\nuniform float uGrTime;\nuniform sampler2D uGrLawn;\nuniform vec4 uGrLawnBox;\nuniform float uGrLawnStep;\nuniform sampler2D uGrPaved;\nuniform vec4 uGrPavedBox;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>${tall ? tallVertex() : bladeVertex()}`)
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
    .replace('#include <common>', `#include <common>\nvarying vec3 vGrPos;\nuniform sampler2D uGrPatch;${mobile ? '' : '\nuniform sampler2D uGrBlade;'}${blade ? '\nvarying vec4 vGrBlade;\nvarying vec3 vGrTint;\nvarying vec2 vGrTer;\nuniform sampler2D uGrTerrain;' : ''}`)
    .replace('#include <map_fragment>', `#include <map_fragment>${growth(kind, mobile)}`)
    // a blade is lit as the ground under it is, whichever of its faces is seen
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${blade ? '\n    normal = normalize(vNormal);' : ''}${mobile ? '' : '\n    normal = normalize(normal - mat3(viewMatrix) * vec3(gSlope.x, 0.0, gSlope.y));'}`);
  // shade: where the warm sun does not reach, the light left is the sky's blue; the grass there is tinted warmer
  if (!mobile) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    vec3 gLit = reflectedLight.directDiffuse / max(material.diffuseContribution, vec3(1e-5));
    float gShade = (1.0 - smoothstep(${f(GROUND.shadeLight[0])}, ${f(GROUND.shadeLight[1])}, gLit.r / max(gLit.b, 1e-5))) * (1.0 - smoothstep(${f(GROUND.shadeNear[0])}, ${f(GROUND.shadeNear[1])}, gFar));
    vec3 gWarm = mix(vec3(1.0), ${v3(GROUND.shade)}, gShade)${blade ? ` * (1.0 - ${f(GROUND.shadeTip)} * gShade * vGrBlade.w * clamp((vGrBlade.x - 0.85) * 4.0, 0.0, 1.0))` : ''};
    gWarm *= mix(vec3(1.0), mix(${kind === 'lawn' ? v3(GROUND.sheenGain) : `mix(${v3(GROUND.sheenGain)}, ${v3(GROUND.sheenBare)}, gBare)`}, ${v3(GROUND.sheenLawn)}, gLawn), gEye);
    reflectedLight.directDiffuse *= gWarm; reflectedLight.indirectDiffuse *= gWarm;
    vec3 gSheen = mix(vec3(1.0), ${v3(GROUND.sheen)}, gEye);
    reflectedLight.directSpecular *= gSheen; reflectedLight.indirectSpecular *= gSheen;`);
  const V = shader.vertexShader, F = shader.fragmentShader;
  if (!V.includes(blade ? 'vGrPos = grRoot' : 'vGrPos = (modelMatrix * grp).xyz') || (blade && !V.includes('vec3 grVert')) || !F.includes('diffuseColor.rgb = gCol')
    || (!mobile && (!F.includes('vec3(gSlope.x, 0.0, gSlope.y)') || !F.includes('float gShade')))) throw new Error('campus ground: shader hooks moved');
  return shader;
}
// Puts the growth on a standard material that has no shader patch of its own.
export function groundMaterial(mat, { kind = 'meadow', mobile = false, terrainMap = null, time, lawns, paved, tall = false } = {}) {
  mat.onBeforeCompile = shader => { patchGroundShader(shader, { kind, mobile, terrainMap, time, lawns, paved, tall }); };
  mat.customProgramCacheKey = () => `campus-ground-5-${kind}${tall ? '-tall' : ''}-${mobile ? 'phone' : 'full'}`;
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

// The paved map as the blades read it: one pair of uniforms that every blade material of a campus shares. Until the
// campus's own map is made (the first time its blades are drawn) it is a single texel that says "paved".
export function pavedUniforms() {
  const none = noPavedMap();
  return { map: { value: none.texture }, box: { value: new THREE.Vector4(0, 0, 1, 1) }, current: none };
}
function setPaved(P, map) {
  P.current = map; P.map.value = map.texture; P.box.value.set(map.x0, map.z0, 1 / map.w, 1 / map.d);
}
// How open the ground is at a root, as GLSL: 0 within reach of anything on the paved map, 1 on open meadow. The
// first distance is the map's slack plus the furthest a tall blade's tip leans from its root (GROUND.tall.open).
// The reach and the slack are the meadow's map's (its texel is fixed by the meadow's size), so they are constants.
const OPEN = (() => {
  const M = GROUND.meadow, texel = Math.sqrt(M.w * M.d / 1000000) * 1.0008, slack = Math.SQRT1_2 * texel, reach = 3 * texel;
  return { texel, slack, reach, from: slack + GROUND.tall.open[0], to: slack + GROUND.tall.open[1] };
})();
export const meadowRect = () => { const M = GROUND.meadow; return { x0: M.x - M.w / 2, z0: M.z - M.d / 2, x1: M.x + M.w / 2, z1: M.z + M.d / 2 }; };
// The height factor open ground gives a tall blade whose map reading is `distance` metres (the test's copy of the GLSL).
export const openShare = distance => { const t = Math.min(1, Math.max(0, (distance - OPEN.from) / (OPEN.to - OPEN.from))); return t * t * (3 - 2 * t); };

// Where a blade's root is, as GLSL, for a square `tile` metres wide (a GLSL expression). The blades of a tile repeat
// across the whole campus, and each is drawn at the copy of itself nearest a point a little ahead of the camera, so
// the square of grass moves with the camera while every blade stays where it grows. Declares the root (grXZ), how far
// in from the square's edge it is (grEdge), the meadow over it (grAlpha), the patch tile there, the lawn or mound
// under it (grLH, grLawn; objectNormal takes its slope) and how open the meadow is (grOpen).
function bladeRoot(tile, ahead) {
  const G = GROUND, M = G.meadow;
  return `
      float grTile = ${tile};
      vec2 grMid = cameraPosition.xz - vec2(viewMatrix[0][2], viewMatrix[2][2]) * (${f(ahead)} * grTile);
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
      // open meadow: clear of everything on the paved map, where the meadow is whole, off the lawns and mounds
      float grOpen = smoothstep(${f(OPEN.from)}, ${f(OPEN.to)}, textureLod(uGrPaved, (grXZ - uGrPavedBox.xy) * uGrPavedBox.zw, 0.0).r * ${f(OPEN.reach)})
        * smoothstep(0.6, 1.0, grAlpha) * (1.0 - smoothstep(0.0, 0.05, grLH));
      float grY0 = max(${f(M.y)} * grAlpha, grLH);
      vec2 grTo = cameraPosition.xz - grXZ;
      float grFar = length(vec3(grTo.x, cameraPosition.y - grY0, grTo.y));
      // a root is dark from a low view and near the ground's own tone from above
      float grDark = mix(${f(G.ring.root[0])}, ${f(G.ring.root[1])}, smoothstep(${f(G.ring.rootView[0])}, ${f(G.ring.rootView[1])}, (cameraPosition.y - grY0) / max(grFar, 1e-4)));
      grDark = mix(grDark, 1.0, smoothstep(${f(G.ring.rootFar[0])}, ${f(G.ring.rootFar[1])}, grFar));   // far off, a dark root standing alone is a speck
      // the wind: a slow wave across the field and a quicker stir of each blade's own (still when the clock is)
      float grGust = dot(grXZ, vec2(${f(G.ring.gust[0])}, ${f(G.ring.gust[1])})) - uGrTime * ${f(G.ring.gust[2])};
      float grSway = sin(grGust) * 0.65 + sin(grGust * 2.3 + aBlade.z * 6.2832 + uGrTime * 0.9) * 0.35;
      // a blade's own green: one of a few tints, so the grass is not one family of tones
      vec3 grTint = grR3 < 0.5 ? mix(${v3(G.tall.tints[0])}, ${v3(G.tall.tints[1])}, grR3 * 2.0) : mix(${v3(G.tall.tints[0])}, ${v3(G.tall.tints[2])}, grR3 * 2.0 - 1.0);`;
}
// Where one blade of the carpet goes, as GLSL: one triangle. Height falls to nothing toward the square's edge, as the
// camera rises and on bare ground, so no blade appears or goes at any size but nothing. A root stands on the meadow
// where there is meadow, on a lawn or mound where one rises above it (short and even there: mown), and on the terrain
// where there is neither. Near anything paved a tip stops below the paving's top (measured 12/22/2026: nothing else
// in the campus has a top below it); on open meadow, by the paved map, the carpet stands taller.
function bladeVertex() {
  const G = GROUND, R = G.ring;
  return `${bladeRoot(`aBlade.w < 0.5 ? ${f(R.tiles[0])} : aBlade.w < 1.5 ? ${f(R.tiles[1])} : ${f(R.tiles[2])}`, R.ahead)}
      float grH = mix(${f(R.height)} * (0.5 + 0.5 * grR1) * (0.65 + 0.7 * grA.r) * (1.0 + ${f(R.openGain)} * grOpen) * (1.0 - smoothstep(0.72, 0.8, grBare)), ${f(R.lawn)} * (0.7 + 0.3 * grR1), grLawn)
        * grEdge * (1.0 - smoothstep(${f(R.low)}, ${f(R.high)}, cameraPosition.y));
      grH = min(grH, max(mix(mix(${f(R.capOff)}, ${f(R.cap)}, grAlpha), ${f(R.openCap)}, grOpen), grLH + ${f(R.lawnTip)} * grLawn) - grY0);
      vec3 grRoot = vec3(grXZ.x, grY0, grXZ.y);
      float grUp = 1.0 - uv.y;                          // 0 at the root's two corners, 1 at the tip
      float grSide = (uv.x - 0.5) * (1.0 - grUp);       // the tip is a point
      float grAng = aBlade.z * 18.85;
      vec2 grDir = vec2(cos(grAng), sin(grAng));
      vec2 grFace = normalize(vec2(-grTo.y, grTo.x) + 1e-4);
      vec2 grAcross = normalize(mix(grDir, grFace * (dot(grDir, grFace) < 0.0 ? -1.0 : 1.0), 0.65));
      // never thinner than a pixel and a half: a blade far off is a wider, fainter thing rather than a flicker. A blade
      // that is going narrows as it shortens, so none is left lying in the meadow's own plane as a speck.
      float grTrue = (aBlade.w < 0.5 ? ${f(R.width[0])} : aBlade.w < 1.5 ? ${f(R.width[1])} : ${f(R.width[2])}) * (0.7 + 0.6 * grR2) * mix(1.0, ${f(R.lawnWidth)}, grLawn)
        * mix(${f(R.slim)}, 1.0, smoothstep(${f(R.slimFar[0])}, ${f(R.slimFar[1])}, grFar));
      float grHeld = max(grTrue, ${f(R.pixel)} * grFar);
      float grW = grHeld * smoothstep(0.0, ${f(R.height * 0.3)}, grH);
      vec2 grLean = (grDir * 0.4 + vec2(0.62, 0.78) * 0.3 + vec2(0.86, 0.5) * (${f(R.sway)} * grSway)) * grH * mix(1.0, ${f(R.lawnLean)}, grLawn);
      vec3 grVert = grRoot + vec3(grAcross.x, 0.0, grAcross.y) * (grSide * grW) + vec3(grLean.x, grH, grLean.y) * grUp;
      vGrBlade = vec4(mix(mix(grDark, ${f(R.tone[0])}, grLawn), mix(${f(R.tone[1])}, ${f(R.lawnTone)}, grLawn), grUp), grAlpha, 0.88 + 0.24 * grR3, grTrue / grHeld * smoothstep(0.0, 0.6, grEdge) * (1.0 - ${f(R.farTone)} * smoothstep(${f(R.far[0])}, ${f(R.far[1])}, grFar)));
      vGrTint = mix(grTint, vec3(1.0), grLawn);
      vGrTer = (grXZ / ${f(9000)} + 0.5) * uGrTerUv.xy + uGrTerUv.zw;
      #ifdef USE_MAP
        vMapUv = grUv;
      #endif`;
}
// Where one tall blade goes, as GLSL: the plane's two triangles, stood up as a bent blade. Its four corners are the
// root's two, one at the bend, on the outside of the curve, and the tip; the tip leans out and the bend lies between,
// so one edge is a curve of two lengths and the other a straight line: a blade that bends, not a spike. Three
// shapes by aTuft.x: a leaf that arches over, a narrow upright blade, and a thin stalk that widens to a seed head
// near its top. It stands only on open meadow (grOpen), so its height is nothing near anything on the paved map,
// on a lawn, off the meadow, at the square's edge and from the air.
function tallVertex() {
  const G = GROUND, R = G.ring, T = G.tall, [a, b2, c] = T.shapes, pick = k => `(grKind < ${f(a[0])} ? ${f(a[k])} : grKind < ${f(a[0] + b2[0])} ? ${f(b2[k])} : ${f(c[k])})`;
  return `${bladeRoot(`aBlade.w < 0.5 ? ${f(T.tiles[0])} : ${f(T.tiles[1])}`, T.ahead)}
      float grKind = aTuft.x;
      float grSeed = step(${f(a[0] + b2[0])}, grKind);                 // 1: a stalk with a seed head
      float grH = min(mix(${pick(1)}, ${pick(2)}, aTuft.y) * (0.72 + 0.56 * grA.r), ${f(T.max)})
        * grOpen * (1.0 - smoothstep(0.72, 0.8, grBare)) * grEdge * (1.0 - smoothstep(${f(R.low)}, ${f(R.high)}, cameraPosition.y));
      vec3 grRoot = vec3(grXZ.x, grY0, grXZ.y);
      float grAng = aBlade.z * 18.85;
      vec2 grDir = vec2(cos(grAng), sin(grAng));
      // how far the tip leans out, as a share of the height: its own bend and the wind
      vec2 grOut = grDir * (${pick(4)} * (0.6 + 0.8 * aTuft.z)) + vec2(0.86, 0.5) * (${f(T.sway)} * grSway);
      vec2 grFace = normalize(vec2(-grTo.y, grTo.x) + 1e-4);
      vec2 grAcross = normalize(mix(grDir, grFace * (dot(grDir, grFace) < 0.0 ? -1.0 : 1.0), 0.6));
      grAcross *= dot(grOut, grAcross) < 0.0 ? -1.0 : 1.0;             // the bend's corner is on the outside of the curve
      float grTrue = ${pick(3)} * (0.75 + 0.5 * grR2);
      float grHeld = max(grTrue, ${f(T.pixel)} * grFar);
      float grW = grHeld * smoothstep(0.0, 0.04, grH);
      // corners by the plane's uv: (0,1) and (1,1) the root, (0,0) the bend, (1,0) the tip
      float grTip = (1.0 - uv.y) * uv.x, grBend = (1.0 - uv.y) * (1.0 - uv.x);
      float grBendUp = mix(0.55, 0.74, grSeed), grBendOut = mix(0.475, 0.69, grSeed);
      float grUp = grTip + grBend * grBendUp;
      float grLen = length(grOut);
      vec3 grSpine = vec3(grOut.x, 1.0 - 0.4 * grLen * grLen, grOut.y) * grH;
      vec3 grVert = grRoot
        + vec3(grAcross.x, 0.0, grAcross.y) * (uv.y * (uv.x - 0.5) * grW * mix(1.0, 0.6, grSeed) - grBend * grW * mix(0.42, 1.25, grSeed))
        + grSpine * grTip + vec3(grOut.x * grBendOut, grBendUp, grOut.y * grBendOut) * (grH * grBend);
      float grFade = grTrue / grHeld * smoothstep(0.0, 0.6, grEdge) * (1.0 - ${f(T.farTone)} * smoothstep(${f(T.far[0])}, ${f(T.far[1])}, grFar));
      vGrBlade = vec4(mix(min(grDark, ${f(T.tone[0])} + (grDark - ${f(R.root[0])})), ${f(T.tone[1])}, smoothstep(0.0, 0.8, grUp)), grAlpha, 0.86 + 0.28 * grR3, grFade);
      vGrTint = mix(grTint, ${v3(T.straw)}, grSeed * smoothstep(0.45, 0.8, grUp));
      vGrTer = (grXZ / ${f(9000)} + 0.5) * uGrTerUv.xy + uGrTerUv.zw;
      #ifdef USE_MAP
        vMapUv = grUv;
      #endif`;
}
// What both draws of blades share: the stencil mark, the place among the solid things, no shadow of their own.
function bladeMesh(geo, mat, name) {
  const R = GROUND.ring, mesh = new THREE.Mesh(geo, mat);
  mesh.name = name; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
  mesh.raycast = () => {};
  mesh.visible = false;
  // What is painted on the ground (the shade under people, cars and poles) stops at a blade, which stands in front of
  // it. So a blade's pixel is marked, and that paint is laid once more on the marked pixels. Last of the solid things:
  // nothing solid drawn later can then stand on a marked pixel.
  Object.assign(mat, { stencilWrite: true, stencilRef: R.mark, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  mesh.renderOrder = R.order;
  return mesh;
}
const plane = () => hasSiteConstruction() ? siteConstructionGeometry('PLANE') : new THREE.PlaneGeometry(1, 1);
// The blades: one draw, a triangle each, drawn only for a camera below GROUND.ring.high at a render tier that asks for
// them. The triangle is the authored plane's (site-construction PLANE), three of its four corners, which the vertex
// code above stands up as a blade. `paved` (pavedUniforms) and `time` are shared with the tall grass.
export function grassBlades(scene, { terrainMap, picture, lawns = null, paved = pavedUniforms(), time = { value: 0 } }) {
  const R = GROUND.ring, base = plane();
  const geo = new THREE.InstancedBufferGeometry(), uv = base.getAttribute('uv');
  for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, base.getAttribute(k));
  const corner = (u, v) => { for (let i = 0; i < uv.count; i++) if (Math.abs(uv.getX(i) - u) < 0.01 && Math.abs(uv.getY(i) - v) < 0.01) return i; throw new Error('campus ground: the plane has no such corner'); };
  geo.setIndex([corner(0, 1), corner(1, 1), corner(1, 0)]);
  geo.userData = { ...base.userData };
  const count = R.count.reduce((a, b) => a + b, 0), at = new Float32Array(count * 4), r = rng(90211);
  for (let i = 0; i < count; i++) at.set([r(), r(), r(), i < R.count[0] ? 0 : i < R.count[0] + R.count[1] ? 1 : 2], i * 4);
  geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(at, 4));
  geo.instanceCount = count;
  const mat = groundMaterial(new THREE.MeshStandardMaterial({ map: picture, roughness: 1, side: THREE.DoubleSide }), { kind: 'blade', terrainMap, time, lawns: lawnHeights(lawns), paved });
  const mesh = bladeMesh(geo, mat, 'Campus grass blades');
  // The soft focus and the contact darkening read the ground's depth, not the blades': those passes draw with a
  // material of their own, which would leave every blade a metre-wide triangle at the origin. They hide whatever is
  // marked an overlay (hardware-depth.js) and then render, which runs the hook below; so the mark is on a holder the
  // hook never touches, and the hook shows or hides the blades inside it.
  const holder = new THREE.Group(); holder.name = 'Campus grass (near a low camera)'; holder.userData.runtimeOverlay = true;
  holder.add(mesh);
  let asked = true, primed = false;
  const before = scene.onBeforeRender, also = [];
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    const [renderer, , camera] = args, ready = asked && !!camera?.isPerspectiveCamera, low = ready && camera.position.y < R.high;
    // The first picture of the campus is drawn behind the loading veil. One blade of each kind is drawn in it, of no
    // height, so the shaders are ready and the paved map is made there, and not in the first frame of a flight down,
    // which stopped for a sixth of a second before the tall grass and over a third with it (measured 12/23/2026).
    const prime = ready && !low && !primed && !!renderer && holder.visible && !this.overrideMaterial;
    if (low || prime) primed = true;
    mesh.visible = low || prime; geo.instanceCount = prime ? 1 : count;
    for (const fn of also) fn(mesh.visible, this, prime);
  };
  scene.add(holder);
  return { mesh, holder, paved, time, setRenderTier(tier) { asked = !!(tier?.ao && tier?.msaa); }, update(t) { time.value = t; }, follow(fn) { also.push(fn); } };
}
// The tall grass of the open meadow: one more draw, two triangles a blade (the authored plane, whole), shown and
// hidden with the carpet. The campus's paved map is made the first time the grass is drawn (behind the loading veil, see above), from the
// scene as built.
export function tallGrass(scene, carpet, { terrainMap, picture, lawns = null }) {
  const T = GROUND.tall, base = plane(), geo = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, base.getAttribute(k));
  if (base.index) geo.setIndex(base.index.clone());       // both of the plane's triangles, as authored
  geo.userData = { ...base.userData };
  const count = T.count[0] + T.count[1], at = new Float32Array(count * 4), tuft = new Float32Array(count * 4), r = rng(51787);
  let i = 0;
  for (let ring = 0; ring < 2; ring++) {
    const end = i + T.count[ring], tile = T.tiles[ring];
    while (i < end) {
      // a tuft: several blades round one middle, of one shape and near one height; or a blade standing alone
      const inTuft = r() < T.tuft, n = inTuft ? Math.min(end - i, Math.round(T.tuftSize[0] + (T.tuftSize[1] - T.tuftSize[0]) * r())) : 1;
      const cx = r(), cz = r(), spread = (T.tuftSpread[0] + (T.tuftSpread[1] - T.tuftSpread[0]) * r()) / tile, kind = r(), tall = 0.45 + 0.55 * r();
      for (let k = 0; k < n; k++, i++) {
        const ang = r() * Math.PI * 2, rad = inTuft ? spread * Math.sqrt(r()) : 0;
        at.set([(cx + Math.cos(ang) * rad + 1) % 1, (cz + Math.sin(ang) * rad + 1) % 1, r(), ring], i * 4);
        // in a tuft most blades are its shape and the middle ones are the tallest
        tuft.set([inTuft && r() < 0.75 ? kind : r(), inTuft ? Math.min(1, Math.max(0, tall + (r() - 0.5) * 0.5 - 0.3 * rad / spread)) : r() * 0.5, r(), r()], i * 4);
      }
    }
  }
  geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(at, 4));
  geo.setAttribute('aTuft', new THREE.InstancedBufferAttribute(tuft, 4));
  geo.instanceCount = count;
  const mat = groundMaterial(new THREE.MeshStandardMaterial({ map: picture, roughness: 1, side: THREE.DoubleSide }), { kind: 'blade', terrainMap, time: carpet.time, lawns: lawnHeights(lawns), paved: carpet.paved, tall: true });
  const mesh = bladeMesh(geo, mat, 'Campus tall grass');
  carpet.holder.add(mesh);
  let baked = false;
  carpet.follow((shown, s, prime) => {
    mesh.visible = shown; geo.instanceCount = prime ? 1 : count;
    if (shown && !baked) {
      baked = true; setPaved(carpet.paved, pavedMap(s, meadowRect()));
      mat.pavedMap = carpet.paved.map.value;      // the stage frees the textures it finds on a material when a level goes; this one is only in the shader
    }
  });
  return { mesh };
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
  const tall = grass ? tallGrass(scene, grass, { terrainMap, picture, lawns }) : null;
  // update(t): the wind in the blades; the campus does not call it under reduced motion, so the grass stands still
  return { ground, meadow, blades: grass?.mesh ?? null, tall: tall?.mesh ?? null, paved: grass?.paved ?? null, setRenderTier: tier => grass?.setRenderTier(tier), update: t => grass?.update(t) };
}
