// The fences' chain-link fabric (12/23/2026). The perimeter and the substation yard fence were posts and two rails
// with nothing between them: from eye level a row of sticks, and from far off a line of dashes. Each span between two
// corners now carries one flat panel from the ground to the top rail, and the shader draws the woven wire on it:
// two families of wires at 45 degrees, FENCE.pitch apart, FENCE.wire thick. No picture is used.
//   - A wire thinner than a pixel is drawn by the share of the pixel it covers, and once a pixel holds more than half
//     a mesh the panel is the fabric's even cover (about a seventh), so it never crawls and never closes into a wall.
//   - Past FENCE.fade[0] metres from the camera the panel thins out, and it is gone at FENCE.fade[1]: the view from
//     the air is the posts and rails it was.
//   - It is lit like the posts (it takes the sun and the shade of the trees) and seen from both sides.
// The panel writes no depth and its material's opacity stays under 0.6: by the stage's own rule that makes it a veil,
// not a wall, so the camera's flights, the soft focus, the flow check and the clearance map pass through it as they
// passed between the posts. The shader sets the wire's alpha by itself; `opacity` is not used for the look.
// Two triangles a span and one draw for all of them. A phone does not get it.
import * as THREE from 'three';

export const FENCE = { top: 2.4, foot: 0.03, pitch: 0.06, wire: 0.0046, fade: [230, 480], color: 0x7f868d };
const f = v => Number(v).toFixed(4);

// Exported for the test: the hooks are three's own chunk names.
export function patchFenceShader(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFenceAt;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFenceAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vFenceAt;
      float fenceHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      // the share of a pixel a wire covers: d from its centre, a the pixel's size, w its width, s the spacing
      vec2 fenceCover(vec2 d, vec2 a, float w, float s) {
        vec2 m = clamp((min(d + 0.5 * a, vec2(0.5 * w)) - max(d - 0.5 * a, vec2(-0.5 * w))) / a, 0.0, 1.0);
        return mix(m, vec2(w / s), clamp(a / s * 4.0 - 1.0, 0.0, 1.0));
      }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 fenceN = normalize(cross(dFdx(vFenceAt), dFdy(vFenceAt)));
      float fenceU = abs(fenceN.x) > abs(fenceN.z) ? vFenceAt.z : vFenceAt.x;
      vec2 fenceD = vec2(fenceU + vFenceAt.y, fenceU - vFenceAt.y) * 0.70710678;
      vec2 fencePx = max(fwidth(fenceD), vec2(1e-6));
      vec2 fenceCell = floor(fenceD / ${f(FENCE.pitch)} + 0.5);
      vec2 fenceL = abs(fract(fenceD / ${f(FENCE.pitch)} + 0.5) - 0.5) * ${f(FENCE.pitch)};
      vec2 fenceC = fenceCover(fenceL, fencePx, ${f(FENCE.wire)}, ${f(FENCE.pitch)});
      // each wire its own tone (zinc weathers unevenly), fading out with the wires themselves
      float fenceSeen = clamp(1.5 - 3.0 * max(fencePx.x, fencePx.y) / ${f(FENCE.pitch)}, 0.0, 1.0);
      float fenceTone = mix(fenceHash(vec2(fenceCell.x, 3.0)), fenceHash(vec2(7.0, fenceCell.y)), step(fenceC.x, fenceC.y));
      diffuseColor.rgb *= 1.0 + (fenceTone - 0.5) * 0.5 * fenceSeen;
      float fenceFar = 1.0 - smoothstep(${f(FENCE.fade[0])}, ${f(FENCE.fade[1])}, length(vViewPosition));
      diffuseColor.a = (1.0 - (1.0 - fenceC.x) * (1.0 - fenceC.y)) * fenceFar;
      if (diffuseColor.a < 0.004) discard;`);
  const V = shader.vertexShader, F = shader.fragmentShader;
  if (!V.includes('vFenceAt = (modelMatrix') || !F.includes('fenceCover(fenceL') || !F.includes('diffuseColor.a = (1.0 - (1.0 - fenceC.x)')) throw new Error('campus fence: shader hooks moved');
  return shader;
}

export function fenceFabric() {
  const mat = new THREE.MeshStandardMaterial({ color: FENCE.color, roughness: 0.62, metalness: 0.55, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  mat.name = 'Fence chain-link fabric';
  mat.onBeforeCompile = shader => { patchFenceShader(shader); };
  mat.customProgramCacheKey = () => 'campus-fence-fabric-v1';
  mat.userData.ifxCastShadow = false;
  return mat;
}

const PANEL = new THREE.PlaneGeometry(1, 1);
// One panel on the span from (x0, z0) to (x1, z1), through the caller's builder (so it is authored geometry like the rest).
export function fencePanel(builder, mat, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.01) return;
  const h = FENCE.top - FENCE.foot;
  builder.add(PANEL, mat, (x0 + x1) / 2, FENCE.foot + h / 2, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), x1 - x0), 0, len, h, 1);
}
