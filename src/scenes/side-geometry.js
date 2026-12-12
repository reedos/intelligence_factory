// Pure geometry for the side levels, free of THREE and the DOM so the unit tests can check it (side-geometry.test.ts).
// World unit = 1 cm.

// ---------- the CPO package ----------
// exact unit vectors per side (never cos/sin of multiples of pi/2, whose tiny remainders once sent 15 of 18
// connectors off the package edge): out points away from the ASIC, tan runs along the side
export const OUT = [[1, 0], [0, 1], [-1, 0], [0, -1]], TAN = OUT.map(([x, z]) => [-z, x]);
// The switch die of each design, as half extents [x, z]; taps follow its edge, kept TAP_EDGE off its corners.
//   mzm   Representative 24 mm square face, not a measured vendor die (ASIC_HALF). Keep the drawn monolithic die
//         within a conventional lithography field.
//   ring  NVIDIA's package photo (below) shows a die wider than deep on a substrate wider than deep: read 12/04/2026
//         from the photo turned square, about 2.2 x 1.65 cm on about 2.7 x 2.28 cm at this drawing's scale (a
//         blurred photo, about ±0.08 cm; the scale, a 2.7 cm wide substrate, is representative: NVIDIA publishes
//         neither size). Its long edges face the two sides that hold a pair of subassemblies.
//         Until 12/04/2026 both designs shared the square die, on a 2.7 cm square substrate in this one (Reed, asked
//         whether to make the chip rectangular like NVIDIA's: "Yes").
export const ASIC_HALF = 1.2, TAP_EDGE = 0.2, TAP_MAX = ASIC_HALF - TAP_EDGE, ELS_LANES = 32;
export const ASIC_DIE = { ring: [1.1, 0.825], mzm: [ASIC_HALF, ASIC_HALF] };
// A die's or substrate's half extent across a side (toward its engines) and along it.
/** @param {number[]} h [x, z] half extents @param {number} side */
export const halfOut = (h, side) => h[side % 2];
/** @param {number[]} h [x, z] half extents @param {number} side */
export const halfAlong = (h, side) => h[1 - side % 2];
// The six optical subassemblies (OSAs), placed as NVIDIA's own pictures show them: the Quantum-X Photonics package
// photo (nvidia-cpo-industry-collaboration-blog, figure 1) and the Hot Chips 2025 render (nvidia-cpo-hotchips-2025,
// slide 13). Both show a pinwheel with 180° rotational symmetry, not a mirror-symmetric ring: two opposite sides
// hold two subassemblies, the other two one each, every one shifted toward the same corner going round.
// Read 12/04/2026 (Reed: "the placement of the light engines does not match with the picture", then "the two light
// engine frames that are side by side are flush with respect to one another" and "the little notch ... facing the
// switch, seems to wedge in with the light engine on the side of it"; research/unreal-carryback-2026-12-03.md
// sections 32 and 33) from the photo turned truly square to the lids (22.3° in all; an earlier reading 6° short of
// that made a pair look staggered) and scaled on the chip's substrate (695 px for this drawing's 2.7 cm; a blurred
// photo, about ±0.08 cm). All six subassemblies are one part, 2.43 cm long and 1.60 cm deep:
//   along its side   a pair's two are centered 1.42 cm one way and 1.04 cm the other way from the chip's middle (they
//                    touch, in one line), a single one 0.12 cm off the middle: a slight pinwheel
//   across it        every one stands about a quarter centimeter off the substrate, which is about 2.7 x 2.28 cm
//                    (the photo reads 0.21 to 0.27 cm; drawn 0.245 for a pair and 0.27 for a single): the ring is
//                    6.4 x 6.0 cm (the photo's, 6.6 x 6.0) and a single's end reaches the pair's chip-side edge,
//                    beside that lid's tab. (For a few hours on 12/04/2026 the chip was still square, and the pairs
//                    were drawn against it to stand where they do now.)
//   the engines      three in a row in a window in the lid's outer half (the render), their centers about 1.05 cm
//                    from the lid's chip-side edge; in the photo a black fiber connector sits over each window
// The chip's own substrate, half extents [x, z] (the photo; not dimensioned by NVIDIA): a border of about 0.25 cm at
// the die's short edges and 0.3 cm at its long ones, where the photo shows a row of bright pads this drawing omits.
export const ASIC_SUB = [1.35, 1.14];
// A subassembly: L along the side, D across it; its three engines sit `pitch` apart along the side, their row's
// middle `engT` along from the subassembly's (the window lies between a narrow and a wide arm) and `engR` outward of
// its center (1.05 cm from its chip-side edge).
export const OSA = { L: 2.43, D: 1.6, pitch: 0.5, engR: 0.25, engT: 0.065 };
// How far a subassembly's chip-side edge stands off the substrate: a pair's, a single's.
export const OSA_GAP = { pair: 0.245, single: 0.27 };
const cm4 = v => Math.round(v * 1e4) / 1e4;   // sums of decimals, kept exact to the micron
const OSA_PAIR = cm4(halfOut(ASIC_SUB, 1) + OSA_GAP.pair + OSA.D / 2), OSA_SINGLE = cm4(halfOut(ASIC_SUB, 0) + OSA_GAP.single + OSA.D / 2), OSA_T = -0.12;
// [side, offset along it, center radius]: six subassemblies of three engines, in a 180° pinwheel
export const SUBS = [[3, -1.42, OSA_PAIR], [3, 1.04, OSA_PAIR], [1, -1.42, OSA_PAIR], [1, 1.04, OSA_PAIR], [0, OSA_T, OSA_SINGLE], [2, OSA_T, OSA_SINGLE]];
// A subassembly's footprint in package [x, z]: [x0, z0, x1, z1].
/** @param {number[]} sub [side, offset along it, center radius] @returns {number[]} */
export const osaRect = sub => {
  const [side, t0, r] = sub, o = OUT[side], tn = TAN[side], c = [o[0] * r + tn[0] * t0, o[1] * r + tn[1] * t0];
  const hx = Math.abs(o[0]) * OSA.D / 2 + Math.abs(tn[0]) * OSA.L / 2, hz = Math.abs(o[1]) * OSA.D / 2 + Math.abs(tn[1]) * OSA.L / 2;
  return [c[0] - hx, c[1] - hz, c[0] + hx, c[1] + hz];
};
// where an engine's traffic reaches the ASIC's SerDes edge: along the facing edge, never past its corner. The taps of
// one side spread over the edge in the same order as their engines (scaled by the side's widest engine offset,
// tMax), so the buses fan out without crossing and no two engines share a tap (design rules 2 and 6; before
// 10/01/2026 two engines per long side clamped onto one corner tap).
// On a die that is not square the spread is the facing edge's own (its half length less TAP_EDGE).
/** @param {number[]} h the die's [x, z] half extents */
const tapOn = h => e => {
  const max = halfAlong(h, e.side) - TAP_EDGE, r = halfOut(h, e.side), t = max * e.t / (e.tMax || Math.max(Math.abs(e.t), max));
  return [OUT[e.side][0] * r + TAN[e.side][0] * t, OUT[e.side][1] * r + TAN[e.side][1] * t];
};
export const asicTap = tapOn(ASIC_DIE.ring);
// The external laser sources (ELS) at the front panel (+x): five per package (18 serve the switch's four, NVIDIA via
// Lambda), each a long pluggable about the size of an OSFP transceiver, as NVIDIA's Hot Chips 2025 slide 14 shows its
// ELS module (a long module with a pull tab). Body width 22.58 mm and about 100 mm long, as in the OIF ELSFP class
// (naddod-elsfp-datasheet, a third-party module: NVIDIA's own dimensions are not published); its height is
// representative. The laser exit faces the package at x0; the body runs out to the panel, its pull tab outside.
export const ELS = { x0: 7.3, len: 10.0, w: 2.258, h: 1.0, y: 1.5, pitch: 2.55, panel: 16.6 };
// Each engine takes its light from the module nearest its own z, four engines (32 transmit lanes, NVIDIA) at most per
// module: engines are ranked front to back and dealt out in fours from the front module, so a fiber's run round the
// package stays short (design rule 5).
export const ELS_Z = [-2, -1, 0, 1, 2].map(k => k * ELS.pitch);
/** @template {{ z: number, x: number, els: number, elsSlot: number, elsZ: number }} T @param {T[]} list @param {number} perModule @param {number[]} zs @returns {T[]} */
function dealLasers(list, perModule, zs = ELS_Z) {
  const order = list.map((e, i) => [e, i]).sort((a, b) => b[0].z - a[0].z || b[0].x - a[0].x);
  order.forEach(([e], k) => { e.els = zs.length - 1 - Math.floor(k / perModule); e.elsSlot = k % perModule; e.elsZ = zs[e.els]; });
  return list;
}
// where its connector sits: on the package edge, in line with the engine; data and laser fibers both use it
export const edgeConnOf = (e, SUB) => [OUT[e.side][0] * (SUB / 2 + 0.2) + TAN[e.side][0] * e.t, OUT[e.side][1] * (SUB / 2 + 0.2) + TAN[e.side][1] * e.t];
// engines, in a fixed order, each with its side, its offset along the side, its radius and its position
export function engineLayout() {
  const list = [];
  for (const [side, t0, rSub] of SUBS) for (let k = 0; k < 3; k++) {
    const t = t0 + OSA.engT + (k - 1) * OSA.pitch, r = rSub + OSA.engR, out = OUT[side], tan = TAN[side];
    list.push({ side, t, out, tan, rot: side * Math.PI / 2, r, x: out[0] * r + tan[0] * t, z: out[1] * r + tan[1] * t, sub: [side, t0, rSub], tMax: 0, els: 0, elsSlot: 0, elsZ: 0 });
  }
  for (const e of list) e.tMax = Math.max(...list.filter(o => o.side === e.side).map(o => Math.abs(o.t)));
  return dealLasers(list, ELS_LANES / 8);
}
// each laser module lights 32 transmit lanes (NVIDIA), four engines of eight: 18 engines need four and a half
export const elsOf = i => Math.floor(i / (ELS_LANES / 8));
export const ELS_COUNT = ELS_Z.length;

// Fiber attach (NVIDIA: "COUPE uLens with surface coupling", Hot Chips 2025 slide 14; "wafer-level integration of
// micro-lenses", the collaboration blog): light leaves each engine from the top of its photonic die, through a
// micro-lens array on the strip the electronic die leaves uncovered (CPO_EIC), into a fiber block sitting on it; the
// fibers leave that block level, outward. Radii relative to the engine center; FIBER_Y is the fibers' height there.
export const FIBER_EXIT = 0.34, FIBER_Y = 1.775, FIBER_PITCH = 0.024, CW_T0 = 0.23;
// Representative fan-out, not a vendor harness drawing. Data fibers continue
// outward toward omitted front-panel ports; lower CW fibers terminate only at
// their assigned engine. Separate elevations prevent an apparent optical bus.
export function cpoFiberRoutes(e, i) {
  const { out, tan, side } = e;
  const point = (r, y, t) => [out[0] * r + tan[0] * t, y, out[1] * r + tan[1] * t];
  const exit = e.r + FIBER_EXIT, over = exit + 0.7;      // out of the fiber block, then over the retainer (a 3 mm bend needs the run)
  const data = Array.from({ length: 16 }, (_, j) => {
    const t = e.t + (j - 7.5) * FIBER_PITCH;
    return [point(exit, FIBER_Y, t), point(over, FIBER_Y - .03, t), point(5.4, 1.2, t),
      point(6.1, 1.2, t), point(6.8, 2.35, t), point(7.6, 2.35, t)];
  });
  const cw = Array.from({ length: 2 }, (_, j) => {
    const r = 5.94 + i * .032 + j * .013, y = .35 + i * .04 + j * .02;
    const lz = (e.elsZ ?? ELS_Z[elsOf(i)]) + ((e.elsSlot ?? i % 4) - 1.5) * .10 + (j - .5) * .028;
    const t = e.t + CW_T0 + j * FIBER_PITCH;
    // Descend outside the complete perimeter fan-out, then enter the assigned
    // elevation horizontally. A diagonal descent to r crosses other fibers.
    // An engine on the panel side (side 0) takes its fiber straight across from its module at its own height, no
    // short jog along the package edge (that tightened the bends); the others run round the outside.
    const end = point(r, y, t), pts = [[7.24, ELS.y, lz], [7.0, y, lz]];
    // (unless its module stands well to one side of it, 12/04/2026: the straight run is then a long diagonal and the
    // engine's second fiber crosses the first one's drop at the module; it comes in level and turns along the edge)
    if (side !== 0 || Math.abs(lz - t) > 0.6) pts.push([r, y, lz]);
    if (side === 1 || side === 3) pts.push([r, y, side === 3 ? -r : r]);
    if (side === 2) pts.push([r, y, r], [-r, y, r]);
    pts.push(end, point(5.4, 1.2, t), point(over, FIBER_Y - .03, t), point(exit, FIBER_Y, t));
    return pts;
  });
  return { tx: data.slice(0, 8), rx: data.slice(8), cw };
}

// ---------- the CPO level's two packages (Reed, 10/01/2026) ----------
// A toggle shows two shipping designs, each in its own package:
//   ring  NVIDIA-style: the Quantum-X package above (six subassemblies of three engines), each engine an electronic
//         die stacked on a micro-ring photonic die (TSMC COUPE), its fibers surface-coupled through micro-lenses
//   mzm   Broadcom-style: a 51.2T Bailly-class package, eight 6.4T engine tiles in four corner pods of two around a
//         Tomahawk 5-class switch chip (Broadcom, Hot Chips 2024), each a photonic die with segmented Mach-Zehnder
//         modulators (the write-ups of Broadcom's ISSCC 2026 paper 23.4) flip-chipped on a fan-out package that embeds
//         its electronic die (Hot Chips 2024 slide 13); 400G FR4 ports, four wavelengths a fiber
// Every engine follows the signal path: its electrical edge (frame x = 0, local -x) faces the switch chip, where the
// package traces arrive; its fiber edge (frame x = W, local +x) faces the package edge, where the fibers leave. In
// both designs each driver block sits directly over the modulator it drives and each TIA over its photodiode, in
// lane order, as face-to-face bonding places them. Pure data, read by side-cpo.js, cpo-bailly.js, the faces
// (cpo-variants.js) and tools/blender/build-cpo.py (through link-layout.json, written by
// tools/blender/export-cpo-layout.mjs). Positions are representative, not floorplans.
export const CPO_VARIANTS = ['ring', 'mzm'];
const lanes8 = f => Array.from({ length: 8 }, (_, i) => f(i));
const txRow = i => 50 + i * 20, rxRow = i => 214 + i * 20;
// Each engine's photonic die, in package cm, and its drawing frame in px (one px scale per die, isotropic).
// The ring engine is about a fifth of the switch die's width (NVIDIA's Hot Chips 2025 render, slide 13: three
// near-square engines per subassembly; hardware audit 10/30/2026). It was 1.35 × 0.95 cm, about twice that.
export const CPO_DIE = { ring: { L: .62, W: .465, fw: 512, fh: 384 }, mzm: { L: 1.6, W: 1.0, fw: 480, fh: 300 } };
// The ring engine's exploded detail: the same drawn size as before the engines shrank, so drawn larger (5.4×).
export const RING_DETAIL = { s: 5.4, DX: -11.4, DY: 1.4, DZ: -8.4, FB: .3 };   // FB: the fibers' height over the fiber strip
// The ring engine, as side-kit's RING draws it: one lane per fiber, each lane's ring above its own waveguide, the
// eight in a straight row across the lanes with their drivers in a row above them, each bond pad beside its ring
// (RING.bondAt); the photodiodes toward the fiber strip, where the receive waveguides arrive, under their TIAs.
// The fiber strip (frame x past CPO_EIC.ring's edge) holds one grating coupler per fiber at gcX, under the micro-lens
// array: light couples through the top of the photonic die, not its edge (NVIDIA: "COUPE uLens with surface
// coupling", Hot Chips 2025 slide 14). Ring size is drawn larger than true (rings are tens of microns).
export const CPO_RING = {
  busY: 24, manX: 24, row: txRow, rxRow, pdX: 370, ringR: 6, gcX: 458,
  ringX: _i => 200, ringZ: i => txRow(i) - 10, pad: i => [213, txRow(i) - 10],
};
// The Mach-Zehnder tile, frame 480 × 300 (1.6 × 1.0 cm, about 2.2 : 1 with its connector, as in Broadcom's package
// images): ALL 64 lanes each way of a 6.4 Tb/s engine, its sixteen 400G FR4 ports (16 × 4 lanes × 100 Gb/s per
// direction). Transmit in the upper half: per FR4 group, laser light reaches a wavelength demultiplexer at the
// electrical end, which feeds four lanes; each lane splits into two arms, runs three electrode segments along them
// under the electronic die (one segment for the PAM4 low bit, two for the high bit, as reported), runs on past it with
// a bias heater and rejoins; a multiplexer near the fiber edge puts the group's four lanes on one transmit fiber.
// Receive in the lower half: one fiber per group, a demultiplexer, four photodiodes under their TIAs near the
// electronic die's outer edge. Laser light enters on two fibers, each running to a trunk along the electrical end
// that taps eight groups' demultiplexers (the laser fiber count and that split are representative, not published).
// Drawn arms are representative in length (real silicon Mach-Zehnder modulators run millimeters).
const MZ_LANES = 64, MZ_GROUPS = 16, MZ_PITCH = 2, MZ_GROUP = 8.5;
const mzTx0 = g => 11 + g * MZ_GROUP, mzRx0 = g => 155 + g * MZ_GROUP;
const mzTx = i => mzTx0(i >> 2) + (i & 3) * MZ_PITCH, mzRx = i => mzRx0(i >> 2) + (i & 3) * MZ_PITCH;
const lanesN = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const groupBox = (x0, x1, y0) => [x0, y0 - .8, x1, y0 + 3 * MZ_PITCH + .8];
export const CPO_MZM = {
  lanes: MZ_LANES, groups: MZ_GROUPS, perGroup: 4, pitch: MZ_PITCH,
  row: mzTx, rxRow: mzRx, pdX: 170, pdW: 8, pdH: 1.4,
  lasers: [3, 149], trunkX: 8, feed: g => (g < MZ_GROUPS / 2 ? 0 : 1),           // two laser buses, eight groups each
  txOut: g => mzTx0(g) + 1.5 * MZ_PITCH, rxIn: g => mzRx0(g) + 1.5 * MZ_PITCH,  // per FR4 group: its transmit and receive fiber rows
  demux: g => groupBox(12, 20, mzTx0(g)), mux: g => groupBox(440, 452, mzTx0(g)), rxDemux: g => groupBox(440, 452, mzRx0(g)),
  split: 26, armIn: 30, armOut: 380, join: 384, arm: .6, elecW: 1.6, segments: 3,
  heater: [290, 330], seg: k => [36 + 40 * k, 72 + 40 * k], pad: k => 40 + 40 * k, coupler: [468, 478],
  // The fan-out layer under the photonic die (Broadcom, Hot Chips 2024 slide 13): the electronic die embedded in mold
  // compound, with through-mold vias (TMVs) in the mold beside it carrying the package's signals and power up to the
  // redistribution layer under the photonic die. Drawn in the detail: the mold strip past the electronic die's outer
  // edge (frame x), two columns of vias in it; their count, pitch and size are representative. (Broadcom's
  // first-generation Humboldt engine used through-silicon vias instead, slide 11.)
  mold: [202, 238], tmvX: [212, 228], tmvZ: [22, 58, 94, 130, 170, 206, 242, 278],
};
// The electronic die of each design, as a rect in its photonic frame: the ring's covers the die but for the fiber
// strip, where the micro-lens array and fiber block sit (about a fifth of the die's length); the Mach-Zehnder tile's
// lies under only the electrical end, beneath the electrode segments and the photodiodes, so the arms run past it.
export const CPO_EIC = { ring: [3.8, 9.7, 405, 374.3], mzm: [4, 4, 200, 296] };
// Where each design's driver and TIA blocks sit, in its frame: centered on the modulator they drive (the ring; the
// middle of the Mach-Zehnder electrode run, which its block spans) and on their photodiode.
export const cpoBlocks = kind => kind === 'ring'
  ? { drivers: lanes8(i => [CPO_RING.ringX(i), CPO_RING.ringZ(i)]), tias: lanes8(i => [CPO_RING.pdX, rxRow(i)]) }
  : { drivers: lanesN(MZ_LANES, i => [(CPO_MZM.seg(0)[0] + CPO_MZM.seg(CPO_MZM.segments - 1)[1]) / 2, mzTx(i)]), tias: lanesN(MZ_LANES, i => [CPO_MZM.pdX, mzRx(i)]) };
// A frame px to the engine's local frame (package cm; the detail scales by s): x along the engine (fiber edge +).
export const frameToLocal = (kind, px, py, s = 1) => { const d = CPO_DIE[kind]; return [(-d.L / 2 + px / d.fw * d.L) * s, (-d.W / 2 + py / d.fh * d.W) * s]; };
// An electronic die rect as a box in the engine's local frame: center along x and z, width along x, depth along z.
export function eicBox(kind, s = 1) {
  const [x0, y0, x1, y1] = CPO_EIC[kind], d = CPO_DIE[kind];
  const [cx, cz] = frameToLocal(kind, (x0 + x1) / 2, (y0 + y1) / 2, s);
  return { cx, cz, w: (x1 - x0) / d.fw * d.L * s, d: (y1 - y0) / d.fh * d.W * s };
}
// Representative substrate-trace landing cells per engine (Reed, 10/02/2026, revised after review): a wide,
// evenly pitched bus, not traces converging on one spot, landing on real driver (transmit) or TIA (receive) cells
// across the engine's whole electrical edge and bump field (design-rules.md). Two blocks, transmit then receive
// in that order (not interleaved), so the drawn bus shows a visible gap between them, as a real one would (the
// die's own transmit and receive halves sit apart, so this falls out of the real cell positions, not a drawn
// gap). Each Mach-Zehnder engine takes 128 differential pairs (64 lanes each way): 8 representative lanes each
// way (every other FR4 group's driver, then the same groups' TIA) stand in for the full edge. Each ring engine
// takes 16 pairs (8 lanes each way): every driver, then every TIA — its whole lane count, not a subset.
export function engineTraceLandings(kind) {
  const B = cpoBlocks(kind);
  if (kind === 'mzm') {
    const groups = Array.from({ length: CPO_MZM.groups / 2 }, (_, i) => i * 2);          // every other group: 8 of 16
    const lane = g => g * CPO_MZM.perGroup + 1;                                          // a representative lane near the group's middle
    return [...groups.map(g => B.drivers[lane(g)]), ...groups.map(g => B.tias[lane(g)])];
  }
  return [...B.drivers, ...B.tias];
}
// A landing cell (frame px, py) as a world [x, z] offset from the package center, for an engine at radius r along
// `out` with tan-offset `e.t`: frameToLocal centers the die on its own frame, so its local x (electrical edge at
// -L/2, frame px = 0) runs along `out` and its local z runs along `tan`, both added to the engine's own position.
export function landingWorld(kind, e, r, px, py) {
  const [lx, lz] = frameToLocal(kind, px, py);
  return [e.out[0] * (r + lx) + e.tan[0] * (e.t + lz), e.out[1] * (r + lx) + e.tan[1] * (e.t + lz)];
}
// The substrate's single entrance point for a tile or engine, on its own radial line (no lateral fan yet): used
// only by the data flow and the SerDes pin now (the package-trace bus below no longer funnels through it).
export const tileEntry = t => [t.out[0] * BAILLY.rIn + t.tan[0] * t.t, t.out[1] * BAILLY.rIn + t.tan[1] * t.t];
export const ringEntry = e => [e.x - e.out[0] * (CPO_DIE.ring.L / 2 - .02), e.z - e.out[1] * (CPO_DIE.ring.L / 2 - .02)];
// How wide this engine's bus can leave the ASIC's SerDes edge before it would either run past the chip's own face
// (the corner tiles, whose single tap already sits at the face's edge) or crowd a same-side neighbour's own bus.
// Returns the bus's wanted half-width (the landing cells' own lateral spread) and a 0-1 scale: 1 where the full
// width fits at the ASIC edge already (the common case), less only where it would not, so that tile steps its
// pitch down and jogs out to full width over a short run instead (design-rules.md: 45 degree jogs, never a
// crossing).
export function engineBusWidth(kind, list, e, tapFn = asicTap) {
  const lzs = engineTraceLandings(kind).map(([px, py]) => frameToLocal(kind, px, py)[1]);
  const desired = Math.max(...lzs.map(Math.abs));
  const along = v => v[0] * e.tan[0] + v[1] * e.tan[1];
  const mine = along(tapFn(e));
  const sameSide = list.filter(o => o.side === e.side).map(o => along(tapFn(o))).sort((a, b) => a - b);
  const idx = sameSide.findIndex(v => Math.abs(v - mine) < 1e-9);
  const gaps = [];
  if (idx > 0) gaps.push((sameSide[idx] - sameSide[idx - 1]) / 2);
  if (idx < sameSide.length - 1) gaps.push((sameSide[idx + 1] - sameSide[idx]) / 2);
  const margin = 0.05, cornerRoom = halfAlong(ASIC_DIE[kind], e.side) - Math.abs(mine) - margin;
  const avail = Math.max(0.03, Math.min(cornerRoom, ...(gaps.length ? gaps.map(g => g - margin) : [Infinity])));
  return { desired, scale: Math.min(1, avail / desired) };
}
// One trace's three points for the wide-bus route: a tap on the ASIC's SerDes edge, already at the lane's own
// lateral offset (`lz`, its position within the engine's own electrical edge) when `scale` is 1 — a real
// parallel, evenly pitched bus straight from the ASIC to the cell, no bend at all — narrowed toward the engine's
// single compressed tap (asicTap) only by what engineBusWidth found necessary (a same-side neighbour, or the
// engine's own compression toward the ASIC's small face when its true position sits far out along the tan axis,
// e.g. a ring engine two or three slots from its side's centre); an entry point at the die's own inner edge
// (`entryR`, same for every lane of this engine), already at the lane's true full offset, so every lane's run
// from there to its cell (`land`) stays inside that one die's own footprint; and the landing cell. Two engines'
// entry-to-land runs can never cross (different dies never overlap), and their asic-to-entry runs can't either:
// both span the very same two radii (the ASIC edge and `entryR`) in the same lane order at each end, so the
// ladder between those two circles never tangles — unlike a trace that ran straight from the (narrow) ASIC tap
// to a (wide, far-out) landing cell directly, which a TIA cell's extra radial reach could still cross a
// neighbour's nearer driver-cell trace despite every width check passing.
// The die's own inner (electrical) edge radius, measured from the package centre: where the bus's per-lane
// spread (engineBusPoint's `entry`) takes over from the ASIC-edge taper, the same for every lane of an engine and,
// for the Broadcom-style tiles, for every tile. The ring engines sit at two radii (the pinwheel), so theirs is per engine.
export const engineEntryRadius = (kind, e) => kind === 'mzm' ? BAILLY.rIn : e.r - CPO_DIE.ring.L / 2;
// Returns a plain [asic, entry, land] triple (each a [x, z] pair) rather than named fields, so it serializes to
// and from link-layout.json (tools/blender/export-cpo-layout.mjs, build-cpo.py) without translation.
export function engineBusPoint(kind, e, r, px, py, scale, entryR, tapFn = asicTap) {
  const [, lz] = frameToLocal(kind, px, py), tap = tapFn(e), full = e.t + lz;
  return [
    [tap[0] + e.tan[0] * lz * scale, tap[1] + e.tan[1] * lz * scale],
    [e.out[0] * entryR + e.tan[0] * full, e.out[1] * entryR + e.tan[1] * full],
    landingWorld(kind, e, r, px, py),
  ];
}
// ---- the Broadcom-style package: eight tiles in four corner pods of two ----
// Broadcom's own package photo (Hot Chips 2024, slide 7; broadcom-hotchips-2024) shows the TH5-Bailly engines in four
// corner pods of two, under clear covers, around a window over the switch die, and its system photo (slide 12) shows
// the cables leaving the package's two sides. Drawn so (hardware audit, 10/30/2026; before, two radial tiles sat at
// the middle of each side): each pod holds two tiles side by side, both facing the nearer of the two cable sides (+x
// or -x), electrical end toward the switch chip, a Broadcom Fiber Connector (BFC) at the outer end. Tile and pod sizes
// are representative; the corner placement is Broadcom's. The pods sit past the switch die's corners, so each tile's
// package traces leave the die's facing edge toward its corner and fan out to the tile (the same tapered bus as the
// ring engines', engineBusWidth), not straight across as when the tiles faced the die.
const BAILLY_IN = 1.9, BAILLY_CONN = .6, POD_T = [1.85, 2.95];
export const BAILLY = { n: 8, rIn: BAILLY_IN, conn: [BAILLY_IN + CPO_DIE.mzm.L, BAILLY_IN + CPO_DIE.mzm.L + BAILLY_CONN], pod: POD_T, connH: .3,
  // the exploded detail of one tile: its scale and center (the die drawn 3.5x, so the 64 lanes' pitch reads); the
  // photonic die on top at DY and, EY below it, the fan-out layer that embeds the electronic die (Hot Chips 2024
  // slide 13: "SiPh PIC + 7nm CMOS EIC + FOWLP")
  detail: { s: 3.5, DX: -12.2, DY: 2.35, DZ: -8.4, EY: -.95 } };
// The packaged tile's stack (package cm): the fan-out layer (mold compound with the electronic die and through-mold
// vias) on the organic build-up layers (top 1.50), the photonic die flip-chipped on it. The build-up layers stand on
// the package substrate (its top 1.04) as one block, their top routing layer under the solder mask: until 12/12/2026
// they were a thin sheet drawn 3.6 mm above the substrate and x-rayed over the traces, and the tiles and the switch
// die read as floating (Reed). Thickness representative.
export const BAILLY_STACK = { sub: [1.04, 1.50], fo: [1.50, 1.555], pic: [1.56, 1.62] };
// Decoupling capacitors on the build-up layers (representative: no top view at this scale is published): two rows
// beside each of the switch die's two free edges (its other two feed the tiles), an array between each side's two
// pods, and a row inside each free edge. [x, z, length, width, height, along x] in package cm (0402 and 0603 sizes).
export const BAILLY_CAPS = (() => {
  const caps = [];
  for (const sz of [-1, 1]) {
    for (const z of [1.52, 1.72]) for (let k = 0; k < 12; k++) caps.push([(k - 5.5) * .18, sz * z, .1, .05, .05, 1]);
    for (let k = 0; k < 14; k++) caps.push([(k - 6.5) * .34, sz * 4.12, .16, .08, .08, 1]);
  }
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) caps.push([sx * (2.35 + i * .3), (j - 2) * .34, .1, .05, .05, 0]);
  return caps.map(c => c.map(v => +v.toFixed(4)));
})();
// Taps compress toward the facing edge's corner as the ring engines' do: a pod's tiles sit past the die's corner.
export const baillyAsicTap = tapOn(ASIC_DIE.mzm);
// Sixteen pluggable laser sources at the front panel (Broadcom: "Pluggable Laser Modules x 16 (field serviceable)",
// Hot Chips 2024 slide 7, which shows a finned pluggable with a pull loop): two rows of eight, one column per tile,
// one module per laser fiber. Their size is not published; drawn smaller than the NVIDIA-style ELS, representative.
export const PLS = { x0: 7.3, len: 5.5, w: 1.3, h: .8, cols: 8, pitch: 1.45, rows: [.75, 1.75], panel: 12.2 };
export const PLS_Z = Array.from({ length: PLS.cols }, (_, c) => (c - (PLS.cols - 1) / 2) * PLS.pitch);
export function baillyLayout() {
  const { L, W } = CPO_DIE.mzm, list = [];
  for (const side of [0, 2]) for (const t of [-POD_T[1], -POD_T[0], POD_T[0], POD_T[1]]) {
    const out = OUT[side], tan = TAN[side], r = BAILLY.rIn + L / 2;
    list.push({ side, t, out, tan, rot: side * Math.PI / 2, r, L, W, tMax: POD_T[1], els: 0, elsSlot: 0, elsZ: 0, x: out[0] * r + tan[0] * t, z: out[1] * r + tan[1] * t });
  }
  // one column of laser modules per tile, front to back: the tile's two laser fibers come from its column's two rows
  return dealLasers(list, 1, PLS_Z);
}
// Fibers out of each tile's connector: 16 transmit and 16 receive fibers (its sixteen 400G FR4 ports, duplex), drawn
// as two flat ribbons that rise and leave toward the front panel, and two laser fibers from its two laser modules at
// the front, which run round the outside of the package low down and rise into the connector beside the data
// fibers. Same rules as the ring engines' routes: separate elevations, no crossings.
export function baillyFiberRoutes(e, i) {
  const { out, tan, side } = e, rc = BAILLY.conn[1];
  const point = (r, y, t) => [out[0] * r + tan[0] * t, y, out[1] * r + tan[1] * t];
  const data = Array.from({ length: 32 }, (_, j) => {
    const t = e.t + (j - 15.5) * .028;
    return [point(rc, 1.66, t), point(rc + .75, 1.66, t), point(6.6, 2.35, t), point(7.6, 2.35, t)];
  });
  const cw = Array.from({ length: 2 }, (_, j) => {
    const r = 5.94 + i * .032 + j * .013, y = .3 + i * .04 + j * .02;
    const lz = e.elsZ + (j - .5) * .028;
    const t = e.t + .52 + j * .028;
    const end = point(r, y, t), pts = [[7.24, PLS.rows[j], e.elsZ], [6.7, y, lz]];   // down from the module's row: a 2 mm bend needs the run
    if (side !== 0) pts.push([r, y, lz]);
    if (side === 1 || side === 3) pts.push([r, y, side === 3 ? -r : r]);
    if (side === 2) pts.push([r, y, r], [-r, y, r]);
    // lift clear of the package edge (5.2), then over the build-up layers' edge (4.5, their top 1.50: until 12/12/2026
    // the approach from 1.3 clipped that corner by 0.1 mm, unseen while the layers were a see-through sheet)
    pts.push(end, point(Math.max(rc + .6, 5.5), 1.42, t), point(rc, 1.56, t));
    return pts;
  });
  return { tx: data.slice(0, 16), rx: data.slice(16), cw };
}
// The same layouts, as plain numbers for the Blender build.
export function cpoVariantLayout() {
  const R = CPO_RING, M = CPO_MZM;
  const tiles = baillyLayout();
  return {
    die: CPO_DIE, eic: CPO_EIC,
    ring: { busY: R.busY, manX: R.manX, rows: lanes8(R.row), rxRows: lanes8(R.rxRow), pdX: R.pdX, ringR: R.ringR,
      rings: lanes8(i => [R.ringX(i), R.ringZ(i)]), pads: lanes8(R.pad) },
    mzm: { rows: lanesN(M.lanes, M.row), rxRows: lanesN(M.lanes, M.rxRow), pdX: M.pdX, pdW: M.pdW, pdH: M.pdH, lasers: M.lasers, trunkX: M.trunkX,
      feeds: lanesN(M.groups, M.feed), txOut: lanesN(M.groups, M.txOut), rxIn: lanesN(M.groups, M.rxIn),
      demux: lanesN(M.groups, M.demux), mux: lanesN(M.groups, M.mux), rxDemux: lanesN(M.groups, M.rxDemux),
      split: M.split, armIn: M.armIn, armOut: M.armOut, join: M.join, coupler: M.coupler,
      arm: M.arm, elecW: M.elecW, heater: M.heater, tmvX: M.tmvX, tmvZ: M.tmvZ, mold: M.mold,
      segs: Array.from({ length: M.segments }, (_, k) => M.seg(k)), pads: Array.from({ length: M.segments }, (_, k) => M.pad(k)) },
    bailly: { ...BAILLY, stack: BAILLY_STACK, caps: BAILLY_CAPS, tiles, taps: tiles.map(baillyAsicTap), fiberRoutes: tiles.map(baillyFiberRoutes), pls: PLS, plsZ: PLS_Z },
    ringTaps: engineLayout().map(asicTap),
    // the NVIDIA-style package's own numbers: the switch chip's substrate, the subassemblies, the engines' fiber exit,
    // the exploded detail and the laser modules
    ringPackage: { asicSub: ASIC_SUB, asicDie: ASIC_DIE, osa: OSA, osaRects: SUBS.map(osaRect), gcX: R.gcX, fiberExit: FIBER_EXIT, fiberY: FIBER_Y, fiberPitch: FIBER_PITCH, cwT0: CW_T0, detail: RING_DETAIL, els: ELS, elsZ: ELS_Z },
    // The wide package-trace bus (Reed, 10/02/2026, revised after review): each engine/tile's own three route
    // points per lane (asic tap, entry at the die's own inner edge, landing cell), already fully computed in
    // world [x, z] (engineBusWidth, engineBusPoint). Pre-computed here so the Blender build draws the exact same
    // traces as the native scene, not a re-derivation of the same math.
    ringBus: (() => { const list = engineLayout(); return list.map(e => {
      const { scale } = engineBusWidth('ring', list, e), entryR = engineEntryRadius('ring', e);
      return engineTraceLandings('ring').map(([px, py]) => engineBusPoint('ring', e, e.r, px, py, scale, entryR));
    }); })(),
    mzmBus: (() => { const entryR = engineEntryRadius('mzm'); return tiles.map(t => {
      const { scale } = engineBusWidth('mzm', tiles, t, baillyAsicTap);
      return engineTraceLandings('mzm').map(([px, py]) => engineBusPoint('mzm', t, t.r, px, py, scale, entryR, baillyAsicTap));
    }); })(),
  };
}

// ---------- the copper cable plugs: twin-port OSFP heads (10/31/2026) ----------
// Redrawn from 4-lane QSFP112 plugs as the OSFP heads of the parts the level's cards quote (research/hardware-audit-
// fixes-2026-10-30-optics.md, "Copper heads as twin-port OSFP"): the DAC end is NVIDIA's MCP4Y10 twin-port in its
// flat-top version (-FLT, the NIC end NVIDIA makes for the DGX H100's cages), the ACC end its MCA4J80 linear active
// copper cable at the switch (finned), the AEC end Credo's 800G OSFP HiWire CLOS AEC (finned). World unit = 1 cm;
// x across the head, y up, z along it, the host (card edge) at +z and the cable at -z.
export const COPPER_HEADS = [['dac', -4.6], ['acc', 0], ['aec', 4.6]];
// The shell, after the OSFP MSA rev 5.22 (osfp-msa) and NVIDIA's MCP4Y10 drawings (nvidia-mcp4y10-specs): 22.58 mm
// wide; 13.00 mm tall finned, 9.50 mm flat; the forward stop (the bottom case's wall faces, datum B) 9.62 mm from the
// back (Fig. 3-8), 3.92 mm on the flat top, an OSFP-RHS (sec. 12.2, 5.7 mm nearer the back); behind it only the top
// guard, its underside 8.20 mm up (Fig. 3-8), and the bottom sled. NVIDIA's metal body is 100.0 mm long and its black
// backshell runs to 138.40 mm, 22.80 mm wide over the two cables; here the body is drawn 60 mm and the backshell
// 11.5 mm (shortened for the diagram), everything across and up to scale.
export const OSFP_HEAD = {
  W: 2.258, finned: 1.3, flat: 0.95, back: 2.6, front: -3.4, guard: 0.82,
  stop: { finned: 0.962, flat: 0.392 },
  backshell: [-3.4, -4.55], exit: 2.28,
};
// Which shell and how many cables each head has: NVIDIA's twin-port cables carry "2x8pairs" (two cables of eight
// pairs, one per 400G port: MCP4Y10 and MCA4J80 specifications); Credo's 800G OSFP AEC one "16P 32AWG" cable.
export const COPPER_HEAD_KIND = {
  dac: { top: 'flat', cables: 2 },
  acc: { top: 'finned', cables: 2 },
  aec: { top: 'finned', cables: 1 },
};
// The paddle card: OSFP MSA Figs. 3-11 and 3-24, 18.77 mm wide at the contacts, a 16.25 mm neck behind them, 1.00 mm
// thick; drawn lifted clear of the bottom case (exploded) so the signal chains read. Behind the neck the card is
// drawn 20 mm wide, the module board's width inside the walls.
export const COPPER_CARD = { front: 2.6, rear: -1.5, w: 1.877, neck: 1.625, neckAt: [2.17, 1.87], body: 2.0, t: 0.1, y: 0.9 };
// The card edge: the OSFP pin list (MSA Table 15-2) on the module's own contact layout (the pluggable module asset's
// metadata contacts): 30 contacts a face at 0.60 mm, pins 1-30 on the bottom face and 31-60 on the top; transmit on
// one half, receive on the other, each lane's pair on one face. Seen from the host end with the top face up, pin 1's
// end of the bottom face is on the right, so transmit runs on the right half and receive on the left.
const OSFP_BOTTOM = ['GND', 'TX2p', 'TX2n', 'GND', 'TX4p', 'TX4n', 'GND', 'TX6p', 'TX6n', 'GND', 'TX8p', 'TX8n', 'GND', 'SCL', 'VCC', 'VCC', 'LPWn/PRSn',
  'GND', 'RX7n', 'RX7p', 'GND', 'RX5n', 'RX5p', 'GND', 'RX3n', 'RX3p', 'GND', 'RX1n', 'RX1p', 'GND'];
const OSFP_TOP = ['GND', 'RX2p', 'RX2n', 'GND', 'RX4p', 'RX4n', 'GND', 'RX6p', 'RX6n', 'GND', 'RX8p', 'RX8n', 'GND', 'INT/RSTn', 'VCC', 'VCC', 'SDA',
  'GND', 'TX7n', 'TX7p', 'GND', 'TX5n', 'TX5p', 'GND', 'TX3n', 'TX3p', 'GND', 'TX1n', 'TX1p', 'GND'];
export const PAD_PITCH = 0.06;
// Pad extents from the card end (cm), as the module draws them: grounds longest, then power, then signal and control
// (the MSA's ground, power, signal mating order); 0.38 mm wide, the joined power pads 0.98 mm (Figs. 3-22, 3-23).
export const PAD_SPAN = { g: [0.084, 0.309], p: [0.114, 0.309], s: [0.169, 0.309] };
export const PAD_W = 0.038, POWER_PAD_W = 0.098;
/** The 58 drawn contacts (pins 15-16 and 45-46 joined): pins, signal, face, x offset from the head's centre, kind. */
export const OSFP_PADS = (() => {
  const out = [];
  for (const [face, names, first, x0, step] of [['bottom', OSFP_BOTTOM, 1, 0.87, -PAD_PITCH], ['top', OSFP_TOP, 31, -0.87, PAD_PITCH]]) {
    for (let k = 0; k < 30; k++) {
      const signal = names[k], pin = first + k, x = +(x0 + k * step).toFixed(4);
      if (signal === 'VCC') { if (names[k - 1] !== 'VCC') out.push({ pins: [pin, pin + 1], signal, face, x: +(x + step / 2).toFixed(4), kind: 'p' }); continue; }
      out.push({ pins: [pin], signal, face, x, kind: signal === 'GND' ? 'g' : 's' });
    }
  }
  return out;
})();
// The 16 lanes (8 each way), each a pad pair on one face: its centre, face and port. A twin-port head carries two 400G
// ports, lanes 1-4 and 5-8 (MSA Table 15-3, 2x400G), each in its own cable; the AEC's one 800G port uses all eight.
export const COPPER_LANES = (() => {
  const out = [];
  for (const dir of ['tx', 'rx']) for (let lane = 1; lane <= 8; lane++) {
    const name = `${dir.toUpperCase()}${lane}`, p = OSFP_PADS.find(q => q.signal === name + 'p'), n = OSFP_PADS.find(q => q.signal === name + 'n');
    out.push({ dir, lane, rx: dir === 'rx', face: p.face, top: p.face === 'top', x: +((p.x + n.x) / 2).toFixed(4), p: p.x, n: n.x, port: lane <= 4 ? 1 : 2 });
  }
  return out;
})();
export const PAIR_HALF = 0.02;                              // each routed pair's two traces sit this far either side of its centerline
export const LANE_JOG = 0.09;                               // a bottom-face pair that reaches a top-side chip jogs half a pitch outward first
// the chip in each plug's path: none (DAC), a receive redriver over the receive half (NVIDIA's LACC: "an additional IC
// in each end"), or one retimer across both halves (AEC). h: package height above the card (representative: a leaded
// QFN redriver; a lidded flip-chip BGA retimer). Each spans its lanes as they reach it, jogged pairs included.
export const copperChip = (kind, hx) => kind === 'acc' ? { x: hx - 0.555, w: 0.74, d: 0.6, h: 0.085, rxOnly: true }
  : kind === 'aec' ? { x: hx, w: 1.84, d: 0.95, h: 0.194, rxOnly: false } : null;
export const COPPER_CHIP_Z = -0.2;
/** Whether a lane passes through the head's chip. */
export const throughChip = (kind, lane) => kind === 'aec' || (kind === 'acc' && lane.rx);
/** x of a lane on the card, relative to the head centre hx: its own centre, or jogged outward where a bottom-face pair climbs to a top-side chip. */
export const copperLaneX = (hx, lane, jogged = false) => hx + lane.x + (jogged ? Math.sign(lane.x) * LANE_JOG : 0);
// Where the routing changes along the card (z, cm): pads end, the neck, the jog and via up before a chip, the via down
// and jog back after it, the rear termination.
export const COPPER_Z = { padRear: COPPER_CARD.front - PAD_SPAN.g[1], jog: [1.75, 1.66], viaUp: 1.55, viaDown: -1.0, jogBack: [-1.08, -1.17], term: COPPER_CARD.rear + 0.14 };
// Twinax by cable type (hardware audit 10/30/2026; per part 10/31/2026), world cm. NVIDIA's MCP4Y10 and MCA4J80 use
// 30 AWG, "2x8pairs", 7.2 mm cables at 0.5-1.5 m and 3-4 m, 26 AWG and 8.9 mm at 2 m and 5 m (nvidia-mcp4y10-specs,
// nvidia-mca4j80n-specs); Credo's 800G OSFP AEC one 16-pair 32 AWG cable 6.8 mm across (credo-clos-aec-800g-brief).
// Drawn: the DAC and ACC at 30 AWG, two cables of eight pairs (ring: the pack's pair radius); the AEC at 32 AWG, one
// cable of sixteen in two rings. A 26 AWG pair (about 2.4 mm wide) would not fit the card's 1.8 mm lane pitch on a face.
export const COPPER_TWINAX = {
  dac: { awg: 30, cond: 0.013, diel: 0.036, rings: [[0.205, 8]], jacket: 0.36, cables: 2 },
  acc: { awg: 30, cond: 0.013, diel: 0.036, rings: [[0.205, 8]], jacket: 0.36, cables: 2 },
  aec: { awg: 32, cond: 0.0101, diel: 0.0285, rings: [[0.205, 10], [0.095, 6]], jacket: 0.34, cables: 1 },
};
export const COPPER_CABLE_PITCH = 1.04;                     // twin cables' centres apart (NVIDIA: 22.80 mm over both)
/** Each cable's centre x and which lanes it carries: twin-port, port 1 on the receive side's cable and port 2 on the transmit side's. */
export function copperCables(kind, hx) {
  const T = COPPER_TWINAX[kind];
  if (T.cables === 1) return [{ x: hx, port: 0, lanes: COPPER_LANES }];
  return [{ x: hx - COPPER_CABLE_PITCH / 2, port: 1, lanes: COPPER_LANES.filter(l => l.port === 1) },
    { x: hx + COPPER_CABLE_PITCH / 2, port: 2, lanes: COPPER_LANES.filter(l => l.port === 2) }];
}
// Ring slots of a cable's pack: each ring's slots evenly round it from 0 rad (the transmit side, +x), offset half a slot.
function ringSlots(rings) {
  const slots = [];
  for (const [r, n] of rings) for (let k = 0; k < n; k++) { const a = (k + 0.5) * 2 * Math.PI / n; slots.push({ r, a, dx: r * Math.cos(a), dy: r * Math.sin(a) }); }
  return slots;
}
/** The pack position of every lane of a cable: top-face pairs in the upper half, bottom-face pairs in the lower, each
 * face's pairs in the same left-to-right order as on the card, so pairs of one face never cross into their pack. */
export function copperPackSlots(kind, cable) {
  const slots = ringSlots(COPPER_TWINAX[kind].rings), out = new Map();
  for (const top of [true, false]) {
    const half = slots.filter(s => (s.dy > 0) === top).sort((a, b) => b.dx - a.dx || (top ? a.dy - b.dy : b.dy - a.dy));
    const lanes = cable.lanes.filter(l => l.top === top).sort((a, b) => b.x - a.x);
    lanes.forEach((l, i) => out.set(l, half[i]));
  }
  return out;
}
/** Whether a lane crosses the other port's lanes on the way to its cable (twin-port only): port 1's transmit pairs. */
export const crossesOver = (kind, lane) => COPPER_TWINAX[kind].cables === 2 && lane.port === 1 && !lane.rx;
/** Centerline control points (world cm) for a lane's twinax pair, from the card's rear termination into its cable. */
export function copperPairRoute(kind, hx, lane, { cardTop = COPPER_CARD.y + COPPER_CARD.t / 2, cardBottom = COPPER_CARD.y - COPPER_CARD.t / 2, cardY = COPPER_CARD.y, start = COPPER_CARD.rear - 0.02, end = -6.4, diel = COPPER_TWINAX[kind].diel } = {}) {
  const cable = copperCables(kind, hx).find(c => c.lanes.includes(lane)), slot = copperPackSlots(kind, cable).get(lane);
  const x = copperLaneX(hx, lane), s = lane.top ? 1 : -1, yA = lane.top ? cardTop + diel : cardBottom - diel;
  const px = cable.x + slot.dx, py = cardY + slot.dy;
  // port 1's transmit pairs cross over (top face) or under (bottom face) the other port's pairs to reach their cable
  const mid = crossesOver(kind, lane) ? [x * 0.5 + px * 0.5, cardY + s * 0.34, -2.4] : [x * 0.35 + px * 0.65, cardY + (py - cardY) * 0.7 + (yA - cardY) * 0.3, -2.4];
  return [[x, yA, start], [x, yA + s * 0.02, start - 0.33], mid, [px, py, -3.05], [px, py, end]];
}
