import { attachFlowRibbons } from '../flow-ribbons.js';
import { SiteBuilder as Builder, preloadSiteConstruction, finalizeSiteGeometry, hasSiteConstruction } from './site-blender-construction.js';
// Scene 1: grid & campus. Units are meters. x runs east, z runs south, y up.
import { THREE, MAT, mtx, flow, insulator, latticeTower, catenary, wires, canvasTex, person, glowMat, spinners, surfaceDetail, textSprite } from '../kit.js';
import { rbox, lamps, plumes, movers } from '../fx.js';
import { terrainTexture, treeMatrices, carBuild, parkedCarBuild, truckBuild, walkerBuild } from './campus-detail.js';
import { campusRoadPlan, addCampusRoads, containsPlan } from './campus-roads.js';
import { campusMaterials, addCampusArchitecture } from './campus-architecture.js';
import { campusHorizon, campusLightPools, campusTreeBelt, campusSkyDome, CAMPUS_KEY_LIGHT } from './campus-atmosphere.js';
import { campusTrees, campusContactShade } from './campus-landscape.js';
import { campusGrounding } from './campus-grounding.js';
import { campusLampLight } from './campus-lamplight.js';
import { lowRoutes } from '../app/soft-focus.js';
import { campusGround, groundTiles } from './campus-ground.js';
import { pavingMaterial, pavingTile, setPavingTier, campusConcrete, concreteFinish } from './campus-paving.js';
import { campusFence, fencePanel } from './campus-fence.js';
import { campusWear } from './campus-wear.js';
import { campusLandscapePlan } from './campus-landscape-plan.js';
import { preloadCampusArchitecture, hasCampusArchitecture, addBlenderCampusArchitecture, addBlenderCampusExpansion, officeEntrySlots } from './campus-blender-architecture.js';
import { preloadPeople, hasPeople, personBuild, peopleInstances } from './people.js';
import { preloadCampusTrees } from './campus-blender-trees.js';
import { preloadCampusCatalog, campusCatalogInstances, campusCatalogRotor, campusCatalogBuilder } from './campus-blender-catalog.js';
import { palette } from './campus-palette.js';
import { preloadCampusVehicles } from './campus-blender-vehicles.js';
import { campusVehicles } from './campus-vehicles.js';
import { addLineTerminalCutaway } from './dwdm-terminal.js';
import { campusMarks } from './electrical-marks.js';
import { campusSigns } from './site-signs.js';
import { preloadCampusTransformer, hasCampusTransformer, campusTransformerInstances } from './campus-blender-transformer.js';
import { campusFootprint, campusHallCells, yardCounts, gensetSlots, fuelTankSlots, FUEL_MANIFOLD_X } from './campus-layout.js';
import { tagHeat, balanceHeat, heatIntensity, PART_W } from '../heat.js';
import { ledgerW } from '../power-glow.js';
export const preload = ({ quality } = {}) => {
  // The ground's and the paving's tiles are worked out here, while the files download, so the build that follows does
  // not stop to draw them. Only when the caller says which device this is: a phone's tiles are not a desktop's.
  if (quality) { groundTiles(!!quality.mobile); if (!quality.mobile) pavingTile(); }
  return Promise.all([preloadCampusArchitecture(), preloadCampusCatalog(), preloadSiteConstruction(), preloadCampusTransformer(), preloadPeople('site'), preloadCampusTrees(quality), preloadCampusVehicles(quality)]);
};

export function build({ quality, model }) {
  const L = model.layout, warm = model.cooling.id === 'warm';
  const authoredCampus = hasCampusArchitecture();
  // a real campus's published plant (sites.ts): battery backup instead of a diesel yard, a closed loop instead of towers
  const batteryYard = model.backup === 'battery', closed = model.closedLoop;
  // Hall count/sizing, the utility yards and the cooling plant's position: shared with the across
  // level's campus miniature (campus-layout.js) so the two cannot draw different campuses.
  const F = campusFootprint(model), Y = yardCounts(model.layout);
  const { nHalls, extra, perCol, cols, reach, extentWest, extentEast, span, hallLen, hallDepth, hallH, hallX0, hallX1, hcx, hallA, hallB, N: nZ, S: sZ, E: eX, dx, usub } = F;
  const XG = F.expansion;
  const roadPlan=campusRoadPlan({extra,perCol,cols,hallX1,nHalls,batteryYard,gensets:L.gensets,dx,dzN:F.dzN,dzS:F.dzS,hallZ:[hallA,hallB].map(h=>(h.z0+h.z1)/2),grid:XG});
  const scene = new THREE.Scene();
  // Clear blue-hour atmosphere: architecture stays readable against the landscape.
  scene.fog = new THREE.Fog(0x243a55, extra?span*3:1900, extra?span*5:6500);
  // The campus's own sky and its layered horizon (campus-atmosphere.js): both take their warm side from the key light.
  const campusSky=campusSkyDome({ top:'#081a3b', mid:'#254675', horizon:'#9b807a', radius:extra?span*3.4:5000, sun:CAMPUS_KEY_LIGHT, mobile:quality.mobile, fog:scene.fog.color });scene.add(campusSky);
  campusHorizon(scene, { reach, mobile:quality.mobile, sun:CAMPUS_KEY_LIGHT, sky:campusSky });

  // Cool sky fill with a warm low sun. Separate building faces through lighting,
  // without letting haze or color grading obscure equipment and route overlays.
  scene.add(new THREE.HemisphereLight(0x9cbde6, 0x26372f, 1.1));
  scene.add(new THREE.AmbientLight(0xa6b9d3, 0.3));
  const sun = new THREE.DirectionalLight(0xffdec2, 2.05);
  sun.position.set(-850, 800, 550); sun.target.position.set(-60, 0, -60);
  if (quality.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    const shadowK = Math.max(1, (F.fence.x1 + 610) / 1080);
    Object.assign(sun.shadow.camera, { left: -760 * shadowK, right: 760 * shadowK, top: 520 * shadowK, bottom: -520 * shadowK, near: 100, far: 3000 * shadowK });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
    // Draw the shadow map once per frame. The composer calls render() more than once a frame (the scene pass, and
    // the soft-focus depth pass), and a light left on autoUpdate redraws its whole caster list on every one of them:
    // the same map twice over. update() below re-arms it each frame, so it still follows the moving fleet.
    sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  }
  scene.add(sun, sun.target);
  // fill from the sun's opposite quarter (east/south), stronger than a token bounce so the shadow
  // side of anything actually has form; a second, cooler rim from due east specifically lifts the
  // generator and battery yards, whose own equipment faces away from the low sun on that side
  const fill = new THREE.DirectionalLight(0x9db4e6, 0.85); fill.position.set(600, 300, 800); scene.add(fill);
  const rim = new THREE.DirectionalLight(0x9fc4e6, 0.85); rim.position.set(950, 210, -40); rim.target.position.set(-60, 0, -60); scene.add(rim, rim.target);

  const flows = [], dataFlows = [], heatFlows = [];
  const moverGroups = [], plumeUpdates = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Wear near the camera on the equipment, the tanks, the small buildings and the concrete (campus-wear.js): a shader
  // finish on the materials that are there, no mesh of its own.
  const wear = campusWear({ mobile: quality.mobile });
  const architectureMaterials = campusMaterials({ mobile: quality.mobile, wear });
  // Roads and the gravel yards: the grain each had, and on a desktop stones and worn patches over it (campus-paving.js).
  const asphalt = pavingMaterial(MAT.asphalt.clone(), 'asphalt', { mobile: quality.mobile });
  const gravel = pavingMaterial(MAT.gravel.clone(), 'gravel', { mobile: quality.mobile });
  const S = new Builder();         // static, shadowed
  const N = new Builder();         // small parts, no shadow casting
  // a rounded box standing on y0, for equipment that should read as molded rather than milled
  const rslab = (B, w, h, d, mat, x, y0, z, ry = 0, r = 0.1) => rbox(B, w, h, d, mat, x, y0 + h / 2, z, { r, ry });

  // ---------- ground, roads, pads ----------
  // The meadow lies at 0.08 m and every pad's top at 0.19. Whatever stands beside a pad reaches down past the grass: things set
  // at 0.15 hung 7 cm over it, and from a crouch there was daylight under them (12/23/2026).
  const PAD_FOOT = 0.05, PAD = 0.14;
  // surrounding terrain: crop-field patchwork under the campus itself, so the graded pad reads
  // as carved out of real farmland rather than floating on a flat dark plate
  // The terrain plane and the feathered meadow over the compound, with the grass shader (campus-ground.js).
  const groundCover = campusGround(scene, { terrainMap: terrainTexture(), mobile: quality.mobile, lawns: quality.mobile ? null : campusLandscapePlan({ S: sZ }) });
  // the car park's stall lines are paint like the road's, and drawn with it
  const stalls = []; for (let x = -76; x <= 76; x += 3.2) for (const z of [150, 160, 180, 190]) stalls.push([0.12, 4.6, x, sZ(z)]);
  addCampusRoads(scene, roadPlan, asphalt, { stalls, mobile: quality.mobile });

  // perimeter fence: posts and top rail, and on a desktop the chain-link fabric between them (campus-fence.js)
  const fencing = campusFence(MAT.galv, { mobile: quality.mobile });
  const fence = (x0, z0, x1, z1) => {
    if (fencing.fabric) fencePanel(N, fencing.fabric, x0, z0, x1, z1);
    const len = Math.hypot(x1 - x0, z1 - z0);if(len<.01)return;const n = Math.max(1,Math.floor(len / 6));
    for (let i = 0; i <= n; i++) { const u = i / n; N.cyl(0.05, 2.4, MAT.galv, x0 + (x1 - x0) * u, 1.2, z0 + (z1 - z0) * u, 5); }
    N.strut([x0, 2.4, z0], [x1, 2.4, z1], 0.03, fencing.rail, 4);
    N.strut([x0, 1.2, z0], [x1, 1.2, z1], 0.02, fencing.rail, 4);
  };
  const FN = F.fence;
  fence(-610,FN.z0,FN.x1,FN.z0);
  if(extra){
    const en=XG.zNorth-25,es=XG.zSouth+25,ex=XG.avenueEast+25;
    const north=Math.min(FN.z0,en),south=Math.max(FN.z1,es);
    fence(FN.x1,FN.z0,FN.x1,north);fence(FN.x1,north,ex,north);fence(ex,north,ex,south);fence(ex,south,FN.x1,south);fence(FN.x1,south,FN.x1,FN.z1);
  }else fence(FN.x1,FN.z0,FN.x1,FN.z1);
  fence(FN.x1,FN.z1,-100,FN.z1);fence(-120,FN.z1,-610,FN.z1);fence(-610,FN.z1,-610,FN.z0);

  // ---------- transmission line from the west ----------
  const tower = new Builder();
  // suspension strings: the catalog's turned-profile polymer string (alternating sheds, end fittings), the same
  // one the substation dead-ends use, in place of the stacked-disc stand-in
  const tips = latticeTower(tower, 46, 9, authoredCampus ? { string: campusCatalogBuilder('SUB_STRING') } : {});
  const towerXs = [-640, -990, -1340, -1690, -2040, -2390, -2740];
  const towerZ = -150;
  scene.add(palette(tower).instance(towerXs.map(x => mtx(x, 0, towerZ, Math.PI / 2))));
  // conductors: tower tips rotated 90° (arms along z)
  const tipAt = (x, i) => [x + tips[i][2], tips[i][1], towerZ - tips[i][0]];
  const spans = [];
  for (let t = towerXs.length - 1; t > 0; t--) for (let i = 0; i < tips.length; i++) spans.push({ i, pts: catenary(tipAt(towerXs[t], i), tipAt(towerXs[t - 1], i), i >= 6 ? 7 : 10) });
  // each phase is a two-conductor bundle 0.45 m apart (the card's "bundled aluminum conductor"), held by
  // spacer-dampers about every 60 m; the top pair are the dark optical ground (shield) wires
  const bundle = (pts, dz) => pts.map(([x, y, z]) => [x, y, z + dz]);
  const phaseSpans = spans.filter(s => s.i < 6), shieldSpans = spans.filter(s => s.i >= 6);
  scene.add(wires(phaseSpans.flatMap(s => [bundle(s.pts, -0.225), bundle(s.pts, 0.225)]), 0x3a4048));
  scene.add(wires(shieldSpans.map(s => s.pts), 0x1b1d20));
  const spacers = new Map();                                     // per phase: the spacer-damper boxes its conductor runs through
  for (const s of phaseSpans) for (let k = 1; k < 6; k++) {
    const u = k / 6, p = s.pts[Math.round(u * (s.pts.length - 1))];
    N.box(0.08, 0.08, 0.5, MAT.alu, p[0], p[1], p[2]);
    if (!spacers.has(s.i)) spacers.set(s.i, []);
    spacers.get(s.i).push([p[0] - 1, p[1] - 0.6, p[2] - 0.4, p[0] + 1, p[1] + 0.6, p[2] + 0.4]);
  }
  // concrete pier caps under the four legs of every tower
  for (const x of towerXs) for (const dx of [-4.5, 4.5]) for (const dz of [-4.5, 4.5]) S.cyl(0.7, 0.6, MAT.concrete, x + dx, 0.3, towerZ + dz, 16);
  // last span into the dead-end gantries
  const gantryX = -548, gantryH = 20, circuitZ = [-178, -122];
  const phaseZ = [-6, 0, 6];
  const landing = [];
  for (let c = 0; c < 2; c++) for (let p = 0; p < 3; p++) {
    const tipIdx = [0, 2, 4][p] + (c === 0 ? 0 : 1); // side +1 / -1 on each level
    const a = tipAt(towerXs[0], tipIdx), b = [gantryX, gantryH - 1.5, circuitZ[c] + phaseZ[p]];
    landing.push({ c, p, pts: catenary(a, b, 5, 20) });
  }
  scene.add(wires(landing.flatMap(l => [bundle(l.pts, -0.225), bundle(l.pts, 0.225)]), 0x3a4048));
  // HV flow: one conductor per phase on the incoming line, all the way to the gantry
  for (let c = 0; c < 2; c++) for (let p = 0; p < 3; p++) {
    const tipIdx = [0, 2, 4][p] + (c === 0 ? 0 : 1);
    const path = [];
    for (let t = towerXs.length - 1; t > 0; t--) path.push(...catenary(tipAt(towerXs[t], tipIdx), tipAt(towerXs[t - 1], tipIdx), 10, 12).slice(0, -1));
    path.push(...landing[c * 3 + p].pts);
    flows.push(flow(path, 'hv', { count: 70, speed: 140, size: 0.8, trail: false, audit: { within: spacers.get(tipIdx) || [], why: 'the conductor runs through its spacer-damper clamps' } }));
  }

  // ---------- substation yard ----------
  S.slab(210, 0.36, 170, gravel, -462, 0.04, -150);
  fence(-567, -235, -357, -235); fence(-357, -235, -357, -65);
  fence(-357, -65, -439, -65); fence(-451, -65, -567, -65); fence(-567, -65, -567, -235);
  // The connected road plan meets the 12 m substation gate opening.
  // dead-end gantries: two tubular columns and a beam per circuit
  // Blender substation kit when the catalog is loaded: turned-profile insulators, dead-tank breakers with
  // six roof bushings, a center-break disconnect with arcing horns, arresters with grading rings, CVTs
  const yard = authoredCampus ? { SUB_STRING: [], SUB_ARRESTER: [], SUB_CVT: [], SUB_DISCONNECT: [], SUB_BREAKER: [], SUB_POST: [] } : null;
  for (const cz of circuitZ) {
    for (const dz of [-10, 10]) { S.cyl(0.45, gantryH, MAT.galv, gantryX, gantryH / 2, cz + dz, 10); S.slab(1.6, 0.6, 1.6, MAT.concrete, gantryX, 0, cz + dz); }
    S.cylZ(0.4, 21, MAT.galv, gantryX, gantryH, cz, 10);
    for (const pz of phaseZ) if (yard) yard.SUB_STRING.push(mtx(gantryX - 3.2, gantryH - 1.5, cz + pz)); else insulator(N, gantryX - 3.2, gantryH - 1.5, cz + pz, 3, 0.16, MAT.polymer, { axis: 'x', sheds: 10 });
  }
  // equipment per phase: disconnect → breaker → bus
  const busY = 10, busX = -470;
  const breakerAt = [];
  for (let c = 0; c < 2; c++) for (let p = 0; p < 3; p++) {
    const z = circuitZ[c] + phaseZ[p];
    // surge arrester and CVT near the gantry
    S.slab(0.6, 3, 0.6, MAT.galv, gantryX + 8, 0, z);
    S.slab(0.6, 3, 0.6, MAT.galv, gantryX + 13, 0, z);
    // disconnect switch: two posts and a blade
    S.slab(0.5, 4, 3.8, MAT.galv, gantryX + 21, 0, z);
    if (yard) { yard.SUB_ARRESTER.push(mtx(gantryX + 8, 3, z)); yard.SUB_CVT.push(mtx(gantryX + 13, 3, z)); yard.SUB_DISCONNECT.push(mtx(gantryX + 21, 4, z)); }
    else {
    insulator(N, gantryX + 8, 3, z, 3.6, 0.22, MAT.porcelain); insulator(N, gantryX + 13, 3, z, 4.2, 0.26, MAT.porcelain);
    insulator(N, gantryX + 21, 4, z - 1.5, 2.8, 0.2); insulator(N, gantryX + 21, 4, z + 1.5, 2.8, 0.2);
    N.cylZ(0.07, 3.2, MAT.alu, gantryX + 21, 7, z, 8);
    }
    breakerAt.push([gantryX + 34, z]);
  }
  // dead-tank SF6 breakers (three-phase units, one per circuit per side of the ring)
  const breakerZ = [-190, -170, -150, -130, -110, -90];
  breakerZ.forEach((z, i) => {
    const x = gantryX + 36;
    if (yard) { yard.SUB_BREAKER.push(mtx(x, 0, z)); return; }
    S.slab(4.5, 2.2, 4.2, MAT.galv, x, 0, z);
    for (const dz of [-1.4, 0, 1.4]) {
      S.cylX(0.55, 3.4, MAT.ansi61, x, 3.0, z + dz, 16);
      insulator(N, x - 1.2, 3.4, z + dz, 3.0, 0.2, MAT.polymer); insulator(N, x + 1.2, 3.4, z + dz, 3.0, 0.2, MAT.polymer);
    }
    S.slab(1.4, 1.8, 1, MAT.ansi61, x + 3.2, 0, z + 1.5); // operating cabinet
  });
  // tubular HV bus on post insulators
  for (const dx of [-2.5, 0, 2.5]) {
    N.cylZ(0.12, 150, MAT.alu, busX + dx, busY, -150, 10);
    for (let z = -222; z <= -78; z += 12) { S.slab(0.5, 5.5, 0.5, MAT.galv, busX + dx, 0, z); if (yard) yard.SUB_POST.push(mtx(busX + dx, 5.5, z)); else insulator(N, busX + dx, 5.5, z, 4.3, 0.2); }
  }
  if (yard) for (const [name, mx] of Object.entries(yard)) scene.add(campusCatalogInstances(name, mx, { cast: true }));
  // lightning masts
  [[-560, -230], [-560, -70], [-465, -230], [-465, -70], [-365, -230], [-365, -70]].forEach(([x, z]) => {
    S.strut([x, 0, z], [x, 34, z], 0.35, MAT.galv, 8); N.strut([x, 34, z], [x, 40, z], 0.08, MAT.galv, 6);
  });
  // control house
  // (Blender prefab-building kit when the catalog is loaded: ribbed panels, doors, landings, wall-pack HVAC)
  if (authoredCampus) scene.add(campusCatalogInstances('CTRL_HOUSE', [mtx(-525, 0.4, -82, Math.PI / 2)], { cast: true }));
  else {
  S.slab(22, 5, 10, MAT.beige, -525, 0, -82); S.slab(23, 0.5, 11, MAT.roof, -525, 5, -82);
  for (let i = 0; i < 3; i++) N.slab(1.4, 0.8, 0.4, MAT.darkSteel, -532 + i * 7, 5.5, -82);
  }

  // main power transformers ×3 with radiators, conservator, bushings, fire walls
  // main transformers: the card's count up to the three the yard has room for (10/30/2026 hardware audit: a 10 MW campus
  // takes two, and two are drawn, one to each e-house, the middle one under the level's pin)
  const mptX = -418, mptZ = Y.transformersDrawn >= 3 ? [-195, -150, -105] : [-150, -105];
  if(hasCampusTransformer())scene.add(campusTransformerInstances(mptZ.map(z=>mtx(mptX,0,z))));
  mptZ.forEach(z => {
    S.slab(14, 0.55, 16, MAT.concreteDark, mptX, 0, z);           // oil containment, curb above the gravel
    if(!hasCampusTransformer()) {
    rslab(S, 6, 6, 9.5, MAT.xfmr, mptX, 0.8, z, 0, 0.05);           // main tank
    S.slab(6.4, 0.5, 9.9, MAT.xfmr, mptX, 6.8, z);                  // cover
    S.slab(6.8, 0.8, 10.2, MAT.darkSteel, mptX, 0.4, z);            // skid
    for (const side of [-1, 1]) {                                    // radiator banks on the long faces
      for (let r = 0; r < 4; r++) {
        const rz = z + side * (5.6 + r * 0.0), rx0 = mptX - 2.4;
        for (let f = 0; f < 10; f++) N.slab(0.06, 4.6, 1.3, MAT.xfmr, rx0 + f * 0.52, 1.2, rz + side * 0.9);
        N.cylX(0.14, 5.3, MAT.xfmr, mptX, 5.9, rz + side * 0.9, 8); N.cylX(0.14, 5.3, MAT.xfmr, mptX, 1.2, rz + side * 0.9, 8);
      }
      for (let f = 0; f < 3; f++) N.cylZ(0.75, 0.3, MAT.fan, mptX - 1.8 + f * 1.8, 0.95, z + side * 7.25, 16);
    }
    S.cylZ(0.9, 7, MAT.xfmr, mptX + 1.5, 9.4, z, 20);              // conservator
    N.strut([mptX + 1.5, 7.3, z - 2.5], [mptX + 1.5, 8.6, z - 2.5], 0.12, MAT.xfmr); N.strut([mptX + 1.5, 7.3, z + 2.5], [mptX + 1.5, 8.6, z + 2.5], 0.12, MAT.xfmr);
    }
    // bushings: authored in the Blender transformer (shed profiles, corona rings, arresters) at these same terminals
    if (!hasCampusTransformer()) {
    for (const dz of [-2.6, 0, 2.6]) insulator(N, mptX - 2.2, 7.3, z + dz, 5.2, 0.3, MAT.porcelain);   // HV bushings
    insulator(N, mptX - 2.2, 7.3, z + 4, 2.4, 0.18, MAT.porcelain);                                      // neutral
    for (const dz of [-2, 0, 2]) insulator(N, mptX + 2.6, 7.3, z + dz, 1.8, 0.22, MAT.porcelain);      // 34.5 kV bushings
    }
    if(!hasCampusTransformer()) S.slab(1.2, 2, 0.9, MAT.ansi61, mptX + 3.5, 0.8, z + 3.8);    // control cabinet
  });
  // Fire walls between the transformers: precast barriers of the usual kind (12/04/2026, after the Unreal build's; each
  // was one plain 16 x 11 x 0.6 m slab, a third of the frame in the transformer close-up). Galvanized H-columns at the
  // ends and the thirds on base plates, seven 1.5 m precast panels a bay with open joints, a plinth and a coping.
  // Representative: no vendor drawing.
  [-172.5, -127.5].forEach(z => {
    S.slab(16.5, 0.4, 0.9, MAT.concreteDark, mptX, 0, z);
    const cols = [-8, -8 / 3, 8 / 3, 8];
    for (const dx of cols) {
      for (const s of [-1, 1]) S.slab(0.3, 10.7, 0.03, MAT.galv, mptX + dx, 0.4, z + s * 0.165);     // flanges
      S.slab(0.02, 10.7, 0.3, MAT.galv, mptX + dx, 0.4, z);                                        // web
      N.box(0.5, 0.03, 0.55, MAT.galv, mptX + dx, 0.415, z);                                        // base plate
    }
    for (let b = 0; b < 3; b++) for (let k = 0; k < 7; k++) S.slab(16 / 3 - 0.06, 1.46, 0.2, MAT.concrete, mptX + (cols[b] + cols[b + 1]) / 2, 0.42 + k * 1.5, z);
    S.slab(15.7, 10.5, 0.1, MAT.concreteDark, mptX, 0.4, z);                                        // the panels' tongue: the joints are recesses, not gaps
    S.slab(16.4, 0.12, 0.5, MAT.concrete, mptX, 10.92, z);
  });
  // 34.5 kV switchgear e-houses
  if (authoredCampus) scene.add(campusCatalogInstances('EHOUSE', [[-378, -178], [-378, -122]].map(([x, z]) => mtx(x, 0.4, z)), { cast: true }));
  else [[-378, -178], [-378, -122]].forEach(([x, z]) => {
    rslab(S, 8, 4.2, 34, MAT.white, x, 0.4, z, 0, 0.03); S.slab(8.4, 0.4, 34.4, MAT.roof, x, 4.6, z);
    for (let i = 0; i < 4; i++) N.slab(0.9, 0.9, 2.2, MAT.darkSteel, x + 4.3, 3.2, z - 12 + i * 8);
    for (let i = 0; i < 6; i++) N.slab(0.05, 2.1, 1, MAT.darkSteel, x - 4.02, 0.4, z - 14 + i * 5.6);
  });
  // overhead bus bits from gantries into the breakers and out to the transformers (visual)
  for (let c = 0; c < 2; c++) for (let p = 0; p < 3; p++) {
    const z = circuitZ[c] + phaseZ[p];
    N.strut([gantryX, gantryH - 1.5, z], [gantryX + 21, 7, z], 0.05, MAT.alu, 4);
    N.strut([gantryX + 21, 7, z], [gantryX + 36, 6.4, breakerZ[c * 3 + p]], 0.05, MAT.alu, 4);
  }
  mptZ.forEach(z => { for (const dz of [-2.6, 0, 2.6]) N.strut([busX + 2.5, busY, z + dz], [mptX - 2.2, 12.5, z + dz], 0.05, MAT.alu, 4); });

  // HV flows inside the yard
  for (let c = 0; c < 2; c++) for (let p = 0; p < 3; p++) {
    const z = circuitZ[c] + phaseZ[p], bz = breakerZ[c * 3 + p];
    flows.push(flow([[gantryX, gantryH - 1.5, z], [gantryX + 21, 7, z], [gantryX + 36, 6.4, bz], [busX, busY, bz]], 'hv',
      { count: 6, speed: 40, size: 0.35, trailR: 0.08, audit: { through: /#b8bfc6/, why: 'inside the overhead aluminium bus struts drawn on the same line' } }));
  }
  flows.push(flow([[busX, busY + 0.3, -222], [busX, busY + 0.3, -78]], 'hv', { count: 26, speed: 30, size: 0.35, trailR: 0.08 }));
  mptZ.forEach(z => flows.push(flow([[busX, busY, z], [mptX - 2.2, 12.5, z]], 'hv', { count: 5, speed: 20, size: 0.35, trailR: 0.08 })));

  // ---------- 34.5 kV duct bank to the halls ----------
  const uY = 0.9;
  mptZ.forEach(z => flows.push(flow([[mptX + 2.6, 9, z], [-382, 5, z], [-382, 5, z > -150 ? -122 : -178]], 'mv', { count: 5, speed: 18, size: 0.4, trailR: 0.1 })));
  // Hall A's feeders run straight east from the yard to its unit-substation line (z -112), the shortest practical
  // route; they used to dip south to the spine road and double back north 50 m. Hall B's run under the spine road
  // and south along x -40 to its own line (z 3). Both start a metre off the yard fence's post line.
  // The A side's feeders run along the face of each hall toward the spine road, 1 m beyond its unit-substation rows; the B
  // side's (2N, 10/31/2026 audit row C10) leave the same e-houses on their own duct banks to the rows on the far faces:
  // north of hall A, and south of hall B round the west side of the battery yard.
  const fA = hallA.z1 + usub.band, fB = hallB.z0 - usub.band, fAB = hallA.z0 - usub.band, fBB = hallB.z1 + usub.band;
  const laterHalls = nHalls > 1 || extra > 0;
  const trunk = [[-374, uY, -151], [-340, uY, -151], [-340, uY, -62], ...(laterHalls ? [[-40, uY, -62]] : [])];
  const feederA = [[-374, uY, -151], [-340, uY, -151], [-340, uY, fA], [hallX1 - 5, uY, fA]];
  flows.push(flow(feederA, 'mv', { count: 52, speed: 60, size: 1.05, trailR: 0.38 }));
  // the spine-road trunk also carries the battery yard's tie, which joins it at x -340, and the expansion halls' feed.
  // With one hall it stops at the tie: it used to run on under the road and end where no hall is (12/24/2026). Same
  // spacing between pulses either way.
  flows.push(flow(trunk, 'mv', { count: laterHalls ? 40 : 12, speed: 60, size: 0.9, trailR: 0.35 }));
  if (nHalls > 1) flows.push(flow([[-40, uY, -62], [-40, uY, fB], [hallX1 - 5, uY, fB]], 'mv', { count: 30, speed: 55, size: 1.2, trailR: 0.4 }));
  const feederAB = [[-374, uY, -170], [-346, uY, -170], [-346, uY, fAB], [hallX1 - 5, uY, fAB]];
  const feederBB = [[-374, uY, -130], [-350, uY, -130], [-350, uY, fBB], [hallX1 - 5, uY, fBB]];
  for (const path of [feederAB, ...(nHalls > 1 ? [feederBB] : [])]) flows.push(flow(path, 'mv', { count: 44, speed: 55, size: 1.0, trailR: 0.36 }));
  scene.userData.campusFeeders = { source: [-374, -150], halls: [feederA, ...(nHalls > 1 ? [[...trunk, [-40, uY, fB], [hallX1 - 5, uY, fB]]] : [])].map(p => p.map(([x, , z]) => [x, z])),
    unitSubLines: [[fA, hallA], ...(nHalls > 1 ? [[fB, hallB]] : [])].map(([z, h]) => ({ z, x0: hallX0 + 8, hall: h })),
    bSide: [feederAB, ...(nHalls > 1 ? [feederBB] : [])].map(p => p.map(([x, , z]) => [x, z])), redundancy: '2N', representative: true };
  // duct bank manholes along the routes
  [[-340, -130], [-250, fA], [-150, fA], [-340, -90], [-250, -62], [-150, -62], [-40, -62], [-40, fB - 18], [-346, fAB + 30], [-150, fAB]].forEach(([x, z]) => N.cyl(0.9, 0.42, MAT.concrete, x, 0.24, z, 16));

  // ---------- data halls ----------
  const facade = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#aab4bb'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = x % 64 === 0 ? '#7e8b96' : '#9aa5af'; g.fillRect(x, 0, 2, h); }
    g.fillStyle = '#7f8d97';
    for (const y of [91, 171]) g.fillRect(0, y, w, 1.3); // panel joints, not floor slabs
    g.fillStyle = '#50565d'; g.fillRect(0, 26, w, 34);                                // louver band
    for (let y = 28; y < 60; y += 4) { g.fillStyle = '#3c4148'; g.fillRect(0, y, w, 1.5); }
    g.fillStyle = '#2d3238'; for (let x = 60; x < w; x += 250) g.fillRect(x, h - 58, 34, 58);   // doors
    g.fillStyle = '#6d747b'; g.fillRect(0, h - 6, w, 6);
  }, { repeat: [6.5, 1] });
  // Approximate facade uplighting, inspired by the site's hero illustration.
  // A material light wash avoids dozens of runtime lights; it is not a photometric simulation.
  const uplightMap = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let x = 40; x < w; x += 128) {
      const glow = g.createRadialGradient(x, h - 8, 0, x, h - 8, 145);
      glow.addColorStop(0, '#ffe2aa'); glow.addColorStop(0.25, '#aa7944'); glow.addColorStop(0.7, '#211508'); glow.addColorStop(1, '#000');
      g.fillStyle = glow; g.fillRect(x - 128, h - 154, 256, 154);
    }
  }, { repeat: [6.5, 1] });
  const facadeEnd = facade.clone(); facadeEnd.repeat.set(2.25, 1); facadeEnd.needsUpdate = true;
  const uplightEnd = uplightMap.clone(); uplightEnd.repeat.set(2.25, 1); uplightEnd.needsUpdate = true;
  const wallMat = new THREE.MeshStandardMaterial({ map: facade, roughness: 0.5, metalness: 0.18, emissiveMap: uplightMap, emissive: 0xffcf8e, emissiveIntensity: 1.25 });
  const wallEnd = new THREE.MeshStandardMaterial({ map: facadeEnd, roughness: 0.5, metalness: 0.18, emissiveMap: uplightEnd, emissive: 0xffcf8e, emissiveIntensity: 1.25 });
  surfaceDetail(wallMat, { meters: 6, amount: .06, roughness: .13 });
  surfaceDetail(wallEnd, { meters: 6, amount: .06, roughness: .13 });
  const officeTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#16202b'; g.fillRect(0, 0, w, h);
    // Three broad office levels aligned to the exterior floor bands, with grouped
    // lit rooms. A dense random window grid made this 16 m wing look many stories tall.
    const bay = w / 17, floor = h / 3;
    for (let row = 0; row < 3; row++) for (let col = 0; col < 17; col++) {
      const lit = (Math.floor(col / 3) + row * 2) % 5 < 2;
      g.fillStyle = lit ? '#c9b28c' : '#243b4b';
      g.fillRect(col * bay + 2, row * floor + 7, bay - 4, floor - 17);
      g.fillStyle = '#121e2a'; g.fillRect(col * bay + bay / 2, row * floor + 7, 1.2, floor - 17);
    }
  });
  const officeMat = new THREE.MeshPhysicalMaterial({ color: 0x182733, roughness: 0.19, metalness: 0.4, clearcoat: .8, clearcoatRoughness: .12, envMapIntensity: 1.3, emissive: 0xffffff, emissiveMap: officeTex, emissiveIntensity: 0.32 });
  const officeShort = officeMat.clone();
  officeShort.emissiveMap = officeTex.clone(); officeShort.emissiveMap.repeat.x = 28 / 60;

  const coolerUnit = new Builder();
  coolerUnit.slab(11.6, 0.3, 2.3, MAT.darkSteel, 0, 0, 0);
  for (const dz of [-0.95, 0.95]) coolerUnit.box(11.6, 1.8, 0.12, MAT.steel, 0, 1.2, dz, 0, dz > 0 ? 0.35 : -0.35); // V coils
  coolerUnit.slab(11.6, 0.2, 2.4, MAT.galv, 0, 2.1, 0);
  // the fan cap sat only 0.01 above the housing ring's own flat top, which the reparenting bug had
  // hidden (the fan mesh never rendered at all); raised clear of it now that both actually draw
  for (let i = 0; i < 6; i++) { coolerUnit.cyl(0.9, 0.35, MAT.galv, -4.9 + i * 1.96, 2.45, 0, 20); coolerUnit.cyl(0.8, 0.36, MAT.fan, -4.9 + i * 1.96, 2.52, 0, 20); }
  for (const x of [-5.6, 5.6]) for (const z of [-1, 1]) coolerUnit.slab(0.15, 0.4, 0.15, MAT.galv, x, -0.4, z);

  const coolerMx = [];
  const unitSub = new Builder();
  unitSub.slab(4, 0.3, 4, MAT.concrete, 0, 0, 0);
  unitSub.slab(2.3, 2.1, 1.9, MAT.ansi61, 0, 0.3, -0.3);
  for (let f = 0; f < 8; f++) unitSub.slab(0.05, 1.4, 0.6, MAT.ansi61, -1 + f * 0.28, 0.6, 0.95);
  unitSub.slab(0.8, 0.6, 0.6, MAT.darkSteel, 0.6, 2.4, -0.3);
  const unitSubMx = [];
  const hallCentersZ = [];
  let opsAnt;

  const hallList = [hallA, hallB].slice(0, nHalls);
  // Roof plant drawn at the campus's own counts (10/31/2026): each detailed hall carries its share of the dry coolers (warm
  // water), in rows 16 m apart across the roof, as many rows as the share needs and the roof holds; a two-story building
  // has half the roof per MW, so part of its share stands in ground yards that are not drawn (the card says how many).
  const coolerStep = 13.5, coolerPerRow = Math.floor((hallLen - 18) / coolerStep) + 1;
  const coolerShare = warm ? Math.ceil(L.dryCoolers / Math.max(1, model.halls)) : 0;
  const coolerPitch = 16, coolerRowsMax = Math.floor((hallDepth - 44) / coolerPitch) + 1, coolerRows = warm ? Math.max(1, Math.min(coolerRowsMax, Math.ceil(coolerShare / coolerPerRow))) : 0;
  const coolerRowZ = h => Array.from({ length: coolerRows }, (_, r) => h.z0 + (hallDepth - (coolerRows - 1) * coolerPitch) / 2 + r * coolerPitch);
  const fanRows = Math.max(2, Math.round(hallDepth / 45)), fanRowZ = h => Array.from({ length: fanRows }, (_, r) => h.z0 + hallDepth * (r + 1) / (fanRows + 1));
  scene.userData.campusRoof = { coolersPerHall: coolerShare, coolersDrawnPerHall: coolerRows * coolerPerRow, coolerRows, fanRows, height: hallH, stories: F.stories };
  // where pipes from the plant and the towers cross the B row north of hall A, the row leaves a gap
  const rowGaps = [...(warm ? [] : [F.plantX - 10, F.plantX + 10]), ...(warm && F.towerRows.length ? [36, 40] : [])];
  hallList.forEach((h, hi) => {
    const cz = (h.z0 + h.z1) / 2, cx = (hallX0 + hallX1) / 2, W = hallX1 - hallX0, D = h.z1 - h.z0, H = hallH;
    hallCentersZ.push(cz);
    S.slab(W + 42, PAD, D + 28, architectureMaterials.paving, cx - 10, PAD_FOOT, cz);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [wallEnd, wallEnd, architectureMaterials.roof, MAT.roof, wallMat, wallMat]);
    shell.name = `Campus hall ${hi + 1}`;
    shell.position.set(cx, H / 2 + 0.15, cz); shell.castShadow = shell.receiveShadow = true; if (!authoredCampus) scene.add(shell); else { shell.geometry.dispose(); }
    // parapet and roof equipment
    if (!authoredCampus) { S.slab(W, 1.4, 0.4, MAT.wall, cx, H, h.z0 + 0.2); S.slab(W, 1.4, 0.4, MAT.wall, cx, H, h.z1 - 0.2);
    S.slab(0.4, 1.4, D, MAT.wall, hallX0 + 0.2, H, cz); S.slab(0.4, 1.4, D, MAT.wall, hallX1 - 0.2, H, cz);
    if (F.stories > 1) for (const z of [h.z0 - 0.25, h.z1 + 0.25]) S.slab(W, 0.6, 0.5, MAT.wall, cx, H / 2 - 0.3, z); }   // the second floor's line
    if (warm) {
      const rowZ = coolerRowZ(h);
      for (const z of rowZ) for (let i = 0; i < coolerPerRow; i++) coolerMx.push(mtx(hallX0 + 12 + i * coolerStep, H + 0.6, z));
      // roof walkways and pipe racks to the coolers
      // A closed two-pipe roof loop: hot feed and cooled return have
      // separate headers, roof penetrations and branch connections to each unit.
      const hotX=hallX0+10,coolX=hallX0+11.5,roofHeaderEnd=hallX0+13+(coolerPerRow-1)*coolerStep;
      const pz0=rowZ[0]+2.2,pzN=rowZ[rowZ.length-1]+2.2;
      for(const [x,dz,dy]of [[hotX,0,0],[coolX,.9,.8]]){
        N.cyl(.35,1.6+dy,MAT.pipeInsul,x,H+.4+dy/2,pz0+dz,10);
        if(pzN>pz0)N.cylZ(.35,pzN-pz0,MAT.pipeInsul,x,H+1.2+dy,(pz0+pzN)/2+dz,10);
      }
      for(const z of rowZ){
        const pz=z+2.2;
        for(const [dz,x0,dy]of [[0,hotX,0],[.9,coolX,.8]])N.cylX(.35,roofHeaderEnd-x0,MAT.pipeInsul,(roofHeaderEnd+x0)/2,H+1.2+dy,pz+dz,10);
        for(let i=0;i<coolerPerRow;i++){
          const ux=hallX0+12+i*coolerStep;
          for(const [dx,dz,dy]of [[-1,0,0],[1,.9,.8]]){
            N.strut([ux+dx,H+1.2+dy,pz+dz],[ux+dx,H+1.2+dy,pz-1.2],.16,MAT.pipeInsul,8);
            if(dy)N.strut([ux+dx,H+1.2+dy,pz-1.2],[ux+dx,H+1.2,pz-1.2],.16,MAT.pipeInsul,8);
          }
        }
      }
    } else {
      // chilled-water halls: only exhaust fans and air intakes on the roof
      for (let i = 0; i < Math.floor((W - 30) / 27) + 1; i++) for (const z of fanRowZ(h)) { S.cyl(1.4, 1.6, MAT.galv, hallX0 + 20 + i * 27, H + 0.8, z, 16); N.cyl(1.2, 0.1, MAT.fan, hallX0 + 20 + i * 27, H + 1.65, z, 16); }
    }
    // stairs/elevator core
    S.slab(8, 5, 8, MAT.wall, hallX0 + 5, H, cz);
    // unit substations, 2N: the A row(s) on the face toward the spine road, the B row(s) on the far face (campus-layout.js
    // unitSubPlan), as many as the hall's share of the campus count, up to three rows deep
    for (const [face, sgn, side] of [[hi === 0 ? h.z1 : h.z0, hi === 0 ? 1 : -1, 'A'], [hi === 0 ? h.z0 : h.z1, hi === 0 ? -1 : 1, 'B']]) {
      let left = usub.drawnPerFace;
      for (let r = 0; r < usub.rows && left > 0; r++) for (let i = 0; i < usub.perRow && left > 0; i++, left--) {
        const x = hallX0 + 8 + i * usub.pitch;
        if (side === 'B' && hi === 0 && rowGaps.some(g => Math.abs(g - x) < 3.2)) continue;
        unitSubMx.push(mtx(x, 0.15, face + sgn * (10 + r * 7), sgn > 0 ? 0 : Math.PI));
      }
    }
    // MV taps from the feeder to each unit sub
    // office block at the west end
    const office = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 60), [officeMat, officeMat, MAT.roof, MAT.roof, officeShort, officeShort]);
    office.position.set(hallX0 - 14, 8.15, cz); office.castShadow = office.receiveShadow = true; if (!authoredCampus) scene.add(office); else office.geometry.dispose();
    if (!authoredCampus) S.slab(29, 0.6, 61, MAT.roof, hallX0 - 14, 16.15, cz);
    if(hi===0){
      const antX=hallX0-6,antZ=cz+20,roofY=authoredCampus?19.4:16.45;
      N.cyl(.06,4,MAT.galv,antX,roofY+2,antZ,8);
      N.cylX(.5,.12,MAT.darkSteel,antX,roofY+3.1,antZ,16);
      N.add(new THREE.SphereGeometry(.09,10,8),glowMat('#ff5a5a',1.6),antX,roofY+4.05,antZ);
      opsAnt={x:antX,z:antZ,roofY};
    }
    // loading dock on the east end, with a stair down from the platform for the personnel door
    for (let i = 0; i < 4; i++) N.slab(0.3, 4.5, 3.6, MAT.darkSteel, hallX1 + 0.2, 0.15, cz - 20 + i * 5);
    S.slab(8, 0.6, 26, MAT.concrete, hallX1 + 4, 0.15, cz - 12);
    for (let k = 0; k < 3; k++) rslab(N, 1.6, 0.25, 0.55, MAT.concrete, hallX1 + 8.3 + k * 0.55, 0.5 - k * 0.25, cz - 12, 0, 0.2);
    N.strut([hallX1 + 8, 0.2, cz - 12.9], [hallX1 + 8, 1, cz - 12.9], 0.035, MAT.galv, 6);
    N.strut([hallX1 + 8, 0.2, cz - 11.1], [hallX1 + 8, 1, cz - 11.1], 0.035, MAT.galv, 6);
  });
  scene.add(authoredCampus ? campusCatalogInstances('COOLER',coolerMx,{cast:true}) : coolerUnit.instance(coolerMx, { cast: true }));
  // the coolers' fans turn: six per unit, just above each fan ring
  const fanItems = [], fp = new THREE.Vector3();
  coolerMx.forEach(mx => { for (let i = 0; i < 6; i++) { fp.set(-4.9 + i * 1.96, 2.67, 0).applyMatrix4(mx); fanItems.push({ p: fp.toArray(), axis: 'y', r: 0.74 }); } });
  // heat: warm water up to the cooler rows, plumes of warm air above them
  // Watts per carrier (src/heat.js): every hall rejects an even share of the IT load; chillers add about a sixth to
  // what they move (the chiller card's figure), so the condenser water and the towers or chiller fans carry 7/6 of
  // it; on a warm-water campus the towers only trim the hottest afternoons, drawn at a fifth of the load. The roof
  // coolers drawn on the detailed halls stand for every hall's (the extra halls are envelopes without heat streams).
  const itW = model.IT_MW * 1e6, hallW = itW / Math.max(1, model.halls), rejectW = warm ? itW : itW * 7 / 6;
  const towerW = warm ? itW * 0.2 : rejectW, plantW = hallW * nHalls, roofW = itW / nHalls;
  if (warm) hallList.forEach((h, hi) => {
    const Hh = hallH, rowZ = coolerRowZ(h), pz0 = rowZ[0] + 2.2, roofHeaderEnd = hallX0 + 13 + (coolerPerRow - 1) * coolerStep;
    rowZ.forEach((z, r) => {
      const pz = z + 2.2;
      heatFlows.push(tagHeat(flow([[hallX0 + 10, Hh + .4, pz0], [hallX0 + 10, Hh + 1.2, pz0], ...(r?[[hallX0+10,Hh+1.2,pz]]:[]), [roofHeaderEnd, Hh + 1.2, pz]], 'warm', { count: 30, speed: 30, size: 0.8, k: 2.4, trailR: 0.3, trailK: 0.4 }), `hall-${hi}-roof-water`, roofW, 'carrier'));
      heatFlows.push(tagHeat(flow([[roofHeaderEnd,Hh+2,pz+.9],[hallX0+11.5,Hh+2,pz+.9],...(r?[[hallX0+11.5,Hh+2,pz0+.9]]:[]),[hallX0+11.5,Hh+.4,pz0+.9]],'cool',{count:22,speed:25,size:.65,k:2,trailR:.22}), `hall-${hi}-roof-water`, roofW, 'carrier'));
      for (let i = 0; i < coolerPerRow; i += rowZ.length > 3 ? 3 : 2) {
        const x = hallX0 + 12 + i * coolerStep;
        heatFlows.push(tagHeat(flow([[x, Hh + 3.5, z], [x + 3, Hh + 22, z - 2], [x + 8, Hh + 50, z - 6]], 'air', { count: 5, speed: 7, size: 2.4, k: 2.0, opacity: 0.6, trail: false }), `hall-${hi}-dry-cooler-air`, roofW, 'carrier'));
      }
    });
  });
  const towerRows = F.towerRows;
  // Hall B's chilled-water pair from the plant's west wall (plan, meters): supply inside, return outside, offset 4 m,
  // on sleepers at 2.2 m. Kept west of hall A's office block (x -58) and east of the staffed-entrance road (x -110); it
  // crosses the main spine road (z -62..-48) on a pipe bridge at 6.5 m, clear of trucks, not at sleeper height.
  const PIPE_BRIDGE = { z0: -70, z1: -40, y: 6.5 };
  function chilledToHallB(x0, { x0R = x0, from = null } = {}) {
    const leg = x => [[x, 2.2, PIPE_BRIDGE.z0], [x, PIPE_BRIDGE.y, PIPE_BRIDGE.z0], [x, PIPE_BRIDGE.y, PIPE_BRIDGE.z1], [x, 2.2, PIPE_BRIDGE.z1]];
    // from: the z of a source south face (the trim towers) the pair first runs from, straight to the corridor
    const supply = [...(from ? [[x0, 2.2, from]] : []), [x0, 2.2, nZ(-243)], [-73, 2.2, nZ(-243)], ...leg(-73), [-73, 2.2, 10], [-25, 2.2, 10], [-25, 2.2, hallB.z0]];
    const ret = [...(from ? [[x0R, 2.2, from]] : []), [x0R, 2.2, nZ(-247)], [-77, 2.2, nZ(-247)], ...leg(-77), [-77, 2.2, 12.5], [-28, 2.2, 12.5], [-28, 2.2, hallB.z0]];
    return { supply, ret, bridge: PIPE_BRIDGE };
  }
  // Warm-water campuses: the evaporative towers trim the hottest afternoons, so they must reach the halls they serve.
  // A short pair runs from the tower row's south face straight into hall A's north wall, and hall B's pair leaves
  // the tower row further west and takes the same corridor and pipe bridge as the chilled-water pair (as drawn).
  const TRIM = { z: nZ(-269.5), hallA: { s: 40, r: 36 }, hallB: { s: 22, r: 19 } };
  const trimToHallA = () => ({ supply: [[TRIM.hallA.s, 2.2, TRIM.z], [TRIM.hallA.s, 2.2, hallA.z0]], ret: [[TRIM.hallA.r, 2.2, TRIM.z], [TRIM.hallA.r, 2.2, hallA.z0]] });
  const trimToHallB = () => chilledToHallB(TRIM.hallB.s, { x0R: TRIM.hallB.r, from: TRIM.z });
  function drawCorridorPair({ supply, ret }) {
    for (const [path, mat] of [[supply, MAT.pipeBlue], [ret, MAT.pipeRed]]) for (let i = 1; i < path.length; i++) N.strut(path[i - 1], path[i], 0.6, mat, 12);
    for (let z = nZ(-235); z < 4; z += 12) if (z < PIPE_BRIDGE.z0 - 1 || z > PIPE_BRIDGE.z1 + 1) S.slab(6.5, 1.6, 0.6, MAT.concrete, -75, PAD_FOOT, z);   // sleepers
    // pipe-bridge portals either side of the road: two steel legs and a crossbeam under the pair
    for (const z of [PIPE_BRIDGE.z0 + 3, PIPE_BRIDGE.z1 - 3]) {
      for (const x of [-79.5, -70.5]) N.slab(0.4, PIPE_BRIDGE.y - 0.35, 0.4, MAT.darkSteel, x, PAD_FOOT, z);
      N.box(9.4, 0.4, 0.4, MAT.darkSteel, -75, PIPE_BRIDGE.y - 0.8, z);
    }
  }
  const plantX = F.plantX, plantLen = F.plantLen, plantFans = Math.max(6, Math.round((plantLen - 12) / 9.5) + 1);
  towerRows.forEach(tz => { for (let i = 0; i < F.towerCells; i++) { const x = 15 + i * 12; heatFlows.push(tagHeat(flow([[x, 11.5, tz], [x + 2, 35, tz - 3], [x + 6, 65, tz - 9]], 'vapor', { count: warm ? 5 : 7, speed: 6, size: 2.4, k: 1.2, opacity: warm ? 0.4 : 0.55, trail: false }), 'towers', towerW, 'carrier')); } });
  if (!warm) {
    // chiller plant between hall A and the towers: warm return in, cold supply back, heat on to the towers
    // each hall has its own supply/return pair from the plant: hall A's short pair straight south, hall B's along
    // the west service corridor (campusChilledToHallB below), so each pair carries its own hall's heat
    heatFlows.push(tagHeat(flow([[plantX - 10, 2.2, hallA.z0], [plantX - 10, 2.2, nZ(-236)]], 'warm', { count: 14, speed: 10, size: 0.8, k: 2.4, trailR: 0.3 }), 'chilled-water', hallW, 'carrier'));
    heatFlows.push(tagHeat(flow([[plantX + 10, 2.2, nZ(-236)], [plantX + 10, 2.2, hallA.z0]], 'cool', { count: 14, speed: 10, size: 0.8, k: 2.4, trailR: 0.3 }), 'chilled-water', hallW, 'carrier'));
    if (nHalls > 1) {
      const pair = chilledToHallB(plantX - 30);
      heatFlows.push(tagHeat(flow(pair.supply, 'cool', { count: 40, speed: 14, size: 0.8, k: 2.4, trailR: 0.3 }), 'chilled-water-hall-b', hallW, 'carrier'));
      heatFlows.push(tagHeat(flow([...pair.ret].reverse(), 'warm', { count: 40, speed: 14, size: 0.8, k: 2.4, trailR: 0.3 }), 'chilled-water-hall-b', hallW, 'carrier'));
      scene.userData.campusChilledWater = { hallB: pair, representative: true };
    }
    if (towerRows.length) heatFlows.push(tagHeat(flow([[plantX - 20, 2.2, nZ(-254)], [plantX - 20, 2.2, nZ(-262)], [15, 2.2, nZ(-262)], [15, 2.2, nZ(-275)], [15, 9, nZ(-275)]], 'warm', { count: 18, speed: 14, size: 0.8, k: 2.4, trailR: 0.3 }), 'condenser-water', rejectW, 'carrier'));
    // air-cooled chillers on a closed loop: the heat leaves as warm air off their roof fans, and no water goes with it
    else for (let i = 0; i < plantFans; i++) { const x = plantX - (plantFans - 1) * 4.75 + i * 9.5; heatFlows.push(tagHeat(flow([[x, 12.8, nZ(-245)], [x + 2, 34, nZ(-248)], [x + 6, 60, nZ(-254)]], 'air', { count: 5, speed: 7, size: 2.4, k: 2.0, opacity: 0.6, trail: false }), 'chiller-fan-air', rejectW, 'carrier')); }
  }
  const towerEndX = 15 + (F.towerCells - 1) * 12 + 5;
  if (towerRows.length) heatFlows.push(tagHeat(flow([[F.tankX[0], 1, nZ(-280)], [towerEndX, 1, nZ(-280)], [towerEndX, 1, nZ(-275)], [20, 1, nZ(-275)]], 'cool', { count: 10, speed: 12, size: 0.6, k: 2.2, trailR: 0.2 }), 'towers', towerW, 'carrier'));
  if (warm && towerRows.length) {
    // trim water: each hall's share of the towers' heat comes in warm on its return and goes back cooled on its supply
    const pairs = [trimToHallA(), ...(nHalls > 1 ? [trimToHallB()] : [])], trimW = towerW / pairs.length;
    for (const [i, pair] of pairs.entries()) {
      heatFlows.push(tagHeat(flow(pair.supply, 'cool', { count: i ? 40 : 10, speed: 14, size: 0.8, k: 2.4, trailR: 0.3 }), `trim-water-${i ? 'b' : 'a'}`, trimW, 'carrier'));
      heatFlows.push(tagHeat(flow([...pair.ret].reverse(), 'warm', { count: i ? 40 : 10, speed: 14, size: 0.8, k: 2.4, trailR: 0.3 }), `trim-water-${i ? 'b' : 'a'}`, trimW, 'carrier'));
    }
    scene.userData.campusTrimWater = { pairs, representative: true };
  }
  scene.add(authoredCampus ? campusCatalogInstances('UNITSUB',unitSubMx) : unitSub.instance(unitSubMx));

  // ---------- generator yard and fuel (a campus whose operator names batteries as its backup has neither) ----------
  if (L.gensets) {
    S.slab(94, PAD, 50, gravel, eX(320), PAD_FOOT, -187);
    if (L.gensets > 20) S.slab(94, PAD, 50, gravel, eX(320), PAD_FOOT, 38);
    S.slab(42, PAD, 68, gravel, eX(397), PAD_FOOT, -103);
    // Standby sets at their published size (10/30/2026 hardware audit): a 14.0 x 3.6 x 4.1 m enclosure on a 0.9 m sub-base
    // tank (surplusrecord-cummins-dqkan-enclosed, surplusrecord-cummins-c3000d6eb), each with the campus's own 2.5 MVA
    // pad-mount (UNITSUB) beside it as its step-up transformer, 4.4 m between sets at the 8 m row pitch.
    const genset = new Builder();
    genset.slab(15, 0.4, 4.2, MAT.concrete, 0, 0, 0);
    genset.slab(10.8, 0.9, 3.5, MAT.darkSteel, -1.6, 0.4, 0);                // sub-base tank
    rslab(genset, 14, 4.1, 3.6, MAT.beige, 0, 1.3, 0, 0, 0.06);
    for (let x = -6.6; x <= 6.6; x += 0.8) { genset.slab(0.12, 4.0, 0.08, MAT.beige, x, 1.35, 1.83); genset.slab(0.12, 4.0, 0.08, MAT.beige, x, 1.35, -1.83); }
    genset.slab(3.0, 1.1, 3.2, MAT.steel, 5.4, 5.4, 0);                       // radiator housing
    for (const dz of [-0.75, 0.75]) genset.cyl(0.62, 0.1, MAT.fan, 5.4, 6.52, dz, 18);
    genset.cylX(0.5, 3.0, MAT.darkSteel, -2.8, 6.0, 0, 14);                   // silencer
    genset.cyl(0.26, 1.4, MAT.darkSteel, -4.05, 6.9, 0, 12);                  // stack
    const gensetMx = gensetSlots(L, dx).map(([x, z]) => mtx(x, 0.15, z));
    scene.add(authoredCampus ? campusCatalogInstances('GENSET',gensetMx) : genset.instance(gensetMx));
    const stepUpMx = gensetSlots(L, dx).map(([x, z]) => mtx(x - 9.6, 0.15, z, -Math.PI / 2));
    if (authoredCampus) scene.add(campusCatalogInstances('UNITSUB', stepUpMx));
    else stepUpMx.forEach(m => { const p = new THREE.Vector3().setFromMatrixPosition(m); S.slab(2.5, 2.2, 1.85, MAT.ansi61, p.x, 0.15, p.z); });
    // fuel farm: 50,000 gal tanks (Ø3.66 m, the UL 142 limit, ≈18.3 m long), as many as the 48 hours need, up to eight
    const tankMx = [[], []], tanks = fuelTankSlots(Y.fuelTanksDrawn, dx);
    tanks.forEach(([x, z], i) => {
      S.slab(7, 0.4, 22, MAT.concreteDark, x, 0.15, z);
      if (authoredCampus) { tankMx[i % 2].push(mtx(x, 0.55, z)); return; }
      for (const dz of [-5.6, 0, 5.6]) S.slab(1.0, 1.25, 4, MAT.concrete, x, 0.55, z + dz);
      S.cylZ(1.83, 17.3, MAT.white, x, 0.55 + 3.08, z, 24);
    });
    if (authoredCampus) {
      // Blender double-wall tanks (ladder and platform on one per pair) and a supply/return manifold to the polishing skid,
      // run in the aisle between the second and third columns, under the tanks to each one's middle
      scene.add(campusCatalogInstances('FUEL_TANK_ACCESS', tankMx[0], { cast: true }), campusCatalogInstances('FUEL_TANK', tankMx[1], { cast: true }));
      const mx = eX(FUEL_MANIFOLD_X);
      for (const [dx, y] of [[-0.35, 1.25], [0.35, 1.55]]) {
        N.strut([mx + dx, y, Math.max(...tanks.map(t => t[1])) + .5], [mx + dx, y, -140], 0.11, MAT.steel, 8);
        for (const [tx, tz] of tanks) N.strut([tx, y, tz + dx * 4], [mx + dx, y, tz + dx * 4], 0.07, MAT.steel, 8);
      }
      for (const [dz, y] of [[0, 1.25], [-.7, 1.55]]) { N.strut([mx + (dz ? .35 : -.35), y, -140 + dz], [eX(403) + dz, y, -140 + dz], 0.11, MAT.steel, 8); N.strut([eX(403) + dz, y, -140 + dz], [eX(403) + dz, y, -143.4], 0.11, MAT.steel, 8); }
    }
    S.slab(6, 2.5, 3, MAT.steel, eX(405), PAD_FOOT, -145);                         // fuel polishing skid
    // standby flow: generators to the MV network (dim, slow)
    flows.push(flow([[eX(285), uY, -170], [eX(262), uY, -170], [eX(262), uY, fA], [hallX1 - 5, uY, fA]], 'mv', { count: 10, speed: 12, size: 1.0, k: 0.8, opacity: 0.45, trailK: 0.15, role: 'standby' }));
    if (gensetMx.length > 20 && nHalls > 1) flows.push(flow([[eX(285), uY, 40], [eX(262), uY, 40], [eX(262), uY, fB], [hallX1 - 5, uY, fB]], 'mv', { count: 10, speed: 12, size: 1.0, k: 0.8, opacity: 0.45, trailK: 0.15, role: 'standby' }));
  }

  // ---------- battery storage yard ----------
  const bessBox = new Builder();
  S.slab(80, PAD, 72, gravel, -305, PAD_FOOT, 77);
  bessBox.slab(6.5, 0.3, 3.2, MAT.concrete, 0, 0, 0);
  rslab(bessBox, 6.06, 2.6, 2.44, MAT.white, 0, 0.3, 0, 0, 0.05);
  for (let x = -2.8; x <= 2.8; x += 0.7) bessBox.slab(0.1, 2.5, 0.06, MAT.white, x, 0.35, 1.25);
  for (const x of [-3.2, 3.2]) bessBox.slab(0.4, 1.8, 1.8, MAT.darkSteel, x, 0.6, 0);
  const bessMx = [];
  // 20 ft containers at ≈6.25 MWh each, as many as the energy needs, up to twenty (campus-layout.js yardCounts)
  for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) if (bessMx.length < Y.bessBoxesDrawn) bessMx.push(mtx(-335 + c * 9, 0.15, 55 + r * 14));
  scene.add(authoredCampus ? campusCatalogInstances('BESS',bessMx) : bessBox.instance(bessMx));                  // the group itself: adding its meshes one by one skips every other one
  if (batteryYard) {
    S.slab(145, PAD, 124, gravel, eX(350), PAD_FOOT, -154);
    // battery backup: the yard where the generators would stand is a battery field too, rows of containers with their
    // MV step-up transformers, drawn at a scale that reads (schematic: a 3.3 GWh pack is several hundred containers)
    const bigMx = [];
    for (let c = 0; c < 14; c++) for (let r = 0; r < 9; r++) bigMx.push(mtx(eX(292) + c * 9, 0.15, -206 + r * 13));
    scene.add(authoredCampus ? campusCatalogInstances('BESS',bigMx) : bessBox.instance(bigMx));
    if (authoredCampus) {
      const rows = Array.from({ length: 9 }, (_, r) => -206 + r * 13);
      scene.add(campusCatalogInstances('BESS_PCS', rows.map(z => mtx(eX(281.5), 0.15, z, Math.PI / 2)), { cast: true }));
      scene.add(campusCatalogInstances('UNITSUB', rows.map(z => mtx(eX(287), 0.15, z)), { cast: true }));
    } else for (let r = 0; r < 9; r++) { S.slab(4, 2.4, 2.4, MAT.ansi61, eX(283), 0.15, -206 + r * 13); S.slab(2, 2.2, 2, MAT.xfmr, eX(287.5), 0.15, -206 + r * 13); }
    flows.push(flow([[eX(285), uY, -170], [eX(262), uY, -170], [eX(262), uY, fA], [hallX1 - 5, uY, fA]], 'mv', { count: 12, speed: 16, size: 1.0, k: 1.0, opacity: 0.6, trailK: 0.2, role: 'standby' }));
  }
  // each container row's power conversion cabinet and pad-mount step-up transformer (Blender catalog)
  if (authoredCampus) {
    const rows = Array.from({ length: 4 }, (_, r) => 55 + r * 14);
    scene.add(campusCatalogInstances('BESS_PCS', rows.map(z => mtx(-281, 0.15, z, Math.PI / 2)), { cast: true }));
    scene.add(campusCatalogInstances('UNITSUB', rows.map(z => mtx(-275, 0.15, z)), { cast: true }));
  } else for (let r = 0; r < 4; r++) { S.slab(4, 2.4, 2.4, MAT.ansi61, -280, 0.15, 55 + r * 14); S.slab(2, 2.2, 2, MAT.xfmr, -275, 0.15, 55 + r * 14); }
  flows.push(flow([[-275, uY, 55], [-275, uY, 20], [-340, uY, 20], [-340, uY, -62]], 'mv', { count: 12, speed: 20, size: 1.0, k: 1.2, opacity: 0.7, trailK: 0.2 }));

  // ---------- cooling towers and water tanks ----------
  // Blender counterflow cells (casing, louvers, deck, eased-inlet stack); the rotor turns 0.8 m below the stack rim
  const towerMx = [];
  towerRows.forEach(z => { for (let i = 0; i < F.towerCells; i++) {
    const x = 15 + i * 12;
    if (authoredCampus) { towerMx.push(mtx(x, 0.15, z)); fanItems.push({ p: [x, 11.55, z], axis: 'y', r: 3.7 }); continue; }
    fanItems.push({ p: [x, 11.36, z], axis: 'y', r: 3.7 });
    S.slab(11.4, 8, 11, MAT.ansi61, x, 0.15, z);
    for (let y = 1; y < 6; y += 0.6) N.slab(11.5, 0.12, 0.2, MAT.darkSteel, x, y, z + 5.6);
    S.cyl(4.2, 3.2, MAT.ansi61, x, 9.8, z, 24); N.cyl(3.9, 0.2, MAT.fan, x, 11.2, z, 24);
  } });
  if (towerMx.length) scene.add(campusCatalogInstances('TOWER_CELL', towerMx, { cast: true }));
  const towerPadX0 = -2.5, towerPadX1 = F.makeupX + 12.5;
  if (towerRows.length) S.slab(towerPadX1 - towerPadX0, PAD, 55, gravel, (towerPadX0 + towerPadX1) / 2, PAD_FOOT, nZ(-280));
  if (warm && towerRows.length) {
    const a = trimToHallA();
    for (const [path, mat] of [[a.supply, MAT.pipeBlue], [a.ret, MAT.pipeRed]]) N.strut(path[0], path[1], 0.6, mat, 12);
    if (nHalls > 1) drawCorridorPair(trimToHallB());
  }
  if (!warm) {
    // chiller plant: a long shed with louvered walls, headers to hall A and to the towers
    const louvers = Math.floor((plantLen - 6) / 5.6);
    S.slab(plantLen, 11.1, 18, MAT.white, plantX, PAD_FOOT, nZ(-245)); S.slab(plantLen + 1, 0.5, 19, MAT.roof, plantX, 11.15, nZ(-245));
    for (let i = 0; i < louvers; i++) N.slab(4, 3.2, 0.1, MAT.darkSteel, plantX - (louvers - 1) * 2.8 + i * 5.6, 6, nZ(-235.95));
    for (let i = 0; i < plantFans; i++) N.cyl(1.1, 1.2, MAT.galv, plantX - (plantFans - 1) * 4.75 + i * 9.5, 12.2, nZ(-245), 14);
    // supply and return straight south to hall A, through the gap the B row leaves for them
    for (const dx of [-10, 10]) S.cylZ(0.6, hallA.z0 - nZ(-236), dx < 0 ? MAT.pipeRed : MAT.pipeBlue, plantX + dx, 2.2, (hallA.z0 + nZ(-236)) / 2, 12);
    if (nHalls > 1) {
      // Hall B's pair: out of the plant's west wall, along the service corridor west of hall A and its office block,
      // and into hall B's north wall beside the office, on sleepers at grade. The pair keeps one side (supply inside),
      // so the two never cross; it crosses roads and the hall-to-hall duct bank above them, 1.6 m over the cables.
      drawCorridorPair(chilledToHallB(plantX - 30));
    }
    if (towerRows.length) {
      S.cylZ(0.6, 8, MAT.pipeRed, plantX - 20, 2.2, nZ(-258)); S.cylX(0.6, plantX - 35, MAT.pipeRed, (plantX - 20 + 15) / 2, 2.2, nZ(-262));
      N.strut([15,2.2,nZ(-262)],[15,2.2,nZ(-275)],.6,MAT.pipeRed,12);
      N.strut([15,2.2,nZ(-275)],[15,9,nZ(-275)],.6,MAT.pipeRed,12);
      const condenserReturn=[[18,.8,nZ(-275)],[18,.8,nZ(-265)],[plantX-17,.8,nZ(-265)],[plantX-17,.8,nZ(-254)]];
      for(let i=1;i<condenserReturn.length;i++)N.strut(condenserReturn[i-1],condenserReturn[i],.6,MAT.pipeBlue,12);
      heatFlows.push(tagHeat(flow(condenserReturn,'cool',{count:18,speed:14,size:.7,k:2.1,trailR:.23}),'condenser-water',rejectW,'carrier'));

    }
  }
  if (towerRows.length) {
    for (const x of F.tankX) { const z = nZ(-280); S.cyl(13, 12, MAT.galv, x, 6.15, z, 36); S.add(new THREE.ConeGeometry(13.2, 2.2, 36), MAT.galv, x, 13.25, z); }
    S.slab(18, 5, 12, MAT.beige, F.makeupX, 0.15, nZ(-280)); // evaporative makeup-water treatment
  }

  // ---------- heat reuse: an illustrative export tie-in, drawn only in the heat layer ----------
  // This campus exports no heat (the card says so). To show what reuse would add, the heat layer draws a ghosted
  // supply/return pair from the last hall to a plate heat-exchanger and heat-pump skid and on toward the site edge,
  // labeled as an illustration. Representative arrangement, not a modeled facility (ASSUMPTIONS campus-heat-reuse-illustration).
  const reuse = new Builder(), hR = hallList[hallList.length - 1];
  const ghost = (color, emissive) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: .6, roughness: .5, transparent: true, opacity: .62, depthWrite: false });
  const gWarm = ghost(0xd9793f, 0x6a2a0a), gCool = ghost(0x4f86d8, 0x0e2a5a), gSkid = ghost(0xb9c2c6, 0x1c2226);
  const reuseSkid = [hallX0 - 42, hR.z1 + 10], reuseEnd = hallX0 - 70;
  for (const [dz, mat, y] of [[-0.7, gWarm, 1.6], [0.7, gCool, 1.6]]) {
    const run = [[hallX0 + 4, y, hR.z1 + 0.6], [hallX0 + 4, y, reuseSkid[1] + dz], [reuseEnd, y, reuseSkid[1] + dz]];
    for (let i = 1; i < run.length; i++) reuse.strut(run[i - 1], run[i], 0.32, mat, 12);
  }
  for (let x = hallX0 - 4; x > reuseEnd; x -= 8) reuse.slab(0.4, 1.2, 2.6, gSkid, x, 0.15, reuseSkid[1]);   // pipe sleepers
  reuse.slab(8, 0.3, 4.2, gSkid, reuseSkid[0], 0.15, reuseSkid[1] + 4);
  reuse.slab(1.3, 2.3, 0.9, gSkid, reuseSkid[0] - 2.4, 0.45, reuseSkid[1] + 4);                             // plate heat exchanger frame
  for (let i = 0; i < 9; i++) reuse.slab(0.07, 1.9, 0.8, gWarm, reuseSkid[0] - 2.95 + i * 0.13, 0.6, reuseSkid[1] + 4);
  reuse.slab(3.6, 2.4, 2.6, gSkid, reuseSkid[0] + 1.6, 0.45, reuseSkid[1] + 4);                              // heat-pump package
  for (const dx of [-2.4, 1.6]) reuse.strut([reuseSkid[0] + dx, 1.6, reuseSkid[1] - 0.7], [reuseSkid[0] + dx, 1.6, reuseSkid[1] + 2.9], 0.18, gWarm, 8);
  const reuseGroup = reuse.build({ cast: false, receive: false }); reuseGroup.name = 'Illustrative heat-export tie-in (heat layer only)';
  const reuseTag = textSprite('ILLUSTRATIVE TIE-IN, NOT BUILT', '#ffb27a', 1.3);
  reuseTag.position.set(reuseSkid[0] + 2, 11, reuseSkid[1] + 4); reuseGroup.add(reuseTag);
  reuseGroup.visible = false; scene.add(reuseGroup);
  heatFlows.push(flow([[hallX0 + 4, 1.6, hR.z1 + 0.6], [hallX0 + 4, 1.6, reuseSkid[1] - 0.7], [reuseEnd, 1.6, reuseSkid[1] - 0.7]], 'warm', { count: 16, speed: 12, size: 0.7, k: 2.2, trailR: 0.24 }));
  heatFlows.push(flow([[reuseEnd, 1.6, reuseSkid[1] + 0.7], [hallX0 + 4, 1.6, reuseSkid[1] + 0.7], [hallX0 + 4, 1.6, hR.z1 + 0.6]], 'cool', { count: 12, speed: 10, size: 0.6, k: 2, trailR: 0.2 }));

  // ---------- fiber vaults ----------
  const fiberA = F.fiberA, fiberB = F.fiberB;
  // fiber vaults: flush concrete box with a steel lid, and orange route-marker posts where the cable enters
  for (const [x, z] of [fiberA, fiberB]) {
    S.slab(3, 0.7, 3, MAT.concrete, x, PAD_FOOT, z); N.slab(1.2, 0.05, 1.2, MAT.darkSteel, x, 0.76, z);
    for (const dz of [2.6, 6.5]) { N.cyl(0.05, 1.62, MAT.orange, x + 1.9, 0.84, z + dz, 8); N.cyl(0.055, 0.2, MAT.white, x + 1.9, 1.45, z + dz, 8); }
  }
  // data: long-haul fiber in, through the line-terminal huts, to the halls; hall-to-hall fabric fiber
  // Each line-terminal hut stands on its route between the vault and the hall, so the cable never doubles back
  // (hut A had sat 65 m west of a route that then turned back east).
  const hutA = [fiberA[0], sZ(196)], hutB = [fiberB[0], nZ(-276)];
  for (const [x, z] of [hutA, hutB]) {
    if (!authoredCampus) {
    S.slab(12, 3.6, 7, MAT.white, x, 0.15, z); S.slab(12.6, 0.4, 7.6, MAT.roof, x, 3.75, z);
    N.slab(1.4, 1.2, 0.6, MAT.darkSteel, x + 6.5, 1.2, z); N.slab(1.4, 1.2, 0.6, MAT.darkSteel, x + 6.5, 1.2, z - 2);
    }
    N.cyl(0.15, 9, MAT.galv, x - 5, 4.5, z + 3, 6);
  }
  // Representative meet-me/border-router annex at the existing fiber landing.
  const borderX=hallX1+6,borderZ=hallA.z0+5,fiberNZ=hallA.z0-usub.band-4;
  // Line-terminal huts and the annex share the Blender prefab kit (HVAC end toward the old wall-pack side).
  if (authoredCampus) scene.add(campusCatalogInstances('SHELTER', [...[hutA, hutB].map(([x, z]) => mtx(x, PAD_FOOT, z, Math.PI / 2)), mtx(borderX, 0.15, borderZ, -Math.PI / 2)], { cast: true }));
  else {
  S.slab(12,3.6,7,MAT.white,borderX,.15,borderZ);S.slab(12.6,.4,7.6,MAT.roof,borderX,3.75,borderZ);
  N.slab(1.4,1.2,.6,MAT.darkSteel,borderX-6.5,1.2,borderZ);N.slab(1.4,1.2,.6,MAT.darkSteel,borderX-6.5,1.2,borderZ-2);
  }
  N.cyl(.15,9,MAT.galv,borderX-1,4.5,borderZ+3,6);
  // each long-haul route runs into its line-terminal hut (the shelter) and on from it, so it passes through the hut
  const entranceRoutes = [];
  const dci = (pts, n, entrance) => { if (entrance) entranceRoutes.push(pts); dataFlows.push(flow(pts, 'dci', { count: n, speed: 45, size: 0.9, k: 2.2, trailK: 0.35, trailR: 0.3, audit: { through: /SHELTER/, why: 'through its line-terminal hut' } })); };
  dci([[fiberA[0], 0.7, 900], [fiberA[0], 0.7, fiberA[1]]], 40);
  dci([[fiberB[0], 0.7, -1100], [fiberB[0], 0.7, fiberB[1]]], 40);
  dci([[fiberA[0], 0.7, fiberA[1]], [hutA[0], 0.7, hutA[1]], [hutA[0], 0.7, sZ(150)], [-46, 0.7, sZ(150)], [-46, 0.7, nHalls > 1 ? hallB.z1 + 3 : -120], ...(nHalls > 1 ? [] : [[hallX0 + 4, 0.7, -120], [hallX0 + 4, 0.7, hallA.z1]])], 16, true);
  dci([[fiberB[0], 0.7, fiberB[1]], [hutB[0], 0.7, hutB[1]], [hutB[0], 0.7, fiberNZ], [hallX1 + 10, 0.7, fiberNZ], [hallX1 + 10, 0.7, borderZ - 2]], 16, true);   // between the plant's south face and hall A's B-side feeder, never through the plant
  scene.userData.campusFiber = { vaults: [fiberA, fiberB], huts: [hutA, hutB], routes: entranceRoutes, representative: true };
  // duct bank cutaway where the hall-to-hall route crosses open ground: concrete encasement, 3 × 4 conduits
  const dataGroup = new THREE.Group(), D = new Builder();
  const dbX = -54, dbZ = -90, dbY = 0.15;              // set beside the route so the section reads on its own
  D.slab(0.9, 0.72, 1.2, MAT.concrete, dbX, dbY, dbZ);
  const cableMat = MAT.yellowTray, ductMat = new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.7 });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    const x = dbX - 0.285 + c * 0.19, y = dbY + 0.16 + r * 0.2;
    D.cylZ(0.057, 1.3, ductMat, x, y, dbZ, 18);                                           // 4-inch conduit, cut ends proud of the concrete
    if (r < 2) D.cylZ(0.035, 1.32, cableMat, x, y, dbZ, 14);                                // one high-count cable per conduit; top row spare
  }
  D.slab(1.6, 0.05, 2.6, gravel, dbX, dbY - 0.02, dbZ);                                   // trench floor
  // handhole a few meters on, where cables are spliced and slack is stored
  D.slab(1.4, 0.9, 1.1, MAT.concrete, dbX, dbY, dbZ + 4); D.slab(1.2, 0.02, 0.9, MAT.darkSteel, dbX, dbY + 0.9, dbZ + 4);
  if (nHalls > 1) dataGroup.add(palette(D).build({ cast: false }));
  // the line-terminal hut's inside, cut away beside it (src/scenes/dwdm-terminal.js)
  const lineTerm = addLineTerminalCutaway(dataGroup, { x: hutA[0] + 17, z: hutA[1] - 12, mobile: quality.mobile });
  dataFlows.push(...lineTerm.flows); plumeUpdates.push(lineTerm.update);   // its group already sits in dataGroup; only the LEDs tick
  scene.add(dataGroup);

  // ---------- the rest of a big campus: representative authored hall exteriors ----------
  if (extra) {
    const z0 = XG.z0, west = c => XG.col0 + c * XG.xPitch - XG.len / 2, lastWest = west(cols - 1);
    // Same cells the across level's campus miniature draws (campus-layout.js): every expansion
    // hall's real center, so the two never disagree about where the extra halls sit.
    const expansionMatrices=campusHallCells(F).slice(nHalls).map(c=>mtx(c.x,0,c.z));
    // Conceptual campus distribution, not a surveyed Colossus routing plan.
    // Branches terminate at each representative hall envelope; no device or
    // conduit count/capacity is inferred from these aggregate utility symbols.
    const serviceNorth=XG.zNorth, powerFeed=[[-40,uY,-62],[-40,uY,-55],[XG.avenue0-15,uY,-55],[XG.avenue0-15,uY,serviceNorth]],
      dataFeed=[[hallX1+10,.7,borderZ-2],[hallX1+10,.7,fiberNZ],[XG.avenue0-9,.7,fiberNZ],[XG.avenue0-9,.7,serviceNorth-4]];
    const expansionServices={basis:'assumed conceptual distribution; not a surveyed site topology',power:[],data:[]};
    const service=(points,kind,count)=>{
      const f=flow(points,kind,{count,speed:kind==='mv'?45:55,size:1.15,k:2.3,trailR:.28,trailK:.42});
      f.group.userData.conceptualExpansion=true;
      (kind==='mv'?flows:dataFlows).push(f);
      expansionServices[kind==='mv'?'power':'data'].push(points);
    };
    service([...powerFeed,[lastWest-16,uY,serviceNorth]],'mv',Math.max(30,cols*16));
    service([...dataFeed,[lastWest-10,.7,serviceNorth-4]],'dci',Math.max(30,cols*16));
    for(let c=0;c<cols;c++){
      const cw=west(c),rows=Math.min(perCol,extra-c*perCol),lastZ=z0+(rows-1)*XG.zPitch;
      service([[cw-16,uY,serviceNorth],[cw-16,uY,lastZ]],'mv',Math.max(16,rows*12));
      service([[cw-10,.7,serviceNorth-4],[cw-10,.7,lastZ]],'dci',Math.max(16,rows*12));
      for(let r=0;r<rows;r++){
        const z=z0+r*XG.zPitch;
        service([[cw-16,uY,z],[cw,uY,z]],'mv',4);
        service([[cw-10,.7,z-3],[cw,.7,z-3]],'dci',4);
      }
    }
    if(!warm){
      // Paired conceptual facility-water distribution from the existing central
      // plant. Return crosses beneath supply with 1.4m vertical separation.
      // Actual flow reverses on the warm leg so each hall returns heat to plant.
      expansionServices.cool=[];expansionServices.warm=[];
      const thermal=(points,kind,count)=>{
        expansionServices[kind].push(points);
        const f=flow(kind==='warm'?[...points].reverse():points,kind,{count,speed:24,size:.85,k:2.4,trailR:.24,trailK:.4});
        f.group.userData.conceptualExpansion=true;heatFlows.push(tagHeat(f,'expansion-water',hallW*extra,'carrier'));
      };
      thermal([[plantX+10,2.2,nZ(-236)],[plantX+10,2.2,nZ(-229)],[XG.avenue0-21,2.2,nZ(-229)],[XG.avenue0-21,2.2,serviceNorth-8],[lastWest-24,2.2,serviceNorth-8]],'cool',Math.max(30,cols*16));
      thermal([[plantX-10,2.2,nZ(-236)],[plantX-10,2.2,nZ(-233)],[plantX-10,.8,nZ(-233)],[XG.avenue0-27,.8,nZ(-233)],[XG.avenue0-27,.8,serviceNorth-12],[lastWest-28,.8,serviceNorth-12]],'warm',Math.max(30,cols*16));
      for(let c=0;c<cols;c++){
        const cw=west(c),rows=Math.min(perCol,extra-c*perCol),lastZ=z0+(rows-1)*XG.zPitch;
        thermal([[cw-24,2.2,serviceNorth-8],[cw-24,2.2,lastZ+3]],'cool',Math.max(16,rows*12));
        thermal([[cw-28,.8,serviceNorth-12],[cw-28,.8,lastZ+6]],'warm',Math.max(16,rows*12));
        for(let r=0;r<rows;r++){
          const z=z0+r*XG.zPitch;
          thermal([[cw-24,2.2,z+3],[cw,2.2,z+3]],'cool',4);
          thermal([[cw-28,.8,z+6],[cw,.8,z+6]],'warm',4);
        }
      }
    }
    scene.userData.campusExpansionServices=expansionServices;

    if(authoredCampus)addBlenderCampusExpansion(scene,expansionMatrices,quality,F.building,wear);
    else {
    const roofTex = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#8f9498'; g.fillRect(0, 0, w, h);
      if (warm) for (let r = 0; r < 4; r++) for (let i = 0; i < 18; i++) { g.fillStyle = '#3c4148'; g.fillRect(8 + i * 28, 30 + r * 52, 24, 14); g.fillStyle = '#1b1e22'; for (let f = 0; f < 3; f++) g.fillRect(10 + i * 28 + f * 8, 33 + r * 52, 6, 8); }
      else for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { g.fillStyle = '#5d6268'; g.beginPath(); g.arc(28 + i * 56, 64 + r * 64, 7, 0, Math.PI * 2); g.fill(); }
    });
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85 });
    const geo = new THREE.BoxGeometry(XG.len, XG.height, XG.depth); geo.translate(0, XG.height / 2 + 0.15, 0);
    const blocks = new THREE.InstancedMesh(geo, [wallEnd, wallEnd, roofMat, MAT.roof, wallMat, wallMat], extra);
    blocks.name='Expanded campus halls';
    expansionMatrices.forEach((m,i)=>blocks.setMatrixAt(i,m));
    blocks.castShadow = blocks.receiveShadow = true; scene.add(blocks);
    }
    const pads = new Builder();
    for (let c = 0; c < cols; c++) pads.slab(XG.xPitch - 20, 0.1, perCol * XG.zPitch + 20, MAT.concreteDark, XG.col0 + c * XG.xPitch, 0.05, z0 + (perCol - 1) * XG.zPitch / 2);
    scene.add(palette(pads).build({ cast: false }));
  }
  scene.userData.campusHallCounts={modeled:model.halls,detailed:nHalls,expansion:extra};
  // hall-to-hall: the two spines joined through the duct bank, both directions
  if (nHalls > 1) dataFlows.push(flow([[-44, 0.6, -128], [-44, 0.6, 12]], 'eth', { count: 22, speed: 30, size: 0.45, k: 2.2, trailR: 0.18 }));
  if (nHalls > 1) dataFlows.push(flow([[-47, 0.6, 12], [-47, 0.6, -128]], 'eth', { count: 22, speed: 30, size: 0.45, k: 2.2, trailR: 0.18 }));

  // ---------- parking, gatehouse, gate, lights, people, trees ----------
  // Parking pavement/entry curb are part of the connected road union.
  // Its stall lines are painted with the road's (addCampusRoads, above).
  // No separate full-length lot curb crossing its entrance.
  // Parked cars. On a desktop they are the catalog's car, the one that drives the site roads, with its headlamps off,
  // in a handful of muted paints, nosed in or backed in and not quite square in their stalls: from eye level the lot is
  // the foreground of the office (until 12/23/2026 each was a box on a box with ten-sided wheels). A phone keeps that
  // box car, about 200 triangles. Which stalls are taken is as it was (the same draws from rnd()).
  const detailedCars = !quality.mobile && authoredCampus;
  const car = new Builder();
  if (detailedCars) {
    campusCatalogBuilder('CAR', car);
    for (const m of car.parts.keys()) if (m.emissive && m.emissiveIntensity > 0 && m.emissive.r + m.emissive.g + m.emissive.b > 0) m.emissive.set(0x000000);
    palette(car);
  } else parkedCarBuild(car);
  const carMx = [], carPaint = [];
  const PAINTS = [[.86, .87, .88], [.56, .59, .62], [.2, .22, .25], [.15, .2, .3], [.34, .16, .15], [.19, .25, .23], [.07, .07, .08], [.62, .6, .55]];
  const stallHash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let x = -74; x <= 74; x += 3.2) for (const z of [155, 185]) if (rnd() < 0.62) {
    const n = carMx.length, back = detailedCars && stallHash(n) < .3 ? -1 : 1, j = detailedCars ? [stallHash(n + .31) - .5, stallHash(n + .57) - .5, stallHash(n + .83) - .5] : [0, 0, 0];
    carMx.push(mtx(x + 1.6 + j[0] * .24, 0.27, sZ(z) + j[1] * .5, back * Math.PI / 2 + j[2] * .05));
    carPaint.push(PAINTS[Math.floor(stallHash(n + .11) * PAINTS.length)]);
  }
  const parkedCars = car.instance(carMx); parkedCars.name = 'Parked cars';
  if (detailedCars) {
    const paint = new THREE.Color();
    for (const mesh of parkedCars.children) if (mesh.material.vertexColors) carPaint.forEach((c, i) => mesh.setColorAt(i, paint.setRGB(c[0], c[1], c[2])));
  }
  scene.add(parkedCars);
  const gardenMotion = addCampusArchitecture({ scene, hallList, hallX0, hallX1, extra, quality, materials: architectureMaterials, authoredHall: authoredCampus, F });
  if (authoredCampus) addBlenderCampusArchitecture(scene, hallList, hallX0, hallX1, quality, F, wear);
  if (authoredCampus) scene.add(campusCatalogInstances('GATEHOUSE', [mtx(-96, PAD_FOOT, sZ(232))], { cast: true }));
  else { S.slab(8, 3.6, 5, MAT.beige, -96, 0.15, sZ(232)); S.slab(10, 0.4, 7, MAT.roof, -96, 3.75, sZ(232)); }
  // Barrier arm on the inbound lane beside the gatehouse: an operator housing at the lane edge and a
  // 6 m red/white boom raised about 75 degrees, so the checkpoint reads as open and staffed (generic, representative).
  const boomRed = new THREE.MeshStandardMaterial({ color: 0xc8322a, roughness: 0.45 });
  const pivot = [-102.9, 1.12, sZ(228.6)], boomA = 75 * Math.PI / 180, boomDir = [-Math.cos(boomA), Math.sin(boomA), 0];
  rslab(N, 0.42, 1.1, 0.42, MAT.white, pivot[0] + 0.12, PAD_FOOT, pivot[2], 0, 0.04);
  N.cylX(0.09, 0.14, MAT.darkSteel, pivot[0] - 0.14, pivot[1], pivot[2], 12);
  for (let i = 0; i < 8; i++) {
    const at = t => pivot.map((v, k) => v + boomDir[k] * t);
    N.strut(at(i * 0.75), at((i + 1) * 0.75), 0.055, i % 2 ? MAT.white : boomRed, 8);
  }
  N.cyl(0.05, 0.9, MAT.galv, -103.4, 0.6, sZ(232.6), 8); N.slab(0.22, 0.3, 0.12, MAT.darkSteel, -103.4, 0.95, sZ(232.6));   // card-reader pedestal
  // swing gate at the south entry, where the access road meets the perimeter fence: two posts and
  // one framed leaf swung open outward, so the drive reads as staffed rather than sealed
  const gateZ = FN.z1;
  for (const dx of [-6, 6]) N.cyl(0.1, 2.7, MAT.galv, -110 + dx, 1.35, gateZ, 8);
  const leafEnd = gateZ + 11.2;
  for (const y of [0.35, 2.35]) N.strut([-116, y, gateZ + 0.2], [-116, y, leafEnd], 0.045, MAT.galv, 6);
  N.strut([-116, 0.35, leafEnd], [-116, 2.35, leafEnd], 0.045, MAT.galv, 6);
  N.strut([-116, 0.35, gateZ + 0.2], [-116, 2.35, leafEnd], 0.035, MAT.galv, 6);
  for (let z = gateZ + 2.2; z < leafEnd; z += 2) N.strut([-116, 0.35, z], [-116, 2.35, z], 0.025, MAT.galv, 4);
  // site lighting: pole heads on every light pole, plus warm lamps at the office and hall doors
  const lampItems = [];
  const streetLightPoles=[];
  const streetPole=(x,z,height,width,spill)=>{
    // Include pole radius plus a half-metre clearance, including apron edges.
    if(roadPlan.rects.some(r=>containsPlan(r,x,z,.62))||[...roadPlan.junctions,...roadPlan.lightGaps].some(j=>Math.abs(j.x-x)<14&&Math.abs(j.z-z)<14))return;
    N.cyl(.12,height,MAT.galv,x,height/2,z,6);
    lampItems.push({p:[x,height-.1,z],w:width,...(spill?{spill}:{})});
    streetLightPoles.push({x,z,radius:.12});
  };
  for(let x=-350;x<=eX(250);x+=50)for(const z of [-64,-46])streetPole(x,z,10,1.3);
  roadPlan.streetLightPoles=streetLightPoles;
  // Warm white architectural lighting stays visually distinct from the colored flows.
  for (let z = 5; z <= sZ(235); z += 46) {
    streetPole(-121,z,8,1.1,34);
  }
  for (const x of [-554, -455, -367]) for (const z of [-227, -73]) {
    N.cyl(0.18, 14, MAT.galv, x, 7, z, 6);
    lampItems.push({ p: [x, 13.9, z], w: 2, spill: 58, ground: 0.42 });
  }
  // battery-yard floodlights, so the back rows keep their form at dusk
  const bessPoles = [[-347, 39], [-347, 115], [-263, 39], [-263, 115], ...(batteryYard ? [[eX(276), -218], [eX(276), -90], [eX(424), -218], [eX(424), -90], [eX(350), -218], [eX(350), -90]] : [])];
  for (const [x, z] of bessPoles) { N.cyl(0.16, 12, MAT.galv, x, 6, z, 6); lampItems.push({ p: [x, 11.9, z], w: 1.6, spill: 46, ground: 0.4 }); }
  for (let x = -65; x <= 65; x += 26) for (const z of [sZ(145), sZ(195)]) {
    N.cyl(0.09, 5, MAT.galv, x, 2.5, z, 6);
    lampItems.push({ p: [x, 4.9, z], w: 0.8, spill: 20 });
  }
  hallCentersZ.forEach(cz => lampItems.push({ p: [hallX0 - 1, 3.6, cz + 26], w: 1.0 }, { p: [hallX0 - 1, 3.6, cz - 26], w: 1.0 }));
  scene.add(lamps(lampItems, { color: '#ffdcad', k: 2.6, halo: 2.4, haloOpacity: 0.22 }));
  // the same lamps, and the lit strips under the canopies, light what stands near them (campus-lamplight.js): desktop, near the ground
  const lampLight = campusLampLight(scene, { quality, lamps: lampItems, fixtures: architectureMaterials.fixture, slots: authoredCampus ? officeEntrySlots(hallList, hallX0) : [] });
  const lightPools = campusLightPools(scene, lampItems, { mobile: quality.mobile, strips: lampLight.strips, near: lampLight.strength });
  if (!quality.mobile) for (const z of [-227, -73]) {
    const light = new THREE.PointLight(0xffd39a, 1800, 150, 2);
    light.position.set(-455, 13.5, z); scene.add(light);
  }
  // scale cues in the yard: a crew of three at a transformer's operating cabinet and two at an e-house door,
  // standing on the gravel (top at 0.4 m) rather than in a diagonal row
  // Hi-vis vests, hard hats and gloves out here: people near vehicles and high voltage (people.js).
  const crew = [['SITE_STAND', -410.2, -100.6, -1.9], ['SITE_STAND2', -409.6, -102.4, -1.2], ['SITE_STAND', -411.4, -98.6, -2.6], ['SITE_STAND2', -384.8, -168.2, -2.2], ['SITE_STAND', -385.6, -166.6, 0.6]].map(([who, x, z, ry]) => [who, x, z, ry, x < -411 ? 0.55 : 0.4]);   // 0.55: on the transformer's containment slab
  // two talking on the grass east of hall A (0.08: the meadow's top), between its unit substations and the spine road
  crew.push(['SITE_STAND', hallX1 + 18, -84, 1.2, 0.08], ['SITE_STAND2', hallX1 + 19.4, -83.3, -2, 0.08]);
  if (hasPeople('site')) for (const who of new Set(crew.map(c => c[0]))) scene.add(peopleInstances(who, crew.filter(c => c[0] === who).map(([, x, z, ry, y]) => mtx(x, y, z, ry - Math.PI / 2))));
  else crew.forEach(([, x, z, ry, y]) => person(N, x, z, ry, y));
  // Clusters and a far ring 550 m to 2 km out; a phone keeps only the near belt and the south row.
  const treeMx = quality.mobile ? [] : treeMatrices(rnd, {
    clusters: 9, perCluster: 48, distant: 190,
    minR: 550, maxR: 1500, distMinR: 1550, distMaxR: 1950,
    exclude: (x, z) => (x < -600 && Math.abs(z - towerZ) < 45)
      || (x > FN.x0 - 30 && x < FN.x1 + 30 && z > FN.z0 - 30 && z < FN.z1 + 30)
      || (extra && x > XG.avenue0 - 10 && x < reach + 100 && z > XG.zNorth - 30 && z < XG.zSouth + 30),
  });
  for (let i = 0; i < 80; i++) { const x = -620 + rnd() * (1100 + dx), z = FN.z1 + 12 + rnd() * 90; treeMx.push(mtx(x, 0, z, rnd() * 6, 0.6 + rnd() * 0.6)); }
  campusTreeBelt(treeMx, rnd, { extra, perCol, mobile: quality.mobile, zEdge: Math.min(FN.z0 - 80, extra ? XG.zNorth - 75 : Infinity), x1: FN.x1 + 130 });
  // no tree on a road, nor on the two long-haul fiber routes beyond the fence (they move east with the compound)
  const onFiber=(x,z)=>(Math.abs(x-fiberB[0])<8&&z<fiberB[1])||(Math.abs(x-fiberA[0])<8&&z>fiberA[1]);
  const roadsideTrees=treeMx.filter(m=>!roadPlan.rects.some(r=>containsPlan(r,m.elements[12],m.elements[14],10))&&!onFiber(m.elements[12],m.elements[14]));
  // One tree system for the gardens (added by addCampusArchitecture above) and the woodland: each tree's level of detail
  // follows its distance from the camera (campus-landscape.js). Trees within 600 m of the compound center cast shadows;
  // the far clusters and the belt stand outside most of the sun's shadow map and do not.
  const isFar=m=>Math.hypot(m.elements[12]+70,m.elements[14]+40)>600;
  const campusGrove = campusTrees(scene, quality).add(roadsideTrees.filter(m=>!isFar(m)), { cast: true }).add(roadsideTrees.filter(isFar), { cast: false }).build();
  const woodlandMotion = campusGrove.update;
  campusContactShade(scene, [
    ...hallList.flatMap(h => {
      const cz = (h.z0 + h.z1) / 2;
      return [[hcx, .17, cz, hallLen + 14, hallDepth + 14], [hallX0 - 14, .17, cz, 37, 68]];
    }),
    ...mptZ.map(z => [mptX, .66, z, 16, 18]),
    ...[-178, -122].map(z => [-378, .42, z, 13, 38]),
  ]);

  // ---------- activity: cars and a truck loop the site roads, a few people walk, clouds drift ----------
  const carTraffic=movers(B=>palette(carBuild(B)??B),roadPlan.carPaths,{speed:quality.mobile?9:11,perPath:quality.mobile?1:2});
  moverGroups.push(carTraffic);
  // Catalog truck cab faces -X; movers orients +X along travel. Rotate the
  // owned builder geometry so the truck travels cab-first, not trailer-first.
  const forwardTruck=B=>{truckBuild(B);for(const parts of B.parts.values())for(const g of parts)g.rotateY(Math.PI);palette(B);};
  const truckTraffic=movers(forwardTruck,roadPlan.truckPaths,{speed:6.5,perPath:quality.mobile?1:2});
  moverGroups.push(truckTraffic);
  // Near the camera, on a desktop: cars with glazing, lamps, arches and wheels, and the detailed truck (campus-vehicles.js).
  // From the air, on a phone and on a coarse tier these three groups are drawn as they always were.
  carTraffic.group.name='Moving cars';truckTraffic.group.name='Moving trucks';
  const nearVehicles=campusVehicles(scene,{quality,parked:detailedCars?{group:parkedCars,matrices:carMx,paints:carPaint}:null,cars:authoredCampus?carTraffic:null,trucks:authoredCampus?truckTraffic:null});
  // On the ground they cross: the car park's paving (0.27), the meadow (0.08), the forecourt (0.19). Between two parked
  // cars, and out to the edge of the office's plinth rather than through it.
  const outAndBack = line => [...line, ...line.slice(0, -1).reverse()];
  const walkPaths = [
    outAndBack([[-29, 0.27, 178], [-29, 0.27, 200], [-29, 0.08, 200.3], [-29, 0.08, 202], [-64, 0.08, 202], [-64, 0.08, 226], [-96, 0.08, 226]].map(([x, y, z]) => [x, y, sZ(z)])),
    outAndBack([[hallX0 - 20, 0.19, hallCentersZ[0] + 40], [hallX0 - 9.5, 0.19, hallCentersZ[0] + 32.26]]),
  ];
  walkPaths.forEach((path, i) => moverGroups.push(movers(hasPeople('site') ? personBuild(['SITE_WALK', 'SITE_WALK2'][i]) : B => palette(walkerBuild(B) ?? B), [path], { speed: 1.3, perPath: quality.mobile ? 1 : 2, first: i })));
  moverGroups.forEach(m => scene.add(m.group));
  // what stands on the ground gets a shade under it and, people and poles, a soft shadow (campus-grounding.js). Every
  // lamp above 4.5 m stands on a pole; the halls' door lamps hang on the wall. It joins moverGroups to follow them.
  // The grass blades stand in front of that shade: it is told of them, and lays itself over them too.
  const grounding = campusGrounding(scene, { quality, sun, moverGroups, parked: carMx, crew, poles: lampItems.filter(l => l.p[1] > 4.5), blades: groundCover.blades, shapes: nearVehicles.shapes, pools: lightPools });

  // vapor plumes off the cooling-tower fans, visible in every layer (not just the heat overlay);
  // a phone skips this heavy, fully-transparent overdraw in favor of the fans and the flow lines alone
  if (!quality.mobile) {
    const plumeEmitters = towerRows.flatMap(z => Array.from({ length: F.towerCells }, (_, i) => ({ p: [15 + i * 12, 13.6, z], dir: [0, 1, 0] })));
    if (plumeEmitters.length) {
    const towerPlumes = plumes(plumeEmitters, {
      perEmitter: 16, size: 1.4, grow: 4.5, life: 7, rise: 2.6,
      // the towers' share of the heat, on the same log rule as the heat streams (src/heat.js)
      drift: [1.1, 0.4, 0.2], spread: 0.6, color: '#eef1f4', opacity: heatIntensity(0.4, towerW, Math.max(...heatFlows.filter(f => f.heat).map(f => f.heat.watts))),
    });
    scene.add(towerPlumes.points); plumeUpdates.push(towerPlumes.update);
    }
  }

  // The sky's cloud is in the sky itself now (campus-atmosphere.js, campusSkyDome): thin bands painted by the sky's
  // shader, on every campus size and on phones. The one sprite cloud that stood far to the west until 12/22/2026 is
  // gone: a single soft puff beside painted bands read as a smudge, and it cost a draw of its own.

  wear.builders([S, N], MAT, { tanks: towerRows.length ? F.tankX.map(x => [x, nZ(-280)]) : null, under: { concrete: concreteFinish, concreteDark: concreteFinish } });
  scene.add(palette(S).build({ cast: true, receive: true }));
  scene.add(fencing.placed(palette(N).build({ cast: false, receive: true })));
  flows.forEach(f => scene.add(f.group));
  dataFlows.forEach(f => scene.add(f.group));
  // the heat-export tie-in is an illustration of a connection this campus does not have: drawn, not scaled
  balanceHeat(heatFlows);
  heatFlows.forEach(f => scene.add(f.group));
  const fans = spinners(fanItems, MAT.darkSteel, { speed: 3.2 }); if (authoredCampus) campusCatalogRotor(fans.mesh); scene.add(fans.mesh);

  const hallAz = hallCentersZ[0];
  // Fit the actual eastward expansion and the west grid approach. Keep the
  // close campus/infrastructure presets available for equipment inspection.
  const campusCenter=(-610+extentEast)/2;
  const wideTarget=[campusCenter,10,-55];
  // Look east from the detailed plant: it reads as the foreground, while the
  // repeated capacity halls recede into depth instead of flattening into a strip.
  // Fit actual bounds in camera space; retain every hall at all supported aspects.
  const overviewPoints=[];
  for(const x of [FN.x0,FN.x1])for(const z of [FN.z0,FN.z1])for(const y of [0,50])overviewPoints.push([x,y,z]);
  for(const c of campusHallCells(F).slice(nHalls)){
    for(const x of [c.x-c.len/2-20,c.x+c.len/2+20])for(const z of [c.z-c.depth/2-10,c.z+c.depth/2+10])for(const y of [0,c.height+2])overviewPoints.push([x,y,z]);
  }
  scene.userData.campusOverviewBounds={points:overviewPoints,scope:'Campus compound and all modeled halls; off-campus transmission approach has its own detail view'};
  const wideView=(aspect,fov,dir=[-.82,.60,.48])=>{
    const out=new THREE.Vector3(...dir).normalize(),right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),out).normalize(),up=new THREE.Vector3().crossVectors(out,right).normalize();
    const tan=Math.tan(fov*Math.PI/360),target=new THREE.Vector3(...wideTarget);
    let distance=0;
    // Perspective makes the foreground wider than the distant expansion. Center
    // the projected occupied bounds, rather than the empty plan rectangle.
    for(let pass=0;pass<6;pass++){
      distance=0;
      for(const p of overviewPoints){
        const q=new THREE.Vector3(...p).sub(target),depth=q.dot(out);
        distance=Math.max(distance,Math.abs(q.dot(right))/(tan*aspect*.94)+depth,Math.abs(q.dot(up))/(tan*.94)+depth);
      }
      distance*=1.01;
      if(pass===5)break;
      const projected=overviewPoints.map(p=>{const q=new THREE.Vector3(...p).sub(target),depth=distance-q.dot(out);return [q.dot(right)/(depth*tan*aspect),q.dot(up)/(depth*tan)];});
      const cx=(Math.min(...projected.map(p=>p[0]))+Math.max(...projected.map(p=>p[0])))/2,
        cy=(Math.min(...projected.map(p=>p[1]))+Math.max(...projected.map(p=>p[1])))/2;
      target.addScaledVector(right,cx*distance*tan*aspect).addScaledVector(up,cy*distance*tan);
    }
    return {pos:target.clone().addScaledVector(out,distance).toArray(),target:target.toArray()};
  };
  const campusWide={...wideView(1.6,35),compact:wideView(947/850,35),portrait:wideView(.55,48)};
  wear.units(scene);
  finalizeSiteGeometry(scene);
  // The power layer's glow (src/power-glow.js), on the ground round each footprint: every data hall (the detailed two
  // and the expansion envelopes) by its IT share; the main transformers, e-houses and unit substations by their
  // share of the ledger's losses; the dry coolers or the chiller plant by the cooling overhead; the towers' fans by
  // PART_W.facility. Generators and batteries stand by, and lines carry power, so none of them glows.
  const PD = [], at = m => [m.elements[12], 0.46, m.elements[14]];   // on the unit substations' pads (top 0.45)
  hallList.forEach((h, i) => PD.push({ id: `hall-${i}`, part: 'hall', volt: 'mv', watts: hallW, at: [(hallX0 + hallX1) / 2, 0.2, (h.z0 + h.z1) / 2], size: [hallX1 - hallX0, h.z1 - h.z0], margin: 14 }));
  campusHallCells(F).slice(nHalls).forEach((c, i) => PD.push({ id: `hall-x${i}`, part: 'hall', volt: 'mv', watts: hallW, at: [c.x, 0.2, c.z], size: [c.len, c.depth], margin: 14 }));
  mptZ.forEach((z, i) => PD.push({ id: `mpt-${i}`, part: 'mpt', watts: ledgerW(model, 1, 'mpt') / Math.max(1, L.transformers), at: [mptX, 0.7, z], size: [6.8, 10.2] }));
  [-178, -122].forEach((z, i) => PD.push({ id: `ehouse-${i}`, part: 'ehouse', volt: 'mv', watts: ledgerW(model, 1, 'ehouse') / 2, at: [-378, 0.45, z], size: [13, 38] }));
  unitSubMx.forEach((m, i) => PD.push({ id: `unitsub-${i}`, part: 'unitsubs', volt: 'mv', watts: ledgerW(model, 2, 'unitsub') / Math.max(1, L.unitSubs), at: at(m), size: [2.6, 3.2] }));
  if (warm) coolerMx.forEach((m, i) => PD.push({ id: `cooler-${i}`, part: 'drycoolers', volt: 'mv', watts: model.coolMW * 1e6 / Math.max(1, L.dryCoolers), at: [m.elements[12], hallH + 0.2, m.elements[14]], size: [12, 2.6] }));
  else PD.push({ id: 'chillers', part: 'chillers', volt: 'mv', watts: model.coolMW * 1e6 * nHalls / Math.max(1, model.halls), at: [plantX, 0.2, nZ(-245)], size: [plantLen, 18], margin: 8 });
  towerRows.forEach(tz => { for (let i = 0; i < F.towerCells; i++) PD.push({ id: `tower-${tz}-${i}`, part: 'towers', volt: 'mv', watts: PART_W.facility.fans * towerW / (F.towerCells * towerRows.length), at: [15 + i * 12, 0.2, tz], size: [10, 10] }); });
  // the compound's own size against the layout the fixed views were framed on (fence 1,080 m across), and its center
  const viewK = Math.max(1, (FN.x1 - FN.x0) / 1080, (FN.z1 - FN.z0) / 580), cTarget = [-70 + dx / 2, 25, -40 + (F.dzN + F.dzS) / 2];
  const fixedView = (off, target = cTarget) => ({ pos: target.map((v, k) => v + off[k] * viewK), target });
  const hallK = Math.max(1, hallLen / 260), roofTop = hallH + 4;
  const built = {
    scene, flows, powerDraw: PD,
    cinematography: { compactPins: true, views: {
      // Base (non-extra) scenario: pos/target keep their original offset (so the opening frame is
      // unchanged) but orbit around the compound's bounding-box centre (the mean of overviewPoints'
      // corners below, [-70, 25, -40]) instead of a hand-placed point near the halls.
      campus: extra ? campusWide : { ...fixedView([600, 230, 740]), portrait: fixedView([710, 345, 830]) },
      infrastructure: extra
        // from the southeast over the expansion grid, fitted to every building like the opening view
        ? { ...wideView(1.6, 35, [.45, .62, .75]), portrait: wideView(.55, 48, [.45, .62, .75]) }
        : { ...fixedView([760, 452, 840], [cTarget[0] + 10, 18, cTarget[2] - 10]), portrait: fixedView([1180, 912, 1450], [cTarget[0] + 10, 18, cTarget[2] - 10]) },
      primary: { pos: [-420, 320, 570], target: [-30, 13, -80], compact: { pos: [-560, 460, 780], target: [-30, 13, -80] }, portrait: { pos: [-710, 670, 990], target: [-30, 13, -80] } },
      arrival: { pos: [-250, 60, sZ(335)], target: [-80, 8, sZ(105)], portrait: { pos: [-370, 125, sZ(475)], target: [-90, 8, sZ(120)] } },
    } },
    camera: extra
      ? { ...campusWide, near: 0.2, far: Math.max(9000, span * 6), min: 3, max: Math.max(2600, span * 3.2) }
      : { ...fixedView([600, 230, 740]), near: 0.2, far: 9000, min: 3, max: 2600 * viewK,
        portrait: fixedView([710, 345, 830]) },
    hotspots: {
      line: { pos: [-990, 50, towerZ], view: { pos: [-1100, 120, 40], target: [-800, 30, -150] } },
      substation: { pos: [-500, 22, -150], view: { pos: [-360, 120, 60], target: [-480, 5, -150] } },
      mpt: { pos: [-418, 16, -150], view: { pos: [-388, 23, -112], target: [-418, 6, -150] } },
      ehouse: { pos: [-378, 8, -150], view: { pos: [-320, 40, -60], target: [-380, 2, -150] } },
      ...(L.gensets ? {
        gensets: { pos: [eX(320), 10, -190], view: { pos: [eX(440), 90, -60], target: [eX(320), 0, -150] } },
        fuel: { pos: [eX(397), 9, -100], view: { pos: [eX(480), 50, -40], target: [eX(397), 0, -100] } },
      } : {}),
      bess: batteryYard ? { pos: [eX(350), 6, -150], view: { pos: [eX(480), 120, -10], target: [eX(350), 0, -150] } } : { pos: [-316, 6, 75], view: { pos: [-250, 60, 170], target: [-315, 0, 75] } },
      // Skim along the row so the pad-mounts, not the hall wall behind them, fill the frame.
      unitsubs: { pos: [hcx, 5, hallA.z1 + 10], view: { pos: [hcx - 40, 8, hallA.z1 + 32], target: [hcx, 2, hallA.z1 + 7] } },
      hall: { pos: [hcx, roofTop, hallAz], view: { pos: [hcx + 160 * hallK, 170 * hallK, hallA.z1 + 245 * hallK], target: [hcx, 10, hallA.z1 + 5] } },
      ...(warm ? { drycoolers: { pos: [Math.min(60, hcx), roofTop, hallAz], view: { pos: [Math.min(60, hcx) + 60, hallH + 48, hallA.z1 + 35], target: [Math.min(60, hcx), hallH - 2, hallAz] } } } : { chillers: { pos: [plantX, 13, nZ(-245)], view: { pos: [plantX + 70, 70, nZ(-160)], target: [plantX - 10, 5, nZ(-250)] } } }),
      ...(towerRows.length ? {
        towers: { pos: [45, 13, nZ(-275)], view: { pos: [110, 60, nZ(-200)], target: [70, 5, nZ(-275)] } },
      } : {}),
      fiber: { pos: [fiberA[0], 3, fiberA[1]], view: { pos: [-171, 14, sZ(273)], target: [-150, 0.8, sZ(239)] } },
      security:{pos:[-96,4.2,sZ(232)],view:{pos:[-140,20,sZ(290)],target:[-103,3,sZ(241)]}},
      ops:{pos:[opsAnt.x,opsAnt.roofY+3,opsAnt.z],view:{pos:[hallX0-89,42,hallAz+85],target:[hallX0-14,8,hallAz]}},
    },
    dataFlows, heatFlows, layers: { data: dataGroup },
    heatHotspots: {
      ...(warm ? { drycoolers: { pos: [Math.min(60, hcx), roofTop, hallAz], view: { pos: [Math.min(60, hcx) + 80, hallH + 68, hallA.z1 + 65], target: [Math.min(60, hcx), hallH + 3, hallAz] } } } : { chillers: { pos: [plantX, 13, nZ(-245)], view: { pos: [plantX + 70, 70, nZ(-160)], target: [plantX - 10, 5, nZ(-250)] } } }),
      ...(towerRows.length ? {
        towers: { pos: [45, 13, nZ(-275)], view: { pos: [110, 60, nZ(-200)], target: [70, 20, nZ(-275)] } },
      } : {}),
      plume: { pos: [hcx, hallH + 48, hallAz], view: { pos: [hcx + 220 * hallK, 160 * hallK, hallA.z1 + 205 * hallK], target: [hcx, hallH + 18, hallA.z1 + 15] } },
      reuse: { pos: [reuseSkid[0], 7, reuseSkid[1] + 4], view: { pos: [reuseSkid[0] - 30, 20, reuseSkid[1] + 40], target: [reuseSkid[0] + 4, 3, reuseSkid[1]] } },
    },
    dataHotspots: {
      fiber: { pos: [fiberA[0], 3, fiberA[1]], view: { pos: [-171, 14, sZ(273)], target: [-150, 0.8, sZ(239)] } },
      dci: { pos: [hutA[0], 6, hutA[1]], view: { pos: [-130, 40, sZ(290)], target: [hutA[0], 0, hutA[1]] } },
      lineterm: lineTerm.hotspot,
      ...(nHalls > 1 ? { interhall: { pos: [-45, 3, -58], view: { pos: [40, 70, 60], target: [-45, 0, -58] } } } : {}),
      ...(nHalls > 1 ? { ductbank: { pos: [-54, 1.1, -90], view: { pos: [-57.2, 1.9, -87.4], target: [-54, 0.45, -89.2] } } } : {}),
      hall: { pos: [hcx, roofTop, hallAz], view: { pos: [hcx + 160 * hallK, 170 * hallK, hallA.z1 + 245 * hallK], target: [hcx, 10, hallA.z1 + 5] } },
      border:{pos:[borderX,4.2,borderZ],view:{pos:[borderX+16,24,borderZ-52],target:[borderX,2,borderZ-1]}},
      longhaul: { pos: [fiberA[0], 3, sZ(520)], view: { pos: [200, 260, sZ(900)], target: [-150, 0, sZ(420)] } },
    },
    look: { env: 'sky', envIntensity: 0.75, exposure: 1.08, bloom: 0.7, threshold: 1.4, ao: 0, grain: 0.006, vignette: 0.18, dof: true },
    update(t, dt) {
      if (sun.castShadow) sun.shadow.needsUpdate = true;
      woodlandMotion(t); gardenMotion(t);
      reuseGroup.visible = globalThis.document?.body?.dataset.mode === 'heat';
      if (!quality.reduced) { campusSky.userData.drift(t); groundCover.update(t); }
      fans.update(t);
      moverGroups.forEach(m => m.update(t));
      plumeUpdates.forEach(u => u(t));
    },
  };
  // Nameplates and hazard signs on the main transformers and switchgear e-houses (electrical-marks.js).
  campusMarks(scene, model, { mptX, mptZ, ehouses: [[-378, -178], [-378, -122]] });
  campusSigns(scene, { halls: hallList, hallX0, hallX1, fibers: [fiberA, fiberB], height: hallH });
  attachFlowRibbons(built, { width: 2.4, glow: 5.8, brightness: 2.65, mobile: quality.mobile });
  campusConcrete(scene, { mobile: quality.mobile });   // kerbs: the concrete's finish near the ground (campus-paving.js); the merged static parts have it under their wear
  // Render tiers: one function tells everything that hangs on them, in this order: the grass blades (campus-ground.js),
  // the trees (campus-landscape.js), the wear (campus-wear.js), the chain-link (campus-fence.js), the lamps' light
  // (campus-lamplight.js) and the detailed cars and trucks (campus-vehicles.js). The blades, the near tree, the lamp
  // light and the detailed vehicles are for the two best tiers; the middle tree, the wear, the chain-link, the shade at
  // the foot of things (campus-grounding.js) and the paving's years of use (campus-paving.js) for the third too. Add a new follower here, never beside it.
  built.setRenderTier = tier => { groundCover.setRenderTier(tier); campusGrove.setTier(tier); wear.setTier(tier); fencing.setTier(tier); lampLight.setTier(tier); nearVehicles.setTier(tier); grounding.setTier(tier); setPavingTier(tier); };
  // From the stage each frame: how near the ground the camera is, and its height (soft-focus.js). The lamps' light comes
  // up with the first; with the second the 34.5 kV routes' wide tubes and the halos on the paving thin out (a desktop).
  const tubes = quality.mobile ? [] : flows.filter(f => f.cls === 'mv' && f.trail).map(f => ({ material: f.trail.material, opacity: f.trail.material.opacity }));
  let thinned = 1;
  built.nearGround = (near, height = Infinity) => {
    lampLight.near(near); nearVehicles.near(near);
    if (quality.mobile) return;
    const { trail, glow } = lowRoutes(height);
    built.powerGlow?.setNear(glow);
    if (trail !== thinned) { thinned = trail; for (const { material, opacity } of tubes) material.opacity = opacity * trail; }
  };
  return built;
}
