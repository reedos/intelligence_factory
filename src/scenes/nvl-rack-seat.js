// How a closed GB200/GB300 compute tray and each generation's NVLink switch tray sit in the rack (meters, rack.js's frame), as plain
// numbers for rack.js, rack-optics.js, rack-mgmt-plan.js and tools/rack-trays.mjs. The trays themselves are the shared Blender kit's
// (tools/blender/gb-tray-kit.py): its numbers here are tray units (10 cm) from the tray's own origin. Rubin's compute trays:
// rubin-rack-seat.js.
import { RACK } from './nvl72-layout.js';
const FACE = RACK.D / 2 - 0.07;            // the rack's tray face
export const NVL_RACK_SEAT = Object.freeze({
  z: +(FACE - 0.383).toFixed(4),           // the tray's origin: the middle of its 766 mm
  boxZ: FACE - 0.0255,                     // where a closed tray's box stops, behind its face
  // The front mounting rails: behind the trays' end posts, whose brackets reach x 0.2242.
  railZ: RACK.D / 2 - 0.0725, railInner: 0.2268,
});
// A closed tray's box: narrower and lower than its slot, so the folded sides (tools/rack-trays.mjs) stand off their neighbors.
export const TRAY_BOX = Object.freeze({ halfWidth: 0.213, y0: 0.001, y1: 0.0408 });
// NVIDIA's switch-tray figures: GB200's and GB300's two switch chips stand side by side at the rear, Vera Rubin's four in two pairs.
//   z          a closed tray's origin; open: how far the opened tray's origin stands from the middle of its depth
//   out        the opened tray's origin: far enough that every switch stands ahead of the closed tray above it and its handles
//   faceZ      the front's plane, handleZ the bow handles' edge, rearZ the rear wall, jack the first of the four RJ45s, chips [x, z]: tray units
const GB = { z: NVL_RACK_SEAT.z, open: 0, out: 0.84, faceZ: 3.832, handleZ: 4.24, rearZ: -3.83, jack: [-1.905, 0.155], jackPitch: 0.205, lampX: -0.885, lampY: 0.3 };
const RUBIN = { ...GB, z: 0.0205, open: 0.0055, faceZ: 4.372, handleZ: 4.78, rearZ: -3.7, connectorZ: -3.74, couplerZ: -4.44 };
export const SWITCH_TRAY = Object.freeze({
  gb200: { ...GB, chips: [[-0.52, -2.71], [0.52, -2.71]] },
  gb300: { ...GB, chips: [[-0.53, -2.71], [0.53, -2.71]] },
  rubin: { ...RUBIN, chips: [[-0.94, -2.655], [0.89, -2.655], [-0.51, -1.91], [0.455, -1.91]] },
});
