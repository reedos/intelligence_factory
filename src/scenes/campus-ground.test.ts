import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';

// 12/22/2026 (Reed): the campus from near the ground read as a model on a flat green sheet. The ground is grass now, in
// world space, and from the air it must still be the colour it was.
let G: any, campus: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  G = await import('./campus-ground.js'); campus = await import('./campus.js');
});
afterAll(() => vi.unstubAllGlobals());
const fresh = () => ({ uniforms: {} as Record<string, any>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
const compiled = (mat: any) => { const s = fresh(); mat.onBeforeCompile(s, null); return s; };
const channelMeans = (data: Uint8Array) => [0, 1, 2, 3].map(c => { let s = 0; for (let i = c; i < data.length; i += 4) s += data[i]; return s / (data.length / 4) / 255; });

describe('the campus ground (campus-ground.js)', () => {
  it('finds its hooks in three\'s standard shader, for every kind of ground', () => {
    for (const kind of ['terrain', 'meadow', 'lawn']) {
      const s = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind }));
      expect(s.vertexShader, kind).toContain('vGrPos = (modelMatrix * grp).xyz');
      expect(s.fragmentShader, kind).toContain('diffuseColor.rgb = gCol');
      expect(s.fragmentShader, kind).toContain('#include <normal_fragment_maps>\n    normal = normalize(normal - mat3(viewMatrix) * vec3(gSlope.x, 0.0, gSlope.y));');
      expect(s.uniforms.uGrPatch.value.isDataTexture && s.uniforms.uGrBlade.value.isDataTexture, kind).toBe(true);
    }
    // three's shader moved under it: say so, rather than draw a plain ground
    expect(() => G.patchGroundShader({ uniforms: {}, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' })).toThrow(/hooks moved/);
  });
  it('gives each kind and each device its own program', () => {
    const keys = new Set();
    for (const kind of ['terrain', 'meadow', 'lawn']) for (const mobile of [false, true]) keys.add(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind, mobile }).customProgramCacheKey());
    expect(keys.size).toBe(6);
  });
  it('mows the lawns and leaves the meadow rough', () => {
    const lawn = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind: 'lawn' })).fragmentShader;
    const meadow = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind: 'meadow' })).fragmentShader;
    expect(lawn).toContain('gBand'); expect(meadow).not.toContain('gBand');        // mowing stripes
    expect(meadow).toContain('gBare'); expect(lawn).not.toContain('gBare');        // bare spots
    expect(lawn).toContain('float gLawn = smoothstep(0.0800, 0.1700, vGrPos.y)'); // a bed's rim is meadow, so no outline
    expect(meadow).toContain('float gLawn = 0.0;');
    expect(G.GROUND.lawnWild).toBeLessThan(0.5);
    expect(G.GROUND.blade.lawn[0]).toBeLessThan(G.GROUND.blade.meadow[0]);         // finer blades
  });
  it('calms the patches with distance, so the view from the air keeps the old tone patch by patch', () => {
    const [near, far, floor] = G.GROUND.air;
    expect(near).toBeGreaterThanOrEqual(150); expect(far).toBeLessThanOrEqual(800);   // full at eye level; calm by the opening view's 600 m and more
    expect(floor).toBeGreaterThan(0); expect(floor).toBeLessThanOrEqual(0.4);
    for (const kind of ['terrain', 'meadow', 'lawn']) for (const mobile of [false, true]) {
      const f = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind, mobile })).fragmentShader;
      expect(f, kind).toContain(`smoothstep(${near.toFixed(4)}, ${far.toFixed(4)}, gFar)) * gLow;`);
      expect(f, kind).toMatch(/gWild \* gAir;/);                                // the clumps
      expect(f, kind).toMatch(/float gDry = \(.*\) \* gAir;/);                   // the dry and green stretches
    }
  });
  it('gives the grass tufts between the standing blades and the clumps: a share of them on a lawn, none on a phone', () => {
    const frag = (kind: string, mobile = false) => compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind, mobile })).fragmentShader;
    for (const kind of ['terrain', 'meadow', 'lawn']) {
      expect(frag(kind), kind).toContain(`gCol *= 1.0 + (gC.r - 0.5) * ${G.GROUND.tuft.toFixed(4)} * gTuft;`);
      expect(frag(kind), kind).toContain('gSlope += vec2(gC.a - 0.5, 0.5 - gC.b)');
      expect(frag(kind), kind).toContain(`float gTuft = mix(1.0, ${G.GROUND.lawnTuft.toFixed(4)}, gLawn) * gLow;`);
      expect((frag(kind).match(/texture2D\(uGrPatch/g) || []).length, kind).toBe(3);   // the meadow reads no more than it did for its bare spots
    }
    expect(G.GROUND.lawnTuft).toBeLessThan(0.6);                                        // a lawn is mown
    expect(frag('meadow', true)).not.toContain('gC.'); expect(frag('lawn', true)).not.toContain('gC.');
  });
  it('gives a phone the patches alone: two lookups, no blades, no relief, no bare spots', () => {
    const s = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind: 'meadow', mobile: true }));
    expect(s.uniforms.uGrBlade).toBeUndefined();
    expect(s.fragmentShader).not.toContain('uGrBlade');
    expect(s.fragmentShader).not.toContain('gSlope.x, 0.0');
    expect(s.fragmentShader).not.toContain('gBare');
    expect((s.fragmentShader.match(/texture2D\(uGrPatch/g) || []).length).toBe(2);
    expect(s.uniforms.uGrPatch.value.image.width).toBe(256);
  });
  it('draws tiles whose every channel averages one half, so far off the ground is the colour it was', () => {
    for (const [name, data, n] of [['patch', G.patchPixels(256), 256], ['blade', G.bladePixels(512), 512]] as [string, Uint8Array, number][]) {
      expect(data.length, name).toBe(n * n * 4);
      for (const m of channelMeans(data)) expect(Math.abs(m - 0.5), name).toBeLessThan(0.004);
      // and they are not flat: there is something to see near to
      let lo = 255, hi = 0; for (let i = 0; i < data.length; i += 4) { lo = Math.min(lo, data[i]); hi = Math.max(hi, data[i]); }
      expect(hi - lo, name).toBeGreaterThan(120);
    }
  });
  it('draws tiles that wrap: no seam where one copy meets the next', () => {
    const n = 256, data = G.patchPixels(n);
    // the step across the tile's edge is no bigger than the steps beside it
    const step = (x0: number, x1: number) => { let s = 0; for (let y = 0; y < n; y++) s += Math.abs(data[(y * n + x0) * 4] - data[(y * n + x1) * 4]); return s / n; };
    expect(step(n - 1, 0)).toBeLessThan(1.6 * Math.max(step(0, 1), step(n - 2, n - 1)));
    const down = (y0: number, y1: number) => { let s = 0; for (let x = 0; x < n; x++) s += Math.abs(data[(y0 * n + x) * 4] - data[(y1 * n + x) * 4]); return s / n; };
    expect(down(n - 1, 0)).toBeLessThan(1.6 * Math.max(down(0, 1), down(n - 2, n - 1)));
  });
  it('draws the meadow\'s picture as before: one green, fading out at the quad\'s edge', () => {
    const w = 512, h = 256, data = G.meadowPixels(w, h), at = (i: number, j: number) => [...data.slice((j * w + i) * 4, (j * w + i) * 4 + 4)];
    expect(at(0, 100)[3]).toBe(0); expect(at(511, 100)[3]).toBeLessThan(20); expect(at(200, 255)[3]).toBe(0);
    const mid = at(256, 128); expect(mid[3]).toBe(255);
    expect(Math.abs(mid[0] - 48)).toBeLessThanOrEqual(5); expect(mid[1] - mid[0]).toBe(19); expect(mid[2] - mid[0]).toBe(10);
    // the same wave the canvas drew, row for row (a canvas's first row is the picture's top)
    const x = 300, y = 90, v = Math.round(48 + Math.sin(x * .071 + y * .12) * Math.sin(y * .047 - x * .035) * 5);
    expect(at(x, h - 1 - y)[0]).toBe(v);
  });
  it('lays the terrain and the meadow, the meadow before every other see-through thing', () => {
    const scene = new THREE.Scene(), map = new THREE.Texture();
    const { ground, meadow } = G.campusGround(scene, { terrainMap: map });
    expect(ground.material.map).toBe(map); expect(ground.receiveShadow && meadow.receiveShadow).toBe(true);
    expect(ground.material.userData.campusGround.kind).toBe('terrain'); expect(meadow.material.userData.campusGround.kind).toBe('meadow');
    expect(meadow.name).toBe('Feathered campus meadow');
    expect(meadow.position.toArray()).toEqual([-70, 0.08, -40]);
    expect([meadow.geometry.parameters.width, meadow.geometry.parameters.height]).toEqual([1160, 660]);
    // the lamp pools, the contact shade and the power glow lie on it and write no depth: it must come first and write none
    expect(meadow.material.transparent).toBe(true); expect(meadow.material.depthWrite).toBe(false); expect(meadow.renderOrder).toBeLessThan(0);
  });
  it('grows blades near a low camera only: on a desktop, at the two best tiers, a quarter of a million triangles at most', async () => {
    const { TIERS } = await import('../app/render-quality.js');
    const scene = new THREE.Scene(), map = new THREE.Texture();
    const g = G.campusGround(scene, { terrainMap: map }), b = g.blades, R = G.GROUND.ring;
    expect(b.name).toBe('Campus grass blades'); expect(scene.children).toContain(b.parent);
    expect(b.geometry.index.count).toBe(3);                                  // a blade is one triangle
    expect(b.geometry.instanceCount).toBe(R.count[0] + R.count[1] + R.count[2]);
    // with the tall grass (two triangles a blade) the two draws stay inside a quarter of a million triangles a frame
    expect(b.geometry.instanceCount + 2 * g.tall.geometry.instanceCount).toBeLessThanOrEqual(250000);
    expect(b.geometry.attributes.aBlade.count).toBe(b.geometry.instanceCount);
    // lit as the ground is and shadowed by what stands on it; it throws no shadow, takes no click, and stays out of the
    // depth the soft focus reads
    expect(b.material.isMeshStandardMaterial).toBe(true); expect(b.material.userData.campusGround.kind).toBe('blade');
    expect(b.receiveShadow).toBe(true); expect(b.castShadow).toBe(false); expect(b.frustumCulled).toBe(false);
    const hits: any[] = []; b.raycast(new THREE.Raycaster(), hits); expect(hits).toEqual([]);
    // 12/23/2026 (the merge with the grounding package): drawn last of the solid things, each pixel marked in the
    // stencil, so the shade painted on the ground under people and poles can be laid over the blades too
    expect([b.material.stencilWrite, b.material.stencilRef, b.material.stencilFunc, b.material.stencilZPass]).toEqual([true, R.mark, THREE.AlwaysStencilFunc, THREE.ReplaceStencilOp]);
    expect(b.renderOrder).toBeGreaterThan(1);                                // signs and decals on equipment are at 1
    // under the contact shade round the halls (0.17 m) and the paving (0.19 m), so neither needs a mask
    expect(R.cap).toBeLessThan(0.17); expect(R.cap).toBeGreaterThan(G.GROUND.meadow.y);
    expect(R.capOff).toBeLessThan(0.15);                                     // a bigger campus's further pads, off the meadow
    // drawn only for a low camera: the opening view and every view from the air pay nothing for it
    const camera = new THREE.PerspectiveCamera();
    const drawn = (y: number) => { camera.position.set(0, y, 0); (scene.onBeforeRender as any)(null, scene, camera); return b.visible; };
    expect(b.visible).toBe(false);
    expect([1.7, R.high - 0.1, R.high, 60, 900].map(drawn)).toEqual([true, true, false, false, false]);
    expect(TIERS.map((t: any) => { g.setRenderTier(t); return drawn(1.7); })).toEqual(TIERS.map((_: any, i: number) => i < 2));
    g.setRenderTier(TIERS[0]);
    // the depth passes (soft focus, contact darkening) draw with their own material, which knows nothing of blades:
    // they must not draw them, though the render they make runs the same hook
    const { withHardwareDepth } = await import('../app/hardware-depth.js');
    const shown = () => { let o = b, v = true; while (o) { v = v && o.visible; o = o.parent; } return v; };
    expect(drawn(1.7) && shown()).toBe(true);
    expect(withHardwareDepth(scene, () => { drawn(1.7); return shown(); })).toBe(false);
    expect(drawn(1.7) && shown()).toBe(true);
    const s = compiled(b.material);
    expect(s.vertexShader).toContain('transformed = grVert'); expect(s.vertexShader).toContain(`smoothstep(${R.low.toFixed(4)}, ${R.high.toFixed(4)}, cameraPosition.y)`);
    expect(s.fragmentShader).toContain('vGrBlade.x'); expect(s.fragmentShader).toContain('normal = normalize(vNormal);');
    expect(s.uniforms.uGrTerrain.value).toBe(map);
    expect(b.material.customProgramCacheKey()).toBe('campus-ground-5-blade-full');
    // a phone has none, and can still be told a tier
    const phone = G.campusGround(new THREE.Scene(), { terrainMap: map, mobile: true });
    expect(phone.blades).toBeNull(); expect(() => phone.setRenderTier(TIERS[0])).not.toThrow();
  });
  it('fades the clumps, patches and tufts where the view is within a few degrees of the ground, on every kind and device', () => {
    // seen that low a patch a metre across is a streak a pixel tall, and a field of streaks read as water (12/23/2026)
    const [lo, hi, floor] = G.GROUND.low;
    expect(hi).toBeLessThanOrEqual(0.2);       // the opening view looks down at 15 degrees (0.26): nothing changes there
    expect(lo).toBeGreaterThan(0); expect(lo).toBeLessThan(hi); expect(floor).toBeGreaterThan(0.2); expect(floor).toBeLessThan(0.5);
    for (const kind of ['terrain', 'meadow', 'lawn']) for (const mobile of [false, true]) {
      const f = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind, mobile })).fragmentShader;
      expect(f, kind).toContain(`float gLow = mix(${floor.toFixed(4)}, 1.0, smoothstep(${lo.toFixed(4)}, ${hi.toFixed(4)}, abs(gTo.y) / gFar));`);
      if (!mobile) expect(f, kind).toMatch(/gWild \* gLow;/);   // the clumps' relief
    }
  });
  it('stands three squares of blades round the camera, the third sparse and wide, and stirs them with the wind', () => {
    const scene = new THREE.Scene(), g = G.campusGround(scene, { terrainMap: new THREE.Texture() }), b = g.blades, R = G.GROUND.ring;
    expect(R.tiles).toHaveLength(3); expect(R.count).toHaveLength(3); expect(R.width).toHaveLength(3);
    expect(R.tiles[2]).toBeGreaterThanOrEqual(60);                               // past the line the blades used to end on, 24 m out
    expect(R.count[2] / R.tiles[2] ** 2).toBeLessThan(R.count[1] / R.tiles[1] ** 2 / 10);   // sparse
    expect(R.width[2]).toBeGreaterThan(R.width[1]);
    const at = b.geometry.attributes.aBlade, rings = [0, 0, 0];
    for (let i = 0; i < at.count; i++) rings[at.getW(i)]++;
    expect(rings).toEqual(R.count);
    const s = compiled(b.material), V = s.vertexShader, F = s.fragmentShader;
    expect(V).toContain(`aBlade.w < 1.5 ? ${R.tiles[1].toFixed(4)} : ${R.tiles[2].toFixed(4)}`);
    // a blade held wider than it is, one near the square's edge and one far off all lose their own tone...
    expect(V).toContain('grTrue / grHeld * smoothstep(0.0, 0.6, grEdge)');
    expect(V).toContain(`smoothstep(${R.far[0].toFixed(4)}, ${R.far[1].toFixed(4)}, grFar)`);
    // ...down to the colour of the ground under them, and read the tiles blurred as far as they stand
    expect(F).toContain('gCol *= mix(vec3(1.0), vGrBlade.x * vGrBlade.z * vGrTint, vGrBlade.w);');
    expect((F.match(/textureLod\(uGrBlade/g) || []).length).toBe(2); expect(F).not.toContain('texture2D(uGrBlade');
    expect((F.match(/textureLod\(uGrPatch/g) || []).length).toBe(1);
    // the ground itself still lets the card choose its mipmaps
    const meadow = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind: 'meadow' })).fragmentShader;
    expect(meadow).not.toContain('textureLod'); expect(meadow).not.toContain('vGrBlade');
    // the wind: one clock, moved only by update(); a build that is never told the time stands still
    expect(R.sway).toBeGreaterThan(0.05); expect(R.sway).toBeLessThan(0.3);
    expect(V).toContain('uniform float uGrTime;'); expect(V).toContain('grSway');
    expect(s.uniforms.uGrTime.value).toBe(0);
    g.update(3.5); expect(s.uniforms.uGrTime.value).toBe(3.5);
    expect(compiled(b.material).uniforms.uGrTime).toBe(s.uniforms.uGrTime);
    const phone = G.campusGround(new THREE.Scene(), { terrainMap: new THREE.Texture(), mobile: true });
    expect(() => phone.update(1)).not.toThrow();
  });
  it('stands the blades on the lawns and mounds too, short and even, from a map of how high those stand', async () => {
    const { campusLandscapePlan } = await import('./campus-landscape-plan.js');
    const plan = campusLandscapePlan(), L = G.lawnHeights(plan), R = G.GROUND.ring;
    expect(G.lawnHeights(campusLandscapePlan())).toBe(L);                     // one picture per plan, kept
    expect(L.texel).toBeLessThanOrEqual(1); expect(L.nx).toBeLessThanOrEqual(1024); expect(L.nz).toBeLessThanOrEqual(1024);
    expect(L.texture.image.width).toBe(L.nx); expect(L.texture.image.height).toBe(L.nz);
    expect(L.texture.type).toBe(THREE.HalfFloatType); expect(L.texture.generateMipmaps).toBe(false);
    // read as the card reads it (between four texels): it follows the plan's own surface wherever that is lawn
    const read = (x: number, z: number) => {
      const u = (x - L.x0) / L.texel - 0.5, v = (z - L.z0) / L.texel - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
      const at = (a: number, b: number) => L.heights[Math.min(L.nz - 1, Math.max(0, b)) * L.nx + Math.min(L.nx - 1, Math.max(0, a))];
      return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
    };
    let seed = 11, worst = 0, lawn = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let k = 0; k < 40000; k++) {
      const x = L.x0 + rnd() * L.w, z = L.z0 + rnd() * L.d, h = plan.surface(x, z);
      if (h < G.GROUND.rim[1]) continue;
      lawn++; worst = Math.max(worst, Math.abs(read(x, z) - h));
    }
    expect(lawn).toBeGreaterThan(2000);
    expect(worst).toBeLessThan(0.03);            // a blade's root is within 3 cm of the lawn it stands on
    expect(read(L.x0 + 0.4, L.z0 + 0.4)).toBe(0);                              // and nothing stands where there is no lawn
    const none = G.lawnHeights(); expect([none.nx, none.nz, none.heights[0]]).toEqual([1, 1, 0]);
    // the card reads it, stands on whichever is higher, and is short there
    const g = G.campusGround(new THREE.Scene(), { terrainMap: new THREE.Texture(), lawns: plan });
    const s = compiled(g.blades.material);
    expect(s.uniforms.uGrLawn.value).toBe(L.texture);
    expect(s.uniforms.uGrLawnStep.value).toBe(L.texel);
    expect(s.vertexShader).toContain('float grLH = textureLod(uGrLawn, grLuv, 0.0).r;');
    expect(s.vertexShader).toContain('float grY0 = max(0.0800 * grAlpha, grLH);');
    expect(s.vertexShader).toContain(`${R.lawn.toFixed(4)} * (0.7 + 0.3 * grR1), grLawn)`);
    expect(R.lawn).toBeLessThan(R.height); expect(R.lawnTip).toBeGreaterThanOrEqual(R.lawn);
    // and takes the lawn's colour and stripes there, with no bare soil
    expect(s.fragmentShader).toContain('float gLawn = smoothstep(0.0800, 0.1700, vGrPos.y);');
    expect(s.fragmentShader).toContain('// mowing stripes');
    expect(s.fragmentShader).toContain('* (1.0 - gLawn);');
    expect(compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind: 'meadow' })).fragmentShader).not.toContain('// mowing stripes');
  });
  // 12/23/2026, the second round. The judge: "Grass is one short carpet. Blades are 8.5 cm at most, broad straight
  // triangles in one family of tones. No taller tufts, weeds or darker roots. Under trees it reads grey-blue, like frost."
  it('grows taller, mixed grass on open meadow: a second draw of bent blades, 12 to 30 cm, in three shapes and in tufts', async () => {
    const { TIERS } = await import('../app/render-quality.js');
    const scene = new THREE.Scene(), g = G.campusGround(scene, { terrainMap: new THREE.Texture() }), b = g.blades, t = g.tall, T = G.GROUND.tall, R = G.GROUND.ring;
    expect(t.name).toBe('Campus tall grass'); expect(t.parent).toBe(b.parent);          // in the holder the depth passes hide
    // the authored plane, whole: two triangles a blade, so a blade can bend
    expect((t.geometry.index ? t.geometry.index.count : t.geometry.attributes.position.count) / 3).toBe(2);
    expect(t.geometry.instanceCount).toBe(T.count[0] + T.count[1]);
    expect(t.geometry.attributes.aBlade.count).toBe(t.geometry.instanceCount); expect(t.geometry.attributes.aTuft.count).toBe(t.geometry.instanceCount);
    // one draw more than the carpet, marked and ordered as it is, lit as the ground is, throwing no shadow
    expect([t.material.stencilWrite, t.material.stencilRef, t.material.stencilZPass, t.renderOrder]).toEqual([true, R.mark, THREE.ReplaceStencilOp, b.renderOrder]);
    expect(t.receiveShadow).toBe(true); expect(t.castShadow).toBe(false); expect(t.frustumCulled).toBe(false);
    expect(t.material.customProgramCacheKey()).toBe('campus-ground-5-blade-tall-full');
    // shown and hidden with the carpet: low cameras, the two best tiers
    const camera = new THREE.PerspectiveCamera();
    const drawn = (y: number) => { camera.position.set(0, y, 0); (scene.onBeforeRender as any)(null, scene, camera); return [b.visible, t.visible]; };
    expect(t.visible).toBe(false);
    expect([1.7, R.high, 300].map(drawn)).toEqual([[true, true], [false, false], [false, false]]);
    expect(TIERS.map((tier: any) => { g.setRenderTier(tier); return drawn(1.7)[1]; })).toEqual(TIERS.map((_: any, i: number) => i < 2));
    // three shapes, every one between 12 and 30 cm, and none taller whatever the clump under it
    expect(T.shapes).toHaveLength(3); expect(T.shapes.reduce((a: number, sh: number[]) => a + sh[0], 0)).toBeCloseTo(1, 6);
    for (const [, lo, hi] of T.shapes) { expect(lo).toBeGreaterThanOrEqual(0.12); expect(hi).toBeLessThanOrEqual(0.3); expect(hi).toBeGreaterThan(lo); }
    expect(T.max).toBe(0.3);
    const s = compiled(t.material), V = s.vertexShader;
    expect(V).toContain(`, ${T.max.toFixed(4)})\n        * grOpen`);
    // tufts: most blades stand several to a middle, a hand or two across; the rest singly
    const at = t.geometry.attributes.aBlade, seen = new Map<string, number>();
    for (let i = 0; i < T.count[0]; i++) { const k = `${Math.round(at.getX(i) * T.tiles[0] / 0.5)},${Math.round(at.getY(i) * T.tiles[0] / 0.5)}`; seen.set(k, (seen.get(k) || 0) + 1); }
    expect(Math.max(...seen.values())).toBeGreaterThan(3 * T.count[0] / (T.tiles[0] / 0.5) ** 2);   // far from even: a half-metre square with several times the mean
    expect(T.tuft).toBeGreaterThan(0.4); expect(T.tuft).toBeLessThan(0.8);
    // on open meadow only: clear of the paved map, where the meadow is whole, never on a lawn or a mound
    for (const m of [b.material, t.material]) {
      const v = compiled(m).vertexShader;
      expect(v).toContain('textureLod(uGrPaved, (grXZ - uGrPavedBox.xy) * uGrPavedBox.zw, 0.0).r');
      expect(v).toContain('* smoothstep(0.6, 1.0, grAlpha) * (1.0 - smoothstep(0.0, 0.05, grLH));');
    }
    // lawns stay short and even: the carpet's height on a lawn does not look at the map
    expect(compiled(b.material).vertexShader).toContain(`(1.0 + ${R.openGain.toFixed(4)} * grOpen) * (1.0 - smoothstep(0.72, 0.8, grBare)), ${R.lawn.toFixed(4)} * (0.7 + 0.3 * grR1), grLawn)`);
    expect(R.openCap).toBeLessThanOrEqual(0.3);
    // slim at an arm's length, whole a few metres off; a lawn's blade thinner still and nearly one tone
    expect(R.slim).toBeLessThan(0.75); expect(compiled(b.material).vertexShader).toContain(`mix(${R.slim.toFixed(4)}, 1.0, smoothstep(${R.slimFar[0].toFixed(4)}, ${R.slimFar[1].toFixed(4)}, grFar))`);
    expect(R.lawnWidth).toBeLessThanOrEqual(0.5); expect(R.lawnTone).toBeLessThan(R.tone[1]);
    // darker at the root than at the tip, more so than the carpet; a few tints, not one family of tones
    expect(T.tone[0]).toBeLessThan(R.tone[0]); expect(T.tone[1]).toBeGreaterThan(1); expect(R.root[0]).toBeLessThan(R.root[1]);
    expect(T.tints).toHaveLength(3); expect(V).toContain('vGrTint = mix(grTint,');
    // the wind and the reduced-motion hold: the one clock the carpet has
    expect(s.uniforms.uGrTime).toBe(compiled(b.material).uniforms.uGrTime); expect(V).toContain('grSway');
    g.update(2.5); expect(s.uniforms.uGrTime.value).toBe(2.5);
    // a phone grows neither
    expect(G.campusGround(new THREE.Scene(), { terrainMap: new THREE.Texture(), mobile: true }).tall).toBeNull();
  });
  it('keeps a tall blade clear of the paved map by the map\u2019s slack and the furthest its tip leans', () => {
    const T = G.GROUND.tall, R = G.GROUND.ring, rect = G.meadowRect();
    expect([rect.x0, rect.z0, rect.x1, rect.z1]).toEqual([-650, -370, 510, 290]);       // the meadow's own quad
    // the furthest any corner of a blade lies from its root, in the plan: its lean and the wind at its tallest, and
    // the corner at the bend of a blade held a pixel and a half wide at the far edge of its square
    const tallReach = Math.max(...T.shapes.map(([, , hi, , lean]: number[]) => (lean * 1.4 + T.sway) * Math.min(T.max, hi * 1.28))) + 1.25 * T.pixel * (T.tiles[1] * (0.5 + T.ahead));
    const carpetReach = (0.4 + 0.3 + R.sway) * R.openCap + 0.5 * R.pixel * (R.tiles[2] * (0.5 + R.ahead));
    expect(tallReach).toBeLessThanOrEqual(T.open[0]); expect(carpetReach).toBeLessThanOrEqual(T.open[0]);
    // nothing grows taller until the map's reading is past its slack plus that reach
    const texel = Math.sqrt(1160 * 660 / 1000000) * 1.0008, slack = Math.SQRT1_2 * texel;
    expect(G.openShare(slack + T.open[0])).toBe(0); expect(G.openShare(slack + T.open[0] + 0.05)).toBeGreaterThan(0);
    expect(G.openShare(slack + T.open[1])).toBe(1);
    expect(slack + T.open[1]).toBeLessThan(3 * texel * 254 / 255);                      // whole before the map's furthest reading
  });
  it('makes the paved map from the scene the first time the blades are drawn, and says "paved" until then', () => {
    const scene = new THREE.Scene(), g = G.campusGround(scene, { terrainMap: new THREE.Texture() });
    // a road 6 m wide along z at x = 100, as the campus lays one: a slab whose top is at 0.27 m
    const road = new THREE.Mesh(new THREE.BoxGeometry(6, 0.12, 80), new THREE.MeshStandardMaterial()); road.position.set(100, 0.21, 0); scene.add(road);
    const s = compiled(g.tall.material);
    expect(g.paved.current.nx).toBe(1); expect(g.paved.current.data[0]).toBe(0);         // one texel, distance 0: nothing tall
    expect(s.uniforms.uGrPaved.value).toBe(g.paved.current.texture);
    const camera = new THREE.PerspectiveCamera(), render = (y: number) => { camera.position.set(0, y, 0); (scene.onBeforeRender as any)(null, scene, camera); };
    render(300); expect(g.paved.current.nx).toBe(1);                                    // from the air: no blades, no map yet
    render(1.7);
    const map = g.paved.current;
    expect(map.nx * map.nz).toBeLessThanOrEqual(1000000); expect(map.nx * map.nz).toBeGreaterThan(990000);
    expect(s.uniforms.uGrPaved.value).toBe(map.texture); expect(compiled(g.blades.material).uniforms.uGrPaved.value).toBe(map.texture);
    expect(s.uniforms.uGrPavedBox.value.toArray().map((v: number) => +v.toFixed(6))).toEqual([-650, -370, +(1 / map.w).toFixed(6), +(1 / map.d).toFixed(6)]);
    expect([map.texture.format, map.texture.type, map.texture.generateMipmaps]).toEqual([THREE.RedFormat, THREE.UnsignedByteType, false]);
    render(1.7); expect(g.paved.current).toBe(map);                                     // made once
    // the stage frees whatever texture it finds on a material when a level goes (stage.js disposeScene): the map is one
    expect(Object.values(g.tall.material)).toContain(map.texture);
  });
  it('gets the grass ready in the campus’s first picture, behind the loading veil, with one blade of each kind', () => {
    const scene = new THREE.Scene(), g = G.campusGround(scene, { terrainMap: new THREE.Texture() }), camera = new THREE.PerspectiveCamera(), renderer = {};
    const n = [g.blades, g.tall].map((m: any) => m.geometry.instanceCount), state = () => [g.blades, g.tall].map((m: any) => m.visible && m.geometry.instanceCount);
    const render = (y: number) => { camera.position.set(0, y, 0); (scene.onBeforeRender as any)(renderer, scene, camera); return state(); };
    // a pass that draws depth with a material of its own, or hides the grass, is not the picture: nothing is made ready in it
    scene.overrideMaterial = new THREE.MeshBasicMaterial(); expect(render(300)).toEqual([false, false]); scene.overrideMaterial = null;
    g.blades.parent.visible = false; expect(render(300)).toEqual([false, false]); g.blades.parent.visible = true;
    expect(g.paved.current.nx).toBe(1);
    expect(render(300)).toEqual([1, 1]); expect(g.paved.current.nx).toBeGreaterThan(1);  // the shaders and the map, once
    expect(render(300)).toEqual([false, false]); expect(render(1.7)).toEqual(n);          // then nothing from the air, and all of it below
    expect(render(300)).toEqual([false, false]);
  });
  it('tints the grass warmer in the shade near the camera, on a desktop, so the blue light there is not frost', () => {
    const { shade, shadeNear, shadeTip } = G.GROUND;
    expect(shade[0]).toBeGreaterThan(shade[2]); expect(shade[2]).toBeLessThan(0.8);     // less blue, a touch more red
    expect(shadeNear[1]).toBeLessThanOrEqual(200);                                      // gone long before the opening view's 600 m
    for (const kind of ['terrain', 'meadow', 'lawn']) {
      const f = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind })).fragmentShader;
      expect(f, kind).toContain('#include <lights_fragment_end>\n    vec3 gLit = reflectedLight.directDiffuse / max(material.diffuseContribution, vec3(1e-5));');
      expect(f, kind).toContain(`(1.0 - smoothstep(${shadeNear[0].toFixed(4)}, ${shadeNear[1].toFixed(4)}, gFar));`);
      expect(f, kind).toContain('reflectedLight.directDiffuse *= gWarm; reflectedLight.indirectDiffuse *= gWarm;');
      // and the sheen, the blue sky mirrored at a low angle, is cut back near the ground, its blue the most
      expect(f, kind).toContain('reflectedLight.directSpecular *= gSheen; reflectedLight.indirectSpecular *= gSheen;');
      expect(f, kind).toContain(`float gEye = 1.0 - smoothstep(${G.GROUND.sheenEye[0].toFixed(4)}, ${G.GROUND.sheenEye[1].toFixed(4)}, cameraPosition.y);`);
      const phone = compiled(G.groundMaterial(new THREE.MeshStandardMaterial(), { kind, mobile: true })).fragmentShader;
      expect(phone, kind).not.toContain('gShade'); expect(phone, kind).not.toContain('gSheen'); expect(phone, kind).not.toContain('gEye');
    }
    // bare ground has its own share, less red and blue than its green: it reads as soil, not as mauve or rust
    const bare = G.GROUND.sheenBare; expect(bare[1]).toBeGreaterThanOrEqual(bare[0]); expect(bare[2]).toBeLessThan(bare[0]);
    expect(Math.min(...G.GROUND.sheen)).toBe(G.GROUND.sheen[2]); expect(G.GROUND.sheenEye[1]).toBeLessThanOrEqual(60);   // gone by the 60 m view; the opening view is 274 m up
    // a blade's light tip is toned down there too
    const scene = new THREE.Scene(), g = G.campusGround(scene, { terrainMap: new THREE.Texture() });
    expect(compiled(g.blades.material).fragmentShader).toContain(`(1.0 - ${shadeTip.toFixed(4)} * gShade * vGrBlade.w`);
    // three's lighting has the names the tint reads
    expect(THREE.ShaderChunk.lights_physical_fragment).toContain('material.diffuseContribution');
    expect(THREE.ShaderLib.physical.fragmentShader).toContain('#include <lights_fragment_end>');
  });
  it('keeps whatever a scene already did before each render', () => {
    const scene = new THREE.Scene(); let calls = 0; scene.onBeforeRender = () => { calls++; };
    G.campusGround(scene, { terrainMap: new THREE.Texture() });
    (scene.onBeforeRender as any)(null, scene, new THREE.PerspectiveCamera());
    expect(calls).toBe(1);
  });
  it('is on the campus: the terrain, the meadow, and the lawns and mounds through the Builder', () => {
    for (const mobile of [true, false]) {
      const built = campus.build({ quality: { mobile, shadows: false }, model: compute(DEFAULT_SCENARIO) });
      const kinds = new Map<string, any>();
      built.scene.traverse((o: any) => { const k = o.material?.userData?.campusGround; if (k) kinds.set(k.kind, o); });
      expect([...kinds.keys()].sort()).toEqual(mobile ? ['lawn', 'meadow', 'terrain'] : ['blade', 'lawn', 'meadow', 'terrain']);
      for (const o of kinds.values()) {
        expect(o.material.userData.campusGround.mobile).toBe(mobile);
        expect(o.material.customProgramCacheKey()).toMatch(/^campus-ground-/);
        expect(o.receiveShadow).toBe(true);
        expect(() => compiled(o.material)).not.toThrow();
      }
      // the lawn's own green, and not folded into a palette (which would drop the shader)
      expect(kinds.get('lawn').material.color.getHex()).toBe(0x304e43);
      expect(kinds.get('lawn').material.userData.ifxPalette).toBeUndefined();
      expect(typeof built.setRenderTier).toBe('function');
    }
  });
});
