/** Two characters who react to each other: a gift handed over. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, ROLES, FACE, Figure, FigureSettings, Handed } from '../engine';
import { Box } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

export const Friends: React.FC = () => {
  const f = useCurrentFrame();
  const { a, b, gift } = usePlay(() => {
    const a = actor({ look: ROLES.elder, at: [-0.9, 0], facing: FACE.right, seed: 1 });
    const b = actor({ look: ROLES.child, at: [0.45, 0], facing: FACE.left, seed: 2 });
    a.face('smile', -5, 0).hand('R', -10, { right: 0.16, up: 0.3, forward: 0.3 });
    const there = a.walkTo([-0.45, 0], 0);
    b.lookAt(a, 6).face('curious', 16);
    const gift = a.give(b, there + 6);
    b.face('shock', gift.take + 6).lookAt(b.handPoint(gift.end, gift.side), gift.take + 4);
    b.face('happy', gift.end + 6).jump(gift.end + 6, 0.22);
    a.lookAt(b, gift.end).laugh(gift.end + 14, 40);
    return { a, b, gift };
  });
  return (
    <FigureSettings style="3d">
      <Stage shots={[{ f: 0, pos: [0.3, 1.2, 5], look: [-0.05, 0.8, 0] }, { f: 60, pos: [0.4, 1.15, 4], look: [0, 0.82, 0] }]} wall="#f6cfc4" floor="#e8a894">
        <Figure actor={a} frame={f} />
        <Figure actor={b} frame={f} />
        <Handed from={a} to={b} frame={f} give={gift}>
          <Box size={[0.17, 0.17, 0.17]} at={[0, 0.08, 0]} color="#3f7fd0" />
          <Box size={[0.18, 0.18, 0.045]} at={[0, 0.08, 0]} color="#ffd23f" ink={0} />
          <Box size={[0.045, 0.18, 0.18]} at={[0, 0.08, 0]} color="#ffd23f" ink={0} />
        </Handed>
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Friends', width: 960, height: 960, frames: 120, component: Friends };
