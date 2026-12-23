# Hall aisle upgrade, package B: fibers (12/23/2026)

Branch `vf/fibers`, cut from the groundwork commit `3a4654f`. Nothing is pushed or merged. This note says what was
built, what the numbers and gates are, what the pictures show, and what is left out or uncertain.

## 1. What was built

### The fiber jacket's wasted triangles (commit `dc118fa`)

`hall.js` lays a fiber jacket strut by strut along its route (`fiberPath`), 22,360 struts on GB300. Each strut was the
kit's `CYLINDER_12`: 44 triangles, 20 of them two end caps that the next strut buries. They are now an open six-sided
sleeve, `PIPE_6` (12 triangles), laid by two new `SiteBuilder` methods in `src/scenes/site-blender-construction.js`:
`pipe()` for one sleeve and `pipeRoute()` for a route, which lengthens each sleeve at a bend so the two meet on the
outside of the turn and caps the route's two free ends with `PIPE_CAP_6`. Same ends, radius and rotation as the strut
it replaces, so no route moves. The sleeve is drawn 3.3% narrower (`PIPE_FIT`) so a regular hexagon reads as wide on
screen as the twelve-sided shape squeezed into a hexagon's bounds did.

The hall's jacket mesh goes from 983,840 to 270,152 triangles (DGX H100: 804,716 to 220,772). That is 713,688 fewer in
every pass that draws it, on every device.

`CYLINDER_12` is not the jacket's own shape (other parts use it), so the sleeve is two new modules in the shared
construction library. That touched three files outside this package's list: `tools/blender/build-site-construction.py`
(two modules added), and its two outputs `public/models/site-construction.glb` (134,812 to 137,116 bytes, `?v=6`) and
`tools/blender/site-construction.blend`. The other 25 modules in the rebuilt file were compared with the old file and
are unchanged.

### Draped fibers on the rack fronts (commit `0f4cfb3`)

On GB200, GB300 and Vera Rubin, each compute rack's front now carries:

- a pale boot and a yellow single-mode strand from every scale-out cage the rack level draws, drooping in a short loop
  to the nearer edge of the cabinet;
- at each edge a flat ribbon of those strands rising in a black cable manager (a body, and a finger every 3U), ending
  in a passive patch strip beside the rack's label: a dark steel plate and a row of green APC shells, as the rack level
  ends its own leads in one;
- the blue management cord of every compute and switch tray, from the jack the rack level cables, along the tray's top
  edge to a harness at the right-hand edge, and up it to the height of the brush strip over the management switches.

DGX H100 has nothing on its fronts (its fiber is at the rear). Phones draw none of it.

**What the rack level shows, and so what was matched.** `rack-optics.js` draws one yellow single-mode lead from every
OSFP cage, and `lid-labels.js` `modulePorts` is 1 for all three generations:

| Generation | Cages a compute tray | Leads a tray | Leads a rack (18 compute trays) |
|---|---|---|---|
| GB200, GB300 | 4, at x -0.189, -0.143, 0.111, 0.157 m, 12 mm above the row's foot | 4 | 72 |
| Vera Rubin | 8, at x ±0.104 and ±0.166 m, 16 and 34 mm above the row's foot | 8 | 144 |

The NVLink switch trays carry no fiber at the rack level (their links are the copper spine at the rear), so none is
drawn. Management: one blue cord a compute or switch tray, 27 a rack, from `rack-mgmt-plan.js` `jackOf()`, into a
harness three columns by nine deep at the right-hand post, as at the rack level.

**The aqua question.** The rack level shows no multimode lead on the front of a compute rack on any of the three
generations: every lead it draws there is yellow single-mode. So nothing in this package is aqua. The only aqua in the
hall is what was there before: GB200's six multimode risers on the last six racks of row 2 (`hall-breakout.js`), which
this package does not touch. The strands and the harness keep clear of them (about 1 mm at the closest point, between
the riser and the blue harness).

**How it is made.** No number is typed into the generator:

1. `src/scenes/hall-rack-fiber-plan.js` (new, plain data) reads the rack level's own records (the elevation, the cage
   places, `jackOf`, `modulePorts`) and holds the places the hall already stands things on a rack's front (the riser
   `rackDrop()` draws, the label plate, the face relief's pulls, GB200's breakout risers).
2. `tools/blender/export-hall-rack-fibers.mjs` (new) writes that record to
   `tools/blender/references/hall-rack-fibers.json`.
3. `tools/blender/build-hall-rack-fibers.py` (new) builds from the JSON, in Blender on the CPU:
   `public/models/hall-racks.glb` (GB200 and GB300) and `hall-racks-rubin.glb`, each four variants of one rack, and
   `hall-racks.png` and `hall-racks-rubin.png`, the same four variants seen square from the aisle (768 by 624 pixels).
4. `src/scenes/hall-rack-fibers.js` places them. `src/scenes/hall-rack-fibers.test.ts` (new, 14 tests) keeps the plan,
   the JSON, the files and the hall's own numbers in step.

The method is the Unreal generator's (`aisle_fiber.py`, read only): each loop is a cubic drawn from random sag, reach,
turn and lift, tried again until it clears what stands on the front (the relief's pulls, the cable managers, the hall's
riser at either edge, GB200's breakout risers, the other boots, the management cords); seeds 11, 23, 37 and 59 make
variants a to d; a rack takes a variant its predecessor did not, by the same rule and seed (the first eight racks are
d, b, d, c, d, b, a, c, as in Unreal). Reduced for the web: three sides a strand, twelve points a loop (ten on Vera
Rubin), one segment for a straight rise, no end caps.

| Set | Triangles a rack (each variant) | Vertices | Leads | Loops that found no clear path |
|---|---|---|---|---|
| GB200, GB300 | 7,554 | 5,334 | 72 | 0 |
| Vera Rubin | 11,874 | 7,926 | 144 | 0 |

Both are under the 12,000 a rack the design asks for.

The fibers' material is named `Optical fiber jacket`, as the hall names its own. It carries its colors on the
vertices: the jacket's yellow (`FIBER_JACKET` 0xd3b940), pale boots, the management cords' blue (hall.js `mgmtCord`
0x2f6fb5), black for the manager, the hall's own APC shell green (hall.js `mpoBody` 0x3fae4a) and the kit's dark steel.
The test reads the vertex colors of every variant and fails on any other color.

### Drawn by distance (commits `0f4cfb3` and `d301cbf`)

Everything hangs under `ctx.near`, so it is drawn only for a camera inside the hall below the roof steel, on a desktop.

- **The nearest racks carry the strands themselves.** Four instanced meshes, one a variant. As many racks as fit in
  190,000 triangles: 25 on GB200 and GB300, 16 on Vera Rubin. A rack whose front the camera is behind, or that is
  behind the viewer and more than 1.6 m away, goes last.
- **Every other rack carries a flat image of the same strands**, cut out by its alpha, 3.5 mm in front of the relief's
  pulls: one instanced draw, two triangles a rack. It was rendered once from the same geometry.
- **Re-picked when the camera has moved 0.25 m or turned about 8 degrees**, from a `viewWatch` callback, at most every
  120 ms, and the instance buffers are written only when a rack changes between strands and image (see section 5 for
  why that limit was added).
- **Drawn in the view's own pass only.** Not in the floor's mirror, not in the shadow pass (thin parts cast none), and
  not in the passes that redraw the scene with one material (ambient occlusion, depth of field). Those passes get one
  plain box where each ribbon stands instead (384 instances, one draw). Without it the occlusion pass shaded the ribbon
  with the corners of the pulls behind it.
- **Out of the camera planner.** All six meshes (four of strands, the image, the stand-in boxes) carry
  `userData.printed` and a `raycast` that does nothing, as printed decals do: the stage's clearance map, its sight
  lines, `tools/flights.mjs` and `tools/flow-audit.mjs` leave them out. `blenderCoverage` leaves printed meshes out of
  its count too; the strands still carry `geometry.userData.blender`. With the strands counted as solids, walking into the aisle rebuilt the hall's clearance map for 190,000
  triangles and planning a move took ten times as long.

## 2. Numbers

`count.mjs`, GB300, power layer. Desktop rows are a whole frame at tier 0 (shadow, mirror, view and occlusion
passes); phone rows are one view pass.

| Form | View | Draw calls before | Triangles before | Draw calls after | Triangles after | Change |
|---|---|---|---|---|---|---|
| desktop | opening | 984 | 12,572,305 | 984 | 10,431,241 | 0 calls, -2,141,064 |
| desktop | aisle (the script's camera) | 635 | 11,670,632 | 641 | 9,723,360 | +6 calls, -1,947,272 |
| desktop | `hero` | 602 | 11,767,055 | 608 | 9,819,783 | +6 calls, -1,947,272 |
| phone | opening | 342 | 3,221,579 | 342 | 2,507,891 | 0 calls, -713,688 |
| phone | aisle (the script's camera) | 201 | 2,913,640 | 201 | 2,199,952 | 0 calls, -713,688 |
| phone | `hero` | 193 | 2,942,504 | 193 | 2,228,816 | 0 calls, -713,688 |

The `hero` rows come from the same probe at the shared `hero` camera (the script's own "aisle" camera is a different
one). Other generations at `hero`, desktop: GB200 618 calls and 11,865,743 triangles before, 624 and 9,941,367 after;
Vera Rubin 602 and 11,109,423 before, 608 and 9,163,303 after; DGX H100 538 and 9,249,171 before, 538 and 7,497,339
after. GB300 data layer at `hero`: 648 and 12,381,767 before, 654 and 10,434,495 after.

**The fibers' own share of a frame** (the probe's per-object count, at `hero`, `rack` and `aisle3`): 6 draw calls and
193,792 triangles on GB200 and GB300 (view pass 5 calls and 189,184; occlusion pass 1 call and 4,608; mirror and
shadow passes none), 6 draw calls and 194,944 triangles on Vera Rubin. That is the most any view draws: fewer racks
with strands means fewer triangles. From the opening view and from `high` the fibers draw nothing. The budget was
200,000 triangles and 8 draw calls.

**Memory and download.** Hall textures on a desktop: 213.8 MB before, 216.3 MB after (the image, 768 by 624 with its
smaller copies, about 2.5 MB). Phones: 211.3 MB, unchanged. Hall geometry: 102.3 MB before, 54.3 MB after on a
desktop; 97.2 to 48.2 MB on a phone (the jacket).

| File | Bytes | Who downloads it |
|---|---|---|
| `public/models/hall-racks.glb` | 306,544 | desktop, GB200 or GB300 |
| `public/models/hall-racks.png` | 253,135 | desktop, GB200 or GB300 |
| `public/models/hall-racks-rubin.glb` | 480,448 | desktop, Vera Rubin |
| `public/models/hall-racks-rubin.png` | 309,928 | desktop, Vera Rubin |
| `public/models/site-construction.glb` | 137,116 (was 134,812) | everyone |

A phone and a DGX H100 hall download none of the four new files.

## 3. Gates

Run in this folder against the shared dev server (`http://127.0.0.1:47443`), the browser gates with
`IFX_GATE_GPU=1`. Everything below is on the final code (`d301cbf`) unless a row says otherwise.

| Gate | Result |
|---|---|
| `npm run typecheck` | passes (`tsc --noEmit`, no output) |
| `npx vitest run` | 80 files, 1,954 tests, all pass (79 and 1,939 at the start; 14 of the new ones are `hall-rack-fibers.test.ts`) |
| Page errors | none: GB200, GB300, Vera Rubin and DGX H100, desktop and phone, hall opened in power, data and heat |
| `blenderCoverage.unconverted` | empty on all eight of those loads |
| `ONLY_SCENE=2 node tools/flows.mjs` | exit 0: `hall 9705 flows, 0 inside, 0 offBoard, 0 floating`, 15 scenarios, 0 flow defects, no page errors |
| `ONLY_SCENE=2 ACCEL=<gen> node tools/coplanar.mjs` | exit 0 on all four; GB200, GB300 and Vera Rubin 2 overlap groups, DGX H100 8: the same groups as at `3a4654f` |
| `ONLY=hall node tools/flights.mjs` | exit 1, **red before this package**: 15 flights through geometry at `3a4654f` and 15 now, the same 15 by name; no page errors |
| `node tools/views.mjs desktop all` | exit 1, **red before this package**: 10 stops not clear at `3a4654f`, 9 now, every one of them among those 10; no page errors |
| `tools/perf.mjs` | not run (left to the director) |

Two things in those outputs that are not failures but did change:

- The flows gate's `conduit` tally (flow runs that lie inside a mesh named as a conduit; reported, not a defect) fell
  from 214,348 to 9,014 with the jacket change. A flow down a fiber used to count as inside its closed cylinders;
  the open sleeves are not closed solids, so the audit no longer counts it. The flows themselves are the same 9,705,
  with none inside a solid, off the board or floating.
- The views gate's failures are all at the tray level (scene 4) or DGX H100's fan wall, none on a rack front. Which
  of the baseline's ten fail varies a little run to run (8 of them on one run of this branch, 9 on the last).

## 4. Pictures

`<VF>` is the upgrade's shared scratch folder outside the repo, as the brief names it. The after set was taken on
`0f4cfb3`; the later commit `d301cbf` changes when the racks are re-picked, not what is drawn (section 5).

In `<VF>/after/B/`, named `<generation>-<layer>-<view>.png`, taken with `tools/_pshot.mjs` at the shared cameras
(`hero` and `aisle3` with `wait=9000`): `open`, `high`, `front`, `rack`, `row6`, `hero` and `aisle3` for GB200, GB300
and Vera Rubin in the power and data layers; GB300 heat `open`, `rack`, `hero`; DGX H100 power `open`, `high`,
`front`, `rack`, `row6`, `hero`; the phone at `open` and `rack` for all four generations and `hero` for GB300; the
GB300 part views `racks`, `cdu`, `containment` (power) and `uplinks` (data); `cart`; and GB200's breakout racks
(`gb200-power-breakout`, `gb200-data-breakout`, camera `14.6,1.50,-6.55@15.4,1.48,-7.63`). No picture run printed a
page error.

`<VF>/after/B/jacket/` holds the jacket's own proof: before and after sets with the clock held still, their
difference, and the numbers.

What the pictures show, opened beside the before set and the reference still:

- `front`, `rack`: each compute tray has its loops, four a tray on GB200 and GB300 and eight on Vera Rubin, running to
  a yellow ribbon at each edge held by black fingers; the blue harness stands inside the right-hand ribbon; the green
  strips sit beside the label plates, which stay readable. The hall's own riser and its green connector are where they
  were.
- `hero`, `aisle3`: both rows of the aisle carry fibers as far as the eye can follow; where strands give way to the
  image (about a dozen racks on in each row on GB200 and GB300, fewer on Vera Rubin) no seam shows at these sizes.
  People, lamps, pins and floor are as before.
- Data layer: the flow pulses on the risers and the colored parallelism bands on the rack tops are seen as before.
- GB200's breakout racks: the hall's aqua riser stands in front of the blue harness; the yellow leads cross in front of
  it; nothing pokes through.
- `open`, `high`, the phone and DGX H100: no difference to see. With the clock held still, the difference between the
  jacket-only state and the final state at `open`, `high`, the leaf view, the phone views and DGX H100 is at the
  run-to-run floor (for example GB300 power `open`: mean 0.88 of 255, against 0.99 between two runs of an unchanged
  site).

## 5. What a re-pick cost, and the fix (commit `d301cbf`)

The first version re-picked the nearest racks whenever the camera had moved 0.25 m: in a flight, every frame or two,
each time building 192 placement matrices and uploading five instance buffers. Measured in one page on a quiet
machine, camera traveling down aisle 2 at up to 6 m/s: 4.62 ms of main-thread render time a frame with the fibers,
4.21 ms with their group hidden (re-pick still running), 3.90 ms with the near group held hidden. With the camera
still there was no difference (5.37 against 5.42 ms).

The stage plans camera moves ahead in the idle time between frames, and `tools/flights.mjs` prints how many it
managed. Its runs, in order:

| Run | Planned ahead, of 29 | Planned on the tap: median |
|---|---|---|
| `3a4654f`, before any change | 26 | 4.4 ms |
| fibers with the strands counted as solids (never committed) | not noted; one flight flown on a stand-in map | 42 ms |
| fibers out of the planner, before the cords were added (not committed as such) | 25 | 7.6 ms |
| `0f4cfb3`, first run | 19 | 31.4 ms |
| `0f4cfb3`, second run | 18 | 22.9 ms |
| `3a4654f` again, on the machine as loaded as for those two | 24 | 7.3 ms |
| `d301cbf` (the fix) | 25 | 7.1 ms |

Now the placements are made once, a re-pick runs at most every 120 ms, and the instance buffers are written only when
a rack changes between strands and image. The pictures do not change: `front`, `rack`, `hero` and the riser view
against the same set before the edit are at the run-to-run floor.

What is and is not shown: the per-frame cost of the first version is measured, and the final commit's flights run
matches the baseline. That the re-pick was the cause of the two slow runs is inferred, not proven: the third row above
had the same re-pick and did not show it, and the machine was busy with other sessions throughout (processor load 47
to 88%, another session's Unreal editor on the graphics card). An attempt to measure the fixed version's per-frame
cost drowned in that noise (with the fibers fully off, render time a frame ranged from 3.9 to 8.6 ms between runs).

## 6. What still differs from the Unreal reference

- **Yellow only.** The reference mixes yellow and aqua loops and has an aqua bundle beside the yellow one. Here
  everything is yellow, because the website's rack level shows only single-mode on these fronts.
- **Thinner, shorter loops.** A strand is 3.8 mm across with three sides; the reference's loops are fuller and hang
  further. Close up (`front`) a loop's three flat sides and its twelve straight pieces can be made out.
- **Flat ribbons, not round bundles.** Each edge's bundle is a ribbon eighteen columns wide (one a compute tray, the
  lowest tray outermost) and two strands deep, four on Vera Rubin, so that every strand reaches its own place without
  crossing another. Face-on it reads as a yellow plank about 4 cm wide; the reference's bundles are rounder and
  narrower.
- **Blue at the right-hand edge only**, as the rack level cables it. The reference has blue runs at the left post.
- **No connector detail**: no latches, dust caps or link lights at the cages; a pale boot only.
- **Far racks are a flat image.** At a grazing angle a far rack's loops do not stand off the face. Seen from the
  aisle's eye height this does not show; it would from a camera hard against a far rack's side.
- **No shadows and no reflection.** The strands cast no shadow on the face (thin parts do not) and are not in the
  floor's mirror.

## 7. Left out, unfinished, uncertain

- **The ribbons do not join the hall's riser.** They end in the patch strips beside the label (y 2.212 to 2.256 m).
  The hall's own riser passes in front of the strip at its edge and goes on up to its patch termination; no loom is
  drawn from either strip to it. A loom over the rack top was built and taken out: from the aisle it stood in front of
  the data layer's parallelism bands (section 8).
- **Vera Rubin shows strands on 16 racks only**, the image beyond: its racks cost 11,874 triangles each. In `hero` the
  image starts about 4.8 m ahead.
- **Vera Rubin's upper cages meet the relief's rolled lip.** The face relief `hall.js` draws is one shape for all three
  generations, and its lip was not placed for Vera Rubin's upper row of cages (34 mm above the row's foot), so those
  boots come out through it. This package did not change the relief.
- **Package F is untested against this.** F re-makes the rack fronts as a flat image and may stop drawing the relief.
  The code allows for it (stubs start at the cabinet's own front; the far image goes 12 mm in front of the face plane
  when the relief is not there), but that path has not been run. If F's baked image includes the rack level's own
  leads, they will sit flat behind these loops.
- **The management cords are simplified**: one cord a tray along the tray's top edge, not the rack level's exact
  routing, and the two trays the rack level draws pulled out are cabled like the rest (27 cords, where the rack level
  cables 25).
- **The patch strip's green** is the hall's own APC shell green. The design's color rule allows "the green of APC
  connector shells where the site already draws it"; using it for a strip the hall did not have before is a judgment
  call.
- **The fibers appear when the camera enters the hall** and are absent from outside and above it, by the design
  (`ctx.near`). A camera that crosses that line sees them arrive at once; there is no fade.
- **Budget wording.** "At most 200,000 triangles and 8 draw calls in any view" is read here as a whole frame's count:
  193,792 or 194,944 triangles and 6 draw calls.
- **Timing under load** (section 5): the final flights run matches the baseline, but it is one run on a busy machine.

## 8. Where the plan was wrong

- **`viewWatch` passes the camera's position only** (`{ p, inside, fine }`), not the camera. Picking the racks in
  front of the viewer needs the direction, so the strands' first mesh reads it in its own `onBeforeRender`.
- **`viewWatch` runs on every render of the scene** (`scene.onBeforeRender`), so more than once a frame on a desktop,
  not once a frame. Read from the code, not counted.
- **`CYLINDER_12` is shared**, so the jacket could not be made lighter inside the two files the plan names
  (`fiberPath` and `site-blender-construction.js`): the sleeve had to be a new module in the construction library.
- **"Rising to the rack's riser" hides the data layer's bands.** The rack tops are not free above about 2.26 m at the
  front edge: the parallelism bands lie on them (y 2.325 to 2.355 m, to 0.5 m from the row's centerline), and from
  the aisle's eye anything standing on the front above the line `y = 2.320 - 0.561 (z - 0.5)` covers them. The
  generator and the test hold everything under that line.
- **A mesh in `ctx.near` counts as a solid for the camera planner** unless it says otherwise. 190,000 triangles
  appearing there forces the clearance map to rebuild (`OVERLAY_MAX` is 60,000). Other packages that put much
  geometry in `near` will meet the same thing.
- **The counting script's "aisle" camera is not `hero`** (it is `1.4,1.8,-7.5` looking at `-1.2,1.25,-5.7`), so the
  `hero` counts the plan asks for needed the probe run at the shared camera.

## 9. For the merge

- `hall.js`: this package changed only `fiberPath` (one line) and the jacket's struts in `cpoFace` (three lines, now
  two). `instanced()` and the LED block are untouched.
- Package K's duct (`raceway.off` 0.73, underside at 2.62 m): nothing here stands above 2.256 m or further out than
  0.662 m from the row's centerline, so it is clear of the duct and of the opening at each riser.
- The hall's riser, its patch termination, routes, flows, hotspots and power draws are where they were.

## 10. Rebuilding

    node tools/blender/export-hall-rack-fibers.mjs
    "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P tools/blender/build-hall-rack-fibers.py
    node tools/compress-models.mjs public/models/hall-racks.glb public/models/hall-racks-rubin.glb

Then bump `FILE_VERSION` in `src/scenes/hall-rack-fibers.js` (now 7). The jacket's sleeve:
`tools/blender/build-site-construction.py`, then `compress-models.mjs` on `site-construction.glb` and the `?v=` in
`site-blender-construction.js` (now 6).
