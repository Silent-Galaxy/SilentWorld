import {
  DEFAULT_TOUCH_LAYOUT,
  type GameSettings,
  type TouchButtonLayout,
  type TouchControlId,
  type TouchInputState
} from '../../core/GameSettingsDefaults.ts';
import type { LanguageManager } from '../../language/LanguageManager.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import {
  getTouchControlSpec,
  resolveTouchUiMode,
  type TouchButtonKind,
  type TouchUiMode
} from './TouchControlSpecs.ts';
import { TouchLayoutEditor } from './TouchLayoutEditor.ts';

export interface TouchOverlayCallbacks {
  onTouchInput(patch: Partial<TouchInputState>): void;
  onLookDelta(dx: number, dy: number): void;
  onAction(id: 'interact' | 'camera' | 'fly' | 'lights'): void;
  onSaveLayout(layout: Record<TouchControlId, TouchButtonLayout>, customized: boolean): void;
  onExitEditor(): void;
}

const BTN_IDS: readonly Exclude<TouchControlId, 'joystick'>[] = [
  'jump', 'crouch', 'sprint', 'interact', 'camera', 'fly', 'lights'
];

export class TouchControlsOverlay {
  private readonly root: HTMLDivElement;
  private readonly lookZone: HTMLDivElement;
  private readonly joystickEl: HTMLDivElement;
  private readonly knobEl: HTMLDivElement;
  private readonly editor: TouchLayoutEditor;
  private readonly btns = new Map<Exclude<TouchControlId, 'joystick'>, HTMLButtonElement>();
  private readonly isTouchCapable: boolean;

  private settings: GameSettings;
  private lastMode: TouchUiMode = 'foot';
  private stickPointerId: number | null = null;
  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private stickCx = 0;
  private stickCy = 0;
  private stickMaxR = 44;
  private sprintToggled = false;
  private crouchToggled = false;
  private lastUiStateKey = '';
  private readonly btnPointers = new Map<number, TouchButtonKind>();

  constructor(
    container: HTMLElement,
    private readonly langMgr: LanguageManager,
    initial: GameSettings,
    private readonly cb: TouchOverlayCallbacks
  ) {
    this.settings = initial;
    this.isTouchCapable = navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches === true;

    this.root = document.createElement('div');
    this.root.className = 'touch-overlay';
    this.lookZone = document.createElement('div');
    this.lookZone.className = 'touch-look-zone';
    this.joystickEl = document.createElement('div');
    this.joystickEl.className = 'touch-joystick';
    this.knobEl = document.createElement('div');
    this.knobEl.className = 'touch-knob';
    this.joystickEl.appendChild(this.knobEl);
    this.root.append(this.lookZone, this.joystickEl);

    for (const id of BTN_IDS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'touch-btn';
      btn.dataset.ctrl = id;
      btn.dataset.kind = 'action';
      btn.innerHTML = '<span class="tb-icon"></span><small class="tb-lbl"></small>';
      this.btns.set(id, btn);
      this.root.appendChild(btn);
    }

    this.editor = new TouchLayoutEditor(this.root, (ed) => {
      if (ed === 'save') {
        this.setLayoutEditing(false);
        this.cb.onSaveLayout({ ...this.settings.touchLayout }, true);
        this.cb.onExitEditor();
      } else {
        this.settings = { ...this.settings, touchLayoutCustomized: false, touchLayout: { ...DEFAULT_TOUCH_LAYOUT } };
        this.setLayoutEditing(false);
        this.cb.onSaveLayout({ ...DEFAULT_TOUCH_LAYOUT }, false);
        this.cb.onExitEditor();
      }
    });
    container.appendChild(this.root);

    this.bindEvents();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onOrientationResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    this.applySettings(initial);
  }

  public applySettings(s: GameSettings): void {
    this.settings = s;
    const show = this.editor.editing || s.touchMode === 'always' || (s.touchMode === 'auto' && this.isTouchCapable);
    this.root.style.display = show ? 'block' : 'none';
    this.root.style.opacity = String(s.touchOpacity);
    this.editor.applyPositions(this.settings, this.joystickEl, this.btns);
  }

  public setLayoutEditing(editing: boolean): void {
    this.lastUiStateKey = '';
    this.settings = this.editor.setEditing(editing, this.settings);
    this.stickPointerId = null;
    this.lookPointerId = null;
    this.resetModeControls();
    this.applySettings(this.settings);
  }

  private resetModeControls(): void {
    this.sprintToggled = false;
    this.crouchToggled = false;
    this.btnPointers.clear();
    this.cb.onTouchInput({ moveForward: 0, moveRight: 0, jump: false, sprint: false, crouch: false, descend: false, pedalForward: 0 });
  }

  public update(snap: WorldSnapshot): void {
    if (this.root.style.display === 'none') return;
    const mode = resolveTouchUiMode(snap);
    if (mode !== this.lastMode) {
      this.lastMode = mode;
      this.resetModeControls();
    }
    const canAct = mode === 'foot' && Boolean(snap.nearbyMountLabel || snap.nearWardrobe);
    const uiKey = `${this.langMgr.lang}|${mode}|${this.editor.editing ? 1 : 0}|${canAct ? 1 : 0}|${snap.flying ? 1 : 0}|${this.sprintToggled ? 1 : 0}|${this.crouchToggled ? 1 : 0}|${snap.explorerCrouch > 0.4 ? 1 : 0}|${snap.activeVehicle?.headlightsOn ? 1 : 0}|${snap.heli.lightsOn ? 1 : 0}`;
    if (uiKey === this.lastUiStateKey) return;
    this.lastUiStateKey = uiKey;
    const t = this.langMgr.t;

    for (const [id, btn] of this.btns) {
      const spec = getTouchControlSpec(id, mode, snap, t, this.editor.editing);
      btn.style.display = spec.visible ? 'flex' : 'none';
      if (!spec.visible) continue;
      btn.dataset.kind = spec.kind;
      btn.classList.toggle('primary-action', spec.variant === 'primary');
      btn.classList.toggle('gas-action', spec.variant === 'gas');
      btn.classList.toggle('brake-action', spec.variant === 'brake');
      (btn.querySelector('.tb-icon') as HTMLElement).textContent = spec.icon;
      (btn.querySelector('.tb-lbl') as HTMLElement).textContent = spec.label;
    }
    this.editor.updateLabels(t);

    this.btns.get('interact')?.classList.toggle('highlight', mode === 'foot' && Boolean(snap.nearbyMountLabel || snap.nearWardrobe));
    this.btns.get('fly')?.classList.toggle('active', snap.flying);
    this.btns.get('sprint')?.classList.toggle('active', this.sprintToggled && mode !== 'car');
    this.btns.get('crouch')?.classList.toggle('active', mode === 'foot' && (this.crouchToggled || snap.explorerCrouch > 0.4));
    this.btns.get('lights')?.classList.toggle('active', Boolean((mode === 'car' && snap.activeVehicle?.headlightsOn) || (mode === 'heli' && snap.heli.lightsOn)));
  }

  private readonly onResize = (): void => this.editor.applyPositions(this.settings, this.joystickEl, this.btns);
  private readonly onOrientationResize = (): void => {
    this.stickPointerId = null;
    this.lookPointerId = null;
    this.knobEl.style.transform = 'translate(-50%, -50%)';
    this.onResize();
    window.setTimeout(this.onResize, 120);
    window.setTimeout(this.onResize, 280);
  };

  private bindEvents(): void {
    this.joystickEl.addEventListener('pointerdown', (e) => {
      if (this.editor.editing) return this.editor.startDrag('joystick', e);
      e.preventDefault();
      e.stopPropagation();
      try { this.joystickEl.setPointerCapture(e.pointerId); } catch {}
      const r = this.joystickEl.getBoundingClientRect();
      this.stickCx = r.left + r.width * 0.5;
      this.stickCy = r.top + r.height * 0.5;
      this.stickMaxR = Math.max(24, r.width * 0.4);
      this.stickPointerId = e.pointerId;
      this.updateStick(e);
    });

    for (const [id, btn] of this.btns) {
      btn.addEventListener('pointerdown', (e) => {
        if (this.editor.editing) return this.editor.startDrag(id, e);
        e.preventDefault();
        e.stopPropagation();
        try { btn.setPointerCapture(e.pointerId); } catch {}
        const kind = btn.dataset.kind as TouchButtonKind;
        if (kind === 'jumpHold') { this.btnPointers.set(e.pointerId, kind); this.cb.onTouchInput({ jump: true }); }
        else if (kind === 'descendHold') { this.btnPointers.set(e.pointerId, kind); this.cb.onTouchInput({ descend: true }); }
        else if (kind === 'gasHold') { this.btnPointers.set(e.pointerId, kind); this.cb.onTouchInput({ pedalForward: 1 }); }
        else if (kind === 'brakeHold') { this.btnPointers.set(e.pointerId, kind); this.cb.onTouchInput({ pedalForward: -1 }); }
        else if (kind === 'crouchToggle') {
          this.crouchToggled = !this.crouchToggled;
          this.cb.onTouchInput({ crouch: this.crouchToggled });
        } else if (kind === 'sprintToggle') {
          this.sprintToggled = !this.sprintToggled;
          this.cb.onTouchInput({ sprint: this.sprintToggled });
        } else {
          this.cb.onAction(id as 'interact' | 'camera' | 'fly' | 'lights');
        }
      });
      const release = (e: PointerEvent): void => {
        if (this.editor.editing) return;
        const tracked = this.btnPointers.get(e.pointerId) ?? (btn.dataset.kind as TouchButtonKind);
        this.btnPointers.delete(e.pointerId);
        this.releaseBtnKind(tracked);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    }

    this.lookZone.addEventListener('pointerdown', (e) => {
      if (this.editor.editing) return;
      try { this.lookZone.setPointerCapture(e.pointerId); } catch {}
      this.lookPointerId = e.pointerId;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
    });
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  private readonly onMove = (e: PointerEvent): void => {
    const dragged = this.editor.handleMove(e, this.settings);
    if (dragged) {
      this.settings = dragged;
      this.editor.applyPositions(this.settings, this.joystickEl, this.btns);
      return;
    }
    if (e.pointerId === this.stickPointerId) this.updateStick(e);
    else if (e.pointerId === this.lookPointerId) {
      const dx = e.clientX - this.lookLastX;
      const dy = e.clientY - this.lookLastY;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      this.cb.onLookDelta(dx, dy);
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.editor.handleUp(e);
    const held = this.btnPointers.get(e.pointerId);
    if (held) {
      this.btnPointers.delete(e.pointerId);
      this.releaseBtnKind(held);
    }
    if (e.pointerId === this.stickPointerId) {
      this.stickPointerId = null;
      this.knobEl.style.transform = 'translate(-50%, -50%)';
      this.cb.onTouchInput({ moveForward: 0, moveRight: 0 });
    }
    if (e.pointerId === this.lookPointerId) this.lookPointerId = null;
  };

  private releaseBtnKind(kind: TouchButtonKind): void {
    if (kind === 'jumpHold') this.cb.onTouchInput({ jump: false });
    else if (kind === 'descendHold') this.cb.onTouchInput({ descend: false });
    else if (kind === 'gasHold' || kind === 'brakeHold') this.cb.onTouchInput({ pedalForward: 0 });
  }

  private readonly onWindowBlur = (): void => {
    this.stickPointerId = null;
    this.lookPointerId = null;
    this.knobEl.style.transform = 'translate(-50%, -50%)';
    this.resetModeControls();
  };

  private updateStick(e: PointerEvent): void {
    const maxR = this.stickMaxR || 44;
    let dx = e.clientX - this.stickCx;
    let dy = e.clientY - this.stickCy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const nx = dx / maxR;
    const ny = -dy / maxR;
    this.cb.onTouchInput({ moveRight: Math.abs(nx) < 0.12 ? 0 : nx, moveForward: Math.abs(ny) < 0.12 ? 0 : ny });
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onOrientationResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('blur', this.onWindowBlur);
    this.root.remove();
  }
}
