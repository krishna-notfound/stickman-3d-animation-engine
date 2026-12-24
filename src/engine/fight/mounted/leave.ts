/** Leaving the saddle: thrown back or to the side, pulled off, jumping off at full speed, and from one animal to another. */
import type { Actor, Side } from '../../actor.ts';
import type { Creature } from '../../animals/creature.ts';
import { add, clamp, dot, forwardOf, len, mul, norm, rightOf, sub, type Vec3 } from '../../math.ts';
import type { Tool } from '../blades/tool.ts';
import { getUp, launch } from '../falls.ts';
import type { Hit } from '../moves.ts';
import { Fighter } from '../rig.ts';
import { flat, yawOf } from '../space.ts';
import { depthInAnimal } from './check.ts';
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
/** How deep a point is in somebody, roughly: head and trunk as thick lines. */
function inside(p: Fighter, t: number, v: Vec3): number {
  const c = p.bones(t);
  if (Math.abs(c.hips[0] - v[0]) + Math.abs(c.hips[2] - v[2]) > 2) return 0;
  const line = sub(c.top, c.hips);
  const u = clamp(dot(sub(v, c.hips), line) / Math.max(1e-6, dot(line, line)), 0, 1);
  return Math.max(0, 0.2 - len(sub(v, add(c.hips, mul(line, u)))), p.build.head + 0.03 - len(sub(v, c.headBase)));
}
/** A weapon falls out of the hand, over and beside the animals, and lies on the ground. */
export function drop(r: Fighter, tool: Tool, t: number, dir: Vec3, animals: Creature[] = [], far = 1.2, frames = 22, people: Fighter[] = []): void {
  const s = tool.at(t);
  const shield = tool.weapon.as === 'shield';
  const one = (d: Vec3, long: number, lift: number) => {
    const x = s.at[0] + d[0] * long;
    const z = s.at[2] + d[2] * long;
    const y = r.actor.groundAt(x, z) + (shield ? 0.02 : 0.03);
    const across: Vec3 = [d[2], 0, -d[0]];
    tool.fly(t, t + frames, shield ? { at: [x, y, z], y: across, x: d } : { at: [x, y, z], y: norm(add(d, mul(across, 0.5))), x: across }, { turns: shield ? 1 : 1.5, lift });
  };
  // The first way on which it touches no animal.
  let best = { deep: Infinity, go: () => one(flat(dir), far, 1) };
  for (const lift of [1, 1.5, 2.1]) for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) {
    if (best.deep <= 0) break;
    const y = yawOf(flat(dir)) + a;
    const go = () => one([Math.sin(y), 0, Math.cos(y)], far * (1 + (lift - 1) * 0.5), lift);
    go();
    let deep = 0;
    for (let f = t + 1; f <= t + frames + 1; f += 1) { const q = tool.at(f); for (const k of [-0.9, 0, 0.35, 0.7, 1]) { const v = add(q.at, mul(q.y, k < 0 ? k * tool.weapon.end : k * tool.weapon.long)); for (const h of animals) deep = Math.max(deep, depthInAnimal(h.pose(f), v)); for (const p of people) if (p !== r || f > t + 5) deep = Math.max(deep, inside(p, f, v)); } }
    if (deep < best.deep) best = { deep, go };
  }
  best.go();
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
  /** Animals that run here: the place to lie is chosen so that no hoof comes down there. */
  clear?: Creature[];
  /** Collects the work that has to wait until everybody is planned. */
  book?: { later: (() => void)[]; riders: Fighter[]; foes: Fighter[] };
  /** Until when the fight looks after them, when they do not rise. */
  until?: number;
}
/** Metres between the hooves of some animals and somebody who will lie along `dir` with the hips at `at`. */
export function roomFor(at: Vec3, dir: Vec3, animals: Creature[], from: number, to: number): number {
  let least = Infinity;
  for (const h of animals) for (const s of h.steps(from, to)) {
    const u = clamp((s.at[0] - at[0]) * dir[0] + (s.at[2] - at[2]) * dir[2], -0.75, 1.0);
    least = Math.min(least, Math.hypot(s.at[0] - at[0] - dir[0] * u, s.at[2] - at[2] - dir[2] * u));
  }
  return least;
}
/** The direction near `dir` in which somebody can fall and lie in safety, and how far. */
export function safeFall(from: Vec3, dir: Vec3, far: number, animals: Creature[], t0: number, t1: number, need = 0.5): { dir: Vec3; dist: number } {
  let best = { dir, dist: far, room: -Infinity };
  for (const more of [0, 0.3, 0.6, 1]) for (const a of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3]) {
    const y = yawOf(dir) + a;
    const d: Vec3 = [Math.sin(y), 0, Math.cos(y)];
    const room = roomFor(add(from, mul(d, far + more + 0.42)), d, animals, t0, t1);
    if (room >= need) return { dir: d, dist: far + more };
    if (room > best.room) best = { dir: d, dist: far + more, room };
  }
  return best;
}
/** Out of the saddle at frame `t`, thrown along `dir`. The animal runs on alone. */
export function unhorse(r: Rider, t: number, dir: Vec3, o: UnhorseOptions = {}): Unhorsed {
  const air = o.air ?? 21;
  let v = flat(dir);
  let far = o.dist ?? 1.1;
  if (o.clear) { const s = safeFall(r.rootAt(t), v, far, o.clear, t + air - 6, t + air + 190); v = s.dir; far = s.dist; }
  const speed = r.horse.speedAt(t);
  if (!o.keep) for (const [i, w] of [r.weapon, r.guardTool].entries()) if (w?.inHand(t)) {
    const side = i ? v : add(v, mul(r.dir(t, [1, 0, 0]), 0.9));
    const go = () => drop(r, w, t, side, o.clear ?? [r.horse], i ? 0.9 : 1.3, 20 + i * 4, o.book ? [...o.book.riders.filter((q) => q !== r), ...o.book.foes] : []);
    if (o.book) o.book.later.push(go);
    else go();
  }
  r.release(t);
  const f = takeOver(r.actor, t, { like: r });
  r.actor.face('shock', t, 1.6);
  const L = launch(f, t, v, { dist: far, air, turns: o.turns, power: o.power ?? 0.75, by: o.by, shape: 'arch', slide: 0.45, twist: 0 });
  // Feet leave the stirrups outwards, on both sides of the animal, and then go up, until it has run away under them.
  const [ahead, out] = [forwardOf(r.horse.yawAt(t)), rightOf(r.horse.yawAt(t))];
  const backwards = speed > 0.16 && Math.abs(dot(v, ahead)) > 0.6;
  const leg = f.build.leg;
  const to = (d: Vec3, far = 1.75) => (q: number) => { const c = f.bones(q); return { p: add(c.hips, mul(norm(d), leg * far)), d: norm(add(norm(d), [0, 0.4, 0])), g: 0 }; };
  for (const s of ['L', 'R'] as const) {
    const k = s === 'R' ? 1 : -1;
    const wide = add(mul(out, 0.72 * k), add(mul(ahead, backwards ? 0.6 : 0.35), [0, backwards ? -0.2 : 0.12, 0]));
    const knee: Vec3 = [0.6, 0.4, 0.8];
    if (backwards) f.foot(s, t, t + 2, to(wide), { ease: 'out', knee }).foot(s, t + 6, t + 12, f.legAt(s, 0.16, -0.55, 0.42, [0.2, 0.3, 1]), { knee: [0.3, 0, 1] });
    // To the side: the far leg goes over the back of the animal.
    else f.foot(s, t, t + 3, to(wide), { ease: 'out', knee }).foot(s, t + 3, t + 7, to(add([0, 0.9, 0], add(mul(v, -0.45), mul(ahead, 0.14 * k * Math.sign(dot(out, v) || 1)))), 1.7), { knee: [0.3, 0.6, 0.6] }).foot(s, L.land - 5, L.land + 1, f.legAt(s, 0.16, -0.62, 0.25, [0.2, 0.3, 1]), { knee: [0.3, 0, 1] });
  }
  f.face('dizzy', L.land + 4, 0);
  let end = L.still;
  if (o.rise !== false) { end = getUp(f, L.still + 16, 'slow'); f.hold(end + 4, { in: 0 }); }
  else f.hold(o.until ?? 1e6, { in: 0 });
  f.free = end + 4;
  return { fighter: f, land: L.land, still: L.still, hits: L.hits };
}
