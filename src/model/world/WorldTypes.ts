import type { ExplorerPosture } from '../entities/ExplorerStateTypes.ts';
import type { HelicopterSnapshot } from '../entities/helicopter/HelicopterModel.ts';
import type { HorseSnapshot } from '../entities/horse/HorseModel.ts';
import type { VehicleSnapshot } from '../entities/vehicle/VehicleTypes.ts';
import type { ChunkModelData } from './ChunkDataBuilder.ts';
import type { SurfaceType, TimeOfDay } from './WorldConfig.ts';
import type { SavedAnimalSpawn } from './CustomSpawnStore.ts';
import type { NpcCarSnapshot, NpcPersonSnapshot } from './TrafficAndNpcModel.ts';
import type { PlayerSkinId } from './data/WardrobeConfig.ts';

export type MountKind = 'foot' | 'car' | 'heli' | 'horse';

export type WorldEvents = {
  'chunk:added': ChunkModelData;
  'chunk:removed': string;
  'time:changed': TimeOfDay;
};

export interface MountLabel {
  readonly fa: string;
  readonly en: string;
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
  readonly timeOfDay: TimeOfDay;
  readonly timeHours: number;
  readonly mountKind: MountKind;
  readonly activeVehicle: VehicleSnapshot | null;
  readonly activeHorse: HorseSnapshot | null;
  readonly nearbyMountLabel: MountLabel | null;
  readonly playerSkinId: PlayerSkinId;
  readonly nearWardrobe: boolean;
  readonly vehicles: readonly VehicleSnapshot[];
  readonly heli: HelicopterSnapshot;
  readonly horse: HorseSnapshot;
  readonly npcCars: readonly NpcCarSnapshot[];
  readonly npcHumans: readonly NpcPersonSnapshot[];
  readonly customAnimals: readonly SavedAnimalSpawn[];
}