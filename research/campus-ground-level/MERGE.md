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

## After the four reviews (12/23/2026)

Four reviewers looked at the merged branch: one from eye level, one from the air and the part views, one at the code,
one at the cost. Each finding was checked again before anything was changed. This section says what changed, corrects
three things this note said above, and lists what is still open.

### What changed

**The stencil cost 68 ms a frame** (`442541f`). The line in `stage.js` that gave the campus a stencil also made the
browser copy that stencil out of the multisampled picture every frame. On this PC the opening view took 71.9 ms of
GPU time a frame against 4.0 before the merge, and the eye-level views 12 to 15 ms against 1.0 to 1.5. The stencil
is still kept, it is just no longer copied out: nothing reads it after the picture is done. `levelStencil` in
`render-quality.js` holds the choice and has a test.

**Empty tree meshes were still prepared** (`394af08`). 138 of the 432 objects the opening view prepared were tree
meshes with no trees in them at that distance. A mesh with no trees is hidden now. Prepared and drawn match in every
view, on a desktop and on a phone.

**A shader patch that no longer fits says so** (`394af08`). The tree shader throws "shader hooks moved" if three's
shader changes under it, as the ground's does. The shade on the ground draws nothing at all if its patch no longer
fits, instead of drawing hard-edged black shapes.

**The meadow from a low view** (`7c9fa7c`). The blades stopped in a line about 24 m out and the ground beyond it
streaked like water. A third, sparse square of broad blades now runs out to 64 m and fades into the ground's colour.
The clumps and tufts painted on the ground fade where the view is within a few degrees of the ground. The blades
sway in the wind, and stand still with reduced motion. 248,000 triangles at most, inside the 250,000 allowed.

**Roads and gravel** (`2a301bb`). From eye level the asphalt was one flat tone. On a desktop it has stones, worn
patches and a lighter tone near the ground, all fading out with height and distance so the view from the air keeps
its colour. A phone keeps the grain it had.

**Lamp pools near the ground** (`01e85aa`). A pool was a warm glow added on top, so lit grass and lit asphalt both
turned the same sand colour. Below 70 m on a desktop the pool now brightens the ground's own colour: lit grass stays
green and lit asphalt stays asphalt. From the air the pools are what they were.

**Car park** (`32b7c19`, `b575145`). The parked cars were boxes. On a desktop they are the catalog's car, in eight
quiet paint colours, about three in ten backed in. The stall lines were 6 cm tall planks; they are 2 cm of paint, laid
3 cm over the paving like the road markings. A phone keeps the box cars.

**Lawns** (`b52ab91`). From eye level a lawn was a smooth sheet. The same blades that grow on the meadow now stand
on the lawns and mounds too, 5 cm or shorter, in the lawn's green with its mowing stripes. They read a small map of
how high the lawns stand (`lawnHeights`, at most 1,024 texels a side, right to within 3 cm). No draw call and no
triangle was added for this.

**Small things** (`ac6be31`, `1c57eec`). The ground's and the paving's tiles are worked out while the files
download, not inside the build or at the first frame. The Soft focus button's tooltip reads as it did before the
merge ("Gentle depth of field; labels stay crisp."); the fuller sentence stays in the screen reader's note. A test
that did not pass the typecheck was typed.

### Corrections to this note

**Sky and ridges.** "Opening view" above says the frame is within 1 percent. That is true of the halls and the
ground, not of the sky and ridges, which H changed on purpose and which are much brighter. Measured on the opening
view, in sRGB bytes: the top of the sky went from 95, 90, 119 to 110, 97, 121; the low sky from 160, 133, 131 to
149, 125, 133; the ridge band from 24, 31, 48 to 55, 56, 78. The ridges are 1.6 to 2.4 times brighter than before.
That is the accepted look, but it is a large change and the owner should see it.

**What `meadow.renderOrder = -1` shows.** Before the merge the meadow was sorted with the other see-through things.
From the west and north it was drawn after some of them and hid them where they crossed the grass: the wide soft
band under a power flow, some of the flow's beads, and the heat-reuse skid on the heat layer. Now the meadow is
always drawn first, so those show from every side. Nothing new is drawn, but a visitor sees bands and beads over the
grass that sometimes were not there before. No code was changed for this. A test now pins the order. Pairs are in
the final pictures folder: `x-air1-order-sheet.png`, `x-air1-heat-reuse.png`, `x-air1-ehouse-lines.png`,
`x-air1-ehouse-time.png`. The owner should say whether this is wanted.

**Frame time.** "Left open" above says frame time was not measured. It is now, below.

### Counts and frame time after the changes

Draw calls / triangles a frame, `count-campus.mjs`, GB300, on `b575145`. Before is `3a4654f`.

| View | Desktop | Before | Phone | Before |
|---|---|---|---|---|
| opening | 288 / 12,484,476 | 338 / 15,310,218 | 173 / 4,444,606 | 170 / 4,462,020 |
| meadow | 137 / 5,251,743 | 202 / 9,308,220 | 92 / 1,478,408 | 89 / 1,495,822 |
| gate | 174 / 7,382,701 | 274 / 13,411,340 | 122 / 3,381,434 | 119 / 3,398,848 |
| trees | 156 / 7,539,451 | 243 / 13,758,632 | 113 / 3,714,412 | 110 / 3,731,826 |
| helicopter, 60 m | 269 / 12,125,834 | 305 / 14,317,418 | 124 / 3,574,132 | 121 / 3,591,546 |
| car park | 165 / 7,631,893 | 261 / 13,824,424 | 121 / 3,727,968 | 118 / 3,745,382 |

Every row is inside the budget. The desktop opening view is 50 calls and 2.8 million triangles under the baseline.
It is 452,000 triangles over the merged count above, because the catalog cars are drawn in three passes. The phone
is unchanged from the merge: 3 calls more, about 17,000 triangles fewer.

GPU milliseconds a frame on this PC (an RTX 5090, shared with other work, so each number moves by a millisecond or
two between runs). Every view held 60 frames a second.

| View | Merged, before the fix | Now, quiet | Now, same hour as baseline | Baseline, same hour |
|---|---|---|---|---|
| opening | 71.9 | 1.8 | 3.7 | 4.2 |
| meadow | 13.1 | 0.9 | 0.9 | 2.6 |
| gate | 12.4 | 1.1 | 1.2 | 3.2 |
| trees | 12.8 | 1.2 | 1.2 | 2.7 |
| car park | 12.0 | 1.1 | 2.4 | 3.2 |
| helicopter, 60 m | 15.4 | 1.5 | 3.3 | 3.6 |

"Now, quiet" was taken after the two cost fixes and before the look changes; the last two columns were taken one
after the other on the final code. A phone at tier 3 takes 0.2 to 0.6 ms. The governor, left to choose, holds the
best tier at 60 frames a second.

### Checks after the changes

All on `b575145`, against the branch's own dev server.

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx vitest run` | pass: 85 files, 2,035 tests |
| `tools/flows.mjs` (campus, GPU) | pass: 610 flows, 15 scenarios, 0 defects, no page errors |
| `tools/coplanar.mjs` (campus, GB300) | pass: the one overlap group at height 0 that `3a4654f` also prints |
| `tools/pin-collisions.mjs desktop` | pass: 213 states, 0 failures |
| `tools/views.mjs desktop all` | exits 1, as `3a4654f` does: 8 stops, all on levels 2 and 4, the same eight |
| `tools/govern.mjs watch 1 power` | holds tier 0 at 60 frames a second, no page errors |

Loaded with no page error and no console error, and no bad number in any mesh: GB300, H100, GB200, Rubin,
1,000 MW, 5,000 MW, the Colossus 2 site, a phone on GB300 and on 5,000 MW, reduced motion, and tiers 2 and 3 on a
desktop. The same two shader compile warnings show on a first load as before.

The opening view against the merged picture: the whole frame is within 0.2 percent, and 6 of 160 patches move more
than 3 percent, which is what two pictures of the same build differ by (the flows and the trees move).

Every shared camera was retaken on this commit and looked at, with a picture for each change.

### Still open

- **Tier 2 trees.** A desktop at tier 2 draws today's catalog trees, which cost more triangles than the new trees at
  tier 0 and change shape at the step from tier 1 to tier 2. The plan says tiers 2 and up keep today's trees.
  Changing that needs the director's yes. Measured at tier 2 on the final code: the opening view is 2 calls under
  and 75,000 triangles over the baseline's tier 2 (150,000 are allowed), and every eye-level view is 31,000 to
  182,000 triangles under it. GPU time at tier 2 is 0.8 to 3.6 ms a frame against 0.8 to 2.9 on the baseline.
- **The meadow's draw order**, described above: needs the owner's yes or no.
- **Lamp pools from the air** are a glow added on top, as before. Making them light the ground's colour there too
  would dim the road pools in the opening view.
- **Fence.** The fence is posts and rails with no mesh panels. It is a labelled part, so it was left alone.
- **Meadow blades are 8.5 cm tall at most.** Taller grass needs a map of everything paved, so no blade stands in a
  road. Not started.
- **Cars and trucks cast no painted shadow** on the ground. Overlapping painted shadows darken twice.
- **Far trees** are pale from the farthest zoom, trunks have eight sides, and the ridges are smooth.
- **The near tree file** is one download of 679 KB more than before. Splitting it needs a Blender rebuild.
- **The entrance sign** reads mirrored from behind in the fiber part view. `3a4654f` does the same.
- Frame time on a real phone and on a weak laptop cannot be measured on this PC.
