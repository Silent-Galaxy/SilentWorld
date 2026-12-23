import type RAPIER from '@dimforge/rapier3d-compat';
import { clamp } from '../../../core/MathUtils.ts';
import { sampleWaterAt, type WaterKind } from '../../world/WaterZones.ts';

export interface HorseWaterResult {
  readonly depth: number;
  readonly kind: WaterKind;
  readonly swimming: boolean;
  readonly dragMul: number;
  readonly vy: number;
  readonly grounded: boolean;
}

export function stepHorseWater(
  body: RAPIER.RigidBody,
  pos: { readonly x: number; readonly y: number; readonly z: number },
  vel: { readonly x: number; readonly y: number; readonly z: number },
  groundY: number,
  grounded: boolean,
  vy: number,
  dt: number
): HorseWaterResult {
  const water = sampleWaterAt(pos.x, pos.z, groundY);
  const depth = water.kind !== 'none' ? Math.max(0, water.surfaceY - pos.y) : 0;
  if (water.kind === 'none' || depth <= 0.05) {
    return { depth: 0, kind: 'none', swimming: false, dragMul: 1.0, vy, grounded };
  }
  const dragMul = 1 - clamp((depth - 0.12) * 0.34, 0, 0.44);
  if (depth > 1.18) {
    const floatY = water.surfaceY - 1.12;
    const buoyAccel = (floatY - pos.y) * 14.0 - vel.y * 4.5;
    const swimVy = clamp(vy + buoyAccel * dt, -3.5, 3.8);
    if (pos.y < floatY + 0.18) body.wakeUp();
    return { depth, kind: water.kind, swimming: true, dragMul: 0.56, vy: swimVy, grounded: false };
  }
  return { depth, kind: water.kind, swimming: false, dragMul, vy, grounded };
}