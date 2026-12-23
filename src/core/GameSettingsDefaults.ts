export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type TouchMode = 'auto' | 'always' | 'off';
export type TargetFps = 0 | 30 | 45 | 60;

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
  waterReflection: boolean;
  fsrSharpen: boolean;
  sharpenStrength: number;
  adaptiveRes: boolean;
  fpsGuard: boolean;
  targetFps: TargetFps;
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
  Pick<
    GameSettings,
    'dprScale' | 'shadowQuality' | 'viewDistance' | 'chunkRadius' | 'bloomEnabled' | 'waterReflection' | 'fsrSharpen' | 'sharpenStrength' | 'adaptiveRes' | 'fpsGuard'
  >
> = {
  low: { dprScale: 0.72, shadowQuality: 'off', viewDistance: 280, chunkRadius: 1, bloomEnabled: false, waterReflection: false, fsrSharpen: false, sharpenStrength: 0.5, adaptiveRes: false, fpsGuard: true },
  medium: { dprScale: 0.9, shadowQuality: 'low', viewDistance: 380, chunkRadius: 1, bloomEnabled: false, waterReflection: true, fsrSharpen: false, sharpenStrength: 0.45, adaptiveRes: false, fpsGuard: true },
  high: { dprScale: 1.0, shadowQuality: 'high', viewDistance: 520, chunkRadius: 2, bloomEnabled: true, waterReflection: true, fsrSharpen: false, sharpenStrength: 0.35, adaptiveRes: false, fpsGuard: false },
  ultra: { dprScale: 1.2, shadowQuality: 'ultra', viewDistance: 680, chunkRadius: 3, bloomEnabled: true, waterReflection: true, fsrSharpen: false, sharpenStrength: 0.25, adaptiveRes: false, fpsGuard: false }
};

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) return true;
  if (typeof window !== 'undefined') {
    return window.innerWidth < 820 || window.matchMedia?.('(pointer: coarse)').matches === true;
  }
  return false;
}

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
  const landscape = w > h && h < 500;
  const step = (landscape ? Math.max(48, Math.min(56, h * 0.15)) : Math.max(58, Math.min(76, Math.min(w, h) * 0.185))) * scale;
  const padX = Math.max(landscape ? 30 : 22, w * 0.042);
  const padY = Math.max(landscape ? 16 : 22, h * 0.042);
  const stickHalf = (landscape ? 44 : h < 450 ? 48 : 54) * scale;
  const jx = padX + stickHalf + 6;
  const jy = h - padY - stickHalf - 4;
  const ax = w - padX - 28 * scale;
  const ay = h - padY - 28 * scale;

  return {
    joystick: { x: jx, y: jy },
    jump: { x: ax, y: ay },
    crouch: { x: ax - step * 1.12, y: ay + 2 },
    sprint: { x: ax, y: ay - step * 1.08 },
    interact: { x: ax - step * 1.12, y: ay - step * 1.05 },
    fly: { x: ax, y: ay - step * 2.12 },
    camera: { x: ax - step * 1.12, y: ay - step * 2.1 },
    lights: { x: Math.max(jx + stickHalf + 38 * scale, ax - step * 2.18), y: ay - step * 1.35 }
  };
}

export function createDefaultGameSettings(): GameSettings {
  const mobile = isMobileDevice();
  const preset: Exclude<GraphicsPreset, 'custom'> = mobile ? 'low' : 'medium';
  return {
    graphicsPreset: preset,
    ...GRAPHICS_PRESET_PATCHES[preset],
    targetFps: mobile ? 30 : 0,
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
