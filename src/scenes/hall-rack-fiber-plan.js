// The fibers dressed on the hall's rack fronts, as plain numbers (no THREE, so node and the tests can read it): what
// leaves each tray of the rack level's own rack, and where the hall already stands things on a rack's front.
// tools/blender/export-hall-rack-fibers.mjs writes this record to tools/blender/references/hall-rack-fibers.json,
// tools/blender/build-hall-rack-fibers.py builds public/models/hall-racks*.glb from that file, and
// hall-rack-fibers.js places the result. hall-rack-fibers.test.ts keeps the three in step.
//
// What the rack level draws on a compute rack's front (rack-optics.js, rack-mgmt-plan.js), and so what the hall
// dresses:
//   - one single-mode lead from every OSFP cage of every compute tray (lid-labels.js modulePorts: one MPO-12 a module
//     on GB200, GB300 and Vera Rubin), in the yellow jacket (fiber-routing.js FIBER_JACKET): four a tray on GB200 and
//     GB300, eight on Vera Rubin, 18 trays, each to the cable manager at the nearer edge of the cabinet. No multimode
//     lead leaves a compute rack's front on any generation, so nothing here is aqua;
//   - no fiber on the NVLink switch trays (their links are the copper spine at the rear);
//   - one management cord from every compute and switch tray's BMC jack to a harness at the right-hand post, 27 a rack.
// The DGX H100 rack takes its fiber at the rear (rack-optics.js): nothing on its front.
//
// Meters, in the rack's own frame: x across (right as seen from the aisle), y up, z toward the aisle, the cabinet
// standing on the floor at the origin. hall.js places a rack with mtx(x, 0, z, f > 0 ? 0 : Math.PI).
import { LAYOUT, trayY, U, RACK } from './nvl72-layout.js';
import { NVL_FRONT } from './nvl-tray-layout.js';
import { jackOf } from './rack-mgmt-plan.js';
import { modulePorts } from './lid-labels.js';

/** Which file a generation's fibers come from. DGX H100 has none (fiber at the rear). */
export const FIBER_SET = Object.freeze({ gb200: 'nvl', gb300: 'nvl', rubin: 'rubin' });
/** The four variants a file holds, and the triangle budget the nearest racks' strands share (hall-rack-fibers.js). */
export const FIBER_VARIANTS = 'abcd', FIBER_TRIANGLES = 250000;
/** The most triangles a far rack's sides may have (the image itself is two): its manager's fingers and one band a tray and
 *  edge for the loops, without which a far row was a run of plain yellow stripes from along the aisle. */
export const FIBER_FAR_TRIANGLES = 360;
/** The strands' color: fiber-routing.js FIBER_JACKET, the hall's own jacket (that module needs the scene kit; the test compares the two). */
export const FIBER_JACKET_HEX = 0xd3b940;
/** The same two jackets as the aisle draws them: the shades the Unreal aisle's lamps give a yellow and a blue jacket
 *  (12/23/2026). Under this hall's cool lamps the site's own yellow read greenish at eye level (hue 52 on the picture,
 *  where the Unreal aisle's reads 43). hall-aisle-look.js brings hall.js's own risers and cords to them at eye level. */
export const AISLE_JACKET_HEX = 0xecba48, AISLE_CORD_HEX = 0x1a3e88;
/** The order hall.js stands its racks in (rackMx): rows, then groups, then racks, 192 in all. The generator draws one variant a rack in this order. */
export const FIBER_RACKS = 192;

// Vera Rubin's cages, in tray units (10 cm): tray-rubin.js RUBIN_FRONT.cageX and cageY. That module builds the tray
// and cannot be read without the scene kit, so the numbers are repeated here; the test compares them.
export const RUBIN_CAGES = Object.freeze({ x: [-1.66, -1.04, 1.04, 1.66], y: [0.16, 0.34] });
const TU = 0.1;

// Where the hall stands things on a rack's front, from the row's centerline plane (z = 0 here). `face` is the plane
// hall.js lays the front's image on (instanced(): the cabinet's front plus 32 mm on desktop, where the fibers are
// drawn); `reach` is how far the loops may stand (package F keeps the front flat, the fibers have 0.535 to about
// 0.68 m). `riser` is hall.js rackDrop(): the connector the rack's uplink leaves, its run to the rail and up it, the
// patch termination at its top; the riser stands at the world's +x edge of every rack, so on the right of a rack
// that faces +z and on the left of one that faces -z. The fibers keep clear of it on both sides, so one set of
// strands serves both.
export const RACK_FRONT = Object.freeze({
  cabinet: RACK.D / 2, face: RACK.D / 2 + 0.032, reach: 0.68, halfWidth: 0.29,
  riser: Object.freeze({ plugX: 0.20, y: 1.333375, railX: 0.255, out: RACK.D / 2 + 0.12, top: 2.34, topZ: RACK.D / 2 + 0.10, r: 0.006,
    patch: Object.freeze({ y: 2.327, w: 0.025, h: 0.035, d: 0.018 }) }),
  // the label plate site-signs.js hallIds() prints over the face, on a holder that stands it at `stand`, just behind the riser
  label: Object.freeze({ y0: 2.18, y1: 2.25, halfWidth: 0.23, stand: RACK.D / 2 + 0.082 }),
  // the face relief hall.js draws on desktop (build-hall-finish.py drawer()): a captive pull at each end of every power
  // and compute row, `pullZ` proud, and a rolled lip along each row's top
  relief: Object.freeze({ pullX: Object.freeze([0.202, 0.220]), pullHalf: (U - 0.018) / 2, pullZ: RACK.D / 2 + 0.0675, lipZ: RACK.D / 2 + 0.040 }),
  // GB200's six multimode risers (hall-breakout.js overhead(): one a rack on the last six racks of row 2), on the
  // riser's side: up from `y` at x + 0.232
  breakout: Object.freeze({ x: 0.232, plugX: 0.20, y: 1.333375 - 2 * 0.0445, z: RACK.D / 2 + 0.07, r: 0.0032 }),
});

// The dressing itself: one record the generator and the scene both read.
//   lead     a connector's stub from the cabinet's own front (so it reaches the face wherever package F lays it), its
//            pale boot from `bootZ`, then the strand; `reach` is the farthest any loop may stand from the centerline.
//            `loop`, by set: how thick a loop is drawn, on how many sides, through how many points, and how deep it sags.
//            A loop is drawn thicker than the strand it becomes in the ribbon (`strandR`), as the Unreal aisle's are: at a
//            true 3 mm the four leads of a GB300 tray were hairs from the aisle
//            Every loop leaves its boot straight on and falling (`fall`: the boot's slope), and is drawn again (`tries`) while
//            it folds back over the boot as the aisle sees it, or turns by more than `bend` degrees within its first points
//            (`probe`): both read as a strand cut off in the air beside a port with no boot. `patience` is how many tries
//            a hemmed-in lead's boot goes on getting steeper for
//   ribbon   each edge's flat bundle, in two sheets: the lower group of compute trays fills the back one, the upper group
//            the front one, each group across the whole width with its lowest tray outermost (a strand then reaches its
//            column across columns still empty in its own sheet). So the upper trays' loops hang across the bundle that
//            rises behind them, as the Unreal aisle's do. A tray's leads stand one behind another from `z`, two to a sheet
//   frame    the black cable manager at each edge: a body from the cabinet's front to just behind the ribbon, and
//            fingers every `pitch` (a shelf across the ribbon's front, out past the fin, with a short `wrap` down the
//            ribbon's inner side: from along the aisle each one parts the yellow with a black line); `fin` is the manager's outer side, a black
//            plate that stands past the ribbon toward the aisle, as the Unreal aisle's managers do. From along the
//            aisle it covers the ribbon's outer side, so each rack's yellow is parted from the next one's by black
//   strip    the passive patch strip each ribbon ends in, as the rack level ends its leads in one (rack-optics.js: a
//            green termination on a steel plate): a steel plate and the row of green APC shells, in the hall's own
//            shell green. It stands just under the rack's label plate: beside it, the managers stood 9 cm proud at both ends
//            of the plate and hid the label's first letters from along the aisle. Nor is it above the cabinet, where the
//            rack level has it:
//            `ceiling` is the line nothing here crosses, so that from the aisle (an eye at 1.68 m, 1.15 m from the
//            fronts) the data layer's parallelism bands on the rack tops (hall.js, y 2.325 to 2.355, to 0.5 m from the
//            centerline) are still seen over the dressing. hall.js draws one riser a rack, at one edge, past that
//            edge's strip; the loom from the other edge's strip is not drawn.
//   cord     the management cords (rack-mgmt-plan.js: one a compute or switch tray, 27 a rack, blue): from the tray's
//            cabled jack, drooping by `sag` and standing out by `bow` on the way (more under a switch tray, which has no
//            fiber boots to pass), level again from x `flat` over the tray's pull, to a harness of the rack level's own 27
//            cords, four columns by seven deep and laid close, so that it reads as a narrow bundle from along the aisle, between the right-hand pulls and that edge's cable
//            manager, up it to the brush strip over the management switches. The top tray takes the innermost column
//            and the back of it, as at the rack level, so no cord crosses another. The harness stays behind GB200's
//            multimode risers (x + 0.232, from 0.6018)
//   loom     the strands behind each rack's riser from its patch termination up into the duct's outlet, as the Unreal
//            aisle's bundles leave their racks: `y` its two ends and its widest height, `half` half its width there and
//            in the outlet's mouth (hall-aisle's DUCT_OUTLET: 40 mm wide). It stands behind the riser, so the riser and
//            the flow in it stay in front. One small mesh, one instanced draw
//   card     the far racks' image of the same fibers: its rectangle on the front, and the plane it stands on (`z`:
//            the front of the ribbons, behind the managers' bars). An image seen from along the aisle has no depth,
//            so each far rack also carries a few flat faces behind that plane (`<SET>_far` in the file, at most
//            FIBER_FAR_TRIANGLES): the two sides of each cable manager and its ribbon, and the management harness as
//            one blue block, which the image leaves out
export const FIBER_DRESS = Object.freeze({
  lead: Object.freeze({ start: RACK.D / 2 + 0.002, bootZ: RACK.D / 2 + 0.038, bootLength: 0.024, bootR: 0.0045, bootTipR: 0.0036, strandR: 0.0019, reach: 0.674, long: 0.22,
    fall: Object.freeze([0.14, 0.52]), bend: 38, probe: Object.freeze([0, 3, 6, 10]), patience: 160, tries: 1200,
    loop: Object.freeze({ nvl: Object.freeze({ r: 0.0029, sides: 4, points: 13, sag: Object.freeze([0.050, 0.128]) }), rubin: Object.freeze({ r: 0.0040, sides: 4, points: 9, sag: Object.freeze([0.046, 0.124]) }) }) }),
  ribbon: Object.freeze({ x0: 0.2805, x1: 0.2415, z: RACK.D / 2 + 0.077, zPitch: 0.0027, top: 2.1425 }),
  frame: Object.freeze({ x0: 0.2375, x1: 0.288, y0: 0.47, y1: 2.172, body: RACK.D / 2 + 0.073, fin: Object.freeze({ x: 0.2835, z: RACK.D / 2 + 0.124 }), bar: Object.freeze([RACK.D / 2 + 0.0895, RACK.D / 2 + 0.1435]), finger: 0.013, wrap: Object.freeze({ d: 0.003, h: 0.008 }), pitch: 3 * U }),
  strip: Object.freeze({ y: 2.150, plate: Object.freeze({ y0: 2.128, y1: 2.172, z0: RACK.D / 2 + 0.0728, z1: RACK.D / 2 + 0.0745 }),
    shells: Object.freeze({ x0: 0.2405, x1: 0.2815, h: 0.020, z0: RACK.D / 2 + 0.0743, z1: RACK.D / 2 + 0.090 }) }),
  cord: Object.freeze({ r: 0.0012, bootR: 0.0027, bootZ: RACK.D / 2 + 0.047, band: 0.004,
    sag: Object.freeze({ compute: Object.freeze([0.008, 0.015]), switch: Object.freeze([0.014, 0.026]) }), bow: Object.freeze([0.004, 0.012]), flat: 0.198,
    harness: Object.freeze({ x: 0.2245, xPitch: 0.0027, z: RACK.D / 2 + 0.0425, zPitch: 0.0021, columns: 4, deep: 7 }) }),
  loom: Object.freeze({ y: Object.freeze([2.343, 2.42, 2.64]), half: Object.freeze([0.0105, 0.0225, 0.0165]), z: Object.freeze([-0.0125, -0.0045]), strands: 12, r: 0.0027 }),
  // y at most `y - slope (z - z0)`: the sight line from the aisle's eye to the foot of the parallelism bands, less 5 mm
  ceiling: Object.freeze({ y: 2.320, z0: 0.5, slope: (2.325 - 1.68) / 1.15 }),
  card: Object.freeze({ x0: -0.296, x1: 0.296, y0: 0.40, y1: 0.40 + 0.592 * 624 / 192, z: RACK.D / 2 + 0.0895 }),
});
/** The patch strip's shells: hall.js `MPO-12/APC shell (green), single-mode` (the test compares the two). */
export const APC_SHELL_HEX = 0x3fae4a;
/** The management cords: hall.js `Management patch cord (blue)` (the test compares the two). */
export const MGMT_CORD_HEX = 0x2f6fb5;
/** The patch strip's plate: the kit's dark steel (MAT.darkSteel), as hall.js `Fiber patch termination`. */
export const STRIP_STEEL_HEX = 0x2c3036;

/** What leaves the front of one rack of this generation, bottom up: null for a generation with no fiber on its front. */
export function rackFiberPlan(accel) {
  if (!FIBER_SET[accel]) return null;
  const rubin = accel === 'rubin', F = NVL_FRONT[accel];
  const cages = rubin ? RUBIN_CAGES.x.flatMap(x => RUBIN_CAGES.y.map(y => ({ x: x * TU, yb: y * TU })))
    : F.cageX.map(x => ({ x: x * TU, yb: F.cageY * TU }));
  const rows = LAYOUT.map((kind, i) => ({ i, kind, y: trayY(i, accel) }));
  const leads = modulePorts(accel);
  const r6 = v => +v.toFixed(6);
  return {
    accel, set: FIBER_SET[accel], U, rows,
    // one yellow lead a cage: [row, x, y]
    ports: rows.filter(r => r.kind === 'compute').flatMap(r => cages.flatMap(c => Array.from({ length: leads }, () => ({ row: r.i, x: r6(c.x), y: r6(r.y - U / 2 + c.yb) })))),
    leadsPerTray: cages.length * leads,
    // one management cord a tray, to the jack rack-mgmt-plan.js cables
    jacks: rows.filter(r => r.kind === 'compute' || r.kind === 'switch').map(r => { const j = jackOf(r.i, accel); return { row: r.i, kind: r.kind, x: r6(j.x), y: r6(j.y) }; }),
    // where the cords leave the face again: the brush strip over the management switches (rack-mgmt-plan.js BRUSH_ROW)
    harnessTop: r6(trayY(37, accel)),
  };
}

/** The record the Blender generator reads: one plan a set (GB200 and GB300 share theirs), and the hall's own places. */
export function rackFiberReference() {
  return { unit: 1, front: RACK_FRONT, dress: FIBER_DRESS, variants: FIBER_VARIANTS, racks: FIBER_RACKS, jacket: AISLE_JACKET_HEX, shell: APC_SHELL_HEX, steel: STRIP_STEEL_HEX, cord: AISLE_CORD_HEX,
    sets: { nvl: rackFiberPlan('gb300'), rubin: rackFiberPlan('rubin') } };
}
