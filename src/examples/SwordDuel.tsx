/** SwordDuel: 20 seconds. They size each other up, blades lock, one loses the sword, finds a stick, and wins without a wound. See it with: npm run look -- SwordDuel */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, fight, FightEffects, Figure, FigureSettings, role, Weapons } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { a, b, duel } = usePlay(() => {
    const a = role('warrior', { at: [-1.3, 0], facing: FACE.right, seed: 1 });
    const b = role('viking', { at: [1.3, 0], facing: FACE.left, seed: 2 });
    const duel = fight(a, b, { from: 4, weapons: ['katana', 'talwar'], beats: [
      'a circles', 'b spins it',
      'a cut? > b parry', 'b backs off',
      'b backhand cut > a parry', 'b overhead cut > a parry', 'b middle cut > a duck',
      'b bind',
      'b rising cut!! > a disarmed',
      'b low cut > a hop', 'b cut > a back',
      'a finds a stick',
      'b overhead cut! > a parry',
      'a cut > b parry', 'a rising cut!! > b disarmed',
      'a threatens', 'b gives up',
    ] });
    return { a, b, duel };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [0, 1.35, 7.6], look: [0, 0.9, 0] }, { f: 250, pos: [0, 1.3, 6.2], look: [0, 0.95, 0] }, { f: 330, pos: [-1.1, 1.4, 6.8], look: [-1.1, 0.85, 0] }]} fov={28} span={5}>
        <Figure actor={a} frame={f} />
        <Figure actor={b} frame={f} />
        <Weapons of={duel} frame={f} />
        <FightEffects of={duel} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'SwordDuel', width: 1280, height: 720, frames: 600, component: Play };
