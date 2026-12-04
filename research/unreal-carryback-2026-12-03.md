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
  tray's NVLink flows through a small graphite part at tray-rear height), the same 8 on the untouched audit base.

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
audit base.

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
