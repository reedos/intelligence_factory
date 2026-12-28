// The Broadcom-style package's heat sink (12/27/2026, after the Unreal build's, Tools/blender_hd/cpo_m3_parts.py): solid metal cut
// through its middle. The far half stands, base plate and fins; the near half is away, so the chips and their heat stay in view.
// Until then the whole sink was drawn as see-through sheets, which read as ghosts. Same outline, height and fin direction as before;
// the number of fins is representative.
import * as THREE from 'three';

// centimetres of the level: x along the fins, z across them. The plate's foot is 0.07 under the cold plate's middle height
export const SINK = { half: 4.635, foot: -0.07, plate: 0.10, top: 1.025, fins: 12, first: -4.5, pitch: 0.4, thick: 0.06, length: 4.5 };
export const finZ = k => SINK.first + SINK.pitch * k;
export const gapZ = k => finZ(k) + SINK.pitch / 2;           // the middle of the channel behind fin k

export function baillySink(plateY, { shadows = false } = {}) {
  const S = SINK, P = [], N = [], C = [];
  // a quad, its corners in order round it, and how much of the room each corner sees (metal between fins mirrors mostly the next fin)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), quad = (pts, n, see) => {
    a.subVectors(new THREE.Vector3(...pts[1]), new THREE.Vector3(...pts[0])); b.subVectors(new THREE.Vector3(...pts[2]), new THREE.Vector3(...pts[0]));
    const order = a.cross(b).dot(new THREE.Vector3(...n)) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) { P.push(...pts[i]); N.push(...n); const s = [see].flat(), v = s[i] ?? s[0]; C.push(v, v, v); }
  };
  // a bar along x with its upper long edges cut: `near` / `far` say whether that side stands in a channel
  const bar = (hx, y0, y1, z0, z1, c, { near = false, far = false, top = 1 } = {}) => {
    const low = .20, high = .72, r = Math.SQRT1_2;
    const side = (z, n, deep) => quad([[-hx, y0, z], [hx, y0, z], [hx, y1 - c, z], [-hx, y1 - c, z]], [0, 0, n], deep ? [low, low, high, high] : 1);
    side(z1, 1, near); side(z0, -1, far);
    quad([[-hx, y1 - c, z1], [hx, y1 - c, z1], [hx, y1, z1 - c], [-hx, y1, z1 - c]], [0, r, r], 1);
    quad([[-hx, y1 - c, z0], [hx, y1 - c, z0], [hx, y1, z0 + c], [-hx, y1, z0 + c]], [0, r, -r], 1);
    quad([[-hx, y1, z0 + c], [hx, y1, z0 + c], [hx, y1, z1 - c], [-hx, y1, z1 - c]], [0, 1, 0], top);
    quad([[-hx, y0, z0], [hx, y0, z0], [hx, y0, z1], [-hx, y0, z1]], [0, -1, 0], 1);
    for (const s of [-1, 1]) {
      const x = s * hx, n = [s, 0, 0];
      quad([[x, y0, z0], [x, y0, z1], [x, y1 - c, z1], [x, y1 - c, z0]], n, 1); quad([[x, y1 - c, z0], [x, y1 - c, z1], [x, y1, z1 - c], [x, y1, z0 + c]], n, 1);
    }
  };
  bar(S.half, S.foot, S.plate, -S.half, 0, .02, { top: .3 });
  for (let k = 0; k < S.fins; k++) bar(S.length, S.plate, S.top, finZ(k) - S.thick / 2, finZ(k) + S.thick / 2, .012, { near: k < S.fins - 1, far: k > 0 });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const material = new THREE.MeshStandardMaterial({ name: 'Heat sink fins', color: 0xe6e8ea, metalness: 1, roughness: .55, vertexColors: true });
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'Broadcom-style heat sink, cut through its middle';
  mesh.position.y = plateY; mesh.castShadow = mesh.receiveShadow = shadows;
  return mesh;
}
