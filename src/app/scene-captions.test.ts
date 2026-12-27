import { describe, expect, it } from 'vitest';
import { gapTo, outlineOf, placeCaption, placeClear } from './scene-captions.js';

describe('in-scene caption placement', () => {
  it('stays put where nothing is in the way', () => {
    const box = placeCaption(300, 200, 120, 20, [], 800, 600)!;
    expect(box.left).toBe(240); expect(box.top).toBe(190);
  });
  it('steps down off a pin label that sits on it', () => {
    const taken = { left: 200, right: 400, top: 185, bottom: 215 };
    const box = placeCaption(300, 200, 120, 20, [taken], 800, 600)!;
    expect(box.top).toBeGreaterThanOrEqual(215);
  });
  it('keeps the box inside the view', () => {
    const box = placeCaption(10, 595, 120, 20, [], 800, 600)!;
    expect(box.left).toBeGreaterThanOrEqual(8); expect(box.bottom).toBeLessThanOrEqual(592);
  });
  it('gives up (null) when every place is taken', () => {
    expect(placeCaption(300, 200, 120, 20, [{ left: 0, right: 800, top: 0, bottom: 600 }], 800, 600)).toBeNull();
  });
});

describe('captions that keep off a level’s hardware', () => {
  // a plug lying aslant across the view
  const shape = outlineOf([[200, 300], [420, 180], [460, 240], [240, 360], [330, 270]]);
  it('takes the outline of the points, inner ones left out', () => { expect(shape).toHaveLength(4); });
  it('measures the gap to a slanted outline, not to its box', () => {
    expect(gapTo({ left: 210, right: 260, top: 190, bottom: 210 }, shape)).toBeGreaterThan(20);
    expect(gapTo({ left: 300, right: 360, top: 260, bottom: 280 }, shape)).toBeLessThan(0);
  });
  it('steps to the nearest place clear of it, or gives up', () => {
    const box = placeClear(320, 270, 120, 20, [], 800, 600, (b: any) => gapTo(b, shape) >= 6)!;
    expect(gapTo(box, shape)).toBeGreaterThanOrEqual(6);
    expect(placeClear(320, 270, 120, 20, [], 800, 600, () => false)).toBeNull();
  });
});
