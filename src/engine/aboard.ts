/**
 * Somebody whom a moving thing carries: a jeep, a boat, a plane, a parachute. They live in the metres of that thing, and everything
 * of the finished pose goes through its matrix. This is the one place that knows what has to go along. Runs in Node, without Three.js.
 */
import type { Actor, FootPose, Pose } from './actor.ts';
import { add, dot, mul, sub, type Vec3 } from './math.ts';

/** Sixteen numbers, column after column, as `THREE.Matrix4.elements` has them. */
export type Mat = ArrayLike<number>;
export interface Ride { where: (f: number) => Mat; on: (f: number) => boolean }

export const through = (m: Mat, [x, y, z]: Vec3): Vec3 => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
/** A point of the world in the metres of the thing. */
export function backInto(m: Mat, p: Vec3): Vec3 {
  const [x, y, z] = [p[0] - m[12], p[1] - m[13], p[2] - m[14]];
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
  const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g]; const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return p;
  return [(A * x + (c * h - b * i) * y + (b * f - c * e) * z) / det, (B * x + (a * i - c * g) * y + (c * d - a * f) * z) / det, (C * x + (b * g - a * h) * y + (a * e - b * d) * z) / det];
}

/**
 * Tells an actor that a thing carries them on the frames of `on`. Their place and their head are then given in the world, and they
 * look at places of the world from inside. Returns what moves a finished pose; head and body are turned by the caller,
 * because a boat, a plane and a parachute do that in different ways. `floor: false`: nothing is under the feet, they hang.
 */
export function ridesIn(a: Actor, where: (f: number) => Mat, on: (f: number) => boolean, o: { floor?: boolean } = {}): (p: Pose, f: number) => void {
  const [root, head] = [a.rootAt.bind(a), a.headPoint.bind(a)];
  a.rootAt = (t) => (on(t) ? through(where(t), root(t)) : root(t));
  a.headPoint = (t) => (on(t) ? through(where(t), head(t)) : head(t));
  a.rides.push({ where, on });
  a.changed();
  return (p, f) => carryPose(p, where(f), o.floor ?? true);
}

/** Moves every point of a finished pose, also the floor under the feet: the hem of a skirt and the shadows of the feet stay on it. */
export function carryPose(p: Pose, m: Mat, floor = true): void {
  const g = (v: Vec3) => through(m, v);
  const l = Math.hypot(m[4], m[5], m[6]) || 1; const up: Vec3 = [m[4] / l, m[5] / l, m[6] / l];
  for (const q of [p.footL, p.footR]) {
    const under = floor ? g([q.ankle[0], q.floor ?? p.root[1], q.ankle[2]]) : null;
    q.ankle = g(q.ankle); q.toe = g(q.toe);
    // Nothing below: far down, so that no hem lies on it and no shadow is drawn.
    q.floor = under ? under[1] : q.ankle[1] - 100;
    if (under && up[1] < 0.9999) q.plane = { at: under, up }; else delete q.plane;
  }
  p.root = g(p.root); p.hips = g(p.hips); p.torsoTop = g(p.torsoTop); p.headCenter = g(p.headCenter);
  for (const limb of [p.armL, p.armR, p.legL, p.legR]) { limb.a = g(limb.a); limb.mid = g(limb.mid); limb.end = g(limb.end); }
}

/**
 * The finished pose in the metres of what carries them, or the pose itself when nothing does. Whatever is worked out for two who ride, a fight
 * above all, has to ask for this one: in the world the cart or the boat they ride in is somewhere else on every frame.
 */
export function poseAboard(a: Actor, t: number): Pose {
  const p = a.pose(t); if (!a.rides?.length) return p; const on = a.rides.filter((r) => r.on(t)); if (!on.length) return p;
  const q: Pose = { ...p, footL: { ...p.footL }, footR: { ...p.footR }, armL: { ...p.armL }, armR: { ...p.armR }, legL: { ...p.legL }, legR: { ...p.legR } };
  for (const { where } of on.reverse()) {
    const m = where(t); const o = backInto(m, [0, 0, 0]); const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).map((e) => sub(backInto(m, e), o));
    carryPose(q, [...x, 0, ...y, 0, ...z, 0, ...o, 1]); const turn = Math.atan2(-m[2], m[0]); q.yaw -= turn; q.torsoYaw -= turn; q.headYaw -= turn;
  }
  return q;
}
/** Two can only touch each other when the same thing carries both, or nothing does. */
export function together(who: Actor[], t: number, what: string): void {
  const at = who.map((a) => ([[0, 0, 0], [1, 0, 0], [0, 0, 1]] as Vec3[]).flatMap((p) => a.world(p, t)));
  if (at.some((m) => m.some((v, i) => Math.abs(v - at[0][i]) > 0.02))) throw new Error(`${what} on frame ${Math.round(t)}: they do not ride in the same thing, so they can never touch. Let all of them ride in the same thing (ridesIn) before ${what}, or none of them.`);
}

/** How high a point is above the floor under a foot, square to that floor: in a boat that leans the floor leans too. */
export const aboveFloor = (foot: FootPose, root: Vec3, p: Vec3): number => (foot.plane ? dot(sub(p, foot.plane.at), foot.plane.up) : p[1] - (foot.floor ?? root[1]));
/** The soft shadow under a foot: its middle, which way its floor looks, and how strong it still is when the foot is lifted. */
export function footShadow(foot: FootPose, root: Vec3): { at: Vec3; up: Vec3; fade: number } {
  const up: Vec3 = foot.plane?.up ?? [0, 1, 0];
  const mid = mul(add(foot.ankle, foot.toe), 0.5);
  return { at: add(mid, mul(up, 0.006 - aboveFloor(foot, root, mid))), up, fade: Math.max(0, 1 - Math.max(0, aboveFloor(foot, root, foot.ankle) - 0.022) * 5) };
}
