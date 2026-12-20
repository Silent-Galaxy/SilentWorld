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
  public readonly horses: HorseModel[] = [];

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

  constructor() {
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

  public getCustomSpawns(): CustomSpawnsData {
    return {
      vehicles: [...this.customSpawns.vehicles],
      animals: [...this.customSpawns.animals],
      horse: this.customSpawns.horse
    };
  }

  public spawnVehicleInFront(presetId: CarPresetId): void {
    const s = this.explorer.state;
    spawnVehicleOp(this.physics, this.vehicles, this.customSpawns, presetId, s.x, s.y, s.z, this.cameraRig.yaw, this.spawnCounter++);
    this.refreshTrafficObstacles();
  }

  public removeCustomVehicle(id: string): void {
    if (this.mountState.activeCarId === id) this.tryToggleEnterExit();
    removeVehicleOp(this.vehicles, this.customSpawns, id);
    this.refreshTrafficObstacles();
  }

  public summonHorseInFront(): void {
    const s = this.explorer.state;
    summonHorseOp(this.horses, this.customSpawns, s.x, s.y, s.z, this.cameraRig.yaw);
  }

  public spawnAnimalInFront(kind: SpawnableAnimalKind): void {
    const s = this.explorer.state;
    spawnAnimalOp(this.customSpawns, kind, s.x, s.y, s.z, this.cameraRig.yaw, this.spawnCounter++);
  }

  public removeCustomAnimal(id: string): void {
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
    this.horseShelter.update(this.horses, this.explorer.state.x, this.explorer.state.z, this.crowdBudget, dt);
    for (const h of this.horses) {
      const shelterTarget = h === activeHorse ? null : this.horseShelter.stepAndGetTarget(h, dt);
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
    if (stepCrowd) {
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
      this.npcHumansSnap = trafficRes.humans;
      this.npcCarrotSnap = carrotSnap ?? trafficRes.npcCarrot;
      this.broomSnap = trafficRes.broom;
      this.explorerEnv.npcCars = this.npcCarsSnap;
      this.explorerEnv.ranchAnimals = ranchSnaps;
      this.explorerEnv.zooAnimals = zooSnaps;
    }
    this.chunkStreamer.sync(this.explorer.state.x, this.explorer.state.z, false);
  }

  public getSnapshot(): WorldSnapshot {
    const mountKind = this.mountState.activeCarId ? 'car' : this.mountState.inHeli ? 'heli' : this.mountState.activeHorseId ? 'horse' : 'foot';
    const nearFeed = this.carrotBehavior.canManualFeed(mountKind, this.explorer.state, this.horses);
    return buildWorldSnapshot(
      this.explorer, this.vehicles, this.helicopter, this.horses,
      this.mountState, this.cameraRig, this.timeCtrl,
      this.thirdPersonFoot, this.playerSkinId,
      this.npcCarsSnap, this.npcHumansSnap, this.customSpawns.animals,
      this.npcCarrotSnap, this.carrotBehavior.getTossPulse(), nearFeed,
      this.lastStepDt, this.wasteTracker.getSnapshots(), this.stableHerd.getSnapshots(),
      this.horseSnapsCache.length > 0 ? this.horseSnapsCache : undefined, this.broomSnap, this.zooHerd.getSnapshots(),
      this.vehicleSnapsCache
    );
  }

  private getActiveCar(): VehicleModel | undefined {
    return this.vehicles.find((v) => v.id === this.mountState.activeCarId);
  }
}
