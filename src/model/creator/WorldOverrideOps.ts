export type CreatorSurfaceKind = 'grass' | 'sand' | 'mud' | 'cobble' | 'concrete' | 'asphalt';
export type PlanetSurfacePreset = 'rolling' | 'flat' | 'canyon' | 'archipelago' | 'alpine' | 'earth_terrain';
export type WaterPresetId = 'lake' | 'sea' | 'marsh' | 'stream_waterfall';

export interface Vec3Op {
  x: number;
  y: number;
  z: number;
}

export interface PlanetDef {
  id: string;
  name: string;
  seed: number;
  radius: number;
  gravityY: number;
  skyHex: string;
  fogHex: string;
  blankBase: boolean;
  surfacePreset?: PlanetSurfacePreset;
  space?: PlanetSpacePlacement;
}
export interface PlanetSpacePlacement {
  x: number;
  y: number;
  z: number;
  globeRadius: number;
}

export interface TerrainOp {
  id: string;
  kind: 'raise' | 'dig' | 'flatten' | 'smooth' | 'tunnel' | 'biome';
  x: number;
  z: number;
  radius: number;
  strength: number;
  targetY?: number;
  surface?: CreatorSurfaceKind;
}

export interface WaterOp {
  id: string;
  kind: 'basin' | 'zone_override';
  presetId?: WaterPresetId;
  x: number;
  z: number;
  radius: number;
  surfaceY: number;
  waveHeight: number;
  waveSpeed: number;
  surfaceColorHex: string;
  underwaterColorHex: string;
}

export interface FoliageOp {
  id: string;
  species: 'broadleaf' | 'pine' | 'cypress';
  x: number;
  z: number;
  radius: number;
  density: number;
  erase?: boolean;
}

export interface RoadSplineOp {
  id: string;
  kind: 'road' | 'bridge';
  width: number;
  points: Vec3Op[];
}

export interface RepeatPatternOp {
  id: string;
  kind: 'grid' | 'line' | 'scatter';
  prefabId: string;
  originX: number;
  originZ: number;
  countX: number;
  countZ: number;
  spacingM: number;
  jitter: number;
  seed: number;
}

export interface EntityPlaceOp {
  id: string;
  prefabId: string;
  kind: 'building' | 'prop' | 'npc' | 'animal' | 'vehicle';
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  tags: string[];
}

export interface WorldOverrideOps {
  schemaVersion: 1;
  activePlanetId: string;
  spawnPoint: Vec3Op;
  planets: PlanetDef[];
  terrainOps: TerrainOp[];
  waterOps: WaterOp[];
  roadOps: RoadSplineOp[];
  repeatOps: RepeatPatternOp[];
  entityOps: EntityPlaceOp[];
}

export interface WorldTagEntry {
  name: string; kind?: string; x: number; y?: number; z: number;
  r?: number; yaw?: number; road?: string; note?: string; details?: string[];
}
export interface AiSpawnOp {
  kind: 'animal' | 'horse' | 'vehicle' | 'npc'; type?: string;
  x?: number; z?: number; at?: string; dx?: number; dz?: number;
  n?: number; r?: number; yaw?: number; patrol?: [number, number][];
  skin?: string; act?: string; speed?: number; tag?: string; note?: string;
}
export interface AiMacroOpItem {
  op?: string; kind?: string; x?: number; z?: number; at?: string; dx?: number; dz?: number;
  r?: number; radius?: number; w?: number; h?: number; d?: number; str?: number; strength?: number;
  y?: number; targetY?: number; fillY?: number; repeat?: number; spd?: number;
  surf?: string; surface?: string; sp?: string; species?: string; dens?: number; density?: number; erase?: boolean;
  pts?: [number, number][]; preset?: WaterPresetId; waveHeight?: number; waveSpeed?: number;
  shallow?: string; deep?: string; surfaceColorHex?: string; underwaterColorHex?: string;
  type?: string; n?: number; yaw?: number; patrol?: [number, number][]; skin?: string; act?: string; speed?: number;
  tag?: string; name?: string; tagKind?: string; road?: string; note?: string; details?: string[];
}
export interface AiOpsBundleV2 extends Partial<Omit<WorldOverrideOps, 'terrainOps' | 'waterOps'>> {
  planet?: Partial<PlanetDef> & { preset?: PlanetSurfacePreset; g?: number; sky?: string; fog?: string };
  timeHours?: number; time?: number;
  clear?: 'terrain' | 'water' | 'trees' | 'spawns' | 'tags' | 'all' | ('terrain' | 'water' | 'trees' | 'spawns' | 'tags' | 'all')[];
  ops?: AiMacroOpItem[]; tags?: WorldTagEntry[]; spawns?: AiSpawnOp[];
  foliageOps?: (Partial<FoliageOp> & { x?: number; z?: number; at?: string; dx?: number; dz?: number; r?: number; sp?: 'broadleaf' | 'pine' | 'cypress'; dens?: number })[];
  terrainOps?: (Partial<TerrainOp> & { kind: TerrainOp['kind']; x?: number; z?: number; at?: string; dx?: number; dz?: number; r?: number; str?: number; y?: number; surf?: CreatorSurfaceKind })[];
  waterOps?: (Omit<Partial<WaterOp>, 'kind'> & { kind?: 'basin' | 'zone_override' | 'drain'; at?: string; dx?: number; dz?: number; r?: number; preset?: WaterPresetId; fillY?: number; repeat?: number; shallow?: string; deep?: string })[];
}

export function createDefaultWorldOverrides(blankFirst = false): WorldOverrideOps {
  return {
    schemaVersion: 1,
    activePlanetId: blankFirst ? 'planet_blank_1' : 'earth',
    spawnPoint: { x: 0, y: blankFirst ? 2 : 0, z: blankFirst ? 0 : 22 },
    planets: [
      {
        id: 'earth',
        name: 'SilentWorld Earth',
        seed: 42077,
        radius: 2048,
        gravityY: -9.81,
        skyHex: '#7cc0ff',
        fogHex: '#b8d7ee',
        blankBase: false,
        surfacePreset: 'rolling',
        space: { x: 0, y: 1400, z: 0, globeRadius: 155 }
      },
      {
        id: 'planet_blank_1',
        name: 'New Blank Planet',
        seed: 77103,
        radius: 2048,
        gravityY: -9.81,
        skyHex: '#63b8ff',
        fogHex: '#a9d5f4',
        blankBase: true,
        surfacePreset: 'rolling',
        space: { x: 960, y: 1400, z: -240, globeRadius: 120 }
      }
    ],
    terrainOps: [],
    waterOps: [],
    roadOps: [],
    repeatOps: [],
    entityOps: []
  };
}

export function buildAiBakeSummaryMarkdown(ops: WorldOverrideOps): string {
  const planet = ops.planets.find((p) => p.id === ops.activePlanetId) ?? ops.planets[0];
  return [
    `# WORLD_AI_SUMMARY — ${planet.name} (\`${planet.id}\`)`,
    `- Spawn: \`(${ops.spawnPoint.x}, ${ops.spawnPoint.y}, ${ops.spawnPoint.z})\` | Gravity: \`${planet.gravityY} m/s^2\``,
    `- TerrainOps: \`${ops.terrainOps.length}\` | WaterOps: \`${ops.waterOps.length}\` | RoadOps: \`${ops.roadOps.length}\``,
    `- RepeatOps: \`${ops.repeatOps.length}\` | EntityOps: \`${ops.entityOps.length}\` | Planets: \`${ops.planets.length}\``
  ].join('\n');
}