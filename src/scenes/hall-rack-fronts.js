// The hall's rack fronts, baked from the rack level's own model so the hall's cabinets read as the hardware the next
// level opens. hall.js asks for the front's maps where it instances the cabinets.
//
// Placeholder until the baked fronts land: the hall builds exactly as before (the painted 256 x 512 face of
// hall-rack-face.js).
export const preloadRackFronts = _options => Promise.resolve();
/** The baked front's maps for this accelerator ({ map, normalMap, emissiveMap, ... }), or null to keep the painted face. */
export const rackFrontMaps = (_accelId, _quality) => null;
