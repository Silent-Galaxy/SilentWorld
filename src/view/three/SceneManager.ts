import * as THREE from 'three';
import type { GameSettings } from '../../core/GameSettingsDefaults.ts';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { DynamicResolutionController, initAllSceneTextures, PerformanceGovernor, syncChunkLodAndShadows } from './AdaptiveRenderHelper.ts';
import { TERRAIN_DETAIL_UNIFORMS } from './TerrainShaderChunks.ts';
import type { ChunkModelData } from '../../model/world/ChunkDataBuilder.ts';
import type { WorldModel, WorldSnapshot } from '../../model/world/WorldModel.ts';
import { buildChunkGroup, disposeChunkGroup } from './ChunkMeshBuilder.ts';
import { createMaterialPalette, type MaterialPalette } from './MaterialPalette.ts';
import { EntityViewsManager } from './EntityViewsManager.ts';
import { PlanetGlobeView } from './PlanetGlobeView.ts';
import { PostProcessPipeline } from './PostProcessPipeline.ts';
import { createTexturePack, type TexturePack } from './TextureLibrary.ts';
import { AlpineMountainView } from './AlpineMountainView.ts';
import { SkyAtmosphere } from './SkyAtmosphere.ts';
import { UnderwaterEffects } from './UnderwaterEffects.ts';
import { WaterPlanarReflection } from './WaterPlanarReflection.ts';
import { WaterRippleSimulator } from './WaterRippleSimulator.ts';
import { CURVE_UNIFORMS } from './WorldCurveShader.ts';
import { TREE_WIND_UNIFORMS } from './TreeWindShader.ts';
import { AQUARIUM_FX_UNIFORMS } from './WaterShaderEffects.ts';
import { SHARED_WATER_SKY } from './StylizedWaterShader.ts';
import { runShaderWarmupSweep } from './ShaderWarmup.ts';
import { WaypointGuideView } from './WaypointGuideView.ts';
import type { WorldWaypoint } from '../../model/world/WorldMapPois.ts';


export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly chunksLoaded: number;
}

export class SceneManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly textures: TexturePack;
  private readonly palette: MaterialPalette;
  private readonly atmosphere: SkyAtmosphere;
  private readonly underwaterFx: UnderwaterEffects;
  private readonly waterRipples = new WaterRippleSimulator();
  private readonly lakeReflection = new WaterPlanarReflection();
  private readonly planetView: PlanetGlobeView;
  private readonly alpineMountain: AlpineMountainView;
  private readonly entityViews: EntityViewsManager;
  private readonly waypointGuide: WaypointGuideView;
  private activeWaypoint: WorldWaypoint | null = null;
  private waypointLineVisible = true;

  private readonly chunkGroups = new Map<string, THREE.Group>();
  private readonly buildQueue: ChunkModelData[] = [];
  private readonly postProcess: PostProcessPipeline;
  private readonly projScreenMat = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly chunkSphere = new THREE.Sphere();
  private readonly tmpVec = new THREE.Vector3();
  private readonly drsHelper = new DynamicResolutionController();
  private shadowSyncFrame = 0;
  private readonly governor = new PerformanceGovernor(isMobileDevice());
  private lastLodYaw = 0;
  private isLowPreset = false;
  private fpsGuardEnabled = true;
  private shadowQualitySetting: GameSettings['shadowQuality'] = 'low';
  private baseFov = 72;
  private baseFar = 380;
  private allowBloom = false;
  private dprScaleSetting = 0.9;
  private adaptiveResEnabled = false;
  private targetFpsSetting: number = isMobileDevice() ? 30 : 0;
  private inWarmup = false;
  private highFoliageShadows = false;
  private readonly isMobile = isMobileDevice();

  constructor(container: HTMLElement, world: WorldModel) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isMobile, powerPreference: this.isMobile ? 'low-power' : 'high-performance' });
    const dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? 0.68 : 0.9);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 650);
    this.camera.rotation.order = 'YXZ';

    this.textures = createTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.palette = createMaterialPalette(this.textures);
    this.atmosphere = new SkyAtmosphere(this.scene, this.renderer, this.camera);
    const coreMats = [
      this.palette.terrain, this.palette.treeTrunk,
      this.palette.treeLeaf, this.palette.lampPole, this.palette.lampBulb,
      ...this.palette.landmarks.materials
    ];
    for (const mat of coreMats) this.atmosphere.registerMaterial(mat);
    this.planetView = new PlanetGlobeView(this.scene);
    this.alpineMountain = new AlpineMountainView(
      this.textures, this.palette, this.atmosphere.getCloudTexture(),
      (obj) => this.atmosphere.registerObjectMaterials(obj)
    );
    this.scene.add(this.alpineMountain.group);
    this.underwaterFx = new UnderwaterEffects(this.scene);
    this.atmosphere.registerObjectMaterials(this.scene);
    this.entityViews = new EntityViewsManager(this.scene, (obj) => this.atmosphere.registerObjectMaterials(obj), this.textures, this.palette);
    this.waypointGuide = new WaypointGuideView(this.scene);

    this.postProcess = new PostProcessPipeline(this.renderer, this.scene, this.camera);
    this.postProcess.setPixelRatio(dpr);

    world.events.on('chunk:added', (data) => this.buildQueue.push(data));
    world.events.on('chunk:removed', (key) => this.removeChunk(key));
    world.events.on('time:changed', (time) => this.palette.setTimeOfDay(time));

    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onOrientationResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
  }

  private syncPixelRatio(): void {
    const maxDpr = this.isMobile ? 0.9 : 1.25;
    const baseDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const raw = baseDpr * this.dprScaleSetting * this.drsHelper.scale;
    const finalDpr = this.isMobile ? Math.min(0.86, Math.max(0.40, raw)) : Math.max(0.5, Math.min(1.5, raw));
    this.renderer.setPixelRatio(finalDpr);
    this.postProcess.setPixelRatio(finalDpr);
  }

  public applySettings(settings: GameSettings): void {
    this.dprScaleSetting = settings.dprScale;
    this.adaptiveResEnabled = settings.adaptiveRes;
    this.fpsGuardEnabled = settings.fpsGuard;
    if (this.targetFpsSetting !== settings.targetFps) {
      this.targetFpsSetting = settings.targetFps;
      this.governor.reset();
      this.drsHelper.reset();
    }
    this.isLowPreset = settings.graphicsPreset === 'low';
    this.shadowQualitySetting = settings.shadowQuality;
    if (!settings.adaptiveRes && !settings.fpsGuard) this.drsHelper.reset();
    if (!settings.fpsGuard) this.governor.reset();
    this.syncPixelRatio();
    this.baseFov = settings.fov;
    this.baseFar = settings.viewDistance;
    this.allowBloom = settings.bloomEnabled;
    this.postProcess.setSharpen(settings.fsrSharpen, settings.sharpenStrength);
    this.highFoliageShadows = settings.shadowQuality === 'high' || settings.shadowQuality === 'ultra';
    this.renderer.shadowMap.enabled = settings.shadowQuality !== 'off'; this.renderer.shadowMap.autoUpdate = settings.shadowQuality !== 'off';
    this.renderer.shadowMap.needsUpdate = true;
    this.atmosphere.setShadowQuality(settings.shadowQuality);
    this.atmosphere.setViewDistance(settings.viewDistance);
    this.atmosphere.setBudgetFogBoost(1.0);
    this.atmosphere.setSimpleClouds(this.isMobile || this.isLowPreset);
    this.atmosphere.setBrightness(settings.brightness, settings.nightBrightness);
  }

  public flushBuildQueue(maxPerFrame = 2): void {
    let built = 0;
    while (this.buildQueue.length > 0 && built < maxPerFrame) {
      const chunk = this.buildQueue.shift();
      if (!chunk || this.chunkGroups.has(chunk.key)) continue;
      const group = buildChunkGroup(chunk, this.palette);
      this.atmosphere.registerObjectMaterials(group);
      group.userData.csmReady = true;
      this.chunkGroups.set(chunk.key, group);
      this.scene.add(group);
      this.alpineMountain.markChunkVisibilityDirty();
      this.entityViews.onChunkAdded(chunk.key, chunk.trees);
      built++;
    }
  }

  public render(snapshot: WorldSnapshot, dt = 0.016): void {
    const rawBudget = this.inWarmup ? 1.0 : this.governor.update(dt, this.fpsGuardEnabled, this.targetFpsSetting);
    const budget = this.isMobile && !this.inWarmup ? Math.min(0.72, rawBudget) : rawBudget;
    const emergencyDrs = this.fpsGuardEnabled && (this.isMobile ? budget <= 0.58 : budget <= 0.36);
    if (this.drsHelper.recordFrame(dt, (this.adaptiveResEnabled || emergencyDrs) && !this.inWarmup, this.targetFpsSetting, this.isMobile ? 0.54 : 0.68)) this.syncPixelRatio();
    TERRAIN_DETAIL_UNIFORMS.uTerrainDetailDist.value = (this.isMobile ? 16 : this.isLowPreset ? 28 : 48) * (0.38 + 0.62 * budget);
    TERRAIN_DETAIL_UNIFORMS.uTerrainFastMode.value = this.isMobile || this.isLowPreset || budget < 0.55 ? 1.0 : 0.0;
    this.atmosphere.setBudgetFogBoost(1 + (1 - budget) * 0.42);
    this.atmosphere.setSimpleClouds(this.isMobile || this.isLowPreset || budget < 0.52);
    const wantRendererShadow = this.shadowQualitySetting !== 'off' && (this.inWarmup || budget >= 0.38);
    if (this.renderer.shadowMap.enabled !== wantRendererShadow) {
      this.renderer.shadowMap.enabled = wantRendererShadow;
      this.renderer.shadowMap.autoUpdate = wantRendererShadow;
      this.renderer.shadowMap.needsUpdate = wantRendererShadow;
    }
    this.flushBuildQueue(1);
    CURVE_UNIFORMS.uCamPos.value.set(snapshot.camX, snapshot.camY, snapshot.camZ);
    TREE_WIND_UNIFORMS.uTreeTime.value += dt;
    AQUARIUM_FX_UNIFORMS.uTime.value += dt;

    const minFar = this.isMobile ? Math.max(this.baseFar * 1.4, 360) : this.isLowPreset ? Math.max(this.baseFar * 2.0, 580) : Math.max(this.baseFar * 2.5, 1400);
    const targetFar = Math.max(this.baseFar, minFar, this.baseFar + Math.max(0, snapshot.camY) * 5.0);
    const targetFov =
      snapshot.mountKind === 'car'
        ? Math.min(this.baseFov + 10, this.baseFov - 2 + snapshot.speed * 0.28)
        : snapshot.mountKind === 'horse'
          ? Math.min(this.baseFov + 7, this.baseFov - 1 + snapshot.speed * 0.35)
          : snapshot.mountKind === 'foot'
            ? Math.min(this.baseFov + 9, this.baseFov - 1 + Math.max(0, snapshot.speed - 4.5) * 0.85 + snapshot.explorerSlide * 5.0)
            : this.baseFov;
    let projDirty = false;
    if (Math.abs(this.camera.far - targetFar) > 80) {
      this.camera.far = targetFar;
      projDirty = true;
    }
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      projDirty = true;
    }
    if (projDirty) {
      this.camera.updateProjectionMatrix();
      this.atmosphere.onProjectionChanged();
    }

    this.camera.position.set(snapshot.camX, snapshot.camY, snapshot.camZ);
    this.camera.rotation.set(snapshot.camPitch, snapshot.camYaw, 0, 'YXZ');
    this.camera.updateMatrixWorld();
    this.projScreenMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMat);

    this.entityViews.sync(snapshot, dt, this.frustum, budget);
    if (!snapshot.thirdPerson && snapshot.mountKind === 'horse' && this.entityViews.getFirstPersonHorseEye(this.tmpVec)) {
      this.camera.position.copy(this.tmpVec);
      this.camera.updateMatrixWorld();
    }
    const yawDelta = Math.abs(snapshot.camYaw - this.lastLodYaw);
    if (this.shadowSyncFrame++ % 4 === 0 || yawDelta > 0.28) {
      this.lastLodYaw = snapshot.camYaw;
      syncChunkLodAndShadows(
        this.chunkGroups, this.frustum, this.chunkSphere, this.tmpVec,
        snapshot.camX, snapshot.camY, snapshot.camZ, snapshot.camYaw, this.baseFar, this.highFoliageShadows, this.isMobile, budget
      );
      this.alpineMountain.markChunkVisibilityDirty();
    }
    this.alpineMountain.update(dt, snapshot.camX, snapshot.camZ, this.frustum, budget, this.atmosphere, this.chunkGroups);
    SHARED_WATER_SKY.uTime.value += dt;
    this.atmosphere.fillMountainSkyParams(SHARED_WATER_SKY);
    this.planetView.update(snapshot.camX, snapshot.camY, snapshot.camZ, snapshot.timeOfDay, dt);
    this.underwaterFx.update(snapshot, dt, this.atmosphere);
    this.atmosphere.updateFollow(snapshot.camX, snapshot.camY, snapshot.camZ, snapshot.timeHours, dt);
    this.waterRipples.update(snapshot, dt);
    if (!this.inWarmup) {
      this.lakeReflection.update(this.renderer, this.scene, this.camera, snapshot, budget, this.isMobile || this.isLowPreset || this.shadowQualitySetting === 'off');
    }
    this.waypointGuide.update(snapshot.x, snapshot.y, snapshot.z, this.activeWaypoint, this.waypointLineVisible, dt);

    this.renderer.toneMappingExposure = this.atmosphere.getExposure();
    this.postProcess.render(this.allowBloom, this.atmosphere.getBloomStrength());
  }

  public getStats(): RenderStats {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      chunksLoaded: this.chunkGroups.size
    };
  }

  public getEffectiveBudget(): number {
    const raw = this.fpsGuardEnabled ? this.governor.budget : 1.0;
    return this.isMobile ? Math.min(0.62, raw) : raw;
  }
  public setWaypointGuide(wp: WorldWaypoint | null, visible: boolean): void {
    this.activeWaypoint = wp;
    this.waypointLineVisible = visible;
  }


  public inspectEntity(snapshot: WorldSnapshot): string {
    return this.entityViews.inspectFocusedEntity(snapshot, this.camera);
  }

  public whenTexturesReady(onProgress?: (done: number, total: number) => void): Promise<void> {
    return this.textures.whenReady(onProgress);
  }

  public preloadModels(keys: readonly string[], onProgress?: (done: number, total: number, key: string) => void): Promise<void> {
    return this.entityViews.preloadModels(keys, onProgress);
  }

  public whenEntitiesReady(): Promise<void> {
    return this.entityViews.whenEntitiesReady();
  }

  public whenMountEntitiesReady(): Promise<void> {
    return this.entityViews.whenMountEntitiesReady();
  }

  public whenAmbientEntitiesReady(): Promise<void> {
    return this.entityViews.whenAmbientEntitiesReady();
  }

  public prewarmZoo(x: number, z: number, count: number, timeoutMs = 2400): Promise<void> {
    return this.entityViews.prewarmZoo(x, z, count, timeoutMs);
  }

  public async warmupShaders(snapshot: WorldSnapshot, onStep?: (pct: number, detail: string) => void): Promise<void> {
    this.inWarmup = true;
    this.entityViews.setWarmupMode(true);
    try {
      onStep?.(86, 'GPU Textures');
      initAllSceneTextures(this.renderer, this.scene, this.textures.getAllTextures());
      await runShaderWarmupSweep(
        snapshot,
        (s) => { this.shadowSyncFrame = 0; this.render(s, 0.016); },
        (t) => this.palette.setTimeOfDay(t),
        () => this.renderer.compile(this.scene, this.camera),
        onStep
      );
    } finally {
      this.entityViews.setWarmupMode(false);
      this.inWarmup = false;
      this.shadowSyncFrame = 0;
      this.render(snapshot, 0.016);
    }
  }

  private removeChunk(key: string): void {
    const queueIdx = this.buildQueue.findIndex((c) => c.key === key);
    if (queueIdx >= 0) this.buildQueue.splice(queueIdx, 1);
    const group = this.chunkGroups.get(key);
    if (!group) return;
    this.entityViews.onChunkRemoved(key);
    this.scene.remove(group);
    disposeChunkGroup(group);
    this.chunkGroups.delete(key);
    this.alpineMountain.markChunkVisibilityDirty();
  }

  private readonly onResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.atmosphere.onProjectionChanged();
    this.renderer.setSize(w, h);
    this.postProcess.setSize(w, h);
  };

  private readonly onOrientationResize = (): void => {
    this.onResize();
    window.setTimeout(this.onResize, 140);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onOrientationResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    for (const key of Array.from(this.chunkGroups.keys())) this.removeChunk(key);
    this.entityViews.dispose();
    this.alpineMountain.dispose();
    this.waypointGuide.dispose();
    this.underwaterFx.dispose();
    this.waterRipples.dispose();
    this.lakeReflection.dispose();
    this.planetView.dispose();
    this.postProcess.dispose();
    this.atmosphere.dispose();
    this.palette.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}