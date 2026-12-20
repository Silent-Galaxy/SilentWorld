import {
  ZOO_AQUARIUM_TANK, ZOO_BOUNDS, ZOO_CORAL_LAGOON, ZOO_FROG_PALUDARIUM, ZOO_FROG_PROPS,
  ZOO_LILY_PADS, ZOO_REEF_BASIN, ZOO_REEF_ROCKS, ZOO_TANK_ROCKS, zooGroundHeight, zooWaterHeight,
  type ZooObstacleSpot
} from './ZooAquariumLayout.ts';
import { getShelterWallBoxes, ZOO_SHELTERS, type ZooShelterDef, type ZooShelterStyle } from './ZooShelters.ts';

export {
  ZOO_AQUARIUM_TANK, ZOO_BOUNDS, ZOO_CORAL_LAGOON, ZOO_FROG_PALUDARIUM, ZOO_FROG_PROPS,
  ZOO_LILY_PADS, ZOO_REEF_BASIN, ZOO_REEF_ROCKS, ZOO_SHELTERS, ZOO_TANK_ROCKS,
  zooGroundHeight, zooWaterHeight, type ZooObstacleSpot, type ZooShelterDef, type ZooShelterStyle
};

export type ZooBiome = 'savanna' | 'forest' | 'alpine' | 'autumn' | 'meadow' | 'mud' | 'aquatic';
export type ZooFenceStyle = 'glass_predator' | 'wood_rail' | 'low_curb' | 'aviary_mesh';

export interface ZooSolidSpot { readonly x: number; readonly z: number; readonly r: number; }
export interface ZooSolidBox { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number; }
export interface ZooBoulderDef { readonly x: number; readonly z: number; readonly scale: number; }
export interface ZooTreeDef { readonly x: number; readonly z: number; readonly kind: 'acacia' | 'pine' | 'broadleaf' | 'autumn'; readonly rotY?: number; readonly scale?: number; }
export interface ZooGateDef { readonly side: 'w' | 'e' | 's'; readonly x: number; readonly z: number; readonly width: number; }

export interface ZooEnclosureDef {
  readonly id: string;
  readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number;
  readonly biome: ZooBiome; readonly fenceStyle: ZooFenceStyle; readonly gate: ZooGateDef;
  readonly waterPos: readonly [number, number]; readonly waterLookAt: readonly [number, number]; readonly waterBowlR: number;
  readonly foodPos: readonly [number, number]; readonly foodLookAt: readonly [number, number]; readonly foodSize: readonly [number, number];
  readonly restPos: readonly [number, number]; readonly lookoutPos: readonly [number, number]; readonly lookoutLookAt: readonly [number, number];
  readonly boulders: readonly ZooBoulderDef[]; readonly trees: readonly ZooTreeDef[];
  readonly solidSpots: readonly ZooSolidSpot[]; readonly solidBoxes: readonly ZooSolidBox[];
}

export interface ZooBox { readonly id: string; readonly x: number; readonly y: number; readonly z: number; readonly w: number; readonly h: number; readonly d: number; }

export const ZOO_AVIARY_PERCHES: readonly (readonly [number, number, number])[] = [
  [-102.0, 4.4, 42.5], [-94.0, 3.8, 43.0], [-98.0, 5.1, 48.5], [-102.0, 3.5, 54.5],
  [-94.0, 4.2, 54.0], [-98.0, 2.8, 44.5], [-94.5, 4.9, 49.0], [-101.5, 3.1, 50.0]
];
export const ZOO_WALKWAYS: readonly { readonly x: number; readonly z: number; readonly w: number; readonly d: number }[] = [
  { x: -60.5, z: 63, w: 89, d: 6 }, { x: -41, z: 74, w: 6, d: 72 }, { x: -72, z: 74, w: 4, d: 72 },
  { x: -89, z: 74, w: 4, d: 72 }, { x: -60.5, z: 88, w: 89, d: 4 }
];

interface RawEncInput {
  id: string; minX: number; maxX: number; minZ: number; maxZ: number;
  biome: ZooBiome; fenceStyle: ZooFenceStyle; gateSide: 'w' | 'e' | 's';
  waterLookAt: readonly [number, number]; waterBowlR: number;
  foodLookAt: readonly [number, number]; foodSize: readonly [number, number];
  restPos: readonly [number, number]; lookoutPos: readonly [number, number]; lookoutLookAt: readonly [number, number];
  boulders?: readonly ZooBoulderDef[]; trees?: readonly ZooTreeDef[]; extraBoxes?: readonly ZooSolidBox[];
}

function stepTowardCenter(pt: readonly [number, number], cx: number, cz: number, dist: number): readonly [number, number] {
  const dx = cx - pt[0];
  const dz = cz - pt[1];
  const len = Math.max(0.01, Math.hypot(dx, dz));
  return [Math.round((pt[0] + (dx / len) * dist) * 100) / 100, Math.round((pt[1] + (dz / len) * dist) * 100) / 100];
}

function makeEnc(r: RawEncInput): ZooEnclosureDef {
  const cx = (r.minX + r.maxX) * 0.5;
  const cz = (r.minZ + r.maxZ) * 0.5;
  const gate: ZooGateDef = r.gateSide === 'w'
    ? { side: 'w', x: r.minX, z: cz, width: 2.2 }
    : r.gateSide === 'e' ? { side: 'e', x: r.maxX, z: cz, width: 2.2 } : { side: 's', x: cx, z: r.maxZ, width: 2.2 };
  const boulders = r.boulders ?? [];
  const trees = r.trees ?? [];
  const solidSpots: ZooSolidSpot[] = [];
  for (const b of boulders) {
    solidSpots.push({ x: b.x, z: b.z, r: b.scale * 1.26 }, { x: b.x + b.scale * 0.52, z: b.z - b.scale * 0.32, r: b.scale * 0.72 });
  }
  for (const t of trees) solidSpots.push({ x: t.x, z: t.z, r: 0.44 });
  if (r.waterBowlR > 0) solidSpots.push({ x: r.waterLookAt[0], z: r.waterLookAt[1], r: r.waterBowlR * 1.15 + 0.16 });
  const solidBoxes: ZooSolidBox[] = [...(r.extraBoxes ?? []), ...getShelterWallBoxes(ZOO_SHELTERS[r.id])];
  if (r.foodSize[0] > 0 && r.foodSize[1] > 0) {
    solidBoxes.push({
      minX: r.foodLookAt[0] - r.foodSize[0] * 0.5, maxX: r.foodLookAt[0] + r.foodSize[0] * 0.5,
      minZ: r.foodLookAt[1] - r.foodSize[1] * 0.5, maxZ: r.foodLookAt[1] + r.foodSize[1] * 0.5
    });
  }
  const waterPos = r.waterBowlR > 0 ? stepTowardCenter(r.waterLookAt, cx, cz, r.waterBowlR * 1.15 + 1.55) : r.waterLookAt;
  const foodPos = r.foodSize[0] > 0 ? stepTowardCenter(r.foodLookAt, cx, cz, Math.max(r.foodSize[0], r.foodSize[1]) * 0.5 + 1.45) : r.foodLookAt;
  return {
    id: r.id, minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ, biome: r.biome, fenceStyle: r.fenceStyle, gate,
    waterPos, waterLookAt: r.waterLookAt, waterBowlR: r.waterBowlR, foodPos, foodLookAt: r.foodLookAt, foodSize: r.foodSize,
    restPos: r.restPos, lookoutPos: r.lookoutPos, lookoutLookAt: r.lookoutLookAt, boulders, trees, solidSpots, solidBoxes
  };
}

export const ZOO_ENCLOSURES: readonly ZooEnclosureDef[] = [
  makeEnc({
    id: 'zoo_lions', minX: -38, maxX: -16, minZ: 38, maxZ: 60, biome: 'savanna', fenceStyle: 'glass_predator', gateSide: 'w',
    waterLookAt: [-20.5, 55.8], waterBowlR: 1.35, foodLookAt: [-33.8, 42.2], foodSize: [1.1, 0.5],
    restPos: [-25.5, 46.2], lookoutPos: [-34.5, 56.0], lookoutLookAt: [-38.5, 60.5],
    boulders: [{ x: -22.5, z: 42.5, scale: 1.45 }], trees: [{ x: -33.2, z: 44.5, kind: 'acacia' }]
  }),
  makeEnc({
    id: 'zoo_cheetahs', minX: -38, maxX: -16, minZ: 66, maxZ: 86, biome: 'savanna', fenceStyle: 'glass_predator', gateSide: 'w',
    waterLookAt: [-20.5, 82.2], waterBowlR: 1.15, foodLookAt: [-33.8, 82.0], foodSize: [1.1, 0.5],
    restPos: [-25.5, 72.0], lookoutPos: [-34.5, 70.0], lookoutLookAt: [-38.5, 65.5],
    boulders: [{ x: -22.0, z: 70.5, scale: 1.2 }], trees: [{ x: -32.2, z: 73.5, kind: 'acacia' }]
  }),
  makeEnc({
    id: 'zoo_deer', minX: -38, maxX: -16, minZ: 90, maxZ: 110, biome: 'forest', fenceStyle: 'wood_rail', gateSide: 'w',
    waterLookAt: [-20.5, 105.8], waterBowlR: 1.2, foodLookAt: [-34.2, 93.8], foodSize: [1.3, 0.75],
    restPos: [-25.5, 95.5], lookoutPos: [-34.5, 94.0], lookoutLookAt: [-38.5, 89.5],
    boulders: [{ x: -24.5, z: 98.5, scale: 0.9 }], trees: [{ x: -28.0, z: 94.0, kind: 'broadleaf' }]
  }),
  makeEnc({
    id: 'zoo_aquarium', minX: -70, maxX: -44, minZ: 38, maxZ: 60, biome: 'aquatic', fenceStyle: 'low_curb', gateSide: 's',
    waterLookAt: [-57.0, 54.5], waterBowlR: 0, foodLookAt: [-53.0, 54.5], foodSize: [0, 0],
    restPos: [-61.0, 54.5], lookoutPos: [-57.0, 56.5], lookoutLookAt: [-57.0, 60.5],
    extraBoxes: [
      { minX: ZOO_AQUARIUM_TANK.minX, maxX: ZOO_AQUARIUM_TANK.maxX, minZ: ZOO_AQUARIUM_TANK.minZ, maxZ: ZOO_AQUARIUM_TANK.maxZ },
      { minX: ZOO_CORAL_LAGOON.minX, maxX: ZOO_CORAL_LAGOON.maxX, minZ: ZOO_CORAL_LAGOON.minZ, maxZ: ZOO_CORAL_LAGOON.maxZ }
    ]
  }),
  makeEnc({
    id: 'zoo_bears', minX: -87, maxX: -74, minZ: 38, maxZ: 60, biome: 'alpine', fenceStyle: 'glass_predator', gateSide: 'e',
    waterLookAt: [-76.8, 56.4], waterBowlR: 1.0, foodLookAt: [-84.2, 56.2], foodSize: [1.1, 0.7],
    restPos: [-80.5, 46.5], lookoutPos: [-77.5, 52.0], lookoutLookAt: [-73.5, 52.0],
    boulders: [{ x: -80.8, z: 42.0, scale: 1.4 }], trees: [{ x: -84.2, z: 48.0, kind: 'pine' }]
  }),
  makeEnc({
    id: 'zoo_aviary', minX: -105, maxX: -91, minZ: 38, maxZ: 60, biome: 'alpine', fenceStyle: 'aviary_mesh', gateSide: 'e',
    waterLookAt: [-94.2, 56.4], waterBowlR: 0.95, foodLookAt: [-102.0, 56.0], foodSize: [0.9, 0.6],
    restPos: [-98.0, 52.5], lookoutPos: [-95.0, 51.0], lookoutLookAt: [-90.5, 49.0],
    boulders: [{ x: -98.0, z: 49.0, scale: 1.1 }]
  }),
  makeEnc({
    id: 'zoo_wolves', minX: -70, maxX: -44, minZ: 66, maxZ: 86, biome: 'forest', fenceStyle: 'glass_predator', gateSide: 'e',
    waterLookAt: [-48.2, 82.5], waterBowlR: 1.3, foodLookAt: [-65.5, 82.2], foodSize: [1.3, 0.75],
    restPos: [-57.5, 71.5], lookoutPos: [-48.5, 70.0], lookoutLookAt: [-43.5, 65.5],
    boulders: [{ x: -58.0, z: 75.5, scale: 1.15 }], trees: [{ x: -64.0, z: 72.0, kind: 'pine' }, { x: -64.94, z: 79.36, kind: 'broadleaf', rotY: -0.9 }]
  }),
  makeEnc({
    id: 'zoo_foxes', minX: -87, maxX: -74, minZ: 66, maxZ: 86, biome: 'autumn', fenceStyle: 'wood_rail', gateSide: 'e',
    waterLookAt: [-76.8, 82.2], waterBowlR: 0.95, foodLookAt: [-84.2, 82.0], foodSize: [1.1, 0.65],
    restPos: [-80.5, 71.0], lookoutPos: [-77.5, 70.0], lookoutLookAt: [-73.5, 66.0],
    boulders: [{ x: -80.8, z: 75.0, scale: 0.95 }], trees: [{ x: -83.8, z: 71.5, kind: 'autumn' }]
  }),
  makeEnc({
    id: 'zoo_snakes', minX: -105, maxX: -91, minZ: 66, maxZ: 86, biome: 'savanna', fenceStyle: 'glass_predator', gateSide: 'e',
    waterLookAt: [-94.2, 82.2], waterBowlR: 0.95, foodLookAt: [-102.0, 82.0], foodSize: [1.0, 0.55],
    restPos: [-98.0, 71.5], lookoutPos: [-95.0, 70.5], lookoutLookAt: [-90.5, 66.0],
    boulders: [{ x: -98.0, z: 75.5, scale: 1.05 }]
  }),
  makeEnc({
    id: 'zoo_rabbits', minX: -70, maxX: -44, minZ: 90, maxZ: 110, biome: 'meadow', fenceStyle: 'wood_rail', gateSide: 'e',
    waterLookAt: [-48.5, 106.5], waterBowlR: 0.95, foodLookAt: [-64.5, 93.8], foodSize: [1.3, 0.85],
    restPos: [-56.0, 96.0], lookoutPos: [-48.5, 93.5], lookoutLookAt: [-43.5, 89.5]
  }),
  makeEnc({
    id: 'zoo_pigs', minX: -87, maxX: -74, minZ: 90, maxZ: 110, biome: 'mud', fenceStyle: 'wood_rail', gateSide: 'e',
    waterLookAt: [-76.8, 106.4], waterBowlR: 0.95, foodLookAt: [-84.2, 93.8], foodSize: [1.2, 0.65],
    restPos: [-80.5, 100.5], lookoutPos: [-77.5, 94.5], lookoutLookAt: [-73.5, 90.0]
  }),
  makeEnc({
    id: 'zoo_goats', minX: -105, maxX: -91, minZ: 90, maxZ: 110, biome: 'alpine', fenceStyle: 'wood_rail', gateSide: 'e',
    waterLookAt: [-94.2, 106.4], waterBowlR: 0.95, foodLookAt: [-102.0, 93.8], foodSize: [1.1, 0.65],
    restPos: [-98.0, 95.5], lookoutPos: [-94.5, 94.0], lookoutLookAt: [-90.5, 90.0],
    boulders: [{ x: -98.5, z: 100.5, scale: 1.15 }], extraBoxes: [{ minX: -98.1, maxX: -96.3, minZ: 99.1, maxZ: 100.7 }]
  })
];

function pushSplitWall(out: ZooBox[], id: string, horiz: boolean, fixedCoord: number, a: number, b: number, gateCenter: number, gateW: number, h: number): void {
  const gA = gateCenter - gateW * 0.5;
  const gB = gateCenter + gateW * 0.5;
  const cy = h * 0.5;
  for (const [tag, s0, s1] of [['a', a, gA], ['b', gB, b]] as const) {
    const len = s1 - s0;
    if (len < 0.2) continue;
    const mid = (s0 + s1) * 0.5;
    out.push({ id: `${id}_${tag}`, x: horiz ? mid : fixedCoord, y: cy, z: horiz ? fixedCoord : mid, w: horiz ? len : 0.28, h, d: horiz ? 0.28 : len });
  }
}

function buildZooColliderBoxes(): ZooBox[] {
  const boxes: ZooBox[] = [];
  for (const e of ZOO_ENCLOSURES) {
    const w = e.maxX - e.minX; const d = e.maxZ - e.minZ;
    const cx = (e.minX + e.maxX) * 0.5; const cz = (e.minZ + e.maxZ) * 0.5;
    const isAq = e.id === 'zoo_aquarium';
    const h = isAq ? 0.36 : 1.35;
    const cy = h * 0.5;
    boxes.push({ id: `${e.id}_n`, x: cx, y: cy, z: e.minZ + 0.14, w, h, d: 0.28 });
    if (e.gate.side === 's' || isAq) pushSplitWall(boxes, `${e.id}_s`, true, e.maxZ - 0.14, e.minX, e.maxX, e.gate.x, isAq ? 3.6 : e.gate.width, h);
    else boxes.push({ id: `${e.id}_s`, x: cx, y: cy, z: e.maxZ - 0.14, w, h, d: 0.28 });
    if (e.gate.side === 'w' || isAq) pushSplitWall(boxes, `${e.id}_w`, false, e.minX + 0.14, e.minZ, e.maxZ, isAq ? 50.8 : e.gate.z, isAq ? 3.6 : e.gate.width, h);
    else boxes.push({ id: `${e.id}_w`, x: e.minX + 0.14, y: cy, z: cz, w: 0.28, h, d });
    if (e.gate.side === 'e' || isAq) pushSplitWall(boxes, `${e.id}_e`, false, e.maxX - 0.14, e.minZ, e.maxZ, isAq ? 50.8 : e.gate.z, isAq ? 3.6 : e.gate.width, h);
    else boxes.push({ id: `${e.id}_e`, x: e.maxX - 0.14, y: cy, z: cz, w: 0.28, h, d });
  }
  boxes.push({ id: 'zoo_tank_solid', x: ZOO_AQUARIUM_TANK.cx, y: 1.25, z: ZOO_AQUARIUM_TANK.cz, w: ZOO_AQUARIUM_TANK.maxX - ZOO_AQUARIUM_TANK.minX, h: 2.5, d: ZOO_AQUARIUM_TANK.maxZ - ZOO_AQUARIUM_TANK.minZ });
  boxes.push({ id: 'zoo_reef_solid', x: ZOO_REEF_BASIN.cx, y: 0.45, z: ZOO_REEF_BASIN.cz, w: ZOO_REEF_BASIN.maxX - ZOO_REEF_BASIN.minX, h: 0.9, d: ZOO_REEF_BASIN.maxZ - ZOO_REEF_BASIN.minZ });
  boxes.push({ id: 'zoo_frog_solid', x: ZOO_FROG_PALUDARIUM.cx, y: 0.62, z: ZOO_FROG_PALUDARIUM.cz, w: ZOO_FROG_PALUDARIUM.maxX - ZOO_FROG_PALUDARIUM.minX, h: 1.24, d: ZOO_FROG_PALUDARIUM.maxZ - ZOO_FROG_PALUDARIUM.minZ });
  return boxes;
}

export const ZOO_COLLIDER_BOXES: readonly ZooBox[] = buildZooColliderBoxes();