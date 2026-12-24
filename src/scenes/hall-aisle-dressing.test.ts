// The data hall's cold-aisle dressing as a visitor's browser builds it: the hung kit, the fibers on the rack fronts and
// what shows them (hall.js), on a desktop and on a phone, with the real model files.
import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { FIBER_TRIANGLES } from './hall-rack-fiber-plan.js';
import { compute, DEFAULT_SCENARIO } from '../model/engine';

let hall: any, kit: any, print: any, desktop: any, phone: any; const said: string[] = [], canvases: any[] = [];
const model = compute(DEFAULT_SCENARIO), file = (name: string) => new URL(`../../public/models/${name}.glb`, import.meta.url);

// one frame of the hall as three's renderer starts it, for a camera at `p`
const look = (b: any, p: number[], to: number[], override: THREE.Material | null = null) => {
  const c = new THREE.PerspectiveCamera(45, 16 / 9, .05, 400); c.position.set(p[0], p[1], p[2]); c.lookAt(to[0], to[1], to[2]); c.updateMatrixWorld(true);
  b.scene.overrideMaterial = override; b.scene.onBeforeRender({ info: { render: {} }, getRenderTarget: () => null } as any, b.scene, c, null); b.scene.overrideMaterial = null; return c;
};
const named = (b: any, name: string) => b.scene.getObjectByName(name);
const inAisle = [-7.35, 1.68, -6.55], along = [-1.35, 1.48, -6.5];
// every instance matrix, instance count and visible flag of the dressing, as one string
const state = (b: any) => { const out: unknown[] = []; for (const n of ['Hall aisle dressing', 'Hall aisle dressing, near views only']) named(b, n)?.traverse((o: any) => { out.push(o.visible, o.count ?? 0); if (o.isInstancedMesh) out.push([...o.instanceMatrix.array].reduce((a: number, v: number, i: number) => a + v * ((i % 97) + 1), 0)); }); return JSON.stringify(out); };

beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => { const c = { width: 1, height: 1, getContext: () => ctx }; canvases.push(c); return c; } });
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { said.push(a.map(String).join(' ')); });
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url: string) => {
    const b = readFileSync(file(/models\/(.+?)\.glb/.exec(url)![1])); return await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '') as any;
  });
  vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new THREE.Texture());
  hall = await import('./hall.js'); kit = await import('./hall-aisle-kit.js'); print = await import('./print-kit.js');
  const onDesk = { quality: { mobile: false, shadows: false }, model }, onPhone = { quality: { mobile: true, shadows: false }, model };
  await hall.preload(onDesk); desktop = hall.build(onDesk); canvases.length = 0; phone = hall.build(onPhone);
}, 60000);
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the cold aisles\' dressing in the hall', () => {
  it('is all there: every part found in its file, nothing left out with an error', () => {
    expect(said.filter(s => /aisle|fiber|floor|opens without|drawn plain/i.test(s))).toEqual([]);
    for (const part of ['AISLE_LAMP', 'DUCT_RACK_A', 'DUCT_RACK_B', 'BASKET', 'BASKET_TRAPEZE', 'BASKET_BUNDLES', 'BASKET_DROP_A', 'BASKET_DROP_B', 'AISLE_CART', 'AISLE_LADDER']) expect(named(desktop, `Blender hall aisle ${part}`), part).toBeDefined();
    expect(named(desktop, 'Fibers dressed on the rack fronts')).toBeDefined();
    for (const n of ['Rack fibers, far racks (image)', 'Blender far-rack fiber sides', 'Blender rack riser looms']) expect(named(desktop, n), n).toBeDefined();
    expect(named(desktop, 'Hall aisle lamp hangers')).toBeDefined();
  });
  it('adds no light, and nothing the site cannot trace to a file or a generator', () => {
    for (const n of ['Hall aisle dressing', 'Hall aisle dressing, near views only']) for (const b of [desktop, phone]) named(b, n)?.traverse((o: any) => {
      expect(o.isLight, o.name).toBeFalsy();
      if (o.isMesh && o.material.lights !== false && !o.material.isMeshBasicMaterial && !o.userData.printed) expect(o.geometry.userData.blender, o.name).toBeTruthy();
    });
    for (const b of [desktop, phone]) expect(b.scene.userData.hallCutaway.actualAreaLights).toBe(4);
  });
  it('shades its area lights from one pair of tables, however often the hall is rebuilt', () => {
    // three.js makes a new pair at each init(), and nothing frees the old one: a change of chip left it on the graphics card
    const lib = THREE.UniformsLib as any, was = [lib.LTC_FLOAT_1, lib.LTC_FLOAT_2]; expect(was[0]?.isTexture).toBe(true);
    hall.build({ quality: { mobile: true, shadows: false }, model });
    expect(lib.LTC_FLOAT_1).toBe(was[0]); expect(lib.LTC_FLOAT_2).toBe(was[1]);
  });
  it('lights a few fibers of each leaf bundle for an aisle visitor, and none of those touch another in front', () => {
    const uplinks = desktop.dataFlows.filter((f: any) => f.group.userData.rackFiberUplink), leaves = new Map<number, any[]>();
    const ends = (f: any) => f.path.curves.map((c: any) => [c.getPoint(0), c.getPoint(1)]);
    for (const f of uplinks) { const z = +f.path.curves.at(-1).getPoint(1).z.toFixed(1); if (!leaves.has(z)) leaves.set(z, []); leaves.get(z)!.push(f); }
    expect(leaves.size).toBe(6);
    for (const [z, list] of leaves) {
      const lit = list.filter((f: any) => f.ribbonSkin.at(-1) > 0);
      expect(lit.length, `lit in the leaf rack at ${z}`).toBe(4); expect(list.length).toBeGreaterThan(24);
      // the long upright length of each strand in its bundle, seen from above: where it stands and how thick it is
      const upright = (f: any) => ends(f).filter(([a, b]: any) => Math.abs(a.y - b.y) > 1.5).at(-1)[0];
      const front = Math.max(...list.map((f: any) => Math.abs(upright(f).z - z)));
      for (const f of lit) {
        const p = upright(f); expect(Math.abs(Math.abs(p.z - z) - front)).toBeLessThan(.002);
        for (const o of list) if (o !== f) { const q = upright(o); expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(.0119); }
      }
      // the rest are dark only here: at their own racks each is lit, all the way to its connector
      for (const f of list) { expect(f.ribbonSkin).toHaveLength(f.path.curves.length); expect(f.ribbonSkin[0]).toBeGreaterThan(0); }
    }
    for (const f of desktop.dataFlows) for (const r of f.ribbonSkin) expect([0, .0042, .006]).toContain(r);   // never thicker than the jacket drawn there
  });
  it('gives a phone the lamps, their wires and the duct, and none of the near set', () => {
    expect(named(phone, 'Hall aisle dressing, near views only')?.children.length ?? 0).toBe(0);
    expect(named(phone, 'Fibers dressed on the rack fronts')).toBeUndefined();
    expect(named(phone, 'Blender hall aisle AISLE_LAMP').children[0].count).toBe(named(desktop, 'Blender hall aisle AISLE_LAMP').children[0].count);
    expect(named(phone, 'Hall aisle lamp hangers')).toBeDefined();
  });
  it('draws no printed picture over 2,048 pixels for a phone', () => {
    expect(canvases.length).toBeGreaterThan(0);
    for (const c of canvases) expect(Math.max(c.width, c.height)).toBeLessThanOrEqual(2048);
  });
  it('shows the near set to a camera in an aisle and not from the opening view', () => {
    const near = named(desktop, 'Hall aisle dressing, near views only'), hangers = named(desktop, 'Hall aisle lamp hangers');
    look(desktop, [36.4, 28.4, 41], [-5.6, 3.9, 0]); expect(near.visible).toBe(false); expect(hangers.visible).toBe(false);
    look(desktop, inAisle, along); expect(near.visible).toBe(true); expect(hangers.visible).toBe(true);
  });
  it('turns the cords at both ends of every basket run down onto their own row, not into the aisle', () => {
    const rowZs = [-11.2, -8.2, -4.6, -1.6, 2, 5], m = new THREE.Matrix4(); let ends = 0;
    for (const part of ['BASKET_DROP_A', 'BASKET_DROP_B']) for (const mesh of named(desktop, `Blender hall aisle ${part}`).children) {
      const p = mesh.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m); let low = Infinity, z = 0;
        for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m); if (v.y < low) { low = v.y; z = v.z; } }
        expect(Math.min(...rowZs.map(r => Math.abs(r - z))), `${part} ${i} lands on a cabinet`).toBeLessThan(.53); ends++;
      }
    }
    expect(ends).toBeGreaterThanOrEqual(rowZs.length * 2);
  });
  it('takes the strands that rise into the duct of a row away with the duct, for the view that looks over it', () => {
    const looms = named(desktop, 'Blender rack riser looms'), outlets = named(desktop, 'Blender hall aisle DUCT_OUTLET').children[0], m = new THREE.Matrix4(), size = new THREE.Vector3();
    const away = (mesh: any) => { let n = 0; for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); if (size.setFromMatrixScale(m).y < .01) n++; } return n; };
    look(desktop, inAisle, along); expect(away(looms)).toBe(0); expect(looms.count).toBe(outlets.count);
    look(desktop, [-1.2, 3.4, -7], [4.5, 3.2, -4.9]); expect(away(outlets)).toBeGreaterThan(0); expect(away(looms)).toBe(away(outlets));
    look(desktop, inAisle, along); expect(away(looms)).toBe(0);
  });
  it('clears the way to the water overhead for a visitor in an aisle who has picked the heat layer, and only for that', () => {
    const m = new THREE.Matrix4(), size = new THREE.Vector3(), pieces = ['BASKET', 'DUCT_OUTLET', 'AISLE_SIGN'].map(n => named(desktop, `Blender hall aisle ${n}`).children[0]);
    const away = () => pieces.map(mesh => { let n = 0; for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); if (size.setFromMatrixScale(m).y < .01) n++; } return n / mesh.count; });
    const water = desktop.heatFlows.filter((f: any) => f.heat?.source === 'hall-water'); expect(water.length).toBeGreaterThan(10);
    for (const f of water) expect(f.filmLift(), 'its line lies on the pipe').toBeGreaterThan(.07);
    for (const f of desktop.dataFlows) f.group.visible = false;
    look(desktop, inAisle, along); expect(away()).toEqual([1, 1, 1]);
    look(desktop, [-7.35, 4.4, -6.55], along); expect(away()[1]).toBeLessThan(1);
    for (const f of desktop.dataFlows) f.group.visible = true;
    look(desktop, inAisle, along); expect(away()).toEqual([0, 0, 0]);
  });
  it('changes nothing in a pass that draws the scene with one material', () => {
    look(desktop, inAisle, along); const was = state(desktop);
    look(desktop, [36.4, 28.4, 41], [-5.6, 3.9, 0], new THREE.MeshNormalMaterial());
    expect(state(desktop)).toBe(was);
  });
  it('dresses every rack once, the nearest in strands within the budget, and never one whose front faces away', () => {
    look(desktop, inAisle, along);
    const group = named(desktop, 'Fibers dressed on the rack fronts'), info = desktop.scene.userData.rackFibers;
    const strands = group.children.filter((m: any) => /^Blender rack fibers/.test(m.name)), cards = group.getObjectByName('Rack fibers, far racks (image)');
    const n = strands.reduce((a: number, m: any) => a + m.count, 0), racks = desktop.scene.userData.hallPlan?.racks ?? 192;
    expect(n).toBeGreaterThan(8); expect(n * info.perRack).toBeLessThanOrEqual(FIBER_TRIANGLES);
    expect(n + cards.count).toBe(typeof racks === 'number' ? racks : racks.length);
    const m = new THREE.Matrix4(), at = new THREE.Vector3(), out = new THREE.Vector3(), eye = new THREE.Vector3(...inAisle as [number, number, number]);
    for (const s of strands) for (let i = 0; i < s.count; i++) { s.getMatrixAt(i, m); at.setFromMatrixPosition(m); out.set(0, 0, 1).transformDirection(m); expect((eye.z - at.z) * out.z).toBeGreaterThan(0); }
  });
});

describe('a piece of the kit stepping aside', () => {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2), m = new THREE.Matrix4(), size = new THREE.Vector3();
  const home = new THREE.Matrix4().makeTranslation(3, 2, 1), scale = (i: number) => { mesh.getMatrixAt(i, m); return size.setFromMatrixScale(m).toArray(); };
  it('goes by degrees, by the largest of its tags, and comes back exactly', () => {
    const steps = kit.stepper(); mesh.setMatrixAt(0, home); mesh.setMatrixAt(1, home); steps.add(['a', 'b'], mesh, 0, home); steps.add(['b'], mesh, 1, home, true);
    steps.set('a', .5); expect(scale(0)[0]).toBeCloseTo(1); expect(scale(0)[1]).toBeCloseTo(.5); expect(scale(1)).toEqual([1, 1, 1]);
    steps.set('b', .8); expect(scale(0)[1]).toBeCloseTo(.2); expect(scale(1)[0]).toBeCloseTo(.2);
    steps.set('b', 1); expect(scale(0)[0]).toBeLessThan(1e-5); mesh.getMatrixAt(0, m); expect(new THREE.Vector3().setFromMatrixPosition(m).toArray()).toEqual([3, 2, 1]);
    steps.set('b', 0); expect(scale(0)[1]).toBeCloseTo(.5); steps.set('a', 0); mesh.getMatrixAt(0, m); expect(m.elements).toEqual(home.elements);
  });
  it('writes nothing while the share stays the same', () => {
    const steps = kit.stepper(); steps.add(['a'], mesh, 0, home); steps.set('a', .5); const v = mesh.instanceMatrix.version; steps.set('a', .5); steps.set('a', .501); expect(mesh.instanceMatrix.version).toBe(v);
  });
});

describe('the printed pictures\' size limit', () => {
  it('scales a picture over the limit and puts the old limit back', () => {
    const back = print.limitPrints(512); expect(print.printTexture(1024, 256, () => {}).image).toMatchObject({ width: 512, height: 128 });
    back(); expect(print.printTexture(1024, 256, () => {}).image).toMatchObject({ width: 1024, height: 256 });
  });
});
