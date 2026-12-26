// The Vera Rubin compute tray's device layout: plain numbers, no THREE, so tray-rubin.js, the board atlas (tray-pcb.js),
// the rack (rack.js, through tray-rubin.js) and the Blender hand-off (export-native-reference.mjs) all read one record, the
// way nvl-tray-layout.js serves the GB200/GB300 tray. Tray units (10 cm), tray-local frame, front +z.
//
// The numbers come from the shared tray model (tools/blender/rubin-tray-kit.py, 12/26/2026; rubin-tray-data.js is generated
// from its layout.json), which was laid out over NVIDIA's own figures of the tray: "Inside the NVIDIA Vera Rubin Platform"
// (01/05/2026; sources.js nvidia-vera-rubin-system-blog) and the Vera Rubin NVL72 compute tray figures in NVIDIA's
// documentation. Each superchip has its two GPUs at the rear edge and Vera ahead of them; the coolant manifold crosses the
// tray at its middle; ahead of it stand three bays, a ConnectX-9 bay at each side and the BlueField-4's between them. What
// lies under the covers (board outlines, regulators, connectors, SOCAMM parts) is representative.
import { RUBIN_TRAY as T } from './rubin-tray-data.js';
export { T as RUBIN_TRAY };
export const RUBIN_GPU = T.RUBIN_GPU, RUBIN_CPU = T.RUBIN_CPU, RUBIN_NIC = T.RUBIN_NIC, RUBIN_DPU = T.RUBIN_DPU;
export const RUBIN_CX9 = T.CX9, RUBIN_CENTER_BAYS = T.RUBIN_CENTER_BAYS;
// Vera's LPDDR5X SOCAMM (the blog's Figure 17 "LPDDR5X SOCAMM"; Tom's Hardware 10/29/2025, "8 SOCAMM modules",
// tomshardware-vera-rubin-superchip): four modules side by side on each side of Vera, eight per CPU, each a narrow strip
// running along the board with four packages, held by a screw at each end (toward Vera) and one at mid-length (away from
// Vera), as the figure shows. SOCAMM2 is about 90 x 14 mm (wikipedia-camm-socamm2).
export const RUBIN_SOCAMM = { perSide: T.RUBIN_SOCAMM.perSide, w: T.RUBIN_SOCAMM.w, len: T.RUBIN_SOCAMM.len, pitch: T.RUBIN_SOCAMM.pitch, gap: T.RUBIN_SOCAMM.gap, cpuW: 0.75,
  pkg: { w: T.RUBIN_SOCAMM.pkg[0], d: T.RUBIN_SOCAMM.pkg[1], z: T.RUBIN_SOCAMM.pkgZ }, screwZ: T.RUBIN_SOCAMM.screwZ, screwDx: T.RUBIN_SOCAMM.screwDx };
// every module's center: CPU `cpu`, `side` -1 (toward -x) or +1, `k` 0 next to Vera
export const RUBIN_SOCAMM_AT = T.RUBIN_SOCAMM_AT;
// The cooling's plates (`y`: the plate's middle): one over each GPU and each Vera, one cold block over each front bay.
export const RUBIN_COLD_PLATES = T.RUBIN_COLD_PLATES;
// The front (cage, port, drive and panel positions) and the rear (NVLink connectors, couplers, busbar clip), which the
// rack's seated trays, its fibers and the hall's racks follow.
export const RUBIN_FRONT = T.RUBIN_FRONT, RUBIN_REAR = T.RUBIN_REAR;
