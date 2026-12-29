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
//   clear()   no part is picked any more (Overview, Escape, another layer): what was raised for that part alone comes down; the
//             cooling itself stays as the button says.
//   covers    how far the covers are raised on their own, 0 to 1
// `clear: { ids, by }`: while one of these parts is picked the layer goes this much higher still, out of the way of a camera that
// looks down on it (the plates of a wide loop otherwise fill the picture when the reader tilts the view up).
// `coversOnly`: parts that lie under the tray's covers but not under its cooling (Vera Rubin's busbar and rear connectors). The
// covers are a layer of their own (scene.userData.cooling.covers: { layer }); they go up and down with the cooling, and while
// one of these parts is picked they rise by themselves, over seated cooling.
const ease = t => t * t * (3 - 2 * t);
export const COOLING_LIFT_SECONDS = 0.6;

export function coolingLift(scene, { liftOnPick = [], seatOnPick = [], clear = null, coversOnly = [] } = {}) {
  const c = scene.userData.cooling;
  if (!c) return null;
  let bare = 0, off = 0;                              // the covers' own lift
  let value = 0, target = 0, extra = 0, wide = 0;   // the lift, and the extra height on top of it: where each is, where each goes
  let isHidden = false;                               // hide the cooling layer and covers completely, leaving the tray open
  const height = () => ease(value) * c.lift + (clear ? ease(extra) * clear.by : 0);
  const apply = () => {
    const y = height();
    c.layer.position.y = y * (c.unit ?? 1);
    c.layer.visible = !isHidden;
    if (c.covers) {
      c.covers.layer.position.y = Math.max(y, ease(bare) * c.lift) * (c.unit ?? 1);
      c.covers.layer.visible = !isHidden;
    }
    for (const f of c.flows || []) f.group.position.y = y;
  };
  const api = {
    liftOnPick, seatOnPick, coversOnly, travel: c.lift,
    get lifted() { return !isHidden && target === 1; },
    get hidden() { return isHidden; },
    get height() { return height(); },
    get covers() { return ease(bare); },
    set(on, { immediate = false } = {}) {
      const wasHidden = isHidden;
      isHidden = false; target = on ? 1 : 0; wide = 0; off = 0;
      if (immediate) { value = target; extra = wide; bare = off; apply(); }
      else if (wasHidden) apply();
      return api;
    },
    setHidden(on) {
      isHidden = !!on;
      if (isHidden) { target = 0; value = 0; wide = 0; extra = 0; off = 0; bare = 0; }
      apply();
      return api;
    },
    pick(id) {
      if (seatOnPick.includes(id)) api.set(false);
      else if (!isHidden) {
        if (liftOnPick.includes(id)) api.set(true);
        else if (coversOnly.includes(id)) api.set(false);
      }
      wide = !isHidden && target && clear?.ids.includes(id) ? 1 : 0;
      off = !isHidden && coversOnly.includes(id) ? 1 : 0;
    },
    clear() { wide = 0; off = 0; return api; },
    step(dt) {
      if (value === target && extra === wide && bare === off) return false;
      const most = (dt > 0 ? dt : 1 / 60) / COOLING_LIFT_SECONDS, near = (from, to) => from + Math.sign(to - from) * Math.min(Math.abs(to - from), most);
      value = near(value, target); extra = near(extra, wide); bare = near(bare, off);
      apply();
      return true;
    },
  };
  return api;
}
