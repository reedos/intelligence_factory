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
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/campus-vehicles.glb?v=1`)
    .then(g => { g.scene.updateMatrixWorld(true); source = g.scene.getObjectByName('CAR_A_L0') && g.scene.getObjectByName('TRUCK_L0') ? g.scene : null; return source; })
    .catch(() => { pending = null; return null; });
}
export const hasCampusVehicles = () => !!source;
export const VEHICLE_STYLES = ['A', 'B', 'C'];

// What each finish is, by its material's name in the file: base colour (linear), roughness, metalness, and
//   paint  1 where the car's own paint colour tints it        coat  1 where a clear coat lies over it
//   glow   what it emits while the vehicle's lamps are on (a parked car's are off)
export const VEHICLE_FINISH = {
  // Nothing here is glossier than roughness 0.3. The key light is a strong directional one and the stage blooms what is
  // brighter than 1.4: a mirror-smooth pane or rim throws a glint the size of a street lamp (tried 12/23/2026).
  'Vehicle body paint': { color: [.48, .55, .58], rough: .5, metal: .28, paint: 1, coat: 1 },   // the catalog car's pearl, so both tint alike
  'Vehicle glass': { color: [.11, .13, .16], rough: .4, metal: 1 },
  'Vehicle black trim': { color: [.02, .022, .025], rough: .6, metal: 0 },
  'Vehicle tyre': { color: [.014, .015, .017], rough: .88, metal: 0 },
  'Vehicle alloy wheel': { color: [.42, .44, .47], rough: .6, metal: .85 },
  'Vehicle underbody': { color: [.008, .009, .01], rough: .9, metal: 0 },
  'Vehicle headlamp lens': { color: [.2, .22, .26], rough: .4, metal: .85, glow: [3.4, 3.1, 2.6] },
  'Vehicle tail lamp lens': { color: [.3, .018, .018], rough: .36, metal: .2, glow: [1.9, .1, .05] },
  'Vehicle amber marker': { color: [.5, .22, .03], rough: .4, metal: .1, glow: [1.4, .62, .08] },
  'Vehicle blank plate': { color: [.5, .5, .48], rough: .6, metal: 0 },
  'Vehicle bright trim': { color: [.4, .42, .45], rough: .56, metal: .85 },
  'Vehicle cab paint': { color: [.8, .82, .83], rough: .42, metal: .25, coat: 1 },                // the catalog tractor's pearl white
  'Vehicle trailer panel': { color: [.72, .77, .76], rough: .39, metal: .3 },                     // the catalog trailer's white
  'Vehicle galvanized steel': { color: [.42, .45, .47], rough: .45, metal: .8 },
};
const PLAIN = { color: [.3, .3, .3], rough: .6, metal: 0 };

// One whole vehicle, in metres with y up, facing +x. Attributes: position, normal, color (the finish's base colour),
// aFinish (roughness, metalness, paint, coat) and aGlow. turn: the truck is authored cab toward -x, as the catalog's.
export function campusVehicleGeometry(name, { turn = false } = {}) {
  const key = `${name}${turn ? '|turned' : ''}`;
  if (cache.has(key)) return cache.get(key);
  const asset = source?.getObjectByName(name);
  if (!asset) throw new Error(`Missing campus vehicle ${name}`);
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
        color.push(f.color[0], f.color[1], f.color[2]); finish.push(f.rough, f.metal, f.paint ?? 0, f.coat ?? 0);
        glow.push(...(f.glow ?? [0, 0, 0]));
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
