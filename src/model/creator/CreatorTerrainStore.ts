import { hash2D } from '../world/Noise2D.ts';
import { applyCompactWorldOverrideOps, buildAiGameSpecMarkdown, buildCompactWorldStateJson, type AiOpsApplyResult, type AiPlayerContext } from './AiPatchExporter.ts';
import { CommandBus } from './CommandBus.ts';
import type { FoliageBackupEntry, PaintedTreeSpecies } from './CreatorFoliageGrid.ts';
import {
  STORAGE_KEY_V3, computeFreeOrbitSlot, ensurePlanetSpaces, loadBundle, migrateLegacyV2,
  type LegacyBundleV2, type StoredCreatorBundle
} from './CreatorPlanetOps.ts';
import {
  clearActiveSpawns, clearActiveTags, deserializeActiveSpawns, deserializeActiveTags,
  getActiveSpawnsSnapshot, getActiveTagsList, serializeActiveSpawns, serializeActiveTags
} from './CreatorTagsAndSpawns.ts';
import {
  clearAppliedAiHashes, deserializeAppliedAiHashes, hasAppliedAiHash, recordAppliedAiHash, serializeAppliedAiHashes
} from './AiJsonHistory.ts';
import { GRID_STEP_M, type CellBackupEntry, type CopiedAreaStamp } from './CreatorTerrainGrid.ts';
import { WATER_STEP_M, createDefaultWaterStyle, type WaterBackupEntry, type WaterStyleConfig } from './CreatorWaterGrid.ts';
import { activeFoliage, activeGrid, activeWater, bumpCreatorWaterRev, syncActivePlanetState } from './CreatorWorldState.ts';
import { decodeFoliagePacked, decodeTerrainPacked, decodeWaterPacked, encodeFoliagePacked, encodeTerrainPacked, encodeWaterPacked } from './GridCodec.ts';
import type { AiSpawnOp, CreatorSurfaceKind, PlanetDef, PlanetSpacePlacement, PlanetSurfacePreset, Vec3Op } from './WorldOverrideOps.ts';

export class CreatorTerrainStore {
  public readonly commands = new CommandBus(120);
  private bundle: StoredCreatorBundle;
  public lastSavedAt = 0;
  private copiedStamp: CopiedAreaStamp | null = null;

  constructor(studioMode: boolean) {
    this.bundle = loadBundle(studioMode);
    this.loadActiveGrid();
  }

  private loadActiveGrid(): void {
    const pk = this.bundle.packedByPlanet[this.bundle.activePlanetId];
    activeGrid.clear();
    if (pk?.terrain) decodeTerrainPacked(pk.terrain, (gx, gz, dh, bc) => activeGrid.setCell(gx, gz, dh, bc));
    activeWater.clear();
    activeWater.style = pk?.waterStyle ? { ...createDefaultWaterStyle(), ...pk.waterStyle } : createDefaultWaterStyle();
    if (pk?.water) decodeWaterPacked(pk.water, (gx, gz, ly, fx, fz) => activeWater.setCell(gx, gz, ly, fx, fz));
    activeFoliage.clear();
    if (pk?.foliage) activeFoliage.setAllCells(decodeFoliagePacked(pk.foliage, hash2D));
    syncActivePlanetState(this.getActivePlanet());
    deserializeActiveTags(pk?.tags);
    deserializeActiveSpawns(pk?.spawns);
    deserializeAppliedAiHashes(pk?.appliedAiHashes);
  }

  public saveNow(): boolean {
    try {
      const id = this.bundle.activePlanetId;
      const tm = activeGrid.getBlockMaps();
      const wm = activeWater.getBlockMaps();
      this.bundle.packedByPlanet[id] = {
        terrain: encodeTerrainPacked(tm.heightBlocks, tm.biomeBlocks) || undefined,
        water: encodeWaterPacked(wm.levelBlocks, wm.flowXBlocks, wm.flowZBlocks) || undefined,
        waterStyle: activeWater.hasAnyWater() ? { ...activeWater.style } : undefined,
        foliage: encodeFoliagePacked(activeFoliage.getAllCells()) || undefined,
        tags: serializeActiveTags(),
        spawns: serializeActiveSpawns(),
        appliedAiHashes: serializeAppliedAiHashes()
      };
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(this.bundle));
      this.lastSavedAt = Date.now();
      return true;
    } catch {
      return false;
    }
  }

  public importBundleJson(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as Omit<Partial<StoredCreatorBundle>, 'schemaVersion'> & LegacyBundleV2;
      if (parsed.schemaVersion === 3 && Array.isArray(parsed.planets) && parsed.planets.length > 0) {
        ensurePlanetSpaces(parsed.planets);
        this.bundle = {
          schemaVersion: 3, activePlanetId: parsed.activePlanetId ?? parsed.planets[0].id,
          defaultStudioPlanetId: parsed.defaultStudioPlanetId ?? 'planet_blank_1',
          planets: parsed.planets, packedByPlanet: parsed.packedByPlanet ?? {},
          spawnByPlanet: parsed.spawnByPlanet ?? { earth: { x: 0, y: 0, z: 22 } }
        };
      } else if (parsed.schemaVersion === 2) {
        const mig = migrateLegacyV2(parsed, true);
        if (!mig) return false;
        this.bundle = mig;
      } else {
        return false;
      }
      this.commands.clear();
      this.loadActiveGrid();
      this.saveNow();
      return true;
    } catch {
      return false;
    }
  }

  public getPlanets(): readonly PlanetDef[] { return this.bundle.planets; }
  public getActivePlanet(): PlanetDef { return this.bundle.planets.find((p) => p.id === this.bundle.activePlanetId) ?? this.bundle.planets[0]; }
  public getActiveSpawn(): Vec3Op { return this.bundle.spawnByPlanet[this.bundle.activePlanetId] ?? { x: 0, y: 0, z: 0 }; }
  public getDefaultStudioPlanetId(): string { return this.bundle.defaultStudioPlanetId ?? 'planet_blank_1'; }
  public setDefaultStudioPlanet(planetId: string): boolean {
    if (!this.bundle.planets.some((p) => p.id === planetId)) return false;
    this.bundle.defaultStudioPlanetId = planetId;
    this.saveNow();
    return true;
  }

  public setActivePlanet(planetId: string): boolean {
    if (!this.bundle.planets.some((p) => p.id === planetId)) return false;
    this.saveNow();
    this.bundle.activePlanetId = planetId;
    this.commands.clear();
    this.loadActiveGrid();
    this.saveNow();
    return true;
  }

  public deletePlanet(planetId: string): boolean {
    if (planetId === 'earth' || planetId === 'planet_blank_1') return false;
    const idx = this.bundle.planets.findIndex((p) => p.id === planetId);
    if (idx < 0) return false;
    this.bundle.planets.splice(idx, 1);
    delete this.bundle.packedByPlanet[planetId];
    delete this.bundle.spawnByPlanet[planetId];
    if (this.bundle.defaultStudioPlanetId === planetId) this.bundle.defaultStudioPlanetId = 'planet_blank_1';
    if (this.bundle.activePlanetId === planetId) {
      this.bundle.activePlanetId = this.bundle.planets[Math.max(0, idx - 1)].id;
      this.commands.clear();
      this.loadActiveGrid();
    }
    this.saveNow();
    return true;
  }

  public previewOrbitSlot(distanceM: number, globeRadius: number): PlanetSpacePlacement {
    return computeFreeOrbitSlot(this.bundle.planets, distanceM, globeRadius);
  }

  public addPlanet(name: string, skyHex: string, gravityY: number, blankBase: boolean, distanceM = 1600, globeRadius = 110, surfacePreset: PlanetSurfacePreset = 'rolling', customPos?: PlanetSpacePlacement): PlanetDef {
    this.saveNow();
    const id = `planet_${Date.now().toString(36)}`;
    const idx = this.bundle.planets.length;
    const planet: PlanetDef = {
      id, name: name.trim() || `Planet ${idx}`, seed: Math.floor(10000 + Math.random() * 89000),
      radius: 2048, gravityY, skyHex, fogHex: skyHex, blankBase, surfacePreset,
      space: customPos ?? this.previewOrbitSlot(distanceM, globeRadius)
    };
    this.bundle.planets.push(planet);
    this.bundle.packedByPlanet[id] = {};
    this.bundle.spawnByPlanet[id] = { x: 0, y: 0, z: 0 };
    this.saveNow();
    return planet;
  }

  public clonePlanet(sourceId: string): PlanetDef | null {
    this.saveNow();
    const src = this.bundle.planets.find((p) => p.id === sourceId);
    if (!src) return null;
    const dist = Math.max(700, Math.round(Math.hypot(src.space?.x ?? 960, src.space?.z ?? 0)));
    const rad = src.space?.globeRadius ?? 120;
    const id = `planet_${Date.now().toString(36)}`;
    const copy: PlanetDef = {
      id, name: `${src.name} Copy`, seed: src.seed, radius: src.radius,
      gravityY: src.gravityY, skyHex: src.skyHex, fogHex: src.fogHex, blankBase: true,
      surfacePreset: src.blankBase ? (src.surfacePreset ?? 'rolling') : 'earth_terrain',
      space: this.previewOrbitSlot(dist, rad)
    };
    const srcPack = this.bundle.packedByPlanet[sourceId];
    this.bundle.planets.push(copy);
    this.bundle.packedByPlanet[id] = srcPack
      ? {
          ...srcPack,
          waterStyle: srcPack.waterStyle ? { ...srcPack.waterStyle } : undefined,
          tags: srcPack.tags ? srcPack.tags.map((t) => ({ ...t, details: t.details ? [...t.details] : undefined })) : undefined,
          spawns: srcPack.spawns ? { animals: [...srcPack.spawns.animals], npcs: [...srcPack.spawns.npcs], vehicles: srcPack.spawns.vehicles ? [...srcPack.spawns.vehicles] : undefined, horses: srcPack.spawns.horses ? [...srcPack.spawns.horses] : undefined } : undefined,
          appliedAiHashes: srcPack.appliedAiHashes ? [...srcPack.appliedAiHashes] : undefined
        }
      : {};
    const sp = this.bundle.spawnByPlanet[sourceId] ?? { x: 0, y: 0, z: 0 };
    this.bundle.spawnByPlanet[id] = { ...sp };
    this.saveNow();
    return copy;
  }

  public applyPresetToPlanet(planetId: string, preset: PlanetSurfacePreset): { targetPlanetId: string; createdClone: boolean } {
    if (planetId === 'earth' && preset === 'earth_terrain') {
      const p = this.addPlanet('Earth Sandbox', '#7cc0ff', -9.81, true, 1200, 130, 'earth_terrain');
      return { targetPlanetId: p.id, createdClone: true };
    }
    const p = this.bundle.planets.find((x) => x.id === planetId);
    if (!p || !p.blankBase) return { targetPlanetId: planetId, createdClone: false };
    p.surfacePreset = preset;
    if (planetId === this.bundle.activePlanetId) syncActivePlanetState(p);
    this.saveNow();
    return { targetPlanetId: planetId, createdClone: false };
  }

  public setPlanetSurfacePreset(preset: PlanetSurfacePreset): boolean {
    const p = this.getActivePlanet();
    if (!p.blankBase || p.surfacePreset === preset) return false;
    p.surfacePreset = preset;
    syncActivePlanetState(p);
    this.saveNow();
    return true;
  }

  public setPlanetGravity(gravityY: number): void {
    const p = this.getActivePlanet();
    const prev = p.gravityY;
    const next = Math.round(Math.max(-35, Math.min(-0.2, gravityY)) * 100) / 100;
    if (Math.abs(prev - next) < 0.001) return;
    this.commands.execute({ label: 'gravity', execute: () => { p.gravityY = next; this.saveNow(); }, undo: () => { p.gravityY = prev; this.saveNow(); } });
  }

  public setSpawnPoint(pos: Vec3Op): void {
    const id = this.bundle.activePlanetId;
    const prev = { ...this.getActiveSpawn() };
    const next: Vec3Op = { x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10, z: Math.round(pos.z * 10) / 10 };
    this.commands.execute({ label: 'spawn', execute: () => { this.bundle.spawnByPlanet[id] = next; this.saveNow(); }, undo: () => { this.bundle.spawnByPlanet[id] = prev; this.saveNow(); } });
  }

  public updateWaterStyle(patch: Partial<WaterStyleConfig>): void { Object.assign(activeWater.style, patch); bumpCreatorWaterRev(); this.saveNow(); }
  public applyBrushLive(kind: 'raise' | 'dig' | 'flatten' | 'smooth' | 'biome', x: number, z: number, radius: number, strength: number, softness: number, targetY: number | null, surface: CreatorSurfaceKind, baseHeightFn: (wx: number, wz: number) => number, backup: Map<string, CellBackupEntry>): void {
    activeGrid.applyBrush(kind, x, z, radius, strength, softness, targetY, surface, baseHeightFn, backup);
  }
  public pourWaterLive(x: number, z: number, radius: number, strength: number, drain: boolean, groundFn: (wx: number, wz: number) => number, backup: Map<string, WaterBackupEntry>): void {
    if (drain) activeWater.drainAt(x, z, radius, strength, groundFn, backup);
    else activeWater.pourAt(x, z, radius, strength, groundFn, backup);
    bumpCreatorWaterRev();
  }
  public paintFoliageLive(x: number, z: number, radius: number, species: PaintedTreeSpecies, density: number, erase: boolean, groundFn: (wx: number, wz: number) => number, isWetFn: (wx: number, wz: number, gy: number) => boolean, backup: Map<string, FoliageBackupEntry>): void {
    activeFoliage.paintAt(x, z, radius, species, density, erase, groundFn, isWetFn, backup);
  }
  public hasCopiedArea(): boolean { return this.copiedStamp !== null && this.copiedStamp.cells.length > 0; }
  public getCopiedRadius(): number { return this.copiedStamp?.radius ?? 0; }
  public copyArea(x: number, z: number, radius: number, baseHeightFn: (wx: number, wz: number) => number): number {
    this.copiedStamp = activeGrid.copyRegion(x, z, radius, baseHeightFn);
    return this.copiedStamp.cells.length;
  }
  public pasteArea(x: number, z: number, softness: number, baseHeightFn: (wx: number, wz: number) => number, onDirty: (minX: number, minZ: number, maxX: number, maxZ: number) => void): boolean {
    if (!this.copiedStamp) return false;
    const backup = new Map<string, CellBackupEntry>();
    activeGrid.pasteRegion(this.copiedStamp, x, z, softness, baseHeightFn, backup);
    this.commitStrokeBackup(backup, onDirty);
    return true;
  }

  public commitStrokeBackup(backup: Map<string, CellBackupEntry>, onDirty: (minX: number, minZ: number, maxX: number, maxZ: number) => void): void {
    if (backup.size === 0) return;
    const entries = Array.from(backup.values());
    let minGx = Infinity, minGz = Infinity, maxGx = -Infinity, maxGz = -Infinity;
    for (const e of entries) { minGx = Math.min(minGx, e.gx); minGz = Math.min(minGz, e.gz); maxGx = Math.max(maxGx, e.gx); maxGz = Math.max(maxGz, e.gz); }
    const minX = minGx * GRID_STEP_M - 4, minZ = minGz * GRID_STEP_M - 4, maxX = maxGx * GRID_STEP_M + 4, maxZ = maxGz * GRID_STEP_M + 4;
    this.commands.execute({
      label: 'brush_stroke',
      execute: () => { for (const e of entries) activeGrid.setCell(e.gx, e.gz, e.nextH, e.nextB); this.saveNow(); onDirty(minX, minZ, maxX, maxZ); },
      undo: () => { for (const e of entries) activeGrid.setCell(e.gx, e.gz, e.prevH, e.prevB); this.saveNow(); onDirty(minX, minZ, maxX, maxZ); }
    });
  }

  public commitWaterBackup(backup: Map<string, WaterBackupEntry>, onDirty: (minX: number, minZ: number, maxX: number, maxZ: number) => void): void {
    if (backup.size === 0) return;
    const entries = Array.from(backup.values());
    let minGx = Infinity, minGz = Infinity, maxGx = -Infinity, maxGz = -Infinity;
    for (const e of entries) { minGx = Math.min(minGx, e.gx); minGz = Math.min(minGz, e.gz); maxGx = Math.max(maxGx, e.gx); maxGz = Math.max(maxGz, e.gz); }
    const minX = minGx * WATER_STEP_M - 4, minZ = minGz * WATER_STEP_M - 4, maxX = maxGx * WATER_STEP_M + 4, maxZ = maxGz * WATER_STEP_M + 4;
    this.commands.execute({
      label: 'water_stroke',
      execute: () => { for (const e of entries) activeWater.setCell(e.gx, e.gz, e.nextY, e.nextFx, e.nextFz); bumpCreatorWaterRev(); this.saveNow(); onDirty(minX, minZ, maxX, maxZ); },
      undo: () => { for (const e of entries) activeWater.setCell(e.gx, e.gz, e.prevY, e.prevFx, e.prevFz); bumpCreatorWaterRev(); this.saveNow(); onDirty(minX, minZ, maxX, maxZ); }
    });
  }

  public commitFoliageBackup(backup: Map<string, FoliageBackupEntry>, onDirty: (minX: number, minZ: number, maxX: number, maxZ: number) => void): void {
    if (backup.size === 0) return;
    const entries = Array.from(backup.values());
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const e of entries) { const c = e.next ?? e.prev; if (c) { minX = Math.min(minX, c.x - 8); minZ = Math.min(minZ, c.z - 8); maxX = Math.max(maxX, c.x + 8); maxZ = Math.max(maxZ, c.z + 8); } }
    this.commands.execute({
      label: 'foliage_stroke',
      execute: () => { for (const e of entries) activeFoliage.setCellByKey(e.key, e.next); this.saveNow(); onDirty(minX, minZ, maxX, maxZ); },
      undo: () => { for (const e of entries) activeFoliage.setCellByKey(e.key, e.prev); this.saveNow(); onDirty(minX, minZ, maxX, maxZ); }
    });
  }

  public clearWaterOnly(planetId = this.bundle.activePlanetId): boolean {
    if (planetId === this.bundle.activePlanetId) {
      if (!activeWater.hasAnyWater()) return false;
      const prevW = activeWater.serialize();
      this.commands.execute({ label: 'clear_water', execute: () => { activeWater.clear(); bumpCreatorWaterRev(); this.saveNow(); }, undo: () => { activeWater.deserialize(prevW); bumpCreatorWaterRev(); this.saveNow(); } });
      return true;
    }
    const pk = this.bundle.packedByPlanet[planetId];
    if (!pk?.water) return false;
    delete pk.water; delete pk.waterStyle;
    this.saveNow();
    return true;
  }

  public clearFoliageOnly(): boolean {
    if (activeFoliage.getCount() === 0) return false;
    const prevF = activeFoliage.getAllCells();
    this.commands.execute({ label: 'clear_foliage', execute: () => { activeFoliage.clear(); this.saveNow(); }, undo: () => { activeFoliage.setAllCells(prevF); this.saveNow(); } });
    return true;
  }

  public clearActiveTerrain(makeFlat = false, planetId = this.bundle.activePlanetId): boolean {
    if (planetId !== this.bundle.activePlanetId) {
      const p = this.bundle.planets.find((x) => x.id === planetId);
      if (!p) return false;
      const pk = this.bundle.packedByPlanet[planetId];
      const has = Boolean(pk?.terrain || pk?.water || pk?.foliage || (makeFlat && p.blankBase && p.surfacePreset !== 'flat'));
      if (!has) return false;
      this.bundle.packedByPlanet[planetId] = {};
      if (makeFlat && p.blankBase) p.surfacePreset = 'flat';
      this.saveNow();
      return true;
    }
    const prevT = activeGrid.serialize(), prevW = activeWater.serialize(), prevF = activeFoliage.serialize();
    const prevTags = serializeActiveTags(), prevSpawns = serializeActiveSpawns(), prevHashes = serializeAppliedAiHashes();
    const p = this.getActivePlanet();
    const prevPreset = p.surfacePreset ?? 'rolling';
    if (prevT.cells.length === 0 && prevW.cells.length === 0 && prevF.items.length === 0 && !prevTags?.length && !prevSpawns && (!makeFlat || !p.blankBase || prevPreset === 'flat')) return false;
    this.commands.execute({
      label: 'clear_terrain',
      execute: () => {
        activeGrid.clear(); activeWater.clear(); activeFoliage.clear();
        if (makeFlat) { clearActiveTags(); clearActiveSpawns(); clearAppliedAiHashes(); if (p.blankBase) p.surfacePreset = 'flat'; }
        syncActivePlanetState(p); this.saveNow();
      },
      undo: () => {
        activeGrid.deserialize(prevT); activeWater.deserialize(prevW); activeFoliage.deserialize(prevF);
        if (makeFlat) { deserializeActiveTags(prevTags); deserializeActiveSpawns(prevSpawns); deserializeAppliedAiHashes(prevHashes); if (p.blankBase) p.surfacePreset = prevPreset; }
        syncActivePlanetState(p); this.saveNow();
      }
    });
    return true;
  }

  public getExportByteSize(): number { this.saveNow(); return JSON.stringify(this.bundle).length; }
  public exportBundleJson(): string { this.saveNow(); return JSON.stringify(this.bundle, null, 2); }
  public exportAiSummary(): string {
    return buildAiGameSpecMarkdown();
  }

  public exportWorldStateSummary(player?: AiPlayerContext, timeHours = 11.5): string {
    return buildCompactWorldStateJson(
      this.getActivePlanet(), this.getActiveSpawn(), activeGrid, activeWater, activeFoliage,
      this.bundle.planets, getActiveTagsList(), getActiveSpawnsSnapshot(), player, timeHours
    );
  }

  public applyAiOpsJson(
    raw: string,
    baseFn: (wx: number, wz: number) => number,
    fullFn: (wx: number, wz: number) => number,
    playerInfo: AiPlayerContext,
    timeHours: number,
    handlers: {
      onPlanetMutated: (reloadAll: boolean) => void;
      onSetTimeHours: (hours: number) => void;
      onSpawnOp: (op: AiSpawnOp) => number;
      onClearSpawns: () => void;
      onDirtyRect: (minX: number, minZ: number, maxX: number, maxZ: number) => void;
    },
    force = false
  ): AiOpsApplyResult {
    const res = applyCompactWorldOverrideOps(raw, {
      force,
      isHashApplied: hasAppliedAiHash,
      onRecordHash: recordAppliedAiHash,
      terrain: activeGrid, water: activeWater, foliage: activeFoliage, baseHeightFn: baseFn, fullGroundFn: fullFn,
      activePlanet: () => this.getActivePlanet(),
      allPlanets: this.bundle.planets,
      activeSpawn: this.getActiveSpawn(),
      playerPos: { x: playerInfo.x, y: playerInfo.y, z: playerInfo.z },
      playerInfo,
      timeHours,
      onAddPlanet: (p) => { if (!this.bundle.planets.some((x) => x.id === p.id)) { ensurePlanetSpaces([p]); this.bundle.planets.push(p); this.bundle.packedByPlanet[p.id] = {}; this.bundle.spawnByPlanet[p.id] = { x: 0, y: 0, z: 0 }; } },
      onSwitchPlanet: (id) => { this.setActivePlanet(id); },
      onPlanetMutated: (reloadAll) => { syncActivePlanetState(this.getActivePlanet()); this.saveNow(); handlers.onPlanetMutated(reloadAll); },
      onSetTimeHours: handlers.onSetTimeHours,
      onSetSpawn: (pos) => { this.bundle.spawnByPlanet[this.bundle.activePlanetId] = pos; },
      onSpawnOp: handlers.onSpawnOp,
      onClearKind: (kind) => {
        if (kind === 'all' || kind === 'terrain') activeGrid.clear();
        if (kind === 'all' || kind === 'water') activeWater.clear();
        if (kind === 'all' || kind === 'trees') activeFoliage.clear();
        if (kind === 'all' || kind === 'tags') clearActiveTags();
        if (kind === 'all' || kind === 'spawns') { clearActiveSpawns(); handlers.onClearSpawns(); }
        if (kind === 'all') clearAppliedAiHashes();
        bumpCreatorWaterRev();
      },
      onDirtyRect: (minX, minZ, maxX, maxZ) => { bumpCreatorWaterRev(); this.saveNow(); handlers.onDirtyRect(minX, minZ, maxX, maxZ); }
    });
    if (res.ok && !res.askResultJson) { bumpCreatorWaterRev(); this.saveNow(); }
    return res;
  }
}
