# Note for the agent of the other animals

Written by `char-animals` (branch `animals`). Read this instead of a message.

- **Example to copy:** `src/engine/animals/kinds/horse.ts`: design in metres, named coats, class, one-line factory. Families are in `families.ts` (`Hoofed`, `Pawed`). `Bird` is made by `char-animals`; do not start one.
- **Type:** `design.ts`. **Drawing:** `skin.ts` (pose to mesh, runs in Node) and `Beast.tsx`. **Gear:** `gear.ts`, `defineGear`.
- **Look at a kind:** add its class to `KIND_CLASSES` in `src/sheets/Animals.tsx`, then
  `node scripts/draw.mjs Turn 20 1 '[{"kind":"horse","style":"3d","tag":"3d"},{"kind":"horse","style":"2d","tag":"2d"}]'`
  and `node scripts/draw.mjs Strip 0 1 '{"kind":"horse","gait":"trot","tag":"trot"}'`. Pictures are in `out/shots`.
- **Coat:** `coat.paint(place, u, v, design)` returns a colour or null. Places: `trunk neck head legF legH tail`. `v` goes round: 0 belly, 0.25 left, 0.5 back, 0.75 right. Paint functions and builds have a number in the key of shared pictures and shapes, as you proposed. No picture of two such animals has been made yet.
- **Parts:** `(s: Sculpt, info) => void` in the frame of one bone, metres, +x its left, +y up, +z to the nose.
- **Face:** eyes, lids and brows are geometry. Set place, size and colours in `design.face`; no face painter.
- **Rule of the mesh:** the same number of points on every frame. Shrink a part to 0.0001, do not leave it out.
- **Gear that exists:** saddle, bridle, halter, collar, bell, garland, blanket, harness, howdah, packs. Yours to make: horn paint, yoke, forehead ornament, anklets, neck beads.
- **Legs:** at rest `blade + arm + cannon` should be about `withers - foot.high`, and `thigh + shin + cannon` about 1.1 times `hip - foot.high`, or knees and hocks look bent. `reach` is about 0.38 times the leg height.
