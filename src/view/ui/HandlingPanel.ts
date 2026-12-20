import type { LanguageManager } from '../../language/LanguageManager.ts';
import { bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';
import {
  BUILT_IN_PROFILES,
  type HandlingProfileId,
  type VehicleHandlingConfig
} from '../../model/entities/vehicle/VehicleHandling.ts';
import type { CarPresetId } from '../../model/entities/vehicle/VehicleTypes.ts';
import {
  clearActiveHandling,
  deleteCustomProfile,
  listSavedProfiles,
  loadActiveHandling,
  parseHandlingJson,
  saveActiveHandling,
  saveCustomProfile
} from './HandlingProfileStore.ts';

interface SliderDef {
  readonly key: keyof VehicleHandlingConfig;
  readonly labelFa: string;
  readonly labelEn: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit: string;
}

const SLIDERS: readonly SliderDef[] = [
  { key: 'maxSpeedKmh', labelFa: 'حداکثر سرعت', labelEn: 'Max Speed', min: 60, max: 320, step: 5, unit: ' km/h' },
  { key: 'enginePower', labelFa: 'قدرت و شتاب گاز', labelEn: 'Engine Power', min: 0.5, max: 3.0, step: 0.05, unit: 'x' },
  { key: 'brakePower', labelFa: 'قدرت ترمز', labelEn: 'Brake Power', min: 0.3, max: 2.5, step: 0.05, unit: 'x' },
  { key: 'minSteerDeg', labelFa: 'حداقل چرخش فرمان (سرعت بالا)', labelEn: 'Min Steer (High Speed)', min: 3, max: 28, step: 1, unit: '°' },
  { key: 'maxSteerDeg', labelFa: 'حداکثر چرخش فرمان (سرعت کم)', labelEn: 'Max Steer (Low Speed)', min: 15, max: 55, step: 1, unit: '°' },
  { key: 'steerSpeed', labelFa: 'سرعت واکنش فرمان', labelEn: 'Steer Response', min: 2.0, max: 12.0, step: 0.2, unit: '' },
  { key: 'awdBias', labelFa: 'نیروی چرخ جلو (کاهش افت پیچ)', labelEn: 'Front Drive Bias', min: 0.0, max: 1.0, step: 0.05, unit: '' },
  { key: 'lateralGrip', labelFa: 'چسبندگی پیچ', labelEn: 'Cornering Grip', min: 0.8, max: 4.0, step: 0.1, unit: '' },
  { key: 'suspensionStiffness', labelFa: 'سفتی فنر', labelEn: 'Suspension Stiffness', min: 22, max: 80, step: 2, unit: '' }
];

export class HandlingPanel {
  private readonly root: HTMLDivElement;
  private open = false;
  private showImport = false;
  private currentPreset: CarPresetId | null = null;
  private currentConfig: VehicleHandlingConfig | null = null;

  constructor(
    container: HTMLElement,
    private readonly langMgr: LanguageManager,
    private readonly callbacks: {
      onChange(presetId: CarPresetId, patch: Partial<VehicleHandlingConfig>): void;
      onApplyProfile(presetId: CarPresetId, profileId: HandlingProfileId): VehicleHandlingConfig;
      onReset(presetId: CarPresetId): VehicleHandlingConfig | null;
      onCopy(config: VehicleHandlingConfig): void;
      onClose(): void;
    }
  ) {
    this.root = document.createElement('div');
    this.root.className = 'handling-panel';
    this.root.style.display = 'none';
    stopTouchLeak(this.root);
    this.root.addEventListener('click', (e) => e.stopPropagation());
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
    container.appendChild(this.root);
  }

  public isOpen(): boolean { return this.open; }
  public loadSavedHandling(presetId: CarPresetId): Partial<VehicleHandlingConfig> | null {
    return loadActiveHandling(presetId);
  }

  public setOpen(open: boolean, presetId: CarPresetId | null, config: VehicleHandlingConfig | null): void {
    this.open = open && presetId !== null && config !== null;
    this.currentPreset = presetId;
    this.currentConfig = config ? { ...config } : null;
    this.root.style.display = this.open ? 'block' : 'none';
    if (this.open) {
      document.exitPointerLock?.();
      this.render();
    }
  }

  private render(): void {
    if (!this.currentPreset || !this.currentConfig) return;
    const isFa = this.langMgr.lang === 'fa';
    const saved = listSavedProfiles();
    const title = isFa ? `تنظیم هندلینگ (${this.currentPreset})` : `Handling (${this.currentPreset})`;

    const profileBtns = BUILT_IN_PROFILES.map((p) =>
      `<button type="button" class="hp-chip" data-builtin="${p.id}">${isFa ? p.labelFa : p.labelEn}</button>`
    ).join('');
    const savedOptions = saved.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');

    this.root.innerHTML = `
      <div class="hp-header"><strong>${title}</strong><button type="button" class="hp-close" data-btn="close">✕</button></div>
      <div class="hp-chips">${profileBtns}</div>
      <div class="hp-profile-bar">
        <select data-el="savedSelect"><option value="">${isFa ? 'پروفایل‌های ذخیره‌شده...' : 'Saved profiles...'}</option>${savedOptions}</select>
        <button type="button" data-btn="delProfile" title="Delete">🗑</button>
      </div>
      <div class="hp-save-row">
        <input type="text" data-el="profileName" placeholder="${isFa ? 'نام پروفایل جدید...' : 'New profile name...'}" />
        <button type="button" data-btn="saveProfile">${isFa ? 'سیو' : 'Save'}</button>
      </div>
      <div class="hp-list"></div>
      <div class="hp-actions">
        <button type="button" data-btn="reset">${isFa ? 'پیش‌فرض' : 'Reset'}</button>
        <button type="button" data-btn="copy">${isFa ? 'کپی JSON' : 'Copy JSON'}</button>
        <button type="button" data-btn="toggleImport">${isFa ? 'پیست JSON' : 'Import'}</button>
      </div>
      ${this.showImport ? `<div class="hp-import-box"><textarea data-el="importText" rows="3" placeholder="{ ... }"></textarea><button type="button" data-btn="applyImport">${isFa ? 'اعمال JSON' : 'Apply'}</button></div>` : ''}
    `;

    this.bindSliders();
    this.bindActions(saved);
  }

  private bindSliders(): void {
    const list = this.root.querySelector('.hp-list') as HTMLDivElement;
    if (!this.currentConfig || !this.currentPreset) return;
    for (const s of SLIDERS) {
      const val = this.currentConfig[s.key];
      const row = document.createElement('label');
      row.className = 'hp-row';
      row.innerHTML = `<div class="hp-row-head"><span>${this.langMgr.lang === 'fa' ? s.labelFa : s.labelEn}</span><span class="hp-val">${val}${s.unit}</span></div>
        <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${val}" />`;
      const input = row.querySelector('input') as HTMLInputElement;
      const valSpan = row.querySelector('.hp-val') as HTMLSpanElement;
      input.addEventListener('input', () => {
        if (!this.currentPreset || !this.currentConfig) return;
        const num = Number(input.value);
        this.currentConfig[s.key] = num;
        valSpan.textContent = `${num}${s.unit}`;
        this.callbacks.onChange(this.currentPreset, { [s.key]: num });
        saveActiveHandling(this.currentPreset, this.currentConfig);
      });
      list.appendChild(row);
    }
  }

  private bindActions(saved: ReturnType<typeof listSavedProfiles>): void {
    const preset = this.currentPreset;
    if (!preset) return;
    this.root.querySelectorAll<HTMLElement>('[data-builtin]').forEach((el) => {
      bindFastTapDirect(el, () => {
        const pid = el.dataset.builtin as HandlingProfileId;
        this.currentConfig = { ...this.callbacks.onApplyProfile(preset, pid) };
        saveActiveHandling(preset, this.currentConfig);
        this.render();
      });
    });

    const select = this.root.querySelector('[data-el="savedSelect"]') as HTMLSelectElement;
    select?.addEventListener('change', () => {
      const hit = saved.find((p) => p.id === select.value);
      if (!hit) return;
      this.currentConfig = { ...hit.config };
      this.callbacks.onChange(preset, hit.config);
      saveActiveHandling(preset, this.currentConfig);
      this.render();
    });

    this.root.querySelector('[data-btn="saveProfile"]')?.addEventListener('click', () => {
      const nameInput = this.root.querySelector('[data-el="profileName"]') as HTMLInputElement;
      if (!this.currentConfig || !nameInput?.value.trim()) return;
      saveCustomProfile(nameInput.value, this.currentConfig);
      this.render();
    });
    this.root.querySelector('[data-btn="delProfile"]')?.addEventListener('click', () => {
      if (select?.value) { deleteCustomProfile(select.value); this.render(); }
    });
    const closeEl = this.root.querySelector<HTMLElement>('[data-btn="close"]');
    if (closeEl) bindFastTapDirect(closeEl, () => this.callbacks.onClose());
    this.root.querySelector('[data-btn="reset"]')?.addEventListener('click', () => {
      const def = this.callbacks.onReset(preset);
      if (def) { this.currentConfig = { ...def }; clearActiveHandling(preset); this.render(); }
    });
    this.root.querySelector('[data-btn="copy"]')?.addEventListener('click', () => {
      if (this.currentConfig) this.callbacks.onCopy(this.currentConfig);
    });
    this.root.querySelector('[data-btn="toggleImport"]')?.addEventListener('click', () => {
      this.showImport = !this.showImport;
      this.render();
    });
    this.root.querySelector('[data-btn="applyImport"]')?.addEventListener('click', () => {
      const area = this.root.querySelector('[data-el="importText"]') as HTMLTextAreaElement;
      const parsed = area ? parseHandlingJson(area.value) : null;
      if (parsed && this.currentConfig) {
        this.currentConfig = { ...this.currentConfig, ...parsed };
        this.callbacks.onChange(preset, parsed);
        saveActiveHandling(preset, this.currentConfig);
        this.showImport = false;
        this.render();
      }
    });
  }
}