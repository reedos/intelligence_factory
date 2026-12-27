// The CPO level's two packages (Reed, 10/01/2026): NVIDIA-style (micro-rings, the default) and Broadcom-style
// (Mach-Zehnder, a 51.2T Bailly-class package). Each must draw its own hardware and only its own, put its pins on its
// own parts and on the right layer, move its flows along its own layout without running through a die, keep each
// driver over its modulator and each TIA over its photodiode, face every engine's electrical edge to the switch chip,
// and say what it draws in its own cards and captions.
import { beforeAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Vitest supplies Node built-ins; app tsconfig intentionally excludes Node types.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { CPO_VARIANTS, CPO_RING, CPO_MZM, CPO_EIC, CPO_DIE, BAILLY, BAILLY_STACK, BAILLY_CAPS, BAILLY_LID, BAILLY_BUILDUP, PLS, RING_DETAIL, cpoBlocks, cpoVariantLayout, engineLayout, baillyLayout, eicBox, asicTap, baillyAsicTap } from './side-geometry.js';

function canvasDocument() {
  return { createElement(tag: string) {
    if (tag !== 'canvas') throw new Error(`Unexpected DOM dependency ${tag}`);
    const noop = () => undefined;
    const context = new Proxy({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      measureText: (text: string) => ({ width: text.length * 24 }),
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
    } as Record<string, unknown>, { get: (target, key: string) => key in target ? target[key] : noop });
    return { width: 1, height: 1, getContext: () => context };
  } };
}
let authored: any, native: any, variants: any, content: any, asset: any, meta: any;
beforeAll(async () => {
  vi.stubGlobal('document', canvasDocument());
  const b = readFileSync(new URL('../../public/models/cpo-hardware.glb', import.meta.url));
  asset = await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  asset.scene.traverse((o: THREE.Object3D) => { if (o.userData.ifx) meta = JSON.parse(o.userData.ifx); });
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async () => asset);
  authored = await import('./side-cpo-blender.js'); native = await import('./side-cpo.js');
  variants = await import('./cpo-variants.js');
  await authored.preload();
  const data = await import('../data.js'), engine = await import('../model/engine');
  content = data.content(engine.compute({ meterMW: 300, accel: 'gb300', power: 'dc800', cooling: 'liquid' }));
});
const options = (mode = 'data') => ({ quality: { shadows: false }, state: { mode } });
const shown = (o: THREE.Object3D) => { for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return false; return true; };
const meshes = (root: THREE.Object3D) => { const m: THREE.Mesh[] = []; root.traverse(o => { if (o instanceof THREE.Mesh) m.push(o); }); return m; };
const matNames = (root: THREE.Object3D) => new Set(meshes(root).filter(shown).flatMap(m => (Array.isArray(m.material) ? m.material : [m.material]).map(x => x.name)));
const RING_KEYS = { power: ['asic', 'engine', 'els', 'today', 'next'], data: ['asic', 'serdes', 'eic', 'rings', 'pd', 'els', 'fiberout', 'today', 'next'], heat: ['asic', 'coldplate'] };
const MZM_KEYS = { power: ['mzm-asic', 'mzm-engine', 'mzm-laser', 'today', 'next'], data: ['mzm-asic', 'mzm-serdes', 'mzm-eic', 'mzm-mod', 'mzm-pd', 'mzm-laser', 'mzm-fiberout', 'today', 'next'], heat: ['mzm-asic', 'mzm-sink'] };
// each design's detail (ring at RING_DETAIL.s, Mach-Zehnder at BAILLY.detail.s): center and scale, and the photonic frame
const DETAIL = { ring: RING_DETAIL, mzm: BAILLY.detail };
const toPx = (kind: 'ring' | 'mzm', p: number[]) => {
  const { DX, DZ, s } = DETAIL[kind], d = CPO_DIE[kind];
  return [(DX - p[0] + d.L * s / 2) / (d.L * s) * d.fw, (DZ - p[2] + d.W * s / 2) / (d.W * s) * d.fh];
};

describe('CPO packages: authored hardware', () => {
  it('the Blender layout input matches the runtime layout, and the asset names each package’s groups', () => {
    const layoutJson = JSON.parse(readFileSync(new URL('../../tools/blender/link-layout.json', import.meta.url), 'utf8'));
    expect(layoutJson.variants).toEqual(JSON.parse(JSON.stringify(cpoVariantLayout())));
    expect(meta.engineVariants).toEqual(CPO_VARIANTS);
    expect(meta.variantGroups.ring).toEqual(expect.arrayContaining(['CPO_RING_ENGINES', 'CPO_RING_DETAIL', 'CPO_RING_PACKAGE', 'CPO_FIBERS', 'CPO_RETAINERS']));
    expect(meta.variantGroups.mzm).toEqual(expect.arrayContaining(['CPO_MZM_ENGINES', 'CPO_MZM_DETAIL', 'CPO_MZM_PACKAGE', 'CPO_MZM_FIBERS', 'CPO_MZM_LID']));
    expect(meta.coolingGroups).toEqual({ ring: 'CPO_COLDPLATE', mzm: 'CPO_MZM_HEATSINK' });
    expect(meta.baillyTiles).toBe(8); expect(meta.engineCount).toBe(18);
  });
  for (const kind of CPO_VARIANTS) it(`${kind}: shows its own package and no other`, () => {
    const b = authored.build(options());
    b.variant.set(kind); b.update(1, 1 / 60);
    for (const k of CPO_VARIANTS) for (const g of b.variant.groups[k]) expect(g.visible, `${g.name} in the ${kind} view`).toBe(k === kind);
    const names = matNames(b.scene), ring = kind === 'ring';
    for (const n of ['Electronic die face', 'Ring modulator rim', 'Socket interposer', 'Switch ASIC substrate', 'Micro-lens array', 'Fiber array lid glass']) expect(names.has(n), n).toBe(ring);
    for (const n of ['MZM electronic die face', 'MZM photonic die face', 'Mach-Zehnder arm', 'Mach-Zehnder electrode', 'Wavelength multiplexer', 'Organic build-up layers', 'Fan-out mold compound']) expect(names.has(n), n).toBe(!ring);
    // no shared silicon interposer under the NVIDIA-style package any more (hardware audit, 10/30/2026)
    expect(names.has('Silicon interposer')).toBe(false);
    // both run every engine's fibers to front-panel ports in a jacketed cable under clamps (12/13/2026); only the
    // NVIDIA-style package has ribbons from its engines to a connector at the subassembly's edge first
    for (const n of ['Switch ASIC silicon', 'Laser module anodized body', 'Fiber cable jacket', 'Fiber cable clamp', 'Fiber connector body', 'Fiber port adapter', 'Laser cage frame']) expect(names.has(n), n).toBe(true);
    expect(names.has('Transmit ribbon'), 'Transmit ribbon').toBe(ring);
    // heat: the cold plate for the NVIDIA-style package, the heat sink for the Broadcom-style one
    const opts = options('heat'), h = authored.build(opts); h.variant.set(kind); h.update(1, 1 / 60);
    expect(shown(h.scene.getObjectByName('CPO_COLDPLATE'))).toBe(ring);
    expect(shown(h.scene.getObjectByName('CPO_MZM_HEATSINK'))).toBe(!ring);
    expect(h.coolingHardware.visible).toBe(ring);
  });
  it('eighteen NVIDIA-style engines, eight Broadcom-style tiles in the vendor image’s proportions, all 64 lanes drawn, the arms running past the electronic die', () => {
    const b = authored.build(options()); b.scene.updateMatrixWorld(true);
    const mzmEngines = b.variant.groups.mzm.find((g: THREE.Object3D) => g.name === 'CPO_MZM_ENGINES');
    const eicMesh = meshes(mzmEngines).find(m => (m.material as THREE.Material).name === 'MZM electronic die face')!;
    const ringEic = meshes(b.variant.groups.ring.find((g: THREE.Object3D) => g.name === 'CPO_RING_ENGINES')).find(m => (m.material as THREE.Material).name === 'Electronic die face')!;
    const per = (m: THREE.Mesh, n: number) => { expect(m.geometry.attributes.position.count % n).toBe(0); return m.geometry.attributes.position.count / n; };
    expect(per(eicMesh, 8)).toBe(per(ringEic, 18));   // the same beveled box per die
    // Broadcom's package images: an engine with its connector reads about 2 to 2.5 times as long as it is wide
    const withConn = (BAILLY.conn[1] - BAILLY.rIn) / CPO_DIE.mzm.W;
    expect(withConn).toBeGreaterThanOrEqual(2); expect(withConn).toBeLessThanOrEqual(2.5);
    const detail = b.variant.groups.mzm.find((g: THREE.Object3D) => g.name === 'CPO_MZM_DETAIL');
    const arms = meshes(detail).find(m => (m.material as THREE.Material).name === 'Mach-Zehnder arm')!;
    const eic = meshes(detail).find(m => (m.material as THREE.Material).name === 'Detail MZM electronic die face')!;
    const armBox = new THREE.Box3().setFromObject(arms), eicB = new THREE.Box3().setFromObject(eic);
    // the detail is turned half a turn: the fiber edge is world -x
    expect(eicB.min.x - armBox.min.x).toBeGreaterThan(.4 * (armBox.max.x - armBox.min.x));
    const ringD = 12 / 512 * 1.35, armLen = (CPO_MZM.armOut - CPO_MZM.armIn) / CPO_DIE.mzm.fw * CPO_DIE.mzm.L;
    expect(armLen / ringD).toBeGreaterThan(30);   // many times a ring's size
    const electrode = meshes(detail).find(m => (m.material as THREE.Material).name === 'Mach-Zehnder electrode')!;
    expect(electrode.geometry.attributes.position.count).toBe(64 * 3 * 24);   // all 64 lanes × 3 segments (one bar over both arms)
  });
  // 12/13/2026 (Reed, after a comparison with photos of real die backs: silicon's real values on the packaged engines,
  // "but leave the zoomed in view of the light engine as is with its constituent components in view")
  it('ring: the packaged engines show a bare silicon die back; the engine detail keeps its drawn face', () => {
    const b = authored.build(options());
    const group = (name: string) => b.variant.groups.ring.find((g: THREE.Object3D) => g.name === name);
    const mat = (root: THREE.Object3D, name: string) => meshes(root).map(m => m.material as THREE.MeshStandardMaterial).find(m => m.name === name)!;
    const back = mat(group('CPO_RING_ENGINES'), 'Electronic die face'), drawn = mat(group('CPO_RING_DETAIL'), 'Detail electronic die face');
    expect(back.map).toBeNull(); expect(back.bumpMap).toBeNull();
    expect(back.metalness).toBe(1); expect(back.roughness).toBeCloseTo(.42);
    // polished silicon's reflectance: a little more in the blue than in the red, and no more than that
    expect(back.color.b).toBeGreaterThan(back.color.r); expect(back.color.b / back.color.r).toBeLessThan(1.3);
    expect(back.color.g).toBeGreaterThan(.3); expect(back.color.g).toBeLessThan(.45);
    expect(drawn.map).toBeTruthy(); expect(drawn.metalness).toBeLessThan(.5);
    // a second build does not stack the change or lose the detail's picture
    const again = authored.build(options());
    expect(mat(again.variant.groups.ring.find((g: THREE.Object3D) => g.name === 'CPO_RING_DETAIL'), 'Detail electronic die face').map).toBeTruthy();
  });
  // 12/13/2026, evening (Reed: "Can we make the light engines look more like real silicon? The ones that are surrounding
  // the switch. The standalone one for closeup we can maintain the look that shows it's constituent components")
  it('mzm: the packaged tiles show a bare silicon back, the same as the ring view’s engines; the lifted-out tile keeps its drawn faces', () => {
    const b = authored.build(options());
    const group = (name: string) => b.variant.groups.mzm.find((g: THREE.Object3D) => g.name === name);
    const mat = (root: THREE.Object3D, name: string) => meshes(root).map(m => m.material as THREE.MeshStandardMaterial).find(m => m.name === name)!;
    const ring = mat(b.variant.groups.ring.find((g: THREE.Object3D) => g.name === 'CPO_RING_ENGINES'), 'Electronic die face');
    for (const name of ['MZM photonic die face', 'MZM electronic die face']) {
      const back = mat(group('CPO_MZM_ENGINES'), name);
      expect(back.map, name).toBeNull(); expect(back.bumpMap, name).toBeNull();
      expect(back.metalness).toBe(1); expect(back.roughness).toBeCloseTo(.42);
      expect(back.color.getHex()).toBe(ring.color.getHex());
    }
    expect(mat(group('CPO_MZM_DETAIL'), 'Detail MZM electronic die face').map).toBeTruthy();
    expect(meshes(group('CPO_MZM_DETAIL')).some(m => (m.material as THREE.Material).name === 'Mach-Zehnder electrode')).toBe(true);
  });
  it('mzm: each packaged tile’s lanes stay under its bare back, deeper than the film style lifts a path', () => {
    const b = authored.build(options()); b.variant.set('mzm'); b.update(1, 1 / 60); b.scene.updateMatrixWorld(true);
    const faces = meshes(b.variant.groups.mzm.find((g: THREE.Object3D) => g.name === 'CPO_MZM_ENGINES')).filter(m => (m.material as THREE.Material).name === 'MZM photonic die face');
    const top = Math.min(...faces.map(m => new THREE.Box3().setFromObject(m).max.y));
    const buses = b.dataFlows.filter((f: any) => f.lanePaths && shown(f.group));
    expect(buses).toHaveLength(2 * 8);
    for (const f of buses) for (const lane of f.lanePaths) {
      const a = lane.getPoint(0), z = lane.getPoint(1), end = a.y > z.y ? a : z;
      expect(top - end.y).toBeGreaterThan(Math.max(.09, 1.5 * (f.filmLift?.() ?? 0)));
    }
  });
  // With the picture gone, each lane's tip and its pulses showed on the plain die back as stray marks: the lanes ended
  // on the chip's top face, where a drawn cell used to meet them. They end under the chip now, deeper than the film
  // style's lift draws a path nearer the camera (flow-film.js).
  it('ring: the 16 lanes of each packaged engine end under the electronic chip, not on its bare back', () => {
    const b = authored.build(options()); b.update(1, 1 / 60); b.scene.updateMatrixWorld(true);
    const engines = b.variant.groups.ring.find((g: THREE.Object3D) => g.name === 'CPO_RING_ENGINES');
    const face = meshes(engines).find(m => (m.material as THREE.Material).name === 'Electronic die face')!;
    const box = new THREE.Box3().setFromObject(face);
    const buses = b.dataFlows.filter((f: any) => f.lanePaths && shown(f.group));
    const count = engineLayout().length;                                                  // 18
    expect(buses).toHaveLength(2 * count);                                                // a transmit and a receive bus per engine
    let lanes = 0;
    for (const f of buses) for (const lane of f.lanePaths) {
      const a = lane.getPoint(0), z = lane.getPoint(1), end = a.y > z.y ? a : z;          // receive lanes run the other way
      expect(box.max.y - end.y).toBeGreaterThan(Math.max(.1, 1.5 * (f.filmLift?.() ?? 0)));
      expect(end.y).toBeGreaterThan(box.min.y - .1);                                      // still a rise into the engine
      lanes++;
    }
    expect(lanes).toBe(16 * count);
  });
  // 12/12/2026 (Reed: "The MZM CPO also looks really bad both the texture quality of the substrate the optical engines
  // are sitting upon, everything seems like its floating in air. and also the asymmetry of how the light engines are
  // mounted seems really off"). Before: the build-up layers a sheet 3.6 mm above the substrate, the lanes on the
  // substrate under it, and the sixteen laser modules in the air beside the board.
  // 12/13/2026 (Reed, with Broadcom's photo of the TH5-Bailly package: "Can you package it closer and with a cover like
  // the th5 looks?"): the Broadcom-style package has a lid of its own, and Open package lifts whichever lid is shown.
  it('Open package lifts the shown design’s lid: NVIDIA’s subassembly lids, Broadcom’s nickel lid with a clear cover over each side’s engines', () => {
    const b = authored.build(options()), p = b.presentation;
    expect(p).toMatchObject({ startClosed: true, toggle: true, label: 'package', openOnPick: false });
    const lid: Record<string, THREE.Object3D> = { ring: b.scene.getObjectByName('CPO_OSA_LIDS'), mzm: b.scene.getObjectByName('CPO_MZM_LID') };
    for (const kind of CPO_VARIANTS) {
      b.variant.set(kind);
      p.setExplode(0, { immediate: true }); b.update(1, 1 / 60);
      for (const k of CPO_VARIANTS) expect(meshes(lid[k]).some(shown), `${k} lid, ${kind} package shut`).toBe(k === kind);
      p.setExplode(1, { immediate: true }); b.update(2, 1 / 60);
      for (const k of CPO_VARIANTS) expect(meshes(lid[k]).some(shown), `${k} lid, ${kind} package open`).toBe(false);
    }
    b.variant.set('mzm'); p.setExplode(0, { immediate: true }); b.update(3, 1 / 60); b.scene.updateMatrixWorld(true);
    const part = (name: string) => { const found = meshes(lid.mzm).filter(m => (m.material as THREE.Material).name === name); expect(found, name).toHaveLength(1); return found[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; };
    const nickel = part('Package lid nickel'), rim = part('Engine cover frosted rim') as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>, pane = part('Engine cover clear pane');
    // shut, the plate is solid metal and each cover is clear acrylic (since the evening of 12/13/2026: Reed, "these covers
    // don't look good at all"): its frosted body passes light, blurred, and still reads as a solid; its polished window
    // adds only a reflection over what lies under it, so it hides nothing and writes no depth
    expect(nickel.material.transparent).toBe(false); expect(nickel.material.opacity).toBe(1); expect(nickel.material.metalness).toBeGreaterThan(.5);
    expect(rim.material.isMeshPhysicalMaterial).toBe(true); expect(rim.material.transmission).toBeGreaterThan(.5); expect(rim.material.roughness).toBeGreaterThan(.2);
    expect(rim.material.transparent).toBe(false); expect(rim.material.depthWrite).toBe(true); expect(rim.material.metalness).toBe(0);
    expect(pane.material.transparent).toBe(true); expect(pane.material.depthWrite).toBe(false); expect(pane.material.blending).toBe(THREE.AdditiveBlending);
    expect(pane.material.color.getHex()).toBe(0); expect(pane.material.side).toBe(THREE.FrontSide);
    // the plate stands on the build-up block, a little inside its edge; the covers hang out past both and stand a little proud
    const { half, y, cover, window } = BAILLY_LID, plate = new THREE.Box3().setFromObject(nickel), covers = new THREE.Box3().setFromObject(rim);
    expect(plate.min.y).toBeCloseTo(y[0], 2); expect(plate.max.y).toBeCloseTo(y[1], 2);
    for (const v of [plate.max.x, -plate.min.x, plate.max.z, -plate.min.z]) expect(v).toBeCloseTo(half, 2);
    for (const v of [covers.max.x, -covers.min.x, covers.max.z, -covers.min.z]) expect(v).toBeCloseTo(cover.r[1], 2);
    expect(covers.max.y).toBeCloseTo(cover.top, 2); expect(cover.r[1]).toBeGreaterThan(BAILLY_BUILDUP);
    // straight down: nothing of the lid over the die, only a cover's pane over a tile, nickel over a lobe and the window's frame
    const under = (x: number, z: number) => new Set(new THREE.Raycaster(new THREE.Vector3(x, 9, z), new THREE.Vector3(0, -1, 0)).intersectObjects(meshes(lid.mzm)).map(h => ((h.object as THREE.Mesh).material as THREE.Material).name));
    expect(under(0, 0).size).toBe(0); expect(under(window - .25, window - .25).size).toBe(0);
    for (const t of baillyLayout()) expect([...under(t.x, t.z)], `over tile at ${t.x}, ${t.z}`).toEqual(['Engine cover clear pane']);
    expect([...under(BAILLY_LID.bay.half + .3, BAILLY_LID.bay.half + .3)]).toEqual(['Package lid nickel']);
    expect([...under((window + BAILLY_LID.bay.r) / 2, 0)]).toEqual(['Package lid nickel']);
    // Open package: every lid mesh hidden, the group lifted 1.6 cm
    const shutY = new THREE.Box3().setFromObject(nickel).max.y;
    p.setExplode(1, { immediate: true }); b.update(4, 1 / 60); b.scene.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(nickel).max.y - shutY).toBeCloseTo(1.6, 2);
  });
  it('mzm: nothing floats: build-up layers on the substrate, die, tiles, lanes and capacitors on them, laser modules in a cage on the board', () => {
    const b = authored.build(options()); b.variant.set('mzm'); b.update(1, 1 / 60); b.scene.updateMatrixWorld(true);
    const box = (name: string) => { const o = b.scene.getObjectByName(name); expect(o, name).toBeDefined(); expect(shown(o), name).toBe(true); return new THREE.Box3().setFromObject(o); };
    const slab = box('CPO_MZM_PACKAGE__Organic_build-up_layers'), ceramic = box('CPO_PACKAGE__Package_ceramic'), top = BAILLY_STACK.sub[1];
    expect(slab.min.y).toBeCloseTo(ceramic.max.y, 2); expect(slab.max.y).toBeCloseTo(top, 2);
    expect(slab.max.x).toBeLessThan(ceramic.max.x); expect(slab.max.z).toBeLessThan(ceramic.max.z);
    expect(meta.baillyStackCm).toEqual(BAILLY_STACK); expect(meta.baillyCaps).toBe(BAILLY_CAPS.length);
    // what stands on the build-up layers starts at their top: the lanes, the underfill under the die, the capacitors,
    // the tiles' fan-out layer
    for (const name of ['CPO_MZM_CONDUCTORS__Electrical_copper', 'CPO_MZM_PACKAGE__Underfill_epoxy', 'CPO_MZM_PACKAGE__MLCC_capacitor_body', 'CPO_MZM_PACKAGE__MLCC_capacitor_termination']) {
      const part = box(name); expect(part.min.y, name).toBeCloseTo(top, 2);
      for (const v of [part.min.x, part.max.x, part.min.z, part.max.z]) expect(Math.abs(v), name).toBeLessThan(slab.max.x);
    }
    const engines = new THREE.Box3().setFromObject(b.variant.groups.mzm.find((g: THREE.Object3D) => g.name === 'CPO_MZM_ENGINES'));
    expect(engines.min.y).toBeCloseTo(top, 2);
    expect(box('CPO_MZM_DIES__Switch_ASIC_silicon').min.y).toBeCloseTo(box('CPO_MZM_PACKAGE__Underfill_epoxy').max.y, 1);
    // the data lanes ride the lanes drawn, on the build-up layers' top
    const buses = b.dataFlows.filter((f: any) => f.lanePaths && shown(f.group));
    expect(buses).toHaveLength(16);                                                       // a transmit and a receive bus per tile
    for (const f of buses) for (const lane of f.lanePaths) for (const u of [0, .5, 1]) expect(Math.abs(lane.getPoint(u).y - top)).toBeLessThan(.05);
    expect(b.dataHotspots['mzm-serdes'].pos[1]).toBeCloseTo(top + .1, 6);
    // the painted face
    const face = (b.scene.getObjectByName('CPO_MZM_PACKAGE__Organic_build-up_layers') as THREE.Mesh).material as THREE.MeshStandardMaterial;
    expect(face.map?.name).toBe('MZM build-up layers'); expect(face.bumpMap).toBe(face.map);
    // the laser modules: the board runs on under them to the front panel, and a cage carries both rows
    const board = box('CPO_MZM_LASERS__Midnight_laminate'), mother = box('CPO_BOARD__Midnight_laminate'), cage = box('CPO_MZM_LASERS__Laser_cage_frame');
    const bodies = box('CPO_MZM_LASERS__Laser_module_anodized_body'), fins = box('CPO_MZM_LASERS__Laser_module_heat-sink_fins'), bezel = box('CPO_MZM_LASERS__Front_panel_bezel');
    expect(board.min.x).toBeLessThan(mother.max.x); expect(board.max.x).toBeGreaterThanOrEqual(bezel.max.x - .01);
    // one board, not a step: the motherboard's own face, clear of the power card that stands on its wing
    const face0 = new THREE.Raycaster(new THREE.Vector3(6, 9, 6.7), new THREE.Vector3(0, -1, 0)).intersectObject(b.scene.getObjectByName('CPO_BOARD__Midnight_laminate')!)[0].point.y;
    expect(Math.abs(board.max.y - face0)).toBeLessThan(.01);
    expect(board.max.z).toBeCloseTo(mother.max.z, 2); expect(board.min.z).toBeCloseTo(mother.min.z, 2);
    expect(cage.min.y).toBeCloseTo(board.max.y, 1);                                        // posts stand on the board
    expect(cage.max.y).toBeGreaterThan(fins.max.y);                                        // and the frame closes over the upper row
    expect(cage.min.z).toBeLessThan(bodies.min.z); expect(cage.max.z).toBeGreaterThan(bodies.max.z);
    expect(cage.min.x).toBeLessThan(PLS.x0 + .3); expect(cage.max.x).toBeCloseTo(bezel.min.x, 1);
    expect(bezel.min.y).toBeCloseTo(board.max.y, 1);                                       // the bezel stands on the board
    // each module's power rises from that board; the upper row's goes round the lower module, not through it
    const feeds = b.flows.filter((f: any) => shown(f.group) && f.cls === 'v33' && Math.abs(f.path.getPoint(0).x - (PLS.x0 + .7)) < 1e-6);
    expect(feeds).toHaveLength(16);
    for (const f of feeds) {
      const start = f.path.getPoint(0), end = f.path.getPoint(1), lower = Math.abs(end.y - PLS.rows[0]) < 1e-6;
      expect(start.y).toBeCloseTo(board.max.y, 1); expect(end.x).toBeGreaterThan(PLS.x0); expect(end.x).toBeLessThan(PLS.x0 + 1);
      expect(PLS.rows.some((y: number) => Math.abs(end.y - y) < 1e-6)).toBe(true);
      if (!lower) for (let u = 0; u <= 1; u += .01) {
        const p = f.path.getPoint(u);
        if (p.y > PLS.rows[0] - PLS.h / 2 && p.y < fins.min.y + (fins.max.y - fins.min.y) / 2 - .3) expect(Math.abs(p.z - end.z), `upper feed at y ${p.y.toFixed(2)}`).toBeGreaterThan(PLS.w / 2);
      }
    }
    // the data ribbons pass over the cage, not through its top frame
    expect(cage.max.y).toBeLessThan(2.35 - .05);
    // the ring package shows none of it
    b.variant.set('ring'); b.update(2, 1 / 60);
    for (const name of ['CPO_MZM_LASERS__Laser_cage_frame', 'CPO_MZM_LASERS__Midnight_laminate', 'CPO_MZM_PACKAGE__MLCC_capacitor_body']) expect(shown(b.scene.getObjectByName(name)), name).toBe(false);
  });
});

describe('CPO packages: pins, flows and captions', () => {
  for (const builder of ['native', 'authored']) for (const kind of ['ring', 'mzm'] as const) it(`${builder} ${kind}: its own pins on the right layer, its own flows, its own captions`, () => {
    const b = (builder === 'native' ? native : authored).build(options());
    b.variant.set(kind); b.update(1, 1 / 60); b.scene.updateMatrixWorld(true);
    const KEYS = kind === 'ring' ? RING_KEYS : MZM_KEYS, { DY } = DETAIL[kind], EY = kind === 'mzm' ? BAILLY.detail.EY : 0;
    expect(Object.keys(b.hotspots)).toEqual(KEYS.power); expect(Object.keys(b.dataHotspots)).toEqual(KEYS.data); expect(Object.keys(b.heatHotspots)).toEqual(KEYS.heat);
    const pins = b.dataHotspots, id = (k: string) => kind === 'ring' ? k : `mzm-${k === 'rings' ? 'mod' : k}`;
    const [mpx, mpy] = toPx(kind, pins[id('rings')].pos), [epx, epy] = toPx(kind, pins[id('eic')].pos), [dpx, dpy] = toPx(kind, pins[id('pd')].pos);
    // modulator and photodiode pins on the photonic die; the electronic chip's pin on the electronic die, over a driver
    // (the ring's electronic die is stacked above its photonic die, Broadcom's photonic die above its electronic die)
    expect(Math.abs(pins[id('rings')].pos[1] - DY)).toBeLessThan(.3); expect(Math.abs(pins[id('pd')].pos[1] - DY)).toBeLessThan(.3);
    if (kind === 'ring') expect(pins[id('eic')].pos[1] - DY).toBeGreaterThan(.95);
    else expect(pins[id('eic')].pos[1] - DY).toBeLessThan(EY + .3);
    if (kind === 'ring') expect(Math.hypot(mpx - CPO_RING.ringX(3), mpy - CPO_RING.ringZ(3))).toBeLessThan(1);
    else { expect(mpx).toBeGreaterThan(CPO_EIC.mzm[2]); expect(mpx).toBeLessThan(CPO_MZM.armOut); expect(Math.abs(mpy - CPO_MZM.row(0))).toBeLessThan(1); }
    if (kind === 'ring') { const [bx, by] = cpoBlocks(kind).drivers[6]; expect(Math.hypot(epx - bx, epy - by)).toBeLessThan(1); }
    else {   // over the last transmit lane's driver cell, which spans its three electrode segments
      expect(Math.abs(epy - CPO_MZM.row(63))).toBeLessThan(1);
      expect(epx).toBeGreaterThan(CPO_MZM.seg(0)[0]); expect(epx).toBeLessThan(CPO_MZM.seg(2)[1]);
    }
    expect(Math.abs(dpx - (kind === 'ring' ? CPO_RING.pdX : CPO_MZM.pdX))).toBeLessThan(1);
    expect(Math.abs(dpy - (kind === 'ring' ? CPO_RING.rxRow(4) : CPO_MZM.rxRow(63)))).toBeLessThan(1);
    // the flows on screen are this package's (and the shared switch-chip and laser-module ones)
    const visible = b.dataFlows.filter((f: any) => shown(f.group));
    const own = visible.filter((f: any) => f.group.parent?.name?.startsWith('CPO engine view'));
    for (const f of own) expect(f.group.parent.name).toBe(`CPO engine view ${kind} flows`);
    expect(own).toHaveLength(kind === 'ring' ? 18 * 5 + 15 : 8 * 5 + 15);
    // no detail flow runs through a die: above the photonic die's waveguides, or straight down a bond, or inside the
    // electronic die it serves. The ring's light turns down through a micro-lens over the fiber strip, past its
    // electronic die (surface coupling); Broadcom's electronic die lies below its photonic die (EY), bonds between.
    const pads = kind === 'ring'
      ? [...Array.from({ length: 8 }, (_, i) => CPO_RING.pad(i)), ...Array.from({ length: 8 }, (_, i) => [CPO_RING.pdX, CPO_RING.rxRow(i)])]
      : [...Array.from({ length: 64 }, (_, i) => [0, 1, 2].map(k => [CPO_MZM.pad(k), CPO_MZM.row(i)])).flat(), ...Array.from({ length: 64 }, (_, i) => [CPO_MZM.pdX, CPO_MZM.rxRow(i)])];
    const d = CPO_DIE[kind];
    for (const f of own) for (let t = 0; t <= 1; t += .02) {
      const p = f.path.getPoint(t), y = p.y - DY, [px, py] = toPx(kind, p.toArray());
      if (!(px > 0 && px < d.fw && py > 0 && py < d.fh) || Math.abs(p.z - DETAIL[kind].DZ) > 3) continue;
      const nearPad = pads.some(([x, z]) => Math.hypot(px - x, py - z) < 1.5);
      if (kind === 'ring') {
        expect(y, `${kind} ${f.cls} at t=${t.toFixed(2)}`).toBeGreaterThan(.0865);
        const overStrip = px > CPO_EIC.ring[2], inEic = y >= .8875 && y <= 1.01, inGap = y > .1025 && y < .8875;
        if (overStrip) expect(['cw', 'tx', 'rx'], `${kind} ${f.cls} over the fiber strip`).toContain(f.cls);
        else if (inGap) expect(nearPad, `${kind} ${f.cls} crosses the gap away from a bond`).toBe(true);
        else expect(inEic || y <= .1025 || y >= 1.01, `${kind} ${f.cls} at height ${y.toFixed(3)}`).toBe(true);
      } else {
        const onTop = y > .0865, inEic = y >= EY - .061 && y <= EY + .0725, inGap = y > EY + .0725 && y < -.075;
        if (inGap) expect(nearPad, `${kind} ${f.cls} crosses the gap away from a bond`).toBe(true);
        else expect(onTop || inEic, `${kind} ${f.cls} at height ${y.toFixed(3)}`).toBe(true);
      }
    }
    // captions naming the other package stay hidden
    const tagged = b.scene.children.filter((o: any) => o.isSprite && o.userData.cpoVariant);
    for (const sp of tagged) if (sp.userData.cpoVariant !== kind) expect(sp.visible).toBe(false);
    const texts = tagged.filter((sp: any) => sp.userData.cpoVariant === kind).map((sp: any) => sp.userData.caption.text).join(' | ');
    expect(texts).toMatch(kind === 'ring' ? /counts are NVIDIA’s/ : /counts are Broadcom’s, 51\.2T Bailly/);
  });
});

describe('CPO packages: cards', () => {
  const layer = (name: string) => (content as any)[name].cpo as any[];
  it('each package lists its own parts; the landscape cards are shared', () => {
    for (const [name, mode] of [['PARTS', 'power'], ['PARTS_DATA', 'data'], ['PARTS_HEAT', 'heat']] as const) {
      const ids = layer(name).map(p => p.id);
      expect(ids.filter(i => !i.startsWith('mzm-'))).toEqual((RING_KEYS as any)[mode]);
      expect(ids.filter(i => i.startsWith('mzm-') || (mode !== 'heat' && ['today', 'next'].includes(i)))).toEqual((MZM_KEYS as any)[mode]);
    }
    for (const mode of ['power', 'data', 'heat']) { expect(variants.cpoIntro('ring', mode)).toBeNull(); expect(variants.cpoIntro('mzm', mode)).toMatch(/Bailly|eight|heat sink/); }
  });
  it('the Broadcom-style cards carry Broadcom’s published counts and the reported engine design', () => {
    const card = (name: string, id: string) => layer(name).find(p => p.id === id);
    const labels = (name: string, id: string) => card(name, id).specs.map((r: any) => r[0]);
    expect(labels('PARTS', 'mzm-asic')).toEqual(expect.arrayContaining(['Package, Broadcom', 'Optics power, Broadcom figure']));
    expect(labels('PARTS_DATA', 'mzm-eic')).toEqual(expect.arrayContaining(['Broadcom’s engine, as reported', 'Broadcom’s transmit drive, as reported', 'Broadcom’s engine, lanes']));
    expect(labels('PARTS_DATA', 'mzm-mod')).toEqual(expect.arrayContaining(['Broadcom, for comparison', '400G FR4']));
    expect(labels('PARTS_DATA', 'mzm-fiberout')).toEqual(expect.arrayContaining(['Front panel, Broadcom reference system', 'Data fibers per engine']));
    expect(labels('PARTS_HEAT', 'mzm-sink')).toEqual(expect.arrayContaining(['Cooling, Broadcom reference system']));
    expect(card('PARTS_DATA', 'mzm-mod').body).toMatch(/three segments/);
    // the one-die designs: a sentence and two rows on "Where CPO is heading", not a view
    const next = card('PARTS', 'next');
    expect(next.body).toMatch(/Ranovus/); expect(next.body).toMatch(/Ayar Labs/);
    expect(next.specs.map((r: any) => r[0])).toEqual(expect.arrayContaining(['Ranovus Odin', 'Ayar Labs TeraPHY']));
    for (const id of ['eic', 'rings', 'pd']) expect(labels('PARTS_DATA', id)).not.toContain('Ranovus Odin');
    expect(card('PARTS_DATA', 'eic').specs.find((r: any) => r[0] === 'Engine partition, as reported')[2]).toBe('reported');
  });
});

describe('CPO engine layouts', () => {
  for (const kind of ['ring', 'mzm'] as const) it(`${kind}: each driver block lies over its modulator and each TIA over its photodiode, in lane order`, () => {
    const { drivers, tias } = variants.eicBlocks(kind), [CW, CH] = variants.EIC_CANVAS[kind];
    const modulator = (i: number) => kind === 'ring' ? [CPO_RING.ringX(i), CPO_RING.ringZ(i)] : [(CPO_MZM.seg(0)[0] + CPO_MZM.seg(2)[1]) / 2, CPO_MZM.row(i)];
    const pd = (i: number) => kind === 'ring' ? [CPO_RING.pdX, CPO_RING.rxRow(i)] : [CPO_MZM.pdX, CPO_MZM.rxRow(i)];
    const [x0, y0, x1, y1] = CPO_EIC[kind];
    const toFrame = ([c, r]: number[]) => [x1 - c / CW * (x1 - x0), y1 - r / CH * (y1 - y0)];
    const center = (b: number[]) => toFrame([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
    const N = kind === 'mzm' ? 64 : 8;   // every lane: 8 per ring engine, 64 per Mach-Zehnder engine
    expect(drivers).toHaveLength(N); expect(tias).toHaveLength(N);
    for (let i = 0; i < N; i++) {
      const [dx, dy] = center(drivers[i]), [mx, my] = modulator(i), [tx, ty] = center(tias[i]), [px, py] = pd(i);
      expect(Math.hypot(dx - mx, dy - my), `driver ${i}`).toBeLessThan(.5);
      expect(Math.hypot(tx - px, ty - py), `TIA ${i}`).toBeLessThan(.5);
      const padsOf = kind === 'ring' ? [CPO_RING.pad(i)] : [0, 1, 2].map(k => [CPO_MZM.pad(k), CPO_MZM.row(i)]);
      for (const [qx, qy] of padsOf) {
        const [c, r] = variants.eicPixel(kind, qx, qy), b = drivers[i];
        expect(c > b[0] && c < b[2] && r > b[1] && r < b[3], `${kind} lane ${i} pad under its driver`).toBe(true);
      }
    }
    for (let i = 1; i < N; i++) { expect(center(drivers[i])[1]).toBeGreaterThan(center(drivers[i - 1])[1]); expect(center(tias[i])[1]).toBeGreaterThan(center(tias[i - 1])[1]); }
    for (const b of [...drivers, ...tias]) { expect(b[0]).toBeGreaterThan(29); expect(b[1]).toBeGreaterThan(29); expect(b[2]).toBeLessThan(CW - 29); expect(b[3]).toBeLessThan(CH - 29); }
    const all = [...drivers, ...tias, ...variants.eicBlocks(kind).support.map((s: any) => s.rect)];
    for (let a = 0; a < all.length; a++) for (let c = a + 1; c < all.length; c++) {
      const [p, q] = [all[a], all[c]];
      expect(p[2] <= q[0] || q[2] <= p[0] || p[3] <= q[1] || q[3] <= p[1], `blocks ${a} and ${c}`).toBe(true);
    }
  });
  it('the Mach-Zehnder tile: all 64 lanes each way in 16 FR4 groups, arms and electrodes within the lane pitch, the arms showing past the electronic die', () => {
    const M = CPO_MZM, rows = Array.from({ length: 64 }, (_, i) => M.row(i)), rx = Array.from({ length: 64 }, (_, i) => M.rxRow(i));
    expect(M.lanes).toBe(64); expect(M.groups * M.perGroup).toBe(64); expect(M.groups).toBe(16);
    for (const list of [rows, rx]) for (let i = 1; i < 64; i++) expect(list[i] - list[i - 1]).toBeGreaterThanOrEqual(M.pitch);
    expect(rows[63]).toBeLessThan(rx[0]);                                   // transmit half, then receive half
    expect(2 * M.arm).toBeLessThan(M.pitch); expect(M.elecW).toBeLessThan(M.pitch);   // a lane's arms and electrode stay in its pitch
    for (let k = 0; k < M.segments; k++) { const [a, b] = M.seg(k); expect(M.pad(k)).toBeGreaterThan(a); expect(M.pad(k)).toBeLessThan(b); expect(a).toBeGreaterThan(M.armIn); expect(b).toBeLessThan(CPO_EIC.mzm[2]); }
    expect(M.heater[0]).toBeGreaterThan(CPO_EIC.mzm[2]); expect(M.heater[1]).toBeLessThan(M.armOut);
    expect(M.armOut - CPO_EIC.mzm[2]).toBeGreaterThan(150);
    // each group: four lanes on one transmit fiber row, four photodiodes off one receive fiber row, its boxes spanning its lanes
    for (let g = 0; g < M.groups; g++) {
      const lanes = [0, 1, 2, 3].map(k => 4 * g + k);
      for (const [box, list] of [[M.demux(g), rows], [M.mux(g), rows], [M.rxDemux(g), rx]] as const) for (const i of lanes) { expect(list[i]).toBeGreaterThan(box[1]); expect(list[i]).toBeLessThan(box[3]); }
      expect(M.txOut(g)).toBeGreaterThan(rows[lanes[0]]); expect(M.txOut(g)).toBeLessThan(rows[lanes[3]]);
      expect(M.rxIn(g)).toBeGreaterThan(rx[lanes[0]]); expect(M.rxIn(g)).toBeLessThan(rx[lanes[3]]);
      if (g) { expect(M.demux(g)[1]).toBeGreaterThan(M.demux(g - 1)[3]); expect(M.rxDemux(g)[1]).toBeGreaterThan(M.rxDemux(g - 1)[3]); }
    }
    // the two laser buses run clear of every lane, and each feeds half the groups
    expect(M.lasers[0]).toBeLessThan(M.demux(0)[1]); expect(M.lasers[1]).toBeGreaterThan(M.demux(15)[3]); expect(M.lasers[1]).toBeLessThan(M.rxDemux(0)[1]);
    expect(Array.from({ length: 16 }, (_, g) => M.feed(g)).filter(f => f === 0)).toHaveLength(8);
    expect(M.trunkX).toBeLessThan(M.demux(0)[0]);
    expect(M.pdX + M.pdW / 2).toBeLessThan(CPO_EIC.mzm[2]);   // the photodiodes under the electronic die, under their TIAs
  });
  it('every engine faces the switch chip: electrical edge nearest the ASIC, fiber edge farthest, in both packages', () => {
    const check = (e: any, L: number, kind: 'ring' | 'mzm') => {
      const along = (d: number) => [e.x + Math.cos(e.rot) * d, e.z + Math.sin(e.rot) * d], dist = (p: number[]) => Math.hypot(p[0], p[1]);
      expect(Math.cos(e.rot) * e.out[0] + Math.sin(e.rot) * e.out[1]).toBeCloseTo(1);
      const electrical = along(-L / 2), fiber = along(L / 2), tap = (kind === 'mzm' ? baillyAsicTap : asicTap)(e);
      expect(dist(electrical)).toBeLessThan(dist(fiber));
      expect(Math.hypot(tap[0] - electrical[0], tap[1] - electrical[1])).toBeLessThan(Math.hypot(tap[0] - fiber[0], tap[1] - fiber[1]));
      const b = eicBox(kind);
      expect(b.cx - b.w / 2).toBeLessThan(-L / 2 + .05);   // the electronic die at the electrical end
    };
    for (const e of engineLayout()) check(e, CPO_DIE.ring.L, 'ring');
    for (const t of baillyLayout()) { check(t, CPO_DIE.mzm.L, 'mzm'); expect(t.r - CPO_DIE.mzm.L / 2).toBeCloseTo(BAILLY.rIn); }
  });
});
