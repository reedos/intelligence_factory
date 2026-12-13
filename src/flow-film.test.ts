import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { FILM, filmFor } from './flow-film.js';
import { attachFlowRibbons } from './flow-ribbons.js';
import { flowHeatWeight } from './heat.js';

let flow: any, laneFlow: any;
beforeAll(async () => {   // kit.js paints its noise textures on a canvas when it loads
  const context = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) } as Record<string, unknown>, { get: (target, key: string) => target[key] || (() => {}) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  ({ flow, laneFlow } = await import('./kit.js'));
});
afterAll(() => vi.unstubAllGlobals());

const built = (flows: any[]) => {
  const scene = new THREE.Scene();
  for (const f of flows) scene.add(f.group);
  return { scene, flows, dataFlows: [], heatFlows: [], update: () => {} } as any;
};
const widths = (effect: any) => effect.batches[0].group.children.map((l: any) => l.material.linewidth);
const opacities = (effect: any) => effect.batches[0].group.children.map((l: any) => l.material.opacity);

describe('the film style for the close-up levels', () => {
  it('is set from the rack down and not on the far levels', () => {
    expect([0, 1, 2].map(filmFor)).toEqual([null, null, null]);
    expect(filmFor(3)).toBe(FILM.rack);
    for (const level of [4, 5, 6, 7, 8, 9]) expect(filmFor(level)).toBe(FILM.close);
    // the rack is seen from metres away and keeps more of its width than the close-ups
    expect(FILM.rack.radiusK).toBeGreaterThan(FILM.close.radiusK);
    expect(FILM.rack.widthK).toBeGreaterThan(FILM.close.widthK);
  });

  it('thins the ribbon and leaves what the heat rule reads alone', () => {
    const plain = flow([[0, 0, 0], [4, 0, 0]], 'cool', { count: 8, size: 0.1 });
    const filmed = flow([[0, 0, 0], [4, 0, 0]], 'cool', { count: 8, size: 0.1 });
    const a = attachFlowRibbons(built([plain])), b = attachFlowRibbons(built([filmed]), { film: FILM.close });
    expect(filmed.film).toBe(FILM.close);
    expect(plain.film).toBeUndefined();
    widths(b).forEach((w: number, i: number) => expect(w).toBeCloseTo(widths(a)[i] * FILM.close.widthK));
    opacities(b).forEach((o: number, i: number) => expect(o).toBeCloseTo(opacities(a)[i] * FILM.close.alphaK));
    // count, size, colour and opacity are as drawn, so heat.js ranks filmed streams as it ranked them before
    expect(filmed.count).toBe(plain.count);
    expect(filmed.size).toBe(plain.size);
    expect(flowHeatWeight(filmed)).toBeCloseTo(flowHeatWeight(plain));
  });

  it('draws a filmed path at the depth of its old bead and an unfilmed one where it is', () => {
    const plain = flow([[0, 0, 0], [4, 0, 0]], 'warm', { count: 8, size: 0.1 });
    const filmed = flow([[0, 0, 0], [4, 0, 0]], 'warm', { count: 8, size: 0.1 });
    const a = attachFlowRibbons(built([plain])), b = attachFlowRibbons(built([filmed]), { film: FILM.close });
    expect(plain.mesh.material.lift.value).toBe(0);
    expect(filmed.mesh.material.lift.value).toBeCloseTo(0.1 * FILM.close.lift);
    expect(a.batches[0].geometry.getAttribute('instanceFlowLift').getX(0)).toBe(0);
    expect(b.batches[0].geometry.getAttribute('instanceFlowLift').getX(0)).toBeCloseTo(0.1 * FILM.close.lift);
    // a copy of the material (closed-flows.js draws the pulses a second time) keeps the lift and the light
    const twin = filmed.mesh.material.clone();
    expect(twin.lift.value).toBeCloseTo(filmed.mesh.material.lift.value);
    expect(twin.gain.value).toBeCloseTo(FILM.close.coreGain);
    expect(twin.white.value).toBeCloseTo(FILM.close.coreWhite);
  });

  it('draws a core as a streak that is thinner than its bead and never closes the gap to the next', () => {
    const radiusOf = (f: any) => { const m = new THREE.Matrix4(), s = new THREE.Vector3(); f.mesh.getMatrixAt(0, m); s.setFromMatrixScale(m); return s; };
    const plain = flow([[0, 0, 0], [4, 0, 0]], 'cool', { count: 8, size: 0.1 });
    const filmed = flow([[0, 0, 0], [4, 0, 0]], 'cool', { count: 8, size: 0.1 });
    plain.phase = filmed.phase = 0.1;                                             // a core's size wavers along the route
    filmed.setFilm(FILM.close); plain.update(1); filmed.update(1);
    const p = radiusOf(plain), f = radiusOf(filmed), spacing = filmed.len / filmed.count;
    expect(Math.min(f.x, f.y)).toBeLessThan(Math.min(p.x, p.y) * 0.5);          // thinner
    expect(f.z).toBeGreaterThan(Math.min(f.x, f.y) * 2);                          // drawn out along the route
    expect(2 * f.z).toBeLessThanOrEqual(0.6 * spacing + 1e-9);                    // a gap is left between streaks
  });

  it("runs a bus's lanes out of step", () => {
    const lanes = [0, 1, 2, 3].map(i => [[0, 0, i * 0.1], [2, 0, i * 0.1]]);
    const bus = laneFlow(lanes, 'eth', { count: 3, size: 0.02 });
    // how far apart each lane's first core starts, as a share of the spacing between cores
    const spread = () => { const first = bus.phaseOf.filter((_: number, i: number) => i % bus.perLane === 0).map((v: number) => (v * bus.perLane) % 1); return Math.max(...first) - Math.min(...first); };
    const inStep = spread();
    bus.setFilm(FILM.close);
    expect(inStep).toBeLessThan(0.35);          // as built: near a common phase, so the cores line up across the bus
    expect(spread()).toBeGreaterThan(0.5);
  });
});
