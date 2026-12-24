/** Turning weapons: directions as quaternions, and lines that must not pass through each other. Pure functions. */
import { add, clamp, dot, len, mul, norm, sub, type Vec3 } from '../../math.ts';
import { cross, type Frame3 } from '../space.ts';

/** Where a weapon is: its grip, the way to its tip, and the way its edge looks. */
export interface Spot { at: Vec3; y: Vec3; x: Vec3 }
export type Quat = [number, number, number, number];
/** The part of `v` that stands square on `n`. */
export const square = (v: Vec3, n: Vec3): Vec3 => sub(v, mul(n, dot(v, n)));
/** An edge that suits a blade: as given, or else forward and down. */
export function edgeFor(y: Vec3, x?: Vec3, q?: Frame3): Vec3 {
  for (const v of [x, q && add(q.f, mul(q.u, -0.35)), [0, -1, 0] as Vec3, [1, 0, 0] as Vec3]) if (v) { const s = square(v, y); if (len(s) > 0.15) return norm(s); }
  return [0, 0, 1];
}
export function quatOf(y: Vec3, x: Vec3): Quat {
  const z = cross(x, y);
  const [a, b, c, d, e, f, g, h, i] = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  const t = a + e + i;
  let q: Quat;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; }
  else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; }
  const l = Math.hypot(...q);
  return q.map((v) => v / l) as Quat;
}
export const spun = (q: Quat, v: Vec3): Vec3 => { const u: Vec3 = [q[0], q[1], q[2]]; const t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
export function slerp(a: Quat, b: Quat, w: number): Quat {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  d = Math.abs(d);
  let [p, q] = [1 - w, w];
  if (d < 0.9995) { const o = Math.acos(clamp(d, -1, 1)); p = Math.sin((1 - w) * o) / Math.sin(o); q = Math.sin(w * o) / Math.sin(o); }
  const r = a.map((v, i) => v * p + b[i] * q * s) as Quat;
  const l = Math.hypot(...r) || 1;
  return r.map((v) => v / l) as Quat;
}
/** The smallest turn that takes direction `from` to `to`, applied to `v`. */
export function carried(v: Vec3, from: Vec3, to: Vec3): Vec3 {
  const c = dot(from, to);
  if (c > 0.999999) return v;
  if (c < -0.9999) return mul(v, -1);
  const x = cross(from, to);
  return add(add(v, cross(x, v)), mul(cross(x, cross(x, v)), 1 / (1 + c)));
}
/** Nearest points of two endless lines a + s*u and b + t*v (u and v of length 1). */
export function lines(a: Vec3, u: Vec3, b: Vec3, v: Vec3): { s: number; t: number } {
  const w = sub(a, b);
  const k = dot(u, v);
  const den = 1 - k * k;
  if (den < 1e-5) return { s: 0, t: dot(w, v) };
  const [d, e] = [dot(u, w), dot(v, w)];
  return { s: (k * e - d) / den, t: (e - k * d) / den };
}
/** The point of a line from `a` along `u`, between `lo` and `hi`, that is nearest to a line piece from `p` to `q`. */
export function nearestOn(a: Vec3, u: Vec3, lo: number, hi: number, p: Vec3, q: Vec3): number {
  let best = lo;
  let least = Infinity;
  const pq = sub(q, p);
  const L = dot(pq, pq);
  const far = (s: number) => { const x = add(a, mul(u, s)); const k = L < 1e-9 ? 0 : clamp(dot(sub(x, p), pq) / L, 0, 1); return len(sub(x, add(p, mul(pq, k)))); };
  for (let i = 0; i <= 8; i++) { const s = lo + ((hi - lo) * i) / 8; const d = far(s); if (d < least) { least = d; best = s; } }
  let step = (hi - lo) / 16;
  for (let i = 0; i < 7; i++, step /= 2) for (const s of [best - step, best + step]) if (s >= lo && s <= hi) { const d = far(s); if (d < least) { least = d; best = s; } }
  return best;
}
