import type { WorldSnapshot } from '../../model/world/WorldModel.ts';
import { tickBird } from './WildlifeBirdBehavior.ts';
import { tickDomestic, tickSwimmerOrReptile } from './WildlifeDomesticAndWater.ts';
import { resolvePredatorStrike, tickWildEcosystem } from './WildlifeEcosystem.ts';
import { LAKE_CENTER, type PerchRegistry } from './WildlifePerches.ts';
import type { ManagedAnimal } from './WildlifeTypes.ts';

export { LAKE_CENTER, resolvePredatorStrike };
export type { ManagedAnimal };

export function tickAnimalBehavior(
  c: ManagedAnimal,
  wildList: readonly ManagedAnimal[],
  perches: PerchRegistry,
  snap: WorldSnapshot,
  dt: number,
  onRespawn: (dead: ManagedAnimal) => void
): void {
  if (c.role === 'bird') tickBird(c, perches, wildList, snap, dt);
  else if (c.role === 'swimmer' || c.role === 'amphibian' || c.role === 'reptile') tickSwimmerOrReptile(c, snap, dt);
  else if (c.zone === 'wild') tickWildEcosystem(c, wildList, snap, dt, onRespawn);
  else tickDomestic(c, snap, dt);
}