import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import * as floorModule from './hall-floor.js';
import * as planModule from './hall-aisle-plan.js';

// plain JS modules: their parameter types are whatever their defaults happen to be
const { FLOOR, POOL_RANGE, floorLightMap, patchFloorShader, hallFloor, tileMirror } = floorModule as any;
const { AISLE_KIT, coldAisles, fittingXs } = planModule as any;

// three's own standard shader, as a material's onBeforeCompile receives it
const fresh = (): any => ({ uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });

// a small hall: one aisle along x at z = 0 between two rows of cabinets, lamps over it
const RECT = [-10, -8, 10, 8], LAMP_Y = 3.52, FLOOR_Y = 0.15;
const rows = [[-6, -2.4, 6, -1.3], [-6, 1.3, 6, 2.4]];
const lamps = [{ x: -3, z: 0, len: 2.3, pool: true }, { x: 0, z: 0, len: 2.3, pool: false }, { x: 3, z: 0, len: 2.3, pool: true }];
const build = (o = {}) => floorLightMap({ rect: RECT, size: [200, 160], lampY: LAMP_Y, floorY: FLOOR_Y, lamps, blockers: rows.map(r => [...r, 2.3]), feet: rows, ...o });
const at = (map: any, x: number, z: number) => {
  const i = Math.floor((x - RECT[0]) / (RECT[2] - RECT[0]) * map.width), j = Math.floor((z - RECT[1]) / (RECT[3] - RECT[1]) * map.height), k = (j * map.width + i) * 2;
  return { pool: map.data[k] / 255 * POOL_RANGE, open: map.data[k + 1] / 255 };
};

describe('the hall floor\'s light map (hall-floor.js)', () => {
  const map = build();
  it('is two bytes a texel at the size asked for', () => {
    expect(map.width).toBe(200); expect(map.height).toBe(160);
    expect(map.data).toBeInstanceOf(Uint8Array); expect(map.data.length).toBe(200 * 160 * 2);
  });
  it('pools the light under a lit fitting, less under a dimmed one, none far from any', () => {
    const lit = at(map, -3, 0).pool, dim = at(map, 0, 0).pool, far = at(map, 9, 6).pool;
    expect(lit).toBeGreaterThan(0.6); expect(lit).toBeLessThanOrEqual(POOL_RANGE);
    expect(dim).toBeLessThan(lit); expect(dim).toBeGreaterThan(0.2);            // the dimmed fitting, and its neighbors' spill
    expect(far).toBe(0);
  });
  it('keeps the lamps\' light out from behind a row of cabinets', () => {
    const open = build({ blockers: [] });
    expect(at(map, -3, -3.2).pool).toBeLessThan(at(open, -3, -3.2).pool * 0.25);
    expect(at(map, -3, 0.6).pool).toBeCloseTo(at(open, -3, 0.6).pool, 2);          // in the aisle nothing stands in the way
  });
  it('shades the floor at a cabinet\'s foot and over the aisle between two rows, and leaves open floor alone', () => {
    const foot = at(map, 0, -1.2).open, aisle = at(map, 0, 0).open, away = at(map, 0, 6).open;
    expect(foot).toBeLessThan(aisle); expect(aisle).toBeLessThan(away);
    expect(away).toBeGreaterThan(0.9);
    expect(foot).toBeGreaterThanOrEqual(0.12);                                      // never to black
  });
  it('counts the slab\'s edge as a wall', () => {
    expect(at(map, -9.9, 6).open).toBeLessThan(at(map, 0, 6).open);
  });
  it('darkens a roofed hot aisle', () => {
    const pod = build({ pods: [[-6, 4, 6, 6]] });
    expect(at(pod, 0, 5).open).toBeLessThan(at(map, 0, 5).open - 0.2);
  });
  it('draws the same pools on a phone\'s smaller map', () => {
    const small = floorLightMap({ rect: RECT, size: [100, 160], lampY: LAMP_Y, floorY: FLOOR_Y, lamps, blockers: rows.map(r => [...r, 2.3]), feet: rows });
    expect(at(small, -3, 0).pool).toBeCloseTo(at(map, -3, 0).pool, 1);
  });
});

describe('the hall floor\'s shader (hall-floor.js)', () => {
  const floor = hallFloor({ rect: [-35, -18, 25, 18], part: -12 });
  const rowZs = [-11.2, -8.2, -4.6, -1.6, 2.0, 5.0], facing = [-1, 1, -1, 1, -1, 1];
  const aisles = coldAisles(rowZs, facing).map((a: any) => ({ z: a.z, from: a.z - 1.2, to: a.z + 1.2 }));
  floor.light({ fitting: AISLE_KIT.fitting, lampXs: fittingXs(-7.2, 17.0), aisles, floorY: 0.15, blockers: [], feet: [], pods: [] });
  it('finds its hooks in three\'s standard shader', () => {
    const s = fresh(); floor.material.onBeforeCompile(s, null);
    expect(s.vertexShader).toContain('vHfPos = (modelMatrix');
    expect(s.fragmentShader).toContain(`uniform vec4 uHfAisle[${aisles.length}]`);
    expect(s.fragmentShader).toContain('#define RE_Direct_RectArea hfRectArea');
    expect(s.fragmentShader).toContain('vec4 hfMap = texture2D');
    expect(s.uniforms.uHfMap).toBe(floor.state.uniforms.uHfMap);
  });
  it('stops, rather than draw a plain floor, when a hook is gone', () => {
    const s = fresh(); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '');
    expect(() => patchFloorShader(s, floor.state)).toThrow(/shader hooks moved/);
  });
  it('draws the slab plain, and says so once, when the standard shader has moved under it', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined), f = hallFloor({ rect: [-35, -18, 25, 18], part: -12 });
    for (let i = 0; i < 2; i++) { const s = fresh(); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', ''); const was = { ...s }; f.material.onBeforeCompile(s, null); expect(s.fragmentShader).toBe(was.fragmentShader); expect(s.vertexShader).toBe(was.vertexShader); }
    expect(said).toHaveBeenCalledTimes(1); said.mockRestore();
  });
  it('takes the eye-level tone and the backing of a layer by degrees, off until asked for', () => {
    const f = hallFloor({ rect: [-35, -18, 25, 18], part: -12 }), U = f.state.uniforms;
    f.light({ fitting: AISLE_KIT.fitting, lampXs: fittingXs(-7.2, 17.0), aisles, floorY: 0.15, blockers: [], feet: [], pods: [] });
    expect(U.uHfEye.value).toBe(0); f.eye(.5); expect(U.uHfEye.value).toBe(.5);
    // to a visitor in an aisle the floor is a honed tile: it takes none of the lights that came through the slots between
    // cabinets as scratches and dashes, and the soft shade under the people stands in for the shadow those cast
    expect(U.uHfNear.value).toBe(.5); expect(FLOOR.near.direct).toBe(0); expect(FLOOR.near.rough).toBeGreaterThan(0);
    const under = f.stand([[1, 2, .5, .25]]); expect(U.uHfFoot.value[0].toArray()).toEqual([1, 2, 2, 4]); expect(U.uHfFeet.value).toBe(0); under.show(1); expect(U.uHfFeet.value).toBe(1);
    const back = f.routes({ zs: [aisles[1].z], y: .6, x0: -7, x1: 20 }); expect(U.uHfRoute.value.x).toBe(0); expect(U.uHfAisle.value.map((v: any) => v.w)).toEqual([0, 1, 0, 0]);
    back(1); expect(U.uHfRoute.value.x).toBe(FLOOR.route.dark); back(0); expect(U.uHfRoute.value.x).toBe(0);
  });
  it('carries a lamp line for each cold aisle and one program per layout', () => {
    expect(floor.state.aisles.length).toBe(4);
    expect(floor.state.uniforms.uHfLamp.value.w).toBe(fittingXs(-7.2, 17.0).length);
    expect(floor.state.uniforms.uHfMap.value.image.width).toBe(512);
    expect(floor.material.customProgramCacheKey()).toContain('hall-floor-4-');
    expect(hallFloor({ rect: [-35, -18, 25, 18], part: -12 }).material.customProgramCacheKey()).not.toBe(floor.material.customProgramCacheKey());
  });
  it('is a neutral tile: no hue, and no map of its own to download', () => {
    const c = new THREE.Color(FLOOR.color), hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.s).toBeLessThan(0.05);
    expect(floor.material.map).toBeNull();
    expect(FLOOR.tile).toBe(0.6);
  });
  it('refuses a floor mirror that is not fx.js\'s own', () => {
    const plain = { material: { vertexShader: 'void main() {}', fragmentShader: '', uniforms: {} }, userData: {} };
    expect(() => tileMirror(plain, { part: -12 })).toThrow(/floor mirror changed/);
  });
  it('keeps the layers\' overlays out of the mirror, and puts them back', () => {
    const overlay = { visible: true }, hidden = { visible: false }; let seen: boolean[] = [];
    const mirror: any = { material: { vertexShader: 'varying vec3 vW;', fragmentShader: '', uniforms: { uStrength: { value: 0.2 }, uBlur: { value: 0.001 } } }, userData: {},
      onBeforeRender() { seen = [overlay.visible, hidden.visible]; } };
    mirror.userData.renderMirror = () => { seen = [overlay.visible, hidden.visible]; };
    tileMirror(mirror, { part: -12, without: () => [overlay, hidden, undefined] });
    mirror.onBeforeRender(); expect(seen).toEqual([false, false]); expect(overlay.visible).toBe(true); expect(hidden.visible).toBe(false);
    seen = []; mirror.userData.renderMirror(); expect(seen).toEqual([false, false]); expect(overlay.visible).toBe(true);
    expect(mirror.material.fragmentShader).toContain('hfJoint');
  });
});
