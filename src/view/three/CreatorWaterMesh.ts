import * as THREE from 'three';
import { DRY_WATER_Y, WATER_STEP_M, type WaterStyleConfig } from '../../model/creator/CreatorWaterGrid.ts';
import { activeWater, getActiveWaterStyle } from '../../model/creator/CreatorWorldState.ts';
import { sampleTerrainHeight } from '../../model/world/TerrainSampler.ts';
import { createWaterMaterial, SHARED_WATER_SKY } from './StylizedWaterShader.ts';
import type { TexturePack } from './TextureLibrary.ts';
import { WATER_SURFACE_PRESETS } from './WaterPresets.ts';

const BLK = 32;

export class CreatorWaterMesh {
  private readonly mat: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly tmpCol = new THREE.Color();
  private lastRev = -1;
  private dirty = true;

  constructor(private readonly scene: THREE.Scene, textures: TexturePack) {
    this.mat = createWaterMaterial('lake', textures, SHARED_WATER_SKY, {
      hasVertexDepth: true,
      enablePlanarRefl: false
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.name = 'creator_poured_water';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.userData.csmReady = true;
    this.mesh.renderOrder = 10;
    this.scene.add(this.mesh);
  }

  public markDirty(): void {
    this.dirty = true;
  }

  public update(waterRev: number, spaceView: boolean): void {
    if (spaceView || !activeWater.hasAnyWater()) {
      this.mesh.visible = false;
      this.lastRev = waterRev;
      return;
    }
    this.syncStyleUniforms(getActiveWaterStyle());
    if (this.dirty || waterRev !== this.lastRev) {
      this.lastRev = waterRev;
      this.dirty = false;
      this.rebuildGeometry();
    }
    this.mesh.visible = (this.mesh.geometry.index?.count ?? 0) > 0;
  }

  private syncStyleUniforms(style: WaterStyleConfig): void {
    const preset = WATER_SURFACE_PRESETS[style.presetId];
    this.mat.uniforms.uWaveScale.value = preset.waveScale * style.waveHeight;
    this.mat.uniforms.uFlowSpeed.value = preset.flowSpeed * style.waveSpeed;
    this.mat.uniforms.uFlowMode.value = style.presetId === 'stream_waterfall' ? 1 : 0;
    this.mat.uniforms.uMarshMix.value = style.presetId === 'marsh' ? 0.62 : 0.0;

    this.tmpCol.set(style.shallowHex);
    (this.mat.uniforms.uShallowColor.value as THREE.Vector3).set(this.tmpCol.r, this.tmpCol.g, this.tmpCol.b);
    this.tmpCol.set(style.deepHex);
    (this.mat.uniforms.uDeepColor.value as THREE.Vector3).set(this.tmpCol.r, this.tmpCol.g, this.tmpCol.b);
  }

  private rebuildGeometry(): void {
    const emitCells = new Set<string>();
    const cellCoords: [number, number][] = [];

    activeWater.forEachWetBlock((bx, bz, arr) => {
      for (let lz = 0; lz < BLK; lz++) {
        for (let lx = 0; lx < BLK; lx++) {
          if (arr[lz * BLK + lx] <= DRY_WATER_Y + 1) continue;
          const gx = bx * BLK + lx;
          const gz = bz * BLK + lz;
          const key = `${gx},${gz}`;
          if (!emitCells.has(key)) { emitCells.add(key); cellCoords.push([gx, gz]); }
        }
      }
    });

    const prevGeo = this.mesh.geometry;
    if (cellCoords.length === 0) {
      this.mesh.geometry = new THREE.BufferGeometry();
      prevGeo.dispose();
      return;
    }

    const vertMap = new Map<string, number>();
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const getCorner = (vx: number, vz: number): number => {
      const k = `${vx},${vz}`;
      const found = vertMap.get(k);
      if (found !== undefined) return found;

      let sumY = 0, wetCnt = 0;
      for (let oz = -1; oz <= 0; oz++) {
        for (let ox = -1; ox <= 0; ox++) {
          const ly = activeWater.getCellLevel(vx + ox, vz + oz);
          if (ly > DRY_WATER_Y + 1) { sumY += ly; wetCnt++; }
        }
      }
      const wx = vx * WATER_STEP_M;
      const wz = vz * WATER_STEP_M;
      const groundH = sampleTerrainHeight(wx, wz);
      const avgY = wetCnt > 0 ? sumY / wetCnt : groundH - 0.14;
      const wy = wetCnt === 0 ? groundH - 0.14 : wetCnt < 4 && groundH < avgY - 1.6 ? groundH - 0.12 : avgY;
      const depth = Math.max(0, Math.min(1, (wy - groundH) / 3.5));

      const idx = positions.length / 3;
      positions.push(wx, wy, wz);
      uvs.push((wx + wy * 0.55) * 0.04, (wz + wy * 0.55) * 0.04);
      colors.push(depth, 1, 1);
      vertMap.set(k, idx);
      return idx;
    };

    for (const [gx, gz] of cellCoords) {
      const v00 = getCorner(gx, gz);
      const v10 = getCorner(gx + 1, gz);
      const v01 = getCorner(gx, gz + 1);
      const v11 = getCorner(gx + 1, gz + 1);
      indices.push(v00, v01, v11, v00, v11, v10);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    this.mesh.geometry = geo;
    prevGeo.dispose();
  }

  public dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
