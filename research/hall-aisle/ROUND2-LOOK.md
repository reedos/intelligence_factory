# Hall aisle, round 2: the look at eye level (12/23/2026)

Branch `vf/h2-look`, cut from the judged hall `6b7e4fd`. Nothing is pushed or deployed. The aim was the cold aisle
at eye level: make it stand beside the Unreal hall. "Before" below is the judged hall; "website before" is the site
before any hall aisle work.

## Why the Unreal frame looks like a photograph and ours looked like a model

In Unreal most of the frame is dark, and the light has a reason to be where it is. The rack is black, its trays sink
into shadow toward the middle and the floor, and only the things that face the lamps are bright: the fiber, the metal
lips, the white boots, the status lights. Ours lit every surface about equally. The frames were a pale steel blue, the
trays a flat mid gray, and the yellow a lemon color as bright at the bottom of a rack as at the top, running as an
unbroken wall down the aisle. Every rack was the same rack, every loop hung the same way, and the ladder, the cart and
the duct each had one flat color. A photograph also has a wide spread of darks. In the side racks the median pixel was
49 of 255 on ours and 30 on Unreal's, so nothing could glow because nothing around it was dark.

## What changed

Everything is scaled by the aisle visitor's share (`v.eye`: 1 below 2.5 m inside the hall, 0 from 2.9 m up and
outside), so the opening view draws as it did.

1. **Rack fronts.** `rackFront()` in `hall-aisle-look.js` shades the baked fronts: light falls off down the rack, to
   its sides and into the gaps between trays, and at a grazing angle. Frames and managers are near black. Status lights
   keep their brightness, have a small halo, and are given back the light they lose when smaller than a pixel. It is a
   shader change; there is no new rack-front picture.
2. **Yellow.** The jacket is now Unreal's warmer yellow. Black manager fingers part the bundles, the bundles have dark
   hollows where the loops join, and far racks carry their own loops and fingers.
3. **Blue.** The management bands are narrower and darker, a navy instead of a bright blue.
4. **Rack to rack.** Each rack and each tray has its own tone, some trays sit slightly pulled out, the lights differ,
   and there are four variants of the fiber set.
5. **Fibers.** Droop differs from loop to loop, loops leave the boots straight, and the jackets are rougher, so there
   is less plastic shine. Strands stand behind each riser up into the duct's outlet. The uplink's jacket is slimmer
   only in the length before its rack.
6. **Other pieces.** The duct darkens in its corners and is lit from the aisle's side. Baskets, bundles and signs
   darken at their edges. The ladder's rails are orange and the cart carries a red box.
7. **DGX H100.** The gold mesh has visible depth and falls off down the rack; its frames went from steel blue to near
   black.

## Numbers

Same camera (aisle hero, power layer), measured on the page's own screenshots, so the site's buttons are included.

| | GB300 before | GB300 now | Unreal | Rubin before | Rubin now | Unreal |
|---|---|---|---|---|---|---|
| Yellow, share of the side racks | 0.192 | 0.138 | 0.143 | 0.241 | 0.186 | 0.244 |
| Yellow, share of the frame | 0.142 | 0.109 | 0.120 | 0.166 | 0.134 | 0.181 |
| Yellow, median hue (degrees) | 51.9 | 43.2 | 42.6 | 51.8 | 44.0 | 42.6 |
| Yellow, median RGB | 143,129,43 | 156,125,46 | 171,136,55 | 146,132,45 | 168,137,55 | 170,136,54 |
| Blue, share | 0.067 | 0.049 | 0.053 | 0.047 | 0.033 | 0.031 |
| Blue, median value | 0.49 | 0.36 | 0.33 | 0.47 | 0.35 | 0.31 |
| Green lights, share | 0.0043 | 0.0034 | 0.0085 | 0.0039 | 0.0029 | 0.0058 |
| Frame mean (0-255) | 69.4 | 56.7 | 63.1 | 73.6 | 60.5 | 69.7 |

GB200 matches GB300 on both builds to within 0.004 on every share. Side-rack brightness at the 5, 25, 50, 75 and 95
percent marks, GB300: before 1, 11, 49, 90, 163; now 3, 6, 17, 54, 156; Unreal 4, 13, 30, 62, 158.

Vera Rubin's yellow share was right before and is now too low. The likely cause is the new fingers covering more of the
bundles there; I did not measure that separately.

## The opening view

24 pictures (four generations, three layers, desktop and phone): mean brightness within 0.50 percent of the judged
hall. On GB300 every number pin is present and none moved, in all layers, desktop and phone. The pins on the other
three generations were not measured.

## Gates, on `83c13f8`

| Gate | Result |
|---|---|
| `npm run typecheck` | clean |
| `npx vitest run` | 84 files, 2,005 tests, all pass |
| `ONLY_SCENE=2 node tools/flows.mjs` | 9,705 flows, 15 scenarios, 0 defects, no page errors |
| `tools/coplanar.mjs`, hall | GB300 2, GB200 2, Vera Rubin 2, DGX H100 8 overlap groups, the same counts as the judged hall |
| Loads | 4 generations x 3 layers on desktop, phone and reduced motion, no errors |

Some tests were changed along with the code, because they held the old shape: the far rack's bounds, the triangle caps
(see below), the variant limit and the loom's tolerance. A pass there says the new shape is consistent, not that the old limits
still hold.

## Counts and budget

| View | Website before | Now | Budget (calls, triangles) |
|---|---|---|---|
| Desktop GB300 opening | 984 calls, 12,572,305 | 819 calls, 8,943,813 | +12, +60,000 |
| Desktop GB300 aisle | 635, 11,670,632 | 666, 8,644,376 | +105, +300,000 |
| Desktop Vera Rubin aisle | 635, 11,013,000 | 666, 7,984,840 | +105, +300,000 |
| Desktop DGX H100 aisle | 568, 9,128,517 | 582, 7,257,133 | +105, +300,000 |
| Phone GB300 opening | 342, 3,221,579 | 310, 2,524,393 | +12, +60,000 |
| Phone GB300 aisle | 201, 2,913,640 | 209, 2,217,438 | +35, +100,000 |

Hall textures are 254.6 MB on desktop and 137.5 MB on a phone, as in the judged hall. Eight lights, as before. The
fibers' own cap went from 200,000 to 350,000 triangles in the hall; the hall as a whole is still under the budget. The fiber files
grew by about 265 KB together (`hall-racks*.glb` and `.png`).

Frame time, judged hall and this one shot in turn, six rounds, median: desktop GB300 opening 11.0 to 11.5 ms, aisle
9.15 to 10.1 ms; Vera Rubin opening 7.45 to 7.85, aisle 6.45 to 6.85; phone opening 5.0 to 5.65, aisle 3.7 to 3.4.
Another builder's browser was running, so read these as rough. The desktop aisle costs about 10 percent more.

## Still different from Unreal

- The side racks' middle tones are too dark now: median 17 against Unreal's 30.
- Vera Rubin has too little yellow (above).
- Fewer green lights show: 0.0034 of the frame against 0.0085, and fewer than before the change.
- Unreal's bundles above the racks are fatter, and its duct is lighter and warmer on the side.
- Unreal keeps some steel blue on the cabinet headers and stiles. Ours are black.
- Seen close, a few leads take a steep or wavy path. In each Vera Rubin variant one lead of 144 still touches
  something in the generator's own clearance check.
- Unreal's floor glow and its lamps over the racks were not part of this list.
- DGX H100 has no Unreal frame in the published folder I compared with, so it was judged against the old build only.

## Where this meets the other builder's work

- `hall.js`: `riserJacket` beside `fiberJacket`, and `fiberPath` splits the rack-to-leaf route at 2.5 m.
- `hall-aisle-kit.js`: the tint and grade block.
- `hall-rack-fibers.js` and `hall-rack-fiber-plan.js`: caps, jacket colors, the loom. `FILE_VERSION` is 21.
- `public/models/hall-racks*.glb` and `.png` are generated. On a conflict, do not merge them: take this branch's, or
  bake them again from the merged plan.
- `hall-rack-fibers.test.ts` and `hall-aisle-dressing.test.ts`: the caps.
