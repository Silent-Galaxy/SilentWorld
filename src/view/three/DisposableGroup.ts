import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldCurvature } from './WorldCurveShader.ts';

export function mergeNormalizedGeos(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 0) return new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const clean: THREE.BufferGeometry[] = [];
  for (const src of parts) {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') g.deleteAttribute(attr);
    }
    clean.push(g);
    src.dispose();
  }
  const merged = BufferGeometryUtils.mergeGeometries(clean, false) ?? new THREE.BoxGeometry(0.01, 0.01, 0.01);
  for (const g of clean) g.dispose();
  return merged;
}

export function scaleBoxUvs(geo: THREE.BoxGeometry, w: number, h: number, d: number, tileM = 2.0): THREE.BoxGeometry {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const dims = [d, h, d, h, w, d, w, d, w, h, w, h];
  for (let f = 0; f < 6; f++) {
    const sx = dims[f * 2] / tileM;
    const sy = dims[f * 2 + 1] / tileM;
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uv.setXY(idx, uv.getX(idx) * sx, uv.getY(idx) * sy);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export function scalePlaneUvs(geo: THREE.BufferGeometry, w: number, d: number, tileM = 2.0): THREE.BufferGeometry {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const sx = w / tileM;
  const sy = d / tileM;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  uv.needsUpdate = true;
  return geo;
}

export function pushTiledBox(
  arr: THREE.BufferGeometry[],
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  tileM = 2.0, rx = 0, ry = 0, rz = 0
): void {
  const g = scaleBoxUvs(new THREE.BoxGeometry(w, h, d), w, h, d, tileM);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  arr.push(g);
}

export function flushMergedGroup(
  group: THREE.Group,
  res: DisposableGroup,
  parts: THREE.BufferGeometry[],
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): void {
  if (parts.length === 0) return;
  const m = new THREE.Mesh(res.trackGeo(mergeNormalizedGeos(parts)), mat);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  group.add(m);
}

export class DisposableGroup {
  public readonly materials: THREE.Material[] = [];
  public readonly geometries: THREE.BufferGeometry[] = [];
  public readonly textures: THREE.Texture[] = [];

  public trackMat = <T extends THREE.Material>(m: T, curved = true): T => {
    this.materials.push(curved ? applyWorldCurvature(m) : m);
    return m;
  };

  public trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    this.geometries.push(g);
    return g;
  };

  public trackTex = <T extends THREE.Texture>(t: T): T => {
    this.textures.push(t);
    return t;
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
  public addTiledBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
    tileM = 2.0
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.trackGeo(scaleBoxUvs(new THREE.BoxGeometry(w, h, d), w, h, d, tileM)), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
  }
}
