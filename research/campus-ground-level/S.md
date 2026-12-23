# Campus at ground level, package S: focus and grounding (12/22/2026)

Branch `vf/campus-focus`, cut from `3a4654f`. Level 1 of the website, "2. GRID & CAMPUS". Plan: `CAMPUS-DESIGN.md`
section 5. Nothing here was pushed, merged or deployed.

## What was built

### 1. Soft focus fades out near the ground

The campus's depth of field was tuned for the opening view, 1,061 m from its target. At eye level the same pass
blurred everything a few meters past the thing looked at, so the ground-level views were soft all over.

- `src/app/soft-focus.js` (new): `softFocusStrength(distance, height)`. The strength is the smaller of two smooth
  ramps: 0 below 150 m of orbit distance and 1 from 600 m, and 0 below 25 m of camera height and 1 from 100 m.
  Under 0.04 it is 0.
- `src/app/stage.js`, `focusDof()`: on the campus the aperture and the blur limit are both multiplied by that
  strength, and the pass is switched off when it is 0. At strength 1 the numbers sent to the shader are the same
  bits as before. Other levels are untouched. `campusFocusInfo()` also reports the strength now.
- `src/app/campus-presentation.js`: the note under the "Soft focus" button says "Gentle depth of field from the
  air, none near the ground; labels stay crisp." The button, "Full scene in focus." and the quality message work as
  before.
- `src/app/soft-focus.test.ts`: 4 tests.

The height ramp is my addition to the plan's distance rule. Distance alone lets a camera 30 m up, looking at
something 700 m away, blur the trees 90 m in front of it.

Measured on the page, 1920 x 1080 window, still frames (reduced motion, random numbers seeded so two page loads
give the same picture):

| View | Before | After |
|---|---|---|
| Opening (1,061 m out, 274 m up) | on | on, strength 1; 0 of 1,368,280 pixels differ from the start commit |
| Helicopter, 60 m up, 345 m out | on | on, strength 0.40 |
| Helicopter, 30 m up, 270 m out | on | off |
| Gate, trees, meadow, car park, fence, pad edge, lamps, spine, kerb | on | off |
| Part views `unitsubs` (48 m out, 8 m up), `mpt` (51 m, 23 m), `security` (64 m, 20 m), `fiber` (13 m, 6 m), `ductbank` (3.9 m, 1.9 m; data layer, campus of more than one hall) | on | off |

### 2. People, cars and poles stand on the ground

The sun's one shadow map covers the whole compound: a texel is about 0.38 by 0.26 m and the normal bias is 0.6 m.
A hall casts a shadow, a person or a 0.24 m pole cannot, and nothing had a dark patch where it met the ground.

- `src/scenes/campus-grounding.js` (new), called once from `campus.js` right after the movers are added to the
  scene. It makes one mesh, "Ground contact shade and soft shadows", drawn in one call:
  - a soft shade under every standing person (7), walker, parked car (58), moving car, truck and lamp pole (47 on
    the default campus; every lamp higher than 4.5 m stands on a pole);
  - for people and poles, a soft shadow from the foot, 1.25 times the height long, toward +x and -z. A person's
    shadow has a figure's outline (legs, chest, shoulders, a head under a hard hat) and gets softer along its length.
    A pole's is a thin line with a faint patch for the fitting at the top.
- It is unlit and adds no light. The mesh multiplies the picture under it: three.js's own `ShadowMaterial` with the
  shapes patched into its shader. A painted shadow takes away the sun's share of the ground's light and no more,
  worked out from the scene's lights (what is left: 0.33, 0.49, 0.67 of red, green, blue; with the sun switched off
  the page's meadow keeps 0.31, 0.47, 0.64). It is also multiplied by the real shadow map, so it fades out
  where a hall's or a canopy's real shadow already lies. The shade under a body is not masked: it is there in shadow
  too.
- The pieces lie on the ground as built. On the first frame the flat, up-facing, lit surfaces within 1.2 m of the
  ground are read once (3,532 triangles of 173,338 scanned on the default campus, 15.7 ms on this PC), and each
  piece is put 15 mm above what is under it, with a polygon offset. A strip gets a row each side of every change
  in ground height, so a pole's shadow crosses the grass, steps up the kerb and crosses the road.
- What moves is followed every frame from the movers' own instance matrices; only that stretch of the vertex
  buffer is sent again. With reduced motion the clock holds, the movers hold and so does the shade.
- Nothing is drawn beyond 700 m from the camera (whole within 400 m). The nearest piece is 803 to 806 m from the
  opening camera on the default campuses and 1,257 to 1,785 m on the bigger ones, so the opening view does not
  change.
- Phones (`quality.mobile`): the shade under things only, 234 triangles, no painted shadows (their build has no
  sun shadows to agree with) and no shadow-map lookup.
- The mesh is `userData.printed`, writes no depth and has `renderOrder` 0.5 (over the meadow, under the flows), so
  the site-geometry conversion, the flight clearance map, the sight-line test, the coplanar audit and the flow
  audit all leave it alone. `scene.userData.blenderCoverage.unconverted` stays empty.
- `src/scenes/campus-grounding.test.ts`: 13 tests (the ground read, the sun's reach and share, the shader patch
  against the installed three.js, piece counts, a shadow stepping onto a road, movers followed, reduced motion,
  phones).

## Numbers

Draw calls and triangles a frame, `count-campus.mjs`, GB300. Before is `3a4654f`.

| View | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| Opening | 338 / 15,310,218 | 339 / 15,311,624 | 170 / 4,462,020 | 171 / 4,462,254 |
| Meadow | 202 / 9,308,220 | 162 / 6,880,551 | 89 / 1,495,822 | 90 / 1,496,056 |
| Gate | 274 / 13,411,340 | 203 / 8,932,765 | 119 / 3,398,848 | 120 / 3,399,082 |
| Trees | 243 / 13,758,632 | 184 / 9,106,047 | 110 / 3,731,826 | 111 / 3,732,060 |
| Helicopter (60 m) | 305 / 14,317,418 | 306 / 14,318,824 | 121 / 3,591,546 | 122 / 3,591,780 |
| Car park | 261 / 13,824,424 | 193 / 9,138,943 | 118 / 3,745,382 | 119 / 3,745,616 |

The grounding costs 1 draw call and 1,406 triangles on desktop (up to 1,766 on the largest campus tried) and 1
draw call and 234 triangles on a phone. At eye level on desktop the soft focus's depth pass is gone: 40 to 71 fewer
calls and 2.4 to 4.7 million fewer triangles a frame. Frame times in milliseconds were not measured. No new file
is downloaded: no texture, no model.

## Checks

All against my own dev server on port 47451, 12/22/2026.

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx vitest run` | pass: 81 files, 1,957 tests |
| `ONLY_SCENE=1 node tools/flows.mjs` | pass: campus, 610 flows, 15 scenarios, 0 defects, no page errors |
| `ONLY_SCENE=1 ACCEL=gb300 node tools/coplanar.mjs` | 1 overlap group, the same one the start commit has (terrain `mesh-2` against `Campus concept architecture` at y 0, 165 square meters; run against the shared server on 47433, which serves `3a4654f`). The tool only reports; it has no pass or fail. |
| `node tools/pin-collisions.mjs desktop` | pass: 213 states, 0 failures |
| `node tools/views.mjs desktop all` | exit 1: 8 stops not clear, none on the campus. Level 4 `power:gpu` on gb200-ac-warm, gb300-dc-liquid, gb200-5gw and colossus2; level 4 `data:gpu` and level 2 `fanwall` (power and heat) on h100-air-1gw; level 4 `data:c2c` on rubin-dc-warm-10mw. The start commit fails the same stops, on the same mesh at the same percent, in the three scenarios I ran against it (gb200-ac-warm, h100-air-1gw, rubin-dc-warm-10mw). The other three scenarios were not run against the start commit; their one failure each is the same stop and mesh as gb200-ac-warm's. No page errors. |
| Page and console errors | none at any shared camera, in the power, data and heat layers, on desktop and phone |
| Every campus builds | GB300, H100, GB200, Vera Rubin; 1,000 MW and 5,000 MW (more than two halls); the battery backup, closed loop site (`colossus2`); warm water (`fairwater-atl`, 740 MW); air with chillers (H100, 300 MW); 800 V DC. No page error, no vertex that is not a number, shader patched, nothing unconverted in `blenderCoverage`. Phones: GB300, H100, 5,000 MW. |
| Opening view | still frames, 1920 x 1080: 0 pixels of the 3D picture differ from the start commit. The only differing pixels are the page's own hint box at the bottom left, which fades on a timer; with the hint hidden, the picture with the shade mesh shown and hidden differs only in the page's button text at the top right. |
| Soft focus button | pressed and unpressed at the opening view and at the meadow: the pass follows it, the note and the tooltip read "Gentle depth of field from the air, none near the ground; labels stay crisp." or "Full scene in focus.", and at quality tier 2 the button is disabled with "Soft focus is off at this rendering quality." |

`critic.md` appeared in `understand/` at 9:52 PM. It covers the hall aisle and the Unreal tools; nothing in it is
about the campus.

Pictures: `scratchpad/vf/campus/after/S/` under the shared camera names, with `x-*.png` close-ups (the pairs
`x-crew-compare.png` and `x-meadow-compare.png` show the same frame without and with the shade). Before stills and
counts from my own run of the start commit: `after/S/_base/`. My scratch scripts: `scratchpad/vf/campus/S-tools/`.

What the pictures show. Eye-level views are sharp front to back where they were soft all over. People have a dark
patch under their boots and a soft figure-shaped shadow; before, the two on the meadow had only a faint smudge on
the grass beside them (the real shadow map's attempt at a person). Poles have a base shade and a thin
shadow that crosses grass, kerb and road. Cars and the truck sit in a soft shade. The scene is lit as dusk, so on
the dark road paving every one of these is faint; they read best on the meadow, the forecourt and the substation
gravel.

## Tried and dropped

- **Ambient occlusion at low cameras (plan item 3).** Tried on the live page without changing the source: the
  stage's own `HardwareGTAOPass` put into the campus's chain at radius 1.2 m, blend 0.75, 12 samples, at the
  meadow, gate, trees, car park, pad edge and transformer crew. It deepens the creases at the unit substations and
  under the hall's base a little. It also dims the whole underside of the car park canopies and the paving under
  them (the picture's mean moves about 4 levels of 255), and it needs a second pass over the scene every frame, the
  same size as the depth pass the focus fade had just saved. A small gain for the cost, and a change of tone under
  the canopies, so it is not in. Pictures of the trial: `after/S/_ao/`.
- **A shadow box fitted to a low camera (plan item 3).** Not tried. The sun's map is drawn once and kept; a second,
  moving box means a second shadow pass (a second light, which the rules forbid, or cascades in the one light) and
  shimmers as it moves unless it is snapped to texels. The painted shadows cover the same need for 1 draw call.
- **A wide, weak shade under each person.** The first version reached 0.34 m past the feet at strength 0.5 and
  read as a faint smudge. It is tighter and darker now: 0.26 m, strength 0.62.
- **A strong patch for the lamp fitting at the end of a pole's shadow.** At 0.6 of the shaft's strength it showed
  as a dark streak on the road; it is 0.45 now.

## Not finished, or uncertain

- **Frame time was not measured in milliseconds**, only draw calls and triangles.
- **Cars and trucks have no painted shadow**, only the shade under them. The plan asks for shadows from people and
  poles; a vehicle's would need its outline, and most parked cars stand under the canopies' real shadow anyway.
- **A painted shadow lies only on flat ground.** The lawn beds' edges, the mounds and anything sloped are not read,
  so a shadow that reaches one goes under it and stops at its edge. Parts placed many times as one instanced mesh
  are not read either. If package G gives the ground slopes, shadows there will be cut short the same way.
- **A walker's shadow is a standing figure**: it does not stride, and its nine rows do not find a kerb exactly (each
  vertex still sits on the ground under it, so the step is spread over about 0.3 m).
- **Which lamps stand on poles, and how thick the poles are, are worked out, not recorded.** `campus.js` passes
  every lamp higher than 4.5 m; the radius comes from the height (0.09 to 0.18 m). A new kind of lamp would need a
  look.
- **Painted shadows show from the helicopter views too** (within 400 m, fading to 700 m). They are faint there; I
  did not find them wrong, but they were tuned at eye level.
- **Low quality tiers on desktop** keep the painted shadows; the sun's map is frozen there, not off, so they still
  agree. Not looked at in pictures.
- **The ground is read on the first frame** (15.7 ms on this desktop). On a phone it was not timed.
- **The opening view on a phone** was checked by distance (nearest piece 994 m from its camera), not by pixels.
