import type { SerializedFoliageGrid } from './CreatorFoliageGrid.ts';
import type { SerializedPlanetGrid } from './CreatorTerrainGrid.ts';
import type { SerializedWaterGrid, WaterStyleConfig } from './CreatorWaterGrid.ts';
import { activeFoliage, activeGrid, activeWater } from './CreatorWorldState.ts';
import type { PlanetSpawnsData } from './CreatorTagsAndSpawns.ts';
import { encodeFoliagePacked, encodeTerrainPacked, encodeWaterPacked } from './GridCodec.ts';
import { createDefaultWorldOverrides, type PlanetDef, type PlanetSpacePlacement, type Vec3Op, type WorldTagEntry } from './WorldOverrideOps.ts';

export const STORAGE_KEY_V3 = 'silentworld_creator_grid_v3';
export const STORAGE_KEY_V2 = 'silentworld_creator_grid_v2';

export interface PackedPlanetData {
  terrain?: string;
  water?: string;
  waterStyle?: WaterStyleConfig;
  foliage?: string;
  tags?: WorldTagEntry[];
  spawns?: PlanetSpawnsData;
  appliedAiHashes?: string[];
}

export interface StoredCreatorBundle {
  schemaVersion: 3;
  activePlanetId: string;
  defaultStudioPlanetId?: string;
  planets: PlanetDef[];
  packedByPlanet: Record<string, PackedPlanetData>;
  spawnByPlanet: Record<string, Vec3Op>;
}

export interface LegacyBundleV2 {
  schemaVersion?: number;
  activePlanetId?: string;
  planets?: PlanetDef[];
  gridsByPlanet?: Record<string, SerializedPlanetGrid>;
  waterByPlanet?: Record<string, SerializedWaterGrid>;
  foliageByPlanet?: Record<string, SerializedFoliageGrid>;
  spawnByPlanet?: Record<string, Vec3Op>;
}

const DEFAULT_PLANETS = createDefaultWorldOverrides(false).planets;

export function ensurePlanetSpaces(planets: PlanetDef[]): void {
  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    if (!p.surfacePreset) p.surfacePreset = 'rolling';
    if (!p.space) {
      if (p.id === 'earth') p.space = { x: 0, y: 1400, z: 0, globeRadius: 155 };
      else {
        const ang = i * 1.45 - 0.35;
        const dist = 960 + (i - 1) * 560;
        p.space = { x: Math.round(Math.cos(ang) * dist), y: 1400, z: Math.round(Math.sin(ang) * dist), globeRadius: 120 };
      }
    }
  }
}

export function migrateLegacyV2(v2: LegacyBundleV2, studioMode: boolean): StoredCreatorBundle | null {
  if (!Array.isArray(v2.planets) || v2.planets.length === 0) return null;
  ensurePlanetSpaces(v2.planets);
  const packedByPlanet: Record<string, PackedPlanetData> = {};
  for (const p of v2.planets) {
    activeGrid.deserialize(v2.gridsByPlanet?.[p.id]);
    activeWater.deserialize(v2.waterByPlanet?.[p.id]);
    activeFoliage.deserialize(v2.foliageByPlanet?.[p.id]);
    const tm = activeGrid.getBlockMaps();
    const wm = activeWater.getBlockMaps();
    packedByPlanet[p.id] = {
      terrain: encodeTerrainPacked(tm.heightBlocks, tm.biomeBlocks) || undefined,
      water: encodeWaterPacked(wm.levelBlocks, wm.flowXBlocks, wm.flowZBlocks) || undefined,
      waterStyle: activeWater.hasAnyWater() ? { ...activeWater.style } : undefined,
      foliage: encodeFoliagePacked(activeFoliage.getAllCells()) || undefined
    };
  }
  const activeId = studioMode
    ? v2.activePlanetId && v2.planets.some((p) => p.id === v2.activePlanetId) ? v2.activePlanetId : 'planet_blank_1'
    : 'earth';
  return {
    schemaVersion: 3, activePlanetId: activeId, defaultStudioPlanetId: 'planet_blank_1',
    planets: v2.planets, packedByPlanet,
    spawnByPlanet: v2.spawnByPlanet ?? { earth: { x: 0, y: 0, z: 22 }, planet_blank_1: { x: 0, y: 0, z: 0 } }
  };
}

export function cloneDefaultBundle(studioMode: boolean): StoredCreatorBundle {
  const planets = DEFAULT_PLANETS.map((p) => ({ ...p, space: p.space ? { ...p.space } : undefined }));
  ensurePlanetSpaces(planets);
  return {
    schemaVersion: 3, activePlanetId: studioMode ? 'planet_blank_1' : 'earth',
    defaultStudioPlanetId: 'planet_blank_1', planets, packedByPlanet: {},
    spawnByPlanet: { earth: { x: 0, y: 0, z: 22 }, planet_blank_1: { x: 0, y: 0, z: 0 } }
  };
}

export function loadBundle(studioMode: boolean): StoredCreatorBundle {
  const fallback = cloneDefaultBundle(studioMode);
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw3 = localStorage.getItem(STORAGE_KEY_V3);
    if (raw3) {
      const p3 = JSON.parse(raw3) as Partial<StoredCreatorBundle>;
      if (p3.schemaVersion === 3 && Array.isArray(p3.planets) && p3.planets.length > 0) {
        ensurePlanetSpaces(p3.planets);
        const defId = p3.defaultStudioPlanetId && p3.planets.some((p) => p.id === p3.defaultStudioPlanetId) ? p3.defaultStudioPlanetId : 'planet_blank_1';
        const activeId = studioMode
          ? (p3.defaultStudioPlanetId && p3.planets.some((p) => p.id === p3.defaultStudioPlanetId) ? p3.defaultStudioPlanetId : p3.activePlanetId && p3.planets.some((p) => p.id === p3.activePlanetId) ? p3.activePlanetId : defId)
          : 'earth';
        return {
          schemaVersion: 3, activePlanetId: activeId, defaultStudioPlanetId: defId,
          planets: p3.planets, packedByPlanet: p3.packedByPlanet ?? {},
          spawnByPlanet: p3.spawnByPlanet ?? fallback.spawnByPlanet
        };
      }
    }
    const raw2 = localStorage.getItem(STORAGE_KEY_V2);
    if (raw2) return migrateLegacyV2(JSON.parse(raw2) as LegacyBundleV2, studioMode) ?? fallback;
    return fallback;
  } catch {
    return fallback;
  }
}

export function computeFreeOrbitSlot(planets: readonly PlanetDef[], distanceM: number, globeRadius: number): PlanetSpacePlacement {
  const idx = planets.length;
  for (let k = 0; k < 24; k++) {
    const ang = (idx + k * 0.7) * 1.38 - 0.4;
    const candX = Math.round(Math.cos(ang) * distanceM);
    const candZ = Math.round(Math.sin(ang) * distanceM);
    const clear = planets.every((p) => !p.space || Math.hypot(p.space.x - candX, p.space.z - candZ) > (p.space.globeRadius + globeRadius) * 2.1 + 140);
    if (clear) return { x: candX, y: 1400, z: candZ, globeRadius };
  }
  const fa = idx * 1.45;
  return { x: Math.round(Math.cos(fa) * distanceM), y: 1400, z: Math.round(Math.sin(fa) * distanceM), globeRadius };
}
