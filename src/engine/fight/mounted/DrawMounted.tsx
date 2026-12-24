/** Draws a whole fight on horseback: `<Mounted of={joust(...)} frame={f} />`. Animals, people, weapons, arrows and banners. */
import React from 'react';
import { LoftMesh } from '../../animals/Rope';
import { Figure, type FigureStyle } from '../../Figure';
import { Weapons } from '../blades/DrawWeapons';
import { flagAt } from './flag';
import type { Flag, MountedFight } from './result';

export const Banner: React.FC<{ flag: Flag; frame: number }> = ({ flag, frame }) => {
  const at = flagAt(flag.tool, frame);
  const layer = (from: number, to: number, off: number) => (u: number, v: number) => { const p = at(u, from + (to - from) * v); return [p[0], p[1], p[2] + off] as [number, number, number]; };
  return (
    <LoftMesh
      ink={0.8}
      draw={(o) => {
        o.sheet(layer(0, 0.36, 0.006), layer(0, 0.36, -0.006), 12, 4, { color: flag.color });
        o.sheet(layer(0.36, 0.64, 0.006), layer(0.36, 0.64, -0.006), 12, 3, { color: flag.accent });
        o.sheet(layer(0.64, 1, 0.006), layer(0.64, 1, -0.006), 12, 4, { color: flag.color });
      }}
    />
  );
};
export const Mounted: React.FC<{ of: MountedFight; frame: number; style?: FigureStyle }> = ({ of, frame, style }) => (
  <>
    {of.horses.map((h, i) => <Figure key={`h${i}`} actor={h} frame={frame} style={style} />)}
    {of.actors.map((a, i) => <Figure key={`a${i}`} actor={a} frame={frame} style={style} />)}
    <Weapons of={of.arms.filter((t) => of.shown(t, frame))} frame={frame} style={style} />
    {of.flags.filter((g) => of.shown(g.tool, frame)).map((g, i) => <Banner key={i} flag={g} frame={frame} />)}
  </>
);
