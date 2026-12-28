# CLAUDE.md

Cartoon stick characters for React Three Fiber. One performance, drawn as flat 2D ink or solid 3D figures.

**To design a character, make clothes or direct acting, use the `stick-character` skill** in `.claude/skills/stick-character/SKILL.md`. If your tool does not load skills, read that file and follow it.

## Commands

```bash
npm run new -- Baker            # start a character, or: npm run new -- Greeting scene
npm run shot -- Baker           # full-size picture
npm run look -- Greeting        # the whole performance in one picture
npm run check && npm test       # after changing the engine
npm run catalogue               # after adding a role or a wearable
npm run wear -- boots foot      # something worn, in thirteen poses and both styles
```

## Changing the engine

| Path in `src/engine` | Purpose |
|---|---|
| `actor.ts` | Footsteps, actions, attention, posing, personality |
| `design.ts` | The character maker, merging of designs, helpful errors |
| `person.ts` `traits.ts` | Base classes and mixins |
| `draw.ts` | 2D ink. `paintFace` and `paintMouth` also draw the face of the 3D style |
| `solid/` | 3D shapes: head, torso, limbs, materials, and `Sculpt`, the shape builder |
| `shape.ts` | Head and body shapes shared by both styles, skirts, and drawing solid parts as 2D ink |
| `tailor.ts` `wear.ts` `wardrobe.ts` | Tools for making clothes, layering, and the ready-made pieces. `node scripts/hang-table.ts` measures cloth on bent and sitting bodies |
| `bands.ts` | Boot shafts, cuffs and bangles: they follow the limb and fit it |
| `held/` | Clothes and cloth in the hands: `solver` (cloth), `shape` (patterns), `held` (the acts), `ink` and `HeldSolid` (drawing), `Grip` (fingers round things) |
| `fight/` | Fights. `moves.ts` is the registry, `rig.ts` the body, `script.ts` is `fight()`, `mob.ts` one against many. Look with `node scripts/fight-strip.ts`, measure with `node scripts/fight-table.ts` |
| `fight/skill/` | How good somebody is and what a fight tells: `levels.ts` the seven levels, `manner.ts` how each one looks (`LOOKS`), `mind.ts` who sees what in time, `patterns.ts` the stories, `who.ts` what the ready people can do |
| `fight/arts/` | The arts, one file each, listed in `all.ts`. An art is data (`defineArt`, example `boxing.ts`) with its own moves and stances. Look and measure with `node scripts/fight-art.ts "tiger" expert`; one blow at all levels: `node scripts/fight-ladder.ts "cross"` |
| `fight/blades/ways.ts` `takes.ts` | Weapons that change hands. Who holds one is asked for a frame: `tool.ownerAt(t)` |
| `fight/blades/` | Weapons and fights with them. `weapons.ts` is the registry of things, `tool.ts` one weapon in time, `cuts.ts` cuts and parries. Look with `node scripts/blade-strip.ts`, measure with `node scripts/blade-table.ts` |
| `fight/mounted/` | Fights on horseback. `rider.ts` the body in the saddle, `blows.ts` one blow solved from its contact, `ways.ts` where the animals run, `leave.ts` falls. Look with `node scripts/mounted-strip.ts`, measure with `node scripts/mounted-faults.ts` |
| `carry/` | Weapons worn on the body: `places.ts` where they hang, `gear.ts` drawing and putting away, `guns.ts` and `arsenal.ts` more weapons, `throws.ts` stars. Look with `node scripts/draw.mjs Carry-3d 20,50 1 '{"act":true}'` |
| `fight/shots/` | Shots and hits: `shot.ts` one shot from trigger to mark, `target.ts` things that can be hit, `react.ts` people who are, `marks.ts` holes and dents, `Shots.tsx` draws it |
| `fight/effects/` | Trails, sparks, dust, impacts, fire and energy: flat shapes, one mesh, drawn anew for every frame |
| `room.ts` `inside.ts` | Who sits under a roof stays inside: `room.ts` the room as points and who fits in it, `inside.ts` bending and holding one person. Check: `npm test -- inside` |
| `aboard.ts` | Somebody whom a moving thing carries: `ridesIn()`. Points stay places of the world. Check: `npm test -- carried` |
| `scene.ts` `company.ts` | `together()`: whoever is made inside knows of the others. `bodies.ts` what a body fills, `bump.ts` one runs into another, `life.ts` what they do between two acts. Made outside, nothing of it may change a frame. Check: `npm test -- together` |
| `across.ts` | Something solid between two who give each other something |
| `drag.ts` | Somebody dragged by a rope: `actor.draggedBy()`, and `runaway()` in `animals/together.ts`. Measure with `node scripts/drag-strip.ts belly`, `draw` behind it makes a strip |
| `custom.ts` | Registry of user-defined parts |
| `Character.tsx` `Character3D.tsx` `Figure.tsx` `hands.tsx` | React components |
| `animals/` | Animals: `creature.ts` (commands and footsteps), `quadruped.ts` `families.ts` `bird.ts` (bodies), `gaits.ts`, `design.ts`, `kinds/` (looks), `loft.ts` `skin.ts` `gear.ts` (one mesh per animal), `ride.ts` `together.ts` (with people), `herd.ts` |
| `presets/` | Ready-made characters. Optional: nothing in the core may import them |

- Every frame is a pure function of its number. Never use `useFrame()`, `Math.random()` or `Date.now()`; use `seeded()`.
- `src/engine` imports only `three`, `react`, `@react-three/fiber` and its own files. Remotion is for demos.
- Imports in `.ts` files keep the `.ts` ending, because the tests run directly in Node. For the same reason, no enums or parameter properties.
- Add, do not break: existing names and looks must stay the same. Other projects copy `src/engine`.
- Move characters only with `walkTo`, `turnTo`, `climb` or `step`, or their feet will slide.
- An animal draws the same number of points on every frame: shrink a part to 0.0001 instead of leaving it out.
- Only bodies belong in the engine, and what a body wears, holds or sits on. Vehicles are samples in `src/examples`.
- New engine behaviour needs a check in `scripts/test-engine.ts` or `scripts/test-animals.ts` and a line in the skill's `references/`.
- A new move of an art has styles of its own, never `street boxing martial hero mass sword`: those are the pools of fights without levels, and these have to stay as they are. `npm test -- fight-levels` compares them by their sums.
- 2D cards are fitted to the pose and kept in main memory. Undoing either makes crowds several times slower.
- Look at a picture of every visual change, in both styles, before calling it done.
- Skills are edited in `.claude/skills` only. `npm run sync-skills` copies them, with their guides, to `.agents/skills` for Antigravity and other tools; `npm test -- agents` checks both, and `npm test -- guides` runs the code in the guides for fights, weapons and shots.
