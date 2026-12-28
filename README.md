<h1 align="center">Stickman 3D Animation Engine</h1>

<p align="center">
  Cartoon stick characters for React Three Fiber.<br>
  Write a performance once. Draw it as flat 2D ink or as solid 3D figures.
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/TwoStyles.gif" width="62%" alt="The same tea seller walks in, drinks and points, on the left as a flat ink drawing and on the right as a solid 3D figure">
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/Crowd.gif" width="49%" alt="A crowd of thirty different characters dancing and clapping">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/Family.gif" width="37%" alt="A nervous rookie runs in, everyone salutes, and the chief flies off on wings">
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/SwordDuel.gif" width="49%" alt="Two swordsmen: blades meet, sparks fly, one sword is knocked away">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/Cavalry.gif" width="49%" alt="A joust: two riders meet at a gallop, a lance breaks, and the king flies out of the saddle, unhurt">
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/Ride.gif" width="49%" alt="A cowboy mounts his horse and rides off past grazing cows">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/Dressing.gif" width="37%" alt="A jacket is held up and goes on, one arm after the other">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#make-a-character">Characters</a> ·
  <a href="#clothes">Clothes</a> ·
  <a href="#direct-a-performance">Acting</a> ·
  <a href="#animals">Animals</a> ·
  <a href="#fights">Fights</a> ·
  <a href="#2d-or-3d">2D or 3D</a> ·
  <a href="#use-it-in-your-project">Use it in your project</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="#licence">Licence</a>
</p>

---

You write what the characters do. The engine works out the footsteps, balance, reaching, eye movement, cloth, drawing and shadows.

```tsx
import { Figure, FACE, role } from 'stickman-3d-animation-engine';

const coin = [0.4, 0.02, 0.1];
const wizard = role('wizard', { at: [-1.5, 0], facing: FACE.right });
const there = wizard.walkTo(wizard.standNear(coin, 0), 0);   // walks over, feet planted
const pick = wizard.pickUp(coin, there + 6);                 // bends exactly as far as needed
wizard.face('happy', pick.end).dance(pick.end + 10, 200);

<Figure actor={wizard} frame={frame} style="3d" />
```

## Features

- **Two styles from one script.** Flat ink cards or solid figures with outlines, soft shading and real shadows.
- **Feet that never slide.** Steps are planned first, and the body travels over them.
- **Walks with weight.** Thirteen ways to walk, from a stroll to a march. Everybody has a rhythm of their own, or a troop walks in step.
- **One event, many answers.** `reactTo` lets one duck, one freeze and a child run to its grandfather, each in their own time.
- **People in rooms.** They sit down between neighbours, squeeze past, open doors and drawers, climb ladders, and their necks bend like a neck.
- **People who know of each other.** Planned in `together()`, they go round each other and round things, a bump is felt by both, and nobody freezes between two acts.
- **Real contact.** Hands land on objects, on each other and on the beat, on an exact frame.
- **57 ready characters and 119 things to wear**, all recolourable, on any body.
- **Make your own** clothes, hair, faces, animals, robots, walks and moves, without touching the engine.
- **Characters with a nature.** Each has a walk, a resting face, energy and habits. Build families of them with classes.
- **56 kinds of animals** with their own gaits, faces and gear. Ride them, lead them, pet them, feed them.
- **Fights that write themselves.** 21 fighting arts at seven levels, heroes, one against many, 35 weapons, jousts on horseback: every blow lands on an exact frame. Cartoon fights: nobody bleeds.
- **Anybody against anybody.** Art and level are pieces of a design like a hat: a grandmother can be a legend of Wing Chun, and one sees it before the first blow.
- **Weapons that are worn.** One line in the design hangs a sword, bow or revolver on the body, with scabbard and strap. It is drawn along its line and put back the same way.
- **Shots with an answer.** Guns, arrows, thrown stars and knives leave a mark in wood, glass or metal, and people react.
- **Clothes as real cloth** in the hands: held up, shaken, put on one arm after the other.
- **Every frame depends only on its number**, so frames can be drawn in any order and in parallel.

## Quick start

**In your own project:** one command, Three.js and React come with it. The first scene is in [use it in your project](#use-it-in-your-project).

```bash
npm install stickman-3d-animation-engine
```

**With all examples, picture tools and guides:**

```bash
git clone https://github.com/krishna-notfound/stickman-3d-animation-engine.git
cd stickman-3d-animation-engine
npm run setup              # installs everything and draws an example. Safe to run again
npm run look -- Hello      # one picture of a whole performance, in out/look
npm run dev                # or open the live preview
```

No Node on your computer yet? `setup.cmd` on Windows, `bash setup.sh` on Mac and Linux bring it.

`npm run setup` installs [FFmpeg](https://ffmpeg.org) with winget, brew or apt if it is missing, the npm packages (Remotion, three.js, React Three Fiber, React, TypeScript) and a small Chrome without a window, both into this folder. `-- --plan` only shows what is missing, `-- --no-system` leaves your computer's programs alone. For the engine alone in your own project you need none of this: see [use it in your project](#use-it-in-your-project).

| Command | What it does |
|---|---|
| `npm run new -- Baker` | Starts a new character in `src/examples/Baker.tsx` |
| `npm run new -- Greeting scene` | Starts a small performance |
| `npm run shot -- Baker` | Full-size picture: four angles, both styles, five faces |
| `npm run look -- Greeting` | The whole performance in one picture |
| `npm run look -- Greeting 40 60` | Every frame from 40 to 60 |
| `npm run check` and `npm test` | Checks the types and more than 1200 rules of movement, contact and drawing |

### Examples

| Example | Shows |
|---|---|
| [`Hello`](src/examples/Hello.tsx) | One character walks in, turns and waves |
| [`OwnCharacter`](src/examples/OwnCharacter.tsx) | A ready character, a changed one, and a new one in a new jacket |
| [`Friends`](src/examples/Friends.tsx) | Two characters react, and a gift changes hands |
| [`Neighbours`](src/examples/Neighbours.tsx) | A girl goes round a woman, a cake changes hands over a counter, a cat with a fish runs into somebody |
| [`Startled`](src/examples/Startled.tsx) | They stroll in, something falls, and everybody answers in their own way |
| [`Family`](src/examples/Family.tsx) | Classes: a base, two children, a grandchild who can fly |
| [`Dressing`](src/examples/Dressing.tsx) | A jacket goes on arm by arm, a blanket is shaken out and laid over an arm |
| [`Crowd`](src/examples/Crowd.tsx) | Thirty characters at once |
| [`TwoStyles`](src/examples/TwoStyles.tsx) | One performance in 2D and 3D, side by side |
| [`Duel`](src/examples/Duel.tsx) | A fight written as nine lines of plain words |
| [`OldMaster`](src/examples/OldMaster.tsx) | A grandmother who is a legend teaches a viking |
| [`SwordDuel`](src/examples/SwordDuel.tsx) | Twenty seconds with swords: blades lock, one is lost, a stick has to do |
| [`SwordTaken`](src/examples/SwordTaken.tsx) | Empty hands take a sword away, and give it back |
| [`StaffAgainstFour`](src/examples/StaffAgainstFour.tsx) | A monk with a staff against four armed men |
| [`Ninja`](src/examples/Ninja.tsx) | Throwing stars, two swords at the hip, and a ninja who is gone in smoke |
| [`Shadow`](src/examples/Shadow.tsx) | Two guards at night, and somebody whom nobody hears |
| [`QuickDraw`](src/examples/QuickDraw.tsx) | Shots into a board and through a hat; everybody reacts, nobody is hurt |
| [`MassFight`](src/examples/MassFight.tsx) | One against five, written by the engine |
| [`Ride`](src/examples/Ride.tsx) | A rider mounts, trots and gallops past a herd |
| [`Runaway`](src/examples/Runaway.tsx) | A stubborn ox, a rope, and a farmer who does not let go |
| [`Cavalry`](src/examples/Cavalry.tsx) | Joust, duel, charge and archers on horseback |
| [`Invented`](src/examples/Invented.tsx) | A one-eyed creature and a robot, made only from custom parts |

## Make a character

### Pick a ready one

![All 57 characters](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/characters-3d.jpg)

```ts
role('grandmother', { at: [0, 0] })   // the look, and how she walks, rests and reacts
findRoles('india old')                // search by role, place, era or mood
```

[All characters in 2D](docs/characters-2d.jpg) · [Searchable list](.claude/skills/stick-character/references/catalogue.md)

### Change one

```ts
const LOOK = ROLES.wizard.extend({
  wear: [{ style: 'robe', color: '#8c2f4f' }],   // only the colour changes; the stars stay
  beard: null,                                   // null removes something
});
```

### Make one from scratch

```ts
const POSTMAN = character({
  build: 'thin',
  hair: { style: 'curly', color: '#7c4526' },
  wear: [
    { style: 'blazer', color: '#2f5fa8' },
    { style: 'police', color: '#2f5fa8' },
    { style: 'shorts', color: '#3b4152' },
    { style: 'school bag', color: '#8a5a34' },
  ],
  moustache: '#7c4526',
});
```

A character should be recognisable as a black shape. Start with one strong feature, then one main colour, then one clue to their job.

A typo gives a useful error: *wear.style "wizzard hat" does not exist. Did you mean "wizard hat"?*

### Build a family with classes

Use the short form for one character. Use a class when a type has its own actions, or when several types are related.

```ts
class Guard extends Person {
  static design = { hat: { style: 'police', color: '#33405f' }, outfit: { style: 'uniform', color: '#6f8fb8' } };
  restFace = 'bored';
  salute(t: number) { /* a new action */ return t + 38; }
}
class Captain extends Guard {
  static design = { hat: { color: '#7a1f2b' } };                    // the hat keeps its shape
  startle(t: number) { super.startle(t); return this.face('bored', t + 12); }
}
class Chief extends canFly(Captain) {}                              // a trait anyone can have
```

More: [classes and traits](.claude/skills/stick-character/references/classes.md)

## Clothes

![Part of the wardrobe](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/wardrobe-1.jpg)

[More: page 2](docs/wardrobe-2.jpg) · [page 3](docs/wardrobe-3.jpg) · [all in 2D](docs/wardrobe-2d.jpg)

Describe a new piece once. It works in both styles, fits every body, and skirts and capes move with the wearer.

```ts
defineWearable('postman jacket', {
  slot: 'over', color: '#2f5fa8', accent: '#ffd23f',
  make: (t) => {
    t.fill(t.color)
      .band(0.3, 0.36, t.accent)
      .buttons(t.accent, { from: 0.45, to: 0.85, count: 3 })
      .text('POST', { az: Math.PI, h: 0.6 })
      .collar(t.tone(t.color, 0.15))
      .sleeves(t.color, { length: 0.92 });
  },
});
```

<p align="center">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/OwnCharacter.gif" width="36%" alt="A detective, a postman in a new jacket who turns round, and a wizard in a red robe">
  <img src="https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/previews/Invented.gif" width="44%" alt="A green one-eyed creature levitates while a robot with a screen face watches">
</p>

### In the hands, and on

Clothes are real cloth until they are worn. They hang from the hands, fold, swing, and go on one arm after the other.

```ts
const jacket = held(a, 'leather jacket');
const up = jacket.holdUp(20);
jacket.putOn(up.end + 12);
```

![A jacket is held up and put on arm by arm, while a blanket is shaken out and laid over an arm](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/held-clothes.jpg)

`holdUp` `putOn` `takeOff` `shake` `throwOver` `foldOver` `hangOn` `lower` `drop`, for jackets, coats, shirts, scarves, hats, helmets, towels and blankets.

You can also define body parts, eyes, mouths, expressions, walks, moves and body shapes: [custom parts](.claude/skills/stick-character/references/custom.md) · [wearables step by step](.claude/skills/stick-character/references/wearables.md)

## Direct a performance

Time is in frames and distance is in metres. Actions return the frames that matter, so you can chain them.

```ts
a.face('angry', 6).talk(8, 50).point(b, 8, 30);   // A speaks with a gesture
b.lookAt(a, 12).face('worried', 38);              // B hears it, and reacts late
b.talk(58, 96).shrug(60);                         // B answers
const toss = a.throwAt(b, 110);                   // A throws something
b.receive(toss);                                  // B catches it
```

![Some of the actions](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/actions.jpg)

`walkTo` `turnTo` `climb` `jump` `sit` `dance` `fallOver` `lieDown` `sleep` · `lookAt` `face` `talk` · `nod` `shakeHead` `shrug` `wave` `startle` `laugh` `cry` `clap` `bow` `point` `think` `type` `idle` · `pickUp` `liftUp` `putDown` `carry` `strike` `throwAt` `receive` `drink` `push` · `give` `highFive` `hug`

### Together

```ts
const { a, b, cat } = together(() => {
  const a = actor({ at: [-2, 0] }), b = actor({ at: [0, 0] }), cat = animal('cat', { at: [-3, 0.3] });
  a.walkTo([2, 0], 0);                            // goes round b by itself, in the same time
  cat.bumps(b, 90, { on: [4, 0.3] });             // touches exactly on frame 90, and b staggers
  return { a, b, cat };
}, { solids: [{ at: [1, 0.4, -1], size: [1.5, 0.8, 0.5] }], frames: 200 });
```

Whoever is made inside sees the others and the `solids`, and lives between two acts: breath, balance, a look at whoever acts. Made outside, everybody does exactly what they are told, as before.

Objects follow the hands with `<InHand>`, `<Carried>`, `<Handed>`, `<Thrown>` and `<HeldTool>`, in both styles.

Full reference: [acting](.claude/skills/stick-character/references/acting.md)

## Animals

```ts
const h = horse({ coat: 'bay', facing: FACE.right, wear: ['saddle', 'bridle'] });
h.gallopTo([14, 1], h.trotTo([4, 0], 20));     // first the horse
hero.ride(h, 0);                               // then the rider: seat, stirrups and reins follow every gait

const dog = animal('dog'); dog.bark(20, 2);
herd('cow', 8, { at: [-8, -4], to: [8, -4] }); // each one moves differently
```

![56 kinds, from horse and elephant to parrot and mouse](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/animals-2d.jpg)

Planned footsteps in the right order for walk, trot, canter, gallop and more. Eight moods. Saddles, garlands, howdahs, harness. `ride` `lead` `pet` `brush` `feed` `milk` `hug` `fetch`, and a bird that lands on a hand.

![Getting on, trot, canter and gallop](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/riding.jpg)

Your own kind is a few lines with `extend`, `mixAnimals` or `defineAnimal`. Full reference: [animals](.claude/skills/stick-character/references/animals.md), [kinds, coats and gear](.claude/skills/stick-character/references/animal-kinds.md)

## Fights

```ts
// Let the engine write one
const f = fight(a, b, { style: 'martial', from: 20, seconds: 10, winner: 'a', seed: 3 });

// or write the blows yourself
fight(a, b, { from: 20, beats: ['a jab > b blocks', 'b hook > a ducks', 'a uppercut!! > b flies'] });

// or one against many
mob(hero, foes, { from: 0, seconds: 14, finish: 'ground punch' });
```

![A hero against five, in 2D and in 3D](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/fights.jpg)

Distance, footwork, contact, falling and getting up are looked after. You get back every hit with its frame, place, direction and power, for sparks, sound and camera.

### Arts, levels, and anybody against anybody

An **art** is how somebody moves, a **level** how good they are. Both go on any body, and every art works at every level against every other one.

```ts
const oma = role('grandmother', { look: fighter('wing chun', 'legend'), at: [-1.2, 0], facing: FACE.right });
const nils = role('viking', { look: fighter('street', 'basic'), at: [1.2, 0], facing: FACE.left });
fight(oma, nils, { from: 10, seconds: 13, stakes: 'friendly', pattern: 'lesson' });      // the engine writes it
fight(a, b, { from: 10, fighters: ['karate master', 'drunken expert'] });                // for this fight only
```

![Each art twice: how one stands in it, and one of its blows](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/fight-arts.jpg)

`beginner` `basic` `trained` `expert` `master` `legend` `godlike`: seen in how they stand, how they strike and how little they move when a fist comes ([all seven side by side](docs/fight-levels.jpg)). Ten patterns say what the fight tells, such as `lesson`, `trap`, `underdog`. Arts can be mixed, and your own is a few lines with `defineArt`: [arts and their words](.claude/skills/stick-character/references/arts.md)

### Weapons

With weapons, and with sparks, dust and trails:

```tsx
const duel = fight(a, b, { from: 4, weapons: ['katana', 'talwar'], beats: ['b cut > a parry', 'b bind', 'a rising cut!! > b disarmed', 'a threatens', 'b gives up'] });
// ...
<Weapons of={duel} frame={f} />
<FightEffects of={duel} frame={f} />
```

![Fights with weapons, and weapons worn on the body, in 2D and in 3D](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/weapons.jpg)

Empty hands can take them away: `'b overhead cut > a takes the sword'`, `'a hands it back'` ([five ways](docs/weapons-taken.jpg)).

Weapons are worn, drawn and put away:

```ts
const ken = actor({ look: ROLES.warrior.extend({ carry: [{ weapon: 'katana' }, { weapon: 'wakizashi' }] }) });
const out = ken.draws(20);          // hand to the grip, the blade out along its scabbard
ken.sheathes(out.end + 40);         // and back
```

`back` `hip` `belt` `low back` `thigh` `boot` `pouch`, for swords, daggers, axes, staffs, bows, rifles and revolvers, on every body and over every coat.

```ts
const shinobi = role('ninja', { at: [-3, 0], facing: FACE.right });
const there = shinobi.walkTo([0, 0], 0, { style: 'ninja run' });
const stars = shinobi.throwsStars([1.6, 1.1, -0.5], there + 8, { count: 3 });
shinobi.vanishes(stars[2].hit + 20);
```

![Four ninjas, a star in the air, a sword drawn from the back, and a ball of smoke](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/ninja.jpg)

Shots hit something, a mark stays, and people react:

```tsx
const board = target({ stuff: 'wood', box: [0.9, 1.5, 0.05], on: [1, 0, -0.9] });
const fire = [shot({ from: sheriff, to: board, at: 40, times: 3, every: 12, spread: 0.3 }), shot({ from: sheriff, to: thief, at: 110, part: 'hat' })];
// ...
<Struck of={board} frame={f} />
<Shots of={fire} frame={f} />
```

![A revolver out of its holster, holes in wood, and a hat that flies off](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/shots.jpg)

On horseback, on camels and on elephants:

```tsx
const m = joust({ who: knight, on: white }, { who: king, on: black }, { from: 4, winner: 'a' });
<Mounted of={m} frame={f} />   // animals, people, lances, sparks and dust
```

`joust` `mountedDuel` `charge` `archers` `against` `jumpOffAndFight`

Full reference: [fights](.claude/skills/stick-character/references/fights.md), [arts and levels](.claude/skills/stick-character/references/arts.md), [weapons, ninjas and effects](.claude/skills/stick-character/references/weapons.md), [shots and hits](.claude/skills/stick-character/references/shots.md), [on horseback](.claude/skills/stick-character/references/mounted.md)

## 2D or 3D

| | 2D | 3D |
|---|---|---|
| Looks like | A hand-inked drawing that always faces the camera | A solid toy with an ink outline |
| Light | Keeps its own colours. `tint` matches it to the scene | Takes the scene's lights and shadows |
| Best for | A drawn look | Close-ups, turning, moving cameras, crowds |
| Held objects | Always stand in front of the character | Sit in the real hand |

Choose for one figure, for one actor, or for everything inside:

```tsx
<Figure actor={a} frame={f} style="3d" />
actor({ look, style: '3d' })
<FigureSettings style="3d" art={{ ink: 0.7 }}> ... </FigureSettings>
```

`art` also sets outline colour, shading, limb thickness, and the colours of arms, legs, hands and feet.

![Eight angles in 3D](https://raw.githubusercontent.com/krishna-notfound/stickman-3d-animation-engine/main/docs/turnaround.jpg)

## Use it in your project

The engine is the folder `src/engine`. It needs `three`, `react` and `@react-three/fiber`, and nothing else.

```bash
npm install stickman-3d-animation-engine
```

Three.js, React and React Three Fiber come with it (npm 7 or newer). A project that has them already keeps its own.

It is plain JavaScript with types, so Vite, Next.js, Remotion and webpack take it as it is. In Next.js use it in a client component (`'use client'`). You can also copy the folder `src/engine` into your project and change it: it needs nothing else from this repository.

### React Three Fiber

```tsx
import { useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Figure, role, FACE } from 'stickman-3d-animation-engine';

function Actor() {
  const [frame, setFrame] = useState(0);
  useFrame(({ clock }) => setFrame(Math.floor(clock.elapsedTime * 30) % 150)); // your clock; the engine only wants a number
  const hero = useMemo(() => {
    const a = role('hero', { at: [-1.5, 0], facing: FACE.right });
    a.wave(a.turnTo(FACE.camera, a.walkTo([0, 0], 0) + 1));
    return a;
  }, []);
  return <Figure actor={hero} frame={frame} style="3d" camera={[0, 0.9, 6]} />;
}

export default () => (
  <Canvas shadows camera={{ position: [0, 0.9, 6], rotation: [0, 0, 0], fov: 30 }}>
    <hemisphereLight intensity={1.6} />
    <directionalLight position={[-4, 7, 5]} intensity={2.5} castShadow />
    <Actor />
  </Canvas>
);
```

### Remotion

Use `useCurrentFrame()` as the frame, inside `<ThreeCanvas>`. `src/demo/Stage.tsx` is a small stage you can copy.

### Camera and light

Every figure needs to know where the camera is. Pass `camera`, or put `<StageContext.Provider value={{ camera, light, tint }}>` around the scene. The 2D style also uses `light`, the direction toward your main light, for its shading and shadow.

## Speed

Measured on a laptop with Intel UHD graphics at 1080x1920, drawing one frame at a time in a headless browser. Other work was running, so treat the numbers as a guide.

| Characters | 2D | 3D |
|---|---|---|
| 1 | 0.11 s | 0.10 s |
| 10 | 0.20 s | 0.10 s |
| 30 | 0.43 s | 0.12 s |

Most of the first 0.1 s is the browser and the picture itself. In 3D, shapes are built once for each design, which takes a moment on the first frame. Test your own computer with `npm run speed`.

## How it works

```mermaid
flowchart LR
  A[Your commands] --> B[Footsteps, reaching, attention]
  B --> C[3D pose for one frame]
  D[Design and clothes] --> E
  D --> F
  C --> E[2D: ink drawing on a card<br>and a true shadow]
  C --> F[3D: tubes, skull, bean body<br>and cloth over the legs]
```

The face is the same drawing in both styles. In 3D it is projected onto the head.

## Current limits

- People walk on two legs. For four legs, wings or none at all, take an animal.
- Hands are mittens with a thumb. Fingers appear when they hold something with `<InHand>`, `<HeldTool>` or `<Carried>`.
- Cloth in the hands is simulated. Worn skirts and capes follow simple rules: a cape swings as one piece, and arms can pass through a wide skirt.
- The body is one stiff piece. It leans and twists but does not curve.
- `say()` shapes the mouth for English, Hindi and Hindi in Roman letters. Other languages follow loudness only, through `talk()`.
- In 2D, a held object is always in front of the character, and loose arms are drawn over ponchos and capes.
- Two characters who hug can overlap a little.

## Use it with an AI assistant

Open the folder in your tool and say what you want:

> Make a nervous baker and a proud customer. The baker drops the cake.

> Ek kisaan apne bail ko khichta hai, bail bhaag jaata hai aur kisaan rassi pakde ghisatta hai.

| Tool | What it reads by itself |
|---|---|
| **Google Antigravity** | [`AGENTS.md`](AGENTS.md), nine skills in [`.agents/skills`](.agents/skills), rules in [`.agents/rules`](.agents/rules). Start one by hand with `/character-fights` |
| Claude Code | `CLAUDE.md` and the same nine skills in `.claude/skills` |
| Codex, Cursor, Gemini CLI and others | `AGENTS.md`, which names the skill for each job |

`stick-character` leads, `character-design` `character-clothes` `character-acting` `character-animals` `character-fights` `character-custom` do the work, `character-review` looks at the result like a strict viewer, `engine-change` is for contributors. They are short and concrete, so that small models manage too, and a test checks that every command, path and name in them exists.

## Contributing

New clothes, animals, moves, faces and clearer words are all welcome. [CONTRIBUTING.md](CONTRIBUTING.md) shows where each of them goes and which rules keep the engine working. Please be kind: [code of conduct](CODE_OF_CONDUCT.md). Weaknesses: [security](SECURITY.md).

## Licence

[MIT](LICENSE) © krishna-notfound. You can use the engine and its characters in personal and commercial work.

**Remotion is separate.** The demos and picture scripts use [Remotion](https://www.remotion.dev), which has its own licence. It is free for individuals and small companies, but larger companies need a paid licence. See [remotion.dev/license](https://www.remotion.dev/license). The engine in `src/engine` does not use Remotion, so you can use it without one.
