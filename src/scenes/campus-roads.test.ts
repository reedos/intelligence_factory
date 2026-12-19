import {describe,it,expect} from 'vitest';
import {campusRoadPlan,containsPlan} from './campus-road-plan.js';
const variants=[{name:'default',gensets:20},{name:'short hall',nHalls:1,hallX1:40,gensets:4},
 // one hall at 100 MW, with the second generator block south of the spine (campus-layout.js, GB300 at 100 MW)
 {name:'100 MW, one hall',nHalls:1,hallX1:268,gensets:40,dx:38,dzN:-48,hallZ:[-190,80]},{name:'Colossus 2',extra:25,perCol:5,cols:5,batteryYard:true},{name:'future campus',extra:58,perCol:7,cols:9,batteryYard:true},{name:'large campus',extra:90,perCol:9,cols:10,batteryYard:true},
 // the compound grown round option C's buildings (campus-layout.js): 340 x 130 m halls at 1 GW, 500 x 140 m two-story buildings at 5 GW
 {name:'1 GW, single-story halls',extra:7,perCol:3,cols:3,gensets:400,hallX1:310,dx:80,dzN:-48,dzS:48,hallZ:[-190,80],grid:{xPitch:400,zPitch:160,avenue0:670,len:340,depth:130}},
 {name:'5 GW, two-story buildings',extra:8,perCol:3,cols:3,gensets:2000,hallX1:470,dx:240,dzN:-72,dzS:72,hallZ:[-195,85],grid:{xPitch:560,zPitch:170,avenue0:830,len:500,depth:140}}];
const overlap=(a:any,b:any)=>Math.min(a.x1,b.x1)>Math.max(a.x0,b.x0)&&Math.min(a.z1,b.z1)>Math.max(a.z0,b.z0);
const on=(p:number[],s:any)=>Math.abs((p[0]-s.a[0])*(s.b[1]-s.a[1])-(p[1]-s.a[1])*(s.b[0]-s.a[0]))<.001&&p[0]>=Math.min(s.a[0],s.b[0])-.001&&p[0]<=Math.max(s.a[0],s.b[0])+.001&&p[1]>=Math.min(s.a[1],s.b[1])-.001&&p[1]<=Math.max(s.a[1],s.b[1])+.001;
describe('campus circulation topology',()=>{
 it('connects every road and destination to the staffed public entrance',()=>{
  for(const options of variants){
   const p=campusRoadPlan(options as any),seen=new Set([0]);let changed=true;
   while(changed){changed=false;for(let i=0;i<p.segments.length;i++)if(!seen.has(i)&&[...seen].some(j=>overlap(p.rects[i],p.rects[j]))){seen.add(i);changed=true;}}
   expect(seen.size,options.name).toBe(p.segments.length);
   for(const s of p.segments)for(const end of [s.a,s.b])expect(p.segments.some(t=>t!==s&&on(end,t))||p.destinations.some(d=>Math.hypot(d.p[0]-end[0],d.p[1]-end[1])<.001),`${options.name}: ${s.id} loose endpoint`).toBe(true);
   for(const d of p.destinations)expect(p.segments.some(s=>on(d.p,s))).toBe(true);
   for(const r of p.rects){
    expect(overlap(r,{x0:-567,x1:-451,z0:-65.05,z1:-64.95}),'road crosses closed substation fence').toBe(false);
    expect(overlap(r,{x0:-439,x1:-357,z0:-65.05,z1:-64.95}),'road crosses closed substation fence').toBe(false);
    expect(overlap(r,{x0:-357.05,x1:-356.95,z0:-235,z1:-65}),'road crosses east substation fence').toBe(false);
   }
   if(options.batteryYard){const entry=p.rects.find(r=>r.id==='backup battery entry')!;expect(entry.x1).toBe(277.5+((options as any).dx||0));expect(entry.x1).toBeLessThan(281+((options as any).dx||0));}
  }
 });
 it('uses a nonoverlapping pavement union and keeps crossroad markings clear',()=>{
  for(const options of variants){
   const p=campusRoadPlan(options as any);
   // Check every pair, but avoid creating an assertion object for each of the
   // many nonoverlapping pairs in the expanded campuses on small CI runners.
   const overlaid:number[][]=[];
   for(let i=0;i<p.tiles.length;i++)for(let j=i+1;j<p.tiles.length;j++)if(overlap(p.tiles[i],p.tiles[j]))overlaid.push([i,j]);
   expect(overlaid,`${options.name}: overlaid asphalt tile pairs`).toEqual([]);
   for(const m of p.markings){
    const horizontal=m.w>m.d;
    const paint={x0:m.x-m.w/2,x1:m.x+m.w/2,z0:m.z-m.d/2,z1:m.z+m.d/2};
    for(let i=0;i<p.segments.length;i++)if(!!(p.segments[i].b[0]-p.segments[i].a[0])!==horizontal)expect(overlap(paint,p.rects[i]),'paint enters a crossroad').toBe(false);
   }
   // Both the car park's side on the entrance road and the main junction have no curb barrier.
   for(const [x,z]of [[-103,170+((options as any).dzS||0)],[-110,-55],[262+((options as any).dx||0),-55]])expect(p.curbs.some(e=>on([x,z],{a:[e[0],e[1]],b:[e[2],e[3]]}))).toBe(false);
  }
 });
 it('keeps vehicle loops entirely paved and expansion streets outside hall envelopes',()=>{
  for(const options of variants){
   const p=campusRoadPlan(options as any);
   for(const [path,halfLength,halfWidth] of [...p.carPaths.map(path=>[path,2.4,1.1] as const),...p.truckPaths.map(path=>[path,5.8,1.45] as const)])for(let i=1;i<path.length;i++)for(let t=0;t<=1;t+=.05){
    const x=path[i-1][0]*(1-t)+path[i][0]*t,z=path[i-1][2]*(1-t)+path[i][2]*t;
    const vx=path[i][0]-path[i-1][0],vz=path[i][2]-path[i-1][2],length=Math.hypot(vx,vz),ux=vx/length,uz=vz/length;
    for(const front of [-halfLength,-halfLength/2,0,halfLength/2,halfLength])for(const side of [-halfWidth,0,halfWidth])expect(p.paved(x+front*ux-side*uz,z+front*uz+side*ux),`vehicle envelope leaves pavement at ${x},${z}`).toBe(true);
    // Straight road portions consistently use right-hand traffic; curved
    // junction samples are covered by the swept-body test above.
    if(length>30){
     const mid=[(path[i][0]+path[i-1][0])/2,(path[i][2]+path[i-1][2])/2];
     const road=p.segments.find(s=>!!(s.b[0]-s.a[0])===!!vx&&containsPlan(p.rects[p.segments.indexOf(s)],mid[0],mid[1]));
     expect(road).toBeDefined();
     const offset=ux?(mid[1]-road!.a[1])*ux:-(mid[0]-road!.a[0])*uz;expect(offset,'right-hand traffic lane').toBeGreaterThan(0);
    }
   }
   for(const hall of p.expanded){
    const envelope={x0:hall.x-hall.len/2-2,x1:hall.x+hall.len/2+2,z0:hall.z-hall.depth/2-4,z1:hall.z+hall.depth/2+4};
    expect(p.rects.some(r=>overlap(r,envelope)),'road intersects expanded hall').toBe(false);
    expect(p.segments.some(s=>s.id.startsWith('expansion avenue')&&Math.abs(s.a[0]-hall.x)<=hall.len/2+30),'hall lacks service access').toBe(true);
   }
  }
 });
 it('rounds every corner: a bend keeps its width, and the laid paving is exactly the plan',()=>{
  for(const options of variants){
   const p=campusRoadPlan(options as any);
   // every bend is one quarter ring about one center, a road's width from the inner return to the outer kerb
   expect(p.bends.length,`${options.name}: bends`).toBeGreaterThanOrEqual(5);
   for(const b of p.bends){expect(b.rx-b.ri).toBeCloseTo(b.wx,6);expect(b.rz-b.ri).toBeCloseTo(b.wz,6);expect(b.ri).toBeGreaterThanOrEqual(0);}
   // kerb returns where campus roads meet, wider ones at the public road; nothing wider than its plan value
   expect(p.fillets.length,`${options.name}: kerb returns`).toBeGreaterThan(12);
   for(const f of p.fillets){expect(f.r).toBeGreaterThanOrEqual(.6);expect(f.r).toBeLessThanOrEqual(12);}
   // the slabs keep clear of every cut corner; the triangles that pave those corners all have area
   const boxes=[...p.rounds,...p.bends].map((c:any)=>({x0:Math.min(c.x,c.cx),x1:Math.max(c.x,c.cx),z0:Math.min(c.z,c.cz),z1:Math.max(c.z,c.cz)}));
   for(const t of p.tiles)for(const b of boxes)expect(overlap(t,b),`${options.name}: a slab lies under a rounded corner`).toBe(false);
   const area=(t:number[])=>Math.abs((t[2]-t[0])*(t[5]-t[1])-(t[3]-t[1])*(t[4]-t[0]))/2;
   for(const t of p.tris)expect(area(t)).toBeGreaterThan(1e-4);
   // slabs and triangles together are the paved area, to within the chord of an arc (points drawn across the compound)
   const sign=(t:number[],x:number,z:number,i:number,j:number)=>(t[j]-t[i])*(z-t[i+1])-(t[j+1]-t[i+1])*(x-t[i]);
   const inTri=(t:number[],x:number,z:number)=>{const a=sign(t,x,z,0,2),b=sign(t,x,z,2,4),c=sign(t,x,z,4,0);return (a>=0&&b>=0&&c>=0)||(a<=0&&b<=0&&c<=0);};
   const laid=(x:number,z:number)=>p.tiles.some((r:any)=>containsPlan(r,x,z))||p.tris.some((t:number[])=>inTri(t,x,z));
   let seed=97;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
   const dx=(options as any).dx||0,dzS=(options as any).dzS||0,dzN=(options as any).dzN||0;
   let wrong=0;
   for(let i=0;i<12000;i++){
    const x=-480+rnd()*(960+dx),z=-300+dzN+rnd()*(720+dzS-dzN);
    if(p.paved(x,z,-.08)&&!laid(x,z))wrong++;
    if(!p.paved(x,z,.08)&&laid(x,z))wrong++;
   }
   expect(wrong,`${options.name}: laid paving differs from the plan`).toBe(0);
   // kerb arcs lie on the paving's edge, and no straight kerb runs through a rounded corner
   for(const arc of p.curbArcs)for(const [x,z] of arc.pts)expect(p.paved(x,z,.02)&&!p.paved(x,z,-.02),`${options.name}: kerb arc off the edge at ${x},${z}`).toBe(true);
   for(const e of p.curbs){const x=(e[0]+e[2])/2,z=(e[1]+e[3])/2;expect(p.paved(x,z,.02)&&!p.paved(x,z,-.02),`${options.name}: kerb off the edge at ${x},${z}`).toBe(true);}
   // paint stays on the asphalt
   for(const m of p.paint)expect(p.paved(m.x,m.z,-.3),`${options.name}: ${m.kind} off the road`).toBe(true);
  }
 });
 it('lays no road round an empty plot or a small pad, and none of its own to the car park',()=>{
  for(const options of variants){
   const p=campusRoadPlan(options as any),o=options as any,ids=p.segments.map((s:any)=>s.id),dx=o.dx||0,dzS=o.dzS||0;
   // the battery pad: one road from the spine that turns in at the pad's gate
   expect(ids.filter((id:string)=>id.startsWith('battery')),o.name).toEqual(['battery pad road','battery pad entry']);
   expect(p.bends.some((b:any)=>b.x===-367&&b.z===82),`${o.name}: the road turns in at the battery pad`).toBe(true);
   expect(p.paved(-250,60),`${o.name}: paving east of the battery pad`).toBe(false);
   // the loop south of the spine only where a second hall stands inside it
   const two=(o.nHalls??2)>1,east=p.segments.find((s:any)=>s.id==='east service loop')!;
   expect(ids.includes('south service loop'),o.name).toBe(two);
   expect(east.a,o.name).toEqual([262+dx,two?130+dzS:o.gensets>20?38:-55]);
   if(!two){
    expect(p.paved(100,130),`${o.name}: paving round the empty plot`).toBe(false);
    // with a south generator yard the east road runs on to its gate and turns in; without one it stops at the spine
    expect(p.paved(262+dx,20),o.name).toBe(o.gensets>20);
    if(o.gensets>20)expect(p.bends.some((b:any)=>b.x===255+dx&&b.z===44),`${o.name}: the road turns in at the generator yard`).toBe(true);
   }
   // the car park opens onto the entrance road: no road of its own, and paving from the road's kerb to the bays
   expect(ids.includes('parking entrance'),o.name).toBe(false);
   for(const x of [-103.5,-95,-81])for(const dz of [142,170,198])expect(p.paved(x,dz+dzS),`${o.name}: car park forecourt at ${x},${dz}`).toBe(true);
   // every vehicle path is a closed loop
   for(const path of [...p.carPaths,...p.truckPaths])expect(path.at(-1),o.name).toEqual(path[0]);
  }
 });
 it('runs the spine straight to the substation gate',()=>{
  const p=campusRoadPlan({gensets:20} as any);
  expect(p.segments.some((s:any)=>s.id==='substation approach')).toBe(false);
  const spine=p.segments.find((s:any)=>s.id==='main spine')!,gate=p.segments.find((s:any)=>s.id==='substation gate')!;
  expect(spine.a).toEqual([-445,-55]);expect(gate.a).toEqual([-445,-55]);expect(gate.b).toEqual([-445,-65]);
  // the gate's own mouth stays open (no kerb across it), and the road is kerbed on both sides up to it
  expect(p.curbs.some((e:number[])=>e[1]===-65&&e[3]===-65)).toBe(false);
  expect(p.paved(-445,-64.9)).toBe(true);expect(p.paved(-445,-66)).toBe(false);
 });
});
