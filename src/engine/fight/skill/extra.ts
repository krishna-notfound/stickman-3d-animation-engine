/** Answers and quiet moments that only make sense when somebody has a level: blows that go wide, force that is led past, a fist that stops, a hand that is given. */
import { add, mul, norm, rightOf, sub, type Vec3 } from '../../math.ts';
import { defineAct, defineAnswer } from '../moves.ts';
import type { Fighter, Half } from '../rig.ts';
import { flat, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { circle, plant, shuffle } from '../steps.ts';
import { dirTo, rightOfDir } from '../strikes.ts';

const HALVES: Half[] = ['front', 'back'];
const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));

defineAnswer('wide', { avoids: true, time: 99, words: ['it goes wide', 'is missed'], meet: (b, _a, at, d) => add(at, add(mul(rightOfDir(flat(d)), (b.build.head + 0.13) * -b.m), [0, 0.03, 0])), perform: (b, _a, hit) => {
  // Nobody had to do anything: only the head follows the fist.
  const h = hit.frame;
  b.pulse('headYaw', h - 1, 0.35, 3, 4, 8).pulse('lean', h - 2, -0.05, 3, 1, 7);
  return { free: Math.max(b.free, h + 2) };
} });
defineAnswer('short', { avoids: true, time: 99, words: ['too short', 'does not reach'], meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.2)), perform: (b, _a, hit) => {
  const h = hit.frame;
  b.pulse('neckF', h - 2, -0.1, 3, 2, 8).pulse('lean', h - 2, -0.04, 3, 2, 8);
  return { free: Math.max(b.free, h + 2) };
} });
/** Which side goes in front, so that the viewer sees the chest and not the back: they have changed places. */
const shown = (f: Fighter, yaw: number): 'L' | 'R' => { const r = rightOf(yaw); return r[0] * f.view[0] + r[2] * f.view[2] >= -0.2 ? 'L' : 'R'; };
defineAnswer('leads past', { avoids: true, holdsBoth: true, time: 5, needs: 0.48, words: ['uses his force', 'redirects', 'lets him run past'], against: (m) => !m.holds && !m.with && m.zone !== 'legs' && Math.abs(m.direction[0]) < 0.6 && m.power >= 0.5, perform: (b, a, hit, _m, size = 1) => {
  // A quarter turn out of the way, a hand on his back, and he goes on where he wanted to go.
  const h = hit.frame; const t = Math.max(h - 7, b.start);
  const p = b.rootAt(h); const d = flat(hit.dir); const w = dirTo(a, b, h);
  const R = rightOfDir(w); const s = Math.sign(R[0] * b.view[0] + R[2] * b.view[2]) || 1;
  b.cut(t);
  const to: [number, number] = [p[0] + R[0] * 0.52 * s - w[0] * 0.04, p[2] + R[2] * 0.52 * s - w[2] * 0.04];
  const yaw = b.value('yaw', t);
  shuffle(b, t, to, h - t, { yaw: near(yaw, yawOf(mul(R, -s))), ease: 'out' });
  b.set(t, h, { lean: 0.04 * size, h: b.build.hip - 0.05 * size, hip: 0, twist: 0, alive: 0 });
  // He falls into the empty place: past the other one, three steps, bent forward.
  const q = a.rootAt(h); const go = Math.max(1.15, Math.hypot(p[0] - q[0], p[2] - q[2]) + 0.95); const T = 17;
  a.cut(h + 1);
  const end: [number, number] = [q[0] + w[0] * go - R[0] * 0.12 * s, q[2] + w[2] * go - R[2] * 0.12 * s];
  a.go(h + 1, h + 1 + T, end, (u) => u * (1.7 - 0.7 * u));
  a.set(h + 1, h + 6, { lean: 0.62, h: a.build.hip - 0.12, sway: 0, twist: 0, hip: 0, look: 0, alive: 0, neckF: -0.2 }, 'out');
  const y = a.value('yaw', h);
  for (let i = 0; i < 3; i++) {
    const k: Half = i % 2 ? 'front' : 'back'; const u = Math.min(1, (i + 1.5) / 3); const v = u * (1.7 - 0.7 * u);
    const x = (a.side(k) === 'R' ? 1 : -1) * 0.09;
    a.step(k, h + 1 + i * 5.5, h + 6.5 + i * 5.5, [q[0] + (end[0] - q[0]) * v + w[0] * 0.08 - Math.cos(y) * x, q[2] + (end[1] - q[2]) * v + w[2] * 0.08 + Math.sin(y) * x], y, { height: 0.08, heel: 0.2 });
  }
  HALVES.forEach((k, i) => a.hand(k, h + 1, h + 6 + i * 2, { right: i ? 0.42 : -0.42, up: 0.5, forward: 0.3 }, { ease: 'out' }));
  // The palm goes along on his shoulder blade for as long as the arm reaches.
  const back = (f: number): Vec3 => { const c = a.bones(f); return add(add(c.hips, mul(c.trunk.u, a.build.torso * 0.72)), mul(R, s * (a.build.chest + 0.03))); };
  const side = b.side('front') === (s > 0 ? 'R' : 'L') ? 'front' : 'back';
  b.hand(side, h - 5, h + 2, back, { elbow: [0.6, -0.4, 0.3] }).hand(side, h + 6, h + 13, { right: side === 'front' ? -0.2 : 0.2, up: 0.2, forward: 0.3 });
  a.face('shock', h + 2, 1).face('angry', h + 20, 0);
  // Then he has to turn round.
  const back2 = h + 1 + T; const turns = near(y, yawOf(mul(w, -1)));
  a.turnLead(back2, shown(a, turns)); guard(a, back2, back2 + 11);
  a.key('yaw', back2 + 1, back2 + 12, turns).key('look', back2, back2 + 5, 1);
  plant(a, back2 + 1, 11, { at: end, yaw: turns });
  const face = near(b.value('yaw', h), yawOf(w));
  b.turnLead(h + 6, shown(b, face)); guard(b, h + 6, h + 15);
  b.key('yaw', h + 5, h + 13, face);
  // And back over the line, or from now on one of them hides the other from the viewer, or shows him only the back of his head.
  const home: [number, number] = [p[0] - R[0] * 0.3 * s, p[2] - R[2] * 0.3 * s];
  b.go(h + 6, h + 14, home); plant(b, h + 6, 8, { at: home, yaw: face });
  return { free: h + 20, end: back2 + 13 };
} });
defineAnswer('spared', { avoids: true, holdsBoth: true, time: 99, words: ['is spared', 'it stops before the face'], meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.07)), perform: (b, a, hit) => {
  // The fist stands still a finger before the skin. Only then he understands.
  const h = hit.frame;
  b.cut(h - 3);
  b.set(h - 3, h + 1, { lean: -0.1, neckF: -0.12, alive: 0 }, 'out');
  b.face('shock', h - 2, 1.2).face('neutral', h + 44, 0);
  const s = nearHand(a, h, hit.at);
  a.cut(h + 0.5);
  a.hand(s, h, h + 1, hit.at).hand(s, h + 26, h + 38, { right: s === 'front' ? -0.2 : 0.2, up: 0.02, forward: 0.08 });
  a.set(h + 26, h + 38, { lean: 0, twist: 0, h: a.build.hip - 0.01, alive: 0.2 });
  for (const k of HALVES) b.hand(k, h + 22, h + 36, { right: k === 'front' ? -0.2 : 0.2, up: 0.02, forward: 0.08 });
  b.set(h + 22, h + 36, { lean: 0.03, neckF: 0.05, h: b.build.hip - 0.02 });
  plant(a, h + 27, 11, { wide: 0.8 });
  return { free: h + 40, end: h + 40 };
} });
const nearHand = (a: Fighter, t: number, at: Vec3): Half => { const far = (h: Half) => { const v = sub(a.handAt(t, h), at); return v[0] * v[0] + v[1] * v[1] + v[2] * v[2]; }; return far('front') < far('back') ? 'front' : 'back'; };
defineAnswer('struck down', { down: true, words: ['is struck down', 'falls and stays'], perform: (b, a, hit) => {
  // Nothing at first. Then the strength leaves him, from the knees up, and he lies down without a sound.
  const t = hit.frame; const d = dirTo(a, b, t);
  b.cut(t);
  b.face('shock', t, 0.8).face('neutral', t + 16, 0).face('asleep', t + 34, 0);
  b.set(t, t + 4, { lean: 0.16, neckF: 0.12, sway: 0.05, alive: 0, look: 0.6 }, 'out');
  for (const k of HALVES) b.hand(k, t + 2, t + 14, { right: k === 'front' ? -0.17 : 0.17, up: 0.0, forward: 0.06 });
  const down = t + 16; const P = b.rootAt(t); const yaw = b.value('yaw', t); const L = b.build.leg;
  b.set(down, down + 11, { h: L * 1.03, lean: 0.1, hip: 0, twist: 0, look: 0 }, 'in');
  HALVES.forEach((k) => { const x = (b.side(k) === 'R' ? 1 : -1) * 0.1; const q: Vec3 = [P[0] - Math.cos(yaw) * x - Math.sin(yaw) * L * 0.8, 0, P[2] + Math.sin(yaw) * x - Math.cos(yaw) * L * 0.8]; b.foot(k, down + 1, down + 11, { p: [q[0], b.actor.groundAt(q[0], q[2]) + 0.03, q[2]], d: norm([-Math.sin(yaw), -0.12, -Math.cos(yaw)]), g: 0 }, { ease: 'in', knee: [0.1, -0.4, 1] }); });
  const go = down + 20;
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  b.set(go - 9, go, { neckF: 0.4, headPitch: 0.3, lean: 0.22 });
  b.key('flip', go, go + 13, Math.PI / 2, 'in').key('h', go, go + 13, 0.12, 'in').go(go, go + 13, [P[0] + f[0] * 0.2, P[2] + f[2] * 0.2], 'in').set(go, go + 11, { lean: 0, neckF: 0, headPitch: 0 });
  HALVES.forEach((k, i) => { b.hand(k, go + 3, go + 14 + i, { right: k === 'front' ? -0.34 : 0.26, up: k === 'front' ? 0.62 : 0.06, forward: 0.09 }, { ease: 'in' }); b.foot(k, go + 2, go + 14, b.legAt(k, 0.12, -0.66, 0.03, [0.35, -1, 0.35]), { knee: [0.5, 0, -0.2] }); });
  b.down = true; void d;
  return { free: go + 24, hits: [{ frame: go + 13, at: add(b.rootAt(go + 13), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.25, kind: 'fall', on: b.name, by: hit.by }] };
} });

defineAct('bows', { words: ['bow', 'bows to him', 'shows respect'], perform: (f, _o, t) => {
  f.set(t, t + 8, { hip: 0, twist: 0, lean: 0, h: f.build.hip - 0.005, alive: 0 });
  plant(f, t, 9, { wide: 0.7 });
  // One fist in the other palm before the chest.
  for (const k of HALVES) f.hand(k, t, t + 9, { right: k === 'front' ? -0.03 : 0.03, up: 0.36, forward: 0.27 }, { elbow: [1, -0.2, 0] });
  f.pulse('lean', t + 11, 0.42, 9, 9, 11, 'inOut').pulse('headPitch', t + 11, 0.3, 9, 9, 11, 'inOut');
  for (const k of HALVES) f.hand(k, t + 38, t + 48, { right: k === 'front' ? -0.2 : 0.2, up: 0.0, forward: 0.06 });
  f.face('neutral', t + 2, 0);
  return t + 46;
} });
defineAct('steps round', { words: ['takes the angle', 'leaves the line'], perform: (f, o, t) => {
  // Out of his line with two quick steps, to the side on which the viewer still sees both faces.
  const p = f.rootAt(t); const c = o.rootAt(t); const deep = (x: number) => { const q = Math.atan2(p[0] - c[0], p[2] - c[2]) + x; return Math.abs(Math.sin(q) * f.view[0] + Math.cos(q) * f.view[2]); };
  const a = deep(0.55) <= deep(-0.55) ? 0.55 : -0.55; return circle(f, t, a, { frames: 11 });
} });
defineAct('stands still', { words: ['is still', 'nothing moves'], perform: (f, _o, t, n) => { f.key('alive', t, t + 5, 0.1); return t + (n ? n * 30 : 24); } });
defineAct('looks aside', { words: ['looks away', 'is distracted'], perform: (f, _o, t) => { f.pulse('headYaw', t, 1.0, 5, 12, 8, 'inOut').pulse('headPitch', t, -0.08, 5, 12, 8, 'inOut'); return t + 20; } });
defineAct('opens the guard', { words: ['drops the guard', 'invites'], perform: (f, _o, t) => { f.nudge('front', t, [-0.1, -0.34, -0.12], 7, 14, 12).pulse('headPitch', t + 4, -0.12, 6, 10, 9, 'inOut').pulse('shiftF', t + 3, -0.05, 8, 12, 6, 'inOut'); return t + 18; } });
defineAct('studies him', { words: ['understands', 'narrows the eyes', 'reads him'], perform: (f, _o, t) => { f.key('alive', t, t + 4, 0.05).pulse('neckF', t + 3, 0.12, 9, 16, 9, 'inOut').pulse('headPitch', t + 3, 0.1, 9, 16, 9, 'inOut'); f.face('curious', t + 2, 0).face('sharp', t + 14, 0); return t + 32; } });
