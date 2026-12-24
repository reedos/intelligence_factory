import { managedRoute, FIBER_JACKET, HALL_RUNWAY } from './fiber-routing.js';
import { attachFlowRibbons } from '../flow-ribbons.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { SiteBuilder as Builder, preloadSiteConstruction, finalizeSiteGeometry, hasSiteConstruction } from './site-blender-construction.js';
// Scene 2: power room & data hall, drawn as a section cut. Units are meters.
import { THREE, MAT, mtx, flow, laneFlow, insulator, canvasTex, sky, person, glowMat as kitGlowMat, textSprite, spinners, surfaceDetail } from '../kit.js';
import { panelFinish, SHELL_WALL, SHELL_DECK } from './panel-finish.js';
import { preloadCampusCatalog, hasCampusCatalog, campusCatalogBuilder, campusCatalogRotor, campusCatalogInstances } from './campus-blender-catalog.js';
import { preloadHallFinish, hasHallFinish, hallFinishInstances } from './hall-blender-finish.js';
import { preloadPeople, hasPeople, personBuild, peopleInstances } from './people.js';
import { buildBreakout, multimodeTabKeys } from './hall-breakout.js';
import { stepShare, stepBack } from './hall-step-back.js';
import { AISLE_KIT, coldAisles, fittingXs } from './hall-aisle-plan.js';
import { hallFloor, tileMirror } from './hall-floor.js';
import { preloadAisleKit, addAisleKit } from './hall-aisle-kit.js';
import { aisleLook, AISLE_TONE } from './hall-aisle-look.js';
import { preloadRackFronts, rackFrontMaps, rackFrontLedSpots, rackFrontLedSize } from './hall-rack-fronts.js';
import { preloadRackFibers, addRackFibers } from './hall-rack-fibers.js';
// options: { model, quality } from the stage; the tests call preload() bare
// The aisles' kit is dressing: if its file does not come, the hall opens without it and the next visit asks again.
export const preload=options=>Promise.all([preloadCampusCatalog(),preloadSiteConstruction(),preloadHallFinish(),preloadPeople('hall'),preloadAisleKit(options).catch(()=>null),preloadRackFronts(options),preloadRackFibers(options)]);
import { rbox, bundle, blinkers, lamps, plumes, movers, floorMirror } from '../fx.js';
import { printDecals, textTexture, printTexture, limitPrints, SANS } from './print-kit.js';
import { switchLabel, labelLines } from './lid-labels.js';
import { OSFP } from './osfp-size.js';
import { RACK } from './nvl72-layout.js';
import { HALL_SLICE, hallSliceFor } from './hall-slice.js';
import { paintNvlFace, paintH100Face, FACE, FACE_H100 } from './hall-rack-face.js';
import { CPO_SWITCH, CPO_RACK, cpoInHall } from './cpo-switch.js';
import { hallMarks } from './electrical-marks.js';
import { hallPipeMarks } from './cooling-marks.js';
import { hallIds, cduPlates } from './site-signs.js';
import { RACK_FRONT, rackFiberPlan } from './hall-rack-fiber-plan.js';
import { tagHeat, balanceHeat, heatIntensity, heatWeight, PART_W } from '../heat.js';
import { ledgerW } from '../power-glow.js';
import { FABRICS } from '../model/engine.ts';
// The two tables an area light is shaded with, made once for the page. init() makes a new pair each time it is called, and
// nothing frees the old one: every change of chip left 128 KB on the graphics card (12/24/2026).
let tabled = false;
const areaLightTables = () => { if (!tabled) { RectAreaLightUniformsLib.init(); tabled = true; } };

// Cabinet front textures (drawn once).
function frontTex(kind) {
  const W = 256, H = 512;
  return canvasTex(W, H, (g, w, h) => {
    // the rack faces are the rack level's elevation, painted from its layout records (hall-rack-face.js)
    if (kind === 'rack') paintNvlFace(g, w, h);
    else if (kind === 'rackH100') paintH100Face(g, w, h);
    else if (kind === 'sst') {
      g.fillStyle = '#d0d4d7'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8d9398'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#0e1d2a'; g.fillRect(60, 50, 136, 70); g.fillStyle = '#d8f04a'; g.fillRect(72, 64, 70, 8); g.fillStyle = '#45c6ff'; g.fillRect(72, 82, 50, 6);
      g.fillStyle = '#aeb3b7'; for (let y = 170; y < h - 30; y += 11) g.fillRect(24, y, w - 48, 5);
    } else if (kind === 'inrow') {
      g.fillStyle = '#26292e'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1a1c20'; for (let y = 30; y < h - 30; y += 9) g.fillRect(16, y, w - 32, 5);
      g.fillStyle = '#0e1d2a'; g.fillRect(70, 40, 116, 50); g.fillStyle = '#4c8dff'; g.fillRect(80, 54, 50, 7);
    } else if (kind === 'swgr') {
      g.fillStyle = '#c4c8cb'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8d9398'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
      for (let i = 0; i < 3; i++) { const y = 40 + i * 150; g.fillStyle = '#b2b7bb'; g.fillRect(24, y, w - 48, 120); g.fillStyle = '#2b2f34'; g.fillRect(70, y + 20, w - 140, 50); g.fillStyle = i === 0 ? '#e0483c' : '#3fbf6a'; g.fillRect(40, y + 90, 14, 14); g.fillStyle = '#e9d44a'; g.fillRect(w - 64, y + 90, 26, 14); }
    } else if (kind === 'ups') {
      g.fillStyle = '#2a2e34'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#20252b'; for (let y = 180; y < h - 20; y += 10) g.fillRect(20, y, w - 40, 5);
      g.fillStyle = '#0e1d2a'; g.fillRect(60, 50, 136, 80); g.fillStyle = '#45c6ff'; g.fillRect(70, 62, 60, 8); g.fillRect(70, 80, 90, 5); g.fillStyle = '#5cf29a'; g.fillRect(70, 96, 40, 5);
    } else if (kind === 'batt') {
      g.fillStyle = '#23272d'; g.fillRect(0, 0, w, h);
      for (let y = 30; y < h - 30; y += 44) { g.fillStyle = '#31363d'; g.fillRect(16, y, w - 32, 36); g.fillStyle = '#5cf29a'; g.fillRect(w - 40, y + 14, 8, 8); }
    } else if (kind === 'cdu') {
      g.fillStyle = '#d3d6d8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0e1d2a'; g.fillRect(60, 60, 136, 90); g.fillStyle = '#4c8dff'; g.fillRect(72, 76, 50, 8); g.fillStyle = '#ff5a6e'; g.fillRect(72, 94, 70, 8);
      g.fillStyle = '#b3b8bc'; for (let y = 200; y < h - 30; y += 12) g.fillRect(24, y, w - 48, 6);
    } else if (kind === 'net') {
      // network rack: 1U blanking panels, two horizontal cable managers either side of the switch units
      // (the switch chassis and patch panel are geometry drawn over this face); representative
      g.fillStyle = '#101216'; g.fillRect(0, 0, w, h);
      const row = y => (2.25 - y) / 2.2 * h, U = .04445 / 2.2 * h;
      for (let y = row(2.25); y < h; y += U) { g.fillStyle = '#16191e'; g.fillRect(10, y + 1, w - 20, U - 2); g.fillStyle = '#1d2127'; g.fillRect(10, y + 1, w - 20, 1); }
      for (const y of [1.76, 1.48]) {
        const top = row(y + .022); g.fillStyle = '#0a0b0d'; g.fillRect(8, top, w - 16, U);
        g.fillStyle = '#23272e'; for (let x = 14; x < w - 14; x += 12) g.fillRect(x, top + 2, 6, U - 4);
      }
      g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
    } else if (kind === 'storage') {
      // JBOD-style 2U drive shelves: dense grids of small drive bays, no NVLink switches, no coolant gear
      g.fillStyle = '#15171b'; g.fillRect(0, 0, w, h);
      const U = h / 48;
      for (let s = 0; s < 12; s++) {
        const y = s * U * 4;
        g.fillStyle = '#1c1f24'; g.fillRect(6, y + 2, w - 12, U * 4 - 4);
        g.fillStyle = '#0b0c0e'; g.fillRect(6, y + 2, w - 12, 3);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 12; c++) {
          const bw = (w - 24) / 12, bx = 12 + c * bw, by = y + 7 + r * (U * 2 - 2);
          g.fillStyle = '#2a2e35'; g.fillRect(bx, by, bw - 3, U * 2 - 6);
          g.fillStyle = (c + r + s) % 7 === 0 ? '#ff8a3d' : '#5cf29a'; g.fillRect(bx + 2, by + U * 2 - 9, 4, 3);
        }
      }
      g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
    } else if (kind === 'cpu') {
      // plain 1U CPU server faces: head / login / scheduler nodes, no GPU faceplate, no drive-bay grid
      g.fillStyle = '#121418'; g.fillRect(0, 0, w, h);
      const U = h / 48;
      for (let i = 0; i < 43; i++) {
        const y = U * (2 + i * 1.06);
        g.fillStyle = '#1d2026'; g.fillRect(8, y, w - 16, U - 2);
        g.fillStyle = '#2a2e35'; g.fillRect(8, y, w - 16, 3);
        for (let d = 0; d < 2; d++) { g.fillStyle = '#0b0c0e'; g.beginPath(); g.arc(24 + d * 16, y + U / 2, U * 0.28, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = i % 9 === 0 ? '#ffb347' : '#5cf29a'; g.fillRect(w - 26, y + U / 2 - 1.5, 5, 3);
      }
      g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
    }
  });
}
// The shared Blender PLANE / BOX_SIX_FACES modules that finalizeSiteGeometry() swaps in carry V running
// top-down while canvas textures keep flipY=true, so every front graphic rendered upside down (UPS/CDU
// displays at knee height, switchgear rows inverted, NVL72 rows off the NVL_FACE relief). Re-orient V on
// each vertical face so its top edge samples the top of the canvas. Idempotent: a face that already reads
// top-up is left alone, so this stays correct if the shared module is fixed at the source.
function uprightFaceUVs(scene) {
  const seen = new Set();
  scene.traverse(o => {
    const module = o.isMesh && o.geometry.userData.blender?.module;
    if ((module !== 'PLANE' && module !== 'BOX_SIX_FACES') || seen.has(o.geometry)) return;
    seen.add(o.geometry);
    const g = o.geometry, pos = g.attributes.position, uv = g.attributes.uv, idx = g.index;
    if (!uv) return;
    const total = idx ? idx.count : pos.count;
    const groups = g.groups.length ? g.groups : [{ start: 0, count: total }];
    for (const { start, count } of groups) {
      const verts = new Set();
      for (let i = start; i < start + count; i++) verts.add(idx ? idx.getX(i) : i);
      let top = -1, bottom = -1, yMin = Infinity, yMax = -Infinity;
      for (const v of verts) {
        const y = pos.getY(v);
        if (y > yMax) { yMax = y; top = v; }
        if (y < yMin) { yMin = y; bottom = v; }
      }
      if (yMax - yMin < 1e-6) continue;                                                              // horizontal face
      if (uv.getY(top) >= uv.getY(bottom)) continue;                                                 // already upright
      for (const v of verts) uv.setY(v, 1 - uv.getY(v));
    }
    uv.needsUpdate = true;
  });
}
/** A phone's picture is at most 1.5 times its screen's width, so its printed marks are drawn at half the size: the hall's
 *  rack labels, switch faces and pipe marks alone took 105 MB of a phone's memory at a desktop's (12/23/2026). */
export function build(options) {
  const restore = limitPrints(options.quality?.mobile ? 2048 : Infinity);
  try { return buildHall(options); } finally { restore(); }
}
function buildHall({ quality, model }) {
  const dc = model.power.id === 'dc800', air = model.cooling.id === 'air', nvl = model.accel.gpusPerRack === 72;
  const itV = dc ? 'hvdc' : 'lv';
  const scene = new THREE.Scene();
  scene.add(sky('#020305', '#05080d', '#0b111a', 800));
  // Architectural cutaway lighting: broad cool fill keeps cabinet construction legible;
  // the warm ceiling fixtures remain the visible light sources, without burying services in black.
  // Relit 12/22/2026 with the same eight lights (LIGHT below). The fittings carry more: the rear fixtures five and four
  // times what they gave, the two aisle rails twelve times, hung at the strip lamps' height over the lamps' whole run.
  // The hemisphere and the key went up as well (0.67 and 1.65 before), since over half of the opening frame is the dark
  // stage and the hall has to carry the frame's brightness. The key stops at 1.8. Above 2.0 the polished pipes on the
  // back wall bloom to white from the opening view, and a camera that looks back toward the key (from the back wall,
  // over the rows) sees its highlight on every polished pipe: the DGX H100 hall has the most pipe overhead, and from
  // there it had six times the blown pixels of before the relight with the key at 2.0. The key's direction is what
  // makes that (below), so 1.8 only eases it. The edge light went down from 0.5 to 0.32: the white cabinet roofs now
  // sit close under white, and its glint on them, seen from the front-left over the DGX H100 rows, had grown from a
  // thin streak to a blown patch 25 times the size. The fill stays at 0.48: it stands low in the south-east, and more
  // of it is a white glare on the containment's glazed roof for any camera that looks its way (the rack uplinks'
  // view). What the hemisphere cannot know, that an aisle between two rows gets less of the room's light than open
  // floor, the floor's own light map supplies (hall-floor.js).
  const LIGHT = { hemisphere: 1.2, key: 1.8, fill: 0.48, edge: 0.32, rearHall: 16, rearRoom: 14, rail: 26 };
  scene.add(new THREE.HemisphereLight(0xaabed1, 0x20262b, LIGHT.hemisphere));
  const key = new THREE.DirectionalLight(0xe4edff, LIGHT.key);
  // The key comes in more across the rows and a little lower than it did (it stood at -40, 60, 45): a row's shadow now
  // reaches the foot of the next row, so no strip of it lies in a cold aisle, striped by the trays overhead. The
  // aisles' floor is lit by their lamps; the key shapes the section from outside.
  key.position.set(-28, 55, 60); key.target.position.set(0, 0, -2);
  // Soft to a texel and a half and no more: at three, the filter reached past what the bias covers on a face this key grazes (the
  // coolant units' west sides, the pipes' elbows) and shaded it with itself, a fine cross-hatch (12/23/2026). The frame
  // is fitted to the building and the yard's substations, so a texel is 22 mm (it was 25).
  if (quality.shadows) { key.castShadow = true; key.shadow.mapSize.set(4096, 4096); Object.assign(key.shadow.camera, { left: -56, right: 34, top: 25, bottom: -32, near: 10, far: 180 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.04; key.shadow.radius = 1.5; }
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xadc2d5, LIGHT.fill); fill.position.set(40, 18, 60); scene.add(fill);
  // Raised to ~40 deg: at the old ~15 deg its mirror angle matched the low close-up cameras (CDU, fan wall,
  // busway), so it painted a glare hotspot on flat cabinet tops, tray and floor.
  const edgeLight=new THREE.DirectionalLight(0xffddba,LIGHT.edge);edgeLight.position.set(30,34,-30);edgeLight.target.position.set(4,1,0);scene.add(edgeLight,edgeLight.target);

  const flows = [], dataFlows = [], heatFlows = [];
  const S = new Builder(), N = new Builder();
  // One glowing material for each color and strength (12/22/2026). kit.js's glowMat makes a new one on every call and
  // the builders merge by material, so each status light was a mesh of its own: 36 of them, drawn in three passes a
  // frame. Nothing changes one of these after it is made (the layers switch groups, not materials).
  const glows = new Map();
  const glowMat = (css, k = 1.4, opacity = 1) => { const id = `${css} ${k} ${opacity}`; if (!glows.has(id)) glows.set(id, kitGlowMat(css, k, opacity)); return glows.get(id); };
  // What the view's camera decides: the building above the cutaway, the aisles' fine detail, how strong the overlays
  // are at eye level. Each asks through this one list, run from scene.onBeforeRender (set below the shell). A watcher
  // gets { p, inside, fine }: the camera's position, whether it stands inside the hall's footprint, and whether the
  // frame rate affords fine detail (render tiers 0 to 2; phones start below them).
  // `eye` is how far the camera is an aisle visitor's: 1 below EYE.full meters over the data hall's floor, 0 from EYE.none
  // up, outside the hall and in the power room. `nearTop` is the height under which the aisles' fine detail is drawn.
  const viewWatch = [], viewState = { p: null, inside: false, fine: !quality.mobile, eye: 0, nearTop: 5.9 };
  // the overlays' shares at eye level (set at the end of build): full effect below `full` meters of camera height, none
  // from `none` up, and none within `edge` meters of the walls' line, so walking in does not step
  const EYE = { full: 2.3, none: 3.1, edge: 1.5, floorGlow: 0.92,
    // each layer's pulses and lines: [opacity, width, brightness]. The data and the heat layer are the ones a visitor picks:
    // their lines are drawn over what they run inside (`over` meters nearer the camera: a fiber's jacket, a 140 mm pipe;
    // they have their full width `at` meters away), solid but not so bright that the bloom takes them, and the dressing
    // steps back for them (hall-step-back.js)
    flows: { pulse: 0.8, dash: [0.7, 0.8, 1], halo: [0.4, 0.8, 1] },
    // The DGX H100's fiber runs behind the racks, so an aisle has only the drops at its far end and what shows over the
    // roofs: nothing closes up there, and they keep their width to the end of the row
    dataFlows: model.accel.id === 'h100' ? { pulse: 0.6, dash: [1, 1.5, 0.5], halo: [6, 1.5, 0.8], over: 0.05, at: 24 }
      : { pulse: 0.7, dash: [1, 1.1, 0.43], halo: [6, 1.1, 0.5], over: 0.05, at: 6 },
    heatFlows: { pulse: 1, ...(model.accel.id === 'h100' ? { dash: [1, 1.6, 1.3], halo: [1.5, 1.6, 1.4] } : { dash: [1, 1.9, 2.4], halo: [1.5, 1.9, 2.6] }), over: 0.13, at: 14 },   // the water's lines are half as bright from the overview
    heatBack: 0,                         // the heat layer's cooled air needs no backing near by: the floor is dark there
    racks: 0.85, reach: [1.2, 2.6],      // the racks' own part view keeps this much of the pulses: they are what it is about
    glowAbove: 1.25 };                   // and from above the glow is stronger: the floor it lies on is a lighter gray than the slab it was tuned on
  const X0 = -35, X1 = 25, Z0 = -18, Z1 = 18, WALL_H = 7.5, PART = -12;
  viewWatch.push(v => {
    const p = v.p, ramp = THREE.MathUtils.smoothstep;
    v.eye = v.inside ? (1 - ramp(p.y, EYE.full, EYE.none)) * ramp(Math.min(p.x - PART, X1 - p.x, p.z - Z0, Z1 - p.z), 0, EYE.edge) : 0;
    v.water = heatFlows[0]?.group.visible && !dataFlows[0]?.group.visible ? v.eye : 0;   // and in the heat layer: what hangs in front of the water overhead steps aside
  });

  const look = aisleLook(viewWatch, quality);             // what an aisle visitor sees and the opening view does not (hall-aisle-look.js)

  // ---------- network faceplates: pluggable OSFP modules, or one CPO switch with on-chassis MPO + ELS ----------
  // Sources: research/interconnect-sources.md section 2 (Scale-out): DSP pluggables ~17 W (800G DR8) to ~25-30 W
  // (1.6T); LPO saves ~40-50%; NVIDIA Quantum-X/Spectrum-X Photonics (CPO) is 4x fewer lasers via external laser
  // sources and, as of its August 2026 update, 5x power efficiency (up from an initial 3.5x); Broadcom Davisson
  // (Tomahawk 6 CPO) is 3.5 W per 800G port of optics.
  const moduleMetal = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.28, metalness: 0.85 });
  const pullTabMat = new THREE.MeshStandardMaterial({ color: 0x101215, roughness: 0.55, metalness: 0.1 }); pullTabMat.name = 'Laser module pull handle';
  // NVIDIA marks its single-mode modules (2xDR4, DR4, 2xFR4) with a yellow pull tab, multimode with a tan one (the
  // breakout's, hall-breakout.js); the tabs here were black until 12/03/2026. A material of its own, apart from the
  // co-packaged-optics chassis' black pull handles.
  const smTabMat = new THREE.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.55, metalness: 0.05 }); smTabMat.name = 'Single-mode pull tab (yellow)';
  // Single-mode MPO-12/APC connector shells are green, the colour that marks the angled-polish connector; aqua is the
  // multimode jacket marking (hall-breakout.js, header: the published NVIDIA parts). Was aqua 0x2fb6c9, which read as
  // multimode on single-mode cords. The green is the one hall-breakout.js already uses for its APC shells.
  const mpoBody = new THREE.MeshStandardMaterial({ color: 0x3fae4a, roughness: 0.45, metalness: 0.05, name: 'MPO-12/APC shell (green), single-mode' });
  const elsMetal = new THREE.MeshStandardMaterial({ color: 0xbcc2c9, roughness: 0.3, metalness: 0.7 });
  // Glare (12/23/2026). The relit key stands in the south, so a camera over the rows that looks back toward it saw the
  // key's mirror image on every glossy level surface: a white haze over the cabinet roofs and the busways, a hard glint
  // along the overhead pipes (the DGX H100 hall has the most of them). Counted on the picture, the frame's share over
  // 245 of 255 from behind the rows was 0.29 % on both halls, against 0.004 % and 0.011 % before the relight. These
  // three finishes are rougher in this hall only: the busway's (its own copy of the aluminium already), the coolant
  // pipes' (a copy of the kit's pipe steel, which the tray level also uses and keeps) and the cabinets' frame and roof
  // (instanced() below: the catalog's steel, copied for each call). Mill-finish and painted parts, not polished ones.
  const GLARE = { busway: 0.55, pipe: 0.55, pipeSky: 0.6, cabinet: 0.6, ring: 0.6 };
  const busway = MAT.alu.clone(); busway.name = 'Busway and bus duct'; busway.roughness = GLARE.busway;   // the IT power flows ride inside it
  const pipeSteel = MAT.pipeSteel.clone(); pipeSteel.roughness = GLARE.pipe; pipeSteel.envMapIntensity = GLARE.pipeSky;   // under the bloom's threshold from the riser's view, where the mains glowed along their length
  const dropCable = MAT.black.clone(); dropCable.name = 'Rack drop cable';
  const guideRing = moduleMetal.clone(); guideRing.name = 'Fiber guide ring'; guideRing.roughness = GLARE.ring;   // satin: at 0.28 one flared white in the close view of a front
  const patchTerm = MAT.darkSteel.clone(); patchTerm.name = 'Fiber patch termination';   // a fiber passes through its connector
  const fiberJacket = new THREE.MeshStandardMaterial({ color: FIBER_JACKET, roughness: 0.5, metalness: 0.1 }); fiberJacket.name = 'Optical fiber jacket'; look.tint(fiberJacket, { color: AISLE_TONE.jacket }); look.tint(guideRing, { color: AISLE_TONE.ring });   // the flows ride inside it (tools/flow-audit.mjs conduit)
  // the rack uplinks' own copy: at eye level each stood before its rack's 3 mm strands as a 12 mm pipe with an elbow
  const riserJacket = quality.mobile ? fiberJacket : look.slim(look.tint(fiberJacket.clone(), { color: AISLE_TONE.jacket }), .0032, 2.3);   // a phone draws no strands: its riser stays as it is, in one length and one draw
  const networkPorts = new Map(), fiberRoutes = [];
  let tanTabs = new Set();                             // multimode modules (hall-breakout.js) carry their own tan pull tab
  const portLedItems = [];                              // link LEDs on the switch ports (the racks keep ledItems)
  const mmLidLabels = [];                               // multimode (2xSR4) modules print their own class
  const lidLabels = [];                                 // printed lid labels, one per pluggable module (lid-labels.js)
  // Switch chassis drawn at true size with pluggable OSFP modules (22.58 mm wide x 13 mm tall, OSFP MSA).
  // 400G fabrics: Quantum-2 QM9700, 1U (43.6 mm) x 438 mm, 32 OSFP cages (nvidia-quantum2-qm9700-specs).
  // 800G and up: Quantum-X800 Q3400, 4U (177.8 mm) x 438 mm, 72 OSFP cages (nvidia-xdr-switch-specs,
  // nvidia-quantum-x800-switches). Cage arrangement and the chassis count per rack are representative.
  const bigSwitch = model.accel.nicGbps >= 800;
  const SWITCH_FORMS = { qm9700: { h: .0436, rows: 2, cols: 16 }, q3400: { h: .1778, rows: 4, cols: 18 }, tor: { h: .0436, rows: 1, cols: 16 } };
  function switchChassis(cx, cz, fs, form, yb, ports) {
    const { h, rows, cols } = SWITCH_FORMS[form], faceZ = cz + fs * 0.6, pitchX = .0235, pitchY = .0172;
    const yc = yb + h / 2;
    N.box(.438, h - .002, .012, MAT.darkSteel, cx, yc, faceZ + fs * .006);                  // chassis face
    N.box(.018, h - .006, .006, MAT.black, cx - .209, yc, faceZ + fs * .015);                 // mounting ears
    N.box(.018, h - .006, .006, MAT.black, cx + .209, yc, faceZ + fs * .015);
    portLedItems.push({ p: [cx - .2, yc + h / 2 - .008, faceZ + fs * .02], color: '#5cf29a', rate: .6 });   // status LED
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const bank = form === 'q3400' ? (r < 2 ? -1 : 1) * .012 : 0;
      const x = cx + (c - (cols - 1) / 2) * pitchX, y = yc + (r - (rows - 1) / 2) * pitchY + bank;
      N.box(OSFP.w, OSFP.h, .02, moduleMetal, x, y, faceZ + fs * .02);                           // OSFP module, ~18 mm proud
      const mm = tanTabs.has(`${cx}:${cz}:${ports.length}`);
      (mm ? mmLidLabels : lidLabels).push({ p: [x, y + OSFP.h / 2, faceZ + fs * .02], face: 'top', yaw: fs > 0 ? 0 : Math.PI });
      if (!mm) N.box(.004, .0035, .03, smTabMat, x, y - .0045, faceZ + fs * .027);     // pull tab (multimode modules carry a tan one)
      ports.push({ point: [x, y, faceZ + fs * .03], f: fs, cx, i: ports.length, under: yb - .012 });
      portLedItems.push({ p: [x + .008, y + .0047, faceZ + fs * .0305], color: (r + c) % 3 ? '#5cf29a' : '#ffb347', rate: 0.35 + ((r * cols + c) * 0.37) % 1.2 });
    }
  }
  // Printed chassis face: port numbers in the gaps above each cage and, where the face has room, the model name
  // (Quantum-X800 Q3400 in the band over its ports; QM9700 up the narrow strip beside the first column). One texture
  // per chassis form, laid on the face just behind the modules. Numbering order is representative.
  const facePrints = new Map();
  const SWITCH_NAMES = { q3400: 'Quantum-X800 Q3400', qm9700: 'QM9700' };
  function faceTexture(form) {
    const { h, rows, cols } = SWITCH_FORMS[form], W = 4096, H = Math.round(W * h / .438), k = W / .438, pitchX = .0235, pitchY = .0172;
    return printTexture(W, H, (g) => {
      g.fillStyle = '#c3c8ce'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `600 ${Math.round(.0032 * k)}px ${SANS}`;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const bank = form === 'q3400' ? (r < 2 ? -1 : 1) * .012 : 0;
        const x = (c - (cols - 1) / 2) * pitchX, y = (r - (rows - 1) / 2) * pitchY + bank + .0065 + .0021;
        g.fillText(String(c * rows + (rows - 1 - r) + 1), W / 2 + x * k, H / 2 - y * k);
      }
      const name = SWITCH_NAMES[form];
      if (form === 'q3400') { g.fillStyle = '#a3aab2'; g.font = `600 ${Math.round(.0095 * k)}px ${SANS}`; g.fillText(name, W / 2, H / 2 - .066 * k); }
      else if (name) { g.save(); g.translate(W / 2 - .194 * k, H / 2); g.rotate(-Math.PI / 2); g.font = `600 ${Math.round(.0075 * k)}px ${SANS}`; g.fillText(name, 0, 0); g.restore(); }
    });
  }
  function pluggableFace(cx, cz, fs, { forms, y0 }) {
    const ports = [];
    let yb = y0;
    for (const form of forms) {
      switchChassis(cx, cz, fs, form, yb, ports);
      if (!facePrints.has(form)) facePrints.set(form, []);
      facePrints.get(form).push({ p: [cx, yb + SWITCH_FORMS[form].h / 2, cz + fs * 0.6 + fs * .012], n: [0, 0, fs] });
      yb += SWITCH_FORMS[form].h + .0009;
    }
    networkPorts.set(`${cx}:${cz}`, ports); return ports;
  }
  // the co-packaged optics switch, drawn with the Quantum-X Photonics Q3450's published front-panel counts (cpo-switch.js):
  // CPO_SWITCH.mpo MPO ports fed by CPO_SWITCH.els removable external light-source (ELS) modules (lambda-q3450-unboxing).
  // Adapter size is to scale (~13 x 8 mm); the arrangement is representative, and follows no one product's drawing.
  // In service since 12/16/2026 (cpo-switch.js CPO_HALLS): the switch is 4U (nvidia-q34xx-manual, ordering information),
  // and its four UDQ4 liquid couplings and its 48 V DC busbar input are on its rear panel (lambda-q3450-unboxing, the
  // rear-panel caption), so its front carries the fiber and the lasers only. Every MPO port takes a cable; each column's
  // eight cables dress down as one bundle into a 1U brush-strip pass-through under the switch. Ears with captive screws
  // either side. Until 12/16 the hall drew one comparison switch, not deployed, as an 8U stack with a 2U coolant panel of
  // four capped couplings on its front. Returns the ports a hall route can leave from (portDrop), one per corner column.
  const mpoCable = MAT.black.clone(); mpoCable.name = 'MPO connector boot';
  const mgmtCord = new THREE.MeshStandardMaterial({ color: 0x2f6fb5, roughness: .55, metalness: .05, name: 'Management patch cord (blue)' }); look.tint(mgmtCord, { color: AISLE_TONE.cord });
  const cpoDrawn = { switches: 0, mpoAdapters: 0, laserModules: 0 };                        // what cpoFace drew, for scene.userData.cpoSwitch
  function cpoFace(cx, cz, fs, yf) {
    cpoDrawn.switches++;
    const faceZ = cz + fs * 0.6, plateZ = faceZ + fs * .018, frontZ = faceZ + fs * .033, U = .04445;
    const yb = yf - 2.5 * U, fz = frontZ + fs * .003, colX = c => cx + (c - (CPO_SWITCH.mpoCols - 1) / 2) * .0225 + fs * .012;
    N.box(.4826, 5 * U, .03, MAT.darkSteel, cx, yf - U / 2, plateZ);                        // chassis body over its 4U and the strip's 1U
    for (const s of [-1, 1]) {                                                              // rack ears, a captive screw at each unit's holes
      N.box(.019, 5 * U - .002, .003, MAT.galv, cx + s * .2318, yf - U / 2, frontZ + fs * .0015);
      for (let u = 0; u < 5; u += 1) N.cylZ(.0035, .003, MAT.darkSteel, cx + s * .2318, yb - U / 2 + (u + .5) * U, frontZ + fs * .0045, 8);
    }
    // 1U brush-strip pass-through
    N.box(.44, U - .0016, .002, MAT.darkSteel, cx, yb, frontZ + fs * .001);
    N.box(.4, .016, .006, MAT.black, cx, yb, frontZ + fs * .005);
    for (let k = 0; k < 40; k++) N.box(.0016, .015, .002, MAT.rack, cx - .195 + k * .01, yb, frontZ + fs * .009);
    // 4U switch face
    N.box(.44, 4 * U - .0016, .003, elsMetal, cx, yf, frontZ + fs * .0015);
    const bundleZ = frontZ + fs * .052, ports = [];
    for (let c = 0; c < CPO_SWITCH.mpoCols; c++) {
      const x = colX(c);
      for (let r = 0; r < CPO_SWITCH.mpoRows; r++) {                                         // the MPO adapters, 8 x 18, each with its cable in
        const y = yf - .068 + r * .0135;
        N.box(.0135, .0085, .012, MAT.black, x, y, fz + fs * .006); cpoDrawn.mpoAdapters++;
        N.box(.011, .0065, .016, mpoBody, x, y, fz + fs * .02);                              // the plugged connector's shell (green, APC)
        N.box(.007, .0052, .012, mpoCable, x, y, fz + fs * .034);                            // its boot
        N.pipe([x, y, fz + fs * .04], [x, y - .007, bundleZ], .0016, fiberJacket, { sides: 5 });   // the cable, down into its column's bundle (an open sleeve: its ends are in the boot and the bundle)
      }
      const top = yf - .068 + (CPO_SWITCH.mpoRows - 1) * .0135 - .007;
      N.pipeRoute([[x, top, bundleZ], [x, yb + .004, bundleZ], [x, yb, frontZ + fs * .006]], .0042, fiberJacket, { capEnd: false });   // the column's bundle, down to the strip and through the brushes (capped at its top; its foot is in the strip)
    }
    for (const c of [0, CPO_SWITCH.mpoCols - 1]) ports.push({ point: [colX(c), yb, bundleZ + fs * .004], f: fs, cx, i: ports.length, under: yb - U / 2 - .012, noBoot: true });
    for (let i = 0; i < CPO_SWITCH.els; i++) {                                              // the hot-swap ELS modules
      const x = cx + (i - (CPO_SWITCH.els - 1) / 2) * .0225 + fs * .012, y = yf + .056;
      N.box(.019, .05, .02, elsMetal, x, y, fz + fs * .01); cpoDrawn.laserModules++;
      N.box(.012, .006, .012, pullTabMat, x, y - .028, fz + fs * .026);                    // pull handle
      N.box(.004, .004, .004, glowMat('#ffb347', 1.3), x + .005, y + .018, fz + fs * .0215);
    }
    // management cluster at the face's left (two RJ45, a USB, a status LED) and a blank label strip over it; the two
    // RJ45 take their patch cords, which drop to the strip with the fiber
    for (const [dy, w] of [[-.03, .016], [-.008, .016], [.012, .012]]) N.box(w, .012, .004, MAT.black, cx - fs * .2, yf + dy, fz + fs * .002);
    for (const dy of [-.03, -.008]) {
      N.box(.012, .009, .014, mgmtCord, cx - fs * .2, yf + dy, fz + fs * .011);
      N.strut([cx - fs * .2, yf + dy, fz + fs * .018], [cx - fs * .2 - fs * .004 * (dy < -.01 ? 1 : -1), yb + .004, bundleZ], .0022, mgmtCord, 5);
    }
    N.box(.004, .004, .003, glowMat('#5cf29a', 1.1), cx - fs * .2, yf + .03, fz + fs * .0015);
    N.box(.03, .012, .001, MAT.white, cx - fs * .2, yf + .07, fz + fs * .0005);
    portLedItems.push({ p: [cx - fs * .2, yf + .03, fz + fs * .003], color: '#5cf29a', rate: .6 });   // status LED, blinking as the pluggable chassis' do
    return ports;
  }
  // Physical jackets and particles use one route definition. Network and rack
  // drops rise beside the face, then pass over the raceway rim before landing.
  function fiberPath(points,kind,{count=6,size=.035,particles=true,radius=.006,audit,lit=true}={}) {
    const pts=managedRoute(points,.075);
    // open sleeves end to end, capped at the route's two ends (site-blender-construction.js pipeRoute). A rack's uplink is
    // in two lengths, cut where it rises past its patch termination: the one before its rack's front has its own jacket
    const up=kind==='rack-to-leaf'&&riserJacket!==fiberJacket?pts.findIndex((p,i)=>i>0&&pts[i-1][1]<2.5&&p[1]>=2.5):-1;
    if(up>0){
      const a=pts[up-1],b=pts[up],t=(2.5-a[1])/(b[1]-a[1]),cut=a.map((v,i)=>v+(b[i]-v)*t);
      N.pipeRoute([...pts.slice(0,up),cut],radius,riserJacket,{capEnd:false});N.pipeRoute([cut,...pts.slice(up)],radius,fiberJacket,{capStart:false});
    }else N.pipeRoute(pts,radius,fiberJacket);
    const rackLink=kind==='rack-to-leaf';
    const f=flow(pts,'eth',{count:particles?count:0,speed:rackLink?2.4:1.6,size,k:1.4,trail:false,...(audit?{audit}:{})});
    f.group.userData.fiberRoute=kind;
    // for a camera in an aisle a route is its fiber, lit (flow-ribbons.js ribbonSkin): as thick as the jacket that is drawn
    // there. In a leaf rack's bundle, where every rack of the row ends, only the few `lit` ones are; the rest stay yellow
    const skin=pts.slice(1).map((p,i)=>{const q=pts[i];return !lit&&Math.min(p[0],q[0])>leafX-.3?0:up>0&&i<up&&Math.max(p[1],q[1])<2.6?.0042:radius;});
    f.ribbonSkin=skin;
    if(rackLink){
      f.group.userData.rackFiberUplink=true;
      // All bundles carry moving ribbons. Sample only the extra 3D particle
      // cores; a zero-count Flow contributes no individual particle draw.
      const ribbonCount=Math.ceil(f.len/(quality.mobile?2.3:1.6))*2;
      f.ribbonCount=ribbonCount;f.ribbonIntensity=.65;
      // The hall line represents a fiber bundle with separate Tx/Rx strands,
      // not a claim that a parallel-optics strand carries both directions.
      const back=flow([...pts].reverse(),'eth',{count:0,speed:2.4,size,k:1.4,trail:false,...(audit?{audit}:{})});
      back.ribbonSkin=[...skin].reverse();back.ribbonCount=ribbonCount;back.ribbonIntensity=.55;
      back.group.userData.rackFiberReturn=true;
      back.group.userData.fiberRoute='rack-return';
      dataFlows.push(back);
    }
    dataFlows.push(f);
    const route={kind,points:pts,start:pts[0],end:pts.at(-1),animated:true,particleCores:particles};
    fiberRoutes.push(route);return route;
  }
  // The strands of a leaf rack's two bundles that an aisle visitor sees lit: two a bundle, of the layer that stands in front
  // (portDrop's lanes and layers) and with no other of that layer touching them, as far apart as they come.
  function litStrands(ports) {
    const lit=new Set();
    for(const s of [-1,1]){
      const front=ports.map((p,i)=>({i,lane:i%10,s:Math.sign(p.point[0]-p.cx)||1})).filter(p=>p.s===s&&p.i%3===2);
      const free=front.filter(p=>front.every(q=>q===p||Math.abs(q.lane-p.lane)>1)),from=(free.length?free:front).sort((p,q)=>p.lane-q.lane);
      for(const p of [from[0],from.at(-1)])if(p)lit.add(p.i);
    }
    return lit;
  }
  function portDrop(port,rowZ) {
    const [x,y,z]=port.point,fs=port.f;
    if(!port.noBoot)N.box(.012,.008,.02,mpoBody,x,y,z+fs*.01);                       // connector boot (a CPO port's cable is drawn plugged in already)
    if(port.cx===undefined)return [[x,y,z+fs*.026],[x,y,z+fs*.12],[x,HALL_RUNWAY.entryY,z+fs*.12],
      [x,HALL_RUNWAY.entryY,rowZ],[x,HALL_RUNWAY.cableY,rowZ]];
    // Jumpers drop below the chassis, dress sideways to the vertical cable manager at the nearer rack edge, then rise there,
    // leaving the switch face readable; each strand keeps its own lane in the manager.
    const side=Math.sign(x-port.cx)||1,lane=(port.i%10)*.007,mx=port.cx+side*(.232-lane),mz=z+fs*(.07+(port.i%3)*.012);
    // under the chassis, then sideways; a bottom-row jumper still drops 45 mm first so its turn keeps a G.657.A2 radius
    const low=Math.min(port.under,y-.045)-(port.i%4)*.006;
    // a manager lane right under the spine-to-frames runway rises beside it, then crosses over its rim at entry height
    const sx=rowX0+4.8,rise=rx=>{const under=Math.abs(rx-sx)<.17&&mz>10.48&&mz<14.22,ux=under?sx+(Math.sign(rx-sx)||1)*.2:rx;
      return {ux,tail:[[ux,HALL_RUNWAY.entryY,mz],...(under?[[rx,HALL_RUNWAY.entryY,mz]]:[]),[rx,HALL_RUNWAY.entryY,rowZ],[rx,HALL_RUNWAY.cableY,rowZ]]};};
    // An edge port already beside its manager lane goes straight to it at port height instead of dipping under the
    // chassis and hairpinning back up (that U-turn bent the jumper below 7.5 mm).
    if(Math.abs(mx-x)<.03){const r=rise(x);return [[x,y,z+fs*.026],[x,y,mz],...(r.ux!==x?[[r.ux,y,mz]]:[]),...r.tail];}
    if(Math.abs(mx-x)<.06){const r=rise(mx);return [[x,y,z+fs*.026],[x,y,mz],[r.ux,y,mz],...r.tail];}
    const r=rise(mx);return [[x,y,z+fs*.026],[x,y,mz],[x,low,mz],[r.ux,low,mz],...r.tail];
  }
  function rackDrop(k) {
    const h100=model.accel.id==='h100',fs=h100?-k.f:k.f,y=h100?1.108:1.333375;
    const x=k.x+.20,z=k.z+fs*(.62+RDZ),rail=k.x+.255;   // RDZ: the rack's front is nearer the row centerline than the 1.2 m these offsets were typed for
    N.box(.026,.017,.035,moduleMetal,x,y,z);
    N.box(.014,.009,.022,mpoBody,x,y,z+fs*.025);
    if(h100){
      // Rear-port DGX H100 racks: the leads turn back through the rear door into the rack's own rear cable manager,
      // rise inside it and leave through a brush grommet in the roof, so nothing pierces the hot-aisle roof
      // (it spans the aisle from each rack's rear face). The manager inside the cabinet is not drawn.
      const zr=k.z+fs*(.55+RDZ);
      N.box(.05,.012,.05,patchTerm,rail,2.306,zr);                                            // roof brush grommet
      return {points:[[x,y,z+fs*.036],[x,y,z+fs*.07],[rail,y,z+fs*.07],[rail,y,zr],[rail,2.36,zr],
        [rail,HALL_RUNWAY.entryY,zr],[rail,HALL_RUNWAY.entryY,k.z],[rail,HALL_RUNWAY.cableY,k.z]],
        audit:{within:[[k.x-.31,0,Math.min(k.z+fs*(.5+RDZ),k.z+fs*(.71+RDZ)),k.x+.31,2.32,Math.max(k.z+fs*(.5+RDZ),k.z+fs*(.71+RDZ))]],why:'through the rear door into the rack, up its rear cable manager to the roof grommet'}};
    }
    N.box(.025,.035,.018,patchTerm,rail,2.327,k.z+fs*(.70+RDZ));
    { const L=RACK_FRONT.label,d=L.stand-RACK_FRONT.cabinet+.003;N.box(L.halfWidth*2+.004,L.y1-L.y0+.004,d,MAT.darkSteel,k.x,(L.y0+L.y1)/2,k.z+k.f*(L.stand-d/2)); }   // the holder the rack's label stands on
    N.box(.004,1.08,.012,MAT.darkSteel,rail+.016,1.81,k.z+fs*(.708+RDZ));
    for(let yy=1.4;yy<2.31;yy+=.18)N.box(.032,.006,.012,guideRing,rail,yy,k.z+fs*(.712+RDZ));   // the riser's fibers pass through these
    return {points:[[x,y,z+fs*.036],[x,y,z+fs*.10],[rail,y,z+fs*.10],
      [rail,2.34,k.z+fs*(.70+RDZ)],[rail,HALL_RUNWAY.entryY,k.z+fs*(.70+RDZ)],
      [rail,HALL_RUNWAY.entryY,k.z],[rail,HALL_RUNWAY.cableY,k.z]]};
  }

  // ---------- site, slab, walls (section cut) ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({color:0x05070a,roughness:.88,metalness:.02})); ground.name='Hall dark studio surround'; ground.rotation.x = -Math.PI / 2; ground.position.y = -0.35; ground.receiveShadow = true; scene.add(ground);   // below the site pad, never flush with it
  // the site pad reaches 22 m west of the wall, under the two columns of unit substations (power blocks below)
  S.slab(X1 - X0 + 32, 0.3, Z1 - Z0 + 14, new THREE.MeshStandardMaterial({color:0x131a22,roughness:.52,metalness:.15}), (X0 - 22 + X1 + 10) / 2, -0.3, 0);
  // the floor: pale tiles in the data hall, the plain slab in the power room, and on both the strip lamps' light and
  // the cabinets' shade from one generated map (hall-floor.js; it gets the layout below, once the rows are placed)
  const floor = hallFloor({ rect: [X0, Z0, X1, Z1], part: PART, mobile: quality.mobile });
  S.slab(X1 - X0, 0.35, Z1 - Z0, floor.material, (X0 + X1) / 2, -0.2, 0);            // floor slab
  const cut = MAT.concrete, cutTop = glowMat('#d9dde2', 0.9);
  if(hasHallFinish())scene.add(hallFinishInstances('SERVICE_WALL',[mtx((X0+X1)/2,0,Z0-.15)]));
  else S.slab(X1 - X0 + 0.6, WALL_H, 0.3, MAT.wall, (X0 + X1) / 2, 0, Z0 - 0.15);          // back wall
  // every wall but the back one is cut at 3.2 m, like a section drawing; cut faces are lit
  const CUT_H = 3.2;
  const cutWall = (w, d, x, z) => { S.slab(w, CUT_H, d, MAT.wall, x, 0, z); N.slab(w, 0.02, d, cutTop, x, CUT_H, z); };
  cutWall(0.3, Z1 - Z0, X0 - 0.15, 0);                                                  // west exterior wall
  cutWall(0.3, Z1 - Z0, X1 + 0.15, 0);                                                  // east wall
  cutWall(0.3, 14, PART, Z0 + 7); cutWall(0.3, 12, PART, Z1 - 6);                       // partition with an opening
  S.slab(X1 - X0 + 0.6, 1.0, 0.3, cut, (X0 + X1) / 2, 0, Z1 + 0.15);                  // front wall, cut low
  N.slab(X1 - X0 + 0.6, 0.02, 0.3, cutTop, (X0 + X1) / 2, 1.0, Z1 + 0.15);
  // roof steel only along the back wall, cut short
  if(!hasHallFinish())for (let x = X0 + 3; x < X1; x += 6) N.box(0.14, 0.5, 3, MAT.darkSteel, x, WALL_H - 0.25, Z0 + 1.5);
  // Architectural panel reveals and slim kick plates on the uncut back wall.
  // These are finishes, not utility runs; neutral material keeps flow colors unambiguous.
  const wallTrim = new THREE.MeshStandardMaterial({ color: 0x515f6b, roughness: .48, metalness: .45 });
  for (let x = X0 + 1.5; x < X1; x += 3) N.box(.026, WALL_H - .35, .028, wallTrim, x, WALL_H / 2, Z0 + .012);
  N.box(X1 - X0, .17, .034, wallTrim, (X0 + X1) / 2, .16, Z0 + .015);

  // ---------- power room: the A side's power blocks (hall-slice.js; 10/30/2026 hardware audit) ----------
  // One block feeds the A busway runs of 16 racks (two groups, ≈2.1 MW at 131 kW): a 2.5 MVA unit substation outside the
  // west wall, then in one lineup a four-section 480 V switchboard, eight battery cabinets, two UPS modules, a 480 → 415 V
  // transformer and a 415 V panel whose feeders leave overhead for the rows. Twelve blocks carry the 192 racks once (the
  // A side); the B runs are fed from a mirror room beyond the back wall, not drawn. Lineups face the front (+z), their
  // fronts on one line, 2.96 m apart: aisles of 1.46 m in front of the 1.5 m-deep sections (NEC 110.26 asks 0.9-1.2 m
  // of working space at 480 V). Section sizes: Eaton Magnum DS (eaton-magnum-ds-dg019004en), Liebert EXL S1 1,200 kVA
  // (vertiv-liebert-exl-s1-site-planning), Vertiv HPL P1 (vertiv-hpl-p1); the transformer cabinet is representative.
  const BLK = { x0: -31.9, z0: -16.5, pitch: 2.96 };
  const blockZ = k => BLK.z0 + k * BLK.pitch, blockFront = k => blockZ(k) + .75;
  // the lineup, west to east: [kind, count, width, height, depth]; on 800 V DC the UPS modules are solid-state
  // transformers (size not public), the batteries sit on the DC bus and no 480 → 415 V transformer is needed
  const LINEUP = dc
    ? [['swgr', HALL_SLICE.blockSwgr, .9, 2.3, 1.5], ['batt', HALL_SLICE.blockBatt, .6, 2.0, 1.1], ['ups', HALL_SLICE.blockUps, 1.1, 2.3, 1.0], ['panel', HALL_SLICE.blockPanel, .9, 2.3, 1.5]]
    : [['swgr', HALL_SLICE.blockSwgr, .9, 2.3, 1.5], ['batt', HALL_SLICE.blockBatt, .6, 2.0, 1.1], ['ups', HALL_SLICE.blockUps, 2.654, 2.009, .914], ['xfmr', HALL_SLICE.blockXfmr, 2.4, 2.3, 1.5], ['panel', HALL_SLICE.blockPanel, .9, 2.3, 1.5]];
  const slotX = {}; { let x = BLK.x0; for (const [kind, n, w] of LINEUP) { slotX[kind] = { x0: x, n, w }; x += n * w; } slotX.end = x; }
  const panelX = slotX.panel.x0 + slotX.panel.w / 2, upsX = i => slotX.ups.x0 + (i + .5) * slotX.ups.w;
  const blocks = Array.from({ length: HALL_SLICE.blocks }, (_, k) => ({ k, z: blockZ(k), front: blockFront(k),
    us: { x: k % 2 ? -50 : -42, z: blockZ(k) } }));                // unit substations in two columns, alternating
  // ---------- unit substations outside the west wall ----------
  const feederAudit = { within: [] };
  const busDuct = MAT.alu.clone(); busDuct.name = 'Low-voltage bus duct';   // the 480 V flows ride inside it
  const feederCable = MAT.black.clone(); feederCable.name = 'Feeder cable bundle';   // the 415 V feeders ride inside it
  const DUCT_Y = 2.2, DUCT_IN_Y = 2.9, DUCT_RISE_X = X0 - 1.0;   // the duct rises outside the wall, so it crosses the room's west aisle at 2.65 m
  // Draw calls: every block repeats the same substation and the same routes, so the substations are one instanced
  // group and each kind of route is one lane flow (one pulse mesh and one trail mesh for all twelve blocks), audited
  // lane by lane (tools/flow-audit.mjs, auditLanes). 12/03/2026: the hall drew 2,092 calls a frame against 1,246
  // before the power blocks, because each block added its own copies.
  const unitSubMx = [], mvFeedLanes = [], mvFeedBoxes = [], ductLanes = [];
  for (const { us, z } of blocks) {
    const throatX = us.x + 1.74;
    S.slab(5.8, 0.3, 5.8, MAT.concrete, us.x, 0, us.z);
    if (hasHallFinish()) unitSubMx.push(mtx(us.x, 0, us.z));
    else {
      S.slab(2.6, 2.3, 2.4, MAT.ansi61, us.x, 0.3, us.z);
      for (let f = 0; f < 9; f++) { N.slab(0.05, 1.6, 0.7, MAT.ansi61, us.x - 1.1 + f * 0.27, 0.6, us.z - 1.55); N.slab(0.05, 1.6, 0.7, MAT.ansi61, us.x - 1.1 + f * 0.27, 0.6, us.z + 1.55); }
      for (const dz of [-0.7, 0, 0.7]) insulator(N, us.x - 0.9, 2.6, us.z + dz, 0.6, 0.08, MAT.porcelain, { sheds: 4 });
      S.slab(1.2, 0.8, 1.6, MAT.ansi61, us.x + 1.6, 1.4, us.z);                            // LV throat
    }
    // bus duct: out of the throat, up beside the wall, through it at 2.9 m and over the west aisle into the top of the
    // block's main switchgear section
    const mainX = slotX.swgr.x0 + slotX.swgr.w / 2;
    S.box(DUCT_RISE_X - throatX + .3, 0.5, 0.6, busDuct, (throatX + DUCT_RISE_X + .3) / 2, DUCT_Y, z);
    S.box(0.6, DUCT_IN_Y - DUCT_Y, 0.6, busDuct, DUCT_RISE_X, (DUCT_Y + DUCT_IN_Y) / 2, z);
    S.box(mainX + .3 - DUCT_RISE_X + .3, 0.5, 0.6, busDuct, (DUCT_RISE_X - .3 + mainX + .3) / 2, DUCT_IN_Y, z);
    S.box(0.5, DUCT_IN_Y - .25 - 2.3, 0.5, busDuct, mainX, (2.3 + DUCT_IN_Y - .25) / 2, z);   // throat into the section roof
    N.box(.04, .8, .9, MAT.darkSteel, X0 - .32, DUCT_IN_Y, z);                                  // wall sleeve flange
    for (let u = throatX + 1.6; u < DUCT_RISE_X - .6; u += 2.6) {                              // strut supports
      for (const dz of [-.35, .35]) N.box(.05, DUCT_Y - .25, .05, MAT.galv, u, (DUCT_Y - .25) / 2, z + dz);
      N.box(.08, .05, .84, MAT.galv, u, DUCT_Y - .275, z);
    }
    for (const dz of [-.35, .35]) N.box(.05, DUCT_IN_Y - .25, .05, MAT.galv, DUCT_RISE_X - .45, (DUCT_IN_Y - .25) / 2, z + dz);
    // the 34.5 kV feeder arrives buried in the site slab and rises into the primary cabinet
    mvFeedLanes.push([[us.x - 4.2, -0.2, us.z + .4], [us.x - 2.35, -0.2, us.z + .4], [us.x - 2.35, 1.1, us.z + .4], [us.x - 1.7, 1.1, us.z + .4]]);
    mvFeedBoxes.push([us.x - 4.5, -0.35, us.z - 1, us.x - 2, 0.01, us.z + 1]);
    // 480 V (DC: medium voltage) out of the throat, along the duct into the main section
    ductLanes.push([[throatX, DUCT_Y, z], [DUCT_RISE_X, DUCT_Y, z], [DUCT_RISE_X, DUCT_IN_Y, z], [mainX, DUCT_IN_Y, z], [mainX, 2.3, z]]);
  }
  if (unitSubMx.length) scene.add(hallFinishInstances('HALL_UNITSUB', unitSubMx));
  const routes = { trail: true, spread: true, auditLanes: true };   // separate routes sharing one mesh
  flows.push(laneFlow(mvFeedLanes, 'mv', { ...routes, count: 4, speed: 1.5, size: 0.11, trailR: 0.03, audit: { within: mvFeedBoxes, why: 'the 34.5 kV feeder arrives buried in the site slab' } }));
  flows.push(laneFlow(ductLanes, dc ? 'mv' : 'lv', { ...routes, count: 8, speed: 2.4, size: 0.1, trailR: 0.03 }));

  // ---------- electrical room ----------
  // rounded cabinet: a smooth painted body (merged into S, one draw call per material) plus a flat
  // textured front panel held a hair proud of the body so the two never go coplanar.
  // With the campus catalog loaded, switchgear, UPS, battery and transformer sections use its true-size assets (front +Z,
  // origin at the floor centre), which carry their own doors, cubicles, displays, plinths and handles, so nothing is
  // stretched and no painted panel or seam trim is needed; every lineup's sections of one kind share one instanced group.
  // Other sizes (the DC solid-state transformer) keep the stretched cabinet with its textured front.
  // (each section is inset a few millimetres, a different amount per kind, so neighbouring side walls and the
  // row ends that line up across rows never share a plane)
  const TRUE_SIZE = { swgr: ['HALL_SWGR_SECTION', .9, 2.3, 1.5, .010], panel: ['HALL_SWGR_SECTION', .9, 2.3, 1.5, .010], ups: ['HALL_UPS', 2.654, 2.009, .914, .014],
    batt: ['HALL_BATT', .6, 2.0, 1.1, .006], xfmr: ['HALL_LV_XFMR', 2.4, 2.3, 1.5, .012] };
  const trueSize = new Map();
  const cabinetRow = (kind, n, w, h, d, tex, x0, z, facing = 1) => {
    const bw = n * w;
    const section = (kind !== 'ups' || !dc) && TRUE_SIZE[kind];
    if (hasCampusCatalog() && section && section[1] === w && section[2] === h && section[3] === d) {
      if (!trueSize.has(section[0])) trueSize.set(section[0], []);
      for (let i = 0; i < n; i++) trueSize.get(section[0]).push(mtx(x0 + (i + .5) * w, 0, z, facing < 0 ? Math.PI : 0).scale(new THREE.Vector3((w - section[4]) / w, 1, 1)));
      return { x0, bw, h, z };
    }
    const sideColor = kind === 'swgr' || kind === 'panel' || kind === 'xfmr' || (kind === 'ups' && dc) ? 0xc3c7ca : 0x2b2f35;
    const bodyMat = new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.55, metalness: 0.22 });
    if(hasCampusCatalog()) {
      const matrices=Array.from({length:n},(_,i)=>mtx(x0+(i+.5)*w,0,z,facing<0?Math.PI:0).scale(new THREE.Vector3(w-.025,h-.02,d-.05)));
      scene.add(campusCatalogInstances('HALL_CABINET',matrices));
    } else rbox(S, bw - 0.05, h - 0.02, d - 0.05, bodyMat, x0 + bw / 2, h / 2, z, { r: 0.05, ry: facing < 0 ? Math.PI : 0 });
    const t = tex.clone(); t.repeat.set(n, 1); t.needsUpdate = true;
    // the dim hall key/fill leaves a dark cabinet graphic near-black; lift just the panel's own texture back
    // out via a low-intensity emissive map (same texture, no extra lights, no extra draw calls or shadows)
    const frontMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.2, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.22 });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.08, h - 0.06), frontMat);
    panel.position.set(x0 + bw / 2, h / 2, z + (d / 2 + 0.010) * facing);
    if (facing < 0) panel.rotation.y = Math.PI;
    panel.receiveShadow = true; scene.add(panel);
    // Representative enclosure joinery: each existing cabinet gets a physical
    // seam and recessed toe-kick, so a repeated front texture reads as a bank
    // of serviceable cabinets. These do not add equipment or routed services.
    const trimZ = z + (d / 2 + 0.025) * facing;
    for (let i = 0; i <= n; i++) N.box(0.022, h - 0.07, 0.022, MAT.darkSteel, x0 + i * w, h / 2, trimZ);
    for (let i = 0; i < n; i++) {
      const cx = x0 + (i + .5) * w;
      N.box(w - 0.04, 0.055, 0.025, MAT.black, cx, 0.033, trimZ - 0.012 * facing);
      // Recessed escutcheon and raised service handle on each existing door.
      N.box(.065, .32, .012, MAT.darkSteel, cx + w * .36, h * .48, trimZ + .006 * facing);
      N.box(.022, .23, .042, MAT.alu, cx + w * .36, h * .48, trimZ + .025 * facing);
      for (const y of [h * .18, h * .78]) N.box(.025, .075, .022, MAT.alu, cx - w * .43, y, trimZ + .012 * facing);
    }
    N.box(bw - 0.04, 0.018, 0.022, MAT.darkSteel, x0 + bw / 2, h - 0.025, trimZ);
    return { x0, bw, h, z };
  };
  const TEX = { swgr: frontTex('swgr'), ups: frontTex(dc ? 'sst' : 'ups'), batt: frontTex('batt'), cdu: frontTex(air ? 'inrow' : 'cdu'), rack: frontTex(nvl ? 'rack' : 'rackH100'), net: frontTex('net'), storage: frontTex('storage'), cpu: frontTex('cpu') };
  const texOf = { swgr: TEX.swgr, panel: TEX.swgr, xfmr: TEX.swgr, ups: TEX.ups, batt: TEX.batt };
  const LINEUP_TRAY_Y = 2.42, lineupLanes = { in: [], out: [], through: [] };
  for (const { z, front } of blocks) {
    for (const [kind, n, w, h, d] of LINEUP) cabinetRow(kind, n, w, h, d, texOf[kind], slotX[kind].x0, front - d / 2);
    // interconnect tray along the lineup roof: switchboard to UPS, UPS to transformer and panel (flows ride in its cables)
    const x0 = slotX.swgr.x0 + slotX.swgr.w * 1.5, x1 = panelX;
    for (const dz of [-.2, .2]) N.box(x1 - x0, .08, .03, MAT.galv, (x0 + x1) / 2, LINEUP_TRAY_Y, z + dz);
    // no rung where a section's cables rise into the tray (800 V DC: the two risers at the solid-state transformers)
    for (let x = x0 + .3; x < x1; x += .6) if (!(dc && [upsX(0), upsX(1)].some(u => Math.abs(u - x) < .08))) N.box(.04, .03, .4, MAT.galv, x, LINEUP_TRAY_Y - .04, z);
    N.box(x1 - x0, .06, .26, feederCable, (x0 + x1) / 2, LINEUP_TRAY_Y, z);
    for (const x of [x0, x1]) N.box(.2, LINEUP_TRAY_Y - 2.3, .2, feederCable, x, (2.3 + LINEUP_TRAY_Y) / 2, z);
    if (dc) {
      lineupLanes.in.push([[x0, 2.3, z], [x0, LINEUP_TRAY_Y, z], [upsX(0), LINEUP_TRAY_Y, z], [upsX(0), 2.3, z]]);
      lineupLanes.out.push([[upsX(1), 2.3, z], [upsX(1), LINEUP_TRAY_Y, z], [x1, LINEUP_TRAY_Y, z], [x1, 2.3, z]]);
    } else lineupLanes.through.push([[x0, 2.3, z], [x0, LINEUP_TRAY_Y, z], [x1, LINEUP_TRAY_Y, z], [x1, 2.3, z]]);
  }
  if (dc) {
    flows.push(laneFlow(lineupLanes.in, 'mv', { ...routes, count: 6, speed: 2.4, size: 0.08, trailR: 0.025 }));
    flows.push(laneFlow(lineupLanes.out, itV, { ...routes, count: 6, speed: 2.4, size: 0.08, trailR: 0.025 }));
  } else flows.push(laneFlow(lineupLanes.through, 'lv', { ...routes, count: 10, speed: 2.4, size: 0.08, trailR: 0.025 }));
  for (const [name, list] of trueSize) { const g = campusCatalogInstances(name, list); g.userData.trueSizeSection = name; scene.add(g); }

  // ---------- data hall: three contained pods, six rows ----------
  // The NVL72 rows (hall-slice.js HALL_SLICE): 600 x 1,070 mm racks in groups of eight, a 0.8 m coolant unit ahead of each
  // group. The DGX H100 rows (H100_SLICE, 10/31/2026): the rack level's 800 x 1,200 mm DGX H100 cabinet, three groups a row,
  // and a 0.6 m in-row cooler ahead of every pair of racks plus one at the row's end. Same rows, row pitch and aisles' centers.
  const SL = hallSliceFor(model.accel), pairs = SL.racksPerCooler === 2;
  const rowX0 = -7.2, groups = SL.groups, perGroup = SL.racksPerGroup, RW = SL.rackW ?? 0.6, CW = SL.coolerW ?? 0.8, GAP = 0.6;
  const rackD = SL.rackD ?? RACK.D, coolerD = SL.coolerD ?? 1.2, coolerH = SL.coolerH ?? 2.3, SW = 0.6;   // SW: the storage and control racks
  const groupW = pairs ? perGroup / 2 * CW + perGroup * RW : CW + perGroup * RW;
  const rowZs = [-11.2, -8.2, -4.6, -1.6, 2.0, 5.0];
  const RDZ = (rackD - 1.2) / 2;                        // the rack front's shift from the 1.2 m depth the hall was first typed for (rackDrop, LEDs)
  const facing = [-1, 1, -1, 1, -1, 1];
  // Overhead plan per row (TIA-942 / BICSI practice, research/design-review-rack-hall-site-2026-10-01.md): each rack's
  // front faces its cold aisle, its rear the contained hot aisle. Power rides at the rear, where the NVL72 power shelves
  // take their whips (DGX GB200 user guide: the rear carries the bus bar, manifolds and cable cartridges); the fiber
  // runway rides over the rack centerline 0.8 m higher (BICSI: 300 mm from power); the rack loop's supply and return
  // run just over the rear of the rack tops, below the busway; facility water drops into the front of each CDU, clear
  // of the runway and the busway. Offsets are in meters from the row centerline, toward the rear or the front.
  // 2N power: an A busway over each rack's rear quarter and a B busway over its front quarter, each rack taking one
  // tap from each (rack.js FEED). The fiber runway rides between them over the centerline, 0.8 m higher.
  // Rack loop (10/30/2026 hardware audit): eight racks at ≈2 L/s (qct-qoolrack-gb200: up to 130 L/min) is ≈16 L/s, so the
  // headers are NPS 5 (Ø141 mm, ≈1.2 m/s) over the first four racks of a group and NPS 4 (Ø114 mm) over the last four, not
  // the Ø70 mm drawn before (≈4-5.5 m/s); supply and return sit 0.15 m apart so the two clear each other and the A whips.
  const HALL_PLAN = { busRear: .25, busFront: .25, tapX: .12, tcsSupplyRear: .37, tcsReturnRear: .52, tcsDropX: .255, facilityFront: .48 };
  const TCS = { y: 2.52, r5: .0705, r4: .057 };
  const busZOf = r => rowZs[r] - facing[r] * HALL_PLAN.busRear, busZBOf = r => rowZs[r] + facing[r] * HALL_PLAN.busFront;
  const rackMx = [], cduMx = [], rowEnds = [];
  rowZs.forEach((z, r) => {
    let x = rowX0;
    for (let gI = 0; gI < groups; gI++) {
      for (let p = 0; p < (pairs ? perGroup / 2 : 1); p++) {
        cduMx.push({ x: x + CW / 2, z, f: facing[r] }); x += CW;
        for (let i = 0; i < (pairs ? 2 : perGroup); i++) { rackMx.push({ x: x + RW / 2, z, f: facing[r] }); x += RW; }
      }
      x += GAP;
    }
    x -= GAP;
    for (let i = 0; i < (SL.rowEndCoolers ?? 0); i++) { cduMx.push({ x: x + CW / 2, z, f: facing[r] }); x += CW; }   // the row's spare in-row cooler (N+1)
    rowEnds.push(x);
  });
  const rowX1 = rowEnds[0];
  const instanced = (w, h, d, tex, sideColor, items) => {
    // Serviceable enclosure silhouette, rather than a texture wrapped around a cube.
    // Same cabinet footprint/placement with shallow front trim; no added hardware count.
    // the cabinets' own front, baked from the rack level (hall-rack-fronts.js), where it has landed; else the painted face
    const baked = tex === TEX.rack ? rackFrontMaps(model.accel.id, quality) : null;
    const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.43, metalness: 0.3, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.12, ...baked });
    if (baked) look.rackFront(front, { face: nvl ? FACE : FACE_H100, h100: !nvl, gen: model.accel.id });
    const side = new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.34, metalness: 0.55 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x69747b, roughness: 0.31, metalness: 0.72 });
    const enclosure = hasCampusCatalog() ? campusCatalogBuilder('HALL_RACK') : new Builder();
    // the cabinet's frame and roof, rougher in the hall (GLARE above); the builder holds its own copies of the catalog's materials
    if (hasCampusCatalog()) for (const m of enclosure.parts.keys()) if (m.name === 'Mechanical brushed steel') { m.roughness = Math.max(m.roughness, GLARE.cabinet); if (tex === TEX.rack) look.tint(m, { color: AISLE_TONE.frame }); }
    if (hasCampusCatalog() && tex === TEX.rack) for (const m of enclosure.parts.keys()) if (/bronze/i.test(m.name)) look.tint(m, { color: AISLE_TONE.latch });
    if (!hasCampusCatalog()) {
    rbox(enclosure, w, h, d, side, 0, h / 2, 0, { r: 0.025 });
    for (const x of [-w / 2 + .026, w / 2 - .026]) {
      enclosure.box(.022, h - .09, .028, trim, x, h / 2, d / 2 + .009);
      for (const y of [.2, h - .2]) enclosure.box(.012, .08, .038, MAT.darkSteel, x, y, d / 2 + .024);
    }
    enclosure.box(w - .035, .036, .035, trim, 0, h - .024, d / 2 + .008);
    enclosure.box(w - .045, .07, .035, MAT.black, 0, .043, d / 2 + .007);
    }
    const matrices = items.map(it => { const matrix=mtx(it.x, 0, it.z, it.f > 0 ? 0 : Math.PI); return hasCampusCatalog()?matrix.scale(new THREE.Vector3(w/.58,h/2.3,d/1.2)):matrix; });
    scene.add(enclosure.instance(matrices));
    // the authored face relief stands on a 1.2 m cabinet's front; on a shallower one (the rack's 1.07 m) it moves back with the
    // front instead of stretching with the body, so it stays on the face texture's plane
    // (the DGX H100 face is authored at true size, 19-inch chassis inside the 800 mm cabinet, so it never stretches across)
    const reliefMx = items.map(it => { const matrix = mtx(it.x, 0, it.z, it.f > 0 ? 0 : Math.PI).multiply(new THREE.Matrix4().makeTranslation(0, 0, d / 2 - .6)); return hasCampusCatalog() ? matrix.scale(new THREE.Vector3(tex === TEX.rack && !nvl ? 1 : w / .58, h / 2.3, 1)) : matrix; });
    // phones rely on the face texture: the relief is sub-centimetre and repeats 192x. So does the baked front, whose normal
    // map carries the cabinet's own depth: the relief's dark boxes would cover it, so it stands only on the painted face.
    const computeFace=tex===TEX.rack&&hasHallFinish()&&!quality.mobile&&!baked;
    const geo = new THREE.PlaneGeometry(w - .06, h - .1); geo.translate(0, h / 2, d / 2 + (computeFace ? .032 : .003));
    if(computeFace)scene.add(hallFinishInstances(nvl?'NVL_FACE':'H100_FACE',reliefMx));
    else if(tex===TEX.storage&&hasHallFinish())scene.add(hallFinishInstances('STORAGE_FACE',reliefMx)); // representative shelf bezels over the drive-bay rows
    const m = new THREE.InstancedMesh(geo, front, items.length);
    items.forEach((it, i) => m.setMatrixAt(i, mtx(it.x, 0.0, it.z, it.f > 0 ? 0 : Math.PI)));
    m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  };
  instanced(RW - 0.02, 2.3, rackD, TEX.rack, 0x131519, rackMx);       // the rack level's cabinet (nvl72-layout.js RACK, dgx-h100-layout.js DGX_RACK.cabinet)
  // CDU / in-row cooler cabinets: rounded bodies merge straight into S (no extra draw call), the shared
  // front graphic rides as one instanced panel held proud of every body by the same gap as the electrical room.
  if (hasHallFinish()) {
    // Authored cabinet (doors, astragal, louvres, HMI, handle, roof plate): representative, see
    // build-hall-finish.py. Roof valve ports sit where the facility drops and secondary loops land.
    scene.add(hallFinishInstances(air ? 'HALL_INROW' : 'HALL_CDU', cduMx.map(it => mtx(it.x, 0, it.z, it.f > 0 ? 0 : Math.PI))));
    const ports = [];
    rowZs.forEach((z, r) => cduMx.filter(c => c.z === z).forEach(c => {
      for (const dx of [-.15, .15]) ports.push(mtx(c.x + dx, 2.3, c.z + c.f * HALL_PLAN.facilityFront));
      if (!air) for (const [rear, dx] of [[HALL_PLAN.tcsSupplyRear, -.18], [HALL_PLAN.tcsReturnRear, .18]]) ports.push(mtx(c.x + dx, 2.3, z - facing[r] * rear).scale(new THREE.Vector3(.7, .7, .7)));
    }));
    scene.add(hallFinishInstances('CDU_PORT', ports));
  } else {
    const cduH = coolerH, cduBody = new THREE.MeshStandardMaterial({ color: 0xc9ccce, roughness: 0.55, metalness: 0.25 });
    cduMx.forEach(it => rbox(S, CW - 0.02 - 0.05, cduH - 0.02, coolerD - 0.05, cduBody, it.x, cduH / 2, it.z, { r: 0.05, ry: it.f > 0 ? 0 : Math.PI }));
    const cduFront = new THREE.MeshStandardMaterial({ map: TEX.cdu, roughness: 0.5, metalness: 0.2 });
    const cduFrontGeo = new THREE.PlaneGeometry(CW - 0.02 - 0.08, cduH - 0.06); cduFrontGeo.translate(0, cduH / 2, coolerD / 2 + 0.016);
    const cduPanels = new THREE.InstancedMesh(cduFrontGeo, cduFront, cduMx.length);
    cduMx.forEach((it, i) => cduPanels.setMatrixAt(i, mtx(it.x, 0, it.z, it.f > 0 ? 0 : Math.PI)));
    cduPanels.receiveShadow = true; scene.add(cduPanels);
  }
  // hot aisle containment: glass roof and end doors per pod
  const containmentTrim = new THREE.MeshStandardMaterial({ color: 0x8799a6, roughness: .3, metalness: .72 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xa8c4dd, roughness: 0.22, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.3, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  const FLOOR_TOP = 0.15;                                // the polished slab's top (S.slab above: -0.2 to 0.15)
  const noticeMx = [];                                   // a notice plate on each door leaf (instanced below)
  for (let p = 0; p < 3; p++) {
    const za = rowZs[p * 2], zb = rowZs[p * 2 + 1], zc = (za + zb) / 2, aisle = Math.abs(zb - za) - rackD;
    const roofM = new THREE.Mesh(new THREE.BoxGeometry(rowX1 - rowX0, 0.04, aisle), glass); roofM.position.set((rowX0 + rowX1) / 2, 2.35, zc); scene.add(roofM);
    for (const x of [rowX0 - 0.02, rowX1 + 0.02]) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.3, aisle), glass); d.position.set(x, 1.15, zc); scene.add(d);
      N.box(0.06, 2.3, 0.06, MAT.darkSteel, x, 1.15, zc - aisle / 2); N.box(0.06, 2.3, 0.06, MAT.darkSteel, x, 1.15, zc + aisle / 2); N.box(0.06, 0.06, aisle, MAT.darkSteel, x, 2.33, zc);
      N.box(0.05, 2.24, 0.05, MAT.darkSteel, x, 1.15, zc);                                // center mullion: two door leaves, not one sheet of glass
      N.box(0.03, 0.22, 0.05, MAT.black, x, 1.05, zc - aisle / 4); N.box(0.03, 0.22, 0.05, MAT.black, x, 1.05, zc + aisle / 4); // door handles
      // Representative sliding end doors: an aluminium frame round each leaf (top and bottom rails, a
      // kick plate) and an overhead track the leaves hang from, so the doors read as doors, not glass sheets.
      const out = x < rowX0 ? -1 : 1;
      for (const lz of [zc - aisle / 4, zc + aisle / 4]) {
        N.box(.045, .04, aisle / 2 - .07, MAT.alu, x + out * .004, 2.23, lz);
        N.box(.045, .16, aisle / 2 - .07, MAT.alu, x + out * .004, FLOOR_TOP + .08, lz);   // bottom rail and kick plate, on the floor (it was drawn from 0.02: 3 cm of it showed)
        for (const e of [-1, 1]) N.box(.045, 2.1, .04, MAT.alu, x + out * .004, 1.16, lz + e * (aisle / 4 - .055));
      }
      N.box(.07, .05, aisle + .1, MAT.darkSteel, x + out * .07, 2.285, zc);                       // top track
      // Door hardware the Unreal build added (11/19/2026), at this drawing's weight: on each leaf a floor guide (a base
      // plate with two cheeks either side of the bottom rail), a soft-close damper on the track's face (body, rod, end
      // stop) and a notice plate on the glass. Representative.
      for (const lz of [zc - aisle / 4, zc + aisle / 4]) {
        const away = Math.sign(lz - zc);
        N.box(.11, .005, .07, MAT.galv, x + out * .004, FLOOR_TOP + .0025, lz + away * (aisle / 4 - .14));
        for (const e of [-1, 1]) N.box(.008, .03, .05, MAT.galv, x + out * .004 + e * .031, FLOOR_TOP + .02, lz + away * (aisle / 4 - .14));
        N.cylZ(.011, .26, MAT.galv, x + out * .117, 2.285, lz + away * .1, 10);
        N.cylZ(.004, .12, MAT.nickel, x + out * .117, 2.285, lz - away * .09, 8);
        N.box(.022, .03, .02, MAT.darkSteel, x + out * .114, 2.285, lz - away * .16);
        noticeMx.push(mtx(x + out * .0212, 1.62, lz, out * Math.PI / 2));
      }
      for (const lz of [zc - aisle / 4, zc + aisle / 4]) for (const e of [-1, 1]) N.box(.03, .07, .03, MAT.darkSteel, x + out * .045, 2.25, lz + e * aisle / 8); // hangers
    }
    for (let x = rowX0; x <= rowX1; x += 1.2) N.box(0.04, 0.05, aisle, containmentTrim, x, 2.37, zc);
    for (const z of [zc - aisle / 2, zc + aisle / 2]) N.box(rowX1 - rowX0, .05, .04, containmentTrim, (rowX0 + rowX1) / 2, 2.37, z);
    // Restrained floor wayfinding and a door header make each existing pod legible.
    const signMap = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#263740'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#dbe8ec'; g.font = '600 28px sans-serif'; g.textAlign = 'center';
      g.fillText(`POD ${String(p + 1).padStart(2, '0')}`, w / 2, 42);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .31), new THREE.MeshStandardMaterial({ map: signMap, roughness: .5 }));
    // on a header panel standing on the door track (the track's top is at 2.31, its front face 0.125 out from the row
    // end). Until 12/03/2026 the sign hung at 2.12, 0.05 out: through the door hangers and over the leaves' top rails.
    N.box(.012, .33, 1.27, MAT.darkSteel, rowX1 + .02 + .099, 2.475, zc);
    sign.rotation.y = Math.PI / 2; sign.position.set(rowX1 + .02 + .1055, 2.475, zc); scene.add(sign);
  }
  {
    const noticeTex = canvasTex(600, 210, (g, w, h) => {
      g.fillStyle = '#eceeee'; g.fillRect(0, 0, w, h); g.strokeStyle = '#121416'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#003e7e'; g.fillRect(13, 13, w - 26, 58);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = '700 46px sans-serif'; g.fillText('NOTICE', w / 2, 44);
      g.fillStyle = '#121416'; g.font = '700 38px sans-serif'; g.fillText('HOT AISLE CONTAINMENT', w / 2, 111); g.font = '700 44px sans-serif'; g.fillText('KEEP DOOR CLOSED', w / 2, 165);
    });
    const notices = new THREE.InstancedMesh(new THREE.PlaneGeometry(.3, .105), new THREE.MeshStandardMaterial({ map: noticeTex, roughness: .6, name: 'Containment door notice plate' }), noticeMx.length);
    noticeMx.forEach((m, i) => notices.setMatrixAt(i, m)); notices.name = 'Containment door notices'; scene.add(notices);
  }
  // ---------- overhead busway: one run a side over every group of eight racks (10/30/2026 hardware audit) ----------
  // A run carries one group, 8 × 131 kW ≈ 1,540 A at 415 V (pf 0.95), inside a 1,600 A copper plug-in busway, drawn at
  // Square D's I-Line II size for that rating, 6.7 × 5.9 in (squared-iline2-osp0094). Each run is end-fed over the
  // group's coolant unit from a feeder cable in the row's tray above it; the tray rides 0.3 m clear below the fiber runway
  // (BICSI). A runs come from the power room's blocks over the partition, B runs from the B room beyond the back wall.
  // Each rack takes a multi-circuit tap-off a side with one whip per power shelf (bizlink-nvl72-whip): four a side for
  // GB200/GB300, two for Vera Rubin, one cord for a DGX H100 rack (hall-slice.js whipsPerSide).
  const BUS = { y: 3.5, w: .17, h: .15 }, TRAY_Y = 3.92, TRUNK_Y = 4.4, B_TRUNK_Y = 4.9, A_TRUNK_X = -13.3, B_TRUNK_X = -10.2, A_DROP_X = -9.3, B_DROP_X = -9.7;
  const whips = HALL_SLICE.whipsPerSide(model.accel), tapAsset = whips === 4 ? 'TAPOFF4' : whips === 2 ? 'TAPOFF2' : 'TAPOFF';
  const tapW = whips === 1 ? .30 : .14 + .08 * whips, tapUnder = BUS.y - BUS.h / 2, whipTop = tapUnder - .245 - .02;
  const tap = glowMat(dc ? '#d8f04a' : '#ff8a3d', 0.9);
  // Authored tap-off units carry the voltage colour on a label band only (the box itself is grey steel);
  // joint-pack covers at mid-run and threaded-rod trapeze hangers that also carry the feeder tray. Representative.
  const tapMx = new Map(), jointMx = [];
  const tapOff = (x, z, asset = tapAsset) => {
    if (!hasHallFinish()) { N.box(asset === tapAsset ? tapW : .3, 0.2, 0.15, tap, x, tapUnder - .1, z); return; }
    if (!tapMx.has(asset)) tapMx.set(asset, []);
    tapMx.get(asset).push(mtx(x, tapUnder, z));
  };
  const groupX = gI => rowX0 + gI * (groupW + GAP);
  // a cable ladder along one axis, rails and rungs, with its feeder cables lying on the rungs
  const ladder = (a, b, width, cable = true) => {
    const [ax, ay, az] = a, [bx, , bz2] = b, alongX = Math.abs(bx - ax) > Math.abs(bz2 - az), len = alongX ? Math.abs(bx - ax) : Math.abs(bz2 - az);
    if (len < .05) return;
    const cx = (ax + bx) / 2, cz = (az + bz2) / 2;
    for (const s of [-1, 1]) alongX ? N.box(len, .08, .025, MAT.galv, cx, ay + .01, cz + s * width / 2) : N.box(.025, .08, len, MAT.galv, cx + s * width / 2, ay + .01, cz);
    for (let t = .3; t < len; t += .6) alongX ? N.box(.04, .025, width, MAT.galv, Math.min(ax, bx) + t, ay - .04, cz) : N.box(width, .025, .04, MAT.galv, cx, ay - .04, Math.min(az, bz2) + t);
    if (cable) alongX ? N.box(len, .05, width * .6, feederCable, cx, ay, cz) : N.box(width * .6, .05, len, feederCable, cx, ay, cz);
  };
  const runs = [];                                     // every busway run: what the marks and the plan record read
  const feedLanes = { A: [], B: [] }, runLanes = [], dropLanes = { A: [], B: [] };   // one lane flow per kind and side, as for the blocks
  rowZs.forEach((z, r) => {
    for (const [side, bz] of [['A', busZOf(r)], ['B', busZBOf(r)]]) {
      const dropX = side === 'A' ? A_DROP_X : B_DROP_X;
      // the row's feeder tray over its busway, from the drop at the row end to the last group's end feed
      ladder([dropX, TRAY_Y, bz], [groupX(groups - 1) + .25, TRAY_Y, bz], .24);
      N.box(.24, side === 'A' ? TRUNK_Y - TRAY_Y : B_TRUNK_Y - TRAY_Y, .16, feederCable, dropX, ((side === 'A' ? TRUNK_Y : B_TRUNK_Y) + TRAY_Y) / 2, bz);   // the drop to the tray
      for (let gI = 0; gI < groups; gI++) {
        const gx = groupX(gI), xs = gx + .5, xe = gx + groupW + (side === 'A' && gI === groups - 1 ? (rowX1 + .45 + .35) - (gx + groupW) : 0);
        S.box(xe - xs, BUS.h, BUS.w, busway, (xs + xe) / 2, BUS.y, bz);
        // end-feed box over the coolant unit, its feeder entering through the roof from the tray
        N.box(.5, .48, .32, MAT.darkSteel, gx + .25, BUS.y + .12, bz);
        N.box(.2, TRAY_Y - (BUS.y + .36), .12, feederCable, gx + .25, (TRAY_Y + BUS.y + .36) / 2, bz);
        N.box(.02, BUS.h + .02, BUS.w + .02, MAT.darkSteel, xe + .01, BUS.y, bz);                       // end cap
        if (hasHallFinish()) jointMx.push(mtx(pairs ? gx + groupW / 2 : gx + CW + 4 * RW, BUS.y, bz).scale(new THREE.Vector3(1, .19 / .25, (BUS.w + .04) / .21)));
        // two trapeze hangers per run: rods to the roof steel, a strut under the busway and one under the tray
        for (const hx of [xs + .9, xe - .9]) {
          for (const dz of [-.14, .14]) N.strut([hx, BUS.y - BUS.h / 2 - .03, bz + dz], [hx, WALL_H - 0.9, bz + dz], 0.008, MAT.galv, 6);
          N.box(.04, .035, .34, MAT.galv, hx, BUS.y - BUS.h / 2 - .03, bz);
          N.box(.04, .03, .34, MAT.galv, hx, TRAY_Y - .07, bz);
        }
        runs.push({ side, r, g: gI, z: bz, x0: gx, from: xs, to: xe });
        // the feeder into this run's end feed, then along the run
        const feedPath = side === 'A'
          ? (() => { const b = blocks[Math.floor((r * groups + gI) * blocks.length / (rowZs.length * groups))], tx = panelX;
            return [[tx, 2.3, b.z], [tx, TRUNK_Y, b.z], [A_TRUNK_X, TRUNK_Y, b.z], [A_TRUNK_X, TRUNK_Y, bz], [dropX, TRUNK_Y, bz], [dropX, TRAY_Y, bz], [gx + .25, TRAY_Y, bz], [gx + .25, BUS.y + .12, bz]]; })()
          : [[B_TRUNK_X, B_TRUNK_Y, Z0 - .3], [B_TRUNK_X, B_TRUNK_Y, bz], [dropX, B_TRUNK_Y, bz], [dropX, TRAY_Y, bz], [gx + .25, TRAY_Y, bz], [gx + .25, BUS.y + .12, bz]];
        feedLanes[side].push(feedPath);
        runLanes.push([[gx + .25, BUS.y + .12, bz], [gx + .25, BUS.y, bz], [xe, BUS.y, bz]]);
      }
      // each rack's A tap sits on its left (looking at its front), its B tap on its right, as in rack.js; its whips drop
      // side by side onto the rack roof, one per power shelf
      const tx = k => k.x + (side === 'A' ? -1 : 1) * k.f * HALL_PLAN.tapX;
      const whipX = k => whips === 1 ? [tx(k)] : Array.from({ length: whips }, (_, i) => tx(k) + (i - (whips - 1) / 2) * .08);
      rackMx.filter(k => k.z === z).forEach(k => {
        tapOff(tx(k), bz);
        for (const wx of whipX(k)) N.strut([wx, hasHallFinish() ? whipTop : tapUnder - .2, bz], [wx, 2.3, bz], hasHallFinish() ? 0.011 : 0.016, dropCable, 6);
        // each whip lands in a cord grip on the rack roof (12/03/2026: the whips ended on the bare roof)
        if (!quality.mobile) for (const wx of whipX(k)) N.cyl(.02, .03, MAT.darkSteel, wx, 2.315, bz, 6);
      });
      // Sampled activity down the modeled whips. Particle count is presentation density; rack count and electrical
      // capacities do not change.
      rackMx.filter(k=>k.z===z).forEach((k,i)=>{
        if(i%(quality.mobile?8:4))return;
        const wx=whipX(k)[0];dropLanes[side].push([[wx,BUS.y,bz],[wx,whipTop,bz],[wx,2.3,bz]]);
      });
    }
  });
  for (const side of ['A', 'B']) {
    if (!feedLanes[side].length || !dropLanes[side].length) continue;
    const feed = laneFlow(feedLanes[side], itV, { ...routes, count: 8, speed: 2.4, size: 0.07, trailR: 0.02, trailK: 0.25,
      ...(side === 'B' ? { audit: { within: [[B_TRUNK_X - .5, B_TRUNK_Y - .4, Z0 - .5, B_TRUNK_X + .5, B_TRUNK_Y + .4, Z0 + .6]], why: 'enters through the back-wall sleeve from the B power room, which is not drawn' } } : {}) });
    feed.group.userData.busFeeder = side; flows.push(feed);
    const drops = laneFlow(dropLanes[side], itV, { spread: true, auditLanes: true, count: 3, speed: 1.4, size: .05, k: 2.1 });
    drops.group.userData.rackPowerDrop = side; flows.push(drops);
  }
  flows.push(laneFlow(runLanes, itV, { ...routes, count: 6, speed: 2.2, size: 0.07, trailR: 0.02, trailK: 0.25 }));
  // the A trunk in the power room's east aisle, gathering every block's feeders (and the spine racks' feeder), and the
  // B trunk entering through the back wall from the B room, not drawn
  for (const b of blocks) {
    N.box(.24, TRUNK_Y - 2.3, .2, feederCable, panelX, (2.3 + TRUNK_Y) / 2, b.z);                                // riser off the panel
    for (const dx of [-.14, .14]) N.box(.025, TRUNK_Y - 2.3, .06, MAT.galv, panelX + dx, (2.3 + TRUNK_Y) / 2, b.z - .14);
    ladder([panelX, TRUNK_Y, b.z], [A_TRUNK_X, TRUNK_Y, b.z], .3);
  }
  const spineBusZ = 10.25;
  const aZs = [...blocks.map(b => b.z), ...rowZs.map((_, r) => busZOf(r)), spineBusZ];
  ladder([A_TRUNK_X, TRUNK_Y, Math.min(...aZs)], [A_TRUNK_X, TRUNK_Y, Math.max(...aZs)], .6);
  rowZs.forEach((_, r) => ladder([A_TRUNK_X, TRUNK_Y, busZOf(r)], [A_DROP_X, TRUNK_Y, busZOf(r)], .3));
  const bZs = rowZs.map((_, r) => busZBOf(r));
  ladder([B_TRUNK_X, B_TRUNK_Y, Z0], [B_TRUNK_X, B_TRUNK_Y, Math.max(...bZs)], .6);
  rowZs.forEach((_, r) => ladder([B_TRUNK_X, B_TRUNK_Y, busZBOf(r)], [B_DROP_X, B_TRUNK_Y, busZBOf(r)], .3));
  N.box(.9, .55, .55, MAT.darkSteel, B_TRUNK_X, B_TRUNK_Y, Z0 + .275);              // back-wall sleeve from the B room
  N.box(1.1, .45, .55, MAT.darkSteel, B_TRUNK_X, B_TRUNK_Y + .62, Z0 + .275);       // its sign plate (electrical-marks.js)
  // trunk hangers every 3 m
  for (let z = Math.min(...aZs) + .5; z < Math.max(...aZs); z += 3) for (const dx of [-.34, .34]) N.strut([A_TRUNK_X + dx, TRUNK_Y - .06, z], [A_TRUNK_X + dx, WALL_H - .9, z], .008, MAT.galv, 6);
  for (let z = Z0 + 1.5; z < Math.max(...bZs); z += 3) for (const dx of [-.34, .34]) N.strut([B_TRUNK_X + dx, B_TRUNK_Y - .06, z], [B_TRUNK_X + dx, WALL_H - .9, z], .008, MAT.galv, 6);
  // fiber runway over the rows and a trunk to the network spine, in neutral grey (representative; real runways are
  // often yellow) so every saturated colour on screen is a keyed one and the moving fiber ribbons stay the brightest.
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x7d848b, roughness: 0.5, metalness: 0.05 });
  rowZs.forEach(z => { N.box(rowX1 - rowX0, 0.04, 0.3, runwayMat, (rowX0 + rowX1) / 2, 4.3, z); N.box(rowX1 - rowX0, 0.1, 0.02, runwayMat, (rowX0 + rowX1) / 2, 4.35, z - 0.15); N.box(rowX1 - rowX0, 0.1, 0.02, runwayMat, (rowX0 + rowX1) / 2, 4.35, z + 0.15); });
  // rolled lips on the channel walls and a joint splice every 1.8 m, so the runway reads as a formed U-channel
  rowZs.forEach(z => {
    for (const dz of [-0.155, 0.155]) N.cylX(.013, rowX1 - rowX0, runwayMat, (rowX0 + rowX1) / 2, 4.405, z + dz, 8);
    for (let x = rowX0 + 1.8; x < rowX1 - .3; x += 1.8) N.box(.05, .1, .336, runwayMat, x, 4.343, z);
  });
  N.box(0.3, 0.04, 23, runwayMat, rowX0 - 1.3, 4.3, -1.6);
  // Short connectors join each row runway to the cross-hall trunks.
  rowZs.forEach(z=>{
    N.box(1.3,.04,.3,runwayMat,rowX0-.65,4.3,z);
    N.box(.45,.04,.3,runwayMat,rowX1+.225,4.3,z);
  });
  // network spine racks along the front: ten racks. In the GB300 and Vera Rubin halls one of them is a CPO rack in service
  // (12/16/2026, cpo-switch.js CPO_HALLS and CPO_RACK): two Quantum-X Photonics Q3450-LD switches in place of the two
  // Quantum-X800 Q3400s its neighbours hold, the same 144 ports of 800G a switch, fed, cooled and fibered like the rest.
  // The H100 and GB200 halls run pluggable optics only. Until 12/16 every hall drew an eleventh, comparison CPO switch
  // set apart past the end of the row, connected to nothing.
  const netItems = []; for (let i = 0; i < 10; i++) netItems.push({ x: rowX0 + 2 + i * 0.62, z: 10.5, f: 1 });
  instanced(0.6, 2.3, 1.2, TEX.net, 0x131519, netItems);
  const CPO_I = cpoInHall(model.accel.id) && !air ? CPO_RACK.spineIndex : -1;
  const U_ = .04445, cpoFaces = [1.71 - 4 * U_ + 3 * U_, 1.71 - 4 * U_ + 3 * U_ - 5 * U_].slice(0, CPO_RACK.switches);   // the top switch where the comparison one stood, the second 5U under it
  netItems.forEach((it, i) => {
    if (i === CPO_I) networkPorts.set(`${it.x}:${it.z}`, cpoFaces.flatMap(yf => cpoFace(it.x, it.z, it.f, yf)));
    else { pluggableFace(it.x, it.z, it.f, { forms: bigSwitch ? ['q3400', 'q3400'] : ['qm9700', 'qm9700', 'qm9700', 'qm9700'], y0: 1.52 }); }   // chassis per rack representative
  });
  // Extend the IT distribution to deployed network racks as well as compute.
  // These are representative rack feeds, not building voltage applied to an OSFP.
  // The switch's PSU/regulators supply the module; the closeup draws that boundary.
  const networkFeeds = [];
  function networkPowerRoute(points, radius, kind) {
    for (let i = 1; i < points.length; i++) N.strut(points[i - 1], points[i], radius, busway, 6);
    const f = flow(points, itV, { count: kind === 'busway' ? 12 : 4, speed: 1.5, size: .045, trailR: .012, trailK: .18 });
    f.group.userData.networkPower = kind; flows.push(f);
    networkFeeds.push({ kind, points });
  }
  // the spine racks' busway, end-fed from the A trunk like the rack runs (a feeder in its own ladder, then a drop)
  const lastSpineX = netItems.at(-1).x;
  ladder([A_TRUNK_X, TRUNK_Y, spineBusZ], [-9.5, TRUNK_Y, spineBusZ], .3);
  networkPowerRoute([[-9.5, TRUNK_Y, spineBusZ], [-9.5, 3.5, spineBusZ], [lastSpineX, 3.5, spineBusZ]], .07, 'busway');
  netItems.forEach(it => {                              // the CPO rack too: its switches take 48 V DC from the rack's busbar
    tapOff(it.x, spineBusZ, 'TAPOFF');
    networkPowerRoute([[it.x, 3.5, spineBusZ], [it.x, 2.3, spineBusZ]], .018, 'spine-drop');
  });
  scene.userData.networkPowerFeeds = networkFeeds;
  // The CPO hotspot is a fitted view of the two switch faces (0.5 x 0.48 m), so the 288 cabled MPO ports and the 36
  // laser modules fill the frame; the pin sits on the top switch's MPO field. The camera looks down on it about 25
  // degrees, so pins of parts far behind it (the hot aisle, the busway) project above the frame instead of onto the faces.
  const cpoAt = CPO_I >= 0 ? netItems[CPO_I] : null, cpoFront = cpoAt && cpoAt.z + cpoAt.f * .64;
  const cpoSpot = cpoAt && { pos: [cpoAt.x + .08, 1.64, cpoFront + cpoAt.f * .03],
    view: { pos: [cpoAt.x - .14, 2.2, cpoFront + cpoAt.f * 1.5], target: [cpoAt.x, 1.53, cpoFront], detailSize: [.5, .48, .06] } };
  const cpoHot = cpoSpot ? { cpo: cpoSpot } : {};
  N.box(.3,.04,.6,runwayMat,rowX0-1.3,4.3,10.2);
  // fiber distribution frames: every fabric link is patched here, between the spine row and the cross-hall sleeve
  const odfTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#d7dadd'; g.fillRect(0, 0, w, h);
    for (let y = 16; y < h - 16; y += 14) { g.fillStyle = '#b9bec3'; g.fillRect(12, y, w - 24, 11); for (let x = 16; x < w - 16; x += 6) { g.fillStyle = (x + y) % 5 ? '#2e8fd6' : '#e8c547'; g.fillRect(x, y + 3, 3, 5); } }
    g.fillStyle = 'rgba(230,190,40,0.55)'; for (let i = 0; i < 26; i++) { const x = 20 + i * 8.5; g.fillRect(x, 0, 2, h * (0.35 + 0.5 * ((i * 37) % 11) / 11)); }
  });
  const odfItems = []; for (let i = 0; i < 8; i++) odfItems.push({ x: rowX0 + 1.2 + i * 0.92, z: 14.2, f: 1 });
  const odfFront = new THREE.MeshStandardMaterial({ map: odfTex, roughness: 0.6, metalness: 0.1 });
  const odfSide = new THREE.MeshStandardMaterial({ color: 0xd3d6d9, roughness: 0.6, metalness: 0.1 });
  const odfGeo = new THREE.BoxGeometry(0.88, 2.2, 0.6); odfGeo.translate(0, 1.1, 0);
  if (hasHallFinish()) scene.add(hallFinishInstances('HALL_ODF', odfItems.map(it => mtx(it.x, 0, it.z))));   // open bays: housings, managers, jumpers
  else {
    const odf = new THREE.InstancedMesh(odfGeo, [odfSide, odfSide, odfSide, odfSide, odfFront, odfSide], odfItems.length);
    odfItems.forEach((it, i) => odf.setMatrixAt(i, mtx(it.x, 0, it.z)));
    odf.castShadow = odf.receiveShadow = true; scene.add(odf);
  }
  N.box(0.3, 0.04, 3.7, runwayMat, rowX0 + 4.8, 4.3, 12.35);                         // runway spine row → frames
  N.box(7.8, 0.04, 0.3, runwayMat, rowX0 + 4.4, 4.3, 14.2);
  // floor sleeve where the cross-hall cables drop into the duct bank
  const sleeveX = rowX0 + 9.4, sleeveZ = 14.2;
  S.cyl(0.36, 0.12, MAT.darkSteel, sleeveX, 0.2, sleeveZ, 20);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; N.strut([sleeveX + Math.cos(a) * 0.16, 4.3, sleeveZ + Math.sin(a) * 0.16], [sleeveX + Math.cos(a) * 0.16, 0.1, sleeveZ + Math.sin(a) * 0.16], 0.045, runwayMat, 8); }
  N.box(1.4, 0.04, 0.3, runwayMat, sleeveX - 0.6, 4.3, sleeveZ);
  // ---------- storage & control racks: patched via the ODF runway ----------
  // storage: short 2U drive-shelf racks (dense drive-bay grid, no NVLink gear, no coolant manifolds) plus a
  // pair of storage/front-end Ethernet switches on top of the last one; control: head/login/scheduler nodes
  const svcZ = 12.0, svcGap = 0.6, storageX0 = 6.0;
  const storageMx = []; for (let i = 0; i < 4; i++) storageMx.push({ x: storageX0 + i * SW + SW / 2, z: svcZ, f: 1 });
  instanced(SW - 0.02, 2.3, 1.2, TEX.storage, 0x131519, storageMx).name = 'Storage rack faces';
  const storLast = storageMx[3];
  pluggableFace(storLast.x, storLast.z, storLast.f, { forms: ['tor', 'tor'], y0: 2.02 });   // representative storage/front-end pair
  N.box(2.0, 0.04, 0.3, runwayMat, storLast.x, 4.3, svcZ);                             // short local runway stub
  N.box(2.0, 0.1, 0.02, runwayMat, storLast.x, 4.35, svcZ - 0.15);
  // Rear wall leaves a T-junction into the storage-to-ODF spur.
  for(const side of [-1,1])N.box(.8,.1,.02,runwayMat,storLast.x+side*.6,4.35,svcZ+.15);

  const controlX0 = storageX0 + 4 * SW + svcGap;
  const controlMx = []; for (let i = 0; i < 2; i++) controlMx.push({ x: controlX0 + i * SW + SW / 2, z: svcZ, f: 1 });
  instanced(SW - 0.02, 2.3, 1.2, TEX.cpu, 0x131519, controlMx).name = 'Control rack faces';
  scene.userData.supportRacks = { storage: storageMx.length, control: controlMx.length, representative: true };
  const ctrlFirst = controlMx[0];
  N.box(ctrlFirst.x-sleeveX,.04,.3,runwayMat,(ctrlFirst.x+sleeveX)/2,4.3,14.2);
  for(const it of [storLast,ctrlFirst]){
    N.box(.3,.04,2.2,runwayMat,it.x,4.3,13.1);
    N.box(.6,.04,.3,runwayMat,it.x,4.3,svcZ);
  }
  pluggableFace(ctrlFirst.x, ctrlFirst.z, ctrlFirst.f, { forms: ['tor'], y0: 2.06 }); // small ToR management switch, representative
  // Power to the storage and management racks (12/03/2026: they had none). The spine racks' busway carries on east past
  // the last spine rack and turns to run over these six racks' rear quarter (as a compute row's A busway does); each
  // rack takes one tap-off and one cord to its roof, as a spine rack does. Representative, like the other network feeds.
  const svcBusZ = svcZ - HALL_PLAN.busRear, svcTurnX = storageX0 - .6, svcRacks = [...storageMx, ...controlMx];
  networkPowerRoute([[lastSpineX, 3.5, spineBusZ], [svcTurnX, 3.5, spineBusZ], [svcTurnX, 3.5, svcBusZ], [svcRacks.at(-1).x, 3.5, svcBusZ]], .07, 'busway');
  for (const x of [lastSpineX + 1.6, svcTurnX - .4, storageMx[1].x + SW / 2, controlMx[0].x - SW / 2 - svcGap / 2]) {   // trapeze hangers, as the rows' runs have
    const hz = x > svcTurnX ? svcBusZ : spineBusZ;
    for (const dz of [-.14, .14]) N.strut([x, 3.5 - .1, hz + dz], [x, WALL_H - .9, hz + dz], .008, MAT.galv, 6);
    N.box(.04, .035, .34, MAT.galv, x, 3.5 - .1, hz);
  }
  svcRacks.forEach(it => { tapOff(it.x, svcBusZ, 'TAPOFF'); N.strut([it.x, 3.5, svcBusZ], [it.x, 2.3, svcBusZ], .018, busway, 6); networkFeeds.push({ kind: 'service-drop', points: [[it.x, 3.5, svcBusZ], [it.x, 2.3, svcBusZ]] }); });
  { const drops = laneFlow(svcRacks.map(it => [[it.x, 3.5, svcBusZ], [it.x, 2.3, svcBusZ]]), itV, { spread: true, auditLanes: true, count: 4, speed: 1.5, size: .045, k: 2.1 });
    drops.group.userData.networkPower = 'service-drop'; flows.push(drops); }
  scene.userData.supportRackPower = { busZ: svcBusZ, racks: svcRacks.length, from: 'the spine racks’ busway' };
  // The six racks' backs and tops (12/04/2026, after the Unreal build's support-rack kit, at this drawing's weight): a
  // rear double door with pressed vent slots, three hinges a leaf and a swing handle; on the roof a cord grip where the
  // feed lands and two brush cable entries. Representative.
  for (const it of svcRacks) {
    const zr = it.z - it.f * 0.6, out = -it.f;                                          // the rear face and its outward direction
    for (const side of [-1, 1]) {
      const lx = it.x + side * 0.139;
      N.box(0.27, 2.08, 0.012, MAT.rackFace, lx, 1.18, zr + out * 0.007);                // door leaf
      if (!quality.mobile) for (let k = 0; k < 14; k++) N.box(0.2, 0.05, 0.003, MAT.black, lx, 0.32 + k * 0.13, zr + out * 0.0135);   // vent slot rows
      for (const y of [0.35, 1.18, 2.0]) N.box(0.016, 0.07, 0.016, MAT.galv, it.x + side * 0.279, y, zr + out * 0.012);              // hinges
    }
    N.box(0.006, 2.08, 0.004, MAT.black, it.x, 1.18, zr + out * 0.014);                  // the meeting stile's shadow gap
    N.box(0.022, 0.17, 0.02, MAT.galv, it.x + 0.03, 1.15, zr + out * 0.022);             // swing handle
    N.cyl(.02, .03, MAT.darkSteel, it.x, 2.315, svcBusZ, 6);                             // cord grip under the feed
    for (const side of [-1, 1]) { N.box(0.17, 0.006, 0.06, MAT.galv, it.x + side * 0.16, 2.302, it.z - it.f * 0.42); N.box(0.15, 0.008, 0.035, MAT.black, it.x + side * 0.16, 2.304, it.z - it.f * 0.42); }
  }
  // scale-out: a leaf-switch rack at the end of every row, a cross runway to the spine row
  const leafX = rowX1 + 0.45;
  rowZs.forEach((z, r) => {
    const bz = busZOf(r);
    tapOff(leafX, bz, 'TAPOFF');                       // the row's last A run reaches over the leaf rack
    networkPowerRoute([[leafX, 3.5, bz], [leafX, 2.3, bz]], .018, 'leaf-drop');
  });
  instanced(0.6, 2.3, 1.2, TEX.net, 0x131519, rowZs.map((z, r) => ({ x: leafX, z, f: facing[r] })));
  for (const [asset, list] of tapMx) {
    const taps = hallFinishInstances(asset, list);
    taps.traverse(o => { if (o.isMesh && o.material.name === 'Voltage label band') { o.material.color.set(dc ? '#d8f04a' : '#ff8a3d'); o.material.emissive.set(dc ? '#d8f04a' : '#ff8a3d'); } });
    scene.add(taps);
  }
  if (jointMx.length) scene.add(hallFinishInstances('BUS_JOINT', jointMx));
  // leaf faceplates: pluggable OSFP modules, fiber pigtails rising into the runway overhead
  tanTabs = multimodeTabKeys(model, leafX, rowZs);
  rowZs.forEach((z, r) => { pluggableFace(leafX, z, facing[r], { forms: bigSwitch ? ['q3400'] : ['qm9700', 'qm9700'], y0: 1.52 }); });
  N.box(.3,.04,23,runwayMat,leafX,HALL_RUNWAY.floorY,-.8);
  // Open T-junctions: the row fibers must not pass through a solid tray wall.
  const runwayOpenings=[...rowZs,10.5];let wallStart=-12.3;
  for(const junction of runwayOpenings){
    const end=junction-.2;
    if(end>wallStart)N.box(.02,.1,end-wallStart,runwayMat,leafX-.15,4.35,(wallStart+end)/2);
    wallStart=junction+.2;
  }
  N.box(.02,.1,23,runwayMat,leafX+.15,4.35,-.8);
  N.box(leafX-(rowX0-1.3),.04,.3,runwayMat,(leafX+rowX0-1.3)/2,4.3,10.5);
  // patch panels on the spine row
  // 1U MPO patch panel in each spine rack's top units (was a block sitting on the roof): 12 cassette ports
  for (let i = 0; i < 10; i++) {
    const px = rowX0 + 2 + i * 0.62;
    N.box(.438, .042, .014, MAT.darkSteel, px, 2.12, 11.107);
    for (let k = 0; k < 12; k++) N.box(.02, .012, .01, mpoBody, px - .165 + k * .03, 2.12, 11.118);
  }
  rowZs.forEach((z,r)=>{
    const ports=networkPorts.get(`${leafX}:${z}`),row=rackMx.filter(k=>k.z===z);
    const lit=litStrands(ports.slice(0,row.length));
    row.forEach((k,i)=>{
      const {points:rise,audit}=rackDrop(k),drop=portDrop(ports[i],z);
      const route=fiberPath([...rise,[drop.at(-1)[0],HALL_RUNWAY.cableY,z],...drop.slice(0,-1).reverse()],
        'rack-to-leaf',{count:10,particles:i%(quality.mobile?8:4)===0||i===10,audit,lit:lit.has(i)});
      route.rack={x:k.x,z:k.z,f:k.f};
    });
    // the front row's leaf links to the CPO rack where the hall has one, so it carries live traffic like the rest
    const leaf=portDrop(ports.at(-1),z),spineRack=netItems[CPO_I>=0&&r===rowZs.length-1?CPO_I:r],spinePort=networkPorts.get(`${spineRack.x}:10.5`)[0];
    const spine=portDrop(spinePort,10.5);
    fiberPath([...leaf,[leafX,HALL_RUNWAY.cableY,z],[leafX,HALL_RUNWAY.cableY,10.5],
      [spine.at(-1)[0],HALL_RUNWAY.cableY,10.5],...spine.slice(0,-1).reverse()],'leaf-to-spine',{count:14,size:.06});
  });
  // Spine patching and storage/control use the same continuous overhead plan.
  netItems.forEach((it,i)=>{
    const start=portDrop(networkPorts.get(`${it.x}:${it.z}`).at(-1),it.z),od=odfItems[i%odfItems.length];
    const px=od.x+(i<odfItems.length?-.12:.12),end=[px,2.17,od.z+.32];
    N.box(.08,.06,.04,mpoBody,...end);
    fiberPath([...start,[rowX0+4.8,HALL_RUNWAY.cableY,10.5],
      [rowX0+4.8,HALL_RUNWAY.cableY,14.2],[px,HALL_RUNWAY.cableY,14.2],
      [px,HALL_RUNWAY.entryY,14.2],[px,HALL_RUNWAY.entryY,end[2]],end],'spine-to-patch',{count:8,size:.045});
  });
  for(const [i,it] of [storLast,ctrlFirst].entries()) {
    const rise=portDrop(networkPorts.get(`${it.x}:${it.z}`).at(-1),it.z),od=odfItems.at(-1),px=od.x+.12+i*.18,end=[px,2.17,od.z+.32];
    N.box(.08,.06,.04,mpoBody,...end);
    fiberPath([...rise,[it.x,HALL_RUNWAY.cableY,svcZ],[it.x,HALL_RUNWAY.cableY,14.2],[px,HALL_RUNWAY.cableY,14.2],
      [px,HALL_RUNWAY.entryY,14.2],[px,HALL_RUNWAY.entryY,end[2]],end],'storage-control',{count:8,size:.045});
  }
  scene.userData.hallFiber={routes:fiberRoutes,runway:HALL_RUNWAY,computeRackCount:rackMx.length,representative:true};
  // fan wall on the east side
  S.slab(1.2, 6, 26, MAT.darkSteel, X1 - 1.0, 0, -3);
  const wallFans = [];
  const fanCells = [];
  for (let yi = 0; yi < 4; yi++) for (let zi = 0; zi < 14; zi++) {
    const fy = 1.1 + yi * 1.4, fz = -15 + zi * 1.8;
    if (hasHallFinish()) fanCells.push(mtx(X1 - 1.64, fy, fz, -Math.PI / 2));      // authored cell: frame, bellmouth, guard
    else { N.cylX(0.62, 0.1, MAT.fan, X1 - 1.65, fy, fz, 18); N.cylX(0.66, 0.06, MAT.galv, X1 - 1.62, fy, fz, 18); }
    wallFans.push({ p: [X1 - 1.76, fy, fz], axis: 'x', r: 0.56 });
  }
  if (fanCells.length) scene.add(hallFinishInstances('FANWALL_CELL', fanCells));
  // the fan wall's pin sits on the face of its fans, mid-height, not above the wall's top edge
  const fanSpot = { pos: [X1 - 1.8, 4.2, -3], view: { pos: [10, 6, 10], target: [X1 - 1, 3, -3] } };
  const fans = spinners(wallFans, MAT.darkSteel, { speed: 4 }); if(hasCampusCatalog())campusCatalogRotor(fans.mesh); scene.add(fans.mesh);
  // facility water: insulated headers along the back wall, drops to every CDU
  const hdrY = 6.2;
  const facilitySupplyX=X0+2,facilityReturnX=X0+2.8,headerEndX=rowX1+3;
  const coolantAudit={facility:[],secondary:[],rackDrops:[],facilityDrops:[],network:[],representative:true};
  // facility water drops into the front of each CDU (HALL_PLAN), clear of the fiber runway and the busway
  const fwZ = c => c.z + c.f * HALL_PLAN.facilityFront;
  const coolantPipe=(pts,mat,r=.035,kind='secondary')=>{for(let i=1;i<pts.length;i++)N.strut(pts[i-1],pts[i],r,mat,8);coolantAudit[kind].push(pts);};
  coolantAudit.facility.push([[facilitySupplyX,hdrY,-16.4],[headerEndX,hdrY,-16.4]]);
  coolantAudit.facility.push([[facilityReturnX,hdrY-.7,-16.4],[headerEndX,hdrY-.7,-16.4]]);
  // Where the return riser rises: it jogs toward the room so it never crosses the supply header.
  const returnRiserZ = -14.8;
  if (hasHallFinish()) {
    // Authored pipework: smooth runs, long-radius elbows (R = 1.5 D), weld-neck flanges every 6 m,
    // trapeze hangers every 3 m, a flanged take-off and a geared butterfly valve on every CDU branch,
    // and risers leaving through a roof curb. Fittings, spacing and valve positions are representative.
    const V3 = (a) => new THREE.Vector3(...a), runs = new Map(), bends = new Map(), flanges = [], valves = [], bands = [];
    const frame = (dir, hint = [0, 1, 0]) => {
      const x = V3(dir).normalize(); let h = V3(hint); if (Math.abs(h.dot(x)) > .9) h = V3([1, 0, 0]);
      const z = new THREE.Vector3().crossVectors(x, h).normalize(), y = new THREE.Vector3().crossVectors(z, x);
      return [x, y, z];
    };
    const place = ([x, y, z], at, sx, sy, sz) => new THREE.Matrix4().makeBasis(x.multiplyScalar(sx), y.multiplyScalar(sy), z.multiplyScalar(sz)).setPosition(V3(at));
    const add = (map, mat, m) => { if (!map.has(mat)) map.set(mat, []); map.get(mat).push(m); };
    const run = (a, b, r, mat) => { const d = V3(b).sub(V3(a)), len = d.length(); if (len < .01) return; add(runs, mat, place(frame(d.toArray()), V3(a).add(V3(b)).multiplyScalar(.5).toArray(), len, r, r)); };
    const bend = (corner, din, dout, r, mat) => {
      const X = V3(din), Y = V3(dout), Z = new THREE.Vector3().crossVectors(X, Y);
      add(bends, mat, place([X, Y, Z], V3(corner).addScaledVector(X, -3 * r).addScaledVector(Y, 3 * r).toArray(), r, r, r));
    };
    const rH = .26, eH = 3 * rH, rD = .07, eD = 3 * rD;
    // supply: header west end turns up into its riser
    bend([X0 + 2, hdrY, -16.4], [-1, 0, 0], [0, 1, 0], rH, pipeSteel);
    run([X0 + 2 + eH, hdrY, -16.4], [headerEndX, hdrY, -16.4], rH, pipeSteel);
    run([X0 + 2, hdrY + eH, -16.4], [X0 + 2, 8.9, -16.4], rH, pipeSteel);
    // return: header, a jog toward the room, then its riser
    run([X0 + 2.8 + eH, hdrY - .7, -16.4], [headerEndX, hdrY - .7, -16.4], rH, pipeSteel);
    bend([X0 + 2.8, hdrY - .7, -16.4], [-1, 0, 0], [0, 0, 1], rH, pipeSteel);
    run([X0 + 2.8, hdrY - .7, -16.4 + eH], [X0 + 2.8, hdrY - .7, returnRiserZ - eH], rH, pipeSteel);
    bend([X0 + 2.8, hdrY - .7, returnRiserZ], [0, 0, 1], [0, 1, 0], rH, pipeSteel);
    run([X0 + 2.8, hdrY - .7 + eH, returnRiserZ], [X0 + 2.8, 8.9, returnRiserZ], rH, pipeSteel);
    for (let x = X0 + 6; x < headerEndX - 1; x += 6) for (const y of [hdrY, hdrY - .7]) flanges.push(place(frame([1, 0, 0]), [x, y, -16.4], rH, rH, rH));
    // trapeze hangers: two rods from under the wall crown, a strut under each header, a band on each pipe
    for (let x = X0 + 4.5; x < headerEndX - .5; x += 3) {
      for (const dz of [-.42, .42]) N.strut([x, 7.35, -16.4 + dz], [x, hdrY - .7 - rH - .07, -16.4 + dz], .011, MAT.galv, 6);
      for (const y of [hdrY, hdrY - .7]) { N.box(.05, .05, .95, MAT.galv, x, y - rH - .035, -16.4); bands.push(place(frame([1, 0, 0]), [x, y, -16.4], rH, rH, rH)); }
    }
    // CDU branches: one flanged take-off per column of CDUs, a branch main out to the farthest row, a
    // long-radius bend there and a tee (collar) at each nearer row; every drop carries a geared butterfly valve.
    const columns = new Map(); cduMx.forEach(c => { const k = c.x.toFixed(3); if (!columns.has(k)) columns.set(k, []); columns.get(k).push(c); });
    for (const list of columns.values()) {
      const far = list.reduce((a, b) => (fwZ(b) > fwZ(a) ? b : a));
      for (const [dx, y, mat, side, valveDrop] of [[-.15, hdrY, pipeSteel, -1, .6], [.15, hdrY - .7, pipeSteel, 1, .6]]) {
        const x = far.x + dx;
        flanges.push(place(frame([0, 0, 1]), [x, y, -16.4 + rH + .01], rD, rD, rD));
        run([x, y, -16.4], [x, y, fwZ(far) - eD], rD, mat);
        bend([x, y, fwZ(far)], [0, 0, 1], [0, -1, 0], rD, mat);
        for (const c of list) {
          if (c !== far) flanges.push(place(frame([0, 0, 1]), [x, y, fwZ(c)], rD, rD, rD));
          run([x, c === far ? y - eD : y, fwZ(c)], [x, 2.3, fwZ(c)], rD, mat);
          coolantAudit.facilityDrops.push([[x, y, fwZ(c)], [x, 2.3, fwZ(c)]]);
          valves.push(place(frame([0, -1, 0], [side, 0, 0]), [x, y - valveDrop, fwZ(c)], rD, rD, rD));
        }
      }
    }
    const inst = (name, list, mat) => { if (!list.length) return; const g = hallFinishInstances(name, list); if (mat) g.traverse(o => { if (o.isMesh) o.material = mat; }); scene.add(g); };
    for (const [mat, list] of runs) inst('PIPE_UNIT', list, mat);
    for (const [mat, list] of bends) inst('PIPE_ELBOW', list, mat);
    inst('PIPE_FLANGE', flanges); inst('BUTTERFLY_VALVE', valves); inst('PIPE_HANGER', bands);
    // Roof curb where the risers leave the building: the one bay of roof kept in the cutaway. The deck bears on
    // the back wall's crown and on two steel roof beams framed into that wall, both cut off at the bay's edge
    // with the rest of the section, so it reads as retained roof rather than a plate hanging in the air.
    const curbZ0 = Z0 - .28, curbZ1 = -14.1, curbZc = (curbZ0 + curbZ1) / 2, curbL = curbZ1 - curbZ0;
    const beamTop = WALL_H + .295, beamD = .4;
    for (const bx of [X0 + 1.02, X0 + 3.78]) {
      for (const y of [beamTop - .0125, beamTop - beamD + .0125]) N.box(.17, .025, curbL - .05, MAT.darkSteel, bx, y, curbZc - .025);
      N.box(.012, beamD - .05, curbL - .05, MAT.darkSteel, bx, beamTop - beamD / 2, curbZc - .025);
    }
    S.box(3.18, beamTop - WALL_H - .01, .29, MAT.concrete, X0 + 2.4, (WALL_H + beamTop) / 2, Z0 - .15);   // wall crown under the deck
    S.box(3.2, .22, curbL, MAT.concrete, X0 + 2.4, beamTop + .005 + .11, curbZc);
    N.box(3.2, .02, curbL, cutTop, X0 + 2.4, beamTop + .005 + .23, curbZc);
    for (const [x, z] of [[X0 + 2, -16.4], [X0 + 2.8, returnRiserZ]]) N.cyl(.34, .14, MAT.galv, x, beamTop + .31, z, 24);
  } else {
    S.cylX(0.26, headerEndX-facilitySupplyX, pipeSteel, (headerEndX+facilitySupplyX)/2, hdrY, -16.4, 16);
    S.cylX(0.26, headerEndX-facilityReturnX, pipeSteel, (headerEndX+facilityReturnX)/2, hdrY-.7, -16.4, 16);
    for (let x = rowX0 - 9; x < rowX1 + 3; x += 5) N.strut([x, hdrY + 0.2, -16.4], [x, WALL_H - 0.9, -16.4], 0.03, MAT.darkSteel, 4);
    cduMx.forEach(c => {
      const z = fwZ(c);
      N.strut([c.x - 0.15, hdrY, -16.4], [c.x - 0.15, hdrY, z], 0.07, pipeSteel, 8); N.strut([c.x - 0.15, hdrY, z], [c.x - 0.15, 2.3, z], 0.07, pipeSteel, 8);
      N.strut([c.x + 0.15, hdrY - 0.7, -16.4], [c.x + 0.15, hdrY - 0.7, z], 0.07, pipeSteel, 8); N.strut([c.x + 0.15, hdrY - 0.7, z], [c.x + 0.15, 2.3, z], 0.07, pipeSteel, 8);
      for (const dx of [-.15, .15]) coolantAudit.facilityDrops.push([[c.x + dx, dx < 0 ? hdrY : hdrY - .7, z], [c.x + dx, 2.3, z]]);
      N.cylZ(0.12, 0.08, MAT.orange, c.x - 0.15, hdrY - 0.35, z, 12);                      // valve handwheel
    });
  }
  // ASME A13.1-style markers with flow arrows on the headers, risers and CDU drops (cooling-marks.js)
  hallPipeMarks(scene, model, { X0, hdrY, headerEndX, returnRiserZ, cduMx: cduMx.map(c => ({ ...c, z: fwZ(c) })), risers: hasHallFinish() });
  // rack loop from each CDU along its rack group, over the rear of the rack tops (liquid-cooled racks only). Supply and
  // return run as two parallel headers 0.15 m apart over the rack rears, below and clear of the busway; each rack takes
  // its supply drop on one side and its return on the other, where its two rear manifolds rise to the roof (rack.js).
  const tcsZ = r => ({ supply: rowZs[r] - facing[r] * HALL_PLAN.tcsSupplyRear, ret: rowZs[r] - facing[r] * HALL_PLAN.tcsReturnRear });
  if (!air) rowZs.forEach((z, r) => {
    const { supply: zS, ret: zR } = tcsZ(r), f = facing[r];
    for (let gI = 0; gI < groups; gI++) {
      const x0 = groupX(gI), x1 = x0 + groupW;
      // Two isolated secondary circuits exit the CDU; every rack has paired
      // drops. Facility water terminates separately on the CDU top, at its front.
      const cx=x0+CW/2;
      for(const [lzz,dx,side,mat] of [[zS,-.18,-1,pipeSteel],[zR,.18,1,pipeSteel]]){
        // NPS 5 up out of the CDU and over the first four racks, a reducer, NPS 4 over the last four
        const xm=x0+CW+perGroup/2*RW;
        N.strut([cx+dx,2.3,lzz],[cx+dx,TCS.y,lzz],TCS.r5,mat,12);N.strut([cx+dx,TCS.y,lzz],[xm,TCS.y,lzz],TCS.r5,mat,12);
        N.strut([xm,TCS.y,lzz],[x1,TCS.y,lzz],TCS.r4,mat,12);N.cylX(TCS.r5+.012,.06,MAT.galv,xm,TCS.y,lzz,12);   // reducer collar
        coolantAudit.secondary.push([[cx+dx,2.3,lzz],[cx+dx,TCS.y,lzz],[x1,TCS.y,lzz]]);
        for(let k=0;k<perGroup;k++){
          const rx=x0+CW+(k+.5)*RW+side*f*HALL_PLAN.tcsDropX;
          coolantPipe([[rx,TCS.y,lzz],[rx,2.28,lzz]],mat,.022,'rackDrops');
          N.cyl(.042,.045,MAT.alu,rx,2.315,lzz,8); // representative quick-disconnect collar
        }
        N.cylX(TCS.r4+.012,.035,mat,x1,TCS.y,lzz,12); // closed manifold end, not an open outlet
      }
      if (r % 2 === 0 && gI % 2 === 0) {
        flows.push(flow([[x0 + CW / 2 - .18, TCS.y, zS], [x1, TCS.y, zS]], 'cool', { count: 8, speed: 1.2, size: 0.05, k: 1.6, trail: false }));
        flows.push(flow([[x1, TCS.y, zR], [x0 + CW / 2 + .18, TCS.y, zR]], 'warm', { count: 8, speed: 1.2, size: 0.05, k: 1.6, trail: false }));
      }
    }
  });
  // The CPO rack's coolant (12/16/2026). Its two Q3450-LD switches are liquid-cooled through UDQ4 couplings on their rear
  // (lambda-q3450-unboxing); a rack manifold, not drawn, gathers them to one supply and one return on the rack's rear roof,
  // where a compute rack's two manifolds rise (HALL_PLAN). A DN25 branch of the nearest front-row coolant unit's rack loop
  // crosses the cold aisle to them at 2.78 m, over head height and under the busways (3.43 m), and hangs from the retained
  // ceiling frame's front crossbeam (z 7.6, underside 7.06 m; drawn below). The pair needs 8.6 L/min, 4.3 L/min a switch
  // (nvidia-q34xx-manual 3.14.3): about 0.26 m/s in DN25. Routing and pipe size are representative (ASSUMPTIONS['hall-cpo-coolant']).
  const cpoLoop = (() => {
    if (CPO_I < 0) return null;
    const it = netItems[CPO_I], f = it.f, y = 2.78, r = .017;
    const cdu = cduMx.filter(c => c.z === rowZs.at(-1)).reduce((a, c) => (Math.abs(c.x - it.x) < Math.abs(a.x - it.x) ? c : a));
    const zL = cdu.z + cdu.f * .2;                    // on the unit's roof, between its loop outlets (rear) and its facility ports (front)
    const leg = (rx, rz, cx, jogZ) => {
      if (Math.abs(cx - rx) < .01) cx = rx;            // a jog under a centimeter is no jog
      const pts = [[cx, 2.28, zL], [cx, y, zL], [cx, y, jogZ], [rx, y, jogZ], [rx, y, rz], [rx, 2.28, rz]]
        .filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1], p[2] - a[i - 1][2]) > .001);
      return pts.filter((p, i) => {                    // drop the corners a straight run leaves behind
        if (i === 0 || i === pts.length - 1) return true;
        const a = pts[i - 1], b = pts[i + 1], u = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], v = [b[0] - p[0], b[1] - p[1], b[2] - p[2]];
        return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-9;
      });
    };
    // supply on the rack's left rear, return on its right, as the compute racks take theirs; each lands on the unit's roof
    // outside the facility drops' pair, so neither crosses the other
    const supply = leg(it.x - f * HALL_PLAN.tcsDropX, it.z - f * HALL_PLAN.tcsSupplyRear, cdu.x - .32, zL + cdu.f * .9);
    const ret = leg(it.x + f * HALL_PLAN.tcsDropX, it.z - f * HALL_PLAN.tcsReturnRear, cdu.x, zL + cdu.f * .75);
    for (const pts of [supply, ret]) {
      for (let i = 1; i < pts.length; i++) {          // each run reaches a pipe radius past an inside corner, so the corners close
        const a = new THREE.Vector3(...pts[i - 1]), b = new THREE.Vector3(...pts[i]), d = b.clone().sub(a).normalize();
        if (i > 1) a.addScaledVector(d, -r);
        if (i < pts.length - 1) b.addScaledVector(d, r);
        N.strut(a.toArray(), b.toArray(), r, pipeSteel, 10);
      }
      for (const p of [pts[0], pts.at(-1)]) N.cyl(.032, .04, MAT.alu, p[0], 2.315, p[2], 10);   // quick-disconnect collars, representative
      coolantAudit.network.push(pts);
    }
    // one trapeze under the crossbeam: two threaded rods, a channel under both pipes, a clamp on each
    const hz = 7.6, hTop = 7.15 - .09, xs = [supply.at(-1)[0], ret.at(-1)[0]], xa = Math.min(...xs) - .1, xb = Math.max(...xs) + .1;
    N.box(xb - xa + .05, .03, .04, MAT.galv, (xa + xb) / 2, y - r - .015, hz);
    for (const x of [xa, xb]) N.strut([x, y - r - .03, hz], [x, hTop, hz], .008, MAT.galv, 6);
    for (const x of xs) N.cylZ(r + .005, .025, MAT.galv, x, y, hz, 10);
    flows.push(flow(supply, 'cool', { count: 4, speed: 1.2, size: 0.04, k: 1.6, trail: false }));
    flows.push(flow([...ret].reverse(), 'warm', { count: 4, speed: 1.2, size: 0.04, k: 1.6, trail: false }));
    return { supply, ret: [...ret].reverse(), cdu: { x: cdu.x, z: cdu.z }, y, radius: r };
  })();
  flows.push(flow([[X0 + 2, hdrY, -16.4], [rowX1 + 2, hdrY, -16.4]], 'cool', { count: 24, speed: 3, size: 0.12, k: 1.6, trail: false }));
  flows.push(flow([[rowX1 + 2, hdrY - 0.7, -16.4], [facilityReturnX, hdrY - 0.7, -16.4]], 'warm', { count: 24, speed: 3, size: 0.12, k: 1.6, trail: false }));
  // ---------- heat layer ----------
  // Two heat paths, as the level's intro says: water (the liquid share, through the coolant units to the facility
  // loop) and air (the rest, through the hot aisles). In an air-cooled hall all of it rides the air to the in-row
  // coolers, and the chilled water then carries all of it out. Watts are for the racks drawn.
  const hallW = rackMx.length * model.rack.kw * 1000, liq = air ? 0 : model.accel.liquidShare;
  const waterW = air ? hallW : hallW * liq, airW = air ? hallW : hallW * (1 - liq);
  const water = f => tagHeat(f, 'hall-water', waterW, 'carrier'), hallAir = f => tagHeat(f, 'hall-air', airW, 'carrier');
  heatFlows.push(water(flow([[X0 + 2, hdrY + 3, -16.4], [X0 + 2, hdrY, -16.4], [rowX1 + 2, hdrY, -16.4]], 'cool', { count: 36, speed: 3, size: 0.14, k: 2.4, trailR: 0.1, trailK: 0.4 })));
  heatFlows.push(water(flow([[rowX1 + 2, hdrY - 0.7, -16.4], [X0 + 2.8, hdrY - 0.7, -16.4], [X0 + 2.8, hdrY - 0.7, returnRiserZ], [X0 + 2.8, hdrY + 2.8, returnRiserZ]], 'warm', { count: 36, speed: 3, size: 0.14, k: 2.4, trailR: 0.1, trailK: 0.4 })));
  cduMx.forEach(c => {
    const z = fwZ(c);
    const n = cduMx.length > 40 ? 3 : 5;
    heatFlows.push(water(flow([[c.x - 0.15, hdrY, -16.4], [c.x - 0.15, hdrY, z], [c.x - 0.15, 2.3, z]], 'cool', { count: n, speed: 2.2, size: 0.13, k: 1.5, trail: false })));
    heatFlows.push(water(flow([[c.x + 0.15, 2.3, z], [c.x + 0.15, hdrY - 0.7, z], [c.x + 0.15, hdrY - 0.7, -16.4]], 'warm', { count: n, speed: 2.2, size: 0.13, k: 1.5, trail: false })));
  });
  if (!air) rowZs.forEach((z, r) => {
    const { supply: zS, ret: zR } = tcsZ(r);
    for (let gI = 0; gI < groups; gI++) {
      const x0 = groupX(gI), x1 = x0 + groupW;
      heatFlows.push(water(flow([[x0 + CW / 2 - .18, TCS.y, zS], [x1, TCS.y, zS]], 'cool', { count: 6, speed: 1.2, size: 0.1, k: 1.5, trail: false })));
      heatFlows.push(water(flow([[x1, TCS.y, zR], [x0 + CW / 2 + .18, TCS.y, zR]], 'warm', { count: 6, speed: 1.2, size: 0.1, k: 1.5, trail: false })));
    }
  });
  // the CPO switches' 7.9 kW rides the same water: a branch of the rack loop, so a stream of the hall's water, drawn lighter
  if (cpoLoop) for (const [cls, pts] of [['cool', cpoLoop.supply], ['warm', cpoLoop.ret]]) heatFlows.push(water(flow(pts, cls, { count: 2, speed: 1.2, size: 0.07, k: 1.5, trail: false })));
  // hot air: along each contained aisle, out the end, through the fan wall, back cool (none from all-liquid racks)
  if (heatWeight(airW, waterW)) for (let p = 0; p < 3; p++) {
    const zc = (rowZs[p * 2] + rowZs[p * 2 + 1]) / 2;
    for (const y of [0.8, 1.5, 2.1]) heatFlows.push(hallAir(flow([[rowX0 + 1, y, zc], [rowX1 + 1.2, y + 0.4, zc], [X1 - 1.8, y + 1.2, zc]], 'air', { count: 16, speed: 2.2, size: 0.13, k: 1.5, opacity: 0.9, trail: false })));
    heatFlows.push(hallAir(flow([[X1 - 2.2, 0.7, zc + 3.3], [rowX0 + 2, 0.5, zc + 3.3]], 'cool', { count: 14, speed: 2.0, size: 0.12, k: 2.0, opacity: 0.6, trail: false })));
    heatFlows.at(-1).group.userData.cooledAirReturn = { z: zc + 3.3 };
  }
  balanceHeat(heatFlows);
  // The water's lines lie on their pipes and not down the middle of them, where only the pulses came out; and the cooled
  // air's line is brighter: the opening view had lost a third of the blue on the lighter floor (12/24/2026).
  for (const f of heatFlows) {
    if (f.group.userData.cooledAirReturn) { f.ribbonIntensity = quality.mobile ? 1.3 : 1.6; f.ribbonAlpha = 1.5; }
    else if (f.heat?.source === 'hall-water') { f.filmLift = () => 0.13; f.ribbonIntensity = !quality.mobile ? 0.5 : air ? 0.72 : 0.95; }
  }
  // A separate panel port exits through the sleeve into the cross-hall duct.
  const crossPatch=[odfItems[6].x+.12,2.17,14.52];
  N.box(.08,.06,.04,mpoBody,...crossPatch);
  fiberPath([crossPatch,[crossPatch[0],HALL_RUNWAY.entryY,14.52],
    [crossPatch[0],HALL_RUNWAY.entryY,14.2],[crossPatch[0],HALL_RUNWAY.cableY,14.2],
    [sleeveX,HALL_RUNWAY.cableY,14.2],[sleeveX,HALL_RUNWAY.entryY,14.2],
    [sleeveX,HALL_RUNWAY.entryY,14.48],[sleeveX,.26,14.48]],'cross-hall',{count:14,size:.065});
  // ---------- parallelism overlay (data layer): stages and replicas on the rack tops ----------
  const stageCol = ['#ff5fd2', '#c77dff', '#7c9cff', '#5ce1c6'];
  const par = new THREE.Group();
  const stageMats = stageCol.map(c => glowMat(c, 1.1, 0.85));
  const tintGeo = new THREE.BoxGeometry(RW - 0.08, 0.03, 1.0), tints = [[], [], [], []];
  rowZs.forEach(z => {
    const racks = rackMx.filter(k => k.z === z);
    racks.forEach((k, i) => {
      tints[i % 4].push(mtx(k.x, 2.34, z));                       // one instanced mesh per stage color, not one mesh per rack
    });
  });
  tints.forEach((list, c) => { const m = new THREE.InstancedMesh(tintGeo, stageMats[c], list.length); list.forEach((mx, n) => m.setMatrixAt(n, mx)); par.add(m); });
  // The stage numbers and replica names are for the views from above. To a camera at eye level they stand one behind
  // another down the row, each over the next one's number, so there they fade out (`stageLabels.share`; the aisle kit,
  // which steps aside for them, comes back by the same share).
  const stageLabels = { share: 1, sprites: [] };
  const front = rackMx.filter(k => k.z === rowZs[5]);
  ['1', '2', '3', '4'].forEach((t, i) => { const s = textSprite(t, stageCol[i], 0.28); s.position.set(front[i].x, 2.75, rowZs[5] + 0.6); par.add(s); stageLabels.sprites.push(s); });
  for (let g = 0; g < 4; g++) { const s = textSprite(`replica ${g + 1}`, g ? '#a6f35a' : '#e8ecf2', 0.3); s.position.set((front[g * 4 + 1].x + front[g * 4 + 2].x) / 2, 3.25, rowZs[5] + 0.6); par.add(s); stageLabels.sprites.push(s); }
  viewWatch.push(v => {
    const share = 1 - v.eye; if (share === stageLabels.share) return;
    stageLabels.share = share; for (const s of stageLabels.sprites) { s.visible = share > 0.02; s.material.opacity = share; }
  });
  scene.add(par);
  buildBreakout({ model, scene, layer: par, leafX, rowZs, ports: networkPorts.get(`${leafX}:${rowZs[1]}`), racks: rackMx.filter(k => k.z === rowZs[1]), quality, rackDz: RDZ });
  scene.userData.hallCoolant=coolantAudit;
  // the hall's CPO rack as drawn, for the tests (null where the hall runs pluggable optics only, cpo-switch.js CPO_HALLS)
  scene.userData.cpoSwitch = cpoAt ? { inService: true, rack: CPO_I, x: cpoAt.x, z: cpoAt.z, switches: CPO_RACK.switches, watts: CPO_RACK.switches * CPO_RACK.switchW,
    perSwitch: { mpoConnectors: CPO_SWITCH.mpo, laserModules: CPO_SWITCH.els, coolantCouplings: CPO_SWITCH.udq4 }, drawn: { ...cpoDrawn },
    coolant: cpoLoop, power: networkFeeds.find(f => f.kind === 'spine-drop' && Math.abs(f.points[0][0] - cpoAt.x) < 1e-9)?.points ?? null,
    leafRow: rowZs.length - 1 } : null;
  // the overhead plan the design-rule tests check (design-rules-rack-hall-site.test.ts)
  scene.userData.hallPlan = { ...HALL_PLAN, rackDepth: rackD, busY: BUS.y, busHalfDepth: BUS.w / 2, busHalfHeight: BUS.h / 2, runwayY: HALL_RUNWAY.floorY, runwayHalfWidth: .15, tcsY: TCS.y, tcsRadius: TCS.r5, busRuns: runs.length,
    rowX0, rowX1, rows: rowZs.map((z, r) => ({ z, f: facing[r], busZ: busZOf(r), busZB: busZBOf(r), runwayZ: z, ...(air ? {} : { tcsSupplyZ: tcsZ(r).supply, tcsReturnZ: tcsZ(r).ret }) })) };
  // headers leave through the roof to the facility cooling plant
  if (!hasHallFinish()) { S.cyl(0.26, 3, pipeSteel, X0 + 2, hdrY + 1.4, -16.4, 16); S.cylZ(0.26, 1.6, pipeSteel, X0 + 2.8, hdrY - .7, -15.6, 16); S.cyl(0.26, 3.6, pipeSteel, X0 + 2.8, hdrY + 1.1, returnRiserZ, 16); }

  // ---------- lighting fixtures, activity and finishing detail ----------
  // ceiling fixtures: warm pools over the power room, cool white rows over the data hall aisles
  const roomLampZs = hasHallFinish() ? [-17.30] : quality.mobile ? [-9] : [-13, -6.5, 2];
  const roomLampItems = [];
  for (let x = -37; x <= -23; x += quality.mobile ? 8 : 4) for (const lz of roomLampZs) roomLampItems.push({ p: [x, 6.9, lz], w: 1.1, d: 1.0 });
  if(hasHallFinish())scene.add(hallFinishInstances('LUMINAIRE',roomLampItems.map(it=>mtx(...it.p))));
  else scene.add(lamps(roomLampItems, { color: '#ffcf9e', k: 1.25, halo: 1.1, haloOpacity: 0.10 }));
  const hallLampZs = hasHallFinish() ? [-17.30] : [-14, -6.4, 0.2, 8].filter((_, i) => !quality.mobile || i % 2 === 0);
  const hallLampItems = [];
  hallLampZs.forEach(lz => { for (let x = rowX0 - 3; x <= leafX + 3; x += quality.mobile ? 8 : 4) hallLampItems.push({ p: [x, hasHallFinish()?6.9:6.2, lz], w: 1.3, d: 0.5 }); });
  if(hasHallFinish())scene.add(hallFinishInstances('LUMINAIRE',hallLampItems.map(it=>mtx(...it.p))));
  else scene.add(lamps(hallLampItems, { color: '#dce8ff', k: 1.25, halo: 1.1, haloOpacity: 0.10 }));

  // The ceiling is cut away: only its rear fixture strip remains drawn. Actual
  // area lights aggregate those fixtures' broad contribution; emissive materials
  // alone do not illuminate equipment in Three.js. This is presentation lighting,
  // not a lux calculation or an asserted installed fixture inventory.
  if(hasHallFinish()) {
    areaLightTables();
    const hallLight=new THREE.RectAreaLight(0xdcecff,LIGHT.rearHall,31,.3);
    hallLight.name='Data hall rear fixture contribution';hallLight.position.set(5,6.85,-17.15);hallLight.lookAt(5,0,1);scene.add(hallLight);
    const roomLight=new THREE.RectAreaLight(0xffdfb8,LIGHT.rearRoom,20,.3);
    roomLight.name='Power room rear fixture contribution';roomLight.position.set(-25,6.85,-17.15);roomLight.lookAt(-25,0,-2);scene.add(roomLight);
    scene.userData.hallCutaway={roofRemoved:true,fixturesRetainedAtRear:true,actualAreaLights:2,engineeringServicesRetained:true};
  }

  // Slim retained ceiling rails make the cutaway feel like an occupied modern
  // hall. Physical housings/supports reuse authored Blender construction modules;
  // actual broad lights supply illumination rather than relying on bloom alone.
  const railBody=new THREE.MeshStandardMaterial({color:0x253440,roughness:.3,metalness:.72});
  const railTrim=new THREE.MeshStandardMaterial({color:0x8095a3,roughness:.26,metalness:.75});
  const diffuser=new THREE.MeshStandardMaterial({color:0xe5f1ff,emissive:0xbad7ff,emissiveIntensity:1.2,roughness:.36,metalness:.02});
  const lightsBuilder=new Builder(),supportBuilder=new Builder();
  const frameX=[-10.1,22.3],frameZ=[-18.12,7.6],frameY=7.15,railY=6.55;
  const lightZs=[-6.4,.2],railStart=rowX0,railEnd=rowX1,railWidth=.22;
  for(const x of frameX){
    supportBuilder.box(.1,.18,frameZ[1]-frameZ[0],railBody,x,frameY,(frameZ[0]+frameZ[1])/2);
    supportBuilder.box(.14,frameY,.14,railBody,x,frameY/2,frameZ[1]);
    supportBuilder.box(.32,.035,.32,railTrim,x,.17,frameZ[1]);
    // Wall anchor at the back is fixed to the retained building structure.
    supportBuilder.box(.3,.32,.12,railTrim,x,frameY,-18.02);
  }
  supportBuilder.box(frameX[1]-frameX[0],.18,.1,railBody,(frameX[0]+frameX[1])/2,frameY,frameZ[1]);
  lightZs.forEach((z,ri)=>{
    supportBuilder.box(frameX[1]-frameX[0],.12,.07,railBody,(frameX[0]+frameX[1])/2,frameY,z);
    for(let x=railStart+.3;x<railEnd;x+=3.6){
      const len=Math.min(3.25,railEnd-x),cx=x+len/2;
      lightsBuilder.box(len,.11,railWidth,railBody,cx,railY,z);
      lightsBuilder.box(len-.07,.018,railWidth-.035,diffuser,cx,railY-.061,z);
      // Small side reveal stays visible from the elevated overview; no giant halo.
      for(const dz of [-railWidth/2-.003,railWidth/2+.003]){
        lightsBuilder.box(len-.1,.04,.009,diffuser,cx,railY-.005,z+dz);
        lightsBuilder.box(len-.1,.007,.025,diffuser,cx,railY+.057,z+dz*.88); // narrow wrapped opal rim, dark center housing
      }
      for(const dx of [-len*.36,len*.36])supportBuilder.strut([cx+dx,frameY-.06,z],[cx+dx,railY+.055,z],.009,MAT.darkSteel,6);
    }
    // A lighting-only feed follows its supporting crossbeam, then drops into
    // the rail end. It is not tied to the data or IT busway networks.
    supportBuilder.strut([frameX[0],frameY+.11,z],[railStart+.3,frameY+.11,z],.018,MAT.black,6);
    supportBuilder.strut([railStart+.3,frameY+.11,z],[railStart+.3,railY+.055,z],.018,MAT.black,6);
    supportBuilder.box(railEnd-railStart,.025,.035,MAT.black,(railStart+railEnd)/2,railY+.07,z);
    // The rail's light comes from where the aisle's strip lamps hang (hall-aisle-plan.js), over their whole run: it
    // was at the rail, 3 m higher, and lit the rack tops more than the aisle. The floor takes its lamp light from its
    // own map instead (hall-floor.js), with the cabinets' shade, which an area light cannot cast.
    areaLightTables();
    const lampXs=fittingXs(rowX0,rowX1),lampX0=lampXs[0].x-AISLE_KIT.fitting.length/2,lampX1=lampXs.at(-1).x+AISLE_KIT.fitting.length/2;
    const light=new THREE.RectAreaLight(0xcfe4ff,LIGHT.rail,lampX1-lampX0,.14);
    light.name=`Aisle light rail ${ri+1}`;light.position.set((lampX0+lampX1)/2,AISLE_KIT.fitting.y,z);light.lookAt((lampX0+lampX1)/2,0,z);scene.add(light);
  });
  // Feed descends the retained wall into a dedicated building-lighting box.
  supportBuilder.box(.35,.55,.14,MAT.darkSteel,frameX[0],2,-17.9);
  supportBuilder.strut([frameX[0],2.25,-17.9],[frameX[0],frameY+.11,-17.9],.018,MAT.black,6);
  supportBuilder.strut([frameX[0],frameY+.11,-17.9],[frameX[0],frameY+.11,lightZs.at(-1)],.018,MAT.black,6);
  const overhead=new THREE.Group();overhead.name='Hall overhead light rails';
  overhead.add(lightsBuilder.build({cast:true,receive:true}),supportBuilder.build({cast:true,receive:true}));scene.add(overhead);
  scene.userData.hallCutaway={roofRemoved:true,fixturesRetainedAtRear:true,slimAisleRails:lightZs.length,actualAreaLights:hasHallFinish()?4:2,engineeringServicesRetained:true};

  // sprinkler branch lines with pendant heads, over the aisles
  const sprinklerMx = [];
  // The three branch lines are fed from one cross main past the row ends (DN 65 over the DN 40 branches), so no line
  // starts in the air; sizes and the main's place are representative (carried from the Unreal build, 12/03/2026).
  const sprinklerMainX = rowX0 - 2.1;
  N.cylZ(0.038, 4.2 + 9 + 1.2, MAT.galv, sprinklerMainX, 6.8, (4.2 - 9) / 2, 10);
  [-9, -2.4, 4.2].forEach(sz => {
    N.cylX(0.035, rowX1 + 1 - sprinklerMainX, MAT.galv, (rowX1 + 1 + sprinklerMainX) / 2, 6.7, sz, 8);
    N.cyl(0.035, 0.1, MAT.galv, sprinklerMainX, 6.75, sz, 8);                         // the tee down from the main
    for (let x = rowX0 - 1; x <= rowX1 + 1; x += 3) { N.cyl(0.018, 0.12, MAT.darkSteel, x, 6.6, sz, 6); if (hasHallFinish()) sprinklerMx.push(mtx(x, 6.54, sz)); else N.cyl(0.05, 0.02, MAT.orange, x, 6.53, sz, 8); }
  });

  // air-sampling smoke detection: a wall box on the partition, well clear of the doorway opening so it
  // reads against a solid wall face; a thin red sampling pipe along the ceiling with a few tiny sampling
  // points, offset from the -9 sprinkler main so the two never share a plane
  const asdX = -11.78, asdY = 2.3, asdZ = -9, asdPipeY = 6.6, asdPipeZ = -9.15;
  if (hasHallFinish()) scene.add(hallFinishInstances('HALL_ASD', [mtx(asdX - .07, asdY, asdZ, Math.PI / 2)]), hallFinishInstances('SPRINKLER', sprinklerMx));
  else {
    N.box(0.14, 0.46, 0.36, MAT.white, asdX, asdY, asdZ);
    N.box(0.03, 0.08, 0.1, glowMat('#ff5a5a', 1.4), asdX + 0.085, asdY + 0.12, asdZ);
  }
  N.strut([asdX, asdY + 0.23, asdZ], [asdX, asdPipeY, asdZ], 0.022, MAT.pipeRed, 8);
  N.strut([asdX, asdPipeY, asdZ], [asdX, asdPipeY, asdPipeZ], 0.022, MAT.pipeRed, 8);
  N.strut([asdX, asdPipeY, asdPipeZ], [-2, asdPipeY, asdPipeZ], 0.022, MAT.pipeRed, 8);
  [-9, -5.5, -2].forEach(x => { N.cyl(0.016, 0.05, MAT.darkSteel, x, asdPipeY - 0.04, asdPipeZ, 6); N.cyl(0.04, 0.014, glowMat('#ff5a5a', 1.1), x, asdPipeY - 0.09, asdPipeZ, 8); });

  // No light strip along the rack tops (Reed, 11/19/2026, carried from the Unreal build 12/04/2026): the cyan line read as a
  // band floating over each row; the roofs are plain, and the rack fronts' own status lights below stay.

  // rack-front status LEDs, blinking at their own rate; modest count, fewer on phones. Each covers one of the lit green
  // LEDs the baked front shows (rackFrontLedSpots, found by the bake in its own glow map: a storage sled's light pipe, an
  // NVLink tray's link LED, a server's power LED), just proud of the face plane (`facePlane` past the cabinet's
  // front) and no larger than it takes to cover that LED, so it is the front's own LED that blinks. The glow map
  // lights the rest steady.
  const perRackLed = quality.mobile ? 1 : 3;
  const facePlane = hasHallFinish() && !quality.mobile && !rackFrontMaps(model.accel.id, quality) ? .032 : .003;   // instanced(): the painted face stands farther out on a desktop
  const ledItems = [], ledSpots = rackFrontLedSpots(model.accel.id), ledSize = rackFrontLedSize(model.accel.id, quality);
  rackMx.forEach((k, i) => {
    if ((quality.mobile && i % 2) || !ledSpots.length) return;
    for (let j = 0; j < perRackLed; j++) {
      const spot = ledSpots[(i * 7 + j * (ledSpots.length > 8 ? 11 : 1)) % ledSpots.length];
      ledItems.push({
        p: [k.x + k.f * spot.x, spot.y, k.z + k.f * (rackD / 2 + facePlane + .001 + ledSize / 2)],
        color: (i * 3 + j) % 11 === 0 ? '#ff5a5a' : '#5cf29a',
        rate: 0.25 + ((i * 13 + j * 5) % 10) / 10 * 1.3, duty: 0.5,
      });
    }
  });
  const rackLeds = blinkers(ledItems, { size: ledSize, k: 2.2 });
  scene.add(rackLeds.mesh);

  // people walking the aisles (in addition to the standing figures below)
  // on the finished floor (the tile joints at 0.17 m), not the slab under it
  const FLOOR = 0.17, walkers = [[[rowX0 - 1, FLOOR, -6.4], [rowX1 + 1, FLOOR, -6.4], [rowX0 - 1, FLOOR, -6.4]], [[rowX1 + 1, FLOOR, 0.2], [rowX0 - 1, FLOOR, 0.2], [rowX1 + 1, FLOOR, 0.2]]].slice(0, quality.mobile ? 1 : 2);
  const walking = walkers.map((path, i) => movers(hasPeople('hall') ? personBuild(['HALL_WALK', 'HALL_WALK2'][i]) : b => person(b, 0, 0, 0, 0, null), [path], { speed: 1.1, first: i }));
  const strollers = { update: t => walking.forEach(w => w.update(t)) };
  walking.forEach(w => scene.add(w.group));

  // faint warm air rising in the hot aisles: purely atmospheric, additive and subtle
  const plumeEmitters = [];
  for (let p = 0; p < 3; p++) {
    const za = rowZs[p * 2], zb = rowZs[p * 2 + 1], zc = (za + zb) / 2;
    for (const dz of quality.mobile ? [0] : [-2.5, 2.5]) plumeEmitters.push({ p: [(rowX0 + rowX1) / 2, 2.0, zc + dz], dir: [0, 1, 0] });
  }
  // the hot-aisle haze is part of the air path: it fades with the air share on the same log rule (src/heat.js)
  const hotPlumes = plumes(plumeEmitters, { perEmitter: quality.mobile ? 8 : 16, size: 0.5, grow: 2.4, life: 5, rise: 0.35, drift: [0.15, 0, 0], spread: 0.5, color: '#ffb37a', opacity: heatIntensity(0.16, airW, Math.max(airW, waterW)), additive: true });
  scene.add(hotPlumes.points);

  // The floor's light and shade (hall-floor.js): the strip lamps over the four cold aisles, as hall-aisle-plan.js places
  // them for the kit that hangs them; what stands in their light (the rows, the cabinets past them, the partition);
  // and every footprint, for the shade at its foot. The tile joints are drawn in the floor's own material now (they
  // were a sheet of lines 2 cm over the slab, one more draw in the view and one in the mirror).
  {
    const half = rackD / 2, lampXs = fittingXs(rowX0, rowX1), box = (x, z, w, d) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2];
    const rows = rowZs.map(z => [rowX0, z - half, rowX1, z + half]);
    const stands = [...rowZs.map(z => box(leafX, z, .6, 1.2)), ...netItems.map(it => box(it.x, it.z, .6, 1.2)),
      ...[...storageMx, ...controlMx].map(it => box(it.x, it.z, SW, 1.2)), ...odfItems.map(it => box(it.x, it.z, .88, .6))];
    const lineups = blocks.flatMap(b => LINEUP.map(([kind, n, w, , d]) => [slotX[kind].x0, b.front - d, slotX[kind].x0 + n * w, b.front]));
    const partition = [[PART - .15, Z0, PART + .15, Z0 + 14], [PART - .15, Z1 - 12, PART + .15, Z1]];
    floor.light({ fitting: AISLE_KIT.fitting, lampXs, floorY: FLOOR_TOP,
      // each aisle's lamps and the strip of floor that sees them: between its two rows' fronts, or from its one row's
      // front out over the open floor on the other side
      aisles: coldAisles(rowZs, facing).map(a => {
        const fronts = a.rows.map(r => rowZs[r] + facing[r] * half), open = 2 * a.z - fronts[0] + Math.sign(a.z - fronts[0]) * 1.5;
        const ends = a.rows.length === 2 ? fronts : [fronts[0], open];
        return { z: a.z, from: Math.min(...ends), to: Math.max(...ends) };
      }),
      blockers: [...rows, ...stands].map(b => [...b, 2.3]).concat(partition.map(b => [...b, 99])),
      feet: [...rackMx.map(k => box(k.x, k.z, RW, rackD)), ...cduMx.map(c => box(c.x, c.z, CW, coolerD)), ...stands, ...lineups, ...partition],
      pods: [0, 1, 2].map(p => [rowX0, rowZs[p * 2] + half, rowX1, rowZs[p * 2 + 1] - half]) });
  }

  // The floor's mirror, a hair above the slab, desktop only (hall-floor.js tileMirror): on the data hall's tiles it
  // reflects by the angle, tile by tile and not in a joint; over the power room's slab it is as it was. It leaves out
  // the layers' own graphics (the route lines, the pulses, the power glow, the data layer's labels), which a polished
  // floor showed as colored smears; the hardware stays.
  if (quality.reflections) {
    const mirror = floorMirror(X1 - X0 - 1, Z1 - Z0 - 1, { x: (X0 + X1) / 2, y: 0.155, z: 0, res: 0.4, strength: 0.16, blur: 0.56, tint: '#9aaaba' });
    try { tileMirror(mirror, { part: PART, state: floor.state, without: () => [built.flowRibbons?.root, built.powerGlow?.mesh, ...par.children.filter(o => o.isSprite), ...[flows, dataFlows, heatFlows].flat().map(f => f.group)] }); }
    catch (e) { console.error('The hall floor mirrors evenly, without its tiles:', e); }
    scene.add(mirror);
  }

  // light fixtures over the aisles: standing figures for scale
  // Technicians at work in plain clothes, as in the Unreal build: two with a tablet in the power rooms, two at a rack's
  // front, one checking the cables over a cabinet. ry is the way they face, turned from +z.
  const standing = [['HALL_TABLET2', -27, blocks[1].front + .7, 0.3], ['HALL_TABLET', -29.5, blocks[6].front + .7, 2.4], ['HALL_RACK', rowX0 + 6, -5.6, 0.4], ['HALL_RACK2', rowX0 + 14, -0.6, 2.6], ['HALL_LOOK', rowX0 + 3.5, 8.85, -0.1]];
  standing.forEach(([who, x, z, ry]) => { if (hasPeople('hall')) scene.add(peopleInstances(who, [mtx(x, FLOOR, z, ry - Math.PI / 2)])); else person(N, x, z, ry, FLOOR, null); });
  {
    // their shade on the floor, and that of the cart (hall-aisle-kit.js) and of the two who walk
    const tech = standing.find(p => p[0] === 'HALL_RACK'), cart = quality.mobile ? [] : [[tech[1] + 1.25, -6.4 + Math.sign(tech[2] + 6.4) * .85, .55, .36]];
    const under = floor.stand([...walking.map(() => [0, 0, .4, .3]), ...standing.map(([, x, z]) => [x, z, .5, .42]), ...cart]), mx = new THREE.Matrix4();
    viewWatch.push(v => {
      under.show(quality.mobile ? 1 : v.eye);
      walking.forEach((w, i) => { const m = w.group.children.find(o => o.isInstancedMesh); m.getMatrixAt(0, mx); under.places[i].x = mx.elements[12]; under.places[i].y = mx.elements[14]; });
    });
  }

  // ---------- the cold aisles' dressing (12/22/2026, after the Unreal build's aisle) ----------
  // Three groups. `far` is drawn from every view: what reads from the overview (the yellow duct, the lamps' glow). `near`
  // holds what only a camera standing in the hall can make out (signs, baskets, the cart): it shows inside the footprint
  // below the roof steel, on a desktop. The fibers on the rack fronts show a little higher (their image stays on the
  // fronts, so a front does not go bare as the camera rises past the strands' height). A desktop whose frame rate drops
  // keeps the aisle and sheds the heavy part of it: the baskets, and the strands in place of their image.
  const aisleFar = new THREE.Group(), aisleNear = new THREE.Group(), aisleFibers = new THREE.Group();
  aisleFar.name = 'Hall aisle dressing'; aisleNear.name = 'Hall aisle dressing, near views only'; aisleNear.visible = false;
  aisleFibers.name = 'Hall aisle fibers, views from inside only'; aisleFibers.visible = false;
  scene.add(aisleFar, aisleNear, aisleFibers);
  const FIBERS_TOP = 8;
  viewWatch.push(v => { const desk = !quality.mobile && v.inside; aisleNear.visible = desk && v.p.y < v.nearTop; aisleFibers.visible = desk && v.p.y < FIBERS_TOP; });
  const quiet = stepShare();                             // how far the dressing has stepped back for a picked layer (0 to 1)
  for (const m of new Set([fiberJacket, riserJacket])) stepBack(m, quiet);   // the hall's own fiber too: the leaf racks' bundles stood bright yellow among muted ones
  const aisleCtx = { scene, look, quiet, far: aisleFar, near: aisleNear, viewWatch, view: viewState, labels: stageLabels, quality, model, nvl, air, plan: AISLE_KIT, aisles: coldAisles(rowZs, facing),
    rowZs, facing, rowX0, rowX1, groups, perGroup, RW, CW, GAP, groupW, rackD, RDZ, rackMx, cduMx, leafX, FLOOR_TOP, FLOOR,
    X0, X1, Z0, Z1, WALL_H, standing, walkers };
  // Dressing: whatever goes wrong in it, the hall stands without it. Thrown out of the build it would leave a visitor
  // on the level's title screen with no way to another level.
  const dress = (what, groups, add) => {
    const watching = viewWatch.length;
    try { add(); } catch (e) { console.error(`The hall opens without its ${what}:`, e); viewWatch.length = watching; for (const g of groups) g.clear(); }
  };
  dress('aisle kit', [aisleFar, aisleNear], () => addAisleKit(aisleCtx));
  dress('rack fibers', [aisleFibers], () => addRackFibers({ ...aisleCtx, near: aisleFibers, top: FIBERS_TOP }));

  // ---------- the building above the cutaway (12/04/2026, after the Unreal build's hall shell) ----------
  // The hall is drawn as a section: three walls cut low and no roof, so from outside and above everything is in view. From
  // inside, looking up, the hanger rods and risers ended in a black void. The rest of the building is drawn for that view
  // only: the walls from their cut up to the eaves, the partition's upper part, roof girders, purlins and the deck. It
  // shows while the camera is inside the footprint and under 5.9 m and is hidden otherwise (scene.onBeforeRender
  // below), so the section reads as before from every outside view. It casts no shadow: the key light would be shut out.
  // Member sizes are representative.
  {
    const SH = new Builder(), eave = WALL_H, gB = eave - 0.9, pB = eave - 0.25, xc = (X0 + X1) / 2;
    // the walls and the deck in the wall's own colour and grain, with the surface finish (panel-finish.js, 12/19/2026):
    // on the walls each liner panel its own tone and sheen between joints, on the deck a ribbed profile
    const like = o => panelFinish(surfaceDetail(new THREE.MeshStandardMaterial({ color: MAT.wall.color, roughness: MAT.wall.roughness, metalness: MAT.wall.metalness }), { meters: 2, amount: 0.07, roughness: 0.08 }), o);
    const shellWall = like(SHELL_WALL), shellDeck = like(SHELL_DECK);
    const up = (w, d, x, z, y0 = CUT_H + 0.02) => SH.box(w, eave - y0, d, shellWall, x, (eave + y0) / 2, z);
    up(0.3, Z1 - Z0, X0 - 0.15, 0); up(0.3, Z1 - Z0, X1 + 0.15, 0);                    // west and east walls
    up(0.3, 14, PART, Z0 + 7); up(0.3, 12, PART, Z1 - 6);                             // the partition either side of its opening
    up(0.3, Z1 - Z0 - 26, PART, (Z0 + 14 + Z1 - 12) / 2, CUT_H + 1.4);                // and its head over the opening
    up(X1 - X0 + 0.6, 0.3, xc, Z1 + 0.15, 1.02);                                      // front wall (cut at 1 m)
    // roof: girders across the span every 6 m (I-sections, the hanger rods' height at their bottom flange), purlins
    // along the building every 2.4 m, the deck on them. The retained roof bay at the back wall keeps its own curb.
    for (let x = X0 + 3; x < X1; x += 6) {
      SH.box(0.02, pB - gB - 0.04, Z1 - Z0, MAT.galv, x, (gB + pB) / 2, 0);
      for (const y of [gB + 0.012, pB - 0.012]) SH.box(0.22, 0.024, Z1 - Z0, MAT.galv, x, y, 0);
    }
    for (let z = Z0 + 1.2; z < Z1; z += 2.4) { const x0 = z < -14.1 ? X0 + 4.5 : X0; SH.box(X1 - x0, 0.25, 0.1, MAT.galv, (x0 + X1) / 2, pB + 0.125, z); }
    SH.box(X1 - X0 + 0.6, 0.1, Z1 + 0.3 + 14.1, shellDeck, xc, eave + 0.05, (Z1 + 0.3 - 14.1) / 2);
    SH.box(X1 + 0.3 - (X0 + 4.02), 0.1, -14.1 - (Z0 - 0.3), shellDeck, (X1 + 0.3 + X0 + 4.02) / 2, eave + 0.05, (-14.1 + Z0 - 0.3) / 2);
    const shell = SH.build({ cast: false, receive: false }); shell.name = 'Hall building above the cutaway'; shell.visible = false;
    shell.traverse(o => { o.userData.sectionShell = true; });
    scene.add(shell);
    // under the roof steel with room to spare: the part views that stand at 6 to 7 m (busway, facility water, fan wall,
    // control racks) keep the open section, since the girders would stand round the camera and across their subjects
    viewWatch.push(v => { shell.visible = v.p.y < gB - 0.7 && v.inside; });
    scene.userData.sectionShell = { eave, shownInside: [X0, Z0, X1, Z1], representative: true };
  }
  // The view's camera decides. The floor mirror's camera is under the floor and is not asked. Nor is a pass that draws the
  // whole scene in one material (ambient occlusion, depth of field): the stage hides the labels for those passes
  // (hardware-depth.js), and the kit that steps aside for a label came back in them, so the picture carried the shade
  // of lamps and duct it did not show. Those passes, and the next frame's mirror, see what the view decided.
  scene.onBeforeRender = (renderer, _scene, camera) => {
    const p = camera.position; if (p.y < 0.2 || scene.overrideMaterial) return;
    viewState.p = p; viewState.inside = p.x > X0 && p.x < X1 && p.z > Z0 && p.z < Z1;
    for (const watch of viewWatch) watch(viewState);
  };
  scene.add(S.build({ cast: true, receive: true }));
  scene.add(N.build({ cast: false, receive: true }));
  // Lid print on every switch-side module: the class the scenario's fabric uses (lid-labels.js), etched dark on
  // the nickel lid, small enough to fade into the lid tone at overview distance.
  printDecals(scene, { texture: textTexture(labelLines(switchLabel(model.accel)), { px: 72, aspect: 2, ink: '#474d55', pad: 0.05 }),
    size: [.019, .0095], placements: lidLabels, lift: .00008, name: 'Switch module lid labels', material: { roughness: .7, metalness: .25 } });
  if (mmLidLabels.length) printDecals(scene, { texture: textTexture(labelLines('OSFP 800G 2xSR4'), { px: 72, aspect: 2, ink: '#474d55', pad: 0.05 }),
    size: [.019, .0095], placements: mmLidLabels, lift: .00008, name: 'Switch module lid labels, multimode', material: { roughness: .7, metalness: .25 } });   // NVIDIA MMA4Z00-NS: 800G twin-port OSFP, 2xSR4
  for (const [form, placements] of facePrints) printDecals(scene, { texture: faceTexture(form), size: [.438, SWITCH_FORMS[form].h - .002],
    placements, lift: .0002, name: `Switch face print ${form}`, material: { roughness: .6 } });
  // Rack labels and the hall's name over the back-wall pipework (site-signs.js).
  // the label stands on a holder just behind the riser: back on the cabinet's top bar, the riser hung in front of it from
  // most of the aisle. A DGX H100 rack has its riser at the back: there it lies on the bar, or clear of the painted face's relief
  hallIds(scene, { rackMx, rowZs, rowX0, d: rackD, wall: { p: [-4, 6.98, Z0 + .03] }, proud: rackFiberPlan(model.accel.id) ? RACK_FRONT.label.stand - rackD / 2 : rackFrontMaps(model.accel.id, quality) ? .017 : .045 });
  if (!air) cduPlates(scene, { cduMx });
  // Nameplates, voltage stencils and hazard signs on the power gear (electrical-marks.js).
  hallMarks(scene, model, { units: blocks.map(b => b.us), lineups: blocks.map(b => ({ k: b.k, x0: slotX.swgr.x0, w: slotX.swgr.w, n: slotX.swgr.n, zFront: b.front })),
    busways: runs.map(run => ({ from: run.from, to: run.to, y: BUS.y, z: run.z, depth: BUS.w })),
    bSleeve: { p: [B_TRUNK_X, B_TRUNK_Y + .62, Z0 + .551] } });
  flows.forEach(f => scene.add(f.group));
  dataFlows.forEach(f => scene.add(f.group));
  heatFlows.forEach(f => scene.add(f.group));
  const leds = blinkers(portLedItems, { size: 0.006 });
  scene.add(leds.mesh);

  finalizeSiteGeometry(scene);
  uprightFaceUVs(scene);
  // CDU close-up: the first unit of the front row, whose front faces the open service aisle, seen from
  // below the light rails so no diffuser sits in the line of sight (the back-row unit faced the wall).
  const cduHero = cduMx.find(c => c.z === rowZs.at(-1));
  const cduSpot = { pos: [cduHero.x, 2.75, cduHero.z], view: { pos: [cduHero.x - 3.4, 3.1, cduHero.z + 4.6], target: [cduHero.x + .2, 1.35, cduHero.z] } };
  const eastX = Math.min(rowX1 + 2.6, 22.5);              // the middle of the fan wall's aisle (the DGX H100 rows leave it 1 m wide)
  // The racks: from the floor of the last cold aisle at standing eye height, looking along row 6's fronts past the
  // pinned rack. Until 12/23/2026 the view stood 3.5 m up and 7 m out, and the stage lifted it to 5.2 m to see the pin
  // over the hung trays, so it looked down on the roofs. From here the line to the pin runs between the cabinet roofs
  // and the fiber duct, clear with the aisle's near pieces shown or hidden, so desktop and phone get the same place.
  // The aim sits 0.47 m under the camera: low enough to keep the glow at the cabinets' feet in the frame (the power each
  // rack draws is what the view is about), and the orbit's limit (stage.js) would lift a camera that looked up.
  // Its pin stands over the roofs for every other view, and from the floor that falls on the hoses under the duct: while
  // the part is picked it sits on a rack's own face.
  const racksSpot = { pos: [front[18].x, 2.6, rowZs[5]], view: { pos: [front[18].x + 5.5, 1.7, rowZs[5] + 2.9], target: [front[18].x - .5, 1.23, rowZs[5] + .6], pin: [front[20].x, 1.98, rowZs[5] + rackD / 2 + .03] } };
  // The switch faces are true size: a lid label is 19 x 9.5 mm and a cage number 3.2 mm tall. These two part views
  // stand close (about 0.35 m on a desktop, 0.26 m on a phone, whose view is narrower), looking down ~38 degrees so
  // both the printed lids and the numbers on the face above each cage read; the stage lets the orbit come this close
  // only while one of them is selected (`close`). The pins sit on the top chassis edge, inside these frames.
  const leafTop = 1.52 + (bigSwitch ? SWITCH_FORMS.q3400.h : 2 * SWITCH_FORMS.qm9700.h + .0009), leafMid = (1.52 + leafTop) / 2;
  const faceView = (x, faceZ, d, side = 0) => ({ pos: [x + side, leafMid + d * .62, faceZ + d * .78], target: [x, leafMid, faceZ + .02] });
  const closeSpot = (x, faceZ, dDesk, dPhone, side) => ({
    pos: [x, leafTop + .012, faceZ + .02],
    view: { ...faceView(x, faceZ, dDesk, side), close: true, portrait: faceView(x, faceZ, dPhone, side * dPhone / dDesk) },
  });
  const leafSpot = closeSpot(leafX - .05, rowZs[3] + facing[3] * .6, .36, .26, -.08);      // row 4's leaf switches
  const opticsSpot = closeSpot(leafX + .07, rowZs[1] + facing[1] * .6, .38, .28, -.04);      // row 2's, with the multimode modules and splitters

  // The power layer's glow (src/power-glow.js), on the floor around each footprint: every rack by its draw; each UPS
  // module or solid-state transformer and the unit substation by its share of the ledger's loss; the switchgear
  // sections, CDU pumps and fans by PART_W.facility; every spine and leaf rack by its switches and their modules. The
  // battery cabinets store energy and the busway carries it, so neither glows.
  const PD = [], FAC = PART_W.facility, F_ = FABRICS[model.accel.nicPortGbps], switchW = F_.switchKW * 1000 + F_.radix * F_.portModuleW;
  const lay = model.layout, onFloor = 0.158;                 // the floor slab's top is at 0.15
  rackMx.forEach((it, i) => PD.push({ id: `rack-${i}`, part: 'racks', watts: model.rack.kw * 1000, at: [it.x, onFloor, it.z], size: [RW - 0.02, rackD] }));
  const conv = dc ? ['sst', ledgerW(model, 2, 'sst') / Math.max(1, lay.sstModules)] : ['ups', ledgerW(model, 2, 'ups') / Math.max(1, lay.upsModules)];
  // every power block's modules, switchgear sections and unit substation (the 480 → 415 V transformers' loss sits in the
  // busway's ledger row, which does not glow)
  const upsD = LINEUP.find(l => l[0] === 'ups')[4];
  for (const b of blocks) {
    for (let i = 0; i < slotX.ups.n; i++) PD.push({ id: `${conv[0]}-${b.k}-${i}`, part: conv[0], watts: conv[1], at: [upsX(i), onFloor, b.front - upsD / 2], size: [slotX.ups.w, upsD] });
    for (let i = 0; i < slotX.swgr.n; i++) PD.push({ id: `swgr-${b.k}-${i}`, part: 'swgr', watts: FAC.switchgear * model.IT_MW * 1e6 / lay.halls / HALL_SLICE.switchgear, at: [slotX.swgr.x0 + (i + 0.5) * slotX.swgr.w, onFloor, b.z], size: [slotX.swgr.w, 1.5] });
    PD.push({ id: `unitsub-${b.k}`, part: 'unitsub', watts: ledgerW(model, 2, 'unitsub') / Math.max(1, lay.unitSubs), at: [b.us.x, 0.305, b.us.z], size: [2.6, 3.8] });
  }
  const perUnit = rackMx.length * model.rack.kw * 1000 / Math.max(1, cduMx.length);
  cduMx.forEach((c, i) => PD.push({ id: `${air ? 'inrow' : 'cdu'}-${i}`, part: air ? 'inrow' : 'cdu', watts: perUnit * (air ? FAC.fans : FAC.cduPump * model.accel.liquidShare), at: [c.x, onFloor, c.z], size: [CW - 0.02, coolerD] }));
  wallFans.forEach((f, i) => PD.push({ id: `fanwall-${i}`, part: 'fanwall', watts: FAC.fans * airW / wallFans.length, at: [X1 - 1.62, f.p[1], f.p[2]], size: [1.3, 1.3], normal: [-1, 0, 0], fill: 0.04 }));
  netItems.forEach((it, i) => PD.push({ id: i === CPO_I ? 'cpo-switch' : `spine-${i}`, part: i === CPO_I ? 'cpo' : 'network', watts: i === CPO_I ? CPO_RACK.switches * CPO_RACK.switchW /* NVIDIA's Q3450 figure, the CPO card's */ : (bigSwitch ? 2 : 4) * switchW, at: [it.x, onFloor, it.z], size: [0.6, 1.2] }));
  rowZs.forEach((z, r) => PD.push({ id: `leaf-${r}`, part: 'network', watts: (bigSwitch ? 1 : 2) * switchW, at: [leafX, onFloor, z], size: [0.6, 1.2] }));

  // what this level drew, counted off the built scene (hall-slice.test.ts holds it to HALL_SLICE, which data.js words the cards from)
  scene.userData.hallSlice = { rows: rowZs.length, racks: rackMx.length, cdus: cduMx.length, ups: PD.filter(p => p.part === conv[0]).length, switchgear: PD.filter(p => p.part === 'swgr').length,
    unitSubs: PD.filter(p => p.part === 'unitsub').length, blocks: blocks.length, batteries: blocks.length * slotX.batt.n, busRuns: runs.length,
    whipsPerRack: 2 * whips, rackDepth: rackD, rackWidth: RW, coolingUnit: air ? 'inrow' : 'cdu', ...(air ? { coolerKW: SL.coolerKW, coolersPerRow: cduMx.length / rowZs.length } : {}) };

  const heroBlk = blocks.at(-1), heroUs = blocks[0].us;   // the front lineup; the back unit substation of the inner column, in the overview's frame
  const heroSw = slotX.swgr.x0 + slotX.swgr.n * slotX.swgr.w / 2, heroBatt = slotX.batt.x0 + slotX.batt.n * slotX.batt.w / 2, heroUps = slotX.ups.x0 + slotX.ups.n * slotX.ups.w / 2;
  const built = {
    scene, flows, powerDraw: PD,
    // the open ways round the rows, for a flight that finds no clear one between two parts (stage.js; camera-path.js
    // rounds): the west cross aisle, the service side and the fan wall's aisle, once low and once over the service racks;
    // the second cold aisle round the leaf racks into the third; and from the front corner in under the roof steel,
    // between two pairs of water mains
    walkways: [
      ...[[3.0, 9.0], [5.2, 15.5]].map(([y, z]) => [[-9.8, y, -13], [-9.8, y, -6], [-9.8, y, 1], [-9.8, y, 6], [-5, y, z], [1, y, z], [7, y, z], [13, y, z], [eastX, y, 6], [eastX, y, 0], [eastX, y, -6], [eastX, y, -13]]),
      [[1, 3.35, -6.72], [5, 3.1, -6.75], [10, 2.95, -7.02], [13, 2.9, -7.08], [16, 2.75, -6.8], [eastX, 2.6, -5], [eastX, 2.5, -1.5], [leafX + .95, 2.1, .2]],   // above its aim all the way, since the orbit cannot look up, and beside the sign
      [[-6, 4.6, 13], [0, 5.6, 11], [1.3, 5.9, 6], [1.4, 6, 1], [1.6, 6.2, -3]],
      [[-8, 8, 12], [-3, 9.4, 8], [1, 9.4, 1], [2, 8.6, -4]],
    ].map(line => line.map(p => new THREE.Vector3(...p))),
    warmHidden: true,                                      // stage.js builds the aisles' shader programs before a camera gets there
    // Desktop overview sits ~15% closer than before so the hall fills the frame. Every variant below keeps
    // its original pos-minus-target offset (so the opening frame is unchanged) but orbits around the hall's
    // actual bounding-box centre (measured with tools/orbit-center.mjs: [-5.6, 3.94, 0], mesh union excluding
    // the studio surround, rack-label sprites and the exact-route flow ribbons) instead of a hand-placed
    // point. The hall's own footprint still keeps the risers' pin clear of the orbit-hint line in practice.
    camera: { pos: [36.4, 28.44, 41], target: [-5.6, 3.94, 0],
      compact: { pos: [44.4, 33.44, 49], target: [-5.6, 3.94, 0] },
      // Portrait looks steeply down the hall's diagonal so the 60 m hall fills the tall frame and the
      // power-room pins (1-4) separate from the data-hall ones instead of stacking in one cluster.
      portrait: { pos: [44.4, 84.44, 37.5], target: [-5.6, 3.94, 0] },
      near: 0.1, far: 2000, min: 0.6, max: 180 },
    // Phones, data layer: its 13 pins all sit in the data hall, eight of them within ~12 m of the front service
    // aisle, and the shared portrait view (which must also reach the power room) stacked them in one diagonal
    // clump. Looking steeply from the front wall lays the rows across the screen so each pin gets its own spot.
    // Phones only: with cameraByMode set, a layer switch re-opens that layer's overview, which desktop keeps as is.
    ...(quality.mobile ? { cameraByMode: { data: { portrait: { pos: [-5.6, 60.94, 33], target: [-5.6, 3.94, 0] } } } } : {}),
    hotspots: {
      optics: opticsSpot,
      ...cpoHot,
      // from the north-west, clear of the outer column's bus ducts that cross south of it
      unitsub: { pos: [heroUs.x, 3.3, heroUs.z], view: { pos: [heroUs.x - 6.6, 5.0, heroUs.z - 6.4], target: [heroUs.x + 1.2, 1.3, heroUs.z] } },
      // the power room's parts on its front lineup, seen over the front wall (cut at 1 m)
      swgr: { pos: [heroSw, 2.8, heroBlk.z], view: { pos: [heroSw + 2.5, 4.6, heroBlk.z + 6], target: [heroSw, 1.2, heroBlk.front - .4] } },
      [dc ? 'sst' : 'ups']: { pos: [heroUps, 2.7, heroBlk.z], view: { pos: [heroUps + 1.2, 4.4, heroBlk.z + 6.2], target: [heroUps, 1.0, heroBlk.front - .4] } },
      batt: { pos: [heroBatt, 2.4, heroBlk.z], view: { pos: [heroBatt + 1.4, 4.2, heroBlk.z + 5.8], target: [heroBatt, 1.0, heroBlk.front - .4] } },
      busway: { pos: [0, 3.9, -8.0], view: { pos: [-6, 7, 8], target: [2, 3.2, -8] } },
      racks: racksSpot,
      containment: { pos: [rowX0 + 2.5, 1.7, -9.7], view: { pos: [rowX0 - 4.4, 2.5, -7.2], target: [rowX0 + 2.5, 1.3, -9.7] } },   // through the pod's end doors, down the contained aisle
      [air ? 'inrow' : 'cdu']: cduSpot,
      fwater: { pos: [4, 6.8, -16.4], view: { pos: [2, 7, -6], target: [4, 5.8, -16.4] } },
      fanwall: fanSpot,
      network: { pos: [rowX0 + 5, 2.7, 10.5], view: { pos: [rowX0 + 5, 5, 18], target: [rowX0 + 5, 1.2, 10.5] } },
    },
    dataFlows, heatFlows, layers: { data: par },
    heatHotspots: {
      ...cpoHot,
      [air ? 'inrow' : 'cdu']: cduSpot,
      fwater: { pos: [4, 6.8, -16.4], view: { pos: [2, 7, -6], target: [4, 5.8, -16.4] } },
      // Heat keeps the long one-point view down the contained aisle toward the fan wall, over the end doors, so the
      // hot air is seen running the aisle's length; the power layer's containment view stays head-on to the doors.
      hotaisle: { pos: [rowX0 + 6.2, 1.7, -9.7], view: { pos: [rowX0 - 3, 3.6, -9.45], target: [rowX0 + 11.2, 1.3, -9.7] } },
      fanwall: fanSpot,
      riser: { pos: [X0 + 2.4, 8.5, -15.6], view: { pos: [X0 + 10, 10, -4], target: [X0 + 2.4, 5, -16.4] } },
      fire: { pos: [asdX, 2.9, asdZ], view: { pos: [-7.5, 2.2, -5.2], target: [-10.8, 3.4, -9] } },   // the detector box and its sampling pipe rising to the ceiling
    },
    dataHotspots: {
      // Looking down onto the drive shelves from just above head height: every other pin in the hall sits
      // farther back at ~2.6 m, so from above it projects off the top of the frame instead of stacking over
      // the storage racks (from eye level they all landed on the shelf tops, 'NVL72 racks' among them).
      storage: { pos: [storageMx[1].x, 2.0, svcZ + .6], view: { pos: [(storageMx[0].x + storLast.x) / 2 - .9, 3.5, svcZ + 5.1], target: [(storageMx[0].x + storLast.x) / 2 - .2, 1.1, svcZ + .6] } },
      control: { pos: [(controlMx[0].x + controlMx[1].x) / 2, 2.6, svcZ], view: { pos: [(controlMx[0].x + controlMx[1].x) / 2, 5, 19], target: [(controlMx[0].x + controlMx[1].x) / 2, 1.3, svcZ] } },
      odf: { pos: [rowX0 + 4.4, 2.5, 14.5], view: { pos: [rowX0 + 11, 5.2, 23], target: [rowX0 + 5, 1.6, 12.5] } },
      crosshall: { pos: [rowX0 + 9.4, 1.2, 14.2], view: { pos: [rowX0 + 12, 3.2, 18.5], target: [rowX0 + 9.4, 1.2, 14.2] }, drill: 1 },
      pp: { pos: [front[0].x - 0.3, 2.6, rowZs[5]], view: { pos: [front[4].x, 7.5, rowZs[5] + 7.5], target: [front[4].x, 2.3, rowZs[5] - 1.5] } },
      dp: { pos: [front[6].x, 2.6, rowZs[5]], view: { pos: [front[10].x, 9, rowZs[5] + 10], target: [front[12].x, 2, rowZs[3]] } },
      // on that rack's own fiber riser, between its roof and the runway (rackDrop). Until 12/03/2026 the pin stood over the
      // row's centerline, on a busway tap-off box beside the voltage lettering.
      // The camera stands where the orbit's limit always put it (3.39 m; it was asked for at 2.9 m). The row's fiber duct,
      // which lay across the lower third of the frame, steps aside for it (hall-aisle-kit.js stepAside, 4; 12/23/2026).
      uplinks: { pos: (() => { const k = rackMx.filter(k => k.z === -4.6)[10], h = model.accel.id === 'h100', fs = h ? -k.f : k.f; return [k.x + .255, 3.4, k.z + fs * ((h ? .55 : .70) + RDZ)]; })(), view: { pos: [-1.2, model.accel.id === 'h100' ? 2.9 : 3.4, -7.0], target: [4.5, 3.2, -4.9] } },
      leaf: leafSpot,
      spine: { pos: [rowX0 + 4, 2.7, 10.5], view: { pos: [rowX0 + 5, 5, 18], target: [rowX0 + 5, 1.2, 10.5] } },
      runways: { pos: [rowX1 + 0.45, 4.7, 4], view: { pos: [rowX1 - 6, 8, 12], target: [rowX1, 4, 2] } },
      optics: opticsSpot,
      ...cpoHot,
      racks: racksSpot,
    },
    // bloom stays a small bump over the family default (0.5) for mood; threshold stays near the family
    // default (1.0) rather than dropping, so ceiling fixtures and the shared dataFlow/heatFlow markers
    // don't clip into blown discs at close range (see fx.lamps' own k/halo tuning above for the fixtures)
    look: { exposure: 1.0, bloom: 0.4, threshold: 1.15, ao: 0.42, env: 'indoor', envIntensity: 0.85, dof: true },
    update(t) { fans.update(t); rackLeds.update(t); strollers.update(t); hotPlumes.update(t); leds.update(t); },
    dispose() { floor.dispose(); },                         // the floor's light map is not on a material's own slot
    // the stage's quality governor (render-quality.js): fine aisle detail is for tiers 0 to 2, the ones that keep 4x antialiasing
    setRenderTier(t) { viewState.fine = !quality.mobile && t.msaa > 0; },
  };
  // More activity through the existing distribution network, without adding
  // connections or increasing the ceiling fixtures' bloom.
  for (const list of [flows, dataFlows, heatFlows]) for (const f of list) {
    f.setMotionStyle({ density: 1.5, brightness: 1.25, radius: 1,
      pixels: quality.mobile ? 1 : 1.2, stretch: 2.2 });
  }
  attachFlowRibbons(built, { width: 2.2, glow: 4.4, brightness: 2.65, mobile: quality.mobile, layers: { dataFlows: { haloOpacity: .20 } } });
  // Overlays at eye level (12/22/2026). The power layer's floor glow, the pulses and the route lines are tuned for the
  // overview, where they are the explanation. To a camera standing in an aisle they filled the frame: an orange band
  // along every row's foot, a wall of lime lines where the far racks' routes close up (a line keeps its width on
  // screen however far off it is), pulses the bloom swelled. So below EYE.full meters inside the hall each is held to
  // a share of its strength, and has all of it again by EYE.none; outside the hall, in the power room and from above
  // nothing changes, but that the floor glow is a quarter stronger from above, on a floor lighter than it was tuned on.
  // The racks' own part view, which stands at eye level, keeps most of their strength.
  // Routes, counts and places are not touched: only how bright a pulse is and how wide and solid a line is drawn.
  {
    const ease = (k, to) => 1 + (to - 1) * k, ramp = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
    const lines = built.flowRibbons.batches.flatMap(b => b.group.children.map(line => ({ m: line.material, opacity: line.material.opacity, width: line.material.linewidth, color: line.material.color.r, over: EYE[b.key].over || 0, at: EYE[b.key].at, to: line.material.dashed ? EYE[b.key].dash : EYE[b.key].halo })));
    const pulses = ['flows', 'dataFlows', 'heatFlows'].flatMap(key => built[key].map(f => [f.mesh.material, EYE[key].pulse, f.ribbonSkin ? f : null]));
    const racksAt = new THREE.Vector3(...racksSpot.view.pos);
    // The heat layer's cooled air runs back down the middle of three cold aisles, 0.6 m over the floor: pale blue lines
    // that the lighter floor washed out from the opening view. The floor goes dark behind them, in that layer only.
    const cooled = heatFlows.filter(f => f.group.userData.cooledAirReturn);
    const back = cooled.length ? floor.routes({ zs: cooled.map(f => f.group.userData.cooledAirReturn.z), y: 0.6, x0: rowX0 + 2, x1: X1 - 2.2 }) : null;
    let was = -1, wasRacks = -1, wrote = NaN, tierBoost = 1;
    viewWatch.push(v => {
      const p = v.p, k = v.eye, racks = k > 0 ? 1 - ramp(p.distanceTo(racksAt), ...EYE.reach) : 0;
      // the floor glow's strength belongs to the render tier too (power-glow.js setTier): what is found there that this
      // did not write is the tier's value
      const boost = built.powerGlow?.mesh.material.uniforms.uBoost;
      if (boost) {
        if (boost.value !== wrote) tierBoost = boost.value;
        boost.value = wrote = tierBoost * ease(k, EYE.floorGlow) * lerp(1, EYE.glowAbove, ramp(p.y, EYE.full, EYE.none));
      }
      const heat = !!heatFlows[0]?.group.visible, picked = heat || !!dataFlows[0]?.group.visible;
      quiet.value = picked ? k : 0;
      back?.(cooled[0].group.visible ? ease(k, EYE.heatBack) : 0);
      floor.eye(k);
      // a phone's lines are a pixel or two wide from the overview and the pale tiles took a third of their contrast: in the
      // data and the heat layer the tiles go dark there (hall-floor.js tone)
      if (quality.mobile) floor.tone(picked ? 1 - k : 0);
      if (k === was && racks === wasRacks) return;
      was = k; wasRacks = racks;
      // the cooled air's is not; and in an aisle blue is all round, the warm return is what a visitor has to find
      for (const f of heatFlows) if (f.cls === 'cool') f.ribbonAlpha = f.group.userData.cooledAirReturn ? lerp(1.5, 0.35, k) : lerp(1, 0.6, k);
      for (const [m, to, fiber] of pulses) {
        m.gain.value = ease(k, Math.max(to, lerp(to, EYE.racks, racks)));
        if (fiber) { m.lift.value = k * .014; fiber.mostRadius = k > 0 ? lerp(fiber.size, .008, k) : undefined; }   // near by a pulse is a bead on its fiber: hardly wider, and on the front of it
      }
      for (const l of lines) { l.m.opacity = l.opacity * ease(l.to[0] > 1 ? k * k : k, Math.max(l.to[0], lerp(l.to[0], EYE.racks, racks))); l.m.linewidth = l.width * ease(k, l.to[1]); l.m.color.setScalar(l.color * ease(k, l.to[2])); if (l.over) l.m.near.value.set(k, l.over, l.at); }
    });
    scene.userData.eyeLevelOverlays = EYE;
  }
  return built;
}
