import type { SpawnBlueprint } from './WildlifeTypes.ts';

export const ANIMAL_ROSTER: readonly SpawnBlueprint[] = [
  { id: 'crow_plaza_1', zone: 'plaza', role: 'bird', kind: 'crow', variant: 'hooded', seed: 41, x: -30.5, z: -30.5, radius: 75 },
  { id: 'crow_plaza_2', zone: 'plaza', role: 'bird', kind: 'crow', variant: 'american', seed: 43, x: 30.5, z: -30.5, radius: 75 },
  { id: 'crow_plaza_3', zone: 'plaza', role: 'bird', kind: 'crow', variant: 'carrion', seed: 47, x: 30.5, z: 30.5, radius: 75 },
  { id: 'eagle_city_1', zone: 'sky', role: 'bird', kind: 'eagle', variant: 'golden', seed: 61, x: 30.5, z: -30.5, radius: 140, tallPerch: true },
  { id: 'eagle_wild_1', zone: 'sky', role: 'bird', kind: 'eagle', variant: 'bald', seed: 63, x: -310.0, z: -90.0, radius: 140, tallPerch: true },

  { id: 'st_horse_1', zone: 'stable', role: 'domestic', kind: 'horse', variant: 'bay', seed: 101, x: 53.6, z: 20.6, radius: 1.2 },
  { id: 'st_goat_1', zone: 'stable', role: 'domestic', kind: 'goat', variant: 'alpine', seed: 107, x: 42.4, z: 21.4, radius: 3.2 },
  { id: 'st_sheep_1', zone: 'stable', role: 'domestic', kind: 'sheep', variant: 'merino', seed: 109, x: 45.2, z: 29.4, radius: 3.4 },
  { id: 'st_dog_1', zone: 'stable', role: 'domestic', kind: 'dog', variant: 'shepherd', seed: 113, x: 38.8, z: 25.65, radius: 3.2 },
  { id: 'st_cat_1', zone: 'stable', role: 'domestic', kind: 'cat', variant: 'calico', seed: 117, x: 49.0, z: 20.2, radius: 2.2 },
  { id: 'st_chick_1', zone: 'stable', role: 'bird', kind: 'chicken', variant: 'red', seed: 121, x: 46.2, z: 26.8, radius: 2.6 },

  { id: 'wild_fish_1', zone: 'wild', role: 'swimmer', kind: 'fish', variant: 'trout', seed: 201, x: -332, z: -108, radius: 22 },
  { id: 'wild_frog_1', zone: 'wild', role: 'amphibian', kind: 'frog', variant: 'bullfrog', seed: 207, x: -292, z: -109, radius: 6 },
  { id: 'wild_deer_1', zone: 'wild', role: 'prey', kind: 'deer', variant: 'summer', seed: 211, x: -286, z: -104, radius: 36, initThirst: 68 },
  { id: 'wild_deer_2', zone: 'wild', role: 'prey', kind: 'deer', variant: 'summer', age: 'juvenile', seed: 215, x: -290, z: -98, radius: 30 },
  { id: 'wild_boar_1', zone: 'wild', role: 'prey', kind: 'boar', variant: 'adult', seed: 216, x: -342, z: -56, radius: 32, initThirst: 60 },
  { id: 'wild_rabbit_1', zone: 'wild', role: 'prey', kind: 'rabbit', variant: 'wild', seed: 217, x: -338, z: -60, radius: 26 },
  { id: 'wild_rabbit_2', zone: 'wild', role: 'prey', kind: 'rabbit', variant: 'fawn', seed: 219, x: -388, z: -84, radius: 26 },
  { id: 'wild_wolf_1', zone: 'wild', role: 'predator', kind: 'wolf', variant: 'grey', seed: 221, x: -298, z: -158, radius: 42, initHunger: 56 },
  { id: 'wild_wolf_2', zone: 'wild', role: 'predator', kind: 'wolf', variant: 'black', seed: 222, x: -306, z: -162, radius: 42, initThirst: 62 },
  { id: 'wild_lion_1', zone: 'wild', role: 'predator', kind: 'lion', variant: 'tawny', seed: 223, x: -386, z: -66, radius: 46, initHunger: 62 },
  { id: 'wild_fox_1', zone: 'wild', role: 'predator', kind: 'fox', variant: 'red', seed: 225, x: -355, z: -64, radius: 36, initHunger: 52 },
  { id: 'wild_bear_1', zone: 'wild', role: 'predator', kind: 'bear', variant: 'eurasian', seed: 227, x: -336, z: -164, radius: 38, initThirst: 65 },
  { id: 'wild_snake_1', zone: 'wild', role: 'reptile', kind: 'snake', variant: 'rattlesnake', seed: 231, x: -302, z: -78, radius: 14 }
];