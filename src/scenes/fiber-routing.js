import { THREE } from '../kit.js';

export const FIBER_JACKET = 0xd3b940;
export const RACK_RUNWAY = { x: .2, floorY: 3.62, cableY: 3.665, width: .3, length: 3.2, rimTop: 3.71 };
// NVL72 racks: the runway runs along the row over the rack centerline, as the hall draws it (x is its center along the
// row, z its centerline). The DGX H100 rack keeps RACK_RUNWAY until its rebuild lands.
export const ROW_RUNWAY = { x: -.6, z: 0, floorY: 3.62, cableY: 3.665, width: .3, length: 3.2, rimTop: 3.71, end: -2.1 };
// cables lie on the ladder's rungs (rung tops at 4.393) and pass over a crossing runway's rim, not through them
export const HALL_RUNWAY = { floorY: 4.3, cableY: 4.41, rimTop: 4.4, entryY: 4.55 };

// Rounded orthogonal cable runs: fixed corridors avoid spline overshoot into
// neighboring trays. Corner radius is illustrative, not a cable SKU rating.
// `limit`: the most of a run one bend may use (both ends of a run can bend, so under .5); `steps`: points a bend.
export function managedRoute(points, radius=.035, { limit=.4, steps=8 } = {}) {
  const p=points.map(v=>new THREE.Vector3(...v)), out=[p[0].toArray()];
  for(let i=1;i<p.length-1;i++) {
    const a=p[i-1],b=p[i],c=p[i+1],r=Math.min(radius,a.distanceTo(b)*limit,b.distanceTo(c)*limit);
    const start=b.clone().add(a.clone().sub(b).normalize().multiplyScalar(r));
    const end=b.clone().add(c.clone().sub(b).normalize().multiplyScalar(r));
    out.push(start.toArray(),...new THREE.QuadraticBezierCurve3(start,b,end).getPoints(steps).slice(1).map(v=>v.toArray()));
  }
  out.push(p.at(-1).toArray());return out;
}

// A round jacket through exactly the points it is given: one ring at each, square to the bend there, so every bend is
// as smooth as its route and a straight run costs two rings. (THREE.TubeGeometry spreads its rings evenly over the
// whole length: on a lead of three meters a 35 mm bend got one or two, and the fiber read as jointed rods.)
export function fiberTube(points, radius, sides) {
  const p=[]; for(const v of points) { const q=new THREE.Vector3(...v); if(!p.length||q.distanceToSquared(p.at(-1))>1e-10) p.push(q); }
  const dir=p.slice(1).map((q,i)=>q.clone().sub(p[i]).normalize());
  const keep=p.map((_,i)=>i===0||i===p.length-1||dir[i-1].dot(dir[i])<.99999);
  const pos=[],nor=[],idx=[],n=new THREE.Vector3(),b=new THREE.Vector3(),t=new THREE.Vector3(),turn=new THREE.Quaternion(),was=new THREE.Vector3();
  let rings=0;
  for(let i=0;i<p.length;i++) if(keep[i]) {
    t.copy(dir[Math.max(0,i-1)]).add(dir[Math.min(dir.length-1,i)]).normalize();
    if(!rings) n.set(Math.abs(t.y)<.9?0:1,Math.abs(t.y)<.9?1:0,0).addScaledVector(t,-(Math.abs(t.y)<.9?t.y:t.x)).normalize();
    else n.applyQuaternion(turn.setFromUnitVectors(was,t));   // carried round the bend without a twist
    was.copy(t); b.crossVectors(t,n);
    for(let k=0;k<=sides;k++) {
      const a=k/sides*Math.PI*2,c=Math.cos(a),s=Math.sin(a),x=n.x*c+b.x*s,y=n.y*c+b.y*s,z=n.z*c+b.z*s;
      nor.push(x,y,z); pos.push(p[i].x+x*radius,p[i].y+y*radius,p[i].z+z*radius);
    }
    if(rings++) for(let k=0,o=(rings-2)*(sides+1);k<sides;k++) idx.push(o+k,o+k+1,o+k+sides+1, o+k+1,o+k+sides+2,o+k+sides+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2)); g.setIndex(idx);
  return g;
}
