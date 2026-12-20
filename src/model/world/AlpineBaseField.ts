import { clamp, smoothstep } from '../../core/MathUtils.ts';
import { fbm2D } from './Noise2D.ts';
import { WORLD_CONFIG } from './WorldConfig.ts';

export const ALPINE_PEAK = {
  x: -228.48,
  z: -919.31,
  radius: 335,
  targetPeakY: 765.15
} as const;

export const ALPINE_MARSH = {
  x: -152,
  z: -660,
  radius: 52,
  waterY: 13.6
} as const;

export function sampleAlpineMarshLobeRadius(angleRad: number): number {
  return ALPINE_MARSH.radius * (0.88 + 0.14 * Math.sin(angleRad * 3.0 + 0.7) + 0.08 * Math.cos(angleRad * 5.0 - 1.1));
}

export const ALPINE_SPINE: readonly { readonly x: number; readonly z: number; readonly delta: number; readonly radius: number }[] = [
  { x: -228.48, z: -919.31, delta: 725, radius: 335 },
  { x: -720, z: -1095, delta: 572, radius: 315 },
  { x: -1240, z: -1125, delta: 672, radius: 325 },
  { x: -1740, z: -1288.18, delta: 735, radius: 345 }
];

export function isNearAlpineMountain(x: number, z: number): boolean {
  return (
    (x >= -2090 && x <= 155 && z >= -1660 && z <= -540) ||
    (Math.abs(x - ALPINE_MARSH.x) <= ALPINE_MARSH.radius + 40 &&
      Math.abs(z - ALPINE_MARSH.z) <= ALPINE_MARSH.radius + 40)
  );
}

export function sampleMacroHeightApprox(x: number, z: number): number {
  const boxDist = Math.hypot(Math.max(0, Math.abs(x) - 268), Math.max(0, Math.abs(z) - 268));
  const urbanMask = smoothstep(0, 210, boxDist);
  if (urbanMask <= 0.0001) return 0;
  const dist = Math.hypot(x, z);
  const rolling = (fbm2D(x * 0.0022, z * 0.0022, WORLD_CONFIG.seed, 4) - 0.44) * 26;
  const ridgeRaw = 1 - Math.abs(fbm2D(x * 0.0017, z * 0.0017, WORLD_CONFIG.seed + 131, 4) * 2 - 1);
  const mountainMask = smoothstep(440, 960, dist);
  const ridges = Math.pow(ridgeRaw, 2.15) * 44 * mountainMask;
  return (rolling + ridges) * urbanMask;
}

export interface BaseAlpineSample {
  readonly height: number;
  readonly rockMask: number;
  readonly snowMask: number;
}

function sampleRangeSpine(x: number, z: number): { dist: number; delta: number; radius: number; t: number } {
  let bestD = 9999;
  let bestDelta = 0;
  let bestR = 320;
  let bestT = 0;
  const segCount = ALPINE_SPINE.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = ALPINE_SPINE[i];
    const b = ALPINE_SPINE[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const u = clamp(((x - a.x) * vx + (z - a.z) * vz) / lenSq, 0, 1);
    const d = Math.hypot(x - (a.x + vx * u), z - (a.z + vz * u));
    if (d < bestD) {
      bestD = d;
      bestDelta = a.delta + (b.delta - a.delta) * u;
      bestR = a.radius + (b.radius - a.radius) * u;
      bestT = (i + u) / segCount;
    }
  }
  return { dist: bestD, delta: bestDelta, radius: bestR, t: bestT };
}

export function sampleBaseAlpineShape(x: number, z: number, baseHeight: number): BaseAlpineSample {
  const seed = WORLD_CONFIG.seed;
  const rEast = Math.hypot(x - ALPINE_PEAK.x, z - ALPINE_PEAK.z);
  const spine = sampleRangeSpine(x, z);
  if (rEast >= ALPINE_PEAK.radius && spine.dist >= spine.radius) return { height: baseHeight, rockMask: 0, snowMask: 0 };

  const wx = x + (fbm2D(x * 0.0048, z * 0.0048, seed + 17, 3) - 0.5) * 58;
  const wz = z + (fbm2D(x * 0.0048, z * 0.0048, seed + 73, 3) - 0.5) * 58;
  const r1 = 1 - Math.abs(fbm2D(wx * 0.0064, wz * 0.0064, seed + 211, 4) * 2 - 1);
  const r2 = 1 - Math.abs(fbm2D(wx * 0.018, wz * 0.018, seed + 409, 3) * 2 - 1);
  const fractures = Math.pow(r1, 1.72) * 0.68 + Math.pow(r2, 2.05) * 0.32;

  let eastDelta = 0;
  if (rEast < ALPINE_PEAK.radius) {
    const u = clamp(1 - rEast / ALPINE_PEAK.radius, 0, 1);
    const envFade = smoothstep(ALPINE_PEAK.radius, ALPINE_PEAK.radius - 58, rEast);
    const ang = Math.atan2(wz - ALPINE_PEAK.z, wx - ALPINE_PEAK.x);
    const spurShape = 0.78 + 0.22 * (0.5 + 0.5 * Math.cos(ang * 5.0 + 0.75));
    const ridgeBlend = smoothstep(10, 56, rEast);
    const spur = 1 - ridgeBlend + ridgeBlend * spurShape;
    const ridgeMul = 1 - ridgeBlend + ridgeBlend * (0.74 + 0.42 * fractures);
    const summitCap = Math.exp(-(rEast * rEast) / (36 * 36)) * 76;
    eastDelta = (Math.pow(u, 1.56) * 649.4 * spur * ridgeMul + summitCap) * envFade;
  }

  let rangeDelta = 0;
  if (spine.dist < spine.radius && spine.t > 0.06) {
    const uS = clamp(1 - spine.dist / spine.radius, 0, 1);
    const sFade = smoothstep(spine.radius, spine.radius - 58, spine.dist) * smoothstep(0.06, 0.22, spine.t);
    const westPeakDist = Math.hypot(x + 1740, z + 1288.18);
    const ridgeNois = 0.76 + 0.38 * fractures;
    const crestBlend = smoothstep(12, 48, spine.dist);
    const westCap = Math.exp(-(westPeakDist * westPeakDist) / (38 * 38)) * 72;
    const sag = Math.sin(spine.t * Math.PI * 3.0) * 32 * smoothstep(120, 15, spine.dist);
    rangeDelta = (Math.pow(uS, 1.52) * (spine.delta - 65 - sag) * (1 - crestBlend + crestBlend * ridgeNois) + westCap) * sFade;
  }

  const rawDelta = Math.max(eastDelta, rangeDelta) + Math.max(0, 32 - Math.abs(eastDelta - rangeDelta)) * 0.22 * (eastDelta > 10 && rangeDelta > 10 ? 1 : 0);
  const strata = Math.sin(rawDelta * 0.145 + r2 * 4.4) * 5.2 * smoothstep(70, 260, rawDelta) * smoothstep(695, 570, rawDelta);
  const crags = (r2 - 0.42) * 13.5 * smoothstep(65, 220, rawDelta) * smoothstep(715, 620, rawDelta);
  const height = baseHeight + rawDelta + strata + crags;

  const rockMask = clamp(smoothstep(140, 290, height) * 0.75 + smoothstep(0.45, 0.85, fractures) * smoothstep(65, 160, height) * 0.6, 0, 1);
  const snowMask = clamp(smoothstep(350, 520, height) * (1 - fractures * 0.35), 0, 1);
  return { height, rockMask, snowMask };
}

export function sampleBaseAlpineHeight(x: number, z: number): number {
  return sampleBaseAlpineShape(x, z, sampleMacroHeightApprox(x, z)).height;
}