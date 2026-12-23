# Campus at ground level: package H, horizon and sky

Written 12/22/2026. Branch `vf/campus-sky`, cut from `3a4654f`. Nothing here is pushed or merged.

## What the campus had

The horizon was one ring, 100 m tall, with three sine waves for an outline. The copy on screen was the
Blender one (`RIDGE` in `site-construction.glb`, 160 segments, 640 triangles), not the 480-segment ring in
the code: the provenance pass swapped the code ring for it. The sky was the shared three-color dome from
`kit.js` with nothing in it to say where the light came from, and one flat sprite cloud drifted across it.

## What it has now

All of it is in `src/scenes/campus-atmosphere.js`; `campus.js` only calls it.

**Horizon (`campusHorizonPlan`, `campusHorizon`).** One unlit mesh, still named
`Illustrative distant ridgeline`, holds three ridge lines and a tree line.

- The three ridges stand in the band the old ring filled, from 550 m inside the ring's radius to 700 m
  outside it (2,950 m to 4,200 m from the campus center on the base campus). Nothing is inside 2 km.
- Each outline is seven octaves of periodic noise round the circle (six for the farthest), so it closes on
  itself with no seam and does not repeat inside one turn. The nearest ridge is the roughest.
- Each ridge farther out is taller, paler and bluer: body colors `#18262f`, `#2a3a52`, `#44506e`, mixed
  toward a haze color by 30, 52 and 70 percent. The haze color is cool away from the key light and warmer
  toward it, so the ridges take the same light as the sky.
- The tree line is a dark green band 6 m to 22 m tall along the foot of the nearest ridge, in clumps with
  gaps between them. It is cut where the transmission corridor leaves the site, and between clumps it
  sinks 2 m under the ground so that no face lies flat on the ground plane.
- The mesh is 18,400 triangles on a desktop and 7,200 on a phone (half the segments, no canopy row).
- It is unlit (`MeshBasicMaterial`, vertex colors, no fog), so it needs no Blender provenance and the
  provenance pass leaves it alone.

**Sky (`campusSkyDome`).** Still a `SphereGeometry` named `Campus sky`; `sky()` in `kit.js` is unchanged
and the other levels still use it.

- The same blue-hour gradient as before (`#081a3b`, `#254675`, `#9b807a`).
- A warm glow low on the key light's side. The direction comes from `CAMPUS_KEY_LIGHT`, the same vector
  the sun light uses, and a test holds the two together.
- A slightly cooler, darker band low on the opposite side.
- Thin cloud bands between about 1 and 25 degrees of elevation, drawn from a 128 by 128 noise texture made
  in code. They follow bearing and elevation, so they read as long streaks at every camera. They drift
  about 0.03 degrees of bearing a second, under a pixel a second on a desktop screen, the two layers
  against each other, and do not move under reduced motion.
- A few faint stars high on the dark side, never smaller than about a pixel so they do not flicker.
- Below the horizon the dome fades to the fog color, so the ground's far edge has nothing bright behind it.
- The dome is drawn round the camera, not round the campus center. See "A fault this fixed" below.
- Phones get one noise read in place of two, no stars, and cloud at 70 percent of the desktop's strength:
  a phone held upright shows about twice the height of sky, and the same bands led the picture there.

**The sprite cloud is gone.** The bands in the sky do its job from every angle, and it was a flat card that
showed as one from the side. The campus opening view draws one call fewer.

**Fog and the environment map are unchanged.** The sky's low band already matches the fog color, so no
tone match was needed.

## Numbers

Counted with the package's counting script on the base GB300 campus, before (`3a4654f`) and after.

| View | Desktop calls | Desktop triangles | Phone calls | Phone triangles |
|---|---|---|---|---|
| Opening, before | 338 | 15,310,218 | 170 | 4,462,020 |
| Opening, after | 337 | 15,345,736 | 170 | 4,468,580 |
| Meadow, before | 202 | 9,308,220 | 89 | 1,495,822 |
| Meadow, after | 202 | 9,343,740 | 89 | 1,502,382 |
| Gate, before | 274 | 13,411,340 | 119 | 3,398,848 |
| Gate, after | 274 | 13,446,860 | 119 | 3,405,408 |
| Trees, before | 243 | 13,758,632 | 110 | 3,731,826 |
| Trees, after | 243 | 13,794,152 | 110 | 3,738,386 |
| Helicopter, before | 305 | 14,317,418 | 121 | 3,591,546 |
| Helicopter, after | 305 | 14,352,938 | 121 | 3,598,106 |

Built triangles went from 5,711,364 to 5,729,124 on a desktop (+17,760) and from 4,634,020 to 4,640,580 on
a phone (+6,560). A desktop frame gains about 35,520, twice the mesh, because the soft focus depth pass
draws the ridges a second time. That is over the 20,000 the plan allowed the sky at eye level; it falls to
17,760 wherever package S turns the depth pass off near the ground. No new draw call, no new light, and
one new small texture, the noise tile. The renderer's texture count stayed at 69 on a desktop (the sprite
cloud's texture went as the tile came); on a phone it read 61 before and 62, 60 and 62 on three runs
after, so that count moves by one or two between runs and says little.

## Checks on the last code commit (`942f3e3`), 12/22/2026

- `npm run typecheck`: clean. `npx vitest run`: 80 files, 1,956 tests, all passed. 17 of them are new, in
  `src/scenes/campus-atmosphere.test.ts`.
- Coplanar gate (campus, GB300): one overlap group, `[mesh-2, Campus concept architecture]`, 165 square
  meters at ground level. The unchanged site reports the same group, so it is not from this package.
- Pin collisions, desktop: 213 states, 0 failures.
- Flows, campus only: 15 scenarios, 0 flow defects, no page errors.
- Views, desktop, every stop: 8 stops not clear, all inside the hall or the rack (levels 2 and 4), none on
  the campus. The same 8 stops fail on the unchanged site at `3a4654f`.
- A sweep of 49 cameras round the campus, from eye level to far out, on the base campus, the H100, Rubin
  and GB200 builds, the 1 GW air-cooled campus, the 10 MW campus, the battery-backed site and the
  six-hall campus, on desktop and phone sizes: no black or blown frame and no page error.

## A fault this fixed

On a campus with more than two halls the camera can zoom out past the old sky dome. The dome then showed
from outside as a black faceted hole in the middle of the picture. The new dome is drawn round the camera,
so the camera cannot leave it. Checked on the six-hall campus
(`?mw=1380&accel=gb300&power=ac415&cooling=liquid&site=colossus2&stage=3`).

## Things the plan and the audit had wrong, or did not say

- The ridge on screen was the Blender copy, as above. The special case for it in
  `site-blender-construction.js` (line 91) and the `RIDGE` part in the GLB are now unused. They were left
  alone. Whoever next exports the site to Unreal should know the ridge there still comes from that part.
- The stage's clearance map ignores a solid as "surroundings" only when it is under 2 percent as tall as
  it is wide and at least 90 percent as wide as the scene. That caps the ridges at about 150 m at 4,200 m
  and fixes their footprint to the old ring's. Taller or farther ranges would be counted as obstacles and
  change every campus camera. A test holds the ratio.
- The orbit camera cannot look up, so on a desktop only about the lowest 16 degrees of sky ever show.
  Everything in the new sky is built for that band.

## Tried and dropped

- A flat cloud deck projected from above: it turned into rays fanning from the horizon. Replaced with
  bands by bearing and elevation.
- Scaling the ridges' distances with the campus: they left the old ring's band on big campuses and the
  clearance map started to count them. Distances are now fixed in meters; only heights scale.
- A tree band lying flat between clumps: the coplanar gate caught it against the ground. It now sinks.
- A first glow written with a plain `pow`: with a slightly negative base it produced a bad pixel that the
  bloom spread into a black frame from one camera. Every term is now clamped, and a test checks the guards.

## Not finished, or uncertain

- Toward the key light the cloud is still the busiest part of the sky: salmon streaks on a pink horizon.
  It was thinned four times, the last on 12/22/2026 (coverage, color and opacity all down). A reviewer
  should look at `sunside.png` and judge whether it still pulls the eye from the campus.
- The ridge outlines are smooth, rolling shapes. They read as hills in haze, not as detailed terrain.
- The ridges are low (about 2 degrees tall from the campus) because of the clearance rule above, and
  trees hide them from many eye-level cameras, the gate among them.
- From the air the ridge feet meet the ground on a smooth circle, and from far outside a big campus the
  ridges read as a pale ring on a square of ground with the sky's lower half round it (`big-far.png`).
  The ground square's edge showed there before too; the black hole in the sky is what went.
- With soft focus on, the opening view blurs the ridges into soft bands and the stars into faint dots.
  The eye-level pictures were judged with soft focus off, as the plan said.
- `campus.js` still imports `sky` and `clouds`, now unused. They were left so the four packages' edits to
  the import lines do not collide; the director can drop them at the merge.
- The change to `update()` in `campus.js` (one line removed, one added, near line 1085) is outside the
  line ranges the plan gave this package. It had to follow the cloud's removal.
- The Unreal build was not touched and was not started.
