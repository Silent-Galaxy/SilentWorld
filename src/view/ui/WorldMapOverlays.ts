import { ALPINE_PEAK } from '../../model/world/AlpineBaseField.ts';
import { ALPINE_STREAM_PATH } from '../../model/world/AlpinePathsData.ts';
import { MARSH_WATERWAY_PATH, PLAZA_LAKESIDE_PIER, WATERWAY_BRIDGES } from '../../model/world/WaterwayLayout.ts';
import { WORLD_CONFIG } from '../../model/world/WorldConfig.ts';
import type { WorldMapPoi } from '../../model/world/WorldMapPois.ts';
import { ROAD_SEGMENTS, SURFACE_ZONES } from '../../model/world/data/SurfaceZones.ts';

function toX(wx: number, cx: number, s: number, hw: number): number {
  return hw + (wx - cx) * s;
}

function toY(wz: number, cz: number, s: number, hh: number): number {
  return hh + (wz - cz) * s;
}

export function drawSchematicLayers(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cz: number,
  s: number,
  w: number,
  h: number,
  blankPlanet = false
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const half = WORLD_CONFIG.worldHalfSize;
  const bMinX = toX(-half, cx, s, hw);
  const bMinZ = toY(-half, cz, s, hh);

  ctx.strokeStyle = 'rgba(245, 222, 179, 0.32)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(bMinX, bMinZ, half * 2 * s, half * 2 * s);

  ctx.strokeStyle = 'rgba(255, 248, 225, 0.08)';
  ctx.lineWidth = 0.8;
  for (let g = -2000; g <= 2000; g += 250) {
    const gx = toX(g, cx, s, hw);
    const gz = toY(g, cz, s, hh);
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, gz); ctx.lineTo(w, gz); ctx.stroke();
  }

  if (blankPlanet) return;

  // Alpine waterfalls + mountain stream schematic
  ctx.strokeStyle = 'rgba(186, 242, 255, 0.9)';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, 6.2 * s);
  ctx.beginPath();
  for (let i = 0; i < ALPINE_STREAM_PATH.length; i++) {
    const sx = toX(ALPINE_STREAM_PATH[i].x, cx, s, hw);
    const sz = toY(ALPINE_STREAM_PATH[i].z, cz, s, hh);
    if (i === 0) ctx.moveTo(sx, sz); else ctx.lineTo(sx, sz);
  }
  ctx.stroke();

  for (const idx of [3, 6, 10] as const) {
    const nd = ALPINE_STREAM_PATH[idx];
    const fx = toX(nd.x, cx, s, hw);
    const fz = toY(nd.z, cz, s, hh);
    ctx.fillStyle = 'rgba(224, 249, 255, 0.95)';
    ctx.beginPath(); ctx.arc(fx, fz, Math.max(2.6, 5.2 * s), 0, Math.PI * 2); ctx.fill();
  }

  // Valley waterway dashed flow centerline
  ctx.save();
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = Math.max(1.2, 2.4 * s);
  ctx.beginPath();
  for (let i = 0; i < MARSH_WATERWAY_PATH.length; i++) {
    const wx = toX(MARSH_WATERWAY_PATH[i].x, cx, s, hw);
    const wz = toY(MARSH_WATERWAY_PATH[i].z, cz, s, hh);
    if (i === 0) ctx.moveTo(wx, wz); else ctx.lineTo(wx, wz);
  }
  ctx.stroke();
  ctx.restore();

  // Zone borders (WoW dashed regional boundary style)
  ctx.save();
  ctx.setLineDash([4, 3]);
  for (const z of SURFACE_ZONES) {
    const zx = toX(z.x, cx, s, hw);
    const zz = toY(z.z, cz, s, hh);
    ctx.strokeStyle = z.surface === 'cobble' ? 'rgba(253, 230, 138, 0.5)' : 'rgba(255, 248, 231, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    if (z.shape === 'circle') {
      ctx.arc(zx, zz, Math.max(3, (z.radius ?? 20) * s), 0, Math.PI * 2);
    } else {
      const rw = (z.width ?? 20) * s;
      const rd = (z.depth ?? 20) * s;
      ctx.rect(zx - rw * 0.5, zz - rd * 0.5, Math.max(5, rw), Math.max(5, rd));
    }
    ctx.stroke();
  }
  ctx.restore();

  // Cartographic roads: dark casing + warm road surface
  const rcx = toX(0, cx, s, hw);
  const rcz = toY(0, cz, s, hh);
  ctx.lineCap = 'butt';
  for (const pass of [0, 1] as const) {
    ctx.strokeStyle = pass === 0 ? 'rgba(28, 25, 23, 0.8)' : 'rgba(203, 193, 174, 0.88)';
    for (const r of ROAD_SEGMENTS) {
      const x1 = toX(r.x1, cx, s, hw);
      const z1 = toY(r.z1, cz, s, hh);
      const x2 = toX(r.x2, cx, s, hw);
      const z2 = toY(r.z2, cz, s, hh);
      ctx.lineWidth = Math.max(pass === 0 ? 3.2 : 1.6, (r.width + (pass === 0 ? 3.2 : 0)) * s);
      ctx.beginPath(); ctx.moveTo(x1, z1); ctx.lineTo(x2, z2); ctx.stroke();
    }
    ctx.lineWidth = Math.max(pass === 0 ? 3.2 : 1.6, (10 + (pass === 0 ? 3.2 : 0)) * s);
    ctx.beginPath(); ctx.arc(rcx, rcz, 31.3 * s, 0, Math.PI * 2); ctx.stroke();
  }

  // Bridges & Pier
  for (const br of WATERWAY_BRIDGES) {
    const bx1 = toX(br.cx - br.halfSpanX, cx, s, hw);
    const bz1 = toY(br.cz, cz, s, hh);
    const bx2 = toX(br.cx + br.halfSpanX, cx, s, hw);
    const bz2 = toY(br.cz, cz, s, hh);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(3, br.halfW * 2 * s);
    ctx.beginPath(); ctx.moveTo(bx1, bz1); ctx.lineTo(bx2, bz2); ctx.stroke();
  }
  const pX1 = toX(PLAZA_LAKESIDE_PIER.x, cx, s, hw);
  const pZ1 = toY(PLAZA_LAKESIDE_PIER.maxZ, cz, s, hh);
  const pX2 = toX(PLAZA_LAKESIDE_PIER.x, cx, s, hw);
  const pZ2 = toY(PLAZA_LAKESIDE_PIER.minZ, cz, s, hh);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = Math.max(2.6, PLAZA_LAKESIDE_PIER.halfW * 2 * s);
  ctx.beginPath(); ctx.moveTo(pX1, pZ1); ctx.lineTo(pX2, pZ2); ctx.stroke();

  const pkX = toX(ALPINE_PEAK.x, cx, s, hw);
  const pkZ = toY(ALPINE_PEAK.z, cz, s, hh);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.moveTo(pkX, pkZ - 7); ctx.lineTo(pkX + 5.5, pkZ + 4); ctx.lineTo(pkX - 5.5, pkZ + 4); ctx.closePath(); ctx.fill();
}

export function drawPoiLabels(
  ctx: CanvasRenderingContext2D,
  pois: readonly WorldMapPoi[],
  activeWpId: string | null,
  cx: number,
  cz: number,
  s: number,
  w: number,
  h: number,
  lang: 'fa' | 'en'
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  ctx.textAlign = 'center';
  for (const poi of pois) {
    const ix = toX(poi.x, cx, s, hw);
    const iz = toY(poi.z, cz, s, hh);
    if (ix < -50 || ix > w + 50 || iz < -24 || iz > h + 24) continue;
    const active = activeWpId === poi.id;
    const isMacro = poi.category === 'zone' || poi.id === 'alpine_peak' || poi.id === 'central_plaza';
    ctx.fillStyle = active ? '#fbbf24' : poi.color;
    ctx.beginPath();
    ctx.arc(ix, iz, active ? 6 : isMacro ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(12, 18, 32, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const lbl = lang === 'fa' ? poi.labelFa : poi.labelEn;
    ctx.font = isMacro ? '700 12px system-ui, Tahoma, sans-serif' : '600 11px system-ui, Tahoma, sans-serif';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = 'rgba(7, 15, 29, 0.94)';
    ctx.strokeText(lbl, ix, iz - 9);
    ctx.fillStyle = active ? '#fde68a' : isMacro ? '#fef3c7' : '#f1f5f9';
    ctx.fillText(lbl, ix, iz - 9);
  }
}

export function drawCartoChrome(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: number,
  lang: 'fa' | 'en'
): void {
  // Subtle cartographic parchment-dark edge vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5, 10, 20, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Scale bar (bottom-left)
  const targetM = 80 / Math.max(0.01, s);
  const niceSteps = [50, 100, 200, 500, 1000];
  const barM = niceSteps.find((v) => v >= targetM * 0.7) ?? 1000;
  const barPx = barM * s;
  ctx.fillStyle = 'rgba(10, 16, 28, 0.84)';
  ctx.fillRect(10, h - 32, barPx + 24, 22);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(18, h - 16); ctx.lineTo(18 + barPx, h - 16); ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 10px system-ui, Tahoma, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(barM >= 1000 ? `${barM / 1000} km` : `${barM} m`, 18, h - 20);

  // Bathymetry depth bar (bottom-right)
  ctx.fillStyle = 'rgba(10, 16, 28, 0.84)';
  ctx.fillRect(w - 146, h - 32, 136, 22);
  const grd = ctx.createLinearGradient(w - 138, 0, w - 66, 0);
  grd.addColorStop(0, '#48d1d8');
  grd.addColorStop(0.5, '#0e7490');
  grd.addColorStop(1, '#05193d');
  ctx.fillStyle = grd;
  ctx.fillRect(w - 138, h - 23, 72, 6);
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'right';
  ctx.fillText(lang === 'fa' ? 'کم‌عمق→عمیق' : 'Depth', w - 14, h - 17);

  // WoW Compass Rose (top-right)
  const cx = w - 28;
  const cy = 28;
  ctx.fillStyle = 'rgba(10, 16, 28, 0.84)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath(); ctx.moveTo(cx, cy - 13); ctx.lineTo(cx + 3.5, cy - 2); ctx.lineTo(cx - 3.5, cy - 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath(); ctx.moveTo(cx, cy + 13); ctx.lineTo(cx + 3.5, cy + 2); ctx.lineTo(cx - 3.5, cy + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - 5);
}