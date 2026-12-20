import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { clamp } from '../../core/MathUtils.ts';
import {
  buildDetailedFishGeo,
  buildFishSpeciesTexture,
  buildMantaRayGeo,
  buildSeaTurtleGeo,
  type FishSpeciesKey
} from './ProceduralFishSchool.ts';
import { sampleSkyRingY, SKY_RING_CX, SKY_RING_CZ, SKY_RING_RADIUS } from './SkyAquariumGeo.ts';
import { applySwimShader } from './WaterShaderEffects.ts';

interface SchoolSlot {
  theta: number;
  speed: number;
  radOff: number;
  yOff: number;
  baseRad: number;
  baseY: number;
  scale: number;
  phase: number;
}

interface SchoolSwarm {
  readonly mesh: THREE.InstancedMesh;
  readonly tex: THREE.CanvasTexture | null;
  readonly mat: THREE.Material;
  readonly slots: SchoolSlot[];
  readonly maxR: number;
  readonly maxY: number;
}

const TAU = Math.PI * 2;
const OCT_MAX_R = 2.02;
const OCT_MAX_Y = 1.48;
const SCHOOL_SPECIES: readonly FishSpeciesKey[] = ['clownfish', 'tang', 'snapper', 'chromis'];

export class SkyAquariumAgents {
  public readonly group = new THREE.Group();
  private readonly swarms: SchoolSwarm[] = [];
  private readonly sharedFishGeo: THREE.BufferGeometry;
  private readonly sharedMantaGeo: THREE.BufferGeometry;
  private readonly sharedTurtleGeo: THREE.BufferGeometry;
  private readonly dummy = new THREE.Object3D();
  private readonly isMobile = isMobileDevice();
  private accumDt = 0;

  constructor() {
    this.group.name = 'sky_aquarium_creatures';
    this.sharedFishGeo = buildDetailedFishGeo();
    this.sharedMantaGeo = buildMantaRayGeo();
    this.sharedTurtleGeo = buildSeaTurtleGeo();

    const perSpecies = this.isMobile ? 10 : 30;
    for (let sIdx = 0; sIdx < SCHOOL_SPECIES.length; sIdx++) {
      const tex = buildFishSpeciesTexture(SCHOOL_SPECIES[sIdx]);
      const mat = applySwimShader(
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.0 }),
        `sky_f_${sIdx}`, 8.8, 0.14, 5.8
      );
      const dir = sIdx % 2 === 0 ? 1 : -1;
      this.addSwarm(this.sharedFishGeo, tex, mat, perSpecies, 0.155 * dir, sIdx, 2.9, 1.9, 0.56, 0.96, 0.32, 0.28);
    }

    const rayCount = this.isMobile ? 3 : 6;
    const mantaMat = applySwimShader(
      new THREE.MeshStandardMaterial({ color: 0x475e78, roughness: 0.42, metalness: 0.0 }),
      'sky_manta', 3.4, 0.2, 1.2, 'wing'
    );
    this.addSwarm(this.sharedMantaGeo, null, mantaMat, rayCount, 0.085, 0, 1.6, 1.25, 0.78, 1.0, 1.02, 0.42);

    const turtleMat = applySwimShader(
      new THREE.MeshStandardMaterial({ color: 0x4d7c4f, roughness: 0.48, metalness: 0.0 }),
      'sky_turtle', 3.8, 0.36, 1.5, 'flipper'
    );
    this.addSwarm(this.sharedTurtleGeo, null, turtleMat, rayCount, -0.065, 2, 2.0, 1.2, 0.85, 1.15, 0.56, 0.42);
  }

  private addSwarm(
    geo: THREE.BufferGeometry, tex: THREE.CanvasTexture | null, mat: THREE.Material, count: number, speed: number,
    seedIdx: number, radSpan: number, ySpan: number, minS: number, maxS: number, marginR: number, marginY: number
  ): void {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.csmReady = true;
    this.group.add(mesh);

    const maxR = Math.max(0.25, OCT_MAX_R - marginR);
    const maxY = Math.max(0.25, OCT_MAX_Y - marginY);
    const slots: SchoolSlot[] = [];
    for (let i = 0; i < count; i++) {
      const baseRad = clamp((((i * 73 + seedIdx * 11) % 19) / 18 - 0.5) * radSpan, -maxR, maxR);
      const baseY = clamp((((i * 53 + seedIdx * 7) % 17) / 16 - 0.5) * ySpan, -maxY, maxY);
      slots.push({
        theta: ((seedIdx / 4) * TAU + (i / count) * TAU * 0.94) % TAU,
        speed: speed * (0.86 + ((i * 37) % 10) * 0.028),
        radOff: baseRad,
        yOff: baseY,
        baseRad,
        baseY,
        scale: minS + (((i * 29) % 11) / 10) * (maxS - minS),
        phase: i * 0.67 + seedIdx
      });
    }
    this.swarms.push({ mesh, tex, mat, slots, maxR, maxY });
  }

  public update(timeSec: number, dt: number, dSq: number): void {
    this.accumDt += dt;
    const minInterval = this.isMobile || dSq > 2025 ? 0.032 : 0;
    if (this.accumDt < minInterval) return;
    const stepDt = Math.min(0.05, this.accumDt);
    this.accumDt = 0;

    for (let s = 0; s < this.swarms.length; s++) {
      const sw = this.swarms[s];
      for (let i = 0; i < sw.slots.length; i++) {
        const ag = sw.slots[i];
        ag.theta = (ag.theta + ag.speed * stepDt + TAU) % TAU;
        ag.radOff = clamp(ag.baseRad + Math.sin(timeSec * 0.9 + ag.phase) * 0.28, -sw.maxR, sw.maxR);
        ag.yOff = clamp(ag.baseY + Math.cos(timeSec * 0.78 + ag.phase) * 0.22, -sw.maxY, sw.maxY);

        const rad = SKY_RING_RADIUS + ag.radOff;
        const sgn = ag.speed >= 0 ? 1 : -1;
        this.dummy.position.set(
          SKY_RING_CX + Math.cos(ag.theta) * rad,
          sampleSkyRingY(ag.theta) + ag.yOff,
          SKY_RING_CZ + Math.sin(ag.theta) * rad
        );
        this.dummy.rotation.set(
          -Math.atan2(-9.6 * Math.sin(ag.theta * 2.0), SKY_RING_RADIUS) * sgn,
          Math.atan2(-Math.sin(ag.theta) * sgn, Math.cos(ag.theta) * sgn),
          0,
          'YXZ'
        );
        this.dummy.scale.setScalar(ag.scale);
        this.dummy.updateMatrix();
        sw.mesh.setMatrixAt(i, this.dummy.matrix);
      }
      sw.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const sw of this.swarms) {
      sw.mesh.dispose();
      sw.tex?.dispose();
      sw.mat.dispose();
    }
    this.sharedFishGeo.dispose();
    this.sharedMantaGeo.dispose();
    this.sharedTurtleGeo.dispose();
    this.swarms.length = 0;
  }
}