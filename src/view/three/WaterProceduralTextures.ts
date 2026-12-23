function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function tileValueNoise(u: number, v: number, period: number): number {
  const px = u * period;
  const py = v * period;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
}

function tileFbm(u: number, v: number, basePeriod: number): number {
  return (
    tileValueNoise(u, v, basePeriod) * 0.54 +
    tileValueNoise(u, v, basePeriod * 2) * 0.28 +
    tileValueNoise(u, v, basePeriod * 4) * 0.18
  );
}

export function buildMarshAlgaeCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u + 0.17, v - 0.23, 5);
      const mid = tileFbm(u * 1.0, v * 1.0, 12);
      const duckweedGran = tileValueNoise(u, v, 36);
      const scum = Math.max(0, Math.min(1, (macro * 0.68 + mid * 0.32 - 0.44) * 2.9));
      const densePatch = Math.max(0, Math.min(1, (scum * 0.85 + duckweedGran * 0.35 - 0.38) * 2.4));
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(densePatch * 255);
      d[idx + 1] = Math.round(scum * 255);
      d[idx + 2] = Math.round(duckweedGran * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function buildWaterFoamCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const cells = 10;
  const pts: [number, number][] = [];
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      pts.push([cx + 0.18 + hash2(cx, cy) * 0.64, cy + 0.18 + hash2(cx + 19, cy + 7) * 0.64]);
    }
  }

  for (let y = 0; y < size; y++) {
    const py = (y / size) * cells;
    const iy = Math.floor(py);
    for (let x = 0; x < size; x++) {
      const px = (x / size) * cells;
      const ix = Math.floor(px);
      let d1 = 9;
      let d2 = 9;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ((ix + ox) % cells + cells) % cells;
          const cy = ((iy + oy) % cells + cells) % cells;
          const pt = pts[cy * cells + cx];
          const wx = pt[0] + (ix + ox - cx) - px;
          const wy = pt[1] + (iy + oy - cy) - py;
          const dist = Math.hypot(wx, wy);
          if (dist < d1) { d2 = d1; d1 = dist; } else if (dist < d2) d2 = dist;
        }
      }
      const web = Math.pow(Math.max(0, 1 - (d2 - d1) * 3.4), 1.6);
      const froth = tileFbm(x / size, y / size, 8);
      const speck = tileValueNoise(x / size, y / size, 28);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(Math.min(1, web * 0.78 + froth * 0.38) * 255);
      d[idx + 1] = Math.round(Math.min(1, froth * 0.75 + speck * 0.35) * 255);
      d[idx + 2] = Math.round(speck * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function buildBubbleSpriteCanvas(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const ny = (y + 0.5 - half) / half;
      const r = Math.hypot(nx, ny);
      const idx = (y * size + x) * 4;
      if (r >= 1.0) { d[idx + 3] = 0; continue; }
      const fres = Math.pow(r, 4.2) * 0.36;
      const rim = Math.exp(-Math.pow((r - 0.89) / 0.062, 2.0));
      const softEdge = 1.0 - Math.max(0, Math.min(1, (r - 0.93) / 0.07));
      const specMain = Math.exp(-((nx + 0.36) * (nx + 0.36) + (ny + 0.36) * (ny + 0.36)) / 0.011);
      const specBounce = Math.exp(-((nx - 0.34) * (nx - 0.34) + (ny - 0.38) * (ny - 0.38)) / 0.022) * 0.52;
      const topArc = Math.exp(-Math.pow((r - 0.66) / 0.09, 2.0)) * Math.max(0, Math.min(1, (-nx * 0.6 - ny * 0.8) * 1.4)) * 0.36;
      const body = 0.025 + fres + rim * 0.84 + topArc + specMain + specBounce;
      const irid = Math.sin(r * 14.0 + nx * 2.2) * 0.08 * rim;
      d[idx] = Math.min(255, Math.round((0.76 + specMain * 0.24 + irid) * 255));
      d[idx + 1] = Math.min(255, Math.round((0.93 + specMain * 0.07 - irid * 0.4) * 255));
      d[idx + 2] = 255;
      d[idx + 3] = Math.min(255, Math.round(body * softEdge * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function buildUnderwaterGlowCanvas(): HTMLCanvasElement {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0.0, 'rgba(215, 248, 255, 0.34)');
  g.addColorStop(0.42, 'rgba(130, 224, 250, 0.18)');
  g.addColorStop(1.0, 'rgba(40, 160, 220, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}