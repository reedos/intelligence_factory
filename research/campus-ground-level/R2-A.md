# Round 2, package A: light and shade near the ground

Branch `vf/c2-light`, cut from `vf/campus` at 43b2d11. Built to 0c7dc49, then checked and repaired by a second agent
to c878068. 12/23/2026. Numbers below are from the repaired code.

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

## What the check found and changed

- **Straight dark lines across open grass.** The lawns and mounds were read as things standing on the ground. Skipped.
- **Orange sparks on the car park's stall lines.** White paint in a pool went past the glow threshold. Pale ground now
  takes less of the pool.
- **The pools had gone dim, not only cooler**: the road under a lamp lost about 40% of its light, the grass 60%. The
  strength was raised. They are now about a fifth dimmer than base and cooler.
- **A hard dark patch at the transformer crew's feet**, from shade buried under gravel. What is covered is now cut away.
- **The shade picture was never freed** when the level was rebuilt. It is now.
- **mw=5000 was over the shade budget** (29,493 triangles). Pieces that share an edge are joined: now 9,887.
- **Opening the level took about a second longer on a first visit** (longest frame 3.6 to 4.4 s on base, 4.5 to 6.2 s
  here), all of it compiling the longer shaders. They are now made in the background once the camera is below 120 m,
  and the lamp light fades up when they are ready: about 1.4 s after a straight cut to the ground (a flight down was not timed).
  The compile time while opening is now the same as base.

## Edits to shared files

- `src/app/stage.js`: the import of `soft-focus.js`, and one line at the top of `focusDof()` that tells the level how
  near the ground the camera is.
- `src/app/soft-focus.js`: `NEAR_GROUND` and `nearGroundStrength` added.
- `src/scenes/campus.js`: one import; two lines after `scene.add(lamps(lampItems...))`; `pools` passed to
  `campusGrounding`; the lamp light told of the render tier in `setRenderTier`; `built.nearGround` at the end.

## Measured

RTX 5090, 1580 x 865 picture. Other jobs were using the same GPU, so the spreads are wide.

GPU ms a frame, this branch less base, median of the round-by-round differences (lowest to highest):

| view | run 1, 16 rounds | run 2, 14 rounds | last code, 12 rounds |
|---|---|---|---|
| opening | -0.11 (-2.07 to 2.26) | +0.01 (-1.78 to 0.65) | -0.14 (-1.96 to 1.11) |
| car park | +0.26 (-1.05 to 1.83) | +0.08 (-0.50 to 0.87) | +0.21 (-1.08 to 0.99) |
| gate | +0.07 (0.04 to 0.76) | | |
| meadow | +0.05 (0.01 to 0.06) | | |
| hall foot | | +0.08 (-0.56 to 0.19) | |

Phone, 6 rounds: opening +0.01, meadow +0.02, gate +0.02. At the opening and in the car park the spread is larger than
the difference, so those two are "about nothing" and "a few tenths", not exact.

Main thread: +0.1 to +0.2 ms. One run showed about +1 ms; a later one with each page opened twice did not, and two
copies of the same page differed by up to 0.1 ms at the median, so that run is put down to the busy PC.

Draw calls, base then this branch: opening 288, 287. Meadow 137, 136. Gate 174, 176. Trees 156, 155. 60 m up 269,
268. Phone: opening 173, 172, and the same as base in the other four views. The main picture alone draws 5 more calls
at the gate and 2 more in the meadow and trees; fewer elsewhere in the frame make up for it.

Triangles of shade: 6,274, at mw=1000 6,693, at mw=5000 9,887, on a phone 4,379. The whole frame has fewer triangles
than base in all five desktop views. On a phone it has 4,145 more near the ground.

Opening view, mean color: sky, hills and lawns within 0.1 of 255 of base, roofs 0.3. The parts with moving power flows
differ by up to 2, as they do from one moment to the next.

## Tried and dropped

- **A fixed set of real point lights.** 8 lights at zero strength cost about 0.35 ms at the opening view and 0.43 ms
  in the car park, always. The shader term cost about nothing at the opening and 0.03 ms in the car park.
- **The stage's ambient occlusion pass for low cameras** (radius 1.2 m). It took 1.4 to 2.4 ms more a frame than
  base, against 0.2 to 0.9 without it. On top of the new foot shade it added little, and it turned the far hills
  behind the halls black.
- **A flat pool sheet 32 cm up.** It put a bright sock on every pole foot and a stripe across plinths.
- **An even grey for the shade.** In a warm pool it turned pavers orange. It now keeps some of the sky's blue.

## Left, and not sure

- The side of a low slab or kerb that faces away from a lamp is now nearly black (the substation yard's edge).
- The substation's gravel is still sand yellow. That is two real lights, the same on base.
- Trees, the fence, the meadow and the tanks look much as they did.
- Near the unit substations the power layer's own glow is drawn over the shade and hides most of it.
- Trunk shade on open lawn can hardly be seen.
- A 1 pixel pale line shows at the foot of a kerb in a pool from 1 m away, with a few light specks between blades.
- Equipment pads lower than 0.47 m keep the pool as it falls on them; higher ones no longer get one.
- The orange paving at the office entrance is not a lamp's pool. It is the power layer's own glow, and was left alone.
- Working out the feet costs about 130 ms in all, spread over the first frames after the level opens.
- A level opened with a cold cache still has one frame of several seconds. That is on base too.
- The first full test run failed in 9 files with a crashed worker while the machine was loaded. With 4 workers all
  2,059 passed on the last code.
