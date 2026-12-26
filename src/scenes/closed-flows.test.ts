import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
// @ts-ignore: plain JavaScript modules
import { attachFlowRibbons } from '../flow-ribbons.js';
// @ts-ignore: plain JavaScript modules
import { dropCurve, rideFlows, lineThrough, xrayFlows, XRAY } from './closed-flows.js';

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

  it('shows the routes of an open tray through its top and rear only, and lets the level narrow both', () => {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 4, 3), new THREE.MeshBasicMaterial(), 2), group = new THREE.Group(); group.add(mesh);
    const built: any = { flows: [{ mesh, group }] };
    const set: any = xrayFlows(built, { floor: 0, sight: { box: [-2, 0, -4, 2, .4, 4], rear: [-.2, .2], top: { flows: [-2, 2] } } } as any), twin = group.children[1] as any;
    set(1); expect(twin.visible).toBe(true); expect(set.doors.get('flows').value.toArray()).toEqual([-2, 2, -.2, .2]);
    const shader: any = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() { }' }; twin.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('if (!sightTop && !sightRear) discard;'); expect(shader.uniforms.uSightDoor).toBe(set.doors.get('flows'));
    set.floor(.17); expect(twin.material.clippingPlanes[0].constant).toBeCloseTo(-.17);
    set(0); expect(twin.visible).toBe(false);
  });

  it('shows only the share of a layer the level picks, and draws a route marked for it nowhere else', () => {
    const route = (more: any) => {
      const path = new THREE.CurvePath<THREE.Vector3>(), group = new THREE.Group(), mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 4, 3), new THREE.MeshBasicMaterial(), 4);
      path.add(new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(1, 0, 0))); group.add(mesh);
      return { path, group, mesh, len: 1, count: 4, base: { color: new THREE.Color('#0af'), opacity: 1 }, acc: 0, phase: 0, gain: 1, bright: 1, ...more };
    };
    const board = route({}), plain = route({ onlyThrough: true, ribbonAlpha: 0 }); plain.mesh.material.visible = false;
    const built: any = { scene: new THREE.Scene(), flows: [board, plain] }; for (const f of built.flows) built.scene.add(f.group);
    attachFlowRibbons(built); const set: any = xrayFlows(built, { share: { flows: (f: any) => f.onlyThrough ? 1 : 0 } } as any); set(1); built.update();
    const lines = built.flowRibbons.batches[0].group.children, alpha = (l: any) => [...l.geometry.getAttribute('instanceFlowAlpha').array].map((v: number) => v > 0);
    expect(lines).toHaveLength(4);
    expect(alpha(lines[0])).toEqual([true, false]); expect(alpha(lines[2])).toEqual([false, true]);
    expect(lines[2].geometry.getAttribute('instanceStart')).toBe(lines[0].geometry.getAttribute('instanceStart'));   // the route data is shared
    expect(board.group.children[1].visible).toBe(false); expect(plain.group.children[1].visible).toBe(true); expect((plain.group.children[1] as any).material.visible).toBe(true);
  });

  it('draws a layer under a metal lid as plain lines, and a layer of no strength not at all', () => {
    const route = () => {
      const path = new THREE.CurvePath<THREE.Vector3>(), group = new THREE.Group(), mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 4, 3), new THREE.MeshBasicMaterial(), 4);
      path.add(new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(1, 0, 0))); group.add(mesh);
      return { path, group, mesh, len: 1, count: 4, base: { color: new THREE.Color('#0af'), opacity: 1 }, acc: 0, phase: 0, gain: 1, bright: 1 };
    };
    const power = route(), data = route(), built: any = { scene: new THREE.Scene(), flows: [power], dataFlows: [data] }; for (const f of [power, data]) built.scene.add(f.group);
    let under = 1;
    attachFlowRibbons(built); const set: any = xrayFlows(built, { floor: 0, layers: { flows: 0 }, plain: { dataFlows: () => under } } as any); set(1); set.floor(.6, 'dataFlows');
    const twins = (key: string) => built.flowRibbons.batches.find((b: any) => b.key === key).group.children.filter((l: any) => /closed hardware/.test(l.name)), show = (key: string) => twins(key).map((l: any) => [l.material.dashed, l.visible]);
    expect(show('flows').every(([, on]: any) => !on)).toBe(true); expect(power.group.children[1].visible).toBe(false);          // or it would be a black line
    for (const [dashed, on] of show('dataFlows')) expect(on).toBe(!dashed);
    expect(data.group.children[1].visible).toBe(false);
    expect(twins('dataFlows')[0].material.clippingPlanes[0].constant).toBe(-.6);
    under = 0; set.sync(); expect(show('dataFlows').every(([, on]: any) => on)).toBe(true); expect(data.group.children[1].visible).toBe(true);
  });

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
