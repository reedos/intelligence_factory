// Complete static compute hardware authored in Blender. Native builders supply
// the teaching contract only: routes, scenario counts, cameras and animations.
import { roundNearest } from './solder-near.js';
import { gltfLoader } from './gltf-loader.js';
import { build as rack } from './rack.js';
import { build as tray } from './tray.js';
import { build as chip } from './chip.js';
import { applyPcb, PCB_MATERIAL } from './tray-pcb.js';
import { rackMarks } from './electrical-marks.js';
import { rackManifoldMarks } from './cooling-marks.js';
import { surfaceHit, realizeSpots } from './print-kit.js';
import * as THREE from 'three';
import { canvasTex } from '../kit.js';
import { finishKit } from './kit-finish.js';
import { dropCurve, rideFlows, xrayFlows } from './closed-flows.js';

const cache = new Map(), pending = new Map();
const physical = o => o.isMesh && !o.isReflector && !o.userData.computeDynamic && !o.userData.nativeOverlay && !o.userData.printed   // nativeOverlay: kept native, never baked (rack-mgmt.js)
  && (Array.isArray(o.material) ? o.material : [o.material]).some(m => !m.isMeshBasicMaterial && !m.isShaderMaterial);
const variant = (_kind, model) => model.accel.id;
const assetKey = (kind, model) => `compute-${kind}-${variant(kind, model)}`;

const VERSION = { 'compute-tray-rubin': 'd1b', 'compute-rack-rubin': 'd1' };   // a file that changed since the rest
async function load(key) {
  if (cache.has(key)) return;
  if (!pending.has(key)) pending.set(key, gltfLoader().loadAsync(`${import.meta.env?.BASE_URL || '/'}models/${key}.glb?v=${VERSION[key] || 'cu1225'}`)
    .then(gltf => { cache.set(key, gltf.scene); pending.delete(key); })
    .catch(error => { pending.delete(key); throw error; }));
  await pending.get(key);
}
export async function preloadCompute(kind, model) {
  // the rack's pulled tray is the tray level's own hardware: the same file, seated in the rack (build, below)
  await Promise.all([load(assetKey(kind, model)), kind === 'rack' && load(assetKey('tray', model)), kind === 'rack' && loadContact(model),
    load(kind === 'chip' ? 'compute-solder' : 'compute-rotor')]);
}

// The rack's soft contact shadow. The studio floor takes no live cast shadow (compute-art-direction.js, round 2: the key
// light's shadow stretched into a black wedge), which left the cabinet floating. tools/blender/bake-contact-shadow.py bakes
// the floor's occlusion under the studio's soft overhead lights, with the pulled tray seated, into a 512 px grayscale
// texture over CONTACT_REGION; it lies on one floor quad that only darkens (black, the texture as alpha), drawn before the
// floor mirror. The NVL72 cabinets share one cabinet and pulled-tray frame, and so one texture; the H100 rack has its own.
// A texture that fails to load leaves the floor as it was.
const CONTACT = { gb200: 'compute-rack-contact-gb200', gb300: 'compute-rack-contact-gb200', rubin: 'compute-rack-contact-gb200', h100: 'compute-rack-contact-h100' };
const CONTACT_REGION = { x: 0, z: 0, size: 3.6 }, CONTACT_OPACITY = 1;   // CONTACT_REGION: the bake script's REGION
const contactTextures = new Map();
function loadContact(model) {
  const key = CONTACT[model.accel.id];
  if (!key || typeof Image === 'undefined') return null;   // unit tests: no image decoding
  if (!contactTextures.has(key)) contactTextures.set(key, new THREE.TextureLoader().loadAsync(`${import.meta.env?.BASE_URL || '/'}models/${key}.png?v=cs2`)
    .then(texture => { texture.colorSpace = THREE.NoColorSpace; texture.anisotropy = 4; contactTextures.set(key, texture); return texture; })
    .catch(() => { contactTextures.delete(key); return null; }));
  return contactTextures.get(key);
}
function contactShadow(model) {
  const loaded = contactTextures.get(CONTACT[model.accel.id]);
  if (!loaded?.isTexture) return null;
  const texture = loaded.clone();   // the level's own, as ownedClone gives it every other texture: disposing the level frees only this
  const { x, z, size } = CONTACT_REGION, geometry = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: texture, transparent: true,
    opacity: CONTACT_OPACITY, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  // a hair above the floor (the mirror is at 1.6 mm, drawn after this at renderOrder 1), with the mirror's polygon offset
  mesh.position.set(x, 0.001, z); mesh.renderOrder = -1;
  mesh.name = 'Rack contact shadow (baked)';
  // a decal flush on the floor: never a solid for framing or flight clearance, never in the depth/normal passes, never picked
  Object.assign(mesh.userData, { printed: true, runtimeOverlay: true, contactShadow: true });
  mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {};
  return mesh;
}

function ownedClone(source) {
  const root = source.clone(true), geometries = new Map(), materials = new Map(), textures = new Map();
  root.traverse(o => {
    if (o.geometry) {
      if (!geometries.has(o.geometry)) geometries.set(o.geometry, o.geometry.clone());
      o.geometry = geometries.get(o.geometry);
    }
    if (!o.material) return;
    const copy = material => {
      if (!materials.has(material)) {
        const result = material.clone();
        for (const [key, value] of Object.entries(result)) if (value?.isTexture) {
          if (!textures.has(value)) textures.set(value, value.clone());
          result[key] = textures.get(value);
        }
        materials.set(material, result);
      }
      return materials.get(material);
    };
    o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
  });
  return root;
}

// Round 5 (graphics): the GPU die is polished backside silicon, a dark near-mirror, not a slate card. A faint
// backgrind texture - wide concentric arcs left by the grinding wheel - breaks the key light across it (roughness
// about 0.12 to 0.25). Dies carry no usable UVs in the tray file, so the arcs are projected by position, top-down,
// over each die's own footprint. Emissive (the data/heat cues) and the animated-surface key are left untouched.
const DIE = /^(GPU die silicon backside|Vera die silicon)/;
function backgrind() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = 'rgb(46,46,46)'; g.fillRect(0, 0, w, h);
    let seed = 29; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cx = -0.55 * w, cy = 1.45 * h;
    for (let r = 0.9 * w; r < 2.6 * w; r += 2 + rnd() * 3) {
      const v = 31 + Math.round(rnd() * 33);
      g.strokeStyle = `rgba(${v},${v},${v},0.55)`; g.lineWidth = 1 + rnd() * 1.6;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    }
  }, { srgb: false });
}
function finishDies(root) {
  if (typeof document === 'undefined') return;
  const dies = [], box = new THREE.Box3(), v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && DIE.test(o.material.name)) dies.push(o); });
  if (!dies.length) return;
  const rough = backgrind(), done = new Set();
  for (const mesh of dies) {
    const m = mesh.material;
    if (!done.has(m)) {
      done.add(m);
      m.color.set(0x2a313c); m.metalness = 0.6; m.roughness = 1.3; m.roughnessMap = rough;   // about 0.16 to 0.33: the key light's highlight spreads instead of whiting out the die
      if (m.clearcoat) { m.clearcoatRoughness = 1; m.clearcoatRoughnessMap = rough; }   // the chip's clearcoat shows the arcs too
      m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, 1.1); m.needsUpdate = true;
    }
    const pos = mesh.geometry.attributes.position, uv = new Float32Array(pos.count * 2);
    box.makeEmpty();
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
    const w = Math.max(box.max.x - box.min.x, 1e-6), d = Math.max(box.max.z - box.min.z, 1e-6);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      uv[i * 2] = (v.x - box.min.x) / w; uv[i * 2 + 1] = (v.z - box.min.z) / d;
    }
    mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
}

// H100's sixth memory site holds a plain piece of silicon. The file has it pale, under full clearcoat, the brightest thing in
// the opening view; photos show it as dark as the stacks (close-up review 12/25/2026, L5.11): the stacks' molded-top finish.
function finishSpacer(root) {
  root.traverse(o => {
    const m = o.isMesh && !Array.isArray(o.material) && /^Blank silicon spacer/.test(o.material.name) ? o.material : null;
    if (m) { m.color.set(0x1d2024); m.roughness = .42; m.metalness = .1; m.clearcoat = 0; m.needsUpdate = true; }
  });
}

// Round 6 (graphics): the tray's package substrates were a flat black slab across a third of the d4-gpu close-up. Their
// tops carry 'GPU package substrate solder mask' (build-compute.py tray_package_finish), painted here with the chip
// level's solder mask (chip.js maskTex: dark green-black, trace bundles, a via field) at the chip's 2.8 cm tile, projected
// top-down by position in the file's metres, since the batched tray faces carry no usable UVs.
const SUBSTRATE = /^GPU package substrate solder mask/, MASK_CELL = 0.028;
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
function solderMask() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#0f2420'; g.fillRect(0, 0, w, h);
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.strokeStyle = 'rgba(40,78,66,0.55)'; g.lineWidth = 3;
    const lanes = [];
    for (let k = 0; k < 7; k++) { const y0 = 12 + (k + 0.2 + rnd() * 0.6) * (h - 84) / 7, lane = [[0, y0], [w * 0.4, y0], [w * 0.55, y0 + 60], [w, y0 + 60]]; lanes.push(lane); g.beginPath(); lane.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); }
    g.fillStyle = 'rgba(120,150,120,0.5)';
    for (let k = 0; k < 900; k++) { const x = rnd() * w, y = rnd() * h; if (lanes.every(l => l.slice(1).every((q, i) => segDist([x, y], l[i], q) > 5.1))) { g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); } }
  });
}
function finishSubstrates(root) {
  if (typeof document === 'undefined') return;
  const meshes = [];
  root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && SUBSTRATE.test(o.material.name)) meshes.push(o); });
  if (!meshes.length) return;
  const map = solderMask(), toFile = new THREE.Matrix4().copy(root.matrixWorld).invert(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const m of new Set(meshes.map(o => o.material))) {
    m.color.set(0xffffff); m.map = map; m.roughness = 0.45; m.metalness = 0.05; m.needsUpdate = true;
  }
  for (const mesh of meshes) {
    m4.multiplyMatrices(toFile, mesh.matrixWorld);
    const pos = mesh.geometry.attributes.position, uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m4);
      uv[i * 2] = v.x / MASK_CELL; uv[i * 2 + 1] = v.z / MASK_CELL;
    }
    mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
}

function build(kind, native, options) {
  const key = assetKey(kind, options.model), source = cache.get(key);
  if (!source) throw new Error(`Call ${kind}Builder.preload({model}) before build.`);
  let generation; source.traverse(o => { if (o.userData.ifxCompute) generation = JSON.parse(o.userData.ifxCompute); });
  if (generation?.scene !== kind || generation?.accel !== options.model.accel.id) throw new Error('Compute asset generation does not match the requested scene.');
  const built = native(options), hardware = ownedClone(source), dynamic = new Set();
  for (const name of ['flows', 'dataFlows', 'heatFlows']) for (const f of built[name] || []) f.group.traverse(o => dynamic.add(o));
  const obsolete = [], nativeMaterials = new Map(), rotors = [];
  built.scene.traverse(o => {
    if (o.userData.computeDynamic) rotors.push(o);
    if (dynamic.has(o) || !physical(o)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!nativeMaterials.has(m)) nativeMaterials.set(m, nativeMaterials.size);
    obsolete.push(o);
  });
  const materialSources = new Map([...nativeMaterials.keys()].filter(m => m.userData.ifxAnimatedSurface).map(m => [m.userData.ifxAnimatedSurface, m])), pulses = [], covers = [];
  hardware.scale.setScalar(kind === 'rack' ? 1 : kind === 'tray' ? 10 : 100);
  hardware.name = `Blender complete ${kind} hardware`;
  const dress = root => root.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.userData.authoredIn = 'Blender';
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    const transparent = materials.some(m => m.transparent || m.opacity < 1);
    if (materials.some(m => m.userData.ifxCoverSurface === 'ihs')) covers.push(o);
    // Millimetre-scale SMD parts cast no visible shadow; skipping the shadow pass saves draw calls.
    const tiny = materials.some(m => /^PCB passive/.test(m.name));
    o.castShadow = !!options.quality.shadows && !transparent && !tiny;
    o.receiveShadow = !!options.quality.shadows;
    for (const material of materials) {
      if (transparent) material.depthWrite = false;
      const sourceMaterial = materialSources.get(material.userData.ifxAnimatedSurface);
      if (sourceMaterial) pulses.push([material, sourceMaterial]);
    }
  });
  dress(hardware);
  // Vera's die takes no cast shadow: the lifted covers laid one straight edge across it, the only one in its picture
  if (built.scene.userData.computeGeneration?.id === 'rubin') hardware.traverse(o => { if (o.isMesh && o.material.name === 'Vera die silicon') o.receiveShadow = false; });
  finishDies(hardware); finishSubstrates(hardware); finishKit(hardware); if (kind === 'chip') finishSpacer(hardware);
  for (const o of obsolete) { o.removeFromParent(); o.geometry.dispose(); }
  // The tray's cooling layer is authored as one node of its own (build-compute.py IFX_COOLING_LAYER): the level's lift
  // control (cooling-lift.js) moves that node in place of the native group it stood in for. The file is in metres.
  const coolingLayer = hardware.getObjectByName('IFX_COOLING_LAYER'), cooling = built.scene.userData.cooling;
  if (kind === 'tray' && cooling && coolingLayer) Object.assign(cooling, { layer: coolingLayer, unit: 1 / hardware.scale.y, authored: true });
  const coverLayer = kind === 'tray' && cooling && hardware.getObjectByName('IFX_COVER_LAYER');   // Vera Rubin's covers, which lift with the cooling
  if (coverLayer) cooling.covers = { layer: coverLayer };
  if (rotors.length) {
    // compute-solder carries a reflowed BGA ball and a lighter C4 bump mesh.
    const shapes = [];
    cache.get(kind === 'chip' ? 'compute-solder' : 'compute-rotor').traverse(o => { if (o.isMesh) shapes.push(o); });
    if (!shapes.length) throw new Error('Blender fan rotor asset has no mesh.');
    const shapeFor = dynamic => (dynamic === 'c4' && shapes.find(o => /C4 bump/.test(o.name)))
      || shapes.find(o => !/C4 bump/.test(o.name)) || shapes[0];
    for (const target of rotors) {
      const rotor = shapeFor(target.userData.computeDynamic);
      target.geometry.dispose(); target.geometry = rotor.geometry.clone(); target.material = rotor.material.clone();
      const radius = target.userData.computeDynamic === 'bga' ? (target.userData.ballRadius ?? .1) : target.userData.computeDynamic === 'c4' ? .045 : 1;
      target.geometry.scale(radius, radius, radius);
      target.geometry.userData.authoredIn = 'Blender';
      target.name = `Blender-authored ${target.userData.computeDynamic}`;
      if (target.userData.computeDynamic === 'bga') {
        const focus = roundNearest(target, { radius, count: options.quality.mobile ? 48 : 90 }), before = built.scene.onBeforeRender;
        built.scene.onBeforeRender = function (renderer, scene, camera, ...rest) { before?.call(this, renderer, scene, camera, ...rest); if (camera.isPerspectiveCamera && camera.position.y > 0) focus(camera); };
      }
    }
  }
  // Board surfaces: the painted PCB atlas, projected by position (tray-pcb.js).
  const accel = options.model.accel.id, mobile = !!options.quality.mobile;
  if (kind === 'tray') applyPcb(hardware, accel, { mobile });
  built.scene.add(hardware);
  if (kind === 'rack') {
    // The pulled tray is the tray level's own hardware, the same GLB, seated where rack.js pulled it out (scene.userData.pulledTray):
    // every part, size, orientation and material the tray level draws, nothing rebuilt beside it. Only its boards' painted surface is
    // the rack's lighter one (tray-pcb.js 'rack' level of detail), painted while the file is still in tray units, as the tray level does.
    const frame = built.scene.userData.pulledTray, seated = ownedClone(cache.get(assetKey('tray', options.model)));
    seated.name = 'Blender complete tray hardware, pulled (the tray level\'s own)';
    seated.traverse(o => { delete o.userData.ifxCompute; });   // the tray file's generation stamp names the tray; this hardware is the rack's
    dress(seated);
    finishDies(seated); finishSubstrates(seated); finishKit(seated);
    seated.scale.setScalar(10); seated.position.set(0, 0, 0); seated.updateMatrixWorld(true);
    applyPcb(seated, accel, { lod: 'rack', named: PCB_MATERIAL });
    seated.scale.setScalar(1); seated.position.set(frame.x, frame.floor, frame.z);
    hardware.add(seated);   // the rack hardware is at scale 1 (metres), the file's own unit
    const tones = built.scene.userData.pulledTones, toned = new Set();   // Vera Rubin's white parts and side walls under the rack's lamps (rack.js)
    if (tones) hardware.traverse(o => { const m = o.isMesh && !Array.isArray(o.material) && !toned.has(o.material) && tones[o.material.name] ? o.material : null; if (m) { toned.add(m); const { tone = 1, metal, rough } = tones[m.name]; m.color.multiplyScalar(tone); m.metalness = metal ?? m.metalness; m.roughness = rough ?? m.roughness; } });
    const shadow = contactShadow(options.model);
    if (shadow) built.scene.add(shadow);
  }
  // Package markings and other prints requested by the native builder, on the authored surfaces.
  realizeSpots(hardware, built.scene, built.printSpots);
  if (kind === 'rack' && built.printMarks) {
    // Voltage marks print on the authored surfaces: the busway's front face and the busbar's rear face.
    const tag = built.printMarks.busbar;
    const hit = tag && surfaceHit(hardware, [tag.x, tag.y, tag.z - 1], [0, 0, 1]);
    rackMarks(built.scene, options.model, { root: hardware, busway: built.printMarks.busway, busbar: hit ? { p: hit.point.toArray(), n: [0, 0, -1] } : null });
    // the rack loop's pipe markers on the manifolds' rear faces
    rackManifoldMarks(built.scene, built.printMarks.manifolds.map(m => {
      const hit = surfaceHit(hardware, [m.x, m.y, m.z - 1], [0, 0, 1]);
      return hit && { p: hit.point.toArray(), side: m.side };
    }).filter(Boolean));
  }
  built.scene.traverse(o => { if (o.userData.computeCoverOutline === 'ihs') covers.push(o); });
  const showCovers = () => { for (const o of covers) o.visible = options.state.mode === 'heat'; };
  showCovers();
  // In the data layer the dies are the dark ground the traffic is drawn on: seen from the opening angle their polished
  // backs mirrored a studio panel and went pale grey under it (close-up review 12/25/2026, L5.8).
  const dies = new Set();
  if (kind === 'chip') hardware.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (DIE.test(m.name) && m.isMeshPhysicalMaterial) dies.add(m); });
  const polish = new Map([...dies].map(m => [m, { clearcoat: m.clearcoat, specularIntensity: m.specularIntensity, metalness: m.metalness }]));
  const quietDies = () => { const data = options.state.mode === 'data';
    for (const [m, p] of polish) { m.clearcoat = data ? Math.min(p.clearcoat, .15) : p.clearcoat; m.specularIntensity = data ? .3 : p.specularIntensity; m.metalness = data ? .2 : p.metalness; } };
  const update = built.update;
  built.update = (t, dt) => {
    const result = update?.(t, dt);
    showCovers(); quietDies();
    for (const [target, source] of pulses) if (source.emissive) {
      target.emissive.copy(source.emissive); target.emissiveIntensity = source.emissiveIntensity;
    }
    return result;
  };
  if (kind === 'chip' && built.scene.userData.packageStack) packageStack(built, hardware, covers);
  if (coverLayer) underCovers(built, options);
  built.scene.userData.blenderCompute = { asset: `${key}.glb`, completeStaticHardware: true, replacedNativeMeshes: obsolete.length,
    representative: true, runtimeExceptions: ['flow and heat overlays', 'token sprites and cache effects', 'status light effects', 'lights', 'camera', 'hotspots', 'Blender rotor and solder instancing', 'native overlays (rack management leads)', 'printed labels'] };
  return built;
}
// Vera Rubin's covers and cold plates hide the whole board while they are seated. What runs under them shows through, dimmed,
// as it does in the closed package and modules (closed-flows.js), and gives way to the routes themselves as they lift. The tray is
// open at the top and nowhere else: its face and walls hide what runs behind them, all but the busbar's clip at the rear. While the
// covers alone are up (the clip and the rear connectors are picked), only the 50 V busbar shows through, in the gap they leave over it.
// Of the power routes only the coolant's way in and out and the closed tray's own plain drawing show through (tray-rubin.js SHUT):
// all of them at once, bend by bend through a flat black cover, looked like cracks in it.
const TRAY_SIGHT = { box: [-2.215, 0, -3.74, 2.215, .43, 4.34], rear: [-.19, .19], open: 2.215, gap: .2, busbar: .17 };   // the box ends behind the face's frame; busbar: above the 12 V bars, below the 50 V one
function underCovers(built, options) {
  const update = built.update, { cooling } = built, boards = built.flows.filter(f => !f.onlyThrough && !f.hose && f.routeId !== 'dc main');
  let seeThrough = null, shown = null;
  built.update = (t, dt) => {
    const result = update?.(t, dt);
    if (!seeThrough && built.flowRibbons) seeThrough = xrayFlows(built, { skip: ['heatFlows'], floor: 0, share: { flows: f => f.onlyThrough ? 1 - cooling.covers : f.hose ? 1 : f.routeId === 'dc main' ? cooling.covers : 0 }, sight: { ...TRAY_SIGHT, top: { flows: [-TRAY_SIGHT.open, TRAY_SIGHT.open] } } });
    if (seeThrough) {
      const alone = cooling.covers > .02 && options.state.mode === 'power', edge = alone ? TRAY_SIGHT.gap : TRAY_SIGHT.open;
      seeThrough.doors.get('flows')?.value.setX(-edge).setY(edge); seeThrough.floor(alone ? TRAY_SIGHT.busbar : 0);
    }
    const lifted = Math.min(1, cooling.height / cooling.travel), open = Math.min(1, 5 * Math.max(lifted, cooling.covers));
    if (open !== shown) { shown = open; for (const f of boards) { f.ribbonAlpha = open; f.mesh.material.visible = open > .5; } }   // no loose ends of them in the slits between the covers
    seeThrough?.(1 - lifted);
    return result;
  };
}
// The GPU package's closed view. The level and its model draw the package apart: board and balls, substrate, C4 bumps,
// interposer, dies and stacks, and (in Heat) the spreader, each a clear gap above the last. Here every piece of hardware
// is put with its layer by its height (chip.js packageStack: a cut in each gap), a mesh that holds parts of two layers
// is divided between them, and closing lowers each layer by its own drop until the stack sits as built. Flows, schematic
// overlays, token effects, pins and part views ride their layers too, so the level opens closed and picking a part
// keeps the package closed or open as the reader left it (openOnPick: false; V and Open/Close package toggle it).
function packageStack(built, hardware, covers) {
  const stack = built.scene.userData.packageStack, scene = built.scene;
  const layerAt = y => { let k = -1; for (let i = 0; i < stack.length; i++) if (y >= stack[i].cut) k = i; return k; };
  const movers = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  const ride = (object, layer) => { if (layer >= 0) movers.push({ object, layer, y: object.position.y, k: 1 / (object.parent.getWorldScale(v).y || 1) }); };
  const meshes = [];
  hardware.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) meshes.push(o); });
  let divided = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry, pos = g.attributes.position;
    if (mesh.isInstancedMesh || Array.isArray(mesh.material)) { ride(mesh, layerAt(new THREE.Box3().setFromObject(mesh).getCenter(v).y)); continue; }
    const index = g.index ? g.index.array : null, n = (index ? index.length : pos.count) / 3, of = new Int8Array(n), by = new Map();
    for (let t = 0; t < n; t++) {
      const i0 = index ? index[t * 3] : t * 3, i1 = index ? index[t * 3 + 1] : t * 3 + 1, i2 = index ? index[t * 3 + 2] : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld); b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld); c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      of[t] = layerAt((a.y + b.y + c.y) / 3); by.set(of[t], (by.get(of[t]) || 0) + 1);
    }
    if (by.size === 1) { ride(mesh, of[0]); continue; }
    // parts of more than one layer in one mesh (merged by material): one mesh a layer, sharing the vertex data
    divided++;
    for (const [layer, count] of by) {
      const part = new THREE.BufferGeometry(), ix = new (pos.count > 65535 ? Uint32Array : Uint16Array)(count * 3);
      for (const [name, attribute] of Object.entries(g.attributes)) part.setAttribute(name, attribute);
      part.userData = { ...g.userData };
      let w = 0;
      for (let t = 0; t < n; t++) if (of[t] === layer) for (let e = 0; e < 3; e++) ix[w++] = index ? index[t * 3 + e] : t * 3 + e;
      part.setIndex(new THREE.BufferAttribute(ix, 1));
      // bounds of the vertices this part uses (the shared attribute holds the other layers' too)
      part.boundingBox = new THREE.Box3(); for (let e = 0; e < ix.length; e++) part.boundingBox.expandByPoint(v.fromBufferAttribute(pos, ix[e]));
      part.boundingSphere = part.boundingBox.getBoundingSphere(new THREE.Sphere());
      const piece = mesh.clone(); piece.geometry = part; piece.name = `${mesh.name} (${layer < 0 ? 'board' : stack[layer].id})`;
      mesh.parent.add(piece); if (covers.includes(mesh)) covers.push(piece);
      ride(piece, layer);
    }
    mesh.removeFromParent();
  }
  // Outside the model: the instanced balls and bumps and the printed marks are hardware and ride. The rest is the
  // level's teaching layer, and it closes with the hardware (12/12/2026; until then it waited while closed): each
  // overlay rides the layer it is drawn on (the cache fill, the die activity and the token stream on the dies, the
  // spreader's outline on the spreader), and the flow routes follow every layer they cross (closed-flows.js).
  const open = new THREE.Group(); open.name = 'Package open view (flows, overlays, captions)';
  const rides = stack.map(s => { const g = new THREE.Group(); g.name = `Package overlays on the ${s.id}`; open.add(g); return g; });
  const dieLayer = stack.findIndex(s => s.id === 'dies');
  const flowsOf = [...(built.flows || []), ...(built.dataFlows || []), ...(built.heatFlows || [])], flowGroups = new Set(flowsOf.map(f => f.group));
  const box = new THREE.Box3();
  for (const child of [...scene.children]) {
    if (child === hardware || child.isLight || child.isCamera) continue;
    if (child.userData.computeDynamic === 'bga' || child.userData.computeDynamic === 'c4' || child.userData.printed) { ride(child, layerAt(box.setFromObject(child).getCenter(v).y)); continue; }
    if (flowGroups.has(child)) { open.add(child); continue; }
    // An overlay rides the layer it stands on. What has no place yet (token sprites and the cache fill are placed every
    // frame, from the die up) rides the dies; a bare node (a light's target) stays put.
    const placed = !box.setFromObject(child).isEmpty() && !child.isSprite && !/^Token /.test(child.name) && box.getCenter(v).y >= stack[0].cut;
    const layer = child.type === 'Object3D' ? -1 : placed ? layerAt(v.y) : dieLayer;
    (layer >= 0 ? rides[layer] : open).add(child);
  }
  scene.add(open);
  // a gap between two layers closes to nothing: below it the lower layer's drop, above it the upper layer's
  const drop = dropCurve(stack.flatMap((s, k) => [[s.seat, k ? stack[k - 1].drop : 0], [s.under, s.drop]]));
  const rideRoutes = rideFlows(flowsOf, drop);
  let seeThrough = null;                                         // made once the route ribbons exist (stage.js adds them after the build)
  let amount = 1, target = 1, from = 1, time = 1;
  const apply = () => {
    const shut = 1 - amount;
    for (const m of movers) m.object.position.y = m.y - stack[m.layer].drop * shut * m.k;
    rides.forEach((g, k) => { g.position.y = -stack[k].drop * shut; });
    rideRoutes(shut);
    seeThrough?.(shut);
  };
  // Pins and part views ride their layers (as the Unreal build's PinOff and PinGoal do): picking a part leaves the
  // package as the reader set it (openOnPick: false) and frames the part where it sits. Tokens ride the dies, as their
  // sprites and anchor do.
  const shiftPt = (p, dy) => (p ? [p[0], p[1] - dy, p[2]] : p);
  const shiftView = (v, dy) => (!v || !dy ? v : {
    ...v,
    pos: shiftPt(v.pos, dy), target: shiftPt(v.target, dy),
    ...(v.focus ? { focus: shiftPt(v.focus, dy) } : {}),
    ...(v.portrait ? { portrait: shiftView(v.portrait, dy) } : {}),
  });
  const ridden = new WeakSet();
  for (const map of [built.hotspots, built.dataHotspots, built.heatHotspots]) {
    if (!map) continue;
    for (const [id, h] of Object.entries(map)) {
      if (!h || ridden.has(h)) continue;
      ridden.add(h);
      const layer = id === 'tokens' ? dieLayer : layerAt(h.pos[1]);
      const layerDrop = layer >= 0 ? stack[layer].drop : 0;
      if (!layerDrop) continue;
      const basePos = [...h.pos];
      const viewDesc = Object.getOwnPropertyDescriptor(h, 'view');
      const readView = viewDesc?.get ? () => viewDesc.get.call(h) : () => viewDesc?.value;
      Object.defineProperty(h, 'pos', {
        configurable: true, enumerable: true,
        get() { const dy = layerDrop * (1 - amount); return dy ? [basePos[0], basePos[1] - dy, basePos[2]] : basePos; },
      });
      if (viewDesc) Object.defineProperty(h, 'view', {
        configurable: true, enumerable: true,
        get() { return shiftView(readView(), layerDrop * (1 - target)); },
      });
    }
  }
  built.presentation = {
    startClosed: true, toggle: true, label: 'package', hidePins: false, openOnPick: false, ridePins: true,
    get explode() { return target; }, get amount() { return amount; },
    setExplode(value, { immediate = false } = {}) {
      if (!Number.isFinite(value)) return;
      target = Math.max(0, Math.min(1, value)); from = amount; time = 0;
      if (immediate) { amount = target; time = 1; }
      apply();
    },
    assembledCamera: { pos: [8.6, 5.4, 10.4], target: [0, 0.5, 0] },
  };
  built.powerDrawParent = rides[dieLayer];                       // the power layer's glow lies on the dies and closes with them
  const update = built.update;
  built.update = (t, dt) => {
    const result = update?.(t, dt);
    if (!seeThrough && built.flowRibbons) { seeThrough = xrayFlows(built, { floor: new THREE.Box3().setFromObject(hardware).min.y }); seeThrough(1 - amount); }
    seeThrough?.sync();
    if (amount === target) return result;
    time = Math.min(1, time + Math.max(0, dt || 1 / 60) / 1.2);
    amount = time === 1 ? target : from + (target - from) * time * time * (3 - 2 * time);
    apply();
    return true;
  };
  scene.userData.packageStackBuilt = { layers: stack.map(s => s.id), movers: movers.length, divided };
}
export const rackBuilder = { preload: ({ model }) => preloadCompute('rack', model), build: options => build('rack', rack, options) };
export const trayBuilder = { preload: ({ model }) => preloadCompute('tray', model), build: options => build('tray', tray, options) };
export const chipBuilder = { preload: ({ model }) => preloadCompute('chip', model), build: options => build('chip', chip, options) };
