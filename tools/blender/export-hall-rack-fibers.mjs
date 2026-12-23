// Writes tools/blender/references/hall-rack-fibers.json: what leaves the front of a rack in the data hall, and where the
// hall already stands things on that front, as tools/blender/build-hall-rack-fibers.py reads it. Plain node, no browser:
//   node tools/blender/export-hall-rack-fibers.mjs
// The record is src/scenes/hall-rack-fiber-plan.js rackFiberReference(), which reads the rack level's own layout
// (nvl72-layout.js, nvl-tray-layout.js, rack-mgmt-plan.js, lid-labels.js). src/scenes/hall-rack-fibers.test.ts fails if
// this file and that record differ, so run this after changing either, then rebuild the GLBs.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rackFiberReference } from '../../src/scenes/hall-rack-fiber-plan.js';

const target = fileURLToPath(new URL('./references/hall-rack-fibers.json', import.meta.url));
const round = v => typeof v === 'number' ? +v.toFixed(6) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v;
const record = round(rackFiberReference());
writeFileSync(target, JSON.stringify(record, null, 1) + '\n');
console.log(JSON.stringify({ name: 'hall-rack-fibers', target, sets: Object.fromEntries(Object.entries(record.sets).map(([k, s]) => [k, { leads: s.ports.length, perTray: s.leadsPerTray }])) }));
