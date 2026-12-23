import * as THREE from 'three';
import { buildWaterCoreVert, WATER_FRAG_SHADER } from './StylizedWaterGlsl.ts';
import { WATER_SURFACE_PRESETS, type WaterBiomeId, type WaterSurfacePreset } from './WaterPresets.ts';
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

export interface WaterTextureBundle {
  readonly waterNor: THREE.Texture;
  readonly waterCaustics: THREE.Texture;
  readonly marshAlgae?: THREE.Texture;
  readonly waterFoam?: THREE.Texture;
}

export interface StylizedWaterOptions {
  readonly waveScale?: number;
  readonly normalAmp?: number;
  readonly flowSpeed?: number;
  readonly shallowColor?: number;
  readonly deepColor?: number;
  readonly sssColor?: number;
  readonly extinction?: readonly [number, number, number];
  readonly inflowPos?: THREE.Vector2;
  readonly hasInflow?: boolean;
  readonly marshMix?: number;
  readonly marshAlgae?: THREE.Texture;
  readonly waterFoam?: THREE.Texture;
  readonly enablePlanarRefl?: boolean;
  readonly hasVertexDepth?: boolean;
  readonly defaultDepth?: number;
  readonly opacityRange?: readonly [number, number];
}

function hexToVec3(hex: number): THREE.Vector3 {
  return new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
}

function buildWaterFromPreset(
  preset: WaterSurfacePreset,
  textures: WaterTextureBundle,
  sky: WaterSkyUniforms,
  opts: StylizedWaterOptions = {}
): THREE.ShaderMaterial {
  const hasDepth = opts.hasVertexDepth ?? false;
  const ext = opts.extinction ?? preset.extinction;
  const opRange = opts.opacityRange ?? [preset.opacityMin, preset.opacityMax];
  const useRefl = opts.enablePlanarRefl ?? preset.enablePlanarRefl;
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sky,
      uCamPos: CURVE_UNIFORMS.uCamPos,
      uPlanetRadius: CURVE_UNIFORMS.uPlanetRadius,
      uWaveScale: { value: opts.waveScale ?? preset.waveScale },
      uSwellVar: { value: preset.swellVar },
      uNormalAmp: { value: opts.normalAmp ?? preset.normalAmp },
      uFlowSpeed: { value: opts.flowSpeed ?? preset.flowSpeed },
      uFlowMode: { value: preset.flowMode },
      uDefaultDepth: { value: opts.defaultDepth ?? preset.defaultDepth },
      uShallowColor: { value: hexToVec3(opts.shallowColor ?? preset.shallowColor) },
      uDeepColor: { value: hexToVec3(opts.deepColor ?? preset.deepColor) },
      uSssColor: { value: hexToVec3(opts.sssColor ?? preset.sssColor) },
      uExtinct: { value: new THREE.Vector3(ext[0], ext[1], ext[2]) },
      uCausticStrength: { value: preset.causticStrength },
      uSssStrength: { value: preset.sssStrength },
      uFresnelPow: { value: preset.fresnelPower },
      uReflStrength: { value: preset.reflStrength },
      uFoamStrength: { value: preset.foamStrength },
      uShoreFoamStrength: { value: preset.shoreFoamStrength },
      uOpacityRange: { value: new THREE.Vector2(opRange[0], opRange[1]) },
      uInflowPos: { value: opts.inflowPos ?? new THREE.Vector2() },
      uHasInflow: { value: opts.hasInflow ? 1.0 : 0.0 },
      uMarshMix: { value: opts.marshMix ?? preset.marshMix },
      uWaterNor: { value: textures.waterNor },
      uCaustics: { value: textures.waterCaustics },
      uMarshAlgae: { value: opts.marshAlgae ?? textures.marshAlgae ?? textures.waterCaustics },
      uWaterFoam: { value: opts.waterFoam ?? textures.waterFoam ?? textures.waterCaustics },
      ...SHARED_WATER_RIPPLES,
      uReflTex: SHARED_LAKE_REFLECTION.uReflTex,
      uReflMatrix: SHARED_LAKE_REFLECTION.uReflMatrix,
      uReflMix: useRefl ? SHARED_LAKE_REFLECTION.uReflMix : { value: 0.0 }
    },
    vertexShader: buildWaterCoreVert(hasDepth),
    fragmentShader: WATER_FRAG_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export function createWaterMaterial(
  presetId: WaterBiomeId,
  textures: WaterTextureBundle,
  sky: WaterSkyUniforms = SHARED_WATER_SKY,
  opts: StylizedWaterOptions = {}
): THREE.ShaderMaterial {
  return buildWaterFromPreset(WATER_SURFACE_PRESETS[presetId], textures, sky, opts);
}

export function createStylizedWaterMaterial(
  waterNor: THREE.Texture,
  causticsTex: THREE.Texture,
  sky: WaterSkyUniforms,
  opts: StylizedWaterOptions = {}
): THREE.ShaderMaterial {
  const presetId: WaterBiomeId = (opts.marshMix ?? 0) > 0.5 ? 'marsh' : 'lake';
  return createWaterMaterial(presetId, { waterNor, waterCaustics: causticsTex }, sky, {
    hasVertexDepth: true,
    ...opts
  });
}