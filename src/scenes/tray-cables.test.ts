// The GB200/GB300 tray's internal high-speed cables, redrawn after research/tray-internal-cables-2026-10-31.md (10/31/2026).
// Reed asked what the in-tray cables are and how long they run. The research found: the NIC lanes ride Amphenol DensiLink
// OverPass cables (SemiAnalysis; Amphenol), round black braided cables plugged vertically into the NIC mezzanine's front edge
// and run through the gaps in the fan row (the HighYield GB200 photo; NVIDIA's top views) to the front OSFP cages, about
// 0.45-0.6 m each; PCIe to the BlueField-3 and the E1.S drives rides MCIO (and SlimSAS) twinax, in round braided sleeves like
// the cable on the photo's plugged board receptacle. This pins the drawing to that: what each cable joins, its form, its route
// through the fan row, its drawn length against the note's estimates, the Mirror Mezz stack under the mezzanine, the cable ties,
// and that no cable runs through another part or another cable.
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { auditFlows } from '../../tools/flow-audit.mjs';

let tray: any, L: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, any>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  [tray, L] = await Promise.all([import('./tray.js'), import('./nvl-tray-layout.js')]);
}, 30000);
afterAll(() => { vi.unstubAllGlobals(); });
const opts = (accel: string) => ({ quality: { mobile: false, shadows: false, reflections: false }, state: { mode: 'data' }, model: compute({ ...DEFAULT_SCENARIO, accel: accel as any }) });
const M = 0.1;   // metres per tray unit

// A cable assembly's length, connector to connector, in metres: the drawn cable (its polyline) plus the plug bodies it leaves
// from and ends in. DensiLink: the plug standing over its header, and the OverPass termination at the cage's rear (the note's
// estimate runs "to a cable-terminated cage rear"). MCIO: a vertical plug's body over its receptacle, a right-angle plug's body
// and strain relief behind its mating face, and the backplane plug on the drive housing. An x16 host cable is two x8 cables
// under one sleeve: each x8 is measured from its board plug, along its leg and the shared run, to its card plug.
function assembly(c: any, poly = c.poly) {
  const D = L.DENSILINK, P = L.MCIO.plug, vPlug = P.top - L.MCIO.v8.h, raPlug = P.out + P.relief, bpPlug = 0.065;
  const ends = c.kind === 'densilink' ? D.plug.h + 0.015 + D.term.d
    : c.kind === 'mcio16' ? vPlug + raPlug
    : bpPlug + (c.to === 'dpu' ? raPlug : vPlug);
  return (L.polyLength(poly) + ends) * M;
}

describe('NIC to cage: DensiLink OverPass, round, braided, two per NIC, through the fan row\'s side channels', () => {
  for (const accel of ['gb200', 'gb300']) it(`${accel}: each NIC's two cables leave its mezzanine's front edge vertically and end at its own cage's rear, with no board between`, () => {
    const F = L.NVL_FRONT[accel], C = F.cables, D = L.DENSILINK, MZ = L.NVL_MEZZ, SC = L.NVL_SIDE_CHANNEL;
    expect(F.riser).toBeNull();
    expect(C.densilink).toHaveLength(8);
    L.NVL_NIC.forEach(([nx]: number[], i: number) => {
      const mine = C.densilink.filter((c: any) => c.nic === i);
      expect(mine, `NIC ${i}`).toHaveLength(2);
      for (const c of mine) {
        expect(c.r * 2 * 100, 'cable across, mm').toBeGreaterThanOrEqual(8); expect(c.r * 2 * 100).toBeLessThanOrEqual(10);
        // the header on the mezzanine's front edge, in front of its own chip; the plug enters from above
        const [hx, hz] = c.head;
        expect(Math.abs(hx - nx)).toBeCloseTo(D.dx, 6);
        expect(hz + D.header.d / 2).toBeLessThanOrEqual(MZ.z1); expect(hz - D.header.d / 2).toBeGreaterThan(L.NVL_NIC[i][1] + 0.13);
        const [p0, p1] = c.poly;
        expect(Math.abs(p1[1] - p0[1]) / Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])).toBeGreaterThan(0.95);
        expect(p0[1]).toBeCloseTo(MZ.top + D.header.h + D.plug.h, 4);
        // through the fan row in the side channel on its own side, clear of the fan modules either side
        const inFans = c.poly.filter((p: number[]) => p[2] > SC.z0 && p[2] < SC.z1);
        expect(inFans.length).toBeGreaterThan(5);
        for (const p of inFans) expect(Math.abs(Math.abs(p[0]) - SC.x) + c.r, `x ${p[0]}`).toBeLessThan(SC.w / 2);
        expect(inFans.every((p: number[]) => Math.sign(p[0]) === Math.sign(nx))).toBe(true);
        // straight into the rear of its own NIC's cage, beside its pair-mate: no riser, no second hop
        const end = c.poly.at(-1);
        expect(Math.abs(end[0] - F.cageX[i])).toBeCloseTo(D.slot, 6); expect(end[1]).toBeCloseTo(F.cageY, 6);
        expect(end[2] + D.term.d).toBeCloseTo(F.cageZ - 0.25, 6);
      }
    });
  });
  for (const accel of ['gb200', 'gb300']) it(`${accel}: every cable's drawn length falls in the research note's estimate`, () => {
    const C = L.NVL_FRONT[accel].cables;
    // Q5 and the drawing spec: NIC to cage 0.45-0.6 m (no cable here crosses to the far bay); BlueField-3 host 0.4-0.45 m;
    // GB200 E1.S to the BlueField-3 0.15-0.3 m; GB300 E1.S to the ConnectX-8 0.4-0.47 m.
    // The host cable may run 2 cm over the estimate: NVIDIA's top view leads it along the module's inner wall (12/26/2026)
    const range: Record<string, [number, number]> = { densilink: [0.45, 0.6], mcio16: [0.4, 0.47], dpu: [0.15, 0.3], nic: [0.4, 0.47] };
    const runs = [...C.densilink.map((c: any) => [c, c.poly, `NIC ${c.nic}.${c.k}`]), ...C.host.flatMap((c: any) => c.x8.map((q: any, j: number) => [c, q, `host ${c.dpu} x8 ${j}`])),
      ...C.drive.map((c: any) => [c, c.poly, `drive ${c.drive}`])];
    for (const [c, poly, name] of runs) {
      const [lo, hi] = range[c.kind === 'mcio4' ? c.to : c.kind], len = assembly(c, poly);
      expect(len, `${name} ${len.toFixed(3)} m`).toBeGreaterThanOrEqual(lo);
      expect(len, `${name} ${len.toFixed(3)} m`).toBeLessThanOrEqual(hi);
    }
  });
  it('the NIC mezzanine stands on Mirror Mezz connectors, one per chip, at a stack Molex lists (5, 8 or 11 mm)', () => {
    const MZ = L.NVL_MEZZ;
    expect([0.05, 0.08, 0.11].some(s => Math.abs(MZ.stack - s) < 1e-9)).toBe(true);
    for (const [i, l] of L.NVL_NIC_LINK.entries()) {
      const bx = L.NVL_BOARD_X[L.NVL_NIC[i][0] < 0 ? 0 : 1];
      expect(Math.abs(l.connX - bx) + l.mmW / 2).toBeLessThan(MZ.w / 2);
      expect(l.connZ - l.mmD / 2).toBeGreaterThan(MZ.z0); expect(l.connZ + l.mmD / 2).toBeLessThan(MZ.z1);
    }
  });
});

describe('PCIe on MCIO: SemiAnalysis\' board connectors, NVIDIA\'s block-diagram endpoints', () => {
  it('GB200: one MCIO x16 (two 8X) and two SlimSAS x8 per board, the x16 cabled to that side\'s BlueField-3; GB300: two MCIO x16 per board, CPU 1\'s carrying the one BlueField-3', () => {
    const per = (accel: string, s: number) => L.NVL_FRONT[accel].boardPcie.filter((b: any) => Math.sign(b.x) === s);
    for (const s of [-1, 1]) {
      const g2 = per('gb200', s), g3 = per('gb300', s);
      expect(g2.filter((b: any) => b.kind === 'mcio8')).toHaveLength(2); expect(g2.filter((b: any) => b.kind === 'slimsas8')).toHaveLength(2);
      expect(g2.filter((b: any) => b.use === 'BlueField-3 host').map((b: any) => b.kind)).toEqual(['mcio8', 'mcio8']);
      expect(g3.filter((b: any) => b.kind === 'mcio8')).toHaveLength(4);
      expect(g3.filter((b: any) => b.use === 'BlueField-3 host')).toHaveLength(s > 0 ? 2 : 0);
    }
    for (const accel of ['gb200', 'gb300']) {
      const F = L.NVL_FRONT[accel], C = F.cables;
      expect(C.host).toHaveLength(F.dpuX.length);
      for (const c of C.host) {
        const h = F.dpuHost[c.dpu], s = Math.sign(F.dpuX[c.dpu]);
        // one braided x16 cable from its own CPU's board, its two x8 legs from the board's host receptacles to its own card's two
        expect(c.r * 2 * 100).toBeCloseTo(11.3, 1); expect(c.legR * 2 * 100).toBeCloseTo(8, 6);
        expect(Math.sign(c.board[0][0])).toBe(s);
        for (const [bx, bz] of c.board) expect(F.boardPcie.some((b: any) => b.x === bx && b.z === bz && b.use === 'BlueField-3 host')).toBe(true);
        c.legs.slice(0, 2).forEach((leg: number[][], j: number) => { expect(leg[0][0]).toBeCloseTo(c.board[j][0], 6); expect(leg[0][2]).toBeCloseTo(c.board[j][1], 6); });
        c.legs.slice(2).forEach((leg: number[][], j: number) => {
          const end = leg.at(-1)!; expect(end[0]).toBeCloseTo(c.card[j], 6); expect(end[2]).toBeLessThan(F.dpuCard.z0);   // into the card's rear edge, from behind
          expect(h.card.some(([x]: number[]) => Math.abs(x - c.card[j]) < 1e-9)).toBe(true);
          expect(Math.abs(c.card[j] - F.dpuX[c.dpu])).toBeLessThan(F.dpuCard.w / 2);
        });
      }
      // the host cable passes the fan row in its center channel, clear of the inner fans, leaving the side channels to the
      // DensiLink bundles (as the photo shows the gaps); it runs beside the bus converters, never over their fins
      const SC = L.NVL_SIDE_CHANNEL, inner = Math.min(...L.NVL_FANS.map((f: any) => Math.abs(f.x) - f.w / 2)), P = L.NVL_PDB;
      for (const c of C.host) {
        for (const p of c.trunk.filter((p: number[]) => p[2] > SC.z0 && p[2] < SC.z1)) expect(Math.abs(p[0]) + c.r, `host cable x ${p[0]}`).toBeLessThan(inner);
        for (const poly of [c.trunk, ...c.legs]) for (const p of poly) for (const x of P.ibcX)
          expect(Math.abs(p[0] - x) < P.ibc.w / 2 + c.r && Math.abs(p[2] - P.ibcZ) < P.ibc.d / 2 + c.r, `host cable over a converter at ${p}`).toBe(false);
      }
      for (const c of C.drive) for (const p of c.poly) for (const x of P.ibcX)
        expect(Math.abs(p[0] - x) < P.ibc.w / 2 + c.r && Math.abs(p[2] - P.ibcZ) < P.ibc.d / 2 + c.r, `drive cable over a converter at ${p}`).toBe(false);
      expect(C.drive).toHaveLength(4);
      for (const c of C.drive) expect(c.to).toBe(accel === 'gb200' ? 'dpu' : 'nic');
    }
  });
});

describe('cable ties hold the DensiLink bundles', () => {
  for (const accel of ['gb200', 'gb300']) it(`${accel}: one round each side's bundle just behind the fan row, one round each NIC's pair before its cage`, () => {
    const C = L.NVL_FRONT[accel].cables, SC = L.NVL_SIDE_CHANNEL;
    expect(C.ties).toHaveLength(2 + 4);
    for (const t of C.ties.slice(0, 2)) { expect(t.z).toBeLessThan(SC.z0); expect(t.z).toBeGreaterThan(SC.z0 - 0.1); expect(Math.abs((t.x0 + t.x1) / 2)).toBeCloseTo(SC.x, 1); }
    for (const t of C.ties) {
      const inside = C.densilink.filter((c: any) => c.poly.some((p: number[]) => Math.abs(p[2] - t.z) < 0.03 && p[0] > t.x0 && p[0] < t.x1 && p[1] > t.y0 && p[1] < t.y1));
      expect(inside.length, `tie at z ${t.z}`).toBeGreaterThanOrEqual(t.z < 0 ? 4 : 2);
    }
  });
});

describe('no cable runs through the tray\'s hardware or through another cable', () => {
  for (const accel of ['gb200', 'gb300']) it(`${accel}`, () => {
    const b = tray.build(opts(accel)), C = L.NVL_FRONT[accel].cables, CM = tray.CABLE_MATS, { cableFrames } = tray.cableSweeps;
    // the cables' own bodies are left out of the solids; their plugs, headers, receptacles and terminations stay in, so each
    // cable may only touch its own at its two ends
    const bodies = new Set([CM.sleeve.name, CM.boot.name, CM.mcioSleeve.name, CM.splitBoot.name]);
    b.scene.traverse((o: any) => { if (o.isMesh && !Array.isArray(o.material) && bodies.has(o.material.name)) o.userData.flowAuditIgnore = true; });
    // round runs: each DensiLink cable, each host cable's shared run and its four legs (one assembly: they meet under the split
    // boots), each drive cable
    const all = [...C.densilink.map((c: any) => ({ ...c, id: `NIC ${c.nic}.${c.k}`, set: `n${c.nic}.${c.k}` })),
      ...C.host.flatMap((c: any) => [{ poly: c.trunk, r: c.r, id: `host ${c.dpu}`, set: `h${c.dpu}` }, ...c.legs.map((poly: any, j: number) => ({ poly, r: c.legR, id: `host ${c.dpu} leg ${j}`, set: `h${c.dpu}` }))]),
      ...C.drive.map((c: any) => ({ ...c, id: `drive ${c.drive}`, set: `d${c.drive}` }))], lines: any[] = [];
    const name = (c: any) => c.id;
    const add = (pts: THREE.Vector3[], cls: string) => { const path = new THREE.CurvePath<THREE.Vector3>(); for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1])); lines.push({ cls, path, len: path.getLength(), group: new THREE.Group() }); };
    // six lines just inside each cable's skin
    for (const c of all) {
      const { P, T, W } = cableFrames(c.poly), N = P.map((_: any, i: number) => new THREE.Vector3().crossVectors(T[i], W[i]));
      for (let a = 0; a < 6; a++) { const t = a / 6 * Math.PI * 2; add(P.map((p: any, i: number) => p.clone().addScaledVector(W[i], Math.cos(t) * c.r * 0.85).addScaledVector(N[i], Math.sin(t) * c.r * 0.85)), name(c)); }
    }
    const res = auditFlows({ scene: b.scene, flows: lines }, THREE, { layers: ['flows'], conduit: /(?!)/, endRun: 0.07, samples: 300, skipCls: [] });
    const hits = res.report.flatMap((r: any) => r.issues.filter((i: any) => i.kind === 'inside').map((i: any) => `${r.cls} in ${i.part} at ${i.at}`));
    expect(hits).toEqual([]);
    // cable against cable, every round run sampled with its radius (a DensiLink cable's boot near its plug); the runs of one
    // host cable meet under their split boots and are not checked against each other
    const pts: { p: THREE.Vector3, r: number, c: number }[] = [];
    all.forEach((c: any, ci: number) => {
      let acc = 0;
      c.poly.forEach((q: number[], i: number) => {
        const p = new THREE.Vector3(...q); if (i) acc += p.distanceTo(new THREE.Vector3(...c.poly[i - 1]));
        pts.push({ p, r: c.kind === 'densilink' && acc < L.DENSILINK.boot.len ? L.DENSILINK.boot.r : c.r, c: ci });
      });
    });
    const H = 0.12, grid = new Map<string, number[]>(), key = (v: THREE.Vector3, a = 0, b2 = 0, c = 0) => `${Math.floor(v.x / H) + a},${Math.floor(v.y / H) + b2},${Math.floor(v.z / H) + c}`;
    pts.forEach((q, i) => { const k = key(q.p); (grid.get(k) || grid.set(k, []).get(k))!.push(i); });
    const clash = new Set<string>();
    pts.forEach((q, i) => {
      for (let a = -1; a <= 1; a++) for (let b2 = -1; b2 <= 1; b2++) for (let c = -1; c <= 1; c++) for (const j of grid.get(key(q.p, a, b2, c)) || []) {
        if (j <= i || all[pts[j].c].set === all[q.c].set) continue;
        if (q.p.distanceTo(pts[j].p) < q.r + pts[j].r - 0.001) clash.add(`${name(all[q.c])} x ${name(all[pts[j].c])}`);
      }
    });
    expect([...clash]).toEqual([]);
  }, 60000);
});

// 12/27/2026, second close-up review: cut cable ends, facets at bends, lines of light that left their cable
describe('the cables as drawn: smooth, seated in their plugs, their lines down the middle', () => {
  const off = (p: number[], P: number[][]) => Math.min(...P.slice(1).map((b, i) => {
    const a = P[i], d = b.map((v, k) => v - a[k]), t = Math.max(0, Math.min(1, d.reduce((s, v, k) => s + v * (p[k] - a[k]), 0) / (d.reduce((s, v) => s + v * v, 0) || 1)));
    return Math.hypot(...p.map((v, k) => v - a[k] - d[k] * t));
  }));
  for (const accel of ['gb200', 'gb300']) it(`${accel}`, async () => {
    const { nvlCourses } = await import('./nvl-cable-courses.js' as string), W = nvlCourses(accel), F = L.NVL_FRONT[accel], C = F.cables;
    expect([W.eth, W.trunk, W.leg, W.pcie, W.bus12, W.module12, W.management].map((q: any) => q.length)).toEqual([8, C.host.length, C.host.length * 4, 4, 4, 2, 2]);
    for (const c of Object.values(W).flat() as any[]) for (let i = 1; i < c.pts.length - 1; i++) {
      const [a, b] = [0, 1].map(k => c.pts[i + k].map((v: number, j: number) => v - c.pts[i + k - 1][j]));
      const turn = Math.acos(Math.min(1, a.reduce((s: number, v: number, j: number) => s + v * b[j], 0) / Math.hypot(...a) / Math.hypot(...b)));
      expect(turn * 180 / Math.PI, `${c.kind}: a corner at ${c.pts[i]}`).toBeLessThan(12);   // a bend of 5 mm radius, at points 1 mm apart
    }
    // each course stays with the cable the layout leads there: 6 mm at most, and that only where it is led into its plug
    for (const c of W.eth) { const P = C.densilink.find((q: any) => q.nic === c.nic && q.k === c.k).poly; for (const p of c.pts.filter((p: number[]) => p[1] < 0.3 && p[2] < 3.2)) expect(off(p, P)).toBeLessThan(0.06); }
    for (const [i, c] of W.pcie.entries()) for (const p of c.pts.slice(12, -40)) expect(off(p, C.drive[i].poly)).toBeLessThan(0.075);
    // and none cuts the power board's black input cover (gb_tray_compute.py)
    for (const c of W.pcie) for (const p of c.pts) expect(p[0] > -0.015 - c.r && p[0] < 0.355 + c.r && p[2] > 1.712 - c.r && p[2] < 2.02 + c.r && p[1] < 0.29 + c.r, `drive ${c.drive} at ${p}`).toBe(false);
    // the drives' cables leave their plugs straight, at the plugs' own middle
    for (const [i, c] of W.pcie.entries()) { expect(Math.abs(c.pts[0][0] - F.driveConn.x[i])).toBeLessThan(0.01); expect((c.pts[0][2] - c.pts[1][2]) / Math.hypot(...c.pts[0].map((v: number, k: number) => v - c.pts[1][k]))).toBeGreaterThan(0.98); }
    // every line of the network and the drives runs down the middle of its cable, and is gone inside the plugs
    const b = tray.build(opts(accel)), eth = b.dataFlows.filter((f: any) => f.cls === 'eth' && f.count === 10), drive = b.dataFlows.filter((f: any) => f.storageDrive !== undefined);
    expect(eth).toHaveLength(4); expect(drive).toHaveLength(4);
    for (const [fs, cs] of [[eth, W.eth], [drive, W.pcie]]) for (const f of fs as any[]) {
      const on = (cs as any[]).find((c: any) => c.pts.every((p: number[]) => f.path.curves.some((q: any) => Math.hypot(...q.getPoint(0).toArray().map((v: number, k: number) => v - p[k])) < 1e-4)));
      expect(on, 'a line on no cable').toBeTruthy();
      expect(f.skin).toBeGreaterThan(on.r); expect(f.skin).toBeLessThan(3 * on.r);
      const mid = on.pts[on.pts.length >> 1]; expect(f.fade({ x: mid[0], y: mid[1], z: mid[2] })).toBe(1);
    }
    for (const f of drive) expect(f.fade(f.path.getPoint(0))).toBe(0);
  }, 30000);
  it('a drive is marked with its kind only: no capacity on any tray', async () => {
    // @ts-expect-error Vitest provides Node builtins.
    const { readFileSync } = await import('node:fs');
    for (const file of ['tray.js', 'tray-rubin.js', 'nvl-tray-layout.js']) for (const row of readFileSync(`src/scenes/${file}`, 'utf8').split('\n').filter((r: string) => r.includes('3.84'))) expect(row.trim(), file).toMatch(/^(\/\/|\*)/);
  });
});
