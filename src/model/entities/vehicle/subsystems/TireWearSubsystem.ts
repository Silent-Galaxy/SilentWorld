import type { IVehicleSubsystem, VehicleRuntime } from '../VehicleTypes.ts';

export class TireWearSubsystem implements IVehicleSubsystem {
  public readonly id = 'tireWear';

  public tick(ctx: VehicleRuntime, dt: number): void {
    const absSpeed = Math.abs(ctx.speedMs);
    const turnLoad = Math.abs(ctx.steerAngle) * absSpeed;
    const driftBonus = ctx.input.handbrake && absSpeed > 8 ? 1.8 : 0;
    const wear = (turnLoad * 0.012 + driftBonus * 0.35) * dt;
    ctx.tireHealth = Math.max(15, ctx.tireHealth - wear);
    ctx.gripFactor = 0.55 + (ctx.tireHealth / 100) * 0.45;
  }
}