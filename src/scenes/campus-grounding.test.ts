import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { TIERS } from '../app/render-quality.js';

// kit.js draws its noise textures on a canvas as it loads: a stand-in document first, then the module
type Grounding = typeof import('./campus-grounding.js');
let GROUNDING: Grounding['GROUNDING'], campusGrounding: Grounding['campusGrounding'], groundSurfaces: Grounding['groundSurfaces'],
  groundingShaders: Grounding['groundingShaders'], shadowReach: Grounding['shadowReach'], sunShare: Grounding['sunShare'], polygonWithout: Grounding['polygonWithout'], joinPolygons: Grounding['joinPolygons'];
beforeAll(async () => {
  const noop = () => undefined;
  const context = new Proxy({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText: (text: string) => ({ width: text.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  } as Record<string, unknown>, { get: (target, key: string) => key in target ? target[key] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => context }) });
  ({ GROUNDING, campusGrounding, groundSurfaces, groundingShaders, shadowReach, sunShare, polygonWithout, joinPolygons } = await import('./campus-grounding.js'));
}, 20000);
afterAll(() => { vi.unstubAllGlobals(); });

const lit = () => new THREE.MeshStandardMaterial();
const flat = (w: number, d: number, x: number, y: number, z: number, material: THREE.Material = lit()) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), material);
  m.position.set(x, y, z); return m;
};
// the campus's own lights (campus.js)
function lights(scene: THREE.Scene, shadows = true) {
  scene.add(new THREE.HemisphereLight(0x9cbde6, 0x26372f, 1.1), new THREE.AmbientLight(0xa6b9d3, 0.3));
  const sun = new THREE.DirectionalLight(0xffdec2, 2.05);
  sun.position.set(-850, 800, 550); sun.target.position.set(-60, 0, -60); sun.castShadow = shadows;
  const fill = new THREE.DirectionalLight(0x8fa9d6, 0.85); fill.position.set(600, 300, 800);
  scene.add(sun, sun.target, fill, fill.target);
  return sun;
}
// a mover group as fx.movers() makes one: instanced meshes that share the matrices of the first
function movers(size: [number, number, number], at: [number, number, number][]) {
  const group = new THREE.Group(), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(...size).translate(0, size[1] / 2, 0), lit(), at.length);
  at.forEach((p, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)));
  group.add(mesh);
  return { group, update() {} };
}
type Shade = { setTier: (tier: unknown) => void; mesh: THREE.Mesh, update: (t: number) => void };
const numbers = (mesh: THREE.Mesh) => mesh.userData.grounding as { pieces: Record<string, number>, cast: boolean, triangles: number, surfaces: number };
const attribute = (mesh: THREE.Mesh, name: string) => mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
// the vertices of every piece of one kind (aShape.x: 0 contact, 1 person shadow, 2 pole shadow)
function vertices(mesh: THREE.Mesh, kind: number) {
  const pos = attribute(mesh, 'position'), shape = attribute(mesh, 'aShape'), at = attribute(mesh, 'aAt'), out: { x: number, y: number, z: number, along: number }[] = [];
  for (let i = 0; i < pos.count; i++) if (shape.getX(i) === kind) out.push({ x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i), along: at.getY(i) });
  return out;
}
// the heights of every triangle of one kind that lies over the point (x, z), highest first
function piecesOver(mesh: THREE.Mesh, kind: number, x: number, z: number) {
  const pos = attribute(mesh, 'position'), shape = attribute(mesh, 'aShape'), index = mesh.geometry.index!, out: number[] = [];
  const side = (ax: number, az: number, bx: number, bz: number) => (x - bx) * (az - bz) - (ax - bx) * (z - bz);
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (shape.getX(a) !== kind) continue;
    const d1 = side(pos.getX(a), pos.getZ(a), pos.getX(b), pos.getZ(b)), d2 = side(pos.getX(b), pos.getZ(b), pos.getX(c), pos.getZ(c)), d3 = side(pos.getX(c), pos.getZ(c), pos.getX(a), pos.getZ(a));
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) out.push((pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3);
  }
  return out.sort((p, q) => q - p);
}
const area = (p: number[]) => { let sum = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; sum += p[i] * p[j + 1] - p[j] * p[i + 1]; } return sum / 2; };

describe('the ground as built', () => {
  let ground: ReturnType<Grounding['groundSurfaces']>;
  beforeAll(() => {
  const scene = new THREE.Scene();
  scene.add(flat(4000, 4000, 0, 0, 0));                                   // terrain
  scene.add(flat(20, 6, 10, 0.27, 0));                                    // a road, x 0 to 20
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(20, 0.3, 0.4), lit()); kerb.position.set(10, 0.15, 3.2); scene.add(kerb);
  scene.add(flat(4, 4, 40, 0.9, 0, new THREE.MeshBasicMaterial()));       // unlit: a decal, not ground
  const printed = flat(4, 4, 50, 0.5, 0); printed.userData.printed = true; scene.add(printed);
  const hidden = flat(4, 4, 60, 0.5, 0); hidden.visible = false; scene.add(hidden);
  const ramp = flat(4, 4, 70, 0.5, 0); ramp.rotation.z = 0.2; scene.add(ramp);
  const ceiling = flat(4, 4, 80, 0.5, 0); ceiling.rotation.x = Math.PI; scene.add(ceiling);
  scene.add(flat(4, 4, 90, 3, 0));                                        // a roof
  scene.add(new THREE.InstancedMesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2).translate(100, 0.6, 0), lit(), 1));
  ground = groundSurfaces(scene);
  });
  it('gives the highest flat surface under a point', () => {
    expect(ground.at(300, 300)).toBeCloseTo(0, 6);
    expect(ground.at(10, 0)).toBeCloseTo(0.27, 6);
    expect(ground.at(10, 3.2)).toBeCloseTo(0.3, 6);
    expect(ground.at(10, 3.5)).toBeCloseTo(0, 6);
    expect(ground.at(5000, 0)).toBeNull();
  });
  it('stops at the height asked for', () => {
    expect(ground.at(10, 3.2, 0.28)).toBeCloseTo(0, 6);
    expect(ground.at(10, 0, -1)).toBeNull();
  });
  it('leaves out what is not ground: decals, printed and hidden meshes, slopes, undersides, roofs, instanced parts', () => {
    for (const x of [40, 50, 60, 70, 80, 90, 100]) expect(ground.at(x, 0), `x ${x}`).toBeCloseTo(0, 6);
  });
  // 12/23/2026 (the merge with the ground package): the grass blades are one stood-up triangle drawn a quarter of a
  // million times by a plain Mesh. As stored it lies flat at the origin, and must not be read as a piece of ground.
  it('does not take the grass blades for ground', () => {
    const s = new THREE.Scene(); s.add(flat(50, 50, 0, 0, 0));
    const blades = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.5, 0);
    for (const k of ['position', 'normal', 'uv']) blades.setAttribute(k, plane.getAttribute(k));
    blades.setIndex(plane.getIndex()); blades.instanceCount = 3;
    s.add(new THREE.Mesh(blades, lit()));
    const read = groundSurfaces(s);
    expect(read.count).toBe(2); expect(read.at(0, 0)).toBeCloseTo(0, 6);
  });
  it('lists the surfaces under a box, and says which of them hide nothing', () => {
    const heights = (x0: number, z0: number, x1: number, z1: number) => ground.over(x0, z0, x1, z1).map(s => Math.abs(+s.h.toFixed(2))).sort((a, b) => a - b);
    expect(heights(300, 300, 301, 301)).toEqual([0, 0]);                      // the terrain's two triangles, wherever asked
    expect(heights(9, -1, 11, 1)).toEqual([0, 0, 0.27, 0.27, 0.3, 0.3]);      // and what shares the box's grid cells: the road and the kerb's top
    expect(heights(60, 60, 61, 61)).toEqual([0, 0]);
    expect(ground.over(9, -1, 11, 1).every(s => !s.open)).toBe(true);
    const scene = new THREE.Scene();
    scene.add(flat(100, 100, 0, 0, 0), flat(50, 50, 0, 0.08, 0, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false })));
    const open = groundSurfaces(scene).over(-1, -1, 1, 1);
    expect(open.filter(s => s.open).map(s => +s.h.toFixed(2))).toEqual([0.08, 0.08]);
    expect(open.filter(s => !s.open).length).toBe(2);
  });
});

describe('cutting one flat shape out of another', () => {
  const square = [0, 0, 4, 0, 4, 4, 0, 4];
  it('puts pieces back together where they share an edge and make one convex piece', () => {
    expect(joinPolygons([[0, 0, 4, 0, 4, 4], [0, 0, 4, 4, 0, 4]]).map(p => [p.length / 2, area(p)])).toEqual([[4, 16]]);
    expect(joinPolygons([[0, 0, 2, 0, 2, 4, 0, 4], [2, 0, 4, 0, 4, 4, 2, 4]]).map(p => [p.length / 2, area(p)])).toEqual([[4, 16]]);   // the points left mid-side go
    expect(joinPolygons([[0, 0, 4, 0, 4, 4, 0, 4], [4, 0, 8, 0, 8, 2, 4, 2]]).length).toBe(2);        // no whole edge in common
    expect(joinPolygons([[0, 0, 4, 0, 4, 4, 0, 4], [4, 0, 9, 1, 9, 9, 4, 4]]).length).toBe(2);        // together they would turn in
  });
  it('loses none of a slab when it is cut round a row of painted lines and put back together', () => {
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let k = 0; k < 300; k++) {
      let parts = [[0, 0, 10, 0, 10, 10], [0, 0, 10, 10, 0, 10]];
      for (let c = 0; c < 4; c++) { const x = rnd() * 9, z = rnd() * 9, w = .1 + rnd() * .3, d = 2 + rnd() * 4; for (const t of [[x, z, x + w, z, x + w, z + d], [x, z, x + w, z + d, x, z + d]]) parts = parts.flatMap(p => polygonWithout(p, t)); }
      const total = (list: number[][]) => list.reduce((sum, p) => sum + area(p), 0), joined = joinPolygons(parts);
      expect(total(joined)).toBeCloseTo(total(parts), 3); expect(joined.length).toBeLessThanOrEqual(parts.length);
      for (const p of joined) for (let i = 0, n = p.length; i < n; i += 2) { const q = (i + 2) % n, r = (i + 4) % n; expect((p[q] - p[i]) * (p[r + 1] - p[q + 1]) - (p[q + 1] - p[i + 1]) * (p[r] - p[q])).toBeGreaterThan(-1e-3); }   // still convex
    }
  });
  it('leaves a shape alone when the other does not reach it', () => {
    expect(polygonWithout(square, [5, 0, 9, 0, 9, 4])).toEqual([square]);
    expect(polygonWithout(square, [4, 0, 8, 0, 8, 4])).toEqual([square]);       // sharing an edge is not overlapping
  });
  it('takes away exactly the part inside, in convex pieces', () => {
    const pieces = polygonWithout(square, [2, -1, 6, -1, 6, 5, 2, 5]);          // the right half
    expect(pieces.reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(8, 9);
    for (const p of pieces) for (let i = 0; i < p.length; i += 2) expect(p[i]).toBeLessThanOrEqual(2 + 1e-9);
    const hole = polygonWithout(square, [1, 1, 3, 1, 2, 3]);                    // a triangle in the middle
    expect(hole.reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(16 - 2, 9);
    for (const p of hole) expect(area(p)).toBeGreaterThan(0);
  });
  it('leaves nothing of a shape that lies wholly inside', () => {
    expect(polygonWithout([1, 1, 2, 1, 2, 2, 1, 2], [0, 0, 4, 0, 4, 4, 0, 4])).toEqual([]);
  });
});

describe('the light the shadows are worked out from', () => {
  const scene = new THREE.Scene(), sun = lights(scene);     // three.js alone: nothing here needs the module yet
  it('lays a shadow 1.25 times the height long, toward +x and -z', () => {
    const reach = shadowReach(sun);
    expect(reach.dir[0]).toBeCloseTo(0.7915, 3); expect(reach.dir[1]).toBeCloseTo(-0.6112, 3);
    expect(reach.perMeter).toBeCloseTo(1.2476, 3);
  });
  it('takes away the sun and leaves the sky: darker and bluer, never black', () => {
    const [r, g, b] = sunShare(scene, sun);
    expect(r).toBeGreaterThan(0.2); expect(b).toBeLessThan(0.8);
    expect(r).toBeLessThan(g); expect(g).toBeLessThan(b);
    sun.visible = false;
    expect(sunShare(scene, sun)).toEqual([1, 1, 1]);
    sun.visible = true;
  });
});

describe('the shade material', () => {
  it('fits the shadow material of the three.js installed', () => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.shadow;
    const patched = groundingShaders(vertexShader, fragmentShader)!;
    expect(patched).not.toBeNull();
    expect(patched.fragmentShader).toContain('getShadowMask()');
    expect(patched.fragmentShader).toContain('gContact()');
    expect(patched.fragmentShader).not.toContain('opacity * ( 1.0 - getShadowMask() )');
    expect(patched.vertexShader).toContain('attribute vec4 aShape');
  });
  it('says so when it does not', () => {
    expect(groundingShaders('void main() {}', 'void main() {}')).toBeNull();
  });
  it('draws nothing at all if the patch no longer fits, rather than a black rectangle under everything', () => {
    // three's plain shadow material is black, and the blend multiplies the picture by it
    const lib = THREE.ShaderLib.shadow, was = lib.fragmentShader;
    const build = () => {
      const scene = new THREE.Scene(), sun = lights(scene); scene.add(flat(4000, 4000, 0, 0, 0));
      const blades = new THREE.Mesh(new THREE.BufferGeometry(), Object.assign(lit(), { stencilWrite: true, stencilRef: 1 }));
      const shade = campusGrounding(scene, { quality: {}, sun, poles: [{ p: [5, 8, 5], w: 1 }], blades }) as Shade & { over: THREE.Mesh };
      (scene.onBeforeRender as unknown as (...a: unknown[]) => void)(null, scene, new THREE.PerspectiveCamera(), { stencilBuffer: true });
      return shade;
    };
    const good = build();
    expect([good.mesh.visible, good.over.visible, good.mesh.userData.groundingFits]).toEqual([true, true, true]);
    try {
      lib.fragmentShader = was.replace('opacity * ( 1.0 - getShadowMask() )', 'opacity * shadowShare()');
      const bad = build();
      expect([bad.mesh.visible, bad.over.visible, bad.mesh.userData.groundingFits]).toEqual([false, false, false]);
    } finally { lib.fragmentShader = was; }
  });
  it('multiplies the picture, writes no depth, adds no light and stays out of the audits', () => {
    const scene = new THREE.Scene(), { mesh } = campusGrounding(scene, { sun: lights(scene) }) as Shade;
    const m = mesh.material as THREE.ShadowMaterial;
    expect(m.blending).toBe(THREE.CustomBlending);
    expect(m.blendSrc).toBe(THREE.ZeroFactor); expect(m.blendDst).toBe(THREE.SrcColorFactor);
    expect(m.depthWrite).toBe(false); expect(m.transparent).toBe(true);
    expect(mesh.userData.printed).toBe(true);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.renderOrder).toBeGreaterThan(0); expect(mesh.renderOrder).toBeLessThan(1);   // over the meadow, under the flows
    let lightsNow = 0; scene.traverse(o => { if ((o as THREE.Light).isLight) lightsNow++; });
    expect(lightsNow).toBe(4);
  });
});

describe('what stands on the ground', () => {
  function site(mobile = false) {
    const scene = new THREE.Scene(), sun = lights(scene, !mobile);
    scene.add(flat(4000, 4000, 0, 0, 0));
    scene.add(flat(6, 40, 6, 0.27, 0));                                   // a road across the pole's shadow, x 3 to 9
    scene.add(flat(8, 8, -9, 0.08, -11, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false })));   // the meadow the standing person is on: it writes no depth, as the campus's
    const walkers = movers([0.5, 1.8, 0.4], [[-30, 0.27, 20], [-34, 0.27, 20]]), cars = movers([4.4, 1.6, 2.1], [[-60, 0.28, 0]]), trucks = movers([16.8, 4, 3.2], [[-90, 0.32, 0]]);
    const moverGroups = [cars, trucks, walkers];
    const shade = campusGrounding(scene, { quality: { mobile }, sun, moverGroups, parked: [new THREE.Matrix4().makeTranslation(40, 0.28, 40)],
      crew: [['nobody', -10, -10, 0, 0.08]], poles: [{ p: [0, 8, 0], w: 1.4 }] }) as Shade;
    return { scene, shade, moverGroups, walkers, cars };
  }
  it('gives every person, car, truck and pole one shade, and people and poles a shadow', () => {
    const { shade, moverGroups } = site();
    expect(moverGroups.at(-1)!.group).toBe(shade.mesh.parent);                   // it moves after the movers it follows
    shade.update(0);
    const n = numbers(shade.mesh);
    expect(n.pieces).toEqual({ parked: 1, crew: 1, poles: 1, movers: 4, feet: 0 });
    expect(n.cast).toBe(true);
    expect(n.surfaces).toBe(6);
    expect(n.cast).toBe(true);
    const contact = vertices(shade.mesh, 0), people = vertices(shade.mesh, 1), pole = vertices(shade.mesh, 2);
    expect(contact.length).toBe(7 * 4);
    expect(people.length).toBeGreaterThan(0); expect(pole.length).toBeGreaterThan(0);
    expect(n.triangles).toBeLessThan(400);
    // the standing person's shadow: on the meadow, as long as the sun makes it, toward +x and -z
    const crew = people.filter(v => v.x > -12 && v.x < 0 && v.z < -9), far = crew.reduce((a, v) => v.along > a.along ? v : a);
    expect(far.along).toBeCloseTo(1.8 * 1.2476 + 0.05, 2);
    expect(far.x).toBeGreaterThan(-10 + 1.5); expect(far.z).toBeLessThan(-10 - 1);
    // all of it on the meadow: the part of it that would lie on the terrain under the meadow is cut away, because the
    // meadow writes no depth and would show it through as a second shadow
    for (const v of crew) expect(v.y).toBeCloseTo(0.08 + GROUNDING.lift, 5);
    expect(piecesOver(shade.mesh, 1, -9.2, -10.6).length).toBe(1);
  });
  // Changed 12/22/2026 (the check of package S): the shadow used to be one strip with a row of two vertices each side
  // of a height change under its middle line. Where it met a kerb at an angle the two ends of a row stood on different
  // surfaces, the strip tilted, and the shadow went under the road for up to 2.7 m. It is now cut along the surfaces'
  // own edges, so this test asks for the right height under every point of the shadow instead of for rows.
  it('lays a pole shadow on the road it crosses, cut along the road edge it meets at an angle', () => {
    const { shade } = site(); shade.update(0);
    const pole = vertices(shade.mesh, 2), level = (y: number) => pole.filter(v => Math.abs(v.y - y - GROUNDING.lift) < 1e-5);
    const onRoad = level(0.27), onGrass = level(0);
    expect(onRoad.length).toBeGreaterThan(3); expect(onGrass.length).toBeGreaterThan(3);
    expect(onRoad.length + onGrass.length).toBe(pole.length);              // nothing hangs between the two heights
    for (const v of onRoad) { expect(v.x).toBeGreaterThan(3 - 1e-4); expect(v.x).toBeLessThan(9 + 1e-4); }
    expect(onRoad.some(v => Math.abs(v.x - 3) < 1e-4)).toBe(true); expect(onRoad.some(v => Math.abs(v.x - 9) < 1e-4)).toBe(true);
    // along the shaft and across the strip's whole width, the top piece is on whatever is under that point
    const { dir } = shadowReach(lights(new THREE.Scene()));
    for (let s = 0.2; s < 9.5; s += 0.173) for (const u of [-0.6, 0, 0.6]) {
      const x = dir[0] * s - dir[1] * u, z = dir[1] * s + dir[0] * u, over = piecesOver(shade.mesh, 2, x, z);
      if (Math.abs(x - 3) < 0.02 || Math.abs(x - 9) < 0.02) continue;
      expect(over[0], `s ${s.toFixed(2)} u ${u}`).toBeCloseTo((x > 3 && x < 9 ? 0.27 : 0) + GROUNDING.lift, 5);
      expect(over.filter(y => Math.abs(y - over[0]) < 1e-5).length, `once at s ${s.toFixed(2)} u ${u}`).toBe(1);
    }
  });
  it('shades ground once where two slabs at one height overlap', () => {
    const scene = new THREE.Scene(), sun = lights(scene);
    scene.add(flat(4000, 4000, 0, 0, 0), flat(6, 40, 6, 0.27, 0), flat(6, 40, 9, 0.27, 0));   // two roads, x 3 to 9 and 6 to 12
    const shade = campusGrounding(scene, { sun, poles: [{ p: [0, 12, 0], w: 1.4 }] }) as Shade; shade.update(0);
    const { dir } = shadowReach(sun);
    for (let s = 4; s < 14; s += 0.31) {
      const over = piecesOver(shade.mesh, 2, dir[0] * s, dir[1] * s);
      expect(over.filter(y => Math.abs(y - 0.27 - GROUNDING.lift) < 1e-5).length, `s ${s.toFixed(2)}`).toBe(1);
    }
  });
  // 12/23/2026 (the merge with the ground package): the grass blades are solid and stand in front of the ground the
  // shade is painted on, so the shade stopped at them and a blade in a shadow stayed as bright as open grass. The
  // blades mark their pixels in the stencil and the same pieces are drawn once more on those pixels.
  it('lays the same shade over the grass blades, on the pixels they mark and nowhere else', () => {
    const scene = new THREE.Scene(), sun = lights(scene); scene.add(flat(4000, 4000, 0, 0, 0));
    let earlier = 0; scene.onBeforeRender = () => { earlier++; };
    const blades = new THREE.Mesh(new THREE.BufferGeometry(), Object.assign(lit(), { stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp })); blades.visible = false;
    const shade = campusGrounding(scene, { quality: {}, sun, crew: [['nobody', 0, 0, 0, 0]], poles: [{ p: [5, 8, 5], w: 1 }], blades }) as Shade & { over: THREE.Mesh };
    const over = shade.over, again = over.material as THREE.ShadowMaterial, base = shade.mesh.material as THREE.ShadowMaterial;
    expect(over.name).toBe('Ground shade over the grass blades'); expect(scene.children).toContain(over);
    // the same shapes and tones, by the same program
    expect(again.userData.grounding).toBe(base.userData.grounding); expect(again.customProgramCacheKey()).toBe(base.customProgramCacheKey());
    expect(again.blending).toBe(THREE.CustomBlending); expect(again.blendDst).toBe(THREE.SrcColorFactor);
    // on a marked pixel, and writes neither the stencil nor the depth
    expect([again.stencilWrite, again.stencilFunc, again.stencilRef, again.depthWrite]).toEqual([true, THREE.EqualStencilFunc, 1, false]);
    expect(base.depthTest).toBe(true);
    // 12/23/2026 (the second round): both turn one bit of the stencil and pass only where it is not turned yet, so a
    // pixel takes the shade once however many pieces lie on it. The blades' own bit is asked for and never changed.
    expect([base.stencilWrite, base.stencilFunc, base.stencilRef, base.stencilFuncMask]).toEqual([true, THREE.EqualStencilFunc, 0, 2]);
    expect(again.stencilFuncMask).toBe(1 | 2);
    for (const m of [base, again]) expect([m.stencilZPass, m.stencilWriteMask, m.stencilZFail, m.stencilFail]).toEqual([THREE.InvertStencilOp, 2, THREE.KeepStencilOp, THREE.KeepStencilOp]);
    // Each piece once on a blade's pixel: the first drawing takes it where the piece is in front of the blade (its foot),
    // this one where it is behind, by the opposite depth test at the same offset. With no depth test here the feet of
    // the blades inside a pole's shadow were shaded twice and showed as dark specks (the merge's kerb picture).
    expect([base.depthFunc, again.depthFunc, again.depthTest]).toEqual([THREE.LessEqualDepth, THREE.GreaterDepth, true]);
    expect([again.polygonOffset, again.polygonOffsetFactor, again.polygonOffsetUnits]).toEqual([base.polygonOffset, base.polygonOffsetFactor, base.polygonOffsetUnits]);
    expect(base.polygonOffset).toBe(true);
    expect(over.renderOrder).toBeGreaterThan(shade.mesh.renderOrder); expect(over.renderOrder).toBeLessThan(1);   // straight after the ground's shade, under the flows
    expect(over.userData.printed).toBe(true); expect(over.userData.flowAuditIgnore).toBeTruthy();
    shade.update(0); expect(over.geometry).toBe(shade.mesh.geometry);
    // drawn while the blades are, and only into a picture that keeps a stencil: without one the test passes everywhere
    // and the ground would be shaded twice
    const camera = new THREE.PerspectiveCamera(), hook = scene.onBeforeRender as unknown as (...a: unknown[]) => void;
    const drawn = (shown: boolean, target: unknown, renderer: unknown = null) => { blades.visible = shown; hook(renderer, scene, camera, target); return over.visible; };
    expect(over.visible).toBe(false);
    expect(drawn(true, { stencilBuffer: true })).toBe(true);
    expect(drawn(false, { stencilBuffer: true })).toBe(false);
    expect(drawn(true, { stencilBuffer: false })).toBe(false);
    expect(drawn(true, null, { getContextAttributes: () => ({ stencil: false }) })).toBe(false);
    expect(drawn(true, null, { getContextAttributes: () => ({ stencil: true }) })).toBe(true);
    expect(earlier).toBe(5);                                              // what the scene already did before a render still runs
    // no blades (a phone's build): no second pass
    expect((site().shade as Shade & { over: unknown }).over).toBeNull();
  });
  it('takes the people out of the sun\'s shadow map while the camera is near enough to see their painted shadows', () => {
    const people = (mobile: boolean) => {
      const scene = new THREE.Scene(), sun = lights(scene, !mobile);
      const standing = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.8, 0.4).translate(0, 0.9, 0), lit(), 1); standing.castShadow = true; standing.userData.blenderAsset = 'SITE_STAND';
      const other = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lit(), 1); other.castShadow = true; other.userData.blenderAsset = 'TREE0';
      scene.add(standing, other);
      const walkers = movers([0.5, 1.8, 0.4], [[-30, 0.27, 20]]), cars = movers([4.4, 1.6, 2.1], [[-60, 0.28, 0]]);
      for (const m of [walkers, cars]) (m.group.children[0] as THREE.Mesh).castShadow = true;
      campusGrounding(scene, { quality: { mobile }, sun, moverGroups: [cars, walkers], crew: [['SITE_STAND', 0, 0, 0, 0]] });
      const camera = new THREE.PerspectiveCamera(), renderer = { shadowMap: { needsUpdate: false } };
      return (x: number, y: number, z: number) => {
        camera.position.set(x, y, z); camera.updateMatrixWorld(); renderer.shadowMap.needsUpdate = false;
        (scene.onBeforeRender as unknown as (...a: unknown[]) => void)(renderer, scene, camera, {});
        return [[standing, walkers.group.children[0], cars.group.children[0], other].map(o => o.castShadow), renderer.shadowMap.needsUpdate];
      };
    };
    const desktop = people(false);
    expect(desktop(600, 274, 737)).toEqual([[true, true, true, true], false]);       // the opening view: as it always was
    expect(desktop(5, 1.8, 5)).toEqual([[false, false, false, true], true]);          // standing beside them: the map is drawn again without them, nor the car
    expect(desktop(6, 1.8, 5)).toEqual([[false, false, false, true], false]);
    expect(desktop(-30 + GROUNDING.fade[1] - 40, 2, 20)).toEqual([[false, false, true, true], true]);    // far from the crew, near a walker; the car is past where its painted shadow is whole
    expect(desktop(600, 274, 737)).toEqual([[true, true, true, true], true]);
    const phone = people(true);
    expect(phone(5, 1.8, 5)).toEqual([[true, true, true, true], false]);              // no painted shadows there, nothing to stand in for
  });
  it('travels with what moves, and holds still when the clock does', () => {
    const { shade, walkers, cars } = site(); shade.update(0);
    const middle = (kind: number, near: (v: { x: number, z: number }) => boolean) => { const v = vertices(shade.mesh, kind).filter(near); return [v.reduce((s, p) => s + p.x, 0) / v.length, v.reduce((s, p) => s + p.z, 0) / v.length, v.length]; };
    expect(middle(0, v => Math.abs(v.x + 60) < 5)[2]).toBe(4);
    const car = cars.group.children[0] as THREE.InstancedMesh, walker = walkers.group.children[0] as THREE.InstancedMesh;
    car.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-60, 0.28, 30));
    walker.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-30, 0.27, 60));
    const count = attribute(shade.mesh, 'position').count;
    shade.update(0);                                                      // the same moment: reduced motion
    expect(middle(0, v => Math.abs(v.x + 60) < 5 && Math.abs(v.z - 30) < 5)[2]).toBe(0);
    shade.update(1);
    expect(attribute(shade.mesh, 'position').count).toBe(count);
    const [cx, cz, cn] = middle(0, v => Math.abs(v.x + 60) < 5 && Math.abs(v.z - 30) < 5);
    expect(cn).toBe(4); expect(cx).toBeCloseTo(-60, 4); expect(cz).toBeCloseTo(30, 4);
    const [wx, wz, wn] = middle(0, v => Math.abs(v.x + 30) < 1.5 && Math.abs(v.z - 60) < 1.5);
    expect(wn).toBe(4); expect(wx).toBeCloseTo(-30, 4); expect(wz).toBeCloseTo(60, 4);
    const shadow = vertices(shade.mesh, 1).filter(v => v.z > 50);
    expect(shadow.length).toBeGreaterThan(8);
    expect(Math.min(...shadow.map(v => v.along))).toBeLessThan(0);        // it starts behind the foot
    // nothing stays where the walker was
    expect(vertices(shade.mesh, 1).filter(v => Math.abs(v.x + 30) < 1 && Math.abs(v.z - 20) < 0.3).length).toBe(0);
  });
  // 12/23/2026 (the second round): halls, tanks and yard equipment met the ground with no darkening at the foot
  describe('the feet of what stands there', () => {
    const yard = (mobile = false) => {
      const scene = new THREE.Scene(), sun = lights(scene, !mobile); scene.add(flat(4000, 4000, 0, 0, 0));
      const solid = (g: THREE.BufferGeometry, x: number, y: number, z: number) => { const m = new THREE.Mesh(g, lit()); m.castShadow = true; m.position.set(x, y, z); scene.add(m); return m; };
      solid(new THREE.BoxGeometry(40, 12, 20).translate(0, 6, 0), 0, 0, 0);                      // a hall
      solid(new THREE.CylinderGeometry(2, 2, 5, 24).translate(0, 2.5, 0), 60, 0, 0);             // a tank
      solid(new THREE.BoxGeometry(6, 2, 4), 100, 9, 0);                                          // on a roof: not on the ground
      const skids = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 2, 3).translate(0, 1, 0), lit(), 2); skids.castShadow = true;
      skids.setMatrixAt(0, new THREE.Matrix4().makeRotationY(.5).setPosition(0, 0, 60)); skids.setMatrixAt(1, new THREE.Matrix4().makeTranslation(30, 0, 60)); scene.add(skids);
      const shade = campusGrounding(scene, { quality: { mobile }, sun }) as Shade & { mesh: THREE.Mesh };
      for (let i = 0; i < 50 && !(shade.mesh.userData.grounding as any).pieces.feet; i++) shade.update(i);
      return { scene, shade };
    };
    it('is left out at render tier 3 and up, and comes back', () => {
      const { shade } = yard(), n = vertices(shade.mesh, 4).length; expect(n).toBeGreaterThan(0);
      shade.setTier(TIERS[3]); shade.update(60); expect(vertices(shade.mesh, 4)).toEqual([]);
      shade.setTier(TIERS[2]); shade.update(61); expect(vertices(shade.mesh, 4)).toHaveLength(n);
    });
    it('get a shade along their outline, once round and not at all under what stands on nothing', () => {
      const { shade } = yard(), feet = vertices(shade.mesh, 4);
      expect((shade.mesh.userData.grounding as any).pieces.feet).toBe(4 + 1 + 1 + 1);   // the hall's four walls, the tank, and each skid in one piece
      expect(feet.some(v => Math.abs(v.x - 100) < 8)).toBe(false);
      for (const v of feet) expect(v.y).toBeCloseTo(GROUNDING.lift, 5);
      for (const [x, z] of [[0, 10.5], [20.5, 0], [21, 11], [-20.4, -10.3]]) expect(piecesOver(shade.mesh, 4, x, z).length, `${x}, ${z}`).toBe(1);   // the walls' runs meet at the corners and do not overlap
      expect(piecesOver(shade.mesh, 4, 0, 10 + GROUNDING.foot.widest + .2).length).toBe(0);
      expect(piecesOver(shade.mesh, 4, 62.5, 0).length).toBe(1);
    });
    it('are not looked for on a phone', () => {
      const { shade } = yard(true); expect((shade.mesh.userData.grounding as any).pieces.feet).toBe(0); expect(vertices(shade.mesh, 4)).toEqual([]);
    });
    it('of a post sunk in the paving stays on the paving: nothing is laid on the ground beneath it', () => {
      const scene = new THREE.Scene(), sun = lights(scene); scene.add(flat(4000, 4000, 0, 0, 0), flat(20, 20, 0, 0.27, 0));
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3, 0.28).translate(0, 1.5, 0), lit()); post.castShadow = true; post.position.y = 0.2; scene.add(post);
      const hung = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 2).translate(0, 1.5, 0), lit()); hung.castShadow = true; hung.position.set(6, 0.35, 0); scene.add(hung);   // 8 cm over the paving: its shade goes on under it
      const shade = campusGrounding(scene, { quality: { mobile: false }, sun }) as Shade;
      for (let i = 0; i < 50 && !(shade.mesh.userData.grounding as any).pieces.feet; i++) shade.update(i);
      const feet = vertices(shade.mesh, 4); expect(feet.length).toBeGreaterThan(0);
      for (const v of feet) expect(v.y).toBeCloseTo(0.27 + GROUNDING.lift, 5);
      expect(piecesOver(shade.mesh, 4, 0.05, 0.1).map((y: number) => +y.toFixed(3))).toEqual([.285]);   // one piece, on the paving
      expect(piecesOver(shade.mesh, 4, 6, 0.8).length).toBe(1);
    });
    it('are not looked for on lawns and mounds, nor laid on ground that lies under other ground', () => {
      const scene = new THREE.Scene(), sun = lights(scene); scene.add(flat(4000, 4000, 0, 0, 0), flat(30, 30, 0, 0.4, 0));                   // gravel, 40 cm up
      const block = (x: number, w: number, h: number, y: number, m = lit()) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, w).translate(0, h / 2, 0), m); o.castShadow = true; o.position.set(x, y, 0); scene.add(o); };
      const lawn = lit(); lawn.userData.campusGround = { kind: 'lawn' };
      block(60, 20, 2, -.4, lawn); block(0, 6, .55, 0); block(100, 3, 2, 0);                         // a mound; a slab that starts under the gravel; a box in the open
      const shade = campusGrounding(scene, { quality: { mobile: false }, sun }) as Shade;
      for (let i = 0; i < 50 && !(shade.mesh.userData.grounding as any).pieces.feet; i++) shade.update(i);
      const feet = vertices(shade.mesh, 4); expect(feet.some(v => v.x > 95)).toBe(true);
      expect(feet.filter(v => v.x > 40 && v.x < 80)).toEqual([]);
      expect(feet.filter(v => Math.abs(v.x) < 12 && v.y < .4)).toEqual([]);
    });
    it('are far too near the ground to show from the opening view, and nothing is drawn there at all', () => {
      const { scene, shade } = yard(), camera = new THREE.PerspectiveCamera(), hook = scene.onBeforeRender as unknown as (...a: unknown[]) => void;
      const drawn = (x: number, y: number, z: number) => { camera.position.set(x, y, z); camera.updateMatrixWorld(); hook(null, scene, camera, { stencilBuffer: true }); return shade.mesh.parent!.visible; };
      expect(drawn(0, 2, 30)).toBe(true); expect(drawn(0, 274, 560)).toBe(false);
      expect(GROUNDING.fade[1] * GROUNDING.foot.far).toBeLessThan(500);     // the nearest foot of the default campus is 525 m from the opening camera
    });
  });
  it('casts a shadow for every car and truck, turned and thrown with the vehicle', () => {
    const { shade, cars } = site(); shade.update(0);
    const box = (near: number) => { const v = vertices(shade.mesh, 3).filter(p => Math.abs(p.x - near) < 9); return [Math.min(...v.map(p => p.x)), Math.max(...v.map(p => p.x)), Math.min(...v.map(p => p.z)), Math.max(...v.map(p => p.z))]; };
    const [x0, x1, z0, z1] = box(-60);                                    // the moving car at (-60, 0): thrown toward +x and -z
    expect(x1 + 60).toBeGreaterThan(-60 - x0 + 1); expect(-z0).toBeGreaterThan(z1 + .8);
    expect(vertices(shade.mesh, 3).some(p => Math.abs(p.x - 40) < 4 && Math.abs(p.z - 40) < 4)).toBe(true);   // the parked one
    expect(vertices(shade.mesh, 3).some(p => Math.abs(p.x + 90) < 12)).toBe(true);                            // the truck
    (cars.group.children[0] as THREE.InstancedMesh).setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-60, 0.28, 0)); shade.update(1);
    const [a0, a1, b0, b1] = box(-60);
    expect(b1 - b0).toBeGreaterThan(z1 - z0); expect(a1 + 60).toBeGreaterThan(-60 - a0); expect(-b0).toBeGreaterThan(b1);   // turned: long the other way, thrown the same way
  });
  it('lets go of the picture the shade is put together in when the level is dropped', () => {
    const { shade, scene } = site() as any; shade.update(0);
    const targets: any[] = [], hook = scene.onBeforeRender as (...a: unknown[]) => void, camera = new THREE.PerspectiveCamera(); camera.position.set(0, 2, 10); camera.updateMatrixWorld();
    const renderer = { shadowMap: {}, autoClear: true, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getClearAlpha: () => 1, getClearColor: () => undefined, setClearColor: () => undefined, clear: () => undefined, render: () => undefined, setRenderTarget: (t: any) => { if (t?.texture) targets.push(t); } };
    hook(renderer, scene, camera, { stencilBuffer: true, width: 800, height: 400 });
    expect(targets.length).toBe(1); expect([targets[0].width, targets[0].height]).toEqual([400, 200]);
    let gone = 0; targets[0].addEventListener('dispose', () => gone++);
    (shade.mesh.material as THREE.Material).dispose(); expect(gone).toBe(1);
  });
  it('gives phones the shade under things and no painted shadows', () => {
    const { shade } = site(true); shade.update(0);
    const n = numbers(shade.mesh);
    expect(n.cast).toBe(false);
    expect(n.triangles).toBe(7 * 2);
    expect(vertices(shade.mesh, 1).length + vertices(shade.mesh, 2).length + vertices(shade.mesh, 3).length).toBe(0);
    expect((shade.mesh.material as THREE.Material).stencilWrite).toBe(false);   // a phone's picture keeps no stencil
    expect(shade.mesh.receiveShadow).toBe(false);
  });
  it('is drawn only near the camera: gone well short of the opening view', () => {
    // the opening camera stands 1,061 m from its target; the nearest piece of the default campus is about 790 m from it
    expect(GROUNDING.fade[1]).toBeLessThanOrEqual(700);
    expect(GROUNDING.fade[0]).toBeGreaterThanOrEqual(350);                // still whole at the helicopter views, 270 to 345 m out
  });
});
