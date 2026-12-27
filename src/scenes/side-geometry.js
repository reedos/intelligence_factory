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
// representative. The laser exit faces the package at x0; the body runs out to the panel, its finned nose outside.
// (y 2.0 since 12/13/2026, from 1.5: the modules lie on a deck over the board, and the engines' fiber cables run
// under it to the ports below them, as on NVIDIA's panel)
// (12/27/2026, after close photos of the switch's front: the modules' noses stand about 2 cm out of the panel and are
// about 19 mm tall over the cooling fins, `top`; the panel moved in from 16.6, the modules' length and place unchanged)
export const ELS = { x0: 7.3, len: 10.0, w: 2.258, h: 1.0, y: 2.0, top: 3.3, pitch: 2.55, panel: 15.1 };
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

// ---- the front panel's fiber ports, and the fiber cable from each engine to them (12/13/2026) ----
// Reed: "We have tons of light engines in both topologies that are effectively routing to nothing". Until then every
// engine's data fibers ended in a loose connector beside the package, under a caption that the ports were outside the
// diagram, and on the panel side they ran into the faces of the laser modules. Now each engine's fibers run on, as one
// thin round fiber cable, to its own ports on the front panel that also holds the laser modules. Both vendors show
// one round cable an engine: NVIDIA's optical subassembly photo has three leaving it (Hot Chips 2025, slide 14) and
// Broadcom's cable assembly runs from the engine's connector to its front-panel connectors (Hot Chips 2024, slide 7).
// Each panel follows its vendor's order:
//   ring  The Q3450's front panel carries 144 MPO connectors for its 144 x 800G ports (NVIDIA via Lambda) and the
//         switch holds four of these packages, so 36 are this package's: two 800G ports an engine, four fibers out
//         and four in each. NVIDIA's own render of the panel (Hot Chips 2025, slide 18) shows the laser modules in
//         rows along the top and the ports under them as a grid of twin cells. Drawn: one twin cell per engine, 18
//         in two rows of nine under the laser modules; the cables run under the modules' deck.
//   mzm   Broadcom's reference system couples its 128 x 400G FR4 ports through 128 duplex LC connectors (Bailly
//         release): sixteen an engine. Its system photo (Hot Chips 2024, slide 12) shows them across the panel over
//         the laser modules' pull tabs. Drawn: a block of 4 x 4 duplex LC ports per engine, over that engine's
//         column of two laser modules; the cables cross on top of the laser cage.
// The first drawing of these (earlier on 12/13) had thick cables on two tiers of square lanes in the air, over the
// laser modules in both packages; Reed: "That looks even worse". Broadcom's system photo shows what such cables look
// like: thin, in flat bundles held by clamp bars, lying low, in wide loops. So: one flat bundle a flank at one height,
// wide corners (CABLE_BEND), clamps, and nothing draped over NVIDIA's laser modules.
// Port and cable sizes, the cable routes and which port serves which engine are representative.
export const CABLE_R = { ring: .036, mzm: .045 };            // the cable jackets' radii
export const CABLE_BEND = .9;                               // the cables' corner radius as drawn (roundCorners)
// MPO cells: the panel's x, the two rows' heights (under the laser modules), nine columns; `back` is the adapters'
// inner face, `plug` where a cable ends in its two plugs; `port` is each port's offset to either side of its cell's
// middle; `split` sets the two cables of one column side by side on their way in.
export const MPO = { x: 15.1, rows: [.55, 1.05], cols: 9, pitch: 1.4, port: .31, cellW: 1.24, cellH: .42, back: 14.45, plug: 13.7, split: .08 };
export const mpoZ = col => (col - (MPO.cols - 1) / 2) * MPO.pitch;
// The cables' lanes. ring: one flat bundle a flank, level with the engines' edge connectors, just over the laser
// fibers' ring; each lane turns in toward its port under the laser deck, past the laser exits (`turn`), a lane further
// out a little later (`stagger`) so neighbours stay a cable apart on the way. mzm: on the package substrate's rim
// (`y`; its three lanes lie between the build-up block's side, 4.0, and the socket clamps at the substrate's corners,
// 4.46 to 4.98), then up over the gap to the height of the laser cage's top (`rise`, `deck`: level a cable's bend before the
// cage, so that its rounded corner does not sink into the frame) and along it, then up to the breakout behind its
// block of ports (`up`).
const LANE = {
  ring: { r0: 6.08, pitch: .08, y: 1.2, turn: 7.6, stagger: .09 },
  mzm: { r0: 4.12, pitch: .13, y: 1.09, rise: [5.3, 6.5], deck: 2.32, up: 8.9, reach: .6 },
};
// Which lane and which port cell each ring engine takes. Each flank's six run toward the panel side by side, the
// nearest the panel on the inside lane; the back side's three go round a corner each way on the lanes outside them;
// the panel side's three run straight ahead. Across the panel the cables then arrive in one order, and take the
// cells in that order, two to a column (lower row, upper row): no two cables cross.
/** @param {{ side: number, x: number, z: number }[]} list @returns {{ s: number, k: number, n: number, col: number, row: number }[]} */
export function ringPorts(list) {
  const lane = new Map(), by = (side, key) => list.filter(e => e.side === side).sort(key), L = LANE.ring;
  for (const [side, s] of [[1, 1], [3, -1]]) by(side, (a, b) => b.x - a.x).forEach((e, k) => lane.set(e, { s, k }));
  const back = by(2, (a, b) => b.z - a.z), plus = back.filter(e => e.z >= 0), minus = back.filter(e => e.z < 0).reverse();
  plus.forEach((e, n) => lane.set(e, { s: 1, k: 6 + n })); minus.forEach((e, n) => lane.set(e, { s: -1, k: 6 + n }));
  by(0, (a, b) => a.z - b.z).forEach(e => lane.set(e, { s: 0, k: 0 }));
  const zAt = e => { const l = lane.get(e); return l.s ? l.s * (L.r0 + L.pitch * l.k) : e.z; };
  [...list].sort((a, b) => zAt(a) - zAt(b)).forEach((e, n) => Object.assign(lane.get(e), { n, col: n >> 1, row: n & 1 }));
  return list.map(e => lane.get(e));
}
// Representative fan-out, not a vendor harness drawing. Each engine's 16 data fibers leave its fiber block as two
// flat ribbons, to its connector at the package edge; from there one round cable carries them to its two MPO ports.
// Lower CW fibers terminate only at their assigned engine. Separate elevations prevent an apparent optical bus.
// (two arguments only, so that engines.map(cpoFiberRoutes) stays safe)
/** @type {ReturnType<typeof ringPorts> | undefined} */
let RING_PORTS;
export function cpoFiberRoutes(e, i) {
  const { out, tan, side } = e;
  const point = (r, y, t) => [out[0] * r + tan[0] * t, y, out[1] * r + tan[1] * t];
  const exit = e.r + FIBER_EXIT, over = exit + 0.7;      // out of the fiber block, then over the retainer (a 3 mm bend needs the run)
  const data = Array.from({ length: 16 }, (_, j) => {
    const t = e.t + (j - 7.5) * FIBER_PITCH;
    return [point(exit, FIBER_Y, t), point(over, FIBER_Y - .03, t), point(5.4, 1.2, t)];
  });
  // the cable: out of the edge connector to its lane, along the flank to the panel side, under the laser deck and
  // in to the breakout behind its port cell
  const p = (RING_PORTS ||= ringPorts(engineLayout()))[i], L = LANE.ring, yPort = MPO.rows[p.row], start = point(5.4, 1.2, e.t);
  const zEnd = mpoZ(p.col) + (p.row ? 1 : -1) * MPO.split;
  const into = (x, z) => [[x, L.y, z], [x + Math.max(Math.abs(z - zEnd), 1), yPort, zEnd], [MPO.plug, yPort, zEnd]];
  let cable;
  if (side === 0) {
    // straight ahead, past the laser exits between two modules' laser fibers (they leave each exit within 0.2 cm of
    // its middle): a cable in line with an exit steps aside first
    const near = ELS_Z.reduce((a, b) => Math.abs(b - e.z) < Math.abs(a - e.z) ? b : a);
    const z = Math.abs(e.z - near) < .3 ? near + (e.z < near ? -.3 : .3) : e.z;
    cable = [start, [6.1, L.y, e.z], [6.8, L.y, z], ...into(L.turn, z)];
  } else {
    const r = L.r0 + L.pitch * p.k, run = into(L.turn + L.stagger * p.k, p.s * r);
    cable = side === 2 ? [start, [-r, L.y, e.z], [-r, L.y, p.s * r], ...run] : [start, [e.x, L.y, p.s * r], ...run];
  }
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
  return { tx: data.slice(0, 8), rx: data.slice(8), cw, cable: [cable] };
}
// Where a ring engine's cable ends: its cell's two MPO ports, [x, y, z] at the adapters' inner face.
export const mpoPorts = p => [-1, 1].map(d => [MPO.back, MPO.rows[p.row], mpoZ(p.col) + d * MPO.port]);
// The laser modules' deck over those cables (drawn by tools/blender/cpo-film-parts.py): a shelf the board's width
// under the modules, on posts that stand clear of every cable ([x, z] each; the panel carries its front edge).
// `risers`: under each module's inner end, the board-to-deck connector its power comes up ([x, z] each; stepped aside
// from the module's middle where a cable passes there).
export const ELS_DECK = { half: 6.8, thick: .15, x: [ELS.x0 + .12, ELS.panel - .1],
  posts: [[7.46, [6.74, 3.825, 1.275]], [11.96, [6.74, 3.5, .7]]].flatMap(([x, zs]) => zs.flatMap(z => [[x, z], [x, -z]])),
  riser: [.5, .4], risers: ELS_Z.map(z => [ELS.x0 + .9, z ? z - Math.sign(z) * (Math.abs(z) > 3 ? .4 : 0) : .7]) };
// Clamp bars that carry each flank's bundle over the board, on a post at the board's edge: where along x, and the
// lanes that pass there ([x, side, inner radius, outer radius]).
export function ringClamps() {
  const L = LANE.ring, ports = ringPorts(engineLayout()), list = engineLayout();
  return [3.9, -2.6].flatMap(x => [1, -1].map(s => {
    const here = list.flatMap((e, i) => ports[i].s === s && (e.side === 2 || e.x <= x) ? [L.r0 + L.pitch * ports[i].k] : []);
    return [x, s, Math.min(...here), Math.max(...here)];
  }));
}

// ---------- the CPO level's two packages (Reed, 10/01/2026) ----------
// A toggle shows two shipping designs, each in its own package:
//   ring  NVIDIA-style: the Quantum-X package above (six subassemblies of three engines), each engine an electronic
//         die stacked on a micro-ring photonic die (TSMC COUPE), its fibers surface-coupled through micro-lenses
//   mzm   Broadcom-style: a 51.2T Bailly-class package, eight 6.4T engine tiles two to a side round a Tomahawk
//         5-class switch chip, each facing it (Broadcom, Hot Chips 2024), each a photonic die with segmented Mach-Zehnder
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
// ---- the Broadcom-style package: eight tiles, two to a side, each facing the switch die ----
// Broadcom's own pictures of TH5-Bailly show its eight engines two to a side on all four sides of the switch die,
// each pair under one clear cover, electrical end toward the die: the package photo on Hot Chips 2024 slide 7
// (broadcom-hotchips-2024) and the system photo on slide 12, where the cover reads as a plus round the die with the
// fiber cables leaving all four sides. Drawn so since 12/13/2026 (Reed: "The structure of the light engines oriented
// around the switch ASIC ... does not make any sense", with a photo of a Broadcom CPO switch whose modules ring the
// chip on four sides, each facing it).
// History: two radial tiles at the middle of each side until 10/30/2026 (research/cpo-bailly-layout-2026-10-02.md);
// then four corner pods of two, all eight facing the two cable sides, after the hardware audit read slide 7's photo
// as corner pods. That reading was wrong: the photo is taken corner-on, so its four covers stand at the picture's
// corners, but the lid's mounting holes are the ones at the package's corners and each cover lies off an edge of the
// die window. Each tile stands square to the die inside the width of the edge it faces, so its package traces run
// straight across (engineBusWidth scale 1). Tile sizes are representative; the placement is Broadcom's.
// (12/13/2026, Reed, with Broadcom's photo of the package under its lid: "Can you package it closer and with a cover
// like the th5 looks?" The tiles stood 0.3 cm apart on a 9 cm block with capacitor fields in its corners; now 0.12 cm
// apart on a 7.2 cm block under the lid, BAILLY_LID, as near the die as the lid's frame around its window lets them
// start: 0.68 cm off it.)
const BAILLY_IN = 1.88, BAILLY_CONN = .5, BAILLY_T = .56;
export const BAILLY = { n: 8, rIn: BAILLY_IN, conn: [BAILLY_IN + CPO_DIE.mzm.L, BAILLY_IN + CPO_DIE.mzm.L + BAILLY_CONN], t: BAILLY_T, connH: .3,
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
// The package's lid, after Broadcom's photo of TH5-Bailly (the package press photo; the same lid on Hot Chips 2024
// slides 7 and 12): a nickel-plated plate a little smaller than the build-up block (BAILLY_BUILDUP, its half width),
// with a window over the switch die, a lobe to each corner with its mounting hole in a shallow pocket, and off each
// edge of the window a bay under a clear cover that holds that side's two engines and their fiber connectors. The
// covers are as long as the window is wide, so the lid between two of them is a neck at the window's
// corner, and they hang out past the lid's edge and the block's, as Broadcom's do: the fiber connectors stand out
// over the block's edge under them. `half` is the lid's half width, `y` its underside and top, `window` the die
// window's half width and `round` its corner radius, `bay` where a cover's bay starts (its radius from the centre)
// and its half length along the edge, `pocket` the mounting pocket's two edges (offsets from the centre along both
// axes) and `pocketDepth`, `hole` the mounting hole's offset and `bore` its counterbore's and through hole's radii.
// The cover, a block of clear acrylic hollowed out underneath: its inner and outer faces' radii, half length, top,
// wall thickness (`rim`), corner radius, the thickness of its top plate (`slab`), the width of the frosted border
// round that plate's clear window (`band`, from the cover's outline) and the radius of the screw ear at each inner
// corner. `slot`: the opening in the outer wall for each tile's cable and its two laser fibers, open at the bottom
// (the cover drops over cables already plugged in), its top a half round: its half width and the height of its top.
// (Reed, 12/13/2026: "The fibers coming from the light engines also appear to be directly passing through the
// metal?" They ran through the solid wall. The slot's size is representative.)
// (Until the evening of 12/13/2026 thin milky walls round a thin pane let into their top: Reed, "these covers
// don't look good at all". They read as plastic tubs. Broadcom's are thick blocks, frosted where they are machined
// and polished clear over the engines.) The outline is Broadcom's; every size is representative. The
// lid lifts off with Open package, as the NVIDIA-style lids do (side-cpo-blender.js).
// (First drawn that day as a plate 8 cm square over the whole block with covers in thin walls: against the photo the
// lobes were too broad, the frame around the window too thin and the covers boxy.)
export const BAILLY_BUILDUP = 3.6;
export const BAILLY_LID = { half: 3.3, y: [BAILLY_STACK.sub[1], 1.95], window: 1.38, round: .14, bay: { r: 1.72, half: 1.40 },
  pocket: [2.3, 3.18], pocketDepth: .07, hole: 2.74, bore: [.27, .15],
  cover: { r: [1.72, BAILLY.conn[1] + .16], half: 1.38, top: 2.08, rim: .16, round: .2, slab: .1, band: .3, ear: .12, slot: { half: .1, top: 1.8 } } };
// Decoupling capacitors on the build-up layers (representative: no top view at this scale is published): a row beside
// each pair of tiles, at both ends of its bay under the clear cover, where they can be seen. (Until 12/13/2026 an
// array in each corner of the block and a row along its edges: the lid's lobes now stand there.)
// [x, z, length, width, height, along x] in package cm (0402).
export const BAILLY_CAPS = (() => {
  const caps = [], t = BAILLY_T + CPO_DIE.mzm.W / 2 + .11;
  for (const side of [0, 1, 2, 3]) for (const s of [-1, 1]) for (let k = 0; k < 10; k++) {
    const r = BAILLY_IN + .12 + k * .16, [ox, oz] = OUT[side], [tx, tz] = TAN[side];
    caps.push([ox * r + tx * s * t, oz * r + tz * s * t, .1, .05, .05, ox ? 1 : 0]);
  }
  return caps.map(c => c.map(v => +v.toFixed(4)));
})();
// Every tile's taps lie inside the die edge it faces, in the tile's own lane order, straight across from the tile.
export const baillyAsicTap = tapOn(ASIC_DIE.mzm);
// Sixteen pluggable laser sources at the front panel (Broadcom: "Pluggable Laser Modules x 16 (field serviceable)",
// Hot Chips 2024 slide 7, which shows a finned pluggable with a pull loop): two rows of eight, one column per tile,
// one module per laser fiber. Their size is not published; drawn smaller than the NVIDIA-style ELS, representative.
export const PLS = { x0: 7.3, len: 5.5, w: 1.3, h: .8, cols: 8, pitch: 1.45, rows: [.75, 1.75], panel: 12.2 };
export const PLS_Z = Array.from({ length: PLS.cols }, (_, c) => (c - (PLS.cols - 1) / 2) * PLS.pitch);
// The duplex LC ports: a block of 4 x 4 per tile over that tile's column of laser modules (see the port notes above
// cpoFiberRoutes; 2 x 8 on the first drawing, a wall 2.4 cm tall). `back` is the adapters' inner face, `fan` where a
// tile's cable ends and its 16 pairs fan out.
export const LC = { x: PLS.panel, y0: 2.8, rowPitch: .3, rows: 4, cols: 4, colPitch: .32, w: .28, h: .26, back: 11.75, fan: 10.3 };
export const LC_Y = LC.y0 + (LC.rows - 1) * LC.rowPitch / 2;                    // a block's middle: where its cable arrives
export const PLS_CAGE = { top: 2.26, rail: 8.9 };                              // the laser cage's top, and a cross rail under the cables
/** The 16 duplex ports of a tile's block, [x, y, z] at the adapters' inner face. @param {{ elsZ: number }} t */
export const lcPorts = t => Array.from({ length: LC.rows * LC.cols }, (_, n) => [LC.back, LC.y0 + Math.floor(n / LC.cols) * LC.rowPitch, t.elsZ + (n % LC.cols - (LC.cols - 1) / 2) * LC.colPitch]);
export function baillyLayout() {
  const { L, W } = CPO_DIE.mzm, list = [];
  for (const side of [0, 1, 2, 3]) for (const t of [-BAILLY_T, BAILLY_T]) {
    const out = OUT[side], tan = TAN[side], r = BAILLY.rIn + L / 2;
    // tMax = TAP_MAX puts a tile's tap on the die edge at the tile's own offset, so its bus leaves the die straight
    // across from it at full width. (With tMax = BAILLY_T, as drawn until the evening of 12/13/2026, tapOn spread the
    // side's two taps to the ends of the edge, 0.2 cm from the die's corners, and engineBusWidth squeezed each bus to
    // a third of its width to fit there: Reed, "Why are they going to the corners of the die? Makes no sense.")
    list.push({ side, t, out, tan, rot: side * Math.PI / 2, r, L, W, tMax: TAP_MAX, els: 0, elsSlot: 0, elsZ: 0, lane: 0, x: out[0] * r + tan[0] * t, z: out[1] * r + tan[1] * t });
  }
  // One column of the front panel per tile: its two laser modules and, over them, its block of ports. The columns
  // follow the cables' order at the panel, so that no two cross: from the middle outward on each half, the panel
  // side's tile (straight ahead), the flank's nearer tile, its farther tile, then the back side's tile, which comes
  // round the corner on the outermost lane.
  for (const s of [1, -1]) {
    const half = [list.find(e => e.side === 0 && Math.sign(e.z) === s), ...list.filter(e => e.side === (s > 0 ? 1 : 3)).sort((a, b) => b.x - a.x), list.find(e => e.side === 2 && Math.sign(e.z) === s)];
    half.forEach((e, n) => { e.els = s > 0 ? PLS.cols / 2 + n : PLS.cols / 2 - 1 - n; e.elsZ = PLS_Z[e.els]; e.lane = Math.max(0, n - 1); });
  }
  return list;
}
// Fibers of each tile. Data: its sixteen 400G FR4 ports' 16 transmit and 16 receive fibers leave the tile's connector
// as one thin round cable (Broadcom's cable assembly, slide 7), which drops onto the package substrate's rim, runs
// round the package on it to the panel side, climbs to the top of the laser cage, crosses on it and rises to the
// breakout behind the tile's block of ports, where its 16 fiber pairs fan out to the 16 duplex LC adapters. Laser:
// two fibers from its two laser modules, beside that cable (below). No two routes cross.
const FAN_STEPS = 12;
// A laser fiber's place beside its tile's cable: `d` to one side of the cable's axis and `dy` under it (0.065 cm
// from the axis: the two radii and a hair; on the rim the fiber lies on the substrate), and how far `on` past the
// foot of the cable's climb it stays level before it turns for its laser module (its bend must end off the rim).
const CW_RIDE = { d: .055, dy: -.035, on: .5 };
// A path beside another: every corner `d` to the left of the way it runs (seen from above; a corner is mitred, so
// both of its legs keep `d`) and `dy` higher. Rounded with the same bend as the path it follows, the two curves stay
// that far apart or further round every corner.
function beside(points, d, dy) {
  const dir = (a, b) => { const x = b[0] - a[0], z = b[2] - a[2], n = Math.hypot(x, z); return [x / n, z / n]; };
  return points.map((p, k) => {
    const a = dir(points[Math.max(k - 1, 0)], points[Math.max(k, 1)]), b = dir(points[Math.min(k, points.length - 2)], points[Math.min(k + 1, points.length - 1)]);
    const mx = -(a[1] + b[1]), mz = a[0] + b[0], m = Math.hypot(mx, mz), mitre = 1 / ((mx * -a[1] + mz * a[0]) / m);
    return [p[0] + mx / m * d * mitre, p[1] + dy, p[2] + mz / m * d * mitre];
  });
}
// Clamp blocks that hold each flank's three cables down on the substrate's rim: [x, side, inner radius, outer radius].
export const BAILLY_CLAMPS = [1, -1].map(s => [2.6, s, LANE.mzm.r0, LANE.mzm.r0 + 2 * LANE.mzm.pitch]);
export function baillyFiberRoutes(e, i) {
  const { out, tan, side } = e, rc = BAILLY.conn[1], L = LANE.mzm, y0 = BAILLY_STACK.pic[0] + .12;   // the connector's middle
  const point = (r, y, t) => [out[0] * r + tan[0] * t, y, out[1] * r + tan[1] * t];
  const start = point(rc - .45, y0, e.t), s = Math.sign(e.z) || 1, r = L.r0 + L.pitch * e.lane, [x0, x1] = L.rise;
  const exit = BAILLY_LID.cover.r[1] + .16, reach = r - exit + L.reach;   // just outside its cover; how far along the edge it reaches its lane
  const tail = [[L.up, L.deck, e.elsZ], [LC.fan, LC_Y, e.elsZ]];    // along the cage's top, then up to the breakout
  let cable, ride = 2;   // ride: how many of the cable's points come before its climb to the cage's top (the laser fibers follow those)
  if (side === 0) cable = [start, [x0, y0, e.z], [x1, L.deck, e.elsZ], ...tail];   // the panel side's: straight over to the cage
  else {
    // out through its cover's outer wall, then down onto the substrate's rim on a slant, toward the panel, to its
    // lane (a lane further out is reached further on: no two cross), along it; then up over the gap to
    // the cage's top, heading for its column on the way (the rest of a long diagonal is finished on the cage)
    const dz = Math.abs(r - Math.abs(e.elsZ)), run = x1 - x0;
    // (a remainder under 0.5 cm is taken in a steeper climb instead: two corners that close bend too tightly. The
    // climb always ends at x1, a bend short of the cage. Neighbours on one diagonal lie a lane pitch / root 2 apart,
    // which is why the pitch is 0.13 for 0.09 cables)
    const up = dz - run > .5 ? [[x1, L.deck, s * (r - run)], [x1 + dz - run, L.deck, e.elsZ]] : [[x1, L.deck, e.elsZ]];
    const onto = side === 2 ? [[-r, L.y, e.z + s * reach], [-r, L.y, s * r]] : [[e.x + reach, L.y, s * r]];
    cable = [start, point(exit, y0, e.t), ...onto, [x0, L.y, s * r], ...up, ...tail]; ride = 3 + onto.length;
  }
  // each pair's leg from the breakout to its adapter: an S-curve that leaves along the cable's line and enters the
  // port straight, sampled (a leg L long that moves d sideways bends no tighter than L² / 6d: 3 mm for the corner ports)
  const fan = lcPorts(e).map(p => Array.from({ length: FAN_STEPS + 1 }, (_, n) => {
    const u = n / FAN_STEPS, h = u * u * (3 - 2 * u);
    return [LC.fan + (p[0] - LC.fan) * u, LC_Y + (p[1] - LC_Y) * h, e.elsZ + (p[2] - e.elsZ) * h];
  }));
  // Laser: one fiber from each of the tile's two laser modules (the lower and the upper of its column) to its
  // connector. Broadcom's fiber connector carries an engine's data and laser fibers together, and its system photo
  // shows the fibers in flat bundles under clamp bars (Hot Chips 2024 slides 7 and 12), so the two ride the tile's
  // cable, one low on each side of it: out of the connector, through the cover's wall, down onto the rim and along
  // it under the cable's clamps. Where the cable climbs to the cage's top they go on level past the package's edge
  // and across to their modules' inner ends, under the cables. (Until 12/13/2026 they looped out over the board,
  // round the outside of the package, and came back in over its rim.) Listed from the module to the connector.
  const cw = [1, -1].map((sgn, j) => {
    const path = beside(cable.slice(0, ride), sgn * CW_RIDE.d, CW_RIDE.dy), [fx, fy, fz] = path.at(-1);
    return [[7.24, PLS.rows[j], e.elsZ], [6.7, PLS.rows[j], e.elsZ + sgn * .014], [fx + CW_RIDE.on, fy, fz], ...path.reverse()];
  });
  return { cw, cable: [cable], fan };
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
    bailly: { ...BAILLY, stack: BAILLY_STACK, caps: BAILLY_CAPS, tiles, taps: tiles.map(baillyAsicTap), fiberRoutes: tiles.map(baillyFiberRoutes), pls: PLS, plsZ: PLS_Z,
      lc: LC, lcY: LC_Y, lcPorts: tiles.map(lcPorts), cableR: CABLE_R.mzm, cableBend: CABLE_BEND, cage: PLS_CAGE, clamps: BAILLY_CLAMPS, rimY: LANE.mzm.y,
      lid: BAILLY_LID, buildup: BAILLY_BUILDUP },
    ringTaps: engineLayout().map(asicTap),
    // the NVIDIA-style package's own numbers: the switch chip's substrate, the subassemblies, the engines' fiber exit,
    // the exploded detail and the laser modules
    ringPackage: { asicSub: ASIC_SUB, asicDie: ASIC_DIE, osa: OSA, osaRects: SUBS.map(osaRect), gcX: R.gcX, fiberExit: FIBER_EXIT, fiberY: FIBER_Y, fiberPitch: FIBER_PITCH, cwT0: CW_T0, detail: RING_DETAIL, els: ELS, elsZ: ELS_Z,
      mpo: MPO, mpoCells: ringPorts(engineLayout()).map(p => ({ ...p, y: MPO.rows[p.row], z: mpoZ(p.col), zEnd: mpoZ(p.col) + (p.row ? 1 : -1) * MPO.split })), cableR: CABLE_R.ring, cableBend: CABLE_BEND,
      deck: ELS_DECK, clamps: ringClamps(), laneY: LANE.ring.y },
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
// guard, its underside 8.20 mm up (Fig. 3-8), and the bottom sled. True length since 12/26/2026 (Reed: "full length
// included"; until then the body was drawn 60 mm and the housing 11.5 mm): the metal body is 100.0 mm from the guard's
// tip, 0.98 mm ahead of the card's end; the black housing behind it and the pull run on to 138.40 mm, the boot to
// 155 mm, and the cable goes on from there. `front` is the metal's rear end, `housing` the molded block's two ends.
export const OSFP_HEAD = {
  W: 2.258, finned: 1.3, flat: 0.95, back: 2.6, tip: 2.698, front: -7.302, guard: 0.82,
  stop: { finned: 0.962, flat: 0.392 },
  housing: [-7.302, -9.322], pull: -11.142, boot: -12.802, exit: 2.28,
};
// How far each layer comes down when the plug shuts (world cm): the upper half with the housing's upper half, the latch and the
// pull; and the card with its pairs and the cable, one piece. The card's middle then sits 3.9 mm over the plug's underside
// (Fig. 3-8) and the cable's axis 4.85 mm, in the middle of the molded housing.
export const COPPER_CLOSE = { cover: -1.45, board: -0.51 };
// Which shell each head has. Every head leaves in one cable of sixteen pairs (COPPER_TWINAX below).
export const COPPER_HEAD_KIND = {
  dac: { top: 'flat' },
  acc: { top: 'finned' },
  aec: { top: 'finned' },
};
// The paddle card: OSFP MSA Figs. 3-11 and 3-24, 18.77 mm wide at the contacts, a 16.25 mm neck behind them, 1.00 mm
// thick; drawn lifted clear of the bottom case (exploded) so the signal chains read. Behind the neck the card is
// drawn 20 mm wide, the module board's width inside the walls, and 60 mm long (representative: 41 mm until 12/26/2026,
// in a plug drawn short).
export const COPPER_CARD = { front: 2.6, rear: -3.4, w: 1.877, neck: 1.625, neckAt: [2.17, 1.87], body: 2.0, t: 0.1, y: 0.9 };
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
// ports, lanes 1-4 and 5-8 (MSA Table 15-3, 2x400G); the AEC's one 800G port uses all eight.
export const COPPER_LANES = (() => {
  const out = [];
  for (const dir of ['tx', 'rx']) for (let lane = 1; lane <= 8; lane++) {
    const name = `${dir.toUpperCase()}${lane}`, p = OSFP_PADS.find(q => q.signal === name + 'p'), n = OSFP_PADS.find(q => q.signal === name + 'n');
    out.push({ dir, lane, rx: dir === 'rx', face: p.face, top: p.face === 'top', x: +((p.x + n.x) / 2).toFixed(4), p: p.x, n: n.x, port: lane <= 4 ? 1 : 2 });
  }
  return out;
})();
export const PAIR_HALF = 0.02;                              // each routed pair's two traces sit this far either side of its centerline
export const TRACE_W = 0.016, SUPPLY_W = 0.04;               // a lane's trace and the supply's, across
export const LANE_JOG = 0.09;                               // a bottom-face pair that reaches a top-side chip jogs half a pitch outward first
// the chip in each plug's path: none (DAC), a receive redriver over the receive half (NVIDIA's LACC: "an additional IC
// in each end"), or one retimer across both halves (AEC). h: package height above the card (representative: a leaded
// QFN redriver; a lidded flip-chip BGA retimer). Each spans its lanes as they reach it, jogged pairs included.
export const copperChip = (kind, hx) => kind === 'acc' ? { x: hx - 0.555, w: 0.74, d: 0.6, h: 0.085, rxOnly: true }
  : kind === 'aec' ? { x: hx, w: 1.84, d: 0.95, h: 0.182, rxOnly: false } : null;
export const COPPER_CHIP_Z = -0.2;
/** Whether a lane passes through the head's chip. */
export const throughChip = (kind, lane) => kind === 'aec' || (kind === 'acc' && lane.rx);
/** x of a lane on the card, relative to the head centre hx: its own centre, or jogged outward where a bottom-face pair climbs to a top-side chip. */
export const copperLaneX = (hx, lane, jogged = false) => hx + lane.x + (jogged ? Math.sign(lane.x) * LANE_JOG : 0);
// Where the routing changes along the card (z, cm): pads end, the neck, the jog and via up before a chip, the via down
// and jog back after it, the rear termination.
export const COPPER_Z = { padRear: COPPER_CARD.front - PAD_SPAN.g[1], jog: [1.75, 1.66], viaUp: 1.55, viaDown: -1.0, jogBack: [-1.08, -1.17], term: COPPER_CARD.rear + 0.14 };
// A route on a card with its corners turned on an arc of radius r, as wide traces are drawn, so that a light that runs along it
// turns with it: at a sharp corner it shot straight on over the bare board.
function rounded(points, r, steps = 5) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q, s] = [points[i - 1], points[i], points[i + 1]], a = Math.hypot(p[0] - q[0], p[1] - q[1]), b = Math.hypot(s[0] - q[0], s[1] - q[1]);
    const u = [(p[0] - q[0]) / a, (p[1] - q[1]) / a], v = [(s[0] - q[0]) / b, (s[1] - q[1]) / b], half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2;
    const reach = Math.min(r / Math.tan(half), a * 0.49, b * 0.49), rad = reach * Math.tan(half), c = [q[0] + (u[0] + v[0]) / Math.hypot(u[0] + v[0], u[1] + v[1]) * rad / Math.sin(half), q[1] + (u[1] + v[1]) / Math.hypot(u[0] + v[0], u[1] + v[1]) * rad / Math.sin(half)];
    const from = [q[0] + u[0] * reach - c[0], q[1] + u[1] * reach - c[1]], to = [q[0] + v[0] * reach - c[0], q[1] + v[1] * reach - c[1]], turn = Math.atan2(from[0] * to[1] - from[1] * to[0], from[0] * to[0] + from[1] * to[1]);
    for (let k = 0; k <= steps; k++) { const t = turn * k / steps; out.push([c[0] + from[0] * Math.cos(t) - from[1] * Math.sin(t), c[1] + from[0] * Math.sin(t) + from[1] * Math.cos(t)]); }
  }
  return [...out, points[points.length - 1]];
}
// The supply trace of an active plug, [x, z] from the card's joined power pad down the centre channel: past the ID memory on
// the transmit-free side, then to the redriver's edge, or to the first of the retimer's three inductors.
export const COPPER_SUPPLY = {
  acc: rounded([[0, COPPER_Z.padRear + 0.02], [0, 2.09], [-0.1, 1.93], [-0.1, COPPER_CHIP_Z], [-0.2, COPPER_CHIP_Z]], 0.08),
  aec: rounded([[0, COPPER_Z.padRear + 0.02], [0, 2.09], [-0.1, 1.93], [-0.1, 1.48], [0, 1.32], [0, 1.25]], 0.08),
};
// The few small parts on each card's top face (12/26/2026; representative): kind, x, z, and the size across and along the
// card. All of them stand where no lane runs: the centre channel between the two halves, or the strip outside the lanes on
// a side whose bottom-face pairs do not jog out to a chip.
export const COPPER_CARD_PARTS = (() => {
  const cap = (x, z) => ({ part: 'cap', x, z, w: 0.05, d: 0.1 }), res = (x, z) => ({ part: 'resistor', x, z, w: 0.05, d: 0.1 });
  const memory = { part: 'memory', x: 0.09, z: 1.7, w: 0.14, d: 0.22 }, edge = (s, z) => [cap(s * 0.925, z), cap(s * 0.925, z - 0.16)];
  return {
    dac: [memory, res(-0.09, 1.78), res(-0.09, 1.62), cap(0.09, 1.44), ...edge(1, 0.9), ...edge(-1, 0.9)],
    acc: [memory, cap(0.06, 0.34), cap(0.14, 0.34), cap(0.06, -0.1), cap(0.14, -0.1), res(0.06, -0.62), res(-0.06, -0.62), ...edge(1, 0.9), ...edge(1, -0.6)],
    aec: [memory, ...[0, 1, 2].map(i => ({ part: 'inductor', x: 0, z: COPPER_CHIP_Z + 0.78 + i * 0.26, w: 0.2, d: 0.202 })),
      { part: 'oscillator', x: 0, z: -1.42, w: 0.2, d: 0.25 }, cap(-0.1, -1.72), cap(0, -1.72), cap(0.1, -1.72), res(-0.05, -1.92), res(0.05, -1.92)],
  };
})();
// Twinax by cable type (hardware audit 10/30/2026; per part 10/31/2026; one cable a head 12/12/2026), world cm.
// Every head leaves in one cable of sixteen pairs (Reed, 12/12/2026: "It should be a singular cable for each of
// them"), as single-cable 800G OSFP copper cables are built: Volex's passive and active cables are "16-pair", 9.7 mm
// across at 30 AWG (volex-800g-osfp-dac, volex-800g-osfp-acc); Credo's 800G OSFP AEC is one 16-pair 32 AWG cable
// 6.8 mm across (credo-clos-aec-800g-brief). NVIDIA's own MCP4Y10 and MCA4J80, whose shells, cards, power and reach
// the DAC and ACC heads follow, use the same 30 AWG at 0.5-1.5 m and 3-4 m but split the sixteen into two 7.2 mm
// cables of eight, one per 400G port ("2x8pairs": nvidia-mcp4y10-specs, nvidia-mca4j80n-specs); until 12/12/2026 the
// two heads were drawn that way. rings: the pack's [radius, pairs], ten round six; the 30 AWG rings are set so no two
// pairs lying level overlap (each 1.52 mm wide and 0.8 mm tall in its shield tape) and the pack fits the jacket's bore.
// A 26 AWG pair (about 2.4 mm wide) would not fit the card's 1.8 mm lane pitch on a face.
export const COPPER_TWINAX = {
  dac: { awg: 30, cond: 0.013, diel: 0.036, rings: [[0.32, 10], [0.17, 6]], jacket: 0.485 },
  acc: { awg: 30, cond: 0.013, diel: 0.036, rings: [[0.32, 10], [0.17, 6]], jacket: 0.485 },
  aec: { awg: 32, cond: 0.0101, diel: 0.0285, rings: [[0.205, 10], [0.095, 6]], jacket: 0.34 },
};
/** A head's cable: its centre x and the lanes it carries (all sixteen). */
export function copperCables(kind, hx) {
  return [{ x: hx, port: 0, lanes: COPPER_LANES }];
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
/** The cable's own line (world cm), as `n` points from inside the metal body to its cut end: straight out of the boot, one
 * easy bend on the floor, straight again. `run` is how far it goes on behind the boot: past the edge of every view of the level (15 to 25 cm of it are seen), `bend`
 * the radius of its centre line: MCP4Y10's published minimum is 7.2 cm at 30 AWG. The axis sits `rise` over the card's
 * middle; past the boot it settles by `sag` onto the floor the plug lies on. Every cable bends alike, so none meets its
 * neighbour. */
export const COPPER_RUN = { from: -6.25, lead: 2.2, bend: 15, turn: 0.95, run: 100, rise: 0.095, side: 1 };
export function copperCableLine(kind, hx, { n = 64, y = COPPER_CARD.y + COPPER_RUN.rise } = {}) {
  const R = COPPER_RUN, sag = COPPER_TWINAX[kind].jacket - 0.485 - 0.165, z1 = OSFP_HEAD.boot - R.lead, out = [];
  const straight = R.from - z1, arc = R.bend * R.turn, tail = R.run - R.lead - arc, total = straight + arc + tail;
  const near = straight + arc + 5, far = 6;                    // the last straight needs few points
  for (let i = 0; i <= n; i++) {
    const s = i <= n - far ? near * i / (n - far) : near + (total - near) * (i - n + far) / far;
    let x = 0, z = R.from - Math.min(s, straight);
    if (s > straight) {
      const a = Math.min(s - straight, arc) / R.bend, t = Math.max(0, s - straight - arc);
      x = R.side * (R.bend * (1 - Math.cos(a)) + t * Math.sin(a)); z = z1 - R.bend * Math.sin(a) - t * Math.cos(a);
    }
    const k = Math.min(1, Math.max(0, (OSFP_HEAD.boot - 0.3 - (R.from - s)) / 6));
    out.push([hx + x, y + sag * k * k * (3 - 2 * k), z]);
  }
  return out;
}
/** Where the plug's sixteen pairs stand on their way from the card's two rows into the cable's round pack: 0 on the card,
 * 1 in the pack, at depth z. They come together in height first, then sideways, so that neighbours keep clear. */
export const COPPER_GATHER = [COPPER_CARD.rear - 0.35, COPPER_RUN.from];
/** Centerline points (world cm) for a lane's twinax pair, from the card's rear termination into its cable and, with
 * `whole`, along the cable's own line to its far end. */
export function copperPairRoute(kind, hx, lane, { whole = false, cardTop = COPPER_CARD.y + COPPER_CARD.t / 2, cardBottom = COPPER_CARD.y - COPPER_CARD.t / 2, start = COPPER_CARD.rear - 0.02, diel = COPPER_TWINAX[kind].diel, n = 64 } = {}) {
  const [cable] = copperCables(kind, hx), slot = copperPackSlots(kind, cable).get(lane), line = copperCableLine(kind, hx, { n });
  const x = copperLaneX(hx, lane), yA = lane.top ? cardTop + diel : cardBottom - diel, ease = u => { const t = Math.min(1, Math.max(0, u)); return t * t * (3 - 2 * t); };
  const px = cable.x + slot.dx, py = line[0][1] + slot.dy, [g0, g1] = COPPER_GATHER, out = [[x, yA, start]];
  for (let k = 0; k <= 8; k++) {
    const u = k / 8, across = ease(u), up = ease(u * 1.0);
    out.push([x + (px - x) * across, yA + (py - yA) * up, g0 + (g1 - g0) * u]);
  }
  // in the cable the pair keeps its place round the axis: sideways along the line's own level normal
  const last = whole ? line.length - 1 : line.findIndex(p => p[2] < -7.05);
  for (let i = 1; i <= last; i++) {
    const a = line[i - 1], b = line[Math.min(i + 1, line.length - 1)], tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1;
    out.push([line[i][0] - tz / l * slot.dx, line[i][1] + slot.dy, line[i][2] + tx / l * slot.dx]);
  }
  return out;
}
