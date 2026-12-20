import * as THREE from 'three';
import {
  createAlpineSkyUniforms,
  createGlacierIceMaterial,
  createMarshWaterMaterial,
  createWaterfallMaterial,
  type AlpineShaderSkyUniforms
} from './AlpineWaterShader.ts';
import { CURVE_UNIFORMS } from './WorldCurveShader.ts';

export {
  createAlpineSkyUniforms,
  createGlacierIceMaterial,
  createMarshWaterMaterial,
  createWaterfallMaterial,
  type AlpineShaderSkyUniforms
};

export function createCloudMistMaterial(
  cloudTex: THREE.Texture,
  sky: AlpineShaderSkyUniforms
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius,
      uCloudTex: { value: cloudTex }
    },
    vertexShader: `
      uniform vec3 uCamPos;
      uniform float uPlanetRadius;
      attribute vec4 aCloudMeta;
      varying vec2 vUv;
      varying vec4 vMeta;
      varying vec3 vWPos;
      void main() {
        vUv = uv;
        vMeta = aCloudMeta;
        vec3 instPos = position;
        #ifdef USE_INSTANCING
          vec3 center = instanceMatrix[3].xyz;
          float sx = length(instanceMatrix[0].xyz);
          float sy = length(instanceMatrix[1].xyz);
          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          instPos = center + camRight * (position.x * sx) + camUp * (position.y * sy);
        #endif
        vWPos = instPos;
        vec2 dHoriz = instPos.xz - uCamPos.xz;
        vec3 curved = instPos;
        curved.y -= dot(dHoriz, dHoriz) / (2.0 * uPlanetRadius);
        gl_Position = projectionMatrix * viewMatrix * vec4(curved, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uFogDensity;
      uniform float uSunVis;
      uniform vec3 uCamPos;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShade;
      uniform vec3 uFogColor;
      uniform sampler2D uCloudTex;
      varying vec2 vUv;
      varying vec4 vMeta;
      varying vec3 vWPos;
      void main() {
        vec2 centered = vUv - 0.5;
        float r = length(centered) * 2.0;
        if (r > 1.0) discard;
        float radial = smoothstep(1.0, 0.14, r);
        vec2 nUv = vUv * 0.48 + vec2(vMeta.x + uTime * 0.008, vMeta.x * 0.6);
        vec4 nSample = texture2D(uCloudTex, nUv);
        float puff = smoothstep(0.18, 0.78, nSample.r * 0.68 + radial * 0.52);
        float alpha = radial * puff * vMeta.z;
        if (alpha < 0.015) discard;

        float topLit = clamp(0.45 + vUv.y * 0.55 + (nSample.g - 0.5) * 0.3, 0.0, 1.0);
        vec3 cloudCol = mix(uCloudShade, uCloudColor, topLit);
        vec3 mistCol = mix(uFogColor * 0.94, uCloudColor, 0.25);
        vec3 col = mix(cloudCol, mistCol, clamp(vMeta.w, 0.0, 1.0)) * mix(0.28, 1.0, uSunVis);

        float camD = length(vWPos - uCamPos);
        float nearFade = smoothstep(2.5, 16.0, camD);
        float fogF = (1.0 - exp(-camD * camD * uFogDensity * uFogDensity * 0.28)) * vMeta.w;
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.85));
        gl_FragColor = vec4(col, alpha * nearFade);
      }`,
    transparent: true,
    depthWrite: false
  });
}