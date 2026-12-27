// Opt-in Blender geometry behind the existing module scene contract. World unit = 1 cm.
// The asset is a representative layout, not a recovered production design. Exported
// routes describe visible conductors; chip-internal paths are omitted; contact breakout uses representative PCB layers.
import { gltfLoader } from './gltf-loader.js';
import { THREE, flow, laneFlow, setup, label, FLOW, COL } from './side-kit.js';
import { applyArtDirection, dressModuleParts } from './module-art-direction.js';
import { MODULE_VARIANTS, LRO_COLOR, inVariant, splitByZ, lroDieTop, lroIntro, lroPartCopy, dspMarkingTop } from './module-lro.js';
import { moduleLabel, moduleTier, moduleName, normSide } from './lid-labels.js';
import { keepEngine, meshPieces, useKit } from './module-engine.js';
import { useShell } from './module-shell.js';
import { attachFlowRibbons } from '../flow-ribbons.js';
import { filmFor } from '../flow-film.js';
import { finishKit } from './kit-finish.js';
import { tagHeat, balanceHeat, heatIntensity, PART_W } from '../heat.js';
import { hardwareBounds, componentView } from '../app/housing-frame.js';
import { footprint } from '../power-glow.js';
import { dropCurve, rideFlows, xrayFlows, lineThrough } from './closed-flows.js';
import { VOLT } from '../data.js';

let cached, pending;
const CM = 100;
const EXPLODED = {
  '01_BASE': [0, 0, 0], '02_BOARD': [0, 1.5, 0], '03_THERMAL': [0, 2.8, 0],
  '04_COVER': [0, 4, 0], '05_PULL_TAB': [0, 0, 0],
};
// Pin offsets from each exported anchor, cm. The driver pin sits at the driver's
// front-left corner (clear of its DRV marking) and the laser pin at the front of the
// laser row, so the two no longer touch at overview distance. The DSP pin sits on the
// substrate margin in front of the die, off the die's printed marking.
const PIN_OFFSET = {
  driver: [-0.22, 0, 0.24], lasers: [0.05, 0, 0.2], tia: [-0.2, 0, -0.23],
  dsp: [0.45, -0.03, 0.58],
};
const key = name => name.replace(/[\s_]+/g, ' ').trim().toLowerCase();
const cm = point => point.map(value => value * CM);

export function preload(url = `${import.meta.env?.BASE_URL || '/'}models/osfp-module-runtime.glb?v=housing1226`) {
  if (cached) return Promise.resolve(cached);
  if (!pending) pending = gltfLoader().loadAsync(url).then(gltf => {
    cached = gltf;
    return gltf;
  }).catch(error => { pending = undefined; throw error; });
  return pending;
}

// Stage disposes scene geometry, materials and textures when scenarios change. Each
// build owns its GPU resources; the preloaded source remains safe to build again.
function cloneAsset(source) {
  const copy = source.clone(true), geometries = new Map(), materials = new Map(), textures = new Map();
  const material = original => {
    if (!materials.has(original)) {
      const result = original.clone();
      for (const [name, value] of Object.entries(result)) if (value?.isTexture) {
        if (!textures.has(value)) textures.set(value, value.clone());
        result[name] = textures.get(value);
      }
      materials.set(original, result);
    }
    return materials.get(original);
  };
  copy.traverse(object => {
    if (object.geometry) {
      if (!geometries.has(object.geometry)) geometries.set(object.geometry, object.geometry.clone());
      object.geometry = geometries.get(object.geometry);
    }
    if (object.material) object.material = Array.isArray(object.material)
      ? object.material.map(material) : material(object.material);
  });
  return copy;
}

// The level opens the module of the end of the link the reader came from (lid-labels.js moduleTier). Switch side (the
// default): the 800G twin-port for H100 and GB200, the 1.6T twin-port for GB300, a 1.6T-class module of unpublished type
// for Vera Rubin; both twin-ports are finned OSFPs with eight lanes each way, so one drawing serves both. NIC side
// (the compute tray's cages): GB200's single-port 400G DR4 and GB300's single-port 800G DR4 are ONE DR4 engine of the
// same drawing, the second engine's lane parts removed (module-engine.js): four lanes each way, one MPO. H100 and Rubin
// carry one module at both ends. The captions, DSP marking and lid print follow the tier (evidence.js
// 'module-follows-scenario').
/** @param {{ quality: any, state: any, model?: any, side?: string }} options */
export function build({ quality, state, model: scenario, side: sideOption }) {
  if (!cached) throw new Error('Blender module must finish preload() before build().');
  const accel = scenario?.accel, side = normSide(sideOption), tier = moduleTier(accel, side), single = tier.lanes === 4;
  const scene = setup(quality, 9), model = cloneAsset(cached.scene);
  let metadata;
  model.traverse(node => {
    if (node.userData.ifx) metadata = typeof node.userData.ifx === 'string'
      ? JSON.parse(node.userData.ifx) : structuredClone(node.userData.ifx);
  });
  if (metadata?.version !== 1 || metadata.units !== 'm' || metadata.coordinates !== 'gltf-root-rest') {
    throw new Error('Blender module requires version 1 IFX route metadata in glTF-root-rest metres.');
  }
  // the side's shell (module-shell.js): the finned twin-port at the switch, 116.0 mm; flat-top and 107.8 mm at the NIC
  const shell = useShell(model, metadata, side);
  finishKit(model);
  const objects = new Map();
  model.traverse(object => {
    objects.set(key(object.name), object);
    if (object.isMesh) { object.castShadow = !!quality.shadows; object.receiveShadow = !!quality.shadows; }
    if (object.isLight || object.isCamera || /studio[ _]floor/i.test(object.name)) object.visible = false;
  });
  const object = name => {
    const found = objects.get(key(name));
    if (!found) throw new Error(`Blender module is missing semantic group: ${name}`);
    return found;
  };
  // the parts kit in the asset (real MPO receptacles, ferrules, the pull tab): its stand-ins are hidden
  useKit(model);
  const routes = new Map(metadata.routes.map(route => [route.name, route]));
  // a single-port NIC module is engine 1 alone: lanes 0-3 and the first MPO, the other engine's parts removed
  if (single) keepEngine(model, metadata, 1);
  model.scale.setScalar(CM);
  for (const [name, offset] of Object.entries(EXPLODED)) object(name).position.set(...offset.map(v => v / CM));
  scene.add(model);
  model.updateMatrixWorld(true);
  const breakoutWindows = [];
  model.traverse(node => {
    if (node.userData.pcbBreakoutWindow && node.material) {
      node.material.transparent = true; node.material.depthWrite = false;
      node.castShadow = false; breakoutWindows.push(node);
    }
  });
  const matched = typeof location !== 'undefined' && new URLSearchParams(location.search).get('finish') === 'matched';
  const { setLabelLpo, labelText, ...art } = matched ? {} : applyArtDirection({ scene, model, quality, accel, side });
  if (!matched) dressModuleParts(model);
  const look = matched ? undefined : { ...art, grain: 0.008, vignette: 0.22 };
  let amount = 1, targetAmount = 1, startAmount = 1, assemblyTime = 0;
  const assemblyObjects = Object.entries(EXPLODED).map(([name, offset]) => [object(name), offset]);

  // Overlays use centimetres in the same resting coordinate frame as the asset.
  // Their assembly translation matches the model; no Blender timeline is needed.
  const boardOverlay = new THREE.Group();
  boardOverlay.name = 'Blender module board overlays';
  boardOverlay.position.set(...EXPLODED['02_BOARD']); scene.add(boardOverlay);
  const flows = [], dataFlows = [], heatFlows = [], dspOnly = new Set(), lpoOnly = new Set();
  const lists = { power: flows, data: dataFlows, heat: heatFlows };
  let lpo = false, kind = 'dsp';   // kind: 'dsp' | 'lro' | 'lpo' (module-lro.js)
  const sourceRoute = name => {
    const route = routes.get(name);
    if (!route || route.assembly !== '02_BOARD' || route.points?.length < 2) {
      throw new Error(`Blender module is missing a board route: ${name}`);
    }
    return route.points.map(cm);
  };
  const addFlow = ({ id, source = null, points, mode = 'data', kind, variant = 'common', from, to,
    reverse = false, assembly = '02_BOARD', voltage, options }) => {
    const path = (source ? sourceRoute(source) : points).map(p => [...p]);
    if (reverse) path.reverse();
    const cls = voltage || ({ electrical: 'eth', power: 'core', heat: 'hot' })[kind] || kind;
    const style = ({ electrical: FLOW.elec, tx: FLOW.light, rx: FLOW.light, cw: FLOW.cw,
      power: FLOW.power, heat: FLOW.heat, air: FLOW.heat })[kind];
    // Put the glow into moving signals while keeping Studio's subdued static
    // materials and high bloom threshold. Smaller cores preserve lane separation.
    const finish = matched ? {} : { size: style.size * (kind === 'cw' ? 0.7 : 0.8), k: style.k * 1.35, trailR: 0.0045, trailK: 0.25 };
    // Power rails read as dimly as the light paths once did: give them a lit trace and
    // more frequent pulses so the power layer carries the same visual weight. The pulse
    // gain is capped below bloom blow-out where the white sub-volt rails converge on the
    // converters and the DSP.
    if (!matched && kind === 'power') Object.assign(finish, { size: style.size * 0.9, k: style.k * 1.55, count: 6, trail: true, trailR: 0.009, trailK: 0.5 });
    const f = flow(path, cls, { ...style, ...finish, ...options });
    // Diagnostics describe real runtime paths, including their physical source.
    f.route = { id, source, assembly, mode, kind, variant, from, to,
      direction: reverse ? 'reverse' : 'forward', points: path };
    lists[mode].push(f);
    if (variant === 'dsp') dspOnly.add(f);
    if (variant === 'lpo') lpoOnly.add(f);
    (assembly ? boardOverlay : scene).add(f.group);
    return f;
  };

  // A bus: all of a stage's lanes as ONE instanced LaneFlow (one draw call however many lanes), each lane's pulses
  // confined to its own conductor. `sources` name exported routes, one per lane; the data layer carries one bus per
  // class (TX electrical, RX electrical, TX optical, RX optical, laser light, LPO bypass) instead of a flow per lane.
  const addBus = ({ id, sources, kind, variant = 'common', from, to, reverse = false, assembly = '02_BOARD', count }) => {
    const lanes = sources.map(group => (Array.isArray(group) ? group : [group]).flatMap(name => sourceRoute(name)));
    const paths = lanes.map(points => { const path = points.map(p => [...p]); if (reverse) path.reverse(); return path; });
    const cls = ({ electrical: 'eth' })[kind] || kind;
    const style = ({ electrical: FLOW.elec, tx: FLOW.light, rx: FLOW.light, cw: FLOW.cw })[kind];
    const f = laneFlow(paths, cls, { ...style, count: count ?? (kind === 'electrical' ? 2 : 3), size: style.size * (kind === 'cw' ? 0.7 : 0.8),
      k: style.k * 1.1 });
    f.ribbonIntensity = 0.6;
    f.route = { id, sources, assembly, mode: 'data', kind, variant, from, to, lanes: paths.length,
      direction: reverse ? 'reverse' : 'forward', points: paths[0] };
    dataFlows.push(f);
    if (variant === 'dsp') dspOnly.add(f);
    if (variant === 'lpo') lpoOnly.add(f);
    boardOverlay.add(f.group);
    return f;
  };

  // All the lanes per direction carry animated samples (eight on the twin-port, four per DR4 engine; four on the NIC
  // side's single engine), one instanced bus per class. Each pulse stays on its exported conductor, and no flow runs
  // on a removed lane. Processing inside opaque chips is not represented as a fictitious exposed wire between their
  // input/output pins, so the host and engine copper stay separate buses.
  const L8 = Array.from({ length: tier.lanes }, (_, i) => i), num = i => String(i + 1).padStart(2, '0');
  const LASERS = Array.from({ length: tier.lanes / 2 }, (_, i) => i);   // each laser feeds two modulators
  for (const rx of [false, true]) {
    const prefix = rx ? 'RX' : 'TX', from = rx ? 'tia' : 'dsp', to = rx ? 'dsp' : 'driver';
    addBus({ id: `${prefix}-host`, sources: L8.map(i => `${prefix} host copper ${i} -1`), kind: 'electrical',
      variant: 'dsp', from: rx ? 'dsp' : 'fingers', to: rx ? 'fingers' : 'dsp', reverse: rx });
    addBus({ id: `${prefix}-engine`, sources: L8.map(i => `${prefix} engine copper ${i} -1`), kind: 'electrical',
      variant: 'dsp', from, to, reverse: rx });
  }
  addBus({ id: 'TX-bond', sources: L8.map(i => [`Driver bond ${i + 1}`, `TX RF feed ${i + 1}`]), kind: 'electrical', from: 'driver', to: 'mzm' });
  addBus({ id: 'RX-bond', sources: L8.map(i => `TIA bond ${i + 1}`), kind: 'electrical', from: 'pd', to: 'tia', reverse: true });
  addBus({ id: 'TX-optical', sources: [...L8.map(i => `TX ${num(i)} MZM arm -1`), ...L8.map(i => `TX ${num(i)} MZM arm 1`),
    ...L8.map(i => `TX glass fiber ${num(i)}`)], kind: 'tx', from: 'mzm', to: 'mpo' });
  addBus({ id: 'RX-waveguide', sources: L8.map(i => `RX ${num(i)} waveguide`), kind: 'rx', from: 'mpo', to: 'pd' });
  addBus({ id: 'RX-fiber', sources: L8.map(i => `RX glass fiber ${num(i)}`), kind: 'rx', from: 'mpo', to: 'pd', reverse: true });
  addBus({ id: 'CW', sources: LASERS.flatMap(k => [0, 1].map(j => `CW feed ${k} ${j}`)), kind: 'cw', from: 'lasers', to: 'mzm', count: 2 });

  // LPO is a different electrical routing layout, not merely an absent DSP. Both conductors of all eight pairs per
  // direction are drawn; one member of each pair carries the animated pulses, all the way to the edge-connector contact.
  for (const rx of [false, true]) {
    const prefix = rx ? 'RX' : 'TX';
    addBus({ id: `${prefix}-bypass`, sources: L8.map(i => `${prefix} LPO copper ${i} -1`), kind: 'electrical', variant: 'lpo',
      from: rx ? 'tia' : 'fingers', to: rx ? 'fingers' : 'driver', reverse: rx });
  }
  const bypassMesh = new THREE.Group(), authoredBypass = object('LPO_BYPASS');
  bypassMesh.name = 'LPO bypass copper';
  authoredBypass.parent.add(bypassMesh); bypassMesh.add(authoredBypass);
  // LRO keeps the DSP's transmit copper and the LPO layout's receive copper: each merged copper mesh splits by direction
  const firstMesh = root => { let found; root.traverse(n => { if (!found && n.isMesh) found = n; }); return found; };
  const dspCopper = splitByZ(firstMesh(object('PART_DSP_TRACES'))), bypassCopper = splitByZ(firstMesh(authoredBypass));

  const anchorLocal = name => {
    const anchor = metadata.anchors[name];
    if (!anchor?.position || !EXPLODED[anchor.assembly]) throw new Error(`Blender module is missing anchor: ${name}`);
    return cm(anchor.position);
  };
  const anchorWorld = name => {
    const local = anchorLocal(name), offset = EXPLODED[metadata.anchors[name].assembly];
    return local.map((v, i) => v + offset[i]);
  };

  // Power and thermal arrows are functional diagrams, not exported PCB routing
  // or literal conduction through the display's exploded air gaps. They follow the board's layout
  // (design review 10/01/2026): the host's 3.3 V enters on the VCC pads at the centre of the card edge and runs
  // in an inner plane under the DSP to the two point-of-load stages beside its line-side edge, one each side,
  // outboard of the line bus. Each stage feeds the DSP back under its edge; the analog rails leave the stages
  // along the board edges, outboard of every lane, into the driver, the TIA and the lasers' bias pads.
  const fingers = anchorLocal('fingers'), converter = anchorLocal('dcdc'), dspLocal = anchorLocal('dsp');
  const analogAnchors = metadata.analogAnchors;
  if (analogAnchors?.length !== 1) throw new Error('Module requires one authored eight-channel analog anchor set.');
  const yB = fingers[1] + 0.005, yPlane = 0.22, yBody = 0.35, stageZ = Math.abs(converter[2]), ctrlX = converter[0] - 0.4, eastX = converter[0] + 0.45;
  const gapZ = 0.832, edgeZ = 0.93;       // between the two capacitor rows along the DSP; outboard of every lane
  // Declared pass-throughs (tools/flow-audit.mjs), world boxes (the board sits EXPLODED['02_BOARD'] up): the 3.3 V
  // feed runs across its own VCC contact on the card edge, then in the board's inner power plane (inside the laminate)
  // under the breakout and the DSP; nothing else is crossed.
  const by = EXPLODED['02_BOARD'][1];
  const vccIn = { within: [[fingers[0] - 0.2, by + 0.1, -0.15, -4.85, by + 0.3, 0.15], [-5.0, by + 0.165, -1.01, 4.4, by + 0.27, 1.01]],
    why: 'the VCC contact on the card edge, then the inner power plane inside the board laminate' };
  for (const s of [1, -1]) {
    // 3.3 V: the VCC pads, down a via into the plane, under the DSP, up a via beside its line-side edge, into the stage's controller
    addFlow({ id: s > 0 ? 'power-input' : 'power-input-2', points: [[fingers[0] - 1, yB, 0], [fingers[0], yB, 0], [-4.95, yB, 0], [-4.95, yPlane, 0],
      [dspLocal[0] + 0.6, yPlane, s * 0.68], [-2.56, yPlane, s * 0.68], [-2.56, yB, s * 0.68], [ctrlX, 0.31, s * 0.6]],
      mode: 'power', kind: 'power', voltage: 'v33', from: 'fingers', to: 'dcdc', options: { audit: vccIn } });
    // the DSP's rail: out of the stage's inductor, along the gap between the capacitor rows, down between two of the
    // DSP's decoupling capacitors into its corner (a regulator's output goes to its load's power balls)
    addFlow({ id: s > 0 ? 'power-dsp' : 'power-dsp-2', points: [[converter[0], yBody, s * stageZ], [converter[0], yB, s * gapZ], [-2.66, yB, s * gapZ],
      [-2.66, 0.32, s * 0.7], [dspLocal[0], 0.32, 0]],
      mode: 'power', kind: 'power', from: 'dcdc', to: 'dsp', variant: 'dsp' });
  }
  for (const [engineIndex, anchors] of analogAnchors.entries()) for (const target of ['driver', 'tia', 'lasers']) {
    const end = cm(anchors[target]), s = Math.sign(end[2]) || 1;
    // out of the stage's east inductor, to the board edge outboard of every lane, along it, then into the part from
    // its outer side: the driver's and TIA's bodies, the lasers' bias pads at the photonic chip's outer edge
    const tail = target === 'lasers' ? [[end[0], yB, s * edgeZ], [end[0], 0.345, s * edgeZ], [end[0], 0.345, s * 0.72]]
      : [[end[0], yB, s * edgeZ], [end[0], 0.31, end[2]]];
    addFlow({ id: `power-${target}-${engineIndex}`, points: [[eastX, yBody, s * stageZ], [eastX + 0.3, yB, s * stageZ], [eastX + 0.5, yB, s * edgeZ], ...tail],
      mode: 'power', kind: 'power', from: 'dcdc', to: target });
  }
  const dspAnchor = anchorWorld('dsp'), shellAnchor = anchorWorld('shell');
  const padY = EXPLODED['03_THERMAL'][1] + 0.456;
  const coverY = EXPLODED['04_COVER'][1] + 0.675, exhaustY = Math.max(shellAnchor[1] + 0.3, 5.6);
  for (let i = 0; i < 6; i++) {
    const x = dspAnchor[0] + (i % 3 - 1) * 0.22, z = dspAnchor[2] + (Math.floor(i / 3) - 0.5) * 0.4;
    tagHeat(addFlow({ id: `heat-dsp-${i}`, points: [[x, dspAnchor[1], z], [x, padY, z], [x, coverY, z], [x, exhaustY, z]],
      mode: 'heat', kind: 'heat', variant: 'dsp', from: 'dsp', to: 'shell', assembly: null }), 'dsp', PART_W.module.dsp);
  }
  for (const [engineIndex, anchors] of analogAnchors.entries()) {
    const engineWorld = name => cm(anchors[name]).map((v, i) => v + EXPLODED['02_BOARD'][i]);
    for (const source of ['driver', 'tia', 'lasers']) {
      const p = engineWorld(source);
      tagHeat(addFlow({ id: `heat-${source}-${engineIndex}`, points: [p, [p[0], coverY, p[2]], [p[0], exhaustY, p[2]]],
        mode: 'heat', kind: 'heat', from: source, to: 'shell', assembly: null }), source, PART_W.module[source]);
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = -1.2 + i * 0.35;
    tagHeat(addFlow({ id: `heat-air-${i}`, points: [[6.3, exhaustY, z], [-6.2, exhaustY, z]],
      mode: 'heat', kind: 'air', from: 'shell', to: 'air', assembly: null }), 'shell-air', PART_W.module.total, 'carrier');
  }
  // One log rule for every heat stream (src/heat.js): the full DSP is the reference in every variant, so the LRO
  // view keeps its three transmit-side DSP streams (the rule gives 3.3) and the LPO view drops the DSP's six.
  balanceHeat(heatFlows);

  const dspGroup = object('PART_DSP'), thermal = object('03_THERMAL'), dspTraces = object('PART_DSP_TRACES');
  // Isolate the DSP material before animating its emissive heat cue: the export
  // shares its silicon material with driver, TIA and PIC meshes.
  const dspMaterials = new Map(), heatMaterials = [];
  dspGroup.traverse(node => {
    const isolate = m => {
      if (!dspMaterials.has(m)) {
        const copy = m.clone(); dspMaterials.set(m, copy);
        if (/silicon/i.test(copy.name)) {
          copy.emissive.set(0xff6a1a); copy.emissiveIntensity = 0; heatMaterials.push(copy);
        }
      }
      return dspMaterials.get(m);
    };
    if (node.material) node.material = Array.isArray(node.material) ? node.material.map(isolate) : isolate(node.material);
  });
  // Heat mode warms the finned cover itself, brightest over the DSP and toward
  // the fin roots: a qualitative cue, not a temperature map.
  const cover = object('04_COVER'), shellHeat = { value: 0 }, coverBase = { value: 0 }, heatX = { value: dspAnchor[0] };
  const shellMaterials = new Map(), grain = !quality.mobile;
  // Round 5 (desktop): brushed-aluminium grain on the shell, in world space (no UVs needed): fine streaks along the
  // module's length that break up roughness and, faintly, color, faded out before they can alias - like the PCB weave.
  // Two octaves, 0.12 and 0.04 mm across (12/25/2026; one of 0.6 mm until then, which close up read as wood grain).
  // Each fades as its streaks grow wider than a few pixels, so the metal is smooth, not smeared, in the part views.
  const worldPosition = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIfxWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvIfxWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIfxWorld;');
  };
  const brushed = shader => {
    if (grain) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
float ifxStreak(vec3 w, float len, float wide, float lo, float hi) {
  vec2 p = vec2(w.x / len, (w.y + w.z) / wide);
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float n = mix(mix(ifxHash(i), ifxHash(i + vec2(1.0, 0.0)), f.x), mix(ifxHash(i + vec2(0.0, 1.0)), ifxHash(i + vec2(1.0, 1.0)), f.x), f.y);
  float px = fwidth(p.y), fade = (1.0 - smoothstep(0.45, 0.9, px)) * smoothstep(lo, hi, px);
  return (n - 0.5) * fade;
}
float ifxBrush(vec3 w) { return 0.6 * ifxStreak(w, 0.7, 0.012, 0.1, 0.4) + ifxStreak(w + 3.7, 0.35, 0.004, 0.1, 0.4); }
float ifxFar(vec3 w) { return ifxStreak(w + 1.3, 2.2, 0.034, 0.12, 0.3) + 0.55 * ifxStreak(w + 7.1, 4.0, 0.085, 0.055, 0.14); }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat ifxB = ifxBrush(vIfxWorld);\ndiffuseColor.rgb *= 1.0 + ifxB * 0.035;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + ifxB * 0.1, 0.05, 1.0);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => `#include <common>
float ifxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// The brushing at the scale the eye has it: three octaves of streaks along the length (two on a phone), a few pixels wide from any
// distance, one fading in as another fades out. It runs along the walls, and down the slope of a face that leans.
float ifxLine(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ifxHash(i), ifxHash(i + vec2(1.0, 0.0)), f.x), mix(ifxHash(i + vec2(0.0, 1.0)), ifxHash(i + vec2(1.0, 1.0)), f.x), f.y) - 0.5; }
float ifxGrain(vec3 w, vec3 n) {
  vec3 px = fwidth(w); bool wall = abs(n.z) > 0.7;
  vec2 p = wall ? vec2(w.x, w.y) : vec2(w.x + w.y, w.z);
  float o = log2(max(wall ? px.y : px.z, 2e-4) * 1.6), k = exp2(floor(o)), f = fract(o);
  return ${grain ? 'ifxLine(p / vec2(90.0, 1.0) / (2.0 * k) + 3.7) + ' : ''}(1.0 - f) * ifxLine(p / vec2(70.0, 1.0) / k) + f * ifxLine(p / vec2(110.0, 1.0) / (4.0 * k) + 9.1);
}`);
  };
  // Both halves are one casting finish: a neutral satin nickel, set here for the two of them. The metal library
  // (metal-library.js) passes over the cover, whose material carries the heat cue, so it gave the base alone its warm
  // nickel, and the tray read as a brown part under a gray one (12/25/2026). The plain name keeps it off both.
  const plate = m => { if (matched) return m; m.name = 'Module shell, brushed plating'; m.color.setRGB(.60, .60, .59); m.metalness = 1; m.roughness = .46; m.envMapIntensity = 1; return m; };
  // From the opening view a side wall is one flat face mirroring one patch of the studio's floor: an even tone, like
  // paint. Brushed metal spreads what it mirrors across the brushing, so upright light and dark bands stand in it and
  // slide along it as the camera moves. The bands are the studio's softbox and the dark beside it, taken from the
  // mirrored ray, with the brushing's own streaks breaking their edges; no finer than a few pixels, so nothing crawls.
  // Then the finish itself. The studio's lamps and walls are warm on one side and cool on the other: mirrored whole they
  // turned the closed cover taupe from its contact end, so nickel keeps the light it mirrors and little of its tint. A
  // broad face that meets the softbox rolls off below white instead of stopping dead at a cap, and the grain is laid
  // over the result, so no light, however bright, can wash it out (12/25/2026).
  // The grain is a third as deep since 12/26/2026: the parts are die-cast and plated satin, and at the old depth they read as brushed bar stock.
  const nickel = (shader, share = null) => { if (!matched) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    vec3 ifxN = inverseTransformDirection(normal, viewMatrix);
    float ifxBend = length(fwidth(ifxN)) / max(1e-6, length(fwidth(vIfxWorld)));   // one over the radius, in cm: the tray's posts are too small for bands
    float ifxPost = smoothstep(4.0, 7.0, ifxBend) * (1.0 - smoothstep(18.0, 30.0, ifxBend));${share === null ? '' : `
    vec3 ifxR = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
    float ifxWall = max(smoothstep(0.6, 0.9, abs(ifxN.z)), smoothstep(0.9, 0.98, abs(ifxN.x))) * (1.0 - ifxPost), ifxS = ${grain ? 'ifxFar(vIfxWorld)' : '0.0'};
    float ifxU = (abs(ifxN.z) > abs(ifxN.x) ? ifxR.x * 5.2 + vIfxWorld.x * 0.12 : ifxR.z * 5.2) + ifxS * 0.1;
    float ifxBand = 0.5 + 0.32 * sin(1.7 * ifxU + 1.0) + 0.18 * sin(2.9 * ifxU + 2.4); ifxBand *= ifxBand;
    reflectedLight.indirectSpecular *= 1.0 + ifxS * mix(0.03, 0.08, ifxWall); reflectedLight.directSpecular *= 1.0 + ifxS * 0.06;
    reflectedLight.indirectSpecular += ifxWall * (0.07 + 0.42 * ifxBand) * (1.0 + ifxS * 0.1) * vec3(0.96, 0.99, 1.05) * ${share} * diffuseColor.rgb;`}
    vec3 ifxSpec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
    float ifxL = dot(ifxSpec, vec3(0.2126, 0.7152, 0.0722));
    ifxSpec *= mix(1.0, 0.26 / max(ifxL, 0.02), 0.65 * ifxPost); ifxL = dot(ifxSpec, vec3(0.2126, 0.7152, 0.0722));
    ifxSpec = mix(ifxL * vec3(0.985, 1.0, 1.025), ifxSpec, 0.12);
    ifxSpec *= ifxL > 0.34 ? (0.34 + 0.3 * (1.0 - exp(-(ifxL - 0.34) / 0.3))) / ifxL : 1.0;
    ifxSpec *= 1.0 + ifxGrain(vIfxWorld, ifxN) * 0.055 * (1.0 - ifxPost);
    reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = ifxSpec;
  }`); };
  // The scoop between the fins and the label is a curve drawn in flat facets, and bright metal shows each as a stripe:
  // neighbouring facets under 20 degrees apart there share their normal. The fins' noses, at the other end, stay crisp.
  // The tray's four round posts are 24-sided, and mirrored as black and white staves: they share theirs all round.
  const smoothFacets = (node, curved) => {
    const g = node.geometry, p = g.attributes.position, n = g.attributes.normal, at = new Map(), v = new THREE.Vector3(), out = new Float32Array(n.count * 3);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(node.matrixWorld);
      const key = curved(v, i) ? [v.x, v.y, v.z].map(c => Math.round(c * 500)).join() : `own ${i}`;
      if (!at.has(key)) at.set(key, []);
      at.get(key).push(i);
    }
    for (const group of at.values()) {
      const own = group.map(i => new THREE.Vector3().fromBufferAttribute(n, i).normalize());
      group.forEach((i, k) => {
        v.set(0, 0, 0); const seen = [];
        for (const o of own) if (o.dot(own[k]) > .94 && !seen.some(s => s.dot(o) > .9999)) { seen.push(o); v.add(o); }
        v.normalize().toArray(out, i * 3);
      });
    }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  };
  cover.traverse(node => {
    if (!node.isMesh || !/Satin nickel aluminium/i.test(node.material?.name || '')) return;
    if (!matched) smoothFacets(node, v => v.x > 0);
    if (!shellMaterials.has(node.material)) {
      const m = plate(node.material.clone());
      m.emissive.set(0xff6a1a); m.emissiveIntensity = 1;
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { ifxShellHeat: shellHeat, ifxCoverBase: coverBase,
          ifxHeatX: heatX });
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIfxWorld;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvIfxWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
          '#include <common>\nvarying vec3 vIfxWorld;\nuniform float ifxShellHeat, ifxCoverBase, ifxHeatX;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float ifxDx = (vIfxWorld.x - ifxHeatX) / 2.6;
          float ifxRise = clamp((vIfxWorld.y - ifxCoverBase) / 0.7, 0.0, 1.0);
          totalEmissiveRadiance *= ifxShellHeat * (0.18 + 0.82 * exp(-ifxDx * ifxDx)) * (1.0 - 0.6 * ifxRise);`);
        brushed(shader); nickel(shader, '(1.0 - 2.2 * ifxShellHeat)');   // warm, the cover's own glow leads
      };
      m.customProgramCacheKey = () => grain ? 'ifx-module-shell-heat-brushed' : 'ifx-module-shell-heat';
      shellMaterials.set(node.material, m);
    }
    node.material = shellMaterials.get(node.material);
  });
  // the rest of the shell (the base, its screws and the latch slider) takes the same grain, without the cover's heat cue. The slider is a
  // stamped spring-steel part of its own, darker than the plated casting it runs in (NVIDIA's MMS4A00 drawings; 12/26/2026).
  const OWN_METAL = [['Latch slider', 'Latch slider, stamped', [.235, .225, .208], .47], ['Housing screw', 'Flush screw, turned', [.50, .50, .49], .38]];
  const covered = new Set(shellMaterials.values()), grained = new Map();
  const postVertices = node => {   // of the base's solid pieces, those no more than 3 mm across
    const { index, attributes: { position } } = node.geometry, posts = new Set(), v = new THREE.Vector3();
    for (const piece of meshPieces(node.geometry)) {
      const at = piece.flatMap(t => [0, 1, 2].map(c => index ? index.getX(3 * t + c) : 3 * t + c)), box = new THREE.Box3();
      for (const i of at) box.expandByPoint(v.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld));
      if (Math.max(box.max.x - box.min.x, box.max.z - box.min.z) < .3) for (const i of at) posts.add(i);
    }
    return posts;
  };
  model.traverse(node => {
    if (!node.isMesh || covered.has(node.material) || !/Satin nickel aluminium|Latch slider steel|Housing screw steel/i.test(node.material?.name || '')) return;
    if (!matched && /^01[ _]BASE[ _]+01/i.test(node.name)) { const posts = postVertices(node); if (posts.size) smoothFacets(node, (v, i) => posts.has(i)); }
    if (!grained.has(node.material)) {
      const own = OWN_METAL.find(([word]) => node.material.name.startsWith(word)), m = plate(node.material.clone());
      if (own && !matched) { m.name = own[1]; m.color.setRGB(...own[2]); m.roughness = own[3]; }
      m.onBeforeCompile = shader => { worldPosition(shader); brushed(shader); nickel(shader, '1.0'); };
      m.customProgramCacheKey = () => grain ? 'ifx-module-shell-brushed' : 'ifx-module-shell-plain';
      grained.set(node.material, m);
    }
    node.material = grained.get(node.material);
  });
  // The driver, TIA and laser sources get their own, dimmer heat glow so every
  // heat arrow starts at a warm source; their silicon is shared with the PIC otherwise.
  const analogHeat = [];
  for (const [name, pattern, watts] of [['PART_DRIVER', /silicon/i, PART_W.module.driver], ['PART_TIA', /silicon/i, PART_W.module.tia], ['PART_LASERS', /Molded packages/i, PART_W.module.lasers]]) {
    const isolated = new Map();
    object(name).traverse(node => {
      if (!node.isMesh || !pattern.test(node.material?.name || '')) return;
      if (!isolated.has(node.material)) {
        const copy = node.material.clone(); copy.emissive.set(0xff6a1a); copy.emissiveIntensity = 0;
        copy.userData.heatGlow = heatIntensity(0.5, watts, PART_W.module.dsp);
        isolated.set(node.material, copy); analogHeat.push(copy);
      }
      node.material = isolated.get(node.material);
    });
  }
  const ghost = new THREE.Group(); boardOverlay.add(ghost);
  {
    const outline = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.015, 1.5),
      new THREE.MeshBasicMaterial({ color: 0x8fd3ff, transparent: true, opacity: 0.12, depthWrite: false }));
    outline.position.set(dspLocal[0], 0.279, dspLocal[2]); ghost.add(outline);
  }
  // LRO: the same package marked as a transmit-only retimer (representative, evidence 'module-lro-drawing')
  const lroMark = lroDieTop({ w: 1.0, d: 1.0, lanes: `${tier.lanes} × ${tier.lane}` }); lroMark.position.set(dspLocal[0], dspLocal[1] + 0.0015, dspLocal[2]);
  boardOverlay.add(lroMark);
  // The asset's DSP carries a modeled 1.6T marking (DSP / 8 × 200G / 1.6T); an 800G scenario covers it with its own.
  let dspCapacity = objects.get(key('SHARED_DSP_CAPACITY'));
  if (dspCapacity && (tier.laneGbps !== 200 || tier.lanes !== 8)) {
    dspCapacity.visible = false;
    // same place and size as the modeled marking: its box, in the board overlay's frame
    const box = new THREE.Box3().setFromObject(dspCapacity), at = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const top = dspMarkingTop({ w: size.x * 1.1, d: size.z * 1.1, lines: ['DSP', `${tier.lanes} × ${tier.lane}`, tier.rate] });
    top.position.set(at.x - EXPLODED['02_BOARD'][0], box.max.y - EXPLODED['02_BOARD'][1] + 0.0005, at.z - EXPLODED['02_BOARD'][2]);
    boardOverlay.add(top); dspCapacity = top;
  }
  const lroTag = label(scene, 'LRO · DSP retimes transmit only; receive runs linear, TIA to host',
    [dspAnchor[0], dspAnchor[1] + 0.6, dspAnchor[2]], LRO_COLOR, 0.15);
  const lpoTag = label(scene, 'LPO · direct host lanes to the linear driver and TIA',
    [dspAnchor[0], dspAnchor[1] + 0.6, dspAnchor[2]], '#8fd3ff', 0.15);
  // which end of the link the reader is on: the switch cage's module, the tray's NIC cage's, or (H100, Rubin) one module at both
  const headLine = `${side === 'nic' && !tier.same ? `${tier.nicName} NIC-side module` : 'Pluggable module'} · ${moduleName(tier)}`;
  // H100 and Rubin: one module type at both ends, finned in the switch cages and flat-top in the server's (module-shell.js)
  label(scene, tier.same ? `${headLine} · ${side === 'nic' ? `${tier.nicName} NIC end, flat-top; finned at the switch` : `switch end, finned; flat-top at the ${tier.nicName} NIC`}` : headLine, [0.6, -0.35, 2.6], '#e8ecf2', 0.32);
  // One caption line, as on the CPO and coherent levels: footprint, exploded spacing, representative internals, the
  // DSP's lanes and the schematic arrows are in the level's intro and part cards. End-to-end TX/RX explanations live
  // in the panel too: placed at the host connector they would imply that light enters or leaves that interface.
  const diagramLabels = scene.children.filter(o => o.isSprite);
  // The overview frames the captions with the hardware, so the fit keeps them inside the clear view and off the
  // bottom HUD (the drag hint, the scale bar, the legend): see presentation.clearBottomHud and stage.js safeBox.
  const captionBounds = new THREE.Box3();
  for (const sprite of diagramLabels) if (sprite.userData.caption && sprite.position.y < 0) {
    const { x, y, z } = sprite.position, w = sprite.scale.x / 2, h = sprite.scale.y / 2;
    captionBounds.expandByPoint(new THREE.Vector3(x - w, y - h, z)).expandByPoint(new THREE.Vector3(x + w, y + h, z));
  }

  // Closed, every layer sits at its authored height: the board 1.5 cm down, the gap pad 2.8, the cover 4. The heat
  // streams cross those gaps in the level's own frame, so each point drops with the layer at its height.
  const rideHeat = rideFlows(heatFlows, dropCurve([[dspAnchor[1], EXPLODED['02_BOARD'][1]], [padY, EXPLODED['03_THERMAL'][1]], [coverY, EXPLODED['04_COVER'][1]]]));
  let seeThrough = null;

  function setVariant(next) {
    kind = MODULE_VARIANTS.includes(next) ? next : 'dsp'; lpo = kind === 'lpo';
    dspGroup.visible = thermal.visible = dspTraces.visible = !lpo;
    bypassMesh.visible = kind !== 'dsp'; ghost.visible = lpoTag.visible = lpo;
    dspCopper.source.visible = bypassCopper.source.visible = kind !== 'lro';
    dspCopper.tx.visible = bypassCopper.rx.visible = kind === 'lro';
    lroMark.visible = kind === 'lro'; if (dspCapacity) dspCapacity.visible = kind === 'dsp';   // the 800G overlay sits outside the DSP group, so LPO hides it here too
    setLabelLpo?.(lpo);   // the lid print names the variant: the scenario's switch label, or ... LPO (LRO keeps the plain print: no source names it on a lid)
    syncFlows();
    builtRef?.powerGlow?.setActive(glowActive);
  }
  // the power layer's glow (src/power-glow.js): a part the variant lacks is switched off; the full DSP stays the
  // reference in every variant, as in heat, so the LRO DSP glows less and the LPO view has no DSP glow at all
  let builtRef = null;
  const glowActive = p => !p.variants || p.variants.includes(kind);
  const setLpo = on => setVariant(on ? 'lpo' : 'dsp');
  // a flow's direction for the LRO split: receive lanes, and the DSP heat arrows on its receive side
  const rxFlow = f => /^RX-/.test(f.route.id) || /^heat-dsp-[012]$/.test(f.route.id);
  function syncFlows() {
    // Reveal the buried connector escape only in the open data diagram.
    for (const window of breakoutWindows) {
      const revealed = state.mode === 'data' && amount === 1 && targetAmount === 1;
      window.material.opacity = revealed ? 0.08 : 1;
      window.material.depthWrite = !revealed;
    }
    // The routes show closed as well as open (12/12/2026): the board's ride with it, the heat streams follow the
    // closing layers, and what the shell hides shows through it dimmed (closed-flows.js).
    for (const [mode, list] of Object.entries(lists)) for (const f of list) {
      f.group.visible = state.mode === mode && inVariant(kind, f.route.variant, rxFlow(f));
    }
    for (const sprite of diagramLabels) sprite.visible = amount === 1 && targetAmount === 1 && !state.selected;
    lpoTag.visible = amount === 1 && targetAmount === 1 && lpo;
    lroTag.visible = amount === 1 && targetAmount === 1 && kind === 'lro' && !state.selected;
  }
  function applyAssembly() {
    for (const [o, offset] of assemblyObjects) o.position.set(...offset.map(v => v / CM * amount));
    boardOverlay.position.set(...EXPLODED['02_BOARD'].map(v => v * amount));
    model.updateMatrixWorld(true);
    rideHeat(1 - amount); seeThrough?.(1 - amount);
    syncFlows();
  }
  function setExplode(value, { immediate = false } = {}) {
    if (!Number.isFinite(value)) return;
    targetAmount = THREE.MathUtils.clamp(value, 0, 1);
    startAmount = amount; assemblyTime = 0;
    if (immediate) { amount = targetAmount; applyAssembly(); }
    else syncFlows();
  }
  const hs = {};
  for (const name of ['fingers', 'dcdc', 'dsp', 'driver', 'lasers', 'mzm', 'mpo', 'pd', 'tia', 'shell']) {
    const p = anchorWorld(name);
    const [offset, size] = ({
      fingers: [[-2.0, 1.1, 2.5], [1.5, .35, 2.3]],
      dcdc: [[-.9, 1.2, 2.5], [1.8, .55, 1.3]],
      dsp: [[-1.2, 1.55, 3.2], [2.35, .5, 2.1]],
      driver: [[-.65, 1.0, 2.3], [1.25, .35, 1.2]],
      lasers: [[-.65, .9, 2.2], [1.2, .45, 1.15]],
      mzm: [[.85, 1.1, 2.4], [2.0, .35, 1.4]],
      mpo: [[2.4, 1.35, 1.75], [1.2, .95, 2.3]],
      pd: [[.35, 1.7, 1.2], [.55, .25, .8]],
      tia: [[-.45, 1.6, 1.25], [.75, .3, .8]],
      shell: [[-2.5, 2.0, 4.0], [7.5, .7, 2.5]],
    })[name];
    // A pin marks its part without sitting on the part's printed marking, and neighbouring
    // parts' pins stay apart: the pin moves to a free corner, the camera keeps the anchor.
    const pin = PIN_OFFSET[name] || [0, 0, 0];
    hs[name] = { pos: p.map((v, i) => v + pin[i]), view: componentView(p, offset, size) };
  }
  // Heat mode frames the DSP with its gap pad above it: the aim rises between the two
  // so the pad sits in clear space below the HUD hint, not under it. The pin and the
  // focus stay on the DSP.
  const dspHeat = { ...hs.dsp, view: (() => {
    const focus = hs.dsp.view.focus, target = [focus[0], focus[1] + 0.55, focus[2]];
    return { pos: [target[0] - 1.0, target[1] + 1.1, target[2] + 3.4], target, focus: [...focus], detailSize: [2.35, 1.3, 1.8] };
  })() };
  // Each part's footprint on the board, in the board overlay's frame so the glow travels with the board as the
  // module assembles. Two point-of-load stages, one each side of the line bus, share the converters' ≈2 W.
  const fp = (name, keep) => {
    const f = footprint(object(name), { keep, into: boardOverlay });
    if (!f) throw new Error(`Blender module has no footprint for ${name}`);
    return f;
  };
  // On this board the halo is light on the solder mask round each part, not a haze over it (12/25/2026; the Unreal
  // build's rule R1, its Docs/handoff/FLOWS-overlay-rules.md): a third of the site's gain, no fill, half the reach, and
  // it ends at the board's edge (powerDrawClip below).
  const dim = e => ({ ...e, gain: 0.33, fill: 0, margin: 0.2 * Math.sqrt(e.size[0] * e.size[1]) });
  const boardBox = new THREE.Box3().setFromObject(object('PART_BOARD__04'));
  const boardEdge = [boardBox.min.x, boardBox.min.z, boardBox.max.x, boardBox.max.z].map((v, i) => v - EXPLODED['02_BOARD'][i % 2 ? 2 : 0]);
  const P = PART_W.module, powerDraw = [
    { id: 'dsp', watts: P.dsp, variants: ['dsp'], ...fp('PART_DSP') },
    { id: 'dsp-lro', part: 'dsp', watts: P.lroDsp, variants: ['lro'], ...fp('PART_DSP') },
    { id: 'driver', watts: P.driver, ...fp('PART_DRIVER') },
    { id: 'tia', watts: P.tia, ...fp('PART_TIA') },
    { id: 'lasers', watts: P.lasers, ...fp('PART_LASERS') },
    // the stages: controller to east inductor along x, one each side (the authored converter meshes are merged
    // across both, so the footprint comes from the anchors the power routes use)
    ...[1, -1].map(s => ({ id: `dcdc-${s > 0 ? 'a' : 'b'}`, part: 'dcdc', watts: P.dcdc / 2,
      at: [(ctrlX + eastX) / 2, fingers[1] + 0.004, s * stageZ], size: [eastX - ctrlX + 0.2, 0.42] })),
  ].map(dim);
  setLpo(false);
  scene.userData.blenderModule = { version: metadata.version, units: 'cm', source: 'osfp-module-runtime.glb',
    tier: tier.key, side, lanes: tier.lanes, ports: tier.ports,
    scope: `Representative single-DSP implementation: ${single ? `${tier.lanes} ${tier.lane} lanes per direction on one ${tier.port} DR4 optical port (one engine of the twin-port drawing)` : `eight ${tier.lane} lanes per direction, split across two ${tier.port} optical ports`}. ${shell ? `Shell: ${shell.side === 'nic' ? `flat-top, ${shell.lengthMm} × 22.58 × ${shell.heightMm} mm (NVIDIA's flat-top drawing, the MSA's riding-heat-sink height)` : `finned, ${shell.lengthMm} × 22.58 × ${shell.heightMm} mm, six fins at 2.90 mm pitch (OSFP MSA Fig. 3-20; NVIDIA's twin-port drawings)`}.` : 'Exterior informed by public OSFP photographs.'} Exploded spacing; internals are illustrative.`, shell };
  const built = {
    scene, flows, dataFlows, heatFlows, look,
    powerDraw, powerDrawRef: P.dsp, powerDrawParent: boardOverlay, powerDrawActive: glowActive, powerDrawClip: boardEdge,
    powerDrawWhen: () => amount === 1 && targetAmount === 1,
    housingBounds: hardwareBounds(model).union(captionBounds),
    camera: { pos: quality.mobile ? [1.6, 13.5, 20.5] : [1.6, 12, 17.5], target: [0.5, 2.1, 0], near: 0.05, far: 300, min: 1.2, max: 40,
      portrait: { pos: [4.2, 9.5, 12], target: [0.9, 2.1, 0.2] } },
    hotspots: { fingers: hs.fingers, dcdc: hs.dcdc, dsp: hs.dsp, driver: hs.driver, tia: hs.tia, lasers: hs.lasers },
    dataHotspots: { fingers: hs.fingers, dsp: hs.dsp, driver: hs.driver, lasers: hs.lasers, mzm: hs.mzm, mpo: hs.mpo, pd: hs.pd, tia: hs.tia },
    heatHotspots: { dsp: dspHeat, shell: hs.shell },
    variant: {
      get lpo() { return lpo; }, setLpo, get kind() { return kind; }, set: setVariant,
      // what the lid prints now: the hall's switch label for this scenario, plus LPO in the LPO view
      get lid() { return labelText?.() ?? moduleLabel(accel, lpo, side); }, tier, side,
      intro(mode) {
        if (kind === 'lro') return lroIntro(mode);
        if (!lpo) return null;
        return {
          data: 'LPO leaves out the module DSP. Host transmit lanes feed the linear driver, then the modulators and outgoing fibers. Incoming light reaches the photodiodes, whose current the TIA converts for the host. The lasers feed transmit only. Internal placement and RF routing are representative.',
          power: 'The LPO comparison removes the module DSP and its power branch. The linear driver, TIA, laser sources and power conversion remain. Arrows show the functional power path, not a board routing design.',
          heat: 'The LPO comparison removes the DSP and its thermal pad. The driver, TIA and laser sources still produce heat. Arrows show heat transfer schematically across the exploded assembly; the display gaps are not physical air gaps.',
        }[mode];
      },
      partCopy(part, mode) {
        if (kind === 'lro') return lroPartCopy(part, mode);
        if (!lpo) return part;
        if (part.id === 'dsp') return { ...part, title: 'DSP footprint, absent in LPO', kicker: 'Removed in this variant', body: 'The blue outline marks the shared DSP footprint for comparison. This LPO view contains no module DSP, DSP power branch or DSP thermal pad. The host provides the signal processing the linear optical link needs.', specs: [] };
        if (part.id === 'dcdc') return { ...part, body: 'The host supplies the module. Its converters provide the rails for the linear driver, TIA, laser sources and control circuitry. This LPO comparison has no module DSP power branch.' };
        if (part.id === 'driver' && mode === 'data') return { ...part, body: 'The linear driver takes outgoing electrical lanes directly from the host and drives the modulator electrodes. The module DSP is absent in this LPO comparison.' };
        return part;
      },
    },
    presentation: {
      compactPins: true, clearBottomHud: true,
      // The level opens on the closed module, and picking a part opens it (Reed's choice for the Unreal build, 11/05/2026:
      // "Yes, both"; carried here 12/03/2026). The stage closes it as the level opens (stage.js openingCamera); a build
      // on its own is still the exploded teaching view.
      startClosed: true, toggle: true,   // toggle: the Open module button (the Assembly card exists only under ?module=blender)
      get explode() { return targetAmount; }, get amount() { return amount; },
      get hidePins() { return amount !== 1 || targetAmount !== 1; }, setExplode,
      assembledCamera: { pos: quality.mobile ? [3.5, 10, 18] : [7.5, 8, 13], target: [0.6, 0.5, 0] },
    },
    update(t, dt = 1 / 60) {
      const moving = amount !== targetAmount;
      if (moving) {
        assemblyTime = Math.min(1, assemblyTime + Math.max(0, dt) / 1.4);
        const ease = assemblyTime * assemblyTime * (3 - 2 * assemblyTime);
        amount = assemblyTime === 1 ? targetAmount : startAmount + (targetAmount - startAmount) * ease;
        applyAssembly();
      }
      syncFlows();
      // Without the DSP (LPO) the analog chips remain the sources, so the warm band moves and dims.
      // glows on the same log rule as the streams: the shell by the whole module's watts, each chip by its own
      shellHeat.value = state.mode === 'heat' ? heatIntensity(0.26, PART_W.module[lpo ? 'lpo' : kind === 'lro' ? 'lro' : 'total'], PART_W.module.total) + 0.04 * Math.sin(t * 2) : 0;
      heatX.value = lpo ? anchorWorld('driver')[0] : dspAnchor[0];
      coverBase.value = cover.position.y * CM + 0.615;
      for (const material of analogHeat) material.emissiveIntensity = state.mode === 'heat' ? material.userData.heatGlow * (1 + 0.2 * Math.sin(t * 2 + 1)) : 0;
      for (const material of heatMaterials) material.emissiveIntensity = state.mode === 'heat' && !lpo
        ? heatIntensity(0.5, PART_W.module[kind === 'lro' ? 'lroDsp' : 'dsp'], PART_W.module.dsp) + 0.08 * Math.sin(t * 2) : 0;
      return moving;
    },
  };
  attachFlowRibbons(built, { width: 1.45, glow: 3.5, brightness: 2.8, mobile: quality.mobile, film: filmFor(6) });
  // Heat keeps its rising streams through the closed shell. Power and Data are drawn there as light: one even line a run, in
  // the layer's own colors, seen through the long side walls and between the fins, never over the scoop, the label or the
  // ends (closed-flows.js lineThrough, as on the closed coherent module). Drawn whole, every branch and pulse of forty
  // routes crossed the nickel in broken pieces and read as scratches (12/25/2026).
  {
    const lift = EXPLODED['02_BOARD'][1], up = points => points.map(([x, y, z]) => [x, y + lift, z]), drop = () => lift;
    const light = (role, k) => new THREE.Color(VOLT[role].css).multiplyScalar(k).toArray();
    // Power, one straight run a side: the host's 3.3 V under the DSP to the stage, then the analog rail along the board as
    // far as the last part it feeds on that side. Their spread from the card edge and the steps between them are left out.
    const v33 = light('v33', .6), core = light('core', .4);
    const powerRuns = [1, -1].map(s => {
      const fed = analogAnchors.flatMap(a => ['driver', 'tia', 'lasers'].map(t => cm(a[t]))).filter(p => (Math.sign(p[2]) || 1) === s);
      const end = Math.max(eastX + .6, ...fed.map(p => p[0]));
      return { points: up([dspLocal[0] - 1.1, ctrlX - .15, ctrlX + .15, end].map(x => [x, yB, s * .8])), color: [v33, v33, core, core] };
    });
    // Data, one straight run a direction: copper from the card edge to the driver or from the TIA, light beyond them.
    const chip = anchorLocal('driver')[0], eth = light('eth', .34);
    const dataRuns = [['tx', 1], ['rx', -1]].map(([role, s]) => ({
      points: up([fingers[0], chip, chip + .3, 3.4].map(x => [x, .3, s * .45])), color: [eth, eth, light(role, .5), light(role, .5)] }));
    const finned = shell?.side !== 'nic', top = finned ? 1.3 : .95, W = 1.13, look = { drop, width: .13, least: quality.mobile ? 3 : 4 };
    // by the side walls, and (with fins) from above; the two never overlap. `closed`: a rect no line of sight enters
    const closed = [9, -9], bySide = { top, wall: W, rect: [-5.3, closed[0], 2.7, closed[1]] }, byTop = { top, rect: [-5.3, -1.08, 2.7, 1.08] };
    const layer = key => ({ scene, flows: built[key], flowRibbons: { batches: built.flowRibbons.batches.filter(b => b.key === key).map(b => ({ key: 'flows', group: b.group })) } });
    const passes = [xrayFlows(built, { skip: ['flows', 'dataFlows'] })];
    for (const [key, runs] of [['flows', powerRuns], ['dataFlows', dataRuns]]) for (const through of finned ? [bySide, byTop] : [bySide])
      passes.push(lineThrough(layer(key), runs, { through, ...look }));
    seeThrough = Object.assign(shut => { for (const pass of passes) pass(shut); }, { sync: () => { for (const pass of passes) pass.sync(); } });
    seeThrough(1 - amount);
  }
  { const update = built.update; built.update = (t, dt) => { const moved = update(t, dt); seeThrough.sync(); return moved; }; }
  builtRef = built;
  return built;
}
