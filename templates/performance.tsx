/** NAME: say in one line what happens. See it with: npm run look -- NAME */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { FACE, Figure, FigureSettings, role } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const Play: React.FC = () => {
  const f = useCurrentFrame();
  const { a, b } = usePlay(() => {
    const a = role('student', { at: [-1.7, 0], facing: FACE.right, seed: 1 });
    const b = role('grandmother', { at: [0.5, 0], facing: FACE.cameraLeft, seed: 2 });
    const there = a.walkTo([-0.5, 0], 0);          // returns the frame of arrival
    a.turnTo(FACE.cameraRight, there + 1);
    b.lookAt(a, there - 8).face('happy', there + 4);
    a.wave(there + 10, 2).talk(there + 10, there + 40);
    b.nod(there + 44).talk(there + 50, there + 76);
    return { a, b };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [0, 1.25, 5.4], look: [0, 0.85, 0] }, { f: 100, pos: [0, 1.2, 4.4], look: [0, 0.9, 0] }]}>
        <Figure actor={a} frame={f} />
        <Figure actor={b} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'NAME', width: 1080, height: 1080, frames: 120, component: Play };
