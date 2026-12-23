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
// `near` only for a camera standing in the hall on a desktop: wires and rods, the duct's outlets, baskets, signs, cart
// and ladder. A phone gets the lamps and the duct on its brackets alone (no couplers, no doors).
//
// Three things make a piece step aside (it is drawn at nothing until it may come back): a floating label of the hall
// showing behind it; for a lamp, the camera standing within a meter of it; for a row's basket run, the camera hovering
// above it close by. See `stepper` and the end of addAisleKit.
import { THREE, MAT, mtx } from '../kit.js';
import { gltfLoader } from './gltf-loader.js';
import { FIBER_JACKET } from './fiber-routing.js';
import { printTexture, printDecals, SANS } from './print-kit.js';
import { fittingXs, signXs, riserOf, signText, frontZ } from './hall-aisle-plan.js';

let source, pending;
export const hasAisleKit = () => !!source;
export function preloadAisleKit() {
  if (source) return Promise.resolve(source);
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/hall-aisle.glb?v=5`).then(g => { source = g.scene; source.updateMatrixWorld(true); return source; }).catch(e => { pending = undefined; throw e; });
}

// Sizes the parts were drawn to (build-hall-aisle.py); a plan that asks for another size is met by scale where a part
// allows it and by leaving the piece out where it does not.
const DUCT_YELLOW = 0xb5911f, DUCT_LIT = 0x8d7118;       // the plan's duct yellow, and the 78 % of it that is lit
const RAIL_ZS = [-6.4, .2];                                   // hall.js lightZs: the two aisles the old light rails hang over
const DRAWN = { lamp: [2.3, .072], rackPitch: .6, ductDrop: .32, notch: [-.11, -.05], cabinetTop: 2.3 };

// The kit's materials, by the names the GLB gives its meshes. The galvanized and aluminium parts take the hall's own.
function materials() {
  const std = (name, color, roughness, metalness = 0, extra = {}) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }), { name });
  const glow = (name, css, k) => Object.assign(new THREE.MeshBasicMaterial({ color: new THREE.Color(css).multiplyScalar(k) }), { name });
  return {
    Aluminium: MAT.alu, Galvanized: MAT.galv,
    // the lamp's channel is satin, not the hall's bare aluminium: that mirrors the rail light right above it white
    'Lamp body': std('Strip lamp body', 0x9a9fa5, .6, .25), 'Lamp diffuser': glow('Strip lamp diffuser (glow only)', '#eef3ff', 1.3),
    // 'fiber' in these two names is what lets tools/flow-audit.mjs count the duct as a conduit; the risers pass through
    // real bays in it all the same. The hall is lit from above only, and the duct is seen mostly from below: a quarter
    // of its yellow is its own, so its underside reads as shaded yellow sheet and not as a black slab (lit, the two add
    // up to the plan's #b5911f, a step duller than the fiber's jacket).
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
  };
}

// One instanced mesh per material of a part. The meshes keep their index and, where the material has a map, their UVs
// (a builder would drop both); every geometry carries the provenance tag the coverage check reads.
// `offPlan` leaves a part out of the stage's flight planner and of the flights gate (both skip `userData.printed`, the
// printed decals' flag). It is for the hung pieces a camera cannot be seen to fly through: the wires and rods (3 to
// 5 mm), the strut at the roof steel, and the basket runs, which step aside for a camera at their height (rule 3
// below). With them in the planner's map they filled the band between the rack roofs and the busways over every row,
// and three flights that had a clear path lost it (12/23/2026, research/hall-aisle/MERGE.md).
function instances(name, matrices, M, { cast = false, receive = true, steps, offPlan = false } = {}) {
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
    if (steps) matrices.forEach((mx, i) => { if (mx.tags) steps.add(mx.tags, m, i, mx); });
    m.castShadow = cast; m.receiveShadow = receive; m.name = `${name} ${o.material.name}`;
    if (offPlan) m.userData.printed = true;
    group.add(m);
  });
  return group;
}
const _q = new THREE.Quaternion(), HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const scaled = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
const rod = (x, y0, z, y1, r) => scaled(x, y0, z, r, y1 - y0, r);                       // KIT_ROD: a unit prism from y 0 to 1
const tag = (matrix, ...tags) => Object.assign(matrix, { tags });

// Pieces that can step aside, by tag ('aisle:4', 'row:5', 'lamp:2:3'). A piece away is drawn a millionth of its size at
// its own place, so its mesh keeps its bounds and its draw call; one named by two tags comes back when both let go.
function stepper() {
  const byTag = new Map(), away = new THREE.Matrix4(), at = new THREE.Vector3();
  const apply = e => {
    if (e.home) { e.mesh.setMatrixAt(e.i, e.off ? away.makeScale(1e-6, 1e-6, 1e-6).setPosition(at.setFromMatrixPosition(e.home)) : e.home); e.mesh.instanceMatrix.needsUpdate = true; }
    else e.mesh.visible = !e.off;
  };
  return {
    add(tags, mesh, i, home) { const e = { mesh, i, home, off: 0 }; for (const t of tags) { if (!byTag.has(t)) byTag.set(t, { away: false, list: [] }); byTag.get(t).list.push(e); } },
    set(name, away) { const t = byTag.get(name); if (!t || t.away === away) return; t.away = away; for (const e of t.list) { e.off += away ? 1 : -1; apply(e); } },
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
  const { scene, far, near, viewWatch, quality, plan, aisles, rowZs, facing, rowX0, rowX1, RW, perGroup, RDZ, rackMx, cduMx, leafX, FLOOR, model, air, standing } = ctx;
  const phone = !!quality.mobile, h100 = model.accel.id === 'h100', M = materials(), steps = stepper();
  const put = (group, name, matrices, options) => { if (matrices.length) group.add(instances(name, matrices, M, { steps, ...options })); };
  const rods = [], bars = [], hungAt = [], aisleTag = a => `aisle:${a.n}`, rowTag = r => `row:${r}`, hungTag = r => `hung:${r}`;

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
  if (!phone) {
    // Two wires a lamp, each to the first thing above it. Over aisles 2 and 3 that is the old light rail (hall.js:
    // 3.25 m lengths every 3.6 m from rowX0 + .3, housing underside 6.495 m): a wire under a length of it ends in the
    // housing; one that falls in the gap between two lengths ends on the feed strip that runs along their tops
    // (underside 6.6075 m); one past the rail's ends runs on to the crossbeam that carries it (underside 7.09 m). The
    // outer aisles have no rail, so their lamps hang from a strut of the kit's own, its top against the roof girders'
    // bottom flange (6.6 m).
    const segs = []; for (let x = rowX0 + .3; x < rowX1; x += 3.6) segs.push([x, x + Math.min(3.25, rowX1 - x)]);
    const railTop = v => (segs.some(([a, b]) => v >= a && v <= b) ? 6.5 : v > rowX0 && v < rowX1 ? 6.612 : 7.095);
    for (const a of aisles) {
      const xs = fittingXs(rowX0, rowX1), railed = RAIL_ZS.some(z => Math.abs(z - a.z) < .05), strutTop = F.wireTop;
      xs.forEach((f, k) => { for (const s of [-1, 1]) {
        const v = clearX(f.x + s * .85, [a.z], railed ? 7.1 : strutTop, .003, u => Math.abs(u - f.x) < F.length / 2 - .1);   // stays on its lamp
        if (v !== null) rods.push(tag(rod(v, F.y + F.width - .004, a.z, railed ? railTop(v) : strutTop - .02, .003), aisleTag(a), `lamp:${a.n}:${k}`));
      } });
      if (!railed) bars.push(tag(scaled((xs[0].x + xs.at(-1).x) / 2, strutTop - .0205, a.z, xs.at(-1).x - xs[0].x + F.length + .3, .041, .041), aisleTag(a)));
    }
  }

  // ---------- yellow fiber duct (the racks that take their fiber at the front) ----------
  const R = plan.raceway, duct = { A: [], B: [], plain: [], joint: [], outlet: [], bracket: [] };
  const riserInBay = !h100 && (() => { const z = .70 + RDZ - R.off; return z > DRAWN.notch[0] && z < DRAWN.notch[1]; })();
  if (!h100 && Math.abs(RW - DRAWN.rackPitch) < 1e-6 && riserInBay) rowZs.forEach((z, r) => {
    const f = facing[r], dz = frontZ(rowZs, facing, r, R.off), ry = f > 0 ? 0 : Math.PI;
    const racks = rackMx.filter(k => k.z === z).sort((p, q) => p.x - q.x); if (!racks.length) return;
    const start = racks[0].x - RW / 2 - .12, end = Math.min(racks.at(-1).x + RW / 2 + .12, leafX - .34), risers = racks.map(k => riserOf(k, RDZ));
    // DUCT_PLAIN runs from x 0 to 1 with its rack side at -z: a row turned half a circle draws it from its far end
    const mine = m => tag(m, rowTag(r));
    const span = (x0, x1) => { if (x1 - x0 > 1e-3) duct.plain.push(mine(f > 0 ? scaled(x0, R.y, dz, x1 - x0, 1, 1) : new THREE.Matrix4().compose(new THREE.Vector3(x1, R.y, dz), HALF_TURN, new THREE.Vector3(x1 - x0, 1, 1)))); };
    span(start, racks[0].x - RW / 2);
    racks.forEach((k, i) => {
      (f > 0 ? duct.A : duct.B).push(mine(mtx(k.x, R.y, dz, ry)));
      span(k.x + RW / 2, i + 1 < racks.length ? racks[i + 1].x - RW / 2 : end);
      duct.outlet.push(mine(mtx(risers[i].x, R.y, risers[i].z, ry)));
      const g = i % perGroup;                                    // a bracket off every second roof, and off each group's last
      if (g === perGroup - 1 || (g % 2 === 0 && g < perGroup - 2)) duct.bracket.push(mine(mtx(k.x, R.y, dz, ry)));
    });
    // a coupler every length of duct, moved off any riser's bay it would land on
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

  // ---------- near views only ----------
  function addNear() {
    put(near, 'DUCT_OUTLET', duct.outlet);

    // wire baskets: one run over each row's side of its aisle, hung on trapezes whose rods rise to the roof steel
    const B = plan.basket, baskets = [], trapezes = [];
    rowZs.forEach((_, r) => {
      const z = frontZ(rowZs, facing, r, B.off), run = { name: hungTag(r), x0: rowX0 - B.lead, x1: rowX0 - B.lead, y: B.y, z };
      for (let x = rowX0 - B.lead; x < rowX1 - B.piece / 2; x += B.piece) {
        const cx = x + B.piece / 2; baskets.push(tag(mtx(cx, B.y, z), rowTag(r), hungTag(r))); run.x1 = x + B.piece;
        for (const dx of [-.75, .75]) {
          const tx = clearX(cx + dx, [z - .2, z + .2], F.wireTop); if (tx === null) continue;
          trapezes.push(tag(mtx(tx, B.y, z), rowTag(r), hungTag(r))); for (const s of [-1, 1]) rods.push(tag(rod(tx, B.y - .05, z + s * .2, F.wireTop, .005), rowTag(r), hungTag(r)));
        }
      }
      hungAt.push(run);
    });
    for (const [part, at] of [['BASKET', baskets], ['BASKET_BUNDLES', baskets], ['BASKET_TRAPEZE', trapezes]]) put(near, part, at, { offPlan: true });

    // aisle signs: a blade across the aisle on two wires, lettered on both faces
    const G = plan.sign, signs = [];
    for (const a of aisles) {
      const placements = [];
      for (const x0 of signXs(rowX0, rowX1)) {
        const x = clearX(x0, [a.z - .38, a.z + .38], F.wireTop, .003); if (x === null) continue;
        signs.push(tag(mtx(x, G.y, a.z), aisleTag(a)));
        for (const s of [-1, 1]) { rods.push(tag(rod(x, G.y + .16, a.z + s * .38, F.wireTop, .003), aisleTag(a))); placements.push({ p: [x + s * G.thick / 2, G.y, a.z], n: [s, 0, 0] }); }
      }
      const lettering = printDecals(near, { texture: signTexture(signText(a)), size: [G.width - .04, (G.width - .04) * 320 / 1024], placements, lift: .0008, name: `Aisle sign lettering ${a.n}`, material: { roughness: .6, emissive: 0xe5e6e7, emissiveIntensity: .22 } });
      if (lettering) steps.add([aisleTag(a)], lettering);
    }
    put(near, 'AISLE_SIGN', signs);

    // a cart and a ladder in the second aisle: the cart beside the technician at the rack front, clear of the walker's
    // line down the middle; the ladder at a coolant unit across the aisle, under its valves
    const a2 = aisles.find(a => a.n === 2), tech = standing.find(s => s[0] === 'HALL_RACK');
    if (a2 && tech) {
      const side = Math.sign(tech[2] - a2.z) || 1;
      put(near, 'AISLE_CART', [mtx(tech[1] + 1.25, FLOOR, a2.z + side * .85, side > 0 ? 0 : Math.PI)], { cast: true });
      const row = a2.rows.find(r => Math.sign(rowZs[r] - a2.z) === -side), units = cduMx.filter(c => c.z === rowZs[row]);
      if (units.length) {
        const u = units.reduce((p, q) => (Math.abs(q.x - (tech[1] + 6.8)) < Math.abs(p.x - (tech[1] + 6.8)) ? q : p));
        put(near, 'AISLE_LADDER', [mtx(u.x - .06, FLOOR, u.z + u.f * .93, side > 0 ? -1.64 : -1.5)], { cast: true });
      }
    }

    put(near, 'KIT_ROD', rods, { offPlan: true }); put(near, 'KIT_BAR', bars, { offPlan: true });
  }

  // ---------- stepping aside ----------
  // 1. The hall's floating labels. Its data layer stands stage numbers and replica names along the front row's roof edge,
  //    2.6 to 3.4 m up, and that layer's part views and the opening view look at them across the last aisle: its lamps
  //    lie on those sight lines, and the front row's duct and basket stand in front of the labels from the floor. While
  //    a label shows, the kit of its aisle and of its row is not drawn (the whole run, not a gap in it). Found by looking
  //    for drawn text sprites, so it follows the labels if hall.js moves them.
  // 2. A lamp within a meter of the camera. It would lie across the frame as a slab: the rack uplinks' part view stands
  //    0.67 m from one, at its height. A lamp hangs alone, so one missing leaves no cut end.
  // 3. A row's basket run, with its cords, trapezes and rods, under a camera that hovers within 2.2 m of it at the
  //    baskets' height or above (no one's eye level: the part views that look down on a row's roofs from beside it, the
  //    rack uplinks' among them, which looked through a basket at the roofs it is about). The whole run goes, as a
  //    cutaway does; from the floor nothing changes.
  function stepAside() {
    const aside = new Map(), at = new THREE.Vector3();
    scene.traverse(o => {
      if (!o.isSprite || o.material.blending !== THREE.NormalBlending || !o.material.map?.isCanvasTexture) return;
      o.getWorldPosition(at); if (at.y < 2.2 || at.y > 4.2) return;
      const chain = []; for (let q = o; q && q !== scene; q = q.parent) chain.push(q);
      const names = [...aisles.filter(a => Math.abs(at.z - a.z) < 1.9).map(aisleTag), ...rowZs.map((_, r) => r).filter(r => Math.abs(at.z - frontZ(rowZs, facing, r, .6)) < .9).map(rowTag)];
      for (const n of names) { if (!aside.has(n)) aside.set(n, []); aside.get(n).push(chain); }
    });
    viewWatch.push(v => {
      for (const [name, chains] of aside) steps.set(name, chains.some(c => c.every(o => o.visible)));
      for (const l of lampAt) {
        const dx = Math.max(l.x0 - v.p.x, 0, v.p.x - l.x1), d2 = dx * dx + (v.p.y - l.y) ** 2 + (v.p.z - l.z) ** 2;
        if (d2 < 1) steps.set(l.name, true); else if (d2 > 1.44) steps.set(l.name, false);
      }
      for (const h of hungAt) {
        const d = Math.hypot(Math.max(h.x0 - v.p.x, 0, v.p.x - h.x1), v.p.z - h.z), up = v.p.y - h.y;
        if (up > -.15 && d < 2.2) steps.set(h.name, true); else if (up < -.35 || d > 2.6) steps.set(h.name, false);
      }
    });
  }
}
