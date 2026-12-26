// The rack's bare metal keeps its shape (close-up review of 12/25/2026, L3.1: rods, rails, the coolant pipe and the tray
// lips "glow white like a lamp"). The metal library makes every bare metal fully metallic, and this level's key, rim and
// fill are directional lights lifted a quarter for its graphite: on satin metal their highlights reach 2 to 6 times white,
// so they clipped to a flat white band and passed the bloom's threshold. Lowering the lights would put the graphite back
// in the dark, so the metal's own light is graded instead, as a camera's shoulder does it: up to KNEE nothing changes,
// above it the light rolls off toward TOP, just under white, so a highlight keeps its gradient and never reaches the bloom.
// It takes highlights down and nothing else. (The first version also lowered the middle and dark tones; metal turned from
// the lights, the coolant manifolds and the copper bus bar above all, went to black plastic.)
// The roll is slow at first and quick later, so a round bar keeps a dark side, a middle and one bright line; an even
// shoulder squeezed the three together and polished pipe read as pale paint.
const KNEE = 0.26, TOP = 0.92, EARLY = 0.4, LATE = 1.2;

export function holdMetal(built) {
  const hardware = built.scene.getObjectByName('Blender complete rack hardware'), seen = new Set();
  // the white labels lie face up under the same key light: their paper is held the same way
  const labels = new Set(); built.scene.traverse(o => { if (o.isMesh && (o.userData.printed || /module label/i.test(o.material?.name || '') || /^MPO cable tag/.test(o.parent?.name || ''))) labels.add(o); });
  const hold = o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (seen.has(m) || !m.isMeshStandardMaterial || (!labels.has(o) && (m.metalness < .3 || m.transparent))) continue;
      seen.add(m);
      const compile = m.onBeforeCompile, key = m.customProgramCacheKey, f = v => v.toFixed(3);
      m.onBeforeCompile = function (shader, renderer) {
        compile?.call(this, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{
          vec3 lit = outgoingLight - totalEmissiveRadiance;
          float peak = max(1e-4, max(lit.r, max(lit.g, lit.b))), x = peak;
          if (x > ${f(KNEE)}) { float u = x - ${f(KNEE)}, n = u * u + ${f(EARLY)} * u; x = min(x, ${f(KNEE)} + ${f(TOP - KNEE)} * n / (n + ${f(LATE)})); }
          outgoingLight = lit * x / peak + totalEmissiveRadiance;
        }
        #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = function () { return `${key.call(this)}|held`; };
      m.needsUpdate = true;
    }
  };
  hardware?.traverse(hold); labels.forEach(hold);
  // the flows run at 3 to 10 times white and still bloom; sunlit paint and metal do not
  built.look = { ...built.look, threshold: Math.max(built.look?.threshold ?? 1, 1.7) };
  return seen.size;
}
