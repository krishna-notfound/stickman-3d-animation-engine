/** MassFight: he comes from the sky, five men surround him, and nobody stands at the end. See it with: npm run look -- MassFight */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, Figure, FigureSettings, mob, role } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const cast = usePlay(() => {
    const hero = role('hero', { at: [0, 0], facing: 0.3, seed: 1 });
    const foes = (['thief', 'pirate', 'prisoner', 'builder', 'fisher'] as const).map((who, i) => role(who, { at: [(i % 2 ? -1 : 1) * (4.5 + i * 0.5), -0.5 * (i % 3)], facing: i % 2 ? FACE.right : FACE.left, seed: i + 2 }));
    mob(hero, foes, { from: 0, seconds: 15, seed: 4, enters: 'lands', finish: 'ground punch' });
    return [hero, ...foes];
  });
  return (
    <FigureSettings style="2d">
      <Stage shots={[{ f: 0, pos: [0, 1.9, 10], look: [0, 0.9, 0] }, { f: 400, pos: [0, 1.7, 9], look: [0, 0.8, 0] }]} fov={28} fog={[22, 48]} span={7}>
        {cast.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'MassFight', width: 1280, height: 720, frames: 480, component: Play };
