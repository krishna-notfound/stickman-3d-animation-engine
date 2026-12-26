/**
 * Boxing as it looks in a ring: small heavy blows that come from the floor and the hip, the other fist never leaves the cheek, the fist comes
 * back on the way it went, and the head is somewhere else after every blow. The old style `boxing` stays as it was for old scenes.
 */
import { add, clamp, dot, mul, sub, type Vec3 } from '../../math.ts';
import { OUCH, snapHead } from '../answers.ts';
import { ahead, kneel } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, findAnswer, type MoveCall } from '../moves.ts';
import type { Fighter, Half } from '../rig.ts';
import { flat } from '../space.ts';
import { guard, standing } from '../stances.ts';
import { circle, plant, shuffle, spot } from '../steps.ts';
import { bodySpot, dirTo, headSpot, punch, rightOfDir, room, type PunchShape } from '../strikes.ts';
import { again, arriving, at2, bringTo, givesFloor, HALVES, headOr, side, smooth, toView } from './street-kit.ts';

const STYLE = ['ring'];
/** A punch that turns the front foot on its ball too, and that brings the head off the line while the other fist stays at the cheek. */
const box = (s: PunchShape, o: { front?: number } = {}) => { const go = punch(s); return arriving((a: Fighter, b: Fighter, t: number, c: MoveCall) => {
  const cheek: Half = s.hand === 'front' ? 'back' : 'front';
  const done = go(a, b, t, c);
  a.hand(cheek, t, c.hit - 3, { right: side(cheek) * 0.11, up: 0.55, forward: 0.29 }, { elbow: [0.25, -1, 0.05] });
  if (o.front) a.pivot('front', c.hit - 4, c.hit, a.value('yaw', c.hit) + o.front * a.m, 0.75);
  return done;
}); };
const LIGHT = { hit: ['flinch', 'snap', 'snap'], avoid: ['slip', 'block', 'parry', 'lean', 'shoulder roll', 'back'] };
const STRAIGHT = { hit: ['snap', 'stagger', 'spin', 'down'], avoid: ['slip', 'shoulder roll', 'block', 'lean', 'back'] };
const ROUND = { hit: ['snap', 'stagger', 'spin', 'down', 'late knees'], avoid: ['weave', 'duck', 'block', 'lean', 'back'] };

defineMove('snap jab', {
  styles: STYLE, words: ['quick jab', 'left jab', 'boxing jab'], kind: 'punch', distance: 0.94, frames: { wind: 7, recover: 6 }, zone: 'head', direction: [0, 0, 1], power: 0.28, answers: LIGHT, often: 2.4, part: 'open',
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.28),
  perform: box({ hand: 'front', strike: 2.6, hold: 1, wind: { hip: -0.5, twist: 0.02, lean: 0.08, h: -0.12, shiftF: -0.04, sway: 0.04 }, land: { hip: -0.95, twist: -0.42, lean: 0.27, h: -0.08, shiftF: 0.12, sway: 0.2, neckR: 0.12 }, load: [-0.09, 0.55, 0.28], elbow: [0.3, -1, -0.2], drive: 0.5, through: [0, 0, 0.03] }),
});
defineMove('straight right', {
  styles: STYLE, words: ['boxing cross', 'one two', 'rear straight', 'hard right'], kind: 'punch', distance: 0.9, frames: { wind: 10, recover: 8 }, zone: 'head', direction: [0, 0, 1], power: 0.58, answers: STRAIGHT, often: 1.6, needs: 0.12,
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.26),
  perform: box({ hand: 'back', strike: 2.8, hold: 2, wind: { hip: -1.05, twist: -0.25, lean: 0.04, h: -0.15, shiftF: -0.09, sway: 0.12 }, land: { hip: 0.35, twist: 0.6, lean: 0.36, h: -0.1, shiftF: 0.15, sway: -0.26, neckR: -0.12 }, load: [0.13, 0.53, 0.2], elbow: [0.45, -0.9, -0.3], drive: 1.4, through: [0, -0.02, 0.07] }),
});
defineMove('lead hook', {
  styles: STYLE, words: ['left hook', 'short hook', 'boxing hook', 'check hook'], kind: 'punch', distance: 0.72, frames: { wind: 10, recover: 9 }, zone: 'head', direction: [0.95, 0.08, 0.25], power: 0.66, answers: ROUND, often: 1.4, needs: 0.15,
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), -0.95 * a.m, 0.18),
  // Everything goes onto the front leg, and then the leg turns: hip, shoulder and the bent arm are one piece.
  perform: box({ hand: 'front', strike: 3, hold: 2, wind: { hip: 0.3, twist: 0.35, lean: 0.2, h: -0.18, sway: -0.26, shiftF: 0.06 }, land: { hip: -1.25, twist: -0.62, lean: 0.06, h: -0.03, sway: 0.18, shiftF: 0.03, neckR: 0.1 }, load: [-0.3, 0.42, 0.14], elbow: [1, 0.12, -0.25], by: [-0.22, -0.05, -0.12], through: [0.2, 0.02, -0.02] }, { front: -1.1 }),
});
defineMove('liver hook', {
  styles: STYLE, words: ['body hook', 'liver shot', 'hook to the body', 'left to the body'], kind: 'punch', distance: 0.66, frames: { wind: 11, recover: 10 }, zone: 'body', direction: [0.75, 0.3, 0.6], power: 0.62, often: 1, needs: 0.33, answers: { hit: ['flinch', 'fold', 'fold', 'late knees'], avoid: ['block', 'back'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.36, undefined, -0.75 * a.m),
  // The whole man bends down to the side, so that the fist can come up under the ribs.
  perform: box({ hand: 'front', strike: 3.8, hold: 2, wind: { hip: 0.35, twist: 0.3, lean: 0.36, h: -0.27, sway: -0.42, shiftF: 0.02 }, land: { hip: -0.95, twist: -0.5, lean: 0.3, h: -0.2, sway: -0.26, shiftF: 0.07 }, load: [-0.3, 0.13, 0.08], elbow: [0.9, -0.5, -0.5], by: [-0.17, -0.08, -0.1], through: [0.1, 0.05, 0.05] }, { front: -0.9 }),
});
defineMove('short uppercut', {
  styles: STYLE, words: ['boxing uppercut', 'right uppercut', 'up through the guard'], kind: 'punch', distance: 0.62, frames: { wind: 11, recover: 11 }, zone: 'chin', direction: [0, 0.9, 0.42], power: 0.82, part: 'end', needs: 0.17, answers: { hit: ['snap', 'stagger', 'late knees', 'fly'], avoid: ['lean', 'back', 'block'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.98),
  // Down with the knees, and up with everything: the heel leaves the floor.
  perform: box({ hand: 'back', strike: 3.2, hold: 3, wind: { hip: -0.95, twist: -0.3, lean: 0.36, h: -0.29, sway: 0.24, shiftF: -0.03 }, land: { hip: 0.4, twist: 0.5, lean: -0.1, h: 0.035, sway: -0.12, shiftF: 0.12 }, load: [0.16, 0.14, 0.12], elbow: [0.35, -0.9, -0.3], by: [0.03, -0.24, -0.08], drive: 1.6, through: [0, 0.24, 0.02] }),
});
defineMove('overhand right', {
  styles: [...STYLE, 'brawl'], words: ['overhand', 'over the top', 'looping right'], kind: 'punch', distance: 0.84, frames: { wind: 13, recover: 12 }, zone: 'head', direction: [-0.35, -0.6, 0.75], power: 0.78, part: 'end', often: 0.7, answers: { hit: ['snap', 'stagger', 'down', 'late knees'], avoid: ['weave', 'duck', 'back', 'block'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0.4 * a.m, -0.28),
  // The head falls to the other side while the fist goes over the guard like a stone out of a sling.
  perform: box({ hand: 'back', strike: 4, hold: 2, wind: { hip: -1.05, twist: -0.5, lean: -0.05, h: -0.1, sway: 0.2, shiftF: -0.09 }, land: { hip: 0.4, twist: 0.75, lean: 0.5, h: -0.17, sway: -0.42, shiftF: 0.13, neckR: -0.2 }, load: [0.26, 0.66, -0.06], elbow: [0.9, 0.25, -0.5], by: [0.1, 0.22, -0.2], drive: 1.4, through: [-0.14, -0.14, 0.05] }),
});

/** Fast fists on the middle line, left and right, each one a step nearer; the other one goes back with them, and the last one decides. */
defineMove('flurry', {
  styles: STYLE, words: ['storm of punches', 'barrage', 'combination', 'machine gun punches'], kind: 'punch', distance: 0.86, frames: { wind: 29, recover: 10 }, zone: 'head', direction: [0, 0, 1], power: 0.7, often: 0.5, needs: 0.3, asWritten: true, answers: { hit: ['stagger', 'stagger', 'down', 'late knees'], avoid: ['duck', 'block', 'weave'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.28),
  perform: (a, b, t, c) => {
    const [N, EVERY] = [6, 4]; const first = c.hit - (N - 1) * EVERY; const m = a.m; const hip = a.build.hip;
    const start = b.rootAt(first); const later = b.rootAt(c.hit); const aimed = headOr(a, b, c.hit, c.dir, headSpot(b, c.hit, c.dir, 0, 0.28)); const step = 0.075; const yb = b.value('yaw', t);
    // He is driven back, foot by foot, behind his arms.
    const back = (f: number) => clamp((f - first) / EVERY, 0, N - 1) * step;
    b.key('alive', first - 5, first - 2, 0).go(first - 0.01, first, (f) => ahead(start, c.dir, back(f)), 'linear');
    b.set(first - 5, first - 1, { lean: -0.04, hip: -0.3, twist: 0, h: b.build.hip - 0.08, neckF: 0.1 });
    for (const h of HALVES) b.hand(h, first - 5, first - 1, { right: side(h) * 0.13, up: 0.66, forward: 0.34 }, { elbow: [0.4, -1, 0.2] });
    for (let i = 0; i < (N - 1) / 2; i++) for (const [h, k] of [['back', 0], ['front', 1]] as const) { const f0 = first + (i * 2 + k) * EVERY; const s = spot(b, h, ahead(start, c.dir, back(f0 + EVERY * 1.2)), yb); b.step(h, f0, f0 + EVERY - 0.4, s.at, s.yaw, { heel: s.heel, height: 0.025 }); }
    // The first distance, and then as much as he goes back.
    const flatTo = Math.hypot(aimed[0] - later[0], aimed[2] - later[2]); const over = c.at[1] - (a.actor.groundAt(start[0], start[2]) + hip - 0.13 + a.build.shoulder * 0.98); const gap = Math.min(c.gap * (0.45 + 0.55 * (a.build.arm / 0.265)), Math.max((a.build.head + b.build.head) * 1.17, flatTo + Math.sqrt(Math.max(0.02, (a.build.arm * 1.96) ** 2 - over ** 2)) + 0.05));
    const near0 = ahead(start, c.dir, -gap); const yaw = a.value('yaw', t);
    a.key('alive', t, t + 3, 0).go(t, first, near0).go(first, first + 0.01, (f) => ahead([near0[0], 0, near0[1]], c.dir, back(Math.min(f, first + (N - 1.6) * EVERY))), 'linear').key('yaw', t, first - 1, yaw + near2(yaw, Math.atan2(c.dir[0], c.dir[2])));
    const y = a.value('yaw', first);
    plant(a, t, first - t - 1, { at: near0, yaw: y });
    a.set(t, first - 2, { lean: 0.2, h: hip - 0.13, sway: 0, neckF: 0.06, headPitch: 0.12 });
    // He has gone back meanwhile: the last one goes to where he is now.
    c = { ...c, at: again(a, b, c, (q) => headOr(a, b, q, c.dir, headSpot(b, q, c.dir, 0, 0.28))) };
    const aim = (q: number, i: number, k: number): Vec3 => headOr(a, b, q, c.dir, headSpot(b, q, c.dir, 0.16 * k * m, 0.2 + 0.18 * Math.sin(i * 2.1)));
    const hits = [];
    for (let i = 0; i < N; i++) {
      const f = first + i * EVERY; const last = i === N - 1; const h: Half = (N - 1 - i) % 2 ? 'front' : 'back'; const k = h === 'back' ? 1 : -1;
      a.set(f - EVERY + 0.6, f, last ? { hip: 0.35, twist: 0.6, lean: 0.36, sway: -0.2, shiftF: 0.12, h: hip - 0.08 } : { hip: h === 'back' ? 0.0 : -0.85, twist: 0.42 * k, sway: -0.09 * k, lean: 0.24, shiftF: 0.05 }, last ? 'in' : 'inOut');
      a.pulse('h', f - 1, -0.02, 1.5, 0, 2.5);
      const at = last ? c.at : (q: number) => aim(q, i, k);
      a.hand(h, f - (last ? 4 : 3), f, at, { ease: 'in', elbow: [0.35, -0.8, -0.3] });
      if (!last) {
        // Back on the same line, lower, while the other one goes over it.
        a.hand(h, f + 0.7, f + EVERY, { right: 0.1 * k, up: 0.44, forward: 0.2 }, { ease: 'out', elbow: [0.4, -1, -0.2] });
        b.pulse('neckF', f, -0.17, 1.2, 0, 3.2).pulse('headPitch', f, -0.16, 1.2, 0, 3.4).pulse('neckR', f, 0.12 * k * m * b.m, 1.2, 0, 3.2);
        // While he already ducks or covers up, nobody can say what the last but one touches.
        if (c.hit - f > 6 || !findAnswer(c.answer)?.avoids || c.missed) hits.push({ frame: f, at: aim(f, i, k), dir: c.dir, power: 0.24, kind: 'punch' as const, by: a.name, on: b.name, ...(c.missed && c.hit - f < 7 ? { missed: true } : {}) });
        const s = spot(a, h === 'back' ? 'front' : 'back', ahead([near0[0], 0, near0[1]], c.dir, back(f + EVERY * 1.3)), y); a.step(h === 'back' ? 'front' : 'back', f + 0.2, f + EVERY - 0.3, s.at, s.yaw, { heel: s.heel, height: 0.025 });
      }
    }
    b.face('worried', first - 4, 0.6);
    room(a, b, c.hit);
    a.hand('back', c.hit, c.hit + 2, add(c.at, mul(c.dir, c.missed ? 0.12 : 0.05)), { ease: 'out' }).pivot('back', c.hit - 3, c.hit, y - 0.15 * m, 0.9);
    guard(a, c.hit + 2, c.hit + 11);
    plant(a, c.hit + 3, 9, { yaw: y });
    return { at: c.at, end: c.hit + 10, hits };
  },
});
const near2 = (now: number, goal: number) => Math.atan2(Math.sin(goal - now), Math.cos(goal - now));

// ---------------------------------------------------------------- the head is not there
const straight = (m: { zone: string; kind: string; direction: Vec3; with?: string[]; holds?: boolean; start?: number | [number, number]; frames: { wind: number } }) => m.kind === 'punch' && !m.with && !m.holds && m.frames.wind < 20 && (m.zone === 'head' || m.zone === 'chin');
defineAnswer('slip', { avoids: true, own: true, sized: true, time: 5, needs: 0.28, words: ['slips', 'slips the punch', 'moves the head'], against: (m) => straight(m) && Math.abs(m.direction[0]) < 0.4 && m.direction[1] < 0.5, perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame; const t = Math.max(h - 5, b.start); const p = b.rootAt(h); const v = toView(b, h);
  b.cut(t);
  // His head is nearer to the viewer than the arm: drawn figures are flat cards, so it has to be said who is in front.
  a.layer(h - 4, h + 9, -0.24);
  // Off the line by one head, to the side of the viewer, a little down and forward: the arm goes past the ear, over the shoulder.
  b.set(t, h - 0.6, { sway: 0.4 * v * size, neckR: 0.2 * v * size, shiftR: 0.1 * v * size, lean: standing(b).lean + 0.25 * size, h: b.build.hip - 0.08 - 0.15 * size, headPitch: -0.12 * size, hip: -standing(b).turn - 0.25 * v * size, twist: -0.2 * v * size, headRoll: -0.12 * v * size, alive: 0 }, 'out');
  b.go(t, h, at2(p)); plant(b, t, 6, { at: at2(p), yaw: b.value('yaw', t), height: 0.02, wide: 1.08 });
  // A master does not even lift his hands for it.
  if ((b.ways?.rank ?? 0) < 0.6) for (const q of HALVES) b.hand(q, t, h - 1, { right: side(q) * 0.12, up: 0.56, forward: 0.33 }, { ease: 'out', elbow: [0.3, -1, 0] });
  b.face('smug', h + 3, 0.2).face('angry', h + 15, 0);
  // The weight now sits on that leg: whatever he strikes next comes from there.
  b.set(h + 2, h + 5, { sway: 0.3 * v * size, neckR: 0.05 * v });
  guard(b, h + 5, h + 12);
  return { free: h + 5 };
} });
defineAnswer('weave', { avoids: true, own: true, sized: true, time: 6, needs: 0.3, words: ['weaves', 'bobs and weaves', 'rolls under the hook', 'bobs under'], against: (m) => straight(m) && Math.abs(m.direction[0]) >= 0.3, perform: (b, a, hit, _m, size = 1) => {
  const h = hit.frame; const t = Math.max(h - 7, b.start); const p = b.rootAt(h); const v = toView(b, h);
  b.cut(t);
  // A letter U: down on the one side, under the arm with both knees, up on the other side.
  const low = b.build.hip * (1 - 0.5 * Math.min(1.15, size)); const to = ahead(p, dirTo(a, b, h), 0.17 * size);
  b.set(t, h - 0.8, { h: low, lean: 0.28 + 0.14 * size, hip: -0.25, twist: 0, neckF: 0.1, headPitch: -0.32 * size, alive: 0 }, 'out');
  b.key('sway', t, t + 3, -0.3 * v * size, 'out').key('sway', t + 3, h + 5, 0.34 * v * size, 'inOut').key('shiftR', t, t + 3, -0.05 * v * size).key('shiftR', t + 3, h + 5, 0.09 * v * size);
  b.go(t, h - 1, to); plant(b, t, 7, { at: to, yaw: b.value('yaw', t), first: 'back', wide: 1.3, height: 0.02 });
  if ((b.ways?.rank ?? 0) < 0.6) for (const q of HALVES) b.hand(q, t, h - 2, { right: side(q) * 0.12, up: 0.58, forward: 0.32 }, { ease: 'out', elbow: [0.3, -1, 0] });
  b.set(h + 1, h + 6, { h: b.build.hip - 0.1, lean: 0.26, headPitch: 0 });
  b.face('smug', h + 5, 0.2).face('angry', h + 17, 0);
  guard(b, h + 7, h + 14); plant(b, h + 8, 7, { at: to, yaw: b.value('yaw', t) });
  return { free: h + 7 };
} });
defineAnswer('shoulder roll', { avoids: true, own: true, kind: 'block', time: 5, needs: 0.45, words: ['rolls with the shoulder', 'rolls it off the shoulder', 'philly shell'], against: (m) => straight(m) && m.power < 0.85 && Math.abs(m.direction[0]) < 0.4,
  meet: (b, _a, at, d) => { const q = add(at, mul(flat(d), 0.02)); return [q[0], b.actor.groundAt(q[0], q[2]) + b.build.hip - 0.13 + b.build.shoulder * 0.96 + 0.04, q[2]]; },
  perform: (b, a, hit) => {
    const h = hit.frame; const t = Math.max(h - 6, b.start);
    b.cut(t);
    // The side turns to the blow, the chin hides behind the shoulder, the front hand lies over the belly.
    b.set(t, h - 0.8, { hip: -1.25, twist: -0.35, lean: -0.26, sway: -0.06, h: b.build.hip - 0.13, shiftF: -0.05, neckF: -0.06, headPitch: 0.25, alive: 0 }, 'out');
    b.hand('front', t, h - 1, { right: 0.02, up: 0.12, forward: 0.2 }, { ease: 'out', elbow: [0.9, -0.2, 0.2] }).hand('back', t, h - 1, { right: 0.14, up: 0.56, forward: 0.2 }, { ease: 'out', elbow: [0.4, -1, 0] });
    // Exactly so near that the fist lands on the shoulder.
    const d = dirTo(a, b, h); const s = add(b.shoulder(h, 'front'), mul(d, -0.055)); const k = dot(sub(hit.at, s), d);
    const to = bringTo(b, t, h, s, add(s, mul(d, k)), 0.3); plant(b, t, 7, { at: to, yaw: b.value('yaw', t), first: 'back', height: 0.02 });
    // It slides off upward while the hip turns with it.
    const R = mul(rightOfDir(d), a.m); const q: Half = dot(sub(a.handAt(h, 'front'), hit.at), sub(a.handAt(h, 'front'), hit.at)) < dot(sub(a.handAt(h, 'back'), hit.at), sub(a.handAt(h, 'back'), hit.at)) ? 'front' : 'back';
    a.hand(q, h, h + 4, add(hit.at, add(mul(R, q === 'back' ? -0.14 : 0.14), add([0, 0.15, 0], mul(d, 0.1)))), { ease: 'out' });
    b.set(h, h + 4, { hip: -1.45, twist: -0.45, lean: -0.32 }, 'out').pulse('h', h, -0.025, 2, 0, 5);
    b.face('smug', h + 3, 0.3).face('angry', h + 17, 0);
    guard(b, h + 5, h + 13);
    return { free: h + 5 };
  } });
/** The famous one: nothing happens. He looks as if he had not noticed, and then the legs do not get the message any more. */
defineAnswer('late knees', { down: true, words: ['legs give way later', 'goes down a moment later', 'delayed knockdown', 'does not notice it yet'], perform: (b, a, hit) => {
  const t = hit.frame; const wait = 15;
  b.cut(t);
  const low = hit.at[1] < b.shoulder(t, 'front')[1] - 0.05;
  if (low) b.set(t, t + 3, { lean: 0.16, sway: 0.08 }, 'out'); else snapHead(b, t, hit.dir, 0.65, 1);
  b.face(OUCH, t, 1).face('shock', t + 6, 0);
  b.set(t, t + 4, { h: b.build.hip - 0.05, hip: -0.1, twist: 0, alive: 0, look: 0.6 }, 'out').set(t + 6, t + 10, { lean: 0, sway: 0 });
  for (const h of HALVES) b.hand(h, t + 3, t + 11, { right: side(h) * 0.2, up: 0.16, forward: 0.16 });
  shuffle(b, t + 1, ahead(b.rootAt(t), flat(hit.dir), 0.1), 7, { yaw: b.value('yaw', t) });
  // One breath of nothing, a small wobble, the knees.
  const go = t + wait;
  b.pulse('sway', go - 5, 0.12, 3, 0, 4, 'inOut').pulse('h', go - 4, -0.05, 3, 0, 3, 'inOut');
  b.face('dizzy', go - 2, 0);
  if (low) for (const h of HALVES) b.hand(h, go - 3, go + 2, { right: side(h) * 0.05, up: 0.12, forward: 0.16 }, { ease: 'out', elbow: [1, -0.2, 0] });
  const on = kneel(b, go, 9);
  b.set(go, on + 2, { lean: low ? 0.7 : 0.15, neckF: 0.3, headPitch: 0.3 });
  const fall = on + 9; const P = b.rootAt(fall); const yaw = b.value('yaw', fall); const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  b.key('flip', fall, fall + 11, Math.PI / 2, 'in').key('h', fall, fall + 11, 0.12, 'in').go(fall, fall + 11, ahead(P, f, 0.25), 'in').set(fall, fall + 9, { lean: 0, neckF: 0, headPitch: 0, look: 0 }).pulse('h', fall + 11, 0.03, 3, 0, 4);
  HALVES.forEach((h, i) => { b.hand(h, fall + 3, fall + 12 + i, { right: h === 'front' ? -0.3 : 0.24, up: h === 'front' ? 0.6 : 0.1, forward: 0.1 }, { ease: 'in' }); b.foot(h, fall + 2, fall + 12, b.legAt(h, 0.12, -0.66, 0.03, [0.35, -1, 0.35]), { knee: [0.5, 0, -0.2] }); });
  b.down = true;
  const end = givesFloor(a, b, t + 4);
  return { free: fall + 20, ...(end ? { end } : {}), hits: [{ frame: on, at: add(b.rootAt(on), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.25, kind: 'fall', on: b.name, by: hit.by }, { frame: fall + 11, at: add(b.rootAt(fall + 11), [0, 0.02, 0]), dir: [0, -1, 0], power: 0.45, kind: 'fall', on: b.name, by: hit.by }] };
} });

// ---------------------------------------------------------------- between the blows
defineAct('bobs', { words: ['bobs the head', 'head movement', 'moves his head'], perform: (f, _o, t, n) => {
  const N = Math.round((n ?? 1.2) * 30); const v = toView(f, t); const w = (q: number) => ((q - t) / 20) * Math.PI * 2; const k = (q: number) => smooth((q - t) / 6) * (1 - smooth((q - t - N + 8) / 8));
  f.key('alive', t, t + 4, 0.35);
  f.key('sway', t, t + 4, (q) => 0.36 * Math.sin(w(q)) * v * k(q)).key('h', t, t + 4, (q) => f.build.hip - standing(f).low - 0.1 * (0.5 - 0.5 * Math.cos(w(q) * 2)) * k(q)).key('lean', t, t + 4, (q) => standing(f).lean + 0.12 * (0.5 - 0.5 * Math.cos(w(q) * 2)) * k(q)).key('neckR', t, t + 4, (q) => 0.12 * Math.sin(w(q) + 0.5) * v * k(q));
  guard(f, t + N - 2, t + N + 5);
  return t + N;
} });
defineAct('dances', { words: ['light feet', 'dances round', 'in and out', 'footwork'], perform: (f, o, t, n) => {
  // In, out, and round: small quick steps on the balls of the feet.
  const d = dirTo(f, o, t); const p = f.rootAt(t); const at = (k: number): [number, number] => [p[0] + d[0] * k, p[2] + d[2] * k];
  shuffle(f, t, at(0.16), 6); shuffle(f, t + 7, at(-0.14), 6); f.nudge('front', t + 5, [0, 0, 0.1], 2, 0, 4);
  return circle(f, t + 14, (n ? (n * Math.PI) / 180 : 0.22) * (f.m > 0 ? 1 : -1), { frames: 18 });
} });
defineAct('touches gloves', { words: ['fist bump', 'bumps fists', 'shakes gloves'], perform: (f, o, t) => {
  const mid = (q: number): Vec3 => { const a = f.bones(q); const b = o.bones(q); return mul(add(add(a.hips, mul(a.trunk.u, 0.4)), add(b.hips, mul(b.trunk.u, 0.4))), 0.5); };
  const D = Math.hypot(o.rootAt(t)[0] - f.rootAt(t)[0], o.rootAt(t)[2] - f.rootAt(t)[2]); const F = 12; let go = t;
  if (D > 1.04) { const k = (D - 1.02) / 2; for (const [x, y] of [[f, o], [o, f]] as const) { const d = dirTo(x, y, t); const p = x.rootAt(t); shuffle(x, t, [p[0] + d[0] * k, p[2] + d[2] * k], F); } go = t + F; }
  for (const [x, y] of [[f, o], [o, f]] as const) { const d = dirTo(x, y, go); x.key('alive', go, go + 4, 0); x.hand('front', go, go + 7, (q) => add(mid(q), mul(d, -0.035)), { ease: 'inOut', elbow: [0.4, -1, 0] }).hand('front', go + 7, go + 9, (q) => add(mid(q), mul(d, -0.09)), { ease: 'out' }).hand('front', go + 9, go + 11, (q) => add(mid(q), mul(d, -0.035)), { ease: 'in' }); x.pulse('headPitch', go + 6, 0.24, 5, 2, 6, 'inOut').pulse('lean', go + 3, 0.1, 5, 4, 7, 'inOut'); guard(x, go + 15, go + 24); x.free = Math.max(x.free, go + 22); }
  return { end: go + 22, hits: [{ frame: go + 7, at: mid(go + 7), dir: dirTo(f, o, go), power: 0.1, kind: 'block', by: f.name, on: o.name }] };
} });
defineAct('shows the chin', { words: ['drops his hands', 'chin out', 'hit me', 'showboats'], perform: (f, _o, t) => {
  f.face('smug', t + 2, 0.8);
  f.set(t, t + 7, { lean: 0.28, neckF: 0.22, headPitch: -0.3, hip: -0.05, twist: 0, h: f.build.hip - 0.06 }, 'out');
  for (const h of HALVES) f.hand(h, t, t + 8, { right: side(h) * 0.32, up: 0.04, forward: -0.14 }, { elbow: [1, -0.2, -0.6] });
  f.pulse('headRoll', t + 9, 0.22, 4, 1, 4, 'inOut').pulse('headRoll', t + 17, -0.22, 4, 1, 4, 'inOut').pulse('sway', t + 9, 0.12, 5, 0, 5, 'inOut').pulse('sway', t + 17, -0.12, 5, 0, 5, 'inOut');
  guard(f, t + 28, t + 36); f.face('angry', t + 32, 0);
  return t + 32;
} });
defineAct('shadow boxes', { words: ['warms up', 'boxes the air'], perform: (f, _o, t) => {
  f.key('alive', t, t + 3, 0.4);
  const blow = (h: Half, f0: number, up: number, o: Record<string, number>) => { f.hand(h, f0, f0 + 3, { right: 0.02 * side(h), up, forward: 0.58 }, { ease: 'in', elbow: [0.4, -0.8, -0.3] }).set(f0, f0 + 3, o, 'in'); const s = standing(f).hands[h]; f.hand(h, f0 + 4, f0 + 9, { right: s[0], up: s[1], forward: s[2] }, { ease: 'out', elbow: standing(f).elbows?.[h] }); };
  blow('front', t + 3, 0.56, { hip: -0.9, twist: -0.4, lean: 0.24 }); blow('front', t + 11, 0.56, { hip: -0.9, twist: -0.4, lean: 0.26 }); blow('back', t + 16, 0.55, { hip: 0.2, twist: 0.5, lean: 0.32 });
  guard(f, t + 21, t + 28, { only: 'body' });
  f.key('sway', t + 28, t + 32, 0.3 * toView(f, t)).key('sway', t + 33, t + 38, -0.3 * toView(f, t)).pulse('h', t + 28, -0.1, 4, 2, 5, 'inOut');
  guard(f, t + 38, t + 45);
  return t + 42;
} });
defineStyle('ring', { stance: 'pugilist', tempo: 0.9, gap: 1.45 });
