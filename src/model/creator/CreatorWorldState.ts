import { CreatorFoliageGrid, type PaintedTreeCell } from './CreatorFoliageGrid.ts';
import { CreatorTerrainGrid } from './CreatorTerrainGrid.ts';
import { CreatorWaterGrid, type CreatorWaterSample, type WaterStyleConfig } from './CreatorWaterGrid.ts';
import { samplePlanetBaseHeightOnly, samplePlanetBaseTerrain } from './PlanetTerrainBase.ts';
import type { CreatorSurfaceKind, PlanetDef, PlanetSurfacePreset } from './WorldOverrideOps.ts';

export interface TerrainOverrideResult {
  height: number;
  wGrass: number;
  wSand: number;
  wMud: number;
  wCobble: number;
  wConcrete: number;
  surface: CreatorSurfaceKind;
  zoneId: string | null;
}

export const activeGrid = new CreatorTerrainGrid();
export const activeWater = new CreatorWaterGrid();
export const activeFoliage = new CreatorFoliageGrid();

let activeBlankBase = false;
let activePlanetId = 'earth';
let activeSeed = 42077;
let activePreset: PlanetSurfacePreset = 'rolling';
let waterRev = 1;

export function syncActivePlanetState(planet: PlanetDef): void {
  activePlanetId = planet.id;
  activeBlankBase = planet.blankBase;
  activeSeed = planet.seed;
  activePreset = planet.surfacePreset ?? 'rolling';
  waterRev++;
}

export function bumpCreatorWaterRev(): void {
  waterRev++;
}

export function getActiveCreatorWaterRev(): number {
  return waterRev;
}

export function getActivePlanetId(): string {
  return activePlanetId;
}

export function isBlankPlanetActive(): boolean {
  return activeBlankBase;
}

export function getActivePlanetPreset(): PlanetSurfacePreset {
  return activePreset;
}

export function getActiveWaterStyle(): WaterStyleConfig {
  return activeWater.style;
}

export function sampleActivePlanetBaseOnly(x: number, z: number): number {
  if (!activeBlankBase) return 0;
  return samplePlanetBaseHeightOnly(x, z, activeSeed, activePreset);
}

export function applyCreatorTerrainOverrides(
  x: number,
  z: number,
  includeWeights: boolean,
  out: TerrainOverrideResult
): void {
  if (activeBlankBase && activePreset !== 'earth_terrain') {
    samplePlanetBaseTerrain(x, z, activeSeed, activePreset, includeWeights, out);
  }
  const dh = activeGrid.sampleBilinearHeightDelta(x, z);
  if (dh !== 0) out.height += dh;
  const hasPaintedBiome = activeGrid.sampleBiomeBlend(x, z, includeWeights, out);

  if (activeBlankBase && !hasPaintedBiome && out.height > 14 && out.surface === 'grass') {
    const rockMask = Math.min(0.9, (out.height - 14) / 22);
    if (rockMask > 0.45) out.surface = 'concrete';
    if (includeWeights) {
      out.wGrass *= 1 - rockMask;
      out.wConcrete += rockMask;
    }
  }
}

export function sampleCreatorWaterAt(x: number, z: number, groundY: number): CreatorWaterSample | null {
  return activeWater.sampleAt(x, z, groundY);
}

export function getCreatorFoliageInBounds(minX: number, minZ: number, maxX: number, maxZ: number): PaintedTreeCell[] {
  return activeFoliage.collectInBounds(minX, minZ, maxX, maxZ);
}
