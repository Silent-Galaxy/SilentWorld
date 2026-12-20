import { normAngle } from '../../core/MathUtils.ts';
import type { RanchAnimalAgent } from './data/StableHerdRoster.ts';
import { STABLE_BARN_STALLS, STABLE_PADDOCK_BOUNDS } from './data/StableLayout.ts';
import { computeStablePortalWaypoint } from './data/StableNavigation.ts';
import { sampleTerrainHeight } from './TerrainSampler.ts';

const LEADER_IDS = new Set(['ranch_dog', 'ranch_goat']);

function stepToward(a: RanchAnimalAgent, tx: number, tz: number, usePortal: boolean, nav: { x: number; z: number }, dt: number): number {
  const dx = tx - a.x;
  const dz = tz - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-4) return 0;
  let gx = tx;
  let gz = tz;
  if (usePortal) {
    computeStablePortalWaypoint(a.x, a.z, tx, tz, nav);
    gx = nav.x;
    gz = nav.z;
  }
  const ndx = gx - a.x;
  const ndz = gz - a.z;
  const wantYaw = Math.atan2(ndx, ndz);
  a.yaw = normAngle(a.yaw + normAngle(wantYaw - a.yaw) * Math.min(1, dt * 5.2));
  const spd = a.kind === 'dog' ? 2.1 : 1.55;
  a.speed = spd;
  a.action = 'walk';
  a.x += Math.sin(a.yaw) * spd * dt;
  a.z += Math.cos(a.yaw) * spd * dt;
  a.y = sampleTerrainHeight(a.x, a.z);
  return dist;
}

export class StableShelterScheduler {
  private emergeTimer = 0.8;
  private readonly navScratch = { x: 0, z: 0 };

  public initRoster(agents: readonly RanchAnimalAgent[]): void {
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      a.stallIdx = i % STABLE_BARN_STALLS.length;
      if (LEADER_IDS.has(a.id)) {
        a.shelterState = 'out';
        a.emergeStage = 0;
        a.shiftTimer = 24 + (a.seed % 12);
      } else {
        const st = STABLE_BARN_STALLS[a.stallIdx];
        a.shelterState = 'sheltered';
        a.emergeStage = 0;
        a.x = st.inside[0];
        a.z = st.inside[1];
        a.y = sampleTerrainHeight(a.x, a.z);
        a.speed = 0;
        a.action = 'stand';
        a.shiftTimer = 18 + i * 4;
      }
    }
  }

  public update(agents: readonly RanchAnimalAgent[], px: number, pz: number, crowdBudget: number, dt: number): void {
    const b = STABLE_PADDOCK_BOUNDS;
    const dSq = (px - b.centerX) ** 2 + (pz - b.centerZ) ** 2;
    const playerNear = dSq <= 58 * 58;
    const baseCap = !playerNear ? 2 : crowdBudget >= 0.72 ? agents.length : crowdBudget >= 0.48 ? 3 : 2;
    const maxOut = Math.min(agents.length, baseCap);

    let active = 0;
    let retreating = 0;
    let hasSheltered = false;
    for (let i = 0; i < agents.length; i++) {
      const s = agents[i].shelterState;
      if (s === 'out' || s === 'emerging') active++;
      else if (s === 'retreating') retreating++;
      else hasSheltered = true;
    }

    this.emergeTimer = Math.max(0, this.emergeTimer - dt);
    if (playerNear && active + retreating < maxOut && hasSheltered && this.emergeTimer <= 0) {
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (a.shelterState !== 'sheltered') continue;
        const st = STABLE_BARN_STALLS[a.stallIdx];
        a.x = st.inside[0];
        a.z = st.inside[1];
        a.y = sampleTerrainHeight(a.x, a.z);
        a.shelterState = 'emerging';
        a.emergeStage = 0;
        a.targetX = st.door[0];
        a.targetZ = st.door[1];
        a.moveTimer = 0;
        a.action = 'walk';
        a.shiftTimer = 24 + (a.seed % 12);
        this.emergeTimer = 1.4;
        active++;
        break;
      }
    }

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.shelterState !== 'out' || LEADER_IDS.has(a.id)) continue;
      a.shiftTimer -= dt;
      if (active > maxOut || (playerNear && hasSheltered && a.shiftTimer <= 0 && this.emergeTimer <= 0)) {
        const st = STABLE_BARN_STALLS[a.stallIdx];
        a.shelterState = 'retreating';
        a.emergeStage = 0;
        a.targetX = st.door[0];
        a.targetZ = st.door[1];
        a.moveTimer = 0;
        a.lookX = null;
        a.lookZ = null;
        active--;
        if (active <= maxOut) { this.emergeTimer = 1.4; break; }
      }
    }
  }

  public stepTransition(a: RanchAnimalAgent, dt: number): boolean {
    if (a.shelterState === 'sheltered') return true;
    const st = STABLE_BARN_STALLS[a.stallIdx];
    if (a.shelterState === 'emerging') {
      a.moveTimer += dt;
      const d = stepToward(a, a.targetX, a.targetZ, false, this.navScratch, dt);
      if (a.emergeStage === 0 && (d < 0.7 || a.moveTimer > 4.5)) {
        a.emergeStage = 1;
        a.moveTimer = 0;
        a.targetX = st.exit[0];
        a.targetZ = st.exit[1] + ((a.seed % 3) - 1) * 0.9;
      } else if (a.emergeStage === 1 && (d < 0.8 || a.moveTimer > 4.5)) {
        a.shelterState = 'out';
        a.speed = 0;
        a.action = 'stand';
        a.actionTimer = 0.5;
      }
      return true;
    }
    if (a.shelterState !== 'retreating') return false;
    a.moveTimer += dt;
    const d = stepToward(a, a.targetX, a.targetZ, a.emergeStage === 0, this.navScratch, dt);
    if (a.emergeStage === 0 && (d < 0.95 || a.moveTimer > 9.0)) {
      a.emergeStage = 1;
      a.moveTimer = 0;
      a.targetX = st.inside[0];
      a.targetZ = st.inside[1];
    } else if (a.emergeStage === 1 && (d < 0.7 || a.moveTimer > 4.5)) {
      a.x = st.inside[0];
      a.z = st.inside[1];
      a.y = sampleTerrainHeight(a.x, a.z);
      a.speed = 0;
      a.action = 'stand';
      a.shelterState = 'sheltered';
    }
    return true;
  }
}