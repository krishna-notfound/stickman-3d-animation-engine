/**
 * The tools of everybody who fights out of a movement: running without stopping, rolling, sliding, hands that carry the body, and the
 * measured things of a place (walls, tables, blocks, rails). Ninjutsu, parkour and capoeira are written with it.
 */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { G } from '../falls.ts';
import type { FootAt, Half, Place } from '../rig.ts';
import type { Fighter } from '../rig.ts';
import { flatFrame, flipped, spun, tilted, yawOf, type Frame3 } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, spot } from '../steps.ts';

export const HALVES: Half[] = ['front', 'back'];
export type Spot = [number, number];
/** -1 for the front hand or foot, 1 for the back one: the `right` of a left lead. */
export const side = (h: Half) => (h === 'front' ? -1 : 1);
export const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
export const smooth = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
export const part = (f: number, a: number, b: number) => clamp((f - a) / Math.max(1e-6, b - a), 0, 1);
export const on = (p: Vec3 | Spot, d: Vec3, k: number): Spot => [p[0] + d[0] * k, (p.length === 3 ? p[2] : p[1]) + d[2] * k];
export const ways = (yaw: number): Vec3 => [Math.sin(yaw), 0, Math.cos(yaw)];
/** Larger or smaller than the usual person. */
export const sizeOf = (a: Fighter) => a.build.leg / 0.345;
/** A palm on the ground there. */
export const palm = (a: Fighter, x: number, z: number, up = 0.036): Vec3 => [x, a.actor.groundAt(x, z) + up, z];

/** The side in front, so that chest and face stay open to the viewer while he looks along `yaw`. */
export function openTo(a: Fighter, t: number, yaw: number): void {
  const right: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
  a.turnLead(t, right[0] * a.view[0] + right[2] * a.view[2] >= -0.2 ? 'L' : 'R');
}
/** Both have changed sides: from now on whoever turns round shows the viewer the chest and not the back. */
export const changedSides = (a: Fighter, b: Fighter): void => { a.gear.sides = b.gear.sides = true; };

/** How the body stands in space on a frame, without its place: body, trunk, and how far bending pushes the hips away. */
export function hold(a: Fighter, f: number): { body: Frame3; trunk: Frame3; off: Vec3 } {
  const v = (k: Parameters<Fighter['value']>[0]) => a.value(k, f);
  const body = spun(tilted(flipped(flatFrame(v('yaw')), v('flip')), v('tilt')), v('spin'));
  const [lean, sway] = [v('lean'), v('sway')];
  return { body, trunk: tilted(flipped(body, lean), sway), off: add(mul(body.f, v('shiftF') - 0.17 * clamp(lean, -0.5, 1.2) * (1 - 0.3 * Math.abs(lean))), mul(body.r, v('shiftR') - 0.12 * sway)) };
}
/** From `t0` on the hips are where `at` says, whatever the body does meanwhile. `alive` has to be 0. */
export function hipsTo(a: Fighter, t0: number, t1: number, at: (f: number) => Vec3): void {
  const root = (f: number): Vec3 => sub(at(f), hold(a, f).off);
  a.go(t0, t1, (f) => { const p = root(f); return [p[0], p[2]]; }, t1 - t0 < 1 ? 'linear' : 'inOut');
  a.key('h', t0, t1, (f) => { const p = root(f); return p[1] - a.actor.groundAt(p[0], p[2]); }, t1 - t0 < 1 ? 'linear' : 'inOut');
}
/** From `t0` on the middle between the shoulders is there: for whoever stands on the hands. */
export function shouldersTo(a: Fighter, t0: number, t1: number, at: (f: number) => Vec3): void {
  hipsTo(a, t0, t1, (f) => sub(at(f), mul(hold(a, f).trunk.u, a.build.shoulder)));
}
/** Height of the hips with which the lowest part of trunk and head touches the ground: for rolling and lying in any way. */
export function lowest(a: Fighter, f: number): number {
  const b = a.build;
  const { body, trunk, off } = hold(a, f);
  const [lean, sway] = [a.value('lean', f), a.value('sway', f)];
  const neck = tilted(flipped(body, lean * 0.6 + a.value('neckF', f)), sway * 0.6 + a.value('neckR', f)).u;
  const thick = b.depth * (b.waist / 0.165) * 1.05;
  const top = trunk.u[1] * b.torso;
  return -off[1] - Math.min(-thick, trunk.u[1] * b.torso * 0.5 - thick, top - b.chest * 0.8, top + neck[1] * b.head * 0.84 - b.head * (b.headTall ?? 1) * 0.96);
}

/** A place on him that is not higher than `most` metres over the ground: a child does not kick a giant on the chin. */
export function lowerSpot(b: Fighter, t: number, dir: Vec3, at: Vec3, most: number, spotAt: (up: number) => Vec3): Vec3 {
  const r = b.rootAt(t);
  if (at[1] - r[1] <= most) return at;
  const c = b.bones(t);
  return spotAt(clamp((r[1] + most - c.hips[1]) / Math.max(0.05, c.top[1] - c.hips[1]), 0.05, 0.9));
}

// ---------------------------------------------------------------- the place
/** Something with a flat top that one can put the hands on: a table, a car, a low wall, a crate. */
export interface Block { at: Vec3; /** Wide (along its own x), high, deep. */ size: Vec3; /** Turned round the upright axis, radians to the left. */ turn: number }
export const blocksOf = (place: Place): Block[] => [
  ...(place.blocks ?? []).map((b) => ({ at: b.at, size: b.size, turn: b.turn ?? 0 })),
  ...(place.tables ?? []).map((t) => ({ at: t.at, size: [(t.size ?? 0.5) * 2, t.height, Math.min((t.size ?? 0.5) * 2, 0.7)] as Vec3, turn: 0 })),
];
/** Where a straight way enters and leaves a block, and how far beside its middle it passes. Null when it goes past. */
export function through(b: Block, p: Vec3 | Spot, d: Vec3): { near: number; far: number; top: number } | null {
  const [x, z] = [p[0] - b.at[0], (p.length === 3 ? p[2] : p[1]) - b.at[2]];
  const [c, s] = [Math.cos(b.turn), Math.sin(b.turn)];
  const [px, pz, dx, dz] = [x * c - z * s, x * s + z * c, d[0] * c - d[2] * s, d[0] * s + d[2] * c];
  let [lo, hi] = [-1e9, 1e9];
  for (const [q, v, h] of [[px, dx, b.size[0] / 2], [pz, dz, b.size[2] / 2]] as const) {
    if (Math.abs(v) < 1e-6) { if (Math.abs(q) > h) return null; continue; }
    const [u, w] = [(-h - q) / v, (h - q) / v];
    lo = Math.max(lo, Math.min(u, w));
    hi = Math.min(hi, Math.max(u, w));
  }
  return hi <= lo ? null : { near: lo, far: hi, top: b.at[1] + b.size[1] };
}
/** The next block on the way. `top` is its height over the ground on which he stands. */
export function blockAhead(a: Fighter, p: Vec3 | Spot, d: Vec3, most = 6): { block: Block; near: number; far: number; top: number } | null {
  // A railing is a very thin block.
  const rails: Block[] = (a.place.rails ?? []).map((r) => { const v = sub(r.to, r.from); const x = add(r.from, mul(v, 0.5)); const y = Math.min(r.from[1], r.to[1]); const g = a.actor.groundAt(x[0], x[2]); return { at: [x[0], g, x[2]] as Vec3, size: [Math.hypot(v[0], v[2]), y - g, 0.06] as Vec3, turn: Math.atan2(-v[2], v[0]) }; }).filter((b) => b.size[1] < 1.25);
  const l = [...blocksOf(a.place), ...rails].map((block) => ({ block, hit: through(block, p, d) })).filter((q) => q.hit && q.hit.near > -0.1 && q.hit.near < most).sort((x, y) => x.hit!.near - y.hit!.near)[0];
  return l ? { block: l.block, ...l.hit!, top: l.hit!.top - a.actor.groundAt(p[0], p.length === 3 ? p[2] : p[1]) } : null;
}
export interface Wall { n: Vec3; at: Vec3; far: number }
/** Walls that he can reach, the nearest first. `n` points out of the wall. */
export const wallsNear = (a: Fighter, p: Vec3, most = 4): Wall[] => (a.place.walls ?? []).map((w) => { const n = norm([w.facing[0], 0, w.facing[2]]); return { n, at: w.at, far: (p[0] - w.at[0]) * n[0] + (p[2] - w.at[2]) * n[2] }; }).filter((w) => w.far > 0.1 && w.far < most).sort((x, y) => x.far - y.far);

// ---------------------------------------------------------------- running
export interface RunOptions {
  /** Metres a frame. 0.15 is a run, 0.19 is as fast as one can. */
  speed?: number;
  /** Arms laid back like wings, swinging, or left to whoever writes them. */
  arms?: 'back' | 'pump' | 'none';
  /** He is running already. */
  flying?: boolean;
  /** He stops at the end. Otherwise he goes on with full speed into what comes next. */
  stops?: boolean;
  lean?: number; low?: number;
  /** The foot that shall land last. */
  last?: Half;
  /** Exactly so many frames, for a blow on a certain frame. */
  frames?: number;
  /** Trunk and height stay as they are: only the legs run. */
  keep?: boolean;
}
/** Frames that a run needs. */
export const runTime = (D: number, o: RunOptions = {}): number => Math.max(4, Math.round(D / (o.speed ?? 0.155) + (o.flying ? 0 : 3.5) + (o.stops ? 3 : 0)));
/**
 * A run that needs no start and no end: with real steps, the free leg folding under the body, both feet off the ground for a moment.
 * Returns the frame of arrival, and which foot has just landed.
 */
export function run(a: Fighter, t: number, to: Spot, o: RunOptions = {}): { end: number; last: Half } {
  const p = a.rootAt(t);
  const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
  const N = o.frames ?? runTime(D, o);
  const end = t + N;
  const yaw = near(a.value('yaw', t), Math.atan2(to[0] - p[0], to[1] - p[2]));
  const d = ways(yaw);
  const [A, B] = [o.flying ? 0 : 7, o.stops ? 6 : 0];
  const v = D / (N - A / 2 - B / 2);
  const way = (f: number): number => { const q = clamp(f - t, 0, N); const s = q < A ? (v * q * q) / (2 * A) : v * (q - A / 2); const l = q - (N - B); return l > 0 && B ? s - (v * l * l) / (2 * B) : s; };
  a.key('alive', t, t + 3, 0).key('yaw', t, t + Math.min(5, N * 0.6), yaw);
  a.go(t, t + (o.flying ? 0.01 : 2), (f) => on(p, d, way(f)), 'linear');
  // One step in five or six frames; the feet land a little ahead of the body.
  const n = Math.max(o.flying ? 1 : 2, Math.round(N / 5.2));
  const F = N / n;
  const k = sizeOf(a);
  const low = a.build.hip * (1 - (o.low ?? (o.arms === 'back' ? 0.17 : 0.1)));
  const first: Half = o.last ? (n % 2 ? o.last : o.last === 'front' ? 'back' : 'front') : (() => { const q = (h: Half) => { const s = a.footAt(h, t).p; return (s[0] - p[0]) * d[0] + (s[2] - p[2]) * d[2]; }; return q('front') <= q('back') ? 'front' as const : 'back' as const; })();
  if (!o.keep) a.key('h', t, t + Math.min(5, N * 0.6), (f) => low + 0.035 * k * Math.abs(Math.sin(((f - t) / F) * Math.PI)));
  if (!o.keep) a.set(t, t + Math.min(6, N * 0.7), { lean: o.lean ?? (o.arms === 'back' ? 0.62 : 0.36), sway: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, neckF: o.arms === 'back' ? -0.12 : 0 });
  const turn = (f: number) => Math.cos(((f - t) / F) * Math.PI) * (first === 'front' ? 1 : -1);
  if (!o.keep) a.key('hip', t, t + 5, (f) => 0.16 * turn(f)).key('twist', t, t + 5, (f) => (o.arms === 'back' ? -0.14 : -0.42) * turn(f));
  if (o.stops) a.set(end - 6, end, { lean: 0.1 });
  let h = first;
  for (let i = 1; i <= n; i++) {
    const land = t + i * F;
    const lift = Math.max(t + (i === 1 ? 0.5 : 0), land - F * 1.42);
    const q = on(p, d, way(land) + (i === n && !o.stops ? 0.24 : 0.2 * Math.min(1, v / 0.15)) * k);
    const s = (a.side(h) === 'R' ? 1 : -1) * 0.05 * k;
    const at: Spot = [q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s];
    const air = land - lift;
    // The heel goes up behind, the knee comes through, and the foot falls.
    a.foot(h, lift, lift + air * 0.46, a.legAt(h, 0.05, -0.36 * k, -0.3 * k, [0, -0.75, -0.7]), { ease: 'inOut', knee: [0.1, -0.2, 1] });
    a.foot(h, lift + air * 0.4, lift + air * 0.78, a.legAt(h, 0.05, -0.38 * k, 0.24 * k, [0, -0.5, 0.9]), { ease: 'inOut', knee: [0.1, 0.4, 1] });
    a.foot(h, lift + air * 0.74, land, a.stand(at[0], at[1], yaw, 0.15), { ease: 'inOut' });
    h = h === 'front' ? 'back' : 'front';
  }
  if (o.arms === 'back') armsBack(a, t, t + Math.min(6, N * 0.7));
  else if (o.arms !== 'none') for (const q of HALVES) a.hand(q, t, t + 4, (f) => { const c = a.bones(f); const w = turn(f) * (q === 'front' ? 1 : -1); return add(c.hips, add(mul(c.trunk.r, side(q) * a.mAt(f) * 0.19 * k), add(mul(c.trunk.u, (0.2 + 0.1 * Math.max(0, w)) * k), mul(c.trunk.f, (0.06 + 0.4 * w) * k)))); }, { elbow: [0.3, -0.5, -1] });
  return { end, last: h === 'front' ? 'back' : 'front' };
}
/** Both arms straight behind the body, trembling a little in the wind. */
export function armsBack(a: Fighter, t0: number, t1: number): void {
  const k = a.build.arm / 0.265;
  for (const q of HALVES) a.hand(q, t0, t1, (f) => { const c = a.bones(f); return add(a.shoulder(f, q), mul(add(mul(c.trunk.r, side(q) * a.mAt(f) * (0.11 + 0.02 * Math.sin(f * 1.3 + side(q)))), add(mul(c.trunk.u, -0.1 + 0.025 * Math.sin(f * 1.7 + side(q))), mul(c.trunk.f, -0.5))), k)); }, { ease: 'out', elbow: [0.4, 0.5, -0.2] });
}
/** Stops out of a run in a low skid, turned across the way, one hand near the ground. Ends in the guard. `yaw`: where he looks then. */
export function skid(a: Fighter, t: number, d: Vec3, o: { dist?: number; yaw?: number; hand?: boolean } = {}): number {
  const p = a.rootAt(t);
  const D = o.dist ?? 0.62;
  const yaw = near(a.value('yaw', t), o.yaw ?? yawOf(mul(d, -1)));
  openTo(a, t, yaw);
  const N = 13;
  const go = (f: number) => D * (1 - (1 - part(f, t, t + N)) ** 2.2);
  a.key('alive', t, t + 2, 0).go(t, t + 0.01, (f) => on(p, d, go(f)), 'linear').key('yaw', t, t + 7, yaw);
  // The feet slide with him, wide, like brakes.
  a.set(t, t + 6, { h: a.build.hip * 0.58, lean: 0.62, hip: -0.5, twist: 0, shiftF: 0, sway: 0, neckF: 0, look: 1, flip: 0, tilt: 0, spin: 0 }, 'out');
  for (const h of HALVES) { const s = spot(a, h, [0, 0], yaw, 1.5); a.foot(h, t + (h === 'front' ? 0 : 1), t + 6, (f) => { const q = on(p, d, go(f)); return a.stand(q[0] + s.at[0], q[1] + s.at[1], s.yaw, 0); }, { arc: 0.05 }); }
  a.hand('back', t, t + 6, (f) => { const c = a.bones(f); const q = add(c.hips, add(mul(c.body.f, 0.26), mul(c.body.r, 0.3 * a.mAt(f)))); return palm(a, q[0], q[2], o.hand === false ? 0.3 : 0.036); }, { ease: 'out' });
  a.hand('front', t, t + 6, { right: -0.42, up: 0.5, forward: -0.1 }, { ease: 'out', elbow: [1, 0.3, -0.4] });
  const stop = t + N;
  const at = on(p, d, D);
  for (const h of HALVES) { const s = spot(a, h, at, yaw, 1.5); a.foot(h, stop, stop + 0.01, a.stand(s.at[0], s.at[1], s.yaw, 0), { ease: 'linear' }); }
  a.go(stop, stop + 0.01, at, 'linear');
  guard(a, stop + 1, stop + 11);
  plant(a, stop + 2, 9, { at, yaw });
  return stop + 9;
}

/**
 * How somebody comes out of a big movement, by his level (`c.rank`): a beginner rows with the arms and is surprised that he stands, a trained one
 * stands, a master is ready before the other one has landed. Returns the frame when he is free again.
 */
export function comesDown(a: Fighter, t: number, end: number, rank: number | undefined): number {
  if (rank === undefined || (rank >= 0.3 && rank <= 0.6)) return end;
  if (rank > 0.6) return Math.max(t + 5, Math.round(end - (end - t) * (rank - 0.6) * 0.6));
  const k = 1 - rank / 0.3;
  a.pulse('sway', t + 1, 0.34 * k, 4, 1, 6, 'inOut').pulse('sway', t + 9, -0.26 * k, 4, 1, 7, 'inOut').pulse('lean', t + 3, 0.22 * k, 5, 1, 8, 'inOut').pulse('headRoll', t + 5, 0.25 * k, 4, 1, 7, 'inOut');
  a.nudge('front', t + 1, [-0.26 * k, 0.3 * k, -0.1 * k], 4, 7, 8).nudge('back', t + 4, [0.28 * k, 0.34 * k, -0.12 * k], 4, 7, 8);
  a.face('shock', t, 0.6 * k).face('happy', t + 14, 0.3 * k);
  return end + Math.round(10 * k);
}

// ---------------------------------------------------------------- over the ground
/**
 * A roll over the shoulder, out of a run or out of standing, and on without stopping. Hands go down first, the back is round, and the body
 * never leaves the ground. `ends`: 'runs' goes on with speed, 'low' stays in the knees.
 */
export function roll(a: Fighter, t: number, d: Vec3, o: { dist?: number; frames?: number; flying?: boolean; ends?: 'runs' | 'low' | 'guard' } = {}): { up: number; at: Spot } {
  const k = sizeOf(a);
  // Out of a run it is long and flat, or the run would stop in it.
  const D = (o.dist ?? (o.flying ? 2.15 : 1.35)) * (0.4 + 0.6 * k);
  const T = o.frames ?? 15;
  const p = a.rootAt(t);
  const yaw = near(a.value('yaw', t), yawOf(d));
  const dive = t + (o.flying ? 5 : 6);
  const up = dive + T;
  const to = on(p, d, D);
  a.key('alive', t, t + 2, 0).key('yaw', t, dive, yaw);
  a.go(t, up, to, o.flying ? 'linear' : (u) => u * (0.55 + 0.45 * u));
  a.set(t, dive, { lean: 1.05, hip: 0, twist: 0.25, sway: 0, shiftF: 0, shiftR: 0, look: 0, neckF: 0.55 }, 'inOut');
  a.set(dive - 1, dive + 3, { lean: 1.15, neckF: 1.15 });
  // A whole turn is no turn: 0 again at the end, so that nothing is left for whoever writes next.
  const turn = (f: number) => { const u = part(f, dive - 2, up); return u >= 1 ? 0 : Math.PI * 2 * (0.75 * u + 0.25 * smooth(u)); };
  a.key('flip', dive - 2, dive - 1.99, turn, 'linear');
  // Over one shoulder: tipped to the side while the back is on the ground.
  a.key('tilt', dive - 1, dive + 4, 0.42).key('tilt', dive + T * 0.55, up - 1, 0);
  const y0 = a.bones(t).hips[1] - a.bones(t).root[1];
  a.key('h', t, t + 0.01, (f) => { const u = part(f, t, dive + 2); const w = part(f, up - 5, up); return lerp(lerp(y0, lowest(a, f), smooth(u)), a.build.hip * 0.55, smooth(w)); }, 'linear');
  // The hands reach the ground first and stay there while he goes over them.
  const m = a.m;
  for (const h of HALVES) {
    const q = on(p, d, D * 0.33 + (h === 'front' ? 0.1 : 0) * k);
    const s = side(h) * m * 0.17 * k;
    const spotH = palm(a, q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s);
    a.hand(h, t, dive - 2, spotH, { ease: 'inOut', elbow: [1, 0, -0.3] }).hand(h, dive + (k < 0.9 ? 4 : 3), dive + 7, { right: side(h) * 0.17, up: 0.12, forward: 0.32 }, { ease: 'inOut', elbow: [1, 0, 0] });
    a.foot(h, t + (h === 'front' ? 3 : 1), dive + 3, a.legAt(h, 0.09, -0.2 * k, (h === 'front' ? 0.2 : 0.06) * k, [0, -0.6, 0.6]), { ease: 'inOut', knee: [0.35, 0.8, 1] });
  }
  a.set(dive + T * 0.62, up, { lean: 0.6, neckF: 0, twist: 0, look: 1 }, 'inOut');
  const land = (h: Half) => { const q = on(p, d, D + (h === 'front' ? 0.16 : -0.14) * k); const s = (a.side(h) === 'R' ? 1 : -1) * 0.1 * k; return a.stand(q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s, yaw, h === 'back' ? 0.5 : 0); };
  a.foot('back', up - 6, up - 1, land('back'), { ease: 'inOut' }).foot('front', up - 5, up + 1, land('front'), { ease: 'inOut' });
  if (o.ends === 'guard') { guard(a, up, up + 10); plant(a, up + 1, 9, { at: to, yaw }); }
  return { up, at: to };
}
/** How much of a slide is behind him after a part of its time: it slows down a little. */
export const slid = (u: number) => 1.2 * u - 0.2 * u * u;
/**
 * Down on one hip, feet first, and through under something: one leg straight ahead, the other one folded, a hand trailing on the ground
 * behind. Out of a run. Returns when he is on his feet again, still moving.
 */
export function slide(a: Fighter, t: number, d: Vec3, o: { dist?: number; frames?: number; flat?: boolean; /** Metres on a frame, instead of an even slide. */ way?: (f: number) => number } = {}): { down: number; rise: number; up: number; at: Spot } {
  const k = sizeOf(a);
  const D0 = o.dist ?? 2.3;
  const T = o.frames ?? 17;
  const p = a.rootAt(t);
  const yaw = near(a.value('yaw', t), yawOf(d));
  const down = t + 5;
  const rise = down + T;
  const up = rise + 6;
  const way = o.way ?? ((f: number) => { const u = part(f, t, up); return D0 * slid(u); });
  const D = way(up);
  a.key('alive', t, t + 2, 0).key('yaw', t, t + 4, yaw).go(t, t + 0.01, (f) => on(p, d, way(f)), 'linear').go(up, up + 0.01, on(p, d, D), 'linear');
  // Flat enough to pass between two legs, or half sitting.
  const back = o.flat ? -1.4 : -0.72;
  a.set(t, down, { flip: back, lean: o.flat ? 0 : 0.12, hip: 0, twist: -0.25, sway: 0, shiftF: 0, tilt: o.flat ? 0.15 : 0.34, neckF: o.flat ? 0.3 : 0.62, look: 0.35 }, 'inOut');
  const y0 = a.bones(t).hips[1] - a.bones(t).root[1];
  a.key('h', t, t + 0.01, (f) => { const u = part(f, t, down + 1); const w = part(f, rise - 1, up); return lerp(lerp(y0, 0.115 * (a.build.waist / 0.165), u * u), a.build.hip * 0.62, smooth(w)); }, 'linear');
  const sides = { front: a.side('front'), back: a.side('back') };
  const flatFoot = (h: Half, out: number, ahead: number, high: number, toe: Vec3) => (f: number): FootAt => { const c = a.bones(f); const s = (sides[h] === 'R' ? 1 : -1) * out; const r: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)]; const q = add(c.hips, add(mul(d, ahead * k), mul(r, s))); const g = a.actor.groundAt(q[0], q[2]); return { p: [q[0], g + high, q[2]], d: norm(add(mul(d, toe[2]), add(mul(r, toe[0] * Math.sign(s)), [0, toe[1], 0]))), g: 0 }; };
  a.foot('back', t, down - 1, flatFoot('back', 0.07, 0.7, 0.13, [0.1, 0.85, 0.5]), { ease: 'out', knee: [0.1, 1, 0.2] });
  a.foot('front', t + 2, down + 1, flatFoot('front', 0.1, 0.2, 0.05, [0.5, -0.1, 0.8]), { ease: 'inOut', knee: [1, 0.9, 0.2] });
  // The hand behind draws a line on the ground; the other one is up for balance.
  a.hand('back', t, down + 1, (f) => { const c = a.bones(f); const q = add(a.shoulder(f, 'back'), add(mul(d, -0.2 * k), mul(c.chest.r, 0.13 * a.mAt(f) * k))); return palm(a, q[0], q[2]); }, { ease: 'inOut', elbow: [0.6, 0, -1] });
  a.hand('front', t, down, { right: -0.34, up: 0.44, forward: 0.34 }, { ease: 'out', elbow: [1, 0.2, 0] });
  // Up over the folded leg, with the speed that is left.
  a.set(rise - 1, up, { flip: 0, tilt: 0, lean: 0.62, twist: 0, neckF: 0, look: 1 }, 'inOut');
  const at = on(p, d, D);
  const stands = (h: Half, x: number, heel: number) => { const q = on(at, d, x * k); const s = (a.side(h) === 'R' ? 1 : -1) * 0.09 * k; return a.stand(q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s, yaw, heel); };
  a.foot('front', rise - 2, up - 1, stands('front', 0.14, 0), { ease: 'inOut' }).foot('back', rise, up + 1, stands('back', -0.18, 0.6), { ease: 'inOut' });
  a.hand('back', rise + 2, up + 2, { right: 0.24, up: 0.12, forward: 0.2 }).hand('front', rise + 1, up + 1, { right: -0.24, up: 0.2, forward: 0.24 });
  return { down, rise, up, at };
}
/** Off the ground on a true arc from the hips now to `y1`, over `T` frames. */
export function throwUp(a: Fighter, t: number, T: number, y1: number, g = G): void {
  const c = a.bones(t);
  const y0 = c.hips[1] - c.root[1];
  a.key('h', t, t + 0.01, (f) => { const u = clamp(f - t, 0, T); return lerp(y0, y1, u / T) + (g / 2) * u * (T - u); }, 'linear');
}
