// The metal housings of the coherent module and the copper plugs (close-up review 12/25/2026, L8.4 and L9.10): one
// plated nickel for both halves of a housing, as the shipping parts are. Until then the lid was nickel and the case
// zinc, two colours and two roughnesses, and what lit them was mostly the mirror image of the stage's directional
// lights: a warm smear on the walls and flat white wherever a face looked back at one. Plated metal shows its
// surroundings, so here the housing reflects the level's own lighting room (stage.js, env 'plated'), the directional
// lights' glint is cut down, and what stands in the way of a reflection is worked out: the card over the tray, and
// the neighbouring fin. Presentation only: no shape changes. A few multiplications a pixel, on the housing alone.
import { THREE } from './side-kit.js';
import { surfaceDetail } from '../kit.js';

export const PLATED = Object.freeze({ color: [0.74, 0.735, 0.72], roughness: 0.3, glint: 0.22 });

/**
 * Give a build-owned material the plated finish. metal-library.js leaves it alone (`userData.ownFinish`).
 *   glint     the directional lights' share of the mirror image, 0 to 1
 *   covers    [{ rect: [cx, cz, hx, hz], y }] sheets that stand over the surface (a card, a lid), in scene units. Up to 4;
 *             change `y` through the returned handle as the hardware closes
 *   fins      { top, depth, along: 'x' | 'z', centres: [...], half } a finned face: fins run `along`, walls darken into the valley
 *   extra     more shader text for the end of the opaque stage (the copper cover's edge)
 */
export function platedShell(material, { color = PLATED.color, roughness = PLATED.roughness, glint = PLATED.glint, detail = {}, covers = [], fins = null, extra = '' } = {}) {
  material.color.setRGB(...color); material.metalness = 1; material.roughness = roughness; material.envMapIntensity = 1;
  material.userData.ownFinish = true;
  surfaceDetail(material, { pattern: 'brushed', meters: .014, amount: .03, roughness: .09, ...detail });
  const rects = Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(covers[i]?.rect || [0, 0, -1, -1])));
  const heights = Array.from({ length: 4 }, (_, i) => covers[i]?.y ?? -1e3);
  const c = fins?.centres || [0];
  const uniforms = {
    uShellRect: { value: rects }, uShellY: { value: heights }, uShellGlint: { value: glint },
    uFin: { value: new THREE.Vector4(fins?.top ?? 0, fins?.depth ?? 1, fins?.half ?? 0, fins ? 1 : 0) },
    uFinC: { value: new THREE.Vector3(c[0], c[1] ?? c[0], c[2] ?? c[0]) },
  };
  const base = material.onBeforeCompile, key = material.customProgramCacheKey();
  const across = fins?.along === 'z' ? 'x' : 'z';
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uShellRect[4]; uniform float uShellY[4]; uniform float uShellGlint; uniform vec4 uFin; uniform vec3 uFinC;')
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
            float inner = step(a, uFin.z) * (abs(shN.y) < 0.5 ? 1.0 : step(0.5, deep) * step(0.0, shN.y));   // the walls and the floor between fins, not the housing's own outer walls
            shOpen *= mix(1.0, mix(0.62, 0.3, deep), inner);
            // a fin's far bevel, seen edge on, is less than a pixel wide: at full brightness it breaks into a dotted line
            float bevel = step(0.3, shN.y) * step(shN.y, 0.95);
            shOpen *= mix(1.0, mix(0.4, 1.0, smoothstep(0.1, 0.5, dot(shN, normalize(cameraPosition - vDWPos)))), bevel);
          }` : ''}
          reflectedLight.directSpecular *= uShellGlint * mix(0.5, 1.0, shOpen);
          reflectedLight.indirectSpecular *= shOpen;
          reflectedLight.indirectDiffuse *= shOpen;
          vec3 shSum = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float shPeak = max(shSum.r, max(shSum.g, shSum.b));
          float shCap = shPeak > 0.6 ? (0.6 + 0.3 * (1.0 - exp(-(shPeak - 0.6) / 0.3))) / shPeak : 1.0;   // rolls off below white: bare metal shines, it does not glow
          reflectedLight.directSpecular *= shCap; reflectedLight.indirectSpecular *= shCap;
        }`);
    if (extra) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `${extra}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${key}-plated-${covers.length}-${fins ? across : '-'}-${extra.length}`;
  material.needsUpdate = true;
  return {
    material,
    setCoverY(i, y) { heights[i] = y; },
    setFinTop(y) { uniforms.uFin.value.x = y; },
  };
}
