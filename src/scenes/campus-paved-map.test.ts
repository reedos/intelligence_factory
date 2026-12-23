import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { SITES } from '../model/sites';

// 12/23/2026: the meadow's taller grass needs to know where the open meadow is. The map of everything paved or built
// (campus-paved-map.js) is made from the campus as built, so the proof is made against the campus as built: every
// size of campus, with the authored models in, as a desktop draws it.
let M: any, G: any, campus: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  M = await import('./campus-paved-map.js'); G = await import('./campus-ground.js'); campus = await import('./campus.js');
  const names = ['campus-architecture', 'site-construction', 'hall-finish', 'campus-transformer', 'people-hall', 'people-site', 'campus-trees-near', 'campus-trees-far', 'campus-catalog'];
  const assets = new Map();
  for (const name of names) {
    const b = readFileSync(new URL(`../../public/models/${name}.glb`, import.meta.url));
    assets.set(name, await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''));
  }
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url: string) => assets.get(names.find(n => url.includes(n)) || 'campus-catalog'));
  await campus.preload();
}, 60000);
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const rnd = (seed: number) => () => (seed = seed * 16807 % 2147483647) / 2147483647;

describe('the campus’s map of everything paved or built (campus-paved-map.js)', () => {
  it('measures to a triangle in the plan: nothing inside it, the nearest edge or corner outside', () => {
    const d = (x: number, z: number) => M.triangleDistance(x, z, 0, 0, 4, 0, 0, 3);
    expect(d(1, 1)).toBe(0); expect(d(0, 0)).toBe(0); expect(d(2, 0)).toBe(0);
    expect(d(2, -1.5)).toBeCloseTo(1.5, 9); expect(d(-2, 1)).toBeCloseTo(2, 9); expect(d(-3, -4)).toBeCloseTo(5, 9);
    expect(d(4, 3)).toBeCloseTo(2.4, 9);                                   // off the long side: 12 / 5
    // the same either way round, and a wall seen from above (no area) is its line
    expect(M.triangleDistance(4, 3, 0, 0, 0, 3, 4, 0)).toBeCloseTo(2.4, 9);
    expect(M.triangleDistance(1, 2, 0, 0, 3, 0, 3, 0)).toBeCloseTo(2, 9); expect(M.triangleDistance(5, 0, 0, 0, 3, 0, 1, 0)).toBeCloseTo(2, 9);
  });
  it('holds the true distance at every texel’s middle, and between them never reads more than its slack too long', () => {
    const rect = { x0: -650, z0: -370, x1: 510, z1: 290 };
    // a road along x, a pad turned 30 degrees, and a wall seen from above
    const c = Math.cos(0.52), s = Math.sin(0.52), q = [[-9, -5], [9, -5], [9, 5], [-9, 5]].map(([x, z]) => [100 + x * c - z * s, 150 + x * s + z * c]);
    const tris = Float32Array.from([-300, -3, 300, -3, 300, 3, -300, -3, 300, 3, -300, 3, ...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3], -200, -200, -160, -170, -160, -170]);
    const map = M.pavedField(tris, rect), truth = (x: number, z: number) => { let m = Infinity; for (let t = 0; t < tris.length; t += 6) m = Math.min(m, M.triangleDistance(x, z, tris[t], tris[t + 1], tris[t + 2], tris[t + 3], tris[t + 4], tris[t + 5])); return m; };
    expect(map.nx * map.nz).toBeLessThanOrEqual(1000000); expect(map.data.length).toBe(map.nx * map.nz);   // a megabyte at most, a byte a texel
    expect(map.reach).toBeCloseTo(3 * map.texel, 9); expect(map.slack).toBeCloseTo(Math.SQRT1_2 * map.texel, 9);
    const r = rnd(7); let worstMid = 0, worstOver = -Infinity, near = 0;
    for (let k = 0; k < 60000; k++) {
      // texel middles round the three things
      const i = Math.floor(r() * map.nx), j = Math.floor(r() * map.nz), x = map.x0 + (i + 0.5) * map.texel, z = map.z0 + (j + 0.5) * map.texel, t = Math.min(truth(x, z), map.reach);
      const have = map.data[j * map.nx + i] / 255 * map.reach;
      expect(have).toBeLessThanOrEqual(t + 1e-6);                          // rounded down, never up
      worstMid = Math.max(worstMid, t - have);
    }
    expect(worstMid).toBeLessThanOrEqual(map.reach / 255 + 1e-6);          // one step of a byte
    for (let k = 0; k < 60000; k++) {
      const x = -320 + r() * 640, z = k % 3 ? -12 + r() * 24 : (k % 2 ? 130 + r() * 40 : -210 + r() * 50), t = truth(x, z), have = M.pavedDistance(map, x, z);
      if (t < map.reach) near++;
      worstOver = Math.max(worstOver, have - Math.min(t, map.reach));
    }
    expect(near).toBeGreaterThan(12000);
    expect(worstOver).toBeLessThanOrEqual(map.slack);                      // the slack the blades allow for
    expect(worstOver).toBeGreaterThan(0);                                  // and it is needed: between middles it does read long
    // nothing at all: one texel that says "paved", so nothing tall grows
    const none = M.noPavedMap(); expect([none.nx, none.nz, none.data[0]]).toEqual([1, 1, 0]); expect(M.pavedDistance(none, 12, 34)).toBe(0);
  });
  it('leaves a thin thing standing alone off the map, and keeps one that touches something bigger', () => {
    const rect = { x0: 0, z0: 0, x1: 100, z1: 100 }, post = (x: number, z: number, w: number) => [x, z, x + w, z, x + w, z + w, x, z, x + w, z + w, x, z + w];
    const tris = Float32Array.from([...post(20, 20, 0.1), ...post(50, 50, 0.45), ...post(70, 70, 0.9), 30, 40, 60, 40, 60, 46, ...post(60.05, 43, 0.1)]);
    const map = M.pavedField(tris, rect);
    expect(M.PAVED.thin).toBeLessThanOrEqual(0.5);
    expect([...map.drop]).toEqual([1, 1, 1, 1, 0, 0, 0, 0, 0]);            // the two posts go; the 0.9 m box, the pad and the post against the pad stay
    expect(map.thin).toBe(4);
    expect(M.pavedDistance(map, 20.05, 20.05)).toBeCloseTo(map.reach, 6); expect(M.pavedDistance(map, 70.4, 70.4)).toBeLessThan(0.3);
  });

  // The proof against the scene. For every campus: wherever the map lets grass grow taller, no solid thing the campus
  // drew is within a blade's reach; the roads of the road plan and the halls' own footprints read as paved; and the
  // map is not simply "paved everywhere".
  const cases: [string, any][] = [
    ['the default campus', DEFAULT_SCENARIO], ['GB300', { ...DEFAULT_SCENARIO, accel: 'gb300' }], ['H100', { ...DEFAULT_SCENARIO, accel: 'h100' }], ['Rubin', { ...DEFAULT_SCENARIO, accel: 'rubin' }],
    ['1,000 MW', { ...DEFAULT_SCENARIO, accel: 'gb300', meterMW: 1000 }], ['5,000 MW', { ...DEFAULT_SCENARIO, accel: 'gb300', meterMW: 5000 }],
    ['the Colossus 2 site', { ...SITES.colossus2.scenario, site: 'colossus2' }],
  ];
  for (const [name, scenario] of cases) it(`${name}: no tall blade in a road, on a pad or through a building`, () => {
    const built = campus.build({ quality: { mobile: false, shadows: true }, model: compute(scenario) }), scene = built.scene, rect = G.meadowRect();
    const tris = M.pavedFootprints(scene, rect), map = M.pavedField(tris, rect), T = G.GROUND.tall, n = tris.length / 6;
    expect(map.nx * map.nz).toBeLessThanOrEqual(1000000);
    // the outlines that count (thin posts are off), in a grid of 4 m cells to find the near ones quickly
    const cell = 4, key = (i: number, j: number) => i * 4096 + j, grid = new Map<number, number[]>();
    let kept = 0;
    for (let t = 0; t < n; t++) {
      const o = t * 6, xs = [tris[o], tris[o + 2], tris[o + 4]], zs = [tris[o + 1], tris[o + 3], tris[o + 5]];
      if (map.drop[t]) { expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(M.PAVED.thin); expect(Math.max(...zs) - Math.min(...zs)).toBeLessThanOrEqual(M.PAVED.thin); continue; }
      kept++;
      const i0 = Math.max(0, Math.floor((Math.min(...xs) - rect.x0) / cell) - 1), i1 = Math.min(400, Math.floor((Math.max(...xs) - rect.x0) / cell) + 1);
      const j0 = Math.max(0, Math.floor((Math.min(...zs) - rect.z0) / cell) - 1), j1 = Math.min(400, Math.floor((Math.max(...zs) - rect.z0) / cell) + 1);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push(o); }
    }
    expect(kept).toBeGreaterThan(1000);
    // the true distance to the nearest outline within 4 m (the cells round a point hold every outline that near)
    const truth = (x: number, z: number) => {
      let m = Infinity; const list = grid.get(key(Math.floor((x - rect.x0) / cell), Math.floor((z - rect.z0) / cell)));
      if (list) for (const o of list) m = Math.min(m, M.triangleDistance(x, z, tris[o], tris[o + 1], tris[o + 2], tris[o + 3], tris[o + 4], tris[o + 5]));
      return m;
    };
    // 1. wherever a blade may stand taller, nothing is within the furthest a blade reaches
    const r = rnd(4421); let tall = 0, nearest = Infinity, worstOver = -Infinity;
    // (the map covers the meadow and no more; the taller grass stands on the meadow only, so a point off it is no blade's)
    const inside = (x: number, z: number) => x > rect.x0 + map.texel && x < rect.x1 - map.texel && z > rect.z0 + map.texel && z < rect.z1 - map.texel;
    const probe = (x: number, z: number) => {
      if (!inside(x, z)) return;
      const have = M.pavedDistance(map, x, z), t = truth(x, z);
      worstOver = Math.max(worstOver, have - Math.min(t, map.reach));
      if (G.openShare(have) > 0) { tall++; nearest = Math.min(nearest, t); }
    };
    for (let k = 0; k < 150000; k++) probe(rect.x0 + r() * (rect.x1 - rect.x0), rect.z0 + r() * (rect.z1 - rect.z0));
    // and hard against the things themselves: points scattered within 2 m of the outlines' corners
    for (let t = 0; t < n; t += Math.max(1, Math.floor(n / 40000))) if (!map.drop[t]) { const o = t * 6 + 2 * Math.floor(r() * 3); probe(tris[o] + (r() - 0.5) * 4, tris[o + 1] + (r() - 0.5) * 4); }
    expect(worstOver).toBeLessThanOrEqual(map.slack + 1e-6);
    expect(tall).toBeGreaterThan(20000);
    expect(nearest).toBeGreaterThanOrEqual(T.open[0]);
    // the fences' chain-link: no tall blade within reach of the wire, anywhere along it
    const wire = scene.getObjectByName('Fence chain-link').geometry.attributes.position; let along = 0;
    for (let i = 0; i + 2 < wire.count; i += 3) for (let k = 0; k < 60; k++) {
      const u = r(), x = wire.getX(i) + (wire.getX(i + 2) - wire.getX(i)) * u, z = wire.getZ(i) + (wire.getZ(i + 2) - wire.getZ(i)) * u;
      if (inside(x, z)) { along++; expect(G.openShare(M.pavedDistance(map, x + (r() - 0.5) * 0.6, z + (r() - 0.5) * 0.6))).toBe(0); }
    }
    expect(along).toBeGreaterThan(100);
    // 2. the road plan's own paving, and its kerbs, read as paved
    const plan = scene.userData.campusRoads; let roads = 0;
    for (let k = 0; k < 60000; k++) {
      const x = rect.x0 + r() * (rect.x1 - rect.x0), z = rect.z0 + r() * (rect.z1 - rect.z0);
      if (!plan.paved(x, z)) continue;
      roads++; expect(G.openShare(M.pavedDistance(map, x, z)), `road at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(0);
    }
    expect(roads).toBeGreaterThan(500);
    // 3. the buildings, measured their own way: every authored hall and office where it meets the ground (a point on
    // each of its faces that comes below a blade's tip, bar its canopy's columns), and its inside (the box round it, less its roof's overhang)
    let buildings = 0, feet = 0; const box = new THREE.Box3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse((o: any) => {
      if (!o.isMesh || o.isInstancedMesh || !/^(HALL|OFFICE) Campus/.test(o.name)) return;
      buildings++;
      const pos = o.geometry.attributes.position, index = o.geometry.index, count = index ? index.count : pos.count;
      for (let t = 0; t + 2 < count; t += 3) {
        const at = (k: number, v: THREE.Vector3) => v.fromBufferAttribute(pos, index ? index.getX(t + k) : t + k).applyMatrix4(o.matrixWorld);
        at(0, a); at(1, b); at(2, c);
        if (Math.min(a.y, b.y, c.y) >= 0.3 || Math.max(a.y, b.y, c.y) <= 0.05) continue;
        // a canopy's column is a post, and grass grows round a post (the thin things left off the map)
        if (Math.max(a.x, b.x, c.x) - Math.min(a.x, b.x, c.x) <= M.PAVED.thin && Math.max(a.z, b.z, c.z) - Math.min(a.z, b.z, c.z) <= M.PAVED.thin) continue;
        const u = r(), w = r() * (1 - u), x = a.x + (b.x - a.x) * u + (c.x - a.x) * w, z = a.z + (b.z - a.z) * u + (c.z - a.z) * w;
        if (!inside(x, z)) continue;
        feet++; expect(G.openShare(M.pavedDistance(map, x, z)), `${o.name} meets the ground at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(0);
      }
      box.setFromObject(o).expandByScalar(-6);
      if (box.min.x < box.max.x && box.min.z < box.max.z) for (let k = 0; k < 400; k++) {
        const x = box.min.x + r() * (box.max.x - box.min.x), z = box.min.z + r() * (box.max.z - box.min.z);
        if (inside(x, z)) expect(G.openShare(M.pavedDistance(map, x, z)), `inside ${o.name} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(0);
      }
    });
    expect(feet).toBeGreaterThan(200);
    expect(buildings).toBeGreaterThan(0);
    // 4. and there is open meadow: more than a third of the map lets the grass stand whole
    let open = 0; for (const v of map.data) if (G.openShare(v / 255 * map.reach) === 1) open++;
    expect(open / map.data.length).toBeGreaterThan(0.33);
  }, 60000);
  it('leaves the ground, the trees, the people and whatever moves off the map', () => {
    const built = campus.build({ quality: { mobile: false, shadows: true }, model: compute({ ...DEFAULT_SCENARIO, accel: 'gb300' }) }), rect = G.meadowRect();
    const map = M.pavedField(M.pavedFootprints(built.scene, rect), rect), open = (x: number, z: number) => G.openShare(M.pavedDistance(map, x, z));
    expect(open(150, 100)).toBe(1);            // open meadow south of the spine road
    expect(open(286, -84)).toBe(1);            // where the two workers stand on the grass east of hall A
    expect(open(136, 183)).toBe(1);            // on the east lawn (the lawn itself keeps the grass short there, not the map)
    expect(open(-110, 200)).toBe(0);           // the arrival road
    expect(open(-462, -150)).toBe(0);          // the substation's gravel yard
    expect(open(100, -190)).toBe(0);           // inside hall A
  }, 60000);
});
