/** Lip-sync from text. The words give the mouth shapes; no sound file is needed. The same talk in 2D and 3D. */
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { actor, FACE, Figure, FigureSettings, ROLES, type FigureStyle } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const LINE = 'Bhaiya, ek chai dena! Ooh, very hot, but so good!';
const START = 8;
const END = 118;

const direct = () => {
  const a = actor({ look: ROLES.student, at: [-0.42, 0], facing: 0.55, seed: 3 });
  const b = actor({ look: ROLES.shopkeeper, at: [0.42, 0], facing: -0.5, seed: 6 });
  a.face('happy', -5, 0).say(LINE, START, END);
  b.face('smug', -5, 0).say(LINE, START, END).lookAt(a, 0);
  return { a, b };
};

const Half: React.FC<{ style: FigureStyle }> = ({ style }) => {
  const f = useCurrentFrame();
  const { a, b } = usePlay(direct);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, 1.42, 3.1], look: [0, 1.3, 0] }]} wall={style === '2d' ? '#f3d9b8' : '#cfdcf2'} floor={style === '2d' ? '#e9bf93' : '#a9bede'}>
        <Figure actor={a} frame={f} />
        <Figure actor={b} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const Speaking: React.FC = () => {
  const { height } = useVideoConfig();
  return (
    <AbsoluteFill>
      {(['2d', '3d'] as const).map((s, i) => (
        <div key={s} style={{ position: 'absolute', top: (i * height) / 2, left: 0, right: 0, height: height / 2, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -height / 4, left: 0, right: 0, height }}><Half style={s} /></div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

export const demo = { id: 'Speaking', width: 960, height: 1080, frames: 135, component: Speaking };
