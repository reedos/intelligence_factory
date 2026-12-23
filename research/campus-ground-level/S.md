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
  piece is put 15 mm above what is under it, with a polygon offset. A pole's or a standing person's shadow is cut
  along the edges of every surface it crosses and each part is laid on its own surface, so it crosses the grass,
  steps up the kerb and crosses the road exactly where they are (changed in the check, see "Checked and changed").
- What moves is followed every frame from the movers' own instance matrices; only that stretch of the vertex
  buffer is sent again. With reduced motion the clock holds, the movers hold and so does the shade.
- While the camera is within 700 m of a person, the people stop casting into the sun's shadow map (added in the
  check): the painted shadow stands in for the map's two or three texels of a person. From farther off they cast
  as before.
- Nothing is drawn beyond 700 m from the camera (whole within 400 m). The nearest piece is 803 to 806 m from the
  opening camera on the default campuses and 1,257 to 1,785 m on the bigger ones, so the opening view does not
  change.
- Phones (`quality.mobile`): the shade under things only, 234 triangles, no painted shadows (their build has no
  sun shadows to agree with) and no shadow-map lookup.
- The mesh is `userData.printed`, writes no depth and has `renderOrder` 0.5 (over the meadow, under the flows), so
  the site-geometry conversion, the flight clearance map, the sight-line test, the coplanar audit and the flow
  audit all leave it alone. `scene.userData.blenderCoverage.unconverted` stays empty.
- `src/scenes/campus-grounding.test.ts`: 19 tests (the ground read and its box query, cutting one flat shape out
  of another, the sun's reach and share, the shader patch against the installed three.js, piece counts, a shadow
  cut along a road edge it meets at an angle, overlapping slabs shaded once, the people's shadow casting, movers
  followed, reduced motion, phones).

## Numbers

Draw calls and triangles a frame, `count-campus.mjs`, GB300. Before is `3a4654f`.

The "after" columns are the checker's run on commit `5969ef2` (the builder's run, before the check's two
changes, is in the last column for the desktop).

| View | Desktop before | Desktop after | Phone before | Phone after | Desktop, builder's run |
|---|---|---|---|---|---|
| Opening | 338 / 15,310,218 | 339 / 15,310,888 | 170 / 4,462,020 | 171 / 4,462,254 | 339 / 15,311,624 |
| Meadow | 202 / 9,308,220 | 158 / 6,773,413 | 89 / 1,495,822 | 90 / 1,496,056 | 162 / 6,880,551 |
| Gate | 274 / 13,411,340 | 199 / 8,825,627 | 119 / 3,398,848 | 120 / 3,399,082 | 203 / 8,932,765 |
| Trees | 243 / 13,758,632 | 180 / 8,998,909 | 110 / 3,731,826 | 111 / 3,732,060 | 184 / 9,106,047 |
| Helicopter (60 m) | 305 / 14,317,418 | 302 / 14,211,686 | 121 / 3,591,546 | 122 / 3,591,780 | 306 / 14,318,824 |
| Car park | 261 / 13,824,424 | 189 / 9,031,805 | 118 / 3,745,382 | 119 / 3,745,616 | 193 / 9,138,943 |

The grounding costs 1 draw call and 670 triangles on desktop (796 on the largest campus tried; it was 1,406 before
the check, when each shadow was a strip of many rows) and 1 draw call and 234 triangles on a phone. Against the
budget: opening view +1 call and +670 triangles (allowed +10 and +150,000); every eye-level view is below the start
commit's total; phones +1 call and +234 triangles (allowed +6 and +30,000). At eye level on desktop the soft
focus's depth pass is gone: 40 to 71 fewer calls and 2.4 to 4.7 million fewer triangles a frame. Within 700 m of
a person the people are also out of the shadow pass: 4 fewer calls and 107,000 fewer triangles a frame there
(shadow pass 67 calls / 4,222k, was 71 / 4,329k). Frame times in milliseconds were not measured. No new file is
downloaded: no texture, no model.

## Checks

All against the package's dev server on port 47451, 12/22/2026. The rows marked "check" were run again by the
checker on commit `5969ef2`; the rest are the builder's.

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npx vitest run` | pass: 81 files, 1,963 tests (check; the builder's head had 1,957) |
| `ONLY_SCENE=1 node tools/flows.mjs` | pass: campus, 610 flows, 15 scenarios, 0 defects, no page errors |
| `ONLY_SCENE=1 ACCEL=gb300 node tools/coplanar.mjs` | 1 overlap group, the same one the start commit has (terrain `mesh-2` against `Campus concept architecture` at y 0, 165 square meters; run against the shared server on 47433, which serves `3a4654f`). The tool only reports; it has no pass or fail. |
| `node tools/pin-collisions.mjs desktop` | pass: 213 states, 0 failures |
| `node tools/views.mjs desktop all` | exit 1 (check: the same 8, plus level 4 `heat:gpuheat` on h100-air-1gw once, which cleared on a rerun of that scenario alone; it is a stop on the hall level that this package does not touch). 8 stops not clear, none on the campus. Level 4 `power:gpu` on gb200-ac-warm, gb300-dc-liquid, gb200-5gw and colossus2; level 4 `data:gpu` and level 2 `fanwall` (power and heat) on h100-air-1gw; level 4 `data:c2c` on rubin-dc-warm-10mw. The start commit fails the same stops, on the same mesh at the same percent, in the three scenarios I ran against it (gb200-ac-warm, h100-air-1gw, rubin-dc-warm-10mw). The other three scenarios were not run against the start commit; their one failure each is the same stop and mesh as gb200-ac-warm's. No page errors. |
| Page and console errors | none at any shared camera, in the power, data and heat layers, on desktop and phone |
| Every campus builds | GB300, H100, GB200, Vera Rubin; 1,000 MW and 5,000 MW (more than two halls); the battery backup, closed loop site (`colossus2`); warm water (`fairwater-atl`, 740 MW); air with chillers (H100, 300 MW); 800 V DC. No page error, no vertex that is not a number, shader patched, nothing unconverted in `blenderCoverage`. Phones: GB300, H100, 5,000 MW. |
| Opening view | still frames, 1920 x 1080 (check, on `5969ef2`, with the hint hidden: 0 pixels of the 3D picture differ from the start commit; 224 pixels differ, all in the page's buttons at the top right): 0 pixels of the 3D picture differ from the start commit. The only differing pixels are the page's own hint box at the bottom left, which fades on a timer; with the hint hidden, the picture with the shade mesh shown and hidden differs only in the page's button text at the top right. |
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
- **A walker's shadow is a standing figure**: it does not stride. It is still a strip of nine rows, because it
  moves every frame: each vertex sits on the ground under it, so a step is spread over about 0.3 m, and where a
  walker crosses a kerb at an angle part of a row can dip under the higher surface for a moment. The standing
  people's and the poles' shadows are cut exactly (see "Checked and changed").
- **Two painted shadows that overlap darken twice.** Each multiplies the picture, so where a pole's shadow
  crosses a person's the ground is darker than either. Real shadows do not add up. Not seen at any shared camera.
- **Which lamps stand on poles, and how thick the poles are, are worked out, not recorded.** `campus.js` passes
  every lamp higher than 4.5 m; the radius comes from the height (0.09 to 0.18 m). A new kind of lamp would need a
  look.
- **Painted shadows show from the helicopter views too** (within 400 m, fading to 700 m). They are faint there; I
  did not find them wrong, but they were tuned at eye level.
- **Low quality tiers on desktop** keep the painted shadows; the sun's map is frozen there, not off, so they still
  agree. Looked at in the check at tier 3 (meadow, lamps): no error, shadows as at full quality.
- **The ground is read on the first frame** (15.7 ms on this desktop). On a phone it was not timed.
- **The opening view on a phone** was checked by distance (nearest piece 994 m from its camera), not by pixels.

## Checked and changed (12/22/2026, second pass by a fresh checker)

Commit `5969ef2`. Pictures: `scratchpad/vf/campus/after/S/check/` (every shared camera again), with the off-path
ones in `check/x/` and the before and after of the two changes in `check/r2/`.

Two things were wrong and are fixed.

1. **A pole's shadow went under the road where it met the kerb at an angle.** The shadow was one strip of rows
   across its width, and each row took one height at each end. Where the kerb crossed the strip on a slant, one end
   of a row was on the road (0.285 m) and the other still on the grass (0.095 m), so the row tilted and its low
   half lay under the paving. On a spine-road lamp that hid 2.7 m of the shadow (strip measured from 2.55 to 5.26 m
   along). The notes' claim that a strip "gets a row each side of every height change" held only where the edge ran
   square across. Now a pole's or a standing person's shadow is clipped as a flat shape against every ground
   triangle under it, and each part is laid on its own surface. A lower part is cut away only under a surface that
   does not write depth (the meadow) or under an equal-height neighbor; a solid higher surface hides it by depth as
   before. Triangles fell from 1,406 to 670. See `check/x/top-lamps.png` (before) and `check/r2/top-lamps.png`.
2. **Each person still drew a faint dithered block beside the painted shadow.** That was the sun's map trying to
   draw a person with two or three texels; from above it showed as a gray rectangle next to the figure's own
   shadow. While the camera is within 700 m of any person or walker, those meshes now stop casting into the sun's
   map and the map is drawn again once; from farther off they cast as before, so the opening view is the same
   picture. A first version that switched their casting off for good moved 5 pixels of the opening view (by 6 of
   255 at most) and was replaced. See `check/x/c-mv9top.png` (before) and `check/r2/crewtop.png`.

Tests: two that pinned the old rows were rewritten for what they were meant to guard (the top piece of a pole's
shadow sits on the road and covers it once, at every point along a slanted kerb), and six were added. 19 in all.

Looked at and found right: the opening view (0 pixels of the 3D picture differ); the focus pass switching off at
the cutoff (0.1 pixel of edge softening at strength 0.04, not visible); eye-level views sharp; painted shadows
running the same way as the halls' real ones; no shimmer between two frames a small orbit apart or between two
helicopter frames; the four part views tried (`unitsubs`, `mpt`, `security`, `fiber`) with the pass off; the
button's three states; phones with the shade only and no painted shadows; desktop at quality tier 3; the 5,000 MW
campus and the battery backup site at eye level. `ductbank` was not opened again in this pass.

Seen and left, because they are not this package's: a regular cell pattern in the lamps' pools of light on the
road paving, and mirrored lettering on the back of the monument sign in the `fiber` part view. Both are in the
start commit's pictures too.
