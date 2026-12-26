# Cartoon stick characters in code

This project draws and moves cartoon characters: people, animals, fights, clothes. TypeScript, React Three Fiber, Remotion for the demos. You write **who** is there and **what they do when**; the engine works out footsteps, balance, reaching, eyes, cloth, drawing and light. The same code draws flat 2D ink and solid 3D.

**The user wants a character, an animal, clothes, a fight or a scene with them?** Take the skill that fits. If your tool does not load skills, read the file.

| The user wants | Skill (in `.agents/skills/<name>/SKILL.md`) |
|---|---|
| You are not sure, or it is a bit of everything | `stick-character`: start here |
| A person: a ready one, a changed one, a new one, a family | `character-design` |
| New clothes, hats, things to wear; putting on, taking off, carrying clothes | `character-clothes` |
| Somebody walks, talks, reacts, gives, falls, dances | `character-acting` |
| Horses, dogs, elephants, birds; riding, leading, herds | `character-animals` |
| A fight: fists, 21 fighting arts, masters and beginners, swords worn, drawn and taken away, ninjas, shots, a hero against many, on horseback | `character-fights` |
| A robot, a monster, new faces, walks or moves | `character-custom` |
| "Check it", "it looks wrong", "make it better" | `character-review` |
| A change of the engine itself, a pull request | `engine-change` |

The long guides lie in `.agents/skills/stick-character/references/`. Read only the one your skill names.

## Start

```bash
npm run setup                     # once: installs everything and draws an example. Safe to run again
npm run look -- Hello             # draws an example
```

## The way of working

1. **Say back in two sentences** what you understood. Ask only what changes the result.
2. **Make the file** with `npm run new -- Baker` (a character) or `npm run new -- CakeThief scene` (a performance). Your own files live in `src/examples/`.
3. **Change a little, draw, open the picture, repair.** Never build for long without looking.
4. Finished means: you opened the last picture yourself and it is right. Then tell the user the path of the picture and what is still weak.

| Command | What it does |
|---|---|
| `npm run new -- Baker` | A new character, seen at once |
| `npm run new -- CakeThief scene` | A new performance |
| `npm run shot -- Baker` | Four angles, both styles, five faces, in `out/shots` |
| `npm run look -- CakeThief` | The whole performance as one picture, in `out/look` |
| `npm run look -- CakeThief 40 60` | Every frame of a quick moment |
| `npm run wear -- boots foot` | A worn thing in thirteen poses |
| `npm run check` | Types. Run it after every bigger change |
| `npm test -- animals` | One part of the tests; without a name all of them, some minutes |

## Rules that cost others hours

- **The picture is the truth.** Not the code, not "no errors". If you have not opened it, you do not know.
- **Take names from the guides.** What you remember from other projects does not exist here. A wrong name gives an error with "Did you mean".
- **Every frame depends only on its number.** No `Math.random()`, `Date.now()`, `useFrame()` or `useState` for motion. Use `seeded()`.
- **Move people and animals only with their commands** (`walkTo`, `turnTo`, `gallopTo`), or their feet slide.
- **Chain times** from what a command returns: `const there = a.walkTo(...)`, then `there + 6`.
- **Do not edit `src/engine`** to make one character. Everything can be added from your own file.
- Cartoon, not cruelty: no blood, no wounds, animals are never hurt. No jokes about faith, origin or bodies.
- Do not delete files you did not make. Commit only when the user asks.

Talk to the user in the language they use, in plain words.
