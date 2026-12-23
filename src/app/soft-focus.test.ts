import { describe, expect, it } from 'vitest';
import { SOFT_FOCUS, softFocusStrength } from './soft-focus.js';

describe('campus soft focus by where the camera stands', () => {
  it('leaves the opening view exactly as it was', () => {
    // the default campus opens 1,061 m from its target and 274 m up; bigger campuses open farther and higher
    expect(softFocusStrength(1061.16, 274.03)).toBe(1);
    expect(softFocusStrength(SOFT_FOCUS.far, SOFT_FOCUS.high)).toBe(1);
    expect(softFocusStrength(4000, 1500)).toBe(1);
  });
  it('is off near the ground, whatever the camera looks at', () => {
    // the plan's shared eye-level cameras: orbit distance, camera height
    for (const [d, h] of [[7, 1.9], [38, 1.8], [25, 1.8], [39.7, 1.85], [60.3, 1.7], [60, 1.7], [46, 1.7]]) expect(softFocusStrength(d, h)).toBe(0);
    // the low part views: unit substations, main transformer, fiber entrance, gate, duct bank
    for (const [d, h] of [[47.6, 8], [51.3, 23], [42.1, 14], [63.7, 20], [4.4, 1.9]]) expect(softFocusStrength(d, h)).toBe(0);
    // low over the site with the target far off: the trees in front of the camera must not blur
    expect(softFocusStrength(700, 22)).toBe(0);
    expect(softFocusStrength(2000, SOFT_FOCUS.low)).toBe(0);
    // close to the target from high above
    expect(softFocusStrength(SOFT_FOCUS.near, 400)).toBe(0);
  });
  it('comes in smoothly between the two, and never starts with a visible step', () => {
    let last = 0;
    for (let d = 100; d <= 700; d += 5) {
      const k = softFocusStrength(d, 300);
      expect(k).toBeGreaterThanOrEqual(last);
      // the only jump is from nothing to the cutoff: under a tenth of a pixel of blur
      expect(k - last).toBeLessThan(last === 0 ? SOFT_FOCUS.cutoff + .02 : .03);
      last = k;
    }
    expect(last).toBe(1);
    last = 0;
    for (let h = 10; h <= 120; h += 1) { const k = softFocusStrength(900, h); expect(k).toBeGreaterThanOrEqual(last); expect(k - last).toBeLessThan(last === 0 ? SOFT_FOCUS.cutoff + .03 : .03); last = k; }
    expect(last).toBe(1);
    // the smaller of the two fades counts
    expect(softFocusStrength(345, 60)).toBeCloseTo(Math.min(softFocusStrength(345, 1000), softFocusStrength(5000, 60)), 12);
    expect(softFocusStrength(345, 60)).toBeGreaterThan(.2);
    expect(softFocusStrength(345, 60)).toBeLessThan(.6);
  });
  it('switches the pass off below the cutoff rather than draw the scene twice for nothing', () => {
    for (let d = 0; d < 2000; d += 7) for (const h of [2, 30, 60, 90, 300]) {
      const k = softFocusStrength(d, h);
      expect(k === 0 || k >= SOFT_FOCUS.cutoff).toBe(true);
    }
  });
});
