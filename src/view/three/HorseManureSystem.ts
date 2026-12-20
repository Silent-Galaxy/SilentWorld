import * as THREE from 'three';
import { sampleWorldGroundHeight } from '../../model/world/data/MilitaryBaseLayout.ts';
import type { HorseWasteSpotSnapshot } from '../../model/world/WorldTypes.ts';

interface ManureBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  sx: number;
  sy: number;
  sz: number;
  delay: number;
  age: number;
  settled: boolean;
  seq: number;
  sweptScale: number;
}

const MAX_BALLS = 40;
const LIFETIME_SEC = 60.0;
const BALL_RADIUS = 0.052;

export class HorseManureSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly balls: ManureBall[] = [];
  private readonly dummy = new THREE.Object3D();
  private lastPoopCounter = 0;

  constructor() {
    this.geo = new THREE.DodecahedronGeometry(BALL_RADIUS, 1);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0x3b2614,
      roughness: 0.86,
      metalness: 0.0
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, MAX_BALLS);
    this.mesh.count = 0;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  private spawnPile(x: number, y: number, z: number, yaw: number, speedMs: number, seq: number): void {
    const seed = seq;
    const sx = Math.sin(yaw);
    const sz = Math.cos(yaw);
    const rx = sz;
    const rz = -sx;
    const count = 4 + (seed % 2);
    const carry = Math.max(-0.5, Math.min(2.2, speedMs * 0.45));

    for (let i = 0; i < count; i++) {
      if (this.balls.length >= MAX_BALLS) this.balls.shift();
      const h1 = Math.sin((seed + 1) * 12.9898 + i * 78.233) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin((seed + 3) * 39.346 + i * 19.17) * 24634.6345;
      const r2 = h2 - Math.floor(h2);
      const sideOff = (r1 - 0.5) * 0.14;
      const backOff = 0.78 + (r2 - 0.5) * 0.08;

      this.balls.push({
        x: x - sx * backOff + rx * sideOff,
        y: y + 0.94 + (r1 - 0.5) * 0.04,
        z: z - sz * backOff + rz * sideOff,
        vx: sx * carry - sx * (0.55 + r1 * 0.45) + rx * (r2 - 0.5) * 0.7,
        vy: -0.25 - i * 0.18,
        vz: sz * carry - sz * (0.55 + r1 * 0.45) + rz * (r2 - 0.5) * 0.7,
        rotX: r1 * Math.PI * 2,
        rotY: r2 * Math.PI * 2,
        rotZ: (r1 + r2) * Math.PI,
        sx: 0.92 + r1 * 0.34,
        sy: 0.72 + r2 * 0.22,
        sz: 0.94 + r2 * 0.34,
        delay: i * 0.14,
        age: 0,
        settled: false,
        seq,
        sweptScale: 1.0
      });
    }
  }

  public update(
    poopCounter: number, horseId: string,
    x: number, y: number, z: number, yaw: number, speedMs: number,
    dt: number, wasteSpots?: readonly HorseWasteSpotSnapshot[]
  ): void {
    if (poopCounter !== this.lastPoopCounter) {
      this.lastPoopCounter = poopCounter;
      this.spawnPile(x, y, z, yaw, speedMs, poopCounter);
    }

    if (this.balls.length === 0) {
      this.mesh.count = 0;
      return;
    }

    let writeIdx = 0;
    let visibleCount = 0;

    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.delay > 0) {
        b.delay = Math.max(0, b.delay - dt);
        if (b.delay === 0) {
          const sx = Math.sin(yaw);
          const sz = Math.cos(yaw);
          b.x = x - sx * 0.78 + (b.sx - 1.08) * 0.25;
          b.y = y + 0.94;
          b.z = z - sz * 0.78 + (b.sz - 1.08) * 0.25;
        }
        this.balls[writeIdx++] = b;
        continue;
      }

      b.age += dt;
      if (wasteSpots) {
        let spot: HorseWasteSpotSnapshot | undefined;
        for (const ws of wasteSpots) {
          if (ws.kind === 'manure' && ws.horseId === horseId && ws.seq === b.seq) {
            spot = ws;
            break;
          }
        }
        if (spot) {
          b.sweptScale = Math.max(0, 1 - spot.cleanProgress * 0.85);
        } else if (b.age > 0.35) {
          b.sweptScale = Math.max(0, b.sweptScale - dt * 3.5);
        }
      }
      if (b.age >= LIFETIME_SEC || b.sweptScale <= 0.01) continue;

      if (!b.settled) {
        b.vy -= 9.81 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.rotX += (b.vz * dt) / BALL_RADIUS;
        b.rotZ -= (b.vx * dt) / BALL_RADIUS;

        const floorY = sampleWorldGroundHeight(b.x, b.z, b.y) + BALL_RADIUS * b.sy * 0.78;
        if (b.y <= floorY) {
          b.y = floorY;
          const eps = 0.16;
          const slopeX = (sampleWorldGroundHeight(b.x + eps, b.z, b.y) - sampleWorldGroundHeight(b.x - eps, b.z, b.y)) / (2 * eps);
          const slopeZ = (sampleWorldGroundHeight(b.x, b.z + eps, b.y) - sampleWorldGroundHeight(b.x, b.z - eps, b.y)) / (2 * eps);
          const invLen = 1 / Math.hypot(-slopeX, 1, -slopeZ);
          const nx = -slopeX * invLen;
          const ny = invLen;
          const nz = -slopeZ * invLen;
          const vn = b.vx * nx + b.vy * ny + b.vz * nz;

          if (vn < -0.55) {
            const bounce = 1.28 * vn;
            b.vx = (b.vx - bounce * nx) * 0.72;
            b.vy = b.vy - bounce * ny;
            b.vz = (b.vz - bounce * nz) * 0.72;
          } else {
            b.vy = 0;
            const damp = Math.exp(-6.0 * dt);
            b.vx = b.vx * damp + nx * 3.8 * dt;
            b.vz = b.vz * damp + nz * 3.8 * dt;
            if (Math.hypot(b.vx, b.vz) < 0.04 && Math.abs(slopeX) + Math.abs(slopeZ) < 0.12) {
              b.vx = 0;
              b.vz = 0;
              b.settled = true;
            }
          }
        }
      }

      const ageFade = b.age > LIFETIME_SEC - 4.0 ? Math.max(0, (LIFETIME_SEC - b.age) / 4.0) : 1.0;
      const fadeScale = ageFade * b.sweptScale;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
      this.dummy.scale.set(b.sx * fadeScale, b.sy * fadeScale, b.sz * fadeScale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(visibleCount++, this.dummy.matrix);
      this.balls[writeIdx++] = b;
    }

    this.balls.length = writeIdx;
    this.mesh.count = visibleCount;
    if (visibleCount > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}