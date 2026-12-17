import { sampleTerrainHeight } from '../TerrainSampler.ts';
import {
  JOG_AVENUE, JOG_PLAZA_RING, WALK_CROSS_NORTH, WALK_CROSS_SOUTH,
  WALK_OASIS_WATCH, WALK_PLAZA_LOOP, WALK_SIDEWALK_NE, WALK_SIDEWALK_SW, WALK_STABLE_CHORES, type Pt
} from './NpcRoutes.ts';

export type NpcActivity = 'walk' | 'jog' | 'idle' | 'chat' | 'wave' | 'tend' | 'watch' | 'wait' | 'dodge';

export interface NpcPersonSnapshot {
  readonly id: string;
  readonly jacketHex: number;
  readonly pantsHex: number;
  readonly hairHex: number;
  readonly skinHex: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly lookYaw: number;
  readonly speed: number;
  readonly stridePhase: number;
  readonly activity: NpcActivity;
  readonly phaseClock: number;
}

export interface NpcWalkerAgent {
  readonly id: string;
  readonly jacketHex: number;
  readonly pantsHex: number;
  readonly hairHex: number;
  readonly skinHex: number;
  readonly baseActivity: NpcActivity;
  readonly path: readonly Pt[];
  readonly baseSpeed: number;
  readonly lookAt?: Pt;
  wpIdx: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  lookYaw: number;
  speed: number;
  stridePhase: number;
  pauseTimer: number;
  waveTimer: number;
  waveCooldown: number;
  activity: NpcActivity;
  phaseClock: number;
}

function initWalker(
  id: string, baseActivity: NpcActivity, path: readonly Pt[], baseSpeed: number,
  jacketHex: number, pantsHex: number, hairHex: number, skinHex: number, startIdx = 0, lookAt?: Pt
): NpcWalkerAgent {
  const idx = startIdx % path.length;
  const p0 = path[idx];
  const yaw = lookAt ? Math.atan2(-(lookAt[0] - p0[0]), -(lookAt[1] - p0[1])) : 0;
  return {
    id, jacketHex, pantsHex, hairHex, skinHex, baseActivity, path, baseSpeed, lookAt,
    wpIdx: path.length > 1 ? (idx + 1) % path.length : 0,
    x: p0[0], y: sampleTerrainHeight(p0[0], p0[1]), z: p0[1],
    yaw, lookYaw: yaw, speed: 0, stridePhase: 0, pauseTimer: 0,
    waveTimer: 0, waveCooldown: 0, activity: baseActivity, phaseClock: (p0[0] + p0[1]) * 0.17
  };
}

export function createInitialWalkers(): NpcWalkerAgent[] {
  return [
    initWalker('npc_jog_1', 'jog', JOG_PLAZA_RING, 3.35, 0x0284c7, 0x1e293b, 0x1f1712, 0xd49a79, 0),
    initWalker('npc_jog_2', 'jog', JOG_AVENUE, 3.15, 0xd97706, 0x262b33, 0x3a2417, 0xc78b6b, 1),
    initWalker('npc_plaza_walk', 'walk', WALK_PLAZA_LOOP, 1.55, 0x2563eb, 0x1f2937, 0x211914, 0xd9a282, 4),
    initWalker('npc_walk_1', 'walk', WALK_SIDEWALK_NE, 1.55, 0x3b6e52, 0x2c333f, 0x241c15, 0xdeb092, 0),
    initWalker('npc_walk_2', 'walk', WALK_SIDEWALK_SW, 1.5, 0x7c3aed, 0x292f38, 0x181310, 0xd09574, 2),
    initWalker('npc_cross_n', 'walk', WALK_CROSS_NORTH, 1.62, 0xe11d48, 0x1e293b, 0x2b1d14, 0xd69a79, 0),
    initWalker('npc_cross_s', 'walk', WALK_CROSS_SOUTH, 1.6, 0x0d9488, 0x334155, 0x1c1410, 0xdcb090, 2),
    initWalker('npc_stable_hand', 'tend', WALK_STABLE_CHORES, 1.42, 0x854d0e, 0x334155, 0x2b1e16, 0xcf9473, 0),
    initWalker('npc_chat_a', 'chat', [[7.2, -14.2]], 0, 0xbe123c, 0x1f2937, 0x1b1410, 0xdba788, 0, [8.6, -13.6]),
    initWalker('npc_chat_b', 'chat', [[8.6, -13.6]], 0, 0x0f766e, 0x334155, 0x4b3322, 0xca8e6e, 0, [7.2, -14.2]),
    initWalker('npc_chat_c', 'chat', [[-12.5, 9.2]], 0, 0x4338ca, 0x1f2937, 0x1d1612, 0xd59c7b, 0, [-13.8, 10.1]),
    initWalker('npc_chat_d', 'chat', [[-13.8, 10.1]], 0, 0xb45309, 0x292f38, 0x3b281c, 0xdeb092, 0, [-12.5, 9.2]),
    initWalker('npc_lake_watch', 'watch', WALK_OASIS_WATCH, 1.35, 0x4d7c0f, 0x2f353d, 0x241a14, 0xd69b7a, 0, [-340, -110]),
    initWalker('npc_zoo_keeper', 'tend', [[-41.5, 63.0], [-41.5, 100.0], [-44.0, 100.0], [-51.5, 100.0], [-59.0, 96.5], [-51.5, 103.5], [-44.0, 100.0]], 1.48, 0x15803d, 0x334155, 0x241b15, 0xd9a282, 0, [-57.0, 100.0]),
    initWalker('npc_zoo_visitor_1', 'watch', [[-57.0, 61.5], [-41.0, 61.5], [-39.5, 49.0], [-41.0, 61.5], [-39.5, 76.0], [-41.0, 63.0]], 1.42, 0x0284c7, 0x1f2937, 0x2b1d14, 0xdeb092, 0, [-27.0, 49.0]),
    initWalker('npc_zoo_visitor_2', 'watch', [[-72.0, 49.0], [-72.0, 76.0], [-72.0, 100.0]], 1.4, 0xd97706, 0x292f38, 0x1c1410, 0xd09574, 0, [-80.5, 76.0])
  ];
}
