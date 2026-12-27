// Part views set by hand, carried from the Unreal build (its Tools/if_build/part_views.json, review of 11/12/2026 and
// step 4 of 11/14 to 11/19/2026; carried here 12/04/2026). The stage fits every part's view itself (stage.js frame());
// an entry here changes that fitted view, or names a place outright, for a part whose fitted view the review faulted.
// Each entry names a level and a part, and optionally a scenario (`scen`) and a layer: the most specific entry wins.
// `ops` are changes to the fitted view, so they carry over to every scenario and page size; `pos` and `target` are a
// place in the level's own metres. The stage keeps its fitted view where a changed one would lose the pin or the
// line of sight, and on upright phones, whose views were not part of that review.
// `sight: 'accepted'` keeps an own view whose line to the pin grazes thin pipework the review looked at and accepted.
export const OWN_VIEWS = [
  // hall
  { scen: 'h100', level: 'hall', part: 'fanwall', ops: { from: 'preset' }, sight: 'accepted', why: 'the fitted view stands above the light fixtures and looks down through pipework; the preset looks along the pipes at the wall, between two risers (the line-of-sight test counts those as in the way, which is what sent the fitted view up)' },
  { level: 'hall', layer: 'data', part: 'dp', ops: { turn_left: 20, tilt_down: 10 }, why: 'the pinned rack group sat in the lower-left corner under trays and pipes' },
  { scen: 'h100', level: 'hall', layer: 'data', part: 'dp', ops: { turn_left: 20, tilt_down: 8 }, why: 'as the other scenarios, a little less tilt' },
  { level: 'hall', layer: 'data', part: 'runways', ops: { tilt_down: 10 }, why: 'an empty corner above the runways' },
  { level: 'hall', layer: 'power', part: 'fwater', ops: { tilt_down: 8 }, why: 'an empty band over the pipes' },
  { level: 'hall', layer: 'heat', part: 'riser', ops: { advance: 4.0 }, why: 'the riser small against the dark beyond the hall' },
  { level: 'hall', layer: 'data', part: 'uplinks', ops: { turn_left: -15 }, why: 'the pin sat under the button stack' },
  { level: 'hall', layer: 'heat', part: 'fire', ops: { orbit: 12, tilt_down: 8 }, why: 'with the roof and upper walls in place the view ended at a wall; swung round so the hall shows beside the partition' },
  { level: 'hall', layer: 'data', part: 'odf', ops: { orbit: 70 }, why: 'with the roof and upper walls in place the view ended at a wall; swung round to look along the fiber frames (Reed, 11/14/2026)' },
  { level: 'hall', part: 'cpo', ops: { advance: -0.08 }, why: 'the two CPO switches in the spine rack carry their MPO cable bundles about 9 cm proud of the rack front, past the fitted box (until 12/16/2026 it was the comparison switch, an 8U stack standing 8 cm proud)' },
  { level: 'hall', part: 'control', pos: [12.2, 2.6, 16.4], target: [10.2, 1.5, 12.3], why: 'the fitted view stands 7 m off and 5 m up, so the two management racks were a small dark block over empty floor; a three-quarter look at their fronts from 4.7 m' },
  // campus
  { level: 'campus', part: 'fiber', ops: { aim: 'pin', dolly: 0.31 }, why: 'the hand-hole was 0.6 % of the view from 42 m' },
  { level: 'campus', layer: 'data', part: 'dci', ops: { aim: 'pin', dolly: 0.36 }, why: 'the hut was 1.5 % of the view from 104 m' },
  // rack
  { level: 'rack', part: 'nvswitch', pos: [0.55, 1.5, 1.95], target: [-0.02, 1.02, 0.84], why: 'the fitted view stands too low to see over the front; from 1.5 m, just clear of the compute tray above and its fiber leads, it looks down into the opened tray with every switch and both handles in the picture' },
  // tray
  { scen: 'gb200', level: 'tray', layer: 'heat', part: 'qd', ops: { aim: 'pin', dolly: 0.5 }, why: 'the quick disconnect was 4 % of the view' },
  { scen: 'gb300', level: 'tray', layer: 'heat', part: 'qd', ops: { aim: 'pin', dolly: 0.5 }, why: 'as GB200' },
  // module and co-packaged optics
  { level: 'module', layer: 'power', part: 'lasers', ops: { aim: 'pin', dolly: 0.55 }, why: 'the lasers view was the driver view slid sideways' },
  { level: 'cpo', layer: 'data', part: 'pd', ops: { aim: 'pin', dolly: 0.6 }, why: 'the photodiode pads were small beside the die stack' },
  { level: 'cpo', layer: 'data', part: 'rings', ops: { aim: 'pin', elev: 18, dolly: 0.5 }, why: 'the lifted electronic die covers the ring column from above; from 18 degrees the view looks in under its edge' },
  { level: 'cpo', part: 'today', ops: { dolly: 0.7 }, why: 'the box of this comparison card is the whole system, so its fit stands far back' },
  { level: 'cpo', part: 'next', ops: { dolly: 0.7 }, why: 'as "today"' },
];

// The entry for a part: the most specific of those that name it (a scenario counts for more than a layer).
export function ownView(level, part, scen, layer, views = OWN_VIEWS) {
  let best = null, bestScore = -1;
  for (const v of views) {
    if (v.level !== level || v.part !== part) continue;
    if (v.scen && v.scen !== scen) continue;
    if (v.layer && v.layer !== layer) continue;
    const score = (v.scen ? 2 : 0) + (v.layer ? 1 : 0);
    if (score > bestScore) { best = v; bestScore = score; }
  }
  return best;
}

const rad = d => d * Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A fitted view changed by `ops`, applied in this order (y is up):
//   from       'fit' (default: the stage's fitted view) or 'preset' (the part's own view before fitting)
//   aim        'pin': look at the part's pin instead of the fitted aim
//   elev       degrees above the horizontal to look down from (direction and distance kept)
//   orbit      degrees the camera swings round the aim, seen from above (height and distance kept)
//   dolly      the distance to the aim, times this (0.6 comes 40 % closer)
//   advance    metres forward along the line of sight (camera and aim both)
//   turn_left  degrees the camera turns left where it stands (negative: right)
//   tilt_down  degrees the camera tilts down where it stands
//   raise      metres the camera rises (the aim stays)
export function viewOps({ fit, preset, pin }, ops) {
  const base = ops.from === 'preset' && preset ? preset : fit;
  let pos = [...base.pos].map(Number), tgt = [...base.target].map(Number);
  if (ops.aim === 'pin') tgt = [...pin].map(Number);
  let d = pos.map((p, i) => p - tgt[i]);                       // from the aim to the camera
  const dist = Math.hypot(...d) || 1;
  if ('elev' in ops) {
    const az = Math.atan2(d[2], d[0]), el = rad(ops.elev);
    d = [dist * Math.cos(el) * Math.cos(az), dist * Math.sin(el), dist * Math.cos(el) * Math.sin(az)];
  }
  if ('orbit' in ops) {
    const az = Math.atan2(d[2], d[0]) + rad(ops.orbit), el = Math.asin(clamp(d[1] / dist, -1, 1));
    d = [dist * Math.cos(el) * Math.cos(az), dist * Math.sin(el), dist * Math.cos(el) * Math.sin(az)];
  }
  const k = ops.dolly ?? 1;
  pos = tgt.map((t, i) => t + d[i] * k);
  const f = tgt.map((t, i) => t - pos[i]), fl = Math.hypot(...f) || 1;   // the line of sight
  if ('advance' in ops) {
    const step = f.map(v => v / fl * ops.advance);
    pos = pos.map((p, i) => p + step[i]); tgt = tgt.map((t, i) => t + step[i]);
  }
  if ('turn_left' in ops || 'tilt_down' in ops) {
    const az = Math.atan2(f[2], f[0]) - rad(ops.turn_left ?? 0);
    const el = clamp(Math.asin(clamp(f[1] / fl, -1, 1)) - rad(ops.tilt_down ?? 0), -1.55, 1.55);
    tgt = [pos[0] + fl * Math.cos(el) * Math.cos(az), pos[1] + fl * Math.sin(el), pos[2] + fl * Math.cos(el) * Math.sin(az)];
  }
  if ('raise' in ops) pos[1] += ops.raise;
  return { pos, target: tgt };
}
