// The package's solder balls at reading distance (close-up review 12/25/2026, L5.10: "faceted and pearl-white, like
// beads"). Every ball is one instance of the authored 164-triangle shape, whose outline is a twelve-sided polygon. The
// balls nearest the camera are drawn with a round one instead: the same reflowed profile (compute-solder.glb), 28 around.
// A fixed number of them, chosen again as the camera moves, so the cost does not follow the ball count.
import * as THREE from 'three';

const CUT = .8, SQUASH = .85;                      // build-compute-solder.py: a sphere cut flat where it wets its pads, then squashed

export function roundBall(segments = 28, rings = 9) {
  const p = [], n = [], ix = [], a0 = Math.asin(CUT);
  for (let r = 0; r <= rings; r++) {
    const a = -a0 + 2 * a0 * r / rings, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(c, s / SQUASH);
    for (let k = 0; k <= segments; k++) {
      const t = k / segments * Math.PI * 2;
      p.push(c * Math.cos(t), s * SQUASH, c * Math.sin(t)); n.push(c * Math.cos(t) / l, s / SQUASH / l, c * Math.sin(t) / l);
      if (r && k) { const i = r * (segments + 1) + k, j = i - segments - 1; ix.push(j - 1, i - 1, j, j, i - 1, i); }
    }
  }
  for (const s of [-1, 1]) {                       // the two flats, shaded a little domed: a wetted top is never a perfect mirror
    const b = p.length / 3, c = Math.cos(a0);
    p.push(0, s * CUT * SQUASH, 0); n.push(0, s, 0);
    for (let k = 0; k <= segments; k++) { const t = k / segments * Math.PI * 2; p.push(c * Math.cos(t), s * CUT * SQUASH, c * Math.sin(t)); n.push(.35 * Math.cos(t), s * .937, .35 * Math.sin(t)); }
    for (let k = 1; k <= segments; k++) ix.push(b, b + (s > 0 ? k + 1 : k), b + (s > 0 ? k : k + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
  return g;
}

// balls: the level's InstancedMesh. Returns focus(camera), called before each frame is drawn.
export function roundNearest(balls, { radius, count = 90 }) {
  const total = balls.count, all = new Float32Array(balls.instanceMatrix.array.subarray(0, total * 16)), n = Math.min(count, total);
  const near = new THREE.InstancedMesh(roundBall().scale(radius, radius, radius), balls.material, n);
  near.name = 'Solder balls nearest the camera, round'; near.userData.computeDynamic = 'bga'; near.count = 0; near.visible = false; near.frustumCulled = false;
  near.castShadow = balls.castShadow; near.receiveShadow = balls.receiveShadow;
  balls.computeBoundingBox(); balls.computeBoundingSphere();        // of all of them, before some are taken out
  const eye = new THREE.Vector3(), was = new THREE.Vector3(Infinity, 0, 0), order = Array.from({ length: total }, (_, i) => i), d = new Float32Array(total);
  return camera => {
    balls.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    if (eye.distanceTo(was) < .05) return;
    was.copy(eye);
    if (!near.parent) balls.add(near);           // from the first drawn frame: what builds and checks the level sees one mesh of balls
    for (let i = 0; i < total; i++) d[i] = (all[i * 16 + 12] - eye.x) ** 2 + (all[i * 16 + 13] - eye.y) ** 2 + (all[i * 16 + 14] - eye.z) ** 2;
    order.sort((a, b) => d[a] - d[b]);
    order.forEach((i, k) => (k < n ? near.instanceMatrix.array : balls.instanceMatrix.array).set(all.subarray(i * 16, i * 16 + 16), (k < n ? k : k - n) * 16));
    near.count = n; near.visible = true; balls.count = total - n;
    near.instanceMatrix.needsUpdate = balls.instanceMatrix.needsUpdate = true;
  };
}
