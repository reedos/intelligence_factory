// The people of the hall and the campus (tools/blender/build-people.py): the Unreal build's draped work clothes, reduced
// for the web. Each figure is one mesh with its colours on the vertices, so a figure is one draw. Plain work clothes in
// the hall; hi-vis vest, hard hat and gloves outdoors, near vehicles.
import { THREE } from '../kit.js';
import { gltfLoader } from './gltf-loader.js';
const source = {}, pending = {};
// where: 'hall' or 'site', one file each, so a level loads only its own people
export function preloadPeople(where) {
  if (source[where]) return Promise.resolve(source[where]);
  return pending[where] ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/people-${where}.glb?v=1`).then(g => { g.scene.updateMatrixWorld(true); return source[where] = g.scene; }).catch(e => { delete pending[where]; throw e; });
}
export const hasPeople = where => !!source[where];
function figure(name) {
  let mesh; source[name.slice(0, 4).toLowerCase()]?.getObjectByName(name)?.traverse(o => { if (o.isMesh) mesh = o; });
  if (!mesh) throw new Error(`Missing figure ${name}`);
  const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geometry.userData.blender = { asset: `people-${name.slice(0, 4).toLowerCase()}`, part: name };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  material.name = 'Work clothes';
  return { geometry, material };
}
// for movers(): the figure as the builder's only part
export const personBuild = name => b => { const { geometry, material } = figure(name); b.geometries = () => new Map([[material, geometry]]); };
// standing figures; they face +x before the matrix, as the walkers do
export function peopleInstances(name, matrices) {
  const { geometry, material } = figure(name), m = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
  m.castShadow = m.receiveShadow = true; m.name = `Blender ${name}`; m.userData.blenderAsset = name; return m;
}
