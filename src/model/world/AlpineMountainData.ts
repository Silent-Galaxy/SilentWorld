import { clamp, smoothstep } from '../../core/MathUtils.ts';
import {
  ALPINE_MARSH,
  ALPINE_PEAK,
  isNearAlpineMountain,
  sampleAlpineMarshLobeRadius,
  sampleBaseAlpineShape
} from './AlpineBaseField.ts';
import {
  ALPINE_STREAM_PATH,
  sampleAlpineCarRoad,
  sampleAlpineSkiPiste,
  sampleAlpineStair,
  type StreamNode
} from './AlpinePathsData.ts';
import { fbm2D } from './Noise2D.ts';
import { WORLD_CONFIG } from './WorldConfig.ts';

export { ALPINE_MARSH, ALPINE_PEAK, ALPINE_STREAM_PATH, isNearAlpineMountain, sampleAlpineMarshLobeRadius, type StreamNode };

export interface AlpineSample {
  readonly height: number;
  readonly hasOverride: boolean;
  readonly rockMask: number;
  readonly snowMask: number;
  readonly streamMask: number;
  readonly marshMask: number;
  readonly roadMask: number;
  readonly skiMask: number;
  readonly stairMask: number;
}

const EMPTY_ALPINE: AlpineSample = {
  height: 0, hasOverride: false, rockMask: 0, snowMask: 0,
  streamMask: 0, marshMask: 0, roadMask: 0, skiMask: 0, stairMask: 0
};

function sampleStreamDistance(x: number, z: number): { dist: number; y: number; halfW: number; cascade: number } {
  if (x < -260 || x > -120 || z < -945 || z > -645) return { dist: 9999, y: 0, halfW: 5, cascade: 0 };
  let bestDist = 9999; let bestY = 0; let bestW = 5; let bestCascade = 0;
  for (let i = 0; i < ALPINE_STREAM_PATH.length - 1; i++) {
    const a = ALPINE_STREAM_PATH[i]; const b = ALPINE_STREAM_PATH[i + 1];
    const vx = b.x - a.x; const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t = lenSq > 0.001 ? clamp(((x - a.x) * vx + (z - a.z) * vz) / lenSq, 0, 1) : 0;
    const d = Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t));
    if (d < bestDist) {
      bestDist = d; bestY = a.y + (b.y - a.y) * t;
      bestW = (a.width + (b.width - a.width) * t) * 0.5;
      bestCascade = a.cascade + (b.cascade - a.cascade) * t;
    }
  }
  return { dist: bestDist, y: bestY, halfW: bestW, cascade: bestCascade };
}

export function sampleAlpineMountain(x: number, z: number, baseHeight: number): AlpineSample {
  if (!isNearAlpineMountain(x, z)) return EMPTY_ALPINE;

  const seed = WORLD_CONFIG.seed;
  const r = Math.hypot(x - ALPINE_PEAK.x, z - ALPINE_PEAK.z);
  const shape = sampleBaseAlpineShape(x, z, baseHeight);
  let height = shape.height;
  let rockMask = shape.rockMask;
  let snowMask = shape.snowMask;
  let streamMask = 0; let marshMask = 0; let roadMask = 0; let skiMask = 0; let stairMask = 0;
  let hasOverride = r < ALPINE_PEAK.radius;

  const st = sampleStreamDistance(x, z);
  const apexProtect = smoothstep(6.0, 22.0, r);
  const halfBed = st.halfW * (0.9 + 0.4 * apexProtect);
  const valleyR = halfBed + 14 + 14 * apexProtect;
  if (st.dist < valleyR && apexProtect > 0.02) {
    hasOverride = true;
    const bedY = st.y - (st.cascade > 0.55 ? 0.9 : 1.5);
    const bankT = smoothstep(halfBed, valleyR, st.dist);
    const valleyTarget = bedY + Math.pow(bankT, 1.35) * 24.0;
    height = height + (valleyTarget - height) * (1 - smoothstep(halfBed, valleyR, st.dist)) * apexProtect;
    streamMask = (1 - smoothstep(halfBed * 0.5, halfBed + 2.5, st.dist)) * apexProtect;
    if (streamMask > 0.1) rockMask = Math.max(rockMask, streamMask * 0.88);
  }

  const mdx = x - ALPINE_MARSH.x; const mdz = z - ALPINE_MARSH.z;
  const mDist = Math.hypot(mdx, mdz);
  if (mDist < ALPINE_MARSH.radius + 36) {
    hasOverride = true;
    const mAng = Math.atan2(mdz, mdx);
    const lobeR = sampleAlpineMarshLobeRadius(mAng);
    const rimOuter = lobeR + 26;
    if (mDist <= lobeR) {
      const edgeDist = lobeR - mDist;
      const deepT = smoothstep(lobeR, lobeR * 0.24, mDist);
      const bedRipple = (fbm2D(x * 0.045, z * 0.045, seed + 881, 3) - 0.5) * 0.42;
      const pondBed = ALPINE_MARSH.waterY + 0.32 - Math.pow(deepT, 0.78) * 4.55 + bedRipple * smoothstep(0, 10, edgeDist);
      const basinBlend = smoothstep(lobeR, lobeR - 9, mDist);
      height = height + (pondBed - height) * basinBlend;
      marshMask = Math.max(
        basinBlend * (1 - smoothstep(ALPINE_MARSH.waterY + 0.25, ALPINE_MARSH.waterY + 0.95, height)),
        smoothstep(lobeR, lobeR - 6, mDist) * 0.58
      );
    } else if (mDist < rimOuter) {
      const rimT = 1 - smoothstep(lobeR, rimOuter, mDist);
      const inflowOpen = smoothstep(22, 6, st.dist) * (z < ALPINE_MARSH.z - 6 ? 1 : 0);
      const outflowOpen = smoothstep(16, 5, Math.abs(x - ALPINE_MARSH.x)) * (z > ALPINE_MARSH.z + 18 ? 1 : 0);
      const openFactor = Math.max(inflowOpen, outflowOpen);
      const rimHeight = Math.max(height, ALPINE_MARSH.waterY + 0.95 + (fbm2D(x * 0.04, z * 0.04, seed + 823, 2) - 0.3) * 1.0);
      height = height + (rimHeight - height) * rimT * (1 - openFactor * 0.9);
      marshMask = rimT * 0.46;
    }
  }

  const ski = sampleAlpineSkiPiste(x, z);
  if (ski.dist < ski.halfW + 15) {
    hasOverride = true;
    const berm = Math.exp(-Math.pow((ski.dist - ski.halfW * 0.94) / 2.8, 2)) * 1.9;
    const bowl = Math.pow(smoothstep(ski.halfW * 0.5, ski.halfW + 15, ski.dist), 1.5) * 3.2;
    const skiW = 1 - smoothstep(ski.halfW, ski.halfW + 15, ski.dist);
    height = height + (ski.y + bowl + berm - height) * skiW * 0.92;
    skiMask = ski.mask;
    if (skiMask > 0.08) snowMask = Math.max(snowMask, skiMask);
  }

  const stair = sampleAlpineStair(x, z);
  if (stair.dist < stair.halfW + 3.2) {
    hasOverride = true;
    const benchW = 1 - smoothstep(stair.halfW + 0.4, stair.halfW + 3.2, stair.dist);
    height = height + (stair.y - 0.22 - height) * benchW * 0.92;
    stairMask = stair.mask;
  }

  const road = sampleAlpineCarRoad(x, z);
  const flatEdge = road.halfW + 2.4;
  const shoulderEdge = flatEdge + 10.5;
  if (road.dist < shoulderEdge) {
    hasOverride = true;
    const roadW = 1 - smoothstep(flatEdge, shoulderEdge, road.dist);
    height = height + (road.y - height) * roadW;
    roadMask = road.mask;
    if (roadMask > 0.2) { rockMask *= 1 - roadMask; snowMask *= 1 - roadMask * 0.85; }
  }

  return { height, hasOverride, rockMask, snowMask, streamMask, marshMask, roadMask, skiMask, stairMask };
}