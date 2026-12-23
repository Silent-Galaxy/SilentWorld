import { sampleTerrainHeight } from '../TerrainSampler.ts';
import {
  JOG_AVENUE, JOG_PLAZA_RING, WALK_CHAT_A, WALK_CHAT_B, WALK_CROSS_NORTH, WALK_CROSS_SOUTH,
  WALK_OASIS_WATCH, WALK_PLAZA_LOOP, WALK_PLAZA_STROLL, WALK_RANCH_VISIT,
  WALK_SIDEWALK_NE, WALK_SIDEWALK_SW, WALK_STABLE_CHORES, WALK_SWEEPER_CITY, WALK_ZOO_KEEPER,
  WALK_ZOO_VISITOR_1, WALK_ZOO_VISITOR_2, type Pt
} from './NpcRoutes.ts';

export type NpcActivity = 'walk' | 'jog' | 'idle' | 'chat' | 'wave' | 'tend' | 'watch' | 'wait' | 'dodge' | 'pet' | 'feed' | 'sweep';
export type NpcRole = 'stroller' | 'jogger' | 'keeper' | 'social' | 'watcher' | 'sweeper';

export interface HorseNpcTarget {
  readonly id?: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly speedMs: number;
  readonly occupied?: boolean;
  readonly eating?: boolean;
  readonly urinating?: boolean;
  readonly carrotStage?: string;
  readonly sheltered?: boolean;
}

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
  readonly sheltered?: boolean;
  readonly skinKey?: string;
}

export interface NpcWalkerAgent {
  readonly id: string;
  readonly role: NpcRole;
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
  stateTimer: number;
  socialCooldown: number;
  partnerId: string | null;
  dodgeTimer: number;
  dodgeX: number;
  dodgeZ: number;
  lodAccum: number;
  lastHeightX: number;
  lastHeightZ: number;
  activity: NpcActivity;
  phaseClock: number;
  hasBroom: boolean;
  sweepState: 'patrol' | 'fetch_broom' | 'to_waste' | 'sweeping' | 'return_broom';
  shelterState: 'out' | 'retreating' | 'sheltered';
  shelterCooldown: number;
}

function initWalker(
  id: string, role: NpcRole, baseActivity: NpcActivity, path: readonly Pt[], baseSpeed: number,
  jacketHex: number, pantsHex: number, hairHex: number, skinHex: number, startIdx = 0, lookAt?: Pt
): NpcWalkerAgent {
  const idx = startIdx % path.length;
  const p0 = path[idx];
  const pNext = path.length > 1 ? path[(idx + 1) % path.length] : p0;
  const yaw = lookAt
    ? Math.atan2(-(lookAt[0] - p0[0]), -(lookAt[1] - p0[1]))
    : Math.atan2(-(pNext[0] - p0[0]), -(pNext[1] - p0[1]));
  const y0 = sampleTerrainHeight(p0[0], p0[1]);
  return {
    id, role, jacketHex, pantsHex, hairHex, skinHex, baseActivity, path, baseSpeed, lookAt,
    wpIdx: path.length > 1 ? (idx + 1) % path.length : 0,
    x: p0[0], y: y0, z: p0[1], yaw, lookYaw: yaw, speed: 0, stridePhase: 0,
    pauseTimer: 0, waveTimer: 0, waveCooldown: 0,
    stateTimer: 16 + ((idx * 7) % 15), socialCooldown: 4 + (idx % 6) * 2,
    partnerId: null, dodgeTimer: 0, dodgeX: 0, dodgeZ: 0, lodAccum: 0,
    lastHeightX: p0[0], lastHeightZ: p0[1],
    activity: baseActivity, phaseClock: (p0[0] + p0[1]) * 0.17,
    hasBroom: false, sweepState: 'patrol'
    , shelterState: 'out', shelterCooldown: 0
  };
}

export function createInitialWalkers(): NpcWalkerAgent[] {
  return [
    initWalker('npc_jog_1', 'jogger', 'jog', JOG_PLAZA_RING, 3.35, 0x0284c7, 0x1e293b, 0x1f1712, 0xd49a79, 0),
    initWalker('npc_jog_2', 'jogger', 'jog', JOG_AVENUE, 3.15, 0xd97706, 0x262b33, 0x3a2417, 0xc78b6b, 1),
    initWalker('npc_plaza_walk', 'stroller', 'walk', WALK_PLAZA_LOOP, 1.58, 0x2563eb, 0x1f2937, 0x211914, 0xd9a282, 10),
    initWalker('npc_plaza_stroll', 'stroller', 'walk', WALK_PLAZA_STROLL, 1.5, 0xea580c, 0x1e293b, 0x2d1f16, 0xdcb090, 2),
    initWalker('npc_sweeper', 'sweeper', 'walk', WALK_SWEEPER_CITY, 1.45, 0xf59e0b, 0x1e293b, 0x1f1712, 0xd49a79, 0),
    initWalker('npc_walk_1', 'stroller', 'walk', WALK_SIDEWALK_NE, 1.55, 0x3b6e52, 0x2c333f, 0x241c15, 0xdeb092, 0),
    initWalker('npc_walk_2', 'stroller', 'walk', WALK_SIDEWALK_SW, 1.5, 0x7c3aed, 0x292f38, 0x181310, 0xd09574, 2),
    initWalker('npc_cross_n', 'stroller', 'walk', WALK_CROSS_NORTH, 1.62, 0xe11d48, 0x1e293b, 0x2b1d14, 0xd69a79, 0),
    initWalker('npc_cross_s', 'stroller', 'walk', WALK_CROSS_SOUTH, 1.6, 0x0d9488, 0x334155, 0x1c1410, 0xdcb090, 2),
    initWalker('npc_stable_hand', 'keeper', 'tend', WALK_STABLE_CHORES, 1.48, 0x854d0e, 0x334155, 0x2b1e16, 0xcf9473, 0),
    initWalker('npc_ranch_visitor', 'stroller', 'walk', WALK_RANCH_VISIT, 1.45, 0x0891b2, 0x1f2937, 0x231914, 0xd9a282, 1),
    initWalker('npc_chat_a', 'social', 'walk', WALK_CHAT_A, 1.38, 0xbe123c, 0x1f2937, 0x1b1410, 0xdba788, 0),
    initWalker('npc_chat_b', 'social', 'walk', WALK_CHAT_A, 1.38, 0x0f766e, 0x334155, 0x4b3322, 0xca8e6e, 2),
    initWalker('npc_chat_c', 'social', 'walk', WALK_CHAT_B, 1.36, 0x4338ca, 0x1f2937, 0x1d1612, 0xd59c7b, 0),
    initWalker('npc_chat_d', 'social', 'walk', WALK_CHAT_B, 1.36, 0xb45309, 0x292f38, 0x3b281c, 0xdeb092, 3),
    initWalker('npc_lake_watch', 'watcher', 'watch', WALK_OASIS_WATCH, 1.35, 0x4d7c0f, 0x2f353d, 0x241a14, 0xd69b7a, 0, [-340, -110]),
    initWalker('npc_zoo_keeper', 'keeper', 'tend', WALK_ZOO_KEEPER, 1.5, 0x15803d, 0x334155, 0x241b15, 0xd9a282, 0, [-57.0, 100.0]),
    initWalker('npc_zoo_visitor_1', 'watcher', 'watch', WALK_ZOO_VISITOR_1, 1.42, 0x0284c7, 0x1f2937, 0x2b1d14, 0xdeb092, 0, [-27.0, 49.0]),
    initWalker('npc_zoo_visitor_2', 'watcher', 'watch', WALK_ZOO_VISITOR_2, 1.4, 0xd97706, 0x292f38, 0x1c1410, 0xd09574, 0, [-80.5, 76.0])
  ];
}
