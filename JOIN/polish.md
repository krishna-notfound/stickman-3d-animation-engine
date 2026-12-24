# Lines for the lead, from branch `polish`

`JOIN/polish.patch` holds all of them: `git apply JOIN/polish.patch` in the joined tree. It was written against the files of `char-next` at dfa025d.

1. `src/engine/Character3D.tsx`: the cape and the scarf of a rider (solid style) take their shape from `trailOf`. Without it they stay stiff as before; skirts and coat tails work without it.
2. `src/engine/Character.tsx`: the cards of a rider in ink come from `riderCards` (in `draw.ts`), three instead of two when loose clothes are worn. Without it the skirt is missing over the croup when seen from behind.
3. `src/engine/animals/creature.ts`, `handsAt`: a hand that is raised gives its rein to the other one. Without it the rein flies up with the sword.
4. `package.json`: `"test"` gets ` && node scripts/test-polish.ts` at its end.

## Wishes for files of others

- `work/own.mjs`: `git()` trims its output, so the first path of `git status --porcelain` loses its first letter when it is not staged (`rc/engine/...`, "NOT YOURS"). Trim only the end. Staging first avoids it.
- `quadruped.ts`, `charge()`: when nobody jumps aside, the raised head stands inside the person after the hit (bull, 12 frames later). It should stop, or step back, or the person should be thrown.
- `bird.ts`, `perchOn()`: the same message for `shoulder` as in `landOn()`.
