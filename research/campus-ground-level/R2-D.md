# Campus second round, package D: walls, equipment, fence, sign, tier 2 trees

12/23/2026. Branch `vf/c2-build`, cut from `vf/campus` at `43b2d11`. Nothing pushed, merged or deployed.

## What was built

**Wear on the yard equipment, tanks, small buildings and concrete** (`src/scenes/campus-wear.js`, new). A shader
finish on the materials that are there. No shape, size or position changed, and no mesh, texture or draw call was added.
It adds: a small step of tone from unit to unit, slow blotches, a soil band at the foot, rain runs that are strongest
under the top edge, dust on faces that look up, paint worn thin on rounded corners, and on the two water tanks the
rings of plates they are welded from. Full within 70 m of the camera, gone at 300 m, off at render tier 3 and below,
and never put on a phone's materials.

**More of the halls' own finish near the camera** (`src/scenes/panel-finish.js`). The panels, joints and streaks were
already there but set for the view from the air. Within the same 70 to 300 m they now step further in tone, the
joints are wider, runs show under the roof edge and under some joints, and soil shows at the foot. The concrete
plinth was one blank sheet: it now has a joint every 3 m, a tone for each piece, a mottled face and runs from its top.

**Chain-link on the fence** (`src/scenes/campus-fence.js`, new). One flat panel of two triangles on each span; the
shader draws the woven wire. A wire thinner than a pixel is drawn by the share of the pixel it covers, so it does not
crawl and does not close into a wall. The mesh thins out from 230 m and is gone at 480 m.

**The far fence no longer breaks into dashes.** The two rails are 4 to 6 cm bars, thinner than a pixel past about
60 m. From there the panel draws the rails too, softly, and the bars themselves are left out.

**The entrance sign.** It was not mirrored from behind. Its front was printed upside down, which reads the same way
at a glance. The site's geometry pass swapped the face for a Blender plane whose picture runs the other way up. The
face is now marked as print, so that pass leaves it alone. It is one-sided and the back of the blade is blank.

**Tier 2 trees** (`campus-landscape.js`). Tier 2 draws the middle tree near the camera and the far tree beyond, in
place of the catalog's ball trees. Tier 3 and phones are as they were.

## Edits to shared files

`src/scenes/campus.js` only; `stage.js` was not touched.

- Two import lines, after the paving import.
- The wear switch is made just before `architectureMaterials`, and passed to it.
- The `fence` function: the panel and the rails' own material (4 lines).
- The wear is passed to `addBlenderCampusExpansion` and `addBlenderCampusArchitecture`.
- `wear.builders(...)` just before `scene.add(palette(S)...)`; `fencing.placed(...)` round the `palette(N)` line after it.
- `wear.units(scene)` just before `finalizeSiteGeometry(scene)`.
- `built.setRenderTier`: tells the wear and the fence too.

If another package adds equipment, it gets the wear by a line in `WEAR_UNITS` (by catalog name).
`campus-architecture.js` and `campus-blender-architecture.js` have a few lines each to pass the wear on.

## Counts

Draw calls / triangles a frame, GB300. Base is `43b2d11`.

| View | Desktop | Base | Tier 2 | Base tier 2 |
|---|---|---|---|---|
| opening | 290 / 12,483,616 | 288 / 12,484,476 | 214 / 7,969,683 | 245 / 9,957,457 |
| meadow | 139 / 5,251,763 | 137 / 5,251,743 | 137 / 5,003,093 | 159 / 6,697,287 |
| gate | 176 / 7,382,721 | 174 / 7,382,701 | 167 / 7,000,241 | 198 / 8,900,301 |
| trees | 158 / 7,539,471 | 156 / 7,539,451 | 150 / 7,022,723 | 181 / 8,922,783 |
| helicopter, 60 m | 271 / 12,124,974 | 269 / 12,125,834 | 194 / 7,455,175 | 225 / 9,354,609 |
| fence | 176 / 5,390,007 | 174 / 5,389,987 | 166 / 5,014,325 | 197 / 6,915,637 |
| generators | 136 / 5,251,925 | 134 / 5,251,905 | 134 / 5,003,255 | 156 / 6,699,447 |
| hall wall | 148 / 7,290,741 | 146 / 7,290,721 | 146 / 7,042,071 | 177 / 8,930,067 |

The fence costs 2 draw calls and 20 triangles. Phones: every row is the same as the base's.

## GPU time

Milliseconds a frame, the two servers taking turns at the same camera. The PC was shared and its GPU was near 99
percent busy, so in most views the spread is larger than the difference.

| View | Base, median (range) | This branch, median (range) | Difference per round, median (range) |
|---|---|---|---|
| opening, run 1 | 3.86 (3.32 to 4.23) | 3.88 (1.61 to 4.28) | -0.05 (-1.71 to 0.50) |
| opening, run 2 | 2.42 (1.60 to 3.73) | 2.73 (1.58 to 3.82) | 0.09 (-2.06 to 2.19) |
| gate | 1.50 (1.16 to 3.28) | 2.09 (1.21 to 3.31) | 0.10 (-1.19 to 1.60) |
| generators | 0.89 (0.88 to 0.93) | 0.91 (0.91 to 3.06) | 0.02 (-0.02 to 0.03) |
| hall wall | 1.99 (1.26 to 3.42) | 1.94 (1.31 to 3.48) | 0.05 (-1.14 to 1.50) |
| fence | 1.02 (1.01 to 2.41) | 1.05 (1.03 to 2.24) | 0.02 (-0.78 to 0.49) |
| water tanks | 1.40 (1.33 to 1.44) | 1.72 (1.34 to 1.73) | 0.32 (-0.10 to 0.40), 4 rounds only |

**The timing caught a real fault.** The first version cost 1.05 ms more at the opening view, where it draws nothing.
One value was passed to the pixels as `flat`. On Windows the browser's driver layer then most likely runs an extra
stage over every triangle. Each unit's seed is now worked out per vertex and one value is passed in place of three;
the extra millisecond went away. Do not use `flat` in a shader on this site.

The governor, left to choose, holds tier 0 at 60 frames a second on the campus.

## The opening view

Labels have not moved (0 px, all 14). Twelve patches measured with reduced motion: hall roof, hall wall, generators,
tanks, ridge, road, meadow and sky are within 0.7 percent a channel; the lawn is within 1.9. Seven of 160 grid squares move more than
3 percent, all on the power flows, which stand at another moment.

Flicker while the camera slides 3 cm a step: the two fence views with a far fence went down (30 m up: from 1.33 to
1.23), the others are within 4 percent of the base, except the water tanks (3.76 to 4.07) from their new plate seams.

## Checks

Typecheck passes. Vitest: 86 files, 2,048 tests, all pass (10 new in `campus-wear.test.ts` and
`campus-blender.test.ts`, the tier rule in `campus-trees.test.ts` rewritten for the new decision). Flows: 610 flows, 15
scenarios, 0 defects. Coplanar: the one overlap at height 0 the base also prints. Pins: 213 states, 0 failures. No page error, console error, bad number or
unconverted mesh on GB300, H100, GB200, Rubin, 1,000 MW, 5,000 MW, Colossus 2, a phone on GB300 and 5,000 MW, reduced
motion, tier 2 and tier 3.

## Tried and dropped

- Soil in a warm brown: under the lamps it read as scorch marks on the walls. It is greyer and more even now.
- The plinth's mottling from the weather picture's fine channel: it showed square blobs. It uses the grain picture.
- The mesh drawn as two passes, one a side: it cost a draw for nothing on a flat sheet.

## Left open

- At tier 2, within a few meters of a tree, the leaves are large (2.25 times the near tree's). It is the same tree and
  far better than the ball, but up close it looks coarse.
- Fence posts are still bars and thin out past about 250 m.
- The soft focus from the air skips the fence rails, and so does the flow check. The posts are still seen by both.
- A phone's fence keeps the dashes it had.
- The fuel tanks show stepped shading along their underside. That is the model, and the base shows it too.
- The halls' pale cladding is still fairly clean at normal size.

## The check (12/23/2026, a second pair of eyes)

### What was found and changed

- **The operations building was the weakest thing in the package.** Its curtain wall was the same dead dark sheet as on
  the base. Near the camera the glass now reflects the dusk sky: the sky's own colours, a dark line of trees on the
  horizon and dark ground below, worked out in the shader (three small lookups in a picture the site already loads,
  no mirror pass). Panes are 1.5 m wide, two to a floor, in line with the mullions, with a 2 cm joint; each sits a hair
  out of true, so the sky steps from pane to pane. The gatehouse's windows take the same. No light was added inside
  either building (the Blender file records that as the owner's call). It fades like the rest of the wear, 70 to 300 m,
  and is off at tier 3 and on a phone. The numbers are `WEAR_GLASS` and the `GATEHOUSE` line in `campus-wear.js`; the
  sky's three colours are copied there from `campus.js`, so change both together.
- **The soil line still read as scorch marks in places** (the small building by the tanks, the hall plinth). It is
  lighter and more even now. The runs on the unit substations were a little like wood grain and are weaker.
- **One test proved nothing.** The "shader hooks moved" check was called with the wrong arguments and threw for that
  reason. It now removes each hook in turn and looks for the message.

### Tried and dropped

- Panes tilted by up to 0.014: from 150 m the reflected tree line broke into a chequerboard. It is 0.0055.
- A finely jagged tree line: it read as a city skyline, and turned to spikes round the building's corner. It is
  smooth now, and level on the corner.

### Measured again

GPU milliseconds a frame against the base, taking turns, with the PC quiet (GPU under 10 percent before and after).
This replaces the table above.

| View | Base | This branch | Difference per round, median (range) |
|---|---|---|---|
| opening | 1.58 | 1.58 | 0.00 (0.00 to 0.01), 8 rounds |
| gate | 1.16 | 1.19 | 0.03 (0.03 to 0.04) |
| operations building | 1.20 | 1.26 | 0.06 (0.05 to 0.10), 9 rounds |
| hall wall | 1.25 | 1.31 | 0.06 (0.05 to 0.11) |
| water tanks | 1.00 | 1.10 | 0.10 (0.09 to 0.10) |

The generators, the fence and the 60 m view were timed after other work came back on the GPU, so their spread (over
1 ms) is larger than any difference (medians 0.03, 0.10 and 0.26).

Counts: the same as the table above, tier 0, tier 2 and phone. Opening view: no label moved, twelve patches within 0.2
percent a channel but the lawn (1.9), 4 of 160 grid squares over 3 percent, all on the power flows. Flicker in a 3 cm
slide at the operations building: 4.34 to 4.54.

Gates: typecheck; vitest 86 files, 2,049 tests; flows 610, 0 defects; coplanar the one group the base prints; pins 213
states, 0 failures; the governor holds tier 0 at 60. In one page: tiers 0 to 3 and back, leaving the campus and coming
back, H100, Rubin, 5,000 MW, 1,000 MW and GB300 in turn. No errors, the same two compile warnings the base prints, and
the count of geometries stays 2 over the base's, so nothing piles up. After those gates only three numbers changed (the
panes' tilt and bow); typecheck and the campus tests were run again.

### Seen and left

- The reflection does not know what stands in front of the glass: a wall that faces a hall still shows sky and trees.
- From 12 m up most of the glass reflects the ground and is a dark green, as real glass would.
- The gate leaves beside the road carry no mesh; only the fence's own spans do.
- The sign's face was upside down on the base (checked from the front). It is upright on this branch, on phones too.
