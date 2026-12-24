---
trigger: glob
globs: src/examples/**/*.tsx
description: How performances are written
---
- Create actors, animals and fights once, in the function given to `usePlay`, never while drawing a frame.
- Commands for one actor stand in the order of time. Use the frames that commands return: `const there = a.walkTo([0, 0], 0); a.wave(there + 6);`
- No `Math.random()`, `Date.now()`, `useFrame()`, `useState` for motion.
- Reactions come 4 to 8 frames after their cause; eyes first (`lookAt`), then the body. Hold a pose for 15 to 30 frames.
- Faces open to the viewer: `FACE.cameraRight` on the left side, `FACE.cameraLeft` on the right side.
- Every actor gets a different `seed`.
