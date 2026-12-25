# Shots and hits

A gun, a bow, a thrown knife, a stone, an axe on a fence: something flies, **something answers, and a mark stays.** Nobody bleeds, nobody has a wound.

## Copy this

```tsx
const { sheriff, thief, seller, door, fire } = usePlay(() => {
  const sheriff = actor({ look: ROLES.cowboy.extend({ carry: [{ weapon: 'revolver' }] }), at: [-2.3, 0], facing: FACE.right });
  const thief = role('thief', { at: [2.2, 0], facing: FACE.left, seed: 2 });
  const seller = role('shopkeeper', { at: [-0.5, -1.4], seed: 3 });
  const door = target({ stuff: 'metal', box: [0.9, 1.8, 0.04], on: [1, 0, -0.9], turn: -0.6 });
  const first = shot({ from: sheriff, to: door, at: 40, times: 3, every: 12, spread: 0.3 });
  const second = shot({ from: sheriff, to: thief, at: first.last + 40, part: 'shoulder', answer: 'kneel' });
  scare({ seller }, first);                          // everybody else ducks, looks, takes cover
  sheriff.sheathes(second.last + 30);                // back into the holster
  return { sheriff, thief, seller, door, fire: [first, second] };
});
<Figure actor={sheriff} frame={f} /> <Figure actor={thief} frame={f} /> <Figure actor={seller} frame={f} />
<Struck of={door} frame={f} />
<Shots of={fire} frame={f} />
```

A whole scene: `src/examples/QuickDraw.tsx`. `<Shots>` draws gun, flash, bullet, smoke, hit and marks; `<Struck>` draws the thing that is hit. **Without `<Shots>` nothing is seen.**

`at` is the frame of the shot. The arm goes up 16 frames before and comes down 20 after. Turn the one who shoots to the target first. A shot gives back `hit last end`: first hit, last hit, and when the person is free again (their face rests 6 frames later).

## What shoots

`pistol revolver rifle shotgun machine gun plane gun`, and `bow crossbow star knife stone`: `gun: 'rifle'`. Machine gun: `times: 20, every: 2`. Without a person: `from: [x, y, z]` or `from: (f) => [x, y, z]`. Left hand `side: 'L'`, both hands `both: true`, a quick draw `raise: 6`.

**Worn guns:** who has one in `carry` (`weapons.md`) draws this very gun; leave `gun` out, and 32 frames before the shot, 52 with a rifle on the back. `sheathes()` not earlier than 20 frames after the last shot. The same for `star` from the pouch, `knife` (the worn dagger) and `bow`.

## What is hit

`metal steel wood stone brick plaster glass earth sand snow water cloth leaves grass tyre barrel pipe lamp armour`; words such as `car`, `fence` and `window` work too.

| Wish | Write |
|---|---|
| Only a point | `shot({ from: a, to: [2, 0, 1], on: 'sand', at: 40 })`; a wall that stands askew needs `normal: [x, y, z]` |
| Your own model | `<Struck of={door} frame={f}><MyDoor /></Struck>`, built round its middle. It is measured, the mark lies on it |
| A thing that moves | `target({ stuff: 'car', box: [2, 1, 1], move: (f) => ({ at: [f * 0.1, 0.5, 0] }) })`: the marks go along |
| Another place on it | `aim: [right, up, forward]` from its middle |
| Glass that falls out | by itself after 3 hits; `holds: 1`, or `holds: false` |
| A tyre goes flat, a barrel runs empty | `tyre.left(f)` goes from 1 to 0; `liquid: '#c96f2a'` |
| A lamp goes out | power of your light times `lamp.light(f)` |
| It shall miss | `on: 'nothing'` |

## Who is hit

`part`: `shoulder arm hand chest belly back leg hat`, with `left` or `right` in front if you like. A hat flies off, a hand lets its gun fall. End a walk before the hit.

| `answer` | What is seen |
|---|---|
| `graze` | looks at the arm, a hand goes there, over |
| `stagger` `hold` | some steps back; holds the place |
| `kneel` | sinks to a knee and stays |
| `fall` `up` | falls along the push; `up` gets up slowly |

Without it the gun and the place decide. `wears: 'vest'` (or `armour`, `helmet`): one step, looks at the dent. `until: 160` ends kneeling, lying or holding. Without a gun: `takeHit(b, { at: 60, from: [0, 1, 0], part: 'belly' })`.

**Blows on things:** `hitThing({ from: a, to: fence, at: 52, with: 'axe' })`: `sword knife axe` cut, `club hammer fist kick` dent. It draws the mark, not the blow: `at` is the frame of your `strike` or fight. Draw it with `<Shots>`.

## Look

- One wide picture, then a cut to **the hit from near**: a hole is as wide as a finger. For a very wide picture `size: 2`.
- `npm run look -- Name 84 100` shows flash, hit and answer. `SCENE CHECK` in its output says when a shot meets nothing or somebody does not react. Repair that.
- A still moment after a shot is stronger than a second shot. Your sounds: `first.sounds` has every frame and word (`gunshot`, `metal`, `case`).
