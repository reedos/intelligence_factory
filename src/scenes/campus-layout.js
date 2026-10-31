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
//
// The compound grows with its buildings (10/31/2026, option C: research/hardware-audit-fixes-2026-10-30-hall.md). The
// layout was drawn around two 260 × 90 m halls; the detailed halls are now the model's building kind (engine.ts
// BUILDINGS: ≈340 × 130 m single-story to 1 GW, ≈500 × 140 m two-story above), with an A and a B row of unit
// substations along their two long faces. Hall A keeps its south face (z -125) and hall B its north face (z 15), so the
// spine road, the feeders, the duct bank and the pipe bridge between them stay put; the cooling plant, the towers and
// everything north of hall A move north by F.N, everything south of hall B by F.S, and the generator, fuel and
// battery yards, the east roads and the expansion grid east by F.E. The substation and the battery yard to the west
// do not move.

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
// the aisle between the second and third columns. `dx` is the compound's eastward growth (F.dx).
export const FUEL_MANIFOLD_X = 394;
export function gensetSlots(L, dx = 0) {
  const out = [];
  for (const bz of [-205, 20]) for (let c = 0; c < 4; c++) for (let r = 0; r < 5; r++) if (out.length < Math.min(40, L.gensets)) out.push([290 + dx + c * 21, bz + r * 8]);
  return out;
}
export const fuelTankSlots = (n, dx = 0) => Array.from({ length: n }, (_, i) => [383.5 + dx + (i % 4) * 7, -122 + Math.floor(i / 4) * 23]);

// Unit substations along a detailed building (10/31/2026, audit row C10): the model counts them 2N (engine.ts), so each
// building takes its share, half on each long face: the A row on the face toward the spine road, the B row on the far
// face. A row holds units 6-11 m apart (a 4 m pad and its clearance), from 8 m in from each end; up to three rows deep,
// 7 m apart, before the drawing stops short of the count.
export const USUB_PITCH_MIN = 6, USUB_PITCH_MAX = 11, USUB_ROWS_MAX = 3, USUB_ROW_STEP = 7;
export function unitSubPlan(model, hallLen) {
  const perHall = Math.ceil(model.layout.unitSubs / Math.max(1, model.halls)), perFace = Math.ceil(perHall / 2);
  const maxRow = Math.floor((hallLen - 16) / USUB_PITCH_MIN) + 1;
  const rows = Math.max(1, Math.min(USUB_ROWS_MAX, Math.ceil(perFace / maxRow)));
  const drawn = Math.min(perFace, rows * maxRow), perRow = Math.ceil(drawn / rows);
  const pitch = Math.min(USUB_PITCH_MAX, (hallLen - 16) / Math.max(1, perRow - 1));
  // the feeder runs 1 m beyond the outermost row's pads, 13 m off the wall for one row
  return { perHall, perFace, drawnPerFace: drawn, rows, perRow, pitch, band: 13 + (rows - 1) * USUB_ROW_STEP };
}

export function campusFootprint(model) {
  const L = model.layout, warm = model.cooling.id === 'warm', B = L.building;
  const batteryYard = model.backup === 'battery', closed = model.closedLoop;
  const nHalls = Math.min(2, model.halls), extra = Math.max(0, model.halls - 2), lone = model.halls === 1;
  // A lone hall below the building's full load is built shorter, its length in proportion to the load (at least 70 m);
  // it keeps the 10 MW hall's 90 m depth until it is as long as it is deep.
  const hallLen = lone ? Math.round(Math.max(70, Math.min(B.len, B.len * model.IT_MW / B.itMW))) : B.len;
  const hallDepth = lone ? Math.max(90, Math.min(B.depth, hallLen)) : B.depth;
  const hallH = B.height, stories = B.stories;
  const hallX0 = -30, hallX1 = hallX0 + hallLen, hcx = (hallX0 + hallX1) / 2;
  const hallA = { z0: -125 - hallDepth, z1: -125 }, hallB = { z0: 15, z1: 15 + hallDepth };
  const hallList = [hallA, hallB].slice(0, nHalls);
  const usub = unitSubPlan(model, hallLen);
  // the compound's growth: north of hall A, south of hall B (only with two detailed halls) and east of the halls
  const dzN = (95 - hallDepth) - usub.band, dzS = nHalls > 1 ? hallDepth + usub.band - 95 : 0, dx = Math.max(0, hallX1 - 230);
  const N = z => z + dzN, S = z => z + dzS, E = x => x + dx;
  // the expansion grid: a cell per building, 60 m between ends and 30 m between faces, avenues and cross streets between
  const xPitch = B.len + 60, zPitch = B.depth + 30;
  const perCol = Math.min(12, Math.max(2, Math.ceil(Math.sqrt(extra / 1.2)))), cols = Math.ceil(extra / perCol);
  const avenue0 = E(590), col0 = avenue0 + xPitch / 2;
  const ez0 = -55 - (perCol - 1) * zPitch / 2, zNorth = ez0 - zPitch / 2, zSouth = ez0 + (perCol - 1) * zPitch + zPitch / 2;
  const expansion = { xPitch, zPitch, avenue0, col0, z0: ez0, zNorth, zSouth, len: B.len, depth: B.depth, height: B.height, stories: B.stories, avenueEast: avenue0 + cols * xPitch };
  const reach = extra ? avenue0 + 30 + cols * xPitch : 0;
  const extentWest = -1100, extentEast = extra ? col0 + (cols - 1) * xPitch + B.len / 2 + 2 : E(440), span = extentEast - extentWest;
  const towerRows = closed ? [] : warm ? [N(-275)] : [N(-275), N(-290)];
  // The cooling plant beside the detailed halls is drawn for their share of the campus's units, up to what fits along
  // hall A: tower cells per row from x 15, 12 m apart, then the two tanks and the makeup-water plant; the chiller shed
  // grows from 60 m with its chillers.
  const share = nHalls / Math.max(1, model.halls);
  const towerCells = towerRows.length ? Math.max(3, Math.min(Math.floor((hallX1 - 125) / 12) + 1, Math.ceil(L.towers * share / towerRows.length))) : 0;
  const tankX = [15 + towerCells * 12 + 38, 15 + towerCells * 12 + 71], makeupX = 15 + towerCells * 12 + 103;
  const plantX = Math.max(hallX0 + 45, Math.min(100, hcx + 20));
  const plantLen = warm ? 0 : Math.max(60, Math.min(140, Math.round(L.chillers * share * 2.5 / 10) * 10));
  return {
    warm, batteryYard, closed, nHalls, extra, perCol, cols, reach, lone,
    extentWest, extentEast, span, hallLen, hallDepth, hallH, stories, building: B, hallX0, hallX1, hcx, hallA, hallB, hallList,
    usub, dzN, dzS, dx, N, S, E, expansion,
    towerRows, towerCells, tankX, makeupX, plantX, plantLen,
    // fixed-position plant: the substation yard (fence envelope), main transformer row, generator
    // and fuel-tank yards, battery yards. Positions as campus.js draws them.
    substation: { x0: -567, x1: -357, z0: -235, z1: -65 },
    gantryX: -548, mptX: -418,
    genset: L.gensets ? { x0: E(278), x1: E(290 + 3 * 21 + 7.5), blocks: [{ z0: -210, z1: -205 + 4 * 8 + 2.1 }, { z0: 15, z1: 20 + 4 * 8 + 2.1 }] } : null,
    fuel: L.gensets ? { x0: E(384), x1: E(417), z0: -129, z1: -75 } : null,
    bessYard: { x0: -340, x1: -290, z0: 48, z1: 103 },
    bigBattery: batteryYard ? { x0: E(281), x1: E(292 + 13 * 9), z0: -212, z1: -206 + 8 * 13 } : null,
    fiberA: [-150, S(238)], fiberB: [E(455), N(-300)],
    // the fenced compound
    fence: { x0: -610, x1: E(470), z0: N(-330), z1: S(250) },
  };
}

// Every data hall's center, length, depth and height (meters): the two detailed halls plus, on a campus with more than
// two, the representative envelope buildings campus.js repeats east of the utility plant (its addBlenderCampusExpansion /
// expansionMatrices). The campus level draws the detailed pair from this directly; the across level's miniature draws
// every cell the same way, just smaller, so a big campus's building count and arrangement still show up at that scale.
export function campusHallCells(F) {
  const X = F.expansion;
  const cells = F.hallList.map(h => ({ x: F.hcx, z: (h.z0 + h.z1) / 2, len: F.hallLen, depth: F.hallDepth, height: F.hallH }));
  for (let i = 0; i < F.extra; i++) cells.push({ x: X.col0 + Math.floor(i / F.perCol) * X.xPitch, z: X.z0 + (i % F.perCol) * X.zPitch, len: X.len, depth: X.depth, height: X.height });
  return cells;
}

// Overall footprint box in meters, every drawn component included, for the across level's miniature
// to size and orient itself from.
export function campusBounds(F) {
  const cells = campusHallCells(F);
  const xs = [F.substation.x0, F.hallX0 - 28, ...cells.map(c => c.x + c.len / 2 + 14), ...cells.map(c => c.x - c.len / 2)];
  const zs = [F.substation.z0, F.substation.z1, ...cells.map(c => c.z - c.depth / 2 - 20), ...cells.map(c => c.z + c.depth / 2 + 20)];
  if (F.towerRows.length) { xs.push(9, F.makeupX + 9); zs.push(Math.min(...F.towerRows) - 15, Math.max(...F.towerRows) + 15); }
  if (!F.warm) xs.push(F.plantX + F.plantLen / 2 + 1); zs.push(F.N(-250));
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
  const S = F.substation, N = F.N, E = F.E;
  add('pad', (S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2, S.x1 - S.x0, S.z1 - S.z0, 0.3);
  add('bus', -470, -150, 1.5, 150, 10);
  const Y = yardCounts(L);
  (Y.transformersDrawn >= 3 ? [-195, -150, -105] : [-150, -105]).forEach(z => add('xfmr', F.mptX, z, 8, 11, 8));
  [-178, -122].forEach(z => add('ehouse', -378, z, 8, 34, 4.2));
  if (F.towerRows.length) {
    const x0 = -2.5, x1 = F.makeupX + 12.5;
    add('pad', (x0 + x1) / 2, N(-280), x1 - x0, 55, 0.3);
    F.towerRows.forEach(tz => { for (let i = 0; i < F.towerCells; i++) add('tower', 15 + i * 12, tz, 11, 11, 11); });
    F.tankX.forEach(x => add('tank', x, N(-280), 26, 26, 12));
  }
  if (!F.warm) add('plant', F.plantX, N(-245), F.plantLen, 18, 11);
  if (L.gensets) {
    add('pad', E(320), -187, 94, 50, 0.2); if (L.gensets > 20) add('pad', E(320), 38, 94, 50, 0.2);
    for (const [x, z] of gensetSlots(L, F.dx)) add('genset', x, z, 15, 4.2, 5.4);
    add('pad', E(397), -103, 42, 68, 0.2);
    for (const [x, z] of fuelTankSlots(Y.fuelTanksDrawn, F.dx)) add('fuel', x, z, 3.7, 18.3, 5);
  }
  add('pad', -305, 77, 80, 72, 0.2);
  let nb = 0;
  for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) if (nb++ < Y.bessBoxesDrawn) add('bess', -335 + c * 9, 55 + r * 14, 6.5, 3.2, 3);
  if (F.bigBattery) {
    add('pad', E(350), -154, 145, 124, 0.2);
    for (let c = 0; c < 14; c++) for (let r = 0; r < 9; r++) add('bess', E(292) + c * 9, -206 + r * 13, 6.5, 3.2, 3);
  }
  return items;
}
