import { ALPINE_MARSH, ALPINE_PEAK } from './AlpineBaseField.ts';
import { CITY_MARSH_LAGOON } from './WaterwayLayout.ts';
import { sampleTerrainHeight } from './TerrainSampler.ts';
import { SURFACE_ZONES } from './data/SurfaceZones.ts';

export interface WorldWaypoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly labelFa: string;
  readonly labelEn: string;
}

export interface WorldMapPoi extends WorldWaypoint {
  readonly category: 'landmark' | 'nature' | 'zone';
  readonly color: string;
}

const ZONE_POI_COLORS: Record<string, { category: WorldMapPoi['category']; color: string }> = {
  central_plaza: { category: 'landmark', color: '#38bdf8' },
  wardrobe_boutique: { category: 'landmark', color: '#ec4899' },
  ranch_stable: { category: 'landmark', color: '#f59e0b' },
  city_zoo: { category: 'landmark', color: '#22c55e' },
  military_airbase: { category: 'landmark', color: '#94a3b8' },
  wild_oasis_lake: { category: 'nature', color: '#06b6d4' },
  east_dunes: { category: 'zone', color: '#eab308' },
  west_mud_flats: { category: 'zone', color: '#ca8a04' },
  amusement_park: { category: 'landmark', color: '#f43f5e' }
};

let cachedPois: readonly WorldMapPoi[] | null = null;

export function getWorldMapPois(blankPlanet = false, spawnX = 0, spawnZ = 0): readonly WorldMapPoi[] {
  if (blankPlanet) {
    return [{
      id: 'planet_spawn',
      x: spawnX,
      y: sampleTerrainHeight(spawnX, spawnZ),
      z: spawnZ,
      labelFa: 'نقطه شروع سیاره (Spawn)',
      labelEn: 'Planet Spawn Point',
      category: 'landmark',
      color: '#10b981'
    }];
  }
  if (cachedPois) return cachedPois;
  const list: WorldMapPoi[] = [];
  for (const z of SURFACE_ZONES) {
    const meta = ZONE_POI_COLORS[z.id];
    if (!meta) continue;
    list.push({
      id: z.id,
      x: z.x,
      y: sampleTerrainHeight(z.x, z.z),
      z: z.z,
      labelFa: z.labelFa,
      labelEn: z.labelEn,
      category: meta.category,
      color: meta.color
    });
  }
  list.push(
    {
      id: 'alpine_peak',
      x: ALPINE_PEAK.x,
      y: sampleTerrainHeight(ALPINE_PEAK.x, ALPINE_PEAK.z),
      z: ALPINE_PEAK.z,
      labelFa: 'قله کوهستان سایلنت (۷۶۵m)',
      labelEn: 'Mount Silent Peak (765m)',
      category: 'nature',
      color: '#e2e8f0'
    },
    {
      id: 'alpine_marsh',
      x: ALPINE_MARSH.x,
      y: ALPINE_MARSH.waterY,
      z: ALPINE_MARSH.z,
      labelFa: 'آبشار و مرداب کوهستانی',
      labelEn: 'Alpine Waterfalls & Marsh',
      category: 'nature',
      color: '#2dd4bf'
    },
    {
      id: 'city_marsh_lagoon',
      x: -36,
      y: CITY_MARSH_LAGOON.waterY + 0.45,
      z: -42,
      labelFa: 'دریاچه و آبراه شهری (کنار میدان)',
      labelEn: 'Plaza Waterfront Lake',
      category: 'nature',
      color: '#0ea5e9'
    }
  );
  cachedPois = list;
  return cachedPois;
}

export function createCustomWaypoint(x: number, z: number): WorldWaypoint {
  const rx = Math.round(x * 10) / 10;
  const rz = Math.round(z * 10) / 10;
  const ry = Math.round(sampleTerrainHeight(rx, rz) * 10) / 10;
  return {
    id: `pin_${rx}_${rz}`,
    x: rx,
    y: ry,
    z: rz,
    labelFa: `نقطه انتخابی (${rx}, ${rz})`,
    labelEn: `Pin (${rx}, ${rz})`
  };
}