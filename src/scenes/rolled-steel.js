// The compute tray's sheet steel, near enough to touch (close-up review 12/25/2026, L4.8): tray.js hands it to the art
// direction as `built.rolledSteel`, which dresses the zinc-plated family with it once the metal library has placed it.
import { detailTexture } from '../kit.js';

// Rolled sheet has a faint grain along the tray's length (the front's is across it): one lookup, value and roughness only.
// `fine`: the grain's scale, for a small part (a chip's lid) in place of a chassis wall.
export function rolledSteel(material, fine = 1) {
  if (Object.hasOwn(material, 'onBeforeCompile')) return;
  material.onBeforeCompile = shader => {
    shader.uniforms.uGrain = { value: detailTexture('brushed') };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrainAt;\nvarying vec3 vGrainN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 grainAt = vec4(transformed, 1.0); vec3 grainN = objectNormal;
        #ifdef USE_INSTANCING
          grainAt = instanceMatrix * grainAt; grainN = mat3(instanceMatrix) * grainN;
        #endif
        vGrainAt = (modelMatrix * grainAt).xyz; vGrainN = mat3(modelMatrix) * grainN;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrainAt;\nvarying vec3 vGrainN;\nuniform sampler2D uGrain;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 grainN = abs(normalize(vGrainN));
        vec2 grainUv = grainN.z > .7 ? vGrainAt.xy : grainN.x > .7 ? vGrainAt.zy : vGrainAt.zx;
        float grain = texture2D(uGrain, grainUv * vec2(${(.35 * fine).toFixed(3)}, ${(1.7 * fine).toFixed(3)})).r - .5;
        diffuseColor.rgb *= 1.0 + grain * .16;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + grain * .22, .08, 1.0);`);
  };
  material.customProgramCacheKey = () => `tray-rolled-grain|${fine}`;
}
