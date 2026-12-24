---
name: character-animals
description: Puts animals beside stick characters - 56 kinds from horse, ox and elephant to dog, cat, parrot, snake and fish - with real gaits, moods, gear and contact with people such as riding, leading, petting, feeding, milking and herds. Use it whenever an animal, a rider, a pet or a herd appears, or the user says "ghoda", "gaay", "bail", "kutta", "haathi", "janwar", "ghudsawari".
---

# Animals

Long guides: `.claude/skills/stick-character/references/animals.md` (commands), `.claude/skills/stick-character/references/animal-kinds.md` (kinds, coats, gear, moods).

```ts
const h = horse({ coat: 'bay', facing: FACE.right, wear: ['saddle', 'bridle'] });
h.gallopTo([14, 1], h.trotTo([4, 0], 20));      // first the animal
hero.ride(h, 0);                                // then the rider: seat, stirrups and reins follow

const dog = animal('dog', { at: [2, 1] });      // the name gives the exact type, so dog.bark exists
dog.bark(20, 2);
herd('cow', 8, { at: [-8, -4], to: [8, -4] });
```

1. **Choose the kind** and give it one task that serves the story. `animal('ox')`, `animal('parrot')`; own kinds with `extend`, `mixAnimals`, `defineAnimal`.
2. **Move the animal first**, then whoever rides, leads or chases it.
3. **Contact is ready made:** `ride lead pet brush feed milk hug hold fetch landOn`. A bird sits on hand, arm or head, not on a shoulder.
4. **The gag with the rope:** `runaway(farmer, ox, 0, { to: [22, 0] })`: the ox does not move, then it runs, and the farmer is dragged behind.
5. **Draw** it like a person: `<Figure actor={h} frame={f} />`.
6. **Look:** `npm run look -- Name`. Is the animal large enough to be known at once? Are the hooves on the ground, the hands on the reins? The animal that carries the joke must be seen well.

Animals are never hurt. A cart or a plough is not part of the engine: `src/examples/HorseCart.tsx` shows how to hang one on.
