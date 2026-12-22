# Your own parts, faces, bodies and moves

Define something once with a name, at the top of your file. Then the name works anywhere a built-in one does. `src/examples/Invented.tsx` uses all of this.

## Body shapes

```ts
build: { hip: 0.42, leg: 0.225, torso: 0.4, waist: 0.19, chest: 0.09, depth: 0.13, shoulder: 0.32, arm: 0.26, head: 0.27, headWide: 1.18, headTall: 0.92 }
```

- `hip` is the height of the hips. `leg` is **half** a leg, so keep `leg` near `hip * 0.52`. `arm` is half an arm.
- `shoulder` is measured from the hips. Keep it near `torso * 0.84`.
- `headWide` and `headTall` stretch the head. `headSquare: 0.75` and `bodySquare: 0.75` make boxes, for robots.
- `defineBuild('giraffe', { ... })` names a body.

## Parts: ears, horns, tails, wings

```ts
definePart('horns', {
  sculpt: (s, p) => {
    for (const side of [-1, 1]) {
      s.tube(curve(10, (t) => { const q = p.on(side * 0.6, 1.1, 1 + t * 0.5); return [q[0] + side * 0.2 * t * t, q[1], q[2]]; }), (t) => 0.12 * (1 - t) + 0.01, { color: p.color });
    }
  },
});
character({ parts: [{ style: 'horns', color: '#f4ead2' }, { style: 'tail', on: 'body', color: '#c98b3c' }] });
```

- `p.on(angle, height, distance)` gives a point on the head: angle 0 is the nose, height 1.57 is the top, distance 1 is the skin. Head sizes are in head radii.
- With `on: 'body'`, height runs from 0 (waist) to 1 (neck), distance is metres off the cloth, and sizes are metres.
- Shapes: `s.ball(at, size, paint)`, `s.tube(points, radius, paint)`, `s.lathe([[radius, height], ...], paint)`. Paint is `{ color, ink, shine }`.
- To move it: `move: ({ frame, lag }) => [x, y, z]` in radians, round `pivot: (p) => point`. A wagging tail is `move: ({ frame }) => [0, 0.4 * Math.sin(frame * 0.3), 0]`.
- Ready ones: `ears` (`shape: 'pointy' | 'round' | 'long' | 'floppy'`), `snout`, `tail`, `wing left`, `wing right`, `backpack`, `aerial`, `antennae`.
- `defineHat` and `defineHair` work the same way, for `hat: { style }` and `hair: { style }`.

One `sculpt` gives both styles. To draw the 2D version yourself add `draw: (b) => { ... }`. To use your own React Three Fiber component in 3D add `Solid`.

## Faces

```ts
defineEyes('hearts', (b) => {                     // called once for each eye
  const s = b.R * 0.2;
  b.ctx.fillStyle = '#e4354f';
  b.ctx.font = `${s * 2.4}px sans-serif`;
  b.ctx.textAlign = 'center';
  if (b.mode === 'closed') b.ctx.fillRect(b.x - s, b.y, s * 2, s * 0.3);  // a blink
  else b.ctx.fillText('♥', b.x, b.y + s);
});
defineExpression('smitten', { eyes: 'hearts', mouth: 'smile', brow: 0.5 });
a.face('smitten', 20);
```

- `b.x`, `b.y` is the middle, `b.R` the head radius in pixels, `b.side` is -1 or 1, `b.gazeX` and `b.gazeY` say where they look.
- `defineMouth` is the same. Use `b.open` (0 to 1) while `b.talking`.
- Built-in eyes: `normal wide happy closed squint wink angry led almond`. Mouths: `flat smile grin open gasp worry grit frown wave`.
- To use a shape for every expression: `face: { eyes: 'led', mouth: 'wave', brows: false }`. Also `gap`, `size`, `eyesUp`, `mouthUp`.

## Walks

```ts
defineWalk('waddle', { step: 0.3, frames: 9, lift: 0.09, arms: 0.5, width: 0.1, sway: 0.16, bounce: 0.02 });
```

`step` is metres, `frames` is time for one step. Also `lean crouch nod air`. Anything left out comes from the normal walk.

## Moves

```ts
defineAction<{ height?: number }>('levitate', (a, t, { height = 0.35 }) => {
  a.pulse('lift', t, height, 18, 30, 14);
  a.hand('L', t, { right: -0.4, up: 0.34, forward: 0.12 }, { frames: 16, until: t + 48 });
  a.hand('R', t, { right: 0.4, up: 0.34, forward: 0.12 }, { frames: 16, until: t + 48 });
  return t + 62;                                  // always return the end frame
});
const end = a.act('levitate', 40, { height: 0.5 });
```

Good moves have three parts: a small wind-up the other way, a quick action, and a hold.
