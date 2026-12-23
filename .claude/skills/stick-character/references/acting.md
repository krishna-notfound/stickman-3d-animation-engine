# Acting

Time is in frames, 30 per second. Distances are metres. `[x, z]` is a spot on the floor: `x` is right, `z` is toward the camera. `[x, y, z]` is a point in space, with `y` up. Heads are near `y` 1.4.

Give commands to each actor **in time order**.

## Moving

| Command | Returns |
|---|---|
| `walkTo([x, z], t, { style })`: `walk sneak run tired strut machine` | arrival frame |
| `turnTo(FACE.camera, t)` | end frame |
| `turnToward(actor or point, t)`: **turn to the one you talk to**, still a little open to us. `{ open: 0 }` faces them fully | end frame |
| `standNear(point, t)`: where to stand to reach something | `[x, z]` |
| `climb(stairs, t, { down })` | end frame |
| `push((f) => [x, y, z], t, until)`: lean on something and push. Combine with `walkTo` | the actor |
| `jump(t, height)` `sit(t, { height: 0.42, back: 0.3 })` `bow(t)` | the actor |
| `dance(t, until, { style, beat })`: `bounce disco twist bhangra` | the actor |
| `fallOver(t, { way: 'back', until })` | `{ hit, end }` |
| `lieDown(t, { until })` | `{ down, end }` |
| `lieOn(t, 'bed', { leg: 'up' })`: lie in a hospital bed, on a sofa, bench or the ground | `{ down, end }` |
| `blanket('chest', t)`: a blanket over somebody who lies or sits | the actor |
| `jumpTo([x, z], t)`: jump down from a platform, up onto it, or over something | end frame |

A walk covers about 1.5 m per second; a run, about 3.4 m. `FACE`: `camera right left away cameraRight cameraLeft`. `until` is the frame they start getting up; leave it out to stay down.

To sit: `height` is the top of the seat, and the hips go `back` metres behind the feet. So put the seat's middle 0.3 m behind the actor, on the side the back faces, and turn the actor about 45 degrees to the camera (`FACE.cameraRight`). Seen from straight ahead, sitting looks like standing.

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
| `face(name, t)` | `neutral happy smile smug shock worried angry bored sad curious laugh asleep cry love dizzy effort` |
| `lookAt(actor or [x,y,z] or null, t)` | Eyes lead and the head follows. `null` looks ahead |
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
| `point(target or actor, t, hold)` | 16 + hold |
| `laugh(t, frames)` `cry(t, until)` `sleep(t, until?)` | as given |
| `handsOnHips(t, until?)` `think(t, until?)` `type(t, until, { at })` | hold until released |
| `idle(t, until)` | Small habits, so nobody stands frozen |
| `releaseHand('L', t)` | 10 |

## Two people

| Command | Stand | Returns |
|---|---|---|
| `a.give(b, t)` | 0.8 to 1.2 m apart | `{ take, end, from, side }` |
| `a.highFive(b, t)` | 0.7 to 1.1 m | `{ hit, end }` |
| `a.hug(b, t, hold)` | 0.5 m, face to face. Gives both the `love` face | `{ close, end }` |
| `const toss = a.throwAt(b, t)` then `b.receive(toss)` | 1.5 to 4 m | `{ release, land }` |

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

## A conversation that always works

```ts
a.face('angry', 6).talk(8, 50).point(b, 8, 30);   // A speaks with a gesture
b.lookAt(a, 12).face('worried', 38);              // B hears it, and reacts late
b.talk(58, 96).shrug(60);                         // B answers
a.startle(104);                                   // A reacts
```
