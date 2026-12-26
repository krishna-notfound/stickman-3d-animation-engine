/** Karate: a long low stance, one fist at the hip, nothing moves. Then one blow that ends it, and stillness after it. */
import { handOf, OUCH, snapHead } from '../answers.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type Hit, type MoveCall, type Performed } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { flat } from '../space.ts';
import { defineStance } from '../stances.ts';
import { facing, plant, shuffle } from '../steps.ts';
import { dirTo, headSpot, punch, rightOfDir } from '../strikes.ts';
import { defineArt } from '../skill/arts.ts';
import { add, ahead, clear, gait, guard, HALVES, mul, reachable, sideOf, trunkSpot } from './kit.ts';

defineStance('karate', {
  front: [-0.07, 0.33, 0, 0], back: [0.09, -0.37, 0.75, 0], low: 0.17, turn: 0.7, lean: 0.0, twist: 0.05,
  hands: { front: [-0.06, 0.36, 0.45], back: [0.17, 0.08, -0.03] }, elbows: { front: [0.2, -1, 0], back: [0.25, 0.1, -1] }, alive: 0.08,
  // The feet glide, the head stays on one line.
  goes: gait({ length: 0.5, lift: 0.012 }),
});
defineStyle('karate', { stance: 'karate' });

type Perform = (a: Fighter, b: Fighter, t: number, c: MoveCall) => Performed | void;
/** The other fist goes back to the hip on the same frame: what one hand gives, the other one takes. */
const pull = (go: Perform, still: number): Perform => (a, b, t, c) => {
  const r = go(a, b, t, c);
  a.hand('front', c.hit - 3, c.hit, { right: -0.17, up: 0.09, forward: -0.03 }, { ease: 'in', elbow: [0.25, 0.1, -1] });
  // Nothing moves any more.
  a.pulse('squash', c.hit, 0.012, 1, 1, still * 0.5);
  return { ...r, end: clear(a, b, c, r?.end ?? c.hit + still) };
};
defineMove('reverse punch', {
  styles: ['karate'], words: ['gyaku zuki', 'karate punch', 'punch from the hip'], needs: 0.17, distance: 0.95, frames: { wind: 10, recover: 20 }, zone: 'body', direction: [0, 0.05, 1], power: 0.8, kind: 'punch', part: 'end',
  answers: { hit: ['flinch', 'fold', 'slides back', 'fly'], avoid: ['karate block', 'back', 'sidestep', 'block', 'parry'] },
  contact: (a, b, h) => reachable(a, b, h, trunkSpot(b, h, dirTo(a, b, h), 0.62), 'hand', { hop: -0.2 }),
  perform: pull(punch({ hand: 'back', strike: 2.4, hold: 11, wind: { hip: -1.0, twist: -0.2, lean: -0.02, h: -0.19, shiftF: -0.08 }, land: { hip: 0.28, twist: 0.32, lean: 0.03, h: -0.22, shiftF: 0.15 }, load: [0.17, 0.09, -0.08], elbow: [0.25, -0.1, -1], drive: 0.1, through: [0, 0, 0.03], lunge: { wide: 1.2, close: 5 } }), 11),
});
defineMove('knife hand', {
  styles: ['karate'], words: ['shuto', 'hand blade', 'karate chop', 'chop'], needs: 0.25, distance: 0.8, frames: { wind: 13, recover: 14 }, zone: 'head', direction: [-0.45, -0.75, 0.45], power: 0.65, kind: 'punch',
  answers: { hit: ['snap', 'knees', 'down'], avoid: ['karate block', 'lean', 'back', 'block', 'duck'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0.7 * a.m, 0.62), 'hand', { side: 0.6 * a.m }),
  perform: pull(punch({ hand: 'back', strike: 3.4, hold: 6, wind: { hip: -1.05, twist: -0.4, lean: -0.08, h: -0.1, sway: 0.06 }, land: { hip: 0.1, twist: 0.5, lean: 0.12, h: -0.2, shiftF: 0.08 }, load: [0.3, 0.78, -0.02], elbow: [1, 0.3, -0.4], by: [0.22, 0.2, -0.12], drive: 0.1, through: [-0.05, -0.05, 0.02] }), 6),
});
/** The fist stops a finger before the face. He could have. */
defineMove('stops the fist', {
  styles: ['karate', 'wing chun'], words: ['stops before the face', 'pulls the punch', 'sun dome'], needs: 0.67, distance: 0.95, frames: { wind: 10, recover: 34 }, zone: 'head', direction: [0, 0, 1], power: 0.3, kind: 'punch', part: 'end', often: 0, asWritten: true,
  answers: { hit: ['stares at the fist'], avoid: [] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0, 0.3, 0.065), 'hand', { off: 0.07 }),
  // Nothing touches, so nothing sparks; but he does not reach past him either.
  misses: () => true,
  perform: (a, b, t, c) => halt(a, b, t, { ...c, missed: false }),
});
const halt = pull(punch({ hand: 'back', strike: 2.2, hold: 24, wind: { hip: -1.0, twist: -0.2, lean: -0.02, h: -0.19, shiftF: -0.08 }, land: { hip: 0.28, twist: 0.32, lean: 0.06, h: -0.2, shiftF: 0.12 }, load: [0.17, 0.09, -0.08], elbow: [0.25, -0.2, -1], drive: 0.1, through: [0, 0, 0], lunge: { wide: 1.2, close: 5 } }), 20);
/** The wind of the blow is all that arrives. He sees it, he understands it, and his knees know it before he does. */
defineAnswer('stares at the fist', { words: ['stares at it', 'understands'], perform: (b, _a, hit) => {
  const t = hit.frame;
  b.cut(t);
  b.face('shock', t, 1.6).face('worried', t + 16, 0.6);
  b.set(t, t + 3, { lean: -0.2, neckF: -0.12, twist: 0, h: b.build.hip - 0.02, alive: 0 }, 'out').pulse('headPitch', t, -0.12, 2, 2, 12);
  for (const h of HALVES) b.hand(h, t + 1, t + 6, { right: sideOf(h) * 0.24, up: 0.3, forward: 0.2 }, { ease: 'out' }).hand(h, t + 18, t + 28, { right: sideOf(h) * 0.19, up: 0.02, forward: 0.06 });
  // A shiver from the knees up.
  for (let i = 0; i < 6; i++) b.pulse('h', t + 14 + i * 3, i % 2 ? 0.006 : -0.022, 1.5, 0, 1.5, 'inOut').pulse('shiftR', t + 14 + i * 3, i % 2 ? 0.012 : -0.012, 1.5, 0, 1.5, 'inOut');
  shuffle(b, t + 26, ahead(b.rootAt(t + 26), flat(hit.dir), 0.3), 10, { yaw: b.value('yaw', t) });
  guard(b, t + 32, t + 44);
  return { free: t + 42, open: t + 12 };
} });

/** One forearm sweeps the blow away, up or down, and the other fist waits at the hip for its turn. */
defineAnswer('karate block', {
  avoids: true, own: true, kind: 'block', words: ['rising block', 'low block', 'age uke', 'gedan barai', 'sweeps it away'], needs: 0.25, time: 5,
  against: (m) => (m.kind === 'punch' || m.kind === 'kick') && !m.holds && m.power < 0.95,
  meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.13)),
  perform: (b, a, hit, move) => {
    const h = hit.frame;
    const t = Math.max(h - 6, b.start);
    b.cut(t);
    const d = flat(hit.dir);
    const high = hit.at[1] > b.shoulder(h, 'front')[1] - 0.12;
    const R = mul(rightOfDir(d), -b.m);
    b.set(t, h, { hip: -0.45, twist: 0.05, lean: 0, h: b.build.hip - 0.2, alive: 0 }, 'out');
    // Up from below the elbow, or down from the shoulder; the middle of the forearm meets it.
    b.hand('front', t, h - 2.5, high ? { right: 0.02, up: 0.2, forward: 0.2 } : { right: 0.06, up: 0.6, forward: 0.16 }, { ease: 'out', elbow: high ? [0.8, -0.8, 0] : [1, 0, 0] });
    b.hand('front', h - 2.5, h, add(hit.at, high ? add(mul(R, 0.1), [0, 0.1, 0]) : add(mul(R, -0.06), [0, -0.02, 0])), { ease: 'in', elbow: high ? [1, -0.5, 0.2] : [0.7, 0.2, 0] });
    const past = high ? { right: -0.02, up: 0.84, forward: 0.42 } : { right: -0.24, up: 0.12, forward: 0.38 };
    b.hand('front', h, h + 4, past, { ease: 'out', elbow: high ? [1, -0.4, 0.2] : [0.7, 0.2, 0] });
    b.hand('back', t, h, { right: 0.17, up: 0.09, forward: -0.05 }, { ease: 'in', elbow: [0.25, 0.1, -1] });
    // The arm of the other one goes where it is sent.
    if (move.kind === 'punch') { const k = handOf(a, h, hit.at); a.hand(k, h, h + 4, add(hit.at, high ? add([0, 0.24, 0], mul(d, 0.02)) : add(mul(R, -0.2), [0, -0.14, 0])), { ease: 'out' }); a.pulse('lean', h, 0.1, 3, 2, 8); }
    b.go(t, h + 5, ahead(b.rootAt(t), d, 0.05), 'out');
    plant(b, t, 7, { at: ahead(b.rootAt(t), d, 0.05), yaw: b.value('yaw', t), height: 0.012 });
    b.face('effort', h - 2, 0.3).face('angry', h + 10, 0);
    guard(b, h + 9, h + 17);
    return { free: h + 7 };
  },
});
/** Struck so hard that both feet slide back over the ground, and still he does not fall. */
defineAnswer('slides back', { words: ['slides away', 'is pushed back', 'skids back'], perform: (b, a, hit) => {
  const t = hit.frame;
  b.cut(t);
  const d = flat(add(mul(flat(hit.dir), 0.4), dirTo(a, b, t)));
  const D = 0.75 + 0.95 * hit.power;
  const F = Math.round(13 + 9 * hit.power);
  const P = b.rootAt(t);
  const yaw = b.value('yaw', t);
  const at = (f: number) => { const u = Math.min(1, Math.max(0, (f - t) / F)); return D * (1 - (1 - u) ** 2.4); };
  b.go(t, t + 0.01, (f) => ahead(P, d, at(f)), 'linear');
  const high = hit.at[1] > b.shoulder(t, 'front')[1];
  if (high) snapHead(b, t, hit.dir, 0.9, 3);
  b.set(t, t + 3, { lean: high ? -0.1 : 0.72, neckF: high ? 0 : 0.25, hip: -0.1, twist: 0, h: b.build.hip - 0.18, shiftF: -0.1, alive: 0, look: 0.4 }, 'out').set(t + F * 0.4, t + F, { lean: 0.42, h: b.build.hip - 0.22, shiftF: 0.02, look: 1 });
  // Both feet stay on the ground, wide, and are dragged along.
  for (const h of HALVES) {
    const k = h === 'front' ? 0.26 : -0.24;
    const s = (b.side(h) === 'R' ? 1 : -1) * 0.13;
    const f0 = [Math.sin(yaw), Math.cos(yaw)];
    const y = yaw - (h === 'back' ? 0.8 : 0.1) * b.m;
    b.foot(h, t, t + 4, (f) => { const q = ahead(P, d, at(f)); return b.stand(q[0] + f0[0] * k - Math.cos(yaw) * s, q[1] + f0[1] * k + Math.sin(yaw) * s, y, 0); }, { ease: 'out' });
  }
  for (const h of HALVES) b.hand(h, t, t + 4, high ? { right: sideOf(h) * 0.4, up: 0.5, forward: 0.2 } : { right: sideOf(h) * 0.12, up: 0.2, forward: 0.42 }, { ease: 'out' }).hand(h, t + F * 0.5, t + F, { right: sideOf(h) * 0.34, up: 0.26, forward: 0.28 });
  b.face(high ? OUCH : 'shock', t, 1.5).face('effort', t + F * 0.5, 0.4).face('angry', t + F + 14, 0);
  const end = t + F;
  const q = ahead(P, d, D);
  const stay = HALVES.map((h) => b.footAt(h, end));
  HALVES.forEach((h, i) => b.foot(h, end, end + 0.01, { ...stay[i] }, { ease: 'linear' }));
  b.pulse('squash', end + 2, -0.03, 4, 0, 8, 'inOut');
  guard(b, end + 7, end + 19);
  plant(b, end + 8, 11, { at: q, yaw: b.value('yaw', end) });
  b.key('yaw', end + 8, end + 18, facing(b, end));
  const dust: Hit[] = [{ frame: t + 3, at: add(b.rootAt(t + 3), [0, 0.03, 0]), dir: d, power: 0.2 + 0.2 * hit.power, kind: 'step', by: hit.by, on: b.name }];
  return { free: end + 14, open: t + 12, hits: dust };
} });

/** A plain bow, twenty degrees, and the eyes stay on the other one. */
defineAct('formal bow', { words: ['bows before the fight', 'rei'], perform: (f, _o, t) => {
  f.set(t, t + 8, { lean: 0, hip: 0, twist: 0, h: f.build.hip, alive: 0, shiftF: 0 });
  plant(f, t, 8, { wide: 0.32 });
  for (const h of HALVES) f.hand(h, t, t + 8, { right: sideOf(h) * 0.18, up: -0.05, forward: 0.03 }, { elbow: [0.4, -0.2, -1] });
  f.set(t + 9, t + 16, { lean: 0.42, headPitch: 0.1 }).set(t + 21, t + 28, { lean: 0, headPitch: 0 });
  f.face('neutral', t + 2, 0);
  guard(f, t + 30, t + 40);
  plant(f, t + 30, 10);
  f.face('angry', t + 34, 0.2);
  return t + 40;
} });
/** Breathes out, sinks into the stance, both forearms cross and the fists snap to their places. */
defineAct('takes the stance', { words: ['settles', 'kamae', 'gets ready'], perform: (f, _o, t) => {
  f.set(t, t + 8, { h: f.build.hip - 0.03, lean: 0, hip: -0.2, twist: 0, alive: 0 });
  for (const h of HALVES) f.hand(h, t, t + 9, { right: -sideOf(h) * 0.06, up: 0.56, forward: 0.26 }, { elbow: [1, -0.4, 0] });
  plant(f, t + 4, 12);
  guard(f, t + 13, t + 17);
  f.pulse('squash', t + 17, -0.02, 2, 1, 6);
  f.face('effort', t + 14, 0.6).face('angry', t + 24, 0);
  return t + 28;
} });

defineArt('karate', {
  words: ['karateka', 'shotokan', 'kyokushin'],
  about: 'Nothing moves. Then one long low lunge, one blow, and stillness again',
  stance: 'karate', keepsHands: true,
  moves: { 'reverse punch': 3, 'front kick': 1.8, 'knife hand': 1.2, 'side kick': 1, sweep: 0.6, elbow: 0.4, 'crane kick': 0.3 },
  answers: { 'karate block': 3, back: 1.2, sidestep: 1, block: 0.6 },
  combos: [['front kick', 'reverse punch'], ['reverse punch', 'knife hand'], ['sweep', 'reverse punch'], ['front kick', 'side kick']],
  finishes: ['reverse punch', 'crane kick', 'side kick', 'knife hand'],
  distance: 1.65, rest: [24, 44], circles: 0.1,
  acts: { opens: ['formal bow', 'takes the stance'], between: ['waits', 'takes the stance'], teases: ['waits'], wins: ['takes the stance', 'formal bow'] },
  // Straight lines, both his and those he expects.
  weak: { near: 1.25, throw: 1.3, 'cup strike': 1.4, legs: 0.9, punch: 0.85 },
});
