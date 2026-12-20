import type { SurfaceType } from '../WorldConfig.ts';

export interface RoadSegment {
  readonly id: string;
  readonly x1: number;
  readonly z1: number;
  readonly x2: number;
  readonly z2: number;
  readonly width: number;
}

export interface SurfaceZone {
  readonly id: string;
  readonly labelFa: string;
  readonly labelEn: string;
  readonly shape: 'circle' | 'rect';
  readonly x: number;
  readonly z: number;
  readonly radius?: number;
  readonly width?: number;
  readonly depth?: number;
  readonly surface: SurfaceType;
  readonly flattenY: number;
}

export const ROAD_SEGMENTS: readonly RoadSegment[] = [
  { id: 'main_north_south', x1: 0, z1: -640, x2: 0, z2: 640, width: 14 },
  { id: 'main_east_west', x1: -640, z1: 0, x2: 640, z2: 0, width: 14 },
  { id: 'ave_west', x1: -125, z1: -245, x2: -125, z2: 245, width: 10 },
  { id: 'ave_east', x1: 125, z1: -245, x2: 125, z2: 245, width: 10 },
  { id: 'ave_north', x1: -245, z1: -125, x2: 245, z2: -125, width: 10 },
  { id: 'ave_south', x1: -245, z1: 125, x2: 245, z2: 125, width: 10 },
  { id: 'ring_north', x1: -245, z1: -245, x2: 245, z2: -245, width: 12 },
  { id: 'ring_south', x1: -245, z1: 245, x2: 245, z2: 245, width: 12 },
  { id: 'ring_west', x1: -245, z1: -245, x2: -245, z2: 245, width: 12 },
  { id: 'ring_east', x1: 245, z1: -245, x2: 245, z2: 245, width: 12 }
];

// Edit or add entries here to change surface textures or flatten any coordinate area.
export const SURFACE_ZONES: readonly SurfaceZone[] = [
  {
    id: 'central_plaza',
    labelFa: 'میدان مرکزی',
    labelEn: 'Central Plaza',
    shape: 'circle',
    x: 0,
    z: 0,
    radius: 25,
    surface: 'cobble',
    flattenY: 0.08
  },
  {
    id: 'military_airbase',
    labelFa: 'پایگاه نظامی و فرودگاه',
    labelEn: 'Military Airfield & Outpost',
    shape: 'rect',
    x: 185,
    z: -185,
    width: 78,
    depth: 58,
    surface: 'concrete',
    flattenY: 0.04
  },
  {
    id: 'east_dunes',
    labelFa: 'منطقه شنی شرق',
    labelEn: 'East Sand District',
    shape: 'circle',
    x: 460,
    z: 0,
    radius: 150,
    surface: 'sand',
    flattenY: 0.2
  }
,
  {
    id: 'west_mud_flats',
    labelFa: 'دشت گِلی غرب',
    labelEn: 'West Mud Flats',
    shape: 'circle',
    x: -140,
    z: 110,
    radius: 48,
    surface: 'mud',
    flattenY: 0.14
  },
  {
    id: 'ranch_stable',
    labelFa: 'اصطبل و مزرعه حیوانات',
    labelEn: 'Central Ranch & Stables',
    shape: 'rect',
    x: 51.9,
    z: 25.75,
    width: 22.2,
    depth: 30,
    surface: 'mud',
    flattenY: 0.0
  },
  {
    id: 'ranch_pasture',
    labelFa: 'مرتع اسب‌های اصطبل',
    labelEn: 'Ranch Horse Pasture',
    shape: 'rect',
    x: 74.0,
    z: 25.75,
    width: 22,
    depth: 32,
    surface: 'grass',
    flattenY: 0.0
  },
  {
    id: 'wild_oasis_lake',
    labelFa: 'دریاچه حیات وحش غرب',
    labelEn: 'West Wilderness Oasis',
    shape: 'circle',
    x: -340,
    z: -110,
    radius: 42,
    surface: 'sand',
    flattenY: -1.6
  },
  {
    id: 'wardrobe_boutique',
    labelFa: 'بوتیک و رختکن لباس',
    labelEn: 'Wardrobe Boutique',
    shape: 'rect',
    x: -44.25,
    z: 22.01,
    width: 12,
    depth: 11,
    surface: 'cobble',
    flattenY: 0.02
  },
  {
    id: 'city_zoo',
    labelFa: 'باغ وحش حیات وحش',
    labelEn: 'WildLife City Zoo',
    shape: 'rect',
    x: -60.5,
    z: 74,
    width: 92,
    depth: 76,
    surface: 'grass',
    flattenY: 0.0
  },
  {
    id: 'amusement_park',
    labelFa: 'شهربازی سایلنت‌ورلد',
    labelEn: 'SilentWorld Amusement Park',
    shape: 'rect',
    x: 686,
    z: -583,
    width: 104,
    depth: 96,
    surface: 'cobble',
    flattenY: 34.5
  }
];