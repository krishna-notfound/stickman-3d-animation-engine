# The arts, and anybody against anybody

On top of `fights.md`. An **art** is how somebody stands, moves and strikes. A **level** is how good he is. A **pattern** is what the fight tells. The three are free of each other and of the person: a grandmother can be a master of Wing Chun, a king a beginner.

## Copy this

```ts
const oma = role('grandmother', { look: fighter('wing chun', 'legend'), at: [-1.2, 0], facing: FACE.right, seed: 1 });
const nils = role('viking', { look: fighter('street', 'basic'), at: [1.2, 0], facing: FACE.left, seed: 2 });
const duel = fight(oma, nils, { from: 10, seconds: 13, stakes: 'friendly', pattern: 'lesson', seed: 4 });
```

For one fight only, whoever they are: `fight(a, b, { from: 10, seconds: 12, fighters: ['karate master', 'drunken expert'] })`. Read `duel.script`, change lines, give them back as `beats`; with `fighters` beside them the level still shows in every blow.

Ready people who know an art: `pehlwan` `kalari fighter` `silambam fighter` `gatka player` `mass hero` `ninja` `monk` `detective` (boxing) `officer` (krav maga) `dancer` (capoeira). Weapons are always said extra.

## Words for beats

| Art | Blows and answers | Alone |
|---|---|---|
| boxing | `a snap jab > b slip`, `b lead hook > a weave`, `a straight right > b shoulder roll`, `a flurry > b down`, `a liver hook!! > b late knees` | `a touches gloves`, `a bobs` |
| muay thai | `a low kick > b buckles`, `b body kick > a shin check`, `b teep > a catches the leg`, `a clinch knees`, `a flying knee > b fly` | `a marches` |
| krav maga | `b wild swing > a block and hit`, `a palm heel > b snap`, `a burst!! > b down` | `a looks round`, `a calms him down` |
| street | `a windmill > b holds him off`, `a sand in the eyes > b blinded`, `b boot behind > a sent running`, `a double hammer > b face down` | `a overruns`, `a rolls up his sleeves` |
| wrestling | `a double leg`, `b double leg > a sprawl`, `a single leg`, `a back suplex!!`, `a sleeper hold` | `a circles` |
| karate | `a reverse punch > b fly`, `b cross > a karate block`, `a stops the fist > b stares at the fist` | `a takes the stance`, `a bows` |
| taekwondo | `a double kick > b spin`, `a axe kick > b knees`, `a 540 kick > b fly`, `b front kick > a leg barrier` | `a shows the leg` |
| tiger | `a tiger claw > b torn down`, `a tiger knee > b snap`, `a double palm > b slides back` | `a bares the claws` |
| crane | `a crane kick > b fly`, `a wing strike > b snap`, `b cross > a wing parry`, `b sweep > a lifts the leg` | `a spreads the wings` |
| monkey | `a monkey slaps`, `a monkey ride`, `b swing > a hops off` | `a scratches` |
| drunken | `a cup strike > b stagger`, `a stumbling elbow > b fold`, `a falls on him`, `b swing > a drunken sway` | `a drinks`, `a staggers about` |
| wing chun | `a chain punches`, `a one-inch punch > b fly`, `a trap and hit > b snap`, `a sticky hands`, `b cross > a wing arm` | `a rolls the fists` |
| judo | `a grip fight`, `a big reap`, `a circle throw`, `a foot sweep > b trip` | `a pulls the belt tight` |
| ninjutsu | `a passing blow > b falls late`, `b cross > a smoke`, `a silent takedown`, `a throwing star > b flinch` | `a sneaks up`, `a vanishes` |
| parkour | `a over his back > b stagger`, `a slide kick > b trip`, `b tackle > a leapfrogs` | `a rolls forward`, `a waves him goodbye` |
| capoeira | `a compass kick > b spin`, `a cartwheel kick > b down`, `a scissors`, `b round kick > a reaps the leg` | `a ginga`, `a stands on his hands` |
| kalaripayattu | `a leaping strike!! > b down`, `a elephant toss!! > b fly`, `b hook > a sinks low` | `a kalari form`, `a elephant pose`, `a lion pose` |
| kushti | `a kushti grip`, `a dhobi paat!! > b down`, `a kalajangh!! > b down` | `a earth in the palms`, `a thigh slap`, `a helps him up` |
| silambam, `weapons: ['bamboo staff', null]` | `a staff wheel!! > b fly`, `a staff vault!! > b fly` | `a figure of eight` |
| gatka, `weapons: ['gatka stick and small shield', null]` | `a springing turn!! > b fly`, `a shield push > b stagger` | `a gatka steps`, `a taps the shield` |
| mass hero | `a mass kick!! > b fly far`, `a backhand without looking > b spin` | `a looks up`, `a rolls up the sleeve`, `a straightens the shades` |

## Making it good

- **Each art is known by its outline.** Give it one still second before the first blow: `a waits`, or its own act. Capoeira never waits: `a ginga`.
- **Film from the side,** at most 40 degrees round. Wings, lunges and bent backs cannot be seen from the front.
- Pairs that tell a story by themselves: karate and drunken (line and curve), taekwondo and judo (who catches the leg?), crane and tiger, wing chun and boxing.
- Karate: stillness, one blow, stillness. Never three quick ones.
- Long ones need the shot for themselves: `monkey ride`, `falls on him`, `clinch knees`, `sticky hands`, `sleeper hold`.
- Room: `circle throw` and `back suplex` 2.5 m behind the one who throws, `double leg` 2 m in front.
- A miss that turns him round: `a overruns` after any blow that missed; the next one hits his back.
- After Kushti the winner helps the other one up. No prayer, no shrine, no jokes about faith or origin.
- The cup of the drunken style is never drawn, and it holds tea.

## Hidden attacks

```ts
const kage = role('ninja', { at: [-0.7, 0], facing: FACE.left }), guard = role('officer', { at: [-3.4, 0], facing: FACE.left });   // behind him, both look the same way
const quiet = fight(kage, guard, { from: 6, unaware: 'b', stances: ['ninjutsu', 'calm'], beats: ['a sneaks up', 'a silent takedown'] });
```

`unaware`: he stands as he stood until a hand is there. For `passing blow` put them 4 to 7 m apart. Copy `src/examples/Shadow.tsx`.

## Over tables, along walls

`fight(a, b, { from: 0, place: { tables: [{ at: [0, 0, 0], height: 0.7 }] }, beats: ['a vault kick > b fly'] })`: the table stands between the two, 4 m apart. `wall run kick` needs `walls`. Draw the same things yourself. One person alone through a place, for a chase:

```ts
const runner = role('athlete', { at: [0, 0], facing: FACE.right });
freerun(runner, { from: 0, to: [12, 0], place: { blocks: [{ at: [4, 0, 0], size: [0.6, 0.8, 1.4] }] }, beats: ['runs 3', 'vaults', 'rolls forward'] });
```

If something of the place is missing he does something else, and `npm run look` says what to give.

## An own art, an own level

`defineArt('pillow', { from: ['street'], stance: 'brawler', distance: 1.4, about: 'Only pillows', moves: { slap: 3 }, answers: { duck: 2 } })`: every field and a complete example in `src/engine/fight/arts/boxing.ts`. It then works at all seven levels and against everybody. `defineLevel` adds a step to the ladder.

```bash
node scripts/fight-art.ts "tiger" expert                    # faults, numbers and a strip of every move, in a second
node scripts/fight-ladder.ts "cross" lean out/l.jpg defend  # one answer at all seven levels
```
