import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { TIERS } from '../app/render-quality.js';

// The campus vehicles (campus-vehicles.js, campus-blender-vehicles.js, tools/blender/build-campus-vehicles.py): what
// the file holds, how a vehicle picks its level by the camera's distance, and what stays as it was.
let files: any, vehicles: any, bytes = 0;
const triangles = (g: any) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const at = (x: number, z = 0) => new THREE.Matrix4().makeTranslation(x, 0, z);

// a stand-in for what the campus draws today: a holder of instanced meshes, painted per instance when asked
const today = (name: string, matrices: THREE.Matrix4[], painted = false) => {
  const group = new THREE.Group(), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(4.6, 1.4, 1.9), new THREE.MeshStandardMaterial(), matrices.length);
  group.name = name; mesh.castShadow = mesh.receiveShadow = true;
  matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); if (painted) mesh.setColorAt(i, new THREE.Color(.2, .3, .4)); });
  group.add(mesh); return group;
};
const lot = (quality = {}, matrices = [at(0), at(100), at(600)], cars = [at(0, 8)], trucks = [at(0, 16)]) => {
  const scene = new THREE.Scene();
  const system = vehicles.campusVehicles(scene, { quality, parked: { group: today('Parked cars', matrices, true), matrices, paints: matrices.map(() => [.2, .3, .4]) }, cars: { group: today('Moving cars', cars) }, trucks: { group: today('Moving trucks', trucks) } });
  return { scene, system };
};
const count = (system: any, level: string) => [...system.sets, ...system.fars].filter((s: any) => s.level === level).reduce((n: number, s: any) => n + s.meshes[0].count, 0);
const eye = (x: number, z = 0) => new THREE.Vector3(x, 1, z);

beforeAll(async () => {
  const b = readFileSync(new URL('../../public/models/campus-vehicles.glb', import.meta.url)); bytes = b.byteLength;
  const asset = await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async () => asset as any);
  files = await import('./campus-blender-vehicles.js');
  vehicles = await import('./campus-vehicles.js');
}, 20000);
afterAll(() => vi.restoreAllMocks());

describe('campus vehicle file', () => {
  it('is not downloaded by a phone, and is at most 600 KB', async () => {
    await files.preloadCampusVehicles({ mobile: true });
    expect(files.hasCampusVehicles()).toBe(false);
    expect((GLTFLoader.prototype.loadAsync as any).mock.calls.length).toBe(0);
    expect(lot().system.available).toBe(false);                       // with no file the campus draws what it drew before
    await files.preloadCampusVehicles({});
    expect(files.hasCampusVehicles()).toBe(true);
    expect(bytes).toBeLessThan(600_000);
  });
  it('that cannot be had leaves the level with the plain cars', async () => {
    const load = GLTFLoader.prototype.loadAsync as any, was = load.getMockImplementation(), warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.resetModules(); load.mockImplementation(async () => { throw new Error('404'); });
    try { const fresh = await import('./campus-blender-vehicles.js'); expect(await fresh.preloadCampusVehicles({} as any)).toBeNull(); expect(fresh.hasCampusVehicles()).toBe(false); }
    finally { load.mockImplementation(was); warn.mockRestore(); }
  });
  it('holds three cars at two levels and a truck, standing on the ground and car sized', () => {
    for (const letter of files.VEHICLE_STYLES) {
      const [near, mid] = [0, 1].map(l => files.campusVehicleGeometry(`CAR_${letter}_L${l}`));
      expect(triangles(near)).toBeLessThan(18_500);
      expect(triangles(mid)).toBeLessThan(2_800);                     // fewer than the catalog's car
      for (const g of [near, mid]) {
        const b = g.boundingBox, size = b.getSize(new THREE.Vector3());
        expect(Math.abs(b.min.y)).toBeLessThan(.02);
        expect(size.x).toBeGreaterThan(4.4); expect(size.x).toBeLessThan(5.7);
        expect(size.y).toBeGreaterThan(1.4); expect(size.y).toBeLessThan(1.95);
        expect(size.z).toBeGreaterThan(1.9); expect(size.z).toBeLessThan(2.5);     // over the mirrors
        expect(g.userData.blender.asset).toBe('campus-vehicles');
        expect(Array.from(g.attributes.position.array).every(Number.isFinite)).toBe(true);
        expect(Array.from(g.attributes.normal.array).every(Number.isFinite)).toBe(true);
      }
    }
    expect(triangles(files.campusVehicleGeometry('TRUCK_L0', { turn: true }))).toBeLessThan(17_000);
  });
  it('gives every finish in the file a look, and tells each pane where its cabin is', async () => {
    const names = new Set<string>(); (await (GLTFLoader.prototype.loadAsync as any)()).scene.traverse((o: any) => { if (o.isMesh) names.add(o.material.name); });
    for (const name of names) expect(files.VEHICLE_FINISH[name], name).toBeDefined();
    for (const [name, key] of [['CAR_A_L0', 'A'], ['CAR_B_L1', 'B'], ['CAR_C_L0', 'C']] as const) {
      const g = files.campusVehicleGeometry(name), f = g.attributes.aFinish, c = g.attributes.aGlow; let panes = 0;
      for (let i = 0; i < f.count; i++) if (f.getW(i) > 1.5) { panes++; expect(f.getW(i) - 2).toBeCloseTo(files.CABIN[key][3]); expect(c.getX(i)).toBeCloseTo(files.CABIN[key][0]); }
      expect(panes, name).toBeGreaterThan(20);
    }
  });
});

describe('campus vehicles by distance', () => {
  it('draws the detailed car near the camera, the plain one beyond, the catalog car from the air', () => {
    const { system } = lot();
    system.pack(eye(0));
    expect([count(system, 'near'), count(system, 'mid'), count(system, 'far')]).toEqual([3, 1, 1]);     // one parked, one moving, the truck; one parked; one parked
    system.pack(new THREE.Vector3(600, 270, 740));
    expect([count(system, 'near'), count(system, 'mid')]).toEqual([0, 0]);
    expect(system.fars.every((s: any) => s.whole)).toBe(true);                                          // today's own meshes draw every one of them
    expect([...system.sets, ...system.fars].every((s: any) => s.meshes.every((m: any) => !m.visible))).toBe(true);      // and nothing extra is even prepared
  });
  it('lays light on the road ahead of what moves, and red behind it, near the ground at the two best tiers alone', () => {
    const { system } = lot({}, [at(0)], [new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(20, .3, 8)], [at(0, 16)]), light = system.beams;
    expect(light.count).toBe(4); expect(light.visible).toBe(false);                                    // one moving car and a truck, two pieces each; the parked car none
    system.near(1); system.pack(eye(0)); expect(light.visible).toBe(true); expect(light.material.opacity).toBe(1);
    const m = new THREE.Matrix4(), far = (i: number) => { light.getMatrixAt(i, m); return new THREE.Vector3(1, 0, 0).applyMatrix4(m); };
    // the car is turned a quarter: it drives toward -z
    expect(far(0).z).toBeLessThan(8 - 12); expect(far(0).x).toBeCloseTo(20, 3); expect(far(1).z).toBeGreaterThan(8 + 4); expect(far(0).y).toBeCloseTo(.3 + vehicles.BEAMS.lift, 5);
    expect(far(2).x).toBeGreaterThan(15);                                                               // the truck, along +x
    system.near(0); expect(light.visible).toBe(false);
    system.near(1); system.setTier(TIERS[2]); expect(light.visible).toBe(false);
    expect(lot({ mobile: true }).system.beams).toBeNull(); expect(lot({}, [at(0)], [], []).system.beams).toBeNull();
  });
  it('changes level only past a margin', () => {
    const { system } = lot({}, [at(0)], [], []), { near, margin } = vehicles.VEHICLE_LOD;
    system.pack(eye(near * (1 + margin / 2))); expect(count(system, 'mid')).toBe(1);                     // coming from far: not near yet
    system.pack(eye(near * .5)); expect(count(system, 'near')).toBe(1);
    system.pack(eye(near * (1 + margin / 2))); expect(count(system, 'near')).toBe(1);                    // leaving: still near
    system.pack(eye(near * 1.2)); expect(count(system, 'mid')).toBe(1);
  });
  it('sends a set of parked cars to the graphics card only when it changes, and a moving one every frame', () => {
    const sent = (system: any) => system.sets.filter((s: any) => s.n).map((s: any) => s.matrix.version);
    const still = lot({}, [at(0)], [], []).system; still.pack(eye(0)); const first = sent(still);
    still.pack(eye(0), false); still.pack(eye(1)); expect(sent(still)).toEqual(first);
    still.setTier(TIERS[3]); still.setTier(TIERS[0]); still.pack(eye(0)); expect(count(still, 'near')).toBe(1); expect(sent(still)[0]).toBeGreaterThan(first[0]);
    const live = lot({}, [], [at(0, 8)], []).system; live.pack(eye(0)); const before = sent(live)[0]; live.pack(eye(0), false); expect(sent(live)[0]).toBe(before + 1);
  });
  it('lights the lamps of what moves and not of what is parked, and keeps the paint', () => {
    const { system } = lot({}, [at(0)], [at(0, 8)], []); system.pack(eye(0));
    const lit: number[] = [];
    for (const set of system.sets) for (let i = 0; i < set.n; i++) lit.push(set.paint.array[i * 4 + 3]);
    expect(lit.sort()).toEqual([0, 1]);
    const parked = system.sets.find((s: any) => s.n && s.paint.array[3] === 0);
    expect(Array.from(parked.paint.array.slice(0, 3)).map((v: any) => +v.toFixed(3))).toEqual([.2, .3, .4]);
  });
  it("leaves today's meshes whole for the shadow map and skips them only while the picture is drawn", () => {
    const matrices = [at(0), at(100)], scene = new THREE.Scene(), group = today('Parked cars', matrices, true), mesh = group.children[0] as any;
    const system = vehicles.campusVehicles(scene, { quality: {}, parked: { group, matrices, paints: matrices.map(() => [1, 1, 1]) } });
    system.pack(eye(0));
    expect(mesh.count).toBe(2); expect(mesh.castShadow).toBe(true);
    mesh.onBeforeRender(); expect(mesh.count).toBe(0);
    mesh.onAfterRender(); expect(mesh.count).toBe(2);
    system.pack(eye(900)); mesh.onBeforeRender(); expect(mesh.count).toBe(2); mesh.onAfterRender(); system.pack(eye(0));   // from the air it draws itself
    expect(system.sets.every((s: any) => s.meshes.every((m: any) => !m.castShadow))).toBe(true);
    system.setTier(TIERS[2]);                                                                            // a coarse tier: as before, no copies
    mesh.onBeforeRender(); expect(mesh.count).toBe(2);
    expect(count(system, 'near') + count(system, 'mid') + count(system, 'far')).toBe(0);
    system.setTier(TIERS[1]); expect(system.fine).toBe(true);
  });
  it('is nothing at all on a phone', () => {
    const { system } = lot({ mobile: true });
    expect(system.available).toBe(false); expect(system.group.children.length).toBe(0);
  });
  it("throws if three's shader no longer has the lines it patches", () => {
    const m = vehicles.vehicleMaterial(), shader = { vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    expect(() => m.onBeforeCompile(shader)).not.toThrow();
    expect(() => m.onBeforeCompile({ vertexShader: 'void main() {}', fragmentShader: 'void main() {}' })).toThrow(/hooks moved/);
  });
  it('makes the detailed shader in the background and draws the plain vehicles until it is ready', () => {
    const { scene, system } = lot(), camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1, 0); camera.updateMatrixWorld(true);
    let ready = false, frame = 0; const programs = new Map(), made: any[] = [];
    const renderer: any = { info: { render: { get frame() { return frame; } } }, properties: { get: () => ({ programs }) },
      compile: (what: any) => { what.traverse((o: any) => made.push(o)); programs.set('one', { isReady: () => ready, getUniforms() {} }); } };
    const draw = () => { frame++; (scene as any).onBeforeRender(renderer, scene, camera, null); (scene as any).onAfterRender(renderer, scene, camera, null); };
    for (let i = 0; i < 12; i++) draw();
    expect(made).toHaveLength(1); expect(made[0].userData.vehicleLevel).toBe('near');       // asked for once
    expect(count(system, 'near')).toBe(0);                                                  // and nothing waits for it
    ready = true; draw(); draw();
    expect(count(system, 'near')).toBeGreaterThan(0);
  });
});
