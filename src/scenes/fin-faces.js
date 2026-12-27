// The open faces of a tall heat sink, seen from far enough off that its fins are a few pixels apart (12/25/2026, close-up
// review): each fin's edge is then thinner than a pixel and the stack broke into a dotted weave. A flat sheet laid on the fins'
// edges draws the same stack as clean lines, each pixel holding the exact share of edge and gap it covers, so the lines melt
// into one even tone as they close up. Near by the sheet is gone and the modelled fins show.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// the sheet comes in while neighbouring fins are between these many pixels apart
const NEAR = 11, FAR = 7;
// One stack's face. corner: where the first fin starts; across: the step from fin to fin; along: the fins' length. u counts fins.
export function finFace({ corner, across, along, fins, share }) {
  const a = new THREE.Vector3(...corner), u = new THREE.Vector3(...across), v = new THREE.Vector3(...along), n = fins - 1 + share, g = new THREE.BufferGeometry();
  const pts = [a, a.clone().addScaledVector(u, n), a.clone().addScaledVector(u, n).add(v), a.clone().add(v)], out = u.clone().cross(v).normalize();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(p => p.toArray()), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pts.flatMap(() => out.toArray()), 3));
  g.setAttribute('aFin', new THREE.Float32BufferAttribute([0, n, n, 0], 1)); g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
// (always: lines on a closed face, drawn at every distance instead of giving way to modelled fins)
export function finLines(material, { share, gap, always = false }) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFin;\nvarying float vFin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFin = aFin;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying float vFin;
float finsTo(float u) { return floor(u) * ${share.toFixed(4)} + min(fract(u), ${share.toFixed(4)}); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float finStep = max(length(vec2(dFdx(vFin), dFdy(vFin))), 1e-4), finW = finStep * 1.5;
  float finShare = (finsTo(vFin + finW * 0.5 + 4.0) - finsTo(vFin - finW * 0.5 + 4.0)) / finW;
  diffuseColor.rgb *= mix(${gap.toFixed(3)}, 1.0, mix(finShare, ${share.toFixed(4)}, smoothstep(0.36, 0.62, finStep)));
  ${always ? '' : `diffuseColor.a *= smoothstep(${(1 / NEAR).toFixed(4)}, ${(1 / FAR).toFixed(4)}, finStep);`}`);
  };
  material.customProgramCacheKey = () => `fin-lines|${share.toFixed(4)}|${gap}${always ? '|always' : ''}`;
  return material;
}
// Between two fins a metal side sees mostly the next fin, not the room: it keeps this share of what an open face mirrors.
// stacks: each one's middle (x, z), half: from there across to the outer fins' inner sides, deep: half its depth. above: the stacks' foot.
// level: the fins lie level, one over the other (DGX H100), instead of standing side by side.
export function shadeGaps(material, { stacks, above, share, level = false }) {
  const inside = stacks.map(({ x, z, half, deep }) => `(abs(vGapAt.x - (${x.toFixed(4)})) < ${half.toFixed(4)} && abs(vGapAt.z - (${z.toFixed(4)})) < ${deep.toFixed(4)})`).join(' || ');
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vGapAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  vGapAt = vec4((modelMatrix * vec4(transformed, 1.0)).xyz, abs(normalize(mat3(modelMatrix) * objectNormal).${level ? 'y' : 'x'}));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGapAt;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  if (vGapAt.w > 0.7 && vGapAt.y > ${above.toFixed(3)} && (${inside})) { reflectedLight.directSpecular *= ${share.toFixed(3)}; reflectedLight.indirectSpecular *= ${share.toFixed(3)}; }`);
  };
  material.customProgramCacheKey = () => `fin-gaps|${inside}|${above}|${share}|${level}`;
}
// The fins' spacing in pixels at the face's nearest and farthest corner, for the frame at hand.
const p = new THREE.Vector3(), q = new THREE.Vector3(), size = new THREE.Vector2();
function spacing(mesh, camera, renderer) {
  const at = mesh.geometry.attributes.position; renderer.getDrawingBufferSize(size); let lo = Infinity, hi = 0;
  for (let k = 0; k < at.count; k += 2) {                      // four corners a face: the pairs that run across the fins are 0-1 and 3-2
    const i = k % 4 ? k + 1 : k, j = k % 4 ? k : k + 1;
    p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld); q.fromBufferAttribute(at, j).applyMatrix4(mesh.matrixWorld);
    const step = p.distanceTo(q) / mesh.geometry.attributes.aFin.getX(j), px = size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const e of [p, q]) { const s = step * px / Math.max(1e-3, e.distanceTo(camera.position)); lo = Math.min(lo, s); hi = Math.max(hi, s); }
  }
  return [lo, hi];
}
// Opaque where the whole face is far (so the soft shading in the corners sees one flat face and not the fins behind it), see-through while it
// comes in, gone up close. `hi` is the spacing seen square on; seen from the side it is less, so "far" is judged on that alone.
export function tendFinFaces(faces, camera, renderer) {
  for (const f of faces) {
    const [lo, hi] = spacing(f, camera, renderer), full = hi < FAR;
    const { solid, sheer, always } = f.userData.finMaterials, m = full || always ? solid : sheer;
    if (f.material !== m) f.material = m;
    f.visible = always || lo < NEAR * 6;
  }
}

// The faces of a server's finned stacks (dgx-h100-layout.js dgxStacks: level fins show front, rear and the near side, upright ones their
// tops and both ends) and of its ruled sink tops, one mesh a kind. `fins` names the kit material the stack is made of, so a sheet takes
// the colour the level gave that metal. Units: the server's own.
const OUT = .003;                                               // the sheets stand this far off the fins (0.3 mm), behind the folded strips
export function stackFaces(stacks, tops = []) {
  const groups = new Map(), put = (key, group, face) => { if (!groups.has(key)) groups.set(key, { ...group, faces: [] }); groups.get(key).faces.push(finFace({ ...face, fins: group.count, share: group.share })); };
  for (const S of stacks) {
    const level = S.along === 'y', pitch = ((level ? S.y1 - S.y0 : S.w) - S.t) / (S.n - 1), hw = S.w / 2, hd = S.d / 2, { x, z, y0, y1 } = S;
    const group = { kind: S.kind, lifted: !!S.lifted, count: S.n, share: S.t / pitch, fins: S.kind === 'switch' ? 'Tray fin gray' : 'Tray heat sink fins' };
    for (const face of level
      ? [{ corner: [x + hw + OUT, y0, z + hd + OUT], along: [-S.w - 2 * OUT, 0, 0] }, { corner: [x - hw - OUT, y0, z - hd - OUT], along: [S.w + 2 * OUT, 0, 0] }, { corner: [x + hw + OUT, y0, z - hd - OUT], along: [0, 0, S.d + 2 * OUT] }].map(f => ({ ...f, across: [0, pitch, 0] }))
      : [{ corner: [x + hw, y1 + OUT, z - hd], across: [-pitch, 0, 0], along: [0, 0, S.d] }, { corner: [x - hw, y0, z + hd + OUT], across: [pitch, 0, 0], along: [0, y1 - y0, 0] }, { corner: [x + hw, y0, z - hd - OUT], across: [-pitch, 0, 0], along: [0, y1 - y0, 0] }])
      put(`${S.kind}|${S.n}|${S.lifted ? 1 : 0}`, group, face);
  }
  for (const T of tops) { const pitch = T.w / T.n; put('tops', { kind: 'tops', lifted: false, count: T.n, share: .86, fins: 'Tray heat sink fins', always: true }, { corner: [T.x + T.w / 2, T.y + OUT, T.z - T.d / 2], across: [-pitch, 0, 0], along: [0, 0, T.d] }); }
  return [...groups.values()].map(({ faces, ...g }) => ({ ...g, geometry: mergeGeometries(faces) }));
}
/** Lays them: metal(group, solid) gives a group's material, seat(group) what its mesh hangs on. Returns the meshes, for tendFinFaces. */
export function layFinFaces(groups, metal, seat) {
  return groups.map(g => {
    const finMaterials = { solid: metal(g, true), sheer: g.always ? null : metal(g, false), always: g.always }, mesh = new THREE.Mesh(g.geometry, finMaterials.sheer ?? finMaterials.solid);
    mesh.name = 'Heat sink face, far view'; mesh.renderOrder = -1; mesh.receiveShadow = true; mesh.raycast = () => {};
    Object.assign(mesh.userData, { finMaterials, runtimeOverlay: false, nativeOverlay: true, flowAuditIgnore: 'far view of the fins' });
    seat(g).add(mesh); return mesh;
  });
}
