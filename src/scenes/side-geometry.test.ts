import { describe, it, expect } from 'vitest';
import { engineLayout, asicTap, baillyAsicTap, edgeConnOf, elsOf, ELS_LANES, ASIC_HALF, ASIC_SUB, ASIC_DIE, OSA_GAP, halfOut, halfAlong, OSA, SUBS, osaRect, COPPER_HEADS, COPPER_LANES, copperLaneX, throughChip, copperChip, PAIR_HALF, cpoFiberRoutes, baillyLayout, baillyFiberRoutes, BAILLY, CPO_DIE, PLS, PLS_Z, CPO_MZM, CPO_EIC, FIBER_EXIT, engineTraceLandings, landingWorld, frameToLocal, eicBox, tileEntry, ringEntry, engineBusWidth, engineBusPoint, engineEntryRadius, BAILLY_STACK, BAILLY_CAPS } from './side-geometry.js';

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
  it('data exits do not terminate on or turn along the laser perimeter', () => {
    for (const [i, e] of engines.entries()) {
      const routes = cpoFiberRoutes(e, i);
      expect(routes.tx).toHaveLength(8); expect(routes.rx).toHaveLength(8); expect(routes.cw).toHaveLength(2);
      for (const points of [...routes.tx, ...routes.rx]) {
        const radii = points.map(p => p[0] * e.out[0] + p[2] * e.out[1]);
        for (let k = 1; k < radii.length; k++) expect(radii[k]).toBeGreaterThan(radii[k-1]);
        expect(radii.at(-1)).toBeGreaterThan(7);
        expect(points.at(-1)![1]).toBeGreaterThan(2); // above the lower laser corridor
      }
      for (const points of routes.cw) {
        expect(points[0][0]).toBe(7.24); // assigned ELS optical aperture
        expect(points.at(-1)![0] * e.out[0] + points.at(-1)![2] * e.out[1]).toBeCloseTo(e.r + FIBER_EXIT);   // into the engine's fiber block
        for (const p of points.slice(1,-3)) expect(p[1]).toBeLessThan(1.2);
      }
    }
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
    const fibers = engines.flatMap((e, i) => Object.entries(cpoFiberRoutes(e, i))
      .flatMap(([kind, paths]) => paths.map((points, lane) => ({
        name: `engine ${i} ${kind} ${lane}`, points, radius: kind === 'cw' ? .008 : .007,
      }))));
    const violations: string[] = [];
    for (let i = 0; i < fibers.length; i++) for (let j = i + 1; j < fibers.length; j++) {
      const a = fibers[i], b = fibers[j], required = a.radius + b.radius;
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
  // Broadcom's package photo (Hot Chips 2024 slide 7): eight engines in four corner pods of two.
  it('has eight tiles in four corner pods of two, past the switch die’s corners, each tapping the die edge it faces', () => {
    expect(tiles).toHaveLength(8);
    const pods = new Map<string, any[]>();
    for (const t of tiles) { const k = `${Math.sign(t.x)},${Math.sign(t.z)}`; pods.set(k, [...(pods.get(k) || []), t]); }
    expect(pods.size).toBe(4);
    for (const pod of pods.values()) expect(pod).toHaveLength(2);
    for (const t of tiles) {
      expect(Math.abs(t.z) - W / 2).toBeGreaterThan(ASIC_HALF);                            // past the die's corner
      const tap = baillyAsicTap(t), [x, z] = tap, across = t.out[0] !== 0 ? x : z, along = t.out[0] !== 0 ? z : x;
      expect(Math.abs(across)).toBeCloseTo(ASIC_HALF, 9); expect(Math.abs(along)).toBeLessThanOrEqual(ASIC_HALF);
      expect(BAILLY.rIn).toBeGreaterThan(ASIC_HALF + .3);                                  // room for the package traces
      expect(BAILLY.conn[1]).toBeLessThan(SUB / 2);                                         // connector on the package
      expect(t.r + L / 2).toBeCloseTo(BAILLY.conn[0], 9);                                  // connector at the tile's outer end
    }
    // Broadcom: "Pluggable Laser Modules x 16"; one column of two per tile
    expect(PLS_Z.length * PLS.rows.length).toBe(16);
    expect(new Set(tiles.map(t => t.els)).size).toBe(8);
  });
  it('tiles never overlap, the corner tiles of neighbouring sides included', () => {
    const box = (t: any) => { const r0 = BAILLY.rIn, r1 = BAILLY.conn[1], c = [t.out[0] !== 0 ? [r0 * t.out[0], r1 * t.out[0]] : [t.t - W / 2, t.t + W / 2].map(v => v * t.tan[0]), t.out[1] !== 0 ? [r0 * t.out[1], r1 * t.out[1]] : [t.t - W / 2, t.t + W / 2].map(v => v * t.tan[1])];
      return c.map(([a, b]) => [Math.min(a, b), Math.max(a, b)]); };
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
    expect(caps.length).toBeGreaterThan(100);
    const die: Rect = [-ASIC_DIE.mzm[0], -ASIC_DIE.mzm[1], ASIC_DIE.mzm[0], ASIC_DIE.mzm[1]];
    const parts = tiles.map((t: any): Rect => { const a = t.out[0] * BAILLY.rIn, b = t.out[0] * BAILLY.conn[1]; return [Math.min(a, b), t.z - W / 2, Math.max(a, b), t.z + W / 2]; });
    const entryR = engineEntryRadius('mzm');
    const lanes = tiles.flatMap((t: any) => { const { scale } = engineBusWidth('mzm', tiles, t, baillyAsicTap); return engineTraceLandings('mzm').map(([px, py]: number[]) => engineBusPoint('mzm', t, t.r, px, py, scale, entryR, baillyAsicTap)); });
    caps.forEach((c, i) => {
      for (const v of c) expect(Math.abs(v), `capacitor ${i} on the build-up layers`).toBeLessThan(4.3);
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
  it('every tile fiber has clearance along its entire route, and data leaves outward above the laser corridor', () => {
    const fibers = tiles.flatMap((t, i) => Object.entries(baillyFiberRoutes(t, i)).flatMap(([kind, paths]) => paths.map((points, lane) => ({ name: `tile ${i} ${kind} ${lane}`, points, radius: kind === 'cw' ? .008 : .007, kind, t }))));
    for (const f of fibers) if (f.kind !== 'cw') {
      const radii = f.points.map(p => p[0] * f.t.out[0] + p[2] * f.t.out[1]);
      for (let k = 1; k < radii.length; k++) expect(radii[k]).toBeGreaterThan(radii[k - 1]);
      expect(f.points.at(-1)![1]).toBeGreaterThan(2);
    } else expect(f.points[0][0]).toBe(7.24);
    const violations: string[] = [];
    for (let i = 0; i < fibers.length; i++) for (let j = i + 1; j < fibers.length; j++) {
      const a = fibers[i], b = fibers[j], required = a.radius + b.radius;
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
  // The straight, perpendicular mzm bus (Reed/Opus, 10/02/2026) held while the tiles faced the die two to a side. In
  // Broadcom's corner pods (hardware audit, 10/30/2026) every tile sits past the die's corner, so its bus leaves the
  // die's facing edge, inside the die, and fans out to the tile in lane order, as the ring engines' does.
  it('mzm: each corner tile’s bus leaves the die’s facing edge inside the die and fans out in lane order', () => {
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
  for (const [name, list] of packages) it(`${name}: each engine takes laser light from a module near its own side of the front panel`, () => {
    const sorted = [...list].sort((a, b) => b.z - a.z || b.x - a.x);
    for (let k = 1; k < sorted.length; k++) expect(sorted[k].els).toBeLessThanOrEqual(sorted[k - 1].els);
    for (const e of list) expect(Math.abs(e.elsZ - e.z)).toBeLessThan(3.5);
  });
  it('fiber corners bend gently: no data corner tighter than 3 mm, no laser corner tighter than 2 mm (as drawn)', () => {
    const d = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
    const all = [...engineLayout().map((e, i) => cpoFiberRoutes(e, i)), ...baillyLayout().map((e, i) => baillyFiberRoutes(e, i))];
    for (const routes of all) for (const [kind, list] of Object.entries(routes)) for (const pts of list as number[][][]) for (let i = 1; i < pts.length - 1; i++) {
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
