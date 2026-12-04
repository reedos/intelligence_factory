// The compute tray's cooling layer, as the viewer handles it. The layer (cold plates, their fittings and hoses, or a
// server's heat sink) is modelled seated on the chips, where it is in the real tray. To show the chips it lifts as one
// rigid piece, straight up, by the level's own travel; nothing bends, and the hoses leave the manifold while it is up.
// Seated by default with a lift is Reed's choice of 11/02/2026 for the Unreal build ("We can separate them when we
// explode the hardware"), carried to the site on 12/03/2026; until then the site drew the layer lifted all the time.
//
// A level describes its layer on scene.userData.cooling: { layer, flows, lift, unit }.
//   layer  the Object3D that moves (the native group; compute-blender.js swaps in the authored node IFX_COOLING_LAYER)
//   flows  the flows that ride in the layer's hoses and move with it
//   lift   the travel, in the level's units
//   unit   the layer's own units per level unit (the authored file is in metres under a scaled root)
// coolingLift(scene, { liftOnPick, seatOnPick }) returns the control the stage drives, or null for a level without one:
//   set(on)   lift or seat (eased by step); pick(id) lifts for a part that lies under the layer and seats for the
//   layer's own part; step(dt) advances the motion and returns true while it moves (the stage redraws shadows then);
//   height    the layer's present height above its seat, level units (pins that ride the layer add it).
const ease = t => t * t * (3 - 2 * t);
export const COOLING_LIFT_SECONDS = 0.6;

export function coolingLift(scene, { liftOnPick = [], seatOnPick = [] } = {}) {
  const c = scene.userData.cooling;
  if (!c) return null;
  let value = 0, target = 0;
  const apply = () => {
    const y = ease(value) * c.lift;
    c.layer.position.y = y * (c.unit ?? 1);
    for (const f of c.flows || []) f.group.position.y = y;
  };
  const api = {
    liftOnPick, seatOnPick, travel: c.lift,
    get lifted() { return target === 1; },
    get height() { return ease(value) * c.lift; },
    set(on, { immediate = false } = {}) { target = on ? 1 : 0; if (immediate) { value = target; apply(); } return api; },
    pick(id) { if (liftOnPick.includes(id)) api.set(true); else if (seatOnPick.includes(id)) api.set(false); },
    step(dt) {
      if (value === target) return false;
      value += Math.sign(target - value) * Math.min(Math.abs(target - value), (dt > 0 ? dt : 1 / 60) / COOLING_LIFT_SECONDS);
      apply();
      return true;
    },
  };
  return api;
}
