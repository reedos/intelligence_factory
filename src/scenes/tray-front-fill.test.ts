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
    it(`${accel}: the I/O modules, the PDB and the BMC start within 3 cm of the fan row's front face; modules, center column and cover leave no gap`, () => {
      const F = L.NVL_FRONT[accel], P = L.NVL_PDB, B = L.NVL_BMC, f0 = fanFront();
      for (const [what, z] of [['I/O module', F.io.z0], ['PDB', P.z - P.d / 2], ['BMC', B.z - B.d / 2]] as const) {
        expect(z, what).toBeGreaterThan(f0);
        expect(z - f0, `${what} starts ${((z - f0) * 10).toFixed(1)} cm ahead of the fans`).toBeLessThanOrEqual(0.3);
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
      // the cover runs from the E1.S cage's housing to the front, across the width
      expect(F.cover.z0 - F.bpHousing.z1).toBeLessThan(0.03);
      expect(F.cover.z1).toBeGreaterThan(L.NVL_ZF - 0.06);
      expect(F.cover.w).toBeGreaterThan(L.NVL_TRAY.W - 0.3);
      // the 48 V cables end at the PDB's input block, between its converters
      const [c0, c1] = P.ibcX.map((x: number) => [x - P.ibc.w / 2, x + P.ibc.w / 2]);
      expect(P.inX).toBeGreaterThan(c0[1]); expect(P.inX).toBeLessThan(c1[0]);
      expect(P.inZ).toBeGreaterThan(P.ibcZ + P.ibc.d / 2);
    });
    it(`${accel}: seen from straight above, under 10% of the front half is bare tray floor and no bare patch reaches 3 x 3 cm`, () => {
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
      const k = Math.round(0.3 / step) + 1, squares: string[] = [];
      for (let i = 0; i + k <= zs.length; i++) for (let j = 0; j + k <= xs.length; j++) {
        let all = true;
        for (let a = 0; a < k && all; a++) for (let c = 0; c < k && all; c++) all = bare[i + a][j + c];
        if (all) squares.push(`x ${xs[j].toFixed(2)}, z ${zs[i].toFixed(2)}`);
      }
      expect(squares).toEqual([]);
    }, 30000);
  }
  it('GB200 draws a BlueField-3 and a riser in each module; GB300 one BlueField-3, at the right, and no riser (NVIDIA\'s top views)', () => {
    expect(L.NVL_FRONT.gb200.dpuX).toEqual([-1.5, 1.5]); expect(L.NVL_FRONT.gb200.riser.x).toHaveLength(2);
    expect(L.NVL_FRONT.gb300.dpuX).toEqual([1.5]); expect(L.NVL_FRONT.gb300.riser).toBeNull();
    // the BlueField-3 heat sink sits on the card's rear half, ahead of the cover, where the top views show it
    for (const accel of ['gb200', 'gb300']) {
      const F = L.NVL_FRONT[accel];
      expect(F.dpuSink.z - F.dpuSink.d / 2).toBeGreaterThan(F.dpuCard.z0);
      expect(F.dpuSink.z).toBeLessThan(F.cover.z0);
    }
  });
});
