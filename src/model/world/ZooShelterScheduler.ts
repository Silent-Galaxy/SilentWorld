import { clamp, normAngle } from '../../core/MathUtils.ts';
import { ZOO_AVIARY_PERCHES, ZOO_SHELTERS, zooGroundHeight } from './data/ZooLayout.ts';
import type { ZooAnimalAgent } from './ZooHerdBehaviors.ts';
import { initSnakeSpine, sampleZooExhibitGround, syncSnakeSpine } from './ZooSnakeLogic.ts';

function canUseShelter(a: ZooAnimalAgent): boolean {
  return a.bp.role !== 'swimmer' && a.bp.role !== 'amphibian' && Boolean(ZOO_SHELTERS[a.bp.enclosureId]);
}

function stepToTarget(a: ZooAnimalAgent, tx: number, ty: number, tz: number, dt: number): number {
  const dx = tx - a.x;
  const dy = ty - a.y;
  const dz = tz - a.z;
  const isBird = a.bp.role === 'aviary_bird';
  const dist = isBird ? Math.hypot(dx, dy, dz) : Math.hypot(dx, dz);
  if (dist < 1e-4) return 0;
  const spd = isBird ? 5.8 : a.bp.kind === 'snake' ? 0.85 : 2.15;
  a.yaw = normAngle(a.yaw + normAngle(Math.atan2(dx, dz) - a.yaw) * Math.min(1, dt * 6));
  a.speed = spd;
  if (isBird) {
    a.action = 'fly';
    a.climb = clamp(dy / Math.max(0.5, dist), -0.5, 0.5);
    a.x += (dx / dist) * spd * dt;
    a.y = clamp(a.y + (dy / dist) * spd * dt, 0.35, 5.75);
    a.z += (dz / dist) * spd * dt;
  } else {
    a.action = 'walk';
    a.x += (dx / dist) * spd * dt;
    a.z += (dz / dist) * spd * dt;
    a.y = zooGroundHeight(a.x, a.z);
  }
  return dist;
}

export class ZooShelterScheduler {
  private readonly emergeTimers = new Map<string, number>();

  public initEnclosures(byEnc: ReadonlyMap<string, ZooAnimalAgent[]>): void {
    for (const [encId, peers] of byEnc) {
      this.emergeTimers.set(encId, 0.9);
      let outCount = 0;
      const initOutCap = encId === 'zoo_aviary' || encId === 'zoo_snakes' ? 2 : 1;
      for (let i = 0; i < peers.length; i++) {
        const a = peers[i];
        if (!canUseShelter(a)) {
          a.shelterState = 'out';
          continue;
        }
        const pickAviarySecond = encId === 'zoo_aviary' && i > 0 && a.bp.kind !== peers[0].bp.kind && outCount < initOutCap;
        const pickSnakeSecond = encId === 'zoo_snakes' && i === 1 && outCount < initOutCap;
        if (i === 0 || pickAviarySecond || pickSnakeSecond) {
          a.shelterState = 'out';
          a.emergeStage = 0;
          a.shiftTimer = 24 + (a.bp.seed % 14);
          outCount++;
        } else {
          const sh = ZOO_SHELTERS[encId];
          a.shelterState = 'sheltered';
          a.emergeStage = 0;
          a.x = sh.insidePos[0];
          a.y = sh.insidePos[1];
          a.z = sh.insidePos[2];
          a.speed = 0;
          a.state = 'idle';
          a.action = a.bp.role === 'aviary_bird' ? 'perch' : 'stand';
          a.shiftTimer = 16 + i * 3.5;
        }
      }
    }
  }

  public updateEnclosure(
    encId: string,
    peers: readonly ZooAnimalAgent[],
    px: number,
    pz: number,
    crowdBudget: number,
    dt: number
  ): void {
    if (peers.length === 0 || !canUseShelter(peers[0])) return;
    const e = peers[0].enc;
    const encCx = (e.minX + e.maxX) * 0.5;
    const encCz = (e.minZ + e.maxZ) * 0.5;
    const distSq = (px - encCx) ** 2 + (pz - encCz) ** 2;
    const playerInZone = distSq <= 74 * 74;
    const nearFocus = distSq <= 20 * 20 ? 1 : 0;

    const initOutCap = encId === 'zoo_aviary' ? 2 : 1;
    const baseCap = !playerInZone
      ? initOutCap
      : encId === 'zoo_aviary'
        ? (crowdBudget >= 0.82 ? 5 : crowdBudget >= 0.5 ? 3 : 2)
        : encId === 'zoo_snakes'
          ? (crowdBudget >= 0.82 ? 7 : crowdBudget >= 0.5 ? 4 : 2)
          : (crowdBudget >= 0.85 ? 5 : crowdBudget >= 0.55 ? 3 : crowdBudget >= 0.38 ? 2 : 1);
    const maxOut = Math.min(peers.length, baseCap + nearFocus);

    let activeCount = 0;
    let retreatingCount = 0;
    let hasSheltered = false;
    for (let i = 0; i < peers.length; i++) {
      const s = peers[i].shelterState;
      if (s === 'out' || s === 'emerging') activeCount++;
      else if (s === 'retreating') retreatingCount++;
      else hasSheltered = true;
    }

    let cd = Math.max(0, (this.emergeTimers.get(encId) ?? 0) - dt);
    if (playerInZone && activeCount + retreatingCount < maxOut && hasSheltered && cd <= 0) {
      for (let i = 0; i < peers.length; i++) {
        const a = peers[i];
        if (a.shelterState !== 'sheltered') continue;
        const sh = ZOO_SHELTERS[encId];
        a.x = sh.insidePos[0];
        a.y = sh.insidePos[1];
        a.z = sh.insidePos[2];
        a.shelterState = 'emerging';
        a.emergeStage = 0;
        a.targetX = sh.doorPos[0];
        a.targetY = sh.doorPos[1];
        a.targetZ = sh.doorPos[2];
        a.yaw = Math.atan2(sh.doorPos[0] - a.x, sh.doorPos[2] - a.z);
        a.moveTimer = 0;
        a.lookX = null;
        a.lookZ = null;
        a.shiftTimer = 22 + (a.bp.seed % 12);
        if (a.bp.kind === 'snake') initSnakeSpine(a);
        a.state = a.bp.role === 'aviary_bird' ? 'flying' : 'moving';
        a.action = a.bp.role === 'aviary_bird' ? 'takeoff' : 'walk';
        cd = a.bp.kind === 'snake' ? 1.55 : 1.35;
        activeCount++;
        break;
      }
    }
    this.emergeTimers.set(encId, cd);

    for (let i = 1; i < peers.length; i++) {
      const a = peers[i];
      if (a.shelterState !== 'out') continue;
      if (encId === 'zoo_aviary' && i === peers.findIndex((p) => p.bp.kind !== peers[0].bp.kind)) continue;
      a.shiftTimer -= dt;
      const needTrim = activeCount > maxOut;
      const wantSwap = playerInZone && hasSheltered && activeCount >= 2 && a.shiftTimer <= 0 && cd <= 0;
      if ((needTrim || wantSwap) && a.action !== 'run') {
        const sh = ZOO_SHELTERS[encId];
        a.shelterState = 'retreating';
        a.emergeStage = 0;
        a.targetX = sh.doorPos[0];
        a.targetY = sh.doorPos[1];
        a.targetZ = sh.doorPos[2];
        a.moveTimer = 0;
        a.lookX = null;
        a.lookZ = null;
        activeCount--;
        if (wantSwap) cd = 1.35;
        if (activeCount <= maxOut && !wantSwap) break;
      }
    }
  }

  public stepShelterTransition(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], dt: number): boolean {
    if (a.shelterState === 'sheltered') return true;
    const sh = ZOO_SHELTERS[a.bp.enclosureId];
    if (!sh) return false;

    if (a.shelterState === 'emerging') {
      a.moveTimer += dt;
      const dist = stepToTarget(a, a.targetX, a.targetY, a.targetZ, dt);
      if (a.bp.kind === 'snake') syncSnakeSpine(a);
      if (a.emergeStage === 0 && (dist < 0.55 || a.moveTimer > 4.0)) {
        a.emergeStage = 1;
        a.moveTimer = 0;
        if (a.bp.role === 'aviary_bird') {
          const base = Math.abs(a.bp.seed) % ZOO_AVIARY_PERCHES.length;
          let pick = base;
          for (let k = 0; k < ZOO_AVIARY_PERCHES.length; k++) {
            const idx = (base + k) % ZOO_AVIARY_PERCHES.length;
            if (!peers.some((p) => p !== a && p.shelterState === 'out' && p.perchIdx === idx)) { pick = idx; break; }
          }
          a.perchIdx = pick;
          const pr = ZOO_AVIARY_PERCHES[pick];
          a.targetX = pr[0]; a.targetY = pr[1]; a.targetZ = pr[2];
        } else {
          const fan = ((a.bp.seed % 5) - 2) * 0.45;
          a.targetX = clamp(sh.exitPos[0] + (sh.facing === 's' ? fan : 0), a.enc.minX + a.fencePad, a.enc.maxX - a.fencePad);
          a.targetZ = clamp(sh.exitPos[2] + (sh.facing === 'e' ? fan : 0), a.enc.minZ + a.fencePad, a.enc.maxZ - a.fencePad);
          a.targetY = a.bp.kind === 'snake' ? sampleZooExhibitGround(a.targetX, a.targetZ) : zooGroundHeight(a.targetX, a.targetZ);
        }
      } else if (a.emergeStage === 1 && (dist < 0.75 || a.moveTimer > 6.5)) {
        a.x = a.targetX; a.y = a.targetY; a.z = a.targetZ;
        if (a.bp.kind === 'snake') syncSnakeSpine(a);
        a.speed = 0; a.climb = 0; a.shelterState = 'out';
        a.state = a.bp.role === 'aviary_bird' ? 'acting' : 'idle';
        a.action = a.bp.role === 'aviary_bird' ? 'perch' : 'stand';
        a.timer = a.bp.role === 'aviary_bird' ? 4.5 + (a.bp.seed % 4) : 0.65;
      }
      return true;
    }

    if (a.shelterState !== 'retreating') return false;
    a.moveTimer += dt;
    const dist = stepToTarget(a, a.targetX, a.targetY, a.targetZ, dt);
    if (a.bp.kind === 'snake') syncSnakeSpine(a);
    if (a.emergeStage === 0 && (dist < 0.85 || a.moveTimer > 9.0)) {
      a.emergeStage = 1;
      a.moveTimer = 0;
      a.targetX = sh.insidePos[0];
      a.targetY = sh.insidePos[1];
      a.targetZ = sh.insidePos[2];
    } else if (a.emergeStage === 1 && (dist < 0.65 || a.moveTimer > 3.5)) {
      a.x = sh.insidePos[0];
      a.y = sh.insidePos[1];
      a.z = sh.insidePos[2];
      a.speed = 0;
      a.climb = 0;
      a.state = 'idle';
      a.action = a.bp.role === 'aviary_bird' ? 'perch' : 'stand';
      a.shelterState = 'sheltered';
    }
    return true;
  }
}