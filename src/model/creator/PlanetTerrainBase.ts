import { clamp, smoothstep } from '../../core/MathUtils.ts';
import { fbm2D } from '../world/Noise2D.ts';
import type { CreatorSurfaceKind, PlanetSurfacePreset } from './WorldOverrideOps.ts';

export interface PlanetTerrainOut {
  height: number;
  wGrass: number;
  wSand: number;
  wMud: number;
  wCobble: number;
  wConcrete: number;
  surface: CreatorSurfaceKind;
  zoneId: string | null;
}

export function samplePlanetBaseHeightOnly(
  x: number,
  z: number,
  seed: number,
  preset: PlanetSurfacePreset
): number {
  if (preset === 'flat' || preset === 'earth_terrain') return 0;
  const dist0 = Math.hypot(x, z);
  const spawnFlat = smoothstep(26, 78, dist0);

  if (preset === 'rolling') {
    const hills = (fbm2D(x * 0.0028, z * 0.0028, seed, 4) - 0.45) * 20;
    const detail = (fbm2D(x * 0.011, z * 0.011, seed + 41, 2) - 0.5) * 2.4;
    return (hills + detail) * spawnFlat;
  }

  if (preset === 'canyon') {
    const ridge = Math.abs(fbm2D(x * 0.0024, z * 0.0024, seed + 17, 4) * 2 - 1);
    const stepT = smoothstep(0.2, 0.56, ridge);
    const bed = (fbm2D(x * 0.007, z * 0.007, seed + 83, 2) - 0.5) * 4;
    const canyonH = -10.5 + stepT * 28.0 + bed;
    return canyonH * spawnFlat;
  }

  if (preset === 'archipelago') {
    const isl = fbm2D(x * 0.0022, z * 0.0022, seed + 29, 4);
    const detail = (fbm2D(x * 0.009, z * 0.009, seed + 61, 2) - 0.5) * 3.0;
    const h = (isl - 0.46) * 36 + detail;
    const spawnPad = (1 - spawnFlat) * 1.4;
    return h * spawnFlat + spawnPad;
  }

  // 'alpine'
  const base = (fbm2D(x * 0.002, z * 0.002, seed + 11, 3) - 0.42) * 22;
  const peakRaw = 1 - Math.abs(fbm2D(x * 0.0019, z * 0.0019, seed + 137, 4) * 2 - 1);
  const peaks = Math.pow(peakRaw, 1.95) * 58;
  return (base + peaks) * spawnFlat;
}

export function samplePlanetBaseTerrain(
  x: number,
  z: number,
  seed: number,
  preset: PlanetSurfacePreset,
  includeWeights: boolean,
  out: PlanetTerrainOut
): void {
  const h = samplePlanetBaseHeightOnly(x, z, seed, preset);
  out.height = h;
  out.zoneId = null;

  if (preset === 'flat' || preset === 'earth_terrain') {
    out.surface = 'grass';
    if (includeWeights) {
      out.wGrass = 1;
      out.wSand = 0;
      out.wMud = 0;
      out.wCobble = 0;
      out.wConcrete = 0;
    }
    return;
  }

  let sandW = 0;
  let mudW = 0;
  let rockW = 0;

  if (preset === 'canyon') {
    sandW = smoothstep(4, -3, h) * 0.85;
    rockW = smoothstep(6, 16, h) * 0.9;
    mudW = smoothstep(-4, -10, h) * 0.55;
  } else if (preset === 'archipelago') {
    mudW = smoothstep(-0.8, -4.5, h) * 0.72;
    sandW = clamp(1 - Math.abs(h + 0.1) * 0.45, 0, 1) * 0.85;
    rockW = smoothstep(10, 19, h) * 0.78;
  } else if (preset === 'alpine') {
    rockW = smoothstep(16, 32, h) * 0.92;
    sandW = smoothstep(-1.5, -5.0, h) * 0.65;
  } else {
    sandW = smoothstep(-1.2, -5.5, h) * 0.78;
    rockW = smoothstep(10, 19, h) * 0.84;
  }

  const rawExtra = sandW + mudW + rockW;
  if (rawExtra > 1) {
    const inv = 1 / rawExtra;
    sandW *= inv;
    mudW *= inv;
    rockW *= inv;
  }
  const grassW = Math.max(0, 1 - Math.min(1, rawExtra));

  out.surface =
    rockW > 0.45
      ? 'concrete'
      : mudW > 0.42
        ? 'mud'
        : sandW > 0.42
          ? 'sand'
          : 'grass';

  if (includeWeights) {
    out.wGrass = grassW;
    out.wSand = sandW;
    out.wMud = mudW;
    out.wCobble = 0;
    out.wConcrete = rockW;
  }
}
