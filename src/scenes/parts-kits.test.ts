// The compute levels' parts kits (12/10/2026; research/unreal-carryback-2026-12-03.md, sections 38 and 39). The Unreal
// build's modelled parts are merged into the trays' and racks' model files by tools/merge-link-kit.mjs. This reads each
// file's node list (the GLB's JSON chunk; no geometry is decoded) and pins what the levels rely on: the kit is there,
// and Vera Rubin's cold-plate fittings hang under the cooling layer's node, which the lift control moves.
// @ts-expect-error Vitest provides Node builtins.
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

type Node = { name?: string; children?: number[]; extras?: Record<string, unknown> };
const nodesOf = (file: string): Node[] => {
  const b = readFileSync(`public/models/${file}.glb`), length = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + length).toString('utf8')).nodes;
};
const kit = (nodes: Node[]) => nodes.filter(n => n.extras?.kit);

describe('the trays carry the parts kit', () => {
  for (const [accel, count] of [['rubin', 23], ['gb200', 20], ['gb300', 21], ['h100', 7]] as const) {
    it(`${accel}: ${count} kit meshes, named for their materials`, () => {
      const nodes = nodesOf(`compute-tray-${accel}`), parts = kit(nodes);
      expect(parts).toHaveLength(count);
      for (const p of parts) expect(p.name).toMatch(/^Blender (hardware|cooling) kit Tray /);
      // seated modules with their pull tabs on every tray
      expect(parts.some(p => p.name === 'Blender hardware kit Tray pull tab')).toBe(true);
    });
  }
  it('Vera Rubin\'s cold-plate fittings ride with the cooling layer', () => {
    const nodes = nodesOf('compute-tray-rubin'), layer = nodes.find(n => n.name === 'IFX_COOLING_LAYER')!;
    const cold = kit(nodes).filter(n => n.extras!.ifxLayer === 'cooling');
    expect(cold.map(n => n.name).sort()).toEqual(['Blender cooling kit Tray fitting steel', 'Blender cooling kit Tray screw steel', 'Blender cooling kit Tray seal black']);
    for (const n of cold) expect(layer.children).toContain(nodes.indexOf(n));
    // and nothing else of the kit does
    for (const n of kit(nodes).filter(n => n.extras!.ifxLayer !== 'cooling')) expect(layer.children).not.toContain(nodes.indexOf(n));
  });
});

describe('the racks carry the parts kit', () => {
  for (const [accel, count] of [['rubin', 38], ['gb200', 37], ['gb300', 37], ['h100', 15]] as const) {
    it(`${accel}: ${count} kit meshes at the model's root`, () => {
      const nodes = nodesOf(`compute-rack-${accel}`), parts = kit(nodes);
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
  it('capacitors, a finned laser module and its spring fingers, in the ring design\'s groups', () => {
    for (const name of ['CPO_RING_PACKAGE__MLCC capacitor body', 'CPO_RING_PACKAGE__MLCC capacitor termination',
      'CPO_ELS__Laser module heat-sink fins', 'CPO_ELS__Satin nickel retainers', 'CPO_INTERFACES__Polished screw heads']) expect(names).toContain(name);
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
