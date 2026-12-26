// The site's own rack as the parts kit's measuring model: node tools/rack-kit-base.mjs <accel> <out.glb>
// (12/25/2026). tools/blender/rack-parts-kit.py measured the kit from the Unreal build's grouped high-detail rack of
// 11/01/2026. The site moved the side cover in and Vera Rubin's upper power shelves down on 12/03/2026, so the kit built
// from that model hung beside this rack. This writes public/models/compute-rack-<accel>.glb without its kit parts and
// without compression (Blender's importer reads no meshopt), one mesh a material, named "<group> | <material>" as the
// kit script reads groups: the power shelves' bezels in "trays", everything else in "frame". Nothing of the site's rack
// comes apart, so both groups' moves are zero; they are only the two kit files the merge expects.
//   blender -b --factory-startup --python-exit-code 1 -P tools/blender/rack-parts-kit.py -- <variant> <out_dir> site=<out.glb>
//   then copy the GLBs and the JSON to tools/blender/kits/rack and run tools/merge-link-kit.mjs rack-<accel>
import { writeFileSync } from 'node:fs';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const [accel, out] = process.argv.slice(2);
if (!accel || !out) throw new Error('usage: node tools/rack-kit-base.mjs gb200|gb300|rubin|h100 <out.glb>');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(`public/models/compute-rack-${accel}.glb`), root = doc.getRoot(), scene = root.listScenes()[0];
let kit = 0;
for (const n of root.listNodes()) if (/ kit /.test(n.getName()) && n.getExtras().kit) { n.dispose(); kit++; }
const nodes = root.listNodes().filter(n => n.getMesh());
let count = 0;
for (const node of nodes) {
  const world = node.getWorldMatrix();
  for (const p of node.getMesh().listPrimitives()) {
    const mat = p.getMaterial()?.getName() || 'none', group = /Power shelf bezel/.test(mat) ? 'trays' : 'frame';
    const mesh = doc.createMesh(`${group} ${mat}`).addPrimitive(p.clone());
    scene.addChild(doc.createNode(`p${count++} ${group} | ${mat}`).setMesh(mesh).setMatrix(world));
  }
}
for (const node of nodes) node.dispose();
for (const e of root.listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
await doc.transform(dequantize(), prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.ACCESSOR] }));
await io.write(out, doc);
writeFileSync(out.replace(/\.glb$/, '.json'), JSON.stringify({ kind: 'rack', from: `public/models/compute-rack-${accel}.glb`, moves_m: { trays: [0, 0, 0], frame: [0, 0, 0] } }, null, 1));
console.log(`${out}: ${count} meshes, ${kit} kit parts left out`);
