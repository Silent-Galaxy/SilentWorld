import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { createAnimal } from 'procedural-animals';
import type { TreeProp } from '../../model/world/ChunkDataBuilder.ts';
import type { SavedAnimalSpawn } from '../../model/world/CustomSpawnStore.ts';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import { sampleTerrain } from '../../model/world/TerrainSampler.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { resolvePredatorStrike, tickAnimalBehavior } from './WildlifeBehaviors.ts';
import { LAKE_CENTER, PerchRegistry, sampleWater } from './WildlifePerches.ts';
import { SnakeSurfaceRegistry } from './SnakeSurfaceHelper.ts';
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
  private readonly keepCustomIds = new Set<string>();
  private readonly snakeSurface = new SnakeSurfaceRegistry();
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.4);
  private readonly isMobile = isMobileDevice();
  private warmupMode = false;
  private releaseAccum = 0;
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

  public setWarmupMode(active: boolean): void {
    this.warmupMode = active;
  }

  public prewarmNearby(px: number, pz: number, count = 5, timeoutMs = 4500): Promise<void> {
    if (this.pendingQueue.length === 0) return Promise.resolve();
    this.pendingQueue.sort((a, b) => ((a.homeX - px) ** 2 + (a.homeZ - pz) ** 2) - ((b.homeX - px) ** 2 + (b.homeZ - pz) ** 2));
    const batch: ManagedAnimal[] = [];
    for (let i = 0; i < this.pendingQueue.length && batch.length < count; i++) {
      const e = this.pendingQueue[i];
      if (Math.hypot(e.homeX - px, e.homeZ - pz) <= 165) {
        batch.push(this.pendingQueue.splice(i, 1)[0]);
        i--;
      }
    }
    if (batch.length === 0) return Promise.resolve();
    return Promise.race([
      Promise.all(batch.map((e) => this.spawnEntry(e))).then(() => undefined),
      new Promise<void>((r) => setTimeout(r, timeoutMs))
    ]);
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
      const spawnRange = this.isMobile ? (e.role === 'bird' ? 115 : 88) : (e.role === 'bird' ? 155 : 130);
      const d = Math.hypot(e.homeX - snap.x, e.homeZ - snap.z);
      if (d <= spawnRange && d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return;
    void this.spawnEntry(this.pendingQueue.splice(bestIdx, 1)[0]);
  }

  private spawnEntry(entry: ManagedAnimal): Promise<void> {
    this.activeLoads++;

    const isFlyer = entry.role === 'bird' && entry.kind !== 'chicken';
    const baseGroundFn = (x: number, z: number): number => sampleTerrain(x, z).height;
    const groundFn = entry.role === 'reptile'
      ? this.snakeSurface.createGroundFn(entry.id, baseGroundFn)
      : baseGroundFn;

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
      startPos = new THREE.Vector3(entry.homeX, -1.65, entry.homeZ);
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
    return createAnimal(entry.kind, {
      seed: entry.seed,
      quality: this.isMobile ? 'crowd' : 'low',
      variant: entry.variant,
      age: entry.age,
      position: startPos,
      heading: (entry.seed % 6) * 0.9,
      ground: groundFn,
      water: sampleWater,
      perches: perchVecs,
      ...(entry.sizeOverride || entry.shapeOverride ? { overrides: { ...(entry.sizeOverride ? { size: entry.sizeOverride } : {}), ...(entry.shapeOverride ? { shape: entry.shapeOverride } : {}) } } : {})
    })
      .then((animal) => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);
        if (this.disposed) {
          animal.dispose();
          return;
        }
        entry.animal = animal;
        if (entry.role === 'reptile') this.snakeSurface.register(entry.id, animal);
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
        entry.meshes.length = 0;
        animal.object.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.frustumCulled = false;
            o.castShadow = !small;
            entry.meshes.push(o);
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

  private releaseFarEntries(px: number, pz: number): void {
    for (let i = 0; i < this.entries.length; i++) {
      const c = this.entries[i];
      if (!c.animal) continue;
      const p = c.animal.position;
      const releaseR = this.isMobile ? 105 : 165; if ((p.x - px) ** 2 + (p.z - pz) ** 2 <= releaseR * releaseR) continue;
      if (c.role === 'reptile') this.snakeSurface.unregister(c.id);
      this.group.remove(c.animal.object);
      c.animal.dispose();
      c.animal = null;
      c.meshes.length = 0;
      c.perchNode = null;
      c.pendingPerch = null;
      if (!this.pendingQueue.includes(c)) this.pendingQueue.push(c);
    }
  }

  public update(snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum, budget = 1.0): void {
    this.snakeSurface.syncBounds();
    this.pumpSpawnQueue(snap);
    if (!this.warmupMode) {
      this.releaseAccum += dt;
      if (this.releaseAccum >= 2.5) {
        this.releaseAccum = 0;
        this.releaseFarEntries(snap.x, snap.z);
      }
    }

    const rangeMul = this.warmupMode ? 1 : (0.52 + 0.48 * budget);
    for (const c of this.entries) {
      if (!c.animal) continue;
      const isSmall = c.role === 'swimmer' || c.role === 'amphibian' || c.role === 'reptile' || c.kind === 'rabbit' || c.kind === 'chicken' || c.kind === 'cat';
      const baseMax = c.role === 'bird' ? (this.isMobile ? 62 : 120) : isSmall ? (this.isMobile ? 22 : 50) : (this.isMobile ? 36 : 78);
      const maxRange = baseMax * rangeMul;
      const p = c.animal.position;
      const dSq = (p.x - snap.x) ** 2 + (p.z - snap.z) ** 2;
      if (!this.warmupMode && dSq > maxRange * maxRange) {
        c.animal.object.visible = false;
        continue;
      }

      const inView = this.warmupMode || !frustum || dSq <= 16 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(p.x, p.y + 0.9, p.z), c.role === 'bird' ? 2.4 : 2.0));
      c.animal.object.visible = inView;

      if (inView) {
        const wantCov = this.warmupMode || dSq <= (this.isMobile ? 36 : 196) * budget;
        if (c.coveringsOn !== wantCov) {
          c.coveringsOn = wantCov;
          c.animal.setCoverings(wantCov);
        }
        const wantLod: 0 | 1 | 2 = this.warmupMode || dSq <= (this.isMobile ? 64 : 144) ? 0 : dSq <= (this.isMobile ? 256 : 625) ? 1 : 2;
        if (c.lod !== wantLod) {
          c.lod = wantLod;
          c.animal.setLod(wantLod);
        }
      }

      const allowShadow = !this.isMobile && budget >= 0.55 && inView && !isSmall && dSq <= 225;
      if (c.shadowOn !== allowShadow) {
        c.shadowOn = allowShadow;
        for (const m of c.meshes) m.castShadow = allowShadow;
      }

      c.accumDt += dt;
      const interval = !inView ? (c.role === 'bird' ? 0.22 : 0.36) : this.isMobile ? (dSq <= 100 ? 0.032 : dSq <= 400 ? 0.075 : 0.14) : (dSq <= 324 ? 0 : dSq <= 1600 ? 0.048 : 0.095);
      if (c.accumDt < interval) continue;
      const stepDt = Math.min(0.1, c.accumDt);
      c.accumDt = 0;

      tickAnimalBehavior(c, this.wildGroup, this.perches, snap, stepDt, this.scheduleRespawn);
    }
    this.syncCustomAnimals(snap.customAnimals, snap, dt, frustum);
  }

  public updateCustomOnly(snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum): void {
    for (let i = 0; i < this.entries.length; i++) {
      const a = this.entries[i].animal;
      if (a) a.object.visible = false;
    }
    this.syncCustomAnimals(snap.customAnimals, snap, dt, frustum);
  }

  private syncCustomAnimals(customs: readonly SavedAnimalSpawn[], snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum): void {
    this.keepCustomIds.clear();
    for (let i = 0; i < customs.length; i++) this.keepCustomIds.add(customs[i].id);
    for (const [id, entry] of this.customEntries) {
      if (!this.keepCustomIds.has(id)) {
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
        const role = sp.kind === 'eagle' || sp.kind === 'crow' || sp.kind === 'chicken' ? 'bird' : sp.kind === 'frog' ? 'amphibian' : 'domestic';
        entry = createManagedEntry({ id: sp.id, zone: 'stable', role, kind: sp.kind, variant: 'default', seed: sp.id.length * 31, x: sp.x, z: sp.z, radius: 5.5 });
        this.customEntries.set(sp.id, entry);
        const useBlank = snap.blankPlanet;
        const groundFn = (x: number, z: number): number => useBlank ? sampleTerrain(x, z).height : sampleWorldGroundHeight(x, z);
        void createAnimal(sp.kind, {
          seed: entry.seed,
          quality: this.isMobile ? 'crowd' : 'low',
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
          entry!.meshes.length = 0;
          animal.object.traverse((o) => {
            if (o instanceof THREE.Mesh) { o.frustumCulled = false; entry!.meshes.push(o); }
          });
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
      entry.target.y = snap.blankPlanet ? sampleTerrain(p.x, p.z).height : sampleWorldGroundHeight(p.x, p.z, p.y);
      tickCustomRoamAnimal(entry, dt, snap.blankPlanet);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.snakeSurface.clear();
    this.pendingQueue.length = 0;
    for (const c of this.entries) { c.animal?.dispose(); c.animal = null; }
    for (const c of this.customEntries.values()) { c.animal?.dispose(); c.animal = null; }
    this.customEntries.clear();
    this.entries.length = 0;
    this.wildGroup.length = 0;
  }
}