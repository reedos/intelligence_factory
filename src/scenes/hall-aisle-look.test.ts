// The aisle's look (hall-aisle-look.js): it finds its places in three's own shader for every generation and screen, and at
// the opening view's share, 0, it leaves every material as it was.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { aisleLook, patchRackFront, FRONT_LOOK, AISLE_TONE } from './hall-aisle-look.js';
import { stepBack, stepShare } from './hall-step-back.js';
import { FACE, FACE_H100 } from './hall-rack-face.js';
import { AISLE_JACKET_HEX, AISLE_CORD_HEX } from './hall-rack-fiber-plan.js';

const fresh = () => ({ uniforms: {} as Record<string, { value: number }>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });

describe('the look of the cold aisles', () => {
  it('patches the standard shader for every generation, on a desktop and a phone, and scales everything by the share an aisle visitor gets', () => {
    for (const gen of ['gb200', 'gb300', 'rubin', 'h100']) for (const look of [FRONT_LOOK.desktop, FRONT_LOOK.phone]) {
      const s = fresh(), eye = { value: 0 }, h100 = gen === 'h100';
      patchRackFront(s, eye, { face: h100 ? FACE_H100 : FACE, h100, gen, look });
      expect(s.uniforms.uAisleEye).toBe(eye);
      expect(s.vertexShader).toContain('vRackAt = instanceMatrix[ 3 ].xz;');
      // color, light and status lights each go from what they were (share 0) to the aisle's
      expect(s.fragmentShader).toContain('mix( diffuseColor.rgb, rfColor, uAisleEye )');
      expect(s.fragmentShader).toContain('rfShade = mix( 1.0, rfShade, uAisleEye )');
      expect(s.fragmentShader).toContain('mix( totalEmissiveRadiance, rfGlow, uAisleEye )');
      expect(s.fragmentShader).not.toMatch(/undefined|NaN|\[object/);
      expect(s.fragmentShader.includes('rfFoam')).toBe(h100);
    }
  });
  it('throws where the shader has lost a place it needs, so the front is drawn as it was', () => {
    const s = fresh(); s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '');
    expect(() => patchRackFront(s, { value: 0 }, { face: FACE, look: FRONT_LOOK.desktop })).toThrow(/aomap_fragment/);
  });
  it('takes a tinted material to the color of the aisle by the share and back to its own exactly', () => {
    const watch: ((v: { eye: number }) => void)[] = [], look = aisleLook(watch, { mobile: false });
    const m = new THREE.MeshStandardMaterial({ color: 0xd3b940, emissive: 0x112233, emissiveIntensity: 0.26 }), was = m.color.clone(), glow = m.emissive.clone();
    look.tint(m, { color: AISLE_TONE.duct, emissive: AISLE_TONE.ductGlow, emissiveIntensity: 0.07 });
    const at = (eye: number) => watch.forEach(w => w({ eye }));
    at(0); expect(m.color.equals(was)).toBe(true);
    at(1); expect(m.color.getHex()).toBe(AISLE_TONE.duct); expect(m.emissiveIntensity).toBeCloseTo(0.07, 9); expect(look.eye.value).toBe(1);
    at(0); expect(m.color.equals(was)).toBe(true); expect(m.emissive.equals(glow)).toBe(true); expect(m.emissiveIntensity).toBe(0.26); expect(look.eye.value).toBe(0);
  });
  it('keeps the shade of the aisle and the step back of the layer on one material, in either order, and never shares a program with a material that has only one', () => {
    const watch: ((v: { eye: number }) => void)[] = [], look = aisleLook(watch, { mobile: false }), share = stepShare(), how = { y0: 0, y1: 0.07, low: 0.3, under: undefined };
    const plain = look.grade(new THREE.MeshStandardMaterial(), how), over = stepBack(look.grade(new THREE.MeshStandardMaterial(), how), share), under = look.grade(stepBack(new THREE.MeshStandardMaterial(), share), how);
    for (const m of [over, under]) {
      const s = fresh(); m.onBeforeCompile(s as any, null as any);
      expect(s.uniforms.uAisleEye).toBe(look.eye); expect(s.uniforms.uStepBack).toBe(share);
      expect(s.fragmentShader).toContain('vGradeY ) ), uAisleEye )'); expect(s.fragmentShader).toContain('1.0 - uStepBack *');
      expect(m.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
    }
  });
  it('leaves a piece as it was where the shader has lost the place the step back needs', () => {
    const m = stepBack(new THREE.MeshStandardMaterial(), stepShare()), s = fresh(); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', ''); const was = s.fragmentShader;
    m.onBeforeCompile(s as any, null as any); expect(s.fragmentShader).toBe(was); expect(s.uniforms.uStepBack).toBeUndefined();
  });
  it('gives the risers and cords of hall.js the shades the baked strands have', () => {
    expect(AISLE_TONE.jacket).toBe(AISLE_JACKET_HEX); expect(AISLE_TONE.cord).toBe(AISLE_CORD_HEX);
  });
});
