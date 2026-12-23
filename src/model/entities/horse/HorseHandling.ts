import type { WaterKind } from '../../world/WaterZones.ts';
export type HorseGait = 'idle' | 'walk' | 'trot' | 'gallop' | 'reverse';
export type HorseCarrotStage = 'none' | 'seeking' | 'biting' | 'chewing';

export interface HorseInput {
  readonly forward: number;
  readonly steer: number;
  readonly sprint: boolean;
  readonly jump: boolean;
}

export interface HorseSnapshot {
  readonly id: string;
  readonly variant: string;
  readonly seed: number;
  readonly nameFa: string;
  readonly nameEn: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitchTilt: number;
  readonly bankTilt: number;
  readonly speedMs: number;
  readonly kmh: number;
  readonly gait: HorseGait;
  readonly gaitPhase: number;
  readonly grounded: boolean;
  readonly stamina: number;
  readonly occupied: boolean;
  readonly rearTimer: number;
  readonly rearCounter: number;
  readonly eating: boolean;
  readonly postEatSnort: boolean;
  readonly carrotStage: HorseCarrotStage;
  readonly carrotBiteProgress: number;
  readonly urinating: boolean;
  readonly grazing: boolean;
  readonly poopCounter: number;
  readonly pooping: boolean;
  readonly petLookX: number | null;
  readonly petLookZ: number | null;
  readonly sheltered?: boolean;
  readonly waterDepth?: number;
  readonly waterKind?: WaterKind;
}

export interface HorseHandlingConfig {
  readonly walkSpeedMs: number;
  readonly trotSpeedMs: number;
  readonly gallopSpeedMs: number;
  readonly reverseSpeedMs: number;
  readonly accelMs2: number;
  readonly brakeDecelMs2: number;
  readonly coastDecelMs2: number;
  readonly turnRateIdle: number;
  readonly turnRateGallop: number;
  readonly jumpSpeedMs: number;
  readonly maxBankRad: number;
  readonly staminaDrainPerSec: number;
  readonly staminaRegenIdle: number;
  readonly staminaRegenMoving: number;
}

export const DEFAULT_HORSE_HANDLING: HorseHandlingConfig = {
  walkSpeedMs: 4.0,
  trotSpeedMs: 8.8,
  gallopSpeedMs: 17.2,
  reverseSpeedMs: 2.6,
  accelMs2: 14.5,
  brakeDecelMs2: 24.0,
  coastDecelMs2: 10.5,
  turnRateIdle: 1.78,
  turnRateGallop: 1.28,
  jumpSpeedMs: 5.5,
  maxBankRad: 0.16,
  staminaDrainPerSec: 7.5,
  staminaRegenIdle: 24.0,
  staminaRegenMoving: 12.0
};

export function computeHorseTurnRate(absSpeed: number, cfg: HorseHandlingConfig): number {
  const ratio = Math.min(1, absSpeed / Math.max(1, cfg.gallopSpeedMs));
  return cfg.turnRateIdle - (cfg.turnRateIdle - cfg.turnRateGallop) * Math.pow(ratio, 0.75);
}

export function classifyHorseGait(speedMs: number): HorseGait {
  if (speedMs < -0.35) return 'reverse';
  const abs = Math.abs(speedMs);
  if (abs < 0.35) return 'idle';
  if (abs < 4.8) return 'walk';
  if (abs < 10.5) return 'trot';
  return 'gallop';
}

export interface HorseMotionState {
  forwardSpeed: number;
  yaw: number;
  bankTilt: number;
  stamina: number;
  exhausted: boolean;
}

export function stepHorseMotion(
  s: HorseMotionState,
  input: HorseInput,
  cfg: HorseHandlingConfig,
  grounded: boolean,
  dt: number
): void {
  if (s.stamina <= 2) s.exhausted = true;
  else if (s.stamina >= 22) s.exhausted = false;

  const wantsGallop = input.sprint && input.forward > 0.1 && !s.exhausted;
  if (wantsGallop && s.forwardSpeed > cfg.trotSpeedMs * 0.8) {
    s.stamina = Math.max(0, s.stamina - cfg.staminaDrainPerSec * dt);
  } else {
    const regen = Math.abs(s.forwardSpeed) < 0.5 ? cfg.staminaRegenIdle : cfg.staminaRegenMoving;
    s.stamina = Math.min(100, s.stamina + regen * dt);
  }

  let targetSpeed = 0;
  if (input.forward > 0.1) targetSpeed = wantsGallop ? cfg.gallopSpeedMs : cfg.trotSpeedMs;
  else if (input.forward < -0.1) targetSpeed = -cfg.reverseSpeedMs;

  const braking = input.forward < -0.1 && s.forwardSpeed > 0.5;
  const rate = braking ? cfg.brakeDecelMs2 : Math.abs(input.forward) > 0.1 ? cfg.accelMs2 : cfg.coastDecelMs2;
  const delta = targetSpeed - s.forwardSpeed;
  const maxStep = rate * dt;
  s.forwardSpeed += Math.abs(delta) <= maxStep ? delta : Math.sign(delta) * maxStep;

  const turnScale = grounded ? 1.0 : 0.45;
  s.yaw -= input.steer * computeHorseTurnRate(Math.abs(s.forwardSpeed), cfg) * turnScale * dt;
  const speedBank = Math.max(0, Math.min(1, (Math.abs(s.forwardSpeed) - 1.5) / Math.max(1, cfg.trotSpeedMs * 0.85)));
  const targetBank = input.steer * speedBank * cfg.maxBankRad;
  s.bankTilt += (targetBank - s.bankTilt) * Math.min(1, dt * 10.0);
}