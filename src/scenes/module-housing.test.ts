import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
// @ts-expect-error Vitest supplies Node built-ins; app tsconfig intentionally excludes Node types.
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { gltfLoader } from './gltf-loader.js';

// The two OSFP housings of tools/blender/module-housing-kit.py (close-up review D5, 12/26/2026), read back from the files the site serves.
// Millimetres in the module file's frame: x toward the fiber end, y up from the case's underside, z across.
const at = (name: string) => new URL(`../../public/models/${name}.glb`, import.meta.url);
const load = async (name: string) => {
  const b = readFileSync(at(name)), scene = (await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene;
  scene.updateMatrixWorld(true);
  return scene as THREE.Group;
};
const mm = 1e-3, V = (x: number, y: number, z: number) => new THREE.Vector3(x * mm, y * mm, z * mm);
const meshes = (root: THREE.Object3D, word?: RegExp) => {
  const list: THREE.Mesh[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh && (!word || word.test((o.material as THREE.Material).name))) list.push(o); });
  return list;
};
const box = (list: THREE.Mesh[]) => list.reduce((b, m) => b.expandByObject(m), new THREE.Box3());
/** the first thing a straight look from `from` along `dir` meets, in mm */
const look = (root: THREE.Object3D | THREE.Mesh[], from: THREE.Vector3, dir: [number, number, number], far = Infinity) => {
  const hit = new THREE.Raycaster(from, new THREE.Vector3(...dir), 0, far).intersectObjects(Array.isArray(root) ? root : [root], true)[0];
  return hit && { point: hit.point.clone().divideScalar(mm), material: ((hit.object as THREE.Mesh).material as THREE.Material).name };
};
const dark = (m: THREE.Mesh) => { const c = (m.material as THREE.MeshStandardMaterial).color; return (c.r + c.g + c.b) / 3; };
/** how many separate stretches of a sweep across z answer `open` */
const runs = (open: (z: number) => boolean, half = 11, step = .1) => {
  let n = 0, was = false;
  for (let z = -half; z <= half; z += step) { const is = open(z); if (is && !was) n++; was = is; }
  return n;
};

/** a page that remembers what is written and filled on its canvases */
const paper = () => {
  const words: string[] = [], fills: string[] = [];
  const context = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), fillText: (t: string) => words.push(t) } as Record<string, unknown>, {
    get: (t, k: string) => k in t ? t[k] : () => undefined, set: (t, k: string, v) => { if (k === 'fillStyle') fills.push(v); t[k] = v; return true; } });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => context }) });
  return { words, fills };
};

let mod: THREE.Group, coherent: THREE.Group, group: (name: string) => THREE.Object3D;
beforeAll(async () => {
  [mod, coherent] = await Promise.all([load('osfp-module-runtime'), load('coherent-hardware')]);
  group = name => mod.getObjectByName(name)!;
});
afterAll(() => vi.unstubAllGlobals());

describe('the pluggable module’s case (L6.3)', () => {
  it('runs a separate, darker latch slider along each side, with a window and its tongue', () => {
    const slider = meshes(group('05_PULL_TAB'), /^Latch slider steel$/), shell = meshes(group('01_BASE'), /Satin nickel/);
    expect(slider.length).toBeGreaterThan(0);
    expect(Math.max(...slider.map(dark))).toBeLessThan(Math.min(...shell.map(dark)) * .65);
    for (const side of [-1, 1]) {
      const seen = (x: number, y: number) => look([...slider, ...shell], V(x, y, side * 20), [0, 0, -side])!;
      for (const x of [10, 25, 45]) expect(seen(x, 5).material, `x ${x}`).toBe('Latch slider steel');
      expect(seen(-20, 3).material).toMatch(/Satin nickel/);
      // the window near the front, open to the shade behind the sheet round its sprung hook
      expect(Math.abs(seen(20, 5.65).point.z) - Math.abs(look(mod, V(36.7, 5.65, side * 20), [0, 0, -side])!.point.z)).toBeGreaterThan(.3);
      expect(look(slider, V(-1, 4.5, side * 20), [0, 0, -side])).toBeTruthy();                                     // the tongue, reaching past the slider's end
    }
    const b = box(slider); expect(Math.max(-b.min.z, b.max.z) / mm).toBeLessThanOrEqual(11.29 + 1e-3);              // inside the MSA width of 22.58 mm
  });
  it('closes the recess behind the slider’s tongue with metal, inside and out', () => {
    for (const side of [-1, 1]) for (const node of ['01_BASE', '04_COVER', '04_COVER_FLAT']) {
      const y = node === '01_BASE' ? 3.05 : 6;
      expect(look(group(node), V(-3.9, y, side * 20), [0, 0, -side])!.material, `${node} outside`).toBe('Housing recess metal');
      expect(look(group(node), V(-1.6, y, 0), [0, 0, side])!.material, `${node} inside`).toMatch(/Satin nickel/);
    }
    const metal = meshes(mod, /^Housing recess metal$/), shade = meshes(mod, /^Housing recess shade$/);
    expect(Math.min(...metal.map(dark))).toBeGreaterThan(.2);
    for (const m of shade) expect(look([m], V(-2, 4.5, 20), [0, 0, -1]), 'shade is for the seam and the sockets').toBeUndefined();
  });
  it('marks its floor with whole ejector rings, a tenth of a millimetre high', () => {
    const y = (x: number, z: number) => look(group('01_BASE'), V(x, 5, z), [0, -1, 0])!.point.y;
    for (const [x, z] of [[-4, 6.6], [22, -6.6], [48.5, 0]]) for (let a = 0; a < 6.2; a += .7)
      expect(y(x + 1.2 * Math.cos(a), z + 1.2 * Math.sin(a)) - y(x + 2, z)).toBeCloseTo(.1, 1.5);
  });
  it('shows four flush screws, dimples and slots under it', () => {
    const screws = meshes(group('01_BASE'), /^Housing screw steel$/);
    for (const x of [-35.4, 35.6]) for (const z of [-9, 9]) {
      const hit = look(screws, V(x + .85, -5, z), [0, 1, 0])!;
      expect(hit, `screw at ${x}, ${z}`).toBeTruthy(); expect(hit.point.y).toBeGreaterThanOrEqual(-1e-3); expect(hit.point.y).toBeLessThan(.3);
    }
    for (const z of [-5.6, 5.6]) {
      expect(look(group('01_BASE'), V(-11.5, -5, z), [0, 1, 0])!.point.y, 'dimple').toBeGreaterThan(.3);
      expect(look(group('01_BASE'), V(-51.3, -5, z), [0, 1, 0]), 'hole in the lip under the card').toBeUndefined();
    }
  });
  it('opens the guard over the card end in four slots, the board’s edge below them', () => {
    const lid = group('04_COVER');
    expect(runs(z => !look(lid, V(-48, 20, z), [0, -1, 0]))).toBe(4);
    expect(look(['01_BASE', '02_BOARD', '04_COVER'].map(group) as any, V(-48.5, 20, 3.27), [0, -1, 0])!.point.y).toBeLessThan(6);
  });
  it('ends the seven fin channels in a row of vent slots and leaves the channels open', () => {
    const lid = group('04_COVER'), under = (x: number) => runs(z => look(lid, V(x, 20, z), [0, -1, 0])!.point.y < 10, 10);
    expect(under(24.95)).toBe(7); expect(under(0)).toBe(7); expect(under(22.95)).toBe(0);
    expect(look(lid, V(22.95, 20, 2.9), [0, -1, 0])!.point.y).toBeCloseTo(13, 1);
  });
  it('keeps one even parting line, a flat label field and a bevel on the nose', () => {
    const base = box(meshes(group('01_BASE'), /Satin nickel/));
    expect(base.max.y / mm).toBeCloseTo(5.45, 1);
    const lid = group('04_COVER');
    for (const x of [-40, -20, -8]) {
      const hit = look([group('01_BASE'), lid] as any, V(x, 5.5, 20), [0, 0, -1])!;
      expect(hit.material, `seam at ${x}`).toBe('Housing recess shade'); expect(Math.abs(hit.point.z)).toBeLessThan(11.29);
    }
    const field = ([[43, -8], [43, 8], [51, -9.3], [59, -8], [59, 8]] as number[][]).map(([x, z]) => look(lid, V(x, 20, z), [0, -1, 0])!.point.y);
    expect(Math.max(...field) - Math.min(...field), String(field)).toBeLessThan(1e-3); expect(field[0]).toBeLessThan(12.9);
    expect(look(lid, V(51, 20, 11.2), [0, -1, 0])!.point.y).toBeLessThan(12.99);
  });
});

describe('the coherent module’s case (L8.6 to L8.8, L8.10)', () => {
  const DY = -.5, LIFT = 31.2;
  const lid = () => meshes(coherent).filter(m => m.name.includes('_cover_')), lower = () => meshes(coherent).filter(m => m.name.includes('_base_'));
  it('takes the 15.4 x 20.4 mm label in a flat recess that nothing crosses', () => {
    const top = (x: number, z: number) => look(lid(), V(x, 60, z), [0, -1, 0])!.point.y - LIFT, floor = top(35.5, 0);
    expect(floor).toBeLessThan(12.9);
    for (const x of [27.9, 31, 35.5, 40, 43.1]) for (const z of [-9.5, -6, 0, 6, 9.5]) expect(top(x, z), `${x}, ${z}`).toBeCloseTo(floor, 2);
    for (const z of [-10.1, 10.1]) expect(top(35.5, z)).toBeCloseTo(floor, 2);
    for (const [x, z] of [[27.3, 0], [43.7, 0], [35.5, 10.6], [35.5, -10.6]]) expect(top(x, z), `rim ${x}, ${z}`).toBeGreaterThan(floor + .1);
  });
  it('dips in 96 even steps, shaded smooth along the curve', () => {
    const mesh = lid().find(m => /_cover_lid$/.test(m.name))!, p = mesh.geometry.attributes.position, n = mesh.geometry.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const slope = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).divideScalar(mm); w.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      if (v.x > 12.2 && v.x < 24.3 && v.y > 40.55 && Math.abs(v.z) < 10.95 && w.y > .5 && Math.abs(w.z) < .05) slope.set(v.x.toFixed(2), Math.atan2(w.x, w.y));
    }
    const list = [...slope].map(([x, a]) => [+x, a]).sort((a, b) => a[0] - b[0]);
    expect(list.length).toBeGreaterThan(85);
    list.slice(1).forEach(([x, a], i) => expect(Math.abs(a - list[i][1]), `at ${x}`).toBeLessThan(.12));
  });
  it('brings its inner wall down round the bracket that holds the pull tab', () => {
    for (const side of [-1, 1]) for (const y of [4.6, 5.3, 6]) {
      const hit = look(meshes(coherent), V(43.9, y + LIFT, side * 20), [0, 0, -side])!;
      expect(hit.material, `${y}`).toBe('Satin nickel lifted cover'); expect(Math.abs(hit.point.z)).toBeLessThan(11.29);
    }
  });
  it('is one casting inside: ribs, a pedestal under the DSP and ejector marks on one floor', () => {
    const case_ = lower().filter(m => (m.material as THREE.Material).name === 'Die-cast lower case'), y = (x: number, z: number) => look(case_, V(x, 9, z), [0, -1, 0])!.point.y - DY;
    expect(case_).toHaveLength(1);
    const floor = y(0, 0);
    for (const [x, z] of [[-10, 3], [10, -3], [18, 5], [28, 0]]) expect(y(x, z), `floor at ${x}`).toBeCloseTo(floor, 2);
    for (const x of [-20.1, 4.9, 22.9, 34.3]) expect(y(x, 0), `rib at ${x}`).toBeGreaterThan(floor + .3);
    expect(y(-32, 0)).toBeGreaterThan(floor + .4);
    for (const [x, z] of [[-14, 5.2], [12.5, -5.2], [29.5, 5.2]]) { expect(y(x, z)).toBeGreaterThan(floor + .03); expect(y(x, z)).toBeLessThan(floor + .15); }
  });
  it('wears a stepped sheet collar behind the nose with a cutout each side, and four flush fasteners', () => {
    const collar = lower().filter(m => (m.material as THREE.Material).name === 'Collar sheet steel');
    for (const side of [-1, 1]) {
      const z = (x: number, y: number, on: THREE.Mesh[] = collar) => Math.abs(look(on, V(x, y + DY, side * 20), [0, 0, -side])?.point.z ?? 0);
      expect(z(43, 5) - z(25, 5), 'the step').toBeGreaterThan(.1); expect(z(43, 5)).toBeLessThanOrEqual(11.29);
      expect(z(43, 5) - z(37.5, 3.2, lower()), 'the cutout').toBeGreaterThan(.3);
    }
    const screws = meshes(coherent, /^Housing screw steel$/);
    for (const z of [-9.3, 9.3]) expect(look(screws, V(44.85 + .6, 60, z), [0, -1, 0])!.point.y - LIFT).toBeCloseTo(12.97, 1);
    for (const z of [-9, 9]) expect(look(screws, V(-41.8 + .85, -5, z), [0, 1, 0])).toBeTruthy();
  });
  it('frames the DSP with one closed stiffener', () => {
    const [frame, ...rest] = meshes(coherent).filter(m => /_base_seal$/.test(m.name)); expect(rest).toHaveLength(0);
    for (const [x, z] of [[-38.7, 0], [-25.3, 0], [-32, 6.7], [-32, -6.7], [-38.6, 6.6], [-25.4, -6.6]]) expect(look([frame], V(x, 30, z), [0, -1, 0]), `${x}, ${z}`).toBeTruthy();
    expect(look([frame], V(-32, 30, 0), [0, -1, 0])).toBeUndefined();
  });
});

describe('the shade between the fins (link-shell.js)', () => {
  const text = async (fins: object) => {
    paper();
    const { platedShell } = await import('./link-shell.js'), m = new THREE.MeshStandardMaterial();
    platedShell(m, { fins } as any);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(shader as any, null as any);
    return { code: shader.fragmentShader, key: m.customProgramCacheKey() };
  };
  it('starts at once unless a level asks for a fade, so the copper plugs draw as they did', async () => {
    const fins = { top: 2.77, depth: .39, along: 'z', centres: [0, 4.6], half: 1.1, run: [-2.65, 2.7] }, plain = await text(fins), soft = await text({ ...fins, fade: .3 });
    expect(plain.code).not.toMatch(/inner \*=/); expect(plain.code).toContain('step(shN.y, 0.95);'); expect(plain.key).toMatch(/-x-0-false$/);
    expect(soft.code).toContain('inner *= smoothstep(uFinRun.x, uFinRun.x + 0.3000, at)'); expect(soft.key).not.toBe(plain.key);
  });
});

describe('the coherent module’s chips (L8.5)', () => {
  it('prints its marks at 1024 pixels in gray on black, the words as they were', async () => {
    const { words, fills } = paper();
    const { laserMark, siliconDspTex, dressChips } = await import('./coherent-chips.js');
    for (const name of ['DRIVER', 'TIA']) expect((laserMark(name) as THREE.Texture).image).toMatchObject({ width: 1024, height: 1024 });
    expect(words).toEqual(['DRIVER', 'DISCRETE IC', 'TIA', 'DISCRETE IC']);
    expect((siliconDspTex() as THREE.Texture).image).toMatchObject({ width: 1024, height: 1024 });
    for (const f of fills) { const c = f.match(/^#(..)(..)(..)$/); if (c) { const [r, g, b] = c.slice(1).map(h => parseInt(h, 16)); expect(Math.max(r, g, b) - Math.min(r, g, b), f).toBeLessThan(12); } }
    const model = coherent.clone(true), own = new Map<THREE.Material, THREE.Material>();
    for (const m of meshes(model)) { const s = m.material as THREE.Material; if (!own.has(s)) own.set(s, s.clone()); m.material = own.get(s)!; }
    dressChips(model);
    const molded = [...own.values()].filter(m => /^Physical [34]/.test(m.name)) as THREE.MeshStandardMaterial[];
    expect(molded.length).toBeGreaterThan(1);
    for (const m of molded) { expect(m.metalness, m.name).toBe(0); expect(m.roughness, m.name).toBeGreaterThan(.6); }
  });
});

it('the two files are smaller than before the kit', () => {
  expect(statSync(at('osfp-module-runtime')).size + statSync(at('coherent-hardware')).size).toBeLessThan(6653124 + 1249504);
});
