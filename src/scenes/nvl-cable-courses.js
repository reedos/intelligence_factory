// The loose cables of the GB200/GB300 compute tray as they are drawn: plain numbers, no THREE (12/27/2026, second close-up review: cut
// ends and squashed sleeves at the plugs, thick cables in flat facets, lines of light that leave their cable at bends).
// nvl-tray-layout.js says where each cable runs; this evens that course out (a few tenths of a millimetre, 2 mm at most) and leads both
// ends straight into their plugs, so a cable ends inside its connector and not on its outline. The Blender kit draws the bodies along these
// (tools/blender/gb_tray_cables.py, by way of kits/gb-tray/native.json, key `courses`) and tray.js lays its data and power lines on the
// same points, so a line is always the middle of the cable it belongs to. Tray units: 10 cm, x right, y up, z toward the front.
import { catmullRom, resample, DENSILINK, MCIO, NVL_BMC, NVL_BOARD_X, NVL_FLOOR_Y, NVL_FRONT, NVL_MEZZ, NVL_PDB } from './nvl-tray-layout.js';

const STEP = 0.01, BOARD_TOP = NVL_FLOOR_Y + 0.02;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = v => Math.hypot(v[0], v[1], v[2]), unit = v => { const l = len(v) || 1; return v.map(c => c / l); };
const move = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((len(a) * len(b)) || 1))));
/** points STEP apart (resample keeps its last step in even parts) */
const even = P => resample(P, STEP);

/** the course's first `cut` replaced by one that leaves the point `at` the way of d: a cubic onto the rest */
function seat(P, at, d, cut, reach = 0.42) {
  P = even(P); let k = 0, s = 0;
  while (k < P.length - 4 && s < cut) s += len(sub(P[k + 1], P[k++]));
  const rest = P.slice(k), t = unit(sub(P[k + 2], P[k])), e = rest[0], h = len(sub(e, at)) * reach, a = move(at, unit(d), h), b = move(e, t, -h), out = [];
  for (let i = 0; i < 39; i++) { const u = i / 39, v = 1 - u; out.push([0, 1, 2].map(c => v * v * v * at[c] + 3 * v * v * u * a[c] + 3 * v * u * u * b[c] + u * u * u * e[c])); }
  return [...out, ...rest];
}
const back = P => P.slice().reverse();
/** the drive cables beside the power board's black input cover (gb_tray_compute.py: the box below) cut through its front edge: one that crosses
 * it goes over the top, one that passes its corner goes by in front; moved only near the cover, easing in and out along the cable */
const COVER = [-0.015, 1.712, 0.355, 2.02, 0.290];
function pastCover(P, r) {
  const g = r + 0.005, [x0, z0, x1, z1, top] = COVER, at = p => p[0] > x0 - g && p[0] < x1 + g && p[2] > z0 - g && p[2] < z1 + g && p[1] < top + g, k = P.some(p => at(p) && p[0] < 0.1 || at(p) && p[1] > 0.29) ? 1 : 2;
  for (let n = 0; n < 10; n++) {
    const need = P.map((p, i) => i > 12 && at(p) ? (k === 1 ? top + g - p[1] : z1 + g - p[2]) : 0), most = Math.max(...need);
    if (most < 5e-4) break;
    const wide = P.map((_, i) => need.reduce((m, v, j) => v ? Math.max(m, v * Math.exp(-(((i - j) * STEP / 0.11) ** 2))) : m, 0));
    const ease = wide.map((_, i) => { let a = 0, b = 0; for (let j = -8; j <= 8; j++) { const w = Math.exp(-((j / 4) ** 2)); a += w * (wide[i + j] ?? 0); b += w; } return a / b * Math.min(1, i / 14) ** 2; });
    P = even(P.map((p, i) => p.map((v, c) => c === k ? v + ease[i] * 1.03 : v)));
  }
  return P;
}
/** evened out: a bell-shaped average over `sigma` along the course; the ends and their directions stay (mirrored past them) */
function smooth(P, sigma) {
  P = even(P); const k = Math.max(1, Math.round(sigma / STEP)), n = Math.min(3 * k, P.length - 1), m = P.length - 1, W = []; let sum = 0;
  for (let i = -n; i <= n; i++) { const w = Math.exp(-0.5 * (i / k) ** 2); W.push(w); sum += w; }
  const at = i => i < 0 ? P[0].map((v, c) => 2 * v - P[-i][c]) : i > m ? P[m].map((v, c) => 2 * v - P[2 * m - i][c]) : P[i];
  const S = P.map((_, i) => { const q = [0, 0, 0]; for (let j = -n; j <= n; j++) { const p = at(i + j), w = W[j + n] / sum; q[0] += p[0] * w; q[1] += p[1] * w; q[2] += p[2] * w; } return q; });
  S[0] = P[0]; S[m] = P[m];
  return even(S);
}
/** as few of the points as turn no more than `turn` from one to the next, none farther apart than `most` */
function rings(S, turn = 2.5 * Math.PI / 180, most = 0.06) {
  const out = [S[0]]; let gone = 0, s = 0;
  for (let i = 1; i < S.length - 1; i++) {
    gone += angle(sub(S[i], S[i - 1]), sub(S[i + 1], S[i])); s += STEP;
    if (gone >= turn || s >= most) { out.push(S[i]); gone = s = 0; }
  }
  out.push(S.at(-1));
  return out.map(p => p.map(v => +v.toFixed(5)));
}
const line = (kind, r, S, more) => ({ kind, r, ...more, pts: rings(S) });

// where a cable begins inside its plug: a plug that stands in a receptacle, and one that lies in a right-angle receptacle on the card
const standing = (x, top, z) => [[x, top + 0.07, z], [0, 1, 0]];
const lying = (F, x) => [[x, F.cables.plugY, F.dpuCard.z0 + 0.005 - 0.13], [0, 0, -1]];

function build(accel) {
  const F = NVL_FRONT[accel], C = F.cables, D = DENSILINK, out = { eth: [], trunk: [], leg: [], pcie: [], bus12: [], module12: [], management: [] };
  for (const c of C.densilink) {
    const [x, z] = c.head, end = c.poly.at(-1);
    const P = seat(c.poly, [x, NVL_MEZZ.top + D.header.h + 0.03, z], [0, 1, 0], 0.30);
    out.eth.push(line('densilink', c.r, smooth(back(seat(back(P), [end[0], end[1], 3.25], [0, 0, -1], 0.14)), 0.05), { nic: c.nic, k: c.k }));
  }
  for (const h of C.host) {
    const T = smooth(h.trunk, 0.045), ends = [unit(sub(T[8], T[0])), unit(sub(T.at(-1), T.at(-9)))];
    const legs = h.legs.map(leg => {
      const card = len(sub(leg[0], h.trunk.at(-1))) < 1e-3, P = card ? leg : back(leg), land = P.at(-1);   // both kinds from the split out
      const [at, d] = card ? lying(F, land[0]) : standing(land[0], BOARD_TOP + MCIO.v8.h, land[2]);
      return { card, P, at, d };
    });
    for (const card of [false, true]) {
      const o = card ? T.at(-1) : T[0], d = card ? ends[1] : ends[0].map(v => -v), side = unit([-d[2], 0, d[0]]);   // out of the split, and across it
      const mid = g => { const m = g.P[g.P.length >> 1]; return (m[0] - o[0]) * side[0] + (m[2] - o[2]) * side[2]; };
      legs.filter(g => g.card === card).sort((a, b) => mid(a) - mid(b)).forEach((g, j) => {
        const start = move(move(o, side, (j ? 1 : -1) * h.legR * 0.8), d, -0.03), full = g.P.reduce((s, p, i) => i ? s + len(sub(p, g.P[i - 1])) : 0, 0);
        const Q = back(seat(back(seat(g.P, start, d, Math.min(0.16, full * 0.4), 0.36)), g.at, g.d, card ? 0.17 : 0.16, 0.45));
        out.leg.push(line('leg', h.legR, smooth(Q, 0.03), { dpu: h.dpu, card, x: g.at[0], z: g.at[2] }));
      });
    }
    out.trunk.push(line('trunk', h.r, T, { dpu: h.dpu, splits: [{ at: T[0], d: ends[0].map(v => -v) }, { at: T.at(-1), d: ends[1] }] }));
  }
  for (const c of C.drive) {
    const [x, z] = c.land, [at, d] = c.to === 'dpu' ? lying(F, x) : standing(x, NVL_MEZZ.top + MCIO.v4.h, z), s = c.poly[0];
    const Q = back(seat(back(c.poly), at, d, 0.14, 0.42));
    // straight out of its white plug on the drive side too, then onto its way: it left the plug at a slant, over the plug's lower edge
    out.pcie.push(line('drive', c.r, pastCover(smooth(seat(Q, [s[0], s[1] + 0.003, s[2] + 0.03], [0, 0, -1], 0.2, 0.5), 0.042), c.r), { drive: c.drive, to: c.to, x: at[0], z: at[2] }));
  }
  const P = NVL_PDB, FL = NVL_FLOOR_Y;
  // 12 V from the power board's rear edge to the superchip boards' lugs, two a board; one more along each side to its I/O module, from a
  // small connector near the power board's edge; the management cable's two halves, from the BMC board to the boards' front edges,
  // straight back between the hoses' couplings, so the hoses lift clear of it
  for (const bx of NVL_BOARD_X) for (const dx of [-0.12, 0.12]) {
    const s = Math.sign(bx), cx = s * 0.15 + dx * 0.25, zt = dx * s < 0 ? -0.63 : -0.568;   // the one with the farther lug turns out first, so the two never cross
    out.bus12.push(line('12 V', 0.022, smooth(catmullRom([[cx, FL + 0.08, P.outZ], [cx, 0.13, P.outZ - 0.2], [cx, 0.13, -0.3], [cx, 0.13, zt + 0.1], [cx + s * 0.1, 0.13, zt], [bx + dx - s * 0.08, 0.13, zt], [bx + dx, FL + 0.09, P.lugZ + 0.02]]), 0.05)));
  }
  for (const [s, ex] of [[-1, -0.485], [1, 0.70]]) {
    const wx = s * 0.945, y = FL + 0.045;
    out.module12.push(line('12 V module', 0.018, smooth(catmullRom([[ex, 0.118, 1], [ex, 0.17, 1], [ex + s * 0.06, 0.245, 1.12], [s * 0.79, 0.272, 1.38], [s * 0.925, 0.235, 1.54], [wx, y + 0.04, 1.7], [wx, y, 1.84], [wx, y, 2.17]]), 0.04)));
  }
  const B = NVL_BMC, x = B.x + 0.08, z = B.z - B.d / 2 + 0.07;
  for (const s of [-1, 1]) {
    const o = x + s * 0.015;
    out.management.push(line('management', 0.012, smooth(catmullRom([[o, 0.085, z], [o, 0.13, z], [B.x + 0.11 + s * 0.012, 0.27, z - 0.03], [B.x + 0.17 + s * 0.009, 0.385, 0.72 + s * 0.013], [-0.32, 0.4, 0.62 + s * 0.019], [s * 0.18, 0.4, 0.46], [s * 0.18, 0.4, -0.1], [s * 0.18, 0.395, -0.44],
      [s * 0.25, 0.375, -0.56], [s * 0.38, 0.3, -0.625], [s * 0.45, 0.2, -0.665], [s * 0.46, 0.12, -0.7], [s * 0.46, FL + 0.07, P.lugZ + 0.02]]), 0.04)));
  }
  return out;
}
const made = {};
/** a tray's cables as drawn: eth, trunk, leg, pcie, bus12, module12, management; each { kind, r, pts } and what it belongs to */
export const nvlCourses = accel => made[accel] ||= build(accel);
