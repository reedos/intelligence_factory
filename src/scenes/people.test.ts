import { describe, it, expect } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { gltfLoader } from './gltf-loader.js';
const NAMES: Record<string, string[]> = {
  hall: ['HALL_WALK', 'HALL_WALK2', 'HALL_TABLET', 'HALL_TABLET2', 'HALL_LOOK', 'HALL_RACK', 'HALL_RACK2'],
  site: ['SITE_WALK', 'SITE_WALK2', 'SITE_STAND', 'SITE_STAND2'],
};
const load = async (where: string) => {
  const b = readFileSync(new URL(`../../public/models/people-${where}.glb`, import.meta.url));
  const g = await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  g.scene.updateMatrixWorld(true); return g.scene;
};
describe('the people of the hall and the campus', () => {
  for (const [where, names] of Object.entries(NAMES)) it(`${where}: every figure stands on the floor at life size, one mesh each`, async () => {
    const scene = await load(where);
    for (const name of names) {
      const meshes: THREE.Mesh[] = []; scene.getObjectByName(name)?.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      expect(meshes, name).toHaveLength(1);
      const { geometry } = meshes[0], box = new THREE.Box3().setFromObject(meshes[0]);
      expect(Math.abs(box.min.y), `${name} feet`).toBeLessThan(0.01);
      expect(box.max.y, `${name} height`).toBeGreaterThan(1.5); expect(box.max.y, `${name} height`).toBeLessThan(2.05);
      expect(geometry.attributes.color, `${name} colours`).toBeDefined(); expect(geometry.index!.count / 3, `${name} triangles`).toBeLessThan(10000);
    }
  });
});
