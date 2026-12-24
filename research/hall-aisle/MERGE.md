# Hall aisle upgrade: the four packages merged (12/23/2026)

Branch `vf/hall`, cut from the groundwork commit `3a4654f`. Nothing is pushed, deployed or merged anywhere else.
The packages' own notes are `L.md`, `K.md`, `F.md` and `B.md` in this folder. This note covers only what the merge
added: where the packages met, what was changed to make them agree, and what the gates say.

## The merges

| Commit | Branch | What it brings |
|---|---|---|
| `411544c` | `vf/light` (L) | Relight, tiled floor with pools of light, tuned mirror |
| `1b6bd87` | `vf/kit` (K) | Strip lamps, yellow fiber duct, baskets, signs, cart, ladder |
| `6685327` | `vf/fronts` (F) | Baked rack fronts with their LEDs |
| `7782c72` | `vf/fibers` (B) | Draped fibers and management cords, the lighter fiber jacket |

All four merged without a conflict. Git joined the four sets of edits to `hall.js` by itself, and the merged file was
read through and run before anything else was done.

## What the merge changed

| Commit | Change | Why |
|---|---|---|
| `fd9a012` | The desktop rack-front pictures are baked again without the flat management leads (`RACK_FRONT_VERSION` `f3`). | B draws those leads in 3D. With both, every lead showed twice. Phones keep the flat leads, because phones draw no fibers. |
| `d00148b` | The rack label plate sits 17 mm out from the rack's middle plane instead of 45 mm, where the baked front is used. | F removed the relief the plate used to sit on, so it floated 44 mm off the face. It is now 4 mm proud of the top bar. |
| `d0eb3cf` | Busways, coolant pipes and cabinet frames are rougher (0.55, 0.55, 0.6), in this hall only. | L's brighter key light made them glare. Copies of the materials are used, so other levels keep their finish. |
| `2187fbf` | The racks part view is one eye-level view from the last cold aisle. The uplinks view (data) starts 1 m higher on the liquid-cooled generations. | See "Part views" below. |
| `f82244f` | Baskets, their bundles and trapezes, the hanger rods and the roof strut carry `userData.printed`. | See "Camera flights" below. |

## Where the packages met

1. **Lamps over pools.** K's strip lamps sit exactly on the lamp grid L's floor picture was drawn for: 40 of 40 lamps
   (44 of 44 on DGX H100) at 0 m offset, in all four aisles. Nothing changed.
2. **Rack face and fibers.** F's face is 0.538 m from the rack's centerline and B's stubs start at 0.537 m. After
   `fd9a012` no flat lead shows behind a 3D cord on GB200, GB300 or Vera Rubin.
3. **Brightness.** Opening frame mean 57.3 on my screenshots (45.2 before; the screenshots include the page's
   buttons, which is why this is not L's 56.6). Aisle hero 63.1 (37.9 before), rack front 68.4 (33.5 before). The
   fronts read well under the new light, so `RACK_FRONT_GLOW` and `RACK_FRONT_GLOW_KEEP` are as F left them.
4. **Glare.** Share of the picture brighter than 245 of 255, groundwork / merged before the fix / after:
   GB300 from behind 0.004% / 0.291% / 0.007%, from the back right 1.207% / 0.409% / 0.022%;
   DGX H100 from behind 0.011% / 0.282% / 0.019%, from the back right 1.074% / 0.508% / 0.036%.
5. **GB200's aqua risers and the duct.** The six risers stand 0.602 to 0.608 m out; the duct's near wall is at 0.62 m.
   No riser touches any kit or fiber piece. B and K both make one opening for each rack. Nothing changed.
6. **Rack label.** Fixed in `d00148b`.
7. **Part views.** See below.
8. **Camera flights.** See below.
9. **The director's decisions** are kept: the opening's brightness, the signs' numbering, and aisle 4 and row 6 bare
   in the data layer.
10. **`tools/look-diff.mjs`** keeps no baseline pictures in the repo. It shoots two builds into folders the caller
    names. There was nothing to reshoot or commit.

## Part views

The racks view used to be worked out by the stage, and with the new kit in the aisle it came out differently by
generation and screen. It is now a fixed view in `hall.js`: the camera stands in the last cold aisle at 1.7 m, 5.5 m
along from the labeled rack, and looks down the row. On GB300, GB200 and Vera Rubin that is (13, 1.7, 7.9) looking at
(7, 1.48, 5.6); on DGX H100 the same view sits 7.3 m further along the row. It is the same on desktop and phone, in the power
and data layers, with the near kit hidden or shown. On a 1280 x 720 window the stage tilts it up a little to keep the
pin clear of the page's buttons; that is the stage's usual behavior.

The aim is 0.22 m below the camera on purpose. The orbit control does not let the camera look up, and lifts any
camera that tries.

The uplinks view (data layer) had its camera at 2.9 m, inside the new fiber duct's height, and the stage pushed it
around. It starts at 3.9 m now on the three liquid-cooled generations. DGX H100 has no duct and is unchanged.

Every other hall part view was compared with the groundwork build, four generations, desktop and phone: all the same
(33 views on GB300 and Vera Rubin, 30 on GB200 and DGX H100).

## Camera flights

`node tools/flights.mjs` with `ONLY=hall`, 29 flights. The groundwork build fails 15 and 14 of them in two runs.
Straight after the merges the hall failed 17 and 17. Leaving parts out of the planner's map one group at a time
showed the cause: the baskets and the thin rods and strut above the aisles, not the lamps or the duct.

Those pieces now carry `userData.printed`, the flag the planner and the gate already skip. That is honest for them:
the rods and wires are 3 to 5 mm thick, the strut sits up at the roof steel, and a basket run is hidden whenever the
camera is at its height within 2.2 m. With the flag the merged build fails 15 and 15, the same 15 names as the
groundwork's first run. The lamps, the duct, the signs, the cart and the ladder are still solid to the planner.

## Gates

| Gate | Result |
|---|---|
| `npm run typecheck` | Clean. |
| `npx vitest run` | 82 files, 1,984 tests pass. |
| Load matrix: four generations x power, data, heat x desktop, phone, reduced motion, plus desktop tiers 1 to 3 | 48 loads, no page error, no console error, nothing unconverted, 8 lights (4 area lights, as pinned). |
| `ONLY_SCENE=2 node tools/flows.mjs` | 9,705 flows, 15 scenarios, 0 defects. |
| `ONLY_SCENE=2 ACCEL=<gen> node tools/coplanar.mjs` | GB300, GB200, Vera Rubin 2 overlap groups, DGX H100 8. The same groups as the groundwork. |
| `node tools/flights.mjs` (`ONLY=hall`) | 15 and 15 red. Groundwork 15 and 14. Same names. |
| `node tools/views.mjs desktop all` | 9 and 10 stops not clear. Groundwork 8 and 9. In the hall only the DGX H100 fan wall is red (power and heat), the same on both. The rest are tray-level stops; see "Left open". |

## Counts

Draw calls and triangles for one frame, groundwork to merged (`site-perf/count.mjs`, power layer):

| | Draw calls | Triangles a frame | Triangles built |
|---|---|---|---|
| Desktop GB300, opening | 984 to 816 | 12,572,305 to 8,932,545 | 4,043,944 to 3,136,788 |
| Desktop GB300, in the aisle | 635 to 670 | 11,670,632 to 8,446,460 | 4,043,944 to 3,329,646 |
| Desktop DGX H100, opening | 788 to 722 | 10,036,397 to 7,842,817 | 3,210,604 to 2,671,228 |
| Desktop DGX H100, in the aisle | 568 to 587 | 9,128,517 to 7,171,023 | 3,210,604 to 2,671,228 |
| Phone GB300, opening | 342 to 309 | 3,221,579 to 2,520,757 | 3,471,529 to 2,770,707 |
| Phone GB300, in the aisle | 201 to 206 | 2,913,640 to 2,212,818 | the same |
| Phone DGX H100, opening | 275 to 274 | 2,785,919 to 2,202,941 | 2,997,829 to 2,414,851 |
| Phone DGX H100, in the aisle | 178 to 179 | 2,483,988 to 1,901,010 | the same |

All inside the budget (desktop in the hall at most +300,000 triangles and +105 draw calls, phones +100,000 and +35,
opening +60,000 and +12). The hall's textures take more memory: 213.8 to 254.6 MB on desktop GB300, 211.3 to 215.3 MB
on the phone.

## Left open

- The flight from the busway to the racks is red on both builds. On the merged build it now ends at the eye-level
  view, and the gate counts 8 of its steps as passing through the roof steel, which is not drawn while the camera is
  that high.
- Two flights that were already red (CDU to facility water, uplinks to leaf) now touch a strip lamp's body first.
- The cabinet frame shares its material with the cabinet roof, so the roofs are rougher too.
- Two tray-level stops come out red more often on the merged build than on the groundwork: `4:power:gpu` on Vera
  Rubin (3 of 3 runs against 1 of 3) and `4:heat:gpuheat` on DGX H100 (2 of 3 against 0 of 3). The camera and the pin
  are the same on both builds. The tray's cooling layer moves through the sight line for a few seconds after the
  view opens, so the result depends on when the gate looks. Nothing in this branch touches the tray level.
- `tools/look-diff.mjs` was not run.
- The Unreal build was not touched. Its part views and looks are separate.

# After the four reviews (12/23/2026)

Four fresh reviews looked at the merged hall: its look at eye level, what a visitor relied on before, the code, and the
cost. Each finding was checked in the browser before anything was changed. The numbers above are the merge's own; the
ones below are the hall as it stands now.

## What changed

**Safe when something is missing**

- The hall opens without its aisle kit when `hall-aisle.glb` cannot be fetched or lacks a part. Before, the visitor was
  left on the level's title screen. The same guard covers the fibers.
- If a three.js update moves the floor's shader hooks, the floor is drawn plain and one error is logged. Before, the
  error was thrown inside the frame and the level never opened.
- A rack picture that fails to load is fetched again on the next visit.
- A pass that draws the scene with one material (contact shading, depth of field) no longer changes what the hall shows.
- No printed picture is over 2,048 pixels on a phone.

**What a visitor relied on**

- Heat layer: the floor is darkened under the cooled-air lines, as seen from the camera. The lines are not brighter.
  Against the floor beside it, the front line now stands out 4.3 to 1 (merge 2.6, groundwork 5.1).
- Racks view, data layer: the floating "replica" labels are hidden while the camera is inside the hall below 2.5 m. They
  come back by degrees above that, and the lamps and duct in front of them step aside by the same share.
- The orange band at the racks' feet is thinner and fainter at eye level. From above it is as strong as it was.
- Rack labels read whole from along the aisle. The cable managers stood 9 cm proud beside them and hid the first letters;
  they now stop just below the label.

**The step into an aisle**

- The aisle's shader programs are built as soon as the hall has opened. A first-time visitor's step into an aisle froze
  the page for about 1.9 s on the merged build. It is now 12 to 28 ms (three runs, empty shader cache; the groundwork
  build takes 665 to 797 ms). Opening the hall itself took 11.7 s in that test against 10.1 s on the groundwork.
- The near set, the baskets, the fibers and the labels fade by degrees instead of appearing in one frame.
- The cart and the ladder are one draw each.

**The look**

- Fibers: each loop is about 6 mm thick instead of 4 (5 mm on Vera Rubin) and hangs deeper, and is drawn with four sides on GB200 and GB300.
  Boots are shorter and thicker. The blue cords droop to a slimmer harness, 17 mm deep instead of 25,
  which is the side seen from along the aisle.
- Status lights are drawn about 2 mm larger all round with a soft edge (`RACK_FRONT_VERSION` `f4`). The smaller copies
  used from far away are averaged more, so the opening view shows no green stripes.
- The floor is lighter and neutral at eye level only. The opening view's brightness is unchanged (mean 56.8, merge 56.8).
- The duct is paler, its lid is crowned, its joints are taller and both ends are capped.
- A basket run ends over its own row's end cabinets, and its cords turn down onto their roofs. They used to be cut off
  in the air 3 m past the row. The cords are five separate strands in a bundle.
- The DGX H100 front no longer shows a loose black cord end beside its switch.

## Things to know

- The front row's basket run is not drawn for a camera within 5 m of it at basket height or above. The view of the first
  coolant unit looks in from just there.
- `hall-aisle-dressing.test.ts` builds the hall with its real files on a desktop and a phone and fails if any part is
  missing. Without it the new guard could hide a missing part.
- To bake the rack fronts with the lights at their true size: `node tools/bake-hall-rack-fronts.mjs ledgrow=0`.


## Gates on the finished code

| Check | Result |
|---|---|
| `npm run typecheck` | Clean. |
| `npx vitest run` | 83 files, 1,997 tests pass. |
| Load matrix, the same 48 loads as above | No page error, no console error, nothing unconverted, 8 lights (4 area lights). |
| `flows.mjs`, the hall | 9,705 flows, 15 scenarios, 0 defects. |
| `coplanar.mjs`, the hall | GB300, GB200, Vera Rubin 2 overlap groups, DGX H100 8. Unchanged. |
| `flights.mjs` (`ONLY=hall`) | 15 of 29 red, twice. The same names as the groundwork. |
| `views.mjs desktop all` | 9 and 10 stops not clear. In the hall only the DGX H100 fan wall (power and heat), as before. The tenth is the tray stop `4:heat:gpuheat`, whose result depends on timing (see "Left open" above). |

## Counts now

Groundwork to now, same method as the table above:

| | Draw calls | Triangles a frame |
|---|---|---|
| Desktop GB300, opening | 984 to 816 | 12,572,305 to 8,936,901 |
| Desktop GB300, in the aisle | 635 to 662 | 11,670,632 to 8,498,052 |
| Desktop DGX H100, opening | 788 to 722 | 10,036,397 to 7,842,817 |
| Desktop DGX H100, in the aisle | 568 to 579 | 9,128,517 to 7,251,949 |
| Phone GB300, opening | 342 to 309 | 3,221,579 to 2,522,089 |
| Phone GB300, in the aisle | 201 to 208 | 2,913,640 to 2,215,134 |
| Phone DGX H100, opening | 275 to 274 | 2,785,919 to 2,202,941 |
| Phone DGX H100, in the aisle | 178 to 181 | 2,483,988 to 1,902,090 |

Hall textures: 254.6 MB on desktop GB300, as merged. 137.5 MB on the phone, down from 215.3 MB.

## Still open after the reviews

- The first opening of the hall is about 1.6 s slower than the groundwork with an empty shader cache.
- The flight from the racks to the hot aisle is rougher than on the groundwork (18 failing steps against 4). It is red
  on both. The flights listed under "Left open" above are not fixed either, nor is the DGX H100 flight from the optics
  to the network, which goes through a lamp.
- All racks of one generation still share one baked picture.
- The cabinets still look evenly lit. No lights were added, by rule.
- The overhead signs still cost about 6 draws that one shared picture would save.
- From some views the far aisle sign sits partly under the Zoom out button.
- The opening floor still shows faint mirrored smudges.
- In the fan wall view one lamp hangs past the end of its row.
- The DGX H100 front's gold mesh is unchanged.

# Round 2 (12/23/2026)

Two branches took up the last judge's list, one for faults and layers (`vf/h2-fix`, notes in `ROUND2-FIX.md`) and one for
the look at eye level (`vf/h2-look`, notes in `ROUND2-LOOK.md`). Both are merged here (`5d280d6`, `6819172`). The first
merged cleanly. The second met it in `hall.js`, `hall-aisle-kit.js` and `hall-rack-fibers.js`.

**What the merge settled**

- **Order on one material.** The aisle's own look goes on first, and the layer's step back (`hall-step-back.js`) over it.
  The other way round, the look would have wiped it out on the fibers. On the duct and the blue bundles it would have hidden it from
  three's program cache, where two materials could then swap looks. `grade()` now adds to a material's key, so either order works there.
- **Strands cut off in the air.** The uplinks view takes a row's duct away, and the new strands that rise into the duct
  stayed, ending above each rack. They now step aside with their row's duct (`ctx.ductSteps`), and are not drawn when
  the kit did not load.
- **Phones.** The split rack uplink, a desktop detail, cost a phone one draw and changed nothing there. It is not made on a phone.
- Two leftovers removed: an unused import, and a material in the step-back list that is never drawn.
- New tests: both changes on one material in either order, the strands going and coming with the duct, and the far
  racks' sides and strands being in the files.

**Checks on the merged code**

| Check | Result |
|---|---|
| `npm run typecheck`, `npx vitest run` | Clean. 84 files, 2,010 tests pass. |
| `flows.mjs`, the hall | 9,705 flows, 15 scenarios, 0 defects, no page errors. |
| `coplanar.mjs`, the hall | GB300, GB200, Vera Rubin 2 overlap groups, DGX H100 8. Unchanged. |
| Loads: 4 generations x 3 layers, desktop and phone; GB300 with reduced motion | No page or console error, nothing unconverted, 8 lights (4 area lights). |
| Opening view against the judged hall, one capture each | Desktop within 0.6% on all four generations and three layers. Phone power layer within 0.9%. Phone data and heat layers 8 to 12% darker, on purpose: the tiles go dark under the lines. |
| `flights.mjs`, `views.mjs`, frame times, the phone's first step into an aisle | Not run on the merged code. |

| Power layer | Draw calls, before the upgrade to now | Triangles a frame |
|---|---|---|
| Desktop GB300, opening | 984 to 819 | 12,572,305 to 8,943,549 |
| Desktop GB300, in the aisle | 635 to 666 | 11,670,632 to 8,644,400 |
| Desktop DGX H100, opening | 788 to 725 | 10,036,397 to 7,847,737 |
| Desktop DGX H100, in the aisle | 568 to 582 | 9,128,517 to 7,257,229 |
| Phone GB300, opening | 342 to 309 | 3,221,579 to 2,522,001 |
| Phone GB300, in the aisle | 201 to 208 | 2,913,640 to 2,215,142 |
| Phone DGX H100, opening | 275 to 274 | 2,785,919 to 2,202,853 |
| Phone DGX H100, in the aisle | 178 to 181 | 2,483,988 to 1,902,122 |

Hall textures are unchanged (254.6 MB on desktop GB300, 137.5 MB on the phone).

**Closed from the lists above:** the lamp past the end of its row, the aisle sign under the Zoom out button, the DGX H100's
gold mesh, the evenly lit cabinets, and the racks that all looked alike.

**To know, and still open**

- The fibers' own cap went from 200,000 to 350,000 triangles, and the tests' limits with it (12,000 to 15,600 for one rack's
  strands, 28 to 360 for a far rack). The hall as a whole is far inside its budget, but the plan's share for the fibers is passed.
- In the data and heat layers the stepped-back fibers read as tan rather than yellow: the warmer yellow and the graying
  add up. The big bundles beside the leaf racks do not step back and stay bright yellow in the heat layer.
- The side racks are darker than Unreal's, Vera Rubin shows too little yellow, and fewer status lights show than in Unreal.
- The rest of what each branch left open is in its own notes.

# Round 3 (12/24/2026)

The last judge's list, on `vf/hall` from `2d8a9f7`. Nothing is pushed or deployed.

| Item | What was wrong | Now |
|---|---|---|
| Lit routes in the data layer | Each lit route was pulled 5 cm toward the camera, through the bundle beside it, and drawn up to 2.6 times wider near by. | In an aisle a route is its own fiber lit: round, clean ends, soft pulses. The fade on the way up out of an aisle has no jump. |
| Heat layer in an aisle | The water's lines ran inside their pipes, behind the duct, the signs and the hung kit. | The lines lie on the pipes, and what hangs in front steps aside. On the opening view the blue reads again, on the phone too. |
| DGX H100 data lines | Too faint at eye level (1.12 times what is beside them). | 3.2 to 3.5 times. |
| Floor at eye level | Scratches, dashes and smears of light. | A honed tile, 96 to 108 of 255 (Unreal's open tiles 108 to 118), with a soft shade under people and the cart, on the phone too. |
| Fiber leads | A loop whose boot pointed up fell back over it and looked cut off (16 of 288 leads on the NVL72 racks, 83 of 576 on Vera Rubin). | Every lead leaves a visible boot at its port. `hall-rack-fibers.test.ts` reads every lead from the files. `FILE_VERSION` 23. |
| Racks | Median of the side racks 22 of 255, status lights 0.0043 of the picture, Vera Rubin's yellow 0.162. | 28, 0.0074 and 0.169. Unreal: 30 (35 on Vera Rubin), 0.0078 and 0.205. |
| Rack labels | The riser hung in front of the letters. | Each label stands on a holder 8 cm out, just behind the riser. All read. |
| The band across the walkers' eyes | The cap's peak hung over the eyes. | The peak stands clear of the brow. Only the caps' vertices changed. Its own commit, so it can be dropped alone. |
| Opening time, empty shader cache | Some 40 shader programs built one after another. | All asked for at once (`warmOpening` in `src/app/stage.js`, for a level with `warmHidden`). Desktop 14.5 s to 6.1 to 8.0 s (live build 11.3 s), phone 4.0 to 4.5 s (live build 12.6 s). First step into an aisle 21 to 31 ms. |

**Checks**

| Check | Result |
|---|---|
| `npm run typecheck`, `npx vitest run` | Clean. 84 files, 2,015 tests pass. |
| `flows.mjs`, the hall | 9,705 flows, 15 scenarios, 0 defects. |
| `coplanar.mjs`, the hall | GB300, GB200, Vera Rubin 2 overlap groups, DGX H100 8. Unchanged. |
| `flights.mjs`, the hall | 13 of 29 through geometry, the same 13 as before. |
| Loads: 4 generations x 3 layers, desktop and phone | No page or console error, nothing unconverted, 8 lights (4 area lights). |
| Opening view's brightness against the judged hall | Within 1.9% everywhere (the largest: Vera Rubin, phone, heat layer). Same cameras. |

| Power layer, GB300 | Draw calls, live to now | Triangles a frame |
|---|---|---|
| Desktop, opening | 984 to 819 | 12,572,305 to 8,950,461 |
| Desktop, in the aisle | 635 to 666 | 11,670,632 to 8,648,336 |
| Phone, opening | 342 to 309 | 3,221,579 to 2,524,305 |
| Phone, in the aisle | 201 to 208 | 2,913,640 to 2,217,446 |

**Still open:** Vera Rubin still shows less yellow and stands a little darker than in Unreal, and its loops, nine points each,
show their corners from under a meter. A rack's strands there are at the file's limit of 15,600 triangles.
