import { describe, it, expect } from 'vitest';
// @ts-ignore plain JS module
import { planMgmtLeads, segDist, LEAD_R, MGMT_ROWS, trayY, FACE_Z, U } from './rack-mgmt-plan.js';

type P = number[];
const visible = (a: P, b: P) => a[2] > 0.4725 || b[2] > 0.4725;      // segments inside the brush strip are hidden
const segs = (l: { up: P[]; down: P[] }) => {
  const pts = [...l.up, ...l.down.slice(1)], out: [P, P][] = [];
  for (let i = 1; i < pts.length; i++) if (visible(pts[i - 1], pts[i])) out.push([pts[i - 1], pts[i]]);
  return out;
};

describe('rack management leads', () => {
  it('one lead to every compute and switch tray still in the rack, none to the two pulled out', () => {
    expect(MGMT_ROWS.length).toBe(25);
    expect(MGMT_ROWS).not.toContain(25);
    expect(MGMT_ROWS).not.toContain(16);
    for (const r of [4, 11, 12, 20, 21, 30]) expect(MGMT_ROWS).toContain(r);
  });
  for (const accel of ['gb200', 'gb300', 'rubin']) it(`${accel}: no two visible leads touch`, () => {
    const leads = planMgmtLeads(accel), all = leads.map(segs);
    let worst = Infinity;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++)
      for (const [a, b] of all[i]) for (const [c, d] of all[j]) worst = Math.min(worst, segDist(a, b, c, d));
    expect(worst).toBeGreaterThan(2 * LEAD_R);
  });
  it('no lead passes through the champagne frame’s top bar over the switches', () => {
    // rack.js frame(): the bar stands 20 to 40 mm in front of the tray faces, from 0.75U - 18 mm to 0.75U over the upper switch's center
    const y36 = trayY(36), bar = { z0: FACE_Z + 0.02, z1: FACE_Z + 0.04, y0: y36 + U * 0.75 - 0.018, y1: y36 + U * 0.75 };
    for (const l of planMgmtLeads('gb200')) for (const [a, b] of segs(l)) for (let t = 0; t <= 1; t += 0.02) {
      const p = a.map((v, k) => v + (b[k] - v) * t);
      const inside = Math.abs(p[0]) < 0.235 && p[1] > bar.y0 - LEAD_R && p[1] < bar.y1 + LEAD_R && p[2] > bar.z0 - LEAD_R && p[2] < bar.z1 + LEAD_R;
      expect(inside, `lead to row ${l.row} at ${p.map(v => v.toFixed(4))}`).toBe(false);
    }
  });
  it('each lead ends at a jack on its own tray', () => {
    for (const l of planMgmtLeads('gb200')) {
      const end = l.down[l.down.length - 1] as number[];
      expect(Math.abs(end[1] - l.jack.y)).toBeLessThan(1e-9);
      expect(Math.abs(end[1] - trayY(l.row))).toBeLessThan(0.0222);   // on its own tray's face (1U, 44.45 mm)
      expect(end[0]).toBeCloseTo(l.jack.x, 6);
    }
  });
});
