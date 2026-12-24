---
name: character-review
description: Looks at a stick character, animal, fight or scene like a strict outside viewer, finds what is wrong and repairs the cause. Use it before anything is called finished, and whenever the user says "check it", "kaisa laga", "ajeeb lag raha hai", "ye galat hai", "make it better", or shows a picture that looks wrong.
---

# Look and repair

1. **Draw and open it.** `npm run shot -- Name` or `npm run look -- Name`; quick moments frame by frame (`npm run look -- Name 40 60`). Judge only what you see.
2. **Ask in this order,** and stop at the first "no": Can one read it without explanation? Is the one who matters large, open to us and not covered? Do feet and hooves stand on the ground, do hands hold what they hold? Is every reaction later than its cause? Do clothes, hair and hats sit right while moving, also from behind? Are there still moments between the actions?
3. **Find the cause, make the smallest change,** draw again, compare.

| You see | Cause and repair |
|---|---|
| An error with "Did you mean" | Use the suggested name |
| "starts before the last walk ends" | Start from the frame the walk returned |
| A hand misses the thing | `walkTo(a.standNear(point, t), t)` before `pickUp` |
| A face turned away | `turnTo(FACE.cameraLeft, t)` or `FACE.cameraRight` before the action |
| Clothes vanished | Two pieces share a slot: `.claude/skills/stick-character/references/wearables.md` |
| Everybody blinks together | A different `seed` for each |
| Feet slide | The position was changed by hand: use `walkTo` |
| A picture changes when drawn again | `Math.random()` or `Date.now()` somewhere: use `seeded()` |
| It looks stiff | No `lookAt` before the movement, no pause after it, hanging arms |

4. **Report honestly:** the path of the picture, what is good, what is still weak, what you did not look at.
