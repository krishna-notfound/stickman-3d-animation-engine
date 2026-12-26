/** Drunken style: always nearly falling, and every fall is an attack. One hand holds a cup that nobody sees; there is tea in it. */
import { OUCH } from '../answers.ts';
import { launch, lies } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type Hit, type MoveCall, type Performed } from '../moves.ts';
import type { Fighter } from '../rig.ts';
import { yawOf } from '../space.ts';
import { defineStance } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bodySpot, dirTo, headSpot, punch, rightOfDir } from '../strikes.ts';
import { defineArt } from '../skill/arts.ts';
import { add, ahead, elbowed, gait, guard, HALVES, mul, near, norm, reachable, type Spot } from './kit.ts';
import type { Vec3 } from '../../math.ts';

defineStance('drunken', {
  front: [-0.05, 0.14, -0.35, 0], back: [0.1, -0.16, 0.9, 0], low: 0.09, turn: 0.35, lean: 0.0,
  hands: { front: [-0.12, 0.64, 0.42], back: [0.3, 0.3, -0.22] }, elbows: { front: [1, -0.1, 0], back: [1, -0.3, -0.4] }, alive: 1,
  // The body falls to one side, a foot is thrown under it, and then to the other side.
  goes: gait({ length: 0.3, lift: 0.08, weave: 0.13, body: (a, t0, t1, i, back) => { const T = t1 - t0; const s = i % 2 ? -1 : 1; a.pulse('sway', t0, 0.34 * s, T * 0.6, 0, T * 0.9, 'inOut').pulse('lean', t0, back ? -0.22 : 0.26, T * 0.5, 0, T * 0.8, 'inOut').pulse('headRoll', t0 + 2, 0.3 * s, T * 0.6, 0, T * 0.8, 'inOut').pulse('h', t0 + T * 0.4, -0.05, T * 0.3, 0, T * 0.5, 'inOut'); } }),
  // The trunk goes round like a spinning top that is running down; every 44 frames he nearly falls, and catches himself.
  idle: (t, seed) => { const q = t * 0.115 + seed * 1.7; const u = ((t + seed * 11) / 44) % 1; const drop = u > 0.62 && u < 0.92 ? Math.sin(((u - 0.62) / 0.3) * Math.PI) : 0; return { body: { lean: 0.2 * Math.sin(q) - 0.32 * drop, sway: 0.24 * Math.cos(q), shiftF: -0.05 * Math.sin(q) + 0.07 * drop, shiftR: 0.05 * Math.cos(q), h: -0.05 * drop, headRoll: 0.3 * Math.cos(q - 0.7), neckR: 0.16 * Math.cos(q - 0.9), neckF: 0.12 * Math.sin(q - 0.9) }, front: [0, 0.05 * Math.sin(q + 1), 0.05 * drop], back: [0.06 * drop, 0.1 * drop + 0.04 * Math.cos(q), -0.12 * drop] }; },
});
defineStyle('drunken', { stance: 'drunken' });

/** The hand that holds the cup, before the mouth. */
const mouth = (f: Fighter) => (t: number): Vec3 => { const c = f.bones(t); return add(c.headBase, add(mul(c.body.f, f.build.head * 1.05), add(mul(c.neck, -f.build.head * 0.42), mul(c.body.r, -0.05 * f.mAt(t))))); };

type Perform = (a: Fighter, b: Fighter, t: number, c: MoveCall) => Performed | void;
/** Takes a sip, and the hand that held the cup comes back from the mouth as a wrist under his chin. */
const cup: Perform = (a, b, t, c) => {
  const r = punch({ hand: 'front', strike: 3, hold: 3, wind: { hip: 0.1, twist: 0.2, lean: -0.24, h: -0.06, sway: -0.16, shiftF: -0.04 }, land: { hip: -0.9, twist: -0.4, lean: 0.38, h: -0.07, shiftF: 0.12, sway: 0.14 }, load: [-0.02, 0.62, 0.4], elbow: [1, 0.5, 0], by: [0.02, -0.22, -0.12], through: [0, 0.2, 0.04] })(a, b, t, c);
  a.pulse('headPitch', t + (c.hit - t) * 0.2, -0.45, (c.hit - t) * 0.3, 0, (c.hit - t) * 0.35, 'inOut');
  a.hand('back', c.hit - 4, c.hit, { right: 0.36, up: 0.44, forward: -0.3 }, { ease: 'in', elbow: [1, 0, -0.5] });
  // The blow takes him along: one more step, and only just.
  const P = a.rootAt(c.hit);
  a.go(c.hit + 1, c.hit + 8, ahead(P, norm(add(mul(c.dir, 0.3), mul(rightOfDir(c.dir), -0.9 * a.m))), 0.12), 'inOut');
  a.pulse('sway', c.hit + 3, -0.34, 5, 1, 8, 'inOut').pulse('headRoll', c.hit + 4, -0.4, 5, 1, 9, 'inOut');
  return { ...r, end: c.hit + 13 };
};
defineMove('cup strike', {
  styles: ['drunken'], words: ['drinks and strikes', 'wrist uppercut', 'cup punch', 'cup'], needs: 0.17, distance: 0.82, frames: { wind: 15, recover: 14 }, zone: 'chin', direction: [0.05, 0.75, 0.6], power: 0.55, kind: 'punch', stretch: [0.7, 1.5],
  answers: { hit: ['flinch', 'snap', 'stagger', 'down'], avoid: ['lean', 'back', 'block', 'parry'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0, 0.85), 'hand'),
  perform: cup,
});
/** Loses his feet, turns round on the way, and the elbow is what arrives first. */
defineMove('stumbling elbow', {
  styles: ['drunken'], words: ['stumbles into him', 'falls with the elbow', 'back elbow', 'drunken elbow'], needs: 0.2, distance: 0.52, start: 1.25, frames: { wind: 20, recover: 20 }, zone: 'body', direction: [0, 0.1, 1], power: 0.65, kind: 'punch',
  answers: { hit: ['fold', 'fold', 'slides back', 'fly'], avoid: ['sidestep', 'back', 'block'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.7, 0.02),
  perform: (a, b, t, c) => {
    const W = c.hit - t;
    const H = a.build.hip;
    const P = a.rootAt(t);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const r = b.rootAt(c.hit);
    const R = mul(rightOfDir(c.dir), a.m);
    // Two crossing steps, then the back comes round.
    const turn = yaw + a.m * Math.PI * 0.78;
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.3, yaw).key('yaw', t + W * 0.42, c.hit - 1, turn, 'inOut').key('look', t + W * 0.4, t + W * 0.55, 0).key('look', c.hit - 1, c.hit + 2, 0.4);
    const arm = a.side('back') === 'R' ? 'R' : 'L';
    const mark = elbowed(a, b, c.hit, c.dir, arm, (more) => {
      const gap = c.gap - more;
      const D = Math.hypot(r[0] - P[0], r[2] - P[2]) - gap;
      const mid = add(ahead3(P, c.dir, D * 0.45), mul(R, 0.16));
      const to = ahead(r, c.dir, -gap);
      a.go(t, t + W * 0.45, [mid[0], mid[2]], 'inOut').go(t + W * 0.45, c.hit, to, 'fall');
      a.step('front', t, t + W * 0.28, ahead(add(P, mul(R, 0.2)), c.dir, D * 0.34), yaw + 0.5 * a.m, { height: 0.07 });
      a.step('back', t + W * 0.24, t + W * 0.55, ahead(add(P, mul(R, -0.04)), c.dir, D * 0.72), yaw + 1.2 * a.m, { height: 0.09 });
      a.step('front', t + W * 0.52, c.hit - 0.5, ahead(add(r, mul(R, 0.05)), c.dir, -gap - 0.02), turn, { height: 0.07, heel: 0.3 });
      a.set(t, t + W * 0.3, { sway: 0.38, lean: 0.12, hip: 0, twist: 0, h: H - 0.09 }, 'inOut').set(t + W * 0.3, t + W * 0.6, { sway: -0.3, lean: 0.4, h: H - 0.16 }, 'inOut');
      // Falls backward against him, the head well out of it. A broad one passes beside the front leg with his hips, not through it.
      a.set(t + W * 0.62, c.hit, { sway: -0.4, lean: 0.22, neckF: 0.25, neckR: -0.2, h: H - 0.15, shiftF: -0.06, shiftR: -1.5 * Math.max(0, a.build.waist - 0.165) }, 'in');
      a.pulse('headRoll', t, 0.4, W * 0.3, 0, W * 0.4, 'inOut');
      a.hand('front', t, t + W * 0.5, { right: -0.3, up: 0.66, forward: 0.3 }, { elbow: [1, 0, 0] });
      // The folded arm: the fist at the own chest, the elbow behind.
      a.hand('back', t + W * 0.4, c.hit - 3, { right: 0.02, up: 0.44, forward: 0.4 }, { ease: 'out', elbow: [0.6, -0.4, 0] });
      a.hand('back', c.hit - 3, c.hit, (f) => { const q = a.bones(f); return add(a.shoulder(f, 'back'), add(mul(q.trunk.f, 0.12), mul(q.trunk.u, -0.05))); }, { ease: 'in', elbow: [0.12, 0.1, -1] });
    });
    // Leans there for a moment, very content, and takes himself away in a circle.
    const e = c.hit + (c.missed ? 4 : 6);
    if (c.missed) a.go(c.hit, c.hit + 8, ahead(a.rootAt(c.hit), c.dir, 0.04), 'out').pulse('lean', c.hit, -0.25, 4, 1, 8);
    const at = a.rootAt(e);
    const off = ahead(at, c.dir, -0.34);
    a.face('smug', c.hit + 1, 0.6).face('angry', e + 26, 0);
    a.key('yaw', e, e + 13, turn + a.m * Math.PI * 1.22, 'inOut').go(e, e + 13, off, 'inOut').set(e, e + 7, { lean: 0.2, sway: 0.3, neckR: 0 });
    const y1 = turn + a.m * Math.PI * 1.22;
    const mid = (turn + y1) / 2;
    const q = (h: 'front' | 'back', w: number, y: number, l0: number, l1: number) => { const p: Spot = [at[0] + (off[0] - at[0]) * w, at[2] + (off[1] - at[2]) * w]; const x = spot(a, h, p, y); a.step(h, l0, l1, x.at, x.yaw, { height: 0.06, heel: x.heel }); };
    q('back', 0.4, mid, e, e + 5); q('front', 0.8, y1 - 0.5 * a.m, e + 4.5, e + 9); q('back', 1, y1, e + 8.5, e + 13);
    guard(a, e + 6, e + 16);
    plant(a, e + 13, 7, { at: off, yaw: y1 });
    return { at: c.missed ? c.at : mark, end: e + 15 };
  },
});
const ahead3 = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1], p[2] + d[2] * k];
/**
 * He turns round to say something, loses his balance, and falls on him backward, elbow first. Then he lies there with the head on the
 * belly of the other one, as on a pillow, and drinks. Nothing of it was planned, as far as anybody can see.
 */
defineMove('falls on him', {
  styles: ['drunken'], words: ['falls onto him', 'topples on him', 'lies down on him'], needs: 0.33, holds: true, distance: 0.6, start: 1.15, frames: { wind: 24, recover: 72 }, zone: 'body', direction: [0, -0.35, 1], power: 0.75, kind: 'punch', part: 'end',
  answers: { hit: ['down'], avoid: ['sidestep', 'back'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.78, 0.02),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const W = H - t;
    const hip = a.build.hip;
    const P = a.rootAt(t);
    const r = b.rootAt(H);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const turn = yaw + a.m * Math.PI;
    const R = mul(rightOfDir(c.dir), a.m);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.24, yaw).key('yaw', t + W * 0.28, t + W * 0.64, turn, 'inOut').key('look', t + W * 0.25, t + W * 0.4, 0);
    const D = Math.hypot(r[0] - P[0], r[2] - P[2]) - c.gap;
    const to = ahead(r, c.dir, -c.gap - 0.28);
    a.go(t, t + W * 0.62, to, 'inOut');
    const f2 = (h: 'front' | 'back', y: number, l0: number, l1: number, w: number, side: number) => a.step(h, l0, l1, ahead(add(P, mul(R, side)), c.dir, D * w), y, { height: 0.07 });
    f2('front', yaw + 0.6 * a.m, t, t + W * 0.26, 0.5, 0.12); f2('back', yaw + 2 * a.m, t + W * 0.24, t + W * 0.46, 0.92, -0.06); f2('front', turn, t + W * 0.44, t + W * 0.66, 0.96, 0.1);
    a.set(t, t + W * 0.3, { sway: 0.3, lean: 0.2, hip: 0, twist: 0, h: hip - 0.07, shiftF: 0 }, 'inOut').set(t + W * 0.3, t + W * 0.62, { sway: -0.22, lean: 0.14, h: hip - 0.03 }, 'inOut').set(t + W * 0.64, H, { sway: 0 });
    // The cup goes up, high and careful: it is the only thing he looks after.
    a.hand('front', t, t + W * 0.6, { right: -0.16, up: 0.78, forward: 0.3 }, { elbow: [1, 0, 0] });
    const go = t + W * 0.66;
    if (c.missed) {
      // Nobody there. He falls, sees it, and is standing again, as surprised as everybody else.
      a.key('flip', go, H, -0.5, 'fall').key('flip', H + 2, H + 10, 0).set(H, H + 4, { h: hip * 0.6, lean: 0.3 }).go(go, H + 6, ahead([to[0], 0, to[1]], c.dir, 0.2));
      a.hand('back', go, H, { right: 0.34, up: 0.3, forward: -0.3 }, { elbow: [1, 0, -0.5] });
      a.step('back', H - 4, H + 2, ahead([to[0], 0, to[1]], c.dir, 0.42), turn, { height: 0.05 });
      const y1 = turn + a.m * Math.PI;
      a.key('yaw', H + 8, H + 20, y1);
      guard(a, H + 10, H + 22);
      plant(a, H + 10, 12, { at: ahead([to[0], 0, to[1]], c.dir, 0.2), yaw: y1 });
      a.face('shock', H - 3, 1).face('smug', H + 9, 0.3).face('angry', H + 30, 0);
      return { end: H + 21 };
    }
    // On the side of the viewer: his right is where the body goes, seen from behind.
    const near1 = (rightOfDir(c.dir)[0] * a.view[0] + rightOfDir(c.dir)[2] * a.view[2] >= 0 ? -1 : 1) * a.m;
    a.layer(H - 8, H + 40, 0.28);
    // The feet slip away under him: he sits down into the belly of the other one, elbow first, and takes him along.
    const land = H + 9;
    const T = land - go;
    const tilt = (f: number) => { const u = Math.min(1, Math.max(0, (f - go) / T)); return u ** 1.1; };
    // Up with the hands: something is falling towards him.
    b.cut(H - 6);
    b.set(H - 6, H, { alive: 0, lean: -0.08, h: b.build.hip - 0.04 });
    for (const h of HALVES) b.hand(h, H - 6, H - 1, { right: h === 'front' ? -0.38 : 0.38, up: 0.66, forward: 0.06 }, { ease: 'out', elbow: [1, -0.4, 0] });
    b.face('shock', H - 4, 1.5);
    const lie = 0.2;
    const pillow = b.build.depth * 2 * 0.92;
    const lieH = lies(a) + pillow * 0.45;
    const len0 = a.build.torso + a.build.head * 0.84;
    const side = a.side('back') === 'R' ? 1 : -1;
    a.key('yaw', go, go + 1, turn);
    a.key('h', go, go + 0.01, (f) => { const u = tilt(f); return (hip - 0.03) * Math.cos((u * Math.PI) / 2) * (1 - 0.5 * Math.sin(u * Math.PI)) + lieH * u; }, 'linear');
    a.key('flip', go, go + 0.01, (f) => -(Math.PI / 2 - lie) * tilt(f), 'linear');
    a.set(go, H - 1, { lean: 0, hip: 0, twist: 0, sway: 0.42 * near1, neckR: 0.24 * near1, neckF: 0.16, look: 0 }).set(H + 3, land + 2, { neckF: 0.32, sway: 0, neckR: 0 });
    // The elbow sticks out behind him, and he comes just so near that it arrives.
    a.hand('back', t + W * 0.4, go, { right: 0.1, up: 0.4, forward: 0.36 }).hand('back', go, H - 2, (f) => { const k = a.bones(f); return add(a.shoulder(f, 'back'), add(mul(k.trunk.f, 0.1), mul(k.trunk.r, 0.05 * side))); }, { elbow: [0.1, 0.1, -1] });
    // They lie in each other's arms: nobody is pushed out of anybody.
    a.key('solid', H - 4, H, 0);
    const seat = ahead(r, c.dir, -c.gap);
    const mark = elbowed(a, b, H, c.dir, side > 0 ? 'R' : 'L', (more) => a.go(go, H, ahead([seat[0], 0, seat[1]], c.dir, more), 'inOut'));
    // Down under him: folded first, then flat on the back.
    const fall = launch(b, H + 0.5, c.dir, { dist: 0.5, air: 9, shape: 'fold', power: 0.6, by: a.name, slide: 0, bounce: 0 });
    const F = b.rootAt(fall.land);
    const belly = ahead(F, c.dir, b.build.torso * 0.3);
    // Both lie the same way: his head comes down on the belly of the other one, as on a pillow.
    const rest = ahead([belly[0], 0, belly[1]], c.dir, -len0 * Math.cos(lie) + 0.02);
    a.go(H, land, rest, 'inOut');
    a.hand('back', H + 1, H + 6, { right: 0.36, up: 0.34, forward: 0.2 }, { ease: 'out', elbow: [1, 0, 0] }).hand('back', land + 3, land + 12, { right: 0.4, up: 0.2, forward: -0.02 }, { elbow: [1, 0, 0] });
    HALVES.forEach((h, i) => a.foot(h, go + 1, H + i, (f) => { const k = a.bones(f); const s = a.side(h) === 'R' ? 1 : -1; const flatten = Math.max(0, tilt(f) - 0.5) / 0.5; const p = add(k.hips, add(mul(k.body.u, -a.build.leg * (1.7 - 0.3 * i * flatten)), add(mul(k.body.f, 0.18 + 0.2 * i * flatten), mul(k.body.r, s * 0.09)))); return { p, d: norm(add(mul(k.body.f, 1), mul(k.body.u, -0.3))), g: 0 }; }, { knee: [0.3, 0.1, 1] }));
    a.pulse('h', land, 0.035, 3, 0, 4).pulse('squash', land - 0.5, -0.06, 1.5, 0, 6);
    b.pulse('squash', land, -0.1, 2, 2, 8);
    b.face(OUCH, H + 6, 1.4).face('dizzy', land + 8, 0);
    // The sip. Not a drop is lost.
    a.hand('front', H, land + 2, (f) => { const k = a.bones(f); return add(k.headBase, [0, a.build.head * 1.55, 0]); }, { elbow: [1, 0, 0.4] });
    a.hand('front', land + 8, land + 15, mouth(a), { elbow: [1, 0.2, 0.4] });
    a.pulse('neckF', land + 13, 0.12, 4, 8, 5);
    a.face('shock', go + 2, 0.6).face('happy', land + 6, 0.6).face('asleep', land + 14, 0).face('smug', land + 27, 0.5).face('angry', land + 60, 0);
    // Up again over the feet, as if somebody pulled him by the cup.
    const up = land + 28;
    const q = a.rootAt(up);
    const back = ahead(q, c.dir, -0.62);
    const yb = turn;
    for (const h of HALVES) { const s = spot(a, h, back, yb); a.foot(h, up, up + 8, a.stand(s.at[0], s.at[1], s.yaw, 0), { arc: 0.06, knee: [0.3, 0.6, 1] }); }
    a.set(up, up + 7, { flip: -0.55, lean: 0.75, h: hip * 0.42 }, 'inOut').go(up + 2, up + 16, back, 'inOut').set(up + 6, up + 16, { flip: 0, lean: -0.24, h: hip - 0.05, neckF: 0 }, 'inOut');
    a.hand('front', up, up + 10, { right: -0.12, up: 0.82, forward: 0.4 }, { elbow: [1, 0, 0] }).hand('back', up, up + 9, { right: 0.3, up: 0.1, forward: 0.3 });
    const y2 = yb + a.m * Math.PI;
    a.key('yaw', up + 15, up + 30, y2).pulse('sway', up + 14, 0.3, 6, 0, 10, 'inOut').key('look', up + 24, up + 30, 1);
    guard(a, up + 18, up + 32);
    const s1 = spot(a, 'back', back, (yb + y2) / 2);
    a.step('back', up + 15, up + 21, s1.at, s1.yaw, { height: 0.06 });
    plant(a, up + 21, 11, { at: back, yaw: y2, first: 'front' });
    const hits: Hit[] = [{ ...fall.hits[0], frame: land, power: 0.6 }];
    return { at: mark, end: up + 31, free: Math.max(fall.still, up + 6), hits };
  },
});

/**
 * Falls out of the way: whatever comes finds nobody, because he has just lost his balance. Three steps run after him, and the cup stays
 * level the whole time.
 */
defineAnswer('drunken sway', {
  avoids: true, own: true, words: ['sways away', 'falls out of the way', 'sways', 'stumbles away'], needs: 0.17, time: 6, sized: true,
  against: (m) => !m.holds && m.zone !== 'legs',
  perform: (b, a, hit, _move, size = 1) => {
    const h = hit.frame;
    const t = Math.max(h - 7, b.start);
    const P = b.rootAt(h);
    b.cut(t);
    const d = dirTo(a, b, h);
    const k = Math.min(1.4, Math.max(0.35, size));
    // Away from the side it comes from.
    const q = b.bones(h).body;
    const r = (hit.dir[0] * q.r[0] + hit.dir[2] * q.r[2]) * b.m;
    const s = r < -0.3 ? -1 : 1;
    const H = b.build.hip;
    const R = mul(rightOfDir(d), b.m * -s);
    const yaw = b.value('yaw', t);
    const low = hit.at[1] < b.shoulder(h, 'front')[1] - 0.05;
    // Head and shoulders go first, or the belly; the feet have not heard of it yet.
    b.set(t, h, low ? { lean: 0.5 * k, sway: 0.2 * s * k, h: H - 0.1, shiftF: -0.3 * k, hip: -0.3, twist: 0, alive: 0 } : { lean: -0.58 * k, sway: 0.34 * s * k, h: H - 0.13, shiftF: 0.05, hip: -0.5, twist: 0, neckF: -0.2 * k, alive: 0 }, 'out');
    const c1 = ahead(P, d, 0.2 * k);
    const c2 = ahead(add(P, mul(R, 0.18 * k)), d, 0.34 * k);
    const c3 = ahead(add(P, mul(R, 0.06 * k)), d, 0.3 * k);
    b.go(t, h, c1, 'out').go(h, h + 8, c2, 'inOut').go(h + 8, h + 16, c3, 'inOut');
    const put = (f: 'front' | 'back', c: Spot, l0: number, l1: number, cross: number) => { const x = spot(b, f, c, yaw); b.step(f, l0, l1, [x.at[0] + R[0] * cross, x.at[1] + R[2] * cross], x.yaw, { height: 0.08 }); };
    put('back', c1, t + 1, h, 0.1); put('front', c2, h - 0.5, h + 5, 0.16); put('back', c2, h + 4.5, h + 9.5, -0.02); put('front', c3, h + 9, h + 14, 0); put('back', c3, h + 13, h + 17, 0);
    // Over to the other side, nearly down, and caught.
    b.set(h + 2, h + 9, { lean: 0.34, sway: -0.36 * s, shiftF: 0.04, h: H - 0.17, neckF: 0.1 }, 'inOut').pulse('headRoll', h + 1, -0.45 * s, 7, 0, 8, 'inOut');
    // The cup: the same height, whatever the rest does.
    const y = b.bones(t).hips[1] + 0.62;
    b.hand('front', t, t + 4, (f) => { const c = b.bones(f); const p = add(c.hips, add(mul(c.body.f, 0.36), mul(c.body.r, -0.14 * b.mAt(f)))); return [p[0], y, p[2]]; }, { elbow: [1, -0.1, 0] });
    b.hand('back', t, h, { right: 0.42, up: 0.5, forward: -0.24 }, { ease: 'out', elbow: [1, 0, -0.4] });
    b.face('shock', t + 1, 0.5).face('happy', h + 5, 0.4).face('angry', h + 24, 0);
    guard(b, h + 10, h + 20);
    return { free: h + 14 };
  },
});
defineAct('drinks', { words: ['takes a sip', 'empties the cup', 'drinks tea'], perform: (f, _o, t) => {
  f.hand('front', t, t + 9, mouth(f), { elbow: [1, 0.3, 0] });
  f.set(t, t + 9, { alive: 0, sway: 0.1, lean: -0.05, hip: 0, twist: 0 }).set(t + 9, t + 20, { lean: -0.42, neckF: -0.22, headPitch: -0.3, sway: -0.12, shiftF: 0.05 });
  // So far back that he has to take a step.
  const p = f.rootAt(t);
  const y = f.value('yaw', t);
  const to: Spot = [p[0] - Math.sin(y) * 0.14, p[2] - Math.cos(y) * 0.14];
  const s = spot(f, 'back', to, y);
  f.go(t + 17, t + 27, to).step('back', t + 18, t + 24, s.at, s.yaw, { height: 0.06 });
  // The sleeve over the mouth.
  f.set(t + 24, t + 33, { lean: 0.22, neckF: 0, headPitch: 0, sway: 0.16, shiftF: 0 }).hand('back', t + 24, t + 32, mouth(f), { elbow: [1, 0.3, 0] }).hand('front', t + 23, t + 32, { right: -0.24, up: 0.62, forward: 0.36 }, { elbow: [1, 0, 0] });
  f.face('happy', t + 8, 0.2).face('smug', t + 30, 0.5).face('angry', t + 52, 0);
  guard(f, t + 38, t + 48);
  plant(f, t + 34, 12);
  return t + 46;
} });
defineAct('staggers about', { words: ['staggers', 'nearly falls', 'wobbles about'], perform: (f, _o, t) => {
  const p = f.rootAt(t);
  const y = f.value('yaw', t);
  const F: Vec3 = [Math.sin(y), 0, Math.cos(y)];
  const R: Vec3 = [-Math.cos(y) * f.m, 0, Math.sin(y) * f.m];
  const way: [number, number][] = [[0.05, 0.22], [-0.16, 0.05], [0.04, -0.18], [0, 0]];
  f.key('alive', t, t + 3, 0);
  way.forEach(([a, b], i) => {
    const t0 = t + i * 9;
    const c: Spot = [p[0] + F[0] * a + R[0] * b, p[2] + F[2] * a + R[2] * b];
    f.go(t0, t0 + 9, c, 'inOut');
    const [h, g] = i % 2 ? (['back', 'front'] as const) : (['front', 'back'] as const);
    const [s1, s2] = [spot(f, h, c, y), spot(f, g, c, y)];
    f.step(h, t0 + 1, t0 + 5.5, s1.at, s1.yaw, { height: 0.08 }).step(g, t0 + 5, t0 + 9.5, s2.at, s2.yaw, { height: 0.06 });
    f.set(t0, t0 + 6, { sway: b > 0.1 ? 0.4 : b < -0.1 ? -0.4 : 0.05, lean: a < 0 ? -0.4 : 0.3, h: f.build.hip - 0.12 }, 'inOut');
  });
  f.hand('front', t, t + 6, { right: -0.18, up: 0.72, forward: 0.36 }, { elbow: [1, 0, 0] }).hand('back', t, t + 6, { right: 0.42, up: 0.46, forward: -0.1 }, { elbow: [1, 0, -0.4] });
  f.face('dizzy', t + 2, 0.2).face('smug', t + 34, 0.4).face('angry', t + 50, 0);
  guard(f, t + 34, t + 44);
  return t + 42;
} });

defineArt('drunken', {
  words: ['drunken style', 'drunken fist', 'drunken boxing', 'drunken master', 'zui quan', 'sharabi'],
  about: 'Always nearly falling, and every fall hits somebody. The cup never spills',
  stance: 'drunken', keepsHands: true,
  moves: { 'cup strike': 2.6, 'stumbling elbow': 2, 'falls on him': 0.8, sweep: 1.2, headbutt: 0.7, swing: 0.7, 'body blow': 0.6 },
  answers: { 'drunken sway': 3.5, lean: 0.8, duck: 1, roll: 0.8 },
  combos: [['cup strike', 'stumbling elbow'], ['stumbling elbow', 'sweep'], ['headbutt', 'cup strike'], ['cup strike', 'cup strike', 'falls on him']],
  finishes: ['falls on him', 'stumbling elbow', 'sweep'],
  distance: 1.4, rest: [7, 35], circles: 0.6,
  acts: { opens: ['drinks', 'staggers about'], between: ['staggers about', 'circles', 'drinks'], teases: ['drinks'], wins: ['drinks'] },
  weak: { far: 1.2, legs: 1.25, body: 0.8, head: 0.8 },
});
