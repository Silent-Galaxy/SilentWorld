import type { ZooSolidBox } from './ZooLayout.ts';

export type ZooShelterStyle = 'timber_shed' | 'stone_den' | 'wood_hutch' | 'aviary_house';

export interface ZooShelterDef {
  readonly enclosureId: string;
  readonly style: ZooShelterStyle;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly w: number;
  readonly h: number;
  readonly d: number;
  readonly facing: 's' | 'e';
  readonly insidePos: readonly [number, number, number];
  readonly doorPos: readonly [number, number, number];
  readonly exitPos: readonly [number, number, number];
}

function makeShelter(
  enclosureId: string, style: ZooShelterStyle,
  cx: number, cy: number, cz: number, w: number, h: number, d: number,
  facing: 's' | 'e', exitDist: number
): ZooShelterDef {
  const insidePos: readonly [number, number, number] = facing === 'e' ? [cx - 0.12, cy, cz] : [cx, cy, cz - 0.12];
  const doorPos: readonly [number, number, number] = facing === 'e' ? [cx + w * 0.5 + 0.35, cy, cz] : [cx, cy, cz + d * 0.5 + 0.35];
  const exitPos: readonly [number, number, number] = facing === 'e' ? [cx + w * 0.5 + exitDist, cy, cz] : [cx, cy, cz + d * 0.5 + exitDist];
  return { enclosureId, style, cx, cy, cz, w, h, d, facing, insidePos, doorPos, exitPos };
}

export const ZOO_SHELTERS: Readonly<Record<string, ZooShelterDef>> = {
  zoo_lions: makeShelter('zoo_lions', 'stone_den', -27.0, 0.02, 41.2, 3.4, 2.25, 2.8, 's', 2.4),
  zoo_cheetahs: makeShelter('zoo_cheetahs', 'timber_shed', -27.0, 0.02, 69.0, 3.2, 2.05, 2.6, 's', 2.2),
  zoo_deer: makeShelter('zoo_deer', 'timber_shed', -21.2, 0.02, 93.2, 3.2, 2.2, 2.6, 's', 2.2),
  zoo_bears: makeShelter('zoo_bears', 'stone_den', -76.8, 0.02, 43.2, 3.2, 2.35, 2.8, 's', 2.3),
  zoo_wolves: makeShelter('zoo_wolves', 'stone_den', -56.5, 0.02, 69.2, 3.0, 1.95, 2.4, 's', 2.1),
  zoo_foxes: makeShelter('zoo_foxes', 'wood_hutch', -77.6, 0.02, 69.4, 2.4, 1.45, 2.2, 's', 1.9),
  zoo_snakes: makeShelter('zoo_snakes', 'stone_den', -98.0, 0.02, 69.4, 3.0, 1.55, 2.5, 's', 2.2),
  zoo_rabbits: makeShelter('zoo_rabbits', 'wood_hutch', -57.0, 0.02, 100.5, 2.2, 1.15, 2.0, 'e', 2.2),
  zoo_pigs: makeShelter('zoo_pigs', 'timber_shed', -78.0, 0.02, 93.4, 2.8, 1.75, 2.4, 's', 2.0),
  zoo_goats: makeShelter('zoo_goats', 'timber_shed', -95.8, 0.02, 93.4, 3.2, 2.25, 2.6, 's', 2.2),
  zoo_aviary: {
    enclosureId: 'zoo_aviary',
    style: 'aviary_house',
    cx: -98.0, cy: 4.4, cz: 40.3, w: 1.9, h: 1.45, d: 1.7, facing: 's',
    insidePos: [-98.0, 4.82, 40.2],
    doorPos: [-98.0, 4.72, 41.9],
    exitPos: [-98.0, 4.9, 46.2]
  }
};

export function getShelterWallBoxes(s?: ZooShelterDef): ZooSolidBox[] {
  if (!s) return [];
  if (s.style === 'aviary_house') {
    return [{ minX: s.cx - 0.24, maxX: s.cx + 0.24, minZ: s.cz - 0.24, maxZ: s.cz + 0.24 }];
  }
  const hw = s.w * 0.5;
  const hd = s.d * 0.5;
  const t = 0.22;
  if (s.facing === 'e') {
    return [
      { minX: s.cx - hw, maxX: s.cx - hw + t, minZ: s.cz - hd, maxZ: s.cz + hd },
      { minX: s.cx - hw, maxX: s.cx + hw, minZ: s.cz - hd, maxZ: s.cz - hd + t },
      { minX: s.cx - hw, maxX: s.cx + hw, minZ: s.cz + hd - t, maxZ: s.cz + hd }
    ];
  }
  return [
    { minX: s.cx - hw, maxX: s.cx + hw, minZ: s.cz - hd, maxZ: s.cz - hd + t },
    { minX: s.cx - hw, maxX: s.cx - hw + t, minZ: s.cz - hd, maxZ: s.cz + hd },
    { minX: s.cx + hw - t, maxX: s.cx + hw, minZ: s.cz - hd, maxZ: s.cz + hd }
  ];
}