import * as THREE from 'three';
import { mergeNormalizedGeos } from './DisposableGroup.ts';

export type FishSpeciesKey = 'clownfish' | 'tang' | 'snapper' | 'chromis' | 'trout' | 'carp';

export interface SchoolMeshPack {
  readonly geo: THREE.BufferGeometry;
  readonly tex: THREE.CanvasTexture;
  readonly mat: THREE.MeshStandardMaterial;
}

const AXIAL_STATIONS: readonly [z: number, w: number, h: number][] = [
  [0.50, 0.014, 0.020],
  [0.41, 0.056, 0.088],
  [0.24, 0.105, 0.165],
  [0.02, 0.112, 0.182],
  [-0.18, 0.082, 0.132],
  [-0.33, 0.036, 0.058],
  [-0.42, 0.018, 0.034]
];

function buildTriFin(verts: readonly number[], uvs: readonly number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  g.computeVertexNormals();
  return g;
}

export function buildDetailedFishGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const segs = 10; const cols = AXIAL_STATIONS.length;
  const pos: number[] = []; const uv: number[] = []; const idx: number[] = [];
  for (let i = 0; i < cols; i++) {
    const [z, w, h] = AXIAL_STATIONS[i];
    const u = 0.5 - z;
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const sx = Math.sin(a) * w; const sy = Math.cos(a) * h;
      pos.push(sx, sy, z);
      uv.push(Math.max(0.02, Math.min(0.98, u)), Math.max(0.05, Math.min(0.95, 0.5 + sy * 2.2)));
    }
  }
  const stride = segs + 1;
  for (let i = 0; i < cols - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j; const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1; const d = i * stride + j + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  body.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  body.setIndex(idx);
  body.computeVertexNormals();
  parts.push(body);

  parts.push(buildTriFin(
    [0, 0.02, -0.36, 0, 0.17, -0.58, 0, 0, -0.49,  0, 0, -0.49, 0, 0.17, -0.58, 0, 0.02, -0.36,
     0, -0.02, -0.36, 0, 0, -0.49, 0, -0.16, -0.57,  0, -0.16, -0.57, 0, 0, -0.49, 0, -0.02, -0.36],
    [0.86, 0.55, 0.98, 0.92, 0.94, 0.5,  0.94, 0.5, 0.98, 0.92, 0.86, 0.55,
     0.86, 0.45, 0.94, 0.5, 0.98, 0.1,  0.98, 0.1, 0.94, 0.5, 0.86, 0.45]
  ));
  parts.push(buildTriFin(
    [0, 0.15, 0.14, 0, 0.27, -0.05, 0, 0.11, -0.18,  0, 0.11, -0.18, 0, 0.27, -0.05, 0, 0.15, 0.14,
     0, -0.11, -0.06, 0, -0.19, -0.22, 0, -0.07, -0.26,  0, -0.07, -0.26, 0, -0.19, -0.22, 0, -0.11, -0.06],
    [0.36, 0.82, 0.55, 0.96, 0.68, 0.78,  0.68, 0.78, 0.55, 0.96, 0.36, 0.82,
     0.56, 0.2, 0.72, 0.08, 0.76, 0.25,  0.76, 0.25, 0.72, 0.08, 0.56, 0.2]
  ));
  for (const s of [-1, 1]) {
    parts.push(buildTriFin(
      [s * 0.09, -0.02, 0.14, s * 0.24, -0.06, -0.03, s * 0.1, -0.08, 0.01,
       s * 0.1, -0.08, 0.01, s * 0.24, -0.06, -0.03, s * 0.09, -0.02, 0.14],
      [0.35, 0.45, 0.52, 0.3, 0.48, 0.4,  0.48, 0.4, 0.52, 0.3, 0.35, 0.45]
    ));
  }
  return mergeNormalizedGeos(parts);
}

export function buildFishSpeciesTexture(kind: FishSpeciesKey): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  if (kind === 'clownfish') {
    bg.addColorStop(0, '#ea580c'); bg.addColorStop(0.55, '#fb923c'); bg.addColorStop(1, '#fed7aa');
  } else if (kind === 'tang') {
    bg.addColorStop(0, '#1e3a8a'); bg.addColorStop(0.5, '#2563eb'); bg.addColorStop(1, '#60a5fa');
  } else if (kind === 'snapper') {
    bg.addColorStop(0, '#e11d48'); bg.addColorStop(0.45, '#f59e0b'); bg.addColorStop(1, '#fef08a');
  } else if (kind === 'trout') {
    bg.addColorStop(0, '#36533e'); bg.addColorStop(0.48, '#6f927a'); bg.addColorStop(1, '#e2e8f0');
  } else if (kind === 'carp') {
    bg.addColorStop(0, '#854d0e'); bg.addColorStop(0.5, '#d97706'); bg.addColorStop(1, '#fef3c7');
  } else {
    bg.addColorStop(0, '#0f766e'); bg.addColorStop(0.45, '#38bdf8'); bg.addColorStop(1, '#f1f5f9');
  }
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 128);

  if (kind === 'clownfish') {
    for (const bx of [56, 126, 198]) {
      ctx.fillStyle = '#1e1b18'; ctx.fillRect(bx - 13, 0, 26, 128);
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(bx - 9, 0, 18, 128);
    }
    ctx.fillStyle = '#18181b'; ctx.fillRect(222, 0, 34, 128);
  } else if (kind === 'tang') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(128, 30, 72, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(210, 0, 46, 128);
  } else if (kind === 'snapper') {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let y = 26; y < 102; y += 16) ctx.fillRect(42, y, 165, 5);
    ctx.fillStyle = '#fb7185'; ctx.fillRect(216, 0, 40, 128);
  } else if (kind === 'trout') {
    ctx.fillStyle = 'rgba(224,112,112,0.52)';
    ctx.fillRect(36, 56, 178, 14);
    ctx.fillStyle = 'rgba(15,23,42,0.58)';
    for (let k = 0; k < 22; k++) {
      ctx.beginPath(); ctx.arc(46 + ((k * 37) % 166), 24 + ((k * 23) % 42), 2.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'carp') {
    ctx.fillStyle = 'rgba(120,53,15,0.34)';
    for (let x = 44; x < 205; x += 16) ctx.fillRect(x, 18, 4, 86);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let x = 44; x < 210; x += 14) ctx.fillRect(x, 12, 3, 104);
  }

  ctx.strokeStyle = 'rgba(15,23,42,0.45)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(62, 64, 18, -0.9, 0.9); ctx.stroke();
  ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(34, 56, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#09090b'; ctx.beginPath(); ctx.arc(34, 56, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(32, 54, 1.8, 0, Math.PI * 2); ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildMantaRayGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const disc = new THREE.OctahedronGeometry(0.88, 2);
  disc.scale(1.38, 0.14, 0.9);
  parts.push(disc);
  const tail = new THREE.CylinderGeometry(0.014, 0.042, 1.2, 6);
  tail.rotateX(Math.PI * 0.5); tail.translate(0, 0, -1.05);
  parts.push(tail);
  return mergeNormalizedGeos(parts);
}

export function buildSeaTurtleGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const shell = new THREE.SphereGeometry(0.38, 12, 8);
  shell.scale(0.86, 0.42, 1.12);
  parts.push(shell);
  const head = new THREE.SphereGeometry(0.11, 8, 6);
  head.scale(0.85, 0.78, 1.2); head.translate(0, 0.02, 0.45);
  parts.push(head);
  for (const s of [-1, 1]) {
    const front = new THREE.BoxGeometry(0.46, 0.04, 0.16);
    front.rotateY(s * 0.35); front.translate(s * 0.36, -0.02, 0.14);
    const back = new THREE.BoxGeometry(0.24, 0.035, 0.12);
    back.rotateY(-s * 0.4); back.translate(s * 0.24, -0.03, -0.34);
    parts.push(front, back);
  }
  return mergeNormalizedGeos(parts);
}