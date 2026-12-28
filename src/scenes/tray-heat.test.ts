// The heat rising off the GB200/GB300 tray's chips (12/27/2026): it stopped half a millimetre up, at the copper's face, so with
// the plates lifted "The heat source" showed no heat rising. It stands clear of the chip then, and stays inside the seated covers.
import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { compute, DEFAULT_SCENARIO } from '../model/engine';

let tray: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, any>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  tray = await import('./tray.js');
}, 30000);
afterAll(() => { vi.unstubAllGlobals(); });

for (const accel of ['gb200', 'gb300'] as const) it(`${accel}: the chips' heat rises once the plates lift, and is held under them when seated`, () => {
  const built = tray.build({ quality: { mobile: false, shadows: false, reflections: false }, state: { mode: 'heat' }, model: compute({ ...DEFAULT_SCENARIO, accel }) });
  const all = built.heatFlows.filter((f: any) => f.cls === 'hot' && f.warp);   // the ones held under the plates
  expect(all.length).toBeGreaterThan(0);
  const top = (f: any) => { const p = f.path.getPoint(1).clone(); f.warp?.(p); return p.y - f.path.getPoint(0).y; };
  for (const f of all) expect(top(f)).toBeLessThan(0.1);
  built.cooling.set(true); for (let i = 0; i < 400; i++) built.update(i / 60, 1 / 60);
  expect(built.cooling.height).toBeGreaterThan(0.4);
  for (const f of all) expect(top(f)).toBeGreaterThan(0.15);
});
