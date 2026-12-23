import type { LanguageManager } from '../../language/LanguageManager.ts';
import { CREATOR_TOOLS, type CreatorToolSpec } from './CreatorPanelDom.ts';
import { bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';

export interface CreatorDockActions {
  onSelectTool(tool: CreatorToolSpec['id']): void;
  onTogglePlaytest(): void;
  onToggleSpace(): void;
  onToggleGrid(): void;
  onOpenMap(): void;
  onOpenDetails(): void;
  onUndo(): void;
  onRedo(): void;
  onSaveNow(): void;
  onClose(): void;
}

export class CreatorDockView {
  private readonly topBar: HTMLDivElement;
  private readonly rail: HTMLDivElement;
  private lastLang = '';

  constructor(
    container: HTMLElement,
    private readonly langMgr: LanguageManager,
    private readonly actions: CreatorDockActions
  ) {
    this.topBar = document.createElement('div');
    this.topBar.className = 'm3-cr-topbar m3-surface';
    this.topBar.style.display = 'none';

    this.rail = document.createElement('div');
    this.rail.className = 'm3-cr-rail m3-surface';
    this.rail.style.display = 'none';

    stopTouchLeak(this.topBar);
    stopTouchLeak(this.rail);
    container.append(this.topBar, this.rail);
    this.rebuild();
  }

  public setOpen(open: boolean): void {
    this.topBar.style.display = open ? 'flex' : 'none';
    this.rail.style.display = open ? 'flex' : 'none';
    if (open && this.lastLang !== this.langMgr.lang) this.rebuild();
  }

  public sync(
    activeTool: CreatorToolSpec['id'],
    detachedCam: boolean,
    spaceView: boolean,
    gridOn: boolean,
    planetName: string,
    canUndo: boolean,
    canRedo: boolean,
    hasCopy: boolean
  ): void {
    if (this.topBar.style.display === 'none') return;
    if (this.lastLang !== this.langMgr.lang) this.rebuild();
    const isFa = this.langMgr.lang === 'fa';

    for (const btn of this.rail.querySelectorAll<HTMLButtonElement>('[data-dock-tool]')) {
      const id = btn.dataset.dockTool;
      btn.classList.toggle('active', id === activeTool);
      if (id === 'paste_area') btn.disabled = !hasCopy;
    }
    const brand = this.topBar.querySelector('[data-el="planetPill"]');
    if (brand) brand.textContent = `🪐 ${planetName}`;
    const playBtn = this.topBar.querySelector<HTMLButtonElement>('[data-dock-act="play"]');
    if (playBtn) {
      playBtn.classList.toggle('primary', !detachedCam);
      playBtn.textContent = detachedCam ? (isFa ? '👤 تست کاراکتر' : '👤 Play') : (isFa ? '🎥 دوربین' : '🎥 Editor');
    }
    this.topBar.querySelector<HTMLButtonElement>('[data-dock-act="space"]')?.classList.toggle('primary', spaceView);
    this.topBar.querySelector<HTMLButtonElement>('[data-dock-act="grid"]')?.classList.toggle('primary', gridOn);
    const undoBtn = this.topBar.querySelector<HTMLButtonElement>('[data-dock-act="undo"]');
    if (undoBtn) undoBtn.disabled = !canUndo;
    const redoBtn = this.topBar.querySelector<HTMLButtonElement>('[data-dock-act="redo"]');
    if (redoBtn) redoBtn.disabled = !canRedo;
  }

  private rebuild(): void {
    const isFa = this.langMgr.lang === 'fa';
    this.lastLang = isFa ? 'fa' : 'en';

    this.topBar.innerHTML = `
      <span class="m3-cr-brand" data-el="planetPill">🪐 Studio</span>
      <button type="button" class="m3-chip-btn" data-dock-act="play"></button>
      <button type="button" class="m3-chip-btn" data-dock-act="space">🚀 ${isFa ? 'فضا' : 'Space'}</button>
      <button type="button" class="m3-chip-btn" data-dock-act="grid">#️⃣ ${isFa ? 'شبکه' : 'Grid'}</button>
      <button type="button" class="m3-chip-btn" data-dock-act="details">🐾 ${isFa ? 'جزئیات' : 'Details'}</button>
      <button type="button" class="m3-chip-btn" data-dock-act="map">🗺️ ${isFa ? 'نقشه' : 'Map'}</button>
      <button type="button" class="m3-chip-btn" data-dock-act="undo">↩️</button>
      <button type="button" class="m3-chip-btn" data-dock-act="redo">↪️</button>
      <button type="button" class="m3-chip-btn primary" data-dock-act="save">💾 ${isFa ? 'ذخیره' : 'Save'}</button>
      <button type="button" class="m3-chip-btn" data-dock-act="close">✖</button>
    `;

    this.rail.innerHTML = CREATOR_TOOLS
      .map((t) => `${t.dividerBefore ? '<span class="m3-rail-div"></span>' : ''}<button type="button" class="m3-rail-btn" data-dock-tool="${t.id}"><span>${t.icon}</span><small>${isFa ? t.fa : t.en}</small></button>`)
      .join('');

    for (const btn of this.rail.querySelectorAll<HTMLButtonElement>('[data-dock-tool]')) {
      bindFastTapDirect(btn, () => this.actions.onSelectTool(btn.dataset.dockTool as CreatorToolSpec['id']));
    }
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="play"]')!, () => this.actions.onTogglePlaytest());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="space"]')!, () => this.actions.onToggleSpace());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="grid"]')!, () => this.actions.onToggleGrid());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="details"]')!, () => this.actions.onOpenDetails());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="map"]')!, () => this.actions.onOpenMap());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="undo"]')!, () => this.actions.onUndo());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="redo"]')!, () => this.actions.onRedo());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="save"]')!, () => this.actions.onSaveNow());
    bindFastTapDirect(this.topBar.querySelector('[data-dock-act="close"]')!, () => this.actions.onClose());
  }
}
