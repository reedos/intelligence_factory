import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { standingParts, footOutline, upright } from './campus-footprints.js';

const join = (...parts: THREE.BufferGeometry[]) => { const at: number[] = []; for (const p of parts) at.push(...(p.index ? p.toNonIndexed() : p).getAttribute('position').array); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); return g; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);

describe('where a thing meets the ground', () => {
  it('takes a geometry apart into its solids and says which are round', () => {
    const parts = standingParts(join(box(4, 2, 3, 0, 0, 0), new THREE.CylinderGeometry(1, 1, 3, 16).translate(10, 1.5, 0), new THREE.CylinderGeometry(.2, .2, 3, 6).translate(20, 1.5, 0), box(.4, 3, .4, 30, 0, 0), box(9, .1, 9, 40, 0, 0)));
    expect(parts.map((p: any) => [Math.round((p.rect[0] + p.rect[2]) / 2), p.round])).toEqual([[0, false], [10, true], [20, true], [30, false]]);   // the thin slab is ground
  });
  it('leaves out a frame on legs: it has no solid foot', () => {
    const legs = [[-2, -1], [2, -1], [-2, 1], [2, 1]].map(([x, z]) => new THREE.BoxGeometry(.1, 1, .1).translate(x, .5, z));
    const frame = join(...legs, new THREE.BoxGeometry(4.1, .1, 2.1).translate(0, 1.05, 0));
    expect(standingParts(frame).length).toBe(0);
  });
  it('gives overlapping rectangles one outline, with each corner marked as turning out or in', () => {
    const one = footOutline([{ x0: 0, z0: 0, x1: 10, z1: 4, h: 5 }]);
    expect(one.length).toBe(4); expect(one.every((r: any) => r.e0 === 1 && r.e1 === 1)).toBe(true);
    const L = footOutline([{ x0: 0, z0: 0, x1: 10, z1: 4, h: 5 }, { x0: 0, z0: 3, x1: 4, z1: 12, h: 2 }]);
    expect(L.length).toBe(6); expect(L.flatMap((r: any) => [r.e0, r.e1]).filter((e: number) => e === -1).length).toBe(2);
    const length = L.reduce((s: number, r: any) => s + Math.hypot(r.bx - r.ax, r.bz - r.az), 0); expect(length).toBeCloseTo(2 * (10 + 12), 6);
  });
  it('takes a thing that is turned and sized, and not one that leans', () => {
    expect(upright(new THREE.Matrix4().makeRotationY(1).scale(new THREE.Vector3(2, 3, 2)))).toMatchObject({ sx: 2, sy: 3 });
    expect(upright(new THREE.Matrix4().makeRotationX(.4))).toBeNull();
  });
});
