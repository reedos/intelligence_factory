import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { standingParts, footOutline, reachGround, upright } from './campus-footprints.js';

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
  it('follows a building round its rounded corners', () => {
    const s = new THREE.Shape(), [w, d, c] = [10, 20, 4]; s.moveTo(-w + c, -d); s.lineTo(w - c, -d); s.absarc(w - c, -d + c, c, -Math.PI / 2, 0, false); s.lineTo(w, d - c); s.absarc(w - c, d - c, c, 0, Math.PI / 2, false); s.lineTo(-w + c, d); s.absarc(-w + c, d - c, c, Math.PI / 2, Math.PI, false); s.lineTo(-w, -d + c); s.absarc(-w + c, -d + c, c, Math.PI, 1.5 * Math.PI, false);
    const [p] = standingParts(new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2)) as any[]; expect(p.corner).toBeCloseTo(c, 1);
    const [x0, z0, x1, z1] = p.rect, runs = footOutline([{ x0, z0, x1, z1, h: 3, corner: p.corner }]) as any[]; expect(runs.length).toBe(4 + 4 * 8);
    const length = runs.reduce((t, r) => t + Math.hypot(r.bx - r.ax, r.bz - r.az), 0); expect(length).toBeCloseTo(4 * (w + d) - 8 * c + 2 * Math.PI * c, 0);
    for (const r of runs) { expect(Math.hypot(r.nx, r.nz)).toBeCloseTo(1, 6); expect(r.nx * (r.ax + r.bx) + r.nz * (r.az + r.bz), 'looks out').toBeGreaterThan(0); expect(Math.min(r.e0, r.e1)).toBeGreaterThan(0); expect(Math.max(r.e0, r.e1)).toBeLessThan(.11); }
    expect((standingParts(box(6, 3, 6, 0, 0, 0)) as any[])[0].corner).toBe(0);
  });
  it('brings a part that ends a little over the ground down to it, and no other', () => {
    const g = join(box(.3, 4, .3, 0, .2, 0), box(5, 1, 5, 20, 2, 0), box(1, 1, 1, 40, 0, 0)), at = (x: number) => { let lo = 9, hi = -9; const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - x) < 4) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); } return [lo, hi]; };
    expect(reachGround(g)).toBe(1); expect(at(0)[0]).toBeCloseTo(.05); expect(at(0)[1]).toBeCloseTo(4.2); expect(at(20)[0]).toBeCloseTo(2); expect(at(40)[0]).toBeCloseTo(0);
  });
  it('takes a thing that is turned and sized, and not one that leans', () => {
    expect(upright(new THREE.Matrix4().makeRotationY(1).scale(new THREE.Vector3(2, 3, 2)))).toMatchObject({ sx: 2, sy: 3 });
    expect(upright(new THREE.Matrix4().makeRotationX(.4))).toBeNull();
  });
});
