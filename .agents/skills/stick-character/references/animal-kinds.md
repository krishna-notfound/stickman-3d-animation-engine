# Kinds of animals: looks, coats, gear

How animals move and meet people is in `animals.md`. This is the list of what exists and how to change it.

```ts
const a = animal('elephant', { at: [0, 0], wear: ['howdah', 'head cloth', 'anklets'], mood: 'happy' }) as Elephant;
a.trumpet(20);
```

| Kind | Names | Good to know |
|---|---|---|
| Cattle | `cow zebu ox bull buffalo calf`, `zebu calf` | `zebu` is the humped cow of India, `ox` pulls. `cow` is spotted |
| Horses | `horse donkey mule` | coats of `horse`: bay chestnut black white grey palomino pinto |
| Elephants | `elephant`, `african elephant`, `elephant calf` | walk on straight legs, and have a trunk (below) |
| Camels | `camel`, `bactrian camel` | trot with both legs of one side |
| Small hoofed | `goat kid sheep ram pig piglet boar deer doe fawn` | `deer` has antlers, `doe` none |
| Dogs | `dog shepherd dachshund puppy` | `dog` is the street dog with a curled tail |
| Cats | `cat kitten tiger lion lioness` | `stalkTo([x, z], t)` creeps low |
| Others | `bear monkey langur rabbit mouse`, `sloth bear` | bears and monkeys: `standUp(t, until)` on two legs |
| Birds | `hen rooster chick duck duckling peacock parrot crow pigeon sparrow eagle owl` | coats of `duck`: white mallard brown; of `peacock`: blue white |
| Without legs | `snake cobra fish` | coats of `fish`: orange blue silver |

Any kind takes `age: 0.2` (young), `size: 1.2`, `coat: '#8a5630'` (another base colour) and `mood`.

## Moods

`calm happy proud curious playful hungry sly angry scared shocked sad sleepy hurt`. Eyes, lids, mouth, ears, tail and neck change together: `a.mood('sly', 40)`.

## What only some can do

| Want | Command |
|---|---|
| Take something with the trunk | `const g = a.take([x, y, z], t)`. From `g.grab` on, draw the thing at `g.at(f)`. If it is too far, `a.problems` says so |
| Blow water | `const s = a.spray(t, target)`. Draw drops from `s.at(f)` along `s.dir(f)`, frames `s.from` to `s.until` |
| Trunk up, ears flap | `a.curlNose(t, until)`, `a.trumpet(t)`, `a.flap(t)` |
| Peacock opens its train | `bird.display(t, until)` |
| Cobra rises, sways, bites | `riseUp(t, until)`, `sway(t, until)`, `strike(t).hit` |
| Fish at another height | `fish.depth(1.2, t)`, metres above the ground |

In TypeScript name the class: `animal('peacock') as Peacock`.

## Gear

`wear: ['bell', { style: 'blanket', color: '#2f5fa8', accent: '#f0b93a' }]`

| For | Gear |
|---|---|
| Riding | `saddle bridle blanket howdah` |
| Work | `halter harness packs yoke`. For two oxen: `{ style: 'yoke', side: 1 }` on the right one reaches over to the left |
| Finery | `collar bell garland`, `neck beads`, `forehead ornament`, `anklets`, `head cloth` (elephant) |
| Painted horns with tassels | `animal('ox', { look: paintedHorns('#e4573f', '#2f9e6b') })` |

## Your own coat or mixture

The first pattern that answers wins; `null` in between is the base colour.

```ts
class Dalmatian extends Dog {
  static design = DOG.extend({ kind: 'dalmatian', coat: { color: '#ffffff', ears: '#2b2226', paint: layers(spots('#2b2226', { rows: 11, size: 0.26 })) } });
}
defineAnimal('dalmatian', Dalmatian);
const both = mixAnimals(TIGER, LION);        // sizes in between, coat of the first
```

Patterns: `patches stripes spots belly back socks tip blaze whole layers`. Take a part off with `parts: { horns: null }`.

To judge a new kind, look at it from all sides: `node scripts/draw.mjs BeastGrid 0 0.8 '{"kinds":["cow"],"style":"2d"}'`.
