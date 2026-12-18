import {describe,it,expect} from 'vitest';
// @ts-expect-error Node builtins supplied by Vitest.
import {readFileSync} from 'node:fs';
import {gltfLoader} from './gltf-loader.js';
import {campusRoadPlan} from './campus-road-plan.js';
import {campusLandscapePlan,groundFootprint,groundMesh,groundOutline,groundTop,GROUND_SHAPES} from './campus-landscape-plan.js';
// the compound's growth south in each campus size (campus-layout.js F.dzS), with the road plan each one gets
const variants=[{name:'default',gensets:20},{name:'1 GW',extra:7,perCol:3,cols:3,gensets:400,hallX1:310,dx:80,dzN:-48,dzS:48,hallZ:[-190,80],grid:{xPitch:400,zPitch:160,avenue0:670,len:340,depth:130}},
 {name:'5 GW',extra:8,perCol:3,cols:3,gensets:2000,hallX1:470,dx:240,dzN:-72,dzS:72,hallZ:[-195,85],grid:{xPitch:560,zPitch:170,avenue0:830,len:500,depth:140}}];
describe('campus planting plan',()=>{
 it('keeps every lawn inside its plot, clear of the paving and of the other lawns',()=>{
  for(const options of variants){
   const dzS=(options as any).dzS||0,land=campusLandscapePlan({S:(z:number)=>z+dzS}),roads=campusRoadPlan(options as any);
   expect(land.beds.length).toBeGreaterThanOrEqual(8);
   for(const b of land.beds){
    const plot=land.plots.find((q:any)=>q.id===b.plot)!;
    for(const [x,z] of groundFootprint(b)){
     expect(Math.abs(x-plot.x)<=plot.w/2+1e-6&&Math.abs(z-plot.z)<=plot.d/2+1e-6,`${options.name}: ${b.plot} lawn leaves its plot at ${x},${z}`).toBe(true);
     expect(roads.paved(x,z,1),`${options.name}: ${b.plot} lawn reaches the paving`).toBe(false);
     for(const other of land.beds)if(other!==b)expect(groundTop(other,x,z),`${options.name}: two lawns overlap at ${x},${z}`).toBe(-Infinity);
    }
   }
   // a mound stands inside a lawn, its rim under the lawn's surface, so no edge of it shows
   for(const m of land.mounds)for(const [x,z] of groundFootprint(m)){
    const lawn=Math.max(...land.beds.map((b:any)=>groundTop(b,x,z)));
    expect(lawn,`${options.name}: mound rim outside a lawn at ${x},${z}`).toBeGreaterThan(m.y);
   }
  }
 });
 it('plants the trees in loose groups on the lawns, none on a mound or within a crown of another',()=>{
  const land=campusLandscapePlan();
  expect(land.trees.length).toBeGreaterThan(60);
  for(const t of land.trees){
   expect(land.beds.some((b:any)=>groundTop(b,t.x,t.z)>0),'tree off the lawns').toBe(true);
   expect(t.y).toBeGreaterThan(-.07);expect(t.y).toBeLessThan(1);
   for(const o of land.trees)if(o!==t)expect(Math.hypot(o.x-t.x,o.z-t.z)).toBeGreaterThanOrEqual(5.5);
  }
  // not rows: no four trees of a plot share a line east-west or north-south
  for(const plot of land.plots){
   const inPlot=land.trees.filter((t:any)=>Math.abs(t.x-plot.x)<=plot.w/2&&Math.abs(t.z-plot.z)<=plot.d/2);
   if(plot.id==='front')continue;   // the strip by the car park is one tree deep
   for(const t of inPlot)expect(inPlot.filter((o:any)=>Math.abs(o.z-t.z)<.4).length,`${plot.id}: trees in a row`).toBeLessThan(4);
  }
 });
 it('is the shape of the Blender-authored ground modules',async()=>{
  const b=readFileSync(new URL('../../public/models/site-construction.glb',import.meta.url));
  const g=await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  for(const [kind,G] of Object.entries(GROUND_SHAPES) as [string,any][])for(let shape=0;shape<G.phases.length;shape++){
   const mesh=g.scene.getObjectByName(`${kind}_${shape}`) as any;
   expect(mesh,`${kind}_${shape} in site-construction.glb`).toBeDefined();
   const p=mesh.geometry.attributes.position,own=groundMesh(kind,shape).vertices,outline=groundOutline(kind,shape);
   // every vertex of the module is a vertex of the plan's own mesh, and the two are the same size
   mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox;
   expect(box.max.y).toBeCloseTo(1,3);expect(box.min.y).toBeCloseTo(-.35,3);
   expect(Math.max(...outline.map((q:number[])=>Math.abs(q[0])))).toBeCloseTo(1,6);expect(Math.max(...outline.map((q:number[])=>Math.abs(q[1])))).toBeCloseTo(1,6);
   let far=0;
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    far=Math.max(far,Math.min(...own.map((v:number[])=>Math.hypot(v[0]-x,v[1]-y,v[2]-z))));
   }
   expect(far,`${kind}_${shape}: module vertex off the plan's mesh`).toBeLessThan(2e-3);
  }
 });
});
