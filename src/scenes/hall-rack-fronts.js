// The compute racks' fronts in the data hall, baked from the rack level's own cabinet (scene 3) by
// tools/bake-hall-rack-fronts.mjs: the trays, shelves and switches a visitor finds one level down, seen straight on,
// with the pulled tray seated. One set of pictures per generation in public/textures/hall/:
//   rack-front-<gen>-color.webp    base color with soft baked shading (ambient occlusion from the cabinet's own depth)
//   rack-front-<gen>-normal.webp   the front's relief as a normal map (bezels, handles, grilles, cages)
//   rack-front-<gen>-glow.png      the status LEDs, lit steady (hall.js lays a few blinking ones over them); PNG, since
//                                  lossy WebP halves the color resolution and washed the few-texel LEDs pale
//   rack-front-<gen>-orm.webp      roughness in G, metalness in B (three reads those channels), half size
//   rack-front-<gen>-color-m.webp, -glow-m.png   the phones' pair, half size
// No labels, flows or patch fibers are in them, and no vendor's name or mark: the bake hides every printed mesh.
// The desktop pictures of GB200, GB300 and Vera Rubin also leave out the blue management leads past the brush strip:
// hall-rack-fibers.js draws those cords itself, in front of the face (12/23/2026). The phones' pair keeps them.
// The bake also writes hall-rack-front-leds.js: where each glow map has a lit green LED a blinking one may sit on.
//
// hall.js spreads rackFrontMaps() over its face material. Until the pictures are in (a unit test, the native build, a
// failed download) it returns null and the hall keeps the painted face (hall-rack-face.js); preloadRackFronts() is
// awaited before the hall is built, so a visitor never sees one swap for the other.
import * as THREE from 'three';
import { TEX } from '../app/render-quality.js';
import { RACK_FRONT_LEDS } from './hall-rack-front-leds.js';

/** Bump after every rebake, so a browser holding the old pictures fetches the new ones. */
export const RACK_FRONT_VERSION = 'f5';
export const RACK_FRONT_GENERATIONS = ['gb200', 'gb300', 'rubin', 'h100'];
// [material slot, file ending, is it a color picture]
export const RACK_FRONT_SETS = {
  desktop: [['map', 'color.webp', true], ['normalMap', 'normal.webp', false], ['emissiveMap', 'glow.png', true], ['roughnessMap', 'orm.webp', false]],
  phone: [['map', 'color-m.webp', true], ['emissiveMap', 'glow-m.png', true]],
};
/** How bright the glow map's LEDs burn. A full LED texel then just clears the bloom threshold (1.25) up close and
 *  stays a point of color from the aisle; higher drew streaks down the row in the Unreal trial of this aisle. */
export const RACK_FRONT_GLOW = 1.7;
const RACK_FRONT_METAL = 0.55, RUBIN_FRONT_METAL = 0.25;   // Vera Rubin's trays are bare champagne metal from edge to edge: at 0.55 they went as dark as the ceiling

const cache = new Map();   // "<gen>:<desktop|phone>" -> { textures: { slot: Texture }, ready: Promise<boolean>, ok: boolean }
// a unit test stubs document with a 2D canvas only, and Node has no Image: neither can decode a picture
const canLoad = () => typeof document !== 'undefined' && typeof document.createElementNS === 'function' && typeof Image !== 'undefined';
const url = (gen, ending) => `${import.meta.env?.BASE_URL || '/'}textures/hall/rack-front-${gen}-${ending}?v=${RACK_FRONT_VERSION}`;

/** How much of the brightest of its four texels each smaller level of the glow map keeps (0: a plain average), by the
 *  level's width in texels. The large levels, which the aisle views read, keep 0.8: an LED stays a point there and
 *  shows no haze. The small ones keep less at each step: at 0.8 all the way down, every tray's LEDs ran together from
 *  the opening view and the fronts turned into green stripes (the sleds' light pipes) and bands (the power shelves),
 *  where the eye should find a dark front with a sprinkle of green. Lower again since the bake draws each light about
 *  five times its true area (12/23/2026): a plain average of those is already near as bright as the old kept ones. */
export const RACK_FRONT_GLOW_KEEP = { 512: 0.8, 256: 0.8, 128: 0.55, 64: 0.35, 32: 0.15 };
export const glowKeep = width => RACK_FRONT_GLOW_KEEP[width] ?? (width > 512 ? 0.8 : 0.1);
/** One smaller level of the glow map from the level above (RGBA bytes, w by h): each texel is the average of the four
 *  it covers, pulled toward the brightest of them. A status LED fills a few texels; averaged down the usual way it is
 *  gone two racks along the aisle and the fronts go dead from the opening view, where a real LED stays a point of
 *  light far past the distance at which its housing can be made out. */
export function glowMipLevel(from, w, h, keep = glowKeep(Math.max(1, w >> 1))) {
  const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), to = new Uint8ClampedArray(nw * nh * 4);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    let r = 0, gr = 0, b = 0, top = -1, tr = 0, tg = 0, tb = 0, n = 0;
    for (let j = 0; j < 2 && y * 2 + j < h; j++) for (let i = 0; i < 2 && x * 2 + i < w; i++) {
      const k = ((y * 2 + j) * w + x * 2 + i) * 4, sum = from[k] + from[k + 1] + from[k + 2];
      r += from[k]; gr += from[k + 1]; b += from[k + 2]; n++;
      if (sum > top) { top = sum; tr = from[k]; tg = from[k + 1]; tb = from[k + 2]; }
    }
    const o = (y * nw + x) * 4;
    to[o] = r / n + (tr - r / n) * keep; to[o + 1] = gr / n + (tg - gr / n) * keep; to[o + 2] = b / n + (tb - b / n) * keep; to[o + 3] = 255;
  }
  return { data: to, w: nw, h: nh };
}
// The glow map's own mipmaps, down to one texel. Returns null where the picture cannot be read back (then three's own
// averaged levels serve).
function glowMipmaps(image) {
  try {
    let w = image.width, h = image.height;
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0);
    let from = g.getImageData(0, 0, w, h).data;
    const levels = [image];
    while (w > 1 || h > 1) {
      const next = glowMipLevel(from, w, h);
      levels.push(new ImageData(next.data, next.w, next.h));
      from = next.data; w = next.w; h = next.h;
    }
    return levels;
  } catch { return null; }
}

function entry(gen, phone) {
  const key = `${gen}:${phone ? 'phone' : 'desktop'}`;
  if (cache.has(key)) return cache.get(key);
  const e = { textures: {}, ok: false, ready: null };
  const loads = RACK_FRONT_SETS[phone ? 'phone' : 'desktop'].map(([slot, ending, color]) => new Promise(resolve => {
    const t = new THREE.Texture();
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    // the aisle views look down the row, nearly along the fronts
    t.anisotropy = phone ? TEX.anisotropy : Math.max(8, TEX.anisotropy);
    e.textures[slot] = t;
    try {
      new THREE.ImageLoader().load(url(gen, ending), image => {
        t.image = image;
        if (slot === 'emissiveMap') { const levels = glowMipmaps(image); if (levels) { t.mipmaps = levels; t.generateMipmaps = false; } }
        t.needsUpdate = true; resolve(true);
      }, undefined, () => resolve(false));
    } catch { resolve(false); }
  }));
  // a set with a picture missing is let go, so that the next visit to the hall fetches it again
  e.ready = Promise.all(loads).then(done => {
    e.ok = done.every(Boolean);
    if (!e.ok) { cache.delete(key); for (const t of Object.values(e.textures)) t.dispose(); }
    return e.ok;
  });
  cache.set(key, e);
  return e;
}

/** Fetches and decodes the generation's pictures before the hall is built. Resolves either way (false: none to use). */
export function preloadRackFronts({ model, quality } = {}) {
  const gen = model?.accel?.id;
  if (!canLoad() || !RACK_FRONT_GENERATIONS.includes(gen)) return Promise.resolve(false);
  return entry(gen, !!quality?.mobile).ready;
}

/** The baked front's material settings for this accelerator, or null to keep the painted face. */
export function rackFrontMaps(accelId, quality) {
  const phone = !!quality?.mobile, e = cache.get(`${accelId}:${phone ? 'phone' : 'desktop'}`);
  if (!e?.ok) return null;
  // one generation's pictures on the graphics card at a time: the others keep their decoded image and upload again if shown
  for (const [key, other] of cache) if (other !== e && key.endsWith(phone ? ':phone' : ':desktop')) for (const t of Object.values(other.textures)) t.dispose();
  const t = e.textures;
  if (phone) return { map: t.map, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: RACK_FRONT_GLOW };
  return {
    map: t.map, normalMap: t.normalMap, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: RACK_FRONT_GLOW,
    // Roughness and metalness come from the picture; the material's own values scale them. The rack level's metals run
    // to 1.0, and a flat plane of full metal mirrors the hall's dark ceiling: at 0.55 the rails and bezels still glint
    // under the aisle's lights and keep enough of their own color to read.
    roughnessMap: t.roughnessMap, metalnessMap: t.roughnessMap, roughness: 1, metalness: accelId === 'rubin' ? RUBIN_FRONT_METAL : RACK_FRONT_METAL,
  };
}

/** Where the baked front shows a lit green status LED that may blink, in the face's own frame (x right of the
 *  cabinet's centerline, y above the floor, meters): the storage sleds' light pipes on a compute tray, the link LEDs
 *  on an NVLink switch tray, the power LED on a DGX H100 server's right ear. The bake finds them in the glow map it
 *  writes (hall-rack-front-leds.js), so a blinking LED in the hall always covers one the picture shows. */
export function rackFrontLedSpots(accelId) {
  return (RACK_FRONT_LEDS[accelId] || []).map(([x, y]) => ({ x, y }));
}
/** The blinking LED's edge, meters: enough to cover the baked LED under it (about 5 mm across with its soft edge on the
 *  trays, 9 mm on a DGX H100's ear), so that it goes dark when the cube does. Phones draw one to a rack and larger, to show at all. */
export const rackFrontLedSize = (accelId, quality) => quality?.mobile ? 0.012 : accelId === 'h100' ? 0.009 : 0.0055;
