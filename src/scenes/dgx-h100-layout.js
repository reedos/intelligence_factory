// DGX H100 layout shared by the server level (tray.js buildHGX) and the pulled server in the rack (rack.js), in
// tray units (10 cm), front +z. Arrangement from NVIDIA's DGX H100 user guide figures; every dimension inside the
// chassis is representative (assumption 'dgx-h100-internal-layout', research/dgx-h100-2026-10-01.md).
import { U, U_FLOOR, RACK } from './nvl72-layout.js';
export const DGX = {
  W: 4.4, D: 9, H: 3.56, ZF: 4.5, ZB: -4.5,
  ZM: 3.3,                                     // midplane, its rear face toward the trays
  my: 0.545, gy: 1.46,                         // board tops: motherboard tray, GPU tray (HGX baseboard)
  deck: 1.4,                                   // the GPU tray's pan: below it is the motherboard tray (tray-pcb.js decks)
  gpuX: [-1.62, -0.54, 0.54, 1.62], gpuZ: [1.2, -0.62], lifted: 3,
  swX: [-1.55, -0.52, 0.52, 1.55], swZ: -2.3,
  // Placement by signal flow (design rules 1-3). GPU tray front edge: a PCIe connector straight in front of each GPU
  // column, 54 V connectors in the two outer strips and the center, a sideband connector either side; the bus
  // converters sit straight behind the 54 V connectors, clear of every PCIe channel, beside the regulator rows they feed.
  connX: [-1.62, -0.54, 0.54, 1.62], gpuPwrX: [-1.97, 0, 1.97], sigX: [-1.08, 1.08],
  ibcs: [[-1.95, 2.75, 0.3], [-1.95, 2.3, 0.3], [0, 2.75, 0.36], [0, 2.3, 0.36], [1.95, 2.75, 0.3], [1.95, 2.3, 0.3]],
  // Motherboard tray front edge: GPU PCIe straight in front of each ConnectX-7 column, NVMe in the center channel,
  // power in the outer strips. On the midplane, PCIe runs down the stiles at +-1.08 and 54 V up the outer and
  // center stiles, so power and signal never share a channel and nothing sits in front of a fan opening.
  mbPcieX: [-1.43, -0.71, 0.71, 1.43], mbPwrX: [-1.9, 1.9], nvmeX: [-0.25, 0.25],
  pciStileX: [-1.08, 1.08], pwrStileX: [-2.08, 0, 2.08], busX: [-2.0, 0, 2.0],
  cpuPcieDX: 0.18, cpuSwDX: 0.31, cpuVrmX: [-0.07, 0.29], mbPwrRunX: 1.09,
  cpuX: [-1.07, 1.07], cpuZ: -1.15,
  bankX: [-1.74, -0.4, 0.4, 1.74], dimmPitch: 0.072, dimmLen: 1.34,
  modX: [-1.07, 1.07], modZ: 2.0, cxD: [0.36, 0.32], ny: 0.6275,
  pcieX: [-0.35, 0.35], pcieZ: -0.15, hgxPcie: [-1.08, 2.5],
  cageX: [-0.375, -0.125, 0.125, 0.375], cageY: 0.94,
  riserX: 0.66, cardX: 1.42, cardY: [0.93, 1.17], cardZ: -3.62,
  // The storage ConnectX-7 cards' QSFP112 cages at the rear bracket (the right-hand riser (+x): slots 1 and 3; the left: slot 2;
  // NVIDIA's rear and motherboard-tray figures): x across the tray, dy above the card; the rack draws the same four on its
  // server rears (rack-optics.js).
  storageX: [-1.47, -1.17, 1.37, 1.67], storageDY: 0.055,
  psuX: i => -1.825 + i * 0.73, psuY: 0.24,
  fanX: [-1.62, -0.54, 0.54, 1.62], fanY: [0.965, 1.975, 2.985],
  driveX: [-1.68, -0.88, 0.87, 1.67], driveY: [0.35, 0.185],
};

// The seated rear OSFP modules' MPO face and printed lid label (tray.js draws them, the rack's pulled server leads its patch cords from them)
DGX.cageFaceZ = DGX.ZB - 0.156; DGX.cageLidZ = DGX.ZB - 0.09;
// The front fans' spinning rotors (tray.js; the rack's pulled server spins the same twenty-four at the same spots): z and radius.
DGX.fanRotorZ = DGX.ZF - 0.3; DGX.fanRotorR = 0.21;

// The DGX H100 rack, in meters in rack.js's frame (front +z, floor at y 0). rack.js builds its cabinet, closed servers, power
// strips and cords from this record, and the hall's rack faces (hall-rack-face.js, and tools/blender/build-hall-finish.py
// through references/hall-layout.json) and its H100 rows (hall.js) draw the same cabinet and bezels, so the two levels cannot
// disagree about what a DGX H100 rack looks like. 10/31/2026 (research/hardware-audit-fixes-2026-10-30-compute.md, "DGX
// H100 cabinet and in-row cooling"):
// - Cabinet: NVIDIA, DGX SuperPOD H100 data center design, White Space Infrastructure (nvidia-superpod-h100-whitespace):
//   "Cabinets must be at least 24" x 48" (600 mm x 1,200 mm) in size, and at least 48U tall"; NVIDIA recommends 800 x 1,200 mm
//   "for proper cable management, rPDU placement, airflow management, and service clearance to the rear of the systems". The
//   drawing uses the recommended 0.8 x 1.2 m, 48U from U_FLOOR like the NVL72 cabinet. The 19-inch mounting rails stay at the
//   EIA-310 hole spacing (465.1 mm); the extra width is a side channel either side of the chassis (power cords, fiber risers).
// - Elevation (same page, Racking Servers and Figure 16): servers start at "the lowest position the server lift can reach
//   (usually RU 3)", and the typical four-system rack has two servers at the bottom, a 3 RU gap in the middle for airflow and
//   two above: U3-U10, U11-U18, blank U19-U21, U22-U29, U30-U37. The 1U management switch sits in U38 (representative).
// - Power strips: "Horizontal rPDUs are typically placed near the top of the rack" (same page): two 2U strips on the rear
//   rails, A in U43-U44 and B in U45-U46 (unit positions and outlet count representative, 'h100-pdu-cords').
// - Chassis: NVIDIA DGX H100 user guide, Mechanical Specifications: 356 mm high, 482.3 mm wide and 897.1 mm deep (max).
// - Front, measured on the user guide's "With a Bezel" figure (_images/dgx-h100-with-bezel.png, 3.34 px/mm): mounting ears
//   28 mm wide out to +-241 mm, each with three rack screws (the figure's "6 x Rack attachment screws") on the EIA hole column
//   at 139 mm above, at and 139 mm below center; the power button/status LED, UID button/LED and fault LED on the right ear,
//   103, 83 and 62 mm above center; the metal-foam bezel between the ears; a smooth strip 70 x 321 mm whose center is 169 mm
//   left of the chassis center, carrying the NVIDIA mark and wordmark vertically. No handles on the face.
const SU = 8 * U;
export const DGX_RACK = {
  servers: 4, SU,
  cabinet: { W: 0.8, D: 1.2, H: RACK.H },
  units: [3, 11, 22, 30],                            // each chassis's bottom rack unit, bottom up (U3-U10, U11-U18, U22-U29, U30-U37)
  mgmtUnit: 38,                                      // the 1U management switch, right above the top server
  pdu: { units: { A: 43, B: 45 }, U: 2, outlets: 12, depth: 0.1 },   // two horizontal strips near the top, on the rear rails
  rail: { holeX: 0.23255, x: 0.2386, w: 0.036, setback: 0.07, span: 0.762 },   // EIA-310 hole column (465.1 mm apart); the front rails 70 mm behind the cabinet front; the rear rails 30 in (762 mm) behind them, inside the 28-32 in rail-kit range NVIDIA gives
  chassisW: 0.44, chassisD: 0.897,                   // DGX.W (4.4 tray units) x 10 cm; 897.1 mm deep (user guide); the server level's tray is drawn 0.9 m
  fans: DGX.fanX.length * DGX.fanY.length,           // twelve fan modules behind the bezel (not visible on a closed server)
  bezel: { w: 0.424, h: SU * 0.97, rgb: [204, 178, 128] },                       // the foam between the ears; rack.js shades it with pores
  ears: { x: [-0.227, 0.227], w: 0.028, h: SU - 0.004, rgb: [190, 180, 154] },  // the painted mounting ears, out to +-0.241 (482.3 mm)
  screws: { x: [-0.23255, 0.23255], dy: [0.139, 0, -0.139] },                    // three per ear
  controls: { x: 0.23255, dy: [0.103, 0.083, 0.062] },                           // power button/status LED, UID button/LED, fault LED (right ear)
  logo: { x: -0.169, w: 0.07, h: 0.321, r: 0.012, rgb: [193, 183, 157], print: { dy: 0.072, length: 0.075, height: 0.016 } },   // the smooth strip and its vertical NVIDIA wordmark
  mgmt: { h: U * 0.94 },
};
/** Bottom of rack unit u (1-48), meters (nvl72-layout.js U_FLOOR). */
export const dgxUnitY = u => U_FLOOR + (u - 1) * U;
// the chassis centers, bottom up
export const dgxServerY = k => dgxUnitY(DGX_RACK.units[k]) + SU / 2;
export const dgxMgmtY = () => dgxUnitY(DGX_RACK.mgmtUnit) + U / 2;
/** A power strip's center height ('A' or 'B'). */
export const dgxPduY = side => dgxUnitY(DGX_RACK.pdu.units[side]) + DGX_RACK.pdu.U * U / 2;
/** The front rails' face (the chassis fronts), the closed chassis' rear and the rear rails, z in rack.js's frame. */
export const dgxRackZ = () => {
  const front = DGX_RACK.cabinet.D / 2 - DGX_RACK.rail.setback;
  return { front, rear: front - DGX_RACK.chassisD, rearRail: front - DGX_RACK.rail.span };
};
