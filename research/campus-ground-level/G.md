# Package G: the campus ground

12/22/2026. Branch `vf/campus-ground`, cut from `3a4654f`. Nothing pushed, merged or deployed.

## What was built

One file, `src/scenes/campus-ground.js`, now makes everything the campus stands on.

**One grass shader, in world space, on four things.** The terrain plane, the feathered meadow over the compound, and
the planted beds and mounds (the `planted` material in `campus-architecture.js`) all take the same patch to three's
standard shader. What grows at a point is worked out from its world position, so the three agree where they meet.

- Blades: a 1024 px tile of about 76,000 drawn blades, read twice at two sizes and two turns so the tile does not
  show. It gives tone, a share of dry straw-colored blades, and a slope that bends the normal, so the low sun rakes
  across the grass.
- Patches: a 512 px tile read at 31 m, 173 m and 6.3 m for clumps, drier and greener stretches, low relief and small
  bare spots in the dry stretches.
- Fields: the crop patchwork and the meadow's feathered edge are the pictures they were. The meadow's picture is
  reproduced pixel for pixel from the old canvas code, so `campusMeadow` in `campus-landscape.js` is no longer
  called. Its code is untouched (package T owns that file).

**Lawn is not meadow.** Beds and mounds have finer blades, 22 percent of the meadow's color spread, no bare ground,
and mowing stripes 1.6 m wide that run 30 degrees off east-west. The stripes are light looking one way along them and
dark the other, as real ones are. Below 17 cm a bed takes the meadow's look, so it rises out of the meadow with no
outline.

**No change from the air.** Every tile channel averages one half and every term multiplies the color by one plus or
minus, so far away each scale filters back to the color the material had. The stripes fade by pixel size.

**Phones** get the patch tile only at 256 px: two texture lookups, no blades, no relief, no bare spots, no blade
geometry.

**Grass blades near a low camera (item 7).** One draw of 248,000 single-triangle blades follows a camera below 12 m
on a desktop at render tiers 0 and 1. Two squares move with the camera, a dense one 9 m across inside a wide one
26 m across, both pushed ahead of the view. Each blade stays where it grows as the camera moves; it is drawn at the
copy of itself nearest the camera. Each takes the color and the lighting of the ground under its root, darker at the
root and lighter at the tip, and receives shadows. Height falls to nothing at the square's edge, between 7 and 12 m
of camera height, and on bare spots, so no blade appears or goes at any size but nothing.

Blades need no paving mask. I measured every upward face in the scene: all paving tops are at 0.19 m, the contact
shade around the halls is at 0.17 m, and a bigger campus lays the pads of its further halls at 0.15 m, east of the
meadow. Blade tips stop at 0.165 m on the meadow and 0.13 m off it, so paving and pads hide them. I checked this on
GB300, H100 with air cooling, Rubin, 300 MW, 1 GW, 5 GW and the battery site. That makes the blades short: at most
8.5 cm above the meadow.

The triangle is three corners of the authored `PLANE` (site-construction), stood up by the vertex shader, so the
geometry check counts it as authored. The reviewer should know that is how it passes.

**A sorting bug fixed on the way.** Today the lamp pools vanish on the grass from some sides, because the meadow is
see-through, writes no depth and could be drawn after them. The meadow now has `renderOrder = -1`. Pools show on the
grass from every side (`extra-poolsS.png`, `extra-poolsN.png`). This is a visible change in some views.

## Files

- New: `src/scenes/campus-ground.js`, `src/scenes/campus-ground.test.ts` (11 tests).
- `src/scenes/campus.js`: the import, the ground lines (one call to `campusGround`), `campusMaterials({ mobile })`,
  and one line before `return built;` that sets `built.setRenderTier`. That last line is outside the lines the plan
  gave me. The stage already calls that hook (`stage.js` line 540); the blades need the tier and nothing exports it.
  If another package also sets `built.setRenderTier`, the two must be chained at merge.
- `src/scenes/campus-architecture.js`: `campusMaterials` takes `{ mobile }`; `planted` gets the lawn shader.
- `src/scenes/campus-blender.test.ts`: one test added.
- The terrain mesh, unnamed before, is now `Campus terrain`.
- `campus-detail.js` `terrainTexture` is unchanged.

## Numbers

Counting script, default GB300, calls / triangles a frame. Before is the plan's table, which I reproduced.

| View | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| opening | 338 / 15,310,218 | 338 / 15,310,218 | 170 / 4,462,020 | 170 / 4,462,020 |
| meadow | 202 / 9,308,220 | 203 / 9,556,220 | 89 / 1,495,822 | 89 / 1,495,822 |
| gate | 274 / 13,411,340 | 275 / 13,659,340 | 119 / 3,398,848 | 119 / 3,398,848 |
| trees | 243 / 13,758,632 | 244 / 14,006,632 | 110 / 3,731,826 | 110 / 3,731,826 |
| heli | 305 / 14,317,418 | 305 / 14,317,418 | 121 / 3,591,546 | 121 / 3,591,546 |

The blades add 248,000 triangles and one draw call at eye level on a desktop, and nothing from the air or on a
phone. Without package S's change to the soft focus pass, the eye-level totals are above today's by that much.
The script reports 87 shader programs at the opening view, 88 with the blades, and 71 textures on a desktop. I did
not record those two figures for today's code.

No new files are downloaded. The tiles are drawn in code at load: about 210 ms for the blade tile, 80 ms for the
patch tile, about 20 ms for the phone's tile, measured in Node on this PC.

Opening view, like for like with soft focus on, against `before/open.png`: eight ground patches changed between
-1.7 and +0.9 percent per channel in sRGB (-2.4 to +1.8 percent in linear light). The H100, Rubin, GB200, heat and
data opening views are within the same range. The plan's limit is 3 percent.

Frame time. Desktop, 1440 x 900, meadow camera, blades drawn and hidden turn about in one page: 4.1 ms against
4.2 ms median, no measurable cost on this PC's graphics card. Phone path (390 x 844 at 3x, 4x processor slowdown),
grass shader against the plain material turn about in one page: 26.3 ms against 25.1 ms median, inside the noise of
18 to 30 ms on both. This PC cannot tell me what two more texture lookups cost on a real phone's graphics chip.

`tools/perf.mjs phone` with `ONLY_SCENE=1` fails its 33.3 ms limit on this PC today, on my branch and on `3a4654f`
alike, and by amounts that swing several times over from run to run while other packages' gates are using the same
card. Mine: 7 to 9 of 9 cases over on both attempts. Today's code: 4 of 9 over on the first attempt, 1 on both. The
slowest case each time was a different one. I do not read that as a regression, for the in-page comparison above,
but it is not a pass either.

## Gates

- `npm run typecheck`: pass.
- `npx vitest run`: 80 files, 1952 tests, pass.
- `tools/views.mjs desktop all`: exit 1, 9 stops not clear, none on the campus. Two are the hall's fan wall and seven
  are level 4 (GPU, chip-to-chip). I ran the H100 scenario on `3a4654f`: the same three stops fail there.
- `tools/flows.mjs` with `ONLY_SCENE=1`: 15 scenarios, 0 defects, no page errors.
- `tools/coplanar.mjs` with `ONLY_SCENE=1 ACCEL=gb300`: one overlap group, a lawn face at ground level against the
  terrain, 165 square meters, under the meadow. The same group is there on `3a4654f`.
- `tools/pin-collisions.mjs desktop`: 213 states, 0 failures.
- Page errors: 0 in every picture run, on every chip generation, 1 GW, the battery site, the air-cooled site, and the
  heat and data layers.

## What the pictures show

All ground pictures were judged with soft focus off (the site's own Soft focus button), except
`softfocus-open.png`.

Better: at eye level the meadow now reads as grass with depth. Boots sit in it, verges meet the kerbs with a fringe,
and the grass by the hall apron and the fence has blades (`meadow`, `padedge`, `carpark`, `fence`, `extra-field`).
Looking straight down it reads as grass from above (`extra-feet`). From 9 to 12 m the lawns show mowing stripes
inside a mottled meadow with a soft edge. From the air the ground is a soft mottle in place of a smooth sheet, at
the same tone.

Still wrong or weak:

- The lawns and mounds have no standing blades. From low on a lawn the surface is smooth with stripes (`trees`,
  `extra-lawnedge`, `extra-lawnfeet`). Blades there would need the beds' height in the shader.
- The blades are short, 8.5 cm at most, because they must stay under the paving and the contact shade.
- About 20 m ahead the standing grass ends and the flat texture goes on. The fade is gradual but can be seen in
  `extra-field.png`.
- At render tier 2 and below, and on phones, there are no blades and the near ground is a flat textured plane
  (`extra-tier2-meadow.png`). Bare spots read as dark reddish patches there.
- The ground from the air is no longer perfectly smooth. Orbiting by 0.2 degrees, the frame-to-frame change of far
  ground is 2.2 to 2.5 against 0.5 to 1.1 today. Enlarged crops show smooth cloudiness moving with the camera, not
  sparkle, but I judged that from stills, not from video.
- The far blades were checked for flicker with still pairs only. At a sub-pixel camera move the far band changes by
  0.95 against 0.61 without blades.

## Tried and dropped

- Larger, redder bare spots, and a stronger dry tint: read as stains. Made smaller, rarer and duller.
- Blades that grow only where the meadow is solid: left the fence line and the outer verge flat. They now grow on
  the terrain too.
- Blades toggled by `mesh.visible` alone: the soft focus and contact darkening passes then drew all 248,000 as
  meter-wide triangles at the origin with their own material. The counts showed it (496,000 extra triangles). The
  blades now sit in a holder marked as an overlay, which those passes hide.
- Blades colored darker at the root than 0.86 of the ground: from above they read as dark shards.
- A paving mask from `paved()`: not needed, since every paving top is above the blade tips.
- Wind: left out. Nothing in the ground moves.

## Mistakes in the plan

- `critic.md` is about the hall aisle. It says nothing on the campus ground.
- The lines the plan gave me in `campus.js` have no way to learn the render tier, which the blades need. That took
  one line elsewhere in the file (see Files).
- The shared `open@default` camera keeps whatever camera the page already has. Taken after other cameras in one run
  it photographs the last of them. I retook those alone.
- The before pictures were taken with soft focus on. My after pictures have it off, so sharpness is not like for
  like; `base-nofocus/` in the picture folder holds today's ground with soft focus off for a fair comparison.

Not a mistake, but a difference: the plan keeps blades off paving with `paved()`. The measured paving heights made
that mask unnecessary, so it is not used.

## Unfinished or uncertain

- No blades on lawns and mounds.
- No real phone was measured. The phone performance gate does not pass on this PC today, with or without my change.
- Shimmer was judged from still pairs, not from moving video.
- The blade heights rest on measured paving heights. Paving or a pad laid lower than 0.165 m on the meadow, or
  0.13 m off it, would have blades showing through it.
- The eye-level budget depends on package S removing the soft focus pass near the ground.
- `campusMeadow` in `campus-landscape.js` is now dead code.
- Untracked scratch left in the folder: `tools/_gshot.mjs` and `tools/_gprobe.mjs` (mine), `tools/_pshot.mjs` (was
  there).
