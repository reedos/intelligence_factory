// The fibers dressed on the hall's rack fronts: the plan (hall-rack-fiber-plan.js), the record the Blender generator
// reads (tools/blender/references/hall-rack-fibers.json), the files it wrote (public/models/hall-racks*.glb and .png)
// and the rack level's own records agree, and the dressing keeps to its place on the front.
import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { gltfLoader } from './gltf-loader.js';
import { U, LAYOUT, trayY } from './nvl72-layout.js';
import { NVL_FRONT } from './nvl-tray-layout.js';
import { modulePorts } from './lid-labels.js';
import { MGMT_ROWS, jackOf } from './rack-mgmt-plan.js';
import {
  FIBER_SET, FIBER_VARIANTS, FIBER_TRIANGLES, FIBER_FAR_TRIANGLES, FIBER_JACKET_HEX, AISLE_JACKET_HEX, AISLE_CORD_HEX, FIBER_RACKS, FIBER_DRESS, RACK_FRONT, RUBIN_CAGES, APC_SHELL_HEX, STRIP_STEEL_HEX, MGMT_CORD_HEX,
  rackFiberPlan, rackFiberReference,
} from './hall-rack-fiber-plan.js';

const text = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const bytes = (path: string): Uint8Array => readFileSync(new URL(path, import.meta.url));
const round = (v: unknown): unknown => typeof v === 'number' ? +v.toFixed(6) : Array.isArray(v) ? v.map(round)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as object).map(([k, x]) => [k, round(x)])) : v;
const FILES: Record<string, string> = { nvl: 'hall-racks', rubin: 'hall-racks-rubin' };
const LEADS: Record<string, number> = { nvl: 72, rubin: 144 };
const lin = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const BLACK = [0.022, 0.022, 0.024];                                   // the managers and the connectors' bodies
const rgb = (hex: number) => [16, 8, 0].map(s => lin(((hex >> s) & 255) / 255));

describe('the rack-front fiber plan', () => {
  it('takes one single-mode lead from every cage the rack level draws: four a tray on GB200 and GB300, eight on Vera Rubin, none on DGX H100', () => {
    expect(rackFiberPlan('h100')).toBeNull();
    const trays = LAYOUT.filter((k: string) => k === 'compute').length;
    expect(trays).toBe(18);
    for (const accel of ['gb200', 'gb300', 'rubin']) {
      const plan = rackFiberPlan(accel)!;
      expect(modulePorts(accel), `${accel} leads a module`).toBe(1);
      const perTray = accel === 'rubin' ? 8 : 4;
      expect(plan.leadsPerTray, accel).toBe(perTray);
      expect(plan.ports, accel).toHaveLength(trays * perTray);
      // each tray's leads leave its own cages: the places rack-optics.js plugs its leads into
      const cages = accel === 'rubin' ? RUBIN_CAGES.x.flatMap((x: number) => RUBIN_CAGES.y.map((y: number) => [x * 0.1, y * 0.1]))
        : (NVL_FRONT as any)[accel].cageX.map((x: number) => [x * 0.1, (NVL_FRONT as any)[accel].cageY * 0.1]);
      LAYOUT.forEach((kind: string, row: number) => {
        const here = plan.ports.filter((p: { row: number }) => p.row === row);
        expect(here, `${accel} row ${row} (${kind})`).toHaveLength(kind === 'compute' ? perTray : 0);
        for (const [x, yb] of cages) if (kind === 'compute')
          expect(here.some((p: { x: number; y: number }) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - (trayY(row, accel) - U / 2 + yb)) < 1e-6), `${accel} row ${row} cage ${x}`).toBe(true);
      });
    }
    expect(FIBER_SET).toEqual({ gb200: 'nvl', gb300: 'nvl', rubin: 'rubin' });
  });

  it('takes one management cord from every compute and switch tray, from the jack the rack level cables', () => {
    const H = FIBER_DRESS.cord.harness;
    expect(H.columns * H.deep).toBeGreaterThanOrEqual(27);
    for (const accel of ['gb200', 'gb300', 'rubin']) {
      const plan = rackFiberPlan(accel)!;
      expect(plan.jacks, accel).toHaveLength(27);
      // the rack level cables 25 (two trays are drawn pulled out, unplugged); the hall's racks have every tray home
      for (const row of MGMT_ROWS) { const j = jackOf(row, accel); expect(plan.jacks.some((q: { row: number; x: number; y: number }) => q.row === row && Math.abs(q.x - j.x) < 1e-6 && Math.abs(q.y - j.y) < 1e-6), `${accel} row ${row}`).toBe(true); }
      expect(plan.jacks.filter((q: { kind: string }) => q.kind === 'switch'), accel).toHaveLength(9);
    }
    // the harness stands between the pulls and the edge's cable manager, in front of the trays' lips, behind GB200's multimode risers
    expect(H.x - FIBER_DRESS.cord.r).toBeGreaterThan(RACK_FRONT.relief.pullX[1]);
    expect(H.x + (H.columns - 1) * H.xPitch + FIBER_DRESS.cord.r).toBeLessThan(FIBER_DRESS.frame.x0);
    expect(H.z - FIBER_DRESS.cord.r).toBeGreaterThan(RACK_FRONT.relief.lipZ);
    expect(H.z + (H.deep - 1) * H.zPitch + FIBER_DRESS.cord.r).toBeLessThan(RACK_FRONT.breakout.z - RACK_FRONT.breakout.r);
  });

  it('draws the jackets in the shades of the aisle, still the yellow and the blue the site keys', () => {
    const hsl = (hex: number) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    const warm = hsl(AISLE_JACKET_HEX), site = hsl(FIBER_JACKET_HEX), cord = hsl(AISLE_CORD_HEX), blue = hsl(MGMT_CORD_HEX);
    expect(warm.h * 360).toBeGreaterThan(38); expect(warm.h * 360).toBeLessThan(site.h * 360); expect(warm.s).toBeGreaterThan(0.5);
    expect(Math.abs(cord.h - blue.h) * 360).toBeLessThan(15); expect(cord.l).toBeLessThan(blue.l);
    expect(rackFiberReference().jacket).toBe(AISLE_JACKET_HEX); expect(rackFiberReference().cord).toBe(AISLE_CORD_HEX);
  });

  it('repeats the numbers it cannot import, exactly', () => {
    expect(text('./fiber-routing.js')).toMatch(new RegExp(`export const FIBER_JACKET = 0x${FIBER_JACKET_HEX.toString(16)};`));
    const rubin = JSON.parse(text('../../tools/blender/kits/rubin-tray/layout.json')).RUBIN_FRONT ?? JSON.parse(text('../../tools/blender/kits/rubin-tray/layout.json')).constants.RUBIN_FRONT;
    rubin.cageX.forEach((x: number, i: number) => expect(RUBIN_CAGES.x[i]).toBeCloseTo(x, 3)); expect(RUBIN_CAGES.x).toHaveLength(4);
    rubin.cageY.forEach((y: number, i: number) => expect(RUBIN_CAGES.y[i]).toBeCloseTo(y, 3)); expect(RUBIN_CAGES.y).toHaveLength(2);
    const hall = text('./hall.js'), R = RACK_FRONT.riser;
    // hall.js rackDrop(): the riser these fibers keep clear of, and the patch termination it leaves from
    expect(hall).toContain('const h100=model.accel.id===\'h100\',fs=h100?-k.f:k.f,y=h100?1.108:1.333375;');
    expect(hall).toContain('const x=k.x+.20,z=k.z+fs*(.62+RDZ),rail=k.x+.255;');
    expect(hall).toContain('N.box(.025,.035,.018,patchTerm,rail,2.327,k.z+fs*(.70+RDZ));');
    expect(hall).toContain('[rail,2.34,k.z+fs*(.70+RDZ)]');
    expect(hall).toContain('const RDZ = (rackD - 1.2) / 2;');
    expect([R.plugX, R.y, R.railX, R.top, R.r]).toEqual([0.20, 1.333375, 0.255, 2.34, 0.006]);
    expect(R.out).toBeCloseTo(0.62 + 0.10 - 0.065, 9);                 // .62 + RDZ, then .10 out, for the 1.07 m cabinet
    expect(R.topZ).toBeCloseTo(0.70 - 0.065, 9);
    expect(RACK_FRONT.cabinet).toBeCloseTo(1.07 / 2, 9);
    expect(hall).toMatch(new RegExp(`mpoBody = new THREE\\.MeshStandardMaterial\\(\\{ color: 0x${APC_SHELL_HEX.toString(16)},`));
    expect(text('../kit.js')).toMatch(new RegExp(`darkSteel: std\\(0x${STRIP_STEEL_HEX.toString(16)},`));
    expect(hall).toMatch(new RegExp(`mgmtCord = new THREE\\.MeshStandardMaterial\\(\\{ color: 0x${MGMT_CORD_HEX.toString(16)},`));
    // GB200's multimode risers (hall-breakout.js): the one place the hall's own fronts carry aqua; the dressing passes in front of them
    expect(text('./hall-breakout.js')).toContain('Multimode fiber jacket (aqua)');
  });

  it('is the record the Blender generator read', () => {
    expect(JSON.parse(text('../../tools/blender/references/hall-rack-fibers.json'))).toEqual(round(rackFiberReference()));
  });

  it('keeps every part of the dressing under the line the data layer\'s parallelism bands are seen across', () => {
    const C = FIBER_DRESS.ceiling, under = (y: number, z: number) => y <= C.y - C.slope * (z - C.z0) + 1e-9;
    expect(under(FIBER_DRESS.frame.y1, FIBER_DRESS.frame.body)).toBe(true);
    expect(under(FIBER_DRESS.strip.plate.y1, FIBER_DRESS.strip.plate.z1)).toBe(true);
    expect(under(FIBER_DRESS.strip.y + FIBER_DRESS.strip.shells.h / 2, FIBER_DRESS.strip.shells.z1)).toBe(true);
    expect(under(FIBER_DRESS.ribbon.top, FIBER_DRESS.frame.bar[1])).toBe(true);
    // the rack's label, on its holder: under that line too, over the dressing, and as near behind the riser as leaves it
    // clear. Further back, the riser hangs in front of the letters from most of the aisle
    const label = RACK_FRONT.label, riser = RACK_FRONT.riser;
    expect(under(label.y1 + 0.002, label.stand)).toBe(true); expect(label.y0 - 0.002).toBeGreaterThan(FIBER_DRESS.frame.y1);
    expect(riser.topZ - riser.patch.d / 2 - label.stand).toBeGreaterThan(0.005); expect(riser.topZ - label.stand).toBeLessThan(0.02);
    expect(label.halfWidth + 0.002).toBeLessThan(riser.railX - riser.patch.w / 2);
    // the bands themselves: hall.js lays them at y 2.34, 0.03 thick, 1.0 deep
    expect(text('./hall.js')).toContain('const tintGeo = new THREE.BoxGeometry(RW - 0.08, 0.03, 1.0)');
    expect(text('./hall.js')).toContain('tints[i % 4].push(mtx(k.x, 2.34, z));');
  });
});

describe('the rack-front fiber files', () => {
  const sets: Record<string, THREE.Mesh[]> = {}, far: Record<string, THREE.Mesh> = {}, loom: Record<string, THREE.Mesh> = {};
  beforeAll(async () => {
    for (const [set, file] of Object.entries(FILES)) {
      const b = bytes(`../../public/models/${file}.glb`);
      const g = await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '');
      g.scene.updateMatrixWorld(true);
      sets[set] = [...FIBER_VARIANTS].map(v => g.scene.getObjectByName(`${set.toUpperCase()}_${v}`) as THREE.Mesh);
      far[set] = g.scene.getObjectByName(`${set.toUpperCase()}_far`) as THREE.Mesh;
      loom[set] = g.scene.getObjectByName(`${set.toUpperCase()}_loom`) as THREE.Mesh;
    }
  });

  for (const set of Object.keys(FILES)) {
    it(`${set}: four variants of one rack, each one mesh inside the web's budget, in the order the racks take them`, () => {
      expect(sets[set].every(m => m?.isMesh)).toBe(true);
      const order = sets[set][0].userData.ifxOrder as string;
      expect(order).toHaveLength(FIBER_RACKS);
      expect(order.slice(0, 8)).toBe('dbdcdbac');                        // the Unreal build's first eight racks (ue_if_aisle.py, seed 12)
      for (let i = 1; i < order.length; i++) expect(order[i], `rack ${i}`).not.toBe(order[i - 1]);
      for (const mesh of sets[set]) {
        const triangles = mesh.geometry.index!.count / 3;
        expect(mesh.userData.ifxLeads, mesh.name).toBe(LEADS[set]);
        expect(mesh.userData.ifxTriangles, mesh.name).toBe(triangles);
        expect(triangles, mesh.name).toBeLessThanOrEqual(15600);
        expect(Math.floor(FIBER_TRIANGLES / triangles), `${mesh.name} racks drawn as strands`).toBeGreaterThanOrEqual(16);
        expect(mesh.userData.ifxOrder, mesh.name).toBe(order);
        expect((mesh.material as THREE.Material).name, mesh.name).toBe('Optical fiber jacket');
      }
    });

    it(`${set}: every lead starts at its cage, and nothing leaves the front's band, crosses the riser or stands over the bands' sight line`, () => {
      const plan = rackFiberPlan(set === 'rubin' ? 'rubin' : 'gb300')!, L = FIBER_DRESS.lead, R = RACK_FRONT.riser, C = FIBER_DRESS.ceiling;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), line = new THREE.Line3(), near = new THREE.Vector3();
      const riser: [number, number, number][] = [[R.plugX, R.y, RACK_FRONT.cabinet + 0.056], [R.plugX, R.y, R.out], [R.railX, R.y, R.out], [R.railX, R.top, R.topZ]];
      for (const mesh of sets[set]) {
        const pos = mesh.geometry.attributes.position, box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute).applyMatrix4(mesh.matrixWorld);
        expect(box.min.x, mesh.name).toBeGreaterThanOrEqual(-RACK_FRONT.halfWidth); expect(box.max.x, mesh.name).toBeLessThanOrEqual(RACK_FRONT.halfWidth);
        expect(box.min.z, mesh.name).toBeGreaterThanOrEqual(RACK_FRONT.cabinet); expect(box.max.z, mesh.name).toBeLessThanOrEqual(RACK_FRONT.reach);
        // inside the far racks' image, so a rack looks the same drawn either way
        expect(box.min.x, mesh.name).toBeGreaterThanOrEqual(FIBER_DRESS.card.x0); expect(box.max.x, mesh.name).toBeLessThanOrEqual(FIBER_DRESS.card.x1);
        expect(box.min.y, mesh.name).toBeGreaterThanOrEqual(FIBER_DRESS.card.y0); expect(box.max.y, mesh.name).toBeLessThanOrEqual(FIBER_DRESS.frame.y1 + 1e-6);
        const starts = new Set<string>(), plugs = new Set<number>(); let closest = Infinity, over = -Infinity;
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          over = Math.max(over, p.y - (C.y - C.slope * (p.z - C.z0)));
          if (Math.abs(p.z - L.start) < 0.004) for (const q of plan.ports) if (Math.hypot(p.x - q.x, p.y - q.y) < L.bootR + 0.0005) starts.add(`${q.row}:${q.x}:${q.y}`);
          if (Math.abs(p.z - L.start) < 0.004) for (const q of plan.jacks) if (Math.hypot(p.x - q.x, p.y - q.y) < FIBER_DRESS.cord.bootR + 0.0005) plugs.add(q.row);
          // the riser stands at one edge, but a rack that faces the other way carries the same strands mirrored: both edges
          for (const side of [1, -1]) for (let k = 1; k < riser.length; k++) {
            line.set(a.set(side * riser[k - 1][0], riser[k - 1][1], riser[k - 1][2]), b.set(side * riser[k][0], riser[k][1], riser[k][2]));
            closest = Math.min(closest, line.closestPointToPoint(p, true, near).distanceTo(p));
          }
        }
        expect(starts.size, `${mesh.name} cages with a lead`).toBe(plan.ports.length);
        expect(plugs.size, `${mesh.name} jacks with a cord`).toBe(plan.jacks.length);
        expect(closest, `${mesh.name} clear of the riser`).toBeGreaterThan(R.r + 0.001);
        expect(over, `${mesh.name} under the sight line`).toBeLessThanOrEqual(1e-6);
      }
    });

    it(`${set}: every lead leaves its own pale boot at its port, falling and straight on, and never folds back over it or kinks`, () => {
      // read from the file: a boot is one pale piece of two rings, and its strand starts on the boot's outer ring. A loop
      // that rose out of its boot fell back across it, so the aisle saw a yellow strand cut off in the air (12/24/2026)
      const plan = rackFiberPlan(set === 'rubin' ? 'rubin' : 'gb300')!, L = FIBER_DRESS.lead, sides = L.loop[set as 'nvl' | 'rubin'].sides;
      for (const mesh of sets[set]) {
        const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color, index = mesh.geometry.index!;
        const at = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        const mid = (ids: number[]) => ids.reduce((m, i) => m.add(at(i)), new THREE.Vector3()).divideScalar(ids.length);
        const next: Set<number>[] = Array.from({ length: pos.count }, () => new Set());
        for (let t = 0; t < index.count; t += 3) { const [a, b, c] = [0, 1, 2].map(k => index.getX(t + k)); next[a].add(b).add(c); next[b].add(a).add(c); next[c].add(a).add(b); }
        // the rings of a strand in order, walked from its first one
        const rings = (first: number[]) => { const out = [first], seen = new Set(first); for (;;) { const ring = [...new Set(out[out.length - 1].flatMap(i => [...next[i]]))].filter(i => !seen.has(i)); if (!ring.length) return out; ring.forEach(i => seen.add(i)); out.push(ring); } };
        const pale = (i: number) => col.getX(i) > 0.46 && col.getX(i) < 0.68 && Math.abs(col.getX(i) - col.getY(i)) < 0.02 && col.getX(i) - col.getZ(i) < 0.05;
        const key = (v: THREE.Vector3) => v.toArray().map(c => Math.round(c * 2e4)).join();
        const where = new Map<string, number[]>(); for (let i = 0; i < pos.count; i++) { const k = key(at(i)); where.set(k, [...(where.get(k) || []), i]); }
        let sharpest = 0, folded = 0, nearest = Infinity;
        for (const q of plan.ports) {
          const foot: number[] = [];
          for (let i = 0; i < pos.count; i++) if (pale(i)) { const p = at(i); if (Math.abs(p.z - L.bootZ) < 4e-3 && Math.hypot(p.x - q.x, p.y - q.y) < L.bootR + 5e-4) foot.push(i); }
          expect(foot.length, `${mesh.name} port ${q.row} ${q.x.toFixed(3)}: a pale boot`).toBe(sides);
          const boot = rings(foot); expect(boot).toHaveLength(2);
          const start = boot[1].flatMap(i => where.get(key(at(i)))!.filter(k => !pale(k)));
          expect(start.length, `${mesh.name} port ${q.row} ${q.x.toFixed(3)}: a strand on the boot's end`).toBe(sides);
          const line = [mid(foot), ...rings(start).map(mid)], turns = line.slice(1).map((p, i) => p.clone().sub(line[i]).normalize());
          expect(line[1].distanceTo(line[0]), 'the boot has its length').toBeCloseTo(L.bootLength, 3);
          expect(turns[0].y, `${mesh.name} port ${q.row} ${q.x.toFixed(3)}: the boot falls`).toBeLessThan(-0.1);
          for (let i = 1; i < turns.length; i++) sharpest = Math.max(sharpest, THREE.MathUtils.radToDeg(turns[i].angleTo(turns[i - 1])));
          // square on from the aisle: the strand past its first 8 mm stays off the boot
          const flat = (v: THREE.Vector3) => new THREE.Vector3(v.x, v.y, 0), body = new THREE.Line3(flat(line[0]), flat(line[0].clone().lerp(line[1], 0.8))), foot2 = new THREE.Vector3();
          let near = Infinity, along = 0; for (let i = 2; i < line.length; along += line[i].distanceTo(line[i - 1]), i++) for (let t = 0; t <= 1; t += 0.125) { if (along + t * line[i].distanceTo(line[i - 1]) < 0.008) continue; const p = flat(line[i - 1].clone().lerp(line[i], t)); near = Math.min(near, body.closestPointToPoint(p, true, foot2).distanceTo(p)); }
          nearest = Math.min(nearest, near); if (near < L.strandR + L.bootR * 0.4) folded++;
        }
        expect(folded, `${mesh.name}: strands lying over their own boots (nearest ${(nearest * 1000).toFixed(1)} mm)`).toBe(0);
        expect(sharpest, `${mesh.name}: the sharpest turn between two segments, degrees`).toBeLessThan(set === 'rubin' ? 48 : 38);
      }
    });

    it(`${set}: yellow strands, pale boots, blue management cords, black managers, the patch strip's steel and green; no aqua`, () => {
      // the aisle's shades of the two jackets, strand by strand, and darker where a strand lies behind the others or low on the rack
      const jacket = rgb(AISLE_JACKET_HEX), shell = rgb(APC_SHELL_HEX), steel = rgb(STRIP_STEEL_HEX), cord = rgb(AISLE_CORD_HEX);
      for (const mesh of sets[set]) {
        const col = mesh.geometry.attributes.color; expect(col, mesh.name).toBeDefined();
        const seen = { yellow: 0, pale: 0, blue: 0, black: 0, shell: 0, steel: 0 };
        for (let i = 0; i < col.count; i++) {
          const r = col.getX(i), g = col.getY(i), b = col.getZ(i);
          const like = (c: number[], tol: number) => Math.abs(r - c[0]) < tol && Math.abs(g - c[1]) < tol && Math.abs(b - c[2]) < tol;
          const tone = r / jacket[0];
          if (like(BLACK, 0.0062)) seen.black++;
          else if (tone > 0.22 && tone < 1.22 && Math.abs(g / (jacket[1] * tone) - 0.99) < 0.07 && Math.abs(b - jacket[2] * tone) < 0.02) seen.yellow++;
          else if (r > 0.46 && r < 0.68 && Math.abs(r - g) < 0.02 && r - b > 0 && r - b < 0.05) seen.pale++;
          else if (b / cord[2] > 0.5 && b / cord[2] < 1.12 && Math.abs(r - cord[0] * b / cord[2]) < 0.01 && Math.abs(g - cord[1] * b / cord[2]) < 0.015) seen.blue++;
          else if (like(shell, 0.02)) seen.shell++;
          else if (like(steel, 0.01)) seen.steel++;
          else throw new Error(`${mesh.name}: vertex ${i} has a color that is none of the dressing's (${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)})`);
        }
        for (const [name, n] of Object.entries(seen)) expect(n, `${mesh.name} ${name}`).toBeGreaterThan(0);
        expect(seen.shell, `${mesh.name}: one row of shells a ribbon`).toBe(2 * 24);
      }
    });

    it(`${set}: a far rack's sides are a few flat faces behind its image, in the dressing's own colors, and a frame stays inside the fibers' share`, () => {
      const mesh = far[set], F = FIBER_DRESS.frame, C = FIBER_DRESS.card, R = FIBER_DRESS.ribbon, H = FIBER_DRESS.cord.harness;
      expect(mesh?.isMesh).toBe(true);
      const triangles = mesh.geometry.index!.count / 3;
      expect(mesh.userData.ifxTriangles).toBe(triangles);
      expect(triangles).toBeLessThanOrEqual(FIBER_FAR_TRIANGLES);
      expect((mesh.material as THREE.Material).name).toBe('Optical fiber jacket');
      // the image stands at the ribbons' front, behind the managers' bars, and the sides behind the image
      expect(C.z).toBeGreaterThan(R.z + 3.5 * R.zPitch + FIBER_DRESS.lead.strandR); expect(C.z).toBeLessThanOrEqual(F.bar[0] + 1e-9);
      const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(mesh.matrixWorld);
      expect(box.min.z).toBeGreaterThan(RACK_FRONT.cabinet); 
      // all but the manager's fin, which parts one rack's yellow from the next one's, its fingers, which stand past the
      // fin and part it top to bottom, and the bands its loops hang in. The fin stands outside the riser, not in its way
      expect(box.max.z).toBeCloseTo(F.bar[1], 5); expect(F.fin.z).toBeLessThan(F.bar[1]); expect(F.bar[1]).toBeLessThanOrEqual(RACK_FRONT.reach);
      expect(F.fin.x).toBeGreaterThan(RACK_FRONT.riser.railX + 0.018);
      expect(box.min.x).toBeCloseTo(-F.x1, 5); expect(box.max.x).toBeCloseTo(F.x1, 5);
      expect(box.min.y).toBeGreaterThanOrEqual(C.y0 - 1e-6); expect(box.max.y).toBeLessThanOrEqual(F.y1 + 1e-6);
      // black manager, yellow ribbon, blue harness: each there, nothing else
      const col = mesh.geometry.attributes.color, pos = mesh.geometry.attributes.position, seen = { yellow: 0, blue: 0, black: 0 };
      const jacket = rgb(AISLE_JACKET_HEX), cord = rgb(AISLE_CORD_HEX), p = new THREE.Vector3();
      for (let i = 0; i < col.count; i++) {
        const like = (c: number[], tol: number) => Math.abs(col.getX(i) - c[0]) < tol && Math.abs(col.getY(i) - c[1]) < tol && Math.abs(col.getZ(i) - c[2]) < tol;
        p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        const tone = col.getX(i) / jacket[0];
        if (tone > 0.3 && tone < 1.15 && like(jacket.map(c => c * tone), 0.01)) seen.yellow++;
        else if (like(cord, 0.01)) { seen.blue++; expect(p.x, 'the harness stands between the right-hand pulls and the cable manager at that edge').toBeGreaterThan(RACK_FRONT.relief.pullX[1]); expect(p.x).toBeLessThan(F.x0); expect(p.z).toBeLessThan(H.z + H.deep * H.zPitch); }
        else if (like(BLACK, 0.004)) seen.black++;
        else throw new Error(`${mesh.name}: vertex ${i} has a color that is none of the dressing's`);
      }
      for (const [name, n] of Object.entries(seen)) expect(n, `${mesh.name} ${name}`).toBeGreaterThan(0);
      // a whole frame, as the plan counts the fibers' share (200,000 triangles, 350,000 since round 2 gave the far racks fingers and loops and each riser its strands; the fiber jackets' rebuild gave back 540,000): the strands on the nearest racks, the image
      // (two triangles) and the sides on every other rack, and the two stand-in boxes a rack the one-material passes draw
      const perRack = Math.max(...sets[set].map(m => m.geometry.index!.count / 3)), most = Math.floor(FIBER_TRIANGLES / perRack);
      expect(most * perRack + (FIBER_RACKS - most) * (2 + triangles) + FIBER_RACKS * (2 * 12 + FIBER_DRESS.loom.strands * 12)).toBeLessThanOrEqual(350000);
    });

    it(`${set}: the strands behind a riser run from its patch termination into the duct's outlet and leave its front free`, () => {
      const mesh = loom[set], L = FIBER_DRESS.loom, R = RACK_FRONT.riser;
      expect(mesh?.isMesh).toBe(true); expect(mesh.geometry.index!.count / 3).toBe(L.strands * 12);
      const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(mesh.matrixWorld);
      expect(box.min.y).toBeCloseTo(L.y[0], 2); expect(L.y[0]).toBeGreaterThanOrEqual(R.patch.y + R.patch.h / 2 - 0.002);   // on the termination's top
      expect(box.max.y).toBeCloseTo(L.y[2], 2); expect(box.max.x).toBeLessThan(0.0265); expect(box.min.x).toBeGreaterThan(-0.0265);
      expect(box.max.z, 'behind the riser: the flow in it stays in view').toBeLessThan(0.001); expect(box.min.z).toBeGreaterThan(-0.0165);
    });

    it(`${set}: the far racks' image holds the four variants side by side, in the card's own shape`, () => {
      const png = bytes(`../../public/models/${FILES[set]}.png`), view = new DataView(png.buffer, png.byteOffset, png.byteLength);
      expect([...png.subarray(1, 4)].map(c => String.fromCharCode(c)).join('')).toBe('PNG');
      const w = view.getUint32(16), h = view.getUint32(20), C = FIBER_DRESS.card;
      expect(png[25], 'color type: RGBA').toBe(6);
      expect(w % FIBER_VARIANTS.length).toBe(0);
      expect((w / FIBER_VARIANTS.length) / h).toBeCloseTo((C.x1 - C.x0) / (C.y1 - C.y0), 3);
      expect(w * h * 4 * 4 / 3 / 2 ** 20, 'megabytes on the graphics card, with its smaller copies').toBeLessThan(3);
    });
  }
});

describe('the rack-front fibers in the hall', () => {
  let fibers: any;
  beforeAll(async () => {
    const noop = () => undefined;
    const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k: string) => k in t ? t[k] : noop });
    vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
    fibers = await import('./hall-rack-fibers.js');
  });
  afterAll(() => vi.unstubAllGlobals());

  it('loads nothing and adds nothing where it has no files: a bare preload, a phone, DGX H100, the tests\' own hall', async () => {
    await expect(fibers.preloadRackFibers()).resolves.toBeUndefined();
    await expect(fibers.preloadRackFibers({ model: { accel: { id: 'gb300' } }, quality: { mobile: true } })).resolves.toBeUndefined();
    await expect(fibers.preloadRackFibers({ model: { accel: { id: 'h100' } }, quality: { mobile: false } })).resolves.toBeUndefined();
    const scene = new THREE.Scene(), near = new THREE.Group(), viewWatch: unknown[] = [];
    fibers.addRackFibers({ scene, near, viewWatch, model: { accel: { id: 'gb300' } }, quality: { mobile: false }, rackMx: [{ x: 0, z: 0, f: 1 }] });
    fibers.addRackFibers({ scene, near, viewWatch, model: { accel: { id: 'gb300' } }, quality: { mobile: true }, rackMx: [{ x: 0, z: 0, f: 1 }] });
    expect(near.children).toHaveLength(0); expect(viewWatch).toHaveLength(0); expect(scene.userData.rackFibers).toBeUndefined();
  });
});
