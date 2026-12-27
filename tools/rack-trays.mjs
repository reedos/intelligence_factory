// The racks' trays wear the shared Blender kit: node tools/rack-trays.mjs gb200|gb300|rubin [source.glb]
// Patches public/models/compute-rack-<chip>.glb (read from `source` where given) with the pieces of tools/blender/kits/gb-tray
// (tools/blender/gb-tray-kit.py web). Run it again after the kit changes; for Vera Rubin after tools/rubin-rack-fronts.mjs, whose
// compute-tray fronts it keeps (12/26/2026, close-up findings L3.5 and L3.11).
//   - Every closed compute and switch tray's old box, face, ears, cages and jacks leave the file, and so does the opened switch tray. What
//     belongs to the rack stays: slide rails, cable managers, busbar clips, cartridges, manifolds.
//   - A closed tray is one low black box, its folded side on the rack's open side and its front, each stored once and instanced at every row
//     (EXT_mesh_gpu_instancing). The two closed trays right under an opened slot also get their lid.
//   - The opened switch tray is the chip's own: NVIDIA shows three different ones (GB200, GB300, Vera Rubin).
//   - The front mounting rails, the other rows' ears and the champagne frame's uprights make room for the trays' end posts.
// rack.js draws the same positions as its plain stand-ins, from the same numbers (nvl-rack-seat.js, nvl72-layout.js).
import { Accessor, Logger, NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshGPUInstancing, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { mergeDocuments, prune, quantize, reorder, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { LAYOUT, PULLED, RACK, ROWS, SWITCH_PULLED, U, rowH, trayY } from '../src/scenes/nvl72-layout.js';
import { RUBIN_RACK_SEAT } from '../src/scenes/rubin-rack-seat.js';
import { NVL_RACK_SEAT, SWITCH_TRAY, TRAY_BOX } from '../src/scenes/nvl-rack-seat.js';

const accel = process.argv[2], TARGET = `public/models/compute-rack-${accel}.glb`, SOURCE = process.argv[3] || TARGET, KIT = 'tools/blender/kits/gb-tray/gb-tray-';
if (!SWITCH_TRAY[accel]) throw new Error('which rack: gb200, gb300 or rubin');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const quiet = new Logger(Logger.Verbosity.ERROR);
const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = (await io.read(SOURCE)).setLogger(quiet), root = doc.getRoot(), scene = root.listScenes()[0];
const at = (m, e) => [0, 1, 2].map(k => m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]);
const near = (a, b, t = 6e-4) => Math.abs(a - b) < t;

const rubin = accel === 'rubin', sw = SWITCH_TRAY[accel], seat = rubin ? RUBIN_RACK_SEAT : NVL_RACK_SEAT, FACE = RACK.D / 2 - 0.07, REAR = FACE - (rubin ? 0.9 : 0.766), RAIL = RACK.D / 2 - 0.06;
const y0 = i => trayY(i, accel) - U / 2, rows = kind => LAYOUT.map((k, i) => k === kind ? i : -1).filter(i => i >= 0);
const trays = [...rows('compute'), ...rows('switch')], rowOf = y => trays.find(i => Math.abs(y - trayY(i, accel)) < U / 2);
const opened = sw.out, railEnd = sw.out - sw.open + (rubin ? 0.45 : 0.385) - 0.055;      // the opened switch tray (rack.js scene.userData.switchTray) and its slide rails' front end
const pulledFront = FACE + (rubin ? 0.95 : 0.95 - (0.9 - 0.766) / 2);                                // the pulled compute tray's front (rack.js)
const STAYS = /^(Cable manager|Hook-and-loop|Tray (?!pan satin|cavity black))/;   // Tray ...: a front already here from the kit
let dropped = 0;
/** What becomes of one connected piece: null to drop it, a function to move its corners, or undefined to leave it. */
function fate(name, b) {
  const { lo, hi } = b, c = lo.map((v, k) => (v + hi[k]) / 2), size = hi.map((v, k) => v - lo[k]), row = rowOf(c[1]), x = Math.max(Math.abs(lo[0]), Math.abs(hi[0]));
  if (/^MPO APC connector boot/.test(name) && c[1] < 2.3) return null;                                     // rack-optics.js draws every boot with its lead
  if (row !== undefined && size[1] < 0.06 && !STAYS.test(name)) {
    const kind = LAYOUT[row];
    if (/^(Physical 2(\.\d+)?|Tray cavity black)$/.test(name) && hi[2] < FACE + 0.001 && lo[2] > REAR - 0.01 && x < 0.2205 && (size[0] > 0.4 || size[2] > 0.4)) return null;   // the boxes
    if (row !== SWITCH_PULLED && lo[2] > FACE - 0.003 && hi[2] < 0.545 && x < 0.2425) return null;                                                 // the fronts, ears, cages, handles
    if (row === SWITCH_PULLED && lo[2] > 0.1 && hi[2] < 1.12 && x < 0.2415) return null;                                                    // the opened tray
    if (rubin && kind === 'switch' && hi[2] < -0.4) {                                                                                       // its connectors and couplers stand further forward
      if (near(size[0], 0.044) && near(size[2], 0.029, 2e-3)) return v => [v[0], v[1], v[2] > REAR - 0.01 ? sw.z + sw.connectorZ * 0.1 : v[2]];
      if (/^Blind-mate/.test(name)) return v => [v[0], v[1], v[2] + sw.z + sw.connectorZ * 0.1 - REAR + 0.002];
      const nose = sw.z + sw.couplerZ * 0.1 + 0.003, old = REAR + 0.003;
      if (/^Manifold brushed/.test(name) && near(hi[2], old, 1e-3)) return v => [v[0], v[1], v[2] > REAR - 0.004 ? nose : v[2]];
      if (near(size[0], 0.012) && near(size[2], 0.016) && near(c[2], old, 1e-3)) return v => [v[0], v[1], v[2] + nose - old];
    }
  }
  // the two opened trays' slide rails, with their edges: from 34 mm off the tray's walls to right against them (rack.js slide)
  const out = row === PULLED ? [0.254, 0.266, pulledFront - 0.05] : row === SWITCH_PULLED ? [0.245, 0.255, railEnd] : null;
  if (out && Math.min(Math.abs(lo[0]), Math.abs(hi[0])) > 0.2415 && x < 0.2675 && size[2] > 0.5 && size[1] < 0.014 && !STAYS.test(name)) {
    if (!/^Physical/.test(name)) return null;                                                                // hairline edges on the old, wider rail
    return v => [Math.sign(v[0]) * (0.2222 + (Math.abs(v[0]) - out[0]) / (out[1] - out[0]) * 0.0042), y0(row) + (v[1] > c[1] ? 0.014 : 0.002), v[2] > c[2] ? out[2] : v[2]];
  }
  if (rubin) return undefined;                                                                               // the rails and ears moved with its compute trays' fronts
  if (near(lo[2], RAIL - 0.006) && near(hi[2], RAIL + 0.006) && size[1] > 1.9) return v => [Math.abs(v[0]) < 0.23 ? Math.sign(v[0]) * seat.railInner : v[0], v[1], v[2] + seat.railZ - RAIL];
  if (near(lo[2], RAIL + 0.006) && size[1] < 0.005 && size[0] < 0.005 && near(Math.abs(c[0]), 0.23255)) return v => [v[0], v[1], v[2] + seat.railZ - RAIL];   // their holes
  if (/^Physical 7(\.\d+)?$/.test(name) && near(lo[2], FACE) && near(hi[2], RAIL) && near(Math.abs(c[0]), 0.2263)) return v => near(v[2], FACE) ? [v[0], v[1], seat.railZ + 0.006] : v;   // the other rows' ears
  if (near(lo[2], 0.485) && near(hi[2], 0.505) && size[1] > 1 && near(x, 0.235)) return v => Math.abs(v[0]) > 0.2165 ? [Math.sign(v[0]) * (0.2425 + (Math.abs(v[0]) - 0.217) * 10 / 18), v[1], v[2]] : v;   // the frame round the trays
  return undefined;
}
function invert(m) {   // affine inverse, column-major
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m, det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
  const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  return [...r, -(r[0] * x + r[4] * y + r[8] * z), -(r[1] * x + r[5] * y + r[9] * z), -(r[2] * x + r[6] * y + r[10] * z), 1];
}
const drawn = () => root.listNodes().reduce((n, node) => { const I = node.getExtension('EXT_mesh_gpu_instancing')?.listAttributes()[0]?.getCount() ?? 1;
  return n + (node.getMesh()?.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0) ?? 0) * I; }, 0), before = drawn();

// ---------- the old rack, one connected piece at a time ----------
for (const n of root.listNodes()) {
  if (!n.getMesh() || n.getExtras().rubinFront) continue;
  if (n.getExtras().rackTray) { const mesh = n.getMesh(); n.dispose(); mesh.listPrimitives().forEach(p => p.dispose()); mesh.dispose(); continue; }   // the last run's, with its geometry (or every run leaves its copy in the file)
  const m = n.getWorldMatrix(), inverse = invert(m);
  for (const p of n.getMesh().listPrimitives()) {
    const name = p.getMaterial()?.getName() || '', pos = p.getAttribute('POSITION'), index = p.getIndices().getArray();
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
  }
  if (!n.getMesh().listPrimitives().length) { const mesh = n.getMesh(); n.dispose(); mesh.dispose(); }
}

// ---------- the kit's trays, each piece once ----------
const materials = new Map(root.listMaterials().filter(m => /^Tray /.test(m.getName())).map(m => [m.getName(), m]));   // one look, one material
const buffer = root.listBuffers()[0], instancing = doc.createExtension(EXTMeshGPUInstancing), added = {};
const instanced = places => instancing.createInstancedMesh().setAttribute('TRANSLATION', doc.createAccessor('seats').setType(Accessor.Type.VEC3).setArray(new Float32Array(places.flat())).setBuffer(buffer));
function hang(name, mesh, places) {
  const node = doc.createNode(`Blender hardware kit ${name}`).setMesh(mesh).setExtras({ kit: true, rackTray: true });
  if (places.length > 1) node.setExtension('EXT_mesh_gpu_instancing', instanced(places)); else node.setTranslation(places[0]);
  scene.addChild(node);
  const key = name.split(':')[0]; added[key] = (added[key] ?? 0) + mesh.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0) * places.length;
}
async function place(piece, places) {
  const kit = (await io.read(`${KIT}${piece}-web.glb`)).setLogger(quiet), known = new Set(root.listMeshes());
  mergeDocuments(doc, kit);
  for (const s of root.listScenes()) if (s !== scene) { s.traverse(n => n.dispose()); s.dispose(); }
  for (const mesh of root.listMeshes().filter(q => !known.has(q))) {
    for (const p of mesh.listPrimitives()) {
      const m = p.getMaterial(), same = materials.get(m.getName());
      if (same && same !== m) p.setMaterial(same); else materials.set(m.getName(), m);
      weldPrimitive(p, {});
    }
    hang(`${piece}: ${mesh.listPrimitives()[0].getMaterial().getName()}`, mesh, places);
  }
}
const closed = rows('compute').filter(i => i !== PULLED), switches = rows('switch').filter(i => i !== SWITCH_PULLED), sit = (list, z) => list.map(i => [0, y0(i), z]);
if (!rubin) await place(`seat-${accel}`, sit(closed, seat.z));
await place(rubin ? 'seat-switch-rubin' : 'seat-switch-gb', sit(switches, sw.z));
if (rubin) { await place('side-rubin', sit(closed, seat.z)); await place('side-switch-rubin', sit(switches, sw.z)); }
else await place('side-gb', sit([...closed, ...switches], seat.z));
// the power shelves (Vera Rubin's are three units high, one to two rows of the layout) and the management switches
const shelves = rows('ps').filter(i => !rubin || (i - (i < ROWS.lowerCompute ? 0 : ROWS.topShelfFirst)) % 2 === 0), shelfFloor = i => trayY(i, accel) + (rubin ? rowH(i, accel) / 2 - 1.47 * U : -0.49 * U);
await place(rubin ? 'side-shelf-rubin' : 'side-shelf', shelves.map(i => [0, shelfFloor(i), FACE - 0.37]));
await place('side-mgmt', rows('mgmt').map(i => [0, trayY(i, accel) - U * 0.49, FACE - 0.37]));
await place(rubin ? 'lid-rubin' : 'lid-gb', [[0, y0(PULLED - 1), seat.z], [0, y0(SWITCH_PULLED - 1), sw.z]]);
await place(`switch-${accel}`, [[0, y0(SWITCH_PULLED), opened]]);

// the closed trays' boxes: a unit less than their slot all round, in black
const black = root.listMaterials().find(m => m.getName() === 'Tray cavity black') || doc.createMaterial('Tray cavity black').setBaseColorFactor([0.008, 0.008, 0.009, 1]).setMetallicFactor(0.1).setRoughnessFactor(0.75);
function box(name, z0, z1, places) {
  const X = TRAY_BOX.halfWidth, [a, b] = [TRAY_BOX.y0, TRAY_BOX.y1], p = [], nor = [], ix = [];
  for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) {
    const base = p.length / 3;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = n.map((c, k) => c + s * u[k] + t * v[k]); p.push(q[0] * X, q[1] > 0 ? b : a, q[2] > 0 ? z1 : z0); nor.push(...n); }
    ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  hang(`${name}: box`, doc.createMesh(name).addPrimitive(doc.createPrimitive().setMaterial(black).setAttribute('POSITION', acc('VEC3', new Float32Array(p))).setAttribute('NORMAL', acc('VEC3', new Float32Array(nor))).setIndices(acc('SCALAR', new Uint16Array(ix)))), places);
}
const swRear = rubin ? sw.z + sw.rearZ * 0.1 : REAR;
box('Closed compute tray', REAR, seat.boxZ, closed.map(i => [0, y0(i), 0]));
box('Closed switch tray', swRear, sw.z + sw.faceZ * 0.1 - 0.0255, switches.map(i => [0, y0(i), 0]));

root.setDefaultScene(scene);
await doc.transform(
  prune({ propertyTypes: [PropertyType.NODE, PropertyType.MESH, PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.ACCESSOR, PropertyType.BUFFER], keepLeaves: true, keepAttributes: true, keepIndices: true }),
  reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(?!POSITION$|TRANSLATION$)/, cleanup: false }),
  prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
if (root.listBuffers().length > 1) { const [first, ...rest] = root.listBuffers(); for (const a of root.listAccessors()) a.setBuffer(first); rest.forEach(b => b.dispose()); }
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(TARGET, doc);
console.log(`${TARGET}: ${dropped} old triangles out, ${Object.entries(added).map(([k, v]) => `${k} ${v}`).join(', ')}; ${before} -> ${drawn()} drawn`);
