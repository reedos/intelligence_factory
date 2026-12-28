// The ground under each small campus on the Scale across map: graded earth, dark brown, with an uneven soft edge into
// the land round it (close-up review L0.3, 12/25/2026: the pads were hard-edged green slabs that read as circuit
// boards). One instanced sheet, the same for the home campus and every other.
//
// In the power layer the campus's glow (src/power-glow.js) lies under this ground, so the ground covered it and read as a
// black rectangle cut out of the light. It takes the glow on its surface instead: as bright as the glow at its edge,
// easing inward, on the grain of the earth. follow() reads the glow it belongs to; in the other layers there is none.
import * as THREE from 'three';

export const EARTH = {
  color: '#8a7158',      // graded earth in the map's blue moonlight, sRGB
  glow: '#2a1f15',       // and in the site's own lamps: with the two it reads as dark brown on screen
  reach: 14,             // real metres past the campus's outermost yard before the edge starts to fade
  lift: 0.03,            // km of map height over the campus's own glow, and under its roads and yards
  soft: 11,              // km the edge fades over, from the footprint outward: worked ground thins out into the land round it
  wobble: 1.8,           // km the edge wanders by, peak to peak, in long soft bays
  lit: { edge: 0.78, middle: 0.08, ease: 3 },   // share of the glow the ground takes at its edge and far inside, and how fast it eases
};

// pads: [{ id, x, z, y, w, d, k }] in map km, y the glow's height, k the campus's size on the map
// `ground` (across-ground.js): worked earth stops at the shore, where the ground's own picture has water
export function campusPads(pads, ground = null) {
  const n = pads.length, over = EARTH.soft + EARTH.wobble / 2 + .1;
  const light = new THREE.InstancedBufferAttribute(new Float32Array(4 * n), 4), glowing = { value: 0 };
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), half = new Float32Array(3 * n);
  const mat = new THREE.MeshLambertMaterial({ color: EARTH.color, emissive: EARTH.glow, transparent: true, depthWrite: false });
  mat.name = 'Campus graded earth';
  const m = new THREE.InstancedMesh(geo, mat, n), at = new THREE.Matrix4();
  pads.forEach((p, i) => {
    half.set([p.w / 2, p.d / 2, p.k], 3 * i);
    m.setMatrixAt(i, at.makeScale(p.w + 2 * over * p.k, 1, p.d + 2 * over * p.k).setPosition(p.x, p.y + EARTH.lift, p.z));
  });
  geo.setAttribute('aPad', new THREE.InstancedBufferAttribute(half, 3)); geo.setAttribute('aLight', light);
  mat.onBeforeCompile = shader => {
    shader.uniforms.uGlowing = glowing; shader.uniforms.uShore = { value: ground?.material.map ?? null }; shader.uniforms.uShoreAt = { value: new THREE.Vector4(...(ground?.extent ?? [0, 1, 0, 1])) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aPad; attribute vec4 aLight; varying vec4 vLight; varying vec3 vPad; varying vec2 vPadAt; varying vec2 vPadWorld;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPad = aPad; vLight = aLight; vPadAt = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); vPadWorld = vPadAt + instanceMatrix[3].xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vLight; uniform float uGlowing; uniform sampler2D uShore; uniform vec4 uShoreAt;
        varying vec3 vPad; varying vec2 vPadAt; varying vec2 vPadWorld;
        float padHash(ivec2 i) { uint h = (uint(i.x + 1000000) * 73856093u) ^ (uint(i.y + 1000000) * 19349663u); h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; return float(h & 0xffffu) / 65535.0; }
        float padNoise(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(padHash(i), padHash(i + ivec2(1, 0)), f.x), mix(padHash(i + ivec2(0, 1)), padHash(i + ivec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float pK = vPad.z, pCorner = 0.12 * min(vPad.x, vPad.y);
        vec2 pQ = abs(vPadAt) - vPad.xy + pCorner;
        float pD = length(max(pQ, 0.0)) + min(max(pQ.x, pQ.y), 0.0) - pCorner;
        float pFoot = pD;
        float pBay = padNoise(vPadWorld / (7.0 * pK));
        pD += (pBay - 0.5) * ${EARTH.wobble.toFixed(2)} * pK;
        // the fade follows a cosine, so neither end of it shows as a line
        float pFade = clamp(pD / (${EARTH.soft.toFixed(2)} * pK), 0.0, 1.0);
        // worked ground: five octaves of grain down to 40 m, each turned from the last and gone before it is under a pixel,
        // over a faint broad change of tone and the grader's passes along the site. No octave is strong enough to blotch.
        vec2 pP = vPadWorld / pK; float pPix = max(fwidth(pP.x), fwidth(pP.y)), pGrain = 0.0, pCell = 0.62, pAmp = 1.0;
        for (int i = 0; i < 5; i++) {
          float show = 1.0 - smoothstep(0.35, 0.9, pPix / pCell);
          pGrain += (padNoise(pP / pCell) - 0.5) * pAmp * show;
          pP = mat2(0.8, -0.6, 0.6, 0.8) * pP + 17.3; pCell *= 0.5; pAmp *= 0.97;
        }
        float pPass = padNoise(vec2(vPadWorld.x / (3.0 * pK), vPadWorld.y / (0.34 * pK))) - 0.5;
        float pTone = 0.93 + 0.1 * (pBay - 0.5) + 0.19 * pGrain + 0.12 * pPass * (1.0 - smoothstep(0.35, 0.9, pPix / 0.34));
        diffuseColor.a = 0.5 + 0.5 * cos(3.14159 * clamp(pFade + 0.03 * pGrain * smoothstep(0.0, 0.25, pFade), 0.0, 1.0));
        ${ground ? `vec3 pSea = texture2D(uShore, vec2((vPadWorld.x - uShoreAt.x) / (uShoreAt.y - uShoreAt.x), (uShoreAt.w - vPadWorld.y) / (uShoreAt.w - uShoreAt.z))).rgb;
        diffuseColor.a *= 1.0 - smoothstep(2.2, 3.4, pSea.b / max(pSea.r, 1e-5));` : ''}
        diffuseColor.rgb *= pTone;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= pTone;
        if (uGlowing > 0.0) {
          // outside the footprint it falls off as the glow does; inside, light comes in over all four sides, so the
          // corners are the brightest and no rectangle shows, and the earth's own brown comes back into it
          vec2 pSide = max(vPad.xy - abs(vPadAt), 0.0) / max(1e-4, min(vPad.x, vPad.y));
          float pOver = min(1.0, exp(-${EARTH.lit.ease.toFixed(2)} * pSide.x) + exp(-${EARTH.lit.ease.toFixed(2)} * pSide.y));
          float pLit = pFoot > 0.0 ? exp(-2.6 * pFoot / vLight.w) : mix(${EARTH.lit.middle.toFixed(2)}, 1.0, pOver);
          totalEmissiveRadiance += vLight.rgb * mix(vec3(1.1, 0.86, 0.66), vec3(1.0), pOver) * pLit * ${EARTH.lit.edge.toFixed(2)} * pTone * uGlowing;
        }`);
  };
  mat.customProgramCacheKey = () => `across-campus-pad-4-${!!ground}`;
  m.name = 'Campus graded pads'; m.renderOrder = 2.5; m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
  // the glow of the same campuses, once the stage has made it: its color and strength, and whether its layer is on
  const own = pads.map(p => p.id); let from = null;
  m.userData.follow = glow => {
    const u = glow?.mesh.visible && glow.mesh.material.uniforms; glowing.value = 0;
    if (!u) return;
    if (from !== glow) {
      const c = glow.mesh.geometry.attributes.aColor;
      glow.parts.forEach((p, i) => { const at = own.indexOf(p.id); if (at >= 0) light.setXYZW(at, ...[0, 1, 2].map(k => c.array[3 * i + k] * p.glow.gain), p.glow.margin); });
      light.needsUpdate = true; from = glow;
    }
    glowing.value = u.uBoost.value * u.uNear.value;
  };
  return m;
}
