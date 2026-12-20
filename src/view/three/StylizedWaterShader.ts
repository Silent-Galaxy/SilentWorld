import * as THREE from 'three';
import { WATER_FRAG_SHADER, WATER_VERT_SHADER } from './StylizedWaterGlsl.ts';
import { SHARED_LAKE_REFLECTION } from './WaterPlanarReflection.ts';
import { SHARED_WATER_RIPPLES } from './WaterRippleSimulator.ts';
import { CURVE_UNIFORMS } from './WorldCurveShader.ts';

export interface WaterSkyUniforms {
  readonly uTime: { value: number };
  readonly uSunDir: { value: THREE.Vector3 };
  readonly uSunColor: { value: THREE.Color };
  readonly uCloudColor: { value: THREE.Color };
  readonly uCloudShade: { value: THREE.Color };
  readonly uFogColor: { value: THREE.Color };
  readonly uFogDensity: { value: number };
  readonly uSunVis: { value: number };
}

export function createWaterSkyUniforms(): WaterSkyUniforms {
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.32).normalize() },
    uSunColor: { value: new THREE.Color(0xfff4d8) },
    uCloudColor: { value: new THREE.Color(0xffffff) },
    uCloudShade: { value: new THREE.Color(0x8fa8c7) },
    uFogColor: { value: new THREE.Color(0xc2e3f8) },
    uFogDensity: { value: 0.0012 },
    uSunVis: { value: 1.0 }
  };
}

export const SHARED_WATER_SKY: WaterSkyUniforms = createWaterSkyUniforms();

export interface StylizedWaterOptions {
  readonly waveScale?: number;
  readonly shallowColor?: number;
  readonly deepColor?: number;
  readonly sssColor?: number;
  readonly inflowPos?: THREE.Vector2;
  readonly hasInflow?: boolean;
  readonly marshMix?: number;
  readonly marshAlgae?: THREE.Texture;
  readonly waterFoam?: THREE.Texture;
  readonly enablePlanarRefl?: boolean;
}

function hexToVec3(hex: number): THREE.Vector3 {
  return new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
}

export function createStylizedWaterMaterial(
  waterNor: THREE.Texture,
  causticsTex: THREE.Texture,
  sky: WaterSkyUniforms,
  opts: StylizedWaterOptions = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius,
      uWaveScale: { value: opts.waveScale ?? 1.0 },
      uShallowColor: { value: hexToVec3(opts.shallowColor ?? 0x0eb5d4) },
      uDeepColor: { value: hexToVec3(opts.deepColor ?? 0x0a56c7) },
      uSssColor: { value: hexToVec3(opts.sssColor ?? 0x1be8cb) },
      uInflowPos: { value: opts.inflowPos ?? new THREE.Vector2() },
      uHasInflow: { value: opts.hasInflow ? 1.0 : 0.0 },
      uMarshMix: { value: opts.marshMix ?? 0.0 },
      uWaterNor: { value: waterNor },
      uCaustics: { value: causticsTex },
      uMarshAlgae: { value: opts.marshAlgae ?? causticsTex },
      uWaterFoam: { value: opts.waterFoam ?? causticsTex }
      , ...SHARED_WATER_RIPPLES,
      uReflTex: SHARED_LAKE_REFLECTION.uReflTex,
      uReflMatrix: SHARED_LAKE_REFLECTION.uReflMatrix,
      uReflMix: opts.enablePlanarRefl ? SHARED_LAKE_REFLECTION.uReflMix : { value: 0.0 }
    },
    vertexShader: WATER_VERT_SHADER,
    fragmentShader: WATER_FRAG_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}