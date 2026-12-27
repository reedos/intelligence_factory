// The hall's baked rack fronts (hall-rack-fronts.js, tools/bake-hall-rack-fronts.mjs) and the status LEDs hall.js lays
// over them. These read what is SHIPPED (the pictures in public/textures/hall, the LED list the bake writes beside
// them) and what is BUILT (the hall's LED mesh) and compare them with the rack level's records (nvl72-layout.js,
// dgx-h100-layout.js, hall-rack-face.js).
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error test-only Node built-in
import { readFileSync } from 'node:fs';
// @ts-expect-error test-only Node built-in
import { inflateSync } from 'node:zlib';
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

/** A PNG file as the bake writes it (8 bits a channel, RGBA, not interlaced): its size and its texels. */
function png(file: string): { w: number, h: number, data: Uint8Array } {
  const d = readFileSync(new URL(`../../public/textures/hall/${file}`, import.meta.url));
  expect(d.subarray(1, 4).toString('latin1') + d.subarray(12, 16).toString('latin1'), `${file} is a PNG`).toBe('PNGIHDR');
  const w = d.readUInt32BE(16), h = d.readUInt32BE(20);
  expect([d[24], d[25], d[28]], `${file}: 8-bit RGBA, not interlaced`).toEqual([8, 6, 0]);
  const parts: any[] = [];
  for (let at = 8; at < d.length;) { const n = d.readUInt32BE(at); if (d.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') parts.push(d.subarray(at + 8, at + 8 + n)); at += n + 12; }
  const packed = new Uint8Array(parts.reduce((n, part) => n + part.length, 0)); let end = 0; for (const part of parts) { packed.set(part, end); end += part.length; }
  const raw: Uint8Array = inflateSync(packed), line = w * 4, data = new Uint8Array(line * h);
  for (let y = 0; y < h; y++) {
    const type = raw[y * (line + 1)], from = y * (line + 1) + 1, to = y * line;
    for (let x = 0; x < line; x++) {
      const a = x >= 4 ? data[to + x - 4] : 0, b = y ? data[to + x - line] : 0, c = x >= 4 && y ? data[to + x - line - 4] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      data[to + x] = raw[from + x] + (type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : type === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0);
    }
  }
  return { w, h, data };
}
const sizeOf = (file: string): [number, number] => { if (!file.endsWith('.png')) return webpSize(file); const d = readFileSync(new URL(`../../public/textures/hall/${file}`, import.meta.url)); return [d.readUInt32BE(16), d.readUInt32BE(20)]; };
const bytes = (file: string): number => readFileSync(new URL(`../../public/textures/hall/${file}`, import.meta.url)).length;

describe('the hall\'s rack fronts are baked from the rack level', () => {
  it('ships every picture the loader asks for, at the plan\'s sizes: 1024 x 2048 on desktop, 512 x 1024 on phones', () => {
    expect(R.RACK_FRONT_SETS.desktop.map((e: any[]) => e[1])).toEqual(['color.webp', 'normal.webp', 'glow.png', 'orm.webp']);
    expect(R.RACK_FRONT_SETS.phone.map((e: any[]) => e[1])).toEqual(['color-m.webp', 'glow-m.png']);
    for (const gen of R.RACK_FRONT_GENERATIONS) {
      for (const [, ending] of R.RACK_FRONT_SETS.desktop) expect(sizeOf(`rack-front-${gen}-${ending}`), `${gen} ${ending}`).toEqual(ending.startsWith('orm') ? [512, 1024] : [1024, 2048]);
      for (const [, ending] of R.RACK_FRONT_SETS.phone) expect(sizeOf(`rack-front-${gen}-${ending}`), `${gen} ${ending}`).toEqual([512, 1024]);
    }
    expect(R.RACK_FRONT_GENERATIONS).toEqual(['gb200', 'gb300', 'rubin', 'h100']);
  });
  it('stays inside the download budget: about 1 MB for the generation on screen', () => {
    for (const gen of R.RACK_FRONT_GENERATIONS) {
      const size = (set: any[]) => set.reduce((s, [, ending]) => s + bytes(`rack-front-${gen}-${ending}`), 0);
      expect(size(R.RACK_FRONT_SETS.desktop), `${gen} desktop set`).toBeLessThan(1.05e6);
      expect(size(R.RACK_FRONT_SETS.phone), `${gen} phone pair`).toBeLessThan(0.2e6);
    }
  });
  it('the glow maps light only what the hall keys: green and amber status LEDs, on every compute tray and server', () => {
    for (const gen of R.RACK_FRONT_GENERATIONS) {
      const { w, h, data } = png(`rack-front-${gen}-glow.png`), face = gen === 'h100' ? F.FACE_H100 : F.FACE;
      const rowOf = (y: number) => Math.round((face.top - y) / (face.top - face.bottom) * h);
      let lit = 0, blue = 0; const rows = new Uint8Array(h);
      for (let i = 0; i < w * h; i++) {
        const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
        if (r + g + b < 120) continue;
        lit++; if (b > g || b > r && b > 0.8 * g) blue++;               // light blue is multimode fiber's, in the data layer only
        if (g > 150 && g > r) rows[(i / w) | 0] = 1;
      }
      expect(lit, `${gen}: lit texels`).toBeGreaterThan(300); 
      // Vera Rubin's trays carry a link light by each of their eight cages (the tray level's front): a little more of the picture is lit
      expect(lit / (w * h), `${gen}: the front stays dark`).toBeLessThan(gen === 'rubin' ? 0.0125 : 0.008);
      expect(blue, `${gen}: blue or aqua lit texels`).toBe(0);
      // a lit green LED inside every compute tray's and every server's own band of the picture
      const bands: [number, number][] = gen === 'h100' ? G.DGX_RACK.units.map((u: number) => [G.dgxUnitY(u), G.dgxUnitY(u) + G.DGX_RACK.SU])
        : L.LAYOUT.flatMap((k: string, i: number) => k === 'compute' ? [[L.trayY(i, gen) - L.U / 2, L.trayY(i, gen) + L.U / 2]] : []);
      expect(bands.length).toBe(gen === 'h100' ? 4 : 18);
      bands.forEach(([y0, y1], n) => expect(rows.subarray(rowOf(y1), rowOf(y0)).some(v => v === 1), `${gen}: tray or server ${n} shows a lit green LED`).toBe(true));
    }
  });
  it('the bake takes its numbers from the layout modules and hides every printed mesh', () => {
    const src = readFileSync(new URL('../../tools/bake-hall-rack-fronts.mjs', import.meta.url), 'utf8');
    for (const from of ['../src/scenes/nvl72-layout.js', '../src/scenes/dgx-h100-layout.js', '../src/scenes/hall-rack-face.js']) expect(src).toContain(from);
    expect(src).toMatch(/userData\.printed/);                         // labels and the DGX H100 bezel's wordmark
    expect(src).toContain('src/scenes/hall-rack-front-leds.js');       // and writes the LED list the hall blinks from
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
    for (let n = 1; n < lit.length; n++) expect(lit[n]).toBeLessThan(lit[n - 1]);   // and it never grows
    expect(R.glowMipLevel(px, w, h, 0.8).data[(2 * 4 + 1) * 4 + 1]).toBe(204);    // keep 0.8: 60 + (240 - 60) * 0.8
    expect(R.glowMipLevel(px, w, h, 0).data[(2 * 4 + 1) * 4 + 1]).toBe(60);       // keep 0 is the plain average
    expect(Array.from(R.glowMipLevel(new Uint8ClampedArray(4 * 4 * 4), 4, 4).data.filter((_: number, i: number) => i % 4 !== 3))).toEqual(new Array(12).fill(0));
  });
  it('an LED stays a point in the levels the aisle reads and fades in the ones the opening view reads', () => {
    // the schedule: 0.8 down to a 256-texel-wide level, then less at every step, nearly a plain average from 32 down
    const widths = [1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1], keeps: number[] = widths.map(width => R.glowKeep(width));
    expect(keeps.slice(0, 3)).toEqual([0.8, 0.8, 0.8]);
    for (let n = 1; n < keeps.length; n++) expect(keeps[n]).toBeLessThanOrEqual(keeps[n - 1]);
    expect(keeps[4]).toBeLessThan(0.5); expect(keeps[5]).toBeLessThan(0.3);
    // one sled's light pipe as the bake draws it (10 x 5 texels, about 5 mm square) on a strip of the full-size picture
    const w = 1024, h = 64, px = new Uint8ClampedArray(w * h * 4);
    for (let y = 20; y < 25; y++) for (let x = 100; x < 110; x++) px.set([92, 240, 154, 255], (y * w + x) * 4);
    let level = { data: px, w, h }; const top: Record<number, number> = {};
    while (level.w > 16) {
      level = R.glowMipLevel(level.data, level.w, level.h);
      top[level.w] = 0; for (let i = 1; i < level.data.length; i += 4) top[level.w] = Math.max(top[level.w], level.data[i]);
    }
    expect(top[512]).toBe(240); expect(top[256]).toBeGreaterThan(240 * 0.8);       // the aisle: a point at nearly full value
    expect(top[32]).toBeGreaterThan(240 * 0.15); expect(top[32]).toBeLessThan(240 * 0.4);   // the opening view: a sprinkle, where 0.8 all the way left 55 % on every texel of a tray and a plain average under 1 %
  });
});

describe('the hall\'s blinking status LEDs cover LEDs the baked front shows, proud of the face', () => {
  it('every spot the bake lists is a lit green LED in the shipped glow map (the list and the pictures are one bake)', () => {
    for (const gen of R.RACK_FRONT_GENERATIONS) {
      const { w, h, data } = png(`rack-front-${gen}-glow.png`), face = gen === 'h100' ? F.FACE_H100 : F.FACE, spots = R.rackFrontLedSpots(gen);
      expect(spots.length, `${gen}: spots`).toBeGreaterThan(3);
      for (const s of spots) {
        const x = Math.floor((s.x / face.w + 0.5) * w), y = Math.floor((face.top - s.y) / (face.top - face.bottom) * h), k = (y * w + x) * 4;
        expect(data[k + 1], `${gen}: the glow map at ${s.x}, ${s.y} is lit`).toBeGreaterThan(120);
        expect(data[k + 1], `${gen}: and green`).toBeGreaterThan(Math.max(data[k], data[k + 2]));
        // the blinking cube covers it: nothing but the faint rim of that LED's glow, or the dimmer steady lamp beside it on a
        // switch tray, lies outside the cube's square
        const half = R.rackFrontLedSize(gen, {}) / 2, dx = Math.ceil(half / face.w * w), dy = Math.ceil(half / (face.top - face.bottom) * h);
        for (const [ax, ay] of [[x - dx - 1, y], [x + dx + 1, y], [x, y - dy - 1], [x, y + dy + 1]]) expect(data[(ay * w + ax) * 4 + 1], `${gen}: the LED at ${s.x}, ${s.y} ends inside its cube`).toBeLessThan(150);
      }
    }
  });
  it('NVL72: the spots are on the compute and NVLink trays, every one of them, inside the face', () => {
    for (const gen of ['gb200', 'gb300', 'rubin']) {
      const spots = R.rackFrontLedSpots(gen), rows: number[] = L.LAYOUT.flatMap((k: string, i: number) => k === 'compute' || k === 'switch' ? [i] : []);
      expect(rows).toHaveLength(27);
      const per = rows.map(() => 0);
      for (const s of spots) {
        const n = rows.findIndex(i => Math.abs(s.y - L.trayY(i, gen)) < L.U / 2);
        expect(n, `${gen}: the spot at ${s.x}, ${s.y} is on a compute or NVLink tray`).toBeGreaterThanOrEqual(0); per[n]++;
        expect(Math.abs(s.x)).toBeLessThan(F.FACE.w / 2 - 0.02); expect(s.y).toBeGreaterThan(F.FACE.bottom); expect(s.y).toBeLessThan(F.FACE.top);
      }
      expect(Math.min(...per), `${gen}: a spot on every tray`).toBeGreaterThanOrEqual(1);
    }
  });
  it('DGX H100: each server\'s power LED on its right ear', () => {
    const spots = R.rackFrontLedSpots('h100');
    expect(spots).toHaveLength(G.DGX_RACK.servers);
    spots.forEach((s: any, k: number) => {
      expect(Math.abs(s.x - G.DGX_RACK.controls.x)).toBeLessThan(0.001); expect(Math.abs(s.y - (G.dgxServerY(k) + G.DGX_RACK.controls.dy[0]))).toBeLessThan(0.001);
      expect(Math.abs(s.x)).toBeLessThan(F.FACE_H100.w / 2);
    });
    expect(R.rackFrontLedSpots('unknown')).toEqual([]);
  });
  // desktop: three a rack, the size of the LED each covers; phones: one on every other rack, larger so it still registers
  for (const [name, scenario, mobile, size] of [['GB200 desktop', {}, false, 0.0055], ['DGX H100 desktop', { accel: 'h100', cooling: 'air' }, false, 0.009], ['GB200 phone', {}, true, 0.012]] as const) {
    it(`${name}: every LED is one of those spots on its own rack, its back 1 mm in front of the face plane`, () => {
      const built = hall.build(opts(scenario, mobile)), model = opts(scenario).model, face = model.accel.id === 'h100' ? F.FACE_H100 : F.FACE;
      expect(R.rackFrontLedSize(model.accel.id, { mobile })).toBe(size);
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
        expect(at, `LED ${i} at ${p.x.toFixed(3)}, ${p.y.toFixed(3)} is on an LED the baked front shows`).toBeGreaterThanOrEqual(0);
        seen.add(at);
        expect(p.z - size / 2 - faceZ, `LED ${i} back`).toBeGreaterThan(0.0005); expect(p.z + size / 2 - faceZ, `LED ${i} front`).toBeLessThan(size + 0.002);
      }
      expect(seen.size, 'spread over the cabinet').toBeGreaterThan(model.accel.id === 'h100' ? 2 : 12);
    });
  }
});
