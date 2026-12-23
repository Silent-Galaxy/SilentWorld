import * as THREE from 'three';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';
import { createWaterMaterial, createWaterSkyUniforms, SHARED_WATER_SKY, type WaterSkyUniforms } from './StylizedWaterShader.ts';

export type AlpineShaderSkyUniforms = WaterSkyUniforms;

export const createAlpineSkyUniforms = createWaterSkyUniforms;

export function createGlacierIceMaterial(
  waterNor: THREE.Texture,
  causticsTex: THREE.Texture,
  sky: AlpineShaderSkyUniforms
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius,
      uWaterNor: { value: waterNor },
      uCaustics: { value: causticsTex }
    },
    vertexShader: patchVertexCurvature(`
      attribute vec3 color;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vWnorm;
      varying float vMelt;
      void main() {
        vec3 transformed = position;
        vUv = uv;
        vMelt = color.r;
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vWnorm = normalize(mat3(modelMatrix) * normal);
        #include <project_vertex>
      }`),
    fragmentShader: `
      uniform float uTime;
      uniform float uFogDensity;
      uniform float uSunVis;
      uniform vec3 uCamPos;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uFogColor;
      uniform sampler2D uWaterNor;
      uniform sampler2D uCaustics;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vWnorm;
      varying float vMelt;
      void main() {
        vec2 nUv = vWPos.xz * 0.045 + vec2(0.0, -uTime * 0.035 * vMelt);
        vec3 nS = texture2D(uWaterNor, nUv).xyz * 2.0 - 1.0;
        vec3 wN = normalize(vWnorm + vec3(nS.x, 0.0, nS.y) * (0.12 + 0.25 * vMelt));
        vec3 vDir = normalize(uCamPos - vWPos);
        vec3 sDir = normalize(uSunDir);
        float ndl = max(dot(wN, sDir), 0.0);
        float fres = pow(1.0 - max(dot(wN, vDir), 0.0), 2.5);
        float spec = pow(max(dot(wN, normalize(sDir + vDir)), 0.0), 48.0) * uSunVis;
        float caust = texture2D(uCaustics, vWPos.xz * 0.07 - vec2(0.0, uTime * 0.09 * vMelt)).a;

        vec3 snowIce = vec3(0.84, 0.92, 0.98);
        vec3 blueIce = vec3(0.36, 0.72, 0.9);
        vec3 wetEdge = vec3(0.16, 0.56, 0.74);
        vec3 iceCol = mix(snowIce, blueIce, clamp(0.35 + fres * 0.55 + vMelt * 0.35, 0.0, 1.0));
        iceCol = mix(iceCol, wetEdge + vec3(0.32, 0.45, 0.52) * caust, vMelt * 0.72);
        vec3 lit = iceCol * (mix(0.38, 0.65, uSunVis) + ndl * 0.65 * uSunVis) + uSunColor * spec * 0.7;

        float camD = length(vWPos - uCamPos);
        float fogF = 1.0 - exp(-camD * camD * uFogDensity * uFogDensity * 0.22);
        float alpha = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x) * smoothstep(1.0, 0.82, vUv.y);
        gl_FragColor = vec4(mix(lit, uFogColor, clamp(fogF, 0.0, 0.9)), clamp(alpha * 0.94, 0.0, 0.96));
      }`,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide
  });
}

export function createWaterfallMaterial(
  waterNor: THREE.Texture,
  causticsTex: THREE.Texture,
  sky: AlpineShaderSkyUniforms = SHARED_WATER_SKY,
  waterFoamTex?: THREE.Texture
): THREE.ShaderMaterial {
  return createWaterMaterial('stream_waterfall', { waterNor, waterCaustics: causticsTex, waterFoam: waterFoamTex }, sky, {
    hasVertexDepth: true
  });
}

export function createMarshWaterMaterial(
  waterNor: THREE.Texture,
  sky: AlpineShaderSkyUniforms,
  causticsTex: THREE.Texture,
  inflowPos: THREE.Vector2,
  marshAlgaeTex?: THREE.Texture,
  waterFoamTex?: THREE.Texture
): THREE.ShaderMaterial {
  return createWaterMaterial('marsh', {
    waterNor,
    waterCaustics: causticsTex,
    marshAlgae: marshAlgaeTex,
    waterFoam: waterFoamTex
  }, sky, {
    inflowPos,
    hasInflow: true,
    hasVertexDepth: true,
    enablePlanarRefl: true
  });
}