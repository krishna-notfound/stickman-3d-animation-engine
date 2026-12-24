/**
 * Stunts with running animals: jumping off, from one to another, up behind somebody, being picked up, and thrown over the head.
 * The way through the air is always planned beside the animal that moves, so that nobody lands where it was a moment ago.
 */
import type { Actor, Side } from '../../actor.ts';
import type { Creature } from '../../animals/creature.ts';
import type { Quadruped } from '../../animals/quadruped.ts';
import { add, clamp, dot, forwardOf, lerp3, mul, norm, rightOf, sub, type Vec3 } from '../../math.ts';
import { arc, landOn } from '../leaps.ts';
import type { Hit } from '../moves.ts';
import type { Fighter, FootAt } from '../rig.ts';
import { travel } from '../steps.ts';
import { takeOver, unhorse, type Unhorsed } from './leave.ts';
import { fight, type FightOptions } from '../script.ts';
import { mounted, type Mount } from './couch.ts';
import { Book, type MountedFight } from './result.ts';
import { Rider } from './rider.ts';

const SIDES = ['L', 'R'] as const;
export interface Off { fighter: Fighter; land: number; /** From this frame on they are free: give it to `fight()` as `from`. */ end: number; hits: Hit[] }
/** Jump off while it runs, land on both feet and run the speed out. Weapons go along in the hand until `end`. */
export function jumpOff(r: Rider, t: number, o: { side?: Side; run?: number } = {}): Off {
  const side = o.side ?? r.side('back');
  const k = side === 'R' ? 1 : -1;
  const yaw = r.horse.yawAt(t);
  const [f, out] = [forwardOf(yaw), mul(rightOf(yaw), k)];
  const v = r.horse.speedAt(t);
  const air = 17;
  r.release(t);
  const a = takeOver(r.actor, t, { like: r });
  a.stance = 'street';
  const land = t + air;
  const p = a.rootAt(t);
  // Most of the speed goes along, and the body leaves the side of the animal at once.
  const wide = 0.92 + r.horse.look.build.trunk[4][2] * r.horse.size;
  const far = v * air * 0.62;
  const to: [number, number] = [p[0] + f[0] * far + out[0] * wide, p[2] + f[2] * far + out[2] * wide];
  a.go(t, land, to, 'linear');
  arc(a, t, air, a.build.hip - 0.17);
  a.key('yaw', t, land, a.value('yaw', t)).set(t, t + 5, { lean: 0.12, sway: 0, twist: 0, shiftF: 0, shiftR: 0 }).set(land - 4, land + 1, { lean: 0.42 });
  const other: Side = side === 'R' ? 'L' : 'R';
  const leg = a.build.leg;
  const rel = (x: Vec3, toe: Vec3 = [0, -0.3, 1]) => (q: number): FootAt => { const c = a.bones(q).hips; return { p: add(c, add(mul(out, x[0]), add([0, x[1], 0], mul(f, x[2])))), d: norm(add(mul(out, toe[0]), add([0, toe[1], 0], mul(f, toe[2])))), g: 0 }; };
  // The near leg first, the far one high over the neck.
  a.foot(side, t, t + 4, rel([0.34, -0.9 * leg, 0.2]), { ease: 'out' });
  a.foot(other, t, t + 3, rel([-0.4, 0.1, 0.42]), { ease: 'out', knee: [0.6, 0.4, 0.8] }).foot(other, t + 3, t + 8, rel([0.12, 0.12, 0.55]), { knee: [0.2, 0.7, 0.8] });
  landOn(a, land, to, a.value('yaw', t), { low: 0.74, from: land - 7 });
  for (const h of ['front', 'back'] as const) a.hand(h, t, t + 7, { right: h === 'front' ? -0.44 : 0.4, up: 0.5, forward: 0.12 }, { ease: 'out' });
  let end = land + 5;
  const run = o.run ?? Math.min(2.4, v * 8);
  if (run > 0.4) end = travel(a, land + 2, [to[0] + f[0] * run + out[0] * 0.25, to[1] + f[2] * run + out[2] * 0.25], { style: 'run', turn: true });
  a.free = end + 2;
  a.hold(end + 2, { in: 0 });
  a.actor.note('jumpOff', t, end + 2);
  return { fighter: a, land, end: end + 16, hits: [{ frame: land, at: [to[0], a.actor.groundAt(...to) + 0.02, to[1]], dir: [0, -1, 0], power: 0.35, kind: 'step', on: r.name }] };
}

/** Through the air to a seat that moves: the place is planned beside the animal, with the speed that the body has when it leaves. */
function toSeat(a: Fighter, actor: Actor, t: number, n: number, h: Creature, seat: number, o: { name: string; high: number; hold?: { hand: Side; at: (t: number) => Vec3; until: number }; drives?: boolean }): Rider {
  const end = t + n;
  const place = (q: number): Vec3 => { const s = h.seat(q, seat); return add(s.at, mul(s.up, 0.034)); };
  const hips = (q: number) => a.bones(q).hips;
  const rel = sub(hips(t), place(t));
  // Speed beside the animal, before and after.
  const before = mul(sub(hips(t), hips(t - 1)), 1);
  const v = sub(before, mul(sub(place(t + 1), place(t - 1)), 0.5));
  const way = (q: number): Vec3 => {
    const u = clamp((q - t) / n, 0, 1);
    const [h0, h1] = [2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u];
    return add(place(q), add(add(mul(rel, h0), mul(v, n * h1)), [0, o.high * 4 * u * (1 - u), 0]));
  };
  const ground = (p: Vec3) => a.actor.groundAt(p[0], p[2]);
  a.set(t, t + 0.01, { shiftF: 0, shiftR: 0 }, 'linear');
  a.key('alive', t, t + 1, 0);
  a.go(t, t + 0.01, (q) => { const p = way(q); const c = correction(a, q); return [p[0] - c[0], p[2] - c[2]]; }, 'linear');
  a.key('h', t, t + 0.01, (q) => { const p = way(q); return p[1] - ground(p); }, 'linear');
  const y0 = a.value('yaw', t);
  const yaw = h.yawAt(end);
  a.key('yaw', t, t + n * 0.7, y0 + Math.atan2(Math.sin(yaw - y0), Math.cos(yaw - y0)));
  a.set(t, t + n * 0.4, { lean: 0.45, sway: 0, twist: 0, hip: 0, look: 0.4 }).set(t + n * 0.6, end, { lean: 0.16 });
  // Which leg has to go over the back: the one on the far side.
  const across = dot(rel, rightOf(h.yawAt(t)));
  const over: Side = across > 0 ? 'L' : 'R';
  const rider = new Rider(actor, h, { from: end, seat, name: o.name, drives: o.drives ?? seat === 0 });
  // The reins are found with a little search, after they sit.
  if (rider.drives) for (const s of ['front', 'back'] as const) rider.reins(s, -2, -1, 0).reins(s, end + 3, end + 11, 1);
  const leg = a.build.leg;
  for (const s of SIDES) {
    const k = s === 'R' ? 1 : -1;
    const at = (x: number, y: number, z: number) => (q: number): FootAt => { const c = a.bones(q).hips; const [f, r] = [forwardOf(h.yawAt(q)), rightOf(h.yawAt(q))]; return { p: add(c, add(mul(r, x), add([0, y, 0], mul(f, z)))), d: norm(add(mul(f, 0.6), [0, -0.4, 0])), g: 0 }; };
    const sits = (q: number): FootAt => { const p = rider.footAtSeat(q, s); return { p: p.toe, d: norm(sub(p.toe, p.ankle)), g: 0 }; };
    if (s === over) a.foot(s, t, t + n * 0.45, at(k * 0.12 - k * 0.1, -0.35 * leg, -0.75 * leg), { ease: 'out', knee: [0.7, 0.2, 0.6] }).foot(s, t + n * 0.45, t + n * 0.8, at(k * 0.52, 0.02, -0.1), { knee: [0.8, 0.5, 0.7] }).foot(s, t + n * 0.8, end, sits, { knee: [0.5, 0.2, 1] });
    else a.foot(s, t, t + n * 0.5, at(k * 0.34, -1.3 * leg, -0.7 * leg), { ease: 'out' }).foot(s, t + n * 0.6, end, sits, { knee: [0.5, 0.2, 1] });
  }
  for (const s of SIDES) {
    if (o.hold && s === o.hold.hand) a.hand(s, t, t + 1, o.hold.at, { ease: 'linear' }).hand(s, o.hold.until, end, (q) => rider.actor.arm(Math.max(q, end), s).end);
    else a.hand(s, t, t + n * 0.55, (q) => add(place(q), add([0, 0.12, 0], mul(forwardOf(h.yawAt(q)), 0.28))), { ease: 'out' });
  }
  a.hold(end, { in: 0, out: 5 });
  return rider;
}
/** Bending moves the hips of a fighter away from the feet; here the hips themselves are led. */
const correction = (a: Fighter, t: number): Vec3 => {
  const [lean, sway, yaw] = [a.value('lean', t), a.value('sway', t), a.value('yaw', t)];
  return add(mul(forwardOf(yaw), a.value('shiftF', t) - 0.17 * clamp(lean, -0.5, 1.2) * (1 - 0.3 * Math.abs(lean))), mul(rightOf(yaw), a.value('shiftR', t) - 0.12 * sway));
};
export interface Boarded { rider: Rider; from: number; end: number }
/** From the back of one animal to that of another one that runs beside it. They should be 0.9 to 1.5 m apart then. */
export function leapAcross(r: Rider, to: Creature, t: number, o: { seat?: number; frames?: number } = {}): Boarded {
  const [p, q] = [r.horse.seat(t).at, to.seat(t, o.seat ?? 0).at];
  const D = Math.hypot(p[0] - q[0], p[2] - q[2]);
  if (D > 2.2) r.actor.problems.push(`leapAcross at frame ${Math.round(t)}: the other animal is ${D.toFixed(1)} m away. Let them run beside each other, 1 to 1.5 m apart.`);
  r.release(t);
  const n = o.frames ?? Math.round(13 + D * 3);
  const a = takeOver(r.actor, t, { like: r });
  const rider = toSeat(a, r.actor, t, n, to, o.seat ?? 0, { name: r.name, high: 0.42 });
  r.actor.face('effort', t - 6, 0.8).face('happy', t + n + 6, 0.5);
  return { rider, from: t, end: t + n };
}
/**
 * Picked up at speed: somebody runs along beside the way, their hands meet, and they swing up behind the rider. Returns the frames.
 * Give the animal its way first; the runner should stand 0.8 to 1.3 m beside it, at a place it passes at a canter or slower gallop.
 */
export function pickUp(r: Rider, who: Actor, o: { from: number; name?: string; run?: number }): Boarded & { meet: number; miss: number } {
  const h = r.horse;
  const p = who.rootAt(o.from);
  // When the place behind the saddle comes past, a little after the run began.
  const run = o.run ?? 1.7;
  let pass = o.from;
  const ahead = (t: number, x: Vec3) => { const s = h.seat(t).at; const f = forwardOf(h.yawAt(t)); return (x[0] - s[0]) * f[0] + (x[2] - s[2]) * f[2]; };
  const goalOf = (t: number): Vec3 => add(p, mul(forwardOf(h.yawAt(t)), run));
  while (pass < o.from + 400 && ahead(pass, goalOf(pass)) > 0.5) pass++;
  if (pass >= o.from + 400) throw new Error(`pickUp: the animal does not come past ${o.name ?? 'the runner'}. Send it past them first.`);
  const yaw = h.yawAt(pass);
  const F = 6 * Math.max(2, Math.ceil(run / 0.85 - 0.1) + 1);
  const start = Math.max(o.from + 1, pass - F);
  const a = takeOver(who, o.from, { name: o.name ?? 'runner' });
  a.foe = r;
  const goal = goalOf(pass);
  a.set(o.from, o.from + 4, { look: 1 });
  travel(a, start, [goal[0], goal[2]], { style: 'run', frames: pass + 4 - start, yaw, turn: true });
  const out = dot(sub(p, h.seat(pass).at), rightOf(yaw));
  const side: Side = out > 0 ? 'R' : 'L';
  // The rider leans down and gives a hand; the hands stay together until the runner sits.
  const n = 15;
  const k = out > 0 ? 1 : -1;
  r.key('sway', pass - 12, pass, 0.62 * k * r.m).key('lean', pass - 12, pass, 0.05).key('sway', pass + 5, pass + n, 0).key('lean', pass + 5, pass + n, 0).key('alive', pass - 10, pass - 6, 0).key('alive', pass + n, pass + n + 6, 1);
  const shoulder = (t: number) => r.shoulder(t, side);
  const theirs = (t: number) => a.shoulder(t, side === 'R' ? 'L' : 'R');
  const grip = (t: number): Vec3 => { const [x, y] = [shoulder(t), theirs(t)]; return lerp3(x, y, 0.5); };
  const hand = r.side(side) === r.side('back') ? 'back' : 'front';
  const reins = r.reining(pass - 14, side);
  if (reins > 0) { r.reins(hand, pass - 12, pass - 8, 0); r.reins(hand === 'back' ? 'front' : 'back', pass - 12, pass - 8, 1); }
  r.hand(hand, pass - 12, pass, grip).hand(hand, pass + 9, pass + n + 4, { right: hand === 'back' ? 0.24 : -0.24, up: 0.06, forward: 0.16 });
  a.hand(side === 'R' ? 'L' : 'R', pass - 9, pass, grip);
  r.actor.lookAt((t) => a.headAt(t), pass - 24).lookAt(null, pass + n);
  const rider = toSeat(a, who, pass, n, h, 1, { name: o.name ?? 'runner', high: 0.34, hold: { hand: side === 'R' ? 'L' : 'R', at: grip, until: pass + 9 }, drives: false });
  who.face('happy', pass + n, 0.6);
  const miss = Math.hypot(...sub(r.actor.arm(pass, side).end, grip(pass)));
  return { rider, from: start, meet: pass, end: pass + n, miss };
}
/** The animal stops short before something, and the rider flies over its head. It stands, shakes itself and looks at them. */
export function overTheHead(r: Rider, t: number, o: { rise?: boolean } = {}): Unhorsed {
  const h = r.horse as Quadruped;
  const w = h.look.build.withers;
  h.pulse('front', t - 5, 0.16 * w, 5, 6, 12).pulse('hind', t - 4, -0.06 * w, 5, 4, 10).pulse('neck', t - 6, -1.15, 6, 15, 14).pulse('face', t - 4, 0.2, 5, 10, 12).pulse('ears', t - 4, 0.8, 4, 14, 12);
  const u = unhorse(r, t, forwardOf(h.yawAt(t)), { dist: 2.35, air: 25, power: 0.6, rise: o.rise, turns: 0, clear: [r.horse] });
  h.shakeOff(t + 34);
  h.lookAt((f) => u.fighter.headAt(f), t + 20);
  return u;
}
/** Jump off at full speed on frame `at`, and go on on foot against somebody who waits there: everything `fight()` can be told. */
export function jumpOffAndFight(R: Mount, foe: Actor, o: Omit<FightOptions, 'from'> & { at: number; side?: Side }): MountedFight {
  const { at, side, ...rest } = o;
  const names = o.names ?? ['a', 'b'];
  const book = new Book();
  const r = mounted(R, names[0], 'sword');
  book.riders = [r];
  r.actor.lookAt(foe, at - 30).face('angry', at - 30, 0.3);
  foe.lookAt(r.actor, Math.max(0, at - 40));
  const off = jumpOff(r, at, { side });
  book.hits.push(...off.hits);
  book.moment(off.land, off.hits[0].at, 'dodge', names[0], names[1]);
  book.say(`${names[0]} jumps off`, at, off.end, names[0]);
  // The same weapon goes on in the hand: the fight has its own copy of it.
  const w = r.weapon;
  for (const t of r.windows.keys()) r.windows.set(t, [-Infinity, off.end]);
  const own = w ? { main: w.weapon.name, off: r.guardTool?.weapon.name, worn: 'hand' as const, ...w.colors } : null;
  const f = fight(r.actor, foe, { style: w?.weapon.as === 'sword' ? 'sword' : 'street', ...rest, weapons: rest.weapons ?? [own, w ? 'sword' : null], names, from: off.end });
  book.hits.push(...f.hits);
  book.beats.push(...f.beats);
  book.best.push(...f.best);
  for (const t of f.arms) book.tool(t, t.owner.actor === r.actor ? off.end : -Infinity, Infinity);
  book.foes.push(f.a, f.b);
  return book.finish(f.end);
}
