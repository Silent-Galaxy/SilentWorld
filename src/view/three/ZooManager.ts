import * as THREE from 'three';
import { createAnimal } from 'procedural-animals';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { ZOO_AVIARY_PERCHES, ZOO_BOUNDS, ZOO_ENCLOSURES, zooGroundHeight, zooWaterHeight } from '../../model/world/data/ZooLayout.ts';
import { playZooAction, tickZooAnimal, type ZooAnimalRuntime } from './ZooBehaviorController.ts';
import { getSpeciesBounds, ZOO_ANIMALS, type ZooAnimalBlueprint } from './ZooRoster.ts';

export class ZooManager {
  public readonly group = new THREE.Group();
  private readonly runtimes: ZooAnimalRuntime[] = [];
  private readonly byEnclosure = new Map<string, ZooAnimalRuntime[]>();
  private readonly pending: ZooAnimalRuntime[] = [];
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
  private readonly aviaryPerchVecs = ZOO_AVIARY_PERCHES.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  private activeLoads = 0;
  private disposed = false;

  constructor(private readonly onAttachCsm?: (obj: THREE.Object3D) => void) {
    this.group.name = 'zoo_animals_layer';
    for (const bp of ZOO_ANIMALS) {
      const enc = ZOO_ENCLOSURES.find((e) => e.id === bp.enclosureId)!;
      const { radius, fencePad } = getSpeciesBounds(bp.kind);
      const rt: ZooAnimalRuntime = {
        bp, enc, radius, fencePad, animal: null, state: 'idle', pendingAction: null, lookTarget: null,
        target: new THREE.Vector3(bp.x, bp.y, bp.z), recent: [bp.initAction], phase: bp.seed * 0.37,
        timer: bp.initDelay, moveTimer: 0, steerTimer: 0, reactCooldown: 0, stuckClock: 0,
        lastCheckX: bp.x, lastCheckZ: bp.z, hunger: 20 + (bp.seed % 30), thirst: 20 + (bp.seed % 35),
        energy: 75 + (bp.seed % 25), arrived: false, shadowOn: false, coveringsOn: true, lod: 0
      };
      this.runtimes.push(rt);
      this.pending.push(rt);
      const list = this.byEnclosure.get(bp.enclosureId) ?? [];
      list.push(rt);
      this.byEnclosure.set(bp.enclosureId, list);
    }
  }

  public prewarmNearest(px: number, pz: number, count: number, timeoutMs = 2400): Promise<void> {
    this.pending.sort((a, b) => ((a.bp.x - px) ** 2 + (a.bp.z - pz) ** 2) - ((b.bp.x - px) ** 2 + (b.bp.z - pz) ** 2));
    const batch = this.pending.splice(0, Math.min(count, this.pending.length));
    if (batch.length === 0) return Promise.resolve();
    return Promise.race([
      Promise.all(batch.map((rt) => this.spawnOne(rt))).then(() => undefined),
      new Promise<void>((res) => setTimeout(res, timeoutMs))
    ]);
  }

  private pumpQueue(px: number, pz: number): void {
    if (this.pending.length === 0 || this.activeLoads >= 2) return;
    if (Math.hypot(px - ZOO_BOUNDS.centerX, pz - ZOO_BOUNDS.centerZ) > 145) return;
    while (this.pending.length > 0 && this.activeLoads < 2) {
      let bestIdx = 0; let bestDist = Infinity;
      for (let i = 0; i < this.pending.length; i++) {
        const b = this.pending[i].bp;
        const d = (b.x - px) ** 2 + (b.z - pz) ** 2;
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      if (bestDist > 85 * 85) break;
      void this.spawnOne(this.pending.splice(bestIdx, 1)[0]);
    }
  }

  private spawnOne(rt: ZooAnimalRuntime): Promise<void> {
    this.activeLoads++;
    const bp: ZooAnimalBlueprint = rt.bp;
    return createAnimal(bp.kind, {
      seed: bp.seed, quality: 'low', ...(bp.variant ? { variant: bp.variant } : {}),
      sex: bp.sex, age: bp.age, position: new THREE.Vector3(bp.x, bp.y, bp.z), heading: bp.heading,
      ground: zooGroundHeight, water: zooWaterHeight,
      ...(bp.role === 'aviary_bird' ? { perches: this.aviaryPerchVecs } : {})
    })
      .then((animal) => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);
        if (this.disposed) { animal.dispose(); return; }
        rt.animal = animal;
        animal.object.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.frustumCulled = false;
            o.castShadow = false;
          }
        });
        animal.on('arrive', () => { rt.arrived = true; });
        animal.on('land', () => { rt.arrived = true; });
        if (bp.initAction !== 'walk' && bp.initAction !== 'run' && bp.initAction !== 'swim' && bp.initAction !== 'fly') {
          rt.state = 'acting';
          playZooAction(animal, bp.initAction);
        }
        animal.update(0.016);
        this.group.add(animal.object);
        this.onAttachCsm?.(animal.object);
      })
      .catch(() => { this.activeLoads = Math.max(0, this.activeLoads - 1); });
  }

  public update(snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum): void {
    this.pumpQueue(snap.x, snap.z);
    if (Math.hypot(snap.x - ZOO_BOUNDS.centerX, snap.z - ZOO_BOUNDS.centerZ) > 145) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    for (const rt of this.runtimes) {
      const a = rt.animal;
      if (!a) continue;
      const p = a.position;
      const dist = Math.hypot(p.x - snap.x, p.z - snap.z);
      if (dist > 48) { a.object.visible = false; continue; }
      const inView = !frustum || dist <= 10 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(p.x, p.y + 0.8, p.z), 2.8));
      a.object.visible = inView;
      if (!inView) continue;

      const wantCoverings = dist <= 18;
      if (rt.coveringsOn !== wantCoverings) {
        rt.coveringsOn = wantCoverings;
        a.setCoverings(wantCoverings);
      }
      const wantLod: 0 | 1 | 2 = dist <= 14 ? 0 : dist <= 26 ? 1 : 2;
      if (rt.lod !== wantLod) {
        rt.lod = wantLod;
        a.setLod(wantLod);
      }
      const isSmall = rt.bp.role === 'swimmer' || rt.bp.role === 'amphibian' || rt.bp.role === 'reptile' || rt.bp.kind === 'rabbit';
      const allowShadow = !isSmall && dist <= 15;
      if (rt.shadowOn !== allowShadow) {
        rt.shadowOn = allowShadow;
        a.object.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = allowShadow; });
      }
      tickZooAnimal(rt, this.byEnclosure.get(rt.bp.enclosureId) ?? [], snap, dt);
    }
  }

  public dispose(): void {
    this.disposed = true; this.pending.length = 0; this.byEnclosure.clear();
    for (const rt of this.runtimes) { rt.animal?.dispose(); rt.animal = null; }
    this.runtimes.length = 0;
  }
}