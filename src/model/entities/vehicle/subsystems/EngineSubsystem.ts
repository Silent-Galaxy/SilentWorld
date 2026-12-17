import type { IVehicleSubsystem, VehicleRuntime } from '../VehicleTypes.ts';

export class EngineSubsystem implements IVehicleSubsystem {
  public readonly id = 'engine';

  public tick(ctx: VehicleRuntime, dt: number): void {
    const { throttle, handbrake } = ctx.input;
    const h = ctx.handling;
    const speed = ctx.forwardSpeedMs;
    const absSpeed = Math.abs(speed);
    const maxFwd = Math.max(8, (h.maxSpeedKmh / 3.6) * (0.82 + 0.18 * ctx.gripFactor));
    const maxRev = 13;

    const rampRate = Math.abs(throttle) > 0.05 ? 6.0 : 9.0;
    ctx.smoothThrottle += (throttle - ctx.smoothThrottle) * Math.min(1, dt * rampRate);
    const activeThrottle = ctx.smoothThrottle;
    const peakForce = ctx.mass * (ctx.spec.accelMs2 * 0.145) * h.enginePower;

    const brakingFwd = throttle < -0.05 && speed > 1.0;
    const brakingRev = throttle > 0.05 && speed < -1.0;
    ctx.braking = handbrake || brakingFwd || brakingRev;
    ctx.reversing = speed < -0.6 && throttle < -0.05;
    ctx.throttlePct = throttle > 0.05 ? Math.round(throttle * 100) : 0;
    ctx.brakePct = handbrake ? 100 : (brakingFwd || brakingRev) ? Math.round(Math.abs(throttle) * 100) : 0;
    ctx.frontBrakeForce = 0;
    ctx.rearBrakeForce = 0;

    if (handbrake) {
      ctx.engineForce = 0;
      ctx.brakeForceNorm = 0.68;
      ctx.reverseHoldTimer = 0.2;
    } else if (throttle > 0.05) {
      if (speed < -0.65) {
        ctx.engineForce = 0;
        ctx.brakeForceNorm = throttle;
        ctx.reverseHoldTimer = 0.22;
      } else if (ctx.reverseHoldTimer > 0 && speed < 0.2) {
        ctx.reverseHoldTimer = Math.max(0, ctx.reverseHoldTimer - dt);
        ctx.engineForce = 0;
        ctx.brakeForceNorm = 0.35;
      } else {
        ctx.reverseHoldTimer = 0;
        ctx.brakeForceNorm = 0;
        const ratio = Math.min(1, Math.max(0, speed) / maxFwd);
        const torqueScale = Math.max(0.06, 1 - Math.pow(ratio, 2.1));
        ctx.engineForce = Math.max(0, activeThrottle) * peakForce * torqueScale;
      }
    } else if (throttle < -0.05) {
      if (speed > 0.65) {
        ctx.engineForce = 0;
        ctx.brakeForceNorm = -throttle;
        ctx.reverseHoldTimer = 0.24;
      } else if (ctx.reverseHoldTimer > 0 && speed > -0.2) {
        ctx.reverseHoldTimer = Math.max(0, ctx.reverseHoldTimer - dt);
        ctx.engineForce = 0;
        ctx.brakeForceNorm = 0.45;
      } else {
        ctx.reverseHoldTimer = 0;
        ctx.brakeForceNorm = 0;
        ctx.throttlePct = Math.round(-throttle * 100);
        const revRatio = Math.min(1, Math.max(0, -speed) / maxRev);
        const revScale = Math.max(0.1, 1 - revRatio * revRatio);
        ctx.engineForce = Math.min(0, activeThrottle) * peakForce * 0.52 * revScale;
      }
    } else {
      ctx.reverseHoldTimer = Math.max(0, ctx.reverseHoldTimer - dt * 2.5);
      ctx.engineForce = 0;
      ctx.brakeForceNorm = absSpeed < 0.25 ? 0.3 : 0.038;
      if (absSpeed < 0.25) {
        const park = ctx.mass * 0.008;
        ctx.frontBrakeForce = park;
        ctx.rearBrakeForce = park;
      }
    }

    if (speed < -0.75) ctx.gear = 'R';
    else if (absSpeed < 0.5) ctx.gear = 'N';
    else ctx.gear = String(Math.min(5, Math.floor((absSpeed / maxFwd) * 4.99) + 1));

    const gearSpan = Math.max(4, maxFwd / 5);
    const rpmRatio = (absSpeed % gearSpan) / gearSpan;
    ctx.rpm = absSpeed < 0.5
      ? (ctx.throttlePct > 0 ? 1850 : 850)
      : Math.min(7000, Math.round(1600 + rpmRatio * 5100));
  }
}