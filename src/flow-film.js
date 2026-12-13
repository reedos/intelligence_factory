// The film style for the light paths on the rack and every level closer (12/12/2026), carried from the Unreal build
// (its Tools/export/flow-meshes.mjs `film`, 12/06/2026, set in export-level.mjs). The first flow look was made for
// the far levels: a bead a few pixels across, a dashed ribbon and a wide bloom, which read well on a campus or a hall
// seen whole. At 10 to 100 times life size the same look reads as bead chains, bands and haze over the hardware it is
// there to explain (the Unreal audit of 12/05-06 put it first on every close-up level; Reed, 12/12/2026, of this
// site: "the old red and blue hot and cold flow lines"). Here a path is a thin line of light:
//   radiusK, stretch   a thinner core, drawn out into a streak (that many radii long, within 60 % of the spacing)
//   pixels             the core's least radius on screen, in pixels
//   coreGain, coreWhite   the core's light and how far its centre runs to white: less of both, so a streak keeps
//                      its layer's colour (supply blue, return red) and blooms less
//   trailK             the dim tube along the route, thinner
//   lift               a path is drawn at the depth of a point this many of its old bead's radii nearer the camera
//                      (kit.js PulseMaterial, Flow.filmLift): the first look's bead was wider than the pipe or cable
//                      its route runs down the middle of, and showed that way; a thin line would be lost inside. At 1
//                      a path shows through what its bead poked through and nothing more
//   widthK, alphaK, gain   the route ribbon (flow-ribbons.js): narrower, mostly see-through, a little dimmer
//   lanePhase          a bus's lanes run out of step (in step their cores draw bars across the bus)
// With less lit area the bloom round a path falls by itself; no level's bloom setting changes.
// The far levels (scale across, campus, hall) keep the first look, as they do in the Unreal build.
// Not carried: the Unreal build also trims every route to the box of the level's hardware; here routes are as drawn.
export const FILM = {
  // the rack is life size and seen from metres away: hairlines vanish there, so it keeps most of its width
  rack: { radiusK: 0.88, stretch: 6, pixels: 1.1, coreGain: 0.8, coreWhite: 0.55, trailK: 0.5, lift: 1, widthK: 0.69, alphaK: 0.55, gain: 0.9, lanePhase: true },
  close: { radiusK: 0.3, stretch: 9, pixels: 0.9, coreGain: 0.8, coreWhite: 0.35, trailK: 0.2, lift: 1, widthK: 0.4, alphaK: 0.45, gain: 0.8, lanePhase: true },
};
// level: the scene's index (3 the rack, 4 the tray, 5 the package, 6 to 9 the levels inside the links)
export const filmFor = level => (level === 3 ? FILM.rack : level >= 4 && level <= 9 ? FILM.close : null);
