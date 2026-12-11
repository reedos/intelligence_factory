// The pluggable module's parts kit, merged into its runtime GLB: node tools/merge-module-kit.mjs
// The kit (tools/blender/module-parts-kit.py, carried from the Unreal build, 12/09/2026) is two GLBs of added parts in
// the module's own frame at the default exploded placement: real MPO receptacles with latches, ferrules, guide pins,
// fiber ends, boots and a bezel, the fiber array unit at the photonic chip's edge, and a moulded pull tab. This puts
// them under PART_MPO (board pieces, lowered by the board's 15 mm exploded offset) and 05_PULL_TAB of
// public/models/osfp-module-runtime.glb. The stand-ins they replace stay in the file (module-engine.js and the tests
// read their geometry); side-module-blender.js hides them (KIT_HIDES). Running it again replaces the kit's nodes.
// The file is written without reordering: its lane glow needs the authored vertex order (compress-models.mjs).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { mergeDocuments, prune } from '@gltf-transform/functions';
import { PropertyType } from '@gltf-transform/core';

const TARGET = 'public/models/osfp-module-runtime.glb', KIT = 'tools/blender/kits/module';
const PIECES = [['module-kit-board.glb', 'PART_MPO', [0, -0.015, 0]], ['module-kit-tab.glb', '05_PULL_TAB', [0, 0, 0]]];
const KIT_NODE = / G0\d P\d+$/;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(TARGET);
const root = doc.getRoot(), scene = root.listScenes()[0];
const norm = n => n.replace(/[\s_]+/g, ' ').trim().toLowerCase();
for (const n of root.listNodes()) if (KIT_NODE.test(n.getName())) n.dispose();

// 4x4 helpers (column-major, as glTF)
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const inv = m => {   // affine inverse
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m;
  const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
  const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, 0,
    (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  return [...r, -(r[0] * x + r[4] * y + r[8] * z), -(r[1] * x + r[5] * y + r[9] * z), -(r[2] * x + r[6] * y + r[10] * z), 1];
};
let added = 0, triangles = 0;
for (const [file, parentName, offset] of PIECES) {
  const kit = await io.read(`${KIT}/${file}`);
  const before = new Set(root.listNodes());
  mergeDocuments(doc, kit);
  const parent = root.listNodes().find(n => norm(n.getName()) === norm(parentName));
  if (!parent) throw new Error(`no node ${parentName} in ${TARGET}`);
  const toParent = inv(parent.getWorldMatrix());
  for (const node of root.listNodes()) {
    if (before.has(node) || !node.getMesh()) continue;
    const world = node.getWorldMatrix(); world[12] += offset[0]; world[13] += offset[1]; world[14] += offset[2];
    node.setMatrix(mul(toParent, world));
    parent.addChild(node); added++;
    for (const p of node.getMesh().listPrimitives()) triangles += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  }
}
// the kit files' own scenes and empty nodes are not wanted
for (const s of root.listScenes()) if (s !== scene) s.dispose();
root.setDefaultScene(scene);
await doc.transform(prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.MATERIAL, PropertyType.BUFFER], keepLeaves: true, keepAttributes: true, keepIndices: true }));
if (root.listBuffers().length > 1) { const [first, ...rest] = root.listBuffers(); for (const a of root.listAccessors()) a.setBuffer(first); rest.forEach(b => b.dispose()); }
await io.write(TARGET, doc);
console.log(`merged ${added} kit nodes, ${triangles} triangles into ${TARGET}`);
