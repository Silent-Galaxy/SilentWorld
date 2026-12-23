import type { MutableWalkerBody } from '../../entities/ExplorerObstacles.ts';
import { ALPINE_MARSH, ALPINE_PEAK, sampleAlpineMarshLobeRadius } from '../AlpineBaseField.ts';
import { ALPINE_STREAM_PATH } from '../AlpinePathsData.ts';
import { sampleTerrainHeight } from '../TerrainSampler.ts';

export interface WildBoulderDef {
  readonly zone: 'oasis' | 'alpine_crag' | 'alpine_marsh';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly seed: number;
  readonly topY: number;
  readonly mainR: number;
  readonly shoulderX: number;
  readonly shoulderZ: number;
  readonly shoulderR: number;
  readonly submerged: boolean;
}

export interface WildLogDef {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly length: number;
  readonly radius: number;
}

export const OASIS_LAKE = { x: -340, z: -110, waterY: -0.35, shoreRadius: 49.5, maxBedY: -4.2 } as const;

function makeBoulder(
  zone: WildBoulderDef['zone'],
  x: number,
  y: number,
  z: number,
  scale: number,
  seed: number,
  submerged: boolean
): WildBoulderDef {
  return {
    zone, x, y, z, scale, seed,
    topY: y + scale * 0.84,
    mainR: scale * 1.02,
    shoulderX: x + scale * 0.52,
    shoulderZ: z - scale * 0.32,
    shoulderR: scale * 0.58,
    submerged
  };
}

function buildOasisBoulders(): readonly WildBoulderDef[] {
  const list: WildBoulderDef[] = [];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.2;
    let rad = 47.0;
    while (rad < 58 && sampleTerrainHeight(OASIS_LAKE.x + Math.cos(ang) * rad, OASIS_LAKE.z + Math.sin(ang) * rad) < -0.26) rad += 0.5;
    rad += (i % 3) * 0.85;
    const rx = OASIS_LAKE.x + Math.cos(ang) * rad;
    const rz = OASIS_LAKE.z + Math.sin(ang) * rad;
    list.push(makeBoulder('oasis', rx, sampleTerrainHeight(rx, rz), rz, 0.72 + (i % 4) * 0.35, i + 11, false));
  }
  for (let i = 0; i < 14; i++) {
    const ang = i * 2.39996 + 0.4;
    const rad = 10 + (i % 6) * 5.2;
    const rx = OASIS_LAKE.x + Math.cos(ang) * rad;
    const rz = OASIS_LAKE.z + Math.sin(ang) * rad;
    const hy = sampleTerrainHeight(rx, rz);
    if (hy < OASIS_LAKE.waterY - 0.16) {
      list.push(makeBoulder('oasis', rx, hy - 0.05, rz, 0.42 + (i % 3) * 0.22, 70 + i, true));
    }
  }
  return list;
}

function buildAlpineBoulders(): readonly WildBoulderDef[] {
  const list: WildBoulderDef[] = [];
  for (let i = 0; i < 34; i++) {
    const isSummit = i < 6;
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = isSummit ? 10 + i * 4.5 : 42 + ((i * 37) % 235);
    const x = ALPINE_PEAK.x + Math.cos(ang) * rad;
    const z = ALPINE_PEAK.z + Math.sin(ang) * rad;
    const y = sampleTerrainHeight(x, z);
    if (y < 45) continue;
    const sc = isSummit ? 5.5 + (i % 3) * 1.8 : 2.8 + (i % 5) * 1.35;
    list.push(makeBoulder('alpine_crag', x, y - sc * 0.25, z, sc, i * 17 + 3, false));
  }
  const inflow = ALPINE_STREAM_PATH[ALPINE_STREAM_PATH.length - 1];
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + 0.12;
    if (ang > 1.05 && ang < 1.52) continue;
    const lobeR = sampleAlpineMarshLobeRadius(ang);
    const rad = i % 5 === 0 ? lobeR - 7.5 : lobeR - 3.2 + (i % 3) * 2.2;
    const rx = ALPINE_MARSH.x + Math.cos(ang) * rad;
    const rz = ALPINE_MARSH.z + Math.sin(ang) * rad;
    if (Math.hypot(rx - inflow.x, rz - inflow.z) < 8.5) continue;
    const scale = i % 5 === 0 ? 0.65 + (i % 3) * 0.22 : 0.85 + (i % 4) * 0.34;
    const hy = sampleTerrainHeight(rx, rz);
    list.push(makeBoulder('alpine_marsh', rx, hy - 0.14, rz, scale, 90 + i, hy < ALPINE_MARSH.waterY - 0.2));
  }
  return list;
}

function buildMarshLogs(): readonly WildLogDef[] {
  const specs: readonly [number, number, number][] = [[-0.35, 7.2, 2.8], [1.95, 8.5, 2.4], [3.25, 6.8, 3.1], [4.55, 9.0, 2.2]];
  return specs.map(([ang, rOff, len]) => {
    const rad = sampleAlpineMarshLobeRadius(ang) - rOff;
    return {
      x: ALPINE_MARSH.x + Math.cos(ang) * rad,
      y: ALPINE_MARSH.waterY - 0.06,
      z: ALPINE_MARSH.z + Math.sin(ang) * rad,
      yaw: ang + 0.6,
      length: len,
      radius: 0.18
    };
  });
}

let oasisCache: readonly WildBoulderDef[] | null = null;
let alpineCache: readonly WildBoulderDef[] | null = null;
let logCache: readonly WildLogDef[] | null = null;

export function getOasisBoulders(): readonly WildBoulderDef[] {
  return (oasisCache ??= buildOasisBoulders());
}
export function getAlpineBoulders(): readonly WildBoulderDef[] {
  return (alpineCache ??= buildAlpineBoulders());
}
export function getAlpineMarshLogs(): readonly WildLogDef[] {
  return (logCache ??= buildMarshLogs());
}

function pushCircle(body: MutableWalkerBody, ox: number, oz: number, minDist: number): void {
  const dx = body.x - ox;
  const dz = body.z - oz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minDist * minDist) return;
  const d = Math.sqrt(dSq);
  const nx = d > 0.0001 ? dx / d : 1;
  const nz = d > 0.0001 ? dz / d : 0;
  body.x = ox + nx * minDist;
  body.z = oz + nz * minDist;
  const vn = body.vx * nx + body.vz * nz;
  if (vn < 0) { body.vx -= nx * vn; body.vz -= nz * vn; }
}

function pushBoulderList(body: MutableWalkerBody, radius: number, list: readonly WildBoulderDef[]): void {
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (body.y >= b.topY - 0.36 || body.y + 1.75 < b.y) continue;
    pushCircle(body, b.x, b.z, b.mainR + radius);
    pushCircle(body, b.shoulderX, b.shoulderZ, b.shoulderR + radius);
  }
}

export function pushOutWildObstacles(body: MutableWalkerBody, radius: number): void {
  if (Math.abs(body.x - OASIS_LAKE.x) <= 64 && Math.abs(body.z - OASIS_LAKE.z) <= 64) {
    pushBoulderList(body, radius, getOasisBoulders());
  }
  if (body.x >= -590 && body.x <= 125 && body.z >= -1280 && body.z <= -580) {
    pushBoulderList(body, radius, getAlpineBoulders());
    const logs = getAlpineMarshLogs();
    for (let i = 0; i < logs.length; i++) {
      const l = logs[i];
      if (body.y >= l.y + 0.35 || body.y + 1.7 < l.y - 0.3) continue;
      pushCircle(body, l.x, l.z, l.length * 0.42 + radius);
    }
  }
}

export function sampleWildRockGroundHeight(x: number, z: number, terrainH: number, curY?: number): number {
  let out = terrainH;
  const inOasis = Math.abs(x - OASIS_LAKE.x) <= 64 && Math.abs(z - OASIS_LAKE.z) <= 64;
  const inAlpine = x >= -590 && x <= 125 && z >= -1280 && z <= -580;
  if (!inOasis && !inAlpine) return out;
  const list = inOasis ? getOasisBoulders() : getAlpineBoulders();
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const r = b.mainR * 0.78;
    const dx = x - b.x;
    const dz = z - b.z;
    if (dx * dx + dz * dz <= r * r && (curY === undefined || curY >= b.topY - 0.48)) {
      if (b.topY > out) out = b.topY;
    }
  }
  return out;
}