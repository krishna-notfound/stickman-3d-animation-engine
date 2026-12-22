/** Shows one design properly: four angles in 3D, the same four in 2D, and five faces close up. For checking a new character. */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { actor, Figure, type Actor, type ActorOptions } from '../engine';
import { Stage, usePlay } from './Stage';

const TURNS = [0.45, 0, Math.PI / 2, Math.PI];
const FACES = ['smile', 'happy', 'angry', 'worried', 'shock'] as const;

/** Give a `look`, or `make` for a class or role: `make={(o) => new Captain(o)}`. */
export const Showcase: React.FC<{ look?: ActorOptions['look']; make?: (o: ActorOptions) => Actor }> = ({ look, make = (o) => actor({ look, ...o }) }) => {
  const f = useCurrentFrame();
  const { bodies, heads } = usePlay(() => ({
    bodies: TURNS.map((facing, i) => make({ at: [(i - 1.5) * 1.15, 0], facing, seed: 3 })),
    heads: FACES.map((face, i) => make({ at: [(i - 2) * 0.92, 0], facing: 0.35, seed: 5 + i }).face(face, -9, 0)),
  }));
  const top = Math.max(1.5, bodies[0].build.hip + bodies[0].build.torso + bodies[0].build.head * 2);
  const head = heads[0].build.hip + heads[0].build.torso + heads[0].build.head * 0.8;
  const row = (y: number, h: number, children: React.ReactNode) => <div style={{ position: 'absolute', top: y, left: 0, width: 1600, height: h, overflow: 'hidden' }}>{children}</div>;
  return (
    <AbsoluteFill style={{ backgroundColor: '#efe6da' }}>
      {(['3d', '2d'] as const).map((style, i) => row(i * 430, 430, (
        <Stage key={style} shots={[{ f: 0, pos: [0, 1.2, 16], look: [0, top * 0.56, 0] }]} fov={top * 4.9} height={430} fog={[40, 60]} span={5} wall="#efe6da" floor="#e2d4c2">
          {bodies.map((a, k) => <Figure key={k} actor={a} frame={f} style={style} />)}
        </Stage>
      )))}
      {row(860, 340, (
        <Stage shots={[{ f: 0, pos: [0, head + 0.05, 16], look: [0, head + 0.05, 0] }]} fov={3.8} height={340} fog={[40, 60]} span={5} wall="#dfe7ef" floor="#dfe7ef">
          {heads.map((a, k) => <Figure key={k} actor={a} frame={f} style="3d" />)}
        </Stage>
      ))}
    </AbsoluteFill>
  );
};
