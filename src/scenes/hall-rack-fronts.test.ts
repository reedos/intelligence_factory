// The hall's baked rack fronts (hall-rack-fronts.js, tools/bake-hall-rack-fronts.mjs) and the status LEDs hall.js lays
// over them. These read what is SHIPPED (the pictures in public/textures/hall) and what is BUILT (the hall's LED mesh)
// and compare them with the rack level's records (nvl72-layout.js, dgx-h100-layout.js, hall-rack-face.js).
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error test-only Node built-in
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';

let L: any, G: any, F: any, R: any, hall: any;
beforeAll(async () => {
  const noop = () => undefined;
  const target: Record<string, any> = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) };
  const ctx = new Proxy(target, { get: (t, k: string) => k in t ? t[k] : noop, set: (t, k: string, v) => { t[k] = v; return true; } });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  [L, G, F, R, hall] = await Promise.all([import('./nvl72-layout.js'), import('./dgx-h100-layout.js'), import('./hall-rack-face.js'), import('./hall-rack-fronts.js'), import('./hall.js')]);
}, 60000);
afterAll(() => { vi.unstubAllGlobals(); });

const opts = (scenario: any = {}, mobile = false) => ({ quality: { mobile, shadows: false, reflections: false }, state: { mode: 'power' }, model: compute({ ...DEFAULT_SCENARIO, ...scenario }) });
/** Width and height of a WebP file, from its header (lossy VP8, lossless VP8L or extended VP8X). */
function webpSize(file: string): [number, number] {
  const d = readFileSync(new URL(`../../public/textures/hall/${file}`, import.meta.url));
  expect(d.subarray(0, 4).toString('latin1') + d.subarray(8, 12).toString('latin1'), `${file} is a WebP`).toBe('RIFFWEBP');
  const kind = d.subarray(12, 16).toString('latin1');
  if (kind === 'VP8 ') return [d.readUInt16LE(26) & 0x3fff, d.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const b = d.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
  return [d.readUIntLE(24, 3) + 1, d.readUIntLE(27, 3) + 1];   // VP8X: canvas size
}

describe('the hall\'s rack fronts are baked from the rack level', () => {
  it('ships every picture the loader asks for, at the plan\'s sizes: 1024 x 2048 on desktop, 512 x 1024 on phones', () => {
    for (const gen of R.RACK_FRONT_GENERATIONS) {
      for (const map of ['color', 'normal', 'glow']) expect(webpSize(`rack-front-${gen}-${map}.webp`), `${gen} ${map}`).toEqual([1024, 2048]);
      for (const map of ['orm', 'color-m', 'glow-m']) expect(webpSize(`rack-front-${gen}-${map}.webp`), `${gen} ${map}`).toEqual([512, 1024]);
    }
    expect(R.RACK_FRONT_GENERATIONS).toEqual(['gb200', 'gb300', 'rubin', 'h100']);
  });
  it('stays inside the download budget: about 1 MB for the generation on screen', () => {
    for (const gen of R.RACK_FRONT_GENERATIONS) {
      const size = (maps: string[]) => maps.reduce((s, map) => s + readFileSync(new URL(`../../public/textures/hall/rack-front-${gen}-${map}.webp`, import.meta.url)).length, 0);
      expect(size(['color', 'normal', 'glow', 'orm']), `${gen} desktop set`).toBeLessThan(1.05e6);
      expect(size(['color-m', 'glow-m']), `${gen} phone pair`).toBeLessThan(0.2e6);
    }
  });
  it('the bake takes its numbers from the layout modules and hides every printed mesh', () => {
    const src = readFileSync(new URL('../../tools/bake-hall-rack-fronts.mjs', import.meta.url), 'utf8');
    for (const from of ['../src/scenes/nvl72-layout.js', '../src/scenes/dgx-h100-layout.js', '../src/scenes/hall-rack-face.js']) expect(src).toContain(from);
    expect(src).toMatch(/userData\.printed/);                         // labels and the DGX H100 bezel's wordmark
    expect(src).not.toMatch(/0\.04445|1\.4702|1\.0701/);              // no private copy of U or of the pulled rows
  });
  it('keeps the painted face until the pictures are in: a unit test and the native build get null, and no throw', async () => {
    expect(await R.preloadRackFronts(opts())).toBe(false);            // this document cannot decode a picture
    expect(await R.preloadRackFronts()).toBe(false);                  // the tests call hall.preload() bare
    for (const gen of R.RACK_FRONT_GENERATIONS) for (const mobile of [false, true]) expect(R.rackFrontMaps(gen, { mobile })).toBeNull();
    expect(R.rackFrontMaps('unknown', {})).toBeNull();
  });
  it('the glow map\'s smaller levels keep an LED a point of light and leave the dark front dark', () => {
    // one green LED texel on an 8 x 16 black picture
    const w = 8, h = 16, px = new Uint8ClampedArray(w * h * 4);
    for (let i = 3; i < px.length; i += 4) px[i] = 255;
    px.set([20, 240, 120, 255], (5 * w + 3) * 4);
    let level = { data: px, w, h }; const lit: number[] = [];
    while (level.w > 1 || level.h > 1) {
      level = R.glowMipLevel(level.data, level.w, level.h);
      let top = 0, on = 0;
      for (let i = 0; i < level.data.length; i += 4) { top = Math.max(top, level.data[i + 1]); if (level.data[i + 1] > 0) on++; expect(level.data[i + 3]).toBe(255); }
      lit.push(top); expect(on, `${level.w} x ${level.h}: the LED stays one texel`).toBe(1);
    }
    expect([level.w, level.h]).toEqual([1, 1]);
    expect(lit).toHaveLength(4);
    expect(lit[0]).toBeGreaterThan(240 * 0.8);                         // a plain average would leave 60
    expect(lit[2]).toBeGreaterThan(240 * 0.5);                         // three levels down: 0.85 cubed
    for (let n = 1; n < lit.length; n++) expect(lit[n]).toBeLessThan(lit[n - 1]);   // and it never grows
    expect(R.glowMipLevel(px, w, h, 0).data[(2 * 4 + 1) * 4 + 1]).toBe(60);       // keep 0 is the plain average
    expect(Array.from(R.glowMipLevel(new Uint8ClampedArray(4 * 4 * 4), 4, 4).data.filter((_: number, i: number) => i % 4 !== 3))).toEqual(new Array(12).fill(0));
    expect(R.RACK_FRONT_GLOW_KEEP).toBeGreaterThan(0.5); expect(R.RACK_FRONT_GLOW_KEEP).toBeLessThan(1);
  });
});

describe('the hall\'s blinking status LEDs sit on LEDs the rack level shows, proud of the face', () => {
  it('NVL72: one spot per compute and NVLink tray, at the tray\'s height, inside the face', () => {
    for (const gen of ['gb200', 'gb300', 'rubin']) {
      const spots = R.rackFrontLedSpots(gen), rows = L.LAYOUT.map((k: string, i: number) => [k, i]).filter(([k]: [string]) => k === 'compute' || k === 'switch');
      expect(spots).toHaveLength(27);
      spots.forEach((s: any, n: number) => {
        expect(s.y).toBeCloseTo(L.trayY(rows[n][1], gen), 9);
        expect(Math.abs(s.x)).toBeLessThan(F.FACE.w / 2 - 0.02); expect(s.y).toBeGreaterThan(F.FACE.bottom); expect(s.y).toBeLessThan(F.FACE.top);
      });
    }
  });
  it('DGX H100: each server\'s power LED on its right ear', () => {
    const spots = R.rackFrontLedSpots('h100');
    expect(spots).toHaveLength(G.DGX_RACK.servers);
    spots.forEach((s: any, k: number) => {
      expect(s.x).toBe(G.DGX_RACK.controls.x); expect(s.y).toBeCloseTo(G.dgxServerY(k) + G.DGX_RACK.controls.dy[0], 9);
      expect(Math.abs(s.x)).toBeLessThan(F.FACE_H100.w / 2);
    });
  });
  // desktop: three a rack; phones: one on every other rack, larger so it still registers
  for (const [name, scenario, mobile, size] of [['GB200 desktop', {}, false, 0.007], ['DGX H100 desktop', { accel: 'h100', cooling: 'air' }, false, 0.007], ['GB200 phone', {}, true, 0.012]] as const) {
    it(`${name}: every LED is one of those spots on its own rack, its back 1 mm in front of the face plane`, () => {
      const built = hall.build(opts(scenario, mobile)), model = opts(scenario).model, face = model.accel.id === 'h100' ? F.FACE_H100 : F.FACE;
      let leds: any = null; const faces: any[] = [];
      built.scene.updateMatrixWorld(true);
      built.scene.traverse((o: any) => {
        if (!o.isInstancedMesh) return;
        o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z;
        if (o.material.isMeshBasicMaterial && o.material.toneMapped === false && Math.abs(w - size) < 1e-6 && Math.abs(d - size) < 1e-6) leds = o;
        if (o.material.isMeshStandardMaterial && o.material.map && d < 1e-6 && Math.abs(w - face.w) < 1e-6 && Math.abs(h - (face.top - face.bottom)) < 1e-6) faces.push(o);
      });
      expect(leds, 'the rack LED mesh').toBeTruthy();
      const racks = faces.sort((a, b) => b.count - a.count)[0];        // the compute racks outnumber every other cabinet with a face that size
      expect(leds.count).toBe(mobile ? Math.ceil(racks.count / 2) : racks.count * 3);
      const spots = R.rackFrontLedSpots(model.accel.id), faceZ = racks.geometry.boundingBox.max.z;
      const m = new THREE.Matrix4(), inv = new THREE.Matrix4(), p = new THREE.Vector3(), seen = new Set<number>();
      for (let i = 0; i < leds.count; i++) {
        const rack = mobile ? i * 2 : Math.floor(i / 3);
        racks.getMatrixAt(rack, inv); inv.invert(); leds.getMatrixAt(i, m); p.setFromMatrixPosition(m).applyMatrix4(inv);
        const at = spots.findIndex((s: any) => Math.abs(s.x - p.x) < 1e-4 && Math.abs(s.y - p.y) < 1e-4);   // instance matrices are 32-bit
        expect(at, `LED ${i} at ${p.x.toFixed(3)}, ${p.y.toFixed(3)} is on a rack-level LED`).toBeGreaterThanOrEqual(0);
        seen.add(at);
        expect(p.z - size / 2 - faceZ, `LED ${i} back`).toBeGreaterThan(0.0005); expect(p.z + size / 2 - faceZ, `LED ${i} front`).toBeLessThan(size + 0.002);
      }
      expect(seen.size, 'spread over the cabinet').toBeGreaterThan(model.accel.id === 'h100' ? 2 : 12);
    });
  }
});
