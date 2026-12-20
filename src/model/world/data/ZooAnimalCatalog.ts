import {
  ZOO_AQUARIUM_TANK,
  ZOO_AVIARY_PERCHES,
  ZOO_ENCLOSURES,
  ZOO_FROG_PALUDARIUM,
  ZOO_LILY_PADS,
  ZOO_REEF_BASIN,
  ZOO_SHELTERS,
  zooGroundHeight,
  type ZooEnclosureDef
} from './ZooLayout.ts';

export type ZooAnimalKind =
  | 'lion' | 'cheetah' | 'deer' | 'shark' | 'fish' | 'bear' | 'eagle' | 'crow'
  | 'wolf' | 'fox' | 'snake' | 'spider' | 'rat' | 'rabbit' | 'pig' | 'boar'
  | 'goat' | 'sheep' | 'cow' | 'frog';

export type ZooAnimalRole = 'mammal' | 'reptile' | 'swimmer' | 'amphibian' | 'aviary_bird';

export type SnakeShapeOverride = {
  readonly length?: number; readonly girth?: number; readonly head?: number; readonly tail?: number;
};

export interface ZooAnimalBlueprint {
  readonly id: string; readonly enclosureId: string; readonly kind: ZooAnimalKind; readonly role: ZooAnimalRole;
  readonly variant?: string; readonly sex: 'male' | 'female'; readonly age: 'adult' | 'juvenile';
  readonly seed: number; readonly x: number; readonly y: number; readonly z: number;
  readonly heading: number; readonly initAction: string; readonly initDelay: number;
  readonly sizeOverride?: number; readonly shapeOverride?: SnakeShapeOverride;
}

export interface ZooSpeciesSpec {
  readonly radius: number; readonly fencePad: number; readonly walkSpd: number;
  readonly runSpd: number; readonly pool: readonly string[];
}

const DEFAULT_SPEC: ZooSpeciesSpec = { radius: 0.75, fencePad: 1.15, walkSpd: 1.8, runSpd: 4.5, pool: ['walk', 'sleep', 'drink', 'eat'] };

const SPECIES_SPECS: Record<ZooAnimalKind, ZooSpeciesSpec> = {
  lion: { radius: 1.05, fencePad: 1.55, walkSpd: 1.8, runSpd: 5.5, pool: ['walk', 'trot', 'roar', 'yawn', 'sleep', 'lie', 'drink', 'eat', 'sit'] },
  cheetah: { radius: 0.92, fencePad: 1.45, walkSpd: 2.1, runSpd: 7.4, pool: ['walk', 'trot', 'run', 'sit', 'drink', 'sleep', 'eat'] },
  bear: { radius: 1.05, fencePad: 1.55, walkSpd: 1.8, runSpd: 4.8, pool: ['walk', 'trot', 'standup', 'dig', 'sniff', 'sleep', 'drink', 'eat', 'sit'] },
  deer: { radius: 0.88, fencePad: 1.4, walkSpd: 1.9, runSpd: 6.4, pool: ['walk', 'trot', 'eat', 'alert', 'stomp', 'sleep', 'drink'] },
  wolf: { radius: 0.78, fencePad: 1.25, walkSpd: 1.9, runSpd: 5.8, pool: ['walk', 'trot', 'sit', 'lie', 'sleep', 'drink', 'eat'] },
  fox: { radius: 0.56, fencePad: 1.0, walkSpd: 1.8, runSpd: 5.4, pool: ['walk', 'trot', 'pounce', 'listen', 'sit', 'sleep', 'drink', 'eat'] },
  rabbit: { radius: 0.36, fencePad: 0.78, walkSpd: 1.5, runSpd: 4.4, pool: ['hop', 'binky', 'periscope', 'groom', 'thump', 'eat', 'drink', 'sleep'] },
  pig: { radius: 0.65, fencePad: 1.1, walkSpd: 1.6, runSpd: 3.6, pool: ['walk', 'wallow', 'root', 'sniff', 'grunt', 'frolic', 'drink', 'sleep'] },
  boar: { radius: 0.72, fencePad: 1.2, walkSpd: 1.7, runSpd: 4.4, pool: ['walk', 'trot', 'eat', 'drink', 'sleep', 'sniff'] },
  goat: { radius: 0.62, fencePad: 1.05, walkSpd: 1.7, runSpd: 4.2, pool: ['walk', 'browse', 'bleat', 'headshake', 'paw', 'drink', 'sleep'] },
  sheep: { radius: 0.62, fencePad: 1.05, walkSpd: 1.6, runSpd: 3.8, pool: ['walk', 'eat', 'drink', 'sleep', 'lie', 'stand'] },
  cow: { radius: 1.02, fencePad: 1.5, walkSpd: 1.5, runSpd: 3.4, pool: ['walk', 'eat', 'drink', 'sleep', 'lie', 'moo', 'chew', 'stand'] },
  snake: { radius: 0.72, fencePad: 1.35, walkSpd: 0.65, runSpd: 0.96, pool: ['walk', 'coil', 'sit', 'lie', 'strike', 'eat', 'jump', 'drink', 'sleep'] },
  spider: { radius: 0.34, fencePad: 0.72, walkSpd: 1.2, runSpd: 2.4, pool: ['walk', 'trot', 'idle', 'sleep'] },
  rat: { radius: 0.24, fencePad: 0.65, walkSpd: 1.4, runSpd: 3.2, pool: ['walk', 'trot', 'groom', 'scurry', 'eat', 'drink', 'sleep'] },
  eagle: { radius: 0.55, fencePad: 1.1, walkSpd: 1.5, runSpd: 7.2, pool: ['perch', 'fly', 'drink'] },
  crow: { radius: 0.35, fencePad: 0.95, walkSpd: 1.4, runSpd: 6.4, pool: ['perch', 'fly', 'drink'] },
  shark: { radius: 1.12, fencePad: 1.85, walkSpd: 2.25, runSpd: 3.2, pool: ['swim', 'burst'] },
  fish: { radius: 0.3, fencePad: 0.75, walkSpd: 1.45, runSpd: 2.75, pool: ['swim', 'burst'] },
  frog: { radius: 0.45, fencePad: 0.62, walkSpd: 1.15, runSpd: 1.85, pool: ['croak', 'blink', 'hop'] }
};

export function getZooSpeciesSpec(kind: ZooAnimalKind): ZooSpeciesSpec {
  return SPECIES_SPECS[kind] ?? DEFAULT_SPEC;
}

type CoatTuple = readonly [variant: string | undefined, sex: 'male' | 'female', age: 'adult' | 'juvenile'];

const GROUPS: readonly { enclosureId: string; kind: ZooAnimalKind; role: ZooAnimalRole; actions: readonly string[]; coats: readonly CoatTuple[] }[] = [
  { enclosureId: 'zoo_lions', kind: 'lion', role: 'mammal', actions: ['roar', 'sleep', 'drink', 'walk', 'sit'], coats: [['tawny', 'male', 'adult'], ['white', 'male', 'adult'], ['tawny', 'female', 'adult'], ['tawny', 'female', 'adult'], ['tawny', 'male', 'adult'], ['tawny', 'female', 'juvenile']] },
  { enclosureId: 'zoo_cheetahs', kind: 'cheetah', role: 'mammal', actions: ['run', 'sit', 'drink', 'sleep', 'walk'], coats: [[undefined, 'male', 'adult'], [undefined, 'female', 'adult'], [undefined, 'male', 'adult'], [undefined, 'female', 'adult'], [undefined, 'female', 'juvenile'], [undefined, 'male', 'juvenile']] },
  { enclosureId: 'zoo_deer', kind: 'deer', role: 'mammal', actions: ['eat', 'alert', 'drink', 'sleep', 'walk'], coats: [['summer', 'male', 'adult'], ['winter', 'male', 'adult'], ['summer', 'female', 'adult'], ['winter', 'female', 'adult'], ['summer', 'male', 'adult'], ['summer', 'female', 'juvenile'], ['winter', 'male', 'juvenile']] },
  { enclosureId: 'zoo_aquarium', kind: 'shark', role: 'swimmer', actions: ['swim', 'burst', 'swim'], coats: [['white', 'male', 'adult'], ['blacktip', 'female', 'adult'], ['white', 'female', 'juvenile']] },
  { enclosureId: 'zoo_aquarium', kind: 'fish', role: 'swimmer', actions: ['swim', 'burst', 'swim'], coats: [
    ['trout', 'male', 'adult'], ['goldfish', 'female', 'adult'], ['clownfish', 'male', 'adult'],
    ['bluegill', 'female', 'adult'], ['clownfish', 'female', 'adult'], ['goldfish', 'male', 'adult']
  ] },
  { enclosureId: 'zoo_aquarium', kind: 'frog', role: 'amphibian', actions: ['croak', 'blink', 'croak'], coats: [
    ['bullfrog', 'male', 'adult'], ['common-frog', 'female', 'adult'], ['bullfrog-pale', 'male', 'adult'],
    ['common-frog', 'male', 'adult'], ['bullfrog', 'female', 'adult'], ['bullfrog-pale', 'female', 'juvenile']
  ] },
  { enclosureId: 'zoo_bears', kind: 'bear', role: 'mammal', actions: ['standup', 'dig', 'drink', 'sleep', 'walk'], coats: [['eurasian', 'male', 'adult'], ['grizzly', 'male', 'adult'], ['coastal', 'female', 'adult'], ['black', 'male', 'adult'], ['coastal', 'female', 'juvenile']] },
  { enclosureId: 'zoo_aviary', kind: 'eagle', role: 'aviary_bird', actions: ['perch', 'fly', 'perch', 'drink', 'perch'], coats: [['bald', 'male', 'adult'], ['golden', 'female', 'adult'], ['golden', 'male', 'adult'], ['bald', 'male', 'juvenile'], ['bald', 'female', 'adult']] },
  { enclosureId: 'zoo_aviary', kind: 'crow', role: 'aviary_bird', actions: ['perch', 'fly', 'perch'], coats: [['hooded', 'male', 'adult'], ['american', 'female', 'adult'], ['carrion', 'male', 'adult']] },
  { enclosureId: 'zoo_wolves', kind: 'wolf', role: 'mammal', actions: ['walk', 'sit', 'drink', 'sleep', 'eat'], coats: [['grey', 'male', 'adult'], ['black', 'male', 'adult'], ['pale', 'female', 'adult'], ['tawny', 'female', 'adult'], ['grey', 'female', 'adult'], ['grey', 'female', 'juvenile'], ['pale', 'male', 'juvenile']] },
  { enclosureId: 'zoo_foxes', kind: 'fox', role: 'mammal', actions: ['pounce', 'listen', 'sleep', 'drink', 'walk'], coats: [['red', 'male', 'adult'], ['cross', 'female', 'adult'], ['silver', 'male', 'adult'], ['urban', 'female', 'adult'], ['silver', 'female', 'juvenile'], ['red', 'male', 'juvenile']] },
  { enclosureId: 'zoo_snakes', kind: 'snake', role: 'reptile', actions: ['coil', 'walk', 'strike', 'drink', 'walk', 'coil'], coats: [
    ['rattlesnake', 'male', 'adult'], ['corn', 'female', 'adult'], ['rattlesnake', 'female', 'adult'], ['corn', 'male', 'adult'],
    ['rattlesnake', 'male', 'adult'], ['corn', 'female', 'adult'], ['rattlesnake', 'female', 'adult'], ['corn', 'male', 'adult'],
    ['rattlesnake', 'male', 'adult'], ['corn', 'female', 'adult']
  ] },
  { enclosureId: 'zoo_snakes', kind: 'spider', role: 'mammal', actions: ['walk', 'idle', 'sleep'], coats: [['tarantula', 'female', 'adult'], ['wolf', 'male', 'adult']] },
  { enclosureId: 'zoo_snakes', kind: 'rat', role: 'mammal', actions: ['scurry', 'groom', 'eat'], coats: [['hooded', 'male', 'adult'], ['albino', 'female', 'adult']] },
  { enclosureId: 'zoo_rabbits', kind: 'rabbit', role: 'mammal', actions: ['binky', 'periscope', 'groom', 'eat', 'hop'], coats: [['wild', 'male', 'adult'], ['fawn', 'female', 'adult'], ['black', 'male', 'adult'], ['white', 'female', 'adult'], ['dutch', 'male', 'juvenile'], ['wild', 'female', 'adult'], ['fawn', 'male', 'adult'], ['white', 'male', 'juvenile']] },
  { enclosureId: 'zoo_pigs', kind: 'pig', role: 'mammal', actions: ['wallow', 'root', 'frolic', 'drink', 'sleep'], coats: [['largewhite', 'male', 'adult'], ['duroc', 'female', 'adult'], ['hampshire', 'male', 'adult'], ['berkshire', 'female', 'adult'], ['spotted', 'male', 'juvenile']] },
  { enclosureId: 'zoo_pigs', kind: 'boar', role: 'mammal', actions: ['walk', 'eat', 'sleep'], coats: [['adult', 'male', 'adult'], ['adult', 'female', 'adult']] },
  { enclosureId: 'zoo_goats', kind: 'goat', role: 'mammal', actions: ['browse', 'bleat', 'drink', 'sleep'], coats: [['saanen', 'female', 'adult'], ['alpine', 'male', 'adult'], ['pied', 'female', 'adult'], ['boer', 'female', 'juvenile']] },
  { enclosureId: 'zoo_goats', kind: 'sheep', role: 'mammal', actions: ['eat', 'walk', 'lie'], coats: [['merino', 'female', 'adult'], ['suffolk', 'male', 'juvenile']] },
  { enclosureId: 'zoo_goats', kind: 'cow', role: 'mammal', actions: ['eat', 'moo', 'drink', 'lie'], coats: [['holstein', 'female', 'adult'], ['highland', 'male', 'adult']] }
];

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
    const sh = ZOO_SHELTERS[enc.id];
    if (sh && sh.cy < 1) {
      const hw = sh.w * 0.5 + r + 0.35; const hd = sh.d * 0.5 + r + 0.35;
      const dx = x - sh.cx; const dz = z - sh.cz;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        if (hw - Math.abs(dx) < hd - Math.abs(dz)) x = sh.cx + Math.sign(dx || 1) * hw; else z = sh.cz + Math.sign(dz || 1) * hd;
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
  let seq = 0; let birdIdx = 0;
  for (const grp of GROUPS) {
    const enc = ZOO_ENCLOSURES.find((e) => e.id === grp.enclosureId)!;
    const { radius, fencePad } = getZooSpeciesSpec(grp.kind);
    const cx = (enc.minX + enc.maxX) * 0.5; const cz = (enc.minZ + enc.maxZ) * 0.5;
    const rx = Math.max(2.2, (enc.maxX - enc.minX) * 0.28); const rz = Math.max(2.4, (enc.maxZ - enc.minZ) * 0.28);
    const placed = placedByEnc.get(grp.enclosureId) ?? [];
    placedByEnc.set(grp.enclosureId, placed);
    for (let i = 0; i < grp.coats.length; i++) {
      const [variant, sex, age] = grp.coats[i];
      const initAction = grp.actions[i % grp.actions.length];
      let x = cx + Math.cos(i * 1.45) * rx; let y = 0.02; let z = cz + Math.sin(i * 1.45) * rz; let heading = i * 1.2;
      if (grp.role === 'swimmer') {
        if (grp.kind === 'shark') {
          x = ZOO_AQUARIUM_TANK.cx - 5.4 + i * 3.6; y = 0.78 + (i % 2) * 0.65; z = ZOO_AQUARIUM_TANK.cz + (i % 2 === 0 ? -1.8 : 1.8);
        } else if (i >= 4) {
          const li = i - 4;
          x = ZOO_REEF_BASIN.cx - 2.2 + li * 2.2; y = 0.44; z = ZOO_REEF_BASIN.cz + (li % 2 === 0 ? -1.2 : 1.2);
        } else {
          x = ZOO_AQUARIUM_TANK.cx - 5.4 + i * 3.6; y = 0.95 + (i % 2) * 0.5; z = ZOO_AQUARIUM_TANK.cz + (i % 2 === 0 ? -2.1 : 2.1);
        }
      } else if (grp.role === 'amphibian') {
        if (i < ZOO_LILY_PADS.length) { const p = ZOO_LILY_PADS[i]; x = p[0]; z = p[1]; }
        else { const si = i - ZOO_LILY_PADS.length; x = ZOO_FROG_PALUDARIUM.cx - 2.6 + si * 1.7; z = 56.1 + (si % 2) * 0.75; }
        y = zooGroundHeight(x, z);
      } else if (grp.role === 'aviary_bird') {
        const p = ZOO_AVIARY_PERCHES[birdIdx % ZOO_AVIARY_PERCHES.length];
        birdIdx++; x = p[0]; y = p[1]; z = p[2];
      } else {
        if (initAction === 'drink') { x = enc.waterPos[0]; z = enc.waterPos[1]; heading = Math.atan2(enc.waterLookAt[0] - x, enc.waterLookAt[1] - z); }
        else if (initAction === 'eat' || initAction === 'browse' || initAction === 'root') { x = enc.foodPos[0]; z = enc.foodPos[1]; heading = Math.atan2(enc.foodLookAt[0] - x, enc.foodLookAt[1] - z); }
        else if (initAction === 'sleep' || initAction === 'wallow') { x = enc.restPos[0]; z = enc.restPos[1]; }
        [x, z] = pushSpawnClear(x, z, radius, fencePad, enc, placed);
        placed.push({ x, z, r: radius });
      }
      const snakeType = i % 4;
      const sharedSeed = 1001 + grp.kind.charCodeAt(0) * 17 + grp.kind.length * 7 + (grp.kind === 'snake' ? snakeType : i % 2);
      const sizeOverride = grp.kind === 'frog' ? (age === 'juvenile' ? 1.9 : 2.8)
        : grp.kind === 'snake' ? (snakeType === 0 ? 2.45 : snakeType === 1 ? 2.3 : snakeType === 2 ? 2.2 : 2.15)
        : grp.kind === 'fish' ? (1.65 + (i % 3) * 0.25)
        : grp.kind === 'shark' ? 1.22 : undefined;
      const shapeOverride: SnakeShapeOverride | undefined = grp.kind === 'snake'
        ? (snakeType === 0 ? { length: 2.2, girth: 3.0, head: 2.0, tail: 1.0 }
          : snakeType === 1 ? { length: 2.25, girth: 2.85, head: 1.95, tail: 1.0 }
          : snakeType === 2 ? { length: 1.75, girth: 3.35, head: 2.1, tail: 1.0 }
          : { length: 2.05, girth: 3.05, head: 2.0, tail: 1.0 })
        : undefined;
      out.push({ id: `zoo_${grp.kind}_${i}`, enclosureId: grp.enclosureId, kind: grp.kind, role: grp.role, variant, sex, age, seed: sharedSeed, x, y, z, heading, initAction, initDelay: 0.4 + i * 0.65, sizeOverride, shapeOverride });
      seq++;
    }
  }
  return out;
}

export const ZOO_ANIMALS: readonly ZooAnimalBlueprint[] = buildZooRoster();