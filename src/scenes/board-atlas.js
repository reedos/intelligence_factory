// Painted circuit boards for the levels inside the links (12/10/2026), carried from the Unreal build
// (its Tools/pcb_densify.py blank=..., SourceArt/hd/pcb/PCB_side_*; ue_if_board_atlas.py puts them on the boards).
// Those boards were plain solder mask here. Each picture is a generic routed board: trace bundles, ground pour with
// clearances, vias, a few passives. Representative art, not a layout of the product.
//   <stem>-col.webp   colour
//   <stem>-surf.webp  R height, G roughness, B metalness (as tray-pcb.js writes its own): one texture serves the
//                     bump, roughness and metalness slots
// The picture is laid over the board's own bounds, long side to long side, as the Unreal material projects it.
import { THREE } from '../kit.js';

const cache = new Map();
function maps(stem) {
  if (!cache.has(stem)) {
    const load = (kind, srgb) => {
      const t = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL || '/'}textures/pcb/${stem}-${kind}.webp?v=1`);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    };
    cache.set(stem, { col: load('col', true), surf: load('surf', false) });
  }
  return cache.get(stem);
}

// UVs over the mesh's two widest axes, 0 to 1 across its own bounds.
function planarUv(geometry) {
  geometry.computeBoundingBox();
  const b = geometry.boundingBox, size = b.getSize(new THREE.Vector3()).toArray(), min = b.min.toArray();
  const [a, c] = [0, 1, 2].sort((i, j) => size[j] - size[i]);
  const pos = geometry.attributes.position, uv = new Float32Array(pos.count * 2), at = ['getX', 'getY', 'getZ'];
  for (let i = 0; i < pos.count; i++) {
    uv[2 * i] = (pos[at[a]](i) - min[a]) / size[a];
    uv[2 * i + 1] = (pos[at[c]](i) - min[c]) / size[c];
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Paint every mesh under root whose material name passes `match`. `ownUv`: the mesh already has 0-1 UVs over its top.
 * Returns the number painted. Without a document (unit tests) nothing is loaded and nothing changes.
 */
export function paintBoards(root, stem, match, { ownUv = false, bump = 1 } = {}) {
  if (typeof document === 'undefined' || typeof document.createElementNS !== 'function') return 0;   // the unit tests' stub document cannot load an image
  // ?boards=0 leaves the boards plain: the Unreal build's level export (its Tools/web_export) paints its own atlas on its
  // own high-detail boards, and a board that arrives textured stays on the website's mesh there. As stage=0, metals=0.
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('boards') === '0') return 0;
  const { col, surf } = maps(stem), done = new Set();
  let count = 0;
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !match(o.material.name)) return;
    if (!ownUv && !o.geometry.userData.boardAtlasUv) { planarUv(o.geometry); o.geometry.userData.boardAtlasUv = true; }
    const m = o.material; count++;
    if (done.has(m)) return;
    done.add(m);
    m.map = col; m.color.set(0xffffff);
    m.roughnessMap = m.metalnessMap = m.bumpMap = surf; m.roughness = 1; m.metalness = 1; m.bumpScale = bump;
    m.userData.boardAtlas = stem; m.needsUpdate = true;
  });
  return count;
}
