import type { CreatorFoliageGrid, FoliageBackupEntry, PaintedTreeSpecies } from './CreatorFoliageGrid.ts';
import type { CellBackupEntry, CreatorTerrainGrid } from './CreatorTerrainGrid.ts';
import type { CreatorWaterGrid, WaterBackupEntry } from './CreatorWaterGrid.ts';
import type { AiPlayerContext } from './AiMagicPromptBuilder.ts';
import { applyRidgeMacro, applyRoadMacro } from './AiMacroTerrain.ts';
import { applyLakeMacro, applyRiverMacro, applySeaLevelFlood, applySmartWaterPour } from './AiMacroWater.ts';
import { resolveAnchor, upsertTag } from './CreatorTagsAndSpawns.ts';
import type { AiMacroOpItem, AiOpsBundleV2, AiSpawnOp, CreatorSurfaceKind, PlanetDef, Vec3Op, WaterPresetId } from './WorldOverrideOps.ts';

export interface CompactOpsApplyContext {
  terrain: CreatorTerrainGrid;
  water: CreatorWaterGrid;
  foliage: CreatorFoliageGrid;
  baseHeightFn: (wx: number, wz: number) => number;
  fullGroundFn: (wx: number, wz: number) => number;
  activePlanet: () => PlanetDef;
  playerPos: { readonly x: number; readonly y: number; readonly z: number };
  allPlanets: readonly PlanetDef[];
  activeSpawn: Vec3Op;
  playerInfo: AiPlayerContext;
  timeHours: number;
  force?: boolean;
  isHashApplied?: (hash: string) => boolean;
  onRecordHash?: (hash: string) => void;
  onAddPlanet: (p: PlanetDef) => void;
  onSwitchPlanet: (id: string) => void;
  onPlanetMutated: (reloadAll: boolean) => void;
  onSetTimeHours: (hours: number) => void;
  onSetSpawn: (pos: Vec3Op) => void;
  onSpawnOp: (op: AiSpawnOp) => number;
  onClearKind: (kind: 'terrain' | 'water' | 'trees' | 'spawns' | 'tags' | 'all') => void;
  onDirtyRect: (minX: number, minZ: number, maxX: number, maxZ: number) => void;
}

export interface AiOpsApplyResult {
  readonly ok: boolean;
  readonly count: number;
  readonly duplicate?: boolean;
  readonly summary?: string;
  readonly askResultJson?: string;
  readonly errorText?: string;
  readonly aiFixPrompt?: string;
  readonly focusPos?: { readonly x: number; readonly z: number };
  readonly explicitFocus?: boolean;
  readonly teleportedTo?: readonly [number, number];
}

export interface MacroRunState {
  count: number; tN: number; wN: number; fN: number; sN: number; tgN: number;
  sumFx: number; sumFz: number; fxN: number;
  firstFx: { x: number; z: number } | null;
  minX: number; minZ: number; maxX: number; maxZ: number;
  readonly tBackup: Map<string, CellBackupEntry>;
  readonly wBackup: Map<string, WaterBackupEntry>;
  readonly fBackup: Map<string, FoliageBackupEntry>;
  readonly errors: { loc: string; msg: string; raw: string }[];
}

export function createMacroRunState(initialErrors: readonly { loc: string; msg: string; raw: string }[]): MacroRunState {
  return {
    count: 0, tN: 0, wN: 0, fN: 0, sN: 0, tgN: 0, sumFx: 0, sumFz: 0, fxN: 0, firstFx: null,
    minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity,
    tBackup: new Map(), wBackup: new Map(), fBackup: new Map(), errors: [...initialErrors]
  };
}

export function pushMacroError(st: MacroRunState, loc: string, msg: string, item: unknown): void {
  if (st.errors.length < 12) st.errors.push({ loc, msg, raw: JSON.stringify(item).slice(0, 140) });
}

function setWaterStyle(water: CreatorWaterGrid, preset?: WaterPresetId, wh?: number, ws?: number, shallow?: string, deep?: string): void {
  water.style = {
    presetId: preset ?? water.style.presetId, waveHeight: wh ?? water.style.waveHeight,
    waveSpeed: ws ?? water.style.waveSpeed, shallowHex: shallow ?? water.style.shallowHex, deepHex: deep ?? water.style.deepHex
  };
}

function phaseOf(m: AiMacroOpItem): number {
  const op = m.op ?? m.kind;
  if (op === 'tag') return 0;
  if (op === 'hill' || op === 'raise' || (op === 'ridge' && (m.h ?? m.str ?? 1) >= 0)) return 1;
  if (op === 'ridge' || op === 'dig' || op === 'canyon') return 1.5;
  if (op === 'smooth' || op === 'flatten') return 2;
  if (op === 'biome' || op === 'road' || op === 'waterstyle' || op === 'lake' || op === 'pond' || op === 'sea' || op === 'seaLevel' || op === 'river' || op === 'pour' || op === 'drain') return 3;
  if (op === 'trees' || op === 'foliage') return 4;
  return 5;
}

function runSingleMacro(m: AiMacroOpItem, loc: string, ctx: CompactOpsApplyContext, st: MacroRunState): void {
  const markFocus = (x: number, z: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    if (!st.firstFx) st.firstFx = { x, z };
    st.sumFx += x; st.sumFz += z; st.fxN++;
  };
  const expand = (x: number, z: number, r: number): void => {
    st.minX = Math.min(st.minX, x - r - 8); st.minZ = Math.min(st.minZ, z - r - 8);
    st.maxX = Math.max(st.maxX, x + r + 8); st.maxZ = Math.max(st.maxZ, z + r + 8);
  };
  const px = ctx.playerPos.x, pz = ctx.playerPos.z;
  try {
    const op = m.op ?? m.kind;
    if (!op) { pushMacroError(st, loc, 'missing op/kind', m); return; }
    if (op === 'tunnel') { pushMacroError(st, loc, 'tunnel 3D mesh is planned; use ridge(h<0)', m); return; }
    if (op === 'tag') {
      if (!m.name) { pushMacroError(st, loc, 'tag requires name', m); return; }
      const pos = resolveAnchor(m.x, m.z, m.at, m.dx, m.dz, px, pz);
      markFocus(pos.x, pos.z);
      upsertTag({ name: m.name, kind: m.tagKind, x: Math.round(pos.x), z: Math.round(pos.z), r: m.r, yaw: m.yaw, road: m.road, note: m.note, details: m.details });
      st.count++; st.tgN++; return;
    }
    if (op === 'spawn') {
      if (!m.kind || !['animal', 'horse', 'vehicle', 'npc'].includes(m.kind)) { pushMacroError(st, loc, `invalid spawn kind "${m.kind ?? ''}"`, m); return; }
      const n = ctx.onSpawnOp({ kind: m.kind as AiSpawnOp['kind'], type: m.type, x: m.x, z: m.z, at: m.at, dx: m.dx, dz: m.dz, n: m.n, r: m.r, yaw: m.yaw, patrol: m.patrol, skin: m.skin, act: m.act, speed: m.speed, tag: m.tag, note: m.note });
      const spPos = resolveAnchor(m.x, m.z, m.at, m.dx, m.dz, px, pz);
      if (n > 0) markFocus(spPos.x, spPos.z);
      st.count += n; st.sN += n; return;
    }
    if (op === 'ridge') {
      if (!Array.isArray(m.pts) || m.pts.length < 1) { pushMacroError(st, loc, 'ridge requires pts:[[x,z],...]', m); return; }
      st.count += applyRidgeMacro(m.pts, m.w ?? m.r ?? 40, m.h ?? m.str ?? 28, (m.surf ?? m.surface) as CreatorSurfaceKind | undefined, ctx.terrain, ctx.baseHeightFn, st.tBackup, expand);
      markFocus(m.pts[0][0], m.pts[0][1]); st.tN++; return;
    }
    if (op === 'river') {
      if (!Array.isArray(m.pts) || m.pts.length < 2) { pushMacroError(st, loc, 'river requires >= 2 pts', m); return; }
      setWaterStyle(ctx.water, m.preset ?? 'stream_waterfall', m.waveHeight, m.waveSpeed, m.shallow ?? m.surfaceColorHex, m.deep ?? m.underwaterColorHex);
      st.count += applyRiverMacro(m.pts, m.w ?? m.r ?? 12, m.d ?? 2.4, m.spd ?? 1.4, ctx.terrain, ctx.water, ctx.baseHeightFn, ctx.fullGroundFn, st.tBackup, st.wBackup, expand);
      markFocus(m.pts[0][0], m.pts[0][1]); st.wN++; return;
    }
    if (op === 'road') {
      if (!Array.isArray(m.pts) || m.pts.length < 2) { pushMacroError(st, loc, 'road requires >= 2 pts', m); return; }
      st.count += applyRoadMacro(m.pts, m.w ?? m.r ?? 10, ((m.surf ?? m.surface) ?? 'asphalt') as CreatorSurfaceKind, ctx.terrain, ctx.fullGroundFn, st.tBackup, expand);
      markFocus(m.pts[0][0], m.pts[0][1]); st.tN++; return;
    }
    if (op === 'waterstyle') {
      setWaterStyle(ctx.water, m.preset, m.waveHeight, m.waveSpeed, m.shallow ?? m.surfaceColorHex, m.deep ?? m.underwaterColorHex);
      st.count++; st.wN++; return;
    }
    const pos = resolveAnchor(m.x, m.z, m.at, m.dx, m.dz, px, pz);
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) { pushMacroError(st, loc, 'non-finite x/z coords', m); return; }
    markFocus(pos.x, pos.z);
    if (op === 'lake' || op === 'pond') {
      setWaterStyle(ctx.water, m.preset ?? 'lake', m.waveHeight, m.waveSpeed, m.shallow ?? m.surfaceColorHex, m.deep ?? m.underwaterColorHex);
      st.count += applyLakeMacro(pos.x, pos.z, m.r ?? 42, m.d ?? 3.4, m.y ?? m.targetY, ctx.terrain, ctx.water, ctx.fullGroundFn, st.tBackup, st.wBackup, expand); st.wN++;
    } else if (op === 'sea' || op === 'seaLevel') {
      setWaterStyle(ctx.water, m.preset ?? 'sea', m.waveHeight, m.waveSpeed, m.shallow ?? m.surfaceColorHex, m.deep ?? m.underwaterColorHex);
      const n = applySeaLevelFlood(pos.x, pos.z, m.r ?? 220, m.y ?? -0.4, ctx.water, ctx.fullGroundFn, st.wBackup, expand);
      st.count += n; if (n) st.wN++;
    } else if (op === 'pour') {
      setWaterStyle(ctx.water, m.preset, m.waveHeight, m.waveSpeed, m.shallow ?? m.surfaceColorHex, m.deep ?? m.underwaterColorHex);
      st.count += applySmartWaterPour(pos.x, pos.z, m.r ?? 50, m.fillY, m.repeat, ctx.water, ctx.fullGroundFn, st.wBackup, expand); st.wN++;
    } else if (op === 'drain') {
      ctx.water.drainAt(pos.x, pos.z, m.r ?? 40, m.str ?? 12, ctx.fullGroundFn, st.wBackup); expand(pos.x, pos.z, m.r ?? 40); st.count++; st.wN++;
    } else if (op === 'trees' || op === 'foliage') {
      const rad = m.r ?? 36;
      ctx.foliage.paintAt(pos.x, pos.z, rad, (m.sp ?? m.species ?? 'broadleaf') as PaintedTreeSpecies, m.dens ?? m.density ?? 0.65, Boolean(m.erase), ctx.fullGroundFn, (wx, wz, gy) => Boolean(ctx.water.sampleAt(wx, wz, gy)), st.fBackup);
      expand(pos.x, pos.z, rad); st.count++; st.fN++;
    } else if (op === 'hill') {
      st.count += applyRidgeMacro([[pos.x, pos.z]], m.r ?? m.radius ?? 48, m.h ?? m.str ?? m.strength ?? 32, (m.surf ?? m.surface) as CreatorSurfaceKind | undefined, ctx.terrain, ctx.baseHeightFn, st.tBackup, expand); st.tN++;
    } else if (op === 'raise' || op === 'dig' || op === 'flatten' || op === 'smooth' || op === 'biome') {
      const rad = m.r ?? m.radius ?? 32;
      ctx.terrain.applyBrush(op, pos.x, pos.z, rad, m.str ?? m.strength ?? 6, 0.75, (m.y ?? m.targetY) ?? null, ((m.surf ?? m.surface) ?? 'grass') as CreatorSurfaceKind, ctx.baseHeightFn, st.tBackup);
      expand(pos.x, pos.z, rad); st.count++; st.tN++;
    } else {
      pushMacroError(st, loc, `unknown op "${op}"`, m);
      return;
    }
    if (m.tag) { upsertTag({ name: m.tag, kind: op, x: Math.round(pos.x), z: Math.round(pos.z), r: m.r ?? m.w, note: m.note }); st.tgN++; }
  } catch (err) {
    pushMacroError(st, loc, err instanceof Error ? err.message : String(err), m);
  }
}

export function runMacroQueue(ops: AiOpsBundleV2, ctx: CompactOpsApplyContext, st: MacroRunState): void {
  const queue: { item: AiMacroOpItem; loc: string; phase: number; order: number }[] = [];
  const enqueue = (item: AiMacroOpItem, loc: string): void => { queue.push({ item, loc, phase: phaseOf(item), order: queue.length }); };
  if (Array.isArray(ops.tags)) ops.tags.forEach((tg, i) => tg && enqueue({ op: 'tag', name: tg.name, tagKind: tg.kind, x: tg.x, z: tg.z, r: tg.r, yaw: tg.yaw, road: tg.road, note: tg.note, details: tg.details }, `tags[${i}]`));
  if (Array.isArray(ops.terrainOps)) ops.terrainOps.forEach((t, i) => t && enqueue({ op: t.kind, x: t.x, z: t.z, at: t.at, dx: t.dx, dz: t.dz, r: t.r ?? t.radius, str: t.str ?? t.strength, y: t.y ?? t.targetY, surf: t.surf ?? t.surface }, `terrainOps[${i}]`));
  if (Array.isArray(ops.waterOps)) ops.waterOps.forEach((w, i) => w && enqueue({ op: w.kind === 'drain' ? 'drain' : 'pour', x: w.x, z: w.z, at: w.at, dx: w.dx, dz: w.dz, r: w.r ?? w.radius, preset: w.preset ?? w.presetId, waveHeight: w.waveHeight, waveSpeed: w.waveSpeed, shallow: w.shallow ?? w.surfaceColorHex, deep: w.deep ?? w.underwaterColorHex, fillY: w.fillY, repeat: w.repeat }, `waterOps[${i}]`));
  if (Array.isArray(ops.foliageOps)) ops.foliageOps.forEach((f, i) => f && enqueue({ op: 'trees', x: f.x, z: f.z, at: f.at, dx: f.dx, dz: f.dz, r: f.r ?? f.radius, sp: f.sp ?? f.species, dens: f.dens ?? f.density, erase: f.erase }, `foliageOps[${i}]`));
  if (Array.isArray(ops.ops)) ops.ops.forEach((m, i) => m && enqueue(m, `ops[${i}]`));
  if (Array.isArray(ops.spawns)) ops.spawns.forEach((sp, i) => sp && enqueue({ ...sp, op: 'spawn' }, `spawns[${i}]`));
  queue.sort((a, b) => a.phase !== b.phase ? a.phase - b.phase : a.phase === 2 ? ((b.item.r ?? b.item.radius ?? 0) - (a.item.r ?? a.item.radius ?? 0)) || (a.order - b.order) : a.order - b.order);
  for (const q of queue) runSingleMacro(q.item, q.loc, ctx, st);
}