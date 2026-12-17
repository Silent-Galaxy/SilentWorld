import type { VehicleHandlingConfig } from './VehicleHandling.ts';

export type CarPresetId = 'pride131' | 'peugeot405' | 'paykan' | 'nissanAbi';

export interface CarSpec {
  readonly presetId: CarPresetId;
  readonly nameFa: string;
  readonly nameEn: string;
  readonly bodyColor: number;
  readonly accentColor: number;
  readonly width: number;
  readonly height: number;
  readonly length: number;
  readonly maxSpeedMs: number;
  readonly accelMs2: number;
  readonly style: 'compact' | 'sedan' | 'classic' | 'pickup';
}

export interface VehicleInput {
  readonly throttle: number;
  readonly steer: number;
  readonly handbrake: boolean;
}

export interface VehicleRuntime {
  readonly spec: CarSpec;
  readonly mass: number;
  handling: VehicleHandlingConfig;
  throttlePct: number;
  smoothThrottle: number;
  brakePct: number;
  steerDeg: number;
  speedMs: number;
  forwardSpeedMs: number;
  lateralSpeedMs: number;
  groundedWheels: number;
  engineForce: number;
  frontBrakeForce: number;
  rearBrakeForce: number;
  brakeForceNorm: number;
  reverseHoldTimer: number;
  steerAngle: number;
  gear: string;
  rpm: number;
  headlightsOn: boolean;
  braking: boolean;
  reversing: boolean;
  tireHealth: number;
  gripFactor: number;
  surfaceGrip: number;
  input: VehicleInput;
}

export interface IVehicleSubsystem {
  readonly id: string;
  tick(ctx: VehicleRuntime, dt: number): void;
}

export interface WheelTelemetry {
  readonly suspensionLength: number;
  readonly steering: number;
  readonly rotation: number;
  readonly inContact: boolean;
}

export interface VehicleSnapshot {
  readonly id: string;
  readonly presetId: CarPresetId;
  readonly nameFa: string;
  readonly nameEn: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly qx: number;
  readonly qy: number;
  readonly qz: number;
  readonly qw: number;
  readonly yaw: number;
  readonly speedMs: number;
  readonly kmh: number;
  readonly gear: string;
  readonly rpm: number;
  readonly throttlePct: number;
  readonly brakePct: number;
  readonly steerDeg: number;
  readonly handbrake: boolean;
  readonly handling: VehicleHandlingConfig;
  readonly headlightsOn: boolean;
  readonly braking: boolean;
  readonly reversing: boolean;
  readonly tireHealth: number;
  readonly wheels: readonly WheelTelemetry[];
}