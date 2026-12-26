# Weapons and effects

Things worn, drawn and fought with, on top of `fights.md`. Guns, thrown knives and marks that stay: `shots.md`. Nobody is ever cut: blades meet blades, shields and sticks. Somebody loses the sword, falls, or gives up.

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
| Blades | sword, talwar, katana, wakizashi (short), nodachi (very long), ninja sword, dagger |
| Shields | `'sword and shield'`, `'sword and long shield'` |
| Long | staff, spear, broom |
| Heavy | mace (gada), axe, frying pan, bottle |
| Far | bow, whip, throwing star; pistol, revolver, rifle, shotgun, machine gun, crossbow (these shoot with `shot()`, see `shots.md`) |
| At hand | stick, umbrella, chair, bucket, bench, ladder |
| India | bamboo staff, gatka stick, small shield (`'gatka stick and small shield'`), urumi (the flexible sword; it never touches anybody) |

Colours: `{ main: 'katana', color: '#8e2f2b' }`. A sword begins in its sheath and is drawn by itself. Who does not wear it in the design gets one for this fight: `worn`: `belt back hand`.

## Worn on the body: `carry`

**Whoever owns a sword wears it.** Write it in the design. `<Figure>` draws scabbard, strap and weapon by itself, outside of the clothes, in both styles, in the hand too. Never put a sword on a back by hand.

```tsx
const ken = actor({ look: ROLES.warrior.extend({ carry: [{ weapon: 'katana' }, { weapon: 'wakizashi' }] }), at: [-1.3, 0], facing: FACE.right });
const drawn = ken.draws(20);                                       // { grab, free, end }: out along the scabbard, then held ready
const away = ken.sheathes(drawn.end + 40, { as: 'master' });       // { found, in, end }: the last piece slowly
fight(ken, foe, { from: away.end + 4, weapons: ['katana', 'talwar'], beats: ['a draws', 'a cut > b parry', 'a sheathes'] });   // the same sword
```

| `at` | For |
|---|---|
| `back` | swords, axe, staff, spear, bow, rifle; two swords cross each other |
| `hip` | swords; a second one lies beside it |
| `belt` `low back` `boot` | short blades |
| `thigh` `pouch` | pistol and revolver; throwing stars |

Leave `at` out and the usual place is taken. More for each entry: `color accent cover strap hand: 'L' size empty`. For `draws`: `{ weapon: 'wakizashi', speed: 'fast', hold: 'low' }`; `speed`: `fast normal slow`; `hold`: `ready low high out back`, later `wields(t, 'low')`. All of it works while walking and running. Film a draw from the front or half from the side. A staff or spear held `ready` before a long robe goes into the cloth: take `hold: 'out'` there.

## Ninjas

`role('ninja')`, `'blue ninja'`, `'winter ninja'`, `'ninja leader'`: a sword on the back, stars in the pouch. Copy `src/examples/Ninja.tsx`.

```ts
const there = shinobi.walkTo([0, 0], 0, { style: 'ninja run' });        // also 'prowl', and 'edge walk' on a ridge or beam
const stars = shinobi.throwsStars([1.6, 1.1, -0.5], there + 8, { count: 3 });   // stick in what stands there: { release, hit } for each
const gone = shinobi.vanishes(stars[2].hit + 20);                       // the burst of smoke; nobody is there afterwards
shinobi.appears(gone + 60);                                             // out of a new one
```

`jumpTo([x, z], t, { quiet: true })` lands without a sound, one hand on the ground.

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

## Taking a weapon away

```ts
const taken = fight(a, b, { from: 4, weapons: [null, 'sword'], beats: ['b overhead cut > a takes the sword', 'a threatens', 'a hands it back'] });
```

| Beat | Against |
|---|---|
| `b overhead cut > a takes the knife`, `b thrust > a knocks the knife down` | dagger |
| `b overhead cut > a takes the sword` | sword, katana, stick, mace from above |
| `b middle cut > a strips the stick` | stick, umbrella |
| `a tugs the staff away` | staff, broom |
| `a kicks it out of the hand`, `a front kick > b disarmed` | nearly everything |

Then: `a threatens`, `a strikes with the flat side`, `a throws it away`, `a hands it back`. A wrong pair stops and says why; bodies that do not fit (an adult under the arm of a child) become another way or a sidestep. One beat for the taking, one for what he does with it: the empty hand is the joke. Copy `src/examples/SwordTaken.tsx`.

One against many with empty hands: `mob(hero, foes, { from: 0, seconds: 16, steals: 0.9, weapons: { foes: ['sword', 'stick', 'dagger'] } })`: he takes one, strikes twice, throws it at the next. Things of the place: `a finds a bucket` (bench, ladder, chair, broom, frying pan, bottle).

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
