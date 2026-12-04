// The own part views carried from the Unreal build: the changes to a fitted view give the same camera as that build's
// ue_if_common.view_ops (the expected values below are its output for one part), and the most specific entry wins.
import { describe, it, expect } from 'vitest';
import { OWN_VIEWS, ownView, viewOps } from './part-views.js';

const part = { pin: [1.0, 0.8, -2.0], fit: { pos: [6.0, 4.5, 3.0], target: [1.5, 1.0, -1.5] }, preset: { pos: [8.0, 3.0, 5.0], target: [1.0, 1.2, -2.2] } };
const CASES = [
  {
    "ops": {
      "turn_left": 20,
      "tilt_down": 10
    },
    "pos": [
      6.0,
      4.5,
      3.0
    ],
    "target": [
      0.870742,
      -0.051917,
      0.608188
    ]
  },
  {
    "ops": {
      "aim": "pin",
      "elev": 18,
      "dolly": 0.5
    },
    "pos": [
      3.683471,
      2.033071,
      0.683471
    ],
    "target": [
      1.0,
      0.8,
      -2.0
    ]
  },
  {
    "ops": {
      "orbit": 70
    },
    "pos": [
      -1.189526,
      4.5,
      4.267707
    ],
    "target": [
      1.5,
      1.0,
      -1.5
    ]
  },
  {
    "ops": {
      "advance": 4.0
    },
    "pos": [
      3.521658,
      2.572401,
      0.521658
    ],
    "target": [
      -0.978342,
      -0.927599,
      -3.978342
    ]
  },
  {
    "ops": {
      "from": "preset"
    },
    "pos": [
      8.0,
      3.0,
      5.0
    ],
    "target": [
      1.0,
      1.2,
      -2.2
    ]
  },
  {
    "ops": {
      "orbit": 12,
      "tilt_down": 8
    },
    "pos": [
      4.966062,
      4.5,
      3.837267
    ],
    "target": [
      1.799028,
      0.14837,
      -1.039537
    ]
  },
  {
    "ops": {
      "aim": "pin",
      "dolly": 0.31
    },
    "pos": [
      2.55,
      1.947,
      -0.45
    ],
    "target": [
      1.0,
      0.8,
      -2.0
    ]
  },
  {
    "ops": {
      "raise": 0.4,
      "turn_left": -15
    },
    "pos": [
      6.0,
      4.9,
      3.0
    ],
    "target": [
      2.818019,
      1.0,
      -2.511352
    ]
  }
];

describe('own part views', () => {
  it.each(CASES)('changes the fitted view as the Unreal build does: $ops', ({ ops, pos, target }) => {
    const v = viewOps(part, ops);
    v.pos.forEach((x, i) => expect(x).toBeCloseTo(pos[i], 5));
    v.target.forEach((x, i) => expect(x).toBeCloseTo(target[i], 5));
  });
  it('picks the most specific entry: a scenario over a layer, a layer over none', () => {
    expect(ownView('hall', 'dp', 'gb200', 'data')?.ops?.tilt_down).toBe(10);
    expect(ownView('hall', 'dp', 'h100', 'data')?.ops?.tilt_down).toBe(8);
    expect(ownView('hall', 'dp', 'gb200', 'power')).toBeNull();
    expect(ownView('tray', 'qd', 'rubin', 'heat')).toBeNull();
    expect(ownView('hall', 'cpo', 'rubin', 'heat')?.ops?.advance).toBe(-0.08);
  });
  it('every entry names a level and a part, gives ops or a place, and says why', () => {
    for (const v of OWN_VIEWS) {
      expect(v.level && v.part && v.why).toBeTruthy();
      expect(!!v.ops !== !!(v.pos && v.target)).toBe(true);
    }
  });
});
