---
name: stick-character
description: Design cartoon stick characters and direct their acting with this repo's character engine (flat 2D ink or solid 3D, from the same code). Use it whenever the user wants a character, actor, mascot, hero, villain, robot or crowd; an animal, a rider or a herd; wants to change clothes, hair, colours or body; wants a new hat, dress or prop to wear; wants a character to walk, talk, dance, fall, hug, throw, fight or react; or asks for a stickman animation, even if they do not mention the engine.
---

# Stick characters

You design who is on screen and decide what they do and when. The engine handles footsteps, balance, reaching, eyes, cloth, drawing and light.

Run commands from the folder with `package.json`. If `node_modules` is missing, run `npm install` once.

## Which job is it?

| The user wants | Do this | Read |
|---|---|---|
| A character that probably exists (doctor, king, farmer, fox) | Search `references/catalogue.md`, use `role('doctor')` | `references/characters.md` |
| That character, but different clothes or colours | `ROLES.doctor.extend({ ... })` | `references/characters.md` |
| Someone new | `npm run new -- Baker`, then edit the design | `references/characters.md` |
| Clothes or an accessory that do not exist | `defineWearable` | `references/wearables.md` |
| Characters who do something, or put on, take off or carry clothes | `npm run new -- Greeting scene`, then edit the acting | `references/acting.md` |
| A fight: two people, a hero, one against many | `fight(a, b, ...)` or `mob(hero, foes, ...)` | `references/fights.md` |
| Fights on horses, camels, elephants: joust, charge, archers | `joust(...)`, `charge(...)` | `references/mounted.md` |
| Swords, sticks, bows, shields, whips; sparks, dust, fire | `weapons: [...]`, `<Weapons>`, `<FightEffects>` | `references/weapons.md` |
| Several related characters, or a type with its own habits | A class | `references/classes.md` |
| A horse, cow, dog, bird or any other animal; riding, leading, a herd | `horse()`, `animal('cow')`, `hero.ride(h, 0)` | `references/animals.md` |
| Something not human, new faces, walks or moves | `definePart`, `defineEyes`, `defineWalk`, `defineAction` | `references/custom.md` |

**Take the first row that fits.** One good change beats a rushed new character.

## Design a character

**1. Start the file.** This makes a design you can see at once:

```bash
npm run new -- Baker
```

**2. Edit the design** in `src/examples/Baker.tsx`. Decide these four things, in this order:

1. **One strong shape:** a hat, big hair, or an unusual body. If you filled the character in with black, could you still tell who it is?
2. **One main colour**, and one accent. If two characters appear together, make one warm and one cool.
3. **One job clue:** an apron, a badge, a stethoscope, a crown.
4. **One or two extras at most.** More becomes noise.

```ts
export const DESIGN = character({
  build: 'round',
  hair: { style: 'curly', color: '#7c4526' },
  wear: [
    { style: 'tshirt', color: '#fbf7ee' },
    { style: 'apron', color: '#fbf7ee', accent: '#e88a4a' },
    { style: 'chef toque' },
    { style: 'trousers', color: '#5b6478' },
  ],
  moustache: '#7c4526',
});
```

**3. Look at it, and fix it.** This takes about 10 seconds:

```bash
npm run shot -- Baker
```

**Open the picture with the Read tool.** Four angles in both styles, and five faces. Answer these:

- Can you name the character at a glance, without the label?
- Do hat, hair and glasses fit, with both eyes visible?
- Is there contrast between top, trousers and skin? Does the back look finished?


## Direct a performance

**1. Write 3 to 5 beats before any code.** Each beat is one action and one reaction. *She walks in, sees the cake, looks round, takes a bite, the baker is behind her.*

**2. Start the file, edit the acting, look:**

```bash
npm run new -- CakeThief scene
npm run look -- CakeThief        # the whole performance in one picture
npm run look -- CakeThief 40 60  # every frame of a fast moment
```

**Open the picture.** Would someone understand it with no sound? Is each reaction later than its cause?

### Rules that make acting look professional

- **Chain times from what actions return.** `const there = a.walkTo(...)`, then `there + 6`. Then one change does not break everything after it.
- **Reactions come late.** Cause, then 4 to 8 frames, then eyes, then body. Two people never react on the same frame.
- **Eyes first.** `lookAt` before every reach, turn or reply.
- **Move sharply, then hold** 15 to 30 frames, so the pose can be read.
- **Turn faces to us.** `FACE.cameraRight` on the left character and `FACE.cameraLeft` on the right one.
- **Give hands a job:** hold, point, `handsOnHips`. Hanging arms look dead.
- **Use the character's own nature.** `role('elder')` already walks slowly.

## 2D or 3D?

The same code draws both. Set it once around everything:

```tsx
<FigureSettings style="3d"> ... </FigureSettings>
```

- `3d`: solid figures that take the scene's light and shadows. Best close up, when turning, and for crowds.
- `2d`: flat ink drawings that always face the camera. Best for a hand-drawn look.

## If something goes wrong

| What you see | Fix |
|---|---|
| An error with "Did you mean" | Use the suggested name, or the ones it lists |
| "starts before the last walk ends" | Start from the frame the walk returned |
| Hand misses the object | `walkTo(a.standNear(point, t), t)` first |
| Face hidden | `turnTo(FACE.cameraLeft, t)` or `FACE.cameraRight` before they act |
| New clothes replaced others | Two pieces share a slot. See the slots in `references/wearables.md` |
| Everyone blinks together | Give each actor a different `seed` |

Do not edit `src/engine` to make one character. Everything can be added from your own file. Frames are drawn out of order, so never use `Math.random()`, `Date.now()`, `useFrame()` or `useState` for motion.
