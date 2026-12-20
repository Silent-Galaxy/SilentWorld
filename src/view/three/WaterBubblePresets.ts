import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { ALPINE_MARSH, sampleAlpineMarshLobeRadius } from '../../model/world/AlpineBaseField.ts';
import {
  ZOO_AQUARIUM_TANK,
  ZOO_FROG_PALUDARIUM,
  ZOO_REEF_BASIN,
  ZOO_REEF_ROCKS,
  ZOO_TANK_ROCKS
} from '../../model/world/data/ZooAquariumLayout.ts';
import { WaterBubblesSystem, type BubbleSpec } from './WaterBubblesSystem.ts';

export function createZooAquariumBubbles(): WaterBubblesSystem {
  const mobile = isMobileDevice();
  const specs: BubbleSpec[] = [];
  const tankPerRock = mobile ? 14 : 28;
  for (let i = 0; i < ZOO_TANK_ROCKS.length; i++) {
    const rk = ZOO_TANK_ROCKS[i];
    for (let k = 0; k < tankPerRock; k++) {
      const tier = k % 4;
      specs.push({
        x: rk.x + (((k * 5) % 5) - 2) * 0.085,
        z: rk.z + (((k * 3) % 5) - 2) * 0.085,
        baseY: 0.24,
        topY: ZOO_AQUARIUM_TANK.waterY - 0.04,
        speed: 0.36 + tier * 0.09 + (i % 2) * 0.04,
        scale: (tier === 0 ? 0.38 : 0.56) + ((i * 5 + k) % 5) * 0.12,
        phase: (i * 0.17 + k * 0.067) % 1,
        wobble: 0.09 + tier * 0.015,
        hasRing: false
      });
    }
  }
  const reefPerRock = mobile ? 8 : 16;
  for (let i = 0; i < ZOO_REEF_ROCKS.length; i++) {
    const rk = ZOO_REEF_ROCKS[i];
    for (let k = 0; k < reefPerRock; k++) {
      specs.push({
        x: rk.x + ((k % 3) - 1) * 0.09,
        z: rk.z + (Math.floor(k / 3) - 1) * 0.09,
        baseY: 0.18,
        topY: ZOO_REEF_BASIN.waterY - 0.02,
        speed: 0.48 + (k % 3) * 0.12,
        scale: 0.38 + (k % 4) * 0.1,
        phase: (i * 0.23 + k * 0.12) % 1,
        wobble: 0.06,
        hasRing: false
      });
    }
  }
  for (let k = 0; k < (mobile ? 4 : 8); k++) {
    specs.push({
      x: ZOO_FROG_PALUDARIUM.cx + ((k % 4) - 1.5) * 1.6,
      z: 52.6 + (k % 2) * 1.4,
      baseY: 0.45,
      topY: ZOO_FROG_PALUDARIUM.waterY,
      speed: 0.24 + (k % 3) * 0.06,
      scale: 0.72 + (k % 3) * 0.18,
      phase: (k * 0.17) % 1,
      wobble: 0.03,
      hasRing: true
    });
  }
  return new WaterBubblesSystem(specs, 0xe8fbff, mobile ? 55 : 75, true);
}

export function createAlpineMarshBubbles(): WaterBubblesSystem {
  const mobile = isMobileDevice();
  const count = mobile ? 14 : 26;
  const specs: BubbleSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = i * 2.39996;
    const lobe = sampleAlpineMarshLobeRadius(ang);
    const rad = lobe * (0.22 + ((i * 37) % 60) * 0.01);
    specs.push({
      x: ALPINE_MARSH.x + Math.cos(ang) * rad,
      z: ALPINE_MARSH.z + Math.sin(ang) * rad,
      baseY: ALPINE_MARSH.waterY - 1.05,
      topY: ALPINE_MARSH.waterY,
      speed: 0.16 + (i % 4) * 0.035,
      scale: 1.05 + (i % 4) * 0.26,
      phase: (i * 0.19) % 1,
      wobble: 0.05,
      hasRing: true
    });
  }
  return new WaterBubblesSystem(specs, 0xa8bf7a, mobile ? 75 : 105, true);
}

export function createOasisLakeBubbles(): WaterBubblesSystem {
  const mobile = isMobileDevice();
  const count = mobile ? 16 : 28;
  const specs: BubbleSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = i * 2.39996 + 0.5;
    const rad = 10 + ((i * 29) % 32);
    specs.push({
      x: -340 + Math.cos(ang) * rad,
      z: -110 + Math.sin(ang) * rad,
      baseY: -1.35,
      topY: -0.35,
      speed: 0.22 + (i % 5) * 0.04,
      scale: 0.8 + (i % 4) * 0.2,
      phase: (i * 0.13) % 1,
      wobble: 0.07,
      hasRing: true
    });
  }
  return new WaterBubblesSystem(specs, 0xcff6ff, mobile ? 80 : 115, true);
}