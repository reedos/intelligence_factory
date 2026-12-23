// Cars and trucks by distance from the camera, the way the trees are (campus-landscape.js).
//
// What the campus drew until 12/23/2026 stays as it is and is what a phone, a coarse tier and the view from the air
// still get: the catalog's car in the car park, the catalog's car and truck on the roads (`parked.group` and the two
// fx.movers groups handed in here). On a desktop at the two best tiers this file adds, round the camera:
//   within VEHICLE_LOD.near   a car with glazing, lamp lenses, wheel arches, tyres and rims, shut lines and mirrors
//   out to VEHICLE_LOD.mid    the same car in far fewer triangles (fewer than the catalog's car)
//   beyond                    the catalog's car, as before
//   a truck within VEHICLE_LOD.truck   the detailed tractor and trailer; beyond, the catalog's truck
// A vehicle changes level only past a margin, so one on a boundary does not flicker.
//
// Draw calls. Parked and moving cars of one body style and one level share a mesh, so the near and middle cars are at
// most six draws however many there are. A moving vehicle's lamps are lit, a parked car's are not: one number per car.
//
// Shadows. The sun's map covers 1.5 km in 4,096 texels: a car is a dozen texels long in it. So every vehicle goes on
// casting as the catalog's car or truck, whatever is drawn for it, and the detailed meshes cast nothing. The source
// meshes are therefore kept whole (the ground shade of campus-grounding.js reads them too) and are skipped in the
// colour pass only: their instance count is set to zero just before they are drawn there and put back just after,
// which three.js treats as nothing to draw. The vehicles still shown as the catalog's are drawn by a second mesh of
// the same geometry and material that holds only those (`far`).
import * as THREE from 'three';
import { TIERS } from '../app/render-quality.js';
import { hasCampusVehicles, campusVehicleGeometry, VEHICLE_STYLES } from './campus-blender-vehicles.js';

export const VEHICLE_LOD = { near: 34, mid: 240, truck: 300, margin: .08, step: 2 };

// One material for every finish: colour, roughness, metalness, clear coat and lamp glow come from the vertices
// (campus-blender-vehicles.js), the paint colour and whether the lamps are lit from the instance (aPaint: rgb, lit).
export function vehicleMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .4 });
  m.name = 'Campus vehicle finishes';
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <color_pars_vertex>', '#include <color_pars_vertex>\nattribute vec4 aFinish;\nattribute vec3 aGlow;\nattribute vec4 aPaint;\nvarying vec4 vFinish;\nvarying vec3 vGlow;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), aPaint.rgb, aFinish.z);\nvFinish = aFinish;\nvGlow = aGlow * aPaint.w;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec4 vFinish;\nvarying vec3 vGlow;\nvoid main() {')
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = vGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * vFinish.w;'))
      // the low sun's glint on paint and glass stays under the bloom's threshold (stage look: 1.4); only a lit lamp blooms
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight - totalEmissiveRadiance, vec3(1.1)) + totalEmissiveRadiance;\n#include <opaque_fragment>');
    for (const mark of ['aGlow * aPaint.w', '= vGlow;', 'vFinish.x;', 'vFinish.y;', 'clearcoat * vFinish.w;', 'vec3(1.1)) + totalEmissiveRadiance'])
      if (!(shader.vertexShader + shader.fragmentShader).includes(mark)) throw new Error('campus vehicles: shader hooks moved');
  };
  m.customProgramCacheKey = () => 'ifx-campus-vehicles-v2';
  return m;
}

const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
// about half the car park is saloons, a third small SUVs, the rest pickups
const styleOf = n => { const h = hash(n + .47); return h < .46 ? 0 : h < .8 ? 1 : 2; };
const systems = new WeakMap();
const _eye = new THREE.Vector3(), _box = new THREE.Box3(), _p = new THREE.Vector3();

/**
 * @param {THREE.Scene} scene
 * @param {{ quality?: any, parked?: { group: THREE.Object3D, matrices: THREE.Matrix4[], paints: number[][] } | null, cars?: { group: THREE.Object3D } | null, trucks?: { group: THREE.Object3D } | null }} [options]
 */
export function campusVehicles(scene, { quality = {}, parked = null, cars = null, trucks = null } = {}) {
  if (systems.has(scene)) return systems.get(scene);
  const available = !quality.mobile && hasCampusVehicles();
  const group = new THREE.Group(); group.name = 'Campus vehicles near the camera';
  const vehicles = [], sets = [], fars = [];
  let fine = available, dirty = true, lastFrame = -1; const last = new THREE.Vector3(Infinity, Infinity, Infinity);
  const system = {
    group, vehicles, sets, fars, available,
    get fine() { return fine; },
    setTier(tier) {
      const index = TIERS.indexOf(tier), want = available && (index < 0 || index <= 1);
      if (want !== fine) { fine = want; dirty = true; if (!fine) system.pack(null); }
    },
    follow(camera, renderer) {
      if (!available) return;
      const frame = renderer?.info?.render?.frame;
      if (frame !== undefined && frame === lastFrame) return;        // the composer renders the scene more than once a frame
      lastFrame = frame ?? -1;
      if (!fine) return;
      _eye.setFromMatrixPosition(camera.matrixWorld);
      const moved = dirty || _eye.distanceToSquared(last) >= VEHICLE_LOD.step * VEHICLE_LOD.step;
      if (moved) last.copy(_eye);
      system.pack(_eye, moved);
    },
    // eye: the camera, or null for "far from everything". still: false leaves the parked cars' levels as they are
    // (they are worked out again only when the camera has moved a step); what moves is placed every frame.
    pack(eye, still = true) {
      for (const set of [...sets, ...fars]) { set.n = 0; }
      for (const car of vehicles) {
        const e = car.source ? car.source.instanceMatrix.array : car.matrix.elements, o = car.source ? car.index * 16 : 0;
        if (fine && (still || car.source)) {
          const d = eye ? Math.hypot(e[o + 12] - eye.x, e[o + 13] + 1 - eye.y, e[o + 14] - eye.z) : 1e9;
          const T = car.truck ? [VEHICLE_LOD.truck, VEHICLE_LOD.truck] : [VEHICLE_LOD.near, VEHICLE_LOD.mid], k = VEHICLE_LOD.margin;
          while (car.band < 2 && d > T[car.band] * (1 + k)) car.band++;
          while (car.band > 0 && d < T[car.band - 1] * (1 - k)) car.band--;
        } else if (!fine) car.band = 2;
        const set = car.band === 2 ? car.far : car.levels[car.band];
        if (!set) continue;
        set.matrix.array.set(car.source ? e.subarray(o, o + 16) : e, set.n * 16);
        if (set.paint) set.paint.array.set(car.paint, set.n * 4);
        else if (set.color) set.color.array.set(car.tint, set.n * 3);
        set.n++;
      }
      for (const set of [...sets, ...fars]) {
        const shown = fine ? set.n : 0;
        for (const mesh of set.meshes) {
          mesh.count = shown; mesh.visible = shown > 0;
          if (!shown) continue;
          // everything in the set, whatever the camera sees
          _box.makeEmpty();
          for (let i = 0; i < shown; i++) _box.expandByPoint(_p.fromArray(set.matrix.array, i * 16 + 12));
          _box.getBoundingSphere(mesh.boundingSphere); mesh.boundingSphere.radius += set.reach;
        }
        if (shown) { set.matrix.needsUpdate = true; if (set.paint) set.paint.needsUpdate = true; if (set.color) set.color.needsUpdate = true; }
      }
      dirty = false;
    },
  };
  systems.set(scene, system);
  if (!available) return system;

  // ---- what is drawn today: kept whole for the shadow map and the ground shade, skipped in the colour pass
  const sourcesOf = holder => holder ? holder.children.filter(o => o.isInstancedMesh) : [];
  const farSet = (holder, reach) => {
    const meshes = sourcesOf(holder); if (!meshes.length) return null;
    const count = meshes[0].count, matrix = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16); matrix.setUsage(THREE.DynamicDrawUsage);
    const tinted = meshes.some(m => m.instanceColor), color = tinted ? new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3) : null;
    const set = { level: 'far', matrix, color, n: 0, reach, meshes: meshes.map(src => {
      const mesh = new THREE.InstancedMesh(src.geometry, src.material, count);
      mesh.instanceMatrix = matrix; if (src.instanceColor) mesh.instanceColor = color;
      mesh.castShadow = false; mesh.receiveShadow = src.receiveShadow; mesh.count = 0; mesh.visible = false; mesh.boundingSphere = new THREE.Sphere();
      mesh.name = `${holder.name || 'Campus traffic'}, beyond the near vehicles`; mesh.userData.flowAuditIgnore = src.userData.flowAuditIgnore; mesh.userData.vehicleLevel = 'far';
      let held = -1;
      src.onBeforeRender = () => { if (fine) { held = src.count; src.count = 0; } };
      src.onAfterRender = () => { if (held >= 0) { src.count = held; held = -1; } };
      group.add(mesh); return mesh;
    }) };
    fars.push(set); return set;
  };
  const farParked = parked ? farSet(parked.group, 6) : null, farCars = farSet(cars?.group, 6), farTrucks = farSet(trucks?.group, 20);

  // ---- every vehicle: where its matrix comes from, its body style, its paint, whether its lamps are lit
  const WHITE = [1, 1, 1];
  if (farParked) parked.matrices.forEach((matrix, i) => vehicles.push({ matrix, source: null, index: i, style: styleOf(i), truck: false, paint: [...parked.paints[i], 0], tint: parked.paints[i], far: farParked, band: 2, levels: [] }));
  const carSource = sourcesOf(cars?.group)[0], truckSource = sourcesOf(trucks?.group)[0];
  // a moving car keeps the catalog car's own pearl, so it is the same colour at every distance
  if (farCars) for (let i = 0; i < carSource.count; i++) vehicles.push({ matrix: null, source: carSource, index: i, style: i % VEHICLE_STYLES.length, truck: false, paint: [1, 1, 1, 1], tint: WHITE, far: farCars, band: 2, levels: [] });
  if (farTrucks) for (let i = 0; i < truckSource.count; i++) vehicles.push({ matrix: null, source: truckSource, index: i, style: 3, truck: true, paint: [1, 1, 1, 1], tint: WHITE, far: farTrucks, band: 2, levels: [] });

  // ---- the near and middle levels: one mesh a body style and level
  const material = vehicleMaterial();
  const nearSet = (name, level, capacity, reach, options) => {
    // each mesh has its own copy of the geometry's attribute list, so each carries its own paint per instance
    const shared = campusVehicleGeometry(name, options), geometry = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(shared.attributes)) geometry.setAttribute(k, a);
    geometry.setIndex(shared.index); geometry.userData.blender = shared.userData.blender; geometry.boundingBox = shared.boundingBox; geometry.boundingSphere = shared.boundingSphere;
    const paint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); paint.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPaint', paint);
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false; mesh.boundingSphere = new THREE.Sphere();
    mesh.name = `Campus vehicle ${name}`; mesh.userData.vehicleLevel = level; mesh.userData.flowAuditIgnore = 'moving';
    group.add(mesh);
    const set = { level, name, matrix: mesh.instanceMatrix, paint, color: null, n: 0, reach, meshes: [mesh] };
    sets.push(set); return set;
  };
  VEHICLE_STYLES.forEach((letter, style) => {
    const mine = vehicles.filter(c => !c.truck && c.style === style); if (!mine.length) return;
    const levels = [nearSet(`CAR_${letter}_L0`, 'near', mine.length, 6), nearSet(`CAR_${letter}_L1`, 'mid', mine.length, 6)];
    for (const car of mine) car.levels = levels;
  });
  const lorries = vehicles.filter(c => c.truck);
  if (lorries.length) { const set = nearSet('TRUCK_L0', 'near', lorries.length, 20, { turn: true }); for (const t of lorries) t.levels = [set, set]; }

  scene.add(group);
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, camera, ...rest) { before.call(this, renderer, s, camera, ...rest); if (camera?.isPerspectiveCamera) system.follow(camera, renderer); };
  system.pack(null);
  return system;
}
