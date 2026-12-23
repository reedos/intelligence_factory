import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { compute, DEFAULT_SCENARIO } from '../model/engine';
import { SITES } from '../model/sites';

// kit.js draws its shared textures on a canvas as it loads: the modules come in once a stand-in document is up
let campusHorizon: any, campusHorizonPlan: any, campusSkyDome: any, CAMPUS_KEY_LIGHT: number[], campus: any;
beforeAll(async () => {
  const noop = () => undefined;
  const ctx = new Proxy({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (t: string) => ({ width: t.length * 24 }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) } as Record<string, unknown>, { get: (t, k) => k in t ? t[k as string] : noop, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => ctx }) });
  ({ campusHorizon, campusHorizonPlan, campusSkyDome, CAMPUS_KEY_LIGHT } = await import('./campus-atmosphere.js'));
  campus = await import('./campus.js');
}, 30000);
afterAll(() => { vi.unstubAllGlobals(); });

const luminance = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
const horizon = (opts: any = {}) => { const scene = new THREE.Scene(); const mesh = campusHorizon(scene, { reach: 0, ...opts }); return { scene, mesh, plan: mesh.userData.horizon }; };
// the vertices of one strip of the mesh, in the order campusHorizon lays them down (ridges first, then the tree line)
function strips(mesh: any) {
  const plan = mesh.userData.horizon, p = mesh.geometry.attributes.position, c = mesh.geometry.attributes.color, out: any[] = []; let first = 0;
  const read = (rows: number, segments: number) => {
    const base = first, s: any = { rows, segments, at: (i: number, row: number) => new THREE.Vector3().fromBufferAttribute(p, base + i * rows + row), color: (i: number, row: number) => new THREE.Color().fromBufferAttribute(c, base + i * rows + row) };
    first += (segments + 1) * rows; out.push(s); return s;
  };
  for (const R of plan.ridges) read(3, R.segments);
  read(plan.trees.canopy ? 3 : 2, plan.trees.segments);
  expect(first).toBe(p.count);
  return out;
}

describe('the campus horizon: three ridge lines and a tree line in one unlit draw', () => {
  it('keeps the name the stage, the tools and the provenance pass look for, and takes no light, shadow or fog', () => {
    const { scene, mesh } = horizon();
    expect(scene.getObjectByName('Illustrative distant ridgeline')).toBe(mesh);
    expect(scene.children).toHaveLength(1);
    expect(mesh.material.isMeshBasicMaterial).toBe(true);   // a painted backdrop: site-blender-construction.js counts lit meshes only
    expect(mesh.material.fog).toBe(false);
    expect(mesh.material.vertexColors).toBe(true);
    expect(mesh.castShadow).toBe(false);
  });
  it('stands where the old ring stood: nothing inside its inner foot, nothing beyond its outer edge', () => {
    for (const reach of [0, 1400, 2600, 4200]) {
      const { mesh, plan } = horizon({ reach }), p = mesh.geometry.attributes.position;
      expect(plan.radius).toBe(Math.max(3500, reach + 1800));
      expect(plan.inner).toBe(plan.radius - 550); expect(plan.outer).toBe(plan.radius + 700);
      let near = Infinity, far = 0;
      for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); near = Math.min(near, r); far = Math.max(far, r); }
      expect(near).toBeGreaterThanOrEqual(plan.inner - .01);
      expect(near, 'no relief inside 2 km: far trees, towers and the public road stand at y 0').toBeGreaterThan(2000);
      expect(far).toBeLessThanOrEqual(plan.outer + .01);
      // campus.js: the last transmission tower stands at x -2740
      expect(near).toBeGreaterThan(2740 + 150);
    }
  });
  it('is still flat and wide enough for the stage to count it with the surroundings (stage.js clearance map)', () => {
    for (const reach of [0, 2600, 4200]) for (const mobile of [false, true]) {
      const { mesh, plan } = horizon({ reach, mobile });
      const size = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()), across = Math.max(size.x, size.z);
      expect(across).toBeCloseTo(plan.outer * 2, 0);          // as wide as the old ring, so the ground plane's standing is unchanged
      expect(size.y).toBeLessThan(.02 * across);              // stage.js: size.y < 0.02 * across
      expect(size.y).toBeGreaterThan(.012 * across);          // and not so low that the far ridge disappears
    }
  });
  it('layers the ridges: each farther, higher, lighter and bluer than the one in front', () => {
    const { mesh, plan } = horizon(), S = strips(mesh);
    const stats = plan.ridges.map((R: any, n: number) => {
      let radius = 0, height = 0, lum = 0, blue = 0, low = Infinity, high = 0;
      for (let i = 0; i < R.segments; i++) {
        const v = S[n].at(i, 1), c = S[n].color(i, 1);
        radius += Math.hypot(v.x, v.z); height += v.y; lum += luminance(c); blue += c.b; expect(c.b).toBeGreaterThan(c.g); expect(c.b).toBeGreaterThan(c.r);   // blue leads on every ridge, the warm side too
        low = Math.min(low, v.y); high = Math.max(high, v.y);
        expect(S[n].at(i, 0).y).toBeLessThanOrEqual(0); expect(S[n].at(i, 2).y).toBeLessThanOrEqual(0);     // feet in the ground
        expect(Math.hypot(S[n].at(i, 0).x, S[n].at(i, 0).z)).toBeLessThan(Math.hypot(v.x, v.z));           // foot, then crest, then back
        expect(Math.hypot(S[n].at(i, 2).x, S[n].at(i, 2).z)).toBeGreaterThan(Math.hypot(v.x, v.z));
        // paler toward the foot, where the valley haze lies
        expect(luminance(S[n].color(i, 0))).toBeGreaterThan(luminance(c));
      }
      return { radius: radius / R.segments, height: height / R.segments, lum: lum / R.segments, blue: blue / R.segments, low, high };
    });
    expect(stats).toHaveLength(3);
    for (let n = 1; n < 3; n++) {
      expect(stats[n].radius).toBeGreaterThan(stats[n - 1].radius + 250);
      expect(stats[n].height).toBeGreaterThan(stats[n - 1].height + 15);
      expect(stats[n].lum).toBeGreaterThan(stats[n - 1].lum * 1.4);
      expect(stats[n].blue).toBeGreaterThan(stats[n - 1].blue * 1.4);   // more blue in it, as well as more light
    }
    for (const s of stats) { expect(s.low).toBeGreaterThan(15); expect(s.high - s.low).toBeGreaterThan(30); }
  });
  it('gives every outline an irregular shape that closes on itself', () => {
    const { mesh, plan } = horizon(), S = strips(mesh);
    plan.ridges.forEach((R: any, n: number) => {
      const y = Array.from({ length: R.segments + 1 }, (_, i) => S[n].at(i, 1).y);
      expect(y[0]).toBeCloseTo(y[R.segments], 5);                                // no seam
      let peaks = 0, steps = new Set<number>();
      for (let i = 1; i < R.segments; i++) { if (y[i] > y[i - 1] && y[i] >= y[i + 1]) peaks++; steps.add(Math.round((y[i] - y[i - 1]) * 50)); }
      // three sines (the old outline: 5, 11 and 23 cycles) have at most 23 crests; noise has many more, and no repeat
      expect(peaks).toBeGreaterThan(40);
      expect(steps.size).toBeGreaterThan(R.segments / 12);
      // no spike: neighboring vertices differ by a small part of the ridge's height
      for (let i = 1; i <= R.segments; i++) expect(Math.abs(y[i] - y[i - 1])).toBeLessThan((R.high - R.low) * .2);
    });
  });
  it('draws a dark tree line at the foot of the nearest ridge, with open stretches and a gap for the transmission corridor', () => {
    const { mesh, plan } = horizon(), S = strips(mesh), T = S[3], n = plan.trees.segments;
    let wooded = 0, tallest = 0, darkest = 1;
    for (let i = 0; i < n; i++) {
      const top = T.at(i, 1), r = Math.hypot(top.x, top.z);
      expect(r).toBeGreaterThanOrEqual(plan.inner); expect(r).toBeLessThan(plan.radius + plan.ridges[0].crest);
      if (top.y > 3) { wooded++; darkest = Math.min(darkest, luminance(T.color(i, 1))); }
      tallest = Math.max(tallest, top.y);
      // the corridor: the line leaves west along z = -150
      if (top.x < 0 && Math.abs(top.z + 150) < 60) expect(top.y, 'tree line cut for the transmission corridor').toBeLessThan(.5);
    }
    expect(wooded / n).toBeGreaterThan(.3); expect(wooded / n).toBeLessThan(.8);
    expect(tallest).toBeGreaterThan(14); expect(tallest).toBeLessThan(32);
    // darker than the hillside behind it reads at its foot, and green, not black
    const tree = T.color(Math.floor(n / 3), 1);
    expect(tree.g).toBeGreaterThan(tree.r);
    expect(luminance(tree)).toBeLessThan(luminance(S[0].color(0, 0)));
  });
  it('lays no face flat on the ground plane (tools/coplanar.mjs: it would fight the ground for the same pixels)', () => {
    for (const mobile of [false, true]) {
      const { mesh } = horizon({ mobile }), p = mesh.geometry.attributes.position, ix = mesh.geometry.index;
      let flat = 0;
      for (let t = 0; t < ix.count; t += 3) if ([0, 1, 2].every(k => Math.abs(p.getY(ix.getX(t + k))) < .05)) flat++;
      expect(flat).toBe(0);
    }
  });
  it('stays inside the sky and horizon budget, with a lighter version for phones', () => {
    const desktop = horizon().mesh.geometry.index.count / 3, phone = horizon({ mobile: true }).mesh.geometry.index.count / 3;
    expect(desktop).toBeLessThanOrEqual(20000);   // build plan: sky and horizon at most +20,000 triangles
    expect(phone).toBeLessThanOrEqual(8000);
    expect(phone).toBeLessThan(desktop / 2);
  });
  it('is the same every time it is built', () => {
    const a = horizon().mesh.geometry.attributes.position.array, b = horizon().mesh.geometry.attributes.position.array;
    expect(Array.from(a.slice(0, 600))).toEqual(Array.from(b.slice(0, 600)));
    expect(campusHorizonPlan({ reach: 0 })).toEqual(campusHorizonPlan({ reach: 0 }));
  });
});

describe('the campus sky', () => {
  it('stays a named sphere with a radius, behind everything, drawn round the camera', () => {
    const sky = campusSkyDome({ radius: 6100 });
    expect(sky.name).toBe('Campus sky');
    expect(sky.geometry.type).toBe('SphereGeometry');
    expect(sky.geometry.parameters.radius).toBe(6100);
    expect(sky.renderOrder).toBe(-1);
    expect(sky.frustumCulled).toBe(false);
    expect(sky.material.side).toBe(THREE.BackSide);
    expect(sky.material.depthWrite).toBe(false);
    expect(sky.material.fog).toBe(false);
    // the vertex shader takes directions only: the mesh's place does not matter, so the camera cannot leave the dome
    expect(sky.material.vertexShader).toContain('mat3(viewMatrix)');
    expect(sky.material.vertexShader).not.toContain('modelViewMatrix');
  });
  it('keeps the blue-hour gradient and puts the glow on the key light\'s side', () => {
    const sky = campusSkyDome(), u = sky.material.uniforms;
    expect(u.top.value.getHexString()).toBe('081a3b'); expect(u.mid.value.getHexString()).toBe('254675'); expect(u.hor.value.getHexString()).toBe('9b807a');
    // the gradient's rule is the shared sky's (kit.js): horizon to mid by 0.18, mid to top by 0.7
    expect(sky.material.fragmentShader).toContain('mix(hor, mid, smoothstep(0.0, 0.18, g))');
    expect(sky.material.fragmentShader).toContain('mix(c, top, smoothstep(0.18, 0.7, g))');
    const [x, , z] = CAMPUS_KEY_LIGHT, l = Math.hypot(x, z);
    expect(u.sun.value.x).toBeCloseTo(x / l, 6); expect(u.sun.value.y).toBeCloseTo(z / l, 6);
    expect(u.sun.value.x).toBeLessThan(0); expect(u.sun.value.y).toBeGreaterThan(0);   // toward -x and +z
    // warm: more red than blue
    expect(u.glow.value.r).toBeGreaterThan(u.glow.value.b * 3);
  });
  it('climbs its gradient with the camera, as the old dome on the ground did, so the opening view keeps its tone', () => {
    // The old dome stood at the origin: a level sight line from a camera y meters up met it at height y, where the
    // gradient was y / radius of the way up. The new one is painted by view direction, so it adds that share itself.
    const sky = campusSkyDome({ radius: 5000 }), f = sky.material.fragmentShader;
    expect(sky.material.uniforms.domeR.value).toBe(5000);
    expect(campusSkyDome({ radius: 9000 }).material.uniforms.domeR.value).toBe(9000);
    expect(f).toContain('float g = up + clamp(cameraPosition.y / domeR, 0.0, 0.3)');
    // only the gradient climbs: the glow, the cloud and the stars stay tied to the real horizon
    expect(f).toContain('exp(-up * 12.0)'); expect(f).toContain('exp(-up * 18.0)');
    expect(f).toContain('smoothstep(0.012, 0.05, up)');
  });
  it('keeps the glow a low accent, not a wash over the sky', () => {
    // With a wide wash of .26 falling off at exp(-7.5 up) the whole western sky went pink and the opening view
    // changed tone (12/22/2026). Six degrees up (up = 0.1) the wash now adds under 5 percent of the glow color.
    const u = campusSkyDome().material.uniforms;
    expect(u.glowK.value.x).toBeLessThanOrEqual(.14);
    expect(u.glowK.value.x * Math.exp(-.1 * 12)).toBeLessThan(.05);
    expect(u.glowK.value.y).toBeGreaterThan(u.glowK.value.x);   // the core, close to the light's bearing, leads
    // the lit cloud is a muted rose, not a saturated salmon: its red is under two and a half times its blue
    expect(u.cloudLit.value.r).toBeLessThan(u.cloudLit.value.b * 2.5);
  });
  it('never reaches the campus look\'s bloom threshold', () => {
    const u = campusSkyDome().material.uniforms;
    // brightest sky: the horizon on the light's side, both glow terms at full strength; and the lit cloud
    const peak = u.hor.value.clone().add(u.glow.value.clone().multiplyScalar(u.glowK.value.x + u.glowK.value.y));
    expect(luminance(peak)).toBeLessThan(1.4 * .6);
    expect(Math.max(peak.r, peak.g, peak.b)).toBeLessThan(1.4);
    expect(luminance(u.cloudLit.value)).toBeLessThan(1.4 * .6);
  });
  it('guards every term that could be undefined (one bad pixel would spread through the bloom)', () => {
    const f = campusSkyDome().material.fragmentShader;
    expect(f).toContain('clamp(0.5 + 0.5 * dot(d.xz, sun) * inversesqrt(len2), 0.0, 1.0)');   // pow() below takes it
    expect(f).toContain('max(dot(d.xz, d.xz), 1e-6)');
    expect(f).toMatch(/atan\(d\.z, abs\(d\.x\) < 1e-5 \? 1e-5 : d\.x\)/);
    // smoothstep with its edges the wrong way round is undefined: every call here has a lower first edge
    for (const m of f.matchAll(/smoothstep\(([^,]+),([^,]+),/g)) {
      const a = Number(m[1]), b = Number(m[2]);
      if (!Number.isNaN(a) && !Number.isNaN(b)) expect(a, m[0]).toBeLessThan(b);
    }
  });
  it('gives a phone the cheap version: no stars and one noise read', () => {
    const phone = campusSkyDome({ mobile: true }), desktop = campusSkyDome();
    expect(phone.material.defines.SKY_LITE).toBe(1); expect(desktop.material.defines.SKY_LITE).toBeUndefined();
    const f = desktop.material.fragmentShader, lite = (src: string) => {
      // what is left of the shader with SKY_LITE defined
      const out: string[] = []; let keep = [true];
      for (const line of src.split('\n')) {
        const t = line.trim();
        if (t.startsWith('#ifdef SKY_LITE')) keep.push(true); else if (t.startsWith('#ifndef SKY_LITE')) keep.push(false);
        else if (t.startsWith('#else')) keep[keep.length - 1] = !keep[keep.length - 1]; else if (t.startsWith('#endif')) keep.pop();
        else if (keep.every(Boolean)) out.push(line);
      }
      return out.join('\n');
    };
    expect(f.match(/textureGrad\(/g)).toHaveLength(2);
    expect(lite(f).match(/textureGrad\(/g)).toHaveLength(1);
    expect(f).toContain('star'); expect(lite(f)).not.toContain('star');
    expect(lite(f)).not.toContain('fwidth');
    // an upright phone shows about twice the height of sky a desktop does, so its cloud is thinner still
    expect(lite(f)).toMatch(/cover \*= 0\.\d+;/);
  });
  it('makes its cloud from one small tile of its own noise, and drifts only when told to', () => {
    const sky = campusSkyDome(), tex = sky.material.uniforms.noise.value;
    expect(tex.isDataTexture).toBe(true);
    expect(tex.image.width).toBe(128); expect(tex.image.height).toBe(128);
    expect(tex.wrapS).toBe(THREE.RepeatWrapping); expect(tex.wrapT).toBe(THREE.RepeatWrapping);
    const d = tex.image.data; let lo = 255, hi = 0, sum = 0; for (const v of d) { lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; }
    expect(lo).toBe(0); expect(hi).toBe(255); expect(sum / d.length).toBeGreaterThan(90); expect(sum / d.length).toBeLessThan(165);
    // it wraps: the last column is as close to the first as any neighbors are
    let seam = 0, inner = 0; for (let y = 0; y < 128; y++) { seam += Math.abs(d[y * 128] - d[y * 128 + 127]); inner += Math.abs(d[y * 128 + 64] - d[y * 128 + 63]); }
    expect(seam).toBeLessThan(inner * 3);
    expect(campusSkyDome().material.uniforms.noise.value).toBe(tex);   // one texture for every sky built
    expect(sky.material.uniforms.time.value).toBe(0);
    sky.userData.drift(12.5); expect(sky.material.uniforms.time.value).toBe(12.5);
    // the bands close round the compass: whole tiles in a full turn, for both layers
    const k = 0.477465 * 2 * Math.PI; expect(k).toBeCloseTo(3, 4); expect(k * 2.333333).toBeCloseTo(7, 4);
    expect(sky.material.fragmentShader).toContain('bearing * 0.477465'); expect(sky.material.fragmentShader).toContain('vec2(2.333333, 1.9)');
  });
});

describe('the far ground beyond the last ridge is lost in the haze of the sky', () => {
  const build = (opts: any = {}) => { const scene = new THREE.Scene(), sky = campusSkyDome({ mobile: !!opts.mobile }); const mesh = campusHorizon(scene, { reach: 0, sky, ...opts }); return { scene, sky, mesh, veil: mesh.userData.veil }; };
  it('lays one flat sheet in the paint of the sky from behind the last crest to the square edge of the ground', () => {
    for (const mobile of [false, true]) {
      const { scene, sky, mesh, veil } = build({ mobile }), plan = mesh.userData.horizon, p = veil.geometry.attributes.position;
      expect(scene.getObjectByName('Far ground lost in haze')).toBe(veil);
      expect(scene.children).toHaveLength(2);                       // the ridges and the sheet: one draw each
      expect(veil.geometry.index.count / 3).toBe(192);
      const far = plan.ridges[plan.ridges.length - 1]; let near = Infinity, reachX = 0, reachZ = 0;
      for (let i = 0; i < p.count; i++) {
        const r = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i);
        // well clear of the ground plane at y 0 at any distance: 20 m at its inner edge, more farther out
        expect(y).toBeGreaterThanOrEqual(20); expect(y).toBeLessThan(90);
        // and below the sight line over the lowest crest of the last ridge from the middle of the campus, so from
        // the ground it is always behind the ridges
        expect(y / r).toBeLessThan(far.low * plan.k / (plan.radius + far.crest + far.wander) * .8);
        near = Math.min(near, r); reachX = Math.max(reachX, Math.abs(p.getX(i))); reachZ = Math.max(reachZ, Math.abs(p.getZ(i)));
      }
      // its inner edge is inside the last ridge's back slope even where that ridge is lowest and its crest nearest
      expect(20).toBeLessThan(far.low * plan.k * (far.back - (far.crest + far.wander + 30)) / (far.back - (far.crest - far.wander)));
      // it starts behind the farthest crest (never in front of a ridge) and inside that ridge's back slope
      expect(near).toBeGreaterThan(plan.radius + far.crest + far.wander);
      expect(near).toBeLessThan(plan.radius + far.back);
      // it ends at the ground's edge (campus.js: a 9,000 m square): no wider, so the level's width is unchanged
      expect(reachX).toBeCloseTo(4500, 3); expect(reachZ).toBeCloseTo(4500, 3);
      // the four corners of the ground are covered
      const corners = new Set<string>(); for (let i = 0; i < p.count; i++) if (Math.abs(Math.abs(p.getX(i)) - 4500) < .01 && Math.abs(Math.abs(p.getZ(i)) - 4500) < .01) corners.add(`${Math.sign(p.getX(i))},${Math.sign(p.getZ(i))}`);
      expect(corners.size).toBe(4);
      // the sky's shader and the sky's own uniform values, read by the direction from the camera to the surface
      const m = veil.material, s = sky.material;
      expect(m.fragmentShader).toBe(s.fragmentShader);
      for (const k of Object.keys(s.uniforms)) expect(m.uniforms[k], k).toBe(s.uniforms[k]);
      expect(!!m.defines.SKY_LITE).toBe(mobile);
      expect(m.vertexShader).toContain('w.xyz - cameraPosition');
      expect(m.fog).toBe(false); expect(m.depthWrite).toBe(true); expect(m.side).toBe(THREE.DoubleSide);
      // no polygon offset: seen edge on, an offset pulled the sheet through the ridges in front of it (a pale line
      // along the foot of the hills from a camera 3 m up, 12/22/2026). Its height does the work.
      expect(m.polygonOffset).toBe(false);
      // a decal on the ground: the clearance map and the provenance pass leave it out, and it casts no shadow
      expect(veil.userData.printed).toBe(true); expect(veil.castShadow).toBe(false);
      expect(m.isMeshStandardMaterial).toBeFalsy();
    }
  });
  it('is left out where the ridges stand beyond the square of the ground, and when no sky is given', () => {
    expect(build({ reach: 6000 }).veil).toBeUndefined();            // ring radius 7,800: nothing of the square lies beyond it
    const scene = new THREE.Scene(); expect(campusHorizon(scene, { reach: 0 }).userData.veil).toBeUndefined();
    expect(scene.children).toHaveLength(1);
    // on a ring that crosses the square only the corners are covered, and nothing reaches past the square or the ridges' own outer edge
    const { veil, mesh } = build({ reach: 2600 }), p = veil.geometry.attributes.position, edge = mesh.userData.horizon.outer;
    for (let i = 0; i < p.count; i++) { expect(Math.abs(p.getX(i))).toBeLessThanOrEqual(edge); expect(Math.abs(p.getZ(i))).toBeLessThanOrEqual(edge); }
  });
});

describe('the pools of light under the site\u2019s lamps', () => {
  const fixtures = [{ p: [0, 10, 0], w: 1.3 }, { p: [50, 10, 0], w: 1.3, spill: 34 }, { p: [0, 14, 80], w: 2, spill: 58, ground: 0.42 }];
  const at = (mesh: any, y: number) => { const camera = new THREE.PerspectiveCamera(); camera.position.set(0, y, 0); mesh.onBeforeRender(null, null, camera); };
  it('glow from the air as they always have, and on a phone at every height', async () => {
    const { campusLightPools, LIGHT_POOLS } = await import('./campus-atmosphere.js');
    const scene = new THREE.Scene(), { mesh, lit } = campusLightPools(scene, fixtures, { mobile: true });
    expect(lit).toBeNull(); expect(scene.children).toEqual([mesh]);
    expect(mesh.name).toBe('Approximate warm spill from site fixtures'); expect(mesh.count).toBe(3);
    expect([mesh.material.blending, mesh.material.opacity, mesh.material.depthWrite]).toEqual([THREE.AdditiveBlending, 0.4, false]);
    expect(LIGHT_POOLS.opacity).toBe(0.4);
    // a desktop from the air: the same glow, and the second drawing is not drawn at all
    const desk = new THREE.Scene(), pools: any = campusLightPools(desk, fixtures);
    for (const y of [LIGHT_POOLS.air[1], 274, 900]) { at(pools.mesh, y); expect(pools.mesh.material.opacity).toBe(0.4); expect(pools.lit.parent.visible).toBe(false); expect(pools.lit.material.opacity).toBe(0); }
    expect(LIGHT_POOLS.air[1]).toBeLessThan(100);
  });
  it('light the ground\u2019s own colour for a camera near the ground: lit grass stays green, lit asphalt stays asphalt', async () => {
    const { campusLightPools, LIGHT_POOLS } = await import('./campus-atmosphere.js');
    const scene = new THREE.Scene(), { mesh, lit }: any = campusLightPools(scene, fixtures), m = lit.material;
    expect(lit.name).toBe('Warm light on the ground under site fixtures');
    // the picture times (1 + pool): a multiply that only ever brightens, and writes no depth
    expect([m.blending, m.blendSrc, m.blendDst, m.blendEquation]).toEqual([THREE.CustomBlending, THREE.DstColorFactor, THREE.OneFactor, THREE.AddEquation]);
    expect([m.depthWrite, m.transparent, m.premultipliedAlpha, m.toneMapped]).toEqual([false, true, true, false]);
    expect(m.color.r).toBeGreaterThan(m.color.b);                     // warm
    // the same pools in the same places
    expect(lit.instanceMatrix).toBe(mesh.instanceMatrix); expect(lit.geometry).toBe(mesh.geometry); expect(lit.count).toBe(mesh.count);
    // at eye level most of the glow gives way to it
    at(mesh, 1.7);
    expect(mesh.material.opacity).toBeCloseTo(0.4 * LIGHT_POOLS.glowNearGround, 6); expect(m.opacity).toBe(1); expect(lit.parent.visible).toBe(true);
    // and the two cross over smoothly between the two heights
    at(mesh, (LIGHT_POOLS.air[0] + LIGHT_POOLS.air[1]) / 2);
    expect(m.opacity).toBeCloseTo(0.5, 6); expect(mesh.material.opacity).toBeGreaterThan(0.4 * LIGHT_POOLS.glowNearGround); expect(mesh.material.opacity).toBeLessThan(0.4);
    // the stage's depth passes hide and show the meshes themselves: the choice is on a holder they never touch
    const { withHardwareDepth } = await import('../app/hardware-depth.js');
    at(mesh, 274); expect(lit.parent.visible).toBe(false);
    withHardwareDepth(scene, () => undefined);
    expect(lit.parent.visible).toBe(false); expect(lit.visible).toBe(true); expect(mesh.visible).toBe(true);
  });
  // 12/23/2026 (the second round): asphalt right under a lamp was close to orange at 1 m
  it('are about a third less amber near the ground, and exactly as they were from 40 m up', async () => {
    const { campusLightPools, LIGHT_POOLS } = await import('./campus-atmosphere.js');
    const { mesh, lit }: any = campusLightPools(new THREE.Scene(), fixtures), warmth = () => lit.material.color.r / lit.material.color.b;
    at(mesh, 40); const warm = warmth();
    expect(lit.material.color.toArray().map((v: number) => +v.toFixed(6))).toEqual(LIGHT_POOLS.gain); expect(mesh.material.color.toArray()).toEqual([1, 1, 1]);
    at(mesh, 1.7);
    // the gain itself is cooler and the amber film over the ground is gone, so the gain is about twice what it was: at
    // the old gain the pools came out half as bright as before and hardly showed on asphalt (campus-ground-level/R2-A.md)
    expect(warmth() / warm).toBeLessThan(.95); expect(warmth() / warm).toBeGreaterThan(.6); expect(mesh.material.opacity).toBe(0);
    const light = (c: number[]) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    expect(light(lit.material.color.toArray()) / light(LIGHT_POOLS.gain)).toBeGreaterThan(1.7);
  });
  it('lie under the lit strips too, near the ground and nowhere else', async () => {
    const { campusLightPools } = await import('./campus-atmosphere.js');
    let near = 0; const scene = new THREE.Scene(), { mesh, strips }: any = campusLightPools(scene, fixtures, { strips: [{ a: [0, 5, 0], run: [30, 0, 0] }], near: () => near } as any);
    at(mesh, 274); expect(strips.parent.visible).toBe(false);
    near = 1; at(mesh, 1.7); expect(strips.parent.visible).toBe(true); expect(strips.material.opacity).toBeGreaterThan(0);
    strips.geometry.computeBoundingBox(); const b = strips.geometry.boundingBox;
    expect(b.min.x).toBeLessThan(0); expect(b.max.x).toBeGreaterThan(30); expect(b.max.y).toBeLessThan(.5);
  });
  it('lie on the ground itself once it has been read, and the flat sheets keep the grass blades alone', async () => {
    const { campusLightPools, LIGHT_POOLS } = await import('./campus-atmosphere.js'), { campusGrounding } = await import('./campus-grounding.js');
    const scene = new THREE.Scene(), flat = (w: number, d: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial()); m.position.set(x, y, z); scene.add(m); };
    flat(400, 400, 0, 0, 0); flat(8, 60, 8, .27, 0);
    (scene.children[0] as any).material.color.set(0x111111);          // dark ground, a light kerb, and a line of white road paint
    flat(1, 60, 4, .3, 0); (scene.children[1] as any).material.color.set(0xaaaaaa); (scene.children[2] as any).material.color.set(0xe8e6e0);
    const pools: any = campusLightPools(scene, fixtures, { strips: [{ a: [0, 5, 0], run: [30, 0, 0] }], near: () => 1 } as any);
    const shade: any = campusGrounding(scene, { pools } as any);
    for (let i = 0; i < 200 && !pools.laid; i++) shade.update(i);
    const at2 = pools.laid.lamps.geometry.attributes.position, uv = pools.laid.lamps.geometry.attributes.uv, heights = new Set<number>();
    for (let i = 0; i < at2.count; i++) { heights.add(+at2.getY(i).toFixed(2)); for (const v of [uv.getX(i), uv.getY(i)]) { expect(v).toBeGreaterThan(-1e-4); expect(v).toBeLessThan(1 + 1e-4); } }
    expect([...heights].sort()).toEqual([0, .27, .3]);                // on the terrain, the kerb and the paint, and nowhere between
    // a pale surface takes less of the pool than a dark one, so white paint under a strip does not reach the bloom
    const tone = pools.laid.lamps.geometry.attributes.color, takes = (y: number) => { for (let i = 0; i < at2.count; i++) if (Math.abs(at2.getY(i) - y) < .01) return tone.getX(i); return NaN; };
    expect(takes(0)).toBeGreaterThan(.9); expect(takes(.3)).toBeLessThan(.2);
    const seen = (target: any) => { const c = new THREE.PerspectiveCamera(); c.position.set(0, 1.7, 0); mesh2.onBeforeRender({ getRenderTarget: () => target }, null, c); return [pools.laid.lamps.visible, pools.laid.long.visible, pools.laid.fill.visible]; }, mesh2 = pools.mesh;
    expect(seen({ stencilBuffer: true })).toEqual([true, true, true]); expect(seen({ stencilBuffer: false })).toEqual([false, false, false]);
    // the strips' own soft light is by how light the surface is, so a dark road stays dark and white paint does not bloom
    const own = pools.laid.fill.geometry.attributes, by = (y: number) => { for (let i = 0; i < own.position.count; i++) if (Math.abs(own.position.getY(i) - y) < .01) return own.color.getX(i); return NaN; };
    expect(by(.3)).toBe(0); expect(by(0)).toBeGreaterThan(.04); expect(by(0)).toBeLessThan(.06); expect(by(.27)).toBeCloseTo(LIGHT_POOLS.fill.most, 5); expect(Math.max(...LIGHT_POOLS.fill.color) * LIGHT_POOLS.fill.most).toBeLessThan(.6);
    // each pixel by one of the two: the blades' stencil bit picks which
    expect([pools.laid.lamps.material.stencilRef, pools.lit.material.stencilRef]).toEqual([0, 1]);
    for (const m of [pools.laid.lamps.material, pools.lit.material]) expect([m.stencilWrite, m.stencilFunc, m.stencilFuncMask, m.stencilWriteMask]).toEqual([true, THREE.EqualStencilFunc, 1, 0]);
  });
});

describe('the campus builds its sky and horizon', () => {
  const cases = () => [
    ['default', compute(DEFAULT_SCENARIO)],
    ['a bigger campus', compute({ ...SITES.colossus2.scenario, site: 'colossus2', stage: 3 })],
  ] as const;
  it('on every campus size, for desktop and phone', () => {
    for (const [name, model] of cases()) for (const mobile of [false, true]) {
      const b = campus.build({ quality: { mobile, shadows: false }, model }), scene = b.scene;
      const sky = scene.getObjectByName('Campus sky'), hills = scene.getObjectByName('Illustrative distant ridgeline');
      expect(sky.geometry.type, name).toBe('SphereGeometry');
      expect(!!sky.material.defines.SKY_LITE).toBe(mobile);
      expect(hills.material.isMeshBasicMaterial).toBe(true);
      // the sheet over the far ground is in the scene wherever the ground's square reaches past the last ridge
      const veil = scene.getObjectByName('Far ground lost in haze');
      expect(veil, name).toBe(hills.userData.veil);
      if (veil) expect(veil.material.uniforms.land).toBe(sky.material.uniforms.land);
      // the opening camera is inside the sky's radius and its far plane reaches past the farthest ridge
      const camera = new THREE.Vector3().fromArray(b.camera.pos);
      expect(camera.length(), name).toBeLessThan(sky.geometry.parameters.radius);
      expect(camera.length() + hills.userData.horizon.outer, name).toBeLessThan(b.camera.far);
      // the glow and the shadows come from the same side
      const key = scene.children.filter((o: any) => o.isDirectionalLight).sort((p: any, q: any) => q.intensity - p.intensity)[0];
      expect(key.position.toArray()).toEqual(CAMPUS_KEY_LIGHT);
      const side = new THREE.Vector2(key.position.x - key.target.position.x, key.position.z - key.target.position.z).normalize();
      expect(side.dot(sky.material.uniforms.sun.value)).toBeGreaterThan(.99);
      // the haze below the horizon is the scene's own fog color
      expect(sky.material.uniforms.land.value.getHex()).toBe(scene.fog.color.getHex());
      // the one sprite cloud is gone: the cloud is in the sky
      let sprites = 0; scene.traverse((o: any) => { if (o.isSprite && o.material?.map && o.scale.x > 200) sprites++; });
      expect(sprites).toBe(0);
    }
  });
  it('drifts the cloud with the clock, and holds it still under reduced motion', () => {
    const model = compute(DEFAULT_SCENARIO);
    const moving = campus.build({ quality: { mobile: true, shadows: false }, model }), still = campus.build({ quality: { mobile: true, shadows: false, reduced: true }, model });
    moving.update(40, 1 / 60); still.update(40, 1 / 60);
    expect(moving.scene.getObjectByName('Campus sky').material.uniforms.time.value).toBe(40);
    expect(still.scene.getObjectByName('Campus sky').material.uniforms.time.value).toBe(0);
  });
});
