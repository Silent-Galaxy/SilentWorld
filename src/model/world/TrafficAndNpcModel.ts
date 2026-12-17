import {
  createInitialTrafficCars,
  tickTrafficCars,
  type NpcCarSnapshot,
  type TrafficCarAgent
} from './npc/TrafficCarModel.ts';
import {
  createInitialWalkers,
  tickNpcWalkers,
  type NpcActivity,
  type NpcPersonSnapshot,
  type NpcWalkerAgent
} from './npc/NpcHumanModel.ts';

export type { NpcActivity, NpcCarSnapshot, NpcPersonSnapshot };

type MutableCarSnap = { -readonly [K in keyof NpcCarSnapshot]: NpcCarSnapshot[K] };
type MutableHumanSnap = { -readonly [K in keyof NpcPersonSnapshot]: NpcPersonSnapshot[K] };

export class TrafficAndNpcModel {
  private readonly cars: TrafficCarAgent[] = createInitialTrafficCars();
  private readonly walkers: NpcWalkerAgent[] = createInitialWalkers();
  private readonly carSnaps: MutableCarSnap[] = this.cars.map((c) => ({
    id: c.id, presetId: c.presetId, colorHex: c.colorHex, x: c.x, y: c.y, z: c.z,
    yaw: c.yaw, pitch: c.pitch, speedMs: c.speed, wheelRot: c.wheelRot,
    steerAngle: c.steerAngle, braking: c.braking, headlightsOn: false
  }));
  private readonly humanSnaps: MutableHumanSnap[] = this.walkers.map((w) => ({
    id: w.id, jacketHex: w.jacketHex, pantsHex: w.pantsHex, hairHex: w.hairHex, skinHex: w.skinHex,
    x: w.x, y: w.y, z: w.z, yaw: w.yaw, lookYaw: w.lookYaw, speed: w.speed,
    stridePhase: w.stridePhase, activity: w.activity, phaseClock: w.phaseClock
  }));

  public tick(
    dt: number,
    player: { readonly x: number; readonly y: number; readonly z: number },
    obstacles: readonly { readonly x: number; readonly z: number }[],
    headlightsOn: boolean
  ): { cars: readonly NpcCarSnapshot[]; humans: readonly NpcPersonSnapshot[] } {
    tickTrafficCars(this.cars, dt, player, obstacles, this.walkers);
    tickNpcWalkers(this.walkers, dt, player, this.cars, obstacles);

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const s = this.carSnaps[i];
      s.x = c.x; s.y = c.y; s.z = c.z;
      s.yaw = c.yaw; s.pitch = c.pitch;
      s.speedMs = c.speed; s.wheelRot = c.wheelRot;
      s.steerAngle = c.steerAngle; s.braking = c.braking;
      s.headlightsOn = headlightsOn;
    }

    for (let i = 0; i < this.walkers.length; i++) {
      const w = this.walkers[i];
      const s = this.humanSnaps[i];
      s.x = w.x; s.y = w.y; s.z = w.z;
      s.yaw = w.yaw; s.lookYaw = w.lookYaw;
      s.speed = w.speed; s.stridePhase = w.stridePhase;
      s.activity = w.activity; s.phaseClock = w.phaseClock;
    }

    return { cars: this.carSnaps, humans: this.humanSnaps };
  }
}