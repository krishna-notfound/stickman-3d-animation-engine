/** Poses that show whether a thing is really worn: used by the wear sheets and by the checks in scripts/test-engine.ts. */
import { actor, FACE, stairs, type Actor, type Pose, type Side } from '../engine/actor.ts';
import type { Look } from '../engine/draw.ts';
import { add, forwardOf, lerp3, mul, ramp, rightOf, twoBone, type Vec3 } from '../engine/math.ts';

export interface WearPose { name: string; make: (o: { look?: Look; at?: [number, number]; facing?: number; y?: number; style?: '2d' | '3d' }) => { who: Actor; frame: number } }

/** Puts the feet where they are wanted and bends the knees to fit. */
function feet(p: Pose, on: Partial<Record<Side, { ankle: Vec3; toe: Vec3 }>>): void {
  const f = forwardOf(p.yaw);
  for (const s of ['L', 'R'] as const) {
    const to = on[s];
    if (!to) continue;
    const [leg, foot] = s === 'L' ? [p.legL, p.footL] : [p.legR, p.footR];
    foot.ankle = to.ankle;
    foot.toe = to.toe;
    foot.planted = false;
    const ik = twoBone(leg.a, to.ankle, p.build.leg, p.build.leg, add(f, mul(rightOf(p.yaw), s === 'R' ? 0.2 : -0.2)), 1.2);
    leg.mid = ik.mid;
    leg.end = ik.end;
  }
}
/** Hanging from both hands, the feet let go: toes down. */
export function hangFrom(a: Actor, t: number, high = 0.75): Actor {
  a.move('lift', t, t + 6, high);
  for (const s of ['L', 'R'] as const) a.hand(s, t, { right: s === 'R' ? 0.2 : -0.2, up: 1.08, forward: 0.1 }, { frames: 5 });
  return a.override(t, 1e9, (p, n) => {
    const w = ramp(n, t, t + 6);
    const [f, r] = [forwardOf(p.yaw), rightOf(p.yaw)];
    const leg = p.build.leg * 1.94;
    const at = (s: Side) => {
      const k = s === 'R' ? 1 : -1;
      const hip = s === 'R' ? p.legR.a : p.legL.a;
      const ankle = add(hip, add(mul(f, 0.05 * k + 0.05 * Math.sin(n * 0.12 + k)), add(mul(r, 0.02 * k), [0, -leg, 0])));
      const was = s === 'R' ? p.footR : p.footL;
      const toe = add(ankle, mul(add(mul(f, 0.42 + 0.1 * k), [0, -0.9, 0]), p.build.foot));
      return { ankle: lerp3(was.ankle, ankle, w), toe: lerp3(was.toe, toe, w) };
    };
    feet(p, { L: at('L'), R: at('R') });
  });
}
/** One knee on the ground, the toes of that foot bent under it. */
export function kneelDown(a: Actor, t: number): Actor {
  a.move('crouch', t, t + 10, a.build.hip - a.build.leg * 1.12);
  return a.override(t, 1e9, (p, n) => {
    const w = ramp(n, t, t + 10);
    const [f, r] = [forwardOf(p.yaw), rightOf(p.yaw)];
    const L = p.build.foot;
    const y = p.root[1] + 0.022;
    const front = add([p.root[0], y, p.root[2]], add(mul(f, 0.3), mul(r, -0.09)));
    const back = add([p.root[0], y + L * 0.9, p.root[2]], add(mul(f, -p.build.leg * 0.86), mul(r, 0.09)));
    feet(p, {
      L: { ankle: lerp3(p.footL.ankle, front, w), toe: lerp3(p.footL.toe, add(front, mul(f, L)), w) },
      R: { ankle: lerp3(p.footR.ankle, back, w), toe: lerp3(p.footR.toe, add(back, [f[0] * L * 0.4, -L * 0.9, f[2] * L * 0.4]), w) },
    });
  });
}
const tiptoe = (a: Actor): Actor => a.override(0, 1e9, (p) => {
  const L = p.build.foot;
  const up = (q: { ankle: Vec3; toe: Vec3 }) => { const d = [q.toe[0] - q.ankle[0], 0, q.toe[2] - q.ankle[2]] as Vec3; return { ankle: add(q.ankle, [d[0] * 0.5, L * 0.85, d[2] * 0.5]) as Vec3, toe: q.toe }; };
  const high = (v: Vec3): Vec3 => [v[0], v[1] + L * 0.8, v[2]];
  p.hips = high(p.hips);
  p.torsoTop = high(p.torsoTop);
  p.headCenter = high(p.headCenter);
  for (const l of [p.armL, p.armR]) [l.a, l.mid, l.end] = [high(l.a), high(l.mid), high(l.end)];
  for (const l of [p.legL, p.legR]) l.a = high(l.a);
  feet(p, { L: up(p.footL), R: up(p.footR) });
});

const pose = (name: string, frame: number, act: (a: Actor) => unknown, more: { turn?: number } = {}): WearPose => ({
  name,
  make: (o) => {
    const a = actor({ look: o.look, at: o.at, facing: (o.facing ?? 0) + (more.turn ?? 0), ground: o.y === undefined ? undefined : () => o.y!, style: o.style, seed: 3 });
    act(a);
    return { who: a, frame };
  },
});
/** Walks that end where the figure should stand in the picture. */
const go = (a: Actor, style: 'walk' | 'run' | 'sneak', back: number) => {
  const p = a.rootAt(0);
  const f = forwardOf(a.pose(0).yaw);
  a.walkTo([p[0] + f[0] * back, p[2] + f[2] * back], 0, { style });
};
export const WEAR_POSES: WearPose[] = [
  pose('stand', 10, () => {}),
  pose('walk', 29, (a) => go(a, 'walk', 2.5)),
  pose('walk 2', 34, (a) => go(a, 'walk', 2.5)),
  pose('run', 20, (a) => go(a, 'run', 3.2)),
  pose('run 2', 24, (a) => go(a, 'run', 3.2)),
  pose('kneel', 20, (a) => kneelDown(a, 0)),
  pose('sit', 20, (a) => a.sit(0, { height: 0.42 })),
  pose('hang', 20, (a) => hangFrom(a, 0)),
  pose('jump', 14, (a) => a.jump(0, 0.4)),
  pose('tiptoe', 10, tiptoe),
  pose('lie', 40, (a) => a.lieDown(0)),
  pose('fall', 24, (a) => a.fallOver(0, { way: 'forward' })),
  { name: 'climb', make: (o) => {
    const facing = o.facing ?? 0;
    const at = o.at ?? [0, 0];
    const s = stairs({ at, facing, count: 5, rise: 0.17, depth: 0.3 });
    const y = o.y ?? 0;
    const st = { ...s, ground: (x: number, z: number) => s.ground(x, z) + y };
    const f = forwardOf(facing);
    const a = actor({ look: o.look, at: [at[0] - f[0] * 0.3, at[1] - f[2] * 0.3], facing, ground: st.ground, style: o.style, seed: 3 });
    a.climb(st, 0);
    return { who: a, frame: 32 };
  } },
];
export { FACE };
