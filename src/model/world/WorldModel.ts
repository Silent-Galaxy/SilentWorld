import { EventBus } from '../../core/EventBus.ts';
import { ExplorerModel, type ExplorerInput } from '../entities/ExplorerModel.ts';
import type { ExplorerObstacleEnv } from '../entities/ExplorerObstacles.ts';
import { HelicopterModel } from '../entities/helicopter/HelicopterModel.ts';
import { HorseModel } from '../entities/horse/HorseModel.ts';
import { HorseShelterScheduler } from '../entities/horse/HorseShelterScheduler.ts';
import { VehicleModel } from '../entities/vehicle/VehicleModel.ts';
import { IRANIAN_CAR_PRESETS } from '../entities/vehicle/IranianCarPresets.ts';
import { createHandlingForProfile, type HandlingProfileId, type VehicleHandlingConfig } from '../entities/vehicle/VehicleHandling.ts';
import type { CarPresetId } from '../entities/vehicle/VehicleTypes.ts';
import { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import { loadCustomSpawns, saveCustomSpawns, type CustomSpawnsData, type SpawnableAnimalKind } from './CustomSpawnStore.ts';
import { clearCustomSpawnsOp, removeVehicleOp, spawnAnimalOp, spawnVehicleOp, summonHorseOp } from './WorldCustomSpawnOps.ts';
import { INITIAL_HELI_SPAWN, INITIAL_HORSES, INITIAL_VEHICLES } from './data/InitialVehicles.ts';
import { sampleWorldGroundHeight } from './data/MilitaryBaseLayout.ts';
import { PLAYER_SKIN_CATALOG, type PlayerSkinId } from './data/WardrobeConfig.ts';
import { HorseCarrotBehavior } from './HorseCarrotBehavior.ts';
import { HorseWasteTracker } from './HorseWasteTracker.ts';
import { StableHerdModel } from './StableHerdModel.ts';
import { ZooHerdModel } from './ZooHerdModel.ts';
import { BROOM_STAND_POS } from './data/StableLayout.ts';
import { TrafficAndNpcModel, type NpcCarSnapshot, type NpcPersonSnapshot } from './TrafficAndNpcModel.ts';
import { WorldCameraRig } from './WorldCameraRig.ts';
import { WorldChunkStreamer } from './WorldChunkStreamer.ts';
import type { TimeOfDay } from './WorldConfig.ts';
import { teleportExplorerOp, togglePlayerMount, type MountStateRefs } from './WorldMountHelpers.ts';
import { buildWorldSnapshot } from './WorldSnapshotBuilder.ts';
import { WorldTimeController } from './WorldTimeController.ts';
import type { MountKind, WorldEvents, WorldSnapshot } from './WorldTypes.ts';
import { CreatorTerrainStore } from '../creator/CreatorTerrainStore.ts';
import type { FoliageBackupEntry, PaintedTreeSpecies } from '../creator/CreatorFoliageGrid.ts';
import type { CellBackupEntry } from '../creator/CreatorTerrainGrid.ts';
import type { WaterBackupEntry, WaterStyleConfig } from '../creator/CreatorWaterGrid.ts';
import { getActiveCreatorWaterRev } from '../creator/CreatorWorldState.ts';
import {
  addBlankAnimalSpawn, getBlankAnimalSpawns, getBlankHorseSpawns, getBlankNpcSnapshots,
  getBlankVehicleSpawns, hasBlankNpcs, removeBlankAnimalSpawn, tickBlankNpcs
} from '../creator/CreatorTagsAndSpawns.ts';
import { applyAiSpawnToWorld } from '../creator/WorldAiSpawnHelper.ts';
import type { CreatorSurfaceKind, PlanetDef, PlanetSurfacePreset } from '../creator/WorldOverrideOps.ts';
import { sampleBaseTerrainHeight, sampleTerrain, sampleTerrainHeight } from './TerrainSampler.ts';
import { sampleWaterAt } from './WaterZones.ts';

export type { MountKind, WorldEvents, WorldSnapshot };

export class WorldModel {
  public readonly events = new EventBus<WorldEvents>();
  public readonly physics = new PhysicsWorld();
  public readonly explorer = new ExplorerModel();
  public readonly vehicles: VehicleModel[] = [];
  public readonly helicopter: HelicopterModel;
  public readonly horses: HorseModel[] = [];
  public readonly creator: CreatorTerrainStore;

  private readonly chunkStreamer: WorldChunkStreamer;
  private readonly timeCtrl = new WorldTimeController();
  private readonly cameraRig = new WorldCameraRig();
  private readonly mountState: MountStateRefs = { activeCarId: null, inHeli: false, activeHorseId: null };
  private thirdPersonFoot = true;
  private readonly explorerEnv: ExplorerObstacleEnv;
  private playerSkinId: PlayerSkinId = 'explorer';
  private readonly trafficAndNpcs = new TrafficAndNpcModel();
  private readonly carrotBehavior = new HorseCarrotBehavior();
  private readonly wasteTracker = new HorseWasteTracker();
  private readonly stableHerd = new StableHerdModel();
  private readonly zooHerd = new ZooHerdModel();
  private readonly horseShelter = new HorseShelterScheduler();
  private horseSnapsCache: ReturnType<HorseModel['getSnapshot']>[] = [];
  private readonly vehicleSnapsCache: ReturnType<VehicleModel['getSnapshot']>[] = [];
  private readonly explorerInputScratch = {} as { -readonly [K in keyof ExplorerInput]: ExplorerInput[K] };
  private readonly trafficObstacles: { readonly x: number; readonly z: number }[] = [];
  private readonly customSpawns: CustomSpawnsData;
  private spawnCounter = 1;
  private npcCarsSnap: readonly NpcCarSnapshot[] = [];
  private npcHumansSnap: readonly NpcPersonSnapshot[] = [];
  private npcCarrotSnap: WorldSnapshot['carrot'] = null;
  private broomSnap: WorldSnapshot['broom'] = { x: BROOM_STAND_POS.x, z: BROOM_STAND_POS.z, holderNpcId: null, active: false };
  private lastStepDt = 1 / 60;
  private crowdBudget = 1.0;
  private crowdAccumDt = 0;
  private creatorDetached = false;
  private readonly creatorCamPos = { x: 0, y: 26, z: 36 };
  private readonly creatorVel = { x: 0, y: 0, z: 0 };
  private readonly preSpaceCamPos = { x: 0, y: 26, z: 36 };
  private focusedSpacePlanetId = 'planet_blank_1';
  private readonly blankVisibleHorses = new Set<string>();
  private readonly blankVisibleVehicles = new Set<string>();
  private readonly mergedNpcsScratch: NpcPersonSnapshot[] = [];

  constructor(studioMode = false) {
    this.creator = new CreatorTerrainStore(studioMode);
    this.focusedSpacePlanetId = this.creator.getActivePlanet().id;
    this.customSpawns = loadCustomSpawns();
    for (const def of INITIAL_VEHICLES) {
      this.vehicles.push(new VehicleModel(this.physics, def.id, def.presetId, def.x, def.z, def.yaw));
    }
    for (const cv of this.customSpawns.vehicles) {
      this.vehicles.push(new VehicleModel(this.physics, cv.id, cv.presetId, cv.x, cv.z, cv.yaw));
    }
    this.helicopter = new HelicopterModel(this.physics, INITIAL_HELI_SPAWN.id, INITIAL_HELI_SPAWN.x, INITIAL_HELI_SPAWN.z, INITIAL_HELI_SPAWN.yaw, INITIAL_HELI_SPAWN.y);
    for (let i = 0; i < INITIAL_HORSES.length; i++) {
      const def = INITIAL_HORSES[i];
      const hx = i === 0 && this.customSpawns.horse ? this.customSpawns.horse.x : def.x;
      const hz = i === 0 && this.customSpawns.horse ? this.customSpawns.horse.z : def.z;
      const hy = sampleWorldGroundHeight(hx, hz);
      const hyaw = i === 0 && this.customSpawns.horse ? this.customSpawns.horse.yaw : def.yaw;
      this.horses.push(new HorseModel(this.physics, def.id, def.nameFa, def.nameEn, hx, hy, hz, hyaw, def.variant, def.seed));
    }
    this.horseShelter.initRoster(this.horses);
    this.chunkStreamer = new WorldChunkStreamer(this.physics, this.events);
    this.explorerEnv = {
      chunks: this.chunkStreamer.loaded,
      vehicles: this.vehicles,
      horse: this.horses[0],
      horses: this.horses,
      helicopter: this.helicopter
    };
    this.refreshTrafficObstacles();
  }

  public get horse(): HorseModel {
    return this.horses.find((h) => h.id === this.mountState.activeHorseId) ?? this.horses[0];
  }

  private refreshTrafficObstacles(): void {
    this.trafficObstacles.length = 0;
    this.trafficObstacles.push(...this.vehicles, ...this.horses, this.helicopter);
  }

  public init(): void {
    const planet = this.creator.getActivePlanet();
    this.physics.setGravity(planet.gravityY);
    this.physics.setEarthStructuresEnabled(!planet.blankBase);
    const sp = this.creator.getActiveSpawn();
    if (planet.blankBase) {
      this.explorer.setPosition(sp.x, sp.y + 0.5, sp.z);
    }
    this.chunkStreamer.sync(this.explorer.state.x, this.explorer.state.z, true);
    this.syncPlanetSpawnedEntities();
    this.events.emit('time:changed', this.timeCtrl.bucket);
  }

  public isBlankPlanet(): boolean {
    return this.creator.getActivePlanet().blankBase;
  }

  public applyPlanetSettingsAndReload(resetCamera = true): void {
    const planet = this.creator.getActivePlanet();
    this.cameraRig.spaceViewActive = false;
    this.physics.setGravity(planet.gravityY);
    this.physics.setEarthStructuresEnabled(!planet.blankBase);
    this.chunkStreamer.reloadAllLoadedChunks();
    this.syncPlanetSpawnedEntities();
    if (resetCamera) {
      const sp = this.creator.getActiveSpawn();
      const gY = sampleWorldGroundHeight(sp.x, sp.z);
      this.creatorCamPos.x = sp.x;
      this.creatorCamPos.y = Math.max(gY + 24, sp.y + 24);
      this.creatorCamPos.z = sp.z + 32;
      this.cameraRig.pitch = -0.52;
      this.cameraRig.yaw = 0;
      this.teleportTo(sp.x, sp.z);
    }
    this.events.emit('terrain:reset', undefined);
  }

  public clearActiveWater(): boolean {
    if (!this.creator.clearWaterOnly()) return false;
    this.events.emit('terrain:reset', undefined);
    return true;
  }

  public clearActiveFoliage(): boolean {
    if (!this.creator.clearFoliageOnly()) return false;
    this.chunkStreamer.reloadAllLoadedChunks();
    this.events.emit('terrain:reset', undefined);
    return true;
  }

  public resetActivePlanetEdits(makeFlat: boolean, targetId?: string): boolean {
    const pid = targetId ?? this.creator.getActivePlanet().id;
    if (!this.creator.clearActiveTerrain(makeFlat, pid)) return false;
    if (pid === this.creator.getActivePlanet().id && !this.cameraRig.spaceViewActive) this.applyPlanetSettingsAndReload(false);
    return true;
  }

  public clearWaterOnPlanet(targetId?: string): boolean {
    const pid = targetId ?? this.creator.getActivePlanet().id;
    if (!this.creator.clearWaterOnly(pid)) return false;
    if (pid === this.creator.getActivePlanet().id) this.events.emit('terrain:reset', undefined);
    return true;
  }

  public deleteCustomPlanet(planetId: string): boolean {
    const wasActive = this.creator.getActivePlanet().id === planetId;
    if (!this.creator.deletePlanet(planetId)) return false;
    if (this.focusedSpacePlanetId === planetId) this.focusedSpacePlanetId = this.creator.getActivePlanet().id;
    if (wasActive && !this.cameraRig.spaceViewActive) this.applyPlanetSettingsAndReload(true);
    return true;
  }

  public clonePlanetInSpace(sourceId: string): PlanetDef | null {
    const copy = this.creator.clonePlanet(sourceId);
    if (!copy) return null;
    if (this.cameraRig.spaceViewActive) this.focusPlanetInSpace(copy.id);
    else this.switchPlanet(copy.id);
    return copy;
  }

  public importEarthTerrainToPlanet(targetId?: string): { targetPlanetId: string; createdClone: boolean } {
    const res = this.creator.applyPresetToPlanet(targetId ?? this.creator.getActivePlanet().id, 'earth_terrain');
    if (res.createdClone) {
      if (this.cameraRig.spaceViewActive) this.focusPlanetInSpace(res.targetPlanetId);
      else this.switchPlanet(res.targetPlanetId);
    } else if (res.targetPlanetId === this.creator.getActivePlanet().id && !this.cameraRig.spaceViewActive) {
      this.applyPlanetSettingsAndReload(false);
    }
    return res;
  }

  public setDefaultStudioPlanet(planetId: string): boolean {
    return this.creator.setDefaultStudioPlanet(planetId);
  }

  public getFocusedSpacePlanetId(): string {
    return this.focusedSpacePlanetId;
  }

  public switchPlanet(planetId: string): boolean {
    if (!this.creator.setActivePlanet(planetId)) return false;
    this.focusedSpacePlanetId = planetId;
    this.applyPlanetSettingsAndReload();
    return true;
  }

  public addPlanetInSpace(name: string, skyHex: string, gravityY: number, blankBase: boolean, distanceM: number, globeRadius: number, surfacePreset: PlanetSurfacePreset = 'rolling'): PlanetDef {
    return this.creator.addPlanet(name, skyHex, gravityY, blankBase, distanceM, globeRadius, surfacePreset);
  }

  public setPlanetSurfacePreset(preset: PlanetSurfacePreset): boolean {
    if (!this.creator.setPlanetSurfacePreset(preset)) return false;
    this.applyPlanetSettingsAndReload();
    return true;
  }

  public focusPlanetInSpace(planetId: string): boolean {
    const p = this.creator.getPlanets().find((x) => x.id === planetId);
    if (!p?.space) return false;
    this.focusedSpacePlanetId = planetId;
    this.creatorDetached = true;
    this.cameraRig.spaceViewActive = true;
    this.creatorCamPos.x = p.space.x;
    this.creatorCamPos.y = p.space.y + p.space.globeRadius * 2.1 + 190;
    this.creatorCamPos.z = p.space.z + p.space.globeRadius * 3.8 + 340;
    this.cameraRig.yaw = 0;
    this.cameraRig.pitch = -0.44;
    return true;
  }

  public isCreatorDetached(): boolean {
    return this.creatorDetached;
  }

  public setCreatorDetached(detached: boolean): void {
    if (this.creatorDetached === detached) return;
    this.creatorDetached = detached;
    if (detached) {
      const s = this.explorer.state;
      this.creatorCamPos.x = s.x;
      this.creatorCamPos.y = Math.max(sampleWorldGroundHeight(s.x, s.z) + 22, s.y + 20);
      this.creatorCamPos.z = s.z + 28;
      this.cameraRig.pitch = -0.48;
    } else {
      this.cameraRig.spaceViewActive = false;
      const gY = sampleWorldGroundHeight(this.creatorCamPos.x, this.creatorCamPos.z);
      this.explorer.setFlying(false);
      this.explorer.setPosition(this.creatorCamPos.x, Math.max(gY + 0.5, 0), this.creatorCamPos.z);
      this.chunkStreamer.sync(this.creatorCamPos.x, this.creatorCamPos.z, true);
    }
  }

  public setPlanetGravity(gravityY: number): void {
    this.creator.setPlanetGravity(gravityY);
    this.physics.setGravity(this.creator.getActivePlanet().gravityY);
  }

  public setCreatorSpawn(x: number, y: number, z: number): void {
    this.creator.setSpawnPoint({ x, y, z });
  }

  public adjustCreatorZoom(deltaY: number): void {
    if (!this.creatorDetached) {
      this.cameraRig.adjustCreatorZoom(deltaY);
      return;
    }
    const step = (this.cameraRig.spaceViewActive ? 110 : 8) * (deltaY < 0 ? 1 : -1);
    const cy = Math.cos(this.cameraRig.pitch);
    const fx = -Math.sin(this.cameraRig.yaw) * cy;
    const fy = Math.sin(this.cameraRig.pitch);
    const fz = -Math.cos(this.cameraRig.yaw) * cy;
    this.creatorCamPos.x += fx * step;
    this.creatorCamPos.y += fy * step;
    this.creatorCamPos.z += fz * step;
    if (!this.cameraRig.spaceViewActive) {
      const gY = sampleWorldGroundHeight(this.creatorCamPos.x, this.creatorCamPos.z);
      this.creatorCamPos.y = Math.max(gY + 1.5, this.creatorCamPos.y);
    }
  }

  public isSpaceView(): boolean {
    return this.cameraRig.spaceViewActive;
  }

  public toggleSpaceOrbit(force?: boolean): boolean {
    const next = force ?? !this.cameraRig.spaceViewActive;
    if (next === this.cameraRig.spaceViewActive) return next;
    if (next) {
      this.creatorDetached = true;
      this.preSpaceCamPos.x = this.creatorCamPos.x;
      this.preSpaceCamPos.y = this.creatorCamPos.y;
      this.preSpaceCamPos.z = this.creatorCamPos.z;
      this.focusedSpacePlanetId = this.creator.getActivePlanet().id;
      const sp = this.creator.getActivePlanet().space ?? { x: 0, y: 1400, z: 0, globeRadius: 140 };
      this.creatorCamPos.x = sp.x;
      this.creatorCamPos.y = sp.y + 560;
      this.creatorCamPos.z = sp.z + 1150;
      this.cameraRig.spaceViewActive = true;
      this.cameraRig.yaw = 0;
      this.cameraRig.pitch = -0.42;
    } else {
      this.cameraRig.spaceViewActive = false;
      this.creatorCamPos.x = this.preSpaceCamPos.x;
      this.creatorCamPos.y = Math.max(sampleWorldGroundHeight(this.preSpaceCamPos.x, this.preSpaceCamPos.z) + 18, this.preSpaceCamPos.y);
      this.creatorCamPos.z = this.preSpaceCamPos.z;
      this.cameraRig.pitch = -0.45;
    }
    return next;
  }

  public copyCreatorArea(x: number, z: number, radius: number): number {
    return this.creator.copyArea(x, z, radius, sampleBaseTerrainHeight);
  }

  public pasteCreatorArea(x: number, z: number, softness: number): boolean {
    return this.creator.pasteArea(x, z, softness, sampleBaseTerrainHeight, (minX, minZ, maxX, maxZ) => {
      this.chunkStreamer.refreshChunksInRect(minX, minZ, maxX, maxZ, true);
      this.events.emit('terrain:dirty', { minX, minZ, maxX, maxZ });
    });
  }

  public applyTerrainBrushLive(
    kind: 'raise' | 'dig' | 'flatten' | 'smooth' | 'biome',
    x: number,
    z: number,
    radius: number,
    strength: number,
    softness: number,
    targetY: number | null,
    surface: CreatorSurfaceKind,
    backup: Map<string, CellBackupEntry>
  ): void {
    this.creator.applyBrushLive(kind, x, z, radius, strength, softness, targetY, surface, sampleBaseTerrainHeight, backup);
    this.chunkStreamer.refreshChunksInRect(x - radius - 4, z - radius - 4, x + radius + 4, z + radius + 4, false);
  }

  public finalizeTerrainStroke(backup: Map<string, CellBackupEntry>): void {
    this.creator.commitStrokeBackup(backup, (minX, minZ, maxX, maxZ) => {
      this.chunkStreamer.refreshChunksInRect(minX, minZ, maxX, maxZ, true);
      this.events.emit('terrain:dirty', { minX, minZ, maxX, maxZ });
    });
  }

  public pourWaterLive(x: number, z: number, radius: number, strength: number, drain: boolean, backup: Map<string, WaterBackupEntry>): void {
    this.creator.pourWaterLive(x, z, radius, strength, drain, sampleTerrainHeight, backup);
  }

  public finalizeWaterStroke(backup: Map<string, WaterBackupEntry>): void {
    this.creator.commitWaterBackup(backup, (minX, minZ, maxX, maxZ) => {
      this.events.emit('terrain:dirty', { minX, minZ, maxX, maxZ });
    });
  }

  public paintFoliageLive(x: number, z: number, radius: number, species: PaintedTreeSpecies, density: number, erase: boolean, backup: Map<string, FoliageBackupEntry>): void {
    this.creator.paintFoliageLive(
      x,
      z,
      radius,
      species,
      density,
      erase,
      sampleTerrainHeight,
      (wx, wz, gy) => sampleWaterAt(wx, wz, gy).depth > 0.08,
      backup
    );
  }

  public finalizeFoliageStroke(backup: Map<string, FoliageBackupEntry>): void {
    this.creator.commitFoliageBackup(backup, (minX, minZ, maxX, maxZ) => {
      this.chunkStreamer.refreshChunksInRect(minX, minZ, maxX, maxZ, true);
      this.events.emit('terrain:dirty', { minX, minZ, maxX, maxZ });
    });
  }

  public setWaterStyle(patch: Partial<WaterStyleConfig>): void {
    this.creator.updateWaterStyle(patch);
  }

  private syncPlanetSpawnedEntities(): void {
    this.blankVisibleVehicles.clear();
    this.blankVisibleHorses.clear();
    if (!this.isBlankPlanet()) return;
    for (const sv of getBlankVehicleSpawns()) {
      if (!this.vehicles.some((v) => v.id === sv.id)) {
        this.vehicles.push(new VehicleModel(this.physics, sv.id, sv.presetId, sv.x, sv.z, sv.yaw));
      }
      this.blankVisibleVehicles.add(sv.id);
    }
    for (const sh of getBlankHorseSpawns()) {
      const horse = this.horses.find((h) => h.id === sh.id) ?? this.horses[0];
      if (horse) {
        horse.placeAt(sh.x, sh.z, sh.yaw);
        this.blankVisibleHorses.add(horse.id);
      }
    }
    this.refreshTrafficObstacles();
  }

  public applyAiOpsJson(raw: string, force = false): import('../creator/AiPatchExporter.ts').AiOpsApplyResult {
    const px = this.creatorDetached ? this.creatorCamPos.x : this.explorer.state.x;
    const py = this.creatorDetached ? this.creatorCamPos.y : this.explorer.state.y;
    const pz = this.creatorDetached ? this.creatorCamPos.z : this.explorer.state.z;
    const ts = sampleTerrain(px, pz);
    const pInfo = { x: px, y: py, z: pz, yaw: this.cameraRig.yaw, surface: ts.surface, zoneId: ts.zoneId };
    const res = this.creator.applyAiOpsJson(raw, sampleBaseTerrainHeight, sampleTerrainHeight, pInfo, this.timeCtrl.timeHours, {
      onPlanetMutated: (reloadAll) => {
        const p = this.creator.getActivePlanet();
        this.physics.setGravity(p.gravityY);
        this.physics.setEarthStructuresEnabled(!p.blankBase);
        if (reloadAll) {
          this.syncPlanetSpawnedEntities();
          this.chunkStreamer.reloadAllLoadedChunks();
        }
        this.events.emit('terrain:reset', undefined);
      },
      onSetTimeHours: (h) => this.setTimeHours(h),
      onSpawnOp: (op) => {
        const n = applyAiSpawnToWorld(op, {
          isBlank: this.isBlankPlanet(),
          playerX: px, playerZ: pz,
          physics: this.physics, vehicles: this.vehicles, horses: this.horses,
          customSpawns: this.customSpawns,
          blankVisibleHorses: this.blankVisibleHorses,
          blankVisibleVehicles: this.blankVisibleVehicles,
          nextSeq: () => this.spawnCounter++
        });
        if (n > 0) this.refreshTrafficObstacles();
        return n;
      },
      onClearSpawns: () => {
        this.blankVisibleHorses.clear();
        this.blankVisibleVehicles.clear();
      },
      onDirtyRect: (minX, minZ, maxX, maxZ) => {
        this.chunkStreamer.refreshChunksInRect(minX, minZ, maxX, maxZ, true);
        this.events.emit('terrain:dirty', { minX, minZ, maxX, maxZ });
      }
    }, force);
    if (res.ok && !res.askResultJson && res.focusPos) {
      const fx = Math.max(-2030, Math.min(2030, res.focusPos.x));
      const fz = Math.max(-2030, Math.min(2030, res.focusPos.z));
      if (Math.hypot(fx - px, fz - pz) > (res.explicitFocus ? 10 : 45)) {
        this.teleportTo(fx, fz);
        if (this.creatorDetached) {
          const gy = sampleWorldGroundHeight(fx, fz);
          this.creatorCamPos.x = fx;
          this.creatorCamPos.y = Math.max(gy + 22, 8);
          this.creatorCamPos.z = Math.min(2035, fz + 30);
          this.creatorVel.x = 0; this.creatorVel.y = 0; this.creatorVel.z = 0;
          this.cameraRig.yaw = 0; this.cameraRig.pitch = -0.48;
        }
        this.events.emit('terrain:reset', undefined);
        return { ...res, teleportedTo: [Math.round(fx), Math.round(fz)] };
      }
    }
    return res;
  }

  public undoCreator(): boolean {
    const ok = this.creator.commands.undo();
    if (ok) {
      this.physics.setGravity(this.creator.getActivePlanet().gravityY);
      this.chunkStreamer.reloadAllLoadedChunks();
      this.events.emit('terrain:reset', undefined);
    }
    return ok;
  }

  public redoCreator(): boolean {
    const ok = this.creator.commands.redo();
    if (ok) {
      this.physics.setGravity(this.creator.getActivePlanet().gravityY);
      this.chunkStreamer.reloadAllLoadedChunks();
      this.events.emit('terrain:reset', undefined);
    }
    return ok;
  }

  public cycleTimeOfDay(): TimeOfDay {
    const res = this.timeCtrl.cyclePreset();
    if (res.changed) this.events.emit('time:changed', res.bucket);
    return res.bucket;
  }

  public setTimeHours(hours: number): void {
    if (this.timeCtrl.setTimeHours(hours)) {
      this.events.emit('time:changed', this.timeCtrl.bucket);
    }
  }

  public setTimeSpeedMultiplier(mult: number): void {
    this.timeCtrl.setTimeSpeedMultiplier(mult);
  }

  public setChunkStreamRadius(radius: number): void {
    this.chunkStreamer.setStreamRadius(radius, this.explorer.state.x, this.explorer.state.z);
  }

  public setCrowdBudget(budget: number): void {
    this.crowdBudget = budget;
  }

  public applyLookDelta(dYaw: number, dPitch: number): void {
    const mounted = Boolean(this.mountState.activeCarId || this.mountState.inHeli || this.mountState.activeHorseId);
    this.cameraRig.applyLookDelta(mounted, dYaw, dPitch);
  }

  public toggleCameraView(): void {
    this.thirdPersonFoot = !this.thirdPersonFoot;
  }

  public setThirdPerson(thirdPerson: boolean): void {
    this.thirdPersonFoot = thirdPerson;
  }

  public toggleFly(): boolean {
    return this.explorer.toggleFly();
  }

  public teleportTo(x: number, z: number): void {
    const pos = teleportExplorerOp(this.mountState, this.helicopter, this.horses, this.explorer, this.cameraRig, x, z);
    this.chunkStreamer.sync(pos.x, pos.z, true);
  }

  public getCustomSpawns(): CustomSpawnsData {
    return {
      vehicles: [...this.customSpawns.vehicles],
      animals: [...this.customSpawns.animals],
      horse: this.customSpawns.horse
    };
  }

  public spawnVehicleInFront(presetId: CarPresetId): void {
    const ax = this.creatorDetached ? this.creatorCamPos.x : this.explorer.state.x;
    const ay = this.creatorDetached ? sampleWorldGroundHeight(ax, this.creatorCamPos.z) : this.explorer.state.y;
    const az = this.creatorDetached ? this.creatorCamPos.z : this.explorer.state.z;
    const prevCount = this.vehicles.length;
    spawnVehicleOp(this.physics, this.vehicles, this.customSpawns, presetId, ax, ay, az, this.cameraRig.yaw, this.spawnCounter++);
    if (this.isBlankPlanet() && this.vehicles.length > prevCount) {
      this.blankVisibleVehicles.add(this.vehicles[this.vehicles.length - 1].id);
    }
    this.refreshTrafficObstacles();
  }

  public removeCustomVehicle(id: string): void {
    if (this.mountState.activeCarId === id) this.tryToggleEnterExit();
    removeVehicleOp(this.vehicles, this.customSpawns, id);
    this.refreshTrafficObstacles();
  }

  public summonHorseInFront(): void {
    const ax = this.creatorDetached ? this.creatorCamPos.x : this.explorer.state.x;
    const az = this.creatorDetached ? this.creatorCamPos.z : this.explorer.state.z;
    const ay = this.creatorDetached ? sampleWorldGroundHeight(ax, az) : this.explorer.state.y;
    summonHorseOp(this.horses, this.customSpawns, ax, ay, az, this.cameraRig.yaw);
    if (this.isBlankPlanet()) {
      const target = this.horses.find((h) => Math.hypot(h.x - ax, h.z - az) < 12) ?? this.horses[0];
      if (target) this.blankVisibleHorses.add(target.id);
    }
  }

  public spawnAnimalInFront(kind: SpawnableAnimalKind): void {
    const ax = this.creatorDetached ? this.creatorCamPos.x : this.explorer.state.x;
    const az = this.creatorDetached ? this.creatorCamPos.z : this.explorer.state.z;
    const ay = this.creatorDetached ? sampleWorldGroundHeight(ax, az) : this.explorer.state.y;
    if (this.isBlankPlanet()) {
      addBlankAnimalSpawn(
        `blank_ani_${Date.now()}_${this.spawnCounter++}`, kind,
        ax - Math.sin(this.cameraRig.yaw) * 4.5, az - Math.cos(this.cameraRig.yaw) * 4.5, this.cameraRig.yaw + Math.PI
      );
      this.creator.saveNow();
      return;
    }
    spawnAnimalOp(this.customSpawns, kind, ax, ay, az, this.cameraRig.yaw, this.spawnCounter++);
  }

  public removeCustomAnimal(id: string): void {
    if (this.isBlankPlanet()) {
      removeBlankAnimalSpawn(id);
      this.creator.saveNow();
      return;
    }
    this.customSpawns.animals = this.customSpawns.animals.filter((a) => a.id !== id);
    saveCustomSpawns(this.customSpawns);
  }

  public clearCustomSpawns(): void {
    if (this.mountState.activeCarId) this.tryToggleEnterExit();
    clearCustomSpawnsOp(this.vehicles, this.customSpawns);
    this.refreshTrafficObstacles();
  }

  public setPlayerSkin(skinId: PlayerSkinId): void {
    if (PLAYER_SKIN_CATALOG.some((s) => s.id === skinId)) this.playerSkinId = skinId;
  }

  public toggleHeadlights(): void {
    if (this.mountState.activeCarId) this.getActiveCar()?.toggleHeadlights();
    else if (this.mountState.inHeli) this.helicopter.toggleLights();
    else if (this.mountState.activeHorseId) this.horse.triggerRear();
    else this.carrotBehavior.triggerManualFeed(this.explorer.state, this.horses);
  }

  public resetActiveVehicle(): void {
    if (this.mountState.activeHorseId) this.horse.recoverUpright();
    else this.getActiveCar()?.recoverUpright();
  }

  public getActiveVehicleHandling(): { presetId: CarPresetId; config: VehicleHandlingConfig } | null {
    const car = this.getActiveCar();
    if (!car) return null;
    return { presetId: car.getSnapshot().presetId, config: car.getHandling() };
  }

  public updatePresetHandling(presetId: CarPresetId, patch: Partial<VehicleHandlingConfig>): void {
    for (const v of this.vehicles) {
      if (v.getSnapshot().presetId === presetId) v.updateHandling(patch);
    }
  }

  public resetActiveHandling(): VehicleHandlingConfig | null {
    const car = this.getActiveCar();
    if (!car) return null;
    const def = car.resetHandling();
    this.updatePresetHandling(car.getSnapshot().presetId, def);
    return def;
  }

  public applyBuiltInProfile(presetId: CarPresetId, profileId: HandlingProfileId): VehicleHandlingConfig {
    const cfg = createHandlingForProfile(IRANIAN_CAR_PRESETS[presetId], profileId);
    this.updatePresetHandling(presetId, cfg);
    return cfg;
  }

  public tryToggleEnterExit(): void {
    togglePlayerMount(this.mountState, this.vehicles, this.helicopter, this.horses, this.explorer, this.cameraRig, this.explorerEnv);
  }

  public tick(input: ExplorerInput, dt: number, stepCrowd = true): void {
    this.lastStepDt = dt;
    this.cameraRig.tickIdle(dt);
    const active = this.getActiveCar();
    const activeHorse = this.horses.find((h) => h.id === this.mountState.activeHorseId);
    const idleCar = { throttle: 0, steer: 0, handbrake: true };
    const idleHeli = { forward: 0, yawInput: 0, collective: 0, boost: false };
    const idleHorse = { forward: 0, steer: 0, sprint: false, jump: false };

    for (const v of this.vehicles) {
      v.tick(v === active ? { throttle: input.moveForward, steer: input.moveRight, handbrake: input.jump } : idleCar, dt);
    }
    this.helicopter.tick(this.mountState.inHeli ? { forward: input.moveForward, yawInput: input.moveRight, collective: input.moveUp, boost: input.sprint } : idleHeli, dt);
    const hIn = { forward: input.moveForward, steer: input.moveRight, sprint: input.sprint, jump: input.jump };
    const isBlank = this.creator.getActivePlanet().blankBase;
    if (!isBlank) {
      this.horseShelter.update(this.horses, this.explorer.state.x, this.explorer.state.z, this.crowdBudget, dt);
    }
    for (const h of this.horses) {
      const shelterTarget = isBlank || h === activeHorse ? null : this.horseShelter.stepAndGetTarget(h, dt);
      h.tick(h === activeHorse ? hIn : idleHorse, dt, shelterTarget);
    }

    if (active) {
      this.explorer.setPosition(active.x, active.y, active.z);
      const vel = active.getLinearVelocity();
      this.cameraRig.updateCarChase(active.getSnapshot(), vel.x, vel.z, dt);
    } else if (this.mountState.inHeli) {
      this.explorer.setPosition(this.helicopter.x, this.helicopter.y, this.helicopter.z);
      this.cameraRig.updateHeliChase(this.helicopter.yaw, dt);
    } else if (activeHorse) {
      this.explorer.setPosition(activeHorse.x, activeHorse.y, activeHorse.z);
      this.cameraRig.updateHorseChase(activeHorse.yaw, activeHorse.getSnapshot().speedMs, dt);
    } else if (this.creatorDetached) {
      const spd = (this.cameraRig.spaceViewActive ? 260 : 22) * (input.sprint ? 2.4 : 1.0);
      const cy = Math.cos(this.cameraRig.pitch);
      const fx = -Math.sin(this.cameraRig.yaw) * cy;
      const fy = Math.sin(this.cameraRig.pitch);
      const fz = -Math.cos(this.cameraRig.yaw) * cy;
      const rx = Math.cos(this.cameraRig.yaw);
      const rz = -Math.sin(this.cameraRig.yaw);
      const vert = input.moveUp - (input.crouch ? 1 : 0);
      const tvx = (fx * input.moveForward + rx * input.moveRight) * spd;
      const tvy = (fy * input.moveForward + vert) * spd;
      const tvz = (fz * input.moveForward + rz * input.moveRight) * spd;
      const dampA = 1 - Math.exp(-14 * dt);
      this.creatorVel.x += (tvx - this.creatorVel.x) * dampA;
      this.creatorVel.y += (tvy - this.creatorVel.y) * dampA;
      this.creatorVel.z += (tvz - this.creatorVel.z) * dampA;
      this.creatorCamPos.x += this.creatorVel.x * dt;
      this.creatorCamPos.y += this.creatorVel.y * dt;
      this.creatorCamPos.z += this.creatorVel.z * dt;
      const lim = this.cameraRig.spaceViewActive ? 9000 : 2040;
      this.creatorCamPos.x = Math.max(-lim, Math.min(lim, this.creatorCamPos.x));
      this.creatorCamPos.z = Math.max(-lim, Math.min(lim, this.creatorCamPos.z));
      if (!this.cameraRig.spaceViewActive) {
        const gY = sampleWorldGroundHeight(this.creatorCamPos.x, this.creatorCamPos.z);
        this.creatorCamPos.y = Math.max(gY + 1.5, Math.min(900, this.creatorCamPos.y));
      } else {
        this.creatorCamPos.y = Math.max(40, Math.min(6000, this.creatorCamPos.y));
      }
    } else {
      Object.assign(this.explorerInputScratch, input);
      this.explorerInputScratch.yaw = this.cameraRig.yaw;
      this.explorerInputScratch.pitch = this.cameraRig.pitch;
      this.explorer.tick(this.explorerInputScratch, dt, this.explorerEnv);
    }

    this.physics.step(dt);
    if (this.timeCtrl.tick(dt)) this.events.emit('time:changed', this.timeCtrl.bucket);
    const mountKind = active ? 'car' : this.mountState.inHeli ? 'heli' : activeHorse ? 'horse' : 'foot';
    this.crowdAccumDt += dt;
    if (stepCrowd && !isBlank) {
      const crowdDt = Math.min(0.06, this.crowdAccumDt);
      this.crowdAccumDt = 0;
      this.carrotBehavior.tick(crowdDt, mountKind, this.explorer.state, this.horses);
      const carrotSnap = this.carrotBehavior.getSnapshot();
      if (carrotSnap && !carrotSnap.feederNpcId) this.explorer.state.afkTime = 0;
      this.horseSnapsCache.length = this.horses.length;
      for (let i = 0; i < this.horses.length; i++) this.horseSnapsCache[i] = this.horses[i].getSnapshot();
      this.vehicleSnapsCache.length = this.vehicles.length;
      for (let i = 0; i < this.vehicles.length; i++) this.vehicleSnapsCache[i] = this.vehicles[i].getSnapshot();
      this.wasteTracker.syncFromHorses(this.horseSnapsCache, crowdDt);
      this.stableHerd.tick(crowdDt, this.explorer.state, this.horseSnapsCache, this.npcHumansSnap, this.crowdBudget);
      this.zooHerd.tick(crowdDt, this.explorer.state, this.timeCtrl.bucket, mountKind === 'foot', this.crowdBudget);
      const ranchSnaps = this.stableHerd.getSnapshots();
      const zooSnaps = this.zooHerd.getSnapshots();
      const trafficRes = this.trafficAndNpcs.tick(
        crowdDt, this.explorer.state, this.trafficObstacles, this.timeCtrl.bucket !== 'day',
        this.horseSnapsCache, this.timeCtrl.bucket, carrotSnap?.horseId ?? null,
        this.wasteTracker.spots, ranchSnaps, this.crowdBudget
      );
      for (let i = 0; i < this.horses.length; i++) {
        const h = this.horses[i];
        if (carrotSnap && carrotSnap.horseId === h.id) {
          h.setPetVisitor(carrotSnap.handX, carrotSnap.handZ);
        } else {
          const look = trafficRes.petLooks[i];
          h.setPetVisitor(look ? look.x : null, look ? look.z : null, Boolean(look?.eating));
        }
      }
      this.npcCarsSnap = trafficRes.cars;
      if (hasBlankNpcs()) {
        tickBlankNpcs(crowdDt, sampleTerrainHeight);
        this.mergedNpcsScratch.length = 0;
        for (let i = 0; i < trafficRes.humans.length; i++) this.mergedNpcsScratch.push(trafficRes.humans[i]);
        const customN = getBlankNpcSnapshots();
        for (let i = 0; i < customN.length; i++) this.mergedNpcsScratch.push(customN[i]);
        this.npcHumansSnap = this.mergedNpcsScratch;
      } else {
        this.npcHumansSnap = trafficRes.humans;
      }
      this.npcCarrotSnap = carrotSnap ?? trafficRes.npcCarrot;
      this.broomSnap = trafficRes.broom;
      this.explorerEnv.npcCars = this.npcCarsSnap;
      this.explorerEnv.ranchAnimals = ranchSnaps;
      this.explorerEnv.zooAnimals = zooSnaps;
    }
    if (isBlank) {
      if (stepCrowd && hasBlankNpcs()) {
        const crowdDt = Math.min(0.06, this.crowdAccumDt);
        this.crowdAccumDt = 0;
        tickBlankNpcs(crowdDt, sampleTerrainHeight);
      }
      this.npcCarsSnap = [];
      this.npcHumansSnap = getBlankNpcSnapshots();
      this.explorerEnv.npcCars = [];
      this.explorerEnv.ranchAnimals = [];
      this.explorerEnv.zooAnimals = [];
    }
    const streamX = this.creatorDetached ? this.creatorCamPos.x : this.explorer.state.x;
    const streamZ = this.creatorDetached ? this.creatorCamPos.z : this.explorer.state.z;
    this.chunkStreamer.sync(streamX, streamZ, false);
  }

  public getSnapshot(): WorldSnapshot {
    const isBlank = this.creator.getActivePlanet().blankBase;
    const mountKind = this.mountState.activeCarId ? 'car' : this.mountState.inHeli ? 'heli' : this.mountState.activeHorseId ? 'horse' : 'foot';
    const nearFeed = isBlank ? false : this.carrotBehavior.canManualFeed(mountKind, this.explorer.state, this.horses);
    const visVehicles = isBlank
      ? this.vehicles.filter((v) => this.blankVisibleVehicles.has(v.id) || v.id === this.mountState.activeCarId)
      : this.vehicles;
    const visHorses = isBlank
      ? (this.horseSnapsCache.length > 0 ? this.horseSnapsCache : this.horses.map((h) => h.getSnapshot())).filter(
          (h) => this.blankVisibleHorses.has(h.id) || h.id === this.mountState.activeHorseId
        )
      : (this.horseSnapsCache.length > 0 ? this.horseSnapsCache : undefined);
    const visVehSnaps = isBlank ? visVehicles.map((v) => v.getSnapshot()) : this.vehicleSnapsCache;
    return buildWorldSnapshot(
      this.explorer, visVehicles, this.helicopter, this.horses,
      this.mountState, this.cameraRig, this.timeCtrl,
      this.thirdPersonFoot, this.playerSkinId,
      this.npcCarsSnap, this.npcHumansSnap, isBlank ? getBlankAnimalSpawns() : this.customSpawns.animals,
      isBlank ? null : this.npcCarrotSnap, this.carrotBehavior.getTossPulse(), nearFeed,
      this.lastStepDt, isBlank ? [] : this.wasteTracker.getSnapshots(), isBlank ? [] : this.stableHerd.getSnapshots(),
      visHorses, this.broomSnap,
      isBlank ? [] : this.zooHerd.getSnapshots(),
      visVehSnaps,
      this.creator.getActivePlanet().id,
      isBlank,
      this.creator.getActivePlanet().gravityY,
      this.creator.getPlanets().filter((p) => p.id !== this.creator.getActivePlanet().id),
      this.creatorDetached ? this.creatorCamPos : undefined,
      this.cameraRig.spaceViewActive,
      this.creator.getActivePlanet(),
      this.creator.getPlanets(),
      getActiveCreatorWaterRev(),
      this.focusedSpacePlanetId,
      this.creator.getDefaultStudioPlanetId()
    );
  }

  private getActiveCar(): VehicleModel | undefined {
    return this.vehicles.find((v) => v.id === this.mountState.activeCarId);
  }
}
