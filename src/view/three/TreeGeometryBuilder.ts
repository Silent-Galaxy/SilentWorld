import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { isMobileDevice } from '../../core/GameSettingsDefaults.ts';
import { buildProceduralTree, createRng, type BranchSpec, type LeafAnchor } from './TreeBranchMesher.ts';

const BROADLEAF_SPEC: BranchSpec = {
  seed: 4211,
  levels: 3,
  children: [5, 3, 0],
  length: [3.9, 0.74, 0.62],
  radius: [0.36, 0.52, 0.56],
  sections: [5, 3, 2],
  segments: [6, 4, 3],
  spread: [0, 0.88, 0.82],
  gnarliness: [0.17, 0.25, 0.28],
  upward: [0.05, 0.14, 0.18],
  rootFlare: 0.52,
  leafStartLevel: 2,
  childStartFrac: 0.48
};

const PINE_SPEC: BranchSpec = {
  seed: 7319,
  levels: 3,
  children: [12, 2, 0],
  length: [8.1, 0.34, 0.55],
  radius: [0.29, 0.38, 0.55],
  sections: [7, 2, 2],
  segments: [6, 3, 3],
  spread: [0, 1.28, 0.65],
  gnarliness: [0.07, 0.14, 0.15],
  upward: [0.03, -0.04, 0.12],
  rootFlare: 0.44,
  leafStartLevel: 1,
  childStartFrac: 0.3
};

const CYPRESS_SPEC: BranchSpec = {
  seed: 9103,
  levels: 2,
  children: [12, 0],
  length: [7.8, 0.24],
  radius: [0.23, 0.4],
  sections: [6, 2],
  segments: [5, 3],
  spread: [0, 0.32],
  gnarliness: [0.04, 0.08],
  upward: [0.04, 0.32],
  rootFlare: 0.38,
  leafStartLevel: 1,
  childStartFrac: 0.2
};

const BROADLEAF_BUILT = buildProceduralTree(BROADLEAF_SPEC);
const PINE_BUILT = buildProceduralTree(PINE_SPEC);
const CYPRESS_BUILT = buildProceduralTree(CYPRESS_SPEC);

const ACACIA_SPEC: BranchSpec = {
  seed: 5527,
  levels: 3,
  children: [5, 3, 0],
  length: [3.6, 0.84, 0.72],
  radius: [0.3, 0.52, 0.55],
  sections: [5, 3, 2],
  segments: [6, 4, 3],
  spread: [0, 1.18, 0.96],
  gnarliness: [0.18, 0.22, 0.22],
  upward: [0.06, 0.09, 0.05],
  rootFlare: 0.44,
  leafStartLevel: 2,
  childStartFrac: 0.58
};

const ACACIA_BUILT = buildProceduralTree(ACACIA_SPEC);

const MOBILE_FOLIAGE = isMobileDevice();

function buildCanopyFromAnchors(
  anchors: readonly LeafAnchor[],
  seed: number,
  cardSize: number,
  cardsPerAnchor: number,
  canopyCenterY: number,
  flattenY = 1.0
): THREE.BufferGeometry {
  const rand = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const center = new THREE.Vector3(0, canopyCenterY, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const vPos = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const cardCount = MOBILE_FOLIAGE ? 1 : cardsPerAnchor;
  const effCardSize = MOBILE_FOLIAGE ? cardSize * 1.18 : cardSize;

  for (const a of anchors) {
    for (let c = 0; c < cardCount; c++) {
      const sz = effCardSize * a.scale * (0.72 + rand() * 0.55) * (a.level > 1 ? 0.94 : 1.0);
      const raw = new THREE.PlaneGeometry(sz, sz);
      const card = raw.toNonIndexed();
      raw.dispose();

      card.rotateY(rand() * Math.PI * 2);
      card.rotateX((rand() - 0.5) * 1.15);
      card.rotateZ((rand() - 0.5) * 0.65);
      const jx = (rand() - 0.5) * sz * 0.42;
      const jy = (rand() - 0.5) * sz * 0.28 * flattenY;
      const jz = (rand() - 0.5) * sz * 0.42;
      card.translate(a.pos.x + jx, a.pos.y + jy, a.pos.z + jz);

      // Spherical crown normals + inner-canopy AO prevent flat-card lighting artifacts.
      const pos = card.attributes.position;
      const norm = card.attributes.normal;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        vPos.fromBufferAttribute(pos, i);
        nVec.subVectors(vPos, center).normalize().lerp(up, 0.34).normalize();
        norm.setXYZ(i, nVec.x, nVec.y, nVec.z);

        const radial = Math.min(1, vPos.distanceTo(center) / 2.8);
        const hShade = Math.max(0, Math.min(1, (vPos.y - canopyCenterY * 0.4) / (canopyCenterY * 0.95)));
        const shade = 0.64 + 0.24 * radial + 0.16 * hShade;
        colors[i * 3] = Math.min(1.0, shade * (0.95 + hShade * 0.08));
        colors[i * 3 + 1] = Math.min(1.0, shade * 1.04);
        colors[i * 3 + 2] = shade * 0.88;
      }
      card.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(card);
    }
  }

  const merged = BufferGeometryUtils.mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (merged) {
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }
  return new THREE.BoxGeometry(1, 1, 1);
}

export function buildBroadleafTrunkGeo(): THREE.BufferGeometry {
  return BROADLEAF_BUILT.trunkGeo.clone();
}

export function buildBroadleafCrownGeo(): THREE.BufferGeometry {
  return buildCanopyFromAnchors(BROADLEAF_BUILT.anchors, 4297, 1.72, 2, 4.5, 0.82);
}

export function buildPineTrunkGeo(): THREE.BufferGeometry {
  return PINE_BUILT.trunkGeo.clone();
}

export function buildPineCrownGeo(): THREE.BufferGeometry {
  return buildCanopyFromAnchors(PINE_BUILT.anchors, 7381, 1.56, 2, 5.1, 0.55);
}

export function buildCypressTrunkGeo(): THREE.BufferGeometry {
  return CYPRESS_BUILT.trunkGeo.clone();
}

export function buildCypressCrownGeo(): THREE.BufferGeometry {
  return buildCanopyFromAnchors(CYPRESS_BUILT.anchors, 9173, 1.4, 2, 4.8, 1.15);
}

export function buildAcaciaTrunkGeo(): THREE.BufferGeometry {
  return ACACIA_BUILT.trunkGeo.clone();
}

export function buildAcaciaCrownGeo(): THREE.BufferGeometry {
  return buildCanopyFromAnchors(ACACIA_BUILT.anchors, 5591, 1.78, 2, 4.1, 0.42);
}