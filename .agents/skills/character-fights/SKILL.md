---
name: character-fights
description: Writes cartoon fights for stick characters - 21 arts from boxing and karate to capoeira and Kushti at seven levels from beginner to godlike, superhero, one against many as in Tamil films, swords and 34 other weapons that are worn, drawn and taken away, guns, arrows and thrown knives that hit things and people, ninjas, jousts, cavalry charges and archers on horseback - with exact contact, sparks and dust. Use it whenever people fight, duel, attack, shoot or train, carry a weapon, or the user says "ladai", "fight scene", "maar-dhaad", "talwar", "goli", "ninja", "hero entry", "ghode pe ladai".
---

# Fights

Long guides: `.agents/skills/stick-character/references/fights.md`, `.agents/skills/stick-character/references/arts.md` (arts, levels, the words of each), `.agents/skills/stick-character/references/weapons.md` (also ninjas), `.agents/skills/stick-character/references/shots.md`, `.agents/skills/stick-character/references/mounted.md`.

```ts
const a = role('athlete', { at: [-1, 0], facing: FACE.right, seed: 1 });
const b = role('thief', { at: [1, 0], facing: FACE.left, seed: 2 });
const f = fight(a, b, { style: 'street', from: 20, seconds: 10, winner: 'a', mood: 'comic', seed: 3 });
```

| Wish | Call |
|---|---|
| The engine writes the fight | `fight(a, b, { from: 20, style: 'street' })`, also `boxing martial hero mass sword` |
| You write it | `beats: ['a jab > b blocks', 'b hook > a ducks', 'a uppercut!! > b flies']` |
| Anybody against anybody | `fighters: ['master karate', 'basic street']`, or in the design: `role('grandmother', { look: fighter('wing chun', 'legend') })`: copy `src/examples/OldMaster.tsx` |
| What the fight tells | `stakes: 'friendly'`, `pattern: 'lesson'`; the weaker one wins: `winner: 'b', because: 'habit'` |
| One against many | `mob(hero, foes, { from: 0, seconds: 14, finish: 'ground punch' })` |
| Weapons | `weapons: ['katana', 'talwar']`, draw `<Weapons of={f} frame={frame} />` |
| Take it from him | `'b overhead cut > a takes the sword'`, then `'a hands it back'`: copy `src/examples/SwordTaken.tsx` |
| Hidden attack | `unaware: 'b'`, `'a sneaks up'`, `'a silent takedown'`: copy `src/examples/Shadow.tsx` |
| Worn, drawn, put away | `carry: [{ weapon: 'katana' }]` in the design, `a.draws(20)`, `a.sheathes(90)`; `<Figure>` draws all of it |
| A ninja | `role('ninja')`, `throwsStars`, `vanishes`: copy `src/examples/Ninja.tsx` |
| Shots: gun, bow, knife, stone | `shot({ from: a, to: b, at: 40, part: 'hat' })`, draw `<Shots of={shots} frame={frame} />`: copy `src/examples/QuickDraw.tsx` |
| Sparks, dust, trails | `<FightEffects of={f} frame={frame} />` |
| On horseback | `joust`, `mountedDuel`, `charge`, `archers`, `against`; draw `<Mounted of={m} frame={frame} />` |

1. **A story in three lines:** who wants what, who is in trouble in the middle, how does it end? A fight without a turn is only noise.
2. Stand them 1.5 to 3 m apart, facing each other, still at the frame `from`. Create the fight once.
3. Read `f.script`, change lines, give them back as `beats`.
4. **Levels are told by the body.** Give each one still second first (`a waits`, or the own act of the art), and film from the side.
5. **Look** at the whole, then frame by frame around the best hit (`f.best`): `npm run look -- Name 90 110`. Can one read who hits whom? Is there stillness between the blows?

Use `f.hits` (frame, place, direction, power) for your own camera, sound and effects. Cartoon and cinema: people fly, tumble and give up; nobody bleeds. A line `SCENE CHECK` in the output of `npm run look` names an order that cannot work: repair it.
