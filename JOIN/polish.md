# Lines for the lead, from branch `polish`

`JOIN/polish.patch` holds all of them: `git apply JOIN/polish.patch` in the joined tree. It was written against the files of `char-next` at dfa025d.

1. `src/engine/Character3D.tsx`: the cape and the scarf of a rider (solid style) take their shape from `trailOf`. Without it they stay stiff as before; skirts and coat tails work without it.
2. `src/engine/Character.tsx`: the cards of a rider in ink come from `riderCards` (in `draw.ts`), three instead of two when loose clothes are worn. Without it the skirt is missing over the croup when seen from behind.
3. `src/engine/animals/creature.ts`, `handsAt`: a hand that is raised gives its rein to the other one. Without it the rein flies up with the sword.
4. `package.json`: `"test"` gets ` && node scripts/test-polish.ts` at its end.

5. `.claude/skills/stick-character/references/animals.md`, after the line about `ride`:
   `- Skirts, coat tails, capes and scarfs of a rider lie over the saddle and blow back in a gallop by themselves. Your own cape needs `t.cape()`, your own skirt `t.skirt()`.`
   and after the line about `pet`:
   `- A bird sits on `on: 'hand'`, `'arm'` or `'head'`. There is no room on a shoulder: take the arm.`

`JOIN/PolishTmp.tsx.txt` is the picture sheet used for judging (copy it to `src/examples/PolishTmp.tsx`, then `node scripts/shot.mjs PolishTmp 0,1,2 0.5`; frames 0 to 107). It is not meant for `main`. `JOIN/PolishBench.tsx.txt` measures the parts of an ink figure with held clothes inside the browser.

## Speed of held clothes in ink: what is left

Measured in the browser for ten people: a bare figure 95 ms, with held cloth 298 ms, of which about 140 ms are the browser filling some 1500 small triangles a person. Fewer, larger paths do not help (tried). What would: filling the triangles ourselves into a pixel buffer and drawing that as one image.

## Wishes for files of others

- `work/own.mjs`: `git()` trims its output, so the first path of `git status --porcelain` loses its first letter when it is not staged (`rc/engine/...`, "NOT YOURS"). Trim only the end. Staging first avoids it.
- `quadruped.ts`, `charge()`: when nobody jumps aside, the raised head stands inside the person after the hit (bull, 12 frames later). It should stop, or step back, or the person should be thrown.
- `bird.ts`, `perchOn()`: the same message for `shoulder` as in `landOn()`.
