import {
  DEFAULT_TOUCH_LAYOUT,
  type GameSettings,
  type GraphicsPreset,
  type KeyActionId,
  type ShadowQuality,
  type TargetFps, type TouchMode
} from '../../core/GameSettingsDefaults.ts';
import { applyPresetToSettings } from '../../core/GameSettingsStore.ts';
import { formatWorldClock } from '../../model/world/WorldTimeController.ts';
import { bindFastTapDirect } from './TapHelper.ts';
import type { SettingsPanelCallbacks } from './SettingsPanel.ts';
import type { SettingsTabId } from './SettingsTabsRenderer.ts';

export interface SettingsBindState {
  settings: GameSettings;
  activeTab: SettingsTabId;
  capturingKey: KeyActionId | null;
  currentTimeHours: number;
}

export interface SettingsBindActions {
  commit(next: GameSettings): void;
  close(): void;
  render(): void;
  callbacks: SettingsPanelCallbacks;
}

export function bindSettingsPanelEvents(
  backdrop: HTMLElement,
  state: SettingsBindState,
  actions: SettingsBindActions
): void {
  backdrop.querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => {
    bindFastTapDirect(el, () => {
      state.activeTab = el.dataset.tab as SettingsTabId;
      state.capturingKey = null;
      actions.callbacks.onKeybindCapture(false);
      actions.render();
    });
  });

  backdrop.querySelectorAll<HTMLInputElement>('[data-slider]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const id = inp.dataset.slider!;
      const v = Number(inp.value);
      const valEl = backdrop.querySelector(`[data-val="${id}"]`);
      if (id === 'timeHours') {
        state.currentTimeHours = v;
        if (valEl) valEl.textContent = formatWorldClock(v);
        actions.callbacks.onSetTimeHours(v);
        return;
      }
      const next = { ...state.settings, [id]: v } as GameSettings;
      if (id === 'dprScale' || id === 'viewDistance' || id === 'sharpenStrength') next.graphicsPreset = 'custom';
      if (valEl) {
        valEl.textContent = id === 'viewDistance' ? `${v} m` : id === 'fov' ? `${v}°` : id === 'timeSpeed' || id === 'lookSensitivity' ? `${v.toFixed(2).replace(/0$/, '')}x` : `${Math.round(v * 100)}%`;
      }
      actions.commit(next);
    });
  });

  backdrop.querySelectorAll<HTMLElement>('[data-toggle]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      const id = btn.dataset.toggle as 'bloomEnabled' | 'waterReflection' | 'fsrSharpen' | 'adaptiveRes' | 'fpsGuard' | 'audioEnabled' | 'invertY';
      const next = { ...state.settings, [id]: !state.settings[id] };
      if (id === 'bloomEnabled' || id === 'waterReflection' || id === 'fsrSharpen' || id === 'adaptiveRes' || id === 'fpsGuard') next.graphicsPreset = 'custom';
      actions.commit(next);
      actions.render();
    });
  });

  backdrop.querySelectorAll<HTMLElement>('[data-preset]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      actions.commit(applyPresetToSettings(state.settings, btn.dataset.preset as Exclude<GraphicsPreset, 'custom'>));
      actions.render();
    });
  });
  backdrop.querySelectorAll<HTMLElement>('[data-shadow]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      actions.commit({ ...state.settings, graphicsPreset: 'custom', shadowQuality: btn.dataset.shadow as ShadowQuality });
      actions.render();
    });
  });
  backdrop.querySelectorAll<HTMLElement>('[data-chunk]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      actions.commit({ ...state.settings, graphicsPreset: 'custom', chunkRadius: Number(btn.dataset.chunk) });
      actions.render();
    });
  });
  backdrop.querySelectorAll<HTMLElement>('[data-fps]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      actions.commit({ ...state.settings, targetFps: Number(btn.dataset.fps) as TargetFps });
      actions.render();
    });
  });
  backdrop.querySelectorAll<HTMLElement>('[data-tmode]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      actions.commit({ ...state.settings, touchMode: btn.dataset.tmode as TouchMode });
      actions.render();
    });
  });
  backdrop.querySelectorAll<HTMLElement>('[data-rebind]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      state.capturingKey = btn.dataset.rebind as KeyActionId;
      actions.callbacks.onKeybindCapture(true);
      actions.render();
    });
  });

  backdrop.querySelectorAll<HTMLElement>('[data-act]').forEach((btn) => {
    bindFastTapDirect(btn, () => {
      const act = btn.dataset.act;
      if (act === 'close') actions.close();
      else if (act === 'resetAll') {
        state.settings = actions.callbacks.onResetAll();
        actions.render();
      } else if (act === 'resetLayout') {
        actions.commit({ ...state.settings, touchLayoutCustomized: false, touchLayout: { ...DEFAULT_TOUCH_LAYOUT } });
        actions.render();
      } else if (act === 'customizeLayout') {
        actions.close();
        actions.callbacks.onEnterLayoutEditor();
      }
    });
  });
}