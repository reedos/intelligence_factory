// Which OSFP shell the module level draws, and at what length (hardware audit, 10/30/2026; evidence.js
// 'module-exterior-detail', research/hardware-audit-fixes-2026-10-30-optics.md).
//
// The asset (tools/blender/reshape-module-shell.py) is authored at the switch end's length: NVIDIA's finned twin-port
// drawings give 115.11 mm (MMS4X00-NM) and 116.0 mm (MMS4A00), so it is 116.0 mm from the card end to the nose, with
// the OSFP MSA's open-top fin field (6 fins of 1.00 mm at 2.90 mm pitch, 1.64 mm walls, Fig. 3-20). The NIC-side
// modules NVIDIA ships for the DGX H100, GB200 and GB300 are flat-top (MMS4X00-NM/-NS flat-top, MMS4X00-NS400,
// MMS4A20 "RHS"): NVIDIA's flat-top twin-port drawing gives 107.80 mm, 9.50 mm tall with a 12.77 mm raised nose,
// the MSA's riding-heat-sink (OSFP-RHS) height. So the NIC side swaps in the asset's flat-top cover ('04_COVER_FLAT')
// and takes the front stretch back out of the base, board, gap pad and pull tab, and out of the route metadata, with
// the inverse of the map the asset records (metadata.shell.lengthMap). Run on the build-owned clone at rest, in glTF
// metres like the routes, before the model is scaled, exploded or filtered to one engine.
import * as THREE from 'three';

const SHELL_GROUPS = ['01_BASE', '02_BOARD', '03_THERMAL', '05_PULL_TAB'];

/** The x map the asset was stretched with (identity behind a, +d ahead of b, linear between), and its inverse. */
export function lengthMap({ a, b, d }) {
  const k = (b - a + d) / (b - a);
  return {
    forward: x => (x <= a ? x : x >= b ? x + d : a + (x - a) * k),
    inverse: x => (x <= a ? x : x >= b + d ? x - d : a + (x - a) / k),
  };
}

/** Every point the metadata carries (routes, anchors, contacts, analog anchors), x mapped by fn, in place. */
export function mapMetadataX(metadata, fn) {
  const walk = node => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'position' && Array.isArray(v) && v.length === 3) v[0] = fn(v[0]);
      else if (k === 'points' && Array.isArray(v)) v.forEach(p => { p[0] = fn(p[0]); });
      else walk(v);
    }
  };
  walk(metadata.routes); walk(metadata.anchors); walk(metadata.contacts);
  for (const anchors of metadata.analogAnchors || []) for (const p of Object.values(anchors)) p[0] = fn(p[0]);
}

/**
 * Pick the side's shell on a build-owned clone at rest: the switch keeps the finned '04_COVER'; the NIC side gets the
 * flat-top cover, renamed '04_COVER' so the scene treats it the same, and the module at the NIC length. Returns the
 * shell drawn ({ side, lengthMm, heightMm }) or null for an asset that carries no shell metadata.
 * @param {THREE.Object3D} root the cloned asset scene
 * @param {any} metadata its parsed IFX metadata (a per-build copy: mutated here)
 * @param {'switch'|'nic'} side
 */
export function useShell(root, metadata, side) {
  const shell = metadata.shell;
  if (!shell) return null;
  const find = name => { let found; root.traverse(o => { if (!found && o.name === name) found = o; }); return found; };
  const finned = find(shell.switch.cover), flat = find(shell.nic.cover);
  if (!finned || !flat) throw new Error('Module asset is missing a shell cover');
  if (side !== 'nic') { flat.removeFromParent(); return { side: 'switch', ...shell.switch, ...(shell.forwardStop ? { forwardStopMm: shell.forwardStop.switchMm } : {}) }; }
  finned.removeFromParent(); flat.name = shell.switch.cover;
  const { inverse } = lengthMap(shell.lengthMap);
  // The flat top is an OSFP-RHS, whose forward stop (the base walls' rear faces) sits 5.7 mm nearer the back than the
  // switch side's (OSFP MSA sec. 12.2; metadata.shell.forwardStop, written by reshape-module-shell.py, 10/31/2026).
  const stop = shell.forwardStop, stopShift = stop ? (stop.nicMm - stop.switchMm) / 1000 : 0;
  const inStop = x => stop && x >= stop.band[0] && x <= stop.band[1];
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert(), seen = new Set(), v = new THREE.Vector3();
  for (const name of SHELL_GROUPS) find(name)?.traverse(o => {
    if (!o.isMesh) return;
    if (seen.has(o.geometry)) o.geometry = o.geometry.clone();   // a shared geometry is mapped once per mesh
    seen.add(o.geometry);
    const m = toRoot.clone().multiply(o.matrixWorld), back = m.clone().invert(), pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m); v.x = inverse(v.x);
      if (name === '01_BASE' && inStop(v.x)) v.x += stopShift;
      v.applyMatrix4(back);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
  });
  mapMetadataX(metadata, inverse);
  // the shell anchor (heat view, shell pin) sits on the flat top
  if (metadata.anchors?.shell?.position) metadata.anchors.shell.position[1] = shell.nic.heightMm / 1000;
  return { side: 'nic', ...shell.nic, ...(stop ? { forwardStopMm: stop.nicMm } : {}) };
}
