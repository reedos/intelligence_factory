// The cold aisles' hung kit and props (12/22/2026, after the Unreal build's aisle): strip lamps down each aisle, the
// yellow fiber duct along the rack fronts with an outlet at every riser, wire baskets with their cord bundles, hanging
// aisle signs, the coolant units' dark lower doors, a service cart and a step ladder. Representative set dressing
// (tools/blender/build-hall-aisle.py draws the parts; hall-aisle-plan.js says where they stand).
//
// What it must not do: add a light (the lamps only glow, and none is a LUMINAIRE or sits in the overhead rails' group),
// move a flow or a hotspot, or colour anything the site does not key. Yellow is single-mode fiber and its duct, blue the
// copper management cords; the rest is galvanized, aluminium, grey, black and white.
//
// `far` is drawn from every view: the lamps, the duct's body and the brackets that carry it, the coolant units' doors.
// `near` only for a camera standing in the hall on a desktop: the duct's outlets, signs, cart and ladder, and while the
// frame rate affords fine detail (ctx.fine: render tiers 0 to 2) the wire baskets with all that hangs them. The lamps'
// own wires and struts show with a camera in the hall at any height a part view stands at (ctx.v.inside, below 12 m), so
// no lamp is seen hanging on nothing. A phone gets the lamps, their wires and the duct on its brackets (no couplers, no
// doors).
//
// Four things make a piece step aside, by degrees and not in one frame: a floating label of the hall showing behind it;
// for a lamp, the camera coming within a meter of it; for a row's basket run, the camera hovering above it close by; and
// for all of `near`, the camera rising to the height where the group is no longer drawn. See `stepper` and the end of
// addAisleKit.
import { THREE, MAT, mtx } from '../kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gltfLoader } from './gltf-loader.js';
import { FIBER_JACKET } from './fiber-routing.js';
import { printTexture, printDecals, SANS } from './print-kit.js';
import { stepBack } from './hall-step-back.js';
import { AISLE_TONE } from './hall-aisle-look.js';
import { fittingXs, signXs, riserOf, signText, frontZ } from './hall-aisle-plan.js';

let source, pending;
export const hasAisleKit = () => !!source;
export function preloadAisleKit() {
  if (source) return Promise.resolve(source);
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/hall-aisle.glb?v=6`).then(g => { source = g.scene; source.updateMatrixWorld(true); return source; }).catch(e => { pending = undefined; throw e; });
}

// Sizes the parts were drawn to (build-hall-aisle.py); a plan that asks for another size is met by scale where a part
// allows it and by leaving the piece out where it does not.
// The duct's yellow, and the 78 % of it that is lit: a step duller than the fiber's jacket, and paler than the plan's first
// #b5911f, which read as a deep mustard where the Unreal aisle's duct is a sunlit cream yellow (12/23/2026).
const DUCT_YELLOW = 0xc4a240, DUCT_LIT = 0x998034;
const RAIL_ZS = [-6.4, .2];                                   // hall.js lightZs: the two aisles the old light rails hang over
const DRAWN = { lamp: [2.3, .072], rackPitch: .6, ductDrop: .32, notch: [-.11, -.05], cabinetTop: 2.3 };

// The kit's materials, by the names the GLB gives its meshes. The galvanized and aluminium parts take the hall's own.
function materials() {
  const std = (name, color, roughness, metalness = 0, extra = {}) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }), { name });
  // the kit's own aluminium is satin: the hall's bare one flared white along a sign's top rail and on the ladder
  const painted = (name, Kind, extra) => new Kind({ vertexColors: true, name, ...extra });
  const alu = MAT.alu.clone(); alu.name = 'Aisle kit aluminium, satin'; alu.roughness = .6;
  const glow = (name, css, k) => Object.assign(new THREE.MeshBasicMaterial({ color: new THREE.Color(css).multiplyScalar(k) }), { name });
  return {
    Aluminium: alu, Galvanized: MAT.galv,
    // the lamp's channel is satin, not the hall's bare aluminium: that mirrors the rail light right above it white
    'Lamp body': std('Strip lamp body', 0x9a9fa5, .6, .25), 'Lamp diffuser': glow('Strip lamp diffuser (glow only)', '#eef3ff', 1.3),
    // 'fiber' in these two names is what lets tools/flow-audit.mjs count the duct as a conduit; the risers pass through
    // real bays in it all the same. The hall is lit from above only, and the duct is seen mostly from below: a quarter
    // of its yellow is its own, so its underside reads as shaded yellow sheet and not as a black slab (lit, the two add
    // up to DUCT_YELLOW).
    'Yellow fiber duct': std('Yellow fiber duct', DUCT_LIT, .5, 0, { emissive: DUCT_YELLOW, emissiveIntensity: .26 }),
    'Yellow fiber duct outlet': std('Yellow fiber duct outlet', DUCT_LIT, .5, 0, { emissive: DUCT_YELLOW, emissiveIntensity: .26, side: THREE.DoubleSide }),
    'Cable black': std('Cord bundle, black', 0x1d1d1f, .62), 'Management blue': std('Management cord bundle', 0x2f6fb5, .55),
    'Sign face': std('Aisle sign blade', 0x1d2938, .55),
    'Door graphite': std('Coolant unit door, graphite', 0x3b3e43, .5, .2), 'Door hardware': std('Coolant unit door hardware', 0xa4a6a9, .5, .7),
    'Door perforated': std('Coolant unit door, perforated sheet', 0xffffff, .55, .3),
    'Cart steel': std('Cart steel', 0x50545a, .5, .2), Rubber: std('Rubber', 0x1f1f1f, .9), 'Laptop shell': std('Laptop shell', 0x7c7d7e, .4, .9),
    'Laptop keys': std('Laptop keys', 0x17181a, .7), 'Laptop screen': glow('Laptop screen', '#273f4b', 1.1), 'Laptop text': glow('Laptop text', '#c9d3da', .9),
    'Tool case': std('Tool case', 0x2a2c30, .6, .1), Carton: std('Carton', 0xa9aaac, .8),
    'Optical fiber jacket': std('Optical fiber jacket', FIBER_JACKET, .5, .1),
    Painted: painted('Aisle cart and ladder', THREE.MeshStandardMaterial, { roughness: .55, metalness: .1 }), 'Painted glow': painted('Laptop screen (glow only)', THREE.MeshBasicMaterial),
  };
}

// One instanced mesh per material of a part. The meshes keep their index and, where the material has a map, their UVs
// (a builder would drop both); every geometry carries the provenance tag the coverage check reads.
// `offPlan` leaves a part out of the stage's flight planner and of the flights gate (both skip `userData.printed`, the
// printed decals' flag). It is for the hung pieces a camera cannot be seen to fly through: the wires and rods (3 to
// 5 mm), and the basket runs, which step aside for a camera at their height (rule 3 below). With them in the planner's map they filled the band between the rack roofs and the busways over every row,
// and three flights that had a clear path lost it (12/23/2026, research/hall-aisle/MERGE.md).
function instances(name, matrices, M, { steps, offPlan = false } = {}) {
  const asset = source.getObjectByName(name); if (!asset) throw new Error(`Missing aisle kit part ${name}`);
  const group = new THREE.Group(); group.name = `Blender hall aisle ${name}`; group.userData.blenderAsset = name;
  asset.traverse(o => {
    if (!o.isMesh) return;
    const material = M[o.material.name]; if (!material) throw new Error(`Aisle kit part ${name} has no material for ${o.material.name}`);
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(geometry.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && material.map)) geometry.deleteAttribute(k);
    geometry.userData.blender = { asset: 'hall-aisle', part: name };
    const m = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.computeBoundingBox(); m.computeBoundingSphere();          // with every piece at home: culling keeps these bounds
    if (steps) matrices.forEach((mx, i) => { if (mx.tags) steps.add(mx.tags, m, i, mx, mx.whole); });
    m.castShadow = false; m.receiveShadow = true; m.name = `${name} ${o.material.name}`;
    if (offPlan) m.userData.printed = true;
    group.add(m);
  });
  return group;
}
// Two parts of many small painted pieces, the cart and the ladder, drawn as one mesh with its colors on the vertices and
// one finish, and the laptop's screen as another that glows: twelve meshes for 2,000 triangles were 48 draws a frame
// (a mesh is drawn for the shadow, the mirror, the view and the occlusion pass).
const PAINT = { Aluminium: 0x8d939a };                        // painted, the bare metal would go white: this is how it reads in the aisle
function painted(name, at, M, steps, colorOf = () => null) {
  const asset = source.getObjectByName(name); if (!asset) throw new Error(`Missing aisle kit part ${name}`);
  const lit = [], glowing = [], c = new THREE.Color();
  asset.traverse(o => {
    if (!o.isMesh) return;
    const material = M[o.material.name]; if (!material) throw new Error(`Aisle kit part ${name} has no material for ${o.material.name}`);
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    if (PAINT[o.material.name] !== undefined) c.set(PAINT[o.material.name]); else c.copy(material.color);
    const n = g.attributes.position.count, rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    // a part may paint some of its triangles otherwise (three corners each, in the part's own frame)
    for (let i = 0; i < n; i += 3) { const own = colorOf(o.material.name, g.attributes.position, i); if (own != null) { own_.set(own); for (let k = 0; k < 3; k++) own_.toArray(rgb, (i + k) * 3); } }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    (material.isMeshBasicMaterial ? glowing : lit).push(g);
  });
  const group = new THREE.Group(); group.name = `Blender hall aisle ${name}`; group.userData.blenderAsset = name;
  for (const [list, key] of [[lit, 'Painted'], [glowing, 'Painted glow']]) {
    if (!list.length) continue;
    const geometry = mergeGeometries(list); geometry.userData.blender = { asset: 'hall-aisle', part: name };
    const m = new THREE.InstancedMesh(geometry, M[key], 1); m.setMatrixAt(0, at); m.computeBoundingBox(); m.computeBoundingSphere();
    m.name = `${name} ${key}`; m.castShadow = m.receiveShadow = list === lit; steps.add(['near'], m, 0, at, true); group.add(m);
  }
  return group;
}
const own_ = new THREE.Color();
// the ladder's side rails (build-hall-aisle.py: 0.24 m from its middle at the floor, 0.05 m nearer at the top) are orange
// fiberglass, its treads bare aluminium; the case on the cart is a red toolbox
const ladderColor = (name, p, i) => { const s = Math.sign(p.getX(i)); for (let k = i; k < i + 3; k++) if (s * p.getX(k) < .24 - .05 * p.getY(k) / 1.45 - .035) return null; return name === 'Aluminium' ? AISLE_TONE.ladder : null; };
const cartColor = name => name === 'Tool case' ? AISLE_TONE.toolbox : null;
const _q = new THREE.Quaternion(), HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const scaled = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
const rod = (x, y0, z, y1, r) => scaled(x, y0, z, r, y1 - y0, r);                       // KIT_ROD: a unit prism from y 0 to 1
const tag = (matrix, ...tags) => Object.assign(matrix, { tags });
const whole = matrix => Object.assign(matrix, { whole: true });

// Pieces that can step aside, by tag ('aisle:4', 'row:5', 'lamp:2:3', 'near'), each by a share from 0 (at home) to 1
// (away). A piece on its way out thins toward its own line and keeps its length (a run of baskets, a lamp), or shrinks
// toward its own place where it is a thing of its own (`whole`: a sign, the cart); away, it is drawn a millionth of its
// size there, so its mesh keeps its bounds and its draw call. One named by several tags goes by the largest share.
export function stepper() {
  const byTag = new Map(), m = new THREE.Matrix4(), by = new THREE.Matrix4(), at = new THREE.Vector3();
  const apply = e => {
    const k = e.tags.reduce((n, t) => Math.max(n, t.share), 0); if (k === e.off) return; e.off = k;
    if (!e.home) { e.mesh.visible = k < 1; return; }
    if (k >= 1) m.makeScale(1e-6, 1e-6, 1e-6).setPosition(at.setFromMatrixPosition(e.home));
    else m.copy(e.home).multiply(by.makeScale(e.whole ? 1 - k : 1, 1 - k, 1 - k));
    e.mesh.setMatrixAt(e.i, m); e.mesh.instanceMatrix.needsUpdate = true;
  };
  return {
    add(tags, mesh, i, home, whole = false) {
      const e = { mesh, i, home, whole, off: 0, tags: [] };
      for (const t of tags) { if (!byTag.has(t)) byTag.set(t, { share: 0, list: [] }); const on = byTag.get(t); on.list.push(e); e.tags.push(on); }
    },
    set(name, away) {
      const t = byTag.get(name), share = Math.round(Math.min(1, Math.max(0, +away)) * 50) / 50; if (!t || t.share === share) return;   // fifty steps: a still camera writes nothing
      t.share = share; for (const e of t.list) apply(e);
    },
  };
}

// Sheet with round holes on a staggered grid, one tile of 8 by 8: the coolant units' lower doors
function perforation() {
  const t = printTexture(256, 256, (g, w) => {
    g.fillStyle = '#383b40'; g.fillRect(0, 0, w, w);
    const c = w / 8; g.fillStyle = '#0a0b0d';
    for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) { g.beginPath(); g.arc((i + (j % 2 ? .75 : .25)) * c, (j + .5) * c, c * .33, 0, Math.PI * 2); g.fill(); }
  });
  if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 15); }                // about 9 mm from hole to hole
  return t;
}
// An aisle sign's lettering: the aisle's number large, its name and rows beside it. Pale on a clear ground.
function signTexture(text) {
  return printTexture(1024, 320, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#e5e6e7'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${Math.round(h * .9)}px ${SANS}`; g.fillText(text.number, w * .18, h * .535);
    g.font = `600 ${Math.round(h * .3)}px ${SANS}`; g.fillText(text.title, w * .66, h * .345);
    g.font = `500 ${Math.round(h * .21)}px ${SANS}`; g.fillText(text.rows, w * .66, h * .72);
  });
}

/** ctx: see the call in hall.js. `far` is drawn from every view; `near` only for a camera inside the hall (viewWatch). */
export function addAisleKit(ctx) {
  if (!hasAisleKit()) return;
  const { scene, look, far, near, viewWatch, view, labels, quality, plan, aisles, rowZs, facing, rowX0, rowX1, RW, perGroup, RDZ, rackMx, cduMx, leafX, FLOOR, model, air, standing } = ctx;
  const phone = !!quality.mobile, h100 = model.accel.id === 'h100', M = materials(), steps = stepper();
  if (look) {
    for (const k of ['Yellow fiber duct', 'Yellow fiber duct outlet']) look.tint(M[k], { color: AISLE_TONE.duct, emissive: AISLE_TONE.ductGlow, emissiveIntensity: .07 });
    look.tint(M['Management blue'], { color: AISLE_TONE.bundle });
    // the hung pieces are lit from above: a duct's side falls off toward its lower corner, a bundle sinks into its basket,
    // a sign is a little brighter under its rail
    for (const k of ['Yellow fiber duct', 'Yellow fiber duct outlet']) look.grade(M[k], { y0: 0, y1: .095, low: .5, under: { z0: -.11, z1: .12, back: .7, front: 3.6 } });
    for (const k of ['Cable black', 'Management blue']) look.grade(M[k], { y0: 0, y1: .07, low: .3 });
    look.grade(M['Sign face'], { y0: -.17, y1: .12, low: .55 });
  }
  // the yellow and the blue step back for the layer a visitor in the aisle has picked (hall-step-back.js): last, over
  // the aisle's look, so the whole of it steps back
  if (ctx.quiet) for (const n of ['Yellow fiber duct', 'Yellow fiber duct outlet', 'Management blue']) stepBack(M[n], ctx.quiet);
  const put = (group, name, matrices, options) => { if (matrices.length) group.add(instances(name, matrices, M, { steps, ...options })); };
  const rods = [], lampRods = [], bars = [], hungAt = [], ductAt = [], aisleTag = a => `aisle:${a.n}`, rowTag = r => `row:${r}`, hungTag = r => `hung:${r}`, ductTag = r => `duct:${r}`;

  // ---------- what crosses overhead, for anything hung from the roof steel ----------
  // The facility branch mains run across the rows at 5.5 and 6.2 m, a pair over each column of coolant units, as far as
  // the frontmost row's units (hall.js: c.x -/+ .15, radius .07); the sprinkler main crosses the west ends of the middle
  // aisles at 6.8 m; the leaf racks' fiber runway crosses every aisle at 4.3 m. A hanger keeps 0.1 m from each.
  const mains = [...new Set(cduMx.map(c => +c.x.toFixed(3)))].flatMap(x => [x - .15, x + .15]);
  const mainsEndZ = Math.max(...cduMx.map(c => c.z + c.f * .48)) + .25;
  const blockers = (zs, top, r) => {
    const out = [];
    if (top > 5.4 && zs.some(z => z < mainsEndZ && z > -16.5)) for (const m of mains) out.push([m, .07 + .1 + r]);
    if (top > 6.7 && zs.some(z => z > -9.7 && z < 4.9)) out.push([rowX0 - 2.1, .038 + .1 + r]);
    if (top > 4.2 && zs.some(z => z > -12.4 && z < 10.8)) out.push([leafX, .17 + .1 + r]);
    return out;
  };
  // the x nearest to the one asked for where a hanger at the given z's, rising to `top`, stands clear (and `also` holds)
  const clearX = (x, zs, top, r = .005, also = () => true) => {
    const b = blockers(zs, top, r), ok = v => b.every(([bx, d]) => Math.abs(v - bx) >= d) && also(v);
    for (let s = 0; s <= .6001; s += .01) for (const v of [x + s, x - s]) if (ok(v)) return v;
    return null;
  };

  // ---------- strip lamps ----------
  // Every second one is the brighter (the plan's `pool`: package L lights the floor under those).
  const F = plan.fitting, lamps = [], bright = [], lampAt = [];
  for (const a of aisles) fittingXs(rowX0, rowX1).forEach((f, k) => {
    const name = `lamp:${a.n}:${k}`; lampAt.push({ name, x0: f.x - F.length / 2, x1: f.x + F.length / 2, y: F.y + F.width / 2, z: a.z });
    lamps.push(tag(scaled(f.x, F.y, a.z, F.length / DRAWN.lamp[0], F.width / DRAWN.lamp[1], F.width / DRAWN.lamp[1]), aisleTag(a), name)); bright.push(f.pool ? 1 : .62);
  });
  const lampGroup = instances('AISLE_LAMP', lamps, M, { steps });
  lampGroup.traverse(o => { if (o.isInstancedMesh && o.material === M['Lamp diffuser']) { const c = new THREE.Color(); bright.forEach((k, i) => o.setColorAt(i, c.setScalar(k))); o.instanceColor.needsUpdate = true; } });
  far.add(lampGroup);
  {
    // Two wires a lamp, each to the first thing above it. Over aisles 2 and 3 that is the old light rail (hall.js:
    // 3.25 m lengths every 3.6 m from rowX0 + .3, housing underside 6.495 m): a wire under a length of it ends in the
    // housing; one that falls in the gap between two lengths ends on the feed strip that runs along their tops
    // (underside 6.6075 m); one past the rail's ends runs on to the crossbeam that carries it (underside 7.09 m). The
    // outer aisles have no rail: their lamps are bolted under a strut of the kit's own, a piece to each lamp, end to end,
    // whose wires rise to the roof girders' bottom flange (6.6 m). The strut was up there until 12/23/2026, and any
    // camera over the rows looked across it: it lay as a dark bar over the whole busway view and across the facility
    // water's pipes.
    const segs = []; for (let x = rowX0 + .3; x < rowX1; x += 3.6) segs.push([x, x + Math.min(3.25, rowX1 - x)]);
    const railTop = v => (segs.some(([a, b]) => v >= a && v <= b) ? 6.5 : v > rowX0 && v < rowX1 ? 6.612 : 7.095);
    for (const a of aisles) {
      const xs = fittingXs(rowX0, rowX1), railed = RAIL_ZS.some(z => Math.abs(z - a.z) < .05), strutTop = F.wireTop;
      const foot = F.y + F.width + (railed ? 0 : .041);
      xs.forEach((f, k) => { for (const s of [-1, 1]) {
        const v = clearX(f.x + s * .85, [a.z], railed ? 7.1 : strutTop, .003, u => Math.abs(u - f.x) < F.length / 2 - .1);   // stays on its lamp
        if (v !== null) lampRods.push(tag(rod(v, foot - .004, a.z, railed ? railTop(v) : strutTop, .003), aisleTag(a), `lamp:${a.n}:${k}`));
      } });
      if (!railed) xs.forEach((f, k) => {
        const x0 = f.x - (k ? F.pitch : F.length) / 2, x1 = f.x + (k < xs.length - 1 ? F.pitch : F.length) / 2;
        bars.push(tag(scaled((x0 + x1) / 2, F.y + F.width + .0205, a.z, x1 - x0, .041, .041), aisleTag(a), `lamp:${a.n}:${k}`));
      });
    }
    // Drawn wherever a camera is near enough to see that a lamp needs them: the part views that stand at 6 to 10 m (the
    // fan wall, the facility water) look across lamps. From the opening view, 60 m off, a 6 mm wire is a tenth of a pixel.
    const hang = new THREE.Group(); hang.name = 'Hall aisle lamp hangers'; hang.visible = false; far.add(hang);
    put(hang, 'KIT_ROD', lampRods, { offPlan: true }); put(hang, 'KIT_BAR', bars);
    viewWatch.push(v => { hang.visible = v.inside && v.p.y < 12; });
  }

  // ---------- yellow fiber duct (the racks that take their fiber at the front) ----------
  const R = plan.raceway, duct = { A: [], B: [], plain: [], joint: [], outlet: [], bracket: [] };
  const riserInBay = !h100 && (() => { const z = .70 + RDZ - R.off; return z > DRAWN.notch[0] && z < DRAWN.notch[1]; })();
  if (!h100 && Math.abs(RW - DRAWN.rackPitch) < 1e-6 && riserInBay) rowZs.forEach((z, r) => {
    const f = facing[r], dz = frontZ(rowZs, facing, r, R.off), ry = f > 0 ? 0 : Math.PI;
    const racks = rackMx.filter(k => k.z === z).sort((p, q) => p.x - q.x); if (!racks.length) return;
    const start = racks[0].x - RW / 2 - .12, end = Math.min(racks.at(-1).x + RW / 2 + .12, leafX - .34), risers = racks.map(k => riserOf(k, RDZ));
    // DUCT_PLAIN runs from x 0 to 1 with its rack side at -z: a row turned half a circle draws it from its far end
    const mine = m => tag(m, rowTag(r), ductTag(r));
    ductAt.push({ name: ductTag(r), x0: start, x1: end, y: R.y, z: dz });
    const span = (x0, x1) => { if (x1 - x0 > 1e-3) duct.plain.push(mine(f > 0 ? scaled(x0, R.y, dz, x1 - x0, 1, 1) : new THREE.Matrix4().compose(new THREE.Vector3(x1, R.y, dz), HALF_TURN, new THREE.Vector3(x1 - x0, 1, 1)))); };
    span(start, racks[0].x - RW / 2);
    racks.forEach((k, i) => {
      (f > 0 ? duct.A : duct.B).push(mine(mtx(k.x, R.y, dz, ry)));
      span(k.x + RW / 2, i + 1 < racks.length ? racks[i + 1].x - RW / 2 : end);
      duct.outlet.push(mine(mtx(risers[i].x, R.y, risers[i].z, ry)));
      const g = i % perGroup;                                    // a bracket off every second roof, and off each group's last
      if (g === perGroup - 1 || (g % 2 === 0 && g < perGroup - 2)) duct.bracket.push(mine(mtx(k.x, R.y, dz, ry)));
    });
    // a coupler closes each end of the run: it stands proud of the duct all round but at the rack side, a lipped cap
    for (const x of [start + .041, end - .041]) duct.joint.push(mine(mtx(x, R.y, dz, ry)));
    // and one every length of duct, moved off any riser's bay it would land on
    for (let x = start + R.piece; x < end - .3; x += R.piece) {
      const near = risers.reduce((p, q) => (Math.abs(q.x - x) < Math.abs(p.x - x) ? q : p));
      duct.joint.push(mine(mtx(Math.abs(x - near.x) < .11 ? near.x - .11 : x, R.y, dz, ry)));
    }
  });
  put(far, 'DUCT_RACK_A', duct.A); put(far, 'DUCT_RACK_B', duct.B); put(far, 'DUCT_PLAIN', duct.plain);
  // The brackets go wherever the duct goes: a phone, a low quality tier and a camera above the near set's ceiling draw
  // no `near`, and without them the duct hangs 0.32 m over the cabinet roofs on nothing (34 triangles a bracket).
  if (Math.abs(R.y - DRAWN.cabinetTop - DRAWN.ductDrop) < 1e-6) put(far, 'DUCT_BRACKET', duct.bracket);
  if (!phone) put(far, 'DUCT_JOINT', duct.joint);

  // ---------- the coolant units' lower doors ----------
  if (!air && !phone) {
    const sheet = perforation();
    if (sheet) M['Door perforated'].map = sheet; else M['Door perforated'].color.set(0x232528);
    put(far, 'CDU_DOOR', cduMx.map(c => mtx(c.x, 0, c.z, c.f > 0 ? 0 : Math.PI)));
  }
  if (!phone) addNear();
  stepAside();
  // for what others hang on a row's duct (hall-rack-fibers.js): it steps aside with it
  if (duct.outlet.length) ctx.ductSteps = (r, mesh, i, home) => steps.add([rowTag(r), ductTag(r)], mesh, i, home, true);

  // ---------- near views only ----------
  function addNear() {
    put(near, 'DUCT_OUTLET', duct.outlet);

    // Wire baskets: one run over each row's side of its aisle, from over the row's first unit to the leaf rack, hung on
    // trapezes whose rods rise to the roof steel. At each end the cords turn down out of the basket to the roof of the
    // cabinet below it (until 12/23/2026 a run went on 3 m past the row and its cords were cut off flat in the air).
    // The runs and all that hangs them are in a group of their own, drawn while the frame rate affords fine detail.
    const hung = new THREE.Group(); hung.name = 'Hall aisle baskets and hangers'; near.add(hung);
    viewWatch.push(v => { hung.visible = v.fine; });
    const B = plan.basket, baskets = [], trapezes = [], drops = { A: [], B: [] };
    const x0 = rowX0 - B.lead, x1 = leafX + .1, pieces = Math.max(1, Math.round((x1 - x0) / B.piece)), step = (x1 - x0) / pieces;
    rowZs.forEach((_, r) => {
      const z = frontZ(rowZs, facing, r, B.off), names = [rowTag(r), hungTag(r), 'near'], f = facing[r];
      for (let n = 0; n < pieces; n++) {
        const cx = x0 + (n + .5) * step; baskets.push(tag(scaled(cx, B.y, z, step / B.piece, 1, 1), ...names));
        for (const dx of [-.75, .75]) {
          const tx = clearX(cx + dx, [z - .2, z + .2], F.wireTop); if (tx === null) continue;
          trapezes.push(tag(mtx(tx, B.y, z), ...names)); for (const s of [-1, 1]) rods.push(tag(rod(tx, B.y - .05, z + s * .2, F.wireTop, .005), ...names));
        }
      }
      // BASKET_DROP_A falls from a west end toward -z, _B from a west end toward +z; turned half round, each serves an
      // east end and falls the other way. The cords always go back over their own row, onto its end cabinet's roof
      const west = tag(mtx(x0, B.y, z), ...names), east = tag(mtx(x1, B.y, z, Math.PI), ...names);
      drops[f > 0 ? 'A' : 'B'].push(west); drops[f > 0 ? 'B' : 'A'].push(east);
      hungAt.push({ name: hungTag(r), x0, x1, y: B.y, z, near: 5 });
    });
    for (const [part, at] of [['BASKET', baskets], ['BASKET_BUNDLES', baskets], ['BASKET_TRAPEZE', trapezes], ['BASKET_DROP_A', drops.A], ['BASKET_DROP_B', drops.B]]) put(hung, part, at, { offPlan: true });
    // the stage asks what stands between a camera and a part before the camera gets there: an end that will have stepped
    // aside by then (3 below) must not answer, or it sends the coolant unit's view somewhere worse
    hung.traverse(o => { if (/^BASKET_DROP/.test(o.name)) o.raycast = () => {}; });

    // aisle signs: a blade across the aisle on two wires, lettered on both faces
    const G = plan.sign, signs = [], signRods = [];
    for (const a of aisles) {
      const placements = [];
      for (const x0 of signXs(rowX0, rowX1)) {
        const x = clearX(x0, [a.z - .38, a.z + .38], F.wireTop, .003); if (x === null) continue;
        signs.push(whole(tag(mtx(x, G.y, a.z), aisleTag(a), 'signs', 'near')));
        for (const s of [-1, 1]) { signRods.push(tag(rod(x, G.y + .16, a.z + s * .38, F.wireTop, .003), aisleTag(a), 'signs', 'near')); placements.push({ p: [x + s * G.thick / 2, G.y, a.z], n: [s, 0, 0] }); }
      }
      const lettering = printDecals(near, { texture: signTexture(signText(a)), size: [G.width - .04, (G.width - .04) * 320 / 1024], placements, lift: .0008, name: `Aisle sign lettering ${a.n}`, material: { roughness: .6, emissive: 0xe5e6e7, emissiveIntensity: .22 } });
      if (lettering) placements.forEach((_, i) => { const m = new THREE.Matrix4(); lettering.getMatrixAt(i, m); steps.add([aisleTag(a), 'signs', 'near'], lettering, i, m, true); });
    }
    put(near, 'AISLE_SIGN', signs); put(near, 'KIT_ROD', signRods, { offPlan: true });

    // a cart and a ladder in the second aisle: the cart beside the technician at the rack front, clear of the walker's
    // line down the middle; the ladder at a coolant unit across the aisle, under its valves
    const a2 = aisles.find(a => a.n === 2), tech = standing.find(s => s[0] === 'HALL_RACK');
    if (a2 && tech) {
      const side = Math.sign(tech[2] - a2.z) || 1;
      near.add(painted('AISLE_CART', mtx(tech[1] + 1.25, FLOOR, a2.z + side * .85, side > 0 ? 0 : Math.PI), M, steps, cartColor));
      const row = a2.rows.find(r => Math.sign(rowZs[r] - a2.z) === -side), units = cduMx.filter(c => c.z === rowZs[row]);
      if (units.length) {
        const u = units.reduce((p, q) => (Math.abs(q.x - (tech[1] + 6.8)) < Math.abs(p.x - (tech[1] + 6.8)) ? q : p));
        near.add(painted('AISLE_LADDER', mtx(u.x - .06, FLOOR, u.z + u.f * .93, side > 0 ? -1.64 : -1.5), M, steps, ladderColor));
      }
    }

    put(hung, 'KIT_ROD', rods, { offPlan: true });
  }

  // ---------- stepping aside ----------
  // 1. The hall's floating labels. Its data layer stands stage numbers and replica names along the front row's roof edge,
  //    2.6 to 3.4 m up, and that layer's part views and the opening view look at them across the last aisle: its lamps
  //    lie on those sight lines, and the front row's duct and basket stand in front of the labels from the floor. While
  //    a label shows, the kit of its aisle and of its row is not drawn (the whole run, not a gap in it). Found by looking
  //    for drawn text sprites, so it follows the labels if hall.js moves them. hall.js takes its labels away from a camera
  //    at eye level (`labels.share`), and the kit comes back by the same share.
  // 2. A lamp within a meter of the camera. It would lie across the frame as a slab: the rack uplinks' part view stands
  //    0.67 m from one, at its height. A lamp hangs alone, so one missing leaves no cut end. Its wires go with it.
  // 3. A row's basket run, with its cords, trapezes and rods, under a camera that hovers within 5 m of it at the
  //    baskets' height or above (no one's eye level: the part views that look down on a row's roofs from beside it, the
  //    rack uplinks' among them, which looked through a basket at the roofs it is about). The whole run goes, as a
  //    cutaway does; from the floor nothing changes. From 5 m, for the views that look in past the end of a run, where
  //    its cords turn down: the front row's first coolant unit, and the containment, which had them across a sixth of it.
  // 4. A row's fiber duct, for a camera that hovers beside it from 0.7 to 2.5 m over it: the rack uplinks' view, which looks
  //    along the row's roofs at the risers over them and had the duct across its lower third. Its brackets go with it, and
  //    so do the strands that rise into its outlets (hall-rack-fibers.js, by `ctx.ductSteps`): they ended in the air.
  // 5. The aisle signs, for a camera that has risen past them: they are for a reader on the floor. The containment's view
  //    stands over them and had one cut by the page's Zoom out button.
  // 6. The runs of 3 and 4 and the signs, for a visitor in an aisle who has picked the heat layer (view.water): its water
  //    runs overhead, and they hung in front of it. Red was down to a seventh of what the aisle showed without them.
  // 7. All of `near` as the camera rises the last half meter to the height where hall.js stops drawing it (view.nearTop).
  function stepAside() {
    const aside = new Map(), at = new THREE.Vector3(), ramp = THREE.MathUtils.smoothstep;
    scene.traverse(o => {
      if (!o.isSprite || o.material.blending !== THREE.NormalBlending || !o.material.map?.isCanvasTexture) return;
      o.getWorldPosition(at); if (at.y < 2.2 || at.y > 4.2) return;
      const chain = []; for (let q = o; q && q !== scene; q = q.parent) chain.push(q);
      const names = [...aisles.filter(a => Math.abs(at.z - a.z) < 1.9).map(aisleTag), ...rowZs.map((_, r) => r).filter(r => Math.abs(at.z - frontZ(rowZs, facing, r, .6)) < .9).map(rowTag)];
      for (const n of names) { if (!aside.has(n)) aside.set(n, []); aside.get(n).push(chain); }
    });
    viewWatch.push(v => {
      for (const [name, chains] of aside) steps.set(name, chains.some(c => c.every(o => o.visible)) ? labels?.share ?? 1 : 0);
      for (const l of lampAt) {
        const dx = Math.max(l.x0 - v.p.x, 0, v.p.x - l.x1), d = Math.sqrt(dx * dx + (v.p.y - l.y) ** 2 + (v.p.z - l.z) ** 2);
        steps.set(l.name, 1 - ramp(d, 1, 1.5));
      }
      for (const h of hungAt) {
        const d = Math.hypot(Math.max(h.x0 - v.p.x, 0, v.p.x - h.x1), v.p.z - h.z), up = v.p.y - h.y;
        steps.set(h.name, Math.max(v.water || 0, ramp(up, -.4, -.05) * (1 - ramp(d, h.near, h.near * 1.25))));
      }
      for (const h of ductAt) {
        const d = Math.hypot(Math.max(h.x0 - v.p.x, 0, v.p.x - h.x1), v.p.z - h.z), up = v.p.y - h.y;
        steps.set(h.name, Math.max(v.water || 0, ramp(up, .3, .7) * (1 - ramp(up, 2.5, 3.5)) * (1 - ramp(d, 2, 2.5))));
      }
      steps.set('signs', Math.max(v.water || 0, ramp(v.p.y, 2.9, 3.3)));
      if (view?.nearTop) steps.set('near', ramp(v.p.y, view.nearTop - .5, view.nearTop));
    });
  }
}
