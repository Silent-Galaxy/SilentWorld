import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import type { TreeProp } from '../../model/world/ChunkDataBuilder.ts';
import { createHelicopterVisual, type HelicopterVisual } from './HelicopterMeshFactory.ts';
import { createHorseVisual, type HorseVisual } from './HorseMeshFactory.ts';
import { createVehicleVisual, type VehicleVisual } from './VehicleMeshFactory.ts';
import { createExplorerVisual, type ExplorerVisual } from './ExplorerMeshFactory.ts';
import { CarrotPropView } from './CarrotPropView.ts';
import { FootstepEffects } from './FootstepEffects.ts';
import { MilitaryBaseView } from './MilitaryBaseView.ts';
import { AmusementParkView } from './AmusementParkView.ts';
import { WildlifeManager } from './WildlifeManager.ts';
import { StableAndLakeView } from './StableAndLakeView.ts';
import { WardrobeShopView } from './WardrobeShopView.ts';
import { ZooManager } from './ZooManager.ts';
import { ScenicWaterwayView } from './ScenicWaterwayView.ts';
import { ZooView } from './ZooView.ts';
import { NpcCarViews } from './NpcCarViews.ts';
import { NpcHumanViews } from './NpcHumanViews.ts';
import { BroomPropView } from './NpcPropHelper.ts';
import type { MaterialPalette } from './MaterialPalette.ts';
import { StableHerdView } from './StableHerdView.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { buildEntityInspectionJson, type InspectCandidate } from './EntityInspector.ts';
import { ModelAssetLoader } from './ModelAssetLoader.ts';

export class EntityViewsManager {
  private readonly scene: THREE.Scene;
  private readonly assetLoader = new ModelAssetLoader();
  private readonly carVisuals = new Map<string, VehicleVisual>();
  private readonly horseVisuals = new Map<string, HorseVisual>();
  private heliVisual: HelicopterVisual | null = null;
  private explorerVisual: ExplorerVisual | null = null;
  private carrotView: CarrotPropView | null = null;
  private footsteps: FootstepEffects | null = null;
  private readonly wildlife: WildlifeManager;
  private readonly zoo: ZooManager;
  private readonly stableHerd: StableHerdView;
  private readonly landmarks: { readonly group: THREE.Group; update?(timeSec: number, px: number, pz: number, npcs: WorldSnapshot['npcHumans'], frustum?: THREE.Frustum): void; dispose(): void }[] = [];
  private readonly lmSphere = new THREE.Sphere();
  private npcCars: NpcCarViews | null = null;
  private npcHumans: NpcHumanViews | null = null;
  private broomView: BroomPropView | null = null;
  private readonly activeIds = new Set<string>();
  private managersDisposed = false;
  private warmupMode = false;
  private readonly isMobile = isMobileDevice();

  constructor(
    scene: THREE.Scene,
    private readonly onAttachCsm?: (obj: THREE.Object3D) => void,
    private readonly textures?: TexturePack,
    private readonly palette?: MaterialPalette
  ) {
    this.scene = scene;
    this.wildlife = new WildlifeManager(onAttachCsm);
    this.zoo = new ZooManager(onAttachCsm);
    this.stableHerd = new StableHerdView(onAttachCsm);
    this.scene.add(this.wildlife.group, this.zoo.group, this.stableHerd.group);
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

  public setWarmupMode(active: boolean): void {
    this.warmupMode = active;
    for (const h of this.horseVisuals.values()) h.setWarmupMode(active);
    this.npcHumans?.setWarmupMode(active);
    this.stableHerd.setWarmupMode(active);
    this.zoo.setWarmupMode(active);
    this.wildlife.setWarmupMode(active);
  }

  public whenMountEntitiesReady(timeoutMs = 25000): Promise<void> {
    const guards: Promise<void>[] = [];
    if (this.explorerVisual) guards.push(this.explorerVisual.whenReady());
    for (const h of this.horseVisuals.values()) guards.push(h.whenReady());
    if (guards.length === 0) return Promise.resolve();
    return Promise.race([
      Promise.all(guards).then(() => undefined),
      new Promise<void>((res) => setTimeout(res, timeoutMs))
    ]);
  }

  public whenAmbientEntitiesReady(timeoutMs = 10000): Promise<void> {
    const guards: Promise<void>[] = [
      this.stableHerd.prewarmAll(6000),
      this.wildlife.prewarmNearby(0, 22, this.isMobile ? 2 : 5, 6000)
    ];
    if (this.npcHumans) guards.push(this.npcHumans.whenReady(8000));
    return Promise.race([
      Promise.all(guards).then(() => undefined),
      new Promise<void>((res) => setTimeout(res, timeoutMs))
    ]);
  }

  public whenEntitiesReady(timeoutMs = 25000): Promise<void> {
    return Promise.all([this.whenMountEntitiesReady(timeoutMs), this.whenAmbientEntitiesReady(10000)]).then(() => undefined);
  }

  public sync(snap: WorldSnapshot, frameDt = 0.016, frustum?: THREE.Frustum, budget = 1.0): void {
    const dt = Math.min(0.05, Math.max(0.001, frameDt));
    this.activeIds.clear();
    for (let i = 0; i < snap.vehicles.length; i++) this.activeIds.add(snap.vehicles[i].id);
    for (const [id, vis] of this.carVisuals) {
      if (!this.activeIds.has(id)) {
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
      const activeCar = snap.activeVehicle?.id === v.id;
      if (!this.warmupMode && this.isMobile && !activeCar && (v.x - snap.x) ** 2 + (v.z - snap.z) ** 2 > 5625) {
        vis.group.visible = false;
      } else {
        vis.update(v, activeCar, dt, frustum);
      }
    }

    if (!this.heliVisual) {
      this.heliVisual = createHelicopterVisual(this.assetLoader, this.onAttachCsm);
      this.scene.add(this.heliVisual.group);
    }
    if (snap.blankPlanet && !snap.heli.occupied) {
      this.heliVisual.group.visible = false;
    } else if (!this.warmupMode && this.isMobile && !snap.heli.occupied && (snap.heli.x - snap.x) ** 2 + (snap.heli.z - snap.z) ** 2 > 13225) {
      this.heliVisual.group.visible = false;
    } else {
      this.heliVisual.update(snap.heli, dt, frustum);
    }

    this.activeIds.clear();
    for (let i = 0; i < snap.horses.length; i++) this.activeIds.add(snap.horses[i].id);
    for (const [id, vis] of this.horseVisuals) {
      if (!this.activeIds.has(id)) {
        this.scene.remove(vis.group);
        vis.dispose();
        this.horseVisuals.delete(id);
      }
    }
    for (const h of snap.horses) {
      let vis = this.horseVisuals.get(h.id);
      if (!vis) {
        vis = createHorseVisual(this.assetLoader, this.onAttachCsm, h.variant, h.seed, this.textures);
        this.horseVisuals.set(h.id, vis);
        this.scene.add(vis.group);
      }
      vis.update(h, dt, frustum, snap.wasteSpots, snap.camX, snap.camZ);
    }

    if (!this.explorerVisual) {
      this.explorerVisual = createExplorerVisual(this.assetLoader, this.onAttachCsm, this.textures);
      this.scene.add(this.explorerVisual.group);
    }
    const activeCarSockets = snap.activeVehicle ? this.carVisuals.get(snap.activeVehicle.id)?.getSockets() : undefined;
    const activeHorseSockets = snap.activeHorse ? this.horseVisuals.get(snap.activeHorse.id)?.getSockets() : undefined;
    this.explorerVisual.group.visible = !snap.hideExplorerMesh;
    if (!snap.hideExplorerMesh) {
      this.explorerVisual.update(
        snap,
        activeHorseSockets,
        activeCarSockets,
        this.heliVisual?.getSockets(),
        dt
      );
    }

    if (!this.footsteps) {
      this.footsteps = new FootstepEffects();
      this.scene.add(this.footsteps.mesh);
      this.onAttachCsm?.(this.footsteps.mesh);
    }
    if (this.landmarks.length === 0) {
      this.landmarks.push(
        new StableAndLakeView(this.textures, this.palette),
        new WardrobeShopView(this.textures),
        new MilitaryBaseView(this.textures),
        new AmusementParkView(this.textures, this.palette),
        new ZooView(this.textures, this.palette, this.onAttachCsm),
        new ScenicWaterwayView(this.textures, this.palette)
      );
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
      this.npcHumans = new NpcHumanViews(this.assetLoader, this.onAttachCsm, this.textures);
      this.scene.add(this.npcHumans.group);
    }
    const nowSec = performance.now() * 0.001;
    this.footsteps.update(snap, dt);
    const hideEarth = snap.blankPlanet;
    const hasBlankAnimals = snap.customAnimals.length > 0;
    const hasBlankNpcs = snap.npcHumans.length > 0;
    this.footsteps.mesh.visible = !snap.hideExplorerMesh && !hideEarth;
    this.wildlife.group.visible = !hideEarth || hasBlankAnimals;
    this.zoo.group.visible = !hideEarth;
    this.stableHerd.group.visible = !hideEarth;
    this.npcCars.group.visible = !hideEarth;
    this.npcHumans.group.visible = !hideEarth || hasBlankNpcs;
    if (hideEarth) {
      for (const lm of this.landmarks) lm.group.visible = false;
      if (this.broomView) this.broomView.group.visible = false;
      if (this.carrotView) this.carrotView.group.visible = false;
      if (hasBlankAnimals) this.wildlife.updateCustomOnly(snap, dt, frustum);
      if (hasBlankNpcs) this.npcHumans.update(snap.npcHumans, snap.x, snap.z, dt, frustum, null, budget);
      return;
    }
    if (this.broomView) this.broomView.group.visible = true;
    if (this.carrotView) this.carrotView.group.visible = true;
    const lmScale = this.warmupMode ? 1 : (0.62 + 0.38 * budget);
    this.wildlife.update(snap, dt, frustum, budget);
    this.zoo.update(snap, dt, frustum, budget);
    this.stableHerd.update(snap, dt, frustum, budget);
    for (const lm of this.landmarks) {
      const n = lm.group.name;
      if (this.warmupMode) {
        lm.group.visible = true;
      } else if (n === 'wardrobe_shop_view') {
        const dSq = (snap.x + 44.25) ** 2 + (snap.z - 22.01) ** 2;
        lm.group.visible = dSq <= (78 * lmScale) ** 2 && (!frustum || dSq <= 225 || frustum.intersectsSphere(this.lmSphere.set(this.lmSphere.center.set(-44.25, 2, 22.01), 11)));
      } else if (n === 'military_airbase_view') {
        const dSq = (snap.x - 185) ** 2 + (snap.z + 185) ** 2;
        lm.group.visible = dSq <= (190 * lmScale) ** 2 && (!frustum || dSq <= 4900 || frustum.intersectsSphere(this.lmSphere.set(this.lmSphere.center.set(185, 6, -185), 68)));
      } else if (n === 'city_zoo_view') {
        const dSq = (snap.x + 60.5) ** 2 + (snap.z - 74) ** 2;
        lm.group.visible = dSq <= (130 * lmScale) ** 2 && (!frustum || dSq <= 4225 || frustum.intersectsSphere(this.lmSphere.set(this.lmSphere.center.set(-60.5, 6, 74), 64)));
      } else if (n === 'amusement_park_view') {
        const dSq = (snap.x - 686) ** 2 + (snap.z + 583) ** 2;
        lm.group.visible = dSq <= (215 * lmScale) ** 2 && (!frustum || dSq <= 5625 || frustum.intersectsSphere(this.lmSphere.set(this.lmSphere.center.set(686, 44, -583), 76)));
      } else if (n === 'stable_and_lake') {
        const stSq = (snap.x - 61) ** 2 + (snap.z - 25) ** 2;
        const lkSq = (snap.x + 340) ** 2 + (snap.z + 110) ** 2;
        lm.group.visible = stSq <= (125 * lmScale) ** 2 || lkSq <= (170 * lmScale) ** 2;
      } else if (n === 'scenic_waterway_view') {
        lm.group.visible = true;
      }
      if (lm.group.visible) lm.update?.(nowSec, snap.x, snap.z, snap.npcHumans, frustum);
    }
    this.npcCars.update(snap.npcCars, snap.x, snap.z, frustum, budget);
    this.npcHumans.update(snap.npcHumans, snap.x, snap.z, dt, frustum, snap.broom.holderNpcId, budget);
    if (!this.broomView) {
      this.broomView = new BroomPropView(this.onAttachCsm, this.palette);
      this.scene.add(this.broomView.group);
    }
    this.broomView.sync(snap.broom, snap.npcHumans, dt);
    if (!this.carrotView) {
      this.carrotView = new CarrotPropView(this.onAttachCsm);
      this.scene.add(this.carrotView.group);
    }
    const carrotHorse = snap.carrot?.horseId ? this.horseVisuals.get(snap.carrot.horseId) : undefined;
    this.carrotView.sync(snap.carrot, this.explorerVisual, this.npcHumans, carrotHorse, dt);
  }

  public getFirstPersonHorseEye(out: THREE.Vector3): boolean {
    return this.explorerVisual?.getEyeWorldPosition(out) ?? false;
  }

  public inspectFocusedEntity(snap: WorldSnapshot, camera?: THREE.Camera): string {
    const cands: InspectCandidate[] = [];
    for (const [id, vis] of this.carVisuals) cands.push({ name: id, kind: 'vehicle', root: vis.group });
    if (this.heliVisual) cands.push({ name: snap.heli.id, kind: 'helicopter', root: this.heliVisual.group });
    for (const [id, vis] of this.horseVisuals) cands.push({ name: id, kind: 'horse', root: vis.group });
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
    for (const vis of this.horseVisuals.values()) {
      this.scene.remove(vis.group);
      vis.dispose();
    }
    this.horseVisuals.clear();
    if (this.explorerVisual) {
      this.scene.remove(this.explorerVisual.group);
      this.explorerVisual.dispose();
      this.explorerVisual = null;
    }
    if (this.carrotView) {
      this.scene.remove(this.carrotView.group);
      this.carrotView.dispose();
      this.carrotView = null;
    }
    if (this.footsteps) {
      this.scene.remove(this.footsteps.mesh);
      this.footsteps.dispose();
      this.footsteps = null;
    }
    if (!this.managersDisposed) {
      this.managersDisposed = true;
      this.scene.remove(this.wildlife.group, this.zoo.group, this.stableHerd.group);
      this.wildlife.dispose();
      this.zoo.dispose();
      this.stableHerd.dispose();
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
    if (this.broomView) {
      this.scene.remove(this.broomView.group);
      this.broomView.dispose();
      this.broomView = null;
    }
  }
}