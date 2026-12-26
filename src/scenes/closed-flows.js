// Flows in closed hardware (Reed, 12/12/2026: "why does our closed GPU package and tokens not show any power data or
// heat flow at all? same thing with the closed optical modules"). The levels draw their hardware pulled apart and
// their routes for that pose; closed, the routes used to wait. Here they follow the hardware down and show through it,
// as the Unreal build does (its Docs/FLOWS-RIDE-DESIGN.md, 11/24/2026):
//   - each point of a route drops by what the hardware at its height drops, and a run across an open gap shrinks
//     evenly as the gap closes (dropCurve, rideFlows);
//   - what the closed hardware hides is drawn again, dimmed, with the depth test turned round, so only the hidden
//     part shows through (xrayFlows). The strength follows how closed the hardware is, so the open view is unchanged.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';

// How far a point at height y comes down when the hardware is fully closed. `knots` are [height, drop] pairs in the
// open pose, bottom up; between two knots the drop is interpolated, outside them it is held.
export function dropCurve(knots) {
  const k = [...knots].sort((a, b) => a[0] - b[0]);
  return y => {
    if (y <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (y <= k[i][0]) {
      const [y0, d0] = k[i - 1], [y1, d1] = k[i];
      return y1 > y0 ? d0 + (d1 - d0) * (y - y0) / (y1 - y0) : d1;
    }
    return k[k.length - 1][1];
  };
}

// Routes drawn in the level's own frame follow the closing hardware. Returns set(shut): 0 open, 1 closed. `drop` is
// given the point's height and the point itself, for hardware whose drop also depends on where along it the point is.
export function rideFlows(flows, drop) {
  let shut = 0;
  const warp = v => { v.y -= drop(v.y, v) * shut; };
  return value => {
    if (value === shut) return;
    shut = value;
    for (const f of flows) { f.warp = shut > 0 ? warp : null; f.rewarp(); }
  };
}

export const XRAY = 0.35;   // the Unreal build's FlowXRay
// The see-through pass: a twin of every route ribbon and pulse cloud that draws only where something is in front of
// it. Returns set(shut). Twins share their source's geometry and instance data, so they cost a draw each and no
// memory; they are hidden while the hardware is open. `floor`: nothing shows through below this height (a feed that
// comes up from under the board is hidden by the stage floor, and would otherwise hang under the hardware as a streak).
// A THREE.Plane in its place is the caller's to move.
export function xrayFlows(built, { strength = XRAY, pulses = true, floor = null } = {}) {
  const twins = [], clip = floor === null ? null : [floor.isPlane ? floor : new THREE.Plane(new THREE.Vector3(0, 1, 0), -floor)];
  const hidden = m => { m.depthFunc = THREE.GreaterDepth; if (clip) m.clippingPlanes = clip; return m; };
  for (const batch of built.flowRibbons?.batches || []) for (const line of [...batch.group.children]) {
    const m = line.material.clone();
    m.onBeforeCompile = line.material.onBeforeCompile; m.customProgramCacheKey = line.material.customProgramCacheKey;
    hidden(m);
    const twin = new LineSegments2(line.geometry, m);
    twin.name = `${line.name} (seen through closed hardware)`; twin.frustumCulled = false; twin.renderOrder = line.renderOrder; twin.visible = false;
    batch.group.add(twin);
    twins.push({ twin, source: line, opacity: line.material.opacity, color: line.material.color.clone() });
  }
  if (pulses) for (const key of ['flows', 'dataFlows', 'heatFlows']) for (const f of built[key] || []) {
    const m = hidden(f.mesh.material.clone());
    const twin = new THREE.InstancedMesh(f.mesh.geometry, m, f.mesh.count);
    twin.name = 'Pulses seen through closed hardware'; twin.frustumCulled = false; twin.visible = false;
    twin.instanceMatrix = f.mesh.instanceMatrix;
    f.group.add(twin);
    twins.push({ twin, source: f.mesh, opacity: f.mesh.material.opacity, pulse: true });
  }
  let shut = 0;
  const sync = () => {
    for (const t of twins) {
      const on = shut > 0 && t.source.visible;
      t.twin.visible = on; if (!on) continue;
      // Dimmed in brightness, not only in cover: the routes are drawn brighter than white for the bloom, and a
      // third of their opacity alone still reads as full strength.
      if (t.pulse) {                                           // the source's pulses, wherever they are this frame
        if (t.twin.instanceMatrix !== t.source.instanceMatrix) t.twin.instanceMatrix = t.source.instanceMatrix;
        t.twin.count = t.source.count; t.twin.material.color.copy(t.source.material.color).multiplyScalar(strength);
        t.twin.material.opacity = t.source.material.opacity * shut;
      } else { t.twin.material.color.copy(t.color).multiplyScalar(strength); t.twin.material.opacity = t.opacity * shut; }
    }
  };
  const set = value => { shut = value; sync(); };
  set.sync = sync;                                            // call each frame: a twin follows its source's on and off
  return set;
}
