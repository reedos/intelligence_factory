// Render the story page's chapter pictures (public/story/) from the 3D scenes on the real GPU: the view alone, full frame,
// no pins or overlays. Usage:
//   node tools/story.mjs <name> <scene> <layer> --w 1880 --h 1126 [--cam px,py,pz,tx,ty,tz] [--out <folder, default public/story>] [--q 0.86]
// Writes <out>/<name>.webp and shots/story-<name>.png to look at. URL env picks the page (default the dev server).
import { createRequire } from 'module';
import { writeFileSync, mkdirSync } from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const [name, scene, mode] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const W = +opt('w', 1880), H = +opt('h', 1126), Q = +opt('q', 0.86), out = opt('out', 'public/story');
const cams = (opt('cam', '') || '').split(';');         // several cameras, ';' between them: the files get -1, -2, ... after the name

const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = []; p.on('pageerror', e => errors.push(e.message));
await p.goto(process.env.URL || 'http://127.0.0.1:47400/visualizer.html');
await p.waitForFunction(() => window.ifx && ifx.state.scene === 0, null, { timeout: 90000 });
await p.addStyleTag({ content: `
  .viewer { position: fixed !important; inset: 0 !important; height: 100vh !important; z-index: 1000; }
  .view { position: fixed !important; inset: 0 !important; height: 100vh !important; width: 100vw !important; z-index: 1001; }
  .pins, .hud, .hud-btns, .veil, .toast, #clock { display: none !important; }` });
await p.evaluate(async ([sc, mode]) => { await ifx.show({ scene: +sc, mode, part: null }, { scroll: false }); ifx.settle(); ifx.forceTier(0, { hold: true }); }, [scene, mode]);
// the hall's floating row names ("replica 1" and so on) are words over the scene too
if (scene === '2') await p.evaluate(() => { let n = 0; for (const b of Object.values(ifx.built)) (b?.group || b?.root || b?.scene || b)?.traverse?.(o => { if (o.isSprite && o.material.map?.isCanvasTexture) { o.visible = false; n++; } }); return n; }).then(n => console.log(`${n} floating labels hidden`));
// With one hall, the feeder under the spine road (campus.js `trunk`) runs on past the battery yard's tie to where the later
// halls would join, and ends on bare road. The part up to the tie stays; the rest goes under the ground for the picture.
if (scene === '1') await p.evaluate(() => { let n = 0; for (const f of ifx.built[1].flows || []) { const e = f.path?.getPoint?.(1); if (e && Math.abs(e.x + 40) < 1 && Math.abs(e.z + 62) < 1) { f.warp = v => { if (v.x > -339 && v.z > -64) v.y = -60; }; f.rewarp(); n++; } } return n; }).then(n => console.log(`${n} feeder cut at the battery yard's tie`));
await p.waitForTimeout(4000);
mkdirSync('shots', { recursive: true }); mkdirSync(out, { recursive: true });
for (const [i, cam] of cams.entries()) {
  const file = cams.length > 1 ? `${name}-${i + 1}` : name;
  if (cam) await p.evaluate(c => {
    const [px, py, pz, tx, ty, tz] = c.split(',').map(Number);
    ifx.controls.minDistance = 0.01; ifx.camera.position.set(px, py, pz); ifx.controls.target.set(tx, ty, tz); ifx.controls.update();
  }, cam);
  await p.waitForTimeout(4000);                        // flows settle, bloom and AO converge
  const png = await p.screenshot({ type: 'png' });
  writeFileSync(`shots/story-${file}.png`, png);
  const webp = await p.evaluate(async ([b64, q]) => {   // the browser's own WebP encoder, no image library needed
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', q));
    const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, [png.toString('base64'), Q]);
  writeFileSync(`${out}/${file}.webp`, Buffer.from(webp, 'base64'));
  const at = await p.evaluate(() => [...ifx.camera.position.toArray(), ...ifx.controls.target.toArray()].map(v => +v.toFixed(2)).join(','));
  console.log(`${out}/${file}.webp ${Math.round(Buffer.from(webp, 'base64').length / 1024)} KB · camera ${at}`);
}
console.log(errors.length ? errors.join(' | ') : 'no page errors');
await b.close();
