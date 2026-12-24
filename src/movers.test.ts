import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
let movers: any;
beforeAll(async () => {
  const noop = () => undefined;
  const grad = { addColorStop: noop };
  const ctx = new Proxy({ createLinearGradient: () => grad, createRadialGradient: () => grad, createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  movers = (await import('./fx.js')).movers;
});
afterAll(() => vi.unstubAllGlobals());

describe('what moves along a path', () => {
  it('stays in the picture for a camera beside it, wherever it has got to', () => {
    const mat = new THREE.MeshStandardMaterial(), path = [[0, 0, 0], [60, 0, 0], [60, 0, 40]];
    const one = movers((B: any) => B.add(new THREE.BoxGeometry(.6, 1.8, .6), mat, 0, .9, 0), [path], { speed: 5, perPath: 1 });
    const mesh = one.group.children[0] as THREE.InstancedMesh, at = new THREE.Matrix4(), p = new THREE.Vector3(), seen = new THREE.Frustum();
    // as three.js asks for its first frame, which is when it used to settle the bounds for good
    const camera = new THREE.PerspectiveCamera(35, 16 / 9, .1, 200);
    for (let t = 0; t <= 20; t += .5) {
      one.update(t); mesh.getMatrixAt(0, at); p.setFromMatrixPosition(at);
      camera.position.set(p.x + 5, 1.7, p.z); camera.lookAt(p.x, 1, p.z); camera.updateMatrixWorld(true);
      seen.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      expect(seen.intersectsObject(mesh), `at ${t} s`).toBe(true);
      expect(mesh.boundingSphere!.radius).toBeLessThan(2.5);                 // and no wider than it is, so it is left out when it is out of view
    }
  });
});
