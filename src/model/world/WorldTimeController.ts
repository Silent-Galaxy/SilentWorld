import type { TimeOfDay } from './WorldConfig.ts';

const PRESET_HOURS: readonly { readonly kind: TimeOfDay; readonly hour: number }[] = [
  { kind: 'day', hour: 11.5 },
  { kind: 'sunset', hour: 18.25 },
  { kind: 'night', hour: 23.0 }
];

export class WorldTimeController {
  public timeHours = 11.5;
  public autoCycleRate = 0.032; // ~12.5 real minutes per 24h game day
  private targetHours: number | null = null;
  private lastBucket: TimeOfDay = 'day';

  public get bucket(): TimeOfDay {
    return this.lastBucket;
  }

  public cyclePreset(): { readonly bucket: TimeOfDay; readonly changed: boolean } {
    const curIdx = PRESET_HOURS.findIndex((p) => p.kind === this.lastBucket);
    const next = PRESET_HOURS[(curIdx + 1) % PRESET_HOURS.length];
    this.targetHours = next.hour;
    const prev = this.lastBucket;
    this.lastBucket = next.kind;
    return { bucket: next.kind, changed: prev !== next.kind };
  }

  public setTimeHours(hours: number): boolean {
    this.targetHours = null;
    this.timeHours = ((hours % 24) + 24) % 24;
    return this.syncBucket();
  }

  public setTimeSpeedMultiplier(mult: number): void {
    this.autoCycleRate = 0.032 * Math.max(0, Math.min(4, mult));
  }

  public tick(dt: number): boolean {
    if (this.targetHours !== null) {
      let diff = ((this.targetHours - this.timeHours + 24) % 24);
      if (diff > 18) diff -= 24;
      const step = 4.6 * dt;
      if (Math.abs(diff) <= step) {
        this.timeHours = this.targetHours;
        this.targetHours = null;
      } else {
        this.timeHours = (this.timeHours + Math.sign(diff) * step + 24) % 24;
      }
    } else if (this.autoCycleRate > 0) {
      this.timeHours = (this.timeHours + this.autoCycleRate * dt) % 24;
    }
    return this.syncBucket();
  }

  private syncBucket(): boolean {
    const next = classifyTimeOfDay(this.timeHours);
    if (next === this.lastBucket) return false;
    this.lastBucket = next;
    return true;
  }
}

export function classifyTimeOfDay(hours: number): TimeOfDay {
  const h = ((hours % 24) + 24) % 24;
  if (h >= 19.6 || h < 5.25) return 'night';
  if (h < 7.3 || h >= 16.85) return 'sunset';
  return 'day';
}

export function formatWorldClock(hours: number): string {
  const hNorm = ((hours % 24) + 24) % 24;
  const hh = Math.floor(hNorm);
  const mm = Math.floor((hNorm - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
