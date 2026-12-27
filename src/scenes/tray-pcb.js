// Printed-circuit-board surface for the compute tray and the tray pulled out of
// the rack: solder mask with a glass-weave sheen, routed trace groups, via
// fields and stitching, copper pours, silkscreen outlines and reference
// designators, test points, plated mounting holes and an exposed laminate edge.
// Painted once per generation into a top-down atlas that spans the whole tray
// (4.4 x 9 units) and projected onto the Blender board meshes by position, so
// every board shows the part of the layout under it. Layout is representative
// (assumption 'tray-mechanical-detail'): it follows common server-board practice
// around the real device positions in tray.js, not a vendor's routing.
// Routing keeps the design rules a real board would (pcb-check.js, tray-pcb.test.ts):
// buses leave a package on an inner layer, drawn dim, under its decoupling rows and
// regulator ring, and come up to the top layer through a via row where the channel is
// clear; nothing runs through a hole, pad, package or a part tray.js models on the
// board, nothing crosses on its own layer, and everything keeps a 3 px clearance.
import { trayPackage } from './gpu-package.js';
import { RUBIN_TRAY as T, RUBIN_GPU, RUBIN_CPU, RUBIN_NIC, RUBIN_DPU, RUBIN_CX9, RUBIN_SOCAMM, RUBIN_SOCAMM_AT } from './rubin-tray-layout.js';
import { NVL_BOARD, NVL_BOARD_X, NVL_GPU, NVL_CPU, NVL_LPDDR, NVL_NIC, NVL_NIC_LINK, NVL_PDB, NVL_BMC, NVL_FRONT, NVL_ZF, NVL_MEZZ, MCIO } from './nvl-tray-layout.js';
import { DGX } from './dgx-h100-layout.js';
import * as THREE from 'three';
import { Clearance, segsOf, pointSeg } from './pcb-check.js';
import { TEX } from '../app/render-quality.js';

export const PCB_MATERIAL = 'Tray solder mask';
export const RACK_PCB_MATERIAL = 'Rack tray solder mask';
const SPAN0 = { x0: -2.2, z0: -4.5, w: 4.4, d: 9 };
// DGX H100 paints two decks side by side (h100Layout), so its atlas is twice as wide.
export const spanOf = accel => accel === 'h100' ? { ...SPAN0, w: 8.8 } : SPAN0;

let C = {
  mask: '#0d3a2b', maskHi: '#114434', pour: '#145139', trace: '#1d6849', traceOnPour: '#228058', clear: '#0a3024',
  traceIn: '#165a3f', tented: '#2b7a59', viaRing: '#b8bab4', hole: '#070908', silk: '#dfe6dc', gold: '#caa24c', tin: '#b9bcbd', lam: '#6a6446',
};
// surface map channels: R height (bump), G roughness, B metalness
const S = {
  mask: 'rgb(0,120,0)', pour: 'rgb(70,112,0)', trace: 'rgb(120,104,0)', traceIn: 'rgb(20,116,0)', clear: 'rgb(0,128,0)', tented: 'rgb(150,100,0)',
  metal: 'rgb(150,80,255)', hole: 'rgb(0,235,0)', silk: 'rgb(185,205,0)', lam: 'rgb(30,200,0)',
};

// ---------- layouts, in tray units (10 cm), front +z; positions mirror tray.js ----------
// Keep-outs for the parts tray.js models in 3D on the board surface (passive rows, power stages, regulators,
// copper bars, DIMM slots): no top-layer copper runs under them. smdRow extents: a 0402 is 1 x 0.5 mm.
function smdRowPart(L, [x0, z0], [x1, z1], alongZ, id) {
  const hx = alongZ ? 0.0026 : 0.005, hz = alongZ ? 0.005 : 0.0026;
  L.parts.push({ id, kind: 'passive row', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0) + 2 * hx, d: Math.abs(z1 - z0) + 2 * hz });
}
function smdFramePart(L, x, z, w, d, g, id) {
  for (const s of [-1, 1]) {
    smdRowPart(L, [x - w / 2, z + s * (d / 2 + g)], [x + w / 2, z + s * (d / 2 + g)], true, id);
    smdRowPart(L, [x + s * (w / 2 + g), z - d / 2], [x + s * (w / 2 + g), z + d / 2], false, id);
  }
}
const part = (L, id, x, z, w, d, more = {}) => L.parts.push({ id, kind: 'part', x, z, w, d, ...more });

function nvlLayout(accel) {
  // GB200/GB300 (nvl-tray-layout.js, after NVIDIA's DGX GB top view): two superchip boards across the rear half, each with its
  // two GPUs in a row at the rear edge, its Grace centered ahead of them with sixteen LPDDR5X packages, and its two NICs on one
  // mezzanine ahead of Grace; in the front half the I/O modules' cage boards, the tray BMC board beside the PDB and the console
  // board behind the front ports.
  const L = base(), PKG = trayPackage(accel), B = NVL_BOARD;
  const c2cSide = gx => Math.sign((gx < 0 ? NVL_BOARD_X[0] : NVL_BOARD_X[1]) - gx);
  for (const bx of NVL_BOARD_X) L.boards.push({ x: bx, z: (B.z0 + B.z1) / 2, w: B.w, d: B.z1 - B.z0 });
  NVL_CPU.forEach(([cx, cz], i) => {
    const side = cx < 0 ? 'left' : 'right', s = Math.sign(cx);
    // Grace with its decoupling frame (tray.js smdFrame .58, gap .05), the sixteen LPDDR5X packages and their bypass rows
    L.pkgs.push({ x: cx, z: cz, w: 0.62, d: 0.62, ref: i ? 'U2' : 'U1', fan: 1, m: 0.005 });
    smdFramePart(L, cx, cz, 0.58, 0.58, 0.05, `Grace ${side} decoupling`);
    let n = 0;
    for (const sd of [-1, 1]) NVL_LPDDR.dx.forEach((dx, c) => NVL_LPDDR.dz.forEach(dz => {
      L.pkgs.push({ x: cx + sd * dx, z: cz + dz, w: NVL_LPDDR.w, d: NVL_LPDDR.d, ref: `U${30 + n++ + i * 16}`, fan: 0, m: 0.006 });
      // memory channel: Grace's side edge to the inner column, on an inner layer under the decoupling row (the outer column's
      // channels run deeper in the stack, not drawn)
      if (c === 0) L.buses.push({ id: `LPDDR ${side} ${sd} ${dz}`, pts: [[cx + sd * 0.29, cz + dz], [cx + sd * 0.43, cz + dz]], pairs: 4, layer: 'in' });
    }));
    for (const sd of [-1, 1]) for (const dz of NVL_LPDDR.dz) smdRowPart(L, [cx + sd * 0.76, cz + dz - 0.04], [cx + sd * 0.76, cz + dz + 0.04], false, `LPDDR bypass ${side}`);
    // C2C to each of its GPUs: out of Grace's rear edge 0.12 toward the GPU on an inner layer under the decoupling row, up a via,
    // one diagonal on top, in through the open slot of the GPU's regulator row, down a via at the package's front edge
    for (const [gx, gz] of NVL_GPU.filter(([gx]) => Math.sign(gx) === s)) {
      const a = Math.sign(gx - cx) * 0.12, b = c2cSide(gx) * 0.24;
      L.buses.push({ id: `C2C ${side} to ${gx}`, pts: [[cx + a, cz - 0.25], [cx + a, -2.24], [gx + b, -2.32], [gx + b, -2.51], [gx + b, gz + 0.3]], pairs: 8, layers: ['in', 'top', 'top', 'in'] });
    }
  });
  NVL_GPU.forEach(([gx, gz], i) => {
    const g = `GPU ${i + 1}`, skip = c2cSide(gx) > 0 ? 5 : 1;
    L.pkgs.push({ x: gx, z: gz, w: PKG.substrate.w, d: PKG.substrate.d, ref: `U${3 + i}`, fan: 1, m: 0.005 });
    // the regulator row across the package's front edge (tray.js): inductors, power stages toward the package, the controller
    for (let k = 0; k < 7; k++) {
      if (k === skip) continue;
      const x = gx - 0.36 + k * 0.12, z = gz + 0.62;
      L.vrms.push({ x, z, w: 0.1, d: 0.09 });
      part(L, `${g} power stage`, x, z - 0.085, 0.06, 0.05, { land: true });
    }
    part(L, `${g} controller`, gx - c2cSide(gx) * 0.42, gz + 0.62, 0.08, 0.08, { land: true });
    for (const gg of [0.03, 0.05]) for (const sx of [-1, 1]) smdRowPart(L, [gx + sx * (PKG.substrate.w / 2 + gg), gz - 0.38], [gx + sx * (PKG.substrate.w / 2 + gg), gz + 0.38], false, `${g} decoupling`);
    // NVLink: out of the rear edge on an inner layer, a via just outside the package, then straight back on top into the
    // connector behind it at the board's rear edge
    L.buses.push({ id: `NVLink ${g}`, pts: [[gx, gz - 0.3], [gx, gz - 0.5], [gx, -3.6]], pairs: 8, layers: ['in', 'top'] });
    L.conns.push({ x: gx, z: -3.64, w: 0.16, d: 0.05, ref: `J${20 + i}` });
    // cold-plate mounting holes behind the package, either side of the NVLink run
    for (const sx of [-1, 1]) L.holes.push([gx + sx * 0.3, -3.5, 0.018]);
  });
  // NICs: two to a mezzanine ahead of each Grace (nvl-tray-layout.js NVL_MEZZ), each one's host PCIe from Grace's front edge to
  // the mezzanine's rear edge, where it dives under it to the chip's Mirror Mezz connector. The connectors stand under the
  // mezzanine, hidden from above, so the painted board ends each bus at the mezzanine (a terminal: 'mezz' below).
  for (const bx of NVL_BOARD_X) L.boards.push({ x: bx, z: (NVL_MEZZ.z0 + NVL_MEZZ.z1) / 2, w: NVL_MEZZ.w, d: NVL_MEZZ.z1 - NVL_MEZZ.z0, module: true, mezz: true });
  NVL_NIC.forEach(([nx], i) => {
    const l = NVL_NIC_LINK[i], cz = NVL_CPU[0][1];
    L.buses.push({ id: `PCIe NIC ${i + 1}`, pts: [[l.escapeX, cz + 0.25], [l.escapeX, l.viaZ], [l.connX, l.endZ]], pairs: 8, layers: ['in', 'top'] });
  });
  // the PCIe cable receptacles in each board's inner strip (nvl-tray-layout.js boardPcie: MCIO 8X, and GB200's SlimSAS x8)
  for (const b of NVL_FRONT[accel].boardPcie) part(L, `${b.kind === 'slimsas8' ? 'SlimSAS x8' : 'MCIO 8X'} receptacle (${b.use})`, b.x, b.z, MCIO.v8.w, MCIO.v8.d);
  // 12 V: the RapidLock lugs at each board's front edge, a pour under them (the plane runs on inner layers to the regulators)
  for (const bx of NVL_BOARD_X) {
    for (const dx of [-0.12, 0.12]) part(L, '12 V lug', bx + dx, NVL_PDB.lugZ, 0.1, 0.08);
    L.pours.push({ x: bx, z: NVL_PDB.lugZ, w: 0.5, d: 0.08 });
  }
  for (const sx of [-1, 1]) {
    for (const z of [-3.55, -2.2, -1.45]) L.holes.push([sx * 1.95, z, 0.02]);            // edge holes on the outboard edges
    for (const z of [-2.2, -1.9, -1.6, -1.3, -1.0]) L.tps.push([sx * 0.14, z, sx]);
  }
  // the cable connectors at each board's front edge, beside the 12 V lugs (nvl-tray-layout.js edgeConn): the BMC's and the
  // BlueField-3 hosts'
  const EC = NVL_FRONT[accel].edgeConn;
  EC.x.forEach((x, i) => part(L, `${EC.role[i]} cable connector`, x, EC.z, 0.1, 0.05));
  // the front half (nvl-tray-layout.js NVL_FRONT, NVL_BMC; NVIDIA's top views): each I/O module's cage board under its OSFP
  // cages, the tray BMC board beside the PDB, the console board
  const F = NVL_FRONT[accel], CB = F.cageBoard;
  for (const bx of F.bays) {
    L.boards.push({ x: bx, z: (CB.z0 + CB.z1) / 2, w: CB.w, d: CB.z1 - CB.z0 });
    for (const sx of [-1, 1]) for (const z of [CB.z0 + 0.27, CB.z1 - 0.05]) L.holes.push([bx + sx * (CB.w / 2 - 0.04), z, 0.014]);
  }
  // GB200's small board at the rear of each I/O module (gb_tray_compute.py module_board): two connectors on its rear edge, one along its
  // front, three packages between them
  if (accel === 'gb200') for (const bx of F.bays) {
    const x0 = bx - 0.475, x1 = bx + 0.335, z0 = 1.055, z1 = 1.525;
    L.boards.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });
    for (const c of [x0 + 0.235, x0 + 0.525]) part(L, 'module board connector', c, z0 + 0.08, 0.25, 0.17);
    part(L, 'module board front connector', (x0 + 0.2 + x1 - 0.15) / 2, z1 - 0.047, x1 - x0 - 0.35, 0.03);
    [[x1 - 0.265, z0 + 0.3, 0.075], [x0 + 0.29, z0 + 0.31, 0.055], [x1 - 0.3, z0 + 0.42, 0.035]].forEach(([x, z, w], i) => L.pkgs.push({ x, z, w, d: w, ref: `U${80 + i}`, fan: 1, m: 0.006 }));
    for (const x of [x0 + 0.045, x1 - 0.045]) for (const z of [z0 + 0.07, z1 - 0.055]) L.holes.push([x, z, 0.014]);
  }
  // each BlueField-3 card over its bay's cage board (painted over it: the card is the upper deck), its chip under the sink
  // and its two standoffs
  for (const x of F.dpuX) {
    const DC = F.dpuCard, K = F.dpuSink;
    L.boards.push({ x, z: (DC.z0 + DC.z1) / 2, w: DC.w, d: DC.z1 - DC.z0 });
    L.pkgs.push({ x: x + K.dx, z: K.z, w: 0.36, d: 0.36, ref: 'U90', fan: 0, m: 0.01 });
    // its right-angle MCIO receptacles on the card's rear edge: the drives' 4X (GB200: two drives on each BlueField-3) and the
    // host link's two 8X
    for (const st of F.storage.filter(st => st.to === 'dpu' && F.dpuX[st.index] === x)) part(L, 'drive MCIO 4X receptacle', st.land[0], st.land[1], MCIO.ra4.w, MCIO.ra4.d);
    for (const h of F.dpuHost.filter(h => Math.sign(h.card[0][0]) === Math.sign(x))) for (const [hx, hz] of h.card) part(L, 'host MCIO 8X receptacle', hx, hz, MCIO.ra8.w, MCIO.ra8.d);
    for (const sx of [-1, 1]) L.holes.push([x + sx * 0.5, DC.z0 + 0.5, 0.012]);
  }
  const BM = NVL_BMC;
  L.boards.push({ x: BM.x, z: BM.z, w: BM.w, d: BM.d });
  part(L, 'BMC module slot', BM.x + 0.07, BM.z, 0.035, BM.d - 0.2);
  part(L, 'BMC SoC', BM.x - 0.06, BM.z - 0.25, 0.1, 0.1, { land: true });
  part(L, 'BMC memory', BM.x - 0.06, BM.z - 0.08, 0.06, 0.1, { land: true });
  for (const [x, z] of [[BM.x + 0.08, BM.z - BM.d / 2 + 0.06], [BM.x - 0.07, BM.z + BM.d / 2 - 0.06]]) part(L, 'BMC cable header', x, z, 0.09, 0.06);
  L.boards.push({ x: F.auxBoard.x, z: F.auxBoard.z, w: F.auxBoard.w, d: F.auxBoard.d });
  part(L, 'aux board connector', F.auxBoard.x - 0.04, F.auxBoard.z - 0.1, 0.08, 0.14);
  L.boards.push({ x: 0.65, z: NVL_ZF - 0.45, w: 0.3, d: 0.8 });
  return L;
}
// DGX H100 (dgx-h100-layout.js DGX): two decks overlap in plan, the GPU tray's HGX baseboard over the motherboard tray. The
// atlas is twice as wide for this generation: the GPU deck paints at its own x, the motherboard deck 4.4 units to the
// right (H100_DECK2), and applyPcb sends each board mesh to its deck by height. Every position comes from the record the model
// and the level's routes read, so copper, parts and light share one channel (12/26/2026).
export const H100_DECK2 = 4.4, H100_DECK_Y = 1.4;
function h100Layout() {
  const L = base(), X = x => x + H100_DECK2, { gpuX, gpuZ, swX, swZ, sxm, connX, gpuPwrX, sigX, ibcs, nvlGapX, hgxPcie, ZM } = DGX, edge = ZM - 0.19;   // edge: the boards' front connectors
  // ---- GPU deck: HGX baseboard ----
  L.boards.push({ x: 0, z: -0.33, w: 4.19, d: 5.46 });
  gpuZ.forEach((z, r) => gpuX.forEach((x, c) => L.pkgs.push({ x, z, w: sxm.w, d: sxm.d, ref: `SXM${r * 4 + c + 1}`, fan: 0, m: 0.002 })));
  swX.forEach((x, i) => {
    L.pkgs.push({ x, z: swZ, w: 0.42, d: 0.42, ref: `U${60 + i}`, fan: 2, m: 0.005 });
    for (const g of [0.04, 0.058]) smdFramePart(L, x, swZ, 0.42, 0.42, g, `NVSwitch ${i + 1} decoupling`);
  });
  // power entry, conversion and point of load in straight lines: 54 V connectors in the outer strips and the center,
  // their straps and converters straight behind, beside the regulator rows they feed; PCIe channels stay clear of them
  for (const [x, z, w] of ibcs) part(L, '54 V converter', x, z, w, 0.36);
  gpuPwrX.forEach((x, i) => { L.pours.push({ x, z: (DGX.strapZ[0] + DGX.strapZ[1]) / 2, w: x ? 0.34 : 0.4, d: 0.9 }); L.conns.push({ x, z: edge, w: x ? 0.2 : 0.28, d: 0.06, ref: `J${10 + i}` }); });
  sigX.forEach((x, i) => L.conns.push({ x, z: edge, w: 0.18, d: 0.06, ref: `J${13 + i}` }));
  L.pkgs.push({ x: hgxPcie[0], z: hgxPcie[1], w: 0.3, d: 0.3, ref: 'U70', fan: 1, m: 0.01 });
  connX.forEach((x, i) => L.conns.push({ x, z: edge, w: 0.4, d: 0.06, ref: `J${1 + i}` }));
  // NVLink: each rear-row module straight back into its NVSwitch; each front-row module out its rear edge, down the
  // channel beside its column (the modules' footprints are connectors: nothing routes under them) and into its switch's
  // side. A bus dives to an inner layer to pass the switches' decoupling rows.
  const vertical = [], rear = gpuZ[1] - sxm.d / 2, back = gpuZ[0] - sxm.d / 2;
  gpuX.forEach((x, c) => {
    const gx = nvlGapX[c], s = Math.sign(gx - x), bx = x - s * 0.1, side = swX[c] + s * 0.21, inner = c === 1 || c === 2;
    L.buses.push({ id: `NVLink SXM${5 + c}`, pts: [[bx, rear + 0.08], [bx, rear - 0.09], [bx, swZ + 0.16]], pairs: 12, layers: ['top', 'in'] }); vertical.push([bx, 0.07]);
    L.buses.push({ id: `NVLink SXM${1 + c}`, pts: [[x + s * 0.17, back + 0.08], [x + s * 0.17, back - 0.12], [gx, back - 0.12], [gx, swZ], [side + s * 0.12, swZ], [side - s * 0.1, swZ]], pairs: inner ? 3 : 6, layers: ['top', 'top', 'top', 'top', 'in'] }); vertical.push([gx, 0.04]);
    // PCIe straight forward from each front-row module to the connector in front of its column, one layer, no via;
    // the rear-row module's lanes run under the front module on an inner layer and join it at the connector
    L.buses.push({ id: `PCIe SXM${1 + c}`, pts: [[x, gpuZ[0] + sxm.d / 2 - 0.08], [x, edge - 0.035]], pairs: 8 });
  });
  for (const sx of [-1, 1]) for (const z of [-2.95, -1.6, 0.35, 1.3]) L.holes.push([sx * 2.03, z, 0.022]);
  for (const x of [-0.84, 0, 0.84]) L.holes.push([x, -2.98, 0.03]);
  for (let i = 0; i < 25; i++) { const x = -1.8 + i * 0.15; if (vertical.every(([vx, hw]) => Math.abs(x - vx) > hw + 0.04)) L.tps.push([x, rear - 0.045]); }
  // ---- motherboard deck (x + H100_DECK2): motherboard, interposer, then the upper boards ----
  const { cpuX, cpuZ, bankX, modX, modZ, modW, modD, cxDX, cageX, pcieX, pcieZ, mbPcieX, mbPwrX, nvmeX, riserX, cardZ, cardD, mbPwrRunX } = DGX;
  L.boards.push({ x: X(0), z: -2.13, w: 4.19, d: 4.54 }, { x: X(0), z: 1.2775, w: 4.19, d: 2.235 });
  cpuX.forEach((x, k) => {
    const s = Math.sign(x), lane = s * (Math.abs(x) - DGX.cpuPcieDX), run = s * DGX.storRunX, sw = pcieX[k];
    L.pkgs.push({ x: X(x), z: cpuZ, w: 0.67, d: 0.96, ref: `CPU${k}`, fan: 1, m: 0.01 });
    // memory channels to the slot banks either side, on an inner layer
    for (const d of [-1, 1]) L.buses.push({ id: `DDR5 CPU${k} ${d}`, pts: [[X(x + d * 0.3), cpuZ], [X(x + d * 0.48), cpuZ]], pairs: 16, pitch: 0.012, layer: 'in' });
    // PCIe straight forward to the interposer connector, and to this side's PCIe switch; the regulator row takes the
    // rest of the CPU's front edge, fed by a pour straight back from the power connector (point of load)
    L.buses.push({ id: `PCIe CPU${k} to modules`, pts: [[X(lane), cpuZ + 0.4], [X(lane), cpuZ + 0.56], [X(lane), 0.08]], pairs: 6, layers: ['in', 'top'] });
    L.conns.push({ x: X(s * 1.025), z: 0.08, w: 0.51, d: 0.1, ref: `J${40 + k}` }, { x: X(s * 1.658), z: 0.08, w: 0.4, d: 0.1, ref: `J${42 + k}` });
    L.buses.push({ id: `PCIe CPU${k} to switch`, pts: [[X(s * (Math.abs(x) - DGX.cpuSwDX)), cpuZ + 0.4], [X(s * (Math.abs(x) - DGX.cpuSwDX)), pcieZ], [X(sw), pcieZ]], pairs: 3, layers: ['top', 'in'] });
    for (let i = 0; i < 5; i++) L.vrms.push({ x: X(x + s * (DGX.cpuVrmX[0] + i * 0.09)), z: cpuZ + DGX.cpuVrmDZ, w: 0.07, d: 0.07 });
    L.pours.push({ x: X(s * mbPwrRunX), z: -0.37, w: 0.06, d: 0.74 });
    // switch to the storage NIC: out the switch's rear, back between the inner bank and the CPU, along behind the memory to the riser
    L.buses.push({ id: `PCIe switch ${k} to riser`, pts: [[X(sw), pcieZ], [X(sw), -0.42], [X(run), -0.42], [X(run), -2.31], [X(riserX[k]), -2.31], [X(riserX[k]), -2.54]], pairs: 3, layers: ['in', 'top', 'top', 'top', 'top'] });
    L.conns.push({ x: X(riserX[k]), z: cardZ + 0.52, w: 0.06, d: 0.84, ref: '' });
    L.pkgs.push({ x: X(sw), z: pcieZ, w: 0.3, d: 0.3, ref: 'U', fan: 1, m: 0.01 }); smdFramePart(L, X(sw), pcieZ, 0.3, 0.3, 0.03, `PCIe switch ${sw} bypass`);
  });
  bankX.forEach((bx, i) => part(L, `DIMM slots ${i + 1}`, X(bx), cpuZ, 0.58, 1.46, { layer: 'all', term: true }));
  modX.forEach((mx, m) => {
    const s = Math.sign(mx), lane = s * (Math.abs(cpuX[m]) - DGX.cpuPcieDX), nx = nvmeX[m];
    // CPU to its network module, straight through the interposer connector to the module's rear edge
    L.conns.push({ x: X(s * 1.025), z: 0.215, w: 0.51, d: 0.1, ref: `J${20 + m}` }, { x: X(s * 1.658), z: 0.215, w: 0.4, d: 0.1, ref: `J${28 + m}` });
    L.buses.push({ id: `PCIe module ${m}`, pts: [[X(lane), 0.22], [X(lane), modZ - 0.36]], pairs: 5 });
    for (const dx of [-0.36, 0.36]) for (const dz of [-0.36, 0.36]) L.conns.push({ x: X(mx + dx), z: modZ + dz, w: 0.5, d: 0.1, ref: dx < 0 ? `J${22 + m + (dz > 0 ? 40 : 0)}` : '' });
    // drives: straight back down the center channel from their midplane connector, through the connector to the switch behind it
    L.buses.push({ id: `NVMe ${m}`, pts: [[X(nx), edge - 0.035], [X(nx), 0.36], [X(s * 0.4), 0.36], [X(s * 0.4), 0.22]], pairs: 6 });
    L.conns.push({ x: X(s * 0.4), z: 0.215, w: 0.2, d: 0.1, ref: `J${24 + m}` }, { x: X(s * 0.4), z: 0.105, w: 0.2, d: 0.05, ref: `J${26 + m}` });
    L.buses.push({ id: `NVMe ${m} b`, pts: [[X(s * 0.4), 0.085], [X(s * 0.4), pcieZ + 0.08]], pairs: 6, layer: 'in' });
    // 54 V: the outer strip from the power connector, across behind the module, then straight back to the CPU regulators
    L.pours.push({ x: X(s * 1.9), z: 1.36, w: 0.1, d: 1.95 }, { x: X(s * 1.5), z: 0.4, w: 0.9, d: 0.1 });
  });
  // GPU PCIe: from each midplane connector straight back to the pair of ConnectX-7s in line with it
  mbPcieX.forEach((x, i) => { L.conns.push({ x: X(x), z: edge, w: 0.36, d: 0.06, ref: `J${30 + i}` }); L.buses.push({ id: `GPU PCIe ${x}`, pts: [[X(x), edge - 0.035], [X(x), modZ + 0.36]], pairs: 8 }); });
  mbPwrX.forEach((x, i) => L.conns.push({ x: X(x), z: edge, w: 0.18, d: 0.06, ref: `J${34 + i}` }));
  nvmeX.forEach((x, i) => L.conns.push({ x: X(x), z: edge, w: 0.2, d: 0.06, ref: `J${36 + i}` }));
  for (const sx of [-1, 1]) for (const z of [-4.2, -2.62, 0.86, 1.93]) L.holes.push([X(sx * 2.03), z, 0.02]);
  L.holes.push([X(-0.05), -0.3, 0.02], [X(0), 1.15, 0.02]);
  // the rear: the cage board's cable connectors to its four cages
  L.boards.push({ x: X(0), z: -3.79, w: 1.11, d: 1.26 });
  cageX.forEach(x => { L.conns.push({ x: X(x), z: -3.26, w: 0.16, d: 0.06, ref: '' }); L.buses.push({ id: `cage ${x}`, pts: [[X(x), -3.27], [X(x), -4.3]], pairs: 6 }); });
  for (const sx of [-1, 1]) for (const z of [-4.25, -3.24]) L.holes.push([X(sx * 0.515), z, 0.014]);
  // network module boards (upper) with their four ConnectX-7 and the rear-edge DensiLink connectors
  modX.forEach(mx => {
    L.boards.push({ x: X(mx), z: modZ, w: modW, d: modD });
    for (const dx of cxDX) L.pkgs.push({ x: X(mx + dx), z: modZ, w: 0.25, d: 0.25, ref: '', fan: 1, m: 0.01, hidden: true });
  });
  for (const x of mbPcieX) L.conns.push({ x: X(x), z: modZ - modD / 2 + 0.02, w: 0.2, d: 0.03, ref: '' });
  // riser cards (upper): slots 2 and 4 left, 1 and 3 right
  riserX.forEach((x, q) => L.boards.push({ x: X(q ? 1.555 : -1.315), z: cardZ, w: q ? 0.62 : 1.04, d: cardD }));
  return L;
}
function rubinLayout() {
  // Vera Rubin (rubin-tray-layout.js, from the shared tray model): a superchip board each side of the busbar, a ConnectX-9 board
  // in each front bay, the BlueField-4's between them and the power board ahead of the manifold. Buses follow the routes the
  // level draws (rubin-tray-data.js flows), so the copper and the light over it share one channel.
  const L = base(), PKG = trayPackage('rubin'), F = T.flows;
  const gp = RUBIN_GPU, cp = RUBIN_CPU;
  for (const b of T.boards) L.boards.push({ x: b.x, z: b.z, w: b.w, d: b.d });
  // regulator rows as the model builds them: inductors, power stages toward the package. Slots are left open as routing
  // channels (design rules: nothing under a regulator), mirrored left to right: each GPU's rear row opens on its centerline
  // for NVLink, its front row on the side facing its CPU for C2C; each CPU's rows open 0.12 either side of its centerline
  // for C2C (rear) and PCIe (front).
  const vrmRow = (x0, z, n, inward, id, skip = []) => { for (let k = 0; k < n; k++) { if (skip.includes(k)) continue; L.vrms.push({ x: x0 + k * 0.12, z, w: 0.1, d: 0.09 }); part(L, `${id} power stage`, x0 + k * 0.12, z + inward * 0.078, 0.06, 0.05, { land: true }); } };
  const c2cSide = x => (Math.abs(x) > 1 ? -Math.sign(x) : Math.sign(x));
  const flat = (id, from = 0, to = Infinity) => F[id].pts.map(p => [p[0], p[2]]).slice(from, to);
  gp.forEach(([x, z], i) => {
    L.pkgs.push({ x, z, w: PKG.substrate.w, d: PKG.substrate.d, ref: `U${i + 1}`, fan: 1, m: 0.005 });
    vrmRow(x - 0.36, z - 0.60, 7, 1, `GPU ${i + 1}`, [3]); vrmRow(x - 0.36, z + 0.60, 7, -1, `GPU ${i + 1}`, [c2cSide(x) > 0 ? 5 : 1]);
    // NVLink: out of the rear edge on an inner layer, a via just outside the package, then straight back on the top layer
    // through the channel in the rear row to the connector directly behind the GPU
    L.buses.push({ id: `NVLink GPU${i + 1}`, pts: [[x, z - 0.3], [x, z - PKG.substrate.d / 2 - 0.077], [x, -3.449]], pairs: 8, layers: ['in', 'top'] });
    L.conns.push({ x, z: -3.49, w: 0.1, d: 0.02, ref: '' });
  });
  cp.forEach(([x, z], i) => {
    L.pkgs.push({ x, z, w: 0.75, d: 0.77, ref: `U${10 + i}`, fan: 1, m: 0.005 });
    vrmRow(x - 0.24, z - 0.47, 5, 1, `CPU ${i + 1}`, [1, 3]); vrmRow(x - 0.24, z + 0.47, 5, -1, `CPU ${i + 1}`, [1, 3]);
    // its eight SOCAMM modules, four either side (rubin-tray-layout.js RUBIN_SOCAMM): connectors, so nothing routes under them
    for (const m of RUBIN_SOCAMM_AT.filter(m => m.cpu === i)) L.boards.push({ x: m.x, z, w: RUBIN_SOCAMM.w, d: RUBIN_SOCAMM.len, module: true });
    // C2C to its two GPUs: out of the rear edge 0.12 toward the GPU, one diagonal, in at the GPU's front-row gap
    for (const [gx, gz] of gp.filter(([gx]) => Math.sign(gx) === Math.sign(x))) {
      const a = Math.sign(gx - x) * 0.12, b = -Math.sign(gx - x) * 0.24;
      L.buses.push({ id: `C2C CPU${i + 1} to ${gx}`, pts: [[x + a, z - 0.33], [x + a, z - 0.459], [x + a, z - 0.54], [gx + b, gz + 0.68], [gx + b, gz + 0.567], [gx + b, gz + 0.25]], pairs: 8, layers: ['in', 'top', 'top', 'top', 'in'] });
    }
  });
  // PCIe forward: out of Vera's front edge 0.12 either side, through the front row's gaps, one jog to its midplane connector
  // (which stands just past the board's front edge)
  for (const id of Object.keys(F).filter(k => /^PCIe /.test(k))) {
    const [a, , , d, e] = flat(id), v = +/Vera (\d)/.exec(id)[1] - 1;
    L.buses.push({ id, pts: [[a[0], cp[v][1] + 0.33], [a[0], cp[v][1] + 0.459], d, [e[0], -0.44]], pairs: 8, layers: ['in', 'top', 'top'] });
    L.conns.push({ x: e[0], z: -0.41, w: 0.2, d: 0.04, ref: '' });
  }
  for (const [x, z] of RUBIN_CX9) L.pkgs.push({ x, z, w: T.cx9Size, d: T.cx9Size, ref: '', fan: 0, m: 0.008 });
  L.pkgs.push({ x: RUBIN_DPU[0], z: RUBIN_DPU[1], w: T.dpuSize, d: T.dpuSize, ref: 'U20', fan: 3 });
  for (const [x, z] of RUBIN_NIC) for (const zz of [1.62, 2.60]) for (let k = 0; k < 9; k++) if (k !== 4) part(L, 'bay supply', x - 0.42 + k * 0.105, zz, 0.08, 0.08);
  for (const [x, z] of T.ibc) part(L, 'bus converter', x, z, 0.66, 0.48);
  for (const sx of [-1, 1]) for (const z of [-3.47, -2.05, -0.48]) for (const dx of [-0.93, 0.93]) L.holes.push([sx * 1.09 + dx, z, 0.02]);
  return L;
}
function base() { return { boards: [], pkgs: [], vrms: [], pours: [], buses: [], holes: [], tps: [], conns: [], parts: [] }; }
export function pcbLayout(accel) { return accel === 'h100' ? h100Layout() : accel === 'rubin' ? rubinLayout() : nvlLayout(accel); }

// ---------- plan: the layout as design-rule objects, plus the procedural fill ----------
// The painter draws exactly the plan and pcb-check.js checks exactly the plan, so the two cannot drift.
export const PCB_GAP = 0.0064;                        // clearance: 3 px of the 2048 px tray atlas
const PAIR = 0.0105, INNER = 0.0032, THERMAL_R = 0.004;           // thermal via: 0.0032 drill, tented ring 1.25x                  // differential-pair pitch and the gap inside a pair
const pkgOutline = p => [p.w / 2 + (p.m ?? 0.03) + (p.fan || 0) * 0.0125, p.d / 2 + (p.m ?? 0.03) + (p.fan || 0) * 0.0125];
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
const busLayers = b => b.layers || b.pts.slice(1).map(() => b.layer || 'top');
const busWidth = b => b.pairs * (b.pitch ?? PAIR);

export function pcbPlan(accel, lod = 'tray') {
  const L = pcbLayout(accel), rack = lod === 'rack', rnd = rng(accel.length * 7919 + (rack ? 3 : 0) + 101);
  const obstacles = [];
  L.pkgs.forEach((p, i) => { const [ow, od] = pkgOutline(p); obstacles.push({ id: p.ref || `pkg${i}`, kind: 'package', x: p.x, z: p.z, w: ow * 2 + 0.0044, d: od * 2 + 0.0044, layer: 'all', term: true, pad: true }); });
  L.vrms.forEach((v, i) => obstacles.push({ id: `L${i + 1}`, kind: 'VRM pad', x: v.x, z: v.z, w: v.w + 0.014, d: v.d + 0.014, layer: 'top', pad: true }));
  L.conns.forEach((c, i) => obstacles.push({ id: c.ref || `conn${i}`, kind: 'connector', x: c.x, z: c.z, w: c.w + 0.022, d: c.d + 0.022, layer: 'all', term: true, pad: true }));
  L.tps.forEach(([x, z], i) => obstacles.push({ id: `TP${i + 1}`, kind: 'test point', x, z, r: 0.008, layer: 'top', pad: true }));
  L.holes.forEach(([x, z, r], i) => obstacles.push({ id: `H${i + 1} (${x.toFixed(2)}, ${z.toFixed(2)})`, kind: 'hole', x, z, r: r * 2.1, layer: 'all' }));
  L.pours.forEach((p, i) => obstacles.push({ id: `pour${i}`, kind: 'pour', x: p.x, z: p.z, w: p.w, d: p.d, layer: 'top' }));
  L.boards.filter(b => b.module).forEach((b, i) => obstacles.push({ id: `M${i + 1}`, kind: 'module', x: b.x, z: b.z, w: b.w, d: b.d, layer: 'all', pad: true, term: !!b.mezz }));
  L.parts.forEach((p, i) => obstacles.push({ id: p.id || `part${i}`, kind: p.kind || 'part', x: p.x, z: p.z, w: p.w, d: p.d, layer: p.layer || 'top', term: !!p.term, pad: true, model: true }));
  const buses = L.buses.map((b, i) => ({ ...b, id: b.id || `bus ${i}`, layers: busLayers(b), hw: (busWidth(b) + 0.006) / 2 }));
  // thermal vias through each pour, a through-hole each, so none lands on an inner-layer run passing under the pour
  const inner = buses.flatMap(b => segsOf(b).filter(sg => sg[2] !== 'top').map(sg => [sg[0], sg[1], b.hw]));
  const pours = L.pours.map(p => {
    const pitch = rack ? 0.045 : 0.02, vias = [];
    for (let x = p.x - p.w / 2 + pitch / 2; x < p.x + p.w / 2; x += pitch) for (let z = p.z - p.d / 2 + pitch / 2; z < p.z + p.d / 2; z += pitch)
      if (rnd() < 0.55 && inner.every(([a, c, hw]) => pointSeg([x, z], a, c) >= hw + PCB_GAP + THERMAL_R)) vias.push([x, z]);
    return { ...p, vias };
  });
  // fill: short routed groups, via fields and small parts in what is left of each board, never closer than the gap
  const fill = { obstacles: [], buses: [] }, CL = new Clearance(PCB_GAP);
  for (const o of obstacles) CL.addObstacle(o);
  for (const b of buses) CL.addBus(b);
  const inBoard = (x0, z0, x1, z1) => L.boards.some(b => !b.module && x0 > b.x - b.w / 2 + 0.03 && x1 < b.x + b.w / 2 - 0.03 && z0 > b.z - b.d / 2 + 0.03 && z1 < b.z + b.d / 2 - 0.03);
  const boardOf = (x, z) => L.boards.filter(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2).at(-1);
  for (const b of L.boards) {
    if (b.module) continue;
    const n = Math.round(b.w * b.d * (rack ? 60 : 150));
    for (let k = 0; k < n; k++) {
      const x = b.x + (rnd() - 0.5) * (b.w - 0.12), z = b.z + (rnd() - 0.5) * (b.d - 0.12), kind = rnd();
      if (boardOf(x, z) !== b) continue;                                          // under an upper-deck board
      if (kind < 0.45) {                                                           // a short bus with a 45-degree jog
        const len = 0.08 + rnd() * 0.25, horiz = rnd() < 0.5, jog = (rnd() - 0.5) * 0.12, pairs = 2 + Math.floor(rnd() * 5);
        const pts = horiz ? [[x, z], [x + len * 0.5, z], [x + len * 0.5 + Math.abs(jog), z + jog], [x + len + Math.abs(jog), z + jog]]
          : [[x, z], [x, z + len * 0.5], [x + jog, z + len * 0.5 + Math.abs(jog)], [x + jog, z + len + Math.abs(jog)]];
        const fb = { id: `fill bus ${fill.buses.length}`, pts, pairs, horiz, layers: ['top', 'top', 'top'], hw: pairs * PAIR / 2 + 0.004, fill: true };
        const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
        if (!inBoard(Math.min(...xs) - fb.hw, Math.min(...zs) - fb.hw, Math.max(...xs) + fb.hw, Math.max(...zs) + fb.hw) || CL.busFaults(fb).length) continue;
        CL.addBus(fb); fill.buses.push(fb);
      } else if (kind < 0.7) {                                                     // a via field
        const w = 0.04 + rnd() * 0.08, d = 0.04 + rnd() * 0.08, seed = Math.floor(rnd() * 1e9);
        const o = { id: `via field ${fill.obstacles.length}`, kind: 'via field', x, z, w: w + 0.008, d: d + 0.008, fw: w, fd: d, seed, layer: 'all' };
        if (!inBoard(x - o.w / 2, z - o.d / 2, x + o.w / 2, z + o.d / 2) || CL.obstacleFaults(o).length) continue;
        CL.addObstacle(o); fill.obstacles.push(o);
      } else if (!rack) {                                                          // a small part footprint: pads, outline, designator
        const w = 0.03 + rnd() * 0.05, d = 0.03 + rnd() * 0.05, pins = 3 + Math.floor(rnd() * 5), ref = `${'RCUQ'[Math.floor(rnd() * 4)]}${100 + Math.floor(rnd() * 800)}`;
        const tw = Math.max(w, ref.length * 0.011 * 0.62) + 0.004;                 // the outline and its designator above
        const o = { id: ref, kind: 'small part', x: x - w / 2 + tw / 2 - 0.002, z: z - 0.011, w: tw, d: d + 0.026, px: x, pz: z, pw: w, pd: d, pins, layer: 'top', pad: true };
        if (!inBoard(o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2) || CL.obstacleFaults(o).length) continue;
        CL.addObstacle(o); fill.obstacles.push(o);
      }
    }
  }
  return { accel, lod, L, boards: L.boards.filter(b => !b.module), obstacles, buses, pours, fill };
}

// ---------- painter ----------
const cache = new Map();
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

export function paintPcb(accel, { W = 2048, lod = 'tray' } = {}) {
  const key = `${accel}|${W}|${lod}`;
  if (cache.has(key)) return cache.get(key);
  const SPAN = spanOf(accel), H = Math.round(W * 2 * SPAN0.w / SPAN.w), col = makeCanvas(W, H), surf = makeCanvas(W / 2, H / 2);
  const layers = [[col.getContext('2d'), W / SPAN.w, 'c'], [surf.getContext('2d'), W / 2 / SPAN.w, 's']];
  const sz = H / SPAN.d / (W / SPAN.w);            // z stretch relative to x (≈1)
  const each = (cs, ss, fn) => { for (const [g, k, t] of layers) { g.setTransform(k, 0, 0, k * sz, -SPAN.x0 * k, -SPAN.z0 * k * sz); fn(g, t === 'c' ? cs : ss, t); } };
  const rect = (x, z, w, d, cs, ss) => each(cs, ss, (g, st) => { g.fillStyle = st; g.fillRect(x - w / 2, z - d / 2, w, d); });
  const stroke = (pts, width, cs, ss, cap = 'round') => each(cs, ss, (g, st) => { g.strokeStyle = st; g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = cap; g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); });
  const disc = (x, z, r, cs, ss) => each(cs, ss, (g, st) => { g.fillStyle = st; g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill(); });
  const rack = lod === 'rack', rnd = rng(accel.length * 7919 + (rack ? 3 : 0));
  if (rack) C.silk = '#9fb0a2';                                 // at rack distance a full-white silk line reads as a glare stripe
  else C.silk = '#dfe6dc';
  const plan = pcbPlan(accel, lod), L = plan.L;
  const px = SPAN.w / W;                            // one color pixel in tray units
  const text = (x, z, str, h) => {                  // silkscreen text, in color and surface
    if (rack || !str) return;
    for (const [g, k, t] of layers) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = t === 'c' ? C.silk : S.silk; g.font = `600 ${Math.max(4, h * k)}px monospace`; g.textBaseline = 'middle';
      g.fillText(str, (x - SPAN.x0) * k, (z - SPAN.z0) * k * sz);
    }
  };

  // background outside boards (never seen) and each board, in order (upper decks paint last)
  rect(SPAN.x0 + SPAN.w / 2, SPAN.z0 + SPAN.d / 2, SPAN.w, SPAN.d, C.mask, S.mask);
  for (const b of L.boards) {
    rect(b.x, b.z, b.w, b.d, C.lam, S.lam);                                   // exposed laminate at the chamfered edge
    const e = Math.max(px * 2.2, 0.0035);
    rect(b.x, b.z, b.w - 2 * e, b.d - 2 * e, C.mask, S.mask);
    // faint mask thickness variation
    if (!rack) for (let k = 0; k < b.w * b.d * 40; k++) { const x = b.x + (rnd() - 0.5) * b.w, z = b.z + (rnd() - 0.5) * b.d, r = 0.02 + rnd() * 0.06; disc(x, z, r, rnd() < 0.5 ? 'rgba(20,78,58,0.10)' : 'rgba(4,30,22,0.12)', 'rgba(0,120,0,0)'); }
    // edge stitching vias, 1.5 mm pitch, 1.2 mm in from the edge
    const st = rack ? 0.05 : 0.016, inset = e + 0.012;
    for (const s of [-1, 1]) {
      for (let x = b.x - b.w / 2 + inset; x < b.x + b.w / 2 - inset; x += st) { via(x, b.z + s * (b.d / 2 - inset), 0.0035, true); }
      for (let z = b.z - b.d / 2 + inset; z < b.z + b.d / 2 - inset; z += st) { via(b.x + s * (b.w / 2 - inset), z, 0.0035, true); }
    }
    // silkscreen board outline corners (fab marks)
    for (const sx of [-1, 1]) for (const sz2 of [-1, 1]) {
      const cx = b.x + sx * (b.w / 2 - inset - 0.012), cz = b.z + sz2 * (b.d / 2 - inset - 0.012);
      stroke([[cx - sx * 0.05, cz], [cx, cz], [cx, cz - sz2 * 0.05]], rack ? 0.006 : 0.0025, C.silk, S.silk);
    }
    if (b.module) text(b.x - b.w * 0.3, b.z - b.d * 0.42, 'M1', 0.018);
  }
  function via(x, z, r, tented) {
    if (tented) { disc(x, z, r * 1.25, C.tented, S.tented); if (!rack) disc(x, z, r * 0.45, C.clear, S.pour); }
    else { disc(x, z, r * 1.3, C.viaRing, S.metal); disc(x, z, r * 0.55, C.hole, S.hole); }
  }
  // routed buses: differential pairs; top-layer runs in a clearance channel, inner-layer runs dim beneath the
  // laminate; a row of vias wherever a bus changes layer and at both ends
  const off = (pts, o) => pts.map(([x, z], i) => {             // offset a polyline sideways (miter-free, fine for 45/90 degree bends)
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    return [x - dz * o, z + dx * o];
  });
  const runs = bus => {                                          // maximal same-layer stretches: [layer, pts]
    const out = [];
    bus.layers.forEach((l, i) => { if (out.length && out.at(-1)[0] === l) out.at(-1)[1].push(bus.pts[i + 1]); else out.push([l, [bus.pts[i], bus.pts[i + 1]]]); });
    return out;
  };
  const viaRow = (bus, at, dir, ahead) => {                      // vias across the bus at a point, `ahead` along dir
    const n = bus.pairs, pp = bus.pitch ?? PAIR, width = n * pp;
    for (let k = 0; k < n; k++) { const o = -width / 2 + (k + 0.5) * pp; for (const s of [-1, 1]) via(at[0] - dir[1] * (o + s * INNER / 2) + dir[0] * ahead, at[1] + dir[0] * (o + s * INNER / 2) + dir[1] * ahead, 0.0022, true); }
  };
  const unit = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  const drawBus = (bus, layer) => {
    const n = bus.pairs, pp = bus.pitch ?? PAIR, width = n * pp, tw = rack ? 0.004 : 0.0016;
    for (const [l, pts] of runs(bus)) {
      if (l !== layer) continue;
      if (l === 'in') {
        if (rack) stroke(pts, width * 0.9, C.traceIn, S.traceIn);
        else for (let k = 0; k < n; k++) { const o = -width / 2 + (k + 0.5) * pp; for (const s of [-1, 1]) stroke(off(pts, o + s * INNER / 2), tw * 1.2, C.traceIn, S.traceIn); }
        continue;
      }
      stroke(pts, width + 0.006, C.clear, S.clear, 'butt');
      if (rack) stroke(pts, width * 0.9, '#155a40', S.trace);
      else for (let k = 0; k < n; k++) { const o = -width / 2 + (k + 0.5) * pp; for (const s of [-1, 1]) stroke(off(pts, o + s * INNER / 2), tw, C.trace, S.trace); }
    }
  };
  for (const bus of plan.buses) drawBus(bus, 'in');
  // copper pours under power parts, with thermal via arrays (over any inner-layer run beneath them)
  for (const p of plan.pours) {
    rect(p.x, p.z, p.w, p.d, C.pour, S.pour);
    for (const [x, z] of p.vias) via(x, z, 0.0032, true);
  }
  for (const bus of plan.buses) drawBus(bus, 'top');
  for (const bus of plan.buses) {
    const p = bus.pts;
    viaRow(bus, p[0], unit(p[1], p[0]), 0.01);
    viaRow(bus, p.at(-1), unit(p.at(-2), p.at(-1)), 0.01);
    for (let i = 1; i < p.length - 1; i++) if (bus.layers[i - 1] !== bus.layers[i]) viaRow(bus, p[i], unit(p[i - 1], p[i + 1]), 0);
  }
  // package footprints: silkscreen outline and courtyard, pin-1 mark, breakout via ring
  for (const p of L.pkgs) {
    if (p.fan) {
      const ring = p.fan, pitch = rack ? 0.03 : 0.0125;
      for (let r = 0; r < ring; r++) {
        const w = p.w / 2 + 0.012 + r * pitch, d = p.d / 2 + 0.012 + r * pitch;
        for (let x = -w; x <= w; x += pitch) for (const s of [-1, 1]) if (rnd() < 0.8) via(p.x + x, p.z + s * d, 0.0024, r % 2 === 1);
        for (let z = -d + pitch; z < d; z += pitch) for (const s of [-1, 1]) if (rnd() < 0.8) via(p.x + s * w, p.z + z, 0.0024, r % 2 === 1);
      }
    }
    const [ow, od] = pkgOutline(p);
    if (!p.hidden) {
      stroke([[p.x - ow, p.z - od], [p.x + ow, p.z - od], [p.x + ow, p.z + od], [p.x - ow, p.z + od], [p.x - ow, p.z - od]], rack ? 0.005 : 0.0022, C.silk, S.silk);
      disc(p.x - ow + 0.018, p.z - od + 0.018, 0.006, C.silk, S.silk);
      text(p.x - ow, p.z - od - 0.022, p.ref, p.w > 0.4 ? 0.028 : 0.016);
    }
  }
  // VRM phases: two large pads per inductor, outline and designator
  L.vrms.forEach((v, i) => {
    for (const s of [-1, 1]) rect(v.x + s * v.w * 0.3, v.z, v.w * 0.32, v.d * 0.8, C.tin, S.metal);
    stroke([[v.x - v.w / 2 - 0.006, v.z - v.d / 2 - 0.006], [v.x + v.w / 2 + 0.006, v.z - v.d / 2 - 0.006], [v.x + v.w / 2 + 0.006, v.z + v.d / 2 + 0.006], [v.x - v.w / 2 - 0.006, v.z + v.d / 2 + 0.006], [v.x - v.w / 2 - 0.006, v.z - v.d / 2 - 0.006]], rack ? 0.004 : 0.0018, C.silk, S.silk);
    if (i % 2 === 0) text(v.x - v.w / 2, v.z + v.d / 2 + 0.014, `L${i + 1}`, 0.012);
  });
  // land pads under the parts modelled in 3D (passive rows, power stages): bare tin, mostly hidden by the part
  const onVrm = p => L.vrms.some(v => Math.abs(p.x - v.x) < (p.w + v.w) / 2 && Math.abs(p.z - v.z) < (p.d + v.d) / 2);
  for (const p of L.parts) if (p.land && !onVrm(p)) rect(p.x, p.z, p.w * 0.8, p.d * 0.8, C.tin, S.metal);
  // connectors: pad rows, outline, designator
  for (const c of L.conns) {
    const n = Math.max(6, Math.round(c.w / 0.02));
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) rect(c.x - c.w / 2 + (k + 0.5) * c.w / n, c.z + s * c.d * 0.28, c.w / n * 0.5, c.d * 0.3, C.gold, S.metal);
    stroke([[c.x - c.w / 2 - 0.01, c.z - c.d / 2 - 0.01], [c.x + c.w / 2 + 0.01, c.z - c.d / 2 - 0.01], [c.x + c.w / 2 + 0.01, c.z + c.d / 2 + 0.01], [c.x - c.w / 2 - 0.01, c.z + c.d / 2 + 0.01], [c.x - c.w / 2 - 0.01, c.z - c.d / 2 - 0.01]], rack ? 0.004 : 0.0018, C.silk, S.silk);
    text(c.x + c.w / 2 + 0.016, c.z, c.ref, 0.014);
  }
  // plated mounting holes with a keep-out ring, and gold test points with designators
  for (const [x, z, r] of L.holes) {
    disc(x, z, r * 2.1, C.clear, S.clear);
    disc(x, z, r * 1.55, C.tin, S.metal);
    disc(x, z, r, C.hole, S.hole);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; via(x + Math.cos(a) * r * 1.3, z + Math.sin(a) * r * 1.3, 0.0022, false); }
  }
  L.tps.forEach(([x, z, dir = 1], i) => { disc(x, z, 0.007, C.gold, S.metal); const t = `TP${i + 1}`; text(dir > 0 ? x + 0.012 : x - 0.012 - t.length * 0.011 * 0.62, z, t, 0.011); });
  // fill, as planned
  const tw = rack ? 0.004 : 0.0016;
  for (const fb of plan.fill.buses) {
    const { pts, pairs, horiz } = fb;
    for (let p = 0; p < pairs; p++) {
      const o = (p - (pairs - 1) / 2) * PAIR;
      for (const s of [-1, 1]) stroke(pts.map(([px2, pz2]) => horiz ? [px2, pz2 + o + s * 0.0016] : [px2 + o + s * 0.0016, pz2]), tw, C.trace, S.trace);
    }
    for (const e of [pts[0], pts.at(-1)]) for (let p = 0; p < pairs; p++) { const o = (p - (pairs - 1) / 2) * PAIR; via(horiz ? e[0] : e[0] + o, horiz ? e[1] + o : e[1], 0.0022, true); }
  }
  for (const o of plan.fill.obstacles) {
    if (o.kind === 'via field') {
      const r2 = rng(o.seed);
      for (let i = -o.fw / 2; i <= o.fw / 2; i += 0.0125) for (let j = -o.fd / 2; j <= o.fd / 2; j += 0.0125) via(o.x + i, o.z + j, 0.0024, r2() < 0.8);
    } else {
      const { px: x, pz: z, pw: w, pd: d, pins } = o;
      for (let i = 0; i < pins; i++) for (const s of [-1, 1]) rect(x - w / 2 + (i + 0.5) * w / pins, z + s * d * 0.42, w / pins * 0.45, d * 0.14, C.tin, S.metal);
      stroke([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2]], 0.0016, C.silk, S.silk);
      text(x - w / 2, z - d / 2 - 0.012, o.id, 0.011);
    }
  }
  cache.set(key, { col, surf });
  return cache.get(key);
}

// ---------- material ----------
function textures(accel, W, lod) {
  const { col, surf } = paintPcb(accel, { W, lod });
  const map = new THREE.CanvasTexture(col), data = new THREE.CanvasTexture(surf);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, data]) { t.anisotropy = Math.max(8, TEX.anisotropy); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; }
  return { map, data };
}
export function pcbMaterial(accel, { mobile = false, lod = 'tray' } = {}) {
  const rack = lod === 'rack', { map, data } = textures(accel, Math.round((rack || mobile ? 1024 : 2048) * spanOf(accel).w / SPAN0.w), lod);
  const opts = { map, roughnessMap: data, metalnessMap: data, bumpMap: data, bumpScale: rack ? 0.6 : 1.4, roughness: 1, metalness: 1, envMapIntensity: 0.55 };
  const m = rack || mobile ? new THREE.MeshStandardMaterial(opts)
    : new THREE.MeshPhysicalMaterial({ ...opts, clearcoat: 0.45, clearcoatRoughness: 0.32 });
  m.name = rack ? RACK_PCB_MATERIAL : PCB_MATERIAL;
  if (!rack) {
    // Glass-cloth weave under the translucent mask: a faint woven modulation of
    // color and roughness in world space, faded out before it can alias.
    m.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIfxWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvIfxWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vIfxWorld;
float ifxWeave(vec2 q) {
  vec2 p = q / 0.0065; vec2 f = fract(p); float warp = mod(floor(p.x) + floor(p.y), 2.0);
  float w = mix(sin(3.14159 * f.y), sin(3.14159 * f.x), warp);
  float fade = 1.0 - smoothstep(0.2, 0.55, max(fwidth(p.x), fwidth(p.y)));
  return (w - 0.5) * fade;
}`)
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat ifxW = ifxWeave(vIfxWorld.xz);\ndiffuseColor.rgb *= 1.0 + ifxW * 0.16;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - ifxW * 0.12, 0.05, 1.0);');
    };
    m.customProgramCacheKey = () => 'ifx-pcb-weave';
  }
  return m;
}

// Project the atlas onto every board mesh of the loaded hardware by position.
// Tray: scene units are tray units. Rack: each pulled-tray board maps into the
// matching tray board through `rects` ([rack box] -> [tray box]).
export function applyPcb(root, accel, { mobile = false, lod = 'tray', rects = null, named = null } = {}) {
  // `named`: the material the boards carry in the file (the tray GLB's, when its boards are painted at the rack's level of detail)
  const want = named || (lod === 'rack' ? RACK_PCB_MATERIAL : PCB_MATERIAL);
  const targets = [];
  root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.material.name.replace(/\.\d+$/, '') === want) targets.push(o); });
  if (!targets.length) return 0;
  const material = pcbMaterial(accel, { mobile, lod }), v = new THREE.Vector3(), SPAN = spanOf(accel);
  // DGX H100 tray: the motherboard deck, under the GPU tray's pan, paints H100_DECK2 to the right in the atlas.
  const decks = accel === 'h100' && !rects;
  for (const mesh of targets) {
    const pos = mesh.geometry.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      let x = v.x, z = v.z;
      if (rects) {
        const r = rects.find(r => x >= r.from[0] - 0.01 && x <= r.from[1] + 0.01 && z >= r.from[2] - 0.01 && z <= r.from[3] + 0.01 && (r.y == null || Math.abs(v.y - r.y) < 0.03)) || rects[0];
        x = r.to[0] + (x - r.from[0]) / (r.from[1] - r.from[0]) * (r.to[1] - r.to[0]);
        z = r.to[2] + (z - r.from[2]) / (r.from[3] - r.from[2]) * (r.to[3] - r.to[2]);
      }
      if (decks && v.y < H100_DECK_Y) x += H100_DECK2;
      uv[i * 2] = (x - SPAN.x0) / SPAN.w; uv[i * 2 + 1] = (z - SPAN.z0) / SPAN.d;
    }
    mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mesh.material.dispose?.();
    mesh.material = material;
  }
  return targets.length;
}
