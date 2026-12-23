// How much of the campus's soft focus a camera gets: all of it from the air, none near the ground.
//
// The stage's depth of field keeps the blur the same share of the frame at every scale (the aperture is 1/focus,
// stage.js focusDof). From the opening view that is a pixel or two of softness on the far land and the near trees.
// Standing on the campus it is the look of a photograph of a scale model: with the camera 7 m from what it looks at,
// everything past 15 m takes the full blur, so a generator yard 40 m off loses its louvers and door lines. A real lens
// focused that close does blur what lies behind, but one focused 300 m away blurs next to nothing, and a visitor
// reads the difference as size. So the blur is scaled by where the camera is:
//   by how far it is from what it orbits: none within NEAR, all of it from FAR;
//   by how high it stands: none below LOW, all of it from HIGH. A camera can sit 30 m up and look at a point 700 m
//   off across the site; without this the trees 90 m in front of it would take three quarters of the blur.
// The smaller of the two counts. Each fades as a smoothstep, so the blur comes in with no visible start, and below
// CUTOFF (a tenth of a pixel of blur at 1080p) the strength is 0: the stage switches the pass off, because it costs a
// second draw of the whole scene for its depth.
export const SOFT_FOCUS = { near: 150, far: 600, low: 25, high: 100, cutoff: 0.04 };
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// distance: camera to orbit target, meters. height: camera above the ground, meters. Returns 0..1; exactly 1 at and
// beyond both far marks, so the opening view (1,061 m out, 274 m up) draws as it always has.
export function softFocusStrength(distance, height, { near, far, low, high, cutoff } = SOFT_FOCUS) {
  const k = Math.min(smooth(distance, near, far), smooth(height, low, high));
  return k < cutoff ? 0 : k;
}

// The other side of the same line: how much of the campus's lamp light (campus-lamplight.js) and of the long pools
// under its lit strips a camera gets. All of it near the ground, none from the air, and none where the soft focus has
// any strength: nothing at or above LOW of camera height or at or beyond NEAR of orbit distance, so the opening view
// is drawn exactly as it was. Each fades as the soft focus does, the other way round, over the stretch below its mark.
// The 34.5 kV routes run 0.9 m over the ground, each in a dim tube 0.7 to 0.8 m thick, and every part that draws power
// lies in a halo on the paving. Both are drawn to be read from the air. At standing height the tube filled the picture
// from pad to pad, an orange sheet laid over the equipment, and the halo dyed the whole apron. So on a desktop both thin
// out as the camera comes down: as designed from `height[1]` up, `trail` and `glow` of themselves below `height[0]`. The
// route's own line, its dashes and its pulses are not touched. By height alone, wherever the camera looks.
export const LOW_ROUTES = { height: [10, SOFT_FOCUS.low], trail: 0.1, glow: 0.35 };
export function lowRoutes(height, { height: h, trail, glow } = LOW_ROUTES) {
  const k = smooth(height, h[0], h[1]);
  return { trail: trail + (1 - trail) * k, glow: glow + (1 - glow) * k };
}
export const NEAR_GROUND = { height: [12, SOFT_FOCUS.low], distance: [90, SOFT_FOCUS.near] };
export function nearGroundStrength(distance, height, { height: h, distance: d } = NEAR_GROUND) {
  return (1 - smooth(height, h[0], h[1])) * (1 - smooth(distance, d[0], d[1]));
}
