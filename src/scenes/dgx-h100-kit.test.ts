// The DGX H100 server model (12/26/2026, tools/blender/dgx-h100-kit.py): the shipped files hold what the record (dgx-h100-layout.js,
// measured on NVIDIA's own figures) says, at its places, and the rack's three closed servers wear the server level's own rear.
// Every number here is read off the files' geometry: a record edited without a rebuild fails.
import { beforeAll, describe, it, expect } from 'vitest';
import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { DGX, DGX_RACK, DGX_SHEETS, dgxRackZ, dgxServerY } from './dgx-h100-layout.js';
import { OSFP_U, QSFP_U } from './osfp-size.js';
import { modulePorts } from './lid-labels.js';
import { outsideHole, sheetOf } from './pierced-sheet.js';

const DR: any = DGX, OS: any = OSFP_U, QS: any = QSFP_U;
type Piece = { lo: number[]; hi: number[]; at: number[]; size: number[] };
let tray: Document, rack: Document;
beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  [tray, rack] = await Promise.all(['tray', 'rack'].map(k => io.read(`public/models/compute-${k}-h100.glb`)));
}, 30000);

/** The connected pieces of one node of the tray's file, in its own units (10 cm). */
function pieces(name: string): Piece[] {
  const node = tray.getRoot().listNodes().find(n => n.getName() === name)!; expect(node, name).toBeTruthy();
  const m = node.getWorldMatrix(), out: Piece[] = [], e: number[] = [];
  for (const p of node.getMesh()!.listPrimitives()) {
    const a = p.getAttribute('POSITION')!, index = p.getIndices()!.getArray()!;
    const w = Array.from({ length: a.getCount() }, (_, i) => { a.getElement(i, e); return [0, 1, 2].map(k => (m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + m[12 + k]) * 10); });
    const root = w.map((_, i) => i), find = (i: number) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, same = new Map<string, number>();
    w.forEach((v, i) => { const k = v.map(q => q.toFixed(4)).join(); if (same.has(k)) root[i] = find(same.get(k)!); else same.set(k, i); });
    for (let t = 0; t < index.length; t += 3) { const r = find(index[t]); root[find(index[t + 1])] = r; root[find(index[t + 2])] = r; }
    const box = new Map<number, { lo: number[]; hi: number[] }>();
    w.forEach((v, i) => { const k = find(i), b = box.get(k) || box.set(k, { lo: [...v], hi: [...v] }).get(k)!; v.forEach((q, j) => { b.lo[j] = Math.min(b.lo[j], q); b.hi[j] = Math.max(b.hi[j], q); }); });
    for (const b of box.values()) out.push({ ...b, at: b.lo.map((q, j) => (q + b.hi[j]) / 2), size: b.hi.map((q, j) => q - b.lo[j]) });
  }
  return out;
}
const xs = (list: Piece[]) => list.map(p => p.at[0]).sort((a, b) => a - b);
const near = (a: number[], b: number[], digits = 2) => { expect(a).toHaveLength(b.length); [...b].sort((p, q) => p - q).forEach((v, i) => expect(a[i]).toBeCloseTo(v, digits)); };

describe('the server model stands on its record', () => {
  it('eight GPU heat sinks in two rows of four, 84 mm apart: seven on the board and the front-right one in the cooling layer', () => {
    const cover = (p: Piece) => p.size[0] > .3 && p.size[2] > 1 && p.size[1] < .1;
    const fixed = pieces('Blender hardware kit Tray champagne').filter(cover), lifted = pieces('Blender cooling kit Tray champagne').filter(cover);
    expect(fixed).toHaveLength(7); expect(lifted).toHaveLength(1);
    expect(DGX.gpuX[1] - DGX.gpuX[0]).toBeCloseTo(.84, 6);
    for (const x of DGX.gpuX) for (const z of DGX.gpuZ) expect([...fixed, ...lifted].some(p => Math.abs(p.at[0] - x) < .02 && Math.abs(p.at[2] - z) < .02), `a cover over the GPU at ${x}, ${z}`).toBe(true);
  });
  it('the heat sinks are close stacks of level fins, as many as the record says, with no pipe in sight', () => {
    const level = (name: string) => pieces(name).filter(p => p.size[1] < .012 && p.size[2] > .4 && p.size[0] > .3);
    const gpu = level('Blender hardware kit Tray heat sink fins'), sw = level('Blender hardware kit Tray fin gray');
    for (const x of DGX.gpuX) for (const z of DGX.gpuZ) { const n = gpu.filter(p => Math.abs(p.at[0] - x) < .06 && Math.abs(p.at[2] - z) < .06).length; if (n) expect(n, `fins over the GPU at ${x}, ${z}`).toBe(DR.fins.gpu); }
    expect(gpu.length).toBe(7 * DR.fins.gpu); expect(sw.length % DR.fins.switch).toBe(0); expect(sw.length).toBeGreaterThan(0);
    const copper = pieces('Blender hardware kit Tray sink copper').filter(p => p.at[1] > 1.5 && p.size[1] > .5);
    expect(copper, 'copper standing up the stacks').toHaveLength(0);
  });
  it('four seated twin-port OSFP modules at the cages, each with its two MPO connectors', () => {
    const shells = pieces('Blender modules kit Tray module shell').filter(p => Math.abs(p.size[0] - OS.w) < .01);
    for (const x of DGX.cageX) expect(shells.some(p => Math.abs(p.at[0] - x) < .002), `a module at x ${x}`).toBe(true);
    for (const s of shells) expect(DGX.cageX.some((x: number) => Math.abs(s.at[0] - x) < .002)).toBe(true);
    for (const s of shells) expect(s.size[1]).toBeLessThanOrEqual(OS.h + .01);
    const ferrules = pieces('Blender modules kit Tray ferrule');
    for (const x of DGX.cageX) expect(ferrules.filter(p => Math.abs(p.at[0] - x) < OS.w / 2)).toHaveLength(modulePorts('h100'));
    expect(ferrules).toHaveLength(4 * modulePorts('h100'));
    expect(DGX.cageX[1] - DGX.cageX[0], 'cages side by side do not touch').toBeGreaterThanOrEqual(OS.cageW - 1e-9);
  });
  it("the storage cards' QSFP cages in their brackets: slots 1 and 3 on the right, slot 2 on the left", () => {
    const lips = pieces('Blender rear kit Tray cage steel').filter(p => Math.abs(p.size[0] - .201) < .002 && Math.abs(p.size[1] - .105) < .002), [low, high] = DR.cardY.map((y: number) => y + DR.storageDY);
    expect(QS.cageW).toBeCloseTo(.2, 1);
    near(xs(lips.filter(p => Math.abs(p.at[1] - low) < .005)), DR.storageX);
    near(xs(lips.filter(p => Math.abs(p.at[1] - high) < .005)), DR.storageX.filter((x: number) => x > 0));
    expect(lips).toHaveLength(6);
  });
  it('twelve fan modules in front, four across and three high, a champagne grip bar on each; two champagne ears', () => {
    const bars = pieces('Blender front kit Tray champagne').filter(p => p.size[0] < .12 && p.size[1] > .3 && p.size[1] < 1.2), ears = pieces('Blender front kit Tray champagne').filter(p => p.size[1] > 3);
    expect(new Set(bars.map(p => `${DGX.fanX.findIndex((x: number) => Math.abs(p.at[0] - x) < .5)}/${DGX.fanY.findIndex((y: number) => Math.abs(p.at[1] - y) < .5)}`)).size).toBe(12);
    near(xs(ears), DGX_RACK.ears.x.map((x: number) => x * 10), 1);
  });
  it('six supplies across the rear, an inlet in each', () => {
    const inlets = pieces('Blender rear kit Tray supply black').filter(p => Math.abs(p.at[1] - DR.inlet[1]) < .03);
    for (let i = 0; i < 6; i++) expect(inlets.some(p => Math.abs(p.at[0] - DR.psuX(i) - DR.inlet[0]) < .03), `an inlet at ${DGX.psuX(i)}`).toBe(true);
  });
});

describe("the rack's closed servers wear the server level's own rear (tools/dgx-rack-rears.mjs)", () => {
  it("each of its materials once in the file, drawn at the three closed servers, and in the server level's own rear or modules", () => {
    const mine = rack.getRoot().listNodes().filter(n => n.getExtras().dgxRear), names = tray.getRoot().listNodes().map(n => n.getName()); let triangles = 0;
    expect(mine.length).toBeGreaterThan(15);
    for (const n of mine) {
      const seats = (n.getExtension('EXT_mesh_gpu_instancing') as any).getAttribute('TRANSLATION'), material = n.getMesh()!.listPrimitives()[0].getMaterial()!.getName(), e: number[] = [];
      expect(seats.getCount(), n.getName()).toBe(3);
      [0, 1, 3].forEach((k, i) => { seats.getElement(i, e); expect(e[1]).toBeCloseTo(dgxServerY(k) - DGX_RACK.SU / 2, 5); expect(e[2]).toBeCloseTo(dgxRackZ().rear - DGX.ZB / 10, 5); });
      expect(names.some(q => q === `Blender rear kit ${material}` || q === `Blender modules kit ${material}` || q === `Blender hardware kit ${material}`), material).toBe(true);
      triangles += n.getMesh()!.listPrimitives().reduce((s, p) => s + p.getIndices()!.getCount() / 3, 0);
    }
    expect(triangles).toBeLessThan(18500);                             // one server; three are drawn
  });
});

describe('the pierced sheets', () => {
  it('every sheet material in both files has its record, and every record is used', () => {
    const used = new Set<string>();
    for (const doc of [tray, rack]) for (const m of doc.getRoot().listMaterials()) if (/^Tray sheet /.test(m.getName())) { expect(sheetOf(m.getName()), m.getName()).toBeTruthy(); used.add(sheetOf(m.getName())!.material); }
    expect([...used].sort()).toEqual(DGX_SHEETS.map((s: any) => s.material).sort());
    expect(sheetOf('Tray steel')).toBeNull();
  });
  it("holes stand on their lattice from the middle of the sheet, as far open as the record says, and none is cut by the sheet's edge", () => {
    for (const S of DGX_SHEETS as any[]) {
      const w = S.kind === 'slot' ? S.p * 6 : S.p * 9.3, h = (S.q ?? S.p) * (S.kind === 'slot' ? 3 : 7.4), n = 260; let open = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (outsideHole(S, -w + 2 * w * (i + .5) / n, -h + 2 * h * (j + .5) / n, w, h) < 0) open++;
      const want = S.kind === 'slot' ? S.open[0] * S.open[1] : S.open * S.open;
      expect(open / n / n, S.material).toBeGreaterThan(want * (S.whole ? .6 : .93)); expect(open / n / n, S.material).toBeLessThan(want * 1.07);
      if (S.kind === 'slot' || S.whole) for (let i = 0; i < 400; i++) { const t = -1 + 2 * i / 399; for (const [x, y] of [[w, t * h], [-w, t * h], [t * w, h], [t * w, -h]]) expect(outsideHole(S, x, y, w, h), S.material).toBeGreaterThan(0); }
    }
  });
});
