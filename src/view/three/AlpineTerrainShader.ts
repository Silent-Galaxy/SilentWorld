import * as THREE from 'three';
import { ROAD_SEGMENTS } from '../../model/world/data/SurfaceZones.ts';
import { buildTerrainHeaderGlsl, TERRAIN_DETAIL_UNIFORMS, TERRAIN_MAP_FRAGMENT, TERRAIN_NORMAL_FRAGMENT } from './TerrainShaderChunks.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';

export const ALPINE_CHUNK_VIS_UNIFORM = {
  uChunkVisTex: { value: null as THREE.DataTexture | null }
};

export const ALPINE_HEADER_GLSL = `
uniform sampler2D uRockDiff;
uniform sampler2D uRockNorm;
varying vec3 vTerrainWorldNorm;

vec3 sampleTriplanarGrad(sampler2D tex, vec3 wPos, vec3 dPx, vec3 dPy, vec3 wNorm, float scale) {
  vec3 b = pow(abs(wNorm), vec3(4.0));
  b /= max(0.001, b.x + b.y + b.z);
  vec3 cX = textureGrad(tex, wPos.zy * scale, dPx.zy * scale, dPy.zy * scale).rgb;
  vec3 cY = textureGrad(tex, wPos.xz * scale, dPx.xz * scale, dPy.xz * scale).rgb;
  vec3 cZ = textureGrad(tex, wPos.xy * scale, dPx.xy * scale, dPy.xy * scale).rgb;
  return cX * b.x + cY * b.y + cZ * b.z;
}
`;

export const ALPINE_MAP_PATCH = `
      vec3 gAlpineWnorm = normalize(vTerrainWorldNorm);
      float gAlpineSlope = 1.0 - clamp(gAlpineWnorm.y, 0.0, 1.0);
      float gPaintedMask = uEarthDetailsMask < 0.5
        ? clamp(tw.y + tw.z + tw.w + smoothstep(0.90, 0.99, tw.x) * smoothstep(18.0, 24.0, vTerrainWorld.y), 0.0, 1.0)
        : 0.0;
      float gBiomeKeep = 1.0 - smoothstep(0.12, 0.72, gPaintedMask);
      float gElevMask = smoothstep(12.0, 28.0, vTerrainWorld.y);
      float gSteepRock = smoothstep(0.22, 0.46, gAlpineSlope) * (1.0 - step(0.5, uEarthDetailsMask) * (1.0 - gElevMask));
      float gRockExpose = clamp(max(gSteepRock, max(gElevMask * smoothstep(0.14, 0.34, gAlpineSlope), smoothstep(105.0, 215.0, vTerrainWorld.y))), 0.0, 1.0) * gBiomeKeep;
      float gAlpineSnow = 0.0;
      float gAlpineIce = 0.0;
      float gAlpineWet = 0.0;
      vec3 gDdxPos = dFdx(vTerrainWorld);
      vec3 gDdyPos = dFdy(vTerrainWorld);

      if (gRockExpose > 0.01 || vTerrainWorld.y > 18.0) {
        bool fastAlp = uTerrainFastMode > 0.5;
        vec3 rockTex = (!fastAlp && vTerrainCamDist < uTerrainDetailDist * 1.45)
          ? sampleTriplanarGrad(uRockDiff, vTerrainWorld, gDdxPos, gDdyPos, gAlpineWnorm, 0.085)
          : textureGrad(uRockDiff, vTerrainWorld.xz * 0.085, gDdxPos.xz * 0.085, gDdyPos.xz * 0.085).rgb;
        float strataN = (fastAlp || vTerrainCamDist > 160.0) ? 0.5 : valueNoiseTer(vTerrainWorld.xz * 0.032 + vec2(2.4, -1.7));
        float strataBand = 0.8 + 0.34 * sin(vTerrainWorld.y * 0.38 + strataN * 5.2);
        float crevice = (!fastAlp && vTerrainCamDist < uTerrainDetailDist * 1.55)
          ? smoothstep(0.2, 0.56, valueNoiseTer(vTerrainWorld.xz * 0.14 + vec2(vTerrainWorld.y * 0.08)))
          : 0.72;
        vec3 rockAlbedo = rockTex * vec3(0.86, 0.84, 0.8) * strataBand * (0.64 + 0.38 * crevice);

        float snowNoise = vTerrainCamDist < 190.0 ? valueNoiseTer(vTerrainWorld.xz * 0.025 + vec2(7.1, 3.3)) : 0.5;
        float snowLine = uEarthDetailsMask > 0.5 ? (345.0 + (snowNoise - 0.5) * 95.0) : (52.0 + (snowNoise - 0.5) * 24.0);
        float snowSpan = uEarthDetailsMask > 0.5 ? 135.0 : 28.0;
        float snowBreak = uEarthDetailsMask > 0.5 ? 1.0 : smoothstep(0.28, 0.72, valueNoiseTer(vTerrainWorld.xz * 0.065 + vec2(-3.1, 8.7)) * 0.7 + crevice * 0.45);
        gAlpineSnow = smoothstep(snowLine, snowLine + snowSpan, vTerrainWorld.y) * smoothstep(0.44, 0.14, gAlpineSlope) * snowBreak * gBiomeKeep;
        gAlpineIce = smoothstep(615.0, 710.0, vTerrainWorld.y) * smoothstep(0.54, 0.18, gAlpineSlope) * gBiomeKeep;

        vec2 toStream = vTerrainWorld.xz - mix(vec2(-226.0, -906.0), vec2(-152.0, -676.0), clamp((vTerrainWorld.z + 906.0) / 230.0, 0.0, 1.0));
        float streamNear = 1.0 - smoothstep(4.5, 16.0, length(toStream));
        float marshNear = (1.0 - smoothstep(46.0, 64.0, length(vTerrainWorld.xz - vec2(-152.0, -660.0)))) * (1.0 - smoothstep(13.6, 15.2, vTerrainWorld.y));
        gAlpineWet = clamp(max(streamNear * smoothstep(12.0, 26.0, vTerrainWorld.y), marshNear), 0.0, 1.0) * uEarthDetailsMask;
        rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(0.46, 0.5, 0.52), gAlpineWet * 0.78);

        vec3 snowCol = mix(vec3(0.76, 0.81, 0.86), vec3(0.62, 0.76, 0.88), gAlpineIce * 0.65);
        vec3 alpineCol = mix(rockAlbedo, snowCol, clamp(gAlpineSnow + gAlpineIce * 0.45, 0.0, 1.0));
        float skiRaw = (uEarthDetailsMask > 0.5 && vTerrainWorld.y > 20.0) ? clamp(vSurfWeights.y, 0.0, 1.0) : 0.0;
        float skiEdgeNoise = valueNoiseTer(vTerrainWorld.xz * 0.11 + vec2(3.1, -5.4));
        float skiSnowMask = smoothstep(0.14, 0.72, skiRaw + (skiEdgeNoise - 0.5) * 0.34);
        if (skiSnowMask > 0.02) {
          float groom = 0.96 + 0.04 * sin(dot(vTerrainWorld.xz, vec2(0.64, -0.77)) * 5.2);
          float sparkle = vTerrainCamDist < uTerrainDetailDist * 1.5 ? pow(valueNoiseTer(vTerrainWorld.xz * 0.65), 4.0) * 0.18 : 0.0;
          vec3 bermShade = vec3(0.7, 0.82, 0.94);
          vec3 centerSnow = vec3(0.92, 0.96, 1.0) * groom + vec3(sparkle);
          vec3 groomedSnow = mix(bermShade, centerSnow, smoothstep(0.2, 0.85, skiRaw));
          alpineCol = mix(alpineCol, groomedSnow, skiSnowMask);
          gAlpineSnow = max(gAlpineSnow, skiSnowMask);
        }
        float mtnRoadMask = (uEarthDetailsMask > 0.5 && vTerrainWorld.y > 20.0) ? clamp(vSurfWeights.w, 0.0, 1.0) : 0.0;
        if (mtnRoadMask > 0.05) {
          float stripe = 1.0 - smoothstep(0.06, 0.14, abs(fract(length(vTerrainWorld.xz - vec2(-228.48, -919.31)) * 0.18) - 0.5));
          vec3 mtnAsph = mix(vec3(0.18, 0.19, 0.21), vec3(0.82, 0.8, 0.72), stripe * 0.18 * step(0.45, mtnRoadMask));
          alpineCol = mix(alpineCol, mtnAsph, mtnRoadMask);
          gAlpineSnow *= (1.0 - mtnRoadMask);
        }
        float alpineBlend = clamp(max(gRockExpose, max(gAlpineSnow, max(gAlpineWet * 0.5, max(skiSnowMask, mtnRoadMask)))), 0.0, 1.0);
        finalAlbedo = mix(finalAlbedo, alpineCol, alpineBlend * (1.0 - gRoadAsph) * (1.0 - gRoadCurb));
      }`;

export const ALPINE_ROUGH_PATCH = `
      float wetOrIce = max(gAlpineIce * 0.85, gAlpineWet * 0.78);
      roughnessFactor = mix(roughnessFactor, mix(mix(0.92, 0.72, gAlpineSnow), 0.24, wetOrIce), gRockExpose);`;

export const ALPINE_NORMAL_PATCH = `
      if (uTerrainFastMode < 0.5 && gRockExpose > 0.04 && vTerrainCamDist < uTerrainDetailDist * 1.05) {
        vec3 rNormSample = sampleTriplanarGrad(uRockNorm, vTerrainWorld, gDdxPos, gDdyPos, gAlpineWnorm, 0.085);
        vec2 rN = (rNormSample.xy * 2.0 - 1.0) * 0.9 * gRockExpose * (1.0 - gAlpineSnow * 0.72);
        normal = normalize(normal + (viewMatrix * vec4(rN.x, 0.0, -rN.y, 0.0)).xyz);
      }`;

export function createAlpineProxyMaterial(textures: TexturePack, chunkVisTex: THREE.DataTexture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.0 });
  const roadCount = ROAD_SEGMENTS.length;
  const roadVecs = ROAD_SEGMENTS.map((r) => new THREE.Vector4(r.x1, r.z1, r.x2, r.z2));
  const roadHalfW = ROAD_SEGMENTS.map((r) => r.width * 0.5);

  mat.customProgramCacheKey = () => `alpine_proxy_v1_${roadCount}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    shader.uniforms.uRoads = { value: roadVecs };
    shader.uniforms.uRoadHalfW = { value: roadHalfW };
    shader.uniforms.uDiffArray = { value: textures.terrainDiffArray };
    shader.uniforms.uNormArray = { value: textures.terrainNormArray };
    shader.uniforms.uArmAsphalt = { value: textures.asphaltArm };
    shader.uniforms.uRockDiff = { value: textures.mossRock.diff };
    shader.uniforms.uRockNorm = { value: textures.mossRock.nor };
    shader.uniforms.uChunkVisTex = { value: chunkVisTex };
    shader.uniforms.uTerrainDetailDist = TERRAIN_DETAIL_UNIFORMS.uTerrainDetailDist;
    shader.uniforms.uTerrainFastMode = TERRAIN_DETAIL_UNIFORMS.uTerrainFastMode;
    shader.uniforms.uEarthDetailsMask = TERRAIN_DETAIL_UNIFORMS.uEarthDetailsMask;

    let vs = patchVertexCurvature(shader.vertexShader);
    vs = vs.replace(
      'void main() {',
      `attribute vec4 aSurfWeights;
      varying vec4 vSurfWeights;
      varying vec3 vTerrainWorld;
      varying vec3 vTerrainWorldNorm;
      varying float vTerrainCamDist;
      void main() {
        vSurfWeights = aSurfWeights;
        vTerrainWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vTerrainWorldNorm = normalize(mat3(modelMatrix) * normal);
        vTerrainCamDist = length(vTerrainWorld.xz - uCamPos.xz);`
    );
    shader.vertexShader = vs;

    let fs = buildTerrainHeaderGlsl(roadCount) + ALPINE_HEADER_GLSL + `\nuniform sampler2D uChunkVisTex;\n` + shader.fragmentShader;
    const patchedMap = TERRAIN_MAP_FRAGMENT.replace(
      'diffuseColor.rgb *= mix(finalAlbedo, cRoad, gRoadAsph);',
      `${ALPINE_MAP_PATCH}\n      diffuseColor.rgb *= mix(finalAlbedo, cRoad, gRoadAsph);`
    );
    fs = fs.replace(
      '#include <map_fragment>',
      `vec2 proxyChunkUv = (floor((vTerrainWorld.xz + 2048.0) / 128.0) + 0.5) / 32.0;
      if (proxyChunkUv.x >= 0.0 && proxyChunkUv.x <= 1.0 && proxyChunkUv.y >= 0.0 && proxyChunkUv.y <= 1.0 && texture2D(uChunkVisTex, proxyChunkUv).r > 0.5) discard;
      ${patchedMap}`
    );
    fs = fs.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ALPINE_ROUGH_PATCH}`);
    fs = fs.replace('#include <normal_fragment_maps>', `${TERRAIN_NORMAL_FRAGMENT}\n${ALPINE_NORMAL_PATCH}`);
    shader.fragmentShader = fs;
  };
  return mat;
}