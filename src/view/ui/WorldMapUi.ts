import type { LocaleDict } from '../../language/localesTypes.ts';
import type { WorldWaypoint } from '../../model/world/WorldMapPois.ts';
import type { WorldSnapshot } from '../../model/world/WorldTypes.ts';

export interface MapDomRefs {
  readonly modal: HTMLDivElement;
  readonly navPill: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;
  readonly listEl: HTMLElement;
  readonly infoEl: HTMLElement;
  readonly flyTipEl: HTMLElement;
  readonly titleEl: HTMLElement;
  readonly goBtn: HTMLButtonElement;
  readonly teleportBtn: HTMLButtonElement;
  readonly toggleLineBtn: HTMLButtonElement;
  readonly flyBtn: HTMLButtonElement;
  readonly clearBtn: HTMLButtonElement;
  readonly resetBtn: HTMLButtonElement;
  readonly quickTpBtn: HTMLButtonElement;
  readonly schematicBtn: HTMLButtonElement;
  readonly labelsBtn: HTMLButtonElement;
}

export function getMapLayerStrings(lang: 'fa' | 'en'): {
  quickTp: string;
  schematic: string;
  labels: string;
  dblHint: string;
} {
  return lang === 'fa'
    ? {
        quickTp: '⚡ تلپورت با کلیک',
        schematic: '🧭 شماتیک و راه‌ها',
        labels: '🏷️ نام مناطق',
        dblHint: 'دابل‌کلیک: تلپورت فوری'
      }
    : {
        quickTp: '⚡ Click Teleport',
        schematic: '🧭 Schematic',
        labels: '🏷️ Labels',
        dblHint: 'DblClick: Instant Teleport'
      };
}

export function createMapDom(container: HTMLElement): MapDomRefs {
  const modal = document.createElement('div');
  modal.className = 'm3-modal-backdrop';
  modal.style.display = 'none';
  modal.innerHTML = `
    <div class="m3-dialog map-dialog">
      <div class="m3-dialog-head">
        <h2 data-el="title"></h2>
        <div class="map-head-acts">
          <button type="button" class="m3-chip-btn" data-act="reset"></button>
          <button type="button" class="hp-close" data-act="close">✕</button>
        </div>
      </div>
      <div class="map-toolbar">
        <button type="button" class="m3-btn primary" data-act="go"></button>
        <button type="button" class="m3-btn tonal" data-act="teleport"></button>
        <button type="button" class="m3-btn tonal" data-act="line"></button>
        <button type="button" class="m3-btn tonal" data-act="fly"></button>
        <button type="button" class="m3-btn danger" data-act="clear"></button>
        <span class="map-toolbar-sep"></span>
        <button type="button" class="m3-chip-btn" data-act="quicktp"></button>
        <button type="button" class="m3-chip-btn primary" data-act="schematic"></button>
        <button type="button" class="m3-chip-btn primary" data-act="labels"></button>
      </div>
      <div class="map-layout">
        <div class="map-canvas-wrap">
          <canvas class="map-canvas"></canvas>
          <div class="map-hint-bar" data-el="info"></div>
        </div>
        <div class="map-sidebar" data-el="list"></div>
      </div>
      <div class="m3-dialog-foot"><span class="map-fly-tip" data-el="flyTip"></span></div>
    </div>
  `;
  const navPill = document.createElement('div');
  navPill.className = 'wp-nav-pill m3-surface';
  navPill.style.display = 'none';
  container.append(modal, navPill);

  return {
    modal,
    navPill,
    canvas: modal.querySelector('.map-canvas') as HTMLCanvasElement,
    listEl: modal.querySelector('[data-el="list"]')!,
    infoEl: modal.querySelector('[data-el="info"]')!,
    flyTipEl: modal.querySelector('[data-el="flyTip"]')!,
    titleEl: modal.querySelector('[data-el="title"]')!,
    goBtn: modal.querySelector('[data-act="go"]') as HTMLButtonElement,
    teleportBtn: modal.querySelector('[data-act="teleport"]') as HTMLButtonElement,
    toggleLineBtn: modal.querySelector('[data-act="line"]') as HTMLButtonElement,
    flyBtn: modal.querySelector('[data-act="fly"]') as HTMLButtonElement,
    clearBtn: modal.querySelector('[data-act="clear"]') as HTMLButtonElement,
    resetBtn: modal.querySelector('[data-act="reset"]') as HTMLButtonElement,
    quickTpBtn: modal.querySelector('[data-act="quicktp"]') as HTMLButtonElement,
    schematicBtn: modal.querySelector('[data-act="schematic"]') as HTMLButtonElement,
    labelsBtn: modal.querySelector('[data-act="labels"]') as HTMLButtonElement
  };
}

export function buildNavPillHtml(
  wp: WorldWaypoint,
  snap: WorldSnapshot,
  lineVisible: boolean,
  t: LocaleDict,
  lang: 'fa' | 'en'
): string {
  const dist = Math.round(Math.hypot(wp.x - snap.x, wp.z - snap.z));
  const lbl = lang === 'fa' ? wp.labelFa : wp.labelEn;
  const lineLbl = lineVisible ? t.mapLineOn : t.mapLineOff;
  const flyLbl = snap.flying ? t.mapFlyActive : t.mapFlyBtn;
  return `<span>🧭 <strong>${lbl}</strong> · ${dist}m</span>
    <button type="button" class="m3-chip-btn ${lineVisible ? 'primary' : ''}" data-act="line">${lineLbl}</button>
    <button type="button" class="m3-chip-btn ${snap.flying ? 'primary' : ''}" data-act="fly">${flyLbl}</button>
    <button type="button" class="m3-chip-btn" data-act="map">🗺️ M</button>
    <button type="button" class="m3-chip-btn" data-act="clear">✕</button>`;
}