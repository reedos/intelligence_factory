// What the data-hall level draws. It is one fixed, representative hall (no model count sizes it): six rows of racks in
// groups of eight with a coolant unit ahead of each group, and a power room of power blocks. The NVL72 scenarios share it;
// the DGX H100 scenario draws its own rows (H100_SLICE below), and hallSliceFor() picks the record. hall.js builds from
// these numbers, and data.js says so on the level ("Shown: ...") and words every model-derived count on a hall card as the
// campus total or a per-hall share, never as "here", because the model's counts (racks, UPS modules, CDUs) are not what this
// level draws. hall-slice.test.ts checks the built scene against this record.
//
// Power blocks (10/30/2026 hardware audit, research/hardware-audit-fixes-2026-10-30-hall.md): one block feeds the A busway
// runs of two rack groups, 16 racks (≈2.1 MW at 131 kW). It is a 2.5 MVA unit substation outside the west wall, a
// four-section 480 V switchboard, eight battery cabinets, two UPS modules (≈1.2 MW each), a 480 → 415 V transformer and a
// 415 V panel. Twelve blocks carry the 192 racks once; they are the A side. The busways are 2N (an A and a B run over every
// group), so twelve more feed the B runs from a mirror room beyond the back wall, which the level does not draw.
import { INROW } from '../model/engine.ts';
export const HALL_SLICE = {
  rows: 6, groups: 4, racksPerGroup: 8,
  blocks: 12, blockSwgr: 4, blockBatt: 8, blockUps: 2, blockXfmr: 1, blockPanel: 1,
};
HALL_SLICE.racks = HALL_SLICE.rows * HALL_SLICE.groups * HALL_SLICE.racksPerGroup;   // 192
HALL_SLICE.cdus = HALL_SLICE.rows * HALL_SLICE.groups;                                // 24, one per group of eight racks
HALL_SLICE.racksPerBlock = HALL_SLICE.racks / HALL_SLICE.blocks;                       // 16: two groups' A runs
HALL_SLICE.unitSubs = HALL_SLICE.blocks;                                               // 12, one per block
HALL_SLICE.ups = HALL_SLICE.blocks * HALL_SLICE.blockUps;                              // 24 (solid-state transformers on 800 V DC)
HALL_SLICE.switchgear = HALL_SLICE.blocks * HALL_SLICE.blockSwgr;                      // 48 sections
HALL_SLICE.batteries = HALL_SLICE.blocks * HALL_SLICE.blockBatt;                       // 96
HALL_SLICE.busRuns = HALL_SLICE.cdus * 2;                                              // 48: an A and a B run over every group
// Whips each rack takes from each side's tap-off: one per power shelf (BizLink's GB-NVL72 60 A whip feeds one 33 kW
// shelf), so four a side for the eight-shelf GB200/GB300 racks and two for Vera Rubin's four 110 kW shelves (on 800 V DC
// these are DC drops); a DGX H100 rack takes one cord a side to its power strips (representative).
HALL_SLICE.whipsPerSide = accel => accel?.gpusPerRack !== 72 ? 1 : accel.id === 'rubin' ? 2 : 4;

// The DGX H100 hall (air-cooled; 10/31/2026, research/hardware-audit-fixes-2026-10-30-hall.md, "DGX H100 cabinet and
// in-row cooling"). The same six rows, row pitch and power room, with two differences:
// - The racks are the rack level's DGX H100 cabinet, NVIDIA's recommended 800 x 1,200 mm (dgx-h100-layout.js
//   DGX_RACK.cabinet), in groups of eight: one DGX SuperPOD H100 scalable unit, 32 systems at four a rack. A third wider
//   than the NVL72's 600 mm, four groups no longer fit the hall's rows (they would reach the fan wall), so a row holds three.
// - Air cooling: an in-row cooler ahead of every pair of racks and one more at the end of each row, 13 to a row. The unit
//   drawn is Delta's RowCool CW-95, 600 x 1,090 x 2,000 mm, 79.4 kW sensible at 40.6 °C return air with 12 °C water in
//   and 21 °C out (delta-rowcool-cw), the model's chilled-water design point (engine.ts WATER.airSupplyC, LOOP). Twelve carry
//   a row's 24 racks at the model's ≈38 kW (≈919 kW against 952.8 kW), so the thirteenth is the row's spare (N+1); at
//   NVIDIA's 40.8 kW per rack maximum the two rows of a contained aisle need 25 of their 26.
export const H100_SLICE = {
  ...HALL_SLICE, groups: 3, rackW: 0.8, rackD: 1.2,
  coolerW: 0.6, coolerD: 1.09, coolerH: 2.0, coolerKW: INROW.kw, racksPerCooler: 2, rowEndCoolers: 1,
};
H100_SLICE.racks = H100_SLICE.rows * H100_SLICE.groups * H100_SLICE.racksPerGroup;                                          // 144
H100_SLICE.coolersPerRow = H100_SLICE.groups * H100_SLICE.racksPerGroup / H100_SLICE.racksPerCooler + H100_SLICE.rowEndCoolers;   // 13
H100_SLICE.cdus = H100_SLICE.rows * H100_SLICE.coolersPerRow;                                                               // 78 in-row coolers
H100_SLICE.busRuns = H100_SLICE.rows * H100_SLICE.groups * 2;                                                               // 36
// the twelve blocks feed the 18 groups' A runs, one or two groups each (hall.js spreads them in order)
H100_SLICE.racksPerBlock = 2 * H100_SLICE.racksPerGroup;                                                                    // at most 16
/** The hall record the level draws for this accelerator: DGX H100 racks get their own rows. */
export const hallSliceFor = accel => accel?.gpusPerRack === 72 || !accel ? HALL_SLICE : H100_SLICE;
