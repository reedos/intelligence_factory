// DGX H100 layout shared by the server level (tray.js buildHGX) and the pulled server in the rack (rack.js), in
// tray units (10 cm), front +z. Read off NVIDIA's own figures in the DGX H100/H200 user guide (12/26/2026, close-up finding
// L4.7: GPU tray, motherboard tray, rear panel modules, port view, front view): positions along and across both trays, the rear
// and the front are measured on them; heights inside the chassis, the 54 V copper, the bus converters and what stands under a
// cover are representative (assumption 'dgx-h100-internal-layout', research/dgx-h100-2026-10-01.md). The model is
// tools/blender/dgx-h100-kit.py, which reads this record from tools/blender/kits/dgx-h100/layout.json (tools/dgx-h100-layout.mjs).
import { U, U_FLOOR, RACK } from './nvl72-layout.js';
export const DGX = {
  W: 4.4, D: 9, H: 3.56, ZF: 4.5, ZB: -4.5,
  ZM: 2.55,                                    // midplane, its rear face toward the trays: both trays are 690 mm deep in the figures
  my: 0.545, gy: 1.46,                         // board tops: motherboard tray, GPU tray (HGX baseboard)
  deck: 1.4,                                   // the GPU tray's pan: below it is the motherboard tray (tray-pcb.js decks)
  gpuX: [-1.26, -0.42, 0.42, 1.26], gpuZ: [0.505, -1.12], lifted: 3,   // 84 mm between columns, 163 mm between the two rows
  sxm: { w: 0.78, d: 1.4 }, sink: { w: 0.8, d: 1.52, base: 0.08, top: 3.2 },
  // the level fins, 2.6 mm apart (NVIDIA's rear figure: four dark, close-finned blocks with a gray band down either side of each; `band` is
  // that folded strip, from and to, off the block's middle). Their count is representative. Stacks: dgxStacks() below
  fins: { gpu: 58, switch: 44, thick: 0.007, band: [0.25, 0.32] },
  swX: [-1.26, -0.42, 0.42, 1.26], swZ: -2.4,
  // Placement by signal flow (design rules 1-3). GPU tray front edge: a PCIe connector straight in front of each GPU
  // column, 54 V connectors in the two outer strips and the center, a sideband connector either side; the bus
  // converters sit straight behind the 54 V connectors, clear of every PCIe channel, beside the regulator rows they feed.
  connX: [-1.26, -0.42, 0.42, 1.26], gpuPwrX: [-1.9, 0, 1.9], sigX: [-0.84, 0.84],
  ibcs: [[-1.9, 2.08, 0.3], [-1.9, 1.63, 0.3], [0, 2.08, 0.36], [0, 1.63, 0.36], [1.9, 2.08, 0.3], [1.9, 1.63, 0.3]],
  strapZ: [1.5, 2.395],                        // the 54 V straps from the connectors through both converters
  nvlGapX: [-1.7, -0.84, 0.84, 1.7],           // the channels the front modules' NVLink takes back past the rear modules, a channel a column
  vrmDX: 0.335,                                // the regulator columns, either side of a module's package
  // Motherboard tray front edge: GPU PCIe straight in front of each pair of ConnectX-7s, NVMe in the center channel,
  // power in the outer strips. On the midplane, PCIe runs down the stiles at +-1.04 and 54 V up the outer and
  // center stiles, so power and signal never share a channel and nothing sits in front of a fan opening.
  mbPcieX: [-1.419, -0.629, 0.629, 1.419], mbPwrX: [-1.9, 1.9], nvmeX: [-0.13, 0.13],
  pciStileX: [-1.04, 1.04], pwrStileX: [-2.08, 0, 2.08], busX: [-2.0, 0, 2.0],
  cpuPcieDX: 0.155, cpuSwDX: 0.31, cpuVrmX: [-0.07, 0.29], cpuVrmDZ: 0.66, mbPwrRunX: 1.09,
  cpuX: [-1.045, 1.045], cpuZ: -1.47,
  bankX: [-1.75, -0.305, 0.305, 1.75], dimmPitch: 0.0763, dimmLen: 1.36,   // the two inner banks stand as one block of sixteen
  modX: [-1.024, 1.024], modZ: 1.41, cxDX: [-0.5925, -0.1975, 0.1975, 0.5925], modW: 1.64, modD: 0.95, ny: 0.6275,   // four ConnectX-7s in a row on each network module
  pcieX: [-0.354, 0.354], pcieZ: -0.12, hgxPcie: [-0.84, 1.66],
  storRunX: 0.65,                              // the storage lanes' channel, between the inner DIMM banks and the CPUs
  cageX: [-0.375, -0.125, 0.125, 0.375], cageY: 0.98,
  // the PCIe risers: both pairs of cards face the same way in NVIDIA's figure, so each pair's riser is on its +x side:
  // slots 2 and 4 against the cage bay, slots 1 and 3 against the server's right wall
  riserX: [-0.72, 1.94], cardX: [-1.37, 1.49], cardW: [1.04, 0.62], cardY: [1.045, 1.265], cardZ: -3.42, cardD: 1.68,
  // The storage ConnectX-7 cards' QSFP112 cages at the rear bracket (the right-hand riser (+x): slots 1 and 3; the left: slot 2;
  // NVIDIA's rear and motherboard-tray figures): x across the tray, dy from the card down (the figure's top card shows none: they hang under the boards); the rack draws the same four on its
  // server rears (rack-optics.js).
  storageX: [-1.245, -1.04, 1.42, 1.64], storageDY: -0.055,
  // the motherboard tray's small rear parts, centers across and up (NVIDIA's rear panel and port views); the rack's management leads land on the BMC jack
  rear: { rj45: [[0.527, 0.665], [0.313, 0.665]], usb: [[1.654, 0.637], [1.448, 0.637]], vga: [1.1, 0.64], com: [-1.295, 0.64], uid: [0.134, 0.63], power: [-0.087, 0.63], reset: [-0.18, 0.63], display: [-0.405, 0.67, 0.35, 0.155], thumb: [0.118, 0.757], gpuThumb: [0.127, 1.685] },
  psuX: i => -1.825 + i * 0.73, psuY: 0.24, inlet: [0, 0.276],   // a supply's IEC C20 inlet: from its middle, up from the floor
  fanX: [-1.565, -0.52, 0.52, 1.565], fanY: [0.965, 1.975, 2.985], fanW: 0.967,
  driveX: [-1.67, -0.875, 0.875, 1.67], driveY: [0.353, 0.174],
};

// The pierced sheets, measured on NVIDIA's rear panel and front figures (tray units): `p` a hexagon's step up its column (the columns stand
// p x 0.866 apart), or a slot's across; `q` a slot's step up; `open` the hole over the step, across a hexagon's flats. `whole`: no hole is
// cut by the sheet's edge. The Blender kit cuts them as real holes in the fine version; the page draws them (pierced-sheet.js).
export const DGX_SHEETS = [
  { id: 'hex', kind: 'hex', material: 'Tray sheet hex, steel', p: 0.0545, open: 0.86, whole: true },
  { id: 'vent', kind: 'hex', material: 'Tray sheet vent, steel', p: 0.036, open: 0.76, whole: true },
  { id: 'slot', kind: 'slot', material: 'Tray sheet slot, steel', p: 0.0518, q: 0.0612, open: [0.64, 0.77], whole: true },
  { id: 'fan', kind: 'hex', material: 'Tray sheet hex, black', p: 0.0707, open: 0.85, whole: false },
];

// The four DensiLink cables, module end first (index: cage order, DGX.cageX). As in NVIDIA's motherboard-tray figure each pair leaves its
// network module's rear edge, bends out to the side wall behind the first beam, runs back along the outer DIMM bank one above the
// other, turns in under the frame behind the DIMMs and fans out to its two cages. Centerlines, tray units, `r` the cable's radius.
DGX.densi = { r: 0.035, paths: [0, 1, 2, 3].map(i => {
  const s = i < 2 ? -1 : 1, outer = i === 0 || i === 3, x0 = Math.abs(DGX.mbPcieX[i]), cx = Math.abs(DGX.cageX[i]), y = outer ? 0.955 : 0.845, yu = outer ? 0.80 : 0.69;
  const side = outer ? [[1.52, 0.86, 0.22], [1.81, 0.93, -0.07], [1.985, y, -0.37], [2.055, y, -0.58]] : [[0.68, 0.80, 0.25], [1.05, 0.835, 0.0], [1.42, y, -0.06], [1.74, y, -0.13], [1.93, y, -0.27], [2.056, y, -0.52]];
  return [[x0, 0.70, 0.93], [x0, 0.735, 0.72], ...side, [2.066, y, -0.85], [2.066, y, -1.95], [2.06, y - 0.012, -2.155], [1.96, yu + 0.04, -2.29], [1.78, yu, -2.4], [outer ? 0.62 : 0.5, yu, -2.4], [outer ? 0.3 : 0.2, yu + 0.05, -2.52], [cx * 0.75, 0.93, -2.85], [cx, 0.965, -3.12], [cx, 0.965, -3.29]].map(([x, yy, z]) => [s * x, yy, z]);
}) };
/** The finned stacks the page also draws as one even face from afar (fin-faces.js): the box the fins fill, how many, how thick, which way they
 * are stacked ('y' level fins, 'x' upright ones whose tops show), the group they move with. The Blender kit builds the same ones. */
export function dgxStacks() {
  const { gy, my, ny, gpuX, gpuZ, swX, swZ, sink, fins, modX, modZ, cxDX, pcieX, pcieZ, hgxPcie } = DGX, out = [];
  gpuZ.forEach((z, r) => gpuX.forEach((x, c) => out.push({ kind: 'gpu', along: 'y', x, z, w: sink.w - 0.035, d: sink.d - 0.06, y0: gy + 0.2, y1: sink.top - 0.085, n: fins.gpu, t: fins.thick, lifted: r * 4 + c === DGX.lifted })));
  for (const x of swX) out.push({ kind: 'switch', along: 'y', x, z: swZ, w: 0.74, d: 0.86, y0: gy + 0.12, y1: 2.7, n: fins.switch, t: fins.thick });
  for (const mx of modX) for (const dx of cxDX) for (const s of [-1, 1]) out.push({ kind: 'nic', along: 'x', x: mx + dx, z: modZ + s * 0.37, w: 0.372, d: 0.166, y0: ny + 0.061, y1: ny + 0.33, n: 9, t: 0.012 });
  for (const x of pcieX) out.push({ kind: 'pcie', along: 'x', x, z: pcieZ, w: 0.4, d: 0.34, y0: my + 0.055, y1: my + 0.3, n: 11, t: 0.012 });
  out.push({ kind: 'pcie', along: 'x', x: hgxPcie[0], z: hgxPcie[1], w: 0.33, d: 0.33, y0: gy + 0.051, y1: gy + 0.215, n: 10, t: 0.01 });
  return out;
}
/** The covers of the ConnectX-7 sinks' tall middle blocks: fine lines across a closed top (NVIDIA's motherboard-tray figure). */
export const dgxNicTops = () => DGX.modX.flatMap(mx => DGX.cxDX.map(dx => ({ x: mx + dx, z: DGX.modZ, w: 0.31, d: 0.36, y: DGX.ny + 0.43, n: 12 })));
/** A smooth curve through points (Catmull-Rom, evenly paced), n steps a span. */
export function dgxSmooth(P, n = 8) {
  const lerp = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k), Q = [P[0].map((v, j) => 2 * v - P[1][j]), ...P, P.at(-1).map((v, j) => 2 * v - P.at(-2)[j])], out = [];
  for (let i = 1; i < Q.length - 2; i++) {
    const [a, b, c, d] = Q.slice(i - 1, i + 3), t = [0]; for (const [u, v] of [[a, b], [b, c], [c, d]]) t.push(t.at(-1) + Math.sqrt(Math.hypot(...u.map((q, j) => v[j] - q))));
    for (let k = 0; k < n; k++) { const s = t[1] + (t[2] - t[1]) * k / n, mix = (u, v, x, y) => lerp(u, v, (s - x) / (y - x));
      const A = [mix(a, b, t[0], t[1]), mix(b, c, t[1], t[2]), mix(c, d, t[2], t[3])], B = [mix(A[0], A[1], t[0], t[2]), mix(A[1], A[2], t[1], t[3])]; out.push(mix(B[0], B[1], t[1], t[2])); }
  }
  return [...out, P.at(-1)];
}

// The seated rear OSFP modules' MPO face and printed lid label (tray.js draws them, the rack's pulled server leads its patch cords from them)
DGX.cageFaceZ = DGX.ZB - 0.156; DGX.cageLidZ = DGX.ZB - 0.09;
// The front fans' spinning rotors (tray.js; the rack's pulled server spins the same twenty-four at the same spots): z and radius. NVIDIA's front
// figure shows one large fan behind each module's mesh; the second one straight behind it is representative (a module moves air with a pair).
DGX.fanRotorZ = [DGX.ZF - 0.42, DGX.ZF - 1.0]; DGX.fanRotorR = 0.4;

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
//   left of the chassis center (it carries NVIDIA's mark and wordmark; drawn plain). No handles on the face.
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
  ears: { x: [-0.227, 0.227], w: 0.028, h: SU - 0.004, rgb: [190, 180, 154], metal: 0.45, rough: 0.42 },  // the mounting ears, out to +-0.241 (482.3 mm): champagne, like the server model's (tools/blender/dgx-h100-kit.py) under these levels' lamps
  screws: { x: [-0.23255, 0.23255], dy: [0.139, 0, -0.139] },                    // three per ear
  controls: { x: 0.23255, dy: [0.103, 0.083, 0.062] },                           // power button/status LED, UID button/LED, fault LED (right ear)
  logo: { x: -0.169, w: 0.07, h: 0.321, r: 0.012, rgb: [193, 183, 157] },   // the smooth strip, plain here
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
