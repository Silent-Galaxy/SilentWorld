import { getWorldMapPois, type WorldMapPoi, type WorldWaypoint } from '../../model/world/WorldMapPois.ts';
import type { WorldSnapshot } from '../../model/world/WorldTypes.ts';
import { drawCartoChrome, drawPoiLabels, drawSchematicLayers } from './WorldMapOverlays.ts';
import type { MapLayerFlags } from './WorldMapPalette.ts';
import { getMapTopoCache, invalidateMapTopoCache, type TopoTile } from './WorldMapTopoCache.ts';

export interface MapViewState {
  centerX: number;
  centerZ: number;
  zoom: number;
}

const DEFAULT_LAYERS: MapLayerFlags = { schematic: true, labels: true };

export class WorldMapCanvas {
  public readonly view: MapViewState = { centerX: -80, centerZ: -200, zoom: 1.0 };
  private lastPlanetId = '';

  constructor(private readonly canvas: HTMLCanvasElement) {}

  public resetView(): void {
    this.view.centerX = -80;
    this.view.centerZ = -200;
    this.view.zoom = 1.0;
  }

  public focusOn(x: number, z: number): void {
    this.view.centerX = x;
    this.view.centerZ = z;
  }

  public getScalePxPerM(): number {
    const minSide = Math.max(220, Math.min(this.canvas.clientWidth || 440, this.canvas.clientHeight || 420));
    return (minSide / 2300) * this.view.zoom;
  }

  public worldToScreen(wx: number, wz: number): [number, number] {
    const w = this.canvas.clientWidth || 440;
    const h = this.canvas.clientHeight || 420;
    const s = this.getScalePxPerM();
    return [w * 0.5 + (wx - this.view.centerX) * s, h * 0.5 + (wz - this.view.centerZ) * s];
  }

  public screenToWorld(sx: number, sy: number): [number, number] {
    const w = this.canvas.clientWidth || 440;
    const h = this.canvas.clientHeight || 420;
    const s = this.getScalePxPerM();
    return [this.view.centerX + (sx - w * 0.5) / s, this.view.centerZ + (sy - h * 0.5) / s];
  }

  public findPoiAt(sx: number, sy: number, blankPlanet = false, maxDistPx = 16): WorldMapPoi | null {
    let best: WorldMapPoi | null = null;
    let bestD = maxDistPx;
    for (const poi of getWorldMapPois(blankPlanet)) {
      const [px, py] = this.worldToScreen(poi.x, poi.z);
      const d = Math.hypot(sx - px, sy - py);
      if (d <= bestD) { bestD = d; best = poi; }
    }
    return best;
  }

  public draw(
    snap: WorldSnapshot,
    lang: 'fa' | 'en',
    wp: WorldWaypoint | null,
    lineVisible: boolean,
    layers: MapLayerFlags = DEFAULT_LAYERS
  ): void {
    const w = Math.max(220, this.canvas.clientWidth || 440);
    const h = Math.max(220, this.canvas.clientHeight || 420);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#071321';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;

    if (snap.activePlanetId !== this.lastPlanetId) {
      this.lastPlanetId = snap.activePlanetId;
      invalidateMapTopoCache();
    }

    const topo = getMapTopoCache();
    for (const tile of topo.tiles) {
      this.drawTopoTile(ctx, tile, w, h);
    }
    if (!snap.blankPlanet) this.drawTopoTile(ctx, topo.detailTile, w, h);

    const s = this.getScalePxPerM();
    if (layers.schematic) {
      drawSchematicLayers(ctx, this.view.centerX, this.view.centerZ, s, w, h, snap.blankPlanet);
    }

    const markerX = snap.hideExplorerMesh ? snap.camX : snap.x;
    const markerZ = snap.hideExplorerMesh ? snap.camZ : snap.z;
    const [px, pz] = this.worldToScreen(markerX, markerZ);
    if (wp) {
      const [tx, tz] = this.worldToScreen(wp.x, wp.z);
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = lineVisible ? '#38bdf8' : 'rgba(148,163,184,0.45)';
      ctx.lineWidth = lineVisible ? 2.4 : 1.5;
      ctx.beginPath(); ctx.moveTo(px, pz); ctx.lineTo(tx, tz); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(tx, tz, 9.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(tx, tz, 3.6, 0, Math.PI * 2); ctx.fill();
    }

    if (layers.labels) {
      drawPoiLabels(ctx, getWorldMapPois(snap.blankPlanet), wp?.id ?? null, this.view.centerX, this.view.centerZ, s, w, h, lang);
    }

    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-snap.camYaw);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 34, -Math.PI * 0.5 - 0.55, -Math.PI * 0.5 + 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawCartoChrome(ctx, w, h, s, lang);
  }

  private drawTopoTile(ctx: CanvasRenderingContext2D, tile: TopoTile, w: number, h: number): void {
    const [x1, y1] = this.worldToScreen(tile.minX, tile.minZ);
    const [x2, y2] = this.worldToScreen(tile.maxX, tile.maxZ);
    if (x2 < 0 || x1 > w || y2 < 0 || y1 > h) return;
    ctx.drawImage(tile.canvas, x1, y1, x2 - x1, y2 - y1);
  }
}