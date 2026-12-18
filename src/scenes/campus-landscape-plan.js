// Pure, representative planting plan for the campus. No renderer or browser dependencies.
// Metres, X/Z plan (x east, z south), as campus-road-plan.js. Until 12/18/2026 the planted areas were four raised
// rectangular slabs in paving frames, with trees in two rows along their long edges and half balls for berms; here
// they are lawns with a soft, uneven outline and a slight crown, low mounds that run out to nothing, and trees in
// loose groups. The shapes are the Blender-authored BED_n and MOUND_n modules (tools/blender/build-site-construction.py);
// GROUND_SHAPES repeats that file's numbers so this plan can say how high the ground stands at any point.
// Illustrative landscape only: no buildings, equipment or utility connections.
const TAU = Math.PI * 2;
export const GROUND_SHAPES = {
  BED: { n: 96, rings: [.25, .5, .7, .85, .94, 1], power: 2.6, wave: [[3, .07], [5, .045], [7, .03]],
    phases: [[.4, 1.9, 3.1], [2.3, .2, 4.4], [4.6, 3.3, .9]], height: r => 1 - r * r },
  MOUND: { n: 72, rings: Array.from({ length: 12 }, (_, i) => (i + 1) / 12), power: 2, wave: [[2, .06], [3, .08], [5, .04]],
    phases: [[1.1, 2.6, .3], [3.7, .8, 5.2]], height: r => Math.cos(r * Math.PI / 2) ** 2 },
};
const SKIRT = -.35;   // the modules carry a skirt below the rim, so no edge floats over the ground
const rims = new Map();
// A shape's outline: a superellipse times a few slow waves, scaled to fill the square from -1 to 1 (not re-centered).
function rim(kind, shape) {
  const key = `${kind}${shape}`; if (rims.has(key)) return rims.get(key);
  const G = GROUND_SHAPES[kind], phase = G.phases[shape], e = 2 / G.power;
  const raw = a => {
    const c = Math.cos(a), s = Math.sin(a), w = 1 + G.wave.reduce((sum, [m, amp], i) => sum + amp * Math.sin(m * a + phase[i]), 0);
    return [Math.sign(c) * Math.abs(c) ** e * w, Math.sign(s) * Math.abs(s) ** e * w, w];
  };
  const pts = Array.from({ length: G.n }, (_, k) => raw(k / G.n * TAU));
  const mx = Math.max(...pts.map(p => Math.abs(p[0]))), mz = Math.max(...pts.map(p => Math.abs(p[1])));
  const out = { G, raw, mx, mz, points: pts.map(p => [p[0] / mx, p[1] / mz]) };
  rims.set(key, out); return out;
}
export const groundOutline = (kind, shape) => rim(kind, shape).points;
// How far out a point of the unit footprint lies, 0 at the middle and 1 on the outline.
export function groundRadius(kind, shape, lx, lz) {
  const R = rim(kind, shape), x = lx * R.mx, z = lz * R.mz, rho = Math.hypot(x, z); if (rho < 1e-9) return 0;
  const half = R.G.power / 2, a = Math.atan2(Math.sign(z) * Math.abs(z / rho) ** half, Math.sign(x) * Math.abs(x / rho) ** half), p = R.raw(a);
  return rho / Math.hypot(p[0], p[1]);
}
// The module's own vertices and faces (unit footprint, unit height), for a native stand-in when the Blender library
// is not loaded and for the test that holds the two together.
export function groundMesh(kind, shape) {
  const R = rim(kind, shape), G = R.G, n = G.n, v = [[0, G.height(0), 0]], f = [];
  for (const r of G.rings) for (const [x, z] of R.points) v.push([x * r, G.height(r), z * r]);
  for (const [x, z] of R.points) v.push([x, SKIRT, z]);
  for (let k = 0; k < n; k++) f.push([0, 1 + (k + 1) % n, 1 + k]);
  for (let j = 0; j < G.rings.length; j++) for (let k = 0; k < n; k++) { const a = 1 + j * n + k, b = 1 + j * n + (k + 1) % n; f.push([a, b, b + n], [a, b + n, a + n]); }
  return { vertices: v, faces: f };
}
const local = (p, x, z) => {
  const dx = x - p.x, dz = z - p.z, c = Math.cos(p.ry), s = Math.sin(p.ry);
  return [(dx * c - dz * s) / (p.w / 2), (dx * s + dz * c) / (p.d / 2)];
};
// A placed bed's or mound's top at (x, z), or -Infinity outside its outline.
export function groundTop(p, x, z) {
  const [lx, lz] = local(p, x, z); if (Math.abs(lx) > 1.001 || Math.abs(lz) > 1.001) return -Infinity;
  const r = groundRadius(p.kind, p.shape, lx, lz);
  return r > 1 ? -Infinity : p.y + p.h * GROUND_SHAPES[p.kind].height(r);
}
// A placed piece's outline in the plan, as [x, z] points.
export function groundFootprint(p) {
  const c = Math.cos(p.ry), s = Math.sin(p.ry);
  return groundOutline(p.kind, p.shape).map(([lx, lz]) => { const u = lx * p.w / 2, v = lz * p.d / 2; return [p.x + u * c + v * s, p.z - u * s + v * c]; });
}

// S: the compound's southward growth (campus-layout.js F.S), as the road plan takes it.
export function campusLandscapePlan({ S = z => z } = {}) {
  // The plots the planting keeps to: unused pedestrian ground, short of roads, fiber entrances, battery pads, generator
  // yards and hall service faces (the four rectangles the old slabs filled).
  const plots = [
    { id: 'front', x: 10, z: S(216), w: 138, d: 16 },
    { id: 'east', x: 157, z: S(183), w: 115, d: 66 },
    { id: 'arrival', x: -175, z: 72, w: 55, d: 105 },
    { id: 'west', x: -480, z: 130, w: 160, d: 170 },
  ];
  const bed = (plot, x, z, w, d, ry, shape, h) => ({ kind: 'BED', plot, x, z, w, d, ry, shape, h, y: 0 });
  const beds = [
    // a planting strip between the car park and the footpath, in three lengths with a way through between them
    bed('front', -36, S(216), 43, 15.4, 0, 0, .45), bed('front', 10, S(216), 43, 15.4, 0, 1, .45), bed('front', 56, S(216), 43, 15.4, 0, 2, .45),
    bed('east', 136, S(183), 72, 63, 0, 1, .6), bed('east', 195.5, S(181), 36, 56, 0, 0, .5),
    bed('arrival', -175, 72, 53.5, 103, 0, 2, .55),
    bed('west', -513, 97, 84, 94, .14, 0, .7), bed('west', -436, 128, 54, 116, -.1, 1, .6), bed('west', -507, 184, 92, 54, .08, 2, .55),
  ];
  const under = (x, z) => Math.max(0, ...beds.map(b => groundTop(b, x, z)));
  // low mounds for foreground depth, below sightlines into the yards; each stands in a lawn, its rim just under the
  // lawn's surface all the way round, so it rises out of the grass with no edge
  const mound = (x, z, w, d, ry, shape, h) => {
    const m = { kind: 'MOUND', x, z, w, d, ry, shape, h, y: 0 };
    m.y = Math.min(...groundFootprint(m).map(([px, pz]) => under(px, pz))) - .05; return m;
  };
  const mounds = [mound(132, S(185), 62, 34, .3, 0, 1.9), mound(-176, 64, 30, 56, -.12, 1, 1.6), mound(-520, 92, 52, 40, .5, 1, 1.4)];
  const surface = (x, z) => Math.max(0, ...beds.map(b => groundTop(b, x, z)), ...mounds.map(m => groundTop(m, x, z)));
  // Trees in loose groups: [x, z, count, spread east-west, spread north-south]
  const groups = [
    [-36, S(216), 4, 17, 2.6], [10, S(216), 4, 17, 2.6], [56, S(216), 4, 17, 2.6],
    [112, S(170), 5, 9, 9], [158, S(203), 5, 10, 6], [152, S(160), 3, 8, 5], [195, S(168), 4, 8, 9], [197, S(197), 3, 7, 6],
    [-172, 34, 4, 9, 8], [-180, 108, 5, 9, 9],
    [-538, 70, 5, 10, 10], [-490, 128, 5, 9, 8], [-537, 126, 3, 6, 7], [-436, 90, 5, 10, 12], [-434, 160, 5, 10, 13], [-530, 186, 4, 9, 9], [-482, 182, 4, 9, 9],
  ];
  let seed = 4721; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const trees = [];
  const inBed = (x, z) => beds.some(b => { const [lx, lz] = local(b, x, z); return Math.abs(lx) <= 1 && Math.abs(lz) <= 1 && groundRadius('BED', b.shape, lx, lz) < .84; });
  const onMound = (x, z) => mounds.some(m => { const [lx, lz] = local(m, x, z); return Math.abs(lx) <= 1 && Math.abs(lz) <= 1 && groundRadius('MOUND', m.shape, lx, lz) < .8; });
  for (const [gx, gz, count, sx, sz] of groups) for (let i = 0, tries = 0; i < count && tries < 400; tries++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()), x = gx + Math.cos(a) * r * sx, z = gz + Math.sin(a) * r * sz;
    if (!inBed(x, z) || onMound(x, z) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 5.5)) continue;
    trees.push({ x, y: surface(x, z) - .06, z, ry: rnd() * TAU, s: .55 + rnd() * .25 }); i++;
  }
  return { representative: true, plots, beds, mounds, trees, surface };
}
