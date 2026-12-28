// The metal housings of the coherent module and the copper plugs (close-up review 12/25/2026, L8.4 and L9.10): one
// plated nickel for both halves of a housing, as the shipping parts are. Until then the lid was nickel and the case
// zinc, two colours and two roughnesses, and what lit them was mostly the mirror image of the stage's directional
// lights: a warm smear on the walls and flat white wherever a face looked back at one. Plated metal shows its
// surroundings, so here the housing reflects the level's own lighting room (stage.js, env 'plated'), the directional
// lights' glint is cut down, and what stands in the way of a reflection is worked out: the card over the tray, and
// the neighbouring fin. Presentation only: no shape changes. A few multiplications a pixel, on the housing alone.
import { THREE } from './side-kit.js';
import { surfaceDetail } from '../kit.js';

const TURN = 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );';

export const PLATED = Object.freeze({ color: [0.74, 0.735, 0.72], roughness: 0.3, glint: 0.02 });

/**
 * Give a build-owned material the plated finish. metal-library.js leaves it alone (`userData.ownFinish`).
 *   glint     the directional lights' share of the mirror image, 0 to 1
 *   covers    [{ rect: [cx, cz, hx, hz], y }] sheets that stand over the surface (a card, a lid), in scene units. Up to 4;
 *             change `y` through the returned handle as the hardware closes
 *   fins      { top, depth, along: 'x' | 'z', centres: [...], half, run: [a, b] } a finned face: fins run `along`, from a to b, walls darken into the valley
 *             fade: d (left out: the shade starts at once, over every face) the shade comes in over a distance d from a, and the fins' own
 *             ends and sloped tips take none: fins whose ends are cut back stand in the open there
 *   tent      { pitch: [x, z], y, near: [x, y, z] } where the lighting tent hangs: over the housing's middle (housings repeat
 *             every `pitch`, 0 for a single one), at height y, and how far its picture slides per unit along each axis
 *   env       this material's share of the tent's brightness
 *   posts     true where the part has round posts: a thin post mirrors the whole tent at once, as black and white bars, so
 *             surfaces that bend on a radius of about a millimetre are taken rougher
 *   extra     more shader text for the end of the opaque stage (the copper cover's edge)
 */
export function platedShell(material, { color = PLATED.color, roughness = PLATED.roughness, glint = PLATED.glint, detail = {}, covers = [], fins = null, tent = {}, env = 1, posts = false, extra = '' } = {}) {
  material.color.setRGB(...color); material.metalness = 1; material.roughness = roughness; material.envMapIntensity = 1;
  material.userData.ownFinish = true; material.userData.shellEnv = env;
  surfaceDetail(material, { pattern: 'brushed', meters: .014, amount: .03, roughness: .09, ...detail });
  const rects = Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(covers[i]?.rect || [0, 0, -1, -1])));
  const heights = Array.from({ length: 4 }, (_, i) => covers[i]?.y ?? -1e3);
  const c = fins?.centres || [0];
  const uniforms = {
    uShellRect: { value: rects }, uShellY: { value: heights }, uShellGlint: { value: glint },
    uFin: { value: new THREE.Vector4(fins?.top ?? 0, fins?.depth ?? 1, fins?.half ?? 0, fins ? 1 : 0) },
    uTentAt: { value: new THREE.Vector4(tent.x ?? 0, tent.y ?? 0, tent.z ?? 0, tent.pitch ?? 0) }, uTentNear: { value: new THREE.Vector3(...(tent.near || [.14, .5, .24])) },
    uFinRun: { value: new THREE.Vector2(...(fins?.run || [-1e3, 1e3])) },
    uFinC: { value: new THREE.Vector3(c[0], c[1] ?? c[0], c[2] ?? c[0]) },
  };
  const base = material.onBeforeCompile, key = material.customProgramCacheKey();
  const across = fins?.along === 'z' ? 'x' : 'z', open = fins?.fade > 0 ? fins.fade.toFixed(4) : '', end = `abs(shN.${across === 'z' ? 'x' : 'z'})`;
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uShellRect[4]; uniform float uShellY[4]; uniform float uShellGlint; uniform vec4 uFin; uniform vec3 uFinC; uniform vec2 uFinRun; uniform vec4 uTentAt; uniform vec3 uTentNear;')
      // The tent stands close to the housing, not at infinity: the mirrored ray starts from the point on the metal, so a flat
      // face shows a run of the tent, dark to light, from every side it is seen from.
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(TURN, `${TURN}
        vec3 tentP = vDWPos - uTentAt.xyz; if (uTentAt.w > 0.0) tentP.x -= uTentAt.w * floor(tentP.x / uTentAt.w + 0.5);
        reflectVec = normalize(reflectVec + tentP * uTentNear);`))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 shN = normalize(vDWNormal) * (gl_FrontFacing ? 1.0 : -1.0), shR = reflect(normalize(vDWPos - cameraPosition), shN);
          float shOpen = 1.0;
          ${covers.length ? `for (int i = 0; i < ${covers.length}; i++) {
            float h = uShellY[i] - vDWPos.y;
            if (h <= 0.0 || shR.y < 0.05) continue;
            float t = h / shR.y;                                        // where the mirrored ray meets the sheet above
            vec2 q = abs(vDWPos.xz + shR.xz * t - uShellRect[i].xy) - uShellRect[i].zw;
            float soft = 0.1 + 0.8 * material.roughness * t;          // the rougher the metal and the farther the sheet, the softer its image
            shOpen = min(shOpen, 1.0 - 0.7 * smoothstep(soft, -soft, max(q.x, q.y)));
          }` : ''}
          ${fins ? `{
            float a = min(min(abs(vDWPos.${across} - uFinC.x), abs(vDWPos.${across} - uFinC.y)), abs(vDWPos.${across} - uFinC.z));
            float deep = clamp((uFin.x - vDWPos.y) / uFin.y, 0.0, 1.0);
            float at = vDWPos.${across === 'z' ? 'x' : 'z'}, here = step(uFinRun.x, at) * step(at, uFinRun.y);   // the lid's scoop, beyond the fins, is no valley and no bevel
            float inner = here * step(a, uFin.z) * (abs(shN.y) < 0.5 ? 1.0 : step(0.5, deep) * step(0.0, shN.y));   // the walls and the floor between fins, not the housing's own outer walls${open && `
            inner *= smoothstep(uFinRun.x, uFinRun.x + ${open}, at) * (1.0 - smoothstep(0.25, 0.5, ${end}));`}
            shOpen *= mix(1.0, mix(0.62, 0.3, deep), inner);
            // a fin's far bevel, seen edge on, is less than a pixel wide: at full brightness it breaks into a dotted line
            float bevel = here * step(0.3, shN.y) * step(shN.y, 0.95)${open && ` * (1.0 - smoothstep(0.15, 0.3, ${end}))`};
            shOpen *= mix(1.0, mix(0.4, 1.0, smoothstep(0.1, 0.5, dot(shN, normalize(cameraPosition - vDWPos)))), bevel);
          }` : ''}
          // the stage's lamps are tinted: mirrored in nickel at full strength they paint a whole lid orange or blue
          reflectedLight.directSpecular = mix(vec3(dot(reflectedLight.directSpecular, vec3(.2126, .7152, .0722))), reflectedLight.directSpecular, .3);
          reflectedLight.directSpecular *= uShellGlint * mix(0.5, 1.0, shOpen);
          reflectedLight.indirectSpecular *= shOpen;
          reflectedLight.indirectDiffuse *= shOpen;
          vec3 shSum = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float shPeak = max(shSum.r, max(shSum.g, shSum.b));
          float shCap = shPeak > 0.42 ? (0.42 + 0.26 * (1.0 - exp(-(shPeak - 0.42) / 0.26))) / shPeak : 1.0;   // rolls off below white: bare metal shines, it does not glow
          reflectedLight.directSpecular *= shCap; reflectedLight.indirectSpecular *= shCap;
        }`);
    if (posts) shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        float shBend = length(fwidth(vDWNormal)) / max(1e-6, length(fwidth(vDWPos)));   // one over the radius, in scene units
        roughnessFactor = mix(roughnessFactor, 0.85, smoothstep(2.5, 5.0, shBend) * (1.0 - smoothstep(20.0, 40.0, shBend)));`);
    if (extra) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `${extra}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${key}-plated-${covers.length}-${fins ? across + open : '-'}-${extra.length}-${posts}`;
  material.needsUpdate = true;
  return {
    material,
    setCoverY(i, y) { heights[i] = y; },
    setTentY(y) { uniforms.uTentAt.value.y = y; },
    setFinTop(y) { uniforms.uFin.value.x = y; },
  };
}

/**
 * A shut housing over its chips in the Heat layer: the metal over each heat source glows warm, brightest over the source and gone a chip's
 * length or two away. `spots`: [{ at: [x, z], reach: [x, z], k }] in scene units, k from the site's heat rule (heat.js heatWeight), so the
 * brightest patch is over the part that makes the most heat. Goes over platedShell. Returns set(0..1).
 */
export function warmLid(material, spots, { color = [1.0, .30, .055], light = .27 } = {}) {
  const base = material.onBeforeCompile, key = material.customProgramCacheKey(), on = { value: 0 }, n = v => v.toFixed(4);
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer); shader.uniforms.uWarmLid = on;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWarmLid;')
      .replace('#include <opaque_fragment>', `if (uWarmLid > 0.0) {
          float warm = 0.0;
          ${spots.map(({ at, reach, k }) => `{ vec2 q = (vDWPos.xz - vec2(${n(at[0])}, ${n(at[1])})) / vec2(${n(reach[0])}, ${n(reach[1])}); warm += ${n(k)} * exp(-dot(q, q)); }`).join('\n          ')}
          float lit = dot(outgoingLight, vec3(.2126, .7152, .0722));
          outgoingLight = mix(outgoingLight, lit * vec3(${color.map(v => n(1.9 * v)).join(', ')}), uWarmLid * min(warm, 1.0) * .45) + uWarmLid * warm * vec3(${color.map(v => n(light * v)).join(', ')});
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${key}-warm-${spots.map(s => [...s.at, ...s.reach, s.k].map(n).join()).join('|')}-${light}-${color}`;
  material.needsUpdate = true;
  return value => { on.value = value; };
}

/**
 * Small bright metal round the cards (the pairs' foil, the ground bar, the braid): the stage's lamps are points, and where
 * one is mirrored straight at the eye the metal went far past white and bloomed over its neighbours. Their mirror image
 * rolls off below that instead; metal lit less than `knee` is as it was. Presentation only.
 */
export function rolledGlint(material, { knee = 0.4, span = 0.6, reach = 1.6 } = {}) {
  const base = material.onBeforeCompile, key = material.customProgramCacheKey(), n = v => v.toFixed(3);
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float glint = max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b));
          if (glint > ${n(knee)}) reflectedLight.directSpecular *= (${n(knee)} + ${n(span)} * (1.0 - exp(-(glint - ${n(knee)}) / ${n(reach)}))) / glint; }`);
  };
  material.customProgramCacheKey = () => `${key}-rolled-${knee}-${span}-${reach}`;
  material.needsUpdate = true;
}

/**
 * Smooth the shading of the curved faces of a mesh, in place: corners that share a point take one normal wherever their
 * facets meet at less than `crease` degrees (weighted by area, so a flat face stays flat beside its bevel). The shape is
 * unchanged. Plated metal mirrors each facet of a curve separately, which turned the lid's scoop and the round posts of
 * the lower halves into black and white bars.
 */
export function smoothCurves(geometry, crease = 32) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, index = geometry.index;
  if (!p || !n || geometry.userData.smoothCurves) return;
  geometry.userData.smoothCurves = true;
  geometry.computeBoundingSphere();
  const count = index ? index.count : p.count, tol = 1 / (geometry.boundingSphere.radius * 1e-5 || 1), corner = k => index ? index.getX(k) : k;
  const own = new Float32Array(p.count * 3), at = new Map(), faces = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let k = 0; k < count; k += 3) {
    const v = [corner(k), corner(k + 1), corner(k + 2)];
    a.fromBufferAttribute(p, v[0]); b.fromBufferAttribute(p, v[1]).sub(a); c.fromBufferAttribute(p, v[2]).sub(a); b.cross(c);   // length: twice the area
    const area = b.length(); if (!(area > 0)) continue;
    const face = { x: b.x / area, y: b.y / area, z: b.z / area, area };
    for (const i of v) {
      own[i * 3] += b.x; own[i * 3 + 1] += b.y; own[i * 3 + 2] += b.z;
      const key = `${Math.round(p.getX(i) * tol)},${Math.round(p.getY(i) * tol)},${Math.round(p.getZ(i) * tol)}`;
      if (!at.has(key)) at.set(key, new Set()); at.get(key).add(face); faces[i] = key;
    }
  }
  const limit = Math.cos(THREE.MathUtils.degToRad(crease)), out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    a.set(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]);
    if (!faces[i] || !(a.lengthSq() > 0)) { out[i * 3] = n.getX(i); out[i * 3 + 1] = n.getY(i); out[i * 3 + 2] = n.getZ(i); continue; }
    a.normalize(); b.set(0, 0, 0);
    for (const f of at.get(faces[i])) if (f.x * a.x + f.y * a.y + f.z * a.z >= limit) b.addScaledVector(c.set(f.x, f.y, f.z), f.area);
    (b.lengthSq() > 0 ? b.normalize() : b.copy(a)).toArray(out, i * 3);
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}
