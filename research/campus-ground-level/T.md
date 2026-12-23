# Campus ground level, package T: trees

12/22/2026. Branch `vf/campus-trees`, cut from `3a4654f`. Nothing was pushed, merged or deployed.

## What was built

The campus trees are now one system that picks each tree's level of detail by its distance from the camera, where
before it was fixed by distance from the middle of the compound.

| Level | Camera distance | What is drawn | Triangles a tree |
|---|---|---|---|
| near | to 120 m | trunk with a root flare, main limbs, branches, twigs, and 1,500 to 2,000 leaf cards | 6,590 / 6,610 / 6,686 |
| middle | 120 m to 1.6 km | the same trunk and main limbs, every sixth card, 2.25 times larger | 778 / 694 / 810 |
| far | beyond 1.6 km | a trunk, a crown core and a ring of five or six lobes in several greens | 152 / 152 / 172 |

(The three numbers are the three species, A, B and C.) A tree changes level only after the camera has passed the
boundary by 8 percent, so a tree on a boundary does not flicker. The trees are sorted again when the camera has moved
6 m.

**The generator was ported, not the GLB files copied.** `tools/blender/build-campus-trees.py` grows the three species
the same way the Unreal build's `Tools/blender_hd/trees.py` does (trunk, main limbs, branches, twigs, the same species
numbers and seeds), then makes all three levels from that one skeleton and one cloud of leaf sprays. No file from the
Unreal repo is read at build time, and nothing was downloaded. Run:

```
blender -b --factory-startup -P tools/blender/build-campus-trees.py
node tools/compress-models.mjs public/models/campus-trees-near.glb public/models/campus-trees-far.glb
```

The two GLB files come out byte for byte the same on a second run.

Files:

- `tools/blender/build-campus-trees.py`, `tools/blender/campus-trees.blend`: the generator and its scene.
- `public/models/campus-trees-near.glb` (667,244 bytes after the check): the near and middle trees. A phone never downloads it.
- `public/models/campus-trees-far.glb` (11,956 bytes after the check): the far trees. Every device loads it.
- `src/scenes/campus-blender-trees.js`: the loader, after the catalog loader's pattern. It keeps normals, UVs and vertex
  colors (the kit's builder path strips them) and marks each geometry `userData.blender`, so `finalizeSiteGeometry`
  counts the trees as authored. Coverage stays at zero unconverted meshes.
- `src/scenes/campus-tree-atlas.js`: the leaf picture, drawn in code with no image file: four sprays of leaves and a
  strip for the bark, 512 pixels square.
- `src/scenes/campus-landscape.js`: `campusTrees(scene, quality)` replaces `campusWoodland` and `campusFarTrees`.
  `campusMeadow` and `campusContactShade` are not touched.
- `src/scenes/campus-architecture.js`: the 67 garden trees join the same system (one line).
- `src/scenes/campus.js`: the preload takes the device's quality, the woodland and far trees join the system, and the
  campus's `setRenderTier` passes the tier on to the trees.
- `src/scenes/campus-trees.test.ts` (new, 10 tests) and two names added to `src/scenes/campus-blender.test.ts`.

How the leafy tree is shaded. Leaf color is in the vertex colors: the catalog's three foliage greens, one mix a clump,
a small shift a card, darker where other foliage stands between a card and the sky. Each tree also takes its own
shade from where it stands. The cards are cut out by alpha test, with alpha to coverage on the multisampled tiers, and
the alpha is raised as a card shrinks on screen so distant crowns do not thin out. A card's shading normal points out
of its clump and out of the crown, so a clump lights as a rounded mass. A leaf seen from behind is drawn dimmer and
greener. The wind from the old woodland is kept (the whole tree leans above 2.5 m), a small stir of each leaf card is
added, and both stop under reduced motion. Trees within 600 m of the compound's center cast shadows at every level, as
before; the far clusters and the belt do not, as before.

**Render tiers 2 and up, and phones, keep the trees they had.** They draw the catalog's ball-crowned tree in the
compound and the far tree outside it, wherever the camera is. The one change there is the far tree's shape: lobes in
place of one ball on a pole. The leafy levels are drawn on render tiers 0 and 1 only.

## Where this differs from the plan

1. The plan's middle level was "today's catalog tree". The middle level here is a cut-down version of the new tree
   instead. A ball-crowned tree has a different outline, so a tree would change shape as the camera crossed 120 m. The
   cut-down tree also costs 694 to 810 triangles against the catalog tree's 3,704. The catalog tree is still what
   tiers 2 and up and phones draw.
2. The far tree starts at 1.6 km, not just past the middle distance. With lobes from 420 m the opening view looked
   worse than before (clusters of balloons); with the middle tree to 1.6 km it looks the same or better.
3. Two GLB files, not one, so a phone downloads 12 KB and not 680 KB.

## Numbers

Triangles and draw calls a frame, all passes, from `count-campus.mjs` (desktop is tier 0 at 1920 x 1080, phone is
tier 3 at 430 x 860; `gb300`; before is `3a4654f`).

| View | Calls before | Calls after | Triangles before | Triangles after | Change |
|---|---|---|---|---|---|
| desktop opening | 338 | 292 | 15,310,218 | 11,995,504 | -3,314,714 |
| desktop meadow | 202 | 174 | 9,308,220 | 6,580,666 | -2,727,554 |
| desktop gate | 274 | 238 | 13,411,340 | 10,469,426 | -2,941,914 |
| desktop trees | 243 | 203 | 13,758,632 | 10,967,462 | -2,791,170 |
| desktop heli | 305 | 275 | 14,317,418 | 11,743,164 | -2,574,254 |
| desktop carpark | 261 | 226 | 13,824,424 | 10,927,430 | -2,896,994 |
| phone opening | 170 | 171 | 4,462,020 | 4,437,620 | -24,400 |
| phone meadow | 89 | 90 | 1,495,822 | 1,471,422 | -24,400 |
| phone gate | 119 | 120 | 3,398,848 | 3,374,448 | -24,400 |
| phone trees | 110 | 111 | 3,731,826 | 3,707,426 | -24,400 |
| phone heli | 121 | 122 | 3,591,546 | 3,567,146 | -24,400 |
| phone carpark | 118 | 119 | 3,745,382 | 3,720,982 | -24,400 |

By pass at the desktop opening view: shadow 71 calls and 4,329k triangles before, 53 and 3,178k after; main view 161
and 5,554k before, 147 and 4,472k after; the soft focus depth pass 90 and 5,428k before, 76 and 4,346k after.

The budget was up to 450,000 more triangles near the ground and 150,000 more at the opening view. Every desktop view
went down by 2.5 to 3.3 million instead, because 900 to 1,080 trees that were 3,704-triangle catalog trees are now
700 to 800-triangle middle trees, and they are drawn in three passes. The phone draws 24,400 fewer triangles (the far
tree is lighter than the ball on a pole was after the site's conversion) and one more draw call (three far species in
place of a trunk and a ball).

Trees by level, desktop: opening view 0 near, 912 middle, 232 far; at the `trees` camera 32 near, 1,007 middle, 105
far.

Frame time was not measured. The counts are lower, but leaf cards are drawn with alpha test and overlap one another,
which costs fill when a near tree covers much of the screen.

## Gates

- `npm run typecheck`: passed.
- `npx vitest run`: 80 files, 1,951 tests, all passed in the final run. In an earlier full run
  `src/scenes/campus-blender.test.ts` timed out in its 20 s setup hook under load and passed when run alone.
- `ONLY_SCENE=1 node tools/flows.mjs`: 15 scenarios, 610 flows, 0 defects, no page errors.
- `ONLY_SCENE=1 ACCEL=gb300 node tools/coplanar.mjs`: prints one overlap group, a 165 m2 patch at y = 0 between a
  planted bed (`#304e43`) and the "Campus concept architecture" mesh at x 154, z 167. Neither is a tree mesh and
  neither was changed here. I did not run this gate on `3a4654f` to confirm it prints the same line there.
- `node tools/pin-collisions.mjs desktop`: 213 states, 0 failures.
- `node tools/views.mjs desktop all`: exits 1. Every stop that is not clear is on the hall (level 2) or the tray
  (level 4): gb200-ac-warm #92, gb300-dc-liquid #98, h100-air-1gw #54, #71 and #107, rubin-dc-warm-10mw #102,
  gb200-5gw #95, colossus2 #93 in both of my runs, and rubin-dc-warm-10mw #94 in the second run only. The first
  eight are the failures of package H's run of this gate on `3a4654f` (the shared scratch folder's
  `work-H/base-views.txt`), and #94 is in package B's run on `3a4654f` (`B-work/gates-before/views.txt`), so that
  one comes and goes on the starting commit too. No campus stop fails. No page errors.
- No page or console error at any shared camera, nor with `?accel=h100`, `gb200`, `gb300` or `rubin`, `?mw=1000`,
  `?mw=5000`, `?site=colossus2&stage=3` (battery yard, closed loop), `?cooling=air`, `?cooling=warm`,
  `?accel=h100&cooling=air&power=dc800`, `?module=native` (no authored files: the trees fall back to the builder's
  clump tree and the ball on a pole), render tiers 1 and 2 forced, the phone, and the data and heat layers.

## What I saw

All eye-level pictures were taken with soft focus off (through the page's own Soft focus button), because another
package is removing it near the ground. The opening pictures are as the page opens.

- Near the ground the trees now have trunks that flare at the root, limbs that fork, and leafy crowns with gaps and
  an uneven outline, in several greens, with soft shadows under them. At 5 m the leaves read as leaves.
- The change of level at 120 m is hard to find in a same-camera pair at twice the size
  (`x-pair-level-120m-middle-left-near-right.png`).
- The opening view is close to the before picture: the foreground cluster is leafier and a little darker, the belt
  about as dense.
- On tier 2 and on the phone the compound's trees are the catalog trees, as before.

What still looks wrong or is not finished:

- **Bark is plain.** The trunks and limbs are smooth, with color streaks only. There is no bark texture. Close up
  this is the weakest part.
- **The change at 1.6 km can be seen in a crop at twice the size** (`x-pair-level-1600m-middle-left-far-right.png`):
  the far tree is a little thinner (about 6 percent fewer tree pixels in the measured band) and reads slightly
  lighter. I could not see it at normal size, and trees cross the boundary one at a time, but a careful eye flying
  out may notice it.
- **Shade sides are a strong blue green** at dusk. That is the scene's sky light on the leaf greens, the same as on
  the catalog trees, but there is more shade side to see on a leafy crown.
- **Shadows of leaf cards are cast as whole cards**, with no leaf cutout. At a third of a metre a shadow texel the
  difference is small; the shadow of a near tree is a soft blob rather than dappled.
- **Tier 2's foreground cluster at the opening view is far trees**, as it was (they were ball trees on poles). The
  lobed tree reads better than the ball, but it is still pale against the leafy trees of tiers 0 and 1.
- **A drop from tier 1 to tier 2 swaps every compound tree** from the leafy tree to the catalog tree in one frame.
  I did not find a way to avoid that without drawing the leafy trees on tier 2.
- The trees are taller than the generator's first settings: 9.9 to 13 m at scale 1, and the site plants woodland
  trees at up to 2.5 times that. The catalog trees were planted with the same scales; I did not compare heights
  tree by tree.
- Frame time was not measured (above).
- I did not test on a real phone or a real low-end GPU; "phone" here is a phone-sized emulated page.

## Tried and dropped

- Far lobes from 420 m: the opening view's clusters read as balloons on sticks. Moved to 1.6 km.
- The catalog tree as the middle level (the plan's wording): its outline differs from the leafy tree's. Replaced by
  the cut-down tree.
- On tiers 2 and up, drawing the catalog tree for any tree within 420 m of the camera: at the opening view that put
  126 more catalog trees (about 467,000 triangles) on the tiers that are already struggling. Removed; those tiers
  now ignore the camera, as before.
- One mesh for the gardens and the woodland together: on a phone the meadow view drew 224,000 more triangles,
  because the gardens could no longer be culled on their own. Each planting has its own meshes again.
- The first trunks leaned up to 27 degrees and looked as if they were falling. They now lean 5 to 12 degrees.
- 2,850 cards a tree (8,700 triangles) with strong darkening inside the crown: culled the buried sprays and eased
  the darkening.

## For whoever merges

- `src/app/stage.js` line 64 is outside this package's files: `assetLoaders.set(1, options => campus.preload(options))`
  (it was `() => campus.preload()`), so the campus preload knows a phone from a desktop. One line.
- `campus.js` builds the trees with `campusTrees(scene, quality)...build()` and wraps `built.setRenderTier` just
  before `return built`. If another package also sets `built.setRenderTier` there, both must be kept.
- The tree system chains `scene.onBeforeRender` to follow the camera. A later plain assignment to
  `scene.onBeforeRender` on the campus scene would cut the trees off from the camera (they would all stay far).
- The tree meshes are never hidden with `.visible`; an empty level has `count` 0 and issues no draw call.

## Check and repair, 12/22 to 12/23/2026

A second pass by a checker who did not build the package. It took its own pictures at every shared camera and at
cameras the builder did not use, ran the gates again, and made three repairs. Nothing was pushed, merged or deployed.

### What the check changed

1. **The middle tree was darker and smaller than the near tree, so a tree popped at 120 m.** Measured from one
   camera on seven trees, the middle tree was 6 to 16 percent darker on its sunlit side and its crown 0.86 to 0.96
   of the near tree's size. The note above called this change "hard to find"; in a same-camera pair it was plain.
   The cause was in the generator: a middle card took the mean tone of every card round it, buried ones included,
   while the near tree mostly shows its open cards; and the cards were drawn 38 percent of the way in to their clump.
   They now take the 70th percentile of that tone (`L1_SHADE`), stand 20 percent in (`L1_IN`), and take their shading
   normals as the near tree's card at that place does. After: near over middle 0.99 to 1.00 in brightness on average
   (0.98 to 1.09 tree by tree on the lit side), 0.93 to 1.07 in crown area. Commit `effd6c0`.
2. **That left the far tree darker and thinner than the middle tree at 1.6 km** (middle over far 1.05 in brightness,
   far over middle 0.86 in area, five views with the boundary moved close on the page). The far tree's lobes now
   reach 10 percent farther and are 5 percent lighter (`L2_REACH`, `L2_TONE`): 1.006 and 0.94. Same commit. The far
   tree is also what tiers 2 and up and phones draw outside the compound, so it is this much lighter and wider there
   too. Triangle counts did not change at any level, and the GLB files are still the same bytes on a second run.
3. **Bark.** The trunks and limbs were smooth columns in one color, the weakest part close up and worst on the trees
   planted at 2.5 times size. The leafy material now draws bark in its shader, with no image and no new file:
   furrows that run up the trunk, finer cracks between them, on plates of uneven tone. It is laid out in meters on
   the ground, so a larger tree has more furrows, not wider ones. It fades out before a furrow is finer than a pixel
   and its mean is 1, so a distant trunk keeps the color it had. It does not move by itself, so reduced motion sees
   the same trunk. The far tree and the phone's trees have no bark pattern. Commit `5144878`.

Two tests were added to `src/scenes/campus-trees.test.ts` (12 now): the three levels are toned alike, and the leafy
levels carry the bark with or without the wind. No existing test was changed.

### What the check confirmed

- The coplanar gate's one overlap group (165 m2 at y = 0, x 154, z 167, a planted bed against the "Campus concept
  architecture" mesh) prints the same line on `3a4654f`. It is not this package's.
- The two GLB files are byte for byte the same on a second run of the generator. `campus-trees.blend` is not: it
  changes on every run.
- Tone at every shared camera is within 1 percent of its before picture (mean of the whole frame, soft focus on in
  both). The two exceptions are moving things, not trees: a truck passing in the meadow view (3 percent) and the
  power flow along the pad edge (2 percent). Tree pixels are 3 to 4 percent lighter than before at the opening
  view. No blown whites and no new black areas.
- Equipment, flows, pins, labels and cards are unchanged: the part views use the same cameras, and the flows, pin
  and views gates give the results they give on `3a4654f`.
- A phone downloads only `campus-trees-far.glb` and draws only catalog and far trees. Reduced motion stops the wind.
- Every campus tried builds with no page or console error and no unconverted mesh: `h100`, `gb200`, `gb300`,
  `rubin`, 1 GW, 5 GW, `site=colossus2&stage=3`, air and warm-water cooling, `h100` with air and 800 V DC,
  `module=native`, three phone cases, reduced motion, and tiers 1, 2 and 3 forced.
- Counts after the repairs are the builder's, to the triangle (the table above).
- Frame time, which the builder did not measure: median milliseconds a frame with vsync off, tier 0, 1920 x 1080,
  on this PC, before and after the package (two runs each, taken before the repairs): opening 6.9 and 6.2 against
  6.9 and 6.6; `trees` 4.2 and 3.3 against 3.3 and 3.7; west woodland 2.5 and 2.0 against 2.5 and 3.0; north
  woodland 2.1 and 1.6 against 3.3 and 2.8; inside a crown 3.2 and 2.9 against 4.4 and 3.2. About a millisecond more
  where leaves fill the frame, inside the noise elsewhere. The bark was not timed separately.
- Shimmer: with the camera moved by less than a pixel at the 60 m view, the tree belt's mean frame difference is 0.95
  to 1.02 levels against 0.67 to 0.71 before. At eye level, moving the camera a centimeter at a time, the band that
  holds the trees changes 2.4 levels a frame against 1.6 before, and 1.4 against 0.8 among the trunks with the bark
  on. That is the price of leaves in place of smooth balls: about one and a half times the frame-to-frame change. I
  saw no crawl or sparkle in a small orbit, and no moire on a trunk at any distance.

### What is still not right

- **The farthest trees at the opening view** (beyond about 1.5 km, under soft focus) are small pale irregular
  smudges with no visible trunk, where the before picture had compact balls on poles. It is the crown's shape at a
  few pixels, not the far level: the picture is the same with middle trees there.
- **One tree in seven read 10 to 17 percent lighter as the middle tree on its shaded side** (seen from the north).
  It is dark either way, about four levels out of 255.
- **Close to the trunk the 8-sided tube shows its corners** where a limb leaves it, and the bark at half a meter is
  soft veins rather than rough plates.
- **Leaves are large on the trees planted at up to 2.5 times size**, and from inside a crown the leaf picture's
  edges are stair-stepped and some cards are seen edge on.
- Trees more than 600 m from the compound's center cast no shadow, as before, so the outer woodland has none under
  it at eye level.
- Tier 2 and the phone still draw the catalog tree in the compound, and the lobed far tree up close outside it.
- The items in "What I saw" about leaf shadows, the blue-green shade sides and the tier 1 to tier 2 swap still stand.
  The two about plain bark and the 1.6 km change are answered above.

### Gates after the repairs

Run on the branch head with the repairs in (`5144878`), against the package's own server.

- `npm run typecheck`: passed.
- `npx vitest run`: 80 files, 1,953 tests, all passed.
- Page errors and unconverted meshes over the eighteen cases listed above: none, and zero.
- `count-campus.mjs`, desktop and phone, six views: the same calls and triangles as the builder's table, every row.
- `ONLY_SCENE=1 node tools/flows.mjs`: 15 scenarios, 610 campus flows, 0 defects, no page errors.
- `ONLY_SCENE=1 ACCEL=gb300 node tools/coplanar.mjs`: the one overlap group that `3a4654f` also prints.
- `node tools/pin-collisions.mjs desktop`: 213 states, 0 failures.
- `node tools/views.mjs desktop all`: exits 1 with the same nine stops as the builder's second run, all on levels 2
  and 4, none on the campus; eight are in the run on `3a4654f` and #94 comes and goes there. No page errors.

The check's pictures are in the shared scratch folder under `campus/after/T/check/`: every shared camera (eye-level
views with soft focus on, as the before set, and again with it off as `-nf`), and `x-` views off the path: bark at
eye level and on a large tree, low under a crown, inside a crown, a tree at 2.5 times size in the outer woodland,
40 m and 100 m up, tier 2, the 5 GW campus, reduced motion, and same-camera pairs for both level changes.
