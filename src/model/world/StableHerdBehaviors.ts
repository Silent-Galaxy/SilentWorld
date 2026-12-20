import { clamp } from '../../core/MathUtils.ts';
import type { RanchAnimalAgent, RanchAnimalKind } from './data/StableHerdRoster.ts';
import {
  pushOutStableObstacles,
  STABLE_COLLIDER_BOXES,
  STABLE_HAY_SPOTS,
  STABLE_PADDOCK_BOUNDS,
  STABLE_REST_SPOTS,
  STABLE_WATER_SPOTS
} from './data/StableLayout.ts';

const HORSE_POOL: readonly string[] = ['walk', 'trot', 'run', 'eat', 'drink', 'sit', 'lie', 'sleep', 'stand'];
const FARM_POOLS: Record<Exclude<RanchAnimalKind, 'horse'>, readonly string[]> = {
  goat: ['walk', 'eat', 'drink', 'sleep', 'jump', 'stand'],
  sheep: ['walk', 'eat', 'drink', 'sleep', 'lie', 'stand'],
  dog: ['walk', 'trot', 'playbow', 'sit', 'sleep', 'drink'],
  cat: ['walk', 'loaf', 'sleep', 'sit', 'eat'],
  chicken: ['walk', 'eat', 'drink', 'sleep', 'stand']
};

const spotScratch = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };

function nextRand(a: RanchAnimalAgent): number {
  a.rng = (Math.imul(a.rng, 1664525) + 1013904223) >>> 0;
  return a.rng / 4294967296;
}

export function isMovingAction(act: string): boolean {
  return act === 'walk' || act === 'trot' || act === 'run';
}

function isSeatedOrSleeping(act: string): boolean {
  return act === 'sit' || act === 'lie' || act === 'sleep' || act === 'loaf';
}

export function isClearRestingSpot(a: RanchAnimalAgent, peers: readonly RanchAnimalAgent[]): boolean {
  const b = STABLE_PADDOCK_BOUNDS;
  const pad = a.kind === 'horse' ? 1.55 : 0.85;
  if (a.x < b.minX + pad || a.x > b.maxX - pad || a.z < b.minZ + pad || a.z > b.maxZ - pad) return false;
  for (const bx of STABLE_COLLIDER_BOXES) {
    if (Math.abs(a.x - bx.x) < bx.w * 0.5 + pad && Math.abs(a.z - bx.z) < bx.d * 0.5 + pad) return false;
  }
  for (const p of peers) {
    if (p === a) continue;
    if ((p.x - a.x) ** 2 + (p.z - a.z) ** 2 < (a.radius + p.radius + 0.75) ** 2) return false;
  }
  return true;
}

function setClearTarget(a: RanchAnimalAgent, tx: number, tz: number): void {
  const b = STABLE_PADDOCK_BOUNDS;
  spotScratch.x = clamp(tx, b.minX + a.radius + 0.4, b.maxX - a.radius - 0.4);
  spotScratch.y = a.y;
  spotScratch.z = clamp(tz, b.minZ + a.radius + 0.4, b.maxZ - a.radius - 0.4);
  spotScratch.vx = 0;
  spotScratch.vz = 0;
  pushOutStableObstacles(spotScratch, a.radius + 0.2);
  a.targetX = spotScratch.x;
  a.targetZ = spotScratch.z;
}

export function pickNextRanchBehavior(a: RanchAnimalAgent, peers: readonly RanchAnimalAgent[]): void {
  if (isSeatedOrSleeping(a.action)) {
    a.action = 'stand';
    a.targetAction = 'stand';
    a.speed = 0;
    a.lookX = null;
    a.lookZ = null;
    a.actionTimer = 0.95;
    return;
  }

  const pool = a.kind === 'horse' ? HORSE_POOL : FARM_POOLS[a.kind];
  const avail = pool.filter((act) => !a.recent.includes(act));
  const list = avail.length > 0 ? avail : pool;
  const act = list[Math.floor(nextRand(a) * list.length) % list.length];
  a.recent.push(act);
  if (a.recent.length > 4) a.recent.shift();

  a.targetAction = act;
  a.lookX = null;
  a.lookZ = null;
  a.moveTimer = 0;
  a.stuckTimer = 0;
  if (act === 'eat') {
    const sameSide = STABLE_HAY_SPOTS.filter((s) => (a.x >= 64 ? s.x >= 64 : s.x < 64));
    const cands = sameSide.length > 0 && nextRand(a) < 0.8 ? sameSide : STABLE_HAY_SPOTS;
    const sp = cands[Math.floor(nextRand(a) * cands.length)];
    const ang = nextRand(a) * Math.PI * 2;
    setClearTarget(a, sp.x + Math.cos(ang) * (sp.w * 0.5 + a.radius + 0.72), sp.z + Math.sin(ang) * (sp.d * 0.5 + a.radius + 0.72));
    a.lookX = sp.x;
    a.lookZ = sp.z;
    a.action = 'walk';
    a.actionTimer = 5.5 + nextRand(a) * 3.0;
  } else if (act === 'drink') {
    const sameSide = STABLE_WATER_SPOTS.filter((s) => (a.x >= 64 ? s.x >= 64 : s.x < 64));
    const cands = sameSide.length > 0 && nextRand(a) < 0.8 ? sameSide : STABLE_WATER_SPOTS;
    const sp = cands[Math.floor(nextRand(a) * cands.length)];
    const ang = nextRand(a) * Math.PI * 2;
    setClearTarget(a, sp.x + Math.cos(ang) * (sp.w * 0.5 + a.radius + 0.68), sp.z + Math.sin(ang) * (sp.d * 0.5 + a.radius + 0.68));
    a.lookX = sp.x;
    a.lookZ = sp.z;
    a.action = 'walk';
    a.actionTimer = 4.5 + nextRand(a) * 2.5;
  } else if (isSeatedOrSleeping(act)) {
    if (!isClearRestingSpot(a, peers) || nextRand(a) > 0.45) {
      const rest = STABLE_REST_SPOTS[Math.floor(nextRand(a) * STABLE_REST_SPOTS.length)];
      setClearTarget(a, rest[0] + (nextRand(a) - 0.5) * 2.0, rest[1] + (nextRand(a) - 0.5) * 2.0);
      a.action = 'walk';
    } else {
      a.action = act;
      a.speed = 0;
    }
    a.actionTimer = 6.5 + nextRand(a) * 5.0;
  } else if (isMovingAction(act)) {
    const b = STABLE_PADDOCK_BOUNDS;
    const eastOnly = act === 'run' || (act === 'trot' && a.kind === 'horse');
    const minX = eastOnly ? 66.0 : b.minX + 2.1;
    let tx = minX + nextRand(a) * (b.maxX - 2.5 - minX);
    const tz = b.minZ + 2.0 + nextRand(a) * (b.maxZ - b.minZ - 4.5);
    if (tx > 55.5 && tx < 64.8 && tz > 16.5 && tz < 34.8) tx = 69.0;
    setClearTarget(a, tx, tz);
    a.action = act;
    a.actionTimer = act === 'run' ? 4.8 + nextRand(a) * 3.0 : 5.5 + nextRand(a) * 4.0;
  } else {
    a.action = act;
    a.speed = 0;
    a.actionTimer = act === 'jump' ? 0.95 : 2.6 + nextRand(a) * 2.2;
  }
}