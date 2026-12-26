// Two pieces of the NVL72 trays' files, made to look like the parts they are (12/25/2026, close-up review):
//   node tools/patch-tray-closeup.mjs [gb200 gb300 rubin]
// 1. Rubin: each ConnectX-9's and the BlueField-4's lid was one plain plate, a blank card. In its place, in the same
//    footprint and height, a stamped lid: a flange, a step up, a bevelled top with a very slight crown (its normals only), so
//    the light runs across it.
// 2. All three: the back of each rear NVLink connector's shell, the face the part views look at, was one flat side of a box.
//    It gets a screwed-on back plate: a bevelled sheet proud of the shell with a dark seam round it and four of the shell's own
//    screws.
// Everything else in the file is left alone, and running it again finds nothing to do. The Blender builders do not carry
// these: run it again after a full rebuild of a tray (after patch-rubin-closeup.mjs).
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const LID = 'Brushed chip lid', BACK = 'Connector back plate';

// A bevelled plate as stacked rounded rectangles: steps [inset, height] from the outside bottom to the top's edge. Sharp
// between bands. Local x, y in the plate's face, z out of it. `crown`: how far the top's normals lean out at its edges.
function plate(w, h, steps, { r = .012, crown = 0, seg = 6 } = {}) {
  const P = [], N = [], I = [], ring = inset => { const a = w / 2 - inset, b = h / 2 - inset, q = Math.max(.001, r - inset), out = [];
    for (const [sx, sy, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= seg; k++) { const t = (t0 + k / seg) * Math.PI / 2; out.push([sx * (a - q) + q * Math.cos(t), sy * (b - q) + q * Math.sin(t), Math.cos(t), Math.sin(t)]); }
    return out; };
  const n = (seg + 1) * 4, put = (p, q) => { const l = Math.hypot(...q); P.push(...p); N.push(...q.map(v => v / l)); return P.length / 3 - 1; };
  for (let s = 1; s < steps.length; s++) {
    const [i0, z0] = steps[s - 1], [i1, z1] = steps[s], A = ring(i0), B = ring(i1), out = z1 - z0, up = i1 - i0, a0 = P.length / 3;
    A.forEach(p => put([p[0], p[1], z0], [p[2] * out, p[3] * out, up])); B.forEach(p => put([p[0], p[1], z1], [p[2] * out, p[3] * out, up]));
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; I.push(a0 + k, a0 + j, a0 + n + j, a0 + k, a0 + n + j, a0 + n + k); }
  }
  const [edge, top] = steps.at(-1), R = ring(edge), rings = [1, .66, .33], base = P.length / 3;
  for (const f of rings) R.forEach(p => put([p[0] * f, p[1] * f, top], [crown * p[0] * f / (w / 2), crown * p[1] * f / (h / 2), 1]));
  const mid = put([0, 0, top], [0, 0, 1]);
  for (let k = 0; k < n; k++) { const j = (k + 1) % n; for (let g = 0; g < rings.length - 1; g++) { const a = base + g * n; I.push(a + k, a + j, a + n + j, a + k, a + n + j, a + n + k); } const a = base + (rings.length - 1) * n; I.push(a + k, a + j, mid); }
  return { P, N, I };
}
const merge = parts => { const P = [], N = [], I = []; for (const p of parts) { const b = P.length / 3; P.push(...p.P); N.push(...p.N); I.push(...p.I.map(i => i + b)); } return { P, N, I }; };
// local (x, y, z) to the tray: `face` maps a local vector, `at` is the plate's middle (tray units, 10 cm)
const seat = (g, face, at) => ({ P: g.P.map((_, i) => face(g.P.slice(i - i % 3, i - i % 3 + 3))[i % 3] + at[i % 3]), N: g.N.map((_, i) => face(g.N.slice(i - i % 3, i - i % 3 + 3))[i % 3]), I: g.I });
const LEVEL = ([x, y, z]) => [x, z, -y], FRONT = v => v;

for (const accel of process.argv.length > 2 ? process.argv.slice(2) : ['gb200', 'gb300', 'rubin']) {
  const file = `public/models/compute-tray-${accel}.glb`, doc = await io.read(file), root = doc.getRoot(), buffer = root.listBuffers()[0], scene = root.listScenes()[0];
  if (root.listMeshes().some(m => m.getName() === BACK)) { console.log(accel, 'nothing to do'); continue; }
  const add = (name, material, g, parent, places = [[0, 0, 0]]) => {   // one mesh, drawn at each place
    const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buffer);
    const prim = doc.createPrimitive().setMaterial(material).setAttribute('POSITION', acc('VEC3', new Float32Array(g.P.map(v => v / 10)))).setAttribute('NORMAL', acc('VEC3', Int16Array.from(g.N, v => Math.round(v * 32767))).setNormalized(true)).setIndices(acc('SCALAR', new Uint16Array(g.I)));
    const mesh = doc.createMesh(name).addPrimitive(prim);
    for (const at of places) parent.addChild(doc.createNode(`Blender hardware ${name}`).setTranslation(at.map(v => v / 10)).setMesh(mesh));
    console.log(accel, name, g.I.length / 3, 'triangles');
  };
  const nodes = root.listNodes().filter(n => n.getMesh()), hardware = nodes.find(n => /^Blender hardware/.test(n.getName())), parent = hardware.getParentNode() ?? scene;
  const W = parent.getWorldMatrix?.(); if (W && !W.every((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) < 1e-6)) throw new Error('the hardware is not at the root');
  const e = [0, 0, 0], at = (node, a, i) => { const m = node.getWorldMatrix(); a.getElement(i, e); return [0, 1, 2].map(k => (m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]) * 10); };
  const named = re => nodes.flatMap(n => n.getMesh().listPrimitives().filter(p => re.test(p.getMaterial()?.getName() ?? '')).map(p => [n, p]));
  // whole pieces (triangles that share a corner) of a primitive, with their boxes
  const pieces = ([node, prim]) => {
    const a = prim.getAttribute('POSITION'), V = Array.from({ length: a.getCount() }, (_, i) => at(node, a, i)), same = new Map(), up = V.map((v, i) => { const k = v.map(x => x.toFixed(3)).join(); if (!same.has(k)) same.set(k, i); return same.get(k); });
    const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, ix = prim.getIndices().getArray(), by = new Map();
    for (let t = 0; t < ix.length; t += 3) for (const k of [1, 2]) up[top(ix[t + k])] = top(ix[t]);
    for (let t = 0; t < ix.length; t += 3) { const r = top(ix[t]); if (!by.has(r)) by.set(r, { lo: [99, 99, 99], hi: [-99, -99, -99], tris: [], node, prim, V }); const b = by.get(r); b.tris.push(t); for (let k = 0; k < 3; k++) V[ix[t + k]].forEach((v, j) => { b.lo[j] = Math.min(b.lo[j], v); b.hi[j] = Math.max(b.hi[j], v); }); }
    return [...by.values()];
  };

  if (accel === 'rubin') {
    const lids = [];
    for (const [node, prim] of named(/^Physical 46/)) {
      const mine = pieces([node, prim]).filter(b => b.lo[2] > 1.5 && b.hi[2] < 3.6 && b.lo[1] > .19 && b.hi[1] < .22 && b.hi[0] - b.lo[0] > .15 && b.hi[2] - b.lo[2] > .15);
      if (!mine.length) continue;
      const gone = new Set(mine.flatMap(b => b.tris)), ix = prim.getIndices().getArray(), keep = []; for (let t = 0; t < ix.length; t += 3) if (!gone.has(t)) keep.push(ix[t], ix[t + 1], ix[t + 2]);
      prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new ix.constructor(keep)).setBuffer(buffer)); compactPrimitive(prim); lids.push(...mine);
    }
    if (lids.length !== 9) throw new Error(`${lids.length} lids`);
    const metal = doc.createMaterial(LID).setBaseColorFactor([.34, .333, .32, 1]).setMetallicFactor(1).setRoughnessFactor(.36);
    add(LID, metal, merge(lids.map(({ lo, hi }) => { const w = hi[0] - lo[0], d = hi[2] - lo[2], y = hi[1] - lo[1];
      return seat(plate(w, d, [[0, 0], [0, y * .34], [.0016, y * .46], [.0135, y * .46], [.0145, y * .82], [.0175, y]], { r: .014, crown: .16 }), LEVEL, [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); })), parent);
  }

  const shells = named(/^Tray connector shell/), steel = shells[0][1].getMaterial(), dark = named(/^(Recessed mechanical separation)/)[0][1].getMaterial();
  const boxes = shells.flatMap(pieces).filter(b => b.hi[0] - b.lo[0] > .4 && b.hi[2] - b.lo[2] > .2).sort((a, b) => a.lo[0] - b.lo[0]);
  if (boxes.length !== 4) throw new Error(`${boxes.length} connector shells`);
  // the shell's own screw, seated on its top face: turned to stand on the back
  const screws = named(/^Tray screw steel/).flatMap(pieces).filter(b => Math.abs(b.hi[1] - boxes[3].hi[1]) < .012 && b.lo[0] > boxes[3].lo[0] && b.hi[0] < boxes[3].hi[0] && b.lo[2] > boxes[3].lo[2] - .01 && b.hi[2] < boxes[3].hi[2] + .01);
  if (!screws.length) throw new Error('no screw to copy');
  const S = screws[0], sIx = S.prim.getIndices().getArray(), sN = S.prim.getAttribute('NORMAL'), mid = [(S.lo[0] + S.hi[0]) / 2, S.lo[1], (S.lo[2] + S.hi[2]) / 2], used = new Map(), screw = { P: [], N: [], I: [] };
  const turn = ([x, y, z]) => [x, -z, y];   // up becomes toward the front
  const rot = S.node.getWorldMatrix(), nrm = i => { sN.getElement(i, e); const v = [0, 1, 2].map(k => rot[k] * e[0] + rot[4 + k] * e[1] + rot[8 + k] * e[2]), l = Math.hypot(...v); return v.map(x => x / l); };
  for (const t of S.tris) for (let k = 0; k < 3; k++) { const i = sIx[t + k]; if (!used.has(i)) { used.set(i, screw.P.length / 3); screw.P.push(...turn(S.V[i].map((v, j) => v - mid[j]))); screw.N.push(...turn(nrm(i))); } screw.I.push(used.get(i)); }
  const plates = [], seams = [], heads = [], places = [], IN = .016, SEAM = .006, OUT = .006;
  for (const { lo, hi } of boxes) {
    const w = hi[0] - lo[0] - 2 * IN, h = hi[1] - lo[1] - 2 * IN - .012, x = (lo[0] + hi[0]) / 2, y = (lo[1] + hi[1]) / 2 + .002, z = hi[2];
    seams.push(seat(plate(w + SEAM * 2, h + SEAM * 2, [[0, -.002], [0, .0008]], { r: .02 }), FRONT, [x, y, z]));
    plates.push(seat(plate(w, h, [[0, 0], [0, OUT - .002], [.002, OUT]], { r: .014, crown: .1 }), FRONT, [x, y, z]));
    places.push([x, y, z + OUT]); if (!heads.length) for (const sx of [-1, 1]) for (const sy of [-1, 1]) heads.push(seat(screw, FRONT, [sx * (w / 2 - .028), sy * (h / 2 - .026), 0]));
  }
  add(BACK, steel, merge(plates), parent); add('Connector back seam', dark, merge(seams), parent); add('Connector back screws', S.prim.getMaterial(), merge(heads), parent, places);
  await doc.transform(prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
}
