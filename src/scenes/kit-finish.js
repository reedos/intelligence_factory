// The parts kits' surface finishes (12/10/2026). Each kit material carries a finish word from the Unreal build's
// metal library (kit-finishes.js, generated from the kits' json). Here the word picks a world-scale surface detail
// (kit.js surfaceDetail: no UVs needed, sized in real meters through the scene's unit), so a stamped cage reads as
// brushed sheet, a die-cast bezel as bead-blasted, a turned fitting as machined and a moulding as textured polymer.
// Presentation only: colour, shape, counts and every flow are untouched.
import { surfaceDetail } from '../kit.js';
import { KIT_FINISHES } from './kit-finishes.js';

// pattern, tile size in meters, colour shift, roughness shift, reflection strength for metals
const FINISH = {
  Brushed: ['brushed', .016, .04, .08, .95],
  Machined: ['brushed', .007, .03, .06, 1],
  Blast: ['grain', .0012, .025, .05, .8],
  Grain: ['grain', .0025, .04, .06, null],
  Peel: ['grain', .006, .03, .05, null],
};

// Broad faces seen from near (Vera Rubin's tray): the short tiles above showed as a dot grid on them, like cloth. A somewhat longer tile, laid
// twice so that it does not repeat, and fainter.
const BROAD = { 'Tray champagne': [.008, .012, .016], 'Tray cover black': [.011, .015, .025], 'Tray cover black deep': [.011, .015, .025], 'Tray plate black': [.009, .015, .025], 'Tray fitting black': [.009, .015, .025], 'Tray hose black': [.009, .015, .025] };

/** Give every kit material under root its finish. Safe to call again: a finished material is skipped. */
export function finishKit(root) {
  let count = 0;
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const spec = FINISH[KIT_FINISHES[m?.name]];
      if (!spec || !m.isMeshStandardMaterial || m.userData.kitFinish || Object.hasOwn(m, 'onBeforeCompile')) continue;
      const broad = BROAD[m.name], [pattern, , , , env] = spec, [meters, amount, roughness] = broad ?? spec.slice(1);
      surfaceDetail(m, { pattern, meters, amount, roughness, turn: !!broad });
      if (env && m.metalness > .5) m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, env);
      m.userData.kitFinish = KIT_FINISHES[m.name]; m.needsUpdate = true; count++;
    }
  });
  return count;
}
