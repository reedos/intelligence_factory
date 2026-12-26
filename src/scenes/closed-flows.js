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

// The soft drawing of a hidden power route, for the end of the line material's fragment stage (xrayFlows' `soft`). No round
// ends: where two runs meet they would add up to a bead.
function softLight(dashed, through) {
  const n = v => v.toFixed(3), pulse = dashed ? 'float pulse = 0.5 - 0.5 * cos(6.2831853 * fract(vLineDistance + dashOffset + 0.22));' : 'float pulse = 1.0;';
  const base = `if (abs(vUv.y) > 1.0) discard;
    ${pulse} float rest = opacity * vFlowAlpha, across = max(0.0, 1.0 - vUv.x * vUv.x); alpha *= across * across * pulse;`;
  if (!through) return `${base} if (alpha < 0.002) discard;`;
  const [x0, z0, x1, z1] = through.rect;
  // where the line of sight goes in through the top plane, and how far inside the finned field that is
  const top = `vec3 sight = vFlowAt - cameraPosition;
    vec2 door = cameraPosition.xz + sight.xz * ((${n(through.top)} - cameraPosition.y) / min(sight.y, -1e-4));
    ${through.pitch ? `door.x -= ${n(through.pitch)} * floor(door.x / ${n(through.pitch)} + 0.5);` : ''}
    vec2 inside = min(door - vec2(${n(x0)}, ${n(z0)}), vec2(${n(x1)}, ${n(z1)}) - door);
    float run = smoothstep(0.9, 0.99, vFlowAlong), lit = step(sight.y, 0.0) * smoothstep(0.0, 0.25, min(inside.x, inside.y)) * run;`;
  // or through the long side wall that faces the eye. A near-white light is held down there and a colored one keeps its
  // color: added to bright metal at full strength either is a chalk line
  const wall = through.wall ? `float side = cameraPosition.z > 0.0 ? ${n(through.wall)} : -${n(through.wall)};
    vec3 gate = cameraPosition + sight * ((side - cameraPosition.z) / (abs(sight.z) > 1e-4 ? sight.z : 1e-4));
    float byWall = step(${n(through.wall)}, abs(cameraPosition.z)) * (1.0 - smoothstep(${n(through.top - .06)}, ${n(through.top)}, gate.y))
      * smoothstep(${n(x0)}, ${n(x0 + .6)}, gate.x) * (1.0 - smoothstep(${n(x1 - .5)}, ${n(x1 + .3)}, gate.x));
    float even = (1.0 - smoothstep(0.0, 1.0, abs(vUv.x) * 1.7)) * run * (0.25 + 0.75 * pulse);
    float most = max(1e-4, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), pale = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) / most;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * diffuseColor.rgb / most * (1.1 - 0.6 * pale), byWall);
    alpha = mix(alpha, rest * even, byWall) * max(lit, byWall);` : 'alpha *= lit;';
  return `${base} ${top} ${wall} if (alpha < 0.002) discard;`;
}

export const XRAY = 0.35;   // the Unreal build's FlowXRay
// The see-through pass: a twin of every route ribbon and pulse cloud that draws only where something is in front of
// it. Returns set(shut). Twins share their source's geometry and instance data, so they cost a draw each and no
// memory; they are hidden while the hardware is open. `floor`: nothing shows through below this height (a feed that
// comes up from under the board is hidden by the stage floor, and would otherwise hang under the hardware as a streak).
// `soft`: { width, strength } for the power routes alone. Their light is near white, and a crisp white line a pixel or two
// wide, broken wherever the metal has an edge, reads as a crack in a bright housing. The hidden part is drawn this many
// pixels wide instead, fading out to its edges, and added to the metal over it, without the beads. `through`: { top, rect:
// [x0, z0, x1, z1], pitch } shows it only where the line of sight goes in through the finned top, between those edges (and
// again every `pitch` along x): light comes up between fins, and a solid end or a printed label hides it. `wall`: the long
// side walls stand this far out along z; seen through one of them the route is one even line with a slow pulse in it. `along`: the housing's long axis; only
// what runs along it shows, none of the short branches, which read as scratches and puffs on the metal.
// `order`: when the twins are drawn, for hardware whose see-through half has a place of its own in the order: after it. `layers`: { dataFlows: k } a
// strength of its own for one layer. `over`: { keys, plane, order } for routes that rise over a see-through half drawn after
// them: the half would paint them out as it turns solid, so what is above the plane (normal up; the level moves it with the
// half) is drawn after the half, and the route itself only below it.
export function xrayFlows(built, { strength = XRAY, pulses = true, floor = null, soft = null, order = null, layers = {}, over = null } = {}) {
  const twins = [], clip = floor === null ? null : [new THREE.Plane(new THREE.Vector3(0, 1, 0), -floor)];
  const hidden = m => { m.depthFunc = THREE.GreaterDepth; if (clip) m.clippingPlanes = clip; return m; };
  for (const batch of built.flowRibbons?.batches || []) for (const line of [...batch.group.children]) {
    const gentle = batch.key === 'flows' && soft;
    const m = line.material.clone();
    m.onBeforeCompile = line.material.onBeforeCompile; m.customProgramCacheKey = line.material.customProgramCacheKey;
    hidden(m);
    if (gentle) {
      m.linewidth = gentle.width; m.blending = THREE.AdditiveBlending;
      const compile = m.onBeforeCompile, through = gentle.through, key = m.customProgramCacheKey;
      m.onBeforeCompile = (shader, renderer) => {
        compile.call(m, shader, renderer);
        if (through) {
          shader.vertexShader = `varying vec3 vFlowAt; varying float vFlowAlong; ${shader.vertexShader}`.replace('void main() {', `void main() { vFlowAlong = abs(normalize(instanceEnd - instanceStart).${through.along || 'x'}); vFlowAt = position.y < 0.5 ? instanceStart : instanceEnd;`);
          shader.fragmentShader = `varying vec3 vFlowAt; varying float vFlowAlong; ${shader.fragmentShader}`;
        }
        shader.fragmentShader = shader.fragmentShader
          .replace('if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard;', '')
          .replace('if (alpha < 0.002) discard;', softLight(line.material.dashed, through));
      };
      m.customProgramCacheKey = () => `${key()}-soft-${through ? [through.top, ...through.rect, through.pitch, through.along].join() : ''}`;
    }
    const twin = new LineSegments2(line.geometry, m);
    twin.name = `${line.name} (seen through closed hardware)`; twin.frustumCulled = false; twin.renderOrder = order ?? line.renderOrder; twin.visible = false;
    batch.group.add(twin);
    twins.push({ twin, source: line, opacity: line.material.opacity, color: line.material.color.clone(), strength: gentle ? gentle.strength : layers[batch.key] ?? strength });
  }
  if (pulses) for (const key of soft ? ['dataFlows', 'heatFlows'] : ['flows', 'dataFlows', 'heatFlows']) for (const f of built[key] || []) {
    const m = hidden(f.mesh.material.clone());
    const twin = new THREE.InstancedMesh(f.mesh.geometry, m, f.mesh.count);
    twin.name = 'Pulses seen through closed hardware'; if (order !== null) twin.renderOrder = order; twin.frustumCulled = false; twin.visible = false;
    twin.instanceMatrix = f.mesh.instanceMatrix;
    f.group.add(twin);
    twins.push({ twin, source: f.mesh, opacity: f.mesh.material.opacity, pulse: true, strength: layers[key] ?? strength });
  }
  if (over) {
    const under = new THREE.Plane();
    over.follow = () => under.copy(over.plane).negate(); over.follow();
    for (const key of over.keys) {
      const lines = built.flowRibbons?.batches.find(b => b.key === key)?.group.children.filter(l => !twins.some(t => t.twin === l)) || [];
      for (const source of [...lines, ...(built[key] || []).map(f => f.mesh)]) {
        const m = source.material.clone(), pulse = !!source.isInstancedMesh;
        if (!pulse) { m.onBeforeCompile = source.material.onBeforeCompile; m.customProgramCacheKey = source.material.customProgramCacheKey; }
        m.clippingPlanes = [over.plane]; source.material.clippingPlanes = [under];
        const twin = pulse ? new THREE.InstancedMesh(source.geometry, m, source.count) : new LineSegments2(source.geometry, m);
        twin.name = 'Routes over the see-through half'; twin.frustumCulled = false; twin.renderOrder = over.order; twin.visible = false;
        source.parent.add(twin); twins.push({ twin, source, opacity: m.opacity, color: m.color.clone(), pulse, strength: 1, always: true });
      }
    }
  }
  let shut = 0;
  const sync = () => {
    over?.follow();
    for (const t of twins) {
      const on = (t.always || shut > 0) && t.source.visible, show = t.always ? 1 : shut;
      t.twin.visible = on; if (!on) continue;
      // Dimmed in brightness, not only in cover: the routes are drawn brighter than white for the bloom, and a
      // third of their opacity alone still reads as full strength.
      if (t.pulse) {                                           // the source's pulses, wherever they are this frame
        if (t.twin.instanceMatrix !== t.source.instanceMatrix) t.twin.instanceMatrix = t.source.instanceMatrix;
        t.twin.count = t.source.count; t.twin.material.color.copy(t.source.material.color).multiplyScalar(t.strength);
        t.twin.material.opacity = t.source.material.opacity * show;
      } else { t.twin.material.color.copy(t.color).multiplyScalar(t.strength); t.twin.material.opacity = (t.always ? t.source.material.opacity : t.opacity) * show; }
    }
  };
  const set = value => { shut = value; sync(); };
  set.sync = sync;                                            // call each frame: a twin follows its source's on and off
  return set;
}
