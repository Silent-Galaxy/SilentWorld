import * as THREE from 'three';
import { clamp } from '../../core/MathUtils.ts';
import { ZOO_AQUARIUM_TANK, ZOO_REEF_BASIN, ZOO_REEF_ROCKS, ZOO_TANK_ROCKS } from '../../model/world/data/ZooLayout.ts';
import { buildDetailedFishGeo, buildFishSpeciesTexture, type FishSpeciesKey } from './ProceduralFishSchool.ts';
import { applySwimShader } from './WaterShaderEffects.ts';

interface TankFishSlot {
  inReef: boolean; cx: number; cz: number; rx: number; rz: number;
  baseY: number; phase: number; speed: number; scale: number;
}

interface TankSwarm { readonly mesh: THREE.InstancedMesh; readonly tex: THREE.CanvasTexture; readonly mat: THREE.Material; readonly slots: TankFishSlot[]; }

const SPECIES: readonly FishSpeciesKey[] = ['clownfish', 'tang', 'snapper', 'chromis'];
const PER_SPECIES = 24;

export class ZooAquariumSchool {
  public readonly group = new THREE.Group();
  private readonly geo: THREE.BufferGeometry;
  private readonly swarms: TankSwarm[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor(_onAttachCsm?: (obj: THREE.Object3D) => void) {
    this.group.name = 'zoo_aquarium_schools';
    this.geo = buildDetailedFishGeo();
    for (let sIdx = 0; sIdx < SPECIES.length; sIdx++) {
      const tex = buildFishSpeciesTexture(SPECIES[sIdx]);
      const mat = applySwimShader(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.0 }), `tank_sw_${sIdx}`, 8.6, 0.14, 5.8);
      const mesh = new THREE.InstancedMesh(this.geo, mat, PER_SPECIES);
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.csmReady = true;
      const slots: TankFishSlot[] = [];
      for (let i = 0; i < PER_SPECIES; i++) {
        const inReef = i >= 16;
        const pool = inReef ? ZOO_REEF_BASIN : ZOO_AQUARIUM_TANK;
        slots.push({
          inReef,
          cx: pool.cx + (((i * 19 + sIdx * 7) % 11) / 10 - 0.5) * (inReef ? 1.8 : 4.2),
          cz: pool.cz + (((i * 23 + sIdx * 5) % 9) / 8 - 0.5) * (inReef ? 0.9 : 1.6),
          rx: inReef ? 1.8 + (i % 4) * 0.45 : 3.2 + (i % 5) * 0.95,
          rz: inReef ? 1.1 + (i % 3) * 0.35 : 1.6 + (i % 4) * 0.5,
          baseY: inReef ? 0.34 + (i % 4) * 0.08 : 0.48 + (i % 6) * 0.26,
          phase: i * 0.47 + sIdx * 1.4,
          speed: (0.42 + (i % 5) * 0.07) * (sIdx % 2 === 0 ? 1 : -1),
          scale: 0.46 + (i % 5) * 0.08
        });
      }
      this.group.add(mesh);
      this.swarms.push({ mesh, tex, mat, slots });
    }
  }

  public update(timeSec: number, px: number, pz: number): void {
    const inRange = (px + 57) ** 2 + (pz - 50) ** 2 <= 58 * 58;
    this.group.visible = inRange;
    if (!inRange) return;

    for (const sw of this.swarms) {
      for (let i = 0; i < sw.slots.length; i++) {
        const s = sw.slots[i];
        const pool = s.inReef ? ZOO_REEF_BASIN : ZOO_AQUARIUM_TANK;
        const rocks = s.inReef ? ZOO_REEF_ROCKS : ZOO_TANK_ROCKS;
        const a = timeSec * s.speed + s.phase;
        let x = clamp(s.cx + Math.cos(a) * s.rx, pool.minX + 0.55, pool.maxX - 0.55);
        let z = clamp(s.cz + Math.sin(a * 1.35) * s.rz, pool.minZ + 0.55, pool.maxZ - 0.55);
        let y = clamp(s.baseY + Math.sin(a * 2.1) * 0.12, 0.32, pool.waterY - 0.22);
        let vx = -Math.sin(a) * s.rx * s.speed;
        let vz = Math.cos(a * 1.35) * 1.35 * s.rz * s.speed;
        for (const rk of rocks) {
          if (y > rk.topY + 0.22) continue;
          const dx = x - rk.x; const dz = z - rk.z; const minR = rk.r + 0.32;
          const dSq = dx * dx + dz * dz;
          if (dSq < minR * minR) {
            const d = Math.max(0.001, Math.sqrt(dSq));
            const nx = dx / d; const nz = dz / d;
            x = rk.x + nx * minR; z = rk.z + nz * minR;
            const vn = vx * nx + vz * nz;
            if (vn < 0) { vx -= nx * vn; vz -= nz * vn; }
          }
        }
        x = clamp(x, pool.minX + 0.55, pool.maxX - 0.55);
        z = clamp(z, pool.minZ + 0.55, pool.maxZ - 0.55);
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(0, Math.atan2(vx, vz), 0, 'YXZ');
        this.dummy.scale.setScalar(s.scale);
        this.dummy.updateMatrix();
        sw.mesh.setMatrixAt(i, this.dummy.matrix);
      }
      sw.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geo.dispose();
    for (const sw of this.swarms) { sw.mesh.dispose(); sw.tex.dispose(); sw.mat.dispose(); }
    this.swarms.length = 0;
  }
}