// The data hall's cold aisles: one record of where the hung kit stands, so the strip lamp one module hangs is the lamp
// the floor is lit under, and a duct outlet meets the riser hall.js already draws. Meters.
//
// A place beside a row is an offset from the row's centerline toward its front (its cold aisle), the way HALL_PLAN in
// hall.js writes the busways and the pipes: z = rowZs[r] + facing[r] * offset. So a piece follows all six rows and both
// facings, and the DGX H100 hall's longer rows and deeper cabinets, without another constant.
//
// Carried from the Unreal build's aisle of 12/21/2026 (its Tools/if_build/ue_if_aisle.py and aisle_kit.py). The kit is
// representative set dressing: sizes are typical of the parts, not a survey of a built hall, and nothing here is a
// count that a card quotes.
export const AISLE_KIT = Object.freeze({
  // a cold aisle's centerline: the rows stand 3.6 m apart front to front, so 1.8 m from either row's centerline
  aisle: 1.8,
  // suspended linear LED fitting: an aluminium channel 72 mm square, the diffuser on its lower face (y is that face);
  // `lead` is how far the first fitting's center stands before the row's start, `pitch` the spacing of centers
  fitting: Object.freeze({ y: 3.52, length: 2.3, width: 0.072, pitch: 2.9, lead: 1.3, wireTop: 6.6 }),
  // wire basket for the copper bundles (management cords), one run over each row's side of its aisle; y is
  // the wire floor, `lead` how far the run starts before the row (its cords turn down there, to the first unit's roof)
  basket: Object.freeze({ off: 1.06, y: 3.12, width: 0.30, height: 0.105, piece: 3.0, lead: 0.2 }),
  // yellow fiber duct along the rack fronts; y is its underside. The rack's own fiber riser (hall.js rackDrop) stands
  // 0.70 + RDZ from the centerline, inside the duct's rack-side half, so the duct has an outlet at every riser.
  raceway: Object.freeze({ off: 0.73, y: 2.62, width: 0.24, height: 0.10, piece: 2.0 }),
  // hanging aisle sign: a blade across the aisle, read from either end; y is the face's center, `inset` how far in
  // from each end of the row a sign hangs. The west one hangs 5.95 m in, in the gap between the third and fourth
  // fittings. For a visitor at the mouth of the aisle (0.15 m outside the row's west end, eye at 1.68 m, 35 degree
  // lens, looking level down the aisle) a blade nearer than about 4.8 m is cut by the top of the frame: at 3.9 m in,
  // only its lowest third showed. At 6.1 m it is whole, and below the page's title and buttons.
  sign: Object.freeze({ y: 2.86, width: 0.92, height: 0.30, thick: 0.022, inset: [5.95, 4.0] }),
});

/** The four cold aisles as { z, rows, side, n }: rows are indexes into rowZs, n is the aisle's number from the back wall. */
export function coldAisles(rowZs, facing) {
  const byZ = new Map();
  rowZs.forEach((z, r) => {
    const key = +(z + facing[r] * AISLE_KIT.aisle).toFixed(3);
    if (!byZ.has(key)) byZ.set(key, { z: key, rows: [] });
    byZ.get(key).rows.push(r);
  });
  return [...byZ.values()].sort((a, b) => a.z - b.z).map((a, i) => ({ ...a, n: i + 1, walked: a.rows.length === 2 }));
}

/** A row's place at `offset` toward its front. */
export const frontZ = (rowZs, facing, r, offset) => rowZs[r] + facing[r] * offset;

/** Centers of the strip fittings over one aisle, west to east. Alternate fittings carry the pool of light on the floor
 *  (`pool`), the others only glow: the Unreal aisle dims every second one, which is what breaks the floor into pools. */
export function fittingXs(rowX0, rowX1) {
  const { pitch, lead, length } = AISLE_KIT.fitting, out = [];
  // the last one ends over the row itself: one that reached past it, if only over the leaf rack, read from above as a
  // lamp hung alone in front of the fan wall
  for (let k = 0, x = rowX0 - lead; x + length / 2 < rowX1; k++, x = rowX0 - lead + pitch * k) out.push({ x, k, pool: k % 2 === 0 });
  return out;
}

/** The two signs of an aisle, by x. */
export const signXs = (rowX0, rowX1) => [rowX0 + AISLE_KIT.sign.inset[0], rowX1 - AISLE_KIT.sign.inset[1]];

/** Where a rack's fiber riser stands (hall.js rackDrop): `k` is a rackMx entry { x, z, f }. The DGX H100 racks take
 *  their fiber at the rear, through the roof, so they have no riser on the cold aisle's side. */
export function riserOf(k, RDZ, h100 = false) {
  const fs = h100 ? -k.f : k.f;
  return { x: k.x + 0.255, z: k.z + fs * ((h100 ? 0.55 : 0.70) + RDZ), rear: h100 };
}

// Wording of the aisle signs. The website numbers its rows 1 to 6 from the back wall (site-signs.js: 'ROW 3 · R08'),
// so the signs do too. Representative designations, as every label in the hall is (src/evidence.js).
export const signText = aisle => ({ number: String(aisle.n).padStart(2, '0'), title: 'COLD AISLE',
  rows: aisle.rows.length === 2 ? `ROWS ${aisle.rows[0] + 1} | ${aisle.rows[1] + 1}` : `ROW ${aisle.rows[0] + 1}` });
