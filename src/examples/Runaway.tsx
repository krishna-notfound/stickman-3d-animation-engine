/** A farmer pulls a stubborn ox. It suddenly runs, and drags the farmer along: big steps, heels dug in, then on the belly. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { animal, FACE, Figure, FigureSettings, role, Rope, runaway, type FigureStyle, type Walker } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

export const Runaway: React.FC<{ style?: FigureStyle }> = ({ style = '3d' }) => {
  const f = useCurrentFrame();
  const { all, gag } = usePlay(() => {
    const ox = animal('ox', { at: [0, 0], facing: FACE.right, wear: ['halter'] }) as Walker;
    const farmer = role('farmer', { at: [-2.2, 0], facing: FACE.right });
    // One line for the whole gag. gag.steps, gag.slides and gag.hits say where dust and grooves belong.
    const gag = runaway(farmer, ox, 0, { to: [22, 0] });
    farmer.shakeHead(gag.end + 4);
    return { all: [ox, farmer], gag };
  });
  const x = Math.max(-1, all[1].rootAt(f)[0] + 1.2);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [x, 1.4, 7.4], look: [x, 0.8, 0] }]} span={7} floor="#c9b27c" wall="#bfe0ee">
        {all.map((a, i) => <Figure key={i} actor={a} frame={f} />)}
        <Rope points={gag.rope(f)} />
      </Stage>
    </FigureSettings>
  );
};
export const demo = { id: 'Runaway', width: 1280, height: 720, frames: 320, component: Runaway };
