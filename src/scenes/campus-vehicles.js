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
// the same geometry and material that holds only those (`far`). When none is near, as from the air, the source meshes
// draw them all themselves and nothing of this file is in the frame.
import * as THREE from 'three';
import { TIERS } from '../app/render-quality.js';
import { hasCampusVehicles, campusVehicleGeometry, VEHICLE_STYLES, CABIN } from './campus-blender-vehicles.js';

const DARKEST = .125;             // the lightest channel of the darkest paint, near the camera
export const VEHICLE_LOD = { near: 30, mid: 240, truck: 300, margin: .08, step: 2 };
// The light a moving vehicle's lamps throw on the road: a pool from the front bumper, a short red one behind. [length, width] m,
// what it multiplies the ground's own colour by at its brightest (less one), and how high over the wheels' foot it lies, over
// the road's paint. A bright lamp with a dark road in front of it looked stuck on. One draw, near the ground only.
export const BEAMS = { front: [15, 8.5], back: [4.5, 4.2], frontGain: [7.6, 7.1, 5.9], backGain: [3.2, .5, .35], lift: .055 };
const beamPicture = () => {
  const w = 128, h = 64, D = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + .5) / w, v = (y + .5) / h * 2 - 1, spread = .13 + .3 * u, i = (y * w + x) * 4;
    const lobe = c => Math.exp(-(((v - c) / spread) ** 2)), up = Math.min(1, u / .13), away = (1 - u) ** 2 * (.35 + .65 * (1 - u));
    const k = Math.min(1, (lobe(.2) + lobe(-.2)) * .8) * up * up * (3 - 2 * up) * away * Math.min(1, (1 - Math.abs(v)) * 5);
    D[i] = D[i + 1] = D[i + 2] = 255; D[i + 3] = Math.round(255 * k);
  }
  const tex = new THREE.DataTexture(D, w, h);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return tex;
};
const BANDS = { car: [VEHICLE_LOD.near, VEHICLE_LOD.mid], truck: [VEHICLE_LOD.truck, VEHICLE_LOD.truck] };

// One material for every finish: colour, roughness, metalness, clear coat and lamp glow come from the vertices
// (campus-blender-vehicles.js), the paint colour and whether the lamps are lit from the instance (aPaint: rgb, lit).
// Two things make it read as a car and not as a painted shape:
//   the body mirrors the ground  the reflections are the sky's alone, so a door's lower half would shine like its upper
//                                half. Where the reflected ray goes down it meets paving, and the reflection is dark.
//   the windows show a cabin     each pane works out where the line of sight leaves the cabin: past the seats and out
//                                through another window it shows the sky beyond, dimmed twice by the tint, else a dark
//                                room with seat backs and headrests in it. No glass is transparent and nothing is added
//                                to the scene: no sorting, no draw.
const PANE = /* glsl */`
float seat(vec3 p, vec3 d, vec3 c, vec3 r) {            // how much of a padded block of half size r lies on the line of sight
  vec3 a = (c - r * sign(d) - p) / (abs(d) + 1e-5) * sign(d), b = (c + r * sign(d) - p) / (abs(d) + 1e-5) * sign(d);
  float near = max(max(a.x, a.y), max(a.z, 0.0)), away = min(b.x, min(b.y, b.z));
  return smoothstep(0.0, 0.05, away - near);
}
// The reflections come from the stage's stock dusk, amber all round the horizon; this campus's sky is mauve there.
vec3 dusk(vec3 c) { return mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(1.06, 0.93, 1.10), 0.72); }
vec3 cabinView(vec3 p, vec3 d, vec3 box, float lining, out float open) {
  vec3 lo = vec3(box.x, box.z - 0.55, -0.70), hi = vec3(box.y, lining, 0.70);
  p = clamp(p, lo + 0.01, hi - 0.01);
  vec3 far = (mix(lo, hi, step(0.0, d)) - p) / (abs(d) + 1e-5) * mix(vec3(-1.0), vec3(1.0), step(0.0, d));
  float t = min(far.x, min(far.y, far.z)); vec3 q = p + d * t;
  float side = smoothstep(box.z + 0.02, box.z + 0.06, q.y) * (1.0 - smoothstep(lining - 0.10, lining - 0.05, q.y));
  float len = box.y - box.x, along = (q.x - box.x) / len;
  // the far side's windows narrow toward both ends and have a pillar between them
  if (far.z <= far.x) side *= smoothstep(0.03, 0.07, along - 0.25 * (q.y - box.z)) * (1.0 - smoothstep(0.90, 0.95, along + 0.9 * (q.y - box.z))) * smoothstep(0.018, 0.034, abs(along - 0.46));
  open = far.y <= t ? 0.0 : side;
  float s = 0.0;
  for (int row = 0; row < 2; row++) for (int hand = 0; hand < 2; hand++) {
    vec3 at = vec3(box.x + len * (row == 0 ? 0.47 : 0.13), box.z, hand == 0 ? 0.37 : -0.37);
    s = max(s, max(seat(p, d, at + vec3(-0.03, 0.15, 0.0), vec3(0.045, 0.07, 0.12)), seat(p, d, at + vec3(0.02, -0.24, 0.0), vec3(0.07, 0.29, 0.23))));
  }
  open *= 1.0 - s;
  return mix(vec3(0.006, 0.007, 0.009), vec3(0.020, 0.021, 0.025), s * clamp(1.0 - 0.6 * (box.z - q.y), 0.3, 1.0));
}`;
export function vehicleMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .16 });
  m.name = 'Campus vehicle finishes';
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <color_pars_vertex>', '#include <color_pars_vertex>\nattribute vec4 aFinish;\nattribute vec3 aGlow;\nattribute vec4 aPaint;\nvarying vec4 vFinish;\nvarying vec3 vGlow;\nvarying vec3 vOwn;\nvarying vec3 vSight;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), aPaint.rgb, aFinish.z);\nvFinish = aFinish;\nvGlow = aFinish.w > 1.5 ? aGlow : aGlow * aPaint.w;')
      // the line of sight in the vehicle's own axes (an instance is only turned and moved)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvOwn = position;\nmat4 own = modelMatrix * instanceMatrix;\nvSight = (vec4((own * vec4(position, 1.0)).xyz - cameraPosition, 0.0) * own).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec4 vFinish;\nvarying vec3 vGlow;\nvarying vec3 vOwn;\nvarying vec3 vSight;\n${PANE}\nvoid main() {`)
      // the shadow filter turns its five taps by a different angle in every pixel; on smooth paint that shows as a mesh of
      // dots, so here the taps stand still and a canopy's edge crosses a bonnet as a plain soft edge
      .replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy ) * PI2', '0.7'))
      .replace('vec3 totalEmissiveRadiance = emissive;', 'bool pane = vFinish.w > 1.5;\nvec3 totalEmissiveRadiance = pane ? vec3(0.0) : vGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = pane ? 0.0 : clearcoat * vFinish.w;')
        + '\nif (vFinish.x > .94) material.specularF90 = .08;   // a wiper is rubber: no bright sky along its top (WIPER)')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #ifdef USE_ENVMAP
        radiance = dusk(radiance); iblIrradiance = dusk(iblIrradiance);
        #ifdef USE_CLEARCOAT
        clearcoatRadiance = dusk(clearcoatRadiance);
        #endif
        #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), away = reflect(-geometryViewDir, normal);
          float shut = smoothstep(0.05, 0.75, vOwn.y);                                      // near the paving, and turned to it, less of the sky is seen
          float lookUp = dot(normal, up);
          reflectedLight.indirectDiffuse *= mix(mix(0.38, 1.0, shut), 1.0, smoothstep(0.2, 0.9, lookUp));
          float ground = mix(0.2, 1.0, smoothstep(-0.16, 0.10, dot(away, up)));
          reflectedLight.indirectSpecular *= ground;
          #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= ground;
          #endif
          if (pane) {
            float open; vec3 sight = normalize(vSight), inside = cabinView(vOwn, sight, vGlow, vFinish.w - 2.0, open);
            #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
            vec3 beyond = dusk(textureCubeUV(envMap, envMapRotation * inverseTransformDirection(-geometryViewDir, viewMatrix), 0.4).rgb) * envMapIntensity * mix(0.35, 1.0, smoothstep(-0.12, 0.06, sight.y));
            #else
            vec3 beyond = vec3(0.06, 0.06, 0.08);
            #endif
            totalEmissiveRadiance += mix(inside, beyond * vec3(0.26, 0.28, 0.29), open);
          }
        }`)
      // the low sun's glint on paint and glass stays under the bloom's threshold (stage look: 1.4); only a lit lamp blooms
      .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight - totalEmissiveRadiance, vec3(1.1)) + totalEmissiveRadiance;\n#include <opaque_fragment>');
    for (const mark of ['aGlow * aPaint.w', 'vec3(0.0) : vGlow;', 'vSight = (vec4', 'float phi = 0.7;', 'vFinish.x;', 'vFinish.y;', 'clearcoat * vFinish.w;', 'cabinView(vOwn', 'radiance = dusk(radiance)', 'vec3(1.1)) + totalEmissiveRadiance'])
      if (!(shader.vertexShader + shader.fragmentShader).includes(mark)) throw new Error('campus vehicles: shader hooks moved');
  };
  m.customProgramCacheKey = () => 'ifx-campus-vehicles-v5';
  return m;
}

const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
// about half the car park is saloons, a third small SUVs, the rest pickups
const styleOf = n => { const h = hash(n + .47); return h < .46 ? 0 : h < .8 ? 1 : 2; };
// The outline each body style throws on the ground, for the painted shade under it (campus-grounding.js): its box without
// the mirrors' last hand's breadth (the plain model's), where the cabin stands along it, and how high the rest of it is.
const outlines = new Map();
function outlineOf(style) {
  if (!outlines.has(style)) {
    const letter = VEHICLE_STYLES[style], box = campusVehicleGeometry(`CAR_${letter}_L1`).boundingBox, [rear, front, sill, lining] = CABIN[letter], mid = box.getCenter(new THREE.Vector3());
    outlines.set(style, { size: box.getSize(new THREE.Vector3()), mid, cabin: [(rear + front) / 2 - mid.x, (front - rear) / 2], body: sill / box.max.y });
  }
  return outlines.get(style);
}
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
  let fine = available, dirty = true, beams = null, close = 0; const last = new THREE.Vector3(Infinity, Infinity, Infinity);
  // What the painted shade under a vehicle is cut to: its own outline while the body styles are drawn, or null for the
  // catalog's. `version` changes with the answer. A truck of either kind has the one outline.
  const styles = { parked: [], car: [] };
  const shapes = (kind, i) => fine && styles[kind]?.[i] !== undefined ? outlineOf(styles[kind][i]) : null;
  Object.defineProperty(shapes, 'version', { get: () => fine });
  const system = {
    group, vehicles, sets, fars, available, shapes,
    get fine() { return fine; },
    setTier(tier) {
      const index = TIERS.indexOf(tier), want = available && (index < 0 || index <= 1);
      if (want !== fine) { fine = want; dirty = true; if (!fine) system.pack(null); }
    },
    follow(camera, renderer) {
      if (!available) return;
      if (!fine || (renderer?.compile && !made)) return;             // until its shader is made every vehicle is the catalog's
      _eye.setFromMatrixPosition(camera.matrixWorld);
      const moved = dirty || _eye.distanceToSquared(last) >= VEHICLE_LOD.step * VEHICLE_LOD.step;
      if (moved) last.copy(_eye);
      system.pack(_eye, moved);
    },
    // from the stage, every frame: how near the ground the camera is, 0 to 1 (soft-focus.js nearGroundStrength)
    near(k) { close = Math.min(1, Math.max(0, +k || 0)); if (beams) { beams.material.opacity = close; beams.visible = fine && close > 0; } },
    get beams() { return beams; },
    // eye: the camera, or null for "far from everything". still: false leaves the parked cars' levels as they are
    // (they are worked out again only when the camera has moved a step); what moves is placed every frame.
    pack(eye, still = true) {
      for (const set of [...sets, ...fars]) { set.n = 0; set.key = 0; }
      for (let id = 0; id < vehicles.length; id++) {
        const car = vehicles[id];
        const e = car.source ? car.source.instanceMatrix.array : car.matrix.elements, o = car.source ? car.index * 16 : 0;
        if (fine && (still || car.source)) {
          const d = eye ? Math.hypot(e[o + 12] - eye.x, e[o + 13] + 1 - eye.y, e[o + 14] - eye.z) : 1e9;
          const T = car.truck ? BANDS.truck : BANDS.car, k = VEHICLE_LOD.margin;
          while (car.band < 2 && d > T[car.band] * (1 + k)) car.band++;
          while (car.band > 0 && d < T[car.band - 1] * (1 - k)) car.band--;
        } else if (!fine) car.band = 2;
        const set = car.band === 2 ? car.far : car.levels[car.band];
        if (!set) continue;
        set.matrix.array.set(car.source ? e.subarray(o, o + 16) : e, set.n * 16);
        if (set.paint) set.paint.array.set(car.paint, set.n * 4);
        else if (set.color) set.color.array.set(car.tint, set.n * 3);
        set.n++;
        set.key = car.source || Number.isNaN(set.key) ? NaN : (set.key * 31 + id + 1) | 0;          // which parked cars it holds; NaN, unlike itself, once anything in it moves
      }
      for (const set of [...sets, ...fars]) {
        set.whole = !fine || set.n === set.total;                       // none of them is near: the source mesh draws them itself
        const shown = set.whole && set.level === 'far' ? 0 : fine ? set.n : 0;
        if (shown && set.key === set.sent && set.meshes[0].count === shown) continue;      // the same parked cars as last frame: nothing to send
        set.sent = shown ? set.key : NaN;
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
      if (beams) { beams.visible = fine && close > 0; if (beams.visible) shine(); }
    },
  };
  // The shader of the detailed vehicles is made in the background in the level's first frames. Made at the first car
  // that came within reach, it held one frame of a flight down for a third of a second.
  let made = false, asked = 0, shine = () => undefined;
  const make = (renderer, camera) => {
    if (asked < 3) { asked++; return; }
    if (asked === 3) { asked++; renderer.compile({ traverseVisible() {}, traverse(each) { each(sets[0].meshes[0]); } }, camera, scene); return; }
    const own = [...(renderer.properties.get(material).programs?.values() ?? [])];
    if (!own.length || !own.every(p => p.isReady())) return;
    for (const p of own) p.getUniforms();
    made = true; dirty = true;
  };
  systems.set(scene, system);
  if (!available) return system;

  // ---- what is drawn today: kept whole for the shadow map and the ground shade, skipped in the colour pass
  const sourcesOf = holder => holder ? holder.children.filter(o => o.isInstancedMesh) : [];
  const farSet = (holder, reach) => {
    const meshes = sourcesOf(holder); if (!meshes.length) return null;
    const count = meshes[0].count, matrix = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16); matrix.setUsage(THREE.DynamicDrawUsage);
    const tinted = meshes.some(m => m.instanceColor), color = tinted ? new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3) : null;
    const set = { level: 'far', total: count, whole: true, matrix, color, n: 0, reach, meshes: meshes.map(src => {
      const mesh = new THREE.InstancedMesh(src.geometry, src.material, count);
      mesh.instanceMatrix = matrix; if (src.instanceColor) mesh.instanceColor = color;
      mesh.castShadow = false; mesh.receiveShadow = src.receiveShadow; mesh.count = 0; mesh.visible = false; mesh.boundingSphere = new THREE.Sphere();
      mesh.name = `${holder.name || 'Campus traffic'}, beyond the near vehicles`; mesh.userData.flowAuditIgnore = src.userData.flowAuditIgnore; mesh.userData.vehicleLevel = 'far';
      let held = -1;
      src.onBeforeRender = () => { if (!set.whole) { held = src.count; src.count = 0; } };
      src.onAfterRender = () => { if (held >= 0) { src.count = held; held = -1; } };
      group.add(mesh); return mesh;
    }) };
    fars.push(set); return set;
  };
  const farParked = parked ? farSet(parked.group, 6) : null, farCars = farSet(cars?.group, 6), farTrucks = farSet(trucks?.group, 20);

  // ---- every vehicle: where its matrix comes from, its body style, its paint, whether its lamps are lit
  // Black paint is lifted a little on the body styles: under a canopy, on its unlit side, it had no shape left. The
  // catalog's car beyond VEHICLE_LOD.mid keeps the paint it had.
  const WHITE = [1, 1, 1], lift = p => { const k = Math.max(1, DARKEST / Math.max(...p)); return p.map(v => v * k); };
  if (farParked) parked.matrices.forEach((matrix, i) => vehicles.push({ matrix, source: null, index: i, style: styleOf(i), truck: false, paint: [...lift(parked.paints[i]), 0], tint: parked.paints[i], far: farParked, band: 2, levels: [] }));
  const carSource = sourcesOf(cars?.group)[0], truckSource = sourcesOf(trucks?.group)[0];
  // a moving car keeps the catalog car's own pearl, so it is the same colour at every distance
  if (farCars) for (let i = 0; i < carSource.count; i++) vehicles.push({ matrix: null, source: carSource, index: i, style: i % VEHICLE_STYLES.length, truck: false, paint: [1, 1, 1, 1], tint: WHITE, far: farCars, band: 2, levels: [] });
  if (farTrucks) for (let i = 0; i < truckSource.count; i++) vehicles.push({ matrix: null, source: truckSource, index: i, style: 3, truck: true, paint: [1, 1, 1, 1], tint: WHITE, far: farTrucks, band: 2, levels: [] });

  for (const car of vehicles) if (!car.truck) (car.source ? styles.car : styles.parked)[car.index] = car.style;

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

  // ---- the light of what moves: two pieces a vehicle, laid where its own matrix puts it
  const lit = vehicles.filter(v => v.source);
  if (lit.length) {
    const material = new THREE.MeshBasicMaterial({ map: beamPicture(), transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true, side: THREE.DoubleSide, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    material.name = 'Light of vehicle lamps on the road';
    beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, 0), material, lit.length * 2);
    beams.name = 'Light of vehicle lamps on the road'; beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage); beams.frustumCulled = false; beams.visible = false;
    beams.userData.printed = true; beams.userData.flowAuditIgnore = 'moving';
    const c = new THREE.Color(), at = new THREE.Matrix4(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), round = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    for (const [i, v] of lit.entries()) {
      const box = v.levels[0].meshes[0].geometry.boundingBox;
      v.lamps = [new THREE.Matrix4().compose(new THREE.Vector3(box.max.x - .25, BEAMS.lift, 0), turn, size.set(BEAMS.front[0], 1, BEAMS.front[1])),
        new THREE.Matrix4().compose(new THREE.Vector3(box.min.x + .15, BEAMS.lift, 0), round, size.set(BEAMS.back[0], 1, BEAMS.back[1]))];
      beams.setColorAt(i * 2, c.setRGB(...BEAMS.frontGain)); beams.setColorAt(i * 2 + 1, c.setRGB(...BEAMS.backGain));
    }
    shine = () => {
      lit.forEach((v, i) => { for (const k of [0, 1]) beams.setMatrixAt(i * 2 + k, at.fromArray(v.source.instanceMatrix.array, v.index * 16).multiply(v.lamps[k])); });
      beams.instanceMatrix.needsUpdate = true;
    };
    scene.add(beams);
  }

  scene.add(group);
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, camera, ...rest) { before.call(this, renderer, s, camera, ...rest); if (camera?.isPerspectiveCamera) system.follow(camera, renderer); };
  // at the end of a drawn frame: three's lights, fog and picture are still that frame's, so the shader is the one the next asks for
  const after = scene.onAfterRender;
  scene.onAfterRender = function (renderer, s, camera, ...rest) {
    after.call(this, renderer, s, camera, ...rest);
    if (!made && sets.length && renderer?.compile && camera?.isPerspectiveCamera && !scene.overrideMaterial) make(renderer, camera);
  };
  system.pack(null);
  return system;
}
