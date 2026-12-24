/** People on foot before riders: they brace, are struck on the shield, dive out of the way, or are blown over. Nobody is ever trampled. */
import type { Actor } from '../../actor.ts';
import type { Creature } from '../../animals/creature.ts';
import { add, dist, mul, norm, type Vec3 } from '../../math.ts';
import { arm, armsOf, shieldOf, type Arming } from '../blades/arm.ts';
import { getUp, launch } from '../falls.ts';
import type { Hit } from '../moves.ts';
import { Fighter } from '../rig.ts';
import { cross, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { shuffle, travel } from '../steps.ts';
import { bodySpot } from '../strikes.ts';
import { drop, safeFall } from './leave.ts';
import type { Book } from './result.ts';
import type { Rider } from './rider.ts';

const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
/** Somebody on foot takes part from frame `t`. */
export function onFoot(book: Book, who: Actor, t: number, o: { name: string; seed?: number; weapon?: Arming | null; foe?: Fighter }): Fighter {
  const f = new Fighter(who, t, { name: o.name, seed: o.seed ?? 1, stance: 'street' });
  if (o.weapon) { arm(f, o.weapon, { drawn: true }); for (const w of armsOf(f)!.all) book.tool(w); }
  f.foe = o.foe ?? null;
  guard(f, t + 2, t + 14);
  f.free = t + 14;
  f.face('angry', t, 0.4);
  book.foes.push(f);
  return f;
}
/** Go to a place and look along `yaw`, ready. Returns the frame of standing there. */
export function takePlace(f: Fighter, t: number, to: [number, number], yaw: number): number {
  const p = f.rootAt(t);
  const y = near(f.value('yaw', t), yaw);
  const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
  const end = D > 0.6 ? travel(f, t, to, { style: D > 1.6 ? 'run' : 'walk', yaw: y }) : (shuffle(f, t, to, 11, { yaw: y }), t + 11);
  guard(f, end - 6, end + 4);
  return (f.free = end + 4);
}
/** The frame before `pass` at which somebody is as far as arm and spear reach. */
export function thrustAt(by: Rider, f: Fighter, pass: number, dir: Vec3): number {
  // The shoulder comes forward with the thrust.
  const want = by.weapon!.long + 0.45;
  let [best, least] = [pass - 4, Infinity];
  for (let t = pass - 12; t <= pass; t++) { const d = Math.abs(dist(by.shoulder(t, 'back'), add(f.shoulder(t, 'front'), mul(dir, -0.42))) - want); if (d < least) [best, least] = [t, d]; }
  return best;
}
/** The middle of the front of a shield in somebody's hand, and the way it looks. */
export function faceOf(f: Fighter, t: number): { at: Vec3; n: Vec3 } | null {
  const v = shieldOf(f, t)?.at(t);
  if (!v) return null;
  const n = cross(v.x, v.y);
  return { at: add(v.at, mul(n, 0.125)), n };
}
/** The shield goes up toward a rider who comes along `dir` and passes on the side opposite to `out`. Returns the place where a blow meets it. */
export function braces(f: Fighter, by: Rider, hit: number, dir: Vec3, out: Vec3): Vec3 {
  f.key('alive', hit - 10, hit - 6, 0).set(hit - 9, hit - 2, { h: f.build.hip - 0.1, lean: 0.12 });
  const sh = shieldOf(f, hit);
  if (!sh) return bodySpot(f, hit, dir, 0.6, 0.02);
  f.hand('front', hit - 12, hit - 4, (t) => { const c = f.bones(t).body; return add(f.shoulder(t, 'front'), add(mul(c.f, 0.3), add(mul(out, -0.2), [0, 0.2, 0]))); });
  const n = norm(add(mul(dir, -0.75), add(mul(out, -0.55), [0, 0.42, 0])));
  const edge = norm([n[2], 0, -n[0]]);
  const up = cross(n, edge);
  const k = up[1] < 0 ? -1 : 1;
  sh.turn(hit - 12, hit - 4, () => ({ y: mul(up, k), x: mul(edge, k) }));
  void by;
  return faceOf(f, hit)!.at;
}
/** Thrown or diving to a place beside the way of the animals. Whatever they hold falls. */
export function thrown(book: Book, f: Fighter, t: number, dir: Vec3, dist: number, o: { animals: Creature[]; until: number; by?: string; air?: number; dive?: boolean; power?: number }): { land: number; still: number; hits: Hit[] } {
  const air = o.air ?? 14;
  const s = safeFall(f.rootAt(t), norm([dir[0], 0, dir[2]]), dist, o.animals, t + air - 4, o.until);
  f.cut(t);
  for (const [i, w] of (armsOf(f)?.all ?? []).entries()) if (w.inHand(t)) book.later.push(() => drop(f, w, t + (o.dive ? 1 : 0), add(s.dir, mul([s.dir[2], 0, -s.dir[0]], i ? -0.6 : 0.6)), o.animals, 0.9, 18, [...book.riders, ...book.foes]));
  if (o.dive) {
    // A look, bent knees, and off, hands first.
    f.set(t - 5, t, { h: f.build.hip - 0.16, lean: 0.35 }, 'inOut').key('yaw', t - 6, t, near(f.value('yaw', t - 6), yawOf(s.dir)));
    f.face('shock', t - 8, 1.2);
  } else f.face('ouch', t, 1.4);
  const r = launch(f, t, s.dir, { dist: s.dist, air, shape: o.dive ? 'arch' : 'fold', power: o.power ?? 0.55, by: o.by, slide: 0.32 });
  if (o.dive) for (const h of ['L', 'R'] as const) f.hand(h, t, t + 6, { right: h === 'R' ? 0.16 * f.m : -0.16 * f.m, up: 0.98, forward: 0.1 }, { ease: 'out' });
  f.face(o.dive ? 'worried' : 'dizzy', r.land + 4, 0);
  f.free = r.still;
  book.hits.push(...r.hits);
  return r;
}
/** Everybody who lies gets up when the animals are gone, and the actors go on by themselves. */
export function endOnFoot(f: Fighter, t: number, rise: boolean): number {
  if (f.down && rise) f.free = getUp(f, Math.max(f.free + 8, t), 'slow');
  f.hold(f.down ? 1e6 : Math.max(t, f.free) + 4);
  return f.down ? f.free : f.free + 4;
}
