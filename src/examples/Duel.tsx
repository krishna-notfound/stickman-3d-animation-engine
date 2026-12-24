/** Duel: the hero is in trouble, gets up, and ends it with one blow. See it with: npm run look -- Duel */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, fight, Figure, FigureSettings, role } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { a, b } = usePlay(() => {
    const a = role('athlete', { at: [-1.2, 0], facing: FACE.right, seed: 1 });
    const b = role('pirate', { at: [1.2, 0], facing: FACE.left, seed: 2 });
    fight(a, b, { from: 4, beats: [
      'b taunts',
      'a jab > b blocks',
      'b swing!! > a down',
      'b cracks knuckles',
      'a springs up',
      'b swing > a ducks',
      'a body blow > b fold',
      'a uppercut!! > b flies',
      'a dusts hands',
    ] });
    return { a, b };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [0.4, 1.3, 8], look: [0.2, 0.85, 0] }, { f: 230, pos: [0.4, 1.2, 7], look: [0.2, 0.85, 0] }, { f: 300, pos: [1, 1.3, 8.5], look: [1, 0.85, 0] }]} fov={26} span={5}>
        <Figure actor={a} frame={f} />
        <Figure actor={b} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Duel', width: 1280, height: 720, frames: 400, component: Play };
