// The campus's near vehicles (tools/blender/build-campus-vehicles.py): three generic cars at two levels of detail and
// a tractor with its trailer. campus-vehicles.glb holds the +z half of each; this file mirrors it, folds the finishes
// onto the vertices and hands back one geometry a vehicle, so a row of cars is one draw.
//   CAR_A|B|C_L0   a saloon, a small SUV, a pickup: for the camera's neighbourhood
//   CAR_A|B|C_L1   the same three with far fewer triangles (fewer than the catalog's car): the middle distance
//   TRUCK_L0       the tractor and box trailer
// A desktop loads the file; a phone never draws these, so it does not download them. The file is dressing: if it is
// missing or is not the vehicles file, the campus draws the catalog's car and truck at every distance, as before.
import * as THREE from 'three';
import { gltfLoader } from './gltf-loader.js';

let source = null, pending = null;
const cache = new Map();
export function preloadCampusVehicles({ mobile = false } = {}) {
  if (mobile || source) return Promise.resolve(source);
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/campus-vehicles.glb?v=7`)
    .then(g => { g.scene.updateMatrixWorld(true); source = g.scene.getObjectByName('CAR_A_L0') && g.scene.getObjectByName('TRUCK_L0') ? g.scene : null; return source; })
    .catch(() => { pending = null; return null; });
}
export const hasCampusVehicles = () => !!source;
export const VEHICLE_STYLES = ['A', 'B', 'C'];

// What each finish is, by its material's name in the file: base colour (linear), roughness, metalness, and
//   paint  1 where the car's own paint colour tints it        coat  1 where a clear coat lies over it
//   glow   what it emits while the vehicle's lamps are on (a parked car's are off)
//   pane   window glass: the viewer sees into the cabin through it (campus-vehicles.js draws the cabin; CABIN is where it is)
export const VEHICLE_FINISH = {
  'Vehicle body paint': { color: [.48, .55, .58], rough: .5, metal: .28, paint: 1, coat: 1 },   // the catalog car's pearl, so both tint alike
  'Vehicle glass': { color: [.085, .095, .11], rough: .16, metal: 1, pane: 1 },
  'Vehicle mirror glass': { color: [.5, .52, .55], rough: .14, metal: 1 },
  'Vehicle black trim': { color: [.02, .022, .025], rough: .55, metal: 0 },
  'Vehicle tyre': { color: [.016, .017, .019], rough: .9, metal: 0 },
  'Vehicle alloy wheel': { color: [.36, .37, .39], rough: .5, metal: .55 },
  'Vehicle brake disc': { color: [.12, .12, .125], rough: .5, metal: .6 },
  'Vehicle underbody': { color: [.008, .009, .01], rough: .9, metal: 0 },
  'Vehicle headlamp cover': { color: [.075, .08, .09], rough: .2, metal: .9, glow: [.34, .31, .27] },
  'Vehicle headlamp unit': { color: [.55, .57, .6], rough: .25, metal: .85, glow: [4.2, 3.9, 3.4] },
  'Vehicle tail lamp lens': { color: [.17, .01, .01], rough: .25, metal: .1, coat: 1, glow: [.36, .008, .006] },
  'Vehicle tail lamp unit': { color: [.26, .016, .014], rough: .3, metal: .1, coat: 1, glow: [1.15, 0, .012] },
  'Vehicle amber marker': { color: [.42, .17, .02], rough: .35, metal: .1, glow: [.75, .27, .015] },
  'Vehicle blank plate': { color: [.45, .45, .43], rough: .6, metal: 0 },
  'Vehicle bright trim': { color: [.4, .42, .45], rough: .56, metal: .85 },
  'Vehicle cab paint': { color: [.8, .82, .83], rough: .42, metal: .25, coat: 1 },                // the catalog tractor's pearl white
  'Vehicle trailer panel': { color: [.72, .77, .76], rough: .39, metal: .3 },                     // the catalog trailer's white
  'Vehicle galvanized steel': { color: [.42, .45, .47], rough: .45, metal: .8 },
};
// The room behind each vehicle's windows, in its own metres: from the rear glass to the foot of the windscreen, the
// height of the window sills, the height of the roof lining. The script's xC, xA, belt and top.
export const CABIN = {
  A: [-1.12, 1.0, .97, 1.36], B: [-1.86, .95, 1.06, 1.57], C: [-.27, 1.55, 1.19, 1.74], TRUCK: [6.0, 8.3, 2.05, 3.45],
};
// The wipers: black trim standing this close over the foot of the windscreen (x, in each vehicle's own metres), given this
// roughness. A blade is 14 mm high and its flat top, seen along the glass, mirrored the bright sky: from standing height a
// row of windscreens had a dotted white line along the bottom. The shader takes the grazing shine off at this roughness.
export const WIPER = { rough: .97, A: [1.13, 1.25], B: [1.07, 1.19], C: [1.71, 1.84] };
const PLAIN = { color: [.3, .3, .3], rough: .6, metal: 0 };

// One whole vehicle, in metres with y up, facing +x. Attributes: position, normal, color (the finish's base colour),
// aFinish (roughness, metalness, paint, coat) and aGlow; on window glass aFinish.w is 2 + the roof lining's height and
// aGlow the cabin's rear, front and sill. turn: the truck is authored cab toward -x, as the catalog's.
export function campusVehicleGeometry(name, { turn = false } = {}) {
  const key = `${name}${turn ? '|turned' : ''}`;
  if (cache.has(key)) return cache.get(key);
  const asset = source?.getObjectByName(name);
  if (!asset) throw new Error(`Missing campus vehicle ${name}`);
  const cabin = CABIN[name.split('_')[0] === 'TRUCK' ? 'TRUCK' : name.split('_')[1]];
  const wiper = WIPER[name.split('_')[1]];
  const position = [], normal = [], color = [], finish = [], glow = [], index = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  asset.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, f = VEHICLE_FINISH[o.material.name] ?? PLAIN;
    nm.getNormalMatrix(o.matrixWorld);
    const ids = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
    for (const side of [1, -1]) {                                           // the stored half, then its mirror image
      const base = position.length / 3;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(N, i).applyMatrix3(nm);
        if (Math.abs(v.z) < 2e-4) { v.z = 0; n.z = 0; }                     // on the centre line the two halves meet smoothly
        n.normalize();
        position.push(v.x, v.y, v.z * side); normal.push(n.x, n.y, n.z * side);
        color.push(f.color[0], f.color[1], f.color[2]); finish.push(wiper && o.material.name === 'Vehicle black trim' && v.x > wiper[0] && v.x < wiper[1] && v.y > cabin[2] - .06 && Math.abs(v.z) < .95 ? WIPER.rough : f.rough, f.metal, f.paint ?? 0, f.pane ? 2 + cabin[3] : f.coat ?? 0);   // a pane has no coat and no lamp: both say where its cabin is
        glow.push(...(f.pane ? cabin.slice(0, 3) : f.glow ?? [0, 0, 0]));
      }
      for (let i = 0; i < ids.length; i += 3) index.push(base + ids[i], base + ids[side > 0 ? i + 1 : i + 2], base + ids[side > 0 ? i + 2 : i + 1]);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('aFinish', new THREE.Float32BufferAttribute(finish, 4));
  geometry.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 3));
  geometry.setIndex(position.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
  if (turn) geometry.rotateY(Math.PI);
  geometry.userData.blender = { asset: 'campus-vehicles', part: name };
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  cache.set(key, geometry);
  return geometry;
}
