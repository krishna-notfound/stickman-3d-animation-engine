# Wearables

## Slots

One piece fits in each slot. A new piece takes the place of the old one. Different slots are worn together, from the lowest layer up.

| Slot | For | Slot | For |
|---|---|---|---|
| `torso` | shirts, dresses, suits | `head` | hats, helmets, scarves |
| `legs` | trousers, skirts | `eyes` | glasses, masks |
| `waist` | belts | `face` | noses, face paint |
| `over` | jackets, coats, shawls | `ears` | earrings |
| `chest` | badges, flowers | `neck` | ties, scarves, necklaces |
| `back` | capes, bags, a quiver. Weapons: `carry`, see `weapons.md` | `hands` `wrist` `feet` | gloves, watches, shoes |

## Make a new one, step by step

Say what it looks like once. It then works in 2D and 3D, on every body, and moves with the wearer.

```ts
import { character, defineWearable } from '../engine';

// 1. Name, slot and default colours. Put this at the top of your file, before any character uses it.
defineWearable('baker jacket', {
  slot: 'over', color: '#fbf7ee', accent: '#e88a4a',
  make: (t) => {
    t.fill(t.color, { open: 0.25 });                               // 2. cover the body, open at the front
    t.band(0.2, 0.26);                                             // 3. pattern: one stripe in the accent colour
    t.collar(t.accent);                                            // 4. trims
    t.buttons(t.accent, { az: 0.36, from: 0.4, to: 0.8, count: 3 });
    t.pocket(-0.7, 0.62);
    t.text('BREAD', { az: Math.PI, h: 0.6 });                      // 5. words on the back
    t.sleeves(t.color, { length: 0.6, wide: 1.3 });                // 6. sleeves
  },
});

// 7. Wear it, in any colour.
character({ wear: [{ style: 'baker jacket', color: '#d6e6f2' }] });
```

`defineWearable` has to run before the `character()` that wears it. The top of the same file is the right place. For coloured hands, such as flour or paint, use `art: { hands: '#f7f1e3' }` in the design.

Then look at it with `npm run shot -- YourFile` and check the front, side and back.

## Where things go

- **Angle** goes round the body: `0` front, `1.57` the wearer's left side, `-1.57` the right side, `Math.PI` the back.
- **Height** on the body: `0` waist, `1` neck, below `0` for skirts (`-0.4` knee, `-0.95` floor).
- **Height** on the head: `0` ears, `0.5` hat line, `1.57` top. Head sizes are in head radii, so `0.2` is small.
- Body sizes are in metres. A button is `0.012`.

The head hides the body above about `0.88`, so put important details below that.

## Tools

`t.color` and `t.accent` are the wearer's colours. `t.tone(color, -0.2)` is darker, `0.2` lighter. `t.option('length', 0.5)` reads an extra option.

| Painted on the body | |
|---|---|
| `fill(color, { open, from, to })` | Cover the body. Start every shirt and jacket with this |
| `band(from, to, color)` `stripes(n)` `pinstripes(n)` `checks(n)` `dots()` | Patterns |
| `vneck(color, depth)` `patch([[az, h], ...], color)` `line([[az, h], ...])` | Shapes |
| `text('HELLO', { az, h, size })` | Words |
| `logo('star', { h, size })` | `star heart bolt cross circle diamond skull flower paw om` |
| `logo((c) => { ... }, { h, size })` | Your own drawing. The picture runs from -0.5 to 0.5 both ways with `y` down, and `size` is its width in metres (0.12 fills the chest) |

| Raised | |
|---|---|
| `collar(color, 'points')` | `points stand turtle lapels` |
| `buttons(color, { az, from, to, count })` `pocket(az, h, { flap })` | |
| `belt(color, { h, buckle, pouch })` `tie(color)` `sash(color)` | |
| `badge(az, h, color, 'star')` | `round star flower` |
| `panel(az0, az1, h0, h1, color)` | A raised patch |

| Loose cloth | |
|---|---|
| `skirt(color, { from, to, flare, pleats, hem, open })` | Dresses, coats, robes. It follows the legs |
| `cape(color, { to, lining })` | Add `move: sway(), pivot: (p) => p.on(Math.PI, 0.93)` to the wearable |
| `scarf(color, { ends, length })` | |

| Arms, legs, feet | |
|---|---|
| `sleeves(color, { length, wide })` `trousers(color, { length, wide })` | `length` 0.45 is short, 0.93 is long |
| `boots(color, { tall, rim, tuck, sole })` | A shoe and a shaft that bends with the shin. Trousers go in; `tuck: false` lets them fall over |
| `shoes(color, size)` `sole(color)` `gloves(color)` | `sole` shows from the side and from below |
| `cuff(color, { from, to })` | Round a wrist or ankle. It follows the bend and fits what is inside |

Never build a boot shaft or cuff from `solid` shapes: they stand on the foot and do not bend. Look at new shoes in every pose: `npm run wear -- boots`.

| Head | |
|---|---|
| `dome(color, { low, size, tall })` | A cap over the hair |
| `brim(color, { low, wide, curl, front })` | `front: 0.4` makes a peak |
| `ring(color, { from, to })` | A hat band |

| Anywhere | |
|---|---|
| `ball(az, h, size, color, { off, square, shine })` | `size` is a number or `[wide, tall, deep]`. `shine: 1` is metal |
| `cord([[az, h, off], ...], radius, color)` | Straps, chains, hair ties |

For a hat, set `line` to how low it sits (`0.5`), so hair is flattened under it. Use `line: 9` for things that sit on top of hair, like a tiara.

### Your own logo

```ts
defineWearable('bread tee', { slot: 'torso', color: '#fbf7ee', make: (t) => {
  t.fill().sleeves(t.color, { length: 0.42, wide: 1.25 });
  t.logo((c) => {
    c.fillStyle = '#b8742f';
    c.beginPath();
    c.ellipse(0, 0, 0.45, 0.26, 0, 0, Math.PI * 2);       // a loaf
    c.fill();
    c.strokeStyle = '#f3dfb8';
    c.lineWidth = 0.06;
    for (const x of [-0.2, 0, 0.2]) { c.beginPath(); c.moveTo(x - 0.05, 0.12); c.lineTo(x + 0.05, -0.12); c.stroke(); }
  }, { h: 0.55, size: 0.17 });
} });
```

### Three short examples

```ts
defineWearable('sun hat', { slot: 'head', line: 0.5, color: '#f3dfa8', accent: '#e4573f', make: (t) => t.dome().ring().brim(t.color, { wide: 1.7 }) });
defineWearable('rain cape', { slot: 'over', color: '#ffd23f', make: (t) => { t.skirt(t.color, { from: 0.94, to: -0.1, flare: 0.1 }); t.buttons('#ffffff', { count: 3 }); } });
defineWearable('party dress', { slot: 'torso', color: '#7a3fd0', accent: '#ffd23f', make: (t) => { t.fill().dots().skirt(t.color, { from: 0.25, to: -0.4, flare: 0.16, pleats: 12, hem: t.accent }).belt(t.accent, { h: 0.25, buckle: false }); } });
```

Every piece in `src/engine/wardrobe.ts` is made this way. Copy the closest one.
