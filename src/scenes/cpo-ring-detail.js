// The NVIDIA-style package's raised land with its copper lanes, and the laser modules' printed labels, built when the
// level loads (12/25/2026, both after the Unreal build: its Tools/blender_hd/cpo_film_hd.py and T_cpo_els_label.png).
//   land    a raised land on the package substrate under the chip's substrate and the six socket interposers: they sit
//           on it. Until then they hung 3.6 mm over the substrate, see-through so that the lanes under them showed.
//           Representative: NVIDIA publishes no section of the package.
//   lanes   one fine trace a lane (18 engines × 16), each half its pitch wide, tapering from the chip's pitch to the
//           engine's along the same points as the data flows (side-geometry engineBusPoint). They show where they cross
//           the open strip between the chip's substrate and each interposer. The model's own traces, 0.25 mm wide on
//           the substrate below, overlapped into solid bands.
//   labels  generic print, no maker's mark, raised 0.25 mm off the shell so the two faces never fight for the depth.
import { THREE } from '../kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SUBS, OSA, ELS, ELS_Z, engineLayout, engineTraceLandings, engineBusWidth, engineBusPoint, engineEntryRadius } from './side-geometry.js';

export const LAND = { bottom: 1.04, top: 1.40 };                 // the substrate's top; the interposers' underside
export const LANE_Y = LAND.top + .004;

// The land's outline, a plus: past the interposers by a millimetre or two on every side.
function outline() {
  const reach = [0, 1, 2, 3].map(s => Math.max(...SUBS.filter(b => b[0] === s).map(b => b[2])) + OSA.D / 2 + .24);
  const span = [0, 1, 2, 3].map(s => Math.max(...SUBS.filter(b => b[0] === s).map(b => Math.abs(b[1]))) + OSA.L / 2 + .08);
  const LX = Math.max(reach[0], reach[2]), LZ = Math.max(reach[1], reach[3]), WX = Math.max(span[1], span[3]), WZ = Math.max(span[0], span[2]);
  return [[-WX, -LZ], [WX, -LZ], [WX, -WZ], [LX, -WZ], [LX, WZ], [WX, WZ], [WX, LZ], [-WX, LZ], [-WX, WZ], [-LX, WZ], [-LX, -WZ], [-WX, -WZ]];
}

function landGeometry() {
  const pts = outline(), n = pts.length, r = .12, edge = .02, shape = new THREE.Shape();
  pts.forEach((p, k) => {
    const toward = q => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) / d * r, p[1] + (q[1] - p[1]) / d * r]; };
    const a = toward(pts[(k + n - 1) % n]), b = toward(pts[(k + 1) % n]);
    if (k) shape.lineTo(...a); else shape.moveTo(...a);
    shape.quadraticCurveTo(...p, ...b);
  });
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: LAND.top - LAND.bottom - edge, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 2, curveSegments: 6 });
  // the outline is drawn in (x, z): stood up, its front bevel (at -edge) sinks into the substrate and its back is the top
  g.rotateX(Math.PI / 2); g.translate(0, LAND.top - edge, 0);
  return g;
}

function laneGeometry() {
  const engines = engineLayout(), landings = engineTraceLandings('ring'), positions = [], normals = [], index = [];
  for (const e of engines) {
    const { scale } = engineBusWidth('ring', engines, e), entryR = engineEntryRadius('ring', e);
    const lanes = landings.map(([px, py]) => engineBusPoint('ring', e, e.r, px, py, scale, entryR));
    lanes.forEach(([a, b], k) => {
      const pitch = end => Math.min(...[k - 1, k + 1].filter(j => lanes[j]).map(j => Math.hypot(lanes[k][end][0] - lanes[j][end][0], lanes[k][end][1] - lanes[j][end][1])));
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, base = positions.length / 3;
      for (const [p, w] of [[a, pitch(0) / 4], [b, pitch(1) / 4]]) for (const s of [-1, 1]) {
        positions.push(p[0] + nx * w * s, LANE_Y, p[1] + nz * w * s); normals.push(0, 1, 0);
      }
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(index);
  return g;
}

/** The land and its lanes, in the level's centimetres. */
export function ringLand({ copper, shadows = false }) {
  const land = new THREE.Mesh(landGeometry(), new THREE.MeshStandardMaterial({ name: 'Package land laminate', color: new THREE.Color().setRGB(.045, .07, .085), metalness: .2, roughness: .42 }));
  land.name = 'CPO_RING_PACKAGE__Package_land'; land.castShadow = land.receiveShadow = shadows;
  const lanes = new THREE.Mesh(laneGeometry(), copper);
  lanes.name = 'CPO_CONDUCTORS__Electrical_copper'; lanes.receiveShadow = shadows;
  return { land, lanes };
}

const LABEL = { x: ELS.x0 + ELS.len - .36, w: .56, d: 1.7, y0: ELS.y + ELS.h / 2 - .005, y1: ELS.y + ELS.h / 2 + .025 };
/** The laser modules' printed labels, read from the front panel's side. Without a page (unit tests) they stay blank. */
export function laserLabels({ shadows = false } = {}) {
  const page = typeof document !== 'undefined' && typeof document.createElementNS === 'function';

  const print = new THREE.MeshStandardMaterial({ name: 'Laser module label print', color: page ? 0xd8d8d8 : 0xb0b0b0, metalness: 0, roughness: .6 });
  if (page) {
    const map = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL || '/'}textures/cpo-els-label.webp?v=1`);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; print.map = map;
  }
  const box = new THREE.BoxGeometry(LABEL.w, LABEL.y1 - LABEL.y0, LABEL.d);
  // the top face (group 2): the print's lines run along z, its top toward the package, so it reads from the panel
  // (the edges take the picture's blank margin)
  const uv = box.attributes.uv, pos = box.attributes.position;
  for (let i = 0; i < uv.count; i++) if (i >= 8 && i < 12) uv.setXY(i, .5 - pos.getZ(i) / LABEL.d, .5 - pos.getX(i) / LABEL.w); else uv.setXY(i, .004, .004);
  const labels = new THREE.Mesh(mergeGeometries(ELS_Z.map(z => box.clone().translate(LABEL.x, (LABEL.y0 + LABEL.y1) / 2, z))), print);
  labels.name = 'CPO_ELS__Laser_module_labels'; labels.receiveShadow = shadows;
  box.dispose();
  return labels;
}

const eye = new THREE.Vector3(), mark = new THREE.Vector3();
/** An overlay that fades out as the camera comes near what it marks: whole at `full` centimetres, gone at `gone`. */
export function fadeNear(object, at, gone = 4.5, full = 7) {
  object.userData.full = object.material.opacity; object.material.depthWrite = false;   // faded out, it must hide nothing
  object.onBeforeRender = (renderer, scene, camera) => {
    const d = eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(object.parent.localToWorld(mark.copy(at)));
    object.material.opacity = object.userData.full * THREE.MathUtils.smoothstep(d, gone, full);
  };
}
