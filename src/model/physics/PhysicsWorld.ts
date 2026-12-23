import RAPIER from '@dimforge/rapier3d-compat';
import { WORLD_CONFIG } from '../world/WorldConfig.ts';
import { sampleTerrainHeight } from '../world/TerrainSampler.ts';
import type { ChunkModelData } from '../world/ChunkDataBuilder.ts';
import { MILITARY_COLLIDER_BOXES } from '../world/data/MilitaryBaseLayout.ts';
import { AMUSEMENT_COLLIDER_BOXES } from '../world/data/AmusementParkLayout.ts';
import { STABLE_COLLIDER_BOXES } from '../world/data/StableLayout.ts';
import { WARDROBE_SITE, WARDROBE_WALLS } from '../world/data/WardrobeConfig.ts';
import { ZOO_COLLIDER_BOXES, ZOO_ENCLOSURES } from '../world/data/ZooLayout.ts';
import { getAlpineBoulders, getAlpineMarshLogs, getOasisBoulders } from '../world/data/WildRocksLayout.ts';
import { WATERWAY_BRIDGE_COLLIDERS } from '../world/WaterwayLayout.ts';

export class PhysicsWorld {
  public readonly world: RAPIER.World;
  private readonly chunkColliders = new Map<string, RAPIER.Collider[]>();
  private readonly earthStaticColliders: RAPIER.Collider[] = [];

  public setGravity(gravityY: number): void {
    this.world.gravity.y = gravityY;
  }

  public setEarthStructuresEnabled(enabled: boolean): void {
    for (let i = 0; i < this.earthStaticColliders.length; i++) {
      this.earthStaticColliders[i].setEnabled(enabled);
    }
  }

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

  private addEarthCol(col: RAPIER.Collider): void {
    this.earthStaticColliders.push(col);
  }

  private buildStaticStructures(): void {
    for (const w of WARDROBE_WALLS) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(w.x, WARDROBE_SITE.y + w.height * 0.5, w.z));
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cuboid(w.width * 0.5, w.height * 0.5, w.depth * 0.5).setFriction(0.6), body));
    }
    for (const wb of WATERWAY_BRIDGE_COLLIDERS) {
      const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(wb.x, wb.y, wb.z)
        .setRotation({ x: 0, y: 0, z: Math.sin(wb.rz * 0.5), w: Math.cos(wb.rz * 0.5) });
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cuboid(wb.w * 0.5, wb.h * 0.5, wb.d * 0.5).setFriction(0.95), this.world.createRigidBody(desc)));
    }
    for (const m of MILITARY_COLLIDER_BOXES) {
      const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(m.x, m.y, m.z);
      if (m.rx) desc.setRotation({ x: Math.sin(m.rx * 0.5), y: 0, z: 0, w: Math.cos(m.rx * 0.5) });
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cuboid(m.w * 0.5, m.h * 0.5, m.d * 0.5).setFriction(0.85), this.world.createRigidBody(desc)));
    }
    for (const zc of ZOO_COLLIDER_BOXES) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(zc.x, zc.y, zc.z));
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cuboid(zc.w * 0.5, zc.h * 0.5, zc.d * 0.5).setFriction(0.6), body));
    }
    for (const sc of STABLE_COLLIDER_BOXES) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(sc.x, sc.y, sc.z));
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cuboid(sc.w * 0.5, sc.h * 0.5, sc.d * 0.5).setFriction(0.6), body));
    }
    for (const pc of AMUSEMENT_COLLIDER_BOXES) {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pc.x, pc.y, pc.z));
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cuboid(pc.w * 0.5, pc.h * 0.5, pc.d * 0.5).setFriction(0.6), body));
    }
    for (const enc of ZOO_ENCLOSURES) {
      for (const t of enc.trees) {
        this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cylinder(1.4, 0.4).setTranslation(t.x, 1.42, t.z).setFriction(0.5)));
      }
      for (const b of enc.boulders) {
        this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cylinder(b.scale * 0.55, b.scale * 1.24).setTranslation(b.x, b.scale * 0.55, b.z).setFriction(0.7)));
        this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cylinder(b.scale * 0.4, b.scale * 0.7).setTranslation(b.x + b.scale * 0.52, b.scale * 0.4, b.z - b.scale * 0.32).setFriction(0.7)));
      }
      if (enc.id !== 'zoo_aquarium') {
        for (const bx of enc.solidBoxes) {
          this.addEarthCol(this.world.createCollider(
            RAPIER.ColliderDesc.cuboid((bx.maxX - bx.minX) * 0.5, 0.4, (bx.maxZ - bx.minZ) * 0.5)
              .setTranslation((bx.minX + bx.maxX) * 0.5, 0.4, (bx.minZ + bx.maxZ) * 0.5)
              .setFriction(0.6)
          ));
        }
      }
    }
    for (const b of [...getOasisBoulders(), ...getAlpineBoulders()]) {
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cylinder(b.scale * 0.42, b.mainR * 0.94).setTranslation(b.x, b.y + b.scale * 0.38, b.z).setFriction(0.75)));
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cylinder(b.scale * 0.28, b.shoulderR * 0.92).setTranslation(b.shoulderX, b.y + b.scale * 0.22, b.shoulderZ).setFriction(0.75)));
    }
    for (const l of getAlpineMarshLogs()) {
      const hy = Math.sin(l.yaw * 0.5);
      const hw = Math.cos(l.yaw * 0.5);
      const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(l.x, l.y, l.z).setRotation({ x: 0, y: hy, z: 0, w: hw });
      this.addEarthCol(this.world.createCollider(RAPIER.ColliderDesc.cuboid(l.length * 0.5, l.radius, l.radius).setFriction(0.7), this.world.createRigidBody(desc)));
    }
  }
}