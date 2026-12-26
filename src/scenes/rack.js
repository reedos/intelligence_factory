import { RACK_RUNWAY, ROW_RUNWAY, managedRoute, fiberTube } from './fiber-routing.js';
// Scene 3: one rack. Units are meters. Front faces +z, open side faces +x.
// NVL72 class (GB200, GB300, Rubin), or four air-cooled DGX H100 servers.
import { THREE, MAT, Builder, mtx, flow, canvasTex, glowMat, spinners } from '../kit.js';
import { rbox, blinkers, plumes, floorMirror } from '../fx.js';
import { computeMaterials, finishCompute } from './compute-finish.js';
import { frameCompute } from './compute-framing.js';
import { addRackOptics } from './rack-optics.js';
import { addRackMgmt } from './rack-mgmt.js';
import { holdMetal } from './rack-metal.js';
import { etch } from './package-marks.js';
import { rackUnits } from './site-signs.js';
import { RACK, LAYOUT as NVL_LAYOUT, trayY as nvlTrayY, rowH as nvlRowH, bracingTop, usedTop, U_FLOOR, UNITS, ROWS as NVL_ROWS, PULLED as NVL_PULLED, SWITCH_PULLED as NVL_SWITCH_PULLED } from './nvl72-layout.js';
import { componentView } from '../app/housing-frame.js';
import { DGX, DGX_RACK, dgxServerY, dgxUnitY, dgxMgmtY, dgxPduY, dgxRackZ } from './dgx-h100-layout.js';
// The pulled compute tray's cold plates and fans come from the same layout tray.js and tray-rubin.js build the
// tray level from, in tray units (10 cm) converted to the rack's meters below (TRAY_UNIT), so the rack's LOD
// tray cannot silently drift from the authoritative one (tests/rack-tray-match.test.ts checks this stays wired).
import { NVL_TRAY, NVL_BOARD_X, NVL_COLD_PLATES, NVL_FAN_ROTORS, NVL_FRONT, NVL_REAR, nvlHose, nvlWallTube, dgxPowerRoute, dgxNvlRoute, dgxFlowAudit } from './tray.js';
import { RUBIN_COLD_PLATES, RUBIN_FRONT, RUBIN_REAR } from './tray-rubin.js';
import { RUBIN_RACK_SEAT } from './rubin-rack-seat.js';
import { OSFP_U, QSFP_U } from './osfp-size.js';
const TRAY_UNIT = 0.1;
export { NVL_COLD_PLATES };
import { tagHeat, balanceHeat, heatIntensity, PART_W } from '../heat.js';

const U = 0.04445;
// product-shot trim: the champagne bezel band from the server texture, in real geometry; and quick-disconnect collars
const TRIM = new THREE.MeshStandardMaterial({ color: 0xb39a6a, roughness: 0.42, metalness: 0.6 });
const COLLAR = new THREE.MeshStandardMaterial({ color: 0xc7ccd2, roughness: 0.42, metalness: 0.55 });
const AIR_HAZE = '#ff8a4a';                                    // matches the 'air' heat flow color: hot exhaust, decorative only

// Management switch face: 48 RJ45 ports of 1GbE and 4 QSFP28 ports of 100GbE,
// the SN2201's published port count (NVIDIA SN2201 specifications). Port
// grouping, console/management jacks and link LEDs are drawn as representative.
function mgmtFace(g, w, h) {
  const sx = w / 1024, sy = h / 96, r = rng(5);
  g.fillStyle = '#2f353d'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1a1e23'; g.fillRect(0, 0, w, 4 * sy); g.fillRect(0, h - 4 * sy, w, 4 * sy);
  // console and out-of-band jacks, USB
  for (const x of [34, 62]) { g.fillStyle = '#07080a'; g.fillRect(x * sx, 30 * sy, 22 * sx, 20 * sy); g.fillStyle = '#50565e'; g.fillRect((x + 6) * sx, 30 * sy, 10 * sx, 4 * sy); }
  g.fillStyle = '#07080a'; g.fillRect(92 * sx, 34 * sy, 14 * sx, 8 * sy);
  // four blocks of twelve RJ45 (six wide, two high), link LEDs above/below
  for (let b = 0; b < 4; b++) for (let c = 0; c < 6; c++) for (let row = 0; row < 2; row++) {
    const x = (140 + b * 170 + c * 26) * sx, y = (row ? 52 : 18) * sy;
    g.fillStyle = '#5a6068'; g.fillRect(x - 1 * sx, y - 1 * sy, 24 * sx, 24 * sy);
    g.fillStyle = '#060708'; g.fillRect(x, y, 22 * sx, 22 * sy);
    g.fillStyle = '#23272c'; g.fillRect(x + 7 * sx, y + (row ? 16 : 0) * sy, 8 * sx, 6 * sy);
    const lit = r() < 0.7;
    g.fillStyle = lit ? '#5cf29a' : '#1b2a21'; g.fillRect(x + 2 * sx, y + (row ? 23 : -5) * sy, 4 * sx, 3 * sy);
    g.fillStyle = lit && r() < 0.4 ? '#f2b84a' : '#2a2416'; g.fillRect(x + 16 * sx, y + (row ? 23 : -5) * sy, 4 * sx, 3 * sy);
  }
  // four QSFP28 cages, 2 x 2
  for (let c = 0; c < 2; c++) for (let row = 0; row < 2; row++) {
    const x = (842 + c * 62) * sx, y = (row ? 52 : 16) * sy;
    g.fillStyle = '#8a9098'; g.fillRect(x - 2 * sx, y - 2 * sy, 54 * sx, 28 * sy);
    g.fillStyle = '#07080a'; g.fillRect(x, y, 50 * sx, 24 * sy);
  }
  g.fillStyle = '#5cf29a'; g.fillRect(990 * sx, 20 * sy, 6 * sx, 5 * sy);                 // system status
  g.fillStyle = '#d7dbe0'; g.fillRect(990 * sx, 60 * sy, 22 * sx, 10 * sy);              // label pull-tab
}

// 1U tray faces at 0.43 mm per texel (1024 x 96 over 0.44 m). Sourced content only. GB200/GB300 (NVIDIA's DGX GB rack figures
// and compute-tray front views): champagne compute and NVLink switch trays, black power shelves. A compute tray's face is
// three bays (tray.js NVL_FRONT): a BlueField-3/OSFP bay at each end and the center bay with the eight-slot E1.S cage (four
// sleds fitted, NVIDIA: "4x 3.84TB E1.S") and the BMC, USB, DisplayPort and console ports. Its OSFP and QSFP112 cages are
// real geometry (rack-optics.js) and so are its out-of-band RJ45 jacks (rack-mgmt.js), so those are only dark openings here.
// A power shelf: the power-management board with its RJ45 at the left and six supplies with square-mesh grilles and two
// green LEDs each (NVIDIA's power shelf figure). Vera Rubin's compute trays wear the tray level's own front as real geometry
// (rubinFront below, tools/rubin-rack-fronts.mjs), so they have no painted face; its 3RU 110 kW shelves
// (Cisco, Inventec) are drawn black with six supplies. Vent perforation, labels, latches and light pipes are representative
// (ASSUMPTIONS 'nvl72-tray-faces').
const CHAMPAGNE = '#8c7d5a', CHAMPAGNE_DARK = '#5c5139';
function perforate(g, x0, y0, x1, y1, step, rad, color = '#0a0c0f') {
  g.fillStyle = color;
  for (let y = y0, row = 0; y < y1; y += step * 0.87, row++) for (let x = x0 + (row % 2) * step / 2; x < x1; x += step) { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); }
}
function labelStrip(g, x, y, w, h, seed) {
  const r = rng(seed);
  g.fillStyle = '#c9ced3'; g.fillRect(x, y, w, h);
  g.fillStyle = '#1b1e22'; for (let bx = x + 3; bx < x + w - 3; bx += 1 + Math.floor(r() * 3)) if (r() < 0.55) g.fillRect(bx, y + 3, 1, h - 6);
}
function trayTex(kind, generation) {
  const tall = kind === 'ps3';
  return canvasTex(1024, tall ? 288 : 96, (g, w, h) => {
    const rubin = generation === 'rubin', gb = !rubin;
    const px = u => (u + 2.2) / 4.4 * w, py = y => h - y / 0.0436 * h;    // tray units across; y meters above the tray floor (1U)
    if (kind === 'compute' && gb) {
      const F = NVL_FRONT[generation] || NVL_FRONT.gb200;
      g.fillStyle = CHAMPAGNE; g.fillRect(0, 0, w, h);
      g.fillStyle = CHAMPAGNE_DARK; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
      // the bay separators
      for (const x of F.bezelX.slice(1, -1)) { g.fillStyle = '#2a251b'; g.fillRect(px(x) - 2, 4, 4, h - 8); }
      // perforation over each bay, clear of its openings
      const holes = [...F.cageX.map(x => [x, OSFP_U.cageW, F.cageY, OSFP_U.cageH]), ...F.storageX.map(x => [x, QSFP_U.cageW, F.storageY, QSFP_U.cageH]),
        ...F.mgmt.map(m => [m.x, 0.16, m.y, 0.135]), [F.inband.x, 0.16, F.inband.y, 0.135]];
      const open = (x, y) => holes.some(([hx, hw, hy, hh]) => Math.abs(x - px(hx)) < px(hw / 2) - px(0) + 6 && Math.abs(y - py(hy * 0.1)) < (hh / 2) * 0.1 / 0.0436 * h + 6);
      for (const bx of F.bays) {
        g.fillStyle = '#0a0b0c';
        for (let y = 12, row = 0; y < h - 10; y += 7, row++) for (let x = px(bx - 0.6) + (row % 2) * 3.5; x < px(bx + 0.6); x += 7) if (!open(x, y)) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
      }
      // the openings behind the real cages and jacks
      g.fillStyle = '#07080a';
      for (const [hx, hw, hy, hh] of holes) g.fillRect(px(hx - hw / 2), py((hy + hh / 2) * 0.1), px(hw) - px(0), (hh * 0.1) / 0.0436 * h);
      // the E1.S cage: eight slots, four sleds fitted (bays 0, 2, 4, 6); a sled's carrier, latch, light pipe and pull tab
      const dv = F.drives, sw = Math.round(dv.pitch / 4.4 * w);
      dv.x.forEach((dx, i) => {
        const x = Math.round(px(dx)) - sw / 2;
        g.fillStyle = '#121315'; g.fillRect(x, 8, sw - 1, 80);
        if (!dv.fitted.includes(i)) { g.fillStyle = '#2a2b2e'; g.fillRect(x + 3, 12, sw - 7, 72); }
      });
      for (const i of dv.fitted) {
        const dx = dv.x[i], fw = Math.round(dv.w / 4.4 * w), x = Math.round(px(dx)) - fw / 2;
        g.fillStyle = '#545c64'; g.fillRect(x, 10, fw, 76);
        g.fillStyle = '#b9ab84'; g.fillRect(x + 2, 14, fw - 4, 58);
        g.fillStyle = '#1a1f24'; g.fillRect(x + 4, 74, fw - 8, 8);
        g.fillStyle = '#5cf29a'; g.fillRect(x + 4, 16, 4, 4);
      }
      // console: USB under the BMC jack, DisplayPort and USB-C beside it, the pull tab
      g.fillStyle = '#07080a'; g.fillRect(px(F.console.usbX) - 11, py(0.017) - 6, 22, 11);
      g.fillRect(px(F.console.dpX) - 8, py(0.03) - 6, 16, 10); g.fillRect(px(F.console.dpX) - 7, py(0.017) - 4, 14, 8);
      g.fillStyle = '#1a1b1d'; g.fillRect(px(F.console.pullX) - 3, 10, 6, 76);
      g.fillStyle = '#47cfff'; g.fillRect(px(0.66), 14, 6, 6);
      return;
    }
    if (kind === 'switch' && gb) {
      // NVLink switch tray (NVIDIA's rack figures and SuperPOD components): champagne, perforated, with the BMC RJ45 and the two
      // COMe RJ45 management ports and a USB port at the left
      g.fillStyle = CHAMPAGNE; g.fillRect(0, 0, w, h);
      g.fillStyle = CHAMPAGNE_DARK; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
      perforate(g, 230, 14, 980, 84, 7, 2.2);
      for (let k = 0; k < 3; k++) { g.fillStyle = '#5c5f63'; g.fillRect(60 + k * 44, 30, 36, 34); g.fillStyle = '#07080a'; g.fillRect(63 + k * 44, 33, 30, 28); g.fillStyle = '#5cf29a'; g.fillRect(64 + k * 44, 26, 5, 3); }
      g.fillStyle = '#07080a'; g.fillRect(196, 38, 22, 12);
      return;
    }
    if (kind === 'ps' || kind === 'ps3') {
      // a black power shelf: the power-management board (RJ45, LEDs) at the left, six supplies with square-mesh grilles
      g.fillStyle = '#16181b'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0a0b0c'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
      g.fillStyle = '#202327'; g.fillRect(6, 8, 56, h - 16);
      g.fillStyle = '#07080a'; g.fillRect(16, h / 2 - 12, 30, 24); g.fillStyle = '#5cf29a'; g.fillRect(16, h / 2 - 20, 5, 4);
      for (let k = 0; k < 6; k++) {
        const x = 70 + k * 158;
        g.fillStyle = '#1e2125'; g.fillRect(x, 8, 152, h - 16);
        g.fillStyle = '#060708'; g.fillRect(x, 8, 2, h - 16);
        // square mesh
        g.fillStyle = '#0b0c0e'; for (let yy = 16; yy < h - 14; yy += 6) for (let xx = x + 30; xx < x + 140; xx += 6) g.fillRect(xx, yy, 4, 4);
        g.fillStyle = '#5cf29a'; g.fillRect(x + 8, 14, 7, 5); g.fillRect(x + 18, 14, 7, 5);
        g.fillStyle = '#2b2f34'; g.fillRect(x + 6, h - 30, 18, 14);
      }
      return;
    }
    g.fillStyle = '#2f363e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0d0e10'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
    g.fillStyle = '#4a525b'; g.fillRect(0, 4, w, 2);                                  // folded top edge catches light
    if (kind === 'switch') {
      perforate(g, 380, 16, 900, 84, 9, 3);
      labelStrip(g, 916, 20, 80, 22, 9);
      g.fillStyle = '#5cf29a'; g.fillRect(930, 60, 8, 6); g.fillRect(948, 60, 8, 6);
    } else if (kind === 'mgmt') {
      mgmtFace(g, w, h);
    } else {
      g.fillStyle = '#16181c'; g.fillRect(0, 0, w, h);
    }
  });
}

export function build(opts) {
  const result = opts.model.accel.gpusPerRack === 72 ? buildNVL(opts) : buildHGX(opts);
  finishCompute(result.scene, computeMaterials());
  addRackOptics(result, opts.model.accel.id, opts.quality);
  if (opts.model.accel.gpusPerRack === 72) addRackMgmt(result, opts.model.accel.id, opts.quality);   // 1 GbE management leads (rack-mgmt.js)
  // Where compute-blender prints the voltage marks once the authored hardware is in place (electrical-marks.js):
  // the busway housing's front face and, on NVL72 racks, the busbar's free span at the management slot.
  result.printMarks = { manifolds: result.manifoldTags || [], busway: { x0: -0.6 - 1.6, x1: -0.6 + 1.6, y: 3.2 - 0.035, zFront: -0.25 + 0.075 }, busbar: result.busbarTag || null };
  frameCompute(result, 'rack', opts.model.accel.id);
  result.afterMetals = holdMetal;
  return result;
}

// A product shot: a dark studio stage (see stage.js envScene('studio') for the softbox and rim strips this lights
// reflections with), our own key + rim to match, a little bloom and AO, and desktop depth of field on tour close-ups.
const LOOK = { exposure: 1.0, bloom: 0.48, threshold: 1.3, ao: 0.14, env: 'studio', envIntensity: 0.4, dof: true };

// EIA-310 (19-inch) front mounting: panels 482.6 mm wide, so an ear's outer edge is 241.3 mm from the center; the
// mounting holes 465.1 mm apart. Until 12/03/2026 the NVL72 ears, their screws and the front rails stood at 245 to
// 250 mm: a 520 mm panel, 4 mm a side too wide, with the hole pattern 51 mm outboard on the cabinet's folded edge.
const EIA = { earX: 0.2413 - 0.015, holeX: 0.23255, railX: 0.2386, railW: 0.03 };
function room(scene, quality, S, N, W, H, D, { rearRail = null, rails = null, seat = null } = {}) {   // seat: Vera Rubin's front rails (rubin-rack-seat.js)
  scene.background = new THREE.Color(0x0a0d13);
  scene.fog = new THREE.Fog(0x0a0d13, 3.4, 11.5);                                   // soft floor falloff into the dark stage
  scene.add(new THREE.HemisphereLight(0xa9bbdc, 0x15171b, 0.85));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.position.set(3, 5, 4); key.target.position.set(0, 1, 0);
  if (quality.shadows) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 3.5, bottom: -1, near: 1, far: 14 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01; }
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x8fc2ff, 1.2); rim.position.set(-3.4, 3.2, -4.2); scene.add(rim);
  const faceFill = new THREE.DirectionalLight(0xdce6ef, 0.8); faceFill.position.set(-1, 2, 6); scene.add(faceFill);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.5, metalness: 0.2 }));
  floor.name = 'Studio floor';                                                      // the stage lays its tiled floor at this height (studio-stage.js)
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  if (quality.reflections) scene.add(floorMirror(9, 9, { y: 0.0016, strength: 0.16, tint: '#9fb2cc', blur: 1.8 }));
  S.slab(W, H, D, MAT.rack, rails ? -(W + 0.02) : -0.62, 0, 0);                    // the neighbor rack, the same cabinet
  const X = W / 2, ZF = D / 2, ZB = -D / 2;
  for (const x of [-X + 0.02, X - 0.02]) for (const z of [ZF - 0.03, ZB + 0.03]) S.box(0.035, H, 0.035, MAT.rack, x, H / 2, z);
  S.slab(W, 0.04, D, MAT.rack, 0, H - 0.04, 0);
  S.slab(W, 0.1, D, MAT.rack, 0, 0, 0);
  // side panel: a sheet inside the cabinet's own width (it stood 15 mm outside it, and the authored cover 49 mm, into the neighbor rack)
  rbox(S, 0.004, H - 0.006, D - 0.006, MAT.rackFace, -X + 0.006, H / 2, 0, { r: 0.03 });
  const feetX = rails ? X - 0.05 : 0.25, feetZ = rails ? ZF - 0.085 : 0.45;
  for (const x of [-feetX, feetX]) for (const z of [-feetZ, feetZ]) N.cyl(0.025, 0.04, MAT.darkSteel, x, 0.02, z, 12);
  if (rails) {
    // A DGX H100 cabinet (dgx-h100-layout.js DGX_RACK.rail): the 19-inch mounting rails stand at the EIA-310 spacing inside the
    // 800 mm cabinet, the front pair where the chassis mount and the rear pair 30 in behind them; they carry the hole pattern.
    for (const x of [-rails.x, rails.x]) {
      N.box(rails.w, H - 0.2, 0.012, MAT.galv, x, H / 2, rails.front - 0.0075);
      N.box(rails.w, H - 0.2, 0.012, MAT.galv, x, H / 2, rails.rear + 0.0075);
    }
  } else {
    const out = EIA.railX + EIA.railW / 2, inner = seat ? seat.railInner : EIA.railX - EIA.railW / 2;
    for (const s of [-1, 1]) N.box(out - inner, H - 0.2, 0.012, MAT.galv, s * (out + inner) / 2, H / 2, seat ? seat.railZ : ZF - 0.06);   // front rails, where the ears land
    if (rearRail) for (const x of [-rearRail.x, rearRail.x]) N.box(0.008, H - 0.2, 0.012, MAT.galv, x, H / 2, rearRail.z);
    else for (const x of [-X + 0.05, X - 0.05]) N.box(0.012, H - 0.2, 0.012, MAT.galv, x, H / 2, ZB + 0.06);
  }
  // Folded enclosure edges catch a continuous reflection down the cabinet.
  // This is mechanical trim, deliberately non-emissive so it cannot be mistaken
  // for a power or data route.
  for (const x of [-X + 0.016, X - 0.016]) {
    rbox(N, 0.009, H - 0.18, 0.012, COLLAR, x, H / 2, ZF - 0.02, { r: 0.18 });
    // EIA-310 hole pattern: three holes per unit (6.35, 22.2 and 38.1 mm up from its bottom), 48 units from U_FLOOR; on the NVL72
    // cabinet's folded front edges, on a DGX H100 cabinet's front mounting rails
    // (on the NVL72 cabinet's front rails too, since 12/03/2026: they were on its folded front edges)
    const hx = Math.sign(x) * (rails ? rails.holeX : EIA.holeX), hz = rails ? rails.front - 0.0005 : seat ? seat.railZ + 0.0065 : ZF - 0.0535;
    if (!quality.mobile) for (let u = 0; u < UNITS; u++) for (const dy of [0.00635, 0.0222, 0.0381]) {
      N.box(0.004, 0.004, 0.001, MAT.black, hx, U_FLOOR + u * U + dy, hz);
    }
  }
  rbox(N, W - 0.04, 0.008, D - 0.025, MAT.darkSteel, 0, H + 0.004, 0, { r: 0.28 });
  if (rails) rackUnits(scene, { X, ZF: rails.front + 0.0525, U, H, floor: U_FLOOR, units: UNITS, labelX: rails.x + rails.w / 2 - 0.006 });   // beside the rail holes
  else rackUnits(scene, { X, ZF: seat ? seat.railZ + 0.06 : ZF, U, H, floor: U_FLOOR, units: UNITS });   // U numbers beside the rail holes (site-signs.js)
}

// Overhead plug-in busway and the rack's two tap-off units (the A and B feeds).
// Generic plug-in busway hardware: ribbed aluminum housing on threaded-rod
// hangers and strut, outlet covers every 0.6 m, a bolted joint pack, and steel
// tap-off boxes with breaker handles and a cord grip. Shape and dimensions are
// representative, not a named product (ASSUMPTIONS 'busway-tapoff-hardware').
// The voltage color stays on the moving flow and a thin status stripe.
const TAPBODY = new THREE.MeshStandardMaterial({ color: 0x70767d, roughness: 0.55, metalness: 0.35 }); TAPBODY.name = 'Tap-off powder-coated steel';
const BUSWAY = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.4, metalness: 0.75 }); BUSWAY.name = 'Busway extruded aluminum';
const GLAND = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.7, metalness: 0.05 }); GLAND.name = 'Cord grip and grommet';
function labelTex(text) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#e6e2d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#111317'; g.fillRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#e6e2d6'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  });
}
const TAP = { y: 2.98, glandY: 2.83 };
function busway(scene, S, N, xs, stripeColor, H, { bz = -0.25, labels = ['A', 'B'], grommets = true } = {}) {
  const bx = -0.6, by = 3.2, len = 3.2;
  S.box(len, 0.12, 0.15, BUSWAY, bx, by, bz);
  for (const s of [-1, 1]) N.box(len, 0.022, 0.001, MAT.darkSteel, bx, by + 0.012, bz + s * 0.0755);   // extrusion groove
  for (let x = bx - len / 2 + 0.3; x < bx + len / 2 - 0.1; x += 0.6) if (xs.every(t => Math.abs(t - x) > 0.14)) {
    N.box(0.1, 0.012, 0.11, MAT.darkSteel, x, by - 0.067, bz);                                             // plug-in outlet cover
    N.box(0.02, 0.006, 0.02, MAT.galv, x + 0.035, by - 0.074, bz + 0.04);
  }
  N.box(0.16, 0.15, 0.19, MAT.darkSteel, bx - 1.2, by, bz);                                                  // bolted joint pack
  for (const dx of [-0.05, 0.05]) for (const dy of [-0.045, 0.045]) N.cylZ(0.007, 0.012, MAT.galv, bx - 1.2 + dx, by + dy, bz + 0.1, 8);
  for (const x of [-0.25, 0.25, -1.45]) {                                                                   // threaded rods, strut under the housing
    N.strut([x, by - 0.075, bz], [x, 3.8, bz], 0.005, MAT.darkSteel, 6);
    N.box(0.042, 0.042, 0.26, MAT.galv, x, by - 0.082, bz);
    N.cyl(0.011, 0.012, MAT.galv, x, by - 0.108, bz, 6);
  }
  xs.forEach((x, i) => {
    const top = by - 0.066;
    N.box(0.09, 0.055, 0.1, MAT.darkSteel, x, top - 0.0285, bz);                                               // hook-and-clamp plug head
    for (const s of [-1, 1]) N.box(0.012, 0.05, 0.13, MAT.galv, x + s * 0.05, top + 0.01, bz);
    rbox(S, 0.2, 0.2, 0.15, TAPBODY, x, TAP.y, bz, { r: 0.04 });
    N.box(0.12, 0.07, 0.004, MAT.black, x - 0.01, TAP.y + 0.035, bz + 0.076);                                 // breaker window
    for (let k = 0; k < 3; k++) { N.box(0.018, 0.04, 0.004, MAT.darkSteel, x - 0.05 + k * 0.04, TAP.y + 0.035, bz + 0.079); N.box(0.012, 0.014, 0.012, MAT.white, x - 0.05 + k * 0.04, TAP.y + 0.045, bz + 0.085); }
    N.box(0.16, 0.012, 0.003, stripeColor, x, TAP.y - 0.06, bz + 0.0765);                                      // thin status stripe
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.045), new THREE.MeshStandardMaterial({ map: labelTex(labels[i]), roughness: 0.6 }));
    label.position.set(x + 0.06, TAP.y - 0.02, bz + 0.0762); scene.add(label);
    N.cyl(0.02, 0.03, GLAND, x, TAP.y - 0.118, bz, 12);                                                      // cord grip
    N.cyl(0.014, 0.018, MAT.darkSteel, x, TAP.glandY + 0.012, bz, 10);
    if (grommets) {
      N.cyl(0.03, 0.01, GLAND, x, H + 0.018, bz, 16);                                                        // brush grommet at the rack top
      N.cyl(0.022, 0.012, MAT.black, x, H + 0.02, bz, 16);
    }
  });
}

// Rack ears, captive screws and a few patched copper leads that dress down to
// the side cable manager, so the out-of-band network reads as cabled hardware.
const CAT6 = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.05 }); CAT6.name = 'Management patch lead';
function mgmtHardware(N, y, z, heavy, seed = 3, { leads: dressed = true, land = null } = {}) {
  for (const x of [-EIA.earX, EIA.earX]) N.box(0.03, U * 0.9, 0.01, MAT.galv, x, y, z + 0.005);
  if (heavy) earFasteners(N, y, z + 0.0115);
  // port x positions follow mgmtFace(): 0.44 m face, 1024 px texture
  // Dressed, not draped: each lead leaves its lower-row port, turns down to a
  // harness line under the port field and runs level to the side manager.
  // Every lead has its own depth so no two runs share a surface.
  // (NVL72 racks pass leads: false: their switches are cabled tray by tray in rack-mgmt.js, and these five leads ended
  // in the air beside the front rail)
  // `land` gives each lead its far end (one entry a lead: the points after the side manager, and where its plug goes);
  // without it the lead stops at the manager, as it did on every rack until 12/04/2026.
  const leads = !dressed ? [] : land ? [2, 9, 16].slice(0, Math.min(land.length, heavy ? 3 : 2)) : heavy ? [2, 5, 9, 16, 21] : [5, 16];
  leads.forEach((c, i) => {
    const b = Math.floor(c / 6), x = -0.22 + (140 + b * 170 + (c % 6) * 26 + 11) / 1024 * 0.44, yy = y - 0.0085;
    const zr = z + 0.026 + i * 0.006, yh = y - U * 0.36;
    N.box(0.0095, 0.0085, 0.02, CAT6, x, yy, z + 0.01);                                                      // plug boot
    const path = [[x, yy, z + 0.02], [x, yy - 0.003, zr - 0.002], [x + 0.004, yh, zr], [0.228, yh, zr], [0.25, yh + 0.004, zr + 0.004], [0.262, yh + 0.012, z + 0.032], ...(land ? land[i].tail(yh + 0.012) : [])];
    if (land) N.box(0.0095, 0.0085, 0.02, CAT6, ...land[i].plug);                                            // the plug at the far end
    for (let k = 1; k < path.length; k++) N.strut(path[k - 1], path[k], 0.0026, CAT6, 6);
  });
}

// Unused rack units: one 1U brush-strip cable manager above the top switch,
// then individual 1U snap-in blanking panels, not one tall sheet. Panel count
// fills whatever space is left; styling is representative (ASSUMPTIONS
// 'rack-elevation-fill').
function blankTex(brush) {
  return canvasTex(1024, 96, (g, w, h) => {
    g.fillStyle = '#1b1f24'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#07080a'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
    g.fillStyle = '#2a3037'; g.fillRect(0, 3, w, 2);
    if (brush) {
      g.fillStyle = '#050607'; g.fillRect(90, 30, w - 180, 36);
      const r = rng(21); g.strokeStyle = '#2c3137'; g.lineWidth = 1;
      for (let x = 92; x < w - 92; x += 2) { g.beginPath(); g.moveTo(x, 31); g.lineTo(x + (r() - 0.5) * 3, 48 - r() * 4); g.stroke(); g.beginPath(); g.moveTo(x, 65); g.lineTo(x + (r() - 0.5) * 3, 48 + r() * 4); g.stroke(); }
    } else {
      g.fillStyle = '#23282e'; for (const y of [30, 60]) g.fillRect(40, y, w - 80, 3);     // pressed stiffening ribs
    }
    for (const x of [14, w - 42]) { g.fillStyle = '#3a4149'; g.fillRect(x, 26, 28, 44); g.fillStyle = '#0c0e10'; g.fillRect(x + 8, 34, 12, 28); }   // snap tabs
  });
}
function blanking(scene, N, y0, y1, z, w, { brush: withBrush = true } = {}) {
  const n = Math.floor((y1 - y0) / U + 0.001);
  if (n < 1) return;
  const side = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.7, metalness: 0.2 });
  const mats = [0, 1].map(k => new THREE.MeshStandardMaterial({ map: blankTex(k === 0), roughness: 0.68, metalness: 0.25 }));
  mats[0].name = 'Brush-strip cable manager'; mats[1].name = 'Snap-in blanking panel';
  if (withBrush) {
    const brush = new THREE.Mesh(new THREE.BoxGeometry(w, U * 0.97, 0.012), [side, side, side, side, mats[0], side]);
    brush.position.set(0, y0 + U / 2, z); scene.add(brush);
  }
  const first = withBrush ? 1 : 0;   // without the cable manager (a DGX H100 rack's unused units below and between the servers) every unit is a panel
  const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(w, U * 0.97, 0.008), [side, side, side, side, mats[1], side], n - first);
  for (let k = first; k < n; k++) panels.setMatrixAt(k - first, mtx(0, y0 + (k + 0.5) * U, z - 0.002));
  panels.castShadow = panels.receiveShadow = true; scene.add(panels);
  // back plate behind the panels closes any sliver left over at the top
  N.box(w, y1 - y0, 0.004, MAT.black, 0, (y0 + y1) / 2, z - 0.012);
}

// Horizontal rack PDU's rear (outlet) face, 2U: a row of C19 outlets in two branch-circuit banks, each bank with its own
// colored band, and a breaker pair and meter window at the input end. Outlet type follows the C19/C20 cords NVIDIA ships
// with the DGX H100; outlet count, banks, colors and layout are representative (ASSUMPTIONS 'h100-pdu-cords'). `outlets`
// gives each outlet's x across the 0.44 m face, `inputLeft` puts the breaker end at the face's left as seen from the rear.
function pduTex(outlets, inputLeft) {
  return canvasTex(1024, 200, (g, w, h) => {
    const px = x => (0.22 - x) / 0.44 * w;                                      // seen from the rear: +x is on the left
    g.fillStyle = '#3d434a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2f35'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
    const half = outlets.length / 2, colors = ['#4f8fd6', '#e0a83a'];
    for (let b = 0; b < 2; b++) {
      const xs = outlets.slice(b * half, (b + 1) * half).map(px), x0 = Math.min(...xs) - 34, x1 = Math.max(...xs) + 34;
      g.fillStyle = '#2a2f35'; g.fillRect(x0, 22, x1 - x0, h - 44);
      g.fillStyle = colors[b]; g.fillRect(x0, 22, x1 - x0, 8);
    }
    for (const x of outlets.map(px)) {
      g.fillStyle = '#6a717a'; g.fillRect(x - 30, 58, 60, 96);
      g.fillStyle = '#0a0b0d'; g.fillRect(x - 26, 62, 52, 88);
      g.fillStyle = '#5b626b'; g.fillRect(x - 15, 84, 6, 30); g.fillRect(x + 9, 84, 6, 30); g.fillRect(x - 6, 124, 12, 6);
    }
    const ix = inputLeft ? 40 : w - 112;                                        // breakers and the meter at the input end
    g.fillStyle = '#16191d'; g.fillRect(ix, 40, 72, 120);
    for (let k = 0; k < 2; k++) { g.fillStyle = '#d7dadd'; g.fillRect(ix + 10 + k * 30, 56, 20, 34); }
    g.fillStyle = '#0e2a33'; g.fillRect(ix + 8, 110, 56, 30); g.fillStyle = '#6fc3e0'; g.fillRect(ix + 14, 118, 40, 12);
  });
}

// Seeded generator: every build, and the Blender export, draws identical surface detail.
function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }

// DGX H100 front bezel: NVIDIA describes it as decorative metal foam with
// handles. Open-cell foam is drawn as a height field of overlapping pores,
// giving a matching color map and tangent-space normal map. Cell size is
// representative (ASSUMPTIONS 'dgx-h100-bezel-rear').
function foamMaps(w = 512, h = 400, seed = 7) {
  // Dense, overlapping shallow pores leave a web of struts rather than isolated
  // dark holes on a flat plate; the tile repeats 2 x 2 so a cell is about 1-2 mm.
  const r = rng(seed), H = new Float32Array(w * h).fill(1);
  for (let n = 0, count = Math.round(w * h / 7); n < count; n++) {
    const cx = r() * w, cy = r() * h, rad = 1.6 + r() * r() * 2.4, depth = 0.3 + r() * 0.3;
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / rad; if (d >= 1) continue;
      const i = ((y + h) % h) * w + ((x + w) % w), v = 1 - depth * (1 - d * d);
      if (v < H[i]) H[i] = v;
    }
  }
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  const repeat = [2, 2];
  const map = canvasTex(w, h, (g) => {
    const img = g.createImageData(w, h), d = img.data;
    for (let i = 0; i < w * h; i++) {
      const k = 0.46 + 0.62 * Math.pow(H[i], 1.6), j = 0.96 + 0.08 * ((i * 2654435761 >>> 0) / 4294967296);
      d[i * 4] = Math.min(255, DGX_RACK.bezel.rgb[0] * k * j); d[i * 4 + 1] = Math.min(255, DGX_RACK.bezel.rgb[1] * k * j); d[i * 4 + 2] = Math.min(255, DGX_RACK.bezel.rgb[2] * k * j); d[i * 4 + 3] = 255;
    }
    g.putImageData?.(img, 0, 0);
  }, { repeat });
  const normalMap = canvasTex(w, h, (g) => {
    const img = g.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 1.6, dy = (at(x, y + 1) - at(x, y - 1)) * 1.6, len = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = 128 + 127 * dx / len; d[i + 1] = 128 + 127 * dy / len; d[i + 2] = 128 + 127 / len; d[i + 3] = 255;
    }
    g.putImageData?.(img, 0, 0);
  }, { srgb: false, repeat });
  const mat = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.55, metalness: 0.8 });
  mat.name = 'DGX bezel metal foam';
  return mat;
}

// DGX H100 rear, as the user guide's rear figure lays it out: the GPU tray's
// perforated exhaust over the top 60%, the motherboard tray's I/O band under it
// (riser slots either side, the OSFP cages in the middle, the management row),
// six supplies across the bottom, in their open bay here (supplyBay() draws them).
// Hole size and port shapes are representative (ASSUMPTIONS 'dgx-h100-bezel-rear').
function serverRearTex(k = 3) {
  // drawn k times finer than its 512 x 406 plan: the supplies view stands close to it. px: where x across the chassis falls,
  // seen from behind; the network cards' two openings lie behind the port frames rack-optics.js stands on them (DGX.storageX)
  const px = x => (0.22 - x * 0.1) / 0.44 * 512;
  return canvasTex(512 * k, 406 * k, (g) => {
    const w = 512, h = 406; g.scale(k, k);
    g.fillStyle = '#4a515a'; g.fillRect(0, 0, w, h);
    const r = rng(11);
    const perforate = (x0, y0, x1, y1, step, rad) => {
      g.fillStyle = '#07080a';
      for (let y = y0, row = 0; y < y1; y += step * 0.87, row++) for (let x = x0 + (row % 2) * step / 2; x < x1; x += step) { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); }
    };
    // GPU tray exhaust, framed by folded sheet seams
    g.fillStyle = '#3a4048'; g.fillRect(8, 6, w - 16, 238); perforate(16, 14, w - 12, 240, 9, 3.1);
    // motherboard tray I/O band: riser brackets either side, the cage window in the middle, the management row below
    g.fillStyle = '#1c2026'; g.fillRect(8, 249, w - 16, 100);
    for (const x0 of [14, 330]) for (const y0 of [256, 284]) { g.fillStyle = '#4a515a'; g.fillRect(x0, y0, 168, 24); g.fillStyle = '#050607'; for (const x of DGX.storageX) if (px(x) > x0 && px(x) < x0 + 168) g.fillRect(px(x) - 11, y0 + 5, 22, 12); }
    g.fillStyle = '#2b3037'; g.fillRect(190, 262, 132, 46);
    for (let i = 0; i < 2; i++) { g.fillStyle = '#050607'; g.fillRect(200 + i * 30, 318, 22, 18); g.fillStyle = '#5a6068'; g.fillRect(200 + i * 30, 318, 22, 3); }
    g.fillStyle = '#050607'; g.fillRect(30, 322, 14, 10); g.fillRect(50, 322, 14, 10); g.fillRect(80, 320, 30, 14); g.fillRect(270, 318, 40, 16); g.fillRect(400, 320, 30, 14);
    g.fillStyle = '#0b0d10'; g.fillRect(8, 353, w - 16, h - 353 - 4);
  });
}

// One of the DGX H100's six supplies, seen from behind: 67.5 x 38.5 mm of plated steel with a perforated exhaust, a pull
// handle and a C20 inlet, and (supplyPlug) the cord's molded C19 in it. Real sizes for the inlet and plug: a C19 is about
// 31 x 24 mm. Face layout representative (ASSUMPTIONS 'dgx-h100-bezel-rear'). Meters, the origin at the face's center on
// the chassis' rear plane, the face toward -z; +x is on the viewer's left.
const SUPPLY = { w: 0.0675, h: 0.0385, d: 0.0036, inlet: [-0.0155, 0.003], pitch: 0.0705, x0: 0.1779, y: -0.1498, plugEnd: -0.0305 };
function supplyFaceTex(k) {
  return canvasTex(540 * k, 308 * k, g => {
    g.scale(8 * k, 8 * k);                                                     // millimeters from here
    g.fillStyle = '#c9ced2'; g.fillRect(0, 0, 67.5, 38.5);
    const r = rng(5);
    for (let y = 0; y < 38.5; y += 0.25) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(30,38,48,.05)'; g.fillRect(0, y, 67.5, 0.25); }
    // the exhaust: a pressed panel of round holes, each with its lit lower lip
    g.fillStyle = 'rgba(20,26,34,.16)'; g.fillRect(2.6, 2.6, 24.4, 33.3);
    for (let y = 5, row = 0; y < 35; y += 2.5, row++) for (let x = 4.9 + (row % 2) * 1.45; x < 25.6; x += 2.9) {
      g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x, y + 0.16, 1.13, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0a0c0f'; g.beginPath(); g.arc(x, y, 1.08, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(16,20,26,.75)'; g.lineWidth = 0.5; g.strokeRect(0.25, 0.25, 67, 38);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.25; g.strokeRect(0.7, 0.7, 66.1, 37.1);
    for (const x of [64.6, 35.2]) { g.fillStyle = '#8b9299'; g.beginPath(); g.arc(x, 35, 1.1, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2a2e34'; g.fillRect(x - 0.75, 34.85, 1.5, 0.3); }
  });
}
function supplyBay(mats, fine) {
  const { w, h, d, inlet: [ix, iy] } = SUPPLY, B = new Builder(), seg = fine ? 12 : 6;
  B.box(w, h, d, mats.steel, 0, 0, -d / 2);
  for (const e of [-1, 1]) B.box(w, 0.0012, 0.0012, mats.steel, 0, e * (h / 2 - 0.0006), -d - 0.0006);         // folded lips, top and bottom
  B.box(0.0335, 0.0264, 0.0012, mats.plug, ix, iy, -d - 0.0006);                                               // the C20 inlet's flange
  B.cyl(0.0017, 0.029, mats.steel, 0.0052, 0, -0.0155, seg);                                                   // pull handle, upright beside the inlet
  for (const e of [-1, 1]) B.cylZ(0.0017, 0.0135, mats.steel, 0.0052, e * 0.0138, -0.0098, seg);
  B.box(0.012, 0.0042, 0.0045, mats.plug, ix, -0.0148, -d - 0.0022);                                           // release latch
  return B;
}
function supplyPlug(mat, fine) {
  const { d, inlet: [ix, iy] } = SUPPLY, B = new Builder(), z0 = -d - 0.0012;
  if (fine) { rbox(B, 0.031, 0.0238, 0.015, mat, ix, iy, z0 - 0.0065, { r: 0.16 }); rbox(B, 0.0225, 0.0172, 0.008, mat, ix, iy, z0 - 0.0155, { r: 0.3 }); }
  else { B.box(0.031, 0.0238, 0.014, mat, ix, iy, z0 - 0.007); B.box(0.0225, 0.0172, 0.005, mat, ix, iy, z0 - 0.0165); }
  B.cylZ(0.0058, 0.0092, mat, ix, iy, -0.026, fine ? 14 : 8);                                                  // strain relief, ribbed
  if (fine) for (const z of [-0.0245, -0.0275]) B.cylZ(0.0068, 0.0014, mat, ix, iy, z, 14);
  return B;
}

// a proud trim bar (top or bottom) plus a small handle nub in front of a panel face at (cx, cy, facez)
function bezel(B, cx, cy, halfW, halfH, facez, mat = TRIM) {
  rbox(B, halfW * 2, 0.01, 0.012, mat, cx, cy - halfH + 0.005, facez + 0.007, { r: 0.3 });
  rbox(B, halfW * 2, 0.01, 0.012, mat, cx, cy + halfH - 0.005, facez + 0.007, { r: 0.3 });
  rbox(B, 0.03, 0.05, 0.012, mat, cx + halfW - 0.05, cy, facez + 0.007, { r: 0.25 });
}

// Representative captive heads on the mounting ears already drawn below.
// A dark slot sits on each head; no new connector or functional port is implied.
function earFasteners(B, y, z, offsets = [0]) {
  for (const x of [-EIA.holeX, EIA.holeX]) for (const dy of offsets) {
    B.cylZ(0.004, 0.003, COLLAR, x, y + dy, z, 10);
    B.box(0.0045, 0.0008, 0.0004, MAT.black, x, y + dy, z + 0.0017);
  }
}

// Low-relief service geometry over the existing representative front panel:
// recessed grille frame, folded border and two-ended pull handle. Grille bars
// are ventilation, not additional I/O port counts.
function serviceFace(B, y, z, heavy, kind, rubin = false) {
  if (kind === 'ps') {
    // a black shelf: no folded collar line, a dark pull handle at each end
    for (const x of [-0.212, 0.212]) rbox(B, 0.008, (rubin ? 3 : 1) * U * 0.5, 0.006, MAT.black, x, y, z + 0.004, { r: 0.3 });
    return;
  }
  rbox(B, 0.414, 0.003, 0.004, rubin ? COLLAR : TRIM, 0, y - U * 0.43, z + 0.002, { r: 0.3 });
  if (kind === 'switch' && rubin) {
    B.box(0.147, U * 0.58, 0.002, MAT.black, -0.126, y, z + 0.0015);
    if (heavy) for (let i = 0; i < 20; i++) B.box(0.0015, U * 0.48, 0.0025, MAT.darkSteel, -0.195 + i * 0.0073, y, z + 0.0035);
  }
  // champagne curved pull handles at both ends (NVIDIA's DGX GB figures; ServeTheHome: the gold features on the NVLink switch
  // trays are handles); Rubin's compute trays bring their own front
  const gold = kind === 'switch' || !rubin;
  for (const x of gold && kind === 'compute' ? [-0.212, 0.212] : [-0.204, 0.194]) {
    if (gold) {
      // bent pull handle: two standoffs and a proud grip bar
      for (const dy of [-0.013, 0.013]) B.box(0.008, 0.005, 0.016, TRIM, x, y + dy, z + 0.008);
      rbox(B, 0.011, U * 0.72, 0.006, TRIM, x, y, z + 0.0185, { r: 0.35 });
      continue;
    }
    rbox(B, 0.009, U * 0.57, 0.004, COLLAR, x, y, z + 0.004, { r: 0.22 });
    // The black grip sits on the collar front; its rear must not coincide
    // with the collar rear (which caused a second, overlapping back face).
    B.box(0.005, U * 0.34, 0.002, MAT.black, x, y, z + 0.007);
  }
}

// ---------- four DGX H100 servers, air-cooled ----------
// The cabinet, elevation, front and power strips follow dgx-h100-layout.js DGX_RACK (NVIDIA's DGX SuperPOD H100 data center
// design and DGX H100 user guide; 10/31/2026, research/hardware-audit-fixes-2026-10-30-compute.md).
function buildHGX({ quality, model, state }) {
  const scene = new THREE.Scene();
  const flows = [], dataFlows = [], heatFlows = [];
  const S = new Builder(), N = new Builder();
  // NVIDIA's recommended 800 x 1,200 mm cabinet, not the NVL72's 600 x 1,070
  const { W, D, H } = DGX_RACK.cabinet, X = W / 2, ZF = D / 2, ZB = -D / 2;
  const RZ = dgxRackZ(), RL = DGX_RACK.rail, front = RZ.front;            // the front rails (chassis fronts), the chassis rear, the rear rails
  room(scene, quality, S, N, W, H, D, { rails: { x: RL.x, w: RL.w, holeX: RL.holeX, front, rear: RZ.rearRail } });
  const SU = DGX_RACK.SU, sw = DGX_RACK.chassisW, sd = DGX_RACK.chassisD;      // dgx-h100-layout.js: the hall's rack faces draw the same bezels
  const sy = dgxServerY;                                                       // server centers, bottom up
  // An exploded service position exposes the complete server instead of
  // burying the CPU board under the next chassis. Not an operating position.
  const PULLED = 2, out = 1.0;
  const side = new THREE.MeshStandardMaterial({ color: 0x454c55, roughness: 0.5, metalness: 0.5 });
  const rear = new THREE.MeshStandardMaterial({ map: serverRearTex(quality.mobile ? 2 : 3), roughness: 0.6, metalness: 0.25 });
  const foam = foamMaps();
  const { ears, screws, controls, logo, bezel: BZ } = DGX_RACK;
  const tan = new THREE.MeshStandardMaterial({ color: new THREE.Color(`rgb(${ears.rgb.join(',')})`), roughness: 0.46, metalness: 0.35 }); tan.name = 'DGX bezel ears painted tan';
  const stripMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(`rgb(${logo.rgb.join(',')})`), roughness: 0.4, metalness: 0.3 }); stripMat.name = 'DGX bezel logo strip';
  const inRack = [0, 1, 3];
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(sw, SU * 0.98, sd), [side, side, side, side, MAT.rackFace, rear], inRack.length);
  inRack.forEach((k, n) => m.setMatrixAt(n, mtx(0, sy(k), front - sd / 2)));
  m.castShadow = m.receiveShadow = true; scene.add(m);
  // The front of every closed server, as NVIDIA's "With a Bezel" figure lays it out: the painted mounting ears out to +-0.241 m
  // with three rack screws each, the power button (status LED), UID button and fault LED on the right ear, the metal-foam bezel
  // between the ears and the smooth strip at its left that carries the NVIDIA wordmark. No handles on the face.
  const earFront = front + 0.009;
  inRack.forEach(k => { for (const x of ears.x) N.box(ears.w, ears.h, 0.009, tan, x, sy(k), front + 0.0045); });
  if (!quality.mobile) inRack.forEach(k => { for (const x of screws.x) for (const dy of screws.dy) {
    N.cylZ(0.0042, 0.003, COLLAR, x, sy(k) + dy, earFront + 0.0015, 10);
    N.box(0.0048, 0.0008, 0.0004, MAT.black, x, sy(k) + dy, earFront + 0.0032);
  } });
  const amber = new THREE.MeshStandardMaterial({ color: 0x3a2508, roughness: 0.3 }); amber.name = 'DGX fault LED lens';
  inRack.forEach(k => {
    const [power, uid, fault] = controls.dy;
    for (const [dy, r] of [[power, 0.0046], [uid, 0.004]]) {
      N.cylZ(r, 0.002, MAT.black, controls.x, sy(k) + dy, earFront + 0.001, 16);                // the button's dark collar
      N.cylZ(r - 0.001, 0.002, COLLAR, controls.x, sy(k) + dy, earFront + 0.0025, 16);          // the button
    }
    N.box(0.0042, 0.0042, 0.002, amber, controls.x, sy(k) + fault, earFront + 0.001);           // fault LED, dark
  });
  const bz = front + 0.0075, bzFront = bz + 0.006;
  // Instanced so the plate keeps its UVs (Builder geometry drops them).
  const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(BZ.w, BZ.h, 0.012), [side, side, side, side, foam, side], inRack.length);
  inRack.forEach((k, n) => plates.setMatrixAt(n, mtx(0, sy(k), bz)));
  plates.castShadow = plates.receiveShadow = true; scene.add(plates);
  // the logo strip: a radiused plate proud of the foam (an extruded rounded rectangle; RoundedBoxGeometry rounds by the thickness)
  const stripShape = new THREE.Shape(), hw = logo.w / 2, hh = logo.h / 2, r = logo.r;
  stripShape.moveTo(-hw + r, -hh); stripShape.lineTo(hw - r, -hh); stripShape.quadraticCurveTo(hw, -hh, hw, -hh + r); stripShape.lineTo(hw, hh - r);
  stripShape.quadraticCurveTo(hw, hh, hw - r, hh); stripShape.lineTo(-hw + r, hh); stripShape.quadraticCurveTo(-hw, hh, -hw, hh - r); stripShape.lineTo(-hw, -hh + r);
  stripShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const stripGeo = new THREE.ExtrudeGeometry(stripShape, { depth: 0.003, bevelEnabled: false, curveSegments: 4 });
  inRack.forEach(k => N.addM(stripGeo, stripMat, new THREE.Matrix4().makeTranslation(logo.x, sy(k), bzFront - 0.0005)));
  // The closed servers' rears: the panel and its six supplies. Native meshes, not in the rack's GLB, which held the panel at a
  // sixth of a millimeter a pixel and a plain block for each plug; tools/merge-link-kit.mjs strips those from the file.
  const native = o => { o.traverse(m => { if (m.isMesh) m.userData.nativeOverlay = true; }); scene.add(o); return o; };
  const psuX = i => SUPPLY.x0 - SUPPLY.pitch * i + SUPPLY.inlet[0], psuY = k => sy(k) + SUPPLY.y + SUPPLY.inlet[1];     // each supply's inlet
  const bays = inRack.flatMap(k => Array.from({ length: 6 }, (_, i) => mtx(SUPPLY.x0 - SUPPLY.pitch * i, sy(k) + SUPPLY.y, RZ.rear)));
  const PLUG = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.5, metalness: 0.05 }); PLUG.name = 'Molded C19/C20 plug';
  const PLATED = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.62, metalness: 0.15 }); PLATED.name = 'Supply plated steel';
  const faceTex = supplyFaceTex(quality.mobile ? 1 : 2);
  const FACE = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.46, metalness: 0.2, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 0.1 }); FACE.name = 'Supply rear face';
  const panels = new THREE.InstancedMesh(new THREE.PlaneGeometry(sw, SU * 0.98).rotateY(Math.PI), rear, inRack.length); panels.name = 'DGX rear panels';
  inRack.forEach((k, n) => panels.setMatrixAt(n, mtx(0, sy(k), RZ.rear - 0.0002)));
  const faces = new THREE.InstancedMesh(new THREE.PlaneGeometry(SUPPLY.w, SUPPLY.h).rotateY(Math.PI).translate(0, 0, -SUPPLY.d - 0.0004), FACE, bays.length); faces.name = 'Supply rear faces';
  bays.forEach((m, n) => faces.setMatrixAt(n, m));
  native(panels); native(faces);
  native(supplyBay({ steel: PLATED, plug: PLUG }, !quality.mobile).instance(bays, { cast: false })).name = 'Server supplies';
  native(supplyPlug(PLUG, !quality.mobile).instance(bays, { cast: false })).name = 'Supply plugs';
  // the management switch right above the top server; blanking panels in every unused unit (NVIDIA: "install blanking panels in
  // each unused RU position"): a cable manager and panels above the switch, panels under the servers and in the 3U airflow gap
  const mgY = dgxMgmtY(), topY = mgY - U / 2;
  const mg = trayTex('mgmt');
  const mgm = new THREE.Mesh(new THREE.BoxGeometry(sw, U * 0.94, 0.5), [side, side, side, side, new THREE.MeshStandardMaterial({ map: mg, roughness: 0.5, metalness: 0.35 }), side]);
  mgm.position.set(0, mgY, front - 0.25); scene.add(mgm);
  blanking(scene, N, topY + U, H - 0.05, front + 0.001, sw);
  for (const [u0, u1] of [[1, DGX_RACK.units[0]], [DGX_RACK.units[1] + 8, DGX_RACK.units[2]]]) blanking(scene, N, dgxUnitY(u0), dgxUnitY(u1), front + 0.001, sw, { brush: false });
  // The switch's leads go somewhere (12/04/2026: all five ended beside the front rail). One a closed server: it crosses
  // in front of the rail into the right-hand side channel, runs back along it at the switch's height, drops behind the
  // chassis rears and plugs into that server's BMC jack, the first jack of the management row serverRearTex() prints
  // (37 px in and 327 px down of its 512 x 406). Lanes are representative ('h100-pdu-cords'); the pulled server is unplugged.
  const mgmtLand = [3, 1, 0].map((k, i) => {
    const bx = sw * (0.5 - 37 / 512), by = sy(k) + SU * 0.98 * (0.5 - 327 / 406), cx = X - 0.09 - i * 0.006, zb = RZ.rear - 0.062 - i * 0.006;
    return { tail: yl => [[cx, yl, front + 0.032], [cx, yl, zb], [cx, by, zb], [bx, by, zb], [bx, by, RZ.rear - 0.012]], plug: [bx, by, RZ.rear - 0.01] };
  });
  mgmtHardware(N, mgY, front, !quality.mobile, 3, { land: mgmtLand });

  // The pulled server, lid off and its near wall cut low, laid out like the server level (tray.js DGX, 10 cm units): twelve fan
  // modules over eight drives at the front, the GPU tray on top with eight heat sinks and four NVSwitch sinks, the motherboard
  // tray under it (CPUs, 32 DIMMs, two network modules), six supplies across the bottom of the rear and the midplane behind
  // the fans. It is the server level's own hardware: compute-blender.js seats the tray GLB (0.9 m deep as DGX.D draws it,
  // within 3 mm of the closed chassis' 0.897) at scene.userData.pulledTray, so nothing of the server itself is drawn here.
  // What stays is what belongs to the rack - the slide rails - and the fans' spinning rotors.
  const psd = DGX.D * 0.1, kz = psd / DGX.D;
  const py = sy(PULLED), pz = front - psd / 2 + out, yb = py - SU / 2;
  scene.userData.pulledTray = { x: 0, floor: yb, z: pz, width: sw, depth: psd, front: ZF, accel: model.accel.id };   // the pulled server's frame in the rack (compute-blender.js, tools/tray-overlay.mjs)
  const tx = x => x * 0.1, ty = y => yb + y * 0.1, tz = z => pz + z * kz;
  const pulled = new Builder();
  const fanItems = [], sinks = [];
  for (const y of DGX.fanY) for (const x of DGX.fanX) for (const s of [-1, 1]) fanItems.push({ p: [tx(x + s * 0.255), ty(y), tz(DGX.fanRotorZ)], axis: 'z', r: DGX.fanRotorR * 0.1 });
  for (const z of DGX.gpuZ) for (const x of DGX.gpuX) sinks.push([tx(x), tz(z)]);      // each GPU's heat sink, where its airflow is drawn
  for (const x of [-0.26, 0.26]) pulled.box(0.012, 0.012, psd + out, MAT.galv, x, yb + 0.006, pz - out / 2);   // slide rails
  scene.add(pulled.build());
  const fans = spinners(fanItems, MAT.darkSteel, { blades: 7, speed: 7 });
  fans.mesh.userData.computeDynamic = 'rotor';
  scene.add(fans.mesh);

  // ---------- power: two horizontal strips near the top, the cords up the side channels ----------
  // NVIDIA's DGX SuperPOD H100 white-space guide: "Horizontal rPDUs are typically placed near the top of the rack", and the
  // 800 mm cabinet it recommends for "rPDU placement" and "service clearance to the rear of the systems". Two 2U strips on the
  // rear rails, outlets facing the rear: A (dgx-h100-layout.js pdu.units) takes the three supplies on the left half of every
  // server (-x, seen from the front), B the three on the right. Each cord leaves its supply's C20 inlet (supply positions
  // follow SUPPLY), turns out behind the chassis to the side channel the wider cabinet leaves outboard of the
  // 19-inch rails, rises there in a lane of its own (lower servers nearer the strips' face, so no cord crosses another) and
  // runs in behind its strip to its outlet. Behind the chassis a cord drops from its plug to just under the supplies before it
  // turns to the channel, so no cord lies across a supply's face. The pulled server's six cords are unplugged and not drawn. Lanes, outlet order
  // and routing are representative ('h100-pdu-cords').
  const PDU = DGX_RACK.pdu, pduH = PDU.U * U * 0.97, faceZ = RZ.rearRail - 0.004;          // the outlet face, just behind the rear rails
  const outletX = Array.from({ length: PDU.outlets }, (_, i) => -0.165 + i * 0.03);
  const chX = X - 0.07, laneZ = L => faceZ - 0.031 - L * 0.0095, backZ = j => RZ.rear - 0.0475 - j * 0.0095, dropY = j => -0.043 - j * 0.0095, inputX = 0.2;
  const PDUBODY = new THREE.MeshStandardMaterial({ color: 0x454b53, roughness: 0.46, metalness: 0.45 }); PDUBODY.name = 'PDU extrusion';
  const CORD = MAT.black.clone(); CORD.name = 'C19/C20 power cord jacket';
  const cordPath = points => { const c = new THREE.CurvePath(), v = managedRoute(points, 0.02).map(p => new THREE.Vector3(...p)); for (let i = 1; i < v.length; i++) c.add(new THREE.LineCurve3(v[i - 1], v[i])); return c; };
  const strips = [{ id: 'A', s: -1, psus: [3, 4, 5] }, { id: 'B', s: 1, psus: [2, 1, 0] }];   // each side's supplies, nearest its channel first
  const cordFlows = [], feeds = [], cords = new Builder();
  for (const { id, s, psus } of strips) {
    const yP = dgxPduY(id), yOut = yP - 0.008, yIn = yP + 0.022;
    const face = new THREE.MeshStandardMaterial({ map: pduTex(outletX, s > 0), roughness: 0.55, metalness: 0.3 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, pduH, PDU.depth), [PDUBODY, PDUBODY, PDUBODY, PDUBODY, PDUBODY, face]);
    body.position.set(0, yP, faceZ + PDU.depth / 2); body.castShadow = body.receiveShadow = true; scene.add(body);
    for (const e of [-1, 1]) N.box(0.025, pduH, 0.004, PDUBODY, e * 0.2325, yP, faceZ - 0.002);                // mounting ears on the rear rails
    N.cylZ(0.014, 0.02, GLAND, s * inputX, yIn, faceZ - 0.01, 12);                                              // input cord grip
    // outlets in order of distance from this side's channel: the cord in the lane nearest the face takes the nearest one
    const outlets = [...outletX].sort((p, q) => Math.abs(s * chX - p) - Math.abs(s * chX - q));
    inRack.forEach((k, n) => psus.forEach((psu, j) => {
      const L = n * 3 + j, zL = laneZ(L), ox = outlets[L];
      const px = psuX(psu), y0 = psuY(k), yj = y0 + dropY(j);
      cords.box(0.022, 0.026, 0.03, PLUG, ox, yOut, faceZ - 0.015);                                                 // its C20 in a C19 strip outlet
      // outlet -> back behind the strip -> out to the channel -> down its lane -> back behind the chassis -> along to the supply -> inlet
      const pts = [[ox, yOut, faceZ - 0.03], [ox, yOut, zL], [s * chX, yOut, zL], [s * chX, yj, zL], [s * chX, yj, backZ(j)], [px, yj, backZ(j)], [px, y0, backZ(j)], [px, y0, RZ.rear + SUPPLY.plugEnd]];
      cords.addM(fiberTube(managedRoute(pts, 0.02, { limit: 0.48, steps: quality.mobile ? 4 : 7 }), 0.0042, quality.mobile ? 6 : 10), CORD, new THREE.Matrix4());
      if (j === 1) cordFlows.push(pts);
    }));
    // the strip's feed: down from its busway tap through the roof grommet, in behind the strip to its input grip
    const tap = s * inputX, feed = [[tap, TAP.glandY, -0.25], [tap, H + 0.02, -0.25], [tap, yIn, -0.25], [tap, yIn, faceZ - 0.02]];
    N.strut(feed[0], feed[1], 0.012, MAT.black, 8);
    N.addM(new THREE.TubeGeometry(cordPath(feed.slice(1)), 24, 0.012, 8, false), MAT.black, new THREE.Matrix4());
    feeds.push({ feed, along: [[tap, yIn, faceZ + 0.04], [-tap, yIn, faceZ + 0.04]] });
  }
  // the supply cords keep their drawn bends: native, as the fiber leads are (rack-optics.js), not thinned into the rack's GLB
  const cordMesh = cords.build({ cast: !quality.mobile }); cordMesh.name = 'Server power cords';
  cordMesh.traverse(o => { if (o.isMesh) o.userData.nativeOverlay = true; }); scene.add(cordMesh);
  busway(scene, S, N, [-inputX, inputX], glowMat('#ff8a3d', 0.9), H);
  // data: fiber from each server's rear cages up the back to the runway
  const fx = 0.12, fz = ZB + 0.06;
  S.box(RACK_RUNWAY.width,.03,RACK_RUNWAY.length,MAT.yellowTray,RACK_RUNWAY.x,RACK_RUNWAY.floorY,0); for(const side of [-1,1]) S.box(.012,.1,RACK_RUNWAY.length,MAT.yellowTray,RACK_RUNWAY.x+side*.14,3.66,0);
  scene.add(S.build()); scene.add(N.build({ cast: false }));

  // ---------- flows ----------
  for (const { feed, along } of feeds) flows.push(flow([...feed, ...along], 'lv', { count: 16, speed: 0.35, size: 0.012, trailR: 0.004, audit: { through: true, why: 'current inside the drawn feed cord: down from the busway tap, through its grommet in the roof, into the strip\'s input grip and along the strip' } }));
  cordFlows.forEach(pts => flows.push(flow(managedRoute(pts, 0.02, { limit: 0.48, steps: quality.mobile ? 4 : 7 }), 'lv', { count: 4, speed: 0.2, size: quality.mobile ? 0.0035 : 0.006, trail: false, audit: { through: true, why: 'current inside the drawn C19/C20 cord from the strip outlet down the side channel to the supply inlet' } })));
  // 54 V forward along the floor copper under the motherboard tray, up the midplane into the GPU tray: the server level's own routes
  // (tray.js dgxPowerRoute), in the rack's meters at the pulled server's frame
  const atServer = ([x, y, z]) => [tx(x), ty(y), tz(z)], audit = dgxFlowAudit();
  const inServer = a => ({ within: a.within.map(([x0, y0, z0, x1, y1, z1]) => [tx(x0), ty(y0), tz(z0), tx(x1), ty(y1), tz(z1)]), why: a.why });   // the server level's audit regions, in the rack's frame
  for (const k of DGX.busX.keys()) for (const leg of dgxPowerRoute(k)) flows.push(flow(leg.map(atServer), 'dc', { count: 8, speed: 0.2, size: 0.008, trailR: 0.003, audit: inServer(audit.power) }));
  // scale-up: NVLink only inside the pulled server, GPUs to the switch row, along the server level's routes (tray.js dgxNvlRoute)
  sinks.forEach((_, i) => dataFlows.push(flow(dgxNvlRoute(i).map(atServer), 'nvl', { count: 4, speed: 0.12, size: 0.006, k: 2.4, trail: false, audit: inServer(audit.data) })));
  // heat: cold air in the front of every server, hot air out the back
  // each closed server's air carries all of that server's heat; in the pulled one, each GPU sink's air its GPU's
  const serverW = model.rack.kw * 1000 / (model.accel.gpusPerRack / 8);
  inRack.forEach(k => { for (const x of [-0.14, 0, 0.14]) for (const dy of [-0.08, 0.08]) {
    heatFlows.push(tagHeat(flow([[x, sy(k) + dy, ZF + 0.8], [x, sy(k) + dy, ZF]], 'cool', { count: 3, speed: 0.4, size: 0.02, k: 2.0, opacity: 0.8, trail: false }), `server-${k}-air`, serverW, 'carrier'));
    heatFlows.push(tagHeat(flow([[x, sy(k) + dy, ZB], [x * 1.3, sy(k) + dy + 0.1, ZB - 0.8]], 'air', { count: 3, speed: 0.45, size: 0.024, k: 2.4, opacity: 0.9, trail: false }), `server-${k}-air`, serverW, 'carrier'));
  } });
  sinks.forEach(([x, z], i) => heatFlows.push(tagHeat(flow([[x, ty(2.4), pz + psd / 2 - 0.08], [x, ty(2.4), z], [x, ty(2.5), pz - psd / 2 - 0.2]], 'air', { count: 3, speed: 0.25, size: 0.012, k: 2.4, trail: false }), `gpu-${i}-sink-air`, model.accel.gpuW, 'carrier')));
  balanceHeat(heatFlows);
  [flows, dataFlows, heatFlows].forEach(list => list.forEach(f => scene.add(f.group)));

  // ---------- activity: status LEDs and warm exhaust shimmer (all four servers are air-cooled) ----------
  const ledItems = [], portLeds = [], supplyLeds = [];
  // Front, on the right ear: the power button's status LED (solid green when on) and the UID button's blue LED, which only
  // some servers show, as an operator locating one would see. Rear: each supply's status light.
  inRack.forEach((k, i) => {
    ledItems.push({ p: [controls.x, sy(k) + controls.dy[0], earFront + 0.0045], color: '#5cf29a', rate: 0 });
    if (i === 1) ledItems.push({ p: [controls.x, sy(k) + controls.dy[1], earFront + 0.0045], color: '#4aa8ff', rate: 0.5, duty: 0.5 });
    if (!quality.mobile) for (let s = 0; s < 6; s++) supplyLeds.push({ p: [psuX(s) - 0.0135, psuY(k) - 0.0145, RZ.rear - SUPPLY.d - 0.001], color: '#5cf29a', rate: 0 });
  });
  for (let b = 0; b < 4; b++) portLeds.push({ p: [-0.22 + (140 + b * 170 + 64) / 1024 * 0.44, mgY + U * 0.36, front + 0.003], color: '#5cf29a', rate: 1.3 + b * 0.37, duty: 0.35 });
  const leds = blinkers(ledItems, { size: 0.006 }), links = blinkers(portLeds, { size: 0.0032 });
  if (supplyLeds.length) scene.add(blinkers(supplyLeds, { size: 0.0018 }).mesh);      // steady, so nothing to update
  scene.add(links.mesh);
  scene.add(leds.mesh);
  const haze = plumes(
    [...inRack.map(k => ({ p: [0, sy(k) + 0.02, ZB - 0.12], dir: [0, 1, 0] })), { p: [0, ty(2.4), pz - psd / 2 - 0.22], dir: [0, 1, 0] }],
    { perEmitter: quality.mobile ? 5 : 14, size: 0.045, grow: 2.4, life: 2.6, rise: 0.3, drift: [0, 0.12, -0.4], spread: 0.05, color: AIR_HAZE, opacity: 0.14, additive: true },
  );
  scene.add(haze.points);

  // part views framed from the pulled server, so they follow it when the elevation moves
  const srv = { pos: [0.2, py + 0.12, pz + 0.3], view: { pos: [0.7, py + 0.843, pz + 0.785], target: [0, py, pz] } };
  // The power layer's glow (src/power-glow.js): each closed server on its rear face (the camera's side) by its share
  // of the rack, and inside the pulled server its GPUs, NVSwitches, CPUs and supplies on the server level's watts.
  const PW = PART_W.dgxH100, A_ = model.accel, PD = [];
  // A server's draw enters at its six supplies, so its glow is a thin halo round each supply's plug, a sixth of the
  // server's watts each. One halo over the whole rear face lit all of it, and hid the supplies and their cords.
  inRack.forEach(k => { for (let i = 0; i < 6; i++) PD.push({ id: `server-${k}-inlet-${i}`, part: 'servers', watts: model.rack.kw * 1000 / (A_.gpusPerRack / 8) / 6,
    at: [psuX(i), psuY(k), RZ.rear - 0.011], size: [0.031, 0.0238], normal: [0, 0, -1], margin: 0.003, fill: 0 }); });
  for (const z of DGX.gpuZ) for (const x of DGX.gpuX) PD.push({ id: `pulled-gpu-${x}-${z}`, part: 'servers', watts: A_.gpuW, volt: 'core', at: [tx(x), ty(DGX.gy) + 0.0006, tz(z)], size: [0.09, 1.4 * kz] });
  for (const x of DGX.swX) PD.push({ id: `pulled-nvswitch-${x}`, part: 'servers', watts: PW.nvswitch, at: [tx(x), ty(DGX.gy) + 0.0006, tz(DGX.swZ)], size: [0.09, 1.1 * kz] });
  for (const x of DGX.cpuX) PD.push({ id: `pulled-cpu-${x}`, part: 'servers', watts: PW.cpu, volt: 'core', at: [tx(x), ty(DGX.my) + 0.0006, tz(DGX.cpuZ)], size: [0.074, 0.7 * kz] });
  for (let i = 0; i < 6; i++) PD.push({ id: `pulled-psu-${i}`, part: 'psus', watts: PW.psuLoss, volt: 'lv', at: [tx(DGX.psuX(i)), yb + 0.0065, tz(DGX.ZB + 1.22)], size: [0.068, 2.4 * kz] });
  const yA = dgxPduY('A'), yB = dgxPduY('B'), ribbonZ = (laneZ(0) + laneZ(8)) / 2, mgrZ = ZB + 0.535 - 0.575;   // mgrZ: the fiber managers, behind the rear (rack-optics.js)
  return {
    powerDraw: PD,
    // the NVIDIA wordmark up the logo strip of each closed server's bezel, reading top to bottom as on NVIDIA's figure (text
    // only, package-marks.js etch style; the eye mark above it is not drawn)
    printSpots: [etch('DGX H100 bezel wordmark', 'NVIDIA', [logo.print.length, logo.print.height], inRack.map(k => ({ from: [logo.x, sy(k) + logo.print.dy, ZF + 1], dir: [0, 0, -1], roll: -Math.PI / 2 })), { ink: '#776f5c' })],
    scene, flows,
    camera: { pos: [3.1, 2.3, -3.7], target: [0, 1.0, -0.1], near: 0.01, far: 200, min: 0.4, max: 9 },
    hotspots: {
      feed: { pos: [inputX, 3.03, -0.165], view: { pos: [1.2, 3.1, 1.0], target: [0, 2.7, -0.25] } },
      // From the rear, so both strips' outlet faces and their plugged cords are in view; between the two fiber managers
      pdu: { pos: [0.1, yB, faceZ - 0.01], view: componentView([0, (yA + yB) / 2, faceZ - 0.05], [0.15, 0.22, -0.95], [0.5, 0.25, 0.3]) },
      servers: srv,
      // the supplies' own faces, in the rear of the closed server under the opened slot, with their cords plugged in
      // the middle four fill the frame, three on a phone: all six across would be a thin strip. The cords drop below, the ports stand above
      psus: { pos: [psuX(2), psuY(1) + 0.004, RZ.rear - 0.024], view: { close: true, ...componentView([0.002, psuY(1) + 0.012, RZ.rear - 0.02], [0.03, 0.01, -0.3], [0.21, 0.07, 0.02]),
        portrait: componentView([0.002, psuY(1) + 0.004, RZ.rear - 0.02], [0.03, 0.01, -0.3], [0.085, 0.03, 0.02]) } },
      // through the open rear, past the corner post and the fiber manager, onto the left channel's cords
      cabling: { pos: [-chX, sy(1), ribbonZ], view: { pos: [-0.2, 1.4, -2.0], target: [-0.3, 0.95, -0.35] } },
      mgmt: { pos: [0.22, mgY, front + 0.04], view: componentView([0.02, mgY, front + 0.05], [0.32, 0.16, 0.9], [0.5, 0.12, 0.2]) },
    },
    dataFlows, heatFlows,
    heatHotspots: {
      front: { pos: [0.1, sy(1), ZF + 0.5], view: { pos: [1.4, 1.2, 2.4], target: [0, 0.8, ZF] } },
      rearair: { pos: [0.05, sy(3), ZB - 0.4], view: { pos: [1.6, 1.6, -2.0], target: [0, 1.0, ZB - 0.3] } },
      servers: srv,
    },
    dataHotspots: {
      tp: { pos: [tx(DGX.gpuX[1]), ty(DGX.gy + 1.7), tz(DGX.gpuZ[0])], view: { pos: [0.5, py + 0.543, pz + 0.485], target: [0, py, pz] } },
      servers: srv,
      uplinks: { pos: [fx, H + 0.2, fz], view: { pos: [1.3, 2.9, -1.6], target: [0.2, 2.2, fz] } },
      // The rear cage rows, the combed fiber manager and its patch strip: the
      // scale-out optics this card contrasts with scale-up copper.
      optical: { pos: [0.259, 1.62, mgrZ - 0.02], view: componentView([0.02, 1.28, mgrZ + 0.1], [0.75, 0.3, -0.95], [0.6, 1.0, 0.4]) },
      mgmt: { pos: [0.22, mgY, front + 0.04], view: componentView([0.02, mgY, front + 0.05], [0.32, 0.16, 0.9], [0.5, 0.12, 0.2]) },
    },
    look: LOOK,
    update(t) { leds.update(t); links.update(t); haze.points.visible = state.mode === 'heat'; if (haze.points.visible) haze.update(t); fans.update(t); },
  };
}

// ---------- NVL72 class: 18 compute trays, 9 switch trays, liquid-cooled ----------
// A closed Vera Rubin compute tray's front, from the tray level's own numbers (tray-rubin.js RUBIN_FRONT): the champagne
// face with its end posts and bow handles, the eight cages with their modules and the four cache drives. Plain stand-ins:
// the rack's GLB carries the tray model's own face at these places (tools/rubin-rack-fronts.mjs).
function rubinFront(B, floor) {
  const F = RUBIN_FRONT, t = TRAY_UNIT, z = v => RUBIN_RACK_SEAT.z + v * t, y = v => floor + v * t;
  B.box(0.44, U * 0.96, (F.faceZ - F.panelZ) * t, TRIM, 0, floor + U * 0.49, z((F.faceZ + F.panelZ) / 2));
  for (const s of [-1, 1]) {
    B.box(0.028, U * 0.88, 0.022, TRIM, s * (F.postX * t - 0.014), floor + U * 0.5, z(4.445));
    rbox(B, 0.24, 0.0046, (F.handleZ - F.faceZ) * t, TRIM, s * 0.125, floor + 0.0024, z((F.handleZ + F.faceZ) / 2), { r: 0.3 });
  }
  for (const x of F.cageX) for (const cy of F.cageY) {
    B.box(F.cageW * t, F.cageH * t, 0.01, MAT.nickel, x * t, y(cy), z(F.moduleFaceZ) - 0.005);
    B.box(F.cageW * t * 0.6, F.cageH * t * 0.5, 0.001, MAT.black, x * t, y(cy), z(F.moduleFaceZ) + 0.0003);
  }
  for (const x of F.driveX) for (const dy of F.driveY) B.box(0.033, 0.0125, 0.003, MAT.darkSteel, x * t, y(dy), z(F.faceZ) + 0.001);
}

function buildNVL({ quality, model, state }) {
  const rubin = model.accel.id === 'rubin', switchChips = rubin ? 4 : 2;
  const feedV = model.power.id === 'dc800' ? 'hvdc' : 'lv';
  const scene = new THREE.Scene();
  const flows = [], dataFlows = [], heatFlows = [];
  const S = new Builder(), N = new Builder();
  const { W, D, H } = RACK, X = W / 2, ZF = D / 2, ZB = -D / 2;
  // Tray depths: GB200/GB300 compute trays 766 mm, NVLink switch trays 770 mm, power shelves 718.5 mm (Lenovo LP2357); Vera
  // Rubin's are not published and stay as its tray level draws them (tray-rubin.js, 0.9 m). The rear interface (busbar, NVLink
  // cartridge faces, manifold nozzles, rear rails) follows the compute trays' rear (RZ): the depth the trays give up goes to
  // the rear zone, where the cable cartridges deepen to fill it.
  const DEPTH = rubin ? { compute: 0.9, switch: 0.9, ps: 0.9, mgmt: 0.5 } : { compute: NVL_TRAY.D * TRAY_UNIT, switch: 0.77, ps: 0.7185, mgmt: 0.5 };
  const RZ = ZF - 0.07 - DEPTH.compute, dz = RZ - (ZB + 0.1);
  // Rear EIA rails 4 mm outboard of the 440 mm trays, at the tray rears, so the corner manifolds and their couplers
  // stand clear of them and of the corner posts (they used to clip both by about 15 mm).
  room(scene, quality, S, N, W, H, D, { rearRail: { x: 0.227, z: RZ }, seat: rubin ? RUBIN_RACK_SEAT : null });

  // ---------- trays ----------
  // eight power shelves (four under, four over the compute block), 18 compute and 9 switch trays (nvl72-layout.js)
  const layout = NVL_LAYOUT;
  // A Vera Rubin 3RU shelf spans two LAYOUT rows; it is drawn once, from its lower row. The upper group starts on an odd
  // row (31), so the lower row of a shelf is counted from its own group's first row, not from the row number's parity
  // (until 12/03/2026 the upper shelves were drawn from rows 32 and 34: 1.5U too high, over the management switches).
  const shelfUpper = i => rubin && layout[i] === 'ps' && (i - (i < NVL_ROWS.lowerCompute ? 0 : NVL_ROWS.topShelfFirst)) % 2 === 1;
  const TEX = { compute: rubin ? null : trayTex('compute', model.accel.id), switch: trayTex('switch', model.accel.id), ps: trayTex('ps'), mgmt: trayTex('mgmt'), blank: trayTex('blank') };
  const PULLED = NVL_PULLED, SWITCH_PULLED = NVL_SWITCH_PULLED, TOP_SHELF = NVL_ROWS.topShelf;   // trays pulled out for view
  const trayY = i => nvlTrayY(i, model.accel.id), rowH = i => nvlRowH(i, model.accel.id);
  // The rear interface comes from the tray level (tray.js NVL_REAR / tray-rubin.js RUBIN_REAR, tray units x TRAY_UNIT): the four NVLink
  // cartridges sit behind the tray's four connectors, and the corner manifolds' nozzles on the tray's blind-mate fittings.
  const REAR = rubin ? RUBIN_REAR : NVL_REAR;
  const cartX = REAR.connectorX.map(x => x * TRAY_UNIT), nozzleX = REAR.manifoldX.map(x => x * TRAY_UNIT);
  // A and B feed cords (2N): the busway each taps (z over the rack), its tap x, its x in the rear cable space and the
  // shelves it feeds. The rear cable space is between the bus bar (x ±0.04) and the inner cartridges (GB: ±0.11, edge ±0.0785),
  // behind the trays (z < -0.435) and in front of the rear door. Vera Rubin's inner cartridges (±0.062) leave none there, so its
  // cords drop in the gap between the inner and outer cartridges instead (25 mm wide).
  const CART_HALF = 0.0315, innerCart = Math.min(...cartX.map(Math.abs)), outerCart = Math.max(...cartX.map(Math.abs));
  const feedX = innerCart - CART_HALF - 0.04 >= 0.03 ? 0.065 : rubin ? 0.111 : (innerCart + CART_HALF + outerCart - CART_HALF) / 2;
  const FEED = { z: ZB + 0.055, inletZ: ZF - 0.07 - DEPTH.ps - 0.006,
    A: { bz: -0.25, tapX: -0.12, x: -feedX, shelves: [0, 1, NVL_ROWS.topShelfFirst, NVL_ROWS.topShelfFirst + 1] },
    B: { bz: 0.25, tapX: 0.12, x: feedX, shelves: [2, 3, NVL_ROWS.topShelf - 1, NVL_ROWS.topShelf] } };
  // The cord's corner points: down from the tap's grip to the roof, along the roof (on its cleats' pads, 3 mm over the top
  // cap) straight to the gland over the rear cable space, and down that space to its lowest shelf. The corners are
  // rounded at FEED_BEND when drawn and when the current's motion is laid on them (feedRoute).
  const ROOF_RUN = H + 0.034, FEED_BEND = 0.03;
  const feedPath = f => [[f.tapX, TAP.glandY, f.bz], [f.tapX, ROOF_RUN, f.bz], [f.x, ROOF_RUN, FEED.z], [f.x, trayY(Math.min(...f.shelves)), FEED.z]];
  const feedRoute = f => managedRoute(feedPath(f), FEED_BEND);
  scene.userData.rackFeeds = [FEED.A, FEED.B].map(f => ({ path: feedPath(f), whips: f.shelves.map(r => [[f.x, trayY(r), FEED.z], [f.x, trayY(r), FEED.inletZ]]) }));
  const kinds = {};
  layout.forEach((k, i) => (kinds[k] = kinds[k] || []).push(i));
  const trayW = 0.44, trayD = DEPTH.compute;
  // 1U trays at 43.6 mm (Lenovo LP2357) in the 44.45 mm pitch; Vera Rubin's 110 kW shelves are 3RU, two LAYOUT rows each
  for (const [k, idxs] of Object.entries(kinds)) {
    const shelf3 = rubin && k === 'ps', items = idxs.filter(i => i !== PULLED && i !== SWITCH_PULLED && !shelfUpper(i));
    const own = rubin && k === 'compute';                                       // its front is geometry: the box stops behind it, in black
    const front = own ? new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.75, metalness: 0.1 })
      : new THREE.MeshStandardMaterial({ map: shelf3 ? trayTex('ps3', model.accel.id) : TEX[k], roughness: 0.5, metalness: 0.35 });
    const side = new THREE.MeshStandardMaterial({ color: k === 'ps' ? 0x24272b : 0x434a53, roughness: 0.5, metalness: 0.5 });
    const face = own ? RUBIN_RACK_SEAT.boxZ : ZF - 0.07, h = shelf3 ? 3 * U * 0.98 : U * 0.98, d = DEPTH[k] - (ZF - 0.07 - face);
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(trayW, h, d), [side, side, side, side, front, side], items.length);
    items.forEach((i, n) => m.setMatrixAt(n, mtx(0, shelf3 ? trayY(i) + rowH(i) / 2 : trayY(i), face - d / 2)));
    m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  // The free units (NVIDIA's rack figure): a 1U brush-strip cable manager over the management switches and blanking above it,
  // and one blanking panel in each single free unit under and over the compute block and under the management switches
  // (from the unit above the upper switch: until 12/03/2026 the manager was drawn one unit low, over that switch's face)
  blanking(scene, N, trayY(NVL_ROWS.mgmt + 2) - U / 2, U_FLOOR + UNITS * U, ZF - 0.07 + 0.001, trayW);
  const gapRows = rubin ? [trayY(NVL_ROWS.lowerCompute) - U, trayY(NVL_ROWS.lastCompute) + U]
    : [trayY(NVL_ROWS.lowerCompute) - U, trayY(NVL_ROWS.lastCompute) + U, trayY(NVL_ROWS.mgmt) - U];
  const BLANK = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.7, metalness: 0.2 }); BLANK.name = 'Snap-in blanking panel steel';
  for (const y of gapRows) S.box(trayW, U * 0.97, 0.008, BLANK, 0, y, ZF - 0.07 - 0.002);
  // Seismic bracing in the bottom units (NVIDIA's DGX GB200 and GB300 rack figures label it under the lower power shelves): a
  // welded steel frame between the four posts, two channels across the front and rear and an X-brace either side. Member sizes
  // are representative.
  const SEISMIC = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.62, metalness: 0.45 }); SEISMIC.name = 'Seismic bracing steel';
  const bTop = bracingTop(model.accel.id), bBot = U_FLOOR;
  for (const z of [ZF - 0.06, ZB + 0.06]) for (const y of [bBot + 0.02, bTop - 0.02]) S.box(W - 0.08, 0.04, 0.03, SEISMIC, 0, y, z);
  for (const x of [-X + 0.04, X - 0.04]) {
    for (const z of [ZF - 0.06, ZB + 0.06]) S.box(0.04, bTop - bBot, 0.04, SEISMIC, x, (bTop + bBot) / 2, z);
    S.strut([x, bBot + 0.03, ZF - 0.08], [x, bTop - 0.03, ZB + 0.08], 0.012, SEISMIC, 6);
    S.strut([x, bTop - 0.03, ZF - 0.08], [x, bBot + 0.03, ZB + 0.08], 0.012, SEISMIC, 6);
  }
  for (let k = 0; k < 4; k++) S.box(W - 0.12, 0.012, 0.004, SEISMIC, 0, bBot + 0.05 + k * (bTop - bBot - 0.08) / 3, ZF - 0.075);   // front face slats
  // NVIDIA's champagne bezel frame around the compute and NVLink switch trays, and a second one around the two management
  // switches (DGX GB200 and GB300 rack figures): a rounded frame proud of the tray faces, in the free unit above and below
  const frame = (y0, y1) => {
    const z = ZF - 0.07 + 0.03, t = 0.018, w = 0.47;
    for (const s of [-1, 1]) rbox(S, t, y1 - y0, 0.02, TRIM, s * (w / 2 - t / 2), (y0 + y1) / 2, z, { r: 0.3 });
    for (const y of [y0 + t / 2, y1 - t / 2]) rbox(S, w, t, 0.02, TRIM, 0, y, z, { r: 0.3 });
  };
  if (!rubin) {
    frame(trayY(NVL_ROWS.lowerCompute) - U / 2 - U * 0.7, trayY(NVL_ROWS.lastCompute) + U / 2 + U * 0.7);
    frame(trayY(NVL_ROWS.mgmt) - U / 2 - U * 0.6, trayY(NVL_ROWS.mgmt + 1) + U / 2 + U * 0.25);
  }
  // tray ears, and a proud handle nub on every real tray so the front reads as serviceable hardware, not a picture
  layout.forEach((k, i) => {
    if (i === PULLED || i === SWITCH_PULLED) return;
    if (k === 'mgmt') { mgmtHardware(N, trayY(i), ZF - 0.07, !quality.mobile, i, { leads: false }); return; }
    if (shelfUpper(i)) return;                                                    // the upper half of a 3RU shelf
    if (k === 'compute' && rubin) { rubinFront(N, trayY(i) - U / 2); return; }        // the tray's own end posts stand on the rails: no ears
    const y = rubin && k === 'ps' ? trayY(i) + rowH(i) / 2 : trayY(i), h = rubin && k === 'ps' ? 3 : 1;
    serviceFace(N, y, ZF - 0.07, !quality.mobile, k, rubin);
    const earBack = rubin ? RUBIN_RACK_SEAT.railZ + 0.006 : ZF - 0.07, earFront = ZF - 0.06;
    for (const s of [-1, 1]) N.box(0.03, U * 0.9 * h, earFront - earBack, MAT.galv, s * EIA.earX, y, (earFront + earBack) / 2);
    if (!quality.mobile) earFasteners(N, y, ZF - 0.0585);
    if (k === 'ps' && !rubin) for (let s = 0; s < 6; s++) rbox(N, 0.006, U * 0.52, 0.008, MAT.black, -0.22 + (70 + s * 158 + 150) / 1024 * 0.44, y, ZF - 0.07 + 0.004, { r: 0.4 });
  });

  // pulled-out compute tray: the tray level's own hardware. compute-blender.js seats the tray GLB (the file the tray level shows)
  // at scene.userData.pulledTray, so nothing of the tray itself is drawn here: no pan, boards, plates, hoses, midplane or face.
  // What this file keeps is what belongs to the rack - the slide rails under the tray's walls - and the fans' spinning rotors,
  // at the spots tray.js puts them (NVL_FAN_ROTOR).
  // Satin pre-galvanized pan: the polished finish mirrored the studio key into white blocks at the compute camera.
  const PAN = new THREE.MeshStandardMaterial({ color: 0x7a828a, roughness: 0.62, metalness: 0.5 }); PAN.name = 'Tray pan satin steel';
  const py = trayY(PULLED), out = rubin ? 0.95 : 0.95 - (0.9 - trayD) / 2, pz = ZF - 0.07 - trayD / 2 + out;
  scene.userData.pulledTray = { x: 0, floor: py - U / 2, z: pz, width: trayW, depth: trayD, front: ZF, accel: model.accel.id };   // the pulled tray's frame in the rack (compute-blender.js, tools/tray-overlay.mjs)
  // the tray level tones its own white parts down (tray-rubin.js SKINS); under the rack's stronger lamps they burned out
  // its side walls are bare steel, which stands black against this level's dark surroundings: the pan's satin finish instead
  if (rubin) scene.userData.pulledTones = { 'Tray frame white': { tone: 0.34 }, 'Tray spring white': { tone: 0.5 }, 'Tray wall steel': { tone: 0.62, metal: 0.5, rough: 0.6 } };
  const pulled = new Builder();
  const TU = TRAY_UNIT;
  const plates = (rubin ? RUBIN_COLD_PLATES : NVL_COLD_PLATES).map(p => ({ x: p.x * TU, z: p.z * TU, w: p.w * TU, d: p.d * TU, kind: p.kind }));
  const fanItems = [];
  if (!rubin) NVL_FAN_ROTORS.forEach(r => fanItems.push({ p: [r.x * TU, py - U / 2 + r.y * TU, pz + r.z * TU], axis: 'z', r: r.r * TU }));
  for (const x of [-0.26, 0.26]) pulled.box(0.012, 0.012, trayD + out, MAT.galv, x, py - U / 2 + 0.006, pz - out / 2); // slide rails
  scene.add(pulled.build());
  const fans = spinners(fanItems, MAT.darkSteel, { blades: 7, speed: 8 });
  fans.mesh.userData.computeDynamic = 'rotor';
  scene.add(fans.mesh);

  // One of the nine existing switch trays is opened for service inspection.
  // Its rear remains connected to the illustrative spine through schematic
  // motion only; the service displacement is not extra production cabling.
  // the opened switch tray keeps its front where it was (z 1.065) at its own depth (770 mm on GB200/GB300)
  const swD = DEPTH.switch, sy = trayY(SWITCH_PULLED), sz = 1.065 - swD / 2;
  scene.userData.switchTray = { y: sy, z: sz, depth: swD, floor: sy - U / 2 };   // the opened switch tray's frame (rack-inspection-detail.py)
  S.box(trayW,.004,swD,PAN,0,sy-U/2+.004,sz);
  S.box(.405,.003,swD-.22,MAT.pcbBlack,0,sy-U/2+.009,sz-.02);
  for(const x of [-.22,.22])S.box(.004,U*.90,swD,PAN,x,sy,sz);
  // NVIDIA's switch-tray top view: the two NVSwitch chips side by side about a quarter of the depth from the rear
  const swRear = sz - swD / 2, switchPositions = rubin ? [[-.10,-.12],[.10,-.12],[-.10,.06],[.10,.06]] : [[-.11, swRear + .2 - sz],[.11, swRear + .2 - sz]];
  scene.userData.switchTray.chips = switchPositions;
  switchPositions.forEach(([x,z],i)=>{
    const silicon=MAT.silicon.clone();silicon.name=`NVLink ${rubin ? 6 : 5} switch silicon`;
    const m=new THREE.Mesh(new THREE.BoxGeometry(.085,.010,.085),silicon);
    m.name=`NVLink switch ASIC ${i+1}`;m.position.set(x,sy+.004,sz+z);scene.add(m);
    N.box(.099,.003,.099,MAT.nickel,x,sy-.003,sz+z);
    // out of the ASIC's rear edge onto the board, straight back along it (both ASICs alike, mirrored), then the
    // schematic tether to the spine, inboard of the rear frame's vertical members
    const yb=sy-U/2+.0135;
    // ...out through the tray's rear connector, back through its own empty slot (the tray is pulled for inspection)
    // and into the cable cartridge behind it: GB ASICs to the inner cartridges, Rubin's front pair to the outer ones
    const cart=Math.sign(x)*(rubin&&z>0?outerCart:innerCart),face=ZB+.08-.067;
    // (the tray's rear blind-mate module, rack-inspection-detail.py: 46 mm wide at the cartridge's x, 42 mm deep at the rear edge)
    const r0 = swRear + .1;
    dataFlows.push(flow([[x,sy+.002,sz+z],[x,yb,sz+z-.05],[x,yb,r0],[cart,yb,swRear+.05],[cart,yb,face]],'nvl',
      {count:8,speed:.55,size:.006,trailR:.002,audit:{within:[[cart-.03,yb-.02,swRear-.01,cart+.03,yb+.03,swRear+.05],[cart-.04,sy-.03,face-.013,cart+.04,sy+.03,RZ+.025]],why:'through the tray rear NVLink connector, then its own slot connector and cartridge'}}));
  });
  // Gold removal handles as bent rod (ServeTheHome: the gold features on the
  // NVLink switch shelves are handles), not full-width trim slabs.
  for (const x of [-0.204, 0.194]) {
    for (const dy of [-0.013, 0.013]) N.box(0.008, 0.005, 0.016, TRIM, x, sy + dy, sz + swD / 2 + 0.021);
    rbox(N, 0.011, U * 0.72, 0.006, TRIM, x, sy, sz + swD / 2 + 0.031, { r: 0.35 });
  }
  const sf=new THREE.Mesh(new THREE.PlaneGeometry(trayW,U*.90),new THREE.MeshStandardMaterial({map:TEX.switch,roughness:.45,metalness:.45}));sf.position.set(0,sy,sz+swD/2+.013);scene.add(sf);
  for(const x of [-.25,.25])S.box(.01,.01,1.38,MAT.galv,x,sy-U/2+.003,.355);
  scene.userData.computeGeneration={id:model.accel.id,computeTrays:18,switchTrays:9,switchChipsPerTray:switchChips,openedSwitchChips:switchPositions.length,computeFans:rubin?0:8,representative:true};

  // ---------- rear: busbar, clips, NVLink spine, manifolds ----------
  // The bus bar runs from the lowest shelf to the management switches: NVIDIA's NVL72 reference architecture, "the in-rack
  // SN2201 switches use DC power since they are connected to the DC busbar" (nvidia-nvl72-reference-arch).
  // Its front meets the trays' clips at their rear; its rear face sits flush with the NVLink cartridges' (NVIDIA's OCP contribution:
  // the 1,400 A bar keeps the ORv3 width with "a deeper profile").
  const bbZ = RZ, bbTop = trayY(NVL_ROWS.mgmt + 1) + U / 2, bbBot = trayY(0) - rowH(0) / 2, bbRear = ZB + 0.03, bbD = bbZ + 0.025 - bbRear;
  for (const dx of [-0.018, 0.018]) S.box(0.022, bbTop - bbBot, bbD, MAT.copper, dx, (bbTop + bbBot) / 2, bbRear + bbD / 2);
  S.box(0.08, bbTop - bbBot, 0.012, MAT.polymer, 0, (bbTop + bbBot) / 2, bbZ + 0.035);          // insulating cover
  // Vera Rubin: a liquid-cooled bus bar (NVIDIA, Vera Rubin POD: "liquid cooled busbars supporting up to 5,000 A"; Inventec:
  // "5000A+"): a supply and a return tube bonded along the bar's rear, teed off the corner manifolds at the top (sizes representative)
  if (rubin) {
    const BBCOOL = new THREE.MeshStandardMaterial({ color: 0xb9c0c7, roughness: 0.42, metalness: 0.72 }); BBCOOL.name = 'Bus bar coolant tube';
    for (const s of [-1, 1]) {
      N.cyl(0.006, bbTop - bbBot, BBCOOL, s * 0.034, (bbTop + bbBot) / 2, bbRear + 0.012, 10);
      N.cyl(0.0075, 0.012, s < 0 ? MAT.pipeBlue : MAT.pipeRed, s * 0.034, bbTop - 0.03, bbRear + 0.012, 10);
    }
    for (let y = bbBot + 0.1; y < bbTop - 0.05; y += 0.25) N.box(0.08, 0.012, 0.016, MAT.darkSteel, 0, y, bbRear + 0.012);   // clamp straps
  }
  layout.forEach((k, i) => {
    if (shelfUpper(i)) return;
    const y = rubin && k === 'ps' ? trayY(i) + rowH(i) / 2 : trayY(i);
    // the management switch is shallower: its DC lead runs back from its rear to the clip on the bar
    if (k === 'mgmt') N.box(0.03, 0.02, DEPTH.compute - DEPTH.mgmt, MAT.copper, 0, y - U * 0.2, bbZ + 0.06 + (DEPTH.compute - DEPTH.mgmt) / 2);
    N.box(0.07, U * 0.6, 0.04, MAT.copper, 0, y, bbZ + 0.06);
    rbox(N, 0.09, U * 0.16, 0.05, MAT.darkSteel, 0, y + U * 0.34, bbZ + 0.06, { r: 0.3 });   // busbar clip
  });
  // NVLink spine: four rear cable cartridges that every compute and switch tray
  // blind-mates into when pushed home (ServeTheHome, DGX GB200 NVL72 tour), so
  // no loose cables run from tray to cartridge. Each cartridge is drawn as a
  // folded sheet-steel cassette; its side windows, the twinax bundle behind
  // them and the connector housings are representative (ASSUMPTIONS
  // 'nvl72-spine-mechanics'). cartZ keeps the audited flow plane (cartZ - 0.067).
  const cartZ = ZB + 0.08;
  const spanLo = trayY(4) - U / 2, spanHi = trayY(30) + U / 2, spanMid = (spanLo + spanHi) / 2, spanH = spanHi - spanLo;
  const cartD = RZ - 0.03 - (ZB + 0.03), cartC = (RZ - 0.03 + ZB + 0.03) / 2;   // front face just behind the bus bar, rear face at ZB + 0.03
  const CART = new THREE.MeshStandardMaterial({ color: 0x20262d, roughness: 0.46, metalness: 0.62 }); CART.name = 'NVLink cartridge sheet steel';
  const TWINAX = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.55, metalness: 0.1 }); TWINAX.name = 'Twinax cable jacket';
  const FOIL = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.35, metalness: 0.85 }); FOIL.name = 'Twinax shield foil';
  const CONTACT = new THREE.MeshStandardMaterial({ color: 0xd9b25a, roughness: 0.3, metalness: 1 }); CONTACT.name = 'Blind-mate gold contacts';
  const heavy = !quality.mobile;
  cartX.forEach(x => {
    rbox(S, 0.06, spanH, cartD, CART, x, spanMid, cartC, { r: 0.05 });
    for (const s of [-1, 1]) {
      // folded rear flange and riveted spine rail on each side
      N.box(0.002, spanH - 0.01, 0.014, COLLAR, x + s * 0.0305, spanMid, cartC - cartD / 2 + 0.008);
      if (heavy && Math.abs(x + s * 0.03) < 0.22) for (let y = spanLo + 0.04; y < spanHi - 0.02; y += 0.09) N.cylX(0.0022, 0.004, MAT.galv, x + s * 0.0325, y, cartC - cartD / 2 + 0.008, 8);
    }
    // A slotted window every four units shows the packed cable bundle. It is
    // flush with the rear face so the depth-tested NVLink cores stay clear.
    const face = cartC - cartD / 2;
    for (let y = spanLo + 0.07; y < spanHi - 0.05; y += 4 * U) {
      N.box(0.042, 0.112, 0.001, MAT.black, x, y, face - 0.0004);
      if (heavy) for (let j = 0; j < 8; j++) N.cyl(0.0021, 0.106, j % 3 === 1 ? FOIL : TWINAX, x - 0.0165 + j * 0.0047, y, face + 0.0005, 6);
    }
    // captive thumbscrews on the end caps
    for (const [y, dir] of [[spanHi, 1], [spanLo, -1]]) {
      rbox(N, 0.05, 0.008, 0.04, COLLAR, x, y + dir * 0.004, cartC, { r: 0.3 });
      N.cyl(0.0065, 0.012, MAT.galv, x, y + dir * 0.013, cartC, 12);
    }
  });
  // Blind-mate connector housings bridge the tray rear and the cartridge face (its front is at RZ - 0.03; the housings
  // stopped 12 mm short of it until 12/03/2026).
  layout.forEach((k, i) => {
    if (k !== 'compute' && k !== 'switch') return;
    const y = trayY(i);
    // Vera Rubin's compute trays carry their connectors ahead of their coupler tips (RUBIN_REAR.connectorZ): the housing
    // reaches forward to them
    const mouth = rubin && k === 'compute' ? RUBIN_RACK_SEAT.z + RUBIN_REAR.connectorZ * TRAY_UNIT : RZ - 0.002, back = RZ - 0.031;
    cartX.forEach(cx => {
      N.box(0.044, U * 0.5, mouth - back, MAT.darkSteel, cx, y, (mouth + back) / 2);
      N.box(0.036, 0.002, 0.012, CONTACT, cx, y + U * 0.25 + 0.001, mouth - 0.008);
    });
  });
  // The voltage tag sits on the right-hand bar's rear face in the gap between two trays' contact lands, at the
  // height the busbar close-up frames (electrical-marks.js).
  const busbarTag = { x: 0.018, y: trayY(17) + U / 2, z: bbRear };
  // Busbar: a tin-plated contact land on each bar where every tray's clip grabs it.
  const TIN = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.42, metalness: 0.9 }); TIN.name = 'Busbar tin-plated contact';
  layout.forEach((k, i) => {
    if (shelfUpper(i)) return;
    for (const dx of [-0.018, 0.018]) N.box(0.0236, U * 0.45, 0.012, TIN, dx, rubin && k === 'ps' ? trayY(i) + rowH(i) / 2 : trayY(i), bbRear + 0.004);
  });
  // Coolant manifolds on either side of the rear (ServeTheHome/LITEON OCP 2024),
  // with blind-mate nozzles on every liquid-cooled tray instead of loose hoses.
  // Stainless body; supply/return color only on a band at each coupler, the
  // top label and the floor valve handles so the legend stays readable. The
  // coupler type, brackets, bleed valve and floor valves are representative
  // (ASSUMPTIONS 'nvl72-manifold-hardware').
  const mX = [-0.255, 0.255], mZ = ZB + 0.075;            // 3.5 mm in front of the corner posts (z ZB + 0.0475)
  const STAINLESS = new THREE.MeshStandardMaterial({ color: 0xb9c0c7, roughness: 0.42, metalness: 0.72 }); STAINLESS.name = 'Manifold brushed stainless';
  const KNURL = new THREE.MeshStandardMaterial({ color: 0x5d646c, roughness: 0.55, metalness: 0.8 }); KNURL.name = 'Coupler knurled sleeve';
  const HOSE = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.7, metalness: 0.05 }); HOSE.name = 'EPDM coolant hose';
  const mTop = trayY(TOP_SHELF) + rowH(TOP_SHELF) / 2 + 0.1, mBot = trayY(4) - 0.08, mMid = (mTop + mBot) / 2, mLen = mTop - mBot;
  const manifoldTags = mX.map((x, side) => ({ x, y: mMid, z: mZ, side }));   // pipe markers' spots (cooling-marks.js)
  mX.forEach((x, side) => {
    const band = side ? MAT.pipeRed : MAT.pipeBlue, out = Math.sign(x);
    rbox(S, 0.045, mLen, 0.048, STAINLESS, x, mMid, mZ, { r: 0.12 });
    for (const y of [mTop, mBot]) rbox(N, 0.056, 0.012, 0.056, STAINLESS, x, y, mZ, { r: 0.3 });              // welded end caps
    N.cyl(0.006, 0.02, MAT.galv, x, mBot - 0.016, mZ, 10); N.cyl(0.009, 0.008, band, x, mBot - 0.03, mZ, 12);   // drain valve at the low point
    N.box(0.052, 0.07, 0.002, band, x, mTop - 0.06, mZ + 0.0265);                                               // supply / return label
    for (const y of [mBot + 0.06, mTop - 0.14]) N.box(0.0475, 0.018, 0.0505, band, x, y, mZ);                  // colored identification bands
    for (let y = mBot + 0.12; y < mTop - 0.05; y += 0.5) N.box(0.016, 0.022, 0.026, MAT.darkSteel, x + out * 0.0225, y, mZ - 0.026);  // mounting bracket to the corner post behind
  });
  // a manifold stub's corner points: from the manifold, across to the nozzle's line, into the tray's nozzle
  const stubInward = RZ - 0.005 < mZ + 0.057;
  const stubPath = (side, y) => stubInward
    ? [[mX[side], y, RZ - 0.02], [nozzleX[side], y, RZ - 0.02], [nozzleX[side], y, RZ + 0.003]]
    : [[mX[side], y, mZ + 0.057], [nozzleX[side], y, RZ - 0.035], [nozzleX[side], y, RZ + 0.003]];
  layout.forEach((k, i) => {
    if (k !== 'compute' && k !== 'switch') return;
    const y = trayY(i);
    mX.forEach((x, side) => {
      const band = side ? MAT.pipeRed : MAT.pipeBlue;
      // The coupler, and a rigid stub to the tray's blind-mate nozzle: the tray's own rear coupling (tray.js NVL_REAR.manifoldX,
      // tray-rubin.js RUBIN_REAR). The stub ends square to the tray's rear, so a tray pushed home meets it nose-on
      // (12/03/2026; stubPath). Where the trays end ahead of the manifold (GB200/GB300: 134 mm) the coupler faces forward and
      // the stub runs across to the nozzle's line, then straight in; it was one diagonal. Where they end behind the coupler's
      // mouth (Vera Rubin's 0.9 m trays) the coupler faces inward, behind the tray's rear plane, and the stub turns forward:
      // there it ran sideways into the tray's side, 32 mm ahead of its rear.
      const [a, knee, nose] = stubPath(side, y), s = Math.sign(x);
      if (stubInward) {
        N.cylX(0.008, 0.03, STAINLESS, x - s * 0.0375, y, a[2], 12); N.cylX(0.0105, 0.012, KNURL, x - s * 0.0435, y, a[2], 12);
        N.cylX(0.0112, 0.003, COLLAR, x - s * 0.0515, y, a[2], 12); N.cylX(0.0118, 0.009, band, x - s * 0.0305, y, a[2], 12);
      } else {
        N.cylZ(0.008, 0.03, STAINLESS, x, y, mZ + 0.04, 12);            // coupler body
        N.cylZ(0.0105, 0.012, KNURL, x, y, mZ + 0.046, 12);              // knurled sleeve
        N.cylZ(0.0112, 0.003, COLLAR, x, y, mZ + 0.054, 12);             // latch ring
        N.cylZ(0.0118, 0.009, band, x, y, mZ + 0.033, 12);               // anodized color band
      }
      N.strut(a, knee, 0.0045, STAINLESS, 8); N.strut(knee, nose, 0.0045, STAINLESS, 8);
      N.box(0.012, 0.012, 0.016, MAT.darkSteel, nozzleX[side], y, RZ + 0.003);
    });
  });
  // Top-fed, as drawn, to match the hall's overhead rack loop (hall.js HALL_PLAN): the hall is a slab with no floor
  // void, so hoses through the floor had nowhere to go. NVIDIA's guide places the manifold inlets and outlets at the
  // rear without fixing top or bottom. Supply and return leave the manifold heads through a lever ball valve, crimped
  // ferrule and hose, rise behind the trays and exit through roof grommets to dripless couplings, inboard of the rear
  // corner posts. Hose and valve hardware are representative.
  const hoseX = x => x;                                   // straight up from the head: outboard of the rear rails, in front of the posts
  mX.forEach((x, side) => {
    const band = side ? MAT.pipeRed : MAT.pipeBlue, hx = hoseX(x);
    N.box(0.05, 0.05, 0.05, STAINLESS, x, mTop + 0.031, mZ);                        // ball valve body
    N.box(0.09, 0.012, 0.012, band, x - Math.sign(x) * 0.05, mTop + 0.031, mZ + 0.03);   // lever handle
    N.cyl(0.022, 0.03, MAT.galv, x, mTop + 0.075, mZ, 12);                          // crimped ferrule
    N.strut([x, mTop + 0.07, mZ], [hx, H + 0.03, mZ], 0.019, HOSE, 12);
    N.cyl(0.03, 0.01, GLAND, hx, H + 0.018, mZ, 16);                                 // roof grommet
    N.cyl(0.024, 0.05, STAINLESS, hx, H + 0.06, mZ, 12);                            // dripless coupling to the row loop
    N.cyl(0.0255, 0.012, band, hx, H + 0.07, mZ, 12);
  });
  // the layout the design-rule tests check (design-rules-rack-hall-site.test.ts): spine, busbar and manifolds at the rear, mirrored
  scene.userData.rackPlan = { frontZ: ZF, rearZ: ZB, depth: D, cartridgeX: cartX, cartridgeZ: cartC, busbarZ: bbZ, manifoldX: mX, manifoldZ: mZ, nozzleX,
    coolantFeed: 'top', hoses: mX.map(x => ({ x: hoseX(x), top: H + 0.03 })), roofY: H, trayRearZ: RZ, shelfRearZ: ZF - 0.07 - DEPTH.ps, depths: DEPTH, representative: true,
    shelves: layout.filter(k => k === 'ps').length / (rubin ? 2 : 1), shelfRU: rubin ? 3 : 1, trayHalfWidth: trayW / 2,
    // the elevation as drawn: each shelf's lowest row and its span, the management switches and the cable manager over them, the
    // champagne frame's top bar the management leads pass (GB), the connector housings, the side panel
    width: W, shelfSpans: layout.map((k, i) => i).filter(i => layout[i] === 'ps' && !shelfUpper(i)).map(i => ({ row: i, y0: trayY(i) - rowH(i) / 2, y1: trayY(i) - rowH(i) / 2 + (rubin ? 3 : 1) * U })),
    mgmtY: [trayY(NVL_ROWS.mgmt), trayY(NVL_ROWS.mgmt + 1)], cableManagerY: trayY(NVL_ROWS.mgmt + 2),
    frameBar: rubin ? null : { z0: ZF - 0.07 + 0.02, z1: ZF - 0.07 + 0.04, y0: trayY(NVL_ROWS.mgmt + 1) + U * 0.75 - 0.018, y1: trayY(NVL_ROWS.mgmt + 1) + U * 0.75, halfWidth: 0.235 },
    housingZ: [RZ - 0.031, RZ - 0.002], cartridgeFrontZ: cartC + cartD / 2, sidePanelX: [-X + 0.004, -X + 0.008],
    // boxes as [x0, z0, x1, z1] in plan, for the collision rule: the right-hand rear corner post, rear rail and manifold
    rearCorner: { post: [X - 0.02 - 0.0175, ZB + 0.03 - 0.0175, X - 0.02 + 0.0175, ZB + 0.03 + 0.0175], rail: [0.227 - 0.004, RZ - 0.006, 0.227 + 0.004, RZ + 0.006],
      manifold: [mX[1] - 0.0225, mZ - 0.024, mX[1] + 0.0225, mZ + 0.024], cartridge: [outerCart - CART_HALF, cartC - cartD / 2, outerCart + CART_HALF, cartC + cartD / 2] } };


  // ---------- feed from the busway above ----------
  // 2N: the A feed comes from a busway over the rack's rear quarter, the B feed from a second busway over its front
  // quarter (the hall draws the same pair over every row, hall.js HALL_PLAN), each through its own tap-off.
  const stripe = glowMat(feedV === 'hvdc' ? '#d8f04a' : '#ff8a3d', 0.9);
  busway(scene, S, N, [FEED.A.tapX], stripe, H, { bz: FEED.A.bz, labels: ['A'], grommets: false });
  busway(scene, S, N, [FEED.B.tapX], stripe, H, { bz: FEED.B.bz, labels: ['B'], grommets: false });
  // Each cord drops from its tap to the roof, is dressed along the roof in saddle cleats to a gland plate and brush
  // grommet over the rear cable space, and runs down that space (between the cable cartridges, behind the trays) with a
  // short whip into the rear inlet of each of its four shelves: A feeds shelves 0-1 and 31-32, B shelves 2-3 and 33-34
  // (N+N, as drawn). Nothing crosses a tray.
  // The cord is one round tube with bent corners (it was eight-sided struts that met at square corners), and it has ends
  // (12/03/2026, after the Unreal build's feed kit): each whip leaves the cord through a moulded tee and ends in a round
  // plug with a coupling ring, on a flanged inlet with four screws on the shelf's rear. Where the shelves end close to
  // the cord (Vera Rubin: 33 mm) the plug is the short form, without tee branch, gland nut and boot. Cleats, gland plate,
  // tees, plugs and inlets are representative, not a named product (ASSUMPTIONS 'busway-tapoff-hardware').
  const CORD = MAT.black.clone(); CORD.name = 'Rack feed cable';
  const CORD_R = 0.012, WHIP_R = 0.009, shelfRear = ZF - 0.07 - DEPTH.ps;
  // a tube through the route's own points (one ring at each: straight runs cost two rings, a corner nine)
  const cordTube = (route, r, sides) => {
    const v = route.map(p => new THREE.Vector3(...p)), n = v.length - 1, c = new THREE.Curve();
    c.getPoint = (t, target = new THREE.Vector3()) => { const u = t * n, k = Math.min(n - 1, Math.floor(u)); return target.lerpVectors(v[k], v[k + 1], u - k); };
    c.getPointAt = c.getPoint;
    c.getTangentAt = (t, target = new THREE.Vector3()) => { const k = Math.round(t * n); return target.subVectors(v[Math.min(n, k + 1)], v[Math.max(0, k - 1)]).normalize(); };
    N.addM(new THREE.TubeGeometry(c, n, r, sides, false), CORD, new THREE.Matrix4());
  };
  for (const f of [FEED.A, FEED.B]) {
    const path = feedPath(f);
    f.cleats = [];
    cordTube(feedRoute(f), CORD_R, quality.mobile ? 8 : 12);
    // roof entry: a gland plate with four screws round the brush grommet
    N.box(0.076, 0.002, 0.076, MAT.galv, f.x, H + 0.02, FEED.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) N.cyl(0.0035, 0.0025, MAT.darkSteel, f.x + sx * 0.03, H + 0.0222, FEED.z + sz * 0.03, 8);
    N.cyl(0.03, 0.01, GLAND, f.x, H + 0.018, FEED.z, 16); N.cyl(0.022, 0.012, MAT.black, f.x, H + 0.02, FEED.z, 16);   // brush grommet
    // saddle cleats along the roof run: a strap round the cord on a pad with two screws
    const a = new THREE.Vector3(...path[1]), run = new THREE.Vector3(...path[2]).sub(a), len = run.length(), nc = Math.max(1, Math.round((len - 0.1) / 0.2) + 1);
    run.normalize();
    for (let k = 0; k < nc; k++) {
      const c = a.clone().addScaledVector(run, nc > 1 ? 0.06 + k * (len - 0.12) / (nc - 1) : len / 2);
      N.strut(c.clone().addScaledVector(run, -0.006).toArray(), c.clone().addScaledVector(run, 0.006).toArray(), 0.0148, MAT.galv, 12);
      N.box(0.058, 0.003, 0.014, MAT.galv, c.x, H + 0.0205, c.z);
      f.cleats.push([c.x - 0.02, H, c.z - 0.02, c.x + 0.02, H + 0.06, c.z + 0.02]);
      for (const sx of [-1, 1]) N.cyl(0.0032, 0.002, MAT.darkSteel, c.x + sx * 0.023, H + 0.023, c.z, 8);
    }
    const long = shelfRear - (FEED.z + CORD_R) > 0.08;
    for (const r of f.shelves) {
      const y = trayY(r);
      N.cyl(0.0155, 0.04, CORD, f.x, y, FEED.z, 12);                                                          // moulded tee on the cord (the cord's own compound)
      if (long) N.cylZ(0.0115, 0.022, CORD, f.x, y, FEED.z + 0.02, 12);
      N.strut([f.x, y, FEED.z], [f.x, y, shelfRear - 0.022], WHIP_R, CORD, 10);                                // whip
      // the shelf's inlet: a flange with four screws and a shroud on its rear face
      N.box(0.036, 0.036, 0.003, MAT.galv, f.x, y, shelfRear - 0.0015);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) N.cylZ(0.0022, 0.0016, MAT.darkSteel, f.x + sx * 0.0145, y + sy * 0.0145, shelfRear - 0.0036, 8);
      N.cylZ(0.015, 0.011, MAT.darkSteel, f.x, y, shelfRear - 0.0085, 16);
      // the whip's plug, seated on it: coupling ring, moulded body, and on the long form a gland nut and a boot
      N.cylZ(0.0165, 0.01, MAT.nickel, f.x, y, shelfRear - 0.016, 16);
      N.cylZ(0.014, long ? 0.018 : 0.01, CORD, f.x, y, shelfRear - 0.021 - (long ? 0.009 : 0.005), 16);
      if (long) { N.cylZ(0.0128, 0.007, MAT.darkSteel, f.x, y, shelfRear - 0.0425, 6); N.cylZ(0.011, 0.022, CORD, f.x, y, shelfRear - 0.057, 12); }
    }
  }
  scene.userData.rackFeeds.forEach((r, i) => Object.assign(r, { bend: FEED_BEND, cleats: [FEED.A, FEED.B][i].cleats.length, shelfRearZ: shelfRear }));

  // ---------- data: scale-out fiber up the front, runway overhead along the row (as in the hall) ----------
  const fx = 0.27, fz = ZF - 0.03, RW = ROW_RUNWAY;
  S.box(RW.length,.03,RW.width,MAT.yellowTray,RW.x,RW.floorY,RW.z); for(const side of [-1,1]) S.box(RW.length,.1,.012,MAT.yellowTray,RW.x,3.66,RW.z+side*.14);

  scene.add(S.build()); scene.add(N.build({ cast: false }));

  // Rear-face teaching overlays remain depth-tested. Put the motion on the
  // exposed cartridge face so the opaque cartridge does not hide its own route.
  // Scale-up: NVLink up and down the cable cartridges, and out of a few trays.
  cartX.forEach((cx, c) => {
    const [a, b] = c % 2 ? [spanLo, spanHi] : [spanHi, spanLo];
    dataFlows.push(flow([[cx, a, cartZ - 0.067], [cx, b, cartZ - 0.067]], 'nvl', { count: 26, speed: 0.3, size: 0.009, k: 2.4, trail: false }));
  });
  // Out of a tray: each tray has a blind-mate NVLink connector in front of each cartridge; every link leaves the tray
  // through its own connector and runs straight back into the cartridge behind it (declared), onto its rear face.
  [5, 9, 13, 17, 23, 27].forEach(i => cartX.forEach(cx => dataFlows.push(flow([[cx, trayY(i), RZ + 0.02], [cx, trayY(i), cartZ - 0.067]], 'nvl',
    { count: 2, speed: 0.15, size: 0.007, k: 2.4, trail: false, audit: { within: [[cx - 0.04, trayY(i) - 0.03, cartZ - 0.08, cx + 0.04, trayY(i) + 0.03, RZ + 0.025]], why: 'out of its own tray through its own NVLink connector into the cartridge behind it' } }))));

  // ---------- flows ----------
  // the feeds ride inside their drawn cables: down from the tap, along the roof, down the rear cable space, into a shelf
  for (const f of [FEED.A, FEED.B]) {
    flows.push(flow(feedRoute(f), feedV, { count: 14, speed: 0.35, size: 0.012, trailR: 0.004,
      audit: { within: [[f.x - 0.04, H - 0.06, FEED.z - 0.04, f.x + 0.04, H + 0.05, FEED.z + 0.04], ...f.cleats], why: 'through its roof cleats’ straps and the roof at its gland plate and brush grommet' } }));
    for (const r of [f.shelves[1], f.shelves.at(-1)]) flows.push(flow([[f.x, trayY(r), FEED.z], [f.x, trayY(r), FEED.inletZ]], feedV, { count: 2, speed: 0.15, size: 0.008, trail: false,
      audit: { within: [[f.x - 0.02, trayY(r) - 0.02, FEED.inletZ - 0.07, f.x + 0.02, trayY(r) + 0.02, FEED.inletZ + 0.01]], why: 'inside the whip’s plug, seated on the shelf’s inlet' } }));
  }
  // DC: from shelves onto the busbar, up and down the bar
  // Close rear views sit at the pulse screen-size ceiling, so these rails are
  // dimmed rather than shrunk: the bars, contact lands and cartridges stay readable.
  const busDC = { count: 42, speed: 0.22, size: 0.009, trailR: 0.003, k: 1.5, opacity: 0.72 };
  flows.push(flow([[-0.018, trayY(33), bbRear - 0.02], [-0.018, bbBot + 0.1, bbRear - 0.02]], 'dc', busDC));
  flows.push(flow([[0.018, trayY(1), bbRear - 0.02], [0.018, bbTop - 0.1, bbRear - 0.02]], 'dc', busDC));
  // DC into the pulled tray
  // it ends in the pulled tray's busbar clip (the tray level's own part, seated at pulledTray): its contacts stand in a housing
  flows.push(flow([[0, py, bbZ + 0.06], [0, py, RZ + 0.2], [0, py - U / 2 + 0.03, pz - 0.2]], 'dc', { count: 8, speed: 0.2, size: 0.008, trailR: 0.003,
    audit: { within: [[-0.03, py - U / 2, pz - 0.49, 0.03, py - U / 2 + 0.04, pz - (rubin ? 0.36 : 0.42)]], why: 'through the pulled tray’s busbar clip contacts in their housing' } }));
  // coolant
  // Coolant runs as a thin line along the inboard edge of each manifold's rear
  // face (the NVLink cartridges leave no room beside it), so most of the
  // stainless body and its couplers stay visible behind the motion.
  const mIn = [mX[0] + 0.015, mX[1] - 0.015], mFz = mZ - 0.045;          // clear of the face by 1.6 x the heat core radius
  const coolRail = { count: 26, speed: 0.25, size: 0.005, k: 1.5, opacity: 0.8, trail: false };
  flows.push(flow([[mIn[0], bbTop + 0.05, mFz], [mIn[0], bbBot, mFz]], 'cool', coolRail));
  flows.push(flow([[mIn[1], bbBot, mFz], [mIn[1], bbTop + 0.05, mFz]], 'warm', coolRail));
  // The illustrated system is top-fed: supply enters at the top and falls, return rises to the top, in both layers.
  // Two heat paths leave the rack: the liquid share in the manifolds and their tray branches, the rest as air.
  const rackW = model.rack.kw * 1000, waterW = rackW * model.accel.liquidShare, airW = rackW - waterW;
  const water = f => tagHeat(f, 'rack-water', waterW, 'carrier'), airPath = f => tagHeat(f, 'rack-air', airW, 'carrier');
  heatFlows.push(water(flow([[hoseX(mX[0]), H + 0.1, mZ], [hoseX(mX[0]), mTop + 0.16, mZ], [mIn[0], bbTop + 0.05, mFz], [mIn[0], bbBot - 0.1, mFz]], 'cool', { count: 34, speed: 0.3, size: 0.011, k: 2.4, trailR: 0.005, trailK: 0.45 })));
  heatFlows.push(water(flow([[mIn[1], bbBot - 0.1, mFz], [mIn[1], bbTop + 0.05, mFz], [hoseX(mX[1]), mTop + 0.16, mZ], [hoseX(mX[1]), H + 0.1, mZ]], 'warm', { count: 34, speed: 0.3, size: 0.011, k: 2.4, trailR: 0.005, trailK: 0.45 })));
  [5, 10, 15, 19, 23, 28].forEach(i => {
    heatFlows.push(water(flow([...stubPath(0, trayY(i)), [nozzleX[0], trayY(i), RZ + 0.08], [-0.1, trayY(i), 0]], 'cool', { count: 3, speed: 0.25, size: 0.016, k: 2.6, trail: false })));
    heatFlows.push(water(flow([[0.1, trayY(i), 0], [nozzleX[1], trayY(i), RZ + 0.08], ...stubPath(1, trayY(i)).reverse()], 'warm', { count: 3, speed: 0.25, size: 0.016, k: 2.6, trail: false })));
  });
  // the air share: power shelves, switches, optics exhaust out the back
  const airRow = [1, 7, 13, 17, 21, 26, 33];
  const airShare = model.accel.liquidShare < 0.99;
  if (airShare) for (const i of airRow) for (const x of [-0.15, 0.05, 0.2]) heatFlows.push(airPath(flow([[x, trayY(i), 0.2], [x, trayY(i) + 0.02, ZB], [x * 1.2, trayY(i) + 0.12, ZB - 0.7]], 'air', { count: 4, speed: 0.35, size: 0.024, k: 2.4, opacity: 0.9, trail: false })));
  balanceHeat(heatFlows);
  // coolant along the tray's own hoses (tray.js nvlHose, the paths its hose geometry is swept along): in from the rear quick
  // disconnect, past the plates and back; Vera Rubin's hoses are the tray level's own
  if (!rubin) {
    const at = ([x, y, z]) => [x * TRAY_UNIT, py - U / 2 + y * TRAY_UNIT, pz + z * TRAY_UNIT];
    for (const bx of NVL_BOARD_X) {
      const { sup, ret } = nvlHose(bx);
      flows.push(flow(sup.map(at), 'cool', { count: 12, speed: 0.15, size: 0.006, trail: false }));
      flows.push(flow(ret.map(at), 'warm', { count: 12, speed: 0.15, size: 0.006, trail: false }));
    }
    for (const s of [-1, 1]) flows.push(flow(nvlWallTube(s).map(at), s < 0 ? 'cool' : 'warm', { count: 10, speed: 0.15, size: 0.006, trail: false }));
  }
  flows.forEach(f => scene.add(f.group));
  dataFlows.forEach(f => scene.add(f.group));
  heatFlows.forEach(f => scene.add(f.group));

  // ---------- activity: status LEDs on trays and shelves, warm shimmer off the air share ----------
  const ledStep = quality.mobile ? 3 : 1;
  const ledItems = [], portLeds = [];
  layout.forEach((k, i) => {
    if (i === PULLED || i % ledStep !== 0) return;
    // Vera Rubin: the lamp by the button on the tray's own face
    if (k === 'compute' && rubin) portLeds.push({ p: [0.0574, trayY(i) - U / 2 + 0.0244, RUBIN_RACK_SEAT.z + 0.4424], color: '#5cf29a', rate: 0.35 + (i % 5) * 0.15, duty: 0.5 });
    else if (k === 'compute' || k === 'switch') ledItems.push({ p: [0.222, trayY(i), ZF - 0.066], color: '#5cf29a', rate: 0.35 + (i % 5) * 0.15, duty: 0.5 });
    else if (k === 'ps') ledItems.push({ p: [0.2, trayY(i), ZF - 0.066], color: '#ffcf5c', rate: 0.25, duty: 0.6 });
    else if (k === 'mgmt') for (let b = 0; b < 4; b++) portLeds.push({ p: [-0.22 + (140 + b * 170 + 64) / 1024 * 0.44, trayY(i) + U * 0.36, ZF - 0.067], color: '#5cf29a', rate: 1.3 + b * 0.37 + i * 0.1, duty: 0.35 });
  });
  const leds = blinkers(ledItems, { size: 0.007 }), links = blinkers(portLeds, { size: 0.0032 });
  scene.add(links.mesh);
  scene.add(leds.mesh);
  let haze = null;
  if (airShare) {
    const emit = (quality.mobile ? airRow.filter((_, i) => i % 2 === 0) : airRow).map(i => ({ p: [0, trayY(i) + 0.02, ZB - 0.1], dir: [0, 1, 0] }));
    // the air share's haze, on the same log rule as the streams (src/heat.js)
    haze = plumes(emit, { perEmitter: quality.mobile ? 5 : 12, size: 0.04, grow: 2.2, life: 2.4, rise: 0.28, drift: [0, 0.12, -0.4], spread: 0.04, color: AIR_HAZE, opacity: heatIntensity(0.12, airW, waterW), additive: true });
    scene.add(haze.points);
  }

  // Rear three-quarter across both manifolds: the card says "blue in, red out",
  // so the supply and the return stand either side of the busbar in one frame,
  // low enough that their colored bands, couplers and floor valves read.
  const manifoldHot = { pos: [mX[1], trayY(7), mZ], view: componentView([0, trayY(5), mZ], [-0.22, 0.16, -0.9], [0.56, 0.3, 0.1]) };
  // Rear three-quarter on the cartridges: their side windows and blind-mate
  // housings read beside the busbar instead of a flat rear elevation.
  const spineHot = { pos: [0.2, trayY(19), cartZ], view: componentView([0.1, trayY(17), ZB + 0.06], [0.85, 0.3, -0.95], [0.5, 0.75, 0.25]) };
  // The power layer's glow (src/power-glow.js): each tray face in the rack by what it draws (a compute tray's share of
  // the 50 V bus, a switch tray's share of the NVLink switching, a power shelf's share of the rack's conversion loss),
  // and inside the two pulled trays their GPUs, CPUs, fans and switch chips. Faces lie just proud of each tray front,
  // with a tight margin so a tray never lights its neighbours.
  const A_ = model.accel, R_ = model.rack, PD = [];
  const trayW_ = { compute: (R_.dcBusKW - A_.scaleupKW - A_.busbarKW) * 1000 / 18, switch: A_.scaleupKW * 1000 / 9, ps: R_.convKW * 1000 / 8 };
  const PART = { compute: 'compute', switch: 'nvswitch', ps: 'shelves' };
  layout.forEach((k, i) => {
    if (!trayW_[k] || i === PULLED || i === SWITCH_PULLED || shelfUpper(i)) return;
    const shelf3 = rubin && k === 'ps';
    PD.push({ id: `${k}-${i}`, part: PART[k], watts: shelf3 ? 2 * trayW_[k] : trayW_[k], at: [0, shelf3 ? trayY(i) + rowH(i) / 2 : trayY(i), ZF - 0.07 + 0.004], size: [trayW, (shelf3 ? 3 : 1) * U * 0.9], normal: [0, 0, 1], margin: 0.008, fill: 0.04 });
  });
  const floor = py - U / 2 + 0.0085;
  // Each plate by what it actually covers: a GPU on gpuW, Grace/Vera on cpuW; the rack's NIC/DPU share (as the tray
  // level's cold plates split it, tray-rubin.js) on Rubin's NIC-board and DPU plates.
  const nicDpuW = rubin ? A_.nicKW * 1000 / 18 : 0;
  const nicEachGB = rubin ? 0 : A_.nicKW * 1000 / 18 / (4 + NVL_FRONT[model.accel.id].dpuX.length);   // the tray level's NIC plates (tray.js)
  const plateW = { gpu: A_.gpuW, cpu: A_.cpuW, nic: rubin ? nicDpuW * 4 / 10 : nicEachGB, dpu: nicDpuW * 2 / 10 };
  plates.forEach(({ x, z, w, d, kind }, i) => PD.push({ id: `pulled-${kind}-${i}`, part: 'compute', watts: plateW[kind], volt: kind === 'gpu' || kind === 'cpu' ? 'core' : undefined, at: [x, floor, pz + z], size: [w * 0.9, d * 0.9] }));
  fanItems.forEach((f, i) => PD.push({ id: `pulled-fan-${i}`, watts: A_.otherKW * 1000 / 18 / 24, at: [f.p[0], py - U / 2 + 0.0045, f.p[2]], size: [0.04, 0.03] }));
  switchPositions.forEach(([x, z], i) => PD.push({ id: `pulled-switch-${i}`, part: 'nvswitch', watts: A_.scaleupKW * 1000 / 9 / switchPositions.length, at: [x, sy - 0.0015, sz + z], size: [0.099, 0.099] }));
  return {
    manifoldTags,
    busbarTag,
    scene, flows, powerDraw: PD,
    camera: { pos: [3.1, 2.3, -3.7], target: [0, 1.1, -0.1], near: 0.01, far: 200, min: 0.4, max: 9 },
    hotspots: {
      feed: { pos: [-0.12, 3.03, -0.165], view: { pos: [1.2, 3.1, 1.0], target: [0, 2.7, 0] } },
      shelves: { pos: [0.25, trayY(33), ZF - 0.05], view: { pos: [0.7, 1.9, 1.5], target: [0, trayY(33), ZF] } },
      busbar: { pos: [0.03, trayY(11), bbRear], view: { pos: [0.3, 1.3, -1.65], target: [0, 0.95, bbRear] } },
      compute: { pos: [0.2, py + 0.03, pz + 0.2], view: { pos: [0.6, 1.8, 1.7], target: [0, py, pz] } },
      nvswitch: { pos: [-.12, sy + .04, sz], view: { pos: [.65, sy + .75, sz + 1.0], target: [0, sy, sz] } },
      spine: spineHot,
      manifold: manifoldHot,
    },
    dataFlows, heatFlows,
    heatHotspots: {
      manifold: manifoldHot,
      rearair: { pos: [0.05, trayY(21), ZB - 0.4], view: { pos: [1.6, 1.6, -2.0], target: [0, 1.0, ZB - 0.3] } },
      compute: { pos: [0.2, py + 0.03, pz + 0.2], view: { pos: [0.6, 1.8, 1.7], target: [0, py, pz] } },
    },
    dataHotspots: {
      tp: { pos: [-0.2, trayY(16), ZF - 0.05], view: { pos: [1.2, 1.4, 2.2], target: [0, 1.0, 0] } },
      nvswitch: { pos: [-.12, sy + .04, sz], view: { pos: [.65, sy + .75, sz + 1.0], target: [0, sy, sz] } },
      spine: spineHot,
      uplinks: { pos: [fx, H + 0.2, fz], view: { pos: [1.3, 2.9, 2.2], target: [0.2, 2.2, fz] } },
      // Front cage rows, fiber managers and the patch strip, with the opened
      // tray's seated modules in frame: scale-out optics, set against copper.
      optical: { pos: [-0.195, trayY(28) - 0.009, ZF - 0.02], view: componentView([0.06, 1.4, ZF - 0.06], [0.75, 0.3, 0.95], [0.62, 1.05, 0.4]) },
      compute: { pos: [0.2, py + 0.03, pz + 0.2], view: { pos: [0.6, 1.8, 1.7], target: [0, py, pz] } },
      mgmt: { pos: [0.22, trayY(36), ZF - 0.03], view: componentView([0.02, trayY(35) + U / 2, ZF - 0.02], [0.32, 0.16, 0.9], [0.5, 0.15, 0.2]) },
    },
    look: LOOK,
    update(t) {
      leds.update(t); links.update(t);
      if (haze) { haze.points.visible = state.mode === 'heat'; if (haze.points.visible) haze.update(t); }
      fans.update(t);
    },
  };
}
