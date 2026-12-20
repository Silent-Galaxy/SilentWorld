import * as THREE from 'three';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import { RANCH_ROSTER } from '../../model/world/data/StableHerdRoster.ts';
import { hasStableWallLineOfSight } from '../../model/world/data/StableNavigation.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { AnimalVisualPool } from './AnimalVisualPool.ts';

export class StableHerdView {
  public readonly group: THREE.Group;
  private readonly pool: AnimalVisualPool;

  constructor(onAttachCsm?: (obj: THREE.Object3D) => void) {
    this.pool = new AnimalVisualPool({
      name: 'stable_herd_view',
      zoneCx: 54,
      zoneCz: 25.5,
      activeRange: 75,
      unloadRange: 108,
      cullDistSq: 1024,
      covDistSq: 81,
      ground: (x: number, z: number) => sampleWorldGroundHeight(x, z),
      losCheck: (x1, z1, x2, z2) => hasStableWallLineOfSight(x1, z1, x2, z2, 0.02),
      onAttachCsm
    });
    this.group = this.pool.group;
  }

  public update(snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum, budget = 1.0): void {
    this.pool.update(snap.ranchAnimals, snap, dt, frustum, budget);
  }

  public prewarmAll(timeoutMs = 4500): Promise<void> {
    const list = RANCH_ROSTER.map((r) => ({
      ...r, y: sampleWorldGroundHeight(r.x, r.z), speed: 0, action: r.initAction, lookX: null, lookZ: null
    }));
    return this.pool.prewarmNearest(list, 48, 25.5, RANCH_ROSTER.length, timeoutMs);
  }

  public setWarmupMode(active: boolean): void {
    this.pool.setWarmupMode(active);
  }

  public dispose(): void {
    this.pool.dispose();
  }
}