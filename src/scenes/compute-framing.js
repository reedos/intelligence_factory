import { PULLED as NVL_PULLED, SWITCH_PULLED as NVL_SWITCH_PULLED, trayY as nvlTrayY } from './nvl72-layout.js';
import { componentView } from '../app/housing-frame.js';

// Inspection regions are in each scene's own units (m, 10 cm, cm). Fit the
// subject to the available canvas instead of applying blanket phone pullbacks.
// componentView(focus, offset, size) sets pos = focus + offset and target = focus, so the first
// argument is always the orbit pivot: the bounding-box centre of the level's hardware (measured
// live with tools/orbit-center.mjs against the built scene, one accelerator at a time), not the
// empty-frame aim point a hand-placed camera used before. The offset is the viewing direction and
// distance from a previous pass and is left alone, so pos translates by the same amount as target
// and the opening frame is unchanged; only the orbit pivot moves onto the hardware.
//
// overviewPos/overviewTarget below take only {pos, target} off componentView's result, dropping its
// `detailSize` (and `focus`, which nothing but componentView itself reads). componentView is the
// right helper for a *part* view, where stage.js's cameraPreset() sees `detailSize` and deliberately
// routes it through frame()/fitComponent (fit a part into a small box, then search for a clear line
// of sight to it around obstacles). The level overview is not a part view: carrying `detailSize`
// into built.camera or built.cameraByMode made cameraPreset() run that same part-framing search
// against the *whole tray*, landing controls.target somewhere frame()'s search accepted as clear
// rather than at the hardware's centre - a correctly-computed pivot was overridden by a hotspot-only
// code path. (Caught by tools/orbit-center.mjs settling 3 identical frames before reading the target,
// which ruled out the GPU-contention timing this first looked like.)
const overviewPos = (focus, offset) => focus.map((v, i) => v + offset[i]);
export function frameCompute(built, kind, accel) {
  const h100 = accel === 'h100';
  if (kind === 'rack') {
    // The same viewing direction as before (2.8, 1.2, 3.42 off the pivot), pulled back until the cabinet, its pulled tray and
    // the busway's drop into the rack (the feed pin) sit inside the canvas with a 24 px margin, 1100 x 669 on desktop (fov 35)
    // and 390 x 539 on a phone (fov 48). That fills about 72% of the canvas height and centres the rack in it; the overhead
    // busway itself runs off the top and sides. Solved against the built scene's extents (cabinet x +-0.31, y 0..2.4,
    // tray out to z 1.53, feed to y 3.1), not eyeballed. The pivot sits 0.19 m off the old one, inside tools/orbit-center.mjs's
    // 3% tolerance. `fit` rescales for other canvas shapes (cameraPresetFor); below aspect 0.9 the portrait view takes over.
    const dir = [2.8, 1.2, 3.42], target = [-0.05, 1.826, 0.15];
    const at = d => { const n = Math.hypot(...dir); return dir.map((v, i) => target[i] + v / n * d * 1.003); };
    built.camera = { ...built.camera, pos: at(h100 ? 7.91 : 7.946), target, fit: { aspect: .9, fov: 35, minScale: 1 },
      portrait: { pos: at(h100 ? 5.917 : 5.948), target, fit: { aspect: .72, fov: 48, minScale: 1 } } };
  } else if (kind === 'tray') {
    // H100's 8U air-cooled chassis and the liquid-cooled NVL72 tray are different hardware (this is the
    // one place the two measure far enough apart - about 1.7 units on a ~10-unit tray - to need separate
    // pivots). gb200, gb300 and rubin measure within 0.07 of each other (one buildNVL() code path; see
    // tray.js), comfortably inside the 3% tolerance, so they still share a pivot.
    // The server stands whole in the picture, its near front corner included (12/27/2026: that corner ran off the bottom); `fit`
    // steps back on a squarer canvas, where its sides would go next.
    const [focus, offset] = h100 ? [[0, 1.85, -.2], [11.9, 5.65, 7.1]] : [[0, .47, .02], [7, 7, 9]];
    built.camera = { ...built.camera, pos: overviewPos(focus, offset), target: focus, ...(h100 ? { fit: { aspect: 1.5, fov: 35, minScale: 1 } } : {}) };
    // An upright phone has one opening view of its own for every tray, from the front to the rear connectors: a level without one
    // arrives closer in than its overview rests (app/stage.js go), so the picture changed once the cooling had been lifted and seated.
    built.camera.portrait = h100 ? { pos: overviewPos([0, 1.6, -.1], [12.4, 9.6, 13.1]), target: [0, 1.6, -.1], fit: { aspect: .72, fov: 48, minScale: .76 } } : { pos: overviewPos(focus, offset), target: focus };
    // Vera Rubin's tray is covered and low: seen from higher up and nearer its long side, the covers, hoses and front all show.
    // On a phone it stands back until both end posts of the front are in the picture. With the cooling lifted the camera comes down
    // to the side and looks between the two layers (camera.lifted, app/stage.js): from above the plates would cover what they uncover.
    const view = (target, offset, onPhone, back) => ({ pos: overviewPos(target, offset), target, portrait: { pos: overviewPos(onPhone, back), target: onPhone } });
    // GB200's and GB300's covers lift as high: the same look between the two layers, a little nearer over the shorter tray
    if (accel === 'gb200' || accel === 'gb300') built.camera.lifted = view([0, .8, -.1], [9.4, 4.4, 5.0], [.05, .85, -.1], [11.4, 6.6, 8.2]);
    if (accel === 'rubin') {
      built.camera = { ...built.camera, ...view([0, 0, .3], [7.4, 8.6, 8.2], [-.05, 0, .55], [8.5, 9.9, 9.4]), lifted: view([0, .95, .2], [10.4, 4.3, 5.2], [.1, .95, 0], [12.4, 6.8, 9]) };
    }
  } else if (kind === 'chip') {
    // The exploded stack's layer heights (chip.js's Y table) do not vary with accel - gb200, gb300, h100
    // and rubin all measure the same pivot here, in both Data/Heat and Power mode.
    built.camera = { ...built.camera, pos: overviewPos([0, 1.655, 0], [9, 6, 11]), target: [0, 1.655, 0] };
    // The fit box stops just above the HBM tops (about 3.5 cm), so the exploded
    // stack fills the frame instead of leaving a band of empty space above it.
    // compact (squarer-than-widescreen desktop widths, cameraPresetFor's aspect < 1.5): the same pivot,
    // pulled back along the same direction so the 12 cm board and the Tokens pin still clear the HUD
    // (src/scenes/compute-blender.test.ts's "compact Power view" case) - this used to come from
    // componentView's detailSize/fitComponent margin fit, which also moved the *pivot* off-centre
    // (the tray bug above); an explicit compact pos keeps the pivot fixed and only changes distance.
    const powerTarget = [0, 1.62, 0], powerOffset = [10, 3.4, 12];
    built.cameraByMode.power = { pos: overviewPos(powerTarget, powerOffset), target: powerTarget,
      compact: { pos: overviewPos(powerTarget, powerOffset.map(v => v * 1.5)), target: powerTarget } };
  }
  const rackSizes = {
    feed: [.55,.7,.45], shelves: [.55,.18,.30], busbar: [.18,1.15,.15],
    spine: [.48,1.15,.22], manifold: [.20,.55,.23], nvswitch: [.48,.12,.85],
    mgmt: [.52,.10,.22], pdu: [.50,.25,.30], cabling: [.3,1.6,.35],
    uplinks: [.48,.75,.40], front: [.6,1.4,.8], rearair: [.65,1.5,.85],
  };
  const traySizes = {
    osfp: [1.4,.65,1.8], clip: [1.4,.6,.9], ibc: [1.6,.7,1.3],
    vrm: [1.1,.65,1.4], gpu: [1.65,1.35,1.65], gpuheat: [1.65,1.35,1.65],
    grace: [1.5,1.1,1.5], cpu: [1.6,1.3,1.7], lpddr: [.9,.4,1.0],
    coldplates: [1.6,1.3,1.7], nic: [1.3,.8,1.3], cx: [1.3,.8,1.3],
    nvconn: [1.5,.65,1.1], fans: h100 ? [4.4,3.4,.65] : [3.9,.65,.65],
    qd: [1,.7,1.0], c2c: [1.6,.65,2.0], dpu: [1.3,.8,1.3],
    psu: [2.4,1.2,1.5], nvswitch: [1.35,1.1,1.35], pcie: [2.1,.8,1.4], manifold: [1.0,1.3,2.0],
  };
  const chipSizes = {
    balls: [3.3,.6,3.3], interposer: [4.7,1.0,4.0], dies: [h100 ? 3.2 : 5.8,1.0,3.5],
    junction: [h100 ? 3.2 : 5.8,1.0,3.5], hbm: [2.1,1.8,2.1],
    flux: [3.2,1.4,3.1], tim: [7.5,1.0,7.5], hbi: [2.2,.7,2.1],
    nvphy: [2.6,1.1,2.5], cpo: [4.0,1.7,3.4],
  };
  // A shared hotspot may appear in several layers. Keep one canonical preset.
  const seen = new Set();
  for (const list of [built.hotspots, built.dataHotspots, built.heatHotspots]) for (const [id,h] of Object.entries(list || {})) {
    if (seen.has(h)) continue; seen.add(h);
    if (h.view.detailSize || h.view.exact) continue;   // exact: placed in a gap between parts, so not refitted by distance
    if (kind === 'rack' && id === 'optical') {
      h.pos = [.34,1.55,h100 ? -.63 : .60];
      h.view = componentView([.08,1.45,h100 ? -.15 : .22], [1,.6,h100 ? -1.4 : 1.4], [.85,1.3,1.1]);
      continue;
    }
    if (kind === 'chip' && id === 'tokens') {
      // Keep the pin beside the live rows, not printed on top of their words.
      // Include the package below so token inspection never crops its base.
      h.pos = [6.15,5.55,-1];
      h.view = componentView([.7,3.2,0], [6,5.3,11], [11.2,6.7,9.2]);
      continue;
    }
    if (kind === 'rack' && (id === 'compute' || id === 'servers' || id === 'tp')) {
      // the DGX H100's pulled server frame comes from the rack (rack.js scene.userData.pulledTray: its elevation follows
      // dgx-h100-layout.js), 3 cm ahead of its center as before
      const T = built.scene.userData.pulledTray;
      const yb = h100 ? T.floor : nvlTrayY(NVL_PULLED, accel)-.04445/2;
      const z = h100 ? T.z + .03 : .965;
      // the H100's pin stands on the cover of its front-right heat sink (dgx-h100-layout.js gpuX, gpuZ, sink.top)
      h.pos = h100 ? [.126,yb+.325,T.z+.05] : id === 'tp' ? [-.11,yb+.06,z-.20] : [.13,yb+.06,z+.10];
      h.view = componentView([0,yb+(h100 ? .17 : .03),z], [.7,.9,1.1], [.5,h100 ? .37 : .13,.96]);
      continue;
    }
    if (kind === 'rack' && !h100 && id === 'nvswitch') {
      // Down into the opened tray from under the extended compute tray's floor, over the whole tray with every switch in it.
      const y=nvlTrayY(NVL_SWITCH_PULLED, accel);
      h.view=componentView([0,y+.018,.82],[.3,.42,1.0],[.48,.09,.8]);
      continue;
    }
    if (kind === 'tray' && accel === 'rubin' && id === 'c2c') {
      h.view = componentView(h.pos, [0,.16,.55], [1.4,.35,1.4]);
      continue;
    }
    const size = (kind === 'rack' ? rackSizes : kind === 'tray' ? traySizes : chipSizes)[id];
    if (!size) continue;
    // Existing approach directions were selected for openings in the chassis.
    // Retain those directions, but center the component rather than empty space.
    let focus = [...h.view.target];
    if (kind === 'tray' && !['fans','psu'].includes(id)) focus = h.pos.map((v,i) => i === 1 ? v - .15 : v);
    if (kind === 'chip' && id === 'hbm') focus = [...h.pos];
    const offset = h.view.pos.map((v,i) => v - h.view.target[i]);
    const { behind } = h.view;   // parts the view has out of sight stay so: only the distance is refitted
    h.view = { ...componentView(focus, offset, size), ...(behind && { behind }) };
  }
}
