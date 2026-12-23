import type { LanguageManager } from '../../language/LanguageManager.ts';
import { bindFastTap, stopTouchLeak } from './TapHelper.ts';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { getZoneDisplayName } from '../../model/world/TerrainSampler.ts';
import { formatWorldClock } from '../../model/world/WorldTimeController.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import type { RenderStats } from '../three/SceneManager.ts';
import { HorseGaugeHud } from './HorseGaugeHud.ts';
import { VehicleGaugeHud } from './VehicleGaugeHud.ts';

export interface WorldHudActions {
  onOpenHandling(): void;
  onOpenSpawner(): void;
  onOpenSettings(): void;
  onCycleTime(): void;
  onToggleCamera(): void;
  onOpenMap(): void;
  onOpenCreator(): void;

  onCopyCoords(): void;
  onToggleFullscreen(): void;
}

export class WorldHud {
  private readonly root: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly controls: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly toast: HTMLDivElement;
  private readonly promptEl: HTMLDivElement;
  private readonly crosshairEl: HTMLDivElement;
  private readonly gaugeHud: VehicleGaugeHud;
  private readonly horseHud: HorseGaugeHud;

  private readonly clockEl: HTMLElement;
  private readonly coordsLbl: HTMLElement;
  private readonly coordsVal: HTMLElement;
  private readonly zoneLbl: HTMLElement;
  private readonly zoneVal: HTMLElement;
  private readonly surfLbl: HTMLElement;
  private readonly surfVal: HTMLElement;
  private readonly modeLbl: HTMLElement;
  private readonly modeVal: HTMLElement;
  private readonly perfLbl: HTMLElement;
  private readonly perfVal: HTMLElement;
  private readonly settingsBtn: HTMLButtonElement;
  private readonly fsBtn: HTMLButtonElement;

  private toastTimer = 0;
  private lastPanelMs = 0;
  private lastGaugeMs = 0;
  private lastMountKind = '';
  private lastLang = '';
  private lastHintKey = '';
  private lastClockStr = '';
  private lastCoordsStr = '';
  private lastZoneStr = '';
  private lastSurfStr = '';
  private lastModeStr = '';
  private lastPerfStr = '';
  private lastPromptKey = '';

  constructor(container: HTMLElement, actions: WorldHudActions) {
    this.root = document.createElement('div');
    this.root.className = 'hud-root';

    this.panel = document.createElement('div');
    this.panel.className = 'hud-panel m3-surface';
    this.panel.innerHTML = `
      <div class="hud-title">
        <span>SilentWorld3D</span>
        <span class="hud-clock" data-el="clock">11:30 · DAY</span>
      </div>
      <div class="hud-row"><span class="hud-label" data-el="coordsLbl"></span><span class="hud-val" data-el="coordsVal"></span></div>
      <div class="hud-row"><span class="hud-label" data-el="zoneLbl"></span><span data-el="zoneVal"></span></div>
      <div class="hud-row"><span class="hud-label" data-el="surfLbl"></span><span data-el="surfVal"></span></div>
      <div class="hud-row"><span class="hud-label" data-el="modeLbl"></span><span data-el="modeVal"></span></div>
      <div class="hud-row"><span class="hud-label" data-el="perfLbl"></span><span class="hud-val" data-el="perfVal"></span></div>
      <div class="hud-quickbar">
        <button type="button" class="m3-chip-btn primary" data-act="settings"></button>
        <button type="button" class="m3-chip-btn primary" data-act="spawner"></button>
        <button type="button" class="m3-chip-btn primary" data-act="map"></button>
        <button type="button" class="m3-chip-btn primary" data-act="creator"></button>

        <button type="button" class="m3-chip-btn" data-act="time">☀️</button>
        <button type="button" class="m3-chip-btn" data-act="cam">🎥</button>
        <button type="button" class="m3-chip-btn" data-act="copy">📍</button>
        <button type="button" class="m3-chip-btn" data-act="fullscreen">⛶</button>
      </div>
    `;
    const q = <T extends HTMLElement>(s: string): T => this.panel.querySelector(`[data-el="${s}"]`) as T;
    this.clockEl = q('clock');
    this.coordsLbl = q('coordsLbl');
    this.coordsVal = q('coordsVal');
    this.zoneLbl = q('zoneLbl');
    this.zoneVal = q('zoneVal');
    this.surfLbl = q('surfLbl');
    this.surfVal = q('surfVal');
    this.modeLbl = q('modeLbl');
    this.modeVal = q('modeVal');
    this.perfLbl = q('perfLbl');
    this.perfVal = q('perfVal');
    this.settingsBtn = this.panel.querySelector('[data-act="settings"]') as HTMLButtonElement;
    this.fsBtn = this.panel.querySelector('[data-act="fullscreen"]') as HTMLButtonElement;

    stopTouchLeak(this.panel);
    bindFastTap(this.panel, '[data-act]', (btn) => {
      const act = btn.dataset.act;
      if (act === 'settings') actions.onOpenSettings();
      else if (act === 'spawner') actions.onOpenSpawner();
      else if (act === 'map') actions.onOpenMap();
      else if (act === 'creator') actions.onOpenCreator();
      else if (act === 'time') actions.onCycleTime();
      else if (act === 'cam') actions.onToggleCamera();
      else if (act === 'copy') actions.onCopyCoords();
      else if (act === 'fullscreen') actions.onToggleFullscreen();
    });

    this.controls = document.createElement('div');
    this.controls.className = 'hud-controls m3-surface';

    this.crosshairEl = document.createElement('div');
    this.crosshairEl.className = 'hud-crosshair';

    this.banner = document.createElement('div');
    this.banner.className = 'hud-banner m3-surface';
    if (isMobileDevice()) this.banner.style.display = 'none';

    this.promptEl = document.createElement('div');
    this.promptEl.className = 'hud-prompt m3-surface';
    this.promptEl.style.display = 'none';

    this.toast = document.createElement('div');
    this.toast.className = 'hud-toast';

    this.gaugeHud = new VehicleGaugeHud(this.root, actions.onOpenHandling);
    this.horseHud = new HorseGaugeHud(this.root);
    this.root.append(this.panel, this.controls, this.crosshairEl, this.banner, this.promptEl, this.toast);
    container.appendChild(this.root);
  }

  public setCreatorUiMode(active: boolean): void {
    this.panel.style.display = active ? 'none' : '';
    this.controls.style.display = active ? 'none' : '';
    this.crosshairEl.style.display = active ? 'none' : '';
    this.banner.style.display = active || isMobileDevice() ? 'none' : 'block';
  }

  public setPointerLocked(locked: boolean): void {
    if (this.panel.style.display === 'none') {
      this.banner.style.display = 'none';
      return;
    }
    this.banner.style.display = locked || isMobileDevice() ? 'none' : 'block';
  }

  public showCopiedToast(msg: string): void {
    this.toast.textContent = msg;
    this.toast.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('visible'), 2000);
  }

  public update(snap: WorldSnapshot, stats: RenderStats, fps: number, langMgr: LanguageManager): void {
    const now = performance.now();
    const modeChanged = snap.mountKind !== this.lastMountKind || langMgr.lang !== this.lastLang;
    const t = langMgr.t;

    if (modeChanged || now - this.lastGaugeMs >= 80) {
      this.lastGaugeMs = now;
      this.gaugeHud.update(snap.activeVehicle, langMgr);
      this.horseHud.update(snap.activeHorse, langMgr);
    }
    if (!modeChanged && now - this.lastPanelMs < 200) return;
    this.lastPanelMs = now;
    this.lastMountKind = snap.mountKind;

    const hintMode: 'foot' | 'fly' | 'car' | 'horse' | 'heli' =
      snap.mountKind === 'foot' && snap.flying ? 'fly' : snap.mountKind;
    const hintKey = `${langMgr.lang}:${hintMode}`;
    if (hintKey !== this.lastHintKey) {
      this.lastHintKey = hintKey;
      this.controls.textContent = t.controlsHints[hintMode];
    }

    if (this.lastLang !== langMgr.lang) {
      this.lastLang = langMgr.lang;
      this.banner.textContent = t.clickToExplore;
      this.coordsLbl.textContent = t.coords;
      this.zoneLbl.textContent = t.zone;
      this.surfLbl.textContent = t.surface;
      this.modeLbl.textContent = t.mode;
      this.perfLbl.textContent = t.perf;
      this.settingsBtn.textContent = `⚙️ ${t.settingsBtn}`;
      this.fsBtn.title = t.fullscreenBtn;
      const clean = (s: string): string => (isMobileDevice() ? s.replace(/\s*\[[^\]]+\]/, '') : s);
      const spBtn = this.panel.querySelector('[data-act="spawner"]');
      if (spBtn) spBtn.textContent = `➕ ${clean(t.spawnerBtn)}`;
      const mapBtn = this.panel.querySelector('[data-act="map"]');
      if (mapBtn) mapBtn.textContent = `🗺️ ${clean(t.mapBtn)}`;
      const crBtn = this.panel.querySelector('[data-act="creator"]');
      if (crBtn) crBtn.textContent = langMgr.lang === 'fa' ? '🛠️ سازنده' : '🛠️ Creator';
    }

    const modeBase =
      snap.mountKind === 'car'
        ? (langMgr.lang === 'fa' ? snap.activeVehicle?.nameFa : snap.activeVehicle?.nameEn) ?? t.modeDrive
        : snap.mountKind === 'heli'
          ? `${t.modeChopper} (${snap.heli.altitude}m)`
          : snap.mountKind === 'horse'
            ? t.modeRide
            : snap.flying
              ? t.modeFly
              : t.postures[snap.explorerPosture] ?? t.modeWalk;

    const clockStr = `${formatWorldClock(snap.timeHours)} · ${snap.timeOfDay.toUpperCase()}`;
    const coordsStr = `${snap.x.toFixed(1)}, ${snap.y.toFixed(1)}, ${snap.z.toFixed(1)}`;
    const zoneStr = getZoneDisplayName(snap.zoneId, langMgr.lang);
    const surfStr = t.surfaces[snap.surface] ?? snap.surface;
    const modeStr = `${modeBase} (${snap.speed.toFixed(1)} m/s)`;
    const perfStr = `${fps} FPS · ${stats.drawCalls} DC`;
    if (clockStr !== this.lastClockStr) { this.lastClockStr = clockStr; this.clockEl.textContent = clockStr; }
    if (coordsStr !== this.lastCoordsStr) { this.lastCoordsStr = coordsStr; this.coordsVal.textContent = coordsStr; }
    if (zoneStr !== this.lastZoneStr) { this.lastZoneStr = zoneStr; this.zoneVal.textContent = zoneStr; }
    if (surfStr !== this.lastSurfStr) { this.lastSurfStr = surfStr; this.surfVal.textContent = surfStr; }
    if (modeStr !== this.lastModeStr) { this.lastModeStr = modeStr; this.modeVal.textContent = modeStr; }
    if (perfStr !== this.lastPerfStr) { this.lastPerfStr = perfStr; this.perfVal.textContent = perfStr; }

    let promptStr = '';
    if (snap.nearbyMountLabel) {
      const lbl = langMgr.lang === 'fa' ? snap.nearbyMountLabel.fa : snap.nearbyMountLabel.en;
      const feedHint = snap.nearFeedHorse ? (langMgr.lang === 'fa' ? ' · H: غذا دادن با دست' : ' · H: Hand-Feed') : '';
      promptStr = `${t.pressEToEnter} ${lbl}${feedHint}`;
    } else if (snap.nearFeedHorse) {
      promptStr = langMgr.lang === 'fa' ? 'کلید H برای غذا دادن با دست به اسب' : 'Press H to feed horse';
    } else if (snap.nearWardrobe) {
      promptStr = t.pressEToChangeClothes;
    }
    if (promptStr !== this.lastPromptKey) {
      this.lastPromptKey = promptStr;
      if (promptStr) {
        this.promptEl.textContent = promptStr;
        this.promptEl.style.display = 'block';
      } else {
        this.promptEl.style.display = 'none';
      }
    }
  }
}
