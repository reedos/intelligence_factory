// The data hall's rack faces, painted from the rack level's own layout. The hall draws one fixed slice (hall-slice.js),
// not a model of the scenario, but what each rack LOOKS like from the aisle is the rack level's elevation:
//   NVL72  nvl72-layout.js LAYOUT (bottom up: shelves, compute, switch, compute, shelves, management), the same rows
//          rack.js stacks; the old literal copy here and in build-hall-finish.py had one management unit, not two.
//   H100   dgx-h100-layout.js DGX_RACK: four closed 8U chassis (two at the bottom from U3, a 3U gap, two above) behind
//          metal-foam bezels between painted ears, the controls on the right ear and the logo strip at the left, one 1U
//          management switch above them, blanking in every free unit, in the 800 mm cabinet (rack.js buildHGX builds its
//          closed servers from the same record).
// tools/blender/build-hall-finish.py reads the same numbers from tools/blender/references/hall-layout.json (written by
// export-native-reference.mjs --hall); hall-rack-face.test.ts keeps all four in step.
import { LAYOUT, trayY, U, RACK } from './nvl72-layout.js';
import { DGX_RACK, dgxServerY, dgxMgmtY, dgxUnitY } from './dgx-h100-layout.js';

// The face plane hall.js lays over the cabinet: 0.06 m narrower than the body, from 5 cm above the floor to the rack's top
// (hall.js instanced()). NVL72: 0.52 m on the 0.58 m body; DGX H100: 0.72 m on the 0.78 m body of its 800 mm cabinet.
export const FACE = { w: 0.52, bottom: 0.05, top: RACK.H };
export const FACE_H = FACE.top - FACE.bottom;
export const FACE_H100 = { w: DGX_RACK.cabinet.W - 0.08, bottom: 0.05, top: RACK.H };
const KIND = { ps: 'power', compute: 'compute', switch: 'switch', mgmt: 'management' };

/** NVL72 elevation as drawn on the hall face, bottom up: one entry per rack unit, y = the unit's center in meters. */
export const nvlFaceRows = () => LAYOUT.map((k, i) => ({ i, kind: KIND[k], y: trayY(i) }));
/** The DGX H100 elevation as drawn on the hall face: four chassis centers and the management switch above them. */
export const h100FaceServers = () => Array.from({ length: DGX_RACK.servers }, (_, k) => ({ k, y: dgxServerY(k) }));
export const h100FaceMgmtY = () => dgxMgmtY();
/** The DGX H100 rack's blanked units, bottom up: [first, last] unit of each run (under the servers, the 3U gap, above the switch). */
export const h100FaceBlanks = () => [[1, DGX_RACK.units[0] - 1], [DGX_RACK.units[1] + 8, DGX_RACK.units[2] - 1], [DGX_RACK.mgmtUnit + 1, 48]];

// a small seeded generator so every build paints the same foam
function rng(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }

export function paintNvlFace(g, w, h) {
  g.fillStyle = '#121418'; g.fillRect(0, 0, w, h);
  const row = (y, hgt, fill, leds) => { g.fillStyle = fill; g.fillRect(8, y, w - 16, hgt - 2); for (let i = 0; i < leds; i++) { g.fillStyle = i % 5 === 0 ? '#5cf29a' : '#1e8a55'; g.fillRect(16 + i * 9, y + hgt / 2 - 1.5, 4, 3); } };
  const dy = U / FACE_H * h;
  for (const { kind, y: center } of nvlFaceRows()) {
    const y = (FACE.top - center - U / 2) / FACE_H * h;
    row(y, dy, kind === 'compute' ? '#1d2026' : kind === 'switch' ? '#23303a' : '#2a2e35', kind === 'switch' ? 14 : kind === 'power' ? 6 : 2);
    if (kind === 'compute') { g.fillStyle = '#2d323a'; for (let x = 60; x < w - 20; x += 7) g.fillRect(x, y + 3, 4, Math.max(1, dy - 7)); }
  }
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
}

export function paintH100Face(g, w, h) {
  const F = FACE_H100, FH = F.top - F.bottom;
  const X = m => (m / F.w + 0.5) * w, Y = m => (F.top - m) / FH * h, SX = m => m / F.w * w, SY = m => m / FH * h;
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, w, h);                                  // the side channels of the 800 mm cabinet
  const { bezel, ears, logo, controls, SU } = DGX_RACK, [fr, fg, fb] = bezel.rgb, r = rng(7);
  // the 19-inch mounting rails either side of the chassis
  g.fillStyle = '#3a4048'; for (const s of [-1, 1]) g.fillRect(X(s * DGX_RACK.rail.x - DGX_RACK.rail.w / 2), 0, SX(DGX_RACK.rail.w), h);
  // blanking panels in every free unit, one rack unit each
  for (const [u0, u1] of h100FaceBlanks()) for (let u = u0; u <= u1; u++) {
    const y0 = dgxUnitY(u); if (y0 + U > F.top + 1e-6) continue;
    g.fillStyle = '#16191e'; g.fillRect(X(-0.22), Y(y0 + U) + 1, SX(0.44), SY(U) - 2);
  }
  for (const { y } of h100FaceServers()) {
    // the painted ears either side, then the foam bezel between them
    g.fillStyle = `rgb(${ears.rgb.join(',')})`; for (const ex of ears.x) g.fillRect(X(ex - ears.w / 2), Y(y + ears.h / 2), SX(ears.w), SY(ears.h));
    const bx = X(-bezel.w / 2), by = Y(y + bezel.h / 2), bw = SX(bezel.w), bh = SY(bezel.h);
    g.fillStyle = `rgb(${Math.round(fr * 0.86)},${Math.round(fg * 0.86)},${Math.round(fb * 0.86)})`; g.fillRect(bx, by, bw, bh);
    // open-cell foam at this distance: a fine web of lighter struts and dark pores
    for (let n = 0; n < 900; n++) {
      const dark = r() < 0.55, px = bx + 1 + r() * (bw - 3), py = by + 1 + r() * (bh - 3);
      g.fillStyle = dark ? `rgba(${Math.round(fr * 0.4)},${Math.round(fg * 0.4)},${Math.round(fb * 0.4)},0.7)` : `rgba(${Math.min(255, Math.round(fr * 1.08))},${Math.min(255, Math.round(fg * 1.08))},${Math.min(255, Math.round(fb * 1.08))},0.55)`;
      g.fillRect(px, py, 1 + (r() < 0.25 ? 1 : 0), 1);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(bx, by + bh - 2, bw, 2);
    // the smooth logo strip at the left (the relief in hall-finish.glb stands proud of it), and the right ear's controls
    g.fillStyle = `rgb(${logo.rgb.join(',')})`; g.fillRect(X(logo.x - logo.w / 2), Y(y + logo.h / 2), SX(logo.w), SY(logo.h));
    g.fillStyle = '#1a1c1f'; for (const dy of controls.dy.slice(0, 2)) g.fillRect(X(controls.x) - 1, Y(y + dy) - 1, 2, 2);
    g.fillStyle = '#3a2508'; g.fillRect(X(controls.x) - 1, Y(y + controls.dy[2]) - 1, 2, 2);
  }
  // the 1U management switch above the top chassis
  const my = h100FaceMgmtY(), mh = SY(DGX_RACK.mgmt.h), mt = Y(my + U / 2);
  g.fillStyle = '#2a2e35'; g.fillRect(X(-0.22), mt, SX(0.44), mh);
  g.fillStyle = '#0b0c0e'; for (let i = 0; i < 24; i++) g.fillRect(X(-0.19) + i * SX(0.0145), mt + mh * 0.3, SX(0.011), mh * 0.4);
}
