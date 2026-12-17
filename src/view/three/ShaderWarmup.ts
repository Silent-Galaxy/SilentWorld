import type { TimeOfDay } from '../../model/world/WorldConfig.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';

interface WarmupView {
  readonly label: string;
  readonly x: number;
  readonly z: number;
  readonly camX: number;
  readonly camY: number;
  readonly camZ: number;
  readonly camYaw: number;
  readonly camPitch: number;
  readonly timeHours: number;
  readonly timeOfDay: TimeOfDay;
}

const WARMUP_VIEWS: readonly WarmupView[] = [
  { label: 'Plaza · Day', x: 0, z: 22, camX: 0, camY: 3.8, camZ: 29, camYaw: 0.25, camPitch: -0.15, timeHours: 11.5, timeOfDay: 'day' },
  { label: 'Zoo · Sunset', x: -41, z: 63, camX: -41, camY: 4.5, camZ: 63, camYaw: 0.55, camPitch: -0.2, timeHours: 18.25, timeOfDay: 'sunset' },
  { label: 'Zoo · Night', x: -41, z: 63, camX: -41, camY: 4.5, camZ: 63, camYaw: -0.7, camPitch: -0.2, timeHours: 23.0, timeOfDay: 'night' },
  { label: 'Airbase · Night', x: 168, z: -162, camX: 168, camY: 8.5, camZ: -162, camYaw: -0.65, camPitch: -0.22, timeHours: 23.0, timeOfDay: 'night' },
  { label: 'Orbit · Horizon', x: 0, z: 22, camX: -32, camY: 145, camZ: 22, camYaw: 0.4, camPitch: -0.58, timeHours: 11.5, timeOfDay: 'day' }
];

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export async function runShaderWarmupSweep(
  baseSnap: WorldSnapshot,
  renderSnap: (s: WorldSnapshot) => void,
  setPaletteTime: (t: TimeOfDay) => void,
  compileScene: () => void,
  onStep?: (pct: number, detail: string) => void
): Promise<void> {
  for (let i = 0; i < WARMUP_VIEWS.length; i++) {
    const v = WARMUP_VIEWS[i];
    onStep?.(88 + i * 2, v.label);
    setPaletteTime(v.timeOfDay);
    renderSnap({
      ...baseSnap,
      x: v.x, y: 0, z: v.z,
      camX: v.camX, camY: v.camY, camZ: v.camZ,
      camYaw: v.camYaw, camPitch: v.camPitch,
      timeHours: v.timeHours, timeOfDay: v.timeOfDay
    });
    compileScene();
    await nextFrame();
  }
  setPaletteTime(baseSnap.timeOfDay);
  renderSnap(baseSnap);
}