# Lines for the lead, from branch `polish`

`JOIN/polish.patch` holds all of them: `git apply JOIN/polish.patch` in the joined tree. It was written against the files of `char-next` at dfa025d.

1. `src/engine/Character3D.tsx`: the cape and the scarf of a rider (solid style) take their shape from `trailOf`. Without it they stay stiff as before; skirts and coat tails work without it.
2. `src/engine/Character.tsx`: the cards of a rider in ink come from `riderCards` (in `draw.ts`), three instead of two when loose clothes are worn. Without it the skirt is missing over the croup when seen from behind.
3. `package.json`: `"test"` gets ` && node scripts/test-polish.ts` at its end.
