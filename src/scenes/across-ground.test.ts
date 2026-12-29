import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Vitest provides Node builtins.
import { readFileSync, statSync } from 'node:fs';
import { LINES, acrossLines, parseLines } from './across-lines.js';
import * as THREE from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { albers, STATE_CARBON } from '../model/sites';

// 12/12/2026 (Reed): the site's US map should resemble the Unreal build's, a night view from orbit over real ground
let ground: any, across: any, built: any, fills: string[] = [];
beforeAll(async () => {
  const noop = () => undefined;
  const context = new Proxy({ measureText: (t: string) => ({ width: t.length * 20 }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), fill() { fills.push((this as any).fillStyle); } } as Record<string, unknown>,
    { get: (t, k) => k in t ? t[k as string] : noop, set: (t, k, v) => { t[k as string] = v; return true; } });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => context }) });
  ground = await import('./across-ground.js');
  across = await import('./across.js');
  fills = [];
  built = across.build({ quality: { mobile: false, shadows: false }, model: compute(DEFAULT_SCENARIO), state: { mode: 'power' } });
});
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the Scale across ground', () => {
  it('was baked round this level\'s own map rectangle, so the pictures line up with the states and campuses', () => {
    const { rect, inner, far } = ground.GROUND;
    across.MAP_RECT.forEach((v: number, i: number) => expect(rect[i]).toBeCloseTo(v, 2));
    const cx = (rect[0] + rect[1]) / 2, cz = (rect[2] + rect[3]) / 2;
    expect([inner[1] - inner[0], inner[3] - inner[2]]).toEqual([6144, 4096]);
    expect([(inner[0] + inner[1]) / 2, (inner[2] + inner[3]) / 2]).toEqual([expect.closeTo(cx, 6), expect.closeTo(cz, 6)]);
    expect([far[1] - far[0], far[3] - far[2]]).toEqual([18432, 14336]);
  });
  it('ships its pictures at a desktop and a phone size', () => {
    for (const [name, min] of [['ground-col', 500e3], ['ground-col-s', 100e3], ['ground-emit', 300e3], ['ground-emit-s', 100e3], ['far-col', 50e3], ['far-col-s', 15e3], ['roads', 150e3], ['roads-s', 40e3]] as const) {
      const size = statSync(new URL(`../../public/textures/across/${name}.webp`, import.meta.url)).size;
      expect(size, name).toBeGreaterThan(min);
      expect(size, name).toBeLessThan(1.6e6);                        // the whole desktop set stays near 2.5 MB
    }
  });
  it('is three sheets, the nearer in front: the real ground, the far ground to the horizon, the sea past it', () => {
    const g = built.scene.getObjectByName('Scale across ground');
    expect(g.children.map((m: THREE.Mesh) => m.name)).toEqual(['Scale across sea', 'Scale across far ground', 'Scale across ground']);
    const [sea, far, inner] = g.children;
    expect([sea.position.y, far.position.y, inner.position.y]).toEqual([-0.5, -0.4, 0]);
    expect([inner.scale.x, inner.scale.z]).toEqual([6144, 4096]);
    expect([far.scale.x, far.scale.z]).toEqual([18432, 14336]);
    expect(inner.position.x).toBeCloseTo((across.MAP_RECT[0] + across.MAP_RECT[1]) / 2, 3);
    expect(far.material.polygonOffset && sea.material.polygonOffset && !inner.material.polygonOffset).toBe(true);
    expect(sea.material.polygonOffsetUnits).toBeGreaterThan(far.material.polygonOffsetUnits);
    // the pictures are stored brighter than drawn, and drawn back down by the material's colour
    expect(inner.material.color.r).toBeCloseTo(1 / ground.GROUND.lift, 6);
    expect(inner.material.map.colorSpace).toBe(THREE.SRGBColorSpace);
    // the flat vector map's metro glows are gone: the ground carries the towns' own lights
    expect(built.scene.getObjectByName('Metro night light')).toBeUndefined();
  });
  it('draws the towns and the carbon tint in its material', () => {
    const inner = built.scene.getObjectByName('Scale across ground').children[2];
    const shader: any = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
    inner.material.onBeforeCompile(shader);
    expect(shader.vertexShader).toContain('vGroundPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    for (const word of ['uEmit', 'uCarbon', 'uRoads', 'uRoadRect', 'uLights', 'uField', 'uStreet', 'uLand', 'uQuiet']) expect(shader.fragmentShader, word).toContain(word);
    expect(shader.fragmentShader.indexOf('uniform sampler2D uEmit')).toBeLessThan(shader.fragmentShader.indexOf('texture2D(uEmit, vMapUv)'));
    expect(shader.uniforms.uEmit.value.colorSpace).toBe(THREE.NoColorSpace);       // data, not colour
    expect(shader.uniforms.uRoads.value.colorSpace).toBe(THREE.NoColorSpace);
    expect(shader.uniforms.uCarbon.value.name).toBe('State grid carbon');
    // every shaded state is filled with its own carbon colour, drawn from the model's figures
    const shaded = Object.values(STATE_CARBON).map((c: any) => across.carbonColor(c.g));
    for (const c of shaded) expect(fills).toContain(c);
  });
  it('lays its fields and streets along the meridians and parallels', () => {
    // every point of one parallel is the same distance from the apex, and the grid's x runs with the longitude
    const [ax, az, R0] = ground.APEX, o = albers(-92, 37), at = (lon: number, lat: number) => { const p = albers(lon, lat); return [p[0] - o[0] - ax, o[1] - p[1] - az]; };
    const r = (lon: number) => Math.hypot(...at(lon, 40)), t = (lon: number) => { const p = at(lon, 40); return Math.atan2(p[0], p[1]); };
    for (const lon of [-120, -100, -80, -70]) expect(r(lon)).toBeCloseTo(r(-96), 3);
    expect(t(-80) - t(-90)).toBeCloseTo(t(-110) - t(-120), 6);
    expect((t(-80) - t(-90)) * R0).toBeCloseTo(10 * 111.2 * Math.cos(39 * Math.PI / 180), -1.5);      // a kilometre is a kilometre near 39 north
  });
  it('puts town light out under every plant and campus, and nowhere else', () => {
    const q = ground.quietGround(), [x0, x1, z0, z1] = ground.GROUND.inner;
    q.set([{ x: 500, z: -200, ry: Math.PI / 2, s: 1, rect: [-20, 20, -10, 10] }]);
    const { data, width: W, height: H } = q.texture.image, read = (x: number, z: number) => data[(H - 1 - Math.floor((z - z0) / (z1 - z0) * H)) * W + Math.floor((x - x0) / (x1 - x0) * W)] / 255;
    expect(read(500, -200)).toBeGreaterThan(.7); expect(read(500, -184)).toBeGreaterThan(.53);         // turned: long in z
    expect(read(516, -200)).toBeLessThan(.4); expect(read(560, -200)).toBe(0);
  });
  it('draws the grid, the borders, the rivers and the coast as vectors, one quad a segment, in a file under 300 KB', () => {
    const file = readFileSync(new URL('../../public/textures/across/lines.bin', import.meta.url));
    expect(file.byteLength).toBeLessThan(300e3);
    const d: any = parseLines(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    const count = (k: number) => d.lines.filter((l: any) => l.kind === k).reduce((n: number, l: any) => n + l.count - 1, 0);
    expect(count(0)).toBeGreaterThan(10000); expect(count(1)).toBeGreaterThan(2000); expect(count(2)).toBeGreaterThan(4000); expect(count(3)).toBeGreaterThan(3000);
    expect(d.xz.length / 2).toBe(d.lines.reduce((n: number, l: any) => n + l.count, 0));
    // without the file (a failed load, a unit test) the map stands without its lines
    expect(acrossLines({ inner: ground.GROUND.inner }).segments).toBe(0);
    const mesh = built.scene.getObjectByName('Map lines: grid, borders, coast');
    expect(mesh.material.blendEquation).toBe(THREE.MaxEquation);              // crossings never add up to bright dots
    expect(mesh.position.y).toBe(0);
  });
  it('gives every campus the same graded ground, over its own glow and under its roads', () => {
    const pads = built.scene.getObjectByName('Campus graded pads'), halo = built.scene.getObjectByName('Campus night-light halo');
    expect(pads.count).toBe(halo.count);
    const y = (m: THREE.InstancedMesh, i: number) => m.instanceMatrix.array[16 * i + 13];
    for (let i = 0; i < pads.count; i++) {
      const lift = y(pads, i) - y(halo, i);
      expect(lift).toBeGreaterThan(0); expect(lift).toBeLessThan(0.05);
      expect(built.powerDraw[i].at[1]).toBeCloseTo(y(halo, i), 5);
    }
    expect(pads.renderOrder).toBeGreaterThan(halo.renderOrder);
  });
  it('lets the real grid stand out in the Power layer and step back in the other two', () => {
    const g = ground.acrossGround({ unit: () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), carbon: new THREE.Texture() });
    g.update('power');
    expect(g.lines.uniforms.uPower.value.w).toBeCloseTo(LINES.power.gain, 6);
    for (let i = 0; i < 200; i++) g.update('data', 0.016);
    expect(g.lines.uniforms.uPower.value.w).toBeCloseTo(LINES.power.gain * ground.LINE_BY_MODE.data, 4);
    g.update('heat', 0.016);
    expect(g.lines.uniforms.uPower.value.w).toBeCloseTo(LINES.power.gain * ground.LINE_BY_MODE.heat, 4);
    for (let i = 0; i < 200; i++) g.update('power', 0.016);
    expect(g.lines.uniforms.uPower.value.w).toBeCloseTo(LINES.power.gain, 4);
  });
  it('tints the states by grid carbon where their tags show: the Power and Heat layers, not the Data layer', () => {
    const g = ground.acrossGround({ unit: () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), carbon: new THREE.Texture() });
    const full = [ground.LOOK.carbon.amt, ground.LOOK.carbon.glow];
    g.update('power');
    expect([g.uniforms.uCarbonLook.value.x, g.uniforms.uCarbonLook.value.z]).toEqual(full);
    for (let i = 0; i < 300; i++) g.update('data', 0.016);
    expect(g.uniforms.uCarbonLook.value.x).toBeCloseTo(0, 4);
    expect(g.uniforms.uCarbonLook.value.z).toBeCloseTo(0, 4);
    for (let i = 0; i < 300; i++) g.update('heat', 0.016);
    expect(g.uniforms.uCarbonLook.value.x).toBeCloseTo(full[0], 4);
    expect(g.uniforms.uCarbonLook.value.z).toBeCloseTo(full[1], 4);
    // the tags are in the power layer's group, which the Heat layer keeps on
    expect(built.layers.power.children.some((o: any) => o.isSprite)).toBe(true);
  });
});
