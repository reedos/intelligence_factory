// Pure, representative circulation plan. No renderer or browser dependencies.
export const containsPlan=(r,x,z,margin=0)=>x>=r.x0-margin&&x<=r.x1+margin&&z>=r.z0-margin&&z<=r.z1+margin;
// dx, dzN and dzS are the compound's growth east, north and south (campus-layout.js F.dx, F.dzN, F.dzS), hallZ the
// detailed halls' centers and grid the expansion grid (F.expansion); left out, they give the layout drawn around the
// old 260 × 90 m halls.
export function campusRoadPlan({extra=0,perCol=2,cols=0,hallX1=230,nHalls=2,batteryYard=false,gensets=0,dx=0,dzN=0,dzS=0,hallZ=[-170,60],grid=null}={}) {
 const segments=[],destinations=[];
 const E=x=>x+dx,N=z=>z+dzN,S=z=>z+dzS;
 const G=grid||{xPitch:320,zPitch:120,avenue0:E(590),len:260,depth:90};
 const z0=-55-(perCol-1)*G.zPitch/2,zNorth=z0-G.zPitch/2,zSouth=z0+(perCol-1)*G.zPitch+G.zPitch/2;
 const publicZ=extra?Math.max(S(380),zSouth+45):S(380),publicEast=Math.max(4400,G.avenue0+cols*G.xPitch+500);
 const add=(id,a,b,width=14)=>segments.push({id,a,b,width});
 const terminal=(id,p,kind)=>destinations.push({id,p,kind});
 add('public road',[-4400,publicZ],[publicEast,publicZ],16);
 terminal('west public continuation',[-4400,publicZ],'offsite');terminal('east public continuation',[publicEast,publicZ],'offsite');
 add('staffed entrance',[-110,publicZ],[-110,-55]);
 // the spine runs on west past the battery loop to end at the substation's gate (12/18/2026; until then a spur left
 // the battery loop 25 m south of the spine and doubled back to the gate)
 add('main spine',[-445,-55],[E(450),-55]);
 // The loop south of the spine goes round the second hall. A campus with one hall has no road there (12/18/2026; until
 // then the loop ran round the empty plot): the east road stops at the spine, or runs on as far as the south generator
 // yard's gate where the campus has one, and turns in.
 const lone=nHalls<2,southYard=gensets>20;
 if(!lone)add('south service loop',[-110,S(130)],[E(262),S(130)]);
 add('east service loop',[E(262),lone?(southYard?38:-55):S(130)],[E(262),N(-235)]);
 add('north plant loop',[E(262),N(-235)],[E(450),N(-235)]);
 add('outer plant loop',[E(450),N(-235)],[E(450),-55]);
 // one road from the spine to the battery pad, turning in at its gate (12/18/2026; until then a loop ran round the pad)
 add('battery pad road',[-360,-55],[-360,77],14);
 add('substation gate',[-445,-55],[-445,-65],12);terminal('substation gate',[-445,-65],'yard');
 add('battery pad entry',[-360,77],[-345,77],10);terminal('battery pad',[-345,77],'yard');
 for(const cz of hallZ.slice(0,nHalls)){
  add(`hall loading ${cz}`,[E(262),cz-12],[hallX1+8,cz-12],14);
  terminal(`hall loading ${cz}`,[hallX1+8,cz-12],'dock');
 }
 if(batteryYard){add('backup battery entry',[E(262),-154],[E(277.5),-154],12);terminal('backup battery yard',[E(277.5),-154],'yard');}
 if(gensets){
  add('generator entry',[E(262),-187],[E(273),-187],12);terminal('generator yard',[E(273),-187],'yard');
  if(gensets>20){add('south generator entry',[E(262),38],[E(273),38],12);terminal('south generator yard',[E(273),38],'yard');}
  add('fuel entry',[E(450),-103],[E(418),-103],12);terminal('fuel yard',[E(418),-103],'yard');
 }
 const expanded=[];
 if(extra){
  add('expansion connector',[E(450),-55],[G.avenue0,-55]);
  for(let c=0;c<=cols;c++)add(`expansion avenue ${c}`,[G.avenue0+c*G.xPitch,zNorth],[G.avenue0+c*G.xPitch,zSouth],12);
  for(let r=0;r<=perCol;r++)add(`expansion cross street ${r}`,[G.avenue0,zNorth+r*G.zPitch],[G.avenue0+cols*G.xPitch,zNorth+r*G.zPitch],12);
  for(let i=0;i<extra;i++)expanded.push({x:G.avenue0+G.xPitch/2+Math.floor(i/perCol)*G.xPitch,z:z0+(i%perCol)*G.zPitch,len:G.len,depth:G.depth});
 }
 const rects=segments.map(s=>{
  const r={id:s.id,x0:Math.min(s.a[0],s.b[0])-s.width/2,x1:Math.max(s.a[0],s.b[0])+s.width/2,z0:Math.min(s.a[1],s.b[1])-s.width/2,z1:Math.max(s.a[1],s.b[1])+s.width/2};
  // A service spur hands over at the actual yard/dock edge. Do not extend its
  // end-cap half a carriageway into transformers, platforms or parked cars.
  for(const end of [s.a,s.b])if(destinations.some(d=>d.p[0]===end[0]&&d.p[1]===end[1])){
   if(s.a[0]!==s.b[0])r[end[0]===Math.min(s.a[0],s.b[0])?'x0':'x1']=end[0];
   else r[end[1]===Math.min(s.a[1],s.b[1])?'z0':'z1']=end[1];
  }else{
   // ending on a narrower road, the cap stops at that road's far kerb (no nub of asphalt past it)
   const along=s.a[0]!==s.b[0]?0:1;
   const cross=segments.find(t=>t!==s&&(t.a[0]!==t.b[0]?0:1)!==along&&t.width<s.width&&t.a[along]===end[along]&&end[1-along]>=Math.min(t.a[1-along],t.b[1-along])&&end[1-along]<=Math.max(t.a[1-along],t.b[1-along]));
   if(cross){const low=end[along]===Math.min(s.a[along],s.b[along]);r[(along?'z':'x')+(low?'0':'1')]=end[along]+(low?-1:1)*cross.width/2;}
  }
  return r;
 });
 // Where two carriageways meet. A junction is a point of the plan, not a pad: the kerb returns that give the
 // service truck its swept-body clearance are the rounded corners worked out below (12/18/2026; until then each
 // junction carried a 26 m square apron, which drew every crossing as a stepped block).
 const junctions=[];
 for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
  const a=segments[i],b=segments[j];if(!!(a.b[0]-a.a[0])===!!(b.b[0]-b.a[0]))continue;
  const h=a.a[1]===a.b[1]?a:b,v=h===a?b:a,x=v.a[0],z=h.a[1];
  if(x<Math.min(h.a[0],h.b[0])||x>Math.max(h.a[0],h.b[0])||z<Math.min(v.a[1],v.b[1])||z>Math.max(v.a[1],v.b[1]))continue;
  if(junctions.some(p=>p.x===x&&p.z===z))continue;
  junctions.push({x,z,width:[h.width,v.width]});
 }
 // Parking is part of the paved union, so its entrance cannot be sealed by curb. The car park opens onto the entrance
 // road along its west side (12/18/2026; until then it stood 23 m off the road at the end of a short road of its own).
 const lot={id:'parking lot',x0:-103,x1:80,z0:S(140),z1:S(200)};rects.push(lot);
 const xs=[...new Set(rects.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b),zs=[...new Set(rects.flatMap(r=>[r.z0,r.z1]))].sort((a,b)=>a-b);
 const filled=zs.slice(0,-1).map((z,j)=>xs.slice(0,-1).map((x,i)=>rects.some(r=>containsPlan(r,(x+xs[i+1])/2,(z+zs[j+1])/2))));
 // ---- rounded corners ----
 // The union of the carriageway rectangles has only square corners. Each one is rounded, as a paved road's kerb is:
 //   an inside corner (grass reaching into a junction) is filled with a kerb return: 9 m where campus roads meet,
 //   12 m at the public road, 5 m at the car park's throat;
 //   a bend (two roads ending on each other) is one piece: the outer kerb follows the inner return from the same
 //   center, so the road keeps its width round the bend;
 //   the car park's corners take 5 m, and a road that hands over to a yard, a dock or the map's edge keeps its
 //   square end.
 // Corners that share a straight edge share its length. Representative radii, not a design.
 const nx=xs.length-1,nz=zs.length-1,at=(i,j)=>i>=0&&j>=0&&i<nx&&j<nz&&filled[j][i];
 const cornerAt=new Map(),corners=[];
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const q=[[1,1,at(i,j)],[-1,1,at(i-1,j)],[1,-1,at(i,j-1)],[-1,-1,at(i-1,j-1)]],n=q.filter(c=>c[2]).length;
  if(n!==1&&n!==3)continue;
  const [sx,sz]=q.find(c=>c[2]===(n===1));           // the one paved quadrant (outside corner) or the one open (inside)
  // p: the corner's radius (a bend's two corners share one); off: what a bend's outer corner adds to it along each edge
  const c={x:xs[i],z:zs[j],sx,sz,convex:n===1,i,j,p:null,off:{h:0,v:0},edges:[]};corners.push(c);cornerAt.set(`${i},${j}`,c);
 }
 // a mouth: the end edge a destination sits on (the asphalt hands over to a yard, a dock or the road beyond the map)
 const atMouth=(x,z)=>destinations.some(d=>(Math.abs(x-d.p[0])<.01&&Math.abs(z-d.p[1])<8.01)||(Math.abs(z-d.p[1])<.01&&Math.abs(x-d.p[0])<8.01));
 const onLot=c=>containsPlan(lot,c.x,c.z,.01),mouth=c=>atMouth(c.x,c.z);
 // each corner's two straight edges, to the next corner along the boundary (h: the edge runs east-west)
 const edges=[];
 for(const c of corners)for(const [di,dj] of [[c.sx,0],[0,c.sz]]){
  let i=c.i+di,j=c.j+dj;while(i>=0&&i<=nx&&j>=0&&j<=nz&&!cornerAt.has(`${i},${j}`)){i+=di;j+=dj;}
  const o=cornerAt.get(`${i},${j}`);if(!o)continue;
  if(c.i<o.i||c.j<o.j){const e={a:c,b:o,h:!!di,len:Math.abs(xs[o.i]-xs[c.i])+Math.abs(zs[o.j]-zs[c.j])};edges.push(e);c.edges.push(e);o.edges.push(e);}
 }
 const want=c=>c.convex?(mouth(c)?0:onLot(c)?5:4):Math.abs(c.z-publicZ)<8.5?12:onLot(c)?5:9;
 // a bend: an outside corner with the inside corner a road's width in from it, open to the same quarter
 let bends=[];
 for(const c of corners)if(c.convex&&!mouth(c)&&!onLot(c)){
  const o=corners.find(o=>!o.convex&&!o.bend&&o.sx===c.sx&&o.sz===c.sz&&(o.x-c.x)*c.sx>7&&(o.x-c.x)*c.sx<21&&(o.z-c.z)*c.sz>7&&(o.z-c.z)*c.sz<21);
  if(!o)continue;
  const wx=Math.abs(o.x-c.x),wz=Math.abs(o.z-c.z);
  if(c.edges.length<2||c.edges.some(e=>e.len<(e.h?wx:wz)))continue;      // no room for the road's own width: stays square
  const b={outer:c,inner:o,wx,wz};c.bend=o.bend=b;c.off={h:wx,v:wz};bends.push(b);
 }
 const unbend=b=>{b.outer.bend=b.inner.bend=null;b.outer.off={h:0,v:0};bends=bends.filter(x=>x!==b);};
 for(let round=0;round<6;round++){
  for(const c of corners)c.p={r:want(c)};
  for(const b of bends)b.outer.p=b.inner.p;       // one radius for the pair: the inner return's
  for(let pass=0;pass<12;pass++){
   let moved=false;
   for(const e of edges){
    const avail=Math.max(0,e.len-(e.h?e.a.off.h+e.b.off.h:e.a.off.v+e.b.off.v)),A=e.a.p,B=e.b.p;
    if(A.r+B.r<=avail+1e-9)continue;
    moved=true;
    if(A.r<=avail/2)B.r=avail-A.r;else if(B.r<=avail/2)A.r=avail-B.r;else A.r=B.r=avail/2;
   }
   if(!moved)break;
  }
  // two bends too close for both roads' widths: the later one stays square, and the radii are shared out again
  const tight=bends.filter(b=>b.outer.edges.some(e=>e.len-(e.h?e.a.off.h+e.b.off.h:e.a.off.v+e.b.off.v)<-1e-9));
  if(!tight.length)break;
  unbend(tight.at(-1));
 }
 for(const c of corners)if(!c.bend||!c.convex){c.p.r=Math.floor(c.p.r*100+1e-6)/100;if(c.p.r<.6)c.p.r=0;}
 // What the corners become, each with (x, z) its square corner on the old outline and (cx, cz) its arc's center:
 //   round:  the quarter disc that stays of an outside corner's r x r square;
 //   fillet: what a kerb return adds outside an inside corner (its square less the quarter disc);
 //   bend:   the quarter ring from the inner return (radius ri) to the outer kerb (semi-axes rx, rz: the inner radius
 //           plus each road's width), inside the box from the outer corner to the center.
 const piece=c=>({x:c.x,z:c.z,cx:c.x+c.sx*c.p.r,cz:c.z+c.sz*c.p.r,r:c.p.r,sx:c.sx,sz:c.sz});
 const rounds=corners.filter(c=>c.convex&&!c.bend&&c.p.r>0).map(piece),fillets=corners.filter(c=>!c.convex&&!c.bend&&c.p.r>0).map(piece);
 const bendPieces=bends.map(({outer:o,inner:i,wx,wz})=>{const r=i.p.r;return {x:o.x,z:o.z,sx:o.sx,sz:o.sz,cx:i.x+i.sx*r,cz:i.z+i.sz*r,ri:r,rx:wx+r,rz:wz+r,wx,wz};});
 const inSquare=(p,x,z)=>(x-p.x)*p.sx>=0&&(x-p.cx)*p.sx<=0&&(z-p.z)*p.sz>=0&&(z-p.cz)*p.sz<=0;
 // is this point on the paving? (the rectangles, less the cut corners, plus the kerb returns)
 const paved=(x,z,margin=0)=>{
  for(const b of bendPieces)if(inSquare(b,x,z))return ((x-b.cx)/(b.rx+margin))**2+((z-b.cz)/(b.rz+margin))**2<=1&&Math.hypot(x-b.cx,z-b.cz)>=b.ri-margin;
  for(const p of rounds)if(inSquare(p,x,z))return Math.hypot(x-p.cx,z-p.cz)<=p.r+margin;
  for(const p of fillets)if(inSquare(p,x,z)&&Math.hypot(x-p.cx,z-p.cz)>=p.r-margin)return true;
  return rects.some(r=>containsPlan(r,x,z,margin));
 };
 const cut=(t,h)=>{
  if(h.x1<=t.x0||h.x0>=t.x1||h.z1<=t.z0||h.z0>=t.z1)return [t];
  const out=[],z0=Math.max(t.z0,h.z0),z1=Math.min(t.z1,h.z1);
  if(h.z0>t.z0)out.push({x0:t.x0,x1:t.x1,z0:t.z0,z1:h.z0});
  if(h.z1<t.z1)out.push({x0:t.x0,x1:t.x1,z0:h.z1,z1:t.z1});
  if(h.x0>t.x0)out.push({x0:t.x0,x1:h.x0,z0,z1});
  if(h.x1<t.x1)out.push({x0:h.x1,x1:t.x1,z0,z1});
  return out;
 };
 let tiles=[];const edgeCells=[];
 for(let j=0;j<nz;j++){
  // Merge adjacent cells in each row: no coplanar stacked road slabs at junctions.
  let start=-1;
  for(let i=0;i<=nx;i++){
   const hit=i<nx&&filled[j][i];
   if(hit&&start<0)start=i;
   if(!hit&&start>=0){tiles.push({x0:xs[start],x1:xs[i],z0:zs[j],z1:zs[j+1]});start=-1;}
  }
  for(let i=0;i<nx;i++)if(filled[j][i]){
   const list=[];
   if(!filled[j-1]?.[i])list.push([xs[i],zs[j],xs[i+1],zs[j]]);
   if(!filled[j+1]?.[i])list.push([xs[i],zs[j+1],xs[i+1],zs[j+1]]);
   if(!filled[j][i-1])list.push([xs[i],zs[j],xs[i],zs[j+1]]);
   if(!filled[j][i+1])list.push([xs[i+1],zs[j],xs[i+1],zs[j+1]]);
   for(const e of list){
    const x=(e[0]+e[2])/2,z=(e[1]+e[3])/2;
    // Keep terminal mouths open where asphalt hands over to a yard/dock/offsite.
    if(atMouth(x,z))continue;
    edgeCells.push(e);
   }
  }
 }
 // the tiles give up each cut corner's square and each bend's box; `tris` paves what stays of them, and the kerb returns
 for(const p of [...rounds,...bendPieces]){const h={x0:Math.min(p.x,p.cx),x1:Math.max(p.x,p.cx),z0:Math.min(p.z,p.cz),z1:Math.max(p.z,p.cz)};tiles=tiles.flatMap(t=>cut(t,h));}
 // a quarter arc about (cx, cz) from the point level with the center to the point beside it, toward the corner
 const steps=r=>Math.max(8,Math.min(16,Math.ceil(r*.6)));
 const arcPts=(p,rx,rz,n)=>Array.from({length:n+1},(_,k)=>{
  if(!k)return [p.cx-p.sx*rx,p.cz];if(k===n)return [p.cx,p.cz-p.sz*rz];
  const a=(p.sx>0?Math.PI:0)+p.sx*p.sz*Math.PI/2*k/n;return [p.cx+rx*Math.cos(a),p.cz+rz*Math.sin(a)];
 });
 const tris=[],curbArcs=[],fan=(apex,pts)=>{for(let k=1;k<pts.length;k++)tris.push([...apex,...pts[k-1],...pts[k]]);};
 for(const p of rounds){const pts=arcPts(p,p.r,p.r,steps(p.r));fan([p.cx,p.cz],pts);curbArcs.push({kind:'round',inside:false,pts});}
 for(const p of fillets){const pts=arcPts(p,p.r,p.r,steps(p.r));fan([p.x,p.z],pts);curbArcs.push({kind:'fillet',inside:true,pts});}
 for(const b of bendPieces){
  const n=steps(Math.max(b.rx,b.rz)),outer=arcPts(b,b.rx,b.rz,n);curbArcs.push({kind:'bend outer',inside:false,pts:outer});
  if(b.ri>0){
   const inner=arcPts(b,b.ri,b.ri,n);curbArcs.push({kind:'bend inner',inside:true,pts:inner});
   for(let k=1;k<=n;k++)tris.push([...inner[k-1],...outer[k-1],...outer[k]],[...inner[k-1],...outer[k],...inner[k]]);
  }else fan([b.cx,b.cz],outer);
 }
 // Kerbs: the straight runs between corners, each stopping where its corner's arc begins; the arcs are `curbArcs`.
 const curbs=[],key=(x,z)=>`${x},${z}`,cornerXZ=new Map(corners.map(c=>[key(c.x,c.z),c]));
 const reach=(c,horizontal)=>c?c.p.r+(horizontal?c.off.h:c.off.v):0;
 for(const horizontal of [true,false]){
  const lines=new Map();
  for(const e of edgeCells)if((e[1]===e[3])===horizontal){const k=horizontal?e[1]:e[0];if(!lines.has(k))lines.set(k,[]);lines.get(k).push(horizontal?[e[0],e[2]]:[e[1],e[3]]);}
  for(const [k,spans] of lines){
   spans.sort((a,b)=>a[0]-b[0]);
   const runs=[];
   for(const s of spans){
    const last=runs.at(-1),joint=last&&cornerXZ.get(horizontal?key(s[0],k):key(k,s[0]));
    if(last&&last[1]===s[0]&&!joint)last[1]=s[1];else if(!last||last[1]<=s[0])runs.push([...s]);
   }
   for(const [a,b] of runs){
    const a2=a+reach(cornerXZ.get(horizontal?key(a,k):key(k,a)),horizontal),b2=b-reach(cornerXZ.get(horizontal?key(b,k):key(k,b)),horizontal);
    if(b2-a2<.05)continue;
    curbs.push(horizontal?[a2,k,b2,k]:[k,a2,k,b2]);
   }
  }
 }
 const markings=[];
 for(const s of segments){
  const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],len=Math.hypot(dx,dz),horizontal=!!dx;
  for(let d=8;d<len-6;d+=14){
   const x=s.a[0]+dx*d/len,z=s.a[1]+dz*d/len;
   // End each dash before an intersecting perpendicular carriageway. Never
   // stack a second dash pattern or paint straight through a crossroad.
   if(segments.some(t=>t!==s&&!!(t.b[0]-t.a[0])!==horizontal&&containsPlan(rects[segments.indexOf(t)],x,z,5)))continue;
   if(containsPlan(lot,x,z)||junctions.some(p=>Math.abs(p.x-x)<17&&Math.abs(p.z-z)<17))continue;
   markings.push({x,z,w:horizontal?5:.18,d:horizontal?.18:5,road:s.id});
  }
 }
 // Smooth bounded junction turns; sample the actual vehicle path for clearance. Round a bend a vehicle keeps its lane:
 // a quarter turn about the bend's own center, at the radius its lane lies from it.
 const rounded=(path,r)=>{
  const corners=path.slice(0,-1),out=[];
  corners.forEach((b,i)=>{
   const a=corners[(i+corners.length-1)%corners.length],c=corners[(i+1)%corners.length];
   const bend=bendPieces.find(p=>inSquare(p,b[0],b[2]));
   if(bend){
    const rx=Math.abs(b[0]-bend.cx),rz=Math.abs(b[2]-bend.cz),alongX=a[0]!==b[0];
    // tangent where the lane comes level with the center: the angle there, then a quarter turn toward the way out
    const a0=alongX?(b[2]>bend.cz?Math.PI/2:-Math.PI/2):(b[0]>bend.cx?0:Math.PI),a1=alongX?(b[0]>bend.cx?0:Math.PI):(b[2]>bend.cz?Math.PI/2:-Math.PI/2);
    let da=a1-a0;if(da>Math.PI)da-=2*Math.PI;if(da<-Math.PI)da+=2*Math.PI;
    for(let k=0;k<=10;k++){const t=a0+da*k/10;out.push([bend.cx+rx*Math.cos(t),b[1],bend.cz+rz*Math.sin(t)]);}
    return;
   }
   const ab=Math.hypot(b[0]-a[0],b[2]-a[2]),bc=Math.hypot(c[0]-b[0],c[2]-b[2]),d=Math.min(r===10&&((b[0]-a[0])*(c[2]-b[2])-(b[2]-a[2])*(c[0]-b[0]))<0?16:r,ab/3,bc/3);
   const start=[b[0]-(b[0]-a[0])*d/ab,b[1],b[2]-(b[2]-a[2])*d/ab],end=[b[0]+(c[0]-b[0])*d/bc,b[1],b[2]+(c[2]-b[2])*d/bc];
   for(let k=0;k<=10;k++){const t=k/10;out.push([start[0]*(1-t)**2+2*b[0]*t*(1-t)+end[0]*t*t,b[1],start[2]*(1-t)**2+2*b[2]*t*(1-t)+end[2]*t*t]);}
  });out.push([...out[0]]);return out;
 };
 // Every loop keeps to the right. Round the plant loop the cars run on the outer lanes. With two halls a second car
 // loop runs round the south hall on the inner lanes and the trucks round it the other way; with one hall the second
 // car comes up from the car park's forecourt, goes round the plant loop on the inner lanes and back, and the trucks
 // keep to the plant loop's inner lanes (12/18/2026; until then the trucks ran round the battery pad's loop as well).
 const y=.28,ty=.32,plantOut=[[E(258),y,-51],[E(454),y,-51],[E(454),y,N(-239)],[E(258),y,N(-239)],[E(258),y,-51]];
 const carPaths=[lone
  ?[[-106,y,S(155)],[-106,y,-51],[E(266),y,-51],[E(266),y,N(-231)],[E(446),y,N(-231)],[E(446),y,-59],[-114,y,-59],[-114,y,S(185)],[-88,y,S(185)],[-88,y,S(155)],[-106,y,S(155)]]
  :[[-106,y,-51],[E(258),y,-51],[E(258),y,S(126)],[-106,y,S(126)],[-106,y,-51]],plantOut].map(p=>rounded(p,8));
 const truckPaths=[lone
  ?[[E(266),ty,-59],[E(266),ty,N(-231)],[E(446),ty,N(-231)],[E(446),ty,-59],[E(266),ty,-59]]
  :[[E(266),ty,-59],[-114,ty,-59],[-114,ty,S(134)],[E(266),ty,S(134)],[E(266),ty,-59]]].map(p=>rounded(p,10));
 // ---- paint at the junctions ----
 // A bend carries its center dashes round on the arc midway between its kerbs; a T junction gets a stop bar across
 // the approach lane of the road that ends. Representative, as the dashes.
 const paint=[],arm=(x,z,dx,dz)=>rects.some(r=>r!==lot&&containsPlan(r,x+dx*20,z+dz*20));
 for(const b of bendPieces){
  const mx=b.ri+b.wx/2,mz=b.ri+b.wz/2,a0=b.sx>0?Math.PI:0,da=b.sx*b.sz*Math.PI/2,n=Math.max(1,Math.round((mx+mz)/2*Math.PI/2/13));
  for(let k=0;k<n;k++){const a=a0+da*(k+.5)/n;paint.push({kind:'bend dash',x:b.cx+mx*Math.cos(a),z:b.cz+mz*Math.sin(a),w:5,d:.18,ry:Math.atan2(-mz*Math.cos(a)*da,-mx*Math.sin(a)*da)});}
 }
 for(const J of junctions){
  const arms=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dz])=>arm(J.x,J.z,dx,dz));
  if(arms.length!==3)continue;
  const [dx,dz]=arms.find(([ax,az])=>!arms.some(([bx,bz])=>bx===-ax&&bz===-az)),w=dx?J.width[0]:J.width[1],cross=dx?J.width[1]:J.width[0];
  // heading in along the stem is (-dx, -dz); the approach lane lies on that driver's right
  const hx=-dx,hz=-dz,rx=-hz,rz=hx,back=cross/2+3.2;
  paint.push({kind:'stop bar',x:J.x+dx*back+rx*w/4,z:J.z+dz*back+rz*w/4,w:dx?.5:w/2-.7,d:dx?w/2-.7:.5,ry:0});
 }
 // Where a road met these roads until 12/18/2026 (the battery pad's loop, the car park's own road, the loop round a
 // lone hall's empty plot). The street lighting keeps its gaps there (campus.js): the lamps stand as they stood, in
 // this build and in the Unreal one, whose lights are set from the lamps already in its maps.
 const lightGaps=[{x:-250,z:-55},{x:-110,z:S(170)},...(lone?[{x:-110,z:S(130)}]:[])];
 return {representative:true,segments,destinations,junctions,lightGaps,rects,tiles,tris,rounds,fillets,bends:bendPieces,paved,curbs,curbArcs,markings,paint,expanded,carPaths,truckPaths};
}
