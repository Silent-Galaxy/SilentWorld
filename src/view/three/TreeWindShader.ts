import * as THREE from 'three';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';

export const TREE_WIND_UNIFORMS = {
  uTreeTime: { value: 0 }
};

export function applyTreeSwayAndCurvature<T extends THREE.Material>(material: T, isFoliage = false): T {
  material.customProgramCacheKey = () => (isFoliage ? 'tree_foliage_wind_v2' : 'tree_wind_curve_v2');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    shader.uniforms.uTreeTime = TREE_WIND_UNIFORMS.uTreeTime;

    let vs = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float swayH = clamp((transformed.y - 1.0) / 5.4, 0.0, 1.0);
      vec3 treeAnchor = vec3(0.0);
      #ifdef USE_INSTANCING
        treeAnchor = instanceMatrix[3].xyz;
      #endif
      float wPhase = uTreeTime * 1.55 + treeAnchor.x * 0.19 + treeAnchor.z * 0.15;
      float flutter = sin(uTreeTime * 3.8 + transformed.x * 2.1 + transformed.z * 1.9 + treeAnchor.x) * 0.04 * swayH;
      transformed.x += (sin(wPhase + transformed.y * 0.55) * 0.15 + flutter) * swayH * swayH;
      transformed.z += (cos(wPhase * 0.82 + transformed.y * 0.5) * 0.11 + flutter * 0.7) * swayH * swayH;`
    );

    vs = `uniform float uTreeTime;\n` + patchVertexCurvature(vs);
    shader.vertexShader = vs;

    if (isFoliage) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb *= vec3(1.06, 1.09, 0.96);`
      );
    }
  };
  return material;
}