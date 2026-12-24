/** StaffAgainstFour: a monk with a staff, four men with whatever they found. See it with: npm run look -- StaffAgainstFour */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, FightEffects, Figure, FigureSettings, mob, role, Weapons } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { cast, brawl } = usePlay(() => {
    const hero = role('monk', { at: [0, 0], facing: 0.3, seed: 1 });
    const foes = (['pirate', 'thief', 'viking', 'farmer'] as const).map((who, i) => role(who, { at: [(i % 2 ? -1 : 1) * (4 + i * 0.6), -0.6 * (i % 3) + 0.2], facing: i % 2 ? FACE.right : FACE.left, seed: i + 2 }));
    const brawl = mob(hero, foes, { from: 0, seconds: 16, seed: 2, weapons: { hero: 'staff', foes: ['talwar', 'stick', 'axe', 'frying pan'] } });
    return { cast: [hero, ...foes], brawl };
  });
  return (
    <FigureSettings style="2d">
      <Stage shots={[{ f: 0, pos: [0, 1.9, 10], look: [0, 0.9, 0] }, { f: 430, pos: [0, 1.7, 8.6], look: [0, 0.85, 0] }]} fov={28} fog={[22, 48]} span={7}>
        {cast.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <Weapons of={brawl} frame={f} />
        <FightEffects of={brawl} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'StaffAgainstFour', width: 1280, height: 720, frames: 480, component: Play };
