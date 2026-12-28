# Acting

Time is in frames, 30 per second. Distances are metres. `[x, z]` is a spot on the floor: `x` is right, `z` is toward the camera. `[x, y, z]` is a point in space, with `y` up. Heads are near `y` 1.4.

Give commands to each actor **in time order**.

## Moving

| Command | Returns |
|---|---|
| `walkTo([x, z], t, { style })`: `walk stroll hurry run sprint sneak tired old strut soldier march machine`, `'ninja run'`, `'edge walk'` (on a ridge or beam), `prowl`. Leave `style` out: body, role and mood decide. `via: [[x, z]]` walks round corners, `turn: false` walks backwards | arrival frame |
| **Several people.** In step: `const s = inStep(men, metres); men.forEach((a, i) => a.walkTo(goal[i], t, s))`, all the same way. Without order: `const r = ownRhythm(a, 'A-3'); a.walkTo(goal, t + r.late, r)` | `s.halt(t)`; arrival frame |
| `turnTo(FACE.camera, t)` | end frame |
| `walkTo(actor or animal, t, { gap: 0.5 })`: walk up to somebody, also one who is moving | arrival frame |
| `turnToward(actor, animal or point, t)`: **turn to the one you talk to**, still a little open to us. `{ open: 0 }` faces them fully | end frame |
| `standNear(point, t)`: where to stand to reach something | `[x, z]` |
| **In rooms and cabins:** `reachTo(a, point, t)` (the hand is exact, with a step if needed; `standNear(point, t)` gives only the place), `sitDown(a, { at: [x, y, z], facing }, t, { close, along })`, `a.standUp(t)`, `squeezeTo` `letPass(a, b, t)` `duckTo` `stepOver` `turnRound` `slideAlong` `legsIn` `useDoor` `useDrawer`: `src/engine/moves.ts`. They wait until the actor is free: go on from the frame they return | end frame; `{ there, end }`; door: `{ angle, end }` |
| `climb(stairs, t, { down })`; `climbLadder(a, ladder({ at, facing, height }), t, { down })`; into and out of a cab or truck: `climbBy(a, t, { feet: [step], grips: [handle], to: [x, y, z], back })` | end frame |
| `push((f) => [x, y, z], t, until, 'cart')`: lean on something and push; the name goes into the log. Combine with `walkTo` | the actor |
| `jump(t, height)` `sit(t, { height: 0.42, back: 0.3, front: 0.2 })` (the seat is solid; `front`: metres from the hips to its front edge) `bow(t)` `foldHands(t, { until, begging: true })` (greeting, prayer, or pleading) | the actor |
| `dance(t, until, { style, beat })`: `bounce disco twist bhangra` | the actor |
| `fallOver(t, { way: 'back', until })` | `{ hit, end }` |
| `lieDown(t, { until })` | `{ down, end }` |
| `lieOn(t, 'bed', { leg: 'up' })`: lie in a hospital bed, on a sofa, bench or the ground | `{ down, end }` |
| `watchFights({ ...actors })`, once, after `fight()` or `mob()`: everybody with `background = true` follows the fight; own `lookAt` wins | nothing |
| `blanket('chest', t)`: a blanket over somebody who lies or sits | the actor |
| `jumpTo([x, z], t)`: jump down from a platform, up onto it, or over something; `{ quiet: true }` lands low, a hand on the ground | end frame |
| `draws(t)` `sheathes(t)`: the weapon from `carry` in the design, see `weapons.md` | `{ grab, free, end }`, `{ found, in, end }` |
| `throwsStars([x, y, z], t, { count: 3 })`: throwing stars that stick there | list of `{ release, hit }` |
| `vanishes(t)` `appears(t)`: gone in a ball of smoke, or out of it | frame of the burst; end frame |

A walk covers about 1.5 m per second; a run, about 3.4 m. `FACE`: `camera right left away cameraRight cameraLeft`. `until` is the frame they start getting up; leave it out to stay down.

To sit: `height` is the top of the seat, and the hips go `back` metres behind the feet. So put the seat's middle 0.3 m behind the actor, on the side the back faces, and turn the actor about 45 degrees to the camera (`FACE.cameraRight`). Seen from straight ahead, sitting looks like standing.

### Under a roof: a car, a hut, a cockpit

Who sits in something with a roof stays inside, hat and all: too tall, they bend a little; thrown about, they stop softly before roof and walls. Hand over the room and wrap your own movement:

```ts
const room = cabin([-0.7, 0, -0.7], [0.7, 1.3, 0.7]);              // inside measures, corner to corner
a.sit(-20, { height: 0.42, until: 400 });
const kept = insideOf(a, room);
a.override(0, 400, (p, t) => {
  if (kept.asks(p)) return;                                        // it looks once how tall they are
  kept.bend(p);
  const was = stoodAt(p);
  const jolt = 0.05 * Math.sin(t * 0.9);                           // your movement: here a bumpy road
  p.headCenter[1] += jolt; p.torsoTop[1] += jolt * 0.7;
  kept.hold(p, was, t);
});
```

For a model of your own take its triangles: `roomOf([{ name: 'the car', pos, index }], { x: [-1, 1], y: [0, 2], z: [-1, 1] })`, corners and numbers as in a three.js geometry. All of it is in the metres of the thing: here it stands at the origin. For one that drives, do this first and move the points of `p` with it afterwards. Who does not fit at all is named in `a.problems`, and `npm run look` prints that.

### In bed, under a blanket

```ts
raju.lieOn(0, 'bed', { leg: 'up', cast: true });   // t 0: lies there from the first picture
raju.blanket('chest', 0).face('sad', -5, 0).lookAt(doctor, 10);
raju.blanket('over', 60);                           // both hands pull it over the face, 30 frames
```

Where: `'ground'`, the middle of any flat top `[x, y, z]`, or a berth, which says where head, feet and pillow are. A place that knows its furniture finds it by name: `'bed' 'sofa' 'bench' 'charpai' 'stretcher'`. With `t` above 0 they walk there, sit on the edge and lie down. The bed and the first `at` need not match.

- `until`: starts getting up. `head: 'right'` where there is no pillow; a pillow decides by itself. `toward`: where the camera is, if not in front (`FACE.right`).
- `leg: 'up'`: a sling over a hospital bed, a cushion elsewhere (`hold: 'cushion'`). `cast: true`: plaster on that leg.
- The face turns to the viewer. `lookAt talk face point hand nod` work as when standing. After `fallOver` and `lieDown` it turns to the viewer too, and looks up again in `sleep`.
- `blanket(place, t, { color })`: `off knees waist chest chin nose over`. The first call lays it there, later calls pull it with the hands. It is drawn by itself. For somebody who sits, call `sit` first.
- Film across the bed, or from its foot. In an upright picture a whole bed is small: go close to the face for the feeling.

### On a platform, up and down

Actors made by a place stand on what is there: `walkTo` follows it, steps up and down stairs, and jumps where the edge is higher than 0.34 m.

After a walk the character is in profile. Turn them before they talk:

```ts
const there = a.walkTo([-0.5, 0], 0);
a.turnTo(FACE.cameraRight, there + 1);
```

Stairs: `const s = stairs({ at: [0, 0], facing: FACE.right, count: 5 })`, then `actor({ ground: s.ground })` and `a.climb(s, t)`. Draw a box at each of `s.treads`.

## Face, eyes and voice

| Command | Notes |
|---|---|
| `face(name, t)` | `neutral happy smile smug shock worried angry bored sad curious laugh asleep cry love dizzy effort`. Serious, without comic signs: `grave uneasy afraid strained alarmed weeping` |
| `lookAt(actor, animal, [x,y,z] or null, t)` | Eyes lead and the head follows. `null` looks ahead |
| `say('Hello there!', t0, t1)` | **Best choice for speech.** Right mouth shapes for the words, no sound file needed. English, Hindi, or Hindi in Roman letters |
| `talk(t0, t1)` | Mouth movement. About 6 frames per syllable. The mood of the face stays |
| `talk(t0, t1, (f) => loudness)` | Follow real sound, 0 to 1 |

These are the only names. Voice moods such as `excited` or `calm` belong to the voice script, not to `face`. A face stays until the next one. `face(name, -5, 0)` sets the starting face with no head movement. `relax(t)` goes back to rest.

## Gestures

| Command | Length |
|---|---|
| `nod(t, times)` `shakeHead(t, times)` | 9 to 10 frames each |
| `shrug(t)` `startle(t)` | 26 |
| `wave(t, waves)` | 18 + 8 per wave |
| `clap(t, times)` | 10 + 7 per clap |
| `point(point, actor or animal, t, hold)` | 16 + hold |
| `laugh(t, frames)` `cry(t, until)` `sleep(t, until?)` | as given |
| `handsOnHips(t, until?)` `think(t, until?)` `type(t, until, { at })` | hold until released |
| `idle(t, until)` | Small habits, so nobody stands frozen |
| `releaseHand('L', t)` | 10 |

## Something happens: `reactTo`

`reactTo(people, { at, place, kind, strength }, { name: 'what this one does' })`. People: an actor, a list, a record, animals. Give it after all other orders; what hands hold, who sits, rides or walks is found by itself.

- `place`: `[x, y, z]`, an actor, or `(f) => [x, y, z]`. `strength`: 0.2 a cup breaks, 1 a blast near by. `loud: false`: who looks there sees it first. `flee: true`: some run, where there is room. `long`: frames it stays worth a look.
- Words: `ducks freezes shields grabs clings points leans in covers mouth covers ears steps back runs goes on` · `jumps claps raises a fist smiles wipes eyes hugs` · `hides face looks away scratches neck shrinks` · `sinks comforts shakes head holds head` · `laughs giggles slaps knee does not get it`. More exactly: `{ does: 'grabs', whom: chintu, late: 6, brave: 0.9, after: 'sad', hands: 'L' }`.
- `reactTo(...).tell()` says who does what and when. Own ones: `defineReaction`, `defineOccasion`.

## Two people

| Command | Stand | Returns |
|---|---|---|
| `a.give(b, t)` | 0.8 to 1.2 m apart | `{ take, end, from, side, at }` |
| `a.give(b, t, { width: 0.36 })`: a tray, a box. For a moment four hands hold it | 0.8 to 1.1 m | the same |
| `a.give(b, t, { over: 0.9 })`: over a counter 0.9 m high, or `over: { at, size }`. Too wide for the arms: it is put down and slides | each close to the edge | `laid` too |
| `sitBeside(a, b, t)`: on the bench where b sits, as near as two bodies allow | b sits already | frame when they sit |
| `a.bumps(b, 60, { on: [4, 0] })`: runs into b, touches on frame 60, both feel it. Commands of b first | far enough to walk there | `{ frame, at, way, power, end, calm }` |
| `a.highFive(b, t)` | 0.7 to 1.1 m | `{ hit, end }` |
| `a.hug(b, t, hold)` | 0.5 m, face to face. The tall one bends to a child, both faces open to a camera at +z (else `{ viewer: radians }`), then a hand stays on the shoulder (`{ stays: false }`: none). | `{ close, end }` |
| `const toss = a.throwAt(b, t)` then `b.receive(toss)` | 1.5 to 4 m | `{ release, land }` |

## All of them together: `together`

```ts
const play = together(() => {
  const a = actor({ at: [-2, 0], seed: 1 }), b = actor({ at: [0, 0], seed: 2 });
  a.walkTo([2, 0], 0);          // round b, in the same time
  return { a, b };
}, { solids: [{ name: 'crate', at: [1, 0.4, -1], size: [0.8, 0.8, 0.8] }], frames: 200 });
```

- Whoever is made inside goes round the others and round `solids`, ends beside somebody and not in them, and lands from a jump with weight. Tell the one who stands or goes first the commands first; who is told later gives way.
- Between two acts they breathe, shift their weight and look at whoever acts. `life: false` switches that off for all, `a.hold(t, until)` for a pose held on purpose.
- Two walks one after the other become one way without a stop. `a.goesUntil(80)`: the last walk arrives exactly then.
- On purpose close: `walkTo(goal, t, { past: b })`. A way of your own: `via`.
- `a.keeps('stir', t, { at: [1.2, 1, 0.3] })`: work that goes on, also `wipe knead tap stroke fan`.

## Objects

```tsx
const pick = a.pickUp([0.3, 0.05, 0.1], t);             // { grab, end, side }
const lift = a.liftUp([0.4, 0.17, 0], t);               // both hands: { grab, end }
const put = a.putDown([1.6, 0.17, 0], later);           // { release, end }
a.carry(t, { width: 0.34 });                             // hold a box that is already in hand
const hit = a.strike([0.4, 1, 0], t, { tool: 0.3 });    // { hit, end, side }
const sip = a.drink(t, 'R');                            // { sip, end }
```

| Draw it with | Put inside |
|---|---|
| `<InHand actor={a} frame={f} side={pick.side}>` | Any object, upright, grip at `[0, 0, 0]` |
| `<Carried actor={a} frame={f}>` | A box in both hands, centred |
| `<Handed from={a} to={b} frame={f} give={g}>` | Something given |
| `<Thrown actor={a} frame={f} toss={toss}>` | Something thrown. It stays with whoever catches it |
| `<HeldTool actor={a} frame={f} strike={hit}>` | A tool, standing upright |

Small things that lie on the open hand, coins or a key: `<InHand grip="palm" ...>`, built flat with their underside at 0.

Before the grab and after the release, draw the object at its own place in the scene:

```tsx
{f < pick.grab ? <Ball r={0.06} at={[0.3, 0.05, 0.1]} /> : <InHand actor={a} frame={f} side={pick.side}><Ball r={0.06} /></InHand>}
```

**To start a scene already holding something**, begin before frame 0: `a.carry(-20)`, or `a.hand('R', -20, { right: 0.16, up: 0.36, forward: 0.3 })`.

`throwAt` also takes a point: `a.throwAt([1.2, 0.05, 0], t)`. For something dropped, knocked away or let go with both hands, use `flight`. It gives a true arc and stays where it lands:

```tsx
const drop = 60;
const from = a.handPoint(drop, 'R');
const path = flight(from, [0.9, 0.06, 0.2], drop, drop + 18);   // from, to, start frame, landing frame
// f < drop ? <Carried actor={a} frame={f}><Cake /></Carried> : <group position={path(f)} rotation={[0, 0, (Math.min(f, drop + 18) - drop) * 0.3]}><Cake /></group>
```

Props are usually 0.1 to 0.35 m. A box for `carry` or `liftUp` is 0.34 m wide unless you pass `width`. Build them from `Box`, `Cyl` and `Ball` in `src/demo/kit`.

## Clothes and cloth in the hands

Name something the actor wears. Until it is put on, it is real cloth in the hands: it hangs, folds and swings. `<Figure>` draws it by itself.

```ts
const jacket = held(a, 'leather jacket');    // also a coat, shirt, scarf, hat or helmet
const up = jacket.holdUp(20);                // both hands, before the chest
const on = jacket.putOn(up.end + 12);        // arm by arm; worn from on.end
a.face('smile', on.end + 4);

const towel = held(b, { cloth: 'towel', color: '#7fb0c8' });   // or 'blanket', or any size: [width, height]
towel.throwOver(10);                         // over the shoulder
```

| Act | |
|---|---|
| `holdUp(t, { up, aside })` `shake(t)` `lower(t)` `drop(t)` | `aside: 0.4` holds it beside the body |
| `putOn(t, { first: 'L' })` `takeOff(t)` | About 66 and 58 frames. Shorter than 40 looks rushed |
| `throwOver(t, { side })` `foldOver(t, { side })` | Over a shoulder, over a forearm |
| `hangOn(hook, t)` | `hook` is a point. Draw the hook yourself, within reach |

- Every act returns `{ start, end }`. Start the next one after `end`.
- Before the first act it is in his hands. `held(a, 'scarf', { from: [1, 1.4, 0] })` hangs it on a hook instead.
- Do not move the same hands with other commands during an act.
- Built-in outfits such as `suit` and `jacket` cannot be held. Use the wardrobe: `leather jacket`, `blazer`, `trench coat`.

Fingers close round things by themselves in `<InHand>`, `<HeldTool>` and `<Carried>`. If the hold is wrong, say it: `grip="handle"` (or `thick flat rim rope cloth`). `grip={false}` draws none. In the drawn style a held thing is before or behind the body together with its arm, so the far hand never covers the face. To show it all the same: `layer="front"`.

## The stage

```tsx
<Stage shots={[{ f: 0, pos: [0, 1.25, 5.4], look: [0, 0.85, 0] }, { f: 100, pos: [0, 1.2, 4.4], look: [0, 0.9, 0] }]}>
```

- `shots` moves the camera smoothly from one entry to the next. Add `cut: true` to jump instead.
- `pos` is where the camera is, and `look` is what it points at. A smaller `z` is closer. At `z` 5.4 you see about 2.9 m from top to bottom.
- If someone falls, keep `look` near `y` 0.6 and stay at `z` 5 or more, or they drop out of the picture.
- In `usePlay(() => { ... return { a, b, pick }; })`, return every actor and every result that the drawing needs.
- `demo` at the end of the file sets the size and length. Match `frames` to the end of your last action plus about 30.

## Finer control

- A hand anywhere: `a.hand('R', t, [0.5, 0.9, 0])`, or measured from the hips: `a.hand('R', t, { right: 0.2, up: 0.4, forward: 0.3 })`. For the left hand `right` is negative.
- A body part for a moment: `a.pulse('lean', t, 0.15, 6, 20, 10)` is 6 frames in, hold 20, 10 out. Useful: `lean sway crouch headRoll headPitch squash twist lift tears sweat`. Pulses add up.
- To keep feet from sliding, move people only with `walkTo`, `turnTo`, `climb` or `step`.
- A neck nods 20 degrees, leans back 22, tilts 16, turns 65 against the trunk. More comes from `lean`, `twist`, `turnTo`. `keepNeck(a, from, until)` holds your own movements to it; `reactTo`, `hug` and pilots do it by themselves.

## A conversation that always works

```ts
a.face('angry', 6).talk(8, 50).point(b, 8, 30);   // A speaks with a gesture
b.lookAt(a, 12).face('worried', 38);              // B hears it, and reacts late
b.talk(58, 96).shrug(60);                         // B answers
a.startle(104);                                   // A reacts
```
