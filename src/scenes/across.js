import { attachFlowRibbons } from '../flow-ribbons.js';
// Scene 1: scale across, on a real map of the lower 48. World unit = 1 km (Albers equal-area); heights are exaggerated.
// The campus sits at its real site when the scenario is based on one, otherwise at a generic spot in southwest Ohio.
// States with EIA carbon figures are shaded by grams of CO₂ per kWh; the other real campuses are pinned, and every
// campus is tagged with its power at the meter (12/12/2026, in place of the states' "XX nnn g/kWh" tags).
// The look is a night view from orbit over real ground (across-ground.js, after the Unreal build's): moonlit land and
// sea, the towns' own lights, the real transmission grid, then campus and route light and plant activity (steam plumes
// off nuclear and gas plants, turning wind rotors) rather than daylight.
import { feature, mesh } from 'topojson-client';
import us from 'us-atlas/states-10m.json';
import { THREE, MAT, Builder, mtx, flow, canvasTex, sky, glowMat, spinners } from '../kit.js';
import { rbox, plumes } from '../fx.js';
import { tagHeat, balanceHeat } from '../heat.js';
import { SITES, STATE_CARBON, DEFAULT_PLACE, PLACES, placeKey, placeMeterMW, powerText, albers, greatCircleKm } from '../model/sites.ts';
import { preloadAcrossAssets, hasAcrossAssets, acrossAssetInstances, acrossSymbolInstances, acrossSurfaceGeometry, replaceWindRotor } from './across-blender-assets.js';
import { WIND_R, WIND_SCALE, WIND_HUB, windLayout, windFootprint, solarLayout, solarFootprint, SOLAR, placePlants, plantAvoid, siteSupply, REMOTE_SCALE, compactFootprint, plantsAround, PLAINS, YARDS, inTown } from './across-plants.js';
import { compute } from '../model/engine.ts';
import { campusFootprint, campusBounds, campusHallCells, campusYardItems } from './campus-layout.js';
import { campusRoadPlan } from './campus-road-plan.js';
import { campusPads, EARTH } from './across-pads.js';
import { campusYards, lampPools, nightPaint, paintRoofs, YARD_KIND } from './across-yards.js';
import { acrossGround, preloadAcrossGround, GROUND } from './across-ground.js';
export const preload = options => Promise.all([preloadAcrossAssets(!!options?.quality?.mobile), preloadAcrossGround(!!options?.quality?.mobile)]);

const ORIGIN = albers(-92, 37);
const world = (lon, lat) => { const [x, y] = albers(lon, lat); return [x - ORIGIN[0], -(y - ORIGIN[1])]; };
const EXCLUDED = ['02', '15', '60', '66', '69', '72', '78'];
const LOWER48 = feature(us, us.objects.states).features.filter(f => !EXCLUDED.includes(f.id));
const STATES48 = { type: 'GeometryCollection', geometries: us.objects.states.geometries.filter(g => !EXCLUDED.includes(g.id)) };
// coastline (arcs bordering only one state, or a foreign edge) vs interior state-to-state borders, from the
// topology directly, so the glow pass below can tell an actual coast from a state line.
const toWorldLine = coords => coords.map(([lon, lat]) => world(lon, lat));
const COASTLINES = mesh(us, STATES48, (a, b) => a === b).coordinates.map(toWorldLine);
const BORDERS = mesh(us, STATES48, (a, b) => a !== b).coordinates.map(toWorldLine);

// carbon ramp: hydro-heavy teal → coal-heavy amber
export const carbonColor = g => {
  const u = Math.min(1, Math.max(0, (g - 100) / 400));
  const a = [63, 166, 150], b = [230, 170, 70], c = [226, 88, 70];
  const mix = (p, q, k) => p.map((v, i) => Math.round(v + (q[i] - v) * k));
  return `rgb(${(u < 0.6 ? mix(a, b, u / 0.6) : mix(b, c, (u - 0.6) / 0.4)).join(',')})`;
};

// bounds of the map in world km
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
const RINGS = LOWER48.map(f => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return { id: f.id, rings: polys.map(p => p.map(ring => ring.map(([lon, lat]) => { const [x, z] = world(lon, lat); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); return [x, z]; }))) };
});
const PAD = 260; minX -= PAD; maxX += PAD; minZ -= PAD; maxZ += PAD;
// the map rectangle: the ground's pictures were baked round it (across-ground.json rect), so they line up with the states
export const MAP_RECT = [minX, maxX, minZ, maxZ];
// which state is a point in, if any? (ray casting against every state ring); null is water or abroad
const RING_BOX = new Map(RINGS.flatMap(({ rings }) => rings.map(poly => {
  const r = poly[0], xs = r.map(p => p[0]), zs = r.map(p => p[1]);
  return [poly, [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]];
})));
function stateAt(x, z) {
  for (const { id, rings } of RINGS) for (const poly of rings) {
    const b = RING_BOX.get(poly); if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;   // cheap reject first
    let inside = false; const r = poly[0];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i], [xj, zj] = r[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return id;
  }
  return null;
}
export const onLand = (x, z) => stateAt(x, z) !== null;
// A campus is drawn some 45 km long, so near a shore part of it can stand in the water. Km on the map such a campus is moved by, just far
// enough to bring all of it ashore (12/27/2026, as in the Unreal build: Tools/geo/campus_moves.py). Its pin and its figure stay at its true place, which
// is on the campus still. Fairwater Wisconsin: its two east halls stood on Lake Michigan.
// `home`: as this campus, which is drawn larger.
export const CAMPUS_MOVES = { 'site-fairwater-wi': { by: [-17.5, 0], home: [-22, 0] } };
const drawnAt = (p, as = 'by') => { const [x, z] = world(p.site.lon, p.site.lat), [dx, dz] = CAMPUS_MOVES[placeKey(p)]?.[as] || [0, 0]; return [x + dx, z + dz]; };
// where the land ends east of a place, taken over `half` km to either side of it (the middle of what is found there), or null with none within `far` km
const eastShore = (x, z, half, far) => {
  const found = [];
  for (let k = -4; k <= 4; k++) { let e = 0; while (e < far && onLand(x + e, z + half * k / 4)) e += .5; found.push(e); }
  const e = found.sort((a, b) => a - b)[4];
  return e > 0 && e < far ? x + e : null;
};
const SHADED = new Set(Object.keys(STATE_CARBON));                // states the map fills with a carbon color
const LAND = new Set(RINGS.map(r => r.id));                       // every state: with the real ground drawn, all of it reads as land
const CENTROID = {};
RINGS.forEach(({ id, rings }) => {                               // label point: the middle of the largest ring's bounding box
  let best = null, area = 0;
  rings.forEach(poly => { const r = poly[0], xs = r.map(p => p[0]), zs = r.map(p => p[1]); const a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)); if (a > area) { area = a; best = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...zs) + Math.min(...zs)) / 2]; } });
  CENTROID[id] = best;
});

// the states' grid carbon as a picture over the inner ground: the ground's material tints the land with it from far
// off (across-ground.js). Drawn here from STATE_CARBON, so a new figure recolours its state without a new bake.
let carbonOnce = null;                                  // one picture for every build: no material holds it in a slot of its own, so each rebuild left one behind
function carbonTexture() {
  if (carbonOnce) return carbonOnce;
  const [x0, x1, z0, z1] = GROUND.inner, W = 1024, H = Math.round(W * (z1 - z0) / (x1 - x0)), sx = W / (x1 - x0), sz = H / (z1 - z0);
  const t = canvasTex(W, H, (g) => {
    RINGS.forEach(({ id, rings }) => {
      const c = STATE_CARBON[id]; if (!c) return;
      g.beginPath();
      rings.forEach(poly => poly.forEach(r => r.forEach(([x, z], k) => { const px = (x - x0) * sx, pz = (z - z0) * sz; k ? g.lineTo(px, pz) : g.moveTo(px, pz); })));
      g.fillStyle = carbonColor(c.g); g.fill('evenodd');
    });
  }, { srgb: true });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.name = 'State grid carbon';
  return carbonOnce = t;
}
// The plate is all but solid: a power line or a fiber behind it is drawn many times brighter than white, and at 0.82 it ran through the words.
function labelSprite(text, color = '#ffe7a3', size = 30) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = '600 44px "IBM Plex Mono", ui-monospace, monospace';
  const w = Math.ceil(g.measureText(text).width) + 36; c.width = w; c.height = 72;
  g.font = '600 44px "IBM Plex Mono", ui-monospace, monospace';
  g.fillStyle = 'rgba(10,14,20,0.97)'; g.beginPath(); g.roundRect(2, 4, w - 4, 64, 14); g.fill();
  g.strokeStyle = color; g.globalAlpha = 0.7; g.lineWidth = 2.5; g.stroke(); g.globalAlpha = 1;
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 18, 37);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  // a fixed size on screen: sized in km, labels would fill the view whenever the camera flies in close
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
  const k = size / 26 * 0.016;
  s.scale.set(w / 72 * k, k, 1); s.renderOrder = 10;
  // a caption is held at this many CSS pixels tall on every canvas (layoutMapCaptions): sized for the desktop view, it
  // shrank to 8 px text on a phone (round-3 review); size 30 sets 12 px text
  s.userData.px = size * 0.68; s.userData.aspect = w / 72; s.userData.text = text;
  return s;
}
// Map captions are annotations: keep their geographic anchors and move only the caption,
// with a leader whenever screen-space collision avoidance displaces it.
// `reserved` holds screen boxes already taken by the page's own overlays (numbered pins, title, buttons), in the
// canvas's CSS pixels, so a caption steps around them instead of printing over them.
export function layoutMapCaptions(entries, camera, width, height, selected = null, reserved = [], mode = 'power', named = null) {
  const occupied = [...reserved];
  camera.updateMatrixWorld();
  for (const entry of [...entries].sort((a, b) =>
    (b.main ? 100 : b.key === selected ? 90 : b.priority || 0) - (a.main ? 100 : a.key === selected ? 90 : a.priority || 0))) {
    const { sprite, anchor, leader } = entry;
    const p = anchor.clone().project(camera);
    const eligible = entry.parent.visible && (!entry.route || selected === 'route');
    sprite.visible = eligible && p.z > -1 && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
    leader.visible = false;
    if (!sprite.visible) continue;
    if (sprite.userData.px) { const k = 2 * sprite.userData.px / (camera.projectionMatrix.elements[5] * height); sprite.scale.set(k * sprite.userData.aspect, k, 1); }
    const w = sprite.scale.x * camera.projectionMatrix.elements[0] * width / 2;
    const h = sprite.scale.y * camera.projectionMatrix.elements[5] * height / 2;
    const x = (p.x + 1) * width / 2, y = (1 - p.y) * height / 2;
    let box = null;
    const tries = [];
    // route distances also try sideways and further out: two routes leaving one campus put their midpoints close
    // and so does the home campus tag, so it steps off the numbered pins clustered round it (round-3 review, phones);
    // not in the data layer, where a sideways step puts the tag on the glowing route out of the campus (round-5 review)
    // a campus's power tag (`side`) takes the nearest free spot in finer steps, sideways too: seven of them stand among
    // the numbered pins of the Midwest, and one that jumps a whole row reads as another campus's
    const dys = entry.route ? [0, -24, 24, -48, 48, -72, 72, -96, 96, -120, 120, -144, 144]
      : entry.side ? [0, -12, 12, -24, 24, -36, 36, -48, 48, -60, 60, -72, 72, -84, 84, -96, 96] : [0, -24, 24, -48, 48, -72, 72, -96, 96];
    for (const dx of entry.side ? [0, -0.6, 0.6, -1.2, 1.2] : entry.route || (entry.main && mode !== 'data') ? [0, -0.6, 0.6] : [0]) for (const dy of dys) tries.push([dx * w, dy]);
    tries.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    // first choices for a campus's power tag: straight after its own name on its numbered pin (`named`, the names' boxes
    // by part id), else under that name, else over it. There name and figure read together and need no leader; a tag
    // set down on the nearest free spot instead can read as the next campus's
    const name = entry.side && named?.get(entry.key);
    // with the page there to ask and this campus's name not on screen (its pin off screen, folded into a group, or
    // shown as a bare number), its tag has nothing to read on from, so it is not drawn: a loose figure on the map
    // cannot be told from the next campus's
    if (entry.side && named && !name) { sprite.visible = false; sprite.userData.screenBox = null; continue; }
    if (name) {
      const mx = (name[0] + name[2]) / 2 - x, my = (name[1] + name[3]) / 2 - y;
      tries.unshift([name[2] + 10 + w / 2 - x, my, false, true], [mx, name[3] + 9 + h / 2 - y, false, true], [mx, name[1] - 9 - h / 2 - y, false, true]);
    }
    // the home campus caption never disappears: if every slot is taken it keeps its anchor slot
    if (entry.main) tries.push([0, 0, true]);
    for (const [dx, dy, force, joined] of tries) {
      if (!force && !joined && entry.maxShift != null && Math.hypot(dx, dy) > entry.maxShift) continue;
      const cx = Math.max(w / 2 + 8, Math.min(width - w / 2 - 8, x + dx));
      // Reserve the bottom strip for the map scale and canvas controls.
      const cy = Math.max(h / 2 + 8, Math.min(height - h / 2 - 64, y + dy));
      if (joined && (Math.abs(cx - x - dx) > .5 || Math.abs(cy - y - dy) > .5)) continue;   // pushed off its name by the frame's edge
      const candidate = [cx - w / 2 - 5, cy - h / 2 - 4, cx + w / 2 + 5, cy + h / 2 + 4];
      if (force || !occupied.some(q => candidate[0] < q[2] && candidate[2] > q[0] && candidate[1] < q[3] && candidate[3] > q[1])) {
        box = candidate;
        sprite.position.set(cx / width * 2 - 1, 1 - cy / height * 2, p.z).unproject(camera);
        sprite.updateMatrixWorld();
        leader.visible = !joined && Math.hypot(cx - x, cy - y) > 8;
        leader.geometry.setFromPoints([anchor, sprite.position]);
        break;
      }
    }
    sprite.visible = !!box;
    sprite.userData.screenBox = box;
    if (box) occupied.push(box);
  }
}

// a wandering route between two points, like fiber laid along roads and rail
function route(a, b, wiggle, seed) {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pts = [], n = 22, dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), px = -dz / len, pz = dx / len;
  for (let i = 0; i <= n; i++) {
    const u = i / n, bend = Math.sin(u * Math.PI) * wiggle * 0.45 + (i && i < n ? (r() - 0.5) * wiggle * 0.12 : 0);
    pts.push([a[0] + dx * u + px * bend, 3, a[1] + dz * u + pz * bend]);
  }
  return pts;
}
// The same line kept off the water (12/27/2026: with Fairwater Wisconsin as the home campus one ran out over Lake Michigan on its towers): where
// the straight way leaves the land it goes by the nearest point to the side that keeps all of it ashore, its corner there rounded.
export function routeAshore(a, b, wiggle, seed) {
  const dry = pts => pts.every((p, i) => onLand(p[0], p[2]) && (!i || onLand((p[0] + pts[i - 1][0]) / 2, (p[2] + pts[i - 1][2]) / 2)));
  const straight = route(a, b, wiggle, seed); if (dry(straight)) return straight;
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  for (let off = 20; off <= len; off += 20) for (const u of [.5, .35, .65]) for (const side of [-1, 1]) {
    const via = [a[0] + dx * u - dz / len * off * side, a[1] + dz * u + dx / len * off * side];
    let pts = [...route(a, via, wiggle * .3, seed), ...route(via, b, wiggle * .3, seed + 1).slice(1)];
    for (let n = 0; n < 5; n++) pts = pts.map((p, i) => (i && i < pts.length - 1 ? [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, p[1], (pts[i - 1][2] + 2 * p[2] + pts[i + 1][2]) / 4] : p));
    if (dry(pts)) return pts;
  }
  return straight;
}
const polyLen = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[2] - pts[i][2]), 0);
function pointAt(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
    if (d <= seg) { const u = d / seg; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, 3, pts[i - 1][2] + (pts[i][2] - pts[i - 1][2]) * u]; }
    d -= seg;
  }
  return pts[pts.length - 1];
}
// a hyperboloid cooling tower shell: wide base, a narrow waist about 2/3 up, a flared lip at the top
function coolingTowerGeo(h, rBase, rWaist, rTop, seg) {
  const waistY = h * 0.62, steps = 14, pts = [];
  for (let i = 0; i <= steps; i++) {
    const y = h * i / steps;
    const r = y <= waistY
      ? rWaist + (rBase - rWaist) * ((waistY - y) / waistY) ** 2
      : rWaist + (rTop - rWaist) * ((y - waistY) / (h - waistY)) ** 2;
    pts.push(new THREE.Vector2(Math.max(0.2, r), y));
  }
  return new THREE.LatheGeometry(pts, seg);
}
// a soft radial falloff, white so instance colors tint it: the campuses' ground light pools
let radial = null;
function radialTex() {
  if (radial) return radial;
  radial = canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.5, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  radial.wrapS = radial.wrapT = THREE.ClampToEdgeWrapping;
  return radial;
}

export function build({ quality, model, state = {} }) {
  const authored = hasAcrossAssets();
  const siteId = model.scenario.site, site = siteId ? SITES[siteId] : null;
  const here = site ? { name: site.name, lat: site.lat, lon: site.lon } : DEFAULT_PLACE;
  const own = site && PLACES.find(p => p.ids.includes(siteId)), H = own ? drawnAt({ ...own, site }, 'home') : world(here.lon, here.lat);
  const others = PLACES.filter(p => !site || !p.ids.includes(siteId));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x060a12, 3200, 9200);
  scene.add(sky('#040810', '#0c1526', '#1c2436', 12000));
  scene.add(new THREE.HemisphereLight(0x6a84b8, 0x0a0d12, 1.05));
  const key = new THREE.DirectionalLight(0xc9d8ff, 0.45); key.position.set(-800, 1200, 600); scene.add(key);

  // the ground: real land at night out to the horizon; the towns' lights and the transmission grid are in its material
  const ground = acrossGround({ mobile: quality.mobile, carbon: carbonTexture(),
    unit: () => authored ? acrossSurfaceGeometry() : new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) });
  ground.update(state.mode);
  scene.add(ground.group, ground.lines.bed, ground.lines.mesh);

  const power = new THREE.Group(), data = new THREE.Group();
  scene.add(power, data);
  const flows = [], dataFlows = [], heatFlows = [];

  // campuses: a shrunken copy of each scenario's own campus level (campus-layout.js, the geometry campus.js draws
  // from): the halls in their real count and arrangement, the substation yard, main transformers and e-houses to the
  // west, the cooling towers or chiller plant, the generator, fuel and battery yards, all on a dark ground pad with the
  // campus's own spine and loop roads, and the dusk lighting the campus level has (lit hall edges and apron, road
  // lamps). The ground, roads and pads are plain unit boxes in one instanced mesh, the lights one lit strip mesh,
  // and each building and machine an authored module (MINI_*, tools/blender/build-across-assets.py: a hall body and
  // its bays, office block, cooling tower, tank, transformer, e-house, bus gantries, chiller plant, generator, fuel
  // tank, battery container), instanced across every campus on screen with the matrix its box took, so a 5 GW campus
  // still costs a few dozen draw calls. Before the asset file loads they are the plain boxes they were. The footprint
  // is exaggerated to the old icon's box so it reads at this zoom (ASSUMPTIONS across-campus-miniature): the shape is
  // scenario-accurate, the size is not to the km scale.
  const iconRoof = new THREE.MeshStandardMaterial({ color: 0x58687b, roughness: .42, metalness: .55 });
  const iconTrim = new THREE.MeshStandardMaterial({ color: 0xa5b6c4, roughness: .32, metalness: .7 });
  const halos = [], campusSymbols = [];
  // where the regional HV lines land: the miniature's substation gantry (campus.js: gantryX -548, mid of the two
  // circuits at z -150), keyed by the campus center the callers pass in
  const edgeAt = new Map();                                            // half-extents of each miniature's pad, for the fiber terminals outside it
  const gantryAt = new Map(), gkey = (x, z) => `${x.toFixed(2)},${z.toFixed(2)}`;
  const gantry = ([x, z], k) => gantryAt.get(gkey(x, z)) || [x - 23.6 * k, 4.9 * k, z];
  // heat out of a campus is its power in: the scenario's meter for this campus, each real campus's own (sites.ts)
  const powerDraw = [];
  // instanced across every campus, filled in by campus() below, drawn once after the loop
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const pads = [], hallMx = [], yards = [], litMx = [], litCol = [], lamps = [], busAt = new Map();
  const roofs = [];                                                                    // the hall roofs' materials: dark near by, as pale as before from orbit
  let earth = null, yo = 0, ncampus = 0;                                              // a hair of height per campus so neighbours never share a plane
  const yardBox = (x, z, w, d, h, kind, k, y = 0) => yards.push({ m: new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y + yo, z), kind: YARD_KIND[kind], k });
  const lamp = (x, z, k, glow, size = 1, amt = 1) => { litBox(x, z, .3 * k, .3 * k, .35 * k, glow, .3); lamps.push({ x, y: .33 + yo, z, k, size, amt }); };
  const litBox = (x, z, w, d, h, col, y = 0) => { litMx.push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y + yo, z)); litCol.push(col); };
  // the authored module per yard kind, and every module's placements (a unit box each: x and z from -.5 to .5, y from 0 to 1)
  const MINI = { bus: 'MINI_BUS', xfmr: 'MINI_XFMR', ehouse: 'MINI_EHOUSE', tower: 'MINI_TOWER', tank: 'MINI_TANK', plant: 'MINI_PLANT', genset: 'MINI_GENSET', fuel: 'MINI_FUEL', bess: 'MINI_BESS' };
  const miniMx = {}, mini = (name, x, y, z, w, h, d) => (miniMx[name] ||= []).push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
  const BAY = 25, BUS_W = 26, OFFICE = { w: 24, d: 56 / 130, h: .56 };   // meters of hall per bay; the bus drawn as gantries this wide; the office block against the hall
  // how much larger than life the equipment that stands in rows and grids is drawn: [width, depth, height] times its
  // real size. Width and depth stop where the next piece starts (campus-layout.js: tower cells 12 m apart in rows 15 m
  // apart, so a row is one bank; tanks 33 m; generators 21 x 8 m; fuel tanks 7 x 23 m; batteries 9 x 13 m), so no two
  // run into each other, and the height keeps each piece near its own proportions.
  const GROW = { tower: [12 / 11, 15 / 11, 2.5], tank: [1.2, 1.2, 2.5], genset: [1.3, 1.6, 2], fuel: [1.6, 1.15, 1.5], bess: [1.25, 1.5, 1.75] };
  const campus = ([x, z], main, watts, id, campusModel) => {
    const k = main ? 1 : 0.85;
    // the power layer's glow (src/power-glow.js): each campus hugged by its meter power, the heat streams' watts
    // Local heat rejection on exaggerated campus icons, not regional heat
    // transport, exhaust specifications or a quantified thermal simulation.
    for (const dz of [-6, 6]) {
      const heat = flow([[x + 2 * k, 7, z + dz * k], [x + 2 * k, 18, z + dz * k],
        [x + 5 * k, 30, z + (dz + 3) * k]], 'air',
      { count: 5, speed: 8, size: .75 * k, k: 2.8, opacity: .8, trail: false });
      heatFlows.push(tagHeat(heat, id, watts)); scene.add(heat.group);
    }
    yo = (ncampus++ % 17) * 0.05;
    // the night glow lies under every campus's own ground, whatever height that campus took above
    const glowY = 0.12 + yo;
    const F = campusFootprint(campusModel), B = campusBounds(F), L = campusModel.layout;
    const bw = Math.max(1, B.x1 - B.x0), bd = Math.max(1, B.z1 - B.z0);
    const sc = k * Math.min(56 / bw, 45 / bd);                         // fit the real footprint into the old icon's box
    const refX = (B.x0 + B.x1) / 2, refZ = (B.z0 + B.z1) / 2;
    const toX = rx => x + (rx - refX) * sc, toZ = rz => z + (rz - refZ) * sc;
    const VX = 5, E = 3;                                             // heights read like the rest of the map; small equipment drawn wider
    const glow = main ? new THREE.Color(1, .72, .34) : new THREE.Color(.78, .52, .24);
    // the HV landing: the real substation's gantry, and a tiny anchor instance there for the line routing/tests
    const gp = [toX(F.gantryX), 4.9 * k, toZ(-150)];
    gantryAt.set(gkey(x, z), gp);
    edgeAt.set(gkey(x, z), [(bw / 2 + 14) * sc, (bd / 2 + 14) * sc]);
    if (authored) campusSymbols.push(mtx(gp[0], 0, gp[2], 0, 0.001));
    // ground: the graded site, then the campus's own roads from its road plan, clipped to it. The power glow hugs the site
    const pad = EARTH.reach, padW = (bw + 2 * pad) * sc, padD = (bd + 2 * pad) * sc;
    pads.push({ id, x, z, y: glowY, w: padW, d: padD, k });
    const shore = eastShore(x, z, padD / 2 + 36, padW / 2 + 36);          // the glow is light on the land: it ends at the water
    powerDraw.push({ id, part: id, watts, at: [x, glowY, z], size: [padW, padD], margin: 36, ...(shore && { clip: [-1e6, -1e6, shore, 1e6] }) });
    halos.push([x, z, (main ? 150 : 125) * k, main ? 1 : 0.8, glowY, shore ?? 1e6]);
    const plan = campusRoadPlan({ extra: F.extra, perCol: F.perCol, cols: F.cols, hallX1: F.hallX1, nHalls: F.nHalls, batteryYard: F.batteryYard, gensets: L.gensets });
    const lampStep = 70;
    for (const s of plan.segments) {
      if (s.id === 'public road') continue;
      const [ax, az] = s.a, [bx, bz] = s.b, horiz = Math.abs(az - bz) < 1e-6;
      const lo = horiz ? Math.max(Math.min(ax, bx), B.x0 - pad) : Math.max(Math.min(az, bz), B.z0 - pad);
      const hi = horiz ? Math.min(Math.max(ax, bx), B.x1 + pad) : Math.min(Math.max(az, bz), B.z1 + pad);
      if (hi - lo < 4) continue;
      const w = Math.max(s.width * sc * 1.6, .22 * k);
      if (horiz) yardBox(toX((lo + hi) / 2), toZ(az), (hi - lo) * sc, w, .14, 'road', k, .17); else yardBox(toX(ax), toZ((lo + hi) / 2), w, (hi - lo) * sc, .14, 'road', k, .17);
      // road lamps along the spine and the loops: small warm lit dots, each with its pool of light on the road and the ground beside it
      for (let t = lo + lampStep / 2; t < hi; t += lampStep) lamp(horiz ? toX(t) : toX(ax) + w * .7, horiz ? toZ(az) + w * .7 : toZ(t), k, glow.clone().multiplyScalar(1.5), Math.min(1.25, sc * 28));
    }
    // the halls: the real cells (detailed pair plus any repeated expansion halls), pale roofs, lit edges and apron
    campusHallCells(F).forEach((c, ci) => {
      const w = c.len * sc, d = c.depth * sc, h = c.height * sc * VX, cx = toX(c.x), cz = toZ(c.z);   // each building kind at its own size (engine.ts BUILDINGS)
      hallMx.push(new THREE.Matrix4().makeScale(w, h, d).setPosition(cx, .16, cz));
      if (authored) {
        const nb = Math.max(2, Math.round(c.len / BAY)), bayW = w / nb;
        for (let i = 0; i < nb; i++) mini('MINI_BAY', cx + (i + .5 - nb / 2) * bayW, .16, cz, bayW, h, d);
        // the detailed halls' office block, in the strip the bounds keep west of them (campusBounds: hallX0 - 28)
        if (ci < F.nHalls) mini('MINI_OFFICE', cx - w / 2 - OFFICE.w * sc / 2, .16, cz, OFFICE.w * sc, h * OFFICE.h, d * OFFICE.d);
      }
      if (ci < F.nHalls) yardBox(cx, cz, w * 1.1, d * 1.35, .05, 'apron', k, .3);                    // the apron glow
      for (const e of [-1, 1]) litBox(cx, cz + e * d * .5, w, .3 * k, .3 * k, glow.clone().multiplyScalar(ci < F.nHalls ? 1.1 : .6), h + .02);      // lit roof edges
    });
    // the yards, where the campus level has them
    let padN = 0;
    for (const it of campusYardItems(F, L)) {
      const w = it.kind === 'pad' || it.kind === 'plant' || it.kind === 'ehouse' || it.kind === 'bus' ? it.w * sc : Math.max(it.w * sc * E, .18 * k);
      const d = it.kind === 'pad' || it.kind === 'plant' || it.kind === 'ehouse' || it.kind === 'bus' ? it.d * sc : Math.max(it.d * sc * E, .18 * k);
      const h = it.kind === 'pad' ? it.h * sc * VX : Math.max(it.h * sc * VX * (it.kind === 'xfmr' ? 1 : .8), .1 * k);
      const grow = authored && GROW[it.kind];                         // the modules stand on their pads
      if (grow) mini(MINI[it.kind], toX(it.x), .3 + yo, toZ(it.z), it.w * sc * grow[0], it.h * sc * grow[2], it.d * sc * grow[1]);
      else if (authored && MINI[it.kind]) mini(MINI[it.kind], toX(it.x), .3 + yo, toZ(it.z), it.kind === 'bus' ? Math.max(w, BUS_W * sc) : w, h, d);
      else yardBox(toX(it.x), toZ(it.z), w, d, h, 'gravel', k, it.kind === 'pad' ? .17 : .5);
      // where the power lines come down: the posts on the west side of the substation's bus gantries
      if (it.kind === 'bus') { const bw = Math.max(w, BUS_W * sc); busAt.set(gkey(x, z), { x: toX(it.x) - .46 * bw, y: .3 + yo + h, z: toZ(it.z), d }); }
      // yard lamps: a mast in each corner of a large yard, one at each end of a small one
      if (it.kind === 'pad') {
        const far = it.w > 120 ? .44 : .47, glowY = glow.clone().multiplyScalar(1.2), ends = it.w > 120 ? [[-far, -far], [far, -far], [-far, far], [far, far]] : [[-far, far], [far, -far]];
        for (const [a, b] of ends) lamp(toX(it.x) + a * w, toZ(it.z) + b * d, k, glowY, Math.min(1.5, sc * 34), .8);
      }
    }
  };
  campus(H, true, model.meterMW * 1e6, 'home', model);
  others.forEach(p => campus(drawnAt(p), false, placeMeterMW(p) * 1e6, placeKey(p),
    compute({ ...SITES[p.ids[0]].scenario, site: p.ids[0] })));
  balanceHeat(heatFlows);
  if (authored) scene.add(acrossSymbolInstances('MAP_CAMPUS', campusSymbols));    // anchor-only: where the HV lines land
  {
    // lit materials so the miniature takes the map's light, plus a little emission so it stays readable at night
    const mk = (n, mat, mats, cols) => {
      const m = new THREE.InstancedMesh(unit, mat, mats.length); m.name = n;
      mats.forEach((mm, i) => { m.setMatrixAt(i, mm); if (cols) m.setColorAt(i, cols[i]); });
      m.castShadow = m.receiveShadow = false; m.frustumCulled = false; return m;
    };
    // the halls: the authored body, one instance a hall (its first mesh carries the layout the tests read), or the plain roofs
    const group = authored ? acrossAssetInstances('MINI_HALL', hallMx) : new THREE.Group(); group.name = 'Mini campus halls'; nightPaint(group, roofs);
    if (!authored) group.add(mk('Mini hall roofs', new THREE.MeshLambertMaterial({ color: 0xf0f3f5, emissive: 0x4c535a }), hallMx));
    scene.add(group);
    for (const [name, mats] of Object.entries(miniMx)) {
      const g = acrossAssetInstances(name, mats);
      nightPaint(g, name === 'MINI_BAY' ? roofs : null);
      scene.add(g);
    }
    const lit = mk('Mini campus lights', new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), litMx, litCol);
    earth = campusPads(pads, ground); scene.add(earth, campusYards(unit, yards), lampPools(lamps, radialTex()), lit);
  }
  {
    const tex = radialTex();
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color('#ff9a3c').multiplyScalar(0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), halos.length);
    const hm = new THREE.Matrix4();
    halos.forEach(([x, z, size, a, y], i) => { hm.makeScale(size, 1, size).setPosition(x, y, z); halo.setMatrixAt(i, hm); halo.setColorAt(i, new THREE.Color(a, a, a)); });
    // its light ends at the water too, as the power glow's does
    halo.geometry.setAttribute('aShore', new THREE.InstancedBufferAttribute(new Float32Array(halos.map(h => h[5])), 1));
    halo.material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShore; varying float vShore;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = aShore - (instanceMatrix * vec4(position, 1.0)).x;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShore;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= smoothstep(0.0, 12.0, vShore);');
    };
    halo.name = 'Campus night-light halo'; halo.renderOrder = 1; halo.userData.runtimeOverlay = true;
    scene.add(halo);
  }
  const mapCaptions = [];
  const caption = (sprite, parent, options = {}) => {
    const leader = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: options.main ? 0xffb14e : 0x91a3b7, transparent: true, opacity: .65, depthTest: false, depthWrite: false }));
    leader.renderOrder = 9; leader.visible = false; parent.add(leader);
    sprite.name = options.route ? 'Map route distance caption' : 'Map campus caption';
    const entry = { sprite, parent, anchor: sprite.position.clone(), leader, ...options };
    mapCaptions.push(entry); return entry;
  };
  // the home campus's tag carries its power at the meter beside its name, as the Unreal build's does
  const hereLab = labelSprite(`${here.name} · ${powerText(model.meterMW)}`, '#ffb14e', 36); hereLab.position.set(H[0], 70, H[1]); scene.add(hereLab);
  caption(hereLab, scene, { main: true, key: 'home' });
  // the other campuses are named by their numbered pins in the power layer; the data layer names them on the map,
  // where they are the far ends of the fiber
  others.forEach(p => { const [x, z] = world(p.site.lon, p.site.lat), l = labelSprite(p.name, '#e8ecf2', 30); l.position.set(x, 52, z); data.add(l); caption(l, data, { key: placeKey(p), priority: 1 / Math.max(1, greatCircleKm(here, p.site)) }); });

  // ---------- power layer: each campus's power, plants and the HV backbone near this campus ----------
  // Every other campus is tagged with the meter power this map draws it at (sites.ts placeMeterMW: the figure its halls,
  // its glow and its heat are sized from; the home campus's is on its name tag above). Reed, 12/12/2026: "instead of
  // reporting g/kWh, can it just be the number of GW or MW of the power generated for that site". The states keep
  // their carbon tint and the Grid carbon card keeps the figures; the Unreal build's map carries the same tags.
  // A tag stands straight after its campus's name on the numbered pin, else under or over it (layoutMapCaptions).
  others.forEach(p => {
    const [x, z] = world(p.site.lon, p.site.lat), l = labelSprite(powerText(placeMeterMW(p)), '#ffd29a', 34);
    l.position.set(x, 52, z); power.add(l);
    caption(l, power, { key: placeKey(p), priority: 0.5, side: true });
  });
  const P = new Builder();
  const around = plantsAround(H, world(...PLAINS));
  // illustrative plants around the campus on land; the wide ones (a wind farm, a solar array) are set down whole
  // on land, clear of the campus, the cities and the other plants, so no part of them lands on water
  const windAt = windLayout(quality.mobile), solar = solarLayout();
  const footprints = { wind: windFootprint(windAt), solar: solarFootprint(solar) };
  const plants = placePlants({ H, around, footprints, stateAt, shaded: LAND, avoid: plantAvoid(world, PLACES.map(p => p.site)),
    open: { wind: (x, z) => !windAt.some(([a, b]) => inTown(x + a, z + b)) } });                          // no turbine in a lit town
  let towerGeo = null;
  const GAS_RY = -0.85;
  // a scene-local glass so the shared MAT.glass elsewhere is untouched: a clearcoat catches the key light as a
  // glint, a faint emissive keeps the panels from reading as flat black slabs at night.
  const solarGlass = new THREE.MeshPhysicalMaterial({ color: 0x141c26, roughness: 0.12, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 2.2, emissive: 0x16232f, emissiveIntensity: 0.4 });
  const nuclearEmitters = [], gasEmitters = [], turbineItems = [];
  const plantMatrices = new Map();
  const sites = [];                                    // every plant symbol's placement, drawn or not (line detours)
  const placePlant = (name, matrix) => { if (!plantMatrices.has(name)) plantMatrices.set(name, []); plantMatrices.get(name).push(matrix); };
  // each turbine on its own crane pad, its track off at its own angle
  const windTurbine = (x, z) => { placePlant('WIND_MAST', mtx(x, 0, z, 0, WIND_SCALE)); placePlant('WIND_PAD', mtx(x, 0, z, .5 * Math.sin(x * .7 + z), WIND_SCALE)); };
  plants.forEach(([x, z, kind]) => {
    if (kind === 'gas') {                                              // combined cycle: turbine hall, two HRSGs, a stack at the end of each
      // turned so the Generation view sees the hall front and the HRSG trains receding at three quarters
      const at = (dx, dz) => [x + dx * Math.cos(GAS_RY) + dz * Math.sin(GAS_RY), z - dx * Math.sin(GAS_RY) + dz * Math.cos(GAS_RY)];
      sites.push(['GAS_PLANT', mtx(x, 0, z, GAS_RY)]);                          // drawn or not (line detours)
      if (authored) placePlant('GAS_PLANT', mtx(x, 0, z, GAS_RY));
      else {
      const [hx, hz] = at(0, 3); rbox(P, 20, 8.5, 7, MAT.steel, hx, 4.25, hz, { r: 0.05, ry: GAS_RY });
      for (const sx of [-5, 5]) { const [cx, cz] = at(sx, -7.6), [sx2, sz2] = at(sx, -13.6); rbox(P, 3.2, 5.8, 9, MAT.steel, cx, 2.9, cz, { r: 0.05, ry: GAS_RY }); P.cyl(1.2, 18, MAT.galv, sx2, 9, sz2, 12); }
      }
      const [s1x, s1z] = at(-5, -13.6), [s2x, s2z] = at(5, -13.6);
      gasEmitters.push({ p: [s1x, 18.2, s1z], dir: [0.15, 1, 0] }, { p: [s2x, 18.2, s2z], dir: [-0.1, 1, 0.1] });
    }
    if (kind === 'nuclear') {                                          // two hyperbolic cooling towers, a containment dome
      const H2 = 34, seg = quality.mobile ? 10 : 18;
      sites.push(['NUCLEAR_PLANT', mtx(x, 0, z)]);
      if (authored) placePlant('NUCLEAR_PLANT', mtx(x, 0, z));
      else {
      towerGeo ||= coolingTowerGeo(H2, 15, 9, 12, seg);
      P.addM(towerGeo, MAT.concrete, mtx(x - 17, 0, z)); P.addM(towerGeo, MAT.concrete, mtx(x + 17, 0, z));
      P.cyl(7, 15, MAT.white, x + 42, 7.5, z - 2, 20);
      }
      nuclearEmitters.push({ p: [x - 17, H2 - 3, z], dir: [0.1, 1, 0], k: 1 }, { p: [x + 17, H2 - 3, z], dir: [-0.1, 1, 0], k: 1 });
    }
    if (kind === 'wind') {                                             // three-blade rotors, turning in update()
      // the authored turbine at 0.6 scale; a dense farm of staggered rows (across-plants.js has the spacing)
      for (const [ox, oz] of windAt) {
        const tx = x + ox, tz = z + oz;
        if (!onLand(tx, tz)) continue;                                 // a land farm: drop any turbine still offshore
        if (authored) windTurbine(tx, tz);
        else { P.cyl(0.3 * WIND_SCALE, WIND_HUB, MAT.white, tx, WIND_HUB / 2, tz, 8); P.box(1.2 * WIND_SCALE, WIND_SCALE, 2.4 * WIND_SCALE, MAT.white, tx, WIND_HUB, tz - .35 * WIND_SCALE); }
        turbineItems.push({ p: [tx, WIND_HUB, tz + 1.05 * WIND_SCALE], axis: 'z', r: WIND_R });
      }
    }
    // single-axis tracker rows running north-south in blocks between gravel roads, an inverter skid per block
    // (across-plants.js has the layout); a row is dropped only if some part of it would still stand off land
    if (kind === 'solar') {
      const half = SOLAR.rowL / 2;
      for (const [ox, oz] of solar.rows) {
        const rx = x + ox, rz = z + oz;
        if (![-1, -0.5, 0, 0.5, 1].every(t => onLand(rx, rz + t * half))) continue;
        if (authored) placePlant('SOLAR_ROW', mtx(rx, .02, rz, 0, SOLAR.scale));
        else P.box(SOLAR.rowW, 0.12, SOLAR.rowL, solarGlass, rx, 1.1, rz, 0, 0, 0.26);
      }
      if (authored) {                                                  // on one graded yard with its roads and the rows' shadows
        placePlant('SOLAR_PAD', mtx(x, .02, z));
        for (const [ox, oz] of solar.skids) placePlant('SOLAR_SKID', mtx(x + ox, .02, z + oz, 0, SOLAR.scale));
      }
    }
  });
  // ---------- each remote campus's own supply ----------
  // Every remote campus draws its power from something drawn on the map: generation its site facts report beside it,
  // wired straight to its gantry, and where it takes grid power, a utility substation near it fed by the reported
  // grid source or else the state's leading sources (across-plants.js, siteSupply). Smaller symbols than the home
  // campus's plants, set on land clear of every campus, city glow and the home plants.
  const remoteWind = windLayout(quality.mobile, [4, 2]);
  const remoteFoot = { gas: compactFootprint('gas'), coal: compactFootprint('coal'), nuclear: compactFootprint('nuclear'), sub: compactFootprint('sub'), wind: windFootprint(remoteWind) };
  const reach = kind => Math.max(...remoteFoot[kind].map(([a, b]) => Math.hypot(a, b)));
  const occupied = [[...H, 45], ...PLACES.map(p => [...world(p.site.lon, p.site.lat), 45]), ...plantAvoid(world, []),
    ...[...SHADED].filter(id => CENTROID[id]).map(id => [...CENTROID[id], 30]),                 // each shaded state's label point, kept clear as when it held a carbon tag (so no plant moves)
    ...plants.map(([x, z, kind]) => [x, z, kind === 'nuclear' ? 90 : kind === 'gas' ? 45 : Math.max(...footprints[kind].map(([a, b]) => Math.hypot(a, b)))])];
  const facing = (from, to) => Math.atan2(-(to[1] - from[1]), to[0] - from[0]);   // turns a symbol's +x toward `to`
  const local = (x, z, ry, s) => (lx, lz) => [x + s * (lx * Math.cos(ry) + lz * Math.sin(ry)), z + s * (-lx * Math.sin(ry) + lz * Math.cos(ry))];
  const remote = others.map(p => {
    const C = world(p.site.lon, p.site.lat), G = gantry(drawnAt(p), 0.85), supply = siteSupply(p.ids[0], p.site.state);
    // keep clear of the campus's pin label too, which reads to the right (+x) of the campus
    const avoid = [...occupied.filter(([x, z]) => Math.hypot(x - C[0], z - C[1]) > 1), [C[0] + 40, C[1] - 6, 24], [C[0] + 85, C[1] - 6, 24]];
    const put = (at, around, clear) => placePlants({ H: at, around, footprints: remoteFoot, stateAt, shaded: SHADED, avoid, clear })
      .map(([x, z, kind]) => { avoid.push([x, z, reach(kind)]); occupied.push([x, z, reach(kind)]); return { kind, x, z }; });
    // on-site plants stand just off the campus's gantry side (-x), one a little north and one south
    const onsite = put(C, supply.onsite.map((kind, j) => [-44, (j ? -1 : 1) * 30, kind]), 18);
    let sub = null, grid = [];
    if (supply.grid.length) {
      const side = onsite.length === 1 ? -Math.sign(onsite[0].z - C[1]) || 1 : 1;
      [sub] = put(C, [[-70, side * 20, 'sub']], 20);
      const u = [sub.x - C[0], sub.z - C[1]], L = Math.hypot(...u), ux = u[0] / L, uz = u[1] / L;
      // the grid plants stand beyond the substation, away from the campus, fanned when there are two
      grid = put([sub.x, sub.z], supply.grid.map((kind, j, all) => {
        const a = all.length > 1 ? (j ? -0.55 : 0.55) : 0, d = kind === 'wind' ? 95 : kind === 'nuclear' ? 85 : 70;
        return [d * (ux * Math.cos(a) - uz * Math.sin(a)), d * (ux * Math.sin(a) + uz * Math.cos(a)), kind];
      }), 16);
      sub.ry = facing([sub.x, sub.z], [G[0], G[2]]);
      grid.forEach(q => { q.ry = facing([q.x, q.z], [sub.x, sub.z]); });
    }
    onsite.forEach(q => { q.ry = facing([q.x, q.z], [G[0], G[2]]); });
    return { p, C, G, at: gkey(...drawnAt(p)), onsite, sub, grid };
  });
  for (const { onsite, sub, grid } of remote) for (const q of [...onsite, ...grid, ...(sub ? [sub] : [])]) {
    const s = REMOTE_SCALE[q.kind] ?? 1, at = local(q.x, q.z, q.ry, s);
    if (q.kind === 'wind') {
      for (const [ox, oz] of remoteWind) {
        const tx = q.x + ox, tz = q.z + oz;
        if (!onLand(tx, tz)) continue;
        if (authored) windTurbine(tx, tz);
        else P.cyl(0.3 * WIND_SCALE, WIND_HUB, MAT.white, tx, WIND_HUB / 2, tz, 8);
        turbineItems.push({ p: [tx, WIND_HUB, tz + 1.05 * WIND_SCALE], axis: 'z', r: WIND_R });
      }
      continue;
    }
    const asset = { gas: 'GAS_PLANT', coal: 'COAL_PLANT', nuclear: 'NUCLEAR_PLANT', sub: 'GRID_SUBSTATION' }[q.kind];
    sites.push([asset, mtx(q.x, 0, q.z, q.ry, s)]);
    if (authored) placePlant(asset, mtx(q.x, 0, q.z, q.ry, s));
    else if (q.kind === 'sub') P.box(22 * s, 0.3, 16 * s, MAT.concreteDark, q.x, 0.16, q.z, q.ry);
    else P.box(18 * s, (q.kind === 'coal' ? 20 : 8.5) * s, 9 * s, MAT.steel, q.x, (q.kind === 'coal' ? 10 : 4.25) * s, q.z, q.ry);
    if (q.kind === 'gas') for (const lx of [-5, 5]) { const [ex, ez] = at(lx, -13.6); gasEmitters.push({ p: [ex, 18.2 * s, ez], dir: [0.1, 1, 0] }); }
    if (q.kind === 'coal') { const [ex, ez] = at(-14, -12); gasEmitters.push({ p: [ex, 34 * s, ez], dir: [0.1, 1, 0] }); }
    if (q.kind === 'nuclear') for (const lx of [-17, 17]) { const [ex, ez] = at(lx, 0); nuclearEmitters.push({ p: [ex, 31 * s, ez], dir: [0.1, 1, 0], k: s }); }
  }
  for (const [name, matrices] of plantMatrices) power.add(acrossAssetInstances(name, matrices));
  {
    // no town's lights under a yard: every plant's, each turbine's, the solar array's and every campus's
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(1, 0, 0), yards = [];
    for (const [name, mats] of [...sites.map(([n, m]) => [n, [m]]), ['WIND_PAD', plantMatrices.get('WIND_PAD') || []]]) for (const m of mats) {
      m.decompose(p, q, sc); const e = up.set(1, 0, 0).applyQuaternion(q); yards.push({ x: p.x, z: p.z, ry: Math.atan2(-e.z, e.x), s: sc.x, rect: YARDS[name] });
    }
    plants.forEach(([x, z, kind]) => { if (kind === 'solar') yards.push({ x, z, rect: YARDS.SOLAR_PAD }); });
    pads.forEach(c => yards.push({ x: c.x, z: c.z, rect: [-c.w / 2, c.w / 2, -c.d / 2, c.d / 2] }));
    ground.quiet(yards);
  }
  // red aviation lights on nacelles and stacks flash together, about 30 times a minute
  const beacons = [];
  power.traverse(o => { if (o.material && /aviation light|obstruction light/i.test(o.material.name) && !beacons.some(b => b.m === o.material)) beacons.push({ m: o.material, k: o.material.emissiveIntensity }); });
  power.add(P.build({ cast: false }));
  const plumeUpdates = [];
  // a tower's steam leaves by its whole mouth: a remote plant's towers are drawn smaller, and their steam with them
  for (const k of new Set(nuclearEmitters.map(e => e.k))) {
    const pl = plumes(nuclearEmitters.filter(e => e.k === k), { perEmitter: quality.mobile ? 14 : 30, size: 9 * k, grow: 0.9, life: 9, rise: 2.8 * k, drift: [0.9 * k, 0, 0.3 * k], spread: 10 * k, color: '#e4eaf0', opacity: 0.2 });
    power.add(pl.points); plumeUpdates.push(pl.update);
  }
  if (gasEmitters.length) { const pl = plumes(gasEmitters, { perEmitter: quality.mobile ? 8 : 16, size: 1.6, grow: 4, life: 6, rise: 2.6, drift: [0.5, 0, 0.1], spread: 0.5, color: '#c9cfd6', opacity: 0.28 }); power.add(pl.points); plumeUpdates.push(pl.update); }
  const turbines = turbineItems.length ? spinners(turbineItems, MAT.white, { blades: 3, speed: 1.8 }) : null;
  if (authored && turbines) replaceWindRotor(turbines.mesh);
  if (turbines) power.add(turbines.mesh);
  const HG = gantry(H, 1);
  // Towers every 30 along a line, crossarms square to it. The line hangs from an insulator tip on one side of each
  // tower (1.6 off the centerline at 5.3 up) and sags between towers, instead of threading the tower tops.
  const towerMatrices = [];
  // A line is one or more legs: a line through a substation runs plant -> in-gantry, across the yard, then
  // out-gantry -> campus, with towers along each leg long enough to need them (none inside the yard).
  // Plant symbols a line must go around, not through (its own source and destination excepted: a leg's ends stay put)
  const blockers = [], _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const reachOf = { COAL_PLANT: 32, GAS_PLANT: 26, NUCLEAR_PLANT: 62, GRID_SUBSTATION: 16 };   // symbol half-extent at scale 1
  for (const [name, m] of sites) if (reachOf[name]) { m.decompose(_p, _q, _s); blockers.push([_p.x, _p.z, reachOf[name] * _s.x]); }
  // A leg that would pass over a plant symbol bows smoothly around it (a bell-shaped sideways shift over a few
  // points either side), so the towers and the straight spans between them clear it too.
  const detour = leg => {
    const out = leg.map(p => [...p]), n = out.length;
    for (const [bx, bz, r] of blockers) {
      if ([out[0], out[n - 1]].some(e => Math.hypot(e[0] - bx, e[2] - bz) < r + 8)) continue;   // its own source or destination
      let k = -1, dmin = Infinity;
      for (let i = 1; i < n - 1; i++) { const d = Math.hypot(out[i][0] - bx, out[i][2] - bz); if (d < dmin) { dmin = d; k = i; } }
      const R = r + 14; if (k < 0 || dmin >= R) continue;
      const a = out[Math.max(0, k - 1)], c = out[Math.min(n - 1, k + 1)], tx = c[0] - a[0], tz = c[2] - a[2], tl = Math.hypot(tx, tz) || 1;
      let nx = -tz / tl, nz = tx / tl;                                  // away from the symbol's side
      if (nx * (out[k][0] - bx) + nz * (out[k][2] - bz) < 0) { nx = -nx; nz = -nz; }
      const push = R - (nx * (out[k][0] - bx) + nz * (out[k][2] - bz)), span = 4;
      for (let i = Math.max(1, k - span); i <= Math.min(n - 2, k + span); i++) {
        const w = 0.5 + 0.5 * Math.cos(Math.PI * (i - k) / (span + 1));
        out[i][0] += nx * push * w; out[i][2] += nz * push * w;
      }
    }
    return out;
  };
  // `home`: the campus whose substation it ends at (busAt). All of a campus's lines are set down together (landLines), so here a line is only noted.
  const strung = [];
  const hvLine = (pts, count, { legs: rawLegs = [pts], trail = true, home = null } = {}) => {
    const legs = rawLegs.map(detour);
    const anchors = [legs[0][0]];
    for (const leg of legs) {
      const L = polyLen(leg);
      for (let d = 20; d < L - 12; d += 30) {
        const a = pointAt(leg, d), b = pointAt(leg, d + 1), ry = Math.atan2(b[0] - a[0], b[2] - a[2]);
        towerMatrices.push(mtx(a[0], 0, a[2], ry));
        anchors.push([a[0] + Math.cos(ry) * 1.6, 5.3, a[2] - Math.sin(ry) * 1.6]);
      }
      anchors.push(leg[leg.length - 1]);
    }
    strung.push({ anchors, count, trail, home, sags: anchors.map(() => 0.8) });
  };
  // The lines that come to a campus used to meet at a bare point in the air beside its substation (12/27/2026, outside review). Now a last
  // tower stands there, each line hangs from an arm of its own and comes down to a post of the substation's gantry; a line that comes round from
  // the far side goes straight from its last tower to its post. Arms: km to the side of the tower's middle and up; posts: shares of the gantry's length.
  const ARMS = [[], [[1.6, 5.3]], [[-1.6, 5.3], [1.6, 5.3]], [[-1.6, 5.3], [.5, 3.8], [1.6, 5.3]], [[-1.6, 5.3], [-1, 3.8], [1, 3.8], [1.6, 5.3]], [[-1.6, 5.3], [-1, 3.8], [-.4, 3.8], [1, 3.8], [1.6, 5.3]]];
  const POSTS = [[], [0], [-.24, .24], [-.48, 0, .48], [-.48, -.24, .24, .48], [-.48, -.24, 0, .24, .48]];
  const landLines = () => {
    for (const home of new Set(strung.map(l => l.home).filter(Boolean))) {
      const bus = busAt.get(home), lines = strung.filter(l => l.home === home); if (!bus) continue;
      const last = l => l.anchors[l.anchors.length - 2], meet = lines[0].anchors[lines[0].anchors.length - 1];
      const byZ = list => list.sort((a, b) => last(a)[2] - last(b)[2]), west = byZ(lines.filter(l => last(l)[0] <= meet[0])), east = byZ(lines.filter(l => last(l)[0] > meet[0]));
      const posts = POSTS[Math.min(5, lines.length)], post = i => [bus.x, bus.y, bus.z + posts[Math.min(i, posts.length - 1)] * bus.d];
      if (west.length) towerMatrices.push(mtx(meet[0], 0, meet[2], Math.PI / 2));
      west.forEach((l, i) => { const [side, up] = ARMS[Math.min(5, west.length)][Math.min(i, 4)]; l.anchors.splice(-1, 1, [meet[0], up, meet[2] + side], post(i)); l.sags.push(0.12); l.dim = [[meet[0], meet[2]], bus.x]; });
      east.forEach((l, i) => { l.anchors.splice(-1, 1, post(west.length + i)); });
    }
    for (const { anchors, count, trail, sags, dim } of strung) {
      const path = [anchors[0]];
      for (let j = 1; j < anchors.length; j++) {
        const p = anchors[j - 1], q = anchors[j];
        for (let k = 1; k <= 4; k++) { const u = k / 4; path.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - sags[j] * Math.sin(u * Math.PI), p[2] + (q[2] - p[2]) * u]); }
      }
      const f = flow(path, 'hv', { count, speed: 160, size: 1.4, trailR: .38, trailK: 0.45, trail });
      // the last few km, where all of a campus's lines run side by side, are drawn fainter: at full strength they pile up into one white glare over the yard
      if (dim) { const [[mx, mz], bx] = dim; f.fade = v => (Math.abs(v.z - mz) < 4 && v.x > mx - 3 && v.x < bx + .5 ? 1 - .72 * THREE.MathUtils.smoothstep(v.x, mx - 3, mx) : 1); }
      flows.push(f); power.add(f.group);
    }
  };
  const farmEdge = (px, pz, pts, to = H) => {
    let best = null, d = Infinity;
    for (const [ox, oz] of pts) { const e = Math.hypot(px + ox - to[0], pz + oz - to[1]); if (e < d) { d = e; best = [px + ox, pz + oz]; } }
    const ux = (to[0] - best[0]) / d, uz = (to[1] - best[1]) / d;
    return [best[0] + ux * (WIND_R + 4), best[1] + uz * (WIND_R + 4)]; // just outside the rotor, toward the campus
  };
  // the array's line leaves from the inverter skid nearest the campus, out through the ring road
  const arrayEdge = (px, pz) => {
    let best = null, d = Infinity;
    for (const [ox, oz] of solar.skids) { const e = Math.hypot(px + ox - H[0], pz + oz - H[1]); if (e < d) { d = e; best = [ox, oz]; } }
    const ex = Math.sign(H[0] - px) * (solar.W / 2 + 2), ez = Math.sign(H[1] - pz) * (solar.L / 2 + 2);
    // step outside the array along whichever axis the campus lies farther along
    return Math.abs(H[0] - px) / solar.W > Math.abs(H[1] - pz) / solar.L ? [px + ex, pz + best[1]] : [px + best[0], pz + ez];
  };
  const round = [0, 0];                                                // lines round the campus, north and south
  plants.forEach(([px, pz, kind], i) => {
    const from = kind === 'gas' ? [px + 16 * Math.cos(GAS_RY) + 3 * Math.sin(GAS_RY), pz - 16 * Math.sin(GAS_RY) + 3 * Math.cos(GAS_RY)]
      : kind === 'nuclear' ? [px + 55, pz + 12]                         // gas and nuclear lines leave from their switchyard gantries
      : kind === 'wind' ? farmEdge(px, pz, windAt)                      // the wind farm's from the turbine nearest the campus,
      : kind === 'solar' ? arrayEdge(px, pz) : [px, pz];                // the solar array's from the skid nearest the campus
    let pts = routeAshore(from, [HG[0], HG[2]], 60, 100 + i).map(p => [p[0], 6, p[2]]);
    // a line arriving from the far side swings around the plinth to the gantry instead of crossing the roofs
    const overCampus = pts.some(([x, , z]) => Math.abs(x - H[0]) < 19 && Math.abs(z - H[1]) < 16);
    if (overCampus) {
      // a second one on the same side keeps a wider way round, so their towers never stand in one another
      const side = Math.sign(from[1] - H[1]) || 1, n = round[side > 0 ? 1 : 0]++, via = [H[0] - 22 - 8 * n, H[1] + side * (26 + 16 * n)];
      pts = [...routeAshore(from, via, 60, 100 + i).map(p => [p[0], 6, p[2]]), [HG[0] - 4 - 5 * n, 6, HG[2] + side * 10], [HG[0], 6, HG[2]]];
    }
    // a farm's and an array's line leave from a tower of their own: its insulator holds the line's first point
    if (kind === 'wind' || kind === 'solar') { const [p, q] = pts, ry = Math.atan2(q[0] - p[0], q[2] - p[2]), k = p[1] / 5.3; towerMatrices.push(mtx(p[0] - 1.6 * k * Math.cos(ry), 0, p[2] + 1.6 * k * Math.sin(ry), ry, k)); }
    hvLine(pts, 18, { home: gkey(...H) });
  });
  // Remote campus lines: each leaves a drawn source's line gantry and lands on a campus gantry, through the
  // substation's two gantries when it comes from the grid. Their paths are illustrative, not surveyed lines. The
  // ribbon overlay already draws each route, so these short lines skip the tube trail (one draw each, not two).
  const lift = ([x, z], y = 6) => [x, y, z];
  const leaves = (q, s) => {                                           // where a source's line leaves it
    if (q.kind === 'wind') return null;
    const at = local(q.x, q.z, q.ry, s);
    return q.kind === 'nuclear' ? at(55, 12) : at(16, 3);             // the switchyard gantry of each plant symbol
  };
  remote.forEach(({ G, at: home, onsite, sub, grid }, i) => {
    const end = [G[0], G[1], G[2]], gz = [G[0], G[2]];
    onsite.forEach((q, j) => {
      const from = leaves(q, REMOTE_SCALE[q.kind]);
      const pts = route(from, gz, 8, 300 + i * 7 + j).map(r => [r[0], 6, r[2]]);
      pts[pts.length - 1] = end;
      hvLine(pts, 5, { trail: false, home });
    });
    if (!sub) return;
    const ss = REMOTE_SCALE.sub, at = local(sub.x, sub.z, sub.ry, ss), gIn = lift(at(-9.5, 0), 6.5 * ss), gOut = lift(at(9.5, 0), 6.5 * ss);   // under the gantry beam (at 7), on its insulators
    const out = route([gOut[0], gOut[2]], gz, 10, 340 + i).map(r => [r[0], 6, r[2]]); out[0] = gOut; out[out.length - 1] = end;
    grid.forEach((q, j) => {
      const from = q.kind === 'wind' ? farmEdge(q.x, q.z, remoteWind, [gIn[0], gIn[2]]) : leaves(q, REMOTE_SCALE[q.kind]);
      const inn = route(from, [gIn[0], gIn[2]], 14, 320 + i * 7 + j).map(r => [r[0], 6, r[2]]); inn[inn.length - 1] = gIn;
      // the first plant's line runs on through the yard to the campus; a second one ends at the substation
      if (j === 0) hvLine(null, 7, { legs: [inn, [gIn, gOut], out], trail: false, home });
      else hvLine(inn, 5, { trail: false });
    });
  });
  landLines();
  // the towers stand only where their wires are drawn: the heat layer keeps the plants but not the lines
  let pylons;
  if (authored) power.add(pylons = acrossAssetInstances('GRID_PYLON', towerMatrices));
  else {
    const tb = new Builder(); tb.cyl(0.6, 6, MAT.galv, 0, 3, 0, 5); tb.box(4, 0.4, 0.4, MAT.galv, 0, 6, 0);
    power.add(pylons = tb.instance(towerMatrices));
  }

  // ---------- data layer: DWDM routes to the two nearest other campuses ----------
  const near = others.map(p => ({ p, km: greatCircleKm(here, p.site) })).sort((a, b) => a.km - b.km).slice(0, 2);
  const huts = [];
  let longest = null;
  // each line terminal sits on the east edge of its campus plinth; the route ends at a lit fiber-entrance vault
  // on the terminal's outer wall rather than at the campus center
  const terminalAt = ([x, z], k, side = 1) => [x + side * (Math.max(edgeAt.get(gkey(x, z))?.[0] ?? 0, 17 * k) + 5.4), z - 6 * k];
  // a far campus's terminal stands on the side its route arrives from, so the fiber reaches its vault without
  // crossing the building (east of the campus for a route from the east, west for one from the west)
  const farSide = B => (H[0] >= B[0] ? 1 : -1);
  const vaultAt = (t, north = false, side = 1) => north ? [t[0], t[1] - 5.3] : [t[0] + 5.3 * side, t[1]];
  // This campus takes its two routes through two terminals on different sides of its plinth, as the campus level draws
  // its two fiber entrances (diverse entrances, at least 20 m apart: VA OIT telecom infrastructure standard after
  // TIA-942). The northernmost route leaves by the north terminal, the other by the east one; the west side is the
  // grid's (the substation and the incoming lines).
  const HT = terminalAt(H, 1), HN = [H[0] + 6, H[1] - (Math.max(edgeAt.get(gkey(H[0], H[1]))?.[1] ?? 0, 16) + 5)];
  const northFirst = near.map(({ p }, i) => [world(p.site.lon, p.site.lat)[1], i]).sort((a, b) => a[0] - b[0])[0]?.[1];
  const homeFor = i => near.length > 1 && i === northFirst ? { t: HN, north: true } : { t: HT, north: false };
  near.forEach(({ p, km }, i) => {
    const B = drawnAt(p), bs = farSide(B), BT = terminalAt(B, 0.85, bs), home = homeFor(i);
    // near the ground: long-haul fiber runs in buried conduit and enters each amplifier hut, rather than overhead
    const pts = route(vaultAt(home.t, home.north), vaultAt(BT, false, bs), Math.min(160, km * 0.12), 7 + i * 10).map(q => [q[0], 1.25, q[2]]);
    const L = polyLen(pts);
    // Screen-width cartographic overlay, not a physical cable diameter. The public geographic
    // endpoints, representative wandering path and directional elevations stay unchanged.
    const ink = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p))),
      new THREE.LineBasicMaterial({ color: 0xffcf66, transparent: true, opacity: .72, depthTest: false, depthWrite: false }));
    ink.name = 'Regional fiber route annotation'; ink.renderOrder = 3; data.add(ink);
    const routeDistance = p => Math.sqrt(pts.reduce((m, q) => Math.min(m, (p.x - q[0]) ** 2 + (p.y - q[1]) ** 2 + (p.z - q[2]) ** 2), Infinity));
    for (const dir of [1, -1]) {
      const pp = dir > 0 ? pts : [...pts].reverse().map(q => [q[0], q[1] + 1.5, q[2]]);
      // the fiber enters each in-line amplifier hut on its route (see above), so it passes through them on purpose
      const f = flow(pp, 'dci', { count: Math.round(L / 22), speed: 240, size: 1.4, k: 1.7, trailR: 0.38, trailK: 0.4, audit: { through: /MAP_HUT|HUT_SITE/, why: 'the fiber runs through each in-line amplifier hut' } });
      // Keep a readable moving map symbol at long range, without a huge marker
      // covering an amplifier shelter when the user inspects it close up.
      // Drawn over everything from far off, a symbol on a map; within about 300 km the scene is a place, so the pulses go
      // behind walls and into the huts, and the hairline hands over to the fiber's own ribbon.
      const advance = f.update.bind(f), midpoint = new THREE.Vector3(...pointAt(pts, L / 2));
      f.update = (t, projection) => {
        f.size = projection ? Math.max(.65, Math.min(5, projection.position.distanceTo(midpoint) * projection.worldPerPixelAtUnit * 1.65)) : 1.4;
        const near = projection ? routeDistance(projection.position) : Infinity;
        f.mesh.material.depthTest = near < 320;
        if (dir > 0) { ink.material.opacity = .72 * THREE.MathUtils.smoothstep(near, 260, 420); ink.visible = ink.material.opacity > .01; }
        advance(t, projection);
      };
      f.mesh.material.depthTest = false; f.mesh.renderOrder = 4;
      dataFlows.push(f); data.add(f.group);
    }
    for (let d = 80; d < L - 20; d += 80) huts.push(pointAt(pts, d));
    const mid = pointAt(pts, L / 2);
    // the route itself is invented, so round the distance and read the label as an estimate, not a
    // surveyed span; ms is one-way propagation only (no equipment, routing or queuing), at the same
    // ≈4.9 µs/km assumption used elsewhere, computed from the rounded km so the two numbers agree
    const kmR = Math.round(L / 10) * 10;
    const lab = labelSprite(`≈ ${kmR.toLocaleString('en-US')} km · ≈ ${(kmR * 0.0049).toFixed(1)} ms one way`);
    lab.position.set(mid[0], 40, mid[2]); lab.visible = false; data.add(lab); caption(lab, data, { route: true, priority: 2 - i });   // the nearer route places first
    if (!longest || L > longest.L) longest = { L, mid, B };
  });
  if (authored) {
    data.add(acrossSymbolInstances('MAP_HUT', huts.map(p => mtx(p[0], 0, p[2]))));
    data.add(acrossAssetInstances('HUT_SITE', huts.map(p => mtx(p[0], 0, p[2]))));
  } else {
  const hut = new Builder();
  // Representative shelter envelope, raised plinth and service door: no extra amplifier stages.
  rbox(hut, 6, 3, 4, MAT.beige, 0, 1.5, 0, { r: .16 });
  hut.slab(6.5, .25, 4.5, MAT.concreteDark, 0, 0, 0);
  hut.slab(6.4, .22, 4.4, iconTrim, 0, 3, 0);
  hut.box(1.2, 2.3, .05, MAT.darkSteel, 1.5, 1.35, 2.03);
  hut.box(.1, .45, .08, iconTrim, 1.88, 1.45, 2.08);
  for (let y = .65; y < 2.5; y += .25) hut.box(1.9, .09, .1, iconRoof, -1.35, y, 2.02);
  hut.cyl(.3, 8, MAT.galv, 3.5, 4, 0, 6);
  hut.cyl(.16, .14, glowMat('#ffd35c', 1.4), 2.4, 3.3, 1.5, 10);
  data.add(hut.instance(huts.map(p => mtx(p[0], 0, p[2]))));
  }
  const farTerminals = near.map(({ p }) => { const B = drawnAt(p), bs = farSide(B); return { t: terminalAt(B, 0.85, bs), ry: bs < 0 ? Math.PI : 0 }; });
  const terminals = [HT, ...(near.length > 1 ? [HN] : []), ...farTerminals.map(f => f.t)];
  // the north terminal is the east one turned a quarter, so its vault faces north toward its route
  const homeCount = near.length > 1 ? 2 : 1;
  const terminalMatrices = terminals.map(([x, z], i) => mtx(x, 0, z, i === 1 && homeCount === 2 ? Math.PI / 2 : i >= homeCount ? farTerminals[i - homeCount].ry : 0));
  scene.userData.campusTerminals = { east: HT, north: near.length > 1 ? HN : null, diverse: near.length > 1 };
  // gold carries the data layer's color onto the building: the terminal's own crown fixture (MAP_TERMINAL) and
  // the vault the fiber enters by (TERMINAL_TRIM)
  if (authored) data.add(acrossAssetInstances('TERMINAL_TRIM', terminalMatrices));
  if (authored) data.add(acrossSymbolInstances('MAP_TERMINAL', terminalMatrices));
  else {
    const lt = new Builder(); lt.slab(8, 4, 6, MAT.white, 0, 0, 0); lt.slab(8.4, 0.4, 6.4, glowMat('#ffd35c', 0.9), 0, 4, 0);
    data.add(lt.instance(terminalMatrices));
  }

  if (authored) scene.userData.blenderAcross = {
    completePhysicalGeometry: true, sources: ['across-infrastructure.glb', 'campus-catalog.glb'],
    representative: true, scale: 'Geographic positions follow public map data; facility symbols and heights are exaggerated.',
    runtimeExceptions: ['animated signal and city markers', 'geographic data texture', 'captions and selection', 'sky and plume effects', 'authored rotor motion'],
  };

  const viewport = new THREE.Vector2();
  // the page's overlays inside the view: numbered pins (circle and label), the title block, layer switch, buttons, hint,
  // and the legend (on a phone it stands four lines tall, above the strip every caption already keeps clear of)
  const OVERLAYS = '#pins .pin .num, #pins .pin .lbl, #pins .pin-group, #view .hud.tl, #view .hud.tr, #view .hud.br, #view .present-launch, #hud-btns .btn, #view .hint';
  const reservedBoxes = canvas => {
    if (typeof document === 'undefined' || !document.querySelectorAll || !canvas?.getBoundingClientRect) return [];
    const c = canvas.getBoundingClientRect(), out = [];
    for (const el of document.querySelectorAll(OVERLAYS)) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || getComputedStyle(el).visibility === 'hidden') continue;
      out.push([r.left - c.left - 3, r.top - c.top - 3, r.right - c.left + 3, r.bottom - c.top + 3]);
    }
    return out;
  };
  // each numbered pin's name on screen, by part id: a campus's power tag reads on from its own name. Where the page
  // draws no name (a phone shows the numbers alone, styles.css; a name hidden for want of room shows on hover) there
  // is no tag either: beside a bare number among other numbers it floated loose (phone captures, 12/12/2026), and the
  // campus's card carries the figure. null without a page (the tests).
  const pinNames = canvas => {
    if (typeof document === 'undefined' || !document.querySelectorAll || !canvas?.getBoundingClientRect) return null;
    const out = new Map(), c = canvas.getBoundingClientRect();
    for (const el of document.querySelectorAll('#pins .pin')) {
      const lbl = el.querySelector('.lbl'), r = lbl?.getBoundingClientRect();
      if (!r || r.width < 1 || r.height < 1 || getComputedStyle(lbl).visibility === 'hidden') continue;
      out.set(el.dataset.id, [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top]);
    }
    return out;
  };
  scene.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getSize(viewport);
    paintRoofs(roofs, Math.min(...pads.map(c => Math.hypot(camera.position.x - c.x, camera.position.y, camera.position.z - c.z))));
    layoutMapCaptions(mapCaptions, camera, viewport.x, viewport.y, state.selected, reservedBoxes(renderer.domElement), state.mode, pinNames(renderer.domElement));
  };

  const [hx, hz] = H, h0 = huts[3] || huts[0] || [hx, 3, hz], R0 = near[0] ? world(near[0].p.site.lon, near[0].p.site.lat) : [hx + 300, hz];
  const view = (x, z, d = 200) => ({ pos: [x + d * 0.3, d * 0.9, z + d * 1.1], target: [x, 0, z] });
  const siteSpots = Object.fromEntries(others.map(p => { const [x, z] = world(p.site.lon, p.site.lat); return [placeKey(p), { pos: [x, 12, z], view: view(x - 15, z, 300) }]; }));
  // The overview frames every numbered campus (round-2 review: Abilene and Hyperion sat off the frame): centred on
  // their extent, along the same viewing direction, pulled back as far as the widest spread needs (1,250 m of map
  // across at the authored distance, plus a margin for the title and buttons).
  const spread = [[hx, hz], ...Object.values(siteSpots).map(v => [v.pos[0], v.pos[2]])];
  const [x0, x1] = [Math.min(...spread.map(p => p[0])), Math.max(...spread.map(p => p[0]))];
  const [z0, z1] = [Math.min(...spread.map(p => p[1])), Math.max(...spread.map(p => p[1]))];
  // +300 on z: room under the spread for the key hint at the foot of the view (round-5 review: Abilene sat behind it at 1280x720)
  const fitK = Math.max(1, (x1 - x0 + 300) / 1250, (z1 - z0 + 560) / 1000), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 + 40;
  const built = {
    scene, flows, dataFlows, heatFlows, layers: { power, data }, powerDraw, powerDrawSoft: 12,
    look: { exposure: 1.45, bloom: 0.42, bloomRadius: 0.08, threshold: 0.92, ao: 0, env: 'night', envIntensity: 0.5 },
    // `fit` (round-3 review): a tall phone canvas pulls back along the same line until the spread is as wide as on a
    // desktop canvas (aspect 1.25), so all eleven campuses stay in frame; wider canvases keep the authored distance
    camera: { pos: [cx - 160 * fitK, 1250 * fitK, cz + 1360 * fitK], target: [cx, 0, cz], near: 1, far: 30000, min: 60, max: Math.max(6000, 4500 * fitK),
      fit: { aspect: 1.25, fov: 35, minScale: 1 } },
    // the data layer is about this campus's routes to its two nearest neighbours, so it keeps the closer authored
    // framing: pulled back to fit all eleven campuses, the routes shrank to a few pixels under the pins
    cameraByMode: { data: { pos: [hx - 220, 1250, hz + 1560], target: [hx - 60, 0, hz + 200] } },
    hotspots: {
      grid: { pos: [(plants[1][0] + hx) / 2, 12, (plants[1][1] + hz) / 2], view: view((plants[1][0] + hx) / 2, (plants[1][1] + hz) / 2, 700) },
      plants: { pos: [plants[0][0] + 5 * Math.cos(GAS_RY) - 7 * Math.sin(GAS_RY), 24, plants[0][1] - 5 * Math.sin(GAS_RY) - 7 * Math.cos(GAS_RY)], view: view(plants[0][0] + 2, plants[0][1] - 4, 95) },
      home: { pos: [hx, 10, hz], mapNamed: true, view: view(hx - 8, hz, 130) },          // close enough that the lit halls and substation fill the frame
      carbon: (() => { const c = CENTROID[(site || DEFAULT_PLACE).state] || [hx, hz]; return { pos: [c[0], 34, c[1]], view: { pos: [c[0], 1300, c[1] + 1100], target: [c[0], 0, c[1]] } }; })(),
      ...siteSpots,
    },
    heatHotspots: {
      climate: { pos: [hx - 300, 12, hz + 200], view: { pos: [hx - 300, 1400, hz + 1500], target: [hx - 300, 0, hz] } },
      home: { pos: [hx + 2, 12, hz + 6], mapNamed: true, view: view(hx, hz + 6, 150) },
    },
    dataHotspots: {
      dci: { pos: [HT[0], 8, HT[1]], view: view(HT[0] - 6, HT[1], 110) },
      ila: { pos: [h0[0], 9, h0[2]], view: view(h0[0], h0[2], 60) },
      route: { pos: [longest?.mid[0] ?? hx, 60, longest?.mid[2] ?? hz], view: { pos: [(longest?.mid[0] ?? hx) - 100, 900, (longest?.mid[2] ?? hz) + 900], target: [longest?.mid[0] ?? hx, 0, longest?.mid[2] ?? hz] } },
      remote: { pos: [R0[0], 10, R0[1]], view: view(R0[0] - 10, R0[1], 340) },
      home: { pos: [hx - 40, 10, hz + 40], mapNamed: true, view: view(hx, hz, 220) },
    },
    update(t, dt) {
      ground.update(state.mode, dt); pylons.visible = (state.mode ?? 'power') === 'power'; earth.userData.follow(built.powerGlow);
      plumeUpdates.forEach(u => u(t)); if (turbines) turbines.update(t);
      const on = (t % 2) < 0.45 ? 1 : 0.12; beacons.forEach(b => { b.m.emissiveIntensity = b.k * on; });
    },
  };
  attachFlowRibbons(built, { width: 2.4, glow: 4.6, brightness: 2.3, mobile: quality.mobile });
  // over the campuses' graded ground (across-pads.js), whose soft edge reaches under the lines that land there
  built.flowRibbons?.root?.traverse(o => { if (o.renderOrder) o.renderOrder += 2; });
  return built;
}
