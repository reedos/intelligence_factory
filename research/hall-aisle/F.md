# Package F: the compute racks' fronts in the data hall

Branch `vf/fronts`, cut from `3a4654f`. Written 12/22/2026; checked and repaired 12/23/2026 by a second session
(what that changed is in "Check and repair" below, and the sections above it are brought up to date). Nothing here is
pushed, merged or deployed.

## What changed, in one paragraph

A compute rack seen from the cold aisle used to show a painted face (dark slats and rows of green dots) behind a
290,000-triangle relief of slats. It now shows a picture of the site's own rack level (scene 4, "The rack"), taken
straight on with the pulled tray pushed home: the management switch and its blue leads, the power shelves, the
compute trays, the NVLink switch trays, or the four DGX H100 servers. One set of pictures per generation, baked by a
script in the repo. The relief is no longer drawn where the pictures are in use. Each blinking status LED covers a lit
LED the picture shows, 1 mm in front of the face.

## Files

| File | What |
|---|---|
| `tools/bake-hall-rack-fronts.mjs` | The bake. New. |
| `public/textures/hall/rack-front-<gen>-{color,normal,orm,color-m}.webp` and `-{glow,glow-m}.png` | 24 pictures, four generations. New. |
| `src/scenes/hall-rack-front-leds.js` | Written by the bake with the pictures: where each glow map has a lit green LED that may blink. New. |
| `src/scenes/hall-rack-fronts.js` | Loader: `preloadRackFronts`, `rackFrontMaps`, `rackFrontLedSpots`, `rackFrontLedSize`, `glowMipLevel`, `glowKeep`. Was a placeholder. |
| `src/scenes/hall.js` | Three places: the import line, `instanced()` (the relief is skipped when the baked front is in use), and the rack LED block. |
| `src/scenes/hall-rack-fronts.test.ts` | 13 unit tests. New. |

`hall-rack-face.js` (the painted face) is untouched and still the fallback. `hall-finish.glb` is untouched: the relief
meshes `NVL_FACE` and `H100_FACE` are still in the file and still drawn on desktop whenever the pictures are missing.

## The bake

`node tools/bake-hall-rack-fronts.mjs [gb200,gb300,rubin,h100] base=http://127.0.0.1:<port> [check=<folder>]`

It needs a dev server and uses Playwright, which the repo already has. About 12 seconds a generation. It opens the
rack level in a headless browser and renders the cabinet through an orthographic camera cropped to the hall's face
rectangle (`FACE`, `FACE_H100` in `hall-rack-face.js`: 0.52 m or 0.72 m wide, y 0.05 to 2.25 m). The near plane sits
9 cm in front of the cabinet front and the far plane 30 cm behind it. Each pass swaps materials and renders at twice
the final size into a 4x multisampled half-float target, then box-filters down:

- **color**: base color times its texture, unlit, then multiplied by an ambient-occlusion shade computed from the
  depth pass (32 directions, steps from 0.6 mm to 78 mm).
- **normal**: camera-space normals, which are tangent-space for a plane seen straight on, plus a slight emboss of the
  printed tray faces so their sleds and cages catch light.
- **glow**: emissive materials and the rack level's own blinkers, lit steady, plus the green and amber LEDs the tray
  faces print (the rack level paints those as plain color, so the emissive pass alone does not see them). A blue
  blinker is left dark: it is the DGX H100's locator light. Written as PNG.
- **orm**: roughness in G, metalness in B (the two channels three.js reads), ambient occlusion in R. Half size.

What it leaves out, by rule: every mesh marked `userData.printed` (rail numbers, labels, and the DGX H100 bezel's
wordmark), the flows and their halos, the studio floor, the power-draw markers, the pulled tray's extended copy, the
patch fibers with their boots, cable managers and straps (package B draws fibers in front of the face), and anything
transparent. The run prints what it left out, what it toned, what it seated and how many texels are lit.

"Seating" the pulled tray: the rack level shows one compute tray, one NVLink tray, or one DGX server pulled out, which
leaves a hole in a straight-on picture. The bake redraws that band from a second render with the camera moved by one
tray pitch (NVL72), or by eight rack units (DGX H100), so a neighbor's closed front fills the slot.

After the passes the bake lists every lit green LED that lies on a compute tray, an NVLink tray or a DGX server
(connected lit texels are one LED; its middle goes on the list) and writes `src/scenes/hall-rack-front-leds.js`:
97 spots for GB200 and for GB300, 45 for Vera Rubin, 4 for DGX H100. A run of some generations keeps the others'
entries.

Options: `tone=site` keeps the trays' champagne (see decisions); `rubintop=site` reproduces the rack level's Vera Rubin
upper shelves as drawn (see plan errors); `emboss=0` turns the emboss off; `printleds=0` leaves the printed LEDs unlit;
`phonefibers=1` leaves the fibers in the phone picture (tried and rejected); `list=1` prints every mesh with its
verdict; `out=<folder>` writes the pictures and the LED list there instead of into the repo, for a trial.

Two runs do not produce byte-identical files: a few texels differ, probably the rack level's turning fans. Bump
`RACK_FRONT_VERSION` in `hall-rack-fronts.js` after any rebake that ships. It is `f2` and has never been published.

## Decisions, and why

1. **Baked in the browser, not Blender.** The rack level exists only as three.js code, so the browser is the one
   place where the hall's front and the rack level cannot drift apart. No new package, no downloaded asset.
2. **The relief is dropped for all four generations when the pictures are in.** I drew both ways on `front` and
   `rack`. On the NVL72 racks the relief's slats and end boxes cover the baked trays and contradict them. On the DGX
   H100 it is closer (the relief gives real bezel edges but hides the ears' screws and LED), and I chose the picture
   there too for one consistent front. Desktop: 290,304 fewer triangles built on the NVL72 halls, 34,560 fewer on the
   DGX H100 hall.
3. **The face plane sits at `d/2 + 0.003` on desktop too** (0.538 m from the row centerline on the 1.07 m racks,
   0.603 m on the DGX H100 cabinet), where it already was on phones. With the relief it was at 0.567.
4. **Tray metal is warm grey in the hall, not champagne.** The rack level's NVL72 trays are champagne gold. The
   first round put that on 192 racks beside the yellow fibers and it read as a second keyed color, which design rule 5
   forbids ("everything else is neutral"). The Unreal aisle solved the same problem with its `greyed()` formula
   (`Tools/if_build/ue_if_aisle.py:163-186` in the read-only reference), and the bake applies that formula to the
   champagne bezel materials and to the warm texels of the printed tray faces. Gold contacts, copper, and the blue
   management leads keep their colors. The DGX H100 keeps the site's bezel color. **This is the largest judgment call
   in the package**: a reviewer who wants the hall to match the rack level's hue should rebake with `tone=site`.
5. **Blue management leads are baked in; yellow fibers are not.** The leads are part of the cabinet's front in the
   rack level and blue is a keyed color. The fibers are package B's.
6. **Sizes as planned**: 1024 x 2048 on desktop, 512 x 1024 on phones. The roughness/metalness picture earns its
   bytes at half size (12 to 96 kB): without it the rails, bezels and black sleds all shine alike.
7. **Material `metalness` is scaled to 0.55.** At full metal the flat plane mirrored the dark ceiling and the DGX
   foam bezel went olive. This was tuned under the lights as they are at `3a4654f`; package L relights the aisle, so
   it may want another look after the merge.
8. **Glow**: emissive intensity 1.7, so a full LED texel just clears the bloom threshold (1.25) up close.
9. **The glow map carries its own mipmaps.** Averaged the usual way, an LED of a few texels was gone two racks down
   the aisle, and from the opening view the fronts read as plain grey panels where the painted face had rows of green
   dots. Each smaller level is the average of four texels pulled part of the way toward the brightest. How far depends
   on the level's width (`RACK_FRONT_GLOW_KEEP`, `glowKeep()`): 0.8 down to 256 texels across, which is what the aisle
   views read, then 0.7, 0.55, 0.4, and 0.3 below 32. The first version kept 0.8 all the way down; see "Check and
   repair" for why that changed. It still overstates an LED's footprint at a distance on purpose. Built once at load
   on a 2D canvas: about 20 to 30 ms for the desktop picture and 5 to 8 ms for the phone picture in Node on this PC.
   Not timed on a phone.
10. **LEDs**: same count as before (three a rack on desktop, one on every other rack on phones), brightness factor 2.2
    (was 3). Each sits on a spot from the bake's list, so it covers a lit LED of the picture and that LED goes dark
    when the cube does. The cube is as large as the LED it covers: 4.5 mm on the NVL72 trays (the LEDs there are about
    2 mm across), 7 mm on a DGX H100 ear (6.3 mm), 12 mm on phones so it shows at all (they were 22 mm everywhere).
    Back face 1 mm in front of the face plane.
11. **No pop.** `preloadRackFronts()` is awaited in the hall's preload, before the hall is built. `rackFrontMaps()`
    returns null until every picture of the set has decoded, and the hall then keeps the painted face and its relief.

## Numbers

Counted with `site-perf/count.mjs desktop,phone gb300,h100 power opening,aisle` at commit `dd84be4`, and again at
`fdcdfdb` after the repair: every row came out the same, since the repair changed pictures and LED positions only.

| Form | Gen | View | Draw calls before | after | Triangles a frame before | after | Built before | after |
|---|---|---|---|---|---|---|---|---|
| desktop | gb300 | opening | 984 | 972 | 12,572,305 | 11,411,089 | 4,043,944 | 3,753,640 |
| desktop | gb300 | aisle | 635 | 623 | 11,670,632 | 10,509,416 | 4,043,944 | 3,753,640 |
| desktop | h100 | opening | 788 | 780 | 10,036,397 | 9,898,157 | 3,210,604 | 3,176,044 |
| desktop | h100 | aisle | 568 | 560 | 9,128,517 | 8,990,277 | 3,210,604 | 3,176,044 |
| phone | gb300 | opening | 342 | 342 | 3,221,579 | 3,221,579 | 3,471,529 | 3,471,529 |
| phone | gb300 | aisle | 201 | 201 | 2,913,640 | 2,913,640 | 3,471,529 | 3,471,529 |
| phone | h100 | opening | 275 | 275 | 2,785,919 | 2,785,919 | 2,997,829 | 2,997,829 |
| phone | h100 | aisle | 178 | 178 | 2,483,988 | 2,483,988 | 2,997,829 | 2,997,829 |

Texture memory, as the counting script estimates the hall's textures: desktop GB300 213.8 to 245.2 MiB (+31.4), desktop
DGX H100 139.0 to 170.3 (+31.3), phone GB300 211.3 to 215.3 (+4.0), phone DGX H100 136.5 to 140.5 (+4.0). My own
arithmetic for the new set alone, with mipmaps: three 1024 x 2048 RGBA pictures at about 11.2 MiB each plus one
512 x 1024 at 2.8 MiB, about 36 MiB on desktop; two 512 x 1024 pictures, about 5.6 MiB, on phones. The budget share
was 48 MiB. Only the generation on screen is on the graphics card; the others' textures are disposed when one is
handed out.

Download for the generation on screen (bytes), after the repair (the glow maps are PNG now; the desktop sets were
701 to 732 kB and the phone pairs 71 to 102 kB before it):

| Gen | color | normal | glow | orm | desktop set | phone pair |
|---|---|---|---|---|---|---|
| gb200 | 390,348 | 251,488 | 61,715 | 69,140 | 772,691 | 116,498 |
| gb300 | 399,866 | 256,788 | 61,715 | 66,478 | 784,847 | 114,990 |
| rubin | 381,916 | 213,476 | 58,387 | 95,586 | 749,365 | 118,291 |
| h100 | 394,454 | 314,260 | 51,066 | 12,338 | 772,118 | 84,292 |

The budget share was about 1 MB. `hall-finish.glb` still carries the relief's triangles, since the plan said not to
rebuild that file.

## What the plan, the maps or the site had wrong

- **A vendor wordmark is in the rack level.** `src/scenes/rack.js:710` etches the maker's name on each closed DGX H100
  server's logo strip (mesh `DGX H100 bezel wordmark`, marked `userData.printed`). The bake hides it with every other
  printed mesh, and I looked at the baked DGX picture at full size: the strip is plain. The rack level itself still
  shows it; that is outside this package.
- **Vera Rubin's upper power shelves.** `nvl72-layout.js` puts two 3RU shelves in U39 to U44. The rack level draws one
  3RU shelf across the middle of that span with a 1U supply row above it and an empty lit shell below (the lower group
  is drawn right). The bake follows the layout record by redrawing the upper group from the lower one. `rack.js` is not
  touched.
- **Line numbers in DESIGN sections 5 and 6** are from an older commit: `:562-592` is `:572-604` and `:1330-1342` is
  `:1342-1354` at `3a4654f`.
- **The fiber band.** DESIGN item 5 puts the fibers 0.535 to 0.68 m from the centerline. My face is at 0.538 and the
  LED cubes reach 0.544 on desktop (0.551 on phones), so the first 9 to 16 mm of that band is not empty.
- **The rack's label plate** (`site-signs.js:38-44`, at 0.582 m, y 2.18 to 2.25) now stands 44 mm in front of the
  face on desktop, as it already did on phones. From the aisle it reads as a plate on the top frame; from above or
  the side it reads as hovering (see "Not done"). Not my file.

## Gates

Run at commit `dd84be4` by the first session and again at `fdcdfdb` (after the repair) by the second, against the dev
server on port 47442. The results below are the second run's; the first run's were the same except where noted.
"Baseline record" means the gate outputs another package saved from `3a4654f` before its own changes
(`B-work/gates-before/` in the shared scratch folder); neither session ran the baseline itself, because checking it
out would have changed what the dev server serves.

- `npm run typecheck`: clean.
- `npx vitest run`: 80 files, 1,953 tests pass in one run (1,949 before the repair; 79 files and 1,939 tests at
  `3a4654f`). The first session's first full run had one failure, `campus-blender.test.ts`'s setup hook passing its
  20-second limit while other sessions loaded this PC; the file passed alone and the next full run was clean.
- `blenderCoverage.unconverted` is `[]` and there are no page errors on all four generations, desktop and phone, in
  the power, data and heat layers (24 combinations). In each, the compute racks' face carries the baked pictures
  (`?v=f2`, the glow map with its own 12 levels on desktop and 11 on phones) and the relief is not in the scene.
- `coplanar.mjs`, hall, each generation: exit 0. The same two overlap groups as the baseline record on GB200, GB300
  and Vera Rubin, and the same eight on DGX H100 (six inside the in-row cooler's own mesh). None is a rack front or
  an LED.
- `flows.mjs`, hall: 9,705 flows, 0 inside, 0 off board, 0 floating, 15 scenarios, 0 defects. Same as the record.
- `flights.mjs`, hall: red, 15 of 29 flights through geometry. The same 15 flights as the baseline record.
- `views.mjs desktop all`: red, 9 stops not clear. All 9 are in the baseline record, which has 10 (the tenth, a tray
  level stop, cleared on retry both times). Two are in the hall, both the DGX H100 fan wall behind a pipe; the other
  seven are in the tray level.

## Not done, or not sure

- All 192 racks show the same picture. Only the blinking LEDs differ from rack to rack.
- The fronts are dark through the middle of the rack under the aisle's lights as they are now. I judged detail and
  correctness, not brightness, since package L relights the aisle. Metalness 0.55, glow 1.7 and the glow keep
  schedule were all tuned under the old lights.
- The LEDs are true to the rack level and therefore small: a sled's light pipe is about 2 mm across. Up close the
  compute trays show four points each; from mid-aisle they are fine sparks, not the rows of fat dots the painted
  face had or the clusters in the Unreal stills. Making them larger means changing what the rack level prints
  (`rack.js`, outside this package) or drawing lights the rack level does not have.
- The rack's label plate (`site-signs.js:38-44`) stands 44 mm in front of the face and 32 mm in front of the frame.
  From above or from the side it reads as a plate hovering off the cabinet (`gb300-orbit-top-label.png`). Not this
  package's file; it wants its z brought back to the frame.
- The DGX H100 management switch has a black lead that leaves to the right and stops at the face's edge.
- A phone's one blinking LED to every other rack is a 12 mm cube on a 2 mm LED, so it is the largest light on the
  front. Kept as the first session set it; smaller did not show on a phone screen.
- Each generation visited keeps its decoded pictures and its glow map's own levels in memory (the levels are about
  3 MB of typed arrays on desktop); only the graphics-card copies are let go when another generation is shown.
- Pictures of the data and heat layers were taken for GB300 only. The other three generations were loaded in all
  three layers for page errors and coverage, without pictures.
- `tools/perf.mjs` was not run (left to the director, as the plan says). The views gate was run on desktop only.
- GB200 and GB300 fronts look alike because the rack level draws those two cabinets nearly alike.
- Nothing was done to the storage, control or network rack faces, or to the cabinet bodies. Out of scope.

## Check and repair (12/23/2026)

A second session went over the package as it stood at `877ef97`: its own pictures at the shared cameras (all four
generations in the power layer, GB300 in data and heat, all four on the phone, six more cameras of its own), the
gates, the hall measured in the browser, and the shipped pictures read texel by texel. Found and changed, most
serious first:

1. **The GB200 and GB300 compute trays had no light at all.** The glow map held 78 lit spots: the power shelves'
   LEDs (56), the NVLink trays' jack LEDs (18) and four management port slivers. None was on any of the 18 compute
   trays, which are 60 % of the front, and the phone showed the same. Cause: `rack.js` paints a tray's lit indicators
   as plain color on a face material that does not glow. The rack level's studio light shows them; the aisle does
   not, and the bake's glow pass read emissive only. ("Each tray row shows green points again" in the first notes
   was the power shelves and the switch trays.) The bake now lights the print's green (`#5cf29a`) and amber
   (`#f2b84a`) texels at the color the print gives them. Lit texels: GB200 and GB300 1,025 to 2,056, Vera Rubin
   1,312 to 1,976, DGX H100 350 to 513. The print's light blue marks (`#47cfff`) stay paint: in the hall that hue is
   the data layer's.
2. **The blinking LEDs did not sit on LEDs.** On the NVL72 halls they were at x 0.222 m at each tray's height, the
   rack level's own blinker position. But in the rack level that cube is hidden (a ray from the front meets the
   bezel frame at 0.505 m; the cube is at 0.469), and in the baked picture x 0.222 is the frame's upright on GB200
   and GB300 and a tray's ear on Vera Rubin. So a green cube blinked on bare metal. DGX H100's were right. The bake
   now writes the list of lit green LEDs it finds on the compute trays, the NVLink trays and the servers
   (`hall-rack-front-leds.js`), `rackFrontLedSpots()` returns that list, and the cube is cut to the LED it covers
   (4.5 mm on the trays, where the LED is about 2 mm across and the cube was 7).
3. **The glow maps' LEDs were pale.** Lossy WebP stores color at half resolution: the print's green
   (92, 242, 154) came out near (90, 165, 110) on an LED a few texels across. The glow maps are PNG now. Chromium's
   lossless WebP from a canvas came to 230 kB for the same picture; its PNG is 50 to 60 kB.
4. **The DGX H100's blue locator LED was lit on every cabinet.** The rack level blinks it on one server of four, as
   an operator finding a machine would see. Baked, it was on steady in all 144 cabinets, 54 texels of light blue
   that the hall keys nothing to. The bake leaves blue blinkers dark.
5. **Green bands and stripes from the opening view.** With 0.8 kept at every glow level, the power shelves drew a
   green band across the top and bottom of each cabinet from the opening and high views, and once the compute trays
   were lit, the sled columns ran together into green stripes. The keep now falls off below the 256-texel level
   (decision 9). The opening view shows dark fronts with a sprinkle of green.

Checked and found right: no vendor name or mark in any baked picture (all four color pictures read at 1.5x); the
relief is gone from the scene wherever the pictures load and the face plane is alone at its depth (no z-fighting at
any camera, including grazing and 30 cm away); nothing new mirrors or glares; Vera Rubin and DGX H100 are their own
cabinets, not the GB300's; the power room and the leaf, storage and control racks are untouched; `hall.js` changed
in its import line, `instanced()` and the LED block only; no light, flow, hotspot or label was added.

Pictures: `after/F/check/` in the shared scratch folder (49 at the shared cameras after the repair, 6 orbit views).

