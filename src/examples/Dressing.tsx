/** Getting dressed: a jacket held up and put on arm by arm, a blanket shaken out and laid over an arm. Everything in the hands is cloth with weight. */
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { actor, character, FACE, Figure, FigureSettings, held, type FigureStyle } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

const LOOK = character({
  build: 'thin',
  hair: { style: 'curly', color: '#7c4526' },
  wear: [{ style: 'school shirt', color: '#fbf1dc', accent: '#2f7f6b' }, { style: 'trousers', color: '#4a5a7a' }, { style: 'boots' }, { style: 'leather jacket', color: '#8a5230', accent: '#e8c890' }],
});
const OTHER = character({ hair: { style: 'bun', color: '#3a2620' }, wear: [{ style: 'dress', color: '#e0a23a' }, { style: 'sandals' }] });

const direct = () => {
  const him = actor({ look: LOOK, at: [-0.55, 0], facing: FACE.cameraRight * 0.6, seed: 2 });
  // Named in the design, but held here until it is put on.
  const jacket = held(him, 'leather jacket');
  const up = jacket.holdUp(8);
  const on = jacket.putOn(up.end + 18);
  him.face('smile', on.end + 2);

  const her = actor({ look: OTHER, at: [0.75, 0], facing: FACE.cameraLeft * 0.5, seed: 5 });
  const blanket = held(her, { cloth: 'blanket', color: '#7a68b8', lining: '#d8cdf0' });
  const high = blanket.holdUp(10);
  const shaken = blanket.shake(high.end + 10);
  blanket.foldOver(shaken.end + 14, { side: 'R' });
  her.lookAt(him, shaken.end + 50).face('smile', shaken.end + 54);
  return { him, her };
};

export const Dressing: React.FC<{ style?: FigureStyle }> = ({ style = '2d' }) => {
  const f = useCurrentFrame();
  const { him, her } = usePlay(direct);
  return (
    <FigureSettings style={style}>
      <Stage shots={[{ f: 0, pos: [0.1, 1.15, 5.2], look: [0.1, 0.92, 0] }]} wall="#dbe7ec" floor="#c9b79c">
        <Figure actor={him} frame={f} />
        <Figure actor={her} frame={f} />
      </Stage>
    </FigureSettings>
  );
};

export const demo = { id: 'Dressing', width: 1280, height: 960, frames: 150, component: Dressing };
