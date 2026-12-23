import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { TIERS } from '../app/render-quality.js';

// The campus trees (campus-landscape.js campusTrees, campus-blender-trees.js, tools/blender/build-campus-trees.py):
// what the two files hold, and how a tree picks its level by the camera's distance.
let landscape: any, files: any, atlas: any;
const SPECIES = ['A', 'B', 'C'];
const triangles = (g: any) => (g.index ? g.index.count : g.attributes.position.count) / 3;
// trees along +x at the given distances from the origin, at the model's own size
const row = (...distances: number[]) => distances.map(d => new THREE.Matrix4().makeTranslation(d, 0, 0));
const counts = (system: any) => {
  const n: Record<string, number> = {};
  for (const set of system.sets) n[set.level] = (n[set.level] || 0) + set.meshes[0].count;
  return n;
};
// the eye that stands `d` metres from a tree planted at the origin (the system measures to 6 m up the tree)
const eye = (d: number) => ({ x: -d, y: 6, z: 0 });

beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as any, { get: (t, k) => k in t ? t[k] : noop, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  const assets = new Map();
  for (const name of ['campus-trees-near', 'campus-trees-far']) {
    const b = readFileSync(new URL(`../../public/models/${name}.glb`, import.meta.url));
    assets.set(name, await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''));
  }
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url: any) => assets.get(url.includes('campus-trees-near') ? 'campus-trees-near' : 'campus-trees-far'));
  files = await import('./campus-blender-trees.js');
  atlas = await import('./campus-tree-atlas.js');
  landscape = await import('./campus-landscape.js');
}, 20000);
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('campus tree files', () => {
  it('a phone loads the far trees only', async () => {
    expect(files.hasCampusTrees('far')).toBe(false);
    await files.preloadCampusTrees({ mobile: true });
    expect(files.hasCampusTrees('far')).toBe(true);
    expect(files.hasCampusTrees('near')).toBe(false);
    expect((GLTFLoader.prototype.loadAsync as any).mock.calls.map((c: any[]) => c[0]).some((u: string) => u.includes('near'))).toBe(false);
    await files.preloadCampusTrees({ mobile: false });
    expect(files.hasCampusTrees('near')).toBe(true);
  });
  it('hold three species at three levels, coloured on the vertices, inside their triangle budgets', () => {
    for (let variant = 0; variant < 3; variant++) {
      const [near, mid, far] = [0, 1, 2].map(level => files.campusTreeGeometry(variant, level));
      for (const [level, g] of [near, mid, far].entries()) {
        expect(g.userData.blender).toEqual({ asset: `campus-trees-${level === 2 ? 'far' : 'near'}`, part: `TREE_${SPECIES[variant]}_L${level}` });
        for (const name of ['position', 'normal', 'color']) expect(g.attributes[name], `${g.userData.blender.part} ${name}`).toBeDefined();
        // the greens are baked on the vertices: a real spread of colour, not one flat tone
        const c = g.attributes.color; let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < c.count; i++) { lo = Math.min(lo, c.getY(i)); hi = Math.max(hi, c.getY(i)); }
        expect(hi - lo, `${g.userData.blender.part} colour range`).toBeGreaterThan(.03);
      }
      expect(near.attributes.uv).toBeDefined(); expect(mid.attributes.uv).toBeDefined();
      expect(triangles(far), 'the far tree').toBeLessThanOrEqual(200);
      expect(triangles(mid), 'the middle tree').toBeLessThanOrEqual(1000);
      expect(triangles(near), 'the near tree').toBeLessThanOrEqual(7500);
      expect(triangles(near)).toBeGreaterThan(triangles(mid) * 5);
      // one tree at three levels: the same height within a metre or so and the same spread within a few (stray sprays
      // reach past the far tree's lobes), standing on the ground
      const boxes = [near, mid, far].map(g => { g.computeBoundingBox(); return g.boundingBox; });
      for (const box of boxes) {
        expect(box.min.y).toBeLessThan(.05); expect(box.min.y).toBeGreaterThan(-.6);
        expect(Math.abs(box.max.y - boxes[0].max.y)).toBeLessThan(1.6);
        expect(Math.abs((box.max.x - box.min.x) - (boxes[0].max.x - boxes[0].min.x))).toBeLessThan(4.5);
      }
      expect(boxes[0].max.y).toBeGreaterThan(8); expect(boxes[0].max.y).toBeLessThan(14);
    }
  });
  it('keep the leaf cards on the atlas cells and the bark on its strip', () => {
    const { TREE_ATLAS } = atlas, barkU = TREE_ATLAS.barkU;
    for (let variant = 0; variant < 3; variant++) for (const level of [0, 1]) {
      const uv = files.campusTreeGeometry(variant, level).attributes.uv; let bark = 0, leaf = 0;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        expect(u).toBeGreaterThanOrEqual(-1e-3); expect(u).toBeLessThanOrEqual(1 + 1e-3); expect(v).toBeGreaterThanOrEqual(-1e-3); expect(v).toBeLessThanOrEqual(1 + 1e-3);
        if (Math.abs(u - barkU) < 2e-3) bark++; else { leaf++; expect(u, 'a leaf card inside the leaf cells').toBeLessThanOrEqual(2 * TREE_ATLAS.cellW / TREE_ATLAS.size + 1e-3); }
      }
      expect(bark).toBeGreaterThan(20); expect(leaf).toBeGreaterThan(bark);
    }
  });
  it('tone the three levels alike, so a tree does not change brightness as it changes level', () => {
    // The near tree shows its open cards; the cards buried in the crown are mostly hidden. The middle tree keeps one
    // card in six and must take the tone of the open ones (the plain mean of a clump, buried cards and all, drew it
    // 6 to 16 percent darker than the near tree on the sunlit side). The far tree has no atlas, so its colour carries
    // the atlas's mean brightness too.
    const leafGreen = (g: any) => { const uv = g.attributes.uv, c = g.attributes.color; let sum = 0, n = 0; for (let i = 0; i < c.count; i++) if (uv.getX(i) < .96) { sum += c.getY(i); n++; } return sum / n; };
    const crownGreen = (g: any) => { const p = g.attributes.position, c = g.attributes.color; let sum = 0, n = 0; for (let i = 0; i < c.count; i++) if (p.getY(i) > 4) { sum += c.getY(i); n++; } return sum / n; };
    for (let variant = 0; variant < 3; variant++) {
      const [near, mid, far] = [0, 1, 2].map(level => files.campusTreeGeometry(variant, level));
      const open = leafGreen(mid) / leafGreen(near);
      expect(open, `TREE_${SPECIES[variant]} middle over near`).toBeGreaterThan(1.06); expect(open).toBeLessThan(1.25);
      const lobes = crownGreen(far) / (leafGreen(near) * .544);   // .544: the atlas mean the generator bakes in (its ATLAS lum)
      expect(lobes, `TREE_${SPECIES[variant]} far over near`).toBeGreaterThan(.94); expect(lobes).toBeLessThan(1.2);
    }
  });
  it('face the far crown outward (it is drawn one-sided)', () => {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3(), face = new THREE.Vector3();
    for (let variant = 0; variant < 3; variant++) {
      const g = files.campusTreeGeometry(variant, 2), p = g.attributes.position, nrm = g.attributes.normal, index = g.index;
      let inward = 0; const total = triangles(g);
      for (let t = 0; t < total; t++) {
        const [i, j, k] = [0, 1, 2].map(q => index ? index.getX(t * 3 + q) : t * 3 + q);
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j); c.fromBufferAttribute(p, k);
        face.crossVectors(b.sub(a), c.sub(a));
        if (face.lengthSq() < 1e-10) continue;
        m.set(0, 0, 0); for (const q of [i, j, k]) m.add(n.fromBufferAttribute(nrm, q));
        if (face.dot(m) <= 0) inward++;
      }
      expect(inward, `TREE_${SPECIES[variant]}_L2 triangles facing in`).toBe(0);
    }
  });
});

describe('campus trees by distance from the camera', () => {
  const desktop = () => {
    const scene = new THREE.Scene();
    const system = landscape.campusTrees(scene, {}).add(row(0, 30, 60, 90, 300, 900, 1400, 2400, 5000), { cast: true }).add(row(200, 2000, 3000), { cast: false }).build();
    return { scene, system };
  };
  it('draws each tree once, at the level its distance asks for', () => {
    const { scene, system } = desktop(), { near, mid } = landscape.TREE_LOD;
    expect(landscape.campusTrees(scene, {})).toBe(system);   // one system a scene
    expect(system.fine).toBe(true);
    // before the first frame nothing is near
    expect(counts(system)).toMatchObject({ near: 0, mid: 0, cat: 0, far: 12 });
    system.pack({ x: 0, y: 6, z: 0 });
    const all = [0, 30, 60, 90, 300, 900, 1400, 2400, 5000, 200, 2000, 3000];
    expect(counts(system)).toEqual({ cat: 0, near: all.filter(d => d < near).length, mid: all.filter(d => d >= near && d < mid).length, far: all.filter(d => d >= mid).length });
    expect(Object.values(counts(system)).reduce((s, v) => s + v, 0)).toBe(system.trees.length);
    // every part mesh of a set draws the same trees, from shared instance buffers
    for (const set of system.sets) for (const mesh of set.meshes) { expect(mesh.count).toBe(set.count); expect(mesh.instanceMatrix).toBe(set.matrix); expect(mesh.visible).toBe(set.count > 0); /* an empty mesh is hidden (12/23/2026) */ }
    // each add() is a planting with its own meshes, so a view that holds none of its trees culls it
    expect(new Set(system.sets.map((q: any) => q.planting)).size).toBe(2);
    for (const q of system.sets) expect(q.group).toBe(q.planting);   // here the first planting casts and the second does not
    // only the compound's trees cast, at every level
    for (const set of system.sets) for (const mesh of set.meshes) if (set.group === 1) expect(mesh.castShadow).toBe(false);
    for (const level of ['near', 'mid']) expect(system.sets.filter((s: any) => s.level === level && s.group === 0).every((s: any) => s.meshes.every((m: any) => m.castShadow))).toBe(true);
    // the drawn matrices are the trees' own
    const set = system.sets.find((s: any) => s.level === 'near' && s.count), drawn = new THREE.Matrix4().fromArray(set.matrix.array, 0);
    expect(system.trees.some((t: any) => t.matrix.equals(drawn))).toBe(true);
    // the culling sphere holds every tree of the set, crown included
    for (const s of system.sets) if (s.count) for (let i = 0; i < s.count; i++) {
      const at = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(s.matrix.array, i * 16));
      expect(s.meshes[0].boundingSphere.distanceToPoint(at)).toBeLessThanOrEqual(-3);
      expect(s.meshes[0].boundingSphere.distanceToPoint(at.setY(at.y + 13))).toBeLessThanOrEqual(0);
    }
  });
  it('holds a tree at its level until the camera is past the boundary by the margin', () => {
    const scene = new THREE.Scene(), system = landscape.campusTrees(scene, {}).add(row(0), { cast: true }).build();
    const { near, mid, margin } = landscape.TREE_LOD, level = () => Object.entries(counts(system)).find(([, v]) => v)![0];
    system.pack(eye(mid * (1 + margin) + 50)); expect(level()).toBe('far');
    system.pack(eye(mid * (1 - margin / 2))); expect(level()).toBe('far');     // inside the boundary, not yet past the margin
    system.pack(eye(mid * (1 - margin) - 5)); expect(level()).toBe('mid');
    system.pack(eye(mid * (1 + margin / 2))); expect(level()).toBe('mid');
    system.pack(eye(near * (1 - margin / 2))); expect(level()).toBe('mid');
    system.pack(eye(near * (1 - margin) - 1)); expect(level()).toBe('near');
    system.pack(eye(near * (1 + margin / 2))); expect(level()).toBe('near');
    system.pack(eye(near * (1 + margin) + 1)); expect(level()).toBe('mid');
    system.pack(eye(4)); expect(level()).toBe('near');                           // straight from the middle distance to the trunk
    system.pack(eye(mid * 2)); expect(level()).toBe('far');                      // and straight back out
  });
  it('follows the camera, and packs again only after it has moved', () => {
    const { scene, system } = desktop(), camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 6, 0); camera.updateMatrixWorld(true);
    scene.onBeforeRender(null as any, scene, camera, null as any, null as any, null as any);
    const nearNow = counts(system).near; expect(nearNow).toBe(4);
    const versions = () => system.sets.map((s: any) => s.matrix.version).join();
    const before = versions();
    camera.position.x += landscape.TREE_LOD.step / 2; camera.updateMatrixWorld(true); system.follow(camera);
    expect(versions()).toBe(before);
    camera.position.x += 400; camera.updateMatrixWorld(true); system.follow(camera);
    expect(versions()).not.toBe(before);
    expect(counts(system).near).toBeLessThan(nearNow);
    // an orthographic pass (a shadow or a probe camera) does not move the trees' levels
    const ortho = new THREE.OrthographicCamera(); ortho.position.set(5000, 6, 0); ortho.updateMatrixWorld(true);
    const held = versions(); scene.onBeforeRender(null as any, scene, ortho, null as any, null as any, null as any); expect(versions()).toBe(held);
  });
  it('gives render tier 2 the middle and far trees by the camera, and tiers 3 and up the trees they had', () => {
    const { system } = desktop(), camera = new THREE.PerspectiveCamera(), { near, mid } = landscape.TREE_LOD;
    const all = [0, 30, 60, 90, 300, 900, 1400, 2400, 5000, 200, 2000, 3000];
    camera.position.set(0, 6, 0); camera.updateMatrixWorld(true); system.follow(camera);
    expect(counts(system).near).toBe(4);
    // tier 2 (12/23/2026): no near tree and no catalog tree; a tree inside the near distance is the middle tree, the
    // same crown with a sixth of the cards, so nothing changes shape at the step from tier 1
    system.setTier(TIERS[2]); system.follow(camera);
    expect(system.fine).toBe(true); expect(system.close).toBe(false);
    expect(counts(system)).toEqual({ near: 0, cat: 0, mid: all.filter(d => d < mid).length, far: all.filter(d => d >= mid).length });
    // the same trees stand at the middle level on tier 1 and on tier 2, apart from the ones tier 1 draws near
    system.setTier(TIERS[1]); system.follow(camera);
    expect(system.close).toBe(true);
    expect(counts(system)).toEqual({ cat: 0, near: all.filter(d => d < near).length, mid: all.filter(d => d >= near && d < mid).length, far: all.filter(d => d >= mid).length });
    // tier 2 still follows the camera
    system.setTier(TIERS[2]); camera.position.set(9000, 6, 0); camera.updateMatrixWorld(true); system.follow(camera);
    expect(counts(system)).toEqual({ near: 0, mid: 0, cat: 0, far: 12 });
    // tier 3 and up: all nine compound trees are catalog trees and the three outside far trees, wherever the camera is
    system.setTier(TIERS[3]); system.follow(camera);
    expect(system.fine).toBe(false); expect(system.close).toBe(false);
    expect(counts(system)).toEqual({ near: 0, mid: 0, cat: 9, far: 3 });
    camera.position.set(0, 6, 0); camera.updateMatrixWorld(true); system.follow(camera);
    expect(counts(system)).toEqual({ near: 0, mid: 0, cat: 9, far: 3 });
    system.setTier(TIERS[4]); system.follow(camera); expect(system.fine).toBe(false);
    system.setTier(TIERS[1]); system.follow(camera); expect(system.fine).toBe(true);
    expect(counts(system).near).toBe(4); expect(counts(system).cat).toBe(0);
    system.setTier(TIERS[0]); system.follow(camera);
    expect(counts(system).near).toBe(4); expect(counts(system).cat).toBe(0);
  });
  it('costs tier 2 less than the catalog trees it drew before, tree for tree', () => {
    const { system } = desktop();
    const cost = (level: string) => system.sets.filter((s: any) => s.level === level && s.variant === 0 && s.planting === 0).reduce((sum: number, s: any) => sum + s.meshes.reduce((t: number, m: any) => t + triangles(m.geometry), 0), 0);
    const draws = (level: string) => system.sets.filter((s: any) => s.level === level && s.variant === 0 && s.planting === 0).reduce((sum: number, s: any) => sum + s.meshes.length, 0);
    expect(cost('mid')).toBeLessThanOrEqual(1000);
    expect(draws('mid')).toBeLessThanOrEqual(draws('cat'));
    // without the catalog file (as here) the catalog tree is the clump tree made in code; with it, 3,700 triangles in four draws
    expect(cost('cat')).toBeGreaterThan(cost('far'));
  });
  it('hides a mesh that holds no trees, so the renderer does not set it up for nothing', () => {
    const scene = new THREE.Scene(), system = landscape.campusTrees(scene, {}).add(row(0, 50, 400, 3000), { cast: true }).add(row(100, 3000), { cast: false }).build();
    const check = (when: string) => { for (const set of system.sets) for (const mesh of set.meshes) expect(mesh.visible, `${mesh.name} ${when}`).toBe(mesh.count > 0); };
    check('before the first frame');
    expect(system.sets.some((s: any) => s.meshes[0].visible)).toBe(true);
    expect(system.sets.some((s: any) => !s.meshes[0].visible)).toBe(true);
    system.pack(eye(0)); check('beside a tree');
    system.setTier(TIERS[2]); system.pack(eye(0)); check('at tier 2');
    expect(system.sets.filter((s: any) => s.level === 'near' || s.level === 'cat').every((s: any) => s.meshes.every((m: any) => !m.visible))).toBe(true);
    system.setTier(TIERS[3]); system.pack(eye(0)); check('at tier 3');
    expect(system.sets.filter((s: any) => s.level === 'near' || s.level === 'mid').every((s: any) => s.meshes.every((m: any) => !m.visible))).toBe(true);
    system.setTier(TIERS[0]); system.pack(eye(0)); check('back at tier 0');
    expect(system.sets.filter((s: any) => s.level === 'cat').every((s: any) => s.meshes.every((m: any) => !m.visible))).toBe(true);
  });
  it('finds its hooks in three’s own shaders: the leaf and bark patch in the standard shader, the wind in the depth shader', () => {
    const physical = () => ({ uniforms: {} as any, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader });
    const depth = () => ({ uniforms: {} as any, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader });
    for (const quality of [{}, { reduced: true }]) {
      const system = landscape.campusTrees(new THREE.Scene(), quality).add(row(0), { cast: true }).build();
      const leaves = system.sets.find((s: any) => s.level === 'near').meshes[0];
      const shader = physical(); leaves.material.onBeforeCompile(shader);
      for (const line of ['vTreeAt = position;', 'length(instanceMatrix[0].xyz)']) expect(shader.vertexShader).toContain(line);
      for (const line of ['normal = normalize( vNormal );', 'float leafBehind', 'float leafLow', 'float treeNoise(', 'vMapUv.x > .96 && barkSeen > 0.0', 'diffuseColor.a *= 1.0 + .3']) expect(shader.fragmentShader).toContain(line);
      expect(shader.vertexShader.includes('uGroveTime')).toBe(!(quality as any).reduced);
      if (!(quality as any).reduced) {
        const cast = depth(); leaves.customDepthMaterial.onBeforeCompile(cast);
        for (const line of ['uniform float uGroveTime;', 'float bend = smoothstep(2.5, 12.0, transformed.y);', 'float stir']) expect(cast.vertexShader).toContain(line);
        // the catalog tree's wind, on the tiers that keep it
        const ball = landscape.campusTrees(new THREE.Scene(), { mobile: true }).add(row(0), { cast: true }).build().sets.find((s: any) => s.level === 'cat');
        const crown = ball.meshes.find((m: any) => m.material.onBeforeCompile.toString().includes('uGroveTime') || m.customDepthMaterial);
        if (crown) { const c = physical(); crown.material.onBeforeCompile(c); expect(c.vertexShader).toContain('float bend'); }
      }
    }
    // and it says so when a hook is gone
    const system = landscape.campusTrees(new THREE.Scene(), {}).add(row(0), { cast: true }).build();
    const leaves = system.sets.find((s: any) => s.level === 'near').meshes[0], moved = physical();
    moved.fragmentShader = moved.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment_renamed>');
    expect(() => leaves.material.onBeforeCompile(moved)).toThrow('shader hooks moved');
  });
  it('darkens and warms the leaves for a camera near the ground alone, and on a phone not at all', () => {
    const L = landscape.LEAF_LOW; expect(L.eye[1]).toBeLessThanOrEqual(60);                                // the opening view is 274 m up
    const far = (quality: any) => landscape.campusTrees(new THREE.Scene(), quality).add(row(0), { cast: true }).build().sets.find((s: any) => s.level === 'far').meshes[0].material;
    const text = (m: any) => { const s = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s, null); return s.fragmentShader; };
    expect(text(far({}))).toContain('float leafLow'); expect(text(far({}))).toContain('cameraPosition.y'); expect(text(far({ mobile: true }))).toBe(THREE.ShaderLib.physical.fragmentShader);
    for (let i = 0; i < 3; i++) { expect(L.gloss[i]).toBeLessThan(1); expect(L.sky[i] * L.green[i]).toBeLessThan(1); }
    expect(L.gloss[2]).toBeLessThan(L.gloss[0]); expect(L.sky[2]).toBeLessThan(L.sky[0]);                  // the blue goes first
  });
  it('gives a phone no leafy levels at all', () => {
    const scene = new THREE.Scene(), system = landscape.campusTrees(scene, { mobile: true }).add(row(0, 50, 3000), { cast: true }).add(row(100, 3000), { cast: false }).build();
    expect(system.fine).toBe(false);
    expect(system.sets.some((s: any) => s.level === 'near' || s.level === 'mid')).toBe(false);
    system.setTier(TIERS[0]); system.pack({ x: 0, y: 6, z: 0 });
    expect(system.fine).toBe(false);
    expect(counts(system)).toEqual({ cat: 3, far: 2 });
  });
  it('stops the wind for reduced motion', () => {
    const still = landscape.campusTrees(new THREE.Scene(), { reduced: true }).add(row(0), { cast: true }).build();
    const moving = landscape.campusTrees(new THREE.Scene(), {}).add(row(0), { cast: true }).build();
    const leaves = (system: any) => system.sets.find((s: any) => s.level === 'near').meshes[0];
    const compiled = (mesh: any) => { const shader = { uniforms: {} as any, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <normal_fragment_begin>\n#include <map_fragment>\n#include <lights_fragment_end>' }; mesh.material.onBeforeCompile(shader); return shader; };
    expect(compiled(leaves(moving)).vertexShader).toContain('uGroveTime');
    expect(compiled(leaves(still)).vertexShader).not.toContain('uGroveTime');
    expect(leaves(moving).material.customProgramCacheKey()).not.toBe(leaves(still).material.customProgramCacheKey());
    // both keep the two changes to the leaf shading
    for (const system of [still, moving]) expect(compiled(leaves(system)).fragmentShader).toContain('normalize( vNormal )');
    expect(leaves(moving).customDepthMaterial).toBeDefined();
    expect(leaves(moving).material.alphaTest).toBe(.5);
  });
  it('draws bark on the trunk and limbs of the leafy levels, in metres on the ground, with or without the wind', () => {
    const compiled = (mesh: any) => { const shader = { uniforms: {} as any, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_begin>\n#include <map_fragment>\n#include <lights_fragment_end>' }; mesh.material.onBeforeCompile(shader); return shader; };
    for (const quality of [{}, { reduced: true }]) {
      const system = landscape.campusTrees(new THREE.Scene(), quality).add(row(0), { cast: true }).build();
      for (const level of ['near', 'mid']) {
        const shader = compiled(system.sets.find((s: any) => s.level === level).meshes[0]);
        // where the point sits on the tree, times the tree's planted size
        expect(shader.vertexShader).toContain('vTreeAt = position;'); expect(shader.vertexShader).toContain('length(instanceMatrix[0].xyz)');
        // only on the atlas's bark strip, and faded out before the furrows are finer than a pixel
        expect(shader.fragmentShader).toContain('vMapUv.x > .96 && barkSeen > 0.0'); expect(shader.fragmentShader).toContain('fwidth(barkAt.xz)');
        expect(shader.fragmentShader.match(/float treeNoise\(/g)).toHaveLength(1);
        // the bark stands still: it follows the tree, not the clock
        expect(shader.fragmentShader).not.toContain('uGroveTime');
      }
      // the far tree and the phone's trees have no bark pattern to pay for
      const far = system.sets.find((s: any) => s.level === 'far').meshes[0].material;
      expect(far.map).toBeNull(); expect(far.onBeforeCompile.toString()).not.toContain('treeNoise');
    }
  });
});
