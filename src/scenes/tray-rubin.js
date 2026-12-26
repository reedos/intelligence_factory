// Vera Rubin tray: representative dimensions and cold-plate separation, informed by NVIDIA's public Figures 17 and 18.
// Superchip bay at the rear, a mid bay (BlueField-4) and a front row of modules; four GPUs/two CPUs, no fans or hoses.
import { THREE, MAT, Builder, flow, canvasTex, texMat } from '../kit.js';
import { rbox } from '../fx.js';
import { componentView } from '../app/housing-frame.js';
import { computeMaterials, finishCompute, boardFinish } from './compute-finish.js';
import { etch } from './package-marks.js';
import { tagHeat, balanceHeat, PART_W } from '../heat.js';
import { FABRICS } from '../model/engine.ts';
import { OSFP_U } from './osfp-size.js';
import { modulePorts } from './lid-labels.js';
import { trayPackage, packageLog } from './gpu-package.js';
import { coolingLift } from './cooling-lift.js';
// GPU, CPU, NIC-board and DPU centers, the center bays and the SOCAMM modules (tray units, 10 cm, tray-local frame,
// front +z): rubin-tray-layout.js, with NVIDIA's figures they follow. The cold-plate footprint over each device is exported
// so the rack's pulled-tray LOD (rack.js) draws the same nine plates at the same spots instead of a hand-picked stand-in,
// and the two views can never drift apart.
import { RUBIN_GPU, RUBIN_CPU, RUBIN_NIC, RUBIN_DPU, RUBIN_CENTER_BAYS, RUBIN_SOCAMM, RUBIN_SOCAMM_AT } from './rubin-tray-layout.js';
export { RUBIN_GPU, RUBIN_CPU, RUBIN_NIC, RUBIN_DPU, RUBIN_CENTER_BAYS, RUBIN_SOCAMM, RUBIN_SOCAMM_AT };
// The cooling loop is drawn seated (12/03/2026, as on the GB200/GB300 tray: nvl-tray-layout.js NVL_PLATE_SEAT). RUBIN_SEAT:
// how far each row of plates sits below the old lifted drawing (copper face 0.6425): the gap to its lowest package (GPU
// dies and HBM 0.2175; Vera, ConnectX-9 and BlueField-4 0.212) less a 0.4 mm thermal interface; how far the two side
// rails come down (they clear the midplane service bridge); and the viewer's lift. The Unreal build's seat pass found
// the same drops (seat_plates.py seat_rubin, 11/02/2026).
export const RUBIN_SEAT={gpu:.421,cpu:.4265,front:.4265,rail:.1144,tim:.004,lift:.8};
const rubinPlate=(x,z,w,d,kind)=>({x,z,w,d,kind,row:kind==='gpu'||kind==='cpu'?kind:'front',y:+(.665-RUBIN_SEAT[kind==='gpu'||kind==='cpu'?kind:'front']).toFixed(4)});
export const RUBIN_COLD_PLATES=[...RUBIN_GPU.map(([x,z])=>rubinPlate(x,z,.88,1.0,'gpu')),...RUBIN_CPU.map(([x,z])=>rubinPlate(x,z,.80,.85,'cpu')),
 ...RUBIN_NIC.map(([x,z])=>rubinPlate(x,z,1.08,1.65,'nic')),rubinPlate(RUBIN_DPU[0],RUBIN_DPU[1],.76,.80,'dpu')];
// The tray's FRONT and REAR interfaces, exported like the plates (the rack's seated trays and the Blender hand-off read
// them): eight OSFP cages in two rows of four columns, a row of small service sockets between them, and NO drive bay
// (the tray draws no E1.S, so the rack paints none). Rear: one NVLink connector behind each GPU, and the corner
// manifolds' blind-mate fittings on the outer rails. Tray units (10 cm), tray-local frame, front +z, y above the floor.
export const RUBIN_FRONT={cageX:[-1.66,-1.04,1.04,1.66],cageY:[.16,.34],cageZ:4.21,mouthZ:4.44,faceZ:4.566,lidZ:4.515,drives:null,
 serviceIo:{x:[-.28,-.10,.10,.28],y:.16,z:4.35,w:.12,h:.08,d:.10}};
export const RUBIN_REAR={connectorX:RUBIN_GPU.map(([x])=>x),manifoldX:[-2.02,2.02]};

export function buildRubin({quality,model}, {lights,pkgTex,dieTex,nvConnector,trayLidLabels}) {
 const scene=new THREE.Scene();lights(scene,quality);
 const S=new Builder(),N=new Builder(),flows=[],dataFlows=[],heatFlows=[],finish=computeMaterials();
 const gp=RUBIN_GPU,cp=RUBIN_CPU;
 const nic=RUBIN_NIC,dpu=RUBIN_DPU;
 // Full-length open chassis, midplane and independently serviceable bay floors.
 S.box(4.4,.035,9,MAT.galv,0,.0175,0);
 for(const x of [-2.2,2.2])S.box(.035,.44,9,MAT.galv,x,.22,0);
 // Midplane: blind-mate connector housings on both faces instead of one solid
 // bar. Housing count and pin rows are representative; the PCIe runs cross
 // through the housing pairs at x = +/-.795 and +/-1.325.
 S.box(4.32,.05,.16,MAT.darkSteel,0,.06,1.1);
 for(let i=0;i<8;i++){const x=-1.855+i*.53;
  for(const zf of [.955,1.245]){S.box(.40,.2,.13,MAT.black,x,.19,zf);for(let r=0;r<2;r++)N.box(.34,.014,.008,MAT.gold,x,.15+r*.06,zf+(zf<1.1?-.066:.066));}
  for(const sx of [-1,1])N.cyl(.012,.06,MAT.nickel,x+sx*.215,.19,1.1,8,Math.PI/2);}
 const midplane=new THREE.Mesh(new THREE.BoxGeometry(4.1,.24,.04),MAT.pcbBlack);midplane.name='Rubin PCIe Gen6 midplane';midplane.position.set(0,.23,1.12);scene.add(midplane);
 for(const x of [-1.1,1.1]){S.box(2.02,.025,4.9,MAT.pcb,x,.075,-1.52);boardFinish(N,finish,x,.087,-1.52,2.02,4.9);}
 const top=texMat(dieTex(),{rough:.22,metal:.3}),labels=new Map();
 // One material per label: the eight ConnectX-9 packages share one texture.
 const labelMat=label=>{if(!labels.has(label))labels.set(label,texMat(pkgTex(label),{rough:.4}));return labels.get(label);};
 const packageAt=(name,x,z,w,d,label,lid,interposer)=>{
  N.box(w*.92,.024,d*.92,MAT.black,x,.1,z);                                   // ball field / socket under the substrate
  S.box(w,.055,d,MAT.pcbBlack,x,.14,z);
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w*.85,.025,d*.80),[MAT.silicon,MAT.silicon,label?labelMat(label):interposer?MAT.silicon:top,MAT.silicon,MAT.silicon,MAT.silicon]);
  mesh.name=name;mesh.position.set(x,.185,z);scene.add(mesh);
  if(lid)S.box(w*.46,.014,d*.44,label==='VERA'?MAT.hbm:MAT.nickel,x+w*.12,.205,z-d*.1);    // the chip: dark silicon on Vera, a small lid on the rest; the label corner stays visible
 };
 // Representative VRM row: inductors with bright caps and power stages beside them.
 // skip: inductor slots left open as routing channels (tray-pcb.js rubinLayout), so no bus runs under a regulator
 const vrmRow=(x0,z,n,pitch,inward,skip=[])=>{for(let k=0;k<n;k++){if(skip.includes(k))continue;const x=x0+k*pitch;S.box(.1,.07,.09,MAT.inductor,x,.124,z);N.box(.072,.012,.065,MAT.alu,x,.163,z);N.box(.06,.012,.05,MAT.black,x,.094,z+inward*.085);}};
 const capRing=(x,z,w,d,open=()=>false)=>{for(let k=0;k<8;k++){const u=-w/2+(k+.5)*w/8;for(const s of [-1,1])if(!open(u,s))N.box(.018,.014,.012,MAT.beige,x+u,.095,z+s*d/2);}};
 // Channels, mirrored left to right: each GPU's NVLink leaves its rear edge on the centerline; its C2C enters the front
 // edge on the side facing its CPU; each CPU's C2C and PCIe leave through gaps 0.12 either side of its centerline.
 const c2cSide=x=>Math.sign((x<0?-1.1:1.1)-x);
 const gpuSkip=x=>({rear:[3],front:[c2cSide(x)>0?5:1]}),gpuCapOpen=x=>(u,s)=>(s<0&&Math.abs(u)<.1)||(s>0&&Math.abs(u-c2cSide(x)*.24)<.12);
 // Rubin GPU: two reticle-size compute dies between two I/O dies, four HBM4 stacks along each long side of the dies:
 // the same package the chip level draws, built from the one descriptor (gpu-package.js), turned a quarter on the board
 // as NVIDIA's superchip render and photo show it (dies along the board, HBM4 at its sides; die and I/O die sizes and
 // spacing representative).
 const PKG=trayPackage('rubin'),pkgLog=packageLog(0.1);
 gp.forEach(([x,z],i)=>{
  N.box(PKG.substrate.w*.92,.024,PKG.substrate.d*.92,MAT.black,x,.1,z);                          // ball field under the substrate
  const slab=(b,kind,w,h,d,mat,px,py,pz)=>{pkgLog.note(i,kind,w,d,px-x,pz-z);b.box(w,h,d,mat,px,py,pz);};
  slab(S,'substrate',PKG.substrate.w,.055,PKG.substrate.d,MAT.pcbBlack,x,.14,z);                  // substrate
  pkgLog.note(i,'interposer',PKG.interposer.w,PKG.interposer.d,0,0);
  const ip=new THREE.Mesh(new THREE.BoxGeometry(PKG.interposer.w,.025,PKG.interposer.d),MAT.silicon);ip.name=`Rubin GPU ${i+1}`;ip.position.set(x,.185,z);scene.add(ip);
  for(const D of PKG.dies){pkgLog.note(i,'die',D.w,D.d,D.x,D.z);const die=new THREE.Mesh(new THREE.BoxGeometry(D.w,.02,D.d),[MAT.silicon,MAT.silicon,top,MAT.silicon,MAT.silicon,MAT.silicon]);die.name=`Rubin GPU ${i+1} compute die`;die.position.set(x+D.x,.2075,z+D.z);scene.add(die);}
  for(const D of PKG.io){pkgLog.note(i,'iodie',D.w,D.d,D.x,D.z);const die=new THREE.Mesh(new THREE.BoxGeometry(D.w,.02,D.d),[MAT.silicon,MAT.silicon,top,MAT.silicon,MAT.silicon,MAT.silicon]);die.name=`Rubin GPU ${i+1} I/O die (as reported)`;die.position.set(x+D.x,.2075,z+D.z);scene.add(die);}
  // the HBM stacks end at the dies' height (0.2175): a CoWoS package is ground co-planar, so one cold plate meets both
  // (they stood to 0.235 until 12/03/2026)
  for(const h of PKG.hbm)slab(N,'hbm',h.w,.0325,h.d,MAT.hbm,x+h.x,.20125,z+h.z);
  vrmRow(x-.36,z-.66,7,.12,1,gpuSkip(x).rear);vrmRow(x-.36,z+.66,7,.12,-1,gpuSkip(x).front);capRing(x,z,.9,1.08,gpuCapOpen(x));});
 cp.forEach(([x,z],i)=>{
  packageAt(`Vera CPU ${i+1}`,x,z,.75,.77,'VERA',true);
  vrmRow(x-.24,z-.52,5,.12,1,[1,3]);vrmRow(x-.24,z+.52,5,.12,-1,[1,3]);
  // SOCAMM LPDDR5X (RUBIN_SOCAMM): eight compression-attached modules, four on each side, each on its connector strip,
  // four packages along it, a captive screw at each end on Vera's side and one at mid-length on the far side, a small
  // part beside each screw.
  const SC=RUBIN_SOCAMM;
  for(const {side,x:mx} of RUBIN_SOCAMM_AT.filter(m=>m.cpu===i)){
   N.box(SC.w-.03,.03,SC.len-.06,MAT.black,mx,.103,z);S.box(SC.w,.02,SC.len,MAT.pcb,mx,.129,z);
   for(const pz of SC.pkg.z){S.box(SC.pkg.w,.035,SC.pkg.d,MAT.black,mx,.1565,z+pz);N.box(SC.pkg.w-.03,.004,SC.pkg.d-.04,MAT.hbm,mx,.176,z+pz);}
   for(const sz of SC.screwZ){const sx=(sz===0?side:-side)*SC.screwDx;
    N.cyl(.022,.02,MAT.nickel,mx+sx,.149,z+sz,14);N.box(.026,.003,.005,MAT.black,mx+sx,.1595,z+sz);
    N.box(.03,.012,.025,MAT.black,mx-sx,.145,z+sz);}}
 });
 // Quad-SuperNIC boards are represented by two service assemblies, with the
 // published aggregate GPU connectivity. Fine pin/trace routing is illustrative.
 nic.forEach(([x,z],i)=>{S.box(1.35,.035,2.15,MAT.pcb,x,.105,z);boardFinish(N,finish,x,.124,z,1.35,2.15);for (const dx of [-.3,.3]) for (const dz of [-.47,.47]) packageAt(`ConnectX-9 ${i*4+(dx<0?0:2)+(dz<0?1:2)}`,x+dx,z+dz,.40,.52,'ConnectX-9',true);});
 // Center column (RUBIN_CENTER_BAYS, NVIDIA Figure 18): the BlueField-4 module in the mid-tray bay, one bay behind the
 // front row, and in the front row a plain module under a cover plate (its contents are not identified, so nothing is
 // drawn under the cover and it carries no coolant, heat or data of its own).
 {const B=RUBIN_CENTER_BAYS.dpu;S.box(B.w,.035,B.d,MAT.pcb,B.x,.105,B.z);boardFinish(N,finish,B.x,.124,B.z,B.w,B.d);packageAt('BlueField-4 DPU',B.x,B.z,B.pkg,B.pkg,'BlueField-4',true);}
 {const F=RUBIN_CENTER_BAYS.front,C=F.cover;S.box(F.w,.035,F.d,MAT.pcb,F.x,.105,F.z);boardFinish(N,finish,F.x,.124,F.z,F.w,F.d);
  const cover=new THREE.Mesh(new THREE.BoxGeometry(C.w,.014,C.d),MAT.alu);cover.name='Rubin front-center module cover plate';cover.position.set(F.x,C.y,C.z);scene.add(cover);
  for(const sx of [-1,1])for(const sz of [-1,1]){const px=F.x+sx*(C.w/2-.05),pz=C.z+sz*(C.d/2-.05);
   N.cyl(.014,C.y-.13,MAT.darkSteel,px,(C.y+.124)/2,pz,10);N.cyl(.022,.008,MAT.nickel,px,C.y+.011,pz,12);N.box(.026,.002,.005,MAT.black,px,C.y+.0155,pz);}
  N.box(.46,.05,.08,MAT.black,F.x-.06,.149,F.z+F.d/2-.08);}                   // front-edge connector to the service I/O behind the bezel
 // Power board and exposed supply clip are representative, not a wiring drawing.
 S.box(4.1,.035,.58,MAT.pcbBlack,0,.095,-4.05);
 // Two bus converters, each between its board's two NVLink lanes and over the 12 V bar it feeds (no lane passes a
 // converter closer than 16 mm); the connectors sit straight behind the GPUs.
 const ibcX=[-1.11,1.11];
 // Each drawn as a bus converter module (12/04/2026, after the Unreal build's tray_power_detail.py; it was a nickel slab
 // with four inductor blocks): a nickel baseplate, its own board, a planar transformer with its copper windings showing
 // at the core's ends, a row of primary and of secondary switches under copper clips, two output inductors and ceramic
 // capacitor columns. Same footprint and height. Representative: no part is a named device.
 for(const x of ibcX){const z=-3.98;
  S.box(.65,.03,.42,MAT.nickel,x,.155,z);S.box(.61,.012,.38,MAT.pcbBlack,x,.176,z);
  S.box(.2,.08,.24,MAT.inductor,x,.222,z);for(const s of [-1,1])N.box(.16,.05,.014,MAT.copper,x,.212,z+s*.127);
  for(const s of [-1,1])for(let k=0;k<4;k++){const fx=x+s*.2,fz=z-.12+k*.08;S.box(.05,.02,.05,MAT.black,fx,.192,fz);N.box(.034,.006,.04,MAT.copper,fx,.205,fz);}
  for(const s of [-1,1])N.box(.08,.08,.12,MAT.inductor,x+.27,.222,z+s*.09);
  for(let k=0;k<6;k++)for(const dx of [-.285,-.255])N.box(.016,.012,.03,MAT.beige,x+dx,.188,z-.14+k*.056);}
 for(const x of [-.09,-.03,.03,.09])S.box(.045,.23,.26,MAT.copper,x,.18,-4.53);
 for(const x of [-1.1,1.1])S.box(.11,.028,4.5,MAT.copper,x,.102,-1.7);
 // The cooling loop, seated on the chips (12/03/2026; until then it was drawn lifted, with the plates 0.42 above their
 // packages). It is rigid: nine plates in three rows (the GPUs, the Veras, the front group), each row with a supply and a
 // return branch off the two side rails. Each row sits as one piece on its packages (RUBIN_SEAT), so every branch stays
 // straight. The rails cannot come down as far (the midplane service bridge crosses under them, to 0.4375): they stand
 // 0.114 lower than they were drawn, without the bar and blocks that held them up, and each branch end at a rail is a
 // short riser up into it. Built with its own builders and named materials ('Cooling layer: ...'), so the authored model
 // keeps the loop as one node and the viewer lifts it as one piece (cooling-lift.js). The colored motion is a schematic
 // view of enclosed channels, shown just above the parts it runs in.
 const CS=new Builder(),CN=new Builder(),coolMats=new Map(),coolingFlows=[];
 const cm=(m,name)=>{if(!coolMats.has(m))coolMats.set(m,Object.assign(m.clone(),{name:`Cooling layer: ${name}`}));return coolMats.get(m);};
 const copper=cm(MAT.copper,'plate copper'),seal=cm(finish.recess,'plate seal'),nickel=cm(MAT.nickel,'nickel'),dark=cm(MAT.darkSteel,'dark steel'),
  spring=cm(MAT.galv,'screw spring'),drive=cm(MAT.black,'screw drive');
 const riding=(f,r)=>{f.skin=r*1.5;coolingFlows.push(f);return f;};
 const cooled=RUBIN_COLD_PLATES.map(p=>[p.x,p.z,p.w,p.d]);
 // Heat per plate: GPU and CPU from the accelerator table; the tray's share of the rack's NIC/DPU power split
 // over four SuperNICs per NIC board and one DPU, counted as two NICs (an assumption: heat-visual-scale).
 const A=model.accel,nicTrayW=A.nicKW*1000/18,nicW=nicTrayW*4/10,dpuW=nicTrayW*2/10;
 const plateW=[...gp.map((_,i)=>[`gpu-${i}`,A.gpuW]),...cp.map((_,i)=>[`cpu-${i}`,A.cpuW]),...nic.map((_,i)=>[`nic-board-${i}`,nicW]),['dpu',dpuW]];
 const deviceW=new Map(cooled.map((c,i)=>[c,plateW[i][1]]));
 // Each plate: a chamfered copper base, a dark seal line, a nickel-plated cap,
 // brazed inlet/outlet blocks on the manifold side and four sprung captive
 // screws. Plate shape and fastening are representative, not a drawing.
 for(const [ci,p] of RUBIN_COLD_PLATES.entries()){
  const {x,z,w,d,y}=p;                                   // y: the seated copper's centre
  rbox(CS,w,.045,d,copper,x,y,z,{r:.14});
  CN.box(w*.93,.008,d*.93,seal,x,y+.027,z);
  rbox(CS,w*.86,.034,d*.86,nickel,x,y+.047,z,{r:.22});
  for(const sz of [-1,1])CS.box(.13,.07,.07,nickel,x,y+.025,z+sz*(d*.5+.03));
  for(const sx of [-1,1])for(const sz of [-1,1]){const px=x+sx*w*.38,pz=z+sz*d*.38;
   CN.cyl(.02,.05,dark,px,y+.08,pz,10);for(const dy of [.067,.087])CN.cyl(.027,.005,spring,px,y+dy,pz,10);
   CN.cyl(.031,.014,nickel,px,y+.107,pz,12);CN.box(.036,.002,.006,drive,px,y+.1155,pz);}
  // heat out of the package top into the plate
  heatFlows.push(tagHeat(flow([[x,.22,z],[x,y+.047,z]],'hot',{count:4,speed:.4,size:.028,trail:false}),...plateW[ci]));
 }
 const railY=+(.662-RUBIN_SEAT.rail).toFixed(4),PIPE={rail:.062,branch:.028};   // radii. The schematic motion runs down the middle of its pipe and is drawn on the pipe's skin (kit.js filmLift), so it lies on the pipe from every side
 for(const [side,x] of [[-1,RUBIN_REAR.manifoldX[0]],[1,RUBIN_REAR.manifoldX[1]]]){
  CS.cylZ(.062,8.55,nickel,x,railY,-.05,24);
  const path=[[x,railY,-4.32],[x,railY,4.21]];if(side===1)path.reverse();
  flows.push(riding(flow(path,side===-1?'cool':'warm',{count:20,speed:.8,size:.022,k:1.5,trail:false}),PIPE.rail));
  heatFlows.push(riding(tagHeat(flow(path,side===-1?'cool':'warm',{count:26,speed:.8,size:.040,trailR:.015}),'manifold',plateW.reduce((a,p)=>a+p[1],0),'carrier'),PIPE.rail));
  // the rear blind-mate coupling the rack's manifold nozzle meets: the rail's own end, so it lifts with the loop (it stayed
  // behind, a round end in mid-air over the wall, until 12/25/2026)
  CS.cylZ(.075,.1,nickel,x,railY,-4.34,24);CS.cylZ(.05,.14,dark,x,railY,-4.45,16);
 }
 // No flexible internal hoses. Flush rigid branches are grouped under the
 // plates and annotated as representative channels, not external tubing.
 const rigid=(a,b,y)=>{CS.strut([a[0],y,a[1]],[b[0],y,b[1]],.028,nickel,12);for(const p of [a,b])CS.box(.07,.07,.07,nickel,p[0],y,p[1]);};
 const riser=(x,z,y)=>CS.strut([x,y,z],[x,railY,z],.028,nickel,12);   // from a branch's end block up into its rail
 // Three rows: the GPUs, the CPUs, and the front group (both NIC boards and the BlueField-4 a bay behind them), whose
 // supply runs just ahead of the midplane, behind the BlueField-4, and whose return runs along the front.
 for(const [row,zs,zSupply,zReturn] of [['gpu',[-2.7],-3.45,-1.95],['cpu',[-.65],-1.32,.05],['front',[RUBIN_NIC[0][1],RUBIN_DPU[1]],1.38,3.95]]) {
  const z=zs[0],devices=cooled.filter(p=>zs.includes(p[1])),lo=Math.min(...devices.map(p=>p[0])),hi=Math.max(...devices.map(p=>p[0]));
  const by=+(.69-RUBIN_SEAT[row]).toFixed(4),[mS,mR]=RUBIN_REAR.manifoldX;
  rigid([mS,zSupply],[hi,zSupply],by);riser(mS,zSupply,by);rigid([lo,zReturn],[mR,zReturn],by);riser(mR,zReturn,by);
  const rowW=devices.reduce((a,c)=>a+deviceW.get(c),0);
  heatFlows.push(riding(tagHeat(flow([[mS,by,zSupply],[hi,by,zSupply]],'cool',{count:8,speed:.65,size:.022,trail:false}),`row-${z}`,rowW,'carrier'),PIPE.branch));
  heatFlows.push(riding(tagHeat(flow([[lo,by,zReturn],[mR,by,zReturn]],'warm',{count:8,speed:.65,size:.022,trail:false}),`row-${z}`,rowW,'carrier'),PIPE.branch));
  for(const c of devices){const [x,cz,,d]=c;
   rigid([x,zSupply],[x,cz-d*.48],by);rigid([x,cz+d*.48],[x,zReturn],by);
   heatFlows.push(riding(tagHeat(flow([[x,by,zSupply],[x,by,cz-d*.48]],'cool',{count:3,speed:.5,size:.022,trail:false}),`branch-${x}-${cz}`,deviceW.get(c),'carrier'),PIPE.branch));
   heatFlows.push(riding(tagHeat(flow([[x,by,cz+d*.48],[x,by,zReturn]],'warm',{count:3,speed:.5,size:.022,trail:false}),`branch-${x}-${cz}`,deviceW.get(c),'carrier'),PIPE.branch));
  }
 }
 {const layer=new THREE.Group();layer.name='Cooling layer';
  for(const g of [CS.build(),CN.build({cast:false})])for(const m of [...g.children]){m.name=m.material.name;layer.add(m);}
  scene.add(layer);scene.userData.cooling={layer,flows:coolingFlows,lift:RUBIN_SEAT.lift};}
 balanceHeat(heatFlows);
 // Spine connectors remain at the back; eight front 800G port positions are
 // represented as four pairs so each GPU has 1.6T of scale-out capacity.
 // Routed runs: straight legs joined by short bends (45-degree jogs, a dip
 // into the midplane connector pair), read as board routing rather than a wave.
 const routed=(pts,r=.04)=>{const V=pts.map(p=>new THREE.Vector3(...p)),out=[pts[0]];
  for(let i=1;i<V.length-1;i++){const a=V[i-1],b=V[i],c=V[i+1],d1=b.clone().sub(a),d2=c.clone().sub(b),rr=Math.min(r,d1.length()/2,d2.length()/2);
   const p0=b.clone().addScaledVector(d1.normalize(),-rr),p1=b.clone().addScaledVector(d2.normalize(),rr);
   for(let k=0;k<=6;k++){const t=k/6;out.push(p0.clone().multiplyScalar((1-t)**2).addScaledVector(b,2*t*(1-t)).addScaledVector(p1,t*t).toArray());}}
  out.push(pts[pts.length-1]);return out;};
 const nvX=RUBIN_REAR.connectorX,ports=RUBIN_FRONT.cageX,nicPorts=modulePorts(model.accel);
 for(const x of nvX)nvConnector(S,N,x,.18,-4.35,.5,.22,.26);
 // A module seated in every cage: its nose stands 10 mm proud of the mouth, inside the extraction bail,
 // with its MPO receptacle on the face and the lid label on the exposed top (lid-labels.js).
 const lidAt=[];
 for(const x of ports)for(const y of RUBIN_FRONT.cageY){
  S.box(OSFP_U.cageW,OSFP_U.cageH,.46,MAT.galv,x,y,RUBIN_FRONT.cageZ);N.box(OSFP_U.innerW,OSFP_U.innerH,.015,MAT.black,x,y,4.455);
  N.box(OSFP_U.w,OSFP_U.h,.12,MAT.nickel,x,y,4.50);
  for(let k=0;k<nicPorts;k++)N.box(nicPorts>1?.07:.14,.045,.006,MAT.polymer,x+(k-(nicPorts-1)/2)*.09,y,RUBIN_FRONT.faceZ-.003);
  lidAt.push({p:[x,y+OSFP_U.h/2+.001,RUBIN_FRONT.lidZ],face:'top',yaw:0});
 }
 // Small service IO remains visibly distinct from optical ports.
 const io=RUBIN_FRONT.serviceIo;
 for(const x of io.x){S.box(io.w,io.h,io.d,MAT.darkSteel,x,io.y,io.z);N.box(.09,.05,.018,MAT.black,x,io.y,io.z+.06);}
 gp.forEach(([x,z],i)=>{
 // 12 V ends at the rear VRM row (not on the package); core power runs from
 // both VRM rows into the substrate edge, below the die and HBM tops.
  // 12 V off its board's bar, straight across into the end inductor of the GPU's rear regulator row
  {const bar=x<0?-1.1:1.1,end=x+Math.sign(bar-x)*.36;
   flows.push(flow([[bar,.102,z-.66],[end,.124,z-.66]],'bus12',{count:6,speed:.8,size:.028,trailR:.009,audit:{within:[[bar-.055,.088,-3.95,bar+.055,.116,.55]],why:'out of the 12 V bar it is drawn from'}}));}
  for(const side of [-1,1])for(const dx of [-.2,.2])flows.push(flow([[x+dx,.125,z+side*.6],[x+dx,.125,z+side*.4]],'core',{count:3,speed:.35,size:.018,trail:false}));
  // NVLink: out of the package's rear edge on an inner layer, up a via just outside it, then straight back on the top
  // layer through the channel in the rear regulator row into the connector directly behind (tray-pcb.js rubinLayout).
  // Every GPU the same; short, direct, mirror-symmetric.
  dataFlows.push(flow([[x,.075,z-.3],[x,.075,z-.56],[x,.125,z-.56],[x,.125,-4.3]],'nvl',
   {count:10,speed:.9,size:.026,trailR:.009,audit:{within:[[-2.2,.06,-3.97,2.2,.088,.93]],why:'escape on an inner layer under the package edge, up a via to the top layer'}}));
  // NVIDIA SuperPOD RA Figure 2: NIC PCIe is rooted at Vera, not a
  // direct GPU-to-NIC trace. Each CPU serves its four CX9 endpoints.
  const cpu=cp[Math.floor(i/2)];
  // The crossing goes through a blind-mate connector pair (the housing
  // nearest the lane, inward), so the run enters one housing and leaves the
  // other rather than hopping over the midplane.
  const lane=ports[i],hx=Math.sign(lane)*(Math.abs(lane)<1.3?.795:1.325),j1=Math.abs(hx-cpu[0]),j2=Math.abs(lane-hx);
  // On the board it follows the CPU's PCIe bus (tray-pcb.js: out of the front edge 0.12 off the CPU centerline, up a via,
  // through the gap in the front regulator row, one jog to the midplane connector column), then crosses the midplane
  // inside its connector pair.
  const bus=cpu[0]+Math.sign(hx-cpu[0])*.12;
  const route=[[cpu[0],.075,cpu[1]+.385],[bus,.075,cpu[1]+.33],[bus,.075,cpu[1]+.47],[bus,.125,cpu[1]+.47],[bus,.125,0],[hx,.125,.2],[hx,.125,.82],[hx,.19,.9],[hx,.19,1.38],[lane,.19,1.38+j2],[lane,.19,1.85],[lane,.15,2.14]];
  const input=flow(routed(route),'pcie',{count:10,speed:.9,size:.026,trailR:.009,audit:{within:[[-2.2,.06,-3.97,2.2,.088,.93],[hx-.2,.08,.88,hx+.2,.3,1.32]],
   why:'escape on an inner layer under the CPU package edge; through the blind-mate connector pair and the midplane between them'}});input.rubinPcieRoot=Math.floor(i/2);dataFlows.push(input);
  // Each GPU is represented by two CX9 packages on one column. The branch
  // placement is illustrative; both ends touch actual package regions.
  const flank=lane+(i%2===0?-.23:.23);
  // on the NIC board, beside its packages (not 17 mm above them)
  const yN=.137;
  dataFlows.push(flow([[lane,.15,2.14],[lane,yN,1.85],[flank,yN,1.85],[flank,yN,3.06],[lane,.15,3.08]],'pcie',{count:5,speed:.9,size:.02,trail:false}));
  for(const [j,y]of RUBIN_FRONT.cageY.entries()){
   const start=j===0?2.64:3.58;
   const path=j===0?[[lane,.15,start-.02],[flank,yN,start+.04],[flank,yN,3.78],[lane,y,3.95],[lane,y,4.50]]:[[lane,.2,start],[lane,y,3.95],[lane,y,4.50]];
   const f=flow(path,'serdes',{count:5,speed:.75,size:.02,trail:false,audit:{within:[[lane-.15,y-.07,3.97,lane+.15,y+.07,4.57]],why:'into the cage and the module it holds'}});f.rubinNicOutput={gpu:i,nic:j,startZ:start};dataFlows.push(f);
  }
 });
 // C2C along the board's C2C buses (tray-pcb.js): out of the CPU's rear edge through the gap in its rear regulator row,
 // one diagonal on the top layer, in through the gap in the GPU's front row on the side facing the CPU; vias only at the
 // two package edges. One lane each way within the bus; the two GPUs of a CPU mirror each other.
 cp.forEach(([x,z],i)=>{for(const gpu of gp.slice(i*2,i*2+2))for(const reverse of [false,true]){
  const a=Math.sign(gpu[0]-x)*.12,b=-Math.sign(gpu[0]-x)*.24,o=reverse?.02:-.02;
  const pts=[[x+a+o,.075,z-.3],[x+a+o,.075,z-.47],[x+a+o,.125,z-.47],[x+a+o,.125,-1.3],[gpu[0]+b+o,.125,-1.9],[gpu[0]+b+o,.125,-2.1],[gpu[0]+b+o,.075,-2.1],[gpu[0]+b+o,.075,gpu[1]+.25]];if(reverse)pts.reverse();
  dataFlows.push(flow(pts,'c2c',{count:5,speed:.6,size:.022,trailR:.008,audit:{within:[[-2.2,.06,-3.97,2.2,.088,.93]],why:'escape on an inner layer under each package edge'}}));}});
 // BlueField-4's network lanes: off its package's front edge onto its board, across the gap onto the front-center module
 // and along that board beside its cover, then out to a service socket on the front (route representative).
 {const B=RUBIN_CENTER_BAYS.dpu,F=RUBIN_CENTER_BAYS.front,sx=io.x[2],lane=F.cover.w/2+.035,front=F.z+F.d/2-.07;
  const lanes=flow([[B.x,.15,B.z+B.pkg*.3],[B.x,.137,B.z+B.d/2-.02],[lane,.137,F.z-F.d/2+.08],[lane,.137,front],[sx,io.y,io.z-.1],[sx,io.y,io.z+.02]],'serdes',
   {count:5,speed:.6,size:.024,trail:false,audit:{within:[[sx-io.w/2,io.y-io.h/2,io.z-io.d/2,sx+io.w/2,io.y+io.h/2,io.z+io.d/2]],why:'into the front service socket it ends in'}});lanes.rubinDpuOutput=true;dataFlows.push(lanes);}
 // dc from the supply clip: between its copper plates, then sideways into the nearest converter's flank
 for(const s of [-1,1])flows.push(flow([[0,.2,-4.75],[0,.2,-4.3],[0,.125,-4.05],[s*.76,.125,-4.05],[s*.8,.2,-3.98]],'dc',{count:12,speed:.9,size:.03,trail:false,audit:{external:'start',within:[[-.26,.02,-4.86,.26,.34,-4.22]],why:'from the rack busbar behind the tray, through the busbar clip’s contacts in their housing'}}));
 // 12 V trunks: out of the outer converters onto the copper bars, inside the bars forward to each CPU's rear regulator row
 for(const x of [-1.1,1.1])flows.push(flow([[Math.sign(x)*1.11,.2,-3.98],[x,.102,-3.9],[x,.102,-1.17]],'bus12',
  {count:14,speed:.7,size:.025,trail:false,audit:{within:[[x-.055,.088,-3.95,x+.055,.116,.55],[x-.34,.13,-4.2,x+.34,.27,-3.76]],why:'out of the converter, down into the 12 V copper bar under it, forward inside it'}}));
 for(const [x,z] of [...nic,dpu])flows.push(flow([[x,.18,1.45],[x,.18,z]],'bus12',{count:8,speed:.8,size:.022,trail:false}));
 scene.add(S.build(),N.build({cast:false}));trayLidLabels(scene,model.accel,lidAt);for(const list of [flows,dataFlows,heatFlows])for(const f of list)scene.add(f.group);
 const hs=(p,off=[2.2,2.8,3.5])=>({pos:p,view:{pos:p.map((v,i)=>v+off[i]),target:p}});
 // a ConnectX-9 board and the BlueField-4: from the front, in the gap under the lifted plates and their front pipe
 const nicClose={pos:[1.05,.3,3.32],view:{exact:true,pos:[1.2,.9,4.03],target:[1.33,.1,2.99],portrait:componentView([1.35,.14,3.0],[-.1,.74,.98],[1.0,.1,.9])}};
 const dpuClose={pos:[RUBIN_DPU[0],.3,RUBIN_DPU[1]],view:componentView([RUBIN_DPU[0],.14,RUBIN_DPU[1]],[.2,.7,1.05],[.8,.1,.7])};
 // one superchip's CPU and its two GPUs with the C2C runs between: from over the CPU, under the lifted plates and pipes
 const c2cClose={pos:[-1.1,.3,-1.5],view:{exact:true,pos:[-1.1,.93,.42],target:[-1.1,.05,-1.42],portrait:{pos:[-1.1,.95,.95],target:[-1.1,.05,-1.3]}}};
 const hotspots={osfp:hs([-1.35,.5,4.25]),clip:hs([0,.45,-4.5],[2.4,2,-3]),ibc:hs([-1.11,.45,-3.98]),vrm:hs([1.6,.2,-2.04],[-.5,1.9,2.4]),gpu:{pos:[1.6,.3,-2.7],view:componentView([1.6,.16,-2.7],[-.25,.4,1.3],[.6,.2,.6])},grace:hs([-1.1,.32,-.65]),lpddr:hs([RUBIN_SOCAMM_AT.find(m=>m.cpu===1&&m.side===1&&m.k===1).x,.3,-.65],[0,2.1,.5]),coldplates:{...hs([-1.1,.4,-.65]),rides:'cooling'},nic:nicClose,nvconn:hs([1.6,.4,-4.35],[2,2,-3])};
 // The power layer's glow (src/power-glow.js), on the heat layer's watts: GPUs and their regulator rows, Vera with its
 // rows and LPDDR5X, the ConnectX-9s and the DPU (the tray's NIC power as the cold plates split it), the bus
 // converters' loss and each module's fabric allowance.
 const PD=[],lp=PART_W.superchip.lpddr,nLp=RUBIN_SOCAMM_AT.length/RUBIN_CPU.length*RUBIN_SOCAMM.pkg.z.length,loss=w=>w*(1/A.vrmEff-1);
 gp.forEach(([x,z],i)=>{PD.push({id:`gpu-${i}`,part:'gpu',watts:A.gpuW,volt:'core',at:[x,.09,z],size:[PKG.substrate.w,PKG.substrate.d]});
  for(const s of [-1,1])PD.push({id:`vrm-${i}-${s}`,part:'vrm',watts:loss(A.gpuW)/2,at:[x,.09,z+s*.66],size:[.82,.18]});});
 cp.forEach(([x,z],i)=>{PD.push({id:`cpu-${i}`,part:'grace',watts:A.cpuW-nLp*lp,volt:'core',at:[x,.09,z],size:[.75,.77]});
  for(const s of [-1,1])PD.push({id:`cpu-vrm-${i}-${s}`,part:'vrm',watts:loss(A.cpuW)/2,at:[x,.09,z+s*.52],size:[.58,.18]});
  for(const m of RUBIN_SOCAMM_AT.filter(m=>m.cpu===i))RUBIN_SOCAMM.pkg.z.forEach((pz,k)=>PD.push({id:`lpddr-${i}-${m.side}-${m.k}-${k}`,part:'lpddr',watts:lp,at:[m.x,.141,z+pz],size:[RUBIN_SOCAMM.pkg.w,RUBIN_SOCAMM.pkg.d]}));});
 nic.forEach(([x,z],i)=>{for(const dx of [-.3,.3])for(const dz of [-.47,.47])PD.push({id:`cx9-${i}-${dx}-${dz}`,part:'nic',watts:nicW/4,at:[x+dx,.124,z+dz],size:[.4,.52]});});
 PD.push({id:'dpu',part:'nic',watts:dpuW,at:[RUBIN_DPU[0],.124,RUBIN_DPU[1]],size:[RUBIN_CENTER_BAYS.dpu.pkg,RUBIN_CENTER_BAYS.dpu.pkg]});
 ibcX.forEach((x,i)=>PD.push({id:`ibc-${i}`,part:'ibc',watts:model.rack.ibcLossKW*1000/18/ibcX.length,at:[x,.114,-3.98],size:[.65,.42]}));
 for(const x of ports)for(const y of RUBIN_FRONT.cageY)PD.push({id:`osfp-${x}-${y}`,part:'osfp',watts:FABRICS[A.nicPortGbps].gpuModuleW,volt:'v33',at:[x,y-.063,4.21],size:[.29,.46]});
 finishCompute(scene,finish);
 scene.userData.gpuPackageDrawn=pkgLog;
 scene.userData.computeGeneration={id:'rubin',gpus:4,cpus:2,fans:0,internalHoses:0,midplane:true,nicAssemblies:2,nicCount:8,dpuCount:1,opticalPorts:8,
  memoryModules:'SOCAMM LPDDR5X',socammPerCpu:RUBIN_SOCAMM_AT.length/RUBIN_CPU.length,lpddrPerCpu:nLp,representative:true};
 // The cooling loop's control: seated to start; picking a part that lies under a plate lifts it, picking the loop's own
 // parts seats it (cooling-lift.js).
 const cooling=coolingLift(scene,{liftOnPick:['gpu','grace','nic','gpuheat','c2c','cx','dpu'],seatOnPick:['coldplates','manifold','qd'],clear:{ids:['c2c'],by:2.4}});
 // the GPU name etched on each package's front substrate margin, ahead of the interposer (package-marks.js). The ray starts
 // under the seated cold plate (its copper is at .221): from above it the name landed on the plate and hung in the air
 return {cooling,printSpots:[etch('GPU package marking','Rubin',[.3,.065],gp.map(([x,z])=>({from:[x,.19,z+(PKG.interposer.d+PKG.substrate.d)/4],dir:[0,-1,0]})))],scene,flows,dataFlows,heatFlows,hotspots,powerDraw:PD,
  // the glow stays between the side walls (their inner faces at 2.1825): the outer GPUs' and SOCAMMs' halos reached past them
  powerDrawBounds:{min:[-2.18,-1,-4.5],max:[2.18,1,4.5]},
  heatHotspots:{osfp:hotspots.osfp,coldplates:hotspots.coldplates,gpuheat:hotspots.gpu,manifold:{...hs([-2.02,.69,0]),rides:'cooling'},qd:{...hs([2.02,.69,-4.48],[2,2,-3]),rides:'cooling'}},
  // tools/flows.mjs: NVLink and C2C stay over a board (the two compute boards and the power board)
  flowAudit:{floatR:.25,boardCls:['nvl','c2c'],boards:[[-2.11,-.09,-3.97,.93],[.09,2.11,-3.97,.93],[-2.05,2.05,-4.34,-3.76]]},
  dataHotspots:{nvconn:hotspots.nvconn,c2c:c2cClose,cx:hotspots.nic,osfp:hotspots.osfp,dpu:dpuClose,gpu:hotspots.gpu},
  camera:{pos:[5.9,6.4,8.3],target:[0,.2,-.5],near:.02,far:400,min:1,max:30},
  look:{env:'studio',envIntensity:.5,exposure:.98,bloom:.36,threshold:2,ao:.12,dof:true},update(t,dt){return cooling.step(dt);}};
}
