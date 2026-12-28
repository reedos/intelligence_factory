import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Box3, Matrix4, Vector3 } from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { baillySink, SINK, finZ, gapZ } from './cpo-bailly-sink.js';

// The Unreal build's last fixes carried to the website (12/27/2026): where a campus's power lines end, the campuses on dry land, the
// Broadcom-style package's cut heat sink.
let across: any, built: any;
beforeAll(async () => {
  const noop = () => undefined;
  const context = new Proxy({ measureText: (t: string) => ({ width: t.length * 20 }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => context }) });
  across = await import('./across.js');
  built = across.build({ quality: { mobile: false, shadows: false }, model: compute(DEFAULT_SCENARIO) });
});
afterAll(() => vi.unstubAllGlobals());

describe('the campuses on the Scale across map', () => {
  it('stand on dry land, every road, yard and hall', () => {
    const m = new Matrix4(), v = new Vector3(); let boxes = 0;
    built.scene.updateMatrixWorld(true);
    built.scene.traverse((o: any) => {
      if (!o.isInstancedMesh || o.material.name !== 'Campus roads and yards') return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); boxes++;
        for (const x of [-.5, .5]) for (const z of [-.5, .5]) { v.set(x, 0, z).applyMatrix4(m).applyMatrix4(o.matrixWorld); expect(across.onLand(v.x, v.z), `yard ${i} at ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`).toBe(true); }
      }
    });
    expect(boxes).toBeGreaterThan(40);
  });
  it('no power line ends in the air: the lines of a campus come down to the gantry of its substation, side by side', () => {
    const ends = built.flows.filter((f: any) => f.cls === 'hv' || f.role === 'hv').map((f: any) => f.path.getPoint(1));
    const low = ends.filter((p: Vector3) => p.y < 2.6);
    expect(low.length).toBeGreaterThan(8);
    for (const p of low) for (const q of low) if (p !== q) expect(p.distanceTo(q)).toBeGreaterThan(.1);
  });
});

describe('the Broadcom-style heat sink', () => {
  const sink = baillySink(4.2), box = new Box3().setFromObject(sink);
  it('is solid metal, cut through its middle, inside the old outline', () => {
    expect((sink.material as any).transparent).toBe(false);
    expect(box.max.z).toBeLessThanOrEqual(1e-6); expect(box.min.z).toBeCloseTo(-SINK.half, 5);
    expect(box.max.x).toBeCloseTo(4.635, 5); expect(box.min.y).toBeCloseTo(4.13, 5); expect(box.max.y).toBeCloseTo(5.225, 5);
    expect(sink.geometry.attributes.position.count / 3).toBeLessThan(400);
  });
  it('its air runs between the fins, never through one', () => {
    for (const k of [1, 4, 7, 10]) for (let f = 0; f < SINK.fins; f++) expect(Math.abs(gapZ(k) - finZ(f))).toBeGreaterThan(SINK.thick);
  });
});
