import { clamp } from '../../core/MathUtils.ts';
import type { WaterKind } from '../../model/world/WaterZones.ts';
import type { SurfaceType } from '../../model/world/WorldConfig.ts';

export interface MapLayerFlags {
  schematic: boolean;
  labels: boolean;
}

export function shadeCartoPixel(
  h: number,
  sx: number,
  sz: number,
  surface: SurfaceType,
  waterKind: WaterKind,
  waterDepth: number,
  nearShore: boolean,
  outRgb: [number, number, number]
): void {
  if (waterKind !== 'none' && waterDepth > 0.02) {
    if (waterKind === 'marsh') {
      const d = clamp(waterDepth / 4.2, 0, 1);
      outRgb[0] = Math.round(44 - d * 24);
      outRgb[1] = Math.round(132 - d * 64);
      outRgb[2] = Math.round(104 - d * 48);
      return;
    }
    if (waterKind === 'stream') {
      const d = clamp(waterDepth / 2.6, 0, 1);
      outRgb[0] = Math.round(92 - d * 36);
      outRgb[1] = Math.round(212 - d * 46);
      outRgb[2] = Math.round(226 - d * 28);
      return;
    }
    // Deep bathymetric shading + 2m depth contour bands + coastal rim
    const dNorm = clamp(waterDepth / 9.5, 0, 1);
    const rim = waterDepth < 0.45 ? (1 - waterDepth / 0.45) * 0.45 : 0;
    const depthStep = Math.abs(((waterDepth % 2.0) + 2.0) % 2.0 - 1.0);
    const contour = waterDepth > 1.0 && depthStep > 0.88 ? 0.9 : 1.0;
    const r = (1 - dNorm) * 62 + dNorm * 5 + rim * 120;
    const g = (1 - dNorm) * 204 + dNorm * 32 + rim * 42;
    const b = (1 - dNorm) * 214 + dNorm * 72 + rim * 26;
    outRgb[0] = clamp(Math.round(r * contour), 0, 255);
    outRgb[1] = clamp(Math.round(g * contour), 0, 255);
    outRgb[2] = clamp(Math.round(b * contour), 0, 255);
    return;
  }

  // NW directional solar hillshade + valley occlusion
  const invLen = 1 / Math.sqrt(sx * sx + 1 + sz * sz);
  const ndotl = (-sx * -0.65 + 1 * 0.72 - sz * -0.55) * invLen;
  const shade = clamp(0.68 + ndotl * 0.52, 0.46, 1.24);

  let r = 92;
  let g = 136;
  let b = 76;
  if (h > 350) {
    const sn = clamp((h - 350) / 180, 0, 1);
    r = 148 + sn * 96;
    g = 156 + sn * 90;
    b = 166 + sn * 84;
  } else if (h > 72) {
    const rk = clamp((h - 72) / 220, 0, 1);
    r = 124 + rk * 24;
    g = 130 + rk * 18;
    b = 104 + rk * 38;
  } else if (surface === 'sand') {
    r = 212;
    g = 180;
    b = 114;
  } else if (surface === 'mud') {
    r = 134;
    g = 108;
    b = 76;
  } else if (surface === 'cobble' || surface === 'concrete') {
    r = 128;
    g = 136;
    b = 148;
  } else if (surface === 'asphalt') {
    r = 92;
    g = 101;
    b = 115;
  } else {
    const hill = clamp(h / 45, 0, 1);
    r = 88 + hill * 44;
    g = 136 + hill * 20;
    b = 76 + hill * 16;
  }

  if (nearShore && h < 4.5) {
    r = r * 0.65 + 208 * 0.35;
    g = g * 0.65 + 188 * 0.35;
    b = b * 0.65 + 138 * 0.35;
  }

  // Cartographic contour rings every 25m (stronger every 100m)
  let contour = 1.0;
  if (h > 6) {
    const m25 = Math.abs(((h % 25) + 25) % 25 - 12.5);
    const m100 = Math.abs(((h % 100) + 100) % 100 - 50);
    if (m100 > 46.5) contour = 0.8;
    else if (m25 > 11.35) contour = 0.9;
  }

  outRgb[0] = clamp(Math.round(r * shade * contour), 0, 255);
  outRgb[1] = clamp(Math.round(g * shade * contour), 0, 255);
  outRgb[2] = clamp(Math.round(b * shade * contour), 0, 255);
}