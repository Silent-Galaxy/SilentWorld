import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { ZOO_ANIMALS } from '../../model/world/data/ZooAnimalCatalog.ts';
import { ZOO_AVIARY_PERCHES, ZOO_BOUNDS, zooWaterHeight } from '../../model/world/data/ZooLayout.ts';
import { hasZooWallLineOfSight } from '../../model/world/data/ZooNavigation.ts';
import { sampleZooExhibitGround } from '../../model/world/ZooSnakeLogic.ts';
import { AnimalVisualPool } from './AnimalVisualPool.ts';

const CROWD_KINDS = isMobileDevice()
  ? new Set(['fish', 'crow', 'rat', 'spider', 'frog', 'rabbit', 'pig', 'goat', 'sheep', 'snake', 'deer', 'fox', 'boar', 'cow', 'eagle'])
  : new Set(['fish', 'crow', 'rat', 'spider', 'frog', 'rabbit', 'pig', 'goat', 'sheep', 'snake']);

export class ZooManager {
  public readonly group: THREE.Group;
  private readonly pool: AnimalVisualPool;

  constructor(onAttachCsm?: (obj: THREE.Object3D) => void) {
    const perches = ZOO_AVIARY_PERCHES.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.pool = new AnimalVisualPool({
      name: 'zoo_animals_layer',
      zoneCx: ZOO_BOUNDS.centerX,
      zoneCz: ZOO_BOUNDS.centerZ,
      activeRange: 64,
      unloadRange: 108,
      cullDistSq: 1849,
      covDistSq: 81,
      ground: sampleZooExhibitGround,
      water: zooWaterHeight,
      perches,
      crowdKinds: CROWD_KINDS,
      losCheck: (x1, z1, x2, z2) => hasZooWallLineOfSight(x1, z1, x2, z2, 0.02),
      onAttachCsm
    });
    this.group = this.pool.group;
  }

  public prewarmNearest(px: number, pz: number, count: number, timeoutMs = 2400): Promise<void> {
    const seenEnc = new Set<string>();
    const seenAviaryKinds = new Set<string>();
    const list = ZOO_ANIMALS.map((b) => {
      const isNonShelter = b.role === 'swimmer' || b.role === 'amphibian';
      const isLeader = !seenEnc.has(b.enclosureId);
      seenEnc.add(b.enclosureId);
      const isAviarySecond = b.enclosureId === 'zoo_aviary' && !seenAviaryKinds.has(b.kind) && seenAviaryKinds.size < 2;
      const isSnakeSecond = b.id === 'zoo_snake_1';
      if (b.enclosureId === 'zoo_aviary') seenAviaryKinds.add(b.kind);
      const sheltered = !isNonShelter && !isLeader && !isAviarySecond && !isSnakeSecond;
      return { ...b, yaw: b.heading, speed: 0, action: b.initAction, lookX: null, lookY: null, lookZ: null, sheltered };
    });
    return this.pool.prewarmNearest(list, px, pz, count, timeoutMs);
  }

  public update(snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum, budget = 1.0): void {
    this.pool.update(snap.zooAnimals, snap, dt, frustum, budget);
  }

  public setWarmupMode(active: boolean): void {
    this.pool.setWarmupMode(active);
  }

  public dispose(): void {
    this.pool.dispose();
  }
}