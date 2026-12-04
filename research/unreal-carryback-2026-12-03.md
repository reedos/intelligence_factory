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
