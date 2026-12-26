/**
 * The ways to take a weapon. The order is always the same: lead it off the line, hold the arm, strike, take it away; then a moment of
 * stillness, so that everybody has seen who has it now. Frames are counted from the contact `h`. Shown, not taught.
 */
import { add, clamp, dot, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { snapHead } from '../answers.ts';
import { answerOf, moveOf, type Hit } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { guard } from '../stances.ts';
import { plant, shuffle, spot } from '../steps.ts';
import { dirTo, headSpot, rightOfDir } from '../strikes.ts';
import { armsOf, inHand, stanceWith, type Arms } from './arm.ts';
import { square } from './space.ts';
import { defineTake } from './takes.ts';
import type { Tool } from './tool.ts';

type S = 'L' | 'R';
const flip = (s: S): S => (s === 'L' ? 'R' : 'L');
const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
const yawOf = (d: Vec3) => Math.atan2(d[0], d[2]);
const smooth = (u: number) => { const x = clamp(u, 0, 1); return x * x * (3 - 2 * x); };
const say = (hits: Hit[], frame: number, at: Vec3, dir: Vec3, power: number, kind: Hit['kind'], by: Fighter, on: Fighter) => hits.push({ frame, at, dir, power, kind, by: by.name, on: on.name });

/** From this frame on it is among the weapons of somebody: the leading one, or the second one when that hand is full. */
export function owns(f: Fighter, tool: Tool): void {
  const arms: Arms = armsOf(f) ?? { all: [], kind: tool.weapon.as };
  if (tool.off) arms.off = tool; else { arms.main = tool; arms.kind = tool.weapon.as; }
  if (!arms.all.includes(tool)) arms.all.push(tool);
  f.gear.arms = arms;
}
/** The hand is empty. He looks at it, as if it could be a mistake. */
export function staresAtHand(f: Fighter, t: number, side: S): number {
  const k = (side === 'R' ? 1 : -1) * f.m;
  f.hand(side, t, t + 8, { right: 0.1 * k, up: 0.4, forward: 0.32 }, { elbow: [0.6, -1, 0] });
  f.key('look', t, t + 5, 0.1).key('look', t + 24, t + 30, 1);
  f.pulse('headPitch', t + 2, 0.32, 6, 14, 7, 'inOut');
  f.face('shock', t + 2, 1).face('worried', t + 26, 0);
  return t + 30;
}
/** Both are allowed to touch from `t0` to `t1`. */
const close = (a: Fighter, b: Fighter, t0: number, t1: number) => { for (const f of [a, b]) f.key('solid', t0 - 3, t0, 0).key('solid', t1, t1 + 6, 1); };
/** Written again with another distance until the two heads are `air` metres apart on frame `h`; `level`: also when one is much smaller, so that something fits between them in the picture. */
function comes(a: Fighter, b: Fighter, h: number, gap: number, air: number, write: (gap: number) => void, level = false): void {
  const back = [a.mark(), b.mark()];
  for (let i = 0; ; i++) {
    write(gap);
    const [p, q] = [a.headAt(h), b.headAt(h)];
    const miss = a.build.head + b.build.head + air - Math.hypot(p[0] - q[0], level ? 0 : p[1] - q[1], p[2] - q[2]);
    if (Math.abs(miss) < 0.01 || i >= 6) return;
    gap = clamp(gap + miss, 0.35, 1.3);
    for (const k of back) k();
  }
}
/** Two big heads close together: wherever they would be in one place, both hips give way, the feet stay. Called when the rest is written. */
function headsApart(a: Fighter, b: Fighter, from: number, to: number): void {
  const need = (a.build.head * (a.build.headWide ?? 1) + b.build.head * (b.build.headWide ?? 1)) * 1.01;
  for (let i = 0; i < 16; i++) {
    let [worst, at] = [0.008, -1];
    for (let f = from; f <= to; f++) { const v = sub(a.headAt(f), b.headAt(f)); const d = need - Math.hypot(...v); if (d > worst) [worst, at] = [d, f]; }
    if (at < 0) return;
    const v = sub(a.headAt(at), b.headAt(at));
    const away = Math.hypot(v[0], v[2]) < 0.05 ? mul(dirTo(a, b, at), -1) : norm([v[0], 0, v[2]]);
    const flatNow = Math.hypot(v[0], v[2]);
    const go = Math.sqrt(Math.max(0, need * need - v[1] * v[1])) - flatNow + 0.004;
    for (const [f, k] of [[a, 0.5], [b, -0.5]] as const) {
      const q = f.bones(at).body;
      f.pulse('shiftF', at - 6, dot(away, q.f) * go * k, 6, 1, 7, 'inOut').pulse('shiftR', at - 6, dot(away, q.r) * go * k * f.m, 6, 1, 7, 'inOut');
    }
  }
}
/** Behind the own back, just outside of it: a round man needs more room. */
const behind = (f: Fighter) => -(f.build.depth * (f.build.waist / 0.165) * 1.12 + 0.07);
const tall = (f: Fighter) => f.build.torso / 0.5;
/** Afterwards: the new weapon up, eight frames of stillness, and the guard. */
function shows(a: Fighter, tool: Tool, t: number): number {
  const k = tool.k * a.m;
  a.stance = stanceWith(a, t);
  // The empty hand goes back, or it covers the one that has the weapon.
  a.hand(tool.hand, t + 1, t + 7, { right: 0.14 * k, up: 0.34 * tall(a), forward: 0.38 }, { ease: 'out' });
  if (!inHand(a, t) || inHand(a, t) === tool) a.hand(flip(tool.hand), t, t + 6, { right: -0.25 * k, up: 0.08, forward: -0.04 }, { ease: 'out' });
  tool.turn(t + 1, t + 8, { y: [0.18, 0.75, 0.62] });
  a.face('smug', t + 3, 0.4);
  guard(a, t + 15, t + 25);
  plant(a, t + 15, 10);
  return t + 22;
}

defineTake('takes the knife', {
  words: ['takes the dagger', 'knife from above', 'stops the knife and takes it'],
  weapon: (w) => w.as === 'dagger', against: (m) => !!m.with && m.direction[1] < -0.3, needs: 0.5, time: 6, holds: 16, free: 44, hands: 2,
  // He has to pass under the raised arm.
  fits: (a, b) => a.build.hip * 0.56 + a.build.torso * 0.85 + a.build.head * 1.8 < b.build.hip + b.build.shoulder + b.build.arm * 1.8,
  perform: (a, b, tool, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 8, a.start);
    const hits: Hit[] = [];
    const [his, G, X] = [tool.hand, flip(tool.hand), tool.hand];
    b.cut(h - 3);
    a.cut(t);
    close(a, b, h - 2, h + 24);
    const d = dirTo(a, b, h);
    const B = b.rootAt(h);
    let far = 0.74;
    comes(a, b, h, far, 0.1, (gap) => {
      far = gap;
      a.key('alive', t, t + 2, 0);
      shuffle(a, t, [B[0] - d[0] * gap, B[2] - d[2] * gap], h - 1 - t, { yaw: yawOf(d), ease: 'out' });
      a.set(t, h, { h: a.build.hip - 0.1, lean: 0.06, hip: 0, twist: 0 }, 'out');
      b.set(h - 3, h, { lean: 0.12 }, 'out');
    });
    // His wrist is stopped before the brow, by a forearm that comes up under it.
    const head = a.headAt(h);
    const W = add(head, add(mul(d, a.build.head + 0.1), [0, 0.1, 0]));
    b.hand(his, h - 3, h, W, { ease: 'in', elbow: [0.9, 0.1, 0] });
    tool.turn(h - 3, h, () => ({ y: norm(add(mul(d, -0.5), [0, 0.8, 0])), x: mul(d, -1) }), 'in');
    a.hand(G, t, h, add(W, add(mul(d, -0.05), [0, 0.07, 0])), { ease: 'in', elbow: [0.8, -0.6, 0.4] });
    a.hand(X, t, h - 1, { right: 0.2 * (X === 'R' ? 1 : -1) * a.m, up: 0.36, forward: 0.08 }, { ease: 'out', elbow: [0.6, -0.6, -0.5] });
    a.face('effort', t, 0.4);
    hit.at = W; hit.kind = 'block'; hit.missed = undefined;
    // The fist, before he has understood it.
    const F = headSpot(b, h + 3, d, 0, 0.25);
    a.hand(X, h, h + 3, F, { ease: 'in', elbow: [0.5, -0.7, -0.4] }).set(h, h + 3, { twist: 0.45 * (X === a.side('back') ? 1 : -1), lean: 0.2 }, 'in');
    snapHead(b, h + 3, d, 0.6, 2);
    b.face('ouch', h + 3, 1.2);
    say(hits, h + 3, F, d, 0.45, 'punch', a, b);
    // Both hands on the wrist, and under the arm to his back.
    const wrist = (q: number) => b.handAt(q, his);
    a.hand(X, h + 4, h + 7, (q) => add(wrist(q), [0, -0.05, 0]), { elbow: [0.7, -0.6, 0] }).hand(G, h + 3, h + 7, (q) => add(wrist(q), [0, 0.03, 0]), { elbow: [0.7, -0.3, 0] });
    const s = his === 'R' ? 1 : -1;
    // So near that his arm reaches the hand on that back.
    const near2 = Math.min(0.58, -behind(b) + a.build.arm * 1.35);
    const R = mul(b.bones(h).body.r, s);
    const a0 = Math.atan2(-d[0], -d[2]);
    const side = Math.sign(Math.sin(Math.atan2(R[0], R[2]) - a0)) || 1;
    const round = (q: number): [number, number] => { const w = smooth((q - h - 6) / 8); const g = a0 + side * 2.35 * w; const r = lerp(far, near2, w); return [B[0] + Math.sin(g) * r, B[2] + Math.cos(g) * r]; };
    a.go(h + 6, h + 6.01, round, 'linear');
    const y0 = a.value('yaw', h + 6);
    const yaw = y0 + side * 2.35;
    a.key('yaw', h + 6, h + 14, yaw);
    (['front', 'back'] as const).forEach((q, i) => { const m = round(h + 11 + i); const u = spot(a, q, m, y0 + side * 1.4); a.step(q, h + 6 + i * 2, h + 10 + i * 2, u.at, u.yaw, { height: 0.05 }); const e = spot(a, q, round(h + 14), yaw); a.step(q, h + 10.5 + i * 2, h + 13.5 + i * 2, e.at, e.yaw, { heel: e.heel, height: 0.04 }); });
    a.set(h + 4, h + 8, { h: a.build.hip * 0.56, lean: 0.55, twist: 0 });
    const k = s * b.m;
    b.key('alive', h, h + 1, 0).key('look', h + 8, h + 12, 0);
    const low = clamp(a.build.hip - 0.08 + a.build.shoulder - (b.build.hip - 0.1), 0.02, 0.24 * tall(b));
    const stoop = clamp(a.build.hip + a.build.shoulder - (b.build.hip - 0.1 + low) - 0.32, 0.08, 0.34);
    a.set(h + 11.5, h + 15, { h: a.build.hip - stoop, lean: 0.12 + stoop });
    // Up, as a gate he goes through; it comes down behind him.
    b.hand(his, h + 5, h + 8, { right: 0.24 * k, up: Math.min(b.build.shoulder + b.build.arm * 1.85, a.build.hip * 0.56 + a.build.torso * 0.85 + a.build.head * 1.8 + 0.12 - (b.build.hip - 0.05)), forward: 0 }, { ease: 'out', elbow: [1, 0.2, -0.4] }).hand(his, h + 11.5, h + 15, { right: 0.06 * k, up: low, forward: behind(b) }, { ease: 'out', elbow: [1, -0.1, -0.7] });
    b.set(h + 8, h + 14, { lean: 0.42, h: b.build.hip - 0.1, sway: 0.12 * s });
    b.hand(flip(his), h + 8, h + 14, { right: -0.3 * k, up: 0.3, forward: 0.3 });
    // The point looks up while he goes under it, and then lies along the back, away from him.
    tool.turn(h + 3, h + 7, { y: [0.1, 0.99, 0] }).turn(h + 8, h + 15, { y: [-0.92, 0.3, -0.25] });
    // The knife changes the hand.
    tool.seize(a, X, h + 14, h + 16, 0.0, { reach: 3 });
    tool.pass(h + 16, X, a);
    owns(a, tool);
    say(hits, h + 16, tool.at(h + 15.9).at, d, 0.3, 'block', a, b);
    const e = dirTo(a, b, h + 19);
    a.hand(G, h + 16, h + 19, (q) => add(b.bodyAt(Math.min(q, h + 20), 0.7), mul(e, -0.12)), { ease: 'in' });
    const push: Hit = { frame: h + 19, at: b.bodyAt(h + 19, 0.7), dir: e, power: 0.7, kind: 'slam', by: a.name, on: b.name };
    b.set(h + 16, h + 19, { sway: 0 });
    headsApart(a, b, h - 2, h + 19);
    const r = answerOf('stagger').perform(b, a, push, null as never);
    b.stance = 'unarmed';
    hits.push(push, ...(r.hits ?? []));
    const free = staresAtHand(b, (r.free ?? h + 40) - 6, his);
    return { at: W, free, end: shows(a, tool, h + 20), hits };
  },
});

defineTake('knocks the knife down', {
  words: ['takes the thrust', 'breaks the thrust', 'knife thrust'],
  weapon: (w) => w.as === 'dagger', against: (m) => !!m.with && m.direction[2] > 0.9, needs: 0.5, time: 6, holds: 30, free: 48, hands: 2,
  // The arm has to come down on the knee: the shoulder of the other one must be higher than that.
  fits: (a, b) => b.build.hip + b.build.shoulder > a.build.hip + 0.17,
  perform: (a, b, tool, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 8, a.start);
    const hits: Hit[] = [];
    const [his, G, X] = [tool.hand, flip(tool.hand), tool.hand];
    a.cut(t);
    const d = dirTo(b, a, h);
    b.cut(h + 0.5);
    close(a, b, h - 1, h + 14);
    const reach = b.handAt(h, his);
    const yaw = near(a.value('yaw', t), yawOf(mul(d, -1)));
    // The viewer has to see air between the point and the shirt, from the side and slanted. So he stays on the line, an arm's length from that wrist,
    // and the blow against it turns the point down before it is near.
    const back = a.mark();
    let far = a.build.arm * 2;
    let P: [number, number] = [0, 0];
    for (let i = 0; ; i++) {
      P = [reach[0] + d[0] * far, reach[2] + d[2] * far];
      a.key('alive', t, t + 2, 0);
      a.go(t, h - 1, P, 'out').key('yaw', t, h - 1, yaw);
      plant(a, t, h - t, { at: P, yaw, height: 0.05 });
      a.set(t, h, { h: a.build.hip - 0.1, lean: 0.34, hip: 0, twist: 0, shiftF: -0.05, neckF: -0.17 }, 'out');
      const short = Math.hypot(...sub(add(reach, [0, 0.03, 0]), a.shoulder(h, G))) - a.build.arm * 2.04;
      if (Math.abs(short) < 0.006 || i >= 9) break;
      back();
      far -= short;
    }
    tool.turn(h - 5, h - 1, () => ({ y: norm(add(mul(d, 0.36), [0, -0.92, 0])), x: d }), 'inOut');
    const wrist = (q: number) => b.handAt(q, his);
    a.hand(G, t, h, (q) => add(wrist(q), [0, 0.03, 0]), { ease: 'in', elbow: [0.7, -0.6, 0.2] });
    a.hand(X, t, h, { right: 0.24 * (X === 'R' ? 1 : -1) * a.m, up: 0.34, forward: 0.3 }, { ease: 'out' });
    a.face('effort', t, 0.3);
    hit.at = reach; hit.kind = 'block'; hit.missed = undefined;
    // First the point goes down, still far before him. Only then the arm is pulled over the knee.
    tool.turn(h, h + 4, () => ({ y: norm(add([0, -1, 0], mul(d, 0.1))), x: d }), 'out');
    b.hand(his, h, h + 4, add(reach, [0, 0.05, 0]), { ease: 'out', elbow: [0.6, 0.2, 0] });
    a.hand(X, h, h + 4, (q) => add(wrist(q), add(mul(d, -0.13), [0, 0.05, 0])), { elbow: [0.7, -0.4, 0] });
    const front = (q: number): Vec3 => { const c = a.bones(q); return [c.hips[0] - d[0] * (0.36 * (a.build.leg / 0.345)), c.hips[1] + 0.05, c.hips[2] - d[2] * (0.36 * (a.build.leg / 0.345))]; };
    b.hand(his, h + 4, h + 10, (q) => add(front(q), mul(d, -0.1)), { ease: 'in', elbow: [0.5, 0.6, 0] });
    b.set(h, h + 10, { lean: 0.36, h: b.build.hip - 0.12, twist: 0.2 }, 'inOut').key('alive', h, h + 1, 0);
    a.set(h + 3, h + 7, { lean: 0.12, neckF: 0, h: a.build.hip - 0.02, shiftF: 0 }).set(h + 8, h + 10, { lean: 0.22 }, 'in');
    const leg = 'front' as const;
    const stood = a.footAt(leg, h + 4);
    a.foot(leg, h + 4, h + 10, a.legAt(leg, 0.06, -0.32, 0.26, [0, -0.8, 0.5]), { ease: 'inOut', knee: [0.1, 0.6, 1] }).foot(leg, h + 12, h + 17, stood, { ease: 'in' });
    say(hits, h + 10, front(h + 10), [0, -1, 0], 0.5, 'block', a, b);
    b.face('ouch', h + 10, 1.2);
    b.pulse('squash', h + 10, -0.04, 1, 1, 5);
    // His fingers open, and it falls straight down between them. Nobody has it.
    const g = a.actor.groundAt(P[0], P[1]);
    const away = mul(d, -1);
    const F: Vec3 = [P[0] + away[0] * 0.62, g + 0.02, P[1] + away[2] * 0.62];
    const rest = { at: sub(F, mul(away, tool.long * 0.35)), y: away, x: norm(square([0, 1, 0], away)) };
    headsApart(a, b, h - 3, h + 11);
    b.cut(h + 11);
    tool.fly(h + 11, h + 19, rest, { turns: 0, lift: 0.6 });
    say(hits, h + 19, F, [0, -1, 0], 0.25, 'block', a, b);
    const push: Hit = { frame: h + 14, at: b.bodyAt(h + 14, 0.7), dir: away, power: 0.55, kind: 'slam', by: a.name, on: b.name };
    a.hand(X, h + 11, h + 14, (q) => add(b.bodyAt(Math.min(q, h + 15), 0.75), mul(d, 0.12)), { ease: 'in' }).hand(G, h + 11, h + 16, { right: -0.24 * (X === 'R' ? 1 : -1) * a.m, up: 0.3, forward: 0.24 });
    const r = answerOf('stagger').perform(b, a, push, null as never);
    b.stance = 'unarmed';
    headsApart(a, b, h + 11, h + 18);
    hits.push(push, ...(r.hits ?? []));
    const free = staresAtHand(b, (r.free ?? h + 42) - 6, his);
    // The toe goes under it, and it jumps into the hand.
    const kick = h + 22;
    a.hand(X, h + 16, kick + 3, { right: 0.12 * (X === 'R' ? 1 : -1) * a.m, up: 0.34, forward: 0.46 });
    a.set(h + 14, h + 20, { lean: 0.06, h: a.build.hip - 0.05 });
    a.key('look', h + 16, h + 19, 0).key('look', h + 30, h + 34, 1).pulse('headPitch', h + 16, 0.35, 4, 5, 6);
    const toe = (y: number, k: number) => ({ p: [F[0] + d[0] * k, g + y, F[2] + d[2] * k] as Vec3, d: norm(add(away, [0, 0.25, 0])), g: 0 });
    a.foot(leg, h + 17, kick - 1, toe(0.03, 0.12), { arc: 0.04 }).foot(leg, kick - 1, kick + 4, toe(0.36, 0.06), { ease: 'out' }).foot(leg, kick + 5, kick + 12, stood, { ease: 'inOut' });
    const caught = (q: number) => { const c = a.bones(q).body; const y = norm(add(c.u, mul(c.f, 0.7))); return { at: a.handAt(q, X), y, x: norm(square(c.f, y)) }; };
    tool.fly(kick, h + 30, caught, { turns: 1, lift: 0.7, aside: mul(away, 0.1) });
    tool.take(h + 30, X, a);
    tool.turn(h + 29.98, h + 29.99, caught, 'linear');
    owns(a, tool);
    return { at: reach, free, end: shows(a, tool, h + 30), hits };
  },
});

defineTake('takes the sword', {
  words: ['runs in and takes it', 'sword from above', 'takes his sword'],
  weapon: (w) => w.as === 'sword' || w.as === 'mace', against: (m) => !!m.with && m.direction[1] < -0.5, needs: 0.67, time: 7, holds: 13, free: 50, hands: 2,
  perform: (a, b, tool, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 11, a.start);
    const hits: Hit[] = [];
    const [his, G, X] = [tool.hand, flip(tool.hand), tool.hand];
    // In, while the blade is still highest.
    b.cut(h - 5);
    a.cut(t);
    close(a, b, h - 3, h + 18);
    const d = dirTo(a, b, h);
    const B = b.rootAt(h);
    let P: [number, number] = [0, 0];
    /** Where the second hand holds: short arms take it at the grip itself. */
    const hold = a.build.arm < 0.25 ? 0.01 : 0.06;
    const w = his === 'R' ? 1 : -1;
    const yaw = near(a.value('yaw', t), yawOf(d));
    // The shoulder first, turned to the side of the sword: so the far hand reaches it too.
    const inn = yaw + clamp(0.65 + (0.265 - a.build.arm) * 7, 0.5, 1.15) * w;
    comes(a, b, h, 0.55, 0.06, (gap) => {
      P = [B[0] - d[0] * gap, B[2] - d[2] * gap];
      a.key('alive', t, t + 2, 0).key('yaw', t, h - 2, inn).go(t, h, P, 'inOut');
      plant(a, t, h - t, { at: P, yaw: inn, height: 0.08, wide: 1.15 });
      a.set(t, h - 3, { h: a.build.hip - 0.16, lean: 0.34, hip: 0, twist: 0 }, 'out').set(h - 4, h - 1.5, { lean: 0.08, h: a.build.hip - 0.06 });
      b.set(h - 3, h, { lean: -0.08, h: b.build.hip - 0.03 });
    }, true);
    a.face('effort', t, 0.5);
    b.face('shock', h, 1.2);
    // His arms stay up: he is held at the wrist and at the grip.
    const [p, q0] = [a.headAt(h), b.headAt(h)];
    const beside = mul(b.bones(h).body.r, w);
    const mid: Vec3 = [(p[0] + q0[0]) / 2, Math.min(p[1], q0[1]), (p[2] + q0[2]) / 2];
    const up = norm(add([0, 1, 0], add(mul(beside, 0.35), mul(d, 0.1))));
    const H = (q: number): Vec3 => add(mid, add(mul(beside, 0.13 + 0.38 * Math.min(0.265, a.build.arm)), [0, 0.03 + 0.006 * Math.sin(q * 2.4) * clamp((q - h) / 2, 0, 1), 0]));
    tool.both(h - 5, h - 3, 0);
    b.hand(his, h - 5, h, H, { ease: 'inOut', elbow: [1, 0.1, 0] }).hand(flip(his), h - 4, h + 1, { right: -0.3 * (his === 'R' ? 1 : -1) * b.m, up: 0.5, forward: 0.2 });
    b.key('alive', h - 5, h - 3, 0);
    tool.turn(h - 5, h - 1.5, () => ({ y: up, x: mul(d, -1) }), 'inOut');
    a.hand(G, t + 2, h, (q) => add(b.handAt(q, his), [0, -0.085, 0]), { elbow: [0.7, -0.6, 0.3] });
    tool.seize(a, X, h, h + 13, hold, { reach: 6, elbow: [0.8, -0.3, 0.3] });
    hit.at = add(mid, [0, -0.2, 0]); hit.kind = 'block'; hit.missed = undefined;
    // The hip turns against him. Hands and blade stay on the line between the two, beside the own head and never before the face; the back stays straight.
    const stands = (q: number): Vec3 => { const c = a.bones(q); const p = c.hips; const k = Math.max(0.36, dot(sub(c.headBase, p), d) + a.build.head + 0.16); return add([p[0] + d[0] * k, p[1] + 0.36 * tall(a), p[2] + d[2] * k], mul(beside, 0.05)); };
    a.set(h + 4, h + 8, { h: a.build.hip - 0.1 * Math.min(1, (a.build.arm / 0.265) ** 3), lean: -0.03, neckF: -0.05 }).key('yaw', h + 6, h + 12, yaw + w * 1.0, 'inOut');
    (['front', 'back'] as const).forEach((q, i) => { const e = spot(a, q, P, yaw + w * 0.7, 1.1); a.step(q, h + 5 + i * 3, h + 9 + i * 3, e.at, e.yaw, { heel: e.heel, height: 0.04 }); });
    b.hand(his, h + 4, h + 10, stands, { ease: 'inOut', elbow: [0.8, 0, 0.2] });
    b.set(h + 4, h + 11, { lean: -0.14, h: b.build.hip - 0.05 }).go(h + 5, h + 12, [B[0] + d[0] * 0.14, B[2] + d[2] * 0.14]).key('look', h + 6, h + 9, 0);
    plant(b, h + 6, 6, { at: [B[0] + d[0] * 0.14, B[2] + d[2] * 0.14], first: 'back', height: 0.03 });
    tool.turn(h + 3, h + 10, () => ({ y: norm(add([0, 1, 0], add(mul(d, 0.04), mul(beside, 0.14)))), x: mul(d, -1) }), 'inOut');
    tool.pass(h + 13, X, a, { at: hold, slide: 7, from: h + 15 });
    owns(a, tool);
    a.hand(X, h + 12.99, h + 13, (q) => add(stands(q), [0, hold, 0]), { ease: 'linear' });
    const away = norm(add(d, mul(rightOfDir(d), 0.35 * w)));
    const throwIt: Hit = { frame: h + 13, at: b.bodyAt(h + 13, 0.6), dir: norm(add(away, [0, 0.25, 0])), power: 0.62, kind: 'throw', by: a.name, on: b.name };
    a.hand(G, h + 9, h + 14, (q) => add(b.bodyAt(Math.min(q, h + 14), 0.7), mul(away, -0.12)), { ease: 'in' });
    headsApart(a, b, h - 3, h + 13);
    const r = answerOf('fly').perform(b, a, throwIt, null as never);
    b.stance = 'unarmed';
    hits.push(throwIt, ...(r.hits ?? []));
    a.key('yaw', h + 14, h + 19, near(yaw + w, yawOf(away)));
    return { at: hit.at, free: r.free, end: shows(a, tool, h + 18), hits };
  },
});

/** The hand of a taker that is free, on the side of the weapon first. */
const freeSide = (a: Fighter, h: number, wish: S): S => { const m = inHand(a, h); return m && m.handOn(h) === wish ? flip(wish) : wish; };

defineTake('kicks it out of the hand', {
  words: ['kicks it out of his hand', 'kicks the weapon away', 'kicks the sword away', 'kicks the knife away'],
  // Nobody kicks a long pole out of two hands.
  weapon: (w) => !['shield', 'bow', 'staff', 'spear'].includes(w.as), attack: { distance: 0.95, wind: 13 }, needs: 0.5, time: 8, holds: 26, free: 48, hands: 1, general: true,
  // The foot has to come up to that hand.
  fits: (a, b) => a.build.leg * 2 + a.build.hip * 0.35 > b.build.hip + 0.05,
  perform: (a, b, tool, hit) => {
    const h = hit.frame;
    const hits: Hit[] = [];
    const his = tool.hand;
    const X = freeSide(a, h, tool.hand);
    const kick = moveOf('front kick');
    const t = Math.max(h - 13, a.start);
    const d = dirTo(a, b, h);
    const wrist = add(b.handAt(h, his), add(mul(d, -0.04), [0, -0.035, 0]));
    const done = kick.perform(a, b, t, { hit: h, at: wrist, dir: d, gap: kick.distance, power: 0.7, answer: 'disarmed', missed: false }) ?? {};
    b.cut(h);
    hit.at = wrist; hit.kind = 'kick';
    // Straight up between them, turning. Both look after it.
    const land = h + 26;
    const goal = (q: number) => { const c = a.bones(q).body; const y = norm(add(c.u, mul(c.f, 0.35))); return { at: a.handAt(q, X), y, x: norm(square(c.f, y)) }; };
    tool.both(h - 1, h, 0);
    tool.fly(h, land, goal, { turns: tool.long > 0.6 ? 1 : 2, lift: 1.25, aside: add(mul(a.view, 0.16 + a.build.head + 0.2 * tool.long), mul(d, 0.34 * tool.long)) });
    tool.take(land, X, a, { off: X !== tool.hand && !!inHand(a, h) });
    tool.turn(land - 0.02, land - 0.01, (q) => goal(q), 'linear');
    owns(a, tool);
    const k = (his === 'R' ? 1 : -1) * b.m;
    b.hand(his, h, h + 4, { right: 0.36 * k, up: 0.8 * tall(b), forward: 0.14 }, { ease: 'out' });
    b.set(h, h + 4, { lean: -0.18, twist: -0.25 }, 'out').set(h + 14, h + 22, { lean: 0.02, twist: 0 });
    b.pulse('headPitch', h + 4, -0.5, 5, 12, 7, 'inOut');
    b.face('shock', h + 1, 1.4);
    const p = b.rootAt(h);
    shuffle(b, h + 2, [p[0] + d[0] * 0.3, p[2] + d[2] * 0.3], 11, { yaw: b.value('yaw', h) });
    // He goes up to meet it: low, a leap, one hand high.
    const up = Math.max(done.end ?? h + 11, h + 13);
    const s = (X === 'R' ? 1 : -1) * a.m;
    a.pulse('headPitch', h + 5, -0.45, 5, 12, 6, 'inOut');
    a.set(up - 3, up + 3, { h: a.build.hip - 0.17, lean: 0.12 }, 'out');
    // Before the head and not above it, or the head hides the hand and the sword seems to stand on it.
    a.hand(X, up - 2, land - 1, { right: 0.06 * s, up: 0.72 * tall(a), forward: 0.44 * Math.min(1, a.build.arm / 0.265) }, { ease: 'inOut', elbow: [0.6, -0.4, 0] });
    a.set(up + 3, land, { h: a.build.hip + 0.04, lean: -0.04 }, 'out').set(land, land + 5, { h: a.build.hip - 0.13, lean: 0.1 }, 'in');
    b.stance = 'unarmed';
    const free = staresAtHand(b, h + 27, his);
    return { at: wrist, free, end: shows(a, tool, land + 2), hits };
  },
});

defineTake('strips the stick', {
  words: ['takes the stick', 'twists the stick out of his hand', 'takes his stick'],
  weapon: (w) => !!w.blunt && w.as === 'sword', against: (m) => !!m.with && Math.abs(m.direction[1]) < 0.75 && m.direction[2] < 0.9, attack: { distance: 0.86, wind: 11 }, needs: 0.33, time: 5, holds: 12, free: 40, hands: 2,
  perform: (a, b, tool, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 8, a.start);
    const hits: Hit[] = [];
    const [his, G, X] = [tool.hand, flip(tool.hand), tool.hand];
    // As an attack the stick waits before him, and is led aside sooner.
    const s0 = hit.by === a.name ? h - 8 : h - 6;
    b.cut(s0); a.cut(t);
    close(a, b, h - 2, h + 13);
    const d = dirTo(a, b, h);
    const B = b.rootAt(h);
    const yaw = near(a.value('yaw', t), yawOf(d));
    const side = mul(b.bones(h).body.r, his === 'R' ? 1 : -1);
    comes(a, b, h, 0.86, clamp(0.22 - (0.265 - a.build.arm) * 3.2, 0.01, 0.22), (gap) => {
      const P: [number, number] = [B[0] - d[0] * gap, B[2] - d[2] * gap];
      a.key('alive', t, t + 2, 0); shuffle(a, t, P, h - 1 - t, { yaw, ease: 'out' });
      a.set(t, h, { h: a.build.hip - 0.09, lean: 0.08, hip: 0, twist: 0 }, 'out'); b.key('alive', s0, s0 + 2, 0).set(s0, h, { lean: 0.1 }, 'out');
    });
    // The stick stands still beside them, held in front of his shoulder.
    const low = Math.min(a.shoulder(h, G)[1], b.shoulder(h, his)[1]);
    const c = mul(add(a.rootAt(h), B), 0.5);
    const grip: Vec3 = [c[0] + side[0] * (0.1 + 0.53 * Math.min(0.265, a.build.arm)), low - 0.04, c[2] + side[2] * (0.1 + 0.53 * Math.min(0.265, a.build.arm))];
    const stands = norm(add([0, 1, 0], add(mul(side, 0.2), mul(d, -0.12))));
    b.hand(his, s0, h, grip, { ease: 'inOut', elbow: [0.9, -0.3, 0] });
    tool.turn(s0, h, () => ({ y: stands, x: mul(d, -1) }), 'inOut');
    const near1 = a.build.arm < 0.25 ? 0.1 : 0.17;
    a.hand(G, t, h, (q) => add(b.handAt(q, his), add(mul(stands, 0.1), mul(d, -0.07))), { ease: 'in', elbow: [0.8, -0.6, 0.3] });
    hit.at = add(grip, mul(stands, 0.12)); hit.kind = 'block'; hit.missed = undefined;
    // He grips above that hand, and the forearm pushes against the thumb: it turns out of the fist.
    tool.seize(a, G, h + 4, h + 12, near1, { reach: 4, elbow: [0.8, -0.5, 0.2] });
    a.hand(X, h + 2, h + 8, (q) => add(b.handAt(q, his), add(mul(d, -0.03), [0, -0.09, 0])), { elbow: [0.7, -0.7, 0] });
    tool.turn(h + 4, h + 12, () => ({ y: norm(add(mul(d, 0.3), add(mul(side, 0.3), [0, 0.9, 0]))), x: [0, -1, 0] }));
    b.set(h + 5, h + 12, { sway: 0.16 * (his === 'R' ? 1 : -1), lean: 0.16 });
    b.face('effort', h + 5, 0.4);
    tool.pass(h + 12, G, a, { at: near1, slide: 6, from: h + 13 });
    owns(a, tool);
    headsApart(a, b, h - 2, h + 14);
    const free = staresAtHand(b, h + 13, his);
    b.stance = 'unarmed';
    const p = b.rootAt(h + 12);
    shuffle(b, h + 12, [p[0] + d[0] * 0.5, p[2] + d[2] * 0.5], 12, { yaw: b.value('yaw', h + 12) });
    say(hits, h + 12, tool.at(h + 11.9).at, d, 0.35, 'block', a, b);
    return { at: hit.at, free, end: shows(a, tool, h + 14), hits };
  },
});

defineTake('tugs the staff away', {
  words: ['takes the staff', 'pulls the staff away', 'pulls at the staff', 'takes his staff'],
  // Not a spear: its point would stand beside his body, and that looks as if he were run through.
  weapon: (w) => w.as === 'staff' && !w.gun, against: (m) => !!m.with && m.direction[2] > 0.9, attack: { distance: 1.05, wind: 12 }, needs: 0.33, time: 6, holds: 33, free: 66, hands: 2,
  perform: (a, b, tool, hit) => {
    const h = hit.frame;
    const attack = hit.by === a.name;
    const t = Math.max(h - (attack ? 10 : 8), a.start);
    const s0 = attack ? h - 8 : h - 5;
    const hits: Hit[] = [];
    const [his, G, X] = [tool.hand, flip(tool.hand), tool.hand];
    b.cut(s0); a.cut(t);
    close(a, b, h - 2, h + 30);
    const d = dirTo(a, b, h);
    const B = b.rootAt(h);
    const yaw = near(a.value('yaw', t), yawOf(d));
    const back = b.value('yaw', h);
    let gap = 1.05;
    const high = Math.min(a.build.hip + a.build.torso * 0.6, b.build.hip + b.build.torso * 0.6) - 0.08;
    /** Who is much taller goes down to the height at which both can pull. */
    const bends = (f: Fighter) => clamp(f.build.hip + f.build.shoulder - 0.12 - high - 0.3, 0, 0.3);
    comes(a, b, h, gap, 0.42 * Math.min(1, Math.min(a.build.arm, b.build.arm) / 0.265) ** 1.6, (g) => {
      gap = g;
      a.key('alive', t, t + 2, 0); b.key('alive', s0, s0 + 2, 0);
      shuffle(a, t, [B[0] - d[0] * g, B[2] - d[2] * g], h - 1 - t, { yaw, ease: 'out' });
      a.set(t, h, { h: a.build.hip - 0.12 - bends(a), lean: 0.05, hip: 0, twist: 0 }, 'out'); b.set(s0, h, { lean: 0.05, hip: 0, twist: 0, h: b.build.hip - 0.1 - bends(b) }, 'out');
    });
    // The pole lies along the line between them, beside both, so that the viewer sees its whole length. Four hands are on it.
    const w = his === 'R' ? 1 : -1;
    const right = b.bones(h).body.r;
    const beside = dot(right, [d[2], 0, -d[0]]) * w > 0 ? 1 : -1;
    const small = Math.min(1, Math.min(a.build.arm, b.build.arm) / 0.265);
    /** Metres that it has moved to the other one (more than 0) or to him who takes it. */
    const pull = (q: number) => 0.1 * small ** 4 * (Math.sin(clamp((q - h - 2) / 8, 0, 1) * Math.PI) - Math.sin(clamp((q - h - 9) / 9, 0, 1) * Math.PI));
    /** From frame 17 on he turns, and the other one has to run round him. */
    // Half a turn round the far side: they change places, and he falls into the open.
    const round = dot([d[2], 0, -d[0]], a.view) >= 0 ? -1 : 1;
    const turn = (q: number) => 2.75 * smooth((q - h - 17) / 17) * round;
    const A0: Vec3 = [B[0] - d[0] * gap, 0, B[2] - d[2] * gap];
    const dir = (q: number): Vec3 => { const g = yawOf(d) + turn(q); return [Math.sin(g), 0, Math.cos(g)]; };
    const wide = 0.1 + Math.max(a.build.waist, b.build.waist) * 0.68;
    /** The place of his grip, and the way of the pole from there: to the one who takes it. */
    const grip = (q: number): Vec3 => { const e = dir(q); const l = mul([e[2], 0, -e[0]], beside * wide); const k = gap - 0.2 * small + pull(q); return [A0[0] + e[0] * k + l[0], a.actor.groundAt(A0[0], A0[2]) + high, A0[2] + e[2] * k + l[2]]; };
    const y = (q: number): Vec3 => { const e = dir(q); return norm([-e[0], 0.07 + 0.05 * Math.sin((q - h) * 0.5) * clamp((q - h) / 5, 0, 1), -e[2]]); };
    b.hand(his, s0, h, grip, { ease: 'inOut', elbow: [0.8, -0.6, -0.2] }).hand(flip(his), s0, h, (q) => add(grip(q), mul(y(q), 0.2 * small)), { ease: 'inOut', elbow: [0.8, -0.6, 0] });
    tool.both(s0, s0 + 2, 0);
    tool.turn(s0, h, (q) => ({ y: y(q), x: [0, 1, 0] }), 'inOut');
    const [first, second] = [gap - 0.2 * small - 0.32 * small, gap - 0.2 * small - 0.12 * small];
    tool.seize(a, X, h, h + 33, first, { reach: 5, elbow: [0.8, -0.7, 0] });
    tool.seize(a, G, h, h + 33, second, { reach: 5, elbow: [0.8, -0.7, 0] });
    hit.at = add(grip(h), mul(y(h), first)); hit.kind = 'block'; hit.missed = undefined;
    a.key('yaw', t, h - 1, yaw - 0.45 * beside);
    for (const [f, k] of [[a, 1], [b, -1]] as const) {
      f.face('effort', h + 1, 0.5);
      // Each pulls once, with his whole weight.
      f.set(h + 2, h + 6, { lean: 0.05 + 0.18 * k }).set(h + 9, h + 13, { lean: 0.05 - 0.22 * k }).set(h + 16, h + 19, { lean: 0.02 });
    }
    say(hits, h + 13, grip(h + 13), mul(d, -1), 0.3, 'block', a, b);
    // The spin: he on the spot, the other one on a wide circle, faster than his legs.
    a.key('yaw', h + 17, h + 17.01, (q) => yaw - 0.45 * beside + turn(q), 'linear');
    for (let i = 0; i < 5; i++) { const q = i % 2 ? 'front' as const : 'back' as const; const at = h + 17 + i * 3.4; const e = spot(a, q, [A0[0], A0[2]], yaw - 0.45 * beside + turn(at + 4), 1.05); a.step(q, at, at + 3.2, e.at, e.yaw, { height: 0.03 }); }
    const ring = (q: number): [number, number] => { const e = dir(q); return [A0[0] + e[0] * gap, A0[2] + e[2] * gap]; };
    b.go(h + 17, h + 17.01, ring, 'linear').key('yaw', h + 17, h + 17.01, (q) => back + turn(q), 'linear');
    for (let i = 0; i < 6; i++) { const q = i % 2 ? 'front' as const : 'back' as const; const at = h + 15.5 + i * 2.8; const e = spot(b, q, ring(at + 5), back + turn(at + 5), 1.1); b.step(q, at, at + 5, e.at, e.yaw, { height: 0.07 }); }
    b.face('shock', h + 19, 1);
    headsApart(a, b, h - 2, h + 33);
    // His fingers open.
    tool.pass(h + 33, X, a, { at: first, slide: 11, from: h + 35 });
    owns(a, tool);
    const e = dir(h + 33);
    const thrown: Hit = { frame: h + 33, at: b.bodyAt(h + 33, 0.5), dir: e, power: 0.6, kind: 'throw', by: a.name, on: b.name };
    const r = answerOf('down').perform(b, a, thrown, null as never);
    b.stance = 'unarmed';
    hits.push(thrown, ...(r.hits ?? []));
    return { at: hit.at, free: r.free, end: shows(a, tool, h + 37), hits };
  },
});
