import * as THREE from 'three';
import { clamp, lerp } from '../../core/MathUtils.ts';
import type { TimeOfDay } from '../../model/world/WorldConfig.ts';

export interface AtmosphereSample {
  readonly timeOfDay: TimeOfDay;
  readonly zenith: number;
  readonly midSky: number;
  readonly horizon: number;
  readonly fogDensity: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly sunDir: readonly [number, number, number];
  readonly moonDir: readonly [number, number, number];
  readonly shadowDir: readonly [number, number, number];
  readonly cloudColor: number;
  readonly cloudShade: number;
  readonly cloudCover: number;
  readonly rayleigh: number;
  readonly mieCoeff: number;
  readonly sunsetGlow: number;
  readonly starIntensity: number;
  readonly moonIntensity: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly bloomStrength: number;
}

interface AtmoKeyframe {
  readonly hour: number;
  readonly zenith: number;
  readonly midSky: number;
  readonly horizon: number;
  readonly fogDensity: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly cloudColor: number;
  readonly cloudShade: number;
  readonly cloudCover: number;
  readonly rayleigh: number;
  readonly mieCoeff: number;
  readonly sunsetGlow: number;
  readonly starIntensity: number;
  readonly moonIntensity: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly envIntensity: number;
  readonly exposure: number;
  readonly bloomStrength: number;
}

const KEYFRAMES: readonly AtmoKeyframe[] = [
  {
    hour: 0.0, zenith: 0x030714, midSky: 0x081328, horizon: 0x10203e, fogDensity: 0.0018,
    sunColor: 0xaac8ff, sunIntensity: 0.72, cloudColor: 0x26395c, cloudShade: 0x0c1324, cloudCover: 0.36,
    rayleigh: 0.45, mieCoeff: 0.009, sunsetGlow: 0.0, starIntensity: 1.0, moonIntensity: 1.0,
    hemiSky: 0x22406c, hemiGround: 0x0d1526, hemiIntensity: 0.56, envIntensity: 0.5, exposure: 1.16, bloomStrength: 0.36
  },
  {
    hour: 5.2, zenith: 0x0c1738, midSky: 0x2f3159, horizon: 0x6f4a63, fogDensity: 0.00155,
    sunColor: 0xffb38a, sunIntensity: 0.92, cloudColor: 0x736382, cloudShade: 0x25213b, cloudCover: 0.42,
    rayleigh: 0.95, mieCoeff: 0.02, sunsetGlow: 0.42, starIntensity: 0.58, moonIntensity: 0.48,
    hemiSky: 0x5c5b85, hemiGround: 0x1d1c2e, hemiIntensity: 0.62, envIntensity: 0.64, exposure: 1.12, bloomStrength: 0.28
  },
  {
    hour: 6.55, zenith: 0x1e4c94, midSky: 0x8f668c, horizon: 0xf7ae7c, fogDensity: 0.00132,
    sunColor: 0xffc688, sunIntensity: 1.85, cloudColor: 0xffe4cc, cloudShade: 0x6e597a, cloudCover: 0.48,
    rayleigh: 1.3, mieCoeff: 0.032, sunsetGlow: 0.85, starIntensity: 0.06, moonIntensity: 0.05,
    hemiSky: 0xffcfad, hemiGround: 0x3b3540, hemiIntensity: 0.78, envIntensity: 0.86, exposure: 1.08, bloomStrength: 0.24
  },
  {
    hour: 9.2, zenith: 0x1758b8, midSky: 0x54a2e8, horizon: 0xcbe8fa, fogDensity: 0.001,
    sunColor: 0xfff5e0, sunIntensity: 2.35, cloudColor: 0xfafcff, cloudShade: 0x7c97ba, cloudCover: 0.47,
    rayleigh: 1.0, mieCoeff: 0.015, sunsetGlow: 0.05, starIntensity: 0.0, moonIntensity: 0.0,
    hemiSky: 0xd8f0ff, hemiGround: 0x4b4e3c, hemiIntensity: 0.84, envIntensity: 0.94, exposure: 1.05, bloomStrength: 0.02
  },
  {
    hour: 13.5, zenith: 0x1452b3, midSky: 0x4ea0e6, horizon: 0xcde6f8, fogDensity: 0.00095,
    sunColor: 0xfff8ea, sunIntensity: 2.45, cloudColor: 0xffffff, cloudShade: 0x7f9bbd, cloudCover: 0.45,
    rayleigh: 0.98, mieCoeff: 0.014, sunsetGlow: 0.0, starIntensity: 0.0, moonIntensity: 0.0,
    hemiSky: 0xe0f2ff, hemiGround: 0x4d513e, hemiIntensity: 0.86, envIntensity: 0.96, exposure: 1.04, bloomStrength: 0.02
  },
  {
    hour: 16.9, zenith: 0x1d4b9c, midSky: 0x6c88b8, horizon: 0xf2c091, fogDensity: 0.00118,
    sunColor: 0xffd59e, sunIntensity: 2.1, cloudColor: 0xffe9d4, cloudShade: 0x6a6e91, cloudCover: 0.5,
    rayleigh: 1.2, mieCoeff: 0.024, sunsetGlow: 0.45, starIntensity: 0.0, moonIntensity: 0.0,
    hemiSky: 0xffe2c2, hemiGround: 0x433b3c, hemiIntensity: 0.78, envIntensity: 0.9, exposure: 1.06, bloomStrength: 0.16
  },
  {
    hour: 18.25, zenith: 0x192b5e, midSky: 0xa14d6c, horizon: 0xff9352, fogDensity: 0.00142,
    sunColor: 0xffac61, sunIntensity: 1.88, cloudColor: 0xffd2ab, cloudShade: 0x52365e, cloudCover: 0.53,
    rayleigh: 1.48, mieCoeff: 0.038, sunsetGlow: 1.0, starIntensity: 0.24, moonIntensity: 0.2,
    hemiSky: 0xffb894, hemiGround: 0x33243b, hemiIntensity: 0.72, envIntensity: 0.84, exposure: 1.1, bloomStrength: 0.3
  },
  {
    hour: 19.5, zenith: 0x091330, midSky: 0x262854, horizon: 0x593d66, fogDensity: 0.00168,
    sunColor: 0xc293b8, sunIntensity: 0.86, cloudColor: 0x4d436e, cloudShade: 0x181a33, cloudCover: 0.4,
    rayleigh: 0.8, mieCoeff: 0.014, sunsetGlow: 0.3, starIntensity: 0.78, moonIntensity: 0.78,
    hemiSky: 0x3e4c7a, hemiGround: 0x15192b, hemiIntensity: 0.6, envIntensity: 0.6, exposure: 1.14, bloomStrength: 0.34
  },
  {
    hour: 24.0, zenith: 0x030714, midSky: 0x081328, horizon: 0x10203e, fogDensity: 0.0018,
    sunColor: 0xaac8ff, sunIntensity: 0.72, cloudColor: 0x26395c, cloudShade: 0x0c1324, cloudCover: 0.36,
    rayleigh: 0.45, mieCoeff: 0.009, sunsetGlow: 0.0, starIntensity: 1.0, moonIntensity: 1.0,
    hemiSky: 0x22406c, hemiGround: 0x0d1526, hemiIntensity: 0.56, envIntensity: 0.5, exposure: 1.16, bloomStrength: 0.36
  }
];

const cA = new THREE.Color();
const cB = new THREE.Color();

function lerpHex(hexA: number, hexB: number, t: number): number {
  return cA.setHex(hexA).lerp(cB.setHex(hexB), t).getHex();
}

function norm3(x: number, y: number, z: number): readonly [number, number, number] {
  const len = Math.max(0.0001, Math.hypot(x, y, z));
  return [x / len, y / len, z / len];
}

export function sampleAtmosphereAtHour(hours: number): AtmosphereSample {
  const h = ((hours % 24) + 24) % 24;
  let a = KEYFRAMES[0];
  let b = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
      a = KEYFRAMES[i];
      b = KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, b.hour - a.hour);
  const u = clamp((h - a.hour) / span, 0, 1);
  const t = u * u * (3 - 2 * u);

  const solarArc = ((h - 6.0) / 24.0) * Math.PI * 2;
  const sunDir = norm3(Math.cos(solarArc) * 0.88, Math.sin(solarArc) * 0.78, 0.42);
  const moonDir = norm3(-Math.cos(solarArc + 0.35) * 0.78, -Math.sin(solarArc + 0.35) * 0.72, 0.5);

  const useMoon = sunDir[1] < 0.04;
  const rawLight = useMoon ? moonDir : sunDir;
  const shadowDir = norm3(rawLight[0], Math.max(0.11, rawLight[1]), rawLight[2]);
  const timeOfDay: TimeOfDay = h >= 19.6 || h < 5.25 ? 'night' : h < 7.3 || h >= 16.85 ? 'sunset' : 'day';

  return {
    timeOfDay,
    zenith: lerpHex(a.zenith, b.zenith, t),
    midSky: lerpHex(a.midSky, b.midSky, t),
    horizon: lerpHex(a.horizon, b.horizon, t),
    fogDensity: lerp(a.fogDensity, b.fogDensity, t),
    sunColor: lerpHex(a.sunColor, b.sunColor, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    sunDir,
    moonDir,
    shadowDir,
    cloudColor: lerpHex(a.cloudColor, b.cloudColor, t),
    cloudShade: lerpHex(a.cloudShade, b.cloudShade, t),
    cloudCover: lerp(a.cloudCover, b.cloudCover, t),
    rayleigh: lerp(a.rayleigh, b.rayleigh, t),
    mieCoeff: lerp(a.mieCoeff, b.mieCoeff, t),
    sunsetGlow: lerp(a.sunsetGlow, b.sunsetGlow, t),
    starIntensity: lerp(a.starIntensity, b.starIntensity, t),
    moonIntensity: lerp(a.moonIntensity, b.moonIntensity, t),
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, t),
    hemiGround: lerpHex(a.hemiGround, b.hemiGround, t),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, t),
    envIntensity: lerp(a.envIntensity, b.envIntensity, t),
    exposure: lerp(a.exposure, b.exposure, t),
    bloomStrength: lerp(a.bloomStrength, b.bloomStrength, t)
  };
}
