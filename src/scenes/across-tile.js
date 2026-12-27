// What the land of the US map looks like close in, drawn once into a tile that repeats every 51.2 km (12/27/2026,
// close-up review L0.5: up close the fields were square camouflage and every city was gold glitter).
//   red    farmland in blocks of many sizes: mile sections cut into halves, quarters and strips, patches that follow
//          their own direction, with roads, tree lines, woodlots and creeks between them; 0.5 is the land's own tone
//   green  a city's main streets: a road every mile and half mile, avenues across them, a few freeways
//   blue   its side streets and lit lots
// The shader (across-ground.js) lays it over the real land and gives the streets only the light the satellite saw.
// The pattern is invented and seeded: it shows how such land and cities are laid out, not where any real road runs. No
// outside data and nothing to download.
import * as THREE from 'three';

export const TILE_KM = 51.2, MILE = 1.6;
const seeded = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// a generator: it pauses as it goes, so a page can draw it between frames (preloadLandTile)
export function* drawLandTile(g, S) {
  let r = seeded(11);
  const k = S / TILE_KM, N = Math.round(TILE_KM / MILE), M = S / N, px = km => Math.max(1, km * k);
  const red = v => `rgb(${Math.max(0, Math.min(255, Math.round(v)))},0,0)`, gauss = () => (r() + r() + r() - 1.5) / 0.75;
  // whatever is not square to the sections runs on over the tile's edges: drawn again on the far side where it leaves
  // by one. `at`: [x, y, reach], what it covers; without it, everywhere
  const wrap = (draw, at) => { for (const x of [-S, 0, S]) for (const y of [-S, 0, S]) {
    if (at && (at[0] + x + at[2] < 0 || at[0] + x - at[2] > S || at[1] + y + at[2] < 0 || at[1] + y - at[2] > S)) continue;
    g.save(); g.translate(x, y); draw(x, y); g.restore();
  } };
  const blob = (x, y, rad, q) => { g.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * 2 * Math.PI, d = rad * (1 + .28 * Math.sin(2 * a + q) + .16 * Math.sin(5 * a + 2 * q)); g.lineTo(x + d * Math.cos(a), y + d * Math.sin(a)); } g.closePath(); };

  // ---- farmland
  g.globalCompositeOperation = 'source-over'; g.fillStyle = red(126); g.fillRect(0, 0, S, S);
  const field = (x, y, w, h, tone) => {
    g.fillStyle = red(tone); g.fillRect(x, y, w, h);
    if (r() < .3) {                                                    // strips: two crops side by side, along the longer edge
      const n = 2 + Math.floor(r() * 5), t = 7 * gauss();
      for (let i = 0; i < n; i += 2) { g.fillStyle = red(tone + t); w > h ? g.fillRect(x, y + h * i / n, w, h / n) : g.fillRect(x + w * i / n, y, w / n, h); }
    }
  };
  const cut = (x, y, w, h, deep) => {
    if (deep > 0 && r() < .82) {
      const u = r() < .6 ? .5 : r() < .5 ? .34 : .7;
      if (w > h * 1.4 || (h < w * 1.4 && r() < .5)) { cut(x, y, w * u, h, deep - 1); cut(x + w * u, y, w * (1 - u), h, deep - 1); }
      else { cut(x, y, w, h * u, deep - 1); cut(x, y + h * u, w, h * (1 - u), deep - 1); }
    } else field(x, y, w, h, 126 + 21 * gauss());
  };
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) cut(i * M, j * M, M, M, r() < .12 ? 0 : r() < .4 ? 2 : 4); yield; }
  const turned = [];                                                    // country that never took the mile grid
  for (let n = 0; n < 13; n++) turned.push([r() * S, r() * S, px(2.4 + 3.4 * r()), r() * 6, .25 + r() * 1.05]);
  for (const [x, y, rad, q, a] of turned) {
    const cells = []; const cw = px(.55 + .5 * r()), ch = px(.4 + .4 * r());
    for (let u = -rad * 1.5; u < rad * 1.5; u += cw) for (let v = -rad * 1.5 - r() * ch; v < rad * 1.5; v += ch) cells.push([u, v, cw * (r() < .2 ? 2 : 1), ch * (r() < .3 ? 2 : 1), 122 + 19 * gauss()]);
    wrap(() => { blob(x, y, rad, q); g.clip(); g.translate(x, y); g.rotate(a); for (const c of cells) { g.fillStyle = red(c[4]); g.fillRect(c[0], c[1], c[2], c[3]); } }, [x, y, 1.45 * rad]);
    yield;
  }
  const woods = [];
  for (let n = 0; n < (S > 1500 ? 210 : 120); n++) { const x = r() * S, y = r() * S, w = .15 + .5 * r() * r(), a = r() * 3.1; for (let i = 10 + Math.floor(r() * 26); i > 0; i--) { const u = px(w) * gauss(), v = px(w * .4) * gauss(); woods.push([x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a), px(.03 + .07 * r()), 76 + 16 * r()]); } }
  const curve = (pts, w, c, a = 1) => { g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = Math.max(1, w); g.lineJoin = g.lineCap = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.globalAlpha = 1; };
  const creeks = [];
  for (let n = 0; n < 5; n++) {                                         // a creek crosses the whole tile and meets itself; its branches wander off it
    const main = [], ph = [r() * 6, r() * 6, r() * 6], y0 = S * (n + r()) / 5, down = n % 2, at = u => S * (.05 * Math.sin(2 * Math.PI * u + ph[0]) + .022 * Math.sin(8 * Math.PI * u + ph[1]) + .008 * Math.sin(26 * Math.PI * u + ph[2]) + .003 * Math.sin(70 * Math.PI * u));
    for (let i = 0; i <= 260; i++) { const u = i / 260, p = [u * S, y0 + at(u)]; main.push(down ? [p[1], p[0]] : p); }
    creeks.push([main, 1]);
    for (let b = 0; b < 9; b++) { let [x, y] = main[Math.floor(r() * 255)], a = r() * 6.28; const side = [[x, y]]; for (let i = 0; i < 26 + r() * 30; i++) { a += .55 * gauss(); x += px(.16) * Math.cos(a); y += px(.16) * Math.sin(a); side.push([x, y]); } creeks.push([side, .55]); }
  }
  wrap(() => {
    for (const [p, w] of creeks) { curve(p, px(.34) * w, red(92), .55); curve(p, px(.15) * w, red(72)); }
  });
  yield;
  for (const [x, y, d, t] of woods) { g.fillStyle = red(t); for (const u of x < 2 * d ? [x, x + S] : x > S - 2 * d ? [x, x - S] : [x]) for (const v of y < 2 * d ? [y, y + S] : y > S - 2 * d ? [y, y - S] : [y]) { g.beginPath(); g.arc(u, v, d, 0, 7); g.fill(); } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const flat of [true, false]) {      // section roads, and trees along some fields
    const x = i * M, y = j * M, line = (at, w, c) => { g.fillStyle = red(c); flat ? g.fillRect(x, y + at, M, w) : g.fillRect(x + at, y, w, M); };
    if (r() < .8) line(0, px(.03), 158 + 14 * r());
    if (r() < .3) { const at = M * [.5, .25, .75, .34, .97][Math.floor(r() * 5)], a = r() < .5 ? 0 : r() * .7, b = Math.min(1 - a, .15 + r() * .85); g.fillStyle = red(92); flat ? g.fillRect(x + a * M, y + at, b * M, px(.045)) : g.fillRect(x + at, y + a * M, px(.045), b * M); }
    if (r() < .35) { g.fillStyle = red(200); g.fillRect(x + r() * M, y + px(.09), px(.05), px(.05)); g.fillStyle = red(80); g.fillRect(x + r() * M, y + px(.12), px(.09), px(.07)); }
  }

  yield;
  // ---- a city's streets, added in green and blue over the land's red
  const green = a => `rgba(0,255,0,${a})`, blue = a => `rgba(0,0,255,${a})`, HALF = M / 2;
  g.globalCompositeOperation = 'lighter';
  const block = (x, y, w, h, spread) => {                              // side streets of one half-mile block: one way or the other
    if (r() < .14) return;                                              // a park, a yard, a field: dark
    const long = r() < .5, n = 2 + Math.floor(r() * 4), a = (.3 + .5 * r()) * spread;
    for (let i = 1; i <= n; i++) { g.fillStyle = blue(a * (.6 + .4 * r())); long ? g.fillRect(x, y + h * i / (n + 1), w, px(.03)) : g.fillRect(x + w * i / (n + 1), y, px(.03), h); }
    if (r() < .4) { g.fillStyle = blue(a * .7); long ? g.fillRect(x + w * (.3 + .4 * r()), y, px(.03), h) : g.fillRect(x, y + h * (.3 + .4 * r()), w, px(.03)); }
    if (S > 1500) for (let i = r() * 5; i > 0; i--) { g.fillStyle = blue(.5 + .5 * r()); const s = px(.03 + .05 * r()); g.fillRect(x + r() * w, y + (r() < .6 ? r() * px(.12) : r() * h), s, s); }
  };
  const main = (x, y, len, w, a, flat) => {
    const bar = (u, l, k) => { g.fillStyle = green(k); flat ? g.fillRect(x + u, y - w / 2, l, w) : g.fillRect(x - w / 2, y + u, w, l); };
    bar(0, len, a * .5);
    for (let i = S > 1500 ? 2 : 1; i > 0; i--) { const l = len * (.08 + .3 * r()); bar(r() * (len - l), l, a * (.3 + .6 * r())); }      // the lit stretches: shops, crossings
  };
  const rowOf = (n, ox, oy, j) => { for (let i = 0; i < n; i++) block(ox + i * HALF, oy + j * HALF, HALF, HALF, 1); };
  const mains = (n, ox, oy, i) => {
    for (let j = 0; j < n; j++) for (const flat of [true, false]) {
      const mile = (flat ? j : i) % 2 === 0;
      if (r() < (mile ? .1 : .42)) continue;
      main(ox + i * HALF, oy + j * HALF, HALF, px(mile ? .05 : .038), mile ? .55 + .45 * r() : .2 + .3 * r(), flat);
    }
  };
  const grid = (n, ox, oy) => { for (let j = 0; j < n; j++) rowOf(n, ox, oy, j); for (let i = 0; i < n; i++) mains(n, ox, oy, i); };
  for (let j = 0; j < 2 * N; j++) { rowOf(2 * N, 0, 0, j); yield; }
  for (let i = 0; i < 2 * N; i++) { mains(2 * N, 0, 0, i); if (i % 4 === 3) yield; }
  // older quarters turned to a river or a railway, not to the compass
  for (const [x, y, rad, q, a] of turned.slice(0, 7)) { yield; wrap(() => {
    blob(x, y, rad, q); g.clip(); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(255,0,0)'; g.fillRect(x - 2 * rad, y - 2 * rad, 4 * rad, 4 * rad);
    g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(a); const n = Math.ceil(1.35 * rad / HALF) * 2, seed = r; r = seeded(Math.round(x)); grid(n, -n * HALF / 2, -n * HALF / 2); r = seed;
  }, [x, y, 1.45 * rad]); }
  const avenue = (dx, dy, w, a) => { const x = r() * S, y = r() * S; for (let i = -Math.abs(dy) - 1; i <= Math.abs(dy) + 1; i++) for (let j = -Math.abs(dx) - 1; j <= Math.abs(dx) + 1; j++) { g.strokeStyle = green(a); g.lineWidth = px(w); g.beginPath(); g.moveTo(x + i * S - dx * S, y + j * S - dy * S); g.lineTo(x + i * S + dx * S, y + j * S + dy * S); g.stroke(); } };
  avenue(1, 1, .05, .5); avenue(1, -1, .05, .5); avenue(2, 1, .045, .45); avenue(1, -2, .045, .45);
  for (let n = 0; n < 4; n++) {                                         // freeways: long easy bends
    const p = [], q = [r() * 6, r() * 6], c = S * (n + r()) / 4;
    for (let i = 0; i <= 120; i++) { const u = i / 120, d = c + S * (.045 * Math.sin(2 * Math.PI * u + q[0]) + .018 * Math.sin(6 * Math.PI * u + q[1])); p.push(n % 2 ? [d, u * S] : [u * S, d]); }
    wrap(() => curve(p, px(.075), green(.7)));
  }
  g.globalCompositeOperation = 'source-over';
}

const tiles = {};
function start(mobile) {
  const S = mobile ? 1024 : 2048;
  if (!tiles[S]) {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const t = new THREE.CanvasTexture(c); t.name = 'Fields and streets'; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = mobile ? 4 : 8;
    tiles[S] = { texture: t, steps: drawLandTile(c.getContext('2d', { willReadFrequently: true }), S), done: false };
  }
  return tiles[S];
}
// before the level is built: drawn a few milliseconds at a time (about 0.2 s in all on a desktop)
export async function preloadLandTile(mobile = false) {
  if (typeof document === 'undefined') return;
  const w = start(mobile);
  while (!w.done) {
    const until = performance.now() + 8;
    while (!w.done && performance.now() < until) w.done = !!w.steps.next().done;
    if (!w.done) await new Promise(r => setTimeout(r, 0));
  }
}
export function landTile(mobile = false) {
  const w = start(mobile); while (!w.done) w.done = !!w.steps.next().done;
  return w.texture;
}
