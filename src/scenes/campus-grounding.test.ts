import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

// kit.js draws its noise textures on a canvas as it loads: a stand-in document first, then the module
type Grounding = typeof import('./campus-grounding.js');
let GROUNDING: Grounding['GROUNDING'], campusGrounding: Grounding['campusGrounding'], groundSurfaces: Grounding['groundSurfaces'],
  groundingShaders: Grounding['groundingShaders'], shadowReach: Grounding['shadowReach'], sunShare: Grounding['sunShare'];
beforeAll(async () => {
  const noop = () => undefined;
  const context = new Proxy({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    measureText: (text: string) => ({ width: text.length * 24 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  } as Record<string, unknown>, { get: (target, key: string) => key in target ? target[key] : noop });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => context }) });
  ({ GROUNDING, campusGrounding, groundSurfaces, groundingShaders, shadowReach, sunShare } = await import('./campus-grounding.js'));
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
type Shade = { mesh: THREE.Mesh, update: (t: number) => void };
const numbers = (mesh: THREE.Mesh) => mesh.userData.grounding as { pieces: Record<string, number>, cast: boolean, triangles: number, surfaces: number };
const attribute = (mesh: THREE.Mesh, name: string) => mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
// the vertices of every piece of one kind (aShape.x: 0 contact, 1 person shadow, 2 pole shadow)
function vertices(mesh: THREE.Mesh, kind: number) {
  const pos = attribute(mesh, 'position'), shape = attribute(mesh, 'aShape'), at = attribute(mesh, 'aAt'), out: { x: number, y: number, z: number, along: number }[] = [];
  for (let i = 0; i < pos.count; i++) if (shape.getX(i) === kind) out.push({ x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i), along: at.getY(i) });
  return out;
}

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
    scene.add(flat(8, 8, -9, 0.08, -11));                                 // the meadow the standing person is on
    const walkers = movers([0.5, 1.8, 0.4], [[-30, 0.27, 20], [-34, 0.27, 20]]), cars = movers([4.4, 1.6, 2.1], [[-60, 0.28, 0]]), trucks = movers([16.8, 4, 3.2], [[-90, 0.32, 0]]);
    const moverGroups = [cars, trucks, walkers];
    const shade = campusGrounding(scene, { quality: { mobile }, sun, moverGroups, parked: [new THREE.Matrix4().makeTranslation(40, 0.28, 40)],
      crew: [['nobody', -10, -10, 0, 0.08]], poles: [{ p: [0, 8, 0], w: 1.4 }] }) as Shade;
    return { scene, shade, moverGroups, walkers, cars };
  }
  it('gives every person, car, truck and pole one shade, and people and poles a shadow', () => {
    const { shade, moverGroups } = site();
    expect(moverGroups.at(-1)!.group).toBe(shade.mesh);                   // it moves after the movers it follows
    shade.update(0);
    const n = numbers(shade.mesh);
    expect(n.pieces).toEqual({ parked: 1, crew: 1, poles: 1, movers: 4 });
    expect(n.cast).toBe(true);
    expect(n.surfaces).toBe(6);
    const contact = vertices(shade.mesh, 0), people = vertices(shade.mesh, 1), pole = vertices(shade.mesh, 2);
    expect(contact.length).toBe(7 * 4);
    expect(people.length).toBeGreaterThan(0); expect(pole.length).toBeGreaterThan(0);
    expect(n.triangles).toBeLessThan(400);
    // the standing person's shadow: on the meadow, as long as the sun makes it, toward +x and -z
    const crew = people.filter(v => v.x > -12 && v.x < 0 && v.z < -9), far = crew.reduce((a, v) => v.along > a.along ? v : a);
    expect(far.along).toBeCloseTo(1.8 * 1.2476 + 0.05, 2);
    expect(far.x).toBeGreaterThan(-10 + 1.5); expect(far.z).toBeLessThan(-10 - 1);
    for (const v of crew) expect(v.y).toBeCloseTo(0.08 + GROUNDING.lift, 5);
  });
  it('lays a pole shadow on the road it crosses, stepping up where the road starts', () => {
    const { shade } = site(); shade.update(0);
    const pole = vertices(shade.mesh, 2);
    const onRoad = pole.filter(v => v.x > 3.05 && v.x < 8.95), onGrass = pole.filter(v => v.x < 2.95);
    expect(onRoad.length).toBeGreaterThan(3); expect(onGrass.length).toBeGreaterThan(3);
    for (const v of onRoad) expect(v.y).toBeCloseTo(0.27 + GROUNDING.lift, 5);
    for (const v of onGrass) expect(v.y).toBeCloseTo(GROUNDING.lift, 5);
    // a row each side of the step, within a few centimeters of it
    const step = (3 - 0) / shadowReach(lights(new THREE.Scene())).dir[0];
    const rows = [...new Set(pole.map(v => +v.along.toFixed(4)))].sort((a, b) => a - b);
    expect(rows.some(s => s < step && step - s < 0.5)).toBe(true);
    expect(rows.some(s => s > step && s - step < 0.5)).toBe(true);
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
  it('gives phones the shade under things and no painted shadows', () => {
    const { shade } = site(true); shade.update(0);
    const n = numbers(shade.mesh);
    expect(n.cast).toBe(false);
    expect(n.triangles).toBe(7 * 2);
    expect(vertices(shade.mesh, 1).length + vertices(shade.mesh, 2).length).toBe(0);
    expect(shade.mesh.receiveShadow).toBe(false);
  });
  it('is drawn only near the camera: gone well short of the opening view', () => {
    // the opening camera stands 1,061 m from its target; the nearest piece of the default campus is about 790 m from it
    expect(GROUNDING.fade[1]).toBeLessThanOrEqual(700);
    expect(GROUNDING.fade[0]).toBeGreaterThanOrEqual(350);                // still whole at the helicopter views, 270 to 345 m out
  });
});
