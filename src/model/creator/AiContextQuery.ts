import { ALPINE_MARSH, ALPINE_PEAK } from '../world/AlpineBaseField.ts';
import { ROAD_SEGMENTS, SURFACE_ZONES, type SurfaceZone } from '../world/data/SurfaceZones.ts';
import { distanceToSegment2D, sampleTerrain } from '../world/TerrainSampler.ts';
import { sampleWaterAt } from '../world/WaterZones.ts';
import type { CreatorFoliageGrid } from './CreatorFoliageGrid.ts';
import {
  findTagByName, getActiveSpawnsSnapshot, getActiveTagsList
} from './CreatorTagsAndSpawns.ts';
import type { CreatorTerrainGrid } from './CreatorTerrainGrid.ts';
import type { CreatorWaterGrid } from './CreatorWaterGrid.ts';
import { analyzeWorldFeatures } from './WorldFeatureAnalyzer.ts';
import type { PlanetDef, Vec3Op } from './WorldOverrideOps.ts';
import type { AiPlayerContext } from './AiMagicPromptBuilder.ts';
import { getAiKnowledgeDoc } from './AiKnowledgeDocs.ts';

export interface AiAskQueryContext {
  readonly terrain: CreatorTerrainGrid;
  readonly water: CreatorWaterGrid;
  readonly foliage: CreatorFoliageGrid;
  readonly activePlanet: PlanetDef;
  readonly allPlanets: readonly PlanetDef[];
  readonly spawn: Vec3Op;
  readonly player: AiPlayerContext;
  readonly timeHours: number;
}

function zoneDist(cx: number, cz: number, z: SurfaceZone): number {
  if (z.shape === 'circle') return Math.hypot(z.x - cx, z.z - cz) - (z.radius ?? 20);
  const dx = Math.max(0, Math.abs(z.x - cx) - (z.width ?? 20) * 0.5);
  const dz = Math.max(0, Math.abs(z.z - cz) - (z.depth ?? 20) * 0.5);
  return Math.hypot(dx, dz);
}

function filterEarthNear(cx?: number, cz?: number, rad?: number): Record<string, unknown> {
  const hasFilter = cx !== undefined && cz !== undefined && rad !== undefined;
  const r = rad ?? 250;
  const roads = ROAD_SEGMENTS
    .filter((rd) => !hasFilter || distanceToSegment2D(cx!, cz!, rd.x1, rd.z1, rd.x2, rd.z2) <= r + rd.width * 0.5 + 8)
    .map((rd) => ({ id: rd.id, x1: rd.x1, z1: rd.z1, x2: rd.x2, z2: rd.z2, w: rd.width }));
  const zones = SURFACE_ZONES
    .filter((z) => !hasFilter || zoneDist(cx!, cz!, z) <= r + 8)
    .map((z) => ({
      id: z.id, x: z.x, z: z.z, ...(z.radius ? { r: z.radius } : { w: z.width, d: z.depth }),
      surf: z.surface, y: z.flattenY
    }));
  const nature = [
    { id: 'alpine_peak', x: ALPINE_PEAK.x, z: ALPINE_PEAK.z, r: 335 },
    { id: 'alpine_marsh', x: ALPINE_MARSH.x, z: ALPINE_MARSH.z, r: ALPINE_MARSH.radius },
    { id: 'city_lagoon', x: -36, z: -42, r: 32 }
  ].filter((n) => !hasFilter || Math.hypot(n.x - cx!, n.z - cz!) <= r + n.r);
  return {
    cityBounds: 'X[-268..268] Z[-268..268]',
    ...(roads.length ? { roads } : {}),
    ...(zones.length ? { zones } : {}),
    ...(nature.length ? { nature } : {}),
    openWilds: [[360, 340], [-360, 360], [420, -340], [-480, -360]]
  };
}

function scanArea(cx: number, cz: number, rawR: number): Record<string, unknown> {
  const r = Math.max(16, Math.min(400, rawR));
  const step = r * 0.5;
  const pts: (number | string)[][] = [];
  let minY = Infinity, maxY = -Infinity, wetCount = 0;
  for (let gz = -2; gz <= 2; gz++) {
    for (let gx = -2; gx <= 2; gx++) {
      const wx = Math.round(cx + gx * step);
      const wz = Math.round(cz + gz * step);
      const s = sampleTerrain(wx, wz);
      const w = sampleWaterAt(wx, wz, s.height);
      const y = Math.round(s.height * 10) / 10;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (w.kind !== 'none' && w.depth > 0.02) wetCount++;
      pts.push(w.depth > 0.02 ? [wx, wz, y, s.surface[0], Math.round(w.depth * 10) / 10] : [wx, wz, y, s.surface[0]]);
    }
  }
  const nearTags = getActiveTagsList().filter((t) => Math.hypot(t.x - cx, t.z - cz) <= r + 32);
  return {
    center: [Math.round(cx), Math.round(cz)], r, minY, maxY, wetPct: Math.round((wetCount / 25) * 100),
    grid5x5_x_z_y_surf_wd: pts,
    ...(nearTags.length ? { nearTags } : {})
  };
}

export function executeAiAskQuery(askList: readonly string[], ctx: AiAskQueryContext): string {
  const out: Record<string, unknown> = {};
  const isEarthGeo = !ctx.activePlanet.blankBase || ctx.activePlanet.surfacePreset === 'earth_terrain';

  for (const raw of askList) {
    const key = raw.trim();
    if (!key) continue;
    if (key === 'here' || key === 'player') {
      out.player = {
        pos: [Math.round(ctx.player.x * 10) / 10, Math.round(ctx.player.y * 10) / 10, Math.round(ctx.player.z * 10) / 10],
        yaw: Math.round(ctx.player.yaw * 100) / 100, surface: ctx.player.surface, zone: ctx.player.zoneId ?? 'wilds'
      };
    } else if (key === 'planet') {
      const p = ctx.activePlanet;
      out.planet = {
        id: p.id, name: p.name, base: isEarthGeo ? 'earth' : (p.surfacePreset ?? 'rolling'),
        seed: p.seed, g: p.gravityY, sky: p.skyHex, fog: p.fogHex,
        time: Math.round(ctx.timeHours * 10) / 10, spawn: [ctx.spawn.x, ctx.spawn.y, ctx.spawn.z],
        ...(ctx.water.hasAnyWater() ? { waterStyle: ctx.water.style } : {})
      };
    } else if (key === 'planets' || key === 'space') {
      out.planets = ctx.allPlanets.map((p) => ({
        id: p.id, name: p.name, base: p.blankBase ? (p.surfacePreset ?? 'rolling') : 'earth',
        g: p.gravityY, space: p.space
      }));
    } else if (key === 'features' || key === 'world') {
      const f = analyzeWorldFeatures(ctx.terrain, ctx.water, ctx.foliage);
      const compact: Record<string, unknown> = {};
      if (f.hills.length) compact.hills = f.hills;
      if (f.basins.length) compact.basins = f.basins;
      if (f.waterBodies.length) compact.waterBodies = f.waterBodies;
      if (f.biomes.length) compact.biomes = f.biomes;
      if (f.forests.length) compact.forests = f.forests;
      out.features = Object.keys(compact).length ? compact : 'empty';
    } else if (key === 'tags') {
      out.tags = getActiveTagsList();
    } else if (key.startsWith('tag:')) {
      const t = findTagByName(key.slice(4));
      if (t) {
        const s = sampleTerrain(t.x, t.z);
        out[`tag:${t.name}`] = { ...t, groundY: Math.round(s.height * 10) / 10, surf: s.surface };
      } else {
        out[key] = null;
      }
    } else if (key === 'spawns') {
      const sp = getActiveSpawnsSnapshot();
      out.spawns = {
        animals: sp.animals.map((a) => [a.kind, Math.round(a.x), Math.round(a.z)]),
        npcs: sp.npcs.map((n) => ({ id: n.id, x: Math.round(n.x), z: Math.round(n.z), act: n.activity, skin: n.skin, tag: n.tag })),
        vehicles: (sp.vehicles ?? []).map((v) => [v.presetId, Math.round(v.x), Math.round(v.z)]),
        horses: (sp.horses ?? []).map((h) => [Math.round(h.x), Math.round(h.z)])
      };
    } else if (key === 'earth' || key.startsWith('earth:')) {
      if (!isEarthGeo) {
        out.earth = 'blankPlanet(no Earth structures)';
      } else if (key === 'earth') {
        out.earth = filterEarthNear();
      } else {
        const nums = key.slice(6).split(',').map(Number);
        out.earth = filterEarthNear(nums[0] || 0, nums[1] || 0, nums[2] || 200);
      }
    } else if (key.startsWith('area:')) {
      const nums = key.slice(5).split(',').map(Number);
      out[key] = scanArea(nums[0] || 0, nums[1] || 0, nums[2] || 80);
    } else if (key.startsWith('at:') || key.startsWith('sample:')) {
      const nums = key.slice(key.indexOf(':') + 1).split(',').map(Number);
      const sx = nums[0] || 0, sz = nums[1] || 0;
      const s = sampleTerrain(sx, sz);
      const w = sampleWaterAt(sx, sz, s.height);
      out[key] = { x: sx, z: sz, y: Math.round(s.height * 10) / 10, surf: s.surface, zone: s.zoneId ?? 'wilds', ...(w.depth > 0.02 ? { waterY: w.surfaceY, depth: Math.round(w.depth * 10) / 10 } : {}) };
    } else if (key === 'doc' || key.startsWith('doc:')) {
      out[key] = getAiKnowledgeDoc(key === 'doc' ? 'all' : key) ?? 'unknown doc (use terrain|water|life|urban|patch|all)';
    } else if (key.startsWith('spawns:')) {
      const flt = key.slice(7).replace(/^@/, '').toLowerCase();
      const sp = getActiveSpawnsSnapshot();
      out[key] = {
        animals: sp.animals.filter((a) => a.kind.toLowerCase() === flt || a.id.toLowerCase() === flt).map((a) => [a.id, a.kind, Math.round(a.x), Math.round(a.z)]),
        npcs: sp.npcs.filter((n) => (n.tag ?? '').toLowerCase() === flt || (n.skin ?? '').toLowerCase() === flt || n.id.toLowerCase() === flt).map((n) => ({ id: n.id, x: Math.round(n.x), z: Math.round(n.z), act: n.activity, tag: n.tag })),
        vehicles: (sp.vehicles ?? []).filter((v) => v.presetId.toLowerCase() === flt || v.id.toLowerCase() === flt).map((v) => [v.id, v.presetId, Math.round(v.x), Math.round(v.z)])
      };
    }
  }
  return JSON.stringify(out);
}