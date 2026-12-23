import { createDefaultGameSettings, type GameSettings, type TouchInputState } from '../core/GameSettingsDefaults.ts';
import type { ExplorerInput } from '../model/entities/ExplorerModel.ts';

export interface InputActions {
  onToggleFly(): void;
  onCycleTime(): void;
  onCopyCoords(): void;
  onInspectEntity(): void;
  onToggleLang(): void;
  onEnterExit(): void;
  onToggleLights(): void;
  onResetVehicle(): void;
  onLookDelta(dYaw: number, dPitch: number): void;
  onToggleHandling(): void;
  onToggleSpawner(): void;
  onToggleCamera(): void;
  onToggleMap(): void;
  onToggleSettings(): void;
  onToggleCreator(): void;
  onCreatorPointerDown?(clientX: number, clientY: number, button: number): void;
  onCreatorPointerMove?(clientX: number, clientY: number): void;
  onCreatorPointerUp?(): void;
  onCreatorWheel?(deltaY: number, shiftKey: boolean): void;
  onToggleSpaceView?(): void;
  onAdjustBrushRadius?(delta: number): void;
  onUserGesture(): void;
  onPointerLockChange(locked: boolean): void;
}

export class InputController {
  private readonly keys = new Set<string>();
  private readonly actions: InputActions;
  private readonly target: HTMLElement;
  private skipFirstLockedMove = false;
  private dragging = false;
  private dragMoved = false;
  private dragButton = -1;
  private lastDragX = 0;
  private lastDragY = 0;
  private crouchToggled = false;
  private lastPointerType = 'mouse';
  private settings: GameSettings = createDefaultGameSettings();
  private layoutEditing = false;
  private keybindCapture = false;
  private creatorOpen = false;
  private creatorBrushActive = false;
  private readonly touch: TouchInputState = { moveForward: 0, moveRight: 0, jump: false, sprint: false, crouch: false, descend: false, pedalForward: 0 };

  public applySettings(s: GameSettings): void { this.settings = s; }
  public setLayoutEditing(editing: boolean): void { this.layoutEditing = editing; }
  public setKeybindCapture(capturing: boolean): void { this.keybindCapture = capturing; }
  public setCreatorMode(open: boolean, brushActive: boolean): void {
    this.creatorOpen = open;
    this.creatorBrushActive = open && brushActive;
    this.crouchToggled = false;
    this.dragging = false;
    this.dragButton = -1;
    if (open && document.pointerLockElement === this.target) {
      document.exitPointerLock?.();
    }
  }
  public setTouchInput(patch: Partial<TouchInputState>): void { Object.assign(this.touch, patch); }
  public pushLookDelta(dx: number, dy: number): void {
    const sens = 0.0028 * this.settings.lookSensitivity;
    this.actions.onLookDelta(-dx * sens, -dy * sens * (this.settings.invertY ? -1 : 1));
  }

  constructor(target: HTMLElement, actions: InputActions) {
    this.target = target;
    this.actions = actions;

    target.addEventListener('click', this.onCanvasClick);
    target.addEventListener('pointerdown', this.onPointerDown);
    target.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('contextmenu', this.onContextMenu);
    target.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('pointerlockerror', this.onLockError);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('pointermove', this.onTouchPointerMove);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('beforeunload', this.onBeforeUnload);
  }

  public sample(): ExplorerInput {
    const kb = this.settings.keybinds;
    const kFwd = (this.isDown(kb.forward, 'ArrowUp') ? 1 : 0) - (this.isDown(kb.backward, 'ArrowDown') ? 1 : 0);
    const kRight = (this.isDown(kb.right, 'ArrowRight') ? 1 : 0) - (this.isDown(kb.left, 'ArrowLeft') ? 1 : 0);
    const tFwd = this.touch.pedalForward ? this.touch.pedalForward : this.touch.moveForward;
    const fwd = Math.max(-1, Math.min(1, kFwd + tFwd));
    const right = Math.max(-1, Math.min(1, kRight + this.touch.moveRight));
    const jump = this.isDown(kb.jump) || this.touch.jump;
    const up = (jump ? 1 : 0) - (this.isDown('KeyQ') || Boolean(this.touch.descend) ? 1 : 0);

    return {
      moveForward: fwd,
      moveRight: right,
      moveUp: up,
      yaw: 0,
      pitch: 0,
      sprint: this.isDown(kb.sprint, 'ShiftRight') || this.touch.sprint,
      jump,
      crouch: this.crouchToggled || this.isDown(kb.crouch) || this.touch.crouch
    };
  }

  private isDown(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.creatorOpen) e.preventDefault();
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.creatorOpen) {
      e.preventDefault();
      this.actions.onCreatorWheel?.(e.deltaY, e.shiftKey);
    }
  };

  private readonly onCanvasClick = (): void => {
    this.actions.onUserGesture();
    if (this.creatorOpen) return;
    if (this.dragMoved) {
      this.dragMoved = false;
      return;
    }
    if (this.lastPointerType !== 'touch' && !this.layoutEditing && document.pointerLockElement !== this.target) {
      this.requestLockSafe();
    }
  };

  private requestLockSafe(): void {
    try {
      const req = this.target.requestPointerLock?.({ unadjustedMovement: true }) as unknown;
      if (req && typeof (req as Promise<void>).catch === 'function') {
        void (req as Promise<void>).catch(() => { try { void this.target.requestPointerLock?.(); } catch {} });
      }
    } catch {
      try { void this.target.requestPointerLock?.(); } catch {}
    }
  }

  private readonly onLockChange = (): void => {
    const locked = document.pointerLockElement === this.target;
    const kbLock = (navigator as { keyboard?: { lock?: (k: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
    if (locked) {
      this.skipFirstLockedMove = true;
      this.dragging = false;
      void kbLock?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyC', 'Space']).catch(() => undefined);
    } else {
      kbLock?.unlock?.();
    }
    this.actions.onPointerLockChange(locked);
  };
  private readonly onLockError = (): void => this.actions.onPointerLockChange(false);

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.lastPointerType = e.pointerType || 'mouse';
    if (this.creatorOpen) {
      if (e.button === 0 && this.creatorBrushActive) {
        this.dragButton = 0;
        this.actions.onCreatorPointerDown?.(e.clientX, e.clientY, e.button);
        return;
      }
      if (e.button === 2 || e.button === 1 || (e.button === 0 && !this.creatorBrushActive)) {
        this.dragging = true;
        this.dragButton = e.button;
        this.dragMoved = false;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        return;
      }
    }
    if (this.layoutEditing || document.pointerLockElement === this.target || e.button !== 0) return;
    this.dragging = true;
    this.dragButton = 0;
    this.dragMoved = false;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.button === 2 || e.button === 1 || this.dragButton === e.button) {
      this.dragging = false;
    }
    if (this.creatorBrushActive && (e.button === 0 || this.dragButton === 0)) {
      this.actions.onCreatorPointerUp?.();
    }
    if (this.dragButton === e.button) this.dragButton = -1;
  };

  private readonly onTouchPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') return;
    if (this.creatorOpen && !this.dragging && this.creatorBrushActive && this.dragButton === 0) {
      this.actions.onCreatorPointerMove?.(e.clientX, e.clientY);
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    const sens = 0.0022 * this.settings.lookSensitivity;
    const inv = this.settings.invertY ? -1 : 1;
    if (document.pointerLockElement === this.target) {
      if (this.skipFirstLockedMove) {
        this.skipFirstLockedMove = false;
        return;
      }
      const maxJump = Math.max(180, window.innerWidth * 0.25);
      if (Math.abs(e.movementX) > maxJump || Math.abs(e.movementY) > maxJump) return;
      this.actions.onLookDelta(-e.movementX * sens, -e.movementY * sens * inv);
      return;
    }
    if (this.creatorOpen && !this.dragging) {
      if (this.creatorBrushActive) this.actions.onCreatorPointerMove?.(e.clientX, e.clientY);
      return;
    }
    if (!this.dragging || this.layoutEditing) return;
    const dx = e.clientX - this.lastDragX;
    const dy = e.clientY - this.lastDragY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) > 2) this.dragMoved = true;
    this.actions.onLookDelta(-dx * sens * 1.15, -dy * sens * 1.15 * inv);
  };
  private readonly onBlur = (): void => { this.keys.clear(); this.dragging = false; this.crouchToggled = false; };

  private readonly onBeforeUnload = (e: BeforeUnloadEvent): void => {
    if (document.pointerLockElement === this.target) { e.preventDefault(); e.returnValue = ''; }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.actions.onUserGesture();
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      if (e.code === 'Space' || e.code.startsWith('Arrow') || (e.ctrlKey && !e.shiftKey && !e.altKey)) e.preventDefault();
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    }
    this.keys.add(e.code);
    if (e.repeat || this.keybindCapture || ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey)) return;
    const kb = this.settings.keybinds;
    if (e.code === 'KeyC' && e.shiftKey) this.actions.onInspectEntity();
    else if (e.code === 'KeyC' && e.altKey) this.actions.onCopyCoords();
    else if (e.code === kb.crouch && !this.creatorOpen) this.crouchToggled = !this.crouchToggled;
    else if (e.code === kb.jump || e.code === kb.sprint || e.code === 'ShiftRight') this.crouchToggled = false;
    else if (e.code === kb.fly) this.actions.onToggleFly();
    else if (e.code === kb.timeCycle) this.actions.onCycleTime();
    else if (e.code === 'KeyL') this.actions.onToggleLang();
    else if (e.code === kb.interact) this.actions.onEnterExit();
    else if (e.code === kb.lights) this.actions.onToggleLights();
    else if (e.code === kb.resetVehicle) this.actions.onResetVehicle();
    else if (e.code === kb.handling) this.actions.onToggleHandling();
    else if (e.code === kb.spawner) this.actions.onToggleSpawner();
    else if (e.code === kb.camera) this.actions.onToggleCamera();
    else if (e.code === 'KeyM') this.actions.onToggleMap();
    else if (e.code === 'KeyB') this.actions.onToggleCreator();
    else if (e.code === 'KeyG' && this.creatorOpen) this.actions.onToggleSpaceView?.();
    else if (e.code === 'BracketLeft' && this.creatorOpen) this.actions.onAdjustBrushRadius?.(-4);
    else if (e.code === 'BracketRight' && this.creatorOpen) this.actions.onAdjustBrushRadius?.(4);
    else if (e.code === 'KeyO' || e.code === 'F10' || (e.code === 'Escape' && !document.pointerLockElement)) this.actions.onToggleSettings();
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => { this.keys.delete(e.code); };

  public dispose(): void {
    this.target.removeEventListener('click', this.onCanvasClick);
    this.target.removeEventListener('pointerdown', this.onPointerDown);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('pointerlockerror', this.onLockError);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('pointermove', this.onTouchPointerMove);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    this.target.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('contextmenu', this.onContextMenu);
    this.target.removeEventListener('wheel', this.onWheel);
  }
}