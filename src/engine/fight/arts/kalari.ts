/**
 * Kalaripayattu, the art of Kerala: the lowest and the highest of all. Stances after animals, deep and wide, smooth without any
 * bounce; then a leap straight out of the lowest one, higher than the head of the other one.
 */
import { add, clamp, dot, len, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { G } from '../falls.ts';
import { arc } from '../leaps.ts';
import { defineAct, defineAnswer, defineMove } from '../moves.ts';
import type { Fighter, FootAt, Half } from '../rig.ts';
import { defineArt } from '../skill/arts.ts';
import { flat, yawOf } from '../space.ts';
import { defineStance, guard, standing, stanceOf } from '../stances.ts';
import { facing, plant, spot } from '../steps.ts';
import { bodySpot, dirTo, headSpot, punch, rightOfDir } from '../strikes.ts';
import { armShort, footing, ground, HALVES, near, quiet, reachable, reached, share, shoulderHigh, side, UP } from './indian.ts';

// Hands: [right, up, forward] of the hips along the leaning trunk. Feet: [right, forward, turn out, heel up].
/** Ready: half a lion, one paw out and the other one beside the ear, so that every animal can come out of it. */
defineStance('kalari', { front: [-0.08, 0.42, 0.1, 0], back: [0.12, -0.34, 1.2, 0], low: 0.27, turn: 0.6, lean: 0.06, twist: 0.1, hands: { front: [-0.08, 0.42, 0.48], back: [0.26, 0.6, -0.12] }, elbows: { front: [0.4, -0.9, 0], back: [1, -0.1, -0.8] }, alive: 0.25 });
/** Gaja, the elephant: heavy and broad. The front arm is the trunk, lifted before the face, the other one an ear. */
defineStance('kalari elephant', { front: [-0.2, 0.28, -0.35, 0], back: [0.22, -0.26, 0.75, 0], low: 0.27, turn: 0.2, lean: 0.42, twist: 0, hands: { front: [-0.02, 0.74, 0.36], back: [0.24, 0.62, -0.02] }, elbows: { front: [0.1, -1, 0.1], back: [0.7, 0.7, -0.9] }, alive: 0.2 });
/** Simha, the lion: the weight on the back leg, one paw out, the other one raised behind the head. */
defineStance('kalari lion', { front: [-0.08, 0.5, 0.05, 0], back: [0.12, -0.34, 1.3, 0], low: 0.33, turn: 0.75, lean: -0.08, twist: 0.1, hands: { front: [-0.08, 0.4, 0.52], back: [0.28, 0.68, -0.34] }, elbows: { front: [0.4, -0.9, 0], back: [1, -0.1, -0.7] }, alive: 0.2 });
/** Ashwa, the horse: a long lunge, everything stretched forward into one line. */
defineStance('kalari horse', { front: [-0.08, 0.44, 0, 0], back: [0.08, -0.54, 0.5, 0.5], low: 0.32, turn: 0.1, lean: 0.8, twist: 0, hands: { front: [-0.05, 0.88, 0.28], back: [0.05, 0.88, 0.28] }, elbows: { front: [0.6, -0.6, 0], back: [0.6, -0.6, 0] }, alive: 0.15 });
/** Varaha, the boar: the lowest one. Head down, both fists beside it like tusks, about to go up. */
defineStance('kalari boar', { front: [-0.12, 0.34, 0.1, 0], back: [0.12, -0.38, 0.5, 0.85], low: 0.42, turn: 0.1, lean: 0.98, twist: 0, hands: { front: [-0.15, 0.62, 0.12], back: [0.15, 0.62, 0.12] }, elbows: { front: [1, 0.1, -0.6], back: [1, 0.1, -0.6] }, alive: 0.2 });
/** Mayura, the peacock: high on one leg, the arms a fan. The lifted knee is done by the act, see below. */
defineStance('kalari peacock', { front: [-0.02, 0.06, 0.2, 0], back: [0.02, -0.04, 0.5, 0], low: 0.02, turn: 1.1, lean: -0.06, twist: 0, hands: { front: [-0.06, 0.78, 0.4], back: [0.06, 0.8, -0.4] }, elbows: { front: [0.2, -0.8, 0.3], back: [0.2, -0.8, -0.3] }, alive: 0.15 });

type Animal = 'elephant' | 'lion' | 'horse' | 'boar' | 'peacock';
/** Flow into an animal: the feet slide along the ground, hips on one height, the hands draw a large circle and arrive last. */
export function become(f: Fighter, t: number, animal: Animal, F = 16, o: { at?: [number, number]; yaw?: number } = {}): number {
  f.stance = `kalari ${animal}`;
  // From trained on an animal is always the whole animal: in this art a master is not higher than his pupils, he is deeper.
  const s = f.ways && f.ways.rank < 0.3 ? standing(f) : stanceOf(f.stance);
  const p = f.rootAt(t);
  const at = o.at ?? [p[0], p[2]] as [number, number];
  const yaw = o.yaw ?? facing(f, t);
  const place = (h: Half) => { const [x, z, turn, heel] = s[h]; const k = f.build.leg / 0.345; return { at: [at[0] + (-Math.cos(yaw) * x * f.m + Math.sin(yaw) * z) * k, at[1] + (Math.sin(yaw) * x * f.m + Math.cos(yaw) * z) * k] as [number, number], yaw: yaw - turn * f.m, heel }; };
  f.key('alive', t, t + F * 0.2, 0);
  f.go(t, t + F * 0.85, at).key('yaw', t, t + F * 0.8, yaw);
  // Lower than the stance for a moment on the way, never up in between.
  f.set(t, t + F * 0.9, { hip: -s.turn, h: f.build.hip - s.low * (f.build.hip / 0.67), shiftF: 0, shiftR: 0, twist: s.twist ?? 0, lean: s.lean, sway: 0, flip: 0, tilt: 0, spin: 0, neckF: animal === 'boar' ? -0.35 : animal === 'horse' ? -0.25 : 0, neckR: 0, look: 1 });
  if (animal !== 'peacock' && animal !== 'boar') f.pulse('h', t, -0.05, F * 0.4, 0, F * 0.6, 'inOut');
  for (const h of HALVES) {
    const [r, u, w] = s.hands[h];
    // Out and round, not straight across the body.
    f.hand(h, t, t + F * 0.55, { right: r + side(h) * 0.22, up: lerp(0.3, u, 0.4), forward: w * 0.45 }, { ease: 'inOut', elbow: s.elbows?.[h] });
    f.hand(h, t + F * 0.4, t + F * (h === 'front' ? 1 : 1.12), { right: r, up: u, forward: w }, { ease: 'out', elbow: s.elbows?.[h] });
  }
  if (animal === 'peacock') {
    const e = place('back');
    f.step('back', t, t + F * 0.5, e.at, e.yaw, { height: 0.03 });
    f.foot('front', t + F * 0.35, t + F, f.legAt('front', 0.02, -0.2, 0.3, [0, -0.9, 0.5]), { knee: [0.05, 0.9, 1] });
  } else (['front', 'back'] as const).forEach((h, i) => { const e = place(h); const q = f.footAt(h, t).p; if (Math.hypot(q[0] - e.at[0], q[2] - e.at[1]) > 0.02 || q[1] > 0.05) f.step(h, t + F * (i ? 0.43 : 0), t + F * (i ? 0.95 : 0.52), e.at, e.yaw, { heel: e.heel, height: 0.02 }); });
  f.key('alive', t + F, t + F + 8, s.alive);
  return Math.round(t + F * 1.12);
}
/** Out of the peacock the lifted foot has to come down before anything else. */
const ANIMALS: [Animal, string[]][] = [['elephant', ['stands like an elephant', 'gajavadivu', 'elephant stance']], ['lion', ['stands like a lion', 'simhavadivu', 'lion stance']], ['horse', ['stands like a horse', 'ashwavadivu', 'horse stance']], ['boar', ['stands like a boar', 'varahavadivu', 'boar stance']], ['peacock', ['stands like a peacock', 'mayuravadivu', 'peacock stance']]];
const home = (f: Fighter, t: number, F = 12): number => { f.stance = 'kalari'; guard(f, t, t + F); return Math.max(t + F, plant(f, t, F, { height: 0.03 })) + 1; };
for (const [animal, words] of ANIMALS) defineAct(`${animal} pose`, { words, styles: ['kalari'], perform: (f, _o, t, n) => {
  const e = become(f, t, animal, 17);
  return home(f, e + (n ? n * 30 : 16));
} });
/** The practice form: one animal grows out of the other, always forward and back again, without a stop. */
defineAct('kalari form', { words: ['shows the form', 'meipayattu', 'flows through the animals', 'animal form'], styles: ['kalari'], perform: (f, o, t) => {
  const d = dirTo(f, o, t);
  const p = f.rootAt(t);
  let e = t;
  for (const [a, k] of [['elephant', 0.1], ['horse', 0.3], ['boar', 0.22], ['peacock', 0.05], ['lion', 0]] as [Animal, number][]) e = become(f, e, a, 15, { at: ground(p, d, k) }) + 5;
  return home(f, e + 6, 14);
} });

// ---------------------------------------------------------------- blows
const style = { styles: ['kalari'] };
/** From the deep stance, a paw comes from behind the head diagonally over the face. He stays down while he does it. */
defineMove('lion claw', {
  ...style, words: ['claw', 'paw strike', 'lion paw'], distance: 0.86, frames: { wind: 11, recover: 11 }, zone: 'head', kind: 'punch', direction: [-0.75, -0.45, 0.5], power: 0.5, part: 'open',
  answers: { hit: ['snap', 'stagger', 'spin', 'down'], avoid: ['lean', 'duck', 'block', 'back', 'parry'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return reachable(a, b, h, d, shoulderHigh(a, 0.25), a.build.arm * 2, headSpot(b, h, d, 0.65 * a.m, 0.05)); },
  perform: punch({ hand: 'back', strike: 3.6, hold: 3, open: true, wind: { hip: -1.0, twist: -0.5, lean: -0.16, h: -0.31, shiftF: -0.08, sway: 0.1 }, land: { hip: 0.15, twist: 0.6, lean: 0.34, h: -0.25, shiftF: 0.12, sway: -0.06 }, load: [0.34, 0.86, -0.16], elbow: [1, 0.3, -0.4], by: [0.24, 0.2, -0.12], drive: 0.8, through: [-0.26, -0.22, 0.02], lunge: { wide: 1.25 } }),
});
/** The trunk of the elephant: down between the feet, then the straight arm swings up under the chin and lifts him off the ground. */
defineMove('elephant toss', {
  ...style, words: ['elephant trunk', 'trunk swing', 'gaja'], needs: 0.17, distance: 0.8, frames: { wind: 15, recover: 15 }, zone: 'chin', kind: 'punch', direction: [0, 1, 0.42], power: 0.8, stretch: [0.85, 1.4],
  answers: { hit: ['snap', 'stagger', 'down', 'fly'], avoid: ['lean', 'back', 'sidestep', 'block'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return reachable(a, b, h, d, shoulderHigh(a, 0.12), a.build.arm * 2, headSpot(b, h, d, 0, 1.0)); },
  perform: (a, b, t, c) => {
    const s = share(t, c);
    const hip = a.build.hip;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const plan = (gap: number) => {
      const r = b.rootAt(c.hit);
      const to: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
      a.key('alive', t, s(0.2), 0).key('yaw', t, s(0.5), yaw);
      a.set(t, s(0.55), { h: hip - 0.3, lean: 0.74, hip: 0.1, twist: 0.15, shiftF: -0.05, neckF: -0.2 }, 'out');
      a.go(s(0.1), c.hit - 1, to, 'inOut');
      footing(a, s(0.1), c.hit - 1, to, yaw, { wide: 1.3, first: 'back', height: 0.05 });
      a.set(c.hit - 5, c.hit, { h: hip - 0.12, shiftF: 0.1 }, 'inOut').set(c.hit - 4, c.hit, { lean: 0.12, hip: -0.55, twist: -0.3, neckF: 0 }, 'in');
    };
    reached(a, c.gap, plan, () => armShort(a, c.hit, 'front', c.at));
    // A pendulum round the shoulder: down between the knees, up through the chin, and on until it stands over the head.
    const R = a.build.arm * 2.02;
    const joint = (f: number) => a.shoulder(f, 'front');
    const end = Math.atan2(...((): [number, number] => { const v = sub(c.at, joint(c.hit)); return [v[1], dot(v, c.dir)]; })());
    const low = -1.75;
    const at = (f: number): Vec3 => {
      const u = clamp((f - (c.hit - 5)) / 5, 0, 1);
      const q = f <= c.hit ? lerp(low, end, u ** 1.7) : end + 1.05 * (1 - (1 - clamp((f - c.hit) / 5, 0, 1)) ** 2) * (c.missed ? 1.2 : 1);
      const w = f <= c.hit ? lerp(0.9, 1, u) : 1;
      const j = joint(f);
      const off = f <= c.hit ? dot(sub(c.at, joint(c.hit)), rightOfDir(c.dir)) * u : dot(sub(c.at, joint(c.hit)), rightOfDir(c.dir));
      return add(j, add(mul(add(mul(c.dir, Math.cos(q)), mul(UP, Math.sin(q))), R * w), mul(rightOfDir(c.dir), off)));
    };
    a.hand('front', t, s(0.6), (f) => at(Math.min(f, c.hit - 5)), { ease: 'inOut', elbow: [0.5, -0.6, 0.3] }).hand('front', c.hit - 5, c.hit - 4.99, at, { ease: 'linear', elbow: [0.4, -0.7, 0.3] });
    a.hand('back', t, s(0.6), { right: 0.24, up: 0.5, forward: 0.1 }, { elbow: [1, 0.4, -0.7] }).hand('back', c.hit - 4, c.hit + 1, { right: 0.36, up: 0.24, forward: -0.24 }, { ease: 'inOut', elbow: [0.8, 0, -0.8] });
    guard(a, c.hit + 7, c.hit + 17);
    return { at: c.at, end: c.hit + 14 };
  },
});
/** Out of the lowest stance, straight up, and down on the head of the other one. The great move of this art. */
defineMove('leaping strike', {
  ...style, words: ['kalari leap', 'leaps and strikes down', 'leaping blow', 'strikes from above'], needs: 0.33, kind: 'punch', distance: 0.7, start: 1.7, frames: { wind: 21, recover: 18 }, zone: 'head', direction: [0, -0.75, 0.6], power: 0.9, part: 'end',
  answers: { hit: ['down'], avoid: ['roll', 'sidestep', 'back', 'block'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.1 * a.m, -0.62),
  perform: (a, b, t, c) => {
    const p = a.rootAt(t);
    const hip = a.build.hip;
    const k = hip / 0.67;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const off = c.hit - 11;
    const T = 19;
    const land = off + T;
    const sink = off - 3;
    const up = 1.16 * k + Math.max(0, b.headAt(c.hit)[1] - b.rootAt(c.hit)[1] - 1.12) * 0.8;
    a.key('alive', t, t + (sink - t) * 0.3, 0).key('yaw', t, sink, yaw);
    // The boar first: everything gathers above the bent legs.
    const base = ground(p, c.dir, 0.08);
    a.go(t, sink, base).set(t, sink, { h: 0.25 * k, lean: 0.98, hip: 0, twist: 0, sway: 0, neckF: -0.3, shiftF: 0 }, 'inOut');
    footing(a, t, sink, base, yaw, { wide: 0.72, height: 0.03 });
    for (const h of HALVES) a.hand(h, t, sink, { right: side(h) * 0.26, up: 0.14, forward: -0.36 }, { ease: 'inOut', elbow: [0.5, 0, -1] });
    return reached(a, c.gap, (gap) => {
      const r = b.rootAt(c.hit);
      const on: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
      const rest = ground(on, c.dir, c.missed ? 0.05 : -0.32);
      a.set(off - 2, off + 3, { lean: 0.05, neckF: -0.15 }, 'in');
      a.go(off - 1, c.hit, on, 'linear').go(c.hit, land, rest, 'linear');
      // High enough that the hips are over his shoulders: the pull of the earth is found from that.
      const y0 = 0.25 * k; const y1 = 0.36 * k; const top = up - (y0 + y1) / 2;
      arc(a, off, T, y1, (8 * top) / (T * T));
      a.foot('front', off, off + 7, a.legAt('front', 0.1, -0.22, 0.26, [0, -0.8, 0.5]), { ease: 'out', knee: [0.3, 0.6, 1] }).foot('back', off, off + 7, a.legAt('back', 0.12, -0.34, -0.34, [0, -0.3, -1]), { ease: 'out', knee: [0.4, -0.2, 1] });
      a.set(off + 2, c.hit - 4, { lean: -0.3, hip: -0.45, twist: -0.4 }, 'out').set(c.hit - 4, c.hit, { lean: 0.62, hip: 0.1, twist: 0.45 }, 'in');
      a.hand('back', off - 1, off + 6, { right: 0.18, up: 1.0, forward: -0.14 }, { ease: 'out', elbow: [0.8, 0.5, -0.5] }).hand('front', off - 1, off + 6, { right: -0.2, up: 0.92, forward: 0.16 }, { ease: 'out', elbow: [0.8, 0.2, -0.2] });
      a.hand('back', c.hit - 4, c.hit, c.at, { ease: 'in', elbow: [0.8, 0.3, -0.3] }).hand('back', c.hit, c.hit + 4, add(c.at, add(mul(c.dir, 0.06), [0, -0.24, 0])), { ease: 'out', elbow: [0.8, 0.1, -0.3] });
      a.hand('front', c.hit - 4, c.hit + 2, { right: -0.36, up: 0.36, forward: -0.24 }, { ease: 'inOut', elbow: [0.8, 0.2, -0.8] });
      HALVES.forEach((h, i) => { const s = spot(a, h, rest, yaw, 1.15); a.foot(h, c.hit + 1, land + i, a.stand(s.at[0], s.at[1], s.yaw, 0), { ease: 'inOut', knee: [0.4, 0.2, 1] }); });
      a.set(land - 4, land + 2, { lean: 0.5, hip: -0.3, twist: 0, neckF: -0.1 }, 'out').set(land, land + 3, { h: 0.27 * k }, 'out');
      // He stays down for a moment, one paw out: a lion, not somebody who stumbles.
      a.hand('back', land - 2, land + 5, { right: 0.3, up: 0.6, forward: -0.1 }, { ease: 'out', elbow: [1, 0, -0.7] }).hand('front', land - 2, land + 5, { right: -0.08, up: 0.42, forward: 0.5 }, { ease: 'out' });
      a.set(land + 3, land + 9, { lean: 0.1 });
      guard(a, land + 11, land + 23);
      plant(a, land + 12, 10, { at: rest, yaw });
      return { at: c.at, end: land + 14 };
    }, () => armShort(a, c.hit, 'back', c.at), { least: 0.45, most: 1.2 });
  },
});
/** Head down and forward, both tusks at his belly, then up with both legs: he goes over backwards. */
defineMove('boar charge', {
  ...style, words: ['boar rush', 'charges like a boar', 'rams like a boar', 'varaha'], needs: 0.17, kind: 'slam', distance: 0.62, start: 1.75, frames: { wind: 20, recover: 17 }, zone: 'body', direction: [0, 0.55, 1], power: 0.85,
  answers: { hit: ['fold', 'down', 'fly'], avoid: ['sidestep', 'back', 'roll'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.3, 0),
  perform: (a, b, t, c) => {
    const p = a.rootAt(t);
    const k = a.build.hip / 0.67;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const go = c.hit - 9;
    a.key('alive', t, t + (go - t) * 0.3, 0).key('yaw', t, go, yaw);
    const base = ground(p, c.dir, -0.06);
    // Pulls back like a spring, and scrapes with the back foot.
    a.go(t, go, base).set(t, go - 1, { h: 0.27 * k, lean: 1.0, hip: 0, twist: 0, sway: 0, neckF: -0.25, shiftF: -0.06 }, 'inOut');
    footing(a, t, go - 2, base, yaw, { wide: 1, height: 0.02 });
    for (const h of HALVES) a.hand(h, t, go - 1, { right: side(h) * 0.17, up: 0.68, forward: 0.26 }, { elbow: [1, -0.5, -0.2] });
    // The skull meets him at its own height: a child runs into his legs, a giant into his chest.
    const skull = (): { at: Vec3; far: number } => {
      const head = a.headAt(c.hit); const q = b.bones(c.hit);
      const on = bodySpot(b, c.hit, c.dir, clamp((head[1] - q.hips[1]) / b.build.torso, 0.02, 0.9), 0);
      const v = sub(on, head);
      return { at: add(head, mul(norm(v), a.build.head)), far: dot(v, c.dir) - Math.sqrt(Math.max(0, a.build.head ** 2 - (len(v) ** 2 - dot(v, c.dir) ** 2))) };
    };
    return reached(a, c.gap, (gap) => {
      const r = b.rootAt(c.hit);
      const on: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
      const D = Math.hypot(on[0] - base[0], on[1] - base[1]);
      a.go(go, c.hit, on, 'in').set(go, c.hit - 1, { h: 0.33 * k, lean: 1.12, neckF: 0.05, shiftF: 0.08 }, 'inOut');
      const foot = (h: Half, u: number) => { const s = spot(a, h, [0, 0], yaw, 0.8); const q = ground(base, c.dir, D * u); return [q[0] + s.at[0], q[1] + s.at[1]] as [number, number]; };
      a.step('back', go - 1, go + 4, ground(base, c.dir, D * 0.62 + 0.1, 0.08 * a.m), yaw, { height: 0.05, heel: 0.4 });
      a.step('front', go + 2, c.hit - 0.6, foot('front', 1), yaw, { height: 0.05 });
      a.step('back', go + 5.5, c.hit + 3, foot('back', 1), yaw - 0.4 * a.m, { height: 0.04, heel: 0.6 });
      // Up with both legs, the arms open like a gate.
      a.set(c.hit, c.hit + 5, { h: a.build.hip - 0.07, lean: 0.12, neckF: -0.3, shiftF: 0.1 }, 'out');
      for (const h of HALVES) {
        a.hand(h, c.hit - 3, c.hit, { right: side(h) * 0.2, up: 0.62, forward: 0.34 }, { ease: 'in', elbow: [1, -0.5, -0.2] });
        a.hand(h, c.hit, c.hit + 6, { right: side(h) * 0.34, up: 0.94, forward: 0.3 }, { ease: 'out', elbow: [0.8, -0.3, 0] });
      }
      const rest = ground(on, c.dir, 0.05);
      a.go(c.hit, c.hit + 5, rest, 'out');
      a.stance = 'kalari';
      guard(a, c.hit + 11, c.hit + 22);
      plant(a, c.hit + 10, 11, { at: rest, yaw });
      return { at: skull().at, end: c.hit + 18 };
    }, () => skull().far, { least: 0.3, most: 1.4 });
  },
});
/** The straight leg goes up like a gate, past the chin, until the foot is over the own head. */
defineMove('kalari high kick', {
  ...style, words: ['straight leg kick', 'nerkaal', 'leg swing', 'swings the leg up'], needs: 0.25, kind: 'kick', distance: 0.78, frames: { wind: 14, recover: 15 }, zone: 'chin', direction: [0, 0.95, 0.4], power: 0.75, stretch: [0.85, 1.4], often: 1.2,
  answers: { hit: ['snap', 'stagger', 'down', 'fly'], avoid: ['lean', 'back', 'sidestep', 'block'] },
  contact: (a, b, h) => { const d = dirTo(a, b, h); return reachable(a, b, h, d, a.build.hip, a.build.leg * 2, headSpot(b, h, d, 0, b.build.waist > 0.19 ? 0.62 : 0.95, 0.02)); },
  perform: (a, b, t, c) => {
    const s = share(t, c);
    const hip = a.build.hip;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const L = a.build.leg * 2.0;
    const go = c.hit - 5;
    const joint = (f: number): Vec3 => { const q = a.bones(f); return add(q.hips, mul(q.pelvis.r, (a.side('back', f) === 'R' ? 1 : -1) * a.build.waist * 0.45)); };
    const out = reached(a, c.gap, (gap) => {
      const r = b.rootAt(c.hit);
      const to: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
      a.key('alive', t, s(0.2), 0).key('yaw', t, s(0.5), yaw);
      a.go(t, go, to, 'inOut');
      a.step('front', t, s(0.45), ground(to, c.dir, 0.04), yaw - 0.35 * a.m, { height: 0.03 });
      a.set(t, s(0.5), { h: hip - 0.2, lean: 0.3, hip: -0.25, twist: 0 }, 'out');
      a.set(go, c.hit, { h: hip - 0.01, lean: -0.26, hip: 0.3, twist: -0.2, shiftF: 0.06 }, 'inOut');
      return to;
    }, () => len(sub(c.at, joint(c.hit))) - Math.hypot(L - a.build.foot * 0.165, a.build.foot * 0.472), { least: 0.45, most: 1.3 });
    // Round the hip on a circle, with a straight knee: from behind, through the chin, to the top.
    const v = sub(c.at, joint(c.hit));
    // The middle of the sole meets the chin, a little ahead of the line of the leg.
    const q1 = Math.atan2(v[1], dot(v, c.dir)) - Math.atan2(a.build.foot * 0.472, L - a.build.foot * 0.165);
    const top = c.hit + 5;
    const angle = (f: number) => (f <= c.hit ? lerp(-2.25, q1, clamp((f - go) / 5, 0, 1) ** 1.5) : lerp(q1, Math.max(q1 + 0.3, 1.2), 1 - (1 - clamp((f - c.hit) / 5, 0, 1)) ** 2));
    const across = dot(v, rightOfDir(c.dir));
    const leg = (f: number): FootAt => {
      const q = angle(f);
      const d = add(mul(c.dir, Math.cos(q)), mul(UP, Math.sin(q)));
      // The toes are drawn back to him: the sole lies flat under the chin.
      const toe = norm(add(mul(c.dir, -Math.sin(q)), add(mul(UP, Math.cos(q)), mul(d, -0.35))));
      const w = f <= c.hit ? clamp((f - go) / 5, 0, 1) : 1;
      // The knee is a little bent until it has passed his belly.
      const k = f <= c.hit ? lerp(0.74, 0.995, w ** 3) : 0.995;
      return { p: add(joint(f), add(mul(d, L * k), add(mul(toe, a.build.foot), mul(rightOfDir(c.dir), across * w)))), d: toe, g: 0 };
    };
    a.foot('back', go - 1, go + 1, leg, { ease: 'inOut', knee: [0.1, 0.3, 1] });
    a.pivot('front', go, c.hit, yaw - 0.6 * a.m, 0.3);
    a.hand('front', t, go, { right: -0.24, up: 0.2, forward: 0.3 }).hand('front', go, c.hit + 1, { right: -0.3, up: 0.7, forward: -0.12 }, { ease: 'inOut', elbow: [0.9, 0.2, -0.4] });
    a.hand('back', t, go, { right: 0.24, up: 0.3, forward: 0.3 }).hand('back', go, c.hit + 1, { right: 0.4, up: 0.3, forward: -0.3 }, { ease: 'inOut', elbow: [0.9, 0, -0.6] });
    // He leans away from it, so that the leg stands free before him and not in front of his own face.
    a.set(c.hit, top, { lean: -0.62, h: hip, shiftF: 0.1, neckF: 0.25 }, 'out');
    // Down before him, held by the thigh, and back into the deep stance.
    const land = top + 10;
    a.foot('back', top + 1, top + 6, a.legAt('back', 0.03, -0.2, 0.42, [0, -0.2, 1]), { ease: 'inOut', knee: [0.1, 0.8, 1] });
    const root = ground(out, c.dir, 0.02);
    const e = spot(a, 'back', root, yaw);
    a.foot('back', top + 5, land, a.stand(e.at[0], e.at[1], e.yaw, 0), { ease: 'inOut', knee: [0.25, 0, 1] });
    a.go(top + 3, land, root);
    const w = spot(a, 'front', root, yaw);
    a.step('front', land - 1, land + 5, w.at, w.yaw, { height: 0.02 });
    guard(a, top + 2, land + 2);
    return { at: c.at, end: land + 1 };
  },
});

// ---------------------------------------------------------------- getting out of the way
/** Straight down to the ground as a boar, and the blow goes over him. */
defineAnswer('sinks low', { avoids: true, own: true, words: ['sinks', 'drops into the boar', 'goes under as a boar'], time: 6, sized: true, needs: 0.17, against: (m) => m.zone === 'head' || m.zone === 'chin', perform: (b, _a, hit, _m, size = 1) => {
  const h = hit.frame;
  const t = Math.max(h - 8, b.start);
  const k = b.build.hip / 0.67;
  const s = Math.max(0.55, size);
  b.cut(t);
  const yaw = b.value('yaw', t);
  const p = b.rootAt(t);
  b.key('alive', t, t + 2, 0);
  b.set(t, h - 1, { h: lerp(b.build.hip, 0.24 * k, Math.min(1, s)), lean: 0.9 * Math.min(1.1, s), hip: 0, twist: 0, sway: 0, neckF: -0.2 }, 'out');
  footing(b, t, h, [p[0], p[2]], yaw, { wide: 1.15, height: 0.02 });
  for (const q of HALVES) b.hand(q, t, h, { right: side(q) * 0.18, up: 0.66, forward: 0.24 }, { ease: 'out', elbow: [1, -0.4, -0.2] });
  guard(b, h + 6, h + 17);
  return { free: h + 9 };
} });
/** One long leap backwards out of the deep stance. He lands as a lion, out of reach. */
defineAnswer('leaps away', { avoids: true, own: true, words: ['leaps back', 'jumps far back', 'springs away'], time: 9, needs: 0.33, against: (m) => m.zone !== 'none' && !m.start, perform: (b, a, hit) => {
  const h = hit.frame;
  const off = Math.max(h - 6, b.start);
  const T = 15;
  const land = off + T;
  const t = Math.max(off - 5, b.start);
  const k = b.build.hip / 0.67;
  b.cut(t);
  const p = b.rootAt(t);
  const d = flat(dirTo(a, b, h));
  const yaw = b.value('yaw', t);
  const to = ground(p, d, 1.2);
  quiet(b, t, 3);
  b.key('look', t, t + 3, 1);
  b.set(t, off - 1, { h: 0.34 * k, lean: 0.5 }, 'out');
  b.go(off - 1, land, to, 'linear');
  arc(b, off, T, 0.36 * k, G * 2.1);
  b.set(off, off + 6, { lean: 0.35, flip: -0.2 }, 'out').set(land - 5, land, { flip: 0, lean: 0.2 });
  for (const q of HALVES) b.hand(q, t, off, { right: side(q) * 0.26, up: 0.1, forward: 0.3 }, { ease: 'out' }).hand(q, off, off + 7, { right: side(q) * 0.42, up: 0.7, forward: 0.14 }, { ease: 'out', elbow: [0.8, 0, -0.5] });
  HALVES.forEach((q, i) => { b.foot(q, off, off + 7, b.legAt(q, 0.12, -0.32, q === 'front' ? 0.3 : -0.04, [0, -0.7, 0.6]), { ease: 'out', knee: [0.4, 0.3, 1] }); const s = spot(b, q, to, yaw, 1.1); b.foot(q, off + 8, land + i, b.stand(s.at[0], s.at[1], s.yaw, 0), { ease: 'inOut' }); });
  b.pulse('h', land, -0.05, 2, 2, 8);
  guard(b, land - 2, land + 9);
  return { free: land + 7 };
} });

defineArt('kalaripayattu', {
  words: ['kalari', 'kalarippayattu', 'kerala', 'kalaripayattu fighter'],
  about: 'Deep animal stances, and sudden leaps higher than a head',
  keepsHands: true,
  stance: 'kalari', stances: ['kalari lion', 'kalari boar', 'kalari elephant'],
  moves: { 'lion claw': 2.4, 'kalari high kick': 1.8, 'elephant toss': 1.4, 'leaping strike': 1.6, 'boar charge': 1.2, sweep: 1, 'front kick': 0.6, 'urumi lash': 1.5 },
  answers: { 'sinks low': 3, 'leaps away': 1.6, parry: 1.2, sidestep: 1, back: 1 },
  combos: [['lion claw', 'elephant toss'], ['sweep', 'leaping strike'], ['lion claw', 'kalari high kick'], ['kalari high kick', 'lion claw', 'elephant toss']],
  finishes: ['leaping strike', 'elephant toss', 'boar charge'],
  distance: 1.65, rest: [14, 28], circles: 0.55,
  acts: { opens: ['kalari form', 'elephant pose', 'peacock pose'], between: ['circles', 'lion pose', 'boar pose'], teases: ['peacock pose'], wins: ['peacock pose', 'breathes'] },
  // He sinks slowly and comes back, like an animal that breathes. No hop, never.
  idle: (f, t0, t1) => { for (let t = t0; t < t1 - 34; t += 44) f.pulse('h', t, -0.05, 16, 4, 18, 'inOut').pulse('lean', t, 0.07, 16, 4, 18, 'inOut').nudge('front', t + 3, [0, -0.05, 0.05], 14, 4, 16); },
  weapons: ['whip', 'sword', 'staff'],
  weak: { far: 0.8, throw: 1.35, legs: 1.2 },
});
