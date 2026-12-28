---
name: character-acting
description: Directs stick characters - walking, talking, looking, reacting, giving, throwing, sitting, lying, dancing, hugging, falling, crowds, somebody dragged by a rope. Use it whenever somebody has to do something, for a small scene, a gag or a dialogue, when acting looks stiff or unreadable, or the user says "scene banao", "acting", "ye chalta hua dikhao", "baat karte hue".
---

# Direct a performance

Long guide with every command: `.claude/skills/stick-character/references/acting.md`.

1. **Write 3 to 5 beats before any code.** Each is one action and one reaction. *She comes in, sees the cake, looks round, takes a bite, the baker stands behind her.*
2. `npm run new -- CakeThief scene`, then edit the acting in `src/examples/CakeThief.tsx`.

   ```ts
   const a = role('student', { at: [-1.7, 0], facing: FACE.right, seed: 1 });
   const b = role('grandmother', { at: [0.5, 0], facing: FACE.cameraLeft, seed: 2 });
   const there = a.walkTo([-0.5, 0], 0);            // the frame of arrival
   a.turnTo(FACE.cameraRight, there + 1);
   b.lookAt(a, there - 8).face('happy', there + 4);
   a.wave(there + 10, 2).talk(there + 10, there + 40);
   ```
3. **Look:** `npm run look -- CakeThief`; a quick moment frame by frame: `npm run look -- CakeThief 40 60`. Open the picture. Would somebody understand it without sound?

## What makes it look professional

- **Chain the times** from what commands return, never write them by hand.
- **Reactions come late:** cause, 4 to 8 frames, eyes, then body. Two people never react on the same frame.
- **Eyes first:** `lookAt` before every reach, turn and answer. It takes people and animals.
- **Move sharply, then hold** 15 to 30 frames, so that the pose can be read.
- **Faces to us:** `FACE.cameraRight` on the left, `FACE.cameraLeft` on the right.
- **Hands have a job:** hold, point, `handsOnHips`, `foldHands`. Hanging arms look dead.
- A weapon somebody wears (`carry` in the design): `a.draws(20)`, `a.sheathes(90)`; more in `.claude/skills/stick-character/references/weapons.md`.
- Reaching something: `walkTo(a.standNear(point, t), t)` first, then `pickUp`.
- Several people: make and direct them inside `together(() => { ... return { a, b }; }, { frames: 200 })`. They then go round each other, and nobody freezes between two acts.
