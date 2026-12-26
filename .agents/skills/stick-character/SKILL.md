---
name: stick-character
description: Design cartoon stick characters and direct their acting with this repo's character engine (flat 2D ink or solid 3D, from the same code). Use it whenever the user wants a character, actor, mascot, hero, villain, robot or crowd; an animal, a rider or a herd; wants to change clothes, hair, colours or body; wants a new hat, dress or prop to wear; wants a character to walk, talk, dance, fall, hug, throw, fight or react; or asks for a stickman animation, even if they do not mention the engine.
---

# Stick characters

You design who is on screen and decide what they do and when. The engine handles footsteps, balance, reaching, eyes, cloth, drawing and light. This skill leads; the others know the details.

Run commands from the folder with `package.json`. If `node_modules` is missing, run `npm install` once.

## Which job is it?

| The user wants | Skill | Guide in `references/` |
|---|---|---|
| A person: ready, changed, new, a family | `character-design` | `characters.md`, `catalogue.md`, `classes.md` |
| Clothes that do not exist; dressing, carrying clothes | `character-clothes` | `wearables.md`, `acting.md` |
| Somebody does something: a scene, a gag, a dialogue | `character-acting` | `acting.md` |
| Animals, riding, leading, a herd | `character-animals` | `animals.md`, `animal-kinds.md` |
| A fight, weapons worn and drawn, ninjas, shots, on horseback, sparks and fire | `character-fights` | `fights.md`, `arts.md`, `weapons.md`, `shots.md`, `mounted.md` |
| A robot, a monster, new faces, walks, moves | `character-custom` | `custom.md` |
| Something looks wrong, or before you say "done" | `character-review` | |
| The engine itself has to change | `engine-change` | |

**Several at once?** Work in this order: people, clothes, animals, then what they do, then the fight, then the review.

## The way from a wish to a picture

1. **Say back in two sentences** what you understood: who, where, what happens, how it ends. Choose sensible things yourself; ask only what changes the result.
2. **Write 3 to 5 beats.** Each is one action and one reaction.
3. **Take ready people and animals first,** with one change. New ones only where the story needs them.
4. **Start the file:** `npm run new -- Baker` for a character, `npm run new -- CakeThief scene` for a performance. Edit it in `src/examples/`.
5. **Draw early:** `npm run shot -- Baker` or `npm run look -- CakeThief`. Open the picture, repair the weakest thing, draw again.
6. **Review** with `character-review`, then tell the user the path of the picture and what is still weak.

## 2D or 3D?

The same code draws both. Set it once around everything:

```tsx
<FigureSettings style="3d"> ... </FigureSettings>
```

- `3d`: solid figures that take the scene's light and shadows. Best close up, when turning, and for crowds.
- `2d`: flat ink drawings that always face the camera. Best for a hand-drawn look.

## Facts

- Time is in frames, 30 per second. Distance is in metres. `[x, z]` is a place on the floor, `x` to the right, `z` towards us.
- Every frame depends only on its number: no `Math.random()`, `Date.now()`, `useFrame()` or `useState` for motion. Use `seeded()`.
- People and animals move only by their commands, or their feet slide.
- A wrong name gives an error with "Did you mean". Use the suggested one.
- Do not edit `src/engine` to make one character.
