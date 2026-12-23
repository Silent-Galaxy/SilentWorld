import { hash2D } from '../world/Noise2D.ts';

export type PaintedTreeSpecies = 'broadleaf' | 'pine' | 'cypress';

export interface PaintedTreeCell {
  readonly gx: number;
  readonly gz: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly species: PaintedTreeSpecies;
  readonly tint: number;
}

export interface FoliageBackupEntry {
  readonly key: string;
  readonly prev: PaintedTreeCell | null;
  next: PaintedTreeCell | null;
}

export interface SerializedFoliageGrid {
  readonly items: [number, number, number, number, number, number, number, number][]; // [gx, gz, x10, y10, z10, spCode, sc100, rot100]
}

const F_STEP = 6;
const INV_F = 1 / F_STEP;
const SPECIES_LIST: readonly PaintedTreeSpecies[] = ['broadleaf', 'pine', 'cypress'];

export class CreatorFoliageGrid {
  private readonly cells = new Map<string, PaintedTreeCell>();

  public clear(): void {
    this.cells.clear();
  }

  public getCount(): number {
    return this.cells.size;
  }

  public getAllCells(): PaintedTreeCell[] {
    return Array.from(this.cells.values());
  }

  public setAllCells(list: readonly PaintedTreeCell[]): void {
    this.cells.clear();
    for (const c of list) this.cells.set(`${c.gx},${c.gz}`, c);
  }

  public setCellByKey(key: string, val: PaintedTreeCell | null): void {
    if (!val) this.cells.delete(key);
    else this.cells.set(key, val);
  }

  public paintAt(
    cx: number,
    cz: number,
    radius: number,
    species: PaintedTreeSpecies,
    density: number,
    erase: boolean,
    groundFn: (wx: number, wz: number) => number,
    isWetFn: (wx: number, wz: number, gy: number) => boolean,
    backup: Map<string, FoliageBackupEntry>
  ): void {
    const minGx = Math.floor((cx - radius) * INV_F);
    const maxGx = Math.ceil((cx + radius) * INV_F);
    const minGz = Math.floor((cz - radius) * INV_F);
    const maxGz = Math.ceil((cz + radius) * INV_F);
    const keepChance = Math.max(0.18, Math.min(1, density));

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        const jx = (hash2D(gx * 19, gz * 31, 901) - 0.5) * 3.8;
        const jz = (hash2D(gx * 23, gz * 13, 907) - 0.5) * 3.8;
        const wx = gx * F_STEP + jx;
        const wz = gz * F_STEP + jz;
        if (Math.hypot(wx - cx, wz - cz) > radius) continue;

        const key = `${gx},${gz}`;
        const prev = this.cells.get(key) ?? null;

        if (erase) {
          if (!prev) continue;
          if (!backup.has(key)) backup.set(key, { key, prev, next: null });
          else backup.get(key)!.next = null;
          this.cells.delete(key);
          continue;
        }

        if (prev) continue;
        if (hash2D(gx * 7, gz * 11, 419) > keepChance) continue;
        const gy = groundFn(wx, wz);
        if (isWetFn(wx, wz, gy)) continue;
        const slX = Math.abs(groundFn(wx + 3, wz) - groundFn(wx - 3, wz)) / 6;
        const slZ = Math.abs(groundFn(wx, wz + 3) - groundFn(wx, wz - 3)) / 6;
        if (Math.max(slX, slZ) > 0.62) continue;

        const r = hash2D(gx * 37, gz * 43, 613);
        const next: PaintedTreeCell = {
          gx,
          gz,
          x: wx,
          y: gy,
          z: wz,
          scale: 0.78 + r * 0.72,
          rotY: hash2D(gx * 11, gz * 29, 773) * Math.PI * 2,
          species,
          tint: hash2D(gx * 41, gz * 17, 509)
        };
        if (!backup.has(key)) backup.set(key, { key, prev: null, next });
        else backup.get(key)!.next = next;
        this.cells.set(key, next);
      }
    }
  }

  public collectInBounds(minX: number, minZ: number, maxX: number, maxZ: number): PaintedTreeCell[] {
    const out: PaintedTreeCell[] = [];
    for (const c of this.cells.values()) {
      if (c.x >= minX && c.x < maxX && c.z >= minZ && c.z < maxZ) out.push(c);
    }
    return out;
  }

  public serialize(): SerializedFoliageGrid {
    const items: [number, number, number, number, number, number, number, number][] = [];
    for (const c of this.cells.values()) {
      items.push([
        c.gx,
        c.gz,
        Math.round(c.x * 10),
        Math.round(c.y * 10),
        Math.round(c.z * 10),
        Math.max(0, SPECIES_LIST.indexOf(c.species)),
        Math.round(c.scale * 100),
        Math.round(c.rotY * 100)
      ]);
    }
    return { items };
  }

  public deserialize(data?: SerializedFoliageGrid): void {
    this.clear();
    if (!data || !Array.isArray(data.items)) return;
    for (const it of data.items) {
      if (!Array.isArray(it) || it.length < 8) continue;
      const key = `${it[0]},${it[1]}`;
      this.cells.set(key, {
        gx: it[0],
        gz: it[1],
        x: it[2] / 10,
        y: it[3] / 10,
        z: it[4] / 10,
        species: SPECIES_LIST[it[5]] ?? 'broadleaf',
        scale: it[6] / 100,
        rotY: it[7] / 100,
        tint: hash2D(it[0] * 41, it[1] * 17, 509)
      });
    }
  }
}
