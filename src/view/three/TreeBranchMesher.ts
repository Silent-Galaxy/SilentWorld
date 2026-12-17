import * as THREE from 'three';

export interface BranchSpec {
  readonly seed: number;
  readonly levels: number;
  readonly children: readonly number[];
  readonly length: readonly number[];
  readonly radius: readonly number[];
  readonly sections: readonly number[];
  readonly segments: readonly number[];
  readonly spread: readonly number[];
  readonly gnarliness: readonly number[];
  readonly upward: readonly number[];
  readonly rootFlare: number;
  readonly leafStartLevel: number;
  readonly childStartFrac: number;
}

export interface LeafAnchor {
  readonly pos: THREE.Vector3;
  readonly dir: THREE.Vector3;
  readonly level: number;
  readonly scale: number;
}

export interface BuiltBranchTree {
  readonly trunkGeo: THREE.BufferGeometry;
  readonly anchors: LeafAnchor[];
}

export function createRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildBasis(dir: THREE.Vector3, right: THREE.Vector3, binormal: THREE.Vector3): void {
  const ref = Math.abs(dir.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  right.crossVectors(ref, dir).normalize();
  binormal.crossVectors(dir, right).normalize();
}

function pushTri(
  pos: number[],
  norm: number[],
  uv: number[],
  col: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  na: THREE.Vector3,
  nb: THREE.Vector3,
  nc: THREE.Vector3,
  ua: [number, number],
  ub: [number, number],
  uc: [number, number],
  ca: number,
  cb: number,
  cc: number
): void {
  pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  norm.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
  uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  col.push(ca * 0.92, ca, ca * 0.86, cb * 0.92, cb, cb * 0.86, cc * 0.92, cc, cc * 0.86);
}

export function buildProceduralTree(spec: BranchSpec): BuiltBranchTree {
  const rand = createRng(spec.seed);
  const posArr: number[] = [];
  const normArr: number[] = [];
  const uvArr: number[] = [];
  const colArr: number[] = [];
  const anchors: LeafAnchor[] = [];
  const right = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  function grow(origin: THREE.Vector3, initDir: THREE.Vector3, len: number, baseR: number, level: number): void {
    const sec = spec.sections[level];
    const seg = spec.segments[level];
    const gnarl = spec.gnarliness[level];
    const upPull = spec.upward[level];
    const cur = origin.clone();
    const dir = initDir.clone().normalize();
    const stepLen = len / sec;

    const rings: THREE.Vector3[][] = [];
    const ringNorms: THREE.Vector3[][] = [];
    const ringV: number[] = [];
    const ringShade: number[] = [];

    for (let s = 0; s <= sec; s++) {
      const t = s / sec;
      const taper = level === spec.levels - 1 ? 1 - t * 0.82 : 1 - t * 0.54;
      let r = Math.max(0.014, baseR * taper);
      if (level === 0 && t < 0.26) {
        const f = 1 - t / 0.26;
        r *= 1 + spec.rootFlare * f * f;
      }
      buildBasis(dir, right, binormal);
      const ring: THREE.Vector3[] = [];
      const rNorm: THREE.Vector3[] = [];
      for (let j = 0; j <= seg; j++) {
        const ang = (j / seg) * Math.PI * 2;
        const flute = level === 0 && t < 0.22 ? 1 + Math.sin(ang * 4) * 0.14 * (1 - t / 0.22) : 1;
        const nVec = right.clone().multiplyScalar(Math.cos(ang)).addScaledVector(binormal, Math.sin(ang));
        rNorm.push(nVec.clone().normalize());
        ring.push(cur.clone().addScaledVector(nVec, r * flute));
      }
      rings.push(ring);
      ringNorms.push(rNorm);
      ringV.push(t * len * 0.8);
      const rootDark = level === 0 ? 0.62 + 0.34 * Math.min(1, t * 2.2) : 0.82 + 0.14 * t;
      ringShade.push(rootDark);

      if (level >= spec.leafStartLevel && t >= 0.32) {
        anchors.push({ pos: cur.clone(), dir: dir.clone(), level, scale: 0.72 + (1 - t * 0.35) * 0.4 });
      }

      if (s < sec) {
        cur.addScaledVector(dir, stepLen);
        dir.addScaledVector(right, (rand() - 0.5) * gnarl).addScaledVector(binormal, (rand() - 0.5) * gnarl);
        dir.y += upPull;
        dir.normalize();
      }
    }

    for (let s = 0; s < sec; s++) {
      for (let j = 0; j < seg; j++) {
        const u0 = j / seg;
        const u1 = (j + 1) / seg;
        const v0 = ringV[s];
        const v1 = ringV[s + 1];
        pushTri(
          posArr, normArr, uvArr, colArr,
          rings[s][j], rings[s][j + 1], rings[s + 1][j],
          ringNorms[s][j], ringNorms[s][j + 1], ringNorms[s + 1][j],
          [u0, v0], [u1, v0], [u0, v1],
          ringShade[s], ringShade[s], ringShade[s + 1]
        );
        pushTri(
          posArr, normArr, uvArr, colArr,
          rings[s][j + 1], rings[s + 1][j + 1], rings[s + 1][j],
          ringNorms[s][j + 1], ringNorms[s + 1][j + 1], ringNorms[s + 1][j],
          [u1, v0], [u1, v1], [u0, v1],
          ringShade[s], ringShade[s + 1], ringShade[s + 1]
        );
      }
    }

    if (level + 1 >= spec.levels) return;
    const count = spec.children[level];
    const startFrac = level === 0 ? spec.childStartFrac : 0.32;
    for (let c = 0; c < count; c++) {
      const frac = count === 1 ? 0.85 : startFrac + (c / Math.max(1, count - 1)) * (0.94 - startFrac);
      const ringIdx = Math.min(sec - 1, Math.max(1, Math.round(frac * sec)));
      const spawnOrigin = rings[ringIdx][0].clone().lerp(rings[ringIdx][Math.floor(seg * 0.5)], 0.5);
      buildBasis(dir, right, binormal);
      const az = c * 2.39996 + rand() * 0.85;
      const tilt = spec.spread[level + 1] * (0.78 + rand() * 0.42);
      const childDir = dir
        .clone()
        .multiplyScalar(Math.cos(tilt))
        .addScaledVector(right, Math.sin(tilt) * Math.cos(az))
        .addScaledVector(binormal, Math.sin(tilt) * Math.sin(az))
        .normalize();
      const childLen = len * spec.length[level + 1] * (0.82 + rand() * 0.34);
      const childR = baseR * spec.radius[level + 1] * (1 - frac * 0.35);
      grow(spawnOrigin, childDir, childLen, childR, level + 1);
    }
  }

  grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), spec.length[0], spec.radius[0], 0);
  const trunkGeo = new THREE.BufferGeometry();
  trunkGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  trunkGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  trunkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  trunkGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  trunkGeo.computeBoundingBox();
  trunkGeo.computeBoundingSphere();
  return { trunkGeo, anchors };
}