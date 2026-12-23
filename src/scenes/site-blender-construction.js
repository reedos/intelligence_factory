// Blender-authored construction modules for scenario-dependent placement.
// The semantic catalog supplies complete equipment; this library supplies remaining
// panels, tubes, terrain surfaces and structural members. It does not claim a new
// equipment redesign merely because a construction primitive is authored in Blender.
import { gltfLoader } from './gltf-loader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THREE, Builder as NativeBuilder } from '../kit.js';
let source,pending;
const _up=new THREE.Vector3(0,1,0),_turned=new THREE.Quaternion(1,0,0,0);   // _turned: half a turn about x, a cap facing back down its sleeve
// A six-sided strut was drawn as CYLINDER_12 fitted to a hexagon's bounds: twelve sides, r wide one way and 0.866 r the
// other. The regular hexagon that replaces it is drawn this much smaller, so that the two are the same width on screen
// averaged over the directions a cable is seen from (perimeter / pi: 1.847 r against 1.910 r).
const PIPE_FIT=.967;
const geometries=new Map();
export function preloadSiteConstruction(){
 if(source)return Promise.resolve(source);
 return pending ||= gltfLoader().loadAsync(`${import.meta.env.BASE_URL}models/site-construction.glb?v=6`).then(g=>{
  source=g.scene;source.updateMatrixWorld(true);
  source.traverse(o=>{if(!o.isMesh)return;const geo=o.geometry.clone().applyMatrix4(o.matrixWorld);geo.userData.blender={asset:'site-construction',module:o.name};geometries.set(o.name,geo);});
  const faces=['PX','NX','PY','NY','PZ','NZ'].map(n=>{const g=geometries.get(`FACE_${n}`);return g.index?g.toNonIndexed():g.clone();});
  const box=mergeGeometries(faces,true);box.userData.blender={asset:'site-construction',module:'BOX_SIX_FACES'};geometries.set('BOX_SIX_FACES',box);
  return source;
 }).catch(e=>{pending=undefined;throw e;});
}
export const hasSiteConstruction=()=>!!source;
export function siteConstructionGeometry(name){const g=geometries.get(name);if(!g)throw new Error(`Missing Blender construction ${name}`);return g.clone();}
function fit(g,bounds){
 g.computeBoundingBox();const size=g.boundingBox.getSize(new THREE.Vector3()),center=g.boundingBox.getCenter(new THREE.Vector3());
 const target=bounds.getSize(new THREE.Vector3()),at=bounds.getCenter(new THREE.Vector3());
 g.translate(-center.x,-center.y,-center.z);g.scale(size.x>1e-8?target.x/size.x:1,size.y>1e-8?target.y/size.y:1,size.z>1e-8?target.z/size.z:1);g.translate(at.x,at.y,at.z);return g;
}
export function authoredConstruction(geo,{sixFaces=false}={}){
 if(!source||geo.userData.blender)return geo;
 geo.computeBoundingBox();const bounds=geo.boundingBox;let name;
 if(geo.type==='BoxGeometry')name=sixFaces?'BOX_SIX_FACES':(geo.attributes.position.count>24?'ROUNDED_BOX':'BOX');
 else if(geo.type==='RoundedBoxGeometry')name='ROUNDED_BOX';
 else if(geo.type==='ConeGeometry')name='CONE';
 else if(geo.type==='CylinderGeometry'){
  const p=geo.parameters;
  // nearest authored segment count: 12 for small parts, 24, and 48 for large tanks and stacks
  if(p.radiusTop===p.radiusBottom)name=p.radialSegments<=14?'CYLINDER_12':p.radialSegments>=32||Math.max(p.radiusTop,p.radiusBottom)>5?'CYLINDER_48':'CYLINDER';
  else if(Math.abs(p.radiusTop/p.radiusBottom-1.3/1.85)<1e-6)name='TAPERED_CYLINDER';
 }
 else if(geo.type==='TubeGeometry'){
  const p=geo.parameters,g=siteConstructionGeometry('TUBE'),pos=g.attributes.position;
  // [normal,tangent,-binormal] is right-handed; +binormal would
  // mirror the authored topology and make the tube's face winding inward.
  const frame=p.path.computeFrenetFrames(32,false);
  for(let i=0;i<pos.count;i++){
   const t=Math.max(0,Math.min(1,pos.getY(i))),j=Math.round(t*32),v=p.path.getPointAt(t);
   v.addScaledVector(frame.normals[j],pos.getX(i)*p.radius).addScaledVector(frame.binormals[j],-pos.getZ(i)*p.radius);
   pos.setXYZ(i,v.x,v.y,v.z);
  }
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
 }
 else if(geo.type==='SphereGeometry')name=geo.parameters.thetaLength<Math.PI?'DOME':'SPHERE';
 else if(geo.type==='PlaneGeometry')name='PLANE';
 else if(geo.type==='LatheGeometry')name='COOLING_TOWER';
 if(!name)return geo;
 const g=siteConstructionGeometry(name);
 if(name==='PLANE'){
  const d=bounds.getSize(new THREE.Vector3());
  if(d.y<1e-7)g.rotateX(-Math.PI/2);else if(d.x<1e-7)g.rotateY(Math.PI/2);
 }
 return fit(g,bounds);
}
export class SiteBuilder extends NativeBuilder {
 addM(geo,mat,matrix){
  const authored=authoredConstruction(geo);super.addM(authored,mat,matrix);
  const prepared=this.parts.get(mat).at(-1);
  if(authored.userData.blender)prepared.userData.blender=authored.userData.blender;
  else prepared.userData.unconvertedSourceType=geo.type;
  return this;
 }
 // A cable jacket's strut as the open six-sided sleeve PIPE_6, in place of the capped cylinder strut() becomes here
 // (CYLINDER_12: 44 triangles, 20 of them two end caps that the next strut buries). Same ends, radius and rotation as
 // strut(), so no route moves. joinA/joinB lengthen an end by that much, to meet the next sleeve round a bend;
 // capA/capB close a free end with the hexagon PIPE_CAP_6. A native build (no library) lays strut() as before, with
 // the `sides` it had.
 pipe(a,b,r,mat,{joinA=0,joinB=0,capA=false,capB=false,sides=6}={}){
  if(!source)return this.strut(a,b,r,mat,sides);
  const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),len=d.length();if(len<1e-6)return this;
  d.multiplyScalar(1/len);const q=new THREE.Quaternion().setFromUnitVectors(_up,d),s=new THREE.Vector3(r*PIPE_FIT,len+joinA+joinB,r*PIPE_FIT);
  this.addM(geometries.get('PIPE_6'),mat,new THREE.Matrix4().compose(A.clone().addScaledVector(d,(len+joinB-joinA)/2),q,s));
  s.y=1;
  if(capB)this.addM(geometries.get('PIPE_CAP_6'),mat,new THREE.Matrix4().compose(B,q,s));
  if(capA)this.addM(geometries.get('PIPE_CAP_6'),mat,new THREE.Matrix4().compose(A,q.clone().multiply(_turned),s));
  return this;
 }
 // A whole route of sleeves. At a bend each sleeve runs on by r tan(turn / 2), which is where the two meet on the
 // outside of the bend, and a quarter of r more: two hexagons turned a little against each other leave a step between
 // their rims, and without the overlap a glancing eye saw through it. The route's two ends are capped unless told not to.
 pipeRoute(points,r,mat,{capStart=true,capEnd=true}={}){
  if(!source){for(let i=1;i<points.length;i++)this.strut(points[i-1],points[i],r,mat,6);return this;}
  const p=[];for(const v of points){const q=new THREE.Vector3(...v);if(!p.length||p.at(-1).distanceTo(q)>=1e-6)p.push(q);}
  const dir=p.slice(1).map((v,i)=>v.clone().sub(p[i]).normalize());
  // tan(turn / 2) from the cosine; a hairpin is held to 1.5 r
  const join=i=>{if(i<1||i>=dir.length)return 0;const c=Math.max(-1,Math.min(1,dir[i-1].dot(dir[i])));return c>1-1e-9?0:Math.min(1.5,1.1*Math.sqrt((1-c)/(1+c))+.25)*r;};
  for(let i=0;i<dir.length;i++)this.pipe(p[i].toArray(),p[i+1].toArray(),r,mat,{joinA:join(i),joinB:join(i+1),capA:capStart&&i===0,capB:capEnd&&i===dir.length-1});
  return this;
 }
 geometries(){
  const result=super.geometries();
  for(const [mat,g] of result){
   const parts=this.parts.get(mat)||[];
   if(parts.every(p=>p.userData.blender))g.userData.blender={asset:'Blender construction/catalog assembly'};
   else g.userData.unconvertedSourceTypes=[...new Set(parts.filter(p=>!p.userData.blender).map(p=>p.userData.unconvertedSourceType||p.type))];
  }
  return result;
 }
}
// Only physical surfaces are included in provenance coverage. Flow/light/glow
// markers, text sprites, particle fields and sky shader are declared runtime effects.
export function finalizeSiteGeometry(scene){
 if(!source)return;
 const converted=new Map(),physical=[],unconverted=[];
 scene.traverse(o=>{
  if(!o.isMesh||o.userData.printed)return;   // printed labels and markers are surface decals, not construction
  const mats=Array.isArray(o.material)?o.material:[o.material];
  if(!mats.some(m=>m.isMeshStandardMaterial||m.isMeshPhysicalMaterial))return;
  if(!o.geometry.userData.blender){
   let g;
   if(o.name==='Illustrative distant ridgeline')g=fit(siteConstructionGeometry('RIDGE'),new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position));
   else {
    const key=o.geometry.uuid+(Array.isArray(o.material)?'-faces':'');
    if(!converted.has(key))converted.set(key,authoredConstruction(o.geometry,{sixFaces:Array.isArray(o.material)}));
    g=converted.get(key);
   }
   o.geometry=g;
  }
  physical.push(o);if(!o.geometry.userData.blender)unconverted.push({name:o.name||'(unnamed)',type:o.geometry.type,vertices:o.geometry.attributes.position.count,sources:o.geometry.userData.unconvertedSourceTypes});
 });
 scene.userData.blenderCoverage={physicalMeshes:physical.length,authoredPhysicalMeshes:physical.length-unconverted.length,unconverted,
  runtimeEffects:['Flow particles and path overlays','Status/light markers','Text sprites and UI','Sky shader','Heat/cloud particle fields']};
}
