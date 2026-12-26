// The GPU package, described once. The tray level (tray.js, tray-rubin.js) and the chip level (chip.js) both build the
// substrate, interposer, dies and HBM stacks from these numbers, the tray at its lower detail and in tray units (10 cm);
// tools/blender/export-native-reference.mjs writes them to tools/blender/references/gpu-package.json for the Blender
// scripts (build-compute.py), and gpu-package.test.ts fails when any level draws something else.
//
// Frame: centimeters, origin at the package centre, x across the tray / board, z along it (the front is +z at the tray
// level), so a package is the same shape and way round at both levels. Sizes are footprints; heights stay with the level
// that draws them (the chip level explodes the layers, the tray stacks them flat).
//
// What is sourced and what is chosen (cited on the chip level's cards through evidence.js 'gpu-package-geometry';
// research/hardware-audit-fixes-2026-10-30-chip.md has the 10/30/2026 changes and their sources):
//   H100 (SXM5)  die 814 mm2 and one die, five working HBM3 stacks on a six-site CoWoS-S interposer: NVIDIA Hopper
//                architecture in-depth. Package about 5.5 x 5.8 cm: an estimate scaled from SXM5 photos (Locuza,
//                2022); NVIDIA does not publish it. Die aspect, interposer size and stack positions are drawn, not
//                published: the die is 26 mm wide (the reticle field) and as deep as 814 mm2 allows. The SK hynix
//                HBM3 stacks are drawn 10.6 x 10 mm, within 4% of SK hynix's "10x11 mm base" (sth-skhynix-hbm-hc2026).
//   B200 / B300  two reticle-limit dies joined by NV-HBI and eight HBM3E stacks on CoWoS-L (NVIDIA Blackwell
//                platform release; Blackwell Ultra blog). NVIDIA publishes no die size: the trade press reports
//                "over 800 mm2" each and ">1600mm2" for the pair (wccftech-nv-hbi, the heat card's source), so each
//                die is drawn 25.5 x 32 mm (816 mm2), just inside the 26 x 33 mm reticle field, and the pair (16.3 cm2)
//                matches the card's "16 cm2". HBM3E per supplier: B200 carries SK hynix stacks (TechInsights,
//                techinsights-b200-packaging), drawn 10 x 11 mm, SK hynix's "10x11 mm base" (sth-skhynix-hbm-hc2026);
//                the HGX B300 TechInsights opened carries Micron 12-high stacks (techinsights-hgx-b300-hbm), drawn
//                11 x 11 mm, Micron's own brief (micron-hbm3e-brief). Each stack's long side runs away from the die
//                edge, as NVIDIA's Rubin renders show for HBM4. NVIDIA publishes no package, interposer or placement:
//                the 6.2 x 5.9 cm interposer and 8.4 cm substrate stay representative (no source ties a better value
//                to B200; the audit's 3.3-3.5 reticle and photo-ratio estimates are indirect), and four stacks above and
//                four below the dies is the arrangement the GTC 2024 display sample shows.
//   Rubin        two compute dies and eight 12-high HBM4 stacks are published (NVIDIA). NVIDIA's own package render
//                (nvidia-rubin-gpu-architecture-blog) shows the dies side by side with four stacks above and four
//                below, as drawn; its chip diagram puts NVLink-C2C at one outer die edge and NVLink 6 with PCIe at the
//                other, each behind an NV-HBI interface, and the trade press reads one or two I/O chiplets there
//                (tomshardware-vera-rubin-superchip): drawn as two I/O dies, size representative (evidence
//                'rubin-io-dies'). HBM4 stacks are SK hynix's 12.4 x 11 mm (Hot Chips 2026). The lid NVIDIA showed
//                measures about 8.1 x 9.5 cm, scaled from the SOCAMM2 modules (90 mm) beside Vera in the same photo,
//                so the substrate is drawn 9.8 x 8.4 cm under a 9.5 x 8.1 cm lid; the interposer is the drawn silicon
//                plus margins. On the board the package sits a quarter turn from the frame here (tray.turn): NVIDIA's
//                Vera Rubin superchip render runs the dies along the board with the HBM at its sides, and the lids are
//                portrait in NVIDIA's photo. Die size stays Blackwell's (evidence 'rubin-die-area').
export const GPU_PACKAGE_UNIT_CM = 1;

// Heights the levels share (cm), 12/26/2026: the package as it ships, closed (tools/blender/build-compute.py chip_hardware,
// chip.js, tools/patch-tray-packages.mjs). A finished CoWoS package is ground flat: the dies and the memory end in one plane and dark
// mold fills what is between them (ServeTheHome's photo of Blackwell and H100 in hand, GTC 2024), so closed, a stack is as high as a die.
// Taken apart, the stacks are drawn three times as high, cut open, so their layers can be seen (evidence 'hbm-stack-drawing').
//   ring   the metal ring's thickness on the substrate; the dies' top stands `ringBelow` above it (H100's ring is as much thicker as its stiffener.thick says)
//   mold   how far the mold's ground top lies under the silicon's: the hairline at every die's edge
//   lid    the heat spreader's plate; its skirt (each package's lid.skirt) comes down on the ring
//   bead   the underfill: how far it runs out from the interposer's foot, and the same from the substrate's foot on the board
export const PACKAGE_HEIGHTS = { die: 0.08, stack: 0.08, stackOpen: 0.24, mold: 0.002, ring: 0.2, ringBelow: 0.07, lid: 0.14, tim: 0.02, bead: 0.05, boardBead: 0.07 };

// HBM stack footprints (cm): w along x, d along z in the package frame. Each stack's long side runs away from the die
// edge it faces (z on the two-die packages, x on H100).
const HBM = {
  h100: { w: 1.06, d: 1.0 },     // SK hynix HBM3, "10x11 mm base" (sth-skhynix-hbm-hc2026); drawn within 4%
  gb200: { w: 1.0, d: 1.1 },     // SK hynix HBM3E, "10x11 mm base" (techinsights-b200-packaging names SK hynix)
  gb300: { w: 1.1, d: 1.1 },     // Micron 12-high HBM3E, "11mm x 11mm x 0.72mm" (micron-hbm3e-brief, techinsights-hgx-b300-hbm)
  rubin: { w: 1.1, d: 1.24 },    // SK hynix HBM4, "12.4x11 mm footprint" (sth-skhynix-hbm-hc2026)
};
// Each die 25.5 x 32 mm (816 mm2): over 800 mm2 each, >1600 mm2 the pair, inside the reticle field. The pair sits 1.2 mm
// apart across the NV-HBI seam (not published), two stacks centred on each die's edge above and below.
const TWIN_DIE = { w: 2.55, d: 3.2, x: 1.335 };
const TWIN_SITES_X = [-1.97, -0.7, 0.7, 1.97];
// a stack's centre: the die edge, a 1 mm gap, then half the stack
const twinSiteZ = hbm => TWIN_DIE.d / 2 + 0.1 + hbm.d / 2;

// Two-die package: B200 (GB200), B300 (GB300) and Rubin.
function twin(id, label, extra = {}) {
  const hbm = HBM[id], z = twinSiteZ(hbm);
  return {
    id, label, hbmEdge: 'z',
    substrate: { w: 8.4, d: 8.4 },     // chosen, not sourced: the chip card's "Substrate size, as drawn" row is Assumed
    interposer: { w: 6.2, d: 5.9 },    // chosen, not sourced; no card row shows it
    dies: [-1, 1].map(s => ({ x: s * TWIN_DIE.x, z: 0, w: TWIN_DIE.w, d: TWIN_DIE.d })),
    io: [],                            // separate I/O dies (Rubin only)
    hbm: { ...hbm, sites: TWIN_SITES_X.flatMap(x => [-z, z].map(zz => [x, zz])), spare: -1 },
    // chip-level only: the heat spreader footprint, board and ball grid, stiffener ring, capacitor clusters
    lid: { w: 7.2, d: 7.0, skirt: 0.085 },   // the skirt rests on the ring
    bga: { pitch: 0.3, n: 26, half: 3.75, r: 0.1 },
    // the wide pale metal ring of the photo: about a tenth of the package's width a side, its opening 6.7 cm across. What is left of
    // the substrate inside it is a narrow margin with one row of tiny parts (n of them a cluster).
    stiffener: { w: 8.3, d: 8.3, band: 0.8 },
    fiducial: [3.23, 3.15],
    capClusters: [...[-1, 1].flatMap(zs => [-2.2, 0, 2.2].map(x => ({ x, z: zs * 3.2, alongX: true, n: 7 }))),
      ...[-1, 1].flatMap(xs => [-1.8, 0, 1.8].map(z => ({ x: xs * 3.275, z, alongX: false, n: 7 })))],
    tray: { turn: false },
    ...extra,
  };
}

// Rubin's I/O dies: 8 x 30 mm (representative), 1.2 mm beyond each compute die's outer edge, the gap of the NV-HBI seam.
const RUBIN_IO = { w: 0.8, d: 3.0 };
const rubinIoX = TWIN_DIE.x + TWIN_DIE.w / 2 + 0.12 + RUBIN_IO.w / 2;

export const GPU_PACKAGE = {
  h100: {
    id: 'h100', label: 'H100 SXM5', hbmEdge: 'x',
    substrate: { w: 5.5, d: 5.8 },     // one analyst's photo-scaled estimate; the card row is Assumed
    interposer: { w: 5.12, d: 3.7 },   // chosen, not sourced; no card row shows it
    dies: [{ x: 0, z: 0, w: 2.6, d: 3.13 }],
    io: [],
    // six sites, five working stacks and a blank spacer at the last one (+x, +z)
    hbm: { ...HBM.h100, sites: [-1.98, 1.98].flatMap(x => [-1.12, 0, 1.12].map(z => [x, z])), spare: 5 },
    lid: { w: 5.2, d: 4.4, skirt: 0 },
    bga: { pitch: 0.2, n: 26, half: 2.5, r: 0.07 },
    // the interposer fills the width of this substrate, so the ring is narrow at its sides (band) and wide in front and behind (bandD)
    // and it reaches almost to the dies' plane: with so little of it to see at the sides, a lower one read as a rail under a raised block
    stiffener: { w: 5.44, d: 5.74, band: 0.13, bandD: 0.5, thick: 0.25 },
    fiducial: [2.36, 2.16],
    capClusters: [-1, 1].flatMap(zs => [-1.5, 0, 1.5].map(x => ({ x, z: zs * 2.14, alongX: true, n: 9 }))),
    tray: { turn: false },
  },
  gb200: twin('gb200', 'B200'),
  gb300: twin('gb300', 'B300'),
  rubin: twin('rubin', 'Rubin', {
    // the drawn silicon (I/O dies to x = +-3.53, HBM4 to z = +-2.94) plus about 2.5 mm: representative
    interposer: { w: 7.6, d: 6.4 },
    // photo-scaled from NVIDIA's lidded Rubin (lid about 8.1 x 9.5 cm on the board, portrait), turned into this frame
    substrate: { w: 9.8, d: 8.4 },
    io: [-1, 1].map(s => ({ x: s * rubinIoX, z: 0, ...RUBIN_IO })),
    lid: { w: 9.5, d: 8.1, skirt: 0.085, solid: true },   // solid: the part ships under it, so the closed package wears it
    // a wider ball pitch spreads the same 26 x 26 grid past the wider interposer, so the NVLink lanes still step outward
    bga: { pitch: 0.32, n: 26, half: 4.0, r: 0.1 },
    stiffener: { w: 9.6, d: 8.2, band: 0.65 },
    fiducial: [4.0, 3.33],
    // rows of tiny parts all round the margin, as NVIDIA's renders of the open package show
    capClusters: [...[-1, 1].flatMap(zs => [-2.4, 0, 2.4].map(x => ({ x, z: zs * 3.38, alongX: true, n: 14 }))),
      ...[-1, 1].flatMap(xs => [-1.7, 1.7].map(z => ({ x: xs * 4.03, z, alongX: false, n: 16 })))],
    tray: { turn: true },
  }),
};

export const gpuPackage = id => GPU_PACKAGE[id];
/** The host board the package level cuts square: a 1.2 cm margin around the substrate. */
export const gpuBoardCm = id => Math.max(GPU_PACKAGE[id].substrate.w, GPU_PACKAGE[id].substrate.d) + 2.4;

/** Flat list of the physical parts, in the order every level draws them: substrate, interposer, dies, I/O dies, HBM sites. */
export function packageParts(id) {
  const p = GPU_PACKAGE[id];
  return [
    { kind: 'substrate', x: 0, z: 0, ...p.substrate },
    { kind: 'interposer', x: 0, z: 0, ...p.interposer },
    ...p.dies.map((d, i) => ({ kind: 'die', i, ...d })),
    ...p.io.map((d, i) => ({ kind: 'iodie', i, ...d })),
    ...p.hbm.sites.map(([x, z], i) => ({ kind: p.hbm.spare === i ? 'spacer' : 'hbm', i, x, z, w: p.hbm.w, d: p.hbm.d })),
  ];
}

/**
 * A part in the board's frame: packages with tray.turn sit a quarter turn on the board (package +x along the board's
 * -z, package +z along its +x), so footprints swap. Applied to footprints and centres alike; turnBack undoes it.
 */
export const turnPart = (o, turn) => turn ? { ...o, x: o.z ?? 0, z: -(o.x ?? 0), w: o.d, d: o.w } : o;
export const turnBack = (o, turn) => turn ? { ...o, x: -(o.z ?? 0), z: o.x ?? 0, w: o.d, d: o.w } : o;

/** The same parts in tray units (10 cm) and in the board's frame (tray.turn), for tray.js and tray-rubin.js. */
export const TRAY_PER_CM = 0.1;
export function trayPackage(id) {
  const p = GPU_PACKAGE[id], k = TRAY_PER_CM, turn = p.tray.turn;
  const s = o => turnPart({ ...o, x: (o.x ?? 0) * k, z: (o.z ?? 0) * k, w: o.w * k, d: o.d * k }, turn);
  const sub = s({ ...p.substrate });
  return {
    id, hbmEdge: turn ? (p.hbmEdge === 'z' ? 'x' : 'z') : p.hbmEdge, spare: p.hbm.spare, turn,
    substrate: sub, interposer: s({ ...p.interposer }), dies: p.dies.map(s), io: p.io.map(s),
    hbm: p.hbm.sites.map(([x, z], i) => ({ i, spare: p.hbm.spare === i, ...s({ x, z, w: p.hbm.w, d: p.hbm.d }) })),
    // the tray's heat-spreader frame follows the substrate
    frame: { w: sub.w, d: sub.d },
    // the metal ring as the chip level draws it: band along its sides (x), bandD in front and behind (z)
    ring: { ...s({ w: p.stiffener.w, d: p.stiffener.d }), band: (turn ? p.stiffener.bandD ?? p.stiffener.band : p.stiffener.band) * k, bandD: (turn ? p.stiffener.band : p.stiffener.bandD ?? p.stiffener.band) * k },
  };
}

/** What the Blender scripts read (references/gpu-package.json): the whole descriptor, centimeters. */
export function gpuPackageJson() {
  return { unit: 'cm', heights: PACKAGE_HEIGHTS, ...GPU_PACKAGE };
}

/**
 * What a level actually drew, recorded at the draw call with the numbers handed to the geometry (so a number typed
 * into a level instead of read from the descriptor shows up): each part's footprint and its centre relative to its
 * package, in the level's own units. gpu-package.test.ts compares this with the descriptor. The level hangs it on
 * scene.userData.gpuPackageDrawn.
 */
export function packageLog(perCm) {
  const parts = [];
  return { perCm, parts, note(gpu, kind, w, d, x, z) { parts.push({ gpu, kind, w, d, x, z }); } };
}
