import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
// @ts-expect-error Vitest supplies Node built-ins; app tsconfig intentionally excludes Node types.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gltfLoader } from './gltf-loader.js';
import { cameraPresetFor } from '../app/camera-presets.js';

function canvasDocument() {
  return { createElement(tag: string) {
    if (tag !== 'canvas') throw new Error(`Unexpected DOM dependency ${tag}`);
    const noop = () => undefined;
    const context = new Proxy({
      createImageData: (w:number,h:number) => ({data:new Uint8ClampedArray(w*h*4)}),
      measureText: (text:string) => ({width:text.length*24}),
      createLinearGradient: () => ({addColorStop:noop}), createRadialGradient: () => ({addColorStop:noop}),
    } as Record<string,unknown>, {get:(target,key:string)=>key in target ? target[key] : noop});
    return {width:1,height:1,getContext:()=>context};
  }};
}
let native: any[], wrappers: any[], assets: Map<string,any>;
const builds:any[]=[];
beforeAll(async()=>{
  vi.stubGlobal('document',canvasDocument()); assets=new Map();
  for (const name of ['cpo','coherent','copper']) {
    const b=readFileSync(new URL(`../../public/models/${name}-hardware.glb`,import.meta.url));
    assets.set(name,await gltfLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''));
  }
  vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async url=>{
    const name=['cpo','coherent','copper'].find(n=>url.includes(`${n}-hardware`));
    if(!name) throw new Error(`Unexpected asset ${url}`);
    return assets.get(name);
  });
  native=await Promise.all([import('./side-cpo.js'),import('./side-coherent.js'),import('./side-copper.js')]);
  const cpo=await import('./side-cpo-blender.js'),links=await import('./side-links-blender.js');
  await Promise.all([cpo.preload(),links.preloadLinks()]);
  wrappers=[cpo,links.coherentBuilder,links.copperBuilder];
});

describe('coherent packaging qualifications remain visible in the interactive scene',()=>{
  it('draws the housing kit with the normals of its file: worked out again they break along the lid’s bevels',()=>{
    const b=build(1),kit=meshes(b.scene).filter(m=>m.userData.housingKit),shipped=new Map(meshes(assets.get('coherent').scene).map(m=>[m.name,m]));
    expect(kit.map(m=>m.name)).toEqual(expect.arrayContaining(['coherent-hardware_cover_lid','coherent-hardware_base_shell','coherent-hardware_base_housing_collar-sheet-steel']));
    for(const m of kit){
      const n=m.geometry.attributes.normal,s=shipped.get(m.name)!.geometry.attributes.normal;let off=0;expect(n.count).toBe(s.count);
      for(let i=0;i<n.count;i++)off=Math.max(off,Math.abs(n.getX(i)-s.getX(i)),Math.abs(n.getY(i)-s.getY(i)),Math.abs(n.getZ(i)-s.getZ(i)));
      expect(off,m.name).toBeLessThan(1e-6);
    }
  });
  it('coherent overview sightlines reach both optical packages without a distant housing obstruction',()=>{
    const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
    b.scene.updateMatrixWorld(true);
    const start=new THREE.Vector3(...b.camera.pos),ray=new THREE.Raycaster();
    for(const id of ['driver','cdm','icr','tia']) {
      const end=new THREE.Vector3(...b.dataHotspots[id].pos),direction=end.clone().sub(start),length=direction.length();
      ray.set(start,direction.normalize());
      const blockers=ray.intersectObject(asset,true).filter(hit=>hit.object.visible && hit.distance<length-.45 &&
        !((hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial).transparent);
      expect(blockers.map(hit=>({name:hit.object.name,point:hit.point.toArray()})),id).toEqual([]);
    }
  });
  it('laser pigtail, snout and boot clear the driver and TIA packages by at least 1 mm',()=>{
    const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
    asset.updateMatrixWorld(true);
    const islands=['driver','tia'].map(id=>new THREE.Box3().setFromObject(asset.getObjectByName(`coherent-hardware_${id}_ceramic`)).expandByVector(new THREE.Vector3(.1,0,.1)));
    const hitsXZ=(p:THREE.Vector3)=>islands.some(box=>p.x>=box.min.x&&p.x<=box.max.x&&p.z>=box.min.z&&p.z<=box.max.z);
    // Boot and snout surfaces (x < 4 cm keeps the LC strain reliefs out).
    const pigtail:THREE.Vector3[]=[];
    for(const m of meshes(asset)) {
      const names=(Array.isArray(m.material)?m.material:[m.material]).map(x=>x.name).join();
      if(!/Fiber boot black|ITLA snout kovar/.test(names)) continue;   // the parts kit's boot and snout (12/10/2026)
      const pos=m.geometry.attributes.position;
      for(let j=0;j<pos.count;j++){const p=new THREE.Vector3().fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld);if(p.x<4)pigtail.push(p);}
    }
    expect(pigtail.length).toBeGreaterThan(0);
    expect(pigtail.filter(hitsXZ)).toEqual([]);
    // The fiber from the boot to the tap, as a 0.12 mm-radius tube.
    const trunk=b.scene.userData.coherentRouting.laserTrunk.map((p:number[])=>new THREE.Vector3(...p));
    for(let i=1;i<trunk.length;i++) for(let t=0;t<=1;t+=.05) {
      const p=trunk[i-1].clone().lerp(trunk[i],t);
      for(const dz of [-.012,.012]) expect(hitsXZ(p.clone().setZ(p.z+dz)),`trunk ${i}`).toBe(false);
    }
  });
  it('keeps analog IC mounting islands separate from optics and optical paths outside electronics',()=>{
    const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
    asset.updateMatrixWorld(true);
    const bounds=(id:string)=>new THREE.Box3().setFromObject(asset.getObjectByName(`coherent-hardware_${id}_ceramic`));
    const driver=bounds('driver'),modulator=bounds('cdm'),receiver=bounds('icr'),tia=bounds('tia');
    expect(driver.max.x).toBeLessThan(modulator.min.x-.15);
    expect(tia.max.x).toBeLessThan(receiver.min.x-.15);
    for(const box of [driver,modulator,receiver,tia]) {
      expect(Math.max(Math.abs(box.min.z),Math.abs(box.max.z))).toBeLessThan(1.009);
    }
    const insideXZ=(box:THREE.Box3,p:THREE.Vector3)=>p.x>=box.min.x&&p.x<=box.max.x&&p.z>=box.min.z&&p.z<=box.max.z;
    for(const f of b.dataFlows.filter((f:any)=>['cw','tx','rx'].includes(f.cls))) {
      const points=f.path.getPoints(200);
      expect(points.some((p:THREE.Vector3)=>insideXZ(driver,p)||insideXZ(tia,p))).toBe(false);
    }
    const routes=b.scene.userData.coherentRouting;
    expect(routes.discretePackages).toBe(true);
    const first=(points:number[][],box:THREE.Box3)=>points.findIndex(p=>insideXZ(box,new THREE.Vector3(...p)));
    for(const p of routes.lineTx) {expect(first(p,driver)).toBeGreaterThan(-1);expect(first(p,modulator)).toBeGreaterThan(first(p,driver));}
    for(const p of routes.lineRx) {expect(first(p,receiver)).toBe(0);expect(first(p,tia)).toBeGreaterThan(0);}
    // host and line banks rise into the die at its west and east edges (design review 10/01/2026: DSP at -2.8 cm; the
    // hardware audit's 100.4 mm Type 1 body, 10/30/2026, moved it to -3.2 cm)
    const west=routes.dspX-routes.dieHalf,east=routes.dspX+routes.dieHalf;
    expect(west).toBeCloseTo(-3.775);expect(east).toBeCloseTo(-2.625);
    for(const p of routes.hostTx) expect(p.at(-1)[0]).toBeCloseTo(west);
    for(const p of routes.hostRx) expect(p[0][0]).toBeCloseTo(west);
    for(const p of routes.lineTx) expect(p[0][0]).toBeCloseTo(east);
    for(const p of routes.lineRx) expect(p.at(-1)[0]).toBeCloseTo(east);

  });
  it('keeps DSP-to-driver and TIA-to-DSP routes short and direct, with the laser off the RF path (OIF packaging order)',()=>{
    const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
    asset.updateMatrixWorld(true);
    const laser=new THREE.Box3();for(const m of meshes(asset).filter(m=>m.name.includes('_itla_')))laser.union(new THREE.Box3().setFromObject(m));
    const bounds=(id:string)=>new THREE.Box3().setFromObject(asset.getObjectByName(`coherent-hardware_${id}_ceramic`));
    const driver=bounds('driver'),tia=bounds('tia'),modulator=bounds('cdm'),receiver=bounds('icr');
    // Order along the module: DSP, then the analog chips, then the optics, then the laser.
    expect(laser.min.x).toBeGreaterThan(Math.max(modulator.max.x,receiver.max.x));
    const routes=b.scene.userData.coherentRouting;
    expect(routes.rfEndFacesDsp).toBe(true);
    const length=(pts:number[][])=>pts.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-pts[i][0],p[2]-pts[i][2]),0);
    for(const p of routes.lineTx) {
      const k=p.findIndex((q:number[])=>q[0]>=driver.min.x-.1);
      expect(length(p.slice(0,k+1))).toBeLessThan(.75);   // die edge to the driver's input pads, under 7.5 mm
      expect(Math.max(...p.map((q:number[])=>q[0]))).toBeLessThan(laser.min.x);
    }
    for(const p of routes.lineRx) {
      const k=p.findIndex((q:number[])=>q[0]<tia.min.x);
      expect(length(p.slice(k-1))).toBeLessThan(.75);
      expect(Math.max(...p.map((q:number[])=>q[0]))).toBeLessThan(laser.min.x);
    }
    // Every optical port of both optics is on their fiber end, facing away from the DSP.
    for(const path of [routes.carrierPath,routes.loPath]) expect(path.at(-1)[0]).toBeCloseTo(modulator.max.x-.04,1);
  });
  it('keeps DSP electrical routes outside the tunable laser and host routes clear of the power components',()=>{
    const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
    asset.updateMatrixWorld(true);
    const laser=new THREE.Box3();for(const m of meshes(asset).filter(m=>m.name.includes('_itla_')))laser.union(new THREE.Box3().setFromObject(m));
    for(const f of b.dataFlows.filter((f:any)=>f.cls==='eth')) {
      const exclusion=laser.clone().expandByScalar(f.size);
      expect(f.path.getPoints(300).some((p:THREE.Vector3)=>exclusion.containsPoint(p))).toBe(false);
    }
    const routes=b.scene.userData.coherentRouting;
    for(const route of [...routes.hostTx,...routes.hostRx]) for(const p of route) {
      // the four point-of-load inductors occupy x -4.73..-4.10, |z| <= 0.36 (design review 10/01/2026; moved 3 mm toward the
      // card with the shorter card-edge pads of the 100.4 mm body, hardware audit 10/30/2026)
      if(p[0]<-4.10&&p[0]>-4.75)expect(Math.abs(p[2])).toBeGreaterThan(.4);
    }
    expect(routes.hostTx).toHaveLength(4);expect(routes.hostRx).toHaveLength(4);
    expect(routes.hostPathGroupsAreNotLaneCounts).toBe(true);
  });
  it('keeps the thermal pad in x-ray with the cover so DSP signal banks remain visible',()=>{
    const opts=options(),b=wrappers[1].build(opts);
    const pad=meshes(b.scene).find(m=>m.userData.sourceMesh==='Coherent DSP thermal pad');
    expect(pad).toBeDefined();
    b.inspection.setView('driver');b.update(0,0);expect(pad!.visible).toBe(true);
    for(const material of Array.isArray(pad!.material)?pad!.material:[pad!.material]) { expect(material.opacity).toBeLessThan(.25);expect(material.depthWrite).toBe(false); }
    opts.state.mode='heat';b.update(1,0);expect(pad!.visible).toBe(true);
  });
  it('draws heat from the driver and TIA packages, and none from the sub-half-watt optics (site heat scale)',()=>{
    const b=build(1);
    for(const [id,hot] of [['driver',true],['cdm',false],['icr',false],['tia',true]] as const) {
      // The part view's focus is the package; a die's pin may sit off-center, on an empty corner of its face drawing.
      const p=b.dataHotspots[id].view.focus;
      expect(b.heatFlows.some((f:any)=>{
        const a=f.path.getPoint(0),z=f.path.getPoint(1);
        return Math.abs(a.x-p[0])<.3 && Math.abs(a.z-p[2])<.1 && z.y>a.y;
      }),id).toBe(hot);
    }
    expect(b.inspection.scope).toContain('log heat scale');
  });
  it('states a representative option in the scope and both optical package labels',()=>{
    const b=build(1),captions:string[]=[];
    b.scene.traverse((o:THREE.Object3D)=>{if(o.userData.caption?.text)captions.push(o.userData.caption.text);});
    expect(b.inspection.scope).toContain('Discrete board-level design');
    expect(b.inspection.scope).toContain('No shared package or substrate');
    expect(b.inspection.scope).toContain('Exact die placement varies');
    expect(b.inspection.scope).toContain('remaining layout is representative');
    expect(captions).toContain('TX · separate driver IC → IQ modulator');
    expect(captions).toContain('RX · photodiodes → separate TIA IC');
    const laserPaths=b.dataFlows.filter((f:any)=>f.cls==='cw');
    expect(laserPaths).toHaveLength(3);
    const routing=b.scene.userData.coherentRouting;
    expect(routing.carrierPath[0]).toEqual(routing.laserTrunk.at(-1));
    expect(routing.loPath[0]).toEqual(routing.laserTrunk.at(-1));
    expect(routing.carrierPath.at(-1)[2]).toBeLessThan(0);
    expect(routing.loPath.at(-1)[2]).toBeGreaterThan(0);
    expect(routing.carrierPath.slice(1).every((p:number[])=>p[2]<0)).toBe(true);
    expect(routing.loPath.slice(1).every((p:number[])=>p[2]>0)).toBe(true);

  });
});
afterAll(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
const options=()=>({quality:{shadows:false},state:{mode:'data'}});
function build(i:number){const b=wrappers[i].build(options());builds.push(b);return b;}
function flowPaths(b:any,key:string){return b[key].map((f:any)=>({cls:f.cls,points:f.path.curves.map((c:any)=>[c.getPoint(0).toArray(),c.getPoint(1).toArray()])}));}
function meshes(root:THREE.Object3D){const m:THREE.Mesh[]=[];root.traverse(o=>{if(o instanceof THREE.Mesh)m.push(o);});return m;}

describe('Blender mechanical layers preserve native technical diagrams',()=>{
  // Hardware audit, 10/30/2026: the NVIDIA-style package draws the switch chip's own substrate and a socket interposer
  // under each subassembly (NVIDIA, Hot Chips 2025 slide 14), not one shared silicon interposer. Since 12/25/2026 those
  // slabs are solid in every layer and sit on a raised land that carries the lanes (cpo-ring-detail.js).
  it('CPO chip substrate and socket interposers are solid, rest on the land, and the lanes run on its surface under them',()=>{
    const opts=options(),b=wrappers[0].build(opts);
    const slabs=['CPO_RING_PACKAGE__Socket_interposer','CPO_RING_PACKAGE__Switch_ASIC_substrate'].map(n=>b.scene.getObjectByName(n) as THREE.Mesh);
    for(const slab of slabs)expect(slab).toBeDefined();
    expect(b.scene.getObjectByName('CPO_RING_PACKAGE__Silicon_interposer')).toBeUndefined();
    b.scene.updateMatrixWorld(true);
    const path=b.dataFlows.find((f:any)=>f.cls==='eth').path;
    const p=path.curves[0].getPoint(.6), ray=new THREE.Raycaster(new THREE.Vector3(p.x,4,p.z),new THREE.Vector3(0,-1,0));
    const hits=ray.intersectObjects(slabs);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].point.y).toBeGreaterThan(p.y);
    const land=b.scene.getObjectByName('CPO_RING_PACKAGE__Package_land') as THREE.Mesh,ground=new THREE.Box3().setFromObject(land);
    expect(ground.min.y).toBeGreaterThan(1);expect(ground.min.y).toBeLessThanOrEqual(1.04);expect(p.y).toBeGreaterThan(ground.max.y);expect(p.y-ground.max.y).toBeLessThan(.03);
    for(const slab of slabs){
      const box=new THREE.Box3().setFromObject(slab);expect(Math.abs(box.min.y-ground.max.y)).toBeLessThan(.005);
      expect(box.min.x).toBeGreaterThan(ground.min.x);expect(box.max.x).toBeLessThan(ground.max.x);expect(box.min.z).toBeGreaterThan(ground.min.z);expect(box.max.z).toBeLessThan(ground.max.z);
      const m=slab.material as THREE.MeshStandardMaterial;
      for(const mode of ['data','power','heat','data']) {
        opts.state.mode=mode;b.update(1,1/60);
        expect(m.transparent).toBe(false);expect(m.depthWrite).toBe(true);expect(m.opacity).toBe(1);expect(m.depthTest).toBe(true);
      }
    }
    // one trace a lane, two triangles each
    const lanes=b.scene.getObjectByName('CPO_CONDUCTORS__Electrical_copper') as THREE.Mesh;
    expect(lanes.geometry.index!.count/6).toBe(18*16);
    const pic=meshes(b.scene).find(o=>!slabs.includes(o) && !Array.isArray(o.material) && o.material.name==='Photonic die passivation');
    expect(pic).toBeDefined();expect((pic!.material as THREE.Material).opacity).toBe(1);
    expect(b.inspection.scope).toContain('sit on a raised land');expect(b.inspection.scope).not.toContain('socket interposers in x-ray');
  });
  for (const [i,name] of ['cpo','coherent','copper'].entries()) {
    it(`${name}: keeps every source/destination, lane path, and clickable hotspot`,()=>{
      const a=native[i].build(options()),b=build(i);
      for(const k of ['flows','dataFlows','heatFlows'])expect(flowPaths(b,k)).toEqual(flowPaths(a,k));
      for(const k of ['hotspots','dataHotspots','heatHotspots'])expect(b[k]).toEqual(a[k]);
      expect(()=>b.update(20,1/60)).not.toThrow();
      expect(meshes(b.scene).every(m=>Array.from(m.geometry.attributes.position.array).every(Number.isFinite))).toBe(true);
    });
    it(`${name}: each rebuild owns its asset geometry and materials`,()=>{
      const a=build(i),b=build(i);
      const assetA=a.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
      const assetB=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
      expect(assetA).toBeDefined();expect(assetB).toBeDefined();
      const aa=meshes(assetA),bb=meshes(assetB);expect(aa.length).toBeGreaterThan(0);expect(aa.length).toBe(bb.length);
      // Compare identity directly: serializing complete BufferGeometry objects
      // for assertion diagnostics can dominate this ownership check.
      aa.forEach((m,j)=>{expect(m.geometry === bb[j].geometry).toBe(false);expect(m.material === bb[j].material).toBe(false);});
    });
  }
  // hardware audit 10/30/2026: a Type 1 OSFP body, 100.40 mm max (OSFP MSA Fig. 3-2), was 107.8 mm; case and cover agree
  it('coherent mechanics stay within the 100.4 × 22.58 mm OSFP Type 1 footprint, cover and case the same length',()=>{
    const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
    const shell=meshes(asset).find(m=>m.name==='coherent-hardware_base_shell');
    expect(shell).toBeDefined();
    asset.updateMatrixWorld(true);
    const size=new THREE.Box3().setFromObject(shell!).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(10.04,4);expect(size.z).toBeCloseTo(2.258,4);
    const cover=asset.getObjectByName('coherent-hardware_cover_lid')!,box=new THREE.Box3().setFromObject(cover),case_=new THREE.Box3().setFromObject(shell!);
    expect(box.min.x).toBeCloseTo(case_.min.x,3);expect(box.max.x).toBeCloseTo(case_.max.x,3);
  });
  // the plugs to the end of their boots: since 12/26/2026 the copper cables run on behind them, out of the picture on purpose
  const inPicture=(m:THREE.Object3D)=>!/^copper-hardware_cable_/.test(m.name)||/strain-boot$/.test(m.name);
  it('three copper heads including lifted covers fit compact and tall-phone overview frames',()=>{
    const b=build(2),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
    asset.updateMatrixWorld(true);
    for(const [width,height] of [[947,850],[910,1000],[390,445],[390,430],[390,220],[390,140]]) {
      const aspect=width/height,preset=cameraPresetFor(b.camera,width,height),camera=new THREE.PerspectiveCamera(aspect<.9?48:35,aspect,.05,300);
      camera.position.fromArray(preset.pos);camera.lookAt(new THREE.Vector3().fromArray(preset.target));camera.updateMatrixWorld();
      let edge=0;
      for(const mesh of meshes(asset).filter(inPicture)) {
        const positions=mesh.geometry.attributes.position,p=new THREE.Vector3();
        for(let i=0;i<positions.count;i++) {
          p.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).project(camera);
          edge=Math.max(edge,Math.abs(p.x),Math.abs(p.y));
        }
      }
      expect(edge,`${width}×${height}: all physical geometry, including hidden covers`).toBeLessThan(.96);
    }
  });
  for (const i of [1,2]) it(`cover inspection ${i}: all layers and detail views retain the complete housing`,()=>{
    const opts=options(),b=wrappers[i].build(opts),covers=meshes(b.scene).filter(m=>m.name.includes('_cover_'));
    expect(covers.length).toBeGreaterThan(0);
    expect(covers.every(m=>m.visible)).toBe(true);
    b.inspection.setCovers(true);b.update(1,1/60);
    expect(covers.every(m=>m.visible)).toBe(true);
    b.inspection.setCovers(false);opts.state.mode='heat';b.update(2,1/60);
    expect(covers.every(m=>m.visible)).toBe(true);
    expect(b.inspection.covers).toBe(true);expect(b.inspection.coversForced).toBe(true);
    opts.state.mode='data';b.update(3,1/60);
    expect(covers.every(m=>m.visible)).toBe(true);
    expect(b.inspection.covers).toBe(true);expect(b.inspection.coversForced).toBe(true);
  });
  it('CPO authors eighteen engine positions in six groups matching the native layout',async()=>{
    const {engineLayout}=await import('./side-geometry.js');let metadata:any;
    assets.get('cpo').scene.traverse((o:THREE.Object3D)=>{if(o.userData.ifx)metadata=JSON.parse(o.userData.ifx);});
    expect(metadata.engineCount).toBe(18);expect(metadata.subassemblyCount).toBe(6);
    expect(metadata.enginesCm).toEqual(engineLayout().map(e=>[e.x,1.65,e.z]));
  });
  it('CPO inspection removes the whole cooling assembly and restores it for heat',()=>{
    const opts=options(),b=wrappers[0].build(opts),plate=b.scene.getObjectByName('CPO_COLDPLATE');
    expect(plate).toBeDefined(); expect(plate.visible).toBe(false);
    expect(b.coolingHardware.visible).toBe(false);
    b.inspection.setCovers(true); b.update(1,1/60);
    expect(plate.visible).toBe(true); expect(b.coolingHardware.visible).toBe(true);
    b.inspection.setCovers(false); opts.state.mode='heat'; b.update(2,1/60);
    expect(plate.visible).toBe(true); expect(b.coolingHardware.visible).toBe(true);
    expect(b.inspection.covers).toBe(true);expect(b.inspection.coversForced).toBe(true);
    const pipes=meshes(plate).flatMap(m=>Array.isArray(m.material)?m.material:[m.material])
      .filter(m=>/^(Supply|Return) coolant pipe$/.test(m.name));
    expect(pipes.length).toBe(2);
    for(const material of pipes) {
      expect(material.transparent).toBe(true);expect(material.opacity).toBeLessThan(.25);
      expect(material.depthWrite).toBe(false);expect(material.depthTest).toBe(true);
    }
    opts.state.mode='data'; b.update(3,1/60);
    expect(plate.visible).toBe(false); expect(b.coolingHardware.visible).toBe(false);
    expect(b.inspection.covers).toBe(false);expect(b.inspection.coversForced).toBe(false);
    for(const material of pipes) { expect(material.transparent).toBe(false);expect(material.opacity).toBe(1);expect(material.depthWrite).toBe(true); }
  });
  it('copper heat starts on active packages, moves upward, and does not imply passive signal electronics',async()=>{
    const {copperChip}=await import('./side-geometry.js'),b=build(2);
    expect(Object.keys(b.heatHotspots)).toEqual(['acc','aec']);
    expect(b.heatFlows.length).toBeGreaterThan(0);
    const chipBounds=[copperChip('acc',0),copperChip('aec',4.6)];
    for(const f of b.heatFlows) {
      const start=f.path.getPoint(0),end=f.path.getPoint(1);
      expect(chipBounds.some(c=>c&&Math.abs(start.x-c.x)<c.w/2&&Math.abs(start.z+.2)<c.d/2)).toBe(true);
      expect(end.y).toBeGreaterThan(2.5);expect(end.y).toBeGreaterThan(start.y);
      const before=Array.from(f.mesh.instanceMatrix.array);f.update(1);f.update(1.5);
      expect(Array.from(f.mesh.instanceMatrix.array)).not.toEqual(before);
      expect(f.mesh.material.depthTest).toBe(true);
    }
    expect(b.inspection.scope).toContain('sized by each chip’s assumed watts on the site’s log heat scale');
  });
  it('CPO schematic ASIC remains plausible in size and its power/heat anchors stay on silicon',async()=>{
    const {ASIC_HALF,ASIC_DIE}=await import('./side-geometry.js'),b=build(0);
    // A representative monolithic die must fit within the conventional
    // 26 x 33 mm exposure field; this does not claim NVIDIA die dimensions.
    expect(ASIC_HALF*20).toBeLessThanOrEqual(26);
    for(const [hx,hz] of Object.values(ASIC_DIE) as number[][]){expect(Math.max(hx,hz)*20).toBeLessThanOrEqual(33);expect(Math.min(hx,hz)*20).toBeLessThanOrEqual(26);}
    // one set of power and heat marks serves both designs, so it stays on both dies
    const [HX,HZ]=[0,1].map(k=>Math.min(ASIC_DIE.ring[k],ASIC_DIE.mzm[k]));
    for(const f of b.flows.filter((f:any)=>f.cls==='core')) {
      const end=f.path.getPoint(1);expect(Math.abs(end.x)).toBeLessThan(HX);expect(Math.abs(end.z)).toBeLessThan(HZ);
    }
    const dieHeat=b.heatFlows.filter((f:any)=>Math.abs(f.path.getPoint(0).y-1.68)<1e-5);
    expect(dieHeat.length).toBe(14);
    for(const f of dieHeat) {
      const start=f.path.getPoint(0);expect(Math.abs(start.x)).toBeLessThan(HX);expect(Math.abs(start.z)).toBeLessThan(HZ);
    }
  });
});

// Hardware audit, 10/30/2026: NVIDIA's Hot Chips 2025 slide 14 labels "Interposer" on a small pad-array board under one
// socketed subassembly; the site drew one 9 × 9 cm silicon interposer under the chip and all 18 engines.
describe('NVIDIA-style package substrate and socket interposers',()=>{
 it('seats the switch chip on its own substrate and each subassembly on its own socket interposer, at the old slab height',()=>{
  const asset=assets.get('cpo').scene;asset.updateMatrixWorld(true);
  let meta:any;asset.traverse((o:THREE.Object3D)=>{if(o.userData.ifx)meta=JSON.parse(o.userData.ifx);});
  expect(meta.interposerCm).toBeUndefined();expect(meta.socketInterposers).toBe(6);
  const sub=new THREE.Box3().setFromObject(asset.getObjectByName('CPO_RING_PACKAGE__Switch_ASIC_substrate')!);
  const size=sub.getSize(new THREE.Vector3());
  expect(size.x*100).toBeCloseTo(meta.asicSubstrateCm[0],3);expect(size.x*100).toBeLessThan(3.2);
  // the chip is wider than deep, as NVIDIA's photo shows it, its long edges toward the two pairs (12/04/2026); the
  // Broadcom-style design keeps its own square die
  expect(size.z*100).toBeCloseTo(meta.asicSubstrateCm[2],3);expect(size.x/size.z).toBeGreaterThan(1.1);
  for(const [name,kind] of [['CPO_DIES__Switch_ASIC_silicon','ring'],['CPO_MZM_DIES__Switch_ASIC_silicon','mzm']]){
    const d=new THREE.Box3().setFromObject(asset.getObjectByName(name)!).getSize(new THREE.Vector3());
    expect(d.x*100).toBeCloseTo(meta.asicDieCm[kind][0],3);expect(d.z*100).toBeCloseTo(meta.asicDieCm[kind][2],3);
  }
  expect(meta.asicDieCm.ring[0]/meta.asicDieCm.ring[2]).toBeGreaterThan(1.2);expect(meta.asicDieCm.mzm[0]).toBe(meta.asicDieCm.mzm[2]);
  expect(meta.asicDieCm.ring[0]).toBeLessThan(meta.asicSubstrateCm[0]);expect(meta.asicDieCm.ring[2]).toBeLessThan(meta.asicSubstrateCm[2]);
  expect(sub.max.y*100).toBeCloseTo(1.5,3);
  const sockets=new THREE.Box3().setFromObject(asset.getObjectByName('CPO_RING_PACKAGE__Socket_interposer')!);
  expect(sockets.max.y*100).toBeCloseTo(1.5,3);
  // every engine sits inside its subassembly's footprint; the subassemblies stay within about 3.5 cm of the center (3.45: the pair's outer one, 12/04/2026)
  for(const [x0,z0,x1,z1] of meta.osaRectsCm){expect(Math.max(Math.abs(x0),Math.abs(x1))).toBeLessThan(3.5);expect(Math.max(Math.abs(z0),Math.abs(z1))).toBeLessThan(3.5);}
  for(const [x,y,z] of meta.enginesCm){expect(meta.osaRectsCm.some(([x0,z0,x1,z1]:number[])=>x>x0&&x<x1&&z>z0&&z<z1)).toBe(true);expect(y).toBe(1.65);}
 });
});

describe('the coherent module carries the parts kit of the Unreal build (12/10/2026)',()=>{
 it('draws the receptacle, laser case and pull tab of the kit, and none of the stand-ins they replace',()=>{
  const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender')),all=meshes(asset);
  const kit=all.filter(m=>m.name.includes('_kit_'));
  expect(kit).toHaveLength(19);
  expect(kit.every(m=>m.visible)).toBe(true);
  const materials=new Set(all.flatMap(m=>(Array.isArray(m.material)?m.material:[m.material]).map(x=>x.name)));
  for(const gone of ['Molded LC receptacle body','Zirconia ferrule sleeve','Molded black cable boot','Kovar fiber feedthrough','Polyimide flex tail','Nano ITLA nickel case','Pull tab white (coherent, no MSA row)']) expect(materials.has(gone),gone).toBe(false);
  // the bezel, hangers and tab ride with the pull tab's assembly, so they come down with the top housing
  expect(kit.filter(m=>m.name.includes('_pull_kit_')).every(m=>m.parent!.name.includes('pull'))).toBe(true);
 });
 it('closing brings the tab down with the housing and the receptacle down with the board',()=>{
  const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
  const y=(name:string)=>{asset.updateMatrixWorld(true);return new THREE.Box3().setFromObject(asset.getObjectByName(name)).min.y;};
  const tab='coherent-hardware_pull_kit_pull-tab-white-hd',lc='coherent-hardware_base_kit_lc-receptacle-housing';
  const open=[y(tab),y(lc)];
  b.presentation.setExplode(0,{immediate:true});
  expect(open[0]-y(tab)).toBeCloseTo(3.17,2);
  expect(open[1]-y(lc)).toBeCloseTo(1.19,2);
 });
 // 12/12/2026 (Reed): the closed modules show their flows, and the copper plugs close and open like the modules
 it('the closed coherent module keeps its routes on, moved with the layers, and is solid metal',()=>{
  const b=build(1),all=[...b.flows,...b.dataFlows,...b.heatFlows];
  b.presentation.setExplode(0,{immediate:true});b.update(1,.016);
  expect(b.presentation.hidePins).toBe(true);
  expect(b.dataFlows.some((f:any)=>f.group.visible&&f.group.parent.visible!==false)).toBe(true);
  expect(all.every((f:any)=>typeof f.warp==='function')).toBe(true);
  const onBoard=b.dataFlows[0].path.getPoint(.5),moved=onBoard.clone();b.dataFlows[0].warp(moved);
  expect(onBoard.y-moved.y).toBeGreaterThan(0);expect(onBoard.y-moved.y).toBeLessThanOrEqual(3.17+1e-6);
  const lids:any[]=[];b.scene.traverse((o:any)=>{if(o.isMesh&&/_cover_(?!gap)/.test(o.name))lids.push(...(Array.isArray(o.material)?o.material:[o.material]));});
  expect(lids.length).toBeGreaterThan(0);
  expect(lids.every(m=>!m.transparent&&m.depthWrite&&m.opacity===1)).toBe(true);
  b.presentation.setExplode(1,{immediate:true});b.update(2,.016);
  // lifted, the lid is still solid metal; only the thermal pad between it and the DSP is seen through (12/26/2026)
  expect(lids.every(m=>!m.transparent&&m.depthWrite&&m.opacity===1)).toBe(true);
  const pads=meshes(b.scene).filter(m=>m.userData.sourceMesh==='Coherent DSP thermal pad').flatMap(m=>Array.isArray(m.material)?m.material:[m.material]) as any[];
  expect(pads.length).toBeGreaterThan(0);expect(pads.every(m=>m.transparent&&!m.depthWrite&&m.opacity<1)).toBe(true);
  expect(all.every((f:any)=>!f.warp)).toBe(true);
 });
 it('the copper plugs close: the upper halves 14.5 mm down onto the lower, the cards to 3.9 mm (OSFP MSA Fig. 3-8), the backshells shut round their cables',()=>{
  const b=build(2),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
  const box=(name:string)=>{asset.updateMatrixWorld(true);return new THREE.Box3().setFromObject(asset.getObjectByName(name));};
  expect(b.presentation).toMatchObject({startClosed:true,toggle:true,label:'plugs'});
  const names={lid:'cover_lid',pull:'pull_pull',latch:'pull_latch',chip:'aec_chip_nickel-plated-package-lid',card:'card_card-laminate-edge',cable:'cable_plug-cable-jacket',boot:'cable_plug-strain-boot',shell:'base_shell',lower:'base_backshell',upper:'cover_backshell'};
  const read=()=>Object.fromEntries(Object.entries(names).map(([k,n])=>[k,box('copper-hardware_'+n)])) as Record<string,THREE.Box3>;
  const open=read();
  b.presentation.setExplode(0,{immediate:true});b.update(1,.016);
  const shut=read(),down=(k:string)=>open[k].min.y-shut[k].min.y;
  expect(down('lid')).toBeCloseTo(1.45,2);
  expect(down('card')).toBeCloseTo(.51,2);expect(open.chip.max.y-shut.chip.max.y).toBeCloseTo(.51,2);
  expect(shut.shell.max.y).toBeCloseTo(open.shell.max.y,5);
  // closed, a finned plug stands 13.0 mm over its bottom (OSFP; the body's last 15 mm reach 1.5 mm lower, as NVIDIA
  // dimensions it); the card's mid-plane is 3.90 mm above the bottom (OSFP MSA Fig. 3-8) and the tallest chip clears the ceiling
  expect(shut.lid.max.y).toBeCloseTo(1.3,2);expect(shut.shell.min.y).toBeCloseTo(-.15,1);
  expect((shut.card.min.y+shut.card.max.y)/2).toBeCloseTo(.39,2);
  expect(shut.chip.max.y).toBeLessThan(.63);                                 // the cover's underside, 6.3 mm up
  // the molded housing opens about its cable's axis: the cable and its boot come down with the card and its pairs, one piece;
  // the upper half, the latch and the pull with the metal; the lower half stays. Shut, its halves meet and it stands
  // 11.5 mm tall behind the body (12/12/2026, Reed: "don't look entirely enclosed")
  for(const k of ['cable','boot']) expect(down(k),k).toBeCloseTo(.51,2);
  for(const k of ['upper','pull','latch']) expect(down(k),k).toBeCloseTo(1.45,2);
  expect(down('lower')).toBeCloseTo(0,5);
  expect(shut.upper.max.y-shut.lower.min.y).toBeCloseTo(1.15,2);
  expect(shut.upper.min.y-shut.lower.max.y).toBeGreaterThanOrEqual(-1e-4);expect(shut.upper.min.y-shut.lower.max.y).toBeLessThan(.02);
  expect(shut.pull.min.y).toBeGreaterThanOrEqual(shut.upper.max.y-.05);                       // the pull's rails dip to rest on the housing
  // the lid prints come down with their lids; the routes stay on
  const prints:any[]=[];b.scene.traverse((o:any)=>{if(/Copper (DAC|ACC|AEC) lid print/.test(o.name))prints.push(o);});
  expect(prints).toHaveLength(3);
  const closedY=prints.map(o=>o.position.y);b.presentation.setExplode(1,{immediate:true});b.update(2,.016);
  prints.forEach((o,i)=>expect(o.position.y-closedY[i]).toBeCloseTo(1.45,5));
 });
});

describe('complete link housings',()=>{
 it('coherent optical-package power feeds clear the laser case with their full pulse radius',()=>{
  const b=build(1),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));asset.updateMatrixWorld(true);
  const laser=new THREE.Box3();for(const m of meshes(asset).filter(m=>m.name.includes('_itla_')))laser.union(new THREE.Box3().setFromObject(m));
  // Every DC feed except the laser's own (which ends inside its case).
  const feeds=b.flows.filter((f:any)=>f.cls==='core'&&!laser.containsPoint(f.path.getPoint(1)));
  expect(feeds).toHaveLength(5);
  for(const f of feeds) {
   const padded=laser.clone().expandByScalar(f.size);
   for(let n=0;n<=200;n++)expect(padded.containsPoint(f.path.getPoint(n/200))).toBe(false);
  }
 });
 for(const i of [1,2]) {
  it(`housing ${i} opens complete, preserves base opacity, and clears internal detail`,()=>{
   const opts=options(),b=wrappers[i].build(opts),all=meshes(b.scene),covers=all.filter(m=>m.name.includes('_cover_'));
   expect(covers.every(m=>m.visible)).toBe(true);
   expect(all.some(m=>m.name.includes('_pull_'))).toBe(true);
   const coverPositions=covers.map(m=>m.position.clone());
   b.inspection.setView('receive');b.update(1,1/60);
   expect(covers.every(m=>m.visible)).toBe(true);
   b.inspection.setView('diagram');b.update(2,1/60);
   expect(covers.every(m=>m.visible)).toBe(true);
   opts.state.mode='heat';b.update(3,1/60);
   expect(covers.every((m,j)=>m.position.equals(coverPositions[j]))).toBe(true);
   // the copper heads' covers turn to glass over their heat; the coherent module's lid stands lifted and solid, its thermal pad alone is glass
   const glass=i===1?all.filter(m=>m.userData.sourceMesh==='Coherent DSP thermal pad'):covers;expect(glass.length).toBeGreaterThan(0);
   if(i===1)for(const m of covers.filter(m=>!glass.includes(m)))for(const material of Array.isArray(m.material)?m.material:[m.material])expect(material.opacity).toBe(1);
   for(const m of glass) for(const material of Array.isArray(m.material)?m.material:[m.material]) {
    expect(material.opacity).toBe(.18);expect(material.depthWrite).toBe(false);expect(material.depthTest).toBe(true);
   }
   for(const m of all.filter(m=>m.name.includes('_base_'))) for(const material of Array.isArray(m.material)?m.material:[m.material]) expect(material.opacity).toBe(1);
   expect(b.inspection.scope).toContain('x-ray thermal target');
  });
  it(`housing ${i} fits all default overview aspects in data and heat`,()=>{
   const opts=options(),b=wrappers[i].build(opts),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
   for(const mode of ['data','heat']) for(const [width,height] of [[1440,800],[947,850],[910,1000],[390,445],[390,430],[390,220],[390,140]]) {
    opts.state.mode=mode;b.update(1,1/60);asset.updateMatrixWorld(true);
    const aspect=width/height,preset=cameraPresetFor(b.camera,width,height),camera=new THREE.PerspectiveCamera(aspect<.9?48:35,aspect,.05,300);
    camera.position.fromArray(preset.pos);camera.lookAt(new THREE.Vector3().fromArray(preset.target));camera.updateMatrixWorld();
    let edge=0,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const m of meshes(asset).filter(m=>!/^copper-hardware_cable_/.test(m.name)||/strain-boot$/.test(m.name))) {   // the copper cables run on out of the picture
     const positions=m.geometry.attributes.position,p=new THREE.Vector3();
     for(let j=0;j<positions.count;j++) {p.fromBufferAttribute(positions,j).applyMatrix4(m.matrixWorld).project(camera);edge=Math.max(edge,Math.abs(p.x),Math.abs(p.y));minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);}
    }
    expect(edge,`${mode} ${width}×${height}`).toBeLessThan(.96);
    // A phone view may lay the module across the canvas or diagonally up it; either way it must fill one axis.
    if(width===390 && height===445)expect(Math.max(maxX-minX,maxY-minY)/2,`${mode}: useful mobile canvas span`).toBeGreaterThan(.75);
   }
  });
 }
});

describe('photo-grounded copper inspection',()=>{
 // twin-port OSFP heads (10/31/2026): eight lanes each way per head, both faces of the card
 it('animates all eight transmit and eight receive pairs per head in the correct directions',()=>{
  const b=build(2);expect(b.dataFlows).toHaveLength(48);
  for(const hx of [-4.6,0,4.6]) {
   const paths=b.dataFlows.filter((f:any)=>[0,1].some(u=>{const p=f.path.getPoint(u);return p.z>2&&Math.abs(p.x-hx)<1.2;}));   // by its end at the host: the other is far off along the cable
   expect(paths).toHaveLength(16);
   expect(paths.filter((f:any)=>f.path.getPoint(0).z>f.path.getPoint(1).z)).toHaveLength(8);
   expect(paths.filter((f:any)=>f.path.getPoint(0).z<f.path.getPoint(1).z)).toHaveLength(8);
  }
  expect(b.flowRibbons).toBeDefined();
 });
 it('does not bury the cable continuation beneath opaque jacket material',async()=>{
  // Whole cables since the parts kit (12/10/2026): the pairs run inside the wrap, braid, jacket and boot. On the Data
  // layer those go x-ray with the pair shields, so the pulses stay in view; on Power and Heat they are solid.
  const {COPPER_HEADS,copperCables}=await import('./side-geometry.js');
  const opts=options(),b=wrappers[2].build(opts),asset=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));
  builds.push(b);b.scene.updateMatrixWorld(true);
  const jacket=meshes(asset).filter(m=>/_cable_plug-(strain-boot|cable-jacket|cable-jacket-purple|cable-braid|cable-wrap|crimp-ferrule)$/.test(m.name));
  expect(jacket.length).toBe(6);
  for(const [kind,hx] of COPPER_HEADS as [string,number][]) for(const cable of copperCables(kind,hx)) for(const z of [-6.6,-9,-12,-14]) {
   const ray=new THREE.Raycaster(new THREE.Vector3(cable.x,3,z),new THREE.Vector3(0,-1,0));
   expect(ray.intersectObjects(jacket).length,`${kind} cable ${cable.port} at z ${z}`).toBeGreaterThan(0);
  }
  const materials=jacket.flatMap(m=>(Array.isArray(m.material)?m.material:[m.material]) as THREE.MeshStandardMaterial[]);
  b.update(1,1/60);
  // The jacket and the boot keep their own color over the light (review 12/26/2026: the pulses had turned all three cables green),
  // so they are drawn after it; what lies under them stays clear.
  const over=(m:THREE.Material)=>/cable jacket|strain boot/.test(m.name);
  for(const m of materials){expect(m.transparent,m.name).toBe(true);expect(m.opacity,m.name).toBeLessThanOrEqual(over(m)?.92:.3);expect(m.depthWrite,m.name).toBe(/strain boot/.test(m.name));}
  for(const m of jacket) if(over(m.material as THREE.Material)) for(const line of b.flowRibbons.batches.find((x:any)=>x.key==='dataFlows').group.children.slice(0,2)) expect(m.renderOrder,m.name).toBeGreaterThan(line.renderOrder);
  // on the card every lane is at full strength; in the cable two each way go on, fainter
  for(const f of b.dataFlows){expect(f.fade(new THREE.Vector3(0,1,0))).toBe(1);expect(f.fade(new THREE.Vector3(0,1,-14))).toBeLessThanOrEqual(.5);}
  expect(b.dataFlows.filter((f:any)=>f.fade(new THREE.Vector3(0,1,-14))>0)).toHaveLength(12);
  opts.state.mode='power';b.update(2,1/60);
  for(const m of materials){expect(m.transparent,m.name).toBe(false);expect(m.opacity,m.name).toBe(1);expect(m.depthWrite,m.name).toBe(true);}
  expect(b.inspection.scope).toContain('upper halves of the housing are opened');
 });
});

describe('copper heads drawn as OSFP plugs (OSFP MSA, NVIDIA MCP4Y10 and MCA4J80, Credo 800G OSFP AEC)',()=>{
 // scene cm: the head's back (card end) at z 2.6, the cover lifted 1.45 cm for inspection
 const LIFT=1.45,BACK=2.6;
 const verts=(list:THREE.Mesh[],keep:(p:THREE.Vector3)=>boolean)=>{const out:THREE.Vector3[]=[];for(const m of list){const pos=m.geometry.attributes.position;for(let i=0;i<pos.count;i++){const p=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);if(keep(p))out.push(p);}}return out;};
 const asset=()=>{const b=build(2),a=b.scene.children.find((o:THREE.Object3D)=>o.name.startsWith('Blender'));b.scene.updateMatrixWorld(true);return {b,a};};
 it('bottom cases are 22.58 mm wide and end at the forward stop: 9.62 mm from the back finned, 3.92 mm on the flat top (OSFP-RHS)',async()=>{
  const {COPPER_HEADS,COPPER_HEAD_KIND,OSFP_HEAD}=await import('./side-geometry.js'),{a}=asset();
  const shell=meshes(a).filter(m=>m.name==='copper-hardware_base_shell');
  expect(shell.length).toBe(1);
  for(const [kind,hx] of COPPER_HEADS as [string,number][]) {
   const walls=verts(shell,p=>Math.abs(p.x-hx)<1.2&&Math.abs(p.x-hx)>1.08&&p.y>.35&&p.y<.6);   // the walls' top edges
   const xs=walls.map(p=>p.x),zs=walls.map(p=>p.z);
   expect(Math.max(...xs)-Math.min(...xs),`${kind} width`).toBeCloseTo(OSFP_HEAD.W,2);
   const stop=(COPPER_HEAD_KIND as any)[kind].top==='flat'?.392:.962;
   expect(BACK-Math.max(...zs),`${kind} forward stop from the back, cm`).toBeCloseTo(stop,2);
   // behind the stop only the sled and, on the finned plugs, two guide cheeks set in from the sides (NVIDIA's MCP4Y10 side view)
   const past=verts(shell,p=>Math.abs(p.x-hx)<1.2&&p.z>BACK-stop+.02&&p.y>.105);
   expect(past.filter(p=>stop<.5||Math.abs(p.x-hx)>OSFP_HEAD.W/2-.05||p.z>BACK-stop+.46).length,`${kind}: behind the stop`).toBe(0);
  }
 });
 it('shut, each plug is closed round its card just inside the mouth; the slot for the card stays open',async()=>{
  // 12/12/2026 (Reed: the closed plugs "don't look entirely enclosed"): a wall in each metal half, 0.5 mm ahead of the
  // forward stop, so the chips do not show through the mouth. Sled top 1.0 mm, seated card 3.4 to 4.4, guard 8.2.
  const {COPPER_HEADS,COPPER_HEAD_KIND}=await import('./side-geometry.js'),{b,a}=asset();
  b.presentation.setExplode(0,{immediate:true});b.update(1,.016);b.scene.updateMatrixWorld(true);
  const metal=meshes(a).filter(m=>/_(base_shell|cover_lid)$/.test(m.name));
  expect(metal.length).toBe(2);
  const into=(x:number,y:number)=>new THREE.Raycaster(new THREE.Vector3(x,y,BACK+1),new THREE.Vector3(0,0,-1)).intersectObjects(metal)[0]?.point.z;
  for(const [kind,hx] of COPPER_HEADS as [string,number][]) {
   const face=BACK-((COPPER_HEAD_KIND as any)[kind].top==='flat'?.392:.962)-.05;
   for(const dx of [-.9,-.4,0,.4,.9]) {
    expect(into(hx+dx,.22)!,`${kind} under the card at ${dx}`).toBeCloseTo(face,2);
    expect(into(hx+dx,.55)!,`${kind} over the card at ${dx}`).toBeCloseTo(face,2);
   }
   expect(into(hx,.39),`${kind} card slot`).toBeUndefined();
  }
 });
 it('the lifted backshell half is closed at both ends, with half-round seats for the pairs and the boot',async()=>{
  // 12/12/2026 (Reed: the closed plugs "don't look entirely enclosed"): until then the upper half was a channel open at
  // both ends, so a shut plug showed its ferrules over the metal body and daylight round the boots.
  const {COPPER_HEADS,COPPER_TWINAX,COPPER_CARD,COPPER_RUN,OSFP_HEAD}=await import('./side-geometry.js'),{a}=asset();
  const half=meshes(a).filter(m=>/_cover_backshell$/.test(m.name));
  expect(half.length).toBe(1);
  const AXIS=COPPER_CARD.y-.51+COPPER_RUN.rise+LIFT,[FRONT,REAR]=OSFP_HEAD.housing;   // the seated cable's axis, lifted with the half
  const hit=(x:number,y:number,from:number,dir:number)=>new THREE.Raycaster(new THREE.Vector3(x,y,from),new THREE.Vector3(0,0,dir)).intersectObjects(half)[0]?.point.z;
  for(const [kind,hx] of COPPER_HEADS as [string,number][]) {
   // inside the half's hollow and outside every seat: a wall stops the ray at each end
   for(const [dx,dy] of [[.8,.3],[-.8,.3],[.62,.42],[-.62,.42],[.95,.12],[-.95,.12]]) {
    expect(hit(hx+dx,AXIS+dy,FRONT+1,-1)!,`${kind} front wall at ${dx}, ${dy}`).toBeCloseTo(FRONT,1);
    expect(hit(hx+dx,AXIS+dy,REAR-1,1)!,`${kind} rear wall at ${dx}, ${dy}`).toBeCloseTo(REAR,1);
   }
   // on the cable's axis the seats are open: the pairs and the boot's neck pass through
   const jacket=(COPPER_TWINAX as any)[kind].jacket;
   expect(hit(hx,AXIS+jacket*.5,FRONT+1,-1),`${kind} front seat`).toBeUndefined();
   expect(hit(hx,AXIS+jacket*.5,REAR-1,1),`${kind} rear seat`).toBeUndefined();
  }
 });
 it('covers are 13.0 mm tall finned and 9.5 mm flat, with the guard over the connector at 8.2 mm behind the stop',async()=>{
  const {COPPER_HEADS,COPPER_HEAD_KIND}=await import('./side-geometry.js'),{a}=asset();
  const lid=meshes(a).filter(m=>/_cover_lid$/.test(m.name));
  expect(lid.length).toBeGreaterThan(0);
  const down=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,10,z),new THREE.Vector3(0,-1,0)).intersectObjects(lid)[0]?.point.y;
  const up=(x:number,z:number)=>new THREE.Raycaster(new THREE.Vector3(x,LIFT+.3,z),new THREE.Vector3(0,1,0)).intersectObjects(lid)[0]?.point.y;
  for(const [kind,hx] of COPPER_HEADS as [string,number][]) {
   const flat=(COPPER_HEAD_KIND as any)[kind].top==='flat';
   // a fin's top (fins at 2.90 mm pitch, the inner pair 1.45 mm off the centre line) or the flat top, over the card
   expect(down(hx+.145,0)!-LIFT,`${kind} top, cm`).toBeCloseTo(flat?.95:1.3,2);
   if(!flat) expect(down(hx,0)!-LIFT,`${kind} slot floor (3.80 mm slots)`).toBeCloseTo(.92,2);
   expect(up(hx,BACK-.2)!-LIFT,`${kind} guard underside behind the stop`).toBeCloseTo(.82,2);
   expect(up(hx,0)!-LIFT,`${kind} cover underside ahead of the stop`).toBeCloseTo(.63,2);
  }
 });
 it('every head leaves in one cable of sixteen pairs; every pull is black (OSFP MSA Table 3-3, copper)',async()=>{
  // 12/12/2026 (Reed): "It should be a singular cable for each of them". 9.7 mm at 30 AWG (Volex's 16-pair cables), 6.8 mm
  // for the AEC (Credo); NVIDIA's own twin-port DAC and LACC split the sixteen into two 7.2 mm cables.
  const {COPPER_HEADS,copperCables,copperPackSlots,COPPER_TWINAX,COPPER_LANES,COPPER_CARD,COPPER_RUN}=await import('./side-geometry.js'),{a}=asset();
  const solid=meshes(a).filter(m=>/_cable_plug-cable-jacket(-purple)?$/.test(m.name));
  const top=(x:number)=>new THREE.Raycaster(new THREE.Vector3(x,5,-8),new THREE.Vector3(0,-1,0)).intersectObjects(solid)[0]?.point.y;
  expect((COPPER_TWINAX as any).dac.jacket).toBeCloseTo(.485,3);expect((COPPER_TWINAX as any).acc.jacket).toBeCloseTo(.485,3);expect((COPPER_TWINAX as any).aec.jacket).toBeCloseTo(.34,3);
  for(const [kind,hx] of COPPER_HEADS as [string,number][]) {
   const cables=copperCables(kind,hx),tw=(COPPER_TWINAX as any)[kind];
   expect(cables.length,kind).toBe(1);
   expect(cables[0].x,kind).toBe(hx);expect(cables[0].lanes.length,kind).toBe(16);
   expect(top(hx)!-COPPER_CARD.y-COPPER_RUN.rise,`${kind} jacket radius`).toBeCloseTo(tw.jacket,2);
   // nothing of a second cable beside it
   for(const dx of [-.8,.8]) expect(top(hx+dx),`${kind}: no jacket ${dx} cm off the axis`).toBeUndefined();
   // the sixteen pairs have their own places in the pack, inside the jacket; at 30 AWG no two lying level overlap
   // (a pair in its shield tape is 4 x the insulation radius plus the tape wide, half that tall: the parts kit's test)
   const slots=[...copperPackSlots(kind,cables[0]).values()] as {dx:number,dy:number}[];
   expect(slots.length,kind).toBe((COPPER_LANES as unknown[]).length);
   const wide=2*(2*tw.diel+.004),tall=2*(tw.diel+.004);
   for(const s of slots) expect(Math.hypot(s.dx,s.dy)+2*tw.diel+.007,`${kind} pack reach`).toBeLessThan(tw.jacket-.069);
   if(tw.awg===30) for(let i=0;i<slots.length;i++) for(let j=0;j<i;j++)
    expect(Math.abs(slots[i].dx-slots[j].dx)>=wide||Math.abs(slots[i].dy-slots[j].dy)>=tall,`${kind} pairs ${i} and ${j}`).toBe(true);
  }
  const pulls=meshes(a).filter(m=>m.name.includes('_pull_'));
  expect(pulls.length).toBeGreaterThan(0);
  for(const m of pulls) for(const mat of (Array.isArray(m.material)?m.material:[m.material]) as THREE.MeshStandardMaterial[]) {
   if(/chevron|seam|mechanical|latch/i.test(mat.name)) continue;   // the sheet steel latch the pull works is steel
   expect(Math.max(mat.color.r,mat.color.g,mat.color.b),`${m.name} ${mat.name}`).toBeLessThan(.05);
  }
 });
});

describe('CPO complete motion coverage and isolated power inspection',()=>{
 it('keeps physical glass and animated TX, RX and CW on the same eighteen independent routes',async()=>{
  // Since 12/13/2026 (Reed: "tons of light engines ... effectively routing to nothing") light out leaves its ribbon
  // for the engine's cable and ends in one of that engine's two front-panel ports, and light in starts at the other.
  const {engineLayout,cpoFiberRoutes,ringPorts,mpoPorts}=await import('./side-geometry.js'),b=build(0);
  let meta:any;assets.get('cpo').scene.traverse((o:THREE.Object3D)=>{if(o.userData.ifx)meta=JSON.parse(o.userData.ifx);});
  const engines=engineLayout(),routes=engines.map(cpoFiberRoutes),ports=ringPorts(engines);
  expect(meta.fiberRoutesCm).toEqual(routes);
  const ends=new Set<string>();
  for(const [i,bundle] of routes.entries()) {
   const [portA,portB]=mpoPorts(ports[i]);
   for(const [kind,from,to] of [['tx',bundle.tx[3][0],portA],['rx',portB,bundle.rx[3][0]],['cw',bundle.cw[0][0],bundle.cw[0].at(-1)!]] as const) {
    const expectedStart=new THREE.Vector3(...from),expectedEnd=new THREE.Vector3(...to);
    const matches=b.dataFlows.filter((f:any)=>f.cls===kind && f.path.getPoint(0).distanceTo(expectedStart)<1e-6 && f.path.getPoint(1).distanceTo(expectedEnd)<1e-6);
    expect(matches,`engine ${i} ${kind}`).toHaveLength(1);
   }
   ends.add(portA.join());ends.add(portB.join());
  }
  expect(ends.size).toBe(36);                                                             // no two engines share a port
 });
 it('keeps every package stack layer solid in every mode',()=>{
  const opts=options(),b=wrappers[0].build(opts);
  const layers=['CPO_BOARD__Midnight_laminate','CPO_PACKAGE__Package_ceramic','CPO_DIES__Switch_ASIC_silicon'].map(name=>b.scene.getObjectByName(name));
  for(const mode of ['power','data','power','heat']) {
   opts.state.mode=mode;b.update(1,1/60);
   for(const layer of layers) {
    expect(layer).toBeDefined();expect(layer.material.transparent).toBe(false);
    expect(layer.material.opacity).toBe(1);
    expect(layer.material.depthWrite).toBe(true);expect(layer.material.depthTest).toBe(true);
   }
   const pics=meshes(b.scene).filter(m=>m.name.includes('Photonic_die_passivation')&&!m.name.includes('CPO_PACKAGE'));
   expect(pics.length).toBeGreaterThan(0);
   for(const pic of pics)expect((pic.material as THREE.MeshStandardMaterial).opacity).toBe(1);
  }
  expect(b.inspection.scope).toContain('come up from under the board inside the solid package, out of sight');
 });
});
