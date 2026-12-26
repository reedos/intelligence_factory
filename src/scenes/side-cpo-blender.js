// Blender authors every physical mesh. The native scene remains the source of
// runtime signal paths, hotspots, labels and schematic registration guides.
import { gltfLoader } from './gltf-loader.js';
import { build as buildDiagram } from './side-cpo.js';
import { engineLayout, CPO_VARIANTS, RING_DETAIL, BAILLY } from './side-geometry.js';
import { ringEicTex, eicMzmTex, mzmSubstrateTex } from './cpo-variants.js';
import { THREE, eicBondTex } from './side-kit.js';
import { hardwareBounds } from '../app/housing-frame.js';
import { directLink } from './link-art-direction.js';
import { attachFlowRibbons } from '../flow-ribbons.js';
import { filmFor } from '../flow-film.js';
import { xrayFlows } from './closed-flows.js';
import { paintBoards } from './board-atlas.js';

let source, pending;
export function preload() {
  if (source) return Promise.resolve(source);
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/cpo-hardware.glb?v=41`)
    .then(gltf => { source = gltf.scene; return source; })
    .catch(error => { pending = undefined; throw error; });
}

// Representative die faces painted at runtime onto the GLB's 0-1 top-face UVs.
// Not floorplans: dark silicon and a seal ring. The ring view's EIC face (cpo-variants.js)
// is drawn on the exploded detail only; the eighteen packaged engines show a die's back.
const srgb = v => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2));
function paintFace(W, H, shade) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const blocks = Array.from({ length: (H >> 4) + 1 }, () => Array.from({ length: (W >> 4) + 1 }, rnd));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = shade(x / W, y / H, Math.min(x, W - 1 - x, y, H - 1 - y), blocks[y >> 4][x >> 4], x, y), i = (y * W + x) * 4;
    img.data[i] = srgb(c[0]); img.data[i + 1] = srgb(c[1]); img.data[i + 2] = srgb(c[2]); img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 4;
  return tex;
}
// Bare switch die back: ground-silicon sheen, faint grind arcs and a seal ring.
// No part mark: nothing published identifies the die face.
function asicFace() {
  return paintFace(512, 512, (u, v, e) => {
    if (e <= 6) return [.02, .03, .045];
    if (e < 10) return [.15, .17, .19];
    const r = Math.hypot(u - 1.6, v + .4), grind = .011 * Math.sin(r * 900) * Math.sin(r * 37);
    const sheen = .05 * Math.max(0, 1 - Math.hypot(u - .3, v - .3) * 1.3);
    return [.024 + sheen + grind, .042 + sheen + grind, .07 + sheen * 1.2 + grind];
  });
}
// Motherboard soldermask, tiled at about 1 cm: grain, faint generic trace
// relief and via dots. Generic board texture, not a routing drawing.
function boardFace() {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const vias = Array.from({ length: 22 }, () => [rnd() * 256, rnd() * 256]);
  const rows = Array.from({ length: 9 }, () => [Math.floor(rnd() * 256), rnd() * 256, rnd() * 256]);
  const tex = paintFace(256, 256, (u, v, e, block, x, y) => {
    let k = (block - .5) * .012;
    for (const [ry, a, b] of rows) if (Math.abs(y - ry) < 1.5 && x > Math.min(a, b) && x < Math.max(a, b)) k += .03;
    for (const [vx, vy] of vias) { const d = Math.hypot(x - vx, y - vy); if (d < 4) k += d < 2 ? -.012 : .09; }
    return [.018 + k * .6, .061 + k, .054 + k * .9];
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(13.6, 13.6);
  return tex;
}
// One stripe per fiber across a data ribbon: a neutral jacket with dark seams, and one accent fiber (cyan transmit,
// magenta receive) so the two directions stay apart without candy stripes.
const JACKET = [.55, .58, .62];
function ribbonStripes(accent) {
  const tex = paintFace(64, 4, (u, v, e, block, x) => {
    const f = ((x % 8) + .5) / 8, color = x < 8 ? accent : JACKET;
    if (x % 8 === 0) return color.map(c => c * .08);
    const k = .12 + .38 * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2));
    return color.map(c => c * k);
  });
  tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter;
  return tex;
}
const RIBBONS = { 'Transmit ribbon': [.37, .80, .90], 'Receive ribbon': [.82, .37, .66] };

export function build(args) {
  if (!source) throw new Error('CPO hardware preload required');
  const asset = source.clone(true), geometries = new Map(), materials = new Map();
  let meta;
  asset.traverse(node => {
    if (node.userData.ifx) meta = JSON.parse(node.userData.ifx);
    if (!node.isMesh) return;
    if (!geometries.has(node.geometry)) geometries.set(node.geometry, node.geometry.clone());
    node.geometry = geometries.get(node.geometry);
    const clone = original => {
      if (!materials.has(original)) {
        const copy = original.clone();
        // The source uses material-only meshes; keep texture ownership safe if
        // later revisions add maps, since stage disposes every built scene.
        for (const [k,v] of Object.entries(copy)) if (v?.isTexture) copy[k] = v.clone();
        if (copy.transparent) copy.depthWrite = false;
        materials.set(original,copy);
      }
      return materials.get(original);
    };
    node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material);
    node.castShadow = !!args.quality.shadows && !(Array.isArray(node.material) ? node.material.some(m=>m.transparent) : node.material.transparent);
    node.receiveShadow = !!args.quality.shadows;
  });
  const engines = engineLayout();
  if (meta?.units !== 'm' || meta.engineCount !== engines.length || meta.subassemblyCount !== 6
    || String(meta.engineVariants) !== String(CPO_VARIANTS)
    || engines.some((e,i)=>Math.abs(meta.enginesCm[i][0]-e.x)>1e-5 || Math.abs(meta.enginesCm[i][1]-1.65)>1e-5 || Math.abs(meta.enginesCm[i][2]-e.z)>1e-5)) {
    throw new Error('CPO asset does not match the technical layout');
  }
  asset.scale.setScalar(100); asset.name = 'Blender CPO complete hardware';
  let asicMaterial, copperMaterial;
  asset.traverse(node => {
    if (!node.isMesh) return;
    if (node.material.name === 'Switch ASIC silicon') asicMaterial = node.material;
    if (node.material.name === 'Electrical copper') copperMaterial = node.material;
  });
  if (!asicMaterial) throw new Error('CPO asset is missing its authored switch ASIC');
  if (!copperMaterial) throw new Error('CPO asset is missing its authored electrical copper');
  asicMaterial.emissive.set(0xff6a1a);
  if (!asicMaterial.map) { asicMaterial.map = asicFace(); asicMaterial.needsUpdate = true; }
  asset.traverse(node => {
    if (node.isMesh && node.material.name === 'Midnight laminate' && !node.material.map) {
      const m = node.material; m.map = boardFace(); m.bumpMap = m.map; m.bumpScale = .6; m.color.set(0xffffff); m.needsUpdate = true;
    }
  });
  // the motherboard's painted board (board-atlas.js) replaces that plain face where a page can load it
  paintBoards(asset, 'cpo', n => n === 'Midnight laminate', { ownUv: true });
  // The engine details' faces: the ring view's EIC and the Mach-Zehnder view's EIC (its driver blocks over the
  // electrode segments). One texture each.
  // The ring view's 18 packaged engines show what a packaged die shows, its back: bare silicon, a soft mirror with
  // no picture (Reed, 12/13/2026, after a comparison with photos of real die backs: NVIDIA's own package photo and
  // a bare NVIDIA die). The colour is polished silicon's own reflectance at 650 / 550 / 450 nm, in linear light;
  // the studio's light gives it its cast, as a room does a real die. The enlarged engine detail keeps the face the
  // cards explain ("leave the zoomed in view of the light engine as is with its constituent components in view").
  // The Broadcom-style package's eight tiles the same, the same evening (Reed: "Can we make the light engines look
  // more like real silicon? The ones that are surrounding the switch. The standalone one for closeup we can maintain
  // the look that shows it's constituent components"): from above a tile shows its photonic die's back, the die
  // being flip-chipped face down on the fan-out layer, and the electronic die embedded in that layer is silicon too.
  // Until then both wore the floor plan the lifted-out tile explains.
  // Roughness .3 until 12/25/2026: a full mirror that tight sent a lamp straight to the switch-chip view, and three
  // engines burned out white with a halo. The colour is unchanged; the reflection is spread wider and stays below the
  // bloom's threshold (keepSilicon).
  const DIE_BACK = { color: [.345, .368, .419], metalness: 1, roughness: .42 };
  const keepSilicon = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
    '#include <lights_fragment_end>\nreflectedLight.directSpecular *= min(1.0, 0.5 / max(max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g), max(reflectedLight.directSpecular.b, 1e-4)));'); };
  const DIE_BACKS = new Set(['Electronic die face', 'MZM photonic die face', 'MZM electronic die face']);
  const faceMaps = {
    'Detail electronic die face': ringEicTex(),
    'Detail MZM electronic die face': eicMzmTex(),
    // the Broadcom-style package's build-up layers: solder mask, pour, lanes, pads and silkscreen (12/12/2026)
    'Organic build-up layers': mzmSubstrateTex(!!args.quality.mobile),
  };
  asset.traverse(node => {
    const face = node.isMesh && node.material.name;
    if (faceMaps[face] && !node.material.map) {
      const m = node.material, map = faceMaps[face]; m.map = map; m.bumpMap = map; m.bumpScale = .25; m.color.set(0xffffff); m.needsUpdate = true;
    }
    if (DIE_BACKS.has(face) && !node.material.userData.dieBack) {
      const m = node.material; m.color.setRGB(...DIE_BACK.color); m.metalness = DIE_BACK.metalness; m.roughness = DIE_BACK.roughness;
      m.userData.dieBack = true; m.needsUpdate = true;
    }
    if (face === 'Detail EIC hybrid-bond face' && !node.material.map) {
      node.material.map = eicBondTex(); node.material.color.set(0xffffff); node.material.needsUpdate = true;
    }
    const lane = node.isMesh && RIBBONS[node.material.name];
    if (lane && !node.material.map) {
      const m = node.material, tex = ribbonStripes(lane);
      m.map = tex; m.emissiveMap = tex; m.color.set(0xffffff); m.emissive.set(0xffffff); m.emissiveIntensity = .2; m.needsUpdate = true;
    }
  });
  const built = buildDiagram({ ...args, authoredHardware: true, authoredAsicMaterial: asicMaterial });
  // Include the entire off-package callout and its fiber ends at desktop widths. Each variant's pos
  // keeps the same offset from target the hand-placed single camera this replaces used (so 'ring',
  // the default, opens on an unchanged frame), but target now orbits that variant's own hardware
  // bounding-box centre (tools/orbit-center.mjs) instead of a point hand-placed beside the package.
  // side-cpo.js's own `camera` is a getter keyed on the same `built.variant.kind`; redefine it here
  // rather than assigning into it, since buildDiagram's native `built.camera` is itself a getter.
  // 10/30/2026 (hardware audit): the NVIDIA-style laser modules are now OSFP-size, about 10 cm long, so the ring view
  // orbits a centre further right and stands back a little to keep them in frame; the Broadcom-style view's sixteen
      m.onBeforeCompile = keepSilicon; m.customProgramCacheKey = () => 'ifx-cpo-die-back';
  // smaller modules reach less far. Offsets from target scaled from the cameras these replace.
  const CPO_CAMERA = {
    ring: { pos: [1.2, 28.8, 36.2], target: [1.2, 1.17, -1.42], portrait: { pos: [18.2, 31.3, 29.6], target: [1.2, 1.17, -1.42] } },
    mzm: { pos: [-1.6, 27.17, 32.3], target: [-1.6, 1.17, -1.71], portrait: { pos: [14.4, 29.47, 26.3], target: [-1.6, 1.17, -1.71] } },
  };
  Object.defineProperty(built, 'camera', { configurable: true,
    get: () => ({ ...CPO_CAMERA[built.variant.kind], near: 0.05, far: 500, min: 2, max: 90 }) });
  built.scene.add(asset);
  // The inspection layers' rendering notes (x-ray slabs, translucent ASIC, cold plate or heat sink) live in the
  // 'Model boundaries and scale' text (SCOPE below), not as captions in the scene.
  directLink({ built, model: asset, kind: 'cpo', quality: args.quality, state: args.state });
  // Keep machined highlights crisp while the animated signal cores still bloom.
  Object.assign(built.look, { bloom: .54, threshold: 1.7, envIntensity: .7, exposure: 1.0 });
  // X-ray plate and heat sink: a view-angle rim keeps the translucent sheet readable face-on
  // and under bloom, instead of vanishing over the glowing die.
  asset.traverse(node => {
    if (!node.isMesh || !['Cutaway cold plate', 'Cutaway heat sink', 'Heat sink fins'].includes(node.material.name)) return;
    const m = node.material;
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
        `float ifxRim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
        diffuseColor.a = clamp(diffuseColor.a + ifxRim * 0.3, 0.0, 1.0);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'ifx-cpo-plate-rim';
  });
  // Each design's cooling: NVIDIA-style a cold plate with coolant pipes; Broadcom-style a heat sink.
  const cooling = { ring: asset.getObjectByName(meta.coolingGroups.ring), mzm: asset.getObjectByName(meta.coolingGroups.mzm) };
  if (!cooling.ring || !cooling.mzm) throw new Error('CPO mechanical asset is missing its cooling assemblies');
  const plate = cooling.ring;
  // The slabs over the ring design's package traces, x-rayed in Data and Power: its switch-chip substrate and its six
  // socket interposers (one per subassembly, as NVIDIA shows; until 10/30/2026 one shared silicon interposer). Each
  // has its own Blender material; the clone keeps the inspection treatment private to this build so no optical chip
  // is ever ghosted with it.
  // The Broadcom-style package is not x-rayed at all since 12/12/2026 (Reed: "everything seems like its floating in
  // air"): its build-up layers were a sheet drawn 3.6 mm above the substrate and shown at 10 %, and in Power the board
  // and the substrate went to 16 % too, so the tiles and the die stood on nothing. Its traces now run on top of the
  // build-up layers, which stand on the substrate (BAILLY_STACK), and the supply paths that come up from under the
  // board show through the solid package dimmed instead (seeThrough below, as the closed levels do).
  const slabs = ['CPO_RING_PACKAGE__Socket_interposer', 'CPO_RING_PACKAGE__Switch_ASIC_substrate'].map(name => asset.getObjectByName(name));
  if (slabs.some(slab => !slab?.isMesh)) throw new Error('CPO hardware is missing its socket interposers or chip substrate');
  if (!asset.getObjectByName('CPO_MZM_PACKAGE__Organic_build-up_layers')?.isMesh) throw new Error('CPO hardware is missing its build-up layers');
  for (const slab of slabs) slab.material = slab.material.clone();
  // Power arrives from below the board. An explicitly labeled inspection view
  // reveals those existing paths through selected stack layers; moving the
  // routes above the package would invent a different power connection.
  const powerLayers = [];
  // (each design has its own switch die since 12/04/2026: NVIDIA's wider than deep, the Broadcom-style one square)
  // (the ring design's board runs on to its front panel since 12/13/2026: that length goes with the motherboard)
  for (const name of ['CPO_BOARD__Midnight_laminate', 'CPO_ELS__Midnight_laminate', 'CPO_PACKAGE__Package_ceramic', 'CPO_DIES__Switch_ASIC_silicon', 'CPO_MZM_DIES__Switch_ASIC_silicon']) {
    const mesh = asset.getObjectByName(name);
    if (!mesh?.isMesh) throw new Error(`Missing CPO power inspection layer: ${name}`);
    if (mesh.material !== asicMaterial) mesh.material = mesh.material.clone();
    powerLayers.push({ mesh, material: mesh.material, castShadow: mesh.castShadow,
      opacity: mesh.material.opacity, transparent: mesh.material.transparent, depthWrite: mesh.material.depthWrite });
  }
  const pipeMaterials = new Map(), pipeMeshes = [];
  plate.traverse(object => {
    if (!object.isMesh) return;
    const mats = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of mats) if (/^(Supply|Return) coolant pipe$/.test(material.name)) {
      pipeMaterials.set(material, { transparent: material.transparent, opacity: material.opacity, depthWrite: material.depthWrite });
      pipeMeshes.push([object, object.castShadow]);
    }
  });
  let showPlate = false, dirty = false;
  const syncPlate = () => {
    const kind = built.variant.kind, heat = args.state.mode === 'heat', visible = showPlate || heat;
    const power = args.state.mode === 'power' && kind === 'ring';   // the Broadcom-style package stays solid
    for (const layer of powerLayers) {
      const transparent = power || layer.transparent;
      if (layer.material.transparent !== transparent) { layer.material.needsUpdate = true; dirty = true; }
      layer.material.transparent = transparent;
      layer.material.opacity = power ? (layer.material === asicMaterial ? .58 : .16) : layer.opacity;
      layer.material.depthWrite = power ? false : layer.depthWrite;
      layer.mesh.castShadow = layer.castShadow && !power;
    }
    const electrical = args.state.mode === 'data' || args.state.mode === 'power';
    for (const slab of slabs) {
      const m = slab.material;
      if (m.transparent !== electrical) { m.needsUpdate = true; dirty = true; }
      m.transparent = electrical; m.opacity = electrical ? .1 : 1; m.depthWrite = !electrical;
      slab.castShadow = !!args.quality.shadows && !electrical;
    }
    // The wide package-trace bus reads thin next to the bright green data streams it carries once the build-up
    // layer goes to x-ray above: a small emissive lift keeps the copper legible between the moving pulses without
    // turning it green itself. Power and heat keep the plain, unlit copper.
    // Halved 10/02/2026 (Reed/Opus review): with the mzm package's 16 real lane segments this close together, the
    // emissive lift plus ribbonIntensity read as a yellow haze rather than a legible bus, worst on phone. Shared
    // with the ring package's own traces, which stay legible at the lower level too.
    const dataOn = args.state.mode === 'data';
    copperMaterial.emissive.set(dataOn ? 0xd98a4a : 0x000000);
    copperMaterial.emissiveIntensity = dataOn ? 0.175 : 0;
    for (const [material, original] of pipeMaterials) {
      const transparent = heat || original.transparent;
      if (material.transparent !== transparent) { material.needsUpdate = true; dirty = true; }
      material.transparent = transparent;
      material.opacity = heat ? 0.16 : original.opacity;
      material.depthWrite = heat ? false : original.depthWrite;
    }
    for (const [mesh, castShadow] of pipeMeshes) mesh.castShadow = heat ? false : castShadow;
    for (const [object, on] of [[cooling.ring, visible && kind === 'ring'], [built.coolingHardware, visible && kind === 'ring'], [cooling.mzm, visible && kind === 'mzm']]) {
      dirty ||= object.visible !== on; object.visible = on;
    }
  };
  Object.defineProperties(built.inspection, {
    covers: { get: () => showPlate || args.state.mode === 'heat' },
    coversForced: { get: () => args.state.mode === 'heat' },
    hasCovers: { value: true }, coverLabel: { get: () => built.variant.kind === 'mzm' ? 'heat sink' : 'cold plate' },
  });
  built.inspection.setCovers = value => { showPlate = !!value; syncPlate(); };
  const SCOPE = {
    ring: `Six groups of three engines, counts NVIDIA’s, laid out as NVIDIA’s package photo and Hot Chips 2025 render show them: a pinwheel of subassemblies round the switch chip, which is wider than deep with its long edges toward the pairs, the two of a pair in one line, each about 0.9 of the substrate’s width long, its three engines in a row in its outer half, each subassembly on its own socket interposer and under its own metal lid (Open package lifts the lids). Absolute sizes and the mechanics are representative. Package layers and the cold plate are separated for inspection. Data and Power show the chip’s substrate and the socket interposers in x-ray to expose buried electrical routes; they are not transparent. Power shows the board and package ceramic in x-ray, with the ASIC partially translucent so its footprint and the schematic supply paths from below remain visible. Each engine’s 16 data fibers run as two ribbons to a connector at the package edge and from there as one thin cable, in a flat clamped bundle along each side of the package, to its two MPO ports on the front panel: 36 of the switch’s 144 ports are drawn, under the laser modules as on NVIDIA’s own front panel, and the cables run under the modules’ deck. Which ports serve which engine, the cable routes and their clamps are representative. Moving light is shown on one transmit and one receive path per engine; every port carries both directions. Separate lower amber fibers supply laser light from OSFP-size laser modules at the front panel, which lie on a deck over the board and the cables (representative). Each engine’s fibers couple through a micro-lens array on top of its photonic die, as NVIDIA shows (surface coupling); the lens and fiber-block shapes and the fiber routing are representative. Heat view shows the cold plate and coolant pipes in x-ray so their internal flow is visible; the fin channels inside the plate are representative. Power and data marks show direction, not lane counts, speed or watts; heat streams are sized by each part’s assumed watts on the site’s log heat scale (each 10× in power is 5× the motion). Electrical and heat motion across display gaps is schematic. The separate engine detail is enlarged ${RING_DETAIL.s}×, with its rings drawn larger than their true size: its EIC/PIC faces are bonded in hardware, and its dashed leader identifies the enlarged engine. Each driver block sits over its ring and each TIA over its photodiode; the electronic die’s other blocks are representative.`,
    mzm: `Representative Mach-Zehnder package, following Broadcom’s 51.2T TH5-Bailly as its Hot Chips 2024 slides show it: eight engine tiles, two off each edge of the switch die and facing it, counts Broadcom’s; each tile a photonic die on top of a fan-out layer that embeds its electronic die, with through-mold vias beside it; sixteen pluggable laser modules at the front panel. In the package each tile shows what it shows in hardware, its photonic die’s bare silicon back (the die is flip-chipped face down); the lifted-out tile shows its circuits. Tile sizes, the tile floorplan, the laser modules’ size and the fiber routing are representative. The package is drawn solid: the eight tiles and the switch die stand on the organic build-up layers, whose top routing layer carries the lanes shown (16 of each tile’s 128 pairs), and the build-up layers stand on the package substrate; their thickness, the capacitors and the surface art are representative. The package’s lid follows Broadcom’s photo of the package: a nickel-plated plate with a window over the switch die, a mounting lobe to each corner and a clear cover over each side’s two engines (Open package lifts it off), each tile’s cable leaving through a slot in its cover’s outer wall; its sizes, the slots, screws and finish are representative, and no maker’s mark is drawn. Power shows the supply paths, which come up from under the board, dimmed through the package. The laser modules sit in a two-tier cage on the board at the front panel; the cage is representative and drawn as an open frame so the modules stay in view. Each tile’s 16 transmit and 16 receive fibers leave its fiber connector as one cable, which fans out behind the front panel to the tile’s 16 duplex LC ports, drawn as a block of four rows of four over its two laser modules: 128 ports in all, Broadcom’s count. The cables lie on the package substrate’s rim and cross the top of the laser cage; their routes, their clamps and which ports serve which tile are representative. On the cables, moving light is shown on one transmit and one receive path per tile; every port carries both directions; two amber fibers beside each cable bring laser light from the laser modules, into the same connector as the data fibers (which module feeds which engine, and how the laser fibers are routed, are not published). Heat view shows a finned heat sink in x-ray, because the reference system is air-cooled; its shape is representative. The separate tile detail is enlarged ${BAILLY.detail.s}×, with its bonded faces unfolded (the photonic die is drawn face up so its circuits show; in the package it is flip-chipped face down) and its fibers edge-coupled, and draws all 64 lanes each way, as sixteen 400G FR4 groups of four wavelengths (16 × 4 lanes × 100 Gb/s = 6.4 Tb/s): its electronic die lies under the electrical end, with each driver cell under its modulator’s electrode segments and each TIA under its photodiode, and the Mach-Zehnder arms run on past it. Drawn arm length is representative; real silicon Mach-Zehnder modulators run millimeters. Moving light is shown on three of the 64 lanes. Power and data marks show direction, not lane counts, speed or watts; heat streams are sized by each part’s assumed watts on the site’s log heat scale.`,
  };
  Object.defineProperty(built.inspection, 'scope', { get: () => SCOPE[built.variant.kind], configurable: true });
  const VIEWS = {
    ring: { label: `Engine detail · ${RING_DETAIL.s}×`, pos: [-10.7, 8.2, 1.8], target: [-11.7, 1.9, -8.4], portrait: { pos: [-10.7, 11, 6], target: [-11.7, 1.9, -8.4] } },
    mzm: { label: 'Tile detail · 3.5×', pos: [-11.6, 10.2, 3.2], target: [-12.6, 1.9, -8.4], portrait: { pos: [-11.6, 14, 8], target: [-12.6, 1.9, -8.4] } },
  };
  // The package with its laser modules, fitted to the clear view at any canvas shape (stage.js fitComponent): the box
  // spans the package, its fibers and cables, the front panel's ports and the modules out to their pull tabs. Since 10/30/2026 the NVIDIA-style modules are
  // OSFP-size, about 10 cm long, so a hand-placed camera no longer held them.
  const PACKAGE = {
    ring: { label: 'Package', pos: [11.6, 19.45, 26.0], target: [6.6, 1.5, .5], focus: [3, 2.6, 0], detailSize: [24.6, 3.3, 14.8] },
    mzm: { label: 'Package', pos: [9.4, 19.95, 26.0], target: [4.4, 2.0, .5], focus: [3, 2.6, 0], detailSize: [20.2, 4.3, 14.8] },
  };
  const views = {};
  Object.defineProperty(views, 'diagram', { get: () => ({ label: 'Complete diagram', ...built.camera }), enumerable: true });
  Object.defineProperty(views, 'package', { get: () => PACKAGE[built.variant.kind], enumerable: true });
  Object.defineProperty(views, 'detail', { get: () => VIEWS[built.variant.kind], enumerable: true });
  built.inspection.views = views;
  // Each design's authored meshes sit in its own groups (meta.variantGroups); the toggle shows one design's groups
  // and the scene's own flows and captions follow.
  const viewGroups = Object.fromEntries(CPO_VARIANTS.map(k => [k, meta.variantGroups[k].map(name => {
    const group = asset.getObjectByName(name);
    if (!group) throw new Error(`CPO asset is missing engine view group ${name}`);
    return group;
  })]));
  // NVIDIA closes every optical subassembly under a plated-metal lid with mounting ears; the lids nest round the switch
  // chip and are the package's outside (its developer blog's photo; Hot Chips 2025, slide 13). They are their own group
  // in the model (CPO_OSA_LIDS, build-cpo.py). The level opens with the lids on, as the package is; Open package or the
  // V key lifts them off and fades them out, which is the cutaway this level always drew. Picking a part leaves the
  // lids and the cold plate as the reader set them (openOnPick: false; Reed, 12/12/2026; until then a pick lifted them).
  // The Broadcom-style package has its own lid since 12/13/2026 (Reed, with Broadcom's photo of TH5-Bailly: "Can you
  // package it closer and with a cover like the th5 looks?"): one nickel-plated plate with a window over the switch
  // die and a clear cover over each side's two engines (CPO_MZM_LID, cpo-mzm-parts.py). It opens and closes with the
  // same control. The lids' materials are copies: screws and recesses share theirs with the rest of the model, and a
  // fading lid must not fade those. The clear covers keep their own see-through look while the lid is on: a cover is
  // a block of acrylic, frosted on its walls and round the edge of its top and polished clear in a window over the
  // engines (CLEAR below; until the evening of 12/13/2026 a milky see-through rim and an all but invisible pane, which
  // read as plastic tubs: Reed, "these covers don't look good at all"). The plate's finish is set here too, against Broadcom's
  // photo under this level's lights: satin nickel, warm and mid-grey (as exported it blew out to white from above).
  // Until 12/15/2026 that finish never showed: the site's metal library (metal-library.js, applied after this code) gave
  // every nickel its one satin value, light and fully metallic, and the lid read paler and cooler than the photo. The
  // library now leaves this lid alone, and the finish is darker and warmer, as the photo reads (Reed picked a trial
  // against it: "1 looks good, but make it very slightly cooler"); within a few points of the photo's hue and lightness
  // from the photo's angle and up close.
  let applyLids = () => {}, presentationStep = () => false;
  const lidGroups = [asset.getObjectByName('CPO_OSA_LIDS'), asset.getObjectByName('CPO_MZM_LID')];
  if (lidGroups.every(Boolean)) {
    const LIFT = 0.016, lidMaterials = [], lidMeshes = [];       // 1.6 cm; the model is in metres under a x100 node
    const rest = lidGroups.map(lids => lids.position.y);
    const NICKEL = [/Package lid nickel/i, 0xaea195, { metalness: .85, roughness: .42 }];
    // [name, flat colour, flat look, draw order, acrylic look]. Acrylic, the frosted part: light passes through it
    // (three's transmission; `thickness` is in the model's metres), blurred, so what stands behind a wall shows as soft
    // shapes; it still writes depth, a solid block. The polished window: what is under it shows untouched, and the
    // window adds only what it mirrors of the room and the lamps (a black, glossy face blended additively: glass is
    // the scene behind it plus its reflection). It is not a second transmitting part, because one would not show the
    // cover's own far walls through it, nor the light paths. Phones keep the flat look: transmission draws the
    // level's solids a second time every frame.
    const acrylic = !args.quality.mobile;
    const CLEAR = [
      [/Engine cover clear pane/i, 0xdbeaf7, { opacity: .1, depthWrite: false, roughness: .05 }, 3,
        { color: 0x000000, roughness: .04, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }],
      [/Engine cover frosted rim/i, 0xa6bbd0, { opacity: .55, depthWrite: true, roughness: .35 }, 2,
        { color: 0xeef4fa, roughness: .4, transmission: .88, thickness: .004, ior: 1.49, attenuationColor: new THREE.Color(0xbcd6ea), attenuationDistance: .8, envMapIntensity: 1 }],
    ];
    for (const lids of lidGroups) lids.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone(); lidMeshes.push(o);
      const clear = CLEAR.find(([name]) => name.test(o.material.name) || name.test(o.name.replace(/_/g, ' ')));
      if (clear) {
        if (acrylic) o.material = new THREE.MeshPhysicalMaterial({ name: o.material.name, metalness: 0, side: THREE.FrontSide, ...clear[4] });
        else { o.material.color.setHex(clear[1]); Object.assign(o.material, { transparent: true, metalness: 0, side: THREE.FrontSide }, clear[2]); }
        o.renderOrder = clear[3]; o.castShadow = false;
      }
      else if (NICKEL[0].test(o.material.name)) { o.material.color.setHex(NICKEL[1]); Object.assign(o.material, NICKEL[2]); }
      lidMaterials.push({ m: o.material, opacity: o.material.opacity, transparent: o.material.transparent });
    });
    let amount = 1, target = 1, from = 1, time = 1;
    applyLids = () => {
      for (const o of lidMeshes) o.visible = amount < 1;                  // the group itself follows the design shown, as every group does
      lidGroups.forEach((lids, i) => { lids.position.y = rest[i] + LIFT * amount; });
      const fading = amount > 0 && amount < 1;
      for (const { m, opacity, transparent } of lidMaterials) {
        const see = transparent || fading;
        if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
        m.opacity = opacity * (fading ? 1 - amount * amount : 1);
      }
    };
    built.presentation = {
      startClosed: true, label: 'package', hidePins: false, openOnPick: false,
      toggle: true,
      get explode() { return target; }, get amount() { return amount; },
      get assembledCamera() { return built.camera; },                     // closed or open, the level's own overview
      setExplode(value, { immediate = false } = {}) {
        if (!Number.isFinite(value)) return;
        target = Math.max(0, Math.min(1, value)); from = amount; time = 0;
        if (immediate) { amount = target; time = 1; }
        applyLids();
      },
    };
    presentationStep = dt => {
      if (amount === target) return false;
      time = Math.min(1, time + Math.max(0, dt || 1 / 60) / 1.0);
      const ease = time * time * (3 - 2 * time);
      amount = time === 1 ? target : from + (target - from) * ease;
      applyLids();
      return true;
    };
  }
  const setNative = built.variant.set;
  built.variant.set = next => {
    setNative(next);
    for (const k of CPO_VARIANTS) for (const group of viewGroups[k]) group.visible = k === built.variant.kind;
    applyLids();
    dirty = true; syncPlate();
  };
  built.variant.groups = viewGroups;
  // The overview fits each package's whole drawing inside the clear view at any canvas shape, as the module and link
  // levels do (stage.js housingFrame keeps the camera's direction and sets its distance): the hardware, the engine
  // detail, the laser modules out to their pull tabs and the captions in front. The hand-placed cameras were framed
  // for 24 mm laser stubs; the OSFP-size modules (10/30/2026) ran off the right edge. Captions count by their anchor
  // and line height only: on a phone they wrap to the screen, and their full one-line width shrank the hardware.
  const captionBox = (box, k) => {
    for (const s of built.scene.children) if (s.isSprite && s.userData.caption && s.position.z > 9 && (!s.userData.cpoVariant || s.userData.cpoVariant === k)) {
      const { x, y, z } = s.position, w = 1, h = s.scale.y;
      box.expandByPoint(new THREE.Vector3(x - w, y - h, z)).expandByPoint(new THREE.Vector3(x + w, y + h, z));
    }
    return box;
  };
  const overviewBounds = {};
  for (const k of CPO_VARIANTS) {
    for (const v of CPO_VARIANTS) for (const group of viewGroups[v]) group.visible = v === k;
    for (const c of Object.values(cooling)) c.visible = false;
    overviewBounds[k] = captionBox(hardwareBounds(asset), k);
  }
  Object.defineProperty(built, 'housingBounds', { configurable: true, get: () => overviewBounds[built.variant.kind] });
  built.variant.set(built.variant.kind);
  const viewSprites = built.scene.children.filter(o => o.isSprite && o.userData.cpoVariant);
  const update = built.update;
  built.update = (t, dt) => {
    const stepped = presentationStep(dt), changed = update(t, dt) || stepped; syncPlate();
    // captions that name another engine view's chips stay hidden whatever the annotation setting
    for (const sprite of viewSprites) if (!built.variant.spriteVisible(sprite)) sprite.visible = false;
    const moved = dirty; dirty = false; return moved || changed;
  };
  built.update(0, 0);
  built.scene.userData.authoredHardware = { kind: 'cpo', source: 'Blender', representative: true };
  attachFlowRibbons(built, { width: 1.8, glow: 4.5, brightness: 3.0, mobile: args.quality.mobile, film: filmFor(7) });
  // The Broadcom-style package in Power: its supply paths rise from under the board through a solid package, so
  // what the package hides is drawn again dimmed (closed-flows.js). The ring package keeps its x-ray layers.
  const seeThrough = xrayFlows(built);
  const seen = () => built.variant.kind === 'mzm' && args.state.mode === 'power' ? 1 : 0;
  { const ribboned = built.update; built.update = (t, dt) => { const moved = ribboned(t, dt); seeThrough(seen()); return moved; }; }
  seeThrough(seen());
  return built;
}
