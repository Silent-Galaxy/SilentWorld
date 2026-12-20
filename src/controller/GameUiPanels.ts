import type { GameSettings } from '../core/GameSettingsDefaults.ts';
import type { LanguageManager } from '../language/LanguageManager.ts';
import { IRANIAN_CAR_PRESETS } from '../model/entities/vehicle/IranianCarPresets.ts';
import type { CarPresetId } from '../model/entities/vehicle/VehicleTypes.ts';
import type { PlayerSkinId } from '../model/world/data/WardrobeConfig.ts';
import type { WorldModel, WorldSnapshot } from '../model/world/WorldModel.ts';
import type { WorldWaypoint } from '../model/world/WorldMapPois.ts';
import { WorldMapPanel } from '../view/ui/WorldMapPanel.ts';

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


  constructor(
    container: HTMLElement,
    langMgr: LanguageManager,
    private readonly world: WorldModel,
    hud: WorldHud,
    private readonly input: InputController,
    initialSettings: GameSettings,
    onApplySettings: (next: GameSettings) => void,
    onResetSettings: () => GameSettings,
    onWaypointChange: (wp: WorldWaypoint | null, lineVisible: boolean) => void
  ) {
    this.worldMapPanel = new WorldMapPanel(container, langMgr, { onToggleFly: () => world.toggleFly(), onWaypointChange });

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
  public isModalOpen(): boolean {
    return this.settingsPanel.isOpen() || this.worldMapPanel.isOpen();
  }

  private closeAllPanels(): void {
    this.handlingPanel.setOpen(false, null, null);
    this.wardrobePanel.setOpen(false, this.world.getSnapshot().playerSkinId);
    this.settingsPanel.setOpen(false);
    this.spawnerPanel.setOpen(false);
    this.worldMapPanel.setOpen(false);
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
    this.settingsPanel.dispose();
    this.touchOverlay.dispose();
  }
}