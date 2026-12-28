// The CPO level's Broadcom-style package (Reed, 10/01/2026): a 51.2T Bailly-class package, eight 6.4T engine tiles
// around a Tomahawk 5-class switch chip (Broadcom's Bailly release: "eight silicon photonics based 6.4-Tbps optical
// engines" with "Tomahawk®5"), two to a side on all four sides of the chip, each facing it, as Broadcom's Hot Chips
// 2024 package and system photos show them (slides 7 and 12). Each tile is a photonic die with segmented Mach-Zehnder modulators (write-ups of Broadcom's ISSCC 2026
// paper 23.4) flip-chipped onto a fan-out package that embeds its 7 nm electronic die in mold compound, with
// through-mold vias beside it (Hot Chips 2024 slide 13); four FR4 wavelengths a fiber, a Broadcom Fiber Connector at
// its outer end and sixteen pluggable laser modules at the front (slide 7). The reference system is air-cooled, so a
// finned heat sink stands where the NVIDIA-style package draws its cold plate. Sizes, the tile floorplan and the
// fiber routing are representative (evidence.js 'cpo-bailly-layout'). Until 10/30/2026 the electronic die was drawn
// on top with through-silicon vias and five laser modules were drawn (hardware audit); from then until 12/13/2026 the
// tiles stood in four corner pods facing two sides, a misreading of slide 7's photo (side-geometry.js BAILLY).
// Each tile's 32 data fibers leave its connector as one fiber cable to its block of 16 duplex LC ports on the front
// panel, over its two laser modules (12/13/2026; until then two ribbons that ended in the air beside the package).
// This file builds the runtime half of that package: native stand-in geometry (the authored build draws the real
// meshes from the same layout), flows, captions, guides and pins, all into the package's own groups.
import { THREE, MAT, flow, laneFlow, die, strand, trace, label, FLOW, COL, note, unitCol, glowMat } from './side-kit.js';
import { CPO_MZM, CPO_EIC, CPO_DIE, BAILLY, BAILLY_STACK, PLS, PLS_Z, LC, lcPorts, CABLE_R, CABLE_BEND, BAILLY_BUILDUP, baillyLayout, baillyFiberRoutes, baillyAsicTap, eicBox, frameToLocal, cpoBlocks, engineTraceLandings, landingWorld, tileEntry, engineBusWidth, engineBusPoint, engineEntryRadius } from './side-geometry.js';
import { eicMzmTex, mzmCpoPicTex } from './cpo-variants.js';
import { roundCorners, alongCable, CPO_AUDIT as AU } from './side-cpo-routes.js';
import { fadeNear } from './cpo-ring-detail.js';
import { baillySink, gapZ, finZ, SINK } from './cpo-bailly-sink.js';
import { tagHeat, PART_W } from '../heat.js';

export const BAILLY_DETAIL = BAILLY.detail;
// the tiles' photonic die center, on the fan-out layer (BAILLY_STACK), and the electronic die's, inside that layer
export const MY = (BAILLY_STACK.pic[0] + BAILLY_STACK.pic[1]) / 2, EICY = (BAILLY_STACK.fo[0] + BAILLY_STACK.fo[1]) / 2;
// where the detail's electronic-chip and modulator pins sit along the tile, in frame px (see the pins below)
export const PIN_EIC_X = 45, PIN_MOD_X = 375;
// the build-up layers' top, where the package traces and the lanes' moving data run (BAILLY_STACK.sub; until
// 12/12/2026 they ran on the package substrate, 4.6 mm below the tiles they feed)
const TOP = BAILLY_STACK.sub[1];

export function buildBailly({ view, M, B, authoredHardware, Y, viewLabel, FZ }) {
  const { group, addFlow } = view;
  const tiles = baillyLayout(), routes = tiles.map(baillyFiberRoutes);
  const D = CPO_DIE.mzm, { s, DX, DY, DZ, EY } = BAILLY_DETAIL;
  // the sixteen pluggable laser modules: two rows of eight at the front panel, one column per tile
  const PLSX = PLS.x0 + PLS.len / 2, lasers = PLS_Z.flatMap(z => PLS.rows.map(y => [PLSX, y, z]));
  // ---- native stand-ins for the authored meshes ----
  if (!authoredHardware) {
    const pic = mzmCpoPicTex(), eic = eicMzmTex(), e = eicBox('mzm'), foH = BAILLY_STACK.fo[1] - BAILLY_STACK.fo[0];
    B.box(2 * BAILLY_BUILDUP, TOP - BAILLY_STACK.sub[0], 2 * BAILLY_BUILDUP, MAT.pcbBlack, 0, (BAILLY_STACK.sub[0] + TOP) / 2, 0);   // the organic build-up layers under the switch chip and tiles
    for (const t of tiles) {
      B.box(D.L, foH, D.W, MAT.pcbBlack, t.x, EICY, t.z, -t.rot);                                  // the fan-out layer
      die(group, M, e.w, foH + 0.002, e.d, eic, t.x + t.out[0] * e.cx, EICY, t.z + t.out[1] * e.cx, -t.rot);   // the electronic die in it
      die(group, M, D.L, 0.06, D.W, pic, t.x, MY, t.z, -t.rot);                                     // the photonic die on top
      const c = (BAILLY.conn[0] + BAILLY.conn[1]) / 2;
      B.box(BAILLY.conn[1] - BAILLY.conn[0], BAILLY.connH, D.W, MAT.polymer, t.out[0] * c + t.tan[0] * t.t, MY + 0.09, t.out[1] * c + t.tan[1] * t.t, -t.rot);
    }
    for (const [x, y, z] of lasers) B.box(PLS.len, PLS.h, PLS.w, MAT.darkSteel, x, y, z);
    // the front panel's stand-in over the laser bays: a plate and each tile's block of duplex LC ports
    const top = LC.y0 + (LC.rows - 1) * LC.rowPitch + .35;
    B.box(.2, top - .1, 12.4, MAT.darkSteel, LC.x, (top + .1) / 2, 0);
    for (const t of tiles) for (const [, y, z] of lcPorts(t)) B.box(LC.x + .15 - LC.back, LC.h, LC.w, MAT.polymer, (LC.x + .15 + LC.back) / 2, y, z);
    group.add(baillySink(Y.plate));                                   // the heat sink, as the authored build draws it too
    const dp = mzmCpoPicTex(), de = eicMzmTex(), ed = eicBox('mzm', s);
    die(group, M, D.L * s, 0.15, D.W * s, dp, DX, DY, DZ, Math.PI);                       // the photonic die, on top
    die(group, M, ed.w, 0.12, ed.d, de, DX - ed.cx, DY + EY, DZ - ed.cz, Math.PI);         // the electronic die, below it
  }
  // each laser module's exit faces the package; its laser fiber starts there
  for (const [, y, z] of lasers) B.box(0.04, 0.14, 0.4, glowMat(COL.cw, 1.5), PLS.x0 - 0.06, y, z);
  // the substrate's entrance point for each tile (used below by the data flow and the SerDes pin only)
  const inner = tileEntry;
  // package traces: a wide, evenly pitched bus from the switch chip's SerDes edge, landing straight on the
  // driver and TIA cells across the tile's whole electrical edge (one trace per lane shown, 16; see
  // engineTraceLandings in side-geometry.js). Each trace leaves the ASIC already at its own lane's offset — no
  // shared trunk — spreads to that offset over the run to the tile's own inner edge (engineEntryRadius; for this
  // design, which never needs to narrow, that is a straight, parallel line start to entry), then runs straight
  // into the die to its cell.
  const landings = engineTraceLandings('mzm'), entryR = engineEntryRadius('mzm');
  tiles.forEach(t => {
    const { desired, scale } = engineBusWidth('mzm', tiles, t, baillyAsicTap);
    const pitch = landings.length > 1 ? (2 * desired) / (landings.length - 1) : desired;
    const w = Math.min(0.022, pitch * 0.4);
    for (const [px, py] of landings) {
      const [asic, entry, land] = engineBusPoint('mzm', t, t.r, px, py, scale, entryR, baillyAsicTap);
      trace(B, asic, entry, TOP + 0.001, w);
      trace(B, entry, land, TOP + 0.001, w);
    }
  });
  // fibers: each tile's two laser fibers; its fiber cable to the front panel; the cable's 16 fiber pairs fanned out
  // to its 16 duplex LC ports
  const jacket = new THREE.MeshStandardMaterial({ color: 0x8a929c, metalness: 0.05, roughness: 0.6 });
  const cableCurve = points => roundCorners(points, undefined, CABLE_BEND, 10);   // as build-cpo.py draws the cables
  tiles.forEach((t, i) => {
    for (const points of routes[i].cw) strand(B, cableCurve(points), M.fiberCw, .008);   // beside the cable, bent as it is
    strand(B, cableCurve(routes[i].cable[0]), jacket, CABLE_R.mzm, 8);
    for (const points of routes[i].fan) strand(B, points, jacket, .02);
  });

  // ---- the detail: one tile, lifted out, exploded, drawn 3.5x: the photonic die on top, the fan-out layer below ----
  const w = (lx, ly, lz) => [DX - lx, DY + ly, DZ - lz];
  const L = D.L * s, W = D.W * s;
  const pcx = px => frameToLocal('mzm', px, 0, s)[0], pcz = py => frameToLocal('mzm', 0, py, s)[1];
  const ed = eicBox('mzm', s), eEdge = ed.cx - ed.w / 2, Z = CPO_MZM;
  // the bond heights: under the photonic die (its face, flip-chipped down) and on top of the electronic die
  const PB = -0.087, EB = EY + 0.072;
  // every lane's bonds: three on its electrode segments, one on its photodiode (64 lanes each way)
  const bonds = [];
  for (let i = 0; i < Z.lanes; i++) {
    for (let k = 0; k < Z.segments; k++) bonds.push([pcx(Z.pad(k)), pcz(Z.row(i))]);
    bonds.push([pcx(Z.pdX), pcz(Z.rxRow(i))]);
  }
  const guides = [];
  for (const [px, pz] of bonds) {
    B.cyl(0.0065, 0.012, MAT.gold, ...w(px, PB, pz), 8); B.cyl(0.0065, 0.025, MAT.gold, ...w(px, EB, pz), 8);
    guides.push(...w(px, PB - 0.02, pz), ...w(px, EB + 0.02, pz));
  }
  const guide = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(guides, 3)),
    new THREE.LineDashedMaterial({ color: 0x8292a6, dashSize: 0.06, gapSize: 0.055, transparent: true, opacity: 0.4 }));
  guide.computeLineDistances(); group.add(guide);
  if (!authoredHardware) {
    B.box(0.4, 0.4, W - 0.2, M.glass, ...w(L / 2 + 0.2, 0.1, 0));
    const groups = Array.from({ length: Z.groups }, (_, g) => g);
    for (const [rows, mat, y] of [[groups.map(Z.txOut), M.fiberTx, 0.1], [groups.map(Z.rxIn), M.fiberRx, 0.14], [Z.lasers, M.fiberCw, 0.1]])
      for (const r of rows) strand(B, [w(L / 2 + 0.4, y, pcz(r)), w(L / 2 + 2.6, y, pcz(r))], mat, 0.02);
    for (let j = 0; j < 6; j++) B.box(1.6, 0.01, 0.05, MAT.copper, ...w(eEdge - 0.8, EY, -0.55 + j * 0.22));
  }
  // corner marks round the detail, a bracket on the tile it shows and a dotted leader between them
  const corners = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = DX + sx * (L / 2 + 1.0), z = DZ + sz * (W / 2 + 0.9), y = DY + EY - 0.25;
    corners.push(x - sx * 0.45, y, z, x, y, z, x, y, z, x, y, z - sz * 0.45);
  }
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)),
    new THREE.LineBasicMaterial({ color: 0x617187, transparent: true, opacity: 0.55 })));
  const EQ = tiles[6];   // the back side's left tile, the one nearest the detail
  const ticks = [], hw = D.L / 2 + 0.1, hd = D.W / 2 + 0.1, y0 = MY - 0.1, y1 = MY + 0.25, tick = 0.34;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * hw, z = sz * hd;
    ticks.push(x, y1, z, x - sx * tick, y1, z, x, y1, z, x, y1, z - sz * tick * 0.8, x, y1, z, x, y0, z);
    ticks.push(x, y0, z, x - sx * tick, y0, z, x, y0, z, x, y0, z - sz * tick * 0.8);
  }
  const mark = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3)),
    new THREE.LineBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0.9 }));
  mark.position.set(EQ.x, 0, EQ.z); mark.rotation.y = -EQ.rot; group.add(mark);
  const leader = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(DX + L / 2 + 0.3, DY + 1.6, DZ), new THREE.Vector3(DX + L / 2 + 1.2, DY + 1.6, DZ),
    new THREE.Vector3(EQ.x, y1 + 0.8, EQ.z), new THREE.Vector3(EQ.x, y1, EQ.z),
  ]), new THREE.LineDashedMaterial({ color: 0x8a96a8, dashSize: 0.18, gapSize: 0.14, transparent: true, opacity: 0.8 }));
  leader.computeLineDistances(); group.add(leader);
  for (const o of [mark, leader]) fadeNear(o, new THREE.Vector3(EQ.x, MY, EQ.z), 7, 9.5);   // as the NVIDIA-style package's (side-cpo.js)

  // ---- flows ----
  // Electrical data rides the wide bus's own lanes (one real animated stream per drawn lane, matching the 16
  // traces drawn above, of the tile's 64) instead of one abstracted line: a 6.4T tile should read as carrying as
  // much as its fibers, not a trickle next to them. Transmit lanes (the drivers' half of engineTraceLandings) run
  // toward the engine; receive lanes (the TIAs' half) run back toward the switch chip — both riding the same
  // asic/entry/land points the trace is drawn from, with a short rise at the end into the stacked die (the same
  // pierce the single abstracted flow used before). One LaneFlow per direction keeps this at the same two
  // dataFlow entries (and draw calls) per tile as before, whatever lane count is drawn.
  const half = landings.length / 2;
  tiles.forEach((t, i) => {
    const { scale } = engineBusWidth('mzm', tiles, t, baillyAsicTap);
    // the lane's last step rises from the substrate into the electronic die, inside the fan-out layer under the
    // photonic die (Broadcom's TIAs drive the switch chip through the organic substrate, as reported)
    const laneUp = ([asic, entry, land]) => {
      const [lx, lz] = land, top = [lx + t.out[0] * 0.1, EICY, lz + t.out[1] * 0.1];
      return [[asic[0], TOP + 0.02, asic[1]], [entry[0], TOP + 0.02, entry[1]], [land[0], TOP + 0.02, land[1]], top];
    };
    const lanesOf = set => set.map(([px, py]) => engineBusPoint('mzm', t, t.r, px, py, scale, entryR, baillyAsicTap)).map(laneUp);
    // The route-ribbon overlay (flow-ribbons.js) draws every one of a flow's own path segments at full glow; with
    // 16 real lane segments this close together that reads as one solid sheet rather than a bus. Tone it down the
    // same way rack-optics.js does for its own per-lane flows; the moving pulses still carry the "several lanes"
    // read at full brightness.
    // Toned down about half from the ring package's own bus glow (Reed/Opus review, 10/02/2026): 16 real lane
    // segments this close together already reads as "busy," and ribbonIntensity 0.3 plus the full-brightness
    // electrical color read as a yellow haze across the whole package, worst on phone where the segments sit
    // closer together on screen.
    const bus = lanes => Object.assign(laneFlow(lanes, 'eth', { ...FLOW.elecBus, audit: AU.onBus }), { ribbonIntensity: 0.15 });
    addFlow('data', bus(lanesOf(landings.slice(0, half))));
    addFlow('data', bus(lanesOf(landings.slice(half)).map(l => [...l].reverse())));
    // light out rides the top of the tile's cable to one of its 16 ports; light in comes back from another
    const cable = cableCurve(routes[i].cable[0]), lift = CABLE_R.mzm + .012, fan = routes[i].fan;
    addFlow('data', flow([...alongCable(cable, -.035, lift), ...fan[5].slice(1)], 'tx', { ...FLOW.light, audit: AU.throughConnector }));
    addFlow('data', flow([...alongCable(cable, .035, lift), ...fan[10].slice(1)].reverse(), 'rx', { ...FLOW.light, audit: AU.throughConnector }));
    addFlow('data', flow(cableCurve(routes[i].cw[0]), 'cw', { ...FLOW.cw, audit: AU.throughConnector }));
    addFlow('power', flow([[t.x, -1.0, t.z], [t.x, Y.sub, t.z], [t.x, Y.inter, t.z]], 'v33', { ...FLOW.power, audit: AU.upIntoTile }));
    const ec = eicBox('mzm').cx, [ex, ez] = [t.x + t.out[0] * ec, t.z + t.out[1] * ec];   // over the electronic die
    addFlow('heat', tagHeat(flow([[ex, MY + 0.13, ez], [ex, Y.plate - 0.2, ez]], 'hot', FLOW.heat), `tile-${i}`, PART_W.cpo.tile));
  });
  // air through the heat sink's fin channels, front (+x, the panel) to back: straight along four of them, coming in and going out softly
  // (it bent upward behind the fins until 12/27/2026, and ran through where the cut-away half was)
  const AIR = [6.1, 5.6, 5.1, -5.1, -5.6, -6.1], airFade = v => 1 - THREE.MathUtils.smoothstep(Math.abs(v.x), 4.9, 6.1);
  for (const k of [1, 4, 7, 10]) addFlow('heat', tagHeat(Object.assign(flow(AIR.map(x => [x, Y.plate + 0.75, gapZ(k)]), 'air', { count: 8, speed: 1.6, size: 0.06, k: 1.6, trail: false }), { fade: airFade }), 'heatsink-air', PART_W.cpo.asic + tiles.length * PART_W.cpo.tile, 'carrier'));
  // the detail: moving light on three sampled lanes of the 64 (every lane is drawn), one bond on each electrode segment
  const pdx = pcx(Z.pdX), FY = 0.091;   // flows ride just above the waveguides and electrodes, under the pads
  [5, 30, 58].forEach((i, n) => {
    const g = i >> 2, row = Z.row(i), zr = pcz(row), padX = pcx(Z.pad(n));
    const zIn = -0.55 + n * 0.22, zOut = 0.55 - n * 0.22, dm = Z.demux(g), mx = Z.mux(g), rd = Z.rxDemux(g), rr = pcz(Z.rxRow(i));
    const lz = pcz(Z.lasers[Z.feed(g)]), gz = pcz(Z.txOut(g));
    // electrical: from the package into the electronic die, then up a bump to the photonic die's electrode above
    addFlow('data', flow([w(eEdge - 1.6, EY + 0.01, zIn), w(eEdge, EY + 0.01, zIn), w(padX, EY + 0.04, zr), w(padX, EB, zr), w(padX, PB, zr)], 'eth', { ...FLOW.elec, audit: AU.throughBond }), true);
    addFlow('data', flow([w(L / 2 + 2.6, 0.1, lz), w(L / 2, FY, lz), w(pcx(Z.trunkX), FY, lz), w(pcx(Z.trunkX), FY, gz), w(pcx(dm[0]), FY, gz), w(pcx(dm[2]), FY, zr), w(pcx(Z.split), FY, zr)], 'cw', { ...FLOW.cw, audit: AU.throughGlass }), true);
    addFlow('data', flow([w(pcx(Z.split), FY, zr), w(pcx(Z.armIn), FY, pcz(row - Z.arm)), w(pcx(Z.armOut), FY, pcz(row - Z.arm)), w(pcx(Z.join), FY, zr), w(pcx(mx[0]), FY, zr), w(pcx(mx[2]), FY, gz), w(L / 2, FY, gz), w(L / 2 + 2.6, 0.1, gz)], 'tx', { ...FLOW.light, audit: AU.throughGlass }), true);
    addFlow('data', flow([w(L / 2 + 2.6, 0.14, pcz(Z.rxIn(g))), w(L / 2, FY, pcz(Z.rxIn(g))), w(pcx(rd[2]), FY, pcz(Z.rxIn(g))), w(pcx(rd[0]), FY, rr), w(pdx, FY, rr)], 'rx', { ...FLOW.light, audit: AU.throughGlass }), true);
    addFlow('data', flow([w(pdx, PB, rr), w(pdx, EB, rr), w(pdx, EY + 0.04, rr), w(eEdge, EY + 0.01, zOut), w(eEdge - 1.6, EY + 0.01, zOut)], 'eth', { ...FLOW.elec, audit: AU.throughBond }), true);
  });

  // ---- captions ----
  viewLabel('mzm', 'Layout after Broadcom’s package photo · sizes representative · counts are Broadcom’s, 51.2T Bailly', [0, 0.1, FZ], note, 0.2).userData.caption.offHardware = true;
  viewLabel('mzm', '8 engines × 6.4 Tb/s = 51.2 Tb/s', [0, -0.3, FZ], unitCol, 0.2);
  viewLabel('mzm', 'Each engine: 16 × 400G FR4 = 64 lanes × 100 Gb/s each way (106.25 Gb/s line rate)', [0, -0.65, FZ], unitCol, 0.17);
  viewLabel('mzm', `One engine tile lifted out · ${s}× · photonic chip on top`, [DX, DY + EY - 0.55, DZ + W / 2 + 1.1], '#e8ecf2', 0.15).userData.caption.offHardware = true;   // these stand beside the hardware: they lay over the lifted engine, the cables and the lasers (12/27/2026)
  viewLabel('mzm', 'Photonic chip: Mach-Zehnder modulators, wavelength mux/demux, photodiodes', [DX - 0.6, DY + 0.55, DZ + W / 2 + 0.5], unitCol, 0.15);
  viewLabel('mzm', 'Electronic chip below, in a fan-out package: drivers under the electrodes (TX), TIAs (RX)', [DX + 1.6, DY + EY + 0.3, DZ + W / 2 + 0.5], unitCol, 0.15);
  viewLabel('mzm', 'Through-mold vias beside it · representative', [DX + 1.6, DY + EY + 0.02, DZ + W / 2 + 0.5], note, 0.13).userData.caption.offHardware = true;
  viewLabel('mzm', 'All 64 lanes each way · 16 TX + 16 RX fibers, 4 wavelengths each · 2 laser fibers', [DX - L / 2 - 1.6, DY + 0.75, DZ], COL.tx, 0.15);
  const lcTop = LC.y0 + (LC.rows - 1) * LC.rowPitch;
  viewLabel('mzm', 'TX / RX fibers · one cable per engine → its 16 duplex LC ports at the front panel', [0, 2.6, 7.8], COL.tx, .16);
  viewLabel('mzm', 'Front panel · 128 duplex LC ports over the laser modules · 16 per engine, one 400G FR4 port each', [PLSX, lcTop + 1.15, 0], COL.tx, 0.16);
  viewLabel('mzm', 'Port and cable sizes and the cable routes representative', [PLSX, lcTop + .8, 0], note, 0.13).userData.caption.offHardware = true;
  // (in front of the modules since 12/13/2026: the cables to the ports pass over them)
  viewLabel('mzm', '16 pluggable laser modules · front panel, field-serviceable (Broadcom)', [PLSX, 1.0, PLS_Z.at(-1) + 2.2], COL.cw, 0.16);
  viewLabel('mzm', 'Two per engine as drawn, under its ports · size and allocation illustrative', [PLSX, 0.65, PLS_Z.at(-1) + 2.2], note, 0.13);

  // ---- pins ----
  const at = (p, v, t) => ({ pos: p, view: { pos: v, target: t } });
  const fitted = (p, v, t, size) => ({ pos: p, view: { pos: v, target: t, focus: p, detailSize: size } });
  const stack = w(0.3, EY / 2, 0), stackSize = [L + 0.6, 1.3, W + 0.2];
  const conn = t => { const c = (BAILLY.conn[0] + BAILLY.conn[1]) / 2; return [t.out[0] * c + t.tan[0] * t.t, MY + 0.3, t.out[1] * c + t.tan[1] * t.t]; };
  const T1 = tiles[2], [tx1, tz1] = baillyAsicTap(T1), fo = conn(tiles[2]);   // the front side's right tile, clear of the landscape pins
  const hs = {
    asic: fitted([0, Y.die + 0.1, 0], [-1, 8.5, 7], [0, Y.die, 0], [3.6, 0.5, 3.6]),
    serdes: at([(tx1 + inner(T1)[0]) / 2, TOP + 0.1, (tz1 + inner(T1)[1]) / 2 + 0.3], [T1.x + 1.5, 5, T1.z + 3.2], [T1.x * 0.5, TOP, T1.z * 0.5]),
    engine: at([EQ.x, MY + 0.15, EQ.z], [EQ.x + 2.5, 5.5, EQ.z + 3.6], [EQ.x, MY, EQ.z]),
    // The three detail pins stand apart even when the detail is small (the package overview, phone): the electronic
    // chip's at its switch-chip end over the first lane's driver, the modulators' near the far end of the arms on a
    // front lane, the photodiodes' on the last receive lane at the back.
    // the electronic chip lies under the photonic die: its view looks in low, through the exploded gap
    eic: fitted(w(pcx(PIN_EIC_X), EY + 0.15, pcz(Z.row(Z.lanes - 1))), [DX + 1.4, DY + EY + 1.0, DZ + 5.2], stack, stackSize),
    mod: fitted(w(pcx(PIN_MOD_X), 0.12, pcz(Z.row(0))), [DX - 1.2, DY + 3.8, DZ + 4.2], stack, stackSize),
    pd: fitted(w(pdx, 0.12, pcz(Z.rxRow(Z.lanes - 1))),   // the last receive lane: its label clears the die lettering
      [DX + 1.8, DY + 2.5, DZ - 4.4], stack, stackSize),
    // all sixteen modules, their noses and pull loops toward the viewer, from the front panel's side (second round, 12/27/2026;
    // from over the package until then, which showed them from behind): fitted at any canvas shape
    laser: fitted([PLS.x0 + PLS.len - .1, PLS.rows[1] + 0.45, PLS_Z[5]], [22.8, 7.6, 9.6], [12.2, 1.9, .3], [4.4, 3.8, 13.0]),
    fiberout: fitted(fo, [fo[0] + 1.0, 7.5, fo[2] + 5.0], [fo[0], 1.6, fo[2] + 1.0], [3.2, 1.6, 3.0]),
    sink: at([1.5, Y.plate + SINK.top + 0.03, finZ(SINK.fins - 1)], [6, 10, 11], [0, 2.4, 0]),
  };
  // the laser modules' power: up from the host board under their cage, through the berth's connector and the shelf
  // into the module, then to its inner end (the board runs on to the front panel since 12/12/2026; before, these
  // started in the air beside it and the upper row's ran up through the lower module). The lower row's rises
  // straight under its module. The upper row's rises beside the lower module, in the gap on its centre-line side
  // between the module and the cage's guide rail, and crosses to its own connector above the lower module's fins.
  const PX = PLS.x0 + 0.7, B0 = Y.board + 0.07, GAP = PLS.w / 2 + 0.04, CONN = PLS.h / 2 + 0.06;
  for (const [, y, z] of lasers) {
    const zr = z - Math.sign(z) * GAP;
    const up = y === PLS.rows[0] ? [[PX, B0, z], [PX, y, z]] : [[PX, B0, zr], [PX, y - CONN, zr], [PX, y - CONN, z], [PX, y, z]];
    addFlow('power', flow([...up, [PLS.x0 + 0.4, y, z]], 'v33', { ...FLOW.power, audit: AU.intoPls }));
  }
  return {
    tiles, routes, EQ, mark, lasers, laserLen: PLS.len, laserW: PLS.w, laserH: PLS.h,
    hotspots: { 'mzm-asic': hs.asic, 'mzm-engine': hs.engine, 'mzm-laser': hs.laser },
    dataHotspots: { 'mzm-asic': hs.asic, 'mzm-serdes': hs.serdes, 'mzm-eic': hs.eic, 'mzm-mod': hs.mod, 'mzm-pd': hs.pd, 'mzm-laser': hs.laser, 'mzm-fiberout': hs.fiberout },
    heatHotspots: { 'mzm-asic': at(hs.asic.pos, [1.2, 3.55, 10.5], [0, 2.75, 0]), 'mzm-sink': hs.sink },
  };
}
