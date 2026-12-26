// Vera Rubin tray. The hardware a visitor sees is the shared Blender model (tools/blender/rubin-tray-kit.py, over NVIDIA's own
// figures of the tray); compute-blender.js puts it in place of the plain stand-ins built here. This builder supplies what is
// laid over it: routes, pins and views, watts, printed marks and the covers' lift, all from the model's own layout
// (rubin-tray-layout.js), so the two cannot drift apart.
import { THREE, MAT, Builder, flow, texMat } from '../kit.js';
import { computeMaterials, finishCompute, boardFinish } from './compute-finish.js';
import { etch } from './package-marks.js';
import { tagHeat, balanceHeat, PART_W } from '../heat.js';
import { FABRICS } from '../model/engine.ts';
import { OSFP_U } from './osfp-size.js';
import { modulePorts } from './lid-labels.js';
import { trayPackage, packageLog } from './gpu-package.js';
import { coolingLift } from './cooling-lift.js';
import { RUBIN_TRAY, RUBIN_GPU, RUBIN_CPU, RUBIN_NIC, RUBIN_DPU, RUBIN_CX9, RUBIN_CENTER_BAYS, RUBIN_SOCAMM, RUBIN_SOCAMM_AT, RUBIN_COLD_PLATES, RUBIN_FRONT, RUBIN_REAR } from './rubin-tray-layout.js';
export { RUBIN_GPU, RUBIN_CPU, RUBIN_NIC, RUBIN_DPU, RUBIN_CX9, RUBIN_CENTER_BAYS, RUBIN_SOCAMM, RUBIN_SOCAMM_AT, RUBIN_COLD_PLATES, RUBIN_FRONT, RUBIN_REAR };
// The viewer's lift: the covers and the cooling under them go up together (tray units).
export const RUBIN_LIFT = RUBIN_TRAY.lift.web;

const length = pts => pts.slice(1).reduce((n, p, i) => n + Math.hypot(...p.map((v, k) => v - pts[i][k])), 0);
const count = (pts, perUnit, lo, hi) => Math.max(lo, Math.min(hi, Math.round(length(pts) * perUnit)));
// How each kind of route is drawn: pulses per unit of length (least, most), speed and size.
const STYLE = {
  dc: [4.5, 4, 22, { speed: .9, size: .03, trail: false }], bus12: [4.5, 4, 14, { speed: .8, size: .025, trail: false }], core: [0, 3, 3, { speed: .35, size: .018, trail: false }],
  nvl: [6, 6, 10, { speed: .9, size: .026, trailR: .009 }], c2c: [4, 5, 5, { speed: .6, size: .022, trailR: .008 }], pcie: [3, 10, 12, { speed: .9, size: .026, trailR: .009 }], serdes: [2.4, 5, 6, { speed: .75, size: .02, trail: false }],
};
// The closed tray's power, plainly: [kind, points], tray units (buildRubin says why).
const SHUT_Y=.21,BAR_END=RUBIN_TRAY.ibc[0][1],both=line=>[-1,1].map(s=>line(s));
const SHUT=[
  ['dc',[[0,.202,-4.72],[0,.202,-4.2],[0,SHUT_Y,-4],[0,SHUT_Y,BAR_END]]],
  ...both(s=>['dc',[[0,SHUT_Y,BAR_END],[s*RUBIN_TRAY.ibc[1][0],SHUT_Y,BAR_END]]]),
  ...both(s=>['bus12',[[s*RUBIN_TRAY.ibc[1][0],SHUT_Y,BAR_END],[s*1.2,SHUT_Y,BAR_END],[s*1.2,SHUT_Y,1.66]]]),
  ['bus12',[[RUBIN_TRAY.ibc[1][0],SHUT_Y,BAR_END],[RUBIN_TRAY.ibc[1][0],SHUT_Y,1.66]]],
  ...both(s=>['bus12',[[0,SHUT_Y,-2.19],[s*1.73,SHUT_Y,-2.19]]]),
  ...both(s=>['bus12',[[0,SHUT_Y,-1.826],[s*.64,SHUT_Y,-1.826]]]),
];
// Material by material: `mirror` what it takes of the soft surroundings, `direct` the share kept of the hard lights' own highlight,
// `tone` a factor on its colour (one a channel, or one for all). The covers stay the darkest, hoses a little softer, mouldings a little glossier.
export const TRAY_BLACKS = {
  'Tray cover black': { mirror: 1.7, direct: .5 }, 'Tray cover black deep': { mirror: 1.2, direct: .5 }, 'Tray plate black': { mirror: 1.7, direct: .45 }, 'Tray hose black': { mirror: 2.3, direct: .9 },
  'Tray fitting black': { mirror: 2.4, direct: .35, rough: .42 }, 'Tray coupler silver': { mirror: .9, direct: .15, tone: .74, rough: .4 }, 'Tray pull tab': { mirror: 1.6 }, 'Tray connector polymer': { mirror: 1.6 },
};
const SKINS = {
  ...TRAY_BLACKS,
  'Tray spring white': { tone: .62 }, 'Tray frame white': { tone: .62 }, 'Tray solder mask': { tone: .5 },
  'Tray memory black': { mirror: 1.2, direct: .5 }, 'GPU die silicon backside': { tone: [2.2, 2.1, 1.8] }, 'Vera die silicon': { tone: [2.5, 2.35, 2] },
};

// The network chips' names, etched on the front of each package beside its lid, where the old model had them.
const chipNames=()=>[...new Set(RUBIN_TRAY.prints.chipName.map(c=>c.text))].map(text=>{const at=RUBIN_TRAY.prints.chipName.filter(c=>c.text===text);
 return etch(`${text} package marking`,text,at[0].size,at.map(c=>({p:[...c.at],n:[0,1,0],up:[0,0,-1]})),{ink:'#aeb4bd'});});

export function buildRubin({quality,model}, {lights,pkgTex,dieTex,nvConnector,trayLidLabels}) {
 const scene=new THREE.Scene();lights(scene,quality);
 const S=new Builder(),N=new Builder(),flows=[],dataFlows=[],heatFlows=[],finish=computeMaterials();
 const gp=RUBIN_GPU,cp=RUBIN_CPU,nic=RUBIN_NIC,F=RUBIN_FRONT,REAR=RUBIN_REAR,top_=RUBIN_TRAY.boardTopY;
 // ---------- the stand-ins ----------
 const rear=REAR.panRearZ,front=F.faceZ,len=front-rear,mid=(front+rear)/2;
 S.box(4.4,.035,len,MAT.galv,0,.0175,mid);
 for(const x of [-2.2,2.2])S.box(.035,.38,len,MAT.galv,x,.19,mid);
 for(const b of RUBIN_TRAY.boards){const y=b.y??top_;S.box(b.w,.025,b.d,MAT.pcb,b.x,y-.0125,b.z);boardFinish(N,finish,b.x,y,b.z,b.w,b.d);}
 for(const s of [-1,1])S.box(1.93,.18,.04,MAT.pcbBlack,s*1.135,.137,RUBIN_TRAY.midplane.z);
 for(const x of RUBIN_TRAY.midplane.housingX)for(const s of [-1,1])S.box(.38,.15,.17,MAT.black,x,.138,RUBIN_TRAY.midplane.z+s*.105);
 const dieTop=texMat(dieTex(),{rough:.22,metal:.3}),labels=new Map();
 const labelMat=label=>{if(!labels.has(label))labels.set(label,texMat(pkgTex(label),{rough:.4}));return labels.get(label);};
 const packageAt=(name,x,z,w,d,label)=>{
  S.box(w,.055,d,MAT.pcbBlack,x,.14,z);
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w*.85,.025,d*.80),[MAT.silicon,MAT.silicon,labelMat(label),MAT.silicon,MAT.silicon,MAT.silicon]);
  mesh.name=name;mesh.position.set(x,.185,z);scene.add(mesh);
 };
 const vrmRow=(x0,z,n,skip)=>{for(let k=0;k<n;k++)if(!skip.includes(k))S.box(.098,.07,.09,MAT.inductor,x0+k*.12,.1225,z);};
 // Rubin GPU: two reticle-size compute dies between two I/O dies, four HBM4 stacks along each long side of the dies:
 // the same package the chip level draws, built from the one descriptor (gpu-package.js), turned a quarter on the board
 // as NVIDIA's superchip render and photo show it (dies along the board, HBM4 at its sides; die and I/O die sizes and
 // spacing representative).
 const PKG=trayPackage('rubin'),pkgLog=packageLog(0.1);
 gp.forEach(([x,z],i)=>{
  const slab=(b,kind,w,h,d,mat,px,py,pz)=>{pkgLog.note(i,kind,w,d,px-x,pz-z);b.box(w,h,d,mat,px,py,pz);};
  slab(S,'substrate',PKG.substrate.w,.055,PKG.substrate.d,MAT.pcbBlack,x,.14,z);
  pkgLog.note(i,'interposer',PKG.interposer.w,PKG.interposer.d,0,0);
  const ip=new THREE.Mesh(new THREE.BoxGeometry(PKG.interposer.w,.035,PKG.interposer.d),MAT.silicon);ip.name=`Rubin GPU ${i+1}`;ip.position.set(x,.185,z);scene.add(ip);
  for(const [list,kind,what] of [[PKG.dies,'die','compute die'],[PKG.io,'iodie','I/O die (as reported)']])for(const D of list){pkgLog.note(i,kind,D.w,D.d,D.x,D.z);
   const die=new THREE.Mesh(new THREE.BoxGeometry(D.w,.015,D.d),[MAT.silicon,MAT.silicon,dieTop,MAT.silicon,MAT.silicon,MAT.silicon]);die.name=`Rubin GPU ${i+1} ${what}`;die.position.set(x+D.x,.21,z+D.z);scene.add(die);}
  for(const h of PKG.hbm)slab(N,'hbm',h.w,.015,h.d,MAT.hbm,x+h.x,.21,z+h.z);
  // the one-piece lid the part ships under, resting on the metal ring
  S.box(.81,.027,.95,MAT.nickel,x,.206,z);
  const inner=Math.abs(x)>1?-Math.sign(x):Math.sign(x);
  vrmRow(x-.36,z-.60,7,[3]);vrmRow(x-.36,z+.60,7,[inner>0?5:1]);});
 cp.forEach(([x,z],i)=>{
  packageAt(`Vera CPU ${i+1}`,x,z,.75,.77,'VERA');
  for(const s of [-1,1])vrmRow(x-.24,z+s*.47,5,[1,3]);
  for(const m of RUBIN_SOCAMM_AT.filter(m=>m.cpu===i)){S.box(RUBIN_SOCAMM.w,.02,RUBIN_SOCAMM.len,MAT.pcb,m.x,.129,z);for(const pz of RUBIN_SOCAMM.pkg.z)S.box(RUBIN_SOCAMM.pkg.w,.035,RUBIN_SOCAMM.pkg.d,MAT.black,m.x,.1565,z+pz);}
 });
 RUBIN_CX9.forEach(([x,z],i)=>packageAt(`ConnectX-9 ${i+1}`,x,z,RUBIN_TRAY.cx9Size,RUBIN_TRAY.cx9Size,'ConnectX-9'));
 packageAt('BlueField-4 DPU',RUBIN_DPU[0],RUBIN_DPU[1],RUBIN_TRAY.dpuSize,RUBIN_TRAY.dpuSize,'BlueField-4');
 for(const [x,z] of RUBIN_TRAY.ibc)S.box(.62,.12,.44,MAT.nickel,x,.16,z);
 for(const s of [-1,1])S.box(.05,.028,4.1,MAT.copper,s*RUBIN_TRAY.bar12X,.102,-1.5);
 S.box(.26,.2,.6,MAT.copper,0,.2,-4.1);
 for(const x of REAR.connectorX)nvConnector(S,N,x,REAR.connectorY,REAR.connectorZ+.13,.5,.22,.26);
 // the cooling's plates and rear couplings, with materials of their own: the layer the viewer lifts (cooling-lift.js)
 const CS=new Builder(),coolMats=new Map(),cm=(m,name)=>{if(!coolMats.has(name))coolMats.set(name,Object.assign(m.clone(),{name:`Cooling layer: ${name}`}));return coolMats.get(name);};
 const plate=cm(MAT.darkSteel,'cover'),coupling=cm(MAT.nickel,'nickel');
 for(const p of RUBIN_COLD_PLATES)CS.box(p.w,.05,p.d,plate,p.x,p.y,p.z);
 for(const x of REAR.manifoldX)CS.cylZ(.075,.1,coupling,x,REAR.couplerY,REAR.couplerZ+.16,24);
 const layer=new THREE.Group();layer.name='Cooling layer';
 for(const m of [...CS.build().children]){m.name=m.material.name;layer.add(m);}
 scene.add(layer);
 // A module seated in every cage: its nose stands proud of the mouth, inside the pull tab, with its MPO receptacle on the
 // face and the lid label on the exposed top (lid-labels.js).
 const lidAt=[],nicPorts=modulePorts(model.accel);
 for(const x of F.cageX)for(const y of F.cageY){
  S.box(F.cageW,F.cageH,F.cageLen-.1,MAT.galv,x,y,F.cageZ-.02);N.box(F.cageW-.01,F.cageH-.01,.015,MAT.black,x,y,F.mouthZ-.03);
  N.box(OSFP_U.w,OSFP_U.h,.12,MAT.nickel,x,y,F.moduleFaceZ-.06);
  for(let k=0;k<nicPorts;k++)N.box(nicPorts>1?.07:.14,.045,.006,MAT.polymer,x+(k-(nicPorts-1)/2)*.09,y,F.moduleFaceZ-.001);
 }
 // The two pairs of E1.S cache drives, right of each bay's cages (RUBIN_FRONT.driveX), and the panel's sockets.
 for(const x of F.driveX)for(const y of F.driveY)S.box(.33,.12,.9,MAT.darkSteel,x,y,F.faceZ-.43);
 for(const x of F.dpuPortX)S.box(.2,.1,.4,MAT.darkSteel,x,F.dpuPortY,F.faceZ-.2);

 // ---------- the routes, from the model's own layout ----------
 const R=RUBIN_TRAY.flows,A=model.accel,coolingFlows=[];
 const nicTrayW=A.nicKW*1000/18,nicW=nicTrayW*4/10,dpuW=nicTrayW*2/10;   // the tray's share of the rack's NIC/DPU power split over four SuperNICs a bay and one DPU counted as two NICs (heat-visual-scale)
 const chipW=2*A.gpuW+A.cpuW,watts={main:2*chipW+2*nicW+dpuW,'chip-0':chipW,'chip-1':chipW,'nic-0':nicW,'nic-1':nicW,dpu:dpuW};
 const sourceW={'heat GPU':['gpu',A.gpuW],'heat Vera':['cpu',A.cpuW],'heat ConnectX-9 bay':['nic-board',nicW],'heat BlueField-4':['dpu',dpuW]};
 // routes that run where a part encloses them, for the audit (tools/flows.mjs): the reason is the part
 const inner=[[-2.2,.05,-3.6,2.2,.09,.0]],bars=[[-.2,.08,-3.8,.2,.15,.6]],cages=F.cageX.flatMap(x=>F.cageY.map(y=>[x-.14,y-.08,3.2,x+.14,y+.08,F.moduleFaceZ+.01]));
 const AUDIT={
  dc:{external:'start',within:[[-.3,.05,-4.9,.3,.35,1.0],[-.85,.09,.55,.85,.3,1.35]],why:'the busbar clip and busbar under their cover, then the power board and its converters'},
  bus12:{within:[...bars,[-.85,.09,.55,.85,.3,1.7],[-1.1,.08,.3,1.1,.2,.8]],why:'out of a converter on the power board, inside the 12 V bars'},
  nvl:{within:[...inner,...REAR.connectorX.map(x=>[x-.3,.07,-3.8,x+.3,.34,-3.45])],why:'escape on an inner layer under the package edge; into the connector it ends in'},
  c2c:{within:inner,why:'escape on an inner layer under each package edge'},
  pcie:{within:[...inner,[-2.2,.05,-.45,2.2,.22,.68]],why:'escape on an inner layer under Vera; through the midplane and the connector pair at each side of it'},
  serdes:{within:[...cages,...F.dpuPortX.map(x=>[x-.12,F.dpuPortY-.07,3.6,x+.12,F.dpuPortY+.07,4.55])],why:'into the cage and the module or cable it holds'},
 };
 for(const [id,f] of Object.entries(R)){
  if(f.layer==='heat')continue;
  // to the ports: the scale-out class the level's legend names, as on the GB300 tray
  const [per,lo,hi,look]=STYLE[f.cls],made=flow(f.pts,f.cls==='serdes'?'eth':f.cls,{count:count(f.pts,per,lo,hi),...look,...(AUDIT[f.cls]?{audit:AUDIT[f.cls]}:{})});
  made.routeId=id;(f.layer==='data'?dataFlows:flows).push(made);
  // NVIDIA SuperPOD RA Figure 2: NIC PCIe is rooted at Vera, not a direct GPU-to-NIC trace; each GPU is represented by two ConnectX-9
  let m;
  if((m=/^PCIe Vera (\d)/.exec(id)))made.rubinPcieRoot=m[1]-1;
  if((m=/^ConnectX-9 (\d) to port (\d)/.exec(id)))made.rubinNicOutput={gpu:m[2]-1,nic:(m[1]-1)%2,startZ:f.pts[0][2]};
  if(id==='BlueField-4 to its ports')made.rubinDpuOutput=true;
 }
 // The closed tray's own drawing of the power (closed-flows.js xrayFlows `share`): the routes above follow the boards, up and down and
 // round each part, and seen through flat black covers they read as cracks. While the covers are down they give way to the busbar's run
 // and a few straight branches off it, each to a part: the converters, the ConnectX-9 bays and BlueField-4 beyond them, each GPU
 // pair's regulators and each Vera. The 12 V bars run along the busbar, so what leaves them leaves the busbar's line. They run just
 // under the lowest cover's top, so a line is hidden all along and meets the part it ends at from any side.
 for(const [cls,pts] of SHUT){
  const made=flow(pts,cls,{count:count(pts,...STYLE[cls].slice(0,3)),...STYLE[cls][3],audit:{...(pts[0][2]<REAR.couplerZ?{external:'start'}:{}),within:[[-2.2,.05,-4.75,2.2,.42,2.6]],why:'the closed tray\'s plain drawing: seen only through its covers, never in the open'}});
  made.routeId='closed '+cls;made.onlyThrough=true;made.ribbonAlpha=0;made.mesh.material.visible=false;flows.push(made);
 }
 // Coolant: every route is drawn on the skin of the hose it runs in and rides the cooling. Supply and return of a branch carry
 // that branch's watts; which side of a bay's hoses is which is our reading of the figure.
 // In the power layer the branches are not drawn, so the two headers would end in the middle of the plain manifold: there each runs
 // on to a quick coupler on its own side of the other, the supply to a superchip's, the return from a ConnectX-9 bay's.
 const last=(id,z)=>R[id].pts.filter(p=>p[2]>=z[0]&&p[2]<=z[1]),from=last('ConnectX-9 bay 1 return',[-.15,.74]),to=last('superchip 2 supply',[-1.11,-.55]);
 const PLAIN={'manifold supply':[R['manifold supply'].pts[0],...to],'manifold return':[...from,R['manifold return'].pts.at(-1)]};
 for(const [id,f] of Object.entries(R)){
  if(f.layer!=='heat')continue;
  if(f.role==='source'){const key=Object.keys(sourceW).find(k=>id.startsWith(k)),[name,w]=sourceW[key],i=/(\d+)$/.exec(id.slice(key.length));
   const made=tagHeat(flow(f.pts,'hot',{count:4,speed:.4,size:.028,trail:false}),i?`${name}-${i[1]-1}`:name,w);made.routeId=id;if(f.rides==='cold')coolingFlows.push(made);heatFlows.push(made);continue;}
  const main=f.carrier==='main',made=tagHeat(flow(f.pts,f.cls,main?{count:count(f.pts,3,4,20),speed:.8,size:.036,trailR:.014}:{count:count(f.pts,3,2,10),speed:.6,size:.022,trail:false}),f.carrier,watts[f.carrier],'carrier');
  made.routeId=id;made.hose=true;coolingFlows.push(made);heatFlows.push(made);
  if(main){const pts=PLAIN[id]??f.pts,plain=flow(pts,f.cls,{count:count(pts,2.4,4,14),speed:.8,size:.022,k:1.5,trail:false});plain.routeId=id;plain.hose=true;coolingFlows.push(plain);flows.push(plain);}   // the coolant's way in and out, in the power layer too
 }
 balanceHeat(heatFlows);
 scene.userData.cooling={layer,flows:coolingFlows,lift:RUBIN_LIFT};
 for(const x of F.cageX)for(const y of F.cageY)lidAt.push({p:[x,y+F.cageH/2-.002,(F.mouthZ+F.moduleFaceZ)/2],face:'top',yaw:0});
 scene.add(S.build(),N.build({cast:false}));trayLidLabels(scene,model.accel,lidAt,[.12,.06]);for(const list of [flows,dataFlows,heatFlows])for(const f of list)scene.add(f.group);

 // ---------- pins and part views ----------
 const P=RUBIN_TRAY.pins,made=new Map();
 const pin=(mode,id)=>{let p=P[mode][id];if(typeof p==='string')p=P.power[p];   // the same part as in the power layer
 
  if(!made.has(p))made.set(p,{pos:[...p.pos],view:{exact:true,pos:[...p.view.pos],target:[...p.view.target]},...(p.rides==='cold'?{rides:'cooling'}:{})});return made.get(p);};
 const layerPins=mode=>Object.fromEntries(Object.keys(P[mode]).map(id=>[id,pin(mode,id)]));
 const hotspots=layerPins('power'),dataHotspots=layerPins('data'),heatHotspots=layerPins('heat');

 // The power layer's glow (src/power-glow.js), on the heat layer's watts: GPUs and their regulator rows, Vera with its
 // rows and LPDDR5X, the ConnectX-9s and the DPU (the tray's NIC power as the cold plates split it), the bus
 // converters' loss and each module's fabric allowance.
 const lp=PART_W.superchip.lpddr,nLp=RUBIN_SOCAMM_AT.length/cp.length*RUBIN_SOCAMM.pkg.z.length,loss=w=>w*(1/A.vrmEff-1);
 const GLOW=[[/^gpu-/,{part:'gpu',watts:A.gpuW,volt:'core'}],[/^vrm-/,{part:'vrm',watts:loss(A.gpuW)/2}],[/^cpu-vrm-/,{part:'vrm',watts:loss(A.cpuW)/2}],[/^cpu-/,{part:'grace',watts:A.cpuW-nLp*lp,volt:'core'}],
  [/^lpddr-/,{part:'lpddr',watts:lp}],[/^cx9-/,{part:'nic',watts:nicW/4}],[/^dpu$/,{part:'nic',watts:dpuW}],[/^ibc-/,{part:'ibc',watts:model.rack.ibcLossKW*1000/18/RUBIN_TRAY.ibc.length}],[/^osfp-/,{part:'osfp',watts:FABRICS[A.nicPortGbps].gpuModuleW,volt:'v33'}]];
 const powerDraw=RUBIN_TRAY.powerGlow.map(g=>({id:g.id,...GLOW.find(([re])=>re.test(g.id))[1],at:[...g.at],size:[...g.size]}));
 finishCompute(scene,finish);
 scene.userData.gpuPackageDrawn=pkgLog;
 // how the model's blacks, whites and boards sit in the level's light (compute-art-direction.js)
 scene.userData.traySkins=SKINS;
 scene.userData.lowLights=[.5,.82];   // the two low lights go out sooner as the camera comes round to face them: along the floor they drew a bright streak
 scene.userData.computeGeneration={id:'rubin',gpus:4,cpus:2,fans:0,midplane:true,nicAssemblies:2,nicCount:8,dpuCount:1,opticalPorts:8,cacheDrives:4,
  memoryModules:'SOCAMM LPDDR5X',socammPerCpu:RUBIN_SOCAMM_AT.length/cp.length,lpddrPerCpu:nLp,representative:true};
 // Picking a part that lies under the covers lifts them with the cooling; the busbar and the rear connectors lie under the
 // covers alone, so only those rise; the cooling's own parts seat everything (cooling-lift.js).
 const LISTS=RUBIN_TRAY.coolingLists,cooling=coolingLift(scene,{liftOnPick:LISTS.liftOnPick,seatOnPick:LISTS.seatOnPick,coversOnly:LISTS.coversOnly});
 // the GPU name on the front edge of each package's substrate (package-marks.js): the lid over it carries no lettering
 return {cooling,printSpots:[etch('GPU package marking','Rubin',RUBIN_TRAY.prints.gpuNameSize,RUBIN_TRAY.prints.gpuName),...chipNames()],scene,flows,dataFlows,heatFlows,hotspots,powerDraw,
  powerDrawBounds:{min:[-2.18,-1,-4.5],max:[2.18,1,4.5]},   // the glow stays between the side walls
  heatHotspots,dataHotspots,
  // tools/flows.mjs: NVLink and C2C stay over a board
  flowAudit:{floatR:.25,boardCls:['nvl','c2c'],boards:RUBIN_TRAY.boards.slice(0,2).map(b=>[b.x-b.w/2,b.x+b.w/2,b.z-b.d/2-.3,b.z+b.d/2])},
  camera:{pos:[5.9,6.4,8.3],target:[0,.2,-.2],near:.02,far:400,min:1,max:30},
  look:{env:'studio',envIntensity:.5,exposure:.98,bloom:.36,threshold:2,ao:.12,dof:true},update(t,dt){return cooling.step(dt);}};
}
