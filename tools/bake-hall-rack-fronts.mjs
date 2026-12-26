// Bakes the data hall's compute rack fronts from the website's own rack level (scene 3), so a cabinet seen from the
// cold aisle shows the same trays, shelves and switches the visitor finds one level down. src/scenes/hall-rack-fronts.js
// loads what this writes; the hall keeps its painted face (hall-rack-face.js) where the pictures are missing.
//
//   npx vite --host 127.0.0.1 --port 5173          (the page this reads; any port, name it with base=)
//   node tools/bake-hall-rack-fronts.mjs [gens=gb200,gb300,rubin,h100] [base=http://127.0.0.1:5173] [check=<folder>]
//   out=<folder> writes the pictures and the LED list there instead of into the repo (a trial run that ships nothing).
//
// What it does, per generation, in a headless browser on the live page:
//   1. Opens the rack level and looks straight at the cabinet's front through an orthographic camera cropped to the
//      face plane hall.js draws (hall-rack-face.js FACE / FACE_H100: the body less 6 cm, 5 cm above the floor to the top).
//   2. Hides what does not belong on a cabinet front: the flows and their halos, every printed label (rail numbers,
//      cage numbers, lead tags and the DGX H100 bezel's wordmark, so no vendor's name or mark is baked), the studio,
//      the tray pulled for inspection, and the patch fibers with their brackets (the hall draws those itself, in front
//      of the face). Anything else see-through is left out too and listed in the run's output.
//      The blue management leads too, on the desktop's pictures of the three generations whose fronts the hall dresses
//      (hall-rack-fibers.js draws one cord a tray in front of the face, and a lead baked flat behind it showed twice
//      from any slant). What the hall does not draw stays: each lead's rise from the management switch into the brush
//      strip above it and its run to the strip's right end, where the hall's harness turns in. Phones draw no cords of
//      their own, so their pair keeps every lead. cords=all bakes the desktop's with every lead, as before 12/23/2026.
//   3. Renders five passes by swapping materials: base color, normals (camera space is the face's tangent space),
//      height above the face, emissive color (every status LED lit steady) and roughness/metalness.
//      2x2 supersampled with 4x multisampling, into half-float targets.
//   4. Seats the pulled trays: renders again with the camera moved one tray (NVL72) or one server (DGX H100) and copies
//      those rows over the two open slots, so the slot shows its seated neighbour of the same kind.
//   5. Shades the color with ambient occlusion computed from the height pass (horizon scan, biased to light from
//      above), and writes color and normal (WebP) and glow (PNG) at 1024 x 2048, roughness/metalness (WebP) at
//      512 x 1024, and a 512 x 1024 color and glow pair for phones.
//   6. Lights the LEDs the tray faces print: rack.js paints each lit indicator on a tray's face (a storage sled's light
//      pipe, a switch port's link LEDs) in one green or one amber, as plain color, so the emissive pass alone leaves
//      every compute tray dark. Those texels go into the glow map too.
//   7. Lists where the glow map has a lit green LED on a compute tray, a switch tray or a DGX server, and writes the list
//      to src/scenes/hall-rack-front-leds.js: hall.js sets its few blinking LEDs on those, so each blinks an LED the
//      picture really shows.
//   8. Draws each light in the glow map about 2 mm larger all round, with a soft edge (ledgrow=0 leaves them as they stand).
// The layout numbers come from the site's own modules (nvl72-layout.js, dgx-h100-layout.js, hall-rack-face.js); bump
// VERSION in src/scenes/hall-rack-fronts.js after a rebake so browsers fetch the new pictures.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { U, RACK, ROWS, LAYOUT, SHELVES_BOTTOM, SHELVES_TOP, trayY, rowH, PULLED, SWITCH_PULLED } from '../src/scenes/nvl72-layout.js';
import { DGX_RACK, dgxUnitY } from '../src/scenes/dgx-h100-layout.js';
import { FACE, FACE_H100 } from '../src/scenes/hall-rack-face.js';
import { SWITCH_ROW, BRUSH_ROW } from '../src/scenes/rack-mgmt-plan.js';
import { FIBER_SET } from '../src/scenes/hall-rack-fiber-plan.js';

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter(a => a.includes('=')).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const gens = (opt.gens || args.find(a => !a.includes('=')) || 'gb200,gb300,rubin,h100').split(',');
const base = (opt.base || process.env.IFX_BASE || 'http://127.0.0.1:5173').replace(/\/$/, '');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = opt.out ? resolve(opt.out) : resolve(root, 'public/textures/hall');
const ledFile = opt.out ? resolve(opt.out, 'hall-rack-front-leds.js') : resolve(root, 'src/scenes/hall-rack-front-leds.js');
const checkDir = opt.check ? resolve(opt.check) : null;

const PX = 1024, PY = 2048;
/** What one generation's bake needs: the face rectangle, the cabinet front's depth, and the rows to seat. A seat is a
 *  band of the face (y0..y1, and x0..x1 where it is not the whole width) redrawn from `shift` meters up the cabinet. */
function plan(gen) {
  if (gen === 'h100') {
    const [, , pulled, donor] = DGX_RACK.units;                       // the pulled server (U22) and the closed one above it (U30)
    return {
      w: FACE_H100.w, y0: FACE_H100.bottom, y1: FACE_H100.top, front: DGX_RACK.cabinet.D / 2, tone: 'site',
      seats: [{ what: 'the pulled server', shift: dgxUnitY(donor) - dgxUnitY(pulled), y0: dgxUnitY(pulled), y1: dgxUnitY(pulled) + DGX_RACK.SU }],
      bands: DGX_RACK.units.map(u => ({ y0: dgxUnitY(u), y1: dgxUnitY(u) + DGX_RACK.SU })),   // a blinking LED may sit on any server
      // the management switch's leads run past the rail into the cabinet's side, where the picture's black ground left
      // one hanging as a loose end: they are kept as far as the rail's outer edge
      keepCords: [{ x0: -FACE_H100.w / 2, x1: 0.357 * FACE_H100.w, y0: dgxUnitY(donor) + DGX_RACK.SU, y1: dgxUnitY(donor) + DGX_RACK.SU + 0.1 }],
    };
  }
  // both pulled trays take the tray one row below: the same kind, seated
  const row = (what, i) => ({ what, shift: trayY(i - 1, gen) - trayY(i, gen), y0: trayY(i, gen) - U / 2, y1: trayY(i, gen) + U / 2 });
  const seats = [row('the pulled compute tray', PULLED), row('the pulled NVLink switch tray', SWITCH_PULLED)];
  if (gen === 'rubin' && opt.rubintop !== 'site') {
    // Vera Rubin's upper shelf group. nvl72-layout.js puts two 3RU shelves there (rows 31-34, U39-U44), as in the lower
    // group (rows 0-3, U4-U9), but the rack level draws one 3RU shelf across the middle of the six units with a 1U row of
    // supplies above it and an empty shell below. The hall's front follows the layout record: the upper group is redrawn
    // from the lower one, between the rails only, so the management leads that pass down its right side stay.
    // rubintop=site bakes what the rack level shows instead.
    const lower = trayY(ROWS.lowerCompute - SHELVES_BOTTOM, gen) - rowH(0, gen) / 2, upper = trayY(ROWS.topShelfFirst, gen) - rowH(ROWS.topShelfFirst, gen) / 2;
    seats.push({ what: "the upper shelf group (from the lower group, by the layout record)", shift: lower - upper, y0: upper, y1: upper + SHELVES_TOP * rowH(ROWS.topShelfFirst, gen), x0: -0.2235, x1: 0.2235 });
  }
  // tone=site keeps the rack level's own champagne
  // a blinking LED may sit on any compute or NVLink switch tray (the shelves' and the management switches' stay steady)
  const bands = LAYOUT.flatMap((kind, i) => kind === 'compute' || kind === 'switch' ? [{ y0: trayY(i, gen) - U / 2, y1: trayY(i, gen) + U / 2 }] : []);
  // the part of the management leads the hall's own cords do not draw: from the top management switch's ports up into the
  // brush strip and along it, as far as x 0.2 (hall-rack-fiber-plan.js: the hall's harness turns into the face at 0.21 to 0.22)
  const keepCords = [{ x0: -FACE.w / 2, x1: 0.2, y0: trayY(SWITCH_ROW, gen) - rowH(SWITCH_ROW, gen) / 2, y1: trayY(BRUSH_ROW, gen) + rowH(BRUSH_ROW, gen) / 2 }];
  return { w: FACE.w, y0: FACE.bottom, y1: FACE.top, front: RACK.D / 2, tone: opt.tone === 'site' ? 'site' : 'aisle', seats, bands, keepCords };
}

// ---- runs in the page ----
async function bakeInPage(o) {
  const T = window.ifx.THREE, R = window.ifx.renderer(), scene = window.ifx.built[3].scene;
  const { PX, PY, SS, w: W, y0: Y0, y1: Y1, front: FRONT, seats, fibers, keepCords = [] } = o;
  const HX = PX * SS, HY = PY * SS, CAMZ = 10, NEAR = 0.09, FAR = 0.3;
  const log = [];
  const cam = new T.OrthographicCamera(-W / 2, W / 2, Y1, Y0, CAMZ - (FRONT + NEAR), CAMZ - (FRONT - FAR));
  cam.position.set(0, 0, CAMZ);

  // --- what is drawn ---
  const cabling = /Optical patch cable jacket|MPO cable tag sleeve|MPO APC connector boot|Cable manager steel|Hook-and-loop cable strap/i;
  const never = /Studio|contact shadow|Power draw|pulled \(the tray level/i;
  const mgmtLead = o.dgx ? /Management patch lead/ : /Management patch lead \(RJ45/;   // rack-mgmt.js: the leads' jackets and their plugs' boots
  const label = q => { const m = Array.isArray(q.material) ? q.material[0] : q.material; let chain = ''; for (let a = q.parent; a; a = a.parent) chain += ' < ' + (a.name || ''); return `${q.name || '(unnamed)'} | ${m?.name || '(unnamed)'}${chain}`; };
  const box = new T.Box3(), size = new T.Vector3();
  const isBlinker = q => {
    const m = q.material;
    if (!q.isInstancedMesh || !q.instanceColor || !m.isMeshBasicMaterial || m.transparent) return false;
    q.geometry.computeBoundingBox(); q.geometry.boundingBox.getSize(size);
    return Math.max(size.x, size.y, size.z) <= 0.03;                 // fx.js blinkers(): small cubes with a color each
  };
  const drawn = [], saved = [], left = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(q => {
    if (!(q.isMesh || q.isLine || q.isPoints || q.isSprite)) return;
    saved.push([q, q.visible, q.material, q.instanceColor]);
    const name = label(q), mats = Array.isArray(q.material) ? q.material : [q.material];
    let why = null;
    if (!q.isMesh || q.isReflector) why = 'not a solid';
    else if (q.userData.printed) why = 'printed label';
    else if (never.test(name)) why = 'studio, overlay or the pulled tray';
    else if (!fibers && cabling.test(name)) why = 'patch fibers and their brackets (the hall draws them)';
    else if (mats.some(m => m.isShaderMaterial)) why = 'effect';
    else if (mats.some(m => m.isMeshBasicMaterial) && !isBlinker(q)) why = 'flow or overlay (unlit)';
    else if (mats.some(m => m.transparent)) why = 'see-through';
    let vis = true; for (let a = q; a; a = a.parent) if (!a.visible) vis = false;
    if (why || !vis) {
      q.visible = false;
      // only what would have shown in the frame is worth a line
      if (why && vis && q.isMesh) {
        box.setFromObject(q);
        if (box.max.z > FRONT - FAR && box.min.z < FRONT + NEAR && box.max.x > -W / 2 && box.min.x < W / 2 && box.max.y > Y0 && box.min.y < Y1) { if (!left.has(why)) left.set(why, new Set()); left.get(why).add(q.name || mats[0]?.name || '(unnamed)'); }
      }
      return;
    }
    drawn.push({ q, blinker: isBlinker(q), src: q.material });
  });
  for (const [why, names] of left) log.push(`left out  ${why}: ${names.size > 8 ? `${names.size} meshes` : [...names].join(', ')}`);
  // the management leads: drawn only inside keepCords when the hall draws the cords itself (o.cords false)
  const leads = o.cords ? [] : drawn.filter(d => mgmtLead.test(label(d.q))).map(d => d.q);
  const showLeads = on => { for (const q of leads) q.visible = on; };
  showLeads(false);
  if (leads.length) log.push(`left out  the management leads (${leads.length} mesh${leads.length > 1 ? 'es' : ''}), kept ${o.dgx ? 'as far as the rail' : 'from the switch to the brush strip: the hall draws the rest itself'}`);
  if (o.list) {   // list=1: every material that lands in the frame, to check a new generation's names against the lists here
    const seen = new Map();
    for (const d of drawn) {
      box.setFromObject(d.q);
      if (!(box.max.z > FRONT - FAR && box.min.z < FRONT + NEAR && box.max.x > -W / 2 && box.min.x < W / 2 && box.max.y > Y0 && box.min.y < Y1)) continue;
      for (const m of Array.isArray(d.src) ? d.src : [d.src]) seen.set(m.uuid, `drawn     ${(m.name || '(unnamed)').padEnd(44)} #${m.color ? m.color.getHexString() : '------'} ${m.map ? 'map' : '   '} rough ${(m.roughness ?? 1).toFixed(2)} metal ${(m.metalness ?? 0).toFixed(2)}  z ${box.min.z.toFixed(3)}..${box.max.z.toFixed(3)}`);
    }
    log.push(...[...seen.values()].sort());
  }

  // --- the passes: one stand-in material per source material and pass ---
  const depthMat = side => new T.ShaderMaterial({
    side, fog: false, uniforms: { base: { value: CAMZ - FRONT + FAR } },
    vertexShader: 'varying float vD;\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\nvD = -mvPosition.z;\n}',
    fragmentShader: 'uniform float base;\nvarying float vD;\nvoid main() { gl_FragColor = vec4(base - vD, 0.0, 0.0, 1.0); }',
  });
  const flat = (color, map, m) => new T.MeshBasicMaterial({ color, map: map || null, side: m.side, vertexColors: !!m.vertexColors && map !== false, alphaTest: m.alphaTest || 0, fog: false, toneMapped: false });
  // tone 'aisle': the tray metal without the gold, as the Unreal build's cold aisle settled it (if_unreal_59
  // Tools/if_build/ue_if_aisle.py greyed(), the same numbers, in linear light): a warm plain color keeps 22 % of its
  // saturation at 74 % of its value, champagne #958a73 becoming #7d7972. The compute and NVLink trays' printed faces
  // (rack.js prints them on the materials named "Physical 1" to "Physical 4": shelf, compute, NVLink, management) are
  // toned texel by texel after the passes, where the print is warm (isPrint marks them in the roughness pass's spare
  // channel); Unreal tinted the whole print 1 : 1.18 : 1.92, which turns this print's dark sleds navy.
  // In the hall, saturated color is kept for what the site keys: fiber yellow, management blue, APC green.
  const isPrint = m => !!m.map && /^Physical [1-4](\.\d+)?$/.test(m.name);
  const toned = m => {
    const c = m.color ? m.color.clone() : new T.Color(1, 1, 1);
    if (o.tone !== 'aisle' || m.map) return c;
    // the champagne anodizing only (metalness 0.60 and 0.62 in the rack files): gold contacts, copper and the red and
    // yellow sleeves are warm too, and stay as they are. The run lists what it toned.
    if (!(c.r > 0.12 && c.r / Math.max(c.b, 0.001) > 1.25 && c.g > c.b && m.metalness > 0.4 && m.metalness < 0.8)) return c;
    const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, k = (v, w) => 0.74 * (y * w + (v - y) * 0.22);
    log.push(`toned     ${m.name || '(unnamed)'} #${c.getHexString()} -> #${new T.Color(k(c.r, 1.04), k(c.g, 1), k(c.b, 0.95)).getHexString()}`);
    return c.setRGB(k(c.r, 1.04), k(c.g, 1), k(c.b, 0.95));
  };
  const makers = {
    color: (m, blinker) => blinker ? flat(new T.Color(0.012, 0.012, 0.012), false, m) : flat(toned(m), m.map, m),
    normal: m => new T.MeshNormalMaterial({ normalMap: m.normalMap || null, ...(m.normalMap && m.normalScale ? { normalScale: m.normalScale.clone() } : {}), bumpMap: m.bumpMap || null, ...(m.bumpMap ? { bumpScale: m.bumpScale } : {}), flatShading: !!m.flatShading, side: m.side, fog: false }),
    height: m => depthMat(m.side),
    glow: (m, blinker) => {
      if (blinker) return flat(new T.Color(1, 1, 1), null, { side: m.side });      // its per-LED color comes from instanceColor (set below)
      const e = m.emissive ? m.emissive.clone().multiplyScalar(Math.min(1, m.emissiveIntensity ?? 1)) : new T.Color(0, 0, 0);
      return flat(e, e.r + e.g + e.b > 0 ? m.emissiveMap : false, m);
    },
    orm: m => flat(new T.Color(isPrint(m) ? 1 : 0, m.isMeshStandardMaterial ? m.roughness : 1, m.isMeshStandardMaterial ? m.metalness : 0), false, m),
  };
  const cache = new Map();
  const standIn = (pass, m, blinker) => {
    const key = `${pass}:${m.uuid}:${blinker ? 1 : 0}`;
    if (!cache.has(key)) cache.set(key, makers[pass](m, blinker));
    return cache.get(key);
  };
  // every status LED lit steady in the glow pass: each blinker's own hue at full value, whatever it is doing right now.
  // Not a blue one: that is the locator light an operator switches on to find one server (rack.js shows it on one DGX
  // H100 of the four). Baked in, it would be on in every cabinet of the hall, in a light blue the hall draws nothing else in.
  const litColors = new Map(); let locators = 0;
  for (const d of drawn) if (d.blinker) {
    const a = d.q.instanceColor.array, lit = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) {
      if (a[i + 2] > a[i] && a[i + 2] > a[i + 1]) { locators++; continue; }
      const k = Math.max(a[i], a[i + 1], a[i + 2]) || 1; lit[i] = a[i] / k; lit[i + 1] = a[i + 1] / k; lit[i + 2] = a[i + 2] / k;
    }
    litColors.set(d.q, [d.q.instanceColor, new T.InstancedBufferAttribute(lit, 3)]);
  }
  if (locators) log.push(`left dark ${locators} blue locator LED${locators > 1 ? 's' : ''}`);

  const rt = new T.WebGLRenderTarget(HX, HY, { type: T.HalfFloatType, samples: 4, depthBuffer: true, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const halfToFloat = new Float32Array(65536); for (let i = 0; i < 65536; i++) halfToFloat[i] = T.DataUtils.fromHalfFloat(i);
  const raw = new Uint16Array(HX * HY * 4);
  const CLEAR = { color: [0, 0, 0], normal: [0.5, 0.5, 1], height: [0, 0, 0], glow: [0, 0, 0], orm: [0, 1, 0] };
  const prev = { rt: R.getRenderTarget(), color: R.getClearColor(new T.Color()), alpha: R.getClearAlpha(), fog: scene.fog, bg: scene.background, shadows: R.shadowMap.autoUpdate, shadowsDue: R.shadowMap.needsUpdate };
  scene.fog = null; scene.background = null; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false;
  const shoot = (pass, y) => {
    for (const d of drawn) {
      d.q.material = Array.isArray(d.src) ? d.src.map(m => standIn(pass, m, d.blinker)) : standIn(pass, d.src, d.blinker);
      if (d.blinker) d.q.instanceColor = litColors.get(d.q)[pass === 'glow' ? 1 : 0];
    }
    cam.position.y = y; cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    R.setRenderTarget(rt); R.setClearColor(new T.Color(...CLEAR[pass]), 1); R.clear(); R.render(scene, cam);
    R.readRenderTargetPixels(rt, 0, 0, HX, HY, raw);
  };
  // box-filter the supersampled read into rows r0..r1 (top down), columns c0..c1 of out, ch channels a texel
  const settle = (out, ch, r0 = 0, r1 = PY, c0 = 0, c1 = PX) => {
    const k = 1 / (SS * SS);
    for (let y = r0; y < r1; y++) for (let x = c0; x < c1; x++) for (let c = 0; c < ch; c++) {
      let s = 0;
      for (let j = 0; j < SS; j++) { const row = (HY - 1 - (y * SS + j)) * HX; for (let i = 0; i < SS; i++) s += halfToFloat[raw[(row + x * SS + i) * 4 + c]]; }
      out[(y * PX + x) * ch + c] = s * k;
    }
  };
  const rowOf = y => Math.max(0, Math.min(PY, Math.round((Y1 - y) / (Y1 - Y0) * PY)));
  const colOf = x => Math.max(0, Math.min(PX, Math.round((x + W / 2) / W * PX)));
  const shifts = [...new Set(seats.map(s => s.shift))];
  const img = {};
  for (const [pass, ch] of [['color', 3], ['normal', 3], ['height', 1], ['glow', 3], ['orm', 3]]) {
    const out = img[pass] = new Float32Array(PX * PY * ch);
    shoot(pass, 0); settle(out, ch);
    for (const shift of shifts) {
      shoot(pass, shift);
      for (const s of seats) if (s.shift === shift) settle(out, ch, rowOf(s.y1), rowOf(s.y0), colOf(s.x0 ?? -W / 2), colOf(s.x1 ?? W / 2));
    }
    if (leads.length && keepCords.length) {
      showLeads(true); shoot(pass, 0); showLeads(false);
      for (const k of keepCords) settle(out, ch, rowOf(k.y1), rowOf(k.y0), colOf(k.x0), colOf(k.x1));
    }
  }
  for (const [q, v, m, ic] of saved) { q.visible = v; q.material = m; if (ic) q.instanceColor = ic; }
  R.setRenderTarget(prev.rt); R.setClearColor(prev.color, prev.alpha); scene.fog = prev.fog; scene.background = prev.bg;
  R.shadowMap.autoUpdate = prev.shadows; R.shadowMap.needsUpdate = true;
  rt.dispose(); for (const m of cache.values()) m.dispose();
  log.push(`drew ${drawn.length} meshes (${drawn.filter(d => d.blinker).length} LED sets lit)`);
  for (const s of seats) log.push(`seated    ${s.what}: rows ${rowOf(s.y1)}-${rowOf(s.y0)}, from ${(s.shift * 1000).toFixed(1)} mm ${s.shift < 0 ? 'below' : 'above'}`);

  // --- ambient occlusion from the height pass ---
  // For each texel, scan the horizon in 12 directions out to 55 mm; a direction's share of the cosine-weighted sky is
  // cos^2 of its horizon angle. Directions that look up count more: the hall's light comes from above.
  // Near steps read the height texel by texel; steps past 10 mm read a quarter-size average of it, so a thin part far
  // off does not throw a streak down the few directions that happen to meet it.
  const H = img.height, tx = W / PX, ty = (Y1 - Y0) / PY, ao = new Float32Array(PX * PY);
  {
    const Q = 4, qw = PX / Q, qh = PY / Q, Hq = new Float32Array(qw * qh);
    for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) {
      let s = 0; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) s += H[(y * Q + j) * PX + x * Q + i];
      Hq[y * qw + x] = s / (Q * Q);
    }
    const near = [0.0006, 0.0012, 0.002, 0.003, 0.0045, 0.007, 0.010], far = [0.014, 0.019, 0.026, 0.035, 0.046, 0.060, 0.078], DIRS = 32, steps = [];
    let wsum = 0; const weight = [];
    for (let d = 0; d < DIRS; d++) {
      const a = (d + 0.5) / DIRS * Math.PI * 2, wgt = 1 + 0.6 * Math.sin(a); weight.push(wgt); wsum += wgt;
      const list = [], seen = new Set();
      for (const r of [...near, ...far]) {
        const ox = Math.round(Math.cos(a) * r / tx), oy = Math.round(-Math.sin(a) * r / ty);     // rows run top down
        if ((!ox && !oy) || seen.has(ox + ',' + oy)) continue;
        seen.add(ox + ',' + oy); list.push(ox, oy, 1 / Math.hypot(ox * tx, oy * ty), r > 0.012 ? 1 : 0);
      }
      steps.push(list);
    }
    for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) {
      const h0 = H[y * PX + x]; let acc = 0;
      for (let d = 0; d < DIRS; d++) {
        const list = steps[d]; let mt = 0;
        for (let s = 0; s < list.length; s += 4) {
          let sx = x + list[s], sy = y + list[s + 1];
          sx = sx < 0 ? 0 : sx >= PX ? PX - 1 : sx; sy = sy < 0 ? 0 : sy >= PY ? PY - 1 : sy;
          const t = ((list[s + 3] ? Hq[(sy >> 2) * qw + (sx >> 2)] : H[sy * PX + sx]) - h0) * list[s + 2];
          if (t > mt) mt = t;
        }
        acc += weight[d] / (1 + mt * mt);
      }
      ao[y * PX + x] = acc / wsum;
    }
  }
  // a 3 x 3 tent blur takes the direction count's stepping out of flat areas
  const soft = new Float32Array(PX * PY);
  for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) {
    let s = 0, n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const sx = x + i, sy = y + j; if (sx < 0 || sy < 0 || sx >= PX || sy >= PY) continue;
      const k = (2 - Math.abs(i)) * (2 - Math.abs(j)); s += ao[sy * PX + sx] * k; n += k;
    }
    soft[y * PX + x] = s / n;
  }

  // --- compose and encode ---
  const srgb = v => { v = v < 0 ? 0 : v > 1 ? 1 : v; return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
  const lin8 = v => Math.round(255 * (v < 0 ? 0 : v > 1 ? 1 : v));
  const px = { color: new Uint8ClampedArray(PX * PY * 4), normal: new Uint8ClampedArray(PX * PY * 4), glow: new Uint8ClampedArray(PX * PY * 4), orm: new Uint8ClampedArray(PX * PY * 4), shade: new Uint8ClampedArray(PX * PY * 4), height: new Uint8ClampedArray(PX * PY * 4) };
  let lit = 0, printed = 0;
  // The printed tray faces first: their lit indicators, their gold out (tone 'aisle'), and how light each texel is, for
  // the emboss below.
  // rack.js paints every lit LED on a tray's face in one green (#5cf29a: a storage sled's light pipe, a port's link LED,
  // a status LED) or one amber (#f2b84a: a port's activity LED), as plain color on a material that does not glow. The rack
  // level's studio light shows them; the hall's aisle does not, and the emissive pass knows nothing of them, which left
  // every GB200 and GB300 compute tray without a light. They are lit here at the color the print gives them. The print's
  // light blue marks (#47cfff) stay paint: in the hall that hue is multimode fiber's and nothing else's.
  const sat01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const light = new Float32Array(PX * PY);
  for (let i = 0; i < PX * PY; i++) {
    const k = i * 3, print = img.orm[k];
    if (print <= 0.001) continue;
    let r = img.color[k], g = img.color[k + 1], b = img.color[k + 2];
    const led = !o.printLeds ? 0 : print * Math.max(
      sat01((g / Math.max(r, b, 1e-4) - 1.5) / 0.7) * sat01((g - 0.25) / 0.25),                                              // the green
      sat01((r / Math.max(b, 1e-4) - 5) / 3) * sat01((g / Math.max(b, 1e-4) - 2.5) / 1.5) * sat01((r - 0.45) / 0.25));       // the amber
    if (led > 0.05) {
      img.glow[k] = Math.max(img.glow[k], r * led); img.glow[k + 1] = Math.max(img.glow[k + 1], g * led); img.glow[k + 2] = Math.max(img.glow[k + 2], b * led);
      printed++;
    }
    if (o.tone === 'aisle' && g > b) {                               // take the gold out of the print's warm texels only (not out of an amber LED)
      const warm = Math.min(1, Math.max(0, (r / Math.max(b, 1e-4) - 1.1) / 0.4)) * print * (1 - led), y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r += (1.08 * (y * 1.04 + (r - y) * 0.25) - r) * warm; g += (1.08 * (y + (g - y) * 0.25) - g) * warm; b += (1.08 * (y * 0.95 + (b - y) * 0.25) - b) * warm;
      img.color[k] = r; img.color[k + 1] = g; img.color[k + 2] = b;
    }
    light[i] = Math.sqrt(Math.max(0, 0.2126 * r + 0.7152 * g + 0.0722 * b));
  }
  // A printed face is one flat quad in the rack level: its vents, port mouths and sled gaps are drawn, not built. So
  // that the hall's lights catch them, the print is embossed into the normal map: lighter stands EMBOSS meters prouder
  // than black, between texels that are both print.
  const EMBOSS = 0.0004, inPrint = i => img.orm[i * 3] > 0.9;
  for (let i = 0; i < PX * PY; i++) {
    const a = 0.06 + 0.94 * Math.pow(soft[i], 1.2), j = i * 4, k = i * 3, x = i % PX;
    px.color[j] = srgb(img.color[k] * a); px.color[j + 1] = srgb(img.color[k + 1] * a); px.color[j + 2] = srgb(img.color[k + 2] * a);
    // normals: the multisample average is shorter than one where a texel spans an edge; put the length back
    let nx = img.normal[k] * 2 - 1, ny = img.normal[k + 1] * 2 - 1, nz = img.normal[k + 2] * 2 - 1; const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz = Math.max(0.05, nz / nl);
    if (o.emboss && inPrint(i) && x > 0 && x < PX - 1 && i >= PX && i < PX * (PY - 1) && inPrint(i - 1) && inPrint(i + 1) && inPrint(i - PX) && inPrint(i + PX)) {
      nx -= (light[i + 1] - light[i - 1]) / (2 * tx) * EMBOSS; ny -= (light[i - PX] - light[i + PX]) / (2 * ty) * EMBOSS;   // the row above is up
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    }
    px.normal[j] = lin8(nx * 0.5 + 0.5); px.normal[j + 1] = lin8(ny * 0.5 + 0.5); px.normal[j + 2] = lin8(nz * 0.5 + 0.5);
    px.glow[j] = srgb(img.glow[k]); px.glow[j + 1] = srgb(img.glow[k + 1]); px.glow[j + 2] = srgb(img.glow[k + 2]);
    if (img.glow[k] + img.glow[k + 1] + img.glow[k + 2] > 0.05) lit++;
    px.orm[j] = lin8(soft[i]); px.orm[j + 1] = lin8(img.orm[k + 1]); px.orm[j + 2] = lin8(img.orm[k + 2]);
    px.shade[j] = px.shade[j + 1] = px.shade[j + 2] = lin8(a);
    px.height[j] = px.height[j + 1] = px.height[j + 2] = lin8(H[i] / (FAR + NEAR));
    px.color[j + 3] = px.normal[j + 3] = px.glow[j + 3] = px.orm[j + 3] = px.shade[j + 3] = px.height[j + 3] = 255;
  }
  log.push(`${lit} lit texels in the glow map, ${printed} of them LEDs the tray faces print`);
  // --- where a blinking LED may sit: each lit green LED on a compute tray, a switch tray or a server (o.bands) ---
  // connected lit texels inside a band are one LED; its middle goes on the list, in the face's frame (x from the
  // cabinet's centerline, y above the floor, meters)
  const spots = [], taken = new Uint8Array(PX * PY);
  const green = i => { const k = i * 3, g = img.glow[k + 1]; return g > 0.3 && g > img.glow[k] * 1.3 && g > img.glow[k + 2] * 1.2; };
  for (const band of o.bands) {
    const r0 = rowOf(band.y1), r1 = rowOf(band.y0);
    for (let y = r0; y < r1; y++) for (let x = 0; x < PX; x++) {
      const first = y * PX + x;
      if (taken[first] || !green(first)) continue;
      let n = 0, sx = 0, sy = 0; const stack = [first]; taken[first] = 1;
      while (stack.length) {
        const q = stack.pop(), qx = q % PX, qy = (q - qx) / PX; n++; sx += qx; sy += qy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ax = qx + dx, ay = qy + dy, at = ay * PX + ax;
          if (ax >= 0 && ax < PX && ay >= r0 && ay < r1 && !taken[at] && green(at)) { taken[at] = 1; stack.push(at); }
        }
      }
      if (n >= 4) spots.push([+(((sx / n + 0.5) / PX - 0.5) * W).toFixed(4), +(Y1 - (sy / n + 0.5) / PY * (Y1 - Y0)).toFixed(4)]);
    }
  }
  // Each light is drawn larger than it stands, with a soft edge: a real 1 to 2 mm indicator is brighter than any screen can
  // show, and spreads in the eye and in a lens; at its true size, two to four texels, it was a spark lost two racks along
  // the aisle. Done after the spots above are taken, so near neighbors are still counted apart. ledgrow=0 leaves it out.
  if (o.ledGrow) {
    const reach = [], big = new Float32Array(img.glow.length);
    for (let j = -3; j <= 3; j++) for (let i = -5; i <= 5; i++) { const d = Math.hypot(i * tx, j * ty) * 1000, k = d < 1.2 ? 1 : d < 1.75 ? 0.5 : d < 2.3 ? 0.16 : 0; if (k) reach.push(i, j, k); }   // millimeters: a texel is twice as tall as it is wide
    for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) {
      const at = (y * PX + x) * 3, r = img.glow[at], g = img.glow[at + 1], b = img.glow[at + 2];
      if (r + g + b < 0.02) continue;
      for (let n = 0; n < reach.length; n += 3) {
        const ax = x + reach[n], ay = y + reach[n + 1], k = reach[n + 2]; if (ax < 0 || ay < 0 || ax >= PX || ay >= PY) continue;
        const q = (ay * PX + ax) * 3; big[q] = Math.max(big[q], r * k); big[q + 1] = Math.max(big[q + 1], g * k); big[q + 2] = Math.max(big[q + 2], b * k);
      }
    }
    for (let i = 0; i < PX * PY; i++) for (let c = 0; c < 3; c++) px.glow[i * 4 + c] = srgb(big[i * 3 + c]);
  }
  log.push(`${spots.length} lit green LEDs on the ${o.bands.length} trays or servers a blinking LED may sit on`);
  const canvasOf = (data, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0); return c; };
  // halve in linear light for color and glow, plainly for the data maps
  const halve = (data, isColor) => {
    const w = PX / 2, h = PY / 2, out = new Uint8ClampedArray(w * h * 4);
    const dec = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
      const at = (i, j) => data[((y * 2 + j) * PX + x * 2 + i) * 4 + c];
      out[(y * w + x) * 4 + c] = c === 3 ? 255 : isColor ? srgb((dec(at(0, 0)) + dec(at(1, 0)) + dec(at(0, 1)) + dec(at(1, 1))) / 4) : Math.round((at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4);
    }
    return canvasOf(out, w, h);
  };
  const files = {};
  const put = (name, canvas, type, q) => { files[name] = canvas.toDataURL(type, q); };
  const full = Object.fromEntries(Object.entries(px).map(([k, v]) => [k, canvasOf(v, PX, PY)]));
  if (o.desktop) {
    put('color.webp', full.color, 'image/webp', 0.95);
    put('normal.webp', full.normal, 'image/webp', 0.95);
    // The glow maps are PNG: an LED is a few texels of one color on black. Lossy WebP stores color at half the
    // resolution and turned the LEDs' green pale (mean green 203 -> 183 of 255, red 100 -> 130), and the browser's
    // lossless WebP came to 230 kB where the PNG is about 60.
    put('glow.png', full.glow, 'image/png');
    put('orm.webp', halve(px.orm, false), 'image/webp', 0.88);
  }
  if (o.phone) {
    put('color-m.webp', halve(px.color, true), 'image/webp', 0.88);
    put('glow-m.png', halve(px.glow, true), 'image/png');
  }
  if (o.check) for (const k of Object.keys(full)) put(`check-${k}.png`, full[k], 'image/png');
  return { files, log, spots };
}

// ---- runs here ----
mkdirSync(outDir, { recursive: true });
if (checkDir) mkdirSync(checkDir, { recursive: true });
// the LED list holds every generation: a run of some keeps the others' entries
const ledSpots = {};
if (existsSync(ledFile)) {
  const found = /RACK_FRONT_LEDS = (\{[\s\S]*?\n\});/.exec(readFileSync(ledFile, 'utf8'));
  if (found) Object.assign(ledSpots, JSON.parse(found[1].replace(/(\w+):/g, '"$1":').replace(/,\s*\}$/, '}')));
}
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  for (const gen of gens) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => { failed = true; console.log('ERR', gen, e.message); });
    await page.goto(`${base}/visualizer.html?accel=${gen}`);
    await page.waitForFunction(() => window.ifx && window.ifx.state.scene === 0, null, { timeout: 120000 });
    await page.evaluate(async () => { await window.ifx.show({ scene: 3, mode: 'power', part: null }, { scroll: false }); window.ifx.settle(); });
    await page.waitForTimeout(2500);
    // desktop: without the patch fibers (hall-rack-fibers.js draws them in front of the face). Phones draw no fibers of
    // their own, so with phonefibers=1 their smaller pair is baked with the rack level's fibers left in.
    // The management leads: the hall draws its own cords on a desktop for the generations hall-rack-fibers.js dresses, so
    // those desktop pictures leave the leads out (but for keepCords) and the phones' pair is a run of its own with them in.
    const ownCords = !!FIBER_SET[gen] && opt.cords !== 'all';
    const runs = opt.phonefibers === '1' ? [{ desktop: true, phone: false, fibers: false, cords: !ownCords }, { desktop: false, phone: true, fibers: true, cords: true }]
      : ownCords ? [{ desktop: true, phone: false, fibers: false, cords: false }, { desktop: false, phone: true, fibers: false, cords: true }]
        : [{ desktop: true, phone: true, fibers: false, cords: gen !== 'h100' }];
    for (const run of runs) {
      const { files, log, spots } = await page.evaluate(bakeInPage, { ...plan(gen), PX, PY, SS: 2, check: !!checkDir, list: opt.list === '1', emboss: opt.emboss !== '0', printLeds: opt.printleds !== '0', dgx: gen === 'h100', ledGrow: opt.ledgrow !== '0', ...run });
      for (const line of log) console.log(gen, line);
      if (run.desktop) ledSpots[gen] = spots;
      for (const [name, url] of Object.entries(files)) {
        const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
        if (name.startsWith('check-')) { writeFileSync(resolve(checkDir, `${gen}${run.fibers ? '-fibers' : ''}${run.desktop ? '' : '-phone'}-${name.slice(6)}`), data); continue; }
        if (!url.startsWith(`data:image/${name.endsWith('.png') ? 'png' : 'webp'}`)) throw new Error(`this browser did not write ${name.endsWith('.png') ? 'PNG' : 'WebP'} for ${name}`);
        writeFileSync(resolve(outDir, `rack-front-${gen}-${name}`), data);
        console.log(gen, `rack-front-${gen}-${name}`, `${(data.length / 1024).toFixed(0)} kB`);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
else {
  const order = ['gb200', 'gb300', 'rubin', 'h100'].filter(g => ledSpots[g]);
  writeFileSync(ledFile, `// Written by tools/bake-hall-rack-fronts.mjs together with the pictures in public/textures/hall: do not edit by hand.
// Where each generation's baked glow map (rack-front-<gen>-glow.png) has a lit green status LED on a compute tray, an
// NVLink switch tray or a DGX H100 server: [x, y] in the face's own frame, meters, x to the right of the cabinet's
// centerline and y above the floor. hall.js sets its few blinking LEDs on these (hall-rack-fronts.js rackFrontLedSpots),
// so each one blinks an LED the picture really shows.
export const RACK_FRONT_LEDS = {
${order.map(g => `  ${g}: ${JSON.stringify(ledSpots[g])},`).join('\n')}
};
`);
  console.log(`wrote ${ledFile}: ${order.map(g => `${g} ${ledSpots[g].length}`).join(', ')} LEDs`);
}
