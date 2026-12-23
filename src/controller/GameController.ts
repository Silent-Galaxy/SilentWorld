import { isMobileDevice, type GameSettings } from '../core/GameSettingsDefaults.ts';
import { loadGameSettings, resetAllGameSettings, saveGameSettings } from '../core/GameSettingsStore.ts';
import { LanguageManager } from '../language/LanguageManager.ts';
import { WorldModel } from '../model/world/WorldModel.ts';
import { ExplorerAudio } from '../view/audio/ExplorerAudio.ts';
import { VehicleAudio } from '../view/audio/VehicleAudio.ts';
import { sampleWaterAt } from '../model/world/WaterZones.ts';
import { SceneManager } from '../view/three/SceneManager.ts';
import type { SpaceMarkerProjection } from '../view/three/SpaceSystemVisuals.ts';
import { LoadingOverlay } from '../view/ui/LoadingOverlay.ts';
import { WorldHud } from '../view/ui/WorldHud.ts';
import { MobileFullscreenController } from '../view/ui/MobileFullscreenHelper.ts';
import { runGameBootSequence } from './GameBootLoader.ts';
import { GameUiPanels } from './GameUiPanels.ts';
import { InputController } from './InputController.ts';

const FIXED_DT = 1 / 60;

export class GameController {
  private readonly world: WorldModel;
  private readonly sceneMgr: SceneManager;
  private readonly hud: WorldHud;
  private readonly langMgr: LanguageManager;
  private readonly audio: VehicleAudio;
  private readonly explorerAudio: ExplorerAudio;
  private readonly input: InputController;
  private readonly panels: GameUiPanels;
  private readonly loadingOverlay: LoadingOverlay;
  private settings: GameSettings;
  private readonly mobileFs: MobileFullscreenController;
  private readonly isMobile = isMobileDevice();
  private booted = false;
  private pagePaused = false;
  private rafId = 0;
  private lastTimeMs = 0;
  private lastRenderMs = 0;
  private lastSettingsMs = 0;
  private accumulator = 0;
  private fpsFrames = 0;
  private fpsTimerMs = 0;
  private currentFps = 60;
  private readonly studioMode: boolean;
  private readonly creatorHitPos = { x: 0, y: 0, z: 0 };
  private creatorHoverValid = false;
  private readonly spaceMarkersScratch: SpaceMarkerProjection[] = [];

  constructor(container: HTMLElement, options?: { studioMode?: boolean }) {
    this.studioMode = Boolean(options?.studioMode);
    this.langMgr = new LanguageManager();
    this.world = new WorldModel(this.studioMode);
    this.sceneMgr = new SceneManager(container, this.world);
    this.hud = new WorldHud(container, {
      onOpenHandling: () => this.panels.toggleHandling(),
      onOpenSpawner: () => this.panels.toggleSpawner(),
      onOpenSettings: () => this.panels.toggleSettings(),
      onCycleTime: () => this.world.cycleTimeOfDay(),
      onToggleCamera: () => this.world.toggleCameraView(),
      onCopyCoords: () => this.copyCurrentCoords(),
      onOpenMap: () => this.panels.toggleMap(),
      onOpenCreator: () => this.panels.toggleCreator(),
      onToggleFullscreen: () => this.mobileFs.toggleFullscreen()

    });
    this.audio = new VehicleAudio();
    this.explorerAudio = new ExplorerAudio();
    this.settings = loadGameSettings();

    this.input = new InputController(this.sceneMgr.renderer.domElement, {
      onToggleFly: () => this.world.toggleFly(),
      onCycleTime: () => this.world.cycleTimeOfDay(),
      onCopyCoords: () => this.copyCurrentCoords(),
      onInspectEntity: () => this.copyEntitySpec(),
      onToggleLang: () => { this.langMgr.toggle(); this.mobileFs.syncBanner(); },
      onEnterExit: () => this.panels.handleEnterExit(),
      onToggleLights: () => this.world.toggleHeadlights(),
      onResetVehicle: () => this.world.resetActiveVehicle(),
      onToggleHandling: () => this.panels.toggleHandling(),
      onToggleSpawner: () => this.panels.toggleSpawner(),
      onToggleCamera: () => this.world.toggleCameraView(),
      onToggleSettings: () => this.panels.toggleSettings(),
      onToggleMap: () => this.panels.toggleMap(),
      onToggleCreator: () => this.panels.toggleCreator(),
      onCreatorWheel: (deltaY, shiftKey) => {
        if (shiftKey) this.panels.adjustCreatorBrushRadius(deltaY < 0 ? 4 : -4);
        else this.world.adjustCreatorZoom(deltaY);
      },
      onToggleSpaceView: () => this.panels.toggleSpaceOrbit(),
      onAdjustBrushRadius: (d) => this.panels.adjustCreatorBrushRadius(d),
      onCreatorPointerDown: (cx, cy, btn) => {
        if (btn !== 0) return;
        if (this.world.isSpaceView()) {
          const hitPlanetId = this.sceneMgr.pickOrbitalPlanet(cx, cy);
          if (hitPlanetId) {
            if (hitPlanetId === this.world.getFocusedSpacePlanetId()) {
              this.world.switchPlanet(hitPlanetId);
              this.panels.syncCreatorUi();
              this.hud.showCopiedToast(this.langMgr.lang === 'fa' ? 'فرود روی سیاره ✓' : 'Landed on planet ✓');
            } else {
              this.world.focusPlanetInSpace(hitPlanetId);
              this.panels.syncCreatorUi();
            }
            return;
          }
        }
        if (this.sceneMgr.pickCreatorTerrain(cx, cy, this.creatorHitPos)) {
          this.creatorHoverValid = true;
          const wasCopy = this.panels.getCreatorBrushRadius();
          if (this.panels.beginCreatorStroke(this.creatorHitPos.x, this.creatorHitPos.y, this.creatorHitPos.z)) {
            this.sceneMgr.flushBuildQueue(16);
          }
          void wasCopy;
        }
      },
      onCreatorPointerMove: (cx, cy) => {
        this.creatorHoverValid = this.sceneMgr.pickCreatorTerrain(cx, cy, this.creatorHitPos);
        if (this.creatorHoverValid && this.panels.isCreatorStroking()) {
          this.panels.moveCreatorStroke(this.creatorHitPos.x, this.creatorHitPos.z);
          this.sceneMgr.flushBuildQueue(12);
        }
      },
      onCreatorPointerUp: () => {
        this.panels.endCreatorStroke();
        this.sceneMgr.flushBuildQueue(16);
      },

      onLookDelta: (dy, dp) => this.world.applyLookDelta(dy, dp),
      onUserGesture: () => {
        this.audio.unlock();
        this.explorerAudio.unlock();
      },
      onPointerLockChange: (locked) => this.hud.setPointerLocked(locked)
    });

    this.panels = new GameUiPanels(
      container, this.langMgr, this.world, this.hud, this.input, this.settings,
      (next) => this.applyAllSettings(next),
      () => {
        const def = resetAllGameSettings();
        this.applyAllSettings(def);
        this.hud.showCopiedToast(this.langMgr.t.settingsResetToast);
        return def;
      },
      (wp, visible) => this.sceneMgr.setWaypointGuide(wp, visible)
    );
    this.applyAllSettings(this.settings, false);
    this.loadingOverlay = new LoadingOverlay(container, this.langMgr);
    this.mobileFs = new MobileFullscreenController(container, this.langMgr);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public start(): void {
    void this.bootAndStart();
  }

  private async bootAndStart(): Promise<void> {
    await runGameBootSequence(this.world, this.sceneMgr, this.loadingOverlay, this.langMgr, this.panels.savedSkinId);
    this.booted = true;
    this.loadingOverlay.dismiss();
    this.lastTimeMs = performance.now();
    this.fpsTimerMs = this.lastTimeMs;
    if (this.studioMode) this.panels.toggleCreator(true);
    if (!document.hidden) this.rafId = requestAnimationFrame(this.loop);
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.pagePaused = true;
      cancelAnimationFrame(this.rafId);
      return;
    }
    this.pagePaused = false;
    this.lastTimeMs = performance.now();
    this.lastRenderMs = 0;
    this.fpsTimerMs = this.lastTimeMs;
    this.fpsFrames = 0;
    this.accumulator = 0;
    if (this.booted) this.rafId = requestAnimationFrame(this.loop);
  };

  private readonly loop = (nowMs: number): void => {
    if (this.pagePaused) return;
    const modalCool = this.isMobile && this.panels.isModalOpen() && nowMs - this.lastSettingsMs > 400;
    const capFps = modalCool ? 4 : this.settings.targetFps;
    if (capFps > 0 && this.lastRenderMs > 0 && nowMs - this.lastRenderMs < 1000 / capFps - 2.0) {
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    const frameDt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    this.lastRenderMs = nowMs;
    const maxAcc = modalCool ? FIXED_DT : this.isMobile ? FIXED_DT * 2 : FIXED_DT * 3;
    this.accumulator = Math.min(this.accumulator + frameDt, maxAcc);
    const currentInput = this.input.sample();
    this.world.setCrowdBudget(this.sceneMgr.getEffectiveBudget());
    while (this.accumulator >= FIXED_DT) {
      const nextAcc = this.accumulator - FIXED_DT;
      this.world.tick(currentInput, FIXED_DT, nextAcc < FIXED_DT);
      this.accumulator = nextAcc;
    }
    if (this.panels.tickCreatorHold(frameDt, this.creatorHitPos.x, this.creatorHitPos.z, this.creatorHoverValid)) {
      this.sceneMgr.flushBuildQueue(12);
    }
    const snap = this.world.getSnapshot();
    const brushShowing = this.panels.isCreatorBrushActive() && this.creatorHoverValid && !this.world.isSpaceView();
    this.sceneMgr.setStudioGrid(this.panels.isStudioGridActive());
    this.sceneMgr.setSpacePreview(this.panels.getSpacePreviewPlacement());
    this.sceneMgr.syncCreatorGizmo(
      brushShowing,
      this.creatorHitPos.x,
      this.creatorHitPos.y,
      this.creatorHitPos.z,
      this.panels.getCreatorBrushRadius(),
      this.panels.getCreatorBrushColor(),
      snap.camX,
      snap.camZ
    );
    const hoverWaterD = this.creatorHoverValid
      ? sampleWaterAt(this.creatorHitPos.x, this.creatorHitPos.z, this.creatorHitPos.y).depth
      : 0;
    this.panels.updateCreatorCursor(this.creatorHoverValid, this.creatorHitPos.x, this.creatorHitPos.y, this.creatorHitPos.z, hoverWaterD);
    this.sceneMgr.render(snap, frameDt);
    if (snap.spaceView && this.panels.isCreatorOpen()) {
      this.sceneMgr.projectSpaceMarkers(snap.allPlanets, snap.activePlanetId, snap.focusedSpacePlanetId, snap.defaultStudioPlanetId, snap.camX, snap.camY, snap.camZ, this.spaceMarkersScratch);
      this.panels.updateSpaceMarkers(this.spaceMarkersScratch, snap.focusedSpacePlanetId, true);
    } else {
      this.panels.updateSpaceMarkers(this.spaceMarkersScratch, snap.focusedSpacePlanetId, false);
    }
    this.audio.update(snap);
    this.explorerAudio.update(snap);
    this.fpsFrames++;
    if (nowMs - this.fpsTimerMs >= 500) {
      this.currentFps = Math.round((this.fpsFrames * 1000) / (nowMs - this.fpsTimerMs));
      this.fpsFrames = 0;
      this.fpsTimerMs = nowMs;
    }
    this.hud.update(snap, this.sceneMgr.getStats(), this.currentFps, this.langMgr);
    this.panels.update(snap);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private applyAllSettings(next: GameSettings, persist = true): void {
    this.settings = next;
    this.lastSettingsMs = performance.now();
    this.lastRenderMs = 0;
    if (persist) saveGameSettings(next);
    this.world.setChunkStreamRadius(next.chunkRadius);
    this.world.setTimeSpeedMultiplier(next.timeSpeed);
    this.sceneMgr.applySettings(next);
    this.audio.setVolume(next.masterVolume, next.audioEnabled);
    this.explorerAudio.setVolume(next.masterVolume, next.audioEnabled);
    this.panels.applySettings(next);
  }

  private copyCurrentCoords(): void {
    const snap = this.world.getSnapshot();
    const text = JSON.stringify({
      pos: [Number(snap.x.toFixed(2)), Number(snap.y.toFixed(2)), Number(snap.z.toFixed(2))],
      yaw: Number(snap.explorerYaw.toFixed(2)),
      zone: snap.zoneId ?? 'wilds',
      surface: snap.surface
    });
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => undefined);
    }
    this.hud.showCopiedToast(this.langMgr.t.copiedToast);
  }

  private copyEntitySpec(): void {
    const json = this.sceneMgr.inspectEntity(this.world.getSnapshot());
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).catch(() => undefined);
    }
    this.hud.showCopiedToast(this.langMgr.t.entityInspected);
  }

  public dispose(): void {
    if (this.booted) cancelAnimationFrame(this.rafId);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.panels.dispose();
    this.mobileFs.dispose();
    this.input.dispose();
    this.sceneMgr.dispose();
    this.audio.dispose();
    this.explorerAudio.dispose();
  }
}