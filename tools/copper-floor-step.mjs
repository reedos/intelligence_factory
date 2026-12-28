// The copper plugs' floor under the guard (12/27/2026): node tools/copper-floor-step.mjs [file.glb]
// The fin field's floor ran on .01 mm above the slotted guard's top and ended there in an upright face: a hairline over the guard, black or
// gone from one frame to the next. Here the floor's rim on the two finned upper halves goes down by .04 mm, under the guard's top; the fins
// stand deeper than that, so nothing opens. Its front edge goes back by .75 mm too, clear of the two outer slots' ends, which it had filled. tools/blender/copper-cable-kit.py draws it so since, and a rebuilt file needs no patch (this
// finds no rim at the old height then, and changes nothing). As the Unreal build's Tools/blender_hd/link_kit_prep.py.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const FILE = process.argv[2] || 'public/models/copper-hardware.glb', DOWN = .04e-3, BACK = .75e-3, near = (v, a, b) => v > a && v < b;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(FILE), lid = doc.getRoot().listNodes().find(n => n.getName() === 'copper-hardware_cover_lid').getMesh();
const points = new Set(), v = []; let top = 0;
for (const p of lid.listPrimitives()) {
  const P = p.getAttribute('POSITION'), hits = [];
  for (let i = 0; i < P.getCount(); i++) {
    P.getElement(i, v);
    const x = Math.min(Math.abs(Math.abs(v[0]) - 9.63e-3), Math.abs(Math.abs(v[0] - 46e-3) - 9.63e-3));   // the floor's two long edges, on the ACC and the AEC
    if (x < .06e-3 && near(v[1], 23.615e-3, 23.705e-3) && (near(v[2], 16.38e-3, 16.49e-3) || near(v[2], -55.83e-3, -55.77e-3))) { hits.push([i, [...v]]); top = Math.max(top, v[1]); }
  }
  if (top > 23.695e-3) for (const [i, q] of hits) { points.add(q.map(a => a.toFixed(6)).join()); P.setElement(i, [q[0], q[1] - DOWN, q[2] - (q[2] > 0 ? BACK : 0)]); }
}
if (!points.size) { console.log(`${FILE}: no floor at the old height; nothing changed`); process.exit(0); }
if (points.size !== 24) throw new Error(`${points.size} corners, not 24: the lid has changed, look at it again`);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(FILE, doc);
console.log(`${FILE}: ${points.size} corners of the floor's rim lowered by .04 mm, the front ones set back .75`);
