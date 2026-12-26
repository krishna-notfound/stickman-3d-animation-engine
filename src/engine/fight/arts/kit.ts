/** Small tools that several arts share: ways to step, and the end of a blow. */
import { clamp, lerp, mul, add, norm, sub, type Vec3 } from '../../math.ts';
import type { Fighter, Half } from '../rig.ts';
import { guard } from '../stances.ts';
import { plant, shuffle, spot } from '../steps.ts';
import { bodySpot, dirTo, headSpot } from '../strikes.ts';

export type Spot = [number, number];
export const HALVES: Half[] = ['front', 'back'];
/** -1 for the front, 1 for the back: the sign of `right` for a left lead. */
export const sideOf = (h: Half) => (h === 'front' ? -1 : 1);
export const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
export const smooth = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
export const at2 = (p: Vec3): Spot => [p[0], p[2]];
export const ahead = (p: Vec3, d: Vec3, k: number): Spot => [p[0] + d[0] * k, p[2] + d[2] * k];
/** A point from another one: along the way, to its right (for this lead), and up. */
export const from = (p: Vec3, dir: Vec3, m: number, f: number, r: number, u: number): Vec3 => add(p, [dir[0] * f - dir[2] * r * m, u, dir[2] * f + dir[0] * r * m]);
export const flatDir = (a: Vec3, b: Vec3): Vec3 => norm([b[0] - a[0], 0, b[2] - a[2]]);
export { add, mul, sub, norm, lerp, clamp, guard };

export interface Gait {
  /** Metres of one step, and how high the feet go. */
  length: number; lift: number;
  /** Both feet leave the ground together. */
  hop?: number;
  /** Heels in the air on the way. */
  heel?: number;
  /** The middle of the body leaves the straight line to both sides, metres. */
  weave?: number;
  /** Called for every step, to move the rest of the body. */
  body?: (a: Fighter, t0: number, t1: number, i: number, back: boolean) => void;
}
/** Steps of one kind, as many as the way needs, ending in the places of the stance. For `Stance.goes`. */
export const gait = (g: Gait) => (a: Fighter, t: number, to: Spot, F: number, o: { yaw: number; from: Spot }): number => {
  const [dx, dz] = [to[0] - o.from[0], to[1] - o.from[1]];
  const D = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(D / g.length));
  const T = F / n;
  a.key('yaw', t, t + F, o.yaw);
  const fwd = (dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw)) >= 0;
  const first: Half = fwd ? 'front' : 'back';
  const second: Half = fwd ? 'back' : 'front';
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [t + i * T, t + (i + 1) * T];
    const w = (i + 1) / n;
    const off = i === n - 1 ? 0 : (g.weave ?? 0) * (i % 2 ? -1 : 1);
    const c: Spot = [o.from[0] + dx * w - (dz / Math.max(D, 1e-6)) * off, o.from[1] + dz * w + (dx / Math.max(D, 1e-6)) * off];
    a.go(t0, t1, c, n > 1 && !g.hop ? 'linear' : 'inOut');
    const last = i === n - 1;
    const step = (h: Half, l0: number, l1: number, lift: number) => { const s = spot(a, h, c, o.yaw); a.step(h, l0, l1, s.at, s.yaw, { heel: last ? s.heel : g.heel ?? s.heel, height: lift }); };
    if (g.hop) for (const h of [first, second]) step(h, t0 + T * (h === first ? 0.12 : 0.2), t0 + T * (h === first ? 0.82 : 0.92), g.hop);
    else { step(first, t0, t0 + T * 0.56, g.lift); step(second, t0 + T * 0.46, t1, g.lift); }
    g.body?.(a, t0, t1, i, !fwd);
  }
  return t + F;
};
/** The front of the trunk, or the head of somebody who is bent over, if it lies on the way: his chest looks at the ground. */
export function trunkSpot(b: Fighter, t: number, dir: Vec3, up: number, off?: number, side = 0): Vec3 {
  const v = sub(b.headAt(t), b.rootAt(t));
  const beside = Math.abs(v[0] * dir[2] - v[2] * dir[0]);
  return b.value('lean', t) > 0.45 && beside < 0.2 ? headSpot(b, t, dir, side * 0.5, 0.3, off) : bodySpot(b, t, dir, up, off, side);
}
/**
 * A place on the other one that this limb can come to: a child hits a giant in the belly, not in the air under his chin. `hop` is how
 * much higher he is at that moment, `side` goes round to the right of the way.
 */
export function reachable(a: Fighter, b: Fighter, h: number, p: Vec3, limb: 'hand' | 'foot', o: { hop?: number; side?: number; off?: number } = {}): Vec3 {
  const k = a.build;
  const y0 = b.rootAt(h)[1];
  const most = y0 + (o.hop ?? 0) + (limb === 'hand' ? k.hip * 0.86 + k.shoulder + k.arm * 1.3 : k.hip + k.leg * 1.72);
  if (p[1] <= most) return p;
  const up = clamp((most - b.bones(h).hips[1]) / b.build.torso, 0.12, 0.85);
  return bodySpot(b, h, dirTo(a, b, h), up, o.off, o.side ?? 0);
}
/**
 * Struck with the elbow, backward: `write(way)` plans the body with its place moved by so many metres along the way, and this finds the
 * place where the elbow of the folded arm lies on the front of the other one. Gives the point back.
 */
export function elbowed(a: Fighter, b: Fighter, H: number, dir: Vec3, arm: 'L' | 'R', write: (way: number) => void): Vec3 {
  const back = a.mark();
  let way = 0;
  for (let i = 0; ; i++) {
    write(way);
    const e = a.look(H)[arm === 'R' ? 'armR' : 'armL'].mid;
    const up = clamp((e[1] - b.bones(H).hips[1]) / b.build.torso, 0.12, 0.88);
    const on = bodySpot(b, H, dir, up, 0.012);
    const miss = (on[0] - e[0]) * dir[0] + (on[2] - e[2]) * dir[2];
    if (Math.abs(miss) < 0.004 || i > 6) return e;
    way += miss;
    back();
  }
}
/** Somebody whose knees give way falls forward: whoever stood before him takes a step back in time. Returns when free, or `end`. */
export function clear(a: Fighter, b: Fighter, c: { hit: number; dir: Vec3; answer: string; missed: boolean }, end: number, far = 0.95): number {
  if (c.missed || !['knees', 'faint'].includes(c.answer)) return end;
  const t = Math.max(c.hit + 12, end - 4);
  return shuffle(a, t, ahead(a.rootAt(t), c.dir, -far), 18, { yaw: a.value('yaw', t) });
}
/** Everything stops for a while on the last picture of the blow, and only then comes back to the guard. */
export function rest(a: Fighter, t: number, F: number, back = 12): number {
  guard(a, t + F, t + F + back);
  plant(a, t + F + 1, back - 2, {});
  return t + F + back;
}
