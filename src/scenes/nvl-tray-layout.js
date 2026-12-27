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
export const NVL_ZF = NVL_TRAY.D / 2, NVL_ZB = -NVL_ZF, NVL_FLOOR_Y = 0.03;
// The cooling layer (cold plates, their fittings and the two hose loops) is drawn seated: each plate's copper face rests on
// its package through a thermal interface layer (NVL_PLATE_TIM, 0.4 mm). NVL_PLATE_SEAT is how high each kind's plate then
// stands above its drawing datum (floor + 0.1): the package tops are 0.122 (GPU dies and HBM), 0.12 (Grace's lid) and 0.14
// (ConnectX on its mezzanine). The viewer lifts the whole layer NVL_PLATE_LIFT to show the chips (stage: the Lift cooling
// control; picking a part under a plate lifts it). Until 12/03/2026 the layer was drawn lifted all the time; seated with a
// lift is Reed's choice of 11/02/2026 for the Unreal build, carried here on 12/03/2026. 16 cm since 12/26/2026 (0.55 until then):
// the covers clear the view of the boards, as Vera Rubin's do.
export const NVL_PLATE_LIFT = 1.6, NVL_PLATE_TIM = 0.004, NVL_PLATE_SEAT = { gpu: 0.036, cpu: 0.034, nic: 0.054 };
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
// 12/03/2026: 6 mm further back (z -1.13, was -1.07). The DensiLink header's rear edge is at z -0.935 and a 34 mm plate
// centred at -1.07 reached -0.90: that only worked while the plate floated above the header. Chip and plate move together.
export const NVL_NIC = NVL_GPU.map(([x]) => [x, -1.13]);
// The NIC mezzanine (cables redrawn 10/31/2026, research/tray-internal-cables-2026-10-31.md): one black board per Grace with its
// two ConnectX chips (SemiAnalysis' "GB200 Bianca Board" and "GB300 Reference Board" diagrams; the HighYield GB200 photo; NVIDIA
// NVL72 reference architecture: "2 Mezzanine Network Boards with 2 ConnectX-8"), standing on Molex Mirror Mezz connectors
// (SemiAnalysis) at the smallest stack Molex lists, 5.00 mm (the stack itself is not published). The DensiLink headers sit along
// its front edge, so it runs a little closer to the board's front edge than the chips' cold plates.
//   w, z0, z1  its outline (centered on each superchip board); stack the Mirror Mezz height; t the board's thickness; top its
//              upper face (tray y)
export const NVL_MEZZ = { w: 1.3, z0: -1.27, z1: -0.81, stack: 0.05, t: 0.02 };
NVL_MEZZ.top = +(NVL_FLOOR_Y + 0.02 + NVL_MEZZ.stack + NVL_MEZZ.t).toFixed(4);
// each NIC's host PCIe: out of its Grace's front edge 0.25 toward the NIC on an inner layer, up a via behind the mezzanine, to
// the Mirror Mezz connector under the mezzanine beside the chip (connX, connZ; footprint mmW x mmD), and up through it to the chip
export const NVL_NIC_LINK = NVL_NIC.map(([nx]) => { const cx = NVL_BOARD_X[nx < 0 ? 0 : 1], s = Math.sign(nx - cx); return { escapeX: +(cx + s * 0.25).toFixed(4), connX: +(nx - s * 0.06).toFixed(4), viaZ: -1.4, endZ: -1.29, connZ: -1.19, mmW: 0.24, mmD: 0.08 }; });
// Cold plates, one per GPU, Grace and NIC, seated on their packages (y: the plate's drawing datum, the centre of its
// copper; assumption tray-coldplate-seated says how the viewer lifts them).
const plate = (x, z, w, d, kind) => ({ x, z, w, d, kind, y: +(NVL_FLOOR_Y + 0.1 + NVL_PLATE_SEAT[kind]).toFixed(4) });
export const NVL_COLD_PLATES = [
  ...NVL_GPU.map(([x, z]) => plate(x, z, 0.84, 0.9, 'gpu')),
  ...NVL_CPU.map(([x, z]) => plate(x, z, 0.66, 0.66, 'cpu')),
  ...NVL_NIC.map(([x, z]) => plate(x, z, 0.34, 0.34, 'nic')),
];
// Eight dual-rotor 40 x 40 x 56 mm fans at mid-depth (Lenovo LP2357: "Eight 1U Dual Rotor 40x56 Fans"; SemiAnalysis: "8 fans in
// each tray"; NVIDIA's top view: one row across the width at about half the depth, with channels between the groups for the
// cables). Each fan module's two rotors face front and back.
export const NVL_FANS = [-1.86, -1.44, -1.02, -0.42, 0.42, 1.02, 1.44, 1.86].map(x => ({ x, z: 0.2, w: 0.4, h: 0.4, d: 0.56 }));
export const NVL_FAN_ROTORS = NVL_FANS.flatMap(f => [-1, 1].map(s => ({ x: f.x, y: NVL_FLOOR_Y + f.h / 2, z: f.z + s * (f.d / 2 + 0.008), r: 0.16 })));
// The in-tray manifold: a block at each side wall, fed from the rear quick disconnects by tubes along the walls and joined by
// two cross tubes (NVIDIA's top view labels the "Manifold" mid-tray, ahead of the NICs, with tubes along the side walls).
// Redrawn 12/26/2026 from the same figure at full size (close-up review L4.6): a flat steel block against each wall, two quick
// couplers on its inner face lying across the tray with a yellow collar on each, and two cross pipes on the floor under the
// cables. The left block is the cold one and the right the warm, as their wall pipes and NVIDIA's inlet and outlet labels say.
//   coupler  its two center lines (z), its height, how far it reaches in (x: from the block's face to the collar's inner end)
//   cross    the cross pipes' height and radius; drop: where each rises to its board's hose [|x|, z]
export const NVL_MANIFOLD = { x: 2.01, z: -0.385, w: 0.22, h: 0.3, d: 0.42, coupler: { z: [-0.27, -0.5], y: 0.17, r: 0.08, collar: [1.17, 1.33] },
  cross: { y: 0.064, r: 0.032, drop: { cool: [0.335, -0.43], warm: [-0.335, -0.29] } } };
// Power: the rack busbar's clip at the rear center, cabled forward to the power distribution board with its two bus
// converters (NVIDIA's top view: "Power connector", "Power Distribution Board"; SemiAnalysis: the PDB "takes 48V DC from the
// rack level busbar and steps it down to 12V"), and 12 V cables back to RapidLock lugs on each board. NVIDIA's GB200 and
// GB300 top views (measured, about +-3% of the depth) put the board right ahead of the fan row's center channel: it starts
// about 3 cm ahead of the fans, its two finned converters (about 67 x 29 mm each, fins along the depth) sit either side of
// the two 48 V cables, which end in a black input block ahead of them (a little right of the centerline, as are the board
// and the right converter), and the BMC board runs along its left side ("BMC").
//   ibcX/ibcZ/ibc  the converters' centers and footprint; inX/inZ the 48 V input block; outZ the 12 V cable connectors along
//   the board's rear edge; lugZ the RapidLock 12 V lugs at each superchip board's front edge
export const NVL_PDB = { x: 0.12, z: 1.31, w: 1.28, d: 1.14, ibcX: [-0.3, 0.52], ibcZ: 1.2, ibc: { w: 0.3, d: 0.66 }, inX: 0.17, inZ: 1.86, outZ: 0.81, lugZ: -0.76 };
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
//              chassis runner), rearH the rear wall's; notch the cable opening at its rear inner corner (w along x from the
//              inner wall, d along z from the rear wall), where the bay's cables come in from the fan row's side channel
//   cageBoard  the board under each bay's two OSFP cages, running back to about 2.15 (GB300's "OSFP Boards", Lenovo LP2357,
//              show from above ahead of the BlueField-3 position; on GB200 it lies under the card). It carries the cages' power,
//              sideband and LEDs; the NIC lanes reach the cages on cables, not on this board (cables redrawn 10/31/2026)
//   riser      none since 10/31/2026: the GB200 drawing had a riser board at the rear of each module where the NIC cables
//              landed, then a second flyover to the cage; no source shows one (research/tray-internal-cables-2026-10-31.md)
//   dpuCard    the BlueField-3 FHHL card (111 x 168 mm), lying flat over the cages; dpuSink its heat sink, on the card's rear
//              half, where the top views show it ahead of the cover (its rear edge 1.35 cm in from the card's rear edge, so the
//              card's cable receptacles fit behind it)
//   cover      the perforated cover over the front bays, full width, resting on the modules' inner walls and the E1.S cage
//   bpHousing  the sheet-metal housing over the E1.S backplane's rear, between the cage and the PDB
//   driveConn  the four drive cable connectors (one per fitted drive) on the housing's rear face, a light plug in each
//   auxBoard   a small board right of the housing's rear (NVIDIA does not label it)
// The links the cables carry (NVIDIA's block diagrams, "DGX GB200 Compute Tray - Block diagram" and "DGX GB300 Compute Tray -
// Block diagram", 10/31/2026): the E1.S drives on PCIe to the BlueField-3s on GB200 (two drives drawn beside each), to the
// ConnectX-8s on GB300 (one each; the CX-8 carries a PCIe switch); each BlueField-3 and each ConnectX on PCIe to a Grace.
//   storage    per fitted drive: where its PCIe goes (to 'dpu' or 'nic', index) and where its cable lands (land: [x, z], the
//              receptacle's center): GB200 a right-angle MCIO 4X receptacle on its BlueField-3 card's rear edge, toward the
//              center (the drive nearer the card takes the inner one), GB300 a vertical MCIO 4X receptacle on the NIC mezzanine
//              beside its ConnectX-8, toward the board's center
//   dpuHost    per BlueField-3, its x16 host link on two MCIO 8X cables (SemiAnalysis' "MCIO x16"): board, the two vertical
//              receptacles in its superchip board's inner strip (rear one first); card, the two right-angle receptacles on the
//              card's rear edge they land in (far one first); cpu, the board (0 left, 1 right)
//   boardPcie  each superchip board's PCIe cable receptacles, in its inner strip beside the mezzanine (SemiAnalysis' board
//              diagrams): GB200 one MCIO x16 (two 8X, the BlueField-3 host) and two SlimSAS x8 (empty, as in the HighYield
//              photo); GB300 two MCIO x16 (four 8X: the rear pair the BlueField-3 host on CPU 1, the front pair empty)
//   edgeConn   the cable connectors at the superchip boards' front edges, beside the 12 V lugs (z): the BMC's two
//   cables     the tray's high-speed cables (nvlCables below): densilink (NIC to cage), host and drive (PCIe on MCIO)
const BAY_X = 1.5, BAY = { osfp: [-0.39, 0.07], qsfp: [0.04, 0.25], dpuRj45: -0.33, inband: 0.43 };
// MCIO (SNIA SFF-TA-1016) and SlimSAS receptacles and the cables on them, tray units (research/tray-internal-cables-2026-10-31.md
// Q2: 8X vertical 26.00 max wide, about 7.7 deep, 8.95 tall; 4X 15.20 wide; right angle 25.80 wide, 10.07-11.55 deep, about 7.4
// tall with the plug's centerline 3.05 above the board; the straight plug 6.86 thick, 12.75 past the mating face; a vertical plug
// stands about 20 mm over its board). Cable: 85 ohm twinax (TE's x8: 24 pairs of 30 AWG) in a round braided sleeve, as the
// HighYield GB200 photo shows the cable on the board's plugged receptacle (a loose black weave, coloured conductors faintly
// through it): bundle radii by pair count, 8 mm across per x8, 11.3 mm for an x16 (two x8 under one sleeve, split into two legs
// at each end under a heat-shrink boot), 6 mm per x4.
export const MCIO = {
  v8: { w: 0.26, d: 0.077, h: 0.0895 }, v4: { w: 0.152, d: 0.077, h: 0.0895 },
  ra8: { w: 0.258, d: 0.1155, h: 0.074, cl: 0.0305 }, ra4: { w: 0.15, d: 0.1155, h: 0.074, cl: 0.0305 },
  plug: { t: 0.0686, out: 0.1275, top: 0.2, relief: 0.04 },
  bundle: { x8: 0.04, x16: 0.0565, x4: 0.03 }, split: { r: 0.064, len: 0.06 },
};
// Amphenol DensiLink OverPass, the NIC-to-cage cables (SemiAnalysis; Amphenol's product page and datasheet; the HighYield GB200
// photo): r the braided cable's radius (8.6 mm across; the photo shows about 10 mm, the notes 8-10); boot the black heat-shrink
// over the plug end (10.6 mm across, 30 mm along the cable, most of it straight up before the bend, as in the photo, where they
// are about 12 mm over a 10 mm cable) and endBoot the one
// at the cage; header the board connector on the mezzanine's front edge (stainless frame, light housing; 14 x 12 mm, 3.5 mm
// tall: representative), plug its cable plug, which enters it vertically; z the header row; dx each NIC's two headers either
// side of its chip; rows/col the 2 x 2 bundle in each fan side channel (the side's inner NIC's pair in the lower row); slot the
// two cables either side of their cage at the front; term the cable termination at the cage's rear (z its rear face).
export const DENSILINK = { r: 0.043, boot: { r: 0.053, len: 0.3 }, endBoot: { r: 0.047, len: 0.2 }, header: { w: 0.14, d: 0.12, h: 0.035 },
  plug: { w: 0.115, d: 0.095, h: 0.045 }, z: -0.875, dx: 0.075, rows: [0.125, 0.215], col: 0.045, slot: 0.05, term: { d: 0.08 } };
function nvlFront(dpuBays, drivesTo) {
  const ZF = NVL_ZF, dpuX = dpuBays.map(s => s * BAY_X), bays = [-BAY_X, BAY_X];
  const drives = { x: Array.from({ length: 8 }, (_, i) => -0.71 + i * 0.155), fitted: [0, 2, 4, 6], w: 0.14, h: 0.315, d: 1.115, y: NVL_FLOOR_Y + 0.17, z: ZF - 0.03 - 0.5575, pitch: 0.155 };
  drives.x = drives.x.map(x => +x.toFixed(4));
  const cageX = [-1, 1].flatMap(s => BAY.osfp.map(o => +(s * BAY_X + o).toFixed(4)));
  const backplaneZ = +(drives.z - drives.d / 2 - 0.05).toFixed(4);
  const dpuCard = { z0: +(ZF - 1.71).toFixed(4), z1: +(ZF - 0.03).toFixed(4), w: 1.11, y: 0.215 }, raZ = +(dpuCard.z0 + 0.005 + MCIO.ra8.d / 2).toFixed(4);
  // GB200: drives 0, 1 (left of the cage) on the left BlueField-3, 2, 3 on the right; the drive nearer its card takes the
  // inner receptacle. GB300: drive k on ConnectX-8 k, left to right.
  const storage = drives.fitted.map((_, k) => {
    if (drivesTo === 'dpu') { const d = k < 2 ? 0 : 1, s = Math.sign(dpuX[d]), far = k === 1 || k === 2; return { to: 'dpu', index: d, land: [+(s * (far ? 1.19 : 1.03)).toFixed(4), raZ], lane: far ? 1 : 0 }; }
    const [nx, nz] = NVL_NIC[k], bx = NVL_BOARD_X[nx < 0 ? 0 : 1];
    return { to: 'nic', index: k, land: [+(nx + Math.sign(bx - nx) * (Math.abs(nx) > 1 ? 0.23 : 0.21)).toFixed(4), nz], lane: 0 };
  });
  const strip = [-1.36, -1.24, -1.12, -1.0], hostRows = [strip[0], strip[1]];
  const dpuHost = dpuX.map(x => { const s = Math.sign(x); return { cpu: s < 0 ? 0 : 1, board: hostRows.map(z => [+(s * 0.24).toFixed(4), z]), card: [1.69, 1.42].map(a => [+(s * a).toFixed(4), raZ]) }; });
  const boardPcie = [-1, 1].flatMap(s => strip.map((z, j) => {
    const host = dpuHost.find(h => Math.sign(h.board[0][0]) === s && h.board.some(([, bz]) => bz === z));
    return { x: +(s * 0.24).toFixed(4), z, kind: drivesTo === 'dpu' && j >= 2 ? 'slimsas8' : 'mcio8', use: host ? 'BlueField-3 host' : 'spare' };
  }));
  const F = {
    drives, dpuX, bays,
    cageX, cageY: 0.12, cageZ: ZF - 0.28, mouthZ: ZF - 0.03,
    faceZ: ZF + 0.126, lidZ: ZF + 0.075,                    // faceZ: the seated module's MPO face; lidZ: its printed lid label
    storageX: dpuX.flatMap(x => BAY.qsfp.map(o => +(x + o).toFixed(4))), storageY: 0.33, storageZ: ZF - 0.18,
    mgmt: [{ x: 0.58, y: 0.238, role: 'tray BMC' }, ...dpuX.map(x => ({ x: +(x + BAY.dpuRj45).toFixed(4), y: 0.33, role: 'BlueField-3 BMC' }))],
    inband: { x: -BAY_X + BAY.inband, y: 0.12 },
    console: { usbX: 0.58, usbY: 0.17, dpX: 0.72, pullX: 0.81 },
    bezelX: [-2.15, -0.855, 0.84, 2.15],
    io: { z0: 0.9, z1: +(ZF - 0.03).toFixed(4), w: 1.26, wallH: 0.376, lowH: 0.2, outerH: 0.27, rearH: 0.12, notch: { w: 0.42, d: 0.06 } },
    cageBoard: { z0: 2.15, z1: +(ZF - 0.05).toFixed(4), w: 1.2 },
    riser: null,
    dpuCard,
    dpuSink: { dx: -0.1, z: +(ZF - 1.35).toFixed(4), w: 0.5, d: 0.45 },
    cover: { z0: 2.745, z1: +(ZF - 0.045).toFixed(4), w: 4.32, y: 0.418, t: 0.012 },
    bpHousing: { z0: 2.43, z1: +(backplaneZ - 0.01).toFixed(4) },
    driveConn: { x: drives.fitted.map(b => drives.x[b]), z: 2.38, y: NVL_FLOOR_Y + 0.12 },
    auxBoard: { x: 0.6, z: 2.17, w: 0.26, d: 0.48 },
    backplaneZ, storage, dpuHost, boardPcie,
    edgeConn: { z: NVL_PDB.lugZ, x: [-0.46, 0.46], role: ['BMC', 'BMC'] },
  };
  F.cables = nvlCables(F);
  return F;
}

// ---------- the tray's high-speed cables (cables redrawn 10/31/2026; research/tray-internal-cables-2026-10-31.md) ----------
// Each cable is a record of plain numbers: its control points (pts) and the dense polyline tray.js sweeps, the length test
// measures and Blender rebuilds the braided sleeve along (poly: the centripetal Catmull-Rom through pts, as three.js draws it,
// resampled every 4 mm). Routes follow the photo and NVIDIA's top views where they show them (the NIC cables leave the
// mezzanine's front edge and pass through the fan row's side channels into the front bays); the rest is drawn.
function crSeg(x0, x1, x2, x3, dt0, dt1, dt2, t) {
  let t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1, t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
  t1 *= dt1; t2 *= dt1;
  const c2 = -3 * x1 + 3 * x2 - 2 * t1 - t2, c3 = 2 * x1 - 2 * x2 + t1 + t2;
  return x1 + t1 * t + c2 * t * t + c3 * t * t * t;
}
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
// three.js CatmullRomCurve3 (centripetal, open: end points extrapolated), sampled per segment
export function catmullRom(pts, perSeg = 24) {
  const out = [], l = pts.length;
  for (let i = 0; i < l - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1], p0 = i > 0 ? pts[i - 1] : p1.map((v, k) => 2 * v - p2[k]), p3 = i + 2 < l ? pts[i + 2] : p2.map((v, k) => 2 * v - p1[k]);
    let dt0 = d2(p0, p1) ** 0.25, dt1 = d2(p1, p2) ** 0.25, dt2 = d2(p2, p3) ** 0.25;
    if (dt1 < 1e-4) dt1 = 1; if (dt0 < 1e-4) dt0 = dt1; if (dt2 < 1e-4) dt2 = dt1;
    for (let j = 0; j < perSeg; j++) { const t = j / perSeg; out.push([0, 1, 2].map(k => crSeg(p0[k], p1[k], p2[k], p3[k], dt0, dt1, dt2, t))); }
  }
  out.push(pts[l - 1].slice());
  return out;
}
export const polyLength = poly => poly.reduce((s, p, i) => i ? s + Math.sqrt(d2(p, poly[i - 1])) : 0, 0);
// a polyline resampled at an even step along its length (tray units), ends kept
export function resample(poly, step = 0.04) {
  const L = polyLength(poly), n = Math.max(2, Math.ceil(L / step)), out = [poly[0].slice()];
  let i = 1, acc = 0;
  for (let k = 1; k < n; k++) {
    const target = L * k / n;
    while (i < poly.length - 1 && acc + Math.sqrt(d2(poly[i], poly[i - 1])) < target) { acc += Math.sqrt(d2(poly[i], poly[i - 1])); i++; }
    const seg = Math.sqrt(d2(poly[i], poly[i - 1])) || 1, u = (target - acc) / seg;
    out.push(poly[i - 1].map((v, c) => v + (poly[i][c] - v) * u));
  }
  out.push(poly.at(-1).slice());
  return out;
}
const r4 = p => p.map(v => +v.toFixed(4));
const curve = (pts, step = 0.04) => resample(catmullRom(pts), step).map(r4);
// the fan row's side channels: the gaps between the outer fan groups and the inner fans (NVL_FANS), and its front and rear faces
const FAN_Z0 = Math.min(...NVL_FANS.map(f => f.z - f.d / 2)), FAN_Z1 = Math.max(...NVL_FANS.map(f => f.z + f.d / 2));
export const NVL_SIDE_CHANNEL = (() => { const i = NVL_FANS.find(f => f.x > 0 && f.x < 0.6), o = NVL_FANS.find(f => f.x > 0.6 && f.x < 1.2); return { x: +(((i.x + i.w / 2) + (o.x - o.w / 2)) / 2).toFixed(4), w: +((o.x - o.w / 2) - (i.x + i.w / 2)).toFixed(4), z0: FAN_Z0, z1: FAN_Z1 }; })();
function nvlCables(F) {
  const DL = DENSILINK, CH = NVL_SIDE_CHANNEL.x, IO = F.io, y0 = NVL_MEZZ.top + DL.header.h + DL.plug.h, hz = DL.z;
  const plugZ = +(F.dpuCard.z0 + 0.005 - MCIO.plug.out - MCIO.plug.relief).toFixed(4), plugY = +(F.dpuCard.y + 0.01 + MCIO.ra8.cl).toFixed(4);
  const termZ = +(F.cageZ - 0.25 - DL.term.d).toFixed(4);
  // NIC to cage, two per NIC. Each NIC's pair follows one centerline and runs either side of it, a fixed distance apart across
  // the direction of travel (the headers' pitch at the mezzanine, side by side in the bundle, either side of the cage at the
  // front), so the two never close up on a turn: up out of the headers under the boots, over forward; the side's inner NIC
  // drops straight to the lower row of the fan row's side channel, its outer NIC runs forward first, then across over it into
  // the upper row; out of the fan row, both pairs turn outward through the module's rear notch, down onto its floor and forward
  // to the cage's rear. The inner NIC's pair carries its slack as a shallow outward bow along the module floor (research note
  // Q5: the cables run 0.45-0.6 m, longer than the straight route).
  const pairs = NVL_NIC.map(([nx], i) => {
    const s = Math.sign(nx), inner = Math.abs(nx) < 1, ry = DL.rows[inner ? 0 : 1], cg = F.cageX[i], C = s * CH;
    const approach = inner ? [[nx + s * 0.03, 0.31, -0.62], [nx + s * 0.09, 0.2, -0.44], [C, ry + 0.012, -0.27]]
      : [[nx - s * 0.01, 0.345, -0.64], [nx - s * 0.3, 0.33, -0.5], [C + s * 0.16, ry + 0.05, -0.34], [C, ry + 0.005, -0.2]];
    // in the module the outer NIC's pair stays up over the inner NIC's until it is clear of it, then drops to the floor
    const module = inner ? [[C + s * 0.3, ry, 0.88], [cg + s * 0.05, F.cageY, 1.35], [cg + s * 0.15, F.cageY, 1.9], [cg + s * 0.05, F.cageY, 2.45]]
      : [[C + s * 0.3, ry, 0.88], [C + s * 0.62, 0.216, 1.1], [cg - s * 0.14, 0.195, 1.36], [cg, F.cageY, 1.66]];
    const pts = [[nx, y0, hz], [nx, y0 + 0.05, hz], [nx, y0 + 0.1, hz], [nx, y0 + 0.152, hz + 0.055], ...approach, [C, ry, FAN_Z0 - 0.05], [C, ry, 0.08], [C, ry, 0.3], [C, ry, FAN_Z1 + 0.03], [C + s * 0.12, ry + 0.003, 0.7],
      ...module, [cg, F.cageY, 2.95], [cg, F.cageY, termZ]].map(r4);
    return { nic: i, s, inner, cg, pts, poly: resample(catmullRom(pts), 0.02) };
  });
  // each cable: its pair's centerline offset across the plan direction of travel (W, the horizontal normal; +x where the pair
  // rises vertically); half-spacing DL.dx at the headers, DL.col in the side channel, DL.slot at the cage
  const offsetAlong = (poly, side, z0, z1, z2) => {
    let w = [1, 0];
    return poly.map((p, j) => {
      const a = poly[Math.max(j - 1, 0)], b = poly[Math.min(j + 1, poly.length - 1)], tx = b[0] - a[0], tz = b[2] - a[2], h = Math.hypot(tx, tz), L = Math.hypot(tx, b[1] - a[1], tz);
      if (h > 0.4 * L && (tz / h) * w[0] - (tx / h) * w[1] > 0) w = [tz / h, -tx / h];   // where the run is not near vertical, and never flipping
      const z = p[2], ease = (u, v, t) => u + (v - u) * (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
      const off = z < z1 ? ease(DL.dx, DL.col, (z - z0) / (z1 - z0)) : ease(DL.col, DL.slot, (z - z2) / 0.4);
      return [p[0] + side * off * w[0], p[1], p[2] + side * off * w[1]];
    });
  };
  const densilink = pairs.flatMap(P => [0, 1].map(k => {
    const side = k ? 1 : -1, hx = +(NVL_NIC[P.nic][0] + side * DL.dx).toFixed(4), mx = +(P.cg + side * DL.slot).toFixed(4);
    const poly = resample(offsetAlong(P.poly, side, -0.62, FAN_Z0 - 0.05, 1.1)).map(r4);
    poly[0] = [hx, +y0.toFixed(4), hz]; poly[poly.length - 1] = [mx, F.cageY, termZ];
    return { kind: 'densilink', nic: P.nic, k, row: P.inner ? 'low' : 'high', head: [hx, hz], cage: [mx, termZ], r: DL.r, pair: P.pts, poly };
  }));
  // each BlueField-3's x16 host link: one round braided cable carrying two MCIO x8 (SemiAnalysis' "MCIO x16"), split at each end
  // under a heat-shrink boot into two legs, one per 8X plug. From the board's inner strip (the rear leg passes beside the front
  // plug) forward and in, through the fan row's center channel over the DC and 12 V cables (the side channels carry only the
  // DensiLink bundles, as the photo shows the gaps), out ahead of the fans and outward behind the bus converter (not over its
  // fins), over the NIC bundle where it turns into the module's notch, and on over the NIC cables to the card's rear edge, where
  // the legs part to its two right-angle receptacles.
  const BU = MCIO.bundle, yp = +(NVL_FLOOR_Y + 0.02 + MCIO.plug.top).toFixed(4), CC = 0.125, CY = 0.27;
  const host = F.dpuHost.map((h, d) => {
    const s = Math.sign(h.board[0][0]), [[bx, zA], [, zB]] = h.board, [[far], [near]] = h.card;
    const m1 = [s * 0.2, 0.275, -0.98], m2 = [s * 1.5, 0.27, 1.66];
    const trunk = [m1, [s * 0.17, 0.275, -0.62], [s * CC, CY, FAN_Z0 - 0.05], [s * CC, CY, 0.08], [s * CC, CY, 0.3], [s * CC, CY, FAN_Z1 + 0.03],
      // in the module along its inner wall, beside the small board that stands there on GB200 (12/26/2026)
      [s * 0.3, 0.262, 0.585], [s * 0.5, 0.29, 0.62], [s * 0.74, 0.335, 0.7], [s * 0.9, 0.34, 0.88], [s * 0.945, 0.3, 1.1], [s * 0.96, 0.236, 1.34], [s * 1.05, 0.216, 1.52], [s * 1.28, 0.228, 1.64], m2].map(r4);
    const legs = [
      [[bx, yp, zA], [bx, yp + 0.025, zA], [s * 0.2, 0.295, zA + 0.06], [s * 0.155, 0.295, -1.22], [s * 0.165, 0.285, -1.1], m1],      // board, rear (A)
      [[bx, yp, zB], [bx, yp + 0.025, zB], [bx, 0.282, zB + 0.06], [s * 0.235, 0.28, -1.1], m1],                                     // board, front (B)
      [m2, [s * 1.44, 0.285, 1.77], [near, 0.272, 1.88], [near, plugY, plugZ]],                                                      // card, near
      [m2, [s * 1.61, 0.285, 1.77], [far, 0.272, 1.88], [far, plugY, plugZ]],                                                        // card, far
    ].map(L => L.map(r4));
    const [pA, pB, pN, pF] = legs.map(L => curve(L)), pT = curve(trunk);
    // each x8, plug to plug: the rear board leg and the near card leg, the front and the far
    const x8 = [[pA, pT, pN], [pB, pT, pF]].map(parts => parts.flatMap((q, j) => j ? q.slice(1) : q));
    return { kind: 'mcio16', dpu: d, cpu: h.cpu, board: h.board, card: [near, far], r: BU.x16, legR: BU.x8, trunk: pT, legs: [pA, pB, pN, pF], x8, splits: [m1, m2] };
  });
  // the E1.S drives' x4 links, one 6 mm braided MCIO 4X cable each from the backplane housing's rear face. GB200: back, out over
  // the module's low inner wall and forward into the card's rear edge. GB300: back over the PDB beside its converters (the left
  // outer one over the PDB's left edge), side by side through the fan row's center channel above the host cable, back between
  // the superchip boards, then out over the receptacles and behind the DensiLink heads to the mezzanine beside its ConnectX-8 (the
  // outer NIC's passing in front of the inner NIC's receptacle). Rerouted 12/26/2026 (close-up review D4): see below.
  const DC = F.driveConn;
  const drive = F.storage.map((st, k) => {
    const x = DC.x[k], start = [x, +(DC.y + 0.005).toFixed(4), +(DC.z - 0.11).toFixed(4)], [lx, lz] = st.land, s = Math.sign(lx);
    let pts;
    if (st.to === 'dpu') {
      // ahead of the small board, side by side: the farther receptacle's cable turns in first, the nearer one's ahead of it
      const far = st.lane === 1, zt = far ? 1.58 : 1.72, yt = far ? 0.325 : 0.3;
      pts = [start, [x, far ? 0.25 : 0.23, 2.08], [s * (far ? 0.6 : 0.76), yt, far ? 1.74 : 1.86], [s * 0.93, yt, zt], [lx - s * 0.04, yt, zt + 0.02], [lx, yt - 0.01, zt + 0.08], [lx, 0.27, 1.88], [lx, plugY, plugZ]];
      // the drive nearest its card carries its slack as a low bow in the center bay, under the other's cable
      if (!far && s < 0) pts.splice(1, 3, [x + 0.01, 0.19, 2.08], [-0.67, 0.225, 1.8], [-0.65, 0.245, 1.6], [-0.69, 0.25, 1.48], [-0.76, 0.25, 1.455], [-0.82, 0.255, 1.54], [-0.92, 0.27, 1.7]);
    } else {
      // Two a side: stacked between the 48 V cables and that side's converter (NVIDIA's top view keeps the orange pair in sight), across
      // ahead of the fans and back through the fan row's side channel over the DensiLink bundle, then straight back under the hoses to the
      // gap beside the inner NIC's cover: nothing runs over a cover, so the cooling layer lifts clear. The outer NIC's goes on out along the
      // covers' front edge. On the right they pass over the BlueField-3's host cable ahead of the fans.
      const outer = Math.abs(NVL_NIC[st.index][0]) > 1, top = +(NVL_MEZZ.top + MCIO.plug.top).toFixed(4), m = L => L.map(([a, b, c]) => [s * a, b, c]);
      const front = s < 0
        ? (outer ? [start, [x + 0.02, 0.2, 2.13], [-0.45, 0.255, 2.0], [-0.2, 0.262, 1.87], [-0.088, 0.25, 1.68], [-0.088, 0.24, 1.3], [-0.09, 0.25, 0.92], ...m([[0.24, 0.31, 0.68], [0.48, 0.335, 0.62], [0.68, 0.325, 0.56]])]
          : [start, [x + 0.03, 0.17, 2.13], [-0.2, 0.17, 1.98], [-0.088, 0.17, 1.75], [-0.088, 0.17, 1.3], [-0.09, 0.18, 0.92], ...m([[0.17, 0.235, 0.66], [0.4, 0.27, 0.555], [0.58, 0.295, 0.535]])])
        : (outer ? [start, [x + 0.02, 0.24, 2.13], [0.3, 0.36, 1.96], [0.327, 0.396, 1.72], [0.327, 0.338, 1.4], [0.327, 0.33, 0.88], [0.4, 0.39, 0.69], [0.56, 0.395, 0.6], [0.69, 0.35, 0.535]]
          : [start, [x + 0.01, 0.2, 2.15], [0.06, 0.32, 2.02], [0.24, 0.335, 1.84], [0.327, 0.318, 1.66], [0.327, 0.255, 1.4], [0.327, 0.253, 0.88], [0.345, 0.354, 0.63], [0.45, 0.362, 0.55], [0.6, 0.32, 0.53]]);
      const xch = outer ? 0.755 : 0.686, back = outer ? 0.866 : 0.8;
      pts = [...front, ...m([[xch, 0.3, 0.42], [xch, 0.3, FAN_Z0 - 0.02], [outer ? 0.822 : 0.742, 0.324, -0.24], [outer ? 0.866 : 0.795, 0.35, outer ? -0.4 : -0.36], [outer ? 0.868 : 0.806, outer ? 0.334 : 0.324, -0.53], [back, 0.326, -0.64], [back, 0.33, -0.78],
        ...(outer ? [[0.93, 0.33, -0.895], [1.05, 0.33, -0.92], [1.17, 0.33, -0.922], [1.225, 0.332, -0.99]] : [[0.795, 0.335, -0.94]])]), [lx, top + 0.014, lz + 0.045], [lx, top, lz]];
    }
    pts = pts.map(r4);
    return { kind: 'mcio4', drive: k, to: st.to, index: st.index, from: [x, start[2]], land: st.land, r: BU.x4, pts, poly: curve(pts) };
  });
  // cable ties (the photo: one round each bundle at the fan gap, more along the run): round each side's 2 x 2 DensiLink bundle
  // just behind the fan row, and round each NIC's pair on the module floor before the cage. Each: the band's inside box in x
  // and y (just clear of the cables), at z.
  const at = (poly, z) => { for (let j = 1; j < poly.length; j++) if ((poly[j - 1][2] - z) * (poly[j][2] - z) <= 0) { const u = (z - poly[j - 1][2]) / ((poly[j][2] - poly[j - 1][2]) || 1); return poly[j - 1].map((v, c) => v + (poly[j][c] - v) * u); } return null; };
  const tie = (cables, z) => { const q = cables.map(c => at(c.poly, z)), m = DL.r + 0.0015; return { z, x0: +(Math.min(...q.map(p => p[0])) - m).toFixed(4), x1: +(Math.max(...q.map(p => p[0])) + m).toFixed(4), y0: +(Math.min(...q.map(p => p[1])) - m).toFixed(4), y1: +(Math.max(...q.map(p => p[1])) + m).toFixed(4) }; };
  const ties = [...[-1, 1].map(s => tie(densilink.filter(c => Math.sign(NVL_NIC[c.nic][0]) === s), +(FAN_Z0 - 0.07).toFixed(4))),
    ...NVL_NIC.map((_, i) => tie(densilink.filter(c => c.nic === i), 1.97))];
  return { densilink, host, drive, ties, plugZ, plugY, termZ };
}
export const NVL_FRONT = { gb200: nvlFront([-1, 1], 'dpu'), gb300: nvlFront([1], 'nic') };
// What the Blender hand-off (export-native-reference.mjs -> rack-tray-layout.json) carries of the front: all of it but the cables,
// of which build-compute.py needs the braided cables' polylines and radii (it rebuilds their sleeves; the rest it takes as drawn).
export const nvlFrontForBlender = () => Object.fromEntries(Object.entries(NVL_FRONT).map(([a, F]) => [a, { ...F,
  cables: { termZ: F.cables.termZ, densilink: F.cables.densilink.map(({ nic, k, r, poly }) => ({ nic, k, r, poly })),
    mcio: [...F.cables.host.flatMap(h => [{ r: h.r, poly: h.trunk }, ...h.legs.map(poly => ({ r: h.legR, poly }))]), ...F.cables.drive.map(({ r, poly }) => ({ r, poly }))] } }]));
// Rear: one NVLink connector behind each GPU (SemiAnalysis: each GPU to its own Paladin HD connector), the busbar clip at the
// center, and two quick disconnects at the rear corners: the cold inlet on the left, the hot outlet on the right (NVIDIA's top
// view: "Cold water inlet", "Hot water outlet"). The rack's two corner manifolds mate with them.
export const NVL_REAR = { connectorX: NVL_GPU.map(([x]) => x), connectorZ: NVL_ZB + 0.18, qd: { inlet: -1.96, outlet: 1.96, y: 0.22 } };
NVL_REAR.manifoldX = [NVL_REAR.qd.inlet, NVL_REAR.qd.outlet];
// The coolant path, tray frame. walls: from each rear quick disconnect along its side wall into the manifold block.
// 12/26/2026 (close-up review L4.6, NVIDIA's top view at full size): each board has two light gray hoses. The long one brings the
// cold water: along the middle of the board over Grace's cover to the block at the end of the bar between the two GPU covers.
// The short one takes the warm water from a block in the middle of Grace's cover. Both boards are the same board, not mirrored.
// The left board's long hose starts at the cold block's front coupler and the right board's short hose ends at the warm block's;
// the other two reach across the tray on the cross pipes. Under the covers the water runs over the two GPUs, then Grace and the NICs
// (representative). They pass over the NIC cables where those lie lowest and stay a hose's width from every cable, plug and tie:
// cooling-lift.test.ts measures it.
//   sup, ret   the whole course of the beads; hoseSup, hoseRet: the drawn hose (its first and last control points) in it
//   cross      the cross pipe that carries this board's far side, coupler to hose
export const NVL_HOSE_R = 0.05;
export function nvlHose(bx) {
  const s = Math.sign(bx), M = NVL_MANIFOLD, C = M.coupler, K = M.cross, cap = C.collar[0], r = v => +v.toFixed(4), P = L => L.map(p => p.map(r));
  const gz = NVL_GPU[0][1], cz = NVL_CPU[0][1], [xL, xR] = NVL_GPU.filter(([x]) => Math.sign(x) === s).map(([x]) => x), yG = 0.345, yN = 0.42, yC = 0.3;
  const long = s > 0
    ? [[0.66, 0.335, -0.36], [0.79, yN, -0.58], [0.85, yN, -0.8], [0.93, yN, -1.0], [1.0, yN, -1.22], [1.04, 0.36, -1.5], [bx + 0.01, yG, -1.8], [bx + 0.01, yG, -2.5]]
    : [[-1.02, 0.31, -0.235], [-0.94, 0.4, -0.27], [-0.875, 0.445, -0.39], [-0.88, 0.44, -0.52], [-0.98, 0.43, -0.68], [-1.12, 0.43, -0.85], [-1.17, 0.433, -1.05], [-1.14, yN, -1.28], [-1.075, 0.36, -1.52], [bx + 0.01, yG, -1.85], [bx + 0.01, yG, -2.5]];
  const short = s > 0
    ? [[1.22, yG, -1.84], [1.26, 0.36, -1.5], [1.3, 0.41, -1.28], [1.3, yN, -1.06], [1.21, 0.43, -0.85], [1.05, 0.43, -0.67], [0.94, 0.43, -0.52], [0.92, 0.43, -0.4], [0.96, 0.395, -0.27], [1.04, 0.31, -0.235]]
    : [[-0.86, yG, -1.84], [-0.87, 0.36, -1.5], [-0.88, 0.41, -1.28], [-0.87, yN, -1.02], [-0.79, yN, -0.8], [-0.69, yN, -0.58], [-0.54, 0.375, -0.42], [-0.4, 0.22, -0.32]];
  const [wx, wz] = K.drop.warm, [kx, kz] = K.drop.cool, y0 = K.y;
  // the drawn hose's end at its manifold: into a coupler, or down onto a cross pipe
  const from = s > 0 ? [[kx, y0 + 0.04, kz], [r(kx + 0.01), 0.16, kz], [0.48, 0.26, -0.41]] : [[-cap, C.y, C.z[0]], [-1.11, 0.18, -0.262]];
  const to = s > 0 ? [[1.11, 0.18, -0.262], [cap, C.y, C.z[0]]] : [[-0.345, 0.16, -0.293], [wx, y0 + 0.04, wz]];
  const hoseSup = P([...from, ...long]), hoseRet = P([...short, ...to]);
  // under the covers: along the bar to the right GPU, straight across both; off the left one down its middle and in to Grace
  const x0 = hoseRet[0][0], zi = r(gz + 0.12), zo = r(gz - 0.12), zg = r((gz + 0.5 + cz - 0.45) / 2);
  const sup = P([...hoseSup, [bx, yC, -2.62], [bx, yC, zi], [xR, yC, zi], [xR, yC, zo], [xL, yC, zo]]);
  const ret = P([[xL, yC, zo], [xL, yC, zg], [x0, yC, zg], [x0, yC, cz - 0.12], ...hoseRet]);
  const cross = s > 0 ? P([[-cap, C.y, C.z[1]], [-1.08, 0.15, C.z[1]], [-0.98, y0, -0.47], [kx - 0.1, y0, kz], [kx, y0, kz], [kx, y0 + 0.04, kz]])
    : P([[wx, y0 + 0.04, wz], [wx, y0, wz], [wx + 0.1, y0, wz], [0.92, y0, wz], [1.06, 0.13, -0.42], [cap, C.y, C.z[1]]]);
  return { sup, ret, hoseSup, hoseRet, cross, crossKind: s > 0 ? 'cool' : 'warm' };
}
/** The wall pipe on one side: from the rear quick disconnect along the wall into the manifold block's rear face. */
export function nvlWallTube(side) {
  const x = side < 0 ? NVL_REAR.qd.inlet : NVL_REAR.qd.outlet, M = NVL_MANIFOLD, y = NVL_REAR.qd.y, end = M.z - M.d / 2 + 0.05;
  const pts = side > 0 ? [[x, y, NVL_ZB - 0.02], [x, y, -3.35], [2.07, y, -3.0], [2.07, y, -1.1], [2.03, 0.19, -0.8], [2.03, 0.18, end]]
    : [[x, y, NVL_ZB - 0.02], [x, y, -3.35], [-1.99, y, -3.0], [-2.07, y, -2.0], [-2.07, y, -1.1], [-2.03, 0.19, -0.8], [-2.03, 0.18, end]];
  return side < 0 ? pts : pts.slice().reverse();    // inlet: rear to the block; outlet: the block to the rear
}
export const NVL_WALL_R = 0.058;
