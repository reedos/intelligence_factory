// The fences' chain-link fabric (12/23/2026). The perimeter and the substation yard fence were posts and two rails
// with nothing between them: from eye level a row of sticks, and from far off a line of dashes. Each span between two
// corners now carries one flat panel from the ground to the top rail, and the shader draws the woven wire on it:
// two families of wires at 45 degrees, FENCE.pitch apart, FENCE.wire thick. No picture is used.
//   - A wire thinner than a pixel is drawn by the share of the pixel it covers, and once a pixel holds more than half
//     a mesh the panel is the fabric's even cover (about a seventh), so it never crawls and never closes into a wall.
//   - Past FENCE.fade[0] metres from the camera the panel thins out, and it is gone at FENCE.fade[1]: the view from
//     the air is the posts and rails it was.
//   - The two rails are 6 and 4 cm thick: past 60 m that is under a pixel, and the bars broke into dashes. From there
//     on the panel draws them, by the share of the pixel they cover, and the bars themselves are left out.
//     A round rail's top faces the sky; the sheet it is drawn on stands upright, and the rails came out as dark as the
//     gravel behind them (the switchgear's own view lost them). So they are drawn in a lighter zinc than the wire, as
//     far as `barTo`: from the air the fence stays the faint line it was.
//   - It is lit like the posts (it takes the sun and the shade of the trees) and seen from both sides.
// The panel writes no depth and its material's opacity stays under 0.6: by the stage's own rule that makes it a veil,
// not a wall, so the camera's flights, the soft focus, the flow check and the clearance map pass through it as they
// passed between the posts. The shader sets the wire's alpha by itself; `opacity` is not used for the look.
// Two triangles a span, one draw for all of them and one for the rails. A phone does not get it, and from render tier 3
// down the fence is the posts and bars it was.
import * as THREE from 'three';
import { TIERS } from '../app/render-quality.js';
import { ownCopy } from './campus-wear.js';

export const FENCE = { top: 2.4, foot: 0.03, pitch: 0.06, wire: 0.0046, fade: [230, 480], color: 0x7f868d, bar: 0xc4ccd4,   // bar: the drawn rails' colour, see below
  rails: [[2.4, 0.055], [1.2, 0.036]], railsFrom: [45, 60], railsTo: [1500, 1900], head: 0.5, barTo: [260, 480] };   // rails: [height, thickness]; head: room over the top rail for its soft edge
const f = v => Number(v).toFixed(4);

// Exported for the test: the hooks are three's own chunk names.
export function patchFenceShader(shader) {
  const line = ([y, w]) => `fenceRail(vFenceAt.y - ${f(y)}, fencePy, ${f(w)})`;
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
      }
      // the same for one bar: a soft pixel wide enough that a level line never steps
      float fenceRail(float d, float a, float w) {
        float r = a + 0.5 * w; float peak = min(1.0, w / a);
        return peak * clamp((r - abs(d)) / max(r - 0.5 * w * min(1.0, w / a), 1e-5), 0.0, 1.0);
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
      float fenceAway = length(vViewPosition), fencePy = max(fwidth(vFenceAt.y), 1e-5);
      float fenceFar = 1.0 - smoothstep(${f(FENCE.fade[0])}, ${f(FENCE.fade[1])}, fenceAway);
      float fenceIn = clamp((${f(FENCE.top)} - vFenceAt.y) / fencePy + 0.5, 0.0, 1.0);
      float fenceWire = (1.0 - (1.0 - fenceC.x) * (1.0 - fenceC.y)) * fenceFar * fenceIn;
      float fenceBar = max(${line(FENCE.rails[0])}, ${line(FENCE.rails[1])})
        * smoothstep(${f(FENCE.railsFrom[0])}, ${f(FENCE.railsFrom[1])}, fenceAway) * (1.0 - smoothstep(${f(FENCE.railsTo[0])}, ${f(FENCE.railsTo[1])}, fenceAway));
      diffuseColor.a = 1.0 - (1.0 - fenceWire) * (1.0 - fenceBar);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${new THREE.Color(FENCE.bar).toArray().map(f).join(', ')}), fenceBar / max(diffuseColor.a, 1e-4) * (1.0 - smoothstep(${f(FENCE.barTo[0])}, ${f(FENCE.barTo[1])}, fenceAway)));
      if (diffuseColor.a < 0.004) discard;`);
  const V = shader.vertexShader, F = shader.fragmentShader;
  if (!V.includes('vFenceAt = (modelMatrix') || !F.includes('fenceCover(fenceL') || !F.includes('diffuseColor.a = 1.0 - (1.0 - fenceWire)')) throw new Error('campus fence: shader hooks moved');
  return shader;
}

export function fenceFabric() {
  const mat = new THREE.MeshStandardMaterial({ color: FENCE.color, roughness: 0.62, metalness: 0.55, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });   // one flat sheet: no need for a pass a side
  mat.name = 'Fence chain-link fabric';
  mat.onBeforeCompile = shader => { patchFenceShader(shader); };
  mat.customProgramCacheKey = () => 'campus-fence-fabric-v3';
  mat.userData.ifxCastShadow = false;
  return mat;
}

// The rails' own copy of the galvanized steel: left out where the panel draws them. `on` is { value: 1 or 0 }.
export function patchRailShader(shader, on) {
  shader.uniforms.uFenceOn = on;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uFenceOn;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float railAway = length(vViewPosition);
      if (uFenceOn > 0.5 && railAway > ${f(FENCE.railsFrom[1])} && railAway < ${f(FENCE.railsTo[0])}) discard;`);
  if (!shader.fragmentShader.includes('uFenceOn > 0.5')) throw new Error('campus fence: shader hooks moved');
  return shader;
}
// The fence's two materials and the switch between them. A phone gets the plain steel and no fabric.
export function campusFence(steel, { mobile = false } = {}) {
  if (mobile) return { fabric: null, rail: steel, placed: group => group, setTier() {} };
  const on = { value: 1 }, fabric = fenceFabric(), rail = ownCopy(steel), before = rail.onBeforeCompile, keyBefore = rail.customProgramCacheKey;
  rail.name = 'Fence rails';
  rail.onBeforeCompile = function (shader, renderer) { before.call(this, shader, renderer); patchRailShader(shader, on); };
  rail.customProgramCacheKey = function () { return `${keyBefore.call(this)}|campus-fence-rail-v1`; };
  return {
    fabric, rail,
    // the soft focus skips the rails when it reads the depth from the air (6 cm bars, 700 m away): one draw less
    placed(group) { for (const mesh of group.children) if (mesh.material === rail) { mesh.name = 'Fence rails'; mesh.userData.runtimeOverlay = true; } else if (mesh.material === fabric) mesh.name = 'Fence chain-link'; return group; },
    setTier(tier) { const index = TIERS.indexOf(tier), want = index < 0 || index <= 2; fabric.visible = want; on.value = want ? 1 : 0; },
  };
}

const PANEL = new THREE.PlaneGeometry(1, 1);
// One panel on the span from (x0, z0) to (x1, z1), through the caller's builder (so it is authored geometry like the rest).
export function fencePanel(builder, mat, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.01) return;
  const h = FENCE.top + FENCE.head - FENCE.foot;
  builder.add(PANEL, mat, (x0 + x1) / 2, FENCE.foot + h / 2, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), x1 - x0), 0, len, h, 1);
}
