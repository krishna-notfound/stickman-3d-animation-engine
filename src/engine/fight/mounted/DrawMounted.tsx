/** Draws a whole fight on horseback: `<Mounted of={joust(...)} frame={f} />`. Animals, people, weapons, arrows and banners. */
import React from 'react';
import { LoftMesh } from '../../animals/Rope';
import { Figure, type FigureStyle } from '../../Figure';
import { goesWith } from '../../hands';
import { Weapons } from '../blades/DrawWeapons';
import { FightEffects } from '../effects';
import { flagAt } from './flag';
import type { Flag, MountedFight } from './result';

export const Banner: React.FC<{ flag: Flag; frame: number }> = ({ flag, frame }) => {
  const at = flagAt(flag.tool, frame);
  const layer = (from: number, to: number, off: number) => (u: number, v: number) => { const p = at(u, from + (to - from) * v); return [p[0], p[1], p[2] + off] as [number, number, number]; };
  return (
    <group userData={goesWith(flag.tool.owner.actor, frame)}><LoftMesh
      ink={0.8}
      draw={(o) => {
        // One colour with a narrow hem: no country has this flag.
        o.sheet(layer(0, 0.1, 0.006), layer(0, 0.1, -0.006), 12, 2, { color: flag.accent });
        o.sheet(layer(0.1, 0.9, 0.006), layer(0.1, 0.9, -0.006), 12, 6, { color: flag.color });
        o.sheet(layer(0.9, 1, 0.006), layer(0.9, 1, -0.006), 12, 2, { color: flag.accent });
      }}
    /></group>
  );
};
/** `effects`: trails, sparks and dust, also under the hooves. 1 is usual, 0 is none. */
export const Mounted: React.FC<{ of: MountedFight; frame: number; style?: FigureStyle; effects?: number }> = ({ of, frame, style, effects = 1 }) => {
  const arms = of.arms.filter((t) => of.shown(t, frame));
  // Only quick animals raise dust, and only the last hoof beats can still be seen.
  const beats = effects > 0 ? of.horses.flatMap((h) => h.beats(frame - 14, frame)).filter((b) => b.power > 0.3).map((b) => ({ ...b, power: b.power * 0.55 })) : [];
  return (
  <>
    {of.horses.map((h, i) => <group key={`h${i}`} userData={goesWith(h, frame)}><Figure actor={h} frame={frame} style={style} /></group>)}
    {of.actors.map((a, i) => <group key={`a${i}`} userData={goesWith(a, frame)}><Figure actor={a} frame={frame} style={style} /></group>)}
    <Weapons of={arms} frame={frame} style={style} />
    {of.flags.filter((g) => of.shown(g.tool, frame)).map((g, i) => <Banner key={i} flag={g} frame={frame} />)}
    {effects > 0 && <FightEffects hits={[...of.hits, ...beats]} arms={arms} frame={frame} amount={effects} />}
  </>
  );
};
