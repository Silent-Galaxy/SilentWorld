import * as THREE from 'three';
import { ROAD_SEGMENTS } from '../../model/world/data/SurfaceZones.ts';
import {
  ALPINE_HEADER_GLSL,
  ALPINE_MAP_PATCH,
  ALPINE_NORMAL_PATCH,
  ALPINE_ROUGH_PATCH
} from './AlpineTerrainShader.ts';
import {
  buildTerrainHeaderGlsl,
  TERRAIN_DETAIL_UNIFORMS,
  TERRAIN_MAP_FRAGMENT,
  TERRAIN_NORMAL_FRAGMENT
} from './TerrainShaderChunks.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { CURVE_UNIFORMS, patchVertexCurvature } from './WorldCurveShader.ts';

export function createTerrainMaterial(textures: TexturePack): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.0 });
  const roadCount = ROAD_SEGMENTS.length;
  const roadVecs = ROAD_SEGMENTS.map((r) => new THREE.Vector4(r.x1, r.z1, r.x2, r.z2));
  const roadHalfW = ROAD_SEGMENTS.map((r) => r.width * 0.5);

  mat.customProgramCacheKey = () => `terrain_array_roads_alpine_v6_${roadCount}`;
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
    shader.uniforms.uTerrainDetailDist = TERRAIN_DETAIL_UNIFORMS.uTerrainDetailDist;
    shader.uniforms.uTerrainFastMode = TERRAIN_DETAIL_UNIFORMS.uTerrainFastMode;
    shader.uniforms.uEarthDetailsMask = TERRAIN_DETAIL_UNIFORMS.uEarthDetailsMask;
    shader.uniforms.uStudioGrid = TERRAIN_DETAIL_UNIFORMS.uStudioGrid;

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

    let fs = buildTerrainHeaderGlsl(roadCount) + ALPINE_HEADER_GLSL + shader.fragmentShader;
    const patchedMap = TERRAIN_MAP_FRAGMENT.replace(
      'diffuseColor.rgb *= mix(finalAlbedo, cRoad, gRoadAsph);',
      `${ALPINE_MAP_PATCH}\n      diffuseColor.rgb *= mix(finalAlbedo, cRoad, gRoadAsph);`
    );
    fs = fs.replace('#include <map_fragment>', patchedMap);
    fs = fs.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float baseRough = 0.94 * tw.x + 0.92 * tw.y + 0.68 * tw.z + 0.82 * tw.w + 0.88 * twConcrete;
      float asphRough = mix(0.72, 0.56, gAsphRoughSample);
      roughnessFactor = clamp(mix(mix(mix(baseRough, 0.88, gRoadCurb), asphRough, gRoadAsph), 0.16, gShoreWet * 0.88), 0.14, 1.0);
      ${ALPINE_ROUGH_PATCH}`
    );
    fs = fs.replace('#include <normal_fragment_maps>', `${TERRAIN_NORMAL_FRAGMENT}\n${ALPINE_NORMAL_PATCH}`);
    shader.fragmentShader = fs;
  };
  return mat;
}
