import { describe, it, expect } from 'vitest';
import { engineLayout, asicTap, baillyAsicTap, edgeConnOf, elsOf, ELS_LANES, ASIC_HALF, ASIC_SUB, ASIC_DIE, OSA_GAP, halfOut, halfAlong, OSA, SUBS, osaRect, COPPER_HEADS, COPPER_LANES, copperLaneX, throughChip, copperChip, PAIR_HALF, cpoFiberRoutes, baillyLayout, baillyFiberRoutes, BAILLY, CPO_DIE, PLS, PLS_Z, CPO_MZM, CPO_EIC, FIBER_EXIT, engineTraceLandings, landingWorld, frameToLocal, eicBox, tileEntry, ringEntry, engineBusWidth, engineBusPoint, engineEntryRadius, BAILLY_STACK, BAILLY_CAPS, BAILLY_BUILDUP, BAILLY_LID, ringPorts, mpoPorts, mpoZ, MPO, LC, LC_Y, lcPorts, CABLE_R, CABLE_BEND, ELS, ELS_DECK, ringClamps, PLS_CAGE, BAILLY_CLAMPS } from './side-geometry.js';
import { roundCorners } from './side-cpo-routes.js';

// Codex's optics review, 09/28: floating-point side vectors sent 12 of 18 ASIC taps outside the chip and 15 of 18
// connectors off the package edge; four laser modules fed more lanes than one can; an AEC pair missed its retimer.
const SUB = 10.4, engines = engineLayout();

// Closest distance between finite 3D segments, including parallel segments and
// endpoints. Equality of segment coordinates cannot detect crossing fibers.
function segmentDistance(p: number[], q: number[], r: number[], s: number[]) {
  const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
  const dot = (a: number[], b: number[]) => a.reduce((n, v, i) => n + v * b[i], 0);
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const u = sub(q, p), v = sub(s, r), w = sub(p, r);
  const a = dot(u, u), b = dot(u, v), c = dot(v, v), d = dot(u, w), e = dot(v, w);
  let t = 0, h = 0;
  if (a < 1e-16) h = c < 1e-16 ? 0 : clamp(e / c);
  else if (c < 1e-16) t = clamp(-d / a);
  else {
    const denominator = a * c - b * b;
    t = denominator > 1e-16 ? clamp((b * e - c * d) / denominator) : 0;
    h = (b * t + e) / c;
    if (h < 0) { h = 0; t = clamp(-d / a); }
    else if (h > 1) { h = 1; t = clamp((b - d) / a); }
  }
  return Math.hypot(...w.map((n, i) => n + t * u[i] - h * v[i]));
}
// sampled every 0.02 cm along the curve as drawn: a point comes no nearer a solid than the jacket's radius
const clear = (points: number[][], radius: number, solids: [string, number[], number[]][], who: string) => {
  const curve = roundCorners(points, undefined, CABLE_BEND, 10);
  for (let k = 1; k < curve.length; k++) {
    const a = curve[k - 1], b = curve[k], n = Math.ceil(Math.hypot(...b.map((v: number, j: number) => v - a[j])) / .02);
    for (let q = 0; q <= n; q++) {
      const p = a.map((v: number, j: number) => v + (b[j] - v) * q / n);
      for (const [what, lo, hi] of solids) {
        const d = Math.hypot(...p.map((v: number, j: number) => Math.max(lo[j] - v, 0, v - hi[j])));
        if (d < radius - 1e-6) throw new Error(`${who} in the ${what} at ${p.map((v: number) => v.toFixed(2))}`);
      }
    }
  }
};
describe('CPO package geometry', () => {
  it('has 18 engines, three per subassembly', () => expect(engines.length).toBe(18));
  // Hardware audit, 10/30/2026: NVIDIA's package photo and Hot Chips 2025 render show the six subassemblies in a
  // pinwheel with 180° rotational symmetry against the switch chip's substrate, each about one die width long, with
  // engines about a fifth of the die's width. Before, they were mirror-symmetric, 1 cm away and 1.46 die widths long.
  it('places the six subassemblies in a 180° pinwheel round the chip substrate, none overlapping, in the photo’s proportions', () => {
    const rects = SUBS.map(osaRect), die = 2 * ASIC_DIE.ring[0];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const [a, b] = [rects[i], rects[j]];
      expect(a[2] <= b[0] + 1e-9 || b[2] <= a[0] + 1e-9 || a[3] <= b[1] + 1e-9 || b[3] <= a[1] + 1e-9, `subassemblies ${i} and ${j}`).toBe(true);
    }
    // every subassembly's half-turn image is another subassembly (rotational symmetry), and none is its own mirror image
    const key = (r: number[]) => r.map(v => v.toFixed(4)).join();
    const set = new Set(rects.map(key));
    for (const [x0, z0, x1, z1] of rects) expect(set.has(key([-x1, -z1, -x0, -z0]))).toBe(true);
    const mirrored = rects.filter(([x0, z0, x1, z1]) => set.has(key([-x1, z0, -x0, z1])));
    expect(mirrored).toHaveLength(0);
    // the two of a pair stand in one line; every subassembly stands the same small way off the substrate, which is
    // wider than deep, its long edges toward the pairs (NVIDIA's photo, read 12/04/2026)
    const gap = ([side, , r]: number[]) => r - OSA.D / 2 - halfOut(ASIC_SUB, side);
    for (const side of [1, 3]) { const pair = SUBS.filter(s => s[0] === side); expect(pair).toHaveLength(2); expect(pair[0][2]).toBe(pair[1][2]); }
    for (const side of [0, 2]) expect(SUBS.filter(s => s[0] === side)).toHaveLength(1);
    for (const sub of SUBS) { expect(gap(sub)).toBeCloseTo(sub[0] % 2 ? OSA_GAP.pair : OSA_GAP.single, 9); expect(gap(sub)).toBeGreaterThan(.2); expect(gap(sub)).toBeLessThan(.3); }
    expect(halfAlong(ASIC_SUB, 1)).toBeGreaterThan(halfOut(ASIC_SUB, 1));
    expect(ASIC_SUB[0] / ASIC_SUB[1]).toBeGreaterThan(1.1); expect(ASIC_SUB[0] / ASIC_SUB[1]).toBeLessThan(1.3);
    // the die is wider than deep too, inside its substrate with a border all round
    expect(ASIC_DIE.ring[0] / ASIC_DIE.ring[1]).toBeGreaterThan(1.2); expect(ASIC_DIE.ring[0] / ASIC_DIE.ring[1]).toBeLessThan(1.45);
    for (const k of [0, 1]) { expect(ASIC_SUB[k] - ASIC_DIE.ring[k]).toBeGreaterThan(.15); expect(ASIC_SUB[k] - ASIC_DIE.ring[k]).toBeLessThan(.4); }
    // a single's end reaches the pair's chip-side edge (the corner is closed, as in the photo)
    const [pairRect, oneRect] = [osaRect(SUBS[1]), osaRect(SUBS[4])];     // side 3's pair (at -z), side 0's single
    expect(Math.abs(oneRect[1] - pairRect[3])).toBeLessThan(.12);
    // each about 0.9 of the substrate's width long and two-thirds as deep as long, its engine row in the outer half
    expect(OSA.L / (2 * ASIC_SUB[0])).toBeGreaterThan(.85); expect(OSA.L / (2 * ASIC_SUB[0])).toBeLessThan(.95);
    expect(OSA.D / OSA.L).toBeGreaterThan(.6); expect(OSA.D / OSA.L).toBeLessThan(.72);
    for (const e of engines) expect(e.r - e.sub[2]).toBeCloseTo(OSA.engR, 9);
    expect(OSA.engR).toBeGreaterThan(0);
    expect(CPO_DIE.ring.W / die).toBeGreaterThan(.15); expect(CPO_DIE.ring.W / die).toBeLessThan(.25);
    // each side's engines lie inside their subassembly
    for (const e of engines) {
      const [x0, z0, x1, z1] = osaRect(e.sub);
      expect(e.x).toBeGreaterThan(x0); expect(e.x).toBeLessThan(x1); expect(e.z).toBeGreaterThan(z0); expect(e.z).toBeLessThan(z1);
    }
  });
  it('every engine taps the ASIC on the edge it faces, inside the chip', () => {
    for (const e of engines) {
      const [x, z] = asicTap(e), along = e.out[0] !== 0 ? z : x, across = e.out[0] !== 0 ? x : z;
      expect(Math.abs(across), `engine ${e.side}/${e.t}`).toBeCloseTo(halfOut(ASIC_DIE.ring, e.side), 9);
      expect(Math.abs(along), `engine ${e.side}/${e.t}`).toBeLessThan(halfAlong(ASIC_DIE.ring, e.side));
      expect(Math.sign(across)).toBe(Math.sign(e.out[0] + e.out[1]));
    }
  });
  it('every connector sits on the package edge, in line with its engine', () => {
    for (const e of engines) {
      const [x, z] = edgeConnOf(e, SUB), across = e.out[0] !== 0 ? x : z, along = e.out[0] !== 0 ? z : x;
      expect(Math.abs(across)).toBeCloseTo(SUB / 2 + 0.2, 9);
      expect(along).toBeCloseTo(e.out[0] !== 0 ? e.z : e.x, 9);
      expect(Math.abs(along)).toBeLessThan(SUB / 2);
    }
  });
  it('no laser module lights more than its 32 transmit lanes', () => {
    const lanes = new Map();
    engines.forEach(e => lanes.set(e.els, (lanes.get(e.els) || 0) + 8));
    for (const [els, n] of lanes) expect(n, `laser module ${els}`).toBeLessThanOrEqual(ELS_LANES);
    expect([...lanes.values()].reduce((a, b) => a + b, 0)).toBe(144);
  });
  // 12/13/2026 (Reed: "tons of light engines in both topologies that are effectively routing to nothing"): until then
  // the data ribbons ended in a loose connector beside the package.
  it('each engine’s data ribbons end in its connector at the package edge, and one cable takes them on to its own two front-panel ports', () => {
    const ports = ringPorts(engines);
    expect(new Set(ports.map(p => `${p.row}/${p.col}`)).size).toBe(18);                 // a twin cell each, none shared
    expect(ports.length * 2 * 4).toBe(144);                                             // NVIDIA: 144 MPO ports over the switch's four packages
    for (const [i, e] of engines.entries()) {
      const routes = cpoFiberRoutes(e, i), [cx, cz] = edgeConnOf(e, SUB);
      expect(routes.tx).toHaveLength(8); expect(routes.rx).toHaveLength(8); expect(routes.cw).toHaveLength(2); expect(routes.cable).toHaveLength(1);
      for (const points of [...routes.tx, ...routes.rx]) {
        const radii = points.map(p => p[0] * e.out[0] + p[2] * e.out[1]);
        for (let k = 1; k < radii.length; k++) expect(radii[k]).toBeGreaterThan(radii[k-1]);
        expect(radii.at(-1)).toBeCloseTo(SUB / 2 + 0.2, 9);                             // in the connector at the package edge
        expect(Math.abs(points.at(-1)![0] * e.tan[0] + points.at(-1)![2] * e.tan[1] - e.t)).toBeLessThan(.25);   // inside its width
      }
      const cable = routes.cable[0], port = ports[i];
      expect(cable[0][0]).toBeCloseTo(cx, 9); expect(cable[0][2]).toBeCloseTo(cz, 9);   // the cable starts in that connector
      const [portA, portB] = mpoPorts(port), end = cable.at(-1)!;
      expect(portA[0]).toBe(MPO.back); expect(portB[2] - portA[2]).toBeCloseTo(2 * MPO.port, 9);
      expect(portA[1]).toBe(MPO.rows[port.row]); expect((portA[2] + portB[2]) / 2).toBeCloseTo(mpoZ(port.col), 9);
      // and ends behind its own cell, at that cell's height, between its two ports
      expect(end[0]).toBe(MPO.plug); expect(end[1]).toBe(MPO.rows[port.row]);
      expect(end[2]).toBeGreaterThan(portA[2]); expect(end[2]).toBeLessThan(portB[2]);
      // under the laser modules' deck all the way (NVIDIA's panel has the ports under the modules): nothing is draped
      // over a laser module (the first drawing, 12/13/2026: Reed, "That looks even worse")
      for (const p of cable) expect(p[1]).toBeLessThan(ELS.y - ELS.h / 2 - ELS_DECK.thick - CABLE_R.ring - .05);
      for (const points of routes.cw) {
        expect(points[0][0]).toBe(7.24); // assigned ELS optical aperture
        expect(points.at(-1)![0] * e.out[0] + points.at(-1)![2] * e.out[1]).toBeCloseTo(e.r + FIBER_EXIT);   // into the engine's fiber block
        for (const p of points.slice(1,-3)) expect(p[1]).toBeLessThan(1.2);
      }
    }
    // the cells stand apart, in two rows under the laser bays and over the board; the panel is the laser modules' own
    expect(MPO.pitch).toBeGreaterThan(MPO.cellW); expect(MPO.rows[1] - MPO.rows[0]).toBeGreaterThan(MPO.cellH);
    expect(MPO.rows[1] + MPO.cellH / 2).toBeLessThan(ELS.y - ELS.h / 2 - ELS_DECK.thick);
    expect(MPO.rows[0] - MPO.cellH / 2).toBeGreaterThan(.2);
    expect(MPO.x).toBe(ELS.panel);
  });
  it('no two cables cross on the way to the panel: they take the cells in the order they arrive across it', () => {
    const ports = ringPorts(engines), cables = engines.map((e, i) => cpoFiberRoutes(e, i).cable[0]);
    const order = ports.map((p, i) => [p.n, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    expect(order.map(i => ports[i].n)).toEqual([...Array(18).keys()]);
    for (let k = 1; k < order.length; k++) {
      const a = cables[order[k - 1]], b = cables[order[k]];
      expect(b.at(-3)![2]).toBeGreaterThan(a.at(-3)![2]);     // where they turn in under the deck
      expect(b.at(-1)![2]).toBeGreaterThan(a.at(-1)![2]);     // and where they end
    }
    // two to a column, the lower row first
    for (const p of ports) { expect(p.col).toBe(p.n >> 1); expect(p.row).toBe(p.n & 1); }
  });
  it('the cables pass clear of the laser deck, its posts and risers, the clamps’ posts, the package and the board', () => {
    const under = ELS.y - ELS.h / 2 - ELS_DECK.thick, [rx, rz] = ELS_DECK.riser.map(v => v / 2);
    const solids: [string, number[], number[]][] = [
      ['laser deck', [ELS_DECK.x[0], under, -ELS_DECK.half], [ELS_DECK.x[1], 9, ELS_DECK.half]],
      ['package substrate', [-SUB / 2, 0, -SUB / 2], [SUB / 2, 1.04, SUB / 2]],
      ['board', [-6.8, -1, -6.8], [ELS.panel + .1, .074, 6.8]],
      ...ELS_DECK.posts.map(([x, z]): [string, number[], number[]] => ['deck post', [x - .04, 0, z - .04], [x + .04, under, z + .04]]),
      ...ELS_DECK.risers.map(([x, z]): [string, number[], number[]] => ['power riser', [x - rx, 0, z - rz], [x + rx, under, z + rz]]),
      ...ringClamps().map(([x, s]): [string, number[], number[]] => ['clamp post', [x - .035, 0, s * (ELS_DECK.half - .045) - .035], [x + .035, 1.1, s * (ELS_DECK.half - .045) + .035]]),
    ];
    expect(ELS_DECK.posts).toHaveLength(12); expect(ELS_DECK.risers).toHaveLength(5);
    engines.forEach((e, i) => clear(cpoFiberRoutes(e, i).cable[0], CABLE_R.ring, solids, `engine ${i}'s cable`));
    // each riser stands under its own module; each clamp spans the lanes that pass it
    ELS_DECK.risers.forEach(([x, z], i) => { expect(x).toBeGreaterThan(ELS.x0); expect(Math.abs(z - (i - 2) * ELS.pitch)).toBeLessThan(ELS.w / 2 - rz); });
    for (const [, , r0, r1] of ringClamps()) { expect(r1).toBeGreaterThanOrEqual(r0); expect(r1 + CABLE_R.ring).toBeLessThan(ELS_DECK.half - .08); }
  });
  it('laser feeds never share a segment, which would read as a bus', () => {
    const segments = new Set<string>();
    for (const [i, e] of engines.entries()) for (const points of cpoFiberRoutes(e,i).cw)
      for (let k=1;k<points.length;k++) {
        const key = [JSON.stringify(points[k-1]),JSON.stringify(points[k])].sort().join('|');
        expect(segments.has(key)).toBe(false); segments.add(key);
      }
  });
  it('the clearance check detects crossing, skew, parallel and endpoint contacts', () => {
    expect(segmentDistance([-1,0,0], [1,0,0], [0,-1,0], [0,1,0])).toBe(0);
    expect(segmentDistance([-1,0,0], [1,0,0], [0,-1,.01], [0,1,.01])).toBeCloseTo(.01);
    expect(segmentDistance([0,0,0], [1,0,0], [.5,.02,0], [2,.02,0])).toBeCloseTo(.02);
    expect(segmentDistance([0,0,0], [1,0,0], [1.01,0,0], [2,0,0])).toBeCloseTo(.01);
    expect(segmentDistance([0,0,0], [0,0,0], [-1,.02,0], [1,.02,0])).toBeCloseTo(.02);
  });
  it('every distinct physical fiber has clearance along its entire route', () => {
    // These radii match side-cpo.js and build-cpo.py. Test CW against CW and
    // data, and data against data: no exception for fibers from one engine.
    // (and the cables, 12/13/2026, at their jackets' radius: against every fiber and every other cable)
    const radius: Record<string, number> = { cw: .008, tx: .007, rx: .007, cable: CABLE_R.ring };
    const fibers = engines.flatMap((e, i) => Object.entries(cpoFiberRoutes(e, i))
      .flatMap(([kind, paths]) => paths.map((points, lane) => ({
        name: `engine ${i} ${kind} ${lane}`, points, radius: radius[kind], kind, engine: i,
      }))));
    const violations: string[] = [];
    for (let i = 0; i < fibers.length; i++) for (let j = i + 1; j < fibers.length; j++) {
      const a = fibers[i], b = fibers[j], required = a.radius + b.radius;
      // an engine's ribbons end where its own cable starts
      if (a.engine === b.engine && [a.kind, b.kind].includes('cable') && [a.kind, b.kind].some(k => k === 'tx' || k === 'rx')) continue;
      for (let k = 1; k < a.points.length; k++) for (let l = 1; l < b.points.length; l++) {
        const distance = segmentDistance(a.points[k-1], a.points[k], b.points[l-1], b.points[l]);
        if (distance < required - 1e-6)
          violations.push(`${a.name} segment ${k} / ${b.name} segment ${l}: ${distance} < ${required} cm`);
      }
    }
    expect(violations).toEqual([]);
  });
});
describe('Broadcom-style CPO package geometry', () => {
  const tiles = baillyLayout(), { L, W } = CPO_DIE.mzm;
  // Hardware audit, 10/30/2026: Broadcom's Hot Chips 2024 slide 13 stacks the photonic die on a fan-out layer that
  // embeds the electronic die, with through-mold vias (TMVs); the site drew TSVs through the photonic die.
  it('draws its through-mold vias in the mold beside the electronic die, under the photonic die', () => {
    const [x0, z0, x1, z1] = CPO_EIC.mzm, M = CPO_MZM, s = BAILLY.detail.s;
    const r = .03 / s / L * CPO_DIE.mzm.fw;                     // the via radius in frame units (drawn at the detail scale)
    expect(M.mold[0]).toBeGreaterThanOrEqual(x1); expect(M.mold[1]).toBeLessThan(CPO_DIE.mzm.fw);
    for (const x of M.tmvX) for (const z of M.tmvZ) {
      expect(x - r).toBeGreaterThan(M.mold[0]); expect(x + r).toBeLessThan(M.mold[1]);   // in the mold, outside the electronic die
      expect(z).toBeGreaterThan(z0); expect(z).toBeLessThan(z1);
    }
    expect(BAILLY.detail.EY).toBeLessThan(-.5);                                          // the electronic die drawn below the photonic die
  });
  // Broadcom's package photo and its system photo (Hot Chips 2024 slides 7 and 12): two engines off each edge of the
  // switch die, each facing it. (10/30 to 12/13/2026 the site drew four corner pods, a misreading of slide 7's
  // corner-on photo; Reed, 12/13: the placement "does not make any sense".)
  it('has eight tiles, two off each edge of the switch die, each facing that edge and tapping it', () => {
    expect(tiles).toHaveLength(8);
    for (const side of [0, 1, 2, 3]) {
      const mine = tiles.filter(t => t.side === side);
      expect(mine).toHaveLength(2);
      expect(mine[0].t).toBeCloseTo(-mine[1].t, 9);                                        // a pair, symmetric about the die's middle
      expect(Math.abs(mine[0].t)).toBeGreaterThan(W / 2);                                  // side by side, not overlapping
    }
    for (const t of tiles) {
      expect(Math.abs(t.t) + W / 2).toBeLessThanOrEqual(ASIC_HALF + W / 2);                // in front of the die's edge, not past its corner
      expect(Math.abs(t.t)).toBeLessThan(ASIC_HALF);
      expect(t.rot).toBeCloseTo(t.side * Math.PI / 2, 9);                                  // its length along the way out from the die
      const tap = baillyAsicTap(t), [x, z] = tap, across = t.out[0] !== 0 ? x : z, along = t.out[0] !== 0 ? z : x;
      expect(Math.abs(across)).toBeCloseTo(ASIC_HALF, 9); expect(Math.abs(along)).toBeLessThanOrEqual(ASIC_HALF);
      expect(Math.sign(across)).toBe(Math.sign(t.out[0] + t.out[1]));                      // the edge it faces
      expect(BAILLY.rIn).toBeGreaterThan(ASIC_HALF + .3);                                  // room for the package traces
      expect(BAILLY.conn[1]).toBeLessThan(SUB / 2);                                         // connector on the package
      expect(t.r + L / 2).toBeCloseTo(BAILLY.conn[0], 9);                                  // connector at the tile's outer end
    }
    // Broadcom: "Pluggable Laser Modules x 16"; one column of two per tile
    expect(PLS_Z.length * PLS.rows.length).toBe(16);
    expect(new Set(tiles.map(t => t.els)).size).toBe(8);
  });
  // a tile's footprint with its connector, as [[x0, x1], [z0, z1]]
  const box = (t: any) => { const r0 = BAILLY.rIn, r1 = BAILLY.conn[1], c = [t.out[0] !== 0 ? [r0 * t.out[0], r1 * t.out[0]] : [t.t - W / 2, t.t + W / 2].map(v => v * t.tan[0]), t.out[1] !== 0 ? [r0 * t.out[1], r1 * t.out[1]] : [t.t - W / 2, t.t + W / 2].map(v => v * t.tan[1])];
    return c.map(([a, b]) => [Math.min(a, b), Math.max(a, b)]); };
  it('tiles never overlap, those of neighbouring sides included', () => {
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
      const [ax, az] = box(tiles[i]), [bx, bz] = box(tiles[j]);
      expect(ax[1] <= bx[0] || bx[1] <= ax[0] || az[1] <= bz[0] || bz[1] <= az[0], `tiles ${i} and ${j}`).toBe(true);
    }
  });
  // 12/12/2026 (Reed: "everything seems like its floating in air"): the build-up layers were a sheet drawn 3.6 mm
  // above the package substrate. They stand on it now and carry the tiles, with decoupling capacitors on top.
  it('the build-up layers stand on the substrate and carry the tiles; every capacitor sits on them clear of the die, the tiles, the lanes and its neighbours', () => {
    const { sub, fo, pic } = BAILLY_STACK;
    expect(sub[0]).toBe(1.04);                                                           // the package substrate's top (build-cpo.py, side-cpo.js Y.subTop)
    expect(sub[1]).toBe(fo[0]); expect(pic[0] - fo[1]).toBeLessThan(.011);               // no display gap up the stack
    expect(sub[1] - sub[0]).toBeGreaterThan(.3);                                         // a block, not a sheet
    type Rect = number[];
    const rect = ([x, z, l, w, , along]: number[]): Rect => along ? [x - l / 2, z - w / 2, x + l / 2, z + w / 2] : [x - w / 2, z - l / 2, x + w / 2, z + l / 2];
    const apart = (a: Rect, b: Rect, gap: number) => a[2] + gap <= b[0] || b[2] + gap <= a[0] || a[3] + gap <= b[1] || b[3] + gap <= a[1];
    const caps = BAILLY_CAPS.map(rect);
    expect(caps).toHaveLength(80);                                                        // a row of ten at each end of each cover's bay
    const die: Rect = [-ASIC_DIE.mzm[0], -ASIC_DIE.mzm[1], ASIC_DIE.mzm[0], ASIC_DIE.mzm[1]];
    const parts = tiles.map((t: any): Rect => { const [x, z] = box(t); return [x[0], z[0], x[1], z[1]]; });
    const entryR = engineEntryRadius('mzm');
    const lanes = tiles.flatMap((t: any) => { const { scale } = engineBusWidth('mzm', tiles, t, baillyAsicTap); return engineTraceLandings('mzm').map(([px, py]: number[]) => engineBusPoint('mzm', t, t.r, px, py, scale, entryR, baillyAsicTap)); });
    caps.forEach((c, i) => {
      for (const v of c) expect(Math.abs(v), `capacitor ${i} on the build-up layers`).toBeLessThan(BAILLY_BUILDUP - .05);
      expect(apart(c, die, .15), `capacitor ${i} clear of the switch die and its underfill`).toBe(true);
      for (const [k, p] of parts.entries()) expect(apart(c, p, .08), `capacitor ${i} clear of tile ${k}`).toBe(true);
      for (let j = i + 1; j < caps.length; j++) expect(apart(c, caps[j], .03), `capacitors ${i} and ${j}`).toBe(true);
      const grown = [c[0] - .04, c[1] - .04, c[2] + .04, c[3] + .04];
      for (const lane of lanes) for (let k = 1; k < lane.length; k++) for (let u = 0; u <= 1; u += .02) {
        const x = lane[k - 1][0] + (lane[k][0] - lane[k - 1][0]) * u, z = lane[k - 1][1] + (lane[k][1] - lane[k - 1][1]) * u;
        if (x > grown[0] && x < grown[2] && z > grown[1] && z < grown[3]) throw new Error(`capacitor ${i} stands on a lane at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    });
  });
  // 12/13/2026 (Reed: "tons of light engines in both topologies that are effectively routing to nothing"): until then
  // each tile's two data ribbons ended in the air past the package.
  it('every tile’s cable runs from its connector to its own block of ports, and its 16 pairs fan out to the block’s 16 adapters', () => {
    for (const [i, t] of tiles.entries()) {
      const { cable: [cable], fan, cw } = baillyFiberRoutes(t, i), ports = lcPorts(t);
      const r0 = cable[0][0] * t.out[0] + cable[0][2] * t.out[1];
      expect(r0).toBeGreaterThan(BAILLY.conn[0]); expect(r0).toBeLessThan(BAILLY.conn[1]);            // out of the tile's connector
      expect(cable.at(-1)).toEqual([LC.fan, LC_Y, t.elsZ]);                                           // to the breakout behind its block
      for (const p of cable) if (p[0] > PLS.x0) expect(p[1]).toBeGreaterThanOrEqual(PLS_CAGE.top + CABLE_R.mzm);   // on the laser cage's top or over it
      expect(fan).toHaveLength(16); expect(ports).toHaveLength(16);
      fan.forEach((leg, n) => { expect(leg[0]).toEqual([LC.fan, LC_Y, t.elsZ]); expect(leg.at(-1)).toEqual(ports[n]); });
      for (const p of ports) { expect(p[0]).toBe(LC.back); expect(Math.abs(p[2] - t.elsZ)).toBeLessThan(LC.cols * LC.colPitch / 2); }
      for (const points of cw) expect(points[0][0]).toBe(7.24);                                       // from its own laser modules' exits
      expect(cw.map(points => points[0][1])).toEqual(PLS.rows);
    }
    // Broadcom: 128 duplex LC connectors for 128 ports of 400G FR4 (Bailly release), sixteen a tile, no two in one place
    const all = tiles.flatMap(t => lcPorts(t));
    expect(all).toHaveLength(128); expect(new Set(all.map(p => p.join())).size).toBe(128);
    // a block stands over its tile's column of laser modules, inside that column and over the laser bays
    expect((LC.cols - 1) * LC.colPitch + LC.w).toBeLessThan(PLS.pitch); expect(LC.rowPitch).toBeGreaterThan(LC.h); expect(LC.colPitch).toBeGreaterThan(LC.w);
    expect(LC.rows * LC.cols).toBe(16);
    expect(LC.y0 - LC.h / 2).toBeGreaterThan(PLS_CAGE.top + .2);
    expect(LC.x).toBe(PLS.panel);
  });
  const CW_R = .008, SOCKET = [4.72, .26];                                              // a laser fiber's radius; the socket's corner clamps (side-geometry.js CPO_PACKAGE)
  // what a tile's cable and laser fibers pass: the laser cage, the build-up block and the lid's lobes on it, the
  // socket's corner clamps, the rim clamps' feet (cpo-mzm-parts.py: 0.1 outside the outer cables' jackets), the
  // package substrate and the board
  const mzmSolids = (): [string, number[], number[]][] => {
    const B = BAILLY_BUILDUP, { half, bay, y } = BAILLY_LID, corners = [-1, 1].flatMap(sx => [-1, 1].map(sz => [sx, sz]));
    const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)];
    return [
      ['laser cage', [PLS.x0 + .12, 0, -(PLS_Z.at(-1)! + PLS.w / 2 + .12)], [PLS.panel - .1, PLS_CAGE.top, PLS_Z.at(-1)! + PLS.w / 2 + .12]],
      ['build-up layers', [-B, BAILLY_STACK.sub[0], -B], [B, BAILLY_STACK.sub[1], B]],
      ...corners.map(([sx, sz]): [string, number[], number[]] => { const x = span(sx * bay.half, sx * half), z = span(sz * bay.half, sz * half); return ['lid lobe', [x[0], y[0], z[0]], [x[1], y[1], z[1]]]; }),
      ...corners.map(([sx, sz]): [string, number[], number[]] => ['socket clamp', [sx * SOCKET[0] - SOCKET[1], BAILLY_STACK.sub[0], sz * SOCKET[0] - SOCKET[1]], [sx * SOCKET[0] + SOCKET[1], 1.2, sz * SOCKET[0] + SOCKET[1]]]),
      ...BAILLY_CLAMPS.flatMap(([x, s, r0, r1]) => [r0 - CABLE_R.mzm - .085, r1 + CABLE_R.mzm + .085].map((f): [string, number[], number[]] => { const z = span(s * f - .015, s * f + .015); return ['rim clamp foot', [x - .08, BAILLY_STACK.sub[0], z[0]], [x + .08, 1.2, z[1]]]; })),
      ['package substrate', [-SUB / 2, 0, -SUB / 2], [SUB / 2, BAILLY_STACK.sub[0], SUB / 2]],
      ['board', [-6.8, -1, -6.8], [PLS.panel + .1, .074, 6.8]],
    ];
  };
  it('the tiles’ cables lie on the substrate’s rim and the laser cage’s top, clear of the package, its lid and the cage', () => {
    const solids = mzmSolids();
    tiles.forEach((t, i) => clear(baillyFiberRoutes(t, i).cable[0], CABLE_R.mzm, solids, `tile ${i}'s cable`));
    // the rim's clamps span the three lanes of their flank, on the rim: outside the build-up layers, inside the socket's corner clamps
    for (const [, , r0, r1] of BAILLY_CLAMPS) { expect(r0 - CABLE_R.mzm).toBeGreaterThan(BAILLY_BUILDUP + .1); expect(r1 + CABLE_R.mzm).toBeLessThan(SOCKET[0] - SOCKET[1]); }
  });
  // 12/13/2026: until then each tile's two laser fibers looped out over the board, round the outside of the package,
  // and back in over its rim. Broadcom's connector carries an engine's data and laser fibers together, and its system
  // photo shows the fibers in flat bundles under clamp bars (Hot Chips 2024 slides 7 and 12).
  it('each tile’s two laser fibers ride its cable, one low on each side, from the connector to the foot of the cable’s climb, then cross to its two laser modules', () => {
    const solids = mzmSolids(), rim = BAILLY_STACK.sub[0];
    for (const [i, t] of tiles.entries()) {
      const { cable: [cable], cw } = baillyFiberRoutes(t, i);
      expect(cw).toHaveLength(2);
      const foot = cable.findIndex((p, k) => k > 0 && cable[k + 1][1] > p[1] + .5);                 // where it starts up to the cage's top
      expect(foot).toBeGreaterThan(0);
      const sides = cw.map((points, j) => {
        // from its own laser module: the lower row's, then the upper row's, of the tile's column; a level run out of it
        expect(points[0]).toEqual([7.24, PLS.rows[j], t.elsZ]); expect(points[1][1]).toBe(PLS.rows[j]); expect(points[0][0] - points[1][0]).toBeGreaterThan(.4);
        // the rest is the cable's own path, reversed, with one more level point past the foot of its climb
        const ride = points.slice(3).reverse();
        expect(ride).toHaveLength(foot + 1);
        const off = ride.map((p, k) => [Math.hypot(p[0] - cable[k][0], p[2] - cable[k][2]), p[1] - cable[k][1]]);
        for (const [d, dy] of off) { expect(d).toBeGreaterThanOrEqual(.055 - 1e-9); expect(d).toBeLessThan(.11); expect(dy).toBeCloseTo(-.035, 9); }
        expect(points[2][1]).toBe(ride.at(-1)![1]); expect(points[2][0] - ride.at(-1)![0]).toBeCloseTo(.5, 9); expect(points[2][2]).toBe(ride.at(-1)![2]);
        // nowhere nearer the cable than their two radii, and it lies on the rim where the cable does
        for (let k = 1; k < ride.length; k++) for (let l = 1; l <= foot; l++) expect(segmentDistance(ride[k - 1], ride[k], cable[l - 1], cable[l])).toBeGreaterThanOrEqual(CABLE_R.mzm + CW_R - 1e-9);
        for (const p of ride) expect(p[1] - CW_R).toBeGreaterThan(rim);
        clear(points, CW_R, solids, `tile ${i}'s laser fiber ${j}`);
        const last = ride.at(-1)!, c = cable[foot];
        return Math.sign((last[0] - c[0]) * (cable[foot][2] - cable[foot - 1][2]) - (last[2] - c[2]) * (cable[foot][0] - cable[foot - 1][0]));
      });
      expect(sides[0]).toBe(-sides[1]); expect(Math.abs(sides[0])).toBe(1);                       // one on each side of the cable
    }
    // the rim clamps' feet stand outside the fibers that ride the outer cables
    for (const [, , r0, r1] of BAILLY_CLAMPS) { expect(r0 - .055 - CW_R).toBeGreaterThan(r0 - CABLE_R.mzm - .085 + .015); expect(r1 + .055 + CW_R).toBeLessThan(r1 + CABLE_R.mzm + .085 - .015); }
  });
  // 12/13/2026 (Reed, with Broadcom's photo of the package: "Can you package it closer and with a cover like the th5
  // looks?")
  it('the lid has Broadcom’s outline: a window over the die, a clear cover over each side’s two engines, a lobe with its mounting hole to each corner', () => {
    const { half, y, window, round, bay, pocket, pocketDepth, hole, bore, cover } = BAILLY_LID, die = ASIC_DIE.mzm[0];
    // it stands on the build-up block, a little inside the block's edge, and the tiles stand on the block
    expect(y[0]).toBe(BAILLY_STACK.sub[1]); expect(half).toBeLessThan(BAILLY_BUILDUP); expect(BAILLY_BUILDUP - half).toBeLessThan(.5);
    expect(BAILLY_BUILDUP).toBeGreaterThan(BAILLY.conn[0] + .05);
    // the window shows the whole die; a frame of nickel between it and the bays; two covers leave a neck of the lid
    // between them at the window's corner, wide enough for both covers' screw ears
    expect(window - round * (1 - Math.SQRT1_2)).toBeGreaterThan(die + .1); expect(window).toBeLessThan(die + .3);
    expect(bay.r - window).toBeGreaterThan(.25);
    expect((bay.r - bay.half) * Math.SQRT2).toBeGreaterThan(2 * cover.ear + .15);
    // a cover lies in its bay and holds its side's two tiles, their connectors and their capacitors inside its rim
    expect(cover.r[0]).toBeGreaterThanOrEqual(bay.r); expect(cover.half).toBeLessThanOrEqual(bay.half);
    const inside = { r: [cover.r[0] + cover.rim, cover.r[1] - cover.rim], half: cover.half - cover.rim };
    expect(inside.r[0]).toBeLessThanOrEqual(BAILLY.rIn); expect(inside.r[1]).toBeGreaterThanOrEqual(BAILLY.conn[1] - 1e-9);
    expect(inside.half).toBeGreaterThan(BAILLY.t + W / 2);
    BAILLY_CAPS.forEach(([x, z, l, w], i) => {
      const side = [0, 1, 2, 3].find(k => { const [ox, oz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][k]; return x * ox + z * oz > bay.r; })!;
      const [ox, oz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side], r = x * ox + z * oz, t = Math.abs(x * oz - z * ox);
      expect(r - l / 2, `capacitor ${i} under its cover`).toBeGreaterThan(inside.r[0]); expect(r + l / 2).toBeLessThan(inside.r[1]); expect(t + w / 2).toBeLessThan(inside.half);
    });
    // its pane clears the connectors' tops, and its top stands a little proud of the lid
    const connTop = (BAILLY_STACK.pic[0] + BAILLY_STACK.pic[1]) / 2 + .09 + BAILLY.connH / 2;   // cpo-bailly.js: the connector's middle is 0.09 over the photonic die's
    expect(cover.top - cover.slab).toBeGreaterThan(connTop + .1); expect(cover.top).toBeGreaterThan(y[1]); expect(cover.top - y[1]).toBeLessThan(.2);
    // the covers hang out past the lid's edge and the block's, as Broadcom's do
    expect(cover.r[1]).toBeGreaterThan(half + .5); expect(cover.r[1]).toBeGreaterThan(BAILLY_BUILDUP + .3);
    // a mounting hole in a pocket on each lobe: the pocket on the lobe, clear of the bays and inside the lid's edge
    expect(pocket[0]).toBeGreaterThan(bay.half + .5); expect(pocket[1]).toBeLessThan(half - .05); expect(pocketDepth).toBeLessThan((y[1] - y[0]) / 2);
    expect(hole - bore[0]).toBeGreaterThan(pocket[0] + .05); expect(hole + bore[0]).toBeLessThan(pocket[1] - .05); expect(bore[1]).toBeLessThan(bore[0]);
  });
  it('every tile’s cable and laser fibers pass through its cover’s outer wall, and nowhere else through the lid', () => {
    const { y, cover } = BAILLY_LID, radial = (p: number[], t: any) => p[0] * t.out[0] + p[2] * t.out[1], along = (p: number[], t: any) => p[0] * t.tan[0] + p[2] * t.tan[1];
    for (const [i, t] of tiles.entries()) {
      const { cable: [cable], cw } = baillyFiberRoutes(t, i);
      // the cable: straight out from the connector, level, to a point outside the cover
      expect(radial(cable[0], t)).toBeLessThan(cover.r[1] - cover.rim); expect(radial(cable[1], t)).toBeGreaterThan(cover.r[1] + CABLE_R.mzm);
      expect(cable[1][1]).toBe(cable[0][1]); expect(along(cable[1], t)).toBeCloseTo(along(cable[0], t), 9);
      expect(cable[0][1] - CABLE_R.mzm).toBeGreaterThan(y[0]); expect(cable[0][1] + CABLE_R.mzm).toBeLessThan(cover.top - cover.slab);
      expect(Math.abs(along(cable[0], t))).toBeLessThan(cover.half - cover.rim);
      // through the wall it runs in its slot (evening of 12/13/2026, Reed: "The fibers coming from the light engines
      // also appear to be directly passing through the metal?"): the slot is centred on it, wider and taller than it,
      // and the slot's round top clears it
      const { half: sh, top: st } = cover.slot, mid = t.t, inSlot = (u: number, h: number, r: number) => {
        const d = Math.abs(u - mid); if (h - y[0] < -1e-9) return false;
        return d + r < sh && (h + r < st - sh || Math.hypot(d, h - (st - sh)) + r < sh);
      };
      expect(st).toBeLessThan(cover.top - cover.slab - .1);                                  // the wall stands whole above it
      expect(along(cable[0], t)).toBeCloseTo(mid, 9);
      expect(inSlot(along(cable[0], t), cable[0][1], CABLE_R.mzm + .02)).toBe(true);
      // the laser fibers: beside it, level, from outside the cover into the connector, through the same slot
      for (const points of cw) {
        const [a, b] = points.slice(-2);
        expect(radial(b, t)).toBeGreaterThan(BAILLY.conn[0]); expect(radial(b, t)).toBeLessThan(BAILLY.conn[1]); expect(radial(a, t)).toBeGreaterThan(cover.r[1]);
        expect(a[1]).toBe(b[1]); expect(b[1] - .008).toBeGreaterThan(y[0]); expect(b[1]).toBeLessThan(cover.top - cover.slab);
        expect(Math.abs(along(a, t))).toBeLessThan(cover.half - cover.rim); expect(along(b, t)).toBeCloseTo(along(a, t), 9);
        expect(inSlot(along(a, t), a[1], .008 + .015)).toBe(true);
      }
    }
  });
  it('every tile fiber and cable has clearance along its entire route', () => {
    const radius: Record<string, number> = { cw: .008, cable: CABLE_R.mzm, fan: .02 };
    const fibers = tiles.flatMap((t, i) => Object.entries(baillyFiberRoutes(t, i)).flatMap(([kind, paths]) => paths.map((points, lane) => ({ name: `tile ${i} ${kind} ${lane}`, points, radius: radius[kind], kind, tile: i }))));
    expect(fibers).toHaveLength(8 * (2 + 1 + 16));
    const violations: string[] = [];
    for (let i = 0; i < fibers.length; i++) for (let j = i + 1; j < fibers.length; j++) {
      const a = fibers[i], b = fibers[j], required = a.radius + b.radius;
      // a cable's own pairs part at its end, in the breakout
      if (a.tile === b.tile && a.kind !== 'cw' && b.kind !== 'cw') continue;
      for (let k = 1; k < a.points.length; k++) for (let l = 1; l < b.points.length; l++) {
        const d = segmentDistance(a.points[k - 1], a.points[k], b.points[l - 1], b.points[l]);
        if (d < required - 1e-6) violations.push(`${a.name} ${k} / ${b.name} ${l}: ${d}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
describe('CPO package traces land across the whole electrical edge, not a sliver (Reed, 10/02/2026)', () => {
  const cases: [string, number][] = [['ring', engines[0].r], ['mzm', BAILLY.rIn + CPO_DIE.mzm.L / 2]];
  for (const [kind, r] of cases) it(`${kind}: traces span at least 80% of the electronic chip's electrical edge and land inside it`, () => {
    const landings = engineTraceLandings(kind), box = eicBox(kind);
    expect(landings.length).toBeGreaterThanOrEqual(kind === 'mzm' ? CPO_MZM.groups : 8);
    const lzs = landings.map(([px, py]) => frameToLocal(kind, px, py)[1]);
    const span = Math.max(...lzs) - Math.min(...lzs);
    expect(span, `${kind} landing span vs electrical edge depth ${box.d}`).toBeGreaterThanOrEqual(box.d * 0.8);
    for (const [px, py] of landings) {
      const [lx, lz] = frameToLocal(kind, px, py);
      expect(lx, `${kind} landing x inside the electronic chip`).toBeGreaterThan(box.cx - box.w / 2);
      expect(lx).toBeLessThan(box.cx + box.w / 2);
      expect(lz, `${kind} landing z inside the electronic chip`).toBeGreaterThan(box.cz - box.d / 2);
      expect(lz).toBeLessThan(box.cz + box.d / 2);
    }
  });
  const cross = (a: number[], b: number[], c: number[], d: number[]) => {
    const o = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  // The wide-bus route (Reed, 10/02/2026, revised after review): each trace is its own two-segment polyline, a
  // tap on the ASIC's SerDes edge (already at its lane's full offset, unless engineBusWidth found that would not
  // fit) to an entry point at the die's own inner edge (every lane of one engine shares that radius), then
  // straight into the die to its landing cell. No segment is shared between two traces, so a "no crossings"
  // check here has to look at every trace's full route, not a single stand-in line per engine, and the ASIC-end
  // bus width itself needs its own check (two engines' bus intervals must not overlap, not just their individual
  // trace segments never crossing — parallel, non-crossing lines can still overlap).
  const busRoutes = (kind: 'ring' | 'mzm', list: any[], r: (e: any) => number, tapFn: (e: any) => number[]) => {
    return list.map(e => {
      const { desired, scale } = engineBusWidth(kind, list, e, tapFn), entryR = engineEntryRadius(kind, e);
      return { e, desired, scale, points: engineTraceLandings(kind).map(([px, py]) => engineBusPoint(kind, e, r(e), px, py, scale, entryR, tapFn)) };
    });
  };
  for (const [kind, list, r, tapFn] of [['mzm', baillyLayout(), (t: any) => t.r, baillyAsicTap], ['ring', engineLayout(), (e: any) => e.r, asicTap]] as const)
    it(`${kind}: the wide bus never crosses another engine's, at the ASIC end or along the run`, () => {
      const routes = busRoutes(kind, list, r, tapFn);
      const segs = routes.flatMap(({ points }) => points.flatMap(([asic, entry, land]) => [[asic, entry], [entry, land]]));
      let crossings = 0;
      for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++)
        if (cross(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) crossings++;
      expect(crossings).toBe(0);
      // the ASIC-end bus width itself: no two same-side engines' tap intervals overlap
      const along = (e: any, v: number[]) => v[0] * e.tan[0] + v[1] * e.tan[1];
      for (const side of [0, 1, 2, 3]) {
        const mine = routes.filter(({ e }) => e.side === side)
          .map(({ e, desired, scale }) => { const c = along(e, tapFn(e)); return [c - desired * scale, c + desired * scale]; })
          .sort((a, b) => a[0] - b[0]);
        for (let k = 1; k < mine.length; k++) expect(mine[k][0], `${kind} side ${side} bus ${k}`).toBeGreaterThanOrEqual(mine[k - 1][1]);
      }
    });
  // The mzm bus: each tile faces the die's edge again (12/13/2026; 10/30 to 12/13 the tiles stood past its corners),
  // so its bus leaves that edge inside the die and reaches the tile in lane order, as the ring engines' does.
  it('mzm: each tile’s bus leaves the die’s facing edge inside the die and reaches the tile in lane order', () => {
    const list = baillyLayout(), entryR = engineEntryRadius('mzm'), tol = 1e-9;
    for (const t of list) {
      const { scale } = engineBusWidth('mzm', list, t, baillyAsicTap);
      const lanes = engineTraceLandings('mzm').map(([px, py]) => engineBusPoint('mzm', t, t.r, px, py, scale, entryR, baillyAsicTap));
      const alongTan = (p: number[]) => p[0] * t.tan[0] + p[1] * t.tan[1], alongOut = (p: number[]) => p[0] * t.out[0] + p[1] * t.out[1];
      for (const [asic, entry, land] of lanes) {
        expect(Math.abs(alongTan(asic))).toBeLessThan(ASIC_HALF);
        expect(alongOut(entry)).toBeGreaterThan(alongOut(asic) + tol);
        expect(alongTan(entry)).toBeCloseTo(alongTan(land), 6);
      }
      // the lane order is the same at the die edge and at the tile
      const order = (k: number) => lanes.map((l, i) => [alongTan(l[k]), i]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
      expect(order(0)).toEqual(order(1));
      // and straight across, full width: every trace leaves the die edge exactly opposite its landing, the bus no
      // narrower there than at the tile, nothing drawn toward the die's corners (evening of 12/13/2026, Reed: "Why are
      // they going to the corners of the die? Makes no sense." Each bus had been squeezed to a third of its width at a
      // tap 0.2 cm from the corner)
      expect(scale).toBe(1);
      for (const [asic, entry] of lanes) expect(alongTan(asic)).toBeCloseTo(alongTan(entry), 9);
      const span = (k: number) => Math.max(...lanes.map(l => alongTan(l[k]))) - Math.min(...lanes.map(l => alongTan(l[k])));
      expect(span(0)).toBeCloseTo(span(1), 9);
      expect(Math.abs(alongTan(baillyAsicTap(t)) - t.t)).toBeLessThan(tol);
    }
  });
  it('each design: the entrance is inside the engine/tile\'s own die footprint, so the fan never leaves it', () => {
    for (const [kind, list, r, entryOf] of [['mzm', baillyLayout(), null, tileEntry], ['ring', engineLayout(), null, ringEntry]] as const) {
      for (const e of list) {
        const radius = r ?? (e as any).r;
        const [ex, ez] = entryOf(e as any);
        const depth = (ex - e.x) * e.out[0] + (ez - e.z) * e.out[1];     // signed distance from the die centre, along out
        const { L } = CPO_DIE[kind];
        expect(Math.abs(depth), `${kind} entrance depth vs half die length ${L / 2}`).toBeLessThanOrEqual(L / 2 + 1e-9);
      }
    }
  });
});
describe('CPO routing rules (design rules 2, 5 and 6)', () => {
  const cross = (a: number[], b: number[], c: number[], d: number[]) => {
    const o = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  const packages: [string, any[], (e: any) => number, (e: any) => number[]][] = [['NVIDIA-style', engineLayout(), (e: any) => e.r - CPO_DIE.ring.L / 2, asicTap], ['Broadcom-style', baillyLayout(), () => BAILLY.rIn, baillyAsicTap]];
  for (const [name, list, rInOf, tapFn] of packages) it(`${name}: package traces fan out from distinct taps in engine order and never cross`, () => {
    const inner = (e: any) => { const rIn = rInOf(e); return [e.out[0] * rIn + e.tan[0] * e.t, e.out[1] * rIn + e.tan[1] * e.t]; };
    const keys = list.map(e => tapFn(e).map(v => v.toFixed(4)).join());
    expect(new Set(keys).size).toBe(list.length);
    for (const side of [0, 1, 2, 3]) {
      const mine = list.filter(e => e.side === side).sort((a, b) => a.t - b.t);
      const along = (e: any) => { const [x, z] = tapFn(e); return x * e.tan[0] + z * e.tan[1]; };
      for (let k = 1; k < mine.length; k++) expect(along(mine[k])).toBeGreaterThan(along(mine[k - 1]));
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++)
      expect(cross(tapFn(list[i]), inner(list[i]), tapFn(list[j]), inner(list[j])), `${name} traces ${i} and ${j}`).toBe(false);
    // short and direct: no trace longer than twice the straight gap from the chip edge to the engine
    for (const e of list) expect(Math.hypot(...tapFn(e).map((v, k) => v - inner(e)[k]))).toBeLessThan(2 * (rInOf(e) - ASIC_HALF) + 2.2);
  });
  it('NVIDIA-style: each engine takes laser light from a module near its own side of the front panel', () => {
    const list = packages[0][1], sorted = [...list].sort((a, b) => b.z - a.z || b.x - a.x);
    for (let k = 1; k < sorted.length; k++) expect(sorted[k].els).toBeLessThanOrEqual(sorted[k - 1].els);
    for (const e of list) expect(Math.abs(e.elsZ - e.z)).toBeLessThan(3.5);
  });
  // The Broadcom-style tiles each own a column of the panel (two laser modules, and the tile's ports over them). The
  // columns follow the cables' order at the panel, so that no two cables cross: from the middle outward on each half,
  // the panel side's tile, the flank's nearer tile, its farther tile, then the back side's tile on the outermost lane.
  it('Broadcom-style: each tile’s column of the panel is on its own half, in the order its cable arrives', () => {
    const list = packages[1][1];
    expect(new Set(list.map(t => t.els)).size).toBe(8);
    for (const s of [1, -1]) {
      const half = list.filter(t => Math.sign(t.elsZ) === s).sort((a, b) => Math.abs(a.elsZ) - Math.abs(b.elsZ));
      expect(half).toHaveLength(4);
      for (const t of half) expect(Math.sign(t.z)).toBe(s);
      expect(half.map(t => t.side)).toEqual([0, s > 0 ? 1 : 3, s > 0 ? 1 : 3, 2]);
      expect(half[1].x).toBeGreaterThan(half[2].x);                                        // the flank's nearer tile first
      expect(half.map(t => t.lane)).toEqual([0, 0, 1, 2]);                                 // a lane further out ends at a column further out
    }
  });
  it('fiber corners bend gently: no data corner tighter than 3 mm, no laser corner tighter than 2 mm (as drawn)', () => {
    const d = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
    const all = [...engineLayout().map((e, i) => cpoFiberRoutes(e, i)), ...baillyLayout().map((e, i) => baillyFiberRoutes(e, i))];
    for (const routes of all) for (const [kind, list] of Object.entries(routes)) for (const pts of list as number[][][]) for (let i = 1; i < pts.length - 1; i++) {
      if (kind === 'fan') {
        // a fan-out leg is a sampled curve, not a cornered path: the circle through each three samples
        const A = pts[i - 1], B = pts[i], C = pts[i + 1], ab = B.map((v, k) => v - A[k]), bc = C.map((v, k) => v - B[k]);
        const area2 = Math.hypot(ab[1] * bc[2] - ab[2] * bc[1], ab[2] * bc[0] - ab[0] * bc[2], ab[0] * bc[1] - ab[1] * bc[0]);
        if (area2 > 1e-9) expect(d(A, B) * d(B, C) * d(A, C) / (2 * area2), `fan leg sample ${i}`).toBeGreaterThan(.3);
        continue;
      }
      const cut = Math.min(kind === 'cw' ? .4 : .5, .45 * d(pts[i - 1], pts[i]), .45 * d(pts[i], pts[i + 1]));
      expect(cut, `${kind} corner ${i}`).toBeGreaterThan(kind === 'cw' ? .2 : .3);
    }
  });
});
describe('copper plugs', () => {
  it('every pair that passes a chip enters and leaves its footprint (bottom-face pairs at their jogged x)', () => {
    for (const [kind, hx] of COPPER_HEADS) {
      const chip = copperChip(kind, hx); if (!chip) continue;
      for (const lane of COPPER_LANES) {
        if (!throughChip(kind, lane)) continue;
        const x = copperLaneX(hx, lane, !lane.top), id = `${kind} ${lane.dir.toUpperCase()}${lane.lane}`;
        expect(x - PAIR_HALF, id).toBeGreaterThan(chip.x - chip.w / 2);
        expect(x + PAIR_HALF, id).toBeLessThan(chip.x + chip.w / 2);
      }
    }
  });
});
