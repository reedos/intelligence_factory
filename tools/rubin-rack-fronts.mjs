// The Vera Rubin rack's closed compute trays wear the tray level's own front: node tools/rubin-rack-fronts.mjs [source.glb]
// Patches public/models/compute-rack-rubin.glb (read from `source` where given) with the front of
// public/models/compute-tray-rubin.glb (tools/blender/rubin-tray-kit.py). Run it again after that file changes.
//   - Every closed tray's old face leaves the file: its bezel, latches, ears, cages, sockets and fiber boots. Its box stops
//     behind the new face, in black.
//   - The new face (front and optical modules, only what a viewer in front of the rack can see, thinned to within 0.2 mm)
//     goes in once and is instanced at the seventeen closed trays (EXT_mesh_gpu_instancing).
//   - The front mounting rails stand behind the trays' end posts, with their holes, and the other rows' ears reach back to them.
//   - The NVLink cartridges stand on the new tray's four connectors, and their housings reach forward to its mouths
//     (RUBIN_REAR.connectorZ: 75 mm ahead of the coupler tips).
// rack.js draws the same positions as its plain stand-ins; rack-tray-match.test.ts compares the two.
import { Accessor, Logger, NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshGPUInstancing, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { mergeDocuments, prune, quantize, reorder, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { LAYOUT, PULLED, RACK, U, trayY } from '../src/scenes/nvl72-layout.js';
import { RUBIN_REAR } from '../src/scenes/rubin-tray-layout.js';
import { RUBIN_RACK_SEAT } from '../src/scenes/rubin-rack-seat.js';

const TARGET = 'public/models/compute-rack-rubin.glb', TRAY = 'public/models/compute-tray-rubin.glb', SOURCE = process.argv[2] || TARGET;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = (await io.read(SOURCE)).setLogger(new Logger(Logger.Verbosity.ERROR)), root = doc.getRoot(), scene = root.listScenes()[0];
const at = (m, e) => [0, 1, 2].map(k => m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]);
const count = p => p.getIndices().getCount() / 3;

// ---------- the old rack, one connected piece at a time ----------
const S = RUBIN_RACK_SEAT, compute = LAYOUT.map((k, i) => k === 'compute' ? i : -1).filter(i => i >= 0), closed = compute.filter(i => i !== PULLED);
const rowOf = y => compute.find(i => Math.abs(y - trayY(i, 'rubin')) < U / 2);
const OLD = { face: RACK.D / 2 - .07, rail: RACK.D / 2 - .06, carts: [.062, .16], nozzle: .202, rear: RACK.D / 2 - .97 };
const NEW = { carts: RUBIN_REAR.connectorX.filter(x => x > 0).map(x => x * .1), nozzle: RUBIN_REAR.manifoldX[1] * .1, mouth: S.z + RUBIN_REAR.connectorZ * .1 };
const near = (a, b, t = 6e-4) => Math.abs(a - b) < t;
const notCart = /coolant tube|Busbar|feed|Cord|^Physical (22|23|36|37|7|31|2|1)\b/;
let dropped = 0;
/** What becomes of one piece: null to drop it, a function to move its corners, or undefined to leave it. */
function fate(name, b) {
  const [lo, hi] = [b.lo, b.hi], c = lo.map((v, k) => (v + hi[k]) / 2), size = hi.map((v, k) => v - lo[k]), row = rowOf(c[1]), x = Math.abs(c[0]);
  if (/^MPO APC connector boot/.test(name) && c[1] < 2.3) return null;                                     // rack-optics.js draws every boot with its lead
  const rail = near(lo[2], OLD.rail - .006) && near(hi[2], OLD.rail + .006) && size[1] > 1.9;
  if (rail) return v => [Math.abs(v[0]) < .23 ? Math.sign(v[0]) * S.railInner : v[0], v[1], v[2] + S.railZ - OLD.rail];
  const hole = near(lo[2], OLD.rail + .006) && size[1] < .005 && size[0] < .005 && near(x, .23255);
  if (hole) return v => [v[0], v[1], v[2] + S.railZ - OLD.rail];
  if (row !== undefined && size[1] < .06) {
    if (/^Physical 2\.01[26]$/.test(name) && hi[2] > OLD.face - .001) return v => near(v[2], OLD.face) ? [v[0], v[1], S.boxZ] : v;
    if (lo[2] > OLD.face - .005 && hi[2] < .6 && hi[0] < .2425 && lo[0] > -.2425) return null;
  }
  if (/^Physical 7\.002$/.test(name) && near(lo[2], OLD.face) && near(x, .2263)) return v => near(v[2], OLD.face) ? [v[0], v[1], S.railZ + .006] : v;   // the other rows' ears
  if (hi[2] < -.42 && !notCart.test(name)) {
    const k = OLD.carts.findIndex(q => Math.abs(x - q) < .0345), s = Math.sign(c[0]);
    if (k >= 0 && c[1] > trayY(4) - U && c[1] < trayY(30) + U && x > .03) {
      const dx = s * (NEW.carts[k] - OLD.carts[k]), housing = near(size[0], .044) && near(size[2], .029), contact = /^Blind-mate/.test(name);
      return v => [v[0] + dx, v[1], housing && row !== undefined && v[2] > -.45 ? NEW.mouth : contact && row !== undefined ? v[2] + NEW.mouth - OLD.rear + .002 : v[2]];
    }
    if (row !== undefined && (/^Manifold brushed/.test(name) && near(hi[2], OLD.rear + .003, .004) || near(x, OLD.nozzle) && near(size[0], .012)))
      return v => Math.abs(v[0]) < .2085 ? [v[0] + s * (NEW.nozzle - OLD.nozzle), v[1], v[2]] : v;
  }
  return undefined;
}
const black = root.listMaterials().find(m => m.getName() === 'Tray cavity black')
  || doc.createMaterial('Tray cavity black').setBaseColorFactor([.008, .008, .009, 1]).setMetallicFactor(.1).setRoughnessFactor(.75);
for (const n of root.listNodes()) {
  if (!n.getMesh()) continue;
  if (n.getExtras().rubinFront) { n.dispose(); continue; }                                                  // the last run's fronts
  const inverse = invert(n.getWorldMatrix());
  for (const p of n.getMesh().listPrimitives()) {
    const name = p.getMaterial()?.getName() || '', pos = p.getAttribute('POSITION'), index = p.getIndices().getArray(), m = n.getWorldMatrix();
    const w = [], key = new Map(), parent = [], id = [], e = [], find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    for (let i = 0; i < pos.getCount(); i++) {
      const v = at(m, pos.getElement(i, e)), k = v.map(q => q.toFixed(5)).join(); w.push(v);
      if (!key.has(k)) { key.set(k, parent.length); parent.push(parent.length); }
      id.push(key.get(k));
    }
    for (let t = 0; t < index.length; t += 3) { const a = find(id[index[t]]); parent[find(id[index[t + 1]])] = a; parent[find(id[index[t + 2]])] = a; }
    const parts = new Map();
    for (let t = 0; t < index.length; t++) {
      const c = find(id[index[t]]), v = w[index[t]], b = parts.get(c) || parts.set(c, { lo: [9, 9, 9], hi: [-9, -9, -9] }).get(c);
      for (let k = 0; k < 3; k++) { b.lo[k] = Math.min(b.lo[k], v[k]); b.hi[k] = Math.max(b.hi[k], v[k]); }
    }
    for (const b of parts.values()) b.fate = fate(name, b);
    if (![...parts.values()].some(b => b.fate !== undefined)) continue;
    const keep = [], moved = pos.getArray().slice(), done = new Set();
    for (let t = 0; t < index.length; t += 3) {
      const f = parts.get(find(id[index[t]])).fate;
      if (f === null) { dropped++; continue; }
      for (let j = 0; j < 3; j++) {
        const i = index[t + j]; keep.push(i);
        if (!f || done.has(i)) continue;
        done.add(i); at(inverse, f(w[i])).forEach((v, k) => { moved[i * 3 + k] = v; });
      }
    }
    if (!keep.length) { p.dispose(); continue; }
    p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(moved).setBuffer(pos.getBuffer()));
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new (pos.getCount() > 65535 ? Uint32Array : Uint16Array)(keep)).setBuffer(pos.getBuffer()));
    if (/^Physical 2\.016$/.test(name)) p.setMaterial(black);
  }
  if (!n.getMesh().listPrimitives().length) { const mesh = n.getMesh(); n.dispose(); mesh.dispose(); }
}
function invert(m) {   // affine inverse, column-major
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m, det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
  const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  return [...r, -(r[0] * x + r[4] * y + r[8] * z), -(r[1] * x + r[5] * y + r[9] * z), -(r[2] * x + r[6] * y + r[10] * z), 1];
}

// ---------- the new face, once ----------
const FRONT = /^IFX_(FRONT|MODULE)_LAYER$/, tray = await io.read(TRAY), faces = new Map();
for (const n of tray.getRoot().listNodes()) {
  let layer = n.getParentNode(); while (layer && !FRONT.test(layer.getName())) layer = layer.getParentNode();
  if (!layer || !n.getMesh()) continue;
  const m = n.getWorldMatrix();
  for (const p of n.getMesh().listPrimitives()) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), index = p.getIndices().getArray(), e = [], w = [], q = [];
    for (let i = 0; i < pos.getCount(); i++) { w.push(at(m, pos.getElement(i, e))); nor.getElement(i, e); q.push([e[0], e[1], e[2]]); }
    const material = p.getMaterial(), f = faces.get(material) || faces.set(material, { p: [], n: [], i: [] }).get(material), base = f.p.length / 3;
    for (let i = 0; i < w.length; i++) { f.p.push(w[i][0], w[i][1], w[i][2]); f.n.push(q[i][0], q[i][1], q[i][2]); }
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [w[index[t]], w[index[t + 1]], w[index[t + 2]]], u = b.map((v, k) => v - a[k]), v = c.map((s, k) => s - a[k]);
      const nz = u[0] * v[1] - u[1] * v[0], L = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], nz) || 1;
      // facing the aisle, the sky or a side, and ahead of the box that closes the tray behind it
      if (nz / L > -.3 && Math.max(a[2], b[2], c[2]) > S.boxZ - S.z + .001) f.i.push(base + index[t], base + index[t + 1], base + index[t + 2]);
    }
  }
}
for (const n of tray.getRoot().listNodes()) n.dispose();
for (const mesh of tray.getRoot().listMeshes()) { mesh.listPrimitives().forEach(p => p.dispose()); mesh.dispose(); }
const buffer = tray.getRoot().listBuffers()[0] || tray.createBuffer(), stage = tray.getRoot().listScenes()[0];
const instanced = tray.createExtension(EXTMeshGPUInstancing), seats = new Float32Array(closed.flatMap(i => [0, trayY(i, 'rubin') - U / 2, S.z]));
const translation = tray.createAccessor('seats').setType(Accessor.Type.VEC3).setArray(seats).setBuffer(buffer);
let one = 0, full = 0;
for (const [material, f] of faces) {
  if (!f.i.length) continue;
  const p = tray.createPrimitive().setMaterial(material)
    .setAttribute('POSITION', tray.createAccessor().setType('VEC3').setArray(new Float32Array(f.p)).setBuffer(buffer))
    .setAttribute('NORMAL', tray.createAccessor().setType('VEC3').setArray(new Float32Array(f.n)).setBuffer(buffer))
    .setIndices(tray.createAccessor().setType('SCALAR').setArray(new Uint32Array(f.i)).setBuffer(buffer));
  full += count(p);
  weldPrimitive(p, {});
  const box = [0, 1, 2].map(k => { let a = 9, b = -9; for (let i = k; i < f.p.length; i += 3) { a = Math.min(a, f.p[i]); b = Math.max(b, f.p[i]); } return b - a; });
  simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: .2, error: .00018 / Math.max(...box), lockBorder: false });
  one += count(p);
  const mesh = tray.createMesh(`Seated tray front ${material.getName()}`).addPrimitive(p);
  stage.addChild(tray.createNode(`Blender hardware kit seated ${material.getName()}`).setMesh(mesh).setExtras({ kit: true, rubinFront: true })
    .setExtension('EXT_mesh_gpu_instancing', instanced.createInstancedMesh().setAttribute('TRANSLATION', translation)));
}
mergeDocuments(doc, tray);
for (const s of root.listScenes()) if (s !== scene) { for (const n of s.listChildren()) scene.addChild(n); s.dispose(); }
root.setDefaultScene(scene);
await doc.transform(
  prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.ACCESSOR, PropertyType.BUFFER], keepLeaves: true, keepAttributes: true, keepIndices: true }),
  reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(?!POSITION$|TRANSLATION$)/, cleanup: false }),
  prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
if (root.listBuffers().length > 1) { const [first, ...rest] = root.listBuffers(); for (const a of root.listAccessors()) a.setBuffer(first); rest.forEach(b => b.dispose()); }
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(TARGET, doc);
console.log(`${TARGET}: ${dropped} old triangles out; one front ${full} -> ${one} triangles, drawn at ${closed.length} trays (${one * closed.length})`);
