import { EventBus } from '../../core/EventBus.ts';
import { ExplorerModel, type ExplorerInput } from '../entities/ExplorerModel.ts';
import type { ExplorerObstacleEnv } from '../entities/ExplorerObstacles.ts';
import { HelicopterModel } from '../entities/helicopter/HelicopterModel.ts';
import { HorseModel } from '../entities/horse/HorseModel.ts';
import { VehicleModel } from '../entities/vehicle/VehicleModel.ts';
import { IRANIAN_CAR_PRESETS } from '../entities/vehicle/IranianCarPresets.ts';
import { createHandlingForProfile, type HandlingProfileId, type VehicleHandlingConfig } from '../entities/vehicle/VehicleHandling.ts';
import type { CarPresetId } from '../entities/vehicle/VehicleTypes.ts';
import { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import {
  computeSpawnInFront,
  loadCustomSpawns,
  saveCustomSpawns,
  type CustomSpawnsData,
  type SavedAnimalSpawn,
  type SpawnableAnimalKind
} from './CustomSpawnStore.ts';
import { INITIAL_HELI_SPAWN, INITIAL_HORSE_SPAWN, INITIAL_VEHICLES } from './data/InitialVehicles.ts';
import { sampleWorldGroundHeight } from './data/MilitaryBaseLayout.ts';
import { PLAYER_SKIN_CATALOG, type PlayerSkinId } from './data/WardrobeConfig.ts';
import { TrafficAndNpcModel, type NpcCarSnapshot, type NpcPersonSnapshot } from './TrafficAndNpcModel.ts';
import { WorldCameraRig } from './WorldCameraRig.ts';
import { WorldChunkStreamer } from './WorldChunkStreamer.ts';
import type { TimeOfDay } from './WorldConfig.ts';
import { togglePlayerMount, type MountStateRefs } from './WorldMountHelpers.ts';
import { buildWorldSnapshot } from './WorldSnapshotBuilder.ts';
import { WorldTimeController } from './WorldTimeController.ts';
import type { MountKind, WorldEvents, WorldSnapshot } from './WorldTypes.ts';

export type { MountKind, WorldEvents, WorldSnapshot };

export class WorldModel {
  public readonly events = new EventBus<WorldEvents>();
  public readonly physics = new PhysicsWorld();
  public readonly explorer = new ExplorerModel();
  public readonly vehicles: VehicleModel[] = [];
  public readonly helicopter: HelicopterModel;
  public readonly horse: HorseModel;

  private readonly chunkStreamer: WorldChunkStreamer;
  private readonly timeCtrl = new WorldTimeController();
  private readonly cameraRig = new WorldCameraRig();
  private readonly mountState: MountStateRefs = { activeCarId: null, inHeli: false, inHorse: false };
  private thirdPersonFoot = true;
  private readonly explorerEnv: ExplorerObstacleEnv;
  private playerSkinId: PlayerSkinId = 'explorer';
  private readonly trafficAndNpcs = new TrafficAndNpcModel();
  private readonly trafficObstacles: { readonly x: number; readonly z: number }[] = [];
  private readonly customSpawns: CustomSpawnsData;
  private spawnCounter = 1;
  private npcCarsSnap: readonly NpcCarSnapshot[] = [];
  private npcHumansSnap: readonly NpcPersonSnapshot[] = [];
  private lastStepDt = 1 / 60;

  constructor() {
    this.customSpawns = loadCustomSpawns();
    for (const def of INITIAL_VEHICLES) {
      this.vehicles.push(new VehicleModel(this.physics, def.id, def.presetId, def.x, def.z, def.yaw));
    }
    for (const cv of this.customSpawns.vehicles) {
      this.vehicles.push(new VehicleModel(this.physics, cv.id, cv.presetId, cv.x, cv.z, cv.yaw));
    }
    this.helicopter = new HelicopterModel(this.physics, INITIAL_HELI_SPAWN.id, INITIAL_HELI_SPAWN.x, INITIAL_HELI_SPAWN.z, INITIAL_HELI_SPAWN.yaw, INITIAL_HELI_SPAWN.y);
    const hx = this.customSpawns.horse?.x ?? INITIAL_HORSE_SPAWN.x;
    const hz = this.customSpawns.horse?.z ?? INITIAL_HORSE_SPAWN.z;
    const hy = sampleWorldGroundHeight(hx, hz);
    const hyaw = this.customSpawns.horse?.yaw ?? INITIAL_HORSE_SPAWN.yaw;
    this.horse = new HorseModel(
      this.physics, INITIAL_HORSE_SPAWN.id, INITIAL_HORSE_SPAWN.nameFa, INITIAL_HORSE_SPAWN.nameEn,
      hx, hy, hz, hyaw
    );
    this.chunkStreamer = new WorldChunkStreamer(this.physics, this.events);
    this.explorerEnv = {
      chunks: this.chunkStreamer.loaded,
      vehicles: this.vehicles,
      horse: this.horse,
      helicopter: this.helicopter
    };
    this.refreshTrafficObstacles();
  }

  private refreshTrafficObstacles(): void {
    this.trafficObstacles.length = 0;
    this.trafficObstacles.push(...this.vehicles, this.horse, this.helicopter);
  }

  public init(): void {
    this.chunkStreamer.sync(this.explorer.state.x, this.explorer.state.z, true);
    this.events.emit('time:changed', this.timeCtrl.bucket);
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

  public applyLookDelta(dYaw: number, dPitch: number): void {
    const mounted = Boolean(this.mountState.activeCarId || this.mountState.inHeli || this.mountState.inHorse);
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

  public getCustomSpawns(): CustomSpawnsData {
    return {
      vehicles: [...this.customSpawns.vehicles],
      animals: [...this.customSpawns.animals],
      horse: this.customSpawns.horse
    };
  }

  public spawnVehicleInFront(presetId: CarPresetId): void {
    const s = this.explorer.state;
    const p = computeSpawnInFront(s.x, s.y, s.z, this.cameraRig.yaw, 5.2, Math.PI * 0.5);
    const id = `custom_car_${Date.now()}_${this.spawnCounter++}`;
    this.vehicles.push(new VehicleModel(this.physics, id, presetId, p.x, p.z, p.yaw));
    this.customSpawns.vehicles.push({ id, presetId, x: p.x, z: p.z, yaw: p.yaw });
    saveCustomSpawns(this.customSpawns);
    this.refreshTrafficObstacles();
  }

  public removeCustomVehicle(id: string): void {
    if (this.mountState.activeCarId === id) this.tryToggleEnterExit();
    const idx = this.vehicles.findIndex((v) => v.id === id);
    if (idx >= 0) {
      this.vehicles[idx].dispose();
      this.vehicles.splice(idx, 1);
    }
    this.customSpawns.vehicles = this.customSpawns.vehicles.filter((v) => v.id !== id);
    saveCustomSpawns(this.customSpawns);
    this.refreshTrafficObstacles();
  }

  public summonHorseInFront(): void {
    const s = this.explorer.state;
    const p = computeSpawnInFront(s.x, s.y, s.z, this.cameraRig.yaw, 4.6, Math.PI * 0.5);
    this.horse.placeAt(p.x, p.z, p.yaw);
    this.customSpawns.horse = { x: p.x, z: p.z, yaw: p.yaw };
    saveCustomSpawns(this.customSpawns);
  }

  public spawnAnimalInFront(kind: SpawnableAnimalKind): void {
    const s = this.explorer.state;
    const p = computeSpawnInFront(s.x, s.y, s.z, this.cameraRig.yaw, 4.2, Math.PI);
    const entry: SavedAnimalSpawn = { id: `custom_ani_${Date.now()}_${this.spawnCounter++}`, kind, x: p.x, z: p.z, yaw: p.yaw };
    this.customSpawns.animals.push(entry);
    saveCustomSpawns(this.customSpawns);
  }

  public removeCustomAnimal(id: string): void {
    this.customSpawns.animals = this.customSpawns.animals.filter((a) => a.id !== id);
    saveCustomSpawns(this.customSpawns);
  }

  public clearCustomSpawns(): void {
    if (this.mountState.activeCarId) this.tryToggleEnterExit();
    for (const v of this.vehicles) v.dispose();
    this.vehicles.length = 0;
    this.customSpawns.vehicles = [];
    this.customSpawns.animals = [];
    saveCustomSpawns(this.customSpawns);
    this.refreshTrafficObstacles();
  }

  public setPlayerSkin(skinId: PlayerSkinId): void {
    if (PLAYER_SKIN_CATALOG.some((s) => s.id === skinId)) this.playerSkinId = skinId;
  }

  public toggleHeadlights(): void {
    if (this.mountState.activeCarId) this.getActiveCar()?.toggleHeadlights();
    else if (this.mountState.inHeli) this.helicopter.toggleLights();
  }

  public resetActiveVehicle(): void {
    if (this.mountState.inHorse) this.horse.recoverUpright();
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
    togglePlayerMount(this.mountState, this.vehicles, this.helicopter, this.horse, this.explorer, this.cameraRig, this.explorerEnv);
  }

  public tick(input: ExplorerInput, dt: number): void {
    this.lastStepDt = dt;
    this.cameraRig.tickIdle(dt);
    const active = this.getActiveCar();
    const idleCar = { throttle: 0, steer: 0, handbrake: true };
    const idleHeli = { forward: 0, yawInput: 0, collective: 0, boost: false };
    const idleHorse = { forward: 0, steer: 0, sprint: false, jump: false };

    if (active) {
      for (const v of this.vehicles) {
        v.tick(v === active ? { throttle: input.moveForward, steer: input.moveRight, handbrake: input.jump } : idleCar, dt);
      }
      this.helicopter.tick(idleHeli, dt);
      this.horse.tick(idleHorse, dt);
      this.explorer.setPosition(active.x, active.y, active.z);
      const vel = active.getLinearVelocity();
      this.cameraRig.updateCarChase(active.getSnapshot(), vel.x, vel.z, dt);
    } else if (this.mountState.inHeli) {
      this.helicopter.tick({ forward: input.moveForward, yawInput: input.moveRight, collective: input.moveUp, boost: input.sprint }, dt);
      for (const v of this.vehicles) v.tick(idleCar, dt);
      this.horse.tick(idleHorse, dt);
      this.explorer.setPosition(this.helicopter.x, this.helicopter.y, this.helicopter.z);
      this.cameraRig.updateHeliChase(this.helicopter.yaw, dt);
    } else if (this.mountState.inHorse) {
      this.horse.tick({ forward: input.moveForward, steer: input.moveRight, sprint: input.sprint, jump: input.jump }, dt);
      for (const v of this.vehicles) v.tick(idleCar, dt);
      this.helicopter.tick(idleHeli, dt);
      this.explorer.setPosition(this.horse.x, this.horse.y, this.horse.z);
      this.cameraRig.updateHorseChase(this.horse.yaw, this.horse.getSnapshot().speedMs, dt);
    } else {
      this.explorer.tick({ ...input, yaw: this.cameraRig.yaw, pitch: this.cameraRig.pitch }, dt, this.explorerEnv);
      for (const v of this.vehicles) v.tick(idleCar, dt);
      this.helicopter.tick(idleHeli, dt);
      this.horse.tick(idleHorse, dt);
    }

    this.physics.step(dt);
    if (this.timeCtrl.tick(dt)) this.events.emit('time:changed', this.timeCtrl.bucket);
    const trafficRes = this.trafficAndNpcs.tick(
      dt,
      this.explorer.state,
      this.trafficObstacles,
      this.timeCtrl.bucket !== 'day'
    );
    this.npcCarsSnap = trafficRes.cars;
    this.npcHumansSnap = trafficRes.humans;
    this.explorerEnv.npcCars = this.npcCarsSnap;
    this.chunkStreamer.sync(this.explorer.state.x, this.explorer.state.z, false);
  }

  public getSnapshot(): WorldSnapshot {
    return buildWorldSnapshot(
      this.explorer, this.vehicles, this.helicopter, this.horse,
      this.mountState, this.cameraRig, this.timeCtrl,
      this.thirdPersonFoot, this.playerSkinId,
      this.npcCarsSnap, this.npcHumansSnap, this.customSpawns.animals, this.lastStepDt
    );
  }

  private getActiveCar(): VehicleModel | undefined {
    return this.vehicles.find((v) => v.id === this.mountState.activeCarId);
  }
}
