import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { DataTexture } from 'three';
import { withHardwareDepth } from './hardware-depth.js';

// GTAO overrides materials to render normals. A LineSegments2 is a Mesh whose
// real shape comes from its shader: the normal override renders the underlying
// billboard as an opaque rectangle. Captions and transparent inspection/flow
// layers likewise must not become physical occluders. The preceding color pass
// still renders them normally; visibility is restored even if AO rendering fails.
export class HardwareGTAOPass extends GTAOPass {
  render(...args) {
    return withHardwareDepth(this.scene, () => super.render(...args));
  }

  // For a level with fine fins and slots (12/27/2026). The pass smooths its shade by a kernel it turns a random way at every
  // pixel; on faces a few pixels wide that turning is itself a grain of light and dark dots, like sandpaper. This holds the
  // kernel still (an eighth of a turn, where the pass's own matrix is a true rotation) and lays it over one tile of the
  // shade's pattern, which averages out. Eight more samples in this one filter (24, not 16).
  steadyDenoise() {
    this.stillNoise ||= new DataTexture(new Uint8Array([32, 32, 32, 32]), 1, 1);
    this.stillNoise.needsUpdate = true;
    this.pdMaterial.uniforms.tNoise.value = this.stillNoise;
    this.updatePdMaterial({ samples: 24, rings: 5, radius: 5, radiusExponent: 1 });
  }

  dispose() { this.stillNoise?.dispose(); super.dispose(); }
}
