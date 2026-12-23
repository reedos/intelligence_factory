// The campus's paving seen from near the ground: asphalt and the gravel of the yards (12/23/2026).
// Until now both carried one soft grain a few metres wide (kit.js surfaceDetail) and nothing finer, so from eye level
// a road was a flat dark sheet, and further off that grain, drawn out sideways by the low view, read as ripples on
// water. Four things are added to the material each already had, in world space, with no new geometry:
//   stones    the aggregate: stones a couple of centimetres across (asphalt) or five to six (gravel), each its own
//             tone, dark binder or gaps between them, and a bent normal so the low light catches them
//   mottle    worn and patched stretches half a metre to a few metres across, tone only
//   lift      asphalt is lighter to a camera near the ground (see PAVING.asphalt.lift)
//   low view  the old wide grain and the mottle fade out as the view comes within a few degrees of the surface: seen
//             that low a wide patch is a streak a pixel tall, which is what read as water
// Both scales are one mipmapped tile whose channels average one half, and every term multiplies the colour by one
// plus or minus: far off each fades to exactly the colour the material had, so the view from the air keeps its tone.
// Only faces that look up take it (a kerb's side or a slab's edge keeps the plain finish). Phones keep the material
// they had: no extra lookups.
import * as THREE from 'three';
import { TEX } from '../app/render-quality.js';
import { surfaceDetail } from '../kit.js';
import { rng, fbm, centered, slopes, pack } from './campus-ground.js';

export const PAVING = {
  // stones: metres the tile covers at the stone scale; tone and slope it adds. mottle: metres at the wide scale; tone.
  // near: within this many metres the stones are at full strength, gone by the second (their mipmaps have long faded
  // by then; this only keeps a far road free of any last grain). low: the sine of the view's angle to the surface
  // below which the wide terms are gone, and above which they are whole (0.035 is 2 degrees, 0.2 is 11.5).
  // lift: how much lighter the surface is to a camera near the ground. The road's own colour is very dark (it was
  // chosen from the air, where the roads are thin dark lines); from eye level that drew a black sheet with nothing on
  // it. Worn asphalt under an open sky is a dark grey. `eye`: the lift is whole with the camera below the first
  // height (m) and gone by the second, so the air views keep the colour they had.
  asphalt: { stones: 1.25, tone: 0.5, relief: 0.55, mottle: 7.3, mottleTone: 0.16, rough: 0.1, lift: 1.6 },
  gravel: { stones: 3.3, tone: 0.62, relief: 0.95, mottle: 11.9, mottleTone: 0.14, rough: 0.06, lift: 0 },
  near: [60, 160], low: [0.035, 0.2], eye: [8, 40],
  // the grain each material had before (kit.js DETAILS for gravel; campus.js for asphalt), kept under the new terms
  base: { asphalt: { meters: 3.5, amount: 0.26, roughness: 0.14 }, gravel: { meters: 0.4, amount: 0.3, roughness: 0.1 } },
};

// The tile. R a stone's tone (the binder between stones is dark), G the wide mottle, B and A the slope of the stones'
// height. The stones are the cells of a jittered grid, 64 across the tile, so it wraps.
export function pavingPixels(n = 512, seed = 7331) {
  const r = rng(seed), cell = 8, cells = n / cell, N = n * n;
  const sx = new Float32Array(cells * cells), sy = new Float32Array(cells * cells), st = new Float32Array(cells * cells), sh = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) { sx[i] = 0.1 + 0.8 * r(); sy[i] = 0.1 + 0.8 * r(); st[i] = r(); sh[i] = r(); }
  const tone = new Float32Array(N), height = new Float32Array(N), smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell); let f1 = 1e9, f2 = 1e9, id = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const gx = cx + ox, gy = cy + oy, k = ((gy + cells) % cells) * cells + (gx + cells) % cells;
      const dx = (gx + sx[k]) * cell - x - 0.5, dy = (gy + sy[k]) * cell - y - 0.5, d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; id = k; } else if (d < f2) f2 = d;
    }
    const edge = f2 - f1, i = y * n + x;                 // pixels from the nearest gap between two stones
    tone[i] = (0.3 + 0.7 * st[id]) * (0.4 + 0.6 * smooth(0, 1.8, edge));
    height[i] = smooth(0, 2.6, edge) * (0.55 + 0.45 * sh[id]);
  }
  const [hx, hz] = slopes(height, n, 0.17);
  return pack(n, [centered(tone, 0.2), centered(fbm(n, [[5, 0.5], [10, 0.3], [20, 0.2]], r), 0.17), hx, hz]);
}
let tile = null;
export function pavingTile() {
  if (!tile) {
    tile = new THREE.DataTexture(pavingPixels(512), 512, 512, THREE.RGBAFormat);
    tile.name = 'Campus paving stones'; tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.colorSpace = THREE.NoColorSpace;
    tile.magFilter = THREE.LinearFilter; tile.minFilter = THREE.LinearMipmapLinearFilter; tile.generateMipmaps = true;
    tile.anisotropy = Math.max(TEX.anisotropy, 8); tile.needsUpdate = true;
  }
  return tile;
}

const f = v => Number(v).toFixed(4);
// Adds the finish to a shader that kit.js's world-space detail has already patched (it supplies vDWPos, vDWNormal and
// the grain `dn`). Exported for the test: the hooks are that patch's own lines and three's chunk names, and a change
// to either would otherwise leave the paving plain without a word.
export function patchPavingShader(shader, kind = 'asphalt') {
  const P = PAVING, K = P[kind];
  shader.uniforms.uPaving = { value: pavingTile() };
  const grain = /diffuseColor\.rgb \*= 1\.0 \+ \(dn - 0\.5\) \* ([0-9.]+);/;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D uPaving;')
    .replace(grain, (_, amount) => `
        vec3 pvTo = cameraPosition - vDWPos; float pvFar = length(pvTo);
        float pvLow = smoothstep(${f(P.low[0])}, ${f(P.low[1])}, abs(pvTo.y) / max(pvFar, 1e-4));
        float pvNear = 1.0 - smoothstep(${f(P.near[0])}, ${f(P.near[1])}, pvFar);
        float pvUp = smoothstep(0.6, 0.9, vDWNormal.y);
        dn = 0.5 + (dn - 0.5) * pvLow;
        diffuseColor.rgb *= 1.0 + (dn - 0.5) * ${amount};
        vec4 pvA = texture2D(uPaving, vDWPos.xz / ${f(K.stones)});
        vec4 pvB = texture2D(uPaving, vec2(0.8 * vDWPos.x + 0.6 * vDWPos.z, 0.8 * vDWPos.z - 0.6 * vDWPos.x) / ${f(K.mottle)} + vec2(0.37, 0.71));
        float pvStone = (pvA.r - 0.5) * pvNear * pvUp;
        vec2 pvSlope = (pvA.ba - 0.5) * ${f(K.relief * 2)} * pvNear * pvUp;
        diffuseColor.rgb *= (1.0 + pvStone * ${f(K.tone * 2)}) * (1.0 + (pvB.g - 0.5) * ${f(K.mottleTone * 2)} * pvLow * pvUp);${K.lift ? `
        diffuseColor.rgb *= 1.0 + ${f(K.lift)} * pvUp * (1.0 - smoothstep(${f(P.eye[0])}, ${f(P.eye[1])}, cameraPosition.y - vDWPos.y));` : ''}
        // a bent normal is shorter along the light than the flat one by its own length: give that back (as the grass does)
        diffuseColor.rgb *= sqrt(1.0 + dot(pvSlope, pvSlope));`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor - pvStone * ${f(K.rough * 2)}, 0.04, 1.0);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal - mat3(viewMatrix) * vec3(pvSlope.x, 0.0, pvSlope.y));`);
  const F = shader.fragmentShader;
  if (!F.includes('float pvStone') || !F.includes('vec3(pvSlope.x, 0.0, pvSlope.y)') || !F.includes('roughnessFactor - pvStone') || !shader.vertexShader.includes('vDWPos = dwp.xyz'))
    throw new Error('campus paving: shader hooks moved');
  return shader;
}
// A paving material for the campus: the grain it had, and on a desktop the stones and the mottle over it.
export function pavingMaterial(mat, kind = 'asphalt', { mobile = false } = {}) {
  const B = PAVING.base[kind];
  surfaceDetail(mat, B);
  if (mobile) return mat;
  pavingTile();                  // drawn now, with the level, rather than at the first frame
  const grain = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => { grain.call(mat, shader, renderer); patchPavingShader(shader, kind); };
  mat.customProgramCacheKey = () => `${key.call(mat)}-campus-paving-2-${kind}`;
  mat.userData = { ...mat.userData, campusPaving: kind };
  return mat;
}
