// The ground under each small campus on the Scale across map: graded earth, dark brown, with an uneven soft edge into
// the land round it (close-up review L0.3, 12/25/2026: the pads were hard-edged green slabs that read as circuit
// boards). One instanced sheet, the same for the home campus and every other.
import * as THREE from 'three';

export const EARTH = {
  color: '#8a7158',      // graded earth in the map's blue moonlight, sRGB
  glow: '#2a1f15',       // and in the site's own lamps: with the two it reads as dark brown on screen
  reach: 14,             // real metres past the campus's outermost yard before the edge starts to fade
  lift: 0.03,            // km of map height over the campus's own glow, and under its roads and yards
  soft: 11,              // km the edge fades over, from the footprint outward: worked ground thins out into the land round it
  wobble: 1.8,           // km the edge wanders by, peak to peak, in long soft bays
};

// pads: [{ x, z, y, w, d, k }] in map km, y the glow's height, k the campus's size on the map
export function campusPads(pads) {
  const n = pads.length, over = EARTH.soft + EARTH.wobble / 2 + .1;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), half = new Float32Array(3 * n);
  const mat = new THREE.MeshLambertMaterial({ color: EARTH.color, emissive: EARTH.glow, transparent: true, depthWrite: false });
  mat.name = 'Campus graded earth';
  const m = new THREE.InstancedMesh(geo, mat, n), at = new THREE.Matrix4();
  pads.forEach((p, i) => {
    half.set([p.w / 2, p.d / 2, p.k], 3 * i);
    m.setMatrixAt(i, at.makeScale(p.w + 2 * over * p.k, 1, p.d + 2 * over * p.k).setPosition(p.x, p.y + EARTH.lift, p.z));
  });
  geo.setAttribute('aPad', new THREE.InstancedBufferAttribute(half, 3));
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aPad; varying vec3 vPad; varying vec2 vPadAt; varying vec2 vPadWorld;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPad = aPad; vPadAt = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); vPadWorld = vPadAt + instanceMatrix[3].xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPad; varying vec2 vPadAt; varying vec2 vPadWorld;
        float padHash(ivec2 i) { uint h = (uint(i.x + 1000000) * 73856093u) ^ (uint(i.y + 1000000) * 19349663u); h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; return float(h & 0xffffu) / 65535.0; }
        float padNoise(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(padHash(i), padHash(i + ivec2(1, 0)), f.x), mix(padHash(i + ivec2(0, 1)), padHash(i + ivec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float pK = vPad.z, pCorner = 0.12 * min(vPad.x, vPad.y);
        vec2 pQ = abs(vPadAt) - vPad.xy + pCorner;
        float pD = length(max(pQ, 0.0)) + min(max(pQ.x, pQ.y), 0.0) - pCorner;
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
        diffuseColor.rgb *= pTone;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= pTone;`);
  };
  mat.customProgramCacheKey = () => 'across-campus-pad-2';
  m.name = 'Campus graded pads'; m.renderOrder = 2.5; m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
  return m;
}
