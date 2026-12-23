import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { clamp } from '../../core/MathUtils.ts';
import { getOasisBoulders, OASIS_LAKE } from '../../model/world/data/WildRocksLayout.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { buildDetailedFishGeo, buildFishSpeciesTexture, type FishSpeciesKey } from './ProceduralFishSchool.ts';
import { pushExternalWaterSplash } from './WaterRippleSimulator.ts';
import { applySwimShader } from './WaterShaderEffects.ts';

interface OasisFishSlot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  centerAngle: number;
  orbitR: number;
  baseY: number;
  speed: number;
  phase: number;
  scale: number;
}

interface OasisFishSwarm {
  readonly mesh: THREE.InstancedMesh;
  readonly tex: THREE.CanvasTexture;
  readonly mat: THREE.Material;
  readonly slots: OasisFishSlot[];
}

const LAKE_SPECIES: readonly { kind: FishSpeciesKey; countDesktop: number; countMobile: number; minS: number; maxS: number }[] = [
  { kind: 'trout', countDesktop: 16, countMobile: 8, minS: 0.44, maxS: 0.72 },
  { kind: 'carp', countDesktop: 12, countMobile: 6, minS: 0.52, maxS: 0.86 },
  { kind: 'chromis', countDesktop: 10, countMobile: 5, minS: 0.34, maxS: 0.52 }
];

export class OasisFishSchool {
  public readonly group = new THREE.Group();
  private readonly geo: THREE.BufferGeometry;
  private readonly swarms: OasisFishSwarm[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly isMobile = isMobileDevice();
  private accumDt = 0;

  constructor() {
    this.group.name = 'oasis_fish_schools';
    this.geo = buildDetailedFishGeo();

    for (let sIdx = 0; sIdx < LAKE_SPECIES.length; sIdx++) {
      const cfg = LAKE_SPECIES[sIdx];
      const count = this.isMobile ? cfg.countMobile : cfg.countDesktop;
      const tex = buildFishSpeciesTexture(cfg.kind);
      const mat = applySwimShader(
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.0 }),
        `oasis_fish_${sIdx}`, 8.2, 0.14, 5.6
      );
      const mesh = new THREE.InstancedMesh(this.geo, mat, count);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.csmReady = true;

      const slots: OasisFishSlot[] = [];
      const dir = sIdx % 2 === 0 ? 1 : -1;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + sIdx * 0.9;
        const orbitR = 6 + ((i * 11 + sIdx * 7) % 28);
        const x = OASIS_LAKE.x + Math.cos(ang) * orbitR;
        const z = OASIS_LAKE.z + Math.sin(ang) * orbitR;
        const bed = sampleTerrainHeight(x, z);
        const minY = bed + 0.38;
        const maxY = OASIS_LAKE.waterY - 0.3;
        const baseY = clamp(-0.85 - ((i * 5 + sIdx * 3) % 7) * 0.68, minY, maxY);
        const spd = (1.1 + (i % 4) * 0.28) * dir;
        slots.push({
          x, y: baseY, z,
          vx: -Math.sin(ang) * spd, vz: Math.cos(ang) * spd,
          centerAngle: ang, orbitR, baseY, speed: spd,
          phase: i * 0.63 + sIdx * 1.3,
          scale: cfg.minS + ((i * 13) % 10) / 9 * (cfg.maxS - cfg.minS)
        });
      }
      this.group.add(mesh);
      this.swarms.push({ mesh, tex, mat, slots });
    }
  }

  public update(timeSec: number, dt: number, px: number, pz: number, visible: boolean): void {
    const dSq = (px - OASIS_LAKE.x) ** 2 + (pz - OASIS_LAKE.z) ** 2;
    const maxSq = (this.isMobile ? 85 : 118) ** 2;
    const active = visible && dSq <= maxSq;
    this.group.visible = active;
    if (!active) return;

    this.accumDt += dt;
    const minStep = this.isMobile || dSq > 1600 ? 0.032 : 0;
    if (this.accumDt < minStep) return;
    const stepDt = Math.min(0.05, this.accumDt);
    this.accumDt = 0;

    const boulders = getOasisBoulders();
    for (let sIdx = 0; sIdx < this.swarms.length; sIdx++) {
      const sw = this.swarms[sIdx];
      for (let i = 0; i < sw.slots.length; i++) {
        const s = sw.slots[i];
        const angVel = s.speed / Math.max(5, s.orbitR);
        s.centerAngle += angVel * stepDt;
        const wobbleR = s.orbitR + Math.sin(timeSec * 0.55 + s.phase) * 3.2;
        const tx = OASIS_LAKE.x + Math.cos(s.centerAngle) * wobbleR;
        const tz = OASIS_LAKE.z + Math.sin(s.centerAngle) * wobbleR;

        let dvx = (tx - s.x) * 1.4;
        let dvz = (tz - s.z) * 1.4;
        const pdx = s.x - px;
        const pdz = s.z - pz;
        const pdSq = pdx * pdx + pdz * pdz;
        let scareDive = 0;
        if (pdSq < 25 && pdSq > 0.001) {
          const pd = Math.sqrt(pdSq);
          const push = (5.0 - pd) * 1.35;
          dvx += (pdx / pd) * push;
          dvz += (pdz / pd) * push;
          scareDive = -0.45 * (1 - pd / 5.0);
        }

        s.vx += (dvx - s.vx) * Math.min(1, stepDt * 3.4);
        s.vz += (dvz - s.vz) * Math.min(1, stepDt * 3.4);
        const spd = Math.hypot(s.vx, s.vz);
        if (spd > 3.6) { s.vx = (s.vx / spd) * 3.6; s.vz = (s.vz / spd) * 3.6; }

        s.x += s.vx * stepDt;
        s.z += s.vz * stepDt;

        for (let bIdx = 0; bIdx < boulders.length; bIdx++) {
          const b = boulders[bIdx];
          if (s.y > b.topY + 0.25) continue;
          const bx = s.x - b.x;
          const bz = s.z - b.z;
          const minR = b.mainR + 0.42;
          const bdSq = bx * bx + bz * bz;
          if (bdSq < minR * minR && bdSq > 0.0001) {
            const bd = Math.sqrt(bdSq);
            const nx = bx / bd;
            const nz = bz / bd;
            s.x = b.x + nx * minR;
            s.z = b.z + nz * minR;
            const vn = s.vx * nx + s.vz * nz;
            if (vn < 0) { s.vx -= nx * vn; s.vz -= nz * vn; }
          }
        }

        const cDx = s.x - OASIS_LAKE.x;
        const cDz = s.z - OASIS_LAKE.z;
        const cDist = Math.hypot(cDx, cDz);
        if (cDist > 38) {
          s.x = OASIS_LAKE.x + (cDx / cDist) * 38;
          s.z = OASIS_LAKE.z + (cDz / cDist) * 38;
        }

        const bed = sampleTerrainHeight(s.x, s.z);
        const targetY = clamp(s.baseY + Math.sin(timeSec * 1.15 + s.phase) * 0.26 + scareDive, bed + 0.34, OASIS_LAKE.waterY - 0.28);
        const prevY = s.y;
        s.y += (targetY - s.y) * Math.min(1, stepDt * 3.5);
        if (s.y > OASIS_LAKE.waterY - 0.42 && Math.sin(timeSec * 3.0 + s.phase) > 0.985) {
          pushExternalWaterSplash(s.x, s.z, -0.14);
        }

        this.dummy.position.set(s.x, s.y, s.z);
        this.dummy.rotation.set(clamp(-(s.y - prevY) / Math.max(0.008, stepDt) * 0.14, -0.35, 0.35), Math.atan2(s.vx, s.vz), 0, 'YXZ');
        this.dummy.scale.setScalar(s.scale);
        this.dummy.updateMatrix();
        sw.mesh.setMatrixAt(i, this.dummy.matrix);
      }
      sw.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geo.dispose();
    for (const sw of this.swarms) {
      sw.mesh.dispose();
      sw.tex.dispose();
      sw.mat.dispose();
    }
    this.swarms.length = 0;
  }
}