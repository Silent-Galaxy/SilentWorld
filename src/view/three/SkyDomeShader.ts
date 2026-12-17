import * as THREE from 'three';

import { FRAG_IBL, FRAG_SKY, VERT_IBL, VERT_SKY } from './SkyDomeGlsl.ts';

export interface SkyDomeHandle {
  readonly mesh: THREE.Mesh;
  readonly uniforms: {
    readonly uSunDir: { value: THREE.Vector3 };
    readonly uMoonDir: { value: THREE.Vector3 };
    readonly uZenithColor: { value: THREE.Color };
    readonly uMidSkyColor: { value: THREE.Color };
    readonly uHorizonColor: { value: THREE.Color };
    readonly uSunColor: { value: THREE.Color };
    readonly uCloudColor: { value: THREE.Color };
    readonly uCloudShade: { value: THREE.Color };
    readonly uCloudCover: { value: number };
    readonly uRayleigh: { value: number };
    readonly uMieCoeff: { value: number };
    readonly uSunsetGlow: { value: number };
    readonly uStarIntensity: { value: number };
    readonly uMoonIntensity: { value: number };
    readonly uSpaceBlend: { value: number };
    readonly uTime: { value: number };
    readonly uCloudTex: { value: THREE.Texture };
  };
  dispose(): void;
}

export function createSkyDome(radius: number, cloudTex: THREE.Texture, isIbl = false): SkyDomeHandle {
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.32).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.45, 0.52, 0.42).normalize() },
    uZenithColor: { value: new THREE.Color(0x1f5fb8) },
    uMidSkyColor: { value: new THREE.Color(0x5da4e6) },
    uHorizonColor: { value: new THREE.Color(0xc2e3f8) },
    uSunColor: { value: new THREE.Color(0xfff4d8) },
    uCloudColor: { value: new THREE.Color(0xffffff) },
    uCloudShade: { value: new THREE.Color(0x8fa8c7) },
    uCloudCover: { value: 0.48 },
    uRayleigh: { value: 1.0 },
    uMieCoeff: { value: 0.015 },
    uSunsetGlow: { value: 0.0 },
    uStarIntensity: { value: 0.0 },
    uMoonIntensity: { value: 0.0 },
    uSpaceBlend: { value: 0.0 },
    uTime: { value: 0.0 },
    uCloudTex: { value: cloudTex }
  };

  const geo = new THREE.SphereGeometry(radius, isIbl ? 16 : 28, isIbl ? 12 : 18);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: isIbl ? VERT_IBL : VERT_SKY,
    fragmentShader: isIbl ? FRAG_IBL : FRAG_SKY,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: !isIbl,
    depthFunc: THREE.LessEqualDepth,
    fog: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = isIbl ? 0 : 50;
  mesh.frustumCulled = false;

  return {
    mesh,
    uniforms,
    dispose(): void {
      geo.dispose();
      mat.dispose();
    }
  };
}
