// Representative site circulation, not a surveyed layout. Metres, X/Z plan.
// Runtime assembles Blender-authored construction modules into a non-overlapping
// pavement union; the same plan drives markings, vehicle paths and validation.
// The straight carriageway is laid in slabs (BOX), the rounded parts (bends, kerb returns, rounded ends) in the
// plan's triangles (TRI), each module set onto its place with one matrix.
import { SiteBuilder as Builder, hasSiteConstruction, siteConstructionGeometry } from './site-blender-construction.js';
import { THREE, MAT } from '../kit.js';
export {campusRoadPlan,containsPlan} from './campus-road-plan.js';
// A painted line, `y` its height. It lies 3 cm over the paving, which depth needs to tell the two apart from the air.
// It is a single sheet that looks up. Until the third pass (12/23/2026) it was a thin box, and from standing height a box
// is a plank whatever light its sides are given: they stand up out of the road, and its bevel drew a bright outline.
// A phone keeps the box, its sides lit as its top: it has no finer pixels to draw a sheet that thin with, and no shader for it.
const sheet=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
export function paintLine(builder,w,d,x,y,z,ry=0,{mobile=false,mat=MAT.paint}={}){
 if(mobile)builder.box(w,.028,d,mat,x,y-.014,z,ry);else builder.add(sheet,mat,x,y,z,0,ry,0,w,1,d);
 const g=builder.parts.get(mat).at(-1),p=g.attributes.position,n=g.attributes.normal;
 if(mobile){for(let i=0;i<n.count;i++)n.setXYZ(i,0,1,0);return;}
 // for the shader: from the line's middle out to the edge this corner is on, in x and z
 const long=d>=w,ax=long?Math.cos(ry):Math.sin(ry),az=long?-Math.sin(ry):Math.cos(ry),half=Math.min(w,d)/2,out=[];
 for(let i=0;i<p.count;i++){const s=Math.sign((p.getX(i)-x)*ax+(p.getZ(i)-z)*az)*half;out.push(ax*s,az*s);}
 g.setAttribute('aAcross',new THREE.Float32BufferAttribute(out,2));
}
// The paint on a desktop. A flat line 12 cm wide is thinner than a pixel from about twenty meters off at standing height, and it
// broke up into dashes that crawled as the camera moved. So it is never drawn thinner than `min` pixels: the shader moves its
// edges out along the ground, up to `most` times its width, and the paint fades a little as it does. From `far` on (the second
// number, m) it is only what it is, so the views from the air keep their tone.
export const LINE={min:1.3,most:12,far:[120,240],fade:.35};
export function linePaint(){
 const mat=MAT.paint.clone(),view={value:new THREE.Vector4(0,0,1920,1080)},f=v=>Number(v).toFixed(3);
 mat.name='Road paint';mat.userData={...mat.userData,view:view.value};
 mat.onBeforeCompile=shader=>{
  shader.uniforms.uLineView=view;
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
attribute vec2 aAcross; uniform vec4 uLineView; varying float vLine;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vLine = 1.0;
{ vec3 lineA = vec3(aAcross.x, 0.0, aAcross.y), lineL = normalize(vec3(-aAcross.y, 0.0, aAcross.x) + vec3(1e-6)); mat4 lineM = projectionMatrix * modelViewMatrix;
  vec4 p0 = lineM * vec4(position, 1.0), p1 = lineM * vec4(position - 2.0 * lineA, 1.0), p2 = lineM * vec4(position + 0.5 * lineL, 1.0);
  if (min(p0.w, min(p1.w, p2.w)) > 0.1) {
    // how many pixels lie between its two edges, measured square to the line
    vec2 s = (p1.xy / p1.w - p0.xy / p0.w) * 0.5 * uLineView.zw, l = (p2.xy / p2.w - p0.xy / p0.w) * 0.5 * uLineView.zw;
    float grow = clamp(${f(LINE.min)} * length(l) / max(abs(s.x * l.y - s.y * l.x), 1e-4), 1.0, ${f(LINE.most)});
    grow = mix(grow, 1.0, smoothstep(${f(LINE.far[0])}, ${f(LINE.far[1])}, p0.w)); transformed += lineA * (grow - 1.0); vLine = 1.0 / grow;
  } }`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying float vLine;`).replace('#include <color_fragment>',`#include <color_fragment>
diffuseColor.rgb *= mix(1.0, vLine, ${f(LINE.fade)});`);
 };
 mat.customProgramCacheKey=()=>'campus-line-1';
 return mat;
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
// The road and its kerbs go down to the ground: 7 cm of daylight showed under a kerb from the grass beside it.
const ROAD_TOP=.27,KERB_TOP=.3,DOWN=.02;
// `stalls`: more lines to paint, as [w, d, x, z] (the car park's)
export function addCampusRoads(scene,plan,asphalt,{stalls=[],mobile=false}={}){
 const mat=mobile?MAT.paint:linePaint(),paint={mobile,mat};
 const pavement=new Builder(),details=new Builder(),tri=triangle();
 for(const r of plan.tiles)pavement.slab(r.x1-r.x0,ROAD_TOP-DOWN,r.z1-r.z0,asphalt,(r.x0+r.x1)/2,DOWN,(r.z0+r.z1)/2);
 for(const [ax,az,bx,bz,cx,cz] of plan.tris){
  // keep the piece right-handed, so its top stays up: the second and third corners in the order that turns from x to z
  const flip=(bx-ax)*(cz-az)-(bz-az)*(cx-ax)<0;
  _x.set((flip?cx:bx)-ax,0,(flip?cz:bz)-az);_y.set(0,ROAD_TOP-DOWN,0);_z.set((flip?bx:cx)-ax,0,(flip?bz:cz)-az);
  pavement.addM(tri,asphalt,_m.makeBasis(_x,_y,_z).setPosition(ax,(ROAD_TOP+DOWN)/2,az));
 }
 for(const m of plan.markings)paintLine(details,m.w,m.d,m.x,.3,m.z,0,paint);
 for(const m of plan.paint)paintLine(details,m.w,m.d,m.x,.3,m.z,m.ry,paint);
 for(const [w,d,x,z] of stalls)paintLine(details,w,d,x,.3,z,0,paint);
 for(const e of plan.curbs)details.slab(Math.max(.28,Math.abs(e[2]-e[0])),KERB_TOP-DOWN,Math.max(.28,Math.abs(e[3]-e[1])),MAT.concrete,(e[0]+e[2])/2,DOWN,(e[1]+e[3])/2);
 // a kerb round each arc, in short straight lengths
 for(const arc of plan.curbArcs)for(let k=1;k<arc.pts.length;k++){
  const [x0,z0]=arc.pts[k-1],[x1,z1]=arc.pts[k];
  details.box(Math.hypot(x1-x0,z1-z0)+.04,KERB_TOP-DOWN,.28,MAT.concrete,(x0+x1)/2,(KERB_TOP+DOWN)/2,(z0+z1)/2,Math.atan2(z0-z1,x1-x0));
 }
 const road=pavement.build({cast:false});road.name='Continuous campus pavement';scene.add(road);
 const trim=details.build({cast:false});trim.name='Campus road markings and boundary curbs';scene.add(trim);
 if(!mobile)for(const m of trim.children)if(m.material===mat)m.onBeforeRender=renderer=>renderer.getCurrentViewport(mat.userData.view);
 scene.userData.campusRoads=plan;
}
