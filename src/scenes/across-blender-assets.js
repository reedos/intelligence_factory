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
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/across-infrastructure.glb?v=11`)
    .then(g => { source = g.scene; source.updateMatrixWorld(true); })
    .catch(e => { pending = null; throw e; });
}
export const hasAcrossAssets = () => !!source;
export function acrossAssetBuilder(name) {
  const asset = source?.getObjectByName(name);
  if (!asset) throw new Error(`Missing Blender map asset: ${name}`);
  const b = new Builder(), materials = new Map();
  asset.traverse(o => {
    if (!o.isMesh || BAKED.test(o.material.name)) return;
    if (!materials.has(o.material)) materials.set(o.material, o.material.clone());
    b.addM(o.geometry, materials.get(o.material), o.matrixWorld);
  });
  return b;
}
const BAKED = /^Plant (baked|ground)$/;
// moonlight on a tracker's glass: the sky it mirrors, and a wide soft glint where the panels turn the moon to the camera
export const GLASS = { moon: [-0.655, 0.375, -0.655], sharp: 38, gain: 0.055, sky: [0.004, 0.008, 0.018] };
function bakedMaterial(kind, name) {
  const glass = name === 'SOLAR_ROW', yard = kind === 'Plant ground';
  const m = new THREE.MeshBasicMaterial({ map: plantLight(), color: new THREE.Color().setRGB(PLANT_LIFT, PLANT_LIFT, PLANT_LIFT, THREE.LinearSRGBColorSpace) });
  m.name = yard ? 'Plant yard, lit in Blender' : glass ? 'Solar rows, lit in Blender' : 'Plant, lit in Blender';
  if (yard) Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  if (yard) m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= smoothstep(0.3, 1.0, vFade);');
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
  m.customProgramCacheKey = () => `across-plant-${yard ? 'yard' : glass ? 'glass' : 'body'}-1`;
  return m;
}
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
    m.name = o.material.name; m.castShadow = m.receiveShadow = false; if (o.material.name === 'Plant ground') m.renderOrder = 0.6;   // over the map's lines, under a campus's glow and earth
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
