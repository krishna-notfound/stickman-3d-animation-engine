/** Fights for looking: one list of beats or a written fight, from the side or from three quarters, in ink and solid. */
import React from 'react';
import { getInputProps, useCurrentFrame } from 'remotion';
import { actor, fight, Figure, mob, role, type MobOptions, type Fight, type FightOptions, type FigureStyle, type Vec3, FightEffects, Weapons, weaponNames, weaponOf, Tool, Fighter } from '../engine';
import { Stage, usePlay } from '../demo/Stage';

export interface FightSheet { style?: FigureStyle; angle?: number; options?: Partial<FightOptions>; gap?: number; who?: [string, string]; far?: number; /** Look at this point, for close pictures. */ at?: Vec3; fov?: number }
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
  if (props.at) [x, z] = [props.at[0], props.at[2]];
  const cam: Vec3 = [x + Math.sin(v) * R, props.at ? props.at[1] + 0.3 : 1.5, z + Math.cos(v) * R];
  return (
    <Stage shots={[{ f: 0, pos: cam, look: props.at ?? [x, 0.82, z] }]} fov={props.fov ?? 22} fog={[20, 40]} focus={[x, 0.8, z]}>
      <Figure actor={play.a} frame={f} style={props.style ?? '2d'} />
      <Figure actor={play.b} frame={f} style={props.style ?? '2d'} />
      <Weapons of={play.r} frame={f} style={props.style ?? '2d'} />
      <FightEffects of={play.r} frame={f} />
    </Stage>
  );
};

/** One against many. `--props='{"options":{"seed":2},"count":5}'` */
export const MobView: React.FC<{ style?: FigureStyle; angle?: number; options?: Partial<MobOptions>; count?: number; far?: number }> = (given) => {
  const f = useCurrentFrame();
  const props = { ...given, ...(getInputProps() as object) } as typeof given;
  const n = props.count ?? 5;
  const play = usePlay(() => {
    const hero = role('hero', { at: [0, 0], facing: 0.3, seed: 1 });
    const foes = Array.from({ length: n }, (_, i) => role((['thief', 'pirate', 'prisoner', 'builder', 'cowboy', 'fisher'] as const)[i % 6], { at: [(i % 2 ? -1 : 1) * (4 + i * 0.6), -0.6 * (i % 3) + 0.2], facing: i % 2 ? Math.PI / 2 : -Math.PI / 2, seed: i + 2 }));
    return { hero, foes, r: mob(hero, foes, { from: 0, seconds: 14, ...props.options }) };
  });
  const v = props.angle ?? 0;
  const R = props.far ?? 10;
  const cam: Vec3 = [Math.sin(v) * R, 2.1, Math.cos(v) * R];
  return (
    <Stage shots={[{ f: 0, pos: cam, look: [0, 0.8, 0] }]} fov={26} fog={[24, 50]} span={7}>
      {[play.hero, ...play.foes].map((a, i) => <Figure key={i} actor={a} frame={f} style={props.style ?? '2d'} />)}
      <Weapons of={play.r} frame={f} style={props.style ?? '2d'} />
      <FightEffects of={play.r} frame={f} />
    </Stage>
  );
};

/** Every weapon in the hand of somebody, for looking at shapes. */
export const WeaponSheet: React.FC<{ style?: FigureStyle; turn?: number }> = (given) => {
  const f = useCurrentFrame();
  const props = { ...given, ...(getInputProps() as object) } as typeof given;
  const list = usePlay(() => weaponNames().filter((n) => n !== 'arrow').map((n, i) => {
    const w = weaponOf(n);
    const a = role((['athlete', 'pirate', 'king', 'cowboy'] as const)[i % 4], { at: [(i % 6) * 1.35 - 3.4, 0], facing: props.turn ?? 0.6, seed: i });
    const g = new Fighter(a, 0, { name: 'a' });
    const t = new Tool(g, w, { hand: w.as === 'shield' ? 'L' : 'R', off: w.as === 'shield', drawn: true });
    g.hand(t.hand, -10, 0, { right: w.as === 'shield' ? -0.2 : 0.28, up: 0.3, forward: 0.3 });
    t.turn(-10, 0, w.as === 'shield' ? { y: [0, 1, 0], x: [1, 0, -0.2] } : { y: [0.3, 0.95, 0.1], x: [0.6, 0, 0.8] });
    g.hold(1e5);
    return { a, t, row: Math.floor(i / 6) };
  }));
  const style = props.style ?? '2d';
  return (
    <>
      {[0, 1, 2].map((r) => (
        <div key={r} style={{ position: 'absolute', left: 0, top: r * 400, width: 1600, height: 400, overflow: 'hidden' }}>
          <Stage height={400} shots={[{ f: 0, pos: [0, 1.3, 9], look: [0, 0.95, 0] }]} fov={14} fog={[20, 40]}>
            {list.filter((q) => q.row === r).map(({ a, t }, i) => <React.Fragment key={i}><Figure actor={a} frame={f} style={style} /><Weapons of={[t]} frame={f} style={style} /></React.Fragment>)}
          </Stage>
        </div>
      ))}
    </>
  );
};
