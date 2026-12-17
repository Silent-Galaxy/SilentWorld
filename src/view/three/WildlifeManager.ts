import * as THREE from 'three';
import { createAnimal } from 'procedural-animals';
import type { TreeProp } from '../../model/world/ChunkDataBuilder.ts';
import type { SavedAnimalSpawn } from '../../model/world/CustomSpawnStore.ts';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import { sampleTerrain } from '../../model/world/TerrainSampler.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { resolvePredatorStrike, tickAnimalBehavior } from './WildlifeBehaviors.ts';
import { LAKE_CENTER, PerchRegistry, sampleWater } from './WildlifePerches.ts';
import { ANIMAL_ROSTER } from './WildlifeRoster.ts';
import { createManagedEntry, playSafe, tickCustomRoamAnimal, type ManagedAnimal } from './WildlifeTypes.ts';

export class WildlifeManager {
  public readonly group = new THREE.Group();
  private readonly perches = new PerchRegistry();
  private readonly entries: ManagedAnimal[] = [];
  private readonly wildGroup: ManagedAnimal[] = [];
  private readonly pendingQueue: ManagedAnimal[] = [];
  private readonly customEntries = new Map<string, ManagedAnimal>();
  private readonly customLoading = new Set<string>();
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.4);
  private activeLoads = 0;
  private disposed = false;

  constructor(private readonly onAttachCsm?: (obj: THREE.Object3D) => void) {
    this.group.name = 'wildlife_layer';
    for (const bp of ANIMAL_ROSTER) {
      const entry = createManagedEntry(bp);
      this.entries.push(entry);
      if (bp.zone === 'wild') this.wildGroup.push(entry);
      this.pendingQueue.push(entry);
    }
  }

  public addChunkTrees(chunkKey: string, trees: readonly TreeProp[]): void {
    this.perches.addChunkTrees(chunkKey, trees);
  }

  public removeChunkTrees(chunkKey: string): void {
    this.perches.removeChunkTrees(chunkKey);
  }

  private scheduleRespawn = (dead: ManagedAnimal): void => {
    if (this.disposed) return;
    if (dead.animal) {
      this.group.remove(dead.animal.object);
      dead.animal.dispose();
      dead.animal = null;
    }
    dead.generation++;
    dead.seed += 137;
    dead.age = dead.generation % 2 === 0 ? 'juvenile' : 'adult';
    dead.hp = dead.maxHp;
    dead.hunger = 22;
    dead.thirst = 20;
    dead.energy = 95;
    dead.lifeState = 'alive';
    dead.behaviorState = 'idle';
    dead.deathTimer = 0;
    dead.carcassFood = 0;
    dead.targetEntity = null;
    if (!this.pendingQueue.includes(dead)) this.pendingQueue.push(dead);
  };

  private pumpSpawnQueue(snap: WorldSnapshot): void {
    if (this.pendingQueue.length === 0 || this.activeLoads >= 1) return;
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.pendingQueue.length; i++) {
      const e = this.pendingQueue[i];
      const spawnRange = e.role === 'bird' ? 280 : 215;
      const d = Math.hypot(e.homeX - snap.x, e.homeZ - snap.z);
      if (d <= spawnRange && d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return;
    const [entry] = this.pendingQueue.splice(bestIdx, 1);
    this.activeLoads++;

    const isFlyer = entry.role === 'bird' && entry.kind !== 'chicken';
    const groundFn = (x: number, z: number): number => sampleTerrain(x, z).height;

    let startPos: THREE.Vector3;
    if (isFlyer) {
      const prefZone = entry.zone === 'sky' && entry.homeX < -100 ? 'wild' : 'plaza';
      const perch = this.perches.pickInitialPerch(prefZone, entry.tallPerch, entry.id, entry.seed);
      if (perch) {
        entry.perchNode = perch;
        entry.behaviorState = 'bird_perched';
        startPos = perch.pos.clone();
      } else {
        startPos = new THREE.Vector3(entry.homeX, groundFn(entry.homeX, entry.homeZ) + 5.2, entry.homeZ);
      }
    } else if (entry.role === 'swimmer') {
      startPos = new THREE.Vector3(entry.homeX, -0.95, entry.homeZ);
    } else if (entry.generation > 1) {
      const ang = entry.seed * 0.7;
      const rad = LAKE_CENTER.waterRadius + 18 + (entry.seed % 16);
      const rx = LAKE_CENTER.x + Math.cos(ang) * rad;
      const rz = LAKE_CENTER.z + Math.sin(ang) * rad;
      startPos = new THREE.Vector3(rx, groundFn(rx, rz), rz);
    } else {
      startPos = new THREE.Vector3(entry.homeX, groundFn(entry.homeX, entry.homeZ), entry.homeZ);
    }

    const perchVecs = isFlyer ? this.perches.getAllVectors() : undefined;
    void createAnimal(entry.kind, {
      seed: entry.seed,
      quality: 'low',
      variant: entry.variant,
      age: entry.age,
      position: startPos,
      heading: (entry.seed % 6) * 0.9,
      ground: groundFn,
      water: sampleWater,
      perches: perchVecs
    })
      .then((animal) => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);
        if (this.disposed) {
          animal.dispose();
          return;
        }
        entry.animal = animal;
        animal.on('arrive', () => { entry.arrived = true; });
        animal.on('land', () => { entry.landed = true; });
        animal.on('attackHit', () => {
          if (entry.attackDamagePending) {
            entry.attackDamagePending = false;
            resolvePredatorStrike(entry, this.wildGroup);
          }
        });
        animal.on('death', () => {
          entry.lifeState = 'dead';
          entry.behaviorState = 'dead';
        });
        if (isFlyer && entry.perchNode) playSafe(animal, 'perch');
        const small = entry.role === 'swimmer' || entry.role === 'amphibian' || entry.role === 'reptile' || entry.kind === 'rabbit' || entry.kind === 'chicken' || entry.kind === 'cat';
        animal.object.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.frustumCulled = false;
            o.castShadow = !small;
          }
        });
        animal.update(0.016);
        entry.shadowOn = !small;
        this.group.add(animal.object);
        this.onAttachCsm?.(animal.object);
      })
      .catch(() => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);
      });
  }

  public update(snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum): void {
    this.pumpSpawnQueue(snap);

    for (const c of this.entries) {
      if (!c.animal) continue;
      const isSmall = c.role === 'swimmer' || c.role === 'amphibian' || c.role === 'reptile' || c.kind === 'rabbit' || c.kind === 'chicken' || c.kind === 'cat';
      const maxRange = c.role === 'bird' ? 120 : isSmall ? 50 : 78;
      const p = c.animal.position;
      const distPlayer = Math.hypot(p.x - snap.x, p.z - snap.z);
      if (distPlayer > maxRange) {
        c.animal.object.visible = false;
        continue;
      }

      const inView = !frustum || distPlayer <= 16 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(p.x, p.y + 0.9, p.z), c.role === 'bird' ? 2.4 : 2.0));
      c.animal.object.visible = inView;

      const allowShadow = inView && !isSmall && distPlayer <= 15;
      if (c.shadowOn !== allowShadow) {
        c.shadowOn = allowShadow;
        c.animal.object.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = allowShadow; });
      }

      c.accumDt += dt;
      const interval = !inView ? (c.role === 'bird' ? 0.1 : 0.25) : distPlayer <= 20 ? 0 : distPlayer <= 44 ? 0.042 : 0.083;
      if (c.accumDt < interval) continue;
      const stepDt = Math.min(0.1, c.accumDt);
      c.accumDt = 0;

      tickAnimalBehavior(c, this.wildGroup, this.perches, snap, stepDt, this.scheduleRespawn);
    }
    this.syncCustomAnimals(snap.customAnimals, snap, dt, frustum);
  }

  private syncCustomAnimals(customs: readonly SavedAnimalSpawn[], snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum): void {
    const keepIds = new Set(customs.map((c) => c.id));
    for (const [id, entry] of this.customEntries) {
      if (!keepIds.has(id)) {
        if (entry.animal) {
          this.group.remove(entry.animal.object);
          entry.animal.dispose();
        }
        this.customEntries.delete(id);
      }
    }

    for (const sp of customs) {
      let entry = this.customEntries.get(sp.id);
      if (!entry && !this.customLoading.has(sp.id)) {
        this.customLoading.add(sp.id);
        const role = sp.kind === 'eagle' || sp.kind === 'crow' || sp.kind === 'chicken' ? 'bird' : 'domestic';
        entry = createManagedEntry({ id: sp.id, zone: 'stable', role, kind: sp.kind, variant: 'default', seed: sp.id.length * 31, x: sp.x, z: sp.z, radius: 5.5 });
        this.customEntries.set(sp.id, entry);
        const groundFn = (x: number, z: number): number => sampleWorldGroundHeight(x, z);
        void createAnimal(sp.kind, {
          seed: entry.seed,
          quality: 'low',
          position: new THREE.Vector3(sp.x, groundFn(sp.x, sp.z), sp.z),
          heading: sp.yaw,
          ground: groundFn,
          water: sampleWater
        }).then((animal) => {
          this.customLoading.delete(sp.id);
          if (this.disposed || !this.customEntries.has(sp.id)) {
            animal.dispose();
            return;
          }
          entry!.animal = animal;
          this.group.add(animal.object);
          this.onAttachCsm?.(animal.object);
        }).catch(() => this.customLoading.delete(sp.id));
      }
      if (!entry?.animal) continue;
      const p = entry.animal.position;
      const d = Math.hypot(p.x - snap.x, p.z - snap.z);
      const inView = d <= 75 && (!frustum || d <= 16 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(p.x, p.y + 0.9, p.z), 2.0)));
      entry.animal.object.visible = inView;
      if (!inView) continue;
      entry.target.y = sampleWorldGroundHeight(p.x, p.z, p.y);
      tickCustomRoamAnimal(entry, dt);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.pendingQueue.length = 0;
    for (const c of this.entries) { c.animal?.dispose(); c.animal = null; }
    for (const c of this.customEntries.values()) { c.animal?.dispose(); c.animal = null; }
    this.customEntries.clear();
    this.entries.length = 0;
    this.wildGroup.length = 0;
  }
}