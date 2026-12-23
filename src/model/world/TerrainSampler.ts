import { smoothstep } from '../../core/MathUtils.ts';
import { ALPINE_MARSH, sampleAlpineMountain } from './AlpineMountainData.ts';
import { isUnderWaterwayBridge, sampleWaterwayTerrain } from './WaterwayLayout.ts';
import { fbm2D } from './Noise2D.ts';
import { WORLD_CONFIG, type SurfaceType } from './WorldConfig.ts';
import { ROAD_SEGMENTS, SURFACE_ZONES, type SurfaceZone } from './data/SurfaceZones.ts';
import {
  applyCreatorTerrainOverrides,
  getActivePlanetPreset,
  isBlankPlanetActive,
  sampleActivePlanetBaseOnly,
  type TerrainOverrideResult
} from '../creator/CreatorWorldState.ts';

const ROAD_BOUNDS = ROAD_SEGMENTS.map((r) => {
  const pad = r.width * 0.5 + 16;
  return {
    minX: Math.min(r.x1, r.x2) - pad, maxX: Math.max(r.x1, r.x2) + pad,
    minZ: Math.min(r.z1, r.z2) - pad, maxZ: Math.max(r.z1, r.z2) + pad
  };
});

const ZONE_BOUNDS = SURFACE_ZONES.map((z) => {
  const isOasis = z.id === 'wild_oasis_lake';
  const heightSpan = isOasis ? 16 : z.surface === 'sand' ? 24 : 16;
  const feather = isOasis ? 12 : z.surface === 'sand' ? 22 : z.surface === 'mud' ? 12 : 1.6;
  const span = Math.max(heightSpan, feather);
  const hw = (z.shape === 'circle' ? (z.radius ?? 20) : (z.width ?? 20) * 0.5) + span;
  const hd = (z.shape === 'circle' ? (z.radius ?? 20) : (z.depth ?? 20) * 0.5) + span;
  return { heightSpan, feather, minX: z.x - hw, maxX: z.x + hw, minZ: z.z - hd, maxZ: z.z + hd };
});

export interface TerrainSample {
  readonly height: number;
  readonly surface: SurfaceType;
  readonly zoneId: string | null;
}

export interface TerrainWeights {
  readonly height: number;
  readonly grass: number;
  readonly sand: number;
  readonly mud: number;
  readonly cobble: number;
  readonly surface: SurfaceType;
  readonly zoneId: string | null;
}

export function distanceToSegment2D(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = px - x1;
  const wz = pz - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 0.0001) return Math.hypot(wx, wz);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  return Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
}

function zoneDistance(x: number, z: number, zone: SurfaceZone): number {
  if (zone.shape === 'circle') {
    return Math.hypot(x - zone.x, z - zone.z) - (zone.radius ?? 20);
  }
  const halfW = (zone.width ?? 20) * 0.5;
  const halfD = (zone.depth ?? 20) * 0.5;
  return Math.hypot(
    Math.max(0, Math.abs(x - zone.x) - halfW),
    Math.max(0, Math.abs(z - zone.z) - halfD)
  );
}


function sampleOasisBasinHeight(x: number, z: number, r: number, flatY: number, baseH: number): number {
  if (r >= 58) return baseH;
  if (r >= 49.5) return -0.35 + (baseH + 0.35) * smoothstep(49.5, 58, r);
  if (r >= 37) return -1.45 + 1.1 * smoothstep(37, 49.5, r);
  if (r >= 16) return flatY + (-1.45 - flatY) * smoothstep(16, 37, r);
  return flatY + Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.24 * smoothstep(16, 10, r);
}

function closestPointOnSegment2D(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): [number, number, number] {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 0.0001) return [x1, z1, Math.hypot(px - x1, pz - z1)];
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / lenSq));
  const cx = x1 + vx * t;
  const cz = z1 + vz * t;
  return [cx, cz, Math.hypot(px - cx, pz - cz)];
}

function sampleUrbanMask(x: number, z: number): number {
  const boxDist = Math.hypot(Math.max(0, Math.abs(x) - 268), Math.max(0, Math.abs(z) - 268));
  return smoothstep(0, 210, boxDist);
}

function sampleMacroHeight(x: number, z: number): number {
  const urbanMask = sampleUrbanMask(x, z);
  if (urbanMask <= 0.0001) return 0;
  const dist = Math.hypot(x, z);
  const rolling = (fbm2D(x * 0.0022, z * 0.0022, WORLD_CONFIG.seed, 4) - 0.44) * 26;
  const ridgeRaw = 1 - Math.abs(fbm2D(x * 0.0017, z * 0.0017, WORLD_CONFIG.seed + 131, 4) * 2 - 1);
  const mountainMask = smoothstep(440, 960, dist);
  const ridges = Math.pow(ridgeRaw, 2.15) * 44 * mountainMask;
  return (rolling + ridges) * urbanMask;
}

const CREATOR_SCRATCH: TerrainOverrideResult = {
  height: 0,
  wGrass: 1,
  wSand: 0,
  wMud: 0,
  wCobble: 0,
  wConcrete: 0,
  surface: 'grass',
  zoneId: null
};

function evalTerrainCore(x: number, z: number, includeWeights: boolean): TerrainWeights {
  if (isBlankPlanetActive() && getActivePlanetPreset() !== 'earth_terrain') {
    CREATOR_SCRATCH.height = 0;
    CREATOR_SCRATCH.wGrass = 1;
    CREATOR_SCRATCH.wSand = 0;
    CREATOR_SCRATCH.wMud = 0;
    CREATOR_SCRATCH.wCobble = 0;
    CREATOR_SCRATCH.wConcrete = 0;
    CREATOR_SCRATCH.surface = 'grass';
    CREATOR_SCRATCH.zoneId = null;
    applyCreatorTerrainOverrides(x, z, includeWeights, CREATOR_SCRATCH);
    return {
      height: CREATOR_SCRATCH.height,
      grass: CREATOR_SCRATCH.wGrass,
      sand: CREATOR_SCRATCH.wSand,
      mud: CREATOR_SCRATCH.wMud,
      cobble: CREATOR_SCRATCH.wCobble,
      surface: CREATOR_SCRATCH.surface,
      zoneId: CREATOR_SCRATCH.zoneId
    };
  }
  const distFromCenter = Math.hypot(x, z);
  const urbanMask = sampleUrbanMask(x, z);
  const detailNoise = urbanMask > 0.0001
    ? (fbm2D(x * 0.013, z * 0.013, WORLD_CONFIG.seed + 51, 2) - 0.5) * 2.4 * urbanMask
    : 0;

  let height = sampleMacroHeight(x, z) + detailNoise;
  const alpine = sampleAlpineMountain(x, z, height);
  if (alpine.hasOverride) height = alpine.height;
  const ww = sampleWaterwayTerrain(x, z, height);
  if (ww.hasOverride) height = ww.height;
  const peakRock = Math.max(smoothstep(18, 32, height) * 0.72, alpine.rockMask, alpine.snowMask * 0.92);
  const isAlpineHigh = height > 20;
  const lakeFade = isAlpineHigh ? 0 : 1 - smoothstep(ALPINE_MARSH.waterY + 0.35, ALPINE_MARSH.waterY + 1.5, height);
  const lakeFactor = alpine.marshMask * lakeFade;
  // Reuse unused sand slot below 20m for the alpine lake beach/bed; above 20m it stores ski snow
  let wSand = isAlpineHigh ? alpine.skiMask : Math.min(0.92, Math.max(lakeFactor * 1.25, ww.waterMask * 0.78));
  let wMud = isAlpineHigh ? 0 : Math.min(1 - wSand, Math.max(Math.max(0, lakeFactor - 0.65) * 0.75, ww.waterMask * 0.36));
  let wCobble = isAlpineHigh ? alpine.roadMask : 0;
  const alpineExtra = Math.min(1, wSand + wMud + wCobble);
  let wGrass = Math.max(0, (1 - peakRock) * (1 - alpineExtra));
  let wConcrete = Math.max(0, peakRock * (1 - alpineExtra));
  let surface: SurfaceType =
    alpine.roadMask > 0.45 ? 'asphalt'
      : alpine.skiMask > 0.4 ? 'mud'
        : !isAlpineHigh && wSand > 0.42 ? 'sand'
          : wMud > 0.35 ? 'mud'
            : peakRock > 0.5 ? 'concrete' : 'grass';
  let zoneId: string | null = null;

  for (let zi = 0; zi < SURFACE_ZONES.length; zi++) {
    const zb = ZONE_BOUNDS[zi];
    if (x < zb.minX || x > zb.maxX || z < zb.minZ || z > zb.maxZ) continue;
    const zone = SURFACE_ZONES[zi];
    const signedDist = zoneDistance(x, z, zone);
    if (zone.id === 'wild_oasis_lake') {
      const r = signedDist + (zone.radius ?? 42);
      if (r < 58) {
        height = sampleOasisBasinHeight(x, z, r, zone.flattenY, height);
        if (r <= 50.5) { surface = zone.surface; zoneId = zone.id; }
      }
    } else if (signedDist <= 0) {
      height = zone.flattenY;
      surface = zone.surface;
      zoneId = zone.id;
    } else if (signedDist < zb.heightSpan) {
      height = zone.flattenY + (height - zone.flattenY) * smoothstep(0, zb.heightSpan, signedDist);
    }

    if (includeWeights) {
      const zoneBlend = 1 - smoothstep(-0.5, zb.feather, signedDist);
      if (zoneBlend > 0.001) {
        const keep = 1 - zoneBlend;
        wGrass *= keep; wSand *= keep; wMud *= keep; wCobble *= keep; wConcrete *= keep;
        if (zone.surface === 'sand') wSand += zoneBlend;
        else if (zone.surface === 'mud') wMud += zoneBlend;
        else if (zone.surface === 'cobble') wCobble += zoneBlend;
        else if (zone.surface === 'concrete') wConcrete += zoneBlend;
        else wGrass += zoneBlend;
      }
    }
  }

  let minSignedRoad = Math.abs(distFromCenter - 31.3) - 6.2;
  let roadId: string | null = distFromCenter > 25 && distFromCenter <= 37.5 ? 'central_ring' : null;
  let roadCenterX = 0;
  let roadCenterZ = 0;
  if (Math.abs(x) < 665 && Math.abs(z) < 665) {
    for (let ri = 0; ri < ROAD_SEGMENTS.length; ri++) {
      const rb = ROAD_BOUNDS[ri];
      if (x < rb.minX || x > rb.maxX || z < rb.minZ || z > rb.maxZ) continue;
      const road = ROAD_SEGMENTS[ri];
      const [cx, cz, dist] = closestPointOnSegment2D(x, z, road.x1, road.z1, road.x2, road.z2);
      const sd = dist - road.width * 0.5;
      if (sd < minSignedRoad) {
        minSignedRoad = sd;
        roadId = road.id;
        roadCenterX = cx;
        roadCenterZ = cz;
      }
    }
  }

  const skipRoadForChannel = isBlankPlanetActive() || ww.isChannel || isUnderWaterwayBridge(x, z);
  if (distFromCenter > 25 && !skipRoadForChannel) {
    if (minSignedRoad < 16) {
      const roadElev = roadId && roadId !== 'central_ring' ? sampleMacroHeight(roadCenterX, roadCenterZ) : 0;
      if (minSignedRoad <= 0) {
        height = roadElev;
        surface = 'asphalt';
        zoneId = zoneId ?? roadId;
      } else if (minSignedRoad <= 2.4) {
        height = roadElev + smoothstep(0, 0.55, minSignedRoad) * 0.08;
        surface = 'concrete';
      } else if (!ww.hasOverride) {
        const blend = smoothstep(2.4, 16, minSignedRoad);
        height = roadElev + 0.08 + (height - (roadElev + 0.08)) * blend;
      }
    }
  } else if (distFromCenter > 24.2) {
    height = smoothstep(25.1, 24.2, distFromCenter) * 0.08;
  }

  CREATOR_SCRATCH.height = height;
  CREATOR_SCRATCH.wGrass = wGrass;
  CREATOR_SCRATCH.wSand = wSand;
  CREATOR_SCRATCH.wMud = wMud;
  CREATOR_SCRATCH.wCobble = wCobble;
  CREATOR_SCRATCH.wConcrete = wConcrete;
  CREATOR_SCRATCH.surface = surface;
  CREATOR_SCRATCH.zoneId = zoneId;
  applyCreatorTerrainOverrides(x, z, includeWeights, CREATOR_SCRATCH);
  return {
    height: CREATOR_SCRATCH.height,
    grass: CREATOR_SCRATCH.wGrass,
    sand: CREATOR_SCRATCH.wSand,
    mud: CREATOR_SCRATCH.wMud,
    cobble: CREATOR_SCRATCH.wCobble,
    surface: CREATOR_SCRATCH.surface,
    zoneId: CREATOR_SCRATCH.zoneId
  };
}

export function sampleTerrainWeights(x: number, z: number): TerrainWeights {
  return evalTerrainCore(x, z, true);
}

export function sampleTerrainHeight(x: number, z: number): number {
  return evalTerrainCore(x, z, false).height;
}

export function sampleBaseTerrainHeight(x: number, z: number): number {
  if (isBlankPlanetActive() && getActivePlanetPreset() !== 'earth_terrain') return sampleActivePlanetBaseOnly(x, z);
  const distFromCenter = Math.hypot(x, z);
  const urbanMask = sampleUrbanMask(x, z);
  const detailNoise = urbanMask > 0.0001
    ? (fbm2D(x * 0.013, z * 0.013, WORLD_CONFIG.seed + 51, 2) - 0.5) * 2.4 * urbanMask
    : 0;
  let height = sampleMacroHeight(x, z) + detailNoise;
  const alpine = sampleAlpineMountain(x, z, height);
  if (alpine.hasOverride) height = alpine.height;
  const ww = sampleWaterwayTerrain(x, z, height);
  if (ww.hasOverride) height = ww.height;
  for (let zi = 0; zi < SURFACE_ZONES.length; zi++) {
    const zb = ZONE_BOUNDS[zi];
    if (x < zb.minX || x > zb.maxX || z < zb.minZ || z > zb.maxZ) continue;
    const zone = SURFACE_ZONES[zi];
    const signedDist = zoneDistance(x, z, zone);
    if (zone.id === 'wild_oasis_lake') {
      const r = signedDist + (zone.radius ?? 42);
      if (r < 58) height = sampleOasisBasinHeight(x, z, r, zone.flattenY, height);
    } else if (signedDist <= 0) {
      height = zone.flattenY;
    } else if (signedDist < zb.heightSpan) {
      height = zone.flattenY + (height - zone.flattenY) * smoothstep(0, zb.heightSpan, signedDist);
    }
  }
  if (distFromCenter <= 25 && distFromCenter > 24.2) {
    height = smoothstep(25.1, 24.2, distFromCenter) * 0.08;
  }
  return height;
}

export function sampleTerrain(x: number, z: number): TerrainSample {
  const s = evalTerrainCore(x, z, false);
  return { height: s.height, surface: s.surface, zoneId: s.zoneId };
}

export function getZoneDisplayName(zoneId: string | null, lang: 'fa' | 'en'): string {
  if (!zoneId) return lang === 'fa' ? 'منطقه آزاد' : 'Open Wilds';
  const zone = SURFACE_ZONES.find((z) => z.id === zoneId);
  if (zone) return lang === 'fa' ? zone.labelFa : zone.labelEn;
  return lang === 'fa' ? 'بزرگراه شهری' : 'City Boulevard';
}