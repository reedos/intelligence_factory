// A level's parts kit, merged into its GLB: node tools/merge-link-kit.mjs coherent|copper|tray-<accel>|rack-<accel>
// The kits (tools/blender/kits/<dir>, carried from the Unreal build, 12/09/2026) are GLBs of added parts in the frame
// and pose of the level's model (public/models/<name>-hardware.glb, or compute-<name>.glb for the trays). Each kit file's meshes go under one node of that model (or its root),
// so they ride with that layer when the module closes, and the plain stand-ins they replace are removed. Kit nodes take
// the model's own naming, <name>-hardware_<group>_kit_<material> (scene code and tests pick parts by group: _base_,
// _itla_, _pull_); the trays' are "Blender hardware kit <material>", and "Blender cooling kit <material>" under the
// cooling layer's node, which the level's lift moves. Running it again replaces them. The file is written meshopt-compressed, as
// tools/compress-models.mjs leaves it.
import { dgxServerY, dgxRackZ } from '../src/scenes/dgx-h100-layout.js';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { mergeDocuments, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const KITS = {
  coherent: {
    // file, parent node (null: the model's root, which the scene sorts into the board layer by height), name group
    pieces: [['coherent-parts-board.glb', null, 'base'], ['coherent-parts-cover.glb', 'OSFP release pull tab', 'pull']],
    groups: { 'ITLA case kovar': 'itla' },   // a mesh in a group other than its file's
    // the stand-ins, by the one material each is drawn in (kit.json "hide")
    replaced: ['Molded LC receptacle body', 'Zirconia ferrule sleeve', 'Molded black cable boot', 'Kovar fiber feedthrough', 'Polyimide flex tail',
      'Nano ITLA nickel case', 'Fiber attach glass', 'Physical 9', 'Pull tab white (coherent, no MSA row)'],
  },
  copper: {
    // nothing here closes: every piece sits at the model's root (kit.json "replaces_hide")
    pieces: [['copper-twinax.glb', null, 'base'], ['copper-cable.glb', null, 'base'], ['copper-shell.glb', null, 'base']],
    replaced: ['Twinax foil shield', 'Twinax dielectric', 'Twinax conductor copper', 'Tinned drain wire', 'Solder fillet', 'Molded black cable boot.001',
      'Purple LSZH jacket (Credo AEC)', 'Cable end copper', 'Cable end filler', 'Cable end insulation', 'Cable end shield foil', 'Sectioned overmold face'],
  },
};
// The trays: nothing is removed (every piece encloses its stand-in or stands over it: kit-<accel>.json "hide_note").
// The front and rear pieces sit at the model's root; Vera Rubin's cold-plate fittings go under the cooling layer.
const tray = (accel, files) => ({ dir: 'tray', target: `compute-tray-${accel}`, replaced: [],
  pieces: files.map(f => [`tray-parts-${f}-${accel}.glb`, f === 'cold' ? 'IFX_COOLING_LAYER' : null, f === 'cold' ? 'cooling' : 'hardware']),
  nodeName: (group, mesh) => `Blender ${group} kit ${mesh}`, extras: group => group === 'cooling' ? { ifxLayer: 'cooling', kit: true } : { kit: true } });
Object.assign(KITS, { 'tray-rubin': tray('rubin', ['front', 'static', 'cold']), 'tray-gb200': tray('gb200', ['front', 'static']),
  'tray-gb300': tray('gb300', ['front', 'static']) });   // the DGX H100's tray is a kit of its own (tools/blender/dgx-h100-kit.py)
// The racks: every piece stands over the plain face it replaces (kit-<variant>.json "covers"); nothing here
// moves, so all of it sits at the model's root. GB200 and GB300 share the NVL72 cabinet's kit.
// The fiber jackets and the DGX H100's supply cords leave the file: rack-optics.js and rack.js draw them along their own routes (12/25/2026).
const rack = (accel, variant, files) => ({ dir: 'rack', target: `compute-rack-${accel}`, replaced: ['', '.001', '.002', '.003'].map(n => `Optical patch cable jacket${n}`).concat('C19/C20 power cord jacket'),
  pieces: files.map(f => [`rack-parts-${f}-${variant}.glb`, null, 'hardware']),
  nodeName: (group, mesh) => `Blender ${group} kit ${mesh}`, extras: () => ({ kit: true }) });
Object.assign(KITS, { 'rack-rubin': rack('rubin', 'rubin', ['frame', 'trays']), 'rack-gb200': rack('gb200', 'gb', ['frame', 'trays']),
  'rack-gb300': rack('gb300', 'gb', ['frame', 'trays']), 'rack-h100': rack('h100', 'h100', ['frame']) });
// The closed DGX H100 servers' rears leave the file too: run tools/dgx-rack-rears.mjs after this, which puts the server model's own there. `strip`:
// a material's triangles that lie wholly inside a box [min, max] in meters, or all of them.
const rearZ = dgxRackZ().rear;
KITS['rack-h100'].strip = [['Molded C19/C20 plug'], ['Physical 1.023'],
  ['Physical 8', [0, 1, 3].map(k => [[-.21, dgxServerY(k) - .176, rearZ - .02], [.21, dgxServerY(k) - .15, rearZ + .004]])]];
const name = process.argv[2], kit = KITS[name];
if (!kit) throw new Error(`usage: node tools/merge-link-kit.mjs ${Object.keys(KITS).join('|')}`);
const TARGET = `public/models/${kit.target || `${name}-hardware`}.glb`, DIR = `tools/blender/kits/${kit.dir || name}`;
const isKit = n => /_kit_/.test(n.getName()) || / kit /.test(n.getName()) && n.getExtras().kit;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(TARGET), root = doc.getRoot(), scene = root.listScenes()[0];
const tris = node => node.getMesh().listPrimitives().reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
// a node leaves with its mesh's primitives: left behind, they kept the last kit's vertex data in the file (12/25/2026)
const drop = n => { const mesh = n.getMesh(); n.dispose(); if (mesh && !root.listNodes().some(q => q.getMesh() === mesh)) { mesh.listPrimitives().forEach(p => p.dispose()); mesh.dispose(); } };
for (const n of root.listNodes()) if (isKit(n)) drop(n);
let removed = 0, removedTris = 0;
for (const n of root.listNodes()) {
  const mats = n.getMesh()?.listPrimitives().map(p => p.getMaterial()?.getName()) || [];
  if (mats.length === 1 && kit.replaced.includes(mats[0])) { removed++; removedTris += tris(n); drop(n); }
}
for (const [material, boxes] of kit.strip || []) for (const n of root.listNodes()) for (const p of n.getMesh()?.listPrimitives() || []) {
  if (p.getMaterial()?.getName() !== material) continue;
  const m = n.getWorldMatrix(), pos = p.getAttribute('POSITION'), index = p.getIndices(), e = [], keep = [], v = i => { pos.getElement(i, e); return [0, 1, 2].map(k => m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]); };
  const inside = i => { const q = v(i); return boxes.some(([lo, hi]) => q.every((c, k) => c >= lo[k] && c <= hi[k])); };
  for (let i = 0; i < index.getCount(); i += 3) { const t = [0, 1, 2].map(k => index.getScalar(i + k)); if (boxes && !t.every(inside)) keep.push(...t); }
  removedTris += (index.getCount() - keep.length) / 3;
  if (keep.length) p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new (pos.getCount() > 65535 ? Uint32Array : Uint16Array)(keep)).setBuffer(index.getBuffer()));
  else { p.dispose(); if (!n.getMesh().listPrimitives().length) drop(n); }
}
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
for (const [file, parentName, group] of kit.pieces) {
  const before = new Set(root.listNodes());
  mergeDocuments(doc, await io.read(`${DIR}/${file}`));
  const parent = parentName ? root.listNodes().find(n => n.getName() === parentName) : null;
  if (parentName && !parent) throw new Error(`no node ${parentName} in ${TARGET}`);
  for (const node of root.listNodes()) {
    if (before.has(node) || !node.getMesh()) continue;
    const world = node.getWorldMatrix();
    node.setMatrix(parent ? mul(inv(parent.getWorldMatrix()), world) : world);
    const g = kit.groups?.[node.getName()] || group;
    if (kit.extras) node.setExtras({ ...node.getExtras(), ...kit.extras(g) });
    node.setName(kit.nodeName ? kit.nodeName(g, node.getName()) : `${name}-hardware_${g}_kit_${node.getName().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
    (parent || scene).addChild(node); added++; triangles += tris(node);
  }
}
for (const s of root.listScenes()) if (s !== scene) s.dispose();
root.setDefaultScene(scene);
await doc.transform(
  prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.MATERIAL, PropertyType.ACCESSOR, PropertyType.BUFFER], keepLeaves: true, keepAttributes: true, keepIndices: true }),
  reorder({ encoder: MeshoptEncoder }),
  quantize({ pattern: /^(?!POSITION$)/, cleanup: false }),   // positions stay float, as compress-models.mjs keeps them
  prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }),
);
if (root.listBuffers().length > 1) { const [first, ...rest] = root.listBuffers(); for (const a of root.listAccessors()) a.setBuffer(first); rest.forEach(b => b.dispose()); }
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(TARGET, doc);
console.log(`${TARGET}: removed ${removed} stand-ins (${removedTris} triangles), merged ${added} kit nodes (${triangles} triangles)`);
