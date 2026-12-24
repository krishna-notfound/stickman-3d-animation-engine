---
trigger: glob
globs: src/engine/**
description: What keeps the engine working for everybody
---
Stop: does this need the engine at all? Characters, clothes, moves and animals can be added from your own file with `character`, `defineWearable`, `defineAction`, `defineAnimal`. If the engine has to change, use the skill `engine-change`.

- A frame is a pure function of its number. Imports only `three`, `react`, `@react-three/fiber` and own files; in `.ts` files with the ending `.ts`; no enums, no parameter properties.
- Names and looks that exist stay as they are.
- New behaviour gets a check in `scripts/test-*.ts` that fails without it, and a line in the matching guide.
