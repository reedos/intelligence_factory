// Representative site circulation, not a surveyed layout. Metres, X/Z plan.
// Runtime assembles Blender-authored construction modules into a non-overlapping
// pavement union; the same plan drives markings, vehicle paths and validation.
// The straight carriageway is laid in slabs (BOX), the rounded parts (bends, kerb returns, rounded ends) in the
// plan's triangles (TRI), each module set onto its place with one matrix.
import { SiteBuilder as Builder, hasSiteConstruction, siteConstructionGeometry } from './site-blender-construction.js';
import { THREE, MAT } from '../kit.js';
export {campusRoadPlan,containsPlan} from './campus-road-plan.js';
// A painted line, `y` its top. It stands 3 cm over the paving, which depth needs to tell the two apart from the air, and
// from eye level its brown side showed: a plank, not paint. So its sides take their light as the top does (their
// normals look up): from any angle it is one flat white shape, and the ground's lamp light still runs up to its edge.
export function paintLine(builder,w,d,x,y,z,ry=0){
 builder.box(w,.028,d,MAT.paint,x,y-.014,z,ry);
 const n=builder.parts.get(MAT.paint).at(-1).attributes.normal;
 for(let i=0;i<n.count;i++)n.setXYZ(i,0,1,0);
}
// TRI: a right triangle with corners at (x, z) = (0, 0), (1, 0), (0, 1), one unit thick about y = 0.
let nativeTri;
function triangle(){
 if(hasSiteConstruction())return siteConstructionGeometry('TRI');
 if(!nativeTri){
  const p=[[0,0],[1,0],[0,1]],v=[],quad=(a,b,c,d)=>v.push(...a,...b,...c,...a,...c,...d);
  const top=p.map(([x,z])=>[x,.5,z]),bottom=p.map(([x,z])=>[x,-.5,z]);
  v.push(...top[0],...top[2],...top[1],...bottom[0],...bottom[1],...bottom[2]);
  for(let i=0;i<3;i++){const j=(i+1)%3;quad(top[i],top[j],bottom[j],bottom[i]);}
  nativeTri=new THREE.BufferGeometry();nativeTri.setAttribute('position',new THREE.Float32BufferAttribute(v,3));nativeTri.computeVertexNormals();
 }
 return nativeTri;
}
const _m=new THREE.Matrix4(),_x=new THREE.Vector3(),_y=new THREE.Vector3(),_z=new THREE.Vector3();
export function addCampusRoads(scene,plan,asphalt){
 const pavement=new Builder(),details=new Builder(),tri=triangle();
 for(const r of plan.tiles)pavement.slab(r.x1-r.x0,.12,r.z1-r.z0,asphalt,(r.x0+r.x1)/2,.15,(r.z0+r.z1)/2);
 for(const [ax,az,bx,bz,cx,cz] of plan.tris){
  // keep the piece right-handed, so its top stays up: the second and third corners in the order that turns from x to z
  const flip=(bx-ax)*(cz-az)-(bz-az)*(cx-ax)<0;
  _x.set((flip?cx:bx)-ax,0,(flip?cz:bz)-az);_y.set(0,.12,0);_z.set((flip?bx:cx)-ax,0,(flip?bz:cz)-az);
  pavement.addM(tri,asphalt,_m.makeBasis(_x,_y,_z).setPosition(ax,.21,az));
 }
 for(const m of plan.markings)paintLine(details,m.w,m.d,m.x,.3,m.z);
 for(const m of plan.paint)paintLine(details,m.w,m.d,m.x,.3,m.z,m.ry);
 for(const e of plan.curbs)details.slab(Math.max(.28,Math.abs(e[2]-e[0])),.15,Math.max(.28,Math.abs(e[3]-e[1])),MAT.concrete,(e[0]+e[2])/2,.15,(e[1]+e[3])/2);
 // a kerb round each arc, in short straight lengths
 for(const arc of plan.curbArcs)for(let k=1;k<arc.pts.length;k++){
  const [x0,z0]=arc.pts[k-1],[x1,z1]=arc.pts[k];
  details.box(Math.hypot(x1-x0,z1-z0)+.04,.15,.28,MAT.concrete,(x0+x1)/2,.225,(z0+z1)/2,Math.atan2(z0-z1,x1-x0));
 }
 const road=pavement.build({cast:false});road.name='Continuous campus pavement';scene.add(road);
 const trim=details.build({cast:false});trim.name='Campus road markings and boundary curbs';scene.add(trim);
 scene.userData.campusRoads=plan;
}
