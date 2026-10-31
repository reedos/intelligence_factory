// Printed lid labels on the pluggable modules drawn in the 3D scenes. The text names the class of module the
// scenario's hardware uses, never a vendor part number; the module side level prints the same way.
// Tiers follow the scenario's accelerator: H100 and GB200 are the 400G-per-GPU fabric, GB300 the 800G one, and
// Vera Rubin the 1.6T one (its optical module type is unpublished, so its label carries no optics suffix).
//
// Sources (src/sources.js):
//   switch, 400G tier   OSFP 800G 2xDR4   NVIDIA MMS4X00-NS "800Gb/s Twin-port OSFP, 2x400Gb/s Single Mode 2xDR4"
//                                         (nvidia-mms4x00-ns; DR8 datasheet nvidia-800g-dr8-datasheet)
//   switch, 800G tier   OSFP 1.6T 2xDR4   NVIDIA MMS4A00 "1600Gbps, 2xDR4, Twin-port OSFP" (nvidia-mms4a00,
//                                         nvidia-mms4a00-specs; switch side in nvidia-quantum-x800-clusters)
//   NIC, GB200          OSFP 400G DR4     NVIDIA MMS4X00-NS400 "400Gb/s single-port OSFP DR4" (nvidia-mms4x00-ns400)
//   NIC, H100           OSFP 800G 2xDR4   twin-port cages of the DGX H100 (nvidia-mms4x00-ns)
//   NIC, GB300          OSFP 800G DR4     "NVIDIA single port transceiver, 800Gbps, OSFP DR4", platform NIC
//                                         (nvidia-quantum-x800-clusters)
//   Vera Rubin, switch  OSFP 1.6T         module type not published: rate and form factor only
//   Vera Rubin, NIC     OSFP 800G         eight single-port cages per tray carry 1.6 Tb/s per GPU (NVIDIA: "1.6 Tb/s" per GPU;
//                                         the model's 2 x 800G per GPU, engine.ts); type not published (audit 10/30/2026)
//   module side level   the scenario's switch label (+ " LPO" in its LPO view): the level opens the switch-side
//                                         module, so it prints what the hall prints. LPO naming as vendors list it
//                                         (stordis-s-osfpc-16tdr4l, eoptolink-800g-lpo-osfp)
//   coherent            800ZR             OIF 800ZR (the side level's own sources)
//   copper heads        DAC / ACC / AEC   the cable class each head belongs to
const SWITCH = { 400: 'OSFP 800G 2xDR4', 800: 'OSFP 1.6T 2xDR4', 1600: 'OSFP 1.6T' };
const NIC = { h100: 'OSFP 800G 2xDR4', gb200: 'OSFP 400G DR4', gb300: 'OSFP 800G DR4', rubin: 'OSFP 800G' };
const NIC_TIER = { 400: 'OSFP 400G DR4', 800: 'OSFP 800G DR4', 1600: 'OSFP 1.6T' };

export const COHERENT_LABEL = '800ZR';
export const COPPER_LABELS = { dac: 'DAC', acc: 'ACC', aec: 'AEC' };

const accelOf = accel => (typeof accel === 'string' ? { id: accel } : accel || {});
const tierOf = a => a.nicGbps ?? ({ h100: 400, gb200: 400, gb300: 800, rubin: 1600 })[a.id];

/** Label printed on the switch-side modules in the hall (leaf, spine, storage faces). */
export function switchLabel(accel) {
  return SWITCH[tierOf(accelOf(accel))] || SWITCH[400];
}
/** Label printed on the modules seated in a compute tray's (or DGX server's) NIC cages. */
export function nicLabel(accel) {
  const a = accelOf(accel);
  return NIC[a.id] || NIC_TIER[tierOf(a)] || NIC.gb200;
}
/** Optical connectors (MPO-12 receptacles) on the face of one module seated in a compute tray's NIC cages: two on a twin-port
 *  ("2xDR4", the DGX H100's), one on a single-port (GB200 400G DR4, GB300 800G DR4, Rubin 1.6T). Read from the label above so
 *  the count a module is printed with and the count it is drawn with cannot differ; the rack, the tray and the hall's
 *  breakout all take it from here. */
export function modulePorts(accel) {
  return /2x/i.test(nicLabel(accel)) ? 2 : 1;
}
/** The hall's switch-side modules: every one is a twin-port (switchLabel, "2xDR4"), so two MPO-12 receptacles. */
export function switchModulePorts(accel) {
  return /2x/i.test(switchLabel(accel)) ? 2 : 1;
}
export const MODULE_SIDES = ['switch', 'nic'];
export const normSide = side => (side === 'nic' ? 'nic' : 'switch');
/** Lid print of the module side level: the module on screen (the scenario's switch-side module, or the NIC-cage module
 *  when the level is on its NIC side), plus LPO in the LPO view (LRO keeps the plain print). */
export function moduleLabel(accel, lpo = false, side = 'switch') {
  return (normSide(side) === 'nic' ? nicLabel(accel) : switchLabel(accel)) + (lpo ? ' LPO' : '');
}
/** The reach printed on the module on screen, per NVIDIA's own part (hardware audit, 10/30/2026; module-lid-labels):
 *  the 800G twin-port the site names, MMS4X00-NS, is NVIDIA's 100 m part with a white "100m" label, the 500 m one
 *  being -NM (nvidia-mms4x00-ns overview; nvidia-800g-dr8-datasheet sec. 4.6.1); the DGX H100's flat-top twin-port is
 *  the same -NS family. MMS4A00 (1.6T twin-port), MMS4X00-NS400 (400G single-port) and the 800G single-port DR4 are
 *  500 m parts (nvidia-mms4a00, nvidia-mms4x00-ns400, nvidia-quantum-x800-clusters). Vera Rubin's module is not
 *  published, so its label carries no reach, as its rate line carries no optics. All are 1310 nm single-mode. */
const REACH_M = { h100: 100, gb200: 100, gb300: 500 };
const NIC_REACH_M = { h100: 100, gb200: 500, gb300: 500 };
export function moduleReach(accel, side = 'switch') {
  const id = accelOf(accel).id, m = (normSide(side) === 'nic' ? NIC_REACH_M : REACH_M)[id];
  return m ? `1310 nm · ${m} m` : null;
}
/** The module side level's lid print (matching the coherent pluggable's own three-line label, module-art-direction.js's
 *  drawLabel): OSFP, the tier's rate (plus LPO in that view), then the part's reach (moduleReach), which Vera Rubin's
 *  unpublished module leaves out. */
export function moduleLabelLines(accel, lpo = false, side = 'switch') {
  const [, rate] = moduleLabel(accel, lpo, side).match(/^OSFP (.*)$/), reach = moduleReach(accel, side);
  return reach ? ['OSFP', rate, reach] : ['OSFP', rate];
}
const NIC_NAME = { h100: 'H100', gb200: 'GB200', gb300: 'GB300', rubin: 'Rubin' };
/** The module the module side level draws for this scenario and side.
 *  switch side: the 800G twin-port for H100 and GB200 (NVIDIA MMS4X00, 2 x 400G DR4, 8 x 100G PAM4 each way), the 1.6T
 *    twin-port for GB300 (MMS4A00, 2 x 800G DR4, 8 x 200G), and for Vera Rubin a 1.6T-class module of unpublished type
 *    (drawn as the 1.6T twin-port).
 *  nic side (the compute tray's own cages): GB200 a single-port 400G DR4 (MMS4X00-NS400, 4 x 100G), GB300 a single-port
 *    800G DR4 (4 x 200G); H100 the same 800G twin-port as the switch; Vera Rubin an 800G single-port module of unpublished
 *    type (eight per tray carry the 1.6 Tb/s per GPU, two per GPU; audit 10/30/2026).
 *  `lanes` is per direction, `ports` the optical ports, `same` whether both ends carry one module. */
export function moduleTier(accel, side = 'switch') {
  const a = accelOf(accel), t = tierOf(a) ?? 400, label = switchLabel(accel), nicName = NIC_NAME[a.id] || 'NIC';
  const sw = t === 400
    ? { key: '800g', label, rate: '800G', port: '400G', lane: '100G', laneGbps: 100, part: 'MMS4X00', published: true }
    : { key: t === 800 ? '1.6t' : 'rubin', label, rate: '1.6T', port: '800G', lane: '200G', laneGbps: 200, part: t === 800 ? 'MMS4A00' : null, published: t === 800 };
  const nic = normSide(side) === 'nic', same = a.id === 'h100';
  if (!nic || same) return { ...sw, side: nic ? 'nic' : 'switch', lanes: 8, ports: 2, engines: 2, same, nicName, endName: nic ? `${nicName} NIC` : 'switch' };
  const g2 = a.id === 'gb200';
  return { key: g2 ? 'nic-400' : 'nic-800', label: nicLabel(accel), rate: g2 ? '400G' : '800G', port: g2 ? '400G' : '800G',
    lane: g2 ? '100G' : '200G', laneGbps: g2 ? 100 : 200, part: g2 ? 'MMS4X00-NS400' : null, published: a.id !== 'rubin',
    side: 'nic', lanes: 4, ports: 1, engines: 1, same: false, nicName, endName: `${nicName} NIC` };
}
/** What the module on screen is, in a phrase: "800G single-port OSFP, DR4", "1.6T twin-port OSFP, 2 × DR4". */
export function moduleName(t) {
  return t.ports === 1 ? (t.published ? `${t.rate} single-port OSFP, DR4` : `${t.rate} single-port OSFP, type unpublished`) : t.published ? `${t.rate} twin-port OSFP, 2 × DR4` : `${t.rate} OSFP, type unpublished`;
}
/** Short names for the top bar's tab and the level's sub-title: "1.6T 2×DR4 · switch", "800G DR4 · GB300 NIC". */
export function moduleTabName(t) {
  const kind = !t.published ? '' : t.ports === 1 ? 'DR4' : '2×DR4';
  return `${t.rate}${kind ? ` ${kind}` : ''} · ${t.endName}`;
}
/** Two printed lines: the form factor, then the rate and optics. */
export function labelLines(text) {
  const [form, ...rest] = text.split(' ');
  return rest.length ? [form, rest.join(' ')] : [form];
}
