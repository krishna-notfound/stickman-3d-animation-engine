# Weapons and effects

Fights with things in the hand, on top of `fights.md`. Nobody is ever cut: blades meet blades, shields and sticks. Somebody loses the sword, falls, or gives up.

## Copy this

```tsx
const { a, b, duel } = usePlay(() => {
  const a = role('warrior', { at: [-1.3, 0], facing: FACE.right, seed: 1 });
  const b = role('viking', { at: [1.3, 0], facing: FACE.left, seed: 2 });
  const duel = fight(a, b, { from: 4, weapons: ['katana', 'talwar'], beats: [
    'a circles', 'b spins it',
    'b cut > a parry', 'b overhead cut > a parry', 'b middle cut > a duck',
    'b bind',                         // blades lock, faces close, a is pushed away
    'b rising cut!! > a disarmed',    // the sword flies and sticks in the ground
    'b low cut > a hop',
    'a finds a stick',
    'a cut > b parry', 'a rising cut!! > b disarmed',
    'a threatens', 'b gives up',
  ] });
  return { a, b, duel };
});
<Figure actor={a} frame={f} /> <Figure actor={b} frame={f} />
<Weapons of={duel} frame={f} />
<FightEffects of={duel} frame={f} />
```

**`<Weapons>` draws the swords. Without it the hands are empty.** `<FightEffects>` draws trails, sparks, dust, impact stars, fire and energy.

Or let it write the fight: `fight(a, b, { style: 'sword', weapons: ['sword', 'sword and shield'], from: 4, seconds: 20, winner: 'a', seed: 3 })`. From 17 seconds on, the winner loses the sword in the middle and goes on with a stick.

## Weapons

| Kind | Names |
|---|---|
| Blades | sword, talwar, katana, dagger |
| Shields | `'sword and shield'`, `'sword and long shield'` |
| Long | staff, spear, broom |
| Heavy | mace (gada), axe, frying pan, bottle |
| Far | bow, whip |
| At hand | stick, umbrella, chair |

Colours and place: `{ main: 'katana', worn: 'back', color: '#8e2f2b' }`. `worn`: `belt back hand`. A sword begins in its sheath and is drawn by itself.

## Words for beats

| With | Moves |
|---|---|
| Sword, dagger, axe, mace, stick, umbrella | cut, backhand cut, overhead cut, middle cut, middle backhand, rising cut, rising backhand, low cut, thrust, spinning cut |
| Sword or staff | bind |
| Staff, spear, broom, chair | staff swing, staff backswing, staff overhead, staff sweep, spear thrust, whirling staff |
| Mace, axe, pan, staff | mace swing (not staff), smash (breaks what is on the ground) |
| Bow | shoot |
| Whip | whip crack, whip pull (takes the sword away) |
| Anything sharp or heavy | throw it |

- Answers: `parry`, `block` (with a shield), `duck`, `hop` (over low cuts), `back`, `sidestep`, `stagger`, `down`, `disarmed`.
- Alone: draws, sheathes, spins it, salutes, high guard, low guard, back guard, middle guard, rests it on the shoulder, leans on it, changes hands, throws and catches it, picks it up, finds a stick (umbrella, broom, frying pan, bottle, staff, sword), threatens.

Blunt things may land on a body: `'a staff swing > b fly'`. A sharp blade meets the other weapon first; without one, the other person only jumps back.

## One against many

```ts
const brawl = mob(hero, foes, { from: 0, seconds: 16, seed: 2, weapons: { hero: 'staff', foes: ['talwar', 'stick', 'axe'] } });
```

`<Weapons of={brawl} />` and `<FightEffects of={brawl} />` work the same. With a staff he stops two at once over his head.

## Effects alone

They work for every fight, also with fists: `<FightEffects of={fight} frame={f} amount={0.7} />`. Only a part of them: `hits={fight.hits}` or `bolts={fight.bolts}` instead of `of`. Colours: `colors={{ dust: '#d8c3a0', spark: '#ffd24a' }}`. Uneven ground: `ground={(x, z) => height}`.

## Data

`fight.arms` is the list of weapons: `at(frame)` gives the grip, the way to the tip and the edge, `tip(frame)` the tip, `trail(frame)` where it has just been. `fight.hits` has the kinds `clash`, `block`, `blade`, `shot`, `slam` and `crash`. `fight.best` says which moments deserve a close shot.

## Making it good

- **Film from the side**, and near for the bind.
- Two or three quick cuts, then stillness. Not ten cuts in a row.
- Answer high cuts with `parry`, low ones with `hop`, wide ones with `duck`.
- Archers need 4 to 6 m between the two. Others begin 2 to 3 m apart.
- Look at every clash: `npm run look -- Name 78 86`. Do the blades cross where the sparks are?

## An own weapon

```ts
defineWeapon('ladle', { as: 'mace', long: 0.45, end: 0.1, blunt: true, color: '#c9d3df',
  sculpt: (s, c) => { s.tube([[0, -0.09, 0], [0, 0.34, 0]], 0.012, { color: c.color }); s.ball([0.02, 0.4, 0], [0.06, 0.045, 0.06], { color: c.color, shine: 0.8 }); } });
```

The grip is at 0, the tip points up, the edge looks to +X, in metres. `as` chooses the moves: `sword dagger staff spear mace whip bow shield`. Its size on the picture must be the size you write.
