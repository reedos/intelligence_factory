import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { TIERS } from '../app/render-quality.js';

// The campus's paving near the ground (campus-paving.js): stones and worn patches over the grain each material had.
// kit.js draws its noise textures on a canvas as it loads: a stand-in document first, then the modules.
let P: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  P = await import('./campus-paving.js');
}, 20000);
afterAll(() => vi.unstubAllGlobals());

const fresh = () => ({ uniforms: {} as Record<string, any>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const compiled = (mat: any) => { const s = fresh(); mat.onBeforeCompile(s, null); return s; };
const std = () => new THREE.MeshStandardMaterial({ color: 0x232528, roughness: 0.92 });

describe('the campus paving (campus-paving.js)', () => {
  it('draws a tile whose every channel averages one half, so far off a road is the colour it was', () => {
    const n = 256, data = P.pavingPixels(n);
    expect(data.length).toBe(n * n * 4);
    for (let c = 0; c < 4; c++) { let s = 0; for (let i = c; i < data.length; i += 4) s += data[i]; expect(Math.abs(s / (n * n) / 255 - 0.5), `channel ${c}`).toBeLessThan(0.004); }
    // stones with dark gaps between them: a wide spread of tone, not a flat grey
    let lo = 255, hi = 0; for (let i = 0; i < data.length; i += 4) { lo = Math.min(lo, data[i]); hi = Math.max(hi, data[i]); }
    expect(hi - lo).toBeGreaterThan(120);
  });
  it('draws loose stones of many sizes, one over another, about 8 pixels across', () => {
    // how far the tone keeps its likeness: down by half within a few pixels, gone by two stones' width, with no echo a
    // grid of cells would leave at its own spacing
    const n = 256, data = P.pavingPixels(n), like = (d: number) => { let s = 0, v = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = data[(y * n + x) * 4] - 127.5; s += a * (data[(y * n + (x + d) % n) * 4] - 127.5); v += a * a; } return s / v; };
    expect(like(1)).toBeGreaterThan(0.6); expect(like(4)).toBeLessThan(0.5); expect(like(16)).toBeLessThan(0.05);
    for (const d of [8, 16, 24]) expect(Math.abs(like(d)), `${d} pixels apart`).toBeLessThan(0.1);
  });
  it('draws a tile that wraps: no seam where one copy meets the next', () => {
    const n = 256, data = P.pavingPixels(n);
    for (const c of [0, 1]) {
      const step = (x0: number, x1: number) => { let s = 0; for (let y = 0; y < n; y++) s += Math.abs(data[(y * n + x0) * 4 + c] - data[(y * n + x1) * 4 + c]); return s / n; };
      expect(step(n - 1, 0), `channel ${c} across`).toBeLessThan(1.6 * Math.max(step(0, 1), step(n - 2, n - 1), 1));
      const down = (y0: number, y1: number) => { let s = 0; for (let x = 0; x < n; x++) s += Math.abs(data[(y0 * n + x) * 4 + c] - data[(y1 * n + x) * 4 + c]); return s / n; };
      expect(down(n - 1, 0), `channel ${c} down`).toBeLessThan(1.6 * Math.max(down(0, 1), down(n - 2, n - 1), 1));
    }
  });
  it('draws cracks that keep their heading, branch and thin out, on a tile that wraps', () => {
    const lines: number[][] = [], n = 256, data = P.crackPixels(n, 911, lines), { count, meters, reach } = P.PAVING.cracks;
    expect(lines.length).toBeGreaterThan(count);                       // the long ones and their branches
    for (const l of lines) {
      let gone = 0; for (let i = 2; i < l.length; i += 2) gone += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]);
      expect(Math.hypot(l[l.length - 2] - l[0], l[l.length - 1] - l[1]) / gone, 'no loops').toBeGreaterThan(0.8);
    }
    const near = (m: number) => data.reduce((s: number, v: number) => s + (v / 255 * reach < m ? 1 : 0), 0) / data.length;
    expect(near(0.06)).toBeGreaterThan(0.002); expect(near(0.06), 'few of them').toBeLessThan(0.02);
    for (let y = 0; y < n; y++) expect(Math.abs(data[y * n + n - 1] - data[y * n])).toBeLessThanOrEqual(Math.ceil(255 * meters / n / reach) + 1);   // a distance changes by no more than the step, over the seam too
    const asphalt = compiled(P.pavingMaterial(std(), 'asphalt')), gravel = compiled(P.pavingMaterial(std(), 'gravel'));
    expect(asphalt.fragmentShader.match(/texture2D\(uPavingCracks/g)?.length).toBe(1); expect(gravel.fragmentShader).not.toContain('uPavingCracks');
  });
  it('finds its hooks in three\u2019s standard shader and in the grain kit.js lays first, for asphalt and gravel', () => {
    for (const kind of ['asphalt', 'gravel']) {
      const s = compiled(P.pavingMaterial(std(), kind));
      const F = s.fragmentShader, K = P.PAVING[kind], B = P.PAVING.base[kind];
      // the grain the material had is still there, at the size and strength it had, now faded at a low view
      expect(F).toContain(`vDWPos * uDetailUnit / ${B.meters.toFixed(4)}`);
      expect(F).toContain(`dn = 0.5 + (dn - 0.5) * pvLow;\n        diffuseColor.rgb *= 1.0 + (dn - 0.5) * ${(B.amount * 2).toFixed(3)};`);
      // stones and mottle from one tile, on faces that look up, the stones only near the camera
      expect(s.uniforms.uPaving.value.isDataTexture).toBe(true);
      expect((F.match(/texture2D\(uPaving,/g) || []).length).toBe(kind === 'asphalt' ? 5 : 4);       // stones, mottle, the tile twice more, smaller; asphalt's years of use, once
      expect(F).toContain(`vDWPos.xz / ${K.stones.toFixed(4)}`);
      expect(F).toContain(`float pvStone = (pvA.r - 0.5) * pvNear * pvUp * mix(1.0, ${K.calm[0].toFixed(4)}, pvClose);`);
      expect(F).toContain('#include <normal_fragment_maps>\n        normal = normalize(normal - mat3(viewMatrix) * vec3(pvSlope.x, 0.0, pvSlope.y));');
      expect(F.includes('cameraPosition.y - vDWPos.y')).toBe(K.lift > 0);
    }
    expect(P.PAVING.asphalt.lift).toBeGreaterThan(0); expect(P.PAVING.gravel.lift).toBe(0);
    // gravel is coarser than asphalt
    expect(P.PAVING.gravel.stones).toBeGreaterThan(2 * P.PAVING.asphalt.stones);
  });
  // 12/23/2026, the second round. The judge: "Paving stones are far too big at a crouch. At 0.6 m the asphalt and the
  // substation gravel show cells 15 to 30 cm across and read as cobbles or scales. At 1.7 m it passes."
  it('reads the tile twice more up close, smaller and turned, and calms the large stones there', () => {
    const { close, middle } = P.PAVING;
    expect(close[0]).toBeLessThan(1.5); expect(close[1]).toBeGreaterThan(1.5); expect(close[1]).toBeLessThanOrEqual(3);   // takes over below about 1.5 m
    expect(middle[1]).toBeLessThanOrEqual(10);
    for (const kind of ['asphalt', 'gravel']) {
      const K = P.PAVING[kind], F = compiled(P.pavingMaterial(std(), kind)).fragmentShader;
      expect(K.fine[0], kind).toBeGreaterThanOrEqual(6); expect(K.fine[0], kind).toBeLessThanOrEqual(8);                  // cells 6 to 8 times smaller
      expect(K.mid[0], kind).toBeGreaterThan(1.5); expect(K.mid[0], kind).toBeLessThan(K.fine[0]);
      // the large ones lose over half on a road, where they are too big for grit; about a third in a yard, whose rock they are
      const most = kind === 'gravel' ? 0.7 : 0.5; expect(K.calm[0], kind).toBeLessThanOrEqual(most); expect(K.calm[1], kind).toBeLessThanOrEqual(most);
      expect(F, kind).toContain(`float pvClose = 1.0 - smoothstep(${close[0].toFixed(4)}, ${close[1].toFixed(4)}, pvFar);`);
      expect(F, kind).toContain(`/ ${(K.stones / K.fine[0]).toFixed(4)} + vec2(0.71, 0.29));`);
      expect(F, kind).toContain(`/ ${(K.stones / K.mid[0]).toFixed(4)} + vec2(0.19, 0.53));`);
      // the fine size is only ever weighted by the nearness, so it cannot crawl far off; both smaller sizes only on faces that look up
      expect(F, kind).toContain(`* ${(K.fine[1] * 2).toFixed(4)} * pvClose * pvUp);`);
      expect(F, kind).toContain(`* ${(K.fine[2] * 2).toFixed(4)} * pvClose * pvUp;`);
      expect(F, kind).not.toContain('pvR');                                                                               // no broom streaks on a road or a yard
    }
    // real sizes: asphalt's fine stones a few millimetres, the yard's middle size two to four centimetres
    const cell = (kind: string, k: string) => P.PAVING[kind].stones / P.PAVING[kind][k][0] / 64;
    expect(cell('asphalt', 'fine')).toBeLessThan(0.005); expect(cell('asphalt', 'mid')).toBeLessThan(0.012);
    expect(cell('gravel', 'mid')).toBeGreaterThan(0.018); expect(cell('gravel', 'mid')).toBeLessThan(0.04);
  });
  it('lays years of use on asphalt and concrete near the ground, and leaves the view from the air alone', () => {
    const { age, ageEye, ageFar } = P.PAVING;
    expect(ageEye[1]).toBeLessThan(100);                                       // the opening view stands 274 m up
    for (const kind of ['asphalt', 'concrete']) {
      const F = compiled(P.pavingMaterial(std(), kind)).fragmentShader;
      expect(F, kind).toContain(`smoothstep(${ageEye[0].toFixed(4)}, ${ageEye[1].toFixed(4)}, cameraPosition.y - vDWPos.y)`);
      expect(F, kind).toMatch(/diffuseColor\.rgb \*= 1\.0 \+ \(clamp\(pvG .* pvCrack\) \* pvAged;/);   // all of it behind the camera's height
      expect(age[kind][3], kind).toBeLessThan(0.03);                           // a crack is a few centimetres wide at most
    }
    // tier 3 and up: one number for them all, and the shader skips the work
    const s = compiled(P.pavingMaterial(std(), 'asphalt')); expect(s.fragmentShader).toContain('if (uPavingAge > 0.0) {');
    P.setPavingTier(TIERS[3]); expect(s.uniforms.uPavingAge.value).toBe(0); P.setPavingTier(TIERS[2]); expect(s.uniforms.uPavingAge.value).toBe(1);
    expect(ageFar[1]).toBeLessThanOrEqual(45);
    expect(age.gravel).toBeUndefined(); expect(compiled(P.pavingMaterial(std(), 'gravel')).fragmentShader).not.toContain('pvAged');
  });
  it('keeps the blue sky’s sheen off concrete near the ground, and off nothing else', () => {
    const [r, , b] = P.PAVING.sheen; expect(b).toBeLessThan(r); expect(P.PAVING.sky[2]).toBeLessThan(P.PAVING.sky[0]);
    expect(compiled(P.pavingMaterial(std(), 'concrete')).fragmentShader).toMatch(/#include <lights_fragment_end>\n\s+reflectedLight\.indirectSpecular \*= mix\(vec3\(1\.0\), .*pvAged\)/);
    for (const kind of ['asphalt', 'gravel']) expect(compiled(P.pavingMaterial(std(), kind)).fragmentShader).not.toContain('indirectSpecular *= mix');
  });
  it('gives concrete its own finish: no stones, a sandy grit and the streaks of a broom', () => {
    const K = P.PAVING.concrete, s = compiled(P.pavingMaterial(std(), 'concrete')), F = s.fragmentShader;
    expect(K.tone).toBeLessThan(0.1); expect(K.lift).toBe(0); expect(K.broom).toHaveLength(4);
    expect(K.broom[0] / K.broom[1]).toBeGreaterThan(8);                                 // the tile drawn out one way: streaks
    expect(F).toContain(`vDWPos.xz / vec2(${K.broom[0].toFixed(4)}, ${K.broom[1].toFixed(4)})`);
    expect((F.match(/texture2D\(uPaving,/g) || []).length).toBe(6);
    expect(F).toContain(`vDWPos * uDetailUnit / ${P.PAVING.base.concrete.meters.toFixed(4)}`);                              // the kit's own grain under it
    // the halls' pads keep the grain they had (2 m) under the same finish
    const pad = compiled(P.pavingMaterial(std(), 'concrete', { base: 'pad' })).fragmentShader;
    expect(pad).toContain(`vDWPos * uDetailUnit / ${P.PAVING.base.pad.meters.toFixed(4)}`); expect(pad).toContain('pvR');
    expect(P.pavingMaterial(std(), 'concrete', { base: 'pad' }).customProgramCacheKey()).not.toBe(P.pavingMaterial(std(), 'concrete').customProgramCacheKey());
  });
  it('gives the campus\u2019s own kerbs and pads a copy of the kit\u2019s concrete with that finish, and leaves the kit\u2019s alone', async () => {
    const { MAT } = await import('../kit.js');
    const scene = new THREE.Scene(), box = () => new THREE.BoxGeometry(1, 1, 1);
    const a = new THREE.Mesh(box(), MAT.concrete), b = new THREE.Mesh(box(), MAT.concrete), c = new THREE.Mesh(box(), MAT.concreteDark), d = new THREE.Mesh(box(), MAT.asphalt);
    scene.add(a, b, c, d);
    const key = MAT.concrete.customProgramCacheKey(), hook = MAT.concrete.onBeforeCompile;
    expect(P.campusConcrete(scene, { mobile: true })).toBe(0); expect(a.material).toBe(MAT.concrete);                      // a phone keeps what it had
    expect(P.campusConcrete(scene)).toBe(3);
    expect(a.material).not.toBe(MAT.concrete); expect(b.material).toBe(a.material); expect(c.material).not.toBe(a.material); expect(d.material).toBe(MAT.asphalt);
    expect(a.material.userData.campusPaving).toBe('concrete'); expect(a.material.color.getHex()).toBe(MAT.concrete.color.getHex());
    expect(c.material.color.getHex()).toBe(MAT.concreteDark.color.getHex());
    expect(compiled(a.material).fragmentShader).toContain('float pvGrit');
    // the kit's own material, which the other levels draw with, is untouched: no draw is added, only the material differs
    expect(MAT.concrete.customProgramCacheKey()).toBe(key); expect(MAT.concrete.onBeforeCompile).toBe(hook); expect(MAT.concrete.userData.campusPaving).toBeUndefined();
    expect(scene.children).toHaveLength(4);
  });
  it('changes nothing from the air: every term is around one, or fades out with height, distance or the view\u2019s angle', () => {
    const { near, low, eye } = P.PAVING;
    expect(eye[1]).toBeLessThanOrEqual(60);        // the lift is gone well below the opening view (274 m up) and the 60 m view
    expect(near[1]).toBeLessThanOrEqual(200);      // the stones are gone long before the opening view's 790 m to the nearest road
    expect(low[1]).toBeLessThanOrEqual(0.2);       // the opening view looks down at 15 degrees (0.26): the old grain is whole there
  });
  it('says so when a hook has moved, rather than leave the paving plain', () => {
    expect(() => P.patchPavingShader({ uniforms: {}, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' })).toThrow(/hooks moved/);
    const s = fresh(); P.pavingMaterial(std(), 'asphalt');   // three's shader with no grain laid first
    expect(() => P.patchPavingShader(s)).toThrow(/hooks moved/);
  });
  it('gives a phone the material it had, and each kind and device its own program', () => {
    const phone = P.pavingMaterial(std(), 'asphalt', { mobile: true }), s = compiled(phone);
    expect(s.uniforms.uPaving).toBeUndefined(); expect(s.fragmentShader).not.toContain('uPaving');
    expect(s.fragmentShader).toContain('diffuseColor.rgb *= 1.0 + (dn - 0.5) * 0.520;');   // the 3.5 m grain, as before
    const keys = new Set([phone.customProgramCacheKey(), P.pavingMaterial(std(), 'asphalt').customProgramCacheKey(), P.pavingMaterial(std(), 'gravel').customProgramCacheKey(), P.pavingMaterial(std(), 'gravel', { mobile: true }).customProgramCacheKey()]);
    expect(keys.size).toBe(4);
    expect(phone.userData.campusPaving).toBeUndefined(); expect(P.pavingMaterial(std(), 'gravel').userData.campusPaving).toBe('gravel');
  });
});
