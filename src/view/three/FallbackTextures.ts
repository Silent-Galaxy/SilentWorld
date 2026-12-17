export function makeFallbackCanvas(
  baseHex: string,
  grainHex: string,
  mode: 'noise' | 'grid' | 'flatNormal' | 'arm' | 'halo' | 'leafCutout'
): HTMLCanvasElement {
  if (mode === 'leafCutout') return buildLeafCutoutCanvas();
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');

  if (mode === 'flatNormal') {
    ctx.fillStyle = 'rgb(128,128,255)';
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  if (mode === 'arm') {
    ctx.fillStyle = 'rgb(255,215,0)';
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  if (mode === 'halo') {
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.5);
    grad.addColorStop(0, 'rgba(255, 232, 165, 0.95)');
    grad.addColorStop(0.45, 'rgba(255, 200, 110, 0.35)');
    grad.addColorStop(1, 'rgba(255, 180, 80, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = grainHex;

  if (mode === 'grid') {
    for (let y = 8; y < size; y += 24) {
      for (let x = 8; x < size; x += 24) {
        ctx.fillRect(x, y, 16, 16);
      }
    }
    return canvas;
  }

  for (let i = 0; i < 1600; i++) {
    ctx.fillRect((i * 53) % size, (i * 97) % size, 2, 2);
  }
  return canvas;
}

function buildLeafCutoutCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');
  ctx.clearRect(0, 0, size, size);

  const leafColors = ['#4d8c42', '#64a84e', '#7cc25e', '#3d7835', '#8fd16b'];
  const cx = size * 0.5;
  const cy = size * 0.5;

  for (let i = 0; i < 58; i++) {
    const angle = i * 2.39996; // golden angle cluster
    const dist = Math.sqrt((i + 0.5) / 58) * 165;
    const lx = cx + Math.cos(angle) * dist;
    const ly = cy + Math.sin(angle) * dist;
    const len = 52 + (i % 5) * 9;
    const wid = 24 + (i % 4) * 5;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle + ((i % 3) - 1) * 0.35);
    ctx.fillStyle = leafColors[i % leafColors.length];
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(0, -wid, len * 0.55, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
    ctx.fill();

    ctx.strokeStyle = 'rgba(220, 250, 175, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-len * 0.4, 0);
    ctx.lineTo(len * 0.45, 0);
    ctx.stroke();
    ctx.restore();
  }
  return canvas;
}