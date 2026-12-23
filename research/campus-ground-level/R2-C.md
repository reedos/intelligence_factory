# Round 2, package C: vehicles

12/23/2026. Branch `vf/c2-cars`, cut from `vf/campus` at `43b2d11`.

The judge said the cars and the truck were smooth toy shapes with no windows, lamps or wheel arches. This package
replaces what a low camera sees. The view from the air and phones draw what they drew before.

## What was built

**The models.** `tools/blender/build-campus-vehicles.py` makes three cars and a truck from numbers: a saloon, a small
SUV, a pickup, and a tractor with a box trailer. No make, badge, word or livery. Only one half of each is stored and
the site mirrors it, so the file (`public/models/campus-vehicles.glb`) is 408 KB. A phone does not download it.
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

Nine patches (sky, low sky, ridges, three of ground, hall roofs, car park) are within 0.6 of 255 of the base in every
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
