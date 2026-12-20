import type { WaterKind } from '../world/WaterZones.ts';

export type ExplorerPosture = 'stand' | 'crouch' | 'slide' | 'slopeSlide' | 'air' | 'fly' | 'swim';

export interface ExplorerInput {
  moveForward: number;
  moveRight: number;
  moveUp: number;
  yaw: number;
  pitch: number;
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
}

export interface ExplorerState {
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  pitch: number;
  facingYaw: number;
  grounded: boolean;
  flying: boolean;
  speed: number;
  stridePhase: number;
  landImpact: number;
  slopePitch: number;
  bankRoll: number;
  posture: ExplorerPosture;
  crouchBlend: number;
  slideBlend: number;
  airJumpsUsed: number;
  doubleJumpPulse: number;
  afkTime: number;
  waterDepth: number;
  waterKind: WaterKind;
  waterSurfaceY: number;
}
