import * as THREE from 'three';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';
import { createStylizedWaterMaterial, createWaterSkyUniforms, type WaterSkyUniforms } from './StylizedWaterShader.ts';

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
  sky: AlpineShaderSkyUniforms,
  waterFoamTex?: THREE.Texture
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius,
      uWaterNor: { value: waterNor },
      uCaustics: { value: causticsTex },
      uWaterFoam: { value: waterFoamTex ?? causticsTex }
    },
    vertexShader: patchVertexCurvature(`
      attribute vec3 color;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vColorAttr;
      void main() {
        vec3 transformed = position;
        vUv = uv;
        vColorAttr = color;
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
        #include <project_vertex>
      }`),
    fragmentShader: `
      uniform float uTime;
      uniform float uFogDensity;
      uniform float uSunVis;
      uniform vec3 uCamPos;
      uniform vec3 uFogColor;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform sampler2D uWaterNor;
      uniform sampler2D uCaustics;
      uniform sampler2D uWaterFoam;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vColorAttr;
      void main() {
        float cascade = vColorAttr.r;
        float flowSpd = mix(0.55, 2.35, cascade);
        vec2 uvA = vec2(vUv.x * 2.6, vUv.y * 0.45 - uTime * flowSpd);
        vec2 uvB = vec2(vUv.x * 4.9 + 0.37, vUv.y * 0.78 - uTime * (flowSpd * 1.46));
        vec3 nA = texture2D(uWaterNor, uvA * 1.35).xyz * 2.0 - 1.0;
        vec3 nB = texture2D(uWaterNor, uvB * 1.15).xyz * 2.0 - 1.0;
        vec2 advect = vec2(nA.x + nB.x, nA.y - nB.y) * 0.045;
        float caust = (texture2D(uCaustics, uvA + advect).a + texture2D(uCaustics, uvB - advect).a) * 0.5;
        float foamTex = (texture2D(uWaterFoam, uvA * 1.45 + advect).r + texture2D(uWaterFoam, uvB * 1.2).g) * 0.5;
        float streak = 0.5 + 0.5 * sin(vUv.x * 30.0 + (uvA.y * 6.5) + caust * 3.2);
        float ripple = clamp(0.5 + 0.5 * (nA.x + nB.y), 0.0, 1.0);

        float edgeMask = sin(clamp(vUv.x, 0.0, 1.0) * 3.1415926);
        float bankFoam = smoothstep(0.58, 0.14, edgeMask) * (0.48 + 0.45 * foamTex);
        float rapidsFoam = smoothstep(0.32, 0.85, foamTex * (0.55 + cascade * 0.85)) * (0.35 + cascade * 0.65);
        float foam = clamp(pow(caust, 1.25) * (0.42 + cascade * 0.72) + cascade * (0.38 * streak + 0.28 * ripple) + bankFoam + rapidsFoam * 0.52, 0.0, 1.0);

        vec3 streamCol = mix(vec3(0.05, 0.43, 0.61), vec3(0.16, 0.66, 0.82), edgeMask * 0.7 + caust * 0.3);
        vec3 glacialCore = mix(streamCol, vec3(0.34, 0.80, 0.94), smoothstep(0.35, 0.95, cascade));
        vec3 foamCol = mix(vec3(0.90, 0.97, 1.0), uCloudColor, 0.78);
        vec3 lit = mix(glacialCore, foamCol, foam) * mix(0.45, 1.16, uSunVis);
        vec3 mistRainbow = mix(vec3(0.98, 0.78, 0.58), vec3(0.48, 0.88, 0.98), clamp(vUv.x, 0.0, 1.0));
        lit += (uSunColor * pow(ripple, 3.8) * 0.38 + mistRainbow * smoothstep(0.65, 1.0, cascade) * 0.10 * (1.0 - edgeMask * 0.35)) * uSunVis;

        float camD = length(vWPos - uCamPos);
        float fogF = 1.0 - exp(-camD * camD * uFogDensity * uFogDensity * 0.18);
        vec3 finalCol = mix(lit, uFogColor, clamp(fogF, 0.0, 0.86));
        float baseAlpha = mix(0.76, 0.92, cascade);
        float alpha = smoothstep(0.0, 0.22, edgeMask) * clamp(baseAlpha + foam * 0.20, 0.0, 0.99);
        gl_FragColor = vec4(finalCol, alpha);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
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
  return createStylizedWaterMaterial(waterNor, causticsTex, sky, {
    waveScale: 0.16,
    shallowColor: 0x4c662c,
    deepColor: 0x192412,
    sssColor: 0x587a32,
    inflowPos,
    hasInflow: true,
    marshMix: 1.0,
    marshAlgae: marshAlgaeTex,
    waterFoam: waterFoamTex
  });
}