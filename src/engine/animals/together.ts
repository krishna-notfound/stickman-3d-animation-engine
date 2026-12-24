/**
 * People and animals: leading, petting, feeding, milking, brushing, hugging, carrying, fetching, jumping up, landing on a hand.
 * Each takes the person first, then the animal, then the frame, and returns the frames that matter.
 * People go to the right place by themselves. Give an animal its own moves before the people who touch it.
 */
import type { Actor, Side } from '../actor.ts';
import type { Drag, DragOptions } from '../drag.ts';
import { add, clamp, dist, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, sub, type Vec3 } from '../math.ts';
import { Bird, perchOn } from './bird.ts';
import type { AnimalSpot, Creature } from './creature.ts';
import type { Pawed } from './families.ts';
import { onHead } from './skin.ts';
import type { Walker } from './quadruped.ts';

/** Thickness of a hand: how far its middle lies above what it touches. */
export const PALM = 0.034;
const flat = (v: Vec3): Vec3 => norm([v[0], 0, v[2]]);
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');
/** The side of the animal somebody stands on. */
export function sideOf(who: Actor, a: Creature, t: number): Side {
  const [p, q] = [who.rootAt(t), a.rootAt(t)];
  const r = rightOf(a.yawAt(t));
  return (p[0] - q[0]) * r[0] + (p[2] - q[2]) * r[2] > 0 ? 'R' : 'L';
}
/** Walk to a place and look at a point. Returns the frame of standing there. */
function come(who: Actor, to: [number, number], look: Vec3, t: number, round?: Creature): number {
  const now = who.rootAt(t);
  let f = t;
  if (Math.hypot(to[0] - now[0], to[1] - now[2]) > 0.05) {
    // Not through the animal: round it, when the straight way passes too near.
    if (round) {
      const c = round.rootAt(t);
      const need = (round.look.build.length * 0.75 + 0.2) * round.size + 0.22;
      const [dx, dz] = [to[0] - now[0], to[1] - now[2]];
      const u = clamp(((c[0] - now[0]) * dx + (c[2] - now[2]) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
      const p = [now[0] + dx * u, now[2] + dz * u];
      const off = Math.hypot(p[0] - c[0], p[1] - c[2]);
      const wide = (round.look.build.trunk[4][2] + 0.12) * round.size + 0.12;
      if (u > 0.05 && u < 0.95 && off < wide) {
        const h = forwardOf(round.yawAt(t));
        // By the end of the animal that is nearer.
        const k = (now[0] - c[0]) * h[0] + (now[2] - c[2]) * h[2] + (to[0] - c[0]) * h[0] + (to[1] - c[2]) * h[2] > 0 ? 1 : -1;
        const nose = k > 0 ? need + round.look.build.neck.length * 0.8 * round.size : need;
        f = who.walkTo([c[0] + h[0] * k * nose, c[2] + h[2] * k * nose], f);
      }
    }
    f = who.walkTo(to, f);
  }
  // Somebody who would show us only their back turns a little to the viewer, who is on the +Z side.
  const yaw = Math.atan2(look[0] - to[0], look[2] - to[1]);
  return who.turnTo(yaw * (1 - 0.3 * ramp(Math.abs(yaw), 1.4, 2.4)), f);
}
/**
 * The side to stand on when nobody says: beyond a small animal, so that the viewer sees the face and the hands over its back;
 * beside a big one, on the side where they are.
 */
function bestSide(who: Actor, a: Creature, t: number): Side {
  const away = rightOf(a.yawAt(t))[2];
  if (a.look.build.withers * a.size > 0.7 || Math.abs(away) < 0.4) return sideOf(who, a, t);
  return away < 0 ? 'R' : 'L';
}
/** Stand beside a spot of the coat, near enough to touch it. */
function comeTo(who: Actor, a: Creature, spot: AnimalSpot, side: Side, t: number, gap = 0.3): number {
  const p = a.spot(t, spot, side);
  const out = Math.hypot(p.out[0], p.out[2]) > 0.3 ? flat(p.out) : mul(rightOf(a.yawAt(t)), side === 'R' ? 1 : -1);
  let at = add(p.at, mul(out, (a.look.build.withers * a.size > 1.4 ? gap * 0.6 : gap) + (spot === 'back' ? a.look.build.trunk[4][2] * a.size : 0)));
  // Beside a big neck one stands a little behind it, and the arm reaches forward, where it can be seen.
  if (spot === 'neck' && gap >= 0.3 && a.size * a.look.build.withers > 0.7) at = add(at, mul(forwardOf(a.yawAt(t)), -0.14));
  return come(who, [at[0], at[2]], p.at, t, a);
}
/** A hand that keeps to the coat, wherever the animal moves. */
const onCoat = (a: Creature, spot: AnimalSpot, side: Side, slide: (f: number) => number, off = PALM) => (f: number): Vec3 => {
  const p = a.spot(f, spot, side, slide(f));
  return add(p.at, mul(p.out, off));
};
export interface Touch { /** Frame when the hand arrives, and when it leaves again. */ start: number; end: number; side: Side; hand: Side }

/** Stroke an animal: `pet(hero, dog, 20, 90, 'forehead')`. */
export function pet(who: Actor, a: Creature, t: number, until: number, spot: AnimalSpot = 'neck', o: { side?: Side; hand?: Side; pleased?: boolean } = {}): Touch {
  const side = o.side ?? bestSide(who, a, t);
  const there = comeTo(who, a, spot, side, t);
  const start = there + 10;
  const p = a.spot(start, spot, side);
  const hand = o.hand ?? 'R';
  who.lookAt((f) => a.headPoint(f), t);
  who.bendTo(p.at, there, until, { side: hand, frames: 12 });
  // With the hair and back, with a lift on the way back.
  const stroke = (f: number) => Math.sin(Math.max(0, f - start) * 0.17);
  who.hand(hand, there, (f) => { const back = Math.cos(Math.max(0, f - start) * 0.17) < 0 ? 0.01 : 0; return onCoat(a, spot, side, stroke, PALM + back)(f); }, { frames: 10, until });
  who.face('smile', start, 0.4);
  if (o.pleased !== false) {
    // A big animal does not swing its head into the person beside its neck: it listens, and leans into the hand.
    const near = a.look.build.withers * a.size > 0.7 && !['forehead', 'cheek', 'muzzle'].includes(spot);
    if (!near) a.lookAt(who, there);
    a.mood('happy', start).pulse('tilt', start, (side === 'L' ? 1 : -1) * (near ? 0.12 : 0.05), 14, until - start - 14, 16);
    a.pulse('side', start, (side === 'L' ? 1 : -1) * (near ? 0.04 : 0.1), 14, until - start - 14, 16).pulse('neck', start, -0.12, 14, until - start - 14, 16).pulse('wag', start, 0.6, 8, until - start - 8, 14);
  }
  return { start, end: until, side, hand };
}
/** Brush the coat with long strokes along the body. Hold the brush with `<InHand>`. */
export function brush(who: Actor, a: Creature, t: number, until: number, o: { side?: Side; hand?: Side } = {}): Touch {
  const side = o.side ?? bestSide(who, a, t);
  const there = comeTo(who, a, 'flank', side, t, 0.34);
  const start = there + 10;
  const hand = o.hand ?? 'R';
  who.bendTo(a.spot(start, 'flank', side).at, there, until, { side: hand, frames: 12 });
  who.lookAt((f) => a.spot(f, 'flank', side).at, there);
  const slide = (f: number) => -Math.cos(Math.max(0, f - start) * 0.21) * 0.9;
  who.hand(hand, there, onCoat(a, 'flank', side, slide, PALM + 0.02), { frames: 10, until });
  who.hand(other(hand), there + 4, onCoat(a, 'back', side, () => (side === 'L') === (hand === 'R') ? -0.5 : 0.5), { frames: 10, until });
  a.pulse('ears', start, 0.25, 12, until - start - 12, 12);
  return { start, end: until, side, hand };
}
/** Let it eat out of the hand. */
export function feed(who: Actor, a: Walker, t: number, until: number, o: { hand?: Side } = {}): Touch & { food: (f: number) => Vec3 } {
  const yaw = a.yawAt(t);
  const f0 = forwardOf(yaw);
  const nose = onHead(a.pose(t), 1, 0.5).at;
  const hand = o.hand ?? 'R';
  const high = clamp(nose[1] - 0.18 * a.size, 0.12, 0.95);
  const spot: Vec3 = [nose[0] + f0[0] * 0.05, high, nose[2] + f0[2] * 0.05];
  const there = come(who, [spot[0] + f0[0] * 0.4, spot[2] + f0[2] * 0.4], nose, t);
  who.lookAt((f) => a.headPoint(f), t);
  who.bendTo(spot, there, until, { side: hand, frames: 12 });
  who.hand(hand, there, spot, { frames: 11, until, ease: 'back' });
  // The lips stand on what lies in the hand.
  a.lookAt(spot, there + 4);
  a.eat(add(spot, [0, 0.05 + 0.035 * a.size, 0]), there + 14, until - 4);
  a.pulse('ears', there + 6, -0.3, 8, until - there - 20, 12);
  who.face('smile', there + 24, 0.4);
  return { start: there + 14, end: until, side: 'L', hand, food: (f) => add(who.handPoint(f, hand), [0, 0.035, 0]) };
}
/** Milk a cow, a buffalo or a goat: sit low beside it, both hands at work in turn. The pail goes to `pail`. */
export function milk(who: Actor, a: Creature, t: number, until: number, o: { side?: Side } = {}): Touch & { pail: Vec3 } {
  const side = o.side ?? bestSide(who, a, t);
  const there = comeTo(who, a, 'udder', side, t, 0.42 + a.look.build.trunk[4][2] * a.size * 0.55);
  const n = until - there - 14;
  const teat = (k: number) => (f: number): Vec3 => {
    const u = a.spot(f, 'udder', side);
    const fwd = forwardOf(a.yawAt(f));
    const pull = Math.max(0, Math.sin((f - there) * 0.33 + (k > 0 ? 0 : Math.PI)));
    return add(u.at, add(mul(fwd, k * 0.045), [0, -0.075 * a.size - 0.045 * pull, 0]));
  };
  const drop = Math.min(who.build.hip - 0.16, 0.44);
  who.pulse('crouch', there, drop, 14, n, 14).pulse('lean', there, 0.42, 14, n, 14);
  // The near hand of the milker reaches the teat on its own side.
  const k = side === 'L' ? 1 : -1;
  who.hand('L', there + 4, teat(k), { frames: 12, until }).hand('R', there + 6, teat(-k), { frames: 12, until });
  who.lookAt((f) => a.spot(f, 'udder', side).at, there);
  const at = a.spot(there, 'udder', side).at;
  a.pulse('side', there + 20, k * 0.35, 14, 30, 16);
  return { start: there + 18, end: until, side, hand: 'R', pail: [at[0], a.floor(at[0], at[2]), at[2]] };
}
/** Put both arms round its neck. Small animals are hugged kneeling. */
export function hug(who: Actor, a: Creature, t: number, until: number, o: { side?: Side } = {}): Touch {
  const side = o.side ?? bestSide(who, a, t);
  const there = comeTo(who, a, 'neck', side, t, 0.2);
  const start = there + 16;
  const p = a.spot(start, 'neck', side);
  who.bendTo(add(p.at, [0, -0.05, 0]), there, until, { frames: 14 });
  const k = side === 'L' ? 1 : -1;
  const round = (up: number) => (f: number): Vec3 => {
    const q = a.pose(f);
    const s = q.neck[Math.round((q.neck.length - 1) * (up > 0 ? 0.5 : 0.36))];
    const w = up > 0 ? add(mul(s.y, s.up + PALM), mul(s.x, -k * s.half * 0.35)) : add(mul(s.y, -(s.down + PALM)), mul(s.x, -k * s.half * 0.2));
    return add(s.at, w);
  };
  const fore: Side = side === 'L' ? 'R' : 'L';
  who.hand(fore, there, round(1), { frames: 14, until }).hand(other(fore), there + 3, round(-1), { frames: 14, until });
  who.face('love', start, 0.6).pulse('headRoll', there + 4, (fore === 'R' ? 1 : -1) * 0.2, 12, until - there - 16, 12);
  a.mood('happy', start).pulse('neck', start, -0.15, 12, until - start - 12, 14).pulse('side', start, k * 0.16, 12, until - start - 12, 14).pulse('wag', start, 0.6, 8, until - start - 8, 12);
  return { start, end: until, side, hand: fore };
}

/** An animal that does not want to: it leans back and braces its forelegs. */
function refuse(a: Creature, s0: number, s1: number): void {
  a.mood('angry', s0).pulse('front', s0, 0.1, 10, s1 - s0 - 10, 12).pulse('anchor', s0, -0.4, 10, s1 - s0 - 10, 12).pulse('shift', s0, -0.16, 10, s1 - s0 - 10, 12).pulse('neck', s0, -0.3, 10, s1 - s0 - 10, 12).pulse('face', s0, -0.45, 10, s1 - s0 - 10, 12);
}
export interface Lead { /** Points of the rope from the hand to the halter. Draw it with `<Rope points={lead.rope(f)} />`. */ rope: (f: number) => Vec3[]; hand: Side; end: number }
/** A rope between two points: it sags when they are near, and is straight when it pulls. */
export function ropeBetween(a: Vec3, b: Vec3, long: number, floor = 0.012, n = 16): Vec3[] {
  const d = Math.min(dist(a, b), long);
  const sag = Math.sqrt(Math.max(0, long * long - d * d)) * 0.46;
  return Array.from({ length: n + 1 }, (_, i) => { const u = i / n; const p = lerp3(a, b, u); p[1] = Math.max(floor, p[1] - sag * 4 * u * (1 - u)); return p; });
}
/**
 * Lead an animal by a rope. Give the person their way first: the animal follows it, a step behind and to the side.
 * `stubborn` lets it refuse for a while: it leans back, the rope is tight, and the person pulls.
 */
export function lead(who: Actor, a: Walker, t: number, until: number, o: { hand?: Side; long?: number; stubborn?: [number, number]; gap?: number } = {}): Lead {
  const hand = o.hand ?? 'R';
  const b = a.look.build;
  const reach = (b.length * 0.5 + b.neck.at[0] + b.neck.length * 0.8 + b.head.length * 0.8) * a.size;
  const gap = o.gap ?? reach + 0.38;
  const long = o.long ?? Math.max(0.9, 0.75 + a.size * 0.35);
  const k = hand === 'R' ? 1 : -1;
  // Behind the hand that holds the rope, not behind the back.
  const side = k * 0.2;
  let from = t;
  let ahead = false;
  if (o.stubborn) {
    const [s0, s1] = o.stubborn;
    if (s0 > t + 10) a.follow(who, t, s0, { gap, side });
    refuse(a, s0, s1);
    // They lean away from the animal: forward when they walk before it, back when they look at it. Now and then they tug.
    const [p, q] = [who.rootAt(s0), a.rootAt(s0)];
    const f0 = forwardOf(who.bodyAt(s0).yaw);
    ahead = f0[0] * (q[0] - p[0]) + f0[2] * (q[2] - p[2]) > 0;
    who.pulse('lean', s0, ahead ? -0.34 : 0.4, 10, s1 - s0 - 10, 10).pulse('crouch', s0, 0.09, 10, s1 - s0 - 10, 10);
    for (let f = s0 + 18; f < s1 - 14; f += 22) who.pulse('lean', f, ahead ? -0.1 : 0.1, 4, 1, 9);
    a.mood('calm', s1);
    from = s1;
  }
  const end = a.follow(who, from, until, { gap, side });
  who.hand(hand, t - 8, { right: 0.26 * k, up: 0.2, forward: -0.02 }, { frames: 8, until });
  const ring = (f: number) => onHead(a.pose(f), 0.62, 0, 0.012 * a.size).at;
  // While it refuses, the hand has taken up the slack: the rope is as long as the way, and the arm is stretched to the animal.
  const [s0, s1] = o.stubborn ?? [Infinity, Infinity];
  const pulls = (f: number) => (o.stubborn ? ramp(f, s0, s0 + 9) * (1 - ramp(f, s1, s1 + 14)) : 0);
  if (o.stubborn) {
    who.hand(hand, s0, { right: 0.2 * k, up: who.build.shoulder * 0.72, forward: ahead ? 0.4 : -0.34 }, { frames: 9, until: s1, out: 12 });
    // Two hands, when they look at it.
    if (ahead) who.hand(other(hand), s0 + 2, (f) => lerp3(who.bodyPoint(f, 0.2 * k, who.build.shoulder * 0.72, 0.4), ring(f), 0.14), { frames: 9, until: s1, out: 12 });
  }
  return { hand, end: Math.max(end, until), rope: (f) => {
    const [h, r] = [who.handPoint(f, hand), ring(f)];
    return ropeBetween(h, r, lerp(long, Math.min(long, dist(h, r) * 1.0004), pulls(f)), a.floor(0, 0) + 0.012);
  } };
}

/**
 * The whole gag in one line: somebody pulls a stubborn animal by the rope, it suddenly runs, and they are dragged behind it.
 * `const g = runaway(farmer, ox, 10, { to: [16, 0] })`. Draw `<Rope points={g.rope(f)} />`. `bolt` is the frame when it runs.
 * Both stand still at `t`, best with the animal looking away from the person, one or two metres between them.
 */
export function runaway(who: Actor, a: Walker, t: number, o: DragOptions & { /** Where it runs. */ to: [number, number]; /** Frames of pulling before. */ pull?: number; /** Frames of being dragged, about 130. */ drag?: number; gait?: 'trot' | 'canter' | 'gallop' }): Drag & { bolt: number } {
  if (!o?.to) throw new Error("runaway: say where the animal runs, for example runaway(farmer, ox, 10, { to: [16, 0] }).");
  const { to, pull = 54, drag = 130, gait = 'canter', ...rest } = o;
  const bolt = t + pull;
  refuse(a, t, bolt - 4);
  a.mood('scared', bolt - 3).pulse('jaw', bolt - 3, 0.3, 4, 8, 8).pulse('neck', bolt - 4, 0.3, 4, 3, 10);
  // Not over the person: past them, on the side away from the viewer.
  const [p, q] = [a.rootAt(bolt), who.rootAt(t)];
  const [dx, dz] = [to[0] - p[0], to[1] - p[2]];
  const l = Math.max(1e-6, Math.hypot(dx, dz));
  const u = ((q[0] - p[0]) * dx + (q[2] - p[2]) * dz) / (l * l);
  const off = Math.abs((q[0] - p[0]) * dz - (q[2] - p[2]) * dx) / l;
  const by = u > 0 && u < 1 && off < 0.95 ? [[q[0] + (Math.abs(dx) > Math.abs(dz) ? 0 : 1.1), q[2] - (Math.abs(dx) > Math.abs(dz) ? 1.1 : 0)] as [number, number]] : [];
  const arrives = a.go([...by, to], bolt, { gait: a.gaits[gait === 'gallop' ? 'run' : gait] });
  return { ...who.draggedBy(a, t, Math.min(bolt + drag, arrives + 6), { tug: true, ...rest }), bolt };
}

/** Carry a small animal in the arms: a puppy, a kid, a hen. It must be small enough: about 45 cm. Returns the frames of lifting and putting down. */
export function hold(who: Actor, a: Creature, t: number, until: number): { up: number; down: number; end: number } {
  if (a.look.build.withers * a.size > 0.62) throw new Error(`hold: this ${a.look.kind} is ${(a.look.build.withers * a.size).toFixed(2)} m high, too large to carry. Use a young one: { age: 0.2 }.`);
  const p = a.rootAt(t);
  const half = a.look.build.trunk[4][2] * a.size;
  const now = who.rootAt(t);
  const d = flat(sub(now, p));
  const there = come(who, [p[0] + d[0] * 0.34, p[2] + d[2] * 0.34], p, t);
  const F = 16;
  const grab = there + F;
  const belly: Vec3 = [p[0], p[1] + (a.look.build.hip - 0.06) * a.size * 0.8, p[2]];
  who.lookAt(belly, there - 4).bendTo(belly, there, grab + 3, { frames: F - 1, out: 16 });
  const yaw0 = a.yawAt(grab);
  const back = until + F;
  /** Middle of the body in the arms, across the chest. */
  const carried = (f: number): Vec3 => {
    const q = who.bodyAt(f);
    const y = norm(sub(q.torsoTop, q.hips));
    return add(add(q.hips, mul(y, who.build.torso * 0.42)), mul(forwardOf(q.torsoYaw), who.build.depth * (who.build.waist / 0.165) + half + 0.045));
  };
  const lift = (f: number) => ramp(f, grab, grab + 18) * (1 - ramp(f, until, back));
  const start = add(p, [0, a.look.build.hip * a.size, 0]);
  const put = (): { at: Vec3; yaw: number } => { const r = who.rootAt(back); const y = who.bodyAt(back).yaw; const f = forwardOf(y); const x = r[0] + f[0] * 0.36; const z = r[2] + f[2] * 0.36; return { at: [x, a.floor(x, z) + a.look.build.hip * a.size, z], yaw: y + Math.PI / 2 }; };
  a.heldBy({ from: grab, until: back, at: (f) => {
    const w = lift(f);
    const yaw = who.bodyAt(f).torsoYaw + Math.PI / 2;
    if (f < (grab + until) / 2) return { at: lerp3(start, carried(f), w), yaw: lerp(yaw0, yaw0 + Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0)), w) };
    const e = put();
    return { at: lerp3(e.at, carried(f), w), yaw };
  } });
  // One arm under the breast, the other under the belly.
  const under = (k: number) => (f: number): Vec3 => {
    const q = a.pose(f);
    const s = q.trunk[Math.round((q.trunk.length - 1) * (k > 0 ? 0.68 : 0.3))];
    return add(s.at, mul(s.y, -(s.down + PALM)));
  };
  who.hand('L', there + 1, under(1), { frames: F - 1, until: back, out: 12 }).hand('R', there + 1, under(-1), { frames: F - 1, until: back, out: 12 });
  who.pulse('lean', grab + 14, -0.08, 10, until - grab - 30, 8);
  who.bendTo([belly[0], belly[1], belly[2]], until, back + 2, { frames: F, out: 16 });
  const e = put();
  a.placeFrom(back, [e.at[0], e.at[2]], e.yaw);
  a.lookAt(who, grab + 20);
  return { up: grab + 18, down: back, end: back + 16 };
}

export interface Fetch { /** Where the stick or ball is on any frame. */ at: (f: number) => Vec3; release: number; picked: number; back: number; end: number }
/** Throw something, and the dog brings it back. Draw the thing at `fetch.at(f)`. */
export function fetch(who: Actor, dog: Pawed, to: [number, number], t: number, o: { side?: Side } = {}): Fetch {
  const goal: Vec3 = [to[0], dog.floor(to[0], to[1]) + 0.04, to[1]];
  who.turnToward(goal, t, { open: 0.15 });
  const toss = who.throwAt(goal, t + 12, { side: o.side ?? 'R' });
  dog.lookAt((f) => toss.at(f), t + 14);
  const now = dog.rootAt(toss.release);
  const d = flat(sub(goal, now));
  // It stops with its mouth above the thing.
  const L = dog.look.build;
  const ahead = (L.length * 0.5 + L.neck.at[0] + L.neck.length * 0.55 + L.head.length * 0.3) * dog.size;
  const run = dog.gallopTo([goal[0] - d[0] * ahead, goal[2] - d[2] * ahead], toss.release + 3);
  const there = Math.max(run, toss.land + 2);
  const picked = there + 9;
  dog.reachTo(goal, there - 2, { frames: 11, until: picked + 1, out: 10 }).pulse('jaw', there + 2, 0.5, 5, 1, 3).pulse('jaw', picked, 0.16, 3, 1e6, 6).pulse('front', there - 2, 0.05, 10, 3, 10);
  const home = who.rootAt(picked + 30);
  const e = flat(sub(goal, home));
  const back = dog.canterTo([home[0] + e[0] * (0.42 + ahead), home[2] + e[2] * (0.42 + ahead)], picked + 6);
  dog.lookAt(who, picked + 8).mood('playful', picked + 8);
  dog.wag(back, back + 90);
  const mouth = (f: number): Vec3 => onHead(dog.pose(f), 0.93, 0, -0.004 * dog.size).at;
  const hand: Side = 'R';
  const meet = back + 16;
  const at = mouth(meet);
  who.lookAt((f) => dog.headPoint(f), toss.land);
  who.bendTo(at, back, meet + 4, { side: hand, frames: 15 }).hand(hand, back + 2, (f) => mouth(Math.min(f, meet)), { frames: 13 });
  who.hand(hand, meet + 6, { right: 0.2, up: 0.42, forward: 0.28 }, { frames: 12 }).face('happy', meet + 2);
  const ball = (f: number): Vec3 => (f < toss.release ? add(who.handPoint(f, toss.side), [0, 0.02, 0]) : f < picked ? toss.at(f) : f < meet ? lerp3(toss.at(f), mouth(f), ramp(f, picked, picked + 3)) : lerp3(mouth(meet), who.handPoint(f, hand), ramp(f, meet, meet + 3)));
  return { at: ball, release: toss.release, picked, back, end: meet + 18 };
}
/** A dog jumps up at somebody with both forepaws. It must stand before them. Returns when the paws arrive, and when it stands again. */
export function jumpUp(dog: Pawed, who: Actor, t: number, hold_ = 24): { hit: number; end: number } {
  const b = dog.look.build;
  const goal = who.rootAt(t);
  const now = dog.rootAt(t);
  const d = flat(sub(now, goal));
  const L = b.length * dog.size;
  const high = Math.min(who.build.hip + who.build.torso * 0.35, L * 0.86 + (b.hip + 0.12) * dog.size);
  // The hind feet stand so far away that the body leans on the legs of the person.
  const far = 0.16 + L * 0.5 + Math.sqrt(Math.max(0.01, (L * 1.05) ** 2 - Math.min(L, high - b.hip * dog.size) ** 2));
  const there = dog.trotTo([goal[0] + d[0] * far, goal[2] + d[2] * far], t);
  const hit = there + 12;
  const up = -Math.min(b.length * 0.9, (high - b.withers * dog.size) / dog.size);
  dog.pulse('front', there + 3, up, 9, hold_, 12).pulse('anchor', there, -0.5, 4, hold_ + 9, 12).pulse('neck', there + 3, 0.3, 9, hold_, 12);
  for (const leg of ['LF', 'RF'] as const) {
    const k = leg === 'LF' ? -1 : 1;
    const paw = (f: number): Vec3 => { const p = who.bodyAt(f); return add(add(p.hips, [0, high - who.build.hip, 0]), add(mul(rightOf(p.yaw), k * 0.06), mul(forwardOf(Math.atan2(d[0], d[2])), who.build.depth * (who.build.waist / 0.165) * 1.12 + 0.02))); };
    dog.pawOn(leg, there + 3, paw, { in: 9, until: hit + hold_, out: 11 });
  }
  dog.lookAt(who, t).mood('playful', t).wag(there, hit + hold_ + 30);
  who.lookAt((f) => dog.headPoint(f), there).pulse('lean', hit - 1, -0.16, 3, 5, 12).face('laugh', hit + 2);
  return { hit, end: hit + hold_ + 12 };
}
/** Run after somebody or something, as close as `gap`. */
export function chase(a: Walker, who: Actor | Creature, t: number, until: number, gap = 0.7): number {
  a.mood('angry', t);
  return a.follow(who, t, until, { gap: gap + a.look.build.length * a.size, every: 20 });
}
/** A bird comes and sits down on a hand, an arm or the head. There is no room on a shoulder under these wide heads: take the arm. The person holds it out in time. */
export function landOn(bird: Bird, who: Actor, t: number, o: { on?: 'hand' | 'arm' | 'head'; side?: Side; until?: number } = {}): number {
  const side = o.side ?? 'R';
  const k = side === 'R' ? 1 : -1;
  const on = o.on ?? 'hand';
  if (!['hand', 'arm', 'head'].includes(on)) throw new Error(`landOn: a bird cannot sit on the ${String(on)}: these heads are wide and lie right over the shoulders. Use on: 'arm' (held out to the side, nearest to a shoulder), 'hand' or 'head'.`);
  if (on !== 'head') who.hand(side, t + 2, on === 'arm' ? { right: 0.62 * k, up: 0.4, forward: 0.12 } : { right: 0.36 * k, up: 0.4, forward: 0.3 }, { frames: 14, until: o.until });
  who.lookAt((f) => bird.headPoint(f), t);
  const land = bird.flyTo(perchOn(who, on, side), t);
  who.pulse(side === 'R' ? 'outR' : 'outL', land, 0.08, 2, 0, 8).face('smile', land + 3, 0.5);
  if (o.until !== undefined) bird.flyTo([bird.rootAt(land)[0] + 3 * k, 2.4, bird.rootAt(land)[2] - 2] as Vec3, o.until - 6);
  return land;
}
