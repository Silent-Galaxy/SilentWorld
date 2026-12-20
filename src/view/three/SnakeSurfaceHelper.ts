import type { ProceduralAnimal } from './AnimalPoolMotion.ts';

interface SnakeMotionData {
  readonly N: number;
  readonly px: Float64Array;
  readonly pz: Float64Array;
  readonly py: Float64Array;
  readonly r: Float64Array;
  readonly hw: Float64Array;
  readonly speed: number;
}

interface SnakeSurfaceEntry {
  readonly id: string;
  readonly animal: ProceduralAnimal;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  moving: boolean;
  visible: boolean;
}

export class SnakeSurfaceRegistry {
  private readonly entries: SnakeSurfaceEntry[] = [];
  private readonly topLatch = new Map<string, string>();

  public register(id: string, animal: ProceduralAnimal): void {
    this.unregister(id);
    this.entries.push({ id, animal, minX: 0, maxX: 0, minZ: 0, maxZ: 0, moving: false, visible: false });
  }

  public unregister(id: string): void {
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx >= 0) this.entries.splice(idx, 1);
  }

  public syncBounds(): void {
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      const m = (e.animal as unknown as { motion?: SnakeMotionData }).motion;
      e.visible = e.animal.object.visible && Boolean(m && m.px);
      if (!e.visible || !m) continue;
      let minX = Infinity; let maxX = -Infinity;
      let minZ = Infinity; let maxZ = -Infinity;
      for (let k = 0; k <= m.N; k += 4) {
        const x = m.px[k]; const z = m.pz[k];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      const pad = 0.88;
      e.minX = minX - pad; e.maxX = maxX + pad;
      e.minZ = minZ - pad; e.maxZ = maxZ + pad;
      e.moving = m.speed > 0.08;
    }

    for (const [key] of this.topLatch) {
      const sep = key.indexOf('|');
      const aId = key.slice(0, sep);
      const bId = key.slice(sep + 1);
      const ea = this.entries.find((e) => e.id === aId);
      const eb = this.entries.find((e) => e.id === bId);
      if (!ea || !eb || !ea.visible || !eb.visible) {
        this.topLatch.delete(key);
        continue;
      }
      if (ea.maxX + 0.9 < eb.minX || eb.maxX + 0.9 < ea.minX || ea.maxZ + 0.9 < eb.minZ || eb.maxZ + 0.9 < ea.minZ) {
        this.topLatch.delete(key);
      }
    }
  }

  private isSelfOver(selfId: string, selfMoving: boolean, other: SnakeSurfaceEntry): boolean {
    const key = selfId < other.id ? `${selfId}|${other.id}` : `${other.id}|${selfId}`;
    let topId = this.topLatch.get(key);
    if (!topId) {
      topId = selfMoving !== other.moving
        ? (selfMoving ? selfId : other.id)
        : (selfId > other.id ? selfId : other.id);
      this.topLatch.set(key, topId);
    }
    return topId === selfId;
  }

  public createGroundFn(selfId: string, baseGround: (x: number, z: number) => number): (x: number, z: number) => number {
    return (x: number, z: number): number => {
      const baseY = baseGround(x, z);
      let h = baseY;
      const self = this.entries.find((e) => e.id === selfId);
      const selfMoving = self ? self.moving : true;
      for (let i = 0; i < this.entries.length; i++) {
        const other = this.entries[i];
        if (other.id === selfId || !other.visible) continue;
        if (x < other.minX || x > other.maxX || z < other.minZ || z > other.maxZ) continue;
        if (!this.isSelfOver(selfId, selfMoving, other)) continue;
        const m = (other.animal as unknown as { motion?: SnakeMotionData }).motion;
        if (!m) continue;
        for (let k = 0; k <= m.N; k += 3) {
          const dx = x - m.px[k];
          const dz = z - m.pz[k];
          const rampR = Math.max(0.5, m.hw[k] * 3.1);
          const dSq = dx * dx + dz * dz;
          if (dSq >= rampR * rampR) continue;
          const u = 1 - dSq / (rampR * rampR);
          const arch = u * Math.sqrt(u);
          const crest = Math.min(baseY + 0.78, m.py[k] + m.r[k] * 1.38 + 0.04);
          const liftY = baseY + Math.max(0, crest - baseY) * arch;
          if (liftY > h) h = liftY;
        }
      }
      return h;
    };
  }

  public clear(): void {
    this.entries.length = 0;
    this.topLatch.clear();
  }
}