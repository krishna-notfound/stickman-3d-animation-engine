---
name: character-design
description: Designs a cartoon stick person - picks a ready one, changes one, or makes a new one with body, hair, hat, clothes and colours, also whole families and types with their own habits. Use it whenever the user wants a character, actor, mascot, hero, villain, king, farmer, doctor or child, wants other colours or another body, or says "character banao", "naya character", "iska look badlo".
---

# Design a character

Long guide: `.agents/skills/stick-character/references/characters.md`. All ready people and clothes: `.agents/skills/stick-character/references/catalogue.md`. Families and types: `.agents/skills/stick-character/references/classes.md`.

1. **Is there one already?** Search the catalogue for the job, place or mood (`findRoles('india old')`). A good ready one with one change beats a rushed new one.

   ```ts
   const guard = ROLES.warrior.extend({ wear: [{ style: 'robe', color: '#8c2f4f' }], beard: null });   // null takes something away
   ```
2. **New?** `npm run new -- Baker`, then edit `DESIGN` in `src/examples/Baker.tsx`. Decide in this order:
   1. **one strong shape** (a hat, big hair, an unusual body): filled in with black, one still knows who it is
   2. **one main colour** and one accent; two people together: one warm, one cool
   3. **one clue to the job** (apron, badge, crown)
   4. one or two extras, not more. A weapon is `carry: [{ weapon: 'katana' }]` beside `wear`: never build a scabbard from clothes

   ```ts
   export const DESIGN = character({
     build: 'round',
     hair: { style: 'curly', color: '#7c4526' },
     wear: [{ style: 'tshirt', color: '#fbf7ee' }, { style: 'apron', color: '#fbf7ee', accent: '#e88a4a' }, { style: 'chef toque' }, { style: 'trousers', color: '#5b6478' }],
     moustache: '#7c4526',
   });
   ```
3. **Look:** `npm run shot -- Baker`, and open the picture. Can you name the person at a glance? Do hat, hair and glasses fit, are both eyes seen? Is there contrast between top, trousers and skin? Does the back look finished?
4. Repair the weakest thing and look again. Two or three rounds are normal.

Several related people, or a type with its own actions (`salute`, `grumble`): a class, see the guide. A piece of clothing that does not exist: skill `character-clothes`. Not human: `character-custom`.
