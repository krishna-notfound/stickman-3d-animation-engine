/** Bodies that bend, dig, squat, sit and kneel: for looking at clothes below the waist and for the checks in scripts/test-gaps.ts. */
import { actor, type Actor, type Pose } from '../engine/actor.ts';
import { add, forwardOf, mul, rightOf, twoBone, type Vec3 } from '../engine/math.ts';
import type { Look, Wear } from '../engine/draw.ts';

export interface Body { name: string; who: (wear: Wear[], more?: { look?: Look; at?: [number, number]; style?: '2d' | '3d' }) => Actor; frame: number }
const legsTo = (a: Actor, put: (p: Pose, s: 'L' | 'R', k: number) => { ankle: Vec3; toe: Vec3; pole?: Vec3 }) => a.override(0, 1e9, (p) => {
  for (const s of ['L', 'R'] as const) {
    const [leg, foot] = s === 'L' ? [p.legL, p.footL] : [p.legR, p.footR];
    const to = put(p, s, s === 'R' ? 1 : -1);
    foot.ankle = to.ankle; foot.toe = to.toe;
    const ik = twoBone(leg.a, to.ankle, p.build.leg, p.build.leg, to.pole ?? add(forwardOf(p.yaw), mul(rightOf(p.yaw), s === 'R' ? 0.2 : -0.2)), 1.2);
    leg.mid = ik.mid; leg.end = ik.end;
  }
});
const make = (name: string, act: (a: Actor) => unknown, facing = 0): Body => ({ name, frame: 40, who: (wear, more = {}) => { const a = actor({ facing, seed: 3, look: { hair: { style: 'short', color: '#4a2c1d' }, hat: { style: 'none' }, outfit: { style: 'plain', color: '#dfe6f0' }, wear }, ...more } as never); act(a); return a; } });
export const bodies = (facing = 0): Body[] => [
  make('stand', () => {}, facing),
  make('bend', (a) => a.move('lean', 0, 10, 1.14).move('crouch', 0, 10, 0.25), facing),
  make('dig', (a) => a.move('lean', 0, 10, 0.75).move('crouch', 0, 10, 0.12), facing),
  make('squat', (a) => a.move('crouch', 0, 10, 0.44).move('lean', 0, 10, 0.35), facing),
  make('chair', (a) => a.sit(0, { height: 0.42 }), facing),
  make('low stool', (a) => a.sit(0, { height: 0.26 }), facing),
  make('ground', (a) => legsTo(a.move('crouch', 0, 10, a.build.hip - 0.13), (p, _s, k) => { const [f, r] = [forwardOf(p.yaw), rightOf(p.yaw)]; const ankle = add([p.hips[0], 0.024, p.hips[2]], add(mul(f, 0.62), mul(r, 0.1 * k))); return { ankle, toe: add(ankle, [f[0] * 0.03, 0.12, f[2] * 0.03]), pole: [0, 1, 0] }; }), facing),
  make('kneel', (a) => legsTo(a.move('crouch', 0, 10, a.build.hip - a.build.leg * 1.04), (p, _s, k) => { const [f, r] = [forwardOf(p.yaw), rightOf(p.yaw)]; const ankle = add([p.hips[0], 0.03, p.hips[2]], add(mul(f, -p.build.leg * 0.94), mul(r, 0.09 * k))); return { ankle, toe: add(ankle, mul(f, -0.12)) }; }), facing),
];
/** The same for the wear sheets, each turned so that its fault would show: bending from the side, sitting nearly from the front. */
export const BENT_POSES = bodies().map((b) => ({ name: b.name, make: (o: { look?: Look; at?: [number, number]; facing?: number; style?: '2d' | '3d' }) => {
  const turn = ({ bend: 1.4, dig: 1.4, kneel: 0.9, ground: 0.6 } as Record<string, number>)[b.name] ?? 0.3;
  return { who: bodies((o.facing ?? 0) + turn).find((q) => q.name === b.name)!.who([], { look: o.look, at: o.at, style: o.style }), frame: b.frame };
} }));
