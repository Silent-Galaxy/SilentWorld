import { clamp, normAngle } from '../../core/MathUtils.ts';
import { ZOO_ENCLOSURES, zooGroundHeight } from './data/ZooLayout.ts';
import { hasZooWallLineOfSight, pushOutZooObstacles } from './data/ZooNavigation.ts';
import type { TimeOfDay } from './WorldConfig.ts';
import type { ZooAnimalAgent } from './ZooHerdBehaviors.ts';

const SPINE_N = 6;
const SNAKE_COILED = new Set(['coil', 'sleep', 'sit']);
const SNAKE_ENC = ZOO_ENCLOSURES.find((e) => e.id === 'zoo_snakes');

function domeHeight(dx: number, dz: number, rampR: number, height: number): number {
  const dSq = dx * dx + dz * dz;
  if (dSq >= rampR * rampR) return 0;
  const u = 1 - dSq / (rampR * rampR);
  return height * u * Math.sqrt(u);
}

export function sampleZooExhibitGround(x: number, z: number): number {
  let y = zooGroundHeight(x, z);
  if (!SNAKE_ENC) return y;
  if (x < SNAKE_ENC.minX || x > SNAKE_ENC.maxX || z < SNAKE_ENC.minZ || z > SNAKE_ENC.maxZ) return y;
  for (let i = 0; i < SNAKE_ENC.boulders.length; i++) {
    const b = SNAKE_ENC.boulders[i];
    const s = b.scale;
    const hMain = domeHeight(x - b.x, z - b.z, s * 1.65, s * 1.08);
    const hShoulder = domeHeight(x - (b.x + s * 0.52), z - (b.z - s * 0.32), s * 1.02, s * 0.72);
    const hPebble = domeHeight(x - (b.x - s * 0.48), z - (b.z + s * 0.36), s * 0.72, s * 0.48);
    const top = 0.02 + Math.max(hMain, hShoulder, hPebble);
    if (top > y) y = top;
  }
  return y;
}

export function getSnakeDimensions(a: ZooAnimalAgent): { len: number; rad: number } {
  const s = a.bp.sizeOverride ?? 1;
  const sh = a.bp.shapeOverride;
  const len = 1.2 * (sh?.length ?? 1) * s;
  const baseW = a.bp.variant === 'rattlesnake' ? 0.028 : 0.015;
  const rad = clamp(baseW * (sh?.girth ?? 1) * s * 1.45, 0.24, 0.42);
  return { len, rad };
}

export function initSnakeSpine(a: ZooAnimalAgent): void {
  const { len } = getSnakeDimensions(a);
  a.bodyLen = len;
  a.spineX = new Float64Array(SPINE_N);
  a.spineZ = new Float64Array(SPINE_N);
  const seg = len / (SPINE_N - 1);
  const fx = Math.sin(a.yaw);
  const fz = Math.cos(a.yaw);
  for (let i = 0; i < SPINE_N; i++) {
    a.spineX[i] = clamp(a.x - fx * seg * i, a.enc.minX + 0.6, a.enc.maxX - 0.6);
    a.spineZ[i] = clamp(a.z - fz * seg * i, a.enc.minZ + 0.6, a.enc.maxZ - 0.6);
  }
}

export function syncSnakeSpine(a: ZooAnimalAgent): void {
  if (!a.spineX || !a.spineZ) initSnakeSpine(a);
  const sx = a.spineX!;
  const sz = a.spineZ!;
  const len = a.bodyLen ?? 4.5;
  const seg = SNAKE_COILED.has(a.action) ? Math.min(0.24, len * 0.05) : len / (SPINE_N - 1);
  sx[0] = a.x;
  sz[0] = a.z;
  for (let i = 1; i < SPINE_N; i++) {
    const dx = sx[i] - sx[i - 1];
    const dz = sz[i] - sz[i - 1];
    const d = Math.hypot(dx, dz);
    if (d > 1e-4) {
      const k = seg / d;
      sx[i] = sx[i - 1] + dx * k;
      sz[i] = sz[i - 1] + dz * k;
    } else {
      sx[i] = sx[i - 1] - Math.sin(a.yaw) * seg;
      sz[i] = sz[i - 1] - Math.cos(a.yaw) * seg;
    }
  }
}

export function isPointNearSnakeBody(x: number, z: number, r: number, peers: readonly ZooAnimalAgent[], self: ZooAnimalAgent): boolean {
  for (let i = 0; i < peers.length; i++) {
    const p = peers[i];
    if (p === self || p.shelterState === 'sheltered' || p.bp.kind !== 'snake' || !p.spineX || !p.spineZ) continue;
    const pRad = SNAKE_COILED.has(p.action) ? 1.05 : 0.45;
    const minSq = (r + pRad) * (r + pRad);
    for (let k = 0; k < SPINE_N; k++) {
      const dx = x - p.spineX[k];
      const dz = z - p.spineZ[k];
      if (dx * dx + dz * dz < minSq) return true;
    }
  }
  return false;
}

function stepSnakeMovement(a: ZooAnimalAgent, wantSpd: number, dt: number): void {
  const dx = a.targetX - a.x;
  const dz = a.targetZ - a.z;
  const dGoal = Math.max(0.01, Math.hypot(dx, dz));
  let dirX = dx / dGoal;
  let dirZ = dz / dGoal;

  const { rad } = getSnakeDimensions(a);
  const fx = Math.sin(a.yaw);
  const fz = Math.cos(a.yaw);
  if (a.enc.waterBowlR > 0) {
    const ox = a.enc.waterLookAt[0] - a.x;
    const oz = a.enc.waterLookAt[1] - a.z;
    const proj = ox * fx + oz * fz;
    const side = ox * fz - oz * fx;
    const clear = a.enc.waterBowlR + rad + 0.6;
    if (proj > -0.2 && proj < 2.2 && Math.abs(side) < clear) {
      const turnDir = side >= 0 ? -1 : 1;
      dirX += fz * turnDir * 1.6;
      dirZ -= fx * turnDir * 1.6;
    }
  }

  const wantYaw = Math.atan2(dirX, dirZ);
  const maxTurn = (a.bp.variant === 'rattlesnake' ? 1.15 : 1.45) * dt;
  a.yaw = normAngle(a.yaw + clamp(normAngle(wantYaw - a.yaw), -maxTurn, maxTurn));
  a.speed += (wantSpd - a.speed) * Math.min(1, dt * 4.2);
  a.x += Math.sin(a.yaw) * a.speed * dt;
  a.z += Math.cos(a.yaw) * a.speed * dt;
  a.y = sampleZooExhibitGround(a.x, a.z);
}

const bodyScratch = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };

export function resolveSnakePhysics(
  a: ZooAnimalAgent,
  peers: readonly ZooAnimalAgent[],
  player: { readonly x: number; readonly y: number; readonly z: number },
  onFoot: boolean
): void {
  syncSnakeSpine(a);
  if (a.state !== 'moving' && a.action !== 'stand' && a.action !== 'jump') return;

  const { rad } = getSnakeDimensions(a);
  bodyScratch.x = a.x;
  bodyScratch.y = 4.2;
  bodyScratch.z = a.z;
  bodyScratch.vx = 0;
  bodyScratch.vz = 0;

  for (let i = 0; i < peers.length; i++) {
    const p = peers[i];
    if (p === a || p.shelterState === 'sheltered' || p.bp.kind !== 'snake') continue;
    const dx = bodyScratch.x - p.x;
    const dz = bodyScratch.z - p.z;
    const minD = rad * 1.9 + 0.12;
    const dSq = dx * dx + dz * dz;
    if (dSq < minD * minD && dSq > 1e-4) {
      const d = Math.sqrt(dSq);
      const push = (minD - d) * 0.45;
      bodyScratch.x += (dx / d) * push;
      bodyScratch.z += (dz / d) * push;
    }
  }

  if (a.enc.waterBowlR > 0) {
    const dx = bodyScratch.x - a.enc.waterLookAt[0];
    const dz = bodyScratch.z - a.enc.waterLookAt[1];
    const minW = a.enc.waterBowlR * 1.15 + rad;
    const dSq = dx * dx + dz * dz;
    if (dSq < minW * minW && dSq > 1e-4) {
      const d = Math.sqrt(dSq);
      bodyScratch.x = a.enc.waterLookAt[0] + (dx / d) * minW;
      bodyScratch.z = a.enc.waterLookAt[1] + (dz / d) * minW;
    }
  }

  if (onFoot && Math.abs(player.y - a.y) < 1.6) {
    const dx = bodyScratch.x - player.x;
    const dz = bodyScratch.z - player.z;
    const minP = rad + 0.56;
    const dSq = dx * dx + dz * dz;
    if (dSq < minP * minP && dSq > 1e-4) {
      const d = Math.sqrt(dSq);
      bodyScratch.x = player.x + (dx / d) * minP;
      bodyScratch.z = player.z + (dz / d) * minP;
    }
  }

  pushOutZooObstacles(bodyScratch, rad);
  bodyScratch.x = clamp(bodyScratch.x, a.enc.minX + a.fencePad, a.enc.maxX - a.fencePad);
  bodyScratch.z = clamp(bodyScratch.z, a.enc.minZ + a.fencePad, a.enc.maxZ - a.fencePad);
  if (!hasZooWallLineOfSight(a.prevX, a.prevZ, bodyScratch.x, bodyScratch.z, 0.04)) {
    bodyScratch.x = a.prevX;
    bodyScratch.z = a.prevZ;
  }
  a.x = bodyScratch.x;
  a.z = bodyScratch.z;
  a.y = sampleZooExhibitGround(a.x, a.z);
  a.spineX![0] = a.x;
  a.spineZ![0] = a.z;
}

export function tickZooSnakeAgent(
  a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[],
  px: number, py: number, pz: number, timeOfDay: TimeOfDay, dt: number
): void {
  a.hunger = clamp(a.hunger + dt * 0.9, 0, 100);
  a.thirst = clamp(a.thirst + dt * 1.0, 0, 100);
  a.energy = clamp(a.energy - dt * (a.state === 'moving' ? 1.2 : 0.25), 0, 100);
  a.reactCooldown = Math.max(0, a.reactCooldown - dt);

  const isViper = a.bp.variant === 'rattlesnake';
  const trait = a.bp.seed % 4;
  const dPlayer = Math.hypot(px - a.x, pz - a.z);
  if (a.reactCooldown <= 0 && dPlayer < 8.5 && hasZooWallLineOfSight(a.x, a.z, px, pz)) {
    a.lookX = px; a.lookY = py + 1.1; a.lookZ = pz;
    if (a.state !== 'moving' && (isViper || trait === 3 || dPlayer < 5.5)) {
      a.state = 'acting'; a.speed = 0;
      a.action = dPlayer < 4.8 && (trait === 1 || trait === 3) ? 'strike' : 'sit';
      a.timer = a.action === 'strike' ? 2.2 : 4.4;
      a.reactCooldown = 6.5;
      return;
    }
  }

  let prey: ZooAnimalAgent | null = null;
  let preyDist = 5.4;
  for (let i = 0; i < peers.length; i++) {
    const p = peers[i];
    if (p.shelterState === 'sheltered' || (p.bp.kind !== 'rat' && p.bp.kind !== 'spider')) continue;
    const d = Math.hypot(p.x - a.x, p.z - a.z);
    if (d < preyDist) { preyDist = d; prey = p; }
  }
  if (prey && a.reactCooldown <= 0 && a.state !== 'moving') {
    a.lookX = prey.x; a.lookY = prey.y + 0.12; a.lookZ = prey.z;
    a.state = 'acting'; a.speed = 0;
    a.action = preyDist < 2.6 ? 'eat' : 'strike';
    a.timer = a.action === 'eat' ? 5.2 : 2.1;
    a.hunger = Math.max(0, a.hunger - 35);
    a.reactCooldown = 7.2;
    return;
  }

  if (a.state === 'moving') {
    a.moveTimer += dt;
    const spd = trait === 1 || trait === 2 ? (isViper ? 0.62 : 0.78) : (isViper ? 0.52 : 0.68);
    stepSnakeMovement(a, spd, dt);
    if (Math.hypot(a.targetX - a.x, a.targetZ - a.z) < 1.1 || a.moveTimer > 8.5) {
      a.speed = 0;
      if (a.pendingAction) {
        const act = a.pendingAction; a.pendingAction = null; a.state = 'acting'; a.action = act;
        a.timer = act === 'sleep' ? 8.0 : act === 'coil' || act === 'lie' ? 6.0 : act === 'eat' ? 5.2 : 3.8;
        if (act === 'drink') a.thirst = 0; else if (act === 'eat') a.hunger = 0; else if (act === 'sleep' || act === 'lie' || act === 'coil') a.energy = 100;
      } else { a.state = 'idle'; a.action = 'stand'; a.timer = 1.0 + (a.bp.seed % 3) * 0.45; }
    }
    return;
  }

  a.speed = 0; a.timer -= dt;
  if (a.timer > 0) return;
  if (SNAKE_COILED.has(a.action) || a.action === 'lie') {
    a.action = 'stand'; a.state = 'idle'; a.timer = 1.05; a.lookX = null; a.lookZ = null;
    return;
  }

  const pool = trait === 0
    ? ['walk', 'lie', 'coil', 'sit', 'strike', 'drink']
    : trait === 1
      ? ['walk', 'eat', 'strike', 'jump', 'lie', 'drink']
      : trait === 2
        ? ['walk', 'drink', 'lie', 'coil', 'walk', 'sit']
        : ['coil', 'sit', 'strike', 'walk', 'sleep', 'lie'];
  a.phase += 1.47 + (a.bp.seed % 5) * 0.13;
  let act = '';
  for (let k = 0; k < pool.length; k++) {
    const idx = (Math.abs(Math.floor(a.phase * 3 + a.bp.seed)) + k) % pool.length;
    if (!a.recent.includes(pool[idx])) { act = pool[idx]; break; }
  }
  if (!act) act = pool[Math.abs(Math.floor(a.phase * 5)) % pool.length];
  if (a.thirst > 70 && !a.recent.includes('drink')) act = 'drink';
  else if (a.hunger > 72 && !a.recent.includes('eat')) act = 'eat';
  else if ((a.energy < 25 || timeOfDay === 'night') && !a.recent.includes('sleep')) act = 'sleep';
  a.recent.push(act);
  if (a.recent.length > 4) a.recent.shift();

  a.lookX = null; a.lookZ = null;
  if (act === 'walk' || act === 'jump') {
    const b = a.enc.boulders[0];
    if (b && (trait === 0 || (trait === 2 && Math.sin(a.phase * 1.9) > 0.2))) {
      a.targetX = b.x + Math.cos(a.phase) * 0.7;
      a.targetZ = b.z + Math.sin(a.phase) * 0.7;
    } else {
      const e = a.enc;
      for (let t = 0; t < 10; t++) {
        a.phase += 1.618;
        const rx = e.minX + a.fencePad + (0.5 + 0.5 * Math.sin(a.phase * 1.4 + a.bp.seed)) * (e.maxX - e.minX - a.fencePad * 2);
        const rz = e.minZ + a.fencePad + (0.5 + 0.5 * Math.cos(a.phase * 2.1 + a.bp.seed)) * (e.maxZ - e.minZ - a.fencePad * 2);
        a.targetX = rx; a.targetZ = rz;
        if (!isPointNearSnakeBody(rx, rz, 0.75, peers, a)) break;
      }
    }
    a.targetY = sampleZooExhibitGround(a.targetX, a.targetZ);
    a.state = 'moving'; a.moveTimer = 0; a.pendingAction = null; a.action = 'walk';
    return;
  }

  let hasDest = false;
  if (act === 'drink') {
    hasDest = true; a.targetX = a.enc.waterPos[0]; a.targetZ = a.enc.waterPos[1];
    a.lookX = a.enc.waterLookAt[0]; a.lookY = 0.12; a.lookZ = a.enc.waterLookAt[1];
  } else if (act === 'lie' || act === 'coil' || act === 'sit') {
    const b = a.enc.boulders[0];
    if (b && trait === 0) {
      hasDest = true;
      a.targetX = b.x + Math.cos(a.bp.seed) * 0.5;
      a.targetZ = b.z + Math.sin(a.bp.seed) * 0.5;
    } else if (act === 'sit') {
      a.lookX = a.enc.lookoutLookAt[0]; a.lookY = 0.9; a.lookZ = a.enc.lookoutLookAt[1];
    }
  } else if (act === 'strike' || act === 'eat') {
    a.lookX = a.x + Math.sin(a.yaw) * 1.8; a.lookY = a.y + 0.1; a.lookZ = a.z + Math.cos(a.yaw) * 1.8;
  }
  a.targetY = sampleZooExhibitGround(a.targetX, a.targetZ);
  if (hasDest && Math.hypot(a.targetX - a.x, a.targetZ - a.z) > 1.5) {
    a.state = 'moving'; a.moveTimer = 0; a.pendingAction = act; a.action = 'walk';
    return;
  }
  a.state = 'acting'; a.action = act;
  a.timer = act === 'sleep' ? 8.0 : act === 'coil' || act === 'lie' ? 6.0 : act === 'eat' ? 5.2 : 3.6;
}