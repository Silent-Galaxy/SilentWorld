import { worldToChunk } from '../../core/SpatialGrid3D.ts';
import type { ExplorerModel } from '../entities/ExplorerModel.ts';
import type { HelicopterModel } from '../entities/helicopter/HelicopterModel.ts';
import type { HorseModel } from '../entities/horse/HorseModel.ts';
import type { VehicleModel } from '../entities/vehicle/VehicleModel.ts';
import type { SavedAnimalSpawn } from './CustomSpawnStore.ts';
import { WARDROBE_SITE, type PlayerSkinId } from './data/WardrobeConfig.ts';
import { sampleTerrain, type TerrainSample } from './TerrainSampler.ts';

let cachedTerrainX = Number.NaN;
let cachedTerrainZ = Number.NaN;
let cachedTerrain: TerrainSample | null = null;
import type { NpcCarSnapshot, NpcPersonSnapshot } from './TrafficAndNpcModel.ts';
import type { WorldCameraRig } from './WorldCameraRig.ts';
import { WORLD_CONFIG } from './WorldConfig.ts';
import { findNearestMount, type MountStateRefs } from './WorldMountHelpers.ts';
import type { WorldTimeController } from './WorldTimeController.ts';
import type { HorseSnapshot } from '../entities/horse/HorseModel.ts';
import type { VehicleSnapshot } from '../entities/vehicle/VehicleTypes.ts';
import type { BroomPropSnapshot, HorseWasteSpotSnapshot, MountKind, RanchAnimalSnapshot, WorldSnapshot, ZooAnimalSnapshot } from './WorldTypes.ts';
import type { PlanetDef } from '../creator/WorldOverrideOps.ts';

export function buildWorldSnapshot(
  explorer: ExplorerModel,
  vehicles: readonly VehicleModel[],
  helicopter: HelicopterModel,
  horses: readonly HorseModel[],
  mountState: MountStateRefs,
  cameraRig: WorldCameraRig,
  timeCtrl: WorldTimeController,
  thirdPersonFoot: boolean,
  playerSkinId: PlayerSkinId,
  npcCars: readonly NpcCarSnapshot[],
  npcHumans: readonly NpcPersonSnapshot[],
  customAnimals: readonly SavedAnimalSpawn[],
  carrot: WorldSnapshot['carrot'],
  carrotTossPulse: number,
  nearFeedHorse: boolean,
  lastStepDt: number,
  wasteSpots: readonly HorseWasteSpotSnapshot[] = [],
  ranchAnimals: readonly RanchAnimalSnapshot[] = [],
  precomputedHorses?: readonly HorseSnapshot[],
  broom: BroomPropSnapshot = { x: 34.1, z: 22.3, holderNpcId: null, active: false },
  zooAnimals: readonly ZooAnimalSnapshot[] = [],
  precomputedVehicles?: readonly VehicleSnapshot[],
  activePlanetId = 'earth',
  blankPlanet = false,
  gravityY = -9.81,
  extraPlanets: readonly PlanetDef[] = [],
  detachedCam?: { readonly x: number; readonly y: number; readonly z: number },
  spaceView = false,
  activePlanet?: PlanetDef,
  allPlanets: readonly PlanetDef[] = [],
  creatorWaterRev = 1,
  focusedSpacePlanetId = activePlanetId,
  defaultStudioPlanetId = 'planet_blank_1'
): WorldSnapshot {
  const s = explorer.state;
  const horseSnaps = precomputedHorses ?? horses.map((h) => h.getSnapshot());
  const activeVehicle = vehicles.find((v) => v.id === mountState.activeCarId)?.getSnapshot() ?? null;
  const activeHorse = mountState.activeHorseId ? horseSnaps.find((h) => h.id === mountState.activeHorseId) ?? null : null;
  const mountKind: MountKind = activeVehicle ? 'car' : mountState.inHeli ? 'heli' : activeHorse ? 'horse' : 'foot';
  const heliSnap = helicopter.getSnapshot();
  const spd = activeVehicle
    ? Math.abs(activeVehicle.speedMs)
    : mountState.inHeli
      ? heliSnap.speedMs
      : activeHorse
        ? Math.abs(activeHorse.speedMs)
        : s.speed;
  const mountYaw = activeVehicle ? activeVehicle.yaw : mountState.inHeli ? heliSnap.yaw : activeHorse ? activeHorse.yaw : s.facingYaw;
  const pose = detachedCam
    ? { camX: detachedCam.x, camY: detachedCam.y, camZ: detachedCam.z, camYaw: cameraRig.yaw, camPitch: cameraRig.pitch }
    : cameraRig.computePose(
        mountKind, s.x, s.y, s.z, explorer.getEyeY(), spd, lastStepDt,
        thirdPersonFoot, s.stridePhase, s.landImpact, s.grounded, mountYaw,
        s.crouchBlend, s.slideBlend, activeHorse?.rearTimer ?? 0
      );
  const chunk = worldToChunk(s.x, s.z, WORLD_CONFIG.chunkSize);
  if (!cachedTerrain || Math.abs(s.x - cachedTerrainX) >= 0.03 || Math.abs(s.z - cachedTerrainZ) >= 0.03) {
    cachedTerrainX = s.x;
    cachedTerrainZ = s.z;
    cachedTerrain = sampleTerrain(s.x, s.z);
  }
  const terrain = cachedTerrain;
  const nearby = mountKind === 'foot' ? findNearestMount(vehicles, helicopter, horses, s.x, s.z) : null;
  const nearWardrobe = mountKind === 'foot' && Math.hypot(s.x - WARDROBE_SITE.x, s.z - WARDROBE_SITE.z) <= WARDROBE_SITE.interactRadius;

  return {
    x: s.x, y: s.y, z: s.z, ...pose,
    cx: chunk.cx, cz: chunk.cz, surface: terrain.surface, zoneId: terrain.zoneId, flying: s.flying,
    speed: spd, explorerYaw: s.facingYaw, explorerGrounded: s.grounded, thirdPerson: thirdPersonFoot,
    explorerStridePhase: s.stridePhase, explorerLandImpact: s.landImpact,
    explorerSlopePitch: s.slopePitch, explorerBank: s.bankRoll,
    explorerPosture: s.posture, explorerCrouch: s.crouchBlend,
    explorerSlide: s.slideBlend, explorerDoubleJump: s.doubleJumpPulse,
    explorerVy: s.vy,
    explorerAfkTime: s.afkTime,
    waterDepth: s.waterDepth,
    waterKind: s.waterKind,
    waterSurfaceY: s.waterSurfaceY,
    timeOfDay: timeCtrl.bucket, timeHours: timeCtrl.timeHours, mountKind, activeVehicle, activeHorse,
    nearbyMountLabel: nearby?.label ?? null,
    vehicles: precomputedVehicles ?? vehicles.map((v) => v.getSnapshot()),
    playerSkinId, nearWardrobe, nearFeedHorse,
    heli: heliSnap,
    horse: activeHorse ?? horseSnaps[0],
    horses: horseSnaps,
    npcCars,
    npcHumans,
    customAnimals,
    carrot,
    carrotTossPulse,
    wasteSpots
    , ranchAnimals, zooAnimals, broom,
    activePlanetId,
    focusedSpacePlanetId,
    defaultStudioPlanetId,
    activePlanetName: activePlanet?.name ?? 'SilentWorld Earth',
    planetSkyHex: activePlanet?.skyHex ?? '#7cc0ff',
    planetFogHex: activePlanet?.fogHex ?? '#b8d7ee',
    planetSurfacePreset: activePlanet?.surfacePreset ?? 'rolling',
    blankPlanet,
    gravityY,
    allPlanets,
    extraPlanets,
    creatorWaterRev,
    hideExplorerMesh: Boolean(detachedCam),
    spaceView
  };
}