// Pierced sheet metal: the DGX H100's rear panel, card brackets, supply vents and fan guards (12/26/2026, close-up finding L4.7).
// The model carries each sheet as two flat faces (tools/blender/dgx-h100-kit.py); the holes, thousands of them, are cut here in
// the shader from the numbers both read (dgx-h100-layout.js DGX_SHEETS), so they cost four triangles a sheet and no download, and stay
// crisp at any distance. Hexagons stand flat side up in upright columns, every other column half a step up; slots stand in a grid.
// Both lattices are laid from the middle of their sheet, and a hole the sheet's edge would cut is left out, except on the fan
// guards, whose mesh runs on under its frame.
import * as THREE from 'three';
import { DGX_SHEETS } from './dgx-h100-layout.js';

const v = new THREE.Vector3();
/** The numbers of a sheet's material ('Tray sheet hex, steel'), or null. */
export const sheetOf = name => DGX_SHEETS.find(s => s.material === String(name).replace(/\.\d+$/, '')) ?? null;

// Each face's own middle and half size, in the record's units (10 cm; the file is in metres), laid on its corners: x, y from the middle, half width, half height.
function layFaces(geometry) {
  const pos = geometry.attributes.position, index = geometry.index, n = index ? index.count : pos.count, at = i => index ? index.getX(i) : i;
  const root = Int32Array.from({ length: pos.count }, (_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let t = 0; t < n; t += 3) { const a = find(at(t)); root[find(at(t + 1))] = a; root[find(at(t + 2))] = a; }
  const box = new Map(), data = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) { const k = find(i); if (!box.has(k)) box.set(k, new THREE.Box3()); box.get(k).expandByPoint(v.fromBufferAttribute(pos, i)); }
  for (let i = 0; i < pos.count; i++) {
    const b = box.get(find(i)); v.fromBufferAttribute(pos, i);
    data.set([(v.x - (b.min.x + b.max.x) / 2) * 10, (v.y - (b.min.y + b.max.y) / 2) * 10, (b.max.x - b.min.x) * 5, (b.max.y - b.min.y) * 5], i * 4);
  }
  geometry.setAttribute('aSheet', new THREE.BufferAttribute(data, 4));
}

const f = x => x.toFixed(5);
/** How far a point (x, y from the middle of a sheet half w by half h) is outside the nearest hole: negative inside one. The shader's own sum, for the tests. */
export function outsideHole(S, x, y, w, h) {
  if (S.kind === 'slot') {
    const n = Math.floor(2 * w / S.p + 1e-6), m = Math.max(1, Math.floor(2 * h / S.q + 1e-6)), near = (a, step, count) => { const o = (count - 1) / 2; return (Math.max(0, Math.min(count - 1, Math.round(a / step + o))) - o) * step; };
    return Math.max(Math.abs(x - near(x, S.p, n)) - S.open[0] * S.p / 2, Math.abs(y - near(y, S.q, m)) - S.open[1] * S.q / 2);
  }
  const c = S.p * Math.sqrt(3) / 2, half = S.open * S.p / 2, r = half / Math.cos(Math.PI / 6);
  let best = Infinity;
  for (const o of [0, 1]) {
    const cx = (2 * Math.round((x / c - o) / 2) + o) * c, cy = (Math.round(y / S.p - o / 2) + o / 2) * S.p, dx = Math.abs(x - cx), dy = Math.abs(y - cy);
    if (S.whole && (Math.abs(cx) + r > w - .006 || Math.abs(cy) + r > h - .006)) continue;
    best = Math.min(best, Math.max(dy, dy * .5 + dx * Math.sqrt(3) / 2) - half);
  }
  return Math.min(best, S.p);
}
const HOLES = S => S.kind === 'slot' ? `
  vec2 count = max(vec2(1.0), floor(2.0 * vSheet.zw / vec2(${f(S.p)}, ${f(S.q)}) + 1e-4)), off = (count - 1.0) * 0.5, step_ = vec2(${f(S.p)}, ${f(S.q)});
  vec2 cell = (clamp(floor(vSheet.xy / step_ + off + 0.5), vec2(0.0), count - 1.0) - off) * step_, d2 = abs(vSheet.xy - cell) - vec2(${f(S.open[0] * S.p / 2)}, ${f(S.open[1] * S.q / 2)});
  float outside = max(d2.x, d2.y);` : `
  float outside = ${f(S.p)};
  for (int k = 0; k < 2; k++) {
    float o = float(k); vec2 at = vec2((2.0 * floor((vSheet.x / ${f(S.p * Math.sqrt(3) / 2)} - o) * 0.5 + 0.5) + o) * ${f(S.p * Math.sqrt(3) / 2)}, (floor(vSheet.y / ${f(S.p)} - o * 0.5 + 0.5) + o * 0.5) * ${f(S.p)}), q = abs(vSheet.xy - at);
    ${S.whole ? `if (abs(at.x) + ${f(S.open * S.p / Math.sqrt(3))} > vSheet.z - 0.006 || abs(at.y) + ${f(S.open * S.p / Math.sqrt(3))} > vSheet.w - 0.006) continue;` : ''}
    outside = min(outside, max(q.y, q.y * 0.5 + q.x * 0.8660254) - ${f(S.open * S.p / 2)});
  }`;
const solidShare = S => S.kind === 'slot' ? 1 - S.open[0] * S.open[1] : 1 - S.open * S.open;

/**
 * Cuts the holes in every sheet under root. Near, a hole is a hole, its edge drawn over one pixel by the canvas's own multisampling.
 * Where the holes come closer than about three pixels apart the sheet closes and they are drawn on it, `dark` being what a hole shows of
 * the metal's light; under two pixels it takes the one tone of metal and hole together, so it neither shimmers nor glares. Returns how many materials it dressed.
 */
export function pierceSheets(root, { dark = .1 } = {}) {
  const seen = new Set();
  root.traverse(o => {
    const m = o.isMesh && !Array.isArray(o.material) ? o.material : null, S = m && sheetOf(m.name);
    if (!S) return;
    if (!o.geometry.attributes.aSheet) layFaces(o.geometry);
    o.castShadow = false;                                        // its shadow would be a closed plate's
    if (seen.has(m) || m.userData.pierced) return;
    seen.add(m); m.userData.pierced = S.material; m.alphaTest = .5; m.alphaToCoverage = true; m.side = THREE.DoubleSide;
    const own = Object.hasOwn(m, 'onBeforeCompile') ? m.onBeforeCompile : null, ownKey = own ? m.customProgramCacheKey() : m.type, share = solidShare(S);
    m.onBeforeCompile = (shader, renderer) => {
      own?.call(m, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSheet;\nvarying vec4 vSheet;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSheet = aSheet;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSheet;').replace('#include <alphatest_fragment>', `${HOLES(S)}
  vec2 sheetX = vec2(dFdx(vSheet.x), dFdy(vSheet.x)), sheetY = vec2(dFdx(vSheet.y), dFdy(vSheet.y));
  float pixel = max(max(length(sheetX), length(sheetY)), 1e-6), shut = smoothstep(0.22, 0.34, pixel / ${f(Math.min(S.p, S.q ?? S.p))});
  diffuseColor.a = max(clamp(0.75 + 0.5 * outside / pixel, 0.0, 1.0), shut);
  diffuseColor.rgb *= mix(1.0, mix(mix(${f(dark)}, 1.0, clamp(0.5 + outside / pixel, 0.0, 1.0)), ${f(share + (1 - share) * dark)}, smoothstep(0.42, 0.72, pixel / ${f(Math.min(S.p, S.q ?? S.p))})), shut);
  #include <alphatest_fragment>`);
    };
    m.customProgramCacheKey = () => `${ownKey}|pierced2|${S.material}|${dark}`;
    m.needsUpdate = true;
  });
  return seen.size;
}
