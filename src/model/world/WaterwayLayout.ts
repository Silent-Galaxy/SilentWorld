import { clamp, smoothstep } from '../../core/MathUtils.ts';
import { fbm2D } from './Noise2D.ts';
import { WORLD_CONFIG } from './WorldConfig.ts';

export interface WaterwayNode {
  readonly x: number;
  readonly z: number;
  readonly waterY: number;
  readonly halfW: number;
  readonly cascade: number;
}

export interface WaterwayBridgeDef {
  readonly id: string;
  readonly cx: number;
  readonly cz: number;
  readonly halfW: number;
  readonly halfSpanX: number;
  readonly peakLift: number;
}

export interface BridgeColliderBox {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly d: number;
  readonly rz: number;
}

export const CITY_MARSH_LAGOON = {
  ax: -70,
  az: -88,
  bx: -44,
  bz: -54,
  waterY: -0.15,
  maxDepth: 6.8
} as const;

export const PLAZA_LAKESIDE_PIER = {
  x: -36,
  minZ: -49,
  maxZ: -32,
  halfW: 1.9,
  deckY: 0.28
} as const;

export const MARSH_WATERWAY_PATH: readonly WaterwayNode[] = [
  { x: -152, z: -616, waterY: 13.6, halfW: 9.8, cascade: 0.35 },
  { x: -149, z: -590, waterY: 10.0, halfW: 9.4, cascade: 0.90 },
  { x: -143, z: -562, waterY: 5.0, halfW: 9.6, cascade: 0.95 },
  { x: -134, z: -528, waterY: 1.2, halfW: 10.4, cascade: 0.72 },
  { x: -122, z: -486, waterY: 0.1, halfW: 11.0, cascade: 0.32 },
  { x: -110, z: -420, waterY: -0.14, halfW: 11.4, cascade: 0.18 },
  { x: -98, z: -335, waterY: -0.15, halfW: 11.8, cascade: 0.12 },
  { x: -86, z: -245, waterY: -0.15, halfW: 8.8, cascade: 0.1 },
  { x: -77, z: -185, waterY: -0.15, halfW: 14.5, cascade: 0.08 },
  { x: -68, z: -125, waterY: -0.15, halfW: 8.8, cascade: 0.1 },
  { x: -68, z: -94, waterY: -0.15, halfW: 13.5, cascade: 0.12 }
];

export const WATERWAY_BRIDGES: readonly WaterwayBridgeDef[] = [
  { id: 'bridge_ave_north', cx: -68, cz: -125, halfW: 6.2, halfSpanX: 16.5, peakLift: 2.35 },
  { id: 'bridge_ring_north', cx: -86, cz: -245, halfW: 7.2, halfSpanX: 16.5, peakLift: 2.35 }
];

export function sampleBridgeProfileY(u: number, peakLift: number): number {
  return 0.06 + peakLift * (0.5 + 0.5 * Math.cos(clamp(u, -1, 1) * Math.PI));
}

function buildBridgeColliders(): BridgeColliderBox[] {
  const out: BridgeColliderBox[] = [];
  const segs = 7;
  for (const b of WATERWAY_BRIDGES) {
    const step = (b.halfSpanX * 2) / segs;
    for (let i = 0; i < segs; i++) {
      const x0 = -b.halfSpanX + i * step;
      const x1 = x0 + step;
      const y0 = sampleBridgeProfileY(x0 / b.halfSpanX, b.peakLift);
      const y1 = sampleBridgeProfileY(x1 / b.halfSpanX, b.peakLift);
      const rz = Math.atan2(y1 - y0, x1 - x0);
      const len = Math.hypot(x1 - x0, y1 - y0) + 0.16;
      const mx = b.cx + (x0 + x1) * 0.5;
      const my = (y0 + y1) * 0.5;
      out.push({ x: mx, y: my - 0.18 * Math.cos(rz), z: b.cz, w: len, h: 0.36, d: b.halfW * 2, rz });
      if (i >= 1 && i <= segs - 2) {
        for (const s of [-1, 1] as const) {
          out.push({ x: mx, y: my + 0.36, z: b.cz + s * (b.halfW - 0.25), w: len, h: 0.72, d: 0.44, rz });
        }
      }
    }
  }
  const pLen = PLAZA_LAKESIDE_PIER.maxZ - PLAZA_LAKESIDE_PIER.minZ;
  out.push({
    x: PLAZA_LAKESIDE_PIER.x,
    y: PLAZA_LAKESIDE_PIER.deckY - 0.14,
    z: (PLAZA_LAKESIDE_PIER.minZ + PLAZA_LAKESIDE_PIER.maxZ) * 0.5,
    w: PLAZA_LAKESIDE_PIER.halfW * 2,
    h: 0.28,
    d: pLen,
    rz: 0
  });
  return out;
}

export const WATERWAY_BRIDGE_COLLIDERS: readonly BridgeColliderBox[] = buildBridgeColliders();

export function sampleCityLagoonSignedDist(x: number, z: number): number {
  const vx = CITY_MARSH_LAGOON.bx - CITY_MARSH_LAGOON.ax;
  const vz = CITY_MARSH_LAGOON.bz - CITY_MARSH_LAGOON.az;
  const lenSq = vx * vx + vz * vz;
  const t = clamp(((x - CITY_MARSH_LAGOON.ax) * vx + (z - CITY_MARSH_LAGOON.az) * vz) / lenSq, 0, 1);
  const cx = CITY_MARSH_LAGOON.ax + vx * t;
  const cz = CITY_MARSH_LAGOON.az + vz * t;
  const dx = x - cx;
  const dz = z - cz;
  const ang = Math.atan2(dz, dx);
  const baseR = 23.5 - 2.0 * t + 10.5 * Math.sin(t * Math.PI);
  const lobe = 1 + 0.12 * Math.cos(3 * (ang - 0.76)) - 0.06 * Math.sin(4 * (ang - 0.76));
  return Math.hypot(dx, dz) - baseR * lobe;
}

export function sampleWaterwayStream(x: number, z: number): {
  dist: number; waterY: number; halfW: number; cascade: number; dirX: number; dirZ: number;
} {
  if (x < -185 || x > -30 || z < -640 || z > -76) {
    return { dist: 9999, waterY: 0, halfW: 8, cascade: 0, dirX: 0, dirZ: 1 };
  }
  let bestD = 9999; let bestY = 0; let bestW = 8; let bestC = 0; let dirX = 0; let dirZ = 1;
  for (let i = 0; i < MARSH_WATERWAY_PATH.length - 1; i++) {
    const a = MARSH_WATERWAY_PATH[i];
    const b = MARSH_WATERWAY_PATH[i + 1];
    const vx = b.x - a.x; const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t = clamp(((x - a.x) * vx + (z - a.z) * vz) / lenSq, 0, 1);
    const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
    if (d < bestD) {
      bestD = d; bestY = a.waterY + (b.waterY - a.waterY) * t;
      bestW = a.halfW + (b.halfW - a.halfW) * t;
      bestC = a.cascade + (b.cascade - a.cascade) * t;
      const l = Math.sqrt(lenSq);
      dirX = vx / l; dirZ = vz / l;
    }
  }
  return { dist: bestD, waterY: bestY, halfW: bestW, cascade: bestC, dirX, dirZ };
}

export function isUnderWaterwayBridge(x: number, z: number): boolean {
  for (const b of WATERWAY_BRIDGES) {
    if (Math.abs(x - b.cx) < b.halfSpanX - 3.6 && Math.abs(z - b.cz) < b.halfW + 4.5) return true;
  }
  return false;
}

export function isOnWaterwayBridgeDeck(x: number, z: number): boolean {
  for (const b of WATERWAY_BRIDGES) {
    if (Math.abs(x - b.cx) <= b.halfSpanX + 1.5 && Math.abs(z - b.cz) <= b.halfW + 2.0) return true;
  }
  return false;
}

export function sampleWaterwayBridgeDeck(x: number, z: number, terrainH: number, curY?: number): number {
  for (const b of WATERWAY_BRIDGES) {
    if (Math.abs(x - b.cx) <= b.halfSpanX && Math.abs(z - b.cz) <= b.halfW) {
      const deckY = sampleBridgeProfileY((x - b.cx) / b.halfSpanX, b.peakLift);
      if (curY === undefined || curY >= deckY - 0.95) return Math.max(terrainH, deckY);
    }
  }
  if (Math.abs(x - PLAZA_LAKESIDE_PIER.x) <= PLAZA_LAKESIDE_PIER.halfW && z >= PLAZA_LAKESIDE_PIER.minZ && z <= PLAZA_LAKESIDE_PIER.maxZ) {
    if (curY === undefined || curY >= PLAZA_LAKESIDE_PIER.deckY - 0.65) return Math.max(terrainH, PLAZA_LAKESIDE_PIER.deckY);
  }
  return terrainH;
}

export function sampleWaterwayTerrain(x: number, z: number, baseH: number): {
  readonly hasOverride: boolean; readonly isChannel: boolean; readonly height: number; readonly waterMask: number;
} {
  let height = baseH;
  let hasOverride = false;
  let isChannel = false;
  let waterMask = 0;

  if (x >= -118 && x <= -14 && z >= -120 && z <= -22 && Math.hypot(x, z) > 41.5) {
    const sd = sampleCityLagoonSignedDist(x, z);
    if (sd < 10.0) {
      hasOverride = true;
      const seed = WORLD_CONFIG.seed;
      const shoreY = CITY_MARSH_LAGOON.waterY - 0.25;
      if (sd <= 0) {
        isChannel = true;
        const deepT = smoothstep(0, -22, sd);
        const ripple = (fbm2D(x * 0.05, z * 0.05, seed + 441, 2) - 0.5) * 0.36;
        height = shoreY - Math.pow(deepT, 0.74) * (CITY_MARSH_LAGOON.maxDepth - 0.25) + ripple * smoothstep(0, -4, sd);
        waterMask = 1;
      } else {
        const bankT = smoothstep(0, 10.0, sd);
        height = shoreY + (baseH - shoreY) * bankT;
        waterMask = 1 - smoothstep(0, 4.8, sd);
      }
    }
  }

  const st = sampleWaterwayStream(x, z);
  const bankR = st.halfW + 14.5;
  if (st.dist < bankR) {
    hasOverride = true;
    const bedDepth = st.cascade > 0.45 ? 1.85 : 2.85;
    const rimH = st.waterY > 0.2 ? Math.max(baseH, st.waterY + 1.25) : Math.max(baseH, 0.0);
    if (st.dist <= st.halfW) {
      isChannel = true;
      const innerT = smoothstep(st.halfW + 0.6, st.halfW * 0.22, st.dist);
      const targetBed = st.waterY - bedDepth;
      const chanH = rimH + (targetBed - rimH) * innerT;
      height = height < baseH ? Math.min(height, chanH) : chanH;
      waterMask = Math.max(waterMask, 1);
    } else {
      const bankT = smoothstep(st.halfW, bankR, st.dist);
      const gorgeH = rimH + (baseH - rimH) * bankT;
      height = isChannel ? Math.min(height, gorgeH) : gorgeH;
      waterMask = Math.max(waterMask, (1 - smoothstep(st.halfW, st.halfW + 4.0, st.dist)) * 0.8);
    }
  }
  return { hasOverride, isChannel, height, waterMask };
}