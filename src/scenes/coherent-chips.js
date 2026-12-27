// The coherent module's chips as parts are seen on a bench (close-up review 12/25/2026, L8.5): matte black mold compound with
// a faint gray laser mark, and a DSP die of dark bare silicon whose block diagram is a faint print. Until then the packages
// were glossy navy boxes with a 256-pixel mark, and the DSP a bright blue checkerboard. The words and the blocks are the same.
import { canvasTex } from './side-kit.js';

const MARK = '#74777a', MOLD = '#141415', HOT = '#f2876e', HOT_PRINT = 1.6;

/** A package's laser mark, drawn at 1024: the part's name, DISCRETE IC, and the pin-1 dimple. */
export function laserMark(name) {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = MOLD; g.fillRect(0, 0, w, h);
    g.fillStyle = MARK; g.textAlign = 'center';
    g.font = '600 160px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif'; g.fillText(name, w / 2, 472);
    g.font = '500 80px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif'; g.fillText('DISCRETE IC', w / 2, 616);
    g.fillStyle = '#1f1f20'; g.beginPath(); g.arc(104, 104, 30, 0, Math.PI * 2); g.fill();
  });
}

/** The DSP die from above: the blocks of side-kit.js dspTex, in the same places, as a faint print on silicon. */
export const siliconDspTex = () => dspPrint('#1b1e23', a => `rgba(176,186,196,${a})`);
/** The same die as the heat layer lights it: the salmon of level 6's hot DSP, the blocks a step lighter. */
export const hotDspTex = () => dspPrint(HOT, a => `rgba(255,214,190,${(a * HOT_PRINT).toFixed(3)})`);
function dspPrint(base, ink) {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {                                           // host-side SerDes (left), line-side (right): transmit above, receive below
      const y = 2 * (i < 4 ? 30 + i * 52 : 282 + (i - 4) * 52);
      g.fillStyle = ink(i < 4 ? .26 : .19); g.fillRect(16, y, 100, 76); g.fillRect(w - 116, y, 100, 76);
    }
    for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) { g.fillStyle = ink(.075 + ((r + c) % 3) * .02); g.fillRect(168 + c * 140, 80 + r * 148, 120, 124); }
    g.fillStyle = ink(.28); g.fillRect(140, h / 2 - 3, w - 280, 6);         // the transmit / receive divide
    g.strokeStyle = ink(.2); g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
  });
}

// the shipped asset's materials: 0 to 4 are the DSP, the IQ modulator, the receiver, the driver and the TIA; .002 is each one's top
const SILICON = { metalness: .35, roughness: .42, envMapIntensity: .5 }, MOLDED = { metalness: 0, roughness: .74, envMapIntensity: .42 };
/** A signal chip's bare die, on both modules. */
export const DARK_SILICON = { color: [.030, .032, .036], ...SILICON };
/** The black mold compound of every small package, on the pluggable module's board too (module-art-direction.js), where it was a glossy navy. */
export const MOLD_COMPOUND = { color: [.0085, .0085, .009], ...MOLDED };
/** Give the chips' sides and the molded parts their own finish. Run on a build-owned clone of coherent-hardware.glb. */
export function dressChips(model) {
  const seen = new Set();
  model.traverse(o => {
    if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (seen.has(m)) continue; seen.add(m);
      const chip = m.name.match(/^Physical ([0-4])(?:\.(\d+))?$/), top = Number.isInteger(m.userData.ifxDiagramSlot);
      if (chip) {
        const molded = +chip[1] > 2;
        if (!top) m.color.setRGB(...(molded ? [.0072, .0072, .0075] : DARK_SILICON.color));
        // the heat layer turns this up; one flat orange over the dark silicon hid the print, so the glow carries the print itself
        if (top && chip[1] === '0') { m.emissive.set(0xffffff); m.emissiveMap = hotDspTex(); }
        if (molded || chip[1] === '0' || !top) Object.assign(m, molded ? MOLDED : SILICON);
      } else if (/^(Molded active package|Physical 7|Dark underfill epoxy)$/.test(m.name)) {
        m.color.setRGB(...(m.name === 'Physical 7' ? [.016, .016, .0165] : MOLD_COMPOUND.color)); Object.assign(m, MOLDED);
      } else continue;
      m.userData.ownFinish = true; m.needsUpdate = true;
    }
  });
}
