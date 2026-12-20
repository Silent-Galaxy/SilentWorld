import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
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
  { label: 'Plaza & Horses', x: 8, z: 18, camX: 11, camY: 3.2, camZ: 18, camYaw: -0.8, camPitch: -0.15, timeHours: 11.5, timeOfDay: 'day' },
  { label: 'Ranch & Herd', x: 52, z: 24, camX: 44, camY: 3.6, camZ: 24, camYaw: -1.5, camPitch: -0.18, timeHours: 11.5, timeOfDay: 'day' },
  { label: 'Zoo · Sunset', x: -57, z: 58, camX: -52, camY: 5.2, camZ: 66, camYaw: 0.45, camPitch: -0.15, timeHours: 18.25, timeOfDay: 'sunset' },
  { label: 'Zoo · Night', x: -60, z: 62, camX: -45, camY: 4.8, camZ: 63, camYaw: 1.2, camPitch: -0.18, timeHours: 23.0, timeOfDay: 'night' },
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
  const views = isMobileDevice() ? [WARMUP_VIEWS[0], WARMUP_VIEWS[2], WARMUP_VIEWS[4]] : WARMUP_VIEWS;
  for (let i = 0; i < views.length; i++) {
    const v = views[i];
    onStep?.(87 + Math.round((i / Math.max(1, views.length)) * 11), v.label);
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