/** One performance, two styles. The directing code runs once; only `style` differs. */
import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { AbsoluteFill } from 'remotion';
import { actor, ROLES, FACE, Figure, FigureSettings, InHand, type FigureStyle } from '../engine';
import { Cyl } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

const direct = () => {
  const a = actor({ look: ROLES.shopkeeper, at: [-1.2, 0], facing: FACE.right, seed: 3 });
  a.hand('R', -10, { right: 0.14, up: 0.34, forward: 0.32 }).face('smile', -5, 0);
  const there = a.walkTo([0, 0], 0);
  const turned = a.turnTo(0.35, there + 1);
  const sip = a.drink(turned + 2, 'R');
  a.face('love', sip.end - 6).nod(sip.end, 1);
  a.point([1.6, 1.3, 1], sip.end + 12, 16, 'L').face('happy', sip.end + 12);
  return a;
};

const Half: React.FC<{ style: FigureStyle }> = ({ style }) => {
  const f = useCurrentFrame();
  const a = usePlay(direct);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0.2, 1.25, 4.9], look: [0, 0.97, 0] }]} wall={style === '2d' ? '#f3d9b8' : '#cfdcf2'} floor={style === '2d' ? '#e9bf93' : '#a9bede'}>
        <Figure actor={a} frame={f} />
        <InHand actor={a} frame={f} side="R">
          <Cyl r={0.045} r2={0.06} h={0.13} at={[0, 0.05, 0]} color="#d9693f" />
          <Cyl r={0.05} h={0.012} at={[0, 0.113, 0]} color="#7a4526" ink={0} />
        </InHand>
      </Stage>
    </FigureSettings>
  );
};

export const TwoStyles: React.FC = () => {
  const { width } = useVideoConfig();
  return (
    <AbsoluteFill>
      {(['2d', '3d'] as const).map((s, i) => (
        <div key={s} style={{ position: 'absolute', left: i * (width / 2), top: 0, bottom: 0, width: width / 2, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: -width / 4, width, top: 0, bottom: 0 }}><Half style={s} /></div>
          <div style={{ position: 'absolute', top: 18, left: 0, right: 0, textAlign: 'center', font: '900 34px Arial', color: '#3a2a33' }}>{s.toUpperCase()}</div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

export const demo = { id: 'TwoStyles', width: 1280, height: 720, frames: 150, component: TwoStyles };
