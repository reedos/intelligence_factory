// The pluggable module's copper, re-spaced so every one of its eight differential pairs a direction reads as a pair
// (Reed, 12/18/2026: "for the 1.6T 8x200G module, there should be 8 diff pairs in each direction, not 4"):
//   node tools/respace-module-pairs.mjs [check] [<copy>.glb]
// (a .glb path names another copy of the asset to treat the same way: the Unreal build keeps one, 10/31/2026, in
// Tools/blender_hd/site/references, and builds its module pieces and board picture from it)
// The asset always held eight pairs each way, both conductors of each. They were drawn so that the count could not be
// read: the two traces of a pair lay 0.144 mm apart and the next pair's trace 0.10 mm (host bank) or 0.17 mm (line bus)
// further on, so sixteen traces looked evenly spaced or paired the wrong way, and in each fan-out the two traces of a
// pair were shifted along z only, so on the diagonal they closed up into one line: eight lines a direction, which reads
// as four pairs.
// What this sets, in public/models/osfp-module-runtime.glb (routes in the IFX metadata and the meshes drawn from them):
//   - one pair geometry everywhere: 0.13 mm between the two traces' centres (traces 0.056 mm wide as before), held
//     through every bend (true parallels, mitred), so a pair never closes up;
//   - host bank at the DSP: eight pairs a direction at 0.60 mm pitch (was 0.24), under the same breakout window; the
//     pairs still run straight from their vias into the DSP, 3.2 mm. Both directions now reach the DSP in the order of
//     their contacts, so no pair crosses another in the breakout (the receive pairs crossed all seven others, each on its
//     own layer: the DSP's receive lanes were drawn in the TIA's order; which host lane a DSP lane serves is the chip's
//     own business);
//   - line bus past the power stage: 0.365 mm pitch (was 0.316), the outer trace 1.08 mm from the inductors (the design
//     review's 1 mm rule; the bus was "compressed" for it on 10/01/2026);
//   - fan-out to the driver and TIA: 45 degree runs that all end at x = 6.0 mm on the lane pitch (0.79 mm), each leaving
//     the bus where it must, so neighbours on the diagonal stay 0.56 mm apart (they left together and closed to 0.19);
//   - the LPO layout: the same bank, then 45 degree runs into the line bus where the DSP is absent.
// Later the same day (Reed's yes to two options):
//   - the receive lanes at the TIA run in the order of the contacts, lane 0 outermost, as the transmit lanes always
//     did (they ran the other way: lane 0 innermost). Without a DSP host lane n must reach TIA channel n, so the LPO
//     layout's receive pairs crossed all seven others in the breakout; now neither layout's pairs cross. The crossing
//     moves to the glass, where it costs nothing: each receive lane's waveguide, bond wire and fiber keep their number
//     and move to the lane's new place, and the fibers are drawn again from there to the same connector positions
//     (engine 1's four now cross to connector 1 over engine 2's, which arch lower to stay clear).
//   - the two pairs that start stacked at one contact position (the top and the bottom face of the card) pass over
//     each other once on the way to the bank, not three times: the bottom-face pair's heel steps 0.2 mm toward the
//     side its place in the bank lies (it stepped the other way). 8 places in plan where one trace passes over
//     another, each on two layers; 24 before, 112 before the pairs were re-spaced.
// The vias at the bank follow, drawn with each layout's copper (their ring 0.11 mm across, was 0.13, so a pair's two
// do not touch); the vias at the contacts' heels follow the heels. Nothing else in the file changes; contacts, lane
// numbers, engines, polarity, connector positions and the route names are as they were. Safe to run again.
// Runs after the Blender scripts that author the file (convert-module-twin, complete-module-lpo, relayout-module,
// add-lane-cells, reshape-module-shell) and merge-module-kit.mjs; a rerun of relayout-module.py needs this after it.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const TARGET = process.argv.slice(2).find(a => a.endsWith('.glb')) || 'public/models/osfp-module-runtime.glb', CHECK = process.argv.includes('check');
const PAIRS = {
  half: 0.000065,           // half the spacing of a pair's two traces (centre to centre 0.13 mm)
  trace: 0.000028,          // a trace's half width (the tube's radius), as authored
  bankPitch: 0.0006, bankOuter: 0.0072,   // host bank at the DSP: lanes at 7.2, 6.6 ... 3.0 mm from the centre line
  busPitch: 0.000365, busOuter: 0.002955, // line bus: lanes at 2.955 ... 0.40 mm; its outer trace at 3.02 mm
  lanePitch: 0.00079,       // at the driver and TIA cells (unchanged)
  viaOuter: 0.000055, viaInner: 0.000028, heelOuter: 0.000065, heelInner: 0.000033,
  heelJog: 0.0002,          // how far a bottom-face pair's heel steps aside from the top-face pair's above it
  fiber: 0.000035, waveguide: 0.000028,   // the receive glass: tube radii, as authored
  rxArch: [0.0020, 0.0014], // how high each engine's receive fibers arch on the way to their connector
};
const P = PAIRS, Y = 0.00273, X_VIA = -0.0442, X_DSP_HOST = -0.041, X_DSP_LINE = -0.026, X_FAN_END = 0.006, X_END = 0.008450001, X_LPO_TURN = -0.0428;
const r9 = v => Math.round(v * 1e9) / 1e9;

/** Lane i's centre line z at the driver / TIA, on the line bus and at the host bank: TX on +z, RX on -z, lane 0 outermost
 *  in both, the order of the contacts. */
const laneZ = (i, rx) => rx ? -0.001 - (7 - i) * P.lanePitch : 0.00665 - i * P.lanePitch;
const busZ = (i, rx) => (rx ? -1 : 1) * (P.busOuter - i * P.busPitch);
const bankZ = (i, rx) => (rx ? -1 : 1) * (P.bankOuter - i * P.bankPitch);

/** A plan polyline [x, z] offset to one side by `d`, mitred at its corners (a true parallel curve). +d is +z on a run along +x. */
function parallel(points, d) {
  const dir = points.slice(1).map((p, k) => { const dx = p[0] - points[k][0], dz = p[1] - points[k][1], l = Math.hypot(dx, dz); return [dx / l, dz / l]; });
  const normal = dir.map(([dx, dz]) => [-dz, dx]);
  return points.map((p, k) => {
    const a = normal[Math.max(0, k - 1)], b = normal[Math.min(normal.length - 1, k)], s = 1 + a[0] * b[0] + a[1] * b[1];
    return [p[0] + d * (a[0] + b[0]) / s, p[1] + d * (a[1] + b[1]) / s];
  });
}
const top = plan => plan.map(([x, z]) => [r9(x), Y, r9(z)]);

/** The line side's centre line from the DSP (or from `x0`) to the driver or TIA: along the bus, a 45 degree run, the lane. */
function lineRun(i, rx, x0) {
  const d = busZ(i, rx), l = laneZ(i, rx);
  return [[x0, d], [X_FAN_END - Math.abs(l - d), d], [X_FAN_END, l], [X_END, l]];
}

function respace(meta) {
  const routes = new Map(meta.routes.map(r => [r.name, r]));
  const get = name => { const r = routes.get(name); if (!r) throw new Error(`no route ${name}`); return r; };
  for (const rx of [false, true]) for (let i = 0; i < 8; i++) for (const sign of [-1, 1]) {
    const prefix = rx ? 'RX' : 'TX', d = sign * P.half, b = bankZ(i, rx);
    const host = get(`${prefix} host copper ${i} ${sign}`), lpo = get(`${prefix} LPO copper ${i} ${sign}`), engine = get(`${prefix} engine copper ${i} ${sign}`);
    // the breakout: contact, heel, down its via to this lane's layer, across to the bank, up its via (points 0-6)
    const [start, heel, down, out] = host.points, layer = down[1], bottom = start[1] < 0.0022;
    if (Math.abs(heel[0] + 0.05) > 1e-6 || Math.abs(out[0] + 0.0488) > 1e-6 || Math.abs(Math.abs(heel[2] - start[2]) - (bottom ? P.heelJog : 0)) > 1e-6)
      throw new Error(`${host.name}: not the breakout this tool expects`);
    // lanes 2k and 2k + 1 start stacked at one contact position; the bottom-face pair's heel steps toward its own side of the bank
    const hz = bottom ? r9(start[2] + Math.sign(bankZ(i, rx) - bankZ(i ^ 1, rx)) * P.heelJog) : start[2];
    const breakout = z => [start, [heel[0], heel[1], hz], [down[0], layer, hz], [out[0], layer, hz], [-0.0452, layer, r9(z)], [X_VIA, layer, r9(z)]];
    const hostTop = top(parallel([[X_VIA, b], [X_LPO_TURN, b], [X_DSP_HOST, b]], d));
    host.points = [...breakout(hostTop[0][2]), ...hostTop];
    engine.points = top(parallel(lineRun(i, rx, X_DSP_LINE), d));
    // LPO: no DSP, so the pair leaves the bank on a 45 degree run into the line bus (all leave together, on the bank's pitch)
    const bus = busZ(i, rx), lb = b, lpoTop = top(parallel([[X_VIA, lb], [X_LPO_TURN, lb], [X_LPO_TURN + Math.abs(lb - bus), bus], ...lineRun(i, rx, 0).slice(1)], d));
    lpo.points = [...breakout(lpoTop[0][2]), ...lpoTop];
  }
  // the receive glass and bond wires: each lane's own, at the lane's place at the TIA; the fibers end where they did
  for (let i = 0; i < 8; i++) {
    const num = String(i + 1).padStart(2, '0'), z = r9(laneZ(i, true)), at = p => [p[0], p[1], z];
    const guide = get(`RX ${num} waveguide`), bond = get(`TIA bond ${i + 1}`), fiber = get(`RX glass fiber ${num}`);
    for (const r of [guide, bond]) if (r.points.some(p => Math.abs(p[2] - r.points[0][2]) > 1e-9)) throw new Error(`${r.name}: not on one lane`);
    guide.points = guide.points.map(at); bond.points = bond.points.map(at);
    // a fiber: straight in x, an S from the lane to its connector position in y and z, arched in y (convert-module-twin.py)
    const s = fiber.points[0], e = fiber.points.at(-1), n = fiber.points.length - 1, arch = P.rxArch[fiber.engine - 1];
    if (arch === undefined) throw new Error(`${fiber.name}: no engine`);
    fiber.points = fiber.points.map((p, k) => { const t = k / n, u = t * t * (3 - 2 * t); return [p[0], r9(s[1] + (e[1] - s[1]) * u + arch * Math.sin(Math.PI * t)), r9(z + (e[2] - z) * u)]; });
  }
  meta.pairs = { spacingMm: P.half * 2e3, traceMm: P.trace * 2e3, hostBankPitchMm: P.bankPitch * 1e3, lineBusPitchMm: P.busPitch * 1e3, lanePitchMm: P.lanePitch * 1e3,
    note: 'Eight differential pairs each way, both conductors drawn, one spacing held through every bend; both directions keep the order of their contacts from the card edge to the driver and TIA, with or without the DSP (12/18/2026).' };
  meta.layout = 'Design review 10/01/2026, as drawn: DSP right behind the connector breakout (host pairs about 3 mm); '
    + 'point-of-load stage outboard of a compressed line-side bus (1 mm clearance); lasers at the photonic '
    + 'chip edge between the pads of the lanes they feed; 3.4 mm RF lines from driver pad to modulator electrode. '
    + '12/18/2026: every pair 0.13 mm between its traces, bank 0.60 mm, bus 0.365 mm, 45 degree fan-outs to the 0.79 mm lanes.';
  return meta;
}

// ---- geometry: flat-shaded six-sided tubes, a piece a segment, as the Blender scripts drew them -------------------
const SIDES = 6;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(...a), unit = a => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
function tubes(list, radius, into = { pos: [], nor: [], idx: [] }) {
  const { pos, nor, idx } = into;
  const quad = (a, b, c, d, n) => {   // wound so its face normal is n
    const base = pos.length / 3, f = cross(sub(b, a), sub(c, a)), flip = f[0] * n[0] + f[1] * n[1] + f[2] * n[2] < 0;
    for (const p of [a, b, c, d]) { pos.push(...p); nor.push(...n); }
    idx.push(...(flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map(k => base + k));
  };
  for (const points of list) for (let s = 0; s < points.length - 1; s++) {
    const a = points[s], b = points[s + 1], dv = sub(b, a);
    if (len(dv) < 1e-10) continue;
    const d = unit(dv);
    let u = cross(d, [0, 1, 0]); if (len(u) < 0.1) u = cross(d, [0, 0, -1]);
    u = unit(u); const v = cross(d, u);
    const ring = p => Array.from({ length: SIDES }, (_, k) => { const t = k * 2 * Math.PI / SIDES, c = Math.cos(t), sn = Math.sin(t); return [p[0] + radius * (c * u[0] + sn * v[0]), p[1] + radius * (c * u[1] + sn * v[1]), p[2] + radius * (c * u[2] + sn * v[2])]; });
    const A = ring(a), B = ring(b);
    for (let k = 0; k < SIDES; k++) {
      const n = (k + 1) % SIDES, t = (k + 0.5) * 2 * Math.PI / SIDES, c = Math.cos(t), sn = Math.sin(t);
      quad(A[k], A[n], B[n], B[k], [c * u[0] + sn * v[0], c * u[1] + sn * v[1], c * u[2] + sn * v[2]]);
    }
    for (const [R, n] of [[A, d.map(x => -x)], [B, d]]) {   // end caps
      const base = pos.length / 3, f = cross(sub(R[1], R[0]), sub(R[2], R[0])), flip = f[0] * n[0] + f[1] * n[1] + f[2] * n[2] < 0;
      for (const p of R) { pos.push(...p); nor.push(...n); }
      for (let k = 1; k < SIDES - 1; k++) idx.push(base, base + (flip ? k + 1 : k), base + (flip ? k : k + 1));
    }
  }
  return into;
}
/** The plated rings at the layer changes: flat, sixteen-sided, facing as the authored ones did; added to `into` when given. */
function rings(list, into = { pos: [], nor: [], idx: [] }) {
  const { pos, nor, idx } = into;
  for (const [p, outer, inner] of list) {
    const base = pos.length / 3;
    for (const radius of [outer, inner]) for (let k = 0; k < 16; k++) { const t = k * 2 * Math.PI / 16; pos.push(p[0] + radius * Math.cos(t), p[1], p[2] + radius * Math.sin(t)); nor.push(0, -1, 0); }
    for (let k = 0; k < 16; k++) { const j = (k + 1) % 16; idx.push(base + k, base + j, base + 16 + j, base + k, base + 16 + j, base + 16 + k); }
  }
  return into;
}

{
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(TARGET), root = doc.getRoot();
  const holder = root.listNodes().find(n => n.getExtras().ifx);
  const before = JSON.parse(holder.getExtras().ifx), meta = respace(structuredClone(before));
  const moved = meta.routes.filter((r, k) => JSON.stringify(r.points) !== JSON.stringify(before.routes[k].points)).length;
  const copper = family => meta.routes.filter(r => family.test(r.name)).map(r => r.points);
  const set = (name, g) => {
    const node = root.listNodes().find(n => n.getName() === name);
    if (!node) throw new Error(`no node ${name}`);
    const prims = node.getMesh().listPrimitives();
    if (prims.length !== 1) throw new Error(`${name}: one primitive expected`);
    if (g.pos.length / 3 > 65535) throw new Error(`${name}: ${g.pos.length / 3} vertices need 32-bit indices`);
    const [prim] = prims, buffer = prim.getAttribute('POSITION').getBuffer(), old = [prim.getAttribute('POSITION'), prim.getAttribute('NORMAL'), prim.getIndices()];
    prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.pos)).setBuffer(buffer));
    prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.nor)).setBuffer(buffer));
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(g.idx)).setBuffer(buffer));
    for (const a of old) if (a.listParents().every(p => p === root)) a.dispose();
    return `${name}: ${g.pos.length / 3} vertices, ${g.idx.length / 3} triangles`;
  };
  const vias = (family, at, outer, inner) => meta.routes.filter(r => family.test(r.name)).map(r => [r.points[at], outer, inner]);
  const log = [   // each layout's copper carries its own bank vias; the vias at the contacts serve both
    set('PART_DSP_TRACES 06 | Copper circuitry', rings(vias(/ host copper /, 6, P.viaOuter, P.viaInner), tubes(copper(/ (host|engine) copper /), P.trace))),
    set('LPO_BYPASS 06 | Copper circuitry', rings(vias(/ LPO copper /, 6, P.viaOuter, P.viaInner), tubes(copper(/ LPO copper /), P.trace))),
    set('HOST_SIGNAL_VIAS 05 | Gold contacts and wire bonds', rings(vias(/ host copper /, 1, P.heelOuter, P.heelInner))),
    set('PART_OPTICAL_ROUTES 14 | RX optical paths', tubes(copper(/^RX \d+ waveguide$/), P.waveguide, tubes(copper(/^RX glass fiber /), P.fiber))),
  ];
  holder.setExtras({ ...holder.getExtras(), ifx: JSON.stringify(meta) });
  console.log(`${moved} of ${meta.routes.length} routes ${CHECK ? 'would move' : 'moved'}`); log.forEach(l => console.log(' ', l));
  if (!CHECK) { await io.write(TARGET, doc); console.log(`wrote ${TARGET}`); }
}
