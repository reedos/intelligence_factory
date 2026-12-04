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
