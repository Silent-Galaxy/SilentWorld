export interface ZooObstacleSpot {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly topY: number;
}

export const ZOO_BOUNDS = { minX: -105, maxX: -16, minZ: 38, maxZ: 110, centerX: -60.5, centerZ: 74 } as const;
export const ZOO_AQUARIUM_TANK = { minX: -66.5, maxX: -47.5, minZ: 39.5, maxZ: 49.8, cx: -57, cz: 44.65, waterY: 2.35 } as const;
export const ZOO_CORAL_LAGOON = { minX: -66.5, maxX: -47.5, minZ: 51.8, maxZ: 58.2, cx: -57, cz: 55.0, waterY: 0.76 } as const;
export const ZOO_REEF_BASIN = { minX: -66.5, maxX: -56.8, minZ: 51.8, maxZ: 58.2, cx: -61.65, cz: 55.0, waterY: 0.76 } as const;
export const ZOO_FROG_PALUDARIUM = { minX: -56.4, maxX: -47.5, minZ: 51.8, maxZ: 58.2, cx: -51.95, cz: 55.0, waterY: 0.68, shoreMinZ: 55.2 } as const;

export const ZOO_LILY_PADS: readonly (readonly [number, number, number])[] = [
  [-55.1, 52.9, 0.72], [-53.3, 54.1, 0.80], [-51.4, 52.8, 0.74], [-49.6, 54.1, 0.78], [-48.5, 52.7, 0.66], [-52.2, 54.5, 0.64]
];

export const ZOO_TANK_ROCKS: readonly ZooObstacleSpot[] = Array.from({ length: 8 }, (_, i) => ({
  x: ZOO_AQUARIUM_TANK.cx - 7.0 + i * 2.0,
  z: ZOO_AQUARIUM_TANK.cz + (i % 2 === 0 ? -2.0 : 2.0),
  r: 0.82,
  topY: 0.78
}));

export const ZOO_REEF_ROCKS: readonly ZooObstacleSpot[] = Array.from({ length: 6 }, (_, i) => ({
  x: ZOO_REEF_BASIN.cx - 3.3 + i * 1.32,
  z: ZOO_REEF_BASIN.cz + (i % 2 === 0 ? -1.3 : 1.3),
  r: 0.58,
  topY: 0.62
}));

export const ZOO_FROG_PROPS: readonly ZooObstacleSpot[] = [
  { x: -54.4, z: 56.4, r: 0.54, topY: 1.05 },
  { x: -50.8, z: 56.9, r: 0.58, topY: 1.1 },
  { x: -49.2, z: 55.8, r: 0.46, topY: 1.0 },
  { x: -52.6, z: 56.6, r: 0.76, topY: 1.05 }
];

export function zooGroundHeight(x: number, z: number): number {
  const f = ZOO_FROG_PALUDARIUM;
  if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
    for (const [lx, lz, lr] of ZOO_LILY_PADS) if ((x - lx) ** 2 + (z - lz) ** 2 <= lr * lr) return f.waterY + 0.015;
    if (z >= f.shoreMinZ) return 0.66 + Math.min(1, (z - f.shoreMinZ) / (f.maxZ - f.shoreMinZ)) * 0.14;
    return 0.42;
  }
  if (x >= ZOO_AQUARIUM_TANK.minX && x <= ZOO_AQUARIUM_TANK.maxX && z >= ZOO_AQUARIUM_TANK.minZ && z <= ZOO_AQUARIUM_TANK.maxZ) return 0.14;
  if (x >= ZOO_REEF_BASIN.minX && x <= ZOO_REEF_BASIN.maxX && z >= ZOO_REEF_BASIN.minZ && z <= ZOO_REEF_BASIN.maxZ) return 0.14;
  return x >= ZOO_BOUNDS.minX && x <= ZOO_BOUNDS.maxX && z >= ZOO_BOUNDS.minZ && z <= ZOO_BOUNDS.maxZ ? 0.02 : 0.0;
}

export function zooWaterHeight(x: number, z: number): number | null {
  if (x >= ZOO_AQUARIUM_TANK.minX && x <= ZOO_AQUARIUM_TANK.maxX && z >= ZOO_AQUARIUM_TANK.minZ && z <= ZOO_AQUARIUM_TANK.maxZ) return ZOO_AQUARIUM_TANK.waterY;
  if (x >= ZOO_REEF_BASIN.minX && x <= ZOO_REEF_BASIN.maxX && z >= ZOO_REEF_BASIN.minZ && z <= ZOO_REEF_BASIN.maxZ) return ZOO_REEF_BASIN.waterY;
  if (x >= ZOO_FROG_PALUDARIUM.minX && x <= ZOO_FROG_PALUDARIUM.maxX && z >= ZOO_FROG_PALUDARIUM.minZ && z < ZOO_FROG_PALUDARIUM.shoreMinZ) return ZOO_FROG_PALUDARIUM.waterY;
  return null;
}