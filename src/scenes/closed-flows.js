// Flows in closed hardware (Reed, 12/12/2026: "why does our closed GPU package and tokens not show any power data or
// heat flow at all? same thing with the closed optical modules"). The levels draw their hardware pulled apart and
// their routes for that pose; closed, the routes used to wait. Here they follow the hardware down and show through it,
// as the Unreal build does (its Docs/FLOWS-RIDE-DESIGN.md, 11/24/2026):
//   - each point of a route drops by what the hardware at its height drops, and a run across an open gap shrinks
//     evenly as the gap closes (dropCurve, rideFlows);
//   - what the closed hardware hides is drawn again, dimmed, with the depth test turned round, so only the hidden
//     part shows through (xrayFlows). The strength follows how closed the hardware is, so the open view is unchanged.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

// How far a point at height y comes down when the hardware is fully closed. `knots` are [height, drop] pairs in the
// open pose, bottom up; between two knots the drop is interpolated, outside them it is held.
export function dropCurve(knots) {
  const k = [...knots].sort((a, b) => a[0] - b[0]);
  return y => {
    if (y <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (y <= k[i][0]) {
      const [y0, d0] = k[i - 1], [y1, d1] = k[i];
      return y1 > y0 ? d0 + (d1 - d0) * (y - y0) / (y1 - y0) : d1;
    }
    return k[k.length - 1][1];
  };
}

// Routes drawn in the level's own frame follow the closing hardware. Returns set(shut): 0 open, 1 closed. `drop` is
// given the point's height and the point itself, for hardware whose drop also depends on where along it the point is.
export function rideFlows(flows, drop) {
  let shut = 0;
  const warp = v => { v.y -= drop(v.y, v) * shut; };
  return value => {
    if (value === shut) return;
    shut = value;
    for (const f of flows) { f.warp = shut > 0 ? warp : null; f.rewarp(); }
  };
}

export const XRAY = 0.35;   // the Unreal build's FlowXRay
const PLAIN = { brightness: .45, opacity: .8, width: 1.5 }, plainLine = new THREE.Color().setScalar(PLAIN.brightness);   // `plain` lines: a drawn colour, not a light, or they vanish on bright metal
// The see-through pass: a twin of every route ribbon and pulse cloud that draws only where something is in front of
// it. Returns set(shut). Twins share their source's geometry and instance data, so they cost a draw each and no
// memory; they are hidden while the hardware is open. `floor`: nothing shows through below this height (a feed that
// comes up from under the board is hidden by the stage floor, and would otherwise hang under the hardware as a streak).
// `skip`: layers it leaves alone (the links' power routes are drawn as one line, lineThrough below).
// `order`: when the twins are drawn, for hardware whose see-through half has a place of its own in the order: after it. `layers`: { dataFlows: k } a
// strength of its own for one layer (0: that layer is not drawn at all). `over`: { keys, plane, order } for routes that rise over a see-through half drawn after
// them: the half would paint them out as it turns solid, so what is above the plane (normal up; the level moves it with the
// half) is drawn after the half, and the route itself only below it.
// `sight`: { box: [x0, y0, z0, x1, y1, z1], rear: [x0, x1], top: { flows: [x0, x1] } } for hardware that is a tray: open at the top, solid
// round the sides. A route shows through only where the line of sight goes in through the box's top (between `top`'s edges for
// that layer, which the level may move while it runs), or through its rear between `rear`'s; the front face and the side walls
// hide it, as they do in the open tray.
// `share`: { flows: f => k } how much of each route of a layer shows through, 0 to 1 and asked for each frame: a level with many
// routes under one cover picks the few that read (twenty short ones seen through a flat black plate look like cracks in it). A route
// marked `onlyThrough` is drawn here and nowhere else (its own ribbon and pulses are off, ribbonAlpha 0 and material.visible false).
// `plain`: { dataFlows: () => k } a layer that shows through as plain unbroken lines instead: at k = 1 no pulses and no dashes, the lines
// alone (routes laid flat under a metal lid: dashes on it look like scratches in it).
export function xrayFlows(built, { strength = XRAY, pulses = true, floor = null, skip = [], order = null, layers = {}, over = null, sight = null, share = {}, plain = {} } = {}) {
  const twins = [], clips = new Map(), clipOf = key => { if (floor === null) return null; const k = plain[key] ? key : ''; if (!clips.has(k)) clips.set(k, [new THREE.Plane(new THREE.Vector3(0, 1, 0), -floor)]); return clips.get(k); };
  const hidden = (m, key) => { m.depthFunc = THREE.GreaterDepth; const clip = clipOf(key); if (clip) m.clippingPlanes = clip; return m; };
  const doors = new Map(), looking = sight && { view: { value: new THREE.Vector4() }, back: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() } };
  const seen = (twin, key) => {
    if (!sight) return;
    if (!doors.has(key)) doors.set(key, { value: new THREE.Vector4(...(sight.top?.[key] ?? [-Infinity, Infinity].map(v => Math.sign(v) * 1e3)), ...(sight.rear ?? [0, 0])) });
    throughDoors(twin, sight.box, looking, doors.get(key));
  };
  // a layer of which only a share shows: the same route data, with an alpha of its own
  const picks = [];
  const picked = batch => {
    let pick = picks.find(p => p.batch === batch);
    if (!pick) {
      const from = batch.geometry, geometry = new LineSegmentsGeometry(), alpha = new THREE.InstancedBufferAttribute(new Float32Array(batch.alpha.count), 1).setUsage(THREE.DynamicDrawUsage);
      for (const [name, attribute] of Object.entries(from.attributes)) geometry.setAttribute(name, attribute);
      geometry.setAttribute('instanceFlowAlpha', alpha); geometry.instanceCount = from.instanceCount;
      from.addEventListener('dispose', () => geometry.dispose());
      picks.push(pick = { batch, geometry, alpha, of: share[batch.key], last: [] });
    }
    return pick.geometry;
  };
  for (const batch of built.flowRibbons?.batches || []) if (!skip.includes(batch.key)) for (const line of [...batch.group.children]) {
    const m = line.material.clone();
    m.onBeforeCompile = line.material.onBeforeCompile; m.customProgramCacheKey = line.material.customProgramCacheKey;
    hidden(m, batch.key);
    const twin = new LineSegments2(share[batch.key] ? picked(batch) : line.geometry, m);
    twin.name = `${line.name} (seen through closed hardware)`; twin.frustumCulled = false; twin.renderOrder = order ?? line.renderOrder; twin.visible = false;
    batch.group.add(twin); seen(twin, batch.key);
    twins.push({ twin, source: line, opacity: line.material.opacity, color: line.material.color.clone(), strength: layers[batch.key] ?? strength, plain: plain[batch.key], line: !line.material.dashed });
  }
  if (pulses) for (const key of ['flows', 'dataFlows', 'heatFlows'].filter(k => !skip.includes(k))) for (const f of built[key] || []) {
    const m = hidden(f.mesh.material.clone(), key); m.visible = true;
    const twin = new THREE.InstancedMesh(f.mesh.geometry, m, f.mesh.count);
    twin.name = 'Pulses seen through closed hardware'; if (order !== null) twin.renderOrder = order; twin.frustumCulled = false; twin.visible = false;
    twin.instanceMatrix = f.mesh.instanceMatrix;
    f.group.add(twin); seen(twin, key);
    twins.push({ twin, source: f.mesh, opacity: f.mesh.material.opacity, pulse: true, strength: layers[key] ?? strength, share: share[key] && (() => share[key](f)), plain: plain[key] });
  }
  if (over) {
    const under = new THREE.Plane();
    over.follow = () => under.copy(over.plane).negate(); over.follow();
    for (const key of over.keys) {
      const lines = built.flowRibbons?.batches.find(b => b.key === key)?.group.children.filter(l => !twins.some(t => t.twin === l)) || [];
      for (const source of [...lines, ...(built[key] || []).map(f => f.mesh)]) {
        const m = source.material.clone(), pulse = !!source.isInstancedMesh;
        if (!pulse) { m.onBeforeCompile = source.material.onBeforeCompile; m.customProgramCacheKey = source.material.customProgramCacheKey; }
        m.clippingPlanes = [over.plane]; source.material.clippingPlanes = [under];
        const twin = pulse ? new THREE.InstancedMesh(source.geometry, m, source.count) : new LineSegments2(source.geometry, m);
        twin.name = 'Routes over the see-through half'; twin.frustumCulled = false; twin.renderOrder = over.order; twin.visible = false;
        source.parent.add(twin); twins.push({ twin, source, opacity: m.opacity, color: m.color.clone(), pulse, strength: 1, always: true });
      }
    }
  }
  let shut = 0;
  const sync = () => {
    over?.follow();
    if (shut > 0) for (const { batch, alpha, of, last } of picks) batch.entries.forEach((e, n) => {
      const f = e.flow, value = e.off ? 0 : Math.min(1, Math.max(0, f.bright * (f.base.opacity ?? 1) * (f.onlyThrough ? 1 : f.ribbonAlpha ?? 1))) * of(f);
      if (value !== last[n]) { alpha.array.fill(last[n] = value, e.start, e.end); alpha.needsUpdate = true; }
    });
    for (const t of twins) {
      const lone = t.plain?.() ?? 0, part = (t.share ? t.share() : 1) * (t.line ? 1 : 1 - lone), on = (t.always || shut > 0) && t.source.visible && part > 0 && (t.strength > 0 || lone > 0), show = t.always ? 1 : shut * part;
      t.twin.visible = on; if (!on) continue;
      // Dimmed in brightness, not only in cover: the routes are drawn brighter than white for the bloom, and a
      // third of their opacity alone still reads as full strength.
      if (t.pulse) {                                           // the source's pulses, wherever they are this frame
        if (t.twin.instanceMatrix !== t.source.instanceMatrix) t.twin.instanceMatrix = t.source.instanceMatrix;
        t.twin.count = t.source.count; t.twin.material.color.copy(t.source.material.color).multiplyScalar(t.strength);
        t.twin.material.opacity = t.source.material.opacity * show;
      } else {
        t.twin.material.color.copy(t.color).multiplyScalar(t.strength); t.twin.material.opacity = (t.always ? t.source.material.opacity : t.opacity) * show;
        if (lone && t.line) { t.twin.material.color.lerp(plainLine, lone); t.twin.material.opacity = THREE.MathUtils.lerp(t.twin.material.opacity, PLAIN.opacity * shut, lone); }
        if (t.plain && t.line) t.twin.material.linewidth = t.source.material.linewidth * THREE.MathUtils.lerp(1, PLAIN.width, lone);
      }
    }
  };
  const set = value => { shut = value; sync(); };
  set.sync = sync;                                            // call each frame: a twin follows its source's on and off
  set.floor = (y, key = '') => { const clip = clips.get(key); if (clip) clip[0].constant = -y; };   // `floor`, for a level that shows only its upper routes for a while (`key`: of one `plain` layer)
  set.doors = doors;                                          // `sight`: a layer's edges of the top and the rear, for the level to move
  return set;
}

// `sight` above: where the line of sight to this pixel enters the box. The ray depends on the pixel alone, so the test is the same
// few lines for a ribbon and for a pulse.
const sightRay = new THREE.Matrix4();
function throughDoors(mesh, box, { view, back, eye }, door) {
  const m = mesh.material, compile = m.onBeforeCompile, key = m.customProgramCacheKey(), v3 = (...v) => `vec3(${v.map(n => n.toFixed(3)).join(', ')})`;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    renderer.getCurrentViewport(view.value);
    back.value.multiplyMatrices(camera.matrixWorld, sightRay.copy(camera.projectionMatrix).invert()); eye.value.setFromMatrixPosition(camera.matrixWorld);
  };
  m.onBeforeCompile = (shader, renderer) => {
    compile?.call(m, shader, renderer);
    Object.assign(shader.uniforms, { uSightView: view, uSightBack: back, uSightEye: eye, uSightDoor: door });
    shader.fragmentShader = `uniform vec4 uSightView; uniform mat4 uSightBack; uniform vec3 uSightEye; uniform vec4 uSightDoor;\n${shader.fragmentShader}`
      .replace('void main() {', `void main() {
  { vec4 sightFar = uSightBack * vec4((gl_FragCoord.xy - uSightView.xy) / uSightView.zw * 2.0 - 1.0, 0.9, 1.0);
    vec3 sightWay = normalize(sightFar.xyz / sightFar.w - uSightEye);
    vec3 sightIn = (mix(${v3(...box.slice(3))}, ${v3(...box.slice(0, 3))}, step(0.0, sightWay)) - uSightEye) / sightWay;   // to the near face of each pair
    float sightAt = max(sightIn.x, max(sightIn.y, sightIn.z)), sightX = uSightEye.x + sightWay.x * sightAt;
    bool sightTop = sightIn.y >= sightAt && sightWay.y < 0.0 && sightX > uSightDoor.x && sightX < uSightDoor.y;
    bool sightRear = sightIn.z >= sightAt && sightWay.z > 0.0 && sightX > uSightDoor.z && sightX < uSightDoor.w;
    if (!sightTop && !sightRear) discard; }`);
  };
  m.customProgramCacheKey = () => `${key}|doors|${box.join()}`;
}

// Power seen through a closed metal housing, as one even line a run (close-up review 12/25/2026, L8.1). The twins above serve
// thin routes in a dark package; a power route is near white, and several of them share a run: each brought its own beads, its
// own square end and its own share of the brightness, and in bright nickel the lot read as a chain of milky blocks. So each
// run is drawn once, from the level's own points for it, as a ribbon facing the eye: a clear middle, a soft edge, soft ends,
// and a slow swell that travels with the current.
//   runs      [{ points: [[x, y, z], ...], color: [r, g, b], or one a point }] in the open pose; the light it adds, linear
//   drop      as for rideFlows: how far a point comes down
//   through   { top, rect: [x0, z0, x1, z1], pitch, wall }: it shows only where the line of sight goes in through the finned
//             top, inside those edges (and again every `pitch` along x), or through one of the long side walls, which stand
//             `wall` out along z. A printed label or a solid end hides it. An edge left out (Infinity) hides nothing.
//   width     cm; never drawn thinner than `least` pixels, so it holds on a phone
// Returns set(shut) like xrayFlows, with sync().
const THROUGH_VERT = `
attribute vec3 before, after, color; attribute vec2 place;   // place: side (-1, 1), distance along the run
attribute float runLength;
uniform vec2 uSize; uniform float uWidth, uLeast;
varying vec3 vAt, vColor; varying vec3 vPlace; varying float vShow;
void main() {
  vAt = (modelMatrix * vec4(position, 1.0)).xyz; vColor = color; vPlace = vec3(place, runLength);
  mat4 mvp = projectionMatrix * modelViewMatrix;
  vec4 here = mvp * vec4(position, 1.0), a = mvp * vec4(before, 1.0), b = mvp * vec4(after, 1.0);
  vShow = step(0.05, here.w) * step(0.05, a.w) * step(0.05, b.w);
  vec2 p = here.xy / max(here.w, 0.05) * uSize, d0 = p - a.xy / max(a.w, 0.05) * uSize, d1 = b.xy / max(b.w, 0.05) * uSize - p;
  d0 = length(d0) > 1e-4 ? normalize(d0) : (length(d1) > 1e-4 ? normalize(d1) : vec2(1.0, 0.0)); d1 = length(d1) > 1e-4 ? normalize(d1) : d0;
  vec2 n = normalize(d0 + d1 + vec2(1e-6)); float miter = 1.0 / max(0.6, dot(n, d0));
  float wide = max(uLeast, uWidth * projectionMatrix[1][1] * uSize.y / max(here.w, 0.05));   // uSize is half the view: this is the full width
  gl_Position = here; gl_Position.xy += vec2(-n.y, n.x) * place.x * 0.5 * wide * miter / uSize * here.w;
}`;
const throughFrag = ({ top, rect: [x0, z0, x1, z1], pitch, wall }) => {
  const n = v => v.toFixed(3), edges = [[`door.x - ${n(x0)}`, x0], [`door.y - ${n(z0)}`, z0], [`${n(x1)} - door.x`, x1], [`${n(z1)} - door.y`, z1]].filter(([, v]) => Number.isFinite(v)).map(([e]) => e);
  return `
uniform float uShow, uTravel; varying vec3 vAt, vColor; varying vec3 vPlace; varying float vShow;
void main() {
  vec3 sight = vAt - cameraPosition;
  vec2 door = cameraPosition.xz + sight.xz * ((${n(top)} - cameraPosition.y) / min(sight.y, -1e-4));   // where it goes in through the top plane
  ${pitch ? `door.x -= ${n(pitch)} * floor(door.x / ${n(pitch)} + 0.5);` : ''}
  float inside = 1e3; ${edges.map(e => `inside = min(inside, ${e});`).join(' ')}
  float open = step(sight.y, 0.0) * smoothstep(0.0, 0.12, inside);
  ${wall ? `float side = cameraPosition.z > 0.0 ? ${n(wall)} : -${n(wall)};
  vec3 gate = cameraPosition + sight * ((side - cameraPosition.z) / (abs(sight.z) > 1e-4 ? sight.z : 1e-4));
  open = max(open, step(${n(wall)}, abs(cameraPosition.z)) * (1.0 - smoothstep(${n(top - .06)}, ${n(top)}, gate.y))
    * smoothstep(${n(x0)}, ${n(x0 + .6)}, gate.x) * (1.0 - smoothstep(${n(x1 - .5)}, ${n(x1 + .3)}, gate.x)));` : ''}
  float u = abs(vPlace.x), across = 0.8 * (1.0 - smoothstep(0.2, 0.6, u)) + 0.2 * (1.0 - u) * (1.0 - u);
  float ends = smoothstep(0.0, 0.16, vPlace.y) * smoothstep(0.0, 0.16, vPlace.z - vPlace.y);
  float swell = 0.86 + 0.14 * cos(6.2831853 * (vPlace.y - uTravel) / 1.6);
  float k = uShow * vShow * open * across * ends * swell;
  if (k < 0.002) discard;
  gl_FragColor = vec4(vColor * k, 1.0);
}`;
};
/** @param {any} built @param {any[]} runs @param {{ drop?: (y: number, v: THREE.Vector3) => number, through?: any, width?: number, least?: number, order?: number }} [opts] */
export function lineThrough(built, runs, { drop = () => 0, through, width = .1, least = 3, order = 0 } = {}) {
  const at = [], before = [], after = [], color = [], place = [], total = [], index = [], open = [], STEP = .15;
  for (const run of runs) {
    const P = run.points.map(p => new THREE.Vector3(...p)), C = Array.isArray(run.color[0]) ? run.color : P.map(() => run.color), points = [], colors = [], along = [];
    let length = 0;
    for (let i = 0; i < P.length; i++) {
      const parts = i ? Math.max(1, Math.ceil(P[i].distanceTo(P[i - 1]) / STEP)) : 1, from = P[Math.max(0, i - 1)], base = length, span = from.distanceTo(P[i]);
      for (let k = i ? 1 : 0; k <= (i ? parts : 0); k++) {
        const t = i ? k / parts : 0;
        points.push(from.clone().lerp(P[i], t)); colors.push(C[Math.max(0, i - 1)].map((v, j) => v + (C[i][j] - v) * t)); along.push(base + span * t);
      }
      length += span;
    }
    const first = open.length / 2;
    points.forEach((p, i) => { for (const side of [-1, 1]) {
      open.push({ p, a: points[Math.max(0, i - 1)], b: points[Math.min(points.length - 1, i + 1)] });
      color.push(...colors[i]); place.push(side, along[i]); total.push(length);
    } if (i) { const v = (first + i - 1) * 2; index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); } });
  }
  const geometry = new THREE.BufferGeometry(), v = new THREE.Vector3();
  for (const name of ['position', 'before', 'after']) geometry.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(open.length * 3), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); geometry.setAttribute('place', new THREE.Float32BufferAttribute(place, 2));
  geometry.setAttribute('runLength', new THREE.Float32BufferAttribute(total, 1)); geometry.setIndex(index);
  const uniforms = { uSize: { value: new THREE.Vector2(1, 1) }, uWidth: { value: width }, uLeast: { value: least }, uShow: { value: 0 }, uTravel: { value: 0 } };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name: 'Power seen through closed hardware', vertexShader: THROUGH_VERT, fragmentShader: throughFrag(through), uniforms,
    transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  mesh.name = 'Power seen through closed hardware'; mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; mesh.raycast = () => {};
  Object.assign(mesh.userData, { runtimeOverlay: true, flowAuditIgnore: 'the power routes, seen through closed hardware' });
  mesh.onBeforeRender = renderer => { renderer.getSize(uniforms.uSize.value).multiplyScalar(.5); };
  const batch = built.flowRibbons?.batches.find(b => b.key === 'flows'), flow = built.flows[0];
  (batch?.group || built.scene).add(mesh);                     // on and off with the power routes
  let shut = 0, placed = -1;
  const sync = () => {
    mesh.visible = shut > 0; if (!mesh.visible) return;
    uniforms.uShow.value = shut; uniforms.uTravel.value = flow.acc * 1.6;
    if (placed === shut) return; placed = shut;
    const put = (name, key) => { const a = geometry.attributes[name]; open.forEach((o, i) => { v.copy(o[key]); a.setXYZ(i, v.x, v.y - drop(v.y, v) * shut, v.z); }); a.needsUpdate = true; };
    put('position', 'p'); put('before', 'a'); put('after', 'b');
  };
  const set = value => { shut = value; sync(); };
  set.sync = sync; set.mesh = mesh;
  return set;
}
