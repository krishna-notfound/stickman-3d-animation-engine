/**
 * Krav Maga: looks as if he wanted no trouble, both palms open. Then everything at once, straight, always forward, the guard and the blow in one
 * movement. Then two steps back, and a look round for the next one.
 */
import { add, clamp, dot, mul, norm, sub, type Vec3 } from '../../math.ts';
import { ahead } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type Performed } from '../moves.ts';
import type { FootAt, Half } from '../rig.ts';
import { defineArt } from '../skill/arts.ts';
import { flat, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { shuffle, spot } from '../steps.ts';
import { bodySpot, dirTo, headSpot, punch, rightOfDir } from '../strikes.ts';
import { again, arriving, counted, HALVES, headOr, near, overlap, side, smooth, takes } from './street-kit.ts';
import './street-stances.ts';
import './thai.ts';

const STYLE = ['krav maga'];
defineMove('palm heel', {
  styles: STYLE, words: ['palm strike', 'heel of the hand', 'open hand to the chin'], kind: 'punch', distance: 0.84, frames: { wind: 8, recover: 7 }, zone: 'chin', direction: [0, 0.35, 0.95], power: 0.52, often: 2, answers: { hit: ['snap', 'stagger', 'down'], avoid: ['back', 'parry', 'block', 'slip', 'lean'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.72),
  // Straight from where the hand was already: nobody sees it begin.
  perform: arriving(punch({ hand: 'back', strike: 2.8, hold: 2, open: true, wind: { hip: -0.45, twist: -0.12, lean: 0.02, h: -0.08, shiftF: -0.02 }, land: { hip: 0.25, twist: 0.5, lean: 0.24, h: -0.07, shiftF: 0.17 }, load: [0.13, 0.4, 0.26], elbow: [0.35, -1, -0.1], drive: 1, through: [0, 0.04, 0.08] })),
});
/** One storm of a second and a half: palm, palm, elbow, knee, each one nearer, and the other one only goes back. */
defineMove('burst', {
  styles: STYLE, words: ['krav burst', 'everything at once', 'overwhelms him', 'palm elbow knee'], kind: 'kick', distance: 0.52, frames: { wind: 30, recover: 12 }, zone: 'body', direction: [0, 0.4, 0.95], power: 0.75, part: 'end', often: 0.8, needs: 0.3, asWritten: true, answers: { hit: ['fold', 'down', 'late knees'], avoid: ['back', 'sidestep', 'block'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.3, 0.02),
  perform: (a, b, t, c) => {
    const H = c.hit; const m = a.m; const hip = a.build.hip; const R = rightOfDir(c.dir); const k0 = a.build.arm / 0.265;
    // Contacts, and the distance at each of them.
    const F = [H - 21, H - 14, H - 7, H]; const step = 0.09; const start = b.rootAt(F[0]); const yb = b.value('yaw', t);
    const back = (f: number) => step * clamp((f - F[0]) / 7, 0, 3);
    b.key('alive', F[0] - 5, F[0] - 1, 0).go(F[0] - 0.01, F[0], (f) => ahead(start, c.dir, back(f)), 'linear');
    for (let i = 0; i < 3; i++) for (const [h, k] of [['back', 0.4], ['front', 3.4]] as const) { const f0 = F[i] + k; const s = spot(b, h, ahead(start, c.dir, back(f0 + 5)), yb); b.step(h, f0, f0 + 3.2, s.at, s.yaw, { heel: s.heel, height: 0.03 }); }
    b.set(F[0], F[0] + 3, { lean: -0.12, h: b.build.hip - 0.07, hip: -0.2 });
    for (const [h, f] of [['front', F[0] + 2], ['back', F[1]]] as const) b.hand(h, f, f + 5, { right: side(h) * 0.24, up: 0.58, forward: 0.26 }, { ease: 'out', elbow: [0.8, -0.8, 0.1] });
    b.face('shock', F[0], 1).face('ouch', F[1], 1);
    const yaw = near(a.value('yaw', t), yawOf(c.dir)); const undo = a.mark(); const mine: NonNullable<Performed['hits']> = [];
    const aim = [[0, 0.7], [-0.35, 0.25], [0.35, 0.3]].map(([x, y]) => (f: number) => headOr(a, b, f, c.dir, headSpot(b, f, c.dir, x * m, y)));
    const target = again(a, b, c, (q) => bodySpot(b, q, c.dir, clamp(0.3 - (b.build.hip - a.build.hip) * 1.4, -0.25, 0.5), 0.02));
    const gaps = [0.8 * (0.4 + 0.6 * k0), 0.76 * (0.4 + 0.6 * k0), 0.64 * (0.4 + 0.6 * k0), c.gap];
    const kneeAt = (f: number): FootAt => { const q = a.bones(f); const s = a.side('back', f) === 'R' ? 1 : -1; const joint = add(q.hips, mul(q.pelvis.r, s * a.build.waist * 0.45)); const to = norm(sub(target, joint)); const L = a.build.leg; const d = norm([-0.15 * c.dir[0], -1, -0.15 * c.dir[2]]); return { p: add(add(add(joint, mul(to, L)), [-c.dir[0] * L * 0.62, -L * 0.74, -c.dir[2] * L * 0.62]), mul(d, a.build.foot)), d, g: 0 }; };
    const write = () => {
      const at = (f: number): [number, number] => { const i = clamp((f - F[0]) / 7, 0, 3); const j = Math.min(2, Math.floor(i)); const g = gaps[j] + (gaps[j + 1] - gaps[j]) * smooth(i - j); return ahead(start, c.dir, back(f) - g); };
      a.key('alive', t, t + 3, 0).key('yaw', t, F[0] - 1, yaw).go(t, F[0], at(F[0]), 'fall').go(F[0], F[0] + 0.01, at, 'linear');
      a.set(t, F[0] - 3, { hip: -0.4, twist: -0.1, lean: 0.04, h: hip - 0.08 }).set(F[0] - 3, F[0], { hip: 0.2, twist: 0.48, lean: 0.2, shiftF: 0.12, h: hip - 0.06 }, 'in');
      a.set(F[1] - 4, F[1], { hip: -0.7, twist: -0.42, lean: 0.18 }, 'in').set(F[2] - 4, F[2], { hip: 0.35, twist: 0.75, shiftF: 0.08 }, 'in').key('lean', F[1] + 1, F[2] - 2, -0.1).key('neckF', F[1] + 1, F[2] - 2, -0.12).key('neckF', F[2] + 1, F[3], 0).set(F[3] - 5, F[3] - 2, { hip: -0.2, twist: 0, lean: 0.12, h: hip - 0.06, shiftF: 0 }).set(F[3] - 2.5, F[3], { hip: 0.4, lean: -0.36, h: hip + 0.03, shiftF: 0.16 }, 'in');
      // Feet: one step for each blow.
      const foot = (h: Half, f0: number, f1: number) => { const s = spot(a, h, at(f1 + 2), yaw); a.step(h, f0, f1, s.at, s.yaw, { heel: s.heel, height: 0.035 }); };
      foot('front', t + 1, F[0] - 1); foot('back', F[0], F[0] + 5); foot('front', F[1] - 2, F[1] + 2); foot('back', F[1] + 2, F[2] - 1); foot('front', F[2], F[3] - 3);
      a.foot('back', F[3] - 5, F[3] - 2, a.legAt('back', 0.08, -0.46, 0.02, [0, -0.9, -0.2]), { ease: 'inOut', knee: [0, 0.4, 1] }).foot('back', F[3] - 2, F[3], kneeAt, { ease: 'fall', knee: [0, 0.6, 1] });
      // The hand that has struck goes back over the other one.
      const strike = (h: Half, f: number, to: (q: number) => Vec3, elbow: Vec3) => a.hand(h, f - 3, f, to, { ease: 'in', elbow }).hand(h, f + 1, f + 6, { right: side(h) * 0.14, up: 0.46, forward: 0.26 }, { ease: 'out', elbow: [0.5, -1, -0.1] });
      a.hand('back', t, F[0] - 3, { right: 0.13, up: 0.42, forward: 0.26 }).hand('front', t, F[0] - 1, { right: -0.13, up: 0.5, forward: 0.3 });
      strike('back', F[0], aim[0], [0.35, -1, -0.1]); a.hand('front', F[1] - 6, F[1] - 3, { right: -0.26, up: 0.62, forward: 0.12 }, { ease: 'out', elbow: [0.9, 0.2, -0.3] }); strike('front', F[1], aim[1], [0.7, -0.4, -0.2]);
      a.hand('back', F[2] - 5, F[2] - 3, { right: 0.24, up: 0.5, forward: 0.12 }, { ease: 'out', elbow: [1, 0.3, -0.5] }).hand('back', F[2] - 3, F[2], (q) => add(aim[2](q), add(mul(R, -0.09 * m), mul(c.dir, 0.03))), { ease: 'in', elbow: [1, 0.35, 0.6] }).hand('back', F[2], F[2] + 3, (q) => add(aim[2](q), add(mul(R, -0.28 * m), mul(c.dir, -0.05))), { ease: 'out', elbow: [1, 0.35, 0.6] });
      for (const h of HALVES) a.hand(h, F[3] - 4 + (h === 'back' ? 1 : 0), F[3] - 1, { right: side(h) * 0.2, up: 0.6, forward: 0.36 }).hand(h, F[3] - 1, F[3] + 2, { right: side(h) * 0.28, up: 0.22, forward: 0.1 }, { ease: 'out' });
    };
    // Every one of the four must arrive: the distances are found one after the other.
    for (let i = 0; i < 6; i++) {
      undo(); write();
      const p = a.look(F[3]); const knee = a.side('back', F[3]) === 'R' ? p.legR.mid : p.legL.mid; let bad = dot(sub(target, knee), c.dir); gaps[3] = clamp(gaps[3] - bad * 0.9, 0.32, 0.9);
      const q = a.look(F[2]); const l = a.side('back', F[2]) === 'R' ? q.armR : q.armL; const e = dot(sub(aim[2](F[2]), mul(add(l.mid, l.end), 0.5)), c.dir); gaps[2] = clamp(gaps[2] - e * 0.8 + Math.max(0, overlap(a, b, F[2]) + 0.01), 0.5, 0.95); bad = Math.max(Math.abs(bad), Math.abs(e));
      for (const j of [0, 1]) { const far = Math.hypot(...sub(aim[j](F[j]), a.shoulder(F[j], j ? 'front' : 'back'))) - a.build.arm * 2 * 1.02; if (far > 0 || far < -0.06) { gaps[j] = clamp(gaps[j] - far * 0.9, 0.56, 1.1); bad = Math.max(bad, Math.abs(far) - 0.03); } }
      if (bad < 0.014) break;
    }
    const thrown = [[0.62, 0.3], [0.5, 0.55], [0.75, 0.5]];
    thrown.forEach(([k, up], i) => { const d = norm(add(mul(c.dir, 1), add(mul(R, i === 0 ? 0 : (i === 1 ? 0.6 : -0.6) * m), [0, up, 0]))); b.pulse('neckF', F[i], -0.5 * k, 1.6, 0, 5).pulse('headPitch', F[i], -0.45 * k, 1.6, 0, 5.5).pulse('neckR', F[i], (i === 0 ? 0 : i === 1 ? -0.4 : 0.4) * k * m * b.m * -1, 1.6, 0, 5).pulse('lean', F[i], -0.16 * k, 2, 0, 5); mine.push({ frame: F[i], at: aim[i](F[i]), dir: d, power: 0.4 + i * 0.05, kind: 'punch', by: a.name, on: b.name }); });
    // He is on his way out already when the elbow comes: nobody counts it.
    const leaves = c.missed;
    { const q = a.look(F[2]); const l = a.side('back', F[2]) === 'R' ? q.armR : q.armL; mine[2].at = add(mul(aim[2](F[2]), 0.35), mul(add(mul(l.mid, 0.5), mul(l.end, 0.5)), 0.65)); }
    if (leaves) mine.pop();
    const e = spot(a, 'back', ahead(a.rootAt(H), c.dir, 0), yaw); a.foot('back', H + 2, H + 5, a.legAt('back', 0.08, -0.44, 0.1, [0, -0.7, 0.6]), { knee: [0.1, 0.4, 1] }).step('back', H + 5, H + 9, e.at, e.yaw, { heel: e.heel, height: 0.02 });
    a.pivot('front', H - 2, H, yaw, 0.5);
    const p = a.look(H); const met = a.side('back', H) === 'R' ? p.legR.mid : p.legL.mid;
    guard(a, H + 4, H + 13);
    return { at: c.missed ? target : add(mul(target, 0.2), mul(met, 0.8)), end: H + 11, hits: mine };
  },
});

/** Number one of this art: the forearm stops the blow and the other fist lands on the same frame. */
defineAnswer('block and hit', { avoids: true, own: true, kind: 'block', time: 6, needs: 0.35, words: ['blocks and hits', 'stops it and hits', 'hits at the same time', 'simultaneous counter'], against: (m) => m.kind === 'punch' && !m.with && !m.holds && !m.start && m.frames.wind < 20 && m.zone !== 'legs' && m.direction[1] < 0.6,
  meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.15)),
  perform: (b, a, hit) => {
    const h = hit.frame; const t = Math.max(h - 6, b.start); const to = dirTo(b, a, h); const R = rightOfDir(to); const p = b.rootAt(h); const yaw = near(b.value('yaw', h), yawOf(to));
    // The arm on the side from which the blow comes stops it, the other one strikes. A straight one is taken by the front arm.
    const s0 = dot(hit.dir, R); const half: Half = Math.abs(s0) > 0.35 ? (b.side('front') === (s0 > 0 ? 'L' : 'R') ? 'front' : 'back') : 'front'; const other: Half = half === 'front' ? 'back' : 'front';
    const low = hit.at[1] < b.shoulder(h, 'front')[1] - 0.08;
    b.cut(t); const undo = b.mark(); const aim = headSpot(a, h, to, 0, 0.28);
    // Always forward, never back: when he is near already, the arm stays bent.
    let go = 0.08; let lean = 0.2;
    const write = () => {
      const at = ahead(p, to, go); b.go(t, h, at, 'in'); b.key('yaw', t, h, yaw); b.key('alive', t, t + 2, 0);
      const f = spot(b, 'front', at, yaw, 1.15); b.step('front', t, h - 0.5, f.at, f.yaw, { height: 0.04 }); const q = spot(b, 'back', at, yaw, 1.15); b.step('back', h + 1, h + 6, q.at, q.yaw, { heel: q.heel, height: 0.03 });
      b.set(t, h - 3, { hip: other === 'back' ? -0.7 : 0.2, twist: 0, lean: 0.02, h: b.build.hip - 0.1, sway: 0 }, 'out').set(h - 3, h, { hip: other === 'back' ? 0.2 : -0.8, twist: other === 'back' ? 0.5 : -0.4, lean, shiftF: 0.12, h: b.build.hip - 0.09 }, 'in');
      // The forearm stands at right angles in the way of the blow.
      b.hand(half, t, h - 0.8, add(hit.at, add([0, low ? -0.1 : 0.13, 0], add(mul(flat(hit.dir), 0.04), mul(R, 0)))), { ease: 'out', elbow: low ? [0.9, 0.2, 0.2] : [0.9, -0.8, 0.3] });
      b.hand(other, t, h - 3, { right: side(other) * 0.13, up: 0.44, forward: 0.22 }, { ease: 'out' }).hand(other, h - 3, h, aim, { ease: 'in', elbow: [0.4, -0.9, -0.2] });
    };
    for (let i = 0; i < 6; i++) { undo(); write(); const far = Math.hypot(...sub(aim, b.shoulder(h, other))) - b.build.arm * 2 * 1.04; if (far < 0.008 && (far > -0.12 || go <= 0)) break; go = clamp(go + far * 0.95, 0, 0.42); }
    // Two big heads need their room, and his own stays behind the arm that stops the blow: when the other one falls into it, he meets him where he stands, or a hand further back.
    for (let i = 0; i < 7; i++) { const over = Math.max(overlap(a, b, h) + 0.01, b.build.head + 0.035 - Math.hypot(...sub(hit.at, b.headAt(h)))); if (over < 0.004) break; if (lean > -0.18) lean = Math.max(-0.18, lean - over * 1.8); else go -= over * 1.1; undo(); write(); }
    b.hand(other, h, h + 2, add(aim, mul(to, 0.07)), { ease: 'out' }).hand(half, h, h + 4, { right: side(half) * 0.2, up: 0.5, forward: 0.32 }, { ease: 'out', elbow: [0.9, -0.8, 0.3] });
    if (other === 'back') b.pivot('back', h - 3, h, yaw - 0.15 * b.m, 0.7);
    b.face('effort', t, 0.5).face('angry', h + 8, 0);
    guard(b, h + 4, h + 11);
    const end = takes(a, h, to, 0.7);
    return { free: h + 5, end, hits: [counted(b, a, h, aim, to, 0.5)] };
  } });

defineAct('looks round', { words: ['scans', 'checks for others', 'looks for the next one', 'steps back and looks round'], perform: (f, o, t) => {
  // Two steps out of it, the hands stay up, and the head goes to both sides: is there another one?
  const d = dirTo(o, f, t); const p = f.rootAt(t); shuffle(f, t, ahead(p, d, 0.34), 9, { yaw: f.value('yaw', t) }); shuffle(f, t + 10, ahead(p, d, 0.62), 9, { yaw: f.value('yaw', t) });
  f.key('look', t + 8, t + 12, 0.15).pulse('headYaw', t + 12, 1.15, 6, 7, 6, 'inOut').pulse('twist', t + 12, 0.25, 7, 6, 6, 'inOut').pulse('headYaw', t + 27, -1.15, 6, 7, 7, 'inOut').pulse('twist', t + 27, -0.25, 7, 6, 7, 'inOut').key('look', t + 42, t + 48, 1);
  return t + 48;
} });
defineAct('calms him down', { words: ['easy easy', 'wants no trouble', 'hands up peacefully', 'de-escalates'], perform: (f, o, t) => {
  const d = dirTo(o, f, t); shuffle(f, t, ahead(f.rootAt(t), d, 0.22), 12, { yaw: f.value('yaw', t) }); f.face('worried', t, 0.4);
  f.set(t, t + 8, { lean: -0.06, h: f.build.hip - 0.01, hip: -0.1, twist: 0 });
  for (const h of HALVES) f.hand(h, t, t + 8, (q) => { const c = f.bones(q); const w = Math.max(0, Math.sin(((q - t - 8) / 9) * Math.PI * 2)) * (q > t + 8 ? 1 : 0); return add(add(c.hips, mul(c.trunk.u, 0.42 - 0.06 * w)), add(mul(c.trunk.f, 0.42), mul(c.trunk.r, side(h) * f.mAt(q) * 0.17))); }, { elbow: [0.4, -1, -0.1] });
  f.pulse('headYaw', t + 10, 0.35, 5, 0, 5, 'inOut').pulse('headYaw', t + 20, -0.35, 5, 0, 5, 'inOut'); guard(f, t + 34, t + 42); f.face('angry', t + 40, 0);
  return t + 38;
} });
defineStyle('krav maga', { stance: 'ready hands', gap: 1.3 });
defineArt('krav maga', {
  words: ['krav', 'self defence', 'self defense', 'close combat', 'military fighting'],
  about: 'Harmless open hands, then everything at once and always forward; blocks and hits in one movement, and looks round after it',
  stance: 'ready hands',
  moves: { 'palm heel': 2.4, elbow: 1.8, 'long knee': 1.6, 'front kick': 1, stomp: 0.6, headbutt: 0.4, burst: 0.7, push: 0.4 },
  answers: { 'block and hit': 4, block: 1.6, parry: 1, sidestep: 0.6, 'catches the leg': 0.8, back: 0.1, lean: 0.1, duck: 0.3 },
  combos: [['palm heel', 'elbow'], ['palm heel', 'elbow', 'long knee'], ['front kick', 'palm heel'], ['stomp', 'palm heel', 'elbow'], ['elbow', 'long knee']],
  finishes: ['burst', 'long knee', 'elbow', 'palm heel'],
  distance: 1.2, rest: [14, 30], circles: 0.15,
  acts: { opens: ['calms him down'], between: ['waits', 'closes in'], teases: ['calms him down'], wins: ['looks round'] },
  weak: { far: 1.4, near: 0.7, punch: 0.75 },
});
