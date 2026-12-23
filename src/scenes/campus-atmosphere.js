import { THREE, canvasTex, mtx } from '../kit.js';

// Scenic context and approximate light spill, not a lighting or civil-engineering model.
// The light pools are one instanced draw rather than a light for every fixture.
// From the air a pool is a warm glow added to the picture, as it has always been. Near the ground that glow painted
// one flat warm tone over whatever lay under it: grass in a pool turned to straw with no green left, and a dark road
// to wet sand. A lamp does not add a colour to the ground, it lights the ground's own colour. So for a camera near
// the ground (desktop) most of the glow gives way to a second drawing of the same pools that multiplies what is
// under them: lit grass stays green and keeps its dark roots, lit asphalt stays asphalt.
// Near the ground the pools' tint is also a third cooler (12/23/2026): the paint is a deep amber, right for a glow
// seen from the air, and at a pace from the pole it turned grey asphalt orange. Above `cool[1]` nothing is changed.
// The lit strips under the car park canopies and the arrival portal had no pool. They light the cars and posts beside
// them now (campus-lamplight.js), so the paving under them is lit too: one more drawing, near the ground only, of a
// long pool under each strip. It is not there from the air, on a phone, or below the two best render tiers.
// A pool was one flat sheet 32 cm over the ground, to clear the kerbs. Near the ground everything that stands in it was
// lit up to that height and no further: a bright sock on every pole, a stripe along every plinth. Once the ground has
// been read (campus-grounding.js), the pools are cut to it and lie on the ground itself; the flat sheets stay for the
// grass blades alone, which reach up through the ground's own level (they mark their pixels in the stencil).
export const LIGHT_POOLS = {
  opacity: 0.4,              // the glow from the air (and on a phone, at every height)
  air: [15, 70],             // camera heights (m): below the first the pools light the ground, above the second they glow
  glowNearGround: 0,         // the share of the glow kept near the ground (0.22 until 12/23/2026: it laid an amber film over dark
                             // asphalt, and over the bottom 30 cm of whatever stood in a pool)
  gain: [3.6, 3.5, 3.1],     // times the pool picture's own warm colour and strength: about 3 times the light at the
                             // middle of a pool, red more than blue
  cool: [15, 40],            // camera heights (m): the cooler tint below the first, the pools as they were from the second up
  gainCool: [6.9, 7.1, 8.0],      // below cool[0]: a third less amber, and stronger, for the glow that is not there any more (with the
                             // gain left at 3.7 the pools were half as bright as they had been, and hardly showed on asphalt)
  pale: 0.12,                // a surface this light (road paint 0.67, a kerb 0.26) takes this much less of it: white stall lines
                             // under a strip went past what the bloom starts at, a pixel here and there, and showed as sparks
  strip: { across: 18, past: 6, ground: 0.32, share: 0.4 },   // a strip's pool: its width, how far it runs past each end, its height (m), its strength beside a lamp's
  // Under a canopy the ground is in the canopy's own shadow, eight times darker than the aisle beside it, and a pool that
  // multiplies what is there left it black under a row of bright lights. So the strips also throw a soft light of their
  // own there: its width (m), its colour and strength on a white surface, and the least and most of it a surface takes by
  // how light its own paint is (asphalt 0.02, a kerb 0.26). White road paint takes none, being bright enough, nor does grass
  // (its blades could not take it with the ground under them). Below the two best tiers, from the air and on a phone it is not there.
  fill: { across: 36, color: [0.72, 0.65, 0.56], floor: 0.045, most: 0.4 },
};
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the lawns' and mounds' faces that look up, as built: [ax, ay, az, bx, by, bz, cx, cy, cz] each
function lawnFaces(scene) {
  const out = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.material?.userData?.campusGround?.kind !== 'lawn') return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
      const [a, b, c] = v, up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      if (up > 0.02 && !(Math.abs(a.y - b.y) <= 2e-3 && Math.abs(a.y - c.y) <= 2e-3)) out.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z]);   // the flat ones are among the ground's own surfaces
    }
  });
  return out;
}
// `strips`: lit strips as campus-lamplight.js reads them ({ a, run }, and `wide`, its pool's
// width beside a car park strip's); `near`: () => 0..1, how much of the lamp light
// the camera gets where it stands (0 from the air). Both left out, the pools are the lamps' alone.
export function campusLightPools(scene, fixtures, { mobile = false, strips = [], near = null } = {}) {
  const P = LIGHT_POOLS;
  const tex = canvasTex(128, 128, (g, w, h) => {
    const fade = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    fade.addColorStop(0, 'rgba(255,230,182,0.55)');
    fade.addColorStop(0.3, 'rgba(255,209,145,0.24)');
    fade.addColorStop(1, 'rgba(255,193,116,0)');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: P.opacity });
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, mat, fixtures.length);
  mesh.name = 'Approximate warm spill from site fixtures';
  const o = new THREE.Object3D();
  fixtures.forEach(({ p, spill = 28, ground = 0.32 }, i) => {
    o.position.set(p[0], ground, p[2]); o.scale.set(spill, 1, spill);
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  });
  scene.add(mesh);
  if (mobile) return { mesh, lit: null, strips: null };
  // the same pools, lighting what is under them: the picture times (1 + pool)
  const lighting = () => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const gain = lighting();
  gain.color.setRGB(...P.gain);
  const lit = new THREE.InstancedMesh(geo, gain, fixtures.length);
  lit.instanceMatrix = mesh.instanceMatrix;
  lit.name = 'Warm light on the ground under site fixtures';
  // in a holder, so the stage's depth passes (which hide and show the meshes themselves) never undo the choice below
  const holder = new THREE.Group(); holder.name = 'Site fixture light near the ground'; holder.add(lit); holder.visible = false;
  scene.add(holder);
  // A strip's pool: the round pool's own picture, its middle column drawn out along the strip and half a pool at each end.
  let bars = null, barHolder = null;
  if (strips.length && near) {
    const S = P.strip, at = [], uv = [], index = [];
    for (const { a, run, wide = 1 } of strips) {
      const len = Math.hypot(run[0], run[2]) || 1, ux = run[0] / len, uz = run[2] / len, n = at.length / 3, half = S.across * wide / 2;
      [[-S.past, 0], [0, .5], [len, .5], [len + S.past, 1]].forEach(([s, u]) => { for (const side of [-1, 1]) { at.push(a[0] + ux * s - uz * side * half, S.ground, a[2] + uz * s + ux * side * half); uv.push(u, (side + 1) / 2); } });
      for (let k = 0; k < 3; k++) { const q = n + k * 2; index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    bars = new THREE.Mesh(g, lighting()); bars.material.side = THREE.DoubleSide;
    bars.name = 'Warm light on the ground under lit strips'; bars.userData.printed = true;
    barHolder = new THREE.Group(); barHolder.name = 'Lit strip light near the ground'; barHolder.add(bars); barHolder.visible = false;
    scene.add(barHolder);
  }
  // the pools laid on the ground as built: one mesh for the lamps', one for the strips'
  let laid = null;
  const BLADES = 1;          // the stencil bit a blade's pixel carries (campus-ground.js)
  // A generator, a pool at a time: campus-grounding.js runs it with its own ground and piece writer, a little a frame.
  function* lay(ground, Pieces) {
    const onGround = (name, holdIn) => {
      const m = lighting(); Object.assign(m, { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilFuncMask: BLADES, stencilWriteMask: 0 });
      const piece = new THREE.Mesh(new THREE.BufferGeometry(), m); piece.name = name; piece.userData.printed = true; piece.visible = false; holdIn.add(piece); return piece;
    };
    const finish = (piece, W) => {
      const uv = []; for (let i = 0; i < W.count; i++) uv.push(W.at[i * 2] * W.shape[i * 4] + W.shape[i * 4 + 1], W.at[i * 2 + 1] * W.shape[i * 4 + 2] + W.shape[i * 4 + 3]);
      const g = piece.geometry, tone = []; for (let i = 0; i < W.count; i++) { const k = W.dims[i * 4]; tone.push(k, k, k); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(W.position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); g.setIndex(W.index);
    };
    const LIFT = 0.004, TOP = 0.47, all = [1, 0, 0, 0], share = s => [P.pale / (P.pale + s.pale), 0, 0, 0], lawns = lawnFaces(scene); yield;
    const put = (W, x, z, dir, poly, map) => { W.lay(x, z, dir, poly, ground, TOP, LIFT, map, share); W.laySlopes(x, z, dir, poly, lawns, LIFT, map, all); };
    const L = new Pieces(), B = new Pieces(), C = new Pieces(), own = s => [s.green || s.pale > .5 ? 0 : Math.min(P.fill.most, P.fill.floor + s.pale), 0, 0, 0];
    for (const { p, spill = 28 } of fixtures) { const h = spill / 2; put(L, p[0], p[2], [1, 0], [-h, -h, h, -h, h, h, -h, h], [1 / spill, .5, 1 / spill, .5]); yield; }
    if (bars) for (const { a, run, wide = 1 } of strips) {
      const S = P.strip, len = Math.hypot(run[0], run[2]) || 1, d = [run[0] / len, run[2] / len], across = S.across * wide, h = across / 2;   // u across, v along
      for (const [v0, v1, k, o] of [[-S.past, 0, .5 / S.past, .5], [0, len, 0, .5], [len, len + S.past, .5 / S.past, .5 - len * .5 / S.past]]) { put(B, a[0], a[2], d, [-h, v0, h, v0, h, v1, -h, v1], [1 / across, .5, k, o]); yield;
        const w = P.fill.across * wide / 2, map = [.5 / w, .5, k, o], poly = [-w, v0, w, v0, w, v1, -w, v1];
        C.lay(a[0], a[2], d, poly, ground, TOP, LIFT, map, own); yield; }
    }
    const lamps = onGround('Warm light on the ground as built, lamps', holder), long = bars && onGround('Warm light on the ground as built, lit strips', barHolder);
    finish(lamps, L); if (long) finish(long, B);
    let fill = null;
    if (long) {
      fill = onGround('Soft light on the ground under lit strips', barHolder); finish(fill, C);
      const even = canvasTex(64, 64, (g, w, h) => { const f = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); for (const [at, k] of [[0, 1], [.25, .82], [.5, .46], [.75, .14], [1, 0]]) f.addColorStop(at, `rgba(255,255,255,${k})`); g.fillStyle = f; g.fillRect(0, 0, w, h); });
      even.wrapS = even.wrapT = THREE.ClampToEdgeWrapping;
      Object.assign(fill.material, { map: even, premultipliedAlpha: false, blending: THREE.AdditiveBlending }); fill.material.color.setRGB(...P.fill.color);
    }
    for (const m of [gain, bars?.material]) if (m) Object.assign(m, { stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: BLADES, stencilFuncMask: BLADES, stencilWriteMask: 0 });
    laid = { lamps, long, fill, triangles: (L.index.length + B.index.length + C.index.length) / 3 };
  }
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    const air = smooth(camera.position.y, P.air[0], P.air[1]), warm = smooth(camera.position.y, P.cool[0], P.cool[1]);
    mat.opacity = P.opacity * (P.glowNearGround + (1 - P.glowNearGround) * air);
    gain.opacity = 1 - air;
    gain.color.setRGB(P.gainCool[0] + (P.gain[0] - P.gainCool[0]) * warm, P.gainCool[1] + (P.gain[1] - P.gainCool[1]) * warm, P.gainCool[2] + (P.gain[2] - P.gainCool[2]) * warm);
    holder.visible = air < 1;      // from the next frame: nothing is drawn for it from the air
    if (bars) { const k = near(); bars.material.opacity = k * P.strip.share; bars.material.color.copy(gain.color); barHolder.visible = k > 0; }
    if (laid) {              // only into a picture that keeps a stencil: without one the flat sheets light everything, as before
      const target = renderer?.getRenderTarget?.(), stencil = !!(target ? target.stencilBuffer : renderer?.getContextAttributes?.()?.stencil);
      for (const [piece, flat] of [[laid.lamps, gain], [laid.long, bars?.material]]) if (piece) { piece.visible = stencil; piece.material.opacity = flat.opacity; piece.material.color.copy(flat.color); }
      if (laid.fill) { laid.fill.visible = stencil; laid.fill.material.opacity = near(); }
    }
  };
  return { mesh, lit, strips: bars, lay, get laid() { return laid; } };
}

// The key light's place (campus.js sets the shadow-casting "sun" there). The sky's glow and the ridges' warm side
// take their side from it, so the picture has one source for its light.
export const CAMPUS_KEY_LIGHT = [-850, 800, 550];
const towardLight = (x, z, sun = CAMPUS_KEY_LIGHT) => { const l = Math.hypot(x, z) * Math.hypot(sun[0], sun[2]) || 1; return .5 + .5 * (x * sun[0] + z * sun[2]) / l; };

// Smooth repeatable noise round a ring: gradient noise (no flat spots at the lattice points) over a whole number of
// cycles, so an outline closes on itself with no seam. u runs 0..1 round the ring; the value is about -1..1.
function ringNoise(seed) {
  let s = seed; const g = Array.from({ length: 512 }, () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1);
  const slope = (i, cycles, k) => g[(((i % cycles) + cycles) % cycles * 31 + k * 97) & 511];
  return (u, cycles, k = 0) => {
    const x = u * cycles, i = Math.floor(x), f = x - i, w = f * f * f * (f * (f * 6 - 15) + 10);
    return 2 * ((1 - w) * slope(i, cycles, k) * f + w * slope(i + 1, cycles, k) * (f - 1));
  };
}
const clamp01 = v => Math.min(1, Math.max(0, v));

// Three ridge lines and a tree line at the foot of the nearest, as one unlit mesh and one draw. It is a painted
// backdrop, like the sky: at three to four kilometers at dusk a hillside shows as a flat tone, so the tones are set
// here by distance (each ridge lighter and bluer than the one in front, and paler toward its foot, where the valley
// haze lies) and no light, shadow or fog pass touches them. The scene's fog color is the campus's dark blue; a ridge
// faded by it would come out darker with distance, the wrong way round.
//
// Limits this keeps (campusHorizonPlan is what the tests read):
//   - the whole of it stands between the old ring's inner foot (radius - 550, 2,950 m on the default campus) and
//     its outer edge (radius + 700): no relief inside 2 km, where the far trees, the towers and the public road
//     stand at y 0, and clear of the transmission corridor, whose last tower is at 2,740 m;
//   - it is lower than 2 percent of its width, as the old ring was, so the stage still counts it with the
//     surroundings and leaves it out of the camera's clearance map (stage.js, "the surroundings");
//   - on a bigger campus the ring is farther out (reach + 1800) and the ridges stand in the same band round it;
//     their heights grow with the ring (k), so they keep their size on screen and the same share of its width.
export function campusHorizonPlan({ reach = 0, mobile = false } = {}) {
  const radius = Math.max(3500, reach + 1800), k = (radius + 700) / 4200, cut = mobile ? 2 : 1;
  return {
    radius, k, inner: radius - 550, outer: radius + 700,
    // foot, crest and back radii as offsets from the ring radius (meters); crest heights low..high (meters x k)
    ridges: [
      { seed: 9173, segments: 1200 / cut, foot: -540, crest: -270, wander: 40, back: -80, low: 24, high: 76,
        octaves: [[5, 1], [9, .62], [17, .45], [31, .34], [59, .27], [113, .2], [223, .13]], body: 0x18262f, haze: .30, footHaze: .3 },
      { seed: 5381, segments: 800 / cut, foot: -170, crest: 140, wander: 50, back: 350, low: 46, high: 112,
        octaves: [[4, 1], [7, .6], [13, .45], [29, .3], [53, .21], [101, .14], [199, .08]], body: 0x2a3a52, haze: .52, footHaze: .75 },
      { seed: 2203, segments: 600 / cut, foot: 260, crest: 560, wander: 50, back: 700, low: 78, high: 150,
        octaves: [[3, 1], [5, .7], [11, .48], [23, .3], [47, .19], [89, .11]], body: 0x44506e, haze: .7, footHaze: 1 },
    ],
    trees: { seed: 6701, segments: 2000 / cut, foot: -550, depth: 45, low: 6, high: 22, canopy: !mobile },
    // the transmission line leaves west along z = -150 (campus.js, towerZ): the tree line is cut where it passes
    corridor: { x: -1, z: -150 / (radius - 550), half: 70 },
  };
}
export function campusHorizon(scene, { reach, mobile = false, sun = CAMPUS_KEY_LIGHT, sky = null, ground = 4500 }) {
  const plan = campusHorizonPlan({ reach, mobile }), { radius, k } = plan;
  const vertices = [], colors = [], indices = [];
  const hazeCool = new THREE.Color(0x66688a), hazeWarm = new THREE.Color(0x957a80), c = new THREE.Color(), hz = new THREE.Color();
  const put = (a, r, y, col) => { vertices.push(Math.cos(a) * r, y, Math.sin(a) * r); colors.push(col.r, col.g, col.b); };
  const strip = (first, rows, segments) => {
    for (let i = 0; i < segments; i++) for (let row = 0; row < rows - 1; row++) {
      const n = first + i * rows + row; indices.push(n, n + rows, n + 1, n + 1, n + rows, n + rows + 1);
    }
  };
  const fbm = (noise, u, octaves) => { let v = 0, w = 0; for (const [cycles, amp] of octaves) { v += amp * noise(u, cycles, cycles); w += amp; } return v / w; };
  const crests = [];
  for (const R of plan.ridges) {
    const noise = ringNoise(R.seed), first = vertices.length / 3, body = new THREE.Color(R.body);
    const height = u => {
      // rolling ground with a few distinct hills: the broad octaves set where it is high, the fine ones roughen it
      const t = clamp01(.5 + 1.4 * fbm(noise, u, R.octaves));
      return (R.low + (R.high - R.low) * t * t * (3 - 2 * t)) * k;
    };
    crests.push({ R, height });
    for (let i = 0; i <= R.segments; i++) {
      const u = i / R.segments, a = u * Math.PI * 2, y = height(u);
      const crest = radius + R.crest + R.wander * noise(u, 6, 3);
      // the side toward the key light sits in warmer haze; woods and fields make the tone a little uneven
      hz.copy(hazeCool).lerp(hazeWarm, towardLight(Math.cos(a), Math.sin(a), sun) ** 2);
      const patch = 1 + .1 * noise(u, 37, 5);
      put(a, radius + R.foot, -2, c.copy(body).lerp(hz, R.footHaze));
      put(a, crest, y, c.copy(body).multiplyScalar(patch).lerp(hz, R.haze * .35));
      put(a, radius + R.back, -2, c.copy(body).multiplyScalar(.8).lerp(hz, R.haze * .5));
    }
    strip(first, 3, R.segments);
  }
  // The tree line: a dark band of woodland along the foot of the nearest ridge, taller and lower, with open
  // stretches of field between the woods and a gap for the transmission corridor.
  {
    const T = plan.trees, noise = ringNoise(T.seed), first = vertices.length / 3, rows = T.canopy ? 3 : 2;
    const dark = new THREE.Color(0x15262b), crown = new THREE.Color(0x1f3537), into = new THREE.Color(plan.ridges[0].body);
    const foot = radius + T.foot, corridor = Math.atan2(plan.corridor.z, plan.corridor.x), gap = plan.corridor.half / foot;
    const slope = u => crests[0].height(u) * T.depth / (plan.ridges[0].crest - plan.ridges[0].foot);   // the hillside's height behind the wood
    for (let i = 0; i <= T.segments; i++) {
      const u = i / T.segments, a = u * Math.PI * 2;
      let away = Math.abs(a - (corridor < 0 ? corridor + Math.PI * 2 : corridor)); away = Math.min(away, Math.PI * 2 - away);
      const woods = THREE.MathUtils.smoothstep(noise(u, 23, 1) + .6 * noise(u, 53, 2), -.12, .3) * THREE.MathUtils.smoothstep(away, gap, gap * 2.2);
      // between the woods the band goes under the ground (y -2), never flat on it: a face lying at y 0 would fight the ground plane for the same pixels
      const y = woods * (T.low + (T.high - T.low) * clamp01(.5 + .8 * noise(u, 61, 3) + .6 * noise(u, 139, 4) + .4 * noise(u, 331, 5)) + 3 * noise(u, T.segments / 4, 6) + 2 * noise(u, T.segments / 2, 7)) - 2 * (1 - woods);
      put(a, foot, -2, dark);
      put(a, foot + 4, Math.max(-2, y), crown);
      if (T.canopy) put(a, foot + T.depth, Math.max(-2, Math.min(y, slope(u) + 1)), c.copy(crown).lerp(into, .7));
    }
    strip(first, rows, T.segments);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const hills = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  hills.name = 'Illustrative distant ridgeline'; hills.userData.horizon = plan; scene.add(hills);
  // Past the last ridge the ground runs on to its square edge (campus.js: 9 km across, half of it is `ground`). A
  // camera high enough to see over the ridges saw that far corner, fogged dark, as a sliver or a wedge standing on
  // the pale hills: the phone's opening view is one. A sheet in the sky's own paint lies over it, so beyond the
  // last ridge the land is lost in the same haze the sky has below the horizon. Painted by view direction, it looks
  // the same whatever its shape, so the shape is chosen for the depth test alone: it starts 20 m up, inside the last
  // ridge's back slope, and rises 3 m in 100 outward. That keeps it well clear of the ground under it at any
  // distance with no polygon offset (an offset pulled the sheet through the ridges in front of it when it was seen
  // edge on), and below the sight line over the lowest crest from anywhere on the campus. It stays inside the
  // ground's square (a wider thing would change what the stage counts as the level's width) and is marked as a
  // decal, so the camera's clearance map leaves it out as it does the ground.
  if (sky?.userData.paint) {
    const far = plan.ridges[plan.ridges.length - 1], r0 = radius + far.crest + far.wander + 30, N = 96, at = [], faces = [];
    let cover = 0;
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), r1 = Math.max(r0, ground / Math.max(Math.abs(x), Math.abs(z)));
      at.push(x * r0, 20, z * r0, x * r1, 20 + .03 * (r1 - r0), z * r1); cover = Math.max(cover, r1 - r0);
      if (i < N) faces.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    if (cover > 1) {
      const sheet = new THREE.BufferGeometry();
      sheet.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); sheet.setIndex(faces);
      const veil = new THREE.Mesh(sheet, sky.userData.paint());
      veil.name = 'Far ground lost in haze'; veil.userData.printed = true; scene.add(veil); hills.userData.veil = veil;
    }
  }
  return hills;
}

// One small tile of soft noise for the sky's cloud: four octaves of smooth value noise that wrap at the edges, made
// here from a fixed seed (no downloaded texture). The shader reads it twice at most, so a phone's sky costs two
// texture reads a pixel and no noise arithmetic.
let _skyNoise;
function skyNoise() {
  if (_skyNoise) return _skyNoise;
  const N = 128, data = new Uint8Array(N * N), v = new Float32Array(N * N);
  let s = 4409; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [cells, amp] of [[4, 1], [8, .5], [16, .25], [32, .125]]) {
    const lattice = Float32Array.from({ length: cells * cells }, rnd), at = (x, y) => lattice[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy, wx = tx * tx * (3 - 2 * tx), wy = ty * ty * (3 - 2 * ty);
      const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * wx, bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * wx;
      v[y * N + x] += amp * (top + (bottom - top) * wy);
    }
  }
  let lo = Infinity, hi = -Infinity; for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  for (let i = 0; i < v.length; i++) data[i] = Math.round(255 * (v[i] - lo) / (hi - lo));
  const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return _skyNoise = tex;
}

// The campus's own sky (kit.js sky() is shared with the other levels and stays a plain gradient). The same three
// blue-hour colors and the same rule for blending them, plus what gives the light a source: a warm glow low on the
// side the key light comes from, the cooler band of the earth's shadow opposite it, thin high cloud catching that
// light, and a few faint stars on the dark side. Painted by view direction, so the horizon stays at eye level from
// any height and the picture does not stretch as the camera moves; below the horizon it is the haze the far ground
// fades into. Every term is well under the campus look's bloom threshold (1.4): the sky does not bloom.
// A phone gets the gradient, the glow and one soft cloud layer: no stars, and one noise read less.
export function campusSkyDome({ top = '#081a3b', mid = '#254675', horizon = '#9b807a', radius = 5000, sun = CAMPUS_KEY_LIGHT, mobile = false, fog = 0x243a55 } = {}) {
  const sunXZ = new THREE.Vector2(sun[0], sun[2]).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    defines: mobile ? { SKY_LITE: 1 } : {},
    uniforms: {
      top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, hor: { value: new THREE.Color(horizon) },
      glow: { value: new THREE.Color('#ff9a5c') }, haze: { value: new THREE.Color(0x66688a) }, land: { value: new THREE.Color(fog) },
      cloudLit: { value: new THREE.Color('#c9988f') }, cloudShade: { value: new THREE.Color('#6a6788') },
      // the glow's wide wash and its core, as shares of the glow color
      sun: { value: sunXZ }, glowK: { value: new THREE.Vector2(.12, .36) },
      time: { value: 0 }, noise: { value: skyNoise() }, domeR: { value: radius },
    },
    // the dome is drawn round the camera wherever its mesh stands, so the camera can never fly out of it
    vertexShader: 'varying vec3 vDir; void main(){ vDir = mat3(modelMatrix) * position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vDir, 1.0); }',
    fragmentShader: `
      uniform vec3 top, mid, hor, glow, haze, land, cloudLit, cloudShade; uniform vec2 sun, glowK; uniform float time, domeR; uniform sampler2D noise;
      varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        // Every term below is kept defined for any direction (no power of a negative, no division by nothing, no
        // angle of a zero vector): one undefined pixel in the sky would spread through the bloom and black the frame.
        vec3 d = normalize(vDir); float h = d.y, up = max(h, 0.0), len2 = max(dot(d.xz, d.xz), 1e-6);
        float toward = clamp(0.5 + 0.5 * dot(d.xz, sun) * inversesqrt(len2), 0.0, 1.0);   // 1 looking at the light's side, 0 away from it
        // The gradient climbs with the camera, as it did on the old dome, which stood on the ground: from the opening
        // view (274 m up) the band above the ridges is already on its way to blue. Left out, that view turns pink.
        float g = up + clamp(cameraPosition.y / domeR, 0.0, 0.3);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, g)); c = mix(c, top, smoothstep(0.18, 0.7, g));
        // the light's side: a faint warm wash and a tighter core, both hugging the horizon (the blue hour stays the
        // sky's main color on every side; a wider or taller glow turned the whole west pink)
        float wide = toward * toward * toward, core = pow(toward, 12.0);
        c += glow * (glowK.x * wide * exp(-up * 12.0) + glowK.y * core * exp(-up * 18.0));
        // the far side: the earth's shadow, a cooler and darker band low down
        float away = (1.0 - toward) * (1.0 - toward);
        c *= mix(vec3(1.0), vec3(0.74, 0.80, 0.97), away * exp(-up * 9.0) * 0.7);
        // thin high cloud, in long bands that lie along the horizon and rise and fall a little: noise read by
        // compass bearing and height. The bearing jumps once round the circle, so the texture is told how fast it
        // really changes there (textureGrad), or that one column of pixels would blur.
        float bearing = atan(d.z, abs(d.x) < 1e-5 ? 1e-5 : d.x);
        float lift = up + 0.012 * sin(bearing * 3.0 + 1.3) + 0.008 * sin(bearing * 7.0 + 0.4);
        vec2 q = vec2(bearing * 0.477465, lift * 7.0);
        vec2 gx = vec2((d.x * dFdx(d.z) - d.z * dFdx(d.x)) / len2 * 0.477465, dFdx(lift) * 7.0), gy = vec2((d.x * dFdy(d.z) - d.z * dFdy(d.x)) / len2 * 0.477465, dFdy(lift) * 7.0);
        float n = textureGrad(noise, q + vec2(time * 0.0003, 0.0), gx, gy).r;
        #ifdef SKY_LITE
          n = 0.5 + (n - 0.5) * 0.66;   // one layer spreads wider than two mixed: pulled in, so a phone's sky is no cloudier
        #else
          n = 0.7 * n + 0.3 * textureGrad(noise, q * vec2(2.333333, 1.9) + vec2(0.37 - time * 0.0005, 0.11), gx * vec2(2.333333, 1.9), gy * vec2(2.333333, 1.9)).r;
        #endif
        float cover = smoothstep(0.58, 0.82, n) * smoothstep(0.012, 0.05, up) * (1.0 - smoothstep(0.22, 0.5, up));
        #ifdef SKY_LITE
          cover *= 0.7;   // a phone held upright shows twice the height of sky: the same bands would lead the picture
        #endif
        vec3 cloud = mix(cloudShade, cloudLit, wide);
        c = mix(c, cloud, cover * (0.2 + 0.05 * wide));
        #ifndef SKY_LITE
          // a few faint stars, high on the dark side; never smaller than a pixel, so they do not flicker in an orbit
          vec2 sp = d.xz / (1.0 + up) * 64.0, cell = floor(sp), f = fract(sp);
          float pick = hash(cell), px = max(fwidth(sp.x), fwidth(sp.y)), r = max(0.03, px * 1.15);
          vec2 at = 0.2 + 0.6 * vec2(hash(cell + 13.7), hash(cell + 71.3));
          float star = step(0.955, pick) * (1.0 - smoothstep(r * 0.35, r, length(f - at))) * (0.25 + 0.75 * hash(cell + 5.1)) * min(1.0, 0.03 / r * 1.6);
          c += vec3(0.78, 0.85, 1.0) * star * 0.42 * smoothstep(0.09, 0.28, up) * away * (1.0 - cover);
        #endif
        // below eye level: haze over the far ground, down to the fogged land's own color
        if (h < 0.0) c = mix(land, mix(c, haze, 0.42 * (1.0 - smoothstep(-0.03, 0.0, h))), smoothstep(-0.11, -0.035, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
  m.name = 'Campus sky'; m.renderOrder = -1; m.frustumCulled = false;
  // the cloud's slow drift (about a pixel a second on a desktop screen, the two layers against each other); the
  // caller leaves it alone under reduced motion, and the sky holds still
  m.userData.drift = t => { mat.uniforms.time.value = t; };
  // The same paint for a surface that should be lost in the sky (campusHorizon lays one over the far ground): the
  // same shader and the same uniform values, read by the direction from the camera to the surface.
  m.userData.paint = () => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false, defines: { ...mat.defines }, uniforms: Object.fromEntries(Object.entries(mat.uniforms)),
    vertexShader: 'varying vec3 vDir; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vDir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: mat.fragmentShader,
  });
  return m;
}

// A continuous, irregular northern tree belt gives the flat site a landscape edge.
// Additional halls expand east, so this belt sits outside their north edge too.
// zEdge and x1 follow the compound as it grows round bigger buildings (campus-layout.js); left out, the old layout's.
export function campusTreeBelt(treeMx, rnd, { extra, perCol, mobile, zEdge: edge, x1 = 600 }) {
  const zEdge = edge ?? (extra ? Math.min(-410, -perCol * 60 - 130) : -410);
  const count = mobile ? 140 : 360;
  for (let i = 0; i < count; i++) {
    const x = -620 + rnd() * (x1 + 620);
    const z = zEdge - rnd() * 90 - 18 * Math.sin(x / 80);
    treeMx.push(mtx(x, 0, z, rnd() * Math.PI * 2, 0.8 + rnd() * 0.85));
  }
}
