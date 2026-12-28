// Product lighting scaled to each teaching scene. All physical materials belong
// to the cloned Blender hardware; signal emission and semantic colors survive.
import * as THREE from 'three';
import { attachFlowRibbons } from '../flow-ribbons.js';
import { filmFor } from '../flow-film.js';
import { reflectNearby } from './near-reflections.js';
import { polishPackages } from './package-closed.js';
import { finLines, layFinFaces, shadeGaps, stackFaces, tendFinFaces } from './fin-faces.js';

const PROFILES = {
  3: { target: [0, 1.05, 0], span: 2.2, bloom: .34, ao: .12 },
  4: { target: [0, .5, -.5], span: 7, bloom: .38, ao: .12 },
  5: { target: [0, 2.3, 0], span: 8, bloom: .36, ao: .1 },
};

// ---------- level 4: the tray's sheet metal and the light it is seen in (close-up review 12/25/2026, L4.2 and L4.8) ----------
// Many part views look toward one of the lights, and a level steel or nickel face then mirrors it into the lens. So each
// hard light is let down as the camera comes round to its mirror angle, and when that is the key, the soft light behind
// the camera comes up in its place. With no hot spot left to hide, the metals drop most of the roughness the site had
// added, and what they reflect is a plain dark-to-light tent ('bench', app/stage.js) in place of blue and amber strips.
const SILICON = 0x5f6878;   // kit.js MAT.silicon, as exported
const TRAY = {
  lights: [[0xfff9f2, 2], [0xeceff2, .62], [0xf3efe9, .5], [0x84878b, .4]],   // key, rim, tray.js's fill and under light
  layer: { 'Tray layer rim': [0xe4e9ee, .55], 'Tray layer counter-fill': [0xf3e6d3, .8] },   // colour, share of tray.js's strength
  fill: [0xf1f2f4, .5], mirrored: .015, giveBack: .8,
  sky: 0xd6d9dd, ground: 0x17191c, hemisphere: .5,
  env: { intensity: 1.0, mobile: .9 },
  bloom: .4, bloomMobile: .3, threshold: 2.2, exposure: 1.18,
  // smaller rooms round small or single parts, so that a face a few centimetres wide still runs from dark to light
  fins: { radius: 8, center: [0, 1.9, -.3], direct: .06 }, lids: { radius: 1.5, center: [0, .15, 2.6], direct: .3 }, shells: { radius: 2.4, center: [0, .3, -2.6], direct: .35 },
  gapSide: .38, gap: .27,   // what shows between two fins, against their edges
  tent: { intensity: .9, radius: 6.6, direct: .4, center: [0, .6, -.4] },
  dieGlow: .015, dieRoom: 2.6, packageLid: { radius: 1.9, center: [0, .15, -2.7], direct: .3 }, bare: 0x252a33, boardSheen: .3,
  rough: 0, families: { zinc_steel: [[.42, .424, .43], .4], alu_fins: [[.56, .565, .57], .38], alu_machined: [[.62, .625, .63], .34],
    // pipes and fittings: round, so some line of them always mirrors a light
    stainless: [[.46, .46, .457], .5], nickel_satin: [[.47, .458, .44], .5] },
};
const LID = 'Brushed chip lid';   // the stepped nickel lids on Rubin's network chips (tools/patch-tray-closeup.mjs)
// Level 5: the ring round the package, matt and pale (ServeTheHome's photo of Blackwell and H100; champagne on Vera Rubin, as in NVIDIA's
// renders), and Vera Rubin's lid, pale warm silver (NVIDIA's photo of the board, 10/2025)
const PACKAGE_METAL = { ring: { bare: [.75, .725, .675], rubin: [.63, .57, .48] }, ringRough: .52, ringEnv: 1.05, ringRoom: { radius: 14, center: [0, .5, 0], direct: .12 },
  lid: { color: [.70, .665, .61], rough: .4, env: 1.15, room: { radius: 14, center: [0, .5, 0], direct: .5, most: .12 } } };   // most: seen from the front corner the rim light washed the whole lid pale (12/27/2026)
const facing = { half: new THREE.Vector3(), to: new THREE.Vector3() };
// H100's heat sinks: the far view's sheets over the stacks' faces, in the fins' own metal as this level dressed it
function finFaces(scene, tent, quality) {
  const T = TRAY, lift = scene.userData.cooling, own = new Map();
  scene.traverse(o => { const m = o.isMesh && !Array.isArray(o.material) ? o.material : null; if (m && /^Tray (heat sink fins|fin gray)$/.test(m.name) && !own.has(m.name)) own.set(m.name, m); });
  const metal = ({ kind, share, fins, always }, solid) => {
    const like = own.get(fins), [colour, rough] = T.families.alu_fins, m = finLines(new THREE.MeshStandardMaterial({ name: 'Heat sink fins, far', color: like ? like.color.clone() : new THREE.Color(...colour), metalness: 1, roughness: like?.roughness ?? rough, transparent: !solid, depthWrite: solid }), { share, gap: T.gap, always });
    m.envMap = tent; m.envMapIntensity = T.tent.intensity * (quality.mobile ? T.env.mobile : 1); reflectNearby(m, kind === 'gpu' || kind === 'switch' ? T.tent : T.fins); return m; };
  const list = layFinFaces(stackFaces(scene.userData.finFaces.stacks, scene.userData.finFaces.tops), metal, g => g.lifted && lift?.authored ? lift.layer : scene);
  for (const mesh of list) if (mesh.parent !== scene) mesh.scale.setScalar(lift.unit);
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, s, camera, ...rest) { before?.call(this, renderer, s, camera, ...rest); if (camera.isPerspectiveCamera && camera.position.y > 0) tendFinFaces(list, camera, renderer); };
}
// 0 where the light's mirror image in a level face is well clear of the lens, 1 where it is in it
// (`from`, `to`: how near is near; a low light seen along the floor flares well before it is there)
export function mirroredInLens(direction, camera, [from, to] = [.8, .96]) {
  const h = facing.half.copy(camera.getWorldDirection(facing.to)).negate().add(direction).normalize();
  return THREE.MathUtils.smoothstep(h.y, from, to);
}
export function applyComputeArtDirection({ built, level, quality = {}, matched = false }) {
  const p = PROFILES[level];
  if (!p || !built.scene.userData.blenderCompute) return;
  const restrained = { glow: 4.4, brightness: 2.65, haloOpacity: .28 };
  // Package data streams run on top of emissive silicon at close range: a
  // slightly thinner, dimmer halo keeps the die readable while the streams
  // still glow (set halfway between the original look and the restrained one).
  const packageData = { width: 2.35, glow: 4.35, brightness: 2.5, haloOpacity: .28 };
  attachFlowRibbons(built, { width: level === 3 ? 2.8 : 2.5, glow: level === 3 ? 6.5 : 5.5,
    brightness: 3.1, mobile: quality.mobile, film: filmFor(level),
    layers: level === 4 ? { flows: restrained, dataFlows: restrained } : level === 5 ? { heatFlows: restrained, dataFlows: packageData } : {} });
  if (level === 3 && built.camera?.portrait) {
    // Round-2 review (10/11/2026): the cabinet, not the busway, fills the frame - about 60% of the view's height, the
    // overhead busway cropped at the top. Same viewing direction as compute-framing.js, a lower pivot, closer in.
    // Round 3: about 10% further back and a touch higher, so the rack feed's drop from the busway is in frame too.
    const dir = new THREE.Vector3(2.8, 1.2, 3.42).normalize(), target = [-0.05, 1.38, 0.3];
    const at = d => target.map((v, i) => v + dir.getComponent(i) * d);
    built.camera = { ...built.camera, pos: at(6.8), target, portrait: { ...built.camera.portrait, pos: at(5.4), target } };
    // Data: the copper NVLink spine is on the cabinet's rear face, so the data layer looks from behind and to the right,
    // where the scale-up (pink) cartridges the intro leads with are in plain view, not hidden behind the cabinet.
    const back = new THREE.Vector3(3.2, 1.3, -2.6).normalize(), behind = d => target.map((v, i) => v + back.getComponent(i) * d);
    built.cameraByMode = { ...built.cameraByMode, data: { pos: behind(6.8), target, portrait: { ...built.camera.portrait, pos: behind(5.4), target } } };
  }
  if (level === 3) {
    // The studio floor takes no cast shadow: the cabinet's shadow stretched toward the camera read as a black wedge, a
    // plinth under the rack (round-2 review). The floor keeps its reflection and its fade into the dark.
    const size = new THREE.Vector3(), box = new THREE.Box3();
    built.scene.traverse(o => {
      if (!o.isMesh || o.isReflector) return;
      box.setFromObject(o).getSize(size);
      if (size.x > 8 && size.z > 8 && size.y < .05) o.receiveShadow = false;
    });
  }
  if (matched) return;
  const scene = built.scene, center = new THREE.Vector3(...p.target);
  const hemisphere = scene.children.find(o => o.isHemisphereLight);
  if (hemisphere) {
    hemisphere.color.set(0xcbd6e6); hemisphere.groundColor.set(0x171e27);
    // The rack is mostly dark graphite: a little more sky and rim keeps its
    // closed faces legible without lifting the emissive flows.
    hemisphere.intensity = level === 3 ? .92 : .64;
  }
  const lights = scene.children.filter(o => o.isDirectionalLight && !o.userData.computeStudioFill);
  [[lights[0], [-.65, 1.2, .8], 0xfff4e6, 2.15], [lights[1], [.7, .9, -.85], 0xa9c9f5, level === 3 ? 1.75 : 1.35]].forEach(([light, offset, color, intensity]) => {
    if (!light) return;
    light.color.set(color); light.intensity = intensity;
    light.position.copy(center).addScaledVector(new THREE.Vector3(offset[0], offset[1], offset[2]), p.span);
    light.target.position.copy(center);
    if (!light.target.parent) scene.add(light.target);
  });
  if (lights[0]) {
    lights[0].shadow.normalBias = p.span * .0005;
    lights[0].shadow.bias = -.00015;
  }
  let fill = scene.children.find(o => o.userData.computeStudioFill);
  if (!fill) {
    fill = new THREE.DirectionalLight(0xd7e5f3, level === 3 ? 1.15 : .42);
    fill.name = 'Compute studio front fill'; fill.userData.computeStudioFill = true;
    fill.position.copy(center).addScaledVector(new THREE.Vector3(.8, .3, 1), p.span);
    fill.target.position.copy(center); fill.castShadow = false;
    scene.add(fill, fill.target);
  }
  scene.background = new THREE.Color(0x070b12);
  built.look = { ...built.look, env: 'studio', envIntensity: quality.mobile ? (level === 3 ? .78 : .65) : level === 3 ? 1.12 : .82,
    // Level 4: a higher threshold keeps the key light's reflections in the satin tray metal out of the bloom,
    // so power and data can bloom closer to heat without the rails and lids clipping to white.
    exposure: 1, bloom: quality.mobile ? .33 : .44, threshold: level === 4 ? 1.6 : 1.25, ao: p.ao,
    bloomByMode: level === 5 ? { heat: quality.mobile ? .20 : .26, data: quality.mobile ? .255 : .33, power: quality.mobile ? .24 : .3 }
      : level === 4 ? { power: quality.mobile ? .3 : .4, data: quality.mobile ? .3 : .4 } : undefined,
    grain: .004, vignette: .17, dof: !quality.mobile && quality.dof !== false };
  if (level === 4) {
    const T = TRAY;
    if (hemisphere) { hemisphere.color.set(T.sky); hemisphere.groundColor.set(T.ground); hemisphere.intensity = T.hemisphere; }
    fill.color.set(T.fill[0]); fill.userData.base = T.fill[1];
    const hard = [...lights, fill].filter((l, i, all) => all.indexOf(l) === i);
    let plain = 0;
    for (const light of hard) {
      const accent = T.layer[light.name], own = accent || light === fill ? null : T.lights[plain++];
      if (accent) { light.color.set(accent[0]); light.userData.share = accent[1]; }
      else if (own) { light.color.set(own[0]); light.userData.base = own[1]; }
      light.userData.from = light.position.clone().sub(light.target.position).normalize();
    }
    const before = scene.onBeforeRender;
    scene.onBeforeRender = function (renderer, s, camera, ...rest) {
      before?.call(this, renderer, s, camera, ...rest);
      if (!camera.isPerspectiveCamera || camera.position.y < 0) return;   // the floor's reflection takes the view's own light
      let lost = 0;
      for (const light of hard) {
        const { from, base = light.intensity, share = 1 } = light.userData;
        const k = from.y > 0 ? mirroredInLens(from, camera, T.layer[light.name] && scene.userData.lowLights) : 0;
        light.intensity = base * share * (1 - k * (1 - T.mirrored));
        if (light === lights[0]) lost = k;
      }
      fill.intensity += lost * T.giveBack * .4;
      if (lights[1]) lights[1].intensity += lost * T.giveBack * .6;
    };
    Object.assign(built.look, { env: 'bench', exposure: T.exposure, envIntensity: quality.mobile ? T.env.mobile : T.env.intensity, threshold: T.threshold,
      bloom: quality.mobile ? T.bloomMobile : T.bloom });
    // Bare metal mirrors the tent, from where each point of it stands: a wide flat face then sweeps across the soft lights
    // from dark to light. Everything else keeps the dark bench, so boards and silicon hold their own colour.
    built.dressReflections = envFor => {
      // the packages as they ship: one black mirror over dies, stacks and the mold between them (the dies' glow, a light of their own
      // baked in the file, made blue tiles of them: only a trace is left)
      const follow = polishPackages(scene, envFor('mirror'), { radius: T.dieRoom, glow: T.dieGlow }), first = scene.onBeforeRender;
      scene.onBeforeRender = function (renderer, s, camera, ...rest) { first?.call(this, renderer, s, camera, ...rest); if (camera.isPerspectiveCamera && camera.position.y > 0) follow(camera); };
      // the other bare silicon (the network chips' dies, the base under H100's dies, die flanks) shares one pale blue-grey in the
      // file; and a hard light at a low angle laid one milky sheet over a whole board or package. Colour first, a faint sheen left.
      const dull = new Set();
      scene.traverse(o => { if (o.isMesh && !o.userData.studioStage) for (const m of [].concat(o.material)) {
        if (dull.has(m) || !m.isMeshStandardMaterial) continue;
        const bare = m.metalness === .5 && m.color.getHex() === SILICON;
        if (!bare && !/solder mask|board mask|interposer/i.test(m.name)) continue;
        dull.add(m);
        if (bare) { m.color.setHex(T.bare); m.roughness = .42; }
        reflectNearby(m, { center: [0, 0, 0], radius: 400, direct: bare ? .5 : T.boardSheen });   // so far off that only the share of the lights changes
      } });
      const tent = envFor('tent'), seen = new Set();
      // three pieces of H100's sheet metal the library does not know by name: the straps of the one heat sink that lifts, and the
      // louvred panel on the side wall. The same rolled steel as the pieces round them.
      const steel = (m, tone) => { const [colour, rough] = T.families.zinc_steel; m.color.setRGB(...colour).multiplyScalar(tone); m.metalness = 1; m.roughness = rough; built.rolledSteel?.(m); };
      scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && !seen.has(o.material)) { const m = o.material;
        if (m.name === 'Cooling layer: sink shroud') { seen.add(m); steel(m, 1); } else if (scene.userData.finFaces && /^Laser etched service mark/.test(m.name)) { seen.add(m); steel(m, .72); } } });
      seen.clear();
      const skins = scene.userData.traySkins, skinned = new Set();
      const roomOf = m => m.name === LID ? T.lids : m.name.startsWith('Package lid') ? T.packageLid : m.name === 'Tray connector shell' ? T.shells : m.userData.metalFamily === 'alu_fins' && scene.userData.finFaces ? T.fins : T.tent;
      scene.traverse(o => { if (o.isMesh && !o.userData.studioStage) for (const m of [].concat(o.material)) {
        if (seen.has(m) || !m.isMeshStandardMaterial || skins?.[m.name]?.mirror || m.metalness < .6 || m.metalnessMap || m.transparent || /silicon/i.test(m.name)) continue;
        seen.add(m);
        if (!m.userData.metalFamily && /^Tray /.test(m.name) && m.metalness === 1) { m.color.multiplyScalar(Math.min(1, .5 / Math.max(m.color.r, .01))); m.roughness = Math.max(m.roughness, .44); }   // the parts kit's fittings, screws and cages: as the families above
        m.envMap = tent; m.envMapIntensity = T.tent.intensity * (quality.mobile ? T.env.mobile : 1);
        if (m.name === LID) built.rolledSteel?.(m, 9);
        if (roomOf(m) === T.fins) shadeGaps(m, { ...scene.userData.finStacks, share: T.gapSide });
        reflectNearby(m, roomOf(m));
      } });
      // Vera Rubin's tray is satin black from wall to wall (scene.userData.traySkins, tray-rubin.js). Black shows its shape only in
      // what it mirrors, so those parts mirror the tent, each kind by its own share; the white and the board get their own tone.
      if (skins) scene.traverse(o => { if (o.isMesh && !o.userData.studioStage) for (const m of [].concat(o.material)) {
        const skin = !skinned.has(m) && m.isMeshStandardMaterial && skins[m.name]; if (!skin) continue;
        skinned.add(m);
        if (skin.tone) m.color.multiply(new THREE.Color(...[].concat(skin.tone, skin.tone, skin.tone).slice(0, 3)));
        if (skin.rough) m.roughness = skin.rough;
        if (skin.mirror) { m.envMap = tent; m.envMapIntensity = skin.mirror * (quality.mobile ? T.env.mobile : 1); reflectNearby(m, { ...T.tent, direct: skin.direct ?? 1 }); }
      } });
      if (scene.userData.finFaces) finFaces(scene, tent, quality);
    };
    built.metalFinish = { rough: T.rough, families: T.families, dress: (m, family) => { if (family === 'zinc_steel') built.rolledSteel?.(m); } };
  }
  if (level === 5) {
    // Solder is a grey metal: dark where it reflects the dark of the studio, a small sharp light where it meets the lamps
    // (close-up review 12/25/2026, L5.10). The family's value, .70 and half rough, made pearls of the balls.
    built.metalFinish = { dress: (m, family) => { if (family === 'solder' && /SAC/.test(m.name)) { m.color.setRGB(.36, .363, .366); m.roughness = .42; m.metalness = .55; }
      if (m.name.startsWith('Nickel plated steel stiffener')) { const { ring, ringRough } = PACKAGE_METAL; m.color.setRGB(...ring[built.scene.userData.packageClosed?.solidLid ? 'rubin' : 'bare']); m.roughness = ringRough; m.metalness = 1; built.scene.userData.packageClosed?.grain?.(m); } } };   // matt: a very fine grain (compute-blender.js)
    // Vera Rubin's lid: satin metal mirrors the tent from where each point of it stands, so the plate runs softly from dark to light
    // (the ring mirrors the same tent; the hard lights' own highlight on both, a white glare from some sides, is taken down)
    built.scene.userData.dressLid = envFor => built.scene.traverse(o => { const m = o.isMesh && !Array.isArray(o.material) ? o.material : null, { lid, ringRoom, ringEnv } = PACKAGE_METAL;
      if (m?.name.startsWith('Nickel plated steel stiffener')) { m.envMap = envFor('tent'); m.envMapIntensity = ringEnv; reflectNearby(m, ringRoom); return; }
      if (!m || !/^Heat spreader lid/.test(m.name)) return;
      m.color.setRGB(...lid.color); m.roughness = lid.rough; m.metalness = 1; m.envMap = envFor('tent'); m.envMapIntensity = lid.env; reflectNearby(m, lid.room); });
  }
  scene.userData.computeArtDirection = 'studio-streams-v2';
  // Keep the polished enclosure treatment while restoring conspicuous moving
  // energy/data cores. Spacing limits prevent dense busbars becoming solid neon.
  for (const list of [built.flows, built.dataFlows, built.heatFlows]) {
    for (const f of list || []) {
      const rackExhaust = level === 3 && f.cls === 'air';
      const packageHeat = level === 5 && list === built.heatFlows;
      const packageSignals = level === 5 && list === built.dataFlows;
      const traySignals = level === 4 && list !== built.heatFlows;
      f.setMotionStyle({ density: 1.8, brightness: rackExhaust ? .85 : packageHeat ? 1.15 : packageSignals ? 1.5 : traySignals ? 1.45 : 1.9,
        radius: rackExhaust ? .55 : 1.15, pixels: rackExhaust ? .75 : quality.mobile ? 1.25 : 1.15,
        stretch: rackExhaust ? 3.2 : 2.6 });
    }
  }
}
