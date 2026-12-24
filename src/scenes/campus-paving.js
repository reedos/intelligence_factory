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
// Up close (12/23/2026): from a crouch the stones were far too big. One stone of the tile is 2 cm on a road and 5 cm
// in a yard, and half a metre from the eye that fills thirty to fifty pixels with a flat-topped cell: cobbles, or
// scales. So the same tile is read twice more, smaller and turned: a middle size and a fine one, a seventh of the
// first. The fine one comes in within a couple of metres of the eye, where the large cells lose most of their
// contrast and relief, so what is nearest reads as grit and aggregate, not as cells. Further off each size fades
// by its mipmaps, as before, and by distance, so nothing shimmers. Concrete gets the same treatment with its own
// numbers: no stones, a sandy grit and the fine streaks a broom leaves, so a pad no longer reads as a painted sheet.
import * as THREE from 'three';
import { TEX, TIERS } from '../app/render-quality.js';
import { MAT, surfaceDetail } from '../kit.js';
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
  // mid, fine: the tile read smaller, [times smaller than `stones`, tone, relief]. calm: what is left of the large
  // stones' tone and relief right at the eye. broom: [metres the tile covers along and across the streaks, tone, relief].
  asphalt: { stones: 1.25, tone: 0.5, relief: 0.55, mottle: 7.3, mottleTone: 0.16, rough: 0.1, lift: 1.6, calm: [0.4, 0.4], mid: [2.6, 0.32, 0.46], fine: [7, 0.36, 0.46] },
  gravel: { stones: 2.7, tone: 0.62, relief: 0.95, mottle: 11.9, mottleTone: 0.14, rough: 0.06, lift: 0, calm: [0.65, 0.7], mid: [1.9, 0.34, 0.55], fine: [6.5, 0.36, 0.6] },
  concrete: { stones: 0.9, tone: 0.05, relief: 0.05, mottle: 5.3, mottleTone: 0.1, rough: 0.05, lift: 0, calm: [1, 1], mid: [3, 0.1, 0.14], fine: [8, 0.22, 0.3], broom: [2.6, 0.17, 0.14, 0.24] },
  // Years of use (12/23/2026): from eye level half the picture was one even grain. `age`, near the ground only: [metres the
  // tile covers, tone of the slow stains it leaves, how dark a sealed crack is, its half width in metres].
  // The cracks are drawn once into a tile of their own (`crackPixels`): long ones that keep their heading, with short branches
  // that leave at an angle and thin out. `cracks`: metres that tile covers, how far from a crack it still tells the distance,
  // long cracks in it. They show in the parts where the mottle is over its mean, so the tile does not repeat to the eye.
  // (Until the third pass they were the line where the stain passes its mean: a contour, which closes in long loops.) `ageEye`: whole below the first camera height (m), gone by the
  // second; `ageFar`: the cracks are gone by the second of these distances, before they are thinner than a pixel.
  age: { asphalt: [19, 0.5, 0.45, 0.016], concrete: [13, 0.34, 0.2, 0.005] }, cracks: { meters: 26, reach: 0.3, count: 6 }, ageEye: [12, 60], ageFar: [18, 45],
  // Concrete in shade was a smooth blue sheet: at a low angle most of what the eye got was the sky's sheen, as on the grass.
  // Near the ground it keeps these shares of its red, green and blue, and the sky's soft light loses a little blue.
  sheen: [0.55, 0.5, 0.36], sky: [1.16, 0.97, 0.8],
  near: [60, 160], low: [0.035, 0.2], eye: [8, 40],
  soften: 0.5,      // mip levels the large stones are read blurrier by: ten metres off they sit
                    // at a pixel or two, and sparkled. Within arm's reach they are read sharp
  // metres from the eye: the fine size is whole within the first and gone by the second (`close`); the middle size (`mid`)
  close: [0.9, 2.6], middle: [2.5, 8],
  // the grain each material had before (kit.js DETAILS for gravel and concrete; campus.js for asphalt), kept under the new terms
  base: { asphalt: { meters: 3.5, amount: 0.26, roughness: 0.14 }, gravel: { meters: 0.4, amount: 0.3, roughness: 0.1 }, concrete: { meters: 0.8, amount: 0.14, roughness: 0.12 },
    pad: { meters: 2, amount: 0.18, roughness: 0.16 } },
};

// The tile. R a stone's tone (dark between stones and in their gaps), G the wide mottle, B and A the slope of the
// stones' height. The stones are lumps of many sizes thrown one over another, the higher hiding the lower, so they
// overlap as loose stone does; until 12/23/2026 they were the cells of a grid, which fitted together edge to edge and
// read as scales. A stone is about 8 pixels across, 64 to the tile; it wraps.
export function pavingPixels(n = 512, seed = 7331) {
  const r = rng(seed), N = n * n, mask = n - 1, tone = new Float32Array(N).fill(0.1), height = new Float32Array(N);
  const count = Math.round(N / 64 * 3.4);
  for (let k = 0; k < count; k++) {
    const x0 = r() * n, y0 = r() * n, big = r() * r();
    const a = 2.1 + 3.4 * big, b = a * (0.62 + 0.38 * r()), turn = r() * Math.PI, c = Math.cos(turn), s = Math.sin(turn);
    // an outline that is not an ellipse: three and five sided wobbles; and a top that tips one way
    const w3 = 0.16 * r(), w5 = 0.1 * r(), p3 = r() * 6.2832, p5 = r() * 6.2832, tipX = (r() - 0.5) * 0.09, tipY = (r() - 0.5) * 0.09;
    const top = 0.35 + 0.4 * r() + 0.25 * big, light = 0.3 + 0.7 * r(), reach = Math.ceil(a * 1.3) + 1, ix = Math.floor(x0), iy = Math.floor(y0);
    for (let oy = -reach; oy <= reach; oy++) for (let ox = -reach; ox <= reach; ox++) {
      const dx = ix + ox + 0.5 - x0, dy = iy + oy + 0.5 - y0, u = (c * dx + s * dy) / a, v = (c * dy - s * dx) / b, ang = Math.atan2(v, u);
      const d = Math.sqrt(u * u + v * v) * (1 + w3 * Math.cos(3 * ang + p3) + w5 * Math.cos(5 * ang + p5));
      if (d >= 1) continue;
      const dome = Math.sqrt(1 - d * d), h = top * (0.3 + 0.7 * dome) + tipX * dx + tipY * dy, i = ((iy + oy) & mask) * n + ((ix + ox) & mask);
      if (h <= height[i]) continue;
      height[i] = h; tone[i] = light * (0.35 + 0.65 * Math.min(1, dome * 1.5)) * (0.55 + 0.6 * top);   // dark at the rim and lower down
    }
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

// The cracks' tile: each pixel holds how far it is from the nearest crack, 0 on one to 1 at `reach` metres and beyond, so a
// crack's edge stays sharp however close the eye is. Near its tips a crack's distance is counted a little longer, and it
// thins to nothing. It wraps. `lines` (for the test): the cracks as drawn, [x, z, x, z, ...] in metres.
export function crackPixels(n = 1024, seed = 911, lines = []) {
  const { meters, reach, count } = PAVING.cracks, r = rng(seed), px = meters / n, far = new Float32Array(n * n).fill(reach), wide = 0.03;
  const wrap = i => ((i % n) + n) % n;
  const draw = (x, z, heading, length, sharpEnd, depth) => {
    const path = [x, z], turns = []; let gone = 0, drift = 0, next = 1 + r() * 2.5;
    while (gone < length) {
      // short straight pieces, each a little off the crack's own heading and never adding up to a curve
      const step = 0.1 + 0.3 * r() * r(); drift = 0.8 * drift + 0.12 * (r() - 0.5);
      const a = heading + drift + (r() - 0.5) * 0.9, x1 = x + Math.cos(a) * step, z1 = z + Math.sin(a) * step;
      const thin = t => wide * (1 - Math.min(1, (length - t) / (0.35 * length))) + (sharpEnd ? wide * (1 - Math.min(1, t / (0.2 * length))) : 0), t0 = thin(gone), t1 = thin(Math.min(length, gone + step));
      const u0 = Math.floor((Math.min(x, x1) - reach) / px), u1 = Math.ceil((Math.max(x, x1) + reach) / px), v0 = Math.floor((Math.min(z, z1) - reach) / px), v1 = Math.ceil((Math.max(z, z1) + reach) / px);
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const dx = (u + 0.5) * px - x, dz = (v + 0.5) * px - z, k = Math.max(0, Math.min(1, (dx * (x1 - x) + dz * (z1 - z)) / (step * step)));
        const d = Math.hypot(dx - k * (x1 - x), dz - k * (z1 - z)) + t0 + (t1 - t0) * k, i = wrap(v) * n + wrap(u); if (d < far[i]) far[i] = d;
      }
      x = x1; z = z1; gone += step; path.push(x, z);
      if (depth && gone > next && gone < 0.85 * length) { turns.push([x, z, a]); next = gone + 1.6 + r() * 3.5; }
    }
    lines.push(path);
    for (const [bx, bz, a] of turns) draw(bx, bz, a + (r() < 0.5 ? -1 : 1) * (0.7 + 0.5 * r()), 0.6 + 2.2 * r() * r(), false, 0);
  };
  // half of them run along the road and half across it, near enough
  for (let k = 0; k < count; k++) draw((k + r()) / count * meters, ((k * 0.62 + 0.2 * r()) % 1) * meters, (k % 2) * Math.PI / 2 + (r() - 0.5) * 0.5, 5 + 6 * r(), true, 1);
  const out = new Uint8Array(n * n); for (let i = 0; i < out.length; i++) out[i] = Math.round(255 * far[i] / reach);
  return out;
}
let cracks = null;
export function crackTile() {
  if (!cracks) {
    cracks = new THREE.DataTexture(crackPixels(), 1024, 1024, THREE.RedFormat);
    cracks.name = 'Campus paving cracks'; cracks.wrapS = cracks.wrapT = THREE.RepeatWrapping; cracks.colorSpace = THREE.NoColorSpace;
    cracks.magFilter = THREE.LinearFilter; cracks.minFilter = THREE.LinearMipmapLinearFilter; cracks.generateMipmaps = true;
    cracks.anisotropy = Math.max(TEX.anisotropy, 8); cracks.needsUpdate = true;
  }
  return cracks;
}

const f = v => Number(v).toFixed(4);
// Adds the finish to a shader that kit.js's world-space detail has already patched (it supplies vDWPos, vDWNormal and
// the grain `dn`). Exported for the test: the hooks are that patch's own lines and three's chunk names, and a change
// to either would otherwise leave the paving plain without a word.
export function patchPavingShader(shader, kind = 'asphalt') {
  const P = PAVING, K = P[kind];
  shader.uniforms.uPaving = { value: pavingTile() }; if (P.age[kind]) { shader.uniforms.uPavingAge = years; shader.uniforms.uPavingCracks = { value: crackTile() }; }
  const grain = /diffuseColor\.rgb \*= 1\.0 \+ \(dn - 0\.5\) \* ([0-9.]+);/;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform sampler2D uPaving;${P.age[kind] ? '\nuniform float uPavingAge; uniform sampler2D uPavingCracks;' : ''}`)
    .replace(grain, (_, amount) => `
        vec3 pvTo = cameraPosition - vDWPos; float pvFar = length(pvTo);
        float pvLow = smoothstep(${f(P.low[0])}, ${f(P.low[1])}, abs(pvTo.y) / max(pvFar, 1e-4));
        float pvNear = 1.0 - smoothstep(${f(P.near[0])}, ${f(P.near[1])}, pvFar);
        float pvUp = smoothstep(0.6, 0.9, vDWNormal.y);
        dn = 0.5 + (dn - 0.5) * pvLow;
        diffuseColor.rgb *= 1.0 + (dn - 0.5) * ${amount};
        vec4 pvA = texture2D(uPaving, vDWPos.xz / ${f(K.stones)}, ${f(P.soften)} * smoothstep(${f(P.close[0])}, ${f(P.middle[1])}, pvFar));
        vec4 pvB = texture2D(uPaving, vec2(0.8 * vDWPos.x + 0.6 * vDWPos.z, 0.8 * vDWPos.z - 0.6 * vDWPos.x) / ${f(K.mottle)} + vec2(0.37, 0.71));
        // up close: the large stones calm down and the same tile, smaller and turned, takes over
        float pvClose = 1.0 - smoothstep(${f(P.close[0])}, ${f(P.close[1])}, pvFar);
        float pvMid = (1.0 - smoothstep(${f(P.middle[0])}, ${f(P.middle[1])}, pvFar)) * pvUp;
        float pvStone = (pvA.r - 0.5) * pvNear * pvUp * mix(1.0, ${f(K.calm[0])}, pvClose);
        vec2 pvSlope = (pvA.ba - 0.5) * ${f(K.relief * 2)} * pvNear * pvUp * mix(1.0, ${f(K.calm[1])}, pvClose);
        vec4 pvM = texture2D(uPaving, vec2(0.8 * vDWPos.x + 0.6 * vDWPos.z, 0.8 * vDWPos.z - 0.6 * vDWPos.x) / ${f(K.stones / K.mid[0])} + vec2(0.19, 0.53));
        vec4 pvF = texture2D(uPaving, vec2(0.6 * vDWPos.x - 0.8 * vDWPos.z, 0.6 * vDWPos.z + 0.8 * vDWPos.x) / ${f(K.stones / K.fine[0])} + vec2(0.71, 0.29));
        vec2 pvMs = pvM.ba - 0.5, pvFs = pvF.ba - 0.5;
        pvSlope += vec2(0.8 * pvMs.x - 0.6 * pvMs.y, 0.6 * pvMs.x + 0.8 * pvMs.y) * ${f(K.mid[2] * 2)} * pvMid
          + vec2(0.6 * pvFs.x + 0.8 * pvFs.y, 0.6 * pvFs.y - 0.8 * pvFs.x) * ${f(K.fine[2] * 2)} * pvClose * pvUp;
        float pvGrit = (1.0 + (pvM.r - 0.5) * ${f(K.mid[1] * 2)} * pvMid) * (1.0 + (pvF.r - 0.5) * ${f(K.fine[1] * 2)} * pvClose * pvUp);${K.broom ? `
        // the streaks a broom leaves: the tile drawn out one way
        vec4 pvR = texture2D(uPaving, vDWPos.xz / vec2(${f(K.broom[0])}, ${f(K.broom[1])}) + vec2(0.43, 0.07));
        pvGrit *= 1.0 + (pvR.r - 0.5) * ${f(K.broom[2] * 2)} * pvMid;
        pvSlope.y += (pvR.a - 0.5) * ${f(K.broom[3] * 2)} * pvMid;` : ''}
        diffuseColor.rgb *= (1.0 + pvStone * ${f(K.tone * 2)}) * pvGrit * (1.0 + (pvB.g - 0.5) * ${f(K.mottleTone * 2)} * pvLow * pvUp);${K.lift ? `
        diffuseColor.rgb *= 1.0 + ${f(K.lift)} * pvUp * (1.0 - smoothstep(${f(P.eye[0])}, ${f(P.eye[1])}, cameraPosition.y - vDWPos.y));` : ''}
${P.age[kind] ? `        float pvAged = uPavingAge * pvUp * (1.0 - smoothstep(${f(P.ageEye[0])}, ${f(P.ageEye[1])}, cameraPosition.y - vDWPos.y)), pvCrack = 0.0;
        if (uPavingAge > 0.0) {
          float pvG = texture2D(uPaving, vec2(0.96 * vDWPos.x - 0.28 * vDWPos.z, 0.96 * vDWPos.z + 0.28 * vDWPos.x) / ${f(P.age[kind][0])} + vec2(0.11, 0.83)).g - 0.5;
          float pvPx = max(length(fwidth(vDWPos.xz)), 1e-4);
          // how far the nearest crack is, in metres (its edge a little rough), and the share of the pixel it covers
          float pvLine = texture2D(uPavingCracks, vDWPos.xz / ${f(P.cracks.meters)}).r * ${f(P.cracks.reach)} + (pvM.r - 0.5) * 0.012 * pvMid;
          pvCrack = clamp((${f(P.age[kind][3])} + 0.5 * pvPx - pvLine) / pvPx, 0.0, 1.0) * min(1.0, ${f(2 * P.age[kind][3])} / pvPx + 0.2)
            * smoothstep(-0.05, 0.05, pvB.g - 0.5) * (1.0 - smoothstep(${f(P.ageFar[0])}, ${f(P.ageFar[1])}, pvFar));
          diffuseColor.rgb *= 1.0 + (clamp(pvG * ${f(P.age[kind][1] * 2)}, -0.6, 0.6) * pvLow - ${f(P.age[kind][2])} * pvCrack) * pvAged;
        }` : ''}
        // a bent normal is shorter along the light than the flat one by its own length: give that back (as the grass does)
        diffuseColor.rgb *= sqrt(1.0 + dot(pvSlope, pvSlope));`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor - pvStone * ${f(K.rough * 2)}, 0.04, 1.0);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal - mat3(viewMatrix) * vec3(pvSlope.x, 0.0, pvSlope.y));`);
  if (kind === 'concrete') shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectSpecular *= mix(vec3(1.0), vec3(${P.sheen.map(f).join(', ')}), pvAged);
        reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(${P.sky.map(f).join(', ')}), pvAged);`);
  const F = shader.fragmentShader;
  if (!F.includes('float pvStone') || !F.includes('float pvGrit') || !F.includes('vec3(pvSlope.x, 0.0, pvSlope.y)') || !F.includes('roughnessFactor - pvStone') || !shader.vertexShader.includes('vDWPos = dwp.xyz'))
    throw new Error('campus paving: shader hooks moved');
  if (kind === 'concrete' && !F.includes('reflectedLight.indirectSpecular *= mix(vec3(1.0)')) throw new Error('campus paving: shader hooks moved (light)');
  return shader;
}
// The years of use are for render tiers 0 to 2, as the wear is (campus-wear.js): one number switches every material.
const years = { value: 1 };
export const setPavingTier = tier => { years.value = TIERS.indexOf(tier) > 2 ? 0 : 1; };
// A paving material for the campus: the grain it had, and on a desktop the stones and the mottle over it. `base`
// names the grain it had, where that is not the kind's own (the halls' pads: 'pad').
// `userData.campusPaving` names the kind. Asphalt is ground and no more, lit by the painted pools alone. Yard rock and
// concrete have upright faces too (a yard's edge, plinths, piers, pads), which take a lamp's light as walls do
// (campus-lamplight.js), and what is built of concrete gets a shade at its foot (campus-grounding.js).
export function pavingMaterial(mat, kind = 'asphalt', { mobile = false, base = kind } = {}) {
  const B = PAVING.base[base];
  surfaceDetail(mat, B);
  if (mobile) return mat;
  pavingTile(); crackTile();     // drawn now, with the level, rather than at the first frame
  const grain = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => { grain.call(mat, shader, renderer); patchPavingShader(shader, kind); };
  mat.customProgramCacheKey = () => `${key.call(mat)}-campus-paving-6-${kind}`;
  mat.userData = { ...mat.userData, campusPaving: kind };
  return mat;
}
// The campus's concrete: kerbs, equipment pads, pier caps and sleepers are built from the kit's two shared concretes,
// which every level uses. On a desktop the campus's own meshes take a copy of each with the finish above; nothing is
// added or drawn twice, and no other level's concrete changes. A phone keeps the material it had.
// The merged static parts have their copies already, with the campus's wear on them: `concreteFinish` goes on those
// first (campus-wear.js builders), so a pad has the grit and the soil line both.
export const concreteFinish = mat => pavingMaterial(mat, 'concrete');
export function campusConcrete(scene, { mobile = false } = {}) {
  if (mobile) return 0;
  const own = new Map(); let n = 0;
  scene.traverse(o => {
    if (!o.isMesh || (o.material !== MAT.concrete && o.material !== MAT.concreteDark)) return;
    if (!own.has(o.material)) own.set(o.material, concreteFinish(o.material.clone()));
    o.material = own.get(o.material); n++;
  });
  return n;
}
