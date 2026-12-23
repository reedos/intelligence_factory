import { SiteBuilder as Builder, preloadSiteConstruction, finalizeSiteGeometry, hasSiteConstruction } from './site-blender-construction.js';
import { THREE, MAT, canvasTex } from '../kit.js';
import { TIERS } from '../app/render-quality.js';
import { hasCampusCatalog, campusCatalogBuilder } from './campus-blender-catalog.js';
import { hasCampusTrees, campusTreeGeometry } from './campus-blender-trees.js';
import { campusTreeAtlas, TREE_ATLAS } from './campus-tree-atlas.js';

// ---------- trees ----------
// Every tree of the campus (the garden groups, the woodland round the fence, the far clusters and the belt) is one
// system that picks each tree's level of detail by its distance from the camera, not from the middle of the campus:
//   near  (to about 120 m)   the leafy tree of campus-blender-trees.js: trunk, limbs, twigs and about 1,800 leaf cards
//   mid   (to about 1.6 km)  the same tree with a sixth of the cards, larger, on its trunk and main limbs
//   far   (beyond)           a trunk, a crown core and a ring of lobes, under 200 triangles
// The three are cut from one skeleton and one leaf cloud (tools/blender/build-campus-trees.py), so a tree keeps its
// outline as it changes level. Render tier 2 (a mid-range laptop) draws the middle tree in place of the near one and
// the rest as above, still by the camera's distance: a tree keeps its shape at the step from tier 1 to tier 2, and
// costs a fifth of the catalog tree it drew there until 12/23/2026 (the director's decision). Render tiers 3 and up,
// phones, and a page whose leafy file did not load keep the trees they had before 12/22/2026: the catalog's
// ball-crowned tree (TREE0-2) within 600 m of the compound's center, and the far tree beyond, where one trunk and one
// ball stood. Nothing there follows the camera.
// One InstancedMesh per level, species and planting (each add() is one: the gardens, the woodland round the fence,
// the trees beyond it), so a view that holds none of a planting's trees does not draw it. A tree sits in exactly one
// mesh, and the first `count` matrices of each are the ones drawn. They are packed again when the camera has moved TREE_LOD.step metres or the
// tier changes; a tree changes level only past a margin, so one standing on a boundary does not flicker.
export const TREE_LOD = { near: 120, mid: 1600, margin: .08, step: 6 };
const systems = new WeakMap();
// the whole tree leans with the wind above 2.5 m; `leaves` also stirs each leaf card a few centimetres
const windHook = (time, leaves) => shader => {
  shader.uniforms.uGroveTime = time;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGroveTime;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 seed = vec3(0.0);
      #ifdef USE_INSTANCING
        seed = instanceMatrix[3].xyz;
      #endif
      float bend = smoothstep(2.5, 12.0, transformed.y);
      transformed.x += sin(uGroveTime * .65 + seed.x * .027 + seed.z * .019) * bend * .12;
      transformed.z += sin(uGroveTime * .43 + seed.z * .035) * bend * .08;${leaves ? `
      float stir = step(uv.x, .96) * .028;   // the bark's UVs sit on the atlas's last strip
      transformed += normal * (sin(uGroveTime * 1.7 + dot(position, vec3(2.1, 1.7, 2.6)) + seed.x) * stir);` : ''}`);
};
// Bark, drawn in the shader from where a point sits on the tree (no image, and the bark's UVs are one point of the
// atlas): dark furrows that run up the trunk, finer cracks between them, on plates of uneven tone. The pattern is in
// metres on the ground, not in the tree's own size, so a tree planted at 2.5 times scale has more furrows, not wider
// ones. They are a few centimetres wide, so they fade out as they shrink toward a pixel; the mean tone is 1, so a far
// trunk is the colour it was without them (BARK.mean is the pattern's measured mean).
const BARK = { around: 11, along: .9, mean: .745 };
const barkNoise = `
  varying vec3 vTreeAt;
  float treeHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float treeNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(treeHash(i), treeHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(treeHash(i + vec3(0.0, 1.0, 0.0)), treeHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
               mix(mix(treeHash(i + vec3(0.0, 0.0, 1.0)), treeHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(treeHash(i + vec3(0.0, 1.0, 1.0)), treeHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
  }`;
// Leaves by a camera near the ground (12/23/2026). From the air the crowns are a light, cool green, which is what sets
// them off against the dark meadow. From eye level they stood against the sky, one even minty tone from top to foot,
// beside grass that is darker and warmer. So with the camera low the leaves take what the grass took (campus-ground.js):
//   gloss    most of the sky's sheen goes, the blue first
//   sky      the soft light of the sky loses some of its blue
//   green    their own colour moves toward the grass's
//   under    leaves that look down, and a crown's low skirts, are darker: `under` of the light they had
//   clump    the crown breaks into lighter and darker masses about a metre and a half across, either way by this much
// All of it below the first height of `eye` (m), none from the second up: the view from the air keeps its trees.
export const LEAF_LOW = { gloss: [.4, .36, .22], sky: [.92, .84, .62], green: [.86, .84, .58], under: .38, clump: .3, eye: [12, 60] };
const lf = v => Number(v).toFixed(3), lv = a => `vec3(${a.map(lf).join(', ')})`;
// `own`: the leafy material's bark is left as it is, and it has the noise for the masses
const leafLow = (F, own) => {
  const L = LEAF_LOW, is = own ? 'step(vMapUv.x, .96)' : '1.0';
  F = F.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float leafLow = ${is} * (1.0 - smoothstep(${lf(L.eye[0])}, ${lf(L.eye[1])}, cameraPosition.y));
        if (leafLow > 0.0) {
          float leafUp = (vec4(normal, 0.0) * viewMatrix).y;
          float leafShade = mix(${lf(L.under)}, 1.0, smoothstep(-.7, .55, leafUp))${own ? ` * (1.0 + ${lf(L.clump)} * (2.0 * treeNoise(vTreeAt * .7 + 11.0) - 1.0))` : ''};
          reflectedLight.indirectSpecular *= mix(vec3(1.0), ${lv(L.gloss)}, leafLow);
          reflectedLight.indirectDiffuse *= mix(vec3(1.0), ${lv(L.sky)} * ${lv(L.green)} * leafShade, leafLow);
          reflectedLight.directDiffuse *= mix(vec3(1.0), ${lv(L.green)} * mix(1.0, leafShade, .6), leafLow);
        }`);
  if (!F.includes('float leafLow')) throw new Error('campus trees: shader hooks moved');
  return F;
};
// The leafy levels' one material. Leaf cards are cut out of the atlas by alpha (alpha to coverage where the frame is
// multisampled, which it is on the tiers that draw these trees). Three changes to the standard shading:
//  - a card is seen from both sides and its normal is the crown's, not the card's, so the back face must not flip it;
//  - as a card shrinks on screen the atlas's small leaves average away and the crown would thin out, so the alpha is
//    raised with the mip level the card is drawn at;
//  - the trunk and limbs get their bark (above).
function leafyMaterial(time, reduced) {
  const mat = new THREE.MeshStandardMaterial({ map: campusTreeAtlas(), vertexColors: true, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .9, metalness: 0 });
  mat.name = 'Tree leaves and bark';
  const wind = reduced ? null : windHook(time, true);
  mat.onBeforeCompile = shader => {
    wind?.(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTreeAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vTreeAt = position;
      #ifdef USE_INSTANCING
        vTreeAt *= length(instanceMatrix[0].xyz);
      #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${barkNoise}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n\tnormal = normalize( vNormal );')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 leafTexel = vMapUv * ${TREE_ATLAS.size.toFixed(1)};
        vec2 leafDx = dFdx(leafTexel), leafDy = dFdy(leafTexel);
        diffuseColor.a *= 1.0 + .3 * max(0.0, .5 * log2(max(dot(leafDx, leafDx), dot(leafDy, leafDy))));
        // a leaf on the crown's far side is seen from behind: the light comes through it, dimmer and greener
        float leafBehind = smoothstep(.1, -.5, dot(normalize(vNormal), normalize(vViewPosition)));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(.56, .7, .5), leafBehind);
        vec3 barkAt = vTreeAt * vec3(${BARK.around.toFixed(1)}, ${BARK.along.toFixed(1)}, ${BARK.around.toFixed(1)});
        float barkSeen = 1.0 - smoothstep(.3, .9, length(fwidth(barkAt.xz)));
        if (vMapUv.x > .96 && barkSeen > 0.0) {
          float furrow = smoothstep(.02, .3, abs(2.0 * treeNoise(barkAt) - 1.0));
          float crack = smoothstep(.0, .4, abs(2.0 * treeNoise(barkAt * vec3(2.3, 1.7, 2.3) + 3.1) - 1.0));
          float plate = treeNoise(barkAt * vec3(.45, 2.2, .45) + 7.3);
          diffuseColor.rgb *= mix(1.0, mix(.5, 1.0, furrow) * mix(.72, 1.0, crack) * mix(.85, 1.12, plate) / ${BARK.mean.toFixed(3)}, barkSeen);
        }`);
    shader.fragmentShader = leafLow(shader.fragmentShader, true);
    // the hooks are three's own chunk names: a three update that moved one would leave the trees without their leaf
    // fill, bark or wind and say nothing (the ground does the same check, campus-ground.js)
    const V = shader.vertexShader, F = shader.fragmentShader;
    if (!V.includes('vTreeAt = position;') || (wind && !V.includes('float bend')) || !F.includes('float leafBehind') || !F.includes('normal = normalize( vNormal );'))
      throw new Error('campus trees: shader hooks moved');
  };
  mat.customProgramCacheKey = () => `campus-tree-leafy-v4-${reduced ? 'still' : 'wind'}`;
  return mat;
}
// the same vertex motion for the shadow pass (cards cast as whole quads: at a third of a metre a shadow texel, leaves do not show)
function windDepth(time, reduced, leaves, key) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: leaves ? THREE.DoubleSide : THREE.FrontSide });
  if (!reduced) { depth.onBeforeCompile = windHook(time, leaves); depth.customProgramCacheKey = () => key; }
  return depth;
}
// The catalog's ball-crowned tree as it was: bark and three greens, each its own draw. Without the catalog, clumps made here.
function catalogTree(variant, time, { mobile, reduced }) {
  let seed = 81 + variant * 37; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const authored = hasCampusCatalog(), wind = windHook(time, false);
  const B = authored ? campusCatalogBuilder(`TREE${variant}`) : new Builder();
  const foliage = [0x365542, 0x4a6550, 0x536b51].map(color => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: .94, flatShading: false });
    if (!reduced) { mat.onBeforeCompile = wind; mat.customProgramCacheKey = () => 'campus-grove-wind-v1'; }
    return mat;
  });
  if (!authored) {
    B.cyl(.25, 6.5, MAT.trunk, 0, 3.25, 0, 6);
    const clump = new THREE.IcosahedronGeometry(1, 1);
    const p = clump.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const r = 1 + .18 * Math.sin(x * 9 + z * 7) * Math.cos(y * 11 - x * 4);
      p.setXYZ(i, x * r, y * r, z * r);
    }
    clump.computeVertexNormals();
    const count = mobile ? 9 : 15;
    for (let i = 0; i < count; i++) {
      const a = i * 2.399 + variant, spread = 1.5 + rnd() * 2.6;
      const x = Math.cos(a) * spread, z = Math.sin(a) * spread;
      const y = 6.1 + rnd() * 3.4 + (variant === 1 ? 1.5 : 0);
      const scale = .9 + rnd() * .75;
      B.strut([0, 3 + rnd() * 2, 0], [x, y, z], .07, MAT.trunk, 4);
      B.add(clump, foliage[i % 3], x, y, z, rnd(), a, 0, scale * 1.25, scale * (variant === 1 ? 1.8 : 1.05), scale);
    }
  } else {
    for (const mat of B.parts.keys()) if (mat.name.startsWith('Foliage')) {
      foliage.push(mat);
      if (!reduced) { mat.onBeforeCompile = wind; mat.customProgramCacheKey = () => 'campus-blender-grove-wind-v1'; }
    }
  }
  const depth = windDepth(time, reduced, false, 'campus-grove-wind-depth-v1');
  return [...B.geometries()].map(([material, geometry]) => ({ geometry, material, depth: foliage.includes(material) ? depth : null }));
}
// Without the far file: the trunk and one crown the far trees were until 12/22/2026.
function ballTree() {
  const B = new Builder();
  B.cyl(.3, 5, MAT.trunk, 0, 2.5, 0, 6);
  B.add(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4a6e56, roughness: .94 }), 0, 7.4, 0, 0, 0, 0, 4.4, 3.4, 4.2);
  return [...B.geometries()].map(([material, geometry]) => ({ geometry, material, depth: null }));
}
const _p = new THREE.Vector3();
export function campusTrees(scene, quality = {}) {
  if (systems.has(scene)) return systems.get(scene);
  const { mobile = false, reduced = false } = quality;
  const time = { value: 0 }, trees = [], sets = [], plantings = [], grove = new THREE.Group(); grove.name = 'Campus woodland';
  let leafy = false, fine = false, close = false, dirty = true, built = false; const last = new THREE.Vector3(Infinity, Infinity, Infinity);
  const system = {
    group: grove, trees, sets,
    // cast: these stand where the sun's shadow map reaches (the compound); the far clusters and the belt do not cast
    add(matrices, { cast = true } = {}) {
      const planting = plantings.push({ cast }) - 1;
      matrices.forEach((matrix, i) => {
        const e = matrix.elements, scale = Math.hypot(e[0], e[1], e[2]);
        // each tree its own shade of the greens: a little lighter or darker, warmer or cooler, fixed by where it stands
        const h = Math.sin(e[12] * 12.9898 + e[14] * 78.233) * 43758.5453, a = h - Math.floor(h), b = (a * 7.13) % 1;
        const tone = .9 + .2 * a, warm = -.04 + .1 * b;
        trees.push({ matrix, x: e[12], y: e[13] + 6 * scale, z: e[14], scale, variant: i % 3, planting, group: cast ? 0 : 1, band: 2, tint: [tone * (1 + warm), tone, tone * (1 - warm * .8)] });
      });
      dirty = true; return system;
    },
    // Make the meshes. Call once, after every add() and before the scene's geometry is finalized.
    build() {
      if (built) return system; built = true;
      leafy = !mobile && hasCampusTrees('near') && hasCampusTrees('far');
      fine = close = leafy;
      const leaves = leafy ? leafyMaterial(time, reduced) : null, leafDepth = leafy ? windDepth(time, reduced, true, 'campus-tree-leafy-depth-v1') : null;
      const lobes = hasCampusTrees('far') ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 }) : null;
      if (lobes) lobes.name = 'Tree far crown';
      if (lobes && leafy) { lobes.onBeforeCompile = shader => { shader.fragmentShader = leafLow(shader.fragmentShader, false); }; lobes.customProgramCacheKey = () => 'campus-tree-far-v1'; }   // not on a phone
      const ball = lobes ? null : ballTree();
      for (let variant = 0; variant < 3; variant++) {
        const parts = {
          cat: catalogTree(variant, time, { mobile, reduced }),
          far: lobes ? [{ geometry: campusTreeGeometry(variant, 2), material: lobes, depth: null }] : ball,
          ...(leafy ? { near: [{ geometry: campusTreeGeometry(variant, 0), material: leaves, depth: leafDepth }], mid: [{ geometry: campusTreeGeometry(variant, 1), material: leaves, depth: leafDepth }] } : {}),
        };
        for (const [planting, { cast }] of plantings.entries()) {
          const group = cast ? 0 : 1, capacity = trees.filter(t => t.variant === variant && t.planting === planting).length; if (!capacity) continue;
          for (const [level, list] of Object.entries(parts)) {
            const matrix = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
            // the catalog tree keeps its own colours untouched; the others take each tree's shade
            const color = level === 'cat' || !list[0].material.vertexColors ? null : new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
            matrix.setUsage(THREE.DynamicDrawUsage); color?.setUsage(THREE.DynamicDrawUsage);
            const meshes = list.map(({ geometry, material, depth }) => {
              const mesh = new THREE.InstancedMesh(geometry, material, capacity);
              mesh.instanceMatrix = matrix; mesh.instanceColor = color; mesh.count = 0;
              mesh.castShadow = group === 0 && material.userData.ifxCastShadow !== false; mesh.receiveShadow = true;
              if (depth) mesh.customDepthMaterial = depth;
              mesh.boundingSphere = new THREE.Sphere();
              mesh.name = `Campus woodland ${level}${group ? ' beyond the compound' : ''}`; mesh.userData.treeLevel = level;
              grove.add(mesh); return mesh;
            });
            sets.push({ level, variant, planting, group, matrix, color, meshes, count: 0, box: new THREE.Box3(), reach: 0 });
          }
        }
      }
      scene.add(grove);
      const before = scene.onBeforeRender;
      scene.onBeforeRender = function (renderer, s, camera, ...rest) { before.call(this, renderer, s, camera, ...rest); if (camera?.isPerspectiveCamera) system.follow(camera); };
      system.pack(null);
      return system;
    },
    // eye: the camera's position, or null for "far from everything" (before the first frame)
    pack(eye) {
      const { near, mid, margin } = TREE_LOD, levels = fine ? [close ? 'near' : 'mid', 'mid', 'far'] : ['cat', 'cat', 'far'];
      for (const set of sets) { set.count = 0; set.box.makeEmpty(); set.reach = 0; }
      const bySet = new Map(sets.map(set => [`${set.level}|${set.variant}|${set.planting}`, set]));
      for (const tree of trees) {
        let band = tree.band;
        if (fine) {
          // by the camera alone: out a band past the boundary plus the margin, in a band inside the boundary less the margin
          const d = eye ? Math.hypot(tree.x - eye.x, tree.y - eye.y, tree.z - eye.z) : 1e9;
          while (band < 2 && d > (band ? mid : near) * (1 + margin)) band++;
          while (band > 0 && d < (band === 2 ? mid : near) * (1 - margin)) band--;
        } else band = tree.group ? 2 : 1;   // as before: the compound's trees are catalog trees, the rest far trees
        tree.band = band;
        const set = bySet.get(`${levels[band]}|${tree.variant}|${tree.planting}`);
        set.matrix.array.set(tree.matrix.elements, set.count * 16);
        set.color?.array.set(tree.tint, set.count * 3);
        set.box.expandByPoint(_p.set(tree.x, tree.y, tree.z)); set.reach = Math.max(set.reach, tree.scale);
        set.count++;
      }
      for (const set of sets) {
        const changed = set.count || set.meshes[0].count;
        for (const mesh of set.meshes) {
          mesh.count = set.count;
          // a mesh with no trees is hidden, not left to draw nothing: the renderer still set up its program, uniforms
          // and vertex arrays in every pass (138 of them a frame at the opening view, measured 12/23/2026)
          mesh.visible = set.count > 0;
          // every tree of the set, whatever the camera sees: 8 m of crown radius and 13 m of height at scale 1
          if (set.count) { set.box.getBoundingSphere(mesh.boundingSphere); mesh.boundingSphere.radius += 10 * set.reach; }
        }
        if (changed) { set.matrix.needsUpdate = true; if (set.color) set.color.needsUpdate = true; }
      }
      dirty = false;
    },
    follow(camera) {
      _p.setFromMatrixPosition(camera.matrixWorld);
      if (!dirty && _p.distanceToSquared(last) < TREE_LOD.step * TREE_LOD.step) return;
      last.copy(_p); system.pack(last);
    },
    // the stage's render tier (app/render-quality.js TIERS): the near tree on tiers 0 and 1, the middle and far trees
    // by the camera's distance on tiers 0 to 2
    setTier(tier) {
      const index = TIERS.indexOf(tier), want = leafy && (index < 0 || index <= 2), wantClose = leafy && (index < 0 || index <= 1);
      if (want !== fine || wantClose !== close) { fine = want; close = wantClose; dirty = true; }
    },
    get fine() { return fine; },     // levels follow the camera
    get close() { return close; },   // and the nearest trees are the near tree
    update(t) { time.value = reduced ? 0 : t; },
  };
  systems.set(scene, system);
  return system;
}

// Soft ground contact only, not projected fake equipment or utility connections.
export function campusContactShade(scene, rectangles) {
  const tex = canvasTex(64, 64, (g, w, h) => {
    for (let i = 0; i < 10; i++) {
      g.fillStyle = 'rgba(0,0,0,0.05)';
      g.fillRect(i * 2, i * 2, w - i * 4, h - i * 4);
    }
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: .6 });
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const shadows = new THREE.InstancedMesh(geo, mat, rectangles.length), o = new THREE.Object3D();
  rectangles.forEach(([x, y, z, w, d], i) => {
    o.position.set(x, y, z); o.scale.set(w, 1, d); o.updateMatrix(); shadows.setMatrixAt(i, o.matrix);
  });
  shadows.name = 'Approximate ground contact shade'; scene.add(shadows);
}
