import RAPIER from '@dimforge/rapier3d-compat';
import { WORLD_CONFIG } from '../world/WorldConfig.ts';
import { sampleTerrainHeight } from '../world/TerrainSampler.ts';
import type { ChunkModelData } from '../world/ChunkDataBuilder.ts';
import { MILITARY_COLLIDER_BOXES } from '../world/data/MilitaryBaseLayout.ts';
import { WARDROBE_SITE, WARDROBE_WALLS } from '../world/data/WardrobeConfig.ts';
import { ZOO_COLLIDER_BOXES } from '../world/data/ZooLayout.ts';

export class PhysicsWorld {
  public readonly world: RAPIER.World;
  private readonly chunkColliders = new Map<string, RAPIER.Collider[]>();

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.buildStaticStructures();
  }

  public step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  public addTerrainChunk(chunk: ChunkModelData): void {
    if (this.chunkColliders.has(chunk.key)) return;
    const size = WORLD_CONFIG.chunkSize;
    const seg = WORLD_CONFIG.chunkSegments;
    const count = seg + 1;
    const heights = new Float32Array(count * count);

    for (let gx = 0; gx <= seg; gx++) {
      const wx = chunk.minX + (gx / seg) * size;
      for (let gz = 0; gz <= seg; gz++) {
        const wz = chunk.minZ + (gz / seg) * size;
        heights[gx * count + gz] = sampleTerrainHeight(wx, wz);
      }
    }

    const colliders: RAPIER.Collider[] = [];
    const terrainDesc = RAPIER.ColliderDesc.heightfield(
      seg,
      seg,
      heights,
      { x: size, y: 1, z: size },
      RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES
    )
      .setTranslation(chunk.minX + size * 0.5, 0, chunk.minZ + size * 0.5)
      .setFriction(1.0)
      .setRestitution(0.0);
    colliders.push(this.world.createCollider(terrainDesc));

    for (const t of chunk.trees) {
      const trunkRadius = t.species === 'cypress' ? 0.22 : t.species === 'pine' ? 0.28 : 0.34;
      const trunkDesc = RAPIER.ColliderDesc.cylinder(1.3 * t.scale, trunkRadius * t.scale)
        .setTranslation(t.x, t.y + 1.3 * t.scale, t.z)
        .setFriction(0.5);
      colliders.push(this.world.createCollider(trunkDesc));
    }

    for (const l of chunk.lamps) {
      const poleDesc = RAPIER.ColliderDesc.cylinder(2.7, 0.14)
        .setTranslation(l.x, l.y + 2.7, l.z)
        .setFriction(0.5);
      colliders.push(this.world.createCollider(poleDesc));
    }

    this.chunkColliders.set(chunk.key, colliders);
  }

  public removeTerrainChunk(key: string): void {
    const colliders = this.chunkColliders.get(key);
    if (!colliders) return;
    for (const col of colliders) {
      this.world.removeCollider(col, true);
    }
    this.chunkColliders.delete(key);
  }

  private buildStaticStructures(): void {
    for (const w of WARDROBE_WALLS) {
      const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(w.x, WARDROBE_SITE.y + w.height * 0.5, w.z);
      const body = this.world.createRigidBody(bodyDesc);
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(w.width * 0.5, w.height * 0.5, w.depth * 0.5).setFriction(0.6),
        body
      );
    }
    for (const m of MILITARY_COLLIDER_BOXES) {
      const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(m.x, m.y, m.z);
      if (m.rx) desc.setRotation({ x: Math.sin(m.rx * 0.5), y: 0, z: 0, w: Math.cos(m.rx * 0.5) });
      const body = this.world.createRigidBody(desc);
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(m.w * 0.5, m.h * 0.5, m.d * 0.5).setFriction(0.85),
        body
      );
    }
    for (const zc of ZOO_COLLIDER_BOXES) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(zc.x, zc.y, zc.z));
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(zc.w * 0.5, zc.h * 0.5, zc.d * 0.5).setFriction(0.6),
        body
      );
    }
  }
}