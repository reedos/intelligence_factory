# Hall aisle, package K: hung kit and props

12/22/2026. Branch `vf/kit`, cut from the groundwork commit `3a4654f`. Nothing here is pushed or merged.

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
| `DUCT_BRACKET` | 34 | off every second cabinet roof and each group's last | near |
| `BASKET` | 606 | 3.0 m lengths at `basket.off` 1.06 m, `basket.y` 3.12 m | near |
| `BASKET_BUNDLES` | 496 | black cords and one management-blue bundle in each length | near |
| `BASKET_TRAPEZE` | 44 | two a length, on two rods each to 6.6 m | near |
| `AISLE_SIGN` | 68 | two an aisle at `signXs()`, `sign.y` 2.86 m, lettered on both faces from `signText()` | near |
| `CDU_DOOR` | 272 | the coolant units' lower doors: graphite frame, perforated sheet (a texture), two handles | far, not on phones |
| `AISLE_CART` | 1,562 | aisle 2, 1.25 m along from the technician at the rack, 0.85 m off the centerline | near |
| `AISLE_LADDER` | 472 | aisle 2, at the coolant unit across from the cart | near |

H100 gets lamps, baskets, signs, cart and ladder; no duct and no coolant unit doors. A phone gets the lamps and the
duct's body only (no couplers, no doors, nothing from the near set).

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

Kit alone (counted in the page, GB300 desktop): far 16,792 triangles in 9 draw calls (budget 60,000 and 10); near
75,438 triangles in 26 draw calls (budget 120,000 and 45). GB200 and Vera Rubin are the same. H100: far 968 in 2,
near 78,162 in 24. Phone GB300: far 9,604 in 5, near none. Phone H100: far 968 in 2.

Whole hall, `count.mjs` (draw calls and triangles a frame over every pass):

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

- **The near sign in `hero` is cut by the top of the frame.** The sign at x -3.3 hangs 4 m ahead of the camera at
  2.86 m; the frame's top edge is below it. The far sign reads. Moving it is the plan's `signXs()`.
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
