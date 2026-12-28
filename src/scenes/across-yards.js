// The roads, yards and lamp light of the small campuses on the Scale across map (12/27/2026, after the Unreal build's): they were flat blue
// boxes, since the map's only light is a blue sky, and read as toy pads beside the plants, which are lit in Blender. Now roads are asphalt, yards
// are gravel, and what light there is comes from their own lamps: a warm pool under each, and the hall's own light on its apron. Unlit
// shaders: nothing here takes the sky.
import * as THREE from 'three';

// linear colors, in the exposure the map is drawn at; `far` is a road or yard as it was, for the view from orbit (km from the camera)
export const YARD_LOOK = {
  asphalt: [0.0105, 0.0104, 0.0105], gravel: [0.030, 0.027, 0.023], apron: [0.017, 0.016, 0.015],
  hall: [0.62, 0.40, 0.19], lamp: [1.0, 0.63, 0.30], pool: 0.24, poolKm: 2.1,
  far: [0.050, 0.055, 0.066], from: 620, to: 1150,
};
export const YARD_KIND = { road: 0, gravel: 1, apron: 2 };

// boxes: [{ m: Matrix4 of a unit box, kind, k }]; an apron's hall stands on its middle, 1/1.1 of its width and 1/1.35 of its depth
export function campusYards(unit, boxes) {
  const geo = unit.clone(), n = boxes.length, box = new Float32Array(4 * n), L = YARD_LOOK, v = c => `vec3(${c.map(x => x.toFixed(4)).join(', ')})`;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff }); mat.name = 'Campus roads and yards';
  const mesh = new THREE.InstancedMesh(geo, mat, n), s = new THREE.Vector3();
  boxes.forEach((b, i) => { mesh.setMatrixAt(i, b.m); s.setFromMatrixScale(b.m); box.set([s.x, s.z, b.kind, b.k], 4 * i); });
  geo.setAttribute('aYard', new THREE.InstancedBufferAttribute(box, 4));
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aYard; varying vec4 vYard; varying vec3 vYardAt; varying vec3 vYardWorld; varying float vYardTop;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvYard = aYard; vYardAt = position; vYardTop = step(0.5, normal.y); vYardWorld = (instanceMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vYard; varying vec3 vYardAt; varying vec3 vYardWorld; varying float vYardTop;
        float yHash(ivec2 i) { uint h = (uint(i.x + 1000000) * 73856093u) ^ (uint(i.y + 1000000) * 19349663u); h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; return float(h & 0xffffu) / 65535.0; }
        float yNoise(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(yHash(i), yHash(i + ivec2(1, 0)), f.x), mix(yHash(i + ivec2(0, 1)), yHash(i + ivec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 yP = vYardWorld.xz / vYard.w; float yPix = max(fwidth(yP.x), fwidth(yP.y));
        // stains and wheel tracks broad and faint, stone grain only once it is over a pixel
        float yTone = 0.86 + 0.34 * yNoise(yP * 1.7) * (1.0 - smoothstep(0.3, 0.8, yPix * 1.7)) + (yNoise(yP * 9.0) - 0.5) * 0.34 * (1.0 - smoothstep(0.3, 0.9, yPix * 9.0));
        vec3 yC = (vYard.z < 0.5 ? ${v(L.asphalt)} : vYard.z < 1.5 ? ${v(L.gravel)} : ${v(L.apron)}) * yTone;
        if (vYard.z > 1.5) {
          // the hall lights its own apron: bright at the wall, gone at the apron's edge
          vec2 yQ = max(abs(vYardAt.xz) * vYard.xy - 0.5 * vYard.xy / vec2(1.1, 1.35), 0.0), yR = 0.5 * vYard.xy * (1.0 - 1.0 / vec2(1.1, 1.35));
          float yD = length(yQ / yR);
          yC += ${v(L.hall)} * 0.42 * pow(max(0.0, 1.0 - yD), 1.8);
        } else {
          // a road's or yard's rim fades into the graded earth's own tone, so it has no cut edge
          vec2 yE = (0.5 - abs(vYardAt.xz)) * vYard.xy / vYard.w;
          yC *= mix(1.35, 1.0, smoothstep(0.0, 0.16, min(yE.x, yE.y)));
        }
        yC *= mix(0.55, 1.0, vYardTop);
        diffuseColor.rgb = mix(yC, ${v(L.far)}, smoothstep(${L.from.toFixed(1)}, ${L.to.toFixed(1)}, distance(cameraPosition, vYardWorld)));`);
  };
  mat.customProgramCacheKey = () => 'across-campus-yard-1';
  mesh.name = 'Mini campus yards'; mesh.castShadow = mesh.receiveShadow = false; mesh.frustumCulled = false;
  return mesh;
}

// a pool of light on the ground under each lamp. lamps: [{ x, y, z, k, size, amt }]; one draw for all the map's campuses, over their earth, roads
// and yards and under everything that stands on them (the depth test sees to that)
export function lampPools(lamps, texture) {
  const L = YARD_LOOK, geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setRGB(...L.lamp.map(c => c * L.pool), THREE.LinearSRGBColorSpace),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  mat.name = 'Campus lamp light';
  const mesh = new THREE.InstancedMesh(geo, mat, lamps.length), m = new THREE.Matrix4(), c = new THREE.Color();
  lamps.forEach((p, i) => { const s = 2 * L.poolKm * p.k * (p.size ?? 1); mesh.setMatrixAt(i, m.makeScale(s, 1, s).setPosition(p.x, p.y, p.z)); mesh.setColorAt(i, c.setScalar(p.amt ?? 1)); });
  mesh.name = 'Campus lamp pools'; mesh.renderOrder = 2.6; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {};
  mesh.userData.runtimeOverlay = true;
  return mesh;
}

// The buildings and machines, painted for night: a dark roof with lighter plant on it, walls and steel a neutral gray. [color, light of its own]; the map's
// blue sky on plain gray turned every one of them navy. `far` keeps a roof as pale as it was seen from orbit, where a campus is a few pixels.
export const NIGHT_PAINT = {
  'Mini pale roof': { near: [0x4a4640, 0x100e0b], far: [0xd6d1c6, 0x36332d] },
  'Mini rooftop plant': { near: [0xa8a294, 0x2c281f], far: [0xf7f2e8, 0x625d53] },
  'Mini dark recess': { near: [0x56524b, 0x12100d], far: [0xb8b4ab, 0x3d3a35] },
};
const FLAT = {
  'Mini equipment casing': [0xa09a8c, 0x2a2519], 'Mini galvanized steel': [0x8c867a, 0x1f1b13], 'Mini concrete base': [0x4a4743, 0x0b0a08],
  'Mini transformer tank': [0x66625a, 0x16130d], 'Mini generator enclosure': [0x9a8c70, 0x241d11], 'Mini graphite wall': [0x2c2b2a, 0x0a0907],
};
export function nightPaint(group, roofs) {
  group.traverse(o => {
    const m = o.material, name = m?.name, roof = roofs && NIGHT_PAINT[name], flat = roof ? roof.near : name === 'Mini pale roof' ? [0x6c6963, 0x14120e] : name === 'Mini rooftop plant' ? NIGHT_PAINT[name].near : name === 'Mini dark recess' ? NIGHT_PAINT[name].near : FLAT[name];
    if (!flat) return;
    m.color.set(flat[0]); m.emissive.set(flat[1]); m.emissiveIntensity = 1; m.metalness = 0; m.roughness = .8;
    // the fan decks stand 9 m of map over their units: a nudge in depth keeps them in front from any height
    if (name === 'Mini dark recess') Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    if (roof) roofs.push({ m, near: roof.near.map(c => new THREE.Color(c)), far: roof.far.map(c => new THREE.Color(c)) });
  });
}
// `d`: km from the camera to the nearest campus
export function paintRoofs(roofs, d) {
  const u = THREE.MathUtils.smoothstep(d, YARD_LOOK.from, YARD_LOOK.to);
  for (const { m, near, far } of roofs) { m.color.lerpColors(near[0], far[0], u); m.emissive.lerpColors(near[1], far[1], u); }
}
