// Level 9's numbers for everything that is not the page: node tools/copper-layout.mjs
// writes tools/blender/kits/copper/layout.json from src/scenes/side-geometry.js: the heads, the card and its contacts, every
// lane's traces, the small parts, the supply trace, each pair's and each cable's centre line. The Blender kit
// (tools/blender/copper-cable-kit.py), the painter of the card's picture (tools/copper-card-art.py) and the Unreal build read
// it, so the model, the picture and the light paths cannot drift apart. A test fails if it is stale (parts-kits.test.ts).
// Scene cm: x across the plugs, y up, z along them, the host at +z.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as G from '../src/scenes/side-geometry.js';

const r = v => Array.isArray(v) ? v.map(r) : typeof v === 'number' ? +v.toFixed(5) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, r(q)])) : v;
export const PATH = 'tools/blender/kits/copper/layout.json';

/** A lane's two traces on the card: runs of [x, z] points with the face each lies on, and the vias between them. */
export function laneTraces(kind, hx, lane) {
  const Z = G.COPPER_Z, chip = G.copperChip(kind, hx), zc = G.COPPER_CHIP_Z, x = G.copperLaneX(hx, lane), xj = G.copperLaneX(hx, lane, true);
  const through = chip && G.throughChip(kind, lane), face = lane.top ? 'top' : 'bottom', runs = [], vias = [];
  const front = zc + (chip ? chip.d / 2 : 0), back = zc - (chip ? chip.d / 2 : 0);
  for (const [d, pad] of [[-G.PAIR_HALF, Math.min(lane.p, lane.n)], [G.PAIR_HALF, Math.max(lane.p, lane.n)]]) {
    const start = [[hx + pad, Z.padRear + .02], [x + d, Z.padRear - .1]];
    if (!through) runs.push({ face, points: [...start, [x + d, Z.term]] });
    else if (lane.top) { runs.push({ face, points: [...start, [x + d, front - .02]] }, { face, points: [[x + d, back + .02], [x + d, Z.term]] }); }
    else {
      runs.push({ face, points: [...start, [x + d, Z.jog[0]], [xj + d, Z.jog[1]], [xj + d, Z.viaUp]] }, { face: 'top', points: [[xj + d, Z.viaUp], [xj + d, front - .02]] },
        { face: 'top', points: [[xj + d, back + .02], [xj + d, Z.viaDown]] }, { face, points: [[xj + d, Z.viaDown], [xj + d, Z.jogBack[0]], [x + d, Z.jogBack[1]], [x + d, Z.term]] });
      vias.push([xj + d, Z.viaUp], [xj + d, Z.viaDown]);
    }
  }
  return { runs, vias };
}

export function layout() {
  return r({
    note: 'written by tools/copper-layout.mjs from src/scenes/side-geometry.js; scene cm, x across the plugs, y up, z along them with the host at +z; heights are of the open (taken apart) pose unless said',
    head: G.OSFP_HEAD, card: G.COPPER_CARD, z: G.COPPER_Z, padSpan: G.PAD_SPAN, padW: [G.PAD_W, G.POWER_PAD_W], pads: G.OSFP_PADS, pairHalf: G.PAIR_HALF, chipZ: G.COPPER_CHIP_Z,
    run: G.COPPER_RUN, close: G.COPPER_CLOSE, traceW: G.TRACE_W, supplyW: G.SUPPLY_W,
    heads: G.COPPER_HEADS.map(([kind, hx]) => ({
      kind, x: hx, top: G.COPPER_HEAD_KIND[kind].top, chip: G.copperChip(kind, hx), twinax: G.COPPER_TWINAX[kind], supply: G.COPPER_SUPPLY[kind]?.map(([x, z]) => [hx + x, z]) || null,
      parts: G.COPPER_CARD_PARTS[kind].map(p => ({ ...p, x: hx + p.x })), cable: G.copperCableLine(kind, hx),
      lanes: G.COPPER_LANES.map(lane => ({ name: `${lane.dir.toUpperCase()}${lane.lane}`, rx: lane.rx, face: lane.face, x: hx + lane.x, port: lane.port, ...laneTraces(kind, hx, lane), pair: G.copperPairRoute(kind, hx, lane) })),
    })),
  });
}
export const text = () => `${JSON.stringify(layout(), null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)(?:,\s+(-?[\d.]+))?\s+\]/g, (_, a, b, c) => `[${a}, ${b}${c === undefined ? '' : `, ${c}`}]`)}\n`;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { writeFileSync(PATH, text()); console.log('wrote', PATH); }
