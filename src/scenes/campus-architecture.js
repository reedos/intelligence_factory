import { SiteBuilder as Builder, preloadSiteConstruction, finalizeSiteGeometry, hasSiteConstruction, siteConstructionGeometry } from './site-blender-construction.js';
// Architectural concept around the scenario's existing engineering layout.
// Units are metres. These facades, planting and canopies are illustrative;
// they do not add generation, cooling capacity, buildings or utility connections.
import { THREE, MAT, mtx, canvasTex, glowMat } from '../kit.js';
import { rbox } from '../fx.js';
import { panelFinish, HALL_PAD } from './panel-finish.js';
import { campusTrees } from './campus-landscape.js';
import { campusLandscapePlan, groundMesh } from './campus-landscape-plan.js';
import { groundMaterial } from './campus-ground.js';
import { pavingMaterial } from './campus-paving.js';
import { WEAR_TRIM } from './campus-wear.js';

// A planted ground shape (BED_n, MOUND_n): the Blender module, or the same mesh from the plan's own numbers when the
// construction library is not loaded.
const nativeGround = new Map();
function groundGeometry(kind, shape) {
  const name = `${kind}_${shape}`;
  if (hasSiteConstruction()) return siteConstructionGeometry(name);
  if (!nativeGround.has(name)) {
    const { vertices, faces } = groundMesh(kind, shape), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3)); g.setIndex(faces.flat()); g.computeVertexNormals();
    nativeGround.set(name, g);
  }
  return nativeGround.get(name);
}

// wear: the campus's wear switch (campus-wear.js). The canopies, their columns and the sign blade take it on a desktop.
export function campusMaterials({ mobile = false, wear = null } = {}) {
  const metal = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const worn = mat => wear && !mobile ? wear.put(mat, WEAR_TRIM) : mat;
  return {
    panel: worn(metal(0x344753, 0.48, 0.45)),
    fin: worn(metal(0xd5e1e3, 0.29, 0.55)),
    bronze: worn(metal(0xaf8d60, 0.35, 0.65)),
    recess: worn(metal(0x182b35, 0.68, 0.15)),
    // the pads around the halls: saw-cut joints every 4.5 m (panel-finish.js)
    paving: panelFinish(pavingMaterial(metal(0x66777b, 0.86, 0), 'concrete', { mobile, base: 'pad' }), HALL_PAD),
    // lawns and mounds: mown grass, in world space (campus-ground.js)
    planted: groundMaterial(metal(0x304e43, 1, 0), { kind: 'lawn', mobile }),
    foliage: metal(0x426f59, 0.96, 0),
    foliageLight: metal(0x6a8770, 0.96, 0),
    roof: metal(0x889b9f, 0.73, 0.12),
    // Warm white architectural fixtures: distinguish them from colored data overlays.
    fixture: glowMat('#ffead1', 1.9),
  };
}

export function addCampusArchitecture({ scene, hallList, hallX0, hallX1, extra, quality, materials: M, authoredHall = false, F: layout = null }) {
  const B = new Builder(), F = new Builder(), halls = [];
  const width = hallX1 - hallX0, cx = (hallX0 + hallX1) / 2;
  // the compound's southward growth (campus-layout.js F.S) and the building kind's height (engine.ts BUILDINGS)
  const sZ = layout ? layout.S : z => z, eX = layout ? layout.E : x => x, H = layout ? layout.hallH : 22;
  const roofY = H + 1.4; // Lower than the dry-cooler fan caps (H + 3.12 m). No roof cap over equipment.
  for (const [index, h] of hallList.entries()) {
    const cz = (h.z0 + h.z1) / 2;
    halls.push({ x0: hallX0, x1: hallX1, z0: h.z0, z1: h.z1, roofY, shellHeight: H });
    if (authoredHall) continue; // Blender supplies complete shell, facade and office, not trim over the old model.
    // Opaque data hall: no invented glass server walls. Segmented rainscreen,
    // projecting vertical fins, and a floating-looking but supported cornice.
    for (const z of [h.z0 - 0.25, h.z1 + 0.25]) {
      const side = z < cz ? -1 : 1;
      B.slab(width, 2.4, 0.25, M.recess, cx, 0.2, z);
      B.slab(width + 2.6, 1.1, 3.6, M.fin, cx, H - 0.85, z);
      B.slab(width, 0.55, 0.8, M.recess, cx, H - 1.4, z + side * 0.3);
      // Two-piece folded coping: a bevel catches the sky; the dark reveal separates layers.
      rbox(B, width + 3, .35, 4, M.fin, cx, roofY - .175, z, { r: .12 });
      B.box(width + 1, .09, .08, M.bronze, cx, roofY - .4, z + side * 1.82);
      // Flush opaque base panels and regular service-door reveals. Representative
      // enclosure detailing only: no glass server walls or added infrastructure.
      for (let x = hallX0 + 8; x < hallX1 - 6; x += 24) {
        B.box(2.2, 3.3, .12, M.panel, x, 1.95, z + side * .22);
        B.box(.045, 3.25, .14, M.fin, x - 1.13, 1.95, z + side * .24);
        B.box(.045, 3.25, .14, M.fin, x + 1.13, 1.95, z + side * .24);
        B.box(2.3, .06, .14, M.fin, x, 3.6, z + side * .24);
      }
      for (let x = hallX0 + 5; x < hallX1 - 4; x += 12) {
        // Folded, canted fins give the opaque envelope a sculpted silhouette.
        // They are facade members, not pipes or traces. Their bases stay on the plinth.
        const lean = Math.floor((x - hallX0) / 12) % 2 ? 0.1 : -0.1;
        B.box(0.6, H - 4, 2.35, M.fin, x, (H - 4) / 2 + 2.2, z + side * 0.7, 0, 0, lean);
        B.box(0.18, H - 4.5, 2.5, M.bronze, x + 0.36, (H - 4) / 2 + 2.2, z + side * 0.72, 0, 0, lean);
        // Mechanical louvers remain exposed in the recessed upper band.
        for (let y = H - 4; y < H - 2; y += 0.55) B.box(Math.min(10, hallX1 - x - 1), 0.1, 0.45, M.recess, x + Math.min(10, hallX1 - x - 1) / 2, y, z + side * 0.3);
      }
      // Discontinuous fixtures, clearly facade lighting rather than signal routes.
      for (let x = hallX0 + 7; x < hallX1 - 3; x += 12) F.box(9, 0.14, 0.18, M.fixture, x, H - 1, z + side * 1.8);
    }
    for (const x of [hallX0 - 0.45, hallX1 + 0.45]) {
      B.slab(1.4, 1.1, h.z1 - h.z0 + 1.7, M.fin, x, H - 0.85, cz);
      for (const z of [h.z0 + 2, h.z1 - 2]) B.slab(1.2, H - 1, 3, M.bronze, x, 0.15, z);
    }
    // West office stays within its authored 28 × 60 m footprint. Mullions and
    // brise-soleil sit on its glass, away from the hall-to-hall underground corridor.
    const west = hallX0 - 28.35;
    for (let z = cz - 28; z <= cz + 28; z += 3.5) B.slab(0.65, 15.3, 0.2, M.bronze, west, 0.3, z);
    for (const y of [5.3, 10.4, 15.5]) B.box(0.9, 0.16, 60, M.fin, west, y, cz);
    B.slab(30, 0.5, 63, M.fin, hallX0 - 14, 16.8, cz);
    // A supported crown over the existing office wing, not a new floor.
    B.slab(34, 0.65, 65, M.fin, hallX0 - 15, 19.1, cz);
    for (const z of [cz - 29, cz + 29]) {
      for (const x of [hallX0 - 28, hallX0 - 2]) B.slab(0.35, 2.3, 0.35, M.bronze, x, 16.8, z);
      F.box(29, 0.14, 0.16, M.fixture, hallX0 - 15, 18.95, z);
    }
    // Two entry canopies, supported at the corners, outside the utility corridor.
    for (const z of [cz - 21, cz + 21]) {
      rbox(B, 9, .35, 9, M.fin, west - 4, 4.975, z, { r: .14 });
      // Exposed canopy underside and warm recessed light slots, aligned to the entry.
      B.box(8.4, .08, 8.4, M.recess, west - 4, 4.78, z);
      for (const dz of [-2.6, 2.6]) F.box(6.4, .06, .1, M.fixture, west - 4, 4.72, z + dz);
      for (const dz of [-4, 4]) B.slab(0.25, 4.8, 0.25, M.bronze, west - 8, 0.15, z + dz);
      B.slab(12, 0.12, 12, M.paving, west - 4.5, 0.16, z);
    }
    const sign = canvasTex(512, 128, (g, w, height) => {
      g.fillStyle = '#182b35'; g.fillRect(0, 0, w, height);
      g.fillStyle = '#e0eeee'; g.font = '600 64px sans-serif'; g.textAlign = 'left';
      g.fillText(`HALL ${String(index + 1).padStart(2, '0')}`, 24, 88);
    });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(17, 4.25),
      new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7, emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: 0.15 }));
    signMesh.position.set(hallX1 - 15, H * 0.55, h.z1 + 1.1);
    scene.add(signMesh);
  }

  // Parking shade structures, not photovoltaic arrays. No new energy claim.
  // Columns between parking bays; the 10 m centre drive remains open.
  for (const z of [sZ(155), sZ(185)]) {
    rbox(B, 150, .35, 11.5, M.fin, 0, 5.375, z, { r: .14 });
    // Slim underside ribs add construction detail without lowering vehicle clearance.
    for (let x = -70.4; x <= 70.4; x += 9.6) B.box(.11, .22, 10.7, M.recess, x, 5.08, z);
    B.slab(150, 0.3, 0.5, M.bronze, 0, 5.55, z + 5.4);
    for (let x = -70.4; x <= 70.4; x += 19.2) {
      for (const dz of [-4.8, 4.8]) B.slab(0.28, 5.2, 0.28, M.recess, x, 0.2, z + dz);
    }
    for (let x = -66; x <= 66; x += 12) F.box(8, 0.12, 0.15, M.fixture, x, 5.13, z + 5.5);
  }

  // Arrival portal spans the existing staffed gate, with every support outside
  // the vehicle corridor. Underside > 6 m; no bridge or utility connection.
  for (const x of [-123, -88]) {
    B.slab(0.7, 7.4, 0.7, M.bronze, x, 0.05, sZ(233));
    B.slab(1.8, 0.6, 1.8, M.paving, x, 0.05, sZ(233));
  }
  rbox(B, 40, .65, 10, M.fin, -106, 7.6, sZ(233), { r: .2 });
  B.box(37, .1, 8.5, M.recess, -106, 7.22, sZ(233));
  F.box(35, 0.12, 0.15, M.fixture, -106, 7.15, sZ(237.7));
  // A freestanding identification blade at the arrival garden; no equipment claim.
  B.slab(1.4, 11.1, 7, M.recess, -137, 0.05, sZ(215));
  const identity = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#162b34'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d7b481'; g.fillRect(26, 44, 112, 8); g.fillRect(26, 61, 72, 8);
    g.fillStyle = '#f1f4ef'; g.font = '600 27px sans-serif';
    ['THE', 'INTELLIGENCE', 'FACTORY'].forEach((line, i) => g.fillText(line, 24, 177 + i * 42));
    g.fillStyle = '#9ab7b9'; g.font = '20px sans-serif'; g.fillText('CAMPUS', 24, 408);
  });
  const identitySign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 10.1), new THREE.MeshStandardMaterial({
    map: identity, emissiveMap: identity, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.6,
  }));
  // The face is print on the blade, one-sided, toward the arrival road (west). Marked as print so the site's geometry
  // pass leaves its plane alone: that pass swapped it for the Blender plane module, whose picture coordinates run the
  // other way up, and the lettering stood on its head from the front (seen in the fiber part view, 12/23/2026).
  identitySign.name = 'Entrance sign face'; identitySign.userData.printed = true;
  identitySign.rotation.y = -Math.PI / 2; identitySign.position.set(-137.76, 5.7, sZ(215)); scene.add(identitySign);

  // Low planted areas occupy unused pedestrian space; they stop short of roads,
  // fiber entrances, battery pads, generator yards, and hall service faces.
  // Lawns with a soft outline and a slight crown, low mounds that run out to nothing and trees in loose groups
  // (campus-landscape-plan.js): no slab, no paving frame and no straight edge. The shapes are the Blender-authored
  // BED_n and MOUND_n modules, scaled and turned onto the plan's places.
  const land = campusLandscapePlan({ S: sZ });
  for (const p of [...land.beds, ...land.mounds]) B.add(groundGeometry(p.kind, p.shape), M.planted, p.x, p.y, p.z, 0, p.ry, 0, p.w / 2, p.h, p.d / 2);
  const treeMx = land.trees.map(t => mtx(t.x, t.y, t.z, t.ry, t.s));
  // A pedestrian strip and warm bollards along the front garden.
  B.slab(140, 0.21, 3, M.paving, 10, 0.05, sZ(230));
  for (let x = -55; x < 80; x += 14) {
    B.slab(0.25, 0.9, 0.25, M.recess, x, 0.25, sZ(229));
    F.box(0.3, 0.12, 0.3, M.fixture, x, 1.1, sZ(229));
  }
  const architecture = B.build({ cast: true, receive: true });
  architecture.name = 'Campus concept architecture';
  scene.add(architecture, F.build({ cast: false, receive: false }));
  // the garden trees join the campus's one tree system (campus-landscape.js); campus.js builds it once the woodland is in
  const updateGardens = campusTrees(scene, quality).add(treeMx, { cast: true }).update;
  scene.userData.campusArchitecture = {
    representative: true, detailedHalls: halls, additionalHallCount: extra,
    gardens: land.plots, landscape: land, roofFeatureMaxY: roofY,
    roads: [{ x0: -452, x1: eX(360), z0: -63, z1: -47 }, { x0: -118, x1: -102, z0: -75, z1: sZ(255) }, { x0: eX(254), x1: eX(270), z0: -185, z1: 65 }],
  };
  return updateGardens;
}
