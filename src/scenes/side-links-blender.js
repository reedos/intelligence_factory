// Complete Blender hardware, with native flow and interaction contracts retained.
import { gltfLoader } from './gltf-loader.js';
import { build as buildCoherent } from './side-coherent.js';
import { build as buildCopper } from './side-copper.js';
import { directLink } from './link-art-direction.js';
import { attachFlowRibbons } from '../flow-ribbons.js';
import { finishKit } from './kit-finish.js';
import { paintBoards } from './board-atlas.js';
import { hardwareBounds } from '../app/housing-frame.js';
import { THREE } from './side-kit.js';
import { printDecals, textTexture, surfaceHit, MONO } from './print-kit.js';
import { COHERENT_LABEL, COPPER_LABELS } from './lid-labels.js';

const cached = new Map();
let pending;
export function preloadLinks() {
  if (cached.size === 2) return Promise.resolve();
  if (!pending) pending = Promise.all(['coherent', 'copper'].map(async name => {
    const gltf = await gltfLoader().loadAsync(`${import.meta.env?.BASE_URL || '/'}models/${name}-hardware.glb?v=${'kit1210'}`);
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
    // The three raised covers span more width than the exposed boards. Preserve
    // their outer edges through the compact and tall-phone aspect ranges.
    built.camera.compact = { pos: [0, 16, 19.5], target: [0, .9, 0] };
    built.camera.portrait = { pos: [0, 19, 12.5], target: [0, .9, -1.2], fit: { aspect: 1, fov: 35, minScale: 1.2 } };
  }
  model.scale.setScalar(100); // GLB metres -> scene centimetres.
  model.name = `Blender ${name} complete hardware`;
  finishKit(model);
  // the module board and the paddle cards wear a painted board (board-atlas.js)
  paintBoards(model, name, name === 'coherent' ? n => /^Physical (6|10)$/.test(n) : n => n === 'Physical 0.006');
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
    : 'Three copper cable plugs, one end of each, drawn as the OSFP heads of the parts their cards quote: the DAC end is NVIDIA’s MCP4Y10 twin-port in its flat-top version, the ACC end its MCA4J80 linear active copper cable at a switch, finned, and the AEC end Credo’s 800G OSFP CLOS AEC, finned. Across and up the shells are to scale: 22.58 mm wide, 13.0 mm tall finned and 9.5 mm flat (OSFP MSA; NVIDIA’s drawings), with the MSA’s open-top fin field, the forward stop 9.62 mm from the back (3.92 mm on the flat top, an OSFP-RHS), behind it only the guard and the sled, and the black pull the MSA gives copper cables. Along, the 100 mm metal body is drawn 60 mm and the backshell shortened. The card edge carries the OSFP pin list on the pluggable module’s own contact layout, eight lanes each way, each lane’s pair on one face of the card; seen from the host end, transmit runs on the right half and receive on the left. A twin-port head carries two 400G ports, lanes 1 to 4 and 5 to 8, each in its own cable of eight pairs, so port 1’s transmit pairs cross over the other port’s on the way to their cable; the AEC’s one 800G port uses one cable of sixteen pairs. Chips, card routing, the termination and the cable’s internal layout are representative, not a teardown. Layers, pair shields and the upper halves of the backshell are opened for inspection, and the cables are cut short behind the boots to show a representative cross-section. The cables, boots and crimp ferrules are whole; on the Data layer they are drawn see-through, like the pair shields, so the signals stay in view. Every signal path is electrical. The ACC redriver handles receive; the AEC retimer handles both directions. Heat motion shows transfer from the active chips to the case and surroundings across exploded gaps, sized by each chip’s assumed watts on the site’s log heat scale (each 10× in power is 5× the motion); the passive DAC draws none. Release hardware adds no signal connections.';
  built.inspection.scope += ' Lids lift straight above their bodies without lateral displacement. Their surfaces use an x-ray inspection treatment to keep internal paths visible; this is not transparent metal. In Heat, each lid is an x-ray thermal target.';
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
  const covers = [];
  model.traverse(object => { if (object.isMesh && (object.name.includes('_cover_') || object.userData.sourceMesh === 'Coherent DSP thermal pad')) covers.push(object); });
  // Export merges by material, so lid edge metal can share a material with the
  // lower chassis. Keep thermal x-ray treatment local to lid meshes only.
  const lidCopies = new Map();
  const lidMaterial = material => {
    if (!lidCopies.has(material)) lidCopies.set(material, material.clone());
    return lidCopies.get(material);
  };
  for (const cover of covers) cover.material = Array.isArray(cover.material) ? cover.material.map(lidMaterial) : lidMaterial(cover.material);
  // Copper: an edge-only outline keeps each lifted upper half reading as a metal part, not a pane of glass.
  // In close-ups the lids run behind the level title, the layer buttons and the help text, so the outline fades
  // out under those overlays instead of striking through their letters.
  if (name === 'copper') {
    const outline = hudFadedLineMaterial({ color: 0xd3dde8, opacity: .5 });
    for (const cover of covers) if (/lifted cover/i.test(cover.material.name)) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(cover.geometry, 29), outline);
      edges.name = 'Copper lifted cover outline'; edges.raycast = () => {}; edges.onBeforeRender = outline.userData.track; cover.add(edges);
    }
  }
  // Printed marks (lid-labels.js). Copper: each lifted upper half carries its cable class on the lid, printed in the
  // same x-ray treatment as the lid it sits on. Coherent: a module label on the top housing's flat top skin.
  let coherentLabel = null;
  if (name === 'copper') {
    for (const [kind, x] of [['dac', -4.6], ['acc', 0], ['aec', 4.6]]) {
      const hit = surfaceHit(model, [x, 12, -2.95], [0, -1, 0], o => /lifted cover/i.test(o.material?.name || ''));   // the cover's flat front
      if (!hit) continue;
      printDecals(built.scene, { texture: textTexture([{ text: COPPER_LABELS[kind], size: .78, weight: 600 }], { px: 128, aspect: 2.5, ink: '#1c2228', plate: '#e6e9ec', align: 'center' }),
        size: [1.15, .46], placements: [{ p: hit.point.toArray(), face: 'top' }], lift: .004, name: `Copper ${kind.toUpperCase()} lid print`,
        material: { roughness: .6, opacity: 1 } });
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
  if (name === 'copper') for (const material of coverMaterials) if (/lifted cover/i.test(material.name)) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
        `float ifxGraze = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        diffuseColor.a = mix(diffuseColor.a, min(0.75, diffuseColor.a * 9.0), ifxGraze * ifxGraze);
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'copper-lifted-cover-graze';
  }
  // Copper: the twinax shield, insulation and drain are solid in Power and Heat. In Data they take the same x-ray
  // inspection treatment as the lids, so the pulses stay visible running between the two conductors of each pair.
  // The parts kit's whole cables (12/10/2026: wrap, braid, jacket, boot, crimp ferrule) take it too: the pairs run inside them.
  const sheath = new Set();
  if (name === 'copper') model.traverse(o => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (/Twinax dielectric|Twinax foil shield|Tinned drain wire|Plug twinax (insulation|tape)|Plug drain wire|Plug cable (jacket|braid|wrap|filler)|Plug strain boot|Plug crimp ferrule/i.test(m.name)) sheath.add(m); });
  built.housingBounds = hardwareBounds(model);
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
  // The closed view (coherent; 12/03/2026, after the Unreal build, where Reed chose on 11/05/2026 that the modules open
  // closed and open when a part is picked). The model draws the module apart: the top housing with its pull tab lifted
  // over the case, the DSP's gap pad under it, the board floating between. Closing seats the board on the case's ledges
  // (11.9 mm down) and the housing with its pad onto the case walls (31.7 mm down): measured in this model by the Unreal
  // build's ue_if_close.py, and the closed module is then 13.1 mm tall (OSFP: 13.0). The layers are told apart as
  // there: the pad by name, the housing and tab by standing 30 mm up, the case by ending under 7 mm, the board the rest.
  // Closed, the housing is solid metal (its x-ray treatment belongs to the open view), and the flows and pins wait.
  let presentation = null, presentationStep = () => false;
  if (name === 'coherent') {
    const CLOSE = { cover: -3.17, pad: -3.17, board: -1.19 }, moving = [], box = new THREE.Box3();
    model.updateMatrixWorld(true);
    for (const node of model.children) {
      box.setFromObject(node); if (box.isEmpty()) continue;
      const kind = /cover_gap/.test(node.name) || node.userData.sourceMesh === 'Coherent DSP thermal pad' ? 'pad' : box.min.y >= 3 ? 'cover' : box.max.y <= .7 ? null : 'board';
      if (kind) moving.push({ node, kind, rest: coverPositions.get(node) || node.position, y: node.position.y });
    }
    const flowHolder = new THREE.Group(); flowHolder.name = 'Coherent flows (shown open)'; built.scene.add(flowHolder);
    for (const key of ['flows', 'dataFlows', 'heatFlows']) for (const f of built[key] || []) flowHolder.add(f.group);
    // the caption that says the layers are pulled apart shows with the open view only
    { const notes = []; built.scene.traverse(o => { if (/pulled apart/.test(o.userData.caption?.text || '')) notes.push(o); }); for (const o of notes) flowHolder.add(o); }
    const labelY = coherentLabel ? coherentLabel.position.y : 0;
    let amount = 1, target = 1, from = 1, time = 1;
    const apply = () => {
      const shut = 1 - amount;
      for (const m of moving) m.rest.y = m.y + CLOSE[m.kind] * shut / 100;       // the model is in metres under a x100 node
      for (const m of moving) if (m.rest !== m.node.position) m.node.position.y = m.rest.y;
      if (coherentLabel) coherentLabel.position.y = labelY + CLOSE.cover * shut;
      flowHolder.visible = amount === 1 && target === 1;
    };
    const xray = coverOpacity;
    coverOpacity = material => amount >= 1 ? xray(material) : 1 + (xray(material) - 1) * amount * amount;
    presentation = {
      startClosed: true, toggle: true, compactPins: true,
      get explode() { return target; }, get amount() { return amount; },
      get hidePins() { return amount !== 1 || target !== 1; },
      setExplode(value, { immediate = false } = {}) {
        if (!Number.isFinite(value)) return;
        target = Math.max(0, Math.min(1, value)); from = amount; time = 0;
        if (immediate) { amount = target; time = 1; }
        apply();
      },
      assembledCamera: { pos: options.quality.mobile ? [4.5, 10, 16] : [6.4, 7.5, 11.5], target: [0.93, 0.6, 0] },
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
  let coversDirty = false;
  built.inspection.setCovers = () => {
    const visible = true;
    for (const cover of covers) { coversDirty ||= cover.visible !== visible; cover.visible = visible; }
  };
  built.inspection.setView = () => built.inspection.setCovers();
  const update = built.update;
  built.update = (t, dt) => {
    const changed = update(t, dt) || presentationStep(dt), visible = true;
    for (const [target, source] of diagramTargets) target.emissiveIntensity = source.emissiveIntensity;
    let moved = coversDirty; coversDirty = false;
    for (const cover of covers) {
      moved ||= cover.visible !== visible; cover.visible = visible;
      cover.castShadow = false;
      const rest = coverPositions.get(cover);
      moved ||= !cover.position.equals(rest);
      cover.position.copy(rest);
    }
    const xray = options.state.mode === 'data';
    for (const material of sheath) {
      const opacity = xray ? (/foil|tape|wrap|braid/i.test(material.name) ? .16 : .3) : 1;
      if (material.opacity !== opacity) { material.transparent = xray; material.opacity = opacity; material.depthWrite = !xray; material.needsUpdate = true; moved = true; }
    }
    for (const material of coverMaterials) {
      if (!material.transparent) { material.transparent = true; material.needsUpdate = true; moved = true; }
      material.opacity = coverOpacity(material);
      material.depthWrite = false;
    }
    return moved || changed;
  };
  built.update(0, 0);
  attachFlowRibbons(built, { width: name === 'copper' ? 1.6 : 2.2, glow: name === 'copper' ? 3.5 : 5.0, brightness: 2.8, mobile: options.quality.mobile });
  built.scene.userData.authoredMechanicalHardware = { asset: `${name}-hardware.glb`, representative: true, units: 'cm', nativeSignalsRetained: true,
    staticGeometry: 'Complete Blender-authored hardware', runtimeExceptions: ['animated flows', 'caption sprites', 'hotspots', 'diagram textures', 'lighting'], replacedNativeMeshes: staticMeshes.length };
  return built;
}

export const coherentBuilder = { build: options => build('coherent', buildCoherent, options) };
export const copperBuilder = { build: options => build('copper', buildCopper, options) };
