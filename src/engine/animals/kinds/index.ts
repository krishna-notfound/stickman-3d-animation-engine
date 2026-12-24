/** Every kind of animal as a class, and `animal('cow')` to get one by name. */
import type { AnimalOptions, Creature } from '../creature.ts';
import { nearest } from '../../custom.ts';
import * as K from './classes.ts';
import { Donkey, Horse, Mule } from './horse.ts';
import { BIRDS } from './birds.ts';
import { LEGLESS } from './legless.ts';
import { MORE_BIRDS } from './more-birds.ts';

export * from './classes.ts';
export * from './cattle.ts';
export * from './elephant.ts';
export * from './dogs.ts';
export * from './cats.ts';
export * from './hoofed.ts';
export * from './small.ts';
export * from './birds.ts';
export * from './more-birds.ts';
export * from './legless.ts';
export * from './coats.ts';
export { bell as bellShape, horns, locks, plate, tuft, through as lineThrough } from './bits.ts';
export { yokeAt } from './finery.ts';

type Kind = new (o?: AnimalOptions) => Creature;
const OURS = { horse: Horse, donkey: Donkey, mule: Mule, ...K.KINDS, ...BIRDS, ...MORE_BIRDS, ...LEGLESS };
/** The names we know, each with its class: so the editor sees that a dog can `bark` and an ox can `lieDown`. */
export type AnimalName = keyof typeof OURS;
/** All kinds by name. Add your own with `defineAnimal`. */
export const ANIMALS: Record<string, Kind> = { ...OURS } as Record<string, Kind>;
export const defineAnimal = (name: string, kind: Kind): string => ((ANIMALS[name] = kind), name);
/** An animal by name: `animal('buffalo', { at: [1, 0], wear: ['bell'] })`. */
export function animal<N extends AnimalName>(name: N, o?: AnimalOptions): InstanceType<(typeof OURS)[N]>;
export function animal(name: string, o?: AnimalOptions): Creature;
export function animal(name: string, o: AnimalOptions = {}): Creature {
  const C = ANIMALS[name];
  if (C) return new C(o);
  const near = nearest(name, Object.keys(ANIMALS));
  throw new Error(`There is no animal "${name}".${near ? ` Did you mean "${near}"?` : ''} Use one of: ${Object.keys(ANIMALS).join(', ')}. Or make your own with defineAnimal('${name}', class).`);
}
