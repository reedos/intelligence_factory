// The rack's bare metal keeps its shape (close-up review of 12/25/2026, L3.1: rods, rails, the coolant pipe and the tray
// lips "glow white like a lamp"). The metal library makes every bare metal fully metallic, and this level's key, rim and
// fill are directional lights lifted a quarter for its graphite: on satin metal their highlights reach 2 to 6 times white,
// so they clipped to a flat white band and passed the bloom's threshold. Lowering the lights would put the graphite back
// in the dark, so the metal's own light is graded instead, as an exposure for bright metal is: its middle tones come down
// (GAIN, with a TOE that keeps the parts turned from the lights dark, which is what makes metal read as metal and not as
// pale paint), and its highlights roll off toward TOP, just under white, so they keep their gradient and never reach the
// bloom. With no clipping left to spread, the metals also take back most of the roughness the library adds for it.
const GAIN = 0.85, TOE = 0.10, KNEE = 0.42, TOP = 0.95, SHARPER = 0.10;

export function holdMetal(built) {
  const hardware = built.scene.getObjectByName('Blender complete rack hardware'), seen = new Set();
  hardware?.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (seen.has(m) || !m.isMeshStandardMaterial || m.metalness < .3 || m.transparent) continue;
      seen.add(m);
      // pale bare metal gets the whole grade; graphite, anodize and paint keep their tones and only lose the clipping
      const bare = !!m.userData.metalFamily || (m.metalness >= .6 && Math.max(m.color.r, m.color.g, m.color.b) >= .3);
      if (m.userData.metalFamily) m.roughness = Math.max(.24, m.roughness - SHARPER);
      const compile = m.onBeforeCompile, key = m.customProgramCacheKey, f = v => v.toFixed(3);
      m.onBeforeCompile = function (shader, renderer) {
        compile?.call(this, shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{
          vec3 lit = outgoingLight - totalEmissiveRadiance;
          float peak = max(1e-4, max(lit.r, max(lit.g, lit.b))), x = peak${bare ? ` * ${f(GAIN)}` : ''};${bare ? `
          x *= (x + ${f(TOE * .35)}) / (x + ${f(TOE)});` : ''}
          if (x > ${f(KNEE)}) x = ${f(KNEE)} + ${f(TOP - KNEE)} * (x - ${f(KNEE)}) / (x - ${f(KNEE)} + ${f(TOP - KNEE)});
          outgoingLight = lit * x / peak + totalEmissiveRadiance;
        }
        #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = function () { return `${key.call(this)}|held-${bare}`; };
      m.needsUpdate = true;
    }
  });
  // the flows run at 3 to 10 times white and still bloom; sunlit paint and metal do not
  built.look = { ...built.look, threshold: Math.max(built.look?.threshold ?? 1, 1.7) };
  return seen.size;
}
