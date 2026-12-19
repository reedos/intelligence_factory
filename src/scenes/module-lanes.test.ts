// Every stage of the pluggable module draws one cell per lane (Reed, 10/03/2026): the level showed four
// modulators next to eight TIAs. This counts the DRAWN geometry in the built module asset, not the route
// metadata: connected pieces of each stage's mesh. 800G (8 x 100G, 2 x 400G DR4) and 1.6T (8 x 200G,
// 2 x 800G DR4) both carry eight lanes each way, four per DR4 engine; the four lasers are shared, each
// feeding two modulators. Rate: lanes x lane rate = module rate on the electrical and on the optical side.
import { beforeAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Vitest supplies Node built-ins; app tsconfig intentionally excludes Node types.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { moduleTier } from './lid-labels.js';
import { ACCELERATORS } from '../model/engine';

function canvasDocument() {
  return { createElement(tag: string) {
    if (tag !== 'canvas') throw new Error(`Unexpected DOM dependency ${tag}`);
    const noop = () => undefined;
    const context = new Proxy({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      measureText: (text: string) => ({ width: text.length * 24 }),
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
    } as Record<string, unknown>, { get: (target, key: string) => key in target ? target[key] : noop });
    return { width: 1, height: 1, getContext: () => context };
  } };
}

type Piece = { n: number; z: number; x0: number; x1: number };
/** The separate solid pieces of a mesh: triangles joined through shared (welded) vertices. */
export function pieces(mesh: THREE.Mesh): Piece[] {
  const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
  const parent: number[] = [...Array(pos.count).keys()];
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const weld = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e7)},${Math.round(pos.getY(i) * 1e7)},${Math.round(pos.getZ(i) * 1e7)}`;
    const first = weld.get(k);
    if (first === undefined) weld.set(k, i); else parent[find(i)] = find(first);
  }
  const tri = idx ? idx.count / 3 : pos.count / 3;
  for (let t = 0; t < tri; t++) {
    const a = idx ? idx.getX(3 * t) : 3 * t, b = idx ? idx.getX(3 * t + 1) : 3 * t + 1, c = idx ? idx.getX(3 * t + 2) : 3 * t + 2;
    parent[find(b)] = find(a); parent[find(c)] = find(a);
  }
  const groups = new Map<number, Piece>();
  for (let i = 0; i < pos.count; i++) {
    const r = find(i), e = groups.get(r) ?? { n: 0, z: 0, x0: Infinity, x1: -Infinity };
    e.n++; e.z += pos.getZ(i); e.x0 = Math.min(e.x0, pos.getX(i)); e.x1 = Math.max(e.x1, pos.getX(i)); groups.set(r, e);
  }
  return [...groups.values()].map(e => ({ ...e, z: e.z / e.n }));
}

export const STAGES = {
  // [mesh name, expected pieces]: eight per direction, or the stated count
  txDriverCells: ['DRIVER channel cells', 8],
  rxTiaCells: ['TIA channel cells', 8],
  txModulators: ['MZM modulator bodies', 8],
  txDriverPadsElectrodes: ['PART_PIC transmit electrodes', 24],   // 8 driver pads + 16 electrodes (two per modulator)
  txDriverPads: ['DRIVER channel pads', 8],
  rxTiaPads: ['TIA channel pads', 8],
  rxPhotodiodePads: ['PART_PIC__05', 8],
  rxPhotodiodePackages: ['PART_PIC__07', 8],
  cwLasers: ['PART_LASERS__07', 4],                                // shared: each laser feeds two modulators
} as const;

let asset: any, meta: any, data: any, engine: any;
// three.js turns spaces in node names into underscores: compare names the way side-module-blender.js keys them
const norm = (n: string) => n.replace(/[\s_]+/g, ' ').trim().toLowerCase();
const meshNamed = (name: string): THREE.Mesh | undefined => { let m: THREE.Mesh | undefined; asset.scene.traverse((o: any) => { if (o.isMesh && norm(o.name) === norm(name)) m = o; }); return m; };
const counts: Record<string, number> = {};
const lanes = (tx: boolean) => (meta.routes as { name: string }[]).filter(r => (tx ? /^TX / : /^RX /).test(r.name));
const gbps = (s: string) => { const m = s.match(/([\d.]+)\s*(T|G)/)!; return +m[1] * (m[2] === 'T' ? 1000 : 1); };
const contentFor = (accel: string) => data.content(engine.compute({ meterMW: 300, accel, power: 'dc800', cooling: 'liquid' }));

beforeAll(async () => {
  vi.stubGlobal('document', canvasDocument());
  data = await import('../data.js'); engine = await import('../model/engine');
  const b = readFileSync(new URL('../../public/models/osfp-module-runtime.glb', import.meta.url));
  asset = await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  asset.scene.traverse((o: THREE.Object3D) => { if (o.userData.ifx) meta = JSON.parse(o.userData.ifx); });
  for (const [stage, [name]] of Object.entries(STAGES)) {
    const mesh = meshNamed(name);
    counts[stage] = mesh ? pieces(mesh).length : 0;
  }
});

describe('module lanes: every stage draws one cell per lane', () => {
  it('counts the drawn pieces of each stage: 8 per direction, 4 shared lasers', () => {
    for (const [stage, [name, expected]] of Object.entries(STAGES)) expect(counts[stage], `${stage} (${name})`).toBe(expected);
  });

  it('counts the lane-pitched pieces (z) so no two cells share a lane', () => {
    // eight distinct lane rows for the driver cells, modulator bodies and TIA cells
    const rows = (name: string) => {
      return new Set(pieces(meshNamed(name)!).map(p => Math.round(p.z * 1e5))).size;
    };
    expect(rows('DRIVER channel cells')).toBe(8); expect(rows('TIA channel cells')).toBe(8); expect(rows('MZM modulator bodies')).toBe(8);
  });

  it('the routes carry 8 + 8 lanes: host pairs, DSP engine pairs, drivers, MZM arms, RF feeds, TIAs, waveguides and fibers', () => {
    const count = (re: RegExp) => (meta.routes as { name: string }[]).filter(r => re.test(r.name)).length;
    expect(count(/^TX host copper \d+ -1$/)).toBe(8); expect(count(/^TX host copper \d+ 1$/)).toBe(8);          // 8 differential pairs, both members
    expect(count(/^RX host copper \d+ -1$/)).toBe(8); expect(count(/^RX host copper \d+ 1$/)).toBe(8);
    expect(count(/^TX engine copper \d+ -?1$/)).toBe(16); expect(count(/^RX engine copper \d+ -?1$/)).toBe(16);   // DSP lanes, 8 pairs each way
    expect(count(/^Driver bond \d+$/)).toBe(8); expect(count(/^TX RF feed \d+$/)).toBe(8);
    expect(count(/^TX \d+ MZM arm -1$/)).toBe(8); expect(count(/^TX \d+ MZM arm 1$/)).toBe(8);
    expect(count(/^TIA bond \d+$/)).toBe(8); expect(count(/^RX \d+ waveguide$/)).toBe(8);
    expect(count(/^TX glass fiber \d+$/)).toBe(8); expect(count(/^RX glass fiber \d+$/)).toBe(8);
    expect(count(/^CW feed \d+ \d$/)).toBe(8);                                                                   // 4 lasers x 2 modulators
    expect(lanes(true).filter(r => (r as any).engine === 1 && /glass fiber/.test(r.name))).toHaveLength(4);       // 4 lanes per DR4 engine
    expect(lanes(false).filter(r => (r as any).engine === 2 && /glass fiber/.test(r.name))).toHaveLength(4);
  });

  it('draws the lit MPO fiber positions: 4 transmit + 4 receive on each of the two connectors', () => {
    // one merged mesh per fiber class on the receptacle group: 'TX optical paths' (13) and 'RX optical paths' (14)
    const faces = (key: string) => { let n = 0; asset.scene.traverse((o: any) => { if (o.isMesh && norm(o.name).startsWith(`part mpo ${key} `)) n += pieces(o).length; }); return n; };
    expect(faces('13')).toBe(8); expect(faces('14')).toBe(8);
  });

  it('a stage that loses one cell fails the count', () => {
    const lose = (k: keyof typeof STAGES) => counts[k] - 1;
    for (const stage of Object.keys(STAGES) as (keyof typeof STAGES)[]) expect(lose(stage)).not.toBe(STAGES[stage][1]);
  });

  it('tier-aware: lanes x lane rate = module rate on the electrical and the optical side, and the line rate follows', () => {
    const n = lanes(true).filter(r => /glass fiber/.test(r.name)).length;
    expect(n).toBe(8);
    const tiers = new Set<string>();
    for (const accel of Object.keys(ACCELERATORS)) {
      const t = moduleTier(accel); tiers.add(t.key);
      const rows = Object.values(contentFor(accel)).flatMap((layer: any) => layer?.module ?? []).flatMap((p: any) => p.specs ?? []);
      const rowOf = (re: RegExp) => rows.find((r: any) => re.test(r[0]));
      const host = rowOf(/^Host lanes/)[1].match(/^(\d+) × (\d+)G/);
      expect(+host[1] * +host[2], `${accel} electrical`).toBe(gbps(t.rate)); expect(+host[1]).toBe(n);
      if (t.published) {
        const opt = rowOf(/^Optical lanes/)[1].match(/^(\d+) × (\d+)G PAM4/);
        expect(+opt[1] * +opt[2], `${accel} optical`).toBe(gbps(t.rate)); expect(+opt[1]).toBe(n);
      }
      const line = rowOf(/^Line rate per lane/)[1].match(/([\d.]+) GBd, ([\d.]+) Gb\/s/);
      expect(+line[1] * 2, `${accel} line rate = baud x 2 bits`).toBe(+line[2]);
      expect(+line[2] / t.laneGbps, `${accel} line / payload`).toBeCloseTo(1.0625, 6);
      // the driver, TIA, modulator cards say eight, the lane rate matches the tier
      const dataCards = Object.values(contentFor(accel)).flatMap((layer: any) => layer?.module ?? []);
      for (const id of ['driver', 'tia', 'mzm']) {
        const card = dataCards.find((p: any) => p.id === id && (p.specs ?? []).some((r: any) => /as drawn$/.test(r[0]) && /8 each way/.test(r[1])));
        expect(card, `${accel}: ${id} card says 8 each way`).toBeTruthy();
      }
    }
    expect([...tiers].sort()).toEqual(expect.arrayContaining(['1.6t', '800g']));
  });
});

// Each pair reads as a pair (Reed, 12/18/2026: "for the 1.6T 8x200G module, there should be 8 diff pairs in each
// direction, not 4"). The asset held eight pairs each way, but the two traces of a pair lay 0.144 mm apart with the next
// pair's trace 0.10 mm (host bank) or 0.17 mm (line bus) on, and on each fan-out's diagonal a pair's two traces closed
// into one line: eight lines a direction, which reads as four pairs. tools/respace-module-pairs.mjs sets one spacing a
// pair, held through every bend, with every neighbouring pair clearly further off.
type Route = { name: string; points: number[][] };
const TRACES = 'PART_DSP_TRACES 06 | Copper circuitry', LPO_TRACES = 'LPO_BYPASS 06 | Copper circuitry';
/** The traces of a copper mesh that cross the plane x: [transmit (+z), receive (-z)]. */
const crossing = (mesh: THREE.Mesh, x: number) => { const p = pieces(mesh).filter(q => q.x0 < x && q.x1 > x); return [p.filter(q => q.z > 0).length, p.filter(q => q.z < 0).length]; };
function segmentGap(a: number[], b: number[], c: number[], d: number[]) {   // least distance between segments ab and cd
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), C = new THREE.Vector3(...c), D = new THREE.Vector3(...d);
  const u = B.clone().sub(A), v = D.clone().sub(C), w = A.clone().sub(C), uu = u.dot(u), uv = u.dot(v), vv = v.dot(v), uw = u.dot(w), vw = v.dot(w), den = uu * vv - uv * uv;
  let s = den > 1e-18 ? THREE.MathUtils.clamp((uv * vw - vv * uw) / den, 0, 1) : 0, t = THREE.MathUtils.clamp((uv * s + vw) / vv, 0, 1);
  s = THREE.MathUtils.clamp((uv * t - uw) / uu, 0, 1);
  return A.add(u.multiplyScalar(s)).distanceTo(C.add(v.multiplyScalar(t)));
}
const routeGap = (a: Route, b: Route) => { let g = Infinity; for (let i = 1; i < a.points.length; i++) for (let j = 1; j < b.points.length; j++) g = Math.min(g, segmentGap(a.points[i - 1], a.points[i], b.points[j - 1], b.points[j])); return g; };
/** A route's run on the board's top layer after its via at the bank (the whole of a line-side route). */
const topRun = (r: Route): Route => ({ name: r.name, points: r.points.filter(p => p[1] > .0027 && p[0] > -.0443) });

describe('module lanes: eight pairs each way that read as pairs', () => {
  const route = (name: string) => topRun((meta.routes as Route[]).find(r => r.name === name)!);
  const FAMILIES = ['host', 'engine', 'LPO'];
  it('draws sixteen traces a direction across the host bank and the line bus: eight pairs, both conductors', () => {
    expect(crossing(meshNamed(TRACES)!, -.042)).toEqual([16, 16]);     // host bank, between its vias and the DSP
    expect(crossing(meshNamed(TRACES)!, -.010)).toEqual([16, 16]);     // line bus, past the power stage
    expect(crossing(meshNamed(TRACES)!, .007)).toEqual([16, 16]);      // into the driver and the TIA
    expect(crossing(meshNamed(LPO_TRACES)!, -.010)).toEqual([16, 16]); // the LPO layout's bus
  });
  it('keeps one spacing between the two traces of a pair, through every bend', () => {
    const spacing = meta.pairs.spacingMm / 1000;
    expect(spacing).toBeCloseTo(.00013, 9);
    for (const family of FAMILIES) for (const d of ['TX', 'RX']) for (let i = 0; i < 8; i++) {
      const a = route(`${d} ${family} copper ${i} -1`), b = route(`${d} ${family} copper ${i} 1`);
      expect(a.points.length, a.name).toBe(b.points.length);
      for (let k = 1; k < a.points.length; k++) {
        // the two conductors' segments are parallel and one spacing apart, on the diagonals as on the straights
        const [p, q, r, s] = [a.points[k - 1], a.points[k], b.points[k - 1], b.points[k]];
        const dir = (m: number[], n: number[]) => new THREE.Vector3(n[0] - m[0], 0, n[2] - m[2]).normalize();
        expect(dir(p, q).dot(dir(r, s)), `${a.name} segment ${k} parallel`).toBeCloseTo(1, 9);
        const normal = new THREE.Vector3(-dir(p, q).z, 0, dir(p, q).x);
        expect(Math.abs(new THREE.Vector3(r[0] - p[0], 0, r[2] - p[2]).dot(normal)), `${a.name} segment ${k} spacing`).toBeCloseTo(spacing, 8);
      }
    }
  });
  it('keeps every neighbouring pair at least 0.2 mm off: further than a pair is wide, so no two pairs read as one', () => {
    let least = Infinity;
    for (const family of FAMILIES) for (const d of ['TX', 'RX']) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const gap = routeGap(route(`${d} ${family} copper ${i} ${s}`), route(`${d} ${family} copper ${i + 1} ${t}`));
      expect(gap, `${d} ${family} ${i}/${i + 1}`).toBeGreaterThan(.0002);
      least = Math.min(least, gap);
    }
    expect(least).toBeGreaterThan(1.5 * meta.pairs.spacingMm / 1000);
    // transmit and receive stay two groups: the nearest traces of the two directions are further apart again
    for (const family of FAMILIES) expect(routeGap(route(`TX ${family} copper 7 -1`), route(`RX ${family} copper 7 1`)), family).toBeGreaterThan(.0005);
  });
  // Later on 12/18/2026 (Reed's yes to two options). The receive lanes ran lane 0 innermost at the TIA, the opposite of
  // their contacts; with no DSP between them, host lane n must reach TIA channel n, so the LPO layout's receive pairs
  // crossed all seven others in the breakout. Both directions now keep the order of their contacts to the driver and the
  // TIA, and the crossing is made in the glass. The two pairs stacked at one contact position (top and bottom face of the
  // card) still pass over each other, once (three times until the bottom pair's heel stepped the other way).
  const all = () => meta.routes as Route[], named = (name: string) => all().find(r => r.name === name)!;
  it('lets no pair cross another in either layout: only the two pairs stacked at one contact position pass, once, on two layers', () => {
    // do two plan segments (x, z) properly cross? (ends that only touch do not count: stacked contacts share their start)
    const side = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[0] - p[0]));
    const cross = (p: number[], q: number[], r: number[], s: number[]) => side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0;
    for (const family of ['host', 'LPO']) {
      const list = all().filter(r => new RegExp(`^(TX|RX) ${family} copper \\d+ -?1$`).test(r.name)), found: string[] = [];
      expect(list.length, family).toBe(32);
      for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
        const [A, B] = [list[a], list[b]].map(r => r.name.split(' copper ')[0].split(' ')[0] + ' ' + r.name.split(' copper ')[1].split(' ')[0]);
        if (A === B) continue;   // a pair's own two traces: the spacing test above
        for (let i = 1; i < list[a].points.length; i++) for (let j = 1; j < list[b].points.length; j++) {
          const [p, q, r, s] = [list[a].points[i - 1], list[a].points[i], list[b].points[j - 1], list[b].points[j]];
          if (!cross(p, q, r, s)) continue;
          expect(Math.abs(p[1] - r[1]), `${list[a].name} over ${list[b].name}: on one layer`).toBeGreaterThan(.00005);
          found.push([A, B].sort().join(' over '));
        }
      }
      expect(found.sort(), family).toEqual([0, 2, 4, 6].map(k => `RX ${k} over RX ${k + 1}`).concat([0, 2, 4, 6].map(k => `TX ${k} over TX ${k + 1}`)));
    }
  });
  it('runs both directions in the order of their contacts, lane 1 outermost: copper, bond wires, waveguides and fibers', () => {
    const centre = (d: string, family: string, i: number, k: number) => (named(`${d} ${family} copper ${i} -1`).points.at(k)![2] + named(`${d} ${family} copper ${i} 1`).points.at(k)![2]) / 2;
    for (const d of ['TX', 'RX']) for (let i = 1; i < 8; i++) {
      const out = d === 'TX' ? 1 : -1, inward = (family: string, k: number) => expect(out * centre(d, family, i, k), `${d} ${family} lane ${i}`).toBeLessThan(out * centre(d, family, i - 1, k) - .0003);
      // at the contacts lanes 2k and 2k + 1 share a position (the two faces of the card); from the bank on each lane is further in
      expect(out * centre(d, 'host', i, 0)).toBeLessThan(out * centre(d, 'host', i - 1, 0) + 1e-9);
      inward('host', -1); inward('engine', 0); inward('engine', -1); inward('LPO', -1);
      expect(centre(d, 'LPO', i, -1), `${d} lane ${i}: both layouts end on one lane`).toBeCloseTo(centre(d, 'engine', i, -1), 9);
    }
    for (let i = 0; i < 8; i++) {
      const num = String(i + 1).padStart(2, '0'), z = centre('RX', 'engine', i, -1);
      for (const p of [...named(`TIA bond ${i + 1}`).points, ...named(`RX ${num} waveguide`).points]) expect(p[2], `receive lane ${i + 1}`).toBeCloseTo(z, 8);
      const fiber = named(`RX glass fiber ${num}`).points;
      expect(fiber[0][2]).toBeCloseTo(z, 8);
      // each fiber still ends at its own engine's connector (engine 1, lanes 1-4, on +z)
      expect(fiber.at(-1)![2]).toBeCloseTo(i < 4 ? .005 : -.005, 6);
    }
    // engine 1's four receive fibers cross over engine 2's on the way to their connector, and keep clear of them
    let least = Infinity;
    for (let i = 0; i < 4; i++) for (let j = 4; j < 8; j++) least = Math.min(least, routeGap(named(`RX glass fiber 0${i + 1}`), named(`RX glass fiber 0${j + 1}`)));
    expect(least).toBeGreaterThan(.0003);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) expect(routeGap(named(`RX glass fiber 0${i + 1}`), named(`TX glass fiber 0${j + 1}`)), `RX ${i + 1} / TX ${j + 1}`).toBeGreaterThan(.0003);
  });
  it('fans out to the driver and the TIA at 45 degrees with the pairs kept apart on the diagonal', () => {
    for (const d of ['TX', 'RX']) for (let i = 0; i < 8; i++) {
      const r = route(`${d} engine copper ${i} -1`).points, [, turn, land] = r;
      expect(Math.abs(land[2] - turn[2]), `${d} ${i}`).toBeCloseTo(land[0] - turn[0], 9);          // 45 degrees
      if (i) { const prev = route(`${d} engine copper ${i - 1} 1`).points; expect(segmentGap(turn, land, prev[1], prev[2]), `${d} ${i} diagonal`).toBeGreaterThan(.0003); }
    }
  });
});

// The NIC side (Reed, 10/03/2026): GB200's single-port 400G DR4 and GB300's single-port 800G DR4 are ONE DR4 engine of
// the same asset (scenes/module-engine.js): the second engine's cells, modulators, photodiodes, lasers, pads, fibers and
// connector are gone, so every stage counts four per direction (two lasers) where the switch side counts eight (four).
describe('module lanes, NIC side: one DR4 engine, four per direction', () => {
  let nic: any;
  const nicCounts: Record<string, number> = {};
  beforeAll(async () => {
    const b = readFileSync(new URL('../../public/models/osfp-module-runtime.glb', import.meta.url));
    nic = await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
    const { keepEngine } = await import('./module-engine.js');
    keepEngine(nic.scene, meta, 1);
    const find = (name: string) => { let m: THREE.Mesh | undefined; nic.scene.traverse((o: any) => { if (o.isMesh && norm(o.name) === norm(name)) m = o; }); return m; };
    for (const [stage, [name]] of Object.entries(STAGES)) { const m = find(name); nicCounts[stage] = m && m.visible ? pieces(m).length : 0; }
  });
  it('counts 4 per direction in every lane stage, 2 shared lasers, and one connector face of each class', () => {
    for (const [stage, [name, expected]] of Object.entries(STAGES)) expect(nicCounts[stage], `${stage} (${name})`).toBe(expected / 2);
    let faces = 0, receptacles = 0;
    nic.scene.traverse((o: any) => { if (o.isMesh && o.visible && /^part mpo 13 /.test(norm(o.name))) faces += pieces(o).length; if (o.visible && /^mpo receptacle \d$/.test(norm(o.name))) receptacles++; });
    expect(faces).toBe(4); expect(receptacles).toBe(1);
  });
  it('draws eight traces a direction, four pairs, in the single engine\'s copper (the twin-port draws sixteen)', () => {
    const find = (name: string) => { let m: THREE.Mesh | undefined; nic.scene.traverse((o: any) => { if (o.isMesh && norm(o.name) === norm(name)) m = o; }); return m!; };
    for (const x of [-.042, -.010, .007]) expect(crossing(find(TRACES), x), `x ${x}`).toEqual([8, 8]);
    expect(crossing(find(LPO_TRACES), -.010)).toEqual([8, 8]);
  });
  it('keeps only engine 1 in the pieces of the lane meshes: four distinct lane rows each', () => {
    const rows = (name: string) => { let m: any; nic.scene.traverse((o: any) => { if (o.isMesh && norm(o.name) === norm(name)) m = o; }); return new Set(pieces(m).map(p => Math.round(p.z * 1e5))).size; };
    expect(rows('DRIVER channel cells')).toBe(4); expect(rows('TIA channel cells')).toBe(4); expect(rows('MZM modulator bodies')).toBe(4);
  });
  it('lanes x lane rate = module rate on both sides of the link, per tier; the card says 4 or 8 each way', () => {
    const n = lanes(true).filter(r => /glass fiber/.test(r.name) && (r as any).engine === 1).length;
    expect(n).toBe(4);
    for (const accel of Object.keys(ACCELERATORS)) for (const side of ['switch', 'nic']) {
      const t = moduleTier(accel, side), C = data.content(engine.compute({ meterMW: 300, accel, power: 'dc800', cooling: 'liquid' }), { moduleSide: side });
      const rows = Object.values(C).flatMap((layer: any) => layer?.module ?? []).flatMap((p: any) => p.specs ?? []);
      const host = rows.find((r: any) => /^Host lanes/.test(r[0]))[1].match(/^(\d+) × (\d+)G/);
      expect(+host[1], `${accel} ${side} lanes`).toBe(t.lanes);
      expect(+host[1] * +host[2], `${accel} ${side} electrical`).toBe(gbps(t.rate));
      expect(t.lanes * t.laneGbps, `${accel} ${side} lanes x rate`).toBe(gbps(t.rate));
      expect(t.ports * (t.lanes / t.ports) * t.laneGbps, `${accel} ${side} ports`).toBe(gbps(t.rate));
      expect(gbps(t.port) * t.ports, `${accel} ${side} port rate`).toBe(gbps(t.rate));
      const optical = rows.find((r: any) => /^Optical lanes/.test(r[0]));
      if (t.published) {
        const m = optical[1].match(/^(\d+) × (\d+)G PAM4/);
        expect(+m[1] * +m[2], `${accel} ${side} optical`).toBe(gbps(t.rate)); expect(+m[1]).toBe(t.lanes);
      }
    }
    expect(moduleTier('gb200', 'nic')).toMatchObject({ lanes: 4, ports: 1, rate: '400G', port: '400G', lane: '100G' });
    expect(moduleTier('gb300', 'nic')).toMatchObject({ lanes: 4, ports: 1, rate: '800G', port: '800G', lane: '200G' });
    expect(moduleTier('h100', 'nic').lanes).toBe(8); expect(moduleTier('gb200', 'switch').lanes).toBe(8);
  });
});
