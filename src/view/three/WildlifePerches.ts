import * as THREE from 'three';
import type { TreeProp } from '../../model/world/ChunkDataBuilder.ts';
import { ALPINE_MARSH } from '../../model/world/AlpineBaseField.ts';
import { getOasisBoulders } from '../../model/world/data/WildRocksLayout.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { sampleWaterAt } from '../../model/world/WaterZones.ts';

export const LAKE_CENTER = { x: -340, z: -110, waterY: -0.35, waterRadius: 50.0 } as const;

export function sampleWater(x: number, z: number): number | null {
  const w = sampleWaterAt(x, z);
  return w.kind !== 'none' ? w.surfaceY : null;
}

function isBlockedByOasisRock(x: number, z: number, pad = 0.8): boolean {
  const boulders = getOasisBoulders();
  for (let i = 0; i < boulders.length; i++) {
    const b = boulders[i];
    if (b.submerged) continue;
    const r = b.mainR + pad;
    if ((x - b.x) ** 2 + (z - b.z) ** 2 < r * r) return true;
  }
  return false;
}

export function findLakeShorePoint(angle: number, targetHeight = -0.02, out?: THREE.Vector3): THREE.Vector3 {
  const dst = out ?? new THREE.Vector3();
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let r = 46;
  while (r < 62) {
    const x = LAKE_CENTER.x + cos * r;
    const z = LAKE_CENTER.z + sin * r;
    const h = sampleTerrainHeight(x, z);
    if (h >= targetHeight && sampleWaterAt(x, z, h).depth <= 0.04 && !isBlockedByOasisRock(x, z, 0.9)) {
      return dst.set(x, h, z);
    }
    r += 0.6;
  }
  const fx = LAKE_CENTER.x + cos * 53;
  const fz = LAKE_CENTER.z + sin * 53;
  return dst.set(fx, sampleTerrainHeight(fx, fz), fz);
}

export function computeWaterEscapeTarget(ax: number, az: number, out: THREE.Vector3): void {
  const dLakeSq = (ax - LAKE_CENTER.x) ** 2 + (az - LAKE_CENTER.z) ** 2;
  const dMarshSq = (ax - ALPINE_MARSH.x) ** 2 + (az - ALPINE_MARSH.z) ** 2;
  const cx = dMarshSq < dLakeSq ? ALPINE_MARSH.x : LAKE_CENTER.x;
  const cz = dMarshSq < dLakeSq ? ALPINE_MARSH.z : LAKE_CENTER.z;
  const dx = ax - cx;
  const dz = az - cz;
  const dist = Math.hypot(dx, dz);
  const ux = dist > 0.05 ? dx / dist : 1;
  const uz = dist > 0.05 ? dz / dist : 0;
  for (let step = 4; step <= 44; step += 2) {
    const ex = ax + ux * step;
    const ez = az + uz * step;
    const h = sampleTerrainHeight(ex, ez);
    if (sampleWaterAt(ex, ez, h).depth <= 0.02 && !isBlockedByOasisRock(ex, ez, 0.7)) {
      out.set(ex + ux * 2.5, sampleTerrainHeight(ex + ux * 2.5, ez + uz * 2.5), ez + uz * 2.5);
      return;
    }
  }
  const fx = cx + ux * 56;
  const fz = cz + uz * 56;
  out.set(fx, sampleTerrainHeight(fx, fz), fz);
}

export function steerPointOutsideWater(fromX: number, fromZ: number, tx: number, tz: number, out: THREE.Vector3, margin = 3.2): void {
  let gx = tx;
  let gz = tz;
  const wEnd = sampleWaterAt(gx, gz);
  const dLakeEnd = Math.hypot(gx - LAKE_CENTER.x, gz - LAKE_CENTER.z);
  if (wEnd.depth > 0.04 || dLakeEnd < LAKE_CENTER.waterRadius + margin) {
    const ang = Math.atan2(gz - LAKE_CENTER.z, gx - LAKE_CENTER.x);
    const safeR = LAKE_CENTER.waterRadius + margin + 2.5;
    gx = LAKE_CENTER.x + Math.cos(ang) * safeR;
    gz = LAKE_CENTER.z + Math.sin(ang) * safeR;
  }
  let crossesWater = false;
  for (const t of [0.3, 0.55, 0.8]) {
    const sx = fromX + (gx - fromX) * t;
    const sz = fromZ + (gz - fromZ) * t;
    if (sampleWaterAt(sx, sz).depth > 0.04 || Math.hypot(sx - LAKE_CENTER.x, sz - LAKE_CENTER.z) < LAKE_CENTER.waterRadius + 1.4) {
      crossesWater = true;
      break;
    }
  }
  if (crossesWater) {
    const aFrom = Math.atan2(fromZ - LAKE_CENTER.z, fromX - LAKE_CENTER.x);
    const aTo = Math.atan2(gz - LAKE_CENTER.z, gx - LAKE_CENTER.x);
    const diff = Math.atan2(Math.sin(aTo - aFrom), Math.cos(aTo - aFrom));
    const stepAng = aFrom + Math.sign(diff || 1) * Math.min(Math.abs(diff), 0.52);
    const orbitR = Math.max(LAKE_CENTER.waterRadius + margin + 2.0, Math.min(72, Math.hypot(fromX - LAKE_CENTER.x, fromZ - LAKE_CENTER.z)));
    gx = LAKE_CENTER.x + Math.cos(stepAng) * orbitR;
    gz = LAKE_CENTER.z + Math.sin(stepAng) * orbitR;
  }
  out.set(gx, sampleTerrainHeight(gx, gz), gz);
}

export interface PerchNode {
  readonly id: string;
  readonly chunkKey: string;
  readonly pos: THREE.Vector3;
  readonly zone: 'plaza' | 'city' | 'stable' | 'wild';
  readonly tall: boolean;
  occupiedBy: string | null;
}

export class PerchRegistry {
  private readonly nodes: PerchNode[] = [];

  constructor() {
    this.seedStaticPerches();
  }

  private seedStaticPerches(): void {
    const statics: readonly { id: string; x: number; y: number; z: number; zone: PerchNode['zone']; tall: boolean }[] = [
      { id: 'stable_roof_n', x: 54.0, y: 3.9, z: 18.2, zone: 'stable', tall: false },
      { id: 'stable_roof_s', x: 54.0, y: 3.9, z: 33.1, zone: 'stable', tall: false },
      { id: 'stable_post_nw', x: 34.86, y: 1.32, z: 18.2, zone: 'stable', tall: false },
      { id: 'stable_post_sw', x: 34.86, y: 1.32, z: 33.2, zone: 'stable', tall: false },
      { id: 'oasis_rock_e', x: -291.5, y: 0.72, z: -108.0, zone: 'wild', tall: false },
      { id: 'oasis_rock_nw', x: -374.0, y: 0.78, z: -145.0, zone: 'wild', tall: false },
      { id: 'zoo_arch_north', x: -41.0, y: 5.45, z: 38.2, zone: 'city', tall: true },
      { id: 'zoo_aviary_roof', x: -98.0, y: 6.35, z: 49.0, zone: 'city', tall: true }
    ];
    for (const s of statics) {
      this.nodes.push({
        id: s.id,
        chunkKey: '__static__',
        pos: new THREE.Vector3(s.x, s.y, s.z),
        zone: s.zone,
        tall: s.tall,
        occupiedBy: null
      });
    }
  }

  public addChunkTrees(chunkKey: string, trees: readonly TreeProp[]): void {
    this.removeChunkTrees(chunkKey);
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const dPlaza = Math.hypot(t.x, t.z);
      const dLake = Math.hypot(t.x - LAKE_CENTER.x, t.z - LAKE_CENTER.z);
      if (dPlaza > 280 && dLake > 160) continue;

      const hOff = t.species === 'broadleaf' ? 4.35 : t.species === 'pine' ? 6.75 : 6.95;
      const rOff = t.species === 'broadleaf' ? 0.52 : t.species === 'pine' ? 0.3 : 0.08;
      const px = t.x + Math.cos(t.rotY) * rOff * t.scale;
      const py = t.y + hOff * t.scale;
      const pz = t.z + Math.sin(t.rotY) * rOff * t.scale;
      const zone: PerchNode['zone'] = dPlaza <= 96 ? 'plaza' : dLake <= 150 ? 'wild' : 'city';
      this.nodes.push({
        id: `${chunkKey}_t_${i}`,
        chunkKey,
        pos: new THREE.Vector3(px, py, pz),
        zone,
        tall: t.species !== 'broadleaf' || py >= 5.2,
        occupiedBy: null
      });
    }
  }

  public removeChunkTrees(chunkKey: string): void {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      if (this.nodes[i].chunkKey === chunkKey) this.nodes.splice(i, 1);
    }
  }

  public getAllVectors(): THREE.Vector3[] {
    return this.nodes.map((n) => n.pos);
  }

  public releasePerch(node: PerchNode | null, occupantId: string): void {
    if (node && node.occupiedBy === occupantId) node.occupiedBy = null;
  }

  public pickInitialPerch(
    preferZone: PerchNode['zone'],
    tallOnly: boolean,
    occupantId: string,
    seed: number
  ): PerchNode | null {
    const cands = this.nodes.filter(
      (n) => !n.occupiedBy && (!tallOnly || n.tall) && (n.zone === preferZone || (preferZone === 'plaza' && n.zone === 'city'))
    );
    const pool = cands.length > 0 ? cands : this.nodes.filter((n) => !n.occupiedBy);
    if (pool.length === 0) return null;
    const node = pool[Math.abs(seed) % pool.length];
    node.occupiedBy = occupantId;
    return node;
  }

  public pickCrossPlazaTarget(
    fromPos: THREE.Vector3,
    preferZones: readonly PerchNode['zone'][],
    tallOnly: boolean,
    minDist: number,
    maxDist: number,
    occupantId: string,
    seedPhase: number
  ): PerchNode | null {
    const pool = this.nodes.filter((n) => {
      if (n.occupiedBy || (tallOnly && !n.tall) || !preferZones.includes(n.zone)) return false;
      const d = fromPos.distanceTo(n.pos);
      return d >= minDist && d <= maxDist;
    });
    if (pool.length === 0) {
      const fb = this.nodes.filter((n) => !n.occupiedBy && fromPos.distanceTo(n.pos) >= minDist * 0.6);
      if (fb.length === 0) return null;
      const pick = fb[Math.floor(Math.abs(seedPhase) * 13) % fb.length];
      pick.occupiedBy = occupantId;
      return pick;
    }
    const opposite = pool.filter((n) => fromPos.x * n.pos.x + fromPos.z * n.pos.z < -80);
    const list = opposite.length > 0 ? opposite : pool;
    const pick = list[Math.floor(Math.abs(seedPhase) * 17) % list.length];
    pick.occupiedBy = occupantId;
    return pick;
  }
}