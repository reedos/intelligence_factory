// The fibers dressed on the hall's rack fronts: from every scale-out cage the rack level draws on a compute tray, a pale
// boot and a yellow single-mode strand that droops to the cabinet's nearer edge and rises there in a flat ribbon, held
// by a black cable manager, to a passive patch strip beside the rack's label, as the rack level ends its leads in one.
// hall.js draws one riser a rack (rackDrop), past the strip at that edge; the other strip's loom is not drawn. And the
// blue management cord of every compute and switch tray, from its jack to a harness at the right-hand edge.
// They are set dressing on the routes hall.js already draws: they add no route, flow, count or claim.
//
// What agrees with the rack level (hall-rack-fiber-plan.js reads its records): one lead a cage, so four a compute tray
// on GB200 and GB300 and eight on Vera Rubin, each from its cage's own place on the face, in the jacket's yellow; one
// management cord a compute or switch tray (27 a rack) from the jack the rack level cables, in its blue. The rack
// level shows no multimode lead on any compute rack's front, so nothing here is aqua. The DGX H100 rack takes its
// fiber at the rear: nothing on its front.
//
// Drawn by distance, and only for a camera inside the hall (`ctx.near`, desktop only):
//   - the racks nearest the camera, in front of it, with no other row in between (from above the
//     cabinets every row counts), carry the strands themselves while the frame rate affords them: four authored variants of one rack
//     (tools/blender/build-hall-rack-fibers.py), one instanced draw each, up to FIBER_TRIANGLES in all;
//   - every other rack carries a flat image of the same strands, cut out by its alpha and held at the ribbons' front:
//     one instanced draw for all of them. An image has no depth, and most views run along an aisle, so those racks
//     also carry the few flat faces the image cannot show (the file's `<SET>_far`: the sides of each cable manager and
//     its ribbon, the management harness as one blue block): one more instanced draw, from the image's own instances.
// Both are drawn in the view's own pass only: not in the floor's mirror, and not in the passes that redraw the scene
// with one material (ambient occlusion, depth of field), where a 4 mm strand adds nothing. Those passes get one plain
// box where each ribbon stands instead, so the ribbon is not shaded with the occlusion of the face behind it.
import { THREE, mtx } from '../kit.js';
import { gltfLoader } from './gltf-loader.js';
import { stepBack } from './hall-step-back.js';
import { FIBER_SET, FIBER_TRIANGLES, FIBER_DRESS, FIBER_VARIANTS, RACK_FRONT, rackFiberPlan } from './hall-rack-fiber-plan.js';

const FILE_VERSION = 23;                      // bump when build-hall-rack-fibers.py rewrites the files
const FILES = { nvl: 'hall-racks', rubin: 'hall-racks-rubin' };
const EYE_LAMP = 1.09, EYE_BLACK = 0.011;      // at an aisle visitor's height: the jackets this much brighter again, and the managers' black lifted to the dark gray the Unreal aisle's are
const LAMP = 1.22;                            // the strands stand proud of the racks, nearer the lamps: this much brighter than the hall's lights alone leave them (measured against the Unreal aisle's yellow)
const sets = {}, pending = {};

/** Loads the generation's own set, on a desktop only. Never rejects: without its files the hall stands as before. */
export function preloadRackFibers(options) {
  const set = FIBER_SET[options?.model?.accel?.id];
  if (!set || options?.quality?.mobile !== false || sets[set]) return Promise.resolve();
  const base = `${import.meta.env?.BASE_URL || '/'}models/${FILES[set]}`;
  return pending[set] ||= Promise.all([
    gltfLoader().loadAsync(`${base}.glb?v=${FILE_VERSION}`),
    new THREE.TextureLoader().loadAsync(`${base}.png?v=${FILE_VERSION}`).catch(() => null),
  ]).then(([gltf, card]) => {
    gltf.scene.updateMatrixWorld(true);
    const variants = [];
    for (const v of FIBER_VARIANTS) {
      const mesh = gltf.scene.getObjectByName(`${set.toUpperCase()}_${v}`);
      if (!mesh?.isMesh) throw new Error(`Missing rack fibers ${set} ${v}`);
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geometry.userData.blender = { asset: FILES[set], part: mesh.name };
      variants.push({ geometry, triangles: (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3, order: mesh.userData.ifxOrder });
    }
    // The image's color is multiplied by its alpha as it is uploaded, so that the smaller copies of it a far rack is drawn
    // from average only what is painted; the card's shader divides it back (addRackFibers). No color has to be painted
    // round the strands, and a strand keeps its yellow however small it is drawn. The image is uploaded as it is
    // stored (no color space): the browser multiplies the stored values, so the division has to be made on stored
    // values too, and the shader makes them linear after it. Left to the GPU's own decoding, a strand that covers
    // half a pixel came out at under half its brightness, and a thinner one darker still.
    if (card) { card.colorSpace = THREE.NoColorSpace; card.anisotropy = 8; card.premultiplyAlpha = true; }
    // the far racks' sides: a file without them still dresses its racks
    const side = gltf.scene.getObjectByName(`${set.toUpperCase()}_far`); let far = null;
    if (side?.isMesh) { far = side.geometry.clone().applyMatrix4(side.matrixWorld); far.userData.blender = { asset: FILES[set], part: side.name }; }
    const riser = gltf.scene.getObjectByName(`${set.toUpperCase()}_loom`); let loom = null;
    // its own origin at its top, in the outlet's mouth: stepping aside, it draws back into the duct
    if (riser?.isMesh) { loom = riser.geometry.clone().applyMatrix4(riser.matrixWorld).translate(0, -FIBER_DRESS.loom.y[2], 0); loom.userData.blender = { asset: FILES[set], part: riser.name }; }
    sets[set] = { variants, order: variants[0].order || '', card, far, loom };
  }).catch(() => { delete pending[set]; });
}

// Dressing within a hand's width of a front that already counts as solid: the camera's planner, its sight lines and
// the flight and flow checks leave it out (the flag printed decals carry), so walking into the aisle does not rebuild
// the hall's clearance map for 250,000 triangles of strands, and nothing is ray-tested against them.
function dressing(mesh) { mesh.userData.printed = true; mesh.raycast = () => {}; return mesh; }

// A mesh drawn in the view's own pass only: for the floor mirror's camera (under the floor) and for a pass that
// overrides every material, its instance count is zero for the length of that draw.
function viewPassOnly(mesh) {
  let count = 0;
  mesh.onBeforeRender = (_renderer, scene, camera) => { count = mesh.count; if (camera.position.y < 0.2 || scene.overrideMaterial) mesh.count = 0; };
  mesh.onAfterRender = () => { mesh.count = count; };
  mesh.frustumCulled = false;                // its instances change with the camera; the nearest racks are in view by choice
  return mesh;
}

// The dark hollows in a ribbon where the loops join it: beside each group of compute trays the ribbon's strands stand
// apart to let the loops in, and the light falls between them. A strand there is one long piece with no point to paint
// between its ends, so its material paints it by height. Nothing is drawn for it, and the loops keep their color.
function hollows(shader, rows, half, eyeShare) {
  shader.uniforms.uFiberEye = eyeShare;
  const f = v => (+v).toFixed(5), groups = [];
  for (const r of rows) { const g = groups.at(-1); if (g && r.y - g.at(-1) < half * 3) g.push(r.y); else groups.push([r.y]); }
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
varying vec3 vFiberAt;`).replace('#include <begin_vertex>', `#include <begin_vertex>
  vFiberAt = vec3( position.xy, 0.0 );
#ifdef USE_INSTANCING
  vFiberAt.z = instanceMatrix[ 3 ].x * 1.7 + instanceMatrix[ 3 ].z * 3.1;
#endif`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFiberAt;
uniform float uFiberEye;
float fiberHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float fiberNoise( vec2 p ) { vec2 i = floor( p ), t = fract( p ); t = t * t * ( 3.0 - 2.0 * t );
  return mix( mix( fiberHash( i ), fiberHash( i + vec2( 1.0, 0.0 ) ), t.x ), mix( fiberHash( i + vec2( 0.0, 1.0 ) ), fiberHash( i + 1.0 ), t.x ), t.y ); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float fiberIn = ${groups.map(g => `smoothstep( ${f(g[0] - half - 0.02)}, ${f(g[0] + half)}, vFiberAt.y ) * ( 1.0 - smoothstep( ${f(g.at(-1))}, ${f(g.at(-1) + half + 0.05)}, vFiberAt.y ) )`).join(' + ')};
    float fiberDark = smoothstep( 0.42, 0.78, fiberNoise( vec2( vFiberAt.y * 24.0 + abs( vFiberAt.x ) * 90.0, abs( vFiberAt.x ) * 150.0 + sign( vFiberAt.x ) * 7.0 + vFiberAt.z ) ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.55, 0.47, 0.37 ), fiberIn * fiberDark * smoothstep( ${f(FIBER_DRESS.frame.x0 - 0.001)}, ${f(FIBER_DRESS.frame.x0 + 0.003)}, abs( vFiberAt.x ) ) );
    float fiberMost = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
    diffuseColor.rgb = diffuseColor.rgb * mix( 1.0, ${f(EYE_LAMP)}, uFiberEye ) + ${f(EYE_BLACK)} * uFiberEye * ( 1.0 - smoothstep( 0.03, 0.09, fiberMost ) );
  }`);
}

/** ctx: see the call in hall.js. */
export function addRackFibers(ctx) {
  const { model, quality, near, viewWatch, rackMx: racks, scene, view, top = Infinity } = ctx;
  const set = sets[FIBER_SET[model?.accel?.id]];
  if (!set || !near || !viewWatch || quality?.mobile !== false || !racks?.length) return;
  const group = new THREE.Group(); group.name = 'Fibers dressed on the rack fronts'; near.add(group);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });   // a jacket's soft PVC, not a gloss
  material.color.setScalar(LAMP);
  material.name = 'Optical fiber jacket';     // as hall.js names its jacket; this one carries its colors on the vertices
  const eyeShare = { value: 0 };
  const plan = rackFiberPlan(model.accel.id), trays = plan.rows.filter(r => r.kind === 'compute');
  material.onBeforeCompile = shader => hollows(shader, trays, plan.U / 2, eyeShare);
  material.customProgramCacheKey = () => `hall-rack-fiber-${plan.set}-2`;
  if (ctx.quiet) stepBack(material, ctx.quiet);          // over the two lines above: it keeps what they set
  const place = k => mtx(k.x, 0, k.z, k.f > 0 ? 0 : Math.PI);
  // which variant a rack takes: the generator's order, rack by rack as hall.js stands them
  const variantOf = i => Math.max(0, FIBER_VARIANTS.indexOf(set.order[i % Math.max(1, set.order.length)] || FIBER_VARIANTS[i % FIBER_VARIANTS.length]));
  const perRack = Math.max(...set.variants.map(v => v.triangles)), most = Math.max(1, Math.min(racks.length, Math.floor(FIBER_TRIANGLES / perRack)));
  const strands = set.variants.map((v, n) => {
    const mesh = dressing(viewPassOnly(new THREE.InstancedMesh(v.geometry, material, most)));
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));      // the shader is built with it, before the first pick
    mesh.count = 0; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = `Blender rack fibers ${FIBER_VARIANTS[n]}`; mesh.userData.blenderAsset = v.geometry.userData.blender.part;
    group.add(mesh); return mesh;
  });
  // the far racks' image, on its own plane at the ribbons' front (the plan's `card.z`)
  let cards = null, sides = null;
  if (set.card) {
    const C = FIBER_DRESS.card;
    const plane = new THREE.PlaneGeometry(C.x1 - C.x0, C.y1 - C.y0); plane.translate((C.x0 + C.x1) / 2, (C.y0 + C.y1) / 2, C.z);
    const uv = plane.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / FIBER_VARIANTS.length);
    plane.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(racks.length), 1));
    const paint = new THREE.MeshStandardMaterial({ map: set.card, transparent: true, depthWrite: false, alphaTest: 0.02, roughness: 0.6, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    paint.color.setScalar(LAMP); paint.name = 'Optical fiber jacket (far racks, image)';
    // one image holds the four variants side by side: each rack's copy reads its own quarter
    paint.onBeforeCompile = shader => {
      hollows(shader, trays, plan.U / 2, eyeShare);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv.x += aTile / ${FIBER_VARIANTS.length}.0;\n#endif`);
      // the stored color back from its alpha, then from sRGB to linear (see preloadRackFibers)
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 cardTexel = texture2D( map, vMapUv );
  vec3 cardColor = clamp( cardTexel.rgb / max( cardTexel.a, 0.004 ), 0.0, 1.0 );
  cardColor = mix( pow( cardColor * 0.9478672986 + 0.0521327014, vec3( 2.4 ) ), cardColor * 0.0773993808, vec3( lessThanEqual( cardColor, vec3( 0.04045 ) ) ) );
  diffuseColor *= vec4( cardColor, cardTexel.a );
#endif`);
    };
    paint.customProgramCacheKey = () => `hall-rack-fiber-card-${plan.set}-4`;
    if (ctx.quiet) stepBack(paint, ctx.quiet);
    cards = dressing(viewPassOnly(new THREE.InstancedMesh(plane, paint, racks.length)));
    cards.setColorAt(0, new THREE.Color(1, 1, 1));
    cards.count = 0; cards.castShadow = cards.receiveShadow = false; cards.renderOrder = 1; cards.name = 'Rack fibers, far racks (image)';
    group.add(cards);
    // what the image cannot show from along the aisle, on the same racks: drawn from the image's own instances
    if (set.far) {
      sides = dressing(viewPassOnly(new THREE.InstancedMesh(set.far, material, racks.length)));
      sides.instanceMatrix = cards.instanceMatrix; sides.instanceColor = cards.instanceColor;
      sides.count = 0; sides.castShadow = false; sides.receiveShadow = true; sides.name = 'Blender far-rack fiber sides'; sides.userData.blenderAsset = set.far.userData.blender.part;
      group.add(sides);
    }
  }
  // the strands behind each rack's riser, up into the duct's outlet: hall.js stands the riser at the world's +x edge. They
  // end in the duct, so they come and go with it, and a hall whose kit did not load has none
  if (set.loom && ctx.ductSteps) {
    const R = RACK_FRONT.riser, up = dressing(viewPassOnly(new THREE.InstancedMesh(set.loom, material, racks.length)));
    racks.forEach((k, i) => { const home = place(k).multiply(new THREE.Matrix4().makeTranslation((k.f > 0 ? 1 : -1) * R.railX, FIBER_DRESS.loom.y[2], R.topZ)); up.setMatrixAt(i, home); ctx.ductSteps(ctx.rowZs.indexOf(k.z), up, i, home); });
    up.castShadow = false; up.receiveShadow = true; up.name = 'Blender rack riser looms'; up.userData.blenderAsset = set.loom.userData.blender.part;
    group.add(up);
  }
  // ---- the ribbons' stand-ins for the passes that redraw the scene with one material: a box where each rack's two
  // ribbons and their managers stand. Without them those passes see through to the face, and the pulls' corners
  // shade the ribbon in front of them. Never drawn in a pass that shows color; 2 mm inside the ribbons' own faces, so
  // no two faces share a plane. ----
  {
    const F = FIBER_DRESS.frame, z0 = RACK_FRONT.cabinet, z1 = F.bar[0];
    const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(F.x1 - F.x0 - .004, F.y1 - F.y0 - .004, z1 - z0), new THREE.MeshBasicMaterial({ color: 0x000000 }), racks.length * 2);
    blocks.material.name = 'Rack fiber ribbons, stand-in for the one-material passes';
    blocks.name = 'Rack fiber ribbons (occlusion and depth passes only)';
    racks.forEach((k, i) => { for (const s of [-1, 1]) blocks.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), place(k).multiply(new THREE.Matrix4().makeTranslation(s * (F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, (z0 + z1) / 2))); });
    const all = blocks.count;
    blocks.onBeforeRender = (_renderer, s) => { if (!s.overrideMaterial) blocks.count = 0; };
    blocks.onAfterRender = () => { blocks.count = all; };
    blocks.frustumCulled = false; blocks.castShadow = blocks.receiveShadow = false;
    group.add(dressing(blocks));
  }
  // ---- which racks carry strands: the nearest of those in the view's frame, then the nearest outside it (so a small
  // turn brings strands into the frame, not the image). Re-picked when the camera has moved or turned, a few times a
  // second at most (a camera in flight passes a rack in a frame or two), and written to the instances only when the
  // choice has changed ----
  const at = new THREE.Vector3(Infinity, 0, 0), looked = new THREE.Vector3(), look = new THREE.Vector3(), order = racks.map((_, i) => i), dist = new Float32Array(racks.length);
  // each rack's dressing a shade of its own, so that a run of racks is not one yellow
  const tones = racks.map((_, i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453, t = 0.86 + 0.2 * (s - Math.floor(s)); return new THREE.Color(t, t * (0.97 + 0.05 * ((i * 7) % 5) / 4), t); });
  const placed = racks.map(place), carries = new Uint8Array(racks.length), carried = new Uint8Array(racks.length).fill(2);
  const frustum = new THREE.Frustum(), clip = new THREE.Matrix4(), box = new THREE.Box3();
  const REPICK_MS = 120, OUTSIDE = 1e3, HIDDEN = 1e6;
  // the view's own camera, known once it has drawn the strands (the watch below is given its position, not the camera)
  let eye = null, framed = false, pickedAt = -Infinity;
  const watcher = strands[0], before = watcher.onBeforeRender;
  watcher.onBeforeRender = (renderer, s, camera, ...rest) => { if (camera.position.y >= 0.2 && !s.overrideMaterial) eye = camera; before(renderer, s, camera, ...rest); };
  // Strands are for a camera under the near set's height with frames to spare (hall.js view.nearTop, view.fine); past
  // that every rack takes the image. From the floor a front behind another row cannot be seen at all.
  const wants = p => view && (!view.fine || p.y >= view.nearTop) ? 0 : most, ROOF = 2.3, rows = [...new Set(racks.map(k => k.z))];
  const hidden = (fz, p) => p.y < ROOF && rows.some(z => (z - p.z) * (z - fz) < 0);
  let gave = -1;
  const FRONT_Z = RACK_FRONT.face, EYE = 1.3, HALF_W = RACK_FRONT.halfWidth, TOP = FIBER_DRESS.frame.y1, FOOT = FIBER_DRESS.card.y0;   // a front's middle height, and the box its dressing fits in
  const sees = p => eye?.position === p;                     // this render is the view camera's: its matrices are current
  function pick(p) {
    framed = sees(p); const give = gave = wants(p);
    if (framed) frustum.setFromProjectionMatrix(clip.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse), eye.coordinateSystem, eye.reversedDepth);
    for (let i = 0; i < racks.length; i++) {
      const k = racks[i], fz = k.z + k.f * FRONT_Z, d = Math.hypot(k.x - p.x, fz - p.z, (EYE - p.y) * 0.5);
      // a front the camera is behind is never dressed in strands; one outside the frame (by more than a turn's width)
      // comes after every front in it
      if ((p.z - fz) * k.f < 0.02 || hidden(fz, p)) { dist[i] = HIDDEN + d; continue; }
      dist[i] = d;
      if (framed) {
        const m = 0.1 + 0.07 * d;               // a turn's width at that distance: the choice is made again every few degrees
        box.min.set(k.x - HALF_W - m, FOOT, fz - 0.1 - m); box.max.set(k.x + HALF_W + m, TOP, fz + 0.1 + m);
        if (!frustum.intersectsBox(box)) dist[i] = OUTSIDE + d;
      }
    }
    order.sort((a, b) => dist[a] - dist[b]);
    at.copy(p); looked.copy(look);
    let same = true;
    for (let rank = 0; rank < order.length; rank++) { const i = order[rank], c = rank < give && dist[i] < HIDDEN ? 1 : 0; carries[i] = c; if (c !== carried[i]) same = false; }
    if (same) return;
    carried.set(carries);
    const n = strands.map(() => 0); let far = 0;
    for (const i of order) {
      const v = variantOf(i);
      if (carries[i]) { strands[v].setColorAt(n[v], tones[i]); strands[v].setMatrixAt(n[v]++, placed[i]); }
      else if (cards) { cards.setColorAt(far, tones[i]); cards.setMatrixAt(far, placed[i]); cards.geometry.attributes.aTile.setX(far++, v); }
    }
    strands.forEach((m, v) => { m.count = n[v]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    if (cards) { cards.count = far; cards.instanceMatrix.needsUpdate = true; if (cards.instanceColor) cards.instanceColor.needsUpdate = true; cards.geometry.attributes.aTile.needsUpdate = true; }
    if (sides) sides.count = far;
  }
  viewWatch.push(v => {
    eyeShare.value = v.eye || 0;
    if (!near.visible || !v.p) return;
    const known = sees(v.p);
    if (known) eye.getWorldDirection(look);
    if (cards) { const left = Math.min(1, Math.max(0, (top - v.p.y) / 0.6)); if (left !== cards.material.opacity) cards.material.opacity = left; }   // the image fades out under the height it stops at
    // the first pick is made before the camera is known (nothing here has been drawn yet): made again as soon as it is
    const again = known && !framed;
    if (!again && gave === wants(v.p) && v.p.distanceToSquared(at) <= 0.0625 && looked.dot(look) >= 0.998) return;
    const now = performance.now();
    if (!again && now - pickedAt < REPICK_MS) return;
    pickedAt = now; pick(v.p);
  });
  scene.userData.rackFibers = { set: FIBER_SET[model.accel.id], perRack, most, variants: FIBER_VARIANTS, image: !!cards, sides: !!sides, representative: true };
}
