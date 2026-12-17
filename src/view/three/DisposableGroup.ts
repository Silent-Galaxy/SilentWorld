import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export function mergeNormalizedGeos(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 0) return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const clean: THREE.BufferGeometry[] = [];
  for (const src of parts) {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr);
    }
    clean.push(g);
    src.dispose();
  }
  const merged = BufferGeometryUtils.mergeGeometries(clean, false) ?? new THREE.BoxGeometry(0.01, 0.01, 0.01);
  for (const g of clean) g.dispose();
  return merged;
}

export class DisposableGroup {
  public readonly materials: THREE.Material[] = [];
  public readonly geometries: THREE.BufferGeometry[] = [];

  public trackMat = <T extends THREE.Material>(m: T, curved = true): T => {
    this.materials.push(curved ? applyWorldCurvature(m) : m);
    return m;
  };

  public trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    this.geometries.push(g);
    return g;
  };

  public addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
