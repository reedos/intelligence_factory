// The Scale across map's lines: the real transmission grid of 220 kV and up, state and country borders, and the coast.
// They were three channels of the ground picture, 1.5 km a pixel, and from a campus view every one was a staircase
// (close-up review L0.9, 12/25/2026). They are vectors now (tools/across-lines.py, from the same public sources), drawn
// a set width on screen with a soft edge, so they stay thin and smooth at every distance.
//
// One draw call for all, and one before it for the rivers' dark beds: a quad a segment. Each keeps the brighter of itself and what is under it (max blending), so two
// lines meeting, or a line crossing a town, never add up to a bright dot. A river needs its bed drawn dark first, or a
// city's lights shine through it and it stops at one side of the city and starts at the other.
import * as THREE from 'three';

// width in CSS pixels; gain on the color; `near` is the share left close in, where the campus's own lines are the
// subject, full by `far` km from the camera
export const LINES = {
  power: { color: [0.62, 0.45, 1.0], gain: 0.16, width: 1.2, nearAmt: 0.4 },
  border: { color: [0.55, 0.6, 0.72], gain: 0.11, width: 1.1, nearAmt: 0.45 },
  coast: { color: [0.42, 0.52, 0.72], gain: 0.05, width: 1.0, nearAmt: 0.5 },
  // close in only: the ground's picture holds the rivers at 1.5 km a pixel, enough from afar. Flat dark water, wider and narrower by turns, thin
  // toward its source (over `source` km), soft at the banks. A bright middle in a wider dark bed read as a raised pipe (outside review, 12/27/2026),
  // so the water's faint light is even from bank to bank and the bed is hardly wider than it
  river: { color: [0.10, 0.17, 0.26], gain: 0.085, width: 1.1, nearAmt: 1, km: 0.9, source: 110 },
  bed: { color: [0.0022, 0.0042, 0.0085], alpha: 0.94, width: 1.8, wider: 1.12 },
  near: 200, far: 900, haze: [1300, 4500],
};
const KINDS = ['power', 'border', 'coast', 'river'];

let ready = null, data = null;
export function parseLines(buffer) {
  const v = new DataView(buffer);
  if (v.getUint32(0) !== 0x49464c31) return null;                    // 'IFL1'
  const n = v.getUint32(4, true), points = v.getUint32(8, true), xz = new Int16Array(buffer, 12 + 4 * n, 2 * points);
  const lines = [];
  for (let i = 0, at = 0; i < n; i++) {
    const count = v.getUint16(12 + 4 * i, true);
    const kind = v.getUint8(14 + 4 * i);                              // +16, +32: its first or last point is a river's source
    lines.push({ at, count, kind: kind & 15, source: [!!(kind & 16), !!(kind & 32)], strength: v.getUint8(15 + 4 * i) });
    at += count;
  }
  return { lines, xz };
}
// a file that fails to load leaves the map without its lines
export function preloadAcrossLines() {
  return ready ||= typeof document === 'undefined' ? Promise.resolve(false)
    : fetch(`${import.meta.env?.BASE_URL || '/'}textures/across/lines.bin?v=5`)
      .then(r => r.ok ? r.arrayBuffer() : null).then(b => { data = b && parseLines(b); return !!data; }).catch(() => false);
}

const VERTEX = /* glsl */`
attribute vec4 aSeg;          // the segment's two ends over the ground, -1 to 1
attribute vec4 aKind;         // 0 power, 1 border, 2 coast, 3 river; strength; a river's share of its width at each end (a border's: 0 where a river runs along it)
uniform vec4 uExtent;         // centre x, z; half width, depth (km)
uniform vec2 uView; uniform float uPixel; uniform vec4 uWidth; uniform float uRiverKm; uniform vec4 uFade;
#ifdef BED
uniform vec2 uBedWidth;
#endif
float wander(vec3 p) { return 1.0 + 0.24 * sin(p.x * 0.11 + p.z * 0.07) + 0.2 * sin(p.z * 0.17 - p.x * 0.05 + 1.7); }
varying float vAcross; varying float vHalf; varying vec3 vPos; varying vec2 vKind; varying float vDry;
void main() {
  vec3 a = vec3(uExtent.x + aSeg.x * uExtent.z, 0.05, uExtent.y + aSeg.y * uExtent.w);
  vec3 b = vec3(uExtent.x + aSeg.z * uExtent.z, 0.05, uExtent.y + aSeg.w * uExtent.w);
  if (aKind.x > 2.5 && min(distance(cameraPosition, a), distance(cameraPosition, b)) > uFade.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }      // rivers are close work
  vec4 ca = projectionMatrix * viewMatrix * vec4(a, 1.0), cb = projectionMatrix * viewMatrix * vec4(b, 1.0);
  // an end behind the camera is brought up to just in front of it, along the segment
  const float NEAR = 1.0;
  if (ca.w < NEAR && cb.w < NEAR) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (ca.w < NEAR) { float t = (NEAR - ca.w) / (cb.w - ca.w); ca = mix(ca, cb, t); a = mix(a, b, t); }
  if (cb.w < NEAR) { float t = (NEAR - cb.w) / (ca.w - cb.w); cb = mix(cb, ca, t); b = mix(b, a, t); }
  vec2 pa = ca.xy / ca.w * uView * 0.5, pb = cb.xy / cb.w * uView * 0.5;
  vec2 along = pb - pa; float len = length(along);
  along = len > 1e-4 ? along / len : vec2(1.0, 0.0);
  vHalf = 0.5 * uPixel * (aKind.x < 0.5 ? uWidth.x : aKind.x < 1.5 ? uWidth.y : aKind.x < 2.5 ? uWidth.z : uWidth.w);
  if (aKind.x > 2.5) {                                                                    // a river has a width of its own
    float share = position.x < 0.5 ? aKind.z : aKind.w;
    vHalf = max(vHalf * (0.4 + 0.6 * share), 0.25 * uRiverKm * aKind.y * aKind.y * share * wander(position.x < 0.5 ? a : b) * uView.y * projectionMatrix[1][1] / max(1.0, (position.x < 0.5 ? ca : cb).w));
#ifdef BED
    vHalf = max(vHalf * uBedWidth.y, 0.5 * uPixel * uBedWidth.x);
#endif
  }
  float reach = vHalf + 0.75;
  vAcross = position.y * reach;
  vec4 c = position.x < 0.5 ? ca : cb;
  // half a pixel past each end, so a bend has no notch
  vec2 off = vec2(-along.y, along.x) * vAcross + along * (position.x - 0.5) * vHalf;
  vPos = position.x < 0.5 ? a : b; vKind = aKind.xy; vDry = aKind.x > 0.5 && aKind.x < 1.5 ? (position.x < 0.5 ? aKind.z : aKind.w) : 1.0;
  gl_Position = vec4(c.xy + off * 2.0 / uView * c.w, c.z - 1e-5 * c.w, c.w);
}`;
const FRAGMENT = /* glsl */`
uniform vec4 uPower; uniform vec4 uBorder; uniform vec4 uCoast; uniform vec4 uRiver; uniform vec4 uNearAmt; uniform vec4 uFade;
uniform sampler2D uQuiet; uniform vec4 uExtent;
#ifdef BED
uniform vec4 uBed;
#endif
varying float vAcross; varying float vHalf; varying vec3 vPos; varying vec2 vKind; varying float vDry;
void main() {
  float d = distance(cameraPosition, vPos);
  float far = clamp((d - uFade.x) / (uFade.y - uFade.x), 0.0, 1.0);
  vec4 c = vKind.x < 0.5 ? uPower : vKind.x < 1.5 ? uBorder : vKind.x < 2.5 ? uCoast : uRiver;
  float n = vKind.x < 0.5 ? uNearAmt.x : vKind.x < 1.5 ? uNearAmt.y : vKind.x < 2.5 ? uNearAmt.z : uNearAmt.w;
  float k = clamp(vHalf + 0.5 - abs(vAcross), 0.0, 1.0) * min(1.0, 2.0 * vHalf);
  // a line goes under a plant's yard; a river fades out before it reaches one
  float yard = texture2D(uQuiet, vec2(0.5, 0.5) + vec2(0.5, -0.5) * (vPos.xz - uExtent.xy) / uExtent.zw).r;
  k *= vKind.x > 2.5 ? 1.0 - smoothstep(0.38, 0.49, yard) : 1.0 - smoothstep(0.49, 0.53, yard);
  if (vKind.x > 2.5) k *= mix(1.0, smoothstep(0.0, 0.3, 1.0 - abs(vAcross) / (vHalf + 0.5)), smoothstep(1.0, 3.0, vHalf));      // soft banks, once it is wide enough to have any
#ifdef BED
  // gone before it could draw a black line on a tinted state
  gl_FragColor = vec4(uBed.rgb, uBed.a * min(1.0, k * 1.6) * (1.0 - smoothstep(0.75, 1.9, d / uFade.x))); return;
#endif
  if (vKind.x > 2.5) k *= 0.72 + 0.3 * sin(vPos.x * 0.21 + vPos.z * 0.13) * sin(vPos.z * 0.31 - vPos.x * 0.08);      // moonlight comes and goes along it
  k *= mix(vDry, 1.0, far) * vKind.y * c.a * mix(n, vKind.x > 2.5 ? 0.0 : 1.0, far) * mix(1.0, 0.45, smoothstep(uFade.z, uFade.w, d));
  gl_FragColor = vec4(c.rgb * k, 1.0);
}`;

// `inner` is the ground's extent [x0, x1, z0, z1] in km. A phone leaves out the coast,
// which its picture shows; the grid stays whole, since the legend says 220 kV and up.
export function acrossLines({ inner, mobile = false, quiet = null }) {
  const L = LINES, v4 = k => new THREE.Vector4(...L[k].color, L[k].gain);
  const uniforms = {
    uExtent: { value: new THREE.Vector4((inner[0] + inner[1]) / 2, (inner[2] + inner[3]) / 2, (inner[1] - inner[0]) / 2, (inner[3] - inner[2]) / 2) },
    uView: { value: new THREE.Vector2(1, 1) }, uPixel: { value: 1 },
    uWidth: { value: new THREE.Vector4(...KINDS.map(k => L[k].width)) }, uNearAmt: { value: new THREE.Vector4(...KINDS.map(k => L[k].nearAmt)) },
    uPower: { value: v4('power') }, uBorder: { value: v4('border') }, uCoast: { value: v4('coast') }, uRiver: { value: v4('river') }, uRiverKm: { value: L.river.km },
    uFade: { value: new THREE.Vector4(L.near, L.far, ...L.haze) }, uQuiet: { value: quiet },
    uBed: { value: new THREE.Vector4(...L.bed.color, L.bed.alpha) }, uBedWidth: { value: new THREE.Vector2(L.bed.width, L.bed.wider) },
  };
  const seg = [], kind = [];
  // a state border that runs down a river is not drawn close in: a light line down the middle of dark water made a pipe of it. River points by 4 km cells
  const wet = new Set(), CELL = 4, kx = uniforms.uExtent.value.z / 32767, kz = uniforms.uExtent.value.w / 32767, cell = (x, z) => Math.round(x / CELL) * 4096 + Math.round(z / CELL);
  if (data) for (const l of data.lines) if (l.kind === 3) for (let i = l.at; i < l.at + l.count - 1; i++) {
    const [ax, az, bx, bz] = [data.xz[2 * i] * kx, data.xz[2 * i + 1] * kz, data.xz[2 * i + 2] * kx, data.xz[2 * i + 3] * kz], n = Math.ceil(Math.hypot(bx - ax, bz - az) / CELL) + 1;
    for (let k = 0; k <= n; k++) wet.add(cell(ax + (bx - ax) * k / n, az + (bz - az) * k / n));
  }
  const dry = i => { const x = data.xz[2 * i] * kx, z = data.xz[2 * i + 1] * kz; for (const a of [-2, 0, 2]) for (const b of [-2, 0, 2]) if (wet.has(cell(x + a, z + b))) return 0; return 1; };
  let rivers = 0;                                                             // the last in the file: the beds are drawn from here on
  if (data) for (const l of data.lines) {
    if (mobile && l.kind === 2) continue;
    if (l.kind !== 3) rivers = kind.length / 4 + l.count - 1;
    // how far along the river each point is, for its width toward a source
    const [sx, sz] = [uniforms.uExtent.value.z / 32767, uniforms.uExtent.value.w / 32767], run = [0];
    if (l.kind === 3) for (let i = l.at + 1; i < l.at + l.count; i++) run.push(run[run.length - 1] + Math.hypot((data.xz[2 * i] - data.xz[2 * i - 2]) * sx, (data.xz[2 * i + 1] - data.xz[2 * i - 1]) * sz));
    const share = d => Math.min(1, 0.22 + 0.78 * d / L.river.source), at = i => l.kind === 1 ? dry(i) : l.kind !== 3 ? 1 : Math.min(l.source[0] ? share(run[i - l.at]) : 1, l.source[1] ? share(run[run.length - 1] - run[i - l.at]) : 1);
    for (let i = l.at; i < l.at + l.count - 1; i++) {
      seg.push(data.xz[2 * i], data.xz[2 * i + 1], data.xz[2 * i + 2], data.xz[2 * i + 3]);
      kind.push(l.kind, l.strength / 255, at(i), at(i + 1));
    }
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aSeg', new THREE.InstancedBufferAttribute(new Int16Array(seg), 4, true));
  geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 4));
  geo.instanceCount = kind.length / 4;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    name: 'Scale across map lines', uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }));
  mesh.name = 'Map lines: grid, borders, coast'; mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.raycast = () => {};
  mesh.userData.runtimeOverlay = true;
  const vp = new THREE.Vector4();
  const beds = new THREE.InstancedBufferGeometry(), from = (b, n) => new THREE.InstancedBufferAttribute(b.subarray(n * rivers), n, n === 4 && b instanceof Int16Array);
  beds.setAttribute('position', geo.attributes.position); beds.setIndex(geo.index); beds.setAttribute('aSeg', from(geo.attributes.aSeg.array, 4)); beds.setAttribute('aKind', from(geo.attributes.aKind.array, 4));
  beds.instanceCount = geo.instanceCount - rivers;
  const bed = new THREE.Mesh(beds, new THREE.ShaderMaterial({ name: 'Scale across river beds', uniforms, defines: { BED: 1 }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  bed.name = 'Map lines: river beds'; bed.frustumCulled = false; bed.renderOrder = -1.2; bed.raycast = () => {}; bed.userData.runtimeOverlay = true; bed.visible = beds.instanceCount > 0;
  mesh.onBeforeRender = bed.onBeforeRender = renderer => {
    renderer.getCurrentViewport(vp); uniforms.uView.value.set(vp.z, vp.w); uniforms.uPixel.value = renderer.getPixelRatio();
  };
  return { mesh, bed, uniforms, segments: geo.instanceCount, setGrid(k) { uniforms.uPower.value.w = L.power.gain * k; } };
}
