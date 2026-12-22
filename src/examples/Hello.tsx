/** Hello world: one character walks in, turns to us and waves. Change `style` to '2d' for the ink version. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, CAST, FACE, Figure } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

export const Hello: React.FC = () => {
  const f = useCurrentFrame();
  const maya = usePlay(() => {
    const a = actor({ look: CAST.maya, at: [-1.5, 0], facing: FACE.right });
    const there = a.walkTo([0, 0], 0);       // returns the frame of arrival
    const turned = a.turnTo(FACE.camera, there + 1);
    a.face('happy', turned).wave(turned, 3);
    a.talk(turned + 6, turned + 40);
    return a;
  });
  return (
    <Stage shots={[{ f: 0, pos: [0, 1.25, 5.6], look: [0, 0.85, 0] }]}>
      <Figure actor={maya} frame={f} style="3d" />
    </Stage>
  );
};
