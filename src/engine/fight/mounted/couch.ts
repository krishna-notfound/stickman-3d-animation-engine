/** A lance under the arm: it is lowered during the run, finds its mark, meets it with the tip on one frame, and breaks or lifts. */
import type { Actor } from '../../actor.ts';
import type { Creature } from '../../animals/creature.ts';
import { add, dist, len, lerp3, mul, norm, ramp, sub, type Vec3 } from '../../math.ts';
import { Tool } from '../blades/tool.ts';
import { inFrame } from '../space.ts';
import { beside } from './blows.ts';
import type { Book } from './result.ts';
import { Rider, type RiderOptions } from './rider.ts';
import { BREAK } from './weapons.ts';

/** Who takes part: a rider made before, or a person and an animal. */
export type Mount = Rider | ({ who: Actor; on: Creature } & RiderOptions);
export function mounted(m: Mount, name: string, weapon: RiderOptions['weapon'], seed = 1): Rider {
  if (m instanceof Rider) return m;
  const { who, on, ...o } = m;
  // An option that is there but empty counts as not given; `null` means empty hands.
  return new Rider(who, on, { ...o, name: o.name ?? name, weapon: o.weapon === undefined ? weapon : o.weapon, seed: o.seed ?? seed });
}
/** The lance waits under the arm. */
const UNDER = { right: 0.27, up: 0.27, forward: 0.12 };
/** Lower the lance and meet `mark` with its tip on the frame `hit`. Returns how far it misses, in metres. */
export function couch(r: Rider, hit: number, mark: (t: number) => Vec3, o: { lowers?: number; lifts?: number } = {}): { miss: number; at: Vec3 } {
  const w = r.weapon!;
  const long = w.weapon.long;
  const t0 = hit - (o.lowers ?? 30);
  const ready = hit - 12;
  const base = (t: number): Vec3 => { const c = r.bones(t); return inFrame(c.hips, c.trunk, UNDER.right * r.m, UNDER.up, UNDER.forward); };
  r.key('alive', t0, ready, 0.25).key('alive', hit - 6, hit - 2, 0).key('lean', ready, hit, 0.16, 'in').key('twist', ready, hit, 0.3, 'in');
  const end = mark(hit);
  let push: Vec3 = [0, 0, 0];
  const y1 = (t: number) => norm(sub(mark(Math.min(t, hit)), base(Math.min(t, hit))));
  const hand = (t: number): Vec3 => { const q = r.bones(t).body; const k = ramp(t, hit - 7, hit, 'in') * (1 - ramp(t, hit, hit + 6)); return add(base(t), mul(inFrame([0, 0, 0], q, push[0] * r.m, push[1], push[2]), k)); };
  const back = r.mark();
  let miss = 0;
  let ask = end;
  for (let i = 0; i < 4; i++) {
    back();
    const y = norm(sub(ask, base(hit)));
    push = beside(r, hit, sub(sub(ask, mul(y, long)), base(hit)));
    const aim = (t: number): Vec3 => (t < hit ? y1(t) : y);
    r.hand('back', t0, ready, hand, { elbow: [0.9, -0.1, -0.7] });
    r.aimAt(w, t0, ready, (t) => (t >= hit - 3 ? norm(lerp3(aim(t), y, ramp(t, hit - 3, hit))) : aim(t)));
    const e = sub(end, w.tip(hit));
    miss = len(e);
    if (miss < 0.004) break;
    ask = add(ask, e);
  }
  // Up and out of the way at once, before the two have passed each other.
  const y = beside(r, hit, norm(sub(end, base(hit))));
  r.aimAt(w, hit + 0.5, hit + 5, norm([y[0] * 0.4, o.lifts ?? 0.75, 0.8]), undefined, 'out');
  r.busy = hit + 8;
  r.set(hit + 3, hit + 16, { lean: 0, twist: 0 });
  r.carry(hit + 9, hit + 26);
  return { miss: Math.min(miss, dist(end, w.tip(hit))), at: end };
}
/** The lance breaks at frame `t`: the rider keeps the grip, the front turns through the air. */
export function shatter(book: Book, r: Rider, t: number, away: Vec3): void {
  const w = r.weapon!;
  const q = w.at(t);
  book.tool(w, -Infinity, t + 1);
  const stump = new Tool(r, 'broken lance', { hand: w.hand, drawn: true, colors: w.colors });
  stump.turn(-2, -1, (f) => w.at(f));
  book.tool(stump, t + 1, Infinity);
  const piece = new Tool(r, 'lance piece', { hand: w.hand, drawn: true, colors: w.colors });
  const from = { at: add(q.at, mul(q.y, BREAK)), y: q.y, x: q.x };
  const F = 26;
  const d = norm([away[0], 0, away[2]]);
  const land: Vec3 = [from.at[0] + d[0] * 1.3, r.actor.groundAt(from.at[0] + d[0] * 1.3, from.at[2] + d[2] * 1.3) + 0.03, from.at[2] + d[2] * 1.3];
  const c = piece.long / 2;
  const mid = add(from.at, mul(from.y, c));
  // It turns about its middle, over the heads, and comes to lie flat.
  const flatY = norm([d[2], 0, -d[0]]);
  piece.follow(-1e6, (f) => {
    const u = Math.min(1, Math.max(0, (f - t) / F));
    const p = lerp3(mid, [land[0], land[1], land[2]], u);
    p[1] = mid[1] * (1 - u) + land[1] * u + 4 * u * (1 - u) * 0.75;
    const a = (1 - u) * Math.PI * 3;
    const y = norm(lerp3(from.y, add(mul(flatY, Math.cos(a)), [0, Math.sin(a), 0]), ramp(u, 0, 0.2)));
    const x = norm(sub([d[0], 0, d[2]], mul(y, d[0] * y[0] + d[2] * y[2])));
    return { at: sub(p, mul(y, c)), y, x };
  });
  book.tool(piece, t + 1, Infinity);
}
/** A blow that does not throw them: trunk and head are pushed along, and come back. */
export function jolt(r: Rider, t: number, dir: Vec3, power: number): void {
  const d = beside(r, t, norm([dir[0], 0, dir[2]]));
  r.pulse('lean', t, d[2] * 0.42 * power, 2.5, 1, 14).pulse('sway', t, d[0] * 0.4 * power, 2.5, 1, 14).pulse('twist', t, -d[0] * 0.3 * power, 2.5, 1, 12);
  r.actor.pulse('headPitch', t, -d[2] * 0.4 * power, 2, 1, 12).pulse('headRoll', t, d[0] * r.m * 0.35 * power, 3, 1, 12).face('ouch', t - 1, 0.8);
  r.actor.face('angry', t + 16, 0.2);
}
