// The GB200/GB300 tray's cooling layer, seated on the chips with a lift (12/03/2026; research/unreal-carryback-2026-12-03.md,
// section 4). Reed chose seated plates for the Unreal build on 11/02/2026 ("the GPU cold plates are floating off the actual
// GPUs ... we should correct this. We can separate them when we explode the hardware") and on 12/03/2026 asked for the same
// on the site, with a control that lifts the cooling. This pins: each plate's copper face one interface layer above its
// package; the hoses over the plates and clear of their lids and of the cables; the layer as one group of its own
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

describe('the hoses at the seated plates (NVIDIA\'s top view, 12/26/2026)', () => {
  const along = (C: any, pts: number[][], n = 400) => { const l = C.hoseLine(pts); return Array.from({ length: n + 1 }, (_, i) => l.at(i / n * l.length).p); };
  it('each board\'s water passes over its two GPUs and its Grace, and the drawn hoses stay above the plates\' lids', async () => {
    const C = await import('./nvl-cooling-parts.js'), M = L.NVL_MANIFOLD;
    for (const bx of L.NVL_BOARD_X) {
      const { sup, ret, hoseSup, hoseRet, cross, crossKind } = L.nvlHose(bx), s = Math.sign(bx);
      const over = (p: any) => L.NVL_COLD_PLATES.find((q: any) => Math.abs(p.x - q.x) <= q.w / 2 && Math.abs(p.z - q.z) <= q.d / 2);
      // the beads' course under the covers, on the board it serves; the drawn hoses go on over or between that board's NICs
      const passed = new Set<any>(); for (const pts of [sup, ret]) for (const p of along(C, pts)) { const q = over(p); if (q) { passed.add(q); expect(Math.sign(q.x)).toBe(s); } }
      const kinds = [...passed].map((q: any) => q.kind); expect(kinds.filter(k => k === 'gpu')).toHaveLength(2); expect(kinds.filter(k => k === 'cpu')).toHaveLength(1);
      // the drawn hose, where it crosses a plate, clears that plate's lid and screws by more than its own radius: over the NICs
      // it stands free, over Grace and the GPUs it lies on the copper base between the covers
      for (const pts of [hoseSup, hoseRet]) for (const p of along(C, pts)) { const q = over(p); if (q?.kind === 'nic') expect(p.y - L.NVL_HOSE_R, `over the NIC at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBeGreaterThan(q.y + LID_TOP); }
      // the drawn hose is part of the beads' course, so a bead never leaves it
      for (const [part, whole] of [[hoseSup, sup], [hoseRet, ret]]) expect(JSON.stringify(whole)).toContain(JSON.stringify(part).slice(1, -1));
      // one end in a coupler on this side's block, the other on the cross pipe that reaches across to the far block
      const coupler = s > 0 ? hoseRet.at(-1)! : hoseSup[0], onCross = s > 0 ? hoseSup[0] : hoseRet.at(-1)!;
      expect(coupler).toEqual([s * M.coupler.collar[0], M.coupler.y, M.coupler.z[0]]);
      expect(crossKind).toBe(s > 0 ? 'cool' : 'warm');
      const far = s > 0 ? cross[0] : cross.at(-1)!, near = s > 0 ? cross.at(-1)! : cross[0];
      expect(near).toEqual(onCross); expect(far).toEqual([-s * M.coupler.collar[0], M.coupler.y, M.coupler.z[1]]);
      // the cross pipe runs on the floor, under the cables
      expect(M.cross.y - M.cross.r).toBeGreaterThan(L.NVL_FLOOR_Y - 1e-9);
    }
  });
  it('no two hoses run into each other, and none into a NIC, drive or host cable', async () => {
    const C = await import('./nvl-cooling-parts.js');
    const hoses = L.NVL_BOARD_X.flatMap((bx: number) => { const h = L.nvlHose(bx); return [h.hoseSup, h.hoseRet]; }).map((p: number[][]) => along(C, p, 300));
    const gap = (a: any[], b: any[]) => Math.min(...a.map(p => Math.min(...b.map((q: any) => p.distanceTo(q)))));
    for (let i = 0; i < hoses.length; i++) for (let j = 0; j < i; j++) expect(gap(hoses[i], hoses[j]), `hoses ${j} and ${i}`).toBeGreaterThan(2 * L.NVL_HOSE_R);
    for (const accel of ['gb200', 'gb300']) {
      const K = L.NVL_FRONT[accel].cables, cables = [...K.densilink, ...K.drive, ...K.host.flatMap((c: any) => [{ kind: c.kind, r: c.r, poly: c.trunk }, ...c.legs.map((poly: number[][]) => ({ kind: c.kind, r: c.legR, poly }))])];
      expect(cables.length).toBeGreaterThan(8);
      for (const c of cables) for (const [i, h] of hoses.entries()) expect(gap(h, along(C, c.poly, 300)), `${accel}: hose ${i} and a ${c.kind} cable`).toBeGreaterThan(L.NVL_HOSE_R + c.r - 0.012);
    }
  }, 60000);
});

describe('the fittings on the manifold (nvl-cooling-parts.js)', () => {
  it('two couplers with a yellow collar reach in from each block to the hoses\' ends, and each wall pipe ends inside its block', async () => {
    const C = await import('./nvl-cooling-parts.js'), parts = C.nvlCoolingParts(), M = L.NVL_MANIFOLD, K = M.coupler;
    const box = (g: any) => { g.computeBoundingBox(); return g.boundingBox; };
    const f = box(parts.fitting), c = box(parts.collar);
    expect(f.max.x).toBeCloseTo(M.x - M.w / 2, 6); expect(f.min.x).toBeCloseTo(-(M.x - M.w / 2), 6);       // out of the block's inner face
    expect(c.max.x).toBeLessThanOrEqual(K.collar[1] + 1e-6); expect(c.min.z).toBeCloseTo(Math.min(...K.z) - C.PLUMB.coupler.collar, 3); expect(c.max.z).toBeCloseTo(Math.max(...K.z) + C.PLUMB.coupler.collar, 3);
    expect(Math.abs(K.z[0] - K.z[1])).toBeGreaterThan(2 * C.PLUMB.coupler.ring);                                // side by side, not touching
    for (const z of K.z) expect(Math.abs(z - M.z) + C.PLUMB.coupler.ring).toBeLessThanOrEqual(M.d / 2 + 1e-9);   // both on the block
    for (const s of [-1, 1]) { const pts = L.nvlWallTube(s), e = s < 0 ? pts.at(-1) : pts[0]; expect(Math.abs(Math.abs(e[0]) - M.x)).toBeLessThan(M.w / 2 - C.PLUMB.wall + 0.001); expect(Math.abs(e[2] - M.z)).toBeLessThan(M.d / 2); expect(e[1] - C.PLUMB.wall).toBeGreaterThan(L.NVL_FLOOR_Y); expect(e[1] + C.PLUMB.wall).toBeLessThan(L.NVL_FLOOR_Y + M.h); }
  });
});

describe('the cooling layer lifts as one piece', () => {
  for (const accel of ['gb200', 'gb300']) it(`${accel}`, () => {
    const b = tray.build(opts(accel)), c = b.scene.userData.cooling;
    expect(c.layer.name).toBe('Cooling layer');
    expect(c.lift).toBe(L.NVL_PLATE_LIFT);
    // its own mesh, the gray hoses; nothing else in the tray wears that material (couplers, collars and pipes stay in the tray)
    const names = c.layer.children.map((m: any) => m.material.name).sort();
    expect(names).toEqual(['Cooling layer: gray hose']);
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
    for (const id of ['gpu', 'grace', 'nic', 'gpuheat', 'cx']) expect(lift.liftOnPick).toContain(id);
    for (const id of lift.liftOnPick) { lift.set(false, { immediate: true }); lift.pick(id); expect(lift.lifted, id).toBe(true); }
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
  it('Vera Rubin: every cover rests on its packages, and cooling, hoses and couplings are one layer', async () => {
    const R = await import('./tray-rubin.js');
    // a row drops as one piece: one height per kind of plate
    for (const kind of ['gpu', 'cpu', 'nic', 'dpu']) expect(new Set(R.RUBIN_COLD_PLATES.filter((p: any) => p.kind === kind).map((p: any) => p.y)).size, kind).toBe(1);
    // the shared model, part by part: the lowest face over each package stands an interface layer over it, no more than 1 mm
    // @ts-ignore vite ?raw import
    const parts = JSON.parse((await import('../../tools/blender/kits/rubin-tray/kit-web.json?raw')).default).parts;
    const over = (a: any, b: any) => [0, 2].every(k => a.bounds_m.lo[k] < b.bounds_m.hi[k] && a.bounds_m.hi[k] > b.bounds_m.lo[k]);
    const cold = parts.filter((p: any) => /^(GPU covers|Vera cover|.* bay plate) ?\d?$/.test(p.name)), packages = parts.filter((p: any) => p.group === 'packages' && /^(Rubin GPU|Vera CPU|ConnectX-9|BlueField-4)/.test(p.name));
    expect(packages).toHaveLength(15);
    for (const p of packages) {
      const gap = Math.min(...cold.filter((c: any) => over(c, p)).map((c: any) => c.bounds_m.lo[1])) - p.bounds_m.hi[1];
      expect(gap, p.name).toBeGreaterThan(0); expect(gap, p.name).toBeLessThan(.001);
    }
    const b = tray.build(opts('rubin')), c = b.scene.userData.cooling;
    expect(c.layer.name).toBe('Cooling layer'); expect(c.lift).toBe(R.RUBIN_LIFT);
    expect(c.layer.children.length).toBeGreaterThanOrEqual(1);
    for (const m of c.layer.children) expect(m.material.name).toMatch(/^Cooling layer: /);
    expect(c.flows.length).toBeGreaterThan(12);                      // the coolant in the hoses rides along
    for (const f of c.flows) expect(['cool', 'warm', 'hot']).toContain(f.cls);
    b.cooling.pick('gpu'); expect(b.cooling.lifted).toBe(true);
    b.cooling.pick('manifold'); expect(b.cooling.lifted).toBe(false);
    const ids = new Set([...Object.keys(b.hotspots), ...Object.keys(b.dataHotspots), ...Object.keys(b.heatHotspots)]);
    for (const id of [...b.cooling.liftOnPick, ...b.cooling.seatOnPick]) expect(ids.has(id), id).toBe(true);
    for (const id of ['coldplates', 'manifold', 'qd']) expect((b.heatHotspots[id] ?? b.hotspots[id]).rides, id).toBe('cooling');
  });
  it('Vera Rubin: the busbar and rear connector covers lift on their own for the two parts under them', () => {
    const cooling: any = { layer: { position: { y: 0 } }, covers: { layer: { position: { y: 0 } } }, flows: [], lift: .8 };
    const lift = CL.coolingLift({ userData: { cooling } } as any, { liftOnPick: ['gpu'], seatOnPick: ['qd'], coversOnly: ['clip'] })!;
    const settle = () => { while (lift.step(.016)); };
    lift.pick('gpu'); settle(); expect(cooling.covers.layer.position.y).toBeCloseTo(cooling.layer.position.y, 6);
    lift.pick('clip'); settle(); expect(cooling.layer.position.y).toBeCloseTo(0, 6); expect(cooling.covers.layer.position.y).toBeGreaterThan(.5);
    lift.pick('qd'); settle(); expect(cooling.covers.layer.position.y).toBeCloseTo(0, 6);
    // Overview, Escape and another layer leave the part: its covers come down again, and the cooling stays as the button says
    lift.pick('clip'); settle(); expect(lift.covers).toBe(1);
    lift.clear(); settle(); expect(lift.covers).toBe(0); expect(cooling.covers.layer.position.y).toBeCloseTo(0, 6);
    lift.set(true); lift.clear(); settle(); expect(lift.lifted).toBe(true); expect(cooling.layer.position.y).toBeCloseTo(.8, 6);
    // Hiding removes both the cooling layer and the covers completely, drops any lift, stays hidden for parts under them,
    // and unhides & seats when the cooling's own part is picked or when lifted explicitly.
    lift.setHidden(true);
    expect(lift.hidden).toBe(true); expect(lift.lifted).toBe(false); expect(lift.height).toBe(0);
    expect(cooling.layer.visible).toBe(false); expect(cooling.covers.layer.visible).toBe(false);
    lift.pick('gpu'); expect(lift.hidden).toBe(true); expect(cooling.layer.visible).toBe(false);
    lift.pick('clip'); expect(lift.hidden).toBe(true); expect(cooling.covers.layer.visible).toBe(false);
    lift.pick('qd'); expect(lift.hidden).toBe(false); expect(lift.lifted).toBe(false);
    expect(cooling.layer.visible).toBe(true); expect(cooling.covers.layer.visible).toBe(true);
    lift.setHidden(true); lift.set(true, { immediate: true });
    expect(lift.hidden).toBe(false); expect(lift.lifted).toBe(true); expect(cooling.layer.visible).toBe(true);
  });
  it('Vera Rubin: the closed tray draws its power plainly, and its coolant ends at a coupler', () => {
    const b = tray.build(opts('rubin')), ends = (f: any) => [f.path.getPoint(0), f.path.getPoint(1)];
    const shut = b.flows.filter((f: any) => f.onlyThrough), run = shut.find((f: any) => ends(f)[0].z < -4.2)!;
    expect(shut.length).toBeLessThan(12); expect(ends(run)[1].z).toBeGreaterThan(.9);
    for (const f of shut) {
      expect(f.mesh.material.visible).toBe(false); expect(f.ribbonAlpha).toBe(0);           // never drawn in the open
      for (const [n, c] of f.path.curves.entries()) if (f !== run) { const a = c.getPoint(0), z = c.getPoint(1); expect([Math.abs(a.x - z.x), Math.abs(a.y - z.y), Math.abs(a.z - z.z)].filter(v => v > 1e-6), `${f.routeId} ${n}`).toHaveLength(1); }   // straight along the tray or across it
      if (f !== run) expect(ends(f)[0].x === 0 || shut.some((g: any) => g !== f && ends(g)[1].distanceTo(ends(f)[0]) < 1e-6)).toBe(true);   // from the busbar, or on from a branch of it
    }
    const at = (id: string) => ends(b.flows.find((f: any) => f.hose && f.routeId === id)), supply = at('manifold supply')[1], back = at('manifold return')[0];
    expect(supply.z).toBeLessThan(-.91); expect(supply.z).toBeGreaterThan(-1.2); expect(back.z).toBeGreaterThan(.54); expect(back.z).toBeLessThan(.77);   // the manifold's quick couplers stand there
  });
  it('Vera Rubin: with the cooling lifted the overview looks in between the two layers', () => {
    const b = tray.build(opts('rubin')), c = b.camera, up = (v: any) => (v.pos[1] - v.target[1]) / Math.hypot(...v.pos.map((p: number, i: number) => p - v.target[i]));
    for (const [seated, lifted] of [[c, c.lifted], [c.portrait, c.lifted.portrait]]) expect(up(lifted)).toBeLessThan(up(seated) - .15);
    // the camera's line to the middle of the board passes under the raised plates' near edge, so they do not hide it
    const [x, y, z] = c.lifted.pos, at = 2.2 / x; expect(y * at).toBeLessThan(b.scene.userData.cooling.lift); expect(z).toBeGreaterThan(0);
  });
  for (const accel of ['gb200', 'gb300']) it(`${accel}: with the cooling lifted the overview looks in between the two layers, and the covers clear the boards`, () => {
    const b = tray.build(opts(accel)), c = b.camera, up = (v: any) => (v.pos[1] - v.target[1]) / Math.hypot(...v.pos.map((p: number, i: number) => p - v.target[i]));
    expect(up(c.lifted)).toBeLessThan(up(c)); expect(up(c.lifted.portrait)).toBeLessThan(up(c));
    expect(c.lifted.pos[2]).toBeGreaterThan(0); expect(b.scene.userData.cooling.lift).toBeGreaterThanOrEqual(1.5);
  });
  it('DGX H100: the front-right GPU heat sink is the layer, seated, and lifts on a pick of the GPU', () => {
    const b = tray.build(opts('h100')), c = b.scene.userData.cooling, box = new THREE.Box3().setFromObject(c.layer);
    // the plain stand-in of the shipped layer (tools/blender/dgx-h100-kit.py IFX_COOLING_LAYER: fins, copper base, champagne cover, screws)
    expect(c.layer.children.map((m: any) => m.material.name)).toEqual(['Cooling layer: sink']);
    expect(c.lift).toBe(1);
    // one sink: about 0.8 wide and 1.5 deep, its copper base one interface layer (0.004) above the package plane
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
