// Text-only package markings (no logos): the device name each scenario's hardware uses, printed on the tray-level parts.
export const GPU_NAME = { h100: 'H100', gb200: 'B200', gb300: 'B300', rubin: 'Rubin' };
export const CPU_NAME = { h100: 'XEON', gb200: 'GRACE', gb300: 'GRACE', rubin: 'VERA' };   // as printed on the CPU package tops (tray.js, tray-rubin.js)
export const NIC_NAME = { h100: 'ConnectX-7', gb200: 'ConnectX-7', gb300: 'ConnectX-8', rubin: 'ConnectX-9' };
export const DPU_NAME = { gb200: 'BlueField-3', gb300: 'BlueField-3', rubin: 'BlueField-4' };
export const SWITCH_NAME = 'NVLink Switch';

/**
 * What the real GPU packages carry, as public photos show it, for the package level (chip.js). Only the maker's name and
 * a public part code are printed, in plain text where the real part has the NVIDIA logo; date, lot and trace lines are
 * left off (they belong to one unit, not the product), and a surface no public photo shows marked stays plain. HBM stack
 * tops are bare on every part. Sources: research/hardware-audit-fixes-2026-10-30-chip.md and evidence 'package-marking-drawing'.
 *   die  laser-marked on the die's silicon backside: H100 reads "NVIDIA", "T TW 2312A1", "U1M509.M09" and
 *        "GH100-885K-A1" (ServeTheHome GH100 close-up). up: the text's up direction on the die, so it runs along the
 *        die's long side as on the part.
 *   lid  printed on the heat spreader (drawn in the heat layer only): HGX B200 lids carry the NVIDIA logo and wordmark
 *        (ServeTheHome, 6/2024); NVIDIA's Rubin lids the logo and wordmark over a "T TW 2538" date line and a lot line
 *        (Tom's Hardware, 10/29/2025). No public photo shows a B300 lid's marking or a B200 die backside, so they stay plain.
 */
export const GPU_MARKS = {
  // about 11 x 4.6 mm, near the die's centre, as on the GH100 close-up (the text block spans under half the die)
  h100: { die: { lines: ['NVIDIA', 'GH100-885K-A1'], size: [1.1, 0.46], up: [-1, 0, 0] } },
  gb200: { lid: { lines: ['NVIDIA'], size: [2.4, 0.56] } },
  gb300: {},
  // reads along the package's +x, which on the board runs toward the rear: up the lid, as in NVIDIA's photo
  rubin: { lid: { lines: ['NVIDIA'], size: [2.4, 0.56] } },
};

export const RING_INK = '#4b4e52';   // on a GPU package's metal ring: engraved, darker than the metal

/** A print group for realizeSpots: one marking repeated on several packages, laser-etched grey on dark mould. */
export function etch(name, text, size, spots, { ink = '#8f99a5', aspect = size[0] / size[1] } = {}) {
  return { name, lines: [{ text, size: .62, weight: 700 }], text: { px: 96, aspect, ink, align: 'center', pad: .04 }, size, spots,
    material: { roughness: .5, metalness: .2 } };
}

/** A multi-line marking (the first line the larger, the maker's name), for a die backside or a lid. userData rides on the print mesh. */
export function marking(name, lines, size, spots, { ink = '#8f99a5', material = { roughness: .5, metalness: .2 }, userData } = {}) {
  const items = lines.map((text, i) => ({ text, size: i === 0 ? .44 : .3, weight: i === 0 ? 800 : 600 }));
  return { name, lines: items, text: { px: 96, aspect: size[0] / size[1], ink, align: 'center', pad: .04, gap: .08 }, size, spots, material, userData };
}
