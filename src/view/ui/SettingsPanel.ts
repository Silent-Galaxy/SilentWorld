import type { GameSettings } from '../../core/GameSettingsDefaults.ts';
import { stopTouchLeak } from './TapHelper.ts';
import type { LanguageManager } from '../../language/LanguageManager.ts';
import { bindSettingsPanelEvents, type SettingsBindState } from './SettingsEvents.ts';
import { renderSettingsTabHtml, type SettingsTabId } from './SettingsTabsRenderer.ts';

export interface SettingsPanelCallbacks {
  onUpdate(next: GameSettings): void;
  onResetAll(): GameSettings;
  onSetTimeHours(hours: number): void;
  onKeybindCapture(capturing: boolean): void;
  onEnterLayoutEditor(): void;
  onClose(): void;
}

export class SettingsPanel {
  private readonly backdrop: HTMLDivElement;
  private readonly state: SettingsBindState;
  private open = false;
  private openedAtMs = 0;
  private backdropDown = false;

  constructor(
    container: HTMLElement,
    private readonly langMgr: LanguageManager,
    initial: GameSettings,
    private readonly callbacks: SettingsPanelCallbacks
  ) {
    this.state = { settings: initial, activeTab: 'graphics', capturingKey: null, currentTimeHours: 11.5 };
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'm3-modal-backdrop';
    this.backdrop.style.display = 'none';
    stopTouchLeak(this.backdrop);
    this.backdrop.addEventListener('pointerdown', (e) => {
      this.backdropDown = e.target === this.backdrop;
    });
    this.backdrop.addEventListener('click', (e) => {
      e.stopPropagation();
      const canClose = this.backdropDown && e.target === this.backdrop && performance.now() - this.openedAtMs > 380;
      this.backdropDown = false;
      if (canClose) this.setOpen(false);
    });
    this.backdrop.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keydown', this.onWindowCaptureKey, true);
    container.appendChild(this.backdrop);
  }

  public isOpen(): boolean { return this.open; }

  public setOpen(open: boolean, timeHours = this.state.currentTimeHours): void {
    this.open = open;
    this.state.currentTimeHours = timeHours;
    this.state.capturingKey = null;
    this.callbacks.onKeybindCapture(false);
    this.backdrop.style.display = open ? 'grid' : 'none';
    if (open) {
      document.exitPointerLock?.();
      this.openedAtMs = performance.now();
      this.render();
    } else {
      this.callbacks.onClose();
    }
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.state.capturingKey) e.stopPropagation();
  };

  private readonly onWindowCaptureKey = (e: KeyboardEvent): void => {
    if (!this.open || !this.state.capturingKey) return;
    e.preventDefault();
    e.stopPropagation();
    const target = this.state.capturingKey;
    this.state.capturingKey = null;
    this.callbacks.onKeybindCapture(false);
    if (e.code !== 'Escape') {
      this.commit({ ...this.state.settings, keybinds: { ...this.state.settings.keybinds, [target]: e.code } });
    }
    this.render();
  };

  private commit(next: GameSettings): void {
    this.state.settings = next;
    this.callbacks.onUpdate(next);
  }

  private render(): void {
    const t = this.langMgr.t;
    const tabs: { id: SettingsTabId; label: string }[] = [
      { id: 'graphics', label: t.tabGraphics },
      { id: 'worldAudio', label: t.tabWorldAudio },
      { id: 'controls', label: t.tabControls },
      { id: 'mobile', label: t.tabMobile }
    ];
    const tabBtns = tabs.map((tb) => `<button type="button" class="m3-tab ${this.state.activeTab === tb.id ? 'active' : ''}" data-tab="${tb.id}">${tb.label}</button>`).join('');

    const prevScroll = this.backdrop.querySelector('.m3-dialog-body')?.scrollTop ?? 0;
    this.backdrop.innerHTML = `
      <div class="m3-dialog">
        <div class="m3-dialog-head">
          <h2>${t.settingsTitle}</h2>
          <button type="button" class="hp-close" data-act="close">✕</button>
        </div>
        <div class="m3-tabs">${tabBtns}</div>
        <div class="m3-dialog-body">${renderSettingsTabHtml(this.state.activeTab, this.state.settings, t, this.state.currentTimeHours, this.state.capturingKey)}</div>
        <div class="m3-dialog-foot">
          <button type="button" class="m3-btn danger" data-act="resetAll">${t.resetAllSettings}</button>
          <button type="button" class="m3-btn tonal" data-act="close">${t.wardrobeClose}</button>
        </div>
      </div>
    `;
    const bodyEl = this.backdrop.querySelector('.m3-dialog-body');
    if (bodyEl) bodyEl.scrollTop = prevScroll;
    bindSettingsPanelEvents(this.backdrop, this.state, {
      commit: (next) => this.commit(next),
      close: () => this.setOpen(false),
      render: () => this.render(),
      callbacks: this.callbacks
    });
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onWindowCaptureKey, true);
    this.backdrop.remove();
  }
}
