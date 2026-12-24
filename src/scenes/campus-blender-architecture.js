// Real Blender-authored architecture. Runtime owns scenario count and placement.
import * as THREE from 'three';
import { gltfLoader } from './gltf-loader.js';
import { Builder } from '../kit.js';
import { palette } from './campus-palette.js';
import { panelFinish, tagFinish, hallFacade, HALL_FINISHES } from './panel-finish.js';
import { WEAR_TRIM, WEAR_GLASS, WEAR_LOBBY } from './campus-wear.js';
import { reachGround } from './campus-footprints.js';
let source, pending;
export function preloadCampusArchitecture() {
  if (source) return Promise.resolve(source);
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/campus-architecture.glb?v=7`).then(g => source = g.scene).catch(e => { pending = undefined; throw e; });
}
export const hasCampusArchitecture = () => !!source;
// The authored building kinds (tools/blender/build-campus-architecture.py, 10/31/2026): HALL is the single-story ≈100 MW
// hall at 340 × 13.5 × 130 m, HALL2 the two-story ≈450 MW building at 500 × 18 × 140 m (engine.ts BUILDINGS).
const KIND = { single: { name: 'HALL', len: 340, depth: 130, height: 13.5 }, double: { name: 'HALL2', len: 500, depth: 140, height: 18 } };
const HEIGHT = Object.fromEntries(Object.values(KIND).map(k => [k.name, k.height]));
const kindOf = building => KIND[building?.id] || KIND.single;
// One assembly (HALL, HALL2 or OFFICE) as palette-merged geometry in its own frame: the same meshes and finishes, drawn in
// one call per shading instead of one per finish.
// wear: the campus's wear switch (campus-wear.js), on a desktop: the hall's finish gets more of itself near the camera, and
// the office wing, which had none, takes the plain wear
// x: where the office stands, for the panes of its curtain wall
function assembly(name, materials, wear = null, x = 0) {
  source.updateMatrixWorld(true);
  const root = source.getObjectByName(name), inv = root.matrixWorld.clone().invert(), B = new Builder();
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!materials.has(m)) materials.set(m, m.clone());
    B.addM(o.geometry, materials.get(m), inv.clone().multiply(o.matrixWorld));
  });
  if (name === 'OFFICE') { for (const parts of B.parts.values()) for (const g of parts) reachGround(g); if (wear) entryDoors(B); }
  // a hall's wall panels, roof membrane and plinth take the surface finish (panel-finish.js). The palette folds them
  // into one material with the rest, so each part says on its vertices how much of it it takes, before the fold.
  const finished = name in HEIGHT;
  if (finished) for (const [mat, parts] of B.parts) for (const g of parts) tagFinish(g, HALL_FINISHES[mat.name] || 0);
  palette(B);
  if (finished) for (const mat of B.parts.keys()) if (mat.userData.ifxPalette || mat.name in HALL_FINISHES) panelFinish(mat, hallFacade(HEIGHT[name], wear?.range));
  if (!finished && wear) for (const mat of B.parts.keys()) wear.put(mat, { ...WEAR_TRIM, glass: { ...WEAR_GLASS, x, lobby: true } });
  const out = [];
  for (const [mat, geo] of B.geometries()) { geo.userData.blender = { asset: 'campus-architecture', part: name }; out.push([mat, geo]); }
  return out;
}
// The office's two entry doors, near the camera on a desktop. The file has one black sheet for each; here it becomes the glass
// of a pair of doors, with the lobby behind it drawn by the shader (campus-wear.js lobby), and it gets a frame, a middle
// stile, a kick rail, a threshold down to the ground and two pull handles. In the office's own frame, x out of the wall to the west.
export function entryDoors(B) {
  const named = n => [...B.parts.keys()].find(m => m.name === n), sheet = named('Service recess'), frame = named('Champagne anodized reveals'), bright = named('Ceramic-coated pearl aluminum');
  if (!sheet || !frame || !bright) return false;
  sheet.roughness = WEAR_LOBBY.rough; sheet.metalness = 0;
  const { x, z: [z0], half, top } = WEAR_LOBBY, face = x - 0.02;           // the sheet's own face stands 2 cm out of its middle
  for (const s of [-1, 1]) {
    const z = s * z0;
    for (const d of [-1, 1]) {
      B.slab(0.1, top + 0.03, 0.09, frame, face, 0.05, z + d * (half + 0.025));             // jambs
      const at = z + d * 0.13;                                                              // a pull handle on each leaf, on two studs
      B.slab(0.03, 0.95, 0.035, bright, face - 0.085, 0.8, at);
      for (const y of [0.9, 1.62]) B.slab(0.08, 0.03, 0.025, bright, face - 0.035, y, at);
    }
    B.slab(0.1, 0.09, half * 2 + 0.14, frame, face, top - 0.01, z);                          // head
    B.slab(0.05, top - 0.3, 0.07, frame, face, 0.3, z);                                      // the leaves' meeting stiles
    B.slab(0.05, 0.16, half * 2, frame, face, 0.21, z);                                      // kick rail
    B.slab(0.26, 0.17, half * 2 + 0.14, bright, face - 0.03, 0.04, z);                       // threshold
  }
  return true;
}
// The lit slot under each of an office's two entry canopies, in the office's own frame (tools/blender/build-campus-architecture.py,
// 'Entry fixture'): for the light it throws (campus-lamplight.js). Shorter and lower than a car park strip, so it lights less.
export const officeEntrySlots = (hallList, x0) => hallList.flatMap(h => [-21, 21].map(z => ({ a: [x0 - 35, 4.56, (h.z0 + h.z1) / 2 + z], run: [7, 0, 0], wide: .9 })));
export function addBlenderCampusArchitecture(scene, hallList, x0, x1, quality, F = null, wear = null) {
  if (!source) throw new Error('Campus architecture requires preload');
  const K = kindOf(F?.building);
  const finish = quality.mobile ? null : wear;
  const materials = new Map(), parts = { [K.name]: assembly(K.name, materials, finish), OFFICE: assembly('OFFICE', materials, finish, x0 - 14) };
  const own = name => {
    const group = new THREE.Group();
    for (const [mat, geo] of parts[name]) {
      const mesh = new THREE.Mesh(geo, mat); mesh.name = `${name} ${mat.name}`;
      mesh.castShadow = !!quality.shadows; mesh.receiveShadow = true; group.add(mesh);
    }
    return group;
  };
  for (const [i,h] of hallList.entries()) {
    const hall = own(K.name);
    hall.name = `Blender campus hall ${i + 1}`;
    // a lone hall below a full building's load is shorter (campus-layout.js), and the 10 MW one shallower too
    hall.scale.x = (x1-x0)/K.len; hall.scale.z = (h.z1-h.z0)/K.depth;
    hall.position.set((x0+x1)/2,0,(h.z0+h.z1)/2);
    const office = own('OFFICE');
    office.name = `Blender campus office ${i+1}`;
    office.position.set(x0-14,0,(h.z0+h.z1)/2);
    scene.add(hall,office);
  }
  scene.userData.blenderCampusArchitecture = { source:'Blender', version:2, kind:K.name, representative:true, detailedHalls:hallList.length, originalShellSuppressed:true };
}

// Material-batched exterior instances retain the same architectural language at
// large fleet sizes. These are representative envelopes, not an inventory of
// offices, cooling plant, or server equipment in the expanded halls.
export function addBlenderCampusExpansion(scene, matrices, quality, building = null, wear = null) {
  const root=new THREE.Group();root.name='Expanded campus halls';
  root.userData.hallCount=matrices.length;root.userData.kind=kindOf(building).name;
  for(const [mat,geo] of assembly(kindOf(building).name,new Map(),quality.mobile?null:wear)){
    const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);
    mesh.name=`Expanded ${mat.name}`;
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.castShadow=!!quality.shadows;mesh.receiveShadow=true;root.add(mesh);
  }
  scene.add(root);
}
