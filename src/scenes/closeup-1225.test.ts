// Close-up review of 12/25/2026, the compute tray and the GPU package: what its fixes promise.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { roundBall, roundNearest } from './solder-near.js';
import { mirroredInLens } from './compute-art-direction.js';
import { powerGlowLayer } from '../power-glow.js';
import { reflectNearby } from './near-reflections.js';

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
});
