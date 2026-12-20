import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import type { SurfaceType } from '../../model/world/WorldConfig.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

interface Puff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
}

const MAX_PUFFS = 96;

const SURFACE_PUFF_COLORS: Record<SurfaceType, number> = {
  grass: 0x8ea862,
  sand: 0xdec189,
  mud: 0x5c422f,
  cobble: 0x9aa2ad,
  concrete: 0xa4abb5,
  asphalt: 0x767c87
};

export class FootstepEffects {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly puffs: Puff[] = [];
  private cursor = 0;
  private lastStepIdx = 0;
  private prevLandImpact = 0;
  private prevDoubleJump = 0;
  private slideAccum = 0;
  private prevWaterDepth = 0;
  private swimSplashAccum = 0;

  private readonly mat4 = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scl = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor() {
    this.geo = new THREE.IcosahedronGeometry(0.11, 0);
    this.mat = applyWorldCurvature(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02 }));
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, MAX_PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = !isMobileDevice();

    this.scl.set(0, 0, 0);
    this.mat4.compose(this.pos, this.quat, this.scl);
    this.color.setHex(0xffffff);
    for (let i = 0; i < MAX_PUFFS; i++) {
      this.puffs.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.4, size: 1 });
      this.mesh.setMatrixAt(i, this.mat4);
      this.mesh.setColorAt(i, this.color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(snap: WorldSnapshot, dt: number): void {
    if (snap.mountKind === 'foot') {
      const inWater = snap.waterDepth > 0.12 && snap.waterKind !== 'none';
      const splashColor = snap.waterKind === 'marsh' ? 0x7c8f5e : 0xcdf3ff;
      if (snap.waterDepth > 0.28 && this.prevWaterDepth <= 0.28) {
        this.spawnWaterSplash(snap.x, snap.waterSurfaceY + 0.04, snap.z, 14, splashColor, 1.45, false);
      }
      this.prevWaterDepth = snap.waterDepth;

      const stepIdx = Math.floor(snap.explorerStridePhase / Math.PI);
      if (snap.explorerGrounded && snap.speed > 0.75 && stepIdx !== this.lastStepIdx) {
        const side = stepIdx % 2 === 0 ? -0.14 : 0.14;
        const fx = snap.x + Math.cos(snap.explorerYaw) * side;
        const fz = snap.z - Math.sin(snap.explorerYaw) * side;
        if (inWater) {
          this.spawnWaterSplash(fx, snap.waterSurfaceY + 0.03, fz, 5, splashColor, 0.72 + Math.min(0.5, snap.speed * 0.08), false);
        } else {
          const count = snap.surface === 'mud' || snap.surface === 'sand' ? 4 : snap.surface === 'grass' ? 3 : 2;
          this.spawnBurst(fx, snap.y + 0.04, fz, count, snap.surface, 0.7 + Math.min(0.6, snap.speed * 0.05));
        }
      }
      this.lastStepIdx = stepIdx;

      if (snap.explorerPosture === 'swim') {
        this.swimSplashAccum += dt * (snap.speed > 0.4 ? 1.8 : 0.65);
        if (this.swimSplashAccum >= 0.28) {
          this.swimSplashAccum = 0;
          const submerged = snap.camY < snap.waterSurfaceY || snap.waterDepth > 1.45;
          const sy = submerged ? snap.y + 1.4 : snap.waterSurfaceY + 0.03;
          this.spawnWaterSplash(snap.x, sy, snap.z, submerged ? 3 : 5, submerged ? 0xe0f8ff : splashColor, submerged ? 0.45 : 0.85, submerged);
        }
      } else {
        this.swimSplashAccum = 0;
      }

      if (snap.explorerLandImpact > 0.22 && this.prevLandImpact <= 0.22) {
        if (inWater) this.spawnWaterSplash(snap.x, snap.waterSurfaceY + 0.05, snap.z, 12, splashColor, 1.3 + snap.explorerLandImpact * 0.5, false);
        else this.spawnBurst(snap.x, snap.y + 0.05, snap.z, 8, snap.surface, 1.15 + snap.explorerLandImpact * 0.6);
      }
      this.prevLandImpact = snap.explorerLandImpact;

      if (snap.explorerDoubleJump > 0.85 && this.prevDoubleJump <= 0.85) {
        this.spawnBurst(snap.x, snap.y + 0.15, snap.z, 10, snap.surface, 1.35);
      }
      this.prevDoubleJump = snap.explorerDoubleJump;

      if (snap.explorerSlide > 0.35 && snap.explorerGrounded && snap.speed > 2.2) {
        this.slideAccum += dt;
        if (this.slideAccum >= 0.055) {
          this.slideAccum = 0;
          this.spawnBurst(snap.x, snap.y + 0.04, snap.z, 3, snap.surface, 0.85 + Math.min(0.6, snap.speed * 0.05));
        }
      } else {
        this.slideAccum = 0;
      }
    }

    let dirty = false;
    for (let i = 0; i < MAX_PUFFS; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.scl.set(0, 0, 0);
        this.mat4.compose(this.pos, this.quat, this.scl);
        this.mesh.setMatrixAt(i, this.mat4);
        continue;
      }
      p.vy += (p.life > 0.6 ? 1.8 : -4.2) * dt;
      p.vx *= Math.max(0, 1 - dt * 3.5);
      p.vz *= Math.max(0, 1 - dt * 3.5);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.age / p.life;
      const s = p.size * Math.sin(t * Math.PI) * (1 - t * 0.35);
      this.pos.set(p.x, p.y, p.z);
      this.scl.setScalar(Math.max(0.001, s));
      this.mat4.compose(this.pos, this.quat, this.scl);
      this.mesh.setMatrixAt(i, this.mat4);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnBurst(x: number, y: number, z: number, count: number, surface: SurfaceType, power: number): void {
    const colHex = SURFACE_PUFF_COLORS[surface];
    const isMud = surface === 'mud';
    for (let k = 0; k < count; k++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PUFFS;
      const p = this.puffs[idx];
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 1.1) * power;
      p.active = true;
      p.x = x + Math.cos(ang) * 0.1;
      p.y = y;
      p.z = z + Math.sin(ang) * 0.1;
      p.vx = Math.cos(ang) * spd;
      p.vy = (isMud ? 1.1 + Math.random() * 1.2 : 0.45 + Math.random() * 0.75) * power;
      p.vz = Math.sin(ang) * spd;
      p.age = 0;
      p.life = isMud ? 0.32 + Math.random() * 0.15 : 0.38 + Math.random() * 0.22;
      p.size = (isMud ? 0.55 : 0.85) + Math.random() * 0.55;
      this.color.setHex(colHex).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
      this.mesh.setColorAt(idx, this.color);
    }
  }

  private spawnWaterSplash(x: number, y: number, z: number, count: number, hexColor: number, power: number, isBubble: boolean): void {
    for (let k = 0; k < count; k++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PUFFS;
      const p = this.puffs[idx];
      const ang = Math.random() * Math.PI * 2;
      const spd = (isBubble ? 0.25 + Math.random() * 0.45 : 0.65 + Math.random() * 1.45) * power;
      p.active = true;
      p.x = x + Math.cos(ang) * 0.22;
      p.y = y;
      p.z = z + Math.sin(ang) * 0.22;
      p.vx = Math.cos(ang) * spd;
      p.vy = isBubble ? 0.65 + Math.random() * 0.55 : (0.95 + Math.random() * 1.25) * power;
      p.vz = Math.sin(ang) * spd;
      p.age = 0;
      p.life = isBubble ? 0.68 + Math.random() * 0.22 : 0.36 + Math.random() * 0.16;
      p.size = (isBubble ? 0.38 : 0.62) + Math.random() * 0.42;
      this.color.setHex(hexColor).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
      this.mesh.setColorAt(idx, this.color);
    }
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}