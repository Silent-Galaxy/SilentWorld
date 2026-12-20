import * as THREE from 'three';
import type { TexturePack } from './TextureLibrary.ts';
import { applyAnimatedWaterSurface } from './WaterShaderEffects.ts';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export interface LandmarkMaterialSet {
  readonly timber: THREE.MeshStandardMaterial;
  readonly redBrick: THREE.MeshStandardMaterial;
  readonly facade: THREE.MeshStandardMaterial;
  readonly concrete: THREE.MeshStandardMaterial;
  readonly granite: THREE.MeshStandardMaterial;
  readonly metal: THREE.MeshStandardMaterial;
  readonly mud: THREE.MeshStandardMaterial;
  readonly hay: THREE.MeshStandardMaterial;
  readonly rock: THREE.MeshStandardMaterial;
  readonly water: THREE.MeshStandardMaterial;
  readonly aquariumWater: THREE.MeshStandardMaterial;
  readonly materials: readonly THREE.Material[];
  dispose(): void;
}

export function createLandmarkMaterials(textures: TexturePack): LandmarkMaterialSet {
  const timber = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0xa47c58, map: textures.bark.diff, normalMap: textures.bark.nor,
    normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.88, metalness: 0.0
  }));
  const redBrick = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0xd6b09c, map: textures.redBrick.diff, normalMap: textures.redBrick.nor,
    normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.86, metalness: 0.0
  }));
  const facade = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0xb6baa8, map: textures.facade.diff, normalMap: textures.facade.nor,
    normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.86, metalness: 0.0
  }));
  const concrete = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0xaeb4bd, map: textures.concrete.diff, normalMap: textures.concrete.nor,
    roughnessMap: textures.concrete.arm, roughness: 0.88, metalness: 0.0
  }));
  const granite = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0x9aa1a8, map: textures.granite.diff, normalMap: textures.granite.nor,
    roughnessMap: textures.granite.arm, roughness: 0.84, metalness: 0.0
  }));
  const metal = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0x5c6875, map: textures.metal.diff, normalMap: textures.metal.nor,
    roughnessMap: textures.metal.arm, roughness: 0.52, metalness: 0.85
  }));
  const mud = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0x9c826e, map: textures.mud.diff, normalMap: textures.mud.nor,
    roughness: 0.92, metalness: 0.0
  }));
  const hay = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0xc9a648, map: textures.grassDiff, normalMap: textures.foliageNor,
    normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.94, metalness: 0.0
  }));
  const rock = applyWorldCurvature(new THREE.MeshStandardMaterial({
    color: 0xa2aa9e, map: textures.mossRock.diff, normalMap: textures.mossRock.nor,
    normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.92, metalness: 0.0
  }));
  const water = applyAnimatedWaterSurface(new THREE.MeshStandardMaterial({
    color: 0x0d6b8a, normalMap: textures.waterNor, normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.06, metalness: 0.0, envMapIntensity: 1.45, transparent: true, opacity: 0.78
  }), false);
  const aquariumWater = applyAnimatedWaterSurface(new THREE.MeshStandardMaterial({
    color: 0x107fb0, normalMap: textures.waterNor, normalScale: new THREE.Vector2(0.68, 0.68),
    roughness: 0.06, metalness: 0.0, envMapIntensity: 1.8, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide
  }), true);

  const materials: readonly THREE.Material[] = [
    timber, redBrick, facade, concrete, granite, metal, mud, hay, rock, water, aquariumWater
  ];

  return {
    timber, redBrick, facade, concrete, granite, metal, mud, hay, rock, water, aquariumWater, materials,
    dispose(): void {
      for (const m of materials) m.dispose();
    }
  };
}