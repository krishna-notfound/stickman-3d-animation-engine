# Fights

`fight()` moves two actors, `mob()` one against many. Distance, footwork, contact, falling and getting up are done for you. All of it is cartoon and cinema: people fly, tumble and give up; nobody bleeds.

Give both actors a place 1.5 to 3 m apart, facing each other, standing still at the frame `from`. Create everything **once**, like any performance.

## 1. Let it write the fight

```ts
const a = role('athlete', { at: [-1, 0], facing: FACE.right, seed: 1 });
const b = role('thief', { at: [1, 0], facing: FACE.left, seed: 2 });
const f = fight(a, b, { style: 'street', from: 20, seconds: 10, winner: 'a', mood: 'serious', seed: 3 });
```

`style`: `street boxing martial hero mass`. `mood`: `serious comic`. Another `seed` is another fight. The one who lost stays on the ground; `rise: true` lets them get up. Read what was written with `f.script`, change lines, and give them back as `beats`.

## 2. Write the beats yourself

One line is one blow and its answer. `!` is harder, `!!` ends something, `?` is light.

```ts
const f = fight(a, b, { from: 20, beats: [
  'a taunts',
  'a jab > b blocks',
  'b hook > a ducks',
  'a body blow > b fold',
  'b swing > a catches',
  'a uppercut!! > b flies',
  'a dusts hands',
] });
```

| Kind | Words |
|---|---|
| Hands | jab, cross, hook, swing, uppercut, body blow, elbow, slap, headbutt, push |
| Legs | front kick, side kick, round kick, spin kick, flying kick, wall kick (needs a wall), knee, stomp, sweep |
| Throws | shoulder throw, hip throw, spin throw, lift, suplex, tackle |
| Hero | flying punch, mega punch, energy blast, fire |
| It lands | flinch, snap, fold, stagger, spin, dizzy; and to the ground: down, fly, fly far, trip, knees, faint, giveup |
| It does not | block, parry, duck, lean, back, sidestep, hop, roll, catch, flips away |
| Alone | waits, circles, closes in, backs off, feints, taunts, cracks knuckles, adjusts cuff, breathes, dusts hands, cheers, gets up, gets up slowly, springs up, backflip, frontflip |
| Hero, alone | lands, leaps, dashes, hovers, flies over, ground punch |

Without an answer a fitting one is taken. A wrong word stops with the nearest right one. `lands`, `leaps`, `dashes` and `flies over` as the **first** beat are entrances: put the actors 3 to 5 m apart. With `lands` he comes out of the sky, so let `from` be the first frame of the shot.

Against a wall or through a table:

```ts
fight(a, b, { from: 0, place: { walls: [{ at: [3, 0, 0], facing: [-1, 0, 0] }], tables: [{ at: [2.4, 0, 0], height: 0.6 }] },
  beats: ['a front kick!! > b wall', 'b gets up slowly', 'a uppercut!! > b table'] });
```

`facing` points out of the wall. Draw the wall and the table yourself, and break the table on the frame of the `crash` hit.

## Levels: how good somebody is

```ts
const old = role('elder', { at: [-1, 0], facing: FACE.right });                                  // ready people bring their level along
const boy = role('thief', { at: [1, 0], facing: FACE.left, look: fighter('boxing', 'basic') });  // or say it
const f = fight(old, boy, { from: 20, seconds: 14, stakes: 'friendly', seed: 3 });
fight(a, b, { from: 20, seconds: 12, fighters: ['master karate', 'basic'] });                    // for this fight only
ROLES.hero.extend(fighter(['karate', 'boxing'], 'expert')).extend(powers('fire'))                // arts and powers, mixed
```

- **Level:** `beginner basic trained expert master legend godlike`. **Arts:** `street boxing karate taekwondo judo tiger crane monkey drunken ninjutsu parkour capoeira wrestling kushti kalaripayattu`, `'wing chun' 'muay thai' 'krav maga'`; with a weapon in `weapons`: `sword silambam gatka`.
- **How one sees it, in every art:** beginner: arms before the face, falls after his own fist. basic: chin out, wide swings. trained: wide and deep, holds the end of each blow. expert: hops, front hand low, dives under the line and is gone. master: narrow and upright, one hand behind the back, stands still while the other one falls. legend: dangling arms. godlike: both hands behind the back. Give each one still second before the first blow.
- `stakes`: `friendly` (ends with a hand), `serious`, `deadly` (somebody may not get up). Never blood.
- `pattern`: `duel equals lesson calm trap hunt underdog`, `'cat and mouse' 'one blow' 'too strong'`; left out, one is found. The weaker one wins: `winner: 'b', because: 'habit'` (or `pride tired help`).
- `mob(hero, foes, { from: 0, seconds: 14, fighters: { hero: 'expert', foes: ['basic', 'trained'] } })`: he is hit, and can lose. `f.winner` says who won, `f.why` who thought what at each blow.
- Without any of these words a fight is what it always was.
- The words of every art, and who suits whom: `arts.md`. Taking a weapon away: `weapons.md`.
- Copy: `src/examples/OldMaster.tsx`.

## 3. One against many

```ts
const hero = role('hero', { at: [0, 0], facing: 0.3 });
const foes = [-4, 4, -5, 5].map((x, i) => role('thief', { at: [x, -0.4 * i], facing: x < 0 ? FACE.right : FACE.left, seed: i + 2 }));
const f = mob(hero, foes, { from: 0, seconds: 14, seed: 2, finish: 'ground punch' });
```

`finish`: `'ground punch'`, `'last one'`, `'run away'`. `enters: 'lands'` brings him from the sky. Three to six foes read best.

## What comes back

```ts
f.end      // frame when the actors are free again: a.walkTo(..., f.end + 16)
f.hits     // { frame, at, dir, power, kind, by, on, missed } for sparks, dust, sound and camera shake
f.best     // moments for a close shot or slow motion: { frame, from, to, at, why }
f.beats    // what happens when
f.bolts    // energy and fire: at(frame), size(frame), release, arrive
```

Dust, stars, fire and energy are drawn by one line: `<FightEffects of={f} frame={frame} />`. Swords, sticks and bows: `weapons.md`.

Everything is in normal time. Slow motion is applied outside, over `f.best`.

Faces, looks and voice stay with the actor: `a.talk(...)` and `a.face(...)` work during a fight.

## Making it good

- **Film from the side.** The two stand along x and the camera looks along z. Turn it at most 40 degrees. From behind somebody nothing can be read.
- **One idea per beat.** Four to six blows in ten seconds are plenty. Put a still beat before the biggest blow: `waits`, `taunts`, `circles`.
- **Give the hero trouble** before he wins: he goes down once, then the same blow comes again and he ducks it.
- **One clear end:** one `!!`, one flight, then nobody moves for a second.
- Big blows need room: `fly` takes 2 to 3 m, `fly far` 4 to 5 m. Show the whole way.

Look at every blow: `npm run look -- Name 40 60`. Is the fist on the skin at the frame of the hit? Can you see who is winning in a still?

## Own moves

`defineMove(name, { styles, distance, frames, zone, direction, power, kind, answers, perform })` adds a blow, `defineAnswer` a reaction, `defineAct` something done alone, `defineStance` and `defineStyle` a way of fighting. The beat reader and `fight()` know them at once. Copy one from `src/engine/fight/strikes.ts`, and measure it with `node scripts/fight-table.ts "name"`.
