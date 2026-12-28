/**
 * One body runs into another, and both feel it. The way really leads to the touch on that frame; the one who is hit gives way with the part that was
 * hit and as far as the weights say; the one who hit goes on or stops. `cat.bumps(seller, 90, { on: [6.8, 0.4] })`. What comes back tells
 * frame, place, direction and power of the touch, for things that shall fall because of it. Everything comes from the frame number.
 */
import type { Actor, Side, WalkStyle } from './actor.ts';
import type { AnimalGaitName } from './animals/gaits.ts';
import type { Creature } from './animals/creature.ts';
import { isBeast, meeting, piecesOf, widthOf, type Being } from './bodies.ts';
import { letTouch, type P2 } from './company.ts';
import { add, clamp, dot, forwardOf, mul, rightOf, type Vec3 } from './math.ts';

export interface BumpOptions { /** Where they go on to afterwards. Left out: they stop there. */ on?: P2; style?: WalkStyle; gait?: AnimalGaitName; /** How much it shows: 1 as heavy and fast as they are, 1.5 for comedy, 0.5 a brush. */ hard?: number; /** `false`: the hit one stays calm and gives way only with the body. */ face?: false }
export interface Bump {
  /** Frame and place of the touch, and the direction of the push. */ frame: number; at: Vec3; way: Vec3;
  /** 0.2 a nudge, 1 nearly knocked over. */ power: number;
  by: Being; who: Being;
  /** The one who bumped has arrived or stopped; the hit one stands still again. */ end: number; calm: number;
}
/** Kilograms, near enough: a thin child 25, a grown man 70, a fat one 95. */
const weightOf = (x: Being): number => { if (isBeast(x)) return x.weight; const b = x.build; const tall = b.hip + b.torso + b.head * 1.8; return 68 * (tall / 1.65) ** 2 * clamp((b.waist + b.chest) / 0.28, 0.7, 1.6); };

export function bumpInto(by: Being, who: Being, frame: number, o: BumpOptions = {}): Bump {
  const start = by.rootAt(isBeast(by) ? Math.max(0, by.free_at) : Math.max(0, by.freeFrom));
  const goal = who.rootAt(frame);
  const u: Vec3 = (() => { const d: Vec3 = [goal[0] - start[0], 0, goal[2] - start[2]]; const l = Math.hypot(d[0], d[2]) || 1; return mul(d, 1 / l); })();
  const onward = o.on ? ([o.on[0] - goal[0], 0, o.on[1] - goal[2]] as Vec3) : u;
  // Who goes on meets with the side; who stops there meets with the front. It passes before the other one as the viewer sees it, on the +z side,
  // unless its way leads clearly behind.
  const r = rightOf(Math.atan2(u[0], u[2]));
  const bent = dot(onward, r);
  const side = !o.on ? 0 : Math.abs(bent) > 0.35 * Math.hypot(onward[0], onward[2]) || Math.abs(r[2]) < 0.2 ? (bent >= 0 ? 1 : -1) : r[2] > 0 ? 1 : -1;
  const own = widthOf(by);
  const other = widthOf(who);
  const theirs = other.wide;
  // A first guess, then exactly: the bodies as they really stand on that frame touch, and press a centimetre.
  let apart = side ? own.wide + theirs : own.long + theirs;
  const spot = (k: number): P2 => (side ? [goal[0] + r[0] * side * k, goal[2] + r[2] * side * k] : [goal[0] - u[0] * k, goal[2] - u[2] * k]);
  const go = (k: number) => (isBeast(by) ? runAt(by, spot(k), frame, o, who) : walkAt(by, spot(k), frame, o, who));
  letTouch(by, who, frame - 14, frame + 30);
  const before = by.mark();
  let end = go(apart);
  for (let n = 0; n < 4; n++) {
    const m = meeting(piecesOf(by, frame), piecesOf(who, frame));
    if (Math.abs(m.deep - 0.004) < 0.004) break;
    apart = clamp(apart + m.deep - 0.004, 0.02, 1.5);
    before();
    end = go(apart);
  }
  const m = meeting(piecesOf(by, frame), piecesOf(who, frame));
  const v = (() => { const [a, b] = [by.rootAt(frame - 2), by.rootAt(frame)]; return Math.hypot(b[0] - a[0], b[2] - a[2]) * 15; })();
  // Along the run, and away from the touch.
  const push = add(mul(u, 0.75), mul([m.way[0], 0, m.way[2]], 0.6));
  const l = Math.hypot(push[0], push[2]) || 1;
  const way = mul(push, 1 / l);
  const ratio = weightOf(by) / weightOf(who);
  const power = clamp((0.16 + 0.5 * Math.min(1.3, ratio) * clamp(v / 2, 0.3, 1.6)) * (o.hard ?? 1), isBeast(by) ? 0.28 : 0.2, 1.2);
  const hit: Bump = { frame, at: m.at, way, power, by, who, end, calm: frame + 24 };
  hit.calm = isBeast(who) ? beastFeels(who, hit) : personFeels(who, hit, o.face !== false);
  answers(by, hit);
  return hit;
}
/** An animal reaches a place on a frame, at its own speed, and runs on. */
function runAt(c: Creature, p: P2, frame: number, o: BumpOptions, who: Being): number {
  const gait = o.gait ?? c.gaits.run;
  const free = Math.max(0, c.free_at);
  const n = c.timeTo(p, free, gait);
  // It may wait a little, but it does not hurry more than half again as fast.
  if (frame - free < n * 0.6) c.problems.push(`bumps at frame ${Math.round(frame)}: from here it needs ${Math.round(n)} frames and has only ${Math.round(frame - free)}. Let it begin nearer, or bump at frame ${Math.ceil(free + n)}.`);
  const t0 = Math.max(free, frame - n);
  const there = c.go(p, t0, { gait, frames: frame - t0, leave: [who] });
  return o.on ? c.go(o.on, there, { gait, leave: [who] }) : there;
}
/** A person comes to a place on a frame, in the middle of a step, and goes on. */
function walkAt(a: Actor, p: P2, frame: number, o: BumpOptions, who: Being): number {
  const free = Math.max(0, a.freeFrom);
  const s = a.rootAt(free);
  const line: P2[] = o.on ? [p, o.on] : [p];
  const first = Math.hypot(p[0] - s[0], p[1] - s[2]);
  const { stride, frames } = a.paceOf(o.style);
  const whole = first + (o.on ? Math.hypot(o.on[0] - p[0], o.on[1] - p[1]) : 0);
  const steps = Math.max(1, Math.round(whole / stride));
  // The body is half a step behind the foot. Without a further way the last step ends there.
  const at = o.on ? (first / whole) * steps + 0.5 : steps + 1;
  let F = frames;
  if (free + at * F > frame) { F = Math.max(frames * 0.6, (frame - free) / at); if (free + at * F > frame + 1) a.problems.push(`bumps at frame ${Math.round(frame)}: from here they need ${Math.round(at * frames)} frames and have only ${Math.round(frame - free)}. Begin nearer, or bump at frame ${Math.ceil(free + at * frames)}.`); }
  const t0 = Math.max(free, frame - at * F);
  return a.walkTo(line[line.length - 1], t0, { style: o.style, frames: F, past: who, ...(o.on ? { curve: a.bent(s, line) } : {}) });
}

// ---------------------------------------------------------------- what it does to them

/** One swing after another, each smaller: a body that finds its balance again. */
function swings(a: { pulse: (ch: never, t: number, v: number, i?: number, h?: number, o?: number) => unknown }, ch: string, t: number, v: number, beat: number): void {
  [1, -0.55, 0.26, -0.1].forEach((k, i) => a.pulse(ch as never, t + i * beat, v * k, beat * (i ? 1 : 0.6), 0, beat));
}
function personFeels(a: Actor, h: Bump, face: boolean): number {
  const [t, k] = [h.frame, h.power];
  const c = a.bodyAt(t);
  const [f, r] = [forwardOf(c.yaw), rightOf(c.yaw)];
  const [ahead, aside] = [dot(h.way, f), dot(h.way, r)];
  const high = (h.at[1] - c.root[1]) / Math.max(0.2, c.hips[1] - c.root[1]);
  const sits = a.sitsAt(t);
  const goes = a.goesAt(t + 2);
  if (face) a.face('shock', t + 2, 1 + k).lookAt((q) => h.by.headPoint(q), t + 5);
  // Arms fly up on the side away from the push. A hand that holds something keeps it.
  for (const s of ['L', 'R'] as const) { const far = (s === 'R' ? 1 : -1) * aside > 0; a.pulse(`out${s}`, t, (far ? 1.05 : 0.7) * (0.45 + 0.55 * k), 4, 5, 15).pulse(`bend${s}`, t, 0.35, 4, 5, 15); }
  if (sits || goes) {
    swings(a, 'sway', t, aside * (0.1 + 0.16 * k), 6);
    swings(a, 'lean', t, ahead * (0.1 + 0.16 * k), 6);
    return t + 24;
  }
  const low = high < 0.75;
  if (low) {
    // At the shins: the legs go along with the push, the trunk stays behind and swings back over them.
    swings(a, 'sway', t, -aside * (0.12 + 0.22 * k), 7);
    swings(a, 'lean', t, -ahead * (0.12 + 0.2 * k) + 0.05, 7);
    a.pulse('lift', t + 1, 0.05 + 0.08 * k, 4, 0, 5).pulse('crouch', t + 9, 0.05 + 0.06 * k, 3, 1, 9).pulse('squash', t + 9, -0.05, 3, 0, 8);
  } else {
    // At the trunk: it goes over first, and the feet run after it.
    swings(a, 'sway', t, aside * (0.12 + 0.24 * k), 8);
    swings(a, 'lean', t, ahead * (0.12 + 0.26 * k), 8);
    a.pulse('twist', t, clamp(aside * -0.25 - ahead * 0.1, -0.3, 0.3) * k, 4, 2, 14).pulse('crouch', t + 6, 0.05 + 0.05 * k, 4, 2, 10);
  }
  const far = low ? 0.05 + 0.1 * k : 0.1 + 0.34 * k;
  return a.staggers(h.way, far, t, low ? 'hop' : 'step');
}
function beastFeels(c: Creature, h: Bump): number {
  const [t, k] = [h.frame, h.power];
  const f = forwardOf(c.yawAt(t));
  const [ahead, left] = [dot(h.way, f), dot(h.way, [f[2], 0, -f[0]])];
  c.mood('shocked', t + 1).lookAt(h.by, t + 4);
  c.pulse('aside', t, left * 0.12 * k, 4, 2, 14).pulse('shift', t, ahead * 0.12 * k, 4, 2, 14).pulse('roll', t, -left * 0.25 * k, 4, 0, 10).pulse('roll', t + 8, left * 0.1 * k, 5, 0, 8).pulse('hind', t, 0.03, 3, 1, 9).pulse('ears', t, 0.6, 2, 8, 12);
  return t + 24;
}
/** The one who bumped: a jolt through the body, less the heavier it is. */
function answers(x: Being, h: Bump): void {
  const t = h.frame;
  const k = clamp(0.35 + 0.4 * (weightOf(h.who) / weightOf(x)) ** 0.3, 0.3, 1);
  if (isBeast(x)) {
    const f = forwardOf(x.yawAt(t));
    const left = dot(h.way, [f[2], 0, -f[0]]);
    x.pulse('roll', t - 1, left * 0.3 * k, 3, 1, 9).pulse('bend', t - 1, -left * 0.45 * k, 3, 1, 9).pulse('lift', t, 0.035, 3, 0, 6).pulse('ears', t, 0.8, 2, 8, 10).pulse('front', t - 1, 0.03, 3, 0, 7);
    return;
  }
  const yaw = x.bodyAt(t).yaw;
  const [ahead, aside] = [dot(h.way, forwardOf(yaw)), dot(h.way, rightOf(yaw))];
  swings(x, 'lean', t, -ahead * 0.16 * k, 6);
  swings(x, 'sway', t, -aside * 0.16 * k, 6);
  x.pulse('outL', t, 0.4 * k, 4, 2, 12).pulse('outR', t, 0.4 * k, 4, 2, 12);
}
/** Which foot is nearer to a point. */
export const footNear = (a: Actor, p: Vec3, t: number): Side => { const [l, r] = [a.footAt(t, 'L').ankle, a.footAt(t, 'R').ankle]; return Math.hypot(l[0] - p[0], l[2] - p[2]) <= Math.hypot(r[0] - p[0], r[2] - p[2]) ? 'L' : 'R'; };
