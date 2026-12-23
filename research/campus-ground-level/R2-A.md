# Round 2, package A: light and shade near the ground

Branch `vf/c2-light`, cut from `vf/campus` at 43b2d11. Last code commit 0c7dc49. 12/23/2026.

## What is new

1. **Lamps light what stands beside them** (`campus-lamplight.js`). Walls, cars, people, posts and trunks near a
   lamp or a lit canopy strip take warm light from it. Full strength at eye level; nothing above 25 m of camera
   height or beyond 150 m of orbit distance. Desktop render tiers 0 and 1 only. No shadows. No three.js light is
   added: each material's shader reads a table of the 8 nearest lamps. One lamp's light and its reflection both have
   a ceiling, so a white car under a lamp does not burn out.
2. **Shade at the foot of things** (`campus-footprints.js`, `campus-grounding.js`). Halls, yard equipment, tanks,
   posts, walls and trunks get a soft dark edge where they meet the ground. The outlines are read from the models a
   few milliseconds a frame after the level opens (about 25 frames, 0.4 s here).
3. **Cars and trucks cast a painted shadow**, parked and moving, on paving and on grass.
4. **Crossing shadows darken once.** The pieces are drawn into a half-size picture that keeps the darkest, and that
   picture is laid on the ground once. Phones draw the pieces straight on, as before.
5. **Pools of light are cooler near the ground** and cut to the ground as built. From 40 m up they are unchanged.
   The canopy strips have a pool too, near the ground only.

## Edits to shared files

- `src/app/stage.js`: the import of `soft-focus.js`, and one line at the top of `focusDof()` that tells the level how
  near the ground the camera is.
- `src/app/soft-focus.js`: `NEAR_GROUND` and `nearGroundStrength` added.
- `src/scenes/campus.js`: one import; two lines after `scene.add(lamps(lampItems...))`; `pools` passed to
  `campusGrounding`; the lamp light told of the render tier in `setRenderTier`; `built.nearGround` at the end.

## Measured

RTX 5090, 1580 x 865 picture. Another job was using the same GPU, so the spreads are wide.

GPU ms a frame, median (lowest to highest burst), 14 bursts each, taking turns:

| view | base | this branch | difference, round by round |
|---|---|---|---|
| opening | 3.94 (3.74 to 4.31) | 3.83 (1.59 to 4.05) | -0.17 (-2.46 to 0.26) |
| car park | 3.34 (1.20 to 3.44) | 3.11 (1.57 to 3.48) | -0.07 (-1.60 to 1.79) |
| gate | 2.55 (1.42 to 3.56) | 3.19 (1.30 to 3.64) | +0.53 (-2.26 to 1.85) |

A 12-burst run just before, with the GPU busier, gave opening -0.01, meadow +0.07, car park +0.51, gate +0.88. In
every row the spread is larger than the difference. Read it as: free at the opening, and somewhere between 0 and
0.9 ms at eye level. Main thread time: opening -0.1 ms, car park +0.6, gate +0.1.

Draw calls, base then this branch: opening 288, 287. Meadow 137, 136. Gate 174, 176. Trees 156, 155. 60 m up 269,
268. Phone: opening 173, 172, and the same as base in the other four views.

Triangles: 11,927 of shade (670 on base) and 3,078 of cut pools. At mw=1000 the shade is 14,403. **At mw=5000 it is
29,493, over the budget of 20,000.** None of it is drawn at the opening view.

Opening view, mean color of sky, hills, roofs, three lawn patches, road and pools: within 0.3 of 255 of base, and
base differs from itself by up to 1.1 between two loads. No label moved (14 on desktop, 6 on a phone).

## Tried and dropped

- **A fixed set of real point lights.** 8 lights at zero strength cost about 0.35 ms at the opening view and 0.43 ms
  in the car park, always. The shader term cost about nothing at the opening and 0.03 ms in the car park.
- **The stage's ambient occlusion pass for low cameras** (radius 1.2 m). It took 1.4 to 2.4 ms more a frame than
  base, against 0.2 to 0.9 without it. On top of the new foot shade it added little, and it turned the far hills
  behind the halls black.
- **A flat pool sheet 32 cm up.** It put a bright sock on every pole foot and a stripe across plinths.
- **An even grey for the shade.** In a warm pool it turned pavers orange. It now keeps some of the sky's blue.

## Left, and not sure

- mw=5000 is over the shade budget (above).
- Near the unit substations the power layer's own glow is drawn over the shade and hides most of it.
- Trunk shade on open lawn can hardly be seen.
- A 1 pixel pale line shows at the foot of a kerb in a pool from 1 m away, with a few light specks between blades.
- Equipment pads lower than 0.47 m keep the pool as it falls on them; higher ones no longer get one.
- At the office entrance the paving beside the plinth is still a little orange.
- One load, of several, had a single 0.7 s frame while the feet were worked out. Three repeats had 28, 35 and 53 ms.
- The first full test run failed in 9 files with a crashed worker while the machine was loaded. With 4 workers all
  2,054 passed.
