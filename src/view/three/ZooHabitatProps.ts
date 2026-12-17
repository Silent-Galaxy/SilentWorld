import * as THREE from 'three';
import { ZOO_AQUARIUM_TANK, ZOO_AVIARY_PERCHES, ZOO_ENCLOSURES, ZOO_FROG_POOL, type ZooBiome } from '../../model/world/data/ZooLayout.ts';
import { mergeNormalizedGeos, type DisposableGroup } from './DisposableGroup.ts';

const BIOME_COLORS: Record<ZooBiome, number> = {
  savanna: 0xc29e65, forest: 0x526b41, alpine: 0x6f767d, autumn: 0x875c38, meadow: 0x52823e, mud: 0x694e38, aquatic: 0x5e6973
};

function pushBox(arr: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number): void {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  arr.push(g);
}

function pushCyl(arr: THREE.BufferGeometry[], rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number): void {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  arr.push(g);
}

function pushSubPlane(arr: THREE.BufferGeometry[], w: number, d: number, x: number, y: number, z: number): void {
  const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / 4)), Math.max(1, Math.ceil(d / 4)));
  g.rotateX(-Math.PI / 2);
  g.translate(x, y, z);
  arr.push(g);
}

function pushBoulder(arr: THREE.BufferGeometry[], x: number, z: number, scale: number): void {
  const m = new THREE.DodecahedronGeometry(scale, 0);
  m.scale(1.22, 0.72, 1.05);
  m.rotateY(x * 0.4);
  m.translate(x, scale * 0.44, z);
  const s = new THREE.DodecahedronGeometry(scale, 0);
  s.scale(0.68, 0.5, 0.65);
  s.translate(x + scale * 0.52, scale * 0.28, z - scale * 0.32);
  arr.push(m, s);
}

function flushMerged(group: THREE.Group, res: DisposableGroup, parts: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, receive: boolean): void {
  if (parts.length === 0) return;
  const m = new THREE.Mesh(res.trackGeo(mergeNormalizedGeos(parts)), mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  group.add(m);
}

export function populateZooHabitatProps(group: THREE.Group, res: DisposableGroup): void {
  const stoneParts: THREE.BufferGeometry[] = [];
  const sandRockParts: THREE.BufferGeometry[] = [];
  const barkParts: THREE.BufferGeometry[] = [];
  const woodParts: THREE.BufferGeometry[] = [];
  const hayParts: THREE.BufferGeometry[] = [];
  const carrotParts: THREE.BufferGeometry[] = [];
  const mudParts: THREE.BufferGeometry[] = [];
  const savLeafParts: THREE.BufferGeometry[] = [];
  const pineLeafParts: THREE.BufferGeometry[] = [];
  const autLeafParts: THREE.BufferGeometry[] = [];
  const waterParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const kelpParts: THREE.BufferGeometry[] = [];
  const padParts: THREE.BufferGeometry[] = [];
  const sandBedParts: THREE.BufferGeometry[] = [];
  const floorBuckets = new Map<ZooBiome, THREE.BufferGeometry[]>();

  for (const e of ZOO_ENCLOSURES) {
    const fl = floorBuckets.get(e.biome) ?? [];
    pushSubPlane(fl, e.maxX - e.minX - 0.25, e.maxZ - e.minZ - 0.25, (e.minX + e.maxX) * 0.5, 0.02, (e.minZ + e.maxZ) * 0.5);
    floorBuckets.set(e.biome, fl);

    if (e.id === 'zoo_aquarium') {
      const t = ZOO_AQUARIUM_TANK;
      const w = t.maxX - t.minX; const d = t.maxZ - t.minZ;
      pushBox(sandBedParts, w, 0.12, d, t.cx, 0.06, t.cz);
      pushBox(stoneParts, w + 0.3, 0.28, d + 0.3, t.cx, 0.14, t.cz);
      pushBox(glassParts, w, 1.02, 0.08, t.cx, 0.76, t.maxZ - 0.04);
      pushBox(glassParts, w, 1.02, 0.08, t.cx, 0.76, t.minZ + 0.04);
      pushBox(glassParts, 0.08, 1.02, d, t.minX + 0.04, 0.76, t.cz);
      pushBox(glassParts, 0.08, 1.02, d, t.maxX - 0.04, 0.76, t.cz);
      pushSubPlane(waterParts, w - 0.2, d - 0.2, t.cx, t.waterY, t.cz);
      for (let i = 0; i < 6; i++) {
        const kx = t.cx - 4.8 + i * 1.9; const kz = t.cz + (i % 2 === 0 ? -1.4 : 1.5);
        pushBoulder(stoneParts, kx, kz, 0.42);
        pushCyl(kelpParts, 0.06, 0.12, 0.92, 6, kx + 0.35, 0.56, kz - 0.3);
      }
      const f = ZOO_FROG_POOL;
      pushBox(stoneParts, f.maxX - f.minX + 0.5, 0.14, f.maxZ - f.minZ + 0.5, f.cx, 0.07, f.cz);
      pushSubPlane(waterParts, f.maxX - f.minX, f.maxZ - f.minZ, f.cx, f.waterY, f.cz);
      for (let i = 0; i < 7; i++) pushCyl(padParts, 0.46, 0.46, 0.03, 12, f.cx - 4.5 + i * 1.5, f.waterY + 0.035, f.cz + (i % 2 === 0 ? -1.0 : 1.1));
      continue;
    }

    if (e.waterBowlR > 0) {
      pushCyl(stoneParts, e.waterBowlR, e.waterBowlR * 1.12, 0.2, 16, e.waterLookAt[0], 0.1, e.waterLookAt[1]);
      const p = new THREE.CircleGeometry(e.waterBowlR * 0.84, 16);
      p.rotateX(-Math.PI / 2); p.translate(e.waterLookAt[0], 0.21, e.waterLookAt[1]);
      waterParts.push(p);
    }
    const rArr = e.biome === 'savanna' ? sandRockParts : stoneParts;
    for (const b of e.boulders) pushBoulder(rArr, b.x, b.z, b.scale);
    for (const t of e.trees) {
      pushCyl(barkParts, 0.16, 0.27, t.kind === 'acacia' ? 3.1 : 2.5, 8, t.x, t.kind === 'acacia' ? 1.55 : 1.25, t.z);
      if (t.kind === 'acacia') pushCyl(savLeafParts, 2.55, 1.45, 0.48, 12, t.x - 0.12, 3.25, t.z);
      else if (t.kind === 'pine') {
        for (let k = 0; k < 3; k++) {
          const c = new THREE.ConeGeometry(1.45 - k * 0.32, 1.75, 9);
          c.translate(t.x, 2.3 + k * 0.95, t.z); pineLeafParts.push(c);
        }
      } else {
        const cr = new THREE.SphereGeometry(1.55, 10, 8);
        cr.scale(1.15, 0.88, 1.05); cr.translate(t.x, 3.15, t.z);
        (t.kind === 'autumn' ? autLeafParts : pineLeafParts).push(cr);
      }
    }
    if (e.foodSize[0] > 0) {
      const fArr = e.id === 'zoo_rabbits' ? carrotParts : e.id === 'zoo_deer' || e.id === 'zoo_goats' || e.id === 'zoo_bears' ? hayParts : woodParts;
      pushBox(fArr, e.foodSize[0], 0.36, e.foodSize[1], e.foodLookAt[0], 0.18, e.foodLookAt[1]);
    }
    if (e.id === 'zoo_aviary') {
      for (const p of ZOO_AVIARY_PERCHES) {
        pushCyl(woodParts, 0.1, 0.16, p[1], 7, p[0], p[1] * 0.5, p[2]);
        pushBox(woodParts, 0.7, 0.1, 0.22, p[0], p[1], p[2]);
      }
    } else if (e.id === 'zoo_rabbits') pushBox(woodParts, 1.4, 0.72, 1.1, -57.0, 0.36, 100.5);
    else if (e.id === 'zoo_goats') pushBox(stoneParts, 1.8, 0.65, 1.6, -97.2, 0.33, 99.9);
    else if (e.id === 'zoo_pigs') pushCyl(mudParts, 2.1, 2.2, 0.03, 16, e.restPos[0], 0.025, e.restPos[1]);
  }

  for (const [biome, parts] of floorBuckets) {
    flushMerged(group, res, parts, res.trackMat(new THREE.MeshStandardMaterial({ color: BIOME_COLORS[biome], roughness: 0.94, metalness: 0.0 })), false, true);
  }
  const std = (c: number, r = 0.88): THREE.MeshStandardMaterial => res.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.0 }));
  flushMerged(group, res, stoneParts, std(0x767c85, 0.9), true, true);
  flushMerged(group, res, sandRockParts, std(0xb38a59, 0.88), true, true);
  flushMerged(group, res, sandBedParts, std(0xc2b28a, 0.94), false, true);
  flushMerged(group, res, barkParts, std(0x543824, 0.9), true, true);
  flushMerged(group, res, woodParts, std(0x6e4a2e, 0.84), true, true);
  flushMerged(group, res, hayParts, std(0xd4ae48, 0.94), true, true);
  flushMerged(group, res, carrotParts, std(0xea580c, 0.72), true, true);
  flushMerged(group, res, kelpParts, std(0x267d53, 0.82), false, true);
  flushMerged(group, res, padParts, std(0x3b8f42, 0.72), false, true);
  flushMerged(group, res, savLeafParts, std(0x6b823c, 0.82), true, false);
  flushMerged(group, res, pineLeafParts, std(0x335c36, 0.84), true, false);
  flushMerged(group, res, autLeafParts, std(0xc2612b, 0.82), true, false);
  flushMerged(group, res, mudParts, res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x3b281c, roughness: 0.16, metalness: 0.0, clearcoat: 0.72 })), false, true);
  flushMerged(group, res, waterParts, res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0x1e748f, roughness: 0.06, metalness: 0.0, clearcoat: 1.0, transparent: true, opacity: 0.82 })), false, false);
  flushMerged(group, res, glassParts, res.trackMat(new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, roughness: 0.05, metalness: 0.0, clearcoat: 1.0, transparent: true, opacity: 0.24, depthWrite: false })), false, false);
}