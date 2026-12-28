// Reflections that know where a point stands (12/25/2026, close-up review L4.8). An environment map is infinitely far away, so
// a flat face mirrors one spot of it and reads as grey card. Here the mirrored ray is followed from the point itself to a
// sphere round the level, so a large flat face sweeps across the lights on it. One square root a pixel.
import * as THREE from 'three';

// `direct`: the share kept of the hard lights' own highlight. On satin metal that is one broad flat lift over the whole face,
// which washes out the run from dark to light the surroundings give it.
// `most`: the brightest that highlight gets, linear: it rolls off toward this and keeps its hue (0: no limit).
export function reflectNearby(material, { radius, center, direct = 1, most = 0 }) {
  const own = Object.hasOwn(material, 'onBeforeCompile') ? material.onBeforeCompile : null, ownKey = own ? material.customProgramCacheKey() : material.type;
  const room = { value: new THREE.Vector4(...center, radius) };
  material.onBeforeCompile = (shader, renderer) => {
    own?.call(material, shader, renderer);
    shader.uniforms.uRoom = room;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoomAt;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 roomAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          roomAt = instanceMatrix * roomAt;
        #endif
        vRoomAt = (modelMatrix * roomAt).xyz;`);
    // (each goes in right behind the include, so the later one here runs first: the share, then the limit)
    if (most) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 hot = reflectedLight.directSpecular; reflectedLight.directSpecular = hot / ( 1.0 + max( hot.r, max( hot.g, hot.b ) ) / ${most.toFixed(3)} ); }`);
    if (direct !== 1) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directSpecular *= ${direct.toFixed(3)};`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoomAt;\nuniform vec4 uRoom;')
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
        'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
        `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec3 roomFrom = vRoomAt - uRoom.xyz; float roomB = dot( roomFrom, reflectVec );
			reflectVec = normalize( roomFrom + reflectVec * ( sqrt( max( 0.0, roomB * roomB - dot( roomFrom, roomFrom ) + uRoom.w * uRoom.w ) ) - roomB ) );`));
  };
  material.customProgramCacheKey = () => `${ownKey}|near|${direct}|${most}`;
  material.needsUpdate = true;
}
