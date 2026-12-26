/** OldMaster: anybody can fight anybody. A grandmother who is a legend in the tiger style, and a viking who has never been told. The engine writes the fight; they bow to each other in the end. See it with: npm run look -- OldMaster */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, fight, FightEffects, fighter, Figure, FigureSettings, role } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { a, b, duel } = usePlay(() => {
    // `fighter(art, level)` is a piece of a design like a hat: it goes on whoever is there.
    const a = role('grandmother', { look: fighter('tiger', 'legend'), at: [-1.2, 0], facing: FACE.right, seed: 1 });
    const b = role('viking', { look: fighter('street', 'basic', { temper: 'hot' }), at: [1.2, 0], facing: FACE.left, seed: 2 });
    const duel = fight(a, b, { from: 10, seconds: 13, stakes: 'friendly', pattern: 'lesson', seed: 4 });
    return { a, b, duel };
  });
  // The middle between them, followed softly.
  let x = 0;
  for (let i = -15; i <= 15; i++) { const t = Math.max(0, f + i); x += (a.rootAt(t)[0] + b.rootAt(t)[0]) / 62; }
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [x + 0.3, 1.35, 7.4], look: [x, 0.85, 0] }]} fov={23} span={5} focus={[x, 0.8, 0]}>
        <Figure actor={a} frame={f} />
        <Figure actor={b} frame={f} />
        <FightEffects of={duel} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'OldMaster', width: 1280, height: 720, frames: 410, component: Play };
