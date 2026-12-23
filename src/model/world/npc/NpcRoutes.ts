export type Pt = readonly [number, number];

export { normAngle } from '../../../core/MathUtils.ts';

export function buildRoundaboutLoop(radius: number, count = 16): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, -Math.sin(a) * radius]);
  }
  return pts;
}

export function buildSquareLoop(half: number, laneOff: number): Pt[] {
  const r = half + laneOff;
  const c = half - 8;
  return [
    [r, c], [r, 0], [r, -c], [r - 1.2, -(r - 1.2)],
    [c, -r], [0, -r], [-c, -r], [-(r - 1.2), -(r - 1.2)],
    [-r, -c], [-r, 0], [-r, c], [-(r - 1.2), r - 1.2],
    [-c, r], [0, r], [c, r], [r - 1.2, r - 1.2]
  ];
}

export const LOOP_ROUNDABOUT = buildRoundaboutLoop(34.0, 16);
export const LOOP_INNER = buildSquareLoop(125, 2.3);
export const LOOP_OUTER = buildSquareLoop(245, 2.7);
export const LOOP_SE_BLVD: readonly Pt[] = [
  [-3.2, 39], [-3.2, 116], [-1.0, 126.2], [10, 127.3], [116, 127.3],
  [126.2, 126.2], [127.3, 116], [127.3, 10], [126.2, -2.0], [114, -3.2],
  [38, -3.2], [32.5, -10.5], [24, -24], [0, -34], [-24, -24], [-34, 0], [-24, 24], [-3.2, 34]
];
export const LOOP_NW_BLVD: readonly Pt[] = [
  [3.2, -39], [3.2, -116], [1.0, -126.2], [-10, -127.3], [-116, -127.3],
  [-126.2, -126.2], [-127.3, -116], [-127.3, -10], [-126.2, 2.0], [-114, 3.2],
  [-38, 3.2], [-32.5, 10.5], [-24, 24], [0, 34], [24, 24], [34, 0], [24, -24], [3.2, -34]
];

export const WALK_PLAZA_LOOP = buildRoundaboutLoop(19.0, 14);
export const JOG_PLAZA_RING = buildRoundaboutLoop(22.2, 16);
export const JOG_AVENUE: readonly Pt[] = [[-9.2, 42], [-9.2, 115], [9.2, 115], [9.2, 42]];
export const WALK_SIDEWALK_NE: readonly Pt[] = [[10.2, 44], [10.2, 114], [114, 114], [114, 10.2], [44, 10.2]];
export const WALK_SIDEWALK_SW: readonly Pt[] = [
  [-10.2, -44], [-10.2, -114], [-51, -114], [-54, -121.2], [-82, -121.2], [-85, -114], [-114, -114], [-114, -10.2], [-44, -10.2]
];
export const WALK_CROSS_NORTH: readonly Pt[] = [[-11.5, -52], [11.5, -52], [11.5, -86], [-11.5, -86]];
export const WALK_CROSS_SOUTH: readonly Pt[] = [[-11.5, 58], [11.5, 58], [11.5, 92], [-11.5, 92]];
export const WALK_PLAZA_STROLL: readonly Pt[] = [
  [16.0, 10.5], [14.2, 16.2], [5.5, 17.5], [-6.5, 15.0],
  [-12.5, 4.5], [-7.5, -10.5], [7.5, -12.5], [15.5, -2.5]
];
export const WALK_CHAT_A: readonly Pt[] = [[7.2, -14.2], [11.8, -8.5], [14.8, 3.5], [12.5, 12.6], [4.0, 15.2], [-2.5, 8.0]];
export const WALK_CHAT_B: readonly Pt[] = [[-12.5, 9.2], [-15.2, 0.5], [-10.5, -11.5], [-1.0, -15.5], [5.5, -12.0], [-5.5, -1.5]];
export const WALK_STABLE_CHORES: readonly Pt[] = [[55.2, 20.8], [56.2, 24.8], [52.5, 26.8], [48.2, 25.4], [49.5, 20.2]];
export const WALK_RANCH_VISIT: readonly Pt[] = [[38.5, 25.6], [45.5, 25.6], [50.5, 22.8], [45.5, 20.0]];
export const WALK_SWEEPER_CITY: readonly Pt[] = [
  [8.5, 19.5], [16.5, 15.5], [22.0, 4.0], [18.5, -12.0],
  [2.0, -18.5], [-14.0, -10.0], [-18.5, 6.0], [-6.0, 18.0]
];
export const WALK_OASIS_WATCH: readonly Pt[] = [[-286, -124], [-292, -108], [-284, -94], [-292, -108]];
export const WALK_ZOO_KEEPER: readonly Pt[] = [
  [-41.5, 49.0], [-41.5, 63.0], [-41.5, 76.0], [-41.5, 100.0],
  [-44.0, 100.0], [-51.5, 100.0], [-59.0, 96.5], [-51.5, 103.5], [-44.0, 100.0]
];
export const WALK_ZOO_VISITOR_1: readonly Pt[] = [[-57.0, 61.5], [-41.0, 61.5], [-39.5, 49.0], [-41.0, 61.5], [-39.5, 76.0], [-41.0, 63.0]];
export const WALK_ZOO_VISITOR_2: readonly Pt[] = [[-72.0, 49.0], [-72.0, 63.0], [-72.0, 76.0], [-72.0, 88.0], [-72.0, 100.0], [-72.0, 76.0]];

export interface LookAheadResult {
  readonly tx: number;
  readonly tz: number;
  readonly cornerSeverity: number;
}

export function sampleLoopLookAhead(
  path: readonly Pt[],
  wpIdx: number,
  x: number,
  z: number,
  lookDist: number
): LookAheadResult {
  const n = path.length;
  if (n < 2) return { tx: x, tz: z, cornerSeverity: 0 };

  let idx = wpIdx % n;
  let cx = x;
  let cz = z;
  let rem = lookDist;

  for (let step = 0; step < n; step++) {
    const tgt = path[idx];
    const dx = tgt[0] - cx;
    const dz = tgt[1] - cz;
    const segLen = Math.hypot(dx, dz);
    if (segLen >= rem && segLen > 0.01) {
      const t = rem / segLen;
      const nxt = path[(idx + 1) % n];
      const ndx = nxt[0] - tgt[0];
      const ndz = nxt[1] - tgt[1];
      const nLen = Math.max(0.01, Math.hypot(ndx, ndz));
      const dot = (dx / segLen) * (ndx / nLen) + (dz / segLen) * (ndz / nLen);
      return { tx: cx + dx * t, tz: cz + dz * t, cornerSeverity: Math.max(0, Math.min(1, (1 - dot) * 0.65)) };
    }
    rem -= segLen;
    cx = tgt[0];
    cz = tgt[1];
    idx = (idx + 1) % n;
  }

  const fb = path[wpIdx % n];
  return { tx: fb[0], tz: fb[1], cornerSeverity: 0 };
}