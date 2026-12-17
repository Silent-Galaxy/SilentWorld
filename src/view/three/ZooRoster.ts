import type { createAnimal } from 'procedural-animals';
import { ZOO_AQUARIUM_TANK, ZOO_AVIARY_PERCHES, ZOO_ENCLOSURES, ZOO_FROG_POOL, type ZooEnclosureDef } from '../../model/world/data/ZooLayout.ts';

export type AnimalKind = Extract<Parameters<typeof createAnimal>[0], string>;
export type ProceduralAnimal = Awaited<ReturnType<typeof createAnimal>>;
export type ZooAnimalRole = 'mammal' | 'reptile' | 'swimmer' | 'amphibian' | 'aviary_bird';
export type ZooPersonality = 'curious' | 'playful' | 'sleepy' | 'active' | 'relaxed';

export interface ZooAnimalBlueprint {
  readonly id: string; readonly enclosureId: string; readonly kind: AnimalKind; readonly role: ZooAnimalRole;
  readonly variant?: string; readonly sex: 'male' | 'female'; readonly age: 'adult' | 'juvenile';
  readonly seed: number; readonly tintHex: number; readonly x: number; readonly y: number; readonly z: number;
  readonly heading: number; readonly personality: ZooPersonality; readonly initAction: string; readonly initDelay: number;
}

const BODY_RADIUS: Partial<Record<AnimalKind, number>> = {
  lion: 1.05, bear: 1.05, cheetah: 0.92, deer: 0.88, wolf: 0.78, pig: 0.65, goat: 0.62, fox: 0.56, snake: 0.58, eagle: 0.55, rabbit: 0.36, frog: 0.28, fish: 0.32
};
const FENCE_PAD: Partial<Record<AnimalKind, number>> = {
  lion: 1.55, bear: 1.55, cheetah: 1.45, deer: 1.4, wolf: 1.25, pig: 1.1, goat: 1.05, fox: 1.0, snake: 1.0, eagle: 1.1, rabbit: 0.78, frog: 0.7, fish: 0.95
};

export function getSpeciesBounds(kind: AnimalKind): { readonly radius: number; readonly fencePad: number } {
  return { radius: BODY_RADIUS[kind] ?? 0.75, fencePad: FENCE_PAD[kind] ?? 1.15 };
}

type CoatTuple = readonly [variant: string | undefined, sex: 'male' | 'female', age: 'adult' | 'juvenile', tint: number];

const SPECIES_GROUPS: readonly { enclosureId: string; kind: AnimalKind; role: ZooAnimalRole; actions: readonly string[]; coats: readonly CoatTuple[] }[] = [
  { enclosureId: 'zoo_lions', kind: 'lion', role: 'mammal', actions: ['roar', 'sleep', 'drink', 'walk', 'sit'], coats: [['tawny', 'male', 'adult', 0xffebc2], ['white', 'male', 'adult', 0xffffff], ['tawny', 'female', 'adult', 0xf0c28b], ['tawny', 'male', 'adult', 0xc99c72], ['tawny', 'female', 'juvenile', 0xffe0b5]] },
  { enclosureId: 'zoo_cheetahs', kind: 'cheetah', role: 'mammal', actions: ['run', 'sit', 'drink', 'sleep', 'walk'], coats: [[undefined, 'male', 'adult', 0xffe8ba], [undefined, 'female', 'adult', 0xf5e8d6], [undefined, 'male', 'adult', 0xd9a876], [undefined, 'female', 'adult', 0xc8997c], [undefined, 'female', 'juvenile', 0xe8e2d9]] },
  { enclosureId: 'zoo_deer', kind: 'deer', role: 'mammal', actions: ['eat', 'alert', 'drink', 'sleep', 'walk'], coats: [['summer', 'male', 'adult', 0xffffff], ['winter', 'male', 'adult', 0xffffff], ['summer', 'female', 'adult', 0xf7d6a8], ['winter', 'female', 'adult', 0xebe6dc], ['summer', 'female', 'juvenile', 0xffdfc0]] },
  { enclosureId: 'zoo_aquarium', kind: 'fish', role: 'swimmer', actions: ['swim', 'burst', 'swim', 'swim', 'burst'], coats: [['trout', 'male', 'adult', 0xffffff], ['goldfish', 'female', 'adult', 0xffffff], ['clownfish', 'male', 'adult', 0xffffff], ['bluegill', 'female', 'adult', 0xffffff], ['goldfish', 'male', 'adult', 0xffd28a]] },
  { enclosureId: 'zoo_aquarium', kind: 'frog', role: 'amphibian', actions: ['croak', 'hop', 'blink', 'sleep', 'croak'], coats: [['bullfrog', 'male', 'adult', 0xffffff], ['bullfrog-pale', 'female', 'adult', 0xffffff], ['common-frog', 'male', 'adult', 0xffffff], ['common-frog', 'female', 'adult', 0xd8ea9c], ['bullfrog', 'male', 'juvenile', 0xa6e0cf]] },
  { enclosureId: 'zoo_bears', kind: 'bear', role: 'mammal', actions: ['standup', 'dig', 'drink', 'sleep', 'walk'], coats: [['eurasian', 'male', 'adult', 0xffffff], ['grizzly', 'male', 'adult', 0xffffff], ['coastal', 'female', 'adult', 0xf5d6b0], ['black', 'male', 'adult', 0xffffff], ['coastal', 'female', 'juvenile', 0xd9a075]] },
  { enclosureId: 'zoo_aviary', kind: 'eagle', role: 'aviary_bird', actions: ['perch', 'fly', 'perch', 'drink', 'perch'], coats: [['bald', 'male', 'adult', 0xffffff], ['golden', 'female', 'adult', 0xffffff], ['golden', 'male', 'adult', 0xe8d0a8], ['golden', 'female', 'adult', 0xb8967c], ['bald', 'male', 'juvenile', 0xd0c2b2]] },
  { enclosureId: 'zoo_wolves', kind: 'wolf', role: 'mammal', actions: ['walk', 'sit', 'drink', 'sleep', 'eat'], coats: [['grey', 'male', 'adult', 0xffffff], ['black', 'male', 'adult', 0xffffff], ['pale', 'female', 'adult', 0xffffff], ['tawny', 'female', 'adult', 0xffffff], ['grey', 'female', 'juvenile', 0xc4d0de]] },
  { enclosureId: 'zoo_foxes', kind: 'fox', role: 'mammal', actions: ['pounce', 'listen', 'sleep', 'drink', 'walk'], coats: [['red', 'male', 'adult', 0xffffff], ['cross', 'female', 'adult', 0xffffff], ['silver', 'male', 'adult', 0xffffff], ['urban', 'female', 'adult', 0xffffff], ['silver', 'female', 'juvenile', 0xf6ebe0]] },
  { enclosureId: 'zoo_snakes', kind: 'snake', role: 'reptile', actions: ['coil', 'walk', 'sleep', 'drink', 'coil'], coats: [['corn', 'male', 'adult', 0xffffff], ['rattlesnake', 'female', 'adult', 0xffffff], ['corn', 'female', 'adult', 0xf4c88c], ['rattlesnake', 'male', 'adult', 0xc2cfa6], ['rattlesnake', 'female', 'juvenile', 0xb8a898]] },
  { enclosureId: 'zoo_rabbits', kind: 'rabbit', role: 'mammal', actions: ['binky', 'periscope', 'groom', 'eat', 'hop'], coats: [['wild', 'male', 'adult', 0xffffff], ['fawn', 'female', 'adult', 0xffffff], ['black', 'male', 'adult', 0xffffff], ['white', 'female', 'adult', 0xffffff], ['dutch', 'male', 'juvenile', 0xffffff]] },
  { enclosureId: 'zoo_pigs', kind: 'pig', role: 'mammal', actions: ['wallow', 'root', 'frolic', 'drink', 'sleep'], coats: [['largewhite', 'male', 'adult', 0xffffff], ['duroc', 'female', 'adult', 0xffffff], ['hampshire', 'male', 'adult', 0xffffff], ['berkshire', 'female', 'adult', 0xffffff], ['spotted', 'male', 'juvenile', 0xffffff]] },
  { enclosureId: 'zoo_goats', kind: 'goat', role: 'mammal', actions: ['browse', 'bleat', 'jump', 'drink', 'sleep'], coats: [['saanen', 'female', 'adult', 0xffffff], ['alpine', 'male', 'adult', 0xffffff], ['pied', 'female', 'adult', 0xffffff], ['nubian', 'male', 'adult', 0xffffff], ['boer', 'female', 'juvenile', 0xffffff]] }
];

const PERSONALITIES: readonly ZooPersonality[] = ['curious', 'playful', 'sleepy', 'active', 'relaxed'];

function pushSpawnClear(x: number, z: number, r: number, pad: number, enc: ZooEnclosureDef, placed: readonly { x: number; z: number; r: number }[]): [number, number] {
  for (let pass = 0; pass < 5; pass++) {
    for (const p of placed) {
      const dx = x - p.x; const dz = z - p.z; const minD = r + p.r + 0.35; const d = Math.hypot(dx, dz);
      if (d < minD) { const ang = d > 0.01 ? Math.atan2(dz, dx) : placed.length * 1.9; x = p.x + Math.cos(ang) * minD; z = p.z + Math.sin(ang) * minD; }
    }
    for (const sp of enc.solidSpots) {
      const dx = x - sp.x; const dz = z - sp.z; const minS = sp.r + r + 0.2; const d = Math.hypot(dx, dz);
      if (d < minS) { const inv = 1 / Math.max(0.05, d); x = sp.x + dx * inv * minS; z = sp.z + dz * inv * minS; }
    }
    for (const bx of enc.solidBoxes) {
      const cx = (bx.minX + bx.maxX) * 0.5; const cz = (bx.minZ + bx.maxZ) * 0.5;
      const hw = (bx.maxX - bx.minX) * 0.5 + r + 0.2; const hd = (bx.maxZ - bx.minZ) * 0.5 + r + 0.2;
      const dx = x - cx; const dz = z - cz;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        if (hw - Math.abs(dx) < hd - Math.abs(dz)) x = cx + Math.sign(dx || 1) * hw; else z = cz + Math.sign(dz || 1) * hd;
      }
    }
    x = Math.max(enc.minX + pad, Math.min(enc.maxX - pad, x));
    z = Math.max(enc.minZ + pad, Math.min(enc.maxZ - pad, z));
  }
  return [x, z];
}

function buildZooRoster(): ZooAnimalBlueprint[] {
  const out: ZooAnimalBlueprint[] = [];
  const placedByEnc = new Map<string, { x: number; z: number; r: number }[]>();
  let seq = 0;
  for (const grp of SPECIES_GROUPS) {
    const enc = ZOO_ENCLOSURES.find((e) => e.id === grp.enclosureId)!;
    const { radius, fencePad } = getSpeciesBounds(grp.kind);
    const cx = (enc.minX + enc.maxX) * 0.5; const cz = (enc.minZ + enc.maxZ) * 0.5;
    const rx = Math.max(2.2, (enc.maxX - enc.minX) * 0.28); const rz = Math.max(2.4, (enc.maxZ - enc.minZ) * 0.28);
    const placed = placedByEnc.get(grp.enclosureId) ?? [];
    placedByEnc.set(grp.enclosureId, placed);
    for (let i = 0; i < grp.coats.length; i++) {
      const [variant, sex, age, tintHex] = grp.coats[i];
      const initAction = grp.actions[i % grp.actions.length];
      let x = cx + Math.cos(i * 1.45) * rx; let y = 0.02; let z = cz + Math.sin(i * 1.45) * rz; let heading = i * 1.2;
      if (grp.role === 'swimmer') { x = ZOO_AQUARIUM_TANK.cx - 3.6 + i * 1.8; y = 0.45 + (i % 3) * 0.18; z = ZOO_AQUARIUM_TANK.cz + (i % 2 === 0 ? -1.3 : 1.3); }
      else if (grp.role === 'amphibian') { x = ZOO_FROG_POOL.cx - 3.8 + i * 1.9; y = ZOO_FROG_POOL.waterY + 0.04; z = ZOO_FROG_POOL.cz + (i % 2 === 0 ? -0.9 : 1.0); }
      else if (grp.role === 'aviary_bird') { const p = ZOO_AVIARY_PERCHES[i % ZOO_AVIARY_PERCHES.length]; x = p[0]; y = p[1]; z = p[2]; }
      else {
        if (initAction === 'drink') { x = enc.waterPos[0]; z = enc.waterPos[1]; heading = Math.atan2(enc.waterLookAt[0] - x, enc.waterLookAt[1] - z); }
        else if (initAction === 'eat' || initAction === 'browse' || initAction === 'root') { x = enc.foodPos[0]; z = enc.foodPos[1]; heading = Math.atan2(enc.foodLookAt[0] - x, enc.foodLookAt[1] - z); }
        else if (initAction === 'sleep' || initAction === 'wallow') { x = enc.restPos[0]; z = enc.restPos[1]; }
        [x, z] = pushSpawnClear(x, z, radius, fencePad, enc, placed);
        placed.push({ x, z, r: radius });
      }
      out.push({
        id: `zoo_${grp.kind}_${i}`, enclosureId: grp.enclosureId, kind: grp.kind, role: grp.role,
        variant, sex, age, seed: 1001 + seq, tintHex, x, y, z, heading,
        personality: PERSONALITIES[(seq + i) % PERSONALITIES.length], initAction, initDelay: 0.4 + i * 0.75
      });
      seq++;
    }
  }
  return out;
}

export const ZOO_ANIMALS: readonly ZooAnimalBlueprint[] = buildZooRoster();