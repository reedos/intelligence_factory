// The Vera Rubin compute tray's device layout: plain numbers, no THREE, so tray-rubin.js, the board atlas (tray-pcb.js),
// the rack (rack.js, through tray-rubin.js) and the Blender hand-off (export-native-reference.mjs) all read one record, the
// way nvl-tray-layout.js serves the GB200/GB300 tray. Tray units (10 cm), tray-local frame, front +z.
//
// GPU, CPU, NIC-board and DPU centers. NVIDIA, "Inside the NVIDIA Vera Rubin Platform" (01/05/2026; sources.js
// nvidia-vera-rubin-system-blog), Figure 17: each superchip's two GPUs at the rear edge and Vera ahead of them; Figure 18:
// the two superchips across the rear half, then a mid bay, then a front row holding a ConnectX-9 module at each side and a
// plain plate-covered module in the center. The one BlueField-4 DPU sits at mid-tray center, one bay behind that row,
// between the midplane and the front-center module. The ConnectX-9 boards reach back past it toward the midplane
// (NVIDIA's Figure 19 shows the SuperNIC as a long board). Bay sizes are representative.
export const RUBIN_GPU = [[-1.60, -2.7], [-0.62, -2.7], [0.62, -2.7], [1.60, -2.7]], RUBIN_CPU = [[-1.1, -0.65], [1.1, -0.65]];
export const RUBIN_NIC = [[-1.35, 2.85], [1.35, 2.85]];
export const RUBIN_CENTER_BAYS = {
  dpu: { x: 0, z: 1.865, w: 0.85, d: 0.93, pkg: 0.64 },                                      // z 1.40..2.33, ahead of the midplane (1.31)
  // (the cover stands at 0.2, was 0.255: the BlueField-4 plate's return branch, seated, runs over it at 0.236 to 0.292)
  front: { x: 0, z: 3.17, w: 0.85, d: 1.5, cover: { w: 0.66, d: 1.0, z: 2.98, y: 0.2 } },  // z 2.42..3.92, the front row
};
export const RUBIN_DPU = [RUBIN_CENTER_BAYS.dpu.x, RUBIN_CENTER_BAYS.dpu.z];
// Vera's LPDDR5X SOCAMM (Figure 17 "LPDDR5X SOCAMM"; Tom's Hardware 10/29/2025, "8 SOCAMM modules",
// tomshardware-vera-rubin-superchip): four modules side by side on each side of Vera, eight per CPU, each a narrow strip
// running along the board with four packages, held by a screw at each end (toward Vera) and one at mid-length (away from
// Vera), as the figure shows. SOCAMM2 is about 90 x 14 mm (wikipedia-camm-socamm2); drawn 13 mm wide at a 14 mm pitch so
// the four fit between Vera's 75 mm package and the board's edge rail on this 202 mm board. Package size and the small
// parts beside the screws are representative.
export const RUBIN_SOCAMM = { perSide: 4, w: 0.13, len: 0.90, pitch: 0.14, gap: 0.025, cpuW: 0.75,
  pkg: { w: 0.11, d: 0.15, z: [-0.295, -0.125, 0.125, 0.295] }, screwZ: [-0.415, 0, 0.415], screwDx: 0.03 };
// every module's center: CPU `cpu`, `side` -1 (toward -x) or +1, `k` 0 next to Vera
export const RUBIN_SOCAMM_AT = RUBIN_CPU.flatMap(([cx, cz], cpu) => [-1, 1].flatMap(side => Array.from({ length: RUBIN_SOCAMM.perSide }, (_, k) =>
  ({ cpu, side, k, x: cx + side * (RUBIN_SOCAMM.cpuW / 2 + RUBIN_SOCAMM.gap + RUBIN_SOCAMM.w / 2 + k * RUBIN_SOCAMM.pitch), z: cz }))));
