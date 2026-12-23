import { gltfLoader } from './gltf-loader.js';
import { THREE, Builder } from '../kit.js';
import { palette } from './campus-palette.js';
let source, pending;
// The bulk fuel tanks' white shells came out of the file inside out: their faces and normals point inward. They are drawn
// from both sides, so the light on them was right, but the shadow test starts a little way along the normal, which was
// into the steel, and near the camera the ends showed slanted bands of their own shadow. Here every shell face is turned
// to look out, and each point of a dished end takes the normal of the ellipse its rings stand close to (1.83 m across, 0.5 m
// deep), so it is round. Nothing moves. (tools/blender/build-campus-catalog.py: R, CY, Lh and the profile.)
export function outwardTankShell(geometry, { radius = 1.83, centre = 3.08, half = 8.65, deep = .5 } = {}) {
  const p = geometry.attributes.position, was = geometry.attributes.normal, ix = geometry.index; if (!p || !was || !ix) return 0;
  const n = new Float32Array(p.count * 3), shell = new Uint8Array(p.count), order = ix.array.slice(), v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); w.fromBufferAttribute(was, i);
    const x = v.x, y = v.y - centre, end = Math.max(0, Math.abs(v.z) - half);
    if (Math.abs(Math.hypot(x / radius, y / radius, end / deep) - 1) < (end > .001 ? .05 : .003)) { shell[i] = 1; w.set(x / radius ** 2, y / radius ** 2, Math.sign(v.z) * end / deep ** 2).normalize(); }
    n.set([w.x, w.y, w.z], i * 3);
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = i => w.fromArray(n, i * 3); let turned = 0;
  for (let t = 0; t < order.length; t += 3) {
    const [i, j, k] = [order[t], order[t + 1], order[t + 2]]; if (!shell[i] || !shell[j] || !shell[k]) continue;
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j).sub(a); c.fromBufferAttribute(p, k).sub(a); b.cross(c);
    if (b.dot(at(i)) + b.dot(at(j)) + b.dot(at(k)) < 0) { order[t + 1] = k; order[t + 2] = j; turned++; }
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3)); geometry.setIndex(new THREE.BufferAttribute(order, 1)); return turned;
}
export function preloadCampusCatalog() {
  if (source) return Promise.resolve(source);
  return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/campus-catalog.glb?v=22`).then(g => { source=g.scene; source.updateMatrixWorld(true); source.traverse(o=>{if(!o.isMesh)return;o.geometry.userData.blender={asset:'campus-catalog',part:o.name};if(/^FUEL_TANK/.test(o.parent?.name)&&o.material.name==='Fuel tank white enamel')outwardTankShell(o.geometry);}); return source; }).catch(e=>{pending=undefined;throw e;});
}
export const hasCampusCatalog=()=>!!source;
// Blender meshes supply shape/material; JS only instantiates scenario placement.
export function campusCatalogBuilder(name, target=new Builder()) {
  const asset=source?.getObjectByName(name); if(!asset) throw new Error(`Missing Blender campus asset ${name}`);
  const mats=new Map();
  asset.traverse(o=>{
    if(!o.isMesh) return;
    const m=Array.isArray(o.material)?o.material[0]:o.material;
    if(!mats.has(m)) mats.set(m,m.clone());
    target.addM(o.geometry,mats.get(m),o.matrixWorld);
    target.parts.get(mats.get(m)).at(-1).userData.blender={asset:'campus-catalog',part:o.name};
  });
  if(!target._blenderCatalogMarked){
    const original=target.geometries.bind(target);
    target.geometries=()=>{const result=original();for(const [mat,g] of result)if(target.parts.get(mat).every(p=>p.userData.blender))g.userData.blender={asset:'campus-catalog',part:name};return result;};
    target._blenderCatalogMarked=true;
  }
  return target;
}
export function campusCatalogInstances(name, matrices, options) {
  const g=palette(campusCatalogBuilder(name)).instance(matrices,options);g.name=`Blender ${name}`;g.userData.blenderAsset=name;return g;
}
export function campusCatalogRotor(mesh) {
  if(!source)return;
  const [[mat,geo]]=campusCatalogBuilder('FAN').geometries();
  // the rotor's own grey FRP finish, not the caller's placeholder dark steel
  mesh.geometry.dispose();mesh.geometry=geo;mesh.material=mat;mesh.userData.blenderAsset='FAN';
}
