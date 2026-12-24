/** Leaving the saddle: thrown back or to the side, pulled off, jumping off at full speed, and from one animal to another. */
import type { Actor, Side } from '../../actor.ts';
import { add, clamp, dot, forwardOf, len, mul, norm, rightOf, sub, type Vec3 } from '../../math.ts';
import type { Tool } from '../blades/tool.ts';
import { getUp, launch } from '../falls.ts';
import type { Hit } from '../moves.ts';
import { Fighter } from '../rig.ts';
import { flat } from '../space.ts';
import type { Rider } from './rider.ts';

/**
 * A fighter on foot who begins in exactly the pose that somebody has on frame `t`, wherever that is. `launch`, `getUp` and all
 * other movements of fights go on from there.
 */
export function takeOver(actor: Actor, t: number, o: { name?: string; seed?: number; lead?: Side; like?: Fighter } = {}): Fighter {
  const p = actor.pose(t);
  const c = actor.middle(t);
  const f = new Fighter(actor, t + 1, { name: o.name ?? o.like?.name, seed: o.seed ?? 1, lead: o.lead ?? o.like?.lead });
  const [f0, r0] = [forwardOf(c.yaw), rightOf(c.yaw)];
  const sway = Math.asin(clamp(dot(c.axis, r0), -1, 1));
  const lean = Math.atan2(dot(c.axis, f0), c.axis[1]);
  const [a, b] = [t - 2, t - 1];
  f.set(a, b, { h: c.hips[1] - actor.groundAt(c.hips[0], c.hips[2]), lean, alive: 0, look: 0 }, 'linear');
  // These are written for a left lead; here they are true directions.
  f.set(a, b, { sway: sway * f.m, twist: Math.atan2(Math.sin(c.torsoYaw - c.yaw), Math.cos(c.torsoYaw - c.yaw)) * f.m, shiftF: 0.17 * clamp(lean, -0.5, 1.2) * (1 - 0.3 * Math.abs(lean)), shiftR: 0.12 * sway * f.m }, 'linear');
  f.go(a, b, [c.hips[0], c.hips[2]], 'linear').key('yaw', a, b, c.yaw, 'linear');
  for (const s of ['L', 'R'] as const) {
    const [arm, leg, foot] = s === 'L' ? [p.armL, p.legL, p.footL] : [p.armR, p.legR, p.footR];
    const k = s === 'R' ? 1 : -1;
    const bend = (m: Vec3, q: Vec3, e: Vec3) => { const d = sub(m, mul(add(q, e), 0.5)); return len(d) < 1e-3 ? null : norm(d); };
    const e = bend(arm.mid, arm.a, arm.end);
    f.hand(s, a, b, arm.end, { ease: 'linear', elbow: e ? [dot(e, r0) * k, e[1], dot(e, f0)] : undefined });
    const n = bend(leg.mid, leg.a, leg.end);
    f.foot(s, a, b, { p: foot.toe, d: norm(sub(foot.toe, foot.ankle)), g: 0 }, { ease: 'linear', knee: n ? [dot(n, r0) * k, n[1], dot(n, f0)] : undefined });
  }
  f.free = t;
  return f;
}
/** A weapon falls out of the hand and lies on the ground. */
export function drop(r: Fighter, tool: Tool, t: number, dir: Vec3, far = 1.1, frames = 22): void {
  const s = tool.at(t);
  const d = flat(dir);
  const x = s.at[0] + d[0] * far;
  const z = s.at[2] + d[2] * far;
  const y = r.actor.groundAt(x, z) + (tool.weapon.as === 'shield' ? 0.02 : 0.03);
  const across = norm([d[2], 0, -d[0]]);
  tool.fly(t, t + frames, tool.weapon.as === 'shield' ? { at: [x, y, z], y: across, x: norm([d[0], 0, d[2]]) } : { at: [x, y, z], y: norm(add(d, mul(across, 0.5))), x: across }, { turns: tool.weapon.as === 'shield' ? 1 : 1.5 });
}
export interface Unhorsed { fighter: Fighter; land: number; still: number; hits: Hit[] }
export interface UnhorseOptions {
  /** Metres over the ground, frames in the air. */
  dist?: number; air?: number;
  power?: number; by?: string;
  /** Extra turns backwards in the air. */
  turns?: number;
  /** Get up again after lying a while. */
  rise?: boolean;
  /** They keep the weapon in the hand. */
  keep?: boolean;
  /** Until when the fight looks after them, when they do not rise. */
  until?: number;
}
/** Out of the saddle at frame `t`, thrown along `dir`. The animal runs on alone. */
export function unhorse(r: Rider, t: number, dir: Vec3, o: UnhorseOptions = {}): Unhorsed {
  const v = flat(dir);
  const speed = r.horse.speedAt(t);
  if (!o.keep) for (const [i, w] of [r.weapon, r.guardTool].entries()) if (w?.inHand(t)) drop(r, w, t, i ? v : add(v, mul(r.dir(t, [1, 0, 0]), 0.9)), i ? 0.9 : 1.3, 20 + i * 4);
  r.release(t);
  const f = takeOver(r.actor, t, { like: r });
  r.actor.face('shock', t, 1.6);
  const air = o.air ?? 21;
  const L = launch(f, t, v, { dist: o.dist ?? 1.1, air, turns: o.turns, power: o.power ?? 0.75, by: o.by, shape: 'arch', slide: 0.45, twist: 0 });
  // Feet leave the stirrups upwards, on both sides of the animal, until it has run away under them.
  if (speed > 0.05) for (const s of ['L', 'R'] as const) { const k = s === 'R' ? 1 : -1; const n = Math.min(6, 1.3 / speed); f.foot(s, t, t + 2, (q) => { const c = f.bones(q); const d = norm(add(mul(c.body.r, 0.62 * k), add(mul(c.body.u, -0.35), mul(c.body.f, 0.72)))); return { p: add(c.hips, mul(d, f.build.leg * 1.8)), d: norm(add(d, [0, 0.5, 0])), g: 0 }; }, { ease: 'out', knee: [0.6, 0.3, 1] }).foot(s, t + n, t + n + 6, f.legAt(s, 0.16, -0.55, 0.42, [0.2, 0.3, 1]), { ease: 'inOut', knee: [0.3, 0, 1] }); }
  f.face('dizzy', L.land + 4, 0);
  let end = L.still;
  if (o.rise !== false) { end = getUp(f, L.still + 16, 'slow'); f.hold(end + 4, { in: 0 }); }
  else f.hold(o.until ?? 1e6, { in: 0 });
  return { fighter: f, land: L.land, still: L.still, hits: L.hits };
}
