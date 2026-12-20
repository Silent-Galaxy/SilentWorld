import {
  createInitialTrafficCars,
  tickTrafficCars,
  type NpcCarSnapshot,
  type TrafficCarAgent
} from './npc/TrafficCarModel.ts';
import { NpcHorseReactionTracker, type HorseNpcTarget } from './npc/NpcHorseReaction.ts';
import {
  createInitialWalkers,
  tickNpcWalkers,
  type NpcActivity,
  type NpcPersonSnapshot,
  type NpcWalkerAgent
} from './npc/NpcHumanModel.ts';
import type { TimeOfDay } from './WorldConfig.ts';
import type { HorseWasteSpot } from './HorseWasteTracker.ts';

export type { NpcActivity, NpcCarSnapshot, NpcPersonSnapshot };

type MutableCarSnap = { -readonly [K in keyof NpcCarSnapshot]: NpcCarSnapshot[K] };
type MutableHumanSnap = { -readonly [K in keyof NpcPersonSnapshot]: NpcPersonSnapshot[K] };

export class TrafficAndNpcModel {
  private readonly cars: TrafficCarAgent[] = createInitialTrafficCars();
  private readonly walkers: NpcWalkerAgent[] = createInitialWalkers();
  private readonly horseReaction = new NpcHorseReactionTracker();
  private readonly carSnaps: MutableCarSnap[] = this.cars.map((c) => ({
    id: c.id, presetId: c.presetId, colorHex: c.colorHex, x: c.x, y: c.y, z: c.z,
    yaw: c.yaw, pitch: c.pitch, speedMs: c.speed, wheelRot: c.wheelRot,
    steerAngle: c.steerAngle, braking: c.braking, headlightsOn: false
  }));
  private readonly humanSnaps: MutableHumanSnap[] = this.walkers.map((w) => ({
    id: w.id, jacketHex: w.jacketHex, pantsHex: w.pantsHex, hairHex: w.hairHex, skinHex: w.skinHex,
    x: w.x, y: w.y, z: w.z, yaw: w.yaw, lookYaw: w.lookYaw, speed: w.speed,
    stridePhase: w.stridePhase, activity: w.activity, phaseClock: w.phaseClock
    , sheltered: false
  }));

  private readonly petLooks: ({ readonly x: number; readonly z: number; readonly eating?: boolean } | null)[] = [];

  public tick(
    dt: number,
    player: { readonly x: number; readonly y: number; readonly z: number; readonly speed?: number },
    obstacles: readonly { readonly x: number; readonly z: number }[],
    headlightsOn: boolean,
    horses: readonly HorseNpcTarget[] = [],
    timeOfDay: TimeOfDay = 'day',
    playerFeedingHorseId: string | null = null,
    wasteSpots: readonly HorseWasteSpot[] = [],
    ranchAnimals: readonly { readonly x: number; readonly z: number; readonly radius?: number }[] = [],
    crowdBudget = 1.0
  ): {
    cars: readonly NpcCarSnapshot[];
    humans: readonly NpcPersonSnapshot[];
    petLooks: readonly ({ readonly x: number; readonly z: number; readonly eating?: boolean } | null)[];
    npcCarrot: import('./WorldTypes.ts').WorldSnapshot['carrot'];
    broom: import('./WorldTypes.ts').BroomPropSnapshot;
  } {
    tickTrafficCars(this.cars, dt, player, obstacles, this.walkers);
    const { feed: npcFeed, broom } = tickNpcWalkers(
      this.walkers, dt, player, this.cars, obstacles, horses,
      this.horseReaction, timeOfDay, playerFeedingHorseId, wasteSpots, ranchAnimals, crowdBudget
    );
    this.petLooks.length = horses.length;
    for (let hi = 0; hi < horses.length; hi++) {
      this.petLooks[hi] = null;
      const h = horses[hi];
      if (h.sheltered || Math.abs(h.speedMs) > 0.45) continue;
      if (npcFeed && npcFeed.horseEatingIdx === hi) {
        this.petLooks[hi] = { x: npcFeed.handX, z: npcFeed.handZ, eating: npcFeed.carrot?.stage !== 'offering' };
        continue;
      }
      for (const w of this.walkers) {
        const assign = this.horseReaction.getAssignment(w.id);
        if ((assign && assign.horseIdx === hi && Math.hypot(w.x - h.x, w.z - h.z) < 8.0) ||
          ((w.activity === 'pet' || w.activity === 'feed') && Math.hypot(w.x - h.x, w.z - h.z) < 2.4)) {
          this.petLooks[hi] = { x: w.x, z: w.z };
          break;
        }
      }
    }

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
      s.sheltered = w.shelterState === 'sheltered';
    }

    return { cars: this.carSnaps, humans: this.humanSnaps, petLooks: this.petLooks, npcCarrot: npcFeed?.carrot ?? null, broom };
  }
}