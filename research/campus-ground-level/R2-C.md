# Round 2, package C: vehicles

12/23/2026. Branch `vf/c2-cars`, cut from `vf/campus` at `43b2d11`.

The judge said the cars and the truck were smooth toy shapes with no windows, lamps or wheel arches. This package
replaces what a low camera sees. The view from the air and phones draw what they drew before.

## What was built

**The models.** `tools/blender/build-campus-vehicles.py` makes three cars and a truck from numbers: a saloon, a small
SUV, a pickup, and a tractor with a box trailer. No make, badge, word or livery. Only one half of each is stored and
the site mirrors it, so the file (`public/models/campus-vehicles.glb`) is 413 KB. A phone does not download it.
Run the script, then `node tools/compress-models.mjs public/models/campus-vehicles.glb`, then raise the `?v=` number
in `campus-blender-vehicles.js`.

- A car body is one skin with real wheel arches, a crease under the door handles, and a domed nose and tail. On it:
  lamps that wrap round the corners, grille and intakes, door, bonnet and boot lines, handles, mirrors with glass,
  wipers, a blank plate, wheels with tires, paired spokes and brake discs.
- The truck keeps the outline of the old one, so the far truck and the near truck are the same shape. New on it:
  a windscreen with pillars, door and sleeper windows, grille, lamps, mirrors, steps, mudguards, landing gear, side
  and rear underrun bars, trailer posts, rear doors with rods and hinges.

**By distance** (`src/scenes/campus-vehicles.js`). Within 30 m a car is the detailed one (about 17,000 triangles).
From 30 to 240 m it is a plain version of the same body (about 2,000, fewer than the old car's 2,800). Beyond that it
is the old car. A truck is detailed within 300 m. A level changes only past an 8 percent margin, so nothing flickers.
Tiers 2 and up draw the old cars.

**Glass.** Each window works out what is behind it: seats and headrests in a dark cabin, or the sky seen through a
far window. No glass is see-through in the renderer's sense, so there is no sorting and no extra draw.

**Paint.** The reflections were the sky's alone, so the lower half of a door shone like the top half. Now a
reflection that points down is dark, like paving, and the body darkens near the ground. The stage's stock reflection
is amber all round the horizon; on the vehicles it is toned toward this campus's mauve.

**Lamps.** Moving vehicles' lamps are lit: small bright units behind a dim cover, so they glare like lamps and not
like glowing blocks. Parked cars' lamps are off. The light streaks are as they were.

**Shadows.** Every vehicle still casts into the sun's map as the old car or truck, whatever is drawn for it. The shade
under them belongs to package A and reads the same meshes as before.

## Edits to shared files

- `src/scenes/campus.js`: two imports; one more entry in `preload`; the two `movers(...)` calls for cars and trucks
  are now held in `carTraffic` and `truckTraffic`, their groups are named, and `campusVehicles(...)` is called right
  after them; `setRenderTier` tells the vehicles too.
- `src/scenes/campus-blender.test.ts`: the new file in the list of models, and one new test.
- `stage.js` was not touched.

## Counts

Draw calls / triangles a frame, GB300, against `vf/campus`.

| View | Desktop | Base | Difference |
|---|---|---|---|
| opening | 288 / 12,484,476 | 288 / 12,484,476 | none |
| meadow | 139 / 5,275,213 | 137 / 5,251,743 | +2 / +23,470 |
| gate | 175 / 7,321,301 | 174 / 7,382,701 | +1 / -61,400 |
| trees | 156 / 7,539,451 | 156 / 7,539,451 | none |
| helicopter, 60 m | 273 / 12,021,274 | 269 / 12,125,834 | +4 / -104,560 |
| car park | 170 / 7,678,491 | 165 / 7,631,893 | +5 / +46,598 |
| car park aisle | 156 / 5,547,501 | 152 / 5,351,941 | +4 / +195,560 |
| beside a car | 154 / 5,235,997 | 150 / 4,983,751 | +4 / +252,246 |

Phones: every row the same as the base.

## Frame time

GPU milliseconds a frame, median of eight interleaved rounds (lowest to highest round), RTX 5090, shared PC.

| View | Base | This branch | Median difference |
|---|---|---|---|
| opening | 1.58 (1.57 to 1.64) | 1.63 (1.62 to 1.70) | +0.05 |
| car park | 1.41 (1.19 to 2.54) | 1.49 (1.25 to 3.39) | +0.07, spread larger than the difference |
| car park aisle | 0.88 (0.87 to 1.07) | 0.94 (0.93 to 1.59) | +0.06, spread larger than the difference |
| beside a car | 0.91 (0.90 to 2.50) | 1.06 (1.02 to 3.18) | +0.16, spread larger than the difference |

After that run the opening view was changed to draw nothing of this package at all. A second run on a busier PC (six
rounds) gave 3.99 on the base and 3.88 here, with a spread larger than the difference. The governor holds tier 0 at
60 frames a second.

## Opening view

Eight patches (sky, low sky, ridges, three of ground, hall roofs, car park) are within 0.6 of 255 of the base in every
color, which is what two pictures of the base differ by. All 31 pieces of text sit at the same pixel.

## Tried and dropped

- Glossier glass and paint alone: the low sun threw glints the size of street lamps. The glint is now held below the
  level where glow starts, so the surfaces can be smooth.
- Lamps as one lit block: the glow hid the whole nose.
- Seats as egg shapes: from the front two headrests looked like a pair of eyes. They are padded blocks now.
- Doubling every far vehicle in the opening view: harmless to the picture, but pointless. Dropped.

## Left open

- `tools/coplanar.mjs` can print one or two more groups than the base, named "beyond the near vehicles" over "Moving
  cars" or "Moving trucks". Those are two meshes that share the vehicles between them; only one of the two is ever
  drawn for a given frame. It depends on where the camera is when the tool reads the scene. The tool still exits 0.
- Moving cars are all the old pearl white, because the far car is.
- From 240 m the far car is one shape for all three styles. The change is a few pixels.
- Wheels do not turn. The old ones did not either.
- A cabin shows the sky's tone through its far window, not the actual cars and trees behind it.

## The check (12/23/2026)

A second pair of eyes went round every body style, low and high, near and far, and rode beside the moving ones.
The counts and times above were taken before these repairs. The new ones are below.

**Found and repaired**

- From a low camera you could look over a tire, through the car, and see grass and sky on the far side. The wheel
  wells now have an inner wall, and the pickup's bed has a wheel housing.
- Smooth paint and rear glass showed a mesh of dots where the edge of a canopy's shadow crossed them. The shadow
  filter turns its samples by a different angle in every pixel. On the vehicles the samples now stand still, so the
  edge is a plain soft one.
- The saloon's lower intake had a stepped outline. It is one rounded opening now, with a painted lip under it.
- The lamps lay so close to the skin that slivers of paint cut through them. They sit a few millimetres prouder.
- The SUV had a stub of red panel beside each tail lamp, outside its frame, and an intake that stood above the
  cladding. The stub is gone and the intake is inside the cladding.
- Every set of vehicles was sent to the graphics card again on every frame, parked cars included. A set that holds
  only parked cars is now sent when it changes. Sets with a moving car still go every frame. There is a test for it.

**Counts after the repairs**, GB300 desktop, against `vf/campus`. The opening view and all five phone views are the same as the base.

| View | This branch | Base | Difference |
|---|---|---|---|
| meadow | 139 / 5,275,757 | 137 / 5,251,743 | +2 / +24,014 |
| gate | 175 / 7,323,633 | 174 / 7,382,701 | +1 / -59,068 |
| trees | 156 / 7,539,451 | 156 / 7,539,451 | none |
| helicopter, 60 m | 273 / 12,025,834 | 269 / 12,125,834 | +4 / -100,000 |
| car park | 170 / 7,658,657 | 165 / 7,606,967 | +5 / +51,690 |
| car park aisle | 156 / 5,558,009 | 152 / 5,351,941 | +4 / +206,068 |
| beside a car | 155 / 5,256,445 | 150 / 4,983,751 | +5 / +272,694 |

The most draws the car park can add, by the way the meshes are split, is 6. That needs one truck within 300 m and
another beyond it, both in the picture.

**GPU time after the repairs**, milliseconds a frame, eight interleaved rounds, other work on the GPU throughout.

| View | Base | This branch | Median difference |
|---|---|---|---|
| opening | 3.77 (1.67 to 4.21) | 3.63 (2.96 to 4.12) | -0.09, spread larger than the difference |
| beside a car | 0.90 (0.90 to 0.95) | 0.98 (0.97 to 1.35) | +0.07, slower in 8 of 8 rounds |
| car park aisle | 1.32 (0.94 to 2.33) | 1.19 (0.91 to 2.31) | -0.03, spread larger than the difference |
| car park | 3.28 (1.69 to 3.43) | 3.11 (2.11 to 3.41) | +0.13, spread larger than the difference |

Processor time is 0.1 to 0.2 ms a frame more near the car park. Placing the moving vehicles each frame is the cost.
The table's run read the GPU through the "disjoint" flag, because on this busy PC it threw away nearly every reading
of the fast views.

**Not repaired**

- Door and flap lines are thinner than a pixel beyond about 12 m and break into dashes there.
- A dark car in the shade under a canopy is nearly black from close up.
- The moving cars are all pearl white.
