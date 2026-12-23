import type { ExplorerPosture } from '../entities/ExplorerStateTypes.ts';
import type { HelicopterSnapshot } from '../entities/helicopter/HelicopterModel.ts';
import type { HorseSnapshot } from '../entities/horse/HorseModel.ts';
import type { VehicleSnapshot } from '../entities/vehicle/VehicleTypes.ts';
import type { ChunkModelData } from './ChunkDataBuilder.ts';
import type { SurfaceType, TimeOfDay } from './WorldConfig.ts';
import type { SavedAnimalSpawn } from './CustomSpawnStore.ts';
import type { NpcCarSnapshot, NpcPersonSnapshot } from './TrafficAndNpcModel.ts';
import type { PlayerSkinId } from './data/WardrobeConfig.ts';
import type { WaterKind } from './WaterZones.ts';
import type { PlanetDef, PlanetSurfacePreset } from '../creator/WorldOverrideOps.ts';

export type MountKind = 'foot' | 'car' | 'heli' | 'horse';

export type WorldEvents = {
  'chunk:added': ChunkModelData;
  'chunk:removed': string;
  'time:changed': TimeOfDay;
  'terrain:dirty': { readonly minX: number; readonly minZ: number; readonly maxX: number; readonly maxZ: number };
  'terrain:reset': undefined;
};

export interface MountLabel {
  readonly fa: string;
  readonly en: string;
}
export interface HorseWasteSpotSnapshot {
  readonly id: number;
  readonly kind: 'manure' | 'urine';
  readonly horseId: string;
  readonly seq: number;
  readonly x: number;
  readonly z: number;
  readonly cleanProgress: number;
}
export interface BroomPropSnapshot {
  readonly x: number;
  readonly z: number;
  readonly holderNpcId: string | null;
  readonly active: boolean;
}
export interface RanchAnimalSnapshot {
  readonly id: string;
  readonly kind: 'horse' | 'goat' | 'sheep' | 'dog' | 'cat' | 'chicken';
  readonly variant: string;
  readonly sex: 'male' | 'female';
  readonly age: 'adult' | 'juvenile';
  readonly seed: number;
  readonly radius: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly speed: number;
  readonly action: string;
  readonly lookX: number | null;
  readonly lookZ: number | null;
  readonly sheltered?: boolean;
}
export interface ZooAnimalSnapshot {
  readonly id: string;
  readonly enclosureId: string;
  readonly kind: string;
  readonly role: 'mammal' | 'reptile' | 'swimmer' | 'amphibian' | 'aviary_bird';
  readonly variant?: string;
  readonly sex: 'male' | 'female';
  readonly age: 'adult' | 'juvenile';
  readonly seed: number;
  readonly radius: number;
  readonly sizeOverride?: number;
  readonly shapeOverride?: { readonly length?: number; readonly girth?: number; readonly head?: number; readonly tail?: number };
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly climb: number;
  readonly speed: number;
  readonly action: string;
  readonly lookX: number | null;
  readonly lookY: number | null;
  readonly lookZ: number | null;
  readonly sheltered?: boolean;
}

export interface WorldSnapshot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly camX: number;
  readonly camY: number;
  readonly camZ: number;
  readonly camYaw: number;
  readonly camPitch: number;
  readonly cx: number;
  readonly cz: number;
  readonly surface: SurfaceType;
  readonly zoneId: string | null;
  readonly flying: boolean;
  readonly speed: number;
  readonly explorerYaw: number;
  readonly explorerGrounded: boolean;
  readonly thirdPerson: boolean;
  readonly explorerStridePhase: number;
  readonly explorerLandImpact: number;
  readonly explorerSlopePitch: number;
  readonly explorerBank: number;
  readonly explorerPosture: ExplorerPosture;
  readonly explorerCrouch: number;
  readonly explorerSlide: number;
  readonly explorerDoubleJump: number;
  readonly explorerVy: number;
  readonly explorerAfkTime: number;
  readonly waterDepth: number;
  readonly waterKind: WaterKind;
  readonly waterSurfaceY: number;
  readonly timeOfDay: TimeOfDay;
  readonly timeHours: number;
  readonly mountKind: MountKind;
  readonly activeVehicle: VehicleSnapshot | null;
  readonly activeHorse: HorseSnapshot | null;
  readonly nearbyMountLabel: MountLabel | null;
  readonly playerSkinId: PlayerSkinId;
  readonly nearWardrobe: boolean;
  readonly nearFeedHorse: boolean;
  readonly vehicles: readonly VehicleSnapshot[];
  readonly heli: HelicopterSnapshot;
  readonly horse: HorseSnapshot;
  readonly horses: readonly HorseSnapshot[];
  readonly carrot: {
    readonly stage: 'offering' | 'biting' | 'chewing';
    readonly horseId: string | null;
    readonly feederNpcId?: string | null;
    readonly handX: number;
    readonly handY: number;
    readonly handZ: number;
    readonly offerWeight: number;
    readonly biteProgress: number;
  } | null;
  readonly carrotTossPulse: number;
  readonly npcCars: readonly NpcCarSnapshot[];
  readonly npcHumans: readonly NpcPersonSnapshot[];
  readonly customAnimals: readonly SavedAnimalSpawn[];
  readonly wasteSpots: readonly HorseWasteSpotSnapshot[];
  readonly ranchAnimals: readonly RanchAnimalSnapshot[];
  readonly zooAnimals: readonly ZooAnimalSnapshot[];
  readonly broom: BroomPropSnapshot;
  readonly activePlanetId: string;
  readonly focusedSpacePlanetId: string;
  readonly defaultStudioPlanetId: string;
  readonly activePlanetName: string;
  readonly planetSkyHex: string;
  readonly planetFogHex: string;
  readonly planetSurfacePreset: PlanetSurfacePreset;
  readonly blankPlanet: boolean;
  readonly gravityY: number;
  readonly allPlanets: readonly PlanetDef[];
  readonly extraPlanets: readonly PlanetDef[];
  readonly creatorWaterRev: number;
  readonly hideExplorerMesh: boolean;
  readonly spaceView: boolean;
}