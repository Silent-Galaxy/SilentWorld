import {
  createDefaultGameSettings,
  DEFAULT_KEYBINDS,
  DEFAULT_TOUCH_LAYOUT,
  GRAPHICS_PRESET_PATCHES,
  type GameSettings,
  type GraphicsPreset,
  type KeyActionId,
  type TouchControlId
} from './GameSettingsDefaults.ts';
import { clamp } from './MathUtils.ts';
import { readStorageJson, removeStorageKey, writeStorageJson } from './StorageHelper.ts';

const SETTINGS_STORAGE_KEY = 'silentworld_settings_v4';

export function sanitizeSettings(raw: Partial<GameSettings> | null): GameSettings {
  const def = createDefaultGameSettings();
  if (!raw || typeof raw !== 'object') return def;

  const keybinds = { ...DEFAULT_KEYBINDS };
  if (raw.keybinds && typeof raw.keybinds === 'object') {
    for (const k of Object.keys(DEFAULT_KEYBINDS) as KeyActionId[]) {
      const code = raw.keybinds[k];
      if (typeof code === 'string' && code.length > 0 && code.length <= 24) keybinds[k] = code;
    }
  }

  const touchLayout = { ...DEFAULT_TOUCH_LAYOUT };
  if (raw.touchLayout && typeof raw.touchLayout === 'object') {
    for (const k of Object.keys(DEFAULT_TOUCH_LAYOUT) as TouchControlId[]) {
      const pt = raw.touchLayout[k];
      if (pt && typeof pt.xPct === 'number' && typeof pt.yPct === 'number') {
        touchLayout[k] = { xPct: clamp(pt.xPct, 6, 94), yPct: clamp(pt.yPct, 10, 92) };
      }
    }
  }

  return {
    graphicsPreset: raw.graphicsPreset ?? def.graphicsPreset,
    dprScale: clamp(Number(raw.dprScale ?? def.dprScale), 0.5, 1.5),
    shadowQuality: raw.shadowQuality ?? def.shadowQuality,
    viewDistance: clamp(Number(raw.viewDistance ?? def.viewDistance), 260, 740),
    chunkRadius: clamp(Math.round(Number(raw.chunkRadius ?? def.chunkRadius)), 1, 3),
    bloomEnabled: typeof raw.bloomEnabled === 'boolean' ? raw.bloomEnabled : def.bloomEnabled,
    fsrSharpen: typeof raw.fsrSharpen === 'boolean' ? raw.fsrSharpen : def.fsrSharpen,
    sharpenStrength: clamp(Number(raw.sharpenStrength ?? def.sharpenStrength), 0, 1),
    adaptiveRes: typeof raw.adaptiveRes === 'boolean' ? raw.adaptiveRes : def.adaptiveRes,
    fpsGuard: typeof raw.fpsGuard === 'boolean' ? raw.fpsGuard : def.fpsGuard,
    brightness: clamp(Number(raw.brightness ?? def.brightness), 0.65, 1.65),
    nightBrightness: clamp(Number(raw.nightBrightness ?? def.nightBrightness), 0.8, 1.6),
    fov: clamp(Math.round(Number(raw.fov ?? def.fov)), 56, 96),
    timeSpeed: clamp(Number(raw.timeSpeed ?? def.timeSpeed), 0, 4),
    audioEnabled: typeof raw.audioEnabled === 'boolean' ? raw.audioEnabled : def.audioEnabled,
    masterVolume: clamp(Number(raw.masterVolume ?? def.masterVolume), 0, 1),
    lookSensitivity: clamp(Number(raw.lookSensitivity ?? def.lookSensitivity), 0.35, 2.5),
    invertY: Boolean(raw.invertY ?? def.invertY),
    touchMode: raw.touchMode ?? def.touchMode,
    touchScale: clamp(Number(raw.touchScale ?? def.touchScale), 0.75, 1.4),
    touchOpacity: clamp(Number(raw.touchOpacity ?? def.touchOpacity), 0.35, 1.0),
    keybinds,
    touchLayout,
    touchLayoutCustomized: Boolean(raw.touchLayoutCustomized ?? def.touchLayoutCustomized)
  };
}

export function loadGameSettings(): GameSettings {
  const stored = readStorageJson<Partial<GameSettings> | null>(SETTINGS_STORAGE_KEY, null);
  return sanitizeSettings(stored);
}

export function saveGameSettings(settings: GameSettings): void {
  writeStorageJson(SETTINGS_STORAGE_KEY, settings);
}

export function resetAllGameSettings(): GameSettings {
  removeStorageKey(SETTINGS_STORAGE_KEY);
  return createDefaultGameSettings();
}

export function applyPresetToSettings(
  current: GameSettings,
  preset: Exclude<GraphicsPreset, 'custom'>
): GameSettings {
  return {
    ...current,
    graphicsPreset: preset,
    ...GRAPHICS_PRESET_PATCHES[preset]
  };
}
