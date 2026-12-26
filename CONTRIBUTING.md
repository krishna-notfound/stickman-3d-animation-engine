# Contributing

Thank you for helping. A new hat, a better walk, a clearer sentence in a guide: all of it is welcome.

## Set up

```bash
git clone https://github.com/krishna-notfound/stickman-3d-animation-engine.git
cd stickman-3d-animation-engine
npm run setup           # installs everything and draws an example
npm test                # a few minutes; npm test -- animals runs one part
```

## Good first contributions

| You want to add | Look at | Guide |
|---|---|---|
| A piece of clothing | `src/engine/wardrobe.ts` | [wearables](.claude/skills/stick-character/references/wearables.md) |
| A character | `src/engine/presets/roles.ts` | [characters](.claude/skills/stick-character/references/characters.md) |
| An animal, a coat, some gear | `src/engine/animals/kinds/` | [kinds](.claude/skills/stick-character/references/animal-kinds.md) |
| A fighting art, a level | `src/engine/fight/arts/boxing.ts`, `src/engine/fight/skill/levels.ts` | [arts](.claude/skills/stick-character/references/arts.md) |
| A blow, an answer, a weapon | `src/engine/fight/` | [fights](.claude/skills/stick-character/references/fights.md), [weapons](.claude/skills/stick-character/references/weapons.md) |
| A walk, a face, a move | `src/engine/actor.ts` | [custom parts](.claude/skills/stick-character/references/custom.md) |

For something large, open an issue first, so that nobody works for nothing.

## The rules that keep it working

1. **A frame depends only on its number.** No `useFrame()`, `Math.random()` or `Date.now()` in the engine. Use `seeded()`. Frames are drawn in any order and in parallel.
2. **Feet do not slide.** Move characters with `walkTo`, `turnTo`, `climb` or `step`, never by changing their position.
3. **Contact is measured.** A hand on a cup, a hoof on the ground, a blade on a blade: on the frame that says so, within a few centimetres.
4. **Add, do not break.** Names and looks that exist stay as they are. Other projects copy `src/engine`.
5. **Few dependencies.** `src/engine` imports only `three`, `react`, `@react-three/fiber` and its own files.
6. **Bodies only.** The engine holds people, animals, and what a body wears, holds or sits on. Vehicles, places and cameras are samples in `src/examples`.
7. **Cartoon, not cruelty.** No blood, no wounds. Animals are never hurt. People and cultures are drawn with respect.
8. In `.ts` files imports end with `.ts`, because the tests run directly in Node. For the same reason: no enums, no parameter properties.

## Before you open a pull request

- `npm run check` and `npm test` pass.
- New behaviour has a check in `scripts/test-*.ts`. Take your change out once and see that the check fails. A new test file is found by itself.
- You **looked** at a picture of every visual change, in both styles (`npm run look`, `npm run shot`), and put it into the pull request.
- New commands or options have a line in the matching guide in `.claude/skills/stick-character/references/`. Keep it short: small AI models read these guides too.
- After adding a role or a wearable: `npm run catalogue`.

One topic for each pull request. Write what it does and why in plain words.

## Using an AI assistant

Go ahead. `AGENTS.md` and the skill `engine-change` were written for that. Skills are edited in `.claude/skills`; `npm run sync-skills` copies them for the other tools. You are responsible for what you send: run the tests and look at the pictures yourself.

## Licence

By contributing you agree that your work is published under the [MIT licence](LICENSE).
