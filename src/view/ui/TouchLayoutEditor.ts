import {
  computeStandardTouchLayout,
  DEFAULT_TOUCH_LAYOUT,
  type GameSettings,
  type TouchButtonLayout,
  type TouchControlId
} from '../../core/GameSettingsDefaults.ts';
import { clamp } from '../../core/MathUtils.ts';
import type { LocaleDict } from '../../language/localesTypes.ts';

export class TouchLayoutEditor {
  public editing = false;
  private readonly bar: HTMLDivElement;
  private dragId: TouchControlId | null = null;
  private dragPointerId: number | null = null;

  constructor(
    private readonly root: HTMLDivElement,
    onAction: (action: 'save' | 'reset') => void
  ) {
    this.bar = document.createElement('div');
    this.bar.className = 'touch-editor-bar m3-surface';
    this.bar.style.display = 'none';
    this.bar.innerHTML = '<button type="button" class="m3-btn primary" data-ed="save"></button><button type="button" class="m3-btn tonal" data-ed="reset"></button>';
    this.root.appendChild(this.bar);
    this.bar.addEventListener('click', (e) => {
      e.stopPropagation();
      const ed = (e.target as HTMLElement).closest<HTMLElement>('[data-ed]')?.dataset.ed;
      if (ed === 'save' || ed === 'reset') onAction(ed);
    });
  }

  public setEditing(editing: boolean, settings: GameSettings): GameSettings {
    this.editing = editing;
    let nextSettings = settings;
    if (editing && !settings.touchLayoutCustomized) {
      const vw = this.root.clientWidth || window.visualViewport?.width || window.innerWidth;
      const vh = this.root.clientHeight || window.visualViewport?.height || window.innerHeight;
      const std = computeStandardTouchLayout(vw, vh, settings.touchScale);
      const next = { ...settings.touchLayout };
      for (const k of Object.keys(std) as TouchControlId[]) {
        next[k] = {
          xPct: (std[k].x / Math.max(1, vw)) * 100,
          yPct: (std[k].y / Math.max(1, vh)) * 100
        };
      }
      nextSettings = { ...settings, touchLayout: next };
    }
    this.root.classList.toggle('editing', editing);
    this.bar.style.display = editing ? 'flex' : 'none';
    return nextSettings;
  }

  public updateLabels(t: LocaleDict): void {
    (this.bar.querySelector('[data-ed="save"]') as HTMLElement).textContent = t.finishLayoutBtn;
    (this.bar.querySelector('[data-ed="reset"]') as HTMLElement).textContent = t.resetLayoutBtn;
  }

  public applyPositions(
    settings: GameSettings,
    joystickEl: HTMLElement,
    btns: Map<Exclude<TouchControlId, 'joystick'>, HTMLButtonElement>
  ): void {
    const sc = settings.touchScale;
    const useCustom = settings.touchLayoutCustomized || this.editing;
    const vw = this.root.clientWidth || window.visualViewport?.width || window.innerWidth;
    const vh = this.root.clientHeight || window.visualViewport?.height || window.innerHeight;
    const std = computeStandardTouchLayout(vw, vh, sc);
    const place = (el: HTMLElement, id: TouchControlId): void => {
      const custom: TouchButtonLayout = settings.touchLayout[id] ?? DEFAULT_TOUCH_LAYOUT[id];
      el.style.left = useCustom ? `${custom.xPct}%` : `${std[id].x}px`;
      el.style.top = useCustom ? `${custom.yPct}%` : `${std[id].y}px`;
      el.style.transform = `translate(-50%, -50%) scale(${sc})`;
    };
    place(joystickEl, 'joystick');
    for (const [id, btn] of btns) place(btn, id);
  }

  public startDrag(id: TouchControlId, e: PointerEvent): void {
    e.preventDefault();
    e.stopPropagation();
    this.dragId = id;
    this.dragPointerId = e.pointerId;
  }

  public handleMove(e: PointerEvent, settings: GameSettings): GameSettings | null {
    if (!this.editing || !this.dragId || e.pointerId !== this.dragPointerId) return null;
    const xPct = clamp((e.clientX / Math.max(1, window.innerWidth)) * 100, 6, 94);
    const yPct = clamp((e.clientY / Math.max(1, window.innerHeight)) * 100, 10, 92);
    return {
      ...settings,
      touchLayoutCustomized: true,
      touchLayout: { ...settings.touchLayout, [this.dragId]: { xPct, yPct } }
    };
  }

  public handleUp(e: PointerEvent): void {
    if (e.pointerId === this.dragPointerId) {
      this.dragId = null;
      this.dragPointerId = null;
    }
  }
}