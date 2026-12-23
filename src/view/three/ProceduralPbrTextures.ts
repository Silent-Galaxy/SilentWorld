import * as THREE from 'three';

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');
  return { canvas, ctx };
}

function buildNormalCanvasFromHeight(
  size: number,
  strength: number,
  sampleH: (u: number, v: number) => number
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const eps = 1 / size;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const dx = (sampleH((u + eps) % 1, v) - sampleH((u - eps + 1) % 1, v)) * strength;
      const dy = (sampleH(u, (v + eps) % 1) - sampleH(u, (v - eps + 1) % 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((dy * inv) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((inv) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function buildWaterCausticsCanvas(): HTMLCanvasElement {
  const size = 256; const cells = 7;
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size); const d = img.data;
  const pts: [number, number][] = [];
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const h1 = Math.abs(Math.sin(cx * 127.1 + cy * 311.7) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(cx * 269.5 + cy * 183.3) * 43758.5453) % 1;
      pts.push([cx + 0.14 + h1 * 0.72, cy + 0.14 + h2 * 0.72]);
    }
  }
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wx = Math.sin(v * tau * 2 + Math.cos(u * tau) * 0.7) * 0.16;
      const wy = Math.cos(u * tau * 2 - Math.sin(v * tau) * 0.7) * 0.16;
      const px = ((u + wx * 0.08 + 1) % 1) * cells;
      const py = ((v + wy * 0.08 + 1) % 1) * cells;
      const ix = Math.floor(px); const iy = Math.floor(py);
      let d1 = 9; let d2 = 9;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ((ix + ox) % cells + cells) % cells;
          const cy = ((iy + oy) % cells + cells) % cells;
          const pt = pts[cy * cells + cx];
          const dist = Math.hypot(pt[0] + (ix + ox - cx) - px, pt[1] + (iy + oy - cy) - py);
          if (dist < d1) { d2 = d1; d1 = dist; } else if (dist < d2) d2 = dist;
        }
      }
      const ridge = 1 - Math.min(1, (d2 - d1) * 4.4);
      const fine = 0.5 + 0.5 * Math.sin(u * tau * 5 + v * tau * 3 + ridge * 3.1);
      const glow = Math.pow(ridge, 1.75) * (0.78 + 0.22 * fine);
      const idx = (y * size + x) * 4;
      d[idx] = Math.min(255, Math.round(125 + glow * 130));
      d[idx + 1] = Math.min(255, Math.round(222 + glow * 33));
      d[idx + 2] = 255; d[idx + 3] = Math.min(255, Math.round(14 + glow * 228));
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function buildWaterNormalCanvas(): HTMLCanvasElement {
  const tau = Math.PI * 2;
  const trochoid = (p: number): number => Math.pow(0.5 + 0.5 * Math.sin(p), 1.45);
  return buildNormalCanvasFromHeight(256, 6.2, (u, v) => {
    const a = u * tau; const b = v * tau;
    const warpX = Math.sin(b * 2 + Math.cos(a * 3) * 0.6) * 0.48 + Math.cos(a - b * 2) * 0.28;
    const warpY = Math.cos(a * 2 - Math.sin(b * 3) * 0.6) * 0.48 + Math.sin(b + a * 2) * 0.28;
    const s1 = trochoid(a * 2 + b * 3 + warpX);
    const s2 = trochoid(a * 3 - b * 5 + warpY);
    const s3 = trochoid(a * 7 + b * 4 - warpX * 0.7) * 0.55;
    const s4 = trochoid(a * 5 - b * 9 + warpY * 0.7) * 0.42;
    const cap = Math.sin(a * 11 + b * 17 + warpX) * 0.11 + Math.cos(a * 19 - b * 13 + warpY) * 0.08;
    const micro = Math.sin(a * 29 + b * 23) * 0.04 + Math.cos(a * 31 - b * 27) * 0.035;
    return s1 * 0.34 + s2 * 0.28 + s3 * 0.22 + s4 * 0.16 + cap + micro;
  });
}

export function buildFurNormalCanvas(): HTMLCanvasElement {
  const tau = Math.PI * 2;
  return buildNormalCanvasFromHeight(128, 2.8, (u, v) => {
    const a = u * tau; const b = v * tau;
    return Math.sin(a * 32 + Math.sin(b * 5) * 1.6) * 0.4 + Math.cos(b * 8 + a * 20) * 0.2;
  });
}

export function buildSkinPoreNormalCanvas(): HTMLCanvasElement {
  const tau = Math.PI * 2;
  return buildNormalCanvasFromHeight(128, 2.2, (u, v) => {
    const a = u * tau;
    const b = v * tau;
    return (
      Math.sin(a * 11 + Math.cos(b * 9)) * 0.35 +
      Math.cos(b * 13 + Math.sin(a * 7)) * 0.35 +
      Math.sin((a + b) * 19) * 0.2
    );
  });
}

export function buildScaleNormalCanvas(): HTMLCanvasElement {
  return buildNormalCanvasFromHeight(128, 4.2, (u, v) => {
    const sx = u * 12;
    const sy = v * 12;
    const row = Math.floor(sy);
    const fx = (sx + (row % 2) * 0.5) % 1 - 0.5;
    const fy = (sy % 1) - 0.5;
    const r = Math.min(1, Math.hypot(fx, fy) * 1.85);
    return Math.cos(r * Math.PI * 0.5) * 0.65 + Math.sin(u * Math.PI * 24) * 0.05;
  });
}

export function buildClothWeaveCanvases(): { readonly diff: HTMLCanvasElement; readonly nor: HTMLCanvasElement } {
  const size = 128;
  const tau = Math.PI * 2;
  const sampleTwill = (u: number, v: number): number => {
    const warp = Math.sin(u * tau * 24) * 0.5 + 0.5;
    const weft = Math.sin(v * tau * 24) * 0.5 + 0.5;
    const diag = Math.sin((u + v) * tau * 12);
    return (diag > 0 ? warp : weft) * 0.65 + Math.sin(u * tau * 4) * 0.08;
  };
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = sampleTwill(x / size, y / size);
      const vByte = Math.round(212 + h * 43);
      const idx = (y * size + x) * 4;
      d[idx] = vByte;
      d[idx + 1] = vByte;
      d[idx + 2] = vByte;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { diff: canvas, nor: buildNormalCanvasFromHeight(size, 4.0, sampleTwill) };
}

export function buildAviaryWireCanvas(): HTMLCanvasElement {
  const size = 128; const { canvas, ctx } = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 3;
  for (let i = 0; i <= size; i += 21) {
    ctx.beginPath(); ctx.moveTo(i + 0.5, 0); ctx.lineTo(i + 0.5, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i + 0.5); ctx.lineTo(size, i + 0.5); ctx.stroke();
  }
  return canvas;
}

export function buildLilyPadCanvases(): { readonly diff: HTMLCanvasElement; readonly nor: HTMLCanvasElement } {
  const size = 256; const cx = size * 0.5; const rad = size * 0.46;
  const { canvas, ctx } = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath(); ctx.moveTo(cx, cx); ctx.arc(cx, cx, rad, 0.22, Math.PI * 2 - 0.22); ctx.closePath();
  const g = ctx.createRadialGradient(cx, cx, 8, cx, cx, rad);
  g.addColorStop(0, '#6db34f'); g.addColorStop(0.68, '#418639'); g.addColorStop(0.94, '#2c6329'); g.addColorStop(1, '#4f6d2e');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#244d20'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(190, 236, 130, 0.36)'; ctx.lineWidth = 2;
  for (let i = 1; i < 15; i++) {
    const a = 0.28 + (i / 15) * (Math.PI * 2 - 0.56);
    ctx.beginPath(); ctx.moveTo(cx, cx); ctx.lineTo(cx + Math.cos(a) * rad * 0.9, cx + Math.sin(a) * rad * 0.9); ctx.stroke();
  }
  const nor = buildNormalCanvasFromHeight(128, 2.8, (u, v) => {
    const dx = u - 0.5; const dy = v - 0.5;
    return Math.cos(Math.atan2(dy, dx) * 16) * 0.28 * Math.min(1, Math.hypot(dx, dy) * 3) + Math.sin(Math.hypot(dx, dy) * 20) * 0.14;
  });
  return { diff: canvas, nor };
}

export function wrapRepeatCanvasTexture(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  anisotropy: number,
  repeatX: number,
  repeatY: number,
  pool: THREE.Texture[]
): THREE.Texture {
  const tex = new THREE.Texture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  pool.push(tex);
  return tex;
}