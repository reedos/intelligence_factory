// How a Vera Rubin compute tray sits in the rack (meters, rack.js's frame), as plain numbers for rack.js, rack-optics.js
// and tools/rubin-rack-fronts.mjs. The tray's origin is the middle of its 0.9 m envelope, whose front plane is the rack's
// tray face (rack.js: ZF - 0.07).
import { RACK } from './nvl72-layout.js';
export const RUBIN_RACK_SEAT = Object.freeze({
  z: RACK.D / 2 - 0.07 - 0.45,          // the tray's origin
  boxZ: RACK.D / 2 - 0.07 - 0.0255,     // where a closed tray's box stops, behind its face
  // The front mounting rails: behind the tray's end posts (their backs stand at tray z 4.345) and outboard of the posts'
  // brackets, which reach x 0.2262. The other generations' rails stand at ZF - 0.06.
  railZ: RACK.D / 2 - 0.092, railInner: 0.2268,
});
