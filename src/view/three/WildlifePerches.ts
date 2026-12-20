import * as THREE from 'three';
import type { TreeProp } from '../../model/world/ChunkDataBuilder.ts';
import { sampleTerrain } from '../../model/world/TerrainSampler.ts';

export const LAKE_CENTER = { x: -340, z: -110, waterY: -0.35, waterRadius: 48.0 } as const;

export function sampleWater(x: number, z: number): number | null {
  return Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z) <= LAKE_CENTER.waterRadius
    ? LAKE_CENTER.waterY
    : null;
}

export function findLakeShorePoint(angle: number, targetHeight = -0.24): THREE.Vector3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let r = 42;
  while (r < 62) {
    const x = LAKE_CENTER.x + cos * r;
    const z = LAKE_CENTER.z + sin * r;
    const h = sampleTerrain(x, z).height;
    if (h >= targetHeight) return new THREE.Vector3(x, h, z);
    r += 0.6;
  }
  const fx = LAKE_CENTER.x + cos * 48;
  const fz = LAKE_CENTER.z + sin * 48;
  return new THREE.Vector3(fx, sampleTerrain(fx, fz).height, fz);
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