# Campus at ground level: package H, horizon and sky

Written 12/22/2026, revised after review on 12/23/2026. Branch `vf/campus-sky`, cut from `3a4654f`.
Nothing here is pushed or merged. The review's findings and changes are in "Review, 12/23/2026" below; the
rest of the page describes the build as it stands after them.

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

- The same blue-hour gradient as before (`#081a3b`, `#254675`, `#9b807a`), read by the direction of view
  and lifted by the camera's height over the dome's radius (capped at 0.3). The old dome stood at the
  campus center, so a camera 274 m up already saw the gradient 274 / 5,000 of the way up; without the lift
  the opening view lost its blue top.
- A warm glow low on the key light's side, kept under about 10 degrees of elevation so the blue hour holds
  above it on every side. The direction comes from `CAMPUS_KEY_LIGHT`, the same vector the sun light uses,
  and a test holds the two together.
- A slightly cooler, darker band low on the opposite side.
- Thin cloud bands between about 1 and 25 degrees of elevation, drawn from a 128 by 128 noise texture made
  in code, in a muted rose (`#c9988f`) toward the light and slate (`#6a6788`) away from it, mixed in at 20
  to 25 percent. They follow bearing and elevation, so they read as long streaks at every camera. They drift
  about 0.03 degrees of bearing a second, under a pixel a second on a desktop screen, the two layers
  against each other, and do not move under reduced motion.
- A few faint stars high on the dark side, never smaller than about a pixel so they do not flicker.
- Below the horizon the dome fades to the fog color, so the ground's far edge has nothing bright behind it.
- The dome is drawn round the camera, not round the campus center. See "A fault this fixed" below.
- Phones get one noise read in place of two, no stars, and cloud at 70 percent of the desktop's strength:
  a phone held upright shows about twice the height of sky, and the same bands led the picture there.

**Far ground (`Far ground lost in haze`).** The ground is a square 9 km across, and a camera high enough
to see over the ridges saw its far corner as a dark sliver or wedge standing on the pale hills; the phone's
opening view was one. A sheet of 192 triangles in the sky's own shader now covers the ground from just
behind the last ridge's crest to the square's edge, so the land beyond the ridges is lost in the same haze
as the sky below the horizon. It starts 20 m up inside the last ridge's back slope and rises 3 m in 100,
so the depth test alone puts it behind the ridges and in front of the ground at any distance; it has no
polygon offset. It is unlit, stays inside the ground's square and is marked `printed`, so the clearance
map and the provenance pass leave it alone. No camera at 60 m or lower sees it (measured from 16 bearings
at six heights from 0.6 m to 60 m on the base and the six-hall campus); it shows from about 150 m up.

**The sprite cloud is gone.** The bands in the sky do its job from every angle, and it was a flat card that
showed as one from the side. The campus opening view draws one call fewer.

**Fog and the environment map are unchanged.** The sky's low band already matches the fog color, so no
tone match was needed.

## Numbers

Counted with the package's counting script on the base GB300 campus, before (`3a4654f`) and after
(`f7a104c`, 12/23/2026).

| View | Desktop calls | Desktop triangles | Phone calls | Phone triangles |
|---|---|---|---|---|
| Opening, before | 338 | 15,310,218 | 170 | 4,462,020 |
| Opening, after | 339 | 15,346,120 | 171 | 4,468,772 |
| Meadow, before | 202 | 9,308,220 | 89 | 1,495,822 |
| Meadow, after | 204 | 9,344,124 | 90 | 1,502,574 |
| Gate, before | 274 | 13,411,340 | 119 | 3,398,848 |
| Gate, after | 276 | 13,447,244 | 120 | 3,405,600 |
| Trees, before | 243 | 13,758,632 | 110 | 3,731,826 |
| Trees, after | 245 | 13,794,536 | 111 | 3,738,578 |
| Helicopter, before | 305 | 14,317,418 | 121 | 3,591,546 |
| Helicopter, after | 307 | 14,353,322 | 122 | 3,598,298 |

Built triangles went from 5,711,364 to 5,729,316 on a desktop (+17,952) and from 4,634,020 to 4,640,772 on
a phone (+6,752). Against the budget:

- Opening view, desktop: +1 call and +35,902 triangles, inside +10 and +150,000.
- Phone, every view: +1 call and +6,752 triangles, inside +6 and +30,000.
- Eye level, desktop: +2 calls and +35,904 triangles on this branch alone, which is over. The soft focus
  depth pass draws the ridges and the far-ground sheet a second time. Where package S turns that pass off
  near the ground the gain is +1 call and +17,952, inside the 20,000 the plan allowed the sky. This branch
  cannot meet the eye-level line without package S.

The far-ground sheet is the one new draw (one in the view pass, one in the depth pass); the sprite cloud's
draw went from the opening view. No new light. One new small texture, the noise tile: the renderer's
texture count stayed at 69 on a desktop and read 62 on a phone against 61 before. One more shader program
on a desktop (87 against 86). The phone's sky does more work per pixel than the old three-color gradient
(one noise read and a few exponentials); that was counted, not timed on a real phone.

## Checks on the last code commit (`f7a104c`), 12/23/2026

- `npm run typecheck`: clean. `npx vitest run`: 80 files, 1,960 tests, all passed. 21 of them are this
  package's, in `src/scenes/campus-atmosphere.test.ts`.
- Page probe, 37 cameras a build (12 bearings at eye level, at 300 m and at the farthest zoom, and one from
  straight above): no black or blown frame, no page error, no console error and an empty
  `blenderCoverage.unconverted` list on the GB300, H100, GB200 and Rubin campuses, the six-hall campus on a
  desktop and on a phone, the GB300 campus on a phone and under reduced motion, the 1 GW air-cooled campus,
  the 10 MW campus and the 300 MW chilled-water campus. Under reduced motion the sky's clock stays at 0;
  without it the clock runs.
- Coplanar gate (campus, GB300): one overlap group, `[mesh-3, Campus concept architecture]`, 165 square
  meters at ground level. The unchanged site reports the same group, so it is not from this package.
- Views, desktop, every stop: 8 stops not clear, all inside the hall or the rack (levels 2 and 4), none on
  the campus. The same 8 stops fail on the unchanged site at `3a4654f`. A ninth, a rack stop on the 10 MW
  Rubin scenario (#94), failed once on the commit before and passed on this one; it needs a retry on the
  unchanged site as well and is not from this package.
- Flows, campus only: 15 scenarios, 610 flows, 0 flow defects, no page errors.
- Pin collisions, desktop: all 213 states passed with 0 failures on `f3f9585`, one commit earlier. On
  this commit the run was stopped part way because the PC was busy with other sessions' checks: the campus
  (21 states) and the next four layers it reached (40 states) had no failure. The only change between the
  two commits is the far-ground sheet's shape, which no camera at 60 m or lower can see.
- The diff adds no light: 7 lights on a desktop and 5 on a phone, the same as the unchanged site.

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

## Review, 12/23/2026

A second pass by a fresh reviewer, with its own pictures at every shared camera beside the before set.

What it found in the build as handed over (`942f3e3`), most serious first:

1. The opening view had changed tone. The top of the frame went from blue (68, 75, 116 at the top center
   of the picture) to pink (146, 120, 123): the whole sky read as a pink wall. The new dome was painted by
   the direction of view alone and so ignored the camera's height, which the old one did not. Fixed with
   the height lift above; the same point now reads 87, 83, 117.
2. Toward the key light the whole sky was pink and was the brightest, busiest part of the frame, and the
   lilac 345 kV flow lost contrast against it at the fence. Fixed by keeping the glow low (wide term .26
   to .12 with a faster falloff), a less saturated cloud color and a thinner cloud mix. Behind the flow at
   the fence the sky is now within about 10 of 255 of the unchanged site's; it was 25 to 30 brighter.
3. The ground square's far corner showed as a dark sliver above the pale ridges from cameras that see over
   them, the phone's opening view among them. The corner was there before, dark on dark; pale ridges made
   it show. Fixed with the far-ground sheet above.
4. The handed-over desktop pictures were taken one commit before the last code commit. All pictures were
   retaken on `f7a104c`; the earlier ones are kept in `builder-6480b64-stale/` beside them.

One fault the review itself made and caught: the far-ground sheet first lay 3 m up with a polygon offset.
Seen edge on from a camera about 3 m up, the offset pulled it through the ridges in front of it, a
one-pixel pale line along the foot of the hills. It now sits behind the ridges by its shape alone.

Checked and found sound: ridge and tree-line outlines are clean with no seam at the bearing wrap; the tree
line is cut at the transmission corridor; part views, pins, labels and flows are unchanged; the heat and
data layers and the H100, Rubin and GB200 campuses read the same way; holding still, no pixel changes by
more than 2 of 255 between frames; in a slow orbit the only pixels that change by more than 24 are stars
(both measured before the glow was retuned; the ridge and star code has not changed since).

## Not finished, or uncertain

- It is a better backdrop, not a real landscape. The ridges are smooth stylized hills in flat colors with
  no surface detail, about 2 degrees tall from the campus (the clearance rule above), and trees hide them
  from many eye-level cameras, the gate and the car park among them. The tree line is smooth dark mounds
  and reads as a flat cut-out from 450 m (a camera zoomed far out and held low can get that close).
- The ridge feet meet the ground on a smooth circle. From the farthest zoom the land is a disc rimmed by
  the ridges on a navy field (`far-max.png`, `big-far.png`): no dark corners now, but plainly a model.
- The clouds are painted bands in two layers; they do not light or shade anything.
- The brightest stars reach about 155 of 255 against a sky of about 54, and in a slow orbit a star's
  brightness moves by about 15 percent. Mild, but "faint" is generous.
- The key light stands 38.7 degrees up while the sky says dusk. That is the plan's lighting, not this
  package's, but the glow sits on the horizon under a light that is nowhere near it.
- With soft focus on, the opening view blurs the ridges into soft bands and the stars into faint dots.
- The eye-level triangle count is over on this branch alone until package S lands (see Numbers).
- The white glare on the car park's canopy roofs from about 90 m up (`s-mid90.png`) is on the unchanged
  site too and is not from this package.
- `campus.js` still imports `sky` and `clouds`, now unused. They were left so the four packages' edits to
  the import lines do not collide; the director can drop them at the merge.
- Two edits to `campus.js` are outside the line ranges the plan gave this package: the import on line 9
  and one line in `update()` near line 1073. Both had to follow the sky's replacement.
- The Unreal build was not touched and was not started. Its horizon and sky now differ from the website's,
  and the ridge there still comes from the GLB's `RIDGE` part.
