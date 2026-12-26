// Retired 12/26/2026. This once put the GB200/GB300 trays' plumbing into their old authored files. The two trays are now drawn from
// NVIDIA's figures by one shared Blender kit, which carries the hoses, couplers, cross pipes and wall pipes from the same lines the
// flows follow (src/scenes/nvl-tray-layout.js nvlHose, nvlWallTube). To change the plumbing:
//   1. edit nvl-tray-layout.js
//   2. node tools/gb-tray-layout.mjs                                              (the numbers for Blender)
//   3. blender -b --factory-startup -P tools/blender/gb-tray-kit.py -- web         (the pieces)
//   4. node tools/gb-tray-merge.mjs                                               (into public/models/compute-tray-gb200|gb300.glb)
// src/scenes/cooling-lift.test.ts measures the hoses against the plates, the cables and each other.
console.error('patch-tray-cooling.mjs is retired: see the steps at the top of this file.');
process.exit(1);
