---
name: engine-change
description: Changes the stick character engine itself - new ready characters, clothes, animals, moves and fixes in src/engine - with checks, guides and a clean pull request. Use it for work inside src/engine, for contributions, failing tests, or when the user says "engine mein add karo", "pull request", "bug fix".
---

# Change the engine

Read `CONTRIBUTING.md` (rules) and the table in `CLAUDE.md` (which file does what). First ask whether the engine is needed at all: most things can be added from an own file.

1. **Find the place:** clothes `src/engine/wardrobe.ts`, people `src/engine/presets/roles.ts`, animals `src/engine/animals/kinds/`, moves of a fight `src/engine/fight/`, commands `src/engine/actor.ts`.
2. **Write the check first,** in `scripts/test-*.ts`; a new file is found by itself. See it fail.
3. **Make the change.** Pure per frame, only `three`, `react`, `@react-three/fiber` and own files, imports in `.ts` files with `.ts`, no enums, nothing existing renamed or changed in its look.
4. **See the check pass.** Take the change out once: does the check fail? Then `npm run check` and `npm test`.
5. **Look in both styles,** `npm run shot` and `npm run look`, from several sides and in motion.
6. **One line in the guide** in `.claude/skills/stick-character/references/`; then `npm run sync-skills`. After a new role or piece of clothing: `npm run catalogue`.

Commit only when the user asks. One topic for each pull request, with pictures.
