import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { TIERS } from '../app/render-quality.js';

let W: any, FE: any, PF: any, kit: any, pal: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  kit = await import('../kit.js'); pal = await import('./campus-palette.js'); W = await import('./campus-wear.js'); FE = await import('./campus-fence.js'); PF = await import('./panel-finish.js');
});
afterAll(() => vi.unstubAllGlobals());
const fresh = () => ({ uniforms: {} as Record<string, any>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const compiled = (mat: any) => { const s = fresh(); mat.onBeforeCompile(s, null); return s; };

describe('wear near the camera (campus-wear.js)', () => {
  it('finds its hooks in three\'s shader, on a plain material, after the kit\'s surface detail and after a palette', () => {
    const wear = W.campusWear();
    const plain = compiled(wear.put(new THREE.MeshStandardMaterial(), {}));
    expect(plain.fragmentShader).toContain('roughnessFactor + wearRough');
    expect(plain.uniforms.uWearRange).toBe(wear.range);
    const detailed = compiled(wear.put(kit.surfaceDetail(new THREE.MeshStandardMaterial(), { meters: 2, amount: 0.2, roughness: 0.1 }), { foot: 0.2 }));
    expect(detailed.fragmentShader).toContain('uDetailUnit'); expect(detailed.fragmentShader).toContain('float wearNear');
    const B = new kit.Builder(), a = new THREE.MeshStandardMaterial({ color: 0x223344 }), b = new THREE.MeshStandardMaterial({ color: 0x889900 });
    B.box(1, 1, 1, a, 0, 0, 0); B.box(1, 1, 1, b, 2, 0, 0); pal.palette(B);
    const [pm] = [...B.parts.keys()], s = compiled(wear.put(pm, {}));
    expect(s.fragmentShader).toContain('float metalnessFactor = vIfxRM.y;\n    metalnessFactor *=');
    // a three update that moved any one of the hooks is reported, not passed over
    const o = plain && wear.put(new THREE.MeshStandardMaterial(), {}).userData.campusWear;
    for (const [part, hook] of [['vertexShader', 'begin_vertex'], ['fragmentShader', 'color_fragment'], ['fragmentShader', 'roughnessmap_fragment'], ['fragmentShader', 'metalnessmap_fragment'], ['fragmentShader', 'lights_fragment_end']]) {
      const s = fresh() as any; s[part] = s[part].replace(`#include <${hook}>`, '');
      expect(() => W.patchWearShader(s, o, wear.range), hook).toThrow('hooks moved');
    }
  });
  it('keeps the sun’s glint under a ceiling near the camera, so an edge does not burst into a white ball', () => {
    const F = compiled(W.campusWear().put(new THREE.MeshStandardMaterial(), {})).fragmentShader;
    expect(F).toMatch(/#include <lights_fragment_end>\s+\{ float wearShine = .*directSpecular \/= 1\.0 \+ wearNear \* wearShine/);
  });
  it('gives glass panes that reflect the sky only where they are asked for, inside the near range, and never where the finish is not glass', () => {
    const wear = W.campusWear(), wall = compiled(wear.put(new THREE.MeshStandardMaterial(), { ...W.WEAR_TRIM, glass: { ...W.WEAR_GLASS, x: -40 } })), plain = compiled(wear.put(new THREE.MeshStandardMaterial(), W.WEAR_TRIM));
    expect(plain.fragmentShader).not.toContain('wearSky');
    expect(wall.fragmentShader).toMatch(/roughness < uWearGl\.w/);
    expect(wall.fragmentShader).toMatch(/totalEmissiveRadiance \+= wearSky\(.*\* wearNear;/);
    // three declares the light it is added to before the color chunk the wear follows
    expect(wall.fragmentShader.indexOf('vec3 totalEmissiveRadiance')).toBeLessThan(wall.fragmentShader.indexOf('totalEmissiveRadiance += wearSky'));
    expect(wall.uniforms.uWearGo.value.x).toBe(-40);
    // the panes line up with the mullions, which stand every 3 m, and the reflected sky keeps the sky's own colours
    expect(3 % W.WEAR_GLASS.pane[0]).toBe(0);
  });
  it('is a different program on plain finishes, on the water tanks and on glass', () => {
    const wear = W.campusWear(), tanks = { ...W.WEAR_TANKS, at: [[0, 0], [30, 0]] };
    const keys = [{}, { foot: 0.2 }, { foot: 0.2, tanks }, { foot: 0.2, glass: { ...W.WEAR_GLASS, x: 0 } }, { glass: { ...W.WEAR_GLASS, x: 0 } }].map(o => wear.put(new THREE.MeshStandardMaterial(), o).customProgramCacheKey());
    expect(new Set(keys).size).toBe(5);
  });
  it('is nothing from the opening view, and off at render tiers 3 and up', () => {
    const wear = W.campusWear();
    expect(W.WEAR_RANGE[1]).toBeLessThanOrEqual(300);          // the opening view stands 700 m and more from everything
    for (const t of [0, 1, 2]) { wear.setTier(TIERS[t]); expect(wear.range.value.y).toBe(W.WEAR_RANGE[1]); }
    for (const t of [3, 4]) { wear.setTier(TIERS[t]); expect(wear.range.value.y).toBeLessThan(0); }
  });
  it('leaves a phone\'s materials, the kit\'s own materials and glass alone', () => {
    const phone = W.campusWear({ mobile: true }), m = new THREE.MeshStandardMaterial(), before = m.onBeforeCompile;
    phone.put(m, {}); expect(m.onBeforeCompile).toBe(before);
    const glass = new THREE.MeshStandardMaterial({ transparent: true }); W.campusWear().put(glass, {}); expect(glass.userData.campusWear).toBeUndefined();
    const steel = new THREE.MeshStandardMaterial(), other = new THREE.MeshStandardMaterial(), B = new kit.Builder();
    B.box(1, 1, 1, steel, 0, 0, 0); B.box(1, 1, 1, other, 0, 0, 0);
    W.campusWear().builders([B], { galv: steel });
    expect(steel.userData.campusWear).toBeUndefined();
    expect([...B.parts.keys()].some((k: any) => k !== steel && k.userData.campusWear)).toBe(true);
    expect(B.parts.has(other)).toBe(true);
  });
  it('patches a material once however many units share it, and shares one program between numbers', () => {
    const wear = W.campusWear(), m = new THREE.MeshStandardMaterial();
    wear.put(m, {}); const key = m.customProgramCacheKey(); wear.put(m, {}); expect(m.customProgramCacheKey()).toBe(key);
    const n = new THREE.MeshStandardMaterial(); wear.put(n, { tile: 3, dust: 0.1 }); expect(n.customProgramCacheKey()).toBe(key);
  });
});

describe('the halls near the camera (panel-finish.js)', () => {
  it('adds nothing without a range, and every extra is scaled by the distance with one', () => {
    const far = compiled(PF.panelFinish(new THREE.MeshStandardMaterial(), PF.hallFacade(13.5)));
    expect(far.uniforms.uPfNear).toBeUndefined(); expect(far.fragmentShader).toContain('float pfNear = 0.0;'); expect(far.fragmentShader).not.toContain('pfPl');
    const range = { value: new THREE.Vector2(70, 300) }, near = compiled(PF.panelFinish(new THREE.MeshStandardMaterial(), PF.hallFacade(13.5, range)));
    expect(near.uniforms.uPfNear).toBe(range);
    expect(near.fragmentShader).toMatch(/float pfPl = pfVert \* pfNear/);
    expect(near.fragmentShader).toMatch(/pfSoil = clamp\(.*\* pfNear;/);
    expect(near.fragmentShader).toMatch(/float pfDrip = .*\* pfNear;/);
  });
});

describe('the fences\' chain-link (campus-fence.js)', () => {
  const steel = () => kit.surfaceDetail(new THREE.MeshStandardMaterial({ color: 0x9ba3ab }), { meters: 1, amount: 0.1, roughness: 0.1 });
  it('is a veil to the stage: no depth, and opacity under 0.6', () => {
    const { fabric } = FE.campusFence(steel());
    expect(fabric.transparent && fabric.opacity < 0.6 && !fabric.depthWrite).toBe(true);
    const s = compiled(fabric); expect(s.fragmentShader).toContain('fenceWire'); expect(s.fragmentShader).toContain('fenceBar');
  });
  it('hands the rails to the panel only where the panel draws them, and takes both back at tier 3', () => {
    const base = steel(), F = FE.campusFence(base), s = compiled(F.rail);
    expect(s.fragmentShader).toContain('uDetailUnit');                       // the steel's own detail is kept
    expect(F.rail).not.toBe(base); expect(s.uniforms.uFenceOn.value).toBe(1);
    // the panel's rails are fully in before the bars go, and still full where the bars return
    expect(FE.FENCE.railsFrom[0]).toBeLessThan(FE.FENCE.railsFrom[1]); expect(FE.FENCE.railsTo[0]).toBeLessThan(FE.FENCE.railsTo[1]);
    F.setTier(TIERS[3]); expect(F.fabric.visible).toBe(false); expect(s.uniforms.uFenceOn.value).toBe(0);
    F.setTier(TIERS[2]); expect(F.fabric.visible).toBe(true); expect(s.uniforms.uFenceOn.value).toBe(1);
  });
  it('gives a phone the plain steel and no fabric', () => {
    const m = steel(), F = FE.campusFence(m, { mobile: true }); expect(F.fabric).toBeNull(); expect(F.rail).toBe(m); F.setTier(TIERS[0]);
  });
  it('draws one panel of two triangles a span, from the ground past the top rail', () => {
    const B = new kit.Builder(), { fabric } = FE.campusFence(steel()); FE.fencePanel(B, fabric, 0, 0, 100, 0);
    const [, geo] = [...B.geometries()][0]; geo.computeBoundingBox();
    expect((geo.index ? geo.index.count : geo.attributes.position.count) / 3).toBe(2);
    expect(geo.boundingBox.min.y).toBeCloseTo(FE.FENCE.foot); expect(geo.boundingBox.max.y).toBeCloseTo(FE.FENCE.top + FE.FENCE.head);
    expect(geo.boundingBox.max.x - geo.boundingBox.min.x).toBeCloseTo(100);
  });
});

describe('shapes that read wrong from eye level', () => {
  it('a painted line is one flat sheet that looks up: no sides, no bevel, nothing to read as a plank', async () => {
    const { paintLine } = await import('./campus-roads.js'), B = new kit.Builder(); paintLine(B, .12, 4.6, 3, .3, 7, .4);
    const [g] = [...B.parts.values()][0] as any[], n = g.attributes.normal; g.computeBoundingBox();
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeCloseTo(1, 3);
    expect((g.index ? g.index.count : n.count) / 3).toBe(2);
    expect(g.boundingBox.max.y).toBeCloseTo(.3); expect(g.boundingBox.min.y).toBeCloseTo(.3);     // over the paving, far enough for the depth of the air view
    // each corner knows the way out to its own edge, square to the line and half its width long: the shader widens it by that
    const p = g.attributes.position, q = g.attributes.aAcross; expect(q.count).toBe(p.count);
    for (let i = 0; i < q.count; i++) { expect(Math.hypot(q.getX(i), q.getY(i))).toBeCloseTo(.06, 5); expect((p.getX(i) - 3) * q.getX(i) + (p.getZ(i) - 7) * q.getY(i)).toBeCloseTo(.06 * .06, 5); }
    // a phone keeps the thin box it had, every side lit as the top
    const M = new kit.Builder(); paintLine(M, .12, 4.6, 3, .3, 7, .4, { mobile: true }); const h = ([...M.parts.values()][0] as any[])[0]; expect(h.attributes.aAcross).toBeUndefined(); expect(h.attributes.normal.getY(0)).toBe(1); h.computeBoundingBox(); expect(h.boundingBox.min.y).toBeCloseTo(.272);
  });
  it('the paint finds its hooks in three’s standard shader, and is the paint it was from the air', async () => {
    const { linePaint, LINE } = await import('./campus-roads.js'), m = linePaint(), s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(s, null as any); expect(m.color.getHex()).toBe(kit.MAT.paint.color.getHex()); expect(s.uniforms.uLineView.value).toBe(m.userData.view);
    expect(s.vertexShader).toContain('transformed += lineA * (grow - 1.0)'); expect(s.fragmentShader).toContain('diffuseColor.rgb *= mix(1.0, vLine'); expect(LINE.far[1]).toBeLessThan(400);
  });
  it('a fuel tank’s shell looks out all round, whichever way the file had it, and its fittings are left alone', async () => {
    const { outwardTankShell } = await import('./campus-blender-catalog.js') as any, T = { radius: 1.83, centre: 3.08, half: 8.65, deep: .5 };
    const profile = [[0, -9.15], [.83, -9.1], [1.41, -8.95], [1.7, -8.77], [1.83, -8.65], [1.83, 8.65], [1.7, 8.77], [1.41, 8.95], [.83, 9.1], [0, 9.15]].map(([r, z]) => new THREE.Vector2(r, z));
    const inward = new THREE.LatheGeometry(profile, 32).rotateX(Math.PI / 2).translate(0, T.centre, 0), band = new THREE.CylinderGeometry(1.842, 1.842, .05, 32, 1, true).rotateX(Math.PI / 2).translate(0, T.centre, 0);
    const out = (g: any) => { const p = g.attributes.position, q = g.attributes.normal, ix = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let good = 0, all = 0;
      for (let t = 0; t < ix.count; t += 3) { const [i, j, k] = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)]; a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j).sub(a); c.fromBufferAttribute(p, k).sub(a); b.cross(c); if (b.length() < 1e-9) continue; all++; a.sub(new THREE.Vector3(0, T.centre, Math.max(-T.half, Math.min(T.half, a.z)))); if (b.dot(a) >= -1e-9 && a.x * q.getX(i) + a.y * q.getY(i) + a.z * q.getZ(i) >= 0) good++; } return good / all; };
    for (const g of [inward, (() => { const h = inward.clone(), ix = h.index as any; for (let t = 0; t < ix.count; t += 3) { const s = ix.getX(t + 1); ix.setX(t + 1, ix.getX(t + 2)); ix.setX(t + 2, s); } return h; })()]) { outwardTankShell(g); expect(out(g)).toBe(1); expect(outwardTankShell(g)).toBe(0); }
    const was = [...band.attributes.normal.array]; expect(outwardTankShell(band)).toBe(0); expect([...band.attributes.normal.array]).toEqual(was);
  });
});
