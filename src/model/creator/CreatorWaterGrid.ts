import { clamp } from '../../core/MathUtils.ts';
import type { WaterPresetId } from './WorldOverrideOps.ts';

export const WATER_STEP_M = 4;
const INV_STEP = 0.25;
const BLK = 32;
const BLK_CELLS = BLK * BLK;
export const DRY_WATER_Y = -9999;

export interface WaterStyleConfig {
  presetId: WaterPresetId;
  waveHeight: number;
  waveSpeed: number;
  shallowHex: string;
  deepHex: string;
}

export interface WaterBackupEntry {
  readonly gx: number;
  readonly gz: number;
  readonly prevY: number;
  nextY: number;
  readonly prevFx: number;
  nextFx: number;
  readonly prevFz: number;
  nextFz: number;
}

export interface SerializedWaterGrid {
  readonly style: WaterStyleConfig;
  readonly cells: [number, number, number, number, number][]; // [gx, gz, surfaceYCm, fx100, fz100]
}

export interface CreatorWaterSample {
  readonly kind: 'lake' | 'marsh' | 'stream';
  readonly surfaceY: number;
  readonly bedY: number;
  readonly depth: number;
  readonly flowX: number;
  readonly flowZ: number;
}

export function createDefaultWaterStyle(): WaterStyleConfig {
  return {
    presetId: 'lake',
    waveHeight: 1.0,
    waveSpeed: 1.0,
    shallowHex: '#19c8d8',
    deepHex: '#053a7a'
  };
}

function bKey(bx: number, bz: number): string {
  return `${bx},${bz}`;
}

function presetToWaterKind(id: WaterPresetId): 'lake' | 'marsh' | 'stream' {
  if (id === 'marsh') return 'marsh';
  if (id === 'stream_waterfall') return 'stream';
  return 'lake';
}

interface BasinCandidate {
  readonly gx: number;
  readonly gz: number;
  readonly gH: number;
  readonly dist: number;
}

export class CreatorWaterGrid {
  private readonly levelBlocks = new Map<string, Float32Array>();
  private readonly flowXBlocks = new Map<string, Float32Array>();
  private readonly flowZBlocks = new Map<string, Float32Array>();
  public style: WaterStyleConfig = createDefaultWaterStyle();

  public clear(): void {
    this.levelBlocks.clear();
    this.flowXBlocks.clear();
    this.flowZBlocks.clear();
  }

  public hasAnyWater(): boolean {
    return this.levelBlocks.size > 0;
  }

  public getCellLevel(gx: number, gz: number): number {
    const bx = Math.floor(gx / BLK);
    const bz = Math.floor(gz / BLK);
    const arr = this.levelBlocks.get(bKey(bx, bz));
    if (!arr) return DRY_WATER_Y;
    return arr[(gz - bz * BLK) * BLK + (gx - bx * BLK)];
  }

  public getCellFlow(gx: number, gz: number): [number, number] {
    const bx = Math.floor(gx / BLK);
    const bz = Math.floor(gz / BLK);
    const k = bKey(bx, bz);
    const idx = (gz - bz * BLK) * BLK + (gx - bx * BLK);
    return [this.flowXBlocks.get(k)?.[idx] ?? 0, this.flowZBlocks.get(k)?.[idx] ?? 0];
  }

  public setCell(gx: number, gz: number, surfaceY: number, fx = 0, fz = 0): void {
    const bx = Math.floor(gx / BLK);
    const bz = Math.floor(gz / BLK);
    const k = bKey(bx, bz);
    const idx = (gz - bz * BLK) * BLK + (gx - bx * BLK);

    let lArr = this.levelBlocks.get(k);
    if (!lArr) {
      if (surfaceY <= DRY_WATER_Y + 1) return;
      lArr = new Float32Array(BLK_CELLS).fill(DRY_WATER_Y);
      this.levelBlocks.set(k, lArr);
    }
    lArr[idx] = surfaceY;
    if (surfaceY <= DRY_WATER_Y + 1) {
      let anyWet = false;
      for (let i = 0; i < BLK_CELLS; i++) {
        if (lArr[i] > DRY_WATER_Y + 1) { anyWet = true; break; }
      }
      if (!anyWet) {
        this.levelBlocks.delete(k);
        this.flowXBlocks.delete(k);
        this.flowZBlocks.delete(k);
      }
      return;
    }

    let xArr = this.flowXBlocks.get(k);
    let zArr = this.flowZBlocks.get(k);
    if (!xArr && (Math.abs(fx) > 0.01 || Math.abs(fz) > 0.01)) {
      xArr = new Float32Array(BLK_CELLS);
      zArr = new Float32Array(BLK_CELLS);
      this.flowXBlocks.set(k, xArr);
      this.flowZBlocks.set(k, zArr);
    }
    if (xArr && zArr) {
      xArr[idx] = fx;
      zArr[idx] = fz;
    }
  }

  public getBlockMaps(): {
    levelBlocks: ReadonlyMap<string, Float32Array>;
    flowXBlocks: ReadonlyMap<string, Float32Array>;
    flowZBlocks: ReadonlyMap<string, Float32Array>;
  } {
    return { levelBlocks: this.levelBlocks, flowXBlocks: this.flowXBlocks, flowZBlocks: this.flowZBlocks };
  }

  public forEachWetBlock(cb: (bx: number, bz: number, levels: Float32Array) => void): void {
    for (const [k, arr] of this.levelBlocks) {
      const [bxStr, bzStr] = k.split(',');
      cb(Number(bxStr), Number(bzStr), arr);
    }
  }

  public sampleAt(x: number, z: number, groundY: number): CreatorWaterSample | null {
    if (this.levelBlocks.size === 0) return null;
    const fx = x * INV_STEP;
    const fz = z * INV_STEP;
    const gx0 = Math.floor(fx);
    const gz0 = Math.floor(fz);

    let bestY = DRY_WATER_Y;
    let sumFx = 0;
    let sumFz = 0;
    let wetCount = 0;
    for (let oz = 0; oz <= 1; oz++) {
      for (let ox = 0; ox <= 1; ox++) {
        const ly = this.getCellLevel(gx0 + ox, gz0 + oz);
        if (ly > DRY_WATER_Y + 1) {
          if (ly > bestY) bestY = ly;
          const [vx, vz] = this.getCellFlow(gx0 + ox, gz0 + oz);
          sumFx += vx;
          sumFz += vz;
          wetCount++;
        }
      }
    }
    if (wetCount === 0 || bestY <= groundY + 0.015) return null;
    return {
      kind: presetToWaterKind(this.style.presetId),
      surfaceY: bestY,
      bedY: groundY,
      depth: bestY - groundY,
      flowX: sumFx / wetCount,
      flowZ: sumFz / wetCount
    };
  }

  public pourAt(
    cx: number,
    cz: number,
    radius: number,
    strength: number,
    groundFn: (wx: number, wz: number) => number,
    backup: Map<string, WaterBackupEntry>
  ): void {
    let sx = Math.round(cx * INV_STEP);
    let sz = Math.round(cz * INV_STEP);
    let sinkH = groundFn(sx * WATER_STEP_M, sz * WATER_STEP_M);

    // Follow terrain slope downhill if pouring onto dry ground to find basin bottom
    if (this.getCellLevel(sx, sz) <= DRY_WATER_Y + 1) {
      for (let step = 0; step < 12; step++) {
        let bestNx = sx;
        let bestNz = sz;
        let bestH = sinkH;
        for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = sx + ox;
          const nz = sz + oz;
          if (Math.hypot(nx * WATER_STEP_M - cx, nz * WATER_STEP_M - cz) > radius * 1.4) continue;
          const nh = groundFn(nx * WATER_STEP_M, nz * WATER_STEP_M);
          if (nh < bestH - 0.03) {
            bestH = nh;
            bestNx = nx;
            bestNz = nz;
          }
        }
        if (bestNx === sx && bestNz === sz) break;
        sx = bestNx;
        sz = bestNz;
        sinkH = bestH;
      }
    }

    const maxSpanM = clamp(radius * 2.2, 24, 170);
    const maxCells = clamp(Math.round((maxSpanM * maxSpanM) / 16 * 0.75), 36, 900);
    const queue: BasinCandidate[] = [{ gx: sx, gz: sz, gH: sinkH, dist: 0 }];
    const visited = new Set<string>([`${sx},${sz}`]);
    const basin: BasinCandidate[] = [];
    const sinkWx = sx * WATER_STEP_M;
    const sinkWz = sz * WATER_STEP_M;

    while (queue.length > 0 && basin.length < maxCells) {
      let minIdx = 0;
      for (let i = 1; i < queue.length; i++) {
        if (queue[i].gH < queue[minIdx].gH) minIdx = i;
      }
      const cur = queue[minIdx];
      queue[minIdx] = queue[queue.length - 1];
      queue.pop();
      basin.push(cur);

      for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cur.gx + ox;
        const nz = cur.gz + oz;
        const k = `${nx},${nz}`;
        if (visited.has(k)) continue;
        visited.add(k);
        const wx = nx * WATER_STEP_M;
        const wz = nz * WATER_STEP_M;
        const dist = Math.hypot(wx - sinkWx, wz - sinkWz);
        if (dist > maxSpanM) continue;
        queue.push({ gx: nx, gz: nz, gH: groundFn(wx, wz), dist });
      }
    }

    if (basin.length === 0) return;
    basin.sort((a, b) => a.gH - b.gH);
    const highestCollected = basin[basin.length - 1].gH;
    const isEnclosedBasin = highestCollected - sinkH > 0.45;
    const poolCap = isEnclosedBasin ? basin : basin.filter((c) => c.dist <= radius);
    if (poolCap.length === 0) return;

    const cellArea = WATER_STEP_M * WATER_STEP_M;
    const pourVolM3 = Math.max(12, radius * radius * 0.14 * clamp(strength * 0.25, 0.25, 3.5));
    let curVolM3 = 0;
    for (const c of poolCap) {
      const ly = this.getCellLevel(c.gx, c.gz);
      if (ly > c.gH) curVolM3 += (ly - c.gH) * cellArea;
    }

    let targetY = poolCap[0].gH + 0.45;
    if (!isEnclosedBasin) {
      let maxCur = poolCap[0].gH;
      for (const c of poolCap) maxCur = Math.max(maxCur, this.getCellLevel(c.gx, c.gz));
      targetY = Math.max(sinkH + 0.6, maxCur + clamp(strength * 0.04, 0.12, 0.75));
    } else {
      const goalVol = curVolM3 + pourVolM3;
      let accVol = 0;
      targetY = poolCap[poolCap.length - 1].gH;
      for (let i = 0; i < poolCap.length - 1; i++) {
        const dh = poolCap[i + 1].gH - poolCap[i].gH;
        const slabVol = (i + 1) * cellArea * dh;
        if (accVol + slabVol >= goalVol) {
          targetY = poolCap[i].gH + (goalVol - accVol) / ((i + 1) * cellArea);
          break;
        }
        accVol += slabVol;
      }
      if (accVol < goalVol && poolCap.length < maxCells) {
        targetY = poolCap[poolCap.length - 1].gH + Math.min(0.8, (goalVol - accVol) / (poolCap.length * cellArea));
      }
    }

    for (const c of poolCap) {
      if (c.gH >= targetY - 0.02) continue;
      const k = `${c.gx},${c.gz}`;
      const prevY = this.getCellLevel(c.gx, c.gz);
      const [prevFx, prevFz] = this.getCellFlow(c.gx, c.gz);
      let entry = backup.get(k);
      if (!entry) {
        entry = { gx: c.gx, gz: c.gz, prevY, nextY: prevY, prevFx, nextFx: prevFx, prevFz, nextFz: prevFz };
        backup.set(k, entry);
      }
      const nextY = Math.max(prevY, targetY);
      const dx = c.gx * WATER_STEP_M - sinkWx;
      const dz = c.gz * WATER_STEP_M - sinkWz;
      const len = Math.max(1, Math.hypot(dx, dz));
      const flowMul = this.style.presetId === 'stream_waterfall' ? 1.8 : 0.45;
      const nextFx = (dx / len) * flowMul;
      const nextFz = (dz / len) * flowMul;
      entry.nextY = nextY;
      entry.nextFx = nextFx;
      entry.nextFz = nextFz;
      this.setCell(c.gx, c.gz, nextY, nextFx, nextFz);
    }
  }

  public drainAt(
    cx: number,
    cz: number,
    radius: number,
    strength: number,
    groundFn: (wx: number, wz: number) => number,
    backup: Map<string, WaterBackupEntry>
  ): void {
    const minGx = Math.floor((cx - radius) * INV_STEP);
    const maxGx = Math.ceil((cx + radius) * INV_STEP);
    const minGz = Math.floor((cz - radius) * INV_STEP);
    const maxGz = Math.ceil((cz + radius) * INV_STEP);
    const drop = Math.max(0.35, strength * 0.28);

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (Math.hypot(gx * WATER_STEP_M - cx, gz * WATER_STEP_M - cz) > radius) continue;
        const prevY = this.getCellLevel(gx, gz);
        if (prevY <= DRY_WATER_Y + 1) continue;
        const [prevFx, prevFz] = this.getCellFlow(gx, gz);
        const k = `${gx},${gz}`;
        let entry = backup.get(k);
        if (!entry) {
          entry = { gx, gz, prevY, nextY: prevY, prevFx, nextFx: prevFx, prevFz, nextFz: prevFz };
          backup.set(k, entry);
        }
        const gH = groundFn(gx * WATER_STEP_M, gz * WATER_STEP_M);
        const lowered = prevY - drop;
        const nextY = lowered <= gH + 0.05 ? DRY_WATER_Y : lowered;
        entry.nextY = nextY;
        entry.nextFx = nextY <= DRY_WATER_Y + 1 ? 0 : prevFx;
        entry.nextFz = nextY <= DRY_WATER_Y + 1 ? 0 : prevFz;
        this.setCell(gx, gz, nextY, entry.nextFx, entry.nextFz);
      }
    }
  }

  public getSummaryStats(): { wetCells: number; minY: number; maxY: number; areaM2: number } {
    let wetCells = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const arr of this.levelBlocks.values()) {
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        if (v > DRY_WATER_Y + 1) {
          wetCells++;
          if (v < minY) minY = v;
          if (v > maxY) maxY = v;
        }
      }
    }
    return {
      wetCells,
      minY: wetCells > 0 ? minY : 0,
      maxY: wetCells > 0 ? maxY : 0,
      areaM2: wetCells * WATER_STEP_M * WATER_STEP_M
    };
  }

  public serialize(): SerializedWaterGrid {
    const cells: [number, number, number, number, number][] = [];
    for (const [k, arr] of this.levelBlocks) {
      const [bxStr, bzStr] = k.split(',');
      const bx = Number(bxStr);
      const bz = Number(bzStr);
      const xArr = this.flowXBlocks.get(k);
      const zArr = this.flowZBlocks.get(k);
      for (let lz = 0; lz < BLK; lz++) {
        for (let lx = 0; lx < BLK; lx++) {
          const idx = lz * BLK + lx;
          const ly = arr[idx];
          if (ly > DRY_WATER_Y + 1) {
            cells.push([
              bx * BLK + lx,
              bz * BLK + lz,
              Math.round(ly * 100),
              Math.round((xArr?.[idx] ?? 0) * 100),
              Math.round((zArr?.[idx] ?? 0) * 100)
            ]);
          }
        }
      }
    }
    return { style: { ...this.style }, cells };
  }

  public deserialize(data?: SerializedWaterGrid): void {
    this.clear();
    this.style = data?.style ? { ...createDefaultWaterStyle(), ...data.style } : createDefaultWaterStyle();
    if (!data || !Array.isArray(data.cells)) return;
    for (const item of data.cells) {
      if (Array.isArray(item) && item.length >= 3) {
        this.setCell(item[0], item[1], item[2] / 100, (item[3] ?? 0) / 100, (item[4] ?? 0) / 100);
      }
    }
  }
}
