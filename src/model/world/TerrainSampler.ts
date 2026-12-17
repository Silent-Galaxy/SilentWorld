import { smoothstep } from '../../core/MathUtils.ts';
import { fbm2D } from './Noise2D.ts';
import { WORLD_CONFIG, type SurfaceType } from './WorldConfig.ts';
import { ROAD_SEGMENTS, SURFACE_ZONES, type SurfaceZone } from './data/SurfaceZones.ts';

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

export function distanceToSegment2D(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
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


function closestPointOnSegment2D(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): [number, number, number] {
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

function evalTerrainCore(x: number, z: number, includeWeights: boolean): TerrainWeights {
  const distFromCenter = Math.hypot(x, z);
  const urbanMask = sampleUrbanMask(x, z);
  const detailNoise = urbanMask > 0.0001
    ? (fbm2D(x * 0.013, z * 0.013, WORLD_CONFIG.seed + 51, 2) - 0.5) * 2.4 * urbanMask
    : 0;

  let height = sampleMacroHeight(x, z) + detailNoise;
  const peakRock = smoothstep(18, 32, height) * 0.72;
  let wGrass = 1 - peakRock;
  let wSand = 0;
  let wMud = 0;
  let wCobble = 0;
  let wConcrete = peakRock;
  let surface: SurfaceType = peakRock > 0.5 ? 'concrete' : 'grass';
  let zoneId: string | null = null;

  for (const zone of SURFACE_ZONES) {
    const heightSpan = zone.surface === 'sand' ? 24 : 16;
    const feather = zone.surface === 'sand' ? 22 : zone.surface === 'mud' ? 12 : 1.6;
    const maxReach = (zone.shape === 'circle' ? (zone.radius ?? 20) : Math.max(zone.width ?? 20, zone.depth ?? 20) * 0.5) + Math.max(heightSpan, feather);
    if (Math.abs(x - zone.x) > maxReach || Math.abs(z - zone.z) > maxReach) continue;

    const signedDist = zoneDistance(x, z, zone);
    if (signedDist <= 0) {
      height = zone.flattenY;
      surface = zone.surface;
      zoneId = zone.id;
    } else if (signedDist < heightSpan) {
      height = zone.flattenY + (height - zone.flattenY) * smoothstep(0, heightSpan, signedDist);
    }

    if (includeWeights) {
      const zoneBlend = 1 - smoothstep(-0.5, feather, signedDist);
      if (zoneBlend > 0.001) {
        const keep = 1 - zoneBlend;
        wGrass *= keep;
        wSand *= keep;
        wMud *= keep;
        wCobble *= keep;
        wConcrete *= keep;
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
    for (const road of ROAD_SEGMENTS) {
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

  if (distFromCenter > 25) {
    if (minSignedRoad < 16) {
      const roadElev = roadId && roadId !== 'central_ring' ? sampleMacroHeight(roadCenterX, roadCenterZ) : 0;
      if (minSignedRoad <= 0) {
        height = roadElev;
        surface = 'asphalt';
        zoneId = zoneId ?? roadId;
      } else if (minSignedRoad <= 2.4) {
        height = roadElev + smoothstep(0, 0.55, minSignedRoad) * 0.08;
        surface = 'concrete';
      } else {
        const blend = smoothstep(2.4, 16, minSignedRoad);
        height = roadElev + 0.08 + (height - (roadElev + 0.08)) * blend;
      }
    }
  } else if (distFromCenter > 24.2) {
    height = smoothstep(25.1, 24.2, distFromCenter) * 0.08;
  }

  return { height, grass: wGrass, sand: wSand, mud: wMud, cobble: wCobble, surface, zoneId };
}

export function sampleTerrainWeights(x: number, z: number): TerrainWeights {
  return evalTerrainCore(x, z, true);
}

export function sampleTerrainHeight(x: number, z: number): number {
  return evalTerrainCore(x, z, false).height;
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