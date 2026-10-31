// The GB200/GB300 tray's internal high-speed cables, redrawn after research/tray-internal-cables-2026-10-31.md (10/31/2026).
// Reed asked what the in-tray cables are and how long they run. The research found: the NIC lanes ride Amphenol DensiLink
// OverPass cables (SemiAnalysis; Amphenol), round black braided cables plugged vertically into the NIC mezzanine's front edge
// and run through the gaps in the fan row (the HighYield GB200 photo; NVIDIA's top views) to the front OSFP cages, about
// 0.45-0.6 m each; PCIe to the BlueField-3 and the E1.S drives rides MCIO (and SlimSAS) twinax. This pins the drawing to that:
// what each cable joins, its form, its route through the fan row, its drawn length against the note's estimates, the Mirror
// Mezz stack under the mezzanine, and that no cable runs through another part or another cable.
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
// and strain relief behind its mating face, and the backplane plug on the drive housing.
function assembly(c: any, F: any) {
  const D = L.DENSILINK, P = L.MCIO.plug, vPlug = P.top - L.MCIO.v8.h, raPlug = P.out + P.relief, bpPlug = 0.065;
  const ends = c.kind === 'densilink' ? D.plug.h + 0.015 + D.term.d
    : c.kind === 'mcio8' ? vPlug + raPlug
    : bpPlug + (c.to === 'dpu' ? raPlug : vPlug);
  return (L.polyLength(c.poly) + ends) * M;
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
    const C = L.NVL_FRONT[accel].cables, F = L.NVL_FRONT[accel];
    // Q5 and the drawing spec: NIC to cage 0.45-0.6 m (no cable here crosses to the far bay); BlueField-3 host 0.4-0.45 m;
    // GB200 E1.S to the BlueField-3 0.15-0.3 m; GB300 E1.S to the ConnectX-8 0.4-0.47 m
    const range: Record<string, [number, number]> = { densilink: [0.45, 0.6], mcio8: [0.4, 0.45], dpu: [0.15, 0.3], nic: [0.4, 0.47] };
    for (const c of [...C.densilink, ...C.host, ...C.drive]) {
      const [lo, hi] = range[c.kind === 'mcio4' ? c.to : c.kind], len = assembly(c, F);
      expect(len, `${c.kind} ${c.nic ?? c.dpu ?? c.drive}.${c.k ?? ''} ${len.toFixed(3)} m`).toBeGreaterThanOrEqual(lo);
      expect(len, `${c.kind} ${c.nic ?? c.dpu ?? c.drive}.${c.k ?? ''} ${len.toFixed(3)} m`).toBeLessThanOrEqual(hi);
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
      expect(C.host).toHaveLength(2 * F.dpuX.length);
      for (const c of C.host) {
        const h = F.dpuHost[c.dpu], s = Math.sign(F.dpuX[c.dpu]);
        expect(Math.sign(c.board[0])).toBe(s);                                        // from its own CPU's board
        expect(F.boardPcie.some((b: any) => b.x === c.board[0] && b.z === c.board[1] && b.use === 'BlueField-3 host')).toBe(true);
        expect(Math.abs(c.card[0] - F.dpuX[c.dpu])).toBeLessThan(F.dpuCard.w / 2);   // onto its own card
        expect(c.poly.at(-1)[2]).toBeLessThan(F.dpuCard.z0);                          // into the card's rear edge, from behind
        expect(h.card).toContainEqual(c.card);
      }
      // the host ribbons pass the fan row in its center channel, clear of the inner fans, leaving the side channels to the
      // DensiLink bundles (as the photo shows the gaps)
      const SC = L.NVL_SIDE_CHANNEL, inner = Math.min(...L.NVL_FANS.map((f: any) => Math.abs(f.x) - f.w / 2));
      for (const c of C.host) for (const p of c.poly.filter((p: number[]) => p[2] > SC.z0 && p[2] < SC.z1)) expect(Math.abs(p[0]) + c.width / 2, `host ribbon x ${p[0]}`).toBeLessThan(inner);
      expect(C.drive).toHaveLength(4);
      for (const c of C.drive) expect(c.to).toBe(accel === 'gb200' ? 'dpu' : 'nic');
    }
  });
});

describe('no cable runs through the tray\'s hardware or through another cable', () => {
  for (const accel of ['gb200', 'gb300']) it(`${accel}`, () => {
    const b = tray.build(opts(accel)), C = L.NVL_FRONT[accel].cables, CM = tray.CABLE_MATS, { cableFrames } = tray.cableSweeps;
    // the cables' own bodies are left out of the solids; their plugs, headers, receptacles and terminations stay in, so each
    // cable may only touch its own at its two ends
    const bodies = new Set([CM.sleeve.name, CM.boot.name, CM.ribbon.name]);
    b.scene.traverse((o: any) => { if (o.isMesh && !Array.isArray(o.material) && bodies.has(o.material.name)) o.userData.flowAuditIgnore = true; });
    const all = [...C.densilink, ...C.host, ...C.drive], lines: any[] = [];
    const name = (c: any) => `${c.kind} ${c.nic ?? c.dpu ?? c.drive}.${c.k ?? ''}`;
    const add = (pts: THREE.Vector3[], cls: string) => { const path = new THREE.CurvePath<THREE.Vector3>(); for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1])); lines.push({ cls, path, len: path.getLength(), group: new THREE.Group() }); };
    // lines just inside each cable's skin: six around a round cable, six across a ribbon's two faces
    for (const c of all) {
      const { P, T, W } = cableFrames(c.poly, c.w0), N = P.map((_: any, i: number) => new THREE.Vector3().crossVectors(T[i], W[i]));
      if (c.kind === 'densilink') for (let a = 0; a < 6; a++) { const t = a / 6 * Math.PI * 2; add(P.map((p: any, i: number) => p.clone().addScaledVector(W[i], Math.cos(t) * c.r * 0.85).addScaledVector(N[i], Math.sin(t) * c.r * 0.85)), name(c)); }
      else for (const sw of [-0.42, 0, 0.42]) for (const sn of [-0.35, 0.35]) add(P.map((p: any, i: number) => p.clone().addScaledVector(W[i], sw * c.width).addScaledVector(N[i], sn * c.thick)), name(c));
    }
    const res = auditFlows({ scene: b.scene, flows: lines }, THREE, { layers: ['flows'], conduit: /(?!)/, endRun: 0.07, samples: 300, skipCls: [] });
    const hits = res.report.flatMap((r: any) => r.issues.filter((i: any) => i.kind === 'inside').map((i: any) => `${r.cls} in ${i.part} at ${i.at}`));
    expect(hits).toEqual([]);
    // cable against cable: each round cable (its boot near the plug) and each ribbon (five lines across its width), sampled
    const pts: { p: THREE.Vector3, r: number, c: number }[] = [];
    all.forEach((c: any, ci: number) => {
      const { P, W } = cableFrames(c.poly, c.w0); let acc = 0;
      P.forEach((p: any, i: number) => {
        if (i) acc += p.distanceTo(P[i - 1]);
        if (c.kind === 'densilink') pts.push({ p, r: acc < L.DENSILINK.boot.len ? L.DENSILINK.boot.r : c.r, c: ci });
        else for (const sw of [-0.4, -0.2, 0, 0.2, 0.4]) pts.push({ p: p.clone().addScaledVector(W[i], sw * c.width), r: c.thick / 2, c: ci });
      });
    });
    const H = 0.12, grid = new Map<string, number[]>(), key = (v: THREE.Vector3, a = 0, b2 = 0, c = 0) => `${Math.floor(v.x / H) + a},${Math.floor(v.y / H) + b2},${Math.floor(v.z / H) + c}`;
    pts.forEach((q, i) => { const k = key(q.p); (grid.get(k) || grid.set(k, []).get(k))!.push(i); });
    const clash = new Set<string>();
    pts.forEach((q, i) => {
      for (let a = -1; a <= 1; a++) for (let b2 = -1; b2 <= 1; b2++) for (let c = -1; c <= 1; c++) for (const j of grid.get(key(q.p, a, b2, c)) || []) {
        if (j <= i || pts[j].c === q.c) continue;
        if (q.p.distanceTo(pts[j].p) < q.r + pts[j].r - 0.001) clash.add(`${name(all[q.c])} x ${name(all[pts[j].c])}`);
      }
    });
    expect([...clash]).toEqual([]);
  }, 60000);
});
