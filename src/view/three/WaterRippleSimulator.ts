import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { ALPINE_MARSH } from '../../model/world/AlpineBaseField.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { sampleWaterAt } from '../../model/world/WaterZones.ts';

const MAX_EXT_SPLASH = 12;
const extX = new Float32Array(MAX_EXT_SPLASH);
const extZ = new Float32Array(MAX_EXT_SPLASH);
const extAmp = new Float32Array(MAX_EXT_SPLASH);
let extCount = 0;

export function pushExternalWaterSplash(x: number, z: number, strength = -0.28): void {
  if (extCount >= MAX_EXT_SPLASH) return;
  extX[extCount] = x;
  extZ[extCount] = z;
  extAmp[extCount] = strength;
  extCount++;
}

const GRID_N = 64;
const GRID_SPAN = 44.0;
const CELL_M = GRID_SPAN / GRID_N;
const DAMPING = 0.968;

const initData = new Uint8Array(GRID_N * GRID_N * 4);
for (let i = 0; i < GRID_N * GRID_N; i++) {
  initData[i * 4] = 128; initData[i * 4 + 1] = 128; initData[i * 4 + 2] = 128;
}

const RIPPLE_TEX = new THREE.DataTexture(initData, GRID_N, GRID_N, THREE.RGBAFormat, THREE.UnsignedByteType);
RIPPLE_TEX.minFilter = THREE.LinearFilter;
RIPPLE_TEX.magFilter = THREE.LinearFilter;
RIPPLE_TEX.wrapS = THREE.ClampToEdgeWrapping;
RIPPLE_TEX.wrapT = THREE.ClampToEdgeWrapping;
RIPPLE_TEX.colorSpace = THREE.NoColorSpace;
RIPPLE_TEX.needsUpdate = true;

export const SHARED_WATER_RIPPLES = {
  uRippleTex: { value: RIPPLE_TEX },
  uRippleOrigin: { value: new THREE.Vector2(-340, -110) },
  uRippleSpan: { value: GRID_SPAN },
  uRippleActive: { value: 0.0 }
};

export class WaterRippleSimulator {
  private curr = new Float32Array(GRID_N * GRID_N);
  private prev = new Float32Array(GRID_N * GRID_N);
  private readonly texBytes = initData;
  private gridX = 0;
  private gridZ = 0;
  private hasOrigin = false;
  private stepAccum = 0;
  private pulseClock = 0;
  private readonly minStepSec = isMobileDevice() ? 0.068 : 0.032;

  private inject(wx: number, wz: number, strength: number, radiusCells = 1): void {
    const gx = Math.round((wx - SHARED_WATER_RIPPLES.uRippleOrigin.value.x) / CELL_M + GRID_N * 0.5);
    const gz = Math.round((wz - SHARED_WATER_RIPPLES.uRippleOrigin.value.y) / CELL_M + GRID_N * 0.5);
    if (gx < 2 || gx >= GRID_N - 2 || gz < 2 || gz >= GRID_N - 2) return;
    for (let oz = -radiusCells; oz <= radiusCells; oz++) {
      for (let ox = -radiusCells; ox <= radiusCells; ox++) {
        const d2 = ox * ox + oz * oz;
        if (d2 > radiusCells * radiusCells + 0.5) continue;
        const w = 1 - Math.sqrt(d2) / (radiusCells + 0.8);
        const idx = (gz + oz) * GRID_N + (gx + ox);
        this.curr[idx] = Math.max(-1, Math.min(1, this.curr[idx] + strength * w));
      }
    }
  }

  private recenterGrid(cx: number, cz: number): void {
    const nx = Math.round(cx / CELL_M);
    const nz = Math.round(cz / CELL_M);
    if (!this.hasOrigin) {
      this.hasOrigin = true;
      this.gridX = nx;
      this.gridZ = nz;
      SHARED_WATER_RIPPLES.uRippleOrigin.value.set(nx * CELL_M, nz * CELL_M);
      return;
    }
    const dx = nx - this.gridX;
    const dz = nz - this.gridZ;
    if (dx === 0 && dz === 0) return;
    if (Math.abs(dx) >= GRID_N - 4 || Math.abs(dz) >= GRID_N - 4) {
      this.curr.fill(0);
      this.prev.fill(0);
    } else {
      const startX = dx > 0 ? 0 : GRID_N - 1;
      const endX = dx > 0 ? GRID_N : -1;
      const stepX = dx > 0 ? 1 : -1;
      const startZ = dz > 0 ? 0 : GRID_N - 1;
      const endZ = dz > 0 ? GRID_N : -1;
      const stepZ = dz > 0 ? 1 : -1;
      for (let z = startZ; z !== endZ; z += stepZ) {
        const sz = z + dz;
        for (let x = startX; x !== endX; x += stepX) {
          const sx = x + dx;
          const dst = z * GRID_N + x;
          const valid = sx >= 0 && sx < GRID_N && sz >= 0 && sz < GRID_N;
          const src = valid ? sz * GRID_N + sx : 0;
          this.curr[dst] = valid ? this.curr[src] : 0;
          this.prev[dst] = valid ? this.prev[src] : 0;
        }
      }
    }
    this.gridX = nx;
    this.gridZ = nz;
    SHARED_WATER_RIPPLES.uRippleOrigin.value.set(nx * CELL_M, nz * CELL_M);
  }

  public update(snap: WorldSnapshot, dt: number): void {
    const lakeDistSq = (snap.x + 340) ** 2 + (snap.z + 110) ** 2;
    const marshDistSq = (snap.x - ALPINE_MARSH.x) ** 2 + (snap.z - ALPINE_MARSH.z) ** 2;
    const cityDistSq = (snap.x + 58) ** 2 + (snap.z + 71) ** 2;
    const inCustomWater = snap.waterKind !== 'none' || sampleWaterAt(snap.x, snap.z).depth > 0.02;
    const nearLake = !snap.blankPlanet && lakeDistSq <= (this.minStepSec > 0.05 ? 54 : 68) ** 2;
    const nearMarsh = !snap.blankPlanet && marshDistSq <= (this.minStepSec > 0.05 ? 54 : 70) ** 2;
    const nearCity = !snap.blankPlanet && cityDistSq <= (this.minStepSec > 0.05 ? 60 : 80) ** 2;
    if (!nearLake && !nearMarsh && !nearCity && !inCustomWater) {
      SHARED_WATER_RIPPLES.uRippleActive.value = 0;
      return;
    }

    SHARED_WATER_RIPPLES.uRippleActive.value = 1;
    this.recenterGrid(snap.x, snap.z);
    this.pulseClock += dt;

    const waterY = inCustomWater && snap.waterKind !== 'none'
      ? snap.waterSurfaceY
      : nearCity ? -0.15 : nearLake ? -0.35 : ALPINE_MARSH.waterY;
    if (snap.waterDepth > 0.02 && snap.waterKind !== 'none' && snap.speed > 0.22) {
      if (this.pulseClock > 0.065) {
        this.pulseClock = 0;
        const amp = snap.explorerPosture === 'swim' ? -0.46 : -0.32 * Math.min(1.4, snap.speed * 0.22);
        this.inject(snap.x, snap.z, amp, snap.explorerPosture === 'swim' ? 2 : 1);
      }
    }
    if (snap.explorerLandImpact > 0.25 && snap.waterDepth > 0.05) {
      this.inject(snap.x, snap.z, -0.88, 2);
    }

    for (let i = 0; i < extCount; i++) {
      this.inject(extX[i], extZ[i], extAmp[i], 1);
    }
    extCount = 0;

    for (let i = 0; i < snap.horses.length; i++) {
      const h = snap.horses[i];
      const hw = h.waterDepth ?? 0;
      if ((hw > 0.04 || (Math.abs(h.y - waterY) < 1.25 && h.y <= waterY + 0.1)) && Math.abs(h.speedMs) > 0.25) {
        this.inject(h.x, h.z, -0.28, 2);
      }
    }
    for (let i = 0; i < snap.vehicles.length; i++) {
      const v = snap.vehicles[i];
      if (Math.abs(v.speedMs) > 0.35 && sampleWaterAt(v.x, v.z).depth > 0.04) {
        this.inject(v.x, v.z, -0.38, 2);
      }
    }

    this.stepAccum += dt;
    if (this.stepAccum < this.minStepSec) return;
    this.stepAccum = 0;

    const c = this.curr;
    const p = this.prev;
    for (let z = 1; z < GRID_N - 1; z++) {
      const row = z * GRID_N;
      for (let x = 1; x < GRID_N - 1; x++) {
        const idx = row + x;
        const h = ((c[idx - 1] + c[idx + 1] + c[idx - GRID_N] + c[idx + GRID_N]) * 0.5 - p[idx]) * DAMPING;
        p[idx] = Math.max(-1, Math.min(1, h));
      }
    }
    this.curr = p;
    this.prev = c;

    const out = this.curr;
    const bytes = this.texBytes;
    for (let z = 1; z < GRID_N - 1; z++) {
      const row = z * GRID_N;
      for (let x = 1; x < GRID_N - 1; x++) {
        const idx = row + x;
        const k = idx * 4;
        const val = out[idx];
        const sx = Math.max(-1, Math.min(1, (out[idx - 1] - out[idx + 1]) * 1.8));
        const sz = Math.max(-1, Math.min(1, (out[idx - GRID_N] - out[idx + GRID_N]) * 1.8));
        bytes[k] = Math.round((val * 0.5 + 0.5) * 255);
        bytes[k + 1] = Math.round((sx * 0.5 + 0.5) * 255);
        bytes[k + 2] = Math.round((sz * 0.5 + 0.5) * 255);
        bytes[k + 3] = Math.min(255, Math.round(Math.abs(val) * 420));
      }
    }
    RIPPLE_TEX.needsUpdate = true;
  }

  public dispose(): void {
    this.curr.fill(0);
    this.prev.fill(0);
  }
}