# Package F: the compute racks' fronts in the data hall

Branch `vf/fronts`, cut from `3a4654f`. Written 12/22/2026. Nothing here is pushed, merged or deployed.

## What changed, in one paragraph

A compute rack seen from the cold aisle used to show a painted face (dark slats and rows of green dots) behind a
290,000-triangle relief of slats. It now shows a picture of the site's own rack level (scene 4, "The rack"), taken
straight on with the pulled tray pushed home: the management switch and its blue leads, the power shelves, the
compute trays, the NVLink switch trays, or the four DGX H100 servers. One set of pictures per generation, baked by a
script in the repo. The relief is no longer drawn where the pictures are in use. The blinking status LEDs sit on LEDs
the rack level actually has, 1 mm in front of the face.

## Files

| File | What |
|---|---|
| `tools/bake-hall-rack-fronts.mjs` | The bake. New. |
| `public/textures/hall/rack-front-<gen>-{color,normal,glow,orm,color-m,glow-m}.webp` | 24 pictures, four generations. New. |
| `src/scenes/hall-rack-fronts.js` | Loader: `preloadRackFronts`, `rackFrontMaps`, `rackFrontLedSpots`, `glowMipLevel`. Was a placeholder. |
| `src/scenes/hall.js` | Three places: the import line, `instanced()` (the relief is skipped when the baked front is in use), and the rack LED block. |
| `src/scenes/hall-rack-fronts.test.ts` | 10 unit tests. New. |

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
- **glow**: emissive materials and the rack level's own blinkers, lit steady.
- **orm**: roughness in G, metalness in B (the two channels three.js reads), ambient occlusion in R. Half size.

What it leaves out, by rule: every mesh marked `userData.printed` (rail numbers, labels, and the DGX H100 bezel's
wordmark), the flows and their halos, the studio floor, the power-draw markers, the pulled tray's extended copy, the
patch fibers with their boots, cable managers and straps (package B draws fibers in front of the face), and anything
transparent. The run prints what it left out, what it toned, what it seated and how many texels are lit.

"Seating" the pulled tray: the rack level shows one compute tray, one NVLink tray, or one DGX server pulled out, which
leaves a hole in a straight-on picture. The bake redraws that band from a second render with the camera moved by one
tray pitch (NVL72), or by eight rack units (DGX H100), so a neighbor's closed front fills the slot.

Options: `tone=site` keeps the trays' champagne (see decisions); `rubintop=site` reproduces the rack level's Vera Rubin
upper shelves as drawn (see plan errors); `emboss=0` turns the emboss off; `phonefibers=1` leaves the fibers in the
phone picture (tried and rejected); `list=1` prints every mesh with its verdict.

Two runs do not produce byte-identical files: a few texels differ, probably the rack level's turning fans. Bump
`RACK_FRONT_VERSION` in `hall-rack-fronts.js` after any rebake that ships. It is `f1` and has never been published.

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
   dots. Each smaller level is now the average of four texels pulled 0.8 of the way toward the brightest. I tried
   0.55 (no visible gain from the opening view) and 0.8 (each tray row shows its LED from there). It overstates an
   LED's footprint at a distance on purpose; if the opening view looks too busy after the relight, lower
   `RACK_FRONT_GLOW_KEEP`. Built once at load on a 2D canvas: about 20 to 30 ms for the desktop picture and 5 to 8 ms
   for the phone picture in Node on this PC. Not timed on a phone.
10. **LEDs**: same count as before (three a rack on desktop, one on every other rack on phones). Cubes of 7 mm on
    desktop and 12 mm on phones (they were 22 mm), brightness factor 2.2 (was 3), each on a tray's or server's own LED
    position from the layout modules, back face 1 mm in front of the face plane.
11. **No pop.** `preloadRackFronts()` is awaited in the hall's preload, before the hall is built. `rackFrontMaps()`
    returns null until every picture of the set has decoded, and the hall then keeps the painted face and its relief.

## Numbers

Counted with `site-perf/count.mjs desktop,phone gb300,h100 power opening,aisle` at commit `dd84be4`.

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

Download for the generation on screen (bytes):

| Gen | color | normal | glow | orm | desktop set | phone pair |
|---|---|---|---|---|---|---|
| gb200 | 390,696 | 251,590 | 8,264 | 68,776 | 719,326 | 98,030 |
| gb300 | 400,238 | 256,876 | 8,264 | 66,478 | 731,856 | 96,598 |
| rubin | 381,720 | 213,430 | 9,898 | 95,586 | 700,634 | 101,946 |
| h100 | 394,454 | 314,260 | 5,024 | 12,338 | 726,076 | 70,622 |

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
  LED cubes reach 0.546 on desktop (0.551 on phones), so the first 11 to 16 mm of that band is not empty.
- **The rack's label plate** (`site-signs.js:38-44`, at 0.582 m, y 2.18 to 2.25) now stands 44 mm in front of the
  face on desktop, as it already did on phones. It reads as a plate on the top frame. Not my file.

## Gates

Run at commit `dd84be4` against the dev server on port 47442. "Baseline record" means the gate outputs another
package saved from `3a4654f` before its own changes (`B-work/gates-before/` in the shared scratch folder); I did not
run the baseline myself, because checking it out would have changed what my dev server serves.

- `npm run typecheck`: clean.
- `npx vitest run`: 80 files, 1,949 tests pass (79 and 1,939 at `3a4654f`, plus this package's file of 10). The
  first full run had one failure, `campus-blender.test.ts`'s setup hook passing its 20-second limit while other
  sessions loaded this PC; the file passed alone (22 tests) and the second full run was clean.
- `blenderCoverage.unconverted` is `[]` and there are no page errors on all four generations, desktop and phone, in
  the power, data and heat layers.
- `coplanar.mjs`, hall, each generation: the same two overlap groups as the baseline record on GB200, GB300 and Vera
  Rubin, and the same eight on DGX H100 (six inside the in-row cooler's own mesh). None is a rack front or an LED.
- `flows.mjs`, hall: 9,705 flows, 0 inside, 0 off board, 0 floating, 15 scenarios, 0 defects. Same as the record.
- `flights.mjs`, hall: red, 15 of 29 flights through geometry. The same 15 flights as the baseline record.
- `views.mjs desktop all`: red, 9 stops not clear. All 9 are in the baseline record, which has 10 (the tenth, a tray
  level stop, cleared on retry this time). Two are in the hall, both the DGX H100 fan wall behind a pipe; the other
  seven are in the tray level.

## Not done, or not sure

- All 192 racks show the same picture. Only the blinking LEDs differ from rack to rack.
- The fronts are dark through the middle of the rack under the aisle's lights as they are now. I judged detail and
  correctness, not brightness, since package L relights the aisle. Metalness 0.55, glow 1.7 and the 0.8 glow keep
  were all tuned under the old lights.
- The DGX H100 management switch has a black lead that leaves to the right and stops at the face's edge.
- Pictures of the data and heat layers were taken for GB300 only. The other three generations were loaded in all
  three layers for page errors and coverage, without pictures.
- `tools/perf.mjs` was not run (left to the director, as the plan says). The views gate was run on desktop only.
- GB200 and GB300 fronts look alike because the rack level draws those two cabinets nearly alike.
- Nothing was done to the storage, control or network rack faces, or to the cabinet bodies. Out of scope.
