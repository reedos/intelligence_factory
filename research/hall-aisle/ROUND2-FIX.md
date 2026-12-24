# Data hall, second round: faults, and the three layers

12/23/2026, branch `vf/h2-fix`, on top of `6b7e4fd` (the hall as it was judged). "Before the upgrade" below is the
website without the new aisle. "Judged" is `6b7e4fd`. Pictures and numbers are from a production build.

## What changed

1. **The bar across the busway view.** Aisles 1 and 4 have no lighting rail, so their lamps hung from one long strut up
   at the roof steel, and every camera above the rows looked across it. The lamps are now bolted under short strut
   pieces at their own height, with thin wires up to the steel. The strut no longer carries the `printed` mark, so the
   flights check and the flight planner see it. Every part view of every layer was captured on the four generations. Other pieces
   that got in the way of a part:
   - the basket cords at the edge of the containment view: a basket run now steps aside for a camera within 5 m at its
     height or above (it was 2.2 m, 5 m for the front row);
   - the fiber duct across the uplinks view: it steps aside for a camera that hovers 0.7 to 2.5 m over it;
   - the aisle sign cut by the Zoom out button in the containment view: signs step aside once the camera is above them.
   The DGX H100's busway view still has one dark bar. It is the lighting rail of aisle 3, and it was there before the
   upgrade.
2. **Cross-hatch in the shadows.** The shadow filter was 3 texels wide, and faces nearly edge-on to the light showed
   its sampling pattern. It is 1.5 now. Bias and normal bias are unchanged, so contact shadows sit where they did.
3. **The three layers at eye level.** New file `src/scenes/hall-step-back.js`. When a visitor in the aisle picks the
   data or heat layer, the yellow duct, the fibers and the blue cords go grayer and darker by degrees. They never
   vanish. The layer's own lines are drawn over the hose or fiber they run in, wider nearby and thinner far away. The
   power layer keeps the full look of the dressing, and its orange floor band is about six times as strong as judged.
   The DGX H100's fiber runs behind the racks, so nothing crowds its lines and they keep their width to the end of the
   aisle.
4. **Phones, opening view.** In the data and heat layers the pale floor tiles go dark on a phone.
5. **Flights.** The planner has more ways round to try, and only when nothing else is clear: the hall hands it a few
   walkways (`walkways` in `hall.js`, `rounds` in `camera-path.js`). Their stretches are tried as waypoints.
6. **Phones, first step into an aisle.** The aisle's shaders are built one at a time in idle moments after the page has
   opened.
7. **Small ones.** The racks' pin stands on a rack face. No lamp reaches past the end of its row, on any generation.
   The duct and sign items are under 1.

## Measured

Pixels the layer adds at eye level, GB300, and their contrast with what is around them:

| | Before the upgrade | Judged | Now |
|---|---|---|---|
| Power, aisle 2, orange | 77,056 (1.81) | 8,951 (1.77) | 37,514 (2.15) |
| Power, aisle 3, orange | 75,478 (1.78) | 10,622 (1.71) | 44,206 (2.56) |
| Data, aisle 2, lime | 113,924 (2.59) | 5,882 (2.91) | 37,928 (3.78) |
| Data, aisle 3, lime | 90,453 (1.87) | 4,448 (2.83) | 166,663 (3.43) |
| Heat, aisle 2, blue | 15,663 (0.84) | 1,044 (2.19) | 23,180 (0.93) |
| Heat, aisle 2, red | 3,312 (2.48) | 101 (2.47) | 747 (2.48) |
| Heat, aisle 3, blue | 7,340 (1.27) | 1,654 (1.70) | 4,913 (1.09) |
| Heat, aisle 3, red | 6,224 (0.43) | 501 (2.30) | 20,282 (0.82) |
| DGX H100 data, aisle 2, lime | 15,436 (1.57) | 1,480 (3.54) | 18,818 (0.80) |

The pulses move and people walk through, so one capture differs from the next (before the upgrade, aisle 2 on the DGX
H100 gave 23,459 on another run). Part of the earlier lime was the mirror image of the far lines in a black floor.

Phone, opening view, GB300: data lime contrast 3.32 before the upgrade, 3.78 now. Heat blue pixels 4,812 before, 4,521
now (94%).

Desktop opening view against the judged one, all four generations and three layers: brightness within 0.6%. No pin moved (measured on GB300).

Phone, longest frame on the first step into an aisle: 551 to 583 ms before the upgrade, 623 to 657 judged, 20 to 22 now.
With the processor slowed four times, 48 to 51. The hall opens in 8.5 to 8.9 s, against 9.0 before the upgrade.

Flights, failing steps before the upgrade and now. GB200 is `flights.mjs` itself, on both builds. The other three are
from a faster scratch copy of it, which gives the same counts as the original to within a step or two:

| Flight | GB200 | GB300 | Vera Rubin | DGX H100 |
|---|---|---|---|---|
| racks to containment | 4 to 2 | 4 to 2 | 3 to 2 | 10 to 1 |
| busway to racks | 27 to 9 | 27 to 9 | 27 to 9 | 7 to 5 |
| CDU or in-row cooler to facility water | 5 to 1 | 5 to 2 | 5 to 2 | 11 to 2 |
| optics to the next part | 10 to 0 | 15 to 1 | 15 to 1 | 7 to 3 |
| uplinks to leaf | 16 to 2 | 17 to 1 | 17 to 1 | 17 to 10 |
| leaf to spine | 9 to 0 | 9 to 0 | 9 to 0 | 6 to 4 |
| red flights | 15 to 13 | 16 to 15 | 16 to 15 | 16 to 15 |

On GB200 no flight is worse than before the upgrade. On the fast copy two are one step worse, which is within its noise:
GB300 facility water to co-packaged optics (12 to 13) and Vera Rubin copies of the model to uplinks (1 to 2). No flight
goes through a lamp. On GB300 and Vera Rubin the flight from the racks to the containment passes 0.52 m from one, in a
single step where the check asks for 0.82 m.

## Gates on the finished code

| Check | Result |
|---|---|
| `npm run typecheck` | Clean. |
| `npx vitest run` | 83 files, 1,999 tests pass. |
| Loads: 4 generations, 3 layers, desktop and phone | No page or console error, nothing unconverted, 8 lights (4 area lights). |
| `flows.mjs`, the hall | 9,705 flows, 15 scenarios, 0 defects. |
| `coplanar.mjs`, the hall | GB300, GB200, Vera Rubin 2 overlap groups, DGX H100 8. As before the upgrade. |
| `flights.mjs` (`ONLY=hall`) | 13 of 29 red, exit 1. Before the upgrade 15 of 29, the same day on the same PC. |
| `views.mjs desktop all` | 10 stops not clear, exit 1. In the hall only the DGX H100 fan wall (power and heat), as before the upgrade. The other eight are tray-level stops, which this branch does not touch. |

`views.mjs`, and the loads and `coplanar.mjs` on GB300, GB200 and Vera Rubin, were run just before the last two code
commits. Those change only the DGX H100 hall: one lamp fewer at the east end of each aisle, and the strength of its data
lines at eye level. The DGX H100 loads and its `coplanar.mjs`, and every other check, ran on the finished code.

## Counts now

Same method as MERGE.md. Power layer:

| | Before the upgrade | Now |
|---|---|---|
| Desktop GB300, opening | 984 draws, 12,572,305 triangles | 816, 8,936,637 |
| Desktop GB300, in the aisle | 635, 11,670,632 | 662, 8,498,076 |
| Desktop DGX H100, opening | 788, 10,036,397 | 722, 7,842,553 |
| Desktop DGX H100, in the aisle | 568, 9,128,517 | 579, 7,252,045 |
| Phone GB300, opening | 342, 3,221,579 | 309, 2,522,001 |
| Phone GB300, in the aisle | 201, 2,913,640 | 208, 2,215,142 |
| Phone DGX H100, opening | 275, 2,785,919 | 274, 2,202,853 |
| Phone DGX H100, in the aisle | 178, 2,483,988 | 181, 1,902,122 |

Hall textures are unchanged (254.6 MB desktop GB300, 137.5 MB phone).

## Still open

- Most of the red flights were red before the upgrade and still are. The largest are
  facility water to fire detection (16 steps), spine to storage (19) and hot aisle to fan wall (13).
- The DGX H100 flight from the uplinks to the leaf switches still fails 10 steps (17 before).
- On a phone, stepping into an aisle within the first 2 s after the hall opens still stalls about half a second. After
  4 s it does not.
- The orange band and the aisle 2 data lines cover fewer pixels than before the upgrade, though they stand out more.
  Red in the aisle 2 heat view is also below what it was (747 pixels against 3,312).

## Where this meets the other branch

- `src/scenes/hall.js`: the `EYE` values, `walkways` in the returned object, `racksSpot.view.pin`, `key.shadow.radius`.
- `src/scenes/hall-aisle-kit.js`: `stepAside()` and its rules, the lamp hangers and their strut, `stepBack` at the top.
- `src/scenes/hall-aisle-plan.js`: `fittingXs()`. `src/scenes/hall-floor.js`: `tone()`.
- `src/app/stage.js`: `pinAt()`, the `rounds` passed to `planPath`, the phone's idle shader building.
- `src/app/camera-path.js`: the `rounds` option. `src/flow-ribbons.js`: the `near` uniform and shader key `v4`.
