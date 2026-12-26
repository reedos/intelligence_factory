// Writes tools/blender/kits/gb-tray/native.json: the numbers of src/scenes/nvl-tray-layout.js the GB200/GB300 parts kit
// (tools/blender/gb-tray-kit.py) draws to. Run it before the kit whenever that layout changes: node tools/gb-tray-layout.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import * as L from '../src/scenes/nvl-tray-layout.js';
const out = {}; for (const [k, v] of Object.entries(L)) if (typeof v !== 'function') out[k] = v;
out.hoses = L.NVL_BOARD_X.map(bx => ({ bx, ...L.nvlHose(bx) })); out.walls = [-1, 1].map(L.nvlWallTube);
const line = L.catmullRom; out.hoseLines = L.NVL_BOARD_X.map(bx => { const h = L.nvlHose(bx); return Object.fromEntries(['hoseSup', 'hoseRet', 'cross'].map(k => [k, line(h[k], 6)])); });
out.wallLines = [-1, 1].map(s => line(L.nvlWallTube(s), 5));
mkdirSync('tools/blender/kits/gb-tray', { recursive: true });
writeFileSync('tools/blender/kits/gb-tray/native.json', JSON.stringify(out, (k, v) => typeof v === 'number' ? +v.toFixed(4) : v) + '\n');
