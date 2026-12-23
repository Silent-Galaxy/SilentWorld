import { ALPINE_MARSH, isNearAlpineMountain, sampleAlpineMarshLobeRadius } from './AlpineBaseField.ts';
import { ALPINE_STREAM_PATH } from './AlpinePathsData.ts';
import { sampleTerrainHeight } from './TerrainSampler.ts';
import { zooGroundHeight, zooWaterHeight } from './data/ZooAquariumLayout.ts';
import { CITY_MARSH_LAGOON, sampleCityLagoonSignedDist, sampleWaterwayStream } from './WaterwayLayout.ts';
import { isBlankPlanetActive, sampleCreatorWaterAt } from '../creator/CreatorWorldState.ts';

export type WaterKind = 'none' | 'lake' | 'marsh' | 'aquarium' | 'stream';

export interface WaterSample {
  readonly kind: WaterKind;
  readonly surfaceY: number;
  readonly bedY: number;
  readonly depth: number;
  readonly flowX: number;
  readonly flowZ: number;
}

const NO_WATER: WaterSample = { kind: 'none', surfaceY: 0, bedY: 0, depth: 0, flowX: 0, flowZ: 0 };
const OASIS_CX = -340;
const OASIS_CZ = -110;
const OASIS_WATER_Y = -0.35;

export function sampleWaterAt(x: number, z: number, knownGroundY?: number): WaterSample {
  const creatorBed = knownGroundY ?? sampleTerrainHeight(x, z);
  const creatorW = sampleCreatorWaterAt(x, z, creatorBed);
  if (creatorW) return creatorW;
  if (isBlankPlanetActive()) return NO_WATER;

  if (x >= -67 && x <= -47 && z >= 39 && z <= 59) {
    const zw = zooWaterHeight(x, z);
    if (zw !== null) {
      const bedY = knownGroundY ?? zooGroundHeight(x, z);
      const depth = Math.max(0, zw - bedY);
      if (depth > 0.01) return { kind: 'aquarium', surfaceY: zw, bedY, depth, flowX: 0, flowZ: 0 };
    }
  }

  if (x >= -118 && x <= -14 && z >= -120 && z <= -22 && Math.hypot(x, z) > 41.5 && sampleCityLagoonSignedDist(x, z) <= 1.2) {
    const bedY = knownGroundY ?? sampleTerrainHeight(x, z);
    if (bedY < CITY_MARSH_LAGOON.waterY + 0.02) {
      return { kind: 'lake', surfaceY: CITY_MARSH_LAGOON.waterY, bedY, depth: Math.max(0.01, CITY_MARSH_LAGOON.waterY - bedY), flowX: 0, flowZ: 0 };
    }
  }

  const ww = sampleWaterwayStream(x, z);
  if (ww.dist <= ww.halfW * 1.1) {
    const bedY = knownGroundY ?? sampleTerrainHeight(x, z);
    if (bedY < ww.waterY + 0.04) {
      const spd = 1.2 + ww.cascade * 2.2;
      return { kind: 'stream', surfaceY: ww.waterY, bedY, depth: Math.max(0.01, ww.waterY - bedY), flowX: ww.dirX * spd, flowZ: ww.dirZ * spd };
    }
  }

  const odx = x - OASIS_CX;
  const odz = z - OASIS_CZ;
  if (odx * odx + odz * odz <= 52 * 52) {
    const bedY = knownGroundY ?? sampleTerrainHeight(x, z);
    if (bedY < OASIS_WATER_Y + 0.02) {
      return { kind: 'lake', surfaceY: OASIS_WATER_Y, bedY, depth: Math.max(0.01, OASIS_WATER_Y - bedY), flowX: 0, flowZ: 0 };
    }
  }

  if (!isNearAlpineMountain(x, z)) return NO_WATER;

  const mdx = x - ALPINE_MARSH.x;
  const mdz = z - ALPINE_MARSH.z;
  const mDist = Math.hypot(mdx, mdz);
  if (mDist <= ALPINE_MARSH.radius + 10) {
    const lobeR = sampleAlpineMarshLobeRadius(Math.atan2(mdz, mdx)) * 1.06;
    if (mDist <= lobeR) {
      const bedY = knownGroundY ?? sampleTerrainHeight(x, z);
      if (bedY < ALPINE_MARSH.waterY + 0.02) {
        return { kind: 'marsh', surfaceY: ALPINE_MARSH.waterY, bedY, depth: Math.max(0.01, ALPINE_MARSH.waterY - bedY), flowX: 0, flowZ: 0 };
      }
    }
  }

  if (x >= -250 && x <= -135 && z >= -935 && z <= -655) {
    let bestD = 9999;
    let bestHalfW = 4;
    let bestCascade = 0;
    let dirX = 0;
    let dirZ = 1;
    for (let i = 0; i < ALPINE_STREAM_PATH.length - 1; i++) {
      const a = ALPINE_STREAM_PATH[i];
      const b = ALPINE_STREAM_PATH[i + 1];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const lenSq = vx * vx + vz * vz;
      if (lenSq <= 0.001) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
      const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
      if (d < bestD) {
        bestD = d;
        bestHalfW = (a.width + (b.width - a.width) * t) * 0.5;
        bestCascade = a.cascade + (b.cascade - a.cascade) * t;
        const len = Math.sqrt(lenSq);
        dirX = vx / len;
        dirZ = vz / len;
      }
    }
    if (bestD <= bestHalfW * 1.48) {
      const bedY = knownGroundY ?? sampleTerrainHeight(x, z);
      const depth = bestCascade > 0.55 ? 0.85 : 1.05;
      const surfaceY = Math.max(ALPINE_MARSH.waterY, bedY + depth);
      const spd = 1.6 + bestCascade * 2.8;
      return { kind: 'stream', surfaceY, bedY, depth, flowX: dirX * spd, flowZ: dirZ * spd };
    }
  }

  return NO_WATER;
}