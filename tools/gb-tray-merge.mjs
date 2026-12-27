// The GB200 and GB300 trays' files: what stays of the authored tray, and the new hardware round it.
//   node tools/gb-tray-merge.mjs [gb200 gb300] [from=<git revision or folder>] [plain=<folder for an uncompressed copy, for gb-tray-render.py>]
// The boards, the packages, the memory, the NIC heads with their cables' headers, the rear connectors, the fans and the optical modules stay
// as they are. The chassis, the plumbing, the cold plates (now under covers), the power parts, the I/O modules, the loose cables plug to plug, the cover and the front come
// from tools/blender/gb-tray-kit.py (kits/gb-tray/gb-tray-<accel>-web.glb), read off NVIDIA's figures. The old file is read from `from`
// (by default the last revision before the kit), so running it again gives the same file. What lifts goes under IFX_COOLING_LAYER.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { Logger, NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, mergeDocuments, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const args = process.argv.slice(2), accels = args.filter(a => /^gb/.test(a)), plain = args.find(a => a.startsWith('plain='))?.slice(6), from = args.find(a => a.startsWith('from='))?.slice(5) || 'b406107';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const quiet = new Logger(Logger.Verbosity.ERROR);
const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const rear = b => b.hi[2] < -3.40 && Math.max(-b.lo[0], b.hi[0]) < 2.13;                    // the connectors, the busbar clip, the couplers
const board = b => b.hi[2] < -.69 && b.hi[1] < .215 && b.hi[0] - b.lo[0] < 2 && Math.abs(b.lo[0] + b.hi[0]) < 3.7;   // on the superchip boards and the NIC cards
const fan = b => b.lo[2] > -.13 && b.hi[2] < .53 && b.hi[1] - b.lo[1] < .41 && b.lo[2] < .5;
const all = () => true;
/** which connected pieces of the old file stay, by the mesh's name: the first line that matches decides, and nothing else stays */
const STAYS = [
  [/^Blender cooling/, () => false],
  [/hardware kit Tray (cage|bezel)/, () => false],                                           // the kit's own cages
  [/hardware (kit|Connector|Package)/, all],
  [/hardware (BMC module card|CoWoS|DensiLink header|GPU|HBM|MCIO receptacle|Mirror Mezz|OverPass|PCB|SlimSAS)/, all],   // the cables, their plugs, sleeves and tabs: the kit's (gb_tray_cables.py)
  [/hardware Signal cable jacket/, b => b.lo[1] > .02 && b.hi[1] < .15 && b.hi[2] < 2],      // the fan leads; the management cable is the kit's
  [/hardware Tray solder mask/, b => b.hi[1] < .062 && b.lo[2] > -4 && b.hi[2] < 2],         // the superchip boards and the BMC card's
  [/hardware Physical 26/, all],
  [/hardware Hero (molded fan|polished edge)/, b => b.hi[2] < 1],
  [/hardware Hero bead blasted/, b => fan(b) && b.lo[2] > .4],
  [/hardware Physical 27/, b => fan(b)],
  [/hardware Physical 15/, b => (rear(b) || board(b)) && !(b.lo[0] > 1.79 && b.lo[2] > -1.3) || b.lo[0] < -.69 && b.hi[0] > -.80 && b.lo[2] > 1 && b.hi[2] < 1.31],
  [/hardware Physical 16/, b => board(b) && b.hi[0] < 1.8],
  [/hardware Physical 28/, b => board(b) || b.hi[0] < -.59 && b.lo[2] > .8 && b.hi[2] < 1.9],
  [/hardware Physical 14/, b => (rear(b) || board(b)) && b.lo[1] < .3],
  [/hardware Physical/, b => rear(b) || board(b)],
];

for (const accel of accels.length ? accels : ['gb200', 'gb300']) {
  const file = `public/models/compute-tray-${accel}.glb`, folder = (() => { try { return statSync(from).isDirectory(); } catch { return false; } })();
  const old = folder ? readFileSync(`${from}/compute-tray-${accel}.glb`) : execFileSync('git', ['show', `${from}:${file}`], { maxBuffer: 1 << 28 });
  const doc = (await io.readBinary(new Uint8Array(old))).setLogger(quiet), root = doc.getRoot(), scene = root.listScenes()[0], e = [0, 0, 0];
  let kept = 0, gone = 0;
  for (const node of root.listNodes().filter(n => n.getMesh())) {
    const rule = STAYS.find(([re]) => re.test(node.getName()))?.[1] ?? (() => false), m = node.getWorldMatrix();
    for (const prim of node.getMesh().listPrimitives()) {
      if (prim.getMode() !== 4 || rule === all) { kept += (prim.getIndices()?.getCount() ?? 0) / 3; continue; }
      const a = prim.getAttribute('POSITION'), ix = prim.getIndices().getArray(), V = [], same = new Map(), up = [], id = [];
      const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); const v = [0, 1, 2].map(k => (m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]) * 10), k = v.map(q => q.toFixed(3)).join(); V.push(v); if (!same.has(k)) { same.set(k, up.length); up.push(up.length); } id.push(same.get(k)); }
      for (let t = 0; t < ix.length; t += 3) for (const k of [1, 2]) up[top(id[ix[t + k]])] = top(id[ix[t]]);
      const box = new Map();
      for (const i of ix) { const r = top(id[i]), b = box.get(r) || box.set(r, { lo: [99, 99, 99], hi: [-99, -99, -99] }).get(r); V[i].forEach((v, k) => { b.lo[k] = Math.min(b.lo[k], v); b.hi[k] = Math.max(b.hi[k], v); }); }
      const ok = new Set([...box].filter(([, b]) => rule(b)).map(([r]) => r)), keep = [];
      for (let t = 0; t < ix.length; t += 3) if (ok.has(top(id[ix[t]]))) keep.push(ix[t], ix[t + 1], ix[t + 2]);
      kept += keep.length / 3; gone += (ix.length - keep.length) / 3;
      if (!keep.length) { prim.dispose(); continue; }
      if (keep.length < ix.length) { prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new ix.constructor(keep)).setBuffer(root.listBuffers()[0])); compactPrimitive(prim); }
    }
    if (!node.getMesh().listPrimitives().length) node.dispose();
  }
  const kit = (await io.read(`tools/blender/kits/gb-tray/gb-tray-${accel}-web.glb`)).setLogger(quiet), before = new Set(root.listNodes());
  mergeDocuments(doc, kit);
  const cooling = root.listNodes().find(n => n.getName() === 'IFX_COOLING_LAYER'); let added = 0;
  for (const n of root.listNodes()) {
    if (before.has(n)) continue;
    if (!n.getMesh()) { if (n !== cooling && n.getName() === 'IFX_COOLING_LAYER') { for (const c of n.listChildren()) cooling.addChild(c); n.dispose(); } else scene.addChild(n); continue; }
    n.setExtras({ kit: true, ifxLayer: n.getExtras().ifxLayer });
    for (const p of n.getMesh().listPrimitives()) added += p.getIndices().getCount() / 3;
  }
  for (const s of root.listScenes()) if (s !== scene) s.dispose();
  root.setDefaultScene(scene);
  const [first, ...rest] = root.listBuffers(); for (const a of root.listAccessors()) a.setBuffer(first); rest.forEach(b => b.dispose());
  // one look, one material: the authored file's blacks and steels that carry a kit name take the kit's
  await doc.transform(dedup({ propertyTypes: [PropertyType.MATERIAL, PropertyType.ACCESSOR, PropertyType.MESH] }),
    prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.MATERIAL, PropertyType.ACCESSOR, PropertyType.BUFFER], keepLeaves: true, keepAttributes: true, keepIndices: true }),
    reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(?!POSITION$)/, cleanup: false }),   // positions stay float, as compress-models.mjs keeps them
    prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
  if (plain) await io.write(`${plain}/compute-tray-${accel}.glb`, doc);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
  console.log(`${file}: ${kept} triangles stay, ${gone} go, ${added} new; ${old.length} -> ${statSync(file).size} bytes`);
}
