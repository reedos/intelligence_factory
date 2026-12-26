import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
// @ts-ignore: plain JavaScript modules
import { dropCurve, rideFlows, lineThrough, XRAY } from './closed-flows.js';

describe('flows in closed hardware', () => {
  // the GPU package's stack as chip.js gives it: each layer's seat (the top of the layer below) and underside
  const stack = [{ seat: 0.168, under: 0.975, drop: 0.807 }, { seat: 1.235, under: 2.019, drop: 1.591 }, { seat: 2.081, under: 2.25, drop: 1.76 }, { seat: 2.378, under: 3.16, drop: 2.542 }];
  const drop = dropCurve(stack.flatMap((s, k) => [[s.seat, k ? stack[k - 1].drop : 0], [s.under, s.drop]]));

  it('drops a point with its layer and closes each gap to nothing', () => {
    expect(drop(-1)).toBe(0);
    expect(drop(1.1)).toBeCloseTo(0.807);          // inside the substrate
    expect(drop(3.3)).toBeCloseTo(2.542);          // on the dies
    for (const s of stack) expect(s.under - drop(s.under)).toBeCloseTo(s.seat - drop(s.seat));   // a gap's two faces meet
  });

  it('never folds a route back on itself', () => {
    let last = -Infinity;
    for (let y = -1.5; y <= 5; y += 0.01) { const closed = y - drop(y); expect(closed).toBeGreaterThanOrEqual(last - 1e-9); last = closed; }
  });

  it('warps only while the hardware is shut, and tells the route to redraw', () => {
    let redraws = 0;
    const route: any = { rewarp() { redraws++; } }, set = rideFlows([route], drop), p = new THREE.Vector3(0, 3.2, 0);
    expect(route.warp).toBeUndefined();
    set(0.5); route.warp(p); expect(p.y).toBeCloseTo(3.2 - 2.542 / 2);
    set(1); p.set(0, 3.2, 0); route.warp(p); expect(p.y).toBeCloseTo(0.658);
    set(0); expect(route.warp).toBeNull();
    set(0); expect(redraws).toBe(3);                // an unchanged pose costs nothing
  });

  it('shows hidden routes at the strength the Unreal build uses', () => { expect(XRAY).toBe(0.35); });

  it('draws the power of a shut housing as one line that rides down with it', () => {
    const built: any = { scene: new THREE.Scene(), flows: [{ acc: 0 }] };
    const set = lineThrough(built, [{ points: [[0, 1, 0], [0, 1, 2], [1, 1, 2]], color: [[1, 0, 0], [1, 0, 0], [0, 0, 1]] }], { drop: () => .5, through: { top: 1, rect: [-1, -1, 1, Infinity] } });
    const at = set.mesh.geometry.getAttribute('position'), color = set.mesh.geometry.getAttribute('color'), last = at.count - 1;
    set(1); expect(set.mesh.visible).toBe(true); expect([at.getX(last), at.getY(last), at.getZ(last)]).toEqual([1, .5, 2]);
    expect(color.getX(last)).toBeCloseTo(0); expect(color.getZ(last)).toBeCloseTo(1);
    expect(set.mesh.material.fragmentShader).not.toContain('Infinity');   // an open side is left out of the shader
    set(0); expect(set.mesh.visible).toBe(false);
  });
});
