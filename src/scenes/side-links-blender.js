// Complete Blender hardware, with native flow and interaction contracts retained.
import { gltfLoader } from './gltf-loader.js';
import { build as buildCoherent } from './side-coherent.js';
import { build as buildCopper } from './side-copper.js';
import { directLink } from './link-art-direction.js';
import { platedShell, rolledGlint, smoothCurves, warmLid } from './link-shell.js';
import { attachFlowRibbons } from '../flow-ribbons.js';
import { filmFor } from '../flow-film.js';
import { surfaceDetail } from '../kit.js';
import { finishKit } from './kit-finish.js';
import { paintBoards } from './board-atlas.js';
import { dressChips } from './coherent-chips.js';
import { wovenJackets } from './cable-jacket.js';
import { COPPER_CLOSE } from './side-geometry.js';
import { dropCurve, rideFlows, xrayFlows, lineThrough } from './closed-flows.js';
import { VOLT } from '../data.js';
import { hardwareBounds } from '../app/housing-frame.js';
import { THREE } from './side-kit.js';
import { printDecals, textTexture, surfaceHit, MONO } from './print-kit.js';
import { COHERENT_LABEL, COPPER_LABELS } from './lid-labels.js';

const cached = new Map();
let pending;
const VERSION = { coherent: 'housing1226b', copper: 'cable1227' };   // a new word when the file changes, so browsers fetch it
export function preloadLinks() {
  if (cached.size === 2) return Promise.resolve();
  if (!pending) pending = Promise.all(['coherent', 'copper'].map(async name => {
    const gltf = await gltfLoader().loadAsync(`${import.meta.env?.BASE_URL || '/'}models/${name}-hardware.glb?v=${VERSION[name]}`);
    cached.set(name, gltf.scene);
  })).catch(error => { pending = null; throw error; });
  return pending;
}

function cloneAsset(source) {
  const copy = source.clone(true), geometries = new Map(), materials = new Map(), textures = new Map();
  const cloneMaterial = source => {
    if (!materials.has(source)) {
      const copy = source.clone();
      for (const [key,value] of Object.entries(copy)) if (value?.isTexture) {
        if (!textures.has(value)) textures.set(value,value.clone());
        copy[key] = textures.get(value);
      }
      materials.set(source,copy);
    }
    return materials.get(source);
  };
  copy.traverse(object => {
    if (object.geometry) {
      if (!geometries.has(object.geometry)) geometries.set(object.geometry,object.geometry.clone());
      object.geometry = geometries.get(object.geometry);
    }
    if (object.material) object.material = Array.isArray(object.material) ? object.material.map(cloneMaterial) : cloneMaterial(object.material);
  });
  return copy;
}

// A line material that fades to nothing under the HUD overlays docked on the 3D view (title, layer buttons, the
// back button and help text). The overlay rectangles are read from the page as the outlines draw and handed to
// the fragment shader in drawing-buffer pixels; with no document (tests) the lines draw as usual.
const HUD_OVERLAYS = '#view .hud.tl, #view .hud.tr, #hud-btns .btn, #hud-btns .hint';
function hudFadedLineMaterial({ color, opacity }) {
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const rects = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -1, -1));
  const uniforms = { uHudRect: { value: rects }, uHudFeather: { value: 18 } };
  let stamp = -1e9, width = -1;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform vec4 uHudRect[6];\nuniform float uHudFeather;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
      `for (int i = 0; i < 6; i++) {
        vec4 r = uHudRect[i];
        vec2 d = max(r.xy - gl_FragCoord.xy, gl_FragCoord.xy - r.zw);
        diffuseColor.a *= smoothstep(0.0, uHudFeather, max(d.x, d.y));
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'copper-hud-faded-line';
  material.userData.track = renderer => {
    if (typeof document === 'undefined') return;
    // gl_FragCoord is in the pixels of whatever is being drawn into: the canvas, or a post-processing target
    const target = renderer.getRenderTarget(), canvas = renderer.domElement, tw = target ? target.width : canvas.width, th = target ? target.height : canvas.height;
    // the three outlines draw back to back: measure the overlays once per burst, not once per outline
    const now = performance.now();
    if (now - stamp < 30 && tw === width) return;
    stamp = now; width = tw;
    const cr = canvas.getBoundingClientRect();
    const sx = cr.width ? tw / cr.width : 1, sy = cr.height ? th / cr.height : 1, pad = 10;
    let n = 0;
    for (const el of document.querySelectorAll(HUD_OVERLAYS)) {
      if (n === rects.length) break;
      if (el.hidden || el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom <= cr.top || r.top >= cr.bottom || r.right <= cr.left || r.left >= cr.right) continue;
      // gl_FragCoord runs bottom-up from the canvas's lower-left corner
      rects[n++].set((r.left - cr.left - pad) * sx, (cr.bottom - r.bottom - pad) * sy, (r.right - cr.left + pad) * sx, (cr.bottom - r.top + pad) * sy);
    }
    for (; n < rects.length; n++) rects[n].set(0, 0, -1, -1);
    uniforms.uHudFeather.value = 18 * sy;
  };
  return material;
}

// The copper cards' plating (review 12/26/2026). metal-library.js gives every copper and gold one mirror finish: in this level's dark
// room the lanes came out as pink wire and the contacts as brass. Here the lanes are dull plate, a little uneven along
// their run, and the contacts clean bright gold.
function cardFinish(model) {
  const seen = new Set();
  model.traverse(o => { if (o.isMesh) seen.add(o.material); });
  for (const m of seen) {
    if (m.name === 'Card plated copper trace') { m.color.setRGB(.50, .335, .155); m.metalness = .7; m.roughness = .5; surfaceDetail(m, { pattern: 'grain', meters: .0045, amount: .22, roughness: .12 }); }
    else if (m.name === 'Gold contact pads') { m.color.setRGB(1, .70, .24); m.metalness = .62; m.roughness = .3; }
    else continue;
    m.userData.ownFinish = true; m.needsUpdate = true;
  }
}

function build(name, nativeBuilder, options) {
  const source = cached.get(name);
  if (!source) throw new Error(`Call preloadLinks() before building the Blender ${name} scene.`);
  const built = nativeBuilder({ ...options, authoredHardware: true }), model = cloneAsset(source);
  // The native builder remains the executable technical contract for teaching
  // flows, diagrams and hotspots. Every static hardware surface is replaced by
  // its Blender-authored equivalent; no procedural hardware is rendered twice.
  const dynamic = new Set(), diagrams = new Map(), staticMeshes = [];
  for (const key of ['flows', 'dataFlows', 'heatFlows']) for (const f of built[key] || []) f.group.traverse(o => dynamic.add(o));
  built.scene.traverse(o => {
    if (!o.isMesh || dynamic.has(o) || o.userData.printed) return;
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    if (!materials.some(m => !m.isMeshBasicMaterial && !m.isShaderMaterial)) return;
    for (const material of materials) if (material.map && !diagrams.has(material.map)) diagrams.set(material.map, material);
    staticMeshes.push(o);
  });
  const diagramMaterials = [...diagrams.values()], diagramTargets = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
      const slot = material.userData.ifxDiagramSlot;
      if (!Number.isInteger(slot)) continue;
      const source = diagramMaterials[slot];
      if (!source) throw new Error(`Missing ${name} diagram texture ${slot}`);
      material.map = source.map; material.color.copy(source.color);
      material.emissive.copy(source.emissive); material.needsUpdate = true;
      diagramTargets.push([material, source]);
    }
  });
  for (const mesh of staticMeshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
  if (name === 'coherent') {
    // centred on the 100.4 mm body (hardware audit 10/30/2026: it was 107.8 mm, 0.37 cm further toward the fiber end)
    built.camera.pos = [2.83, 16, 11];
    built.camera.target = [0.93, 1.6, -1];
    built.camera.compact = { pos: [3.13, 24.2, 15.8], target: [0.93, 1.6, -1] };
    // Phones: look down from the fiber-end corner so the 10.0 cm module runs
    // diagonally up the tall frame instead of across its narrow width.
    built.camera.portrait = { pos: [10.84, 14.79, 3.95], target: [0.95, 1.6, -1], fit: { aspect: 1, fov: 35, minScale: 1.2 } };
  }
  if (name === 'copper') {
    // The plugs at true length (12/26/2026) are half as long again as the three are wide. Seen from the host's right they lie
    // across the frame one behind the other, each with the empty floor off its nose for its name, and the cables sweep out of
    // the right edge. Tall and narrow screens look down them from the front.
    built.camera.pos = [22, 28.8, 9.2]; built.camera.target = [0, 1.3, -4.6];
    built.camera.compact = { pos: [21.6, 34.5, 10.1], target: [0, 1.3, -4.6] };
    built.camera.portrait = { pos: [1.2, 27.6, 15], target: [0, 1.3, -3.4], fit: { aspect: .92, fov: 35, minScale: 1 } };
    if (options.quality.mobile) built.camera.compact = { ...built.camera.portrait, fit: undefined };
    // The fit on the page: beside the title is empty floor here, so the plugs may stand up to the top; room is kept off their noses
    // for the captions (on a phone in rows under them, above the legend), and the boots and cables may run on past the fit.
    built.housingSafe = (width, height, safe) => width < 640
      ? { x0: -.93, x1: .93, y0: Math.min(-.2, -1 + 2 * (height > 420 ? 162 : 126) / height), y1: Math.max(.25, 1 - 2 * (height > 420 ? 112 : 62) / height) }
      : height < 320 ? { x0: -.35, x1: .6, y0: -.8, y1: .86 }
      : { x0: Math.min(-.3, -1 + 580 / width), x1: Math.max(.3, 1 - 380 / width), y0: Math.max(-.8, safe.y0, -1 + 190 / height), y1: Math.max(safe.y1, 1 - 2 * (width < 1000 ? 104 : 74) / height) };
    // the floor: no tile joints (the cables run on over several tiles, and two black joints crossed the picture), and right under the metal
    built.stageOptions = { joints: 0, gap: .006 };
  }
  model.scale.setScalar(100); // GLB metres -> scene centimetres.
  model.name = `Blender ${name} complete hardware`;
  finishKit(model);
  if (name === 'coherent') dressChips(model);
  // the module board and the paddle cards wear a painted board (board-atlas.js)
  // on their two faces; the cut edge is plain laminate, the strip along the coherent board's sides with it
  paintBoards(model, name, name === 'coherent' ? n => n === 'Physical 6' : n => n === 'Physical 0.006', name === 'copper' ? { ownUv: true, version: 'cards1226b' } : { edge: true });
  if (name === 'copper') { wovenJackets(model); cardFinish(model); }
  if (name === 'coherent') model.traverse(o => { if (o.material?.name === 'Physical 10') { o.material.color.setRGB(.14, .135, .07); o.material.roughness = .82; o.material.metalness = 0; } });
  model.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const transparent = materials.some(material => material.transparent || material.opacity < 1);
    object.castShadow = !!options.quality.shadows && !transparent;
    object.receiveShadow = !!options.quality.shadows && !transparent;
    materials.forEach(material => { if (material.transparent || material.opacity < 1) { material.depthWrite = false; material.side = 2; } });
  });
  built.scene.add(model);
  directLink({ built, model, kind: name, quality: options.quality, state: options.state });
  if (name === 'copper') {
    // A neutral rim from camera-right, low and slightly behind, so the die-cast
    // shell edges, lids and twinax foils catch a highlight in every layer.
    const rim = new THREE.DirectionalLight(0xe8ecf2, 1.1);
    rim.name = 'Copper rim'; rim.position.set(11, 6, -3); rim.target.position.set(0, 0.8, -0.5);
    built.scene.add(rim, rim.target);
  }
  built.inspection.scope = name === 'coherent'
    ? 'Discrete board-level design: the driver and TIA are each in their own electronic package, physically separate from the IQ modulator and receiver optical assemblies. No shared package or substrate joins electronics to optics here. This packaging choice, dimensions and RF routing are representative assumptions, not a teardown of a shipping 800ZR. The order along the board follows the OIF HB-CDM, micro-ICR and IC-TROSA agreements, which put each optical package’s RF interface at the end facing the DSP and its fibers at the opposite end: DSP, then driver and TIA, then the optics, with the laser toward the fiber end and off the RF path. Exact die placement varies. The OSFP shell is to scale, a Type 1 body of 100.4 mm, the OSFP MSA’s maximum, from the card end to the LC face, and so is the nano-ITLA case envelope; the remaining layout is representative. The label sits where OSFP MSA Fig. 3-4 recommends, a 15 × 20 mm field on top at the fiber end; its wording and stock are representative. The finned shell is the same shape the pluggable module draws, not authored separately; the pull tab is molded to that module’s outline and is white, the OSFP MSA color for 1550 nm modules up to 80 km, because the MSA table has no coherent row. The duplex LC receptacle, the laser’s case, feedthrough, flex and fiber ends are representative parts in the Unreal build’s detail, not a teardown. With it the model measures about 115 mm, within the 116 mm maximum length Cisco lists for its OSFP 800G modules with pull tab. Layers are separated for inspection; transfer across display gaps is schematic. The same tunable laser supplies the transmit carrier and receive local oscillator. Heat streams are sized by each part’s assumed watts on the site’s log heat scale (each 10× in power is 5× the motion); the modulator’s and photodiodes’ bias, well under half a watt, draws none.'
    : 'Three copper cable plugs, one end of each, drawn as the OSFP heads of the parts their cards quote: the DAC end is NVIDIA’s MCP4Y10 twin-port in its flat-top version, the ACC end its MCA4J80 linear active copper cable at a switch, finned, and the AEC end Credo’s 800G OSFP CLOS AEC, finned. The shells are to scale: the metal body 100.0 mm long and 22.58 mm wide, 13.0 mm tall finned and 9.5 mm flat (OSFP MSA; NVIDIA’s drawings), with the MSA’s open-top fin field, the forward stop 9.62 mm from the back (3.92 mm on the flat top, an OSFP-RHS), behind it only the guard and the sled, and the black pull the MSA gives copper cables. Behind it the black housing and the pull run on to 138.4 mm and the boot to 155 mm, as on NVIDIA’s drawings; the latch on each side, the window in it and the pull follow those drawings. The card edge carries the OSFP pin list on the pluggable module’s own contact layout, eight lanes each way, each lane’s pair on one face of the card; seen from the host end, transmit runs on the right half and receive on the left. Every plug is drawn leaving in one cable of sixteen pairs, as single-cable 800G OSFP copper cables are built: 9.7 mm across at 30 AWG for the DAC and ACC (Volex’s 16-pair cables), 6.8 mm at 32 AWG for the AEC (Credo’s). NVIDIA’s own twin-port MCP4Y10 and MCA4J80 split the sixteen into two 7.2 mm cables of eight pairs, one for each 400G port; that split is not drawn. The housing’s inside, the round boot and the walls that close each plug round its card just inside the mouth are representative. Chips, card routing, the termination and the cable’s internal layout are representative, not a teardown. Layers, pair shields and the upper halves of the housing are opened for inspection, and the cables run on behind the plugs, out of the picture. The cables, boots and crimp ferrules are whole; on the Data layer they are drawn see-through, like the pair shields, so the signals stay in view. Every signal path is electrical. The ACC redriver handles receive; the AEC retimer handles both directions. Heat motion shows transfer from the active chips to the case and surroundings across exploded gaps, sized by each chip’s assumed watts on the site’s log heat scale (each 10× in power is 5× the motion); the passive DAC draws none. Release hardware adds no signal connections.';
  built.inspection.scope += ' Lids lift straight above their bodies without lateral displacement. Their surfaces use an x-ray inspection treatment to keep internal paths visible; this is not transparent metal. In Heat, an open lid is an x-ray thermal target; a closed one is solid metal with a warm glow over its active chips.';
  const view = (label, hotspot) => ({ label, ...hotspot.view });
  built.inspection.views = name === 'coherent' ? {
    diagram: { label: 'Complete module', ...built.camera },
    laser: view('Tunable laser', built.dataHotspots.itla),
    driver: view('Driver IC', built.dataHotspots.driver),
    tia: view('TIA IC', built.dataHotspots.tia),
    transmit: view('Transmit optics', built.dataHotspots.cdm),
    receive: view('Coherent receiver', built.dataHotspots.icr),
    pluggable: view('Pull tab and label', built.dataHotspots.pluggable),
  } : {
    diagram: { label: 'Three plug ends', ...built.camera },
    dac: view('DAC · passive', built.dataHotspots.dac),
    acc: view('ACC · receive redriver', built.dataHotspots.acc),
    aec: view('AEC · retimer', built.dataHotspots.aec),
  };
  const covers = [], frontFaces = [], OUTLINE = .3;
  let outline = null;
  // Coherent: the lifted lid is solid metal, as it has been shown since its label recess joined it (its own mesh group kept it out of this
  // list); only the DSP's thermal pad under it takes the x-ray treatment.
  model.traverse(object => { if (object.isMesh && (object.name.includes('_cover_') && name !== 'coherent' || object.userData.sourceMesh === 'Coherent DSP thermal pad')) covers.push(object); });
  // Export merges by material, so lid edge metal can share a material with the
  // lower chassis. Keep thermal x-ray treatment local to lid meshes only.
  const lidCopies = new Map();
  const lidMaterial = material => {
    if (!lidCopies.has(material)) lidCopies.set(material, material.clone());
    return lidCopies.get(material);
  };
  for (const cover of covers) cover.material = Array.isArray(cover.material) ? cover.material.map(lidMaterial) : lidMaterial(cover.material);
  // Copper: the latch and the pull lift with the half, and in a part's own view they leave with it: solid, they hung in the
  // air over a half that was no longer there.
  const riders = [], riderMaterials = new Set(); let riderShade = true;
  if (name === 'copper') model.traverse(o => { if (o.isMesh && o.name.includes('_pull_')) { o.material = lidMaterial(o.material); riderMaterials.add(o.material); riders.push(o); } });
  // Copper: an edge-only outline keeps each lifted upper half reading as a metal part, not a pane of glass.
  // In close-ups the lids run behind the level title, the layer buttons and the help text, so the outline fades
  // out under those overlays instead of striking through their letters.
  if (name === 'copper') {
    outline = hudFadedLineMaterial({ color: 0xd3dde8, opacity: OUTLINE });
    for (const cover of covers) if (/lifted cover/i.test(cover.material.name)) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(cover.geometry, 29), outline);
      edges.name = 'Copper lifted cover outline'; edges.raycast = () => {}; edges.onBeforeRender = outline.userData.track; edges.renderOrder = 6; cover.add(edges);
    }
    // Only the face of a see-through half that is nearest the eye is drawn: a first pass writes the half's depth and no
    // colour. Drawn without it, every fin, wall and hidden edge of the half added its own sheet and its own line, and
    // the card underneath was seen through ten of them (close-up review 12/25/2026, L9.1). The routes and the prints are
    // drawn before it, and the routes' dimmed second drawing (closed-flows.js) after it, so while the plugs move the
    // routes pass from the one to the other as the half turns solid.
    const depthOnly = new THREE.MeshBasicMaterial({ name: 'Copper cover front face', colorWrite: false, transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    for (const cover of [...covers]) {
      cover.renderOrder = 5;
      const face = new THREE.Mesh(cover.geometry, depthOnly);
      face.name = 'Copper cover front face'; face.renderOrder = 4; face.raycast = () => {}; face.castShadow = face.receiveShadow = false;
      Object.assign(face.userData, { runtimeOverlay: true, flowAuditIgnore: 'depth only' });
      cover.add(face); frontFaces.push(face);
    }
  }
  // Printed marks (lid-labels.js). Copper: each lifted upper half carries its cable class on the lid, printed in the
  // same x-ray treatment as the lid it sits on. Coherent: a module label on the top housing's flat top skin.
  let coherentLabel = null;
  if (name === 'copper') {
    for (const [kind, x] of [['dac', -4.6], ['acc', 0], ['aec', 4.6]]) {
      const hit = surfaceHit(model, [x, 12, -6.88], [0, -1, 0], o => /^Latch spring steel$/.test(o.material?.name || ''));   // the latch's flat back, over the body's end
      if (!hit) continue;
      const print = printDecals(built.scene, { texture: textTexture([{ text: COPPER_LABELS[kind], size: .98, weight: 800 }], { px: 190, aspect: 2, ink: '#0f1318', plate: '#a9afb4', align: 'center', pad: .05 }),
        size: [1.45, .58], placements: [{ p: hit.point.toArray(), face: 'top' }], lift: .004, name: `Copper ${kind.toUpperCase()} lid print`,
        material: { roughness: .6, opacity: 1 } });
      // it holds its place in depth: the half under it is drawn after it, and hazed the print open and hid it while closing
      if (print) { print.renderOrder = .5; print.material.depthWrite = true; print.material.alphaTest = .5; }
    }
  }
  if (name === 'coherent') {
    // OSFP MSA rev 5.22 Fig. 3-4: the recommended label location is a 15 x 20 mm field on the top face at the fiber
    // end. The closed-top housing's flat top skin carries it in a shallow pocket (Blender), so the print lands on the
    // pocket floor. Light label stock with dark ink, so it reads against the x-ray lid; wording representative.
    const hit = surfaceHit(model, [3.55, 9, 0], [0, -1, 0], o => /lifted cover/i.test(o.material?.name || ''));   // the nose's label recess
    // The same plate, type sizes and three-line-plus-caption layout as the pluggable module's own lid label
    // (module-art-direction.js's drawLabel), so the two read as a matched pair (Reed, 10/02/2026).
    if (hit) coherentLabel = printDecals(built.scene, { texture: textTexture([{ text: 'OSFP', size: .17, weight: 600 }, { text: COHERENT_LABEL, size: .36, weight: 800 }, { text: 'C-BAND DWDM', size: .14, weight: 600 },
      { text: 'DESIGN STUDY · REPRESENTATIVE', size: .052, weight: 500, font: MONO }],
      { px: 96, aspect: .75, ink: '#1c2228', align: 'center', plate: '#e6e9ec', gap: .05 }),
      size: [1.5, 2.0], placements: [{ p: hit.point.toArray(), face: 'top' }], lift: .004, name: 'Coherent 800ZR lid label',
      material: { roughness: .8, opacity: .72 } });
  }
  const coverPositions = new Map(covers.map(cover => [cover, cover.position.clone()]));
  const coverMaterials = new Set(covers.flatMap(cover => Array.isArray(cover.material) ? cover.material : [cover.material]));
  // Copper: the lifted upper halves stay a faint x-ray sheet where they face the camera, so the card below reads
  // through them, but thicken toward their silhouettes like a real sheet of metal seen edge-on. In a grazing side
  // view that keeps each half present as a part instead of a ghost.
  // The housings' metal: one plated nickel for both halves of each (link-shell.js), lit by what stands round it.
  // The tent of light they mirror hangs over the middle of the housing (each plug has its own), closer along its short
  // axes, so that every wall and lid shows a run from dark to light from any side.
  const tent = name === 'coherent' ? { x: -.37, near: [.14, .5, .24] } : { pitch: 4.6, z: -2.3, near: [.26, .5, .11] }, SHUT_MIDDLE = .65;
  const shells = [], shell = (pattern, opts) => {
    const found = new Map();
    model.traverse(o => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (pattern.test(m.name)) (found.get(m) || found.set(m, []).get(m)).push(o);
    });
    for (const [material, meshes] of found) {
      const bounds = new THREE.Box3();
      for (const mesh of meshes) { if (!mesh.userData.housingKit) smoothCurves(mesh.geometry); bounds.expandByObject(mesh); }   // the housing kit's normals are drawn in Blender: worked out again they break at the bevels
      const y = (bounds.min.y + bounds.max.y) / 2;
      shells.push(Object.assign(platedShell(material, { tent: { ...tent, y }, ...opts }), { middle: y }));
    }
  };
  if (name === 'coherent') {
    shell(/^Die-cast lower case$/, { posts: true, detail: { pattern: 'grain', meters: .0006, amount: .01, roughness: .012 }, covers: [{ rect: [-.77, 0, 4.57, 1.01], y: 1.25 }, { rect: [-.37, 0, 5.02, 1.13], y: 3.55 }] });
    shell(/^Satin nickel lifted cover$|^Nose bezel nickel$/, { fins: { top: 4.42, depth: .38, along: 'x', centres: [0], half: .99, run: [-4.4, 1.1], fade: .3 } });   // half: to the side walls' inner faces, not the latch recess outside them
    // the laser's lid and the receptacle's bracket are flat and smooth: they threw a mirror image of the rim light at the camera
    shell(/^Nano ITLA seam-welded lid$/, { color: [.62, .62, .61], roughness: .36, glint: .12, env: 1.5 });
    shell(/^Machined edge highlights/, { color: [.66, .655, .64], roughness: .4, glint: .12 });
    // the housing kit's own parts (12/26/2026): the sheet collar round the case behind the nose, the one-piece frame round the DSP, flush screws
    shell(/^Collar sheet steel$/, { color: [.40, .395, .38], roughness: .36, detail: { meters: .01 } });
    shell(/^Housing recess metal$/, { color: [.32, .32, .315], roughness: .55, glint: .12, env: .75 });   // the back of the latch recess: the case's metal, in shade
    shell(/^Metallized package seal$/, { color: [.6, .6, .59], roughness: .42, glint: .12 });
    shell(/^Housing screw steel$/, { color: [.5, .5, .49], roughness: .36, glint: .12, detail: { meters: .007 } });
    shell(/^LC carrier steel$/, { color: [.6, .6, .59], roughness: .5, glint: .12 });
    shell(/^ITLA case kovar$/, { color: [.44, .43, .41], roughness: .4, glint: .2, env: 1.5, detail: { pattern: 'grain', meters: .0012, amount: .02, roughness: .04 } });
    shell(/^Turned stainless steel$|^Coherent screw steel$/, { color: [.6, .6, .59], roughness: .45, glint: .25, detail: { meters: .007 } });
  } else {
    const cards = [-4.6, 0, 4.6];
    shell(/^Satin die-cast zinc$/, { posts: true, covers: cards.map(x => ({ rect: [x, -.4, 1, 3], y: .85 })) });
    // the two active plugs' lids are finned; the DAC's is a plain plate
    shell(/^Satin nickel lifted cover/, { fins: { top: 2.75, depth: .385, along: 'z', centres: [0, 4.6], half: .985, run: [-5.62, 1.4] },
      extra: `float ifxGraze = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        diffuseColor.a = mix(diffuseColor.a, min(max(0.75, diffuseColor.a), diffuseColor.a * 5.0), ifxGraze * ifxGraze);   // a solid (closed) half stays solid` });
    // the latch: sheet steel, a shade darker than the plated case it slides on, as NVIDIA's drawings show it
    shell(/^Latch spring steel$/, { color: [.42, .415, .405], roughness: .4, detail: { meters: .009, amount: .02, roughness: .05 } });
  }
  // Heat: the shut lid is warm over the chips that heat it (the open view's lifted lid is as it was)
  const warmth = built.lidHeat ? warmLid(shells[1].material, built.lidHeat) : () => {};
  // the cables' foil and braid and the bar that grounds them, from the ACC's own view (close-up review 12/25/2026)
  if (name === 'copper') {
    const bright = new Set();
    model.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (/^Plug (ground (bar|land)|twinax tape|cable (wrap|braid)|drain wire|crimp ferrule|solder)$/i.test(m.name)) bright.add(m); });
    for (const m of bright) rolledGlint(m, /ferrule|braid|wrap/.test(m.name) ? { knee: .2, span: .3, reach: .8 } : {});   // the round collar faced the lamp behind the plugs and bloomed white
    // the black parts (housing, pull, boot, jackets) are matt: the lamp behind the plugs drew a pale blue sheet over each
    const matt = new Set();
    model.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (/^Molded black (backshell|pull tab)|^Plug (strain boot|cable jacket|gasket rubber)/.test(m.name)) matt.add(m); });
    for (const m of matt) {
      // the housing and the boot a little lighter than the pull, with a soft light along their edges: at the pull's black they had no shape
      const shape = /backshell|strain boot/.test(m.name);
      m.envMapIntensity = shape ? .9 : .55; rolledGlint(m, shape ? { knee: .03, span: .09, reach: .3 } : { knee: .015, span: .05, reach: .25 });
    }
  }
  built.look.shells = { materials: shells.map(s => s.material), env: 'plated', intensity: options.quality.mobile ? .75 : .9 };
  // Copper: the twinax shield, insulation and drain are solid in Power and Heat. In Data they take the same x-ray
  // inspection treatment as the lids, so the pulses stay visible running between the two conductors of each pair.
  // The parts kit's whole cables (12/10/2026: wrap, braid, jacket, boot, crimp ferrule) take it too: the pairs run inside them.
  const sheath = new Set();
  if (name === 'copper') model.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (/Twinax dielectric|Twinax foil shield|Tinned drain wire|Plug twinax (insulation|tape)|Plug drain wire|Plug cable (jacket|braid|wrap|filler)|Plug strain boot|Plug crimp ferrule/i.test(m.name)) sheath.add(m); });
  built.housingBounds = hardwareBounds(model); built.captionHardware = model;
  if (name === 'copper') {                                         // the bodies and their housings; pulls, boots and cables run on behind them (housingSafe above leaves them room)
    built.housingBounds.makeEmpty();
    for (const o of model.children) if (o.isMesh && /_(base|cover|card)_/.test(o.name)) built.housingBounds.union(new THREE.Box3().setFromObject(o));
    for (const o of model.children) if (/_cable_plug-(cable-jacket.*|strain-boot)$/.test(o.name)) o.renderOrder = /boot$/.test(o.name) ? 3.5 : 3;   // over the light that runs inside them, so it glows through the jacket; the boot over the jacket it grips
  }
  Object.defineProperties(built.inspection, {
    covers: { value: true },
    coversForced: { value: true },
    coversAlwaysVisible: { value: true },
    hasCovers: { value: covers.length > 0 },
  });
  // Keep a readable enclosure outline without layering a bright sheet over
  // the electronics. This is an inspection treatment, not clear metal.
  // Copper's lifted halves read as frosted shells (.15), not clear glass, so the boards under them stay the subject.
  const baseOpacity = material => options.state.mode === 'heat' ? .18 : /edge highlights/i.test(material.name) ? .32 : name === 'copper' ? .15 : .07;
  let coverFade = 1, coverOpacity = baseOpacity;
  if (name === 'copper') {
    // A part's own view stands just over the plug, with the lifted half between the eye and the chip: there the half fades
    // to a trace of itself, sheet and outline, as the Unreal build's does. From the overview it is the same part as before.
    const coverBox = new THREE.Box3();
    for (const cover of covers) coverBox.expandByObject(cover);
    const near = camera => THREE.MathUtils.smoothstep(coverBox.distanceToPoint(camera.position), 4, 10);
    coverOpacity = material => baseOpacity(material) * (.1 + .9 * coverFade);
    for (const rider of riders) rider.onBeforeRender = (renderer, scene, camera, geometry, material) => {
      if (!material.transparent || !riderMaterials.has(material)) return;
      const open = 1 - shutNow(); material.opacity = 1 + (near(camera) - 1) * open * open; riderShade = material.depthWrite = material.opacity > .5;
    };
    for (const cover of covers) {
      cover.onBeforeRender = (renderer, scene, camera, geometry, material) => { if (coverMaterials.has(material) && material.transparent) { coverFade = near(camera); material.opacity = coverOpacity(material); } };
      for (const edges of cover.children) if (edges.isLineSegments) edges.onBeforeRender = (renderer, scene, camera) => { outline.userData.track(renderer); outline.opacity = OUTLINE * (.12 + .88 * near(camera)); };
    }
  }
  if (name === 'coherent' && covers.length) {
    // Coherent part close-ups sit just beside or under the raised finned lid,
    // where its bright fin edges would crowd the view and the page title. Fade
    // the x-ray lid as the camera nears it; in Heat it stays a visible target.
    const coverBox = new THREE.Box3();
    for (const cover of covers) coverBox.expandByObject(cover);
    coverOpacity = material => baseOpacity(material) * (options.state.mode === 'heat' ? .5 + .5 * coverFade : .1 + .9 * coverFade);
    const fade = (renderer, scene, camera, geometry, material) => {
      if (!coverMaterials.has(material)) return;
      coverFade = THREE.MathUtils.smoothstep(coverBox.distanceToPoint(camera.position), 4, 10);
      material.opacity = coverOpacity(material);
    };
    for (const cover of covers) cover.onBeforeRender = fade;
    // The lid label fades with the lid in part close-ups, so it never sits over the part being inspected.
    if (coherentLabel) coherentLabel.onBeforeRender = (renderer, scene, camera) => {
      const near = THREE.MathUtils.smoothstep(coverBox.distanceToPoint(camera.position), 4, 10);
      coherentLabel.material.opacity = .72 * (options.state.mode === 'heat' ? .6 + .4 * near : .12 + .88 * near);
    };
  }
  // The closed view (coherent 12/03/2026, after the Unreal build, where Reed chose on 11/05/2026 that the modules open
  // closed and open when a part is picked; the copper plugs 12/12/2026, Reed: "we should have a way to close and open
  // the packages of the copper cable modules"). The models draw the hardware apart.
  //   coherent  the top housing with its pull tab lifted over the case, the DSP's gap pad under it, the board floating
  //             between. Closing seats the board on the case's ledges (11.9 mm down) and the housing with its pad onto
  //             the case walls (31.7 mm down): measured in this model by the Unreal build's ue_if_close.py, and the
  //             closed module is then 13.1 mm tall (OSFP: 13.0). The layers are told apart as there: the pad by name,
  //             the housing and tab by standing 30 mm up, the case by ending under 10 mm, the board the rest.
  //   copper    each plug's upper half, with the housing's upper half, the latch and the pull, is lifted 14.5 mm over the
  //             lower, and the card with its pairs and the whole cable 5.1 mm (side-geometry.js COPPER_CLOSE). The kit
  //             (tools/blender/copper-cable-kit.py) is drawn shut and exported in this pose, so closing puts back what the
  //             drawings give: 13.0 mm tall finned and 9.5 flat, the card's middle 3.9 mm above the plug's bottom (OSFP
  //             MSA Fig. 3-8), the housing closed round the cable about its own axis. Each metal half carries a wall
  //             across the mouth just ahead of the forward stop, so the shut plug is closed round its card (representative).
  // Closed, the upper housing is solid metal (its x-ray treatment belongs to the open view) and the pins wait. The
  // routes show closed as well as open (12/12/2026; until then they waited): each point drops with the layer at its
  // height, and what the housing hides shows through it dimmed (closed-flows.js).
  let presentation = null, presentationStep = () => false, rideRoutes = () => {}, seeThrough = null, powerThrough = null, powerDrop = null, overHalf = null, shutNow = () => 0, hideTop = false;
  {
    const CLOSE = name === 'coherent' ? { cover: -3.17, pad: -3.17, board: -1.19 } : COPPER_CLOSE, moving = [], box = new THREE.Box3();
    // copper: the kit's layers are in its meshes' names: the upper half with what rides on it; the card, its chips and the cable
    const onTop = /_(cover|pull)_/, onCard = /_(card|acc_chip|aec_chip|cable)_/;
    model.updateMatrixWorld(true);
    let chipTop = -Infinity;                                       // copper: the tallest part on the cards
    for (const node of model.children) {
      box.setFromObject(node); if (box.isEmpty()) continue;
      if (/_chip_/.test(node.name)) chipTop = Math.max(chipTop, box.max.y);
      const kind = name === 'copper' ? (onTop.test(node.name) ? 'cover' : onCard.test(node.name) ? 'board' : null)
        : /cover_gap/.test(node.name) || node.userData.sourceMesh === 'Coherent DSP thermal pad' ? 'pad' : box.min.y >= 3 ? 'cover' : box.max.y <= 1 ? null : 'board';
      if (kind) moving.push({ node, kind, rest: coverPositions.get(node) || node.position, y: node.position.y });
    }
    const flowsOf = ['flows', 'dataFlows', 'heatFlows'].flatMap(key => built[key] || []);
    // coherent: the lit fiber ends in the connector are the native scene's; they go down with it (left behind, they stood out of the shut lid)
    const lit = []; if (name === 'coherent') built.scene.traverse(o => { if (o.isMesh && !dynamic.has(o) && !o.userData.printed && o.material.isMeshBasicMaterial && !o.material.map) lit.push({ o, y: o.position.y }); });
    const span = kind => moving.filter(m => m.kind === kind).reduce((b, m) => b.union(box.setFromObject(m.node)), new THREE.Box3());
    if (name === 'coherent') {
      // the board's parts reach from its underside to `hi`; under them the gap to the case's ledges closes, over them the gap to the housing
      const board = span('board'), lid = span('cover'), hi = Math.min(board.max.y, lid.min.y - .2);
      powerDrop = dropCurve([[board.min.y + CLOSE.board, 0], [board.min.y, -CLOSE.board], [hi, -CLOSE.board], [lid.min.y, -CLOSE.cover]]);
    } else {
      // what runs on the card comes down with it, and over the chips the gap to the upper half's ceiling (1 mm above
      // its rim) closes; behind the card everything is pairs and cable, which come down with it at any height.
      const rim = box.setFromObject(moving.find(m => /_cover_lid$/.test(m.node.name)).node).min.y, byHeight = dropCurve([[chipTop, -CLOSE.board], [rim + .095, -CLOSE.cover]]);
      overHalf = { keys: ['heatFlows'], plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -rim), order: 6.5, rim };
      powerDrop = (y, v) => THREE.MathUtils.lerp(-CLOSE.board, byHeight(y), THREE.MathUtils.smoothstep(v.z, -3.4, -2.6));
    }
    rideRoutes = rideFlows(flowsOf, powerDrop);
    // captions about the opened layers show with the open view only
    const openNotes = new THREE.Group(); openNotes.name = 'Open-view notes'; built.scene.add(openNotes);
    { const notes = []; built.scene.traverse(o => { if (/pulled apart|opened for illustration/.test(o.userData.caption?.text || '')) notes.push(o); }); for (const o of notes) openNotes.add(o); }
    // prints on the lifted housing come down with it; the edge outline belongs to the x-ray view
    const prints = [], outlines = [];
    built.scene.traverse(o => { if (/lid (label|print)$/.test(o.name)) prints.push({ o, y: o.position.y }); if (o.name === 'Copper lifted cover outline') outlines.push(o); });
    // What glows on the board (the power draw halos of power-glow.js, the copper cards' lit supply line and warm chip tops)
    // hangs on it: it stayed where the open board had been, on top of the closed housing (L8.1, 12/25/2026).
    const boardLights = built.boardLights || new THREE.Group(), glowK = built.boardLightK || { value: 1 };
    boardLights.name = 'Lights on the board'; if (!boardLights.parent) built.scene.add(boardLights);
    built.powerDrawParent = boardLights; built.powerDrawWhen = () => glowK.value > 0;
    let amount = 1, target = 1, from = 1, time = 1;
    const apply = () => {
      const shut = 1 - amount, obscured = hideTop ? 0 : shut;
      for (const m of moving) {
        m.rest.y = m.y + CLOSE[m.kind] * shut / 100;       // the model is in metres under a x100 node
        if (m.kind === 'cover' || m.kind === 'pad') m.node.visible = !hideTop;
      }
      for (const m of moving) if (m.rest !== m.node.position) m.node.position.y = m.rest.y;
      for (const p of prints) { p.o.position.y = p.y + CLOSE.cover * shut; p.o.visible = !hideTop; if (name === 'copper') p.o.renderOrder = shut > 0 ? 7 : .5; }   // over the routes seen through the lid, but behind what rises in front of it open
      for (const o of outlines) o.visible = !hideTop && amount > .5;
      openNotes.visible = amount === 1 && target === 1;
      // the card's lights go down with it and are out before the housing shuts over them
      boardLights.position.y = CLOSE.board * shut; glowK.value = hideTop ? 1 : THREE.MathUtils.smoothstep(amount, .45, 1); boardLights.visible = glowK.value > 0;
      built.powerGlow?.setNear(glowK.value);
      if (name === 'coherent') { shells[0].setCoverY(0, 1.25 + CLOSE.board * shut); shells[0].setCoverY(1, 3.55 + CLOSE.cover * shut); shells[1].setFinTop(4.42 + CLOSE.cover * shut); }
      else { for (let i = 0; i < 3; i++) shells[0].setCoverY(i, .85 + CLOSE.board * shut); shells[1].setFinTop(2.75 + CLOSE.cover * shut); }
      for (const s of shells) s.setTentY(THREE.MathUtils.lerp(s.middle, SHUT_MIDDLE, shut));
      if (overHalf) overHalf.plane.constant = -(overHalf.rim + CLOSE.cover * shut);
      for (const l of lit) l.o.position.y = l.y + CLOSE.board * shut;
      rideRoutes(shut); seeThrough?.(obscured); powerThrough?.(obscured);
    };
    shutNow = () => 1 - amount;
    const xray = coverOpacity;
    coverOpacity = material => amount >= 1 ? xray(material) : 1 + (xray(material) - 1) * amount * amount;
    presentation = {
      startClosed: true, toggle: true, compactPins: true, label: name === 'copper' ? 'plugs' : 'module',
      canHideTop: true, topLabel: name === 'copper' ? 'lids' : 'cover',
      get topHidden() { return hideTop; },
      setHideTop(on) { hideTop = !!on; apply(); },
      get explode() { return target; }, get amount() { return amount; },
      get hidePins() { return amount !== 1 || target !== 1; },
      setExplode(value, { immediate = false } = {}) {
        if (!Number.isFinite(value)) return;
        target = Math.max(0, Math.min(1, value)); from = amount; time = 0;
        if (immediate) { amount = target; time = 1; }
        apply();
      },
      assembledCamera: name === 'copper' ? { pos: built.camera.pos, target: built.camera.target }
        : { pos: options.quality.mobile ? [4.5, 10, 16] : [6.4, 7.5, 11.5], target: [0.93, 0.6, 0] },
    };
    presentationStep = dt => {
      if (amount === target) return false;
      time = Math.min(1, time + Math.max(0, dt || 1 / 60) / 1.2);
      const ease = time * time * (3 - 2 * time);
      amount = time === 1 ? target : from + (target - from) * ease;
      apply();
      return true;
    };
    built.presentation = presentation;
  }
  let coversDirty = false; const solidCast = !!options.quality.shadows;
  built.inspection.setCovers = () => {
    const visible = !hideTop;
    for (const cover of covers) { coversDirty ||= cover.visible !== visible; cover.visible = visible; }
  };
  built.inspection.setView = () => built.inspection.setCovers();
  const update = built.update;
  built.update = (t, dt) => {
    const stepped = presentationStep(dt), changed = update(t, dt) || stepped, visible = !hideTop;   // the step first and always: Power and Heat change every frame, and the plugs never moved there
    seeThrough?.sync(); powerThrough?.sync();
    warmth(options.state.mode === 'heat' ? THREE.MathUtils.smoothstep(shutNow(), .5, 1) : 0);
    for (const [target, source] of diagramTargets) target.emissiveIntensity = source.emissiveIntensity;
    let moved = coversDirty; coversDirty = false;
    for (const cover of covers) {
      moved ||= cover.visible !== visible; cover.visible = visible;
      cover.castShadow = solidCast && !hideTop && shutNow() === 1;
      const rest = coverPositions.get(cover);
      moved ||= !cover.position.equals(rest);
      cover.position.copy(rest);
    }
    const xray = options.state.mode === 'data';
    for (const material of sheath) {
      const opacity = xray ? (/foil|tape|wrap|braid/i.test(material.name) ? .16 : /cable jacket/i.test(material.name) ? .76 : /strain boot/i.test(material.name) ? .9 : .3) : 1;   // jacket and boot keep their own color, the light a soft glow in them
      if (material.opacity !== opacity) { material.transparent = xray; material.opacity = opacity; material.depthWrite = !xray || /strain boot/i.test(material.name); material.needsUpdate = true; moved = true; }
    }
    // Fully closed, the housing is plain solid metal that hides what is inside it (the see-through pass then shows the
    // routes dimmed); open or moving, it is the x-ray sheet.
    const solid = shutNow() === 1;
    for (const face of frontFaces) face.visible = !hideTop && !solid;
    for (const material of coverMaterials) {
      if (material.transparent === solid) { material.transparent = !solid; material.needsUpdate = true; moved = true; }
      material.opacity = solid ? 1 : coverOpacity(material);
      material.depthWrite = solid;
    }
    for (const material of riderMaterials) {
      if (material.transparent === solid) { material.transparent = !solid; material.needsUpdate = true; moved = true; }
      if (solid) { material.opacity = 1; riderShade = material.depthWrite = true; }
    }
    for (const rider of riders) { const casts = riderShade && !!options.quality.shadows; if (rider.castShadow !== casts) { rider.castShadow = casts; moved = true; } }
    return moved || changed;
  };
  built.update(0, 0);
  // a pulse on the supply trace is short enough to turn with it at the bends
  if (name === 'copper') for (const f of built.flows) f.setFilm({ ...filmFor(9), stretch: 3 });
  attachFlowRibbons(built, { width: name === 'copper' ? 1.6 : 2.2, glow: name === 'copper' ? 3.5 : 5.0, brightness: 2.8, mobile: options.quality.mobile,
    film: filmFor(name === 'copper' ? 9 : 8) });
  // the dim tube along each lane's route ends where the lane fades into its cable
  if (name === 'copper') for (const f of built.dataFlows) if (f.trail?.geometry.index) {
    const n = f.trail.geometry.index.count, ring = f.trail.geometry.parameters.radialSegments * 6, part = Math.ceil(n / ring * Math.min(1, f.onCard / f.len)) * ring, fromHost = f.path.getPoint(0).z > 0;
    f.trail.geometry.setDrawRange(fromHost ? 0 : n - part, part);
  }
  if (name === 'copper') {
    // each plug as a block, for its captions to keep off: as tall as it stands now
    const top = () => THREE.MathUtils.lerp(1.3, 2.78, presentation.amount), block = [-1.15, 1.15].flatMap(x => [2.75, -12.9].flatMap(z => [0, 1].map(y => [x, y, z])));
    const blocks = [['dac', -4.6], ['acc', 0], ['aec', 4.6]].map(([id, x]) => ({ id, points: block.map(([dx, , z]) => new THREE.Vector3(x + dx, 0, z)) }));
    built.captionsKeepOff = () => { for (const b of blocks) b.points.forEach((p, i) => { p.y = block[i][1] * top(); }); return blocks; };
  }
  if (presentation) {
    seeThrough = xrayFlows(built, { skip: ['flows'], order: name === 'copper' ? 6.5 : null, over: overHalf, layers: name === 'copper' ? { dataFlows: .7 } : {} }); seeThrough(1 - presentation.amount);
    // the power inside a shut housing: one line a run, in the supply's own color, held under white so that it reads as light on
    // the metal and not as a scratch in it
    const THROUGH = name === 'coherent'
      ? { light: { v33: .6, core: .4 }, width: .15, least: 4, through: { top: 1.25, rect: [-5.9, -1.08, 1.4, 1.08], wall: 1.13 } }
      : { light: { v33: .55 }, width: .11, least: 4, order: 6.5, through: { top: 1.32, rect: [-1.05, -5.6, 1.05, Infinity], pitch: 4.6 } };
    const light = role => role ? new THREE.Color(VOLT[role].css).multiplyScalar(THROUGH.light[role]).toArray() : [0, 0, 0];
    powerThrough = lineThrough(built, built.powerRuns.map(run => ({ points: run.points, color: [run.role].flat().length > 1 ? run.role.map(light) : light(run.role) })), { drop: powerDrop, ...THROUGH });
    powerThrough(1 - presentation.amount);
  }
  built.scene.userData.authoredMechanicalHardware = { asset: `${name}-hardware.glb`, representative: true, units: 'cm', nativeSignalsRetained: true,
    staticGeometry: 'Complete Blender-authored hardware', runtimeExceptions: ['animated flows', 'caption sprites', 'hotspots', 'diagram textures', 'lighting'], replacedNativeMeshes: staticMeshes.length };
  return built;
}

export const coherentBuilder = { build: options => build('coherent', buildCoherent, options) };
export const copperBuilder = { build: options => build('copper', buildCopper, options) };
