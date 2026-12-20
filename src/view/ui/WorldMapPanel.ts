import type { LanguageManager } from '../../language/LanguageManager.ts';
import { createCustomWaypoint, getWorldMapPois, type WorldWaypoint } from '../../model/world/WorldMapPois.ts';
import type { WorldSnapshot } from '../../model/world/WorldTypes.ts';
import { WorldMapCanvas } from './WorldMapCanvas.ts';
import { bindFastTap, bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';

export interface WorldMapCallbacks {
  onToggleFly(): void;
  onWaypointChange(wp: WorldWaypoint | null, lineVisible: boolean): void;
}

export class WorldMapPanel {
  private readonly modal: HTMLDivElement;
  private readonly navPill: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly mapCanvas: WorldMapCanvas;
  private readonly listEl: HTMLElement;
  private readonly infoEl: HTMLElement;
  private readonly flyTipEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly toggleLineBtn: HTMLButtonElement;
  private readonly flyBtn: HTMLButtonElement;
  private readonly goBtn: HTMLButtonElement;
  private readonly clearBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;

  private open = false;
  private openedAtMs = 0;
  private modalDown = false;
  private waypoint: WorldWaypoint | null = null;
  private lineVisible = true;
  private lastSnap: WorldSnapshot | null = null;
  private dragging = false;
  private dragMoved = false;
  private dragX = 0;
  private dragY = 0;
  private hoverCoords: [number, number] | null = null;
  private lastNavHtml = '';
  private lastListRefresh = 0;

  constructor(container: HTMLElement, private readonly langMgr: LanguageManager, private readonly cb: WorldMapCallbacks) {
    this.modal = document.createElement('div');
    this.modal.className = 'm3-modal-backdrop';
    this.modal.style.display = 'none';
    this.modal.innerHTML = `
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
          <button type="button" class="m3-btn tonal" data-act="line"></button>
          <button type="button" class="m3-btn tonal" data-act="fly"></button>
          <button type="button" class="m3-btn danger" data-act="clear"></button>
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
    this.canvas = this.modal.querySelector('.map-canvas') as HTMLCanvasElement;
    this.mapCanvas = new WorldMapCanvas(this.canvas);
    this.titleEl = this.modal.querySelector('[data-el="title"]')!;
    this.listEl = this.modal.querySelector('[data-el="list"]')!;
    this.infoEl = this.modal.querySelector('[data-el="info"]')!;
    this.flyTipEl = this.modal.querySelector('[data-el="flyTip"]')!;
    this.goBtn = this.modal.querySelector('[data-act="go"]') as HTMLButtonElement;
    this.toggleLineBtn = this.modal.querySelector('[data-act="line"]') as HTMLButtonElement;
    this.flyBtn = this.modal.querySelector('[data-act="fly"]') as HTMLButtonElement;
    this.clearBtn = this.modal.querySelector('[data-act="clear"]') as HTMLButtonElement;
    this.resetBtn = this.modal.querySelector('[data-act="reset"]') as HTMLButtonElement;

    this.navPill = document.createElement('div');
    this.navPill.className = 'wp-nav-pill m3-surface';
    this.navPill.style.display = 'none';

    this.bindEvents();
    container.append(this.modal, this.navPill);
  }

  public isOpen(): boolean { return this.open; }

  public setOpen(open: boolean, snap?: WorldSnapshot): void {
    this.open = open;
    if (snap) this.lastSnap = snap;
    this.modal.style.display = open ? 'grid' : 'none';
    if (open) {
      document.exitPointerLock?.();
      this.openedAtMs = performance.now();
      this.syncTexts();
      this.refreshList(true);
      this.redraw();
    }
    this.syncNavPill();
  }

  public update(snap: WorldSnapshot): void {
    this.lastSnap = snap;
    if (this.open) {
      this.redraw();
      const now = performance.now();
      if (now - this.lastListRefresh > 350) {
        this.lastListRefresh = now;
        this.refreshList(false);
        this.syncTexts();
      }
    } else if (this.waypoint) {
      this.syncNavPill();
    }
  }

  private setWaypoint(wp: WorldWaypoint | null, lineVisible = true): void {
    this.waypoint = wp;
    this.lineVisible = wp ? lineVisible : false;
    this.cb.onWaypointChange(this.waypoint, this.lineVisible);
    this.syncTexts();
    this.refreshList(true);
    this.redraw();
    this.syncNavPill();
  }

  private bindEvents(): void {
    stopTouchLeak(this.modal);
    stopTouchLeak(this.navPill);
    this.modal.addEventListener('pointerdown', (e) => {
      this.modalDown = e.target === this.modal;
    });
    this.modal.addEventListener('click', (e) => {
      e.stopPropagation();
      const canClose = this.modalDown && e.target === this.modal && performance.now() - this.openedAtMs > 380;
      this.modalDown = false;
      if (canClose) this.setOpen(false);
    });
    this.modal.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'KeyM' || e.code === 'Escape') this.setOpen(false);
      else if (e.code === 'KeyF') this.cb.onToggleFly();
    });
    const closeBtn = this.modal.querySelector<HTMLElement>('[data-act="close"]');
    if (closeBtn) bindFastTapDirect(closeBtn, () => this.setOpen(false));
    bindFastTapDirect(this.resetBtn, () => { this.mapCanvas.resetView(); this.redraw(); });
    bindFastTapDirect(this.goBtn, () => {
      if (this.waypoint) this.lineVisible = true;
      this.cb.onWaypointChange(this.waypoint, this.lineVisible);
      this.setOpen(false);
    });
    bindFastTapDirect(this.toggleLineBtn, () => {
      if (!this.waypoint) return;
      this.setWaypoint(this.waypoint, !this.lineVisible);
    });
    bindFastTapDirect(this.flyBtn, () => { this.cb.onToggleFly(); this.syncTexts(); });
    bindFastTapDirect(this.clearBtn, () => this.setWaypoint(null, false));

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.hoverCoords = this.mapCanvas.screenToWorld(sx, sy);
      if (this.dragging) {
        const dx = e.clientX - this.dragX;
        const dy = e.clientY - this.dragY;
        this.dragX = e.clientX;
        this.dragY = e.clientY;
        if (Math.hypot(dx, dy) > 10) this.dragMoved = true;
        const s = this.mapCanvas.getScalePxPerM();
        this.mapCanvas.view.centerX -= dx / s;
        this.mapCanvas.view.centerZ -= dy / s;
      }
      this.redraw();
    });
    this.canvas.addEventListener('click', (e) => {
      if (this.dragMoved) { this.dragMoved = false; return; }
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const hit = this.mapCanvas.findPoiAt(sx, sy);
      const [wx, wz] = this.mapCanvas.screenToWorld(sx, sy);
      this.setWaypoint(hit ?? createCustomWaypoint(wx, wz), true);
    });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      this.mapCanvas.view.zoom = Math.max(0.48, Math.min(4.5, this.mapCanvas.view.zoom * factor));
      this.redraw();
    }, { passive: false });

    bindFastTap(this.listEl, '[data-poi]', (btn) => {
      const poi = getWorldMapPois().find((p) => p.id === btn.dataset.poi);
      if (!poi) return;
      this.mapCanvas.focusOn(poi.x, poi.z);
      this.setWaypoint(poi, true);
    });
    this.listEl.addEventListener('dblclick', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-poi]');
      if (!btn) return;
      this.setOpen(false);
    });
    bindFastTap(this.navPill, '[data-act]', (btn) => {
      const act = btn.dataset.act;
      if (act === 'line' && this.waypoint) this.setWaypoint(this.waypoint, !this.lineVisible);
      else if (act === 'fly') this.cb.onToggleFly();
      else if (act === 'map') this.setOpen(true);
      else if (act === 'clear') this.setWaypoint(null, false);
    });
  }

  private syncTexts(): void {
    const t = this.langMgr.t;
    const flying = Boolean(this.lastSnap?.flying);
    this.titleEl.textContent = `🗺️ ${t.mapTitle}`;
    this.resetBtn.textContent = t.mapResetView;
    this.goBtn.textContent = t.mapGoClose;
    this.toggleLineBtn.textContent = this.lineVisible ? t.mapLineOn : t.mapLineOff;
    this.flyBtn.textContent = flying ? t.mapFlyActive : t.mapFlyBtn;
    this.flyBtn.classList.toggle('primary', flying);
    this.clearBtn.textContent = t.mapClear;
    this.flyTipEl.textContent = t.mapFlyTip;
  }

  private refreshList(force: boolean): void {
    if (!force && !this.open) return;
    const isFa = this.langMgr.lang === 'fa';
    const px = this.lastSnap?.x ?? 0;
    const pz = this.lastSnap?.z ?? 0;
    this.listEl.innerHTML = getWorldMapPois().map((p) => {
      const dist = Math.round(Math.hypot(p.x - px, p.z - pz));
      const active = this.waypoint?.id === p.id ? 'active' : '';
      return `<button type="button" class="wp-card map-poi-btn ${active}" data-poi="${p.id}">
        <span class="wp-swatch" style="background:${p.color}"></span>
        <span class="wp-meta"><strong>${isFa ? p.labelFa : p.labelEn}</strong><small>${Math.round(p.x)}, ${Math.round(p.z)} · ${dist}m</small></span>
      </button>`;
    }).join('');
  }

  private redraw(): void {
    if (!this.open || !this.lastSnap) return;
    this.mapCanvas.draw(this.lastSnap, this.langMgr.lang, this.waypoint, this.lineVisible);
    const t = this.langMgr.t;
    const cx = this.hoverCoords ? Math.round(this.hoverCoords[0]) : Math.round(this.lastSnap.x);
    const cz = this.hoverCoords ? Math.round(this.hoverCoords[1]) : Math.round(this.lastSnap.z);
    const wpTxt = this.waypoint ? ` · 🎯 ${Math.round(Math.hypot(this.waypoint.x - this.lastSnap.x, this.waypoint.z - this.lastSnap.z))}m` : '';
    this.infoEl.textContent = `${t.mapClickHint} · X:${cx}, Z:${cz}${wpTxt}`;
  }

  private syncNavPill(): void {
    if (this.open || !this.waypoint || !this.lastSnap) {
      if (this.navPill.style.display !== 'none') this.navPill.style.display = 'none';
      return;
    }
    const t = this.langMgr.t;
    const isFa = this.langMgr.lang === 'fa';
    const dist = Math.round(Math.hypot(this.waypoint.x - this.lastSnap.x, this.waypoint.z - this.lastSnap.z));
    const lbl = isFa ? this.waypoint.labelFa : this.waypoint.labelEn;
    const lineLbl = this.lineVisible ? t.mapLineOn : t.mapLineOff;
    const flyLbl = this.lastSnap.flying ? t.mapFlyActive : t.mapFlyBtn;
    const html = `<span>🧭 <strong>${lbl}</strong> · ${dist}m</span>
      <button type="button" class="m3-chip-btn ${this.lineVisible ? 'primary' : ''}" data-act="line">${lineLbl}</button>
      <button type="button" class="m3-chip-btn ${this.lastSnap.flying ? 'primary' : ''}" data-act="fly">${flyLbl}</button>
      <button type="button" class="m3-chip-btn" data-act="map">🗺️ M</button>
      <button type="button" class="m3-chip-btn" data-act="clear">✕</button>`;
    if (html !== this.lastNavHtml) {
      this.lastNavHtml = html;
      this.navPill.innerHTML = html;
    }
    if (this.navPill.style.display !== 'flex') this.navPill.style.display = 'flex';
  }

  public dispose(): void {
    this.modal.remove();
    this.navPill.remove();
  }
}