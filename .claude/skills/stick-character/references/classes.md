# Classes and traits

## Which one?

| Use | When |
|---|---|
| `role('king')` or `actor({ look })` | One character. **Start here.** |
| `ROLES.king.extend({ ... })` | The same character with a different look |
| A class | A type with its own actions or habits, or several related types |
| A trait | An ability that does not belong to one family: anyone may fly or carry a bag |

The short form and a class give exactly the same result on screen.

## A family

```ts
import { FACE, Person, type DesignChanges } from '../engine';

class Guard extends Person {
  static design: DesignChanges = {                        // the look
    hat: { style: 'police', color: '#33405f' },
    outfit: { style: 'uniform', color: '#6f8fb8' },
  };
  walkStyle = 'strut';                                    // the behaviour
  restFace = 'bored';
  salute(t: number): number {                             // a new action: return the end frame
    this.hand('R', t, { right: 0.2, up: 0.79, forward: 0.2 }, { frames: 6, until: t + 30 });
    return t + 38;
  }
}

class Captain extends Guard {
  static design: DesignChanges = { hat: { color: '#7a1f2b' }, moustache: '#33272a' };  // the hat keeps its shape
  energy = 0.6;
  startle(t: number): this {                              // change an action
    super.startle(t);                                     // do the normal one first
    return this.face('bored', t + 12);
  }
}

const boss = new Captain({ at: [0, 0], facing: FACE.right });
const odd = new Captain({ at: [1, 0], look: { hat: { color: '#ffffff' } } });          // only this one differs
```

- `design` lists **only what is different**. A change in `Guard` reaches `Captain` too.
- Behaviour fields: `walkStyle restFace restPose restHands energy quickness reaction speech voice`.
- For idle habits, override `habit(t, n, pick)`. `idle(t, until)` plays them.
- Do not read your own fields in a `constructor`. They are ready as soon as it has finished.

Bases to build on: `Person`, `Animal` (set the fur with `static design = fur('#c98b3c')`), `Robot`, and any ready character: `class Witch extends roleClass('wizard') { ... }`.

`src/examples/Family.tsx` shows a base, two children and a grandchild together.

## Traits

```ts
class FlyingGuard extends canFly(Guard) {}
class Postman extends carriesBag(Person, { color: '#8a5a34' }) {}
class SkyDog extends carriesBag(canFly(Animal)) {}

new FlyingGuard().fly(10, 90);           // takes off at 10, lands at 90
new Postman().takeOut(20);               // { out, end, side }: show the object from `out`
```

To write one, copy `canFly` in `src/engine/traits.ts`.
