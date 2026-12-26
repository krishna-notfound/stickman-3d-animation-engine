/** Thirty characters from the library, each with their own look, timing and way of moving. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { Figure, FigureSettings, role, ROLES, seeded, type FigureStyle, type RoleName } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

/** Not in this crowd: they came to the library later, and with them everybody would stand somewhere else. */
const AWAY: RoleName[] = ['pehlwan', 'kalari fighter', 'silambam fighter', 'gatka player', 'mass hero'];

export const Crowd: React.FC<{ count?: number; style?: FigureStyle }> = ({ count = 30, style = '3d' }) => {
  const f = useCurrentFrame();
  const people = usePlay(() => {
    const r = seeded(7);
    const names = (Object.keys(ROLES) as RoleName[]).filter((n) => n !== 'dancer' && !AWAY.includes(n));
    const star = role('dancer', { at: [0, 1.3], facing: 0, seed: 1 }).dance(0, 200, { style: 'bhangra' }).face('happy', -5, 0);
    const crowd = Array.from({ length: count - 1 }, (_, i) => {
      const row = Math.floor(i / 8);
      const x = ((i % 8) - 3.5 + (row % 2 ? 0.5 : 0) + (r() - 0.5) * 0.2) * (0.86 + row * 0.06);
      const a = role(names[(i * 11 + 3) % names.length], { at: [x, 0.2 - row * 1.05], facing: -x * 0.12, seed: i + 2 });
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
      <Stage shots={[{ f: 0, pos: [-0.9, 3.1, 8.4], look: [0, 0.75, -0.7] }, { f: 119, pos: [0.9, 2.7, 7.6], look: [0, 0.8, -0.7] }]} wall="#8fb7e8" floor="#e8c48f" span={6} focus={[0, 0.8, -0.8]}>
        {people.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Crowd', width: 1280, height: 720, frames: 120, component: Crowd };
