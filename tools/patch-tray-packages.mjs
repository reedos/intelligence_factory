// The GPU packages in the GB200 and GB300 trays' files, closed as they ship (12/26/2026, close-up findings L5.1, L5.5, L5.6):
//   node tools/patch-tray-packages.mjs [gb200 gb300]
// The dies and the memory already end in one plane there. What was missing is what is between and round them, and it is added
// from the one descriptor (src/scenes/gpu-package.js), once per file and drawn at every GPU:
//   - dark mold over the interposer, ground flat with the silicon: between the dies and the stacks, and as a border round them
//   - the wide matt metal ring on the substrate, with rounded corners inside, a little below the dies (the cold plate and the heat
//     sink sit on the silicon, not on the ring). H100's old narrow frame leaves the file.
//   - a row of tiny parts on the strip of substrate that is left between the two
// Everything else in the file is left alone, and running it again finds nothing to do. The Blender builders do not carry these:
// run it again after a full rebuild of a tray (after patch-tray-closeup.mjs and patch-tray-cooling.mjs). Vera Rubin's tray has its
// lids in its own model (tools/blender/rubin-tray-kit.py), and the DGX H100's its packages closed (tools/blender/dgx-h100-kit.py).
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { GPU_PACKAGE, PACKAGE_HEIGHTS } from '../src/scenes/gpu-package.js';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const RING = 'Package ring, matt metal';
// tray units (10 cm). `under`: how far the mold's ground top lies below the silicon: next to nothing, so the broken edges of the dies and stacks sink in it
// (the viewer draws it as if it were further back, so the two never fight for a pixel: package-closed.js polishPackages)
const K = .1, UNDER = .0004, ringBelow = P => K * (PACKAGE_HEIGHTS.ringBelow - ((P.stiffener.thick ?? PACKAGE_HEIGHTS.ring) - PACKAGE_HEIGHTS.ring));

const mesh = () => ({ P: [], N: [], I: [] });
const put = (g, p, n) => { const l = Math.hypot(...n); g.P.push(...p); g.N.push(...n.map(v => v / l)); return g.P.length / 3 - 1; };
const outline = (w, d, r, seg) => { const out = []; for (const [sx, sz, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= seg; k++) { const t = (t0 + k / seg) * Math.PI / 2; out.push([sx * (w / 2 - r) + r * Math.cos(t), sz * (d / 2 - r) + r * Math.sin(t), Math.cos(t), Math.sin(t)]); } return out; };
const quad = (g, a, b, c, d, want) => {                        // wound to face `want`
  const at = i => g.P.slice(i * 3, i * 3 + 3), [p, q, r] = [at(a), at(b), at(c)], u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]);
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  n[0] * want[0] + n[1] * want[1] + n[2] * want[2] > 0 ? g.I.push(a, b, c, a, c, d) : g.I.push(a, c, b, a, d, c);
};
/** A flat frame: outer w x d with corner radius r, a hole wi x di with radius ri, from y0 to y1, its top edges broken by `edge`. */
function frame(w, d, r, wi, di, ri, y0, y1, edge, seg = 5) {
  const g = mesh(), O = outline(w, d, r, seg), H = outline(wi, di, ri, seg), n = O.length;
  const band = (L, s, a0, a1, tilt) => { const A = L.map(p => put(g, [p[0] - p[2] * s * a0[0], a0[1], p[1] - p[3] * s * a0[0]], [p[2] * s, tilt, p[3] * s])), B = L.map(p => put(g, [p[0] - p[2] * s * a1[0], a1[1], p[1] - p[3] * s * a1[0]], [p[2] * s, tilt, p[3] * s]));
    L.forEach((p, k) => { const j = (k + 1) % n, q = L[j]; quad(g, A[k], A[j], B[j], B[k], [(p[2] + q[2]) * s, tilt, (p[3] + q[3]) * s]); }); };
  band(O, 1, [0, y0], [0, y1 - edge], 0); band(H, -1, [0, y0], [0, y1 - edge], 0);
  if (edge) { band(O, 1, [0, y1 - edge], [edge, y1], 1); band(H, -1, [0, y1 - edge], [edge, y1], 1); }
  const A = O.map(p => put(g, [p[0] - p[2] * edge, y1, p[1] - p[3] * edge], [0, 1, 0])), B = H.map(p => put(g, [p[0] + p[2] * edge, y1, p[1] + p[3] * edge], [0, 1, 0]));
  for (let k = 0; k < n; k++) quad(g, A[k], A[(k + 1) % n], B[(k + 1) % n], B[k], [0, 1, 0]);
  return g;
}
/** A box without its bottom. */
function box(g, x0, x1, y0, y1, z0, z1, sides = true) {
  const face = (c, n) => quad(g, ...c.map(p => put(g, p, n)), n);
  face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
  if (sides) for (const s of [-1, 1]) { const x = s < 0 ? x0 : x1, z = s < 0 ? z0 : z1; face([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], [s, 0, 0]); face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, s]); }
  return g;
}

for (const accel of process.argv.length > 2 ? process.argv.slice(2) : ['gb200', 'gb300']) {
  const file = `public/models/compute-tray-${accel}.glb`, doc = await io.read(file), root = doc.getRoot(), buffer = root.listBuffers()[0], scene = root.listScenes()[0], P = GPU_PACKAGE[accel];
  if (root.listMeshes().some(m => m.getName() === RING)) { console.log(accel, 'nothing to do'); continue; }
  const nodes = root.listNodes().filter(n => n.getMesh()), hardware = nodes.find(n => /^Blender hardware/.test(n.getName())), parent = hardware.getParentNode() ?? scene;
  const e = [0, 0, 0], at = (node, a, i) => { const m = node.getWorldMatrix(); a.getElement(i, e); return [0, 1, 2].map(k => (m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]) * 10); };
  const named = re => nodes.flatMap(n => n.getMesh().listPrimitives().filter(p => re.test(p.getMaterial()?.getName() ?? '')).map(p => [n, p]));
  // whole pieces (triangles that share a corner) of a primitive, with their boxes
  const pieces = ([node, prim]) => {
    const a = prim.getAttribute('POSITION'), V = Array.from({ length: a.getCount() }, (_, i) => at(node, a, i)), same = new Map(), up = V.map((v, i) => { const k = v.map(x => x.toFixed(3)).join(); if (!same.has(k)) same.set(k, i); return same.get(k); });
    const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, ix = prim.getIndices().getArray(), by = new Map();
    for (let t = 0; t < ix.length; t += 3) for (const k of [1, 2]) up[top(ix[t + k])] = top(ix[t]);
    for (let t = 0; t < ix.length; t += 3) { const r = top(ix[t]); if (!by.has(r)) by.set(r, { lo: [99, 99, 99], hi: [-99, -99, -99], tris: [], node, prim }); const b = by.get(r); b.tris.push(t); for (let k = 0; k < 3; k++) V[ix[t + k]].forEach((v, j) => { b.lo[j] = Math.min(b.lo[j], v); b.hi[j] = Math.max(b.hi[j], v); }); }
    return [...by.values()];
  };
  // where the packages stand: their substrates' tops; and the silicon's plane
  const tops = named(/^GPU package substrate solder mask/).flatMap(pieces).filter(b => b.hi[0] - b.lo[0] > P.substrate.w * K * .9), seen = new Map();
  for (const b of tops) seen.set([(b.lo[0] + b.hi[0]) / 2, (b.lo[2] + b.hi[2]) / 2].map(v => v.toFixed(2)).join(), [(b.lo[0] + b.hi[0]) / 2, (b.lo[2] + b.hi[2]) / 2, b.hi[1]]);
  const places = [...seen.values()], want = accel === 'h100' ? 8 : 4; if (places.length !== want) throw new Error(`${accel}: ${places.length} packages`);
  const base = places[0][2], top = Math.max(...named(/^GPU die silicon backside/).flatMap(pieces).map(b => b.hi[1])), ringTop = top - ringBelow(P);
  if (places.some(p => Math.abs(p[2] - base) > 1e-4)) throw new Error('the substrates are not level');
  const field = [P.dies, P.hbm.sites.map(([x, z]) => ({ x, z, w: P.hbm.w, d: P.hbm.d }))].flat().reduce((m, o) => [Math.max(m[0], Math.abs(o.x) + o.w / 2), Math.max(m[1], Math.abs(o.z) + o.d / 2)], [0, 0]).map(v => (v + .02) * K);

  // H100's narrow frame: every piece near a package that stands on the substrate at its edge
  if (accel === 'h100') {
    let gone = 0;
    for (const n of nodes) for (const prim of n.getMesh().listPrimitives()) {
      if (/solder mask|die|HBM|silicon|interposer|copper/i.test(prim.getMaterial()?.getName() ?? '') || prim.getMode() !== 4) continue;
      const mine = pieces([n, prim]).filter(b => b.lo[1] > base - .002 && b.hi[1] < top + .002 && b.hi[1] - b.lo[1] > .015 && places.some(([x, z]) => {
        const w = b.hi[0] - b.lo[0], d = b.hi[2] - b.lo[2], cx = Math.abs((b.lo[0] + b.hi[0]) / 2 - x), cz = Math.abs((b.lo[2] + b.hi[2]) / 2 - z);
        return (w > .5 && w < .56 && d < .02 && cz < .3 && cx < .01) || (d > .5 && d < .58 && w < .02 && cx < .29 && cz < .01) || (w > .5 && w < .56 && d > .5 && d < .59 && cx < .01 && cz < .01); }));
      if (!mine.length) continue;
      gone += mine.length;
      const out = new Set(mine.flatMap(b => b.tris)), ix = prim.getIndices().getArray(), keep = []; for (let t = 0; t < ix.length; t += 3) if (!out.has(t)) keep.push(ix[t], ix[t + 1], ix[t + 2]);
      prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new ix.constructor(keep)).setBuffer(buffer)); compactPrimitive(prim);
    }
    if (gone !== 32 && gone !== 8) throw new Error(`${gone} pieces of the old frame`);
    console.log(accel, 'old frame:', gone, 'pieces out');
  }

  const material = (name, color, metal, rough) => doc.createMaterial(name).setBaseColorFactor([...color, 1]).setMetallicFactor(metal).setRoughnessFactor(rough);
  const add = (name, mat, g) => {                              // one mesh, drawn at each package
    const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer);
    const prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', new Float32Array(g.P.map(v => v / 10)))).setAttribute('NORMAL', acc('VEC3', Int16Array.from(g.N, v => Math.round(v * 32767))).setNormalized(true)).setIndices(acc('SCALAR', new Uint16Array(g.I)));
    const m = doc.createMesh(name).addPrimitive(prim);
    for (const [x, z] of places) parent.addChild(doc.createNode(`Blender hardware ${name}`).setTranslation([x / 10, 0, z / 10]).setMesh(m));
    console.log(accel, name, g.I.length / 3, 'triangles x', places.length);
  };
  const { w: iw, d: id } = P.interposer, R = P.stiffener, bx = R.band, bz = R.bandD ?? R.band;
  add('Package mold, between the dies', material('Package mold, between the dies', [.012, .0125, .0135], .3, .1), box(mesh(), -field[0], field[0], 0, top - UNDER, -field[1], field[1], false));
  add('Package mold, ground flat', material('Package mold, ground flat', [.034, .035, .037], 0, .42), frame(iw * K, id * K, .003, field[0] * 2, field[1] * 2, .0002, base, top - UNDER, .001, 2));
  add(RING, material(RING, [.60, .59, .565], 1, .55), frame(R.w * K, R.d * K, .02, (R.w - 2 * bx) * K, (R.d - 2 * bz) * K, .016, base, ringTop, .002));
  // the tiny parts: a tenth of the chip level's row, as long bodies with room between them
  const caps = mesh();
  for (const c of P.capClusters) for (let k = 0; k < c.n; k += 2) { const s = (k - (c.n - 1) / 2) * .13, x = (c.x + (c.alongX ? s : 0)) * K, z = (c.z + (c.alongX ? 0 : s)) * K, a = c.alongX ? .0045 : .008, b = c.alongX ? .008 : .0045; box(caps, x - a, x + a, base, base + .006, z - b, z + b); }
  add('Package ceramic parts', material('Package ceramic parts', [.36, .30, .20], .05, .6), caps);
  await doc.transform(prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
}
