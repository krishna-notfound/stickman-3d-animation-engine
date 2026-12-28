# Animals

Animals are directed like people: commands with frame numbers, each returning the frame when it is done. They are drawn with the same `<Figure actor={horse} frame={f} />`, in `2d` ink and `3d`.

**Copy one of the four examples, change the names, look at it.** `src/examples/Ride.tsx` is a complete scene.

## Kinds

```ts
const h = horse({ coat: 'bay', at: [0, 0], facing: FACE.right, wear: ['saddle', 'bridle'] });
const b = animal('buffalo', { at: [2, -1], wear: ['bell'] });   // any kind by name
const calf = animal('cow', { age: 0.2 });                       // 0 is newborn, 1 grown
```

- Horses, cattle and others: `horse donkey mule cow zebu ox bull buffalo camel goat sheep deer pig elephant`
- With paws: `dog shepherd dachshund cat tiger lion lioness bear monkey rabbit mouse`
- Birds: `hen rooster chick duck peacock pigeon crow sparrow parrot eagle owl`; without legs: `snake cobra fish`

**All kinds, coats, gear, trunks and trains: `animal-kinds.md`.** `Object.keys(ANIMALS)` lists all. A wrong name gives an error with the right ones.

Options: `at facing size age coat wear mood ground seed style`. `coat` is a name or a colour. Gear: `saddle bridle halter collar bell garland blanket harness howdah packs`.

## 1. Riding

```ts
const h = horse({ wear: ['saddle', 'bridle'], facing: FACE.right });
const turned = h.trotTo([4, 0], 60);          // the horse first ...
h.gallopTo([14, 1], turned);                  // same frame: it goes on without a stop
const r = hero.ride(h, 0);                    // ... then the rider. From frame 0 they sit already
hero.wave(80, 3);                             // hands may do anything, then they take the reins again
```

- **Give the animal its way first**, then call `ride`.
- Later than frame 0, the rider walks to it and gets on: `const r = hero.ride(h, 10, 200)`. `r.seated` is when they sit, `r.off` when they get off, `r.end` when they stand. Let the horse go from `r.seated + 6`.
- `ride(h, from, until, { mount: 'jump', dismount: 'fall', side: 'R', seat: 1 })`. `seat: 1` sits behind the first.
- Skirts, coat tails, capes and scarfs of a rider lie over the saddle and blow back in a gallop by themselves. Your own cape needs `t.cape()`, your own skirt `t.skirt()`.
- Over a fence: `h.jumpOver([16, 0], 0, [{ at: [8, 0], high: 0.6 }])`.

## 2. Leading, petting, feeding

```ts
farmer.walkTo([5, 0], 6);                     // the person first
const l = lead(farmer, cow, 6, 170);          // the cow follows; it wears a 'halter'
// in the picture: <Rope points={l.rope(f)} />
```

**Dragged by the rope.** The animal is stubborn, suddenly runs, and drags the person along: big steps, heels dug in, flat on the belly, up again. One line:

```ts
const ox = animal('ox', { at: [0, 0], facing: FACE.right, wear: ['halter'] }) as Walker;
const farmer = role('farmer', { at: [-2.2, 0], facing: FACE.right });   // behind it
const g = runaway(farmer, ox, 0, { to: [22, 0] });                      // way: 'belly' 'slide' (seat) 'skis' 'run'
// in the picture: <Rope points={g.rope(f)} />. Dust and grooves: g.steps, g.slides, g.hits. They stand again at g.end.
```

Without the pulling before: `ox.gallopTo([22, 0], 40); const d = farmer.draggedBy(ox, 30, 170);`. Also behind a person, or a point `(f) => [x, y, z]`. Whole scene: `src/examples/Runaway.tsx`.

`pet(who, animal, t, until, 'neck')`, `brush`, `feed`, `milk`, `hug`, `hold` (carry a small one), `landOn(bird, who, t)`. They walk to the right place by themselves and return `start` and `end`. Places to touch: `neck shoulder back flank rump belly forehead cheek muzzle`.
- A bird sits on `on: 'hand'`, `'arm'` or `'head'`. There is no room on a shoulder: take the arm.

**In the mouth, and into somebody:**

```tsx
cat.bite(20);                                          // the teeth close, and hold until `bite(20, 90)`
const hit = cat.bumps(man, 60, { on: [4, 1] });        // against his legs exactly on frame 60; he hops and wobbles
cat.gallopTo([8, 1], hit.end, { past: girl });         // `between: man` runs through between his legs
<InMouth animal={cat} frame={f}><Fish /></InMouth>     // along x, or a flat thing with its face to us
```

## 3. A herd

```ts
const cows = herd('cow', 12, { at: [0, -6], wide: 9, young: 5 });              // stand and graze
const run = herd('horse', 8, { at: [-8, -4], to: [8, -4], doing: 'run' });     // go together
// {cows.map((c, i) => <Figure key={i} actor={c} frame={f} />)}
```

## 4. A dog with its owner

```ts
const dog = animal('dog', { at: [0.6, 0.5], facing: 1 }) as Dog;
const g = fetch(boy, dog, [4, 0.4], 10);      // throw, run, bring back. Draw the ball at g.at(f)
const j = jumpUp(dog, boy, g.end + 10);       // both paws on the boy
pet(boy, dog, j.end + 6, j.end + 80, 'forehead');
```

Also: `dog.sit(t, { until })`, `bark`, `wag`, `scratch`, `stalkTo`, `follow(who, t, until)`.

## What every animal can do

| Want | Command |
|---|---|
| Go | `walkTo trotTo canterTo gallopTo([x, z], t)`; several points: `[[2, 0], [4, 3]]`, or somebody: `dog.trotTo(boy, t)` |
| Turn | `turnTo(yaw, t)`, `turnToward(who, t)` |
| Eat and drink | `graze(t, until)`, `eat(point, t, until)`, `drink(t, until)`, `sniff(t)` |
| Rest | `lieDown(t, { until })`, `fall(t)` |
| Strong moves | `rear kick buck paw startle flee(from, t) charge(at, t, gap = 0.4)` (stops before the body; `gap` 0 touches it), `leapTo([x, z], t)` |
| Feeling | `mood('happy', t)`: calm happy proud curious angry scared sad sleepy playful hurt shocked hungry sly |
| Look, call | `lookAt(who, t)` (people do the same: `boy.lookAt(dog, t)`), `call(t)`; horse: `neigh`; tiger, lion: `roar` |
| Birds | `flyTo([x, z] or [x, y, z], t)`, `soar([0, 5, -6], 0, 300)`, `peck(t)`, `flutter(t)`, `crow(t)` |

## For sound, dust and things that are pulled

- `h.sounds`: every neigh and bark with its frame. `h.beats()`: every hoof beat.
- `h.steps(from, until)`: every footstep: `frame`, `until`, `at`, `dir`, `load` in kg, `size`.
- `pullOf(horse, f)` or `pullOf([ox1, ox2], f)`: where and which way a team in `harness` pulls. `src/examples/HorseCart.tsx` hangs a cart on it. Vehicles themselves are not part of the engine.

## Your own animal

```ts
class Unicorn extends Horse {
  static design = { coat: { color: '#ffffff', mane: '#f2a6d8' }, size: 1.05 };
}
const mule = horse({ look: mixAnimals(HORSE, DONKEY) });
```

A design lists **only what differs**. Sizes are metres of a grown animal in `build`; `src/engine/animals/kinds/horse.ts` shows a whole one.

## If something looks wrong

| What you see | Fix |
|---|---|
| "starts before the last move ends" | Start at the frame the last command returned |
| Rider beside the horse after getting off | Give the horse all its moves before `ride()` |
| Person seen only from behind | Add `{ side: 'L' }` or `'R'`: the side of the animal, seen from its own back |
| Animal turns on the spot first | The goal lies behind it. Give a point of a curve before it |
