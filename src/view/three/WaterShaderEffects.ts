import * as THREE from 'three';
import { SHARED_WATER_SKY, type WaterSkyUniforms } from './StylizedWaterShader.ts';
import { WATER_VOLUME_PRESETS, type WaterVolumeId } from './WaterPresets.ts';
import { buildWaterVolumeVert, WATER_GLASS_FRAG, WATER_GLASS_VERT, WATER_VOLUME_FRAG } from './WaterVolumeGlsl.ts';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';

export const AQUARIUM_FX_UNIFORMS = {
  uTime: { value: 0 }
};

export function applySwimShader<T extends THREE.Material>(
  mat: T,
  key: string,
  speed: number,
  amp: number,
  freq: number,
  mode: 'tail' | 'wing' | 'flipper' = 'tail'
): T {
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) + '|' : ''}sky_swim_v3_${key}`;
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(mat, shader, renderer);
    shader.uniforms.uSwimTime = AQUARIUM_FX_UNIFORMS.uTime;
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    const deform =
      mode === 'wing'
        ? `float wSpan = abs(transformed.x);
           transformed.y += sin(uSwimTime * ${speed.toFixed(2)} + instPhase - wSpan * ${freq.toFixed(2)}) * ${amp.toFixed(3)} * wSpan;`
        : mode === 'flipper'
          ? `float fWing = max(0.0, abs(transformed.x) - 0.14);
             transformed.y += sin(uSwimTime * ${speed.toFixed(2)} + instPhase + transformed.z * 2.5) * ${amp.toFixed(3)} * fWing;`
          : `float tailW = clamp(0.18 - transformed.z, 0.0, 1.4);
             transformed.x += sin(uSwimTime * ${speed.toFixed(2)} + instPhase - transformed.z * ${freq.toFixed(2)}) * ${amp.toFixed(3)} * tailW;`;

    const vs = `uniform float uSwimTime;\n` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float instPhase = instanceMatrix[3][0] * 0.43 + instanceMatrix[3][2] * 0.31;
      #else
        float instPhase = 0.0;
      #endif
      ${deform}`
    );
    shader.vertexShader = patchVertexCurvature(vs);
  };
  return mat;
}

function hexToVec3(hex: number): THREE.Vector3 {
  return new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
}

export function createWaterVolumeMaterial(
  presetId: WaterVolumeId,
  causticsTex: THREE.Texture,
  waterNorTex: THREE.Texture,
  alphaBoost = 0,
  side: THREE.Side = THREE.FrontSide,
  sky: WaterSkyUniforms = SHARED_WATER_SKY
): THREE.ShaderMaterial {
  const p = WATER_VOLUME_PRESETS[presetId];
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      uTime: AQUARIUM_FX_UNIFORMS.uTime,
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius,
      uCaustics: { value: causticsTex },
      uWaterNor: { value: waterNorTex },
      uShallowColor: { value: hexToVec3(p.shallowColor) },
      uDeepColor: { value: hexToVec3(p.deepColor) },
      uGlowColor: { value: hexToVec3(p.glowColor) },
      uExtinct: { value: new THREE.Vector3(p.extinction[0], p.extinction[1], p.extinction[2]) },
      uFlowSpeed: { value: p.flowSpeed },
      uIsTube: { value: p.isTube ? 1.0 : 0.0 },
      uGodRayStrength: { value: p.godRayStrength },
      uCausticStrength: { value: p.causticStrength },
      uAlphaRange: { value: new THREE.Vector2(Math.min(0.92, p.opacityMin + alphaBoost), Math.min(0.96, p.opacityMax + alphaBoost * 0.7)) }
    },
    vertexShader: buildWaterVolumeVert(p.isTube),
    fragmentShader: WATER_VOLUME_FRAG,
    transparent: true,
    depthWrite: false,
    side
  });
}

export function createWaterGlassMaterial(
  waterY = 2.35,
  meniscusMaxZ = 9999,
  alphaBoost = 0,
  sky: WaterSkyUniforms = SHARED_WATER_SKY
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      uTime: AQUARIUM_FX_UNIFORMS.uTime,
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius,
      uWaterY: { value: waterY },
      uMeniscusMaxZ: { value: meniscusMaxZ },
      uAlphaBase: { value: 0.07 + alphaBoost }
    },
    vertexShader: WATER_GLASS_VERT,
    fragmentShader: WATER_GLASS_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide
  });
}

export function applyCausticBedShader<T extends THREE.Material>(mat: T, causticsTex: THREE.Texture, maxWaterY = 2.4): T {
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) + '|' : ''}caustic_bed_v1_${maxWaterY.toFixed(1)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = AQUARIUM_FX_UNIFORMS.uTime;
    shader.uniforms.uCaustics = { value: causticsTex };
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    const vs = shader.vertexShader.replace('void main() {', `varying vec3 vBedWPos;\nvoid main() {\n  vBedWPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.vertexShader = patchVertexCurvature(vs);
    let fs = `uniform float uWaterTime;\nuniform sampler2D uCaustics;\nvarying vec3 vBedWPos;\n` + shader.fragmentShader;
    fs = fs.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
       if (vBedWPos.y < ${maxWaterY.toFixed(2)}) {
         vec2 warp = vec2(sin(vBedWPos.z * 2.2 + uWaterTime * 1.5), cos(vBedWPos.x * 2.4 - uWaterTime * 1.3)) * 0.065;
         vec2 rotBed = vec2(vBedWPos.x * 0.78 - vBedWPos.z * 0.62, vBedWPos.x * 0.62 + vBedWPos.z * 0.78);
         vec2 cUvA = vBedWPos.xz * 0.54 + warp + vec2(uWaterTime * 0.045, -uWaterTime * 0.028);
         vec2 cUvB = rotBed * 0.76 - warp - vec2(uWaterTime * 0.034, uWaterTime * 0.042);
         float cA = texture2D(uCaustics, cUvA).a;
         float cB = texture2D(uCaustics, cUvB).a;
         float cVal = pow(clamp(cA * cB * 1.65 + (cA + cB) * 0.22, 0.0, 1.0), 2.1);
         float bedDepth = clamp((${maxWaterY.toFixed(2)} - vBedWPos.y) / ${Math.max(0.5, maxWaterY).toFixed(2)}, 0.0, 1.0);
         diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.28, 0.72, 0.92) + vec3(0.02, 0.14, 0.28), 0.58 + bedDepth * 0.22);
         diffuseColor.rgb += vec3(0.32, 0.88, 1.0) * cVal * (0.88 - bedDepth * 0.28);
       }`
    );
    shader.fragmentShader = fs;
  };
  return mat;
}
