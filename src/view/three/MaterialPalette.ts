import * as THREE from 'three';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import type { TreeSpecies } from '../../model/world/ChunkDataBuilder.ts';
import type { TimeOfDay } from '../../model/world/WorldConfig.ts';
import {
  buildLampBulbGeo,
  buildLampHaloGeo,
  buildLampPoleGeo
} from './PropGeometryBuilder.ts';
import { createLandmarkMaterials, type LandmarkMaterialSet } from './LandmarkMaterials.ts';
import { createTerrainMaterial } from './TerrainMaterial.ts';
import type { TexturePack } from './TextureLibrary.ts';
import {
  buildAcaciaCrownGeo,
  buildAcaciaTrunkGeo,
  buildBroadleafCrownGeo,
  buildBroadleafTrunkGeo,
  buildCypressCrownGeo,
  buildCypressTrunkGeo,
  buildPineCrownGeo,
  buildPineTrunkGeo
} from './TreeGeometryBuilder.ts';
import { applyTreeSwayAndCurvature } from './TreeWindShader.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export interface TreeSpeciesGeos {
  readonly trunk: THREE.BufferGeometry;
  readonly crown: THREE.BufferGeometry;
}

export interface MaterialPalette {
  readonly terrain: THREE.MeshStandardMaterial;
  readonly treeTrunk: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  readonly treeLeaf: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  readonly treeLeafDepth: THREE.MeshDepthMaterial;
  readonly treeGeos: Record<TreeSpecies, TreeSpeciesGeos>;
  readonly acaciaGeo: TreeSpeciesGeos;
  readonly lampPole: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  readonly lampBulb: THREE.MeshStandardMaterial;
  readonly lampHalo: THREE.MeshBasicMaterial;
  readonly sharedPoleGeo: THREE.BufferGeometry;
  readonly sharedBulbGeo: THREE.BufferGeometry;
  readonly sharedHaloGeo: THREE.BufferGeometry;
  readonly landmarks: LandmarkMaterialSet;
  setTimeOfDay(time: TimeOfDay): void;
  dispose(): void;
}

export function createMaterialPalette(textures: TexturePack): MaterialPalette {
  const mobile = isMobileDevice();
  const terrain = createTerrainMaterial(textures);

  const treeTrunk = applyTreeSwayAndCurvature(
    mobile
      ? new THREE.MeshLambertMaterial({ map: textures.bark.diff, vertexColors: true })
      : new THREE.MeshStandardMaterial({
          map: textures.bark.diff,
          normalMap: textures.bark.nor,
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughness: 0.92,
          vertexColors: true
        })
  );

  const treeLeaf = applyTreeSwayAndCurvature(
    mobile
      ? new THREE.MeshLambertMaterial({
          color: 0xffffff,
          map: textures.treeLeaf,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          vertexColors: true
        })
      : new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.treeLeaf,
          normalMap: textures.foliageNor,
          normalScale: new THREE.Vector2(0.45, 0.45),
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          roughness: 0.78,
          vertexColors: true
        }),
    true
  );

  const treeLeafDepth = applyTreeSwayAndCurvature(new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: textures.treeLeaf,
    alphaTest: 0.42,
    side: THREE.DoubleSide
  }));

  const lampPole = applyWorldCurvature(
    mobile
      ? new THREE.MeshLambertMaterial({ color: 0x64748b, map: textures.metal.diff })
      : new THREE.MeshStandardMaterial({
          color: 0x64748b,
          map: textures.metal.diff,
          normalMap: textures.metal.nor,
          normalScale: new THREE.Vector2(0.6, 0.6),
          roughnessMap: textures.metal.arm,
          metalness: 0.74,
          roughness: 0.48
        })
  );

  const lampBulb = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffd578,
    emissiveIntensity: 0.15
  }));

  const lampHalo = applyWorldCurvature(new THREE.MeshBasicMaterial({
    map: textures.lampHalo,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  lampHalo.visible = false;

  const treeGeos: Record<TreeSpecies, TreeSpeciesGeos> = {
    broadleaf: { trunk: buildBroadleafTrunkGeo(), crown: buildBroadleafCrownGeo() },
    pine: { trunk: buildPineTrunkGeo(), crown: buildPineCrownGeo() },
    cypress: { trunk: buildCypressTrunkGeo(), crown: buildCypressCrownGeo() }
  };
  const acaciaGeo: TreeSpeciesGeos = { trunk: buildAcaciaTrunkGeo(), crown: buildAcaciaCrownGeo() };

  const sharedPoleGeo = buildLampPoleGeo();
  const sharedBulbGeo = buildLampBulbGeo();
  const sharedHaloGeo = buildLampHaloGeo();
  const landmarks = createLandmarkMaterials(textures);

  return {
    terrain,
    treeTrunk,
    treeLeaf,
    treeLeafDepth,
    treeGeos,
    acaciaGeo,
    lampPole,
    lampBulb,
    lampHalo,
    sharedPoleGeo,
    sharedBulbGeo,
    sharedHaloGeo,
    landmarks,
    setTimeOfDay(time: TimeOfDay): void {
      lampBulb.emissiveIntensity = time === 'night' ? 4.2 : time === 'sunset' ? 2.4 : 0.15;
      lampHalo.opacity = time === 'night' ? 0.56 : time === 'sunset' ? 0.28 : 0.0;
      lampHalo.visible = !mobile && time !== 'day';
    },
    dispose(): void {
      terrain.dispose();
      treeTrunk.dispose();
      treeLeaf.dispose();
      treeLeafDepth.dispose();
      lampPole.dispose();
      lampBulb.dispose();
      lampHalo.dispose();
      landmarks.dispose();
      for (const sp of Object.values(treeGeos)) {
        sp.trunk.dispose();
        sp.crown.dispose();
      }
      acaciaGeo.trunk.dispose();
      acaciaGeo.crown.dispose();
      sharedPoleGeo.dispose();
      sharedBulbGeo.dispose();
      sharedHaloGeo.dispose();
    }
  };
}