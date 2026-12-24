/** The kinds as classes. Each has a look, a voice and its own way of moving; children change only what is different. */
import type { AnimalChanges } from '../design.ts';
import type { AnimalOptions, Creature } from '../creature.ts';
import { Hoofed, Pawed } from '../families.ts';
import './finery.ts';
import { BUFFALO, BULL, CALF, COW, OX, ZEBU, ZEBU_CALF } from './cattle.ts';
import { CAT, KITTEN, LION, LIONESS, TIGER } from './cats.ts';
import { DACHSHUND, DOG, PUPPY, SHEPHERD } from './dogs.ts';
import { AFRICAN_ELEPHANT, ELEPHANT, ELEPHANT_CALF } from './elephant.ts';
import { BACTRIAN, BOAR, CAMEL, DEER, DOE, FAWN, GOAT, KID, PIG, PIGLET, RAM, SHEEP } from './hoofed.ts';
import { BEAR, BLACK_BEAR, LANGUR, MONKEY, MOUSE, RABBIT } from './small.ts';

export class Cow extends Hoofed { static design: AnimalChanges = COW; voice = 'moo'; energy = 0.7; }
export class Zebu extends Cow { static design: AnimalChanges = ZEBU; }
export class Ox extends Zebu { static design: AnimalChanges = OX; }
export class Bull extends Cow { static design: AnimalChanges = BULL; energy = 1; }
export class Buffalo extends Cow { static design: AnimalChanges = BUFFALO; energy = 0.6; }
export class Calf extends Cow { static design: AnimalChanges = CALF; energy = 1.3; }
export class ZebuCalf extends Calf { static design: AnimalChanges = ZEBU_CALF; }

export class Elephant extends Hoofed {
  static design: AnimalChanges = ELEPHANT;
  voice = 'trumpet';
  energy = 0.6;
  gaits: Hoofed['gaits'] = { walk: 'walk', trot: 'amble', canter: 'amble', run: 'amble' };
}
export class AfricanElephant extends Elephant { static design: AnimalChanges = AFRICAN_ELEPHANT; }
export class ElephantCalf extends Elephant { static design: AnimalChanges = ELEPHANT_CALF; energy = 1.2; }

export class Dog extends Pawed { static design: AnimalChanges = DOG; voice = 'bark'; energy = 1.2; }
export class Shepherd extends Dog { static design: AnimalChanges = SHEPHERD; }
export class Dachshund extends Dog { static design: AnimalChanges = DACHSHUND; }
export class Puppy extends Dog { static design: AnimalChanges = PUPPY; energy = 1.5; }

export class Cat extends Pawed { static design: AnimalChanges = CAT; voice = 'meow'; }
export class Kitten extends Cat { static design: AnimalChanges = KITTEN; energy = 1.4; }
export class Tiger extends Cat { static design: AnimalChanges = TIGER; voice = 'roar'; }
export class Lioness extends Tiger { static design: AnimalChanges = LIONESS; }
export class Lion extends Lioness { static design: AnimalChanges = LION; }

export class Goat extends Hoofed { static design: AnimalChanges = GOAT; voice = 'bleat'; }
export class Kid extends Goat { static design: AnimalChanges = KID; energy = 1.5; }
export class Sheep extends Goat { static design: AnimalChanges = SHEEP; energy = 0.8; }
export class Ram extends Sheep { static design: AnimalChanges = RAM; }
export class Deer extends Hoofed {
  static design: AnimalChanges = DEER;
  voice = 'bark';
  gaits: Hoofed['gaits'] = { walk: 'walk', trot: 'trot', canter: 'canter', run: 'bound' };
}
export class Doe extends Deer { static design: AnimalChanges = DOE; }
export class Fawn extends Doe { static design: AnimalChanges = FAWN; energy = 1.4; }
export class Pig extends Hoofed { static design: AnimalChanges = PIG; voice = 'grunt'; }
export class Piglet extends Pig { static design: AnimalChanges = PIGLET; energy = 1.4; }
export class Boar extends Pig { static design: AnimalChanges = BOAR; }
export class Camel extends Hoofed {
  static design: AnimalChanges = CAMEL;
  voice = 'groan';
  energy = 0.7;
  gaits: Hoofed['gaits'] = { walk: 'walk', trot: 'pace', canter: 'pace', run: 'gallop' };
}
export class BactrianCamel extends Camel { static design: AnimalChanges = BACTRIAN; }

export class Bear extends Pawed { static design: AnimalChanges = BEAR; voice = 'growl'; energy = 0.7; }
export class SlothBear extends Bear { static design: AnimalChanges = BLACK_BEAR; }
export class Monkey extends Pawed { static design: AnimalChanges = MONKEY; voice = 'chatter'; energy = 1.4; }
export class Langur extends Monkey { static design: AnimalChanges = LANGUR; }
export class Rabbit extends Pawed {
  static design: AnimalChanges = RABBIT;
  voice = 'squeak';
  energy = 1.3;
  gaits: Pawed['gaits'] = { walk: 'bound', trot: 'bound', canter: 'bound', run: 'bound' };
}
export class Mouse extends Pawed { static design: AnimalChanges = MOUSE; voice = 'squeak'; energy = 1.6; }

type Kind = new (o?: AnimalOptions) => Creature;
export const KINDS: Record<string, Kind> = {
  cow: Cow, zebu: Zebu, ox: Ox, bull: Bull, buffalo: Buffalo, calf: Calf, 'zebu calf': ZebuCalf,
  elephant: Elephant, 'african elephant': AfricanElephant, 'elephant calf': ElephantCalf,
  dog: Dog, shepherd: Shepherd, dachshund: Dachshund, puppy: Puppy, cat: Cat, kitten: Kitten, tiger: Tiger, lioness: Lioness, lion: Lion,
  goat: Goat, kid: Kid, sheep: Sheep, ram: Ram, deer: Deer, doe: Doe, fawn: Fawn, pig: Pig, piglet: Piglet, boar: Boar, camel: Camel, 'bactrian camel': BactrianCamel,
  bear: Bear, 'sloth bear': SlothBear, monkey: Monkey, langur: Langur, rabbit: Rabbit, mouse: Mouse,
};
