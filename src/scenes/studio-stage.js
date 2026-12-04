// The studio stage of the hardware levels (the rack and everything smaller), carried from the Unreal build's
// Cinematic look 12/04/2026 (its Tools/if_build: ue_if_cine.py studio_floor, ue_if_cyc_lib.py; values from
// ue_if_common.py SATIN_FLOOR, FLOOR_LOOK and CYC):
//   the floor   near-black satin tiles, 60 cm real, so the tray stands on tiles ten times larger in its own units and
//               the package on tiles a hundred times larger: the same floor at every scale. It lies just under the
//               lowest hardware, takes the key light's shadow, and the hardware stands in the middle of a tile, not
//               on a joint. Joints are fine, matte, dark lines (a glossy joint turned into a bright grid there).
//   the ring    a lit wall all the way round the hardware, 2.2 view distances out and 1.15 high, where the floor
//               ends: deep teal with cyan streaks. It is drawn unlit; the level's lights and reflections are as before.
// Both are named, carry `userData.studioStage`, and are left out of the flow audit: they are the room, not hardware.
import { THREE, canvasTex } from '../kit.js';

export const STAGE = {
  tileReal: 0.6,                                  // metres
  floor: [0.0125, 0.013, 0.0145],                 // linear albedo. The Unreal floor's is 0.030 under its own lights; under this
                                                  // page's hemisphere and key that read as mid grey, so it is set to look as dark
  rough: { rack: 0.5, close: 0.36 },              // Unreal's are 0.17 and 0.36 under area lights. This page's key and rim are
                                                  // directional: at 0.17 the rack's floor took their glare as a pale sheet from the
                                                  // rack's low camera. Its polish comes from the floor mirror the rack level has
  jointRough: { rack: 0.8, close: 0.61 },
  ring: { kr: 2.2, kh: 1.15 },
};

// one tile: an even face with a little mottling and a 3 mm matte joint round it (colour, and roughness in green)
function tileMaps(faceRough, jointRough) {
  const N = 512, joint = 5;                       // 5 px each side of 512 on a 60 cm tile: a 12 mm joint, which still shows from across the stage
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const paint = (face, line, speck) => canvasTex(N, N, (g, w, h) => {
    g.fillStyle = face; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = speck(rnd()); const r = 6 + rnd() * 34; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r, r * (0.4 + rnd() * 0.6), rnd() * 3.14, 0, 6.2832); g.fill(); }
    g.fillStyle = line; g.fillRect(0, 0, w, joint); g.fillRect(0, h - joint, w, joint); g.fillRect(0, 0, joint, h); g.fillRect(w - joint, 0, joint, h);
  }, { srgb: false });
  const colour = paint('#ffffff', '#3d3d3d', k => `rgba(${k > 0.5 ? '255,255,255' : '0,0,0'},0.035)`);
  colour.colorSpace = THREE.SRGBColorSpace;
  const fr = Math.round(255 * faceRough / jointRough);
  const rough = paint(`rgb(0,${fr},0)`, 'rgb(0,255,0)', k => `rgba(0,${k > 0.5 ? 255 : 0},0,0.05)`);
  return { colour, rough };
}

// the ring's face: dark at the floor and at the top, deep teal between, with cyan streaks that thin out toward the floor
function ringTexture() {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const t = canvasTex(2048, 512, (g, w, h) => {
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, '#020d13'); v.addColorStop(0.2, '#06303d'); v.addColorStop(0.55, '#07394a'); v.addColorStop(0.85, '#041c26'); v.addColorStop(1, '#01070a');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 230; i++) {
      const y = h * (0.04 + 0.8 * Math.pow(rnd(), 1.25)), len = w * (0.012 + 0.05 * rnd()), x = rnd() * w, a = 0.45 + 0.55 * rnd(), th = rnd() < 0.35 ? 4 : 3;
      for (const dx of [0, -w, w]) {                           // drawn again past each end, so the streaks join round the ring
        const s = g.createLinearGradient(x + dx, 0, x + dx + len, 0);
        s.addColorStop(0, 'rgba(60,200,235,0)'); s.addColorStop(0.25, `rgba(60,200,235,${a})`); s.addColorStop(0.8, `rgba(140,235,255,${a})`); s.addColorStop(1, 'rgba(60,200,235,0)');
        g.fillStyle = s; g.fillRect(x + dx, y, len, th);
      }
    }
  });
  t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(3, 1);     // the pattern three times round, as the Unreal ring's
  return t;
}

// The lowest point of the level's hardware: every solid mesh but sprites, lines, things already part of a stage, and
// anything flat and far wider than the view (a level's own older floor).
export function hardwareFloor(scene, d) {
  let low = Infinity; const box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!(o.isMesh || o.isInstancedMesh) || o.isSprite || !o.visible || o.userData.studioStage || o.userData.flowAuditIgnore) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.isMeshBasicMaterial || m.isShaderMaterial || (m.transparent && m.opacity < 0.5) || m.depthWrite === false) return;
    box.setFromObject(o);
    if (box.isEmpty() || !Number.isFinite(box.min.y)) return;
    if (box.max.y - box.min.y < 0.02 * d && Math.max(box.max.x - box.min.x, box.max.z - box.min.z) > 6 * d) return;
    low = Math.min(low, box.min.y);
  });
  return Number.isFinite(low) ? low : 0;
}

// Adds the stage to a built level. `unit` is the level's metres per scene unit; `camera` its overview camera.
// A level's own floor gives the height and is hidden; otherwise the stage lies just under the lowest hardware.
export function addStudioStage(scene, { unit, camera, rack = false }) {
  const target = new THREE.Vector3(...camera.target), d = new THREE.Vector3(...camera.pos).distanceTo(target);
  // The level's own floor: the builder's (named 'Studio floor'), or on the rack the copy of it that arrives inside the
  // Blender model (one flat sheet at least 15 m square; only the rack is looked through this way, since the smaller
  // levels' boards are also flat and wide in their own units).
  const own = [], box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || o.userData.mirror) return;
    if (o.name === 'Studio floor') { own.push(o); return; }
    if (!rack || !o.material?.isMeshStandardMaterial) return;
    box.setFromObject(o);
    if (box.max.y - box.min.y < 0.01 && box.max.x - box.min.x >= 15 && box.max.z - box.min.z >= 15) own.push(o);
  });
  const y = own.length ? Math.max(...own.map(o => box.setFromObject(o).max.y)) : hardwareFloor(scene, d) - 0.01 * d;
  // The replaced floor is moved to a layer no camera draws, not hidden: the flow audit sizes its tolerances from the
  // extent of everything shown (tools/flow-audit.mjs), and with the rack's 20 m floor gone from that count it read the
  // first 8 mm of five routes, inside the part they start from, as passing through it.
  for (const o of own) { o.layers.set(31); o.castShadow = o.receiveShadow = false; o.userData.studioStage = true; o.name ||= 'Level floor (replaced by the studio stage)'; }
  const R = STAGE.ring.kr * d, H = STAGE.ring.kh * d, tile = STAGE.tileReal / unit;
  const stage = new THREE.Group(); stage.name = 'Studio stage'; stage.userData.studioStage = true;

  const faceRough = rack ? STAGE.rough.rack : STAGE.rough.close, jointRough = rack ? STAGE.jointRough.rack : STAGE.jointRough.close;
  const maps = tileMaps(faceRough, jointRough), repeat = 2 * R / tile, offset = 0.5 - ((repeat / 2) % 1);
  for (const t of [maps.colour, maps.rough]) { t.repeat.set(repeat, repeat); t.offset.set(offset, offset); }
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setRGB(...STAGE.floor), map: maps.colour, roughness: jointRough, roughnessMap: maps.rough, metalness: 0,
    // facing the key light from low down, a dark floor showed mostly the light's own glare (pale, warm, the tiles lost):
    // the directional lights' mirror share is cut, as the environment's is below
    specularIntensity: rack ? 0.22 : 0.15,
  }));
  floor.material.name = 'Studio floor satin tile';
  // seen from low down a satin floor mirrors the lighting environment's grey walls and reads as a pale sheet; the Unreal
  // stage's surroundings are dark, so the floor's share of the environment is cut to match
  floor.material.envMapIntensity = rack ? 0.22 : 0.45;
  floor.name = 'Studio stage floor'; floor.rotation.x = -Math.PI / 2; floor.position.set(target.x, y, target.z); floor.receiveShadow = !rack;   // the rack's floor takes no cast shadow (compute-art-direction.js: it read as a plinth); its baked contact shadow stays

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 128, 1, true), new THREE.MeshBasicMaterial({ map: ringTexture(), side: THREE.BackSide, fog: false, toneMapped: false }));
  ring.material.name = 'Studio ring wall';
  ring.name = 'Studio ring'; ring.position.set(target.x, y + H / 2, target.z);

  for (const o of [floor, ring]) { o.userData.studioStage = true; o.userData.flowAuditIgnore = 'stage'; o.castShadow = false; stage.add(o); }
  stage.userData.radius = R; stage.userData.floorY = y; stage.userData.tile = tile;
  scene.add(stage);
  return stage;
}
