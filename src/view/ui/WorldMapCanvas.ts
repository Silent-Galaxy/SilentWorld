import { ALPINE_MARSH, ALPINE_PEAK, ALPINE_SPINE } from '../../model/world/AlpineBaseField.ts';
import { WORLD_CONFIG } from '../../model/world/WorldConfig.ts';
import { getWorldMapPois, type WorldMapPoi, type WorldWaypoint } from '../../model/world/WorldMapPois.ts';
import type { WorldSnapshot } from '../../model/world/WorldTypes.ts';
import { ROAD_SEGMENTS, SURFACE_ZONES } from '../../model/world/data/SurfaceZones.ts';

export interface MapViewState {
  centerX: number;
  centerZ: number;
  zoom: number;
}

export class WorldMapCanvas {
  public readonly view: MapViewState = { centerX: -80, centerZ: -200, zoom: 1.0 };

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

  public findPoiAt(sx: number, sy: number, maxDistPx = 16): WorldMapPoi | null {
    let best: WorldMapPoi | null = null;
    let bestD = maxDistPx;
    for (const poi of getWorldMapPois()) {
      const [px, py] = this.worldToScreen(poi.x, poi.z);
      const d = Math.hypot(sx - px, sy - py);
      if (d <= bestD) { bestD = d; best = poi; }
    }
    return best;
  }

  public draw(snap: WorldSnapshot, lang: 'fa' | 'en', wp: WorldWaypoint | null, lineVisible: boolean): void {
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
    ctx.fillStyle = '#07111f';
    ctx.fillRect(0, 0, w, h);

    const s = this.getScalePxPerM();
    const half = WORLD_CONFIG.worldHalfSize;
    const [bMinX, bMinZ] = this.worldToScreen(-half, -half);
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bMinX, bMinZ, half * 2 * s, half * 2 * s);

    ctx.strokeStyle = 'rgba(148,163,184,0.08)';
    for (let g = -2000; g <= 2000; g += 250) {
      const [gx] = this.worldToScreen(g, 0);
      const [, gz] = this.worldToScreen(0, g);
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, gz); ctx.lineTo(w, gz); ctx.stroke();
    }

    for (const node of ALPINE_SPINE) {
      const [ax, az] = this.worldToScreen(node.x, node.z);
      ctx.fillStyle = 'rgba(148,163,184,0.14)';
      ctx.beginPath(); ctx.arc(ax, az, node.radius * s, 0, Math.PI * 2); ctx.fill();
    }
    const [pkX, pkZ] = this.worldToScreen(ALPINE_PEAK.x, ALPINE_PEAK.z);
    ctx.fillStyle = 'rgba(226,232,240,0.22)';
    ctx.beginPath(); ctx.arc(pkX, pkZ, 75 * s, 0, Math.PI * 2); ctx.fill();
    const [mrX, mrZ] = this.worldToScreen(ALPINE_MARSH.x, ALPINE_MARSH.z);
    ctx.fillStyle = 'rgba(45,212,191,0.34)';
    ctx.beginPath(); ctx.arc(mrX, mrZ, ALPINE_MARSH.radius * s, 0, Math.PI * 2); ctx.fill();

    for (const z of SURFACE_ZONES) {
      const [zx, zz] = this.worldToScreen(z.x, z.z);
      ctx.fillStyle = z.surface === 'sand' ? 'rgba(234,179,8,0.24)' : z.surface === 'mud' ? 'rgba(161,98,7,0.28)' : z.surface === 'concrete' ? 'rgba(148,163,184,0.28)' : 'rgba(56,189,248,0.18)';
      ctx.beginPath();
      if (z.shape === 'circle') ctx.arc(zx, zz, Math.max(3, (z.radius ?? 20) * s), 0, Math.PI * 2);
      else ctx.rect(zx - ((z.width ?? 20) * 0.5) * s, zz - ((z.depth ?? 20) * 0.5) * s, Math.max(5, (z.width ?? 20) * s), Math.max(5, (z.depth ?? 20) * s));
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(148,163,184,0.55)';
    for (const r of ROAD_SEGMENTS) {
      const [x1, z1] = this.worldToScreen(r.x1, r.z1);
      const [x2, z2] = this.worldToScreen(r.x2, r.z2);
      ctx.lineWidth = Math.max(1.5, r.width * s);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }
    const [cx, cz] = this.worldToScreen(0, 0);
    ctx.lineWidth = Math.max(1.5, 10 * s);
    ctx.beginPath(); ctx.arc(cx, cz, 31.3 * s, 0, Math.PI * 2); ctx.stroke();

    const [px, pz] = this.worldToScreen(snap.x, snap.z);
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
      ctx.beginPath(); ctx.arc(tx, tz, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(tx, tz, 3.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.font = '600 11px system-ui, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    for (const poi of getWorldMapPois()) {
      const [ix, iz] = this.worldToScreen(poi.x, poi.z);
      if (ix < -40 || ix > w + 40 || iz < -20 || iz > h + 20) continue;
      const active = wp?.id === poi.id;
      ctx.fillStyle = active ? '#fbbf24' : poi.color;
      ctx.beginPath(); ctx.arc(ix, iz, active ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
      const lbl = lang === 'fa' ? poi.labelFa : poi.labelEn;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(7,17,31,0.92)';
      ctx.strokeText(lbl, ix, iz - 8);
      ctx.fillStyle = active ? '#fde68a' : '#e2e8f0';
      ctx.fillText(lbl, ix, iz - 8);
    }

    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-snap.camYaw);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}