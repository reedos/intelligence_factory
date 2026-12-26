// Routes for the NVL72 rack's out-of-band management leads, as plain numbers (no THREE, so tests can check them).
//
// Sourced: NVIDIA's GB200 SuperPOD reference architecture puts the management ports of every compute tray and
// switch tray on the out-of-band network, built from SN2201 switches; the SN2201's ports are 48 RJ45 at 1 GbE
// (nvidia-superpod-gb200-network-fabrics, nvidia-sn2201-specs). NVIDIA's DGX GB hardware guide lists three 1 GbE RJ45
// management ports per compute tray: "1x 1GbE x RJ45 from the compute tray BMC module" and "2x 1GbE x RJ45 from the
// BlueField-3 BMC interface" (nvidia-dgx-gb200-hardware); its front view places the tray BMC's jack in the center bay and
// each BlueField-3's in its bay (tray.js NVL_FRONT.mgmt). All of them are drawn on every tray face (GB300's one DPU: two).
// Representative (ASSUMPTIONS 'mgmt-tray-leads'): the cabling drawn is one lead per tray, to the tray BMC's jack (the
// BlueField-3 BMC leads, 81 with the switch trays' COMe ports, would need both SN2201s and are not drawn), which switch
// port feeds which tray, the jacket color, and the dressing: up from the top switch into the brush-strip cable manager
// above it, out at its right end, then down a combed harness inside the right-hand rack post, where each lead peels off
// at its tray. The two trays pulled out for inspection are drawn unplugged.
//
// Units are meters, in rack.js's NVL72 frame: front faces +z, tray faces at z = 0.465, trayY(i) as there.

import { trayY as layoutY } from './nvl72-layout.js';
import { NVL_FRONT } from './nvl-tray-layout.js';
import { RUBIN_FRONT } from './rubin-tray-layout.js';
import { SWITCH_TRAY } from './nvl-rack-seat.js';
export const U = 0.04445;
export const trayY = (i, accel = 'gb200') => layoutY(i, accel);
export const FACE_Z = 0.465;
export const LEAD_R = 0.0022;               // ≈4.4 mm jacket: thin-gauge patch cord
export const SWITCH_ROW = 36, BRUSH_ROW = 37;
const PULLED = [25, 16];                    // rack.js PULLED and SWITCH_PULLED

// rack.js layout (nvl72-layout.js): ps 0-3, compute 4-11, switch 12-20, compute 21-30, ps 31-34, mgmt 35-36
const kindOf = row => (row >= 12 && row <= 20 ? 'switch' : 'compute');
export const MGMT_ROWS = [...Array(27)].map((_, k) => 30 - k).filter(r => r >= 4 && !PULLED.includes(r));

// SN2201 face as rack.js mgmtFace() paints it: four blocks of six RJ45 columns, two rows, on a 0.44 m face drawn as a
// 1024 px texture. rack.js already patches lower-row ports 2, 5, 9, 16 and 21 to the side manager.
const portX = c => -0.22 + (140 + Math.floor(c / 6) * 170 + (c % 6) * 26 + 11) / 1024 * 0.44;
function port(k, accel) {
  const y = trayY(SWITCH_ROW, accel);
  return k < 24 ? { c: k, row: 'upper', x: portX(k), y: y + 0.0083, rise: 0.5, dy: 0 } : { c: 0, row: 'lower', x: portX(0), y: y - 0.0085, rise: 0.512, dy: 0.007 };
}

// Where each tray's cabled jack sits: GB200/GB300 compute trays, the tray BMC's jack in the center bay (NVL_FRONT.mgmt[0]);
// every generation's NVLink switch trays, the first of the four RJ45s at the left of the face (NVIDIA's switch-tray figures); Vera
// Rubin's compute trays, the right-hand one of the two RJ45s the tray level draws (RUBIN_FRONT.rj45; which of the two is the BMC's is
// representative). `run` is the height a lead crosses the face at, where that is not the jack's own: between the two rows of cages it
// passes on Vera Rubin. `z` is where the jack's face stands.
const TU = 0.1;
export function jackOf(row, accel) {
  const y = trayY(row, accel), F = NVL_FRONT[accel];
  if (kindOf(row) === 'switch') { const S = SWITCH_TRAY[accel]; return { x: S.jack[0] * TU, y: y - U / 2 + S.jack[1] * TU, z: +(S.z + S.faceZ * TU).toFixed(4) }; }
  if (!F) { const [x, h] = RUBIN_FRONT.rj45[1], [a, b] = RUBIN_FRONT.cageY; return { x: x * TU, y: y - U / 2 + h * TU, z: FACE_Z, run: y - U / 2 + (a + b) / 2 * TU }; }
  return { x: F.mgmt[0].x * TU, y: y - U / 2 + F.mgmt[0].y * TU, z: FACE_Z };
}
/** The compute tray's other out-of-band jacks (one per BlueField-3 BMC), drawn on the face but not cabled. */
export function dpuJacks(row, accel) {
  const F = NVL_FRONT[accel];
  if (!F || kindOf(row) !== 'compute') return [];
  return F.mgmt.slice(1).map(m => ({ x: m.x * TU, y: trayY(row, accel) - U / 2 + m.y * TU, z: FACE_Z }));
}

export function planMgmtLeads(accel) {
  const y35 = trayY(BRUSH_ROW, accel), plugEnd = FACE_Z + 0.029;
  return MGMT_ROWS.map((row, k) => {
    const col = Math.floor(k / 9), d = k % 9;
    const xs = 0.228 + col * 0.0055, zs = 0.526 + d * 0.0048;       // harness slot: three columns, nine deep
    const ye = y35 - 0.005 + col * 0.005, xe = 0.1785 - d * 0.005;  // where it leaves the brush strip
    const p = port(k, accel), j = jackOf(row, accel);
    // switch end: plug, rise to the brush strip, run inside it (hidden), out of its right end
    const yb = y35 + p.dy, lean = p.rise - 0.5;   // the lower-row lead runs a few millimetres proud of the upper-row plugs
    // It rises in front of the champagne bezel frame's top bar (rack.js frame(): z 0.485-0.505, from 29 mm to 11 mm under
    // the cable manager's center) and turns back over it into the manager. Until 12/03/2026 the leads rose at z 0.5 to
    // 0.488, through that bar.
    const zf = 0.5115 + lean;
    const up = [[p.x, p.y, plugEnd], [p.x, p.y + 0.006, zf], [p.x, yb - 0.007, zf], [p.x, yb, 0.497 + lean], [p.x, yb, 0.466], [xe, ye, 0.466]];
    // harness: forward to its slot depth, across to its column, down to its tray, across to the jack, into it
    const down = j.run === undefined ? [[xe, ye, 0.466], [xe, ye, zs], [xs, ye, zs], [xs, j.y, zs], [j.x, j.y, zs], [j.x, j.y, j.z + 0.029]]
      : [[xe, ye, 0.466], [xe, ye, zs], [xs, ye, zs], [xs, j.run, zs], [j.x, j.run, zs], [j.x, j.y, zs - 0.018], [j.x, j.y, plugEnd]];
    return { row, kind: kindOf(row), port: p, jack: j, slot: { col, d, x: xs, z: zs }, up, down };
  });
}

// shortest distance between two segments (for the clearance test)
export function segDist(p1, q1, p2, q2) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  if (a < 1e-12 && e < 1e-12) return Math.sqrt(dot(r, r));
  if (a < 1e-12) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = dot(d1, r);
    if (e < 1e-12) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const c1 = p1.map((v, i) => v + d1[i] * s), c2 = p2.map((v, i) => v + d2[i] * t), w = sub(c1, c2);
  return Math.sqrt(dot(w, w));
}
