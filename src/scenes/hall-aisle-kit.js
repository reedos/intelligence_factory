// The cold aisles' hung kit and props (strip fittings, fiber duct, wire baskets, signs, coolant unit doors, a cart and
// a ladder), authored in Blender (tools/blender/build-hall-aisle.py -> public/models/hall-aisle.glb) and placed from
// hall-aisle-plan.js. hall.js calls addAisleKit() once, after the standing figures. Nothing here is a light, a flow, a
// hotspot or a power draw.
//
// Placeholder until the kit lands: the hall builds exactly as before.
export const preloadAisleKit = () => Promise.resolve();
export const hasAisleKit = () => false;
/** ctx: see the call in hall.js. `far` is drawn from every view; `near` only for a camera inside the hall (viewWatch). */
export function addAisleKit(_ctx) { /* nothing yet */ }
