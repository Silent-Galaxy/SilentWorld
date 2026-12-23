import { clamp } from '../../core/MathUtils.ts';
import type { CreatorSurfaceKind } from './WorldOverrideOps.ts';

export const GRID_STEP_M = 4;
const INV_STEP = 0.25;
const BLK = 32;
const BLK_CELLS = BLK * BLK;

const SURF_TO_CODE: Record<CreatorSurfaceKind, number> = {
  grass: 1,
  sand: 2,
  mud: 3,
  cobble: 4,
  concrete: 5,
  asphalt: 6
};

const CODE_TO_SURF: readonly (CreatorSurfaceKind | null)[] = [
  null, 'grass', 'sand', 'mud', 'cobble', 'concrete', 'asphalt'
];

export interface CellBackupEntry {
  readonly gx: number;
  readonly gz: number;
  readonly prevH: number;
  nextH: number;
  readonly prevB: number;
  nextB: number;
}

export interface SerializedPlanetGrid {
  readonly cells: [number, number, number, number][]; // [gx, gz, roundDeltaCm, biomeCode]
}

export interface CopiedAreaStamp {
  readonly radius: number;
  readonly cells: readonly [number, number, number, number][]; // [dx, dz, relHeightCm, biomeCode]
}

function blkKey(bx: number, bz: number): string {
  return `${bx},${bz}`;
}

function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export class CreatorTerrainGrid {
  private readonly heightBlocks = new Map<string, Float32Array>();
  private readonly biomeBlocks = new Map<string, Uint8Array>();

  public clear(): void {
    this.heightBlocks.clear();
    this.biomeBlocks.clear();
  }

  public getBlockMaps(): { heightBlocks: ReadonlyMap<string, Float32Array>; biomeBlocks: ReadonlyMap<string, Uint8Array> } {
    return { heightBlocks: this.heightBlocks, biomeBlocks: this.biomeBlocks };
  }

  public getCellDelta(gx: number, gz: number): number {
    const bx = Math.floor(gx / BLK);
    const bz = Math.floor(gz / BLK);
    const arr = this.heightBlocks.get(blkKey(bx, bz));
    if (!arr) return 0;
    const lx = gx - bx * BLK;
    const lz = gz - bz * BLK;
    return arr[lz * BLK + lx];
  }

  public getCellBiome(gx: number, gz: number): number {
    const bx = Math.floor(gx / BLK);
    const bz = Math.floor(gz / BLK);
    const arr = this.biomeBlocks.get(blkKey(bx, bz));
    if (!arr) return 0;
    const lx = gx - bx * BLK;
    const lz = gz - bz * BLK;
    return arr[lz * BLK + lx];
  }

  public setCell(gx: number, gz: number, deltaH: number, biomeCode: number): void {
    const bx = Math.floor(gx / BLK);
    const bz = Math.floor(gz / BLK);
    const key = blkKey(bx, bz);
    const idx = (gz - bz * BLK) * BLK + (gx - bx * BLK);

    let hArr = this.heightBlocks.get(key);
    if (!hArr && Math.abs(deltaH) > 0.001) {
      hArr = new Float32Array(BLK_CELLS);
      this.heightBlocks.set(key, hArr);
    }
    if (hArr) hArr[idx] = deltaH;

    let bArr = this.biomeBlocks.get(key);
    if (!bArr && biomeCode > 0) {
      bArr = new Uint8Array(BLK_CELLS);
      this.biomeBlocks.set(key, bArr);
    }
    if (bArr) bArr[idx] = biomeCode;
  }

  public sampleBilinearHeightDelta(x: number, z: number): number {
    if (this.heightBlocks.size === 0) return 0;
    const fx = x * INV_STEP;
    const fz = z * INV_STEP;
    const gx0 = Math.floor(fx);
    const gz0 = Math.floor(fz);
    const tx = fx - gx0;
    const tz = fz - gz0;
    const d00 = this.getCellDelta(gx0, gz0);
    const d10 = this.getCellDelta(gx0 + 1, gz0);
    const d01 = this.getCellDelta(gx0, gz0 + 1);
    const d11 = this.getCellDelta(gx0 + 1, gz0 + 1);
    return (d00 * (1 - tx) + d10 * tx) * (1 - tz) + (d01 * (1 - tx) + d11 * tx) * tz;
  }

  public sampleBiomeBlend(
    x: number,
    z: number,
    includeWeights: boolean,
    out: { wGrass: number; wSand: number; wMud: number; wCobble: number; wConcrete: number; surface: CreatorSurfaceKind; zoneId: string | null }
  ): boolean {
    if (this.biomeBlocks.size === 0) return false;
    const fx = x * INV_STEP;
    const fz = z * INV_STEP;
    const gx0 = Math.floor(fx);
    const gz0 = Math.floor(fz);
    const tx = fx - gx0;
    const tz = fz - gz0;

    const c00 = this.getCellBiome(gx0, gz0);
    const c10 = this.getCellBiome(gx0 + 1, gz0);
    const c01 = this.getCellBiome(gx0, gz0 + 1);
    const c11 = this.getCellBiome(gx0 + 1, gz0 + 1);
    if (c00 === 0 && c10 === 0 && c01 === 0 && c11 === 0) return false;

    const w00 = (1 - tx) * (1 - tz);
    const w10 = tx * (1 - tz);
    const w01 = (1 - tx) * tz;
    const w11 = tx * tz;

    const nearest = tx < 0.5 ? (tz < 0.5 ? c00 : c01) : (tz < 0.5 ? c10 : c11);
    const nearSurf = CODE_TO_SURF[nearest];
    if (nearSurf) {
      out.surface = nearSurf;
      out.zoneId = null;
    }
    if (!includeWeights) return Boolean(nearSurf);

    const blend = (c00 > 0 ? w00 : 0) + (c10 > 0 ? w10 : 0) + (c01 > 0 ? w01 : 0) + (c11 > 0 ? w11 : 0);
    if (blend <= 0.001) return false;
    const keep = 1 - blend;
    out.wGrass *= keep;
    out.wSand *= keep;
    out.wMud *= keep;
    out.wCobble *= keep;
    out.wConcrete *= keep;

    const addCode = (code: number, w: number): void => {
      if (code === 1) out.wGrass += w;
      else if (code === 2) out.wSand += w;
      else if (code === 3) out.wMud += w;
      else if (code === 4 || code === 6) out.wCobble += w;
      else if (code === 5) out.wConcrete += w;
    };
    addCode(c00, w00);
    addCode(c10, w10);
    addCode(c01, w01);
    addCode(c11, w11);
    return true;
  }

  public applyBrush(
    kind: 'raise' | 'dig' | 'flatten' | 'smooth' | 'biome',
    cx: number,
    cz: number,
    radius: number,
    strength: number,
    softness: number,
    targetY: number | null,
    surface: CreatorSurfaceKind,
    baseHeightFn: (wx: number, wz: number) => number,
    backup: Map<string, CellBackupEntry>
  ): void {
    const minGx = Math.floor((cx - radius) * INV_STEP);
    const maxGx = Math.ceil((cx + radius) * INV_STEP);
    const minGz = Math.floor((cz - radius) * INV_STEP);
    const maxGz = Math.ceil((cz + radius) * INV_STEP);
    const soft = clamp(softness, 0.1, 1.0);
    const bCode = SURF_TO_CODE[surface] ?? 1;

    const cols = maxGx - minGx + 1;
    const rows = maxGz - minGz + 1;
    let smoothTargets: Float32Array | null = null;
    if (kind === 'smooth') {
      smoothTargets = new Float32Array(cols * rows);
      for (let rz = 0; rz < rows; rz++) {
        for (let rx = 0; rx < cols; rx++) {
          const gx = minGx + rx;
          const gz = minGz + rz;
          let sum = 0;
          for (let oz = -1; oz <= 1; oz++) {
            for (let ox = -1; ox <= 1; ox++) {
              const nx = gx + ox;
              const nz = gz + oz;
              sum += baseHeightFn(nx * GRID_STEP_M, nz * GRID_STEP_M) + this.getCellDelta(nx, nz);
            }
          }
          smoothTargets[rz * cols + rx] = sum / 9;
        }
      }
    }

    for (let rz = 0; rz < rows; rz++) {
      const gz = minGz + rz;
      const wz = gz * GRID_STEP_M;
      for (let rx = 0; rx < cols; rx++) {
        const gx = minGx + rx;
        const wx = gx * GRID_STEP_M;
        const dist = Math.hypot(wx - cx, wz - cz);
        if (dist >= radius) continue;

        const u = 1 - dist / radius;
        const edgeT = Math.min(1, u / soft);
        const falloff = quintic(edgeT);

        const prevH = this.getCellDelta(gx, gz);
        const prevB = this.getCellBiome(gx, gz);
        const k = `${gx},${gz}`;
        let entry = backup.get(k);
        if (!entry) {
          entry = { gx, gz, prevH, nextH: prevH, prevB, nextB: prevB };
          backup.set(k, entry);
        }

        let nextH = prevH;
        let nextB = prevB;
        const baseH = baseHeightFn(wx, wz);

        if (kind === 'raise') {
          const step = strength * falloff;
          if (targetY !== null) {
            const curH = baseH + prevH;
            if (curH < targetY) nextH = prevH + Math.min(step, targetY - curH);
          } else {
            nextH = prevH + step;
          }
        } else if (kind === 'dig') {
          const step = strength * falloff;
          if (targetY !== null) {
            const curH = baseH + prevH;
            if (curH > targetY) nextH = prevH - Math.min(step, curH - targetY);
          } else {
            nextH = prevH - step;
          }
        } else if (kind === 'flatten' && targetY !== null) {
          const desiredDelta = targetY - baseH;
          const blend = clamp(falloff * clamp(strength * 0.14, 0.2, 1), 0, 1);
          nextH = prevH + (desiredDelta - prevH) * blend;
        } else if (kind === 'smooth' && smoothTargets) {
          const avgTotal = smoothTargets[rz * cols + rx];
          const desiredDelta = avgTotal - baseH;
          const blend = clamp(falloff * clamp(strength * 0.08, 0.12, 0.85), 0, 0.85);
          nextH = prevH + (desiredDelta - prevH) * blend;
        } else if (kind === 'biome' && falloff > 0.22) {
          nextB = bCode;
        }

        nextH = clamp(nextH, -120, 450);
        entry.nextH = nextH;
      entry.nextB = nextB;
      this.setCell(gx, gz, nextH, nextB);
    }
  }
}

  public serialize(): SerializedPlanetGrid {
    const cells: [number, number, number, number][] = [];
    const seen = new Set<string>();
    const pushBlock = (bKey: string): void => {
      if (seen.has(bKey)) return;
      seen.add(bKey);
      const [bxStr, bzStr] = bKey.split(',');
      const bx = Number(bxStr);
      const bz = Number(bzStr);
      const hArr = this.heightBlocks.get(bKey);
      const bArr = this.biomeBlocks.get(bKey);
      for (let lz = 0; lz < BLK; lz++) {
        for (let lx = 0; lx < BLK; lx++) {
          const idx = lz * BLK + lx;
          const dh = hArr ? hArr[idx] : 0;
          const bc = bArr ? bArr[idx] : 0;
          if (Math.abs(dh) > 0.01 || bc > 0) {
            cells.push([bx * BLK + lx, bz * BLK + lz, Math.round(dh * 100), bc]);
          }
        }
      }
    };
    for (const k of this.heightBlocks.keys()) pushBlock(k);
    for (const k of this.biomeBlocks.keys()) pushBlock(k);
    return { cells };
  }

  public deserialize(data?: SerializedPlanetGrid): void {
    this.clear();
    if (!data || !Array.isArray(data.cells)) return;
    for (const item of data.cells) {
      if (Array.isArray(item) && item.length >= 4) {
        this.setCell(item[0], item[1], item[2] / 100, item[3]);
      }
    }
  }

  public copyRegion(
    cx: number,
    cz: number,
    radius: number,
    baseHeightFn: (wx: number, wz: number) => number
  ): CopiedAreaStamp {
    const centerGx = Math.round(cx * INV_STEP);
    const centerGz = Math.round(cz * INV_STEP);
    const centerH = baseHeightFn(centerGx * GRID_STEP_M, centerGz * GRID_STEP_M) + this.getCellDelta(centerGx, centerGz);
    const radCells = Math.ceil(radius * INV_STEP);
    const cells: [number, number, number, number][] = [];

    for (let dz = -radCells; dz <= radCells; dz++) {
      for (let dx = -radCells; dx <= radCells; dx++) {
        if (Math.hypot(dx * GRID_STEP_M, dz * GRID_STEP_M) > radius) continue;
        const gx = centerGx + dx;
        const gz = centerGz + dz;
        const totalH = baseHeightFn(gx * GRID_STEP_M, gz * GRID_STEP_M) + this.getCellDelta(gx, gz);
        const relCm = Math.round((totalH - centerH) * 100);
        const bCode = this.getCellBiome(gx, gz);
        cells.push([dx, dz, relCm, bCode]);
      }
    }
    return { radius, cells };
  }

  public pasteRegion(
    stamp: CopiedAreaStamp,
    cx: number,
    cz: number,
    softness: number,
    baseHeightFn: (wx: number, wz: number) => number,
    backup: Map<string, CellBackupEntry>
  ): void {
    const centerGx = Math.round(cx * INV_STEP);
    const centerGz = Math.round(cz * INV_STEP);
    const centerBaseH = baseHeightFn(centerGx * GRID_STEP_M, centerGz * GRID_STEP_M) + this.getCellDelta(centerGx, centerGz);
    const soft = clamp(softness, 0.1, 1.0);

    for (const [dx, dz, relCm, bCode] of stamp.cells) {
      const dist = Math.hypot(dx * GRID_STEP_M, dz * GRID_STEP_M);
      if (dist >= stamp.radius) continue;
      const u = 1 - dist / stamp.radius;
      const blend = quintic(Math.min(1, u / soft));

      const gx = centerGx + dx;
      const gz = centerGz + dz;
      const prevH = this.getCellDelta(gx, gz);
      const prevB = this.getCellBiome(gx, gz);
      const k = `${gx},${gz}`;
      let entry = backup.get(k);
      if (!entry) {
        entry = { gx, gz, prevH, nextH: prevH, prevB, nextB: prevB };
        backup.set(k, entry);
      }

      const localBase = baseHeightFn(gx * GRID_STEP_M, gz * GRID_STEP_M);
      const targetDelta = (centerBaseH + relCm / 100) - localBase;
      const nextH = clamp(prevH + (targetDelta - prevH) * blend, -120, 450);
      const nextB = bCode > 0 && blend > 0.35 ? bCode : prevB;
      entry.nextH = nextH;
      entry.nextB = nextB;
      this.setCell(gx, gz, nextH, nextB);
    }
  }
}