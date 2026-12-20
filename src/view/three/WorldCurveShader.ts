import * as THREE from 'three';
import type { CSM } from 'three/addons/csm/CSM.js';
import type { ShadowQuality } from '../../core/GameSettingsDefaults.ts';

export const PLANET_RADIUS = 8500;

export const CURVE_UNIFORMS = {
  uCamPos: { value: new THREE.Vector3() },
  uPlanetRadius: { value: PLANET_RADIUS }
};

export function patchVertexCurvature(vertexShader: string): string {
  const header = `uniform vec3 uCamPos;\nuniform float uPlanetRadius;\n`;
  return (
    header +
    vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4( transformed, 1.0 );
      #ifdef USE_BATCHING
        mvPosition = batchingMatrix * mvPosition;
      #endif
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      vec4 curvedWorld = modelMatrix * mvPosition;
      vec2 dHoriz = curvedWorld.xz - uCamPos.xz;
      curvedWorld.y -= dot(dHoriz, dHoriz) / (2.0 * uPlanetRadius);
      mvPosition = viewMatrix * curvedWorld;
      gl_Position = projectionMatrix * mvPosition;`
    )
  );
}

export function applyWorldCurvature<T extends THREE.Material>(material: T): T {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${prevKey ? prevKey.call(material) + '|' : ''}world_curve_v2`;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(material, shader, renderer);
    shader.uniforms.uCamPos = CURVE_UNIFORMS.uCamPos;
    shader.uniforms.uPlanetRadius = CURVE_UNIFORMS.uPlanetRadius;
    shader.vertexShader = patchVertexCurvature(shader.vertexShader);
  };
  return material;
}

export function ensureObjectWorldCurvature(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (!m.userData.worldCurved) {
        m.userData.worldCurved = true;
        applyWorldCurvature(m);
      }
    }
  });
}

export function attachCsmToMaterial(csm: CSM, material: THREE.Material): void {
  if (
    material instanceof THREE.MeshBasicMaterial ||
    material instanceof THREE.ShaderMaterial ||
    material instanceof THREE.MeshDepthMaterial
  ) {
    return;
  }
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  csm.setupMaterial(material);
  const csmCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(material, shader, renderer);
    csmCompile?.call(material, shader, renderer);
  };
  material.customProgramCacheKey = () =>
    `${prevKey ? prevKey.call(material) : ''}|csm_${csm.cascades}`;
  material.needsUpdate = true;
}

const SHADOW_PRESET_MAP: Record<Exclude<ShadowQuality, 'off'>, { size: number; maxFar: number; fade: boolean }> = {
  low: { size: 512, maxFar: 40, fade: false },
  medium: { size: 512, maxFar: 54, fade: false },
  high: { size: 1024, maxFar: 92, fade: true },
  ultra: { size: 2048, maxFar: 128, fade: true }
};

export function configureCsmQuality(csm: CSM, quality: ShadowQuality): void {
  const enabled = quality !== 'off';
  const cfg = enabled ? SHADOW_PRESET_MAP[quality] : SHADOW_PRESET_MAP.low;
  const maxFarChanged = csm.maxFar !== cfg.maxFar;
  csm.maxFar = cfg.maxFar;
  csm.fade = cfg.fade;
  for (const light of csm.lights) {
    light.castShadow = enabled;
    if (enabled && light.shadow.mapSize.x !== cfg.size) {
      light.shadow.mapSize.set(cfg.size, cfg.size);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  }
  if (maxFarChanged) csm.updateFrustums();
}