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
import { canvasTex, surfaceDetail } from '../kit.js';
import { finishKit } from './kit-finish.js';
import { pierceSheets } from './pierced-sheet.js';
import { finLines, layFinFaces, stackFaces, tendFinFaces } from './fin-faces.js';
import { xrayFlows } from './closed-flows.js';
import { GPU_PACKAGE } from './gpu-package.js';
import { paintBoards } from './board-atlas.js';
import { PULL_TAB } from './osfp-size.js';
import { INTERPOSER_CLOSED, MOLD_CLOSED, SILICON_CLOSED, followView, markDies, mirrorSkin, mirrorState, polishPackages } from './package-closed.js';

const cache = new Map(), pending = new Map();
const physical = o => o.isMesh && !o.isReflector && !o.userData.computeDynamic && !o.userData.nativeOverlay && !o.userData.printed   // nativeOverlay: kept native, never baked (rack-mgmt.js)
  && (Array.isArray(o.material) ? o.material : [o.material]).some(m => !m.isMeshBasicMaterial && !m.isShaderMaterial);
const variant = (_kind, model) => model.accel.id;
const assetKey = (kind, model) => `compute-${kind}-${variant(kind, model)}`;

const VERSION = { 'compute-chip-gb200': 'd3', 'compute-chip-gb300': 'd3', 'compute-chip-rubin': 'd3', 'compute-chip-h100': 'd3', 'compute-tray-rubin': 'd2', 'compute-tray-gb200': 'e1', 'compute-tray-gb300': 'e1', 'compute-tray-h100': 'd5', 'compute-rack-h100': 'd5', 'compute-rack-rubin': 'e2', 'compute-rack-gb200': 'e1', 'compute-rack-gb300': 'e1' };   // a file that changed since the rest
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

// One steel and one rack paint at every level (12/27/2026): the rack's file has its frame, sheets and covers in a slate blue, where the
// hall draws the same cabinet near black and the tray level's steel is a plain gray. Every gray the file tints blue keeps its
// lightness and loses the tint; the cabinet's own paint is the black powder coat, held just over the hall's so its edges still read here.
const CABINET = [.09, .127, .17], PAINT = [.0265, .027, .0278];   // the frame's slate in every rack file (the files number their materials apart)
function neutralRack(root) {
  const seen = new Set();
  root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) {
    if (seen.has(m) || m.map) continue; seen.add(m);
    const { r, g, b } = m.color;
    if (Math.max(Math.abs(r - CABINET[0]), Math.abs(g - CABINET[1]), Math.abs(b - CABINET[2])) < .003) { m.color.setRGB(...PAINT); continue; }
    if (!(r <= g && g <= b && b > r * 1.06 && b < r * 2.2)) continue;   // a gray leaning blue; a blue cable or a green boot is none
    const light = .2126 * r + .7152 * g + .0722 * b; m.color.setRGB(light * .995, light, light * 1.015);
  } });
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
      if (material.name === 'Tray pull tab') { material.color.setRGB(...PULL_TAB.color); material.roughness = PULL_TAB.roughness; material.metalness = PULL_TAB.metalness; }
      const sourceMaterial = materialSources.get(material.userData.ifxAnimatedSurface);
      if (sourceMaterial) pulses.push([material, sourceMaterial]);
    }
  });
  dress(hardware);
  // Vera's die takes no cast shadow: the lifted covers laid one straight edge across it, the only one in its picture
  if (built.scene.userData.computeGeneration?.id === 'rubin') hardware.traverse(o => { if (o.isMesh && o.material.name === 'Vera die silicon') o.receiveShadow = false; });
  // (the packages a tray carries are closed, and polished once the level has its surroundings: package-closed.js polishPackages)
  if (kind === 'rack') neutralRack(hardware);
  if (kind === 'chip') { finishDies(hardware); finishSpacer(hardware); }
  finishSubstrates(hardware); finishKit(hardware); pierceSheets(hardware);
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
    finishSubstrates(seated); finishKit(seated); pierceSheets(seated);
    seated.scale.setScalar(10); seated.position.set(0, 0, 0); seated.updateMatrixWorld(true);
    applyPcb(seated, accel, { lod: 'rack', named: PCB_MATERIAL });
    seated.scale.setScalar(1); seated.position.set(frame.x, frame.floor, frame.z);
    // the opened switch tray's boards (GB200, GB300, Vera Rubin), painted round their own parts (tools/switch-board-art.py)
    if (/^(gb|rubin)/.test(accel)) paintBoards(hardware, `switch-${accel}`, n => n === 'Tray board green', { ownUv: true, bump: .6, tone: .3 });
    hardware.add(seated);   // the rack hardware is at scale 1 (metres), the file's own unit
    built.dressReflections = envFor => beforeView(built.scene, polishPackages(seated, envFor('mirror'), { radius: .26 }));
    const tones = built.scene.userData.pulledTones, toned = new Set();   // Vera Rubin's white parts and side walls under the rack's lamps (rack.js)
    if (tones) hardware.traverse(o => { const m = o.isMesh && !Array.isArray(o.material) && !toned.has(o.material) && !o.material.userData.boardAtlas && tones[o.material.name] ? o.material : null; if (m) { toned.add(m); const { tone = 1, metal, rough } = tones[m.name]; m.color.multiplyScalar(tone); m.metalness = metal ?? m.metalness; m.roughness = rough ?? m.roughness; } });
    const fins = built.scene.userData.pulledFins;   // the DGX H100's finned heat sinks, a hand's width of fins in a few pixels from out here: even faces laid over them (rack.js)
    if (fins) {
      const own = new Map(), at = new THREE.Group(); at.name = 'Pulled server: far view of the fins'; at.scale.setScalar(.1); at.position.copy(seated.position); built.scene.add(at);
      seated.traverse(o => { if (o.isMesh && !Array.isArray(o.material)) { own.set(o.material.name, o.material); if (/^Tray (heat sink fins|fin gray)$/.test(o.material.name)) o.receiveShadow = false; } });   // the shadow map cannot part fins 2.6 mm apart: it drew swirls on them
      const metal = ({ share, fins: name, always }, solid) => { const like = own.get(name); return finLines(new THREE.MeshStandardMaterial({ name: 'Heat sink fins, far', color: like?.color.clone(), metalness: like?.metalness, roughness: like?.roughness, envMapIntensity: like?.envMapIntensity ?? 1, transparent: !solid, depthWrite: solid }), { share, gap: fins.gap, always }); };
      const list = layFinFaces(stackFaces(fins.stacks, fins.tops), metal, () => at), watch = built.scene.onBeforeRender;
      built.scene.onBeforeRender = function (renderer, s, camera, ...rest) { watch?.call(this, renderer, s, camera, ...rest); if (camera.isPerspectiveCamera && camera.position.y > 0) tendFinFaces(list, camera, renderer); };
    }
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
  const showCovers = () => { const on = options.state.mode === 'heat' && !built.presentation?.topHidden; for (const o of covers) o.visible = on; };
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
    showCovers(); quietDies(); built.packageFinish?.(options.state.mode);
    for (const [target, source] of pulses) if (source.emissive) {
      target.emissive.copy(source.emissive); target.emissiveIntensity = source.emissiveIntensity;
    }
    return result;
  };
  if (kind === 'chip' && built.scene.userData.packageStack) packageStack(built, hardware, covers, options);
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
    const lifted = cooling.hidden ? 1 : Math.min(1, cooling.height / cooling.travel), open = Math.min(1, 5 * Math.max(lifted, cooling.covers));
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
//
// Closed, it is the part as it ships (12/26/2026, close-up findings L5.1, L5.5, L5.6; package-closed.js has the finish). On the way
// down the memory stacks sink from the tall cut-open form into the dies' plane, mold and underfill rise round them, and the
// tops take one mirror finish; on Vera Rubin the lid comes down over the lot. All of it follows one number, `amount`, so the
// move reverses from wherever it is. The one part that moves on its own is that lid: a part under it, picked while the package is closed,
// raises the lid alone (`lift`), and it comes back when the part is dropped.
const PIECES = [[/^HBM |^Blank silicon spacer/, 'stack'], [/^Thermal interface sheet, memory/, 'stackTop'], [/^Package (mold|underfill)|^Board underfill/, 'filler'], [/^(Heat spreader lid|Lid corner mark)/, 'lid']];
const MIRRORED = [[/^GPU die silicon backside|^HBM molded top|^Blank silicon spacer/, SILICON_CLOSED], [/^Package mold|^HBM epoxy mold/, MOLD_CLOSED], [/interposer$/, INTERPOSER_CLOSED]];
const UNDER_LID = new Set(['interposer', 'dies', 'hbm', 'hbi', 'nvphy', 'junction', 'flux']);
const step = THREE.MathUtils.smoothstep;
// `work(camera)` before each frame a viewer sees (not before the floor's own reflection of the scene)
function beforeView(scene, work) {
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, camera, ...rest) { before?.call(this, renderer, s, camera, ...rest); if (camera.isPerspectiveCamera && camera.position.y > 0) work(camera); };
}
// small round lights lying on a surface, one at each point's x and z
function landing(points) {
  const map = canvasTex(64, 64, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,.7)'); r.addColorStop(.12, 'rgba(214,236,255,.36)'); r.addColorStop(.4, 'rgba(170,212,255,.12)'); r.addColorStop(1, 'rgba(150,200,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.32, .32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), Math.max(1, points.length));
  points.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().setPosition(p.x, 0, p.z)));
  mesh.name = 'Current arriving at the closed package (schematic)'; mesh.count = points.length; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 3; mesh.raycast = () => {};
  Object.assign(mesh.userData, { runtimeOverlay: true, flowAuditIgnore: 'schematic overlay', shut: 0 });
  return mesh;
}
function packageStack(built, hardware, covers, options) {
  const stack = built.scene.userData.packageStack, C = built.scene.userData.packageClosed, scene = built.scene, pose = scene.userData.packagePose = { shut: 0 };
  C.grain = m => surfaceDetail(m, { meters: .0062, amount: .014, roughness: .022, turn: true });   // the stiffener ring's matt plating
  const layerAt = y => { let k = -1; for (let i = 0; i < stack.length; i++) if (y >= stack[i].cut) k = i; return k; };
  const movers = [], v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  const pieceOf = object => (Array.isArray(object.material) ? null : PIECES.find(([name]) => name.test(object.material?.name || ''))?.[1]) ?? null;
  const mirror = mirrorState(), lids = [], ground = new THREE.Box3();
  const ride = (object, layer) => {
    const piece = pieceOf(object);
    if (layer < 0 && piece !== 'filler') return;
    const m = { object, layer, piece, y: object.position.y, tall: object.scale.y, k: 1 / (object.parent.getWorldScale(v).y || 1) };
    if (piece === 'filler') m.base = ground.setFromObject(object).min.y;
    if (piece === 'lid') { lids.push(object); object.material.transparent = true; object.renderOrder = -2; }   // drawn before every other see-through thing, so the flows over it stay on top
    movers.push(m);
  };
  const meshes = [];
  hardware.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) meshes.push(o); });
  for (const o of meshes) for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const look = MIRRORED.find(([name]) => name.test(m.name))?.[1]; if (look) { mirrorSkin(m, mirror, look); if (look === SILICON_CLOSED) markDies(o); } }
  // the ground field: the rectangle round every die and stack
  const polished = new THREE.Box3(); for (const o of meshes) if (/^GPU die silicon backside|^HBM molded top/.test(o.material?.name || '')) polished.expandByObject(o);
  if (!polished.isEmpty()) mirror.field.value.set(polished.max.x + .02, polished.max.z + .02);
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
  const dieLayer = stack.findIndex(s => s.id === 'dies'), lidLayer = stack.findIndex(s => s.id === 'lid');
  const tokens = new THREE.Group(); tokens.name = 'Package overlays: tokens'; rides[dieLayer].add(tokens);   // they leave by the surface that shows: the dies', or the lid's over them
  const flowsOf = [...(built.flows || []), ...(built.dataFlows || []), ...(built.heatFlows || [])], flowGroups = new Set(flowsOf.map(f => f.group));
  const box = new THREE.Box3(), standing = [];                   // standing: overlays drawn on the tall stacks, which come down with them
  for (const child of [...scene.children]) {
    if (child === hardware || child.isLight || child.isCamera) continue;
    if (child.userData.computeDynamic === 'bga' || child.userData.computeDynamic === 'c4' || child.userData.printed) { ride(child, layerAt(box.setFromObject(child).getCenter(v).y)); continue; }
    if (flowGroups.has(child)) { open.add(child); continue; }
    if (/^HBM waterfall/.test(child.name)) standing.push({ object: child, base: C.dieTop, least: .4 });
    else if (/^HBM fill|^Unpopulated HBM site/.test(child.name)) standing.push({ object: child, base: C.stackBase, least: C.stack / C.stackOpen, y: child.position.y });
    // An overlay rides the layer it stands on. What has no place yet (token sprites and the cache fill are placed every
    // frame, from the die up) rides the dies; a bare node (a light's target) stays put.
    const placed = !box.setFromObject(child).isEmpty() && !child.isSprite && !/^Token /.test(child.name) && box.getCenter(v).y >= stack[0].cut;
    const layer = child.type === 'Object3D' ? -1 : placed ? layerAt(v.y) : dieLayer;
    (child.isSprite || /^Token stream/.test(child.name) ? tokens : layer >= 0 ? rides[layer] : open).add(child);
  }
  scene.add(open);

  // ---------- the pose: `amount` 1 open, 0 closed; `lift` the closed lid raised for a part under it ----------
  let amount = 1, target = 1, from = 1, time = 1, lift = 0, liftTo = 0, liftFrom = 0, liftTime = 1, hideTop = false;
  const least = C.stack / C.stackOpen, stackAt = q => least + (1 - least) * step(q, .08, .92);   // the stacks' height, as a share of the tall form
  const sunk = q => (1 - stackAt(q)) * C.stackOpen;              // how far their tops have come down
  const lidShut = q => hideTop ? 0 : (1 - q) * (1 - lift);
  const dropAt = (layer, q) => stack[layer].drop * (layer === lidLayer ? lidShut(q) : 1 - q);
  const metal = () => (lids.length ? 1 - step(1 - lidShut(amount), .3, .75) : 0);              // the solid lid fades once it is clear of the package
  const lidTop = () => C.lidTop - dropAt(lidLayer, amount), raise = lids.length ? C.lidTop - stack[lidLayer].drop - (C.dieTop - stack[dieLayer].drop) : 0;
  // How far a point of a route at height y comes down: what the hardware at its height does, and across a gap between two
  // layers evenly from the lower one's drop to the upper one's (closed-flows.js dropCurve, with knots that move).
  const knotY = stack.flatMap(s => [s.seat, s.under]), knotD = new Float64Array(knotY.length);
  const down = y => {
    if (y <= knotY[0]) return knotD[0];
    for (let i = 1; i < knotY.length; i++) if (y <= knotY[i]) return knotY[i] > knotY[i - 1] ? knotD[i - 1] + (knotD[i] - knotD[i - 1]) * (y - knotY[i - 1]) / (knotY[i] - knotY[i - 1]) : knotD[i];
    return knotD[knotD.length - 1];
  };
  const warp = p => { p.y -= down(p.y); };
  // Current ends in the dies. Closed, each column comes up to the surface that shows (the polished silicon, or the lid over it) and
  // lights a small spot there. Nothing of the column shows through below the spot: a tail made pins of the lights (12/26/2026).
  const columns = new Set(built.flows || []), foot = knotY[2 * dieLayer], head = C.dieTop - .04;
  const tail = .02 / (C.dieTop - stack[dieLayer].drop - Math.min(...[...columns].map(f => f.path.getPoint(0).y)));
  const surface = () => C.dieTop - dropAt(dieLayer, amount) + raise * lidShut(amount);
  const warpColumn = p => {
    const y = p.y, shut = 1 - amount; p.y -= down(y);
    if (y > foot) p.y += (.05 + raise * lidShut(amount)) * shut * Math.min(1, (y - foot) / (head - foot));
    const under = surface() - p.y; if (under > 0) p.y += under * (1 - tail) * shut;
  };
  // Under a metal lid the data routes would show as loose dashes at several depths. Closed, they lie flat just under the lid's top instead,
  // out to its edge, and show through it as faint unbroken lines (`under`, xrayFlows' `plain`). What runs on the board stays there: the
  // bright route begins where it comes out from under the package.
  const plate = lids.length ? new THREE.Box3().setFromObject(lids.find(o => /^Heat spreader lid/.test(o.material.name))) : null, underPlate = new Set(plate ? built.dataFlows : []);
  const under = () => lidShut(amount) ** 2, UNDER_TOP = .12, ballsAt = plate ? GPU_PACKAGE[options.model.accel.id].bga.half - .35 : Infinity;
  const warpData = p => {
    const { y } = p, flat = under(); p.y -= down(y);
    if (y < .1 || !flat) return;
    if (Math.abs(p.x) > ballsAt) p.x += (Math.sign(p.x) * (plate.max.x - .25) - p.x) * flat;
    p.y += (lidTop() - UNDER_TOP - p.y) * flat;
  };
  for (const f of flowsOf) f.warpPulses = true;                 // where a gap has closed, so has the streak that crossed it
  const spots = landing([...columns].map(f => f.path.getPoint(1)));
  scene.add(spots);
  const ground0 = new THREE.Box3().setFromObject(hardware).min.y;
  let seeThrough = null;                                         // made once the route ribbons exist (stage.js adds them after the build)
  // the translucent spreader of the Heat layer gives way to the real lid while that is on, and is out of the way when a part is looked at
  // The glow over each die and stack is drawn on the lid; with the lid up it lies on the silicon itself.
  const veiled = [], glows = [];                                 // [material, its opacity, gives way to the real lid, goes with the lifted lid]
  if (lids.length) for (const o of covers) o.traverse(q => {
    const m = q.material, glow = /^Heat through/.test(q.name); if (!m || lids.includes(q) || veiled.some(v => v[0] === m)) return;
    m.transparent = true; veiled.push([m, m.opacity, !glow, !glow && !/^Thermal interface/.test(m.name)]);
    if (glow) glows.push([q, q.position.y]);
  });
  // The power layer's halos lie round each die and stack at its foot; closed, mold stands there, so they come up to the polished
  // surface and draw in to a thin line of light round each outline.
  let halo = null;
  const layHalos = () => {
    const g = built.powerGlow; if (!g) return;
    const { aRect, aFill } = g.mesh.geometry.attributes;
    halo ??= { rect: aRect.array.slice(), fill: aFill.array.slice(), y: g.mesh.position.y };
    const shut = pose.shut; if (halo.shut === shut) return; halo.shut = shut;
    g.mesh.position.y = halo.y + shut * .083;
    for (let i = 0; i < aFill.count; i++) { aRect.array[i * 4 + 2] = halo.rect[i * 4 + 2] * (1 - .9 * shut); aRect.array[i * 4 + 3] = halo.rect[i * 4 + 3] * (1 - .75 * shut); aFill.array[i] = halo.fill[i] * (1 - shut); }
    g.mesh.material.uniforms.uRim.value = 5 + 45 * shut * shut; g.mesh.material.uniforms.uRound.value = .3 - .28 * shut;
    aRect.needsUpdate = aFill.needsUpdate = true;
  };
  let posed = '';
  const apply = () => {
    const shut = pose.shut = 1 - amount, tall = stackAt(amount), low = sunk(amount), fill = 1 - step(amount, 0, .3), bed = 1 - step(amount, 0, .08), solid = metal();
    for (const m of movers) {
      const { object, k } = m, drop = m.layer < 0 ? 0 : dropAt(m.layer, amount) * k;
      if (m.piece === 'stack') { const foot = C.stackBase * k; object.position.y = foot + (m.y - foot) * tall - drop; object.scale.y = m.tall * tall; }
      else if (m.piece === 'stackTop') object.position.y = m.y - low * k - drop;
      else if (m.piece === 'filler') { const foot = m.base * k, grown = m.layer < 0 ? bed : fill, up = Math.max(grown, .001); object.visible = grown > 0;   // the fillet on the board is gone before the package is clear of it
        object.position.y = foot + (m.y - foot) * up - drop; object.scale.y = m.tall * up; }
      else object.position.y = m.y - drop;
    }
    for (const o of lids) { o.visible = !hideTop && solid > .004; o.material.opacity = solid; o.material.depthWrite = solid > .5; o.castShadow = !!options.quality.shadows && !hideTop && solid > .5; }
    for (const [m, opacity, under, off] of veiled) { m.opacity = hideTop ? 0 : opacity * (under ? 1 - solid : 1) * (off ? 1 - lift * shut : 1); m.visible = m.opacity > .004; }   // (what is faded out must not leave its depth behind)
    rides.forEach((g, k) => { g.position.y = -dropAt(k, amount); });
    for (const [q, y] of glows) q.position.y = y + (surface() + .035 - (y - dropAt(lidLayer, amount))) * (hideTop ? shut : lift * shut);
    tokens.position.y = raise * lidShut(amount);
    for (const { object, base, least: low_, y = 0 } of standing) { const h = low_ + (1 - low_) * (tall - least) / (1 - least); object.scale.y = h; object.position.y = base + (y - base) * h; }
    mirror.shut.value = 1 - step(amount, .04, .6);
    stack.forEach((s, i) => { knotD[i * 2] = i ? dropAt(i - 1, amount) + (i === lidLayer ? low : 0) : 0; knotD[i * 2 + 1] = dropAt(i, amount); });
    const at = `${amount}|${lift}|${hideTop}`;
    if (at !== posed) { posed = at; for (const f of flowsOf) { f.warp = shut > 0 ? (columns.has(f) ? warpColumn : underPlate.has(f) ? warpData : warp) : null; f.rewarp(); } }
    spots.position.y = surface() + .006; spots.userData.shut = shut;
    layHalos();
    if (plate) seeThrough?.floor(under() > .5 ? lidTop() - UNDER_TOP - .01 : ground0, 'dataFlows');
    seeThrough?.(shut);
  };
  // the finish that depends on the layer: under the data and the heat the silicon stays dark ground for what is drawn on it
  // and an even light over all of it keeps every part of it readable (the I/O dies and the mold beside the memory carry no drawing of their own)
  const finish = lids.length ? { power: [1, 0, .04, .75], data: [.45, .03, .04, .7], heat: [.4, .2, 1, .5] } : { power: [1, 0, .04, 1], data: [.45, .03, .04, 1], heat: [.4, .2, 1, .8] };
  built.packageFinish = mode => { [mirror.gain.value, mirror.haze.value, mirror.glow.value, mirror.between.value] = finish[mode] ?? finish.power; spots.visible = mode === 'power' && spots.userData.shut > .5; spots.material.opacity = 2 * spots.userData.shut - 1; };
  const look = [-polished.max.x * .8, -polished.max.z * .8, polished.max.x * .8, polished.max.z * .8];
  // (with the memory picked, the light goes to the stack its pin stands on: the part looked at is never the dark one)
  const pin = built.hotspots?.hbm?.pos, stackAtPin = pin && polished.clampPoint(v.set(pin[0], 0, pin[2]).multiplyScalar(.9), new THREE.Vector3()); let aim = 0;
  beforeView(scene, camera => { if (mirror.shut.value > 0) followView(mirror, camera, C.dieTop - dropAt(dieLayer, amount), look.map((edge, i) => (stackAtPin ? edge + ((i % 2 ? stackAtPin.z : stackAtPin.x) - edge) * eased(aim) : edge)), .13 * (1 - aim)); });
  built.dressReflections = envFor => { mirror.map.value = envFor('mirror'); built.scene.userData.dressLid?.(envFor); };

  // Pins and part views ride their layers (as the Unreal build's PinOff and PinGoal do): picking a part leaves the
  // package as the reader set it (openOnPick: false) and frames the part where it sits. Tokens ride the dies, as their
  // sprites and anchor do. A pin whose part is under the lid stands on the lid until that is up.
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
      if (!(layer >= 0 && stack[layer].drop)) continue;
      const dropFor = q => (layer === lidLayer ? stack[layer].drop * (1 - q) : dropAt(layer, q)) + (id === 'hbm' ? sunk(q) : 0);
      const basePos = [...h.pos], hidden = UNDER_LID.has(id);
      const viewDesc = Object.getOwnPropertyDescriptor(h, 'view');
      const readView = viewDesc?.get ? () => viewDesc.get.call(h) : () => viewDesc?.value;
      Object.defineProperty(h, 'pos', {
        configurable: true, enumerable: true,
        get() {
          let y = basePos[1] - dropFor(amount);
          if (id === 'tokens') y += raise * lidShut(amount);
          else if (hidden && lids.length) y += metal() * Math.max(0, lidTop() + .04 - y);
          return y === basePos[1] ? basePos : [basePos[0], y, basePos[2]];
        },
      });
      if (viewDesc) Object.defineProperty(h, 'view', {
        configurable: true, enumerable: true,
        get() { return shiftView(readView(), dropFor(target)); },
      });
    }
  }
  const near = options.model.accel.id === 'h100' ? .8 : 1;         // H100's package is two thirds as wide as the others: the opening view comes nearer
  built.presentation = {
    startClosed: true, toggle: true, label: 'package', hidePins: false, openOnPick: false, ridePins: true,
    get explode() { return target; }, get amount() { return amount; }, get lidLift() { return lift; },
    get canHideTop() { return lids.length > 0 || options.state.mode === 'heat'; },
    get topLabel() { return lids.length ? 'lid' : 'spreader'; },
    get topHidden() { return hideTop; },
    setHideTop(on) { hideTop = !!on; apply(); },
    setExplode(value, { immediate = false } = {}) {
      if (!Number.isFinite(value)) return;
      target = Math.max(0, Math.min(1, value)); from = amount; time = 0;
      if (immediate) { amount = target; time = 1; }
      apply();
    },
    assembledCamera: { pos: [8.6, 5.4, 10.4].map((v, i) => (i === 1 ? .5 + (v - .5) * near : v * near)), target: [0, 0.5, 0] },
  };
  built.powerDrawParent = rides[dieLayer];                       // the power layer's glow lies on the dies and closes with them
  const eased = q => q * q * (3 - 2 * q), update = built.update;
  built.update = (t, dt) => {
    const result = update?.(t, dt), tick = Math.max(0, dt || 1 / 60) / 1.2;
    if (!seeThrough && built.flowRibbons) { seeThrough = xrayFlows(built, { layers: { flows: 0 }, floor: ground0, plain: plate ? { dataFlows: under } : {} }); apply(); }
    seeThrough?.sync();
    layHalos();
    const aimed = options.state.selected === 'hbm' ? 1 : 0; if (aim !== aimed) aim = options.quality.reduced ? aimed : aim + Math.sign(aimed - aim) * Math.min(tick, Math.abs(aimed - aim));
    const want = lids.length && UNDER_LID.has(options.state.selected) ? 1 : 0;
    if (want !== liftTo) { liftTo = want; liftFrom = lift; liftTime = options.quality.reduced ? 1 : 0; if (liftTime) { lift = want; apply(); return true; } }
    if (amount === target && lift === liftTo) return result;
    if (lift !== liftTo) { liftTime = Math.min(1, liftTime + tick); lift = liftTime === 1 ? liftTo : liftFrom + (liftTo - liftFrom) * eased(liftTime); }
    if (amount !== target) { time = Math.min(1, time + tick); amount = time === 1 ? target : from + (target - from) * eased(time); }
    apply();
    return true;
  };
  apply();
  scene.userData.packageStackBuilt = { layers: stack.map(s => s.id), movers: movers.length, divided };
}
export const rackBuilder = { preload: ({ model }) => preloadCompute('rack', model), build: options => build('rack', rack, options) };
export const trayBuilder = { preload: ({ model }) => preloadCompute('tray', model), build: options => build('tray', tray, options) };
export const chipBuilder = { preload: ({ model }) => preloadCompute('chip', model), build: options => build('chip', chip, options) };
