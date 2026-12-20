import { clamp, normAngle } from '../../core/MathUtils.ts';
import { getZooSpeciesSpec, type ZooAnimalBlueprint } from './data/ZooAnimalCatalog.ts';
import {
  ZOO_AQUARIUM_TANK,
  ZOO_AVIARY_PERCHES,
  ZOO_FROG_PALUDARIUM,
  ZOO_LILY_PADS,
  ZOO_REEF_BASIN,
  zooGroundHeight,
  type ZooEnclosureDef
} from './data/ZooLayout.ts';
import { hasZooWallLineOfSight } from './data/ZooNavigation.ts';
import type { TimeOfDay } from './WorldConfig.ts';
import { isPointNearSnakeBody, tickZooSnakeAgent } from './ZooSnakeLogic.ts';

export type ZooMoveState = 'idle' | 'acting' | 'moving' | 'flying';

export interface ZooAnimalAgent {
  readonly bp: ZooAnimalBlueprint;
  readonly enc: ZooEnclosureDef;
  readonly radius: number;
  readonly fencePad: number;
  x: number; y: number; z: number; yaw: number; speed: number; climb: number;
  prevX: number; prevZ: number;
  targetX: number; targetY: number; targetZ: number;
  lookX: number | null; lookY: number | null; lookZ: number | null;
  state: ZooMoveState;
  action: string;
  pendingAction: string | null;
  recent: string[];
  phase: number; timer: number; moveTimer: number; reactCooldown: number;
  hunger: number; thirst: number; energy: number;
  perchIdx: number;
  shelterState: 'out' | 'emerging' | 'retreating' | 'sheltered';
  emergeStage: number;
  shiftTimer: number;
  spineX?: Float64Array;
  spineZ?: Float64Array;
  bodyLen?: number;
}

export const ZOO_RESTING_POSES = new Set(['sleep', 'lie', 'sit', 'wallow', 'coil', 'standup', 'periscope', 'loaf']);

export function isPointBlocked(x: number, z: number, r: number, enc: ZooEnclosureDef, peers: readonly ZooAnimalAgent[], self: ZooAnimalAgent): boolean {
  for (const sp of enc.solidSpots) if (Math.hypot(x - sp.x, z - sp.z) < sp.r + r + 0.35) return true;
  for (const bx of enc.solidBoxes) if (x > bx.minX - r - 0.3 && x < bx.maxX + r + 0.3 && z > bx.minZ - r - 0.3 && z < bx.maxZ + r + 0.3) return true;
  for (const p of peers) if (p !== self && p.shelterState !== 'sheltered' && Math.hypot(x - p.x, z - p.z) < r + p.radius + 0.45) return true;
  if (isPointNearSnakeBody(x, z, r, peers, self)) return true;
  return false;
}

function pickRoamTarget(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], awayX?: number, awayZ?: number): void {
  const e = a.enc; const pad = a.fencePad;
  let bx = (e.minX + e.maxX) * 0.5; let bz = (e.minZ + e.maxZ) * 0.5; let bestScore = -Infinity;
  for (let i = 0; i < 12; i++) {
    a.phase += 1.618;
    const x = e.minX + pad + (0.5 + 0.5 * Math.sin(a.phase * 1.37 + a.bp.seed)) * (e.maxX - e.minX - pad * 2);
    const z = e.minZ + pad + (0.5 + 0.5 * Math.cos(a.phase * 2.13 + a.bp.seed * 0.7)) * (e.maxZ - e.minZ - pad * 2);
    if (isPointBlocked(x, z, a.radius, e, peers, a)) continue;
    if (Math.hypot(x - a.x, z - a.z) < 2.0) continue;
    const sc = awayX !== undefined && awayZ !== undefined ? Math.hypot(x - awayX, z - awayZ) : 1;
    if (sc > bestScore) { bestScore = sc; bx = x; bz = z; if (awayX === undefined) break; }
  }
  a.targetX = bx; a.targetY = zooGroundHeight(bx, bz); a.targetZ = bz;
}

function stepSteerToward(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], wantSpd: number, dt: number): void {
  let tx = a.targetX; let tz = a.targetZ;
  const dx = tx - a.x; const dz = tz - a.z; const dGoal = Math.hypot(dx, dz);
  if (dGoal > 1.2) {
    const ux = dx / dGoal; const uz = dz / dGoal; const side = a.bp.seed % 2 === 0 ? 1 : -1;
    for (const sp of a.enc.solidSpots) {
      const px = sp.x - a.x; const pz = sp.z - a.z; const proj = px * ux + pz * uz;
      if (proj > 0 && proj < Math.min(dGoal, 2.2) + sp.r && Math.abs(px * uz - pz * ux) < sp.r + a.radius + 0.55) {
        tx = sp.x - uz * side * (sp.r + a.radius + 1.0); tz = sp.z + ux * side * (sp.r + a.radius + 1.0); break;
      }
    }
    for (const p of peers) {
      if (p === a || p.state === 'flying') continue;
      const px = p.x - a.x; const pz = p.z - a.z; const proj = px * ux + pz * uz;
      if (proj > 0 && proj < 2.4 && Math.abs(px * uz - pz * ux) < a.radius + p.radius + 0.55) {
        tx = a.x + ux * 1.3 - uz * side * 1.5; tz = a.z + uz * 1.3 + ux * side * 1.5; break;
      }
    }
  }
  const wantYaw = Math.atan2(tx - a.x, tz - a.z);
  a.yaw = normAngle(a.yaw + normAngle(wantYaw - a.yaw) * Math.min(1, dt * 5.2));
  a.speed += (wantSpd - a.speed) * Math.min(1, dt * 6.0);
  a.x += Math.sin(a.yaw) * a.speed * dt;
  a.z += Math.cos(a.yaw) * a.speed * dt;
  a.y = zooGroundHeight(a.x, a.z);
}

function tickSwimmer(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], px: number, pz: number, pSpd: number, dt: number): void {
  const isShark = a.bp.kind === 'shark';
  const inReef = a.bp.z > 50.5;
  const pool = inReef ? ZOO_REEF_BASIN : ZOO_AQUARIUM_TANK;
  a.phase += dt * (isShark ? 0.34 : 0.48);
  let tx = pool.cx + Math.sin(a.phase + a.bp.seed * 0.7) * (isShark ? 6.0 : inReef ? 3.2 : 6.6);
  let tz = pool.cz + Math.cos(a.phase * (isShark ? 1.2 : 1.55) + a.bp.seed * 0.4) * (inReef ? 1.9 : isShark ? 2.7 : 3.1);
  let evade = false;
  if (!isShark && !inReef) {
    for (const p of peers) {
      if (p.bp.kind !== 'shark') continue;
      const dx = a.x - p.x; const dz = a.z - p.z;
      if (dx * dx + dz * dz < 12.25) { tx = a.x + dx * 1.8; tz = a.z + dz * 1.8; evade = true; break; }
    }
  }
  a.timer -= dt; a.reactCooldown = Math.max(0, a.reactCooldown - dt);
  const nearP = (px - a.x) ** 2 + (pz - a.z) ** 2 < 18 && pSpd > 3.5;
  a.action = a.timer <= 0 || ((evade || nearP) && a.reactCooldown <= 0)
    ? ((a.timer = (isShark ? 8 : 4.5) + (a.bp.seed % 4)), (a.reactCooldown = 2.8), 'burst')
    : 'swim';
  const spec = getZooSpeciesSpec(a.bp.kind);
  const spd = evade ? spec.runSpd : spec.walkSpd;
  const wantYaw = Math.atan2(tx - a.x, tz - a.z);
  a.yaw = normAngle(a.yaw + normAngle(wantYaw - a.yaw) * Math.min(1, dt * 3.8));
  a.speed = spd;
  a.climb = Math.sin(a.phase * 0.8 + a.bp.seed) * (inReef ? 0.1 : 0.22);
  a.x += Math.sin(a.yaw) * spd * dt;
  a.z += Math.cos(a.yaw) * spd * dt;
  a.y += a.climb * spd * dt * 0.45;
}

function tickAmphibian(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], px: number, py: number, pz: number, dt: number): void {
  const f = ZOO_FROG_PALUDARIUM;
  a.timer -= dt;
  if (a.state === 'moving') {
    a.moveTimer += dt;
    const d = Math.hypot(a.targetX - a.x, a.targetZ - a.z);
    if (d < 0.35 || a.moveTimer > 4.2) {
      a.state = 'acting'; a.speed = 0; a.timer = 2.8 + (a.bp.seed % 4) * 0.65;
      a.action = Math.floor(a.phase) % 2 === 0 ? 'croak' : 'blink';
      if ((px - a.x) ** 2 + (pz - a.z) ** 2 < 36) { a.lookX = px; a.lookY = py + 1.2; a.lookZ = pz; }
      else { a.lookX = f.cx; a.lookY = f.waterY; a.lookZ = f.minZ + 1.6; }
    } else {
      a.action = 'hop';
      const wantYaw = Math.atan2(a.targetX - a.x, a.targetZ - a.z);
      a.yaw = normAngle(a.yaw + normAngle(wantYaw - a.yaw) * Math.min(1, dt * 7));
      a.speed = getZooSpeciesSpec('frog').walkSpd;
      a.x += Math.sin(a.yaw) * a.speed * dt;
      a.z += Math.cos(a.yaw) * a.speed * dt;
      a.y = zooGroundHeight(a.x, a.z);
    }
    return;
  }
  if (a.timer > 0) return;
  a.phase += 1.618;
  if (Math.sin(a.phase * 2.3) > 0.35) {
    a.state = 'acting'; a.speed = 0; a.timer = 2.6 + (a.bp.seed % 3); a.action = 'croak';
    return;
  }
  let tx: number = f.cx; let tz: number = 56.2;
  if (Math.sin(a.phase * 1.7) > 0) {
    const start = Math.abs(Math.floor(a.phase * 5 + a.bp.seed)) % ZOO_LILY_PADS.length;
    for (let k = 0; k < ZOO_LILY_PADS.length; k++) {
      const p = ZOO_LILY_PADS[(start + k) % ZOO_LILY_PADS.length];
      if (!peers.some((o) => o !== a && o.bp.role === 'amphibian' && Math.hypot(o.x - p[0], o.z - p[1]) < 0.6)) {
        tx = p[0]; tz = p[1]; break;
      }
    }
  } else {
    tx = f.minX + 0.8 + (0.5 + 0.5 * Math.sin(a.phase * 1.3 + a.bp.seed)) * (f.maxX - f.minX - 1.6);
    tz = f.minZ + 0.7 + (0.5 + 0.5 * Math.cos(a.phase * 1.9 + a.bp.seed)) * (f.maxZ - f.minZ - 1.4);
  }
  a.targetX = tx; a.targetY = zooGroundHeight(tx, tz); a.targetZ = tz;
  a.state = 'moving'; a.moveTimer = 0; a.lookX = null; a.lookZ = null; a.action = 'hop';
}

function tickAviaryBird(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], px: number, py: number, pz: number, dt: number): void {
  a.timer -= dt; a.reactCooldown = Math.max(0, a.reactCooldown - dt);
  const inside = px > a.enc.minX && px < a.enc.maxX && pz > a.enc.minZ && pz < a.enc.maxZ;
  const startle = inside && a.y < 1.5 && Math.hypot(px - a.x, pz - a.z) < 4.8 && a.reactCooldown <= 0;
  if (a.state === 'flying') {
    a.moveTimer += dt;
    const dx = a.targetX - a.x; const dy = a.targetY - a.y; const dz = a.targetZ - a.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.75 || a.moveTimer > 7.0) {
      a.x = a.targetX; a.y = a.targetY; a.z = a.targetZ; a.speed = 0; a.climb = 0; a.state = 'acting';
      const groundStop = a.targetY < 1.0;
      a.timer = groundStop ? 3.5 : 5.0 + (a.bp.seed % 4);
      a.action = groundStop ? 'drink' : 'perch';
    } else {
      const spd = getZooSpeciesSpec(a.bp.kind).runSpd;
      a.yaw = normAngle(a.yaw + normAngle(Math.atan2(dx, dz) - a.yaw) * Math.min(1, dt * 5));
      a.speed = spd; a.climb = clamp(dy / Math.max(0.5, d), -0.6, 0.6); a.action = 'fly';
      a.x += (dx / d) * spd * dt; a.y = clamp(a.y + (dy / d) * spd * dt, 0.05, 5.7); a.z += (dz / d) * spd * dt;
    }
    return;
  }
  if (a.timer <= 0 || startle) {
    a.phase += 1.7; if (startle) a.reactCooldown = 5.0;
    if (!startle && Math.sin(a.phase * 2.1) > 0.65) {
      a.perchIdx = -1; a.targetX = a.enc.waterPos[0]; a.targetY = 0.26; a.targetZ = a.enc.waterPos[1];
    } else {
      const base = Math.abs(Math.floor(a.phase * 5 + a.bp.seed)) % ZOO_AVIARY_PERCHES.length;
      let pick = base;
      for (let k = 0; k < ZOO_AVIARY_PERCHES.length; k++) {
        const idx = (base + k) % ZOO_AVIARY_PERCHES.length;
        if (!peers.some((p) => p !== a && p.perchIdx === idx)) { pick = idx; break; }
      }
      a.perchIdx = pick;
      const pr = ZOO_AVIARY_PERCHES[pick];
      a.targetX = pr[0]; a.targetY = pr[1]; a.targetZ = pr[2];
    }
    a.state = 'flying'; a.moveTimer = 0; a.lookX = null; a.lookZ = null; a.action = 'takeoff';
  } else if (Math.hypot(px - a.x, pz - a.z) < 12) {
    a.lookX = px; a.lookY = py + 1.5; a.lookZ = pz;
  }
}

export function tickZooAgentBehavior(a: ZooAnimalAgent, peers: readonly ZooAnimalAgent[], px: number, py: number, pz: number, pSpd: number, pCrouch: number, timeOfDay: TimeOfDay, dt: number): void {
  if (a.bp.role === 'swimmer') { tickSwimmer(a, peers, px, pz, pSpd, dt); return; }
  if (a.bp.role === 'amphibian') { tickAmphibian(a, peers, px, py, pz, dt); return; }
  if (a.bp.role === 'aviary_bird') { tickAviaryBird(a, peers, px, py, pz, dt); return; }
  if (a.bp.kind === 'snake') { tickZooSnakeAgent(a, peers, px, py, pz, timeOfDay, dt); return; }

  a.hunger = clamp(a.hunger + dt * 1.1, 0, 100); a.thirst = clamp(a.thirst + dt * 1.25, 0, 100);
  a.energy = clamp(a.energy - dt * (a.state === 'moving' ? 1.5 : 0.4), 0, 100);
  a.reactCooldown = Math.max(0, a.reactCooldown - dt);

  const enc = a.enc; const dSq = (px - a.x) ** 2 + (pz - a.z) ** 2;
  const inside = px > enc.minX + 0.3 && px < enc.maxX - 0.3 && pz > enc.minZ + 0.3 && pz < enc.maxZ - 0.3;
  if (!inside) {
    if ((a.state === 'idle' || a.state === 'acting') && dSq < 49 && hasZooWallLineOfSight(a.x, a.z, px, pz)) { a.lookX = px; a.lookY = py + 1.45; a.lookZ = pz; }
  } else if (a.reactCooldown <= 0) {
    const k = a.bp.kind; const dist = Math.sqrt(dSq);
    const snakeThreat = k === 'rat' ? peers.find((p) => p.shelterState !== 'sheltered' && p.bp.kind === 'snake' && Math.hypot(p.x - a.x, p.z - a.z) < 3.8) : undefined;
    if (snakeThreat || ((k === 'deer' || k === 'rabbit' || k === 'fox' || k === 'cheetah' || k === 'sheep' || k === 'rat') && dist < (pCrouch > 0.4 ? 3.2 : pSpd > 4.2 ? 7.8 : 5.2))) {
      const awayX = snakeThreat ? snakeThreat.x : px;
      const awayZ = snakeThreat ? snakeThreat.z : pz;
      pickRoamTarget(a, peers, awayX, awayZ); a.state = 'moving'; a.moveTimer = 0;
      a.pendingAction = k === 'deer' ? 'alert' : k === 'rabbit' ? 'periscope' : k === 'fox' ? 'listen' : 'sit';
      a.lookX = awayX; a.lookY = py + 1.4; a.lookZ = awayZ; a.reactCooldown = 4.6; a.action = 'run';
    } else if ((k === 'lion' || k === 'bear' || k === 'wolf') && dist < 8.5) {
      a.state = 'acting'; a.speed = 0; a.timer = 3.4; a.reactCooldown = 5.2; a.lookX = px; a.lookY = py + 1.45; a.lookZ = pz;
      a.action = k === 'lion' ? (dist < 5.0 ? 'roar' : 'sit') : k === 'bear' ? (pCrouch > 0.4 ? 'sniff' : 'standup') : 'sit';
      return;
    }
  }

  if (a.state === 'moving') {
    a.moveTimer += dt;
    const spec = getZooSpeciesSpec(a.bp.kind);
    const spd = a.action === 'run' ? spec.runSpd : a.action === 'trot' || a.action === 'frolic' ? Math.min(spec.runSpd, spec.walkSpd * 1.8) : spec.walkSpd;
    stepSteerToward(a, peers, spd, dt);
    if (Math.hypot(a.targetX - a.x, a.targetZ - a.z) < 1.15 || a.moveTimer > 6.5) {
      a.speed = 0;
      if (a.pendingAction) {
        const act = a.pendingAction; a.pendingAction = null; a.state = 'acting'; a.action = act;
        a.timer = act === 'sleep' ? 7.5 : act === 'wallow' ? 6.2 : 4.0;
        if (act === 'drink') a.thirst = 0; else if (act === 'eat' || act === 'browse' || act === 'root') a.hunger = 0; else if (act === 'sleep' || act === 'lie') a.energy = 100;
      } else { a.state = 'idle'; a.action = 'stand'; a.timer = 1.1 + (a.bp.seed % 3) * 0.6; }
    }
    return;
  }

  a.speed = 0; a.timer -= dt;
  if (a.timer > 0) return;
  if (ZOO_RESTING_POSES.has(a.action)) { a.action = 'stand'; a.state = 'idle'; a.timer = 0.9; a.lookX = null; a.lookZ = null; return; }

  const spec = getZooSpeciesSpec(a.bp.kind);
  let nextFromPool = '';
  for (let k = 0; k < spec.pool.length; k++) {
    if (!a.recent.includes(spec.pool[k])) { nextFromPool = spec.pool[k]; break; }
  }
  const act = a.thirst > 68 && !a.recent.includes('drink') ? 'drink' : a.hunger > 65 && !a.recent.includes('eat') ? 'eat'
    : (a.energy < 28 || timeOfDay === 'night') && !a.recent.includes('sleep') ? 'sleep'
    : (a.phase += 1.43, nextFromPool || spec.pool[Math.abs(Math.floor((a.phase * 7.3 + a.bp.seed) * 10)) % spec.pool.length]);
  a.recent.push(act); if (a.recent.length > 3) a.recent.shift();

  let hasDest = false; a.lookX = null; a.lookZ = null;
  if (act === 'walk' || act === 'trot' || act === 'run' || act === 'hop' || act === 'frolic') {
    pickRoamTarget(a, peers); a.state = 'moving'; a.moveTimer = 0; a.pendingAction = null; a.action = act; return;
  }
  if (act === 'drink') { hasDest = true; a.targetX = enc.waterPos[0]; a.targetZ = enc.waterPos[1]; a.lookX = enc.waterLookAt[0]; a.lookY = 0.1; a.lookZ = enc.waterLookAt[1]; }
  else if (act === 'eat' || act === 'browse' || act === 'root') { hasDest = true; a.targetX = enc.foodPos[0]; a.targetZ = enc.foodPos[1]; a.lookX = enc.foodLookAt[0]; a.lookY = 0.25; a.lookZ = enc.foodLookAt[1]; }
  else if (act === 'sleep' || act === 'lie' || act === 'wallow') { hasDest = true; a.targetX = enc.restPos[0] + Math.cos(a.phase) * 0.9; a.targetZ = enc.restPos[1] + Math.sin(a.phase) * 0.9; }
  else if (act === 'roar' || act === 'standup' || act === 'periscope' || act === 'alert' || act === 'sit') { hasDest = true; a.targetX = enc.lookoutPos[0] + Math.cos(a.phase) * 0.8; a.targetZ = enc.lookoutPos[1] + Math.sin(a.phase) * 0.8; a.lookX = enc.lookoutLookAt[0]; a.lookY = 1.2; a.lookZ = enc.lookoutLookAt[1]; }
  a.targetY = zooGroundHeight(a.targetX, a.targetZ);
  if (hasDest && Math.hypot(a.targetX - a.x, a.targetZ - a.z) > 1.45) { a.state = 'moving'; a.moveTimer = 0; a.pendingAction = act; a.action = 'walk'; return; }
  a.state = 'acting'; a.action = act; a.timer = act === 'sleep' ? 7.5 : act === 'wallow' ? 6.2 : 3.6 + (a.bp.seed % 3) * 0.8;
  if (act === 'drink') a.thirst = 0; else if (act === 'eat' || act === 'browse' || act === 'root') a.hunger = 0; else if (act === 'sleep' || act === 'lie') a.energy = 100;
}