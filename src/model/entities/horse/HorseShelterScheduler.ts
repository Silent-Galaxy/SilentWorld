import { STABLE_BARN_STALLS, STABLE_PADDOCK_BOUNDS } from '../../world/data/StableLayout.ts';
import { computeStablePortalWaypoint, isInsideStablePaddock, type NavPoint2D } from '../../world/data/StableNavigation.ts';
import type { HorseModel } from './HorseModel.ts';

type ShelterState = 'out' | 'emerging' | 'retreating' | 'sheltered';

interface HorseShelterSlot {
  readonly isLeader: boolean;
  stallIdx: number;
  state: ShelterState;
  emergeStage: 0 | 1 | 2;
  shiftTimer: number;
  moveTimer: number;
  targetX: number;
  targetZ: number;
}

export class HorseShelterScheduler {
  private readonly slots = new Map<HorseModel, HorseShelterSlot>();
  private readonly navScratch: NavPoint2D = { x: 0, z: 0 };
  private readonly targetOut: NavPoint2D = { x: 0, z: 0 };
  private emergeTimer = 1.1;

  public initRoster(horses: readonly HorseModel[]): void {
    this.slots.clear();
    let stableSeq = 0;
    for (let i = 0; i < horses.length; i++) {
      const h = horses[i];
      if (h.id === 'horse_kurd' || !isInsideStablePaddock(h.x, h.z)) continue;
      const isLeader = stableSeq === 0;
      const stallIdx = isLeader ? 0 : stableSeq === 3 ? 1 : stableSeq % STABLE_BARN_STALLS.length;
      stableSeq++;
      if (isLeader) {
        this.slots.set(h, {
          isLeader: true, stallIdx, state: 'out', emergeStage: 0,
          shiftTimer: 26 + (h.seed % 10), moveTimer: 0, targetX: h.x, targetZ: h.z
        });
        h.setSheltered(false, h.x, h.z, h.yaw);
      } else {
        const st = STABLE_BARN_STALLS[stallIdx];
        this.slots.set(h, {
          isLeader: false, stallIdx, state: 'sheltered', emergeStage: 0,
          shiftTimer: 20 + stableSeq * 4, moveTimer: 0, targetX: st.inside[0], targetZ: st.inside[1]
        });
        h.setSheltered(true, st.inside[0], st.inside[1], -Math.PI * 0.5);
      }
    }
  }

  private pickFreeStall(horses: readonly HorseModel[], self: HorseModel, preferred: number): number {
    for (let offset = 0; offset < STABLE_BARN_STALLS.length; offset++) {
      const idx = (preferred + offset) % STABLE_BARN_STALLS.length;
      const sz = STABLE_BARN_STALLS[idx].inside[1];
      let busy = false;
      for (let i = 0; i < horses.length; i++) {
        const o = horses[i];
        if (o === self || o.sheltered) continue;
        if (o.x >= 49.5 && o.x <= 57.6 && Math.abs(o.z - sz) < 2.2) { busy = true; break; }
        const os = this.slots.get(o);
        if (os && (os.state === 'emerging' || os.state === 'retreating') && os.stallIdx === idx) { busy = true; break; }
      }
      if (!busy) return idx;
    }
    return preferred % STABLE_BARN_STALLS.length;
  }

  public update(horses: readonly HorseModel[], px: number, pz: number, crowdBudget: number, dt: number): void {
    if (this.slots.size === 0) return;

    const b = STABLE_PADDOCK_BOUNDS;
    const dSq = (px - b.centerX) ** 2 + (pz - b.centerZ) ** 2;
    const playerNear = dSq <= 58 * 58;
    const nearFocus = playerNear && dSq <= 26 * 26 && crowdBudget >= 0.65 ? 1 : 0;
    const baseCap = !playerNear ? 1 : crowdBudget >= 0.5 ? 2 : 1;

    let eligibleCount = 0;
    let activeCount = 0;
    let retreatingCount = 0;
    let hasSheltered = false;

    for (let i = 0; i < horses.length; i++) {
      const h = horses[i];
      const slot = this.slots.get(h);
      if (!slot) continue;
      if (h.occupied || (!h.sheltered && slot.state === 'sheltered')) {
        slot.state = 'out';
        slot.moveTimer = 0;
      }
      if (slot.state !== 'sheltered' && !isInsideStablePaddock(h.x, h.z)) {
        if (slot.state !== 'out') slot.state = 'out';
        continue;
      }
      eligibleCount++;
      if (slot.state === 'out' || slot.state === 'emerging') activeCount++;
      else if (slot.state === 'retreating') retreatingCount++;
      else hasSheltered = true;
    }

    const maxOut = Math.min(eligibleCount, baseCap + nearFocus);
    this.emergeTimer = Math.max(0, this.emergeTimer - dt);

    if (playerNear && activeCount + retreatingCount < maxOut && hasSheltered && this.emergeTimer <= 0) {
      for (let i = 0; i < horses.length; i++) {
        const h = horses[i];
        const slot = this.slots.get(h);
        if (!slot || slot.state !== 'sheltered') continue;
        const stallIdx = this.pickFreeStall(horses, h, slot.stallIdx);
        const st = STABLE_BARN_STALLS[stallIdx];
        slot.stallIdx = stallIdx;
        slot.state = 'emerging';
        slot.emergeStage = 0;
        slot.moveTimer = 0;
        slot.targetX = 51.4;
        slot.targetZ = st.inside[1];
        slot.shiftTimer = 18 + (h.seed % 10);
        h.setSheltered(false, st.inside[0], st.inside[1], -Math.PI * 0.5);
        this.emergeTimer = 1.65;
        activeCount++;
        break;
      }
    }

    for (let i = 0; i < horses.length; i++) {
      const h = horses[i];
      const slot = this.slots.get(h);
      if (!slot || slot.isLeader || slot.state !== 'out') continue;
      if (h.occupied || !isInsideStablePaddock(h.x, h.z)) continue;
      slot.shiftTimer -= dt;
      const busyNearPlayer = h.isBusyForCarrot() || h.hasPetVisitor() || (h.x - px) ** 2 + (h.z - pz) ** 2 < 25;
      if (busyNearPlayer) continue;

      const needTrim = activeCount > maxOut;
      const wantSwap = playerNear && hasSheltered && activeCount >= 2 && slot.shiftTimer <= 0 && this.emergeTimer <= 0;
      if (needTrim || wantSwap) {
        const stallIdx = this.pickFreeStall(horses, h, slot.stallIdx);
        slot.stallIdx = stallIdx;
        slot.state = 'retreating';
        slot.emergeStage = 0;
        slot.moveTimer = 0;
        slot.targetX = 51.8;
        slot.targetZ = 25.65;
        activeCount--;
        if (wantSwap) {
          this.emergeTimer = 1.65;
          break;
        }
        if (activeCount <= maxOut) break;
      }
    }
  }

  public stepAndGetTarget(h: HorseModel, dt: number): NavPoint2D | null {
    const slot = this.slots.get(h);
    if (!slot) return null;
    if (h.occupied) {
      slot.state = 'out';
      return null;
    }
    if (slot.state === 'out' || slot.state === 'sheltered') return null;

    const st = STABLE_BARN_STALLS[slot.stallIdx];
    slot.moveTimer += dt;
    const dist = Math.hypot(slot.targetX - h.x, slot.targetZ - h.z);

    if (slot.state === 'emerging') {
      if (slot.emergeStage === 0 && (dist < 0.85 || slot.moveTimer > 4.5)) {
        slot.emergeStage = 1;
        slot.moveTimer = 0;
        slot.targetX = 45.6;
        slot.targetZ = 25.6 + (slot.stallIdx - 1) * 1.4;
      } else if (slot.emergeStage === 1 && (dist < 1.05 || slot.moveTimer > 6.0)) {
        slot.state = 'out';
        slot.emergeStage = 0;
        slot.moveTimer = 0;
        h.kickstartRoam();
        return null;
      }
      if (slot.emergeStage === 1) {
        computeStablePortalWaypoint(h.x, h.z, slot.targetX, slot.targetZ, this.navScratch);
        this.targetOut.x = this.navScratch.x;
        this.targetOut.z = this.navScratch.z;
      } else {
        this.targetOut.x = slot.targetX;
        this.targetOut.z = slot.targetZ;
      }
      return this.targetOut;
    }

    if (slot.emergeStage === 0) {
      if (slot.moveTimer > 16.0) {
        slot.state = 'sheltered';
        slot.emergeStage = 0;
        slot.moveTimer = 0;
        h.setSheltered(true, st.inside[0], st.inside[1], -Math.PI * 0.5);
        return null;
      }
      if (dist < 0.95) {
        slot.moveTimer = 0;
        if (slot.stallIdx === 1) {
          slot.emergeStage = 2;
          slot.targetX = st.inside[0];
          slot.targetZ = st.inside[1];
        } else {
          slot.emergeStage = 1;
          slot.targetX = 51.8;
          slot.targetZ = st.inside[1];
        }
      }
    } else if (slot.emergeStage === 1) {
      if (dist < 0.75 || slot.moveTimer > 4.0) {
        slot.emergeStage = 2;
        slot.moveTimer = 0;
        slot.targetX = st.inside[0];
        slot.targetZ = st.inside[1];
      }
    } else if (dist < 0.85 || slot.moveTimer > 5.0) {
      slot.state = 'sheltered';
      slot.emergeStage = 0;
      slot.moveTimer = 0;
      h.setSheltered(true, st.inside[0], st.inside[1], -Math.PI * 0.5);
      return null;
    }

    if (slot.emergeStage === 0) {
      computeStablePortalWaypoint(h.x, h.z, slot.targetX, slot.targetZ, this.navScratch);
      this.targetOut.x = this.navScratch.x;
      this.targetOut.z = this.navScratch.z;
    } else {
      this.targetOut.x = slot.targetX;
      this.targetOut.z = slot.targetZ;
    }
    return this.targetOut;
  }
}