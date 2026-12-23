// The campus trees (tools/blender/build-campus-trees.py): three species at three levels of detail, one mesh a tree with
// its colours on the vertices and its leaf cards' UVs on the atlas of campus-tree-atlas.js.
//   campus-trees-far.glb   TREE_A|B|C_L2: a trunk and a few crown lobes, under 200 triangles; every device loads it
//   campus-trees-near.glb  TREE_A|B|C_L0 and _L1: the leafy trees for the camera's neighbourhood; desktop only
import { gltfLoader } from './gltf-loader.js';
const source = {}, pending = {}, cache = new Map();
const load = part => source[part] ? Promise.resolve(source[part])
  : pending[part] ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/campus-trees-${part}.glb?v=1`)
    .then(g => { g.scene.updateMatrixWorld(true); return source[part] = g.scene; }).catch(e => { delete pending[part]; throw e; });
// mobile: a phone never draws the leafy levels, so it does not download them
export const preloadCampusTrees = ({ mobile = false } = {}) => Promise.all([load('far'), ...(mobile ? [] : [load('near')])]);
export const hasCampusTrees = part => !!source[part];
const SPECIES = ['A', 'B', 'C'];   // the catalog's TREE0, TREE1, TREE2
// level 0 and 1 come from the near file, 2 from the far file. The geometry keeps its normals, UVs and colours (the
// builder path of kit.js strips them), is shared by every caller, and is in metres with y up.
export function campusTreeGeometry(variant, level) {
  const name = `TREE_${SPECIES[variant]}_L${level}`;
  if (cache.has(name)) return cache.get(name);
  let mesh; source[level === 2 ? 'far' : 'near']?.getObjectByName(name)?.traverse(o => { if (o.isMesh) mesh = o; });
  if (!mesh) throw new Error(`Missing campus tree ${name}`);
  const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geometry.userData.blender = { asset: `campus-trees-${level === 2 ? 'far' : 'near'}`, part: name };
  geometry.computeBoundingSphere();
  cache.set(name, geometry);
  return geometry;
}
