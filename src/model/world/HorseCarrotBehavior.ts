import type { ExplorerState } from '../entities/ExplorerStateTypes.ts';
import type { HorseModel } from '../entities/horse/HorseModel.ts';
import { hasStableWallLineOfSight } from './data/StableNavigation.ts';
import type { MountKind, WorldSnapshot } from './WorldTypes.ts';

interface HandOfferSession {
  horseId: string;
  manual: boolean;
  stage: 'offering' | 'biting' | 'chewing';
  handX: number;
  handY: number;
  handZ: number;
  offerWeight: number;
  biteProgress: number;
  age: number;
}

export class HorseCarrotBehavior {
  private idleTimer = 0;
  private cooldown = 2.0;
  private session: HandOfferSession | null = null;

  public canManualFeed(mountKind: MountKind, explorer: ExplorerState, horses: readonly HorseModel[]): boolean {
    if (mountKind !== 'foot' || this.session !== null) return false;
    return this.pickHorse(explorer.x, explorer.z, 5.8, horses, true) !== null;
  }

  public triggerManualFeed(explorer: ExplorerState, horses: readonly HorseModel[]): boolean {
    if (this.session || !explorer.grounded || explorer.flying || explorer.crouchBlend >= 0.25) return false;
    const nearby = this.pickHorse(explorer.x, explorer.z, 5.8, horses, true);
    if (!nearby) return false;
    this.idleTimer = 0;
    this.cooldown = 8.0;
    return this.beginOffer(explorer, nearby, true);
  }

  private beginOffer(explorer: ExplorerState, nearby: HorseModel, manual: boolean): boolean {
    const toH = Math.atan2(nearby.x - explorer.x, nearby.z - explorer.z);
    const hx = explorer.x + Math.sin(toH) * 0.56;
    const hy = explorer.y + 1.44;
    const hz = explorer.z + Math.cos(toH) * 0.56;
    if (!nearby.seekCarrot(hx, hz, manual)) return false;
    this.session = {
      horseId: nearby.id, manual, stage: 'offering',
      handX: hx, handY: hy, handZ: hz,
      offerWeight: 0.14, biteProgress: 0, age: 0
    };
    return true;
  }

  public tick(
    dt: number,
    mountKind: MountKind,
    explorer: ExplorerState,
    horses: readonly HorseModel[]
  ): void {
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (mountKind !== 'foot') {
      this.idleTimer = 0;
      for (const h of horses) if (h.occupied) h.cancelCarrot();
      this.session = null;
      return;
    }

    if (this.session) {
      const h = horses.find((x) => x.id === this.session!.horseId);
      const maxSpd = this.session.stage === 'offering' ? (this.session.manual ? 2.6 : 0.65) : 3.6;
      const distToHorse = h ? Math.hypot(h.x - explorer.x, h.z - explorer.z) : 99;
      const stillValid = explorer.grounded && !explorer.flying && explorer.crouchBlend < 0.25 && explorer.speed <= maxSpd && distToHorse < 9.5;
      if (!h || h.occupied || !stillValid) {
        h?.cancelCarrot();
        this.session = null;
        return;
      }
      this.session.age += dt;
      const toH = Math.atan2(h.x - explorer.x, h.z - explorer.z);
      this.session.handX = explorer.x + Math.sin(toH) * 0.56;
      this.session.handY = explorer.y + 1.44;
      this.session.handZ = explorer.z + Math.cos(toH) * 0.56;
      h.updateCarrotTarget(this.session.handX, this.session.handZ);

      const hs = h.getCarrotState();
      if (hs.stage === 'biting') this.session.stage = 'biting';
      else if (hs.stage === 'chewing') this.session.stage = 'chewing';
      this.session.biteProgress = hs.progress;

      const wantOffer = this.session.stage === 'offering' || this.session.stage === 'biting' ? 1 : 0;
      this.session.offerWeight += (wantOffer - this.session.offerWeight) * Math.min(1, dt * 7);

      if (h.consumeCarrotDone() || this.session.age > 16) {
        h.cancelCarrot();
        this.session = null;
      }
      return;
    }

    const standingIdle = explorer.grounded && !explorer.flying && explorer.speed < 0.25 && explorer.crouchBlend < 0.2;
    if (!standingIdle || this.cooldown > 0) {
      if (!standingIdle) this.idleTimer = 0;
      return;
    }

    const nearby = this.pickHorse(explorer.x, explorer.z, 12, horses, false);
    if (!nearby || nearby.hasPetVisitor()) {
      this.idleTimer = 0;
      return;
    }

    this.idleTimer += dt;
    if (this.idleTimer >= 7.5) {
      this.idleTimer = 0;
      this.cooldown = 14.0;
      this.beginOffer(explorer, nearby, false);
    }
  }

  private pickHorse(px: number, pz: number, maxDist: number, horses: readonly HorseModel[], force = false): HorseModel | null {
    let best: HorseModel | null = null;
    let bestD = maxDist;
    for (const h of horses) {
      if (h.sheltered || h.isBusyForCarrot(force)) continue;
      if (!hasStableWallLineOfSight(px, pz, h.x, h.z)) continue;
      const d = Math.hypot(h.x - px, h.z - pz);
      if (d < bestD) { bestD = d; best = h; }
    }
    return best;
  }

  public getSnapshot(): WorldSnapshot['carrot'] {
    if (!this.session) return null;
    return {
      stage: this.session.stage,
      horseId: this.session.horseId,
      handX: this.session.handX,
      handY: this.session.handY,
      handZ: this.session.handZ,
      offerWeight: this.session.offerWeight,
      biteProgress: this.session.biteProgress
    };
  }

  public getTossPulse(): number {
    return this.session?.offerWeight ?? 0;
  }
}