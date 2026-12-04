// The GB200/GB300 tray's cooling layer, seated on the chips with a lift (12/03/2026; research/unreal-carryback-2026-12-03.md,
// section 4). Reed chose seated plates for the Unreal build on 11/02/2026 ("the GPU cold plates are floating off the actual
// GPUs ... we should correct this. We can separate them when we explode the hardware") and on 12/03/2026 asked for the same
// on the site, with a control that lifts the cooling. This pins: each plate's copper face one interface layer above its
// package; the hoses' fittings over the plates and the hoses clear of the plates' lids; the layer as one group of its own
// that the lift control moves, with the coolant beads riding along; what a pick does. The authored model's own clearances
// (every triangle of the layer against the rest of the tray) are tools/blender/check-cooling-seat.py's.
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';

let tray: any, L: any, CL: any, MAT: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, any>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  [tray, L, CL] = await Promise.all([import('./tray.js'), import('./nvl-tray-layout.js'), import('./cooling-lift.js')]);
  ({ MAT } = await import('../kit.js'));
}, 30000);
afterAll(() => { vi.unstubAllGlobals(); });
const opts = (accel: string) => ({ quality: { mobile: false, shadows: false, reflections: false }, state: { mode: 'power' }, model: compute({ ...DEFAULT_SCENARIO, accel: accel as any }) });

// package tops in tray units, as tray.js draws them: GPU dies and HBM stacks, Grace's lid, the ConnectX chip on its mezzanine
const PACKAGE_TOP = { gpu: 0.122, cpu: 0.12, nic: 0.14 }, COPPER_HALF = 0.04, LID_TOP = 0.106;

describe('the cold plates sit on their packages', () => {
  it('each plate\'s copper face is one thermal-interface layer above its package', () => {
    expect(L.NVL_PLATE_TIM).toBeCloseTo(0.004, 6);
    for (const p of L.NVL_COLD_PLATES) expect(p.y - COPPER_HALF, `${p.kind} at ${p.x}`).toBeCloseTo(PACKAGE_TOP[p.kind as keyof typeof PACKAGE_TOP] + L.NVL_PLATE_TIM, 4);
  });
  it('a NIC\'s plate ends behind its DensiLink header', () => {
    const D = L.DENSILINK, headerRear = D.z - D.header.d / 2;
    for (const p of L.NVL_COLD_PLATES.filter((q: any) => q.kind === 'nic')) expect(p.z + p.d / 2).toBeLessThan(headerRear - 0.02);
  });
  it('the HBM stacks end at the dies\' height', () => {
    for (const accel of ['gb200', 'gb300']) {
      const b = tray.build(opts(accel)), v = new THREE.Vector3();
      b.scene.updateMatrixWorld(true);
      // everything drawn in the HBM material over a GPU package (the stacks; the Grace package and the LPDDR tops lie elsewhere)
      let top = -Infinity, n = 0;
      b.scene.traverse((o: any) => {
        if (!o.isMesh || o.material !== MAT.hbm) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (L.NVL_GPU.some(([gx, gz]: number[]) => Math.abs(v.x - gx) < 0.4 && Math.abs(v.z - gz) < 0.4)) { top = Math.max(top, v.y); n++; }
        }
      });
      expect(n, accel).toBeGreaterThan(0);
      expect(top, accel).toBeCloseTo(PACKAGE_TOP.gpu, 6);
    }
  });
});

describe('the hose loops at the seated plates', () => {
  it('pass over every plate, carry their fittings there and stay above the plates\' lids', () => {
    for (const bx of L.NVL_BOARD_X) {
      const { sup, ret, supFit, retFit } = L.nvlHose(bx);
      const over = (pt: number[]) => L.NVL_COLD_PLATES.find((p: any) => Math.abs(pt[0] - p.x) <= p.w / 2 && Math.abs(pt[2] - p.z) <= p.d / 2);
      const fitted = new Set<any>(), passed = new Set<any>();
      // the fittings stand over plates, but for the one on the supply's rise out of the block and the one on the return's
      // run back to it (as the hoses had them before they were seated)
      for (const i of supFit.slice(1)) { const p = over(sup[i]); expect(p, `supply fitting ${i} at ${sup[i]}`).toBeTruthy(); fitted.add(p); }
      for (const i of retFit.slice(0, -1)) { const p = over(ret[i]); expect(p, `return fitting ${i} at ${ret[i]}`).toBeTruthy(); fitted.add(p); }
      expect(over(sup[supFit[0]])).toBeUndefined(); expect(over(ret[retFit.at(-1)])).toBeUndefined();
      expect(fitted.size).toBe(4);                                    // outer NIC, outer GPU, Grace, inner NIC
      for (const pts of [sup, ret]) for (const pt of pts) {
        const p = over(pt); if (!p) continue;
        passed.add(p);
        // over a plate the hose clears that plate's lid and screws by more than its own radius
        expect(pt[1] - 0.034).toBeGreaterThan(p.y + LID_TOP + 0.011);
      }
      expect(passed.size).toBe(5);                                    // the board's two GPUs, Grace and two NICs
      // both ends are the manifold block's ports
      for (const end of [sup[0], ret.at(-1)]) { expect(end[1]).toBeCloseTo(L.NVL_FLOOR_Y + L.NVL_MANIFOLD.h, 6); expect(Math.abs(Math.abs(end[0]) - L.NVL_MANIFOLD.x)).toBeLessThan(L.NVL_MANIFOLD.w / 2); }
    }
  });
});

describe('the cooling layer lifts as one piece', () => {
  for (const accel of ['gb200', 'gb300']) it(`${accel}`, () => {
    const b = tray.build(opts(accel)), c = b.scene.userData.cooling;
    expect(c.layer.name).toBe('Cooling layer');
    expect(c.lift).toBe(L.NVL_PLATE_LIFT);
    // its own meshes: hose, fittings, the two bands; nothing else in the tray wears those materials
    const names = c.layer.children.map((m: any) => m.material.name).sort();
    expect(names).toEqual(['Cooling layer: fitting nickel', 'Cooling layer: return band', 'Cooling layer: stainless hose', 'Cooling layer: supply band']);
    b.scene.traverse((o: any) => { if (o.isMesh && !Array.isArray(o.material) && /^Cooling layer/.test(o.material.name)) expect(o.parent).toBe(c.layer); });
    // the beads in the two hose loops of each board ride along: a power pair and a heat pair per board
    expect(c.flows).toHaveLength(8);
    for (const f of c.flows) expect(['cool', 'warm']).toContain(f.cls);
    // seated to start; lift, step to the end, seat again
    const lift = b.cooling;
    expect(lift.lifted).toBe(false); expect(lift.height).toBe(0); expect(c.layer.position.y).toBe(0);
    expect(b.update(0, 0.016)).toBe(false);
    lift.set(true);
    let moving = 0; for (let i = 0; i < 200 && b.update(i * 0.016, 0.016) === true; i++) moving++;
    expect(moving).toBeGreaterThan(20); expect(moving).toBeLessThan(60);          // about 0.6 s of 16 ms frames
    expect(lift.height).toBeCloseTo(L.NVL_PLATE_LIFT, 6); expect(c.layer.position.y).toBeCloseTo(L.NVL_PLATE_LIFT, 6);
    for (const f of c.flows) expect(f.group.position.y).toBeCloseTo(L.NVL_PLATE_LIFT, 6);
    lift.set(false, { immediate: true });
    expect(c.layer.position.y).toBe(0);
    // a part under a plate lifts the layer; the plates' own part seats it; other parts leave it alone
    for (const id of ['gpu', 'grace', 'nic', 'gpuheat', 'cx']) { lift.set(false, { immediate: true }); lift.pick(id); expect(lift.lifted, id).toBe(true); }
    lift.pick('fans'); expect(lift.lifted).toBe(true);
    lift.pick('coldplates'); expect(lift.lifted).toBe(false);
    // the plates' pin rides the layer, and every part that lifts it is a part of the level
    expect(b.hotspots.coldplates.rides).toBe('cooling'); expect(b.heatHotspots.coldplates.rides).toBe('cooling');
    const ids = new Set([...Object.keys(b.hotspots), ...Object.keys(b.dataHotspots), ...Object.keys(b.heatHotspots)]);
    for (const id of [...lift.liftOnPick, ...lift.seatOnPick]) expect(ids.has(id), id).toBe(true);
  });
  it('the authored layer is driven in its own units', () => {
    const layer = { position: { y: 0 } }, scene = { userData: { cooling: { layer, flows: [], lift: 0.55, unit: 0.1 } } };
    const lift = CL.coolingLift(scene as any)!; lift.set(true, { immediate: true });
    expect(layer.position.y).toBeCloseTo(0.055, 9);
    expect(CL.coolingLift({ userData: {} } as any)).toBeNull();
  });
});

describe('Vera Rubin and the DGX H100 are seated too', () => {
  it('Vera Rubin: each row of plates sits one interface layer above its packages, and the rigid loop is one layer', async () => {
    const R = await import('./tray-rubin.js');
    const top = { gpu: 0.2175, cpu: 0.212, nic: 0.212, dpu: 0.212 }, COPPER = 0.0225;
    for (const p of R.RUBIN_COLD_PLATES) expect(p.y - COPPER, p.kind).toBeCloseTo(top[p.kind as keyof typeof top] + R.RUBIN_SEAT.tim, 4);
    // a row drops as one piece (its branches stay straight): one height per row
    for (const row of ['gpu', 'cpu', 'front']) expect(new Set(R.RUBIN_COLD_PLATES.filter((p: any) => p.row === row).map((p: any) => p.y)).size, row).toBe(1);
    const b = tray.build(opts('rubin')), c = b.scene.userData.cooling;
    expect(c.layer.name).toBe('Cooling layer'); expect(c.lift).toBe(R.RUBIN_SEAT.lift);
    expect(c.layer.children.length).toBeGreaterThanOrEqual(5);
    for (const m of c.layer.children) expect(m.material.name).toMatch(/^Cooling layer: /);
    expect(c.flows.length).toBeGreaterThan(20);                      // the rails', rows' and branches' schematic motion rides along
    b.cooling.pick('gpu'); expect(b.cooling.lifted).toBe(true);
    b.cooling.pick('manifold'); expect(b.cooling.lifted).toBe(false);
    const ids = new Set([...Object.keys(b.hotspots), ...Object.keys(b.dataHotspots), ...Object.keys(b.heatHotspots)]);
    for (const id of [...b.cooling.liftOnPick, ...b.cooling.seatOnPick]) expect(ids.has(id), id).toBe(true);
    for (const id of ['coldplates', 'manifold', 'qd']) expect((b.heatHotspots[id] ?? b.hotspots[id]).rides, id).toBe('cooling');
  });
  it('DGX H100: the front-right GPU heat sink is the layer, seated, and lifts on a pick of the GPU', () => {
    const b = tray.build(opts('h100')), c = b.scene.userData.cooling, box = new THREE.Box3().setFromObject(c.layer);
    expect(c.layer.children.map((m: any) => m.material.name).sort()).toEqual(['Cooling layer: sink copper', 'Cooling layer: sink fins', 'Cooling layer: sink screw', 'Cooling layer: sink shroud']);
    expect(c.lift).toBe(1);
    // one sink: about 0.96 wide and 1.7 deep, its copper base one interface layer (0.004) above the package plane
    expect(box.max.x - box.min.x).toBeLessThan(1.2); expect(box.max.z - box.min.z).toBeLessThan(1.9);
    const v = new THREE.Vector3(); let pkgTop = -Infinity;
    b.scene.updateMatrixWorld(true);
    b.scene.traverse((o: any) => {
      if (!o.isMesh || o.parent === c.layer || o.material !== MAT.hbm) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (v.x > box.min.x && v.x < box.max.x && v.z > box.min.z && v.z < box.max.z) pkgTop = Math.max(pkgTop, v.y); }
    });
    expect(box.min.y - pkgTop).toBeCloseTo(0.004, 4);
    b.cooling.pick('gpu'); expect(b.cooling.lifted).toBe(true);
    b.cooling.pick('heatsinks'); expect(b.cooling.lifted).toBe(false);
  });
});
