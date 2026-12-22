/** Every action added on top of the basics, in either style. One row per pair of rows on the sheet. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, Carried, ROLES, FACE, Figure, FigureSettings, stairs, Thrown, type Actor, type FigureStyle } from '../engine';
import { Ball, Box } from '../demo/kit';
import { Stage, usePlay } from '../demo/Stage';

const label = (names: string[], span: number) => (
  <div style={{ position: 'absolute', bottom: 14, left: 0, right: 0, display: 'flex', padding: '0 7%' }}>
    {names.map((n) => <div key={n} style={{ width: `${100 / span}%`, textAlign: 'center', font: '700 24px Arial', color: '#4a3428' }}>{n}</div>)}
  </div>
);

export const Solo: React.FC<{ style: FigureStyle }> = ({ style }) => {
  const f = useCurrentFrame();
  const play = usePlay(() => {
    const x = (i: number) => -4.2 + i * 1.4;
    const flight = stairs({ at: [x(6) - 0.75, 0], count: 4, facing: FACE.right });
    const fall = actor({ look: ROLES.thief, at: [x(0) + 0.3, 0], facing: FACE.right, seed: 1 });
    fall.fallOver(12, { until: 60 });
    const face = actor({ look: ROLES.chef, at: [x(1) - 0.35, 0], facing: FACE.right, seed: 2 });
    face.fallOver(12, { way: 'forward', until: 60 });
    const sleeper = actor({ look: ROLES.scientist, at: [x(2), 0], facing: 0.4, seed: 3 });
    sleeper.sleep(6);
    const crier = actor({ look: ROLES.child, at: [x(3), 0], facing: 0.3, seed: 4 }).cry(8, 110);
    const dancer = actor({ look: ROLES.dancer, at: [x(4), 0], facing: 0, seed: 5 }).dance(6, 116, { style: 'disco' });
    const typist = actor({ look: ROLES.builder, at: [x(5), 0], facing: 0.7, seed: 6 });
    typist.sit(4, { height: 0.42, back: 0.3 }).type(18, 110);
    const climber = actor({ look: ROLES.student, at: [x(6) - 1.05, 0], facing: FACE.right, seed: 7, ground: flight.ground });
    climber.climb(flight, 8);
    return { all: { fall, face, sleeper, crier, dancer, typist, climber }, x, flight };
  });
  const seat = play.x(5);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, 1.5, 12], look: [0, 0.72, 0] }]} fov={18} span={6} fog={[14, 30]} over={label(['fallOver back', 'fallOver forward', 'sleep', 'cry', 'dance', 'type', 'climb'], 7)}>
        {Object.values(play.all).map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <Box size={[0.4, 0.38, 0.36]} at={[seat - 0.2, 0.19, -0.24]} rot={[0, 0.7, 0]} color="#a5673f" />
        {play.flight.treads.map((t, i) => <Box key={i} size={[play.flight.depth, t[1], 0.6]} at={[t[0], t[1] / 2, 0]} color="#b98a68" />)}
      </Stage>
    </FigureSettings>
  );
};

export const Pairs: React.FC<{ style: FigureStyle }> = ({ style }) => {
  const f = useCurrentFrame();
  const play = usePlay(() => {
    const duo = (l: keyof typeof ROLES, r: keyof typeof ROLES, x: number, gap: number, seed: number): [Actor, Actor] => [
      actor({ look: ROLES[l], at: [x - gap / 2, 0], facing: FACE.right, seed }), actor({ look: ROLES[r], at: [x + gap / 2, 0], facing: FACE.left, seed: seed + 1 }),
    ];
    const hug = duo('elder', 'student', -3.3, 0.5, 1);
    hug[0].hug(hug[1], 10, 50);
    const five = duo('manager', 'pilot', -1.5, 0.95, 3);
    five[0].highFive(five[1], 14);
    five[0].face('happy', 26);
    five[1].face('happy', 29);
    const ball = duo('cowboy', 'child', 0.9, 1.9, 5);
    const toss = ball[0].throwAt(ball[1], 12);
    ball[1].receive(toss);
    const mover = actor({ look: ROLES.builder, at: [2.75, 0], facing: FACE.right, seed: 8 });
    const lift = mover.liftUp([3.2, 0.17, 0], 10);
    const there = mover.walkTo([3.35, 0], lift.end + 2, { armSwing: 0 });
    const put = mover.putDown([3.8, 0.17, 0], there + 6);
    return { all: [...hug, ...five, ...ball, mover], ball, toss, mover, lift, put };
  });
  const crate = <><Box size={[0.32, 0.32, 0.32]} color="#d79a55" /><Box size={[0.33, 0.05, 0.33]} color="#a86c34" ink={0} /></>;
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0, 1.5, 11], look: [0, 0.72, 0] }]} fov={18} span={6} fog={[14, 30]} over={label(['hug', 'highFive', 'throwAt + receive', 'liftUp + putDown'], 4)}>
        {play.all.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <Thrown actor={play.ball[0]} toss={play.toss} frame={f}><Ball r={0.085} color="#e4573f" /></Thrown>
        {f < play.lift.grab ? <group position={[3.2, 0.17, 0]}>{crate}</group>
          : f >= play.put.release ? <group position={[3.8, 0.17, 0]}>{crate}</group>
          : <Carried actor={play.mover} frame={f}>{crate}</Carried>}
      </Stage>
    </FigureSettings>
  );
};
