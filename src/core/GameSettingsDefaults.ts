export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type TouchMode = 'auto' | 'always' | 'off';

export type KeyActionId =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'jump'
  | 'sprint'
  | 'crouch'
  | 'interact'
  | 'camera'
  | 'fly'
  | 'lights'
  | 'handling'
  | 'spawner'
  | 'timeCycle'
  | 'resetVehicle';

export type TouchControlId =
  | 'joystick'
  | 'jump'
  | 'crouch'
  | 'sprint'
  | 'interact'
  | 'camera'
  | 'fly'
  | 'lights';

export interface TouchButtonLayout {
  readonly xPct: number;
  readonly yPct: number;
}

export interface TouchInputState {
  moveForward: number;
  moveRight: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
  descend?: boolean;
  pedalForward?: number;
}

export interface GameSettings {
  graphicsPreset: GraphicsPreset;
  dprScale: number;
  shadowQuality: ShadowQuality;
  viewDistance: number;
  chunkRadius: number;
  bloomEnabled: boolean;
  brightness: number;
  nightBrightness: number;
  fov: number;
  timeSpeed: number;
  audioEnabled: boolean;
  masterVolume: number;
  lookSensitivity: number;
  invertY: boolean;
  touchMode: TouchMode;
  touchScale: number;
  touchOpacity: number;
  keybinds: Record<KeyActionId, string>;
  touchLayout: Record<TouchControlId, TouchButtonLayout>;
  touchLayoutCustomized: boolean;
}

export const GRAPHICS_PRESET_PATCHES: Record<
  Exclude<GraphicsPreset, 'custom'>,
  Pick<GameSettings, 'dprScale' | 'shadowQuality' | 'viewDistance' | 'chunkRadius' | 'bloomEnabled'>
> = {
  low: { dprScale: 0.75, shadowQuality: 'off', viewDistance: 320, chunkRadius: 1, bloomEnabled: false },
  medium: { dprScale: 1.0, shadowQuality: 'medium', viewDistance: 460, chunkRadius: 2, bloomEnabled: true },
  high: { dprScale: 1.15, shadowQuality: 'high', viewDistance: 580, chunkRadius: 2, bloomEnabled: true },
  ultra: { dprScale: 1.4, shadowQuality: 'ultra', viewDistance: 720, chunkRadius: 3, bloomEnabled: true }
};

export const DEFAULT_KEYBINDS: Record<KeyActionId, string> = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  crouch: 'KeyC',
  interact: 'KeyE',
  camera: 'KeyV',
  fly: 'KeyF',
  lights: 'KeyH',
  handling: 'KeyG',
  spawner: 'KeyB',
  timeCycle: 'KeyT',
  resetVehicle: 'KeyR'
};

export const DEFAULT_TOUCH_LAYOUT: Record<TouchControlId, TouchButtonLayout> = {
  joystick: { xPct: 16, yPct: 80 },
  jump: { xPct: 87, yPct: 83 },
  crouch: { xPct: 71, yPct: 84 },
  sprint: { xPct: 87, yPct: 66 },
  interact: { xPct: 71, yPct: 67 },
  fly: { xPct: 87, yPct: 50 },
  camera: { xPct: 71, yPct: 50 },
  lights: { xPct: 56, yPct: 73 }
};

export function computeStandardTouchLayout(
  viewW: number,
  viewH: number,
  scale: number
): Record<TouchControlId, { x: number; y: number }> {
  const w = Math.max(320, viewW);
  const h = Math.max(320, viewH);
  const compact = h < 450;
  const step = Math.max(58, Math.min(78, Math.min(w, h) * 0.185)) * scale;
  const padX = Math.max(22, w * 0.045);
  const padY = Math.max(22, h * 0.045);
  const stickHalf = (compact ? 48 : 54) * scale;
  const jx = padX + stickHalf + 8;
  const jy = h - padY - stickHalf - 6;
  const ax = w - padX - 34 * scale;
  const ay = h - padY - 36 * scale;

  return {
    joystick: { x: jx, y: jy },
    jump: { x: ax, y: ay },
    crouch: { x: ax - step * 1.12, y: ay + 2 },
    sprint: { x: ax, y: ay - step * 1.1 },
    interact: { x: ax - step * 1.12, y: ay - step * 1.06 },
    fly: { x: ax, y: ay - step * 2.16 },
    camera: { x: ax - step * 1.12, y: ay - step * 2.14 },
    lights: { x: Math.max(jx + stickHalf + 42 * scale, ax - step * 2.18), y: ay - step * 1.5 }
  };
}

export function createDefaultGameSettings(): GameSettings {
  return {
    graphicsPreset: 'medium',
    dprScale: 1.0,
    shadowQuality: 'medium',
    viewDistance: 460,
    chunkRadius: 2,
    bloomEnabled: true,
    brightness: 1.0,
    nightBrightness: 1.05,
    fov: 72,
    timeSpeed: 1.0,
    audioEnabled: true,
    masterVolume: 0.85,
    lookSensitivity: 1.0,
    invertY: false,
    touchMode: 'auto',
    touchScale: 1.0,
    touchOpacity: 0.82,
    keybinds: { ...DEFAULT_KEYBINDS },
    touchLayout: { ...DEFAULT_TOUCH_LAYOUT },
    touchLayoutCustomized: false
  };
}
