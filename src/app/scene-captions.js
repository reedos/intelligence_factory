// In-scene captions as page text. The side levels (module, CPO, coherent, copper) print their captions as sprites sized
// in world units, which land at 5 px type at the overview camera. Each such sprite (userData.caption = { text, color,
// height }) is hidden as a mesh and drawn as a DOM label at 11 px (12 px for a headline) instead, at the sprite's
// projected place; a label nudged off any pin, label, title or button it would cover, or left out if no place is clear.
import { overlapsRect } from './pin-layout.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
// the first of a few places down and up from (cx, cy) where a w x h box is clear of every obstacle, kept inside the view
export function placeCaption(cx, cy, w, h, obstacles, cw, ch, steps = [0, 14, -14, 28, -28, 42, -42, 56, -56, 70, -70]) {
  for (const dy of steps) {
    const left = clamp(cx - w / 2, 8, Math.max(8, cw - w - 8)), top = clamp(cy + dy - h / 2, 8, Math.max(8, ch - h - 8));
    const box = { left, right: left + w, top, bottom: top + h };
    if (!obstacles.some(o => overlapsRect(box, o, 2))) return box;
  }
  return null;
}

// `clear`: more to keep off than boxes (a level's own hardware, below); `offsets`: [dx, dy] places to try, nearest first
const NEAR = (() => {
  const out = [];
  for (let dy = -144; dy <= 144; dy += 12) for (let dx = -180; dx <= 180; dx += 20) out.push([dx, dy]);
  return out.sort((a, b) => Math.hypot(a[0], a[1] * 1.3) - Math.hypot(b[0], b[1] * 1.3));
})();
export function placeClear(cx, cy, w, h, obstacles, cw, ch, clear, offsets = NEAR) {
  for (const [dx, dy] of offsets) {
    const left = clamp(cx + dx - w / 2, 8, Math.max(8, cw - w - 8)), top = clamp(cy + dy - h / 2, 8, Math.max(8, ch - h - 8)), box = { left, right: left + w, top, bottom: top + h };
    if (!obstacles.some(o => overlapsRect(box, o, 2)) && clear(box)) return box;
  }
  return null;
}
// the outline of a set of points on the screen, counter-clockwise
export function outlineOf(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const h = []; for (const q of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
// how far a box stands off an outline, in pixels: the widest gap along any of their sides (0 or less: they touch)
export function gapTo(box, shape) {
  const corners = [[box.left, box.top], [box.right, box.top], [box.right, box.bottom], [box.left, box.bottom]];
  let gap = -Infinity;
  const along = (x, y) => {
    const span = list => list.reduce(([lo, hi], [a, b]) => { const v = a * x + b * y; return [Math.min(lo, v), Math.max(hi, v)]; }, [Infinity, -Infinity]), [a0, a1] = span(corners), [b0, b1] = span(shape);
    gap = Math.max(gap, b0 - a1, a0 - b1);
  };
  along(1, 0); along(0, 1);
  shape.forEach(([x, y], i) => { const [u, v] = shape[(i + 1) % shape.length], l = Math.hypot(u - x, v - y); if (l > 1e-6) along((v - y) / l, (x - u) / l); });
  return gap;
}

/** The corners of every part a level shows now, in the world: what its captions keep off (update's keepOff). */
export function partCorners(root, THREE) {
  const box = new THREE.Box3(), out = [];
  root.updateWorldMatrix(true, true);
  root.traverseVisible(o => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (o.isInstancedMesh && !o.boundingBox) o.computeBoundingBox();
    box.copy(o.isInstancedMesh ? o.boundingBox : o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    if (!box.isEmpty()) for (let i = 0; i < 8; i++) out.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
  });
  return out;
}
// a caption over more than one line is as wide as its longest line, not as wide as it may get: its backing ended far past the words
function fitLines(el) {
  el.style.width = '';
  const range = document.createRange(); range.selectNodeContents(el);
  const lines = [...range.getClientRects()], tops = new Set(lines.map(r => Math.round(r.top)));
  if (tops.size < 2) return;
  const style = getComputedStyle(el), words = Math.max(...lines.map(r => r.right)) - Math.min(...lines.map(r => r.left));
  el.style.width = `${Math.ceil(words + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)) + 1}px`;
}

const FAR = [0, 14, -14, 28, -28, 42, -42, 56, -56, 70, -70, 84, -84, 98, -98, 112, -112];
export function createSceneCaptions(container) {
  let owner = null, entries = [], frame = 0, lastW = 0, corners = null;
  const v = { project: null };
  const collect = root => {
    const found = [];
    root.traverse(o => { if (o.isSprite && o.userData.caption) found.push(o); });
    const known = new Map(entries.map(e => [e.sprite, e]));
    entries = found.map(sprite => {
      let e = known.get(sprite);
      if (!e) {
        const { text, color, height } = sprite.userData.caption, el = document.createElement('div');
        el.className = 'scene-cap' + (height >= 0.3 ? ' head' : ''); el.textContent = text; el.style.color = color; el.style.display = 'none';
        container.appendChild(el); sprite.material.visible = false; e = { sprite, el, w: 0, h: 0, height };
      }
      return e;
    });
    for (const [s, e] of known) if (!found.includes(s)) e.el.remove();
  };
  const clear = () => { for (const e of entries) e.el.remove(); entries = []; owner = null; corners = null; };
  return {
    // root: the level's THREE.Scene, or null where captions stay sprites; obstacles: boxes in the view's CSS pixels
    // keepOff: a level's hardware its captions must not cover: [{ id, points: [Vector3, ...] }]. A caption with an `own` id is the
    // name of that piece and stands nearer to it than to any other; `rank` (0 first) says who is placed first where room is short
    // `hardware`: the level's model. A caption that says so (`offHardware`) stands clear of all of it; on a phone every caption does:
    // the picture is small there, and one line of type covered the part it named
    update(root, camera, cw, ch, obstacles, THREE, keepOff = null, hardware = null) {
      if (root !== owner) { clear(); owner = root; frame = 0; }
      if (!root) return;
      const small = cw < 640, count = frame++;
      if (count % 30 === 0) { collect(root); corners = !keepOff && hardware && (small || entries.some(e => e.sprite.userData.caption.offHardware)) ? partCorners(hardware, THREE) : null; }
      v.project ||= new THREE.Vector3();
      for (const e of entries) if (!e.el.isConnected) container.appendChild(e.el);   // a level's panel rebuild empties the container
      const placed = [], wide = cw !== lastW; lastW = cw;
      const live = entries.filter(e => { for (let o = e.sprite; o; o = o.parent) if (!o.visible) return false; return true; })
        .map(e => { e.sprite.getWorldPosition(v.project); const p = v.project.clone().project(camera); return { e, x: (p.x + 1) / 2 * cw, y: (1 - p.y) / 2 * ch, ok: p.z > -1 && p.z < 1 }; })
        .sort((a, b) => b.e.height - a.e.height || a.y - b.y);
      live.sort((a, b) => (a.e.sprite.userData.caption.rank ?? 0) - (b.e.sprite.userData.caption.rank ?? 0));
      const shapes = (keepOff || (corners?.length ? [{ id: 'hardware', points: corners }] : null))?.map(({ id, points }) => ({ id, shape: outlineOf(points.map(q => { v.project.copy(q).project(camera); return [(v.project.x + 1) / 2 * cw, (1 - v.project.y) / 2 * ch]; })) }));
      const show = new Set();
      for (const { e, x, y, ok } of live) {
        if (!ok) continue;
        if (!e.w || wide) { e.el.style.display = 'block'; e.el.style.transform = 'translate(-9999px,0)'; fitLines(e.el); const r = e.el.getBoundingClientRect(); e.w = r.width; e.h = r.height; }
        // a headline may step further (it names the whole model, not one part): at 320 px the module's would otherwise
        // give way to a pin group badge
        const { own, rank, offHardware } = e.sprite.userData.caption, clear = shapes && (rank !== undefined || (!keepOff && (small || offHardware))) && (b => {
          const gaps = shapes.map(s => [s.id, gapTo(b, s.shape)]), mine = gaps.find(([id]) => id === own)?.[1] ?? Infinity;
          return gaps.every(([id, g]) => g >= (small ? 3 : 6) && (!own || id === own || g > mine));
        });
        const box = clear ? placeClear(x, y, e.w, e.h, [...obstacles, ...placed], cw, ch, clear) : placeCaption(x, y, e.w, e.h, [...obstacles, ...placed], cw, ch, e.height >= 0.3 ? FAR : undefined);
        if (!box) continue;
        placed.push(box); show.add(e);
        e.el.style.display = 'block'; e.el.style.transform = `translate(${box.left.toFixed(1)}px, ${box.top.toFixed(1)}px)`;
      }
      for (const e of entries) if (!show.has(e)) e.el.style.display = 'none';
    },
  };
}
