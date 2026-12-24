// Wear on the campus's yard equipment, tanks, small buildings and concrete (12/23/2026).
// From eye level every enclosure, tank and pad was one clean even colour: an architect's model. This adds, in the
// shader and on top of whatever the material already does (a campus palette, the kit's surface detail), with no
// change to any shape and nothing drawn that is not weather:
//   unit      each unit its own small step of tone, so a row of forty generators is not forty copies of one colour
//   blotch    a slow change of tone a few metres wide, and a fine grain in the sheen that breaks up a clean highlight
//   dirt      a band at the foot, where rain throws soil up the wall, uneven along its top edge
//   streaks   thin runs down the walls, strongest under the top of the unit (its roof edge)
//   dust      a thin film on faces that look up
//   edges     paint worn thin where a corner is rounded, in chips, not as an outline
//   glass     on the operations building's curtain wall and the gatehouse's windows only: it reflects the dusk sky, and each pane sits a hair out of
//             true with its neighbours, so the sky breaks from pane to pane the way it does on a real one
//   plates    on the two big water tanks only: the rings of plates the shell is bolted from, each its own small step
//             of tone, with a seam between them
// It is all within WEAR_RANGE metres of the camera: full inside the first number, nothing beyond the second, and
// beyond it the shader skips the work. The opening view from the air stands 700 m and more from everything, so it is
// the picture it was. Glass and other polished finishes (roughness under about 0.3) take almost none of it.
// Where the pattern sits: on an instanced unit it rides with the unit (measured from the unit's own origin, which
// stands on its pad), so every copy differs and none swims; on merged geometry it sits in the world.
// The numbers are uniforms, so every palette that takes the finish shares one program. No mesh, triangle or draw is
// added: materials are patched, and a kit material is swapped for a campus-own copy of itself in the same mesh.
// Render tiers 3 and up skip it (setTier), and a phone's materials are never patched.
import * as THREE from 'three';
import { detailTexture } from '../kit.js';
import { weatherTexture } from './panel-finish.js';
import { TIERS } from '../app/render-quality.js';
import { ownPatch } from './campus-lamplight.js';

export const WEAR_RANGE = [70, 300];
const OFF = [-2, -1];                        // a range that is "beyond" at every distance
const DEFAULTS = {
  foot: null,                 // the ground's height under merged geometry (m); null: an instanced unit, measured from its own origin
  pad: 0,                     // an instanced unit's own concrete pad: the dirt band starts at its top (m above the origin)
  top: 0,                     // the unit's height above its foot, where rain runs start; 0: runs start anywhere
  tile: 7,                    // metres of wall one weather tile covers
  unit: 0.04,                 // each unit's step of tone, either way
  blotch: [11, 0.09],         // [tile (m), tone]: the tile's largest cells are an eighth of it
  grain: [0.9, 0.025],        // [tile (m), roughness]
  dirt: [0.8, 0.6],           // [amount, band height (m)]
  streak: [0.7, 1.8],         // [amount, length under the top (m)]
  dust: 0.3,                  // on faces that look up
  edge: [0.45, 6, 22],        // [amount, curvature (1/m) where it starts, where it is full]
  tanks: null,                // { at: [[x, z], [x, z]], radius, top, plate: [along (m), up (m)], seam (m), tone, streak: [amount, length] }
  glass: null,                // { x, pane: [along (m), up (m)], foot (m), rough, mirror, tilt }: a curtain wall's panes; x: the building's own centre line; lobby: its entry doors show the room behind them (WEAR_LOBBY)
  // linear colours: dry dust (on tops, and what runs leave on a dark finish), grime (what runs leave on a light one),
  // and the soil thrown up at the foot
  dustColor: [0.30, 0.27, 0.22], grimeColor: [0.085, 0.078, 0.066], soilColor: [0.15, 0.13, 0.105],
};
// What the glass reflects: the campus sky's own colours (campus-atmosphere.js, campusSkyDome; campus.js passes the same
// three), a dark line of trees along the horizon and dark ground under it. Two lookups of the grain for the tree tops
// and one for thin cloud; no second picture and no mirror pass.
const lin = css => { const c = new THREE.Color(css); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const sky = () => `
// How high the hills (x) and the tree crowns (y) stand in direction b, as a slope.
vec2 wearTrees(vec2 b) {
  return vec2(0.01 + 0.062 * smoothstep(0.25, 0.75, textureLod(uWearNoise, b * 0.8, 4.0).r) + 0.006 * textureLod(uWearNoise, b * 3.7, 2.0).r,
    0.03 * sqrt(smoothstep(0.42, 0.62, textureLod(uWearNoise, b * 2.3 + 0.31, 3.0).r)) + 0.013 * sqrt(textureLod(uWearNoise, b * 5.3, 2.5).r) + 0.006 * (textureLod(uWearNoise, b * 14.0, 1.0).r - 0.5) - 0.004);
}
// The sky's color comes from r. The outline comes from the two flat walls either side: rx and rz are what a wall facing x and
// one facing z would reflect here, turn how far round from the one to the other this is. A corner turns through the whole
// horizon in a few panes; read from r there, the outline was squeezed into spikes, and stepped from pane to pane. Bent from
// one wall's outline into the other's, it runs on round the corner in one line, and on a flat wall it is the plain reflection.
vec3 wearSky(vec3 r, vec2 rx, vec2 rz, float turn) {
  float up = max(r.y, 0.0);
  vec3 c = mix(${lin('#9b807a')}, ${lin('#254675')}, smoothstep(0.0, 0.18, up)); c = mix(c, ${lin('#081a3b')}, smoothstep(0.18, 0.7, up));
  float cloud = smoothstep(0.5, 0.66, textureLod(uWearNoise, r.xz / (up + 0.12) * vec2(0.045, 0.07), 3.0).r) * smoothstep(0.03, 0.1, up) * (1.0 - smoothstep(0.3, 0.6, up));
  c = mix(c, ${lin('#c9988f')}, 0.3 * cloud);
  rx = normalize(rx + 1e-5); rz = normalize(rz + 1e-5);
  vec2 trees = turn <= 0.0 ? wearTrees(rx) : turn >= 1.0 ? wearTrees(rz) : mix(wearTrees(rx), wearTrees(rz), turn);
  c = mix(${lin('#23403a')}, c, smoothstep(trees.x - 0.003, trees.x + 0.006, r.y));
  // in front of the hills, the trees at the campus's edge: crowns with gaps between them, darker and with a sharper outline
  c = mix(${lin('#0f1d17')}, c, smoothstep(trees.y - 0.0015, trees.y + 0.003, r.y));
  return mix(${lin('#2c3a35')}, c, smoothstep(-0.03, 0.0, r.y));
}`;

// The lobby behind the entry doors: the line of sight goes on through the glass into a room and shows what it meets there, so
// the room shifts behind the frame as the camera walks by. Dim and plain: a stone floor, a timber wall at the far end with a
// low desk in front of it, two rows of light in the ceiling. Nothing is added to the scene, and the rest of the building
// stays unlit. rough: the door sheet's own roughness, which is how the shader knows it (the curtain wall's glass is 0.07);
// x, z, half, top: where the doors stand in the office's own frame (m); room: its depth, half width, floor and ceiling.
export const WEAR_LOBBY = { rough: 0.03, mirror: 0.45, x: -17.23, z: [21], half: 0.9, top: 2.5, room: [7.5, 3.4, 0.2, 3.1] };
const lobby = () => { const [deep, wide, floor, ceiling] = WEAR_LOBBY.room.map(v => v.toFixed(2)); return `
vec3 wearLobby(vec3 p, vec3 d, float far) {       // p: on the door, x into the building, z along the wall from the door's middle
  d.x = max(d.x, 1e-3); vec3 k = 1.0 / (abs(d) + 1e-4);
  float tx = ${deep} * k.x, ty = (d.y < 0.0 ? p.y - ${floor} : ${ceiling} - p.y) * k.y, tz = (${wide} - p.z * sign(d.z)) * k.z, t = min(tx, min(ty, tz));
  vec3 q = p + d * t; float soft = 0.004 + 0.0016 * far, in2 = q.x / ${deep};
  float wash = 0.35 + 0.65 * smoothstep(0.2, 1.0, in2);                       // the light is over the desk
  vec3 c;
  if (t == tx) { float slat = abs(fract(q.z * 3.2) - 0.5); c = vec3(0.30, 0.165, 0.085) * (0.72 + 0.28 * smoothstep(0.03, 0.03 + 3.2 * soft, slat)) * (0.45 + 0.6 * smoothstep(0.4, 2.9, q.y)); }
  else if (t == tz) c = vec3(0.115, 0.10, 0.09) * wash * (0.6 + 0.4 * smoothstep(0.2, 2.6, q.y));
  else {
    float row = 1.0 - smoothstep(0.05, 0.05 + soft * 2.0, abs(abs(q.z) - 1.25)); row *= smoothstep(0.8, 0.8 + soft * 4.0, q.x);
    c = d.y < 0.0 ? vec3(0.10, 0.092, 0.085) * wash * (1.0 + 1.6 * (1.0 - smoothstep(0.0, 0.5, abs(abs(q.z) - 1.25)))) : mix(vec3(0.085, 0.08, 0.075) * wash, vec3(0.95, 0.78, 0.58), row);
  }
  float td = 5.4 * k.x; vec3 e = p + d * td;                                   // the desk's front, and its top in a line of light
  if (td < t) { float w = (1.0 - smoothstep(1.55, 1.55 + soft * 2.0, abs(e.z + 0.5))) * (1.0 - smoothstep(1.08, 1.08 + soft, e.y)); c = mix(c, mix(vec3(0.05, 0.047, 0.045), vec3(0.42, 0.33, 0.25), smoothstep(1.0 - soft, 1.0, e.y)), w); }
  return c * 0.62;                                                              // through tinted glass
}`; };

// The sun's glint on a rounded corner or a canopy's edge went twenty times over what the bloom starts at, and near the
// camera it burst into a white ball. Within the wear's range the brightest a glint gets is this, in the scene's light units.
const GLINT = `
      { float wearShine = max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b)); reflectedLight.directSpecular /= 1.0 + wearNear * wearShine / 1.5; }`;
const HASH = '\nfloat wearHash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }';
const HELPERS = `${HASH}
vec2 wearCover(vec2 d, vec2 a, float w, vec2 s) {
  vec2 m = clamp((min(d + 0.5 * a, vec2(0.5 * w)) - max(d - 0.5 * a, vec2(-0.5 * w))) / a, 0.0, 1.0);
  return mix(m, vec2(w) / s, clamp(a / s * 4.0 - 1.0, 0.0, 1.0));
}`;
// Everything that needs a screen-space derivative is worked out before the branch (a derivative inside a branch is
// undefined), and the pictures are read with those gradients inside it.
function body(o, palette) {
  const own = o.foot === null, tanks = !!o.tanks, glass = !!o.glass;
  return `
    float wearRough = 0.0; float wearDull = 0.0;
    float wearNear = 1.0 - smoothstep(uWearRange.x, uWearRange.y, length(vViewPosition));
    vec3 wearN = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix)); vec3 wearA = abs(wearN);
    vec3 wearP = vWearP.xyz${own ? '' : ' - vec3(0.0, uWearFoot, 0.0)'};
    float wearSeed = ${own ? 'vWearP.w' : '0.5'};
    float wearU = wearA.x > wearA.z ? wearP.z : wearP.x;
    vec2 wearUd = vec2(dFdx(wearU), dFdy(wearU));
    float wearRise = uWearA.y; vec2 wearRun2 = uWearC.zw;${tanks ? `
    // a water tank's shell: measured round its own axis, so the pattern wraps it
    vec2 wearT0 = vWearP.xz - uWearT.xy, wearT1 = vWearP.xz - uWearT.zw;
    float wearWhich = step(dot(wearT1, wearT1), dot(wearT0, wearT0));
    vec2 wearTc = mix(wearT0, wearT1, wearWhich);
    float wearTank = step(length(wearTc), uWearE.w + 0.8);
    vec2 wearTt = normalize(wearTc + vec2(1e-4, 0.0)); wearTt = vec2(-wearTt.y, wearTt.x);
    wearU = mix(wearU, atan(wearTc.y, wearTc.x) * uWearE.w, wearTank);
    wearUd = mix(wearUd, vec2(dot(dFdx(vWearP.xz), wearTt), dot(dFdy(vWearP.xz), wearTt)), wearTank);
    wearSeed = mix(wearSeed, 0.2 + 0.55 * wearWhich, wearTank);
    wearRise = mix(wearRise, uWearG.x, wearTank); wearRun2 = mix(wearRun2, uWearG.yz, wearTank);` : ''}
    float wearVert = 1.0 - smoothstep(0.45, 0.7, wearA.y);
    vec2 wearQ = mix(wearP.xz, vec2(wearU, wearP.y), wearVert) + wearSeed * 23.0;
    vec2 wearQx = mix(dFdx(wearP.xz), vec2(wearUd.x, dFdx(wearP.y)), wearVert), wearQy = mix(dFdy(wearP.xz), vec2(wearUd.y, dFdy(wearP.y)), wearVert);
    float wearPx = max(length(fwidth(vWearP.xyz)), 1e-5);
    float wearCurve = length(fwidth(wearN)) / wearPx;
    if (wearNear > 0.0) {
      // the pictures are read a little soft (gradients widened): a speck one pixel wide would crawl as the camera moves
      float wearK = wearNear * smoothstep(0.16, 0.38, ${palette ? 'vIfxRM.x' : 'roughness'});
      float wearBlot = textureGrad(uWearNoise, wearQ / uWearB.x, 2.0 * wearQx / uWearB.x, 2.0 * wearQy / uWearB.x).r - 0.5;
      float wearFine = textureGrad(uWearNoise, wearQ / uWearB.z, 2.0 * wearQx / uWearB.z, 2.0 * wearQy / uWearB.z).r - 0.5;
      vec4 wearWx = textureGrad(uWearWeather, wearQ / uWearA.z, 1.5 * wearQx / uWearA.z, 1.5 * wearQy / uWearA.z);
      float wearTone = 1.0 + ((wearSeed - 0.5) * 2.0 * uWearA.w + wearBlot * 2.0 * uWearB.y) * wearK;${tanks ? `
      vec2 wearM = uWearE.xy;
      float wearRing = floor(wearP.y / wearM.y);
      vec2 wearG = vec2(wearU + wearRing * 0.37 * wearM.x, wearP.y) / wearM; vec2 wearCell = floor(wearG);
      vec2 wearDj = (0.5 - abs(fract(wearG) - 0.5)) * wearM;
      vec2 wearGp = max(vec2(length(wearUd), length(vec2(wearQx.y, wearQy.y))), vec2(1e-5));
      vec2 wearJ = wearCover(wearDj, wearGp, uWearF.x, wearM);
      float wearOn = wearTank * wearVert * wearK;
      float wearSeam = max(wearJ.x, wearJ.y) * wearOn;
      float wearSeen = clamp(1.5 - 2.0 * max(wearGp.x / wearM.x, wearGp.y / wearM.y), 0.0, 1.0) * wearOn;
      wearCell.x = mod(wearCell.x, uWearE.z);   // a whole number of plates round the shell
      wearTone *= mix(1.0, 0.6, wearSeam) * (1.0 + (wearHash(wearCell + wearSeed * 7.0) - 0.5) * 2.0 * uWearF.z * wearSeen);
      wearRough += (wearHash(wearCell + 31.7) - 0.5) * 0.07 * wearSeen + wearSeam * 0.25;` : ''}
      // the band starts at the top of the unit's own pad; the pad's side takes a lower, thinner one from the ground
      float wearY = wearP.y - uWearA.x;
      float wearFoot = wearY < -0.02 ? 0.7 * clamp(1.0 - wearP.y / (0.45 * uWearC.y), 0.0, 1.0) : clamp(1.0 - wearY / uWearC.y, 0.0, 1.0);
      float wearDirt = clamp(wearFoot * wearFoot * (0.6 + 0.6 * wearWx.g) * (0.9 + 0.2 * wearWx.b) * uWearC.x * wearVert, 0.0, 1.0) * wearK;
      float wearTop = wearRise > 0.0 ? clamp(1.0 - (wearRise - wearP.y) / wearRun2.y, 0.0, 1.0) : 0.6;
      float wearStreak = wearWx.r * (0.3 + 0.7 * wearTop * wearTop) * wearRun2.x * wearVert;
      float wearDust = smoothstep(0.6, 0.9, wearN.y) * (0.35 + 1.3 * wearWx.g) * uWearD.x;
      float wearD = clamp(wearStreak * (0.9 + 0.2 * wearWx.b), 0.0, 1.0) * wearK;
      float wearFilm = clamp(wearDust * (0.75 + 0.5 * wearWx.b), 0.0, 1.0) * wearK;
      // worn edges: only where the corner is rounded in the model, only while it is wider than a pixel or so
      float wearEdge = smoothstep(uWearD.z, uWearD.w, wearCurve) * (1.0 - smoothstep(0.012, 0.04, wearPx))
        * smoothstep(-0.12, 0.1, wearFine + wearBlot * 0.6) * uWearD.y * wearK;
      diffuseColor.rgb *= wearTone;
      float wearLum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(uWearDust, uWearGrime, smoothstep(0.05, 0.2, wearLum)), wearD);
      diffuseColor.rgb = mix(diffuseColor.rgb, uWearDust, wearFilm);
      diffuseColor.rgb = mix(diffuseColor.rgb, uWearSoil, wearDirt);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + vec3(0.2, 0.2, 0.21), wearEdge);
${glass ? `
      if (${palette ? 'vIfxRM.x' : 'roughness'} < uWearGl.w && wearVert > 0.5) {
        vec2 wearGc = vec2(wearA.x > wearA.z ? ${own ? '0.5 * uWearGl.x + 0.25 * vWearP.z' : 'vWearP.z - vWearP.w'} : vWearP.x - uWearGo.x, wearP.y - uWearGo.y) / uWearGl.xy;
        vec2 wearGi = floor(wearGc), wearGf = fract(wearGc) - 0.5;
${o.glass.lobby ? `        bool wearDoor = ${palette ? 'vIfxRM.x' : 'roughness'} < ${(WEAR_LOBBY.rough + 0.01).toFixed(3)};\n` : ''}        vec2 wearGj = wearCover((0.5 - abs(wearGf)) * uWearGl.xy, max(vec2(length(wearUd), length(vec2(wearQx.y, wearQy.y))), vec2(1e-5)), ${own ? '0.0' : '0.022'}, uWearGl.xy);
        // each pane a little out of true, and a little bowed (a sealed unit always is)
        vec2 wearGt = (vec2(wearHash(wearGi + 3.1), wearHash(wearGi + 57.3)) - 0.5) * 2.0 * uWearGl.z + wearGf * 0.01;
        // (less of both seen along the wall, where a little tilt threw the tree line up and down into spikes)
        vec3 wearGv = inverseTransformDirection(normalize(-vViewPosition), viewMatrix); wearGt *= clamp(-1.4 * dot(wearGv, wearN) - 0.35, 0.0, 1.0);
        // round a corner the panes are bent, not set side by side: no step from one to the next
        float wearRound = smoothstep(0.0, 0.25, min(wearA.x, wearA.z)), wearTurn = smoothstep(0.01, 0.99, atan(wearA.z, wearA.x) / 1.5708); wearGt *= 1.0 - wearRound;
${o.glass.lobby ? '        if (wearDoor) { wearGj = vec2(0.0); wearGt = vec2(0.0); }   // a door leaf is one sheet, with no joints of its own\n' : ''}        vec3 wearGn = normalize(wearN + (wearA.x > wearA.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) * wearGt.x + vec3(0.0, wearGt.y, 0.0));
        float wearGo = pow(1.0 - clamp(-dot(wearGv, wearGn), 0.0, 1.0), 5.0), wearGs = max(wearGj.x, wearGj.y);
        totalEmissiveRadiance += wearSky(reflect(wearGv, wearGn), reflect(wearGv, normalize(vec3(wearN.x < 0.0 ? -1.0 : 1.0, wearGt.y, wearGt.x))).xz, reflect(wearGv, normalize(vec3(wearGt.x, wearGt.y, wearN.z < 0.0 ? -1.0 : 1.0))).xz, wearTurn) * mix(uWearGo.z * (0.94 + 0.12 * wearHash(wearGi + 9.7) * (1.0 - wearRound)), 0.95, wearGo) * (1.0 - 0.9 * wearGs) * (1.0 - 0.5 * wearFoot) * wearNear${o.glass.lobby ? ` * (wearDoor ? ${WEAR_LOBBY.mirror.toFixed(2)} : 1.0);
        if (wearDoor) totalEmissiveRadiance += wearLobby(vec3(0.0, wearP.y, abs(vWearP.z - vWearP.w) - ${WEAR_LOBBY.z[0].toFixed(1)}), vec3(wearGv.xy, wearGv.z * sign(vWearP.z - vWearP.w)), length(vViewPosition)) * (1.0 - wearGo) * wearNear` : ''};
        diffuseColor.rgb *= 1.0 - 0.45 * wearNear;
      }` : ''}
      wearDull = max(max(wearD, wearFilm), wearDirt);
      wearRough += (wearFine * 2.0 * uWearB.w + (wearSeed - 0.5) * 0.08) * wearK + wearDull * 0.3 - wearEdge * 0.18;
    }`;
}
// a tile size close to `want` that goes a whole number of times round a shell of circumference c
const wrap = (want, c) => c / Math.max(1, Math.round(c / want));
// Adds the wear to a compiled shader's source. Exported for the test: the hooks are three's own chunk names.
export function patchWearShader(shader, o, range) {
  const palette = shader.fragmentShader.includes('vIfxRM'), U = shader.uniforms, T = o.tanks, c = T ? 2 * Math.PI * T.radius : 0;
  const fit = v => T ? wrap(v, c) : v;
  U.uWearRange = range;
  U.uWearNoise = { value: detailTexture('grain') }; U.uWearWeather = { value: weatherTexture() };
  U.uWearA = { value: new THREE.Vector4(o.foot === null ? o.pad : 0, o.top, fit(o.tile), o.unit) };
  U.uWearFoot = { value: o.foot ?? 0 };
  U.uWearB = { value: new THREE.Vector4(fit(o.blotch[0]), o.blotch[1], fit(o.grain[0]), o.grain[1]) };
  U.uWearC = { value: new THREE.Vector4(o.dirt[0], o.dirt[1], o.streak[0], o.streak[1]) };
  U.uWearD = { value: new THREE.Vector4(o.dust, o.edge[0], o.edge[1], o.edge[2]) };
  if (T) {
    const plates = Math.max(1, Math.round(c / T.plate[0]));
    U.uWearE = { value: new THREE.Vector4(c / plates, T.plate[1], plates, T.radius) };
    U.uWearF = { value: new THREE.Vector4(T.seam, 0, T.tone, 0) };
    U.uWearG = { value: new THREE.Vector4(T.top, T.streak[0], T.streak[1], 0) };
    U.uWearT = { value: new THREE.Vector4(T.at[0][0], T.at[0][1], T.at[1][0], T.at[1][1]) };
  }
  if (o.glass) {
    const g = o.glass;
    U.uWearGl = { value: new THREE.Vector4(g.pane[0], g.pane[1], g.tilt, g.rough) };
    U.uWearGo = { value: new THREE.Vector3(g.x, g.foot, g.mirror) };
  }
  U.uWearDust = { value: new THREE.Vector3(...o.dustColor) }; U.uWearGrime = { value: new THREE.Vector3(...o.grimeColor) }; U.uWearSoil = { value: new THREE.Vector3(...o.soilColor) };
  // One varying: the place (from the unit's own origin on an instanced unit, in the world on merged geometry) and the
  // unit's seed. The seed is worked out here, once a vertex: hashed in the fragment from an interpolated origin it
  // differed in its last bits from pixel to pixel and turned every surface to a stipple, and a `flat` origin made the
  // Windows driver layer (ANGLE) run a geometry shader over every triangle: 1 ms a frame at the opening view.
  const own = o.foot === null, pars = 'varying vec4 vWearP;';
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${pars}${own ? HASH : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wearp = vec4(transformed, 1.0); vec4 wearo = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        wearp = instanceMatrix * wearp; wearo = instanceMatrix[3];
      #endif
      wearo = modelMatrix * wearo; vWearP = vec4((modelMatrix * wearp).xyz${own ? ' - wearo.xyz, wearHash(floor(wearo.xz * 8.0 + 0.5))' : `, ${o.glass ? 'wearo.z' : '0.0'}`});`);
  const F = shader.fragmentShader;
  // a palette material (campus-palette.js) has already replaced the roughness chunk with its own line
  const rough = F.includes('#include <roughnessmap_fragment>') ? '#include <roughnessmap_fragment>' : 'float roughnessFactor = vIfxRM.x;';
  const metal = F.includes('#include <metalnessmap_fragment>') ? '#include <metalnessmap_fragment>' : 'float metalnessFactor = vIfxRM.y;';
  shader.fragmentShader = F
    .replace('#include <common>', `#include <common>\n${pars}
      uniform vec2 uWearRange; uniform sampler2D uWearNoise; uniform sampler2D uWearWeather;
      uniform vec4 uWearA; uniform vec4 uWearB; uniform vec4 uWearC; uniform vec4 uWearD; uniform float uWearFoot; uniform vec3 uWearDust; uniform vec3 uWearGrime; uniform vec3 uWearSoil;${T ? '\n      uniform vec4 uWearE; uniform vec4 uWearF; uniform vec4 uWearG; uniform vec4 uWearT;' : ''}${o.glass ? '\n      uniform vec4 uWearGl; uniform vec3 uWearGo;' : ''}${HELPERS}${o.glass ? sky() : ''}${o.glass?.lobby ? lobby() : ''}`)
    .replace('#include <color_fragment>', `#include <color_fragment>${body(o, palette)}`)
    .replace(rough, `${rough}\n    roughnessFactor = clamp(roughnessFactor + wearRough, 0.04, 1.0);`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${GLINT}`)
    .replace(metal, `${metal}\n    metalnessFactor *= 1.0 - 0.85 * wearDull;`);   // dirt is not metal
  const V = shader.vertexShader, G = shader.fragmentShader;
  if (!V.includes('vWearP = vec4((modelMatrix') || !G.includes('float wearNear') || !G.includes('roughnessFactor + wearRough') || !G.includes('0.85 * wearDull') || !G.includes('float wearShine')) throw new Error('campus wear: shader hooks moved');
  return shader;
}
// Puts the wear on a material, after any shader patch it already carries. `range` is the uniform the finish reads its
// distances from (one object for the whole campus, so the render tier can switch every material at once).
export function wearFinish(mat, options, range) {
  const o = { ...DEFAULTS, ...options }, before = mat.onBeforeCompile, keyBefore = mat.customProgramCacheKey;
  // only what changes the shader's text is in the key: the numbers are uniforms
  const key = `${o.foot === null ? 'unit' : 'world'}${o.tanks ? '-tanks' : ''}${o.glass ? '-glass' : ''}${o.glass?.lobby ? '-lobby' : ''}`;
  mat.onBeforeCompile = function (shader, renderer) { before.call(this, shader, renderer); patchWearShader(shader, o, range); };
  mat.customProgramCacheKey = function () { return `${keyBefore.call(this)}|campus-wear-5-${key}`; };
  mat.userData = { ...mat.userData, campusWear: o };
  return mat;
}
// A campus-own copy of one of the kit's shared materials, with the kit's surface detail it carried (a clone drops it),
// and without the lamp light an earlier campus gave it: this campus gives the copy its own.
export function ownCopy(mat) {
  const copy = mat.clone(), { compile, key } = ownPatch(mat);
  if (compile) copy.onBeforeCompile = compile;
  if (key) copy.customProgramCacheKey = key;
  return copy;
}

// What each kind of thing takes. Catalog units by their asset name (campus-blender-catalog.js); the numbers differ
// where the thing does: a tall tower's runs are longer, a pad-mount's dirt band is lower.
const HOUSE = { tile: 9, streak: [0.75, 2.2], dirt: [0.85, 0.7], blotch: [12, 0.07], edge: [0.3, 6, 22] };
const TANK = { tile: 9, streak: [0.7, 3], dirt: [0.7, 0.6], dust: 0.4 };
export const WEAR_UNITS = {
  GENSET: { pad: 0.4, tile: 8, streak: [0.8, 2.4], dirt: [0.85, 0.8], unit: 0.05 },
  UNITSUB: { pad: 0.3, tile: 5, streak: [0.5, 1.0], dirt: [0.8, 0.45] },
  BESS: { pad: 0.3, tile: 6, streak: [0.7, 1.6], dirt: [0.8, 0.55] },
  BESS_PCS: { pad: 0.3, tile: 5, streak: [0.65, 1.3], dirt: [0.8, 0.45] },
  TOWER_CELL: { tile: 10, streak: [0.85, 4.5], dirt: [0.85, 0.9], blotch: [11, 0.1] },
  FUEL_TANK: TANK, FUEL_TANK_ACCESS: TANK,
  COOLER: { tile: 6, streak: [0.6, 1.5], dirt: [0.4, 0.3], dust: 0.35 },
  EHOUSE: HOUSE, CTRL_HOUSE: HOUSE, SHELTER: HOUSE,
  // its windows: three panes along the drive side, one across each end, with real mullions between them
  GATEHOUSE: { ...HOUSE, glass: { x: -4, pane: [2.667, 6], foot: 0, rough: 0.1, mirror: 0.2, tilt: 0.006 } },
  SUB_BREAKER: { tile: 6, streak: [0.55, 2], dirt: [0.7, 0.5] },
  'main transformers': { pad: 0.55, tile: 8, streak: [0.75, 3.5], dirt: [0.8, 0.7], blotch: [10, 0.1], dust: 0.35 },
};
// the kit's shared materials that the campus's merged parts are built from, and what each takes here
const WORLD = { foot: 0.2, top: 0, tile: 9, unit: 0 };
export const WEAR_KIT = {
  concrete: { ...WORLD, streak: [0.8, 2], dirt: [0.7, 0.5], blotch: [10, 0.11], dust: 0.2, edge: [0, 6, 22] },
  concreteDark: { ...WORLD, streak: [0.7, 2], dirt: [0.6, 0.45], blotch: [10, 0.11], dust: 0.2, edge: [0, 6, 22] },
  beige: { ...WORLD, streak: [0.75, 2.2], dirt: [0.85, 0.7] },
  white: { ...WORLD, streak: [0.65, 1.6], dirt: [0.8, 0.45] },
  steel: { ...WORLD, streak: [0.6, 1.6], dirt: [0.8, 0.5] },
  // galvanized: posts, poles, gantries, and the two water tanks' shells (a welded shell of rings 2.4 m tall)
  galv: { ...WORLD, streak: [0.5, 2], dirt: [0.7, 0.5], blotch: [11, 0.09], grain: [1.4, 0.03], dust: 0.12, edge: [0, 6, 22] },
};
export const WEAR_TANKS = { radius: 13, top: 12, plate: [6.8, 2.4], seam: 0.03, tone: 0.035, streak: [0.8, 7] };
// the concept architecture's canopies, columns and sign blade, and the office wing
export const WEAR_TRIM = { ...WORLD, foot: 0.15, tile: 10, streak: [0.5, 2], dirt: [0.7, 0.55], blotch: [12, 0.06], dust: 0.15, edge: [0.25, 6, 22] };
// the operations building's curtain wall: two panes between the mullions (which stand every 3 m) and two to a floor. Its
// glass is the only finish there smoother than `rough` (tools/blender/build-campus-architecture.py).
export const WEAR_GLASS = { pane: [1.5, 2.635], foot: 0.28, rough: 0.1, mirror: 0.3, tilt: 0.0055 };

const height = group => {
  const box = new THREE.Box3();
  group.traverse(o => { if (o.geometry) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); } });
  return box.isEmpty() ? 0 : box.max.y;
};
// The campus's one switch for the wear. Make it first; the pieces below are called as the level is built.
//   put(mat, o)        wear on a campus-own material
//   units(scene)       every group the catalog placed (userData.blenderAsset, and the main transformers' group)
//   builders(list, kit, { tanks })   the merged static parts: each kit material in them is swapped for a worn
//                      campus-own copy (the kit's own stay as they are for the other levels); tanks: the water
//                      tanks' centres [[x, z], [x, z]], or nothing where the campus has none; under: { kind: fn } a finish
//                      the campus puts on that kit material first (its concrete's grit), so the copy carries both
//   range              the uniform other finishes follow for the same distances (the halls' panel finish)
//   setTier(tier)      tiers 0 to 2 only: at tier 3 and up the range is "beyond" everywhere and the shader skips the work
// On a phone nothing is patched or swapped.
export function campusWear({ mobile = false } = {}) {
  const range = { value: new THREE.Vector2(...(mobile ? OFF : WEAR_RANGE)) };
  const done = new WeakSet();
  const put = (mat, o) => {
    if (mobile || !mat || done.has(mat) || !(mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) || mat.transparent) return mat;
    done.add(mat); return wearFinish(mat, o, range);
  };
  return {
    range, put,
    units(scene) {
      if (mobile) return;
      scene.traverse(group => {
        const name = group.userData?.blenderAsset || (group.name === 'Blender main transformers' ? 'main transformers' : null), o = name && WEAR_UNITS[name];
        if (!o) return;
        const top = height(group);
        group.traverse(mesh => { if (mesh.isMesh) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) put(m, { ...o, top }); });
      });
    },
    builders(list, kit, { tanks = null, under = {} } = {}) {
      if (mobile) return;
      const copies = new Map();
      for (const B of list) {
        const parts = [...B.parts];
        B.parts.clear();
        for (const [mat, geos] of parts) {
          const kind = Object.keys(WEAR_KIT).find(k => kit[k] === mat);
          if (kind && !copies.has(mat)) copies.set(mat, put((under[kind] ?? (m => m))(ownCopy(mat)), { ...WEAR_KIT[kind], ...(kind === 'galv' && tanks?.length === 2 ? { tanks: { ...WEAR_TANKS, at: tanks } } : {}) }));
          B.parts.set(kind ? copies.get(mat) : mat, geos);
        }
      }
    },
    setTier(tier) {
      const index = TIERS.indexOf(tier), on = !mobile && (index < 0 || index <= 2);
      range.value.set(...(on ? WEAR_RANGE : OFF));
    },
  };
}
