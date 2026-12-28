# Characters

## Use a ready one

`catalogue.md` lists all of them with tags. Search it for the role, place, era or mood.

```ts
import { role, FACE } from '../engine';
const hero = role('hero', { at: [-0.6, 0], facing: FACE.cameraRight, seed: 1 });
```

`role` gives the look **and** the behaviour: how they walk, rest, react and speak. Give each actor a different `seed`.

## Change one

`extend` lists only what changes. Everything else stays, and the original is not touched.

```ts
const LOOK = ROLES.wizard.extend({
  wear: [{ style: 'robe', color: '#8c2f4f' }],   // recolour the robe, keep its stars
  beard: null,                                    // null removes something
});
const w = role('wizard', { look: LOOK, at: [0, 0] });
```

| To | Write |
|---|---|
| Recolour a piece | `wear: [{ style: 'scarf', color: '#2f7f4b' }]` |
| Swap clothes | `wear: [{ style: 'sweater' }]` takes the place of the shirt |
| Take a piece off | `wear: [{ style: 'scarf', remove: true }]` |
| Change hair colour only | `hair: { color: '#c98b3c' }` |
| Change body | `build: 'tall'`, or one size: `build: { hip: 0.7 }` |

## Put your own design on stage

```ts
import { DESIGN } from './Baker';
const baker = actor({ look: DESIGN, at: [-1.5, 0], facing: FACE.right, seed: 1, restFace: 'worried', energy: 1.3 });
```

`actor` is for your own designs, `role` for ready ones. Both take the behaviour options below.

## Make one from scratch

Everything is optional. Colours are always six digits, like `#e4573f`.

| Part | Options |
|---|---|
| `build` | `normal tall short round fat thin kid boss`. Own sizes: `belly: 0.1` is how far it stands out over the waist, in metres |
| `hair` | `{ style, color }`: `none short bun bald curly long spiky afro ponytail pigtails`. `combed: 'left'` or `'right'`: parted and combed over. `tie`: colour of the bands. `fringe: true` with `bald`: hair from ear to ear round the back |
| `wear` | A list of clothes from `catalogue.md`, one for each slot |
| Face extras | `glasses sunglasses eyepatch headset blush` (`true`), `moustache beard skin` (a colour) |

Older short forms also work: `hat: { style, color, accent }` and `outfit: { style, color, accent, pants }`.

### Recipes that work

```ts
// Village healer: small, grey, green
character({ build: 'short', hair: { style: 'long', color: '#c9ccd6' }, wear: [{ style: 'long kurta', color: '#5f8a4a', accent: '#f2c33d' }, { style: 'flower crown' }, { style: 'sandals' }] })
// Rich villain: tall and dark with one loud colour
character({ build: 'boss', hair: { style: 'none', color: '#000000' }, wear: [{ style: 'suit', color: '#1f2a44', accent: '#d8324a' }, { style: 'cape', color: '#1f2a44', lining: '#d8324a' }, { style: 'monocle' }] })
// Delivery rider: one bright jacket
character({ build: 'thin', wear: [{ style: 'tshirt', color: '#ffffff' }, { style: 'hi-vis vest' }, { style: 'cap', color: '#ff8a1f' }, { style: 'shorts', color: '#3b4152' }, { style: 'school bag', color: '#ff8a1f' }, { style: 'sneakers' }] })
```

## Behaviour

Give any of these to `role(...)` or `actor(...)`:

| Option | Meaning |
|---|---|
| `walkStyle` | `walk sneak run tired strut machine`, used when `walkTo` gets no style |
| `restFace` | The face when nothing is happening: `neutral smile smug bored curious worried angry sad asleep` |
| `energy` | Size of gestures. 0.6 calm, 1 normal, 1.4 lively |
| `quickness` | Speed of walking and turning. 1 is normal |
| `reaction` | Frames before reacting. `a.react(t)` adds it |
| `speech` | `{ speed, open, nods }` for mouth movement |
| `restHands` | Where hands rest: `{ R: { right: 0.1, up: 0.12, forward: -0.16 } }` is behind the back |
| `voice` | Any data for your sound tool. The engine only stores it |

## Drawing style for one character

```ts
art: { ink: 0.6, inkColor: '#39406b', shading: 0.5, limb: 1.4, arms: '#cfd6e4', legs: '#cfd6e4', hands: '#ffffff', feet: '#e4573f', footSize: 1.5 }
```

`ink: 0` removes outlines. `shading: 0` is flat colour. `arms: false` or `legs: false` leaves them out, for ghosts. To set it for everyone: `<FigureSettings art={{ ink: 0.6 }}>`.

3D figures take the light of your scene. If faces get too dark at night, add `readable: 0.42` to your `StageContext` value: faces then keep a minimum of light, and bright scenes do not change.

## Background people

`extra(7)` gives a different simple person for every number. For a richer crowd, pick from `Object.keys(ROLES)`. See `src/examples/Crowd.tsx`.
