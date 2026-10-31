// Campus layout: the hall/substation/cooling/plant placement math shared by the campus level
// (campus.js, the authoritative scale-site drawing) and the across level's campus miniature
// (across.js). Pulling this out of campus.js stops the two from drifting apart: a change to hall
// sizing or count here changes both drawings together. Units are meters; x runs east, z runs south
// (campus.js's own convention), origin at the substation/hall complex, same as campus.js always used.
//
// campusFootprint(model) returns the same geometry campus.js's build() used to compute inline from
// its `model` argument (quality/model passed to every scene's build()). campusBounds(F) adds the
// overall footprint box (every component: halls, substation, cooling plant, generator/battery/fuel
// yards) that the across level's miniature fits itself into.

// Yard equipment counts the campus level draws and its cards quote (research/hardware-audit-fixes-2026-10-30-hall.md).
// Fuel: UL 142's largest shop-built class is 35,001-50,000 US gal at a 144 in (3.66 m) maximum diameter (ul142-1968,
// Table II), so each tank holds 50,000 gal (189,270 L). Battery containers: a 20 ft box holds about 6.25 MWh today
// (pvmag-catl-tener; Sungrow's PowerTitan 3.0 holds 6.9 MWh, spw-sungrow-powertitan3).
export const FUEL_TANK_L = 189270, FUEL_TANKS_DRAWN_MAX = 8, BESS_BOX_MWH = 6.25, BESS_BOXES_DRAWN_MAX = 20;
export function yardCounts(L) {
  const fuelTanks = L.fuelML ? Math.ceil(L.fuelML * 1e6 / FUEL_TANK_L) : 0;
  const bessBoxes = Math.max(1, Math.ceil(L.bessMWh / BESS_BOX_MWH));
  return { fuelTanks, fuelTanksDrawn: Math.min(FUEL_TANKS_DRAWN_MAX, fuelTanks), bessBoxes, bessBoxesDrawn: Math.min(BESS_BOXES_DRAWN_MAX, bessBoxes),
    // main transformers: the card's count, up to the three the yard has room for
    transformersDrawn: Math.min(3, L.transformers) };
}

// Where the campus level stands its yard equipment (campus.js draws them, the across miniature copies them).
// Generators: four columns of five at 21 x 8 m in each of two blocks; each set's step-up pad-mount stands 9.6 m west of
// its centre. Fuel tanks: up to eight 50,000 gal tanks, four to a row, 7 m apart, rows 23 m apart; the manifold runs in
// the aisle between the second and third columns.
export const FUEL_MANIFOLD_X = 394;
export function gensetSlots(L) {
  const out = [];
  for (const bz of [-205, 20]) for (let c = 0; c < 4; c++) for (let r = 0; r < 5; r++) if (out.length < Math.min(40, L.gensets)) out.push([290 + c * 21, bz + r * 8]);
  return out;
}
export const fuelTankSlots = n => Array.from({ length: n }, (_, i) => [383.5 + (i % 4) * 7, -122 + Math.floor(i / 4) * 23]);

export function campusFootprint(model) {
  const L = model.layout, warm = model.cooling.id === 'warm';
  const batteryYard = model.backup === 'battery', closed = model.closedLoop;
  const nHalls = Math.min(2, model.halls), extra = Math.max(0, model.halls - 2);
  // Additional representative hall envelopes repeat east of the detailed utility plant.
  const perCol = Math.min(12, Math.max(2, Math.ceil(Math.sqrt(extra / 1.2)))), cols = Math.ceil(extra / perCol);
  const reach = extra ? 620 + cols * 320 : 0;
  const extentWest = -1100, extentEast = extra ? 750 + (cols - 1) * 320 + 132 : 440, span = extentEast - extentWest;
  const hallLen = nHalls === 1 ? Math.round(Math.max(70, Math.min(260, 260 * model.IT_MW / 45))) : 260;
  const hallX0 = -30, hallX1 = hallX0 + hallLen, hcx = (hallX0 + hallX1) / 2;
  const hallA = { z0: -215, z1: -125 }, hallB = { z0: 15, z1: 105 };
  const hallList = [hallA, hallB].slice(0, nHalls);
  const towerRows = closed ? [] : warm ? [-275] : [-275, -290];
  const plantX = Math.max(hallX0 + 45, Math.min(100, hcx + 20));
  return {
    warm, batteryYard, closed, nHalls, extra, perCol, cols, reach,
    extentWest, extentEast, span, hallLen, hallX0, hallX1, hcx, hallA, hallB, hallList,
    towerRows, plantX,
    // fixed-position plant: the substation yard (fence envelope), main transformer row, generator
    // and fuel-tank yards, battery yards. Positions as campus.js draws them.
    substation: { x0: -567, x1: -357, z0: -235, z1: -65 },
    gantryX: -548, mptX: -418,
    genset: L.gensets ? { x0: 278, x1: 290 + 3 * 21 + 7.5, blocks: [{ z0: -210, z1: -205 + 4 * 8 + 2.1 }, { z0: 15, z1: 20 + 4 * 8 + 2.1 }] } : null,
    fuel: L.gensets ? { x0: 384, x1: 417, z0: -129, z1: -75 } : null,
    bessYard: { x0: -340, x1: -290, z0: 48, z1: 103 },
    bigBattery: batteryYard ? { x0: 281, x1: 292 + 13 * 9, z0: -212, z1: -206 + 8 * 13 } : null,
    fiberA: [-150, 238], fiberB: [455, -300],
  };
}

// Every data hall's center and x-length (meters): the two detailed halls plus, on a campus with
// more than two, the representative envelope halls campus.js repeats east of the utility plant
// (its own addBlenderCampusExpansion / expansionMatrices). The campus level draws the detailed
// pair from this directly; the across level's miniature draws every cell the same way, just
// smaller, so a big campus's hall count and arrangement still show up at that scale.
export function campusHallCells(F) {
  const cells = F.hallList.map(h => ({ x: F.hcx, z: (h.z0 + h.z1) / 2, len: F.hallLen }));
  if (F.extra) {
    const z0 = -55 - (F.perCol - 1) * 120 / 2;
    for (let i = 0; i < F.extra; i++) cells.push({ x: 750 + Math.floor(i / F.perCol) * 320, z: z0 + (i % F.perCol) * 120, len: 260 });
  }
  return cells;
}

// Overall footprint box in meters, every drawn component included, for the across level's miniature
// to size and orient itself from.
export function campusBounds(F) {
  const cells = campusHallCells(F);
  const xs = [F.substation.x0, F.hallX0 - 28, ...cells.map(c => c.x + c.len / 2 + 14), ...cells.map(c => c.x - c.len / 2)];
  const zs = [F.substation.z0, F.substation.z1, ...cells.map(c => c.z - 45 - 20), ...cells.map(c => c.z + 45 + 20)];
  if (F.towerRows.length) { xs.push(9, 87); zs.push(Math.min(...F.towerRows) - 15, Math.max(...F.towerRows) + 15); }
  if (!F.warm) xs.push(F.plantX + 31); zs.push(-250);
  if (F.genset) { xs.push(F.genset.x1); F.genset.blocks.forEach(b => zs.push(b.z0, b.z1)); }
  if (F.fuel) xs.push(F.fuel.x1);
  xs.push(F.bessYard.x0, F.bessYard.x1); zs.push(F.bessYard.z0, F.bessYard.z1);
  if (F.bigBattery) { xs.push(F.bigBattery.x1); zs.push(F.bigBattery.z0, F.bigBattery.z1); }
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

// The campus's yards as plain footprints (meters), for the across level's miniature: the substation pad, main
// transformers and e-houses, the cooling tower cells or chiller plant, the generator and fuel yards, the battery
// fields. Same positions and counts campus.js places them at (its generator grid, fuel farm, BESS grids, tower
// cells), so the miniature's yards read where the campus level's do. `kind` picks the miniature's color.
export function campusYardItems(F, L) {
  const items = [], add = (kind, x, z, w, d, h) => items.push({ kind, x, z, w, d, h });
  const S = F.substation;
  add('pad', (S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2, S.x1 - S.x0, S.z1 - S.z0, 0.3);
  add('bus', -470, -150, 1.5, 150, 10);
  const Y = yardCounts(L);
  (Y.transformersDrawn >= 3 ? [-195, -150, -105] : [-150, -105]).forEach(z => add('xfmr', F.mptX, z, 8, 11, 8));
  [-178, -122].forEach(z => add('ehouse', -378, z, 8, 34, 4.2));
  if (F.towerRows.length) {
    add('pad', 100, -280, 205, 55, 0.3);
    F.towerRows.forEach(tz => { for (let i = 0; i < 6; i++) add('tower', 15 + i * 12, tz, 11, 11, 11); });
    add('tank', 125, -280, 26, 26, 12); add('tank', 158, -280, 26, 26, 12);
  }
  if (!F.warm) add('plant', F.plantX, -245, 60, 18, 11);
  if (L.gensets) {
    add('pad', 320, -187, 94, 50, 0.2); if (L.gensets > 20) add('pad', 320, 38, 94, 50, 0.2);
    for (const [x, z] of gensetSlots(L)) add('genset', x, z, 15, 4.2, 5.4);
    add('pad', 397, -103, 42, 68, 0.2);
    for (const [x, z] of fuelTankSlots(Y.fuelTanksDrawn)) add('fuel', x, z, 3.7, 18.3, 5);
  }
  add('pad', -305, 77, 80, 72, 0.2);
  let nb = 0;
  for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) if (nb++ < Y.bessBoxesDrawn) add('bess', -335 + c * 9, 55 + r * 14, 6.5, 3.2, 3);
  if (F.bigBattery) {
    add('pad', 350, -154, 145, 124, 0.2);
    for (let c = 0; c < 14; c++) for (let r = 0; r < 9; r++) add('bess', 292 + c * 9, -206 + r * 13, 6.5, 3.2, 3);
  }
  return items;
}
