---
name: character-custom
description: Makes characters that are not usual people - robots, monsters, creatures, one-eyed things - and new eyes, mouths, expressions, walks, moves and body parts for the stick character engine. Use it when nothing in the catalogue fits, or the user says "robot", "alien", "monster", "naya face", "apna walk".
---

# Your own parts

Long guide: `.claude/skills/stick-character/references/custom.md`. Two finished samples, a one-eyed creature and a robot: `src/examples/Invented.tsx`. Read that file first and change it; that is quicker than an empty page.

| New | Tool |
|---|---|
| Body part: antenna, horns, tail, screen | `definePart` |
| Eyes, mouth | `defineEyes`, `defineMouth` |
| A feeling | `defineExpression` |
| A way of walking | `defineWalk('waddle', { step: 0.4, sway: 0.2 })` |
| An action of its own | `defineAction` |

1. **One idea that makes it strange**, everything else simple. Three odd things at once are read as noise.
2. The face must act: at least calm, happy, shocked. Test all with `npm run shot -- Name`.
3. A part has to work from all sides and in both styles; look at the four angles.
4. Give it a nature: how it walks, rests and is startled.

A four-legged or flying thing: take an animal and change it, skill `character-animals`.
