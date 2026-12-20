import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { createAnimal } from 'procedural-animals';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import {
  initPooledAnimal,
  resetCulledPooledAnimal,
  stepPooledAnimalMotion,
  type AnimalKind,
  type PoolEntry,
  type PooledAnimalSnapshot
} from './AnimalPoolMotion.ts';
import { SnakeSurfaceRegistry } from './SnakeSurfaceHelper.ts';

export type { PooledAnimalSnapshot };

export interface AnimalPoolConfig {
  readonly name: string; readonly zoneCx: number; readonly zoneCz: number;
  readonly activeRange: number; readonly cullDistSq: number; readonly covDistSq: number;
  readonly unloadRange?: number;
  readonly ground: (x: number, z: number) => number;
  readonly water?: (x: number, z: number) => number | null;
  readonly perches?: THREE.Vector3[];
  readonly crowdKinds?: ReadonlySet<string>;
  readonly losCheck?: (x1: number, z1: number, x2: number, z2: number) => boolean;
  readonly onAttachCsm?: (obj: THREE.Object3D) => void;
}

export class AnimalVisualPool {
  public readonly group = new THREE.Group();
  private readonly entries = new Map<string, PoolEntry>();
  private readonly pending: PooledAnimalSnapshot[] = [];
  private readonly cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
  private readonly snakeSurface = new SnakeSurfaceRegistry();
  private activeLoads = 0; private seeded = false; private disposed = false;
  private readonly isMobile = isMobileDevice();
  private warmupMode = false;

  constructor(private readonly cfg: AnimalPoolConfig) {
    this.group.name = cfg.name;
  }

  public setWarmupMode(active: boolean): void {
    this.warmupMode = active;
  }

  private ensureSeeded(list: readonly PooledAnimalSnapshot[]): void {
    if (this.seeded || list.length === 0) return;
    this.seeded = true;
    for (const item of list) {
      this.entries.set(item.id, {
        snap: item, animal: null, meshes: [], lastAction: '', wasMoving: false, wasCulled: false,
        accumDt: (item.seed % 5) * 0.011, shadowOn: false, coveringsOn: true, lod: 0, modelGroundY: item.y
      });
      this.pending.push(item);
    }
  }

  public prewarmNearest(list: readonly PooledAnimalSnapshot[], px: number, pz: number, count: number, timeoutMs = 2400): Promise<void> {
    this.ensureSeeded(list);
    this.pending.sort((a, b) => ((a.x - px) ** 2 + (a.z - pz) ** 2) - ((b.x - px) ** 2 + (b.z - pz) ** 2));
    const batch: PooledAnimalSnapshot[] = [];
    for (let i = 0; i < this.pending.length && batch.length < count; i++) {
      if (!this.pending[i].sheltered) batch.push(this.pending.splice(i--, 1)[0]);
    }
    let birdCount = batch.filter((s) => s.role === 'aviary_bird').length;
    for (let i = this.pending.length - 1; i >= 0 && birdCount < 2; i--) {
      if (this.pending[i].role === 'aviary_bird' && !this.pending[i].sheltered) {
        batch.push(this.pending.splice(i, 1)[0]);
        birdCount++;
      }
    }
    if (batch.length === 0) return Promise.resolve();
    return Promise.race([Promise.all(batch.map((s) => this.spawnOne(s))).then(() => undefined), new Promise<void>((r) => setTimeout(r, timeoutMs))]);
  }

  private spawnOne(sp: PooledAnimalSnapshot): Promise<void> {
    const entry = this.entries.get(sp.id);
    if (!entry) return Promise.resolve();
    this.activeLoads++;
    entry.modelGroundY = sp.y;
    const quality = (this.cfg.crowdKinds?.has(sp.kind) ?? false) ? 'crowd' : 'low';
    const isBird = sp.role === 'aviary_bird';
    const isSnake = sp.role === 'reptile';
    const waterFn = isBird ? (() => -50) : this.cfg.water;
    const groundFn = isBird ? (() => entry.modelGroundY) : isSnake ? this.snakeSurface.createGroundFn(sp.id, this.cfg.ground) : this.cfg.ground;
    return createAnimal(sp.kind as AnimalKind, {
      seed: sp.seed, quality, ...(sp.variant ? { variant: sp.variant } : {}),
      sex: sp.sex, age: sp.age, position: new THREE.Vector3(sp.x, sp.y, sp.z), heading: sp.yaw,
      ground: groundFn, ...(waterFn ? { water: waterFn } : {}),
      ...(sp.sizeOverride || sp.shapeOverride ? { overrides: { ...(sp.sizeOverride ? { size: sp.sizeOverride } : {}), ...(sp.shapeOverride ? { shape: sp.shapeOverride } : {}) } } : {})
    })
      .then((animal) => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);
        if (this.disposed) { animal.dispose(); return; }
        entry.animal = animal;
        if (isSnake) this.snakeSurface.register(sp.id, animal);
        initPooledAnimal(entry, sp, animal);
        this.group.add(animal.object);
        this.cfg.onAttachCsm?.(animal.object);
      })
      .catch(() => { this.activeLoads = Math.max(0, this.activeLoads - 1); });
  }

  private unloadAll(): void {
    let released = false;
    for (const rt of this.entries.values()) {
      if (!rt.animal) continue;
      this.group.remove(rt.animal.object);
      rt.animal.dispose();
      rt.animal = null;
      rt.meshes.length = 0;
      rt.lastAction = '';
      rt.wasMoving = false;
      rt.wasCulled = false;
      this.pending.push(rt.snap);
      released = true;
    }
    if (released) { this.snakeSurface.clear(); this.group.visible = false; }
  }

  private pumpQueue(px: number, pz: number, camYaw: number): void {
    if (this.pending.length === 0 || this.activeLoads >= 1) return;
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    let bestIdx = -1; let bestScore = Infinity;
    for (let i = 0; i < this.pending.length; i++) {
      const live = this.entries.get(this.pending[i].id)?.snap ?? this.pending[i];
      if (live.sheltered) continue;
      const maxR = live.role === 'aviary_bird' ? 112 : 76;
      const dx = live.x - px; const dz = live.z - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxR * maxR) continue;
      const d = Math.sqrt(Math.max(1e-4, dSq));
      const fDot = (dx * fx + dz * fz) / d;
      const score = dSq * (1.25 - 0.45 * fDot);
      if (score < bestScore) { bestScore = score; bestIdx = i; }
    }
    if (bestIdx >= 0) {
      const raw = this.pending.splice(bestIdx, 1)[0];
      void this.spawnOne(this.entries.get(raw.id)?.snap ?? raw);
    }
  }

  public update(list: readonly PooledAnimalSnapshot[], snap: WorldSnapshot, dt: number, frustum?: THREE.Frustum, budget = 1.0): void {
    this.ensureSeeded(list);
    for (let i = 0; i < list.length; i++) {
      const rt = this.entries.get(list[i].id);
      if (rt) rt.snap = list[i];
    }
    const zoneDistSq = (snap.x - this.cfg.zoneCx) ** 2 + (snap.z - this.cfg.zoneCz) ** 2;
    if (!this.warmupMode && zoneDistSq > this.cfg.activeRange ** 2) {
      this.group.visible = false;
      if (this.cfg.unloadRange && zoneDistSq > this.cfg.unloadRange ** 2) this.unloadAll();
      return;
    }
    this.group.visible = true;
    this.snakeSurface.syncBounds();
    this.pumpQueue(snap.x, snap.z, snap.camYaw);

    let shadowCount = 0;
    const rangeMul = this.warmupMode ? 1 : (0.48 + 0.52 * budget);
    const covSq = (this.isMobile ? 9 : Math.min(this.cfg.covDistSq, 36)) * (0.5 + 0.5 * budget);
    const maxShadows = this.isMobile || budget < 0.5 ? 0 : 1;
    const fwdX = -Math.sin(snap.camYaw);
    const fwdZ = -Math.cos(snap.camYaw);
    for (const item of list) {
      const rt = this.entries.get(item.id);
      const a = rt?.animal;
      if (!rt || !a) continue;
      if (!this.warmupMode && item.sheltered) { a.object.visible = false; rt.wasCulled = true; continue; }
      const isBird = item.role === 'aviary_bird';
      const isModel3d = item.role === 'swimmer' || isBird;
      const baseCullSq = isBird ? (this.isMobile ? 3844 : 5625) : (this.isMobile ? Math.min(this.cfg.cullDistSq, 484) : Math.min(this.cfg.cullDistSq, 961));
      const cullSq = baseCullSq * rangeMul * rangeMul;
      const dx = item.x - snap.x; const dz = item.z - snap.z;
      const dSq = dx * dx + dz * dz;
      if (!this.warmupMode && dSq > cullSq) { a.object.visible = false; rt.wasCulled = true; continue; }
      const inView = this.warmupMode || !frustum || dSq <= 4 || frustum.intersectsSphere(this.cullSphere.set(this.cullSphere.center.set(item.x, item.y + 0.85, item.z), isBird ? 2.6 : item.role === 'reptile' ? 3.6 : 2.2));
      a.object.visible = inView;
      if (!inView) { rt.wasCulled = true; continue; }

      const wantCov = this.warmupMode || dSq <= covSq;
      if (rt.coveringsOn !== wantCov) { rt.coveringsOn = wantCov; a.setCoverings(wantCov); }
      const wantLod: 0 | 1 | 2 = this.warmupMode || dSq <= (item.role === 'reptile' ? (this.isMobile ? 64 : 144) : this.isMobile ? 9 : 20) ? 0 : dSq <= (item.role === 'reptile' ? (this.isMobile ? 196 : 324) : this.isMobile ? 64 : 121) ? 1 : 2;
      if (rt.lod !== wantLod) { rt.lod = wantLod; a.setLod(wantLod); }
      const isSmall = item.role === 'swimmer' || item.role === 'amphibian' || item.role === 'reptile' || item.kind === 'chicken' || item.kind === 'cat' || item.kind === 'rabbit' || item.kind === 'crow' || item.kind === 'rat' || item.kind === 'spider';
      const allowShadow = !isSmall && dSq <= 64 && shadowCount < maxShadows;
      if (allowShadow) shadowCount++;
      if (rt.shadowOn !== allowShadow) { rt.shadowOn = allowShadow; for (const m of rt.meshes) m.castShadow = allowShadow; }

      if (rt.wasCulled) {
        rt.wasCulled = false;
        resetCulledPooledAnimal(rt, item);
      }

      const moving = item.speed > 0.15;
      const fwdDot = dx * fwdX + dz * fwdZ;
      const peripheral = !this.warmupMode && dSq > 64 && (fwdDot <= 0 || fwdDot * fwdDot < dSq * 0.2);
      rt.accumDt += dt;
      const interval = peripheral ? (this.isMobile ? 0.12 : 0.085) : moving || isModel3d ? (dSq <= (this.isMobile ? 64 : 144) ? (this.isMobile ? 0.025 : 0) : 0.048) : (dSq <= 144 ? 0.045 : dSq <= 625 ? 0.08 : 0.13);
      if (rt.accumDt < interval) continue;
      const stepDt = Math.min(0.05, rt.accumDt); rt.accumDt = 0;

      stepPooledAnimalMotion(rt, item, stepDt, this.cfg.losCheck);
    }
  }

  public dispose(): void {
    this.disposed = true; this.pending.length = 0; this.snakeSurface.clear();
    for (const rt of this.entries.values()) { rt.animal?.dispose(); rt.animal = null; }
    this.entries.clear();
  }
}