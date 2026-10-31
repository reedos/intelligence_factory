// The NVL72 compute tray's layout (GB200, GB300): plain numbers, no THREE, so tray.js, the board atlas (tray-pcb.js), the rack
// (rack.js, rack-optics.js) and the Blender hand-off (export-native-reference.mjs) all read one record.
// ---------- NVL72 compute tray (GB200, GB300): two superchip boards, liquid-cooled ----------
// The layout follows NVIDIA's own figures of this tray (DGX GB Rack Scale Systems User Guide, Hardware: "DGX GB200 / GB300
// Compute Tray - Top view" and "- Front view", source nvidia-dgx-gb200-hardware), measured in their pixels (about +-5%; no
// dimensions are printed), and Lenovo's GB300 tray dimensions (Lenovo Press LP2357: 438 x 43.6 x 766 mm, source
// lenovo-gb300-nvl72-lp2357). Rear (-z) to front: the four GPUs in one row at the rear wall, each board's Grace CPU centered
// ahead of its two GPUs, the four ConnectX NICs ahead of the Graces, the in-tray manifold, a row of eight dual-rotor fans at
// mid-depth, then the front half packed wall to wall: a sheet-metal I/O module at each side (BlueField-3 and OSFP hardware)
// from just ahead of the fans to the front, and between them the power distribution board right ahead of the fans' center
// channel with the BMC board beside it, then the E1.S cage with the BMC, USB, DisplayPort and console ports; a perforated
// cover over the front bays. Vera Rubin's tray (tray-rubin.js) follows the
// same family pattern. Shared with the rack's pulled tray (rack.js) and the Blender hand-off (export-native-reference.mjs ->
// rack-tray-layout.json) so none of them can drift. Tray units (10 cm), tray-local frame, front +z, +x the viewer's right
// facing the front, y above the tray floor.
export const NVL_TRAY = { W: 4.4, D: 7.66, H: 0.436 };          // Lenovo LP2357: 438 mm wide, 43.6 mm high, 766 mm deep
export const NVL_ZF = NVL_TRAY.D / 2, NVL_ZB = -NVL_ZF, NVL_FLOOR_Y = 0.03, NVL_PLATE_LIFT = 0.55;
// Two superchip boards ("2 Bianca boards", SemiAnalysis), each one Grace and two GPUs, side by side across the rear half.
export const NVL_BOARD_X = [-1.04, 1.04];
export const NVL_BOARD = { w: 1.9, z0: NVL_ZB + 0.12, z1: -0.7 };
// NVIDIA's GB200 top view: the four GPUs in one row across the width at the rear wall, centers about +-6 and +-14 cm from the
// centerline (the outer pair drawn at +-14.6 so two 84 mm packages clear each other); each Grace centered ahead of its pair.
export const NVL_GPU = [[-1.46, NVL_ZB + 0.82], [-0.58, NVL_ZB + 0.82], [0.58, NVL_ZB + 0.82], [1.46, NVL_ZB + 0.82]];
export const NVL_CPU = NVL_BOARD_X.map(x => [x, -1.8]);
// Sixteen soldered LPDDR5X packages per Grace, two columns of four on each side (GB200 production-board photo, GTC 2024;
// chip audit row "Grace LPDDR5X"): offsets from Grace's center.
export const NVL_LPDDR = { dx: [0.47, 0.65], dz: [-0.3, -0.1, 0.1, 0.3], w: 0.14, d: 0.16 };
// The four ConnectX NICs ahead of the Graces, one in line with each GPU, under cold plates (SemiAnalysis: "the same cold
// plate to cool both the CPUs, GPUs, and ConnectX-7/8"; Lenovo LP2357: "cold plates for the CPUs, GPUs, CX-8 NICs").
export const NVL_NIC = NVL_GPU.map(([x]) => [x, -1.03]);
// each NIC's host PCIe: out of its Grace's front edge 0.25 toward the NIC, to a board-to-board connector just behind the NIC's
// mezzanine (GB200) or IO board (GB300), 0.2 toward Grace from the NIC's center
export const NVL_NIC_LINK = NVL_NIC.map(([nx]) => { const cx = NVL_BOARD_X[nx < 0 ? 0 : 1], s = Math.sign(nx - cx); return { escapeX: +(cx + s * 0.25).toFixed(4), connX: +(nx - s * 0.2).toFixed(4), viaZ: -1.4, endZ: -1.29, connZ: -1.29 }; });
// Cold plates, one per GPU, Grace and NIC: lifted to show the chips (assumption tray-coldplate-lift).
export const NVL_COLD_PLATES = [
  ...NVL_GPU.map(([x, z]) => ({ x, z, w: 0.84, d: 0.9, kind: 'gpu' })),
  ...NVL_CPU.map(([x, z]) => ({ x, z, w: 0.66, d: 0.66, kind: 'cpu' })),
  ...NVL_NIC.map(([x, z]) => ({ x, z, w: 0.34, d: 0.34, kind: 'nic' })),
];
// Eight dual-rotor 40 x 40 x 56 mm fans at mid-depth (Lenovo LP2357: "Eight 1U Dual Rotor 40x56 Fans"; SemiAnalysis: "8 fans in
// each tray"; NVIDIA's top view: one row across the width at about half the depth, with channels between the groups for the
// cables). Each fan module's two rotors face front and back.
export const NVL_FANS = [-1.86, -1.44, -1.02, -0.42, 0.42, 1.02, 1.44, 1.86].map(x => ({ x, z: 0.2, w: 0.4, h: 0.4, d: 0.56 }));
export const NVL_FAN_ROTORS = NVL_FANS.flatMap(f => [-1, 1].map(s => ({ x: f.x, y: NVL_FLOOR_Y + f.h / 2, z: f.z + s * (f.d / 2 + 0.008), r: 0.16 })));
// The in-tray manifold: a block at each side wall, fed from the rear quick disconnects by tubes along the walls and joined by
// two cross tubes (NVIDIA's top view labels the "Manifold" mid-tray, ahead of the NICs, with tubes along the side walls).
export const NVL_MANIFOLD = { x: 1.78, z: -0.45, w: 0.28, h: 0.24, d: 0.32, crossZ: [-0.38, -0.52] };
// Power: the rack busbar's clip at the rear center, cabled forward to the power distribution board with its two bus
// converters (NVIDIA's top view: "Power connector", "Power Distribution Board"; SemiAnalysis: the PDB "takes 48V DC from the
// rack level busbar and steps it down to 12V"), and 12 V cables back to RapidLock lugs on each board. NVIDIA's GB200 and
// GB300 top views (measured, about +-3% of the depth) put the board right ahead of the fan row's center channel: it starts
// about 3 cm ahead of the fans, its two finned converters (about 67 x 29 mm each, fins along the depth) sit either side of
// the two 48 V cables, which end in a black input block ahead of them (a little right of the centerline, as are the board
// and the right converter), and the BMC board runs along its left side ("BMC").
//   ibcX/ibcZ/ibc  the converters' centers and footprint; inX/inZ the 48 V input block; outZ the 12 V cable connectors along
//   the board's rear edge; lugZ the RapidLock 12 V lugs at each superchip board's front edge
export const NVL_PDB = { x: 0.12, z: 1.31, w: 1.28, d: 1.14, ibcX: [-0.3, 0.52], ibcZ: 1.2, ibc: { w: 0.3, d: 0.66 }, inX: 0.1, inZ: 1.74, outZ: 0.81, lugZ: -0.76 };
// The tray BMC board beside the PDB, to its left (NVIDIA's top views: "BMC", a long narrow board with a module card standing
// in a slot along it). Its front-panel ports stay on the console board in the center bay (NVL_FRONT.console).
export const NVL_BMC = { x: -0.68, z: 1.33, w: 0.28, d: 1.1 };
// The front: two identical I/O bays, centered 15 cm either side, and the center bay (NVIDIA's front views). In each bay:
// two OSFP cages in the bottom row (the cluster network), and where a BlueField-3 sits, its BMC RJ45 and two QSFP112 cages
// above them; the left bay's bottom row ends in the in-band 10GbE RJ45. GB200 carries a BlueField-3 in both bays ("2x NVIDIA
// BlueField-3 DPU, dual port"), GB300 in the right bay only (NVIDIA's GB300 front view; Lenovo LP2357: one "BF3 B3240").
// Center: an eight-bay E1.S cage, four drives fitted in bays 0, 2, 4, 6 (Lenovo LP2357; NVIDIA: "4x 3.84TB E1.S"), then the
// BMC RJ45 over a USB port, DisplayPort and console, and the pull tab.
//   drives     the E1.S cage's eight bays and the four fitted (E1.S: 31.5 mm tall, 111.5 mm long; 15 mm thick)
//   cageX/Y    the four single-port OSFP cages of the ConnectX NICs (one per GPU)
//   storageX/Y the BlueField-3 QSFP112 cages, two per DPU
//   mgmt       the three 1 GbE out-of-band RJ45 jacks: the tray BMC's and one per BlueField-3 BMC (NVIDIA: "1x 1GbE x RJ45
//              from the compute tray BMC module", "2x 1GbE x RJ45 from the BlueField-3 BMC interface"); GB300's one DPU: two
//   inband     the in-band 10GbE RJ45
//   bezelX     the front's bay separators (Blender)
// Behind the face (NVIDIA's GB200 and GB300 top views, measured; front half fill 10/31/2026): the front half is packed wall to
// wall. Each bay is an open-top sheet-metal I/O module from just ahead of the fan row to the front, about 13 cm wide; the
// center column holds the PDB with the BMC beside it, then the E1.S cage; a perforated cover runs across the whole width over
// the front bays.
//   io         the I/O module enclosure: z0 its rear wall (1.4 cm ahead of the fans), w its width, wallH its inner wall's
//              height under the cover (the cover rests on it), lowH behind the cover, outerH the outer wall's (under the
//              chassis runner), rearH the rear wall's (the cables pass over it)
//   cageBoard  the board under each bay's two OSFP cages, running back to about 2.15 (GB300's "OSFP Boards", Lenovo LP2357,
//              show from above ahead of the BlueField-3 position; on GB200 it lies under the card)
//   riser      GB200 only: the small board on a bracket at the rear of each module, with two cable connectors (connX, one
//              per NIC, in line with its cage) and a flyover connector along its front edge (flyZ); NVIDIA does not label it
//   dpuCard    the BlueField-3 FHHL card (111 x 168 mm), lying flat over the cages; dpuSink its heat sink, on the card's rear
//              half, where the top views show it ahead of the cover
//   cover      the perforated cover over the front bays, full width, resting on the modules' inner walls and the E1.S cage
//   bpHousing  the sheet-metal housing over the E1.S backplane's rear, between the cage and the PDB
//   driveConn  the four drive cable connectors (one per fitted drive) on the housing's rear face, a light plug in each
//   auxBoard   a small board right of the housing's rear (NVIDIA does not label it)
// The links the cables carry (NVIDIA's block diagrams, "DGX GB200 Compute Tray - Block diagram" and "DGX GB300 Compute Tray -
// Block diagram", 10/31/2026): the E1.S drives on PCIe to the BlueField-3s on GB200 (two drives drawn beside each), to the
// ConnectX-8s on GB300 (one each; the CX-8 carries a PCIe switch); each BlueField-3 and each ConnectX on PCIe to a Grace.
//   storage    per fitted drive: where its PCIe goes (to 'dpu' or 'nic', index) and where its cable lands (land: [x, z]): GB200 a
//              connector on its BlueField-3 card's rear edge, toward the center (lane 0 or 1 keeps a card's two cables apart),
//              GB300 a connector on its CX8 IO board beside the chip, toward the board's center
//   dpuHost    per BlueField-3, its host cable: from a connector on the card's rear edge, outer side (card: [x, z]), to a
//              connector at its superchip board's front edge (edge: x)
//   edgeConn   the cable connectors at the superchip boards' front edges, beside the 12 V lugs (z): the BMC's two and the
//              BlueField-3 hosts'
const BAY_X = 1.5, BAY = { osfp: [-0.39, 0.07], qsfp: [0.04, 0.25], dpuRj45: -0.33, inband: 0.43 };
function nvlFront(dpuBays, risers, drivesTo) {
  const ZF = NVL_ZF, dpuX = dpuBays.map(s => s * BAY_X), bays = [-BAY_X, BAY_X];
  const drives = { x: Array.from({ length: 8 }, (_, i) => -0.71 + i * 0.155), fitted: [0, 2, 4, 6], w: 0.14, h: 0.315, d: 1.115, y: NVL_FLOOR_Y + 0.17, z: ZF - 0.03 - 0.5575, pitch: 0.155 };
  drives.x = drives.x.map(x => +x.toFixed(4));
  const cageX = [-1, 1].flatMap(s => BAY.osfp.map(o => +(s * BAY_X + o).toFixed(4)));
  const backplaneZ = +(drives.z - drives.d / 2 - 0.05).toFixed(4);
  const dpuCard = { z0: +(ZF - 1.71).toFixed(4), z1: +(ZF - 0.03).toFixed(4), w: 1.11, y: 0.215 }, landZ = +(dpuCard.z0 + 0.06).toFixed(4);
  // GB200: drives 0, 1 (left of the cage) on the left BlueField-3, 2, 3 on the right; the drive nearer its card takes the
  // inner connector and the front lane. GB300: drive k on ConnectX-8 k, left to right.
  const storage = drives.fitted.map((_, k) => {
    if (drivesTo === 'dpu') { const d = k < 2 ? 0 : 1, x = dpuX[d], s = Math.sign(x), far = k === 1 || k === 2; return { to: 'dpu', index: d, land: [+(x - s * (far ? 0.425 : 0.51)).toFixed(4), landZ], lane: far ? 1 : 0 }; }
    const [nx, nz] = NVL_NIC[k], bx = NVL_BOARD_X[nx < 0 ? 0 : 1];
    return { to: 'nic', index: k, land: [+(nx + Math.sign(bx - nx) * 0.21).toFixed(4), +(nz - 0.02).toFixed(4)], lane: 0 };
  });
  const dpuHost = dpuX.map(x => ({ card: [+(x + Math.sign(x) * 0.45).toFixed(4), +(landZ - 0.01).toFixed(4)], edge: Math.sign(x) * 0.3 }));
  return {
    drives, dpuX, bays,
    cageX, cageY: 0.12, cageZ: ZF - 0.28, mouthZ: ZF - 0.03,
    faceZ: ZF + 0.126, lidZ: ZF + 0.075,                    // faceZ: the seated module's MPO face; lidZ: its printed lid label
    storageX: dpuX.flatMap(x => BAY.qsfp.map(o => +(x + o).toFixed(4))), storageY: 0.33, storageZ: ZF - 0.18,
    mgmt: [{ x: 0.58, y: 0.33, role: 'tray BMC' }, ...dpuX.map(x => ({ x: +(x + BAY.dpuRj45).toFixed(4), y: 0.33, role: 'BlueField-3 BMC' }))],
    inband: { x: -BAY_X + BAY.inband, y: 0.12 },
    console: { usbX: 0.58, usbY: 0.17, dpX: 0.72, pullX: 0.81 },
    bezelX: [-2.15, -0.855, 0.84, 2.15],
    io: { z0: 0.62, z1: +(ZF - 0.03).toFixed(4), w: 1.26, wallH: 0.376, lowH: 0.2, outerH: 0.27, rearH: 0.12 },
    cageBoard: { z0: 2.15, z1: +(ZF - 0.05).toFixed(4), w: 1.2 },
    riser: risers ? { x: bays.map(bx => +(bx + (BAY.osfp[0] + BAY.osfp[1]) / 2).toFixed(4)), z: 1.21, w: 0.8, d: 0.46, y: 0.1, connZ: 1.02, flyZ: 1.4, bracket: { z0: 0.86, z1: 1.54, w: 0.9 } } : null,
    dpuCard,
    dpuSink: { dx: -0.1, z: +(ZF - 1.4).toFixed(4), w: 0.5, d: 0.55 },
    cover: { z0: 2.64, z1: +(ZF - 0.045).toFixed(4), w: 4.16, y: 0.412, t: 0.012 },
    bpHousing: { z0: 2.43, z1: +(backplaneZ - 0.01).toFixed(4) },
    driveConn: { x: drives.fitted.map(b => drives.x[b]), z: 2.38, y: NVL_FLOOR_Y + 0.12 },
    auxBoard: { x: 0.6, z: 2.17, w: 0.26, d: 0.48 },
    backplaneZ, storage, dpuHost,
    edgeConn: { z: NVL_PDB.lugZ, x: [-0.46, 0.46, ...dpuHost.map(h => h.edge)], role: ['BMC', 'BMC', ...dpuHost.map(() => 'BlueField-3 host')] },
  };
}
export const NVL_FRONT = { gb200: nvlFront([-1, 1], true, 'dpu'), gb300: nvlFront([1], false, 'nic') };
// Rear: one NVLink connector behind each GPU (SemiAnalysis: each GPU to its own Paladin HD connector), the busbar clip at the
// center, and two quick disconnects at the rear corners: the cold inlet on the left, the hot outlet on the right (NVIDIA's top
// view: "Cold water inlet", "Hot water outlet"). The rack's two corner manifolds mate with them.
export const NVL_REAR = { connectorX: NVL_GPU.map(([x]) => x), connectorZ: NVL_ZB + 0.18, qd: { inlet: -1.96, outlet: 1.96, y: 0.22 } };
NVL_REAR.manifoldX = [NVL_REAR.qd.inlet, NVL_REAR.qd.outlet];
// The coolant path, tray frame. walls: from each rear quick disconnect along its side wall into the manifold block.
// sup/ret (per board): out of the block's supply port up to the lifted plates' fitting height, over the outer NIC's plate,
// back to the outer GPU, across to the inner GPU (sup), then forward over Grace and the inner NIC and back into the block
// (ret). The rack's pulled tray runs its coolant beads along the same paths.
export function nvlHose(bx) {
  const s = Math.sign(bx), y = NVL_FLOOR_Y + 0.28 + NVL_PLATE_LIFT, M = NVL_MANIFOLD, mx = s * M.x, gz = NVL_GPU[0][1], nz = NVL_NIC[0][1], cz = NVL_CPU[0][1];
  const outer = bx + s * 0.44, inner = bx - s * 0.44;
  return {
    sup: [[mx, NVL_FLOOR_Y + M.h, M.z - 0.06], [mx - s * 0.06, y, M.z - 0.2], [outer, y, nz + 0.05], [outer, y, nz], [outer, y, gz], [inner, y, gz]],
    ret: [[inner, y + 0.06, gz], [bx, y + 0.06, cz], [inner, y + 0.06, nz], [inner + s * 0.16, y + 0.06, M.z - 0.25], [mx - s * 0.08, NVL_FLOOR_Y + M.h, M.z + 0.06]],
  };
}
export function nvlWallTube(side) {
  const x = side < 0 ? NVL_REAR.qd.inlet : NVL_REAR.qd.outlet, M = NVL_MANIFOLD, y = NVL_REAR.qd.y, w = side * 2.02;
  const pts = [[x, y, NVL_ZB - 0.02], [w, y, NVL_ZB + 0.3], [w, y, M.z - 0.3], [side * (M.x + M.w / 2), y - 0.05, M.z]];
  return side < 0 ? pts : pts.slice().reverse();    // inlet: rear to the block; outlet: the block to the rear
}

