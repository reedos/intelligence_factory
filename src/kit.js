import { particleBudget, TEX, setTextureAnisotropy } from './app/render-quality.js';
// Shared modeling kit: materials, a geometry merger, animated power flows and builders for
// parts that repeat across scenes. Blender adapters provide authored physical
// meshes; this kit also supplies runtime teaching overlays and native references.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VOLT } from './data.js';
import { PathSampler } from './path-sampler.js';

export { THREE };
const std = (color, roughness = 0.7, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export const MAT = {
  ground: std(0x161b17, 1), gravel: std(0x55534e, 0.95), asphalt: std(0x232528, 0.92), paint: std(0xd9d6c8, 0.8),
  concrete: std(0x8e8b84, 0.88), concreteDark: std(0x5d5b57, 0.9), slab: std(0x4a4c50, 0.75),
  galv: std(0x9ba3ab, 0.42, 0.85), steel: std(0x6a717a, 0.5, 0.7), darkSteel: std(0x2c3036, 0.55, 0.6),
  xfmr: std(0x7e8884, 0.55, 0.25), ansi61: std(0x8f989b, 0.55, 0.2), white: std(0xdfe2e3, 0.6, 0.05), beige: std(0xcfc8b4, 0.7, 0.05),
  porcelain: std(0x6b3526, 0.32, 0), polymer: std(0x7d848c, 0.6, 0), alu: std(0xb8bfc6, 0.35, 0.9), copper: std(0xc4794a, 0.32, 1),
  roof: std(0xa9adb0, 0.85), wall: std(0x9ba1a7, 0.72, 0.1), wallDark: std(0x3b4149, 0.7, 0.1), glass: std(0x1e2b38, 0.1, 0.6, { envMapIntensity: 1.5 }),
  rack: std(0x131519, 0.5, 0.45), rackFace: std(0x1d2026, 0.55, 0.35), cabinet: std(0xc3c7ca, 0.55, 0.15), cabinetDark: std(0x2b2f35, 0.5, 0.3),
  pcb: std(0x10362a, 0.6, 0.05), pcbBlack: std(0x15171a, 0.6, 0.1), silicon: std(0x5f6878, 0.34, 0.5, { envMapIntensity: 0.5 }), hbm: std(0x25282e, 0.35, 0.4),
  nickel: std(0xa9aeb5, 0.38, 1, { envMapIntensity: 0.6 }), inductor: std(0x2a2c30, 0.6, 0.2), gold: std(0xc9a14a, 0.3, 1), black: std(0x0d0e10, 0.75),
  pipeBlue: std(0x2f63c9, 0.45, 0.2), pipeRed: std(0xc3414f, 0.45, 0.2), pipeInsul: std(0xc9ccce, 0.8), yellowTray: std(0xd9b11c, 0.6),
  // bare steel coolant pipe (Reed, 11/14/2026: coolant pipes, tubes and hoses are neutral steel on every level; supply and
  // return read from the flows and the markers). The Unreal build's values: linear 0.60, 0.61, 0.62, metal, roughness 0.40.
  pipeSteel: std(0xcbcdce, 0.40, 1, { envMapIntensity: 0.8 }),
  tree: std(0x1f2d22, 0.95), trunk: std(0x3a2d22, 1), fan: std(0x16181b, 0.6, 0.3), orange: std(0xd9772a, 0.6),
  skin: std(0x9c7a62, 0.8), hiVis: std(0xc8e04a, 0.7),
};

export const glowMat = (css, k = 1.4, opacity = 1) => new THREE.MeshBasicMaterial({
  color: new THREE.Color(css).multiplyScalar(k), transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
});

// ---------- surface detail, in real meters ----------
// Merged geometry has no UVs, so detail is sampled in world space (triplanar: each axis-facing side samples its own
// plane, blended by the normal). DETAIL.unit is the scene's meters per world unit, so concrete grain, brushed metal
// and board traces keep their physical size at every scale; far away the mipmaps average them out.
export const DETAIL = { unit: { value: 1 } };
function noiseCanvas(n, draw) { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// The board-trace detail tile (one 6 cm square, repeated across every generic board): routed runs at 0, 45 and 90
// degrees that never cross or touch one another, wrapped copies included, with a via at each end and a field of
// vias that keep clear of every run. Pure data, so kit.test.ts checks it without a canvas.
const WRAP = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => [dx, dy]));
function pointSeg2(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function segCross2(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return false;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
export function segDist2(a, b, c, d) {
  return segCross2(a, b, c, d) ? 0 : Math.min(pointSeg2(a, c, d), pointSeg2(b, c, d), pointSeg2(c, a, b), pointSeg2(d, a, b));
}
export const TRACE_GAP = 3, VIA_R = 1.4;
// distance between two runs, the second at each of its wrapped copies
const bbox = p => p.box || (p.box = p.pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]));
export function runGap(p, q, n, enough = Infinity) {
  let m = Infinity; const A = bbox(p), B = bbox(q);
  for (const [dx, dy] of WRAP) {
    // whole copies farther apart than `enough` cannot decide the answer
    if (Math.max(A[0] - B[2] - dx * n, B[0] + dx * n - A[2], A[1] - B[3] - dy * n, B[1] + dy * n - A[3]) > enough) continue;
    for (let i = 1; i < p.pts.length; i++) for (let j = 1; j < q.pts.length; j++) {
    const sh = v => [v[0] + dx * n, v[1] + dy * n];
    m = Math.min(m, segDist2(p.pts[i - 1], p.pts[i], sh(q.pts[j - 1]), sh(q.pts[j])));
    }
  }
  return m;
}
export function tracePattern(n = 512, { seed = 7, count = 150, vias = 260 } = {}) {
  const r = rng(seed), paths = [], out = [];
  // a via ring at each end is wider than the run, so runs keep the gap from the via, not just the copper
  const need = (p, q) => Math.max(p.w, 2 * VIA_R) / 2 + Math.max(q.w, 2 * VIA_R) / 2 + TRACE_GAP;
  for (let tries = 0; paths.length < count && tries < 6000; tries++) {
    let x = r() * n, y = r() * n; const w = 1 + (r() < 0.2 ? 2 : 0), pts = [[x, y]];
    for (let s = 0; s < 4; s++) { const d = 14 + r() * 50, a = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4][Math.floor(r() * 4)]; x += Math.cos(a) * d; y += Math.sin(a) * d; pts.push([x, y]); }
    const p = { pts, w };
    if (paths.every(q => runGap(p, q, n, need(p, q)) >= need(p, q))) paths.push(p);
  }
  for (const p of paths) out.push(p.pts[0], p.pts.at(-1));
  for (let i = 0; i < vias; i++) {
    const v = [r() * n, r() * n], probe = { pts: [v, v], w: 2 * VIA_R };
    if (paths.every(q => { const need = VIA_R + Math.max(q.w, 2 * VIA_R) / 2 + TRACE_GAP; return runGap(probe, q, n, need) >= need; })
      && out.every(u => { let m = Infinity; for (const [dx, dy] of WRAP) m = Math.min(m, Math.hypot(v[0] - u[0] - dx * n, v[1] - u[1] - dy * n)); return m >= 2 * VIA_R + 1; })) out.push(v);
  }
  return { paths, vias: out, n };
}
// tileable value noise: a few octaves of blurred random cells
const NOISE = {
  grain: noiseCanvas(256, (g, n) => {
    const r = rng(11); const img = g.createImageData(n, n);
    const oct = [[8, 0.5], [16, 0.25], [32, 0.15], [64, 0.1]].map(([cells, w]) => { const v = Array.from({ length: cells * cells }, () => r()); return { cells, w, v }; });
    const sm = t => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let s = 0;
      for (const { cells, w, v } of oct) {
        const fx = x / n * cells, fy = y / n * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
        const at = (i, j) => v[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
        s += w * ((at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty);
      }
      const k = (y * n + x) * 4, c = Math.round(Math.min(1, s) * 255); img.data[k] = img.data[k + 1] = img.data[k + 2] = c; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }),
  brushed: noiseCanvas(256, (g, n) => {
    const r = rng(23); g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1400; i++) { const y = r() * n, v = Math.round(90 + r() * 80); g.fillStyle = `rgba(${v},${v},${v},${0.18 + r() * 0.3})`; g.fillRect(0, y, n, 0.6 + r() * 1.2); }
  }),
  traces: noiseCanvas(512, (g, n) => {
    const { paths, vias } = tracePattern(n);
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#b4b4b4'; g.lineCap = 'round'; g.lineJoin = 'round';
    // each run is drawn at its wrapped copies too, so a trace crossing the tile edge continues on the next tile
    for (const { pts, w } of paths) for (const [dx, dy] of WRAP) {
      g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x + dx * n, y + dy * n) : g.moveTo(x + dx * n, y + dy * n)); g.stroke();
    }
    g.fillStyle = '#d0d0d0';
    for (const [x, y] of vias) for (const [dx, dy] of WRAP) { g.beginPath(); g.arc(x + dx * n, y + dy * n, 1.4, 0, Math.PI * 2); g.fill(); }
  }),
};
function withDetail(mat, tex, meters, amt, rough, turn = false) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uDetail = { value: tex }; shader.uniforms.uDetailUnit = DETAIL.unit;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDWPos;\nvarying vec3 vDWNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 dwp = vec4(transformed, 1.0);
        vec3 dwn = objectNormal;
        #ifdef USE_INSTANCING
          dwp = instanceMatrix * dwp; dwn = mat3(instanceMatrix) * dwn;
        #endif
        dwp = modelMatrix * dwp; vDWPos = dwp.xyz; vDWNormal = normalize(mat3(modelMatrix) * dwn);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDWPos;\nvarying vec3 vDWNormal;\nuniform sampler2D uDetail;\nuniform float uDetailUnit;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 dbw = pow(abs(vDWNormal), vec3(4.0)); dbw /= (dbw.x + dbw.y + dbw.z + 1e-5);
        vec3 dp = vDWPos * uDetailUnit / ${meters.toFixed(4)};
        float dn = texture2D(uDetail, dp.yz).r * dbw.x + texture2D(uDetail, dp.xz).r * dbw.y + texture2D(uDetail, dp.xy).r * dbw.z;${turn ? `
        mat2 dTurn = mat2(1.902, 1.331, -1.331, 1.902);   // 35 degrees round, 2.32 times finer
        dn = 0.5 * dn + 0.5 * (texture2D(uDetail, dTurn * dp.yz).r * dbw.x + texture2D(uDetail, dTurn * dp.xz).r * dbw.y + texture2D(uDetail, dTurn * dp.xy).r * dbw.z);` : ''}
        diffuseColor.rgb *= 1.0 + (dn - 0.5) * ${(amt * 2).toFixed(3)};`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (dn - 0.5) * ${(rough * 2).toFixed(3)}, 0.04, 1.0);`);
  };
  mat.customProgramCacheKey = () => `detail-${tex.uuid}-${meters}-${amt}-${rough}${turn ? '-turned' : ''}`;
  return mat;
}
// the detail tiles themselves, for a shader that lays one at a size of its own (scenes/panel-finish.js: the drift)
export const detailTexture = pattern => NOISE[pattern] || NOISE.grain;
// Scene-local materials can share the world-scale detail shader without changing MAT.
// `turn`: the tile is laid twice, the second time turned and at another size, so no repeat shows on a face seen from near.
export function surfaceDetail(mat, { meters = 1, amount = 0.15, roughness = 0.1, pattern = 'grain', turn = false } = {}) {
  return withDetail(mat, NOISE[pattern] || NOISE.grain, meters, amount, roughness, turn);
}
// detail per material: which pattern, its size in meters, how much it shifts color and roughness
const DETAILS = {
  ground: ['grain', 40, 0.25, 0.05], gravel: ['grain', 0.4, 0.3, 0.1], asphalt: ['grain', 1.2, 0.18, 0.12],
  concrete: ['grain', 0.8, 0.14, 0.12], concreteDark: ['grain', 0.8, 0.14, 0.12], slab: ['grain', 1.5, 0.1, 0.18],
  wall: ['grain', 2, 0.07, 0.08], wallDark: ['grain', 2, 0.07, 0.08], roof: ['grain', 3, 0.1, 0.1],
  galv: ['brushed', 0.3, 0.08, 0.14], steel: ['brushed', 0.25, 0.08, 0.14], darkSteel: ['brushed', 0.25, 0.06, 0.12], alu: ['brushed', 0.12, 0.06, 0.16],
  copper: ['brushed', 0.05, 0.1, 0.14], nickel: ['brushed', 0.03, 0.05, 0.1],
  rack: ['grain', 0.4, 0.06, 0.1], rackFace: ['grain', 0.4, 0.06, 0.1], xfmr: ['grain', 1.2, 0.08, 0.1], ansi61: ['grain', 1.2, 0.07, 0.1],
  white: ['grain', 1.5, 0.05, 0.08], beige: ['grain', 1.5, 0.06, 0.08],
  pcb: ['traces', 0.06, 0.35, 0.25], pcbBlack: ['traces', 0.06, 0.18, 0.2],
};
for (const [k, [kind, m, a, r]] of Object.entries(DETAILS)) if (MAT[k]) withDetail(MAT[k], NOISE[kind], m, a, r);


// ---------- geometry merger: many parts, one draw call per material ----------
const _o = new THREE.Object3D();
const _box = new THREE.BoxGeometry(1, 1, 1);
const _cyl = {};
const cylGeo = seg => _cyl[seg] || (_cyl[seg] = new THREE.CylinderGeometry(1, 1, 1, seg, 1));
function prep(geo, matrix) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(matrix);
  return g;
}
export class Builder {
  constructor() { this.parts = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.scale.set(sx, sy, sz); _o.updateMatrix();
    return this.addM(geo, mat, _o.matrix);
  }
  addM(geo, mat, matrix) {
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(prep(geo, matrix));
    return this;
  }
  // box by center
  box(w, h, d, mat, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(_box, mat, x, y, z, rx, ry, rz, w, h, d); }
  // box standing on y0
  slab(w, h, d, mat, x, y0, z, ry = 0) { return this.box(w, h, d, mat, x, y0 + h / 2, z, ry); }
  cyl(r, h, mat, x, y, z, seg = 16, rx = 0, ry = 0, rz = 0) { return this.add(cylGeo(seg), mat, x, y, z, rx, ry, rz, r, h, r); }
  cylX(r, len, mat, x, y, z, seg = 16) { return this.cyl(r, len, mat, x, y, z, seg, 0, 0, Math.PI / 2); }
  cylZ(r, len, mat, x, y, z, seg = 16) { return this.cyl(r, len, mat, x, y, z, seg, Math.PI / 2, 0, 0); }
  // cylinder between two points
  strut(a, b, r, mat, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const d = B.clone().sub(A), len = d.length(); if (len < 1e-6) return this;
    _o.position.copy(A).addScaledVector(d, 0.5);
    _o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    _o.scale.set(r, len, r); _o.updateMatrix();
    return this.addM(cylGeo(seg), mat, _o.matrix);
  }
  merge(other, matrix) {
    for (const [mat, list] of other.parts) for (const g of list) this.addM(g, mat, matrix);
    return this;
  }
  geometries() {
    const out = new Map();
    for (const [mat, list] of this.parts) out.set(mat, mergeGeometries(list, false));
    return out;
  }
  build({ cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [mat, geo] of this.geometries()) {
      const m = new THREE.Mesh(geo, mat); m.castShadow = cast && mat.userData.ifxCastShadow !== false; m.receiveShadow = receive; group.add(m);
    }
    return group;
  }
  // many copies of the same assembly
  instance(matrices, { cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [mat, geo] of this.geometries()) {
      const m = new THREE.InstancedMesh(geo, mat, matrices.length);
      matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.castShadow = cast && mat.userData.ifxCastShadow !== false; m.receiveShadow = receive; group.add(m);
    }
    return group;
  }
}
export const mtx = (x = 0, y = 0, z = 0, ry = 0, s = 1) => { _o.position.set(x, y, z); _o.rotation.set(0, ry, 0); _o.scale.set(s, s, s); _o.updateMatrix(); return _o.matrix.clone(); };

// ---------- energy flows: pulses that travel along a conductor ----------
const pulseGeo = new THREE.SphereGeometry(1, 12, 8);
// A pulse is a droplet of light, not a bead: brightness and opacity fall off from the side facing the camera to the
// silhouette (so no hard rim), the centre runs toward white, and it adds to what is behind it. Same instanced sphere
// and one draw per flow as before; only the shading changes. `color` and `opacity` keep their MeshBasicMaterial meaning.
// `lift` (world units, 0 unless the film style sets it): the pulse is drawn where it is, at the depth of a point that
// much nearer the camera along the line of sight. A thin core on a route that runs down the middle of a pipe or a
// cable is then seen on it, as the first look's bead was by being wider than the pipe; hardware further in front
// than the lift still hides it. `gain` (1 unless the film style sets it) scales the light the pulse gives,
// `white` how far its centre runs toward white.
export class PulseMaterial extends THREE.MeshBasicMaterial {
  constructor(params) {
    super({ blending: THREE.AdditiveBlending, ...params });
    this.lift = { value: 0 }; this.gain = { value: 1 }; this.white = { value: 0.75 };
    this.onBeforeCompile = shader => {
      shader.uniforms.uPulseLift = this.lift; shader.uniforms.uPulseGain = this.gain; shader.uniforms.uPulseWhite = this.white;
      shader.vertexShader = `varying vec3 vGlowN;\nvarying vec3 vGlowV;\nuniform float uPulseLift;\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
  vec3 glowN = normal;
  #ifdef USE_INSTANCING
    glowN = inverse(transpose(mat3(instanceMatrix))) * normal;   // stretched pulses keep true normals
  #endif
  vGlowN = normalize(normalMatrix * glowN);
  vGlowV = -mvPosition.xyz;
  if (uPulseLift > 0.0) {
    vec4 lifted = mvPosition;
    lifted.xyz *= 1.0 - min(0.5, uPulseLift / max(1e-6, length(lifted.xyz)));
    gl_Position = projectionMatrix * lifted;
  }`);
      shader.fragmentShader = `varying vec3 vGlowN;\nvarying vec3 vGlowV;\nuniform float uPulseGain;\nuniform float uPulseWhite;\n${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
  float glowF = clamp(abs(dot(normalize(vGlowN), normalize(vGlowV))), 0.0, 1.0);
  float glowHalo = glowF * glowF, glowCore = pow(glowF, 7.0);
  outgoingLight *= uPulseGain;
  float glowPeak = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
  outgoingLight = outgoingLight * (0.25 + 0.85 * glowHalo) + vec3(glowPeak * uPulseWhite * glowCore);
  diffuseColor.a *= smoothstep(0.02, 0.6, glowF);
  #include <opaque_fragment>`);
    };
  }
  copy(source) { super.copy(source); if (source.lift) { this.lift.value = source.lift.value; this.gain.value = source.gain.value; this.white.value = source.white.value; } return this; }
  customProgramCacheKey() { return 'ifx-pulse-droplet-v2'; }
}
const _ta = new THREE.Vector3(), _tb = new THREE.Vector3();   // tangent scratch for PathSampler
// The film style (flow-film.js): a core is drawn out into a streak that many radii long, within 60 % of the spacing
// between cores, so a busy route stays a row of streaks and never closes into a bar.
const filmStretch = (film, radius, spacing) => Math.max(1, Math.min(film.stretch, (0.6 * spacing) / (2 * radius)));
export const PULSE_MAX_PX = 7;   // pulse radius ceiling in CSS pixels
export class Flow {
  constructor(points, css, { count = 24, speed = 1, size = 1, k = 2.2, opacity = 1, trail = true, trailK = 0.35, trailR, role } = {}) {
    this.role = role; this.gain = 1; this.bright = 1; this.acc = 0; this.lastT = undefined;
    this.path = new THREE.CurvePath();
    const pts = points.map(p => new THREE.Vector3(...p));
    for (let i = 0; i < pts.length - 1; i++) this.path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    this.sampler = new PathSampler(this.path);
    this.len = this.path.getLength(); this.count = count; this.speed = speed; this.size = size;
    this.phase = Math.random();
    this.color = new THREE.Color(css).multiplyScalar(k);
    // Render after opaque hardware while still testing its depth. An opaque-
    // queue particle with depthWrite:false can be painted over by a later
    // hardware draw even when the particle is in front of that hardware.
    this.mesh = new THREE.InstancedMesh(pulseGeo, new PulseMaterial({ color: this.color, transparent: true, opacity, depthWrite: false }), count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.group = new THREE.Group(); this.group.add(this.mesh);
    if (trail) {
      const tube = new THREE.TubeGeometry(this.path, Math.max(8, pts.length * 6), trailR ?? size * 0.28, 6, false);
      this.trail = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: new THREE.Color(css).multiplyScalar(trailK), transparent: true, opacity: 0.55, depthWrite: false }));
      this.group.add(this.trail);
    }
    this.v = new THREE.Vector3();
    this.tangent = new THREE.Vector3();
    this.pulseAxis = new THREE.Vector3(0, 0, 1);
    this.base = { color: this.color.clone(), opacity, trail: this.trail?.material.color.clone() };
    this.update(0);
  }
  // position advances by speed × gain, so the clock can speed a flow up or stop it without a jump
  // Presentation changes never alter routes, direction, speed or clock gating.
  // Dense existing rails keep their count; sparse routes gain more moving cores.
  setMotionStyle({ density = 1, brightness = 1, radius = 1, pixels = 0, stretch = 1 } = {}) {
    if (this.motionStyle) return;
    const spacingLimit = Math.max(this.count, Math.floor(this.len / (this.size * radius * 7)));
    const count = Math.min(Math.ceil(this.count * density), spacingLimit);
    if (count > this.count) {
      this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16);
      this.mesh.count = this.count = count;
    }
    this.base.color.multiplyScalar(brightness);
    this.mesh.material.color.copy(this.base.color).multiplyScalar(this.bright);
    this.motionStyle = { radius, pixels, stretch };
  }
  setRenderBudget(fraction = 1) {
    this.renderFraction = Math.max(.1, Math.min(1, fraction));
    this.mesh.count = particleBudget(this.count, this.renderFraction);
  }
  update(t, projection) {
    const dt = this.lastT === undefined ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t; this.acc += this.speed * this.gain * dt;
    const step = this.acc / this.len;
    const activeCount = this.mesh.count;
    if (this.film) this.mesh.material.lift.value = this.filmLift();   // the art direction may set the bead's radius later
    for (let i = 0; i < activeCount; i++) {
      const u = ((i / activeCount + step + this.phase) % 1 + 1) % 1;
      this.sampler.pointAt(u, this.v);
      const keep = this.fade ? this.fade(this.v) : 1;           // a level may let a route grow faint along its way (flow-ribbons.js reads it too)
      if (this.warp) this.warp(this.v);
      const style = this.motionStyle, film = this.film;
      let radius = this.size * (style?.radius || 1) * (film?.radiusK ?? 1);
      if (projection) {
        const perPixel = this.v.distanceTo(projection.position) * projection.worldPerPixelAtUnit;
        const least = film ? film.pixels : style?.pixels;
        if (least) radius = Math.max(radius, Math.min(this.size * 1.6, perPixel * least));
        // Screen-size ceiling: a pulse passing close to the camera stays a droplet about 14 px across instead of
        // swelling into a blob that covers the part it sits on (additive pulses also pile up less).
        radius = Math.min(radius, perPixel * PULSE_MAX_PX, this.mostRadius ?? Infinity);   // mostRadius: a level's own ceiling, in its units
      }
      // Keep a visible gap even on legacy rails whose original pulse count is
      // already high. Preserve that count instead of turning it into a bar.
      if (style) radius = Math.min(radius, this.len / this.count / 3.2);
      const s = radius * (style ? 0.85 + 0.15 * Math.sin(u * 40) : 0.75 + 0.25 * Math.sin(u * 40));
      const stretch = film ? filmStretch(film, radius, this.len / this.count)
        : style ? Math.max(1, Math.min(style.stretch, this.len / this.count / (radius * 3))) : 1;
      _o.position.copy(this.v);
      let long = s * stretch;
      if (stretch > 1) {
        this.sampler.tangentAt(u, this.tangent, _ta, _tb);
        if (this.warp && this.warpPulses) {                      // a streak lies along the route as it runs now, and is as long as that stretch of it is now
          this.sampler.pointAt(u, _ta); _tb.copy(_ta).addScaledVector(this.tangent, long); _ta.addScaledVector(this.tangent, -long);
          this.warp(_ta); this.warp(_tb); _tb.sub(_ta); const now = _tb.length() / 2;
          if (now > s) this.tangent.copy(_tb).divideScalar(2 * now);
          long = Math.max(s, Math.min(long, now));
        }
        _o.quaternion.setFromUnitVectors(this.pulseAxis, this.tangent);
      } else _o.rotation.set(0, 0, 0);
      if (keep < 1) _o.scale.set(s * keep, s * keep, long * keep); else _o.scale.set(s, s, long);
      _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
    }
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, activeCount * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
Flow.prototype.setLevel = function (gain, bright = 1) {
  this.gain = gain;
  const on = gain > 0.02;                                 // the layer switch owns group.visible; the clock hides the parts
  if (this.mesh.visible !== on) { this.mesh.visible = on; if (this.trail) this.trail.visible = on; }
  if (bright !== this.bright) {
    this.bright = bright;
    const m = this.mesh.material;
    m.color.copy(this.base.color).multiplyScalar(bright);
    m.opacity = Math.min(1, this.base.opacity * bright); m.transparent = true;
    if (this.trail) this.trail.material.color.copy(this.base.trail).multiplyScalar(bright);
  }
};
// How far toward the camera a filmed path is drawn (PulseMaterial's lift): the radius its bead had in the first look
// (size x the art direction's radius), times the style's `lift`. So a path shows through exactly what its bead used
// to poke through, the pipe it runs in, and nothing more: a wide air stream with a small bead gets a small lift.
// A route down the middle of a pipe thicker than its bead says how far out the pipe's skin is (`skin`): the line is then seen on the
// pipe from every side.
Flow.prototype.filmLift = function () { return this.film ? Math.max(this.skin ?? 0, this.size * (this.motionStyle?.radius ?? 1) * (this.film.lift ?? 0)) : 0; };
// The film style for a level's light paths (flow-film.js; the Unreal build's flow-meshes.mjs `film`, 12/06/2026):
// a thinner core drawn out into a streak, with its own least width on screen, and a thinner dim tube along the
// route. It is one look for every flow of a level, so it leaves count, size, motionStyle and opacity alone: the heat
// rule (heat.js) reads those, and ratios between streams hold.
Flow.prototype.setFilm = function (film) {
  if (this.film || !film) return;
  this.film = film;
  this.mesh.material.lift.value = this.filmLift(); this.mesh.material.gain.value = film.coreGain ?? 1; this.mesh.material.white.value = film.coreWhite ?? 0.75;
  const p = this.trail?.geometry.parameters;
  if (p?.path && film.trailK < 1) {
    this.trail.geometry.dispose();
    this.trail.geometry = new THREE.TubeGeometry(p.path, p.tubularSegments, p.radius * film.trailK, p.radialSegments, p.closed);
    this.trailRest = undefined;
  }
};
// A route drawn for hardware that is pulled apart can follow that hardware when it closes (closed-flows.js): `warp`
// moves a point of the route, in the flow group's own frame, to where it lies now. The pulses ask it every frame; the
// dim trail tube and the route ribbons (flow-ribbons.js) are rewritten when rewarp() says the pose changed.
const _w = new THREE.Vector3();
Flow.prototype.rewarp = function () {
  this.warpVersion = (this.warpVersion || 0) + 1;
  if (!this.trail) return;
  const pos = this.trail.geometry.attributes.position;
  this.trailRest ||= pos.array.slice();
  for (let i = 0; i < pos.count; i++) { _w.fromArray(this.trailRest, i * 3); this.warp?.(_w); pos.setXYZ(i, _w.x, _w.y, _w.z); }
  pos.needsUpdate = true;
};
// opts.audit: { through: RegExp | true, why } declares a solid the route passes through on purpose (tools/flow-audit.mjs)
export const flow = (points, volt, opts) => {
  const f = Object.assign(new Flow(points, VOLT[volt]?.css ?? volt, opts), { cls: volt });
  if (opts?.audit) f.audit = opts.audit;
  return f;
};

// A bus of several real parallel lanes (e.g. a wide trace bus's own drawn lanes) animated as ONE InstancedMesh —
// one draw call, however many lanes — each lane's own pulses confined to it, never crossing into a neighbour's
// (unlike CurvePath.getPointAt on a single concatenated path, which would teleport a particle between disjoint
// lanes at each lane boundary). `lanes`: one polyline per lane (same point-list shape as Flow's `points`); `count`
// in `opts` is pulses per lane, not the total. A single continuous CurvePath (every lane's segments, in order) is
// still kept on `this.path` for the flow audit and the route ribbons: both only ever sample or draw one curve at a
// time, never interpolate across a lane boundary, so the disjoint concatenation is safe there.
export class LaneFlow {
  constructor(lanes, css, { count = 3, speed = 1, size = 1, k = 2.2, opacity = 1, role, trail = false, trailK = 0.35, trailR, spread = false } = {}) {
    this.role = role; this.gain = 1; this.bright = 1; this.lastT = undefined; this.perLane = count;
    // spread: separate routes that share one mesh (a hall's twelve feeders) start out of step, as separate Flows do;
    // lanes of one bus keep the near-common phase
    this.lanePhase = L => spread ? (L * 0.6180339887) % 1 : 0;
    this.lanePaths = lanes.map(points => {
      const path = new THREE.CurvePath();
      const pts = points.map(p => new THREE.Vector3(...p));
      for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
      return path;
    });
    this.laneSamplers = this.lanePaths.map(p => new PathSampler(p));
    this.laneLens = this.lanePaths.map(p => p.getLength());
    this.laneOf = []; this.phaseOf = [];
    lanes.forEach((_, L) => { for (let p = 0; p < count; p++) { this.laneOf.push(L); this.phaseOf.push((p + 0.08 * ((L * 7 + p * 3) % 5)) / count + this.lanePhase(L)); } });
    this.count = this.laneOf.length; this.speed = speed; this.size = size;
    this.phase = Math.random();   // unused by this class's own update; kept so flow-ribbons' phase math has a number
    this.color = new THREE.Color(css).multiplyScalar(k);
    this.mesh = new THREE.InstancedMesh(pulseGeo, new PulseMaterial({ color: this.color, transparent: true, opacity, depthWrite: false }), this.count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.group = new THREE.Group(); this.group.add(this.mesh);
    if (trail) {   // every lane's dim tube in one mesh: one draw call, as Flow's trail is for one route
      this.trailSpec = { segments: lanes.map(points => Math.max(8, points.length * 6)), radius: trailR ?? size * 0.28 };
      const tubes = this.lanePaths.map((path, L) => new THREE.TubeGeometry(path, this.trailSpec.segments[L], this.trailSpec.radius, 6, false));
      this.trail = new THREE.Mesh(mergeGeometries(tubes, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(css).multiplyScalar(trailK), transparent: true, opacity: 0.55, depthWrite: false }));
      for (const t of tubes) t.dispose();
      this.group.add(this.trail);
    }
    this.v = new THREE.Vector3(); this.tangent = new THREE.Vector3(); this.pulseAxis = new THREE.Vector3(0, 0, 1);
    this.base = { color: this.color.clone(), opacity, trail: this.trail?.material.color.clone() };
    this.path = new THREE.CurvePath();
    for (const lp of this.lanePaths) for (const c of lp.curves) this.path.add(c);
    this.len = this.laneLens.reduce((a, b) => a + b, 0);
    this.acc = 0;
    this.update(0);
  }
  setMotionStyle({ density = 1, brightness = 1, radius = 1, pixels = 0, stretch = 1 } = {}) {
    if (this.motionStyle) return;
    const minLen = Math.min(...this.laneLens);
    const perLaneLimit = Math.max(this.perLane, Math.floor(minLen / (this.size * radius * 7)));
    const perLane = Math.min(Math.ceil(this.perLane * density), perLaneLimit);
    if (perLane > this.perLane) {
      const laneOf = [], phaseOf = [];
      this.laneLens.forEach((_, L) => { for (let p = 0; p < perLane; p++) { laneOf.push(L); phaseOf.push((p + 0.08 * ((L * 7 + p * 3) % 5)) / perLane + this.lanePhase(L)); } });
      this.perLane = perLane; this.laneOf = laneOf; this.phaseOf = phaseOf; this.count = laneOf.length;
      this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(this.count * 16), 16);
      this.mesh.count = this.count;
    }
    this.base.color.multiplyScalar(brightness);
    this.mesh.material.color.copy(this.base.color).multiplyScalar(this.bright);
    this.motionStyle = { radius, pixels, stretch };
  }
  setRenderBudget(fraction = 1) {
    this.renderFraction = Math.max(.1, Math.min(1, fraction));
    this.mesh.count = particleBudget(this.count, this.renderFraction);
  }
  update(t, projection) {
    const dt = this.lastT === undefined ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t; this.acc += this.speed * this.gain * dt;
    const activeCount = this.mesh.count;
    if (this.film) this.mesh.material.lift.value = this.filmLift();
    for (let i = 0; i < activeCount; i++) {
      const L = this.laneOf[i], len = this.laneLens[L], path = this.laneSamplers[L];
      const u = (((this.acc / len) + this.phaseOf[i]) % 1 + 1) % 1;
      path.pointAt(u, this.v);
      if (this.warp) this.warp(this.v);
      const style = this.motionStyle, film = this.film;
      let radius = this.size * (style?.radius || 1) * (film?.radiusK ?? 1);
      if (projection) {
        const perPixel = this.v.distanceTo(projection.position) * projection.worldPerPixelAtUnit;
        const least = film ? film.pixels : style?.pixels;
        if (least) radius = Math.max(radius, Math.min(this.size * 1.6, perPixel * least));
        radius = Math.min(radius, perPixel * PULSE_MAX_PX);
      }
      if (style) radius = Math.min(radius, len / this.perLane / 3.2);
      const s = radius * (style ? 0.85 + 0.15 * Math.sin(u * 40) : 0.75 + 0.25 * Math.sin(u * 40));
      const stretch = film ? filmStretch(film, radius, len / this.perLane)
        : style ? Math.max(1, Math.min(style.stretch, len / this.perLane / (radius * 3))) : 1;
      _o.position.copy(this.v);
      if (stretch > 1) { path.tangentAt(u, this.tangent, _ta, _tb); _o.quaternion.setFromUnitVectors(this.pulseAxis, this.tangent); }
      else _o.rotation.set(0, 0, 0);
      _o.scale.set(s, s, s * stretch); _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
    }
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, activeCount * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
LaneFlow.prototype.setLevel = Flow.prototype.setLevel;
LaneFlow.prototype.rewarp = Flow.prototype.rewarp;
LaneFlow.prototype.filmLift = Flow.prototype.filmLift;
// As Flow.setFilm. A bus's lanes also run out of step: in step, their cores line up and draw bars across the bus.
LaneFlow.prototype.setFilm = function (film) {
  if (this.film || !film) return;
  this.film = film;
  this.mesh.material.lift.value = this.filmLift(); this.mesh.material.gain.value = film.coreGain ?? 1; this.mesh.material.white.value = film.coreWhite ?? 0.75;
  if (film.lanePhase) {
    this.lanePhase = L => (L * 0.6180339887) % 1;
    for (let i = 0; i < this.count; i++) { const L = this.laneOf[i], p = i % this.perLane; this.phaseOf[i] = (p + 0.08 * ((L * 7 + p * 3) % 5)) / this.perLane + this.lanePhase(L); }
  }
  if (this.trail && this.trailSpec && film.trailK < 1) {
    const tubes = this.lanePaths.map((path, L) => new THREE.TubeGeometry(path, this.trailSpec.segments[L], this.trailSpec.radius * film.trailK, 6, false));
    this.trail.geometry.dispose();
    this.trail.geometry = mergeGeometries(tubes, false);
    for (const t of tubes) t.dispose();
    this.trailRest = undefined;
  }
};
// Same contract as flow(): opts.audit declares a solid the route passes through on purpose.
export const laneFlow = (lanes, volt, opts) => {
  const f = Object.assign(new LaneFlow(lanes, VOLT[volt]?.css ?? volt, opts), { cls: volt });
  if (opts?.audit) f.audit = opts.audit;
  if (opts?.auditLanes) f.auditLanes = true;   // the lanes are separate routes: the flow audit walks each on its own
  return f;
};

// ---------- recurring parts ----------
// A stack of insulator sheds on a core: porcelain or polymer.
export function insulator(b, x, y0, z, h, r, mat = MAT.porcelain, { axis = 'y', sheds } = {}) {
  const n = sheds ?? Math.max(3, Math.round(h / (r * 2.6)));
  const along = (t) => axis === 'y' ? [x, y0 + t, z] : axis === 'x' ? [x + t, y0, z] : [x, y0, z + t];
  const rot = axis === 'y' ? [0, 0, 0] : axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];
  b.add(cylGeo(10), mat, ...along(h / 2), ...rot, r * 0.55, h, r * 0.55);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n * h;
    b.add(cylGeo(14), mat, ...along(t), ...rot, r * (i % 2 ? 1.6 : 2.0), r * 0.28, r * (i % 2 ? 1.6 : 2.0));
  }
  return b;
}

// Lattice transmission tower, double circuit, three crossarm levels. Returns arm tip positions.
// `string`: an optional Builder holding an authored insulator string laid along +X from its origin (the campus
// catalog's 3 m SUB_STRING); each suspension string then uses it, hung straight down and scaled to reach the
// conductor clamp, instead of the procedural disc stack.
const _hang = new THREE.Matrix4(), _hangR = new THREE.Matrix4().makeRotationZ(-Math.PI / 2), _hangS = new THREE.Matrix4();
export function latticeTower(b, H = 46, base = 9, { string = null } = {}) {
  const mat = MAT.galv, r = 0.14;
  const waistY = H * 0.62, waistW = 2.6, topW = 1.6;
  const legAt = (y) => { const w = y < waistY ? THREE.MathUtils.lerp(base, waistW, y / waistY) : THREE.MathUtils.lerp(waistW, topW, (y - waistY) / (H - waistY)); return w / 2; };
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const levels = [0, 5, 10, 15, 20, waistY * 0.9, waistY, H * 0.72, H * 0.82, H * 0.92, H];
  for (let i = 0; i < levels.length - 1; i++) {
    const y0 = levels[i], y1 = levels[i + 1], a0 = legAt(y0), a1 = legAt(y1);
    for (let c = 0; c < 4; c++) {
      const [sx, sz] = corners[c], [tx, tz] = corners[(c + 1) % 4];
      b.strut([sx * a0, y0, sz * a0], [sx * a1, y1, sz * a1], r * 1.4, mat);
      // X bracing on each face
      b.strut([sx * a0, y0, sz * a0], [tx * a1, y1, tz * a1], r * 0.7, mat);
      b.strut([tx * a0, y0, tz * a0], [sx * a1, y1, sz * a1], r * 0.7, mat);
      b.strut([sx * a1, y1, sz * a1], [tx * a1, y1, tz * a1], r * 0.6, mat);
    }
  }
  // crossarms: three levels, both sides (two circuits)
  const tips = [];
  [H * 0.72, H * 0.82, H * 0.92].forEach((y, i) => {
    const reach = [7.2, 8.4, 7.2][i], hw = legAt(y);
    for (const side of [1, -1]) {
      const tip = [side * reach, y, 0];
      b.strut([side * hw, y, 0.9], tip, r * 0.9, mat); b.strut([side * hw, y, -0.9], tip, r * 0.9, mat);
      b.strut([side * hw, y + 2.2, 0], tip, r * 0.7, mat);
      // suspension insulator string (hangs 3.4 m from 0.2 m under the arm to the clamp)
      if (string) b.merge(string, _hang.makeTranslation(tip[0], y - 0.2, 0).multiply(_hangR).multiply(_hangS.makeScale(1.2, 1.2, 1.2)));
      else insulator(b, tip[0], y - 3.6, 0, 3.4, 0.16, MAT.polymer, { sheds: 12 });
      tips.push([tip[0], y - 3.8, 0]);
    }
  });
  // shield wire peaks
  for (const side of [1, -1]) b.strut([side * topW / 2, H, 0], [side * 2.4, H + 3, 0], r, mat);
  tips.push([2.4, H + 3, 0], [-2.4, H + 3, 0]);
  return tips;
}

// Sagging wire between two points, as a polyline (for a Line or a Flow).
export function catenary(a, b, sag, n = 24) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]);
  }
  return pts;
}
export function wires(polylines, color = 0x2a2e33, opacity = 0.9) {
  const pos = [];
  for (const pl of polylines) for (let i = 0; i < pl.length - 1; i++) pos.push(...pl[i], ...pl[i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}

// ---------- canvas textures ----------
// Texture filtering at grazing angles (render-quality.js): stage.js raises it to the GPU's maximum on desktop.
export { TEX, setTextureAnisotropy };
export function canvasTex(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = TEX.anisotropy;
  return t;
}
export const texMat = (tex, { rough = 0.7, metal = 0.1, emissive = null, emissiveIntensity = 1 } = {}) => new THREE.MeshStandardMaterial({
  map: tex, roughness: rough, metalness: metal, ...(emissive ? { emissive: 0xffffff, emissiveMap: emissive, emissiveIntensity } : {}),
});

// A standalone mesh (used for textured faces the merger would strip UVs from).
export function plane(w, h, mat, x, y, z, rx = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true; return m;
}

// ---------- sky dome ----------
export function sky(top = '#0b1424', mid = '#1d2c44', horizon = '#c98a5a', radius = 5000) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, hor: { value: new THREE.Color(horizon) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h < 0.0 ? hor * 0.35 : mix(hor, mid, smoothstep(0.0, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.7, h)); gl_FragColor = vec4(c, 1.0); }',
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat);
  m.renderOrder = -1; return m;
}

// A flat text label that always faces the camera. h = height in world units.
export function textSprite(text, color = '#e8ecf2', h = 1) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = '600 44px "IBM Plex Mono", ui-monospace, monospace';
  g.font = font; const w = Math.ceil(g.measureText(text).width) + 36; c.width = w; c.height = 72;
  g.font = font; g.fillStyle = 'rgba(10,14,20,0.82)'; g.beginPath(); g.roundRect(2, 4, w - 4, 64, 14); g.fill();
  g.strokeStyle = color; g.globalAlpha = 0.75; g.lineWidth = 2.5; g.stroke(); g.globalAlpha = 1;
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 18, 37);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(w / 72 * h, h, 1); s.renderOrder = 10; return s;
}

// A person for scale: 1.75 m, standing, facing local +z. Dark work clothes under a hi-vis vest with a
// retro-reflective band, arms at the sides with a slight bend, boots and a brimmed hard hat, so the figure
// reads as a person rather than a colored peg at the 5-20 m distances the part cameras use.
// Only shapes the site construction library carries (box, cylinder, its 1.3:1.85 taper, sphere, dome).
const PERSON = {
  shirt: std(0x1d2a3a, 0.85), trousers: std(0x23262b, 0.9), boots: std(0x15130f, 0.8),
  vest: std(0xb7c43c, 0.6), band: std(0x9ea3a6, 0.35, 0.3), hat: std(0xe6e3d8, 0.45),
};
const _taper = new THREE.CylinderGeometry(1.3 / 1.85, 1, 1, 10, 1);
export function person(b, x, z, ry = 0, y0 = 0, vest = PERSON.vest) {      // vest null: plain work clothes, bare head
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (dx, y, dz) => [x + dx * c + dz * s, y0 + y, z - dx * s + dz * c];
  const limb = (a, e, r, m) => b.strut(P(...a), P(...e), r, m, 8);
  for (const side of [-1, 1]) {
    limb([side * 0.1, 0.93, 0], [side * 0.105, 0.5, 0.025], 0.072, PERSON.trousers);
    limb([side * 0.105, 0.5, 0.025], [side * 0.11, 0.1, 0], 0.06, PERSON.trousers);
    b.box(0.12, 0.11, 0.27, PERSON.boots, ...P(side * 0.11, 0.055, 0.04), ry);
    // arms hang a little away from the body, elbows slightly bent forward
    limb([side * 0.215, 1.43, 0], [side * 0.255, 1.15, -0.01], 0.05, PERSON.shirt);
    limb([side * 0.255, 1.15, -0.01], [side * 0.25, 0.9, 0.07], 0.043, PERSON.shirt);
    b.add(new THREE.SphereGeometry(0.047, 8, 6), MAT.skin, ...P(side * 0.25, 0.87, 0.075));
  }
  b.box(0.34, 0.16, 0.2, PERSON.trousers, ...P(0, 0.92, 0), ry);
  // torso: a flattened taper, wide at the shoulders; the vest is a slightly larger shell over it
  b.add(_taper, PERSON.shirt, ...P(0, 1.21, 0), Math.PI, -ry, 0, 0.215, 0.56, 0.13);
  if (vest) {
    b.add(_taper, vest, ...P(0, 1.25, 0), Math.PI, -ry, 0, 0.228, 0.44, 0.142);
    b.add(_taper, PERSON.band, ...P(0, 1.12, 0), Math.PI, -ry, 0, 0.215, 0.05, 0.14);
  }
  b.cyl(0.048, 0.1, MAT.skin, ...P(0, 1.52, 0), 8);
  b.add(new THREE.SphereGeometry(0.1, 12, 10), MAT.skin, ...P(0, 1.63, 0), 0, ry, 0, 1, 1.15, 1.05);
  b.add(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), vest ? PERSON.hat : PERSON.boots, ...P(0, vest ? 1.675 : 1.66, vest ? 0.005 : -0.012), 0, ry, 0, 1, 0.8, 1.08);
  if (vest) b.cyl(0.155, 0.016, PERSON.hat, ...P(0, 1.68, 0.02), 14);
  return b;
}

// ---------- spinning fans: one instanced mesh per scene, turned every frame ----------
// items: { p: [x, y, z], axis: 'x' | 'y' | 'z', r } in world units. Blades sit in the plane across the axis.
export function spinners(items, mat = MAT.darkSteel, { blades = 5, speed = 5 } = {}) {
  const parts = [];
  for (let i = 0; i < blades; i++) { const b = new THREE.BoxGeometry(0.92, 0.05, 0.24); b.translate(0.5, 0, 0); b.rotateX(0.35); b.rotateY(i * Math.PI * 2 / blades); parts.push(b); }
  parts.push(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12));
  const geo = mergeGeometries(parts.map(g => g.toNonIndexed()));
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  m.castShadow = false; m.receiveShadow = true;
  const base = { y: new THREE.Quaternion(), x: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), z: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)) };
  const spin = new THREE.Quaternion(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), M4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  const phase = items.map((_, i) => (i * 2.399) % (Math.PI * 2)), rate = items.map((_, i) => speed * (0.85 + ((i * 0.618) % 1) * 0.3));
  const update = t => {
    items.forEach((it, i) => {
      spin.setFromAxisAngle(up, t * rate[i] + phase[i]);
      q.copy(base[it.axis || 'y']).multiply(spin);
      M4.compose(p.set(...it.p), q, s.set(it.r, it.r, it.r)); m.setMatrixAt(i, M4);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh: m, update };
}
