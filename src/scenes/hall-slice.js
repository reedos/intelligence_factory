// What the data-hall level draws. It is one fixed, representative hall (no model count sizes it), the same in every
// scenario: six rows of racks in groups of eight with a coolant unit (or an in-row cooler) ahead of each group, and a
// power room of power blocks. hall.js builds from these numbers, and data.js says so on the level ("Shown: ...") and words
// every model-derived count on a hall card as the campus total or a per-hall share, never as "here", because the model's
// counts (racks, UPS modules, CDUs) are not what this level draws.
// hall-slice.test.ts checks the built scene against this record.
//
// Power blocks (10/30/2026 hardware audit, research/hardware-audit-fixes-2026-10-30-hall.md): one block feeds the A busway
// runs of two rack groups, 16 racks (≈2.1 MW at 131 kW). It is a 2.5 MVA unit substation outside the west wall, a
// four-section 480 V switchboard, eight battery cabinets, two UPS modules (≈1.2 MW each), a 480 → 415 V transformer and a
// 415 V panel. Twelve blocks carry the 192 racks once; they are the A side. The busways are 2N (an A and a B run over every
// group), so twelve more feed the B runs from a mirror room beyond the back wall, which the level does not draw.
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
