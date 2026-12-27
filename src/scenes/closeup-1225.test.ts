// Close-up review of 12/25/2026, the compute tray and the GPU package: what its fixes promise.
import { beforeAll, describe, expect, it, vi } from 'vitest';
// @ts-expect-error node types are not installed
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { roundBall, roundNearest } from './solder-near.js';
import { mirroredInLens } from './compute-art-direction.js';
import { powerGlowLayer } from '../power-glow.js';
import { reflectNearby } from './near-reflections.js';
import { coolingLift } from './cooling-lift.js';
import { applyMetalLibrary } from './metal-library.js';
import { markDies } from './package-closed.js';
import { finFace, finLines, shadeGaps } from './fin-faces.js';

let blinkers: any, Flow: any;       // kit.js draws its textures when it is loaded, so it wants a canvas first
beforeAll(async () => {
  const context: any = new Proxy({}, { get: (o: any, k) => k in o ? o[k] : k === 'measureText' ? () => ({ width: 1 }) : /Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? (_a: any, _b: any, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}, set: (o: any, k, v) => { o[k] = v; return true; } });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => context }) });
  // @ts-ignore untyped source
  ({ blinkers } = await import('../fx.js')); ({ Flow } = await import('../kit.js') as any);
});

const field = (n: number) => {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(), n * n), at = new THREE.Matrix4();
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m.setMatrixAt(i * n + j, at.makeTranslation(i, 0, j));
  return m;
};
const cells = (m: THREE.InstancedMesh) => Array.from({ length: m.count }, (_, i) => `${m.instanceMatrix.array[i * 16 + 12]},${m.instanceMatrix.array[i * 16 + 14]}`);

describe('close-up review 12/25/2026', () => {
  it('draws every solder ball once, the nearest ones round, wherever the camera stands', () => {
    const balls = field(20), all = new Set(cells(balls)), focus = roundNearest(balls, { radius: .1, count: 30 });
    for (const at of [[25, 3, 25], [-4, 2, 10], [10, 1, 10]]) {
      const camera = new THREE.PerspectiveCamera(); camera.position.set(at[0], at[1], at[2]); camera.updateMatrixWorld();
      focus(camera);
      const near = balls.children[0] as THREE.InstancedMesh;
      const round = cells(near), rest = cells(balls), far = (c: string) => { const [x, z] = c.split(',').map(Number); return Math.hypot(x - at[0], at[1], z - at[2]); };
      expect(round).toHaveLength(30); expect(new Set([...round, ...rest])).toEqual(all); expect(round.length + rest.length).toBe(400);
      expect(Math.max(...round.map(far))).toBeLessThanOrEqual(Math.min(...rest.map(far)) + 1e-6);
    }
  });
  it('the round ball costs at most 60,000 triangles for the 90 drawn, and faces outward', () => {
    const g = roundBall(), p = g.attributes.position, ix = g.index!.array;
    expect(ix.length / 3 * 90).toBeLessThan(60000);
    const [a, b, c, n] = [0, 0, 0, 0].map(() => new THREE.Vector3());
    for (let t = 0; t < ix.length; t += 3) {
      a.fromBufferAttribute(p, ix[t]); b.fromBufferAttribute(p, ix[t + 1]); c.fromBufferAttribute(p, ix[t + 2]);
      n.crossVectors(b.clone().sub(a), c.clone().sub(a));
      expect(n.dot(a.clone().add(b).add(c))).toBeGreaterThan(0);
    }
  });
  it('a light is let down only where a level face mirrors it into the lens', () => {
    const light = new THREE.Vector3(-.65, 1.2, .8).normalize(), camera = new THREE.PerspectiveCamera();
    const from = (x: number, y: number, z: number) => { camera.position.set(x, y, z); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); return mirroredInLens(light, camera); };
    expect(from(.65, 1.2, -.8)).toBe(1);           // straight across from it
    expect(from(7, 7, 9)).toBe(0);                 // the tray's opening view
  });
  it('the power glow is bounded only where a level asks', () => {
    const part = [{ id: 'gpu', watts: 1000, at: [0, 0, 0], size: [1, 1] }];
    const plain = powerGlowLayer(part)!.mesh.material as THREE.ShaderMaterial, held = powerGlowLayer(part, { bounds: { min: [-1, -1, -1], max: [1, 1, 1] } })!.mesh.material as THREE.ShaderMaterial;
    expect(plain.defines?.GLOW_BOUNDS).toBeUndefined(); expect(plain.uniforms.uMin).toBeUndefined();
    expect(held.defines.GLOW_BOUNDS).toBe(1); expect(held.uniforms.uMax.value.toArray()).toEqual([1, 1, 1]);
  });
  // round 2
  it('a status light keeps its old look unless a level asks for a deeper color and a glow', () => {
    const led = [{ p: [0, 0, 0], color: '#5cf29a', rate: 0, duty: 1 }], color = (m: any) => { const c = new THREE.Color(); m.mesh.getColorAt(0, c); return c; };
    const plain = blinkers(led), green = blinkers(led, { k: 1.5, deep: 1.9, halo: .075 }), own = new THREE.Color('#5cf29a');
    expect(plain.mesh.children).toHaveLength(0); expect(color(plain).r / color(plain).g).toBeCloseTo(own.r / own.g, 4);
    expect(green.mesh.children.map((o: any) => o.name)).toEqual(['Status light glow']); expect(color(green).r / color(green).g).toBeLessThan(.5 * own.r / own.g);
  });
  it('a line drawn on a pipe is lifted to the skin only where its route says so', () => {
    const lift = (o: any) => Flow.prototype.filmLift.call({ size: .02, film: { lift: 1 }, motionStyle: { radius: 1 }, ...o });
    expect(lift({})).toBeCloseTo(.02, 9); expect(lift({ skin: .09 })).toBeCloseTo(.09, 9); expect(lift({ skin: .001 })).toBeCloseTo(.02, 9);
    expect(lift({ skin: .09, film: null })).toBe(0);
  });
  it('near reflections keep the shader patch a material already has', () => {
    const m = new THREE.MeshStandardMaterial(); let own = 0; m.onBeforeCompile = () => { own++; };
    reflectNearby(m, { center: [0, 0, 0], radius: 5, direct: .4 });
    const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    m.onBeforeCompile(s, null as any);
    expect(own).toBe(1); expect(s.fragmentShader).toContain('roomFrom'); expect(s.fragmentShader).toContain('directSpecular *= 0.400'); expect(s.vertexShader).toContain('vRoomAt = ');
  });
  // round 3
  it('a status light behind a bar has no glow, and a level that names no bar has no such test', () => {
    const led = [{ p: [0, 0, 0], color: '#5cf29a', rate: 0, duty: 1 }];
    const glow = (o: any) => { const m = blinkers(led, { halo: .075, ...o }).mesh.children[0].material, s: any = { vertexShader: THREE.ShaderLib.points.vertexShader }; m.onBeforeCompile(s); return [s.vertexShader, m.customProgramCacheKey()]; };
    const [plain, plainKey] = glow({}), [held, heldKey] = glow({ behind: [[[-2, .3, .1], [2, .4, .2]]] });
    expect(plain).not.toContain('ledRay'); expect(held.match(/vec3 t0/g)).toHaveLength(1); expect(held).toContain('vec3(-2.0000, 0.3000, 0.1000)'); expect(heldKey).not.toBe(plainKey);
  });
  it('the cooling goes higher only while a named part is picked, and comes back', () => {
    const layer = new THREE.Group(), scene: any = { userData: { cooling: { layer, lift: .8 } } }, run = (c: any) => { for (let i = 0; i < 90; i++) c.step(1 / 60); return layer.position.y; };
    const c: any = coolingLift(scene, { liftOnPick: ['gpu', 'c2c'], seatOnPick: ['plates'], clear: { ids: ['c2c'], by: 2 } } as any);
    c.pick('gpu'); expect(run(c)).toBeCloseTo(.8, 6); c.pick('c2c'); expect(run(c)).toBeCloseTo(2.8, 6); expect(c.height).toBeCloseTo(2.8, 6);
    c.pick('gpu'); expect(run(c)).toBeCloseTo(.8, 6); c.pick('c2c'); run(c); c.pick('plates'); expect(run(c)).toBeCloseTo(0, 6); expect(c.step(1 / 60)).toBe(false);
  });
  it('a heat sink seen from afar is one flat sheet that faces out and starts and ends on a fin', () => {
    const g = finFace({ corner: [0, 0, 1], across: [.05, 0, 0], along: [0, 1, 0], fins: 20, share: 1 / 3 } as any), n = g.attributes.normal, u = g.attributes.aFin;
    expect([n.getX(0), n.getY(0), n.getZ(0)]).toEqual([0, 0, 1]); expect(u.getX(0)).toBe(0); expect(u.getX(1)).toBeCloseTo(19 + 1 / 3, 5); g.computeBoundingBox(); expect(g.boundingBox!.max.x).toBeCloseTo(.05 * (19 + 1 / 3), 5);
  });
  it('the fin shaders find their places in the shipped three.js material', () => {
    const lib = THREE.ShaderLib.physical, patched = (m: any) => { const s: any = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }; m.onBeforeCompile(s); return s; };
    const lines = new THREE.MeshStandardMaterial(), gaps = new THREE.MeshStandardMaterial(); finLines(lines, { share: 1 / 3, gap: .27 }); shadeGaps(gaps, { stacks: [{ x: 1, z: -2, half: .42, deep: .55 }], above: .1, share: .4 });
    const a = patched(lines), b = patched(gaps);
    expect(a.vertexShader).toContain('vFin = aFin'); expect(a.fragmentShader).toContain('finShare'); expect(b.vertexShader).toContain('vGapAt = vec4'); expect(b.fragmentShader).toContain('abs(vGapAt.z - (-2.0000)) < 0.5500');
  });
  it('the authored trays carry the connector backs, and Rubin its stepped chip lids', () => {
    const json = (chip: string) => { const b = readFileSync(new URL(`../../public/models/compute-tray-${chip}.glb`, import.meta.url)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
    for (const chip of ['gb200', 'gb300']) {
      const names = json(chip).nodes.map((n: any) => n.name || '');
      expect(names.some((n: string) => n.includes('Connector back plate')), chip).toBe(true); expect(names.filter((n: string) => n.includes('Connector back screws')).length, chip).toBe(4);
    }
    // Vera Rubin's own model (tools/blender/rubin-tray-kit.py): four rear connectors in housings with contacts, lidded network
    // chips, and GPUs and Vera CPUs with their bare silicon inside a metal frame, as the chip level draws them
    const kitParts = JSON.parse(readFileSync(new URL('../../tools/blender/kits/rubin-tray/kit-web.json', import.meta.url), 'utf8')).parts;
    expect(kitParts.filter((p: any) => /NVLink connector/i.test(p.name)).length).toBeGreaterThan(0);
    expect(kitParts.filter((p: any) => /^(ConnectX-9 \d|BlueField-4)$/.test(p.name) && p.materials.includes('Tray chip lid'))).toHaveLength(9);
    expect(kitParts.filter((p: any) => /^(Rubin GPU|Vera CPU) \d$/.test(p.name) && p.materials.includes('Tray stiffener'))).toHaveLength(6);
    expect(json('rubin').materials.some((m: any) => m.name === 'Tray chip lid')).toBe(true); expect(json('gb200').materials.some((m: any) => m.name === 'Brushed chip lid')).toBe(false);
  });
  // 12/27/2026: level 7's copper lanes stayed gold when the level opened in Data, where they glow a little
  it('a metal lit in one layer only is given the finish of its kind whichever layer its level opens in; a lamp is not', () => {
    const lanes = (lit: boolean) => { const m = new THREE.MeshStandardMaterial({ name: 'Electrical copper', color: 0xc49359, metalness: .82, roughness: .3 }); if (lit) { m.emissive.set(0xd98a4a); m.emissiveIntensity = .175; } return m; };
    const finish = (m: THREE.MeshStandardMaterial) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m)); applyMetalLibrary(s); return [m.color.getHexString(), m.roughness, m.metalness]; };
    const plain = finish(lanes(false)), marked = lanes(true); marked.userData.litByLayer = true;
    expect(plain[0]).not.toBe(lanes(false).color.getHexString()); expect(finish(marked)).toEqual(plain); expect(marked.emissiveIntensity).toBe(.175);
    expect(finish(lanes(true))[0]).toBe(lanes(false).color.getHexString());
  });
  it('each die turns the mirrored room a little its own way, and the room has no hard bars', () => {
    const boxes = [-1, 0, 1].map(x => new THREE.BoxGeometry(.5, .1, .5).translate(x, 0, 0)), at = (n: string, k: number) => boxes.flatMap(b => [...b.getAttribute(n).array].slice(0, 1e6)).length / k;
    const g = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(boxes.flatMap(b => [...b.getAttribute(n).array])), k));
    g.setIndex(boxes.flatMap((b, i) => [...b.index!.array].map(v => v + i * 24))); expect(at('position', 3)).toBe(72);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); markDies(mesh);
    const own = g.getAttribute('mirrorDie'), per = [0, 1, 2].map(i => new Set(Array.from({ length: 24 }, (_, k) => own.getX(i * 24 + k))));
    for (const s of per) expect(s.size).toBe(1);                                   // one die, one turn
    expect(new Set(per.map(s => [...s][0])).size).toBe(3); for (const s of per) expect(Math.abs([...s][0])).toBeLessThanOrEqual(1);
  });
});
