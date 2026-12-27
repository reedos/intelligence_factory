// The compute levels' parts kits (12/10/2026; research/unreal-carryback-2026-12-03.md, sections 38 and 39). The Unreal
// build's modelled parts are merged into the trays' and racks' model files by tools/merge-link-kit.mjs. This reads each
// file's node list (the GLB's JSON chunk; no geometry is decoded) and pins what the levels rely on: the kit is there,
// and Vera Rubin's cold-plate fittings hang under the cooling layer's node, which the lift control moves.
// @ts-expect-error Vitest provides Node builtins.
import { existsSync, readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

type Node = { name?: string; children?: number[]; extras?: Record<string, unknown> };
const nodesOf = (file: string): Node[] => {
  const b = readFileSync(`public/models/${file}.glb`), length = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + length).toString('utf8')).nodes;
};
const kit = (nodes: Node[]) => nodes.filter(n => n.extras?.kit);

describe('the trays carry the parts kit', () => {
  for (const [accel, count] of [['gb200', 81], ['gb300', 82]] as const) {   // the cables, plugs and sleeves are kit too since 12/27/2026 (gb_tray_cables.py)
    it(`${accel}: ${count} kit meshes, named for their materials`, () => {
      const nodes = nodesOf(`compute-tray-${accel}`), parts = kit(nodes);
      expect(parts).toHaveLength(count);
      for (const p of parts) expect(p.name).toMatch(/^Blender (hardware|cooling|front) kit (Tray |12 V |DensiLink |MCIO |Signal )/);
      // seated modules with their pull tabs on every tray
      expect(parts.some(p => p.name === 'Blender hardware kit Tray pull tab')).toBe(true);
    });
  }
  // GB200's and GB300's trays are one shared model too since 12/26/2026 (tools/blender/gb-tray-kit.py, merged by tools/gb-tray-merge.mjs)
  it('GB200 and GB300: the hoses hang under the cooling layer\'s node, which the lift control moves; fittings and pipes stay', () => {
    for (const accel of ['gb200', 'gb300']) {
      const nodes = nodesOf(`compute-tray-${accel}`), layer = nodes.find(n => n.name === 'IFX_COOLING_LAYER')!;
      const names = layer.children!.map(i => nodes[i].name || '');
      expect(names, accel).toContain('Blender cooling kit Tray hose gray');
      for (const n of nodes) if (/ Tray (copper pipe|coupling red|coupling blue)$/.test(n.name || '')) expect(names, `${accel}: ${n.name}`).not.toContain(n.name);
    }
  });
  // Vera Rubin's tray is one model of its own since 12/26/2026 (tools/blender/rubin-tray-kit.py): six groups, each under its
  // node, every mesh named for its group and material.
  it('Vera Rubin: the whole tray is kit, in six groups the level can move, its fittings and hoses with the cooling', () => {
    const nodes = nodesOf('compute-tray-rubin'), parts = kit(nodes);
    const groups = { IFX_TRAY_BASE: 'hardware', IFX_PACKAGE_LAYER: 'packages', IFX_COOLING_LAYER: 'cooling', IFX_COVER_LAYER: 'covers', IFX_FRONT_LAYER: 'front', IFX_MODULE_LAYER: 'modules' };
    let seen = 0;
    for (const [name, group] of Object.entries(groups)) {
      const layer = nodes.find(n => n.name === name)!, mine = (layer.children || []).map(i => nodes[i]);
      expect(mine.length, name).toBeGreaterThan(0); seen += mine.length;
      for (const n of mine) { expect(n.extras?.kit, n.name).toBe(true); expect(n.name).toMatch(new RegExp(`^Blender ${group} kit `)); }
    }
    expect(parts).toHaveLength(seen);
    const under = (name: string) => nodes.find(n => n.name === name)!.children!.map(i => nodes[i].name);
    for (const part of ['Tray hose black', 'Tray fitting black', 'Tray coupler silver']) expect(under('IFX_COOLING_LAYER')).toContain(`Blender cooling kit ${part}`);
    expect(under('IFX_MODULE_LAYER')).toContain('Blender modules kit Tray pull tab');
  });
});

describe('the DGX H100 server is one model of its own (tools/blender/dgx-h100-kit.py, 12/26/2026)', () => {
  it('six groups, each under its node, every mesh named for its group and material', () => {
    const nodes = nodesOf('compute-tray-h100'), parts = kit(nodes); let seen = 0;
    const groups = { IFX_TRAY_BASE: 'hardware', IFX_PACKAGE_LAYER: 'packages', IFX_COOLING_LAYER: 'cooling', IFX_FRONT_LAYER: 'front', IFX_REAR_LAYER: 'rear', IFX_MODULE_LAYER: 'modules' };
    for (const [name, group] of Object.entries(groups)) {
      const layer = nodes.find(n => n.name === name)!, mine = (layer?.children || []).map(i => nodes[i]);
      expect(mine.length, name).toBeGreaterThan(0); seen += mine.length;
      for (const n of mine) { expect(n.extras?.kit, n.name).toBe(true); expect(n.name).toMatch(new RegExp(`^Blender ${group} kit `)); }
    }
    expect(parts).toHaveLength(seen);
    const under = (name: string) => nodes.find(n => n.name === name)!.children!.map(i => nodes[i].name);
    for (const part of ['Tray champagne', 'Tray heat sink fins', 'Tray sink copper']) expect(under('IFX_COOLING_LAYER')).toContain(`Blender cooling kit ${part}`);
    expect(under('IFX_MODULE_LAYER')).toContain('Blender modules kit Tray pull tab');
  });
});

describe('the racks carry the parts kit', () => {
  // tools/rubin-rack-fronts.mjs: the tray model's own face, once a material, instanced at the seventeen closed trays
  it('Vera Rubin: the closed trays wear the tray level\'s own front', () => {
    const b = readFileSync('public/models/compute-rack-rubin.glb'), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    const fronts = json.nodes.filter((n: any) => n.extras?.rubinFront), tray = nodesOf('compute-tray-rubin').map(n => n.name || '');
    expect(fronts.length).toBeGreaterThan(8);
    let triangles = 0;
    for (const n of fronts) {
      const seats = n.extensions.EXT_mesh_gpu_instancing.attributes.TRANSLATION, material = n.name.replace('Blender hardware kit seated ', '');
      expect(json.accessors[seats].count, n.name).toBe(17);
      expect(tray.some(t => t === `Blender front kit ${material}` || t === `Blender modules kit ${material}`), material).toBe(true);
      triangles += json.accessors[json.meshes[n.mesh].primitives[0].indices].count / 3;
    }
    expect(fronts.some((n: any) => /Tray champagne$/.test(n.name))).toBe(true);
    expect(triangles).toBeLessThan(9000);                             // a tray; seventeen of them stay well under one full tray level
    // nothing of the old graphite faces is left
    for (const n of json.nodes) expect(n.name || '').not.toMatch(/Compute tray bezel satin aluminum|MPO APC connector boot grip/);
  });
  // tools/rack-trays.mjs: closed fronts and tray sides instanced on every row, one opened switch tray of each generation's own kind
  it('GB200, GB300 and Vera Rubin: every closed row wears a front and a side, and the opened switch tray is that generation\'s', () => {
    for (const [accel, compute, sw] of [['gb200', 'seat-gb200', 'gb'], ['gb300', 'seat-gb300', 'gb'], ['rubin', null, 'rubin']] as const) {
      const b = readFileSync(`public/models/compute-rack-${accel}.glb`), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
      const own = json.nodes.filter((n: any) => n.extras?.rackTray), of = (piece: string) => own.filter((n: any) => n.name.startsWith(`Blender hardware kit ${piece}:`));
      const rows = (piece: string) => of(piece).map((n: any) => json.accessors[n.extensions.EXT_mesh_gpu_instancing.attributes.TRANSLATION].count);
      if (compute) { expect(rows(compute).length, compute).toBeGreaterThan(5); for (const c of rows(compute)) expect(c, compute).toBe(17); }
      expect(rows(`seat-switch-${sw}`).length).toBeGreaterThan(3); for (const c of rows(`seat-switch-${sw}`)) expect(c).toBe(8);
      // one wall a tray, on the rack's open side: 17 compute and 8 switch trays (Vera Rubin's two kinds have a side each)
      const sides = accel === 'rubin' ? [rows('side-rubin'), rows('side-switch-rubin')] : [rows('side-gb')];
      for (const s of sides) { expect(s.length).toBeGreaterThan(2); expect(new Set(s).size).toBe(1); }
      expect(sides.reduce((n, s) => n + s[0], 0), `${accel}: sides`).toBe(25);
      expect(of(`switch-${accel}`).length).toBeGreaterThan(20);
      for (const other of ['gb200', 'gb300', 'rubin']) if (other !== accel) expect(of(`switch-${other}`)).toHaveLength(0);
    }
  });
  for (const [accel, count] of [['rubin', 38], ['gb200', 37], ['gb300', 37], ['h100', 15]] as const) {
    it(`${accel}: ${count} kit meshes at the model's root`, () => {
      const nodes = nodesOf(`compute-rack-${accel}`), parts = kit(nodes).filter(n => !n.extras!.rubinFront && !n.extras!.rackTray && !n.extras!.dgxRear);
      expect(parts).toHaveLength(count);
      for (const p of parts) expect(p.name).toMatch(/^Blender hardware kit (Parts|Loop) /);
      const children = new Set(nodes.flatMap(n => n.children || []));
      for (const p of parts) expect(children.has(nodes.indexOf(p)), p.name).toBe(false);
    });
  }
});

// Level 7 is built whole by tools/blender/build-cpo.py; its carried parts are drawn there (cpo-film-parts.py,
// cpo-ribbon-ridged.py) and belong to the micro-ring design's groups only, so the Mach-Zehnder view never shows them.
// Since 12/12/2026 the Mach-Zehnder package has capacitors of its own, on its build-up layers (cpo-mzm-parts.py, at
// side-geometry.js BAILLY_CAPS), in its own group; neither design's stand in a group both share.
describe('the co-packaged optics package carries the film build\'s parts', () => {
  const names = nodesOf('cpo-hardware').map(n => n.name || '');
  it('capacitors, laser modules with a finned nose, a latch block and a blank label, and the champagne panel, in the ring design\'s groups', () => {
    for (const name of ['CPO_RING_PACKAGE__MLCC capacitor body', 'CPO_RING_PACKAGE__MLCC capacitor termination',
      'CPO_ELS__Laser module fin channel', 'CPO_ELS__Laser module nose plating', 'CPO_ELS__Laser module latch block', 'CPO_ELS__Laser module blank label',
      'CPO_ELS__Laser cage frame', 'CPO_ELS__Front panel champagne', 'CPO_ELS__Front panel champagne post']) expect(names).toContain(name);
    // (12/27/2026, after photos of the switch's front) the label on an installed module is blank: no picture for it ships
    expect(existsSync('public/textures/cpo-els-label.webp')).toBe(false);
  });
  it('a populated board and a molded frame round the package, in the groups both designs show', () => {
    for (const name of ['Board capacitor body', 'Power stage package', 'Board chip molding', 'Power inductor body', 'Can capacitor shell', 'Board connector housing',
      'Tantalum capacitor body', 'Midnight laminate']) expect(names).toContain(`CPO_BOARD__${name}`);
    for (const name of ['Package frame molding', 'Package frame lip']) expect(names).toContain(`CPO_PACKAGE__${name}`);
  });
  it('none of them in a group both designs share; each design has its capacitors in its own package group', () => {
    for (const name of names.filter(n => /MLCC|Laser module/.test(n))) expect(name).toMatch(/^CPO_(RING_PACKAGE|ELS|MZM_PACKAGE|MZM_LASERS)__/);
    expect(names.filter(n => /MLCC/.test(n)).sort()).toEqual(['CPO_MZM_PACKAGE__MLCC capacitor body', 'CPO_MZM_PACKAGE__MLCC capacitor termination',
      'CPO_RING_PACKAGE__MLCC capacitor body', 'CPO_RING_PACKAGE__MLCC capacitor termination']);
    expect(names.filter(n => /^CPO_(PACKAGE|BOARD)__MLCC/.test(n))).toEqual([]);
  });
});

// The kits' surface finishes (kit-finish.js) are looked up by material name, so a renamed kit material would lose its
// finish without an error. Every name in the generated table has to be a material in a shipped model.
describe('the kit finish table names real materials', () => {
  it('every finished material is in a shipped model', async () => {
    const { KIT_FINISHES } = await import('./kit-finishes.js');
    const shipped = new Set<string>();
    for (const file of ['osfp-module-runtime', 'coherent-hardware', 'copper-hardware', ...['rubin', 'gb200', 'gb300', 'h100'].flatMap(a => [`compute-tray-${a}`, `compute-rack-${a}`])]) {
      const b = readFileSync(`public/models/${file}.glb`);
      for (const m of JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')).materials) shipped.add(m.name);
    }
    const missing = Object.keys(KIT_FINISHES).filter(name => !shipped.has(name));
    expect(missing).toEqual([]);
    for (const word of Object.values(KIT_FINISHES)) expect(['Brushed', 'Machined', 'Blast', 'Grain', 'Peel']).toContain(word);
  });
});

// The painted boards of the levels inside the links (board-atlas.js) are found by material name and loaded by file
// name at run time, so neither a renamed material nor a missing picture would fail a build.
describe('the painted boards have their pictures and their boards', () => {
  const materials = (file: string): string[] => {
    const b = readFileSync(`public/models/${file}.glb`);
    return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')).materials.map((m: { name: string }) => m.name);
  };
  for (const [stem, file, names] of [['cpo', 'cpo-hardware', ['Midnight laminate']], ['coherent', 'coherent-hardware', ['Physical 6', 'Physical 10']], ['copper', 'copper-hardware', ['Physical 0.006']]] as const) {
    it(`${stem}: both pictures on disk, the board materials in the model`, () => {
      for (const kind of ['col', 'surf']) expect(readFileSync(`public/textures/pcb/${stem}-${kind}.webp`).subarray(8, 12).toString()).toBe('WEBP');
      for (const name of names) expect(materials(file)).toContain(name);
    });
  }
});

// Vera Rubin's tray numbers come from the kit's layout.json (tools/rubin-tray-layout.mjs writes rubin-tray-data.js from it):
// a kit rebuilt without that step would leave the pins, flows and rack fibers where the old model had them.
it('the Vera Rubin tray numbers the site reads are the kit layout’s own', async () => {
  const { trayData, source } = await import('../../tools/rubin-tray-layout.mjs');
  const text = (path: string) => (readFileSync(path, 'utf8') as string).replace(/\r\n/g, '\n');
  expect(text('src/scenes/rubin-tray-data.js')).toBe(source(trayData(JSON.parse(text('tools/blender/kits/rubin-tray/layout.json')))));
});

// The copper plugs' model, the picture on their cards and the light paths share one set of numbers (12/26/2026): side-geometry.js,
// written out by tools/copper-layout.mjs for the Blender kit, the painter and the Unreal build.
describe('the copper plugs follow one layout', () => {
  type P = [number, number]; type Part = { part: string; x: number; z: number; w: number; d: number };
  type Head = { kind: string; x: number; chip: { x: number; w: number; d: number } | null; supply: P[] | null; parts: Part[]; lanes: { name: string; runs: { face: string; points: P[] }[]; vias: P[] }[] };
  it('the kit’s layout.json is what side-geometry.js says today', async () => {
    const { text, PATH } = await import('../../tools/copper-layout.mjs');
    expect((readFileSync(PATH, 'utf8') as string).replace(/\r\n/g, '\n')).toBe(text());
  });
  it('no trace on a card’s top face crosses a part, a chip or another trace', async () => {
    const { layout } = await import('../../tools/copper-layout.mjs'), L = layout() as { heads: Head[]; traceW: number; supplyW: number; chipZ: number };
    const near = (p: P, q: P, x: number, z: number) => { const v = [q[0] - p[0], q[1] - p[1]], t = Math.max(0, Math.min(1, ((x - p[0]) * v[0] + (z - p[1]) * v[1]) / (v[0] ** 2 + v[1] ** 2 || 1))); return Math.hypot(p[0] + v[0] * t - x, p[1] + v[1] * t - z); };
    const walk = (points: P[]) => points.slice(1).flatMap((q, i) => { const p = points[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.02)); return Array.from({ length: n + 1 }, (_, k) => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n] as P); });
    for (const h of L.heads) {
      const runs = h.lanes.flatMap(l => l.runs.filter(r => r.face === 'top').map(r => ({ name: `${h.kind} ${l.name}`, points: r.points, half: L.traceW / 2 })));
      if (h.supply) runs.push({ name: `${h.kind} supply`, points: h.supply, half: L.supplyW / 2 });
      for (const run of runs) for (const [x, z] of walk(run.points)) {
        for (const p of h.parts) {
          if (run.name.endsWith('supply') && p.part === 'inductor') continue;                            // the supply ends on the first inductor
          expect(Math.abs(x - p.x) < p.w * 0.6 + run.half && Math.abs(z - p.z) < p.d / 2 + 0.02 + run.half, `${run.name} over the ${p.part} at ${p.x}, ${p.z}`).toBe(false);
        }
        if (h.chip) expect(Math.abs(x - h.chip.x) < h.chip.w / 2 - 0.04 && Math.abs(z - L.chipZ) < h.chip.d / 2 - 0.04, `${run.name} over the chip`).toBe(false);
      }
      for (let i = 0; i < runs.length; i++) for (let j = 0; j < i; j++) for (const [x, z] of walk(runs[i].points)) for (let k = 1; k < runs[j].points.length; k++)
        if (near(runs[j].points[k - 1], runs[j].points[k], x, z) <= runs[i].half + runs[j].half) throw new Error(`${runs[i].name} meets ${runs[j].name} at ${x.toFixed(3)}, ${z.toFixed(3)}`);
    }
  });
});
