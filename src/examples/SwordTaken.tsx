/** SwordTaken: a pirate comes with a sword and goes home without one. The weapon changes hands twice, and nobody is hurt. See it with: npm run look -- SwordTaken */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, fight, FightEffects, Figure, FigureSettings, role, Weapons } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { a, b, duel } = usePlay(() => {
    const a = role('athlete', { at: [-1.2, 0], facing: FACE.right, seed: 1 });
    const b = role('pirate', { at: [1.2, 0], facing: FACE.left, seed: 6 });
    const duel = fight(a, b, { from: 4, weapons: [null, 'sword'], fighters: ['master krav maga', 'trained sword'], beats: [
      'b middle cut > a back',
      'b overhead cut > a takes the sword',      // he runs in under it, both hold it, and then only one does
      'b gets up slowly',
      'a threatens',
      'a hands it back',                         // grip first
      'b gives up',
    ] });
    return { a, b, duel };
  });
  let x = 0;
  for (let i = -15; i <= 15; i++) { const t = Math.max(0, f + i); x += (a.rootAt(t)[0] + b.rootAt(t)[0]) / 62; }
  return (
    <FigureSettings style="2d">
      <Stage shots={[{ f: 0, pos: [x + 0.3, 1.35, 8], look: [x, 0.85, 0] }]} fov={24} span={5} focus={[x, 0.8, 0]}>
        <Figure actor={a} frame={f} />
        <Figure actor={b} frame={f} />
        <Weapons of={duel} frame={f} />
        <FightEffects of={duel} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'SwordTaken', width: 1280, height: 720, frames: 360, component: Play };
