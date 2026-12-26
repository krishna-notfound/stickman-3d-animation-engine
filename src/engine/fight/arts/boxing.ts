/** Boxing: only the hands, short combinations, the head is never where it was. The shortest full example of an art: copy this file. The blows are in `boxer.ts`. */
import { defineArt } from '../skill/arts.ts';
import './boxer.ts';

defineArt('boxing', {
  words: ['boxer', 'box', 'mukkebaazi', 'western boxing', 'pugilist'],
  about: 'Only the hands: quick rows of blows out of the hip from behind a high guard, head and feet always moving',
  stance: 'pugilist',
  moves: { 'snap jab': 3, 'straight right': 1.8, 'lead hook': 1.6, 'liver hook': 1.1, 'short uppercut': 0.8, 'overhand right': 0.5, flurry: 0.4 },
  answers: { slip: 3, weave: 3, 'shoulder roll': 1.2, block: 1.6, lean: 1.2, duck: 0.6, parry: 0.8, back: 0.8 },
  combos: [['snap jab', 'straight right'], ['snap jab', 'snap jab', 'straight right'], ['snap jab', 'straight right', 'lead hook'], ['straight right', 'lead hook', 'straight right'], ['liver hook', 'lead hook'], ['snap jab', 'liver hook', 'short uppercut'], ['lead hook', 'straight right'], ['snap jab', 'overhand right']],
  finishes: ['short uppercut', 'lead hook', 'overhand right', 'straight right'],
  distance: 1.4, rest: [8, 18], circles: 0.75,
  acts: { opens: ['touches gloves', 'bobs'], between: ['dances', 'bobs', 'circles'], teases: ['shows the chin'], wins: ['bobs', 'cheers'] },
  // Nobody taught him to look after his legs.
  weak: { legs: 1.7, kick: 1.3, throw: 1.4, punch: 0.75, far: 1.2 },
});
