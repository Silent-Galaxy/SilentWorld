import type * as THREE from 'three';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import type { TreeProp } from '../../model/world/ChunkDataBuilder.ts';
import { createHelicopterVisual, type HelicopterVisual } from './HelicopterMeshFactory.ts';
import { createHorseVisual, type HorseVisual } from './HorseMeshFactory.ts';
import { createVehicleVisual, type VehicleVisual } from './VehicleMeshFactory.ts';
import { createExplorerVisual, type ExplorerVisual } from './ExplorerMeshFactory.ts';
import { FootstepEffects } from './FootstepEffects.ts';
import { MilitaryBaseView } from './MilitaryBaseView.ts';
import { WildlifeManager } from './WildlifeManager.ts';
import { StableAndLakeView } from './StableAndLakeView.ts';
import { WardrobeShopView } from './WardrobeShopView.ts';
import { ZooManager } from './ZooManager.ts';
import { ZooView } from './ZooView.ts';
import { NpcCarViews } from './NpcCarViews.ts';
import { NpcHumanViews } from './NpcHumanViews.ts';
import { buildEntityInspectionJson, type InspectCandidate } from './EntityInspector.ts';
import { ModelAssetLoader } from './ModelAssetLoader.ts';

export class EntityViewsManager {
  private readonly scene: THREE.Scene;
  private readonly assetLoader = new ModelAssetLoader();
  private readonly carVisuals = new Map<string, VehicleVisual>();
  private heliVisual: HelicopterVisual | null = null;
  private horseVisual: HorseVisual | null = null;
  private explorerVisual: ExplorerVisual | null = null;
  private footsteps: FootstepEffects | null = null;
  private readonly wildlife: WildlifeManager;
  private readonly zoo: ZooManager;
  private readonly landmarks: { readonly group: THREE.Group; update?(timeSec: number, px: number, pz: number, npcs: WorldSnapshot['npcHumans']): void; dispose(): void }[] = [];
  private npcCars: NpcCarViews | null = null;
  private npcHumans: NpcHumanViews | null = null;
  private managersDisposed = false;

  constructor(
    scene: THREE.Scene,
    private readonly onAttachCsm?: (obj: THREE.Object3D) => void
  ) {
    this.scene = scene;
    this.wildlife = new WildlifeManager(onAttachCsm);
    this.zoo = new ZooManager(onAttachCsm);
    this.scene.add(this.wildlife.group, this.zoo.group);
  }

  public onChunkAdded(key: string, trees: readonly TreeProp[]): void {
    this.wildlife?.addChunkTrees(key, trees);
  }

  public onChunkRemoved(key: string): void {
    this.wildlife?.removeChunkTrees(key);
  }

  public prewarmZoo(x: number, z: number, count: number, timeoutMs = 2400): Promise<void> {
    return this.zoo.prewarmNearest(x, z, count, timeoutMs);
  }

  public preloadModels(
    keys: readonly string[],
    onProgress?: (done: number, total: number, key: string) => void
  ): Promise<void> {
    return this.assetLoader.preloadModels(keys, onProgress);
  }

  public whenEntitiesReady(timeoutMs = 10000): Promise<void> {
    const guards = [this.explorerVisual?.whenReady(), this.horseVisual?.whenReady()].filter(Boolean) as Promise<void>[];
    if (guards.length === 0) return Promise.resolve();
    return Promise.race([
      Promise.all(guards).then(() => undefined),
      new Promise<void>((res) => setTimeout(res, timeoutMs))
    ]);
  }

  public sync(snap: WorldSnapshot, frameDt = 0.016, frustum?: THREE.Frustum): void {
    const dt = Math.min(0.05, Math.max(0.001, frameDt));
    const activeCarIds = new Set(snap.vehicles.map((v) => v.id));
    for (const [id, vis] of this.carVisuals) {
      if (!activeCarIds.has(id)) {
        this.scene.remove(vis.group);
        vis.dispose();
        this.carVisuals.delete(id);
      }
    }
    for (const v of snap.vehicles) {
      let vis = this.carVisuals.get(v.id);
      if (!vis) {
        vis = createVehicleVisual(v, this.assetLoader, this.onAttachCsm);
        this.carVisuals.set(v.id, vis);
        this.scene.add(vis.group);
      }
      vis.update(v, snap.activeVehicle?.id === v.id, dt, frustum);
    }

    if (!this.heliVisual) {
      this.heliVisual = createHelicopterVisual(this.assetLoader, this.onAttachCsm);
      this.scene.add(this.heliVisual.group);
    }
    this.heliVisual.update(snap.heli, dt, frustum);

    if (!this.horseVisual) {
      this.horseVisual = createHorseVisual(this.assetLoader, this.onAttachCsm);
      this.scene.add(this.horseVisual.group);
    }
    this.horseVisual.update(snap.horse, dt, frustum);

    if (!this.explorerVisual) {
      this.explorerVisual = createExplorerVisual(this.assetLoader, this.onAttachCsm);
      this.scene.add(this.explorerVisual.group);
    }
    const activeCarSockets = snap.activeVehicle ? this.carVisuals.get(snap.activeVehicle.id)?.getSockets() : undefined;
    this.explorerVisual.update(
      snap,
      this.horseVisual?.getSockets(),
      activeCarSockets,
      this.heliVisual?.getSockets(),
      dt
    );

    if (!this.footsteps) {
      this.footsteps = new FootstepEffects();
      this.scene.add(this.footsteps.mesh);
      this.onAttachCsm?.(this.footsteps.mesh);
    }
    if (this.landmarks.length === 0) {
      this.landmarks.push(new StableAndLakeView(), new WardrobeShopView(), new MilitaryBaseView(), new ZooView());
      for (const lm of this.landmarks) {
        this.scene.add(lm.group);
        this.onAttachCsm?.(lm.group);
      }
    }
    if (!this.npcCars) {
      this.npcCars = new NpcCarViews(this.onAttachCsm);
      this.scene.add(this.npcCars.group);
    }
    if (!this.npcHumans) {
      this.npcHumans = new NpcHumanViews(this.assetLoader, this.onAttachCsm);
      this.scene.add(this.npcHumans.group);
    }
    const nowSec = performance.now() * 0.001;
    this.footsteps.update(snap, dt);
    this.wildlife.update(snap, dt, frustum);
    this.zoo.update(snap, dt, frustum);
    for (const lm of this.landmarks) lm.update?.(nowSec, snap.x, snap.z, snap.npcHumans);
    this.npcCars.update(snap.npcCars, snap.x, snap.z, frustum);
    this.npcHumans.update(snap.npcHumans, snap.x, snap.z, dt, frustum);
  }

  public inspectFocusedEntity(snap: WorldSnapshot, camera?: THREE.Camera): string {
    const cands: InspectCandidate[] = [];
    for (const [id, vis] of this.carVisuals) cands.push({ name: id, kind: 'vehicle', root: vis.group });
    if (this.heliVisual) cands.push({ name: snap.heli.id, kind: 'helicopter', root: this.heliVisual.group });
    if (this.horseVisual) cands.push({ name: snap.horse.id, kind: 'horse', root: this.horseVisual.group });
    for (const lm of this.landmarks) cands.push({ name: lm.group.name, kind: 'building', root: lm.group });
    if (this.explorerVisual) cands.push({ name: snap.playerSkinId, kind: 'explorer', root: this.explorerVisual.group });
    return buildEntityInspectionJson(snap, cands, camera);
  }

  public dispose(): void {
    for (const vis of this.carVisuals.values()) {
      this.scene.remove(vis.group);
      vis.dispose();
    }
    this.carVisuals.clear();
    if (this.heliVisual) {
      this.scene.remove(this.heliVisual.group);
      this.heliVisual.dispose();
      this.heliVisual = null;
    }
    if (this.horseVisual) {
      this.scene.remove(this.horseVisual.group);
      this.horseVisual.dispose();
      this.horseVisual = null;
    }
    if (this.explorerVisual) {
      this.scene.remove(this.explorerVisual.group);
      this.explorerVisual.dispose();
      this.explorerVisual = null;
    }
    if (this.footsteps) {
      this.scene.remove(this.footsteps.mesh);
      this.footsteps.dispose();
      this.footsteps = null;
    }
    if (!this.managersDisposed) {
      this.managersDisposed = true;
      this.scene.remove(this.wildlife.group, this.zoo.group);
      this.wildlife.dispose();
      this.zoo.dispose();
    }
    for (const lm of this.landmarks) {
      this.scene.remove(lm.group);
      lm.dispose();
    }
    this.landmarks.length = 0;
    if (this.npcCars) {
      this.scene.remove(this.npcCars.group);
      this.npcCars.dispose();
      this.npcCars = null;
    }
    if (this.npcHumans) {
      this.scene.remove(this.npcHumans.group);
      this.npcHumans.dispose();
      this.npcHumans = null;
    }
  }
}