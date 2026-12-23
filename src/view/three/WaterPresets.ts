export type WaterBiomeId =
  | 'lake'
  | 'sea'
  | 'marsh'
  | 'city_marsh'
  | 'stream_waterfall'
  | 'plains_river'
  | 'aquarium_surface'
  | 'frog_pond'
  | 'trough';

export type WaterVolumeId = 'tank_volume' | 'reef_volume' | 'frog_volume' | 'sky_tube';

export interface WaterSurfacePreset {
  readonly id: WaterBiomeId;
  readonly shallowColor: number;
  readonly deepColor: number;
  readonly sssColor: number;
  readonly extinction: readonly [number, number, number];
  readonly waveScale: number;
  readonly swellVar: number;
  readonly normalAmp: number;
  readonly flowSpeed: number;
  readonly flowMode: 0 | 1;
  readonly marshMix: number;
  readonly causticStrength: number;
  readonly sssStrength: number;
  readonly fresnelPower: number;
  readonly reflStrength: number;
  readonly foamStrength: number;
  readonly shoreFoamStrength: number;
  readonly opacityMin: number;
  readonly opacityMax: number;
  readonly defaultDepth: number;
  readonly enablePlanarRefl: boolean;
}

export interface WaterVolumePreset {
  readonly id: WaterVolumeId;
  readonly shallowColor: number;
  readonly deepColor: number;
  readonly glowColor: number;
  readonly extinction: readonly [number, number, number];
  readonly flowSpeed: number;
  readonly isTube: boolean;
  readonly godRayStrength: number;
  readonly causticStrength: number;
  readonly opacityMin: number;
  readonly opacityMax: number;
}

const BASE_LAKE: WaterSurfacePreset = {
  id: 'lake', shallowColor: 0x19c8d8, deepColor: 0x053a7a, sssColor: 0x26f2d4,
  extinction: [2.1, 0.62, 0.34], waveScale: 1.05, swellVar: 0.9, normalAmp: 1.15,
  flowSpeed: 1.0, flowMode: 0, marshMix: 0.0, causticStrength: 1.0, sssStrength: 1.0,
  fresnelPower: 3.6, reflStrength: 1.0, foamStrength: 1.0, shoreFoamStrength: 1.0,
  opacityMin: 0.22, opacityMax: 0.96, defaultDepth: 0.65, enablePlanarRefl: true
};

export function extendSurfacePreset(id: WaterBiomeId, parent: WaterSurfacePreset, patch: Partial<Omit<WaterSurfacePreset, 'id'>>): WaterSurfacePreset {
  return { ...parent, ...patch, id };
}

export function extendVolumePreset(id: WaterVolumeId, parent: WaterVolumePreset, patch: Partial<Omit<WaterVolumePreset, 'id'>>): WaterVolumePreset {
  return { ...parent, ...patch, id };
}

const SEA = extendSurfacePreset('sea', BASE_LAKE, {
  shallowColor: 0x1099bd, deepColor: 0x042b66, sssColor: 0x1ef0d8, extinction: [2.4, 0.62, 0.32],
  waveScale: 1.52, swellVar: 1.0, foamStrength: 1.25, shoreFoamStrength: 1.15, opacityMin: 0.26, opacityMax: 0.97, defaultDepth: 0.92
});

const MARSH = extendSurfacePreset('marsh', BASE_LAKE, {
  shallowColor: 0x3c7d4a, deepColor: 0x102e24, sssColor: 0x52b868, extinction: [3.2, 1.65, 2.35],
  waveScale: 0.48, swellVar: 0.5, normalAmp: 0.68, flowSpeed: 0.28, marshMix: 0.62, causticStrength: 0.58,
  sssStrength: 0.55, fresnelPower: 4.1, reflStrength: 0.72, foamStrength: 0.26, shoreFoamStrength: 0.42, opacityMin: 0.64, opacityMax: 0.97, defaultDepth: 0.72
});

const CITY_MARSH = extendSurfacePreset('city_marsh', BASE_LAKE, {
  shallowColor: 0x16b8c4, deepColor: 0x05386e, sssColor: 0x32f4d8, extinction: [2.12, 0.68, 0.42],
  waveScale: 1.18, swellVar: 0.95, normalAmp: 1.12, marshMix: 0.08, foamStrength: 1.05, shoreFoamStrength: 1.0, opacityMin: 0.24, opacityMax: 0.96, enablePlanarRefl: true
});

const STREAM_WATERFALL = extendSurfacePreset('stream_waterfall', BASE_LAKE, {
  shallowColor: 0x32bde0, deepColor: 0x0b6b96, sssColor: 0x72f2ff, extinction: [1.75, 0.52, 0.34],
  waveScale: 0.0, swellVar: 0.0, normalAmp: 0.88, flowSpeed: 1.0, flowMode: 1, causticStrength: 0.9,
  sssStrength: 0.68, fresnelPower: 3.2, reflStrength: 0.56, foamStrength: 1.0, shoreFoamStrength: 0.86, opacityMin: 0.74, opacityMax: 0.95, enablePlanarRefl: false
});

const PLAINS_RIVER = extendSurfacePreset('plains_river', STREAM_WATERFALL, {
  shallowColor: 0x20b5a8, deepColor: 0x074d62, sssColor: 0x52f2d8, extinction: [2.1, 0.78, 0.52],
  waveScale: 0.22, normalAmp: 0.78, flowSpeed: 0.78, marshMix: 0.08, reflStrength: 0.80, foamStrength: 0.62, shoreFoamStrength: 0.68, opacityMin: 0.72, opacityMax: 0.94, defaultDepth: 0.72
});

const AQUARIUM_SURFACE = extendSurfacePreset('aquarium_surface', BASE_LAKE, {
  shallowColor: 0x16b8e0, deepColor: 0x085aa8, sssColor: 0x3cf0e8, extinction: [1.85, 0.58, 0.32],
  waveScale: 0.0, swellVar: 0.0, normalAmp: 0.48, flowSpeed: 0.78, causticStrength: 0.92, sssStrength: 0.48,
  fresnelPower: 2.8, reflStrength: 0.72, foamStrength: 0.12, shoreFoamStrength: 0.24, opacityMin: 0.28, opacityMax: 0.66, defaultDepth: 0.52, enablePlanarRefl: false
});

const FROG_POND = extendSurfacePreset('frog_pond', AQUARIUM_SURFACE, {
  shallowColor: 0x308d58, deepColor: 0x133e28, sssColor: 0x52c468, extinction: [3.2, 1.55, 2.35],
  normalAmp: 0.36, flowSpeed: 0.35, marshMix: 0.36, causticStrength: 0.68, foamStrength: 0.15, shoreFoamStrength: 0.46, opacityMin: 0.48, opacityMax: 0.84, defaultDepth: 0.55
});

const TROUGH = extendSurfacePreset('trough', AQUARIUM_SURFACE, {
  shallowColor: 0x1c96b2, deepColor: 0x0d5072, normalAmp: 0.38, flowSpeed: 0.42,
  foamStrength: 0.08, shoreFoamStrength: 0.22, opacityMin: 0.62, opacityMax: 0.88, defaultDepth: 0.48
});

export const WATER_SURFACE_PRESETS: Record<WaterBiomeId, WaterSurfacePreset> = {
  lake: BASE_LAKE, sea: SEA, marsh: MARSH, city_marsh: CITY_MARSH, stream_waterfall: STREAM_WATERFALL,
  plains_river: PLAINS_RIVER, aquarium_surface: AQUARIUM_SURFACE, frog_pond: FROG_POND, trough: TROUGH
};

const BASE_TANK_VOL: WaterVolumePreset = {
  id: 'tank_volume', shallowColor: 0x14a4db, deepColor: 0x033073, glowColor: 0x47d1f5,
  extinction: [2.55, 0.78, 0.34], flowSpeed: 1.0, isTube: false, godRayStrength: 0.34, causticStrength: 0.38, opacityMin: 0.18, opacityMax: 0.68
};

export const WATER_VOLUME_PRESETS: Record<WaterVolumeId, WaterVolumePreset> = {
  tank_volume: BASE_TANK_VOL,
  reef_volume: extendVolumePreset('reef_volume', BASE_TANK_VOL, {
    shallowColor: 0x1cd0eb, deepColor: 0x085aa8, glowColor: 0x62ebff, extinction: [2.1, 0.65, 0.32],
    godRayStrength: 0.4, causticStrength: 0.46, opacityMin: 0.16, opacityMax: 0.54
  }),
  frog_volume: extendVolumePreset('frog_volume', BASE_TANK_VOL, {
    shallowColor: 0x2ea068, deepColor: 0x0e422e, glowColor: 0x68d48c, extinction: [3.2, 1.45, 2.2],
    flowSpeed: 0.42, godRayStrength: 0.22, causticStrength: 0.3, opacityMin: 0.22, opacityMax: 0.58
  }),
  sky_tube: extendVolumePreset('sky_tube', BASE_TANK_VOL, {
    shallowColor: 0x22d0f2, deepColor: 0x0856a6, glowColor: 0x74f0ff, extinction: [1.95, 0.56, 0.28],
    flowSpeed: 1.65, isTube: true, godRayStrength: 0.48, causticStrength: 0.52, opacityMin: 0.28, opacityMax: 0.76
  })
};