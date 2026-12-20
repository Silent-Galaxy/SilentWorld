import * as THREE from 'three';

import { FRAG_SKY } from './SkyDomeGlsl.ts';

const VERT_SKY = `
varying vec3 vLocalPos;
void main() {
  vLocalPos = position;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip.xyww;
}`;

const VERT_IBL = `
varying vec3 vLocalPos;
void main() {
  vLocalPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG_IBL = `
uniform vec3 uSunDir;
uniform vec3 uZenithColor;
uniform vec3 uMidSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunColor;
uniform float uRayleigh;
uniform float uMieCoeff;
uniform float uSunsetGlow;
varying vec3 vLocalPos;
void main() {
  vec3 dir = normalize(vLocalPos);
  float elev = clamp(dir.y, -0.3, 1.0);
  float h = max(elev, 0.0);
  vec3 sDir = normalize(uSunDir);
  float sunDot = max(dot(dir, sDir), 0.0);
  float airMass = clamp(1.0 / (h + 0.14), 1.0, 7.5);
  float rayleighGlow = clamp((airMass - 1.0) * 0.16 * uRayleigh, 0.0, 1.0);
  vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
  col = mix(col, uZenithColor, smoothstep(0.16, 0.88, h));
  col = mix(col, uHorizonColor * (0.94 + 0.24 * sunDot), rayleighGlow * 0.62);
  col += uSunColor * (1.0 - h) * (1.0 - h) * (1.0 - h) * (0.1 + 0.34 * uSunsetGlow) * sunDot;
  col = mix(col, uHorizonColor * 0.72, smoothstep(0.0, -0.18, elev));
  col += uSunColor * uMieCoeff * 8.0 * smoothstep(-0.14, 0.06, sDir.y) * (0.3 + 0.7 * sunDot);
  gl_FragColor = vec4(col, 1.0);
}`;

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
    readonly uSimpleClouds: { value: number };
    readonly uCloudTex: { value: THREE.Texture };
    readonly uUnderwater: { value: number };
    readonly uUnderwaterTint: { value: THREE.Color };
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
    uSimpleClouds: { value: 0.0 },
    uCloudTex: { value: cloudTex }
    , uUnderwater: { value: 0.0 },
    uUnderwaterTint: { value: new THREE.Color(0x046ba6) }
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
