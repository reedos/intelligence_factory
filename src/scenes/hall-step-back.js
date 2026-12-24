// The cold aisles' dressing steps back when a visitor in an aisle has picked the data or the heat layer (12/23/2026):
// the yellow fibers on the rack fronts, the fiber duct and the baskets' cords lose part of their color and brightness,
// so the layer's own lines are the brightest thing in the frame. They were not: a lime line over a yellow fiber, both
// lit, is one thing to the eye. Nothing leaves the picture and the power layer, the one a visitor sees first, keeps the
// dressing's full look.
//
// `share` is one number for all of it, 0 at home and 1 stepped back (hall.js sets it each frame from the layer and the
// camera's height). A material takes it with stepBack(material, share), which adds two lines to three's own shader.
import * as THREE from 'three';

export const STEP_BACK = Object.freeze({ gray: 0.42, dark: 0.45 });   // of its color, and of its light, at a full step
export const stepShare = () => ({ value: 0 });

/** @param {any} material a lit three material  @param {{ value: number }} share @param {{ gray?: number, dark?: number }} [by] */
export function stepBack(material, share, { gray = STEP_BACK.gray, dark = STEP_BACK.dark } = {}) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    const patched = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uStepBack;')
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))), uStepBack * ${gray.toFixed(3)}) * (1.0 - uStepBack * ${dark.toFixed(3)});\n#include <opaque_fragment>`);
    if (!patched.includes('uniform float uStepBack') || !patched.includes('uStepBack *')) return;   // three moved its hooks: the piece keeps its look
    shader.uniforms.uStepBack = share; shader.fragmentShader = patched;
  };
  material.customProgramCacheKey = function () { return `${key.call(this)}|step-back-${gray}-${dark}`; };
  return material;
}
