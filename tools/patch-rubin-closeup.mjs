// Two repairs to the Rubin tray's file (12/25/2026, close-up review): node tools/patch-rubin-closeup.mjs
// Both leave everything else in public/models/compute-tray-rubin.glb alone, and running it again finds nothing to do.
// 1. The rear coolant coupling, put with the loop it ends. The authored file kept two plain cylinders at the end of each side rail outside the cooling layer. While the loop is
// seated they are hidden inside the parts kit's coupling; when the viewer lifts the loop they stayed behind, a round end in
// mid-air over the side wall. This removes them (the kit's coupling is part of the loop and lifts with it). tray-rubin.js
// now draws the native pair in the loop, so a full Blender rebuild carries them there.
// 2. The chip on each Vera package was bare nickel, a blank grey card in the middle of the chip-to-chip view. The same
// triangles get their own material, dark polished silicon like the GPUs' dies.
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const file = 'public/models/compute-tray-rubin.glb', doc = await io.read(file), root = doc.getRoot(), buffer = root.listBuffers()[0];
const AXIS_Y = .5476, at = ([x, y, z]) => Math.hypot(Math.abs(x) * 10 - 2.02, y * 10 - AXIS_Y) < .0765 && z * 10 < -4.28 && z * 10 > -4.53;
let removed = 0;
for (const node of root.listNodes()) {
  if (!node.getMesh() || !/^Blender hardware/.test(node.getName())) continue;
  const m = node.getWorldMatrix(), e = [0, 0, 0], world = ([x, y, z]) => [0, 1, 2].map(k => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
  for (const prim of node.getMesh().listPrimitives()) {
    const p = prim.getAttribute('POSITION'), index = prim.getIndices().getArray(), inside = Array.from({ length: p.getCount() }, (_, i) => at(world(p.getElement(i, e)))), keep = [];
    for (let t = 0; t < index.length; t += 3) if (!(inside[index[t]] && inside[index[t + 1]] && inside[index[t + 2]])) keep.push(index[t], index[t + 1], index[t + 2]);
    if (keep.length === index.length) continue;
    removed += (index.length - keep.length) / 3; console.log(node.getName(), (index.length - keep.length) / 3, 'triangles');
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new index.constructor(keep)).setBuffer(buffer));
    compactPrimitive(prim);                         // and the vertices nothing uses now
  }
}
let recut = 0;
const isChip = ([x, y, z]) => y * 10 > .196 && y * 10 < .214 && Math.abs(Math.abs(x * 10 - .09) - 1.1) < .18 && z * 10 > -.9 && z * 10 < -.55;
for (const node of root.listNodes()) {
  if (!node.getMesh() || !/^Blender hardware/.test(node.getName())) continue;
  const m = node.getWorldMatrix(), e = [0, 0, 0], world = ([x, y, z]) => [0, 1, 2].map(k => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
  for (const prim of node.getMesh().listPrimitives()) {
    if (prim.getMaterial()?.getName() !== 'Physical 46.002') continue;        // kit.js MAT.nickel, as exported
    const p = prim.getAttribute('POSITION'), index = prim.getIndices().getArray(), inside = Array.from({ length: p.getCount() }, (_, i) => isChip(world(p.getElement(i, e)))), keep = [], chip = [];
    for (let t = 0; t < index.length; t += 3) (inside[index[t]] && inside[index[t + 1]] && inside[index[t + 2]] ? chip : keep).push(index[t], index[t + 1], index[t + 2]);
    if (!chip.length) continue;
    const die = root.listMaterials().find(a => /^GPU die silicon backside/.test(a.getName()));
    const silicon = doc.createMaterial('Vera die silicon').setBaseColorFactor(die.getBaseColorFactor()).setMetallicFactor(.6).setRoughnessFactor(.34);
    const cut = list => doc.createAccessor().setType('SCALAR').setArray(new index.constructor(list)).setBuffer(buffer);
    const part = prim.clone().setMaterial(silicon).setIndices(cut(chip)); prim.setIndices(cut(keep));
    node.getMesh().addPrimitive(part); compactPrimitive(prim); compactPrimitive(part);
    recut += chip.length / 3; console.log(node.getName(), chip.length / 3, 'triangles to silicon');
  }
}
if (!removed && !recut) { console.log('nothing to do'); process.exit(); }
await doc.transform(prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(file, doc);
