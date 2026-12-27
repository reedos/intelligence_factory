// Writes tools/blender/kits/dgx-h100/layout.json: the DGX H100's numbers from src/scenes/dgx-h100-layout.js (the one record the
// server level, the rack, the board atlas and the hall draw from), the four DensiLink cables as smooth lines and the GPU package of
// src/scenes/gpu-package.js, for the Blender kit (tools/blender/dgx-h100-kit.py) and the Unreal build. The drawn routes and pins
// come from the server level itself (tray.js, built without a browser), so what is laid over the hardware is the same in both.
// Run after a change to any of them, then the kit: node tools/dgx-h100-layout.mjs
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const OUT = 'tools/blender/kits/dgx-h100/layout.json';
const r = v => Array.isArray(v) ? v.map(r) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r(x)])) : typeof v === 'number' ? +v.toFixed(5) + 0 : v;

/** The record alone, from the two modules. */
export function dgxLayout({ DGX, dgxSmooth, dgxStacks, DGX_RACK, DGX_SHEETS }, { GPU_PACKAGE, PACKAGE_HEIGHTS, trayPackage }, { OSFP, QSFP }) {
  return r({
    units: 'tray units of 10 cm; x right seen from the front, y up from the chassis floor, z toward the front', written_by: 'tools/dgx-h100-layout.mjs',
    ...DGX, psuX: [0, 1, 2, 3, 4, 5].map(DGX.psuX), densi: { ...DGX.densi, lines: DGX.densi.paths.map(p => dgxSmooth(p, 6)), linesHd: DGX.densi.paths.map(p => dgxSmooth(p, 14)) },
    osfp: OSFP, qsfp: QSFP,   // meters (osfp-size.js)
    stacks: dgxStacks(), sheets: DGX_SHEETS, ears: DGX_RACK.ears, screws: DGX_RACK.screws, controls: DGX_RACK.controls,
    package: { ...trayPackage('h100'), caps: GPU_PACKAGE.h100.capClusters, ringDrop: 0.1 * (PACKAGE_HEIGHTS.ringBelow - (GPU_PACKAGE.h100.stiffener.thick - PACKAGE_HEIGHTS.ring)) },
  });
}
/** The routes and pins the server level draws: cameras, positions, control points. */
export function dgxDrawn(built) {
  const pins = l => Object.fromEntries(Object.entries(l).map(([k, h]) => [k, { pos: h.pos, view: h.view }]));
  const flows = (l, layer) => l.map((f, i) => ({ id: `${layer} ${i}`, layer, cls: f.cls, pts: [f.path.curves[0].getPoint(0), ...f.path.curves.map(c => c.getPoint(1))].map(p => p.toArray()) }));
  return r({ pins: { power: pins(built.hotspots), data: pins(built.dataHotspots), heat: pins(built.heatHotspots) },
    flows: [...flows(built.flows, 'power'), ...flows(built.dataFlows, 'data'), ...flows(built.heatFlows, 'heat')], powerGlow: built.powerDraw });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { createServer } = await import('vite');
  const noop = () => undefined, ctx = () => new Proxy({ measureText: t => ({ width: t.length * 24 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) }, { get: (t, k) => k in t ? t[k] : noop });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: ctx }) };
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  try {
    const load = p => server.ssrLoadModule(p), rec = dgxLayout(await load('/src/scenes/dgx-h100-layout.js'), await load('/src/scenes/gpu-package.js'), await load('/src/scenes/osfp-size.js'));
    let drawn = {};
    if (!process.argv.includes('record-only')) {
      const { build } = await load('/src/scenes/tray.js'), { compute, DEFAULT_SCENARIO } = await load('/src/model/engine.ts');
      drawn = dgxDrawn(build({ quality: { shadows: false, reflections: false, mobile: false }, state: { mode: 'data' }, model: compute({ ...DEFAULT_SCENARIO, accel: 'h100' }) }));
    }
    const text = JSON.stringify({ ...rec, ...drawn }) + '\n';
    writeFileSync(OUT, text);
    console.log(`${OUT}: ${(text.length / 1024).toFixed(0)} KB, ${drawn.flows?.length ?? 0} routes`);
  } finally { await server.close(); }
}
