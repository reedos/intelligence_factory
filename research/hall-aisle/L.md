# Hall aisle, package L: light, floor and overlays (12/22/2026)

Branch `vf/light`, cut from `3a4654f`: `adca81e` (the build), `ae71dcf` (round 3 and the floor's test), `a686e5a`
(comments only), then this note. Nothing here was pushed, merged or deployed. Scope: the lights in
`src/scenes/hall.js`, the hall's floor, the floor mirror call, the look (`visual-direction.js` profile 2 and `look`),
the overlays' strength at eye level, and the status lights' materials. No new light, no new triangle, no new file to
download, no new package.

**Checked and repaired on 12/23/2026** by a second session: four more commits (`1547a0f` the tile's tone and the
pools, `e5571e8` key and edge light, `106e0df` the overlays' toning in the data hall only, `627c8af` the mirror's far
tiles). Section 9 says what was wrong, what changed and what is left. Sections 1 to 8 are the first build's notes,
corrected where a value changed (marked "12/23"); the numbers in section 2 are the first build's.

## 1. What was built

### 1.1 The relight (`src/scenes/hall.js`, `LIGHT`)

The same eight lights. Values before and after:

| Light | Before | After | Note |
|---|---|---|---|
| Hemisphere | 0.67 | 1.2 | |
| Key (the only shadow caster) | 1.65 at (-40, 60, 45) | 1.8 at (-28, 55, 60) | shadow frustum's west edge -48 to -56, `shadow.radius` 3. 2.0 in the first build; 1.8 since 12/23 (section 9) |
| Fill | 0.48 | 0.48 | tried 0.75, put back (section 3) |
| Edge | 0.5 | 0.32 | 0.5 in the first build; 0.32 since 12/23 (section 9) |
| Rear fixture, data hall | 3.2 | 16 | |
| Rear fixture, power room | 3.5 | 14 | |
| Aisle light rail 1 and 2 | 2.2 at y 6.475, over the rail | 26 at y 3.52 (`AISLE_KIT.fitting.y`), over the strip lamps' whole run | names, parent and count unchanged |
| Rail diffuser glow | 1.2 | 1.2 | tried 2.16 and 1.4, put back (section 3) |
| Environment (`look.envIntensity`) | 0.75 | 0.85 | |
| Exposure (profile 2) | 0.98 | 1.02 | bloom is taken before exposure |

The plan's starting point ("combo 5": key x0.5, hemisphere x0.8) did not reach the targets. With it the opening
frame read 47.1 and the power room fell from 74 to 67. About 56 % of the opening frame is the dark stage (pixels
under 30), so the hall itself has to read near 127 for the frame to reach 60, and the key and the hemisphere are what
light the hall from that camera. So they went up, not down. What the plan wanted from lowering them (an aisle that is
not lit like open floor) comes from the floor's light map instead (1.3): its second channel takes the room's light
off the floor between two rows and at a cabinet's foot. The equipment itself is not less flat than it was; that part
of the complaint is not solved here.

The key's new direction: at (-40, 60, 45) a row's shadow ended in the middle of the next cold aisle, which left a
sunlit strip striped by the trays' shadows down every aisle. From (-28, 55, 60) a row's shadow is 2.58 m long and
reaches the foot of the next row (the aisle is 2.53 m).

The rails' area lights are now where package K hangs the strip lamps, and reach over all ten fittings (eleven in the
H100 hall). They add about 10 of 255 to the rack fronts of aisles 2 and 3 (measured in round 2, when the fill
was still at 0.75: rack front left 45.1 with them at 26, 34.8 at 2.2). Aisles 1 and 4 still have no area light (the tests pin two), as the critic said: their
lamps show their light only through the floor's map.

### 1.2 The tiles (`src/scenes/hall-floor.js`, new)

`hallFloor()` returns the slab's material: three's standard material with a patch (`patchFloorShader`). East of
x = -12: a neutral gray (`0x626467` since 12/23, with the pools twice as strong; the first build's was the paler
`0x86888a`, section 9; roughness 0.2, no metal), 600 mm tiles in world space, a 5 mm joint at 42 %
of the tone, each tile its own step of tone (4 %), of roughness (0.035) and of level (0.003 rad). A joint thinner
than a pixel is drawn by the share of the pixel it covers, and tiles smaller than two pixels lose their step, so the
far floor does not shimmer. West of the partition the slab keeps its old values (`0x343e49`, 0.3, 0.2).

The sheet of joint lines that floated at y 0.17 is gone (one transparent draw over the whole floor in the view and
one in the mirror, 2 triangles). Nothing else moved: slab top 0.15, mirror 0.155, power glow 0.158, feet 0.17.

The patch throws `hall floor: shader hooks moved` if any of eight marker strings is missing after patching (the
pattern of `panel-finish.js`). The floor material goes on the slab through builder `S`, so it is still a stock
shape: `blenderCoverage.unconverted` stays `[]`.

### 1.3 Pools and contact shade, without lights

`floorLightMap()` builds one map from the layout: plain numbers into a `Uint8Array`, no canvas and no file, so it
builds in the tests' stub document too. Two bytes a texel, 512 x 512 over the slab (256 x 512 on phones).

- Red, the lamps' light: every fitting `fittingXs()` gives, in all four aisles from `coldAisles()`, full for the
  ones marked `pool` and 30 % for the others, as (cos off straight down)^8, three samples along each fitting, on a
  128 x 128 grid. A ray from the lamp to the floor is tested against the rows, the cabinets past them and the
  partition as boxes with a height, so a pool stays in its aisle and fans out past the row ends.
- Green, the share of the room's light that reaches the floor: every footprint (racks, coolant units, network,
  storage and control cabinets, the frames, the power room's lineups, the partition) spread at 0.12 m, 0.45 m and
  1.5 m. The first two are the dark edge at a cabinet's foot, the third the aisle as a whole. The contained hot
  aisles take 30 % more off. The slab's edge counts as a wall.

In the shader the green scales the indirect light fully, the direct light by 45 % and the reflections by 70 %; the
red adds a diffuse term. The two rail lights are left out of the floor's own lighting (their light on the floor is
the map's red, with the cabinets' shade an area light cannot cast): the floor's shader skips any area light that
hangs below 4.72 m.

### 1.4 The lamps in the polish, and the mirror

Two things, because the mirror exists only on desktop tier 0:

- In the floor's shader, on every tier and on phones: the line of sight is mirrored in the (slightly tilted) tile
  and followed up to the lamps' height. Where it meets the line of fittings the tile shows it, as a soft band about
  half a metre wide across the line of sight and a streak at least 1.2 fittings long along it, weighted by the angle
  (Schlick), none in a joint. Alternate fittings are dimmed as in the map. Five lamps and four aisles a pixel, no
  texture.
- `tileMirror()` takes the mirror `fx.js` makes and replaces its fragment shader only (the header of `fx.js` asks
  scenes not to edit it, so the change lives in `hall-floor.js`): on the tiles it reflects by the angle (6 %
  straight down to 50 % at a glancing one) instead of 16 % everywhere, each tile shows the picture a hair shifted
  (since 12/23 by no more than a twelfth of the tile's depth on screen, section 9), a joint shows none. West of the
  partition it is as it was. It throws if the mirror's shader no longer has what it needs.
- The mirror no longer draws the layers' own graphics (route lines, pulses, the power glow, the data layer's label
  sprites). On a polished floor they were colored smears (`VF/before/gb300-data-row6.png` shows one). The hardware
  is still reflected. This also takes those draws out of the mirror pass. The stage draws the mirror through
  `mirror.userData.renderMirror`, not only through three's own hook, so both are wrapped.

### 1.5 Overlays at eye level (`hall.js`, end of `build()`)

One watcher on `viewWatch`. Inside the data hall (east of the partition since 12/23; the first build took the whole
footprint, so the power room's glow was toned too) and below 2.5 m: the power glow's `uBoost` at 40 %, every pulse's
`gain` at 50 %, the route dashes at 50 % opacity and 60 % width, their halo at 30 % and 60 %. Back to full by 2.9 m,
and within 1.5 m of the walls' line, so neither climbing nor walking in steps. Outside and above: untouched. No path,
count, id or place changes. The power glow's strength also belongs to the render tier (`setTier`), so the watcher
keeps the tier's value and multiplies it.

The ramp ends at 2.9 m on purpose: the rack uplinks' part view stands at 3.39 m and the coolant unit's at 3.1 m, and
there the overlays are the explanation. Three part views sit lower. The fire detector's camera is fitted to 2.85 m,
so it has nearly all of the overlays. The two switch-face close-ups (`leaf`, `optics`) stand at 1.83 m and get the
toned overlays, but no route line or pulse is in their frame: shot before and after, they match but for which port
lights happen to be lit.

### 1.6 Status lights

`glowMat` inside `build()` is now a cache by color, strength and opacity over `kit.js`'s. The builders merge by
material, so the lights of one color are one mesh. Checked: nothing in `hall.js` or `stage.js` writes to one of these
materials after it is made (`cutTop`, `tap`, `stageMats` are only handed to builders and an instanced mesh).

## 2. Numbers (the first build's; section 9 has the numbers after the check)

Read off my own pictures (1580 x 866 view) with a throwaway script: Rec. 709 luma of the 8-bit picture, patches as
fractions of the frame. GB300, power layer, unless said.

| Measure | Before (`VF/before`) | After | Target |
|---|---|---|---|
| `open` frame mean | 44.7 | 62.7 (62.7 without stand-in lamps) | at least 60 |
| `hero` aisle floor patch | 34.2 | 138.0 (137.7) | at least 90, Unreal about 125 |
| `aisle3` aisle floor patch | 34.9 | 134.5 (134.1) | |
| `row6` floor patch | 36.3 | 144.9 | |
| Power room region in `open` | 74.3 | 84.9 | as readable as it is |
| `hero` rack front, left / right | 26.6 / 17.1 | 41.5 / 34.3 | |
| Pixels over 250, worst of all 41 pictures | 0.0007 % | 0.0016 % (both the data layer's routes in `open`) | nothing clips |
| White coolant unit in `rack`, 99th percentile | 182 | 216 | under 235 |
| `open` frame mean, GB200 / Rubin / H100 | 44.6 / 45.0 / 46.2 | 62.6 / 62.9 / 62.8 | at least 60 |
| `hero` floor patch, GB200 / Rubin / H100 | 34.3 / 33.6 / 39.3 | 138.1 / 137.8 / 137.7 | at least 90 |
| `open` frame mean, data / heat layer | 62.6 / 45.3 | 77.2 / 63.2 | |
| Phone `open` frame mean, GB300 / H100 | 46.1 / 46.6 | 59.9 / 59.5 | |
| Phone `hero` floor patch | 37.5 | 141.7 | |

The brightest pixel outside the page's own buttons is 251 (the data layer's routes from the overview); on the power
layer it is 250 or less. The floor reads lighter than Unreal's 125. Lowering it costs the opening frame, which has
2.7 to spare on desktop and none on the phone, where the opening frame reads just under 60.

Counts (`count.mjs desktop,phone gb300,h100 power opening,aisle`, on commit `ae71dcf`; before from
`VF/before/counts.md`):

| Form | Generation | View | Draw calls, before | after | Triangles a frame, before | after |
|---|---|---|---|---|---|---|
| desktop | gb300 | opening | 984 | 798 | 12,572,305 | 12,174,657 |
| desktop | gb300 | aisle | 635 | 580 | 11,670,632 | 11,275,576 |
| desktop | h100 | opening | 788 | 724 | 10,036,397 | 9,729,985 |
| desktop | h100 | aisle | 568 | 527 | 9,128,517 | 8,824,697 |
| phone | gb300 | opening | 342 | 303 | 3,221,579 | 3,221,577 |
| phone | gb300 | aisle | 201 | 200 | 2,913,640 | 2,913,638 |
| phone | h100 | opening | 275 | 272 | 2,785,919 | 2,785,917 |
| phone | h100 | aisle | 178 | 177 | 2,483,988 | 2,483,986 |

Triangles built: 4,043,944 to 4,043,942 (GB300 desktop), 3,210,604 to 3,210,602 (H100 desktop), 3,471,529 to
3,471,527 and 2,997,829 to 2,997,827 on phones: the two of the joint sheet. Desktop GB300 opening by pass, before to
after: shadow 113 to 113 calls, mirror 331 to 222, view 332 to 293, ambient occlusion 189 to 151, post 19 to 19.
The triangles a frame fall on desktop in the mirror's pass alone (3,689 thousand to 3,292 thousand), which I put
down to the overlays it no longer draws; I did not attribute them object by object.

Memory: the light map is 524,288 bytes on desktop and 262,144 on phones (two bytes a texel, no mipmaps). The joint
lines' 64 x 64 canvas texture is gone (about 22 KB with mipmaps). The counter's own texture figure does not change
(213.8 MB on GB300 desktop before and after, 69 textures to 68): it reads a material's own fields and a shader
material's `uniforms`, and the map is a uniform of a patched standard material, so add the map by hand. The renderer
holds 113 textures before and after. Download: no asset; `hall-floor.js` is 22.7 KB of source
before minifying.

## 3. What was tried and put back

- **Key above 2.0.** At 3.0 the opening frame read 65 but the polished pipes on the back wall bloomed to white
  (2.87 % of that region over 225, against 1.13 % before, with a visible halo). At 2.0 it is about 2 %.
- **Fill at 0.75.** It put a white glare on the containment's glazed roof in the rack uplinks' view. The fill stands
  14 degrees up in the south-east, so any camera looking that way over a glossy level surface sees it. Back at 0.48
  the glare is the one that was there before, a little brighter with the rest of the room (the right-hand corner of
  that view, pixels over 200: 17.0 % against 13.5 % before; over 235: 0.13 % both). It cost the opening frame 0.9.
- **Rail diffuser glow above 1.2.** The bloom threshold is 1.25 and the diffuser's blue reaches it at 1.25: at 1.4
  the old rails turned to white bars in the `high` view.
- **Hiding the whole data-layer group from the mirror.** It holds the breakout's hardware too, so only its label
  sprites are left out.

## 4. For the other packages and the director

1. **The floor shows lamps that are not in this branch.** The pools and the lamps' image on the tiles are drawn
   where `hall-aisle-plan.js` puts package K's strip lamps. With this branch alone the floor has a line of light
   down each aisle and nothing overhead that makes it (`no-stand-in/` shows it). It needs K's lamps to make sense.
2. **Package K's lamps and the rack uplinks' part view.** That view's camera is fitted to (-1.2, 3.39, -7.0), 0.6 m
   from aisle 2's lamp line and 13 cm under the lamps' face at 3.52 m. With my stand-in lamps the two nearest
   fittings lay across the top of its frame as a bar about 110 pixels thick. The real lamps will do the same unless
   they are kept out of that view or the view is moved.
3. **`tools/look-diff.mjs`** will fail for the hall by design: its baseline has to be shot again after this. I did
   not run it.
4. **The fill light** is a glare source for any low camera looking south-east (section 3). A new part view at eye
   level that looks that way will show it on the tiles.
5. **The floor's light map takes its lamps from `hall-aisle-plan.js`**, the same record K hangs them from. If K
   moves, drops or re-spaces fittings anywhere but in that file, the pools will not sit under the lamps.
6. The plan's line numbers for `hall.js` are the older commit's, as the critic says.
7. In `row6` there is a ladder of short dark bars on the open floor at about x -6 to -2, z 7. They are the key's
   shadow of something overhead with rungs: they are in the picture without the mirror and without my stand-in
   lamps. I did not trace which object casts them. On the old dark floor a shadow there would not have shown.
   (12/23: traced, section 9. They are the busway's tap-off boxes.)
8. The plan's test baseline says 79 files and 1,939 tests. My run of `adca81e`, before my test file existed, counted
   1,940 tests in 79 files.
9. The switch-face close-ups (`leaf`, `optics`) show a printed model name on the switch's face. It is there at
   `3a4654f` too and is not from this package; I name it because the plan's rule 6 allows no wordmarks.

## 5. Not done, or not sure

- **The equipment is not less flat.** The relight raised the lights nothing blocks. The floor carries the shade now;
  cabinet faces and tops do not.
- **The lamps' image is soft.** It reads as a pale streak down the aisle with a few glints, not as the crisp row of
  bars in the Unreal still. Made crisper it read as mislit tiles, so I left it soft. It is not visibly broken at the
  joints from eye level: the joints are too thin at that distance.
- **Phones:** I shot `open` and `hero` and counted draw calls. I did not time a frame (`tools/perf.mjs` is the
  director's). The floor's shader costs more per pixel than the plain slab did; one full-floor transparent sheet is
  gone. Which wins on a phone is not measured. The phone's opening frame reads 59.9, a hair under the desktop
  target of 60.
- **A part view with a route line in frame below 2.5 m** does not exist today, so the toned overlays were judged
  only at my own eye-level cameras (`hero`, `aisle3`, `row6`, `rack`), not in a part view.
- **Stand-in lamps.** My pictures at the shared cameras have strip lamps drawn at run time by my picture tool where
  the plan puts K's. They are not in any commit. The three pictures in `no-stand-in/` are the committed state alone.
  The part views were shot without stand-ins.
- **The mirror on tier 0** was judged in the `hero`, `aisle3` and `row6` pictures only.
- **Tiers 1 and 2 on desktop** (no mirror, lighter post) were not shot on their own; the phone pictures are the only
  ones without the mirror.

## 6. How to tune it

`FLOOR` in `hall-floor.js`: `color` (the tile), `poolGain` (the pools), `beam` (how tight a pool is), `lampGlow`,
`spread` and `streak` (the lamps' image), `shade` and `shadeM` (the cabinets' shade at three widths), `pod`.
`LIGHT` and `EYE` in `hall.js`. `tileMirror(mirror, { near, far })` for the mirror's strength by angle.

## 7. Pictures

In `VF/after/L/` (the session's scratch folder, not the repo), named `<gen>-<mode>-<name>.png`:

- GB300 in power, data and heat: `open`, `aisle3`, `hero`, `rack`, `row6`, `high` (18).
- GB200, Rubin and H100 in power: `open`, `hero`, `row6` (9).
- Phone (430 x 860): `gb300-phone-open`, `gb300-phone-hero`, `h100-phone-open`.
- Part views, without stand-in lamps: `gb300-power-part-racks`, `-cdu`, `-containment`, `-optics`,
  `gb300-data-part-uplinks`, `-leaf`, `-optics`, `gb300-heat-part-fire`.
- `no-stand-in/gb300-power-open`, `-aisle3`, `-hero`: the committed state alone.

All but the part views and `no-stand-in/` have the stand-in strip lamps (section 5).

## 8. Gates

The browser gates and the counts ran on `ae71dcf`. The commit after it, `a686e5a`, changes comments only (every
changed line is a comment); the type check and the unit tests ran on `a686e5a`. "Before" below is the same gate run
against the director's server of `3a4654f`.

| Gate | Result | Last lines |
|---|---|---|
| `npm run typecheck` | pass | `tsc --noEmit`, no output |
| `npx vitest run` | pass | `Test Files  80 passed (80)`, `Tests  1953 passed (1953)` |
| Page errors | none | no `ERR` or `CON` line: GB300 in power, data and heat, GB200, Rubin and H100 on desktop; GB300, GB200, Rubin and H100 on the phone profile; the eight part views |
| `blenderCoverage.unconverted` | `[]` | on each of those loads that printed it (desktop and phone, four generations) |
| `ONLY_SCENE=2 node tools/flows.mjs` | pass, exit 0 | `hall  9705  0  0  0 \| 214348  642 \| 0`, `15 scenarios; 0 flow defects`, `no page errors` |
| `ONLY_SCENE=2 ACCEL=<gen> node tools/coplanar.mjs` | exit 0, four generations | 2 overlap groups on GB300, GB200 and Rubin, 8 on H100: the same groups before |
| `ONLY=hall node tools/flights.mjs` | red before and after, exit 1 | `hall: 29 flights, 15 through geometry`, `no page errors`; before: the same line and the same 15 flights by name |
| `node tools/views.mjs desktop all` | red before and after, exit 1 | 8 stops not clear, `no page errors`; before: the same 8 and one more in level 4 |
| `tools/look-diff.mjs` | not run | fails by design after a relight; its baseline has to be shot again |
| `tools/perf.mjs` | not run | the director's |

The 8 stops of the views gate: two in the hall, both the H100 hall's fan wall (`2:power:fanwall` and
`2:heat:fanwall`, "3D blocked by Mesh #cbcdce at 65%"), and six in level 4, which this branch does not touch
(`4:power:gpu` on four scenarios, `4:data:gpu`, `4:data:c2c`). None is new: each of the six scenarios was run
before as well and shows the same stops (the Rubin scenario one more before, `4:power:gpu`, which cleared on the
gate's retry in my run).

One line that is not a page error: a single `net::ERR_NO_BUFFER_SPACE` on one resource during a round-2 part-view
shot, on a machine running several browsers at once. The picture was complete and it did not come back in any
later load.

## 9. The check and the repairs (12/23/2026)

A second session checked the build: its own pictures at every shared camera (GB300 in power, data and heat; GB200,
Rubin and H100; the phone profile for all four generations; four part views), twelve cameras off the shared path
taken on this branch and on the server of `3a4654f`, a ring of cameras 9 m up around the rows (eight directions
over the H100 hall, three over GB300), the gates, the counts and the rules. Four things were changed, each in its own commit.

### 9.1 What was wrong, and what was done

1. **The pale tile washed out the overview** (`1547a0f`). From the opening view the floor read 141 of 255. The Unreal
   overview's floor reads about 50 to 115, so ours was lighter than anything in the reference. The layers' additive
   overlays lost their contrast on it: the power glow at a row's foot, seen from straight above, read 71 in red minus
   blue at `3a4654f` and 37 on the pale tile; the heat layer's supply-water lines on the open floor were much
   fainter; on the phone the hall read as a near-white slab. The tile is `0x626467` now (the Unreal tile is
   `#4d4f51`) and the pools are twice as strong (`poolGain` 2.2), so the aisles keep their light and the open floor
   steps back. The same glow now reads 47.
2. **Glare** (`e5571e8`). The relight moved the key to the south, and a camera that looks back toward it sees its
   highlight on every polished pipe and glossy roof. From `high` over the DGX H100 rows (the builder shot that view
   for GB300 only) 0.321 % of the frame was over 245, against 0.055 % before. The edge light's glint on the white
   cabinet roofs, seen from the front-left over the H100 rows, had grown 25 times (0.029 % to 0.766 %). The key is
   1.8 now and the edge 0.32. That eases both and removes neither (9.3).
3. **The overlays were toned in the power room too** (`106e0df`). The watcher measured from the building's west
   wall, so at eye level in the power room the power glow fell to 40 % on a slab that did not change. It measures
   from the partition now.
4. **The mirror broke far tiles into blocks** (`627c8af`). Each tile shows the mirror's picture shifted by a fixed
   0.75 % of the screen. A tile far down an aisle is a few pixels deep, so the shift was several tiles' worth and the
   floor showed stepped blocks along every bright edge it mirrored: plain in a contained hot aisle, along the power
   glow's reflection. The shift is now held to a twelfth of the tile's depth on screen. Near tiles are as they were.

Also: the test's title no longer says "pale", and one more comment has the American spelling.

### 9.2 Numbers after the check

Same method as section 2, my own pictures in `VF/after/L/check/` (the builder's state, shot by me the same way, is in
`check/builder-state/`). No stand-in lamps in any of them: every picture is the committed state alone (the first
build's pictures in `VF/after/L/` have lamps drawn in by its picture tool, as its section 5 says).

| Measure | Before (`VF/before`) | First build | After the check | Target |
|---|---|---|---|---|
| `open` frame mean, GB300 | 44.7 | 62.6 | 56.6 | at least 60 (plan); see below |
| `open`, the lit part alone (pixels over 30): mean / median | 87.1 / 74 | 113.2 / 122 | 105.6 / 97 | Unreal overview: 105.5 / 98 |
| `open` floor patch | 42 | 141 | 100 | Unreal overview's floor: about 50 to 115 |
| `hero` aisle floor patch | 34 | 130 | 109 | at least 90; Unreal about 125 |
| `row6` floor patch | 36 | 138 | 108 | |
| Power room region in `open` | 70.5 | 83.3 | 80.6 | as readable as it is |
| `hero` rack front, left / right | 24.9 / 18.4 | 45.6 / 37.7 | 44.8 / 37.0 | |
| `rack`, 99th percentile | 175 | 215 | 214 | under 235 |
| `high`, share of the frame over 245, GB300 | 0.010 % | 0.005 % | 0.007 % | |
| `high`, share over 245, H100 | 0.055 % | 0.321 % | 0.262 % | no worse than before: not met (9.3) |
| Power glow at a row's foot from straight above (red minus blue) | 71 | 37 | 47 | |
| `open` frame mean, GB200 / Rubin / H100 | 44.6 / 45.0 / 46.2 | 62.5 / 62.8 / 62.8 | 56.5 / 56.9 / 57.4 | |
| `hero` floor patch, GB200 / Rubin / H100 | 34 / 33 / 38 | 130 / 129 / 129 | 109 / 109 / 110 | at least 90 |
| `open` frame mean, data / heat layer | 62.6 / 45.3 | 77.4 / 63.0 | 72.1 / 57.1 | |
| Phone `open` frame mean, GB300 / H100 | 46.1 / 46.6 | 60.0 / 59.4 | 55.0 / 54.7 | |
| Phone `open` floor patch | 56 | 160 | 116 | |
| Phone `hero` floor patch | 40 | 133 | 114 | |
| `hero` floor patch on desktop tier 2 (no mirror) | | | 117 | |

**The opening frame's mean is under the plan's 60, on purpose.** That target compares our frame with Unreal's 77.9,
but 55 % of our opening frame is the dark stage around the building (pixels under 30) and 26 % of the Unreal
overview's is. Measured over the lit part alone, the first build was brighter than the reference (mean 113, median
122, against 105.5 and 98) and the frame after the check matches it (105.6 and 97). Reaching 60 over the whole
frame means a floor near 140, which is what washed the overlays out. If the director wants 60 all the same, it is
one line, `FLOOR.color` in `hall-floor.js`. Tried at run time: `0x707275` gives a frame of 58.3 with the open floor
at 118, the `hero` floor at 124 and the glow at 40; the first build's `0x86888a` gave 62.6, 141, 130 and 37.

Counts (`count.mjs desktop,phone gb300,h100 power opening,aisle`, run on `106e0df`; the commit after it changes one
fragment shader and nothing that is counted): the same as the first build's table in section 2, row for row. Desktop
GB300 opening 798 draw calls (984 before) and 12,174,657 triangles a frame (12,572,305); aisle 580 (635); H100 724
(788) and 527 (568); phone GB300 303 (342) and 200 (201); phone H100 272 (275) and 177 (178). Triangles built: two
fewer on every form. The package's share (no new triangle, fewer draw calls) is met.

### 9.3 What is left

1. **Glare moved; it did not go.** Eight cameras in a ring around (0, 0.8, -1), each 9 m up and 12.9 m out. The
   share of the frame over 245 from three of them, behind the rows looking forward (0, 9, -13.9) / back-right
   (9.1, 9, -10.1) / front-left (-9.1, 9, 8.1): GB300 0.007 / 1.569 / 0.020 % before and 0.842 / 0.537 / 0.011 % now;
   H100 0.012 / 1.395 / 0.029 % before and 0.366 / 0.656 / 0.115 % now. The worst direction is better than it was (a
   third to a half of the blown pixels) and one that was clean, from behind the rows looking toward the key, now has
   a white haze over the cabinet roofs on its right-hand side. It is the key's mirror image on glossy level
   surfaces: any direction of the key puts it somewhere. The old direction was tried again and stripes every cold
   aisle's floor with the trays' shadows; directions between the two were no better. What would remove it is rougher
   roofs and pipes (`MAT.pipeSteel` is metal 1 at roughness 0.40), which is not this package's to change.
2. **H100 from `high`** is the same thing: 0.262 % over 245 against 0.055 % before, a harder glint on the pipes
   that cross the frame. Before, the same pipes had a broad soft sheen.
3. **The row of small shadows on the front floor** (section 4, item 7) is cast by the busway's tap-off boxes (`Blender
   hall finish TAPOFF`, at y 3, z 10.2 to 10.3), found by tracing rays from the floor toward the key against the
   shadow casters. They are real shadows of real parts; on the darker tile they read as soft bars. Left as they are.
4. **The floor changes tone in a straight line at the partition's opening** (x = -12, z -4 to 6): tiles on one side,
   the power room's dark slab on the other, nothing standing on the line. A threshold strip the wall's thickness
   would make it read as meant. It needs either geometry (not in this package's share) or one more band in the
   floor's shader.
5. **On the phone the hall's floor reads 116** from the opening view (the phone's picture is brighter than the
   desktop's throughout: 56 against 42 before), and the glow at the hall rows' feet is fainter than it was on the
   dark slab. A darker tile for phones alone was tried at run time (`0x545659`: floor 100) and made little
   difference to the glow, so the phone keeps the desktop's tile.
6. **The plan's 60 for the opening frame** is not met (9.2).
7. Still true from sections 4 and 5: the floor shows the lamps' line and pools with no lamp overhead until package
   K's lamps are merged; the equipment is lit as flat as it was (the shade is on the floor); `tools/look-diff.mjs`
   needs a new baseline; the power room reads about 10 of 255 brighter than before (the hemisphere is one light for
   both rooms).

### 9.4 What the first build's notes got wrong

- "Outside and above: untouched" (1.5) was not true of the power room at eye level. Fixed.
- The glare check was made on GB300 and from the shared cameras. The H100 hall from `high`, and a camera behind
  the rows or front-left of them, was not looked at.
- Section 2's "worst of all 41 pictures, pixels over 250" is right for those pictures and says nothing of the
  directions above.

What held up: the type check and the unit tests; no page errors; `blenderCoverage.unconverted` empty on four
generations, desktop and phone; the eight lights with their names, parents and counts; the flows' paths, the
hotspots and the power draws, which give the same digest on this branch and on `3a4654f` (GB300 and H100); the
counts, to the triangle; the flights and views gates red in the same places at `3a4654f` (9.5); the glare in the
rack uplinks' view being the one that was there.

### 9.5 Gates after the check

| Gate | On | Result |
|---|---|---|
| `npm run typecheck` | `627c8af` | pass |
| `npx vitest run` | `627c8af` | pass: `Test Files  80 passed (80)`, `Tests  1953 passed (1953)`. One run before it, with three other sessions' gates on the same PC, timed out one tray test at 30 s (`tray-front-fill.test.ts`, gb200); that file passes alone and the suite passed whole on the next run |
| Page errors | `627c8af` | none in 68 pictures and 8 probe loads: GB300 in three layers, GB200, Rubin, H100, all four on the phone profile, four part views, 15 cameras off the shared path |
| `blenderCoverage.unconverted` | `627c8af` | `[]` on all four generations, desktop and phone |
| Lights | `627c8af` | 8 on every load: 1 hemisphere, 3 directional, 4 area lights, all four children of the scene, `Aisle light rail 1` and `2` among them; `actualAreaLights` 4; the rails' group reaches y 7.31 and glows |
| `ONLY_SCENE=2 node tools/flows.mjs` | `106e0df` | pass: `hall 9705 0 0 0`, `15 scenarios; 0 flow defects`, `no page errors` |
| `ONLY_SCENE=2 ACCEL=<gen> node tools/coplanar.mjs` | `106e0df` | exit 0; 2 overlap groups on GB300, GB200 and Rubin, 8 on H100; the same groups at `3a4654f` (GB300 and H100 run there) |
| `ONLY=hall node tools/flights.mjs` | `106e0df` | red, exit 1: `hall: 29 flights, 15 through geometry`; at `3a4654f` the same line and the same 15 flights by name |
| `node tools/views.mjs desktop all` | `627c8af` | red, exit 1: 8 stops not clear, two in the hall (the H100 fan wall in power and heat) and six in level 4; the H100 scenario at `3a4654f` shows the same three |
| `tools/look-diff.mjs`, `tools/perf.mjs` | | not run (the first fails by design after a relight; the second is the director's) |

`627c8af` changes the mirror's fragment shader only, so the gates that read geometry and routes (flows, coplanar,
flights) and the counts were not run again after it.
