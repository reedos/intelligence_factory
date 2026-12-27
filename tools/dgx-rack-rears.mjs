// The DGX H100 rack's closed servers wear the server level's own rear: node tools/dgx-rack-rears.mjs [source.glb]
// Patches public/models/compute-rack-h100.glb (read from `source` where given) with tools/blender/kits/dgx-h100/dgx-h100-rack.glb
// (tools/blender/dgx-h100-kit.py -- rack). Run it again after that file changes.
//   - The closed servers' old cages, module noses and boots leave the file, and every other boot below the fiber manager with them:
//     rack-optics.js draws each boot with its lead.
//   - The new rear (pierced sheets, cage bay, brackets, six supplies, seated modules) goes in once and is instanced at the three
//     closed servers (EXT_mesh_gpu_instancing), with a black inside 45 mm deep behind the pierced sheets (their boxes have no rear face).
//   - The mounting ears take the server model's champagne (DGX_RACK.ears), here and in the hall's racks (public/models/hall-finish.glb).
import { readFileSync, writeFileSync } from 'node:fs';
import { Accessor, Logger, NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshGPUInstancing, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { mergeDocuments, prune, quantize, reorder, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { DGX, DGX_RACK, dgxRackZ, dgxServerY } from '../src/scenes/dgx-h100-layout.js';

const TARGET = 'public/models/compute-rack-h100.glb', REAR = 'tools/blender/kits/dgx-h100/dgx-h100-rack.glb', HALL = 'public/models/hall-finish.glb', SOURCE = process.argv[2] || TARGET;
const CLOSED = [0, 1, 3], rear = dgxRackZ().rear, half = DGX_RACK.SU / 2;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = (await io.read(SOURCE)).setLogger(new Logger(Logger.Verbosity.ERROR)), root = doc.getRoot(), scene = root.listScenes()[0];
const at = (m, e) => [0, 1, 2].map(k => m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]);
const linear = c => (c /= 255, c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
const ears = m => m.setBaseColorFactor([...DGX_RACK.ears.rgb.map(linear), 1]).setMetallicFactor(DGX_RACK.ears.metal).setRoughnessFactor(DGX_RACK.ears.rough);

const onClosed = y => CLOSED.some(k => Math.abs(y - dgxServerY(k)) < half);
let dropped = 0;
for (const n of root.listNodes()) {
  if (n.getExtras().dgxRear) { n.dispose(); continue; }                                                     // the last run's rears
  if (!n.getMesh()) continue;
  const m = n.getWorldMatrix();
  for (const p of n.getMesh().listPrimitives()) {
    const name = p.getMaterial()?.getName() || '', pos = p.getAttribute('POSITION'), index = p.getIndices().getArray(), e = [];
    const w = Array.from({ length: pos.getCount() }, (_, i) => at(m, pos.getElement(i, e)));
    const boot = /^MPO APC connector boot/.test(name), shell = /^Inserted flat top OSFP shell/.test(name), cap = /^Physical 21\.\d+$/.test(name);
    if (!boot && !shell && !cap) continue;
    const parent = w.map((_, i) => i), key = new Map(), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    w.forEach((v, i) => { const k = v.map(q => q.toFixed(5)).join(); if (key.has(k)) parent[i] = find(key.get(k)); else key.set(k, i); });
    for (let t = 0; t < index.length; t += 3) { const a = find(index[t]); parent[find(index[t + 1])] = a; parent[find(index[t + 2])] = a; }
    const parts = new Map();
    for (const i of index) { const c = find(i), b = parts.get(c) || parts.set(c, { lo: [9, 9, 9], hi: [-9, -9, -9] }).get(c); for (let k = 0; k < 3; k++) { b.lo[k] = Math.min(b.lo[k], w[i][k]); b.hi[k] = Math.max(b.hi[k], w[i][k]); } }
    const gone = b => { const y = (b.lo[1] + b.hi[1]) / 2, x = Math.max(Math.abs(b.lo[0]), Math.abs(b.hi[0]));
      return boot ? y < 2.3 : x < .22 && b.hi[2] < rear + .09 && b.hi[2] > rear - .05 && onClosed(y) && (shell || b.hi[1] - b.lo[1] < .02); };
    const keep = [];
    for (let t = 0; t < index.length; t += 3) if (gone(parts.get(find(index[t])))) dropped++; else keep.push(index[t], index[t + 1], index[t + 2]);
    if (keep.length === index.length) continue;
    if (!keep.length) { p.dispose(); continue; }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new (pos.getCount() > 65535 ? Uint32Array : Uint16Array)(keep)).setBuffer(pos.getBuffer()));
  }
  if (!n.getMesh().listPrimitives().length) { const mesh = n.getMesh(); n.dispose(); mesh.dispose(); }
}
for (const m of root.listMaterials()) if (/^DGX bezel (ears|rim) painted tan/.test(m.getName())) ears(m);

const kit = await io.read(REAR), k = kit.getRoot(), buffer = k.listBuffers()[0], stage = k.listScenes()[0], instanced = kit.createExtension(EXTMeshGPUInstancing);
const seats = new Float32Array(CLOSED.flatMap(i => [0, dgxServerY(i) - half, rear - DGX.ZB / 10])), translation = kit.createAccessor('seats').setType(Accessor.Type.VEC3).setArray(seats).setBuffer(buffer);
let one = 0;
for (const n of k.listNodes()) {
  const mesh = n.getMesh(); if (!mesh) continue;
  const material = mesh.listPrimitives()[0].getMaterial().getName(), modules = /modules kit/.test(n.getName());
  for (const p of mesh.listPrimitives()) { weldPrimitive(p, {}); one += p.getIndices().getCount() / 3; }
  stage.addChild(kit.createNode(`Blender hardware kit DGX rear${modules ? ' modules' : ''} ${material}`).setMesh(mesh).setMatrix(n.getWorldMatrix()).setExtras({ kit: true, dgxRear: true })
    .setExtension('EXT_mesh_gpu_instancing', instanced.createInstancedMesh().setAttribute('TRANSLATION', translation)));
}
for (const n of k.listNodes()) if (!n.getExtras().dgxRear) n.dispose();
mergeDocuments(doc, kit);
for (const s of root.listScenes()) if (s !== scene) { for (const n of s.listChildren()) scene.addChild(n); s.dispose(); }
root.setDefaultScene(scene);
await doc.transform(
  prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.ACCESSOR, PropertyType.BUFFER], keepLeaves: true, keepAttributes: true, keepIndices: true }),
  reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(?!POSITION$|TRANSLATION$)/, cleanup: false }),
  prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
if (root.listBuffers().length > 1) { const [first, ...rest] = root.listBuffers(); for (const a of root.listAccessors()) a.setBuffer(first); rest.forEach(b => b.dispose()); }
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(TARGET, doc);
console.log(`${TARGET}: ${dropped} old triangles out; one rear ${one} triangles, drawn at ${CLOSED.length} servers (${one * CLOSED.length})`);
// the hall's racks: only the ears' numbers in the file's own JSON, every mesh byte for byte as it is
const file = readFileSync(HALL), length = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + length)), tan = json.materials.find(m => /^DGX bezel ears/.test(m.name));
Object.assign(tan.pbrMetallicRoughness, { baseColorFactor: [...DGX_RACK.ears.rgb.map(linear), 1], metallicFactor: DGX_RACK.ears.metal, roughnessFactor: DGX_RACK.ears.rough });
const text = Buffer.from(JSON.stringify(json)), chunk = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), rest = file.subarray(20 + length), head = Buffer.from(file.subarray(0, 20));
head.writeUInt32LE(20 + chunk.length + rest.length, 8); head.writeUInt32LE(chunk.length, 12);
writeFileSync(HALL, Buffer.concat([head, chunk, rest]));
console.log(`${HALL}: the ears in the server's champagne`);
