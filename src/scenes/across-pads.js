// The ground under each small campus on the Scale across map: graded earth, dark brown, with an uneven soft edge into
// the land round it (close-up review L0.3, 12/25/2026: the pads were hard-edged green slabs that read as circuit
// boards). One instanced sheet, the same for the home campus and every other.
import * as THREE from 'three';

export const EARTH = {
  color: '#8a7158',      // graded earth in the map's blue moonlight, sRGB
  glow: '#2a1f15',       // and in the site's own lamps: with the two it reads as dark brown on screen
  reach: 14,             // real metres past the campus's outermost yard before the edge starts to fade
  lift: 0.03,            // km of map height over the campus's own glow, and under its roads and yards
  soft: 2.6,             // km the edge fades over
  wobble: 1.6,           // km the edge wanders by, peak to peak
};

// pads: [{ x, z, y, w, d, k }] in map km, y the glow's height, k the campus's size on the map
export function campusPads(pads) {
  const n = pads.length, over = EARTH.soft / 2 + EARTH.wobble / 2 + .1;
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
        float pBig = padNoise(vPadWorld / (3.6 * pK)), pMid = padNoise(vPadWorld / (1.3 * pK)), pFine = padNoise(vPadWorld / (0.22 * pK));
        pD += (pBig * 0.75 + pMid * 0.25 - 0.5) * ${EARTH.wobble.toFixed(2)} * pK;
        diffuseColor.a = 1.0 - smoothstep(-0.5, 0.5, pD / (${EARTH.soft.toFixed(2)} * pK));
        // worked ground: broad patches, a hint of the grader's passes along the site, a fine grain that goes before it can shimmer
        float pPass = padNoise(vec2(vPadWorld.x / (2.4 * pK), vPadWorld.y / (0.55 * pK)));
        float pGrain = 1.0 - smoothstep(0.25, 0.6, fwidth(vPadWorld.x) / (0.22 * pK));
        float pTone = 0.6 + 0.4 * pBig + 0.22 * pMid + 0.1 * pPass + 0.35 * (pFine - 0.5) * pGrain;
        diffuseColor.rgb *= pTone;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= pTone;`);
  };
  mat.customProgramCacheKey = () => 'across-campus-pad-1';
  m.name = 'Campus graded pads'; m.renderOrder = 2.5; m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
  return m;
}
