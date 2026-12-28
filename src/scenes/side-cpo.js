// Side level: inside a co-packaged optics switch package. World unit = 1 cm. A toggle shows two shipping designs,
// each in its own package (Reed, 10/01/2026):
//   ring  NVIDIA-style, the default. Counts are NVIDIA's (six optical subassemblies of three engines per switch chip,
//         18 fibers per engine: 8 transmit, 8 receive, 2 laser in; laser modules at the front panel, 32 transmit lanes
//         each; subassemblies socketed, fibers through a sealed interface). Each engine is an electronic die stacked
//         on a photonic die with micro-ring modulators. The subassemblies' pinwheel, their size against the switch
//         die, the engines' size, the socket interposers and the OSFP-size laser modules follow NVIDIA's photo and its
//         Hot Chips 2025 slides (hardware audit, 10/30/2026; side-geometry.js SUBS, OSA, CPO_DIE, ELS).
//   mzm   Broadcom-style, a 51.2T Bailly-class package: eight 6.4T engine tiles, two to a side round the switch chip,
//         each facing it (cpo-bailly.js).
// Each engine's data fibers run as one fiber cable to its own ports on the front panel, over the laser modules'
// bays (12/13/2026; side-geometry.js MPO, LC, ringPorts): 36 MPO ports here, 128 duplex LC on the other package.
// Absolute sizes, the cold plate and every die floorplan are representative. Electrical paths: the
// switch chip's SerDes to each engine through copper traces in the package substrate, then down through bonds from
// the electronic chip to the photonic chip. Light: the laser fibers in, the modulated transmit fibers out, the
// receive fibers in. One engine of each design is drawn again beside the package, lifted and exploded, as a labeled
// detail, drawn at RING_DETAIL.s. Shared by both: the board, the substrate, the switch chip, the switch chip's power and
// heat. Everything else, the laser modules included, sits in its design's own groups, shown one at a time.
import { THREE, MAT, Builder, flow, laneFlow, setup, materials, die, strand, trace, label, outline, FLOW, COL, note, unitCol, asicTex, ringPicTex, RING, glowMat } from './side-kit.js';
import { SUBS, osaRect, OUT, TAN, ASIC_HALF, ASIC_SUB, ASIC_DIE, OSA, asicTap, edgeConnOf, engineLayout, elsOf, cpoFiberRoutes, ringPorts, mpoPorts, mpoZ, MPO, CABLE_R, CABLE_BEND, ELS_DECK, CPO_VARIANTS, CPO_RING, CPO_DIE, RING_DETAIL, ELS, ELS_Z, PLS, FIBER_EXIT, eicBox, frameToLocal, engineTraceLandings, engineBusWidth, engineBusPoint, engineEntryRadius } from './side-geometry.js';
import { ringEicTex, cpoIntro, cpoPartCopy } from './cpo-variants.js';
import { roundCorners, keepCwCorner, alongCable, CW_BEND, CPO_AUDIT as AU } from './side-cpo-routes.js';
import { buildBailly, BAILLY_DETAIL, MY } from './cpo-bailly.js';
import { tagHeat, balanceHeat, PART_W } from '../heat.js';
import { powerGlowLayer } from '../power-glow.js';
import { VOLT } from '../data.js';
import { ringLand, LANE_Y, fadeNear } from './cpo-ring-detail.js';
export { roundCorners, keepCwCorner };

export function build({ quality, state, authoredHardware = false, authoredAsicMaterial = null }) {
  const scene = setup(quality, 14), M = materials();
  // Blender owns every physical mesh in the authored variant. Keep this layout
  // calculation as the source of runtime flows, anchors and diagram guides.
  const makeBuilder = () => authoredHardware
    ? { box() {}, cyl() {}, strut() {}, add() {}, build: () => new THREE.Group() }
    : new Builder();
  const S = makeBuilder(), N = makeBuilder();
  const flows = [], dataFlows = [], heatFlows = [];
  // One group per design for its geometry, guides and marks, and one for its flows; a builder per design for the
  // small native parts. setVariant shows one design.
  const lists = { power: flows, data: dataFlows, heat: heatFlows };
  const views = Object.fromEntries(CPO_VARIANTS.map(k => {
    const group = new THREE.Group(), flowGroup = new THREE.Group();
    group.name = `CPO engine view ${k}`; flowGroup.name = `CPO engine view ${k} flows`;
    scene.add(group, flowGroup);
    const v = { group, flowGroup, B: makeBuilder(), flows: [] };
    v.addFlow = (mode, f) => { lists[mode].push(f); v.flows.push(f); flowGroup.add(f.group); return f; };
    return [k, v];
  }));
  const R = views.ring;
  const SUB = 10.4, Y = { board: 0, sub: 0.9, subTop: 1.04, inter: 1.45, die: 1.62, eng: 1.65, plate: 4.2 };
  const edgeMetal = new THREE.MeshStandardMaterial({ color: 0x8996a5, metalness: 0.78, roughness: 0.3 });
  const laminateEdge = new THREE.MeshStandardMaterial({ color: 0x394739, metalness: 0.1, roughness: 0.65 });
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  if (!authoredHardware) S.box(SUB + 3.2, 0.14, SUB + 3.2, MAT.pcb, 0, Y.board, 0);
  if (!authoredHardware) S.box(SUB, 0.28, SUB, MAT.pcbBlack, 0, Y.sub, 0);
  // Thin exposed laminate layers and socket hardware establish the package stack
  // without implying a measured routing stack-up or adding invented signal nets.
  for (const z of [-SUB / 2, SUB / 2]) for (const y of [0.82, 0.94]) N.box(SUB, 0.012, 0.012, laminateEdge, 0, y, z);
  for (const x of [-SUB / 2, SUB / 2]) for (const y of [0.82, 0.94]) N.box(0.012, 0.012, SUB, laminateEdge, x, y, 0);
  if (!authoredHardware) for (const x of [-6.15, 6.15]) for (const z of [-6.15, 6.15]) {
    N.cyl(0.19, 0.05, edgeMetal, x, 0.09, z, 12);
    N.box(0.2, 0.012, 0.045, MAT.pcbBlack, x, 0.121, z);
  }
  // NVIDIA-style: the switch chip on its own substrate, and each subassembly on its own small socket interposer (Hot
  // Chips 2025 slide 14 labels "Interposer" on a pad-array board under one subassembly; NVIDIA's blog: a "socket-based
  // design"). Until 10/30/2026 one 9 cm shared silicon interposer was drawn under everything, which NVIDIA does not show.
  if (!authoredHardware) {
    R.B.box(ASIC_SUB[0] * 2, 0.1, ASIC_SUB[1] * 2, MAT.pcbBlack, 0, Y.inter, 0);
    for (const sub of SUBS) {
      const [side, t0, r] = sub, out = OUT[side], tan = TAN[side], c = [out[0] * r + tan[0] * t0, out[1] * r + tan[1] * t0];
      R.B.box(OSA.D, 0.1, OSA.L, MAT.pcbBlack, c[0], Y.inter, c[1], -side * Math.PI / 2);
    }
  }
  // Each design has its own switch die (side-geometry ASIC_DIE): NVIDIA's is wider than deep in its photo, the
  // Broadcom-style one stays the representative square. One face material, so the heat view's glow follows both.
  let asicTop = authoredAsicMaterial;
  if (!authoredHardware) {
    asicTop = die(R.group, M, ASIC_DIE.ring[0] * 2, 0.1, ASIC_DIE.ring[1] * 2, asicTex(), 0, Y.die, 0);
    const square = new THREE.Mesh(new THREE.BoxGeometry(ASIC_HALF * 2, 0.1, ASIC_HALF * 2), [M.dieSide, M.dieSide, asicTop, M.dieSide, M.dieSide, M.dieSide]);
    square.position.set(0, Y.die, 0); square.castShadow = true; views.mzm.group.add(square);
  }

  // ======================= NVIDIA-style package =======================
  const engines = engineLayout();
  if (!authoredHardware) for (const [side, t0, r] of SUBS) {
    const out = OUT[side], tan = TAN[side];
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(OSA.D, 0.05, OSA.L), MAT.pcbBlack); carrier.position.set(out[0] * r + tan[0] * t0, Y.eng - 0.055, out[1] * r + tan[1] * t0); carrier.rotation.y = -side * Math.PI / 2; R.group.add(carrier);
    for (const d of [-(OSA.D / 2 - .05), OSA.D / 2 - .05]) {
      const p = [out[0] * (r + d) + tan[0] * t0, out[1] * (r + d) + tan[1] * t0];
      R.B.box(0.035, 0.04, OSA.L, edgeMetal, p[0], Y.eng - 0.03, p[1], -side * Math.PI / 2);
    }
  }
  const DIE_L = CPO_DIE.ring.L, DIE_W = CPO_DIE.ring.W, eicR = eicBox('ring');
  // the fiber strip past the electronic die: micro-lens array and fiber block on top of the photonic die
  const stripC = (eicR.cx + eicR.w / 2 + DIE_L / 2) / 2, stripW = DIE_L / 2 - (eicR.cx + eicR.w / 2);
  if (!authoredHardware) {
    const pic = ringPicTex(), eic = ringEicTex();   // the electronic die over its rect; local +x is outward
    engines.forEach(({ x, z, out, rot }) => {
      die(R.group, M, DIE_L, 0.06, DIE_W, pic, x, Y.eng, z, -rot);
      die(R.group, M, eicR.w, 0.07, eicR.d, eic, x + out[0] * eicR.cx, Y.eng + 0.065, z + out[1] * eicR.cx, -rot);
      const f = new THREE.Mesh(new THREE.BoxGeometry(stripW + .06, 0.12, DIE_W - .03), M.glass); f.position.set(x + out[0] * (stripC + .03), Y.eng + 0.09, z + out[1] * (stripC + .03)); f.rotation.y = -rot; R.group.add(f);
    });
  }
  // electrical: a wide, evenly pitched bus of copper traces in the substrate from the ASIC's SerDes edge, landing
  // straight on the driver and TIA cells across the engine's whole electrical edge (every lane shown, 16; see
  // engineTraceLandings in side-geometry.js). Each trace leaves the ASIC already at its own lane's offset — no
  // shared trunk — narrowed at the ASIC only where engineBusWidth found a same-side neighbour or the chip's own
  // face requires it, spreading to full width over the run out to the engine's own inner edge
  // (engineEntryRadius), then running straight into the die to its cell. asicEdge (asicTap) is kept only for the
  // SerDes pin below; the data flow now rides engineBusPoint's own per-lane points directly.
  const asicEdge = asicTap;
  // Since 12/25/2026 they run on a raised land the chip's substrate and the interposers sit on (cpo-ring-detail.js).
  const ringLandings = engineTraceLandings('ring');
  if (!authoredHardware) { const { land, lanes } = ringLand({ copper: MAT.copper, shadows: !!quality.shadows }); R.group.add(land, lanes); }
  // light: each engine's 8 transmit and 8 receive fibers to its own connector at the package edge, and from there
  // one fiber cable to the engine's two MPO ports on the front panel (side-geometry.js ringPorts)
  const edgeConn = engines.map(e => edgeConnOf(e, SUB));
  const ports = ringPorts(engines), fiberRoutes = engines.map((e, i) => cpoFiberRoutes(e, i));
  const jacket = new THREE.MeshStandardMaterial({ color: 0x8a929c, metalness: 0.05, roughness: 0.6 });
  const cableCurve = points => roundCorners(points, undefined, CABLE_BEND, 10);   // as build-cpo.py draws the cables
  engines.forEach(({ out }, i) => {
    const [ex, ez] = edgeConn[i];
    for (const [kind, material] of [['tx', M.fiberTx], ['rx', M.fiberRx], ['cw', M.fiberCw]])
      for (const points of fiberRoutes[i][kind]) strand(R.B, kind === 'cw' ? roundCorners(points, keepCwCorner, CW_BEND) : roundCorners(points), material, kind === 'cw' ? .008 : .007);
    R.B.box(out[0] !== 0 ? .3 : .5, .3, out[0] !== 0 ? .5 : .3, MAT.polymer, ex, 1.2, ez);
    const cable = fiberRoutes[i].cable[0];
    strand(R.B, cableCurve(cable), jacket, CABLE_R.ring, 8);
    for (const port of mpoPorts(ports[i])) strand(R.B, [cable.at(-1), [MPO.plug + .3, port[1], port[2]], port], jacket, .026);
  });
  // the front panel's stand-in: a plate, the laser modules' deck and, under it, one twin MPO cell per engine
  if (!authoredHardware) {
    const top = ELS.top + .4, under = ELS.y - ELS.h / 2;
    R.B.box(.2, top - .1, 13.5, MAT.darkSteel, MPO.x, (top + .1) / 2, 0);
    R.B.box(ELS_DECK.x[1] - ELS_DECK.x[0], ELS_DECK.thick, 2 * ELS_DECK.half, MAT.darkSteel, (ELS_DECK.x[0] + ELS_DECK.x[1]) / 2, under - ELS_DECK.thick / 2, 0);
    for (const p of ports) R.B.box(MPO.x + .15 - MPO.back, MPO.cellH, MPO.cellW, MAT.polymer, (MPO.x + .15 + MPO.back) / 2, MPO.rows[p.row], mpoZ(p.col));
  }
  // the laser modules at the front panel, each engine's two laser fibers running round the outside of the package and
  // in through the engine's own connector with its data fibers. Five modules are shown, each a long OSFP-size
  // pluggable (side-geometry ELS): four light four engines each and the fifth the last two. This allocation is
  // illustrative; published totals do not specify the cross-package wiring. The Broadcom-style package draws its own
  // sixteen (cpo-bailly.js).
  const ELSX = ELS.x0 + ELS.len / 2, nEls = elsOf(engines.length - 1) + 1, els = [];
  for (let i = 0; i < nEls; i++) { const z = ELS_Z[i]; if (!authoredHardware) R.B.box(ELS.len, ELS.top - ELS.y + ELS.h / 2, ELS.w, MAT.darkSteel, ELSX, (ELS.top + ELS.y - ELS.h / 2) / 2, z); R.B.box(0.04, 0.18, 0.5, glowMat(COL.cw, 1.5), ELS.x0 - 0.06, ELS.y, z); els.push([ELSX, z]); }
  // the cold plate, lifted and see-through; water in and out straight up
  if (!authoredHardware) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(SUB - 0.6, 0.35, SUB - 0.6), new THREE.MeshPhysicalMaterial({ color: 0xc98a5c, metalness: 0.6, roughness: 0.45, transparent: true, opacity: 0.12, depthWrite: false }));
    plate.position.set(0, Y.plate, 0); R.group.add(plate); outline(R.group, plate.geometry, [0, Y.plate, 0], 0xd9a070, 0.6);
    for (const z of [-(SUB - 0.6) / 2, (SUB - 0.6) / 2]) R.B.box(SUB - 0.6, 0.04, 0.035, edgeMetal, 0, Y.plate + 0.15, z);
    for (const x of [-(SUB - 0.6) / 2, (SUB - 0.6) / 2]) R.B.box(0.035, 0.04, SUB - 0.6, edgeMetal, x, Y.plate + 0.15, 0);
  }
  const pipeZ = -SUB / 2 + 1.0, pipeTop = Y.plate + 2.6;
  const coolant = makeBuilder();
  for (const [dx, m] of [[-1.4, MAT.pipeBlue], [1.4, MAT.pipeRed]]) coolant.add(new THREE.CylinderGeometry(0.28, 0.28, pipeTop - Y.plate, 16), m, dx, (Y.plate + pipeTop) / 2, pipeZ);
  if (!authoredHardware) for (const dx of [-1.4, 1.4]) coolant.cyl(0.4, 0.16, edgeMetal, dx, Y.plate + 0.23, pipeZ, 12);
  const coolingHardware = coolant.build(); coolingHardware.name = 'CPO cooling pipes'; scene.add(coolingHardware);

  // ---- the detail: one engine, lifted out, exploded, drawn RING_DETAIL.s times its size ----
  // the detail stands off the back-left corner, clear of every fiber and trace of the package, turned so its fibers
  // leave to the left, away from everything. The engines shrank to NVIDIA's proportions on 10/30/2026; the detail
  // keeps its drawn size, so its scale went from 2.5× to 5.4×.
  const { s, DX, DY, DZ } = RING_DETAIL, w = (lx, ly, lz) => [DX - lx, DY + ly, DZ - lz];
  const PW = CPO_DIE.ring.L * s, PD = CPO_DIE.ring.W * s;
  // the electronic die over its rect of the photonic die; its electrical edge faces the switch
  const eicD = eicBox('ring', s), electricalEdge = eicD.cx - eicD.w / 2;
  if (!authoredHardware) {
    die(R.group, M, PW, 0.15, PD, ringPicTex(), DX, DY, DZ, Math.PI);
    die(R.group, M, eicD.w, 0.12, eicD.d, ringEicTex(), ...w(eicD.cx, 0.95, eicD.cz), Math.PI);
  }
  const pcx = px => frameToLocal('ring', px, 0, s)[0], pcz = py => frameToLocal('ring', 0, py, s)[1];
  const ringAt = i => [pcx(RING.ringX(i)), pcz(RING.row(i) - RING.ringR - RING.ringGap)], txRowZ = i => pcz(RING.row(i)), rxRowZ = i => pcz(RING.rxRow(i)), pdX = pcx(RING.pdX);
  const ringBondAt = i => { const [bx, bz] = RING.bondAt(i); return [pcx(bx), pcz(bz)]; };
  // Paired pads mark face-to-face bonding; dashed registration guides cross the
  // exploded gap. They are not centimeter-long copper bond wires in a real engine.
  const bondGuides = [];
  for (let i = 0; i < 8; i++) for (const [px, pz] of [ringBondAt(i), [pdX, rxRowZ(i)]]) {
    for (const y of [0.09, 0.875]) R.B.cyl(0.033, 0.025, MAT.gold, ...w(px, y, pz), 8);
    bondGuides.push(...w(px, 0.12, pz), ...w(px, 0.85, pz));
  }
  const guide = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bondGuides, 3)),
    new THREE.LineDashedMaterial({ color: 0x8292a6, dashSize: 0.06, gapSize: 0.055, transparent: true, opacity: 0.4 }));
  guide.computeLineDistances(); R.group.add(guide);
  // Neutral diagram corner marks distinguish the separate detail from hardware.
  const corners = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = DX + sx * 4.6, z = DZ + sz * 2.25, y = DY - 0.25;
    corners.push(x - sx * 0.45, y, z, x, y, z, x, y, z, x, y, z - sz * 0.45);
  }
  R.group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)),
    new THREE.LineBasicMaterial({ color: 0x617187, transparent: true, opacity: 0.55 })));
  // the fiber attach and all 18 fibers: 8 transmit, 8 receive, 2 laser in. Surface coupling (NVIDIA, Hot Chips 2025
  // slide 14): each fiber's light turns down through a micro-lens onto a grating coupler on the photonic die's fiber
  // strip; the fibers leave the fiber block on top level, outward. FB is the fibers' height in the detail.
  const gcX = pcx(RING.gcX), FB = RING_DETAIL.FB;
  if (!authoredHardware) R.B.box(PW / 2 - (electricalEdge + eicD.w) + 0.3, 0.3, PD - 0.1, M.glass, ...w((PW / 2 + electricalEdge + eicD.w) / 2 + 0.15, 0.24, 0));
  for (let i = 0; i < 8; i++) { strand(R.B, [w(gcX, FB, txRowZ(i)), w(PW / 2 + 2.6, FB, txRowZ(i))], M.fiberTx, 0.02); strand(R.B, [w(gcX, FB, rxRowZ(i)), w(PW / 2 + 2.6, FB, rxRowZ(i))], M.fiberRx, 0.02); }
  for (const d of [-0.07, 0.07]) strand(R.B, [w(gcX, FB, pcz(RING.busY) + d), w(PW / 2 + 2.6, FB, pcz(RING.busY) + d)], M.fiberCw, 0.02);
  // the electrical side: a stub of package trace from the switch chip into the electronic chip
  for (let j = 0; j < 6; j++) R.B.box(1.6, 0.01, 0.05, MAT.copper, ...w(electricalEdge - 0.8, 0.95, -0.55 + j * 0.22));
  const EQ = engines[0];                                 // a back-side engine, the one nearest the detail
  // Corner brackets, the same drawn language as the detail's corner marks, pick
  // out the enlarged engine instead of a full wireframe box.
  const eqTicks = [], eqHW = (DIE_L + 0.16) / 2, eqHD = (DIE_W + 0.12) / 2, eqY0 = Y.eng + 0.08 - 0.15, eqY1 = Y.eng + 0.08 + 0.15, tick = 0.12;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * eqHW, z = sz * eqHD;
    eqTicks.push(x, eqY1, z, x - sx * tick, eqY1, z, x, eqY1, z, x, eqY1, z - sz * tick * 0.8, x, eqY1, z, x, eqY0, z);
    eqTicks.push(x, eqY0, z, x - sx * tick, eqY0, z, x, eqY0, z, x, eqY0, z - sz * tick * 0.8);
  }
  const eqMark = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(eqTicks, 3)),
    new THREE.LineBasicMaterial({ color: 0x62e6ff, transparent: true, opacity: 0.9 }));
  eqMark.position.set(EQ.x, 0, EQ.z); eqMark.rotation.y = -EQ.rot; R.group.add(eqMark);
  // a dotted leader from the detail to the engine it shows
  const eqTop = Y.eng + 0.08 + 0.17;
  const leader = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(DX + PW / 2 + 0.3, DY + 1.6, DZ),
    new THREE.Vector3(DX + PW / 2 + 1.2, DY + 1.6, DZ),
    new THREE.Vector3(EQ.x, eqTop + 0.8, EQ.z), new THREE.Vector3(EQ.x, eqTop, EQ.z),
  ]), new THREE.LineDashedMaterial({ color: 0x8a96a8, dashSize: 0.18, gapSize: 0.14, transparent: true, opacity: 0.8 }));
  leader.computeLineDistances(); R.group.add(leader);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: 0x8a96a8, transparent: true })); dot.position.set(EQ.x, eqTop, EQ.z); R.group.add(dot);
  // The callout belongs to the wider views. As the camera nears the engine it points at, it fades out: in the engine's
  // own view the brackets crossed the chip and the dot covered its corner (12/25/2026).
  for (const o of [eqMark, leader, dot]) fadeNear(o, dot.position);

  // ---- NVIDIA-style flows ----
  // Electrical data rides the wide bus's own lanes (one real animated stream per drawn lane — all 16, the
  // engine's whole lane count, not a subset) instead of one abstracted line: a 1.6T engine should read as
  // carrying as much as its fibers, not a trickle next to them. Transmit lanes (the drivers' half of
  // engineTraceLandings) run toward the engine; receive lanes (the TIAs' half) run back toward the switch chip —
  // both riding the same asic/entry/land points the trace above is drawn from, with a short rise at the end into
  // the stacked die (the same pierce the single abstracted flow used before). One LaneFlow per direction keeps
  // this at the same two dataFlow entries (and draw calls) per engine as before.
  // The rise ends under the electronic chip, not on its top face (12/13/2026). It used to end on the face (Y.eng +
  // 0.1), where each lane's tip landed on a drawn driver or receiver cell. The packaged engines now show the chip's
  // bare silicon back (side-cpo-blender.js DIE_BACK), and on a plain mirror 16 lane tips and their pulses read as
  // stray marks. At Y.eng a tip is 0.108 under the face: deeper than the film style's lift (flow-film.js) draws it.
  const ringHalf = ringLandings.length / 2;
  engines.forEach((e, i) => {
    const { scale } = engineBusWidth('ring', engines, e);
    const laneUp = ([asic, entry, land]) => {
      const [lx, lz] = land, top = [lx - e.out[0] * 0.1, Y.eng, lz - e.out[1] * 0.1];
      return [[asic[0], LANE_Y + 0.016, asic[1]], [entry[0], LANE_Y + 0.016, entry[1]], [land[0], LANE_Y + 0.016, land[1]], top];
    };
    const lanesOf = set => set.map(([px, py]) => engineBusPoint('ring', e, e.r, px, py, scale, engineEntryRadius('ring', e))).map(laneUp);
    // The route-ribbon overlay (flow-ribbons.js) draws every one of a flow's own path segments at full glow; with
    // 16 real lane segments this close together, across 18 engines, that reads as one solid sheet rather than a
    // bus. Tone it down the same way rack-optics.js does for its own per-lane flows; the moving pulses still
    // carry the "several lanes" read at full brightness.
    const bus = lanes => Object.assign(laneFlow(lanes, 'eth', { ...FLOW.elecBus, audit: AU.onBus }), { ribbonIntensity: 0.3 });
    R.addFlow('data', bus(lanesOf(ringLandings.slice(0, ringHalf))));
    R.addFlow('data', bus(lanesOf(ringLandings.slice(ringHalf)).map(l => [...l].reverse())));
    // Every modeled engine is active. These route-level marks sample its lane
    // bundle; they are not a count of fibers or a bandwidth scale.
    // Light out rides the ribbon to the edge connector, then the top of the engine's cable to one of its two ports;
    // light in comes back the same way from the other.
    // (one transmit and one receive path are shown per engine; each port carries both directions)
    const routes = fiberRoutes[i], cable = cableCurve(routes.cable[0]), [portA, portB] = mpoPorts(ports[i]), lift = CABLE_R.ring + .012;
    const leg = port => [[MPO.plug + .3, port[1], port[2]], port];   // the cable's leg into that port
    R.addFlow('data', flow([...roundCorners(routes.tx[3]), ...alongCable(cable, -.03, lift), ...leg(portA)], 'tx', { ...FLOW.light, audit: AU.throughConnector }));
    R.addFlow('data', flow([...roundCorners(routes.rx[3]), ...alongCable(cable, .03, lift), ...leg(portB)].reverse(), 'rx', { ...FLOW.light, audit: AU.throughConnector }));
    R.addFlow('data', flow(roundCorners(routes.cw[0], keepCwCorner, CW_BEND), 'cw', { ...FLOW.cw, audit: AU.throughConnector }));
  });
  // in the detail: electrical in to a driver, down a bond to its ring; laser light along the bus; light out; light in
  // to a photodiode, up a bond to its TIA, electrical out
  for (const i of [1, 4, 6]) {
    const zIn = -0.55 + (i % 3) * 0.22, zOut = 0.55 - (i % 3) * 0.22;
    const [rx_] = ringAt(i), [bondX, bondZ] = ringBondAt(i);
    R.addFlow('data', flow([w(electricalEdge - 1.6, 0.96, zIn), w(electricalEdge, 0.96, zIn), w(bondX, 0.89, bondZ), w(bondX, 0.09, bondZ)], 'eth', { ...FLOW.elec, audit: AU.throughBond }));
    // light turns down (or up) through the micro-lens at the grating coupler: surface coupling, not the die's edge
    R.addFlow('data', flow([w(PW / 2 + 2.6, FB, pcz(RING.busY)), w(gcX, FB, pcz(RING.busY)), w(gcX, 0.09, pcz(RING.busY)), w(pcx(RING.manX), 0.09, pcz(RING.busY)), w(pcx(RING.manX), 0.09, txRowZ(i)), w(rx_, 0.09, txRowZ(i))], 'cw', { ...FLOW.cw, audit: AU.throughGlass }));
    R.addFlow('data', flow([w(rx_, 0.09, txRowZ(i)), w(gcX, 0.09, txRowZ(i)), w(gcX, FB, txRowZ(i)), w(PW / 2 + 2.6, FB, txRowZ(i))], 'tx', { ...FLOW.light, audit: AU.throughGlass }));
    R.addFlow('data', flow([w(PW / 2 + 2.6, FB, rxRowZ(i)), w(gcX, FB, rxRowZ(i)), w(gcX, 0.09, rxRowZ(i)), w(pdX, 0.09, rxRowZ(i))], 'rx', { ...FLOW.light, audit: AU.throughGlass }));
    R.addFlow('data', flow([w(pdX, 0.09, rxRowZ(i)), w(pdX, 0.89, rxRowZ(i)), w(electricalEdge, 0.96, zOut), w(electricalEdge - 1.6, 0.96, zOut)], 'eth', { ...FLOW.elec, audit: AU.throughBond }));
  }
  // The rise ends under the part it feeds, inside the substrate: a pulse is drawn longer than its path (flow-film.js), and
  // from a path that ended in the die its tip stood out of the clean silicon as a bright bead (12/25/2026).
  const POWER_TOP = Y.inter;
  engines.forEach(({ x, z }) => R.addFlow('power', flow([[x, -1.0, z], [x, Y.sub, z], [x, POWER_TOP, z]], 'v33', { ...FLOW.power, audit: AU.upStack })));
  // Heat per part on the site's one log rule (src/heat.js, PART_W.cpo): each engine, then the water carrying it all.
  engines.forEach(({ x, z }, i) => R.addFlow('heat', tagHeat(flow([[x, Y.eng + 0.1, z], [x, Y.plate - 0.2, z]], 'hot', FLOW.heat), `engine-${i}`, PART_W.cpo.engine)));
  R.addFlow('heat', tagHeat(flow([[-1.4, pipeTop, pipeZ], [-1.4, Y.plate, pipeZ], [-1.4, Y.plate, 3], [1.4, Y.plate, 3], [1.4, Y.plate, pipeZ], [1.4, pipeTop, pipeZ]], 'cool', { count: 10, speed: 1.6, size: 0.06, k: 2.2, trail: false }), 'coldplate-water', PART_W.cpo.asic + engines.length * PART_W.cpo.engine, 'carrier'));

  // the laser modules' power: up from the host board through the riser under each module's inner end, the deck and
  // the berth's connector into the module, then to its inner end (the board runs on to the front panel since
  // 12/13/2026, the modules on a deck over the fiber cables; before, these started in the air beside the board)
  els.forEach((_, i) => { const [x, z] = ELS_DECK.risers[i]; R.addFlow('power', flow([[x, Y.board + 0.07, z], [x, ELS.y - 0.2, z], [ELS.x0 + 0.4, ELS.y - 0.2, z]], 'v33', { ...FLOW.power, audit: AU.intoEls })); });
  // ---- shared flows: the switch chip's power and heat ----
  const shared = (mode, f) => { lists[mode].push(f); scene.add(f.group); };
  // One set serves both designs, so it stays inside both dies: the square one's active width (0.2 cm off its edge),
  // and across the NVIDIA-style die's shorter way 0.1 cm off its edge.
  const activeDieSpan = (ASIC_HALF - .2) * 2, activeDieDepth = Math.min(activeDieSpan, (ASIC_DIE.ring[1] - .1) * 2);
  // The audit's declaration follows the design on screen: both packages are drawn solid, each with its own layers, so
  // this rise runs inside them on purpose (AU.upStack, AU.upSolidStack).
  const coreAudit = { get through() { return (kind === 'mzm' ? AU.upSolidStack : AU.upStack).through; }, get why() { return (kind === 'mzm' ? AU.upSolidStack : AU.upStack).why; } };
  for (let i = 0; i < 24; i++) { const x = (rnd() - 0.5) * activeDieSpan, z = (rnd() - 0.5) * activeDieDepth; shared('power', flow([[x, -1.2, z], [x, Y.sub, z], [x, POWER_TOP, z]], 'core', { ...FLOW.power, audit: coreAudit })); }
  // A few sampled columns read as rising heat; a dense sheet hid the die and the plate behind it.
  for (let i = 0; i < 14; i++) { const x = (rnd() - 0.5) * activeDieSpan, z = (rnd() - 0.5) * activeDieDepth; shared('heat', tagHeat(flow([[x, Y.die + 0.06, z], [x, Y.plate - 0.2, z]], 'hot', FLOW.heat), 'asic', PART_W.cpo.asic)); }

  // ======================= labels =======================
  const FZ = SUB / 2 + 4.6;                              // the labels stand in front of the package, clear of the view's buttons
  // captions that belong to one design; setVariant shows the current design's
  const viewLabel = (k, ...a) => { const sprite = label(scene, ...a); sprite.userData.cpoVariant = k; return sprite; };
  label(scene, 'Co-packaged optics · one switch package', [0, 0.6, FZ], '#e8ecf2', 0.36);
  viewLabel('ring', 'Layout after NVIDIA’s package photo · sizes representative · counts are NVIDIA’s', [0, 0.1, FZ], note, 0.2).userData.caption.offHardware = true;
  viewLabel('ring', '18 engines × 1.6 Tb/s = 28.8 Tb/s each way', [0, -0.3, FZ], unitCol, 0.2);
  viewLabel('ring', 'Each engine: 8 lanes × 200 Gb/s = 1.6 Tb/s each way, like one 1.6T module', [0, -0.65, FZ], unitCol, 0.17);
  viewLabel('ring', `One engine lifted out · ${s}× · rings drawn larger`, [DX, DY - 0.45, DZ + 2.2], '#e8ecf2', 0.15).userData.caption.offHardware = true;
  viewLabel('ring', 'Electronic chip: drivers (TX) and TIAs (RX)', [DX, DY + 2.35, DZ - 1.6], unitCol, 0.15);
  viewLabel('ring', 'Photonic chip: ring modulators (TX), photodiodes (RX)', [DX, DY + 0.55, DZ + 2.0], unitCol, 0.15);
  viewLabel('ring', 'Light · all 8 lanes each way: 8 TX, 8 RX fibers, 2 laser fibers', [DX - PW / 2 - 1.6, DY + 0.75, DZ], COL.tx, 0.15);
  viewLabel('ring', 'Fibers couple through micro-lenses on top, not the edge', [DX - PW / 2 - 1.6, DY + 0.45, DZ], note, 0.13);
  viewLabel('ring', 'TX / RX fibers · one cable per engine → its two MPO ports at the front panel', [0, 2.4, 7.8], COL.tx, .16);
  // (the ports' captions in front of the panel's near end: the ports lie under the laser modules, as on NVIDIA's panel)
  viewLabel('ring', 'Front panel · MPO ports under the laser modules · 36 of the switch’s 144 · two 800G ports per engine', [ELSX, 1.0, ELS_Z.at(-1) + 2.5], COL.tx, 0.16).userData.caption.offHardware = true;
  viewLabel('ring', 'The cables run under the modules’ deck · port and cable sizes and the cable routes representative', [ELSX, 0.65, ELS_Z.at(-1) + 2.5], note, 0.13).userData.caption.offHardware = true;   // two lines long: it lay over the panel it stands before
  label(scene, 'Lower amber fibers: laser supply only · no engine-to-engine optical loop', [0, .5, 7.8], COL.cw, .14);
  label(scene, 'Electrical · copper traces in the substrate', [0, Y.subTop + 0.5, -2.6], COL.elec, 0.15);
  viewLabel('ring', 'Laser modules · OSFP-size pluggables · 8 lasers each, 2 laser fibers per engine', [ELSX, ELS.top + 1.05, 0], COL.cw, 0.16);
  viewLabel('ring', 'Five shown · the fifth lights two engines · allocation illustrative · 18 serve the four-package switch', [ELSX, ELS.top + .7, 0], note, 0.13);

  // ======================= Broadcom-style package =======================
  const bailly = buildBailly({ view: views.mzm, M, B: views.mzm.B, authoredHardware, Y, viewLabel, FZ });
  // one heat rule over both packages' streams: sources against sources, carriers (water, air) against carriers
  balanceHeat(heatFlows);

  scene.add(S.build()); scene.add(N.build({ cast: false }));
  for (const k of CPO_VARIANTS) views[k].group.add(views[k].B.build({ cast: false }));

  const view = (p, v, t) => ({ pos: p, view: { pos: v, target: t } });
  // Fitted views: the whole subject box (not just the pin) is kept inside the
  // area left clear by the page title, layer switch and buttons at any aspect.
  const fitted = (p, v, t, size) => ({ pos: p, view: { pos: v, target: t, focus: p, detailSize: size } });
  const stack = w(0.1, 0.55, 0), stackSize = [3.5, 1.2, 2.5];
  // The landscape cards' whole-package views: the package and its laser modules, out to their noses, fitted at any
  // canvas shape from the card's own direction (10/30/2026: the NVIDIA-style modules grew to OSFP size, about 10 cm).
  const LANDSCAPE = { ring: [[5.7, 1.7, 0.5], [23.8, 3.7, 14.8]], mzm: [[4.4, 2.0, 0.5], [20.2, 4.3, 14.8]] };
  const landscape = (k, pin, dir) => { const [t, size] = LANDSCAPE[k]; return fitted(pin, t.map((v, i) => v + dir[i]), t, size); };
  const [r3x, r3z] = ringAt(3);
  const hs = {
    asic: fitted([0, Y.die + 0.1, 0], [-1, 8.5, 7], [0, Y.die, 0], [3.6, 0.5, 3.6]),
    serdes: view([asicEdge(engines[7])[0], Y.subTop + 0.1, asicEdge(engines[7])[1] + 0.15], [engines[7].x + 1.2, 4.2, engines[7].z + 2.6], [engines[7].x * 0.6, Y.subTop, engines[7].z * 0.6]),
    engine: view([EQ.x, Y.eng + 0.15, EQ.z], [EQ.x + 1.6, 3.6, EQ.z + 2.4], [EQ.x, Y.eng, EQ.z]),
    // the electronic chip's pin on a driver block, over lane 6's ring; the rings' and photodiodes' on the photonic die
    eic: fitted(w(pcx(CPO_RING.ringX(6)), 1.1, pcz(CPO_RING.ringZ(6))), [DX + 1.5, DY + 4.2, DZ + 4.2], stack, stackSize),
    rings: fitted(w(r3x, 0.12, r3z), [DX + 0.5, DY + 3.6, DZ + 3.8], stack, stackSize),
    pd: fitted(w(pdX, 0.12, rxRowZ(4)), [DX + 1.2, DY + 2.3, DZ - 4.0], stack, stackSize),
    // the five modules whole, from the front panel's side, their noses toward the viewer (12/27/2026; from over the
    // package until then, which hid them), with the package edge they feed: fitted at any canvas shape
    els: fitted([ELSX, ELS.top + 0.15, ELS_Z[2]], [26.2, 8.6, 10.4], [14.6, 1.9, .4], [7.4, 3.6, 13.4]),
    fiberout: fitted([edgeConn[7][0], 1.45, edgeConn[7][1]], [edgeConn[7][0] + 4, 7.5, 10.7], [edgeConn[7][0], 1.6, 5.9], [4.2, 1.6, 3.4]),
    // Pinned on the plate's return-leg microchannels, visible from the ASIC view too.
    coldplate: view([1.65, Y.plate + 0.14, 1.0], [6, 10, 11], [0, 2.4, 0]),
    // Landscape cards (who ships CPO, where it is heading): pinned on the molded frame's two left corner bosses, whole-package views.
    // (fitted to the package and its laser modules, out to their noses, per package: see landscape below)
    today: landscape('ring', [-SUB / 2 + 0.4, 1.68, SUB / 2 - 0.4], [-7.5, 8.8, 13]),
    next: landscape('ring', [-SUB / 2 + 0.4, 1.68, -SUB / 2 + 0.4], [-11.5, 8.8, 4]),
    mzmToday: landscape('mzm', [-SUB / 2 + 0.4, 1.22, SUB / 2 - 0.4], [-7.5, 8.8, 13]),
    mzmNext: landscape('mzm', [-SUB / 2 + 0.4, 1.22, -SUB / 2 + 0.4], [-11.5, 8.8, 4]),
  };
  const pins = {
    ring: {
      power: { asic: hs.asic, engine: hs.engine, els: hs.els, today: hs.today, next: hs.next },
      data: { asic: hs.asic, serdes: hs.serdes, eic: hs.eic, rings: hs.rings, pd: hs.pd, els: hs.els, fiberout: hs.fiberout, today: hs.today, next: hs.next },
      // Heat looks in under the lifted plate: the die glows below, its heat rises into the channels above.
      heat: { asic: view(hs.asic.pos, [1.2, 3.55, 10.5], [0, 2.75, 0]), coldplate: hs.coldplate },
    },
    mzm: {
      power: { ...bailly.hotspots, today: hs.mzmToday, next: hs.mzmNext },
      data: { ...bailly.dataHotspots, today: hs.mzmToday, next: hs.mzmNext },
      heat: bailly.heatHotspots,
    },
  };
  // The power layer's glow (src/power-glow.js): the switch chip, each engine or tile, and each laser module that
  // lights one, on the interposer or board under it. Both packages keep one reference (the switch chip), and the
  // toggle switches the other package's parts off.
  const pw = PART_W.cpo, onSlab = Y.inter + 0.056, lit = list => new Set(list.map(e => e.els));
  // The NVIDIA-style package's supply paths run inside it, out of sight, so this glow at the foot of each fed part is what
  // shows the power there: a faint soft light on the substrate round the chip and on the carrier round each engine, kept
  // short so it stays off the lanes and the neighbours (12/25/2026).
  const powerDraw = [
    ...CPO_VARIANTS.map(k => ({ id: k === 'ring' ? 'asic' : 'mzm-asic', part: k === 'ring' ? 'asic' : 'mzm-asic', variants: [k], watts: pw.asic, at: [0, onSlab, 0], size: ASIC_DIE[k].map(h => h * 2), ...(k === 'ring' && { gain: 2.4, margin: .3 }) })),
    ...engines.map((e, i) => ({ id: `engine-${i}`, part: 'engine', variants: ['ring'], watts: pw.engine, volt: 'v33', at: [e.x, Y.eng - 0.028, e.z], size: [DIE_L, DIE_W], yaw: -e.rot, gain: 3, margin: .16 })),
    ...bailly.tiles.map((t, i) => ({ id: `tile-${i}`, part: 'mzm-engine', variants: ['mzm'], watts: pw.tile, volt: 'v33', at: [t.x, MY - 0.035, t.z], size: [t.L, t.W], yaw: -t.rot })),
    ...els.map(([x, z], i) => ({ id: `ring-els-${i}`, part: 'els', variants: ['ring'], watts: lit(engines).has(i) ? pw.els : 0,
      volt: 'v33', at: [x, ELS.y - ELS.h / 2 - 0.005, z], size: [ELS.len, ELS.w] })),
    ...bailly.lasers.map(([x, y, z], i) => ({ id: `mzm-els-${i}`, part: 'mzm-laser', variants: ['mzm'], watts: pw.els,
      volt: 'v33', at: [x, y - bailly.laserH / 2 - 0.005, z], size: [bailly.laserLen, bailly.laserW] })),
  ];
  const glowActive = p => !p.variants || p.variants.includes(kind);
  // Those halos are a millimetre or two of light, right for the close views and lost from the overview, where the level's
  // power then showed next to nothing (12/25/2026). From further off each fed part stands in a wider pool of the same light,
  // which fades as the camera comes in: the switch chip; each engine, and the substrate under each trio's carrier (what
  // still shows with the lids on); each tile; and the board at the laser modules' inner ends, where their power comes up.
  // Light on boards and carriers only: whatever stands on them hides it. The
  // same rule and reference; the chip's is held to half, because its light is near white and lay round it like a plate.
  const POOL = 1.1, pool = (e, more) => ({ volt: 'v33', gain: POOL, ...e, ...more });
  const onBoard = Y.board + 0.085, risers = (modules, x0, w, watts) => [...new Set(modules.map(([, z]) => z))].map(z => ({ watts, at: [x0 + .1, onBoard, z], size: [.4, w] }));
  const pools = powerGlowLayer([
    ...powerDraw.filter(e => /asic$/.test(e.id)).map(e => pool(e, { volt: undefined, gain: .5, margin: .8 })),
    ...powerDraw.filter(e => /^engine-/.test(e.id)).map(e => pool(e, { margin: .55 })),
    ...SUBS.map(osaRect).map(([x0, z0, x1, z1]) => pool({ variants: ['ring'], watts: 3 * pw.engine, at: [(x0 + x1) / 2, Y.subTop + .012, (z0 + z1) / 2], size: [x1 - x0, z1 - z0], margin: 1.1 })),
    ...powerDraw.filter(e => /^tile-/.test(e.id)).map(e => pool(e, { margin: .6 })),
    ...risers(ELS_Z.map(z => [0, z]), ELS.x0, ELS.w - .5, 2 * pw.els).map(e => pool(e, { variants: ['ring'], margin: .75, gain: .5 })),   // (a rim at the modules' feet: wider and brighter it washed the black board blue)
    ...risers(bailly.lasers.map(([, , z]) => [0, z]), PLS.x0, PLS.w - .4, 2 * pw.els).map(e => pool(e, { variants: ['mzm'], margin: .75, gain: .5 })),
  ], { color: VOLT.core.css, refWatts: pw.asic });
  pools.mesh.name = 'Power pools from further off'; scene.add(pools.mesh);
  const poolsAt = new THREE.Vector3(0, Y.eng, 0), eye = new THREE.Vector3();
  pools.mesh.onBeforeRender = (renderer, _scene, camera) => {
    pools.setNear(THREE.MathUtils.smoothstep(eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(poolsAt), 7, 17));
  };
  let builtRef = null;
  let kind = 'ring';
  const viewSprites = scene.children.filter(o => o.isSprite && o.userData.cpoVariant);
  function setVariant(next) {
    kind = CPO_VARIANTS.includes(next) ? next : 'ring';
    for (const k of CPO_VARIANTS) views[k].group.visible = views[k].flowGroup.visible = k === kind;
    coolingHardware.visible = kind === 'ring';
    for (const sprite of viewSprites) sprite.visible = sprite.userData.cpoVariant === kind;
    builtRef?.powerGlow?.setActive(glowActive); pools.setActive(glowActive);
  }
  setVariant('ring');
  // The ring and Mach-Zehnder packages measure about 1.2 units apart on x (tools/orbit-center.mjs),
  // too far apart to share one orbit pivot at the 3% tolerance used for this level. Each variant's
  // pos keeps the same offset from target as the one camera this replaces (so the opening frame for
  // 'ring', the default, is unchanged), applied to the Mach-Zehnder package's own measured centre.
  // This builder's own (native, ?module=native) geometry, not side-cpo-blender.js's authored hardware:
  // ring's visible cold-plate (coolingHardware, shown only for 'ring') measures noticeably taller than
  // mzm's package, so the two pivots differ in y by more than the two packages' x offset alone would.
  // 10/30/2026 (hardware audit): the NVIDIA-style laser modules are now OSFP-size, about 10 cm long, so the ring view
  // centres further right and stands back a little to keep them in frame; the Broadcom-style view's sixteen modules
  // reach about 4 cm less far. Offsets from target scaled from the cameras these replace.
  const CAMERA = {
    ring: { pos: [1.2, 26.3, 28.0], target: [1.2, 3.37, -.99], portrait: { pos: [18.2, 34.1, 29.6], target: [1.2, 3.37, -.99] } },
    mzm: { pos: [-1.6, 23.5, 25.22], target: [-1.6, 2.5, -1.28], portrait: { pos: [14.4, 30.8, 26.72], target: [-1.6, 2.5, -1.28] } },
  };
  return builtRef = {
    scene, flows, dataFlows, heatFlows, coolingHardware,
    powerDraw, powerDrawRef: pw.asic, powerDrawActive: glowActive,
    variant: {
      get kind() { return kind; }, set: setVariant, views, bailly,
      intro: mode => cpoIntro(kind, mode),
      // the data subtitle names each package by its engines (the level's own, for the ring package, is in data.js)
      sub: mode => kind === 'mzm' && mode === 'data' ? '8 Mach-Zehnder engine tiles · 51.2T' : null,
      partCopy: (part, mode) => cpoPartCopy(kind, part, mode),
      spriteVisible: sprite => !sprite.userData.cpoVariant || sprite.userData.cpoVariant === kind,
    },
    get camera() { return { ...CAMERA[kind], near: 0.05, far: 500, min: 2, max: 90 }; },
    get hotspots() { return pins[kind].power; },
    get dataHotspots() { return pins[kind].data; },
    get heatHotspots() { return pins[kind].heat; },
    update(t) {
      if (builtRef.powerGlow) pools.mesh.material.uniforms.uPulse = builtRef.powerGlow.mesh.material.uniforms.uPulse;   // still, with reduced motion
      pools.update(t, state.mode);
      eqMark.userData.full = bailly.mark.userData.full = 0.62 + 0.3 * Math.sin(t * 1.6);
      if (asicTop) asicTop.emissiveIntensity = state.mode === 'heat' ? 0.5 + 0.08 * Math.sin(t * 2) : 0;
    },
  };
}
export { BAILLY_DETAIL };
