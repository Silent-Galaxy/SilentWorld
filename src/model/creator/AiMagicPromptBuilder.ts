import { ALPINE_MARSH, ALPINE_PEAK } from '../world/AlpineBaseField.ts';
import { ROAD_SEGMENTS, SURFACE_ZONES } from '../world/data/SurfaceZones.ts';
import type { CreatorFoliageGrid } from './CreatorFoliageGrid.ts';
import type { PlanetSpawnsData } from './CreatorTagsAndSpawns.ts';
import type { CreatorTerrainGrid } from './CreatorTerrainGrid.ts';
import type { CreatorWaterGrid } from './CreatorWaterGrid.ts';
import { analyzeWorldFeatures } from './WorldFeatureAnalyzer.ts';
import type { PlanetDef, Vec3Op, WorldTagEntry } from './WorldOverrideOps.ts';

export interface AiPlayerContext {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly surface: string;
  readonly zoneId: string | null;
}

export function buildAiMagicPromptMarkdown(): string {
  return [
    `You are the SilentWorld Studio World-Builder AI (1u=1m, +X=E,+Y=Up,+Z=S,-Z=N, yaw=0 faces -Z).`,
    `User may write in any language. Output ONE compact fenced block using WorldPatch DSL (JSON also accepted). For pure questions, reply normally.`,
    ``,
    `3 VERBS (minimal tokens — NEVER dump or rewrite the whole world for small edits!):`,
    `1. @@ASK ... @@END (read-only live data + on-demand docs):`,
    `   Live: here | planet | planets | features | tags | tag:<name> | spawns | spawns:<tag|kind> | earth | earth x,z,r | area x,z,r | at x,z`,
    `   Docs (request ONLY needed ones): doc:terrain | doc:water | doc:life | doc:urban | doc:patch | doc:all`,
    `2. @@WORLD [Name] [preset=rolling|flat|canyon|archipelago|alpine] [g=-9.81] [time=10.5] [spawn=x,z] ... @@END`,
    `   Ops: ridge, canyon, hill, raise, dig, flat, smooth, biome, road, river, lake, sea, pour, drain, forest, spawn, tag, waterstyle, clear. (5-phase auto-order; @tag/@player anchors.)`,
    `3. @@PATCH ... @@END (1-2 line surgical edits — preferred for tweaks!):`,
    `   set planet|water | mov tag|spawn | edit tag | del tag|spawn|trees | copy/paste | repeat line|grid | road | drain | tp | planet new|switch.`,
    ``,
    `STRICT RULES:`,
    `- First use @@ASK (live keys + needed doc:*) whenever unsure of exact syntax, enums, coords, tags, or Earth zones.`,
    `- For edits/fixes, ALWAYS use @@PATCH (only changed lines). On FIX reports, output ONLY the fixed line(s).`,
    `- Keep preset=rolling|flat|alpine for custom worlds (earth_terrain copies prebuilt city). Huge builds: <=30 lines/stage ("Part 1/N").`,
    `- Planned (no 3D meshes yet): buildings, bridges/tunnels, 4-seasons—never fake them.`,
    ``,
    `If no scenario is given yet, reply ONLY "Ready."; otherwise execute immediately.`
  ].join('\n');
}

export function buildCompactWorldStateJson(
  planet: PlanetDef, spawn: Vec3Op, terrain: CreatorTerrainGrid, water: CreatorWaterGrid,
  foliage: CreatorFoliageGrid, allPlanets: readonly PlanetDef[], tags: readonly WorldTagEntry[] = [],
  spawns?: PlanetSpawnsData, player?: AiPlayerContext, timeHours = 11.5
): string {
  const isEarthGeo = !planet.blankBase || planet.surfacePreset === 'earth_terrain';
  const rawFeat = analyzeWorldFeatures(terrain, water, foliage);
  const features: Record<string, unknown> = {};
  if (rawFeat.hills.length) features.hills = rawFeat.hills;
  if (rawFeat.basins.length) features.basins = rawFeat.basins;
  if (rawFeat.waterBodies.length) features.waterBodies = rawFeat.waterBodies;
  if (rawFeat.biomes.length) features.biomes = rawFeat.biomes;
  if (rawFeat.forests.length) features.forests = rawFeat.forests;
  return JSON.stringify({
    planet: { id: planet.id, name: planet.name, base: isEarthGeo ? 'earth' : (planet.surfacePreset ?? 'rolling'), seed: planet.seed, g: planet.gravityY, sky: planet.skyHex, fog: planet.fogHex, time: Math.round(timeHours * 10) / 10, spawn: [spawn.x, spawn.y, spawn.z] },
    ...(player ? { player: { pos: [Math.round(player.x * 10) / 10, Math.round(player.y * 10) / 10, Math.round(player.z * 10) / 10], yaw: Math.round(player.yaw * 100) / 100, surface: player.surface, zone: player.zoneId ?? 'wilds' } } : {}),
    planets: allPlanets.map((p) => p.id),
    ...(water.hasAnyWater() ? { waterStyle: water.style } : {}),
    ...(Object.keys(features).length ? { features } : {}),
    ...(tags.length ? { tags } : {}),
    ...(spawns && (spawns.animals.length || spawns.npcs.length || spawns.vehicles?.length || spawns.horses?.length) ? { spawnsCount: { animals: spawns.animals.length, npcs: spawns.npcs.length, vehicles: spawns.vehicles?.length ?? 0, horses: spawns.horses?.length ?? 0 } } : {}),
    ...(isEarthGeo ? { earthOccupied: { roads: ROAD_SEGMENTS.map((r) => `${r.id}:(${r.x1},${r.z1})->(${r.x2},${r.z2}) w=${r.width}`), zones: SURFACE_ZONES.map((z) => ({ id: z.id, x: z.x, z: z.z, ...(z.radius ? { r: z.radius } : { w: z.width, d: z.depth }) })), nature: [{ id: 'alpine_peak', x: ALPINE_PEAK.x, z: ALPINE_PEAK.z }, { id: 'alpine_marsh', x: ALPINE_MARSH.x, z: ALPINE_MARSH.z }, { id: 'city_lagoon', x: -36, z: -42 }] } } : {})
  });
}