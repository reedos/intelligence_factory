import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error test-only Node built-in
import { readFileSync } from 'node:fs';
// @ts-expect-error test-only Node built-in
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { cameraPresetFor } from '../app/camera-presets.js';
import { auditFlows } from '../../tools/flow-audit.mjs';
import { GPU_PACKAGE, PACKAGE_HEIGHTS } from './gpu-package.js';
import { PULL_TAB } from './osfp-size.js';

const kinds=['rack','tray','chip'], ids=['gb200','gb300','rubin','h100'];
const assets=new Map<string,any>(); let native:any[],wrappers:any[];
function canvasDocument(){return {createElement(tag:string){
  if(tag!=='canvas')throw new Error(`Unexpected DOM ${tag}`);
  const noop=()=>undefined;
  const context=new Proxy({measureText:(text:string)=>({width:text.length*24}),createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})} as Record<string,unknown>,{get:(t,k:string)=>k in t?t[k]:noop});
  return {width:1,height:1,getContext:()=>context};
}};}
beforeAll(async()=>{
  vi.stubGlobal('document',canvasDocument());vi.stubGlobal('self',{URL});
  // Decode is irrelevant to geometry contracts; actual embedded image bytes are
  // still fetched by GLTFLoader. GPU visual verification happens in the browser.
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  for(const name of ['compute-rotor','compute-solder',...kinds.flatMap(k=>ids.map(id=>`compute-${k}-${id}`))]){
    const b=readFileSync(new URL(`../../public/models/${name}.glb`,import.meta.url));
    assets.set(name,await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''));
  }
  vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async url=>{
    const key=url.split('/').pop()!.split('.glb')[0];if(!assets.has(key))throw new Error(`Unexpected asset ${url}`);return assets.get(key);
  });
  native=await Promise.all([import('./rack.js'),import('./tray.js'),import('./chip.js')]);
  const m=await import('./compute-blender.js');wrappers=[m.rackBuilder,m.trayBuilder,m.chipBuilder];
  for(const id of ids)for(const wrapper of wrappers)await wrapper.preload({model:compute({...DEFAULT_SCENARIO,accel:id as any})});
},60000);
afterAll(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const options=(id:string)=>({quality:{shadows:false,reflections:false,mobile:false},state:{mode:'data'},model:compute({...DEFAULT_SCENARIO,accel:id as any})});
function meshes(root:THREE.Object3D){const out:any[]=[];root.traverse((o:any)=>{if(o.isMesh)out.push(o);});return out;}
function flowPaths(b:any,key:string){return(b[key]||[]).map((f:any)=>({cls:f.cls,points:f.path.curves.map((c:any)=>[c.getPoint(0).toArray(),c.getPoint(1).toArray()])}));}
describe('complete Blender compute hardware',()=>{
  it('NVL tray Ethernet routes clear the fan modules and the BlueField-3 heat sinks in every variant',async()=>{
    const L:any=await import('./nvl-tray-layout.js');
    const fans=L.NVL_FANS.map((f:any)=>new THREE.Box3(
      new THREE.Vector3(f.x-f.w/2,.03,f.z-f.d/2),
      new THREE.Vector3(f.x+f.w/2,.03+f.h,f.z+f.d/2)));
    for(const id of ['gb200','gb300'])for(const mobile of [false,true]){
      const opts=options(id);opts.quality.mobile=mobile;
      // each BlueField-3 sink sits on its card's rear half since the front half fill (10/31/2026): nvl-tray-layout.js dpuSink
      const F=L.NVL_FRONT[id],K=F.dpuSink,sinks=F.dpuX.map((x:number)=>new THREE.Box3(new THREE.Vector3(x+K.dx-K.w/2,.24,K.z-K.d/2),new THREE.Vector3(x+K.dx+K.w/2,.41,K.z+K.d/2)));
      const b=wrappers[1].build(opts),routes=b.dataFlows.filter((f:any)=>f.cls==='eth'&&f.count===10);
      expect(routes.length).toBe(4);
      for(const [i,f]of routes.entries()){
        // The route is the middle of its drawn cable (12/27/2026, nvl-cable-courses.js), and the line is seen on that cable's
        // jacket: reserve the cable's own radius, so the cable itself clears them. Sampling is finer than the clearance.
        const obstacles=[...fans,...sinks].map(box=>box.clone().expandByScalar(F.cables.densilink[0].r));
        for(const curve of f.path.curves)for(let t=0;t<=1;t+=.01){
          const point=curve.getPoint(t);
          expect(obstacles.some(box=>box.containsPoint(point))).toBe(false);
        }
        const end=f.path.getPoint(1).toArray();expect(end.map((v:number)=>+v.toFixed(6))).toEqual([F.cageX[i],F.cageY,+(L.NVL_ZF+.1).toFixed(6)]);   // into its OSFP cage's module
      }
      expect(b.heatFlows.filter((f:any)=>f.cls==='air').length).toBe(8);
    }
  });
  it('tray and pulled-rack boards carry the projected PCB surface in every generation',()=>{
    for(const id of ids)for(const [i,name] of [[1,'Tray solder mask'],[0,'Rack tray solder mask']] as const){
      const b=wrappers[i].build(options(id)),boards=meshes(b.scene).filter((o:any)=>o.material?.name===name);
      expect(boards.length,`${id} ${name}`).toBeGreaterThan(0);
      for(const o of boards){
        expect(o.material.map&&o.material.bumpMap&&o.material.roughnessMap).toBeTruthy();
        const uv=o.geometry.attributes.uv;expect(uv.count).toBe(o.geometry.attributes.position.count);
        expect(Array.from(uv.array as Float32Array).every(v=>v>-.01&&v<1.01)).toBe(true);
      }
    }
  },30000);
  it('rack opens toward the front while rear parts and coolant direction stay correct',()=>{
    for(const id of ids){
      const b=wrappers[0].build(options(id));expect(b.camera.pos[0]).toBeGreaterThan(0);expect(b.camera.pos[2]).toBeGreaterThan(0);
      if(id==='h100')continue;
      expect(b.hotspots.spine.view.pos[2]).toBeLessThan(0);
      const rails=b.dataFlows.filter((f:any)=>f.cls==='nvl'&&f.count===26);
      expect(rails.length).toBe(4);
      for(const f of rails)expect(f.path.getPoint(0).z).toBeLessThan(-.5);
      for(const cls of ['cool','warm']){
        const power=b.flows.find((f:any)=>f.cls===cls&&f.count===26),heat=b.heatFlows.find((f:any)=>f.cls===cls&&f.count===34);
        const dy=(f:any)=>Math.sign(f.path.getPoint(1).y-f.path.getPoint(0).y);
        expect(dy(power)).toBe(dy(heat));expect(dy(power)).toBe(cls==='cool'?-1:1);   // top-fed: supply falls, return rises (matches the hall's overhead rack loop)
      }
    }
  });
  it('actual rack GLB leaves the rear rail cores and rear inspection sightlines clear',()=>{
    const b=wrappers[0].build(options('gb200')),hardware=b.scene.children.find((o:any)=>o.name==='Blender complete rack hardware');
    hardware.updateMatrixWorld(true);
    // The overview now faces front; rear flow visibility is tested from the rear.
    const camera=new THREE.Vector3(3.1,2.3,-3.7),ray=new THREE.Raycaster();
    const rails=[...b.dataFlows.filter((f:any)=>f.cls==='nvl'&&f.count===26),
      ...b.flows.filter((f:any)=>f.cls==='dc'&&f.count===42),
      ...b.heatFlows.filter((f:any)=>['cool','warm'].includes(f.cls)&&f.count===34)];
    for(const f of rails)for(const y of [.4,.8,1.2]){
      const p=f.path.getPoint(.5);p.y=y;
      ray.set(p,new THREE.Vector3(0,0,1));
      const hit=ray.intersectObject(hardware,true)[0];expect(hit).toBeDefined();
      expect(hit.distance).toBeGreaterThan(f.size*1.6);
      const direction=p.clone().sub(camera),distance=direction.length();ray.set(camera,direction.normalize());
      const blocked=ray.intersectObject(hardware,true).some((h:any)=>h.distance<distance-.005);
      expect(blocked).toBe(false);
    }
  });
  it('chip core/heat origins stay on silicon and NVLink substrate legs stay below the metal frame',()=>{
    for(const id of ids){
      const b=wrappers[2].build(options(id)),twin=id!=='h100';
      const inside=(x:number)=>twin?Math.abs(x)>=.1&&Math.abs(x)<=2.66:Math.abs(x)<=1.3;
      for(const f of b.flows.filter((f:any)=>f.cls==='core'))expect(inside(f.path.getPoint(1).x)).toBe(true);
      for(const f of b.heatFlows.filter((f:any)=>f.cls==='hot'&&f.thermalOrigin!=='hbm'))expect(inside(f.path.getPoint(0).x)).toBe(true);
      const rails=b.dataFlows.filter((f:any)=>f.cls==='nvl');expect(rails.length).toBe(id==='rubin'?36:18);
      for(const f of rails){
        // Outside the interposer the route is in the substrate (buried) or below it: the Blender stiffener's lower
        // face is y=1.185, and the moving core clears it at the renderer's maximum 1.6x size, not only its centre.
        const pts=[f.path.curves[0].v1,...f.path.curves.map((c:any)=>c.v2)],IW=GPU_PACKAGE[id as 'h100'].interposer.w,ID=GPU_PACKAGE[id as 'h100'].interposer.d;   // the descriptor's interposer (gpu-package.js)
        const outside=pts.filter((p:THREE.Vector3)=>Math.abs(p.x)>IW/2||Math.abs(p.z)>ID/2);
        expect(outside.length).toBeGreaterThan(0);
        for(const p of outside) expect(p.y+f.size*1.6).toBeLessThan(1.185);
        expect(Math.min(...outside.map((p:THREE.Vector3)=>p.y))).toBeLessThan(.01);   // it reaches the host board
      }
    }
  });

  it('complete runtime rack retains visible, animated, depth-tested cores after opaque hardware',async()=>{
    const b=wrappers[0].build(options('gb200'));
    const {applyComputeArtDirection}=await import('./compute-art-direction.js');
    applyComputeArtDirection({built:b,level:3,quality:{mobile:false},matched:false});
    for(const f of b.flows)f.group.visible=false;for(const f of b.heatFlows)f.group.visible=false;
    for(const f of b.dataFlows){f.group.visible=true;f.setLevel(1,.5);f.setLevel(1,1);f.update(2,{position:new THREE.Vector3(...b.camera.pos),worldPerPixelAtUnit:.0008});}
    b.update(2,1/60);b.scene.updateMatrixWorld(true);
    const camera=new THREE.Vector3(3.1,2.3,-3.7),ray=new THREE.Raycaster(),m=new THREE.Matrix4(),pos=new THREE.Vector3();
    const solids:any[]=[];b.scene.traverse((o:any)=>{if(o.isMesh&&o.visible&&o.material?.depthWrite!==false)solids.push(o);});
    for(const f of b.dataFlows.filter((f:any)=>f.cls==='nvl'&&f.count>=26)){
      f.mesh.getMatrixAt(0,m);pos.setFromMatrixPosition(m).applyMatrix4(f.mesh.matrixWorld);
      const d=pos.clone().sub(camera),distance=d.length();ray.set(camera,d.normalize());
      const hits=ray.intersectObjects(solids,false).filter(h=>h.distance<distance-.005).map(h=>({name:h.object.name,type:h.object.type,point:h.point.toArray(),material:(h.object as any).material.name}));
      expect(f.mesh.visible && f.group.visible).toBe(true);
      expect(f.mesh.material.depthTest).toBe(true);
      // Overlay cores must render after opaque hardware. With depthWrite=false,
      // placing them in the opaque queue allows later hardware to erase them.
      expect(f.mesh.material.transparent).toBe(true);
      expect(f.mesh.material.depthWrite).toBe(false);
      expect(hits).toEqual([]);
      expect(Array.from(m.elements).every(Number.isFinite)).toBe(true);
      expect(pos.z).toBeCloseTo(-.522);
      const before=pos.clone();f.update(2.5);f.mesh.getMatrixAt(0,m);pos.setFromMatrixPosition(m);
      expect(pos.distanceTo(before)).toBeGreaterThan(.01);
      expect(f.group.parent===b.scene).toBe(true);
    }
  });
  it('token inspection shows bounded live text in power and data while other engineering views stay clear',()=>{
    const opts:any=options('rubin');opts.state.selected='tokens';const b=wrappers[2].build(opts);
    let now=performance.now();const clock=vi.spyOn(performance,'now').mockImplementation(()=>now);
    let sawReadout=false;const sequences=new Set<number>();
    const visible=()=>{const chunks:any[]=[];b.scene.traverse((o:any)=>{if(o.isSprite&&o.userData.tokenChunk&&o.visible)chunks.push(o);});return chunks;};
    // The readout rows are the pinned, fully opaque chunks; answer chunks still in
    // flight out of the package stay faint and never reach readout opacity.
    const rows=(chunks:any[])=>chunks.filter(o=>o.material.opacity>=.9);
    try {
      for(let frame=0;frame<180;frame++){
        now+=50;b.update(frame*.05,.05);
        const chunks=visible(),pinned=rows(chunks);expect(pinned.length).toBeLessThanOrEqual(3);
        for(const sp of chunks)if(!pinned.includes(sp)){expect(sp.userData.tokenChunk.lane).toBe('answer');expect(sp.material.opacity).toBeLessThan(.61);}
        if(pinned.length){sawReadout=true;
          const ys=pinned.map(o=>o.position.y).sort((a,b)=>a-b);
          for(let j=1;j<ys.length;j++)expect(ys[j]-ys[j-1]).toBeGreaterThan(.6);
          for(const sp of pinned){expect(sp.scale.x).toBeLessThanOrEqual(9.00001);expect(sp.scale.y).toBeLessThanOrEqual(.50001);expect(sp.userData.tokenChunk.words.length).toBeGreaterThan(0);expect(sp.material.toneMapped).toBe(false);sequences.add(sp.userData.tokenChunk.sequence);}
        }
        for(const [mode,selected]of [['heat','tokens'],['data',null],['data','hbm'],['power',null]]){
          opts.state.mode=mode;opts.state.selected=selected;b.update(frame*.05,0);expect(visible()).toHaveLength(0);
        }
        for(const mode of ['power','data']){
          opts.state.mode=mode;opts.state.selected='tokens';b.update(frame*.05,0);
          expect(rows(visible()).map(o=>o.userData.tokenChunk.sequence)).toEqual(pinned.map(o=>o.userData.tokenChunk.sequence));
        }
      }
      expect(sawReadout).toBe(true);expect(sequences.size).toBeGreaterThan(3);
    }finally{clock.mockRestore();}
  });
  it('compact Power view fits the context board and keeps the Tokens pin below the HUD band',()=>{
    // b.cameraByMode.power is now the overview pivot itself (compute-framing.js), not a detailSize
    // box to re-fit per aspect: carrying detailSize here made stage.js's cameraPreset() run the
    // part-view obstacle-avoidance search against the whole chip instead of using this pivot
    // directly (src/scenes/compute-framing.js's overviewPos comment). At this squarer-than-widescreen
    // aspect cameraPresetFor (the real runtime selector) picks the explicit `compact` pos, which
    // keeps the same pivot and only pulls the camera back along the same direction.
    const b=wrappers[2].build(options('gb200')),preset=cameraPresetFor(b.cameraByMode.power,947,850);
    const c=new THREE.PerspectiveCamera(35,947/850,.05,500);c.position.fromArray(preset.pos);c.lookAt(new THREE.Vector3(...preset.target));c.updateMatrixWorld(true);
    // The subject is the 9 cm package; the 12 cm board is supporting context.
    for(const x of [-4.5,4.5])for(const z of [-4.5,4.5]){const p=new THREE.Vector3(x,0,z).project(c);expect(Math.abs(p.x)).toBeLessThan(.96);expect(Math.abs(p.y)).toBeLessThan(.85);}
    const pin=new THREE.Vector3(...b.hotspots.tokens.pos).project(c);expect(pin.y).toBeLessThan(.65);expect(Math.abs(pin.x)).toBeLessThan(.85);
    expect(c.position.distanceTo(new THREE.Vector3(...preset.target))).toBeLessThan(b.camera.max);
  });
  it('the decorative adjacent rack no longer hides the inspected cabinet',()=>{
    // the inspected cabinet's half width: the NVL72's 600 mm, the DGX H100's 800 mm (dgx-h100-layout.js DGX_RACK.cabinet), and
    // the side cover's fasteners 55 mm outboard of it
    for(const [name,X] of [['compute-rack-gb200',.3],['compute-rack-h100',.4]] as const){
      const root=assets.get(name).scene;root.updateMatrixWorld(true);let blocked=0;
      for(const mesh of meshes(root)){
        const position=mesh.geometry.attributes.position,index=mesh.geometry.index,count=index?index.count:position.count;
        for(let i=0;i<count;i+=3){
          const center=new THREE.Vector3();for(let j=0;j<3;j++)center.add(new THREE.Vector3().fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld));center.multiplyScalar(1/3);
          if(center.x<-(X+.1)&&center.x>-(X+.65)&&center.y>.05&&center.y<2.2&&Math.abs(center.z)<.6)blocked++;
        }
      }
      expect(blocked).toBe(0);
    }
  });
  it('embedded chip and cabinet canvas images retain real pixel variation',()=>{
    for(const name of ['compute-chip-gb200','compute-chip-gb300','compute-chip-rubin','compute-chip-h100','compute-rack-gb200','compute-rack-h100']){
      const bytes=readFileSync(new URL(`../../public/models/${name}.glb`,import.meta.url)),length=bytes.readUInt32LE(12);
      const json=JSON.parse(bytes.subarray(20,20+length).toString()),offset=28+length;
      expect(json.images.length).toBeGreaterThan(0);
      for(const image of json.images){
        const view=json.bufferViews[image.bufferView],png=bytes.subarray(offset+view.byteOffset,offset+view.byteOffset+view.byteLength),data=[];
        for(let at=8;at+12<=png.length;){const n=png.readUInt32BE(at);if(png.toString('ascii',at+4,at+8)==='IDAT')data.push(png.subarray(at+8,at+8+n));at+=n+12;}
        // PNG filtered scanlines of the former transparent-black export had
        // only zero bytes. Varied scanline values prove actual drawn content
        // survived export; browser review checks its visual mapping.
        const count=data.reduce((n:any,b:any)=>n+b.length,0),joined=new Uint8Array(count);let at=0;
        for(const part of data){joined.set(part,at);at+=part.length;}
        expect(new Set(inflateSync(joined)).size).toBeGreaterThan(16);
      }
    }
  });
  // the fan wall hides the parts behind it: their pins stay off its face, through the wrapper's refit of the view (stage.js updatePins)
  it('h100: the fans view keeps the list of parts it has out of sight',()=>{
    const heat=wrappers[1].build(options('h100')).heatHotspots;
    expect(heat.fans.view.behind).toEqual(['gpuheat','cpuheat','psuheat','osfp']);
    for(const id of heat.fans.view.behind)expect(heat[id],id).toBeDefined();
  });
  // second review, 12/27/2026: a part keeps one finish at every level, and a GPU package carries no name of our own
  for(const id of ids)it(`${id}: one tab yellow, one black rack frame and a bare GPU substrate`,()=>{
    for(const i of [0,1]){
      const b=wrappers[i].build(options(id)),mats=new Map<any,string>(),names:string[]=[];
      b.scene.traverse((o:any)=>{if(o.isMesh){names.push(o.name);for(const m of [].concat(o.material) as any[])mats.set(m,m.name);}});
      const tabs=[...mats.keys()].filter((m:any)=>m.name==='Tray pull tab');
      expect(tabs.length,`${kinds[i]} tabs`).toBeGreaterThan(0);
      for(const m of tabs as any[])PULL_TAB.color.forEach((v:number,k:number)=>expect(m.color.toArray()[k]).toBeCloseTo(v,5));
      expect(names.some(n=>/GPU package marking/.test(n))).toBe(false);
      if(i===0)b.scene.traverse((o:any)=>{   // the rack's own metals: the pulled tray inside it wears the tray level's
        for(let p=o;p;p=p.parent)if(/tray hardware, pulled/.test(p.name))return;
        if(o.isMesh)for(const m of [].concat(o.material) as any[])if(m.color&&/^(Physical|NVLink cartridge|Tap-off|Parts panel)/.test(m.name)&&!m.map){const {r,g,b:blue}=m.color;expect(r<=g&&g<=blue&&blue>r*1.06&&blue<r*2.2,`${m.name} ${m.color.toArray()}`).toBe(false);}
      });
    }
  });
  for(const [i,kind]of kinds.entries())for(const id of ids)it(`${kind}/${id}: full replacement preserves all routes, hotspot coordinates and update contract`,()=>{
    const a=native[i].build(options(id)),b=wrappers[i].build(options(id));
    for(const key of ['flows','dataFlows','heatFlows'])expect(flowPaths(b,key)).toEqual(flowPaths(a,key));
    for(const key of ['hotspots','dataHotspots','heatHotspots'])expect(b[key]).toEqual(a[key]);
    expect(()=>{a.update(20,1/60);b.update(20,1/60);}).not.toThrow();
    const hardware=b.scene.children.find((o:any)=>o.name===`Blender complete ${kind} hardware`);
    expect(hardware).toBeDefined();expect(meshes(hardware).length).toBeGreaterThan(10);
    expect(b.scene.userData.blenderCompute.completeStaticHardware).toBe(true);
    expect(b.scene.userData.blenderCompute.replacedNativeMeshes).toBeGreaterThan(10);
    const dynamic=new Set();for(const key of ['flows','dataFlows','heatFlows'])for(const f of b[key]||[])f.group.traverse((o:any)=>dynamic.add(o));
    hardware.traverse((o:any)=>dynamic.add(o));
    const outside=meshes(b.scene).filter(o=>!dynamic.has(o)&&!o.isReflector&&!o.userData.computeDynamic&&!o.userData.nativeOverlay&&!o.userData.printed&&(Array.isArray(o.material)?o.material:[o.material]).some((m:any)=>!m.isMeshBasicMaterial&&!m.isShaderMaterial));
    expect(outside.length).toBe(0);
    expect(meshes(hardware).every(o=>Array.from(o.geometry.attributes.position.array).every(Number.isFinite))).toBe(true);
    expect(meshes(hardware).every(o=>o.geometry.userData.authoredIn==='Blender')).toBe(true);
    let metadata:any;hardware.traverse((o:any)=>{if(o.userData.ifxCompute)metadata=JSON.parse(o.userData.ifxCompute);});
    expect(metadata.fullStaticHardware).toBe(true);expect(metadata.scene).toBe(kind);
    const nativeBounds=new THREE.Box3(),authoredBounds=new THREE.Box3();
    a.scene.updateMatrixWorld(true);b.scene.updateMatrixWorld(true);
    for(const [scene,box] of [[a.scene,nativeBounds],[b.scene,authoredBounds]] as const)for(const mesh of meshes(scene)){
      // The studio ground is a rendering surface, not a hardware envelope.
      if(mesh.geometry.type==='PlaneGeometry'||mesh.isReflector||mesh.isSprite)continue;
      const candidate=new THREE.Box3().setFromObject(mesh),size=candidate.getSize(new THREE.Vector3());
      // (the rack's floor arrives in its model as a 20 m sheet; the floor's old grid lines, 16 m long, used to stand in
      // both scenes and hide that. The stage replaces any flat sheet 15 m square or more: studio-stage.js.)
      if(size.x>=15&&size.z>=15&&size.y<.1)continue;
      box.union(candidate);
    }
    // Catch metre/cm conversion failures without treating representative new
    // handles or camera annotation bounds as exact mechanical envelopes.
    const ratio=authoredBounds.getSize(new THREE.Vector3()).length()/nativeBounds.getSize(new THREE.Vector3()).length();
    expect(ratio).toBeGreaterThan(.8);expect(ratio).toBeLessThan(1.3);
  },30000);
  for(const [i,kind]of kinds.entries())it(`${kind}: rebuilds own their geometry, materials and textures`,()=>{
    const a=wrappers[i].build(options('gb200')),b=wrappers[i].build(options('gb200'));
    const ma=meshes(a.scene.children.find((o:any)=>o.name===`Blender complete ${kind} hardware`)),mb=meshes(b.scene.children.find((o:any)=>o.name===`Blender complete ${kind} hardware`));
    expect(ma.length).toBe(mb.length);ma.forEach((m,j)=>{
      expect(m.geometry===mb[j].geometry).toBe(false);expect(m.material===mb[j].material).toBe(false);
      const am=Array.isArray(m.material)?m.material:[m.material],bm=Array.isArray(mb[j].material)?mb[j].material:[mb[j].material];
      am.forEach((material:any,k:number)=>{for(const key of Object.keys(material))if(material[key]?.isTexture)expect(material[key]===bm[k][key]).toBe(false);});
    });
  });
  for(const mobile of [false,true])it(`GPU emissive animation uses a semantic surface key, mobile=${mobile}`,()=>{
    const opts=options('gb200');opts.quality.mobile=mobile;const b=wrappers[2].build(opts);
    const hardware=b.scene.children.find((o:any)=>o.name==='Blender complete chip hardware');
    const materials=[...new Set(meshes(hardware).flatMap(o=>Array.isArray(o.material)?o.material:[o.material]))] as any[];
    const dies=materials.filter(m=>m.userData.ifxAnimatedSurface==='gpu-die'),rest=materials.filter(m=>!m.userData.ifxAnimatedSurface);
    const covers=meshes(hardware).filter(o=>(Array.isArray(o.material)?o.material:[o.material]).some((m:any)=>m.userData.ifxCoverSurface==='ihs'));
    expect(covers.length).toBeGreaterThan(0);expect(covers.every(o=>!o.visible)).toBe(true);
    expect(dies.length).toBeGreaterThan(0);const baseline=rest.map(m=>[m.emissive?.getHex(),m.emissiveIntensity]);
    opts.state.mode='heat';b.update(3,1/60);expect(dies.every(m=>m.emissive.getHex()===0xff6a1a&&m.emissiveIntensity>.45)).toBe(true);
    expect(covers.every(o=>o.visible)).toBe(true);
    expect(rest.map(m=>[m.emissive?.getHex(),m.emissiveIntensity])).toEqual(baseline);
    opts.state.mode='data';b.update(4,1/60);expect(dies.every(m=>m.emissive.getHex()===0x6fd8ff&&m.emissiveIntensity<.3)).toBe(true);
    expect(covers.every(o=>!o.visible)).toBe(true);
    const repeated=meshes(b.scene).filter(m=>m.userData.computeDynamic==='bga'||m.userData.computeDynamic==='c4');
    expect(repeated.map(m=>m.count)).toEqual([676,1088]);expect(repeated.every(m=>m.geometry.userData.authoredIn==='Blender')).toBe(true);
  });
});



describe('generation-specific compute hardware',()=>{
 it('closes each GPU package: every layer seats on the one below, and opening puts the model back',()=>{
  // chip.js packageStack and compute-blender.js packageStack (12/03/2026: the Unreal build's assembled opening)
  const chipI=kinds.indexOf('chip');
  for(const id of ids){
   const opts:any=options(id),b=wrappers[chipI].build(opts),S=b.scene.userData.packageStack,P=b.presentation;
   expect(S.map((l:any)=>l.id)).toEqual(['substrate','bumps','interposer','dies','lid']);
   for(let i=1;i<S.length;i++){expect(S[i].cut).toBeGreaterThan(S[i-1].cut);expect(S[i].drop).toBeGreaterThan(S[i-1].drop);}
   expect(P.startClosed).toBe(true);expect(P.explode).toBe(1);expect(P.hidePins).toBe(false);
   expect(P.openOnPick).toBe(false);expect(P.ridePins).toBe(true);
   let hardware:any;b.scene.traverse((o:any)=>{if(/complete .*hardware/i.test(o.name||'')&&!hardware)hardware=o;});
   const box=new THREE.Box3(),v=new THREE.Vector3();
   const tops=()=>{b.scene.updateMatrixWorld(true);const hi=S.map(()=>-Infinity),lo=S.map(()=>Infinity);let all=-Infinity;
    b.scene.traverse((o:any)=>{if(!o.isMesh||o.isSprite)return;let shown=true,hw=false;for(let q=o;q;q=q.parent){if(!q.visible)shown=false;if(q===hardware||q.userData?.computeDynamic)hw=true;}
     if(!shown||!hw)return;box.setFromObject(o);const mats=Array.isArray(o.material)?o.material:[o.material];if(mats.some((m:any)=>m.userData?.ifxCoverSurface==='ihs'))return;all=Math.max(all,box.max.y);});
    return all;};
   const open=tops();const rest=new Map<any,number[]>();b.scene.traverse((o:any)=>{if(!o.isSprite)rest.set(o,[o.position.y,o.scale.y]);});   // (token sprites move with the clock)
   const openPins={balls:b.hotspots.balls.pos[1],cpo:b.dataHotspots.cpo.pos[1],interposer:b.hotspots.interposer.pos[1],dies:b.hotspots.dies.pos[1],hbm:b.hotspots.hbm.pos[1],tokens:b.hotspots.tokens.pos[1],tim:b.heatHotspots.tim.pos[1]};
   const openViews={dies:b.hotspots.dies.view.target[1],tokens:b.hotspots.tokens.view.focus[1],tim:b.heatHotspots.tim.view.target[1]};
   opts.state.tokenMath=true;const openMathFocus=b.hotspots.tokens.view.focus[1];opts.state.tokenMath=false;
   P.setExplode(0,{immediate:true});
   expect(P.hidePins).toBe(false);
   const [sub,,inter,dies,lid]=S,closed=tops(),C=b.scene.userData.packageClosed;
   // apart, the dies and stacks end about 3.4 cm up; closed, the package (board, balls, substrate, bumps, interposer, dies) is under 1 cm.
   // It is ground flat (12/26/2026): the tall cut-open stacks come down to the dies' own height, and Vera Rubin's wears its lid on top.
   const flat=C.dieTop-dies.drop;expect(C.solidLid).toBe(id==='rubin');expect(C.grow).toBeCloseTo(PACKAGE_HEIGHTS.stackOpen-PACKAGE_HEIGHTS.stack,9);
   expect(open).toBeGreaterThan(3);expect(closed).toBeLessThan(1);expect(open-dies.drop-C.grow).toBeCloseTo(flat,2);
   expect(closed).toBeCloseTo(C.solidLid?C.lidTop-lid.drop:flat,2);
   const topOf=(name:RegExp)=>{const all=new THREE.Box3();meshes(hardware).filter(o=>name.test(o.material.name)&&o.visible).forEach(o=>all.expandByObject(o));return all.max.y;};
   for(const part of [/^GPU die silicon backside/,/^HBM molded top/])expect(topOf(part)).toBeCloseTo(flat,2);
   // the mold ends a hairline under the silicon, the ring a little lower, and the lid lies on both without a gap
   const mold=topOf(/^Package mold/),ring=topOf(/^Nickel plated steel stiffener/);
   expect(mold).toBeLessThan(topOf(/^GPU die silicon backside/));expect(mold).toBeGreaterThan(flat-.01);expect(ring).toBeLessThan(flat);expect(flat-ring).toBeCloseTo(PACKAGE_HEIGHTS.ringBelow,1);
   // Vera Rubin: a part under the lid raises the lid alone, and it comes back when the part is dropped
   if(C.solidLid){
    const dieY=b.hotspots.dies.pos[1];opts.state.selected='dies';for(let k=0;k<100;k++)b.update(k/60,1/60);
    expect(P.lidLift).toBe(1);expect(P.amount).toBe(0);expect(topOf(/^GPU die silicon backside/)).toBeCloseTo(flat,2);expect(topOf(/^Heat spreader lid/)).toBe(-Infinity);
    expect(b.hotspots.dies.pos[1]).toBeLessThan(dieY);
    opts.state.selected=null;for(let k=0;k<100;k++)b.update(2+k/60,1/60);expect(P.lidLift).toBe(0);expect(tops()).toBeCloseTo(closed,6);
   }
   // tokens leave by the surface that shows, and a pin whose part is under the lid stands on the lid
   const over=C.solidLid?C.lidTop-lid.drop-flat:0,under=(y:number)=>C.solidLid?Math.max(y,C.lidTop-lid.drop+.04):y;
   // pins and part views ride their layers down while closed; tokens (and Show the math) ride the dies
   expect(b.hotspots.balls.pos[1]).toBeCloseTo(openPins.balls,6);
   expect(b.dataHotspots.cpo.pos[1]).toBeCloseTo(openPins.cpo-sub.drop,6);
   expect(b.hotspots.interposer.pos[1]).toBeCloseTo(under(openPins.interposer-inter.drop),6);
   expect(b.hotspots.dies.pos[1]).toBeCloseTo(under(openPins.dies-dies.drop),6);
   expect(b.hotspots.hbm.pos[1]).toBeCloseTo(under(openPins.hbm-dies.drop-C.grow),6);
   expect(b.hotspots.tokens.pos[1]).toBeCloseTo(openPins.tokens-dies.drop+over,6);
   expect(b.heatHotspots.tim.pos[1]).toBeCloseTo(openPins.tim-lid.drop,6);
   expect(b.hotspots.dies.view.target[1]).toBeCloseTo(openViews.dies-dies.drop,6);
   expect(b.hotspots.tokens.view.focus[1]).toBeCloseTo(openViews.tokens-dies.drop,6);
   expect(b.heatHotspots.tim.view.target[1]).toBeCloseTo(openViews.tim-lid.drop,6);
   opts.state.tokenMath=true;expect(b.hotspots.tokens.view.focus[1]).toBeCloseTo(openMathFocus-dies.drop,6);opts.state.tokenMath=false;
   P.setExplode(1,{immediate:true});
   expect(b.hotspots.dies.pos[1]).toBeCloseTo(openPins.dies,6);
   expect(b.hotspots.tokens.view.focus[1]).toBeCloseTo(openViews.tokens,6);
   opts.state.tokenMath=true;expect(b.hotspots.tokens.view.focus[1]).toBeCloseTo(openMathFocus,6);opts.state.tokenMath=false;
   b.scene.traverse((o:any)=>{if(rest.has(o)){expect(o.position.y).toBeCloseTo(rest.get(o)![0],9);expect(o.scale.y).toBeCloseTo(rest.get(o)![1],9);}});
   expect(b.scene.userData.packageStackBuilt.movers).toBeGreaterThan(10);
  }
 });
 it('the trays carry the packages closed: one level surface in a metal ring, or under one lid, and what cools them sits on it',()=>{
  // tools/patch-tray-packages.mjs and tools/blender/rubin-tray-kit.py (12/26/2026), tray units of 10 cm
  for(const id of ids){
   const b=wrappers[1].build(options(id)),hardware=b.scene.getObjectByName('Blender complete tray hardware');b.scene.updateMatrixWorld(true);
   const v=new THREE.Vector3();
   const tops=(name:RegExp)=>{let hi=-Infinity;for(const o of meshes(hardware))if(name.test(o.material.name)){const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)hi=Math.max(hi,v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).y);}return hi;};
   const die=tops(/^GPU die silicon backside/);expect(Math.abs(tops(/^HBM molded top/)-die)).toBeLessThan(.001);
   let top=die;
   if(id==='rubin'){top=tops(/^Package lid, satin metal/);expect(top).toBeGreaterThan(die);expect(top-die).toBeLessThan(.025);}
   else{const mold=tops(/^Package mold/),ring=tops(/^Package ring/);expect(mold).toBeLessThan(die);expect(die-mold).toBeLessThan(.0025);expect(die-ring).toBeCloseTo((PACKAGE_HEIGHTS.ringBelow-(((GPU_PACKAGE as any)[id].stiffener.thick??PACKAGE_HEIGHTS.ring)-PACKAGE_HEIGHTS.ring))*.1,3);}
   // straight up from every GPU of the level: the cold plate or heat sink is the next thing, within half a millimeter, and never inside it
   const ray=new THREE.Raycaster();let gpus=0;
   for(const d of (b.powerDraw as any[]).filter(d=>/^gpu-\d+$/.test(d.id))){gpus++;
    ray.set(new THREE.Vector3(d.at[0]+.09,top+.0001,d.at[2]+.05),new THREE.Vector3(0,1,0));const hit=ray.intersectObject(hardware,true)[0];
    expect(hit,`${id} ${d.id}: nothing sits on it`).toBeDefined();expect(hit.distance,`${id} ${d.id}`).toBeLessThan(.006);}
   expect(gpus).toBe(id==='h100'?8:4);
  }
 });
 it('loads each requested generation rather than silently aliasing another asset',()=>{
  for(const id of ids)for(const [i,kind]of kinds.entries()){
   const b=wrappers[i].build(options(id));expect(b.scene.userData.blenderCompute.asset).toBe(`compute-${kind}-${id}.glb`);
   let meta:any;assets.get(`compute-${kind}-${id}`).scene.traverse((o:any)=>{if(o.userData.ifxCompute)meta=JSON.parse(o.userData.ifxCompute);});expect(meta.accel).toBe(id);
  }
 });
 it('keeps the service switch tray within the nine-tray census, and its two or four ASICs lie under its own covers',()=>{
  for(const id of ['gb200','gb300','rubin']){
   const b=wrappers[0].build(options(id)),g=b.scene.userData.computeGeneration;
   expect(g.computeTrays).toBe(18);expect(g.switchTrays).toBe(9);expect(g.openedSwitchChips).toBe(id==='rubin'?4:2);
   // The opened tray is NVIDIA's (12/26/2026, L3.11): its ASICs are covered, as in the figures. Straight down at each of the
   // positions the flows and the power draw use, the first solid is the tray's own hardware, inside its height.
   const m=meshes(b.scene).filter(o=>!Array.isArray(o.material)&&/^Tray /.test(o.material.name));
   expect(m.length).toBeGreaterThan(10);
   // the opened switch tray's frame and chip positions as rack.js reports them (scene.userData.switchTray)
   const st=b.scene.userData.switchTray,sy=st.y,sz=st.z,positions=st.chips;
   expect(positions).toHaveLength(id==='rubin'?4:2);
   b.scene.updateMatrixWorld(true);
   for(const [x,z]of positions){
    const hit=new THREE.Raycaster(new THREE.Vector3(x,sy+.022,sz+z),new THREE.Vector3(0,-1,0),0,.05).intersectObjects(m,false)[0];
    expect(hit,`${id} ASIC at ${x}, ${z}`).toBeDefined();expect(hit.point.y).toBeGreaterThan(st.floor);expect(hit.point.y).toBeLessThan(st.floor+.0436);
   }
  }
 });
 it('Rubin uses a fanless two-bay tray, eight NICs and hose-fed cooling channels',()=>{
  const b=wrappers[1].build(options('rubin'));
  expect(b.scene.userData.computeGeneration).toMatchObject({gpus:4,cpus:2,fans:0,midplane:true,nicCount:8,nicAssemblies:2,dpuCount:1,opticalPorts:8});
  expect(meshes(b.scene).filter(o=>o.userData.computeDynamic==='rotor'&&o.count>0)).toHaveLength(0);
  expect(b.heatHotspots.manifold).toBeDefined();expect(b.heatHotspots.fans).toBeUndefined();
  expect(b.heatFlows.filter((f:any)=>f.cls==='air')).toHaveLength(0);
  const hardware=b.scene.getObjectByName('Blender complete tray hardware');hardware.updateMatrixWorld(true);
  const ray=new THREE.Raycaster();
  // the coolant is drawn on top of the hose, plate or header it runs in (close-up review 12/25/2026, L4.10, round 2: over bare
  // board its line was a pipe's width off the branch): the cooling lies right under every point of it, within the few
  // millimeters the line is lifted by, but for the short step from one hose to the next.
  for(const f of b.heatFlows.filter((f:any)=>['cool','warm'].includes(f.cls))){let on=0,n=0;const off:string[]=[];
   for(let u=.05;u<.96;u+=.05){const p=f.path.getPoint(u);ray.set(new THREE.Vector3(p.x,p.y+.12,p.z),new THREE.Vector3(0,-1,0));const under=(ray.intersectObject(hardware,true)[0]?.distance??99)-.12;
    n++;if(under>-.02&&under<.06)on++;else off.push(`${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}: ${under.toFixed(3)}`);}
   expect(n-on,`${f.routeId} ${off}`).toBeLessThanOrEqual(1);}
  // the chip on each Vera package is dark silicon, and nothing round is left at a rail's end when the loop lifts 
  expect(meshes(b.scene).filter(o=>o.material.name==='Vera die silicon')).toHaveLength(1);
  for(const x of [-2.02,2.02]){const box=new THREE.Box3(new THREE.Vector3(x-.05,.5,-4.52),new THREE.Vector3(x+.05,.6,-4.40)),v=new THREE.Vector3();let left=0;
   for(const o of meshes(hardware).filter(o=>/^Blender_hardware/.test(o.name))){const q=o.geometry.attributes.position;for(let i=0;i<q.count;i++)if(box.containsPoint(v.fromBufferAttribute(q,i).applyMatrix4(o.matrixWorld)))left++;}
   expect(left).toBe(0);}
 }, 60000);
 it('H100 optical-module and NIC cameras clear the physical enclosure walls',()=>{
  const b=wrappers[1].build(options('h100')),hardware=b.scene.getObjectByName('Blender complete tray hardware');hardware.updateMatrixWorld(true);
  const ray=new THREE.Raycaster();
  for(const id of ['osfp','cx']){
   const h=b.dataHotspots[id],camera=new THREE.Vector3(...h.view.pos),p=new THREE.Vector3(...h.pos),d=p.clone().sub(camera),length=d.length();ray.set(camera,d.normalize());
   const hits=ray.intersectObject(hardware,true).filter((hit:any)=>hit.distance<length-.12);expect(hits.map((h:any)=>({name:h.object.name,point:h.point.toArray()})),id).toEqual([]);
  }
 });
});

it('every part view avoids distant opaque obstructions in all generations',()=>{
 const issues:any[]=[];
 for(const id of ids)for(const [index,kind]of kinds.entries()){
  const b=wrappers[index].build(options(id)),hardware=b.scene.getObjectByName(`Blender complete ${kind} hardware`);hardware.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),seen=new Set();
  for(const hs of [b.hotspots,b.dataHotspots,b.heatHotspots])for(const [part,h]of Object.entries(hs) as [string,any][]){
   const key=part+JSON.stringify(h.view);if(seen.has(key))continue;seen.add(key);
   // a part that lies under the tray's cooling is viewed with the cooling lifted, as picking it does (cooling-lift.js)
   if(b.cooling){b.cooling.set(b.cooling.liftOnPick.includes(part),{immediate:true});hardware.updateMatrixWorld(true);}
   const p=new THREE.Vector3(...h.pos),camera=new THREE.Vector3(...h.view.pos),d=p.clone().sub(camera),length=d.length();ray.set(camera,d.normalize());
   const blocked=ray.intersectObject(hardware,true).find((hit:any)=>hit.distance<length-(kind==='rack'?.16:.4)&&hit.object.visible&&!(Array.isArray(hit.object.material)?hit.object.material.every((m:any)=>m.transparent):hit.object.material.transparent));
   if(blocked)issues.push({id,kind,part,remaining:Math.round((length-blocked.distance)*100)/100,point:blocked.point.toArray().map(v=>+v.toFixed(2))});
  }
 }
 expect(issues).toEqual([]);
}, 60000);


it('exported GPU packages have the expected live HBM sites and stack heights',()=>{
 for(const id of ids){
  const b=wrappers[2].build(options(id)),m=b.scene.userData.computePackage,model=options(id).model;
  expect(m.gpuDies).toBe(id==='h100'?1:2);expect(m.liveHbmStacks).toBe(model.accel.hbm.stacks);expect(m.hbmDramLayers).toBe(model.accel.hbm.layers);
  expect(m.nvlinkLinks).toBe(model.accel.nvlink.linksPerGpu);
  expect(b.heatFlows.filter((f:any)=>f.thermalOrigin==='hbm').every((f:any)=>f.cls==='hot')).toBe(true);
  // the stack tops are bare molded compound, as on the real parts (no printed memory type since the 10/30/2026 audit)
  const tops=meshes(b.scene).filter(o=>(Array.isArray(o.material)?o.material:[o.material]).some((mat:any)=>mat.name.startsWith('HBM molded top')));
  expect(tops.length).toBeGreaterThan(0);b.scene.updateMatrixWorld(true);
  expect(meshes(b.scene).some(o=>(Array.isArray(o.material)?o.material:[o.material]).some((mat:any)=>/HBM printed top/.test(mat.name)))).toBe(false);
  // each site's centre, nudged toward the package's outer corner (H100's spare is the last site, +x +z)
  const sites=GPU_PACKAGE[id as 'h100'].hbm.sites.map(([x,z])=>[x+Math.sign(x)*.07,z]);
  const ray=new THREE.Raycaster();let hits=0;
  for(const [i,[x,z]]of sites.entries()){
   ray.set(new THREE.Vector3(x,5,z),new THREE.Vector3(0,-1,0));const hit=ray.intersectObjects(tops,true)[0];
   if(id==='h100'&&i===5){expect(hit).toBeUndefined();continue;}
   // one molded block per stack, drawn about 3x its real height (hbm-stack-drawing)
   expect(hit).toBeDefined();expect(hit.point.y).toBeCloseTo(3.40,3);hits++;
  }
  expect(hits).toBe(model.accel.hbm.stacks);
 }
});

it('H100 optical paths exit through an open rear IO plane',()=>{
 const b=wrappers[1].build(options('h100')),hardware=b.scene.getObjectByName('Blender complete tray hardware');hardware.updateMatrixWorld(true);
 const ray=new THREE.Raycaster();
 for(const x of [-.375,-.125,.125,.375]){
  ray.set(new THREE.Vector3(x,.94,-4.8),new THREE.Vector3(0,0,1));
  const solid=ray.intersectObject(hardware,true).find((h:any)=>h.point.z>=-4.515&&h.point.z<=-4.485);
  expect(!!solid,`open optical aperture at x=${x}`).toBe(false);
 }
});

it('Rubin scale-out overlays terminate on all eight NIC package regions',()=>{
 const b=wrappers[1].build(options('rubin'));
 const outputs=b.dataFlows.filter((f:any)=>f.rubinNicOutput);
 expect(outputs.length).toBe(8);
 for(let gpu=0;gpu<4;gpu++)expect(outputs.filter((f:any)=>f.rubinNicOutput.gpu===gpu).map((f:any)=>f.rubinNicOutput.startZ)).toEqual([2.06,2.48]);   // out of the front edges of the bay's two rows of ConnectX-9
});

it('Rubin NIC PCIe starts at Vera; electrical SerDes reaches the optical cages',async()=>{
 const RL:any=await import('./rubin-tray-layout.js');
 const b=wrappers[1].build(options('rubin'));
 const roots=b.dataFlows.filter((f:any)=>Number.isInteger(f.rubinPcieRoot));
 expect(roots).toHaveLength(4);
 for(const f of roots){
  expect(f.cls).toBe('pcie');
  const [x,z]=RL.RUBIN_CPU[f.rubinPcieRoot],p=f.path.getPoint(0);   // under Vera's front edge
  expect(Math.abs(p.x-x)).toBeLessThan(.375);expect(p.z-z).toBeGreaterThan(0);expect(p.z-z).toBeLessThan(.45);
 }
 expect(b.dataFlows.filter((f:any)=>f.rubinNicOutput).every((f:any)=>f.cls==='eth')).toBe(true);   // the legend's "To the NIC and optics"
});

// NVIDIA, "Inside the NVIDIA Vera Rubin Platform" (01/05/2026), Figure 17 "LPDDR5X SOCAMM": four modules on each side of Vera,
// eight per CPU (Tom's Hardware 10/29/2025: "8 SOCAMM modules"), each a narrow strip of four packages. The site drew two
// wide modules per CPU until 10/31/2026.
it('Vera carries eight SOCAMM modules, four on each side, four packages each, in the shipped tray',async()=>{
 const R:any=await import('./tray-rubin.js'),S=R.RUBIN_SOCAMM,b=wrappers[1].build(options('rubin'));
 expect(b.scene.userData.computeGeneration).toMatchObject({memoryModules:'SOCAMM LPDDR5X',socammPerCpu:8,lpddrPerCpu:32});
 // a SOCAMM2-size strip (about 14 x 90 mm) along the board, side by side at about 15 mm pitch
 expect(S.len).toBeCloseTo(.9,9);expect(S.w).toBeGreaterThanOrEqual(.12);expect(S.w).toBeLessThanOrEqual(.14);expect(S.pitch).toBeLessThanOrEqual(.15);
 expect(S.pkg.z).toHaveLength(4);expect(S.screwZ[0]).toBeCloseTo(-S.screwZ[2],9);
 const hardware=b.scene.getObjectByName('Blender complete tray hardware');hardware.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
 R.RUBIN_CPU.forEach(([cx,cz]:number[],cpu:number)=>{
  const mods=R.RUBIN_SOCAMM_AT.filter((m:any)=>m.cpu===cpu);
  expect(mods).toHaveLength(8);
  for(const side of [-1,1]){
   const xs=mods.filter((m:any)=>m.side===side).map((m:any)=>m.x).sort((a:number,c:number)=>a-c);
   expect(xs).toHaveLength(4);
   for(let k=1;k<4;k++)expect(xs[k]-xs[k-1]).toBeCloseTo(S.pitch,9);
   // beside Vera's package, inside its 2.02-wide board and 2 cm clear of its edges (the Blender service rails)
   for(const x of xs){expect(Math.abs(x-cx)-S.w/2).toBeGreaterThan(S.cpuW/2);expect(Math.abs(x-cx)+S.w/2).toBeLessThan(1.01-.02);}
  }
  // every package is in the shipped Blender tray: a top face at the package height under each one
  for(const m of mods)for(const pz of S.pkg.z){
   ray.set(new THREE.Vector3(m.x,2,cz+pz),down);
   expect(ray.intersectObject(hardware,true).some((h:any)=>Math.abs(h.point.y-.174)<.004),`SOCAMM package at x ${m.x.toFixed(3)} z ${(cz+pz).toFixed(3)}`).toBe(true);
  }
 });
 // the power layer draws each of the 2 x 8 x 4 packages on its module
 const lp=b.powerDraw.filter((p:any)=>p.part==='lpddr');
 expect(lp).toHaveLength(64);
 for(const p of lp)expect(R.RUBIN_SOCAMM_AT.some((m:any)=>Math.abs(p.at[0]-m.x)<1e-9&&Math.abs(p.at[2]-m.z)<S.len/2)).toBe(true);
}, 60000);

// NVIDIA's compute tray figures (the same blog's Figure 18 and the Vera Rubin NVL72 tray figures; read again 12/26/2026 for the
// shared tray model): one BlueField-4 in the middle bay, between the two ConnectX-9 bays and level with them.
it('the BlueField-4 sits between the two ConnectX-9 bays, and its flows, glow and pin follow it',async()=>{
 const R:any=await import('./tray-rubin.js'),RL:any=await import('./rubin-tray-layout.js'),D=R.RUBIN_CENTER_BAYS.dpu,b=wrappers[1].build(options('rubin')),at=[D.pkgX,D.pkgZ];
 const plate=R.RUBIN_COLD_PLATES.find((p:any)=>p.kind==='dpu');
 expect([plate.x,plate.z]).toEqual(R.RUBIN_DPU);expect(at).toEqual(R.RUBIN_DPU);
 // one row of three: the plates share a center line, and the BlueField-4's board keeps clear of both ConnectX-9 bays
 for(const p of R.RUBIN_COLD_PLATES.filter((q:any)=>q.kind==='nic')){expect(p.z).toBeCloseTo(plate.z,9);expect(Math.abs(p.x-D.x)).toBeGreaterThan((p.w+D.w)/2);}
 expect(plate.z-plate.d/2).toBeGreaterThan(RL.RUBIN_TRAY.midplane.z);
 // the shipped tray: the BlueField-4 package under its cold block
 const hardware=b.scene.getObjectByName('Blender complete tray hardware');hardware.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),hitsAt=(x:number,z:number)=>{ray.set(new THREE.Vector3(x,2,z),new THREE.Vector3(0,-1,0));return ray.intersectObject(hardware,true).map((h:any)=>h.point.y);};
 expect(hitsAt(at[0]+.1,at[1]-.1).some(y=>Math.abs(y-.212)<.004),'BlueField-4 lid top').toBe(true);
 // power glow, data pin and heat streams on it
 const pd=b.powerDraw.find((p:any)=>p.id==='dpu');expect(pd.at[0]).toBeCloseTo(at[0],9);expect(pd.at[2]).toBeCloseTo(at[1],9);
 expect(b.dataHotspots.dpu.pos[0]).toBeCloseTo(at[0],9);expect(b.dataHotspots.dpu.pos[2]).toBeCloseTo(at[1],9);
 const heat=b.heatFlows.filter((f:any)=>f.heat?.source==='dpu');expect(heat.length).toBeGreaterThan(0);
 const near=(p:any,r:number)=>Math.hypot(p.x-at[0],p.z-at[1])<r;
 expect(heat.some((f:any)=>near(f.path.getPoint(0),plate.w)||near(f.path.getPoint(1),plate.w))).toBe(true);
 // its 12 V feed ends on it, and its network lanes run from its package to its two ports in the face
 expect(b.flows.some((f:any)=>f.cls==='bus12'&&near(f.path.getPoint(1),D.pkg))).toBe(true);
 const lanes=b.dataFlows.filter((f:any)=>f.rubinDpuOutput);expect(lanes).toHaveLength(1);
 const [s,e]=[lanes[0].path.getPoint(0),lanes[0].path.getPoint(1)],F=R.RUBIN_FRONT;
 expect(near(s,D.pkg)).toBe(true);expect(F.dpuPortX.some((x:number)=>Math.abs(e.x-x)<.14)).toBe(true);expect(e.z).toBeLessThan(F.faceZ+.02);expect(e.z).toBeGreaterThan(F.faceZ-.9);
}, 60000);

it('rack optics seat on compute units, retain generation port counts and terminate their patch leads',()=>{
 for(const id of ids){
  const b=wrappers[0].build(options(id)),info=b.scene.userData.rackOptics;
  const count=id==='h100'?4:18;
  expect(info.cagesPerTray).toBe(id==='rubin'?8:4);
  expect(info.modules).toHaveLength(count*info.cagesPerTray);   // every cage the tray level populates is populated
  expect(info.storageCages).toHaveLength(count*(id==='gb200'||id==='h100'?4:2));   // Rubin: BlueField-4's two ports
  expect(info.modules.filter((m:any)=>m.pulled)).toHaveLength(info.cagesPerTray);   // the pulled tray shows every module full length
  for(const m of info.modules){
   if(id!=='h100')expect(m.row<12||m.row>20).toBe(true); // no optics on NVLink switch trays
   expect(m.capacityGbps).toBe(id==='gb200'?400:800);
   expect(m.connectors).toBe(id==='h100'?2:1);   // only the DGX H100's modules are twin-port; GB300's is single-port 800G DR4 (lid-labels.js)
  }
  const trunks=b.dataFlows.filter((f:any)=>f.rackOpticalTrunk);
  expect(trunks).toHaveLength(8);
  for(const f of trunks){
   const end=f.path.getPoint(1);
   if(id==='h100'){
    expect(end.x).toBeGreaterThan(.08);expect(end.x).toBeLessThan(.32);
    expect(end.y).toBeCloseTo(3.665,6);expect(end.z).toBeCloseTo(-1.58,6);
    // Side-wall crossings happen above the 3.71 m rim; the long run is inside.
    for(const curve of f.path.curves)for(const p of [curve.getPoint(0),curve.getPoint(1)]){
     if(p.z<-1.2){expect(p.x).toBeGreaterThan(.08);expect(p.x).toBeLessThan(.32);expect(p.y).toBeCloseTo(3.665,6);}
     if(Math.abs(p.x-.06)<.012||Math.abs(p.x-.34)<.012)expect(p.y).toBeGreaterThan(3.73);
    }
   } else {
    // NVL72: the runway runs along the row (x) over the rack centerline; trunks end along it, inside its walls
    expect(end.x).toBeCloseTo(-2.1,6);expect(end.y).toBeCloseTo(3.665,6);expect(Math.abs(end.z)).toBeLessThan(.13);
    for(const curve of f.path.curves)for(const p of [curve.getPoint(0),curve.getPoint(1)]){
     if(p.x<-.4){expect(Math.abs(p.z)).toBeLessThan(.13);expect(p.y).toBeCloseTo(3.665,6);}
     if(Math.abs(Math.abs(p.z)-.14)<.012)expect(p.y).toBeGreaterThan(3.73);
    }
   }
  }
  const links=b.dataFlows.filter((f:any)=>f.rackOpticalLink);
  expect(links).toHaveLength(count*info.cagesPerTray*(id==='h100'?2:1));   // one lead per connector on every populated cage
  const hardware=b.scene.getObjectByName('Blender complete rack hardware');hardware.updateMatrixWorld(true);
  // Limit intersections to the connector boots. Testing every screw, chassis
  // face and cable triangle for every lead needlessly scales with rack detail.
  // Every rack's boots are drawn with their leads (rack-optics.js), over the modules of the shipped fronts and rears.
  const connectors=meshes(b.scene).filter(o=>(Array.isArray(o.material)?o.material:[o.material]).some((m:any)=>m.name.startsWith('MPO APC connector boot')));
  expect(connectors.length).toBeGreaterThan(0);
  // the jackets are drawn natively along their routes (rack-optics.js), not baked into the GLB
  const cables=meshes(b.scene).filter(o=>(Array.isArray(o.material)?o.material:[o.material]).some((m:any)=>m.name.startsWith('Optical patch cable jacket')));
  expect(cables.length).toBeGreaterThan(0);
  for(const cable of cables){
   const box=new THREE.Box3().setFromObject(cable);
   // NVL72 trunks continue along the row runway to its end (x -2.1); nothing passes the rack's open +x side
   expect(box.min.x).toBeGreaterThan(id==='h100'?-.3:-2.2);expect(box.max.x).toBeLessThan(.3);
  }

  const ray=new THREE.Raycaster();
  for(const f of links){
   expect(f.rackOpticalLink.managed).toBe(true);
   for(const segment of f.path.curves) {
    for(const p of [segment.getPoint(0),segment.getPoint(1)]) {
     expect(Math.abs(p.x)).toBeLessThan(.29);
     expect(p.z).toBeLessThan(1.55);
    }
   }
   expect(f.path.getPoint(0).toArray()).toEqual(f.rackOpticalLink.start);
   expect(f.path.getPoint(1).distanceTo(new THREE.Vector3(...f.rackOpticalLink.end))).toBeLessThan(1e-8);
   expect(f.ribbonIntensity).toBeLessThan(.4);
   // A connector must actually exist in the shipped Blender asset behind the fiber.
   ray.set(new THREE.Vector3(...f.rackOpticalLink.start),new THREE.Vector3(0,0,id==='h100'?1:-1));
   const hit=ray.intersectObjects(connectors,false).find((h:any)=>h.distance<.035);
   expect(hit,`${id} row ${f.rackOpticalLink.row} seated fiber connector`).toBeDefined();
  }
 }
});

it('compute studio adds exact-path batched motion to all three hardware scales',async()=>{
 const {applyComputeArtDirection}=await import('./compute-art-direction.js');
 for(const [index,wrapper]of wrappers.entries()){
  const opts=options('rubin'),b=wrapper.build(opts);
  const before=['flows','dataFlows','heatFlows'].map(k=>b[k].map((f:any)=>f.path.curves.map((c:any)=>[c.getPoint(0).toArray(),c.getPoint(1).toArray()])));
  applyComputeArtDirection({built:b,level:index+3,quality:opts.quality});
  expect(b.flowRibbons.batches).toHaveLength(3);expect(b.flowRibbons.drawCallsPerVisibleLayer).toBe(2);
  expect(b.scene.userData.computeArtDirection).toBe('studio-streams-v2');
  expect(['flows','dataFlows','heatFlows'].map(k=>b[k].map((f:any)=>f.path.curves.map((c:any)=>[c.getPoint(0).toArray(),c.getPoint(1).toArray()])))).toEqual(before);
  for(const key of ['flows','heatFlows'])for(const f of b[key])f.group.visible=false;
  b.update(1,.016);
  expect(b.flowRibbons.batches.filter((v:any)=>v.group.visible).map((v:any)=>v.key)).toEqual(['dataFlows']);
 }
});

it('refines only rack exhaust into narrower dimmer streaks while preserving coolant and tray motion',async()=>{
 const {applyComputeArtDirection}=await import('./compute-art-direction.js');
 for(const index of [0,1]){
  const opts=options('gb300'),b=wrappers[index].build(opts);
  const air=b.heatFlows.filter((f:any)=>f.cls==='air'),cool=b.heatFlows.filter((f:any)=>f.cls==='cool');
  const before=air.map((f:any)=>({count:f.count,color:f.base.color.clone(),len:f.len}));
  expect(air.length).toBeGreaterThan(0);
  applyComputeArtDirection({built:b,level:index+3,quality:opts.quality});
  for(const [i,f]of air.entries()){
   expect(f.count).toBeGreaterThanOrEqual(before[i].count);expect(f.len).toBe(before[i].len);
   expect(f.motionStyle.radius).toBe(index===0?.55:1.15);expect(f.motionStyle.stretch).toBe(index===0?3.2:2.6);
   expect(f.base.color.r).toBeCloseTo(before[i].color.r*(index===0?.85:1.9));
  }
  expect(cool.every((f:any)=>f.motionStyle.radius===1.15&&f.motionStyle.stretch===2.6)).toBe(true);
 }
});

it('trims package Heat emission without changing Data or power presentation',async()=>{
 const {applyComputeArtDirection}=await import('./compute-art-direction.js');
 const opts=options('rubin'),b=wrappers[2].build(opts);
 const before=['flows','dataFlows','heatFlows'].map(k=>b[k].map((f:any)=>({color:f.base.color.clone(),speed:f.speed,len:f.len})));
 applyComputeArtDirection({built:b,level:5,quality:opts.quality});
 for(const [i,k]of ['flows','dataFlows','heatFlows'].entries())for(const [j,f]of b[k].entries()){
  expect(f.base.color.r).toBeCloseTo(before[i][j].color.r*(k==='heatFlows'?1.15:k==='dataFlows'?1.5:1.9));
  expect(f.speed).toBe(before[i][j].speed);expect(f.len).toBe(before[i][j].len);
 }
});

// Reed (10/01/2026): NVLink to the tray's NVLink connectors crossed other parts and left the board. Every NVL-tray
// NVLink and C2C route must run on the boards, through no solid of the shipped Blender tray but its own source and
// sink (and the board/bar volumes each route declares), never in open air (tools/flow-audit.mjs).
it('GB200, GB300 and Rubin tray NVLink and C2C routes stay on the boards and clear of every other part',()=>{
 for(const id of ['gb200','gb300','rubin']){
  const b=wrappers[1].build(options(id));
  const r=auditFlows(b,THREE,{layers:['dataFlows']});
  const bad=r.report.filter((x:any)=>['nvl','c2c'].includes(x.cls)).flatMap((x:any)=>x.issues.filter((i:any)=>!['declared','conduit'].includes(i.kind)).map((i:any)=>`${x.cls}[${x.index}] ${i.kind} ${i.part??''} ${i.at}`));
  expect(bad,id).toEqual([]);
  // each NVLink route ends inside an NVLink connector at the tray's rear
  const nvl=b.dataFlows.filter((f:any)=>f.cls==='nvl');expect(nvl.length).toBe(4);
  for(const f of nvl)expect(f.path.getPoint(1).z).toBeLessThan(id==='rubin'?-3.7:-3.49);   // GB: inside the connector at the 766 mm tray's rear (z -3.81 .. -3.49)
 }
},60000);
describe('baked rack contact shadow',()=>{
  const read=(path:string)=>readFileSync(new URL(path,import.meta.url));
  const script=read('../../tools/blender/bake-contact-shadow.py').toString(),runtime=read('./compute-blender.js').toString();
  function gray(name:string){
    const png=read(`../../public/models/${name}.png`),data=[];let w=0,h=0,depth=0,type=-1;
    for(let at=8;at+12<=png.length;){const n=png.readUInt32BE(at),kind=png.toString('ascii',at+4,at+8);
      if(kind==='IHDR'){w=png.readUInt32BE(at+8);h=png.readUInt32BE(at+12);depth=png[at+16];type=png[at+17];}
      if(kind==='IDAT')data.push(png.subarray(at+8,at+8+n));at+=n+12;}
    const joined=new Uint8Array(data.reduce((n:number,b:any)=>n+b.length,0));let k=0;for(const part of data){joined.set(part,k);k+=part.length;}
    const raw=inflateSync(joined),rows:Uint8Array[]=[];
    for(let y=0;y<h;y++){   // filter 2 (Up) on every row, as the bake writes
      expect(raw[y*(w+1)]).toBe(2);const row=raw.slice(y*(w+1)+1,(y+1)*(w+1));
      if(y)for(let x=0;x<w;x++)row[x]=(row[x]+rows[y-1][x])&255;rows.push(row);
    }
    return {w,h,depth,type,at:(x:number,y:number)=>rows[y][x]};
  }
  it('lies on the region the bake rendered, for every accelerator',()=>{
    const region=script.match(/^REGION = \(([^)]*)\)/m)![1].split(',').map(Number);
    const js=runtime.match(/CONTACT_REGION = \{ x: ([-\d.]+), z: ([-\d.]+), size: ([\d.]+) \}/)!.slice(1).map(Number);
    expect(js).toEqual(region);
    for(const id of ids)expect(runtime).toMatch(new RegExp(`${id}: 'compute-rack-contact-(gb200|h100)'`));
  });
  it('seats the pulled tray where the rack level pulls it',()=>{
    const pulled=Object.fromEntries([...script.match(/^PULLED = \{(.*)\}/m)![1].matchAll(/'(\w+)': \(([^)]*)\)/g)].map(m=>[m[1],m[2].split(',').map(Number)]));
    for(const id of ids){
      const f=wrappers[0].build(options(id)).scene.userData.pulledTray;
      expect(pulled[id].map((v:number,i:number)=>v-[f.x,f.floor,f.z][i]).every((d:number)=>Math.abs(d)<1e-6)).toBe(true);
    }
  });
  it('is a soft grayscale shadow that fades to nothing before the quad edge',()=>{
    for(const [name,X] of [['compute-rack-contact-gb200',.3],['compute-rack-contact-h100',.4]] as const){   // X: the cabinet's half width
      const t=gray(name),[,cz,side]=script.match(/^REGION = \(([^)]*)\)/m)![1].split(',').map(Number);
      expect([t.w,t.h,t.depth,t.type]).toEqual([512,512,8,0]);
      for(let i=0;i<512;i++)for(const [x,y] of [[i,0],[i,511],[0,i],[511,i]])expect(t.at(x,y)).toBe(0);
      const px=(x:number,z:number)=>t.at(Math.round((x/side+.5)*511),Math.round(((z-cz)/side+.5)*511));
      expect(px(0,0)).toBeGreaterThan(220);   // under the cabinet
      // beside it: darkest at the base, then falling off, never a solid pedestal
      const side1=px(X+.06,0),side2=px(X+.3,0),side3=px(X+.7,0);
      expect(side1).toBeGreaterThan(side2);expect(side2).toBeGreaterThan(side3);expect(side1).toBeLessThan(200);expect(side3).toBeLessThan(60);
    }
  });
});
