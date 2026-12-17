import type { LanguageManager } from '../../language/LanguageManager.ts';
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
  onCopyCoords(): void;
}

export class WorldHud {
  private readonly root: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private readonly controls: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly toast: HTMLDivElement;
  private readonly promptEl: HTMLDivElement;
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

  private toastTimer = 0;
  private lastPanelMs = 0;
  private lastGaugeMs = 0;
  private lastMountKind = '';
  private lastLang = '';
  private lastHintKey = '';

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
        <button type="button" class="m3-chip-btn" data-act="time">☀️</button>
        <button type="button" class="m3-chip-btn" data-act="cam">🎥</button>
        <button type="button" class="m3-chip-btn" data-act="copy">📍</button>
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

    this.panel.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!btn) return;
      e.stopPropagation();
      const act = btn.dataset.act;
      if (act === 'settings') actions.onOpenSettings();
      else if (act === 'spawner') actions.onOpenSpawner();
      else if (act === 'time') actions.onCycleTime();
      else if (act === 'cam') actions.onToggleCamera();
      else if (act === 'copy') actions.onCopyCoords();
    });

    this.controls = document.createElement('div');
    this.controls.className = 'hud-controls m3-surface';

    const crosshair = document.createElement('div');
    crosshair.className = 'hud-crosshair';

    this.banner = document.createElement('div');
    this.banner.className = 'hud-banner m3-surface';

    this.promptEl = document.createElement('div');
    this.promptEl.className = 'hud-prompt m3-surface';
    this.promptEl.style.display = 'none';

    this.toast = document.createElement('div');
    this.toast.className = 'hud-toast';

    this.gaugeHud = new VehicleGaugeHud(this.root, actions.onOpenHandling);
    this.horseHud = new HorseGaugeHud(this.root);
    this.root.append(this.panel, this.controls, crosshair, this.banner, this.promptEl, this.toast);
    container.appendChild(this.root);
  }

  public setPointerLocked(locked: boolean): void {
    this.banner.style.display = locked ? 'none' : 'block';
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

    if (modeChanged || now - this.lastGaugeMs >= 66) {
      this.lastGaugeMs = now;
      this.gaugeHud.update(snap.activeVehicle, langMgr);
      this.horseHud.update(snap.activeHorse, langMgr);
    }
    if (!modeChanged && now - this.lastPanelMs < 130) return;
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
      const spBtn = this.panel.querySelector('[data-act="spawner"]');
      if (spBtn) spBtn.textContent = `➕ ${t.spawnerBtn}`;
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

    this.clockEl.textContent = `${formatWorldClock(snap.timeHours)} · ${snap.timeOfDay.toUpperCase()}`;
    this.coordsVal.textContent = `${snap.x.toFixed(1)}, ${snap.y.toFixed(1)}, ${snap.z.toFixed(1)}`;
    this.zoneVal.textContent = getZoneDisplayName(snap.zoneId, langMgr.lang);
    this.surfVal.textContent = t.surfaces[snap.surface] ?? snap.surface;
    this.modeVal.textContent = `${modeBase} (${snap.speed.toFixed(1)} m/s)`;
    this.perfVal.textContent = `${fps} FPS · ${stats.drawCalls} DC`;

    if (snap.nearbyMountLabel) {
      const lbl = langMgr.lang === 'fa' ? snap.nearbyMountLabel.fa : snap.nearbyMountLabel.en;
      this.promptEl.textContent = `${t.pressEToEnter} ${lbl}`;
      this.promptEl.style.display = 'block';
    } else if (snap.nearWardrobe) {
      this.promptEl.textContent = t.pressEToChangeClothes;
      this.promptEl.style.display = 'block';
    } else {
      this.promptEl.style.display = 'none';
    }
  }
}
