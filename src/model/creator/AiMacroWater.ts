import { clamp, smoothstep } from '../../core/MathUtils.ts';
import { fbm2D } from '../world/Noise2D.ts';
import { GRID_STEP_M, type CellBackupEntry, type CreatorTerrainGrid } from './CreatorTerrainGrid.ts';
import { DRY_WATER_Y, WATER_STEP_M, type CreatorWaterGrid, type WaterBackupEntry } from './CreatorWaterGrid.ts';
import { backupTerrainCell, closestPoly, type PolyClosestResult, type RectExpand } from './AiMacroTerrain.ts';

function backupWaterCell(
  water: CreatorWaterGrid, gx: number, gz: number, b: Map<string, WaterBackupEntry>
): WaterBackupEntry {
  const k = `${gx},${gz}`;
  let e = b.get(k);
  if (!e) {
    const prevY = water.getCellLevel(gx, gz);
    const [prevFx, prevFz] = water.getCellFlow(gx, gz);
    e = { gx, gz, prevY, nextY: prevY, prevFx, nextFx: prevFx, prevFz, nextFz: prevFz };
    b.set(k, e);
  }
  return e;
}

function existingWaterCap(wx: number, wz: number, curH: number, goalY: number, water: CreatorWaterGrid): number {
  const wy = water.getCellLevel(Math.round(wx / WATER_STEP_M), Math.round(wz / WATER_STEP_M));
  return wy > DRY_WATER_Y + 1 ? Math.min(goalY, curH, wy - 0.55) : goalY;
}

function buildRiverPath(pts: readonly [number, number][], halfW: number): [number, number][] {
  const path: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(2, Math.ceil(len / 12));
    const nx = -((z2 - z1) / Math.max(1, len)), nz = (x2 - x1) / Math.max(1, len);
    const amp = Math.min(halfW * 0.85, len * 0.14);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const n = fbm2D((x1 + x2) * 0.01 + i, (z1 + z2) * 0.01, 211, 2) - 0.5;
      const bend = (s === 0 && i === 0) ? 0 : Math.sin(t * Math.PI) * n * amp;
      path.push([x1 + (x2 - x1) * t + nx * bend, z1 + (z2 - z1) * t + nz * bend]);
    }
  }
  path.push(pts[pts.length - 1]);
  return path;
}

function samplePathElev(cp: PolyClosestResult, bankAt: readonly number[]): number {
  const i0 = Math.min(bankAt.length - 1, cp.segIdx);
  const i1 = Math.min(bankAt.length - 1, i0 + 1);
  return bankAt[i0] + (bankAt[i1] - bankAt[i0]) * cp.segT;
}

export function applyRiverMacro(
  pts: readonly [number, number][], width: number, depth: number, flowSpeed: number,
  terrain: CreatorTerrainGrid, water: CreatorWaterGrid, _baseFn: (wx: number, wz: number) => number,
  fullFn: (wx: number, wz: number) => number, tBackup: Map<string, CellBackupEntry>,
  wBackup: Map<string, WaterBackupEntry>, expand: RectExpand
): number {
  if (pts.length < 2) return 0;
  const halfW = Math.max(5.5, clamp(width, 6, 56) * 0.65);
  const dMax = clamp(depth, 1.4, 14);
  const spd = clamp(flowSpeed, 0.2, 4.0);
  const path = buildRiverPath(pts, halfW);
  const bankAt = path.map(([x, z]) => fullFn(x, z));
  for (let pass = 0; pass < 14; pass++) {
    for (let i = 1; i < bankAt.length - 1; i++) bankAt[i] = bankAt[i - 1] * 0.25 + bankAt[i] * 0.5 + bankAt[i + 1] * 0.25;
  }
  let flowSign = 1;
  if (bankAt[0] >= bankAt[bankAt.length - 1]) {
    for (let i = 1; i < bankAt.length; i++) bankAt[i] = Math.min(bankAt[i], bankAt[i - 1]);
  } else {
    flowSign = -1;
    for (let i = bankAt.length - 2; i >= 0; i--) bankAt[i] = Math.min(bankAt[i], bankAt[i + 1]);
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of path) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const waterHalfW = halfW * 0.92;
  const bedInnerW = halfW * 0.88;
  const rimOuterW = Math.max(halfW * 1.42, waterHalfW + 5.8);
  const slopeOuterW = Math.max(rimOuterW + 8, halfW * 2.55);
  const surfOffset = clamp(dMax * 0.22, 0.35, 1.1);
  const edgeCut = clamp(dMax * 0.42, 0.72, 1.6);
  const rimOffset = clamp(dMax * 0.22, 0.52, 1.25);
  const pad = slopeOuterW + GRID_STEP_M * 2;

  const gx0 = Math.floor((minX - pad) / GRID_STEP_M), gx1 = Math.ceil((maxX + pad) / GRID_STEP_M);
  const gz0 = Math.floor((minZ - pad) / GRID_STEP_M), gz1 = Math.ceil((maxZ + pad) / GRID_STEP_M);
  for (let gz = gz0; gz <= gz1; gz++) {
    const wz = gz * GRID_STEP_M;
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = gx * GRID_STEP_M;
      const cp = closestPoly(wx, wz, path);
      if (cp.d > slopeOuterW) continue;
      const e = backupTerrainCell(terrain, gx, gz, tBackup);
      const curH = fullFn(wx, wz);
      const surfY = samplePathElev(cp, bankAt) - surfOffset;
      const rimY = surfY + rimOffset;
      let goalY = rimY;
      let blend = 1.0;
      if (cp.d <= bedInnerW) {
        const u = cp.d / bedInnerW;
        const bedY = surfY - edgeCut - Math.max(0, dMax - edgeCut) * Math.pow(Math.max(0, 1 - u * u), 0.65);
        goalY = u < 0.7 ? Math.min(curH, bedY) : bedY + Math.min(0, curH - bedY) * (1 - smoothstep(0.7, 1.0, u));
      } else if (cp.d <= rimOuterW) {
        const tShore = smoothstep(bedInnerW, rimOuterW, cp.d);
        goalY = (surfY - edgeCut) + (rimY - (surfY - edgeCut)) * tShore;
      } else {
        blend = 1 - smoothstep(rimOuterW, slopeOuterW, cp.d);
      }
      goalY = existingWaterCap(wx, wz, curH, goalY, water);
      const nextTotal = curH + (goalY - curH) * blend;
      e.nextH = clamp(e.prevH + (nextTotal - curH), -120, 450);
      e.nextB = cp.d < bedInnerW * 0.85 ? 3 : cp.d < rimOuterW * 0.9 ? 2 : e.nextB;
      terrain.setCell(gx, gz, e.nextH, e.nextB);
    }
  }

  const wGx0 = Math.floor((minX - pad) / WATER_STEP_M), wGx1 = Math.ceil((maxX + pad) / WATER_STEP_M);
  const wGz0 = Math.floor((minZ - pad) / WATER_STEP_M), wGz1 = Math.ceil((maxZ + pad) / WATER_STEP_M);
  for (let gz = wGz0; gz <= wGz1; gz++) {
    const wz = gz * WATER_STEP_M;
    for (let gx = wGx0; gx <= wGx1; gx++) {
      const wx = gx * WATER_STEP_M;
      const cp = closestPoly(wx, wz, path);
      if (cp.d > waterHalfW) continue;
      const surfY = samplePathElev(cp, bankAt) - surfOffset;
      if (fullFn(wx, wz) >= surfY - 0.04) continue;
      const we = backupWaterCell(water, gx, gz, wBackup);
      we.nextY = Math.max(we.prevY, surfY);
      we.nextFx = cp.tx * spd * flowSign;
      we.nextFz = cp.tz * spd * flowSign;
      water.setCell(gx, gz, we.nextY, we.nextFx, we.nextFz);
    }
  }
  expand((minX + maxX) * 0.5, (minZ + maxZ) * 0.5, Math.max(maxX - minX, maxZ - minZ) * 0.5 + pad);
  return 1;
}

export function applyLakeMacro(
  cx: number, cz: number, radius: number, depth: number, targetY: number | undefined,
  terrain: CreatorTerrainGrid, water: CreatorWaterGrid, fullFn: (wx: number, wz: number) => number,
  tBackup: Map<string, CellBackupEntry>, wBackup: Map<string, WaterBackupEntry>, expand: RectExpand
): number {
  const rad = clamp(radius, 10, 180), dMax = clamp(depth, 1.0, 18);
  const rimSamples: number[] = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    rimSamples.push(fullFn(cx + Math.cos(a) * rad * 0.92, cz + Math.sin(a) * rad * 0.92));
  }
  rimSamples.sort((a, b) => a - b);
  const rimRef = rimSamples[Math.floor(rimSamples.length * 0.35)];
  const surfY = targetY !== undefined ? targetY : Math.min(fullFn(cx, cz) + dMax * 0.6, rimRef) - 0.28;
  const edgeCut = clamp(dMax * 0.32, 0.75, 1.6);
  const rimY = surfY + clamp(dMax * 0.22, 0.55, 1.25);
  const pad = rad * 2.15 + 8;

  const localRad = (wx: number, wz: number): number => {
    const a = Math.atan2(wz - cz, wx - cx);
    return rad * (0.74 + 0.38 * fbm2D(Math.cos(a) * 1.6 + cx * 0.008, Math.sin(a) * 1.6 + cz * 0.008, 431, 3));
  };

  const gx0 = Math.floor((cx - pad) / GRID_STEP_M), gx1 = Math.ceil((cx + pad) / GRID_STEP_M);
  const gz0 = Math.floor((cz - pad) / GRID_STEP_M), gz1 = Math.ceil((cz + pad) / GRID_STEP_M);
  for (let gz = gz0; gz <= gz1; gz++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = gx * GRID_STEP_M, wz = gz * GRID_STEP_M, dist = Math.hypot(wx - cx, wz - cz);
      const lr = localRad(wx, wz);
      const rimOuter = Math.max(lr * 1.22, lr + 5.8);
      const slopeOuter = Math.max(rimOuter + 8, lr * 1.82);
      if (dist > slopeOuter) continue;

      const e = backupTerrainCell(terrain, gx, gz, tBackup);
      const curH = fullFn(wx, wz);
      let goalY = rimY;
      let blend = 1.0;
      if (dist <= lr * 0.96) {
        const u = dist / (lr * 0.96);
        const bedY = surfY - edgeCut - Math.max(0, dMax - edgeCut) * Math.pow(Math.max(0, 1 - u * u), 0.58);
        goalY = u < 0.72 ? Math.min(curH, bedY) : bedY + Math.min(0, curH - bedY) * (1 - smoothstep(0.72, 1.0, u));
      } else if (dist <= rimOuter) {
        const tShore = smoothstep(lr * 0.96, rimOuter, dist);
        goalY = (surfY - edgeCut) + (rimY - (surfY - edgeCut)) * tShore;
      } else {
        blend = 1 - smoothstep(rimOuter, slopeOuter, dist);
      }
      goalY = existingWaterCap(wx, wz, curH, goalY, water);
      const nextTotal = curH + (goalY - curH) * blend;
      e.nextH = clamp(e.prevH + (nextTotal - curH), -120, 450);
      e.nextB = dist < lr * 0.72 ? 3 : dist < Math.max(lr * 1.12, lr + 2.2) ? 2 : e.nextB;
      terrain.setCell(gx, gz, e.nextH, e.nextB);
    }
  }

  const wGx0 = Math.floor((cx - pad) / WATER_STEP_M), wGx1 = Math.ceil((cx + pad) / WATER_STEP_M);
  const wGz0 = Math.floor((cz - pad) / WATER_STEP_M), wGz1 = Math.ceil((cz + pad) / WATER_STEP_M);
  for (let gz = wGz0; gz <= wGz1; gz++) {
    for (let gx = wGx0; gx <= wGx1; gx++) {
      const wx = gx * WATER_STEP_M, wz = gz * WATER_STEP_M;
      if (Math.hypot(wx - cx, wz - cz) > localRad(wx, wz) * 1.03) continue;
      if (fullFn(wx, wz) >= surfY - 0.04) continue;
      const we = backupWaterCell(water, gx, gz, wBackup);
      we.nextY = Math.max(we.prevY, surfY);
      water.setCell(gx, gz, we.nextY, 0, 0);
    }
  }
  expand(cx, cz, pad);
  return 1;
}

export function applySeaLevelFlood(
  cx: number, cz: number, radius: number, seaY: number,
  water: CreatorWaterGrid, fullFn: (wx: number, wz: number) => number,
  wBackup: Map<string, WaterBackupEntry>, expand: RectExpand
): number {
  const rad = clamp(radius, 8, 420);
  const gx0 = Math.floor((cx - rad) / WATER_STEP_M), gx1 = Math.ceil((cx + rad) / WATER_STEP_M);
  const gz0 = Math.floor((cz - rad) / WATER_STEP_M), gz1 = Math.ceil((cz + rad) / WATER_STEP_M);
  let wet = 0;
  for (let gz = gz0; gz <= gz1; gz++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = gx * WATER_STEP_M, wz = gz * WATER_STEP_M;
      if (Math.hypot(wx - cx, wz - cz) > rad || fullFn(wx, wz) >= seaY - 0.03) continue;
      const we = backupWaterCell(water, gx, gz, wBackup);
      we.nextY = Math.max(we.prevY, seaY);
      water.setCell(gx, gz, we.nextY, 0, 0);
      wet++;
    }
  }
  expand(cx, cz, rad);
  return wet > 0 ? 1 : 0;
}

export function applySmartWaterPour(
  x: number, z: number, radius: number, fillY: number | undefined, repeat: number | undefined,
  water: CreatorWaterGrid, fullFn: (wx: number, wz: number) => number,
  wBackup: Map<string, WaterBackupEntry>, expand: RectExpand
): number {
  const rad = clamp(radius, 6, 160);
  const passes = fillY !== undefined ? 18 : clamp(Math.round(repeat ?? 1), 1, 20);
  let lastMax = -9999;
  for (let p = 0; p < passes; p++) {
    water.pourAt(x, z, rad, 8, fullFn, wBackup);
    if (fillY !== undefined) {
      let curMax = -9999;
      for (const e of wBackup.values()) {
        if (e.nextY > curMax && Math.hypot(e.gx * WATER_STEP_M - x, e.gz * WATER_STEP_M - z) <= rad * 1.6) curMax = e.nextY;
      }
      if (curMax >= fillY - 0.05 || (p > 0 && curMax <= lastMax + 0.005)) break;
      lastMax = curMax;
    }
  }
  expand(x, z, rad * 2);
  return 1;
}