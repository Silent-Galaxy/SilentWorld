import { sampleAlpineStructureHeight } from '../AlpinePathsData.ts';
import { sampleWildRockGroundHeight } from './WildRocksLayout.ts';
import { sampleTerrainHeight } from '../TerrainSampler.ts';
import { sampleWaterwayBridgeDeck } from '../WaterwayLayout.ts';

export interface MilitaryColliderBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly d: number;
  readonly rx?: number;
}

export const MILITARY_BASE = {
  x: 185,
  z: -185,
  groundY: 0.04,
  roofY: 4.04,
  heliSpawnY: 4.12
} as const;

const RAMP_SLOPE_RAD = Math.atan2(4.0, 12.0);
const RAMP_LEN = Math.hypot(12.0, 4.0);
const RAMP_HALF_H = 0.18;

export const MILITARY_COLLIDER_BOXES: readonly MilitaryColliderBox[] = [
  { id: 'hq', x: 185, y: 2.04, z: -185, w: 20, h: 4.0, d: 20 },
  {
    id: 'ramp',
    x: 185,
    y: 2.04 - RAMP_HALF_H * Math.cos(RAMP_SLOPE_RAD),
    z: -169 - RAMP_HALF_H * Math.sin(RAMP_SLOPE_RAD),
    w: 7.0,
    h: RAMP_HALF_H * 2,
    d: RAMP_LEN,
    rx: RAMP_SLOPE_RAD
  },
  { id: 'hangar_e', x: 215, y: 2.64, z: -185, w: 0.5, h: 5.2, d: 22 },
  { id: 'hangar_n', x: 208, y: 2.64, z: -195.75, w: 14, h: 5.2, d: 0.5 },
  { id: 'hangar_s', x: 208, y: 2.64, z: -174.25, w: 14, h: 5.2, d: 0.5 },
  { id: 'hangar_roof', x: 208, y: 5.34, z: -185, w: 14.6, h: 0.35, d: 22.6 },
  { id: 'tower', x: 158, y: 4.54, z: -204, w: 4.0, h: 9.0, d: 4.0 },
  { id: 'wall_n', x: 185, y: 0.61, z: -213, w: 74, h: 1.15, d: 0.6 },
  { id: 'wall_w', x: 148, y: 0.61, z: -185, w: 0.6, h: 1.15, d: 56 },
  { id: 'wall_e', x: 222, y: 0.61, z: -185, w: 0.6, h: 1.15, d: 56 },
  { id: 'wall_sw', x: 162, y: 0.61, z: -157, w: 28, h: 1.15, d: 0.6 },
  { id: 'wall_se', x: 206, y: 0.61, z: -157, w: 32, h: 1.15, d: 0.6 }
];

export function sampleWorldGroundHeight(x: number, z: number, curY?: number): number {
  const th = sampleTerrainHeight(x, z);
  const baseY = sampleWaterwayBridgeDeck(x, z, th, curY);
  const stairY = sampleWildRockGroundHeight(x, z, sampleAlpineStructureHeight(x, z, baseY, curY), curY);
  if (Math.abs(x - 185) > 32 || Math.abs(z + 185) > 25) return stairY;

  if (x >= 181.5 && x <= 188.5 && z <= -163 && z >= -175) {
    const t = (-163 - z) / 12.0;
    return Math.max(th, 0.04 + t * 4.0);
  }
  if (x >= 175 && x <= 195 && z >= -195 && z <= -175 && (curY === undefined || curY >= 3.2)) {
    return Math.max(th, 4.04);
  }
  if (x >= 200.7 && x <= 215.3 && z >= -196.3 && z <= -173.7 && curY !== undefined && curY >= 4.6) {
    return Math.max(th, 5.52);
  }
  return th;
}