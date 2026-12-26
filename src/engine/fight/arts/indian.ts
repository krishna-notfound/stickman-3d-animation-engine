/** Small tools that the arts of this folder share: time as a share of the wind-up, places beside somebody, holding on, a planned path. */
import { add, clamp, len, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import type { Hit, MoveCall } from '../moves.ts';
import type { Fighter, Half } from '../rig.ts';
import { spot } from '../steps.ts';
import { bodySpot } from '../strikes.ts';

export const HALVES: Half[] = ['front', 'back'];
export const UP: Vec3 = [0, 1, 0];
/** -1 for the front hand of a left lead, 1 for the back one: the side it hangs on. */
export const side = (h: Half) => (h === 'front' ? -1 : 1);
/** The turn from one direction to another by the short way. */
export const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
export const smooth = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
/** The frame at a share of the wind-up: 0 where the move begins, 1 on the contact. Levels stretch the wind-up, and everything goes along. */
export const share = (t: number, c: MoveCall) => (u: number) => t + (c.hit - t) * u;
/** A place on the ground: from `p` forward along `d` and to its right. */
export const ground = (p: Vec3 | [number, number], d: Vec3, ahead: number, right = 0): [number, number] => { const [x, z] = [p[0], p.length === 3 ? p[2] : p[1]]; return [x + d[0] * ahead - d[2] * right, z + d[2] * ahead + d[0] * right]; };
/** Nothing of an earlier blow is left in the body. */
export const quiet = (b: Fighter, t: number, F = 4) => b.set(t, t + F, { hip: 0, twist: 0, sway: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, alive: 0, look: 0, headPitch: 0, headYaw: 0, headRoll: 0, neckR: 0 });
export const slam = (b: Fighter, a: Fighter, f: number, dir: Vec3, power: number): Hit => ({ frame: f, at: add(b.rootAt(f), [0, 0.03, 0]), dir: norm(add(mul(dir, 0.4), [0, -1, 0])), power, kind: 'slam', by: a.name, on: b.name });
/** Stand on both feet of the own stance at a place, lower or wider than usual. Steps begin at `t0`; feet that are there already stay. */
export function footing(a: Fighter, t0: number, t1: number, at: [number, number], yaw: number, o: { wide?: number; first?: Half; height?: number } = {}): void {
  const first = o.first ?? 'front';
  const F = t1 - t0;
  for (const [i, h] of ([first, first === 'front' ? 'back' : 'front'] as Half[]).entries()) {
    const s = spot(a, h, at, yaw, o.wide ?? 1);
    const p = a.footAt(h, t0).p;
    if (Math.hypot(p[0] - s.at[0], p[2] - s.at[1]) < 0.02 && p[1] < 0.05) continue;
    a.step(h, t0 + F * (i ? 0.45 : 0), t0 + F * (i ? 1 : 0.55), s.at, s.yaw, { heel: s.heel, height: o.height ?? 0.05 });
  }
}
/** Try a plan again with another distance until something reaches: `miss` is how many metres it is too far. */
export function reached<T>(a: Fighter, gap: number, plan: (gap: number) => T, miss: (gap: number) => number, o: { least?: number; most?: number; turns?: number } = {}): T {
  const back = a.mark();
  for (let i = 0; ; i++) {
    const out = plan(gap);
    const m = miss(gap);
    if (Math.abs(m) < 0.01 || i >= (o.turns ?? 9)) return out;
    const next = clamp(gap - m * 0.95, o.least ?? 0.4, o.most ?? 2);
    if (Math.abs(next - gap) < 1e-4) return out;
    gap = next;
    back();
  }
}
/** How far something is beyond the straight arm, and beyond the straight leg. */
export const armShort = (a: Fighter, t: number, h: Half, p: Vec3, k = 2.06) => len(sub(p, a.shoulder(t, h))) - a.build.arm * k;
export function legShort(a: Fighter, t: number, h: Half, k = 2.04): number {
  const f = a.footAt(h, t);
  const c = a.bones(t);
  const joint = add(c.hips, mul(c.pelvis.r, (a.side(h, t) === 'R' ? 1 : -1) * a.build.waist * 0.45));
  return len(sub(sub(f.p, mul(f.d, a.build.foot)), joint)) - a.build.leg * k;
}
/**
 * The highest place on the other one that this arm or leg can still reach: where it wants to go, or the chest, or the belly. A child
 * who strikes at a giant strikes him in the belly. `from` is the height of the shoulder or the hip on the contact, `long` the limb.
 */
export function reachable(a: Fighter, b: Fighter, h: number, dir: Vec3, from: number, long: number, wish: Vec3): Vec3 {
  const p = b.rootAt(h);
  const high = (q: Vec3) => q[1] - a.actor.groundAt(p[0], p[2]) - from;
  if (high(wish) <= long * 0.82) return wish;
  for (const up of [0.85, 0.62, 0.4]) { const q = bodySpot(b, h, dir, up, 0.024); if (high(q) <= long * 0.82) return q; }
  return bodySpot(b, h, dir, 0.18, 0.024);
}
/** The height of the shoulder when the hips are lower by `low`, and of the hip joint. */
export const shoulderHigh = (a: Fighter, low: number) => a.build.hip - low + a.build.shoulder * 0.94;
export { lerp, clamp };
