import * as THREE from 'three';
import type { GameSettings } from '../../core/GameSettingsDefaults.ts';
import type { ChunkModelData } from '../../model/world/ChunkDataBuilder.ts';
import type { WorldModel, WorldSnapshot } from '../../model/world/WorldModel.ts';
import { buildChunkGroup, disposeChunkGroup } from './ChunkMeshBuilder.ts';
import { createMaterialPalette, type MaterialPalette } from './MaterialPalette.ts';
import { EntityViewsManager } from './EntityViewsManager.ts';
import { PlanetGlobeView } from './PlanetGlobeView.ts';
import { PostProcessPipeline } from './PostProcessPipeline.ts';
import { createTexturePack, type TexturePack } from './TextureLibrary.ts';
import { SkyAtmosphere } from './SkyAtmosphere.ts';
import { CURVE_UNIFORMS } from './WorldCurveShader.ts';
import { TREE_WIND_UNIFORMS } from './TreeWindShader.ts';
import { runShaderWarmupSweep } from './ShaderWarmup.ts';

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
  private readonly planetView: PlanetGlobeView;
  private readonly entityViews: EntityViewsManager;
  private readonly chunkGroups = new Map<string, THREE.Group>();
  private readonly buildQueue: ChunkModelData[] = [];
  private readonly postProcess: PostProcessPipeline;
  private readonly projScreenMat = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly chunkSphere = new THREE.Sphere();
  private readonly tmpVec = new THREE.Vector3();
  private shadowSyncFrame = 0;
  private baseFov = 72;
  private baseFar = 460;
  private allowBloom = true;

  constructor(container: HTMLElement, world: WorldModel) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const dpr = Math.min(window.devicePixelRatio || 1, 1.0);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.15, 650);
    this.camera.rotation.order = 'YXZ';

    this.textures = createTexturePack(this.renderer.capabilities.getMaxAnisotropy());
    this.palette = createMaterialPalette(this.textures);
    this.atmosphere = new SkyAtmosphere(this.scene, this.renderer, this.camera);
    const coreMats = [
      this.palette.terrain, this.palette.treeTrunk,
      this.palette.treeLeaf, this.palette.lampPole, this.palette.lampBulb
    ];
    for (const mat of coreMats) this.atmosphere.registerMaterial(mat);
    this.planetView = new PlanetGlobeView(this.scene);
    this.atmosphere.registerObjectMaterials(this.scene);
    this.entityViews = new EntityViewsManager(this.scene, (obj) => this.atmosphere.registerObjectMaterials(obj));
    this.postProcess = new PostProcessPipeline(this.renderer, this.scene, this.camera);
    this.postProcess.setPixelRatio(dpr);

    world.events.on('chunk:added', (data) => this.buildQueue.push(data));
    world.events.on('chunk:removed', (key) => this.removeChunk(key));
    world.events.on('time:changed', (time) => this.palette.setTimeOfDay(time));

    window.addEventListener('resize', this.onResize);
  }

  public applySettings(settings: GameSettings): void {
    const baseDpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const finalDpr = Math.max(0.5, baseDpr * settings.dprScale);
    this.renderer.setPixelRatio(finalDpr);
    this.postProcess.setPixelRatio(finalDpr);
    this.baseFov = settings.fov;
    this.baseFar = settings.viewDistance;
    this.allowBloom = settings.bloomEnabled;
    this.renderer.shadowMap.enabled = settings.shadowQuality !== 'off';
    this.renderer.shadowMap.needsUpdate = true;
    this.atmosphere.setShadowQuality(settings.shadowQuality);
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
      this.entityViews.onChunkAdded(chunk.key, chunk.trees);
      built++;
    }
  }

  public render(snapshot: WorldSnapshot, dt = 0.016): void {
    this.flushBuildQueue(1);
    CURVE_UNIFORMS.uCamPos.value.set(snapshot.camX, snapshot.camY, snapshot.camZ);
    TREE_WIND_UNIFORMS.uTreeTime.value += dt;

    const targetFar = Math.max(this.baseFar, this.baseFar + snapshot.camY * 4.5);
    const targetFov =
      snapshot.mountKind === 'car'
        ? Math.min(this.baseFov + 10, this.baseFov - 2 + snapshot.speed * 0.28)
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

    this.entityViews.sync(snapshot, dt, this.frustum);
    if (this.shadowSyncFrame++ % 6 === 0) {
      for (const grp of this.chunkGroups.values()) {
        const t = grp.children[0];
        const dSq = t ? (t.position.x - snapshot.camX) ** 2 + (t.position.z - snapshot.camZ) ** 2 : 0;
        const inFrustum = !t || dSq <= 7225 || this.frustum.intersectsSphere(this.chunkSphere.set(this.tmpVec.set(t.position.x, 12, t.position.z), 115));
        grp.visible = snapshot.camY > 40 || (dSq <= 67600 && inFrustum);
        const want = dSq <= 3600;
        if (grp.userData.shadowsOn !== want) {
          grp.userData.shadowsOn = want;
          grp.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.castShadow = want; });
        }
      }
    }
    this.planetView.update(snapshot.camX, snapshot.camY, snapshot.camZ, snapshot.timeOfDay, dt);
    this.atmosphere.updateFollow(snapshot.camX, snapshot.camY, snapshot.camZ, snapshot.timeHours, dt);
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

  public prewarmZoo(x: number, z: number, count: number, timeoutMs = 2400): Promise<void> {
    return this.entityViews.prewarmZoo(x, z, count, timeoutMs);
  }

  public async warmupShaders(snapshot: WorldSnapshot, onStep?: (pct: number, detail: string) => void): Promise<void> {
    await runShaderWarmupSweep(
      snapshot,
      (s) => {
        this.shadowSyncFrame = 0;
        this.render(s, 0.016);
      },
      (t) => this.palette.setTimeOfDay(t),
      () => this.renderer.compile(this.scene, this.camera),
      onStep
    );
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
  }

  private readonly onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.atmosphere.onProjectionChanged();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.postProcess.setSize(window.innerWidth, window.innerHeight);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    for (const key of Array.from(this.chunkGroups.keys())) this.removeChunk(key);
    this.entityViews.dispose();
    this.planetView.dispose();
    this.postProcess.dispose();
    this.atmosphere.dispose();
    this.palette.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}