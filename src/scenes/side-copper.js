// Side level: inside three copper cable plugs, one end of each. World unit = 1 cm.
// Electrical the whole way: copper traces on a paddle card, then twinax pairs in the cable. What differs is what sits
// in the path: nothing (passive DAC), one analog redriver on the receive lanes (ACC), or a DSP retimer handling both
// directions, one in each end (AEC). Each head is an OSFP plug of the part its card quotes (10/31/2026; research/
// hardware-audit-fixes-2026-10-30-optics.md): the card edge carries the OSFP pin list on the pluggable module's own
// contact layout, eight lanes each way, each lane's pair on one face of the card, transmit on the right half and
// receive on the left as seen from the host. Every head leaves in one cable of sixteen pairs (12/12/2026; NVIDIA's
// own twin-port cables split them into two of eight: side-geometry.js COPPER_TWINAX). The shell, card edge, lane
// pitch and gauge follow the cited parts; chips, card routing and the termination are representative (no labeled
// teardown is public).
import { THREE, MAT, Builder, flow, setup, materials, trace, label, lidBox, FLOW, COL, note } from './side-kit.js';
import {
  COPPER_HEADS, COPPER_HEAD_KIND, OSFP_HEAD, COPPER_CARD, COPPER_Z, COPPER_LANES, OSFP_PADS, PAD_SPAN, PAD_W, POWER_PAD_W, PAIR_HALF,
  COPPER_CHIP_Z, COPPER_SUPPLY, SUPPLY_W, copperChip, throughChip, copperLaneX, copperPairRoute, copperCableLine, COPPER_TWINAX,
} from './side-geometry.js';
import { componentView } from '../app/housing-frame.js';
import { tagHeat, balanceHeat, heatWeight, PART_W } from '../heat.js';

// A swept elliptical tube along a curve: offset (ox, oy) and radii (rx, ry) in the curve's own frame, which stays
// level (right = tangent x up). arc = [start, length] leaves a window open; cap closes the start end.
function sweep(curve, u0, u1, { ox = 0, oy = 0, rx, ry = rx, seg = 8, steps = 16, arc = [0, Math.PI * 2], cap = false }) {
  const pos = [], idx = [], up = new THREE.Vector3(0, 1, 0), closed = arc[1] >= Math.PI * 2 - 1e-6, ring = closed ? seg : seg + 1;
  const frame = u => {
    const c = curve.getPointAt(u), t = curve.getTangentAt(u);
    const right = new THREE.Vector3().crossVectors(t, up).normalize(), v = new THREE.Vector3().crossVectors(right, t).normalize();
    return [c, right, v];
  };
  for (let s = 0; s <= steps; s++) {
    const [c, right, v] = frame(u0 + (u1 - u0) * s / steps);
    for (let k = 0; k < ring; k++) {
      const a = arc[0] + arc[1] * k / seg;
      const p = c.clone().addScaledVector(right, ox + rx * Math.cos(a)).addScaledVector(v, oy + ry * Math.sin(a));
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let s = 0; s < steps; s++) for (let k = 0; k < seg; k++) {
    const a = s * ring + k, b = s * ring + (k + 1) % ring, c = a + ring, d = b + ring;
    idx.push(a, c, b, b, c, d);
  }
  if (cap) {
    const [c, right, v] = frame(u0), centre = c.clone().addScaledVector(right, ox).addScaledVector(v, oy), n = pos.length / 3;
    pos.push(centre.x, centre.y, centre.z);
    for (let k = 0; k < seg; k++) idx.push(n, (k + 1) % ring, k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// a flat strip `w` wide along points [x, y, z] that lie in one plane, at height y, mitred at its bends
function strip(points, w, y) {
  const P = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[2] - points[i - 1][2]) > 1e-6), pos = [], idx = [];
  P.forEach(([x, , z], i) => {
    const way = (a, b) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
    const a = i ? way(P[i - 1], P[i]) : way(P[0], P[1]), b = i < P.length - 1 ? way(P[i], P[i + 1]) : a, nx = -(a[1] + b[1]), nz = a[0] + b[0], k = w / (nx * -a[1] + nz * a[0]);
    pos.push(x + nx * k / 2, y, z + nz * k / 2, x - nx * k / 2, y, z - nz * k / 2);
    if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i, 2 * i + 1, 2 * i - 1);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
// a soft round falloff for glows that should read as light on the board, not as a disc
let softDot;
function softTex() {
  if (softDot) return softDot;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (softDot = new THREE.CanvasTexture(c));
}
// curve parameter where the pair crosses depth z (the route only ever moves toward -z)
const uAtZ = (curve, z) => { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (curve.getPointAt(m).z > z) lo = m; else hi = m; } return (lo + hi) / 2; };
// The paddle card's outline (OSFP MSA Figs. 3-11, 3-24): 18.77 mm at the contacts, a 16.25 mm neck behind them with
// 45° shoulders, then the card body. Extruded down from the top face.
function cardGeometry(C) {
  const a = C.w / 2, n = C.neck / 2, b = C.body / 2, [n0, n1] = C.neckAt, s = new THREE.Shape();
  const pts = [[a, C.front], [a, n0 + (a - n)], [n, n0], [n, n1], [b, n1 - (b - n)], [b, C.rear]];
  s.moveTo(-a, C.front);
  for (const [x, z] of pts) s.lineTo(x, z);
  for (const [x, z] of [...pts].reverse().slice(0, -1)) s.lineTo(-x, z);
  const g = new THREE.ExtrudeGeometry(s, { depth: C.t, bevelEnabled: false });
  g.rotateX(Math.PI / 2);                                   // shape y -> world z; extrusion depth -> world -y
  return g;
}

export function build({ quality, state, authoredHardware = false }) {
  const scene = setup(quality, 12), M = materials();
  const S = new Builder(), N = new Builder();
  const flows = [], dataFlows = [], heatFlows = [];
  const C = COPPER_CARD, Z = COPPER_Z, H = OSFP_HEAD, W = H.W, cardY = C.y, cardTop = C.y + C.t / 2, cardBottom = C.y - C.t / 2;
  const z0 = C.front + 0.2, zc = COPPER_CHIP_Z, cardRear = C.rear, term = Z.term;
  const housingEdge = new THREE.MeshStandardMaterial({ color: 0x8997a5, metalness: 0.78, roughness: 0.33 });
  const foil = new THREE.MeshStandardMaterial({ name: 'Twinax foil shield', color: 0xb4bcc6, metalness: 0.85, roughness: 0.36, side: THREE.DoubleSide });
  // Named so the Blender pass can give the plating its own finish.
  const padGold = new THREE.MeshStandardMaterial({ name: 'Gold contact pads', color: 0xffc56e, metalness: 0.72, roughness: 0.3 });
  // Twinax construction (US20160073559A1: a signal pair of two conductors and an insulating layer, covered by a shield
  // tape and a drain wire). Gauge by cable type (side-geometry.js COPPER_TWINAX): 30 AWG conductors in 0.72 mm insulation
  // for the DAC and ACC, 32 AWG in 0.57 mm for the AEC; insulation, foil and drain sizes are representative.
  // Each head's sixteen pairs gather into one round cable.
  const dielectric = new THREE.MeshStandardMaterial({ name: 'Twinax dielectric', color: 0xe9e5d8, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  const conductor = new THREE.MeshStandardMaterial({ name: 'Twinax conductor copper', color: 0xe0a080, metalness: 0.75, roughness: 0.32 });
  const drain = new THREE.MeshStandardMaterial({ name: 'Tinned drain wire', color: 0xc9ccd0, metalness: 0.85, roughness: 0.3 });
  const solder = new THREE.MeshStandardMaterial({ name: 'Solder fillet', color: 0xd9dbde, metalness: 0.85, roughness: 0.22 });
  const card = cardGeometry(C);
  const heads = [], powerGlows = [], heatGlows = [], powerDraw = [], powerRuns = [];
  // the lights that lie on the cards, and how lit they are: the wrapper lowers and dims them as the plugs close
  const boardLights = new THREE.Group(), boardLightK = { value: 1 }; scene.add(boardLights);
  COPPER_HEADS.forEach(([kind, hx]) => {
    const T = COPPER_TWINAX[kind], DIEL = T.diel, COND = T.cond, K = T.diel / 0.036, DRAIN = 0.0175 * K;
    const stopZ = H.back - H.stop[COPPER_HEAD_KIND[kind].top];
    if (!authoredHardware) {
      // Bottom case (walls from the forward stop forward, the sled behind it) and the lifted cover: mechanical detail
      // only, with the paddle card still lifted clear so the signal chains remain legible. Blender authors the real shell.
      S.box(W, 0.1, H.back - H.front, MAT.darkSteel, hx, 0.05, (H.back + H.front) / 2);
      for (const dx of [-W / 2 + 0.05, W / 2 - 0.05]) {
        S.box(0.1, 0.555, stopZ - H.front, MAT.darkSteel, hx + dx, 0.2775, (stopZ + H.front) / 2);
        N.box(0.07, 0.025, stopZ - H.front - 0.05, housingEdge, hx + dx, 0.56, (stopZ + H.front) / 2);
      }
      lidBox(scene, M, W, H.back - H.front, [hx, 2.3, (H.back + H.front) / 2]);
    }
    S.add(card, MAT.pcb, hx, cardTop, 0);
    // 30 contacts a face (OSFP_PADS: the module's layout); lengths stagger ground, power, then signal and control.
    for (const p of OSFP_PADS) {
      const [f0, f1] = PAD_SPAN[p.kind], y = p.face === 'top' ? cardTop + 0.00125 : cardBottom - 0.00125;
      N.box(p.kind === 'p' ? POWER_PAD_W : PAD_W, 0.0045, f1 - f0, padGold, hx + p.x, y, C.front - (f0 + f1) / 2);
    }
    // the ID memory every plug carries, on the power line in the centre channel (Blender authors it as a leaded
    // SOT-23-class package at the same place)
    if (!authoredHardware) S.box(0.18, 0.05, 0.16, MAT.pcbBlack, hx, cardTop + 0.025, zc + 1.95);
    const chip = copperChip(kind, hx), chipFront = zc + (chip ? chip.d / 2 : 0), chipBack = zc - (chip ? chip.d / 2 : 0);
    // each lane's routed traces, on its own face; a bottom-face lane that reaches the top-side chip jogs half a pitch
    // outward past the neck, climbs a via, crosses the chip, comes back down and jogs back before its termination
    const faceY = top => top ? cardTop + 0.002 : cardBottom - 0.002;
    const via = (x, z) => {
      N.cyl(0.011, C.t + 0.004, MAT.copper, x, cardY, z, 10);
      for (const y of [cardTop + 0.0025, cardBottom - 0.0025]) N.cyl(0.022, 0.005, MAT.copper, x, y, z, 14);
    };
    for (const lane of COPPER_LANES) {
      const x = copperLaneX(hx, lane), xj = copperLaneX(hx, lane, true), through = chip && throughChip(kind, lane), yL = faceY(lane.top);
      for (const [d, padX] of [[-PAIR_HALF, Math.min(lane.p, lane.n)], [PAIR_HALF, Math.max(lane.p, lane.n)]]) {
        // breakout: from the pad (0.6 mm pitch) into the routed pair, on the lane's own face
        trace(N, [hx + padX, Z.padRear + 0.02], [x + d, Z.padRear - 0.1], yL, 0.016);
        if (!through) trace(N, [x + d, Z.padRear - 0.1], [x + d, term], yL, 0.016);
        else if (lane.top) { trace(N, [x + d, Z.padRear - 0.1], [x + d, chipFront], yL, 0.016); trace(N, [x + d, chipBack], [x + d, term], yL, 0.016); }
        else {
          const yT = faceY(true);
          trace(N, [x + d, Z.padRear - 0.1], [x + d, Z.jog[0]], yL, 0.016); trace(N, [x + d, Z.jog[0]], [xj + d, Z.jog[1]], yL, 0.016);
          trace(N, [xj + d, Z.jog[1]], [xj + d, Z.viaUp], yL, 0.016); via(xj + d, Z.viaUp);
          trace(N, [xj + d, Z.viaUp], [xj + d, chipFront], yT, 0.016); trace(N, [xj + d, chipBack], [xj + d, Z.viaDown], yT, 0.016);
          via(xj + d, Z.viaDown);
          trace(N, [xj + d, Z.viaDown], [xj + d, Z.jogBack[0]], yL, 0.016); trace(N, [xj + d, Z.jogBack[0]], [x + d, Z.jogBack[1]], yL, 0.016);
          trace(N, [x + d, Z.jogBack[1]], [x + d, term], yL, 0.016);
        }
      }
    }
    // the twinax pairs: two insulated conductors and a drain wire in an oval foil shield, from the rear termination on
    // the lane's own face into its cable's round pack
    for (const lane of COPPER_LANES) {
      const x = copperLaneX(hx, lane), s = lane.top ? 1 : -1, face = lane.top ? cardTop : cardBottom;
      for (const d of [-PAIR_HALF, PAIR_HALF]) {
        // solder termination: the stripped conductor steps from its insulation onto its pad, under a fillet
        N.strut([x + Math.sign(d) * DIEL, face + s * DIEL, cardRear - 0.02], [x + d, face + s * 0.014, term - 0.02], COND, conductor, 6);
        N.add(new THREE.SphereGeometry(1, 8, 5), solder, x + d, face + s * 0.006, term - 0.01, 0, 0, 0, 0.022, 0.011, 0.07);
      }
      const curve = new THREE.CatmullRomCurve3(copperPairRoute(kind, hx, lane).map(p => new THREE.Vector3(...p)), false, 'centripetal');
      for (const sx of [-1, 1]) {
        N.add(sweep(curve, 0, 1, { ox: sx * DIEL, rx: DIEL, seg: 8, steps: 14, cap: true }), dielectric);
        N.add(sweep(curve, 0, 1, { ox: sx * DIEL, rx: COND, seg: 5, steps: 12 }), conductor);
      }
      // the drain rides on the pair's card-facing side and drops to its ground pad beside the pair, toward the centre
      const drainY = s * Math.sqrt((DIEL + DRAIN) ** 2 - DIEL ** 2);
      N.add(sweep(curve, 0, 1, { oy: drainY, rx: DRAIN, seg: 5, steps: 12 }), drain);
      const gx = x - Math.sign(lane.x) * 0.09;
      N.strut([x, face + s * DIEL + drainY, cardRear - 0.02], [gx, face + s * 0.012, term - 0.03], DRAIN, drain, 6);
      N.box(0.05, 0.005, 0.13, MAT.copper, gx, face + s * 0.0025, term - 0.02);
      N.add(new THREE.SphereGeometry(1, 8, 5), solder, gx, face + s * 0.007, term - 0.03, 0, 0, 0, 0.026, 0.011, 0.06);
      // foil: stripped back 1 mm, then opened across the top for 6 mm (illustration), then closed into the jacket
      const uFoil = uAtZ(curve, cardRear - 0.12), uOpen = uAtZ(curve, cardRear - 0.72), foilShape = { oy: s * 0.01 * K, rx: 0.078 * K, ry: 0.062 * K, seg: 12 };
      N.add(sweep(curve, uFoil, uOpen, { ...foilShape, steps: 6, arc: [Math.PI * 0.89, Math.PI * 1.22] }), foil);
      N.add(sweep(curve, uOpen, 1, { ...foilShape, steps: 14 }), foil);
    }
    // Native stand-in jackets: one per cable, along its own line (Blender authors the housing, boots and jackets).
    if (!authoredHardware) N.add(sweep(new THREE.CatmullRomCurve3(copperCableLine(kind, hx, { n: 24 }).map(p => new THREE.Vector3(...p)), false, 'centripetal'), 0, 1, { rx: T.jacket, seg: 24, steps: 40, cap: true }), MAT.polymer);
    if (chip) {
      if (!authoredHardware) S.box(chip.w, chip.h, chip.d, MAT.silicon, chip.x, cardTop + chip.h / 2, zc);
      // AEC: power inductors on the supply line ahead of the retimer (representative placement)
      if (kind === 'aec' && !authoredHardware) for (let i = 0; i < 3; i++) S.box(0.2, 0.16, 0.2, MAT.inductor, hx, cardTop + 0.08, zc + 0.78 + i * 0.26);
    }
    // flows: transmit from the host into the cable, receive from the cable to the host, through the chip if there is one
    for (const lane of COPPER_LANES) {
      const x = copperLaneX(hx, lane), xj = copperLaneX(hx, lane, true), yF = cardTop + 0.01, yB = cardBottom - 0.01, yL = lane.top ? yF : yB;
      const through = chip && throughChip(kind, lane), inChip = cardTop + 0.035;
      // host contact -> pad pair -> breakout -> routed pair, on its own face
      const pts = [[hx + lane.x, yL, C.front + 1.0], [hx + lane.x, yL, Z.padRear + 0.02], [x, yL, Z.padRear - 0.1]];
      // Electrical transfer inside the opaque IC stays below its printed top.
      if (through && lane.top) pts.push([x, yF, chipFront], [x, inChip, chipFront], [x, inChip, chipBack], [x, yF, chipBack]);
      else if (through) pts.push([x, yB, Z.jog[0]], [xj, yB, Z.jog[1]], [xj, yB, Z.viaUp], [xj, yF, Z.viaUp], [xj, yF, chipFront], [xj, inChip, chipFront],
        [xj, inChip, chipBack], [xj, yF, chipBack], [xj, yF, Z.viaDown], [xj, yB, Z.viaDown], [xj, yB, Z.jogBack[0]], [x, yB, Z.jogBack[1]]);
      // on through the cable to its far end, out of the picture (12/26/2026; the cables were cut 2 cm behind the plugs before)
      pts.push([x, yL, term], ...copperPairRoute(kind, hx, lane, { whole: true, n: 42 }));
      const route = flow(lane.rx ? pts.reverse() : pts, 'eth', { ...FLOW.elec, count: 32, size: .016, k: 3.6 });
      // Full strength on the card. In the jacket the sixteen close up into one bright bundle that hid the cable and its color
      // (review 12/26/2026): from the ferrule on, one lane each way a port goes on to show the direction, softly, and the others fade out.
      const on = lane.lane === 2 || lane.lane === 6 ? .5 : 0;
      route.fade = p => on + (1 - on) * THREE.MathUtils.smoothstep(p.z, -8.6, -6.2);
      route.onCard = z0 + 1 + 8.6;                                  // cm of it before it has faded
      dataFlows.push(route);
    }
    // Port power enters on the top face's joined power pad (pins 45-46) and runs down the centre channel to the chip.
    if (chip) {
      // The AEC's stops at the row of three inductors in front of the chip, which hands the power on: run through to the chip it
      // poked out of the first one's face and again behind the last. It follows its trace round the ID memory (12/26/2026).
      const yS = cardTop + 0.008, laid = COPPER_SUPPLY[kind].map(([x, z]) => [hx + x, yS, z]);
      const supply = [[hx, yS, z0 + 0.8], ...laid];
      for (let i = 1; i < laid.length; i++) trace(N, [laid[i - 1][0], laid[i - 1][2]], [laid[i][0], laid[i][2]], cardTop + 0.002, 0.04);
      const f = flow(supply, 'v33', { ...FLOW.power, count: 8, size: 0.042 });
      flows.push(f);
      // the same supply as one run, up to the chip, for the closed plug (closed-flows.js lineThrough): the capacitors in front of
      // the AEC's chip, where the route above hands over, are out of sight in there, and their trace goes on under them
      powerRuns.push({ points: [[hx, yS, C.front + .3], ...laid.slice(1), ...(kind === 'aec' ? [[hx, yS, chipFront - .1]] : [])], role: 'v33' });
      // Power layer only: the supply trace glows as energized copper, and the port's power pad pulses where it enters.
      // Lit just under white: at 2.2 times the flow's own (already lifted) color it bloomed into a white bar as wide as
      // the chip's leads, with no edge and no color (close-up review 12/25/2026, L9.8).
      const lit = f.base.color.clone(); lit.multiplyScalar(1.05 / Math.max(lit.r, lit.g, lit.b));
      const hot = new THREE.MeshBasicMaterial({ color: lit, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
      const line = new THREE.Group();
      // one strip, as wide as the trace and lying on it, through its bends (bars of their own width floated beside it)
      hot.polygonOffset = true; hot.polygonOffsetFactor = -2; hot.polygonOffsetUnits = -4;
      line.add(new THREE.Mesh(strip(laid, SUPPLY_W, cardTop + 0.0016), hot));
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: softTex(), color: lit, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      pad.rotation.x = -Math.PI / 2; pad.position.set(hx, cardTop + 0.006, C.front - 0.21);
      line.add(pad); line.userData.pad = pad; line.visible = false;
      boardLights.add(line); powerGlows.push(line);
    }
    // Energy transfer, not coolant or a claimed thermal-interface construction. The display gap to the lifted cover
    // is deliberately schematic. Strands, glow and haze follow the site's one log rule (src/heat.js) on each chip's
    // watts (PART_W.copper); the passive DAC has no chip and draws none.
    const chipW = PART_W.copper[kind], chipK = heatWeight(chipW, PART_W.copper.aec);
    if (chip && chipK) {
      const ctop = cardTop + chip.h;
      [-0.36, -0.18, 0, 0.18, 0.36].forEach((u, k) => {
        const dx = u * chip.w, dz = (k % 2 ? 0.2 : -0.12) * chip.d;
        heatFlows.push(flow([[chip.x + dx, ctop, zc + dz], [chip.x + dx * 1.1, 2.44, zc + dz],
          [chip.x + dx * 1.9, 3.3 + Math.abs(u) * 0.3, zc + dz - 0.3]], 'hot', { ...FLOW.heat, count: 4, size: 0.05 }));
        tagHeat(heatFlows[heatFlows.length - 1], kind, chipW);
      });
      const hot = heatFlows[heatFlows.length - 1].base.color;
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softTex(), color: hot.clone().multiplyScalar(1.8), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      glow.rotation.x = -Math.PI / 2; glow.scale.set(Math.min(chip.w * 1.5, C.body - 2 * Math.abs(chip.x - hx)), chip.d * 1.6, 1); glow.position.set(chip.x, ctop + 0.004, zc);
      const haze = [0, 1, 2, 3].map(i => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: hot.clone().multiplyScalar(1.2), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.userData.phase = i / 4; return sp;
      });
      const g = new THREE.Group(); g.add(glow, ...haze); g.visible = false;
      g.userData = { glow, haze, x: chip.x, z: zc, top: ctop, w: chip.w, k: chipK };
      boardLights.add(g); heatGlows.push(g);
    }
    // where the power is spent: the shared power-draw glow on the card around the active package (src/power-glow.js);
    // the passive DAC end's 0.1 W is under the rule's threshold and draws none
    powerDraw.push({ id: kind, part: kind, watts: PART_W.copper[kind], at: chip ? [chip.x, cardTop + 0.0065, zc] : [hx, cardTop + 0.0065, zc],
      size: chip ? [chip.w, chip.d] : [0.4, 0.4],
      // a tint on the card round the package, stopping at the card's edge: the AEC's reached through the side wall
      margin: 0.22 * Math.sqrt(chip ? chip.w * chip.d : 0.16), gain: 0.5, fill: 0.02, clip: [hx - C.body / 2, C.rear, hx + C.body / 2, C.neckAt[1]] });
    heads.push({ kind, x: hx, chip });
  });
  scene.add(S.build()); scene.add(N.build({ cast: false }));
  // a warm key from camera-left for the Power layer only: the port feeding the plug sets the mood
  const warm = new THREE.DirectionalLight(0xffc27a, 0); warm.name = 'Copper power warm key';
  warm.position.set(-9, 8, 6); warm.target.position.set(0, 0.8, 0); scene.add(warm, warm.target);
  balanceHeat(heatFlows);
  [flows, dataFlows, heatFlows].forEach(a => a.forEach(f => scene.add(f.group)));

  // The captions stand clear of every plug, each beside its own nose (scene-captions.js; captionsKeepOff in side-links-blender.js):
  // to the left of it as the overview looks (LEFT is the picture's left on the card's plane), the notes together in the empty
  // corner under the cables. A phone has no room beside the plugs: there they stand in a stair under the noses. Where room is
  // short a plug's own caption goes first, then the heading, then the notes.
  const put = (own, rank, ...args) => Object.assign(label(scene, ...args).userData.caption, { own: quality.mobile ? null : own, rank }), LEFT = [-0.53, 0.848];
  const nose = hx => [hx + LEFT[0] * 4.1, 0.4, z0 + LEFT[1] * 4.1];
  const at = (wide, phone) => quality.mobile ? phone : wide;
  put(null, 1, 'Copper cables · one end of each', at([10.1, 0.4, -6.6], [0, 0.4, z0 + 4.25]), '#e8ecf2', 0.34);
  put(null, 2, 'OSFP shells to scale; cards representative', at([10.65, 0.4, -6.25], [0, 0.4, z0 + 7]), note, 0.18);
  // each head's caption carries its cable's wire gauge (COPPER_TWINAX): the AEC's thinner 32 AWG cable is its visible advantage
  const awg = kind => `${COPPER_TWINAX[kind].awg} AWG`;
  put('dac', 0, `DAC · passive · flat top · ${awg('dac')}`, at(nose(-4.6), [-4.6, 0.4, z0 + 0.95]), '#e8ecf2', 0.2);
  put('acc', 0, `ACC · receive redriver · ${awg('acc')}`, at(nose(0), [0, 0.4, z0 + 2.05]), '#e8ecf2', 0.2);
  put('aec', 0, `AEC · retimer, both ways · ${awg('aec')}`, at(nose(4.6), [4.6, 0.4, z0 + 3.15]), '#e8ecf2', 0.2);
  for (const hx of [-4.6, 0, 4.6]) { label(scene, 'RX', [hx - 0.5, 1.35, z0 + 0.35], COL.rx, 0.14); label(scene, 'TX', [hx + 0.5, 1.35, z0 + 0.35], COL.tx, 0.14); }
  label(scene, 'Electrical · traces, then twinax pairs', [0, 2.2, H.front - 1.1], COL.elec, 0.16);
  put(null, 3, 'Pair shields opened for illustration', at([11.2, 0.4, -5.9], [0, 0.4, z0 + 8.3]), note, 0.13);

  const hs = {}, heatHotspots = {};
  for (const h of heads) {
    // On the package top: marks are small laser-etch bars, so the pin never sits over printed text.
    const focus = [h.chip?.x ?? h.x, h.chip ? cardTop + h.chip.h + 0.04 : 1.12, zc];
    // The middle pin sits on the card just ahead of its redriver, so in the overview its caption runs on its own
    // baseline instead of into the AEC pin beside it. Views still frame the chip itself.
    hs[h.kind] = { pos: h.kind === 'acc' ? [focus[0], cardTop + 0.02, zc + h.chip.d / 2 + 0.75] : focus };
    hs[h.kind].view = componentView(focus, [1.3, 1.55, 3.0], h.kind === 'dac' ? [2.45, .45, 3.1] : h.kind === 'acc' ? [1.9, .45, 1.9] : [2.5, .5, 2.0]);
    if (h.kind === 'dac') hs.dac.label = 'over';                    // to the right of its pin it ran on over the ACC
    if (h.chip) heatHotspots[h.kind] = hs[h.kind];
  }
  return {
    scene, flows, dataFlows, heatFlows, powerDraw, powerRuns, boardLights, boardLightK,
    camera: { pos: [0, 12.5, 14], target: [0, 0.9, 0], near: 0.05, far: 300, min: 1.5, max: 60, portrait: { pos: [0, 18, 22], target: [0, 0.6, 0.5] } },
    hotspots: { dac: hs.dac, acc: hs.acc, aec: hs.aec },
    dataHotspots: { dac: hs.dac, acc: hs.acc, aec: hs.aec },
    heatHotspots,
    update(t = 0) {
      const on = state?.mode === 'power';
      for (const g of powerGlows) {
        g.visible = on;
        if (on) {
          const k = 0.8 + 0.2 * Math.sin(t * 3.2);
          g.userData.pad.scale.setScalar(k); g.userData.pad.material.opacity = (0.25 + 0.25 * k) * boardLightK.value;
          for (const bar of g.children) if (bar !== g.userData.pad) bar.material.opacity = 0.8 * boardLightK.value;
        }
      }
      warm.intensity = on ? 1.4 : 0;
      // Heat layer: the package top glows and a warm haze rises off it toward the lifted case.
      const heat = state?.mode === 'heat';
      // In a part close-up the camera sits low over one package, so the full plume would climb behind the level
      // title and wash out the pin caption: there the haze stays short and faint and the package glow dims.
      const close = !!state?.selected;
      // From the overview it is a breath of warmth, not a cloud: at 0.15 it hid the very chip that makes the heat (L9.8).
      const lit = boardLightK.value, rise = close ? 0.75 : 1.5, hazeK = (close ? 0.05 : 0.055) * lit, grow = close ? 0.6 : 0.9;
      for (const g of heatGlows) {
        g.visible = heat; if (!heat) continue;
        const { glow, haze, x, z, top, w, k } = g.userData;
        glow.material.opacity = k * lit * (close ? 0.16 + 0.05 * Math.sin(t * 2.1) : 0.2 + 0.05 * Math.sin(t * 2.1));
        for (const sp of haze) {
          const p = (t * 0.32 + sp.userData.phase) % 1;
          sp.position.set(x, top + 0.15 + p * rise, z - p * 0.2);
          sp.scale.setScalar(w * (0.7 + p * grow));
          sp.material.opacity = k * hazeK * Math.sin(Math.PI * p);
        }
      }
      return on || heat;
    },
  };
}
