/** Thirty different people, each with their own look and timing. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, ROLES, extra, Figure, FigureSettings, seeded, type FigureStyle } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

export const Crowd: React.FC<{ count?: number; style?: FigureStyle }> = ({ count = 30, style = '3d' }) => {
  const f = useCurrentFrame();
  const people = usePlay(() => {
    const r = seeded(7);
    const star = actor({ look: ROLES.dancer, at: [0, 1.2], facing: 0, seed: 1 }).dance(0, 200, { style: 'bhangra' }).face('happy', -5, 0);
    const crowd = Array.from({ length: count - 1 }, (_, i) => {
      const row = Math.floor(i / 8);
      const x = ((i % 8) - 3.5 + (row % 2 ? 0.5 : 0) + (r() - 0.5) * 0.3) * 0.82;
      const a = actor({ look: extra(i + 3), at: [x, 0.2 - row * 0.85], facing: -x * 0.12, seed: i + 2 });
      a.face(r() < 0.6 ? 'happy' : 'smile', -5, 0).lookAt(star, Math.floor(r() * 12));
      if (i % 4 === 1) a.clap(8 + Math.floor(r() * 14), 12);
      else if (i % 4 === 2) a.dance(4 + Math.floor(r() * 10), 200, { style: 'bounce' });
      else if (i % 4 === 3) a.jump(20 + Math.floor(r() * 30), 0.2);
      return a;
    });
    return [...crowd, star];
  });
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [-0.9, 1.9, 7.6], look: [0, 0.75, -0.6] }, { f: 119, pos: [0.9, 1.7, 6.8], look: [0, 0.8, -0.6] }]} wall="#8fb7e8" floor="#e8c48f" span={6} focus={[0, 0.8, -0.8]}>
        {people.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};
