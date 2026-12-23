import {
  DEFAULT_KEYBINDS,
  type GameSettings,
  type GraphicsPreset,
  type KeyActionId,
  type ShadowQuality,
  type TargetFps, type TouchMode
} from '../../core/GameSettingsDefaults.ts';
import type { LocaleDict } from '../../language/localesTypes.ts';
import { formatWorldClock } from '../../model/world/WorldTimeController.ts';

export type SettingsTabId = 'graphics' | 'worldAudio' | 'controls' | 'mobile';

function sliderRow(id: string, label: string, valText: string, min: number, max: number, step: number, val: number): string {
  return `<label class="st-row">
    <div class="st-row-head"><span>${label}</span><span class="st-val" data-val="${id}">${valText}</span></div>
    <input type="range" data-slider="${id}" min="${min}" max="${max}" step="${step}" value="${val}" />
  </label>`;
}

function toggleRow(id: string, label: string, checked: boolean): string {
  return `<div class="st-toggle-row">
    <span>${label}</span>
    <button type="button" class="m3-switch ${checked ? 'on' : ''}" data-toggle="${id}" aria-pressed="${checked}"><span class="m3-thumb"></span></button>
  </div>`;
}

export function renderSettingsTabHtml(
  tab: SettingsTabId,
  s: GameSettings,
  t: LocaleDict,
  timeHours: number,
  capturingKey: KeyActionId | null
): string {
  if (tab === 'graphics') {
    const presets: Exclude<GraphicsPreset, 'custom'>[] = ['low', 'medium', 'high', 'ultra'];
    const shadows: ShadowQuality[] = ['off', 'low', 'medium', 'high', 'ultra'];
    const presetHtml = presets.map((p) => `<button type="button" class="m3-seg ${s.graphicsPreset === p ? 'active' : ''}" data-preset="${p}">${t.presets[p]}</button>`).join('');
    const fpsOpts: TargetFps[] = [30, 45, 60, 0];
    const fpsHtml = fpsOpts.map((f) => `<button type="button" class="m3-seg ${s.targetFps === f ? 'active' : ''}" data-fps="${f}">${t.fpsOpts[String(f)]}</button>`).join('');
    const shadowHtml = shadows.map((q) => `<button type="button" class="m3-seg ${s.shadowQuality === q ? 'active' : ''}" data-shadow="${q}">${t.shadowOpts[q]}</button>`).join('');
    const chunkHtml = [1, 2, 3].map((r) => `<button type="button" class="m3-seg ${s.chunkRadius === r ? 'active' : ''}" data-chunk="${r}">${r}</button>`).join('');

    return `
      <div class="st-block">
        <div class="st-sub">${t.graphicsPreset}</div>
        <div class="m3-seg-group">${presetHtml}</div>
      </div>
      <div class="st-block">
        <div class="st-sub">${t.targetFps}</div>
        <div class="m3-seg-group">${fpsHtml}</div>
      </div>
      ${sliderRow('dprScale', t.dprScale, `${Math.round(s.dprScale * 100)}%`, 0.5, 1.5, 0.05, s.dprScale)}
      <div class="st-block">
        <div class="st-sub">${t.shadowQuality}</div>
        <div class="m3-seg-group">${shadowHtml}</div>
      </div>
      ${sliderRow('viewDistance', t.viewDistance, `${s.viewDistance} m`, 260, 740, 20, s.viewDistance)}
      <div class="st-block">
        <div class="st-sub">${t.chunkRadius}</div>
        <div class="m3-seg-group">${chunkHtml}</div>
      </div>
      ${toggleRow('bloomEnabled', t.bloomEnabled, s.bloomEnabled)}
      ${toggleRow('waterReflection', t.waterReflection, s.waterReflection)}
      ${toggleRow('fsrSharpen', t.fsrSharpen, s.fsrSharpen)}
      ${sliderRow('sharpenStrength', t.sharpenStrength, `${Math.round(s.sharpenStrength * 100)}%`, 0, 1, 0.05, s.sharpenStrength)}
      ${toggleRow('adaptiveRes', t.adaptiveRes, s.adaptiveRes)}
      ${toggleRow('fpsGuard', t.fpsGuard, s.fpsGuard)}
      ${sliderRow('brightness', t.brightness, `${Math.round(s.brightness * 100)}%`, 0.65, 1.65, 0.05, s.brightness)}
      ${sliderRow('nightBrightness', t.nightBrightness, `${Math.round(s.nightBrightness * 100)}%`, 0.8, 1.6, 0.05, s.nightBrightness)}
      ${sliderRow('fov', t.fovLabel, `${s.fov}°`, 56, 96, 2, s.fov)}
    `;
  }

  if (tab === 'worldAudio') {
    return `
      ${sliderRow('timeHours', t.timeOfDaySlider, formatWorldClock(timeHours), 0, 23.95, 0.15, timeHours)}
      ${sliderRow('timeSpeed', t.timeSpeed, `${s.timeSpeed.toFixed(1)}x`, 0, 4, 0.2, s.timeSpeed)}
      ${toggleRow('audioEnabled', t.audioEnabled, s.audioEnabled)}
      ${sliderRow('masterVolume', t.masterVolume, `${Math.round(s.masterVolume * 100)}%`, 0, 1, 0.05, s.masterVolume)}
    `;
  }

  if (tab === 'controls') {
    const keysHtml = (Object.keys(DEFAULT_KEYBINDS) as KeyActionId[]).map((k) => {
      const cap = capturingKey === k;
      const code = s.keybinds[k].replace(/^Key/, '').replace(/^Digit/, '');
      return `<div class="st-key-row">
        <span>${t.keyLabels[k]}</span>
        <button type="button" class="m3-key-btn ${cap ? 'capturing' : ''}" data-rebind="${k}">${cap ? t.pressAnyKey : code}</button>
      </div>`;
    }).join('');
    return `
      ${sliderRow('lookSensitivity', t.lookSensitivity, `${s.lookSensitivity.toFixed(2)}x`, 0.35, 2.5, 0.05, s.lookSensitivity)}
      ${toggleRow('invertY', t.invertY, s.invertY)}
      <div class="st-key-list">${keysHtml}</div>
    `;
  }

  const modes: TouchMode[] = ['auto', 'always', 'off'];
  const modeHtml = modes.map((m) => `<button type="button" class="m3-seg ${s.touchMode === m ? 'active' : ''}" data-tmode="${m}">${t.touchModes[m]}</button>`).join('');
  return `
    <div class="st-block">
      <div class="st-sub">${t.touchMode}</div>
      <div class="m3-seg-group">${modeHtml}</div>
    </div>
    ${sliderRow('touchScale', t.touchScale, `${Math.round(s.touchScale * 100)}%`, 0.75, 1.4, 0.05, s.touchScale)}
    ${sliderRow('touchOpacity', t.touchOpacity, `${Math.round(s.touchOpacity * 100)}%`, 0.35, 1.0, 0.05, s.touchOpacity)}
    <div class="st-mobile-actions">
      <button type="button" class="m3-btn primary" data-act="customizeLayout">${t.customizeLayoutBtn}</button>
      <button type="button" class="m3-btn tonal" data-act="resetLayout">${t.resetLayoutBtn}</button>
    </div>
  `;
}
