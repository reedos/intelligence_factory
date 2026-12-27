// The copper cables' jackets close up (12/26/2026, close-up finding L9.3): a fine woven relief, as braided cable sleeves and
// matt jackets show it from a hand's width, and nothing from the overview. The jackets in copper-hardware.glb carry
// coordinates in centimetres, u round the cable and v along it from the ferrule (tools/blender/copper-cable-kit.py), so
// one small tile, drawn here, gives every cable the same thread. Presentation only.
import { THREE } from './side-kit.js';

const THREAD = 0.1;                                          // cm: one over-and-under of the weave; the kit's u is a whole number of these round
let tile;
function weave() {
  if (tile) return tile;
  const N = 128, canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
  const c = canvas.getContext('2d'), image = c.createImageData(N, N), tau = Math.PI * 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // two sets of threads on the slant, each rounded across and passing over and under the other
    const a = (x + y) / N, b = (x - y) / N, over = Math.sin(tau * a) * Math.sin(tau * b) > 0;
    const h = over ? Math.abs(Math.sin(tau * a)) : Math.abs(Math.sin(tau * b)), v = 90 + 130 * Math.sqrt(h), i = (y * N + x) * 4;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v; image.data[i + 3] = 255;
  }
  c.putImageData(image, 0, 0);
  tile = new THREE.CanvasTexture(canvas); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.anisotropy = 8; tile.repeat.set(1 / (2 * THREAD), 1 / (2 * THREAD));
  return tile;
}

/** Give the jackets under root their relief. */
export function wovenJackets(root, { bump = 1 } = {}) {
  const found = new Set();
  root.traverse(o => { if (o.isMesh && /^Plug cable jacket/.test(o.material?.name || '')) found.add(o.material); });
  const real = typeof document !== 'undefined' && typeof document.createElementNS === 'function';   // the unit tests' stub document has no pixels
  if (real) for (const m of found) { m.bumpMap = weave(); m.bumpScale = bump; m.needsUpdate = true; }
  return found.size;
}
