// The closed package's mirror room follows the view (package-closed.js): from every side and height the light stands where the
// eye looks on the polished surface, and it moves smoothly as the view goes round.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
// @ts-ignore: plain JavaScript module
import { followView, mirrorState, MIRROR_LIGHT, MIRROR_ROOM } from './package-closed.js';

// where the ray mirrored at `at` meets the room: its angle round and the sine of its height, seen from the room's middle
function mirrored(eye: THREE.Vector3, at: THREE.Vector3) {
  const c = new THREE.Vector3(...(MIRROR_ROOM.center as [number, number, number])), way = at.clone().sub(eye).normalize(); way.y *= -1;
  const p = at.clone().sub(c), b = p.dot(way), hit = p.addScaledVector(way, Math.sqrt(b * b - p.lengthSq() + MIRROR_ROOM.radius ** 2) - b).normalize();
  return { round: Math.atan2(hit.x, hit.z), up: hit.y };
}

describe('the closed package mirrors a light from every side', () => {
  const y = .67, reach: [number, number, number, number] = [-2.5, -2.5, 2.5, 2.5], turns = (height: number, swing?: number) => Array.from({ length: 72 }, (_, i) => {
    const a = i / 72 * Math.PI * 2, eye = new THREE.Vector3(Math.sin(a) * 8, height, Math.cos(a) * 8), camera = new THREE.PerspectiveCamera(), state = mirrorState();
    camera.position.copy(eye); camera.lookAt(0, y, 0); camera.updateMatrixWorld(true);
    followView(state, camera, y, reach, swing);
    const { round, up } = mirrored(eye, new THREE.Vector3(0, y, 0));
    const off = round + state.turn.value - (MIRROR_LIGHT.at - up * MIRROR_LIGHT.lean);      // 0: the light's middle is right where the eye looks
    return Math.atan2(Math.sin(off), Math.cos(off));
  });
  it('keeps the light on the surface at every angle and height, and lets it swing a little', () => {
    for (const height of [2, 5, 9]) {
      for (const off of turns(height, 0)) expect(Math.abs(off)).toBeLessThan(1e-6);
      const swung = turns(height); expect(Math.max(...swung.map(Math.abs))).toBeLessThan(.14); expect(Math.max(...swung)).toBeGreaterThan(.1);
      swung.forEach((v, i) => expect(Math.abs(v - swung[(i + 1) % swung.length])).toBeLessThan(.03));   // no jump
    }
  });
  it('leaves the room alone when the eye is not above the surface', () => {
    const camera = new THREE.PerspectiveCamera(), state = mirrorState(); state.turn.value = .4;
    camera.position.set(0, .2, 5); camera.updateMatrixWorld(true); followView(state, camera, y, reach);
    expect(state.turn.value).toBe(.4);
  });
});
