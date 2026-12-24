---
name: character-fights
description: Writes cartoon fights for stick characters - street, boxing, martial arts, superhero, one against many as in Tamil films, swords and 20 other weapons, jousts, cavalry charges and archers on horseback - with exact contact, sparks and dust. Use it whenever people fight, duel, attack or train, or the user says "ladai", "fight scene", "maar-dhaad", "talwar", "hero entry", "ghode pe ladai".
---

# Fights

Long guides: `.claude/skills/stick-character/references/fights.md`, `.claude/skills/stick-character/references/weapons.md`, `.claude/skills/stick-character/references/mounted.md`.

```ts
const a = role('athlete', { at: [-1, 0], facing: FACE.right, seed: 1 });
const b = role('thief', { at: [1, 0], facing: FACE.left, seed: 2 });
const f = fight(a, b, { style: 'street', from: 20, seconds: 10, winner: 'a', mood: 'comic', seed: 3 });
```

| Wish | Call |
|---|---|
| The engine writes the fight | `fight(a, b, { style: 'street' })`, also `boxing martial hero mass sword` |
| You write it | `beats: ['a jab > b blocks', 'b hook > a ducks', 'a uppercut!! > b flies']` |
| One against many | `mob(hero, foes, { from: 0, seconds: 14, finish: 'ground punch' })` |
| Weapons | `weapons: ['katana', 'talwar']`, draw `<Weapons of={f} frame={frame} />` |
| Sparks, dust, trails | `<FightEffects of={f} frame={frame} />` |
| On horseback | `joust`, `mountedDuel`, `charge`, `archers`, `against`; draw `<Mounted of={m} frame={frame} />` |

1. **A story in three lines:** who wants what, who is in trouble in the middle, how does it end? A fight without a turn is only noise.
2. Stand them 1.5 to 3 m apart, facing each other, still at the frame `from`. Create the fight once.
3. Read `f.script`, change lines, give them back as `beats`.
4. **Look** at the whole, then frame by frame around the best hit (`f.best`): `npm run look -- Name 90 110`. Can one read who hits whom? Is there stillness between the blows?

Use `f.hits` (frame, place, direction, power) for your own camera, sound and effects. Cartoon and cinema: people fly, tumble and give up; nobody bleeds.
