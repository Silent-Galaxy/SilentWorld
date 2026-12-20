import type { LanguageManager } from '../../language/LanguageManager.ts';
import { bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';
import { IRANIAN_CAR_PRESETS } from '../../model/entities/vehicle/IranianCarPresets.ts';
import type { CarPresetId } from '../../model/entities/vehicle/VehicleTypes.ts';
import {
  SPAWNABLE_ANIMALS,
  type CustomSpawnsData,
  type SpawnableAnimalKind
} from '../../model/world/CustomSpawnStore.ts';

export interface SpawnerPanelCallbacks {
  getSpawns(): CustomSpawnsData;
  onSpawnVehicle(presetId: CarPresetId): void;
  onRemoveVehicle(id: string): void;
  onSummonHorse(): void;
  onSpawnAnimal(kind: SpawnableAnimalKind): void;
  onRemoveAnimal(id: string): void;
  onClearAll(): void;
}

export class SpawnerPanel {
  private readonly root: HTMLDivElement;
  private open = false;
  private tab: 'vehicles' | 'animals' = 'vehicles';

  constructor(
    container: HTMLElement,
    private readonly langMgr: LanguageManager,
    private readonly cb: SpawnerPanelCallbacks
  ) {
    this.root = document.createElement('div');
    this.root.className = 'wardrobe-panel';
    this.root.style.display = 'none';
    stopTouchLeak(this.root);
    this.root.addEventListener('click', (e) => e.stopPropagation());
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
    container.appendChild(this.root);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public setOpen(open: boolean): void {
    this.open = open;
    this.root.style.display = open ? 'block' : 'none';
    if (open) {
      document.exitPointerLock?.();
      this.render();
    }
  }

  private render(): void {
    const isFa = this.langMgr.lang === 'fa';
    const t = this.langMgr.t;
    const saved = this.cb.getSpawns();

    const catalogHtml =
      this.tab === 'vehicles'
        ? Object.values(IRANIAN_CAR_PRESETS)
            .map(
              (c) => `<button type="button" class="wp-card" data-car="${c.presetId}">
                <span class="wp-swatch" style="background:#${c.bodyColor.toString(16).padStart(6, '0')}"></span>
                <span class="wp-meta"><strong>${isFa ? c.nameFa : c.nameEn}</strong><small>${Math.round(c.maxSpeedMs * 3.6)} km/h</small></span>
              </button>`
            )
            .join('')
        : SPAWNABLE_ANIMALS.map(
            (a) => `<button type="button" class="wp-card" data-ani="${a.kind}">
              <span class="wp-swatch" style="background:${a.accent}"></span>
              <span class="wp-meta"><strong>${isFa ? a.nameFa : a.nameEn}</strong></span>
            </button>`
          ).join('');

    const savedRows: string[] = [];
    for (const v of saved.vehicles) {
      const p = IRANIAN_CAR_PRESETS[v.presetId];
      savedRows.push(`<div class="sp-saved-row"><span>🚗 ${isFa ? p.nameFa : p.nameEn}</span><button type="button" data-delcar="${v.id}">✕</button></div>`);
    }
    for (const a of saved.animals) {
      const meta = SPAWNABLE_ANIMALS.find((x) => x.kind === a.kind);
      savedRows.push(`<div class="sp-saved-row"><span>🐾 ${meta ? (isFa ? meta.nameFa : meta.nameEn) : a.kind}</span><button type="button" data-delani="${a.id}">✕</button></div>`);
    }

    this.root.innerHTML = `
      <div class="hp-header"><strong>${t.spawnerTitle}</strong><button type="button" class="hp-close" data-btn="close">✕</button></div>
      <div class="m3-seg-group" style="margin-bottom:8px">
        <button type="button" class="m3-seg ${this.tab === 'vehicles' ? 'active' : ''}" data-tab="vehicles">${t.spawnerVehiclesTab}</button>
        <button type="button" class="m3-seg ${this.tab === 'animals' ? 'active' : ''}" data-tab="animals">${t.spawnerAnimalsTab}</button>
      </div>
      <div class="wp-grid">${catalogHtml}</div>
      <div class="sp-saved-head"><span>${t.spawnerSavedTitle} (${savedRows.length})</span><button type="button" class="m3-chip-btn" data-btn="clear">${t.spawnerClearAll}</button></div>
      <div class="sp-saved-list">${savedRows.length > 0 ? savedRows.join('') : `<div class="wp-hint">${t.spawnerEmpty}</div>`}</div>
    `;
    this.bindEvents();
  }

  private bindEvents(): void {
    const closeEl = this.root.querySelector<HTMLElement>('[data-btn="close"]');
    if (closeEl) bindFastTapDirect(closeEl, () => this.setOpen(false));
    const clearEl = this.root.querySelector<HTMLElement>('[data-btn="clear"]');
    if (clearEl) bindFastTapDirect(clearEl, () => { this.cb.onClearAll(); this.render(); });
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => {
      bindFastTapDirect(b, () => { this.tab = b.dataset.tab as 'vehicles' | 'animals'; this.render(); });
    });
    this.root.querySelectorAll<HTMLElement>('[data-car]').forEach((b) => {
      bindFastTapDirect(b, () => { this.cb.onSpawnVehicle(b.dataset.car as CarPresetId); this.render(); });
    });
    this.root.querySelectorAll<HTMLElement>('[data-ani]').forEach((b) => {
      bindFastTapDirect(b, () => {
        const k = b.dataset.ani as SpawnableAnimalKind | 'horse';
        if (k === 'horse') this.cb.onSummonHorse();
        else this.cb.onSpawnAnimal(k);
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-delcar]').forEach((b) => {
      bindFastTapDirect(b, () => { this.cb.onRemoveVehicle(b.dataset.delcar!); this.render(); });
    });
    this.root.querySelectorAll<HTMLElement>('[data-delani]').forEach((b) => {
      bindFastTapDirect(b, () => { this.cb.onRemoveAnimal(b.dataset.delani!); this.render(); });
    });
  }
}