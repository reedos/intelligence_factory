# Carrying the Unreal build's model changes back to the site (started 12/03/2026)

Branch `model/unreal-carryback`, cut from `fix/hardware-audit-2026-10-30` (ebc500d). Reed, 12/03/2026: the live site
should take on the changes made to the models in the Unreal build (`C:\Users\reedo\projects\if_unreal_59`), which was
exported from the audit branch on 10/31/2026 and changed after that. Local commits only; merge and deploy are Reed's.

Each section gives the old value, the new value and where the new one comes from. The Unreal side's own records are
`Docs/HD-LOG.md`, `Docs/STEP4-PROGRESS.md` and `Docs/FIDELITY-VIDEO-NOTICE.md` in that project.

## 1. Hall frame time (a fix to the audit branch itself, not a carry-back)

Measured 12/03/2026 on this PC (RTX 5090, `tools/perf.mjs desktop`, dev server, `visualizer.html`), GB200 100 MW warm:

| Hall, layer | main 3ef8bef | audit ebc500d | this branch |
|---|---|---|---|
| power: median, p95, draw calls | 8.6-9.3 ms, 10-11 ms, 1,246 | 24.5-25.2 ms, 33 ms, 2,092 | 9.7 ms, 11-12 ms, 1,071 |
| data | 9.9-10.6 ms, 11-13 ms, 1,038 | 22-24 ms, 28-36 ms, 1,450 | 11.5-11.7 ms, 14-16 ms, 1,119 |
| heat | 8.3-9.1 ms, 10-12 ms, 1,088 | 17.5-20 ms, 33-35 ms, 1,500 | 9.4-9.7 ms, 11 ms, 1,169 |

The audit branch failed the tool's 16.7 ms p95 limit on all nine hall cases in three runs; this branch passes all nine
in two runs. (Main read 13-21 ms medians in one of its three runs; the tool's header describes such slow spells.)

Cause: the power blocks added by the audit drew each block's copies separately. Visible drawables in the hall's power
layer went from 399 (main) to 709, and every drawable is drawn about three times a frame (the view, the floor mirror,
the ambient-occlusion depth pass), so frame time follows the count. Now 308.

- Unit substations: twelve `hallFinishInstances('HALL_UNITSUB', [one matrix])` calls (84 meshes) became one call with
  twelve matrices (7 instanced meshes).
- Power flows: every route was its own `Flow` (an instanced pulse mesh and a trail mesh each). Routes of one kind now
  share one `LaneFlow`: the buried 34.5 kV feeders, the bus ducts, the lineup interconnects, the busway feeders per side,
  the busway runs, and the sampled rack drops per side. `LaneFlow` gained two options for this: `trail` (every lane's
  tube merged into one mesh) and `spread` (lanes start out of step, as separate flows did).
- Flow audit: a lane flow marked `auditLanes` is walked route by route, each with its own source and sink. The hall
  gate reads the same before and after the change: 9,600 routes, 214,366 conduit samples, 642 declared.

Also fixed, found by that gate on the audit base: on the 800 V DC lineups the route rising out of the second
solid-state transformer passed through a cable-tray rung (24 findings, 12 routes). The tray now has no rung where a
section's cables rise. Hall gate after: 0 findings.

Picture: `tools/gpushot.mjs` stills of the hall, the unit substation, the switchgear and the busway on the power layer,
before and after, differ only in where the moving pulses are.

Not done: three.js spends about a third of the hall's main-thread time re-looking-up shader programs as the renderer
alternates between the view and the floor mirror (`getProgram` and `getParameters` under `setProgram`, 27 % of samples,
on main as well). That is the next lever if the hall needs to be faster on laptops.

## 2. Hall: carried from the Unreal build

| What | Old | New | From |
|---|---|---|---|
| Coolant pipes (facility headers, risers, CDU branches and drops, the rack loop's headers and drops) | painted blue `0x2f63c9` (supply) and red `0xc3414f` (return) | bare steel, `MAT.pipeSteel` `0xcbcdce`, roughness 0.40, metal | Reed, 11/14/2026: coolant pipes, tubes and hoses are neutral steel on every level. Unreal `ue_if_hall_finish.py` (linear 0.60, 0.61, 0.62; metal 1; roughness 0.40) |
| Pipe wording: the facility-water card, the evidence rows `hall-pipework-detail` and `pipe-markers` | blue and red named as the pipes' colours | blue and red named as the flows' colours | Unreal `text_fixes.json` (11/14/2026), same words |
| Connector shells on single-mode cord ends, patch ports and the CPO chassis keys (`mpoBody`) | aqua `0x2fb6c9` | green `0x3fae4a`, the green `hall-breakout.js` already uses for its MPO-12/APC shells | Unreal `ue_if_hall_optics.py` (11/14/2026): aqua is the multimode marking; these are single-mode APC connectors |
| Sprinkler branch lines | three separate lines, each starting in the air | one cross main past the row ends feeding the three lines through tees | Unreal `ue_if_hall_shell.py` (11/14/2026). Sizes and the main's place are representative |

Kept as they were: the smoke-sampling pipe (red, as in Unreal), the four capped coolant couplings on the CPO comparison
chassis (blue and red caps are identification), the green pipe markers, and the blue and red of the heat layer's flows
and legend. The campus's water mains are not changed here; Unreal has not changed them either.

Not carried from the Unreal sprinkler work: its red pipe colour (the site's galvanised pipe is kept, and red stays the
smoke-sampling pipe's alone) and its hanger rods (they hang from a roof deck the site's cutaway does not draw).

Checks: 1,816 tests, typecheck, `tools/claims.mjs` 0 problems, hall flow gate 0 findings. Stills before and after:
facility water loop, coolant distribution unit, leaf switches, hall overview (heat layer). The cross main was not
looked at in a close view.

## 3. Campus: the halls' south-facade sign (carried from the Unreal build)

| What | Old | New | From |
|---|---|---|---|
| "HALL A/B/…" on the long south facade of the single-story hall | 12 × 3.5 m, centred 26 m from the west end: its first 4 m on the louvre slats and its second half behind the leaning portal column | 6.2 × 1.8 m, centred 27.5 m from the west end, on the plain panel between the slats and the column; position and width scale with a hall drawn shorter | Unreal `ue_if_hall_sign.py` (11/18/2026), from a film-QA finding. Facade measures from `campus-architecture` HALL: slats from 7.05 to 24.15 m of each 26.15 m bay, column from about 32 m |

Left as they were, as in Unreal: a hall drawn under half length (the 10 MW campus), the two-story building (another
facade), and every hall's east-end sign. Stills: `research/unreal-carryback-review/before3_sign.png`, `after3_sign.png`
(GB200 100 MW, where the hall is drawn at 0.876 of its length and the sign comes out 5.4 m wide).

## 4. Compute tray, GB200 and GB300: the cooling layer seated on the chips, with a lift

Reed, 12/03/2026: "Seat and add lift". For the Unreal build he had written on 11/02/2026: "the GPU cold plates are
floating off the actual GPUs ... both the rack view and the tray view, we should correct this. We can separate them
when we explode the hardware". The site drew the plates lifted 0.55 tray units all the time (assumption
`tray-coldplate-lift`: "The gap is explanatory, not a real clearance") and had no control to move them.

| What | Old | New | From |
|---|---|---|---|
| Cold plates (GPU, Grace, ConnectX) | copper centre at 0.68 for every plate, 0.51 to 0.52 above the packages | seated: copper face 0.126 (GPU), 0.124 (Grace), 0.144 (ConnectX), each 0.004 (0.4 mm of thermal interface) above its package | Unreal `seat_plates.py` (11/02/2026): the same drops, 0.514 / 0.516 / 0.496 |
| HBM stacks on the GPU package | 0.03 tall, top at 0.132, 0.010 above the dies | 0.02 tall, top at 0.122 with the dies | same script (`hbm_to_die`): a CoWoS package is ground co-planar, so one flat plate meets dies and stacks |
| ConnectX chips and their plates (`NVL_NIC`) | z -1.07 | z -1.13 | same script (`NIC_DZ` -0.06): a plate centred at -1.07 reached z -0.90, over the DensiLink header whose rear edge is at -0.935; that only worked while the plate floated |
| The two hose loops per board (`nvlHose`) | at the lifted fitting height 0.86 / 0.92, straight over everything | at the seated fitting heights (0.346 to 0.424): up and forward along the board's outer edge, over the outer NIC and GPUs, forward over Grace and the inner NIC, out between the two NICs' cable boots, along the fans and into the block from behind | same script (`new_hoses`), the same control points |
| Hoses and the two side-wall tubes | EPDM jackets tinted navy and maroon | stainless (`MAT.pipeSteel`); the ID bands either side of each fitting keep blue and red | Reed, 11/14/2026 (neutral steel on every level; "Keep bands") |
| Hose section | 10 sides | 16 sides | Unreal `tray_round.py` rounded them to 32; 16 is this model's budget |
| GB300: the four drive cables to the NIC mezzanine | across the NIC row at y 0.385 | across the inner NIC's seated plate at y 0.336 in two lanes (z -1.034 and -0.962), under its hose and between its fitting and the DensiLink boots; the outer pair leaves the centre channel at 0.146 (was 0.14) | Unreal `seat_plates.py` `gb300_cable` (lanes -1.03 / -0.97, y 0.33), adjusted until this model's own checks pass |
| Viewer | none | **Lift cooling** button and the L key raise the plates, fittings and hoses 0.55 as one piece and seat them again (0.6 s); picking Blackwell GPUs, Grace CPUs, NICs (power and data) or GPU heat lifts them; picking Cold plates seats them. The coolant beads and the plates' pin ride along | Unreal: the L lift and "picking the GPU lifts the cooling first" |
| Wording | card row "Plate height, as drawn: lifted off the chips" | "Cold plates, as drawn: seated on the chips; Lift cooling raises them" (new assumption `tray-coldplate-seated`) | |

How it is built: `tray.js` makes the layer with its own builder and its own named materials (`Cooling layer: ...`);
`build-compute.py` tags those meshes and its own plate parts `ifxLayer = cooling`, batches them among themselves and
parents them to one node, `IFX_COOLING_LAYER`; `compute-blender.js` hands that node to `cooling-lift.js`, which the stage
drives. The rack's pulled tray is the same file, seated, with no control. Cooling layer: 10 meshes, 15,316 polygons.

Checks:
- `tools/blender/check-cooling-seat.py` (new) on both `.blend` files: every triangle of the layer against the rest of
  the tray. 0 clashes; the only contacts are the hose ends in the manifold block's ports. Under every plate the gap to
  the tallest part is 0.004. First GB300 run: 434 intersecting pairs between the hoses and fittings and the drive
  cables, which is what the cable re-route removes.
- The same script with `-- "MCIO twinax"`: the re-routed GB300 cables touch what they touched before (their own plugs,
  one signal-cable crossing, the drive backplane) and nothing new.
- `tray-cables.test.ts` (existing: no cable through hardware or another cable) passes; `cooling-lift.test.ts` (new, 7
  tests) pins the seat heights, the hoses, the layer's group and the lift.
- 1,824 tests, typecheck, claims audit 0 problems. Flow gate: tray 0 findings. Rack: 8 findings on 2 routes (the pulled
  tray's NVLink flows through a small graphite part at tray-rear height), the same 8 on the untouched audit base (fixed in section 7).

Size: `compute-tray-gb200.glb` 2.30 to 2.38 MB, `compute-tray-gb300.glb` 2.32 to 2.35 MB. Loader key `r13seat`.

Stills (`research/unreal-carryback-review/`): `before_tray_overview`, `before_tray_close`, `after_tray_overview`,
`after_tray_seated`, `after_tray_lifted`, `after_tray_gpu` (the pick lifted the cooling), `after_tray_heat`,
`after_rack_tray` (the pulled tray), `after_gb300_seated`, `after_gb300_lifted`.

Not carried: the Unreal tube tees and ferrules (`tray_hose_fittings.py`).

## 5. Vera Rubin tray and DGX H100 server: seated, with the same lift

| What | Old | New | From |
|---|---|---|---|
| Vera Rubin: the nine plates, in three rows (GPUs; Veras; both ConnectX-9 boards and the BlueField-4) | copper face 0.6425 for every plate, 0.42 above the packages | each row sits as one piece, copper face 0.004 above its packages: 0.2215 (GPUs), 0.216 (the others), so the rigid branches stay straight | Unreal `seat_plates.py` `seat_rubin` (11/02/2026): row drops 0.421 / 0.4265 / 0.4265 |
| Vera Rubin: HBM stacks | top at 0.235 | top at 0.2175, with the dies | same script (`hbm_to_die`) |
| Vera Rubin: the two side rails | axis at 0.662 on an under-bar and five support blocks | axis at 0.5476 (0.114 lower), no bar or blocks; every branch end at a rail is a riser up into it. The rails still stand above the midplane service bridge (0.4375) | same script (`rail_drop` 0.1144, `risers`) |
| Vera Rubin: the rear blind-mate couplings | part of the rail | fixed to the tray at the rail's height; they stay when the loop lifts | this site's own: the rack's manifold nozzles meet them (`rack-tray-match.test.ts`) |
| Vera Rubin: bay latches (`build-compute.py rubin_hardware`) | one at the middle of each bay's rear edge | ConnectX-9 bays: 0.2 inboard; front bay: 0.2 aside; BlueField-4 bay: none | same script: they stood in the seated front row's branches and the BlueField-4 plate's inlet |
| Vera Rubin: the front-centre module's cover plate | at 0.255 | at 0.2 | this site's own: the BlueField-4 plate's return branch, seated, runs over it at 0.236 to 0.292 (first check: 42 intersecting pairs) |
| DGX H100: the front-right GPU heat sink | lifted 1.0 on four guide posts, always | seated like the other seven; no posts | Unreal `seat_h100` |
| DGX H100: under every GPU sink | HBM stacks 0.005 and the stiffener ring 0.007 into the sink's copper base, the inductors at its edges 0.011, the dies 0.005 under it | one plane 0.004 under the base: dies, stacks, ring (no screw heads) and inductors all end there | same script ("everything under a base is brought to one plane") |
| Viewer | | Vera Rubin: Lift cooling raises the whole rigid loop 0.45; picking GPUs, Veras, NICs, the DPU or GPU heat lifts; Cold plates, Manifold and Quick disconnect seat. DGX H100: it raises the front-right sink 1.0; picking the GPU lifts, Heat sinks seats | |
| Part views | NIC (and Rubin's DPU) from high on the right | from the front and low, under the lifted cooling: the high views ran through the lifted hoses or branches | `compute-blender.test.ts` "every part view avoids distant opaque obstructions", which now views a lift-on-pick part with the cooling lifted |
| Wording | | one card row and one assumption (`tray-coldplate-seated`) for all four; `tray-coldplate-lift` is gone | |

Checks, all four trays: `check-cooling-seat.py` 0 clashes (expected contacts only: hose ends in the manifold ports,
Rubin's rail ends in its couplings); under every plate the gap is 0.004. 1,826 tests (`cooling-lift.test.ts` 9),
typecheck, claims audit 0 problems, tray flow gate 0 findings on 9 scenarios. Sizes: `compute-tray-rubin.glb` 1.05 to
1.33 MB (the loop's parts are no longer merged with look-alike metal), `compute-tray-h100.glb` 2.07 to 2.14 MB.

Stills: `before_rubin_close`, `after_rubin_seated`, `after_rubin_lifted`, `after_rubin_gpu`, `after_rubin_nic`,
`before_h100`, `after_h100_seated`, `after_h100_lifted`, `after_h100_gpu`, `after_tray_nic`.

Known and left: Vera Rubin's rails and riser tops stand above the tray's own top edge (0.49), as the lifted loop did;
lowering them further needs the midplane bridge redrawn. The rack's flow gate reads 8 findings on 2 routes, as on the
audit base (fixed in section 7).

## 6. Frame time after sections 2 to 5 (12/03/2026, evening; `tools/perf.mjs desktop`, RTX 5090)

Tray and rack are where the audit base had them: tray 1.4 to 2.3 ms median (base 1.5 to 2.2), rack 4.4 to 12.4 ms
(base 5.0 to 10.3); the cooling layer adds 28 draw calls to each (tray GB200 power 336 to 364).

The hall, a correction to section 1: its two runs right after the batching passed the 16.7 ms p95 limit on all nine
cases, but three later runs the same evening did not (medians 11 to 22 ms, p95 about 33 ms on five to eight of nine
cases), with the machine in one of the slow spells the tool's header describes. Measured back to back in that spell,
this branch stayed ahead of the untouched audit base on every case but one (GB200 power 13 to 18 ms against 24.5 to
29.4; H100 power 12 to 16 against 17 to 20), and its draw calls are exact (1,064 against 2,092). So: the hall is back
at main's cost, and main's hall itself does not hold the limit in a slow spell (it read 13 to 21 ms in one of its
three runs). The `getProgram` lever in section 1 is what would move both.

## 7. The rack: cord ends, the opened switch tray, and six faults in the drawing (12/03/2026, night)

Reed, 12/03: "please go forward and continue building all this out". Sources: the Unreal build's rack review
(`if_unreal_59\Saved\step4\understand\rack-site-source.md`, its kits `rack_feed_kit_hd.py` and
`switch_tray_kit_hd.py`, `Docs\STEP4-PROGRESS.md` rows R1 to R12). The Unreal kits are added pieces over a model
that could not be rebuilt; here the drawing itself is corrected, at the site's weight.

| Part | Before | Now | File |
|---|---|---|---|
| Feed cords A and B | eight-sided struts with square corners, an 18 mm jog at the roof entry, 12 mm in the top cap | one round tube with 30 mm bends, straight from the tap's drop to its gland, on the cap | `rack.js` feedPath, feedRoute, cordTube |
| Cord on the roof | loose | saddle cleats (strap, pad, two screws) every 0.2 m; a gland plate with four screws round the brush grommet | `rack.js` |
| Whip ends | a dark box 2 mm inside the shelf | a moulded tee on the cord, a round plug (boot, gland nut, body, coupling ring) on a flanged inlet with four screws on the shelf's rear; Vera Rubin's shelves end 33 mm from the cord, so its plug is the short form | `rack.js` |
| Vera Rubin's upper power shelves | drawn from rows 32 and 34: 1.5U too high, over the lower management switch, a hole under them | from rows 31 and 33 (U39 to U44) | `rack.js` shelfUpper, `compute-hero-detail.py` |
| Cable manager | in the upper management switch's unit, over its face | in the unit above both switches (U46; Rubin U47) | `rack.js` blanking |
| Management leads | rose through the champagne frame's top bar | rise in front of it and turn back over it into the manager | `rack-mgmt-plan.js` |
| Ten black patch leads on the two switches | ended in the air beside the front rail | not drawn on NVL72 racks (the 25 blue leads cable the trays); the DGX H100 rack keeps its five | `rack.js` mgmtHardware |
| NVLink connector housings (108) | stopped 12 mm short of their cartridge | reach it | `rack.js` |
| Cabinet width | 678 mm against a 600 mm frame: the side cover was a 14 mm slab on a 12 mm reveal outside the cabinet, in the neighbor rack; base 620 mm | 600.6 mm: the cover is sheet metal inside the side plane, the base the cabinet's width (H100: 800.6 mm) | `compute-hero-detail.py` side_cover, `build-compute.py`, `rack.js` room |
| Opened NVLink switch tray: coolant | tubes 4 to 14 mm above the tray's wall top (it could not slide in), two crossing through each other, couplings hanging 22 mm over the pan at x 0.185 | under the wall top; one series loop a chip row (supply coupling, left plate, jumper, right plate, return coupling), no crossing; couplings on the pan at the rack's manifold stubs (x 0.196, Rubin 0.202) | `rack-inspection-detail.py` |
| Opened switch tray: NVLink | six connector banks 108 mm in from the rear, nothing from the chips to them | four rear blind-mate modules at the rear edge in line with the rack's four cartridges; flyover twinax in four lanes of three ribbons from board connectors by the chips to the modules | same |
| Opened switch tray: DC harness | above the wall top, ending in the air over a converter | level along the board to a plug on a header on the power board | same |

Checks: typecheck; 1,833 tests (7 new: shelves in their own units under the switches under the manager; cords
straight to their gland in cleats; housings reach the cartridge; the side panel inside the cabinet; no lead through
the frame bar); claims audit 0; rack flow gate 0 findings on 15 scenarios (the audit base: 8 on 2 routes, the
switch tray's links, which ran inside the old connector banks; they now end in the rear modules). Cabinet width
measured in the rebuilt `.blend` files. Rack frame time GB200 power 5.4 ms, 859 calls, 1.72M triangles a frame
(base 5.4 ms, 830, 1.65M). Models: `compute-rack-*.glb` rebuilt (7.84 MB together).

Left: the tray ears and front rails are still 4 mm wider than EIA (H100's are right); the manifold stubs still run
diagonally to the tray nozzles; the DGX H100 rack's five patch leads still end beside the rail; the H100 feed has no
plug detail; no rear bezel or hood.

Stills (`research/unreal-carryback-review/`): `rack_before_*`, `rack_after_*`.

## 8. The hall: four more faults from the Unreal build's notes (12/03/2026, night)

Sources: `if_unreal_59\Docs\handoff\WEBSITE-hall-optics-colours.md` and `WEBSITE-hall-support-racks.md` (requests the
Unreal session wrote for this branch on 11/14 and 11/19; none had been acted on).

| Part | Before | Now | File |
|---|---|---|---|
| Single-mode modules' pull tabs | black | yellow (`Single-mode pull tab (yellow)`, NVIDIA's marking for 2xDR4, DR4 and 2xFR4), a material apart from the co-packaged-optics chassis' black pull handles; the multimode pair keeps its tan tabs | `hall.js` smTabMat |
| Storage and management racks (six) | no power feed | the spine racks' busway carries on east and turns over their rear quarter; a tap-off and a cord to each roof, with its current drawn as one lane flow | `hall.js` svcBusZ, `supportRackPower` |
| Containment doors' bottom rail | drawn from y 0.02 under a floor whose top is at 0.15: 3 cm showed | stands on the floor (0.15 to 0.31) | `hall.js` FLOOR_TOP |
| "POD 0x" sign | at 2.12, 5 cm out: through the door hangers and over the leaves' top rails | on a header panel standing on the door track (2.31 to 2.64) | `hall.js` |
| Cooling unit cabinet | front and rear louvres 2 to 3 mm off their recess plates, the plates 2 to 3 mm off the door and the body, side seams 2 mm off the body | each on its surface | `build-hall-finish.py` cdu(), `hall-finish.glb` |

Checks: 1,833 tests (the support racks' feed added to `campus-blender.test.ts`), typecheck, hall flow gate 0 findings
on 9 scenarios. Left from those notes: the rack fiber drops still climb the outside of the door face; the compute
racks' whips are plumb with nothing at the rack roof; one switch a group stands for all four storage racks' network;
the racks, cooling units and door stiles still start at y 0 inside the slab.

Stills: `hall_before_*`, `hall_after_*`.

## 9. Tray hose ends, the insulator sheets, one hall pin (12/03/2026, night)

| Part | Before | Now | Source |
|---|---|---|---|
| GB200 and GB300 tray, where the hoses end | at the inner GPU plate the supply hose stopped at the fitting and the return hose began one diameter above it, joined by nothing; both ended bare at the manifold block | a capped tee on that plate, from its lid to above the return hose, which both hoses enter; a ferrule round each hose at its manifold port (in the cooling layer, so they lift with it; the rack's pulled tray wears the same model) | Unreal `tray_hose_fittings.py` (11/19) |
| GB200 and GB300 tray, I/O modules' insulator sheets | 0x0f1012, roughness 0.82: read as openings in the chassis floor | 0x303133, roughness 0.6 (black film, about 3 % reflective) | `Docs\handoff\WEBSITE-tray-black-parts.md` (11/11) |
| Hall, "Rack uplinks" pin | over the row's centerline, on a busway tap-off beside the voltage lettering | on that rack's own fiber riser between roof and runway | `WEBSITE-part-pins-and-boxes.md` (11/12) |

From the same pins note, looked at on the site and left: the CPO "today" and "next" views (the site frames its whole
landscape; the fault was in the Unreal fit), Vera Rubin's "Optical modules" view (the cage mouths face the camera
here). Its tray NIC and DPU items were settled in section 5 (pins on the chips, views from the front under the lifted
cooling). The mezzanine boards are still plain black (they sit under the NIC plates until the cooling lifts).

Checks: `check-cooling-seat.py` 0 clashes on both trays; 1,833 tests; tray flow gate 0.

## 10. How the two module levels open (12/03/2026, night)

Reed's choice for the Unreal build (11/05/2026, "Yes, both"): the pluggable and the coherent module open closed, and
picking a part opens them.

| Level | Before | Now | File |
|---|---|---|---|
| Pluggable optics | opens exploded; the Assembly card could close it | opens on the closed module at its assembled camera; a picked part opens it (that was already so); the Assembly card and the V key open and close it | `side-module-blender.js` presentation.startClosed, `stage.js` closeForOpening, openingCamera |
| Coherent optics | always drawn apart, the top housing an x-ray sheet over the board | has a closed view: the board seats on the case's ledges (11.9 mm down), the housing with its gap pad and pull tab onto the case walls (31.7 mm down), solid metal while closed; the level opens closed, with an Open module button (and V); a picked part opens it; flows, pins and the "layers pulled apart" caption show open only | `side-links-blender.js` presentation, `visualizer.html` #assembly-toggle, `stage.js` syncAssembly |

The close distances are the Unreal build's (`ue_if_close.py`: measured in this same `coherent-hardware.glb`; closed
height 13.1 mm against the OSFP's 13.0). Layers are told apart at run time as there: the pad by name, the housing and
tab by standing 30 mm up, the case by ending under 7 mm.

Test browsers keep the open view (`navigator.webdriver`, as for the frame governor; `?closed` opts in), so the gates
under `tools/` measure what they did: flows (module 153, coherent 279, 0 findings), overview framing, pins, part cameras.

The GPU package's assembled opening (Reed, 11/04/2026) followed in section 12.

## 11. The hall's co-packaged-optics comparison switch as a chassis (12/03/2026, night)

Source: the Unreal build's `cpo_chassis_hd.py` (11/19; a 99k-triangle cover over the site's piece). Here the piece
itself is redrawn in `hall.js` cpoFace, in boxes: it was one flat plate with the adapters, laser modules and
couplings standing on it. Now a front-mounted 8U stack in the 19-inch width, bottom up: a 1U brush-strip pass-through,
the 4U switch face (144 MPO adapters under the 18 laser modules, a management cluster at the left, a label strip),
a 2U coolant panel with the four capped couplings on bulkhead flanges, a 1U blanking panel, and ears with captive
screws. Counts are `cpo-switch.js`'s, unchanged; no new material or draw call. 1,833 tests, hall flow gate 0, claims 0.

Site gates run on this branch (12/03, night): `tools/overview.mjs` and `tools/component-cameras.mjs` pass on every
level; `tools/housings.mjs` stops at the coherent level's "Pull tab and label" view ("camera is too distant"), and
stops at the same place on the untouched audit base (ebc500d).

Left from the Unreal build's added parts, not drawn here: the building above the hall's cutaway, the storage and
management racks' relief fronts, rear doors and tops, the door dampers, floor guides and notice plates, and the
finer detail of section 3's list.

Hall frame time with sections 8 and 11 in (12/03, 10:18 PM, `HALL_ONLY=1 tools/perf.mjs desktop`, the machine outside a
slow spell): all nine cases pass the 16.7 ms p95 limit; medians 8.5 to 11.7 ms, p95 10.4 to 15.4 ms; GB200 power
1,082 draw calls (1,071 before the support racks' feed, the pod headers and the chassis).

## 12. The GPU package opens assembled (12/03/2026, 10:36 PM)

Reed's choice for the Unreal build (11/04/2026: "Yes, assembled"). The level and its four models draw the package
only apart; no model is rebuilt for this.

- `chip.js` records the stack as drawn (`scene.userData.packageStack`): for the substrate, the C4 bumps, the
  interposer, the dies and stacks, and the spreader, a cut height in the open gap under it and how far it drops to sit
  on the layer below (substrate underside on the ball tops, bumps on the solder mask, interposer on the bumps, dies on
  the underfill, the spreader's underside on the stacks' interface sheet). GB200: 0.84, 1.62, 1.79, 2.57 and 3.78 cm.
- `compute-blender.js` packageStack puts every piece of hardware with its layer by height, divides a mesh that holds
  parts of two layers (merged by material; the pieces share the vertex data), and gives the level a `presentation`:
  closing lowers each layer by its drop over 1.2 s; the instanced balls and bumps and the printed marks ride; flows,
  schematic overlays, captions, token effects and pins belong to the open view and wait while closed.
- The level opens closed at an assembled camera, with an Open package button and the V key; picking any part opens
  it (the stage's rule for a closed presentation), so Tokens and every part view are as before. In Heat the
  translucent spreader sits on the stack. Unlike the Unreal build, a pick opens the package here: the site's pins and
  flows are laid out for the open view only.
- Test browsers keep the open view, as for the modules (`?closed` opts in).

Checks: 1,834 tests (one new in `compute-blender.test.ts`: on all four generations the closed hardware is under 1 cm
tall and exactly the dies' drop lower, and opening puts every node back); typecheck; package flow gate 869 flows,
0 findings. Stills: `open_after_chip_*`.

## 13. Containment door hardware (12/03/2026, 10:43 PM)

From the Unreal build's `containment_kit_hd.py` and `door_sign.py` (11/19), at this drawing's weight, in `hall.js`:
on each of the twelve door leaves a floor guide (base plate and two cheeks at the bottom rail), a soft-close damper on
the track's face (body, rod, end stop), and a notice plate on the glass ("NOTICE / HOT AISLE CONTAINMENT / KEEP DOOR
CLOSED", the Unreal plate's wording; one instanced mesh, one new material). The kit's roller-hanger carriages, edge
seals and kick-plate screws are not drawn.

Looked at and left as the site has them: the storage and management racks (their printed shelf fronts, frames and
tops already read as racks at the site's distances; the Unreal reliefs were made for film close-ups), and the
building above the hall's cutaway (the site's hall is a cutaway by design; a roof that hides by camera height would
be a new stage feature in the level with the least frame time to spare).

## 14. Rack ears, screws and front rails at the 19-inch positions (12/03/2026, 10:48 PM)

The Unreal rack review's row R12 ("tray ears 4 mm wide"; `rack-site-source.md` 3.2). EIA-310: panels 482.6 mm wide,
mounting holes 465.1 mm apart. NVL72 racks drew the ears at 245 mm (a 520 mm panel), their screws there too, the
front rails at 250 mm and the hole pattern 51 mm outboard on the cabinet's folded edge. Now (`rack.js` EIA): ears end
at 241.3 mm, screws and the hole pattern at 232.55 mm on the front rails, the rails 30 mm wide at 238.6 mm, where the
ears land; the authored tray latches sit on the ears (`compute-hero-detail.py`). The DGX H100 rack's management switch
shares the ear and screw positions (its cabinet's rails were already right). All four rack models rebuilt.
1,834 tests, rack flow gate 0 findings.

## 15. Whip ends in the hall, and the hall's frame time again (12/03/2026, 10:59 PM)

Each power whip in the hall lands in a cord grip on its rack's roof (`hall.js`; they ended on the bare roof: the
Unreal session's cable-routes note of 11/14). 1,536 six-sided grips on the GB200 hall, in the merged builder: no draw
call, 68k triangles.

Frame time, measured back to back at about 10:55 PM with the grips out and in (`HALL_ONLY=1 tools/perf.mjs desktop`, one
attempt each): medians 11.7 to 16.1 ms without, 10.0 to 17.4 ms with; most cases over the 16.7 ms p95 limit either
way. The same branch read 8.5 to 11.7 ms and passed all nine cases at 10:18 PM (section 11), before the grips and the
door hardware; so this is the machine's slow spell again, not the additions (draw calls 1,082 to 1,088, triangles a
frame 14.03M to 14.23M). The hall's standing on the gate is unchanged: it holds outside slow spells, as main's does.

## 16. The floor reflection is rendered at the top level (12/03/2026, 11:12 PM)

Section 1's open lever. three.js's Reflector renders its reflection from its own `onBeforeRender`, inside the view's
render call. The renderer keeps one light state per nesting depth of render calls, each with its own version number,
and a material compares that number before it draws; so every material's program was looked up again twice a frame
(`getParameters` and the cache key, once entering the mirror's pass and once back in the view's). Now the stage
renders the reflection first, outside the view's render call (`fx.js` floorMirror `userData.renderMirror`, `stage.js`
drawMirrors); the hook does nothing once the stage drives it, and still renders the old way for anything that draws
the scene without the stage. Same picture (stills of the hall and rack floors, old and new), same draw calls and
triangles.

Measured back to back at about 11:05 PM, `HALL_ONLY=1 tools/perf.mjs desktop`, one attempt each, median frame:

| Case | Old (nested) | New (top level) |
|---|---|---|
| GB200 power, data, heat | 10.5, 12.1, 10.2 ms | 9.9, 10.8, 7.7 ms |
| GB300 5 GW power, data, heat | 13.5, 12.3, 9.6 ms | 9.3, 11.4, 7.1 ms |
| H100 power, data, heat | 9.4, 11.2, 12.7 ms | 8.1, 10.4, 7.4 ms |

Every case is faster, by 0.6 to 5.6 ms (about a fifth on average); a run just before read 5.5 to 11.8 ms. It does not
settle the gate: in the full nine-level run that followed, in the same slow spell, the hall's medians were 10 to 14 ms
and its p95 about 33 ms (dropped frames), and it failed as before. The rack, which has the other mirror, read 6.0 ms.
1,834 tests pass. This change is to the site's own renderer path and applies to main as well.

## 17. The new controls tried by hand (12/03/2026, 11:19 PM)

In the desktop app's own browser (not a test browser: `navigator.webdriver` false, so levels open closed), with real
clicks and keys, 1440 x 900 and a 375 x 812 phone size:
- Tray: the Lift cooling button lifts and relabels to Seat cooling.
- GPU package: arrives closed with pins hidden; Open package opens it; Overview closes it again; picking "Two GPU dies"
  while closed opens it and selects the part; V closes it. At phone width the button reads "Open" and the settled
  view holds the whole package.
- Coherent optics: arrives closed; the button opens it; changing layer keeps it open.
- Pluggable optics: arrived closed with NO control to open it: its Assembly card exists only under `?module=blender`.
  Fixed: the level now shows the Open module button (`side-module-blender.js` presentation.toggle).
- No console errors.

## 18. One matrix refresh and one shadow map a frame (12/03/2026, 11:35 PM)

`tools/cpu-profile.mjs 2 data desktop` after section 16: the program lookups are gone (`getParameters` 1.6 % of
samples). What is left is spread out; two parts of it were repeated work, and `stage.js` drawFrame now does each once
a frame:
- World matrices. The renderer walks the whole scene to refresh them at the start of every render call, and a hall
  frame has up to four (reflection, shadow-casting view, ambient-occlusion depth, the view): `updateMatrixWorld` was
  9 % of samples. Refreshed once, with `scene.matrixWorldAutoUpdate` off for the frame's calls.
- Live shadows. With `shadowMap.autoUpdate` on, each of those render calls drew the shadow map again. The first call
  of the frame draws it, the rest reuse it: the hall's GB200 power view goes from 1,088 to 968 draw calls and from
  14.23M to 12.39M triangles a frame (exact, every run).

Same picture: stills of the rack and hall, old and new, differ only in the moving pulses (0.3 % and 2.5 % of pixels).
1,834 tests; the part-camera gate passes.

Timing. A first pair at about 11:28 PM read 11.9 to 25.7 ms (before) and 7.1 to 22.0 ms (after) across the nine hall
cases. Then, 11:41 to 11:45 PM, before and after alternately, twice (`HALL_ONLY=1 tools/perf.mjs desktop`, one attempt
each), with a Worth Knowing video render running on this PC throughout (it started at 11:31 PM; seven to ten headless
Chrome processes):

| Round | Before, mean of the nine medians | After |
|---|---|---|
| 1 | 12.8 ms | 11.9 ms |
| 2 | 13.2 ms | 10.2 ms |

Case by case over both rounds: 12 faster, 1 equal, 5 slower. So about 15 % on average, under load, and not on every
case; the draw-call and triangle reductions above are exact.

About this PC's "slow spells" (sections 1, 6, 15): I had no cause for them. Two things found tonight that load this
machine: other projects' video renders (Remotion with headless Chrome, GPU and four to seven cores while they run),
and a probe script of my own from 11/30 (`ship_probe.sh`, `web_probe.py`) that had been stuck using one core for four
days, which I stopped. Neither is shown to explain the earlier spells.

## 19. Rack coolant stubs a tray can meet nose-on (12/03/2026, 11:40 PM)

The Unreal rack review's row R6 (`rack-site-source.md` 3.7), and a Vera Rubin fault found here.

| Rack | Before | Now |
|---|---|---|
| GB200, GB300 | one rigid stub from each coupler diagonally (31 degrees) to the tray's nozzle | across to the nozzle's line, then straight into the nozzle: the last 38 mm is square to the tray's rear |
| Vera Rubin | its 0.9 m trays end behind the couplers' mouths, so each stub ran sideways at z -0.403 into the tray's side, 32 mm ahead of the tray's rear, and stopped 21 mm short of the nozzle block | the couplers face inward from the manifold's side, 20 mm behind the tray's rear plane, and the stub turns forward into the nozzle (2 mm clear of the rear rail, 12 mm of the outer cartridge) |

`rack.js` stubPath; the twelve coolant flows that ride the stubs follow the same points. Three rack models rebuilt
(`?v=r17`). 1,834 tests (the stub test in `rack-tray-match.test.ts` unchanged), rack flow gate 0 findings.
Looked at in stills from inside the rear only; the forward turn is hidden behind the manifold from most views.

Times in this note: sections 12 to 19 first carried clock times I had guessed (as late as "12/04, 1:30 AM"); they were
corrected on 12/03 and 12/04 from the commits' own timestamps and the measurement logs' file times. Sections 7 to 11
say only "night" (their commits: 9:37 to 10:18 PM on 12/03).

## 20. What the "slow spells" were (12/04/2026, 12:35 AM)

Sections 1, 6, 15 and 18 speak of slow spells on this PC without a cause. The cause is, with fair confidence, another
project's video renders on the same machine (Worth Knowing: Remotion with headless Chrome and ffmpeg; 30 to 39 such
processes, about seven cores and 27 % of the GPU when sampled at 12:22 AM on 12/04). Evidence: the times that project
wrote media files on 12/03 (file timestamps, ten-minute bins) against the hall readings here.

| Hall reading here | When | That project's files written around then |
|---|---|---|
| fast (9.7 ms median, gate passed) | 5:54 PM | none between 4:40 and 6:20 PM |
| slow (11 to 22 ms, gate failed) | about 6:20 to 7:00 PM | 52 files, 6:20 to 6:59 PM |
| fast (8.5 to 11.7 ms, gate passed) | 10:18 PM | 19 files in 20 minutes, between bursts of 138 (9:10 PM) and 88 (10:40 PM) |
| slow | about 10:55 PM | 88 at 10:40, 103 at 11:00 PM |
| slow | 11:05 and 11:28 PM | 105 at 11:10, 50 at 11:20 PM |
| slow | 11:41 to 11:45 PM | render seen running (started 11:31 PM); 93 files at 11:40 PM |

Five readings out of five agree; it is a correlation from file times, not a controlled test. So the hall's standing on
the 16.7 ms gate should be read from quiet moments only. A job is waiting for one to measure the untouched base
(ebc500d) against this branch alternately; its result is in section 27.

## 21. Night of 12/04: faults left over (Reed, 12/04 12:40 AM: "correct all of the faults ... just keep working")

- Coherent optics, "Pull tab and label" view: its fit box 3.6 x 4.2 x 2.8 cm put the camera 14.5 cm off, past the
  65 % of the overview distance `tools/housings.mjs` allows; that gate failed there on the audit base too. Box now
  2.45 x 3.0 x 2.0 (camera 10.3 cm). The gate passes: 106 overview and detail views.
- DGX H100 rack, management leads: five leads ended beside the front rail. Now one a closed server (three; two on
  phones): in front of the rail into the right-hand side channel, back along it at the switch's height, down behind
  the chassis rears and into that server's BMC jack (the first jack of the printed management row), with a plug
  there. `rack.js` mgmtHardware `land`; H100 rack model rebuilt (`?v=r18`).

## 22. The building above the hall's cutaway (12/04/2026)

After the Unreal build's hall shell (`ue_if_hall_shell.py`, 11/14). The hall is a section drawing: three walls cut
low, no roof. From inside, looking up or along an aisle, the hanger rods and risers ended in a black void. `hall.js`
now draws the rest of the building for that view only: the walls from their cut to the eaves, the partition's upper
part and the head over its opening, ten roof girders (I-sections, bottom flange at the hanger rods' height), purlins
every 2.4 m and the deck; the retained roof bay at the back wall keeps its own curb.

- Shown while the view's camera is inside the footprint and under 5.9 m (`scene.onBeforeRender`); hidden otherwise,
  so the overview and every outside view are the section as before (overview stills old and new differ by 0.9 % of
  pixels, the moving pulses). The Unreal build hides its shell above 7.65 m; here the part views that stand at 6 to
  7 m (busway, facility water, fan wall, control racks) would have had girders round the camera, and facility
  water's pin behind one, so the limit is lower.
- Fifteen of the hall's part views have it on; none has a shell piece between the camera and its pin (checked for all
  33 views by ray).
- Casts and receives no shadow; two materials, drawn only when shown. 1,834 tests, hall flow gate 0 findings.
- Not done: a fade as it appears (it switches on between frames as the camera comes in under 5.9 m).

## 23. Tray boards: the NIC mezzanines and the H100's memory (12/04/2026)

- GB200 and GB300, the two NIC mezzanine boards: each was a bare black slab 130 x 46 mm with its two ConnectX chips
  (the Unreal session's note of 11/11, `WEBSITE-tray-black-parts.md`). Now decoupling rows round each chip (under
  its cold plate's rim and along its front), each chip's point-of-load stage toward the board's middle (two inductors,
  a controller, their parts), an oscillator can, a small part and a blank label. Desktop detail only.
- DGX H100, the 32 RDIMMs: each was a plain board with two latches. Now ten memory packages and the register on each
  face and a label along the top of one face (the Unreal build's `h100_board_detail.py`).

No part is a named device. `check-cooling-seat.py` 0 clashes on all three trays; 1,834 tests; tray flow gate 0.
Models rebuilt: `compute-tray-gb200`, `-gb300`, `-h100` (7.22 MB together), loader `?v=r19`.

## 24. Campus: the transformers' fire walls (12/04/2026)

After the Unreal build's `firewall_hd.py` (11/01). Each wall between the main power transformers was one plain
16 x 11 x 0.6 m slab. Now, in `campus.js`: four galvanized H-columns on base plates (ends and thirds), seven 1.5 m
precast panels a bay with recessed joints, a plinth and a coping. Boxes in the level's merged builders, no new
material. 1,834 tests, campus flow gate 0 findings.

## 25. Hall: the storage and management racks' backs and tops (12/04/2026)

After the Unreal build's `hall_racks_hd.py` (11/19), at this drawing's weight (`hall.js`, in the merged builder): on
each of the six racks a rear double door (leaves, pressed vent-slot rows on desktop, three hinges a leaf, a swing
handle), a cord grip on the roof where its feed lands, and two brush cable entries. The fronts stay the printed
shelf faces (the Unreal reliefs of drive carriers and 1U fronts were for film close-ups). 1,834 tests, hall flow gate 0.

## 26. Tray detail from the Unreal build's list (12/04/2026)

- GB200 and GB300, round coolant parts (the Unreal build's `tray_round.py`; Worth Knowing's film QA of 11/19 called
  the plate fitting "a visible decagon"): the fitting over each cold plate and the manifold block's ports 10 or 12
  sides to 20, the rear quick disconnects 12 to 24, the DC cables' sweep 10 to 14. (The hoses went to 16 sides with
  the seated cooling.)
- DGX H100, the two Xeon coolers (`h100_board_detail.py`): thirteen plain fins become a dense stack of 27 along the
  airflow, cut back at the corners round each captive nut, with a wire bail over the top.
- Vera Rubin, the two bus converters (`tray_power_detail.py`): a nickel slab with four inductor blocks becomes a
  module: nickel baseplate, its own board, a planar transformer with copper windings at the core's ends, primary and
  secondary switch rows under copper clips, two output inductors, capacitor columns. Same footprint and height.

All four tray models rebuilt (8.66 MB together, `?v=r20`); `check-cooling-seat.py` 0 clashes on each; 1,834 tests;
tray flow gate 0. Considered and left: the board atlas at twice the size (the painter takes 0.12 s, but the two
4096 x 8192 textures would hold about 350 MB of video memory against 90 MB now).

## 27. The hall on a quiet PC: the untouched base against this branch (12/04/2026, 1:26 to 1:29 AM)

The measurement section 20 waited for. A script watched until no Remotion, headless Chrome or ffmpeg process had run
for a minute (it waited 40 minutes), then ran `HALL_ONLY=1 tools/perf.mjs desktop` (one attempt a case, 1440 x 900,
RTX 5090) alternately on the audit base (ebc500d) and on a frozen copy of this branch at 2f9997b, twice. Nothing else
of mine was running; GPU use read 0 % before each run.

| Case | Base, round 1 and 2 (median, p95) | Branch, round 1 and 2 (median, p95) |
|---|---|---|
| GB200 power | 16.0, 33.7 and 12.5, 18.4 ms | 4.6, 6.9 and 5.1, 7.6 ms |
| GB200 data | 11.3, 15.9 and 11.1, 15.9 | 6.1, 9.4 and 7.6, 10.2 |
| GB200 heat | 9.4, 12.6 and 10.2, 13.6 | 4.6, 6.1 and 4.6, 6.4 |
| GB300 5 GW power | 11.6, 17.3 and 11.7, 19.2 | 5.0, 6.5 and 4.7, 6.5 |
| GB300 5 GW data | 10.9, 16.8 and 10.4, 13.3 | 6.0, 8.3 and 6.2, 9.9 |
| GB300 5 GW heat | 9.2, 13.1 and 9.3, 12.6 | 4.4, 5.5 and 4.5, 5.9 |
| H100 power | 11.4, 16.6 and 10.6, 16.7 | 4.2, 6.1 and 4.1, 5.1 |
| H100 data | 9.7, 14.7 and 10.0, 13.6 | 5.3, 8.0 and 5.5, 7.7 |
| H100 heat | 9.3, 11.8 and 9.3, 13.6 | 5.4, 7.2 and 4.9, 6.3 |

Draw calls, GB200 power: 2,092 on the base, 968 on the branch; triangles a frame 14.0M and 12.4M.

So: on a quiet machine the branch's hall holds the 16.7 ms p95 limit on all nine cases in both rounds, with its worst
p95 at 10.2 ms, and its median frame is about half the base's (4.1 to 7.6 ms against 9.2 to 16.0). The base passed
eight of nine in round 1 and seven in round 2. This replaces the hedged statements in sections 1, 6, 11 and 15: the
earlier failures were measured while another project's renders were running (section 20). The copy measured does not
include sections 21 to 26 (parts added since: all in merged builders or shown only from inside, so they add no draw
call to these views).

The two temporary worktrees used for this (`intelligence_factory-main-perf`, `intelligence_factory-carryback-snap`)
are removed and their dev servers stopped.

The full suite at the tip (d26a1c3 plus notes), same quiet window, 1:30 AM, `tools/perf.mjs desktop`: no case over the
limit on any level; slowest p95 9.1 ms (GB300 5 GW hall, data). Medians: campus 1.5 to 4.5 ms, hall 4.6 to 6.4, rack
1.8 to 3.4 (the audit base read 5.4), tray 1.0 to 1.4, GPU package 0.8 to 1.1. Hall GB200 power 971 draw calls.

## 28. Hall: the cooling unit's hinges and panel fasteners (12/04/2026)

After the Unreal build's `cdu_hd_detail.py` (11/19: the cabinet's sides were "flat white panels with ruled seams").
`build-hall-finish.py` cdu(): three hinges on each front leaf's outer edge and on the rear door's, and quarter-turn
fasteners at the corners of the three side panels a side. `hall-finish.glb` rebuilt (1.00 MB, `?v=22`). 1,834 tests.
The unit substation was looked at and left: it already carries radiators, headers, gauges, a nameplate, lifting lugs,
a drain valve and its curb.

## 29. Whole-site checks at the tip (12/04/2026, 1:40 to 2:00 AM)

- `tools/housings.mjs` (106 views), `tools/overview.mjs`, `tools/component-cameras.mjs`, `tools/pin-collisions.mjs`
  (216 states, 0 failures): all pass.
- `npm run build`: the production build succeeds. `npx tsx tools/claims.mjs`: 0 problems. 1,834 tests, typecheck.
- `tools/flows.mjs` on every level (QUICK): 0 findings on nine levels, and 117 findings on 13 routes on the
  co-packaged-optics level, which this branch had not touched; the audit base (ebc500d) reads the same 117. They are
  the laser modules' power flows, which rise from the substrate under each module's inner end and end at the power
  connector inside it: 0.2 to 0.6 cm of each lies inside the module's body, which the route's declaration did not
  name. `side-cpo-routes.js` intoEls now names the body with the connector. After: 0 findings on all ten levels.

- The on-view hint line names a level's own keys after the standing ones: "L lift cooling" on the tray levels,
  "V open or close" on the package and module levels (`visualizer.html` #hint-keys, `stage.js` syncAssembly). Pin and
  label gate after it: desktop and phone, 216 states each, 0 failures; overview gate passes.

## 30. The Unreal build's default look on the hardware levels (12/04/2026, morning)

Reed, 12/04/2026: "we want to make sure the finishes and lighting, rack top light strips, part views, smaller details
are all matched to the Unreal". The Unreal app's default look is its Cinematic day look (`bp_scenario/10_look.py`), so
that is the reference, not its site-matched look.

| What | Before | Now | Source in the Unreal build |
|---|---|---|---|
| Hall: light strip along every rack top | a cyan glowing box 1.2 cm tall on each row and on the storage and management racks | not drawn; the racks' own status lights stay | `ue_if_hall_racks.py` (strips are Site-look only since 11/19/2026) |
| Part views | every part's view is the stage's fitted one | 21 entries change a fitted view or name a place (`src/app/part-views.js`): hall 11, campus 2, rack 1, tray 2, module 1, co-packaged optics 4 | `Tools/if_build/part_views.json`, `ue_if_common.view_ops` |
| Hardware levels (rack and smaller): the room | a dark void: a screen-fixed gradient, the rack on a plain grey floor with a 1.2 m line grid, the tray on a plain bench, the rest on nothing | the studio stage (`src/scenes/studio-stage.js`): 60 cm satin tiles at real size under every level, and a lit ring wall 2.2 view distances out and 1.15 high, deep teal with cyan streaks | `ue_if_cine.py` studio_floor, `ue_if_cyc_lib.py`, `ue_if_common.py` SATIN_FLOOR / FLOOR_LOOK / CYC |
| Hardware levels: bare and plated metal | set level by level by each builder | one table of 13 families (`src/scenes/metal-library.js`): base colour, fully metallic, one roughness; placed by material name, or by the kit's colour where unnamed | `ue_if_metals.py` FAMILIES, NAMES, SITE_COLOURS |

How the part views apply (`stage.js` `frame()`): the fitted view is computed as before; an entry's `ops` (turn, tilt,
orbit, dolly, advance, aim at the pin, elevation) change it, or `pos`/`target` replace it. `viewOps` gives the same
camera as the Unreal function for the same input (`part-views.test.ts`, eight cases from its output). The page's title
and buttons cover more of the view than the Unreal app's, so an own view slides its aim toward the pin until the pin
is in the clear area, as the fitted view does; it is dropped for the fitted view if the pin still is not in the clear
area or the line of sight is blocked. Upright phones keep the fitted views (the review was of a wide frame). One
entry (`sight: 'accepted'`, the DGX H100 hall's fan wall) keeps a view whose line to the pin passes between two risers.
Checked in stills, fitted against own, for all 21 on GB200 and the two H100 ones: all apply.

Where the site's values differ from the Unreal ones, and why:
- Floor albedo 0.013 (Unreal 0.030): under this page's hemisphere and key light 0.030 read as mid grey.
- Floor roughness 0.5 on the rack, 0.36 on the rest (Unreal 0.17 and 0.36), with the mirror share of the lights and of
  the environment cut (`specularIntensity` 0.22 / 0.15, `envMapIntensity` 0.22 / 0.45): Unreal lights its stage with
  area lights; a directional key's mirror image on a glossy dark floor is glare (a pale sheet from the rack's low
  camera, the tiles lost). The rack keeps its floor mirror for polish.
- The rack's floor takes no cast shadow, as before (`compute-art-direction.js`, round-2 review); its baked contact
  shadow stays.
- Metals are 0.18 rougher than the Unreal table (`SITE_ROUGH`): at the table's 0.38 the tray's cold-plate lids, now
  fully metallic, took the key light as a point that bloomed white.
- The ring's streaks do not move (Unreal's drift slowly).
- The rack's own floor arrives inside its Blender model: the stage hides any flat sheet 15 m square or more on the rack
  level and lies at its height. The floor's 1.2 m grid lines are removed from `rack.js`; the four rack models are
  rebuilt (`?v=r21`). `compute-blender.test.ts` leaves a flat sheet 15 m square or more out of the size comparison.
- The replaced floor is moved to a layer no camera draws instead of being hidden: the flow audit sizes its tolerances
  from the extent of everything shown, and with the rack's 20 m floor gone it read the first 8 mm of five routes,
  inside the part they start from, as passing through it (32 findings; 0 with the floor kept in the count).
- `?stage=0` and `?metals=0` on the page turn the two off, for comparing.

Not done in this pass (the same request): storage racks' drive-carrier fronts, power-room door detail, switch port
lights, rounded module edges; the hall and campus lighting were not changed (Unreal's campus is daylight with grass and
trees, listed as Unreal-only in the carry-back list).

Checks after this section (12/04/2026, 7:56 to 9:15 AM): typecheck; 1,846 tests; claims audit 0; production build; flow
gate 0 on all ten levels (15 scenarios on the rack); housings 106 views; overview; part cameras; pins at desktop and
phone size, 216 states each, 0 failures. Frame times were not measured again. Stills:
`research/unreal-carryback-review/1204-look/` (untracked).

## 31. Co-packaged optics: the lids over the subassemblies (12/04/2026)

Reed, 12/04/2026, on the light engines' staggered arrangement: "We should use whatever arrangement is accurate
according to the actual specification of the product", then "Nvidia cpo has an outer package that we don't have/see".

The arrangement was checked again against NVIDIA's photo (developer blog, 08/26/2025, figure 1, "Quantum-X Photonics
Package / Quantum-X800 ASIC / 6 Optical Sub-Assemblies / 18 Silicon Photonic Engines") and its render (Hot Chips 2025,
slide 13): two subassemblies on two opposite sides, one on each of the others, each offset toward a corner, as drawn
since the 10/30 audit. It stays. NVIDIA publishes no mechanical drawing of the package.

What the drawing lacked is the outside of the package. In both images every subassembly is closed under a pale
plated-metal lid with mounting ears and screws and a window over its three engines; the six lids nest round the switch
chip. The model drew open retainers instead (`build-cpo.py`: "a cutaway: NVIDIA's subassemblies are closed under a
metal lid"), so the engines lay bare and the pinwheel read as scattered parts.

| What | Before | Now | Source |
|---|---|---|---|
| Subassembly lids | none (open retainers, a cutaway) | a lid on each of the six: a plate over the fibers' height with a window over the three engines, walls on the chip side and the ends, the outer side open for the fibers, two ears with screws on the outer edge; group `CPO_OSA_LIDS` in the ring design | NVIDIA's photo and render, as above; representative (outline = the subassembly's footprint) |
| How the level opens | the cutaway | lids on, as the package is; Open package, the V key or picking a part lifts and fades them, which shows the cutaway as before; the Broadcom-style view has no lids and no button | the same closed-then-open rule as the GPU package and the two module levels (sections 10 and 12) |
| Toggle row | ran 27 px under the Zoom out button at a 1440 px page once the level had four toggles | the row keeps 176 px clear at its right and wraps (`styles.css` `.hud.vl`) | measured at 1280, 1440 and 1920 px |

`cpo-hardware.glb` rebuilt (`blender --background --python tools/blender/build-cpo.py`; 6 lids, 12 ears; loader
`?v=28`). Test browsers keep the open view, as on the other closed-opening levels (`?closed=1` shows it closed).
Tried in a browser by script with real clicks: the button, V, picking a part, switching to the Broadcom-style view and
back; no page errors.

The Unreal build drew the same cutaway (its maps were exported from this drawing). Since the afternoon of
12/04/2026 (Reed: "Yes do unreal") its four co-packaged-optics maps carry the same lids, at that build's detail
(`if_unreal_59` f9e74f7: `Tools/blender_hd/cpo_lids_hd.py`, `Tools/if_build/ue_if_cpo_lids.py`). The controls differ:
there the level rests with the lids on and they lift and stay in view, as its tray's cold plates do (LIFT LIDS, the L
key, or picking the engines or the lanes); here they lift and fade (Open package, the V key, or picking a part).

Still different from NVIDIA's lids: theirs are deeper than the footprint drawn here (about 1.9 cm against 1.3), so they
meet edge to edge and lap the chip substrate's corners, and each has four ears; here the lids keep the footprint the
engines and fibers were laid out to, with gaps between them and two ears each.

Checks (12/04/2026, 10:13 to 11:01 AM): typecheck; 1,846 tests; flow gate 0 on the level (15 scenarios); housings 106
views; overview; part cameras; pins at desktop and phone size, 216 states each, 0 failures. Stills:
`research/unreal-carryback-review/1204-look/` 12 to 14 (untracked).

## 32. Co-packaged optics: the subassemblies placed as in NVIDIA's photo (12/04/2026, evening)

Reed, 12/04/2026, after the lids: "I still feel like the placement of the light engines does not match with the picture
of the NVIDIA CPO". He was right, and section 31's "the arrangement ... stays" was wrong in part. The counts (two
subassemblies on two opposite sides, one on each of the others) and the corner each is shifted toward did match. The
proportions and the engines' place did not.

Read again from the photo (developer blog, figure 1) turned square to the chip and scaled on the chip's substrate
(470 px for the drawing's 2.7 cm; a blurred photo, about ±0.1 cm), with the Hot Chips 2025 render (slide 13) for what
is under the lids:

| What | Drawn since 10/30 | NVIDIA's images | Now |
|---|---|---|---|
| A subassembly's size | 2.5 x 1.3 cm | six identical parts, about 2.3-2.4 x 1.85 cm | 2.26 x 1.85 cm |
| The pair's two, along their side | centered 1.94 cm one way, 0.63 cm the other | 1.43 and 0.84 cm (they touch) | 1.43 and 0.84 cm |
| The singles, along their side | 0.59 cm off the middle | about 0.35 cm | 0.35 cm |
| Across the side | corner one and singles on the substrate's edge; the pair's other one 0.53 cm off it | the same, but only about 0.25 cm off | 0.25 cm |
| The engines | three in a row in the middle of the subassembly, 0.56 cm apart | three in a row in a window in the lid's outer half, about 1.1 cm from its chip-side edge | 1.1 cm from the chip-side edge, 0.5 cm apart |
| The lid | a plate with a centered window, two ears outside | a broad bar on the chip side, a narrow and a wide arm outward, the window between them in the outer half; one screw in the wide arm's outer end, one in the bar's far end | that shape (`build-cpo.py`) |

Not carried: NVIDIA's substrate is about 2.7 x 2.3 cm in the same reading and this drawing's chip stays square, so the
ring is 6.4 x 6.9 cm here against about 6.4 x 6.2; in the photo a black fiber connector sits over each window, and here
the window stays open (as in the render) so the engines show; the lids' small notches and steps where they nest.

Files: `side-geometry.js` (OSA, SUBS, engineLayout: an engine's radius is its subassembly's center plus `engR`),
`link-layout.json` regenerated (`export-cpo-layout.mjs`), `build-cpo.py` (the lid), `cpo-hardware.glb` rebuilt (loader
`?v=29`), the layout's caption and evidence text, two tests' proportions. `?ownviews=0` on the page gives the fitted
part views only (for the Unreal build's export). Checks: typecheck, 1,846 tests, claims 0, the level's flow gate 0
(15 scenarios), housings (106 views), overview, part cameras. Stills: `research/unreal-carryback-review/1204-look/15`
to `18`.

Pins gate on d885ba6: desktop and phone, 216 states each, 0 failures. fa44edc: the page's switches (`?stage=0`,
`?metals=0`, `?ownviews=0`, `?closed`) now survive a scenario in the address (`scenario.js` rewrote the query before
`stage.js` read it). The Unreal build carries this layout since the same evening (`if_unreal_59` 4a7bde5): its level 7
is re-exported from this branch's dev server with those three switches off, its flows re-baked, its high-detail
package rebuilt from this `build-cpo.py`, and its lids redrawn in the same shape.

## 33. Co-packaged optics: flush pairs and the lid's tab (12/04/2026, later that evening)

Reed, on section 32's result: "The shape is a little bit off too. Do you see how in NVIDIA's CPO, the two light engine
frames that are side by side are flush with respect to one another? and the little notch at the ... front side, facing
the switch ... seems to wedge in with the light engine on the side of it." Both right. Section 32's reading was made
on a copy of the photo still about 6 degrees short of square, which is what made a pair look staggered and its
offsets along the side too large. Read again with the photo turned 22.3 degrees in all (the lids' edges level and
plumb), 695 px for the substrate's 2.7 cm:

| What | Section 32 | NVIDIA's photo, square | Now |
|---|---|---|---|
| A subassembly | 2.26 x 1.85 cm | 2.43 x 1.60 cm (bar 0.72 deep, window 1.6 long) | 2.43 x 1.60 cm |
| A pair, across the side | one on the substrate, the other 0.25 cm off it | in one line | in one line |
| A pair, along the side | centered 1.43 and 0.84 cm from the chip's middle | 1.42 and 1.04 cm | 1.42 and 1.04 cm |
| The singles, along the side | 0.35 cm off the middle | about 0.12 cm | 0.12 cm |
| Off the substrate | 0 and 0.25 cm | about 0.27 cm, all six | singles 0.27 cm; pairs 0.035 cm (see below) |
| The lid's chip-facing edge | straight | a tab 0.62 cm wide and 0.14 cm deep toward the chip; the next side's lid ends beside it | the tab |
| The lid's ends | the bar past the narrow arm by 0.2 cm | by 0.25 cm, and the wide arm's outer part past the bar's other end by 0.16 cm (it lies over the next lid's bar end) | both |
| The engines' row | 1.1 cm from the chip-side edge | about 1.05 cm, in the window between the arms | 1.05 cm, 0.065 cm along from the lid's middle |

The pairs stand against the substrate here because the drawing's chip is square and NVIDIA's is about 2.7 x 2.25 cm:
with the photo's 0.27 cm on a square chip a single's end would stop 0.29 cm short of the pair's chip-side edge and the
ring would be 6.9 cm tall; drawn this way the single's end reaches that edge beside the tab (0.05 cm), as in the
photo, and the ring is 6.4 x 6.0 cm (photo: 6.6 x 6.0). Making the chip itself 1.2 times as wide as deep would change
the switch chip's drawing in both package designs; not done.

Also: a panel-side engine whose laser module stands well to one side of it (more than 0.6 cm) takes its two laser
fibers in level and along the edge, as the other sides do; run straight, the second crossed the first one's drop at
the module (0.0147 cm apart against 0.016 needed; the fiber clearance test caught it).

Files: `side-geometry.js` (OSA, OSA_GAP, SUBS, engineLayout, cpoFiberRoutes), its test, `link-layout.json`,
`build-cpo.py` (the lid), `cpo-hardware.glb` (loader `?v=30`), captions and evidence text. Checks: typecheck, 1,846
tests, the level's flow gate 0 (15 scenarios), housings (106 views), overview, part cameras, pins desktop and phone
(216 states each, 0 failures). Stills: `research/unreal-carryback-review/1204-look/19` to `21`.

The Unreal build carries section 33's shape since the same evening (`if_unreal_59` e76d927: level 7 re-exported from
this branch, flows re-baked, high-detail package and lids rebuilt; its capture passes, 0 of 48 part views failing).

## 34. Co-packaged optics: the switch chip wider than deep (12/04/2026, night)

Reed, asked whether to make the switch chip rectangular like NVIDIA's (section 33 left it square): "Yes".

Measured on the photo turned square (22.3 degrees), scaled as before on the substrate's width (695 px for this
drawing's 2.7 cm; the absolute scale is the drawing's, not NVIDIA's; about +-0.08 cm):

| | Photo | Drawn before | Drawn now |
|---|---|---|---|
| Substrate | 2.7 x 2.28 cm | 2.7 x 2.7 | 2.7 x 2.28 |
| Die | about 2.2 x 1.65 cm | 2.4 x 2.4 | 2.2 x 1.65 |
| Lids off the substrate | 0.21 to 0.27 cm | pairs 0.035, singles 0.27 | pairs 0.245, singles 0.27 |

The long edges face the two sides that hold a pair. With the pairs' 0.245 cm the lids, the engines, the fibers and
the flows stand exactly where section 33 put them (the layout's subassemblies, engines and fiber routes compare
equal with 58ededb's); what changed is the chip, its substrate, the underfill round the die, the taps on the die's
edges and the package traces from them (a tap stays 0.2 cm off the die's corners, so a short edge spreads its taps
over 1.25 cm and a long edge over 1.8 cm).

The Broadcom-style package keeps its square 24 mm die: the photo is of NVIDIA's package and says nothing about
Broadcom's chip. Each design therefore has its own die mesh (`CPO_DIES` for the NVIDIA-style one, now in that
design's view groups; `CPO_MZM_DIES`) and its own underfill fillets; both dies share one face material, so the heat
view's glow and the power view's x-ray treat them alike. I had told Reed the change would reach both designs; it
does not need to.

One thing the Broadcom-style view did take: the power and heat marks on the die are one set for both designs
(their heat is balanced as one source), so the set now stays inside both dies: unchanged across (2.0 cm), 1.45 cm
deep where it was 2.0. On the square die the marks stand in a band across its middle.

Not drawn: the row of bright pads or small parts the photo shows along each long edge of the substrate (what they
are is not published). The die's face print is the same square picture on a face 1.33 times as wide as deep, so its
seal ring is a quarter thinner along the long edges; not visible at the level's views.

Files: `side-geometry.js` (ASIC_DIE, ASIC_SUB, halfOut, halfAlong, asicTap, engineBusWidth, OSA_GAP), its test,
`side-cpo.js`, `side-cpo-blender.js` (loader `?v=31`, the second die in the power layers), `build-cpo.py`,
`link-layout.json`, `cpo-hardware.glb`, `side-hardware-blender.test.ts`, captions and evidence text. Checks:
typecheck, 1,846 tests, claims (0 problems), the level's flow gate 0 (15 scenarios), housings (106 views), overview,
part cameras, pins desktop and phone (216 states each, 0 failures). Stills:
`research/unreal-carryback-review/1204-look/22` and `23`.

The Unreal build carries section 34's chip since the same night (`if_unreal_59` cb93c13: level 7 re-exported from this
branch, flows re-baked, the high-detail package rebuilt without the square die; its capture passes, 0 of 48 part views
failing, no part pin hidden).

## 35. Pluggable module: real fiber connectors and pull tab (12/10/2026)

Reed, 12/10/2026, after dropping the Unreal web version ("Let's ditch any kind of unreal web hosting"): "Let's get the
live site all of the way up to date". The Unreal build replaced the box stand-ins on levels 3, 4, 6, 8 and 9 with
modelled parts on 12/09 (its `Docs/HD-LOG.md`, five entries; `Docs/AUDIT-1206.md`). Each is a Blender kit in the
site's own coordinates. This section carries the first, level 6.

| What | Old | New | From |
|---|---|---|---|
| MPO receptacles | a box with a square hole each; a flat card at the back with squares for guide pins and dots for fibers | a moulded housing with the plug cavity, lead-in step, key slot and core-out pockets; two sprung latches; an MT ferrule (2.5 x 6.4 mm) with twelve fiber ends at 0.25 mm and two steel guide pins; a ribbed boot; a bezel with two rounded openings and a green key tab over each | Unreal `Tools/blender_hd/module_parts_kit_hd.py` (12/09/2026), copied to `tools/blender/module-parts-kit.py` |
| Fiber array at the photonic chip's edge | a plain glass block | a V-groove base with a step, a lid and a bead of adhesive | the same kit |
| Pull tab | three flat bars | one moulded piece with rounded corners, a finger opening and grip ribs | the same kit |

Representative, as before: the site's port is smaller than a real MPO adapter (two real ones do not fit side by side
in the module's width); the ferrule is real size. The transmit and receive fiber positions keep the level's colours.

How: the kit's two files (`tools/blender/kits/module/`, 25,976 triangles) are merged into
`public/models/osfp-module-runtime.glb` by `tools/merge-module-kit.mjs`, the board pieces under `PART_MPO` (lowered by
the board's 15 mm exploded offset the kit was authored at) and the tab under `05_PULL_TAB`; the frames were checked
by bounds (bezel and pull tab identical to the stand-ins'). The file is 6.79 MB (was 5.95) and is still written
without reordering. The stand-ins stay in the file, hidden by `useKit` (`module-engine.js`): `keepEngine` and the
tests read their geometry. Being in the shell's groups, the kit takes the NIC side's shorter length with the board.
The single-port NIC module keeps one port of the kit (pieces by side, like the stand-ins); its bezel keeps two
openings, the second empty, as the stand-in bezel did.

Found on the way: three's loader turns the spaces of a node name into underscores, so a pattern with a space matched
nothing and both ports drew on the one-port module; two tests now cover the kit's presence and the one-port half.

Files: `osfp-module-runtime.glb` (loader `?v=kit1210`), `module-engine.js`, `side-module-blender.js` and its test,
`tools/merge-module-kit.mjs`, `tools/blender/module-parts-kit.py`, `tools/blender/kits/module/`. Checks: typecheck,
1,848 tests, claims (0 problems), the level's flow gate 0 (15 scenarios, 255 flows), housings (106 views), overview,
part cameras, pins desktop and phone (216 states each, 0 failures). Not run: `tools/perf.mjs` (after the other
levels' kits). Not looked at: the fiber array unit in a close view; the LRO and LPO variants. Stills:
`research/unreal-carryback-review/1210-kits/`.

## 36. Coherent module: a real LC receptacle, laser package and closed nose (12/10/2026)

The second kit, level 8 (the Unreal build's 12/09 entry "Coherent module").

| What | Old | New |
|---|---|---|
| Duplex LC receptacle | a black block with two sleeves | a housing with two ports, latch keyways and windows on a flange; in each port a steel sleeve holder, a split zirconia sleeve and a ferrule stub; a steel carrier with screws under it |
| Laser package | a plain nickel box, a block for the fiber feedthrough, a bare flex tail | a kovar case with mounting lugs and screws, a turned snout with a boot, ceramic feedthroughs with gold pads, a flex with its traces and a board connector |
| Fiber ends | glass bars at the optics | glass blocks with epoxy beads; clips along the fibers' runs; a splitter where the laser's fiber divides |
| Nose | open under the lid's hood | a nickel bezel and latch hangers on the top housing, cut for the receptacle |
| Pull tab | three flat bars, white | one molded piece, white |

Representative parts, as the level's scope note now says; no new figure is stated.

How: `tools/merge-link-kit.mjs coherent` merges the kit's two files (`tools/blender/kits/coherent/`, 67,256 triangles)
into `public/models/coherent-hardware.glb` and removes the nine stand-ins (2,960 triangles); the file is 1.25 MB (was
0.71), still meshopt-compressed. The frames were checked by bounds against the stand-ins (receptacle body, case and
tab identical). Board pieces sit at the model's root, where the scene's close sorts them into the board layer by
height; the bezel, hangers and tab go under `OSFP release pull tab`, so they come down with the housing. Kit nodes
take the model's naming (`coherent-hardware_<group>_kit_<material>`): tests pick the laser by `_itla_` and the tab by
`_pull_`, and three failed until the kit's case and tab carried those names.

Checked: typecheck; 1,850 tests (two new: the kit is drawn and the stand-ins are gone; closing moves the tab 31.7 mm
and the receptacle 11.9 mm); claims 0 problems; flow gate on the level (15 scenarios, 465 flows, 0 defects); housings
106 views; component cameras; pins desktop and phone, 216 states each, 0 failures. Stills in
`research/unreal-carryback-review/1210-kits/`. Not looked at: each part's close view one by one; the Unreal kit's own
note that the laser snout's flange enters the top housing by 0.45 mm when closed (hidden inside the closed housing).

## 37. Copper cables: real terminations, whole cables and shell fittings (12/10/2026)

The third kit, level 9 (the Unreal build's 12/09 entry "Copper cable").

| What | Old | New |
|---|---|---|
| Pair ends at the card | round pairs ending at a solder blob each | the shield tape stripped back, two insulated conductors, the bare conductors laid flat on their pads under solder fillets, the drain wire out to a ground pad; a stamped ground bar across each face of each card |
| Pairs | smooth foil tubes | spiral-wrapped shield tape with its laps |
| Cables | the lower half of a boot, cut along its length; flat cut faces | whole: an overall wrap, a braid, a jacket, a crimp ferrule and a ribbed strain boot; the cut end shows each pair's tape, insulation, conductors and drain |
| Backshell and case | plain channels; slotted discs for screws | inserts with a rear wall, ribs and bosses; threaded inserts and screws; latch release arms on the case walls |

The cables being whole changes one rule of the level. The pairs used to stay in view on every layer because the boots
were drawn as lower halves. Now they run inside the wrap, braid, jacket and boot, so on the Data layer those parts are
drawn see-through, as the pair shields already were (`side-links-blender.js`, the `sheath` set); on Power and Heat
they are solid. The scope note says so. The test that guarded the old rule ("does not bury the cable continuation
beneath opaque jacket material") now checks the new one: the cable parts are there over every cable, see-through on
Data, solid on Power.

How: `tools/merge-link-kit.mjs copper` merges the kit's three files (`tools/blender/kits/copper/`, 384,116 triangles)
into `public/models/copper-hardware.glb` and removes the twelve stand-ins (99,220 triangles). The level goes from
about 141,000 triangles to about 426,000 and the file from 1.55 to 5.04 MB (meshopt). Nothing was decimated.

Checked: typecheck; 1,850 tests; claims 0 problems; flow gate on the level (15 scenarios, 750 flows, 0 defects);
housings 106 views; component cameras; pins desktop and phone, 216 states each, 0 failures; overview. Frame time on
this PC (`tools/perf.mjs desktop`, RTX 5090): copper p95 1.2 to 1.5 ms, coherent 1.5 to 1.6 ms, module 1.3 to 1.4 ms,
all far inside the 16.7 ms budget. Stills in `research/unreal-carryback-review/1210-kits/`.

## 38. Compute trays: real cages, module noses, busbar clip, rear connectors and cooling joints (12/10/2026)

The fourth kit, level 4 on all four chipsets (the Unreal build's 12/09 entry "Compute tray"). Nothing is removed: every
piece encloses the plain block it replaces or stands over it.

| What | Old | New |
|---|---|---|
| OSFP cages (Vera Rubin, GB200, GB300) | open sheet boxes | stamped cages with vent holes, side covers, a band of EMI spring fingers, a die-cast bezel with screws and light pipes; a riding heat sink with clips where the tray has one |
| Seated optical modules (all four) | a plain nose | a module shell with its connector face, ferrules, a label and a pull tab |
| Busbar clip | a copper block with slots | a polymer housing with rows of silver contact fingers on a copper landing |
| NVLink rear connectors | a shell with two gold bars | a shell with screws, a ground shield and rows of gold contacts |
| Cooling (Vera Rubin) | tubes meeting the plates and manifolds as plain cylinders | port blocks on the plates, drop legs, tee and elbow joints, quick-disconnect plugs and manifold caps |
| Cooling (GB200, GB300) | plain tube ends at the rear | quick-disconnect plugs with seals |

How: `tools/merge-link-kit.mjs tray-<accel>` merges each chipset's files (`tools/blender/kits/tray/`) into
`public/models/compute-tray-<accel>.glb`. Front and rear pieces sit at the model's root; Vera Rubin's cold-plate
fittings go under `IFX_COOLING_LAYER`, so the lift control carries them up with the plates (checked on a still). The
rack level's pulled tray is the same file, so it gains the same parts.

| Tray | Kit triangles | File before | File after |
|---|---|---|---|
| Vera Rubin | 231,460 | 1.37 MB | 5.48 MB |
| GB200 | 115,312 | 2.47 MB | 4.70 MB |
| GB300 | 119,280 | 2.44 MB | 4.76 MB |
| DGX H100 | 17,888 | 2.38 MB | 2.74 MB |

Three paths now pass through a new solid and say so (the flow gate reported 14 instances, 5 routes): Vera Rubin's two
12 V feeds enter through the busbar clip's housing (`tray-rubin.js`); the rack's DC lead into the pulled tray ends in the
same clip (`rack.js`); the DGX H100's Ethernet lanes leave through the seated module to the end of its pull tab
(`tray.js`, the cage box now runs that far).

Checked: typecheck; 1,855 tests (five new, `parts-kits.test.ts`: the kit is in each tray file and Vera Rubin's cold
fittings hang under the cooling layer); claims 0 problems; flow gate on levels 3 and 4 (15 scenarios, 0 defects);
housings 106 views; component cameras; pins desktop and phone, 216 states each, 0 failures; overview. Stills in
`research/unreal-carryback-review/1210-kits/`. Frame time is measured after the rack kit (section 39).

## 39. The rack: power module faces, tap-off units, loop fittings and tray-front detail (12/10/2026)

The fifth kit, level 3 on all four chipsets (the Unreal build's 12/09 entry "Rack"). Nothing is removed: every piece
stands over the plain face it replaces.

| What | Old | New |
|---|---|---|
| Power shelves | a flat perforated panel a shelf | a cage with dividers and, per module, a face with a honeycomb grille, a fan behind it, a handle, a latch and status lamps |
| Tray fronts in the stack | plain bezels | handles, latches, lamps and label plates |
| Busway tap-off units | a plain box | an enclosure with a door, gasket, handle, lamps, vents, glands and fasteners |
| Coolant loop overhead | plain pipe and hose | couplers, ferrules, braided hose, a valve with its lever, struts and hanger rods |
| Side cover | flat | vent slots, a seam, panel fasteners |

How: `tools/merge-link-kit.mjs rack-<accel>` merges the kit (`tools/blender/kits/rack/`; GB200 and GB300 share the
NVL72 cabinet's) into `public/models/compute-rack-<accel>.glb`, all of it at the model's root.

| Rack | Kit triangles | File before | File after |
|---|---|---|---|
| Vera Rubin | 367,264 | 2.31 MB | 8.56 MB |
| GB200 | 418,616 | 1.95 MB | 9.19 MB |
| GB300 | 418,616 | 1.92 MB | 9.16 MB |
| DGX H100 | 46,068 | 1.74 MB | 2.51 MB |

**Download weight.** The rack level loads its rack and its pulled tray: Vera Rubin 14.0 MB now against 3.7 MB before.
Tried and not kept: storing the kit's positions in 16 bits (8.56 to 7.28 MB) and meshopt simplification within
0.05 % error (to 6.0 MB at 225,000 triangles); neither is a large enough saving to justify a second form of the kit.
The parts are small hard-edged solids, so most vertices are not shared.

**Frame time**, rack and tray alone on a quiet PC (RTX 5090), this branch against the live site, p95:

| | Desktop, new | Desktop, live | Phone setting, new | Phone setting, live |
|---|---|---|---|---|
| Rack, GB200/GB300 | 3.4 to 5.2 ms | 2.9 to 4.4 ms | 10.8 to 17.7 ms | 9.6 to 16.4 ms (one 34.3, 15.2 on retry) |
| Rack, H100 | 2.8 to 3.1 ms | 2.5 to 2.9 ms | 10.5 to 15.0 ms | 7.2 to 9.4 ms |
| Tray | 1.4 to 1.9 ms | 1.5 to 1.9 ms | 5.6 to 15.4 ms | 5.5 to 12.7 ms |

Budgets are 16.7 and 33.3 ms. The phone setting throttles the CPU four times on this PC's graphics card; it does
not measure a phone's graphics chip, and no real phone was tried. A first whole-site run during this work was
disturbed (the hall read 34 ms on desktop where it reads 10) and is not used. The hall at the phone setting sits at
the budget on the live site too (33.7 to 34.2 ms, three cases failing there), unchanged by this work.

Checked: typecheck; 1,859 tests (nine in `parts-kits.test.ts`); claims 0 problems; flow gate on level 3 (0 defects);
housings 106 views; component cameras; pins desktop and phone, 216 states each, 0 failures; overview.

## 40. Co-packaged optics: capacitors, an underfill fillet, ribbon ferrules, finned laser modules, ridged ribbons (12/10/2026)

Reed, 12/10/2026: "I want the live site to look as good as the unreal engine version." Level 7 was the one level whose
film parts had not come back. Unlike the other levels' kits these are not merged files: level 7's model is built whole
by `tools/blender/build-cpo.py`, and the Unreal build drew its film parts by running scripts inside that same script.
So the scripts came over instead, and the model is rebuilt:

- `tools/blender/cpo-film-parts.py` (from the Unreal repo's `Tools/blender_hd/cpo_film_hd.py`): 148 decoupling
  capacitors (beside the die on the chip's substrate, and in groups on the package substrate), a concave underfill
  fillet round the die in place of four bars, one 16-fiber MT-style ferrule with boot and guide pins on each engine's
  ribbon ends (18) in place of ends cut in mid-air, and the five external laser sources as a two-part shell with 15
  fins, screws, spring fingers at the panel, latch arms and a moulded pull tab in place of a box with two ribs.
- `tools/blender/cpo-ribbon-ridged.py` (from `cpo_ribbon_hd.py`): each ribbon as its fibers, one ridge a fiber, on the
  same path, width and UVs. Both designs' ribbons.

Everything is in the micro-ring design's groups (the package-substrate capacitors in `CPO_RING_PACKAGE`, not the
shared `CPO_PACKAGE`), so the Mach-Zehnder view does not show them. All representative, as the level already says.

**Not carried:** the film build's raised land under the chip's substrate and the interposers, with the copper lanes
on its top. Here the lanes stay on the package substrate and the parts over them stay see-through; moving them would
move the level's data paths, which is a redesign of the level and not a part.

Lighter than the film build's: no bevels on the capacitors, fins, boot steps and spring fingers, two segments a
fiber ridge. 164,524 to 240,292 triangles; the file 5.42 to 7.63 MB.

**Frame time**, level 7 alone (`ONLY_SCENE=7 node tools/perf.mjs`, new with this work), this branch against the live
site, slowest p95: desktop 2.8 ms against 2.3; phone setting 13.6 ms against 17.2 (noise; no real difference).

Checked: typecheck; 1,861 tests (two new in `parts-kits.test.ts`); claims 0 problems; flow gate on level 7 (0
defects); housings 106 views; component cameras; pins desktop and phone, 216 states each, 0 failures.
Stills: `research/unreal-carryback-review/1210-kits/l7_before_*.png` and `l7_after_*.png`.

## 41. The kits' surface finishes (12/10/2026)

The kit parts arrived with colour, metalness and roughness only; in the Unreal build each also wears a finish from its
metal library (the word beside each material in the kits' json: Brushed, Machined, Blast, Grain, Peel). Here:

- `tools/kit-finishes.mjs` reads every `tools/blender/kits/*/kit*.json` and writes `src/scenes/kit-finishes.js`
  (66 of the kits' 108 materials have a finish: 27 Grain, 16 Machined, 12 Brushed, 11 Blast).
- `src/scenes/kit-finish.js` `finishKit(root)` gives each such material the site's own world-scale surface detail
  (`kit.js` `surfaceDetail`, no UVs, sized in real meters): brushed lines 16 mm a tile for sheet, finer for turned
  parts, a fine grain for bead-blasted castings and moulded polymer. Called by the module, coherent, copper, tray and
  rack loaders. A material that already has a shader hook of its own is left alone.

It is a small change at the overview and shows in the close views (the laser package's blasted case, the brushed
carrier and cages). Stills: `research/unreal-carryback-review/1210-kits/fin_before_*.png` and `fin_after_*.png`.
A test ties the table to the shipped models (a renamed kit material would otherwise lose its finish silently).
Checked: typecheck; 1,864 tests; no page errors on levels 3, 4, 6, 8, 9.

## 42. The studio floor: a pool of light and a soft shadow (12/10/2026)

Set beside the Unreal build's 12/09 film stills (`Renders/checks/parts_1209/verify` there), the largest difference in
the studio levels was the floor. Unreal's is lit by area lights over the hardware: mid-dark grey round it, falling to
black before the ring, with a soft shadow under the hardware. Here it was near black everywhere (albedo 0.0125, set
on 12/04 because the Unreal value 0.030, lit evenly, read as a flat grey sheet), so the hardware hung in a void.

`src/scenes/studio-stage.js` now draws the light in the floor's own shader (`poolLight`): the Unreal albedo (0.031;
1.4 times that on the levels smaller than the rack), full within 0.4 view distances of the hardware and down to a
fifth of it by 1.45, and under the hardware's footprint a soft shadow (45 % dark, its edge a tenth of the footprint).
The rack keeps its own baked contact shadow. The tile mottling is fainter (it read as stains on a lit floor).
No light, shadow map or pass is added, so frame time is as before.

Not changed: the hardware's own lights. In Unreal's stills the boards are a livelier green; that is its painted board
pictures (`ue_if_board_atlas.py`), a separate piece of art that has not been carried, not lighting.

Checked: typecheck; 1,864 tests; housings 106 views; overview; flow gate on level 4 (0 defects).
Stills: `research/unreal-carryback-review/1210-kits/floor_before_*.png`, `floor_after_*.png`, `unreal_*.jpg`.

## 43. Painted boards on the levels inside the links (12/10/2026)

The Unreal build's boards on levels 7, 8 and 9 wear a painted board (its `Tools/pcb_densify.py blank=...`: routed
trace bundles, ground pour with clearances, vias, a few passives); here those boards were plain solder mask.
Generic, representative art, not a layout of any product.

- `public/textures/pcb/{cpo,coherent,copper}-{col,surf}.webp`, scaled from `SourceArt/hd/pcb/PCB_side_*` there
  (2048 px square for the motherboard, 4096 px long for the two module boards; 0.13 to 0.34 MB each, 1.5 MB in all).
  `surf` is R height, G roughness, B metalness, so one texture fills the bump, roughness and metalness slots.
- `src/scenes/board-atlas.js` `paintBoards` lays the picture over each board's own bounds, long side to long side:
  the coherent module's board (materials `Physical 6`, `Physical 10`), the copper paddle cards (`Physical 0.006`)
  and level 7's motherboard (`Midnight laminate`, which keeps its own UVs; on the Power layer it is see-through as
  before). Without a browser document (the unit tests) nothing loads and the boards stay as they were.

Not carried: the module's and the trays' Unreal pictures (both levels already draw their own boards here).

**Frame time.** Late on 12/10 this PC measured unevenly (level 7 at the phone setting read 13.6 ms at 9:30 PM and
between 15 and 53 ms after 11:40 PM, on the live site as on this branch, often at exactly two display frames).
Back to back, level 7 with the studio stage off and on read the same (9 to 26 ms), so neither the floor of section
42 nor these boards is the cause; levels 8 and 9 read 12.0 and 8.5 ms against the live site's 6.8 and 6.8 in the same
noisy hour. Worth one clean re-measure on a quiet PC.

Checked: typecheck; 1,868 tests (three new); flow gate on levels 7, 8, 9 (0 defects); housings 106 views.
Stills: `research/unreal-carryback-review/1210-kits/board_before_*.png`, `board_after_*.png`.

## 44. Reed's review of 12/12: closed views show their flows, copper plugs close, CPO keeps its covers (12/12/2026)

Reed, on the live site: the closed GPU package and the closed optical modules showed no power, data or heat; picking
a part on the micro-ring CPO package took its covers off; the copper cable plugs could not be closed; and the Tokens
step on the GPU package panned up off the package.

- **Flows in closed hardware** (`src/scenes/closed-flows.js`, after the Unreal build's `Docs/FLOWS-RIDE-DESIGN.md`).
  The levels draw their hardware pulled apart and their routes for that pose; closed, the routes used to wait.
  `rideFlows` moves each point of a route down by what the hardware at its height comes down (`dropCurve`), so a run
  across an open gap shrinks as the gap closes. `xrayFlows` draws every route ribbon and pulse a second time with
  the depth test turned round and at 0.35 brightness (the Unreal `FlowXRay`), so only what the covers hide shows
  through, dimmed; the strength follows how closed the hardware is, so the open view is unchanged. Used on level 5
  (chip), 6 (module), 8 (coherent) and 9 (copper).
- **Copper plugs** open and close (button and V): the upper halves come 14.5 mm down onto the lower, the cards
  5.5 mm down into the well, and the closed halves are solid metal. The level opens closed, as 6 and 8 do.
- **CPO**: picking a part or stepping through no longer lifts the lids and cold plate (`openOnPick: false`).
- **Tokens camera** on the GPU package keeps the package in frame under the readout.

Checked: typecheck; 1,875 tests; flow gate on levels 5 to 9 (0 defects); housings; component cameras; pin
collisions desktop and phone; overview; frame time on levels 5, 6, 8, 9. Commit f9b6987.
Stills: `research/unreal-carryback-review/1212-review/chip_closed_*`, `module_closed_*`, `coherent_closed_*`,
`copper_*`, `cpo_pick_covers_on.png`, `tokens_*`.

## 45. Scale across: the Unreal build's night view from orbit (12/12/2026)

Reed: "Why is our live site scale across us map not on par with the unreal engine build? or at least why doesnt it
even resemble it". Level 0 drew a flat vector map with hand-placed metro glows; Unreal's is a night view from orbit
over real ground.

- `tools/across-ground.py` bakes the Unreal geo build (`if_unreal_59/SourceArt/geo/build`: Blue Marble land, VIIRS
  night lights, terrain heights, HIFLD lines of 220 kV and up, borders) into the site's own Albers frame:
  `public/textures/across/ground-col` (land and sea with a baked moonlit hillshade and coast glow), `ground-emit`
  (R town lights, G lines, B borders) and `far-col` (the ground on to the horizon), each at a phone size too.
  2.0 MB for desktops, 0.6 MB for phones. Exposure and tints were set by measuring Unreal's own still
  (`Renders/cine/acr13_over_cine.png`).
- `src/scenes/across-ground.js` is the Unreal ground material's recipe as a shader on a basic material: lights
  at gamma 2, the real grid lines (brighter on the Power layer), borders, the states' carbon colours as a tint that
  fades close in (Power and Heat layers, drawn live from `STATE_CARBON`), and close in, fields and separate points of
  light. The legend gains "thin lines = real lines, 220 kV+" on Power. Data credits: `THIRD_PARTY_NOTICES.md`.

Not carried: real 3D relief (the hillshade is baked), Unreal's EIA plant discs and its MW light columns.

Checked: typecheck; 1,882 tests; level 0 flow gate, pin collisions (216 states), overview, component cameras,
claims, frame time desktop and phone. Commit 05efe76.
Stills: `research/unreal-carryback-review/1212-review/map_*`.

## 46. The Mach-Zehnder CPO package stands on something (12/12/2026)

Reed: "The MZM CPO also looks really bad both the texture quality of the substrate the optical engines are sitting
upon, everything seems like its floating in air. and also the asymmetry of how the light engines are mounted seems
really off".

What was wrong, measured in the asset: the organic build-up layers were a 1 mm sheet drawn 3.6 mm above the package
substrate, shown at 10 % on Data and Power, with the copper lanes on the substrate below it; on Power the board and
substrate went to 16 % as well. So the eight tiles and the switch die stood on nothing. The sixteen laser modules
stood in the air beside the board, two tiers of eight on one side with only a bezel.

- **Stack** (`side-geometry.js` `BAILLY_STACK.sub`): the build-up layers are a block from the substrate's top
  (1.04 cm) to the tiles' underside (1.50 cm). The lanes, the moving data on them and the package-traces pin ride its
  top. 116 decoupling capacitors stand on it (`BAILLY_CAPS`: two rows by each free edge of the die, an array between
  each side's pods, a row inside each free edge), drawn by `tools/blender/cpo-mzm-parts.py`.
- **Painted face** (`cpo-variants.js` `mzmSubstrateTex`, 2048 px, 1024 on phones): solder mask over a pour with
  stitching vias, a clearance and flanking lines along every lane drawn, a pad pair under every capacitor,
  silkscreen outlines and marks (U1, OE1 to OE8), fiducials, a soft shadow where each part stands. Representative,
  and it says so on the board.
- **Solid, not x-rayed** (`side-cpo-blender.js`): this package keeps every layer solid on every view. On Power the
  supply paths that rise from under the board show through it dimmed (`xrayFlows`, section 44). The micro-ring
  package keeps its x-ray layers; its lids hide the same display gap.
- **Laser modules**: the motherboard runs on to the front panel (same board picture, mirrored at the joint) and the
  modules sit in a two-tier cage frame on it: a shelf under each row, a guide rail between neighbours, posts to the
  board, a top frame, a sill under the bezel. Drawn open, with no sheet-metal skin, so the modules stay in view.
  Their power now rises from the board under them. Representative: Broadcom shows the modules and that they plug in
  at the front panel (Hot Chips 2024, slide 7), not the cage.

Read of "asymmetry": the modules are on one side because that is the front panel, which is Broadcom's; what looked
wrong was that they hung there unsupported. The tile pods are symmetric about the die. If Reed meant the tiles, that
is still open. Also open: the micro-ring package's five laser modules stand beside its board the same way.

- **Routes the flow gate caught** once the package was solid: the laser fibers' last rise clipped the build-up
  layers' corner by 0.1 mm (waypoint 1.30 to 1.42 cm); the upper laser row's power ran up through the lower module
  (it now rises in the gap beside it and crosses to its own connector); the cage's top frame stood in the data
  ribbons' path (2.36 to 2.26 cm, so they pass over it). Declared for the audit: the supply paths' rise inside the
  solid board, substrate and build-up layers (`upSolidStack`, shown through them) and the laser feeds' pass through
  the cage shelf (`intoPls`).

`public/models/cpo-hardware.glb` 7.63 to 7.87 MB.

Checked: typecheck; 1,885 tests (three new, one changed: each design now owns its capacitors); level 7 flow gate
(0 defects, 15 scenarios), housings, component cameras, pin collisions desktop and phone (216 states each, 0
failures), overview, claims (0 problems). Frame time, level 7, both designs: desktop 1.3 to 2.7 ms median; phone
setting, ring design passes (the standard gate); Mach-Zehnder design Power 13 to 15 ms and Heat 11 to 12 ms median,
Data 16.5 ms median with a 34 ms p95 against the 33.3 ms limit. The live site reads the same on that view today
(15.5 ms median, 33.6 to 34.5 ms p95), so it is not from this change, but it is over the limit and still open.
Stills: `research/unreal-carryback-review/1212-review/mzm_before_*.png`, `mzm_after_*.png`.

## 47. Copper plugs: one cable each, and shut all the way round (12/12/2026)

Reed: "The copper cable packages don't look entirely enclosed when you have it in the closed view. Um, Also, why do
they have kind of a dual cable at the other end? It should be a singular cable for each of them".

**Why there were two.** The DAC and ACC ends follow NVIDIA's twin-port MCP4Y10 and MCA4J80, and NVIDIA runs those as
two 7.2 mm cables of eight pairs, one for each 400G port ("30AWG, 2x8pairs" in both specification tables; both
drawings show two cables). The AEC follows Credo's, which is one cable of sixteen.

**One cable a plug now.** Single-cable 800G OSFP copper cables are built that way and are published: Volex's passive
and active 800G OSFP cables are "High speed twinax cable, 16-pair differential", 9.7 mm across at 30 AWG (data sheets
EN 2/22; 0.5 and 1 m passive, 1 to 3 m active). So the DAC and ACC keep NVIDIA's shell, card, power and reach and
take a single-cable part's cable; the site says so on both cards ("Cable as drawn"), in the level's scope and in the
evidence note, and the gauge rows state NVIDIA's two cables as NVIDIA's. New sources: `volex-800g-osfp-dac`,
`volex-800g-osfp-acc`. Not found: an NVIDIA twin-port cable in one jacket.

- `side-geometry.js`: `copperCables` returns one cable on the head's centre line; `COPPER_TWINAX` dac and acc pack
  sixteen 30 AWG pairs in two rings (radius 3.2 mm with ten, 1.7 mm with six) in a 9.7 mm jacket. The radii are set
  so no two pairs lying level overlap and the pack clears the wrap's bore by 0.1 mm (the parts kit checks both; the
  first try, 3.3 and 1.8 mm, missed the bore by 0.008 mm at the wrap's mouth). `COPPER_CABLE_PITCH` and the pairs'
  cross-over are gone.
- `tools/blender/build-links.py`: one sectioned jacket a head; the backshell is 14.0 mm tall (was 12.4) to take the
  9.7 mm cable's ferrule and boot. Representative.

**Shut all the way round.** Three things let the inside show on a closed plug:

1. The backshell's upper half was a channel open at both ends, and it closed 2 mm above its lower half's top, so a
   shut plug showed its crimp ferrules over the metal body and daylight round the boots. The upper half now has a
   wall at each end with a half-round seat (`saddle_wall`: the pairs pass the front one, the boot's neck the rear
   one), as the kit's insert gives the lower half.
2. The backshell opens about its cable's axis, which the open view holds level with the lifted card. Closing now
   brings the cable, boot, ferrule and lower half down 2 mm and the upper half and pull 16.5 mm
   (`side-links-blender.js` `CLOSE`: `cable`, `top`), so the shut backshell stands on the plug's bottom plane, 14 mm
   tall beside the 13 mm body.
3. At the card end the chips showed through the mouth. Each metal half now carries a wall across the mouth 0.5 mm
   ahead of the forward stop (`MOUTH_WALL`), to 0.1 mm under the seated card and 0.15 mm over it. Behind the stop
   the plug is unchanged: guard over, sled under, sides open, as OSFP MSA Fig. 3-8 draws it. Representative: how a
   given plug holds its card is not published.

**Card height corrected.** The closing code from section 44 noted that where the card sits in a real plug is not published. It is: OSFP MSA
rev 5.22 Fig. 3-8 puts the card's mid-plane 3.90 mm above the module's bottom. Closing now seats the card 5.1 mm down
(was 5.5), mid-plane at 3.9 mm, and the bottom case's bosses stand to its underside.

**How the model is built** (the kit script's note points here). The kit script is the Unreal build's and reads its
layout, so it runs in a scratch tree:

1. `node tools/blender/export-copper-reference.mjs` writes `tools/blender/references/copper-internals.glb` (the
   site's own pair routes).
2. Plain model: run `build-links.py` in Blender with both targets, so the copper materials get the names the site,
   the kit and the tests key on. In a scratch copy of `tools/blender/` (script, `osfp_parts.py`, `references/`) with
   `public/models/osfp-module-runtime.glb` beside it, so the coherent files in the repo are not rewritten. Copy
   `copper-hardware.glb` to `public/models/` and `copper-hardware.blend` to `tools/blender/`.
3. Kit input: the Unreal repo's `Tools/blender_hd/hd_wrap.py` on the same `build-links.py`, output to
   `<root>/SourceArt/hd/assets/side`.
4. Kit: `blender -b --factory-startup --python-exit-code 1 -P <root>/Tools/blender_hd/copper_parts_kit_hd.py --
   <root>/out` (the site's `tools/blender/copper-parts-kit.py` under that name; it prints `COPPER_KIT_DONE` or
   `COPPER_KIT_FAIL`). Copy the three GLBs and `kit.json` to `tools/blender/kits/copper/`.
5. `node tools/compress-models.mjs public/models/copper-hardware.glb`, then `node tools/merge-link-kit.mjs copper`.
   Compress first: merging into the uncompressed file gives a larger one.
6. New cache key in `side-links-blender.js`.

Checks: unit tests 1,887 pass (new: one cable a head and the pack's fit; the backshell's end walls; the mouth walls;
the closed heights); type check; level 9 flow audit; housings (106 views); component cameras; pin collisions desktop
and phone (216 states each, 0 failures); overview; claims (0 problems). Frame time, level 9: desktop 1.0 to 1.2 ms
median, phone setting 9 to 13 ms median, 17 ms p95. `public/models/copper-hardware.glb` 5.04 to 4.66 MB.

Open: the Unreal build still draws two cables on the DAC and ACC and does not close its plugs. The pluggable module
and the coherent module have the same open mouth; not changed, since the ask was the copper plugs.

Stills, before over after: `research/unreal-carryback-review/1212-copper/`.

## 48. The Unreal build carries the 12/12 work; a `?boards=0` switch for its export (12/12/2026)

Reed, asked whether the 12/12 changes were in both the website and the Unreal 5.9 build: "Yes carry over all changes
to the most up to date". This closes section 47's open line about the Unreal build. The work is in the Unreal
repository (`if_unreal_59`, branch `ue59`, commit 1108201; its `Docs/HD-LOG.md` entry of 12/12 evening has the detail).

**One change here.** `src/scenes/board-atlas.js` `paintBoards` returns 0 when the page's query has `boards=0`, so the
circuit boards stay plain. The Unreal build's level export loads this site with `stage=0&metals=0&ownviews=0`, and
now `boards=0` too: that build paints its own atlas on its own high-detail boards, and a board that arrived painted
kept the website's mesh there. The site itself never sets the switch. Type check and the 1,887 unit tests pass.

**What the Unreal build now has**, on all four chipset maps of level 9 and of level 7:

1. Section 47's plugs: one cable of sixteen pairs on every plug, the 14 mm backshell with its end walls, the mouth
   walls, the card bosses. Its copies of `build-links.py` and `copper-parts-kit.py` match this repository's again.
   Its export leaves this site's merged plug kit out (materials named "Plug ...") and places its own.
2. Section 44's closed plugs: a take-apart of five groups with this site's closing offsets (cover 14.5 mm, backshell
   top and pull 16.5, card 5.1, cable 2), the level opening closed, a part pick opening the plugs. The closed shells
   are solid; on opening they give way at once to the see-through lifted halves (this site fades).
3. Section 44's flows through closed hardware on level 9, by this site's own rule (the copper branch of
   `rideRoutes` in `side-links-blender.js`, ported as its `Tools/flows/rules/copper.py`).
4. Section 44's CPO behaviour: picking a part leaves the lids on.

**Not carried, with the reason.** Section 46's Mach-Zehnder package: the Unreal build draws only the micro-ring
package (its high-detail build leaves the Mach-Zehnder groups out and its app has no toggle), so there is nothing
to bring across. (The Unreal repository's log said of section 46's commit that its level 7 "has the same floating
sheet"; that was wrong and is corrected there.) Section 45's orbit view came from the Unreal build in the first place.

Open: the Unreal level 7's card text still names the toggle (it arrives with this site's export). The pluggable
and coherent modules' open mouths, as section 47.

## 49. The light paths on the rack and every level closer, in the Unreal build's film style (12/12/2026, night)

Reed, of the live site: "The live site still has the old red and blue hot and cold flow lines". The live site was
current with `main`; what it lacked was a change the Unreal build made on 12/06/2026 and this note never carried: its
film style for the light paths on levels 3 to 9 (`Tools/export/flow-meshes.mjs` `film`, set in `export-level.mjs`;
its `Docs/AUDIT-1206.md`). The first flow look (a bead a few pixels across, a dashed ribbon, a wide bloom) was made
for the far levels. At 10 to 100 times life size it reads as bead chains and bands over the hardware; on the trays'
steel hoses, as fat red and blue chains. The Unreal build has drawn thin lines of light there since.

**What changed** (`src/flow-film.js`, new; `src/kit.js`; `src/flow-ribbons.js`), on the rack, the tray, the package
and the four levels inside the links, in all three layers:

| | First look | Film style, close-up levels | Film style, the rack | The Unreal build's number |
|---|---|---|---|---|
| Core radius | size x 1.15 (levels 3 to 5), size (6 to 9) | x 0.3 | x 0.88 | 0.42, 0.88 |
| Core drawn out along the route | up to 2.6 radii (levels 3 to 5), round (6 to 9) | up to 9, within 60 % of the spacing | up to 6 | 9, 6 |
| Least core radius on screen | 1.15 px (levels 3 to 5), none (6 to 9) | 0.9 px | 1.1 px | 0.55, 1.1 px (added to the radius there) |
| Core light, and its run to white | 1, 0.75 | 0.8, 0.35 | 0.8, 0.55 | (its bloom skirt at 0.3 and 0.55) |
| Route ribbon width | 1.45 to 2.8 px | x 0.4 | x 0.69 | 0.45 and 0.9 px against 1.3 |
| Route ribbon opacity | dashes 0.98, halo 0.16 to 0.32 | x 0.45 | x 0.55 | 0.3, 0.55 |
| Route ribbon brightness | as set | x 0.8 | x 0.9 | 0.8, 0.9 |
| Dim tube along the route | size x 0.28 | x 0.2 | x 0.5 | 0.2, 0.5 |
| A bus's lanes | in step | out of step | out of step | the same |

The close-up numbers differ from the Unreal build's where a browser draws differently: its least width is added to
the radius and its bloom is a skirt of its own, so here the core is a little thinner in the world, a little wider at
the least, and its light and whiteness come down in place of the skirt. Tuned by eye against the Unreal stills of
12/09 (`Renders/checks/parts_1209`).

**A thin path has to be seen on its pipe.** Coolant, power and data routes run down the middle of the hoses, cords
and cables that carry them. The first look's bead showed because it was wider than the hose; a thin line is inside
it, and the first trial drew a heat layer with almost nothing in it. So a filmed path is drawn where it is, at the
depth of a point nearer the camera by the radius its bead had (`PulseMaterial.lift`, `Flow.filmLift`, the ribbons'
`instanceFlowLift`): it shows through what its bead poked through, the pipe it runs in, and nothing more. The first
version used 1.3 times the flow's size for every stream; the rack's exhaust air, whose bead is 0.55 of its size, then
showed through the side cover. The lift now follows each stream's own bead.

**Left as they were.** Routes, speeds, counts, sizes and colours (supply water is still blue and return red; the
heat rule in `heat.js` reads the same numbers). The far levels (scale across, campus, hall), which keep the first
look in the Unreal build too. Bloom settings. The legend.

**Not carried.** The Unreal build also trims every route to the box of the level's hardware, and holds the power
glow to about 0.3 on the tray, module, coherent and copper levels. Neither is done here: routes are as drawn, and
this site's glow was not washing those boards out. Its level 7 data layer has a line of light per copper lane and per
fiber (`cpo-film-flows.mjs`); this site keeps its own routes there.

Checked: type check; 1,892 unit tests (five new, `flow-film.test.ts`); claims audit 0 problems; flow gate on levels
3 to 9, one scenario an accelerator (0 defects, no page errors); the production build; the closed views on the
package, the module, the CPO package and the copper plugs (flows still show through the shut hardware); a phone-size
view of the rack, the tray and the copper level. Stills, the live site over this branch, one view a picture:
`research/unreal-carryback-review/film-1212/`. Not measured: frame time (no draw call is added; each flow sets one
more number a frame).

## 50. Scale across: the map's tags give campus power, not g/kWh (12/12/2026, night)

Reed, 12/12/2026: "on the scale across map, instead of reporting g/kWh, can it just be the number of GW or MW of the
power generated for that site". The same day he set the rule this section is the first to follow: "From here on out,
I want any new changes we are making to the visuals to happen on both the live site blender build and the unreal
engine version". So this change is in both builds (the Unreal side: `if_unreal_59`, `Docs/HD-LOG.md`, the entry of
12/12 late night).

**What the power layer shows now.** The 13 state tags ("TX 373 g/kWh" and so on) are gone. Each campus pin carries a
tag with that campus's power, and the home tag reads "This campus · 100 MW" (the meter power of the scenario the
scene is built with).

| Pin | Tag |
|---|---|
| Stargate Abilene | 500 MW |
| Colossus (1 and 2, one pin) | 1.68 GW |
| Fairwater Atlanta | 740 MW |
| Fairwater Wisconsin | 450 MW |
| Hyperion | 1.5 GW |
| Rainier | 1.38 GW |
| Prometheus | 585 MW |

**Which figure.** The preset's modeled power at the meter (`SITES[id].scenario.meterMW`, summed where two campuses
share a pin: `placeMeterMW` in `src/model/sites.ts`), written by `powerText` (GW from 1,000 MW up, at most two
decimals). It is the figure the Unreal build's light columns already carried. It is the model's number, not the
card's reported one: Hyperion is tagged 1.5 GW with nothing live yet, Abilene 500 MW against about 421 MW of IT load
live (the Unreal audit of 11/11 raised this, finding F). So each campus's card gains a row "Modeled on this map"
(marked assumed, `scenario-meter-choice`), and the legend a line "tags = campus power, as modeled". The other
readings of "power for that site" would be the live power or the planned build; neither is in the model per pin.

**Where a tag sits.** `layoutMapCaptions` now knows where the pins' names are (`pinNames`, the visible `.lbl` boxes
by part id). A campus tag is tried straight after its pin's name, then under it, then over it, with no leader; only
then at a free spot beside the pin with a leader. A tag whose pin shows no name is not drawn: a figure beside a bare
number reads as nothing. So on a phone (names are hidden at 760 px and under) there are no campus tags, the legend's
tags line is hidden, and the card row carries the figure. The legend is a reserved box, so no tag slides under it.

**Left as they were.** The states' carbon tint, and the grid-carbon card with its g/kWh figures (its text no longer
says the states are tagged). Plants, lines, pins, cameras. The other layers.

Checked: type check; 1,895 unit tests (three new, `across-tags.test.ts`: the formats and the Colossus sum, no
caption with "kWh", a tag after its name with no leader, under it when that spot is taken, not drawn without a
name); claims audit 0 problems; the production build; the overview at desktop and phone size and with a pin picked.
Stills: `research/unreal-carryback-review/tags-1212/` (1: the live site over this branch; 2 and 3: the Unreal map,
Site and Cinematic looks, before over after).

## 51. Level 7: the packaged engines' chips show a bare silicon back (12/13/2026)

Reed, 12/13/2026, after the thin-film and bare-silicon trials (stills: `research/unreal-carryback-review/film-1213/`):
"1, but leave the zoomed in view of the light engine as is with its constituent components in view". Option 1 was
polished silicon's real values on both builds. So this is in both builds, by the rule of 12/12 (the Unreal side:
`if_unreal_59`, `Docs/HD-LOG.md`, the entries of 12/13).

**What changed.** In the NVIDIA-style package the 18 packaged engines' electronic chips (material 'Electronic die
face') no longer wear the drawn floor plan. Each shows the back of its die, which is what a flip-chip die shows from
above: polished silicon's normal reflectance (0.345 / 0.368 / 0.419 at 650 / 550 / 450 nm), metalness 1, roughness
0.3, no picture and no bump. `DIE_BACK` in `src/scenes/side-cpo-blender.js` sets it at run time on the model's own
material, as the face pictures are already painted there; the model file and `tools/blender/build-cpo.py` are as
they were.

**Why these values.** The blue of the thin-film trial was a film thickness chosen by eye (Reed: "why do you think
blue looks realistic"). Photos of real parts came first after that: NVIDIA's own Quantum-X Photonics package photo
(the switch chip's bare back; the engines sit under caps), a bare RTX 4090 die, Broadcom's Bailly die through its
lid window. A die back is a satin mirror, slate with a mild blue cast (blue over red 1.34 to 1.57 in the NVIDIA
photos), and its colour is mostly what it reflects. One material with silicon's own values then suits both builds,
and each build's light sets the cast: here 1.39 to 1.67, the same as this level's own switch chip; in the Unreal
stage a neutral charcoal. The measurements are in the Unreal log.

**The lanes end under the chip.** Each engine's 16 electrical lanes rose to the chip's top face (`Y.eng + 0.1`),
where each tip met a drawn driver or receiver cell. On a plain mirror the tips and their pulses showed as two rows
of small glowing ticks: the film style draws a path one bead radius nearer the camera (`flow-film.js`), so a tip
0.008 under the face was drawn on it. The rise now ends at `Y.eng`, 0.108 under the face (`src/scenes/side-cpo.js`).
Eight frames of a close view, 350 ms apart, show clean backs.

**Left as they were.** The engine detail (the view "Engine detail", the Electronic chip part): its chip keeps the
drawn floor plan with its blocks named, and its own lanes. The Mach-Zehnder (Broadcom-style) package. The photonic
chips and the switch chip. Every card, caption and model-boundaries line. The native stand-in's own materials
(`?module=native`); it shares the lanes, so its lanes end lower too.

**Seen, not changed.** At a grazing angle a far engine's back can read tan where the near ones read slate: a mirror
showing another part of the studio. From the Package view with the lids lifted all 18 read the same slate.

Checked: type check; 1,897 unit tests (two new in `cpo-variants.test.ts`: the packaged face is a plain silicon
mirror and the detail keeps its picture, also after a second build; every lane of the 18 engines ends at least 0.1
and 1.5 film lifts under the chip's top face, which fails on the old height); claims audit 0 problems; the
production build; the level's opening view, a close view of three engines and the engine detail at desktop and
phone size, before and after.
Stills: `research/unreal-carryback-review/si-dies-1213/` (1: three packaged engines, before over after; 2: the
engine detail, before over after, unchanged; 3: the level as it opens).

## 52. Level 7: every engine's fibers go somewhere, and the Broadcom-style package as TH5-Bailly (12/13/2026)

Reed, 12/13/2026, over one evening: "We have tons of light engines in both topologies that are effectively routing
to nothing"; "The structure of the light engines oriented around the switch ASIC for MZM style does not make any
sense"; "Can you package it closer and with a cover like the th5 looks?"; then, on the stills, the traces running
to the die's corners, the covers, the packaged engines' faces and the fibers passing through the covers' walls.
The full account, with the sources, is in `research/hardware-audit-fixes-2026-10-30-cpo.md` ("Correction,
12/13/2026"); in short:

- **Both packages.** Each engine's data fibers run on, as one thin cable in a flat clamped bundle, to its own ports
  on the front panel that also holds the laser modules: two MPO ports an engine under NVIDIA's laser modules (36 of
  the switch's 144), a block of 16 duplex LC ports an engine over its two laser modules on Broadcom's (128). Each
  engine's laser fibers start at its own laser modules. A scratch check of every end (12/13): every cable ends at its
  own engine's ports and every laser fiber starts at its own engine's modules, none shared. Which port or module
  serves which engine is representative; neither vendor publishes it.
- **NVIDIA style.** The laser modules lie on a deck over the cables, raised to 2.0 cm, on posts clear of every cable,
  with a riser under each module's inner end for its power.
- **Broadcom style.** Eight engines, two off each edge of the switch die, each facing it, under the TH5-Bailly lid:
  nickel plate, die window, corner lobes, a clear acrylic cover over each side's two engines (frosted walls and a
  clear window, drawn with transmission on desktop, flat on phones), with a slot in its outer wall for each tile's
  cable and laser fibers. The package traces leave the die straight across from each tile at full width. The
  packaged tiles show the photonic die's bare silicon back, the values of section 51; the lifted-out tile keeps its
  drawn circuits.

Not drawn: Broadcom's TH6-Davisson. The Unreal build has only the NVIDIA-style package, so only the first two points
carry over (`if_unreal_59`, `Docs/HD-LOG.md`).

Checked: type check; 1,907 unit tests; claims audit 0 problems; flow audit of level 7 0 defects; the production build;
frame time on the closed Broadcom-style view (p95 about 1.9 ms). Stills: `research/unreal-carryback-review/cpo_1213/`.

## 53. Campus ground, the map's campus models, and the module's copper pairs (12/18/2026)

Reed, 12/18/2026, on the Unreal build: "The map view 3d models are poor quality and the campus view has too many sharp
edges and overall body looking things that shouldn't be so boxy like the grass edges, some roads don't particularly
make a lot of sense"; then "our osfp trace counts need to make sense. Like for the 1.6T 8x200G module, there should be
8 diff pairs in each direction, not 4 (electrical)". All three start here, because both builds draw from this plan.

- **Campus ground** (`46c06b0`): rounded kerbs and bends in place of square junction aprons, the doubled-back battery
  spur gone, lawns with an uneven outline and a slight crown in place of raised rectangular slabs, trees in loose
  groups. The commit message has the list.
- **Map view** (`29521d5`): each campus's halls and yard equipment are small authored models (`MINI_*` in
  `across-infrastructure.glb`), not unit boxes; equipment in a grid is widened only as far as its neighbour.
- **Module, level 6** (`tools/respace-module-pairs.mjs`, run on `osfp-module-runtime.glb`, loader `?v=pairs1218`). The
  asset always held eight differential pairs each way, both conductors of each (16 + 16 traces on the host side and
  again on the line side). They could not be counted. The two traces of a pair lay 0.144 mm apart, and the next pair's
  trace only 0.10 mm (host bank) or 0.17 mm (line bus) further on, so sixteen traces read as evenly spaced or paired
  the wrong way; and in each fan-out the two traces of a pair were shifted along z only, so on the diagonal they closed
  into one line. Into the driver and the TIA that gave eight lines a direction, which an engineer reads as four pairs.
  Now:
  - one pair geometry everywhere, 0.13 mm between the two traces' centres (0.056 mm traces as before), held through
    every bend by true parallels;
  - host bank at the DSP on a 0.60 mm pitch (was 0.24) and in the order of the contacts, so no pair crosses another in
    the breakout (the receive pairs crossed all seven others, each on its own layer);
  - line bus past the power stage on a 0.365 mm pitch (was 0.316), its outer trace 1.08 mm from the inductors (the
    10/01 design review's 1 mm rule still holds);
  - 45 degree fan-outs to the driver and TIA that end together on the 0.79 mm lane pitch, so neighbours stay 0.43 mm
    apart on the diagonal;
  - the LPO layout takes the same bank pitch and 45 degree runs into the bus. Its receive pairs still cross in the
    breakout: without a DSP, host lane n must reach TIA channel n, and the TIA's channels are drawn in the opposite
    order to the contacts. Un-crossing them means renumbering the receive lanes at the TIA and re-routing the receive
    fibers; not done.
  - Each layout's bank vias are drawn with its own copper (the two layouts' banks differ on receive); the vias at the
    contacts are shared as before.
  The NIC-side single-port module is one engine of the same drawing, so it shows four pairs each way. Its engine
  filter (`module-engine.js`) matched each piece to the route nearest any one of its vertices; where the LPO layout's
  runs cross the DSP layout's bank it kept three wrong transmit traces and dropped three receive ones (the new count
  test found it). It now matches by the piece as a whole.
  What a viewer still cannot see from above: at the contacts each direction has four pairs on each face of the card,
  as the OSFP pin list puts them; the breakout window shows the other face's pairs coming up through the board.
  The pulses still ride one conductor of each pair, from its contact, as before.

Checked: type check; 1,922 unit tests (five new in `module-lanes.test.ts`: sixteen traces a direction across the bank,
the bus and the fan-out, eight on the NIC side; one spacing a pair through every bend; every neighbouring pair over
0.2 mm off; 45 degree fan-outs); flow gate on level 6, 9 scenarios, 0 defects. Stills, before and after, in the
session scratchpad (not kept in the repo). Unreal build: `if_unreal_59`, `Docs/HD-LOG.md`, 12/18.

Carried to the Unreal build the same day (its commit `ac4c30e`, level 6 on all four maps). The tool now takes the
path of another copy of the asset (`node tools/respace-module-pairs.mjs <copy>.glb`): the Unreal build keeps a 10/31
copy and builds its module pieces and board picture from it, and a fresh copy would renumber its pieces (the parts
kit came later). 96 of that copy's 168 routes moved; its routes now equal this asset's.

A correction to the host bank line above, counted on the routes while checking the Unreal stills: pairs from
different contact positions no longer cross, but the two pairs that start stacked at one contact position (the top
and the bottom face of the card) still pass over each other on their two layers on the way to neighbouring places in
the bank. In plan that is 24 places where one trace passes over another, none on one layer; the old layout had 112.
Left as it is; put to Reed as an option.

One thing the Unreal work showed about the flows: this site's pulses for the LPO layout are built whether or not the
layout is shown (`route.variant === 'lpo'`), and the Unreal bake had always carried them. Its bake of level 6 now
leaves them out (`Tools/export/export-level.mjs` there).

## 54. Three roads out, the breakout's pass-overs from 24 to 8, the LPO receive pairs un-crossed (12/18/2026, evening)

Reed's answers the same evening to the options section 53 left open: "Yes to All, no need to refilm yet".

- **Roads that did little** (`campus-road-plan.js`):
  - the loop round the battery pad is one road from the spine that turns in at the pad's gate (`battery pad road`,
    `battery pad entry`);
  - the loop south of the spine goes round the second hall, so a campus with one hall has no road there. The east
    service road stops at the south generator yard (one hall, more than 20 gensets) or starts at the spine (10 MW);
  - the car park's own stub is gone: the lot's forecourt reaches the entrance road (`parking lot` x0 -103, was -80).
  The cars and trucks drive closed right-hand loops on what is left (`carPaths`, `truckPaths`; on a one-hall campus
  the cars' round includes the car park). The street lamps stay where they stood: `lightGaps` keeps the three gaps
  the old junctions made, because the Unreal build's lamps are several systems placed from the lamps already in its
  maps. Segments: 13 on a one-hall campus with a south yard, 12 at 10 MW, 24 with two halls. On a two-hall campus the
  3 m of grass between the south loop and the car park now runs through to the entrance road.
- **Breakout** (`tools/respace-module-pairs.mjs`, asset rewritten, loader `?v=pairs1218b`). The two pairs stacked at
  one contact position go to neighbouring places in the bank. The bottom-face pair now jogs 0.2 mm at the heel toward
  its own place before it drops to its layer, so the two pass over each other once (one trace over one trace) and not
  three times. In plan: 8 pass-overs in each layout, one for each stacked position, none on one layer (was 24).
- **LPO receive pairs**. Receive lane n now sits at the TIA in the order of the contacts, lane 1 outermost, as the
  transmit lanes always did. So the LPO layout's receive pairs run straight to the TIA as its transmit pairs run to
  the driver, and the crossing moves to where a real module has it, the fibers: engine 1's four receive fibers pass
  over engine 2's on the way to connector 1 (0.385 mm clear; 0.524 mm from the transmit fibers; the highest point is
  unchanged). Moved with the lanes: the receive bond wires, the receive waveguides on the photonic chip and the 25
  points of each receive fiber (each point's x kept, since the shell's length map set it). The receive optical paths
  are a new mesh in the asset (`RX optical paths`). The DSP layout's line-side copper is the same sixteen traces under
  new lane names. On the NIC-side single-port module the four receive lanes are now the outer four at the TIA.
- **Card line** (`data.js`, the edge connector's card in the power and the data view): "High-speed pairs by face:
  8 pairs each way, 4 on each face of the card", from the OSFP MSA's pin list (Table 15-2), which
  `side-geometry.js` already follows.

Checked: type check; 1,925 unit tests (three new: no road round an empty plot or a small pad and none of its own to
the car park, every vehicle path closed; one pass-over for each stacked position and none on one layer, in both
layouts; both directions in contact order through copper, bond wires, waveguides and fibers); claims audit 0 problems;
flow gate on level 6, 15 scenarios, 0 defects; production build. The street poles are the same set on all 16 campus
maps before and after. Stills in the session scratchpad.

Unreal build (`if_unreal_59`, its commit 791798e, `Docs/HD-LOG.md`, 12/18 evening): the three roads on its 16 campus
maps and the map's campus miniature, the breakout and the receive fibers on its four module maps, and the card line.
Two faults of its own came out on the way, neither of them the site's:

- its board top showed the painted traces only, because Nanite's automatic position grid was coarser than a trace is
  thick. With an explicit grid on the module's pieces it shows the 3D copper and the gold contacts as the site does;
- the export of 10/31 had frozen the site's four cars and two trucks into every campus map where they stood at time
  0, and the build's own moving traffic was added on top, so each campus showed the vehicles twice. Two of the frozen
  ones were left standing on the grass of the south loop. They are out of all 16 maps. A future export should leave
  the mover groups out (`campus.js` `moverGroups`); the exporter in the Unreal repo skips only flows and glow today.

Deployed to reedos.dev/intelligence_factory the same evening (Reed: yes to the deploy; no re-filming yet, so the five
Unreal clips on the page still show the build as it was).

## 55. The halls' surface finish, from the Unreal build (12/19/2026)

Reed, 12/18: "Now what can you do to improve texture quality", then a trial on the Unreal build's GB300 hall; 12/19
"go for it" to rolling it out there and building the same finish here. The hall's wall panels, its roof deck inside
and the pads around it were each one even colour and sheen.

What draws now (`src/scenes/panel-finish.js`, a shader patch in world space that goes on after whatever patch a
material already has):

- **Outside, the halls' walls** (the graphite panels and, at two thirds strength, the pearl cladding): joints every
  6 m along and 1.2 m up, each panel between them its own small step of tone and sheen, a slow drift, faint rain
  streaks under the wall's top and a dust band at its foot. The roof membrane and the plinth take the drift only.
  The hall's finishes are folded into one palette material, so each part says on its vertices how much of the finish
  it takes (`ifxFinish`, set before the fold in `campus-blender-architecture.js`); the office is left as it was.
- **The pads round the halls** (`paving` in `campus-architecture.js`): saw-cut joints every 4.5 m and a small step of
  tone from bay to bay.
- **Inside the hall, the building above the cutaway** (`hall.js`): the walls above 3.2 m in panels every 3 m with
  joints at 2.3 m rises, and the roof deck ribbed every 0.2 m. They were the shared `MAT.wall`; they are two
  materials of their own now, in its colour and grain, so no other wall changes.

The numbers and rules are the Unreal build's (`Tools/if_build/if_surface_fx.py`, `ue_if_surface_finish.py`): the same
module, cell hash and heights, so a given panel is the lighter or the darker one in both. Left out here because they
are under a pixel from where the site's cameras stand: the screw heads along the inside joints and the paint's orange
peel. The cabinets' paint is not carried either; it made no visible change in the Unreal stills. The yards' slabs
keep the shared `MAT.concrete` and get no joints. Nothing changes from the air or in the level's own views at their
default distance: a joint thinner than a pixel is drawn by the share of the pixel it covers, and a panel under two
pixels loses its step, so a far wall neither shimmers nor goes blotchy.

No new asset: the drift lays the kit's grain tile large, and the weather tile (streaks, dust, a fine grain) is drawn
on a canvas the first time a shader asks for it. The campus draws the same meshes as before; inside the hall the
building above the cutaway is two draws where it was one, while it shows.

Checked: type check; unit tests, 1,932 pass in 78 files; six new ones in `panel-finish.test.ts` (the hooks in
three's standard shader, alone, after the kit's detail and after a palette; a moved hook throws; the finishes named
are materials the hall model has; the weather tile). Screenshots on the GPU before and after, 1920 x 1080, no shader
errors: the wall at walking height and face on, the pad, from the air, the inside wall and the roof deck (pairs in
`worth-knowing/review/if-1219/finish-rollout/`).

Unreal build (`if_unreal_59`, its commit `80134a3`, `Docs/HD-LOG.md`, 12/19): the outside toned down by about a
third from the trial and the finish on all 16 campus maps and the four halls, with two rebuild-chain steps.

Not deployed (it waits on Reed's word), and the five Unreal clips on the page were not re-filmed.

## 56. The people: draped work clothes from the Unreal build, plain in the hall (12/22/2026)

Reed asked for better-looking people, and whether yellow vests are right for data center workers. In a running hall
they mostly are not (sources in the Unreal build's `Docs/HD-LOG.md`, 12/22), and he said yes to plain work clothes
indoors, with vests, hard hats and gloves kept for the people outside.

What draws now:

- **Eleven figures** in two files, `public/models/people-hall.glb` (0.57 MB) and `people-site.glb` (0.46 MB), so a
  level loads only its own people. `src/scenes/people.js` loads and places them. They replace the figures built from
  cylinders and boxes, which stay in the code as the fallback (`person` in `kit.js`, now with a plain-clothes form).
- **The clothes are the Unreal build's own**, cut, draped and posed by its tools (`Tools/outfit_build.py` there), then
  reduced to under 10,000 triangles a figure: the folds are kept in the normals and the shade between them in the vertex
  colors. One mesh and one material a figure. `tools/blender/build-people.py` builds them. Heads, hair, caps and hands are
  simple shapes made here: no MetaHuman geometry is on the site.
- **Few features.** Light skin, simple brown hair and a soft face with no eyes or mouth drawn; no glasses or ID badges.
  In the hall everyone wears a plain work cap with no lettering, which shades the face; outdoors the hard hat does that.
  Reed asked for this on 12/22, after two versions he turned down: detailed faces with medium to dark skin, which the
  dim halls darkened further, and featureless gray heads.
- **In the hall**, two walk the aisles, two read a tablet in the power rooms, two work at a rack's front and one
  reaches up over a cabinet. **On the campus**, a crew of three at a transformer, two at an e-house door, two
  talking on the grass by hall A and the walkers, all in vests, hard hats and gloves.

Placing them, with real shoes to look at, showed old mistakes:

- The hall's people stood on the slab, 17 cm inside the finished floor. They stand on the floor.
- One of the transformer crew stood 15 cm inside the containment slab, and the two east of hall A 8 cm in the grass.
- The campus walkers kept one height over all ground: 11 cm deep in the car park, 8 cm above the grass. One path went
  through a parked car, the other through the office's glass into its lobby. The paths follow the ground now, pass
  between two cars and turn back at the office's edge.

Cost: about 1 percent more triangles in each level (campus 5.63 to 5.71 million, hall 4.03 to 4.07 million on a desktop).

Checked: type check; unit tests; the new ones in `people.test.ts` (feet on the floor, life size, one mesh, colors,
the triangle limit). Every figure's feet against the ground under them, in four scenarios for the walkers. Screenshots
on the GPU, live site against this branch, 1920 x 1080: aisle, rack front, power room, cabinet, transformer yard and
walkers; the hall with Vera Rubin and H100 racks; both levels at phone size. No page errors.

The figures do not move their legs: as before, the walkers glide in one stride.

Reed said yes to the live site on 12/22/2026, and it deploys with this commit. The five Unreal clips on the page still
show the old people.
