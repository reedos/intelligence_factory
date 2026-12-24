import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { SITES } from '../model/sites';
import { campusFootprint, campusHallCells } from './campus-layout.js';
const DEFAULT_MODEL_H = compute(DEFAULT_SCENARIO).layout.building.height;
let campus:any, native:any, built:any, hall:any, nativeHall:any, builtHall:any;
beforeAll(async()=>{
 const noop=()=>undefined;
 const ctx=new Proxy({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),measureText:(t:string)=>({width:t.length*24}),createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})} as Record<string,unknown>,{get:(t,k:string)=>k in t?t[k]:noop});
 vi.stubGlobal('document',{createElement:()=>({width:1,height:1,getContext:()=>ctx})});
 campus=await import('./campus.js');
 const opts={quality:{mobile:true,shadows:false},model:compute(DEFAULT_SCENARIO)};
 native=campus.build(opts);hall=await import('./hall.js');nativeHall=hall.build(opts);
 const assets=new Map();
 // the cold aisle's own files (hall-aisle-kit.js, hall-rack-fibers.js) are read once they exist
 const optional=['hall-aisle','hall-racks'].filter(name=>existsSync(new URL(`../../public/models/${name}.glb`,import.meta.url)));
 for(const name of ['campus-architecture','campus-catalog','site-construction','hall-finish','campus-transformer','people-hall','people-site','campus-trees-near','campus-trees-far','campus-vehicles',...optional]){
  const b=readFileSync(new URL(`../../public/models/${name}.glb`,import.meta.url));
  assets.set(name,await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''));
 }
 vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async url=>assets.get(url.includes('campus-architecture')?'campus-architecture':url.includes('site-construction')?'site-construction':url.includes('hall-finish')?'hall-finish':url.includes('hall-aisle')?'hall-aisle':url.includes('hall-racks')?'hall-racks':url.includes('campus-transformer')?'campus-transformer':url.includes('people-hall')?'people-hall':url.includes('people-site')?'people-site':url.includes('campus-trees-near')?'campus-trees-near':url.includes('campus-trees-far')?'campus-trees-far':url.includes('campus-vehicles')?'campus-vehicles':'campus-catalog'));
 await campus.preload();built=campus.build(opts);await hall.preload();builtHall=hall.build(opts);
},40000);
afterAll(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const paths=(b:any,k:string)=>b[k].map((f:any)=>({cls:f.cls,pts:f.path.curves.map((c:any)=>[c.getPoint(0).toArray(),c.getPoint(1).toArray()])}));
describe('authored Blender campus replaces geometry without changing the engineering',()=>{
 it('preserves all utility paths and hotspot coordinates',()=>{
  for(const k of ['flows','dataFlows','heatFlows'])expect(paths(built,k)).toEqual(paths(native,k));
  for(const k of ['hotspots','dataHotspots','heatHotspots']){
   const old={...native[k]},now={...built[k]};delete old.ops;delete now.ops;expect(now).toEqual(old);
  }
  expect(built.hotspots.ops.pos[1]).toBe(22.4); // mast follows the taller authored office canopy
  expect(native.hotspots.ops.pos[1]).toBe(19.45);
  expect(built.dataHotspots.border).toBeDefined();expect(built.hotspots.security).toBeDefined();
  expect(()=>built.update(4,1/60)).not.toThrow();
 });
 it('keeps the grass shader on the terrain, the meadow and the authored lawns through the palettes and the geometry check',async()=>{
  const kinds=new Map<string,any>();built.scene.traverse((o:any)=>{const k=o.material?.userData?.campusGround;if(k)kinds.set(k.kind,o);});
  expect([...kinds.keys()].sort()).toEqual(['lawn','meadow','terrain']);
  for(const o of kinds.values()){
   expect(o.geometry.userData.blender,o.name).toBeDefined();
   expect(o.material.customProgramCacheKey()).toMatch(/^campus-ground-/);expect(o.material.userData.ifxPalette).toBeUndefined();
  }
  // the terrain and the meadow keep their pictures: the authored plane carries UVs
  expect(kinds.get('terrain').geometry.attributes.uv).toBeDefined();expect(kinds.get('meadow').geometry.attributes.uv).toBeDefined();
  // the blades near a low camera (a desktop's; this build is a phone's): a triangle of the authored plane, stood up by
  // the shader, which the geometry check counts as authored and leaves as it is
  const ground=await import('./campus-ground.js'),site=await import('./site-blender-construction.js');
  const s=new THREE.Scene(),blades=ground.grassBlades(s,{terrainMap:new THREE.Texture(),picture:new THREE.Texture()}).mesh,geo=blades.geometry;
  site.finalizeSiteGeometry(s);
  expect(blades.geometry).toBe(geo);expect(geo.userData.blender).toEqual({asset:'site-construction',module:'PLANE'});expect(geo.index?.count).toBe(3);
  expect(s.userData.blenderCoverage.physicalMeshes).toBe(1);expect(s.userData.blenderCoverage.unconverted).toEqual([]);
 });
 it('parks the catalog\u2019s car on a desktop, headlamps off, in muted paints; a phone keeps the box car',()=>{
  const desk=campus.build({quality:{mobile:false,shadows:true},model:compute(DEFAULT_SCENARIO)});
  const cars=desk.scene.getObjectByName('Parked cars'),boxes=built.scene.getObjectByName('Parked cars');
  expect(cars).toBeDefined();expect(boxes).toBeDefined();
  // the same stalls are taken on both
  expect(cars.children[0].count).toBe(boxes.children[0].count);expect(cars.children[0].count).toBeGreaterThan(40);
  let tris=0,boxTris=0;
  for(const m of cars.children){
   expect(m.geometry.userData.blender,m.name).toEqual({asset:'campus-catalog',part:'CAR'});
   tris+=(m.geometry.index?m.geometry.index.count:m.geometry.attributes.position.count)/3;
   // parked: nothing on the car is lit
   const e=m.geometry.attributes.ifxEmissive;if(e)for(let i=0;i<e.count;i++)expect(e.getX(i)+e.getY(i)+e.getZ(i)).toBe(0);
   if(m.material.emissive)expect(m.material.emissive.getHex()).toBe(0);
  }
  for(const m of boxes.children)boxTris+=(m.geometry.index?m.geometry.index.count:m.geometry.attributes.position.count)/3;
  expect(boxTris).toBeLessThan(400);                        // the phone's car is the low-poly one, as before
  expect(tris).toBeGreaterThan(boxTris);expect(tris).toBeLessThan(6000);
  // each car its own paint: several different ones across the lot, none saturated
  const painted=cars.children.find((m:any)=>m.instanceColor);expect(painted).toBeDefined();
  const paints=new Set<string>(),c=new THREE.Color();
  for(let i=0;i<painted.count;i++){painted.getColorAt(i,c);paints.add(c.getHexString());const hsl={h:0,s:0,l:0};c.getHSL(hsl);expect(hsl.s).toBeLessThan(.45);}
  expect(paints.size).toBeGreaterThanOrEqual(5);
  // every car stands on the car park's paving, along its stall, within the stall
  const mx=new THREE.Matrix4();
  for(let i=0;i<painted.count;i++){painted.getMatrixAt(i,mx);const e=mx.elements;expect(e[13]).toBeCloseTo(.27,6);expect(Math.abs(e[0])).toBeLessThan(.06);expect(Math.abs(Math.abs(e[2])-1)).toBeLessThan(.002);}
 });
 it('draws the meadow before every other see-through thing, so what lies on the grass shows from every side',()=>{
  // The meadow writes no depth. Drawn after a glow, a pool, a shade or a route band lying on it, it painted them out,
  // and which came first depended on the side the camera stood on: from the west and north the site hid the flow route
  // bands, the flow beads and the heat-reuse skid that the opening view (from the south-east) has always shown.
  for(const quality of [{mobile:false,shadows:true},{mobile:true,shadows:false}]){
   const b=campus.build({quality,model:compute(DEFAULT_SCENARIO)}),meadow=b.scene.getObjectByName('Feathered campus meadow');
   expect(meadow.material.depthWrite).toBe(false);
   let checked=0;
   b.scene.traverse((o:any)=>{
    if(o===meadow||!(o.isMesh||o.isPoints||o.isLine||o.isSprite)||!o.material)return;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    if(!mats.some((m:any)=>m.transparent))return;
    checked++;expect(o.renderOrder,`${o.name||o.parent?.name||o.type} is drawn after the meadow`).toBeGreaterThan(meadow.renderOrder);
   });
   expect(checked).toBeGreaterThan(20);
  }
 });
 it('keeps the entrance sign the right way up, and gives a desktop the chain-link and the wear but a phone neither',()=>{
  for(const mobile of [false,true]){
   const b=campus.build({quality:{mobile,shadows:!mobile},model:compute(DEFAULT_SCENARIO)}),scene=b.scene;
   // the site's geometry pass once swapped the face for a plane whose picture runs the other way up
   const face=scene.getObjectByName('Entrance sign face'),pos=face.geometry.attributes.position,uv=face.geometry.attributes.uv;
   for(let i=0;i<pos.count;i++){expect(uv.getY(i)).toBe(pos.getY(i)>0?1:0);expect(uv.getX(i)).toBe(pos.getX(i)>0?1:0);}
   expect(face.material.side).toBe(THREE.FrontSide);
   const link=scene.getObjectByName('Fence chain-link'),rails=scene.getObjectByName('Fence rails');let worn=0;
   scene.traverse((o:any)=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.userData?.campusWear)worn++;});
   expect(!!link).toBe(!mobile);expect(!!rails).toBe(!mobile);
   if(mobile)expect(worn).toBe(0);else{
    expect(worn).toBeGreaterThan(20);
    expect((link.geometry.index?link.geometry.index.count:link.geometry.attributes.position.count)/3).toBeLessThan(100);
   }
   expect(scene.userData.blenderCoverage.unconverted.length).toBe(0);
  }
 });
 it('puts the near cars and trucks over every parked and moving one on a desktop, and none on a phone',()=>{
  const desk=campus.build({quality:{mobile:false,shadows:true},model:compute(DEFAULT_SCENARIO)}),near=desk.scene.getObjectByName('Campus vehicles near the camera');
  expect(near).toBeDefined();expect(built.scene.getObjectByName('Campus vehicles near the camera')).toBeUndefined();
  const room=(level:string)=>{let n=0;near.traverse((o:any)=>{if(o.userData.vehicleLevel===level)n+=o.instanceMatrix.count;});return n;};
  const holders=['Parked cars','Moving cars','Moving trucks'].map(name=>desk.scene.getObjectByName(name).children.find((o:any)=>o.isInstancedMesh).count);
  expect(room('near')).toBe(holders[0]+holders[1]+holders[2]);expect(room('mid')).toBe(holders[0]+holders[1]);
  near.traverse((o:any)=>{if(o.isMesh){expect(o.castShadow).toBe(false);expect(o.geometry.userData.blender).toBeDefined();}});
  expect(desk.scene.userData.blenderCoverage.unconverted).toEqual([]);
 });
 // 12/23/2026, the merge of the four ground-level packages. The grass blades, the trees and the shade each hook
 // scene.onBeforeRender, and the blades and the trees each follow the render tier: every one must still run.
 it('runs every ground-level hook before a render, in a fixed order, and tells the blades and the trees the tier',async()=>{
  const {TIERS}=await import('../app/render-quality.js');
  const desk=campus.build({quality:{mobile:false,shadows:true},model:compute(DEFAULT_SCENARIO)}),scene=desk.scene;
  const blades=scene.getObjectByName('Campus grass blades'),over=scene.getObjectByName('Ground shade over the grass blades'),shade=scene.getObjectByName('Ground contact shade and soft shadows');
  expect(blades).toBeDefined();expect(over).toBeDefined();expect(shade).toBeDefined();
  expect(over.material.stencilRef).toBe(blades.material.stencilRef);
  const leafy=()=>{let n=0;scene.traverse((o:any)=>{if(o.userData.treeLevel==='near')n+=o.count;});return n;};
  const camera=new THREE.PerspectiveCamera();
  const render=(x:number,y:number,z:number)=>{camera.position.set(x,y,z);camera.updateMatrixWorld(true);scene.onBeforeRender(null,scene,camera,{stencilBuffer:true});};
  expect(blades.visible).toBe(false);expect(leafy()).toBe(0);
  desk.setRenderTier(TIERS[0]);render(128,1.8,212);                       // the shared "trees" camera, on the east lawn
  // blades shown (ground), leafy trees picked round the camera (trees), then the shade laid over the blades (grounding)
  expect(blades.visible).toBe(true);expect(leafy()).toBeGreaterThan(0);expect(over.visible).toBe(true);
  // a coarse tier: no blades, no leafy trees, no second shade
  desk.setRenderTier(TIERS[2]);render(128,1.8,212);
  expect(blades.visible).toBe(false);expect(leafy()).toBe(0);expect(over.visible).toBe(false);
  desk.setRenderTier(TIERS[1]);render(128,1.8,212);
  expect(blades.visible).toBe(true);expect(leafy()).toBeGreaterThan(0);expect(over.visible).toBe(true);
  // from the air: no blades, so no second shade; the nearest trees are far off
  render(599,274,737);
  expect(blades.visible).toBe(false);expect(over.visible).toBe(false);expect(leafy()).toBe(0);
  // the shade reads the ground with the grass and the trees in: the meadow at 0.08 m, and no blade or tree as ground
  desk.update(0,1/60);
  const pos=shade.geometry.attributes.position,kind=shade.geometry.attributes.aShape,heights=new Set<number>();
  for(let i=0;i<pos.count;i++)if(kind.getX(i)===1)heights.add(+pos.getY(i).toFixed(3));
  expect(heights.has(0.095)).toBe(true);                                   // a standing person's shadow on the meadow, 15 mm up
  expect(over.geometry).toBe(shade.geometry);
 },30000);
 // 12/23/2026, the merge of the second round's four packages: they meet on the same materials, the same tier function
 // and the same cars.
 it('puts the wear over the grit of the concrete on one material, and tells every follower the render tier',async()=>{
  const {TIERS}=await import('../app/render-quality.js');
  const desk=campus.build({quality:{mobile:false,shadows:true},model:compute(DEFAULT_SCENARIO)}),scene=desk.scene,lib=THREE.ShaderLib.physical;
  const both=new Set<any>(),worn=new Set<any>();
  scene.traverse((o:any)=>{if(o.isMesh)for(const m of [].concat(o.material) as any[]){if(m?.userData?.campusWear){worn.add(m);if(m.userData.campusPaving==='concrete')both.add(m);}}});
  expect(both.size).toBe(2);                                               // the kit's two concretes, as the merged static parts wear them
  const compiled=(m:any)=>{const s:any={uniforms:{},vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader};m.onBeforeCompile(s,null);return s;};
  for(const m of both){const s=compiled(m),key=m.customProgramCacheKey();
   for(const mark of ['float pvGrit','vec3(pvSlope.x, 0.0, pvSlope.y)','float wearNear','roughnessFactor + wearRough'])expect(s.fragmentShader).toContain(mark);
   expect(key).toContain('campus-paving');expect(key).toContain('campus-wear');}
  // the one tier function: grass, trees, wear, fence, lamps, vehicles
  const range=compiled([...worn][0]).uniforms.uWearRange.value,link=scene.getObjectByName('Fence chain-link'),lamp=scene.userData.campusLampLight,near=scene.getObjectByName('Campus vehicles near the camera');
  const camera=new THREE.PerspectiveCamera();camera.position.set(-24,1.7,196);camera.updateMatrixWorld(true);desk.nearGround(1);
  const at=(tier:number)=>{desk.setRenderTier(TIERS[tier]);scene.onBeforeRender(null,scene,camera,{stencilBuffer:true});let cars=0;near.traverse((o:any)=>{if(o.isMesh&&o.visible&&o.userData.vehicleLevel!=='far')cars+=o.count;});
   return {blades:scene.getObjectByName('Campus grass blades').visible,wear:range.x>0,link:link.material.visible,lamp:lamp.strength()>0,cars:cars>0};};
  expect(at(0)).toEqual({blades:true,wear:true,link:true,lamp:true,cars:true});
  expect(at(2)).toEqual({blades:false,wear:true,link:true,lamp:false,cars:false});
  expect(at(3)).toEqual({blades:false,wear:false,link:false,lamp:false,cars:false});
  expect(at(1)).toEqual({blades:true,wear:true,link:true,lamp:true,cars:true});
  // the 34.5 kV routes' wide tubes thin out for a camera on the ground, and nothing else of a route does
  const mv=desk.flows.filter((f:any)=>f.cls==='mv'&&f.trail),hv=desk.flows.filter((f:any)=>f.cls==='hv'&&f.trail),opacity=(l:any[])=>[...new Set(l.map((f:any)=>+f.trail.material.opacity.toFixed(3)))];
  desk.nearGround(0,274);expect(opacity(mv)).toEqual([.55]);const line=mv.map((f:any)=>f.mesh.material.opacity);
  desk.nearGround(1,1.7);expect(opacity(mv)).toEqual([.055]);expect(opacity(hv)).toEqual([.55]);expect(mv.map((f:any)=>f.mesh.material.opacity)).toEqual(line);
  desk.nearGround(0,25);expect(opacity(mv)).toEqual([.55]);
  // the two entry canopies of each office light what is under them
  expect(lamp.strips.filter((s:any)=>s.length===7).length).toBe(2*scene.userData.blenderCampusArchitecture.detailedHalls);
  const hand=campus.build({quality:{mobile:true},model:compute(DEFAULT_SCENARIO)}),tube=hand.flows.find((f:any)=>f.cls==='mv'&&f.trail);hand.nearGround(1,1.7);expect(tube.trail.material.opacity).toBe(.55);
 },30000);
 it('cuts the shade under a car to the car that is drawn, and back to the plain car of the catalog at a coarse tier',async()=>{
  const {TIERS}=await import('../app/render-quality.js');
  const desk=campus.build({quality:{mobile:false,shadows:true},model:compute(DEFAULT_SCENARIO)}),scene=desk.scene,shade=scene.getObjectByName('Ground contact shade and soft shadows');
  desk.setRenderTier(TIERS[0]);for(let t=0;t<400&&!shade.userData.grounding?.pieces.feet;t++)desk.update(t/60,1/60);
  // the half lengths of the painted car shadows (aDims.x where aShape.x is about 3) and how many put the cabin off the middle
  const read=()=>{const shape=shade.geometry.attributes.aShape,dims=shade.geometry.attributes.aDims,half=new Set<number>();let off=0;
   for(let i=0;i<shape.count;i++){const k=shape.getX(i);if(k<2.5||k>3.5||dims.getX(i)>4)continue;half.add(+dims.getX(i).toFixed(2));if(Math.abs(k-3)>.01)off++;}return {half:[...half].sort(),off};};
  const near=read();expect(near.half.length).toBe(3);expect(near.half[2]-near.half[0]).toBeGreaterThan(.3);expect(near.off).toBeGreaterThan(0);   // saloon, small SUV, pickup
  desk.setRenderTier(TIERS[2]);desk.update(9,1/60);
  const far=read();expect(far.half.length).toBeLessThanOrEqual(2);expect(far.off).toBe(0);
 },60000);
 it('keeps streetlight poles and their clearance outside road and junction paving',()=>{
  const plan=built.scene.userData.campusRoads;
  expect(plan.streetLightPoles.length).toBeGreaterThan(15);
  for(const pole of plan.streetLightPoles)for(const r of plan.rects){
   const dx=Math.max(r.x0-pole.x,0,pole.x-r.x1),dz=Math.max(r.z0-pole.z,0,pole.z-r.z1);
   expect(Math.hypot(dx,dz),'pole intrudes into paved circulation').toBeGreaterThan(pole.radius+.5);
  }
  for(const [x,z]of [[-350,-64],[-350,-46],[-250,-64],[-250,-46],[-100,-64],[-100,-46],[-121,143]])expect(plan.streetLightPoles.some((p:any)=>p.x===x&&p.z===z)).toBe(false);
  // no pole at any junction (the east loop's moves east with the compound, campus-layout.js F.E)
  for(const pole of plan.streetLightPoles)for(const j of plan.junctions)expect(Math.abs(j.x-pole.x)<14&&Math.abs(j.z-pole.z)<14).toBe(false);
 });
 it('keeps deformed cable surface normals facing out',async()=>{
  const {authoredConstruction}=await import('./site-blender-construction.js');
  const curve=new THREE.LineCurve3(new THREE.Vector3(0,0,0),new THREE.Vector3(0,2,0));
  const geo=authoredConstruction(new THREE.TubeGeometry(curve,32,.1,8,false));
  const p=geo.attributes.position,n=geo.attributes.normal;
  for(let i=0;i<p.count;i++)expect(p.getX(i)*n.getX(i)+p.getZ(i)*n.getZ(i)).toBeGreaterThan(.05);
 });
 it('keeps all six authored exterior faces outward and material order stable',async()=>{
  const {siteConstructionGeometry}=await import('./site-blender-construction.js');
  const geo=siteConstructionGeometry('BOX_SIX_FACES'),p=geo.attributes.position,n=geo.attributes.normal;
  expect(geo.groups).toHaveLength(6);
  const directions=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  for(const [i,g] of geo.groups.entries())for(let v=g.start;v<g.start+g.count;v++){
   expect(p.getX(v)*n.getX(v)+p.getY(v)*n.getY(v)+p.getZ(v)*n.getZ(v)).toBeGreaterThan(.49);
   expect(new THREE.Vector3().fromBufferAttribute(n,v).dot(new THREE.Vector3(...directions[i]))).toBeGreaterThan(.99);
  }
 });
 it('draws every Colossus 2 stage hall with authored exteriors and fits the opening view',()=>{
  for(const stage of [0,3]){
   const model=compute({...SITES.colossus2.scenario,site:'colossus2',stage});
   const b=campus.build({quality:{mobile:true,shadows:false},model});
   expect(model.halls).toBeGreaterThan(2);
   expect(b.scene.userData.campusHallCounts).toEqual({modeled:model.halls,detailed:2,expansion:model.halls-2});
   const expansion=b.scene.getObjectByName('Expanded campus halls');
   expect(expansion.userData.hallCount).toBe(model.halls-2);
   // the hall's finishes share one palette draw (campus-palette.js), not one instanced mesh per finish
   expect(expansion.children.length).toBeGreaterThan(0);
   expect(expansion.children.some((m:any)=>m.material.userData.ifxPalette && m.geometry.attributes.color)).toBe(true);
   for(const m of expansion.children){expect(m.count).toBe(model.halls-2);expect(m.geometry.userData.blender.asset).toBe('campus-architecture');}
   expect(b.scene.userData.blenderCoverage.unconverted).toEqual([]);
   const bounds=new THREE.Box3().setFromObject(expansion);
   expect(b.cinematography.views.campus).toEqual({pos:b.camera.pos,target:b.camera.target,compact:b.camera.compact,portrait:b.camera.portrait});
   for(const [aspect,preset,fov] of [[1.6,b.camera,35],[947/850,b.camera.compact,35],[.55,b.camera.portrait,48]] as const){
    const distance=new THREE.Vector3().fromArray(preset.pos).distanceTo(new THREE.Vector3().fromArray(preset.target));
    expect(distance,'OrbitControls must not clamp the fitted opening view').toBeLessThan(b.camera.max);
    expect(distance,'far plane must include campus beyond the target').toBeLessThan(b.camera.far*.7);
    const camera=new THREE.PerspectiveCamera(fov,aspect,.2,20000);camera.position.fromArray(preset.pos);camera.lookAt(new THREE.Vector3().fromArray(preset.target));camera.updateMatrixWorld(true);
    expect(camera.position.length()).toBeLessThan(b.scene.getObjectByName('Campus sky').geometry.parameters.radius);
    const projected=[];
    for(const point of b.scene.userData.campusOverviewBounds.points){
     const world=new THREE.Vector3(...point);
     expect(camera.position.distanceTo(world),'fog must not hide the framed campus').toBeLessThan(b.scene.fog.near);
     const p=world.project(camera);expect(Math.abs(p.x),`stage${stage} aspect${aspect} ${point}`).toBeLessThan(.98);expect(Math.abs(p.y)).toBeLessThan(.98);projected.push(p);
    }
    // Fit the actual union of occupied campus bounds, not a mostly empty
    // rectangle containing the distant off-campus transmission approach.
    const usedWidth=(Math.max(...projected.map(p=>p.x))-Math.min(...projected.map(p=>p.x)))/2,usedHeight=(Math.max(...projected.map(p=>p.y))-Math.min(...projected.map(p=>p.y)))/2;
    expect(Math.max(usedWidth,usedHeight)).toBeGreaterThan(.75);
   }
  }
 });
 it('retains fixtures at the rear cutaway and supplies real illumination',()=>{
  expect(builtHall.scene.userData.hallCutaway.actualAreaLights).toBe(4);
  const lights:any[]=[];builtHall.scene.traverse((o:any)=>{if(o.isRectAreaLight)lights.push(o);});
  expect(lights).toHaveLength(4);
  for(const light of lights){expect(light.intensity).toBeGreaterThan(0);if(light.name.includes('rear'))expect(light.position.z).toBeLessThan(-17);}
  const fixtures:any[]=[];builtHall.scene.traverse((o:any)=>{if(o.userData.blenderAsset==='LUMINAIRE')fixtures.push(o);});
  expect(fixtures).toHaveLength(2);
  for(const group of fixtures){const bounds=new THREE.Box3().setFromObject(group);expect(bounds.max.z).toBeLessThan(-17);}
 });
 it.each([
   {...DEFAULT_SCENARIO,meterMW:10},
   {...DEFAULT_SCENARIO,meterMW:1000},
   {...DEFAULT_SCENARIO,site:'colossus2',accel:'gb300',cooling:'liquid'},
   {...DEFAULT_SCENARIO,accel:'h100',cooling:'air',power:'dc800'},
 ])('covers scenario variant $accel / $meterMW MW',scenario=>{
  for(const builder of [campus,hall]){
   const model=compute(scenario as any),before=JSON.stringify(model);
   const scene=builder.build({quality:{mobile:true,shadows:false},model}).scene;
   expect(JSON.stringify(model)).toBe(before);
   expect(scene.userData.blenderCoverage.unconverted,JSON.stringify(scenario)).toEqual([]);
  }
 });
 it('covers all hall physical meshes while preserving every route and hotspot',()=>{
  expect(builtHall.scene.userData.blenderCoverage.unconverted).toEqual([]);
  for(const k of ['flows','dataFlows','heatFlows'])expect(paths(builtHall,k)).toEqual(paths(nativeHall,k));
  for(const k of ['hotspots','dataHotspots','heatHotspots'])expect(builtHall[k]).toEqual(nativeHall[k]);
  expect(()=>builtHall.update(4)).not.toThrow();
 });
 it('suppresses native detailed shells and loads finite authored kits',()=>{
  expect(built.scene.getObjectByName('Campus hall 1')).toBeUndefined();
  expect(built.scene.getObjectByName('Blender campus hall 1')).toBeDefined();
  expect(built.scene.getObjectByName('Blender COOLER')).toBeDefined();
  let count=0;built.scene.traverse((o:any)=>{if(!o.isMesh)return;count++;expect(Array.from(o.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);});
  expect(count).toBeGreaterThan(10);
  expect(built.scene.userData.blenderCoverage.unconverted).toEqual([]);
  const bound=new THREE.Box3().setFromObject(built.scene.getObjectByName('Blender campus hall 1'));
  // the single-story ≈100 MW hall (engine.ts BUILDINGS): 13.5 m, its folded portals' crown under the declared cornice
  expect(bound.max.y).toBeLessThan(DEFAULT_MODEL_H+1.41);
 });
});

describe('hall support equipment synchronization',()=>{
 it('keeps four storage and two control racks distinct from GPU racks and exposes fire inspection',()=>{
  expect(builtHall.scene.userData.supportRacks).toEqual({storage:4,control:2,representative:true});
  // every storage and management rack has a feed (12/03/2026: they had none): one cord from the busway over its rear quarter to its roof
  {const P=builtHall.scene.userData.supportRackPower,drops=builtHall.scene.userData.networkPowerFeeds.filter((f:any)=>f.kind==='service-drop');
   expect(P.racks).toBe(6);expect(drops).toHaveLength(6);
   for(const d of drops){expect(d.points[0][1]).toBe(3.5);expect(d.points[1][1]).toBe(2.3);expect(d.points[0][2]).toBeCloseTo(P.busZ,9);expect(d.points[1][0]).toBe(d.points[0][0]);}}
  expect(builtHall.scene.getObjectByName('Storage rack faces').count).toBe(4);
  expect(builtHall.scene.getObjectByName('Control rack faces').count).toBe(2);
  expect(builtHall.dataHotspots.storage).toBeDefined();expect(builtHall.dataHotspots.control).toBeDefined();
  expect(builtHall.heatHotspots.fire).toBeDefined();
  expect(builtHall.scene.userData.blenderCoverage.unconverted).toEqual([]);
  expect(builtHall.scene.userData.hallCutaway.actualAreaLights).toBe(4);
 });
});


describe('hall studio and liquid circuit closure',()=>{
 it('keeps the surrounding stage dark while retaining actual interior lights',()=>{
  const ground=builtHall.scene.getObjectByName('Hall dark studio surround');
  expect(Math.max(ground.material.color.r,ground.material.color.g,ground.material.color.b)).toBeLessThan(.01);
  const lights:any[]=[];builtHall.scene.traverse((o:any)=>{if(o.isRectAreaLight)lights.push(o);});
  expect(lights).toHaveLength(4);expect(lights.every(l=>l.intensity>0)).toBe(true);
 });
 it('keeps every part-camera sightline clear of the restored authored overhead rails and supports',()=>{
  const rails=builtHall.scene.getObjectByName('Hall overhead light rails');
  expect(rails).toBeDefined();builtHall.scene.updateMatrixWorld(true);
  expect(new THREE.Box3().setFromObject(rails).max.y).toBeGreaterThan(7);
  const views=['hotspots','dataHotspots','heatHotspots'].flatMap(layer=>Object.entries(builtHall[layer]).map(([name,p])=>[`${layer}.${name}`,p])) as [string,any][];
  for(const [name,hotspot]of views){
   if(!hotspot.view)continue;
   const a=new THREE.Vector3(...hotspot.view.pos),b=new THREE.Vector3(...hotspot.view.target),delta=b.clone().sub(a);
   for(const offset of [[0,0,0],[.3,0,0],[-.3,0,0],[0,.3,0],[0,-.3,0],[0,0,.3],[0,0,-.3]]){
    const aim=b.clone().add(new THREE.Vector3(...offset)).sub(a);
    const ray=new THREE.Raycaster(a,aim.clone().normalize(),.05,aim.length()-.1);
    expect(ray.intersectObject(rails,true).length,`overhead obstruction in ${name} near ${offset}`).toBe(0);
   }
  }
  // Thin retained structure may cross an overview point; it must not mask
  // a whole selected region. Close inspection above requires all seven rays clear.
  for(const preset of [builtHall.camera,builtHall.camera.compact,builtHall.camera.portrait])for(const [name,hotspot]of views){
   const a=new THREE.Vector3(...preset.pos),target=new THREE.Vector3(...hotspot.pos);
   let obscured=0;
   const direction=target.clone().sub(a).normalize(),right=new THREE.Vector3().crossVectors(direction,new THREE.Vector3(0,1,0)).normalize(),up=new THREE.Vector3().crossVectors(right,direction).normalize();
   for(const x of [-.5,0,.5])for(const y of [-.5,0,.5]){
    const aim=target.clone().addScaledVector(right,x).addScaledVector(up,y).sub(a),ray=new THREE.Raycaster(a,aim.clone().normalize(),.05,aim.length()-.1);
    if(ray.intersectObject(rails,true).length)obscured++;
   }
   expect(obscured,`overview fixture masks ${name}`).toBeLessThan(4);

  }
  const glow:any[]=[];rails.traverse((o:any)=>{if(o.isMesh&&o.material.emissiveIntensity>0)glow.push(o);});
  expect(glow.length).toBeGreaterThan(0);
  const aisleLights=builtHall.scene.children.filter((o:any)=>o.isRectAreaLight&&o.name.startsWith('Aisle light rail'));
  expect(aisleLights).toHaveLength(2);expect(aisleLights.every((o:any)=>o.intensity>0)).toBe(true);
 });
 it('joins facility headers to their separate risers and every secondary loop to CDU and rack outlets',()=>{
  const circuits=builtHall.scene.userData.hallCoolant;
  expect(circuits.facility[0][0]).toEqual([-33,6.2,-16.4]);
  expect(circuits.facility[1][0]).toEqual([-32.2,5.5,-16.4]);
  expect(circuits.secondary).toHaveLength(6*4*2);
  expect(circuits.rackDrops).toHaveLength(6*4*8*2);
  const tcsY=builtHall.scene.userData.hallPlan.tcsY;   // NPS 5/4 headers sit higher since the 10/30/2026 hardware audit
  for(const p of circuits.secondary){expect(p[0][1]).toBe(2.3);expect(p[1][1]).toBe(tcsY);expect(p.at(-1)[0]).toBeGreaterThan(p[0][0]);}
  for(const drop of circuits.rackDrops){
   expect(drop[1][1]).toBe(2.28);
   expect(circuits.secondary.some((rail:number[][])=>{
    const a=rail[1],b=rail[2],p=drop[0];return Math.abs(p[2]-a[2])<1e-8&&p[0]>=a[0]&&p[0]<=b[0]&&p[1]===a[1];
   })).toBe(true);
  }
 });
 it('keeps roof return branches above hot headers and tower motion on the physical elbow',()=>{
  const roofY=built.scene.userData.campusRoof.height-1;
  const roofWarm=built.heatFlows.filter((f:any)=>f.cls==='warm'&&f.path.getPoint(0).y>roofY);
  const roofCool=built.heatFlows.filter((f:any)=>f.cls==='cool'&&f.path.getPoint(0).y>roofY);
  expect(roofWarm.length).toBeGreaterThan(0);
  for(let i=0;i<roofWarm.length;i++){
   const hotTop=roofWarm[i].path.curves.at(-1).getPoint(0).y,coolTop=roofCool[i].path.getPoint(0).y;
   expect(coolTop-hotTop).toBeGreaterThan(.35+.16); // header + crossing branch radii
  }
  const liquid=compute({...DEFAULT_SCENARIO,cooling:'liquid'}),chilled=campus.build({quality:{mobile:true,shadows:false},model:liquid});
  const tz=campusFootprint(liquid).towerRows[0];   // the tower row, north of the compound's growth (campus-layout.js F.N)
  const tower=chilled.heatFlows.find((f:any)=>f.cls==='warm'&&f.path.getPoint(1).distanceTo(new THREE.Vector3(15,9,tz))<1e-6);
  expect(tower).toBeDefined();
  const returnPipe=chilled.heatFlows.find((f:any)=>f.cls==='cool'&&f.path.getPoint(0).distanceTo(new THREE.Vector3(18,.8,tz))<1e-6);
  expect(returnPipe).toBeDefined();
  expect(2.2-returnPipe.path.getPoint(0).y).toBeGreaterThan(.6+.6); // separated at plan crossings
  expect(returnPipe.path.getPoint(0).y-.6).toBeGreaterThan(.15); // clear of plant pad
  expect(tower.path.curves.some((c:any)=>c.getPoint(0).distanceTo(new THREE.Vector3(15,2.2,tz))<1e-6)).toBe(true);
 });
 it('never adds liquid rack drops to the air-cooled H100 rack model',()=>{
  const b=hall.build({quality:{mobile:true,shadows:false},model:compute({...DEFAULT_SCENARIO,accel:'h100',cooling:'air'})});
  expect(b.scene.userData.hallCoolant.secondary).toHaveLength(0);
  expect(b.scene.userData.hallCoolant.rackDrops).toHaveLength(0);
 });
 it('adds a cooled return for each warm-water rooftop row without degenerate flow segments',()=>{
  for(const meterMW of [100,300,5000]){
  const model=compute({...DEFAULT_SCENARIO,cooling:'warm',meterMW}),warm=campus.build({quality:{mobile:true,shadows:false},model}),R=warm.scene.userData.campusRoof;
  const roof=warm.heatFlows.filter((f:any)=>f.cls==='cool'&&f.path.curves.some((c:any)=>c.getPoint(0).y>R.height-1));
  // one cooled return per row of dry coolers on each detailed hall's roof, as many rows as its share of the coolers needs
  expect(roof).toHaveLength(R.coolerRows*Math.min(2,model.halls));
  // a full single-story hall carries its whole share of the dry coolers; a two-story building only part (the card says so)
  if(model.layout.building.stories===1&&campusFootprint(model).hallLen>=200)expect(R.coolersDrawnPerHall).toBeGreaterThanOrEqual(R.coolersPerHall);
  else if(model.layout.building.stories===2)expect(R.coolersDrawnPerHall).toBeLessThan(R.coolersPerHall);
  for(const f of roof)for(const c of f.path.curves)expect(c.getLength()).toBeGreaterThan(0);
  }
 });
});


describe('readable connected site activity',()=>{
 it('connects every expanded hall through conceptual power and fiber distribution without crossing its envelope',()=>{
  const model=compute({...SITES.colossus2.scenario,site:'colossus2',stage:0}),b=campus.build({quality:{mobile:true,shadows:false},model});
  const services=b.scene.userData.campusExpansionServices,F=campusFootprint(model),X=F.expansion,cells=campusHallCells(F).slice(2),extra=model.halls-2;
  expect(services.basis).toContain('not a surveyed');
  for(const kind of ['power','data','cool','warm']){
   const paths=services[kind] as number[][][];
   const contains=(p:number[],a:number[],c:number[])=>new THREE.Line3(new THREE.Vector3(...a),new THREE.Vector3(...c)).closestPointToPoint(new THREE.Vector3(...p),true,new THREE.Vector3()).distanceTo(new THREE.Vector3(...p))<1e-6;
   // Every branch start intersects an earlier trunk; no floating distribution.
   for(let i=1;i<paths.length;i++)expect(paths.slice(0,i).some(path=>path.slice(1).some((p,j)=>contains(paths[i][0],path[j],p)))).toBe(true);
   expect(cells).toHaveLength(extra);
   for(const {x:cx,z} of cells){
    const hl=X.len/2,hd=X.depth/2;
    expect(paths.some(path=>{const p=path.at(-1)!;return Math.abs(p[0]-(cx-hl))<1e-8&&Math.abs(p[2]-(z+({power:0,data:-3,cool:3,warm:6} as any)[kind]))<1e-8;})).toBe(true);
    for(const path of paths)for(let i=1;i<path.length;i++)for(const t of [.1,.5,.9]){
     const p=new THREE.Vector3(...path[i-1]).lerp(new THREE.Vector3(...path[i]),t);
     expect(p.x>cx-hl+.01&&p.x<cx+hl-.01&&p.z>z-hd+.01&&p.z<z+hd-.01).toBe(false);
    }
   }
  }
  const thermal=b.heatFlows.filter((f:any)=>f.group.userData.conceptualExpansion);
  for(const f of thermal){
   const lines=services[f.cls];expect(lines.some((p:number[][])=>{
    const start=(f.cls==='warm'?p.at(-1):p[0])!,end=(f.cls==='warm'?p[0]:p.at(-1))!;
    return f.path.getPoint(0).distanceTo(new THREE.Vector3(...start))<1e-6&&f.path.getPoint(1).distanceTo(new THREE.Vector3(...end))<1e-6;
   })).toBe(true);
  }
  expect(thermal.length).toBe(services.cool.length+services.warm.length);
 });
 it('animates every rack in both directions while sampling only extra particle cores',()=>{
  // the H100 hall draws 144 racks in 800 mm cabinets, 24 a row (hall-slice.js H100_SLICE)
  for(const [mobile,accel,expectedMotion,racks]of [[false,'gb200',54,192],[true,'h100',24,144]] as const){
   const scene=hall.build({quality:{mobile,shadows:false},model:compute({...DEFAULT_SCENARIO,accel})});
   const links=scene.scene.userData.hallFiber.routes.filter((r:any)=>r.kind==='rack-to-leaf');
   expect(links).toHaveLength(racks);
   expect(links.every((r:any)=>r.animated)).toBe(true);
   expect(links.filter((r:any)=>r.particleCores)).toHaveLength(expectedMotion);
   const outbound=scene.dataFlows.filter((f:any)=>f.group.userData.rackFiberUplink);
   const inbound=scene.dataFlows.filter((f:any)=>f.group.userData.rackFiberReturn);
   expect(outbound).toHaveLength(racks);expect(inbound).toHaveLength(racks);
   expect(outbound.filter((f:any)=>f.mesh.count>0)).toHaveLength(expectedMotion);
   expect(inbound.every((f:any)=>f.mesh.count===0)).toBe(true);
   for(let i=0;i<racks;i++){
    expect(outbound[i].path.getPoint(0).distanceTo(inbound[i].path.getPoint(1))).toBeLessThan(1e-6);
    expect(outbound[i].path.getPoint(1).distanceTo(inbound[i].path.getPoint(0))).toBeLessThan(1e-6);
   }
   const batch=scene.flowRibbons.batches.find((b:any)=>b.key==='dataFlows');
   expect(batch.entries.filter((e:any)=>e.flow.group.userData.rackFiberUplink||e.flow.group.userData.rackFiberReturn)).toHaveLength(2*racks);
   scene.flowRibbons.setQuality({halo:false});
   expect(scene.flowRibbons.drawCallsPerVisibleLayer).toBe(1);
   for(const r of links)expect(Math.sign(r.start[2]-r.rack.z)).toBe(accel==='h100'?-r.rack.f:r.rack.f);
   scene.scene.traverse((o:any)=>{if(o.geometry)o.geometry.dispose();});
  }
 }, 60000);   // builds the hall six times: slow on CI runners
 it('animates sampled existing hall power drops and fiber uplinks at their real elevations',()=>{
  const power=builtHall.flows.filter((f:any)=>f.group.userData.rackPowerDrop).flatMap((f:any)=>f.lanePaths.map((path:any)=>({path}))),data=builtHall.dataFlows.filter((f:any)=>f.group.userData.rackFiberUplink);
  expect(power.length).toBeGreaterThanOrEqual(24);expect(data.length).toBeGreaterThanOrEqual(24);
  for(const f of power){expect(f.path.getPoint(0).y).toBe(3.5);expect(f.path.getPoint(1).y).toBe(2.3);expect(f.path.getPoint(0).x).toBe(f.path.getPoint(1).x);}
  for(const f of data){
   expect(f.path.getPoint(0).y).toBeCloseTo(1.333375,6);
   expect(f.path.getPoint(1).y).toBeGreaterThan(1.3);
   expect(f.path.getPoint(1).y).toBeLessThan(2.3);
  }
  const audit=builtHall.scene.userData.hallFiber;
  const links=audit.routes.filter((r:any)=>r.kind==='rack-to-leaf');
  expect(links).toHaveLength(192);expect(links.length).toBe(audit.computeRackCount);
  expect(new Set(links.map((r:any)=>`${r.rack.x}:${r.rack.z}`)).size).toBe(192);
  expect(new Set(links.map((r:any)=>r.end.join(':'))).size).toBe(192);
  expect(links.filter((r:any)=>r.animated)).toHaveLength(data.length);
  for(const route of links){
   // Rack-side risers remain inside the 600 mm cabinet width.
   for(const p of route.points.filter((p:number[])=>p[1]<4.4&&Math.abs(p[2]-route.rack.z)>.3)){
    // Only the compute end, before the overhead leg, belongs to this rack.
    if(Math.abs(p[0]-route.start[0])<.2)expect(Math.abs(p[0]-route.rack.x)).toBeLessThan(.29);
   }
  }
  for(const route of audit.routes){
   expect(Math.max(...route.points.map((p:number[])=>p[1]))).toBeCloseTo(4.55,6);
   // Long overhead runs sit above the 4.32 m tray floor, below its 4.4 m rim.
   for(let i=1;i<route.points.length;i++){
    const a=route.points[i-1],b=route.points[i];
    if(a[1]>4&&Math.abs(a[1]-b[1])<1e-8&&Math.hypot(a[0]-b[0],a[2]-b[2])>1){
     expect(a[1]).toBeCloseTo(4.41,6);   // cables lie on the ladder rungs (fiber-routing.js HALL_RUNWAY.cableY)
    }
   }
   if(!route.animated)continue;
   const f=builtHall.dataFlows.find((f:any)=>f.group.userData.fiberRoute===route.kind&&f.path.getPoint(0).distanceTo(new THREE.Vector3(...route.start))<1e-6);
   expect(f).toBeDefined();
   expect(f.path.getPoint(1).distanceTo(new THREE.Vector3(...route.end))).toBeLessThan(1e-6);
  }
 });
});
