# Fights on horseback

One line plans everything: the way of the animals, their speed, when a blow falls, who falls where. Nobody bleeds, no animal is hurt.

```tsx
import { FACE, horse, role } from '../engine';
import { joust, Mounted } from '../engine/fight/mounted';

const gear = ['saddle', 'bridle'];
const white = horse({ coat: 'white', at: [-9, 0], facing: FACE.right, wear: gear });
const black = horse({ coat: 'black', at: [9, 0], facing: FACE.left, wear: gear });
const m = joust({ who: role('knight'), on: white }, { who: role('king'), on: black }, { from: 4, winner: 'a' });
<Mounted of={m} frame={f} />
```

Create it **once** (`usePlay`). Animals stand still at `from`, facing the others. Do not call `ride()`.

| Line | What happens |
|---|---|
| `joust(a, b, { from, winner, passes: 2 })` | Lances. 14 to 20 m apart. The last pass decides |
| `mountedDuel(a, b, { from, blows: 4, winner })` | Swords, circling. 6 to 12 m apart. `how: 'pass'`: at a gallop |
| `charge(riders, foes, { from })` | 1 to 12 riders against people on foot. Start 8 m or more away |
| `against(rider, foe, { from, passes, winner: 'foe' })` | One on foot. `'foe'` pulls them down |
| `archers(riders, foes, { from, arrows: 3 })` | Shoot at a gallop, also backwards. `how: 'stand'` |

A rider is `{ who, on, weapon }`: `'sword' 'sword and shield' 'spear' 'lance' 'mace' 'bow' 'banner'`. Places for a troop: `formation(6, { at: [-10, 0], facing: FACE.right })`.

Camels work like horses. Elephant with `wear: ['howdah']`: `{ who: archer, on: e, weapon: 'bow', drives: false }`, and in front `{ who: driver, on: e, seat: -1, weapon: null }`.

All return the same as `fight()`: `hits`, `best`, `beats`, `end`. Another `seed`: another fight.

## Single acts

```ts
const r = new Rider(hero, h, { weapon: 'sword' });      // h already has its way
blow(r, 60, [4, 1.4, 1], { way: 'down' });              // meets the point on frame 60: down up back thrust
```

`jumpOffAndFight({ who, on }, foe, { at: 60, seconds: 6, winner: 'a' })`, `leapAcross(r, otherHorse, t)`, `pickUp(r, friend, { from })`, `overTheHead(r, t)`, `unhorse(r, t, dir)`.

## If something looks wrong

| You see | Fix |
|---|---|
| "stand ... m apart" | Use the distance of the table |
| Archer's face hidden | Let them ride to the left |
