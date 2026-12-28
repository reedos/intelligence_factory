// Screen-width engineering overlays on exact existing Flow paths. Two batched
// draws per layer, independent of route count. These are explanatory graphics,
// not newly modeled wires/pipes; opaque hardware still occludes them.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

function material({ width, brightness, dashed, opacity }) {
  const m = new LineMaterial({ color: new THREE.Color().setScalar(brightness),
    linewidth: width, vertexColors: true, dashed, dashSize: .36, gapSize: .64,
    transparent: true, opacity, depthTest: true, depthWrite: false,
    toneMapped: false, fog: false });
  // for a camera that stands among the routes (the hall's aisles): x turns it on. A line is then drawn y nearer the camera
  // than it is, so a route down the middle of a hose is seen on it, and takes its width at z meters away, wider
  // nearer by and thinner far off, where many routes close up. Zero, the default, changes nothing.
  // A route that says how thick the fiber is it runs in (`ribbonSkin`, meters from its middle, one a length) is drawn as
  // that fiber lit instead: on the fiber's own front, as wide as the fiber and no wider, round in its shade. Pulled
  // forward by a fixed 5 cm, every route of a bundle came out through the fibers in front of it, and at the width a
  // lone line needs to be seen the lot closed into flat paint (12/24/2026). Zero: the segment stays unlit near by, for
  // the fibers of a bundle that carry the others' light no further.
  m.near = { value: new THREE.Vector3(0, 0.05, 6) };
  m.onBeforeCompile = shader => {
    // instanceFlowLift (the film style, 0 otherwise): the line is drawn where it is, at the depth of a point that
    // much nearer the camera, so a thin line on a route down the middle of a pipe is seen on the pipe (kit.js PulseMaterial)
    shader.uniforms.uNear = m.near;
    shader.vertexShader = `uniform vec3 uNear;\nattribute float instanceFlowPhase;\nattribute float instanceFlowAlpha;\nattribute float instanceFlowLift;\nattribute vec2 instanceFlowSkin;\nvarying float vFlowAlpha;\nvarying float vFlowRound;\nvarying float vFlowCap;\n${shader.vertexShader}`
      .replace('void main() {', 'void main() { vFlowAlpha = instanceFlowAlpha;')
      .replace('vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );', `vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );
        vFlowRound = 0.0; vFlowCap = 1.0;
        bool flowLit = instanceFlowSkin.x >= 0.0 && uNear.x > 0.0;
        float flowAcross = 1.0;
        if (flowLit) {
          // out along the line of sight to where it leaves the fiber: a straight length stays straight, on the fiber's front,
          // and nothing moves on the screen. Seen end on, it stops at four times the fiber's radius.
          vec3 flowAxis = normalize(end.xyz - start.xyz); float flowA = length(start.xyz), flowB = length(end.xyz);
          float flowSinA = length(cross(start.xyz, flowAxis)) / max(1e-5, flowA), flowSinB = length(cross(end.xyz, flowAxis)) / max(1e-5, flowB);
          flowAcross = min(flowSinA, flowSinB);           // 1 seen from the side, 0 end on
          float flowOut = (instanceFlowSkin.x + 0.0008) * smoothstep(0.0, 0.5, uNear.x);   // sinks back into the fiber as the camera rises
          start.xyz *= 1.0 - min(0.5, flowOut / (max(0.25, flowSinA) * max(1e-5, flowA)));
          end.xyz *= 1.0 - min(0.5, flowOut / (max(0.25, flowSinB) * max(1e-5, flowB)));
        } else {
          start.xyz *= 1.0 - min(0.5, (instanceFlowLift + uNear.x * uNear.y) / max(1e-6, length(start.xyz)));
          end.xyz *= 1.0 - min(0.5, (instanceFlowLift + uNear.x * uNear.y) / max(1e-6, length(end.xyz)));
        }`)
      .replace('vec2 dir = ndcEnd.xy - ndcStart.xy;', `vec2 dir = ndcEnd.xy - ndcStart.xy;
        float flowFar = max(0.02, (position.y < 0.5) ? clipStart.w : clipEnd.w);
        float nearWide = mix(1.0, clamp(uNear.z / max(0.1, flowFar), 0.45, 2.6), uNear.x);
        if (flowLit) {
          float flowFiber = instanceFlowSkin.x * projectionMatrix[1][1] * resolution.y / (flowFar * linewidth);   // the fiber's width, in line widths
          nearWide = max(mix(1.0, clamp(uNear.z / flowFar, 0.45, 1.0), uNear.x), flowFiber);
          // on its way out as the camera rises: the overview's line runs inside the fiber, seen only where it is the wider of the two
          vFlowAlpha *= instanceFlowSkin.x > 0.0 ? mix(smoothstep(0.6, 1.0, 1.0 / max(flowFiber, 1e-3)), 1.0, uNear.x) : 1.0 - uNear.x;
          vFlowRound = uNear.x;
          // round where the route ends, and where it runs toward the eye; elsewhere a length runs a hair into the next, square, so a bend shows no caps
          vFlowCap = flowAcross < 0.6 ? 1.0 : mod(floor(instanceFlowSkin.y / (position.y < 0.5 ? 1.0 : 2.0)), 2.0);
        }`)
      .replace('offset += - dir;', 'offset += - dir * (vFlowCap > 0.5 ? 1.0 : 0.12);').replace('offset += dir;', 'offset += dir * (vFlowCap > 0.5 ? 1.0 : 0.12);')
      .replace('offset *= linewidth;', 'offset *= linewidth * nearWide;')
      .replace('float lineDistanceStart = dashScale * instanceDistanceStart;', 'float lineDistanceStart = dashScale * instanceDistanceStart + instanceFlowPhase;')
      .replace('float lineDistanceEnd = dashScale * instanceDistanceEnd;', 'float lineDistanceEnd = dashScale * instanceDistanceEnd + instanceFlowPhase;');
    shader.fragmentShader = `varying float vFlowAlpha;\nvarying float vFlowRound;\nvarying float vFlowCap;\n${shader.fragmentShader}`
      .replace('if ( len2 > 1.0 ) discard;', 'if ( len2 > 1.0 && vFlowCap > 0.5 ) discard;')
      .replace('if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard;', 'if ( abs( vUv.y ) > 1.0 && vFlowRound <= 0.0 ) discard;')
      .replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );',
        `alpha *= vFlowAlpha; ${dashed
          ? 'float pulseHead = pow(max(0.0, 1.0 - abs(fract(vLineDistance + dashOffset) - 0.28) / 0.10), 2.0); diffuseColor.rgb *= 1.0 + 1.2 * pulseHead; float pulseAt = fract(vLineDistance + dashOffset); alpha *= mix(1.0, smoothstep(0.0, 0.22, pulseAt) * (1.0 - smoothstep(0.30, 0.36, pulseAt)), vFlowRound);'
          : 'alpha *= mix(0.2 + 0.8 * pow(max(0.0, 1.0 - abs(vUv.x)), 2.0), 1.0, vFlowRound);'}
diffuseColor.rgb *= mix(1.0, 0.6 + 0.4 * sqrt(max(0.0, 1.0 - vUv.x * vUv.x)), vFlowRound);\nif (alpha < 0.002) discard;\ngl_FragColor = vec4( diffuseColor.rgb, alpha );`);
  };
  m.customProgramCacheKey = () => `ifx-flow-ribbon-v5-${dashed}`;
  return m;
}

function visible(flow) {
  if (!flow.mesh.visible || flow.gain <= .02) return false;
  for (let node = flow.group; node; node = node.parent) if (!node.visible) return false;
  return true;
}

// film: the close-up levels' film style (flow-film.js). The same call hands it to every flow's cores, so a level has
// one look; it is set here, before anything copies these materials (closed-flows.js draws them a second time).
/** @param {any} built
 *  @param {{ width?: number, glow?: number, brightness?: number, mobile?: boolean, layers?: Record<string, any>, film?: Record<string, any> | null }} [options] */
export function attachFlowRibbons(built, { width = 2.3, glow = 5.5, brightness = 2.6, mobile = false, layers = {}, film = null } = {}) {
  if (built.flowRibbons) return built.flowRibbons;
  if (film) for (const key of ['flows', 'dataFlows', 'heatFlows']) for (const flow of built[key] || []) flow.setFilm?.(film);
  const root = new THREE.Group(); root.name = 'Exact-route flow ribbons';
  root.userData.runtimeOverlay = true;
  const batches = [];
  for (const key of ['flows', 'dataFlows', 'heatFlows']) {
    const layer = { width, glow, brightness, haloOpacity: .4, ...layers[key] };
    const entries = [], positions = [], colors = [], distances = [], lifts = [], skins = [];
    for (const flow of built[key] || []) {
      if (!flow.path?.curves.length || !(flow.len > 0)) continue;
      const start = positions.length / 6;
      const c = flow.base.color.clone(); c.multiplyScalar(1 / Math.max(c.r, c.g, c.b, .001));
      c.multiplyScalar(flow.ribbonIntensity ?? 1);
      // Denser luminous packets communicate activity, not physical lane counts.
      const cycles = Math.min(20, Math.max(3, (flow.ribbonCount ?? flow.count) / 2));
      const period = flow.len / cycles;
      let distance = 0;
      for (const [n, curve] of flow.path.curves.entries()) {
        const a = curve.getPoint(0), b = curve.getPoint(1), length = a.distanceTo(b);
        if (length < 1e-9) continue;
        positions.push(...a.toArray(), ...b.toArray());
        colors.push(c.r, c.g, c.b, c.r, c.g, c.b); lifts.push(flow.filmLift?.() ?? 0); skins.push(flow.ribbonSkin?.[n] ?? -1, (n === 0 ? 1 : 0) + (n === flow.path.curves.length - 1 ? 2 : 0));
        distances.push(distance / period, (distance + length) / period); distance += length;
      }
      // a route with a `fade` (point => 0 to 1) is that much fainter there: each length keeps its own share of the route's alpha
      const shares = flow.fade ? flow.path.curves.filter(c => c.getPoint(0).distanceTo(c.getPoint(1)) >= 1e-9).map(c => flow.fade(c.getPoint(.5))) : null;
      entries.push({ flow, start, end: positions.length / 6, period, matrix: null, shares });
    }
    if (!positions.length) continue;
    const geometry = new LineSegmentsGeometry().setPositions(positions).setColors(colors);
    const n = positions.length / 6;
    const dist = new THREE.InstancedInterleavedBuffer(new Float32Array(distances), 2);
    geometry.setAttribute('instanceDistanceStart', new THREE.InterleavedBufferAttribute(dist, 1, 0));
    geometry.setAttribute('instanceDistanceEnd', new THREE.InterleavedBufferAttribute(dist, 1, 1));
    const phase = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    const alpha = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('instanceFlowPhase', phase); geometry.setAttribute('instanceFlowAlpha', alpha);
    const lift = new THREE.InstancedBufferAttribute(new Float32Array(lifts), 1);
    geometry.setAttribute('instanceFlowLift', lift);
    geometry.setAttribute('instanceFlowSkin', new THREE.InstancedBufferAttribute(new Float32Array(skins), 2));
    const group = new THREE.Group(); group.name = `Flow ribbons ${key}`;
    for (const dashed of [false, true]) {
      const line = new LineSegments2(geometry, material({ width: (dashed ? layer.width : layer.glow * .7) * (mobile ? .85 : 1) * (film?.widthK ?? 1),
        brightness: (dashed ? layer.brightness * 1.25 : layer.brightness * .5) * (film?.gain ?? 1), dashed,
        opacity: (dashed ? .98 : layer.haloOpacity * .8) * (film?.alphaK ?? 1) }));
      line.name = dashed ? 'Moving route dashes' : 'Continuous route halo';
      line.frustumCulled = false; line.renderOrder = dashed ? 2 : 1; group.add(line);
    }
    root.add(group); batches.push({ key, group, entries, geometry, phase, alpha, lift, sourcePositions: new Float32Array(positions) });
  }
  built.scene.add(root);
  const sceneInverse = new THREE.Matrix4(), relative = new THREE.Matrix4(), point = new THREE.Vector3();
  const update = () => {
    built.scene.updateWorldMatrix(true, false);
    sceneInverse.copy(built.scene.matrixWorld).invert();
    for (const batch of batches) {
      let any = false;
      let geometryChanged = false, phaseChanged = false, alphaChanged = false;
      const starts = batch.geometry.getAttribute('instanceStart'), ends = batch.geometry.getAttribute('instanceEnd');
      for (const entry of batch.entries) {
        const { flow, start, end, period } = entry;
        const on = visible(flow);
        // Paths are local to their Flow group (e.g. an exploded module board).
        // Only changed transforms rewrite the shared position buffer. Phase uses
        // local arc distance, so uniform scaling preserves the source clock.
        flow.group.updateWorldMatrix(true, false);
        relative.multiplyMatrices(sceneInverse, flow.group.matrixWorld);
        // A route that follows closing hardware (kit.js Flow.rewarp) is rewritten when its pose changes too.
        if (!entry.matrix || !entry.matrix.equals(relative) || entry.warp !== flow.warpVersion) {
          entry.matrix ||= new THREE.Matrix4(); entry.matrix.copy(relative); entry.warp = flow.warpVersion;
          for (let i = start; i < end; i++) {
            point.fromArray(batch.sourcePositions, i * 6); flow.warp?.(point); point.applyMatrix4(relative); starts.setXYZ(i, point.x, point.y, point.z);
            point.fromArray(batch.sourcePositions, i * 6 + 3); flow.warp?.(point); point.applyMatrix4(relative); ends.setXYZ(i, point.x, point.y, point.z);
          }
          geometryChanged = true;
        }
        // the film style's lift follows the bead's radius, which the art direction may set after these lines are built
        const lifted = flow.filmLift?.() ?? 0;
        if (lifted !== (entry.lift ?? 0)) { batch.lift.array.fill(lifted, start, end); entry.lift = lifted; batch.lift.needsUpdate = true; }
        const value = on ? Math.min(1, Math.max(0, flow.bright * (flow.base.opacity ?? 1) * (flow.ribbonAlpha ?? 1))) : 0;
        any ||= on;
        // Modulo keeps GPU floats precise on long-running presentation clocks.
        // Accelerated explanatory motion still pauses/slows with the source
        // clock. The moving head flashes locally; there is no global strobe.
        // A route that is off and already written as off keeps its alpha at zero, so its phase is never seen.
        if (!on && entry.off) continue;
        entry.off = !on;
        const p = -((flow.acc * 1.6 / period + flow.phase) % 1);
        // every segment of a route shares one phase and one alpha; write them only when they changed
        if (p !== entry.p) { batch.phase.array.fill(p, start, end); entry.p = p; phaseChanged = true; }
        if (value !== entry.value) { if (entry.shares) entry.shares.forEach((k, i) => { batch.alpha.array[start + i] = value * k; }); else batch.alpha.array.fill(value, start, end); entry.value = value; alphaChanged = true; }
      }
      if (geometryChanged) { starts.needsUpdate = true; ends.needsUpdate = true; }
      batch.group.visible = any;
      if (phaseChanged) batch.phase.needsUpdate = true;
      if (alphaChanged) batch.alpha.needsUpdate = true;
    }
  };
  const previousUpdate = built.update;
  built.update = (...args) => { const result = previousUpdate?.(...args); update(); return result; };
  // what a level hung on these groups goes with them, its own geometry included (closed-flows.js lineThrough): they leave the scene here,
  // before the level's own clean-up walks it (app/stage.js disposeScene)
  const previousDispose = built.dispose;
  built.dispose = () => { previousDispose?.(); for (const b of batches) { b.geometry.dispose(); b.group.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); }); } root.removeFromParent(); };
  const effect = { root, batches, update, film, drawCallsPerVisibleLayer: 2,
    setQuality({ halo = true } = {}) {
      for (const batch of batches) batch.group.children[0].visible = halo;
      this.drawCallsPerVisibleLayer = halo ? 2 : 1;
    },
  };
  built.flowRibbons = effect; update(); return effect;
}
