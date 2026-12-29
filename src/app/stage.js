// The 3D stage: renderer, one scene per scale, camera moves, the parts panel and pins, and the
// power / data / heat layers. Scenes are rebuilt from the model whenever the scenario changes.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { HardwareGTAOPass } from './hardware-ao.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { HardwareBokehPass } from './hardware-bokeh.js';
import { softFocusStrength, nearGroundStrength } from './soft-focus.js';
import { DETAIL, setTextureAnisotropy } from '../kit.js';
import { TIERS, qualityPressure, levelStencil } from './render-quality.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VOLT, BASIS } from '../data.js';
import { chip as basisChip } from '../evidence.js';
import { store, on, emit, setModuleSide, setScenario } from './store.js';
import { cpoInHall, CPO_FALLBACK } from '../scenes/cpo-switch.js';
import * as campus from '../scenes/campus.js';
import * as hall from '../scenes/hall.js';
import * as rack from '../scenes/rack.js';
import * as tray from '../scenes/tray.js';
import * as chip from '../scenes/chip.js';
import * as across from '../scenes/across.js';
import * as sideModule from '../scenes/side-module.js';
import * as sideCpo from '../scenes/side-cpo.js';
import * as sideCoherent from '../scenes/side-coherent.js';
import * as sideCopper from '../scenes/side-copper.js';
import { applyVisualDirection } from '../scenes/visual-direction.js';
import { addStudioStage } from '../scenes/studio-stage.js';
import { applyMetalLibrary } from '../scenes/metal-library.js';
import { applyComputeArtDirection } from '../scenes/compute-art-direction.js';
import { balanceHeat } from '../heat.js';
import { attachPowerGlow } from '../power-glow.js';
import { cameraPresetFor } from './camera-presets.js';
import { poseAt, planPath } from './camera-path.js';
import { occupancyBuilder } from './occupancy.js';
import { buildTriGrid } from './tri-grid.js';
import { fitHousing, fitComponent } from './housing-frame.js';
import { ownView, viewOps } from './part-views.js';
import { overlapsRect, pinLabelBox, declutterPins, keepInside } from './pin-layout.js';
import { renderIntro } from './intro-hook.js';
import { createSceneCaptions } from './scene-captions.js';

// six levels in a line, outermost first, then the side levels inside the links, each its own diagram: the module, the
// CPO package, the coherent module, the copper cables. Each is entered from the part that holds it and left back to
// the level the reader came from.
// Isolated visual prototype: both variants keep the same stage, UI, tours, and quality settings.
// This local build defaults to authored models. module=native retains the original
// comparison implementation; authored assets load only when a level is entered.
let moduleBuilder = sideModule, cpoBuilder = sideCpo, coherentBuilder = sideCoherent, copperBuilder = sideCopper;
let rackBuilder = rack, trayBuilder = tray, chipBuilder = chip;
const assetLoaders = new Map();
if (!['native', 'original'].includes(new URLSearchParams(location.search).get('module'))) {
  moduleBuilder = await import('../scenes/side-module-blender.js');
  cpoBuilder = await import('../scenes/side-cpo-blender.js');
  const links = await import('../scenes/side-links-blender.js');
  const compute = await import('../scenes/compute-blender.js');
  rackBuilder = compute.rackBuilder; trayBuilder = compute.trayBuilder; chipBuilder = compute.chipBuilder;
  // Download authored geometry when its level is entered, rather than making
  // a phone fetch the complete ten-level asset library before the first frame.
  assetLoaders.set(0, options => across.preload(options));
  assetLoaders.set(1, options => campus.preload(options));
  assetLoaders.set(2, options => hall.preload(options));
  assetLoaders.set(3, options => rackBuilder.preload(options));
  assetLoaders.set(4, options => trayBuilder.preload(options));
  assetLoaders.set(5, options => chipBuilder.preload(options));
  assetLoaders.set(6, () => moduleBuilder.preload());
  assetLoaders.set(7, () => cpoBuilder.preload());
  assetLoaders.set(8, () => links.preloadLinks());
  assetLoaders.set(9, () => links.preloadLinks());
  coherentBuilder = links.coherentBuilder; copperBuilder = links.copperBuilder;
}
const BUILDERS = [across, campus, hall, rackBuilder, trayBuilder, chipBuilder, moduleBuilder, cpoBuilder, coherentBuilder, copperBuilder];
const MAIN_LEVELS = 6, MODULE_LEVEL = 6, CPO_LEVEL = 7, HALL_LEVEL = 2;
export const isSide = i => i >= MAIN_LEVELS;
// how the reader entered the side levels: the level, the door part and the layer, restored by Back out. A link opened
// straight into a side level has none, and Back out goes to the level that holds that diagram instead.
let sideFrom = 4, sideVia = null, sideMode = null, sideEntered = false;
const SIDE_PARENT = { 6: 4, 7: 2, 8: 0, 9: 3 };           // module: the tray (NIC side) or the hall (switch side); CPO: the hall; coherent: Scale across; copper: the rack
const sideParent = i => (i === 6 ? (store.moduleSide === 'nic' ? 4 : 2) : SIDE_PARENT[i]);
// where a part's go-button leads: a number, or 'out' for the side level's way back
const backTarget = () => sideEntered ? sideFrom : sideParent(ui.scene) ?? 4;
const drillOf = p => p?.drill === 'out' ? backTarget() : p?.drill;
// the pluggable module inside the optics: full DSP, half-retimed (LRO: DSP on transmit only) or no DSP (LPO); a view of
// the module only, since the fabric this scenario counts still uses DSP modules
let moduleVariant = 'dsp';
// the CPO level's two packages: NVIDIA-style (micro-rings, the default) or Broadcom-style (Mach-Zehnder, a 51.2T
// Bailly-class package); kept in the address as ?cpo=mzm so a link opens the same package (scenes/cpo-variants.js)
let cpoVariant = new URLSearchParams(location.search).get('cpo') === 'mzm' ? 'mzm' : 'ring';
// tours always narrate the DSP module and the ring engines, so entering one puts both views back
function applyCpoVariant() {
  built[CPO_LEVEL]?.variant?.set?.(cpoVariant);
  try {
    const q = new URLSearchParams(location.search);
    if (cpoVariant === 'mzm') q.set('cpo', 'mzm'); else q.delete('cpo');
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`);
  } catch { /* sandboxed viewers refuse */ }
  document.querySelectorAll('[data-cpo-variant]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cpoVariant === cpoVariant)));
  if (ui.scene === CPO_LEVEL) syncAssembly();                // the lids, and their Open package button, belong to one of the two designs
  if (ui.scene === CPO_LEVEL && built[CPO_LEVEL]) {
    buildPanel(CPO_LEVEL);
    // a part of the other package has no pin here: let it go rather than keep its card
    if (ui.selected && !hotspotsFor(CPO_LEVEL)[ui.selected]) deselect();
    else if (ui.selected) select(ui.selected, false);
    emit('module-variant');
  }
}
export function setCpoVariant(kind) { cpoVariant = kind; applyCpoVariant(); }
// The compute tray's cooling layer (scenes/cooling-lift.js): seated on the chips to start; the Lift cooling button (L)
// lifts it off them and seats it again, the Hide cooling button (K) hides the cooling and covers completely, and picking
// a part that lies under a plate lifts it (select, below) unless the cooling is already hidden.
function syncCoolingLift(i = ui.scene) {
  const c = built[i]?.cooling, box = $('cooling-lift');
  if (box) box.hidden = !c;
  const lifted = !!c?.lifted, hidden = !!c?.hidden;
  document.querySelectorAll('[data-cooling-lift]').forEach(b => {
    b.setAttribute('aria-pressed', String(lifted));
    const long = b.querySelector('.vlong'), short = b.querySelector('.vshort');
    if (long) long.textContent = lifted ? 'Seat cooling' : 'Lift cooling';
    if (short) short.textContent = lifted ? 'Seat' : 'Lift';
  });
  document.querySelectorAll('[data-cooling-hide]').forEach(b => {
    b.hidden = !c?.setHidden;
    b.setAttribute('aria-pressed', String(hidden));
    const long = b.querySelector('.vlong'), short = b.querySelector('.vshort');
    if (long) long.textContent = hidden ? 'Show cooling' : 'Hide cooling';
    if (short) short.textContent = hidden ? 'Show' : 'Hide';
  });
}
export function setCoolingLift(on, opts) {
  const b = built[ui.scene], c = b?.cooling; if (!c) return;
  const was = c.lifted, wasHidden = c.hidden; c.set(on, opts);
  if (wasHidden) renderer.shadowMap.needsUpdate = true;
  syncCoolingLift(); emit('cooling-lift', { scene: ui.scene, lifted: c.lifted, hidden: !!c.hidden });
  // a tray whose covers would still hide it from the opening camera has an overview of its own while they are up (camera.lifted)
  if (b.camera.lifted && c.lifted !== was && !ui.selected) { const v = cameraPreset(openingCamera(b)); flyTo(v.pos, v.target, reduced ? 0.01 : 1.2); }
}
export function setCoolingHidden(on) {
  const b = built[ui.scene], c = b?.cooling; if (!c?.setHidden) return;
  const wasLifted = c.lifted;
  c.setHidden(on);
  renderer.shadowMap.needsUpdate = true;
  syncCoolingLift(); emit('cooling-lift', { scene: ui.scene, lifted: c.lifted, hidden: c.hidden });
  if (b.camera.lifted && wasLifted && !c.lifted && !ui.selected) { const v = cameraPreset(openingCamera(b)); flyTo(v.pos, v.target, reduced ? 0.01 : 1.2); }
}
export const coolingLifted = () => !!built[ui.scene]?.cooling?.lifted;
export const coolingHidden = () => !!built[ui.scene]?.cooling?.hidden;
document.querySelectorAll('[data-cooling-lift]').forEach(b => b.addEventListener('click', () => setCoolingLift(!coolingLifted())));
document.querySelectorAll('[data-cooling-hide]').forEach(b => b.addEventListener('click', () => setCoolingHidden(!coolingHidden())));
// A level whose module or package opens and closes (presentation.toggle): Open/Close (V), and Hide cover/lid (K) where
// the level exposes a removable top cover. The level opens closed (closeForOpening); picking a part opens it unless openOnPick is false.
function syncAssembly(i = ui.scene) {
  const p = built[i]?.presentation, box = $('assembly-toggle');
  if (box) box.hidden = !p?.toggle;
  const open = !!p && p.explode === 1;
  const canHide = !!p?.setHideTop && p.canHideTop !== false;
  const topOff = !!p?.topHidden, topWord = p?.topLabel || 'cover';
  // the level's own keys, after the standing ones in the hint line
  const keys = $('hint-keys');
  if (keys) keys.textContent = (built[i]?.cooling ? ' · L lift · K hide cooling' : '') + (p?.setExplode ? (canHide ? ` · V open or close · K hide ${topWord}` : ' · V open or close') : '');
  document.querySelectorAll('[data-assembly]').forEach(b => { b.setAttribute('aria-pressed', String(open)); b.querySelector('.vlong').textContent = `${open ? 'Close' : 'Open'} ${p?.label || 'module'}`; b.querySelector('.vshort').textContent = open ? 'Close' : 'Open'; });
  document.querySelectorAll('[data-hide-top]').forEach(b => {
    b.hidden = !canHide;
    b.setAttribute('aria-pressed', String(topOff));
    b.querySelector('.vlong').textContent = `${topOff ? 'Show' : 'Hide'} ${topWord}`;
    b.querySelector('.vshort').textContent = topOff ? 'Show' : 'Hide';
  });
}
export function setTopHidden(on) {
  const b = built[ui.scene], p = b?.presentation; if (!p?.setHideTop) return;
  p.setHideTop(on);
  renderer.shadowMap.needsUpdate = true;
  syncAssembly(); emit('module-presentation');
}
export const topHidden = () => !!built[ui.scene]?.presentation?.topHidden;
document.querySelectorAll('[data-assembly]').forEach(b => b.addEventListener('click', () => { const p = built[ui.scene]?.presentation; if (p?.toggle) setModuleExplode(p.explode === 1 ? 0 : 1); }));
document.querySelectorAll('[data-hide-top]').forEach(b => b.addEventListener('click', () => setTopHidden(!topHidden())));
on('module-presentation', () => syncAssembly());
export const cpoVariantNow = () => cpoVariant;
document.querySelectorAll('[data-cpo-variant]').forEach(b => b.addEventListener('click', () => setCpoVariant(b.dataset.cpoVariant)));
function applyVariant() {
  const v = built[MODULE_LEVEL]?.variant;
  if (v?.set) v.set(moduleVariant); else v?.setLpo?.(moduleVariant === 'lpo');
  document.querySelectorAll('[data-variant]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.variant === moduleVariant)));
  if (ui.scene === MODULE_LEVEL && built[MODULE_LEVEL]) {
    buildPanel(MODULE_LEVEL);
    if (ui.selected) select(ui.selected, false);
    emit('module-variant');
  }
}
document.querySelectorAll('[data-variant]').forEach(b => b.addEventListener('click', () => { moduleVariant = b.dataset.variant; applyVariant(); }));
// the module level's side: the switch cages' module or the compute tray's own (store.moduleSide, lid-labels.js moduleTier).
// The geometry differs (the NIC side's single-port module is one engine of the twin-port drawing), so a change drops the
// built level and builds it again for the new side; the tab text, the panel and the address follow. Door, tab and link
// entries set the side before the level is built (go); the toggle flips it in place.
const KEEP_LEVELS = 4;                                  // on a computer: the level on screen and the three seen before it
let recent = [];                                        // levels by when they were last on screen, newest first
function dropLevel(i) {
  if (built[i]) { disposeScene(built[i]); built[i] = undefined; }
  if (composers[i]) { disposeComposer(composers[i]); composers[i] = undefined; }
  aos[i] = dofs[i] = finishes[i] = undefined;
}
function syncSideUi() {
  document.querySelectorAll('[data-module-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.moduleSide === store.moduleSide)));
  try {
    const q = new URLSearchParams(location.search);
    if (store.moduleSide === 'nic') q.set('module-side', 'nic'); else q.delete('module-side');
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`);
  } catch { /* sandboxed viewers refuse */ }
}
on('module-side', async () => {
  dropLevel(MODULE_LEVEL);
  syncSideUi();
  renderSteps();
  if (ui.scene !== MODULE_LEVEL) return;                     // not on the level: go() builds it for the new side
  const was = ui.selected;
  await go(MODULE_LEVEL, null, { force: true, keepCamera: true });
  if (was && ui.scene === MODULE_LEVEL && hasPart(MODULE_LEVEL, was)) select(was, false);
  emit('module-variant');
});
document.querySelectorAll('[data-module-side]').forEach(b => b.addEventListener('click', () => setModuleSide(b.dataset.moduleSide)));
// whether moving from one level to another goes in: a side level counts as inside whatever it was entered from, and
// moving between two side levels (a tour crossing from the module to the CPO package) goes across, drawn as in
const isInward = (from, to) => isSide(to) ? true : isSide(from) ? false : to > from;

// per scene defaults: bloom, ambient occlusion radius (world units, 0 = off), exposure. A scene can override any of
// these, and pick its lighting environment and depth of field, by returning `look` from build():
//   look: { bloom, bloomRadius, threshold, ao, exposure, env: 'room' | 'studio' | 'bench' | 'wafer' | 'tent' | 'mirror' | 'indoor' | 'sky' | 'night', envIntensity, dof: true }
//   `shells: { materials, env, intensity }` gives the named materials an environment of their own.
// `bloomCap` (stage only) caps whatever bloom the level's own look asks for.
// `lift` here (stage only) multiplies a level's own lights and environment after its art direction has set them.
const LOOK = [
  { bloom: 0.8, threshold: 0.95, ao: 0, exposure: 1.0 },
  { bloom: 0.85, threshold: 0.86, ao: 0, exposure: 1.0 },
  { bloom: 0.5, threshold: 1.0, ao: 0.6, exposure: 1.0 },
  { bloom: 0.55, threshold: 1.0, ao: 0.06, exposure: 1.0, lift: 1.25 },   // the rack: graphite on black, lit a quarter up
  { bloom: 0.55, threshold: 1.35, ao: 0.12, exposure: 0.95 },
  { bloom: 0.6, threshold: 1.7, ao: 0.15, exposure: 0.95 },
  { bloom: 0.6, threshold: 1.6, ao: 0.12, exposure: 0.95 },   // inside the module
  { bloom: 0.6, threshold: 1.6, ao: 0.12, exposure: 0.95, bloomCap: 0.32 },   // the CPO package: a cap, so the lit switch die stays readable
  { bloom: 0.6, threshold: 1.6, ao: 0.12, exposure: 0.95 },   // the coherent module
  { bloom: 0.5, threshold: 1.6, ao: 0.12, exposure: 0.95 },   // the copper cables
];
function legends(M) {
  const dc = M.power.id === 'dc800', nvl = M.accel.gpusPerRack === 72, warm = M.cooling.id === 'warm';
  const rackIn = dc ? ['hvdc', '800 V DC'] : ['lv', '415 V AC'];
  const speed = M.accel.nicGbps >= 1000 ? `${M.accel.nicGbps / 1000}T` : `${M.accel.nicGbps}G`;
  return {
    power: [
      [['hv', '345–500 kV grid']],
      [['hv', '345 kV'], ['mv', '34.5 kV']],
      [['mv', '34.5 kV'], dc ? ['hvdc', '800 V DC'] : ['lv', '480 / 415 V'], ['cool', 'Supply water'], ['warm', 'Return water']],
      nvl ? [rackIn, ['dc', '≈50 V DC'], ['cool', 'Supply'], ['warm', 'Return']] : [['lv', '415 V AC'], ['dc', '54 V DC, in the server']],
      nvl ? [['dc', '≈50 V'], ['bus12', '12 V'], ['core', '≈0.8 V'], ['cool', 'Supply'], ['warm', 'Return']] : [['lv', '240 V AC in'], ['dc', '54 V'], ['bus12', '12 V'], ['core', '≈0.8 V']],
      [['core', '≈0.8 V, rising']],
      [['v33', '3.3 V into the module'], ['core', 'Sub-volt rails']],
      [['core', 'Switch chip', 'glow'], ['v33', 'Engines and laser modules', 'glow']],   // drawn as light at each part's foot, not as lines
      [['v33', '3.3 V into the module'], ['core', 'Sub-volt rails']],
      [['v33', 'Port power, active cables only']],
    ],
    data: [
      [['dci', 'DWDM routes']],
      M.halls > 1 ? [['dci', 'Long-haul fiber'], ['eth', 'Hall to hall']] : [['dci', 'Long-haul fiber']],
      [['eth', `Scale-out, ${speed} optical`]],
      nvl ? [['nvl', 'Scale-up, NVLink copper'], ['eth', 'Scale-out, optical']] : [['nvl', 'NVLink, inside one server'], ['eth', 'Scale-out, optical']],
      nvl ? [['nvl', 'NVLink'], ['c2c', 'NVLink-C2C'], ['pcie', M.accel.id === 'rubin' ? 'PCIe' : 'PCIe: NICs, DPUs, drives'], ['eth', 'To the NIC and optics']] : [['nvl', 'NVLink'], ['pcie', 'PCIe'], ['eth', 'To the optics']],
      M.accel.dies > 1 ? [['hbm', 'HBM'], ['hbi', 'Die to die'], ['nvl', 'NVLink out']] : [['hbm', 'HBM'], ['nvl', 'NVLink out']],
      [['eth', 'Electrical, copper'], ['tx', 'Light out, transmit'], ['rx', 'Light in, receive'], ['cw', 'Laser light, no data']],
      [['eth', 'Electrical, copper'], ['tx', 'Light out, transmit'], ['rx', 'Light in, receive'], ['cw', 'Laser light, no data']],
      [['eth', 'Electrical, copper'], ['tx', 'Light out, transmit'], ['rx', 'Light in, receive'], ['cw', 'Laser light, no data']],
      [['eth', 'Electrical pairs, both directions']],
    ],
    heat: [
      [['hv', 'Grid, for reference']],
      warm ? (M.closedLoop ? [['warm', 'Warm water up'], ['air', 'Warm air out']] : [['warm', 'Warm water up'], ['air', 'Warm air out'], ['vapor', 'Evaporation'], ['cool', 'Makeup water']])
        : M.closedLoop ? [['warm', 'Return water'], ['cool', 'Chilled supply'], ['air', 'Warm air off the chillers']]   // a closed loop evaporates nothing
        : [['warm', 'Return water'], ['cool', 'Chilled supply'], ['vapor', 'Evaporation']],
      [['cool', 'Supply water'], ['warm', 'Return water'], ['air', 'Hot air']],
      nvl ? (M.accel.liquidShare < 0.99 ? [['cool', 'Supply'], ['warm', 'Return'], ['air', 'Exhaust air']] : [['cool', 'Supply'], ['warm', 'Return']]) : [['cool', 'Cold air in'], ['air', 'Hot air out']],
      nvl ? [['hot', 'Heat into the plates'], ['cool', 'Supply'], ['warm', 'Return'], ...(M.accel.id === 'rubin' ? [] : [['air', 'Fan air']])] : [['hot', 'Heat into the sinks'], ['air', 'Air through the server']],
      [['hot', `Heat out of the ${M.accel.dies > 1 ? 'dies' : 'die'}`], ['air', 'Out of HBM']],
      [['hot', 'Heat out of the chips'], ['air', 'Air through the fins']],
      cpoVariant === 'mzm' ? [['hot', 'Heat into the sink'], ['air', 'Air through the fins']] : [['hot', 'Heat into the plate'], ['cool', 'Water through the plate']],   // the Mach-Zehnder package is air-cooled
      [['hot', 'Heat out of the chips']],
      [['hot', 'Little heat']],
    ],
  };
}

const $ = id => document.getElementById(id);
const ui = store.ui;
const SCENES = () => store.C.SCENES;
const PARTS_BY = () => ({ power: store.C.PARTS, data: store.C.PARTS_DATA, heat: store.C.PARTS_HEAT });
// a scene variant may not draw every part (an air-cooled hall has no CDUs), so list only parts the scene placed
export const partsFor = (i, mode = ui.mode) => {
  const list = PARTS_BY()[mode][SCENES()[i].id] || [];
  if (!built[i]) return list;
  const hs = hotspotsFor(i, mode);
  return list.filter(p => hs[p.id]).map(p => built[i].variant?.partCopy?.(p, mode) || p);
};
const hotspotsFor = (i, mode = ui.mode) => (built[i] && { power: built[i].hotspots, data: built[i].dataHotspots, heat: built[i].heatHotspots }[mode]) || {};
// The number on a part's pin: its place among the parts its level draws in that layer. Tours number their steps with
// it too, so the number beside a step is always the one on the part in the view. (tools/parts.mjs checks every listed
// part has a pin, so a level not built yet numbers the same as it will once it is.)
const voltFor = s => ui.mode === 'heat' ? { ...VOLT[s.heatVolt], short: s.heatShort, name: VOLT[s.heatVolt].name } : VOLT[ui.mode === 'data' ? s.dataVolt : s.volt];
const flowsFor = b => (ui.mode === 'data' ? b.dataFlows : ui.mode === 'heat' ? b.heatFlows : b.flows) || [];
export const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
// reduced motion: camera moves cut, and the flow clock stops, so flows hold as a still frame (they stay drawn). Live,
// so changing the setting with the page open takes effect at once.
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
export let reduced = reducedQuery.matches;
reducedQuery.addEventListener?.('change', e => { reduced = e.matches; });
// the 3D view/stage region (nav, viewer and the parts panel, which holds the tour too): single-character
// shortcuts anywhere on the page only fire while this has focus or the pointer, so they never hijack a key
// meant for something else on the page - a form, a screen reader command, dictation (WCAG 2.1.4)
const stageRegion = document.querySelector('.stage');
const stageActive = () => !!stageRegion && (stageRegion.contains(document.activeElement) || stageRegion.matches(':hover'));
// what a scene may spend: shadows, the floor mirror (renders the scene twice) and depth of field are desktop only
const quality = { shadows: !mobile, mobile, reflections: !mobile, dof: !mobile };
// the power glow's share on close-up levels, and while a part is selected there if not half of that (getScene). The
// tray's chips glow in the core rail's near-white, which turned the deep green board beside them milky (round 2 of 12/25)
const CLOSE_GLOW = { 4: [.26, .06], 5: [.3], 7: [.3] };
const lookOf = i => ({ envIntensity: 0.35, env: 'room', dof: true, ...LOOK[i], ...(built[i]?.look || {}) });

// ---------- renderer ----------
const view = $('view'), canvas = $('gl');
let renderer;
// antialias off: every frame draws into the composer's own (multisampled on desktop) target and only full-screen passes
// reach the canvas, so a multisampled default framebuffer was VRAM and bandwidth for nothing (round 5)
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { $('veil').textContent = 'This view needs WebGL, which this browser has turned off.'; throw e; }
renderer.localClippingEnabled = true;   // the see-through flows of closed hardware stop at the floor (scenes/closed-flows.js)
const maxRatio = Math.min(devicePixelRatio, mobile ? 1.5 : 1.75);
let ratio = maxRatio;
renderer.setPixelRatio(ratio);
// canvas textures filter sharply at grazing angles on desktop (the GPU's maximum anisotropy); phones keep 4
setTextureAnisotropy(mobile ? 4 : renderer.capabilities.getMaxAnisotropy());

// ---------- the quality governor ----------
// Frame time decides what each level can afford, not a guess about the device. Each tier sheds the next most costly
// effect, in the order measured in the data hall (tools/costs.mjs): the floor mirror (about half the frame), ambient
// occlusion and depth of field, then 4x antialiasing and per-frame shadow maps, then resolution, bloom, and decorative flow density. Every route keeps moving signals. Every level keeps its
// own tier, since the hall and rack carry the mirror and the campus does not. A level steps down when its frames run
// slower than about 50 fps because of drawing, and a tier that failed stays out of reach for a while. Frames tell
// nothing about headroom under vsync, so it steps back up only where the browser has GPU timers and they say the
// better tier fits. Phones start without those effects at tier 3 and can shed bloom, particle density and resolution.
// The switches of the address the page was opened with: scenario.js rewrites the query to its own keys before this
// module loads, so with a scenario in the address (accel=...) location.search no longer has ?stage=0 and the rest.
const params = new URLSearchParams((() => { try { return new URL(performance.getEntriesByType('navigation')[0].name).search; } catch { return location.search; } })());
const compareProbe = params.has('module');
if (compareProbe) renderer.info.autoReset = false;
const frameListeners = new Set();
export const observeFrame = fn => {
  frameListeners.add(fn); renderer.info.autoReset = false;
  return () => { frameListeners.delete(fn); renderer.info.autoReset = !compareProbe && !frameListeners.size; };
};
const glx = renderer.getContext();
const gpuName = (() => { try { const e = glx.getExtension('WEBGL_debug_renderer_info'); return (e && glx.getParameter(e.UNMASKED_RENDERER_WEBGL)) || glx.getParameter(glx.RENDERER) || ''; } catch { return ''; } })();
// integrated and software GPUs start with the mirror off; the GPU timers put it back where there is room
const integrated = /Intel(?!.*\bArc)|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render/i.test(gpuName);
let timerExt = glx.getExtension('EXT_disjoint_timer_query_webgl2');
const forced = /^[0-6]$/.test(params.get('quality') || '') ? +params.get('quality') : null;
const governing = forced === null && (!navigator.webdriver || params.has('govern'));   // test browsers opt in
let qualityPreference = 'auto';
try { const saved = localStorage.getItem('ifx-render-preference'); if (saved === 'laptop' || saved === 'max') qualityPreference = saved; } catch { /* private browsing */ }
// Max quality (Reed, 09/30): every effect on at every level, and the governor never sheds; the reader's call, for
// strong GPUs, screenshots and recordings. Battery saver ('laptop') caps at tier 4; Auto starts high and adapts.
const bestFor = pref => pref === 'laptop' ? 4 : pref === 'max' ? 0 : mobile ? 3 : 0;
let bestTier = bestFor(qualityPreference);
const tiers = BUILDERS.map(() => forced ?? (qualityPreference === 'max' ? 0 : Math.max(bestTier, integrated && governing ? 1 : 0)));   // test browsers: full quality
const ceilings = BUILDERS.map(() => bestTier);            // the best tier each level may try for now
// when a failed tier may be tried again; the wait doubles each time a level climbs back and fails straight away
const retryAt = BUILDERS.map(() => 0), backoff = BUILDERS.map(() => 30000), climbedAt = BUILDERS.map(() => -Infinity);
// with timers a level can climb back, so what each settled on is worth remembering; without them a bad moment would stick
const QKEY = 'ifx-quality-2';
if (timerExt && governing) try {
  const s = JSON.parse(localStorage.getItem(QKEY) || 'null');
  if (qualityPreference !== 'max' && s?.gpu === gpuName && s.tiers?.length === tiers.length) s.tiers.forEach((v, i) => { if (Number.isInteger(v) && v >= bestTier && v < TIERS.length) tiers[i] = v; });
} catch { /* start from the guess */ }
const tierOf = i => TIERS[tiers[i]];
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = quality.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
// ---------- lighting environments: what metal and glass reflect ----------
const pmrem = new THREE.PMREMGenerator(renderer);
const envs = {};
function envScene(kind) {
  const WAFER_AT = 3.1, s = new THREE.Scene(), box = (w, h, d, color, k, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.BackSide })); m.position.set(x, y, z); s.add(m); return m; };
  const panel = (w, h, color, k, x, y, z, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  if (kind === 'studio') {            // a dark stage: a big softbox overhead-front, cool and warm rim strips, a dim floor
    // the walls darken toward the floor, so glossy silicon and lids pick up a soft reflection gradient at any angle
    const walls = new THREE.BoxGeometry(20, 12, 20, 1, 6, 1), wc = [], wp = walls.attributes.position, low = new THREE.Color('#0b0d11'), high = new THREE.Color('#1d212a');
    for (let i = 0; i < wp.count; i++) { const c = low.clone().lerp(high, THREE.MathUtils.clamp((wp.getY(i) + 1) / 7, 0, 1)); wc.push(c.r, c.g, c.b); }
    walls.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
    const wm = new THREE.Mesh(walls, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })); wm.position.set(0, 3, 0); s.add(wm);
    panel(8, 5, '#ffffff', 4.5, 0, 7, 4, -Math.PI / 2 + 0.5, 0);
    panel(1.2, 7, '#bcd4ff', 3.2, -8, 3, -2, 0, Math.PI / 2);
    panel(1.2, 7, '#ffd9b0', 2.6, 8, 3, -2, 0, -Math.PI / 2);
    // round 5: more shapes for metal to reflect - a long overhead strip pair, a large dim front-left softbox and a
    // back-left softbox - and a floor that brightens toward the horizon, so rough metal no longer averages an empty sky
    for (const x of [-2.4, 2.4]) panel(0.9, 14, '#f4f7ff', 1.5, x, 8.8, -1, Math.PI / 2, 0);
    panel(7, 5, '#e6edf8', 1.15, -6.5, 3.2, 7.5, 0, -0.7);
    panel(6, 6, '#dfe8f6', 1.3, -6.5, 5.4, -9.6, 0, 0);   // back-left: where the tray and package cameras' reflections off flat silicon land
    const floor = new THREE.PlaneGeometry(20, 20, 1, 8), fc = [], fp = floor.attributes.position, near = new THREE.Color('#1a1d22'), far = new THREE.Color('#30343a');
    for (let i = 0; i < fp.count; i++) { const r = Math.abs(fp.getY(i)) / 10, c = near.clone().lerp(far, r); fc.push(c.r, c.g, c.b); }
    floor.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    const fm = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); fm.position.set(0, -2.9, 0); fm.rotation.x = -Math.PI / 2; s.add(fm);
  } else if (kind === 'bench' || kind === 'wafer' || kind === 'tent') {   // the compute tray's surroundings (scenes/compute-art-direction.js), both neutral, no hot panel
    const shell = at => {
      const geo = new THREE.SphereGeometry(10, 96, 64), p = geo.attributes.position, c = [];
      for (let i = 0; i < p.count; i++) { const k = at(p.getY(i) / 10, Math.atan2(p.getX(i), p.getZ(i))); c.push(k, k * 1.003, k * 1.012); }   // height, and the angle round from the front (+z)
      geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    };
    const rise = THREE.MathUtils.smoothstep, lobe = (a, at, wide) => Math.exp(-((Math.atan2(Math.sin(a - at), Math.cos(a - at)) / wide) ** 2));
    // bench: what boards, silicon and plastic mirror. Dark to well above the horizon, so nothing lies over their own colour
    // at a low angle, with two soft boxes overhead for a sheen.
    if (kind === 'bench') shell((up, a) => 0.018 + rise(up, 0.3, 0.8) * (0.1 + 0.45 * lobe(a, 0.5, 0.75) + 0.45 * lobe(a, -2.5, 0.75)));
    // wafer: the bench, and one long soft light low behind the tray, leaning, that the big dies catch from the part views in front
    // of them: a sheen across a corner of the glass-smooth silicon, the rest of it dark. It starts well above the horizon: a die
    // seen at a shallow angle from further off would mirror its foot over the whole face and go pale.
    else if (kind === 'wafer') shell((up, a) => 0.018 + rise(up, 0.3, 0.8) * (0.1 + 0.45 * lobe(a, 0.5, 0.75) + 0.45 * lobe(a, -2.5, 0.75))
      + 0.8 * lobe(a + up * 0.9, WAFER_AT, 0.25) * rise(up, 0.19, 0.36) * (1 - rise(up, 0.5, 0.85)));
    // tent: what bare metal mirrors. Soft upright lights with dark between them all the way round, above and below, so a
    // flat face runs from dark to light whichever way it looks and the light slides along it as the view goes round.
    else shell((up, a) => {
      const turn = a + up * 0.5;                       // each light leans a little, so its edge crosses a face at a slant
      const lights = lobe(turn, 0.3, 0.25) + 0.7 * lobe(turn, 1.5, 0.27) + 0.9 * lobe(turn, 2.75, 0.24) + 0.7 * lobe(turn, 3.95, 0.27) + 0.85 * lobe(turn, 5.2, 0.25);
      return 0.02 + lights * (up < 0 ? 0.2 + 0.6 * rise(up, -0.95, -0.05) : 0.95 + 0.25 * rise(up, 0, 0.8)) + 0.15 * rise(up, 0.7, 1);
    });
  } else if (kind === 'mirror') {     // what a closed GPU package's polished silicon mirrors (scenes/package-closed.js)
    // A dark room with soft lights round it, long and leaning, none with an edge: from any side one of them crosses the package as a
    // wide sheen that fades out on both sides (12/27/2026, second close-up review: with an edge it was a hard white bar, the same on
    // every die). Between them the room is dark but never black: polished silicon reads as glass.
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, toneMapped: false,
      vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vWay;
float away(float a, float at) { return abs(atan(sin(a - at), cos(a - at))); }
float soft(float a, float at) { float d = away(a, at) / 0.19; return exp(-d * d); }
void main() {
  vec3 way = normalize(vWay); float up = way.y, turn = atan(way.x, way.z) + up * 1.9;   // the angle round from the front (+z)
  float lights = soft(turn, 0.73) + 0.5 * (soft(turn, 4.5) + soft(turn, 5.76) + soft(turn, 1.99) + soft(turn, 3.25)), sheen = 0.0;   // the first is the one that follows the view (package-closed.js followView)
  for (int j = 0; j < 5; j++) { float d = away(turn, 0.80 + 1.257 * float(j)) / 0.42; sheen += exp(-d * d); }
  float k = 0.032 + 0.03 * (1.0 - smoothstep(0.0, 0.5, up)) + (0.46 * lights + 0.08 * sheen) * smoothstep(0.06, 0.2, up) * (1.0 - 0.75 * smoothstep(0.75, 0.97, up));
  gl_FragColor = vec4(k * vec3(0.97, 1.0, 1.035), 1.0);
}` })));
  } else if (kind === 'indoor') {     // a hall: rows of ceiling panels over grey walls
    box(40, 8, 40, '#3a3e44', 1, 0, 3, 0);
    for (let x = -15; x <= 15; x += 6) for (let z = -15; z <= 15; z += 6) panel(3, 1, '#fff4e6', 6, x, 6.9, z, Math.PI / 2, 0);
    panel(40, 40, '#2a2c30', 1, 0, -0.9, 0, -Math.PI / 2, 0);
  } else if (kind === 'sky') {        // dusk: deep blue overhead, amber horizon, the low sun, dark ground
    const geo = new THREE.SphereGeometry(50, 32, 16), col = [], p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50, c = new THREE.Color(); if (y > 0.05) c.set('#16264a').lerp(new THREE.Color('#0a1226'), Math.min(1, y * 1.4)); else if (y > -0.05) c.set('#d8894a'); else c.set('#141610'); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const sun = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc890').multiplyScalar(18) })); sun.position.set(-42, 8, 20); s.add(sun);
  } else if (kind === 'plated') {     // a light tent for bright plated housings alone (look.shells): the coherent module and the copper plugs, 12/25/2026
    // Bright metal reads as metal only where it mirrors both light and dark. A dark tent with soft-edged strips of light
    // round it, leaning a little, and two low bands and two high ones: whichever way a face looks, some of its picture is
    // lit and some is not. link-shell.js hangs the tent close by, so that picture slides along a face instead of standing still.
    const geo = new THREE.SphereGeometry(10, 128, 80), col = [], p = geo.attributes.position, at = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
    for (let i = 0; i < p.count; i++) {
      const el = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(p.getY(i) / 10, -1, 1))), az = Math.atan2(p.getX(i), p.getZ(i));
      const strip = THREE.MathUtils.smoothstep(.5 + .5 * Math.cos(az * 5 + .7 + el * .012), .3, .95);
      const low = .05 + (.16 + .5 * strip) * at(el, -4, 8) + (.1 + .62 * strip) * at(el, -36, 12);
      const high = .06 + (.1 + .5 * strip) * at(el, 24, 10) + (.06 + .6 * strip) * at(el, 52, 15) + .42 * at(el, 84, 8);
      const k = THREE.MathUtils.lerp(low, high, THREE.MathUtils.smoothstep(el, 0, 12));
      col.push(k * .97, k * .995, k * 1.03);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  } else if (kind === 'night') {
    box(40, 20, 40, '#0a1020', 1, 0, 5, 0);
    panel(40, 6, '#243048', 1.4, 0, 1, -19.5, 0, 0);
  } else s.add(new RoomEnvironment());
  return s;
}
function envFor(kind) { return envs[kind] ||= pmrem.fromScene(envScene(kind), kind === 'mirror' ? 0.012 : 0.04).texture; }
// Levels 3-9 (round 5): a soft studio backdrop in place of flat black, so dark hardware keeps its silhouette - lighter
// behind the subject, falling to near black at the floor - filtered in linear light and dithered by the finish pass's grain, so it does not band. Levels 0-2 keep theirs.
let backdropTex = null;
function backdrop() {
  if (backdropTex) return backdropTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), lin = g.createLinearGradient(0, 0, 0, 256);
  lin.addColorStop(0, '#121821'); lin.addColorStop(0.45, '#0d121a'); lin.addColorStop(1, '#05070b');
  g.fillStyle = lin; g.fillRect(0, 0, 256, 256);
  const rad = g.createRadialGradient(128, 100, 0, 128, 100, 150);
  rad.addColorStop(0, 'rgba(34,42,56,0.45)'); rad.addColorStop(1, 'rgba(34,42,56,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 256, 256);
  backdropTex = new THREE.CanvasTexture(c); backdropTex.colorSpace = THREE.SRGBColorSpace;
  return backdropTex;
}

export const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000);
export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.49;
controls.addEventListener('start', () => {
  tween = null; drift = null;
  if (built[ui.scene]?.inspection) { built[ui.scene].inspection.currentView = 'custom'; emit('campus-presentation'); }
  emit('user-camera');
});

export const built = [], composers = [];
function getScene(i) {
  if (!built[i]) {
    const b = BUILDERS[i].build({ quality: { ...quality, reduced }, state: ui, model: store.M, side: store.moduleSide });
    applyComputeArtDirection({ built: b, level: i, quality, matched: params.get('finish') === 'matched' });
    applyVisualDirection({ built: b, level: i, matched: params.get('finish') === 'matched' });
    // Art direction can change pulse counts unevenly (spacing limits): put every heat stream back on the one rule.
    if (b.heatFlows) balanceHeat(b.heatFlows);
    // the power layer's glow on every part that draws power, in the level's own power color (src/power-glow.js)
    attachPowerGlow(b, { color: VOLT[SCENES()[i].volt]?.css, reduced, mode: ui.mode });
    // close-ups (the package, the CPO switch): the glow round the parts that draw most covered the part being explained
    // in white (round-2 review), so it is held to a fraction there
    const glowCut = CLOSE_GLOW[i];
    if (glowCut && b.powerGlow) {
      // and halved again (about 0.15) while a part is selected, so the selection does not sit in white fog (round 5)
      const [free, picked = free / 2] = glowCut, g = b.powerGlow, boost = g.mesh.material.uniforms.uBoost, setTier = g.setTier.bind(g), update = g.update.bind(g);
      let base = boost.value;
      const apply = () => { boost.value = base * (ui.selected ? picked : free); };
      g.setTier = t => { setTier(t); base = boost.value; apply(); };
      g.update = (...a) => { apply(); return update(...a); };
    }
    b.powerGlow?.setTier(tierOf(i));
    built[i] = b;
    const lift = LOOK[i]?.lift;
    if (lift) {
      b.scene.children.forEach(o => { if (o.isLight) o.intensity *= lift; });
      b.look = { ...b.look, envIntensity: lookOf(i).envIntensity * lift };
    }
    // the hardware levels stand on the studio stage: a tiled floor and a lit ring wall (studio-stage.js)
    if (i >= 3 && params.get('stage') !== '0') { b.stage = addStudioStage(b.scene, { unit: SCENES()[i].unit, camera: b.camera, rack: i === 3, ...b.stageOptions }); b.scene.fog = null; }
    // and every bare or plated metal on them takes its family's one set of values (metal-library.js)
    if (i >= 3 && params.get('metals') !== '0') b.metals = applyMetalLibrary(b.scene, b.metalFinish);
    b.afterMetals?.(b);   // a level's own last word on its finish, once the shared passes above have run (rack-metal.js)
    const L = lookOf(i);
    b.scene.environment = envFor(L.env); b.scene.environmentIntensity = L.envIntensity; b.model = store.M;
    b.dressReflections?.(envFor);                      // a level may give some of its materials other surroundings to mirror
    // parts that mirror a room of their own (link-shell.js), so the boards and chips beside them keep the level's
    if (L.shells) for (const m of L.shells.materials) { m.envMap = envFor(L.shells.env); m.envMapIntensity = L.shells.intensity * (m.userData.shellEnv ?? 1); m.needsUpdate = true; }
    if (i >= 3 && b.scene.background?.isColor) {
      b.scene.background = backdrop();
      b.scene.fog?.color.set(0x11161f);   // the rack's floor fades into the backdrop at the horizon, not to a darker band
    }
    // desktop with a discrete GPU (round 5): finer, softer key-light shadows on the close-up levels - 4096 maps, a
    // wider PCF disk, and on the tray a frustum of ±5 units instead of ±6 (about 0.25 mm per shadow texel, was 0.6)
    if (i >= 3 && quality.shadows && !integrated) b.scene.traverse(o => {
      if (!o.isLight || !o.castShadow || !o.shadow) return;
      if (o.shadow.mapSize.x < 4096) o.shadow.mapSize.set(4096, 4096);
      o.shadow.radius = 2.5;
      const cam = o.shadow.camera;
      if (i === 4 && cam.isOrthographicCamera && cam.right > 5) { cam.left = cam.bottom = -5; cam.right = cam.top = 5; cam.updateProjectionMatrix(); }
    });
    applyMode(b);
    b._mirrors = []; b.scene.traverse(o => { if (o.isReflector) b._mirrors.push(o); });
    b._mirrors.forEach(m => { m.visible = tierOf(i).mirror; });
  }
  return built[i];
}
// the finish: a gentle filmic grade, vignette and moving grain, applied after tone mapping (display space)
const FINISH = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVignette: { value: 0.32 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVignette; varying vec2 vUv;
    float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);                        // a touch of contrast in the mids
      c *= vec3(1.0, 0.99, 0.975) + vec3(-0.01, 0.0, 0.02) * (1.0 - dot(c, vec3(0.333)));   // cool shadows, warm highlights
      float v = smoothstep(0.95, 0.25, length(vUv - 0.5) * 1.25);
      c *= mix(1.0 - uVignette, 1.0, v);
      c += (hash(vUv * 1024.0 + fract(uTime) * 97.0) - 0.5) * uGrain;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
let finishes = [], dofs = [], aos = [];
function getComposer(i) {
  if (!composers[i]) {
    // multisampled: thin struts, cables and fins stay clean instead of stair-stepping (phones keep the frame rate)
    // a stencil with it: the campus's grass blades mark their pixels there, so the shade painted on the ground under
    // them can be laid over them as well (campus-grounding.js). Only the campus on a desktop grows blades, so only it
    // gets one: every other level, and every phone, keeps the picture it had. The stencil is never copied out of the
    // multisampled picture (render-quality.js, levelStencil): that copy cost 30 to 85 ms a frame on Windows.
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: mobile ? 0 : tierOf(i).msaa, ...levelStencil(i, mobile) });
    const b = getScene(i), c = new EffectComposer(renderer, rt);
    c.addPass(new RenderPass(b.scene, camera));
    const L = lookOf(i);
    if (L.ao && !mobile) {
      const ao = new HardwareGTAOPass(b.scene, camera, 1, 1);
      ao.blendIntensity = 0.75;
      ao.updateGtaoMaterial({ radius: L.ao, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 12 });
      if (L.aoSteady) ao.steadyDenoise();
      ao.enabled = tierOf(i).ao; aos[i] = ao;
      c.addPass(ao);
    }
    // depth of field for tour close-ups (desktop): off until a tour frames a part, then focused on it every frame
    if (quality.dof && L.dof) { const dof = new HardwareBokehPass(b.scene, camera, { focus: 1, aperture: 0, maxblur: 0.006 }); dof.enabled = false; c.addPass(dof); dofs[i] = dof; }
    c.flowBloom = new UnrealBloomPass(new THREE.Vector2(1, 1), L.bloom * .7, L.bloomRadius ?? 0.28, L.threshold);
    c.flowBloom.enabled = tierOf(i).bloom;
    c.addPass(c.flowBloom);
    c.addPass(new OutputPass());
    // cheap edge AA for the tiers that have no MSAA (every mobile tier, plus the lower desktop tiers): after tone
    // mapping/output conversion so it acts on display-space color, before the grain so grain stays sharp. The
    // resolution uniform is in real device pixels and has no setSize of its own (ShaderPass/Pass no-op it), so
    // sizeComposer keeps it current on resize and on every governor ratio change.
    const fxaa = new ShaderPass(FXAAShader);
    fxaa.enabled = mobile || tierOf(i).msaa === 0;
    c.addPass(fxaa); c.fxaaPass = fxaa;
    const fin = new ShaderPass(FINISH);
    fin.uniforms.uGrain.value = L.grain ?? 0.035;
    fin.uniforms.uVignette.value = L.vignette ?? 0.32;
    c.addPass(fin); finishes[i] = fin;
    composers[i] = c;
    sizeComposer(c);
  }
  // Layer-specific bloom keeps dense heat/signal fields crisp without dimming
  // the same hardware's other layers. Reapply when returning to a cached scene.
  const L = lookOf(i);
  composers[i].flowBloom.strength = Math.min(L.bloomByMode?.[ui.mode] ?? L.bloom, L.bloomCap ?? Infinity) * .7;
  return composers[i];
}
// The programs a level's opening view draws with, all asked for at once, as soon as the level is built. Drawn without this,
// the first frame asks for them one at a time and waits for each in turn: the hall's 40-odd took 6 to 8 s with an empty
// shader cache. The driver builds them side by side, while the level's clearance map is made (12/24/2026).
function warmOpening(b, c) {
  const was = renderer.getRenderTarget(), seen = new Set();
  try {
    renderer.setRenderTarget(c.renderTarget1);
    b.scene.traverseVisible(o => {
      if (!o.isMesh && !o.isSprite && !o.isPoints && !o.isLine) return;
      for (const m of [o.material].flat()) {
        const kind = m && [m.uuid, !!o.isInstancedMesh, !!o.instanceColor, !!o.receiveShadow, !!o.isSkinnedMesh, Object.keys(o.geometry?.attributes ?? {}).join()].join('|');
        if (!m || seen.has(kind)) continue;
        seen.add(kind); renderer.compile(o, camera, b.scene);
      }
    });
  } catch (e) { console.warn('Shader programs not built ahead', e); }     // each is built when it is first drawn
  finally { renderer.setRenderTarget(was); }
}
// A level that hides part of itself until the camera is near (the hall's aisles) has that part's shader programs built
// here, once the level has drawn, instead of in the frame that first shows it: a first-time visitor's step into an aisle
// froze the page for about 1.9 s (12/23/2026). compileAsync covers hidden objects and leaves the waiting to the driver.
// Built with the composer's target set, since a program differs with the target it draws to.
async function warmHidden(b, c) {
  const from = frameN;
  await until(() => frameN >= from + 2 || !built.includes(b), 5000);
  if (!built.includes(b)) return;
  const was = renderer.getRenderTarget();
  let ready;
  try { renderer.setRenderTarget(c.renderTarget1); ready = renderer.compileAsync(b.scene, camera); }
  catch (e) { console.warn('Shader programs not built ahead', e); }
  finally { renderer.setRenderTarget(was); }
  hush(1500);                                             // the stall this makes says nothing about the frame rate
  await ready?.catch(() => { /* the level was left meanwhile: its programs are built when they are first drawn */ });
}
// The same on a phone, spread out: its first step into an aisle stalled about 0.65 s, and one call for the whole scene
// would only move that stall to the opening. Once the opening's own move is over, each hidden material's program is asked
// for in an idle moment of its own, and each picture it draws with is sent to the GPU in another.
async function warmHiddenByParts(b, c) {
  const gone = () => !built.includes(b) || composers[ui.scene] !== c, from = frameN;
  await until(() => gone() || (frameN >= from + 20 && !tween), 8000);
  const jobs = [], seen = new Set();
  b.scene.traverse(o => {
    if (!o.isMesh && !o.isSprite && !o.isPoints) return;
    for (let q = o; q; q = q.parent) if (!q.visible) {
      for (const m of [o.material].flat()) {
        const kind = m && `${m.uuid}|${!!o.isInstancedMesh}|${!!o.instanceColor}|${!!o.receiveShadow}`; if (!m || seen.has(kind)) continue;
        seen.add(kind); jobs.push(() => renderer.compile(o, camera, b.scene));
        for (const t of Object.values(m)) if (t?.isTexture && t.image && !seen.has(t)) { seen.add(t); jobs.push(() => renderer.initTexture(t)); }
      }
      return;
    }
  });
  for (const job of jobs) {
    await new Promise(r => whenIdle(r));
    if (gone()) return;
    const was = renderer.getRenderTarget();
    try { renderer.setRenderTarget(c.renderTarget1); job(); }
    catch { /* it is built when it is first drawn */ }
    finally { renderer.setRenderTarget(was); }
  }
}
function disposeScene(b) {
  b.dispose?.();                                          // anything the scene holds outside its graph (cached textures)
  b.scene.traverse(o => {
    o.shadow?.dispose();                                  // a shadow-casting light owns a render target of its own
    if (o.isReflector || o.isInstancedMesh) o.dispose();  // a mirror owns its picture, instances their places: neither is on the geometry or the material
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    const owned = new Set([...mats, o.customDepthMaterial, o.customDistanceMaterial].filter(Boolean));
    owned.forEach(m => { Object.values(m).forEach(v => v?.isTexture && v.dispose()); m.dispose(); });
  });
}
// EffectComposer.dispose frees only its own two targets; bloom and AO passes hold render targets of their own
function disposeComposer(c) { if (!c) return; c.passes.forEach(p => p.dispose?.()); c.dispose(); }
// a composer keeps the pixel ratio it was built with unless told, so a lower resolution tier would only shrink the
// final picture while every pass still drew at full size
function sizeComposer(c) {
  c.setSize(view.clientWidth, view.clientHeight);
  if (c.tierRatio !== ratio) { c.tierRatio = ratio; c.setPixelRatio(ratio); }
  // FXAA's resolution is real device pixels (CSS size times the render pixel ratio), and nothing resizes it for us.
  if (c.fxaaPass) c.fxaaPass.material.uniforms.resolution.value.set(1 / (view.clientWidth * ratio), 1 / (view.clientHeight * ratio));
}
// put level i's effects at its tier; the renderer-wide settings follow the level on screen. True if the size changed.
function applyTier(i) {
  const t = tierOf(i), c = composers[i];
  built[i]?._mirrors.forEach(m => { m.visible = t.mirror; });
  if (aos[i]) aos[i].enabled = t.ao;
  if (c?.flowBloom) c.flowBloom.enabled = t.bloom;
  built[i]?.flowRibbons?.setQuality({ halo: t.halo });
  for (const key of ['flows', 'dataFlows', 'heatFlows'])
    for (const f of built[i]?.[key] || []) f.setRenderBudget?.(t.particles);
  built[i]?.powerGlow?.setTier(t);
  built[i]?.setRenderTier?.(t);   // levels with their own overlays (the package's HBM waterfall) follow the tier too
  if (c) for (const rt of [c.renderTarget1, c.renderTarget2]) { const n = mobile ? 0 : t.msaa; if (rt.samples !== n) { rt.samples = n; rt.dispose(); } }
  if (c?.fxaaPass) c.fxaaPass.enabled = mobile || t.msaa === 0;
  if (i !== ui.scene) return false;
  emit('render-quality');
  renderer.shadowMap.autoUpdate = t.liveShadows; renderer.shadowMap.needsUpdate = true;   // a frozen map still draws once
  const r = Math.min(maxRatio, t.ratio);
  if (r === ratio) return false;
  ratio = r; renderer.setPixelRatio(ratio); return true;
}
// what a tier actually changes on level i: tiers that shed an effect this level lacks are the same tier here
const looksLike = (i, n) => { const t = TIERS[n]; return [t.mirror && built[i]?._mirrors.length > 0, t.ao && !!aos[i], t.dof && !!dofs[i], mobile ? 0 : t.msaa, t.liveShadows && quality.shadows, Math.min(maxRatio, t.ratio), t.bloom, t.halo && !!built[i]?.flowRibbons, t.particles].join(); };
function stepFrom(i, dir) {
  const now = looksLike(i, tiers[i]);
  for (let n = tiers[i] + dir; n >= ceilings[i] && n < TIERS.length; n += dir) if (looksLike(i, n) !== now) return n;
  return null;
}
const gov = { frames: [], gpu: [], cpu: [], quietUntil: 0, q: [], live: null, t0: 0, drawMs: 0, workMs: 0, healthy: 0 };
const hush = ms => { gov.frames.length = gov.gpu.length = gov.cpu.length = 0; gov.healthy = 0; gov.quietUntil = Math.max(gov.quietUntil, performance.now() + ms); };
function setTier(i, n) {
  tiers[i] = n;
  if (applyTier(i)) resize();
  hush(2000);                                             // let the new tier settle before judging it
  if (timerExt) try { localStorage.setItem(QKEY, JSON.stringify({ gpu: gpuName, tiers })); } catch { /* not remembered */ }
}
// GPU time per frame, from timer queries where the browser has them (Chromium on desktop): read a few frames late.
// A lost context invalidates the queries and the extension; start again once it is back.
function gpuBegin() {
  if (!governing || !timerExt || gov.live || gov.q.length > 7) return;   // a GPU that is behind has several frames queued
  gov.live = glx.createQuery(); glx.beginQuery(timerExt.TIME_ELAPSED_EXT, gov.live);
}
function gpuEnd() {
  if (!timerExt || (!gov.live && !gov.q.length)) return;
  if (gov.live) { glx.endQuery(timerExt.TIME_ELAPSED_EXT); gov.q.push(gov.live); gov.live = null; }
  const disjoint = glx.getParameter(timerExt.GPU_DISJOINT_EXT), settled = performance.now() >= gov.quietUntil;
  while (gov.q.length && glx.getQueryParameter(gov.q[0], glx.QUERY_RESULT_AVAILABLE)) {
    const q = gov.q.shift(), ns = glx.getQueryParameter(q, glx.QUERY_RESULT); glx.deleteQuery(q);
    if (!disjoint && settled) gov.gpu.push(ns / 1e6);
  }
}
canvas.addEventListener('webglcontextlost', () => { gov.q.length = 0; gov.live = null; timerExt = null; });
canvas.addEventListener('webglcontextrestored', () => { timerExt = glx.getExtension('EXT_disjoint_timer_query_webgl2'); hush(2000); });
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
// the frame time a reader feels: the mean interval without the slowest 5%, so one hitch is no verdict. Not the median:
// a GPU that falls behind delivers frames in bursts, a few at the display's rate and then a long stall, and the median
// of that reads 60 fps while the page runs at 15.
const felt = a => { const s = a.slice().sort((x, y) => x - y); s.length -= Math.floor(s.length * 0.05); return s.reduce((x, y) => x + y, 0) / s.length; };
// Sustained rendering pressure below ~50 fps sheds one tier, below 25 fps two.
// CPU includes animation updates and render submission, not just draw calls.
// Ignore idle-GPU frame caps. Recovery needs three healthy windows plus the
// failed-tier cooldown, preventing rapid quality oscillation.
function govern(raw) {
  const now = performance.now();
  if (!governing || qualityPreference === 'max' || now < gov.quietUntil) return;
  if (!gov.frames.length) gov.t0 = now;
  gov.frames.push(raw * 1000); gov.cpu.push(gov.workMs);
  if (gov.frames.length < 90 && !(now - gov.t0 > 1800 && gov.frames.length >= 12)) return;
  const i = ui.scene, frame = felt(gov.frames), cpu = felt(gov.cpu);
  const gpu = timerExt && gov.gpu.length >= Math.max(4, Math.min(30, gov.frames.length / 3)) ? median(gov.gpu) : null;
  gov.frames.length = gov.gpu.length = gov.cpu.length = 0; gov.judged = { frame, gpu, cpu };
  const pressure = qualityPressure({ frame, gpu, cpu });
  gov.healthy = pressure === -1 ? gov.healthy + 1 : 0;
  if (pressure > 0) {
    let n = stepFrom(i, 1);
    if (n !== null && pressure === 2) { const was = tiers[i]; tiers[i] = n; n = stepFrom(i, 1) ?? n; tiers[i] = was; }
    if (n !== null) {
      if (now - climbedAt[i] < 20000) backoff[i] = Math.min(300000, backoff[i] * 2);
      ceilings[i] = n; retryAt[i] = now + backoff[i]; setTier(i, n);
    }
  } else if (gov.healthy >= 3) {
    if (now >= retryAt[i]) ceilings[i] = bestTier;         // a tier that failed gets another chance once its wait is up
    const n = stepFrom(i, -1); if (n !== null) { climbedAt[i] = now; setTier(i, n); }
  }
}
export const qualityInfo = () => ({ gpu: gpuName, integrated, timers: !!timerExt, governing, tiers: [...tiers], ceilings: [...ceilings], ratio,
  preference: qualityPreference, bloom: composers[ui.scene]?.flowBloom?.enabled ?? null, particleFraction: tierOf(ui.scene)?.particles ?? 1,
  cpuMs: gov.judged?.cpu ?? null,
  gpuMs: gov.gpu.length >= 10 ? median(gov.gpu) : gov.judged?.gpu ?? null, drawMs: gov.drawMs,
  composerRatio: composers[ui.scene]?.tierRatio ?? null, ao: aos[ui.scene] ? aos[ui.scene].enabled : null, judged: gov.judged ?? null, pending: gov.q.length, quietFor: Math.max(0, gov.quietUntil - performance.now()), window: gov.frames.length });
// Laptop is a conservative starting floor, never a fixed quality lock.
export function setQualityPreference(value) {
  if (!['auto', 'laptop', 'max'].includes(value)) return;
  qualityPreference = value; bestTier = bestFor(value);
  try { localStorage.setItem('ifx-render-preference', value); } catch { /* optional */ }
  for (let i = 0; i < tiers.length; i++) {
    ceilings[i] = bestTier; retryAt[i] = 0; backoff[i] = 30000;
    // Returning to Auto permits measured recovery; avoid a sudden expensive jump.
    if (forced === null && value === 'max') tiers[i] = 0;
    else if (forced === null && value === 'auto' && !timerExt) tiers[i] = Math.max(bestTier, integrated ? 1 : 0);
    else if (forced === null && tiers[i] < bestTier) tiers[i] = bestTier;
    if (built[i]) applyTier(i);
  }
  if (ui.scene >= 0) { applyTier(ui.scene); resize(); }
  emit('render-quality');
}
// for probes: put level i at tier n; `hold` keeps it there (it may still step down, never up)
export const forceTier = (n, { hold = false, i = ui.scene } = {}) => { ceilings[i] = hold ? n : Math.min(ceilings[i], n); retryAt[i] = hold ? Infinity : 0; setTier(i, n); };
export const renderScale = () => ratio;
export const getRenderer = () => renderer;
function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  hush(1000);                                             // a new size is a new workload; judge it once it settles
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w / h < 0.9 ? 48 : 35; camera.updateProjectionMatrix();
  const inspection = built[ui.scene]?.inspection;
  const named = inspection?.views?.[inspection.currentView];
  const selected = ui.selected && hotspotsFor(ui.scene)[ui.selected];
  if (selected?.view.detailSize && !cinema && inspection?.currentView !== 'custom') {
    const fitted = frame(built[ui.scene], selected);
    if (tween) {
      tween.p1.fromArray(fitted.pos); tween.t1.fromArray(fitted.target);
      if (tween.arc) {
        tween.arc.s1.setFromVector3(tween.p1.clone().sub(tween.t1));
        const turn = tween.arc.s1.theta - tween.arc.s0.theta;
        tween.arc.dTheta = turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;
      }
    }
    else { camera.position.fromArray(fitted.pos); controls.target.fromArray(fitted.target); }
  }
  if (named && !tween && !cinema) {
    const preset = cameraPreset(named);
    camera.position.fromArray(preset.pos); controls.target.fromArray(preset.target);
  }
  if (built[ui.scene]?.housingBounds && !ui.selected && !named?.detailSize && inspection?.currentView !== 'custom' && !tween && !cinema) {
    const fitted = housingFrame({ pos: camera.position.toArray(), target: controls.target.toArray() });
    camera.position.fromArray(fitted.pos); controls.target.fromArray(fitted.target);
  }
  composers.forEach(c => c && sizeComposer(c));
  // resizing clears the canvas; draw straight away so a strip opening below the view never flashes it black
  if (ui.scene >= 0 && built[ui.scene] && composers[ui.scene]) { controls.update(); drawFrame(); updatePins(); }
}
new ResizeObserver(resize).observe(view);
// the key hints are for first contact: gone after the first drag or scroll in the view
for (const ev of ['pointerdown', 'wheel']) view.addEventListener(ev, () => document.body.classList.add('looked'), { once: true, passive: true });

// ---------- camera tween ----------
let tween = null;
const V = (a) => new THREE.Vector3(...a);
// ---------- framing a part: on screen, clear of the page's overlays, nothing solid in front of it ----------
// The views in the scene files are hand-set; scenario variants move geometry under them. So before flying to a part,
// check the preset: the part must land inside the clear middle of the view (not under the title, buttons, tour
// control or clock), and a ray from the camera to the part must not hit anything solid first. If either fails,
// re-aim toward the part, then swing the camera higher or around it until the line of sight is clear.
const _ray = new THREE.Raycaster(), _cam = new THREE.PerspectiveCamera();
function solidsOf(b) {
  if (!b._solids) {
    b._solids = [];
    b.scene.traverse(o => {
      if (!(o.isMesh || o.isInstancedMesh) || o.isSprite) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some(m => m && m.depthWrite !== false && !(m.transparent && m.opacity < 0.6))) b._solids.push(o);
    });
  }
  const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  return b._solids.filter(shown);
}
function safeBox() {
  // the clear area in normalized device coordinates, from the overlays actually on screen
  const vr = view.getBoundingClientRect(), box = { x0: -0.82, x1: 0.82, y0: -0.8, y1: 0.8 };
  const toY = px => 1 - 2 * (px - vr.top) / vr.height;
  // a level whose overview carries captions under its hardware (the module) also keeps them off the bottom HUD
  const bottom = built[ui.scene]?.presentation?.clearBottomHud ? ['.hud.bl .hint', '.hud.bl .scalebar', '#legend'] : [];
  // on a phone the side levels' variant toggles stack under the title, over the model: keep the overview below them
  // (round-5 review: the module sat under its toggles with empty view beneath)
  const toggles = vr.width < 640 ? ['#optics-variant', '#module-side', '#cpo-variant', '#cooling-lift', '#assembly-toggle'] : [];
  for (const sel of ['.hud.tl', '.hud.tr', '.present-launch', '#hud-btns', ...toggles, ...bottom]) {        // the clock and the phone buttons sit below the view
    const el = document.querySelector(sel); if (!el || el.hidden || getComputedStyle(el).display === 'none') continue;
    const r = el.getBoundingClientRect(); if (!r.width) continue;
    if (r.top - vr.top < vr.height / 2) box.y1 = Math.min(box.y1, toY(r.bottom + 14));   // overlay along the top
    else box.y0 = Math.max(box.y0, toY(r.top - 14));                                        // along the bottom
  }
  return box;
}
function onScreen(pos, target, part, box) {
  _cam.copy(camera); _cam.position.copy(pos); _cam.lookAt(target); _cam.updateMatrixWorld();
  // project at the view's size as it is now, not as the camera last saw it: a tour step that opens or closes the
  // clock strip resizes the view before the ResizeObserver catches up, and a part framed at the old aspect can land
  // off screen once it does (the overview's racks stop on a phone, right after the outage clock closes)
  const w = view.clientWidth, h = view.clientHeight;
  if (w && h) { _cam.aspect = w / h; _cam.fov = w / h < 0.9 ? 48 : 35; _cam.updateProjectionMatrix(); }
  const v = part.clone().project(_cam);
  return v.z < 1 && v.x > box.x0 && v.x < box.x1 && v.y > box.y0 && v.y < box.y1;
}
// Large meshes (the hall's racks are one of about a million triangles) are tested through a triangle grid built
// as the level opens (tri-grid.js: the same answer as three's raycast, a few hundred times faster); the rest, and any
// mesh moved since its grid was made, through three's raycast as before.
function clearLine(b, pos, part) {
  const d = part.clone().sub(pos), dist = d.length(), far = dist * 0.85;
  d.normalize();
  const rest = [];
  for (const o of solidsOf(b)) {
    const g = b._triGrids?.get(o);
    if (g?.fresh()) { if (g.hits(pos, d, far)) return false; } else rest.push(o);
  }
  _ray.set(pos, d); _ray.near = 0; _ray.far = far;
  return _ray.intersectObjects(rest, false).length === 0;
}
// the triangle grids for a level's large solid meshes: built as the level opens, behind the veil, and for meshes that
// join later (a level's late-loading model), between frames once the level's solids change
function buildTriGrids(b) {
  const grids = b._triGrids ||= new Map(), tried = b._triTried ||= new WeakSet(), t0 = performance.now();
  b.scene.traverse(o => {
    if (!(o.isMesh || o.isInstancedMesh) || o.isSprite || tried.has(o)) return;
    tried.add(o);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some(m => m && m.depthWrite !== false && !(m.transparent && m.opacity < 0.6))) return;
    o.updateMatrixWorld();
    const g = buildTriGrid(o); if (g) grids.set(o, g);
  });
  clearanceStats.gridMs += performance.now() - t0; clearanceStats.grids = grids.size;
}
// a part's view for the view's shape: a part may carry its own `portrait` view for tall (phone) frames
const viewFor = h => (h.view.portrait && view.clientWidth / Math.max(1, view.clientHeight) < 0.9 ? h.view.portrait : h.view);
// A part's view: the fitted one below, or this project's own where part-views.js names the part (carried from the
// Unreal build's review). An own view is used only on wide pages, and only if it keeps the pin in the clear area with
// a clear line of sight to it; otherwise the fitted view stands.
export function frame(b, h) {
  const fit = fitFrame(b, h), hs = hotspotsFor(ui.scene);
  // ?ownviews=0: the fitted views only (the Unreal build's level export reads them and applies its own part views itself)
  if (b !== built[ui.scene] || view.clientWidth / Math.max(1, view.clientHeight) < 0.9 || params.get('ownviews') === '0') return fit;
  const id = Object.keys(hs).find(k => hs[k] === h), own = id && ownView(SCENES()[ui.scene].id, id, store.M.accel.id, ui.mode);
  if (!own) return fit;
  const hv = viewFor(h), box = safeBox(), part = V(h.pos);
  const preset = hv.detailSize ? fitComponent(hv, view.clientWidth, view.clientHeight, box) : hv;
  const v = own.pos ? { pos: own.pos, target: own.target } : viewOps({ fit, preset, pin: h.pos }, own.ops);
  const pos = V(v.pos); let target = V(v.target);
  // as the fitted view does: slide the aim toward the part until its pin lands in the clear area (the page's title and
  // buttons cover more of the view here than the Unreal app's did)
  for (let k = 0.25; k <= 1.001 && !onScreen(pos, target, part, box); k += 0.25) target = V(v.target).lerp(part, k);
  if (!onScreen(pos, target, part, box) || !(own.sight === 'accepted' || clearLine(b, pos, part))) return { ...fit, own: 'kept the fitted view' };
  return { pos: pos.toArray(), target: target.toArray(), own: 'own view', fit };
}
function fitFrame(b, h) {
  const part = V(h.pos), box = safeBox(), hv = viewFor(h);
  const preset = hv.detailSize ? fitComponent(hv, view.clientWidth, view.clientHeight, box) : hv;
  let pos = V(preset.pos), target = V(preset.target);
  // 1. on screen: slide the aim toward the part until it lands in the clear area
  for (let k = 0.25; k <= 1.001 && !onScreen(pos, target, part, box); k += 0.25) target = V(hv.target).lerp(part, k);
  // (an `exact` view is set by hand in the gap under a lifted layer, which may still be seated when this is asked)
  if (hv.exact || clearLine(b, pos, part)) return { pos: pos.toArray(), target: target.toArray() };
  // 2. line of sight: orbit the camera about the aim point, keeping the distance
  const off = pos.clone().sub(target), s = new THREE.Spherical().setFromVector3(off);
  // higher first; then lower, to look in under something lifted (the tray's cold plates), never below the floor
  for (const dPhi of [-0.25, -0.5, -0.75, -1.0, 0.25, 0.45]) for (const dTheta of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4]) {
    const t = s.clone(); t.phi = Math.min(1.45, Math.max(0.12, t.phi + dPhi)); t.theta += dTheta;
    const p = target.clone().add(new THREE.Vector3().setFromSpherical(t));
    if (clearLine(b, p, part) && onScreen(p, target, part, box)) return { pos: p.toArray(), target: target.toArray() };
  }
  return { pos: pos.toArray(), target: target.toArray() };   // nothing clear found: keep the preset
}
// ---------- depth of field: focus on the part a tour is showing ----------
// Blur grows with distance from the focal plane; scaling the aperture by 1/focus makes it look the same at every scale.
const _fp = new THREE.Vector3();
let campusSoftFocus = true, campusFocusStrength = 0;
function focusDof() {
  // the campus's lamp light is for a camera near the ground: the level is told how near this one is (soft-focus.js)
  built[ui.scene]?.nearGround?.(nearGroundStrength(camera.position.distanceTo(controls.target), camera.position.y), camera.position.y);
  const d = dofs[ui.scene]; if (!d) return;
  const campus = !!built[ui.scene]?.cinematography;
  const h = (cinema || campus) && ui.selected && hotspotsFor(ui.scene)[ui.selected];
  const soft = campus && campusSoftFocus;
  // The campus's soft focus is for views from the air: it fades to nothing as the camera comes down to the ground,
  // with a part picked or not, and the pass (a second draw of the whole scene, for its depth) goes with it. Near the
  // ground the same blur is the look of a scale model (soft-focus.js).
  const k = campus ? softFocusStrength(camera.position.distanceTo(controls.target), camera.position.y) : 1;
  if (campus) campusFocusStrength = soft ? k : 0;
  d.enabled = (campus ? soft && k > 0 : !!h) && tierOf(ui.scene).dof;
  if (!d.enabled) return;
  const focus = Math.max(0.01, camera.position.distanceTo(h ? _fp.set(...h.pos) : controls.target));
  d.uniforms.focus.value = focus;
  d.uniforms.aperture.value = (campus && !h ? 0.0035 : 0.0045) / focus * k;
  d.uniforms.maxblur.value = (campus && !h ? 0.004 : 0.006) * k;
}

// strength: how much of the soft focus the campus camera gets where it stands now (0 near the ground, 1 from the air)
export const campusFocusInfo = () => ({ enabled: campusSoftFocus, available: !!dofs[1] && tierOf(1).dof, strength: campusFocusStrength });
export function setCampusFocus(enabled) { campusSoftFocus = !!enabled; emit('campus-presentation'); }
function housingFrame(c) {
  const b = built[ui.scene], safe = safeBox();   // `housingSafe`: a level that knows better where its hardware may stand, beside the title and not only under it
  return fitHousing(c, b?.housingBounds, view.clientWidth, view.clientHeight, b?.housingSafe?.(view.clientWidth, view.clientHeight, safe) || safe);
}
// phones held upright (round-1 review, 10/11/2026): the rack's overview closes in a little, since it sat small in the
// frame, and the package's pulls back, since it cut pins off at the sides
const PORTRAIT_PULL = { 3: .9, 5: 1.4 };
function cameraPreset(c) {
  if (c.detailSize) return frame(built[ui.scene], { pos: c.focus, view: c });
  return housingFrame(cameraPresetFor(c, view.clientWidth, view.clientHeight, PORTRAIT_PULL[ui.scene]));
}
const overviewCamera = b => ({ ...b.camera, ...(b.cameraByMode?.[ui.mode] || {}) });
// The floor reflections of the level on screen, rendered before the view and outside its render call (fx.js floorMirror says why).
function drawMirrors() { const b = built[ui.scene]; if (b?._mirrors) for (const m of b._mirrors) if (m.visible && m.userData.renderMirror) m.userData.renderMirror(renderer, b.scene, camera); }
// One frame of the level on screen. The renderer walks the whole scene to refresh world matrices at the start of every
// render call, and a frame has up to four (reflection, shadow-casting view, ambient-occlusion depth, the view): 9 % of the
// hall's main-thread time (tools/cpu-profile.mjs, 12/03/2026). Nothing moves between those calls, so the matrices are
// refreshed once here and the calls told not to.
function drawFrame() {
  const scene = built[ui.scene].scene;
  scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false;
  // Live shadows the same way: with autoUpdate on, every one of those render calls drew the shadow map again (three
  // times a frame in the hall). The first call of the frame draws it; the rest reuse it.
  const shadows = renderer.shadowMap, live = shadows.autoUpdate;
  if (live) { shadows.needsUpdate = true; shadows.autoUpdate = false; }
  try { drawMirrors(); composers[ui.scene].render(); } finally { scene.matrixWorldAutoUpdate = true; shadows.autoUpdate = live; }
}
// A level that opens closed (presentation.startClosed: the pluggable module) is closed here and opens on its assembled view;
// select() opens it for a picked part, and the Assembly control opens it by hand.
// Test browsers keep the open teaching view the gates under tools/ measure (flows, overview framing, pins, part cameras),
// as they do for the frame governor; ?closed opts one in.
const opensClosed = !navigator.webdriver || params.has('closed');
function closeForOpening(b) {
  const p = b?.presentation; if (!opensClosed || !p?.startClosed) return false;
  if (p.explode !== 0 || p.amount !== 0) { p.setExplode(0, { immediate: true }); renderer.shadowMap.needsUpdate = true; }
  return true;
}
const openingCamera = b => b?.camera?.lifted && b.cooling?.lifted ? { ...b.camera, ...b.camera.lifted } : b?.presentation?.assembledCamera && b.presentation.explode < 0.5 ? { ...overviewCamera(b), ...b.presentation.assembledCamera } : overviewCamera(b);
export function setCampusView(name) {
  const c = built[ui.scene]?.cinematography?.views[name]; if (!c) return;
  emit('user-camera');
  deselect();
  const opening = cameraPreset(c);
  flyTo(opening.pos, opening.target, reduced ? 0.01 : 1.8);
  emit('campus-presentation', { view: name });
}

// ---------- camera moves ----------
// Plain moves slide straight. Cinematic moves (tours) arc: the camera swings around the moving aim point,
// rising and pulling back mid-move, then settles into a slow orbit and push-in while the part is on screen.
let cinema = false, drift = null, driftSign = 1, tourPace = 1;
export const setCinema = on => { cinema = on; if (!on) drift = null; };
// a faster tour flies faster too, by the square root so 8x still reads as a move rather than a cut
export const setTourPace = p => { tourPace = p; };
// level transitions: Full is the whole dive (about 2 s a level), Quick the same moves in about 60% of the time, Instant
// a straight cut. The reader's choice is remembered; reduced motion always cuts.
const TRANSITIONS = { full: 1, quick: 0.6, instant: 0 };
let transitions = 'quick';
try { const v = localStorage.getItem('ifx-transitions'); if (Object.hasOwn(TRANSITIONS, v)) transitions = v; } catch { /* stay at Quick */ }
export function setTransitions(v) {
  if (!Object.hasOwn(TRANSITIONS, v)) return;
  transitions = v;
  try { localStorage.setItem('ifx-transitions', v); } catch { /* not remembered, still works */ }
}
const easeIn = u => u * u * u, easeOut = u => 1 - (1 - u) ** 3, easeIn2 = u => u * u;
// a straight move with its own easing, for the level transitions: no arc, no drift when it lands
function glide(pos, target, dur, curve) {
  drift = null;
  if (built[ui.scene]) clearanceOf(built[ui.scene]);     // a level opening: start its clearance map now
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone(), u: 0, dur: reduced ? 0.01 : dur, arc: null, curve, still: true };
}
export function flyTo(pos, target, dur = 1.1, { detail = false } = {}) {
  drift = null;
  tween = makeTween(pos, target, dur, { detail });
  if (!reduced && tween.dur > 0.05) clearTween(tween);
}
// a move from where the camera is now, as flyTo would make it (also used to plan the next move ahead of time)
function makeTween(pos, target, dur, { detail = false } = {}) {
  const p1 = V(pos), t1 = V(target);
  if (reduced) dur = 0.01;
  let arc = null;
  if ((cinema || detail) && !reduced) {
    const s0 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    const s1 = new THREE.Spherical().setFromVector3(p1.clone().sub(t1));
    let dTheta = s1.theta - s0.theta; dTheta -= Math.round(dTheta / (2 * Math.PI)) * 2 * Math.PI;   // the short way round
    const travel = controls.target.distanceTo(t1) / Math.max(s0.radius, s1.radius);
    arc = { s0, s1, dTheta, lift: Math.min(0.35, 0.12 + 0.25 * Math.min(1, travel)), pull: Math.min(0.45, 0.15 + 0.3 * Math.min(1, travel)) };
    dur = Math.min(3.4, Math.max(1.8, 1.6 + Math.abs(dTheta) * 0.6 + Math.abs(Math.log(s1.radius / s0.radius)) * 0.45 + travel * 0.6)) / Math.sqrt(tourPace);
    if (detail && !cinema) {
      // A restrained orbit and dolly descend into the component. Settle at the
      // authored angle; no perpetual drift after a reader selects a part.
      arc.lift = .055; arc.pull = .025;
      dur = Math.min(2.1, 1.55 + Math.abs(dTheta) * .16);
    }
  }
  return { p0: camera.position.clone(), t0: controls.target.clone(), p1, t1, u: 0, dur, arc, still: detail && !cinema };
}
// Once a move has landed, plan the moves the reader is likely to make next while the page is idle: from a part, to
// the parts either side of it in the list; from the overview, to the first part. Stepping on (Next, Previous, the next
// row) then finds its plan waiting instead of searching on the tap.
let prefetchFor = null;
function prefetchNeighbours() {
  if (reduced || cinema) return;
  const key = `${ui.scene}:${ui.mode}:${ui.selected}`; if (prefetchFor === key) return;
  prefetchFor = key;
  const parts = partsFor(ui.scene), i = parts.findIndex(q => q.id === ui.selected);
  const next = (ui.selected ? [parts[i + 1], parts[i - 1]] : [parts[0]]).filter(Boolean);
  let job = null;
  const step = deadline => {
    if (tween || prefetchFor !== key || `${ui.scene}:${ui.mode}:${ui.selected}` !== key) return;   // the reader moved on
    if (!job) {
      const q = next.shift(); if (!q) return;
      const h = hotspotsFor(ui.scene)[q.id], b = built[ui.scene];
      if (h?.view && b) { const f = frame(b, h); const tw = makeTween(f.pos, f.target, 1.1, { detail: !!h.view.detailSize }); if (tw.dur > 0.05) job = planTween(tw, false); }
    }
    const t0 = performance.now(), budget = idleBudget(deadline);
    while (job && performance.now() - t0 < budget) if (job.next().done) job = null;
    if (job || next.length) whenIdle(step);
  };
  whenIdle(step);
}
// ---------- clearance: a move never passes through (or skims) anything solid ----------
// Sample the move's path with the same math the playback uses, test each step against the level's solid geometry,
// and detour the path (see camera-path.js) until it is clear. Mid-move the camera keeps a margin from surfaces that
// grows with its distance from the aim point (a roof two metres under a camera framing a building 40 m off reads as
// flying through it), tapering to nothing at the two ends, whose framing is fixed. The geometry is tested through a
// voxel map built once per level (occupancy.js); plans are cached per move, so stepping back and forth through a
// level's parts plans each flight once.
// per unit of aim distance: the margin around the camera, a framing's own reach, the clear view ahead (all mid-move)
const CLEAR = 0.075, HOME = 0.03, SIGHT = 0.55;
// what an intrusion into the margin or the view costs, by how far in it reaches (the flights gate holds 80%)
const MARGIN_TIERS = [[0.85, 0.3], [0.7, 1], [0.45, 3], [0.2, 10]], BAND = 0.05;   // BAND: the outer band only
const flightPlans = new WeakMap();
// for the flights gate: how often the voxel map was built, what the last build and plan cost, what the plan chose
export const clearanceStats = { gridMs: 0, grids: 0, overlays: 0, overlayMs: 0, builds: 0, buildMs: 0, standIn: 0, unplanned: 0, plans: 0, planMs: 0, hits: 0, prefetched: 0, clear: true, pending: false };
// Background work runs in the gaps between frames: a slice takes part of what is left of a gap (at most 4 ms, in a
// gap of 4 ms or more). A page that leaves no such gap (a heavy level on a phone) still gets a 3 ms slice every
// 100 ms, so the work finishes in seconds, not minutes, at a cost of about 3% of the main thread meanwhile.
const whenIdle = f => {
  if (!window.requestIdleCallback) { setTimeout(() => f(null), 100); return; }
  const t0 = performance.now();
  const wait = d => (d.didTimeout || d.timeRemaining() >= 4 || performance.now() - t0 > 100 ? f(d) : requestIdleCallback(wait, { timeout: 100 }));
  requestIdleCallback(wait, { timeout: 100 });
};
const idleBudget = d => (d && !d.didTimeout && d.timeRemaining() >= 4 ? Math.min(4, d.timeRemaining() - 1) : 3);
// The level's clearance map for what is on screen now. It is two maps queried together: a base map of the level as
// it opened (built whole behind the veil), and a small overlay of whatever has appeared since, which is mostly a
// layer's own flows and parts (a few hundred to a few tens of thousands of triangles, a few ms to build, so a layer
// switch costs next to nothing). Things the base holds that a layer hides stay in it: the planner keeps clear of
// them too, which only makes it more careful. When much more appears than an overlay should carry (a level's
// late-loading model), a new base builds in the gaps between frames and the old one stands in meanwhile.
// Returns { map, exact } (exact: false while standing in), or null before the level has a base.
const OVERLAY_MAX = 60000;                                 // triangles: more than this rebuilds the base instead
function clearanceOf(b, { load = 0 } = {}) {
  // Walked fresh each time (solidsOf caches its list at the first framing, before late assets such as the hall's
  // Blender finish have joined the scene). Anything that reads as a surface counts: opaque-looking meshes, including
  // the wide flow ribbons that draw without depth (a camera inside a glowing cable tray fills the frame with it), but
  // not lines, additive glows, faint veils, sky domes (seen from inside) or printed decals (flush on a surface that
  // already counts).
  const solids = [], shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  b.scene.traverse(o => {
    if (!(o.isMesh || o.isInstancedMesh) || o.isSprite || o.isLine2 || o.isLineSegments2 || o.userData.printed || !shown(o)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some(m => m && m.visible !== false && !m.isLineMaterial && m.side !== THREE.BackSide && m.blending !== THREE.AdditiveBlending && !(m.transparent && m.opacity < 0.6))) solids.push(o);
  });
  const sig = `${solids.length}:${solids.reduce((n, o) => n + o.id, 0)}`;
  const base = b._clearanceBase;
  const maps = b._clearanceMaps ||= new Map(), key = base ? `${base.id}|${sig}` : null;
  if (key && maps.has(key)) return { map: maps.get(key), exact: true };
  // the surroundings (ground, a horizon's ridgeline, a studio floor: flat and as wide as the level) are never flown
  // into and would stretch the map's cells to the horizon: they stay out of it
  const span = new THREE.Box3(), size = new THREE.Vector3(), box = new THREE.Box3();
  solids.forEach(o => span.expandByObject(o));
  const wide = Math.max(span.max.x - span.min.x, span.max.z - span.min.z);
  const rest = solids.filter(o => {
    box.setFromObject(o).getSize(size);
    const across = Math.max(size.x, size.z);
    return !(size.y < 0.02 * across && across >= 0.9 * wide);
  });
  const tris = o => { const g = o.geometry, n = g?.index ? g.index.count : g?.attributes?.position?.count || 0; return n / 3 * (o.isInstancedMesh ? o.count : 1); };
  const extra = base ? rest.filter(o => !base.set.has(o)) : rest;
  const extraTris = extra.reduce((n, o) => n + tris(o), 0);
  const compose = (bm, ov) => ({
    cell: bm.occ?.cell ?? ov?.cell ?? 1,
    near: (p, r) => !!(bm.occ?.near(p, r) || ov?.near(p, r)),
    segment: (a, c, r0, r1, o) => !!(bm.occ?.segment(a, c, r0, r1, o) || ov?.segment(a, c, r0, r1, o)),
  });
  if (base && extraTris <= OVERLAY_MAX) {
    // a small overlay, built now
    const t0 = performance.now(), ov = extra.length ? occupancyBuilder(extra, { maxCells: 8_000_000 }) : null;
    if (ov) ov.step();
    const map = { sig: key, occ: compose(base, ov?.result) };
    maps.set(key, map); if (maps.size > 6) maps.delete(maps.keys().next().value);
    clearanceStats.overlays++; clearanceStats.overlayMs = Math.max(clearanceStats.overlayMs, performance.now() - t0);
    return { map, exact: true };
  }
  // a new base: now (behind the veil), or between frames with the old base standing in
  const finish = next => {
    const nb = { id: (base?.id || 0) + 1, set: new Set(next.rest), occ: next.builder.result };
    b._clearanceBase = nb; b._clearanceNext = null; maps.clear();
    clearanceStats.builds++; clearanceStats.buildMs = next.ms; clearanceStats.pending = false;
  };
  if (b._clearanceNext?.sig !== sig) {
    if (!load) whenIdle(() => { if (built.includes(b)) buildTriGrids(b); });   // solids changed: grids for any new ones
    b._clearanceNext = { sig, rest, builder: occupancyBuilder(rest), ms: 0 };
    clearanceStats.pending = true;
    const next = b._clearanceNext;
    const slice = deadline => {
      if (b._clearanceNext !== next || !built.includes(b)) return;   // superseded, finished at load, or level disposed
      const t0 = performance.now(), done = next.builder.step(idleBudget(deadline));
      next.ms += performance.now() - t0;
      if (!done) { whenIdle(slice); return; }
      finish(next);
    };
    if (!load) whenIdle(slice);
  }
  if (load) {
    const next = b._clearanceNext, t0 = performance.now();
    if (next.builder.step(load)) { next.ms += performance.now() - t0; finish(next); return clearanceOf(b); }
    next.ms += performance.now() - t0;
  }
  return base ? { map: { sig: `${base.id}|standin`, occ: compose(base, null) }, exact: false } : null;
}
// How badly one step of a path is obstructed: 0 clear, 1 inside the margin, 100 through a surface (any number of
// skimmed steps is better than one through a wall). `home`: the start and end framings, each with the radius around
// it that belongs to the framing, not the flight.
function stepHits(cl, home, a, c) {
  // the move's scale at a point: its distance from the aim point, but never less than the end framings' own (a camera
  // passing close by the aim point mid-move must not shrink its margins to nothing)
  const D = q => Math.max(q.pos.distanceTo(q.target), home[0].d + (home[1].d - home[0].d) * q.u);
  if (home.some(h => a.pos.distanceTo(h.pos) <= h.r && c.pos.distanceTo(h.pos) <= h.r)) return 0;
  // the orbit controls hold the camera within their distance and below-the-horizon limits every frame; a path that
  // leaves them would not be flown as planned (and the ends are within them already)
  if (c.u > 0 && c.u < 1) {
    const [r, phi] = polar(c.pos, c.target), L = home.limits;
    if (r < L.r0 * 0.999 || r > L.r1 * 1.001 || phi > L.phi1 + 1e-3 || phi < L.phi0 - 1e-3) return 100;
  }
  const taper = u => CLEAR * Math.sin(Math.PI * u);
  const ra = taper(a.u) * D(a), rc = taper(c.u) * D(c);
  // the framing at either end is the part's own, whoever is beside it: test the step up to it, not the pose itself
  const ends = { from: a.u > 0, to: c.u < 1 };
  if (!cl.occ) return 0;
  // graded by depth: the outer band costs little (kept clear when it can be), and each tier further in costs more,
  // so a move with no fully clear path still keeps as much margin as it can
  if (cl.occ.segment(a.pos, c.pos, ra, rc, ends)) {
    if (cl.occ.segment(a.pos, c.pos, 0, 0, ends)) return 100;
    for (let i = MARGIN_TIERS.length - 1; i >= 0; i--) if (cl.occ.segment(a.pos, c.pos, ra * MARGIN_TIERS[i][0], rc * MARGIN_TIERS[i][0], ends)) return MARGIN_TIERS[i][1];
    return BAND;
  }
  // and the view: mid-move, nothing may stand right in front of the camera on its way to the aim point (a roof or a
  // wall filling the frame is what flying through a building looks like, even when the camera itself clears it)
  const sight = SIGHT * Math.sin(Math.PI * c.u) * D(c);
  if (sight > 1e-9) {
    _sightEnd.subVectors(c.target, c.pos).setLength(sight).add(c.pos);
    if (cl.occ.segment(c.pos, _sightEnd, 1e-9, 1e-9, { from: false })) {          // (a hair over 0: the conservative test)
      for (let i = MARGIN_TIERS.length - 1; i >= 0; i--) {
        _sightEnd.subVectors(c.target, c.pos).setLength(sight * MARGIN_TIERS[i][0]).add(c.pos);
        if (cl.occ.segment(c.pos, _sightEnd, 1e-9, 1e-9, { from: false })) return MARGIN_TIERS[i][1];
      }
      return BAND;
    }
  }
  return 0;
}
const _sightEnd = new THREE.Vector3(), _off = new THREE.Vector3();
const polar = (pos, target) => { const o = _off.subVectors(pos, target), r = o.length(); return [r, Math.acos(THREE.MathUtils.clamp(o.y / Math.max(r, 1e-12), -1, 1))]; };
// the controls' limits, widened to take in both end framings (a framing a little outside them is the scene's own)
function limitsFor(tw) {
  const [ra, pa] = polar(tw.p0, tw.t0), [rb, pb] = polar(tw.p1, tw.t1);
  return { r0: Math.min(controls.minDistance, ra, rb), r1: Math.max(controls.maxDistance, ra, rb),
    phi0: Math.min(controls.minPolarAngle, pa, pb), phi1: Math.max(controls.maxPolarAngle, pa, pb) };
}
// record: a move about to fly (its plan goes into clearanceStats); a plan made ahead of time is only cached
function clearTween(tw, record = true) {
  const g = planTween(tw, record);
  while (!g.next().done);
}
// the plan for a move, found and applied; yields between candidates so a plan made ahead can run in slices
function* planTween(tw, record) {
  const b = built[ui.scene]; if (!b) return;
  const r = v => v.toArray().map(x => x.toPrecision(5)).join(',');
  const key = [r(tw.p0), r(tw.t0), r(tw.p1), r(tw.t1), tw.arc ? `${tw.arc.lift},${tw.arc.pull}` : 'line'].join('|');
  let plans = flightPlans.get(b); if (!plans) flightPlans.set(b, plans = new Map());
  const got = clearanceOf(b);
  // no map yet (a tap in the first moments of a level, before its veil has even lifted): fly as authored; a plan
  // ahead waits for the real map rather than caching one made on a stand-in
  if (!got || (!got.exact && !record)) { if (record) clearanceStats.unplanned++; return; }
  if (!got.exact) clearanceStats.standIn++;
  const cl = got.map;
  let plan = plans.get(key);
  if (!plan || plan.sig !== cl.sig) {
    const t0 = performance.now();
    // (at least two of the map's cells: closer than that to a framing, the map cannot tell its sides apart)
    const cell = 2 * (cl.occ?.cell || 0);
    const d0 = tw.p0.distanceTo(tw.t0), d1 = tw.p1.distanceTo(tw.t1);
    const home = [{ pos: tw.p0, d: d0, r: Math.max(cell, HOME * d0) }, { pos: tw.p1, d: d1, r: Math.max(cell, HOME * d1) }];
    home.limits = limitsFor(tw);
    const got = yield* planPath(tw, (a, c) => stepHits(cl, home, a, c), { n: 32, through: 100, maxTries: 320, goodEnough: BAND, rounds: b.walkways });
    plan = { sig: cl.sig, arc: tw.arc && { xlift: tw.arc.xlift || 0, xpull: tw.arc.xpull || 0, xturn: tw.arc.xturn || 0 }, hop: tw.hop || null, via: tw.via || null,
      stretch: got.stretch, good: got.good, tries: got.tries, costs: got.costs, ms: performance.now() - t0 };
    if (plans.size > 96) plans.delete(plans.keys().next().value);
    plans.set(key, plan);
    if (record) { clearanceStats.plans++; clearanceStats.planMs = plan.ms; }
    else clearanceStats.prefetched++;
  } else if (record) clearanceStats.hits++;
  if (record) {
    clearanceStats.clear = plan.good; clearanceStats.costs = plan.costs; clearanceStats.tries = plan.tries;
    clearanceStats.chosen = plan.via ? { via: plan.via.length } : plan.arc || plan.hop;
  }
  if (plan.arc) Object.assign(tw.arc, plan.arc);
  tw.hop = plan.hop; tw.via = plan.via;
  // a longer way round takes a little longer, so the detour still reads as one smooth move
  tw.dur *= Math.min(1.6, 1 + 0.6 * Math.max(0, plan.stretch - 1));
}
function stepTween(dt) {
  if (drift && !tween) stepDrift(dt);
  if (!tween) return;
  tween.u = Math.min(1, tween.u + dt / tween.dur);
  poseAt(tween, tween.u, camera.position, controls.target);   // the same path the clearance check sampled
  if (tween.u >= 1) {
    const still = tween.still;
    tween = null;
    if (cinema && !reduced && !still) startDrift();
    else if (!cinema) prefetchNeighbours();
  }
}
// while a part is on screen: orbit a little and push in, if the part stays in clear view the whole way
function startDrift() {
  const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const b = built[ui.scene], h = ui.selected && hotspotsFor(ui.scene)[ui.selected], part = h ? V(h.pos) : controls.target.clone();
  driftSign = -driftSign;
  for (const sign of [driftSign, -driftSign]) {
    const end = s.clone(); end.theta += sign * 0.3; end.radius *= 0.9;
    const p = controls.target.clone().add(new THREE.Vector3().setFromSpherical(end));
    if (!b || clearLine(b, p, part)) { drift = { s0: s, dTheta: sign * 0.3, dR: -0.1, t: 0, dur: 16 }; return; }
  }
}
function stepDrift(dt) {
  drift.t = Math.min(drift.dur, drift.t + dt);
  const u = drift.t / drift.dur, e = u * u * (3 - 2 * u);
  const s = drift.s0.clone(); s.theta += drift.dTheta * e; s.radius *= 1 + drift.dR * e;
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
  if (drift.t >= drift.dur) drift = null;
}
export function settle() { drift = null; if (tween) { camera.position.copy(tween.p1); controls.target.copy(tween.t1); tween = null; controls.update(); } }

// ---------- steps, panel, pins ----------
// Two groups in one bar: the six levels in a line, then the four interconnects (the side levels), each under a small
// label of its own. Wide screens show all ten as tabs; narrower ones a picker whose menu has the same two sections
// (Reed, 10/01/2026: the interconnects stay off the 1-6 zoom path, but in plain sight).
const GROUPS = [['steps-main', 'Levels 1–6', false], ['steps-side', 'Interconnects · side trips', true]];
const whereOf = s => (s.side ? 'Interconnects' : `Level ${s.n} of ${MAIN_LEVELS}`);
const tabName = s => s.tab || s.title;
// a level's subtitle in the tabs and the picker: its size, the same in every layer and short enough for one line (the
// layer's own word stays on the view's heading); the pluggable module's names the module on show
// an interconnect tab's subtitle is one short token ("package", not "package, representative"; "800G 2×DR4", not the
// module's end as well; "DAC·ACC·AEC"), so the four tabs keep one line and nothing is cut off with an ellipsis
// the module tab gives its rate alone ("800G"): "800G 2×DR4" was cut to "800G 2×D…" at 1280 px (round-5 review)
const metaOf = s => s.id === 'module' ? s.kicker.split(' ')[0] : s.side ? (s.kicker || s.scale).split(' · ')[0].split(', ')[0].replace(/\s*\/\s*/g, '·') : s.scale;
const stepsEl = $('steps'), stepBtns = [], stepGroups = [];
for (const [cls, label, side] of GROUPS) {
  const g = document.createElement('div'), h = document.createElement('span'), row = document.createElement('div');
  g.className = `step-group ${cls}`; g.setAttribute('role', 'group'); g.setAttribute('aria-labelledby', `${cls}-h`);
  h.className = 'steps-h'; h.id = `${cls}-h`; h.textContent = label;
  row.className = 'step-row';
  for (let i = 0; i < BUILDERS.length; i++) {
    if (isSide(i) !== side) continue;
    const b = document.createElement('button');
    b.className = side ? 'step side' : 'step'; b.type = 'button';
    b.addEventListener('click', () => go(i, null, i === MODULE_LEVEL ? { side: 'switch' } : undefined));
    row.appendChild(b); stepBtns[i] = b;
  }
  g.append(h, row); stepsEl.appendChild(g); stepGroups.push([g, side]);
}
// narrower screens: one level picker in place of the tabs; its menu lists the same two groups
const levelPick = $('level-pick'), levelMenu = $('level-menu'), levelItems = [];
if (levelMenu) {
  for (const [cls, label, side] of GROUPS) {
    const g = document.createElement('div'), h = document.createElement('p');
    g.className = 'lm-group'; g.setAttribute('role', 'group'); g.setAttribute('aria-labelledby', `lm-${cls}-h`);
    h.className = 'mm-h'; h.id = `lm-${cls}-h`; h.textContent = label; g.append(h);
    for (let i = 0; i < BUILDERS.length; i++) {
      if (isSide(i) !== side) continue;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lm-item'; b.dataset.level = String(i);
      b.addEventListener('click', () => go(i, null, i === MODULE_LEVEL ? { side: 'switch' } : undefined));
      g.append(b); levelItems[i] = b;
    }
    levelMenu.append(g);
  }
}
function renderLevelPick() {
  if (!levelPick) return;
  const cur = ui.scene >= 0 ? ui.scene : 0, s = SCENES()[cur];
  $('lp-k').textContent = whereOf(s); $('lp-t').textContent = s.title;
  levelPick.style.setProperty('--c', voltFor(s).css);
  levelPick.setAttribute('aria-label', `${whereOf(s)}: ${s.title}. Choose a level`);
  levelItems.forEach((b, i) => {
    const t = SCENES()[i], v = voltFor(t);
    b.style.setProperty('--c', v.css);
    b.innerHTML = `<span class="n">${t.side ? '+' : t.n}</span><span class="t">${tabName(t)}</span><span class="meta"><span class="dot"></span><span>${metaOf(t)}</span></span>`;
    if (i === cur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
}
function markCurrent(i) {
  stepBtns.forEach((b, n) => { if (n === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  stepGroups.forEach(([g, side]) => g.classList.toggle('on', i >= 0 && isSide(i) === side));
}
function renderSteps() {
  renderLevelPick();
  stepBtns.forEach((b, i) => {
    const s = SCENES()[i], v = voltFor(s);
    b.style.setProperty('--c', v.css);
    b.innerHTML = s.side
      ? `<span class="top"><span class="t">${tabName(s)}</span></span><span class="meta"><span class="dot"></span><span>${metaOf(s)}</span></span>`
      : `<span class="top"><span class="n">${s.n}</span><span class="t">${s.title}</span></span><span class="meta"><span class="dot"></span><span>${metaOf(s)}</span></span>`;
    if (i === MODULE_LEVEL) b.dataset.module = '';
    b.setAttribute('aria-label', s.side ?`${tabName(s)}${s.kicker ? `, ${s.kicker}` : ''}, ${v.name}` : `${s.n}. ${s.title}, ${v.name}`);
  });
  markCurrent(ui.scene);
}

// ---------- power / data / heat layer ----------
function applyMode(b) {
  const m = ui.mode;
  (b.flows || []).forEach(f => (f.group.visible = m === 'power'));
  (b.dataFlows || []).forEach(f => (f.group.visible = m === 'data'));
  (b.heatFlows || []).forEach(f => (f.group.visible = m === 'heat'));
  b.powerGlow?.show(m);
  if (b.layers?.power) b.layers.power.visible = m !== 'data';
  if (b.layers?.data) b.layers.data.visible = m === 'data';
}
export function setMode(m) {
  if (m === ui.mode) return;
  ui.mode = m;
  document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === m)));
  document.body.dataset.mode = m;
  built.forEach((b, i) => {
    if (!b) return;
    applyMode(b);
    if (composers[i]) getComposer(i);
  });
  renderSteps();
  const was = ui.selected;
  if (ui.scene >= 0 && built[ui.scene]) buildPanel(ui.scene);
  if (was && ui.scene >= 0 && hasPart(ui.scene, was, m)) select(was, false);   // the same part, told in the new layer
  else if (built[ui.scene]?.cameraByMode) {
    const opening = cameraPreset(openingCamera(built[ui.scene]));
    flyTo(opening.pos, opening.target, 1.1);
  }
  // say the layer, not the level again (the reader stayed on this level); a kept part is named after it
  const parts = ui.scene >= 0 ? partsFor(ui.scene) : [], kept = parts.find(p => p.id === ui.selected);
  announce(`${{ power: 'Power', data: 'Data', heat: 'Heat' }[m]} layer${kept ? `: part ${parts.indexOf(kept) + 1} of ${parts.length}, ${kept.title}` : ''}`);
  emit('mode', m);
}
document.querySelectorAll('[data-mode]').forEach(x => x.addEventListener('click', () => setMode(x.dataset.mode)));

const pinsEl = $('pins');
const sceneCaptions = createSceneCaptions(pinsEl);
let pins = [];
let expandedPins = null;          // ids of a pin group the reader opened (small screens)
const pinGroups = new Map();
let groupCued = false;   // the first group badge of a visit pulses, once, to say it opens
// one polite line for screen readers on each move (#nav-live): the level, then the part picked in it
const placeOf = s => (s.side ? `Interconnects, ${s.title}` : `Level ${s.n}, ${s.title}`);
const announce = t => { const el = $('nav-live'); if (el && el.textContent !== t) el.textContent = t; };
// a notice the reader needs, in the toast, read once by #nav-live after the level's own line (as scenario.js does for a
// link's changed settings); the toast's own status role is hushed meanwhile so it is not read twice
function notice(text) {
  announce(text);
  const toast = $('toast'); if (!toast) return;
  toast.textContent = text; toast.classList.remove('select'); toast.setAttribute('aria-hidden', 'true'); toast.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { toast.removeAttribute('aria-hidden'); if (toast.textContent === text) toast.hidden = true; }, 8000);
}
function buildPanel(i) {
  const s = SCENES()[i], parts = partsFor(i);
  let intro = built[i]?.variant?.intro?.(ui.mode) || { power: s.intro, data: s.dataIntro, heat: s.heatIntro }[ui.mode];
  if (i === MODULE_LEVEL && moduleBuilder !== sideModule && ui.mode === 'data') {
    intro = (intro ?? '').replace('Transmit runs along the far side, receive along the near side, each its own chain.', 'Transmit and receive follow separate labeled paths. Internal component placement is representative.');
  }
  renderIntro($('intro'), intro);
  $('hud-title').textContent = s.side ? s.title : `${s.n}. ${s.title}`;
  canvas.setAttribute('aria-label', `3D view of ${placeOf(s)}, ${s.scale}. Its ${parts.length} numbered parts are listed in the Parts pane.`);
  $('optics-variant').hidden = i !== MODULE_LEVEL;
  const sideToggle = $('module-side'); if (sideToggle) sideToggle.hidden = i !== MODULE_LEVEL;
  const cpoToggle = $('cpo-variant'); if (cpoToggle) cpoToggle.hidden = i !== CPO_LEVEL;
  syncCoolingLift(i); syncAssembly(i);
  // Back outside on every level below the top: a side level goes back the way the reader came in, a main level to
  // the one above it
  const back = $('back-out'); back.hidden = i <= 0;
  if (i > 0) {
    const t = SCENES()[isSide(i) ? backTarget() : i - 1].title;
    back.innerHTML = `<span class="bo-action">↑ Zoom out</span><span class="bo-destination">${t}</span>`;
    back.setAttribute('aria-label', `Zoom out to ${t}`);
  }
  $('hud-sub').textContent = `${s.kicker ? `${s.kicker} · ` : ''}${built[i]?.variant?.sub?.(ui.mode) || voltFor(s).name} · ${s.scale}`;
  const list = $('parts'); list.innerHTML = '';
  $('parts-k').textContent = `${{ power: 'Power', data: 'Data', heat: 'Heat' }[ui.mode]} · ${s.side ? 'interconnects' : `level ${s.n}`} · ${parts.length} parts`;
  // the count is drawn for the eye; the tab's own name carries it for a screen reader (aria-label on a bare span is ignored)
  const tabN = $('parts-n'); if (tabN) { tabN.textContent = parts.length; tabN.setAttribute('aria-hidden', 'true'); tabN.parentElement.setAttribute('aria-label', `Parts, ${parts.length}`); }
  const playThese = $('play-these');
  if (playThese) { playThese.textContent = `▶ Play 1 to ${parts.length}`; playThese.hidden = !parts.length; }
  const overviewRow = document.createElement('li'), overview = document.createElement('button');
  overview.type = 'button'; overview.dataset.overview = ''; overview.setAttribute('aria-pressed', 'true');
  overview.setAttribute('aria-label', `0. Overview of ${s.title}`);
  overview.innerHTML = '<span class="pn">0</span><span class="pt">Overview</span><span class="pk">Full view</span>';
  overview.addEventListener('click', () => selectOverview());
  overviewRow.appendChild(overview); list.appendChild(overviewRow);
  parts.forEach((p, n) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.dataset.id = p.id; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<span class="pn">${n + 1}</span><span class="pt">${p.title}</span><span class="pk">${p.drill === undefined ? '' : isInward(i, drillOf(p)) ? 'inside →' : 'out ↑'}</span>`;
    b.addEventListener('click', () => select(p.id, true));
    li.appendChild(b); list.appendChild(li);
  });
  pinsEl.innerHTML = ''; pinGroups.clear(); expandedPins = null;
  const hs = hotspotsFor(i);
  pins = parts.filter(p => hs[p.id]).map((p) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'pin'; el.dataset.id = p.id;
    el.tabIndex = -1;   // out of the tab order: the Parts list holds the same parts, in order, for the keyboard
    el.innerHTML = `<span class="num">${parts.indexOf(p) + 1}</span><span class="lbl">${p.title}</span>`;
    el.setAttribute('aria-label', p.title);
    el.addEventListener('click', () => select(p.id, true));
    pinsEl.appendChild(el);
    return { el, id: p.id, pos: V(hs[p.id].pos), mapNamed: !!hs[p.id].mapNamed, rides: hs[p.id].rides, y0: hs[p.id].pos[1], hs: hs[p.id] };
  });
  // Heat motion is drawn on one log rule (src/heat.js): the legend says so, so the compression is not hidden.
  // data-k lets a swatch carry a pattern as well as a hue (styles.css: water dashed, medium and high voltage thicker);
  // the map's state fills are keyed too, since unexplained color reads as data
  $('legend').innerHTML = legends(store.M)[ui.mode][i].map(([k, l, as]) => `<span class="legend-item" data-k="${k}"${as ? ` data-as="${as}"` : ''} style="--c:${VOLT[k].css}"><span class="sw"></span>${l}</span>`).join('')
    + (i === 0 && ui.mode === 'power' ? '<span class="legend-item" data-k="lines"><span class="sw"></span>thin lines = real lines, 220 kV+</span><span class="legend-item" data-k="fill"><span class="sw"></span>fill = grid carbon, low to high</span><span class="legend-item" data-k="tags"><span class="sw"></span>tags = campus power, as modeled</span>' : '')
    + (ui.mode === 'heat' ? '<span class="legend-note">Heat on a log scale: each step ≈ 10× the power</span>' : '')
    + (i === 0 ? '<span class="legend-note map-credit">City roads: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></span>' : '');
  markCurrent(i);
  built[i]?.cooling?.clear();
  $('card').hidden = true; ui.selected = null; setExposure();
  announce(placeOf(s));
}
// bring the selected row and its card into the side pane's view, scrolling the pane alone (never the page): both
// when they fit, otherwise the card's top
function revealInPane(els) {
  const sc = document.querySelector('.panel-scroll'); if (!sc || document.body.classList.contains('story') || sc.scrollHeight <= sc.clientHeight) return;
  const pr = sc.getBoundingClientRect(), rs = els.filter(Boolean).map(e => e.getBoundingClientRect()); if (!rs.length) return;
  const top = Math.min(...rs.map(r => r.top)), bottom = Math.max(...rs.map(r => r.bottom)), pad = 12;
  const dy = bottom - top > pr.height ? rs[rs.length - 1].top - pr.top - pad : bottom > pr.bottom ? bottom - pr.bottom + pad : top < pr.top ? top - pr.top - pad : 0;
  if (dy) sc.scrollBy({ top: dy, behavior: reduced ? 'auto' : 'smooth' });
}
export function select(id, fly) {
  const parts = partsFor(ui.scene), p = parts.find(q => q.id === id); if (!p) return;
  if (built[ui.scene]?.inspection) built[ui.scene].inspection.currentView = '';
  // Picking a part puts the cooling cover away and opens closed hardware, where the part lies under them. A level whose
  // parts show closed keeps the hardware as the reader left it (co-packaged optics and the GPU package: openOnPick: false).
  const presentation = built[ui.scene]?.presentation, keepCovers = presentation?.openOnPick === false;
  if (ui.mode !== 'heat' && !keepCovers) built[ui.scene]?.inspection?.setCovers?.(false);
  if (presentation && !keepCovers && (presentation.amount !== 1 || presentation.explode !== 1)) {
    presentation.setExplode(1, { immediate: true });
    renderer.shadowMap.needsUpdate = true;
    emit('module-presentation');
  }
  if (presentation && id === 'shell' && presentation.topHidden && presentation.setHideTop) {
    presentation.setHideTop(false);
    renderer.shadowMap.needsUpdate = true;
    emit('module-presentation');
  }
  ui.selected = id;
  if (built[ui.scene]?.cooling) { const wasHidden = built[ui.scene].cooling.hidden; built[ui.scene].cooling.pick(id); if (wasHidden !== built[ui.scene].cooling.hidden) renderer.shadowMap.needsUpdate = true; syncCoolingLift(); }   // a part under a cold plate lifts the cooling layer (unless already hidden)
  document.querySelectorAll('#parts button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  pins.forEach(pn => pn.el.classList.toggle('on', pn.id === id));
  $('card').hidden = false;
  $('card-k').textContent = p.kicker; $('card-t').textContent = p.title; $('card-b').textContent = p.body;
  const key = `card:${ui.mode}:${SCENES()[ui.scene].id}:${id}`;   // each row's chip opens that row's own evidence
  $('card-s').innerHTML = p.specs.map(([k, v, b], i) => `<div><dt>${k}</dt><dd>${v}</dd>${basisChip(b, `${key}:${i}`, k)}</div>`).join('');
  const go_ = $('card-go'), to = drillOf(p), inw = isInward(ui.scene, to); go_.hidden = p.drill === undefined;
  // a door may name what it opens (the module level's door names this scenario's switch module: OSFP 800G 2xDR4)
  if (p.drill !== undefined) go_.textContent = `${inw ? 'Go inside' : 'Back out'}: ${SCENES()[to].door || SCENES()[to].title}${inw && p.doorName ? ` · ${p.doorName}` : ''} ${inw ? '→' : '↑'}`;
  go_.onclick = () => (p.drill === 'out' ? backOut() : go(drillOf(p), id));
  // a close part view (a switch face read at true size) may bring the orbit nearer than the level's own limit, for as
  // long as that part is selected
  const hs = hotspotsFor(ui.scene)[id];
  controls.minDistance = hs?.view?.close ? Math.min(levelMin, 0.8 * V(viewFor(hs).pos).distanceTo(V(viewFor(hs).target))) : levelMin;
  if (fly) { const h = hs; if (h?.view) { const f = frame(built[ui.scene], h); flyTo(f.pos, f.target, 1.1, { detail: !!h.view.detailSize }); } }
  setExposure(hs);
  revealInPane([document.querySelector(`#parts button[data-id="${id}"]`)?.closest('li'), $('card')]);
  announce(`${placeOf(SCENES()[ui.scene])}: part ${parts.indexOf(p) + 1} of ${parts.length}, ${p.title}`);
  emit('select', { scene: ui.scene, mode: ui.mode, id });
}
// a close part view may ask for less exposure than its level (the tray's GPU close-up washed out pale): `exposure` on
// the hotspot scales the level's own while that part is selected
function setExposure(h = null) { if (ui.scene >= 0) renderer.toneMappingExposure = lookOf(ui.scene).exposure * (h?.exposure ?? 1); }
function deselect() {
  built[ui.scene]?.cooling?.clear();   // covers raised for the part that was picked come down with it
  ui.selected = null; $('card').hidden = true; controls.minDistance = levelMin; setExposure();
  pins.forEach(p => p.el.classList.remove('on'));
  document.querySelectorAll('#parts button').forEach(b => b.setAttribute('aria-pressed', String(b.hasAttribute('data-overview'))));
}
async function selectOverview() {
  if (ui.scene < 0) return;
  const focusOverview = $('card').contains(document.activeElement);
  emit('user-camera');
  await show({ scene: ui.scene, mode: ui.mode, part: null }, { scroll: false });
  if (focusOverview) document.querySelector('#parts button[data-overview]')?.focus({ preventScroll: true });
  revealInPane([$('intro')]);
  announce(`${placeOf(SCENES()[ui.scene])}: overview`);   // arrow keys reach Overview too: say so, as for a part
}
export function setModuleExplode(value, { frame: reframe = true } = {}) {
  const b = built[ui.scene]; if (!b?.presentation) return;
  deselect();
  b.presentation.setExplode(value, { immediate: reduced });
  renderer.shadowMap.needsUpdate = true;
  if (reframe) {
    const opening = cameraPreset(openingCamera(b));
    flyTo(opening.pos, opening.target, reduced ? 0.01 : 1.4);
  }
  emit('module-presentation');
}
$('card-prev').addEventListener('click', () => cycle(-1));
$('card-next').addEventListener('click', () => cycle(1));
export function cycle(d) {
  const parts = partsFor(ui.scene);
  // Overview is stop 0; real parts retain their existing numbers and tour order.
  const i = parts.findIndex(p => p.id === ui.selected) + 1;
  const n = (i + d + parts.length + 1) % (parts.length + 1);
  if (n === 0) selectOverview();
  else select(parts[n - 1].id, true);
}
const hasPart = (scene, id, mode = ui.mode) => !!(PARTS_BY()[mode][SCENES()[scene].id] || []).find(p => p.id === id);

// ---------- level transitions ----------
// Going in, the camera dives at the part that holds the next level (the hall on the campus, a rack in the hall, a
// tray in the rack, the GPU on the tray) while an iris closes on it; the black names the level and the step in scale;
// then the new level opens from close in and pulls back. Going out runs the other way: pull back, close, and open on
// the part of the outer level you just came out of. Reduced motion keeps the plain fade.
function portalOf(scene, into) {
  const b = built[scene]; if (!b) return null;
  const maps = { power: b.hotspots, data: b.dataHotspots, heat: b.heatHotspots }, id = SCENES()[scene].id;
  for (const mode of [ui.mode, 'power', 'data', 'heat']) {
    const p = (PARTS_BY()[mode][id] || []).find(q => q.drill === into && maps[mode]?.[q.id]);
    if (p) return V(maps[mode][p.id].pos);
  }
  return null;
}
const veilEl = $('veil');
let iris = null, irisR = 0, travelSeq = 0;
const irisFull = () => Math.hypot(view.clientWidth, view.clientHeight) + 80;
const _ip = new THREE.Vector3();
function irisTo(r1, dur, at) {
  return new Promise(res => {
    if (!veilEl.classList.contains('iris')) { irisR = irisFull(); stepIrisStyle(null); veilEl.classList.add('iris'); veilEl.classList.remove('off'); }
    iris?.res();                                         // whoever waited on the iris this replaces is let go, never stranded
    iris = { r0: irisR, r1, t: 0, dur: Math.max(0.01, dur), at, res };
  });
}
function stepIrisStyle(at) {
  let x = view.clientWidth / 2, y = view.clientHeight / 2;
  if (at) { _ip.copy(at).project(camera); if (_ip.z < 1) { x = (_ip.x + 1) / 2 * view.clientWidth; y = (1 - _ip.y) / 2 * view.clientHeight; } }
  veilEl.style.setProperty('--ix', `${x.toFixed(1)}px`); veilEl.style.setProperty('--iy', `${y.toFixed(1)}px`); veilEl.style.setProperty('--ir', `${irisR.toFixed(1)}px`);
}
function stepIris(dt) {
  if (!iris) return;
  iris.t = Math.min(1, iris.t + dt / iris.dur);
  const u = iris.t, e = iris.r1 < iris.r0 ? easeIn(u) * 0.35 + u * u * (3 - 2 * u) * 0.65 : easeOut(u);
  irisR = iris.r0 + (iris.r1 - iris.r0) * e;
  stepIrisStyle(iris.at);
  if (iris.t >= 1) { const r = iris.res; iris = null; r(); }
}
function jumpLabel(from, to) {
  const a = SCENES()[from], b = SCENES()[to];
  const where = isSide(to) && isSide(from) ? 'Across' : isSide(to) ? `In · Interconnects · from level ${SCENES()[sideEntered ? from : sideParent(to)].n}` : isSide(from) ? `Out · level ${b.n} of ${MAIN_LEVELS}` : `${to > from ? 'In' : 'Out'} · level ${b.n} of ${MAIN_LEVELS}`;
  return `<div class="jump"><span class="jump-k">${where}</span><b>${b.title}</b><span class="jump-s">${a.scale} → ${b.scale}</span></div>`;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- scene switching ----------
let busy = false, queued = null, goingTo = -1, levelMin = 0;
const loadFailures = BUILDERS.map(() => 0);   // how often each level's files could not be loaded (show, below, stops waiting on it)
let idlePreload = 0, loadingAssets = false;
const priorProgress = THREE.DefaultLoadingManager.onProgress;
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => {
  priorProgress?.(url, loaded, total);
  if (!loadingAssets) return;
  let count = veilEl.querySelector('.asset-progress');
  if (!count) { count = document.createElement('small'); count.className = 'asset-progress'; veilEl.append(count); }
  count.textContent = `Assets ready: ${loaded} / ${total}`;
};

export async function go(i, fromId, { force = false, keepCamera = false, fromShow = false, side } = {}) {
  if (!force && !fromShow) showSeq++;                      // the reader moved: drop any jump still waiting for its scene
  if (busy) { queued = [i, fromId, { force, keepCamera, side }]; return; }   // the latest request runs when this switch lands
  // The CPO level opens the package of the hall's CPO switch, and only the GB300 and Vera Rubin halls hold CPO switches
  // (cpo-switch.js CPO_HALLS; Reed, 12/16/2026). Entered from an H100 or GB200 scenario, the scenario moves to GB300 under
  // the closed view (toCpo, below). A new scenario without them picked while on the level (a real campus or one of its
  // stages; the accelerator buttons are off there, scenario.js) goes back to the hall instead: the campus keeps its own
  // accelerator.
  let say = null;
  if (i === CPO_LEVEL && i === ui.scene && !cpoInHall(store.scenario.accel)) {
    say = `${store.M.accel.short} halls use pluggable optics, with no CPO switch, so the view went back to the data hall.`;
    i = HALL_LEVEL; fromId = null; force = false; keepCamera = false;
  }
  if ((i === ui.scene && !force) || i < 0 || i >= BUILDERS.length) return;
  const toCpo = i === CPO_LEVEL && !cpoInHall(store.scenario.accel);
  // The module level follows the end of the link it is entered from: the compute tray's module door opens the NIC side, the
  // hall's switch door the switch side, and the top bar's tab (side: 'switch') the default. A link or a jump (show) keeps
  // the side the address or the reader last chose. Set before the level is built, so it is built for that side.
  if (i === MODULE_LEVEL && i !== ui.scene) {
    const door = fromId && !cinema && ui.scene >= 0 && !isSide(ui.scene) ? ({ 4: 'nic', 2: 'switch' })[ui.scene] : undefined;
    if (side ?? door) setModuleSide(side ?? door);
  }
  busy = true; goingTo = i;
  clearTimeout(idlePreload);
  const veil = $('veil');
  const same = i === ui.scene;
  // a door entry records the way back (level, part, layer); any other way in, a share link or a jump, clears it so
  // Back goes to the level that holds that diagram
  if (isSide(i) && !isSide(ui.scene) && ui.scene >= 0) { if (fromId) { sideFrom = ui.scene; sideVia = fromId; sideMode = ui.mode; sideEntered = true; } else sideEntered = false; }
  const from = ui.scene, inward = isInward(from, i), T = TRANSITIONS[transitions] / Math.sqrt(cinema ? tourPace : 1);
  const cut = reduced || transitions === 'instant';
  const travel = from >= 0 && !same && !cut;              // a level transition, rather than the first load or a rebuild
  const swap = cut && from >= 0 && !same && !!built[i] && !toCpo;   // a cut to a level already built: nothing to cover
  let closedAt = 0;
  const mine = from >= 0 && !same ? ++travelSeq : travelSeq;   // any newer switch takes the iris over from this one
  if (!travel && from >= 0 && !same && veilEl.classList.contains('iris')) {   // a cut while a dive is still opening
    const r = iris?.res; iris = null; r?.();
    veilEl.style.transition = 'none'; veilEl.classList.add('off'); veilEl.classList.remove('iris'); veilEl.textContent = ''; void veilEl.offsetWidth; veilEl.style.transition = '';
    view.classList.remove('diving');
  }
  if (travel) {
    view.classList.add('diving');
    veil.innerHTML = jumpLabel(from, i);                   // the next level's name, revealed as the view closes around it
    // the side level has more than one way in (the hall's pluggables and its CPO switch): dive at the one picked
    const via = isSide(i) && fromId ? hotspotsFor(from)[fromId] : null;
    let portal = via ? V(via.pos) : inward ? portalOf(from, isSide(i) ? i : from + 1) : null;
    if (inward && !portal && fromId) { const h = hotspotsFor(from)[fromId]; if (h) portal = V(h.pos); }
    if (portal) {                                          // dive at the part that holds the next level
      glide(portal.clone().lerp(camera.position, 0.05), portal, 0.95 * T, easeIn2);
      await irisTo(0, 0.95 * T, portal);
    } else {                                               // pull straight back and close on the middle
      glide(controls.target.clone().add(camera.position.clone().sub(controls.target).multiplyScalar(2.6)), controls.target.clone(), 0.8 * T, easeIn);
      await irisTo(0, 0.8 * T, null);
    }
    closedAt = performance.now();
  } else if (from >= 0 && !same && !swap) {
    veil.textContent = ''; veil.classList.remove('off');
    await sleep(cut ? 0 : 420);
  }
  // the move to GB300, now that the view is covered; busy is set, so on('scenario') leaves the rebuild to this switch
  const moveToCpo = () => {
    const was = store.M, cooling = was.cooling.id;
    setScenario({ accel: CPO_FALLBACK });
    say = `Switched from ${was.accel.short} to ${store.M.accel.short}${store.M.cooling.id !== cooling ? `, ${store.M.cooling.short.toLowerCase()} cooled` : ''}. CPO switches run in the GB300 and Vera Rubin halls; ${was.accel.short} halls use pluggable optics.`;
  };
  if (toCpo) moveToCpo();
  // a rebuild in place (a new scenario) never touches the veil: it may be holding a transition's level name
  if (!travel && !swap && !same) veil.textContent = `Building ${SCENES()[i].title.toLowerCase()}…`;
  if (!same && !travel && !swap) veil.classList.remove('off');
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    let requestedModel;
    do {
      requestedModel = store.M;
      loadingAssets = true;
      try { await assetLoaders.get(i)?.({ model: requestedModel, quality }); }
      finally { loadingAssets = false; veil.querySelector('.asset-progress')?.remove(); }
      // GB200 or H100 picked while this level was still loading: the same move as on the way in (12/27/2026: it stayed, with no such switch)
      if (i === CPO_LEVEL && !same && !cpoInHall(store.scenario.accel)) moveToCpo();
    } while (requestedModel !== store.M);
  } catch (error) {
    busy = false; goingTo = -1; loadFailures[i]++;
    view.classList.remove('diving'); veil.classList.remove('iris');
    veil.textContent = 'This model could not load. Select the level again to retry.';
    veil.classList.remove('off');
    console.error('Model asset load failed', error);
    if (queued) { const q = queued; queued = null; go(...q); }
    return;
  }
  const b = getScene(i); getComposer(i);
  if (b.warmHidden) warmOpening(b, composers[i]);
  ui.scene = i;
  b.inspection?.setView?.('diagram');
  if (b.inspection) b.inspection.currentView = 'diagram';
  DETAIL.unit.value = SCENES()[i].unit;                   // surface detail at this scale's real size
  // Levels left behind are freed: on a phone all but the neighbors, on a computer all but the last few seen (12/27/2026: it kept all
  // ten, about 3.6 GB of textures, buffers and targets; now about 1.5). A freed level is built again from its files, already loaded.
  recent = [i, ...recent.filter(j => j !== i)];
  built.forEach((bb, j) => { if (bb && j !== i && (mobile ? Math.abs(j - i) > 1 : recent.indexOf(j) >= KEEP_LEVELS || !recent.includes(j))) dropLevel(j); });
  closeForOpening(b);
  const c = (isSide(i) && b.cameraFrom?.[sideVia]) || openingCamera(b);   // the side level opens on the half you came in for
  camera.near = c.near; camera.far = c.far; camera.updateProjectionMatrix();
  levelMin = c.min; controls.minDistance = c.min; controls.maxDistance = c.max;
  renderer.toneMappingExposure = lookOf(i).exposure;
  let openAt = null, arrive = null;
  if (!keepCamera) {
    // arrive pushed in, then pull back to the scene's opening view; portrait screens get closer
    // portrait screens get closer, unless the level brings its own portrait view (a side level's diagram has to fit whole)
    const portrait = view.clientWidth / view.clientHeight < .9 || (b.cinematography && view.clientWidth < 600);
    const preset = cameraPreset(c), cp = preset !== c ? preset : null;
    const tgt = V(cp ? cp.target : c.target), end = cp ? V(cp.pos) : portrait ? tgt.clone().lerp(V(c.pos), 0.72) : V(c.pos);
    if (travel) {
      // in: from right up against the new level, as if the dive carried on; out: from the part just left
      const outVia = isSide(from) && !isSide(i) && sideVia ? hotspotsFor(i)[sideVia] : null;   // back out at the part the reader went in by
      const back = inward ? null : outVia ? V(outVia.pos) : portalOf(i, isSide(from) ? from : i + 1);
      const aim = back || tgt;
      tween = null; drift = null;                          // the dive's own move ends here, not under the new level
      camera.position.copy(aim.clone().lerp(end, inward ? 0.08 : 0.06)); controls.target.copy(aim); controls.update();
      const at = camera.position.clone();                 // pull back as the view opens, so the arrival is seen
      // unless a tour or the reader has moved it meanwhile (the controls settle it by a hair each frame, hence the slack)
      arrive = () => { if (!tween && camera.position.distanceTo(at) < 0.01 * at.distanceTo(controls.target)) glide(end, tgt, 1.5 * T, easeOut); };
      openAt = back;
    } else {
      camera.position.copy(tgt.clone().lerp(end, 0.35)); controls.target.copy(tgt); controls.update();
      flyTo(end.toArray(), tgt.toArray(), from >= 0 && cut ? 0.01 : 1.6);   // the first load still flies in
    }
  }
  if (i === MODULE_LEVEL) { applyVariant(); syncSideUi(); }
  if (i === CPO_LEVEL) {
    built[CPO_LEVEL]?.variant?.set?.(cpoVariant);
    document.querySelectorAll('[data-cpo-variant]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cpoVariant === cpoVariant)));
  }
  buildPanel(i);
  renderSteps();
  applyTier(i);
  resize();
  // the level's clearance map, built whole while its veil is still up, so the reader's first tap is always planned
  // (another layer's map, built later between frames, stands in for it until then: the same buildings)
  buildTriGrids(b);
  clearanceOf(b, { load: Infinity });
  hush(1500);
  if (b.warmHidden) (mobile ? warmHiddenByParts : warmHidden)(b, composers[i]);
  if (travel) {
    // Reed, 09/27: the level's name flashed by. It now stays up long enough to read (about 1.4 s at Full, 0.85 s at
    // Quick, never under 0.8 s even in a fast tour), counted from when it went up, and the view opens only once the new
    // level has drawn a few frames behind it, so its first frames' stutter stays hidden. The switch itself is done:
    // anyone waiting on go() carries on meanwhile.
    const f0 = frameN, readUntil = closedAt + Math.max(800, 1400 * T);
    (async () => {
      await until(() => mine !== travelSeq || frameN >= f0 + 3, 3000);
      if (performance.now() < readUntil) await sleep(readUntil - performance.now());
      if (mine !== travelSeq) return;                      // the reader has already moved on; that transition opens instead
      arrive?.();
      await irisTo(irisFull(), 0.75 * T, openAt);
      if (mine !== travelSeq) return;
      // hand back to the plain veil without its fade: fully open already, so it must not flash dark on the way
      veilEl.style.transition = 'none'; veilEl.classList.add('off'); veilEl.classList.remove('iris'); void veilEl.offsetWidth; veilEl.style.transition = '';
      veilEl.textContent = '';
      view.classList.remove('diving');
    })();
  } else veil.classList.add('off');
  busy = false;
  if (same && keepCamera) reframe(b); else restBefore = null;
  emit('scene', i);
  if (say) notice(say);
  idlePreload = setTimeout(() => {
    const connection = navigator.connection;
    if (busy || ui.scene !== i || document.hidden || connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '') || i >= 5) return;
    assetLoaders.get(i + 1)?.({ model: store.M, quality })?.catch(() => { /* Foreground visits retry and show errors. */ });
  }, 2500);
  if (queued) { const q = queued; queued = null; go(...q); }
  else if (built[ui.scene]?.model !== store.M) go(ui.scene, null, { force: true, keepCamera: true });   // the scenario changed mid-switch
}
// Back out of a side level to the level, layer and door part the reader came in by; out of a main level to the one
// above it, at the part whose door leads here
async function backOut() {
  if (ui.scene <= 0) return;
  const restoreFocus = document.activeElement === $('back-out');
  if (!isSide(ui.scene)) {
    const from = ui.scene, to = from - 1, door = partsFor(to).find(p => p.drill === from)?.id;
    await go(to, null);
    if (door && hasPart(to, door)) select(door, true);
    if (restoreFocus) (document.querySelector(`#parts button[data-id="${door}"]`) || document.querySelector('#parts button[data-overview]'))?.focus({ preventScroll: true });
    return;
  }
  const to = backTarget(), via = sideEntered ? sideVia : null, mode = sideEntered ? sideMode : null;
  if (mode && mode !== ui.mode) setMode(mode);
  await go(to, null);
  if (via && hasPart(to, via)) select(via, true);
  if (restoreFocus) {
    const row = [...document.querySelectorAll('#parts button')].find(b => via && b.dataset.id === via)
      || document.querySelector('#parts button[data-overview]');
    row?.focus({ preventScroll: true });
  }
}
$('back-out')?.addEventListener('click', () => backOut());
export const isBusy = () => busy;
export const isCameraMoving = () => busy || !!tween;
// the level the view is on or on its way to: a switch in flight assigns ui.scene only partway through (after the
// level is built, which can take seconds on a slow device), and a switch queued behind it lands after that
export const destination = () => queued && queued[0] >= 0 && queued[0] < BUILDERS.length ? queued[0] : busy ? goingTo : ui.scene;

// Jump to a part from anywhere on the page: switch layer, change scene if needed, select it and pulse its pin.
const until = (f, ms = 30000) => new Promise(r => { const t0 = performance.now(); const tick = () => (f() || performance.now() - t0 > ms ? r() : requestAnimationFrame(tick)); tick(); });
let showSeq = 0;
export async function show({ scene, mode, part }, { scroll = true, still = () => true } = {}) {
  const my = ++showSeq, live = () => my === showSeq && still();
  if (scroll) $('view').closest('.stage').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  if (mode && mode !== ui.mode) setMode(mode);
  if (scene !== ui.scene || !built[scene]) {
    // for as long as the level takes on a slow line, or until its files fail (12/27/2026: after 30 seconds it gave up and left the part unpicked)
    const failures = loadFailures[scene], ready = () => ui.scene === scene && !busy && !!built[scene];
    go(scene, cinema ? ui.selected : null, { fromShow: true, force: scene === ui.scene && !busy });   // (the level on screen, not there because its files failed: again)
    await until(() => !live() || ready() || loadFailures[scene] !== failures, Infinity);
    if (!ready()) return;
  }
  if (!live()) return;                                   // a newer jump, or the reader, took over while this scene was building
  if (mode && mode !== ui.mode) setMode(mode);
  // a part of the other CPO package brings that package up first (its parts are mzm-*, the landscape cards are shared)
  if (scene === CPO_LEVEL && part && !['today', 'next'].includes(part)) {
    const want = part.startsWith('mzm-') ? 'mzm' : 'ring';
    if (want !== cpoVariant) setCpoVariant(want);
  }
  if (part) { select(part, true); beacon(part); }
  else {
    deselect();
    built[scene].inspection?.setView?.('diagram');
    if (built[scene].inspection) built[scene].inspection.currentView = 'diagram';
    if (built[scene].presentation?.openOnPick !== false) {
      if (!closeForOpening(built[scene])) built[scene].presentation?.setExplode(1, { immediate: true });
    }
    renderer.shadowMap.needsUpdate = true;
    emit('module-presentation');
    emit('campus-presentation');
    const opening = cameraPreset(openingCamera(built[scene]));
    flyTo(opening.pos, opening.target, 1.6);
    emit('select', { scene: ui.scene, mode: ui.mode, id: null });
  }
}
function beacon(id) {
  const pin = pins.find(p => p.id === id); if (!pin) return;
  pin.el.classList.remove('beacon'); void pin.el.offsetWidth; pin.el.classList.add('beacon');
  setTimeout(() => pin.el.classList.remove('beacon'), 2600);
}

// A new scenario rebuilds every scene from the new model. The camera stays where it is, unless the new accelerator's level opens
// on another view: a DGX H100 is eight times as tall as an NVL72 tray, and framed as the other it sat low and cut off. With no part
// picked and no tour running, the camera then moves to the new hardware's own overview (go, `reframe`).
const restingView = b => { const v = cameraPreset(openingCamera(b)); return { pos: v.pos, target: v.target }; };
let restBefore = null;   // the view the level on screen would rest in, before its scenario changed: { scene, accel, view }
function reframe(b) {
  const was = restBefore; restBefore = null;
  if (!was || was.scene !== ui.scene || was.accel === store.M.accel.id || ui.selected || cinema) return;
  const v = restingView(b), far = Math.hypot(...v.pos.map((p, k) => p - v.target[k]));
  const moved = Math.max(Math.hypot(...v.pos.map((p, k) => p - was.view.pos[k])), Math.hypot(...v.target.map((p, k) => p - was.view.target[k])));
  if (moved > .03 * far) flyTo(v.pos, v.target, reduced || transitions === 'instant' ? 0.01 : 1.2);
}
on('scenario', () => {
  const now = built[ui.scene];
  if (now?.camera && !busy && !restBefore) restBefore = { scene: ui.scene, accel: now.model?.accel.id, view: restingView(now) };
  built.forEach(b => b && disposeScene(b));
  composers.forEach(disposeComposer);
  built.length = 0; composers.length = 0; aos.length = 0; dofs.length = 0; finishes.length = 0;
  renderSteps();
  // mid-switch, go() rebuilds the level it lands on once it is done; a rebuild queued now would name the old level
  if (ui.scene >= 0 && !busy) go(ui.scene, null, { force: true, keepCamera: true });
});

// ---------- scale bar ----------
function updateScale() {
  const s = SCENES()[ui.scene]; if (!s) return;
  const d = camera.position.distanceTo(controls.target);
  const mPerPx = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / view.clientHeight * s.unit;
  const target = mPerPx * (view.clientWidth < 520 ? 80 : 110), pow = Math.pow(10, Math.floor(Math.log10(target)));
  const nice = [1, 2, 5, 10].map(k => k * pow).reduce((a, b) => Math.abs(b - target) < Math.abs(a - target) ? b : a);
  const px = nice / mPerPx;
  $('scale-bar').style.width = `${px.toFixed(0)}px`;
  $('scale-label').textContent = nice >= 1000 ? `${nice / 1000} km` : nice >= 1 ? `${nice} m` : nice >= 0.01 ? `${+(nice * 100).toFixed(2)} cm` : `${+(nice * 1000).toFixed(2)} mm`;
}

// ---------- pins ----------
const pv = new THREE.Vector3();
const PIN_R = 12;   // half of .pin .num's 24 px (styles.css): the transform centres the circle on its anchor
// group badges for piled-up pins on small screens: "2 +4" is pin 2 and four more; a tap fans them all out
function syncPinGroups(groups, w, h) {
  const live = new Set();
  for (const g of groups) {
    live.add(g.key);
    let el = pinGroups.get(g.key);
    if (!el || !el.isConnected) {
      el = document.createElement('button'); el.type = 'button'; el.className = 'pin-group'; el.tabIndex = -1;   // the Parts list is the keyboard route
      const nums = g.ids.map(id => pins.find(p => p.id === id)?.el.querySelector('.num')?.textContent).filter(Boolean);
      el.innerHTML = `<b>${nums[0]}</b><span>+${nums.length - 1}</span>`;
      el.setAttribute('aria-label', `${nums.length} parts here: ${nums.join(', ')}. Show them`);
      el.addEventListener('click', e => { e.stopPropagation(); expandedPins = new Set(g.ids); });
      pinsEl.appendChild(el); pinGroups.set(g.key, el);
      if (!groupCued) { groupCued = true; el.classList.add('cue'); el.addEventListener('animationend', () => el.classList.remove('cue'), { once: true }); }
    }
    el.style.transform = `translate(${(Math.max(20, Math.min(w - 20, g.x))).toFixed(1)}px, ${(Math.max(14, Math.min(h - 14, g.y))).toFixed(1)}px) translate(-50%, -50%)`;
  }
  for (const [key, el] of pinGroups) if (!live.has(key)) { el.remove(); pinGroups.delete(key); }
}
// a tap anywhere else in the view folds an opened group back up
view.addEventListener('pointerdown', e => { if (expandedPins && !e.target.closest?.('.pin, .pin-group')) expandedPins = null; });
// where a pin stands: its part's place, or, while that part is picked, the spot its own view names (`view.pin`), for a
// view that looks at the part from where that place falls behind it (the racks from the aisle's floor)
const _pin = new THREE.Vector3();
const pinAt = p => (p.id === ui.selected && p.hs?.view?.pin ? _pin.set(...p.hs.view.pin) : p.pos);
function updatePins() {
  const w = view.clientWidth, h = view.clientHeight, placed = [], shown = [];
  const vr = view.getBoundingClientRect(), reserved = [];
  for (const el of document.querySelectorAll('#view .hud, #hud-btns, #view .hint, #view .present-launch')) {
    if (el.hidden || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= vr.top || r.top >= vr.bottom) continue;
    reserved.push({ left: r.left - vr.left, right: r.right - vr.left, top: r.top - vr.top, bottom: r.bottom - vr.top });
  }
  const presentation = built[ui.scene]?.presentation || built[ui.scene]?.cinematography;
  const compact = presentation?.compactPins || isSide(ui.scene);
  const ordered = [...pins].sort((a, b) => Number(b.id === ui.selected) - Number(a.id === ui.selected));
  const pinPoints = ordered.map(p => {
    pv.copy(pinAt(p)).project(camera);
    return { id: p.id, x: (pv.x + 1) / 2 * w, y: (1 - pv.y) / 2 * h, z: pv.z };
  });
  // Pins that pile up are fanned out (declutterPins) instead of overlapping or being dropped; on small screens a big
  // pile folds into a group badge. The selected pin never joins a cluster. Wide screens leave the interconnects'
  // compact pins to their own rule below. A short view (a phone held sideways) counts as small too.
  const small = w < 640 || h < 300;
  const behind = pins.find(p => p.id === ui.selected)?.hs?.view?.behind;   // parts the picked part's own view has out of sight: no pin on what stands before them
  let clutter = null;
  if ((small || !compact) && !presentation?.hidePins) {
    const cands = [];
    for (const q of pinPoints) {
      if (q.id === ui.selected || behind?.includes(q.id) || q.z > 1 || q.x < 6 || q.x > w - 6 || q.y < 6 || q.y > h - 6) continue;
      if (reserved.some(r => overlapsRect({ left: q.x - 13, right: q.x + 13, top: q.y - 13, bottom: q.y + 13 }, r, 4))) continue;
      cands.push(q);
    }
    cands.sort((a, b) => pins.findIndex(p => p.id === a.id) - pins.findIndex(p => p.id === b.id));
    const selPoint = pinPoints.find(q => q.id === ui.selected && q.z <= 1);
    clutter = declutterPins(cands, { radius: 40, gap: 14, expanded: expandedPins, fixed: selPoint ? [{ x: selPoint.x, y: selPoint.y }] : [], ...(small ? {} : { collapseAt: Infinity }) });
  }
  syncPinGroups(clutter?.groups || [], w, h);
  for (const p of ordered) {
    pv.copy(pinAt(p)).project(camera);
    let x = (pv.x + 1) / 2 * w, y = (1 - pv.y) / 2 * h;
    const spot = clutter?.placements.get(p.id);
    const fanned = !!spot && (Math.abs(spot.x - x) > .5 || Math.abs(spot.y - y) > .5);
    if (spot) { x = Math.max(12, Math.min(w - 12, spot.x)); y = Math.max(12, Math.min(h - 12, spot.y)); }
    p.el.classList.toggle('fanned', fanned);
    if (fanned) {
      const dx = spot.ax - x, dy = spot.ay - y;
      const lead = Math.hypot(dx, dy) - 14; p.el.style.setProperty('--lead-len', `${lead > 8 ? lead.toFixed(1) : 0}px`);
      p.el.style.setProperty('--lead-a', `${Math.atan2(dy, dx).toFixed(3)}rad`);
    }
    // Nearby optical elements share a small footprint. Keep their buttons from
    // intercepting each other; every part remains selectable in the inspector.
    const overlaps = !clutter && compact && p.id !== ui.selected && placed.some(q => Math.hypot(q[0] - x, q[1] - y) < 28);
    const markerBlocked = !spot && reserved.some(r => overlapsRect({ left: x - 13, right: x + 13, top: y - 13, bottom: y + 13 }, r, 4));
    const off = presentation?.hidePins || !!behind?.includes(p.id) || overlaps || !!clutter?.hidden.has(p.id) || (markerBlocked && p.id !== ui.selected) || pv.z > 1 || x < 6 || x > w - 6 || y < 6 || y > h - 6;
    p.el.classList.toggle('off', off);
    if (off) continue;
    [x, y] = keepInside(x, y, w, h);
    p.el.style.transform = `translate(${(x - PIN_R).toFixed(1)}px, ${(y - PIN_R).toFixed(1)}px)`;
    p.el.querySelector('.num').style.visibility = markerBlocked ? 'hidden' : '';
    placed.push([x, y]);
    shown.push({ p, x, y });
  }
  // Labels, once every pin's place is known. A label goes beside its pin (right, then left; the selected one has more
  // places to try) wherever its box is clear of the title, layer switch and buttons, every pin's circle and the labels
  // already placed; a label with no such place is not drawn, and shows on hover or focus instead (.hide-lbl). The
  // selected pin goes first, then pins in list order.
  const circles = shown.map(({ x, y }) => ({ left: x - PIN_R, right: x + PIN_R, top: y - PIN_R, bottom: y + PIN_R }));
  // the group badges count as taken too: labels and the side levels' captions keep off them (round-6 review: at 320 px
  // the module's caption sat over its badge; held sideways, pin labels ran under the badges)
  const badges = [...pinGroups.values()].map(el => { const r = el.getBoundingClientRect(); return { left: r.left - vr.left, right: r.right - vr.left, top: r.top - vr.top, bottom: r.bottom - vr.top }; });
  const taken = [...reserved, ...badges], namesInChip = chipQuery.matches;
  for (const { p, x, y } of shown) {
    const lbl = p.el.querySelector('.lbl'), labelWidth = (p.lw ||= lbl.offsetWidth) || 120;
    const sel = p.id === ui.selected;
    // on a phone only the selected pin's name is drawn, in the chip: no label to place; a pin whose name the scene
    // already draws on the map (L1's home campus tag) keeps its number and leaves the name to the map
    // the hall's thirteen parts crowd a busy scene (round-3 review): there only the selected pin's name is drawn, the
    // others on hover or focus, and the numbered Parts list beside the view names them all
    const quiet = ui.scene === HALL_LEVEL && !sel;
    const labelBox = namesInChip || p.mapNamed || quiet ? null : pinLabelBox(x, y, labelWidth, w, h, [...taken, ...circles], sel, !sel && p.hs?.label === 'over');
    p.el.classList.remove('flip');
    const hideLabel = !labelBox;
    const left = labelBox?.left ?? x + 18;
    Object.assign(lbl.style, { position: 'absolute', right: 'auto', left: `${left - x + PIN_R}px`, top: `${(labelBox?.top ?? y - 9) - y + PIN_R}px`, visibility: '' });
    p.el.classList.toggle('hide-lbl', hideLabel);
    if (labelBox) taken.push(labelBox);
  }
  // the side levels' captions, as page text: clear of the title, buttons, pins and pin labels
  sceneCaptions.update(isSide(ui.scene) ? built[ui.scene]?.scene : null, camera, w, h, [...taken, ...circles], THREE, built[ui.scene]?.captionsKeepOff?.(), built[ui.scene]?.captionHardware);
  syncPinChip(namesInChip ? pins.find(q => q.id === ui.selected) : null, [...taken, ...circles], w, h);
}
// phones: the selected pin's name, in a chip along the foot of the view (above the sheet); it moves to the top when
// a pin sits where it would be
let pinChip = null;
const chipQuery = matchMedia('(max-width: 760px)');   // the width at which styles.css stops drawing labels beside pins
function syncPinChip(sel, obstacles, w, h) {
  if (!sel) { if (pinChip) pinChip.style.display = 'none'; return; }
  if (!pinChip || !pinChip.isConnected) { pinChip = document.createElement('div'); pinChip.id = 'pin-chip'; pinChip.className = 'pin-chip'; pinChip.setAttribute('aria-hidden', 'true'); pinsEl.appendChild(pinChip); }
  const num = sel.el.querySelector('.num').textContent, title = sel.el.getAttribute('aria-label');
  const html = `<b>${num}</b>${title.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}`;
  pinChip.style.display = 'flex';
  if (pinChip.dataset.k !== html || pinChip.dataset.w !== String(w)) { pinChip.innerHTML = html; pinChip.dataset.k = html; pinChip.dataset.w = String(w); const r = pinChip.getBoundingClientRect(); pinChip.dataset.cw = String(r.width); }
  const cw = Math.min(+pinChip.dataset.cw || 120, w - 24), ch = 28;
  // along the foot of the view, just above the sheet: centred, else to a side, else a row higher, and so on up
  const ys = []; for (let y = h - 10 - ch; y >= 10; y -= 10) ys.push(y);
  const xs = [(w - cw) / 2, 12, w - 12 - cw];
  let at = [xs[0], ys[0]];
  find: for (const y of ys) for (const x of xs) {
    const box = { left: x, right: x + cw, top: y, bottom: y + ch };
    if (!obstacles.some(o => overlapsRect(box, o, 2))) { at = [x, y]; break find; }
  }
  pinChip.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`;
}

// ---------- depth range ----------
// A fixed near plane far closer than anything in view wastes depth precision, and hidden
// surfaces then bleed through and flicker (z-fighting). Keep near at about 1% of the
// distance to what the camera is looking at.
function fitDepthRange(c) {
  // a hundredth of the view distance, but no more than a tenth of it: a close part view (a switch face from 0.3 m)
  // would otherwise lose its nearest cables to the level's own near plane
  const d = camera.position.distanceTo(controls.target), near = Math.max(Math.min(c.near, d * 0.1), d * 0.01);
  if (Math.abs(near - camera.near) / camera.near > 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
}

// ---------- loop ----------
const timer = new THREE.Timer();
timer.connect(document);                                  // no rAF runs while the tab is hidden: resume without a jump
// the frames straight after coming back say nothing about this tier
document.addEventListener('visibilitychange', () => { if (!document.hidden) hush(1500); });
let visible = true, t = 0, frameN = 0;
const tickers = new Set();
export const onTick = fn => { tickers.add(fn); return () => tickers.delete(fn); };
onTick(stepIris);
new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(view);
function loop(ts) {
  requestAnimationFrame(loop);
  timer.update(ts);
  const raw = timer.getDelta(), dt = Math.min(raw, 0.05);
  tickers.forEach(fn => fn(dt));
  if (!visible || document.hidden || ui.scene < 0 || !built[ui.scene]) return;
  if (!reduced) t += dt;                                  // reduced motion: a still frame
  const b = built[ui.scene];
  const frameStarted = performance.now();
  const projection = { position: camera.position,
    worldPerPixelAtUnit: 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, view.clientHeight) };
  for (const f of flowsFor(b)) f.update(t, projection);
  if (b.update(t, dt) === true) renderer.shadowMap.needsUpdate = true;
  if (b.cooling) for (const pn of pins) if (pn.rides === 'cooling') pn.pos.y = pn.y0 + b.cooling.height;   // the plates' pin rides the layer
  if (b.presentation?.ridePins) for (const pn of pins) pn.pos.set(...pn.hs.pos);                          // the package's pins ride their layers
  b.powerGlow?.update(t, ui.mode);
  stepTween(dt);
  controls.update();
  fitDepthRange(b.camera);
  if (finishes[ui.scene]) finishes[ui.scene].uniforms.uTime.value = t;
  focusDof();
  if (compareProbe || frameListeners.size) renderer.info.reset();
  gpuBegin(); const d0 = performance.now(); drawFrame(); gov.drawMs = performance.now() - d0; gpuEnd();
  gov.workMs = performance.now() - frameStarted;
  if (!tween) govern(raw);                                // judge speed on steady frames, never mid-move
  updatePins();
  if (frameN++ % 6 === 0) updateScale();
  if (frameListeners.size) {
    const r = renderer.info.render;
    const sample = { dt: raw * 1000, cpuMs: performance.now() - frameStarted, submitMs: gov.drawMs, calls: r.calls, triangles: r.triangles };
    frameListeners.forEach(fn => fn(sample));
  }
}

addEventListener('keydown', e => {
  if (e.target.matches('input, textarea, select') || e.target.closest?.('.pace-menu')) return;
  if (!stageActive()) return;                              // scoped to the stage: see stageActive above
  if (e.key >= '1' && e.key <= '6') go(+e.key - 1);
  else if ('pdhPDH'.includes(e.key) && e.key.length === 1) setMode({ p: 'power', d: 'data', h: 'heat' }[e.key.toLowerCase()]);
  else if ((e.key === 'l' || e.key === 'L') && built[ui.scene]?.cooling) setCoolingLift(!coolingLifted());
  else if ((e.key === 'k' || e.key === 'K') && built[ui.scene]?.cooling?.setHidden) setCoolingHidden(!coolingHidden());
  else if ((e.key === 'k' || e.key === 'K') && built[ui.scene]?.presentation?.setHideTop && built[ui.scene].presentation.canHideTop !== false) setTopHidden(!topHidden());
  else if ((e.key === 'v' || e.key === 'V') && built[ui.scene]?.presentation?.setExplode) setModuleExplode(built[ui.scene].presentation.explode === 1 ? 0 : 1);
  else if (e.key === 'ArrowRight') { cycle(1); e.preventDefault(); }
  else if (e.key === 'ArrowLeft') { cycle(-1); e.preventDefault(); }
  else if (e.key === 'Escape') deselect();
});

export function start() {
  renderSteps();
  resize();
  return go(0).then(() => requestAnimationFrame(loop));
}
