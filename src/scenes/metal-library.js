// The metal library of the hardware levels (the rack and everything smaller), carried from the Unreal build 12/04/2026
// (its Tools/if_build/ue_if_metals.py, review of 11/11/2026: "bright metal reads as white plastic"). There, as here,
// each metal's colour, metalness and roughness had been set level by level: the same nickel had four different values
// on four levels and most bare metal was only part metallic. One table gives every bare or plated metal its family's
// values: base colour (linear: the metal's reflectance at normal incidence), fully metallic, one roughness.
// A material is placed by its name (first match), or, where the builders leave it unnamed, by the base colour the kit
// gave it. Left alone: anything see-through, painted, anodised, powder-coated or moulded, boards, silicon, marks, and
// any material whose colour comes from a picture (it keeps its colour and takes the roughness only).
export const FAMILIES = {
  alu_machined: [[0.82, 0.83, 0.85], 0.30],   // machined or extruded aluminium, clear anodise or bare
  alu_blast: [[0.70, 0.72, 0.74], 0.52],      // bead-blast aluminium; also the busway's extrusion
  alu_fins: [[0.80, 0.81, 0.83], 0.55],       // heat-sink fin stacks: tall side faces that a mirror finish turns black
  nickel_satin: [[0.64, 0.61, 0.56], 0.38],   // electroless nickel, satin: module shells, cold-plate lids, frames
  nickel_bright: [[0.66, 0.62, 0.56], 0.34],  // bright nickel: the package stiffener
  zinc_diecast: [[0.56, 0.59, 0.62], 0.46],   // zinc die-cast, tumbled: lower cases, cable plug shells
  zinc_steel: [[0.55, 0.59, 0.63], 0.50],     // zinc-plated sheet steel: chassis, cages, brackets
  tin: [[0.72, 0.72, 0.70], 0.40],            // tin-plated copper: busbar contacts, drain wires, leads
  copper: [[0.95, 0.58, 0.40], 0.42],         // bare copper
  gold: [[1.00, 0.74, 0.32], 0.24],           // gold plate: contacts, bond pads, ENIG
  stainless: [[0.60, 0.60, 0.59], 0.32],      // stainless steel: manifolds, latches, screw heads
  solder: [[0.70, 0.70, 0.68], 0.36],         // solder and tin terminations
  alu_foil: [[0.80, 0.81, 0.83], 0.34],       // aluminium foil: twinax and cable-end shields
};

// by name (lower case, every run of other characters an underscore): the first match wins; null leaves it alone
const NAMES = [
  [/translucent|glass|lens|anodi[sz]|powder|paint|graphite|recess|seam|blanking|bracing|cable_manager|cartridge_sheet_steel|silicon|solder_mask|foam|label|insulator|floor|backdrop|plastic|rubber|epoxy|ceramic|molded|pull_tab|studio/, null],
  [/gold|enig/, 'gold'],
  [/tinned|tin_plated/, 'tin'],
  [/solder|mlcc_tin|passive_termination/, 'solder'],
  [/copper/, 'copper'],
  [/stainless|screw_head|coolant_tube/, 'stainless'],
  [/foil/, 'alu_foil'],
  [/die_cast/, 'zinc_diecast'],
  [/tray_pan_satin_steel|galvani|zinc_plated/, 'zinc_steel'],
  // the Broadcom-style package's lid keeps the finish set against Broadcom's photo (side-cpo-blender.js NICKEL, 12/15/2026)
  [/^package_lid_nickel$/, null],
  [/nickel_plated_steel_stiffener/, 'nickel_bright'],
  [/nickel|osfp_shell|kovar|seam_welded_lid|metallized_package_seal/, 'nickel_satin'],
  [/bead_blast|busway/, 'alu_blast'],
  [/heat_sink_fins/, 'alu_fins'],
  [/alumin|machined|polished_edge/, 'alu_machined'],
];
const UNNAMED = /^(physical|meshstandardmaterial|meshphysicalmaterial|material|l\d_[a-z]+_material)(_|\d|$)/;
// the builders' unnamed metals, told by the base colour the kit and the compute finish give them (linear)
const SITE_COLOURS = [
  [[0.423, 0.479, 0.546], 'zinc_steel'],     // compute finish "shell": chassis pan and walls, cages
  [[0.456, 0.515, 0.578], 'nickel_satin'],   // compute finish "satin": retention frames, standoffs
  [[0.479, 0.178, 0.056], 'copper'],         // compute finish "copper": busbars, straps, heat-sink bases
  [[0.479, 0.521, 0.565], 'alu_fins'],       // MAT.alu: heat-sink fins, drive carriers, inductor tops
  [[0.584, 0.356, 0.069], 'gold'],           // MAT.gold: contact rows, edge fingers
  [[0.397, 0.423, 0.462], 'nickel_bright'],  // MAT.nickel
  [[0.571, 0.604, 0.644], 'alu_machined'],   // rack collar: screw collars, rails, buttons
  [[0.680, 0.310, 0.130], 'copper'],         // the link levels' exposed copper
  [[0.950, 0.740, 0.330], 'gold'],           // coherent gold contacts
];
const TOL = 0.012;
// The Unreal stage lights metal with area lights; this page's key light is a directional one, whose mirror image in a
// fully metallic satin face is a point bright enough to bloom white (the tray's cold-plate lids at 0.38). Every family
// is this much rougher here, which keeps the families' order and spreads that highlight.
export const SITE_ROUGH = 0.18;

export function metalFamily(material) {
  const name = (material.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (name && !UNNAMED.test(name)) {
    for (const [pattern, family] of NAMES) if (pattern.test(name)) return family;
    return null;
  }
  const c = material.color;
  for (const [col, family] of SITE_COLOURS) if (Math.abs(c.r - col[0]) <= TOL && Math.abs(c.g - col[1]) <= TOL && Math.abs(c.b - col[2]) <= TOL) return family;
  return null;
}

// Gives every bare or plated metal in the scene its family's values. Returns the count per family (for a report).
// A level whose lights do not throw the key's mirror image at the lens can ask for its own finish (`built.metalFinish`):
// `rough` in place of SITE_ROUGH, `families` with its own values for some, `dress(material, family)` for anything more.
export function applyMetalLibrary(scene, { rough: added = SITE_ROUGH, families, dress } = {}) {
  const table = families ? { ...FAMILIES, ...families } : FAMILIES;
  const seen = new Set(), count = {};
  scene.traverse(o => {
    if (!(o.isMesh || o.isInstancedMesh) || o.userData.studioStage) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || seen.has(m) || !m.isMeshStandardMaterial) continue;
      seen.add(m);
      if (m.userData.ownFinish) continue;          // a level that sets its own finish for a part (link-shell.js)
      if (m.transparent || m.opacity < 1 || m.emissiveMap) continue;
      // what glows is a lamp or a picture, not a metal; but a level whose metal is lit in one layer only says so (`litByLayer`), so it
      // is the same metal whichever layer the level opens in (12/27/2026: level 7's lanes stayed gold when it opened in Data)
      if (!m.userData.litByLayer && m.emissiveIntensity > 0 && m.emissive?.getHex() > 0) continue;
      const family = metalFamily(m);
      if (!family) continue;
      const [colour, rough] = table[family];
      m.userData.metalSite = { color: m.color.getHex(), metalness: m.metalness, roughness: m.roughness };
      if (!m.map) m.color.setRGB(...colour);
      m.metalness = 1; m.roughness = Math.min(0.72, rough + added); m.userData.metalFamily = family;
      dress?.(m, family);
      count[family] = (count[family] || 0) + 1;
    }
  });
  return count;
}
