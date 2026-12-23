# Hall aisle, package L: light, floor and overlays (12/22/2026)

Branch `vf/light`, cut from `3a4654f`: `adca81e` (the build), `ae71dcf` (round 3 and the floor's test), `a686e5a`
(comments only), then this note. Nothing here was pushed, merged or deployed. Scope: the lights in
`src/scenes/hall.js`, the hall's floor, the floor mirror call, the look (`visual-direction.js` profile 2 and `look`),
the overlays' strength at eye level, and the status lights' materials. No new light, no new triangle, no new file to
download, no new package.

## 1. What was built

### 1.1 The relight (`src/scenes/hall.js`, `LIGHT`)

The same eight lights. Values before and after:

| Light | Before | After | Note |
|---|---|---|---|
| Hemisphere | 0.67 | 1.2 | |
| Key (the only shadow caster) | 1.65 at (-40, 60, 45) | 2.0 at (-28, 55, 60) | shadow frustum's west edge -48 to -56, `shadow.radius` 3 |
| Fill | 0.48 | 0.48 | tried 0.75, put back (section 3) |
| Edge | 0.5 | 0.5 | |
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
x = -12: a pale neutral grey (`0x86888a`, roughness 0.2, no metal), 600 mm tiles in world space, a 5 mm joint at 42 %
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
  straight down to 50 % at a glancing one) instead of 16 % everywhere, each tile shows the picture a hair shifted,
  a joint shows none. West of the partition it is as it was. It throws if the mirror's shader no longer has what it
  needs.
- The mirror no longer draws the layers' own graphics (route lines, pulses, the power glow, the data layer's label
  sprites). On a polished floor they were colored smears (`VF/before/gb300-data-row6.png` shows one). The hardware
  is still reflected. This also takes those draws out of the mirror pass. The stage draws the mirror through
  `mirror.userData.renderMirror`, not only through three's own hook, so both are wrapped.

### 1.5 Overlays at eye level (`hall.js`, end of `build()`)

One watcher on `viewWatch`. Inside the footprint and below 2.5 m: the power glow's `uBoost` at 40 %, every pulse's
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

## 2. Numbers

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
