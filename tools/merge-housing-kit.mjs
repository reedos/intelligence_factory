// The two OSFP housings (tools/blender/module-housing-kit.py, 12/26/2026), put into the level files: node tools/merge-housing-kit.mjs
//   public/models/osfp-module-runtime.glb   level 6: base, latch slider, finned lid, flat lid of the NIC side
//   public/models/coherent-hardware.glb     level 8: lower case with its collar, lid, the DSP's stiffener
// The old housings leave their files; everything else in them (boards, chips, ports, pull tabs, routes) stays as it was,
// vertex for vertex. A kit material that stands for one the scene code knows by name takes that material (SAME below).
// Run it after merge-module-kit.mjs, merge-link-kit.mjs coherent or build-links.py coherent. Running it again replaces its nodes.
// The module file is meshopt-packed here without reordering: its lane glow follows the authored vertex order, and the
// codec keeps both the order and every float. A Blender script that wants it plain: node tools/plain-glb.mjs in.glb out.glb.
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { mergeDocuments, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';

const KIT = 'tools/blender/kits/housing';
const FILES = {
  'osfp-module-runtime': {
    reordered: false,
    gone: n => /^(01_BASE__0[123]|04_COVER 01 \| Satin nickel aluminium|04_COVER optical nose|04_COVER__02|04_COVER_FLAT 01 \| Satin nickel aluminium|04_COVER_FLAT hood skirt)$/.test(n),
    same: { 'Housing satin nickel': '01 | Satin nickel aluminium' },
    // kit file, the node it rides with, and what its meshes are called ('*': the material's name)
    pieces: [['base', '01_BASE', { 'Housing satin nickel': '01_BASE__01', '*': '01_BASE ' }], ['latch', '05_PULL_TAB', { '*': '05_PULL_TAB ' }],
      ['lid', '04_COVER', { 'Housing satin nickel': '04_COVER 01 | Satin nickel aluminium', '*': '04_COVER ' }],
      ['flat', '04_COVER_FLAT', { 'Housing satin nickel': '04_COVER_FLAT 01 | Satin nickel aluminium', '*': '04_COVER_FLAT ' }]],
  },
  'coherent-hardware': {
    reordered: true,
    gone: n => /^coherent-hardware_(base_shell|base_seal|cover_lid|cover_edge)$/.test(n),
    // the laser receptacle's bracket and its two screws share the old case's edge and seam meshes: they stay (y over 12 mm)
    above: { 'coherent-hardware_base_edge': .012, 'coherent-hardware_base_dark': .012 },
    same: { 'Housing die-cast case': 'Die-cast lower case', 'Housing plated lid': 'Satin nickel lifted cover', 'DSP stiffener nickel': 'Metallized package seal' },
    pieces: [['cbase', null, { 'Housing die-cast case': 'coherent-hardware_base_shell', '*': 'coherent-hardware_base_housing_' }],
      ['clid', 'OSFP lifted cover', { 'Housing plated lid': 'coherent-hardware_cover_lid', '*': 'coherent-hardware_cover_housing_' }],
      ['cboard', null, { 'DSP stiffener nickel': 'coherent-hardware_base_seal' }]],
  },
};
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
// 4x4 helpers (column-major, as glTF)
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const inv = m => {   // affine inverse
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m;
  const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
  const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, 0,
    (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  return [...r, -(r[0] * x + r[4] * y + r[8] * z), -(r[1] * x + r[5] * y + r[9] * z), -(r[2] * x + r[6] * y + r[10] * z), 1];
};
const tris = root => root.listNodes().reduce((n, o) => n + (o.getMesh()?.listPrimitives() || []).reduce((m, p) => m + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
for (const [name, spec] of Object.entries(FILES)) {
  const file = `public/models/${name}.glb`, size = statSync(file).size, doc = await io.read(file), root = doc.getRoot(), scene = root.listScenes()[0], before = tris(root);
  const drop = n => { const mesh = n.getMesh(); n.dispose(); if (mesh && !root.listNodes().some(q => q.getMesh() === mesh)) { mesh.listPrimitives().forEach(p => p.dispose()); mesh.dispose(); } };
  for (const n of root.listNodes()) if (n.getMesh() && (spec.gone(n.getName()) || n.getExtras().housingKit)) drop(n);
  for (const n of root.listNodes()) {
    const least = spec.above?.[n.getName()]; if (least === undefined) continue;
    const m = n.getWorldMatrix(), e = [];
    for (const p of n.getMesh().listPrimitives()) {
      const pos = p.getAttribute('POSITION'), index = p.getIndices(), keep = [];
      const y = i => { pos.getElement(i, e); return m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13]; };
      for (let i = 0; i < index.getCount(); i += 3) { const t = [0, 1, 2].map(k => index.getScalar(i + k)); if (t.every(q => y(q) > least)) keep.push(...t); }
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new (pos.getCount() > 65535 ? Uint32Array : Uint16Array)(keep)).setBuffer(index.getBuffer()));
    }
  }
  const known = new Map(root.listMaterials().map(m => [m.getName(), m]));
  for (const name of [...known.keys()]) if (/^(Housing|Latch slider|Collar sheet) /.test(name)) known.delete(name);   // the kit's own, from an earlier run: it brings them anew
  for (const [piece, parentName, names] of spec.pieces) {
    const had = new Set(root.listNodes());
    mergeDocuments(doc, await io.read(`${KIT}/housing-${piece}-web.glb`));
    const parent = parentName ? root.listNodes().find(n => n.getName() === parentName) : null;
    if (parentName && !parent) throw new Error(`no node ${parentName} in ${file}`);
    for (const node of root.listNodes()) {
      if (had.has(node) || !node.getMesh()) continue;
      const world = node.getWorldMatrix(), prim = node.getMesh().listPrimitives()[0], mat = prim.getMaterial().getName();
      node.setMatrix(parent ? mul(inv(parent.getWorldMatrix()), world) : world);
      const own = known.get(spec.same[mat] || mat); if (own) prim.setMaterial(own); else known.set(mat, prim.getMaterial());
      const called = names[mat] || names['*'] + (names['*'].endsWith(' ') ? mat : slug(mat));
      node.setName(called); node.getMesh().setName(called); node.setExtras({ housingKit: true });
      (parent || scene).addChild(node);
    }
  }
  for (const s of root.listScenes()) if (s !== scene) s.dispose();
  root.setDefaultScene(scene);
  await doc.transform(prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.MATERIAL, PropertyType.ACCESSOR, PropertyType.BUFFER], keepLeaves: true, keepAttributes: true, keepIndices: true }));
  if (spec.reordered) await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(?!POSITION$)/, cleanup: false }), prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
  if (root.listBuffers().length > 1) { const [first, ...rest] = root.listBuffers(); for (const a of root.listAccessors()) a.setBuffer(first); rest.forEach(b => b.dispose()); }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
  console.log(`${file}: ${(size / 1e6).toFixed(2)} -> ${(statSync(file).size / 1e6).toFixed(2)} MB, ${before} -> ${tris(root)} triangles`);
}
