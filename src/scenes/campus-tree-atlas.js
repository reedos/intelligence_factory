// The leaf atlas of the campus trees: four sprays of leaves and an opaque strip for the bark, drawn here from numbers
// (no image file). tools/blender/build-campus-trees.py lays every leaf card's UVs on one of the four cells and every
// bark vertex on the strip, so the layout below and that file's ATLAS must agree.
//   512 x 512: cells 248 wide and 256 high in a 2 x 2 block from the left edge; the bark strip is the last 16 columns.
//   A cell's spray grows from the bottom middle of its cell (v = 0 in the card) toward the top.
// Brightness only, near white: the green is on the vertices. Alpha is the leaf outline with a soft edge about a texel
// and a half wide, which alpha-to-coverage turns into a clean edge at any size. Texels outside the leaves carry the
// leaves' mean tone at alpha 0, so no dark fringe is filtered in at the edges.
import { THREE } from '../kit.js';
import { TEX } from '../app/render-quality.js';

export const TREE_ATLAS = { size: 512, cellW: 248, cellH: 256, barkU: 63 / 64, lum: 0 };
const MARGIN = 9;
let atlas;

function spray(seed) {
  let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, span = (a, b) => a + (b - a) * rnd();
  const { cellW: W, cellH: H } = TREE_ATLAS, stems = [], leaves = [];
  const inside = (x, y) => x > MARGIN && x < W - MARGIN && y > MARGIN && y < H - MARGIN;
  const leaf = (x, y, angle, length) => {
    const tipX = x + Math.cos(angle) * length, tipY = y + Math.sin(angle) * length, width = length * span(.22, .3);
    // the widest point is about 0.4 of the way along, half the width each side
    const sideX = x + Math.cos(angle) * length * .4, sideY = y + Math.sin(angle) * length * .4, nx = -Math.sin(angle) * width, ny = Math.cos(angle) * width;
    if (!inside(tipX, tipY) || !inside(sideX + nx, sideY + ny) || !inside(sideX - nx, sideY - ny)) return;
    const warm = span(-.035, .05);
    leaves.push({ x, y, c: Math.cos(angle), s: Math.sin(angle), length, width, lum: span(.72, 1), tint: [1 + warm, 1, 1 - warm * .9], dark: rnd() < .5 ? 1 : -1 });
  };
  // a stem from (x, y): leaves to alternate sides, closer to the stem's line toward its tip, and one at the tip
  const stem = (x, y, angle, length, bend, thick, step) => {
    const pts = [[x, y]]; let a = angle, side = rnd() < .5 ? 1 : -1;
    for (let d = 0, next = step * span(.5, .9); d < length; d += 4) {
      a += bend * 4 / length; x += Math.cos(a) * 4; y += Math.sin(a) * 4;
      if (x < 3 || x > W - 3 || y < 0 || y > H - 3) break;
      pts.push([x, y]);
      if (d >= next) {
        const t = d / length;
        leaf(x, y, a + side * span(.75, 1.2) * (1 - .45 * t), span(38, 56) * (1 - .25 * t));
        side = -side; next += step * span(.75, 1.25);
      }
    }
    leaf(x, y, a + span(-.25, .25), span(38, 54));
    stems.push({ pts, thick });
    return pts;
  };
  const main = stem(W / 2 + span(-10, 10), 2, Math.PI / 2 + span(-.12, .12), H * .78, span(-.35, .35), 2.3, 17);
  // side shoots, left and right in turn, the low ones long enough to fill the cell's corners
  let side = rnd() < .5 ? 1 : -1;
  for (const at of [.06, .13, .24, .34, .46, .58, .7]) {
    const [x, y] = main[Math.min(main.length - 1, Math.round(at * main.length))];
    stem(x, y, Math.PI / 2 + side * span(.7, 1.2), span(90, 135) * (1 - at * .6), -side * span(.15, .6), 1.6, 15);
    side = -side;
  }
  return { stems, leaves };
}

export function campusTreeAtlas() {
  if (atlas) return atlas;
  const { size: S, cellW: W, cellH: H } = TREE_ATLAS, data = new Uint8Array(S * S * 4);
  const rgb = new Float32Array(S * S * 3), alpha = new Float32Array(S * S);
  // (x, y) are cell pixels with y up; the texture's rows run down the image as glTF's v does, so v_blender = 1 - row / S
  const put = (cx, cy, x, y, r, g, b, a) => {
    if (a <= 0) return;
    const px = cx * W + x, py = S - 1 - (cy * H + y), i = py * S + px, keep = 1 - a;
    rgb[i * 3] = rgb[i * 3] * keep + r * a; rgb[i * 3 + 1] = rgb[i * 3 + 1] * keep + g * a; rgb[i * 3 + 2] = rgb[i * 3 + 2] * keep + b * a;
    alpha[i] = a + alpha[i] * keep;
  };
  const cover = d => Math.min(1, Math.max(0, .5 - d / 1.6));
  for (let cell = 0; cell < 4; cell++) {
    const cx = cell % 2, cy = cell >> 1, { stems, leaves } = spray(9173 + cell * 7919);
    for (const { pts, thick } of stems) for (let k = 1; k < pts.length; k++) {
      const [x0, y0] = pts[k - 1], [x1, y1] = pts[k], half = thick * (1 - .55 * k / pts.length) / 2;
      for (let y = Math.floor(Math.min(y0, y1) - 3); y <= Math.max(y0, y1) + 3; y++) for (let x = Math.floor(Math.min(x0, x1) - 3); x <= Math.max(x0, x1) + 3; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const dx = x1 - x0, dy = y1 - y0, t = Math.min(1, Math.max(0, ((x + .5 - x0) * dx + (y + .5 - y0) * dy) / (dx * dx + dy * dy)));
        put(cx, cy, x, y, .46, .44, .36, cover(Math.hypot(x + .5 - x0 - dx * t, y + .5 - y0 - dy * t) - half));
      }
    }
    for (const L of leaves) {
      const reach = L.length + 2;
      for (let y = Math.max(0, Math.floor(L.y - reach)); y <= Math.min(H - 1, L.y + reach); y++) for (let x = Math.max(0, Math.floor(L.x - reach)); x <= Math.min(W - 1, L.x + reach); x++) {
        const dx = x + .5 - L.x, dy = y + .5 - L.y, along = dx * L.c + dy * L.s, across = dy * L.c - dx * L.s, u = along / L.length;
        if (u <= 0 || u >= 1) continue;
        // a pointed oval: round toward the stalk, drawn out to a tip
        const a = cover(Math.abs(across) - L.width * 2.62 * u ** .55 * (1 - u) ** .9);
        if (a <= 0) continue;
        const rib = 1 - .2 * Math.max(0, 1 - Math.abs(across) / 1.5), half = across * L.dark > 0 ? .9 : 1;
        const v = L.lum * rib * half * (.88 + .16 * u);
        put(cx, cy, x, y, v * L.tint[0], v * L.tint[1], v * L.tint[2], a);
      }
    }
  }
  // the leaves' mean tone, for the texels outside them and for the far tree's colour (the Blender file's ATLAS lum)
  let sum = [0, 0, 0], lin = 0, n = 0;
  for (let i = 0; i < S * S; i++) if (alpha[i] > .5) { for (let c = 0; c < 3; c++) sum[c] += rgb[i * 3 + c] / alpha[i]; lin += (rgb[i * 3 + 1] / alpha[i]) ** 2.2; n++; }
  const mean = sum.map(v => v / Math.max(1, n));
  TREE_ATLAS.lum = lin / Math.max(1, n); TREE_ATLAS.cover = n / (4 * W * H);
  for (let i = 0; i < S * S; i++) {
    const a = alpha[i], bark = i % S >= 2 * W;
    for (let c = 0; c < 3; c++) data[i * 4 + c] = bark ? 255 : Math.round(255 * Math.min(1, a > 1e-3 ? rgb[i * 3 + c] / a : mean[c]));
    data[i * 4 + 3] = bark ? 255 : Math.round(255 * a);
  }
  atlas = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.name = 'Campus tree leaf atlas';
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
  atlas.magFilter = THREE.LinearFilter; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.generateMipmaps = true;
  atlas.anisotropy = TEX.anisotropy; atlas.needsUpdate = true;
  return atlas;
}
