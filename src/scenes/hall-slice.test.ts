// What the data-hall level draws against what its cards say (10/03/2026 drift audit, items 9 and 17). The level draws one
// fixed, representative hall (192 racks, 9 UPS cabinets, 24 coolant units) whatever the scenario; no model count is tied to
// it. So the text must never put a model number over "here": the cards say "across the campus" or "per hall, N halls", and the
// level says what is shown. These tests build the hall, count what it drew, and read the cards' strings.
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { compute, DEFAULT_SCENARIO, ACCELERATORS } from '../model/engine';
import { content } from '../data.js';
import { story } from '../app/journeys.js';

let hall: any, S: any, cpo: any, side: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  [hall, S, cpo, side] = await Promise.all([import('./hall.js'), import('./hall-slice.js'), import('./cpo-switch.js'), import('./side-geometry.js')]);
}, 60000);
afterAll(() => { vi.unstubAllGlobals(); });

const opts = (scenario: any = {}) => ({ quality: { mobile: true, shadows: false, reflections: false }, state: { mode: 'power' }, model: compute({ ...DEFAULT_SCENARIO, ...scenario }) });

describe('the hall draws the slice hall-slice.js says it does, in every scenario', () => {
  for (const scenario of [{}, { accel: 'h100', cooling: 'air' }, { accel: 'rubin', power: 'dc800' }, { meterMW: 1000 }] as any[]) it(`${scenario.accel ?? 'gb200'}${scenario.power ? ' ' + scenario.power : ''}${scenario.meterMW ? ' ' + scenario.meterMW + ' MW' : ''}`, () => {
    const model = compute({ ...DEFAULT_SCENARIO, ...scenario }), h100 = model.accel.id === 'h100';
    const d = hall.build(opts(scenario)).scene.userData.hallSlice, H = S.hallSliceFor(model.accel);
    // NVL72: 192 racks, a coolant unit per group of eight; DGX H100 (10/31/2026): 144 racks in 800 mm cabinets, three groups a
    // row, an in-row cooler per pair of racks plus a spare at each row's end
    expect(H).toBe(h100 ? S.H100_SLICE : S.HALL_SLICE);
    expect(d.racks).toBe(H.racks); expect(d.racks).toBe(h100 ? 144 : 192);
    expect(d.cdus).toBe(H.cdus); expect(d.cdus).toBe(h100 ? 78 : 24);
    // the power room: twelve power blocks, the A side (10/30/2026 hardware audit): 24 UPS modules (or SSTs), 48 switchgear
    // sections, 96 battery cabinets and 12 unit substations for ≈25 MW of racks; a busway run a side over every group
    expect(d.ups).toBe(H.ups); expect(d.ups).toBe(24);
    expect(d.rows).toBe(H.rows); expect(d.switchgear).toBe(H.switchgear); expect(d.switchgear).toBe(48);
    expect(d.unitSubs).toBe(H.unitSubs); expect(d.unitSubs).toBe(12);
    expect(d.batteries).toBe(H.batteries);
    if (h100) expect(d.blocks * H.racksPerBlock).toBeGreaterThanOrEqual(H.racks); else expect(d.blocks * H.racksPerBlock).toBe(H.racks);
    expect(d.busRuns).toBe(H.busRuns); expect(d.busRuns).toBe(h100 ? 36 : 48);
    expect(d.whipsPerRack).toBe(2 * H.whipsPerSide(compute({ ...DEFAULT_SCENARIO, ...scenario }).accel));
  }, 60000);
});

describe('the DGX H100 hall: 800 mm cabinets and in-row coolers that carry the load (10/31/2026, hall audit H23)', () => {
  const model = compute({ ...DEFAULT_SCENARIO, accel: 'h100', cooling: 'air' } as any);
  it('every row is three groups of eight 0.8 x 1.2 m racks with a 0.6 m cooler ahead of each pair and one at the end', async () => {
    const G = await import('./dgx-h100-layout.js'), b = hall.build(opts({ accel: 'h100', cooling: 'air' })), d = b.scene.userData.hallSlice, P = b.scene.userData.hallPlan;
    expect([d.rackWidth, d.rackDepth]).toEqual([G.DGX_RACK.cabinet.W, G.DGX_RACK.cabinet.D]);   // the rack level's cabinet
    expect(d.coolersPerRow).toBe(13);
    // the row ends clear of the leaf rack and the fan wall's face (x 23.36): one fewer group than the NVL72 rows
    expect(P.rowX1 + 0.75).toBeLessThan(23.36 - 1.5);
    // aisles: NVIDIA's guide asks a cold aisle of at least 48 in (1.22 m); the hot aisles keep at least 1 m
    const z = P.rows.map((r: any) => r.z);
    for (let i = 0; i < z.length - 1; i++) expect(Math.abs(z[i + 1] - z[i]) - P.rackDepth).toBeGreaterThan(i % 2 ? 1.22 : 1.0);
  }, 60000);
  it('the in-row coolers cover the racks: N+1 a row at the model\'s rack power, and an aisle\'s 26 cover NVIDIA\'s 40.8 kW racks', () => {
    const H = S.H100_SLICE, racksPerRow = H.groups * H.racksPerGroup, perRow = H.coolersPerRow;
    expect(H.coolerKW).toBe(79.4);                                                       // Delta RowCool CW-95 at 12 °C water (delta-rowcool-cw)
    expect((perRow - 1) * H.coolerKW).toBeGreaterThanOrEqual(racksPerRow * model.rack.kw);   // twelve carry the row
    expect((perRow - 2) * H.coolerKW).toBeLessThan(racksPerRow * model.rack.kw);             // so the thirteenth is the spare
    expect(2 * perRow * H.coolerKW).toBeGreaterThanOrEqual(2 * racksPerRow * 40.8);           // a contained aisle at NVIDIA's maximum
    // the card quotes the unit and the drawn count, and the campus count uses the same unit and spare rule
    const card = content(model).PARTS.hall.find((p: any) => p.id === 'inrow');
    expect(card.specs.find((r: string[]) => r[0] === 'Capacity')[1]).toContain('79.4 kW');
    expect(card.specs.find((r: string[]) => r[0] === 'In the hall drawn')[1]).toContain(`${perRow} a row`);
    const n = Math.ceil(model.IT_MW * 1000 / 79.4 - 1e-9);
    expect(model.layout.airUnits).toBe(n + Math.ceil(n / 12));
  });
});

describe('hall cards never put a model count over "here"', () => {
  const model = (scenario: any) => compute({ ...DEFAULT_SCENARIO, ...scenario });
  const fixes = [{}, { accel: 'h100', cooling: 'air' }, { accel: 'gb300', meterMW: 1000 }, { accel: 'rubin', power: 'dc800' }, { meterMW: 40 }, { meterMW: 300 }, { meterMW: 5000 }, { accel: 'rubin', power: 'dc800', meterMW: 5000 }] as any[];
  for (const scenario of fixes) it(`${JSON.stringify(scenario)}: the level says what it shows, and each facility count says what it covers`, () => {
    const M = model(scenario), C = content(M), hallScene: any = C.SCENES.find((s: any) => s.id === 'hall');
    // a slice of one of the campus's buildings (option C, 10/31/2026: ≈100 MW single-story halls to 1 GW, ≈450 MW two-story above)
    expect(hallScene.intro).toContain(`Shown: a representative slice of ${M.halls > 1 ? `one of the campus’s ${M.halls} ${M.layout.building.nouns}` : `the campus’s one ${M.layout.building.noun}`}`);
    expect(hallScene.intro).toContain(`${M.accel.id === 'h100' ? 144 : 192} racks in six rows`);
    for (const parts of [C.PARTS.hall, C.PARTS_HEAT.hall]) for (const p of parts) for (const row of p.specs || []) {
      const [label, value] = row as string[];
      if (/\bhere\b/.test(label) && /^≈?\d/.test(String(value))) throw new Error(`${p.id}: "${label}" quotes ${value} as if it were drawn here`);
    }
    const find = (id: string) => C.PARTS.hall.find((p: any) => p.id === id);
    const counts: Array<[string, string, number]> = [['ups', 'Modules, 2N', M.layout.upsModules], ['sst', 'Modules, ≈2.5 MW each, 2N', M.layout.sstModules], ['cdu', 'Units, ≈1.25 MW each', M.layout.cdus], ['inrow', 'Units', M.layout.airUnits]];
    for (const [id, label, n] of counts) {
      const card = find(id); if (!card) continue;
      const row = card.specs.find((r: string[]) => r[0] === label);
      expect(row, `${id} card has a "${label}" row`).toBeTruthy();
      expect(row[1]).toContain(`≈${Math.round(n).toLocaleString('en-US')} across the campus`);
      const B = M.layout.building;
      if (M.halls > 1) expect(row[1]).toContain(`≈${Math.ceil(n / M.halls).toLocaleString('en-US')} per ${B.noun} (${M.halls} ${B.nouns})`);
      else expect(row[1]).not.toContain(`per ${B.noun}`);
    }
  });
  it('the tour\'s hall steps title the racks and switches as the campus totals', () => {
    for (const [meterMW, title] of [[100, (M: any) => `${Math.round(M.racks).toLocaleString('en-US')} racks`], [300, (M: any) => `${Math.round(M.racks).toLocaleString('en-US')} racks in 3 halls`], [5000, (M: any) => `${Math.round(M.racks).toLocaleString('en-US')} racks in 10 buildings`]] as const) {
      const M = compute({ ...DEFAULT_SCENARIO, meterMW }), steps = story(M);
      const racks = steps.find((s: any) => s.link?.part === 'racks' && s.link.scene === 2 && /racks/.test(s.title));
      expect(racks.title).toBe(title(M));
    }
    const M = compute({ ...DEFAULT_SCENARIO, meterMW: 100 }), steps = story(M);
    expect(steps.find((s: any) => /switches across the campus/.test(s.title))).toBeTruthy();
  });
});

describe('the hall CPO switch\'s counts come from cpo-switch.js and agree with the CPO level and its cards', () => {
  it('144 MPO = 4 packages x 18 engines x 2 ports; the CPO level draws one package of 18 engines', () => {
    const C = cpo.CPO_SWITCH;
    expect(C.mpo).toBe(144); expect(C.mpo / C.packages).toBe(C.enginesPerPackage * C.portsPerEngine);
    expect(C.mpoRows * C.mpoCols).toBe(C.mpo);
    expect(side.engineLayout()).toHaveLength(C.enginesPerPackage);
  });
  // 12/16/2026 (Reed; research/cpo-hall-placement-2026-12-15.md): CPO switches stand in service in one spine rack of the
  // GB300 and Vera Rubin halls, in place of that rack's two pluggable Q3400s, and nowhere in the GB200 and H100 halls
  for (const [scenario, inHall] of [[{ accel: 'gb300' }, true], [{ accel: 'rubin', power: 'dc800' }, true], [{}, false], [{ accel: 'h100', cooling: 'air' }, false]] as Array<[any, boolean]>) {
    it(`${scenario.accel ?? 'gb200'}: ${inHall ? 'one spine rack of two CPO switches, in service, drawing those counts' : 'no CPO switch in the hall'}`, () => {
      const b = hall.build(opts(scenario)), d = b.scene.userData.cpoSwitch, C = cpo.CPO_SWITCH, R = cpo.CPO_RACK;
      expect(cpo.cpoInHall(compute({ ...DEFAULT_SCENARIO, ...scenario }).accel.id)).toBe(inHall);
      if (!inHall) { expect(d).toBeNull(); return; }
      expect(d.inService).toBe(true); expect(d.rack).toBe(R.spineIndex); expect(d.switches).toBe(R.switches);
      expect(d.perSwitch).toEqual({ mpoConnectors: C.mpo, laserModules: C.els, coolantCouplings: C.udq4 });
      expect(d.drawn).toEqual({ switches: R.switches, mpoAdapters: R.switches * C.mpo, laserModules: R.switches * C.els });
      expect(d.watts).toBe(R.switches * 3950);
      // fed as its neighbours are: a tap-off on the spine busway and a drop to its roof
      expect(d.power).toEqual([[d.x, 3.5, 10.25], [d.x, 2.3, 10.25]]);
      // cooled: a supply and a return between a front-row coolant unit's roof and its own rear roof
      expect(d.coolant.supply[0][1]).toBe(2.28); expect(d.coolant.supply.at(-1)[2]).toBeLessThan(d.z);
      expect(d.coolant.ret[0][2]).toBeLessThan(d.z); expect(d.coolant.ret.at(-1)[1]).toBe(2.28);
      // fibered: the front row's leaf uplink lands on its face, and its own patch link leaves it for the frames
      const routes = b.scene.userData.hallFiber.routes, onFace = (p: number[]) => Math.abs(p[0] - d.x) < .3 && p[2] > d.z + .55 && p[2] < d.z + .8;
      expect(routes.filter((r: any) => r.kind === 'leaf-to-spine' && onFace(r.end))).toHaveLength(1);
      expect(routes.filter((r: any) => r.kind === 'spine-to-patch' && onFace(r.start))).toHaveLength(1);
    }, 60000);
  }
  it('the CPO cards quote the same switch', () => {
    const C = content(compute(DEFAULT_SCENARIO)), cpoParts = JSON.stringify([C.PARTS, C.PARTS_DATA, C.PARTS_HEAT]);
    expect(cpoParts).toContain(`The switch’s ${cpo.CPO_SWITCH.els} serve its four packages.`);
    expect(cpoParts).toContain('a Quantum-X Photonics switch holds four.');
    expect(cpoParts).toContain(`${cpo.CPO_SWITCH.els} per Q3450 switch`);
  });
});

void ACCELERATORS;
