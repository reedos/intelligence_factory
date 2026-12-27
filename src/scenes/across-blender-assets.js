// Authored geographic surface and plant symbols. Runtime only places/instances.
import { gltfLoader } from './gltf-loader.js';
import { Builder } from '../kit.js';
import { palette } from './campus-palette.js';
import { THREE } from '../kit.js';
import { picture } from './across-ground.js';

// The power plants are lit in Blender (tools/blender/across_plants_bake.py): their yard lamps, the moon and their own
// shadows are in one picture, half as bright as it is drawn. They are drawn unlit, so a plant costs no light on the page
// and every one looks as the first does.
export const PLANT_LIFT = 2;
const light = new Map(); let small = false;
const plantLight = () => { const k = small ? '-s' : ''; if (!light.has(k)) light.set(k, Object.assign(picture(`plants${k}`, true), { flipY: false })); return light.get(k); };
let source, pending;
export function preloadAcrossAssets(mobile = false) {
  small = mobile;
  return Promise.all([preloadModels(), plantLight().userData.ready]);
}
function preloadModels() {
  if (source) return Promise.resolve();
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/across-infrastructure.glb?v=12`)
    .then(g => { source = g.scene; source.updateMatrixWorld(true); })
    .catch(e => { pending = null; throw e; });
}
export const hasAcrossAssets = () => !!source;
export function acrossAssetBuilder(name) {
  const asset = source?.getObjectByName(name);
  if (!asset) throw new Error(`Missing Blender map asset: ${name}`);
  const b = new Builder(), materials = new Map(), [pale, height] = MOONLIT[name] || [];
  asset.traverse(o => {
    if (!o.isMesh || BAKED.test(o.material.name)) return;
    if (!materials.has(o.material)) materials.set(o.material, pale?.test(o.material.name) ? moonlit(o.material, height) : o.material.clone());
    b.addM(o.geometry, materials.get(o.material), o.matrixWorld);
  });
  return b;
}
const BAKED = /^Plant (baked|ground)$/;
// moonlight on a tracker's glass: the sky it mirrors, and a wide soft glint where the panels turn the moon to the camera
export const GLASS = { moon: [-0.655, 0.375, -0.655], sharp: 38, gain: 0.055, sky: [0.004, 0.008, 0.018] };
function bakedMaterial(kind, name) {
  const glass = name === 'SOLAR_ROW', yard = kind === 'Plant ground', pool = yard && name === 'WIND_PAD';
  const m = new THREE.MeshBasicMaterial({ map: plantLight(), color: new THREE.Color().setRGB(PLANT_LIFT, PLANT_LIFT, PLANT_LIFT, THREE.LinearSRGBColorSpace) });
  m.name = yard ? 'Plant yard, lit in Blender' : glass ? 'Solar rows, lit in Blender' : 'Plant, lit in Blender';
  if (yard) Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  // Solid, but drawn with the see-through things, right after the yards: from far off a yard's nudge in depth is taller than
  // a turbine's footing or a solar row, and the yard was drawn over what stands on it
  else m.transparent = true;
  // A turbine's pad is a small pool of light in a field: it may only lighten the ground, or on the lighter states each one is a dark eye
  if (pool) Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation });
  if (yard) m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= smoothstep(0.3, 1.0, vFade);' + (pool ? ' diffuseColor.rgb *= diffuseColor.a;' : ''));
  };
  if (glass) m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlassN; varying vec4 vGlassP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlassN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vGlassP = vec4((modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz, position.y);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlassN; varying vec4 vGlassP;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vGlassP.w > 0.3 && vGlassN.y > 0.5 && vGlassN.y < 0.96) {
          vec3 pV = normalize(cameraPosition - vGlassP.xyz), pN = normalize(vGlassN), pH = normalize(pV + vec3(${GLASS.moon}));
          float pF = 0.06 + 0.94 * pow(1.0 - max(0.0, dot(pN, pV)), 5.0);
          diffuseColor.rgb += vec3(${GLASS.sky}) * (0.35 + pF) + vec3(0.74, 0.84, 1.0) * ${GLASS.gain} * pow(max(0.0, dot(pN, pH)), ${GLASS.sharp}.0);
        }`);
  };
  m.customProgramCacheKey = () => `across-plant-${pool ? 'pool' : yard ? 'yard' : glass ? 'glass' : 'body'}-1`;
  return m;
}
// Turbines and line towers stand all over the map, turning or strung with wire, so their light is not in the picture: the
// same moon and sky as the bake's, worked out for a pale grey, less of it toward the ground. `scale` is the asset's height.
export const NIGHT = { moon: [-0.36, 0.81, -0.47], moonlight: [0.074, 0.080, 0.090], sky: [0.046, 0.052, 0.062] };
function moonlit(material, height) {
  const m = new THREE.MeshBasicMaterial({ color: material.color.clone() });
  m.name = material.name;
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNightN; varying float vNightH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvNightN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vNightH = (modelMatrix * instanceMatrix * vec4(position, 1.0)).y / ${height.toFixed(1)};`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNightN; varying float vNightH;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 nN = normalize(vNightN);
          diffuseColor.rgb *= (vec3(${NIGHT.moonlight}) * max(0.0, dot(nN, vec3(${NIGHT.moon}))) + vec3(${NIGHT.sky}) * (0.72 + 0.28 * nN.y)) * mix(0.5, 1.0, smoothstep(0.0, 0.55, vNightH)); }`);
  };
  m.customProgramCacheKey = () => `across-moonlit-${height.toFixed(1)}`;
  return m;
}
const MOONLIT = { WIND_MAST: [/off-white/, 10], WIND_ROTOR: [/off-white/, 10], GRID_PYLON: [/lattice|insulator/i, 7] };

// the baked parts keep their picture coordinates, which Builder drops
function bakedInstances(name, matrices) {
  const out = [];
  source.getObjectByName(name).traverse(o => {
    if (!o.isMesh || !BAKED.test(o.material.name)) return;
    const geo = new THREE.BufferGeometry(), from = o.geometry.attributes, wide = (a, n) => { const b = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) b[i * n + k] = a.getComponent(i, k); return new THREE.BufferAttribute(b, n); };
    geo.setAttribute('position', wide(from.position, 3)); geo.setAttribute('normal', wide(from.normal, 3)); geo.setAttribute('uv', wide(from.uv, 2));
    if (from.uv1) geo.setAttribute('aFade', wide(from.uv1, 1));
    if (o.geometry.index) geo.setIndex(o.geometry.index.clone());
    geo.applyMatrix4(o.matrixWorld);
    const m = new THREE.InstancedMesh(geo, bakedMaterial(o.material.name, name), matrices.length);
    matrices.forEach((q, i) => m.setMatrixAt(i, q));
    m.name = o.material.name; m.castShadow = m.receiveShadow = false; m.renderOrder = o.material.name === 'Plant ground' ? -0.5 : -0.4;   // over the map's lines (-1), under the power lines (0) and a campus's glow and earth (1 up)
    m.computeBoundingSphere(); out.push(m);
  });
  return out;
}
export function acrossAssetInstances(name, matrices) {
  const g = acrossAssetBuilder(name).instance(matrices, { cast: false });
  const baked = bakedInstances(name, matrices); if (baked.length) g.add(...baked);
  g.name = `Blender ${name}`; g.userData.blenderAsset = name;
  g.traverse(o => { if (o.geometry) o.geometry.userData.authoredIn = 'Blender'; });
  return g;
}
// The campus, amplifier hut and line terminal map symbols (MAP_*): drawn as the campus catalog drew them before
// they moved into this file, with its finishes folded into palettes and shadows cast.
export function acrossSymbolInstances(name, matrices) {
  const g = palette(acrossAssetBuilder(name)).instance(matrices);
  g.name = `Blender ${name}`; g.userData.blenderAsset = name;
  g.traverse(o => { if (o.geometry) o.geometry.userData.authoredIn = 'Blender'; });
  return g;
}
export function acrossSurfaceGeometry() {
  // Builder intentionally discards UVs for solid-color mechanical batches;
  // the geographic surface must retain its authored map coordinates.
  const part = source?.getObjectByName('MAP_SURFACE')?.children.find(o => o.isMesh);
  if (!part) throw new Error('Missing Blender geographic surface');
  const geo = part.geometry.clone().applyMatrix4(part.matrixWorld);
  geo.userData.authoredIn = 'Blender';
  return geo;
}
export function replaceWindRotor(mesh) {
  const [[material, geo]] = acrossAssetBuilder('WIND_ROTOR').geometries().entries();
  mesh.geometry.dispose(); mesh.geometry = geo; mesh.material = material;
  mesh.userData.blenderAsset = 'WIND_ROTOR'; geo.userData.authoredIn = 'Blender';
}
