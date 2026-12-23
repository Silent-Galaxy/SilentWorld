import type { LanguageManager } from '../../language/LanguageManager.ts';
import { getZoneDisplayName, sampleTerrain } from '../../model/world/TerrainSampler.ts';
import { sampleWaterAt } from '../../model/world/WaterZones.ts';
import { createCustomWaypoint, getWorldMapPois, type WorldWaypoint } from '../../model/world/WorldMapPois.ts';
import type { WorldSnapshot } from '../../model/world/WorldTypes.ts';
import { WorldMapCanvas } from './WorldMapCanvas.ts';
import type { MapLayerFlags } from './WorldMapPalette.ts';
import { buildNavPillHtml, createMapDom, getMapLayerStrings, type MapDomRefs } from './WorldMapUi.ts';
import { bindFastTap, bindFastTapDirect, stopTouchLeak } from './TapHelper.ts';

export interface WorldMapCallbacks {
  onToggleFly(): void;
  onTeleport(x: number, z: number): void;
  onWaypointChange(wp: WorldWaypoint | null, lineVisible: boolean): void;
}

export class WorldMapPanel {
  private readonly dom: MapDomRefs;
  private readonly mapCanvas: WorldMapCanvas;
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
  private readonly layers: MapLayerFlags = { schematic: true, labels: true };
  private quickTeleport = false;

  constructor(container: HTMLElement, private readonly langMgr: LanguageManager, private readonly cb: WorldMapCallbacks) {
    this.dom = createMapDom(container);
    this.mapCanvas = new WorldMapCanvas(this.dom.canvas);
    this.bindEvents();
  }

  public isOpen(): boolean { return this.open; }

  public setOpen(open: boolean, snap?: WorldSnapshot): void {
    this.open = open;
    if (snap) this.lastSnap = snap;
    this.dom.modal.style.display = open ? 'grid' : 'none';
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
    const { modal, navPill, canvas, listEl, resetBtn, goBtn, teleportBtn, toggleLineBtn, flyBtn, clearBtn, quickTpBtn, schematicBtn, labelsBtn } = this.dom;
    stopTouchLeak(modal);
    stopTouchLeak(navPill);
    modal.addEventListener('pointerdown', (e) => { this.modalDown = e.target === modal; });
    modal.addEventListener('click', (e) => {
      e.stopPropagation();
      const canClose = this.modalDown && e.target === modal && performance.now() - this.openedAtMs > 380;
      this.modalDown = false;
      if (canClose) this.setOpen(false);
    });
    modal.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'KeyM' || e.code === 'Escape') this.setOpen(false);
      else if (e.code === 'KeyF') this.cb.onToggleFly();
    });
    const closeBtn = modal.querySelector<HTMLElement>('[data-act="close"]');
    if (closeBtn) bindFastTapDirect(closeBtn, () => this.setOpen(false));
    bindFastTapDirect(resetBtn, () => { this.mapCanvas.resetView(); this.redraw(); });
    bindFastTapDirect(goBtn, () => {
      if (this.waypoint) this.lineVisible = true;
      this.cb.onWaypointChange(this.waypoint, this.lineVisible);
      this.setOpen(false);
    });
    bindFastTapDirect(teleportBtn, () => {
      const target = this.waypoint;
      if (!target) return;
      this.cb.onTeleport(target.x, target.z);
      this.setOpen(false);
    });
    bindFastTapDirect(toggleLineBtn, () => {
      if (this.waypoint) this.setWaypoint(this.waypoint, !this.lineVisible);
    });
    bindFastTapDirect(flyBtn, () => { this.cb.onToggleFly(); this.syncTexts(); });
    bindFastTapDirect(clearBtn, () => this.setWaypoint(null, false));
    bindFastTapDirect(quickTpBtn, () => { this.quickTeleport = !this.quickTeleport; this.syncTexts(); });
    bindFastTapDirect(schematicBtn, () => { this.layers.schematic = !this.layers.schematic; this.syncTexts(); this.redraw(); });
    bindFastTapDirect(labelsBtn, () => { this.layers.labels = !this.layers.labels; this.syncTexts(); this.redraw(); });

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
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
    canvas.addEventListener('click', (e) => {
      if (this.dragMoved) { this.dragMoved = false; return; }
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const hit = this.layers.labels ? this.mapCanvas.findPoiAt(sx, sy, Boolean(this.lastSnap?.blankPlanet)) : null;
      const [wx, wz] = this.mapCanvas.screenToWorld(sx, sy);
      const target = hit ?? createCustomWaypoint(wx, wz);
      this.setWaypoint(target, true);
      if (e.shiftKey || this.quickTeleport) { this.cb.onTeleport(target.x, target.z); this.setOpen(false); }
    });
    canvas.addEventListener('dblclick', (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const hit = this.layers.labels ? this.mapCanvas.findPoiAt(sx, sy, Boolean(this.lastSnap?.blankPlanet)) : null;
      const [wx, wz] = this.mapCanvas.screenToWorld(sx, sy);
      const target = hit ?? createCustomWaypoint(wx, wz);
      this.setWaypoint(target, true);
      this.cb.onTeleport(target.x, target.z);
      this.setOpen(false);
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      this.mapCanvas.view.zoom = Math.max(0.48, Math.min(4.5, this.mapCanvas.view.zoom * factor));
      this.redraw();
    }, { passive: false });

    bindFastTap(listEl, '[data-poi]', (btn) => {
      const poi = getWorldMapPois(Boolean(this.lastSnap?.blankPlanet)).find((p) => p.id === btn.dataset.poi);
      if (!poi) return;
      this.mapCanvas.focusOn(poi.x, poi.z);
      this.setWaypoint(poi, true);
    });
    listEl.addEventListener('dblclick', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-poi]');
      if (!btn) return;
      const poi = getWorldMapPois(Boolean(this.lastSnap?.blankPlanet)).find((p) => p.id === btn.dataset.poi);
      if (poi) { this.cb.onTeleport(poi.x, poi.z); this.setOpen(false); }
    });
    bindFastTap(navPill, '[data-act]', (btn) => {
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
    this.dom.titleEl.textContent = `🗺️ ${t.mapTitle}`;
    this.dom.resetBtn.textContent = t.mapResetView;
    this.dom.goBtn.textContent = t.mapGoClose;
    this.dom.teleportBtn.textContent = t.mapTeleportBtn;
    this.dom.teleportBtn.disabled = !this.waypoint;
    this.dom.toggleLineBtn.textContent = this.lineVisible ? t.mapLineOn : t.mapLineOff;
    this.dom.flyBtn.textContent = flying ? t.mapFlyActive : t.mapFlyBtn;
    this.dom.flyBtn.classList.toggle('primary', flying);
    this.dom.clearBtn.textContent = t.mapClear;
    this.dom.flyTipEl.textContent = t.mapFlyTip;
    const ls = getMapLayerStrings(this.langMgr.lang);
    this.dom.quickTpBtn.textContent = ls.quickTp;
    this.dom.quickTpBtn.classList.toggle('primary', this.quickTeleport);
    this.dom.schematicBtn.textContent = ls.schematic;
    this.dom.schematicBtn.classList.toggle('primary', this.layers.schematic);
    this.dom.labelsBtn.textContent = ls.labels;
    this.dom.labelsBtn.classList.toggle('primary', this.layers.labels);
  }

  private refreshList(force: boolean): void {
    if (!force && !this.open) return;
    const isFa = this.langMgr.lang === 'fa';
    const px = this.lastSnap?.hideExplorerMesh ? this.lastSnap.camX : (this.lastSnap?.x ?? 0);
    const pz = this.lastSnap?.hideExplorerMesh ? this.lastSnap.camZ : (this.lastSnap?.z ?? 0);
    this.dom.listEl.innerHTML = getWorldMapPois(Boolean(this.lastSnap?.blankPlanet)).map((p) => {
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
    this.mapCanvas.draw(this.lastSnap, this.langMgr.lang, this.waypoint, this.lineVisible, this.layers);
    const t = this.langMgr.t;
    const ls = getMapLayerStrings(this.langMgr.lang);
    const refX = this.lastSnap.hideExplorerMesh ? this.lastSnap.camX : this.lastSnap.x;
    const refZ = this.lastSnap.hideExplorerMesh ? this.lastSnap.camZ : this.lastSnap.z;
    const cx = this.hoverCoords ? Math.round(this.hoverCoords[0]) : Math.round(refX);
    const cz = this.hoverCoords ? Math.round(this.hoverCoords[1]) : Math.round(refZ);
    const samp = sampleTerrain(cx, cz);
    const zoneLbl = getZoneDisplayName(samp.zoneId, this.langMgr.lang);
    const w = sampleWaterAt(cx, cz, samp.height);
    const depthTxt = w.kind !== 'none' && w.depth > 0.05 ? ` · 💧 ${t.mapDepthLabel}:${w.depth.toFixed(1)}m` : '';
    const wpTxt = this.waypoint ? ` · 🎯 ${Math.round(Math.hypot(this.waypoint.x - refX, this.waypoint.z - refZ))}m` : '';
    this.dom.infoEl.textContent = `${ls.dblHint} · X:${cx} Z:${cz} ${t.mapElevLabel}:${Math.round(samp.height)}m · ${zoneLbl}${depthTxt}${wpTxt}`;
  }

  private syncNavPill(): void {
    if (this.open || !this.waypoint || !this.lastSnap) {
      if (this.dom.navPill.style.display !== 'none') this.dom.navPill.style.display = 'none';
      return;
    }
    const html = buildNavPillHtml(this.waypoint, this.lastSnap, this.lineVisible, this.langMgr.t, this.langMgr.lang);
    if (html !== this.lastNavHtml) {
      this.lastNavHtml = html;
      this.dom.navPill.innerHTML = html;
    }
    if (this.dom.navPill.style.display !== 'flex') this.dom.navPill.style.display = 'flex';
  }

  public dispose(): void {
    this.dom.modal.remove();
    this.dom.navPill.remove();
  }
}