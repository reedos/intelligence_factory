// The NVL72 rack elevation (GB200, GB300, Rubin), bottom up, one entry per tray row. Units are meters, in rack.js's
// frame. Shared by rack.js, rack-optics.js, rack-mgmt-plan.js, compute-framing.js and the hall's rack faces; the
// Blender scripts (build-compute.py, compute-hero-detail.py, rack-inspection-detail.py) read the row heights from
// references/rack-tray-layout.json (rowY), written from trayY below.
//
// Eight 33 kW power shelves: NVIDIA's DGX GB200 user guide, Hardware: "The power shelf uses six air-cooled 5.5kW
// PSUs in eight power shelves that provide N+N redundancy". ServeTheHome's DGX GB200 NVL72 tour gives the order of
// the rest, top down: switches, ten compute trays, nine NVLink switch trays, eight compute trays. NVIDIA's DGX GB200
// and GB300 rack figures (DGX GB user guide, "Rack Configuration - Front view") show the full elevation, top down:
// the two management switches, four power shelves, ten compute trays, nine NVLink switch trays, eight compute trays,
// four power shelves and seismic bracing at the bottom.
export const U = 0.04445;
// The cabinet both generations stand in (NVIDIA's NVL72 and DGX H100 racks), in rack.js's frame. rack.js builds from it
// and the hall's racks take their depth from it (hall.js), so the two levels draw the same cabinet.
export const RACK = { W: 0.6, D: 1.07, H: 2.25 };
// 48 rack units (Supermicro SRS-GB200-NVL72: "48U"; OCP Marketplace, Cheval Open Rack V3 MGX rack: "48 RU"), U1's
// bottom 70 mm above the floor (on the cabinet base), U48's top at 2.204 m (under the top frame).
export const UNITS = 48, U_FLOOR = 0.07;
// legacy name: the bottom of U1 minus the 20 mm the old elevation added to it (dgx-h100-layout.js stacks from here)
export const BASE = U_FLOOR - 0.02;
export const SHELVES_BOTTOM = 4, SHELVES_TOP = 4;
export const LAYOUT = [
  ...Array(SHELVES_BOTTOM).fill('ps'), ...Array(8).fill('compute'), ...Array(9).fill('switch'),
  ...Array(10).fill('compute'), ...Array(SHELVES_TOP).fill('ps'), 'mgmt', 'mgmt',
];
const first = kind => LAYOUT.indexOf(kind), last = kind => LAYOUT.lastIndexOf(kind);
export const ROWS = {
  lowerCompute: first('compute'),                          // 4
  firstSwitch: first('switch'),                             // 12
  upperCompute: first('switch') + 9,                        // 21
  lastCompute: last('compute'),                             // 30
  topShelfFirst: last('compute') + 1,                       // 31
  topShelf: last('ps'),                                     // 34
  mgmt: first('mgmt'),                                      // 35
};
// Where each row sits in the 48U frame, by NVIDIA's rack figure (no RU table is published; read from the figure): seismic
// bracing in U1-U5, the lower shelves in U6-U9, one free unit (the champagne bezel frame's rounded end), the 27 compute and
// switch trays in U11-U37, one free unit, the upper shelves in U39-U42, one free unit under the management switches in
// U44-U45, a brush-strip cable manager in U46 and blanking in U47-U48.
// Vera Rubin: two 3RU 110 kW shelves in each group instead of four 1U shelves (Cisco Vera Rubin NVL72 data sheet: "4x 110 kW
// power shelves"; Inventec Artemis III: 3RU), so its bracing is 3U (U1-U3), its shelves fill U4-U9 and U39-U44, and the
// management switches sit in U45-U46. The compute and switch rows are where GB200's are. Each 3RU shelf spans two LAYOUT
// rows (a row is then half a shelf, 1.5U).
export const BRACING = { gb: 5, rubin: 3 };
function slot(i, gen) {   // the row's center, in units above U_FLOOR
  const rubin = gen === 'rubin';
  if (i < 0) return i + 0.5;
  if (i < ROWS.lowerCompute) return rubin ? BRACING.rubin + i * 1.5 + 0.75 : BRACING.gb + i + 0.5;
  if (i <= ROWS.lastCompute) return 10 + (i - ROWS.lowerCompute) + 0.5;
  if (i <= ROWS.topShelf) return rubin ? 38 + (i - ROWS.topShelfFirst) * 1.5 + 0.75 : 38 + (i - ROWS.topShelfFirst) + 0.5;
  return (rubin ? 44 : 43) + (i - ROWS.mgmt) + 0.5;     // the two management switches, then the cable manager above them
}
/** Center height (m) of LAYOUT row i in the rack (gen: the accelerator id; Rubin's shelves differ). Rows past the
 *  last (37, 38 ...) are the units above the management switches. */
export const trayY = (i, gen) => U_FLOOR + slot(i, gen) * U;
/** Height (m) of row i's own unit: one U, or 1.5U for a Vera Rubin shelf row. */
export const rowH = (i, gen) => gen === 'rubin' && LAYOUT[i] === 'ps' ? 1.5 * U : U;
/** The seismic bracing's top (m): the bottom of the lowest shelf. */
export const bracingTop = gen => U_FLOOR + (gen === 'rubin' ? BRACING.rubin : BRACING.gb) * U;
/** The top of the used elevation (m): the top of the cable manager over the management switches. */
export const usedTop = gen => trayY(ROWS.mgmt + 2, gen) + U / 2;
// the trays pulled out for inspection: the fifth of the upper compute block, the fifth NVLink switch tray
export const PULLED = ROWS.upperCompute + 4, SWITCH_PULLED = ROWS.firstSwitch + 4;
