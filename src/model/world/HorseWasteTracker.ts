import type { MutableWalkerBody } from '../entities/ExplorerObstacles.ts';
import type { HorseSnapshot } from '../entities/horse/HorseHandling.ts';
import { pushOutStableObstacles } from './data/StableLayout.ts';
import type { HorseWasteSpotSnapshot } from './WorldTypes.ts';

export interface HorseWasteSpot {
  readonly id: number;
  readonly kind: 'manure' | 'urine';
  readonly horseId: string;
  readonly seq: number;
  readonly x: number;
  readonly z: number;
  age: number;
  cleanProgress: number;
}

const MAX_WASTE_AGE_SEC = 60.0;

export class HorseWasteTracker {
  public readonly spots: HorseWasteSpot[] = [];
  private readonly snaps: HorseWasteSpotSnapshot[] = [];
  private readonly lastPoop = new Map<string, number>();
  private readonly wasUrine = new Map<string, boolean>();
  private readonly urineSeq = new Map<string, number>();
  private readonly clampBody: MutableWalkerBody = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  private nextId = 1;

  private pushOutReachableSpot(rawX: number, rawZ: number, y: number): { readonly x: number; readonly z: number } {
    this.clampBody.x = rawX;
    this.clampBody.y = y;
    this.clampBody.z = rawZ;
    this.clampBody.vx = 0;
    this.clampBody.vz = 0;
    pushOutStableObstacles(this.clampBody, 0.34);
    return this.clampBody;
  }

  public syncFromHorses(horses: readonly HorseSnapshot[], dt: number): void {
    let writeIdx = 0;
    for (let i = 0; i < this.spots.length; i++) {
      const sp = this.spots[i];
      sp.age += dt;
      if (sp.age < MAX_WASTE_AGE_SEC && sp.cleanProgress < 1) {
        this.spots[writeIdx++] = sp;
      }
    }
    this.spots.length = writeIdx;

    for (const h of horses) {
      if (h.sheltered) continue;
      if (!this.lastPoop.has(h.id)) {
        this.lastPoop.set(h.id, h.poopCounter);
      } else {
        const prev = this.lastPoop.get(h.id)!;
        if (h.poopCounter > prev) {
          this.lastPoop.set(h.id, h.poopCounter);
          const pos = this.pushOutReachableSpot(h.x - Math.sin(h.yaw) * 0.78, h.z - Math.cos(h.yaw) * 0.78, h.y);
          this.spots.push({
            id: this.nextId++,
            kind: 'manure',
            horseId: h.id,
            seq: h.poopCounter,
            x: pos.x,
            z: pos.z,
            age: 0,
            cleanProgress: 0
          });
        }
      }

      const prevU = this.wasUrine.get(h.id) ?? false;
      if (h.urinating && !prevU) {
        const seq = (this.urineSeq.get(h.id) ?? 0) + 1;
        this.urineSeq.set(h.id, seq);
        const pos = this.pushOutReachableSpot(h.x - Math.sin(h.yaw) * 0.86, h.z - Math.cos(h.yaw) * 0.86, h.y);
        this.spots.push({
          id: this.nextId++,
          kind: 'urine',
          horseId: h.id,
          seq,
          x: pos.x,
          z: pos.z,
          age: 0,
          cleanProgress: 0
        });
      }
      this.wasUrine.set(h.id, h.urinating);
    }

    this.snaps.length = 0;
    for (const sp of this.spots) {
      this.snaps.push({
        id: sp.id,
        kind: sp.kind,
        horseId: sp.horseId,
        seq: sp.seq,
        x: sp.x,
        z: sp.z,
        cleanProgress: sp.cleanProgress
      });
    }
  }

  public getSnapshots(): readonly HorseWasteSpotSnapshot[] {
    return this.snaps;
  }
}