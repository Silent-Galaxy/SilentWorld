import { clamp, smoothstep } from '../../core/MathUtils.ts';
import { fbm2D } from '../world/Noise2D.ts';
import { GRID_STEP_M, type CellBackupEntry, type CreatorTerrainGrid } from './CreatorTerrainGrid.ts';
import type { CreatorSurfaceKind } from './WorldOverrideOps.ts';

export type RectExpand = (x: number, z: number, r: number) => void;

export interface PolyClosestResult {
  readonly d: number;
  readonly u: number;
  readonly tx: number;
  readonly tz: number;
  readonly segIdx: number;
  readonly segT: number;
}

const SURF_CODE: Record<CreatorSurfaceKind, number> = { grass: 1, sand: 2, mud: 3, cobble: 4, concrete: 5, asphalt: 6 };

export function backupTerrainCell(
  terrain: CreatorTerrainGrid, gx: number, gz: number, b: Map<string, CellBackupEntry>
): CellBackupEntry {
  const k = `${gx},${gz}`;
  let e = b.get(k);
  if (!e) {
    const prevH = terrain.getCellDelta(gx, gz);
    const prevB = terrain.getCellBiome(gx, gz);
    e = { gx, gz, prevH, nextH: prevH, prevB, nextB: prevB };
    b.set(k, e);
  }
  return e;
}

export function closestPoly(px: number, pz: number, pts: readonly [number, number][]): PolyClosestResult {
  if (pts.length === 1) {
    return { d: Math.hypot(px - pts[0][0], pz - pts[0][1]), u: 0.5, tx: 1, tz: 0, segIdx: 0, segT: 0 };
  }
  let bestD = Infinity, bestU = 0, bestTx = 1, bestTz = 0, bestSeg = 0, bestT = 0;
  let acc = 0, total = 0;
  for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  total = Math.max(0.001, total);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const vx = x2 - x1, vz = z2 - z1, len = Math.hypot(vx, vz);
    if (len < 0.01) continue;
    const t = clamp(((px - x1) * vx + (pz - z1) * vz) / (len * len), 0, 1);
    const d = Math.hypot(px - (x1 + vx * t), pz - (z1 + vz * t));
    if (d < bestD) { bestD = d; bestU = (acc + t * len) / total; bestTx = vx / len; bestTz = vz / len; bestSeg = i; bestT = t; }
    acc += len;
  }
  return { d: bestD, u: bestU, tx: bestTx, tz: bestTz, segIdx: bestSeg, segT: bestT };
}

export function applyRidgeMacro(
  pts: readonly [number, number][], width: number, height: number, surface: CreatorSurfaceKind | undefined,
  terrain: CreatorTerrainGrid, _baseFn: (wx: number, wz: number) => number,
  backup: Map<string, CellBackupEntry>, expand: RectExpand
): number {
  if (pts.length === 0) return 0;
  const halfW = clamp(width, 12, 220);
  const isDig = height < 0;
  const peakH = clamp(Math.abs(height), 2, 220);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const pad = halfW * 1.45;
  const gx0 = Math.floor((minX - pad) / GRID_STEP_M), gx1 = Math.ceil((maxX + pad) / GRID_STEP_M);
  const gz0 = Math.floor((minZ - pad) / GRID_STEP_M), gz1 = Math.ceil((maxZ + pad) / GRID_STEP_M);
  const surfC = surface ? (SURF_CODE[surface] ?? 5) : (isDig ? 5 : 0);

  for (let gz = gz0; gz <= gz1; gz++) {
    const wz = gz * GRID_STEP_M;
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = gx * GRID_STEP_M;
      const warpX = (fbm2D(wx * 0.011, wz * 0.011, 311, 2) - 0.5) * halfW * 0.42;
      const warpZ = (fbm2D(wx * 0.011, wz * 0.011, 577, 2) - 0.5) * halfW * 0.42;
      const cp = closestPoly(wx + warpX, wz + warpZ, pts);
      const localW = halfW * (0.78 + fbm2D(wx * 0.008, wz * 0.008, 919, 2) * 0.48);
      if (cp.d >= localW) continue;
      const t = cp.d / localW;
      const endFade = pts.length > 1 ? smoothstep(0.0, 0.16, Math.min(cp.u, 1 - cp.u)) * 0.48 + 0.52 : 1.0;
      const apron = Math.pow(1 - t, 1.9);
      const ridged = 1 - Math.abs(fbm2D(wx * 0.022, wz * 0.022, 173, 4) * 2 - 1);
      const spire = Math.pow(ridged, 1.45) * (0.55 + 0.45 * (1 - t));
      const detail = (fbm2D(wx * 0.055, wz * 0.055, 421, 2) - 0.5) * 0.14;
      const dh = peakH * apron * (0.48 + spire * 0.85 + detail) * endFade;
      const e = backupTerrainCell(terrain, gx, gz, backup);
      const nextH = clamp(isDig ? Math.min(e.nextH, -dh) : Math.max(e.nextH, e.prevH + dh * 0.15, dh), -120, 450);
      const nextB = surfC > 0 && dh > peakH * (isDig ? 0.25 : 0.44) ? surfC : e.nextB;
      e.nextH = nextH; e.nextB = nextB;
      terrain.setCell(gx, gz, nextH, nextB);
    }
  }
  expand((minX + maxX) * 0.5, (minZ + maxZ) * 0.5, Math.max(maxX - minX, maxZ - minZ) * 0.5 + pad);
  return 1;
}


export function applyRoadMacro(
  pts: readonly [number, number][], width: number, surface: CreatorSurfaceKind,
  terrain: CreatorTerrainGrid, fullFn: (wx: number, wz: number) => number,
  backup: Map<string, CellBackupEntry>, expand: RectExpand
): number {
  if (pts.length < 2) return 0;
  const halfW = clamp(width, 6, 20) * 0.5;
  const shW = halfW + 3.8;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const surfC = SURF_CODE[surface] ?? 6;
  const roadAt = pts.map(([x, z]) => fullFn(x, z));
  const interpH = (u: number): number => {
    const fIdx = clamp(u, 0, 1) * (roadAt.length - 1);
    const i0 = Math.floor(fIdx), i1 = Math.min(roadAt.length - 1, i0 + 1);
    return roadAt[i0] + (roadAt[i1] - roadAt[i0]) * (fIdx - i0);
  };
  const gx0 = Math.floor((minX - shW - 4) / GRID_STEP_M), gx1 = Math.ceil((maxX + shW + 4) / GRID_STEP_M);
  const gz0 = Math.floor((minZ - shW - 4) / GRID_STEP_M), gz1 = Math.ceil((maxZ + shW + 4) / GRID_STEP_M);
  for (let gz = gz0; gz <= gz1; gz++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = gx * GRID_STEP_M, wz = gz * GRID_STEP_M;
      const cp = closestPoly(wx, wz, pts);
      if (cp.d > shW) continue;
      const e = backupTerrainCell(terrain, gx, gz, backup);
      const curH = fullFn(wx, wz), targetY = interpH(cp.u) + 0.08;
      const blend = cp.d <= halfW ? 1 : 1 - smoothstep(halfW, shW, cp.d);
      e.nextH = clamp(e.prevH + (targetY - curH) * blend, -120, 450);
      e.nextB = cp.d <= halfW ? surfC : cp.d <= halfW + 1.8 ? 4 : e.nextB;
      terrain.setCell(gx, gz, e.nextH, e.nextB);
    }
  }
  expand((minX + maxX) * 0.5, (minZ + maxZ) * 0.5, Math.max(maxX - minX, maxZ - minZ) * 0.5 + shW);
  return 1;
}