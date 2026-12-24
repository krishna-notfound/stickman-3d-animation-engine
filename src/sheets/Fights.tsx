/** Fights for looking: one list of beats or a written fight, from the side or from three quarters, in ink and solid. */
import React from 'react';
import { getInputProps, useCurrentFrame } from 'remotion';
import { actor, fight, Figure, role, type Fight, type FightOptions, type FigureStyle, type Vec3 } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

export interface FightSheet { style?: FigureStyle; angle?: number; options?: Partial<FightOptions>; gap?: number; who?: [string, string]; far?: number }
/** `--props='{"options":{"style":"street","seed":3},"angle":0.7}'` */
export const FightView: React.FC<FightSheet> = (given) => {
  const f = useCurrentFrame();
  const props = { ...given, ...(getInputProps() as FightSheet) };
  const gap = props.gap ?? 2;
  const play = usePlay((): { a: ReturnType<typeof actor>; b: ReturnType<typeof actor>; r: Fight } => {
    const [x, y] = props.who ?? ['athlete', 'thief'];
    const a = role(x as never, { at: [-gap / 2, 0], facing: Math.PI / 2, seed: 1 });
    const b = role(y as never, { at: [gap / 2, 0], facing: -Math.PI / 2, seed: 2 });
    return { a, b, r: fight(a, b, { from: 6, ...props.options }) };
  });
  // The middle between them, followed softly.
  const mid = (g: number): [number, number] => { const [p, q] = [play.a.rootAt(g), play.b.rootAt(g)]; return [(p[0] + q[0]) / 2, (p[2] + q[2]) / 2]; };
  let [x, z] = [0, 0];
  for (let i = -12; i <= 12; i++) { const m = mid(Math.max(0, f + i)); x += m[0] / 25; z += m[1] / 25; }
  const v = props.angle ?? 0;
  const R = props.far ?? 7.5;
  const cam: Vec3 = [x + Math.sin(v) * R, 1.5, z + Math.cos(v) * R];
  return (
    <Stage shots={[{ f: 0, pos: cam, look: [x, 0.82, z] }]} fov={22} fog={[20, 40]} focus={[x, 0.8, z]}>
      <Figure actor={play.a} frame={f} style={props.style ?? '2d'} />
      <Figure actor={play.b} frame={f} style={props.style ?? '2d'} />
    </Stage>
  );
};
