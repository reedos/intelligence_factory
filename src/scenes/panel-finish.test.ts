import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

let PF: any, kit: any, pal: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  kit = await import('../kit.js'); pal = await import('./campus-palette.js'); PF = await import('./panel-finish.js');
});
afterAll(() => vi.unstubAllGlobals());
// three's own standard shader, as a material's onBeforeCompile receives it
const fresh = () => ({ uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const compiled = (mat: any) => { const s = fresh(); mat.onBeforeCompile(s, null); return s; };

describe('the halls\' surface finish (panel-finish.js)', () => {
  it('finds its hooks in three\'s standard shader', () => {
    const s = compiled(PF.panelFinish(new THREE.MeshStandardMaterial(), PF.SHELL_WALL));
    expect(s.vertexShader).toContain('vPfPos = pfp.xyz');
    expect(s.fragmentShader).toContain('diffuseColor.rgb *= pfTone');
    expect(s.fragmentShader).toContain('#include <roughnessmap_fragment>\n    roughnessFactor = clamp(roughnessFactor + pfRough');
    expect(s.fragmentShader).toContain('normal = normalize(normal + mat3(viewMatrix) * pfBump)');
    expect(s.uniforms.uPfNoise).toBeDefined();       // the walls drift
    expect(s.uniforms.uPfWeather).toBeUndefined();   // and carry no weather indoors
  });
  it('goes on after the kit\'s surface detail, keeping it', () => {
    const mat = PF.panelFinish(kit.surfaceDetail(new THREE.MeshStandardMaterial(), { meters: 2, amount: 0.18, roughness: 0.16 }), PF.HALL_PAD);
    const s = compiled(mat);
    expect(s.fragmentShader).toContain('uDetailUnit');
    expect(s.fragmentShader).toContain('pfSm');
    expect(mat.customProgramCacheKey()).toMatch(/^detail-.*\|panel-finish-/);
  });
  it('goes on after a campus palette, whose roughness line replaces three\'s chunk', () => {
    const B = new kit.Builder(), a = new THREE.MeshStandardMaterial({ color: 0x223344 }), b = new THREE.MeshStandardMaterial({ color: 0x889900 });
    a.name = 'Hall graphite wall panels'; b.name = 'Service recess';
    B.box(1, 1, 1, a, 0, 0, 0); B.box(1, 1, 1, b, 2, 0, 0);
    for (const [mat, parts] of B.parts) for (const g of parts) PF.tagFinish(g, PF.HALL_FINISHES[mat.name] || 0);
    pal.palette(B);
    const [pm] = [...B.parts.keys()];
    expect(pm.userData.ifxPalette).toBe(true);
    const s = compiled(PF.panelFinish(pm, PF.hallFacade(13.5)));
    expect(s.vertexShader).toContain('attribute float ifxFinish;');
    expect(s.fragmentShader).toContain('float roughnessFactor = vIfxRM.x;\n    roughnessFactor = clamp(roughnessFactor + pfRough');
    expect(s.uniforms.uPfWeather).toBeDefined();
    // the parts still merge: every one carries the strength, the wall its own and the rest none
    const [, geo] = [...B.geometries()][0];
    expect([...new Set(geo.attributes.ifxFinish.array as Float32Array)].sort()).toEqual([0, 1]);
    // a taller building is another program (its streaks start higher), the same one compiles once
    expect(pm.customProgramCacheKey()).toContain('ifx-campus-palette|panel-finish-');
    const tall = PF.panelFinish(new THREE.MeshStandardMaterial(), PF.hallFacade(18)), same = PF.panelFinish(new THREE.MeshStandardMaterial(), PF.hallFacade(18));
    expect(tall.customProgramCacheKey()).toBe(same.customProgramCacheKey());
    expect(tall.customProgramCacheKey()).not.toBe(PF.panelFinish(new THREE.MeshStandardMaterial(), PF.hallFacade(13.5)).customProgramCacheKey());
  });
  it('says so when a three update moves a hook, instead of leaving the walls plain', () => {
    const mat = PF.panelFinish(new THREE.MeshStandardMaterial(), PF.SHELL_DECK);
    expect(() => mat.onBeforeCompile({ uniforms: {}, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' }, null)).toThrow('panel finish: shader hooks moved');
  });
  it('names finishes the hall model really has', () => {
    // the strengths are looked up by the Blender materials' names: a rename there would drop the finish without a word
    const b = readFileSync(new URL('../../public/models/campus-architecture.glb', import.meta.url));
    const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    const names = new Set(json.materials.map((m: any) => m.name));
    for (const name of Object.keys(PF.HALL_FINISHES)) expect(names.has(name), name).toBe(true);
  });
  it('draws a weather tile that is mostly clean wall, with dust around one half', () => {
    const n = 128, px = PF.weatherPixels(n);
    let streaked = 0, dust = 0;
    for (let i = 0; i < n * n; i++) { if (px[i * 4] > 12) streaked++; dust += px[i * 4 + 1]; }
    expect(streaked / (n * n)).toBeGreaterThan(0.02);
    expect(streaked / (n * n)).toBeLessThan(0.5);
    expect(dust / (n * n) / 255).toBeGreaterThan(0.4);
    expect(dust / (n * n) / 255).toBeLessThan(0.6);
    expect(PF.weatherPixels(n)).toEqual(px);          // the same tile every time
  });
});
