// How the data hall's cold aisles look to a camera standing in one, and only then (12/23/2026, round 2, after the Unreal
// build's aisle). The hall's opening view was tuned as it is and stays so: everything here is scaled by one number, the
// aisle visitor's share hall.js already works out for each view (`v.eye`: 1 below 2.3 m inside the hall, 0 from 3.1 m up
// and outside), so at 0 every material draws exactly what it drew before.
//
// Two tools:
//   tint(material, look)       a plain material's own color (and roughness, emissive) goes to the aisle's as the share rises
//   rackFront(material, face)  the baked rack fronts' light: they were lit evenly, by lights that cast no shade between two
//                              trays. The shade is worked out in the shader from what is already there (the face's own
//                              height and width, the ambient occlusion the bake left in the roughness picture's red), so it
//                              costs no light, no picture and no download. The same few lines give each cabinet its own
//                              tone and its own pattern of lit status lights, so a row does not repeat.
import * as THREE from 'three';
import { U, trayY, LAYOUT, ROWS } from './nvl72-layout.js';
import { DGX_RACK, dgxUnitY } from './dgx-h100-layout.js';
import { AISLE_JACKET_HEX, AISLE_CORD_HEX } from './hall-rack-fiber-plan.js';

/** The aisle's own colors. Yellow and blue keep the site's meaning (single-mode fiber, management copper) and its hues'
 *  names; they are the shades the Unreal aisle's lamps give those jackets: its yellow reads at hue 43, ours read at 52. */
export const AISLE_TONE = Object.freeze({
  jacket: AISLE_JACKET_HEX, cord: AISLE_CORD_HEX, frame: 0x242b34, latch: 0x1c1b1a, ring: 0x23262b,
  duct: 0xcf9f48, ductGlow: 0xb98a36, bundle: 0x18397c, ladder: 0xd98a30, toolbox: 0xa81a1e,
});

/** The rack fronts' shading, in the shader's own terms. */
export const FRONT_LOOK = Object.freeze({
  desktop: Object.freeze({ low: 1.06, high: 1.68, top: 0.74, side: 0.54, gap: 0.8, post: 0.34, warm: 0.88, dark: 0.68, lit: 1.20, rack: 0.36, tray: 0.36, lip: 0.42, sled: 0.50, graze: 0.76, halo: 0.34, far: 3.4, lamp: 1.45 }),
  // a phone's picture is half the size and has no occlusion map: gentler, so the trays still read on a small screen
  phone: Object.freeze({ low: 0.80, high: 1.76, top: 0.75, side: 0.52, gap: 0, post: 0.35, warm: 0.6, dark: 0.60, lit: 1.12, rack: 0.24, tray: 0.2, lip: 0.4, sled: 0.35, graze: 0.75, halo: 0, far: 0.4, lamp: 1.15 }),
});

/** The champagne of a Vera Rubin compute tray's front at eye level, against its picture's own color (the lamps wash it out at full strength). */
const RUBIN_FACE = [0.56, 0.49, 0.385];

const f = v => { const s = (+v).toFixed(5); return s.includes('.') ? s : `${s}.0`; };

/** Patches the standard shader's two halves. `face`: { w, bottom, top } of the plane the picture lies on. */
export function patchRackFront(shader, eye, { face, h100 = false, gen = 'gb300', look }) {
  const swap = (part, at, add) => {
    const was = shader[part], now = was.replace(at, `${at}\n${add}`);
    if (now === was) throw new Error(`no ${at} in the ${part}`);
    shader[part] = now;
  };
  const L = look, bandsOf = kind => LAYOUT.flatMap((k, i) => k === kind ? [trayY(i, gen)] : []);
  const compute = h100 ? [] : bandsOf('compute');
  const lower = compute.filter(y => y < 1.05), upper = compute.filter(y => y >= 1.05);
  const between = list => list.length ? `(step(${f(list[0] - U / 2)}, rfY) * step(rfY, ${f(list.at(-1) + U / 2)}))` : '0.0';
  const row0 = h100 ? 0 : trayY(ROWS.lowerCompute, gen) - U / 2, post = h100 ? 0.204 : 0.219;
  const servers = h100 ? DGX_RACK.units.map(u => dgxUnitY(u)) : [];
  shader.uniforms.uAisleEye = eye;
  swap('vertexShader', '#include <common>', 'varying vec2 vRackAt;');
  swap('vertexShader', '#include <begin_vertex>', `vRackAt = vec2( 0.0 );
#ifdef USE_INSTANCING
  vRackAt = instanceMatrix[ 3 ].xz;
#endif`);
  swap('fragmentShader', '#include <common>', `varying vec2 vRackAt;
uniform float uAisleEye;
float rfHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }`);
  swap('fragmentShader', '#include <map_fragment>', `
  float rfX = ( vMapUv.x - 0.5 ) * ${f(face.w)}, rfY = ${f(face.bottom)} + vMapUv.y * ${f(face.top - face.bottom)};
  vec2 rfSeed = floor( vRackAt * 10.0 + 0.5 );
  float rfRack = rfHash( rfSeed );
  float rfRow = floor( ( rfY - ${f(row0)} ) / ${f(U)} ), rfIn = fract( ( rfY - ${f(row0)} ) / ${f(U)} );
  float rfTray = rfHash( rfSeed + vec2( rfRow * 7.0, 3.0 ) );
  float rfPulled = step( 0.93, rfTray ), rfUnder = step( 0.93, rfHash( rfSeed + vec2( ( rfRow + 1.0 ) * 7.0, 3.0 ) ) );
  float rfLum = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  float rfMost = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), rfLeast = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
  float rfPlain = 1.0 - smoothstep( 0.45, 0.75, ( rfMost - rfLeast ) / max( rfMost, 0.004 ) );
  vec3 rfColor = diffuseColor.rgb;
  float rfPost = smoothstep( ${f(post - 0.004)}, ${f(post + 0.004)}, abs( rfX ) );
${h100 ? `
  // the bezel's metal foam: a web of struts over dark pores. The picture has them flat: each texel is set against the one
  // a millimeter above it (lit from above, so a strut's upper edge is bright and the pore under it dark)
  float rfFoam = step( abs( rfX ), ${f(DGX_RACK.bezel.w / 2)} ) * smoothstep( 1.25, 1.55, diffuseColor.r / max( diffuseColor.b, 0.004 ) );
  float rfAbove = dot( texture2D( map, vMapUv + vec2( 0.0006, 0.0011 ) ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  float rfPore = clamp( 1.0 + ( rfLum - rfAbove ) * 5.0, 0.35, 1.7 ) * mix( 0.35, 1.25, smoothstep( 0.16, 0.42, rfLum ) );
  rfColor *= mix( 1.0, rfPore, rfFoam );
  // where in its own server a texel is: 0 at the foot, 1 at the top, -1 between the servers
  float rfV = -1.0;
  ${servers.map(y => `if ( rfY > ${f(y)} && rfY < ${f(y + DGX_RACK.SU)} ) rfV = ( rfY - ${f(y)} ) / ${f(DGX_RACK.SU)};`).join(' ')}
  float rfServer = step( 0.0, rfV );
  // gold deepened toward bronze, the blank panels toward black; a bezel is lit along its top and falls away below, and
  // stands back in shadow at its edges
  rfColor = mix( rfLum * vec3( 0.52, 0.52, 0.54 ), rfColor * mix( vec3( 0.48, 0.43, 0.35 ), vec3( 0.74, 0.64, 0.50 ), rfFoam ), rfServer );
  rfColor *= mix( 1.0, mix( 0.62, 1.12, smoothstep( 0.0, 1.0, rfV ) ) * smoothstep( -0.03, 0.07, rfV ) * smoothstep( -0.02, 0.05, 1.0 - rfV )
    * mix( 0.62, 1.0, smoothstep( 0.0, 0.06, ${f(DGX_RACK.bezel.w / 2)} - abs( rfX ) ) ), rfServer );` : `
  rfColor = mix( rfColor, rfLum * vec3( 1.34, 1.0, 0.70 ), ${f(L.warm)} * rfPlain );`}
  rfColor *= mix( ${f(L.dark)}, ${f(L.lit)}, smoothstep( 0.02, 0.26, rfLum ) )${gen === 'rubin' ? ' * mix( 1.0, 0.7, smoothstep( 0.10, 0.30, rfLum ) )' : ''};
${h100 ? '' : `  rfColor *= 1.0 - 0.16 * max( ${between(lower)}, ${between(upper)} );                       // a compute tray's own faces a shade below the switches'
`}  rfColor *= 1.0 / ( 1.0 + 4.0 * max( 0.0, rfLum - 0.13 ) );                    // the palest parts (sled handles, the tray cage's rails) stop short of white
  ${h100 ? '' : `// a compute tray's middle, where its sleds' pale handles stand: darker, and darkest at the foot of each
  float rfSleds = ${gen === 'rubin' ? '0.0' : `max( ${between(lower)}, ${between(upper)} ) * step( abs( rfX + 0.0289 ), 0.0621 )`};   // Vera Rubin's tray has no such band: one champagne face
  rfColor *= 1.0 - rfSleds * mix( ${f(L.sled)}, ${f(L.sled * 0.45)}, smoothstep( 0.15, 0.85, rfIn ) );`}
${gen === 'rubin' ? `  // Vera Rubin's compute trays are champagne metal across the whole front: they keep the picture's light and shade
  rfColor = mix( rfColor, diffuseColor.rgb * vec3( ${RUBIN_FACE.map(f).join(', ')} ), max( ${between(lower)}, ${between(upper)} ) );
  rfPost *= 1.0 - max( ${between(lower)}, ${between(upper)} );   // their end posts, champagne too, stand before the cabinet's rails
` : ''}  rfColor *= mix( 1.0, ${f(h100 ? 0.45 : L.post)}, rfPost );${h100 ? '' : `
  rfColor *= 1.0 + 1.1 * rfPlain * ( 1.0 - rfPost ) * smoothstep( 0.80, 0.88, rfIn ) * ( 1.0 - smoothstep( 0.93, 0.99, rfIn ) );   // a tray's top edge catches the lamps`}
  rfColor *= 1.0 + ${f(L.rack)} * ( rfRack - 0.5 ) + ${f(h100 ? 0 : L.tray)} * ( rfTray - 0.5 );
  diffuseColor.rgb = mix( diffuseColor.rgb, rfColor, uAisleEye );`);
  // the light's falloff, over everything a light gives this face (the status lights are the face's own and keep theirs)
  swap('fragmentShader', '#include <aomap_fragment>', `
  float rfShade = mix( ${f(L.low)}, ${f(L.high)}, smoothstep( 0.15, 1.75, rfY ) ) * mix( 1.0, ${f(L.top)}, smoothstep( 1.86, 2.25, rfY ) );
  rfShade *= mix( ${f(L.side)}, 1.0, smoothstep( 0.0, 0.085, ${f(face.w / 2 - 0.02)} - abs( rfX ) ) );
  rfShade *= ${h100 ? '1.0' : `mix( ${f(1 - L.lip)}, ${f(1 + L.lip * 0.35)}, smoothstep( 0.0, 1.0, rfIn ) ) * ( 1.0 + 0.28 * rfPulled ) * ( 1.0 - 0.75 * rfUnder * smoothstep( 0.45, 1.0, rfIn ) )`};
#ifdef USE_ROUGHNESSMAP
  rfShade *= mix( 1.0, pow( texture2D( roughnessMap, vRoughnessMapUv ).r, ${f(L.gap)} ) * 1.18, ${L.gap ? '1.0' : '0.0'} );
#endif
  // seen from along the aisle a tray's front is its modules' shaded sides, not their faces
  float rfFacing = abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) );
  rfShade *= mix( mix( 1.0, ${f(L.graze)}, ${h100 ? '0.5' : `max( 0.45, max( ${between(lower)}, ${between(upper)} ) )`} ), 1.0, smoothstep( 0.08, 0.62, rfFacing ) );
  rfShade = mix( 1.0, rfShade, uAisleEye );
  reflectedLight.directDiffuse *= rfShade; reflectedLight.indirectDiffuse *= rfShade;
  reflectedLight.directSpecular *= rfShade; reflectedLight.indirectSpecular *= rfShade;`);
  swap('fragmentShader', '#include <emissivemap_fragment>', `
#ifdef USE_EMISSIVEMAP
  {
    // which lights are lit, by cabinet: a sled's own light on a compute tray (the cells' edges fall between two lights),
    // elsewhere a tray's lights together. None is ever put out altogether.
    float rfSled = ${h100 ? '0.0' : 'rfSleds'};
    float rfPick = rfHash( rfSeed + vec2( rfRow * 5.0 + 1.0, mix( sign( rfX ) * 2.0, 10.0 + floor( ( rfX + 0.0909 ) / 0.031 ), rfSled ) ) );
    float rfLit = ${h100 ? `rfPick < 0.3 ? 0.7 : ${f(L.lamp)}` : `rfPick < 0.18 ? 0.16 : rfPick < 0.42 ? 0.55 : ${f(L.lamp)}`};
    // a light smaller than a pixel is averaged with the dark round it and goes out: it is given back part of what it lost
    vec2 rfDx = dFdx( vEmissiveMapUv ) * vec2( textureSize( emissiveMap, 0 ) ), rfDy = dFdy( vEmissiveMapUv ) * vec2( textureSize( emissiveMap, 0 ) );
    float rfSmall = clamp( ( 0.5 * log2( max( 1.0, max( dot( rfDx, rfDx ), dot( rfDy, rfDy ) ) ) ) - 1.2 ) / 2.5, 0.0, 1.0 );
    vec3 rfGlow = totalEmissiveRadiance * rfLit * ( ${h100 ? '1.0' : `mix( ${f(L.lamp > 1.2 ? 0.8 : 0.55)}, 1.0, max( ${between(lower)}, ${between(upper)} ) )`} + ${f(L.far)} * rfSmall * ${h100 ? '0.6' : `max( ${between(lower)}, ${between(upper)} )`} );
${L.halo ? `    rfGlow += emissive * texture2D( emissiveMap, vEmissiveMapUv, 3.0 ).rgb * ${f(L.halo)} * ( 0.35 + rfLit * 0.65 ) * mix( 0.45, 1.0, step( ${f(h100 ? 0 : bandsOf('compute')[0] - U)}, rfY ) * step( rfY, ${f(h100 ? 9 : bandsOf('compute').at(-1) + U)} ) );   // the soft light each throws on the tray round it` : ''}
    totalEmissiveRadiance = mix( totalEmissiveRadiance, rfGlow, uAisleEye );
  }
#endif`);
}

/** One set of tools for one hall. `viewWatch` is hall.js's list of functions run before each view's render. */
export function aisleLook(viewWatch, quality) {
  const eye = { value: 0 }, tints = [], phone = !!quality?.mobile;
  const show = share => {
    eye.value = share;
    for (const t of tints) {
      for (const [k, [from, to]] of t.colors) t.material[k].copy(from).lerp(to, share);
      for (const [k, [from, to]] of t.numbers) t.material[k] = from + (to - from) * share;
    }
  };
  let shown = 0;
  viewWatch.push(v => { if (v.eye !== shown) show(shown = v.eye); });
  return {
    eye,
    /** look: { color, emissive: 0x.., roughness, metalness, emissiveIntensity, envMapIntensity: number } at full share */
    tint(material, look) {
      const t = { material, colors: [], numbers: [] };
      for (const [k, v] of Object.entries(look)) (material[k]?.isColor ? t.colors : t.numbers).push([k, material[k]?.isColor ? [material[k].clone(), new THREE.Color(v)] : [material[k], v]]);
      tints.push(t); return material;
    },
    /** A bundle's jacket drawn thinner by `by` meters at eye level, below the height `top` (its tubes' own normals point out from their axes). */
    slim(material, by, top) {
      material.onBeforeCompile = shader => {
        const v = shader.vertexShader.replace('#include <common>', `#include <common>
uniform float uAisleEye;`).replace('#include <begin_vertex>', `#include <begin_vertex>
transformed -= normalize( objectNormal ) * ${f(by)} * uAisleEye * ( 1.0 - smoothstep( ${f(top - 0.1)}, ${f(top)}, position.y ) );`);
        if (!v.includes('transformed -= ')) return;
        shader.uniforms.uAisleEye = eye; shader.vertexShader = v;
      };
      material.customProgramCacheKey = () => `hall-aisle-slim-${by}-${top}`;
      return material;
    },
    /** A hung piece's own shade: `low` of its color at y0 of the part (its own meters), all of it from y1 up. `under`: how
     *  much of its own glow its underside keeps from the edge at z0 (`back`) to the one the aisle's lamps reach, z1 (`front`). */
    grade(material, { y0, y1, low, under }) {
      const plain = material.onBeforeCompile, key = material.customProgramCacheKey;
      material.onBeforeCompile = (shader, renderer) => {
        plain?.call(material, shader, renderer);
        const v = shader.vertexShader.replace('#include <common>', `#include <common>
varying float vGradeY;
varying float vGradeUnder;
varying float vGradeZ;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vGradeY = position.y; vGradeZ = position.z; vGradeUnder = step( objectNormal.y, -0.7 );`);
        const p = shader.fragmentShader.replace('#include <common>', `#include <common>
varying float vGradeY;
varying float vGradeUnder;
varying float vGradeZ;
uniform float uAisleEye;`)
          .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= mix( 1.0, mix( ${f(low)}, 1.0, smoothstep( ${f(y0)}, ${f(y1)}, vGradeY ) ), uAisleEye );`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${under ? `
totalEmissiveRadiance *= mix( 1.0, mix( ${f(under.back)}, ${f(under.front)}, pow( smoothstep( ${f(under.z0)}, ${f(under.z1)}, vGradeZ ), 1.6 ) ), uAisleEye * step( 0.5, vGradeUnder ) );` : ''}`);
        if (!v.includes('vGradeY = ') || !p.includes('smoothstep( ' + f(y0))) return;
        shader.uniforms.uAisleEye = eye; shader.vertexShader = v; shader.fragmentShader = p;
      };
      material.customProgramCacheKey = () => `${key.call(material)}|hall-aisle-grade-${y0}-${y1}-${low}-${under ? Object.values(under).join('_') : ''}`;
      return material;
    },
    rackFront(material, options) {
      const look = FRONT_LOOK[phone ? 'phone' : 'desktop'];
      material.onBeforeCompile = shader => {
        const { vertexShader, fragmentShader } = shader;
        try { patchRackFront(shader, eye, { ...options, look }); }
        catch (e) { Object.assign(shader, { vertexShader, fragmentShader }); console.error('The rack fronts are lit evenly:', e); }
      };
      material.customProgramCacheKey = () => `hall-rack-front-look-4-${options.gen}-${phone ? 'phone' : 'desktop'}`;
      return material;
    },
  };
}
