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

/** Give every kit material under root its finish. Safe to call again: a finished material is skipped. */
export function finishKit(root) {
  let count = 0;
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const spec = FINISH[KIT_FINISHES[m?.name]];
      if (!spec || !m.isMeshStandardMaterial || m.userData.kitFinish || Object.hasOwn(m, 'onBeforeCompile')) continue;
      const [pattern, meters, amount, roughness, env] = spec;
      surfaceDetail(m, { pattern, meters, amount, roughness });
      if (env && m.metalness > .5) m.envMapIntensity = Math.max(m.envMapIntensity ?? 1, env);
      m.userData.kitFinish = KIT_FINISHES[m.name]; m.needsUpdate = true; count++;
    }
  });
  return count;
}
