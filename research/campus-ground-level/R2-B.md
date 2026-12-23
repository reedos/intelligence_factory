# Round two, package B: the ground

12/23/2026. Branch `vf/c2-ground`, cut from `vf/campus` at `43b2d11`. Nothing pushed, merged or deployed.

The judge of round one said the paving stones were far too big at a crouch, the grass was one short carpet, and the
grass under trees looked like frost. This note says what was done about each, what it costs, and what is left.

## What was built

**Paving** (`campus-paving.js`; shader only).

- The same stone tile is now read at two smaller sizes as well. The middle size comes in within 8 m of the eye, the
  fine size (7 times smaller) within 2.6 m. There the big stones lose most of their contrast.
- The tile itself is new. It was a grid of cells that fitted edge to edge, which read as scales at any size. It is now
  lumps of many sizes thrown one over another. Gravel is about 4 cm with 2 cm between; asphalt grit is 3 to 8 mm.
- The big stones are read half a step blurrier, so gravel ten metres off is calmer than it was.
- Concrete (hall pads, kerbs, equipment pads) has its own finish: a sandy grit and faint broom streaks. The campus
  uses its own copy of the kit's concrete, so no other level changes.

**The map of everything paved or built** (`campus-paved-map.js`).

- One byte a texel, 0.88 m a texel, under one million texels, so under 1 MB. It holds the distance to the nearest
  road, kerb, pad, yard, building or machine.
- It is made from the scene as built, not from a list kept beside it, so every campus size gets the right one.
- Fence posts and lamp poles are left off on purpose. Grass grows round a post.
- The test checks it against the scene on seven campuses: the default, GB300, H100, Rubin, 1,000 MW, 5,000 MW and the
  Colossus 2 site. 150,000 random points and tens of thousands next to edges each: wherever grass may grow tall,
  nothing solid is within 33 cm, which is further than any blade leans.

**Taller, mixed grass on the open meadow** (`campus-ground.js`).

- A second draw of 28,900 bent blades, 12 to 30 cm, in three shapes: an arching leaf, a narrow upright blade, and a
  stalk with a seed head. Six in ten stand in tufts.
- The carpet under them rises with the open ground and stays low beside every kerb, like a mown verge.
- Roots are dark from a low view. Each blade picks one of a few greens.
- Blades within an arm's length are two thirds of their width. They were 2 cm across and looked like leeks.
- Lawns stay 5 cm and even. Their blades are thinner and nearly one tone, so a lawn is a nap and not a bed of spikes.
- The wind and the reduced-motion hold are the ones the carpet had.

**The frost** (`campus-ground.js`).

- Shade was only part of it. Looking east, about three quarters of the light from the grass was not its green. It was
  a sheen: a flat surface seen at a low angle mirrors the blue sky and the two blue evening lights.
- Blades do not lie flat, so near the ground that sheen is cut to a third of its blue and just over half of its red
  and green. The grass's own colour is lit more in return, so it is about as bright as before.
- Shade is tinted warmer as well.
- All of this fades out between 12 m and 60 m of camera height. The view from the air keeps its colours.

**No pause on the way down.** The first frame near the ground stopped for about 0.15 s on the base, to prepare the
blades. With the tall grass and the map it was 0.37 s. One flat blade of each kind is now drawn in the campus's first
picture, behind the loading veil, and the map is made there too. The first low frame now takes 17 ms, like any other.

## Edits to shared files

- `src/scenes/campus.js`: the import line of `campus-paving.js` (adds `campusConcrete`), and one call,
  `campusConcrete(scene, ...)`, just after `attachFlowRibbons(...)` near the end of `build`.
- `src/scenes/campus-architecture.js`: one import, and the one line that makes the `paving` material.
- `stage.js` is not touched.

## For the merge

- Package A: lit grass is greener now. A lamp pool that multiplies the ground's colour gives a slightly olive green.
  Look at `lamps` and `spine` again once A is in.
- Anything that watches the blades' `visible` flag will see it true for one frame from the air, the first one.
- The two draws share one holder and one stencil mark, so the shade laid over the blades covers both.

## Counts

Draw calls / triangles a frame, `count-campus.mjs`, GB300.

| View | Desktop | Base | Phone | Base |
|---|---|---|---|---|
| opening | 288 / 12,484,476 | 288 / 12,484,476 | 173 / 4,444,606 | the same |
| meadow | 138 / 5,253,543 | 137 / 5,251,743 | 92 / 1,478,408 | the same |
| gate | 175 / 7,384,501 | 174 / 7,382,701 | 122 / 3,381,434 | the same |
| trees | 157 / 7,541,251 | 156 / 7,539,451 | 113 / 3,714,412 | the same |
| helicopter, 60 m | 269 / 12,125,834 | 269 / 12,125,834 | 124 / 3,574,132 | the same |

The blades are 249,800 triangles in all (192,000 carpet, 57,800 tall). The limit is 250,000.

## GPU time

Milliseconds a frame, both servers in turn at the same camera. Median of the rounds, with the range in brackets. The
card was shared with other work, at times fully busy.

| View | Base | Now | Now less base, round by round |
|---|---|---|---|
| meadow | 0.92 (0.90 to 0.93) | 0.93 (0.91 to 0.94) | +0.01 |
| meadow, crouching | 1.13 (1.12 to 3.68) | 1.15 (1.14 to 3.32) | +0.02 |
| gravel, crouching | 0.87 (0.86 to 2.25) | 0.89 (0.88 to 0.99) | +0.02 |
| pad edge | 1.27 (1.24 to 2.20) | 1.30 (1.25 to 1.53) | +0.05 |
| opening, 12 rounds | 3.75 (1.57 to 18.42) | 3.85 (1.56 to 10.51) | +0.32 (-14.6 to +6.7) |
| opening, the quicker fifth of each round's frames | 1.60 (1.56 to 3.78) | 1.61 (1.55 to 4.19) | +0.01 |

At the opening view the spread is far larger than the difference, so the medians there say nothing. The quicker fifth
of the frames, which other work disturbs least, puts it at no change. In the four rounds before the other work came
in, the base took 1.57 to 1.59 and this build 1.56, 1.58, 1.70 and 2.04. `govern.mjs watch 1 power` holds tier 0 at 60 frames a second.

## The opening view

Mean colour of nine patches (sky, ridges, near and far meadow, left and right fields, a road, trees, the hall roof),
two pictures of each build: all within 0.4 percent per channel, and two pictures of the base differ by up to 0.6. The
fading help text in the lower left corner is the only place that differs more. Label positions are the same to the
pixel on every variant loaded.

## Does it sparkle

A test slides the camera 5 mm a frame with reduced motion on, carries each picture onto the next by where each ground
point went, and compares. What is left is sparkle, in brightness steps of 255.

| View | Base | Now |
|---|---|---|
| asphalt, 0.5 m and 1.7 m | 0.99, 0.98 | 1.22, 0.76 |
| gravel, 0.5 m, 1.7 m and 10 m | 1.26, 1.79, 1.53 | 2.16, 2.19, 0.98 |
| concrete, 0.5 m | 0.47 | 1.21 |
| meadow, 0.7 m and 1.8 m | 1.42, 1.31 | 2.06, 1.82 |
| lawn, 1.8 m | 0.90 | 0.93 |

Up close it is a little higher because there is now fine detail there. Part of that is the test's own blur and the
blades passing in front of each other. It is about 1 percent of full brightness or less. With the camera still and
reduced motion on, two frames are identical.

## Checks

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx vitest run` | pass: 86 files, 2,056 tests. An earlier run, beside another gate and pictures, timed out loading `campus-blender.test.ts`; that file passes alone and in the full run after it. |
| `tools/flows.mjs` (campus, GPU) | pass: 610 flows, 15 scenarios, 0 defects |
| `tools/coplanar.mjs` (campus, GB300) | pass: the one overlap at height 0 that the base prints |
| `tools/pin-collisions.mjs desktop` | pass: 213 states, 0 failures. The first run stopped with a page error on level 9, which this branch does not touch; the second ran through. |
| `tools/govern.mjs watch 1 power` | pass: tier 0, 60 frames a second |

Loaded with no page error, no console error, no unconverted mesh and no bad number: GB300, H100, GB200, Rubin,
1,000 MW, 5,000 MW, the Colossus 2 site, a phone, reduced motion, and tiers 2 and 3.

## Tried and dropped

- Blades 1.6 cm wide for the arching leaf: they looked like young maize.
- Lighting all grass 1.7 times brighter in place of the sheen: lawns turned bright teal. Lawn and meadow now have
  their own numbers.
- Making the map in the first low frame: it cost 55 ms there.
- Making the big gravel stones only smaller and calmer: the edge-to-edge cells still read as scales, so the tile was
  redrawn.

## Phones

Left as they are. They already have the wide patches (two texture reads a pixel). Finer grain needs a third read over
most of the screen. This PC cannot measure what that costs a real phone, so it was not added. A phone's shaders, counts
and GPU time are unchanged (0.59 ms at the opening view on both, the quicker fifth of the frames).

## Left open

- Concrete in full shade still looks like a blue sheet, as on the base. It has the same sheen the grass had.
- Under trees at a crouch the ground is very dark. It is green now, not blue.
- Where the second square of blades ends, about 20 m out, the grass texture still steps down a little. It is softer
  than on the base.
- The tall grass stands on the meadow only. A bigger campus has halls beyond the meadow's east edge; the grass there
  is the short carpet.
- The seed heads are small. From standing height they read as pale tips.

## A second pair of eyes (12/23/2026)

The package was checked again from the start: new pictures at 40-odd cameras on both servers, every gate, the counts,
the timing and the code. The picture claims above hold. Three things were found and repaired (`889eaf0`):

- **The paved map was never freed.** A scenario or chip change rebuilds the campus, and the stage frees the textures it
  finds on each material. The map sat only inside the shader, so each switch left one megabyte on the card. The tall
  grass's material now carries it. Six switches in a row, leaving the level and coming back, and tier 2 and back: the
  texture count stays exactly one above the base's each time. A test pins it.
- **Bare soil read mauve** when looking down at the meadow from two to five metres. It has its own light share now
  (`sheenBare`) and reads as brown earth.
- **Yard rock lost its stones up close.** The calming of the large stones was set for the old cell tile. With the new
  tile the large stones are the 4 cm rock itself, so they keep about two thirds of their contrast near the eye
  (they kept a third), and are read sharp within arm's reach. Gravel from standing height shows stones, not clods.
  It also sparkles less than before: 1.81 and 2.00 at 0.5 and 1.7 m, against 2.16 and 2.19.

**The opening view's GPU time is now settled.** The card was quieter. Six rounds, both servers in turn: base 1.60 ms
(1.58 to 1.72), this build 1.63 (1.59 to 1.97), median difference +0.04; the quicker fifth 1.57 on both. That is
inside the 0.3 ms allowed. Near the ground, by the quicker fifth, because other work filled the card in some rounds:
meadow 0.91 and 0.92, gravel at a crouch 0.86 and 0.89, pad edge 1.26 and 1.28.

**The opening view's picture.** With reduced motion on, 364 patches: two pictures of the base differ by more than
3 percent on 19 of them (the moving flows and the parked help text), and base against this build on 20 and 33. The
median patch differs by 0.06 to 0.2 percent.

Counts are the same as in the table above, on the final code. The governor holds tier 0 at 60 frames a second.

Still open, besides the list above: gravel at a crouch is right in size but soft, with no hard edges to a stone.
