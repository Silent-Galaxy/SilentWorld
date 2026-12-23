import type { LanguageManager } from '../../language/LanguageManager.ts';
import type { SpaceMarkerProjection } from '../three/SpaceSystemVisuals.ts';
import { bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';

export interface SpaceNavigatorActions {
  onFocusPlanet(planetId: string): void;
  onEnterPlanet(planetId: string): void;
  onClonePlanet(planetId: string): void;
  onEarthTerrain(planetId: string): void;
  onWipeFlat(planetId: string): void;
  onClearEdits(planetId: string): void;
  onClearWater(planetId: string): void;
  onSetDefault(planetId: string): void;
  onDeletePlanet(planetId: string): void;
}

export class SpaceNavigatorOverlay {
  private readonly root: HTMLDivElement;
  private readonly markersEl: HTMLDivElement;
  private readonly barEl: HTMLDivElement;
  private readonly chipMap = new Map<string, HTMLDivElement>();
  private lastLang = '';
  private focusedId = 'planet_blank_1';

  constructor(
    container: HTMLElement,
    private readonly langMgr: LanguageManager,
    private readonly actions: SpaceNavigatorActions
  ) {
    this.root = document.createElement('div');
    this.root.className = 'm3-space-overlay';
    this.root.style.display = 'none';

    this.markersEl = document.createElement('div');
    this.markersEl.className = 'm3-space-markers';

    this.barEl = document.createElement('div');
    this.barEl.className = 'm3-space-bar m3-surface';
    stopTouchLeak(this.barEl);

    this.root.append(this.markersEl, this.barEl);
    container.appendChild(this.root);
    this.rebuildBar();
  }

  public setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'block' : 'none';
    if (visible && this.lastLang !== this.langMgr.lang) this.rebuildBar();
  }

  public update(markers: readonly SpaceMarkerProjection[], focusedId: string): void {
    if (this.root.style.display === 'none') return;
    if (this.lastLang !== this.langMgr.lang) this.rebuildBar();
    this.focusedId = focusedId;

    const isFa = this.langMgr.lang === 'fa';
    const focused = markers.find((m) => m.id === focusedId) ?? markers[0];
    if (focused) {
      const nameEl = this.barEl.querySelector('[data-el="activeName"]');
      if (nameEl) nameEl.textContent = `${focused.name}${focused.isDefault ? ' ⭐' : ''}`;
      const defBtn = this.barEl.querySelector<HTMLButtonElement>('[data-act="default"]');
      if (defBtn) defBtn.classList.toggle('primary', focused.isDefault);
      const flatBtn = this.barEl.querySelector<HTMLButtonElement>('[data-act="flat"]');
      const clrBtn = this.barEl.querySelector<HTMLButtonElement>('[data-act="clear"]');
      const watBtn = this.barEl.querySelector<HTMLButtonElement>('[data-act="water"]');
      const delBtn = this.barEl.querySelector<HTMLButtonElement>('[data-act="del"]');
      if (flatBtn) flatBtn.disabled = !focused.blankBase;
      if (clrBtn) clrBtn.disabled = !focused.blankBase;
      if (watBtn) watBtn.disabled = !focused.blankBase;
      if (delBtn) delBtn.style.display = focused.id !== 'earth' && focused.id !== 'planet_blank_1' ? '' : 'none';
    }

    const seen = new Set<string>();
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      seen.add(m.id);
      let chip = this.chipMap.get(m.id);
      if (!chip) {
        chip = this.createChip(m.id);
        this.chipMap.set(m.id, chip);
        this.markersEl.appendChild(chip);
      }

      chip.classList.toggle('active', m.isActive);
      chip.classList.toggle('focused', m.isFocused);
      chip.classList.toggle('edge', m.clamped);
      chip.style.transform = `translate3d(${Math.round(m.sx)}px, ${Math.round(m.sy)}px, 0) translate(-50%, -100%)`;

      const distStr = m.distM >= 1000 ? `${(m.distM / 1000).toFixed(1)} km` : `${m.distM} m`;
      const dirHint = !m.inFront ? '↩ ' : m.clamped ? '🧭 ' : '';
      const badge = `${m.isFocused ? '🎯' : m.isActive ? '★' : ''}${m.isDefault ? '⭐' : ''}`;
      const titleEl = chip.querySelector('[data-el="t"]');
      const metaEl = chip.querySelector('[data-el="m"]');
      const swEl = chip.querySelector<HTMLElement>('[data-el="sw"]');
      if (swEl) swEl.style.background = m.skyHex;
      if (titleEl) titleEl.textContent = `${dirHint}${m.name} ${badge}`.trim();
      if (metaEl) metaEl.textContent = `${distStr} · ${m.blankBase ? m.preset : (isFa ? 'اصلی' : 'Earth')}`;
    }

    for (const [id, chip] of this.chipMap) {
      if (!seen.has(id)) {
        chip.remove();
        this.chipMap.delete(id);
      }
    }
  }

  private createChip(planetId: string): HTMLDivElement {
    const isFa = this.langMgr.lang === 'fa';
    const el = document.createElement('div');
    el.className = 'm3-space-chip m3-surface';
    stopTouchLeak(el);
    el.innerHTML = `
      <div class="m3-sc-head">
        <span class="wp-swatch" data-el="sw"></span>
        <div class="m3-sc-meta"><strong data-el="t"></strong><small data-el="m"></small></div>
      </div>
      <div class="m3-sc-acts">
        <button type="button" class="m3-chip-btn" data-act="focus">🎯 ${isFa ? 'فوکوس' : 'Focus'}</button>
        <button type="button" class="m3-chip-btn primary" data-act="enter">🛬 ${isFa ? 'ورود' : 'Land'}</button>
      </div>
    `;
    bindFastTapDirect(el.querySelector('[data-act="focus"]')!, () => this.actions.onFocusPlanet(planetId));
    bindFastTapDirect(el.querySelector('[data-act="enter"]')!, () => this.actions.onEnterPlanet(planetId));
    return el;
  }

  private rebuildBar(): void {
    const isFa = this.langMgr.lang === 'fa';
    this.lastLang = isFa ? 'fa' : 'en';
    for (const c of this.chipMap.values()) c.remove();
    this.chipMap.clear();
    this.barEl.innerHTML = `
      <strong class="m3-sb-active" data-el="activeName">Planet</strong>
      <button type="button" class="m3-btn primary" data-act="land">🛬 ${isFa ? 'ورود به سطح' : 'Land'}</button>
      <button type="button" class="m3-chip-btn" data-act="clone">📋 ${isFa ? 'کپی سیاره' : 'Clone'}</button>
      <button type="button" class="m3-chip-btn" data-act="earth">🌍 ${isFa ? 'زمین Earth' : 'Earth Map'}</button>
      <button type="button" class="m3-chip-btn" data-act="flat">🧹 ${isFa ? 'صاف کامل' : 'Wipe Flat'}</button>
      <button type="button" class="m3-chip-btn" data-act="clear">↩️ ${isFa ? 'پاکسازی' : 'Clear'}</button>
      <button type="button" class="m3-chip-btn" data-act="water">💧 ${isFa ? 'تخلیه آب' : 'Drain'}</button>
      <button type="button" class="m3-chip-btn" data-act="default">⭐ ${isFa ? 'پیش‌فرض' : 'Default'}</button>
      <button type="button" class="m3-chip-btn" data-act="del">🗑️</button>
    `;
    bindFastTapDirect(this.barEl.querySelector('[data-act="land"]')!, () => this.actions.onEnterPlanet(this.focusedId));
    bindFastTapDirect(this.barEl.querySelector('[data-act="clone"]')!, () => this.actions.onClonePlanet(this.focusedId));
    bindFastTapDirect(this.barEl.querySelector('[data-act="earth"]')!, () => this.actions.onEarthTerrain(this.focusedId));
    bindFastTapDirect(this.barEl.querySelector('[data-act="flat"]')!, () => this.actions.onWipeFlat(this.focusedId));
    bindFastTapDirect(this.barEl.querySelector('[data-act="clear"]')!, () => this.actions.onClearEdits(this.focusedId));
    bindFastTapDirect(this.barEl.querySelector('[data-act="water"]')!, () => this.actions.onClearWater(this.focusedId));
    bindFastTapDirect(this.barEl.querySelector('[data-act="default"]')!, () => this.actions.onSetDefault(this.focusedId));
    bindFastTapDirect(this.barEl.querySelector('[data-act="del"]')!, () => this.actions.onDeletePlanet(this.focusedId));
  }

  public dispose(): void { this.root.remove(); }
}
