/** Directions, frames and distances in space for fights. Everything here is a pure function. */
import { add, clamp, dot, forwardOf, len, lerp3, mul, norm, rightOf, sub, type Vec3 } from '../math.ts';

/** Right, up and forward of something that may be tipped over in any way. */
export interface Frame3 { r: Vec3; u: Vec3; f: Vec3 }

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const flatFrame = (yaw: number): Frame3 => ({ r: rightOf(yaw), u: [0, 1, 0], f: forwardOf(yaw) });
const mix2 = (a: Vec3, b: Vec3, c: number, s: number): Vec3 => add(mul(a, c), mul(b, s));
/** The top goes forward. */
export const flipped = (q: Frame3, a: number): Frame3 => { const [c, s] = [Math.cos(a), Math.sin(a)]; return { r: q.r, u: mix2(q.u, q.f, c, s), f: mix2(q.f, q.u, c, -s) }; };
/** The top goes to the right. */
export const tilted = (q: Frame3, a: number): Frame3 => { const [c, s] = [Math.cos(a), Math.sin(a)]; return { r: mix2(q.r, q.u, c, -s), u: mix2(q.u, q.r, c, s), f: q.f }; };
/** Turned to the left round its own length, like a larger yaw. */
export const spun = (q: Frame3, a: number): Frame3 => { const [c, s] = [Math.cos(a), Math.sin(a)]; return { r: mix2(q.r, q.f, c, s), u: q.u, f: mix2(q.f, q.r, c, -s) }; };
/** A point given as right, up and forward. */
export const inFrame = (at: Vec3, q: Frame3, r: number, u: number, f: number): Vec3 => [
  at[0] + q.r[0] * r + q.u[0] * u + q.f[0] * f,
  at[1] + q.r[1] * r + q.u[1] * u + q.f[1] * f,
  at[2] + q.r[2] * r + q.u[2] * u + q.f[2] * f,
];
/** The turn that `torsoFrame` needs so that a tipped chest points along `f`. */
export function chestYaw(u: Vec3, f: Vec3): number {
  const k = f[1] / Math.max(1e-4, 1 + u[1]);
  return Math.atan2(f[0] - k * u[0], f[2] - k * u[2]);
}
export const flat = (v: Vec3): Vec3 => norm([v[0], 0, v[2]]);
export const yawOf = (v: Vec3): number => Math.atan2(v[0], v[2]);
export const flatDist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** From one direction to another, all of the same length. */
export const swing = (a: Vec3, b: Vec3, w: number): Vec3 => {
  const c = clamp(dot(a, b), -1, 1);
  if (c > 0.9995) return norm(lerp3(a, b, w));
  let axis = cross(a, b);
  if (len(axis) < 1e-3) axis = Math.abs(a[1]) < 0.9 ? cross(a, [0, 1, 0]) : [1, 0, 0];
  return turnAbout(a, norm(axis), Math.acos(c) * w);
};
export function turnAbout(v: Vec3, axis: Vec3, a: number): Vec3 {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const x = cross(axis, v);
  const k = dot(axis, v) * (1 - c);
  return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k];
}

/** Shortest distance between two lines from a to b and from c to d, and where on each of them (0 to 1). */
export function between(a: Vec3, b: Vec3, c: Vec3, d: Vec3): { d: number; s: number; t: number } {
  const u = sub(b, a);
  const v = sub(d, c);
  const w = sub(a, c);
  const [A, B, C, D, E] = [dot(u, u), dot(u, v), dot(v, v), dot(u, w), dot(v, w)];
  const den = A * C - B * B;
  let s = den < 1e-9 ? 0 : clamp((B * E - C * D) / den, 0, 1);
  const t = C < 1e-9 ? 0 : clamp((B * s + E) / C, 0, 1);
  s = A < 1e-9 ? 0 : clamp((B * t - D) / A, 0, 1);
  const p = add(a, mul(u, s));
  const q = add(c, mul(v, t));
  return { d: len(sub(p, q)), s, t };
}
