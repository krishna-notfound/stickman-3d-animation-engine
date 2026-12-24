# Lines for files of others (branch `mounted`)

1. `src/engine/fight/index.ts`, at the end:

```ts
export * from './mounted';
```

2. `src/engine/fight/all.ts`, at the end (registers the lances and the banner for scripts without React):

```ts
import './mounted/all.ts';
```

3. `package.json`, script `test`, at the end: ` && node scripts/test-mounted.ts`

4. `SKILL.md` of `stick-character`, list of references: `references/mounted.md`: fights on horseback, camels and elephants.

5. `CLAUDE.md`, table of `src/engine`: ``| `fight/mounted/` | Fights on horseback. `rider.ts` the body in the saddle, `blows.ts` one blow solved from its contact, `ways.ts` where the animals run, `leave.ts` falls. Look with `node scripts/mounted-strip.ts`, measure with `node scripts/mounted-faults.ts` |``

`src/examples/Cavalry.tsx` appears by itself. Nothing in `actor.ts`, `ride.ts` or `creature.ts` has to change.

Already done on this branch: the merge of `blades` met one conflict in the imports of `src/Root.tsx`; both lines were kept. The second merge (effects) met one in the line `test` of `package.json`; both tests were kept.
