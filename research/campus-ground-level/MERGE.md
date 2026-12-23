# The merge of the four campus packages

12/23/2026. Branch `vf/campus`, cut from `3a4654f`. Nothing pushed, deployed or merged anywhere else.

The four packages are S (soft focus and grounding), H (sky and horizon), T (trees) and G (ground). Each has its own
note beside this one. This note says what happened when they met.

## The merges

In this order, one merge commit each.

| Package | Branch | Merge commit | Conflicts |
|---|---|---|---|
| S | `vf/campus-focus` | `4f1cede` | none |
| H | `vf/campus-sky` | `ac85f7c` | none |
| T | `vf/campus-trees` | `5ed9d80` | one, in `campus.js`: the import lines. Kept every name each side uses. |
| G | `vf/campus-ground` | `ada6c5d` | two, in `campus.js`: the import lines again, and the render tier (below). |

`stage.js` and `campus-blender.test.ts` merged without help. Both sides' edits are there: S's focus fade and T's
model loader in `stage.js`, G's test and T's file names and loader in the test file.

## What was settled after the merges

**Render tier.** G set `built.setRenderTier` plainly and T wrapped whatever was there. It is now one function that
tells the grass blades and then the trees. A new follower gets added to that one function.

**Hooks before a render.** Three things hook `scene.onBeforeRender`: the blades (G), the trees (T) and the shade over
the blades (below). Each one calls the earlier hook first, and none assigns plainly. H hooks nothing. A test in
`campus-blender.test.ts` builds the desktop campus and checks all three run at tiers 0, 1 and 2 and from the air.

**Left-overs removed** (`e8fbd01`). `campusMeadow` in `campus-landscape.js` was dead once G drew the meadow, and
`campus.js` no longer needs the `sky` and `clouds` imports now that H draws the sky. `clouds()` is still an export
in `campus-detail.js` that nothing calls.

**`meadow.renderOrder = -1` stays.** The lamp pools and the ground shade are drawn over the meadow in that order.

**The shade on the grass** (`2f859af`, `bf13013`, `fc0ade0`). S paints the shade under people, cars and poles on the
ground. G's blades are solid and stand in front of that ground, so a blade inside a shadow stayed as bright as open
grass, and brighter still inside a lamp's pool. What was done:

- S's first-frame read of the ground skips the blades, so they are never taken for ground. With G's ground and T's
  trees in, the read is right: pieces lie 1.5 cm over the meadow, the paving and the kerbs.
- The blades mark their pixels in the stencil. The shade is drawn a second time on those pixels only, where a piece
  lies behind a blade. The first drawing keeps the pieces in front of a blade (its foot). Each piece lands once.
  Before that last part the feet of the blades in a pole's shadow were shaded twice and showed as dark specks.
- One line in `stage.js`: the campus's picture on a desktop keeps a stencil. No other level and no phone does, so
  they render into what they had.
- The second drawing only shows while the blades do (a low camera, tiers 0 and 1, desktop). It adds one draw call
  and the shade's few hundred triangles there.

**Horizon.** No seam or pale line where G's ground meets H's far ground and ridges, from the opening view, from
60 m, or from the ground. The step in tone from ground to ridge is smaller than before. T's far trees are a little
lighter than they were and lighter than H's dark tree line behind them. It reads as lit trees in front of a distant
wood and was left alone.

**Opening view.** Against the picture from before: the hall roofs are the same to the pixel value, the 3D part of
the frame is within 1 percent on average, ground patches are within 2.5 percent. The sky, the ridges and the lamp
pools on the grass are the accepted changes. Composition is unchanged.

## Counts

Draw calls / triangles a frame, `count-campus.mjs`, GB300, on `fc0ade0`. Before is `3a4654f`.

| View | Desktop | Before | Phone | Before |
|---|---|---|---|---|
| opening | 294 / 12,032,076 | 338 / 15,310,218 | 173 / 4,444,606 | 170 / 4,462,020 |
| meadow | 138 / 5,100,845 | 202 / 9,308,220 | 92 / 1,478,408 | 89 / 1,495,822 |
| gate | 177 / 7,081,003 | 274 / 13,411,340 | 122 / 3,381,434 | 119 / 3,398,848 |
| trees | 157 / 7,388,553 | 243 / 13,758,632 | 113 / 3,714,412 | 110 / 3,731,826 |
| helicopter, 60 m | 274 / 11,673,336 | 305 / 14,317,418 | 124 / 3,574,132 | 121 / 3,591,546 |
| car park | 168 / 7,330,195 | 261 / 13,824,424 | 121 / 3,727,968 | 118 / 3,745,382 |

Budget: the opening view on a desktop may cost 10 calls and 150,000 triangles more, no eye-level view may cost more
than before, and a phone may cost 6 calls and 30,000 triangles more. Every row is inside it. The desktop is cheaper
everywhere: T's trees cost fewer triangles in every pass, and S turns the soft focus depth pass off near the ground.
Phones cost 3 calls more and about 17,000 triangles fewer. The car park's "before" is the builder's own run of
`3a4654f`; the plan's table has no car park row.

## Checks on the merged code

All on `fc0ade0`, against the branch's own dev server.

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx vitest run` | pass: 84 files, 2,016 tests |
| `tools/flows.mjs` (campus, GPU) | pass: 610 flows, 15 scenarios, 0 defects, no page errors |
| `tools/coplanar.mjs` (campus, GB300) | pass: the one overlap group at height 0 that `3a4654f` also prints |
| `tools/pin-collisions.mjs desktop` | pass: 213 states, 0 failures |
| `tools/views.mjs desktop all` | exits 1, as `3a4654f` does. None of the stops is on the campus. |

The views gate: 10 stops not clear, all on levels 2 and 4 (the hall and the tray), which this branch does not draw
differently. Eight are the eight `3a4654f` fails. The ninth (Rubin, stop 94) fails on `3a4654f` too when run the
same hour. The tenth (H100, stop 109) is flagged on the first pass on both and then clears or not on the retry: it
cleared in one of three runs here and in both runs of `3a4654f`.

Loaded with no page error, no console error and no bad number in any mesh: GB300, H100, GB200, Rubin, 1,000 MW,
5,000 MW, the Colossus 2 site, a phone on GB300 and on 5,000 MW, reduced motion, and tiers 2 and 3 on a desktop.
Two shader compile warnings show on a first load. `3a4654f` prints the same two.

The pictures of every shared camera, and the close-ups of the shade on the grass, were taken on this commit and
looked at. The horizon pictures were taken on `2f859af`; the two commits after it do not touch what they show.

## Left open

- `clouds()` in `campus-detail.js` is an export nothing calls.
- T's far trees against H's tree line: a small step in tone, described above.
- From the farthest zoom the land is a disc rimmed by the ridges. H's note has it.
- Frame time in milliseconds was not measured, only calls and triangles.
- What each package's own note lists as left open still stands.
