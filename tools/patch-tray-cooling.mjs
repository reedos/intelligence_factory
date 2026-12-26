// The GB200/GB300 trays' plumbing, put into their authored files: node tools/patch-tray-cooling.mjs [--check] [gb200|gb300]
// The hoses, fittings, ID bands and wall tubes are drawn once, in src/scenes/nvl-cooling-parts.js. tray.js draws them in the
// native tray, and a full Blender rebuild (export-native-reference.mjs, build-compute.py) would carry them from there; this
// puts the same pieces straight into public/models/compute-tray-<accel>.glb, in place of the ones the file holds, and leaves
// everything else in it alone (the parts kits, the close-up bevels, the cables). It also moves the manifold blocks' two port
// stubs under the hoses' fittings. Running it again changes nothing more. --check writes nothing: it reports every part of
// the rest of the tray that a hose, wall tube or fitting passes through.
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import { nvlCoolingParts, hoseLine, PLUMB } from '../src/scenes/nvl-cooling-parts.js';
import { NVL_BOARD_X, NVL_MANIFOLD, NVL_PORT_DZ, NVL_FLOOR_Y, nvlHose, nvlWallTube } from '../src/scenes/nvl-tray-layout.js';

const args = process.argv.slice(2), check = args.includes('--check'), accels = args.filter(a => /^gb/.test(a));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const PIECES = [[/^Blender cooling Stainless coolant tube/, 'hose'], [/^Blender cooling Cooling layer: fitting/, 'fitting'], [/^Blender cooling Cooling layer: supply band/, 'supply'],
  [/^Blender cooling Cooling layer: return band/, 'return'], [/^Blender hardware Stainless coolant tube/, 'wall']];
const M = NVL_MANIFOLD, port = NVL_FLOOR_Y + M.h;

for (const accel of accels.length ? accels : ['gb200', 'gb300']) {
  const file = `public/models/compute-tray-${accel}.glb`, doc = await io.read(file), root = doc.getRoot(), parts = nvlCoolingParts();
  const ours = root.listNodes().filter(n => n.getMesh() && PIECES.some(([re]) => re.test(n.getName())));
  if (ours.length !== PIECES.length) throw new Error(`${file}: expected ${PIECES.length} plumbing meshes, found ${ours.map(n => n.getName()).join(', ')}`);
  if (check) { clearance(root, ours, accel); continue; }
  const buffer = root.listBuffers()[0];
  for (const [re, id] of PIECES) {
    const node = root.listNodes().find(n => n.getMesh() && re.test(n.getName())), prims = node.getMesh().listPrimitives(), g = parts[id];
    if (prims.length !== 1) throw new Error(`${node.getName()} has ${prims.length} primitives`);
    node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
    // weld: one vertex per position and normal
    const P = g.attributes.position, N = g.attributes.normal, seen = new Map(), pos = [], nor = [], idx = [];
    for (let i = 0; i < P.count; i++) {
      const k = [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)].map(v => Math.round(v * 20000)).join();
      if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(P.getX(i) / 10, P.getY(i) / 10, P.getZ(i) / 10); nor.push(N.getX(i), N.getY(i), N.getZ(i)); }
      idx.push(seen.get(k));
    }
    const prim = prims[0], acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    for (const s of prim.listSemantics()) if (!['POSITION', 'NORMAL'].includes(s)) prim.setAttribute(s, null);
    prim.setAttribute('POSITION', acc('VEC3', new Float32Array(pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))).setIndices(acc('SCALAR', pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)));
    console.log(accel, node.getName(), '->', idx.length / 3, 'triangles');
  }
  // the port stubs: 0.035 x 0.06 cylinders on the block's top, drawn 0.04 in from its middle and 0.06 either side of it
  let moved = 0;
  for (const node of root.listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    if (ours.includes(node) || node.getName().startsWith('Blender cooling')) continue;
    const a = prim.getAttribute('POSITION'), v = [0, 0, 0], t = node.getWorldTranslation();
    for (let i = 0; i < a.getCount(); i++) {
      a.getElement(i, v); const x = (v[0] + t[0]) * 10, y = (v[1] + t[1]) * 10, z = (v[2] + t[2]) * 10, s = Math.sign(x), dx = Math.abs(x) - (M.x - 0.04), dz = z - M.z, side = Math.sign(dz);
      if (y > port - 1e-3 && y < port + 0.061 && Math.hypot(dx, dz - side * 0.06) < 0.0355 && Math.hypot(dx, dz) > 0.02) { v[0] += s * 0.004; v[2] += side * (NVL_PORT_DZ - 0.06) / 10; a.setElement(i, v); moved++; }
    }
  }
  console.log(accel, 'port stub vertices moved', moved);
  await doc.transform(prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }), reorder({ encoder: MeshoptEncoder }),
    quantize({ pattern: /^(?!POSITION$)/, cleanup: false }),   // positions stay float, as compress-models.mjs keeps them
    prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
}

// Every triangle of the rest of the tray against the hoses' centre lines (closer than the radius: it passes through) and
// against the fittings' upright cylinders. The plates' lids under the fittings, the manifold blocks at the hoses' and tubes'
// ends and the quick disconnects' sleeves round the tubes' rear ends are where they are meant to meet.
function clearance(root, ours, accel) {
  const lines = [], tri = new THREE.Triangle(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], q = new THREE.Vector3(), hits = new Map(), e = [0, 0, 0];
  const push = (pts, name) => { const l = hoseLine(pts); for (let s = 0; s <= l.length; s += 0.02) lines.push({ p: l.at(s).p, name, r: PLUMB.hose }); };
  for (const bx of NVL_BOARD_X) { const h = nvlHose(bx); push(h.sup, 'supply'); push(h.ret, 'return'); for (const [pts, fit] of [[h.sup, h.supFit], [h.ret, h.retFit]]) for (const i of fit) for (const dy of [-0.06, 0, 0.05]) lines.push({ p: new THREE.Vector3(pts[i][0], pts[i][1] + dy, pts[i][2]), name: 'fitting', r: PLUMB.barrel.r }); }
  for (const s of [-1, 1]) push(nvlWallTube(s), 'wall tube');
  for (const node of root.listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    if (ours.includes(node)) continue;
    const a = prim.getAttribute('POSITION'), I = prim.getIndices().getArray(), W = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    const V = Array.from({ length: a.getCount() }, (_, i) => new THREE.Vector3(...a.getElement(i, e)).applyMatrix4(W).multiplyScalar(10));
    for (let t = 0; t < I.length; t += 3) {
      for (let k = 0; k < 3; k++) v[k].copy(V[I[t + k]]); tri.set(...v);
      const lo = q.clone().copy(v[0]).min(v[1]).min(v[2]), hi = v[0].clone().max(v[1]).max(v[2]);
      for (const l of lines) {
        if (l.p.x < lo.x - 0.06 || l.p.x > hi.x + 0.06 || l.p.y < lo.y - 0.06 || l.p.y > hi.y + 0.06 || l.p.z < lo.z - 0.06 || l.p.z > hi.z + 0.06) continue;
        const d = tri.closestPointToPoint(l.p, q).distanceTo(l.p); if (d >= l.r) continue;
        const k = `${l.name} | ${node.getName().replace('Blender ', '')} | ${prim.getMaterial()?.getName()}`, h = hits.get(k) ?? { n: 0, d: 9, at: null };
        h.n++; if (d < h.d) { h.d = d; h.at = q.toArray().map(x => +x.toFixed(3)); } hits.set(k, h);
      }
    }
  }
  for (const [k, h] of hits) console.log(accel, k, '| pairs', h.n, '| nearest', h.d.toFixed(3), 'at', h.at.join(', '));
  if (!hits.size) console.log(accel, 'clear');
}
