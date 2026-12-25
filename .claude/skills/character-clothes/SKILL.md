---
name: character-clothes
description: Makes new clothes, hats, shoes, jewellery and props to wear for stick characters, and lets people hold, put on, take off, shake, fold and throw clothes as real cloth. Use it when a piece of clothing does not exist yet, when somebody dresses, undresses or carries clothes, or when worn things look wrong, float or cut through, and when the user says "kapde", "jacket pehnao", "naya outfit".
---

# Clothes

Long guide: `.claude/skills/stick-character/references/wearables.md`. What exists: `.claude/skills/stick-character/references/catalogue.md`. Dressing in a scene: the part "Clothes in the hands" in `.claude/skills/stick-character/references/acting.md`.

1. **Search the catalogue first.** 113 pieces can be recoloured: `{ style: 'blazer', color: '#2f5fa8' }`.
2. **New piece:** describe it once; it fits every body and both styles.

   ```ts
   defineWearable('postman jacket', {
     slot: 'over', color: '#2f5fa8', accent: '#ffd23f',
     make: (t) => { t.fill(t.color).band(0.3, 0.36, t.accent).buttons(t.accent, { from: 0.45, to: 0.85, count: 3 }).sleeves(t.color, { length: 0.92 }); },
   });
   ```
   Two pieces in one `slot` replace each other. The slots stand in the guide.
3. **Look at it in motion:** `npm run wear -- boots foot` shows a worn thing in thirteen poses. It must sit right in all of them, not only standing.
4. **In the hands it is cloth:**

   ```ts
   const jacket = held(a, 'leather jacket');
   const up = jacket.holdUp(20);
   const on = jacket.putOn(up.end + 12);      // arm by arm; worn from on.end
   ```
   `holdUp putOn takeOff shake throwOver foldOver hangOn lower drop`. `<Figure>` draws all of it. Built-in outfits, boots and gloves cannot be taken off; the message says so.

**Weapons are not clothes:** a sword, bow or gun on the body is `carry: [{ weapon: 'sword', at: 'back' }]` in the design, with scabbard and strap; see `.claude/skills/stick-character/references/weapons.md`. Arrows are clothes: `{ style: 'quiver' }`.

No useless words on clothes: only what the real thing carries.
