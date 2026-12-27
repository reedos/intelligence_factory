// Reed (10/31/2026): "What is with all of the empty space in the tray?" The GB200/GB300 tray's front half showed bare floor
// where NVIDIA's own top views (DGX GB Rack Scale Systems User Guide, Hardware: "DGX GB200 / GB300 Compute Tray - Top view")
// show it packed wall to wall: an I/O module at each side from just ahead of the fans to the front, the power distribution
// board and the BMC between them, the E1.S cage's housing, and a cover over the front bays. This pins that layout
// (nvl-tray-layout.js) and checks the built tray itself: looking straight down on the front half, almost none of it is bare
// tray floor (4% since the fill; about half before it), and no bare patch is as big as 3 x 3 cm.
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';

let tray: any, L: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, any>, { get: (t, k: string) => k in t ? t[k] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  [tray, L] = await Promise.all([import('./tray.js'), import('./nvl-tray-layout.js')]);
}, 30000);
afterAll(() => { vi.unstubAllGlobals(); });

const opts = (accel: string) => ({ quality: { mobile: false, shadows: false, reflections: false }, state: { mode: 'power' }, model: compute({ ...DEFAULT_SCENARIO, accel: accel as any }) });
const fanFront = () => Math.max(...L.NVL_FANS.map((f: any) => f.z + f.d / 2));

describe('the GB200/GB300 front half is packed, as NVIDIA\'s top views show it', () => {
  for (const accel of ['gb200', 'gb300']) {
    it(`${accel}: the PDB and the BMC start within 3 cm of the fan row's front face, the I/O modules within 4.5 cm behind the cables; modules, center column and cover leave no gap`, () => {
      const F = L.NVL_FRONT[accel], P = L.NVL_PDB, B = L.NVL_BMC, f0 = fanFront();
      // the modules stand a cable's bend back: at full size the top views show the NIC cables turning in that strip (12/26/2026)
      for (const [what, z, within] of [['I/O module', F.io.z0, 0.45], ['PDB', P.z - P.d / 2, 0.3], ['BMC', B.z - B.d / 2, 0.3]] as const) {
        expect(z, what).toBeGreaterThan(f0);
        expect(z - f0, `${what} starts ${((z - f0) * 10).toFixed(1)} cm ahead of the fans`).toBeLessThanOrEqual(within);
      }
      // the modules run to the front and reach the chassis walls; the PDB and BMC reach the modules' inner walls
      const wallIn = L.NVL_TRAY.W / 2 - 0.015, inner = F.bays[1] - F.io.w / 2;
      expect(F.io.z1).toBeGreaterThan(L.NVL_ZF - 0.05);
      for (const bx of F.bays) expect(wallIn - (Math.abs(bx) + F.io.w / 2)).toBeLessThan(0.1);
      expect(-inner - (B.x - B.w / 2), 'BMC to the left module').toBeGreaterThan(-0.15);
      expect(-inner - (B.x - B.w / 2), 'BMC to the left module').toBeLessThanOrEqual(0);
      expect(inner - (P.x + P.w / 2), 'PDB to the right module').toBeLessThan(0.15);
      expect(inner - (P.x + P.w / 2), 'PDB to the right module').toBeGreaterThan(0);
      expect(B.x + B.w / 2, 'BMC beside the PDB').toBeLessThanOrEqual(P.x - P.w / 2);
      // the cover runs from just ahead of the E1.S cage's housing (its folded rear lip stands there) to the front, across the width
      expect(F.cover.z0 - F.bpHousing.z1).toBeLessThan(0.13);
      expect(F.cover.z1).toBeGreaterThan(L.NVL_ZF - 0.06);
      expect(F.cover.w).toBeGreaterThan(L.NVL_TRAY.W - 0.3);
      // the 48 V cables end at the PDB's input block, between its converters
      const [c0, c1] = P.ibcX.map((x: number) => [x - P.ibc.w / 2, x + P.ibc.w / 2]);
      expect(P.inX).toBeGreaterThan(c0[1]); expect(P.inX).toBeLessThan(c1[0]);
      expect(P.inZ).toBeGreaterThan(P.ibcZ + P.ibc.d / 2);
    });
    it(`${accel}: seen from straight above, under 10% of the front half is bare tray floor and no bare patch reaches 3 x 3 cm (4 x 4 cm in the cable strip behind the modules)`, () => {
      const b = tray.build(opts(accel)), f0 = fanFront(), floorTop = L.NVL_FLOOR_Y;
      const skip = new Set<any>();
      for (const key of ['flows', 'dataFlows', 'heatFlows']) for (const f of b[key] || []) f.group.traverse((o: any) => skip.add(o));
      b.scene.updateMatrixWorld(true);
      const solids: any[] = [];
      b.scene.traverse((o: any) => { if (o.isMesh && !o.isInstancedMesh && !skip.has(o) && !o.userData.computeDynamic && o.geometry.type !== 'PlaneGeometry') solids.push(o); });
      const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), step = 0.05;
      const xs: number[] = [], zs: number[] = [];
      for (let x = -L.NVL_TRAY.W / 2 + 0.04; x <= L.NVL_TRAY.W / 2 - 0.04 + 1e-9; x += step) xs.push(x);
      for (let z = f0 + 0.02; z <= L.NVL_ZF - 0.05 + 1e-9; z += step) zs.push(z);
      const bare = zs.map(z => xs.map(x => {
        ray.set(new THREE.Vector3(x, 3, z), down);
        const hit = ray.intersectObjects(solids, false)[0];
        return !hit || hit.point.y < floorTop + 0.001;
      }));
      const n = xs.length * zs.length, nBare = bare.flat().filter(Boolean).length;
      expect(nBare / n, `${accel}: ${nBare} of ${n} samples bare`).toBeLessThan(0.1);
      // no 3 x 3 cm square (7 x 7 samples at 5 mm) all bare
      const squares: string[] = [];
      for (const [side, z0] of [[0.3, L.NVL_FRONT[accel].io.z0], [0.4, f0]]) { const k = Math.round(side / step) + 1; for (let i = 0; i + k <= zs.length; i++) for (let j = 0; j + k <= xs.length; j++) {
        if (zs[i + k - 1] < z0) continue;                                  // wholly in the cable strip: the 4 cm pass looks there
        let all = true;
        for (let a = 0; a < k && all; a++) for (let c = 0; c < k && all; c++) all = bare[i + a][j + c];
        if (all) squares.push(`x ${xs[j].toFixed(2)}, z ${zs[i].toFixed(2)}`);
      } }
      expect(squares).toEqual([]);
    }, 30000);
  }
  // The GB200 riser (a board at the rear of each module where the NIC cables landed before a second flyover to the cages) went
  // with the cable redraw (10/31/2026): no source shows one, and the NIC cables now run straight to the cages (tray-cables.test.ts).
  it('GB200 draws a BlueField-3 in each module, GB300 one, at the right (NVIDIA\'s top views); neither draws a riser board', () => {
    expect(L.NVL_FRONT.gb200.dpuX).toEqual([-1.5, 1.5]); expect(L.NVL_FRONT.gb200.riser).toBeNull();
    expect(L.NVL_FRONT.gb300.dpuX).toEqual([1.5]); expect(L.NVL_FRONT.gb300.riser).toBeNull();
    // the BlueField-3 heat sink sits on the card's rear half, ahead of the cover, where the top views show it
    for (const accel of ['gb200', 'gb300']) {
      const F = L.NVL_FRONT[accel];
      expect(F.dpuSink.z - F.dpuSink.d / 2).toBeGreaterThan(F.dpuCard.z0);
      expect(F.dpuSink.z).toBeLessThan(F.cover.z0);
    }
  });
});

// Reed asked whether cables should carry data inside the tray (they do: DensiLink twinax for the NIC lanes, MCIO for PCIe), and NVIDIA's block
// diagrams ("DGX GB200 / GB300 Compute Tray - Block diagram") fix what they join: on GB200 the E1.S drives hang off the two
// BlueField-3s, two each; on GB300 off the four ConnectX-8s, one each; each BlueField-3 and each ConnectX on PCIe to a Grace.
// The drawing's drive cables and storage flows end there, not at the superchip boards.
describe('the tray\'s PCIe links follow NVIDIA\'s block diagrams', () => {
  const near = (a: number[], b: number[], eps = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < eps);
  for (const accel of ['gb200', 'gb300']) it(`${accel}: each E1.S drive's cable and storage flow end at ${accel === 'gb200' ? 'a BlueField-3, two drives each' : 'a ConnectX-8, one drive each'}`, () => {
    const F = L.NVL_FRONT[accel], b = tray.build(opts(accel));
    const flows = b.dataFlows.filter((f: any) => f.storageDrive !== undefined).sort((p: any, q: any) => p.storageDrive - q.storageDrive);
    expect(flows).toHaveLength(F.drives.fitted.length);
    expect(F.storage.map((s: any) => s.to)).toEqual(Array(4).fill(accel === 'gb200' ? 'dpu' : 'nic'));
    if (accel === 'gb200') expect(F.storage.map((s: any) => s.index)).toEqual([0, 0, 1, 1]);
    else expect(F.storage.map((s: any) => s.index)).toEqual([0, 1, 2, 3]);
    flows.forEach((f: any, k: number) => {
      const st = F.storage[k], start = f.path.getPoint(0).toArray(), end = f.path.getPoint(1).toArray();
      expect(f.cls).toBe('pcie');
      expect(start[0]).toBeCloseTo(F.drives.x[F.drives.fitted[k]], 6);                               // out of its own drive
      if (st.to === 'dpu') {
        const x = F.dpuX[st.index];
        expect(near(end, [x + F.dpuSink.dx, F.dpuCard.y + 0.02, F.dpuSink.z])).toBe(true);           // into the BlueField-3 chip
        expect(Math.abs(st.land[0] - x)).toBeLessThan(F.dpuCard.w / 2);                               // the cable lands on that card
        expect(st.land[1]).toBeGreaterThan(F.dpuCard.z0); expect(st.land[1]).toBeLessThan(F.cover.z0);
      } else {
        const [nx, nz] = L.NVL_NIC[st.index], bx = L.NVL_BOARD_X[nx < 0 ? 0 : 1];
        expect(end[0]).toBeCloseTo(nx, 6); expect(end[2]).toBeCloseTo(nz, 6);                         // into the ConnectX-8
        expect(Math.abs(st.land[0] - bx)).toBeLessThan(0.65); expect(Math.abs(st.land[1] - nz)).toBeLessThan(0.2);   // on its CX8 IO board
      }
    });
    // no drive cable ends at a superchip board's edge any more: the edge connectors are the BMC's and the BlueField-3 hosts'
    expect(F.edgeConn.role.every((r: string) => r === 'BMC' || r === 'BlueField-3 host')).toBe(true);
  }, 30000);
  for (const accel of ['gb200', 'gb300']) it(`${accel}: each BlueField-3's host link runs from its Grace, and each NIC's PCIe from a Grace (none bypasses the CPU)`, () => {
    const F = L.NVL_FRONT[accel], b = tray.build(opts(accel)), cz = L.NVL_CPU[0][1];
    const host = b.dataFlows.filter((f: any) => f.dpuHost !== undefined);
    expect(host).toHaveLength(F.dpuX.length);
    for (const f of host) {
      const x = F.dpuX[f.dpuHost], start = f.path.getPoint(0).toArray(), end = f.path.getPoint(1).toArray();
      expect(start[0]).toBeCloseTo(L.NVL_BOARD_X[x < 0 ? 0 : 1], 6); expect(start[2]).toBeCloseTo(cz + 0.25, 6);   // Grace on its side
      expect(near(end, [x + F.dpuSink.dx, F.dpuCard.y + 0.02, F.dpuSink.z])).toBe(true);
    }
    if (accel === 'gb300') expect(host[0].path.getPoint(0).x).toBeGreaterThan(0);                   // the one BlueField-3 is on CPU 1
    // the NICs' host links (NVL_NIC_LINK): out of Grace's front edge to each NIC, two per CPU
    const nic = b.dataFlows.filter((f: any) => f.cls === 'pcie' && f.storageDrive === undefined && f.dpuHost === undefined);
    expect(nic).toHaveLength(4);
    L.NVL_NIC.forEach(([nx]: number[], i: number) => {
      const f = nic.find((f: any) => Math.abs(f.path.getPoint(1).x - nx) < 1e-6);
      expect(f, `NIC ${i}`).toBeDefined();
      const s = f.path.getPoint(0);
      expect(s.x).toBeCloseTo(L.NVL_NIC_LINK[i].escapeX, 6); expect(s.z).toBeCloseTo(cz + 0.25, 6);
      expect(Math.sign(s.x)).toBe(Math.sign(nx));
    });
  }, 30000);
});
