import type { GameSettings } from '../core/GameSettingsDefaults.ts';
import type { LanguageManager } from '../language/LanguageManager.ts';
import { IRANIAN_CAR_PRESETS } from '../model/entities/vehicle/IranianCarPresets.ts';
import type { CarPresetId } from '../model/entities/vehicle/VehicleTypes.ts';
import type { PlayerSkinId } from '../model/world/data/WardrobeConfig.ts';
import type { WorldModel, WorldSnapshot } from '../model/world/WorldModel.ts';
import type { WorldWaypoint } from '../model/world/WorldMapPois.ts';
import { WorldMapPanel } from '../view/ui/WorldMapPanel.ts';
import { invalidateMapTopoCache, invalidateMapTopoRect } from '../view/ui/WorldMapTopoCache.ts';
import { getActiveWaterStyle } from '../model/creator/CreatorWorldState.ts';
import type { PlanetSpacePlacement } from '../model/creator/WorldOverrideOps.ts';
import type { SpaceMarkerProjection } from '../view/three/SpaceSystemVisuals.ts';
import { CreatorPanel } from '../view/ui/CreatorPanel.ts';
import { CreatorDockView } from '../view/ui/CreatorDockView.ts';
import { SpaceNavigatorOverlay } from '../view/ui/SpaceNavigatorOverlay.ts';
import { CreatorBrushSession } from './CreatorBrushSession.ts';

import { HandlingPanel } from '../view/ui/HandlingPanel.ts';
import { SettingsPanel } from '../view/ui/SettingsPanel.ts';
import { SpawnerPanel } from '../view/ui/SpawnerPanel.ts';
import { TouchControlsOverlay } from '../view/ui/TouchControlsOverlay.ts';
import { WardrobePanel } from '../view/ui/WardrobePanel.ts';
import type { WorldHud } from '../view/ui/WorldHud.ts';
import type { InputController } from './InputController.ts';

export class GameUiPanels {
  public readonly savedSkinId: PlayerSkinId;
  private settings: GameSettings;
  private readonly handlingPanel: HandlingPanel;
  private readonly wardrobePanel: WardrobePanel;
  private readonly spawnerPanel: SpawnerPanel;
  private readonly settingsPanel: SettingsPanel;
  private readonly touchOverlay: TouchControlsOverlay;
  private readonly worldMapPanel: WorldMapPanel;
  private readonly creatorPanel: CreatorPanel;
  private readonly creatorDock: CreatorDockView;
  private readonly spaceOverlay: SpaceNavigatorOverlay;
  private readonly brushSession: CreatorBrushSession;
  private studioGridOn = true;
  private lastHoverGroundY: number | null = null;
  private spacePreviewCfg: (PlanetSpacePlacement & { skyHex: string }) | null = null;


  constructor(
    container: HTMLElement,
    langMgr: LanguageManager,
    private readonly world: WorldModel,
    private readonly hud: WorldHud,
    private readonly input: InputController,
    initialSettings: GameSettings,
    onApplySettings: (next: GameSettings) => void,
    onResetSettings: () => GameSettings,
    onWaypointChange: (wp: WorldWaypoint | null, lineVisible: boolean) => void
  ) {
    this.worldMapPanel = new WorldMapPanel(container, langMgr, { onToggleFly: () => world.toggleFly(), onTeleport: (x, z) => { world.teleportTo(x, z); hud.showCopiedToast(langMgr.t.mapTeleportToast); }, onWaypointChange });
    world.events.on('terrain:dirty', (r) => invalidateMapTopoRect(r.minX, r.minZ, r.maxX, r.maxZ));
    world.events.on('terrain:reset', () => invalidateMapTopoCache());
    this.creatorPanel = new CreatorPanel(container, langMgr, {
      onToolChange: () => {
        input.setCreatorMode(this.creatorPanel.isOpen(), this.creatorPanel.isBrushActive() || world.isSpaceView());
        this.syncCreatorUi();
      },
      onSaveNow: () => {
        world.creator.saveNow();
        hud.showCopiedToast(langMgr.lang === 'fa' ? 'دنیا ذخیره شد ✓' : 'World Saved ✓');
      },
      onImportJson: (raw) => {
        if (world.creator.importBundleJson(raw)) {
          world.applyPlanetSettingsAndReload();
          this.syncCreatorUi();
          hud.showCopiedToast(langMgr.lang === 'fa' ? 'فایل بارگذاری شد ✓' : 'World Loaded ✓');
        }
      },
      onClearTerrain: () => {
        const ok = world.resetActivePlanetEdits(false);
        this.syncCreatorUi();
        hud.showCopiedToast(ok
          ? (langMgr.lang === 'fa' ? 'ویرایش‌های قلم پاکسازی شد ✓' : 'Brush edits cleared ✓')
          : (langMgr.lang === 'fa' ? 'ویرایشی برای پاکسازی وجود ندارد' : 'No edits to clear'));
      },
      onClearFlat: () => {
        const ok = world.resetActivePlanetEdits(true);
        this.syncCreatorUi();
        hud.showCopiedToast(ok
          ? (langMgr.lang === 'fa' ? 'سیاره کاملاً صاف و پاک شد ✓' : 'Planet wiped flat ✓')
          : (langMgr.lang === 'fa' ? 'سیاره از قبل صاف و خالی است' : 'Planet already flat'));
      },
      onClearWater: () => {
        const ok = world.clearActiveWater();
        this.syncCreatorUi();
        hud.showCopiedToast(ok
          ? (langMgr.lang === 'fa' ? 'کل آب سیاره تخلیه شد ✓' : 'All water drained ✓')
          : (langMgr.lang === 'fa' ? 'آبی در این سیاره وجود ندارد' : 'No water to clear'));
      },
      onClearTrees: () => {
        const ok = world.clearActiveFoliage();
        this.syncCreatorUi();
        hud.showCopiedToast(ok
          ? (langMgr.lang === 'fa' ? 'درخت‌های سیاره حذف شدند ✓' : 'All trees cleared ✓')
          : (langMgr.lang === 'fa' ? 'درختی برای حذف وجود ندارد' : 'No trees to clear'));
      },
      onDeletePlanet: (id) => {
        if (world.deleteCustomPlanet(id)) {
          this.syncCreatorUi();
          hud.showCopiedToast(langMgr.lang === 'fa' ? 'سیاره حذف شد ✓' : 'Planet deleted ✓');
        }
      },
      onSetDefaultPlanet: (id) => {
        if (world.setDefaultStudioPlanet(id)) {
          this.syncCreatorUi();
          hud.showCopiedToast(langMgr.lang === 'fa' ? '⭐ به‌عنوان سیاره پیش‌فرض استودیو تنظیم شد' : '⭐ Set as Studio default planet');
        }
      },
      onBringEarthTerrain: () => {
        const res = world.importEarthTerrainToPlanet();
        this.syncCreatorUi();
        hud.showCopiedToast(res.createdClone
          ? (langMgr.lang === 'fa' ? '🌍 کپی زمین مپ اصلی با نام Earth Sandbox ساخته شد (اصلی دست‌نخورده) ✓' : '🌍 Created Earth Sandbox clone ✓')
          : (langMgr.lang === 'fa' ? '🌍 زمین مپ اصلی روی این سیاره بارگذاری شد (قابل ویرایش و پاکسازی) ✓' : '🌍 Earth terrain loaded here ✓'));
      },
      onCloneActivePlanet: () => {
        const copy = world.clonePlanetInSpace(world.creator.getActivePlanet().id);
        this.syncCreatorUi();
        if (copy) hud.showCopiedToast(langMgr.lang === 'fa' ? `📋 کپی سیاره «${copy.name}» ساخته شد ✓` : `📋 Cloned "${copy.name}" ✓`);
      },
      onGravityChange: (g) => { world.setPlanetGravity(g); this.syncCreatorUi(); },
      onSurfacePresetChange: (preset) => {
        if (world.setPlanetSurfacePreset(preset)) {
          this.syncCreatorUi();
          hud.showCopiedToast(langMgr.lang === 'fa' ? 'سطح سیاره بازسازی شد ✓' : 'Surface rebuilt ✓');
        }
      },
      onSelectPlanet: (id) => {
        world.switchPlanet(id);
        this.syncCreatorUi();
        hud.showCopiedToast(langMgr.lang === 'fa' ? 'ورود به سطح سیاره ✓' : 'Entered planet ✓');
      },
      onFocusPlanet: (id) => {
        world.focusPlanetInSpace(id);
        input.setCreatorMode(this.creatorPanel.isOpen(), true);
        this.syncCreatorUi();
      },
      onAddPlanet: (name, hex, distM, globeRad, preset) => {
        const p = world.addPlanetInSpace(name, hex, world.creator.getActivePlanet().gravityY, true, distM, globeRad, preset);
        world.switchPlanet(p.id);
        this.syncCreatorUi();
        hud.showCopiedToast(langMgr.lang === 'fa' ? `سیاره ${p.name} ساخته و باز شد ✓` : `${p.name} created ✓`);
      },
      onPreviewConfigChange: (distM, globeRad, skyHex, show) => {
        this.spacePreviewCfg = show ? { ...world.creator.previewOrbitSlot(distM, globeRad), skyHex } : null;
      },
      onWaterStyleChange: (patch) => {
        world.setWaterStyle(patch);
        this.syncCreatorUi();
      },
      onPickGroundY: () => this.lastHoverGroundY,
      onApplyAiOps: (raw, force = false) => {
        if (!raw.trim()) {
          this.creatorPanel.aiBox.showError(langMgr.lang === 'fa' ? '⚠️ کادر خالی است — اول JSON خروجی AI را پیست کنید' : '⚠️ Empty box — paste AI JSON first');
          return;
        }
        const res = world.applyAiOpsJson(raw, force);
        if (res.askResultJson) {
          this.creatorPanel.aiBox.showAskResponse(res.askResultJson);
          hud.showCopiedToast(langMgr.lang === 'fa'
            ? '📋 دیتای Ask آماده و کپی شد — در چت AI پیست کنید ✓'
            : '📋 Ask context copied — paste into AI chat ✓');
          return;
        }
        if (res.duplicate) {
          this.creatorPanel.aiBox.showDuplicateWarning();
          hud.showCopiedToast(langMgr.lang === 'fa' ? '⚠️ این دستور قبلاً اجرا شده است!' : '⚠️ Already applied on this planet!');
          return;
        }
        this.syncCreatorUi();
        if (res.aiFixPrompt) {
          this.creatorPanel.aiBox.showFixReport(res.errorText ?? 'Error', res.aiFixPrompt, res.ok);
          hud.showCopiedToast(langMgr.lang === 'fa' ? '🩹 خطای دقیق استخراج و کپی شد!' : '🩹 Exact error report copied!');
        } else if (res.ok) {
          this.creatorPanel.aiBox.showApplied(res.count, res.summary ?? '', res.teleportedTo);
          const tpTxt = res.teleportedTo ? ` 📍 (${res.teleportedTo[0]}, ${res.teleportedTo[1]})` : '';
          hud.showCopiedToast(langMgr.lang === 'fa' ? `${res.count} دستور AI اعمال شد${tpTxt} ✓` : `Applied ${res.count} AI ops${tpTxt} ✓`);
        } else {
          this.creatorPanel.aiBox.showError(res.errorText);
          hud.showCopiedToast(langMgr.lang === 'fa' ? 'دستور AI خطا داشت' : 'AI Ops error');
        }
      },
      onToggleSpace: () => this.toggleSpaceOrbit(),
      onExportJson: () => {
        const blob = new Blob([world.creator.exportBundleJson()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `silentworld-studio-save.json`;
        a.click();
        URL.revokeObjectURL(url);
      },
      onCopyAiSummary: () => {
        const prompt = world.creator.exportAiSummary();
        this.creatorPanel.aiBox.showWaitingForAi(prompt, langMgr.lang === 'fa' ? '🤖 Magic Prompt (کپی و در چت AI پیست کنید):' : '🤖 Magic Prompt (Copy into AI chat):');
        hud.showCopiedToast(langMgr.lang === 'fa'
          ? '🤖 Magic Prompt کپی شد (منتظر پاسخ AI...)'
          : '🤖 Magic Prompt copied (waiting for AI...)');
      },
      onCopyState: () => {
        const snap = world.getSnapshot();
        const st = world.creator.exportWorldStateSummary({
          x: snap.x, y: snap.y, z: snap.z,
          yaw: snap.explorerYaw, surface: snap.surface, zoneId: snap.zoneId
        }, snap.timeHours);
        this.creatorPanel.aiBox.showOutput(
          langMgr.lang === 'fa' ? '📊 وضعیت فعلی مپ (JSON فشرده):' : '📊 Compact Map State:',
          st,
          'waiting',
          langMgr.lang === 'fa' ? '⏳ وضعیت مپ کپی شد — در ادامه چت AI پیست کنید و منتظر پاسخ بمانید' : '⏳ Map state copied — paste into AI chat'
        );
        hud.showCopiedToast(langMgr.t.copiedToast);
      },
      onShowToast: (msg) => hud.showCopiedToast(msg),
      onClose: () => this.toggleCreator(false)
    });
    this.creatorDock = new CreatorDockView(container, langMgr, {
      onSelectTool: (tool) => this.creatorPanel.setTool(tool),
      onTogglePlaytest: () => {
        const nextDetached = !world.isCreatorDetached();
        world.setCreatorDetached(nextDetached);
        input.setCreatorMode(this.creatorPanel.isOpen(), this.creatorPanel.isBrushActive() || world.isSpaceView());
        this.syncCreatorUi();
      },
      onToggleSpace: () => this.toggleSpaceOrbit(),
      onToggleGrid: () => {
        this.studioGridOn = !this.studioGridOn;
        this.syncCreatorUi();
      },
      onOpenMap: () => this.worldMapPanel.setOpen(true, this.world.getSnapshot()),
      onOpenDetails: () => this.spawnerPanel.setOpen(!this.spawnerPanel.isOpen()),
      onUndo: () => { world.undoCreator(); this.syncCreatorUi(); },
      onRedo: () => { world.redoCreator(); this.syncCreatorUi(); },
      onSaveNow: () => {
        world.creator.saveNow();
        hud.showCopiedToast(langMgr.lang === 'fa' ? 'دنیا ذخیره شد ✓' : 'World Saved ✓');
      },
      onClose: () => this.toggleCreator(false)
    });
    this.spaceOverlay = new SpaceNavigatorOverlay(container, langMgr, {
      onFocusPlanet: (id) => {
        world.focusPlanetInSpace(id);
        this.syncCreatorUi();
      },
      onEnterPlanet: (id) => {
        world.switchPlanet(id);
        input.setCreatorMode(this.creatorPanel.isOpen(), this.creatorPanel.isBrushActive());
        this.syncCreatorUi();
        hud.showCopiedToast(langMgr.lang === 'fa' ? 'فرود روی سیاره ✓' : 'Landed on planet ✓');
      },
      onClonePlanet: (id) => {
        const copy = world.clonePlanetInSpace(id);
        this.syncCreatorUi();
        if (copy) hud.showCopiedToast(langMgr.lang === 'fa' ? `📋 کپی سیاره «${copy.name}» ساخته شد ✓` : `📋 Cloned "${copy.name}" ✓`);
      },
      onEarthTerrain: (id) => {
        const res = world.importEarthTerrainToPlanet(id);
        this.syncCreatorUi();
        hud.showCopiedToast(res.createdClone
          ? (langMgr.lang === 'fa' ? '🌍 کلون زمین Earth در فضا ساخته شد ✓' : '🌍 Earth Sandbox created ✓')
          : (langMgr.lang === 'fa' ? '🌍 زمین مپ اصلی روی سیاره فوکوس‌شده قرار گرفت ✓' : '🌍 Earth terrain applied ✓'));
      },
      onWipeFlat: (id) => {
        const ok = world.resetActivePlanetEdits(true, id);
        this.syncCreatorUi();
        hud.showCopiedToast(ok ? (langMgr.lang === 'fa' ? '🧹 سیاره صاف و پاک شد ✓' : '🧹 Planet wiped flat ✓') : (langMgr.lang === 'fa' ? 'سیاره از قبل صاف است' : 'Already flat'));
      },
      onClearEdits: (id) => {
        const ok = world.resetActivePlanetEdits(false, id);
        this.syncCreatorUi();
        hud.showCopiedToast(ok ? (langMgr.lang === 'fa' ? '↩️ ویرایش‌های سیاره پاک شد ✓' : '↩️ Edits cleared ✓') : (langMgr.lang === 'fa' ? 'ویرایشی وجود ندارد' : 'Nothing to clear'));
      },
      onClearWater: (id) => {
        const ok = world.clearWaterOnPlanet(id);
        this.syncCreatorUi();
        hud.showCopiedToast(ok ? (langMgr.lang === 'fa' ? '💧 آب سیاره تخلیه شد ✓' : '💧 Water cleared ✓') : (langMgr.lang === 'fa' ? 'آبی وجود ندارد' : 'No water'));
      },
      onSetDefault: (id) => {
        if (world.setDefaultStudioPlanet(id)) {
          this.syncCreatorUi();
          hud.showCopiedToast(langMgr.lang === 'fa' ? '⭐ پیش‌فرض استودیو تنظیم شد ✓' : '⭐ Studio default updated ✓');
        }
      },
      onDeletePlanet: (id) => {
        if (world.deleteCustomPlanet(id)) {
          this.syncCreatorUi();
          hud.showCopiedToast(langMgr.lang === 'fa' ? '🗑️ سیاره حذف شد ✓' : '🗑️ Planet deleted ✓');
        }
      }
    });
    this.brushSession = new CreatorBrushSession(world, this.creatorPanel, () => this.syncCreatorUi());

    this.settings = initialSettings;
    this.handlingPanel = new HandlingPanel(container, langMgr, {
      onChange: (presetId, patch) => world.updatePresetHandling(presetId, patch),
      onApplyProfile: (presetId, profileId) => world.applyBuiltInProfile(presetId, profileId),
      onReset: () => world.resetActiveHandling(),
      onCopy: (cfg) => {
        void navigator.clipboard?.writeText(JSON.stringify(cfg, null, 2)).catch(() => undefined);
        hud.showCopiedToast(langMgr.t.handlingCopied);
      },
      onClose: () => this.handlingPanel.setOpen(false, null, null)
    });

    this.wardrobePanel = new WardrobePanel(container, langMgr, {
      onSelectSkin: (skinId) => {
        world.setPlayerSkin(skinId);
        hud.showCopiedToast(langMgr.t.wardrobeSaved);
      },
      onClose: () => this.wardrobePanel.setOpen(false, world.getSnapshot().playerSkinId)
    });
    this.savedSkinId = this.wardrobePanel.loadSavedSkin();
    world.setPlayerSkin(this.savedSkinId);

    this.spawnerPanel = new SpawnerPanel(container, langMgr, {
      getSpawns: () => world.getCustomSpawns(),
      onSpawnVehicle: (presetId) => {
        world.spawnVehicleInFront(presetId);
        hud.showCopiedToast(langMgr.t.spawnerAddedToast);
      },
      onRemoveVehicle: (id) => world.removeCustomVehicle(id),
      onSummonHorse: () => {
        world.summonHorseInFront();
        hud.showCopiedToast(langMgr.t.spawnerAddedToast);
      },
      onSpawnAnimal: (kind) => {
        world.spawnAnimalInFront(kind);
        hud.showCopiedToast(langMgr.t.spawnerAddedToast);
      },
      onRemoveAnimal: (id) => world.removeCustomAnimal(id),
      onClearAll: () => world.clearCustomSpawns()
    });

    for (const presetId of Object.keys(IRANIAN_CAR_PRESETS) as CarPresetId[]) {
      const saved = this.handlingPanel.loadSavedHandling(presetId);
      if (saved) world.updatePresetHandling(presetId, saved);
    }

    this.settingsPanel = new SettingsPanel(container, langMgr, initialSettings, {
      onUpdate: onApplySettings,
      onResetAll: onResetSettings,
      onSetTimeHours: (h) => world.setTimeHours(h),
      onKeybindCapture: (cap) => input.setKeybindCapture(cap),
      onEnterLayoutEditor: () => {
        input.setLayoutEditing(true);
        this.touchOverlay.setLayoutEditing(true);
      },
      onClose: () => undefined
    });

    this.touchOverlay = new TouchControlsOverlay(container, langMgr, initialSettings, {
      onTouchInput: (patch) => input.setTouchInput(patch),
      onLookDelta: (dx, dy) => input.pushLookDelta(dx, dy),
      onAction: (id) => {
        if (id === 'interact') this.handleEnterExit();
        else if (id === 'camera') world.toggleCameraView();
        else if (id === 'fly') world.toggleFly();
        else if (id === 'lights') world.toggleHeadlights();
      },
      onSaveLayout: (touchLayout, touchLayoutCustomized) => onApplySettings({ ...this.settings, touchLayout, touchLayoutCustomized }),
      onExitEditor: () => input.setLayoutEditing(false)
    });
  }

  public applySettings(next: GameSettings): void {
    this.settings = next;
    this.input.applySettings(next);
    this.touchOverlay.applySettings(next);
  }

  public update(snap: WorldSnapshot): void {
    if (this.wardrobePanel.isOpen() && !snap.nearWardrobe) {
      this.wardrobePanel.setOpen(false, snap.playerSkinId);
    }
    this.touchOverlay.update(snap);
    this.worldMapPanel.update(snap);

  }

  public handleEnterExit(): void {
    this.handlingPanel.setOpen(false, null, null);
    const snap = this.world.getSnapshot();
    if (snap.mountKind === 'foot' && !snap.nearbyMountLabel && snap.nearWardrobe) {
      this.toggleWardrobe();
      return;
    }
    this.wardrobePanel.setOpen(false, snap.playerSkinId);
    this.world.tryToggleEnterExit();
  }

  public toggleSettings(): void {
    if (this.worldMapPanel.isOpen()) { this.worldMapPanel.setOpen(false); return; }
    if (this.settingsPanel.isOpen()) { this.settingsPanel.setOpen(false); return; }
    this.closeAllPanels();
    this.settingsPanel.setOpen(true, this.world.getSnapshot().timeHours);
  }

  public toggleSpawner(): void {
    if (this.spawnerPanel.isOpen()) { this.spawnerPanel.setOpen(false); return; }
    this.closeAllPanels();
    this.spawnerPanel.setOpen(true);
  }

  public toggleMap(): void {
    if (this.worldMapPanel.isOpen()) { this.worldMapPanel.setOpen(false); return; }
    this.closeAllPanels();
    this.worldMapPanel.setOpen(true, this.world.getSnapshot());
  }

  public toggleCreator(forceOpen?: boolean): void {
    const next = forceOpen ?? !this.creatorPanel.isOpen();
    if (!next) {
      this.creatorPanel.setOpen(false, [], '', -9.81, false, 0);
      this.creatorDock.setOpen(false);
      this.spaceOverlay.setVisible(false);
      this.world.toggleSpaceOrbit(false);
      this.world.setCreatorDetached(false);
      this.input.setCreatorMode(false, false);
      this.hud.setCreatorUiMode(false);
      return;
    }
    this.closeAllPanels();
    const c = this.world.creator;
    this.world.setCreatorDetached(true);
    this.creatorPanel.setOpen(true, c.getPlanets(), c.getActivePlanet().id, c.getActivePlanet().gravityY, c.hasCopiedArea(), c.getCopiedRadius(), getActiveWaterStyle(), c.getExportByteSize(), c.getDefaultStudioPlanetId());
    this.creatorDock.setOpen(true);
    this.spaceOverlay.setVisible(this.world.isSpaceView());
    this.hud.setCreatorUiMode(true);
    this.input.setCreatorMode(true, this.creatorPanel.isBrushActive() || this.world.isSpaceView());
    this.syncCreatorUi();
  }

  public toggleSpaceOrbit(): void {
    const inSpace = this.world.toggleSpaceOrbit();
    this.spaceOverlay.setVisible(inSpace && this.creatorPanel.isOpen());
    this.input.setCreatorMode(this.creatorPanel.isOpen(), this.creatorPanel.isBrushActive() || inSpace);
    this.syncCreatorUi();
  }

  public isStudioGridActive(): boolean {
    return this.creatorPanel.isOpen() && this.studioGridOn && !this.world.isSpaceView();
  }

  public getSpacePreviewPlacement(): (PlanetSpacePlacement & { skyHex: string }) | null {
    return this.creatorPanel.isOpen() ? this.spacePreviewCfg : null;
  }

  public updateCreatorCursor(valid: boolean, x: number, y: number, z: number, waterDepth: number): void {
    this.lastHoverGroundY = valid ? y : null;
    this.creatorPanel.updateCursorReadout(valid, x, y, z, waterDepth);
  }

  public updateSpaceMarkers(markers: readonly SpaceMarkerProjection[], focusedId: string, visible: boolean): void {
    this.spaceOverlay.setVisible(visible);
    if (visible) this.spaceOverlay.update(markers, focusedId);
  }

  public adjustCreatorBrushRadius(delta: number): void {
    this.creatorPanel.adjustRadius(delta);
  }

  public isCreatorOpen(): boolean { return this.creatorPanel.isOpen(); }
  public isCreatorBrushActive(): boolean { return this.creatorPanel.isBrushActive(); }
  public isCreatorStroking(): boolean { return this.brushSession.active; }
  public getCreatorBrushColor(): number { return this.creatorPanel.getActiveToolColor(); }
  public getCreatorBrushRadius(): number {
    return this.creatorPanel.settings.tool === 'paste_area' && this.world.creator.hasCopiedArea()
      ? this.world.creator.getCopiedRadius()
      : this.creatorPanel.settings.radius;
  }
  public beginCreatorStroke(x: number, y: number, z: number): boolean { return this.brushSession.begin(x, y, z); }
  public moveCreatorStroke(x: number, z: number): void { this.brushSession.move(x, z); }
  public tickCreatorHold(dt: number, x: number, z: number, valid: boolean): boolean { return this.brushSession.tickHold(dt, x, z, valid); }
  public endCreatorStroke(): void { this.brushSession.end(); }

  public syncCreatorUi(): void {
    const c = this.world.creator;
    const active = c.getActivePlanet();
    this.creatorPanel.syncState(c.getPlanets(), active.id, active.gravityY, c.hasCopiedArea(), c.getCopiedRadius(), getActiveWaterStyle(), c.getExportByteSize(), c.getDefaultStudioPlanetId());
    this.creatorDock.sync(
      this.creatorPanel.settings.tool,
      this.world.isCreatorDetached(),
      this.world.isSpaceView(),
      this.studioGridOn,
      active.name,
      c.commands.canUndo(),
      c.commands.canRedo(),
      c.hasCopiedArea()
    );
    this.spaceOverlay.setVisible(this.creatorPanel.isOpen() && this.world.isSpaceView());
  }
  public isModalOpen(): boolean {
    return this.settingsPanel.isOpen() || this.worldMapPanel.isOpen();
  }

  private closeAllPanels(): void {
    this.handlingPanel.setOpen(false, null, null);
    this.wardrobePanel.setOpen(false, this.world.getSnapshot().playerSkinId);
    this.settingsPanel.setOpen(false);
    this.spawnerPanel.setOpen(false);
    this.worldMapPanel.setOpen(false);
    this.creatorPanel.setOpen(false, [], '', -9.81, false, 0);
    this.creatorDock.setOpen(false);
    this.spaceOverlay.setVisible(false);
    this.input.setCreatorMode(false, false);
    this.hud.setCreatorUiMode(false);
  }

  public toggleHandling(): void {
    if (this.handlingPanel.isOpen()) {
      this.handlingPanel.setOpen(false, null, null);
      return;
    }
    const active = this.world.getActiveVehicleHandling();
    if (active) this.handlingPanel.setOpen(true, active.presetId, active.config);
  }

  private toggleWardrobe(): void {
    const snap = this.world.getSnapshot();
    if (this.wardrobePanel.isOpen()) {
      this.wardrobePanel.setOpen(false, snap.playerSkinId);
      return;
    }
    this.world.setThirdPerson(true);
    this.wardrobePanel.setOpen(true, snap.playerSkinId);
  }

  public dispose(): void {
    this.spaceOverlay.dispose();
    this.settingsPanel.dispose();
    this.touchOverlay.dispose();
  }
}