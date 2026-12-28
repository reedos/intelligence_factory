// The map's tags (12/12/2026): every campus carries its power at the meter, in place of the states' "XX nnn g/kWh" tags.
import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { PerspectiveCamera, Vector3, Line, BufferGeometry, LineBasicMaterial } from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { PLACES, placeKey, placeMeterMW, powerText } from '../model/sites';

let across: any, built: any;
beforeAll(async () => {
  const noop = () => undefined;
  const context = new Proxy({ measureText: (t: string) => ({ width: t.length * 20 }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => context }) });
  across = await import('./across.js');
  built = across.build({ quality: { mobile: false, shadows: false }, model: compute(DEFAULT_SCENARIO), state: { mode: 'power' } });
});
afterAll(() => { vi.unstubAllGlobals(); });

const captions = (root: any) => { const out: any[] = []; root.traverse((o: any) => { if (o.name === 'Map campus caption') out.push(o); }); return out; };

it('a power figure prints as the cards print it', () => {
  expect([5, 100, 500, 1380, 1500, 1680].map(powerText)).toEqual(['5.0 MW', '100 MW', '500 MW', '1.38 GW', '1.5 GW', '1.68 GW']);
  // Colossus 1 and 2 share a pin, so its figure is their sum
  expect(placeMeterMW(PLACES.find(p => p.ids.includes('colossus2'))!)).toBe(300 + 1380);
});

it('the power layer tags every other campus with its power, and no state with g/kWh', () => {
  const tags = captions(built.layers.power);
  expect(tags.map(t => t.userData.text)).toEqual(PLACES.map(p => powerText(placeMeterMW(p))));
  const all = captions(built.scene).map(t => t.userData.text);
  expect(all.filter(t => /kWh/.test(t))).toEqual([]);
  // the home campus's own tag carries its power beside its name, in every layer
  expect(all).toContain(`This campus · ${powerText(built.powerDraw.find((d: any) => d.id === 'home').watts / 1e6)}`);
});

it('a tag reads on from its own pin name, and is not drawn when its pin is not on screen', () => {
  const W = 1440, H = 1000, power = built.layers.power;
  const camera = new PerspectiveCamera(45, W / H, 1, 30000); camera.position.fromArray(built.camera.pos); camera.lookAt(new Vector3(...built.camera.target)); camera.updateMatrixWorld();
  const entries = captions(power).map((sprite: any, i: number) => ({ sprite, parent: power, anchor: sprite.position.clone(), leader: new Line(new BufferGeometry(), new LineBasicMaterial()), key: placeKey(PLACES[i]), priority: 0.5, side: true }));
  // no page to ask (as in these tests): every tag takes the nearest free spot by its campus
  across.layoutMapCaptions(entries, camera, W, H, null, [], 'power', null);
  expect(entries.every((e: any) => e.sprite.visible)).toBe(true);
  // the page shows one pin's name: that tag sits straight after the name with no leader, the others are not drawn
  const name = [700, 400, 820, 418], first = entries[0];
  across.layoutMapCaptions(entries, camera, W, H, null, [[697, 397, 823, 421]], 'power', new Map([[first.key, name]]));
  const box = first.sprite.userData.screenBox;
  expect(first.sprite.visible).toBe(true); expect(first.leader.visible).toBe(false);
  expect(box[0]).toBeGreaterThanOrEqual(name[2]); expect(box[0] - name[2]).toBeLessThan(12);
  expect((box[1] + box[3]) / 2).toBeCloseTo((name[1] + name[3]) / 2, 0);
  expect(entries.slice(1).some((e: any) => e.sprite.visible)).toBe(false);
  // with no room after the name (another overlay there), it goes under the name instead
  across.layoutMapCaptions(entries, camera, W, H, null, [[697, 397, 823, 421], [824, 380, 1100, 440]], 'power', new Map([[first.key, name]]));
  const under = first.sprite.userData.screenBox;
  expect(under[1]).toBeGreaterThanOrEqual(name[3]); expect(under[1] - name[3]).toBeLessThan(12);
  expect((under[0] + under[2]) / 2).toBeCloseTo((name[0] + name[2]) / 2, 0);
});

// 12/27/2026: with Fairwater Wisconsin as the home campus a line on its towers ran out over Lake Michigan
it('the home campus is fed over land, whichever real campus it is', () => {
  for (const place of PLACES) {
    const model = compute({ ...DEFAULT_SCENARIO, site: place.ids[0] });
    const map = across.build({ quality: { mobile: false, shadows: false }, model, state: { mode: 'power' } });
    const home = map.powerDraw.find((d: any) => d.id === 'home'), wet: number[] = [];
    for (const f of map.flows) {
      const end = f.path.getPoint(1); if (Math.hypot(end.x - home.at[0], end.z - home.at[2]) > 60) continue;
      // (between its two ends: a coastal plant and the yard may stand on the outline's edge, which is coarser than the ground drawn)
      let n = 0; for (let k = 10; k <= 90; k++) { const p = f.path.getPoint(k / 100); if (!across.onLand(p.x, p.z)) n++; }
      if (n) wet.push(n);
    }
    expect(wet, place.ids[0]).toEqual([]);
  }
});

it('a line kept ashore starts and ends where it did, and one already on land does not move', () => {
  const at = (id: string) => { const m = across.build({ quality: { mobile: false, shadows: false }, model: compute({ ...DEFAULT_SCENARIO, site: id }), state: { mode: 'power' } }).powerDraw.find((d: any) => d.id === 'home').at; return [m[0], m[2]]; };
  const chi = [at('fairwater-wi'), at('rainier')];   // on either side of the lake's foot
  const pts = across.routeAshore(chi[0], chi[1], 20, 5);
  expect([pts[0][0], pts[0][2]]).toEqual(chi[0]); expect([pts.at(-1)[0], pts.at(-1)[2]]).toEqual(chi[1]);
  expect(pts.filter((p: number[]) => !across.onLand(p[0], p[2]))).toEqual([]);
});
