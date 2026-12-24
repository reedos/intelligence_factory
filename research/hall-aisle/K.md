# Hall aisle, package K: hung kit and props

12/22/2026. Branch `vf/kit`, cut from the groundwork commit `3a4654f`. Nothing here is pushed or merged.

Checked by a second pass on 12/23/2026, which changed two things (the duct's brackets, the west sign's place). The
sections below are kept current; "Second pass" at the end says what was checked, changed and left.

## What the package is

| File | What it is |
|---|---|
| `tools/blender/build-hall-aisle.py` | Draws every part and writes `tools/blender/hall-aisle.blend` and `public/models/hall-aisle.glb`. Self-contained, CPU, a few seconds. |
| `tools/blender/hall-aisle.blend` | The Blender record (162,666 bytes). |
| `public/models/hall-aisle.glb` | The compressed model, 89,940 bytes, loaded as `models/hall-aisle.glb?v=5`. |
| `src/scenes/hall-aisle-kit.js` | Places the parts from `hall-aisle-plan.js` and `ctx`. Replaces the groundwork's placeholder. |

Rebuild:

    "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P tools/blender/build-hall-aisle.py
    node tools/compress-models.mjs public/models/hall-aisle.glb

then raise the `?v=` in `preloadAisleKit()`.

## The pieces

Sixteen parts, one mesh per material, each drawn once and instanced. Triangles are per piece.

| Part | Triangles | Where | Set |
|---|---|---|---|
| `AISLE_LAMP` (body, diffuser) | 22 | every `fittingXs()` of every aisle, underside at `fitting.y` 3.52 m; every second one dimmer (the plan's `pool`) | far |
| `KIT_ROD` | 12 | lamp wires (3 mm), sign wires (3 mm), basket rods (5 mm) | near |
| `KIT_BAR` | 12 | the 41 mm strut the outer aisles' lamps hang from, its top at 6.6 m | near |
| `DUCT_RACK_A`, `DUCT_RACK_B` | 42 | one 0.6 m length over each rack, with the bay its riser passes through; B is the mirror for rows that face the other way | far |
| `DUCT_PLAIN` | 22 | the lengths past coolant units and row ends | far |
| `DUCT_JOINT` | 10 | a coupler every 2.0 m, moved off any riser's bay | far, not on phones |
| `DUCT_OUTLET` | 8 | a small spout under each riser's bay | near |
| `DUCT_BRACKET` | 34 | off every second cabinet roof and each group's last | far (was near until the second pass) |
| `BASKET` | 606 | 3.0 m lengths at `basket.off` 1.06 m, `basket.y` 3.12 m | near |
| `BASKET_BUNDLES` | 496 | black cords and one management-blue bundle in each length | near |
| `BASKET_TRAPEZE` | 44 | two a length, on two rods each to 6.6 m | near |
| `AISLE_SIGN` | 68 | two an aisle at `signXs()`, `sign.y` 2.86 m, lettered on both faces from `signText()` | near |
| `CDU_DOOR` | 272 | the coolant units' lower doors: graphite frame, perforated sheet (a texture), two handles | far, not on phones |
| `AISLE_CART` | 1,562 | aisle 2, 1.25 m along from the technician at the rack, 0.85 m off the centerline | near |
| `AISLE_LADDER` | 472 | aisle 2, at the coolant unit across from the cart | near |

H100 gets lamps, baskets, signs, cart and ladder; no duct and no coolant unit doors. A phone gets the lamps and the
duct on its brackets only (no couplers, no doors, nothing from the near set).

No light is added: the lamps' diffusers are a `MeshBasicMaterial`, no lamp is tagged `LUMINAIRE`, none sits in
`Hall overhead light rails`. Checked in the page: four `RectAreaLight`s, two groups tagged `LUMINAIRE`.

Colors: the duct is `#b5911f` when lit, the bundles black and management blue `0x2f6fb5`, the cart's coil the fiber
jacket's yellow. Everything else is galvanized, aluminium, grey, black or white. No aqua. No vendor name or logo
anywhere, in geometry or in a texture. The only words are the signs', from `signText()`.

## Where it departs from the plan, and why

1. **Coolant unit doors are in `far`, not `near`.** In `near` they would vanish above 5.9 m and from outside, and the
   units would change face between views. They cost 6,528 triangles in three draw calls. Phones get none.
2. **The duct is 0.23 m wide, not 0.24.** Its rack-side wall stands 0.62 m from the row's centerline with the lid
   flush there, because GB200's six aqua risers on row 2 stand 0.602 to 0.608 m out (critic's note). The aisle side is
   as planned.
3. **One opening a rack.** The site draws one riser a rack at `riserOf()`; the duct has one bay there. The Unreal
   build has two.
4. **The duct glows a quarter of its own yellow** (`emissiveIntensity` .26 on a darker base). The hall is lit from
   above only and the duct is seen from below; without it the underside drew black. Lit, the two add up to the
   plan's yellow. It is not a light and lights nothing.
5. **The lamps' channel is satin grey, not the hall's bare aluminium**, which mirrored the rail lights above it as
   white bars with black edges in the `high` view.
6. **Hangers move off what crosses overhead.** Basket rods at -0.45, 5.55 and 11.55 would pass through the facility
   mains; they stand at -0.27, 5.27 and 11.47. Lamp wires at -9.35 and -0.65 moved to -9.45 and -0.27. A raycast of
   every rod and wire against the hall's other geometry finds no hit, on all four generations.
7. **Lamp wires end on what is really above them.** Under a length of the old rail: in its housing (6.5 m). In a gap
   between lengths: on the feed strip (6.612 m). Past the rail's ends: on the crossbeam (7.095 m). Aisles 1 and 4 have
   no rail, so their lamps hang from a strut of the kit's own.
8. **Three things make a piece step aside** (it is drawn at a millionth of its size until it may come back; see
   `stepper()` and `stepAside()`):
   - *A floating label showing behind it.* The data layer stands stage numbers and replica names over row 6's roof
     edge, 2.6 to 3.4 m up. Aisle 4's lamp at x -5.6 lay exactly on the `pp` and `dp` part views' sight lines to the
     numbers, row 6's duct hid them from the floor, and its basket cut the replica names. While those labels show,
     aisle 4's lamps, wires, strut and signs and row 6's duct, basket, cords, trapezes and rods are not drawn. The
     coolant unit doors stay. The other way to settle this is to move the labels in `hall.js`, which is not this
     package's file.
   - *A lamp within 1.0 m of the camera* (back at 1.2 m). The `uplinks` part view stands 0.67 m from one.
   - *A row's basket run under a camera that hovers within 2.2 m of it, from 2.97 m up* (back at 2.6 m, or below
     2.77 m). The `uplinks` part view looked through row 3's basket at the roofs it is about. From the
     floor nothing changes.

## Numbers

Kit alone (counted in the page, GB300 desktop), since the second pass moved the brackets: far 20,056 triangles in 10
draw calls (budget 60,000 and 10); near 72,174 triangles in 25 draw calls (budget 120,000 and 45). GB200 and Vera
Rubin are the same. H100: far 968 in 2, near 78,162 in 24. Phone GB300: far 12,868 in 6, near none. Phone H100: far
968 in 2. (As first built: far 16,792 in 9, near 75,438 in 26, phone GB300 far 9,604 in 5.)

Whole hall, `count.mjs` (draw calls and triangles a frame over every pass), as first built; the rows after the second
pass are in its section at the end:

| Form | Generation | View | Draw calls before | after | Triangles a frame before | after | Triangles built before | after |
|---|---|---|---|---|---|---|---|---|
| desktop | gb300 | opening | 984 | 1,011 | 12,572,305 | 12,622,681 | 4,043,944 | 4,136,174 |
| desktop | gb300 | aisle | 635 | 730 | 11,670,632 | 11,946,330 | 4,043,944 | 4,136,174 |
| desktop | h100 | opening | 788 | 794 | 10,036,397 | 10,039,301 | 3,210,604 | 3,289,734 |
| desktop | h100 | aisle | 568 | 637 | 9,128,517 | 9,364,923 | 3,210,604 | 3,289,734 |
| phone | gb300 | opening | 342 | 347 | 3,221,579 | 3,231,183 | 3,471,529 | 3,481,133 |
| phone | gb300 | aisle | 201 | 206 | 2,913,640 | 2,923,244 | 3,471,529 | 3,481,133 |
| phone | h100 | opening | 275 | 277 | 2,785,919 | 2,786,887 | 2,997,829 | 2,998,797 |
| phone | h100 | aisle | 178 | 180 | 2,483,988 | 2,484,956 | 2,997,829 | 2,998,797 |

The view pass alone, after: desktop gb300 opening 341 calls / 3,706k (was 332 / 3,689k), aisle 233 / 3,479k (was
201 / 3,388k); desktop h100 opening 266 / 2,921k (264 / 2,920k), aisle 199 / 2,695k (176 / 2,617k). A desktop frame
draws the hall in several passes (shadow, mirror, view, ambient occlusion), which is how 35 kit draws become 95 more
calls in the aisle view.

Texture memory the counting script reports for the hall, mip levels included: desktop gb300 213.8 MB in 69 textures
before, 220.8 MB in 74 after (the perforation tile and four sign faces, 7.0 MB); desktop h100 139.0 MB in 68 before,
145.7 MB in 72 after (four sign faces); phones unchanged (211.3 MB and 136.5 MB). Geometry memory: desktop gb300
102.3 to 102.5 MB, h100 75.7 to 75.8 MB, phones unchanged.

Download: one new file, 89,940 bytes. Textures, all drawn in the page on a desktop and none on a phone: one 256 x 256
perforation tile and four 1024 x 320 sign faces, about 5.5 MB of texture memory before mip levels.

## Gates

Run 12/22/2026 in this folder against `http://127.0.0.1:47444`, with `IFX_GATE_GPU=1`. "Baseline" is the same
tool run against the shared server on 47433, which serves `3a4654f`.

| Gate | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx vitest run` | pass: 79 files, 1,939 tests |
| Page errors | none: four generations on desktop and on the phone path |
| `blenderCoverage.unconverted` | `[]`: four generations on desktop and on the phone path |
| Lights | four `RectAreaLight`s, two `LUMINAIRE` groups, as before |
| `ONLY_SCENE=2 node tools/flows.mjs` | pass: hall, 9,705 flows, 0 inside, 0 off board, 0 floating, 15 scenarios, 0 flow defects |
| `ACCEL=<gen> ONLY_SCENE=2 node tools/coplanar.mjs` | exit 0 on all four. It lists 2 overlap groups on gb200, gb300 and rubin and 8 on h100; the baseline lists the same 2 (gb300) and 8 (h100). None names a kit part. |
| `node tools/views.mjs desktop all` | **red, and red at the baseline**: 8 stops not clear over six scenarios. Six are in scene 4 (`4:power:gpu`, `4:data:gpu`, `4:data:c2c`; the hall is scene 2), which this package does not draw into. Two are the H100 hall's fan wall (`2:power:fanwall`, `2:heat:fanwall`, blocked by a pipe-steel mesh at 65%). Baseline, the two scenarios I ran: `h100-air-1gw` the same three stops, `gb300-dc-liquid` the same one. The other four scenarios were not run at the baseline. |
| `ONLY=hall node tools/flights.mjs` | **red, and red at the baseline.** Baseline: 14 of 29 flights through geometry. This branch: 17 of 29 on the first run, 15 of 29 on a second run of the same code. See below. |
| Kit's own check (`tools/_kviews.mjs`, untracked scratch) | no part view of the hall moves with the kit hidden, with the far set only or with everything shown: 33 views, four generations, 1920 x 1080 |

Flights in the hall. The planner reports "found no clear path" on most failing flights before and after, and two
runs of the same code fail different sets, so this gate does not hold still in the hall.

- Failing at the baseline (14): power busway→racks, racks→containment, cdu→fwater, fanwall→optics, optics→network;
  data dp→uplinks, uplinks→leaf, leaf→spine, spine→storage; heat overview→cdu, hotaisle→fanwall, fanwall→fwater,
  fwater→fire, fire→riser.
- Failing on this branch in both runs and not at the baseline (3): power containment→cdu, data runways→optics
  (skims a mesh, 0.29 of 0.45 clear), data optics→racks (view blocked 5.47 ahead, of 5.52 clear). In none of them is
  the first thing hit a kit part.
- Failing on this branch in the first run only: power cdu→fwater (first hit a strip lamp's body; it fails at the
  baseline on another mesh) and power fwater→fanwall.
- Passing on this branch in both runs, failing at the baseline: data spine→storage.
- data uplinks→leaf fails at the baseline on a mesh it skims; on this branch the first thing in its way is a basket's
  cord bundle. That flight goes from 3.39 m over one aisle to eye level in the next, across two ducts and two baskets.
  The gate tests the recorded path against the hall with every piece at home; in the flight itself a basket run within
  2.2 m of a camera above it is not drawn (item 8).

## Pictures

In `<VF>/after/K/`. Shared cameras from DESIGN section 4.

- GB300 power: `gb300-power-open`, `-hero`, `-aisle3`, `-row6`, `-rack`, `-cart`, `-high`, `-part-cdu`, `-part-racks`
- GB300 data: `gb300-data-open`, `-hero`, `-rack`, `-row6`, `-part-uplinks`
- GB300 heat: `gb300-heat-open`, `-hero`, `-rack`, `-row6`
- GB200, Vera Rubin, H100: `<gen>-power-open`, `-hero`, `-row6`
- Phone: `gb300-phone-open`, `h100-phone-open`
- Every part view of the GB300 hall after the kit, nine to a sheet: `_parts-gb300-after-1.png` to `-4.png`

## Not finished, or not sure

- ~~The near sign in `hero` is cut by the top of the frame.~~ Settled in the second pass: the west sign hangs 5.95 m
  in (`sign.inset` in `hall-aisle-plan.js`), and the whole blade is in the frame.
- **Sign wording.** The signs use the site's numbers (`02 COLD AISLE, ROWS 2 | 3`). The Unreal build letters its
  aisles. An owner's call.
- **Data layer, aisle 4 and row 6.** With the labels up, that aisle has no lamps or signs and that row no duct or
  basket (item 8). It is a whole run missing, not a hole in one, but it is a difference between layers.
- **`uplinks` part view.** Row 3's duct now crosses the bottom of the frame with the risers passing through its bays.
  The roofs and the pin are clear. Worth a look when the part views are repaired.
- **`racks` part view (power).** Row 6's duct and basket cross above the rack tops; the rack fronts and the pin are
  clear. Its sight line passes about 1.5 cm under the basket's floor. DESIGN section 9 already has this view down for
  repair.
- **Basket runs end open**, at x -10.2 (1.8 m short of the partition) and 0.2 m short of the rows' east end. No end
  caps or drops were drawn.
- **The near set is about 75,000 triangles**, more than the 60,000 an overlay of the flight planner's map carries, so
  the map rebuilds once when the near set first shows in a visit.
- **Flights.** See the gate above: the hall's flights were red before this package and are red after it, with a
  different set of flights failing.
- `tools/perf.mjs` was left to the director, as asked.

## Scratch left in the folder, untracked

`tools/_kcheck.mjs` (page errors, coverage, the kit's triangles and draw calls by group, lights, a raycast of every
rod), `tools/_kviews.mjs` (does the kit move a part view) and `tools/_kparts.mjs` (contact sheets of every part view,
kit hidden and shown) are this package's. `tools/_pshot.mjs` was there before. Nothing outside the package's own files
was changed.

## Second pass, 12/23/2026

A fresh check of the package as built (`26cd48f`): its own pictures, counts and gate runs, the diff read against the
plan's rules, and two fixes. Pictures are in `<VF>/after/K/check/` (the shared cameras, four generations, three
layers, the phone, seven part views) and `<VF>/after/K/check/orbit/` (cameras the first pass did not use). The
shared-camera set, the part views and the orbit views of the aisles, the signs and the rise were taken after the
fixes; the close-ups (`orbit/c-*`) and `orbit/powerroom` date from just before them and show pieces the fixes did not
move. The gate logs of this pass are in `<VF>/after/K/check/_logs/`.

### Changed

1. **The duct's brackets are drawn wherever the duct is** (`78fa775`). They were in `near`, which a phone, a desktop
   on a render tier without multisampling and any camera above 5.9 m never draw, so there the duct hung 0.32 m over the cabinet roofs
   on nothing (plain in the phone's `row6` and `hero`). The 96 brackets (3,264 triangles, one draw call) are now in
   `far`. That puts `far` at its share's limit of 10 draw calls on a desktop.
2. **The west sign of each aisle hangs 5.95 m in, not 3.9 m** (`5a0b202`): `sign.inset` in
   `src/scenes/hall-aisle-plan.js`. From the `hero` camera only the sign's lower edge was in the frame; now the whole
   blade is, 6.1 m ahead, in the gap between the third and fourth fittings, as the reference aisle's sign hangs. The
   east sign stays at 4.0 m (`aisle3` already read it whole). **This file is outside the package's own list.** It is
   the shared record of places; `signXs()` is read only by `hall-aisle-kit.js`, and no other `vf/` branch had
   committed a change to the file when this was done, so it should merge clean. The signs' wires still clear what
   crosses overhead (they go through `clearX`), and a box test of the moved signs against the rest of the kit finds
   only their own wires.

Nothing else in the repo was changed. The model was not rebuilt (`?v=5` stands).

### Checked, and found as the notes above say

- The branch's diff against `3a4654f` is the five files listed at the top (plus, now, the one line of the plan).
- The committed model is what the committed script draws: rebuilt in a scratch folder with Blender 5.2, the script
  gives the same 31 part-and-material meshes and the same 3,724 triangles; the model holds no image or texture.
- Every kit instance's box against every other opaque triangle of the hall, four generations and both phone
  paths: the only contacts are the intended ones (the doors over the units' own leaves and old handle, the risers
  through the duct's bays, the lamp wires ending in the old rails' housings). The cart stands 0.61 m and the ladder
  0.58 m from aisle 2's centerline.
- Lights: the page's list of lights is the same eight objects as at `3a4654f`, four of them `RectAreaLight`s, and
  two `LUMINAIRE` groups.
- Outside the data hall nothing differs: pictures of the power room and the partition from this branch and from
  the baseline server differ by one pixel, and by the moving flow pulses.
- The signs read from both ends at their new place (`orbit/sign-w`, `orbit/sign-w-eastface`).
- H100 has no duct and no dark doors; a phone has no near piece.
- No part view's framing moves with the kit hidden, far only, or all shown (`tools/_kviews.mjs`: 33, 30, 30 and 33
  views on gb300, h100, gb200 and rubin).

### Numbers after the second pass

`count.mjs desktop,phone gb300,h100 power opening,aisle` against 47444; "before" is `<VF>/before/counts.md`.

| Form | Generation | View | Draw calls before | after | Triangles a frame before | after | Triangles built before | after | View pass before | after |
|---|---|---|---|---|---|---|---|---|---|---|
| desktop | gb300 | opening | 984 | 1,014 | 12,572,305 | 12,632,473 | 4,043,944 | 4,136,174 | 332 / 3,689k | 342 / 3,709k |
| desktop | gb300 | aisle | 635 | 730 | 11,670,632 | 11,946,330 | 4,043,944 | 4,136,174 | 201 / 3,388k | 233 / 3,479k |
| desktop | h100 | opening | 788 | 794 | 10,036,397 | 10,039,301 | 3,210,604 | 3,289,734 | 264 / 2,920k | 266 / 2,921k |
| desktop | h100 | aisle | 568 | 636 | 9,128,517 | 9,364,915 | 3,210,604 | 3,289,734 | 176 / 2,617k | 199 / 2,695k |
| phone | gb300 | opening | 342 | 348 | 3,221,579 | 3,234,447 | 3,471,529 | 3,484,397 | 326 / 3,222k | 332 / 3,234k |
| phone | gb300 | aisle | 201 | 207 | 2,913,640 | 2,926,508 | 3,471,529 | 3,484,397 | 185 / 2,914k | 191 / 2,926k |
| phone | h100 | opening | 275 | 277 | 2,785,919 | 2,786,887 | 2,997,829 | 2,998,797 | 259 / 2,786k | 261 / 2,787k |
| phone | h100 | aisle | 178 | 180 | 2,483,988 | 2,484,956 | 2,997,829 | 2,998,797 | 162 / 2,484k | 164 / 2,485k |

Against the budget (triangles built, and meshes drawn once a pass): desktop inside the hall +92,230 triangles and
+35 meshes of the upgrade's +300,000 and +105; the opening view +20,056 and +10 of +60,000 and +12; a phone +12,868
and +6 of +100,000 and +35. Texture memory is as first built (desktop gb300 220.8 MB, h100 145.7 MB; phones
unchanged from the baseline).

### Gates, run again on `5a0b202`

| Gate | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx vitest run` | pass: 79 files, 1,939 tests, 79 s on a quiet PC. Run while three browsers were also rendering, one file failed (`campus-blender.test.ts`: its 20 s `beforeAll` timed out); alone it passes in 57 s. A load problem of the test, not of the kit. |
| Page errors | none: four generations on desktop, gb300 and h100 on the phone path, three layers on gb300 |
| `blenderCoverage.unconverted` | `[]` on all six |
| `ONLY_SCENE=2 node tools/flows.mjs` | pass: 9,705 flows, 0 inside, 0 off board, 0 floating, 15 scenarios, 0 flow defects |
| `ACCEL=<gen> ONLY_SCENE=2 node tools/coplanar.mjs` | exit 0 on all four; the same 2 overlap groups (gb200, gb300, rubin) and 8 (h100) the baseline lists, none a kit part |
| `node tools/views.mjs desktop all` | red, and red at the baseline: the same 8 stops as the first pass (six in scene 4, the H100 hall's fan wall twice). Baseline run again for `h100-air-1gw`: the same three stops. |
| `ONLY=hall node tools/flights.mjs` | red, and red at the baseline: 17 of 29 on this branch, 15 of 29 at the baseline (one run each; a first baseline run crashed in the tool after 36 s). See below. |

Flights, over the first pass's runs and these (two baseline runs, three of the branch). Two flights fail on the
branch every time and never at the baseline: power containment→cdu (1 of 67 steps skims an unnamed mesh, 0.14 of 0.32
clear) and data runways→optics (3 of 73 steps, 0.29 of 0.45). One fails at the baseline every time and never on the
branch: data spine→storage. Power fwater→fanwall failed in two of the three branch runs. In power cdu→fwater and data
uplinks→leaf, which fail both before and after, the first thing in the way is now a kit part (a strip lamp's body; a
basket's cords). The planner reports "found no clear path" on these. Tried, and ruled out: with the 312 hanger rods
and wires hidden from the planner and from the gate (a temporary flag, not committed), the same 17 flights fail with
the same numbers, so the hairline hangers are not what closes the paths; the lamps, baskets and ducts are. The
flights that cross rows above the cabinets have less clear air than before. That is the plan's kit at the plan's
places; easing it is the planner's business (`stage.js`) or the director's call, not a move of one piece.

### Found and left

1. **`uplinks` part view (data) is more cluttered than before.** Row 3's duct crosses the lower third of the frame
   as a broad yellow bar over the front edge of the tinted roofs. The pin, the risers and most of the roofs are
   clear, and the risers do pass through the duct there, but it is a plainer picture than the one at `3a4654f`.
   Hiding the duct for a hovering camera would be a worse pop than the baskets'. The view's camera is the hall's
   (`hall.js` hotspot `uplinks`, 2.9 m asked, 3.39 m after the orbit's limit) and `part-views.js`: tried by hand, a
   camera 0.5 m higher (`-1.2, 3.9, -7.0` to `4.5, 3.2, -4.9`) puts the duct lower and thinner and keeps the pin.
2. **Orbiting up in an aisle pops the baskets.** Item 8 above says that from the floor nothing changes, which is
   true, but a visitor who drags the view upward from eye level crosses 2.97 m with a basket run 0.74 m to either
   side, and both runs vanish at once (`orbit/rise-2.90` against `orbit/rise-3.10`). A lamp within a meter does the
   same. It reads as a cutaway, and the rule is what keeps the `uplinks` and `containment` views clear, so it stays;
   a rule that also knew where the camera looks could spare the plain orbit, but `viewWatch` passes only its place.
3. **The near set appears and goes at 5.9 m and at the hall's edge** (the groundwork's thresholds): signs, cart,
   ladder, baskets and wires come and go together there (`orbit/rise-5.50` against `orbit/rise-6.10`).
4. **Data layer, aisle 4 and row 6** are without their kit while the labels show, as the notes say. From the opening
   view it does not show; at eye level in aisle 4 that aisle looks as it did before the package.
5. **Flights**, above.
6. **Closeness.** The pieces are all there and in the right places, and `hero`, `rack` and `row6` are plainly nearer
   the reference stills than before. Up close the duct is a plain box (no molded lid or fingers) in a deeper yellow
   than the reference's pale one (the plan's #b5911f), the lamps are thin bars, and the basket runs end open in the
   west cross aisle.
7. **Phone.** Lamps hang without wires (3 mm wires would be under a pixel there) and the coolant units keep their
   old louvered fronts, so a phone and a desktop show different unit doors.
8. **The ladder casts a shadow** though its rails are thin (DESIGN rule 9 keeps thin parts out of the shadow pass).
   It stands still, so the shadow does not shimmer; without one it would look afloat. Left as built.
9. **H100 and the shared `aisle3` camera.** That hall's rows are longer, so the camera stands inside the row and the
   east sign is above its frame. The sign is at the plan's place; the camera is GB300's.

### Scratch

The second pass added nothing to the folder. Its own scripts and trial pictures were in the session scratchpad
(`<VF>/work-Kcheck/`) and are deleted; the pictures and logs named above are kept.
