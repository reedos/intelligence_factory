import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { lampShader, lampShaderFits, lampSources, stripSources, lampTable, campusLampLight, lampUniforms, ownPatch, LAMP_LIGHT } from './campus-lamplight.js';
import { nearGroundStrength, softFocusStrength, lowRoutes, LOW_ROUTES } from '../app/soft-focus.js';

const lamp = (x: number, z: number, y = 5) => ({ p: [x, y, z], w: 1 });
const camera = (at: number[], to: number[]) => { const c = new THREE.PerspectiveCamera(); c.position.set(at[0], at[1], at[2]); c.lookAt(to[0], to[1], to[2]); c.updateMatrixWorld(true); return c; };
// a renderer as far as the lamp light asks one: it makes a program per material and key, each ready when `ready` says so
const fakeRenderer = () => {
  const kept = new Map<any, { programs: Map<string, any> }>(), info = { programs: [] as any[] }, r = {
    ready: true, info, used: [] as any[], properties: { get: (m: any) => { if (!kept.has(m)) kept.set(m, { programs: new Map() }); return kept.get(m)!; } },
    compile: (of: any) => of.traverse((o: any) => {
      const key = o.material.customProgramCacheKey(), programs = r.properties.get(o.material).programs; if (programs.has(key)) return;
      const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.physical.fragmentShader, vertexShader: '' }; o.material.onBeforeCompile(shader, null);
      const program = { cacheKey: key, text: shader.fragmentShader, isReady: () => r.ready, getUniforms: () => r.used.push(key) }; programs.set(key, program); info.programs.push(program);
    }),
  };
  return r;
};
const hooks = (s: THREE.Scene, c: THREE.Camera, r: any = fakeRenderer()) => { (s.onBeforeRender as any)(r, s, c, null); return () => (s.onAfterRender as any)(r, s, c); };
// frames until the lamp light is fully up (it takes 0.6 s of the clock)
const warmUp = (s: THREE.Scene, c: THREE.Camera, light: any, r: any = fakeRenderer()) => { for (const end = performance.now() + 4000; light.shown < 1 && performance.now() < end;) hooks(s, c, r)(); return r; };

describe('how near the ground a camera is', () => {
  it('is all there at eye level and nothing from the air, at the opening view, or wherever the soft focus has begun', () => {
    expect(nearGroundStrength(20, 1.8)).toBe(1);
    expect(nearGroundStrength(1061, 274)).toBe(0);
    for (const h of [25, 30, 60]) expect(nearGroundStrength(20, h)).toBe(0);
    for (const d of [150, 300]) expect(nearGroundStrength(d, 2)).toBe(0);
    for (let d = 0; d < 700; d += 20) for (let h = 0; h < 120; h += 4) if (softFocusStrength(d, h) > 0) expect(nearGroundStrength(d, h)).toBe(0);
  });
});

describe('the 34.5 kV routes seen from the ground', () => {
  it('are as designed from 25 m up, and thin below 10 m', () => {
    for (const h of [25, 60, 274, Infinity]) expect(lowRoutes(h)).toEqual({ trail: 1, glow: 1 });
    for (const h of [0.6, 1.7, 10]) { const r = lowRoutes(h); expect(r.trail).toBeCloseTo(LOW_ROUTES.trail, 9); expect(r.glow).toBeCloseTo(LOW_ROUTES.glow, 9); }
    let last = 0; for (let h = 10; h <= 25; h++) { const { trail } = lowRoutes(h); expect(trail).toBeGreaterThanOrEqual(last); last = trail; }
  });
});

describe('the lamp term', () => {
  it('fits the standard shader of the three.js installed, and says so when it does not', () => {
    expect(lampShaderFits()).toBe(true);
    const lit = lampShader(THREE.ShaderLib.physical.fragmentShader)!;
    expect(lit).toContain('RE_Direct( directLight, geometryPosition'); expect(lit).toContain('uLampA[ 8 ]');
    expect(lampShader('void main() {}')).toBeNull();
    // a paving material's: its upright faces are lit from the ground up, and take a little back from the lit ground
    const kerb = lampShader(THREE.ShaderLib.physical.fragmentShader, true)!;
    expect(kerb).toContain('lampGround'); expect(lit).not.toContain('lampGround');
    expect(kerb).toContain(`smoothstep( ${LAMP_LIGHT.kerb[0].toFixed(2)}`); expect(LAMP_LIGHT.kerb[1]).toBeLessThan(0.15);
  });
  it('reads the lit strips off the fixtures and joins the ones that lie end to end', () => {
    const box = (w: number, d: number, x: number, z: number) => new THREE.BoxGeometry(w, .1, d).translate(x, 5, z);
    const parts = [box(8, .2, 0, 0), box(8, .2, 11, 0), box(8, .2, 60, 0), box(.3, .3, 0, 9)], g = new THREE.BufferGeometry(), at: number[] = [];
    for (const p of parts) at.push(...p.toNonIndexed().getAttribute('position').array);
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    const strips = stripSources(new THREE.Mesh(g)).sort((a, b) => a.a[0] - b.a[0]);
    expect(strips.map(s => [Math.round(s.a[0]), Math.round(s.run[0])])).toEqual([[-4, 19], [56, 8]]);
    expect(strips.every(s => s.power < 0)).toBe(true);
  });
  it('keeps the nearest lamps, each fading out before another takes its place', () => {
    const sources = lampSources(Array.from({ length: 30 }, (_, i) => lamp(i * 20, 0)));
    let last: Map<unknown, number> | null = null;
    for (let x = 100; x < 200; x += 1) {
      const table = lampTable(sources, camera([x, 1.8, 6], [x + 10, 1, 6])), now = new Map<unknown, number>(table.map((e: any) => [e.s, e.share]));
      expect(table.length).toBe(LAMP_LIGHT.slots); expect(table[0].share).toBe(1);
      if (last) for (const [s, share] of new Map([...last, ...now])) expect(Math.abs((now.get(s) ?? 0) - (last.get(s) ?? 0)), String(share)).toBeLessThan(.3);   // a step of one meter
      last = now;
    }
  });
});

describe('the campus with lamp light', () => {
  const site = (quality = {}) => {
    const scene = new THREE.Scene(), plain = new THREE.MeshStandardMaterial(), basic = new THREE.MeshBasicMaterial(), ground = new THREE.MeshStandardMaterial();
    ground.userData.campusGround = true;
    for (const m of [plain, basic, ground]) scene.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
    return { scene, plain, basic, ground, light: campusLampLight(scene, { quality, lamps: [lamp(0, 0), lamp(30, 0)] }) as any };
  };
  it('adds no light, changes no shader for any other scene, and does nothing from the air', () => {
    const { scene, plain, basic, ground, light } = site(), eye = camera([5, 1.8, 5], [0, 1, 0]), before = plain.customProgramCacheKey();
    let lights = 0; scene.traverse(o => { if ((o as any).isLight) lights++; }); expect(lights).toBe(0);
    light.near(1); warmUp(scene, eye, light);
    const done = hooks(scene, eye);
    expect(light.lit).toBe(1);                                              // the plain one: not the unlit one, not the ground
    expect(lampUniforms.uLampOn.value).toBe(1); expect(lampUniforms.uLampB.value[0].w).toBeGreaterThan(0);
    expect(plain.customProgramCacheKey()).toBe(`${before}|campus-lamps-1`);
    const shader = { uniforms: {} as any, fragmentShader: THREE.ShaderLib.physical.fragmentShader, vertexShader: '' };
    plain.onBeforeCompile(shader as any, null as any);
    expect(shader.fragmentShader).toContain('uLampTint'); expect(shader.uniforms.uLampOn).toBe(lampUniforms.uLampOn);
    expect(ground.onBeforeCompile).toBe(new THREE.MeshStandardMaterial().onBeforeCompile); expect(basic.customProgramCacheKey()).toBe(new THREE.MeshBasicMaterial().customProgramCacheKey());
    done();
    // another level drawing the same material: its program, its text, and no light
    expect(plain.customProgramCacheKey()).toBe(before); expect(lampUniforms.uLampOn.value).toBe(0);
    const other = { uniforms: {}, fragmentShader: THREE.ShaderLib.physical.fragmentShader, vertexShader: '' }; plain.onBeforeCompile(other as any, null as any);
    expect(other.fragmentShader).toBe(THREE.ShaderLib.physical.fragmentShader);
    light.near(nearGroundStrength(1061, 274)); hooks(scene, eye); expect(lampUniforms.uLampOn.value).toBe(0);
  });
  it('opens with the plain shaders, makes its own once the camera is down, and draws with none that is not ready', () => {
    const { scene, plain, light } = site(), eye = camera([5, 1.8, 5], [0, 1, 0]), high = camera([0, 274, 1000], [0, 0, 0]), renderer = fakeRenderer(), before = plain.customProgramCacheKey();
    const second = new THREE.MeshStandardMaterial(), hidden = new THREE.MeshStandardMaterial(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(), second));
    const away = new THREE.Mesh(new THREE.BoxGeometry(), hidden); away.visible = false; scene.add(away);
    const keyDrawn = (m: THREE.Material, c: THREE.Camera) => { const done = hooks(scene, c, renderer), k = m.customProgramCacheKey(); done(); return k; };
    light.near(0); for (let i = 0; i < 5; i++) expect(keyDrawn(plain, high)).toBe(before);
    expect(renderer.info.programs.length).toBe(0);                          // from the air: nothing made
    light.near(1); renderer.ready = false; const was = plain.version;
    for (let i = 0; i < 9; i++) { expect(keyDrawn(plain, eye)).toBe(before); expect(renderer.info.programs.length).toBeLessThanOrEqual(Math.max(0, i + 2 - LAMP_LIGHT.warm.frames)); expect(light.shown).toBe(0); }
    expect(renderer.info.programs.map((p: any) => p.text.includes('uLampTint'))).toEqual([true, true]);   // one for each material in the picture, with the term in
    expect(renderer.used.length).toBe(0); expect(plain.version).toBeGreaterThan(was);                     // none waited for; the plain one put back
    renderer.ready = true; warmUp(scene, eye, light, renderer);
    expect(renderer.used.length).toBe(2); expect(renderer.info.programs.length).toBe(2);
    for (const m of [plain, second, hidden]) expect(keyDrawn(m, eye)).toContain('|campus-lamps-1');
  });
  // 12/23/2026: after a change of chip generation the next campus copied the kit's steel with the term already in, added it again,
  // and everything of galvanized steel was gone: the shader declared it twice
  it('is in a shader once, however many campuses a shared material has stood in', async () => {
    const noop = () => undefined, ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
    vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
    const { ownCopy } = await import('./campus-wear.js'); vi.unstubAllGlobals();
    const steel = new THREE.MeshStandardMaterial(); steel.onBeforeCompile = (s: any) => { s.fragmentShader = `/* kit detail */ ${s.fragmentShader}`; }; steel.customProgramCacheKey = () => 'kit-detail';
    const own = steel.onBeforeCompile, eye = camera([5, 1.8, 5], [0, 1, 0]);
    const campus = (mat: THREE.Material) => { const scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(), mat)); const light = campusLampLight(scene, { lamps: [lamp(0, 0)] }) as any; light.near(1); warmUp(scene, eye, light); return scene; };
    const textOf = (scene: THREE.Scene, mat: THREE.Material) => { const done = hooks(scene, eye), s = { uniforms: {}, fragmentShader: THREE.ShaderLib.physical.fragmentShader, vertexShader: '' }, key = mat.customProgramCacheKey(); mat.onBeforeCompile(s as any, null as any); done(); return { key, times: s.fragmentShader.split('uniform float uLampOn').length - 1, detail: s.fragmentShader.includes('/* kit detail */') }; };
    const copied = steel.clone(); copied.onBeforeCompile = own; copied.customProgramCacheKey = steel.customProgramCacheKey;
    expect(textOf(campus(copied), copied)).toEqual({ key: 'kit-detail|campus-lamps-1', times: 1, detail: true });
    campus(steel);
    expect(ownPatch(steel).compile).toBe(own);
    for (let i = 0; i < 3; i++) { const c = ownCopy(steel); expect(c.onBeforeCompile).toBe(own); expect(textOf(campus(c), c)).toEqual({ key: 'kit-detail|campus-lamps-1', times: 1, detail: true }); }
    // and a copy made by hand, patch and all, is safe too
    const byHand = steel.clone(); byHand.onBeforeCompile = steel.onBeforeCompile; byHand.customProgramCacheKey = steel.customProgramCacheKey;
    expect(textOf(campus(byHand), byHand).times).toBe(1);
    // the kit's material with no patch of its own copies to one with none
    const bare = new THREE.MeshStandardMaterial(); campus(bare); expect(Object.hasOwn(ownCopy(bare), 'onBeforeCompile')).toBe(false);
  });
  it('leaves the trees of the catalog alone: they are drawn at tier 3 and below, where there is none', () => {
    const { scene, light } = site(), bark = new THREE.MeshStandardMaterial(), tree = new THREE.Mesh(new THREE.BoxGeometry(), bark), key = bark.customProgramCacheKey(); tree.userData.treeLevel = 'cat'; scene.add(tree);
    light.near(1); warmUp(scene, camera([5, 1.8, 5], [0, 1, 0]), light); expect(light.lit).toBe(1); expect(bark.customProgramCacheKey()).toBe(key);
  });
  it('is for the two best render tiers of a desktop: a phone\'s materials are not touched', () => {
    const { scene, light } = site(); light.near(1);
    const poor = fakeRenderer(); light.setTier({ dof: false }); hooks(scene, camera([5, 1.8, 5], [0, 1, 0]), poor)(); expect(light.strength()).toBe(0); expect(lampUniforms.uLampOn.value).toBe(0);
    expect(poor.info.programs.length).toBe(0);                              // and it makes no shaders there
    light.setTier({ dof: true }); expect(light.strength()).toBe(1);
    const phone = site({ mobile: true }), was = phone.scene.onBeforeRender, key = phone.plain.customProgramCacheKey();
    phone.light.near(1); expect(phone.light.strength()).toBe(0); expect(phone.scene.onBeforeRender).toBe(was); expect(phone.plain.customProgramCacheKey()).toBe(key);
  });
});
