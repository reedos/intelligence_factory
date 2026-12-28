# The hall and the campus in one build (12/24/2026)

Branch `vf/both`, cut from `vf/campus2` (`37d4e5f`), with `vf/hall` (`1d17093`) merged in (`4f60165`). Nothing is pushed or
deployed. Neither branch was changed. What each level is, and what is open in it, stays in its own notes:
`campus-ground-level/MERGE.md` and `hall-aisle/MERGE.md`.

## The merge

No file conflicted. Both sides had changed two files, in different places:

| File | Campus | Hall |
|---|---|---|
| `src/app/stage.js` | Soft focus and lamp light by camera height, a stencil for the campus's picture, `preload` told which device | Shader programs asked for ahead (`warmOpening`, `warmHidden`), ways round the rows (`walkways`), a pin that moves with its part's view |
| `src/scenes/campus-blender.test.ts` | New checks | A longer time limit |

Read for changes that fit as text and still work against each other:

- **Building shaders ahead.** Only the hall sets `warmHidden`. The campus makes its lamp light shaders in its own frames. Neither runs in the other's.
- **The kit's shared materials.** The campus wraps some of them for its lamp light, and they outlive it. The term is on only while a
  campus is drawn. The hall patches only materials of its own, and a clone does not take a patch along.
- **Flow lines.** The hall's version has two new settings. Left at zero, as the campus leaves them, the line is the one it was.
- **Power glow.** The campus's height factor and the hall's own factor are two separate uniforms.
- **People, sky, package files.** Two files of people, one a level. The sky and the packages were changed on one side at most.

## Repaired here

Both faults are on the live build too.

| Fault | Fix |
|---|---|
| Each change of chip in the hall left three pictures on the graphics card: the floor mirror's and the two tables for area lights | The stage frees mirrors and instances with their level; the hall makes the tables once a page |
| A walker or a truck vanished with only its shade left when the camera stood beside it: on a phone all the campus's, on a desktop at times in the hall | Its bounds follow it (`movers` in `src/fx.js`). three.js had settled them where it started |

## Checks on the joined code

| Check | Result |
|---|---|
| `npm run typecheck`, `npx vitest run` | Clean. 96 files, 2,207 tests |
| `flows.mjs`, all ten levels | 15 scenarios, 0 defects, no page errors |
| `coplanar.mjs` | Hall: 2 overlap groups on GB200, GB300 and Vera Rubin, 8 on DGX H100. Campus: the one group at height 0. As before |
| `flights.mjs`, desktop | Campus 0, as on `vf/campus2`. Hall 13 of 29 through geometry, the number `vf/hall` reports |
| Loads: 2 levels, 4 generations, 3 layers, desktop and phone | No page or console error, no broken shader, nothing unconverted. Same objects, triangles, lights and cameras as the two branches |
| Opening views against the two branches | Campus within 0.95% (the largest: phone, GB300, data layer, along the moving pulses), hall within 0.45% |
| Campus to hall and back five times, twelve changes of chip on an open page, desktop and phone | Nothing missing, no error. Textures, shapes and script memory level off |
| `npm run build` and the built site, desktop and phone, levels 1 to 5, and the other five pages | No error |

Two driver warnings (X4122, X3595) show on the branches alone as well. Not run here: frame times, `views.mjs`, the opening time
with an empty shader cache, a real phone.

If the two levels go live one after the other, the second push must be this branch, not the other level's own: only here do both
sets of changes to `src/app/stage.js` stand together.

Reed said yes to the live site on 12/24/2026, campus and hall together, and it deploys with this commit. Vite went to 8.3.8 the
same morning (Dependabot alert 5); on that build: type check, 2,207 tests, the production build walked in a browser (four chips,
ten levels, three layers, three phone views, five pages: 128 states, no error) and nine flow scenarios with no defect. The five Unreal
clips on reedos.dev showed the older halls and campus until that afternoon.

The story page's campus and hall pictures (`public/story/campus-power`, `hall-data`) were still from October. Taken again on
12/24/2026 from this build with `tools/story.mjs` (new), 1880 pixels wide as WebP: campus from 468,200,515 to -34,58,-86, hall
from 28,14.5,31.5 to -2,4,2, the hall's floating row names hidden. Live since the same afternoon, at Reed's word.

The same day, also at Reed's word: the other two pictures there, which showed the older package and tray, were taken again the
same way (`die-heat`, level 5 heat, from 11.25,9.6,13.75 to 0,2.1,0; `tray-tokens`, level 4 data, from 6.61,6.5,9.21 to
0.06,-0.3,0.91), far enough back that the desktop page's crop, the middle two thirds, keeps the subject. And with one hall the
campus's spine-road feeder (`trunk` in campus.js) stops at the battery yard's tie; it used to run on under the road and end where
no hall is. A design rule holds it now. The Unreal build has the same change (its `Tools/flows/trim_spine_feeder.py`).

12/27/2026: `die-heat` and `tray-tokens` taken again with the rebuilt package and tray. `die-heat` from the same camera;
`tray-tokens` with the plates seated (`?closed`), from 7.07,6.98,9.79 to 0.06,-0.3,0.91: the new handles are wider.
