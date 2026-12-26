/** Kung fu of the animals: tiger, crane and monkey are three different bodies. Pose, storm, pose. */
import { handOf, OUCH, snapHead } from '../answers.ts';
import { G, topple } from '../falls.ts';
import { arc } from '../leaps.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type Hit, type MoveCall, type Performed } from '../moves.ts';
import type { Fighter, FootAt } from '../rig.ts';
import { flat, yawOf } from '../space.ts';
import { defineStance } from '../stances.ts';
import { facing, plant, shuffle, spot } from '../steps.ts';
import { bodySpot, dirTo, fitted, headSpot, lunge, punch, rightOfDir } from '../strikes.ts';
import { defineArt } from '../skill/arts.ts';
import { add, ahead, gait, guard, HALVES, mul, near, norm, reachable, sideOf, smooth, trunkSpot, type Spot } from './kit.ts';
import type { Vec3 } from '../../math.ts';

defineStance('tiger', {
  front: [-0.14, 0.33, 0.1, 0], back: [0.14, -0.33, 0.7, 0], low: 0.22, turn: 0.25, lean: 0.38,
  hands: { front: [-0.1, 0.6, 0.5], back: [0.14, 0.17, 0.44] }, elbows: { front: [1, 0.5, 0], back: [1, -0.1, 0] }, alive: 0.5,
  // Heavy: the whole weight goes over each foot, the shoulder with it.
  goes: gait({ length: 0.46, lift: 0.07, body: (a, t0, t1, i) => { const T = t1 - t0; a.pulse('twist', t0, i % 2 ? -0.35 : 0.35, T * 0.45, 0, T * 0.6, 'inOut').pulse('h', t0 + T * 0.4, -0.04, T * 0.3, 0, T * 0.4, 'inOut').pulse('headPitch', t0, -0.1, T * 0.4, 0, T * 0.5); } }),
  // Shoulders roll slowly, one after the other, like something that is about to jump.
  idle: (t, seed) => { const q = t * 0.09 + seed; return { body: { twist: 0.14 * Math.sin(q), h: -0.012 + 0.012 * Math.cos(q * 2), shiftF: 0.03 * Math.sin(q * 0.5), headRoll: 0.06 * Math.sin(q) }, front: [0, -0.05 * Math.sin(q), 0.03 * Math.sin(q)], back: [0, 0.05 * Math.sin(q), -0.03 * Math.sin(q)] }; },
});
defineStance('crane', {
  front: [0, 0.16, 0.3, 0.5], back: [0.01, -0.03, 0.8, 0], low: 0.015, turn: 1.15, lean: -0.05,
  hands: { front: [-0.08, 0.5, 0.42], back: [0.08, 0.56, -0.42] }, elbows: { front: [0, 1, 0], back: [0, 1, 0] }, alive: 0.35,
  // Slow high steps; the wings beat once with each.
  goes: gait({ length: 0.42, lift: 0.17, body: (a, t0, t1) => { const T = t1 - t0; a.pulse('h', t0 + T * 0.2, 0.03, T * 0.3, 0, T * 0.4, 'inOut'); for (const h of HALVES) a.hand(h, t0, t0 + T * 0.5, { right: 0, up: 0.3, forward: -sideOf(h) * 0.5 }, { elbow: [0, 1, 0] }).hand(h, t0 + T * 0.5, t1, { right: 0, up: 0.56, forward: -sideOf(h) * 0.42 }, { elbow: [0, 1, 0] }); } }),
  // One knee stays up; the wings breathe.
  idle: (t, seed) => { const q = t * 0.085 + seed; const w = Math.sin(q); return { leg: { which: 'front', at: [0.0, -0.3, 0.2], toe: [0, -1, 0.35], knee: [0.1, 0.9, 1] }, body: { sway: 0.025 * Math.sin(q * 0.6), h: 0.006 * w }, front: [0, 0.05 * w, 0], back: [0, 0.05 * w, 0] }; },
});
defineStance('monkey', {
  front: [-0.17, 0.12, -0.35, 0.35], back: [0.17, -0.1, 1.0, 0.35], low: 0.34, turn: 0.35, lean: 0.78,
  hands: { front: [-0.16, 0.08, 0.42], back: [0.27, 0.72, 0.04] }, elbows: { front: [1, 0.2, -0.2], back: [1, -0.2, 0.2] }, alive: 1,
  // On all fours: the knuckles go down, the feet hop after them.
  goes: gait({ length: 0.45, lift: 0.08, hop: 0.09, body: (a, t0, t1) => { const T = t1 - t0; a.pulse('lean', t0, 0.32, T * 0.35, 0, T * 0.55, 'inOut').pulse('h', t0 + T * 0.2, 0.08, T * 0.35, 0, T * 0.4, 'inOut').pulse('headPitch', t0, -0.3, T * 0.35, 0, T * 0.5, 'inOut'); for (const h of HALVES) { const p = a.rootAt(t1); const y = a.value('yaw', t1); const s = sideOf(h) * a.m * 0.14; const g: [number, number, number] = [p[0] + Math.sin(y) * 0.24 - Math.cos(y) * s, p[1] + 0.04, p[2] + Math.cos(y) * 0.24 + Math.sin(y) * s]; a.hand(h, t0, t0 + T * 0.4, g, { ease: 'out', arc: 0.05, elbow: [1, 0.3, -0.3] }).hand(h, t0 + T * 0.72, t1 + 3, h === 'front' ? { right: -0.16, up: 0.08, forward: 0.42 } : { right: 0.27, up: 0.72, forward: 0.04 }, { elbow: [1, 0, 0] }); } } }),
  // The head jumps from one thing to the next, never slowly; the hand scratches.
  idle: (t, seed) => { const n = Math.floor((t + seed * 5) / 13); const k = (i: number) => { const x = Math.sin(i * 12.9898 + seed * 78.2) * 43758.5; return x - Math.floor(x); }; const u = Math.min(1, ((t + seed * 5) / 13 - n) * 13 / 3); const at = (i: number) => (k(i) - 0.5) * 1.5; const y = at(n - 1) + (at(n) - at(n - 1)) * u; const r = (k(n + 40) - 0.5) * 0.6 * u + (k(n + 39) - 0.5) * 0.6 * (1 - u); const s = k(n + 7) > 0.45 ? Math.sin(t * 1.5) : 0; return { body: { headYaw: y, headRoll: r, h: 0.02 * Math.abs(Math.sin(t * 0.24)) }, back: [0, 0.03 * s, 0], front: [0, k(n + 3) > 0.6 ? -0.05 : 0, 0] }; },
});
for (const s of ['tiger', 'crane', 'monkey']) defineStyle(s, { stance: s });

type Perform = (a: Fighter, b: Fighter, t: number, c: MoveCall) => Performed | void;
const UP: Vec3 = [0, 1, 0];

// ---------------------------------------------------------------- tiger
/** From above, with the whole weight, and down through him. The other claw comes after it. */
const claw: Perform = (a, b, t, c) => {
  const r = punch({ hand: 'back', strike: 3.6, hold: 8, wind: { hip: -0.95, twist: -0.5, lean: -0.1, h: -0.1, shiftF: -0.08 }, land: { hip: 0.35, twist: 0.45, lean: 0.46, h: -0.26, shiftF: 0.12 }, load: [0.34, 0.84, -0.1], elbow: [1, 0.5, -0.3], by: [0.16, 0.26, -0.14], drive: 1, through: [-0.1, -0.5, 0.0], lunge: { wide: 1.1 } })(a, b, t, c);
  const go = c.hit + 1;
  a.hand('front', c.hit - 5, go, { right: -0.26, up: 0.8, forward: 0.1 }, { ease: 'out', elbow: [1, 0.5, -0.2] });
  a.hand('front', go, go + 4, add(c.at, add([0, -0.12, 0], mul(rightOfDir(c.dir), -0.12 * a.m))), { ease: 'in', elbow: [1, 0.5, 0] }).hand('front', go + 4, go + 9, add(c.at, add([0, -0.6, 0], mul(rightOfDir(c.dir), -0.04 * a.m))), { ease: 'out', elbow: [1, 0.2, 0] });
  // He sinks and goes back a little, so that there is room for the head that comes down.
  { const back = ahead(a.rootAt(c.hit), c.dir, -0.14); a.set(c.hit + 1, c.hit + 8, { lean: 0.12, shiftF: -0.06, h: a.build.hip - 0.24 }, 'inOut').go(c.hit + 1, c.hit + 8, back); }
  return r;
};
defineMove('tiger claw', {
  styles: ['tiger'], words: ['claws', 'claw', 'tears him down', 'tears down'], needs: 0.25, distance: 0.84, frames: { wind: 13, recover: 15 }, zone: 'head', direction: [-0.25, -0.85, 0.3], power: 0.6, kind: 'punch',
  answers: { hit: ['torn down', 'torn down', 'down'], avoid: ['back', 'block', 'sidestep', 'lean', 'karate block'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0.7 * a.m, 0.1), 'hand', { hop: -0.08, side: 0.5 * a.m }),
  perform: claw,
});
/** One palm high, one low, like jaws: everything he has goes forward in one push. */
defineMove('double palm', {
  styles: ['tiger', 'wing chun'], words: ['both palms', 'tiger push', 'palm push', 'tiger mouth'], needs: 0.2, distance: 0.8, frames: { wind: 14, recover: 18 }, zone: 'body', direction: [0, 0.12, 1], power: 0.85, kind: 'punch', part: 'end',
  answers: { hit: ['slides back', 'fly', 'fly'], avoid: ['sidestep', 'back', 'block'] },
  contact: (a, b, h) => reachable(a, b, h, trunkSpot(b, h, dirTo(a, b, h), 0.6), 'hand', { hop: -0.2 }),
  perform: fitted({ hand: 'back', reach: 0.5 }, (a, b, t, c) => {
    const go = c.hit - 3;
    const h0 = a.build.hip;
    lunge(a, b, t, c, { wide: 1.15, close: 6 });
    a.key('alive', t, t + 3, 0);
    // Down and back, both hands gathered at the hip: the spring is pressed together.
    const back = t + (go - t) * 0.7;
    a.set(t, back, { hip: -0.75, twist: -0.25, lean: 0.1, h: h0 - 0.27, shiftF: -0.13 }, 'out');
    a.hand('front', t, back, { right: 0.0, up: 0.34, forward: 0.12 }, { ease: 'out', elbow: [1, 0, 0] }).hand('back', t, back, { right: 0.18, up: 0.08, forward: 0.02 }, { ease: 'out', elbow: [0.5, 0, -1] });
    // Lower still for somebody who crouches.
    const low = Math.min(0.16, Math.max(0, (h0 + 0.12 - (c.at[1] - a.rootAt(c.hit)[1])) * 0.6));
    a.set(go - 1.5, c.hit - 0.5, { hip: 0.0, h: h0 - 0.2 - low, shiftF: 0.16 }).set(go - 0.5, c.hit, { twist: 0, lean: 0.34 + low }, 'in');
    const R = mul(rightOfDir(c.dir), a.m);
    // On somebody bent over both palms lie close together, on his head.
    const bent = b.value('lean', c.hit) > 0.45 || c.missed || c.answer === 'block';
    const his = b.bones(c.hit);
    // Otherwise each palm on the skin at its own height, also when he leans back.
    const up = ((c.at[0] - his.hips[0]) * his.trunk.u[0] + (c.at[1] - his.hips[1]) * his.trunk.u[1] + (c.at[2] - his.hips[2]) * his.trunk.u[2]) / b.build.torso;
    const on = (k: number) => add(bent ? add(c.at, [0, 0.04 * k, 0]) : bodySpot(b, c.hit, c.dir, Math.min(0.95, Math.max(0.05, up + 0.26 * k))), mul(R, -0.05 * k));
    const [hi, lo] = [on(1), on(-1)];
    const far = c.missed ? 0.2 : 0.09;
    a.hand('front', go, c.hit, hi, { ease: 'in', elbow: [1, 0.2, 0] }).hand('back', go, c.hit, lo, { ease: 'in', elbow: [1, -0.3, 0] });
    a.hand('front', c.hit, c.hit + 3, add(hi, mul(c.dir, far)), { ease: 'out', elbow: [1, 0.2, 0] }).hand('back', c.hit, c.hit + 3, add(lo, mul(c.dir, far)), { ease: 'out', elbow: [1, -0.3, 0] });
    a.pivot('back', go - 1, c.hit, yawOf(c.dir) - 0.3 * a.m, 0.7);
    guard(a, c.hit + 12, c.hit + 24);
    return { at: lo, end: c.hit + 17 };
  }),
});
/** Pulled down by a claw: the head goes to the knees, the feet stumble after it, toward the one who pulls. */
defineAnswer('torn down', { words: ['is torn down', 'is pulled down', 'bends down'], perform: (b, a, hit) => {
  const t = hit.frame;
  const k = 0.75 + 0.4 * hit.power;
  b.cut(t);
  snapHead(b, t, hit.dir, 0.5, 2);
  b.face(OUCH, t, 1.4).face('dizzy', t + 9, 0).face('angry', t + 34, 0);
  const way = dirTo(b, a, t);
  b.set(t, t + 7, { lean: 1.0 * k, h: b.build.hip - 0.18, neckF: 0.15, hip: 0, twist: 0.15, shiftF: 0.05, alive: 0, look: 0 }, 'out');
  // The head comes down where it was, so the hips and the feet have to go back.
  const to = ahead(b.rootAt(t), way, -0.5 * k);
  b.go(t, t + 7, to, 'out');
  plant(b, t + 0.5, 8, { at: to, yaw: b.value('yaw', t), first: 'back', wide: 1.2, height: 0.05 });
  for (const h of HALVES) b.hand(h, t, t + 7, { right: sideOf(h) * 0.24, up: 0.24, forward: 0.42 }, { ease: 'out' });
  b.pulse('h', t + 7, -0.04, 3, 0, 6);
  b.set(t + 20, t + 32, { look: 1 });
  guard(b, t + 20, t + 34);
  return { free: t + 28, open: t + 9 };
} });
/** Both claws take his head, and it meets the knee that comes up. Somebody who stands upright gets it in the belly. */
defineMove('tiger knee', {
  styles: ['tiger'], words: ['pulls him onto the knee', 'knee to the head', 'claws and knee'], needs: 0.2, distance: 0.6, frames: { wind: 12, recover: 14 }, zone: 'body', direction: [0, 0.75, 0.5], power: 0.65, kind: 'kick',
  answers: { hit: ['fold', 'snap', 'down'], avoid: ['back', 'sidestep', 'block'] },
  contact: (a, b, h) => (b.value('lean', h) > 0.5 ? headSpot(b, h, dirTo(a, b, h), 0, 1.0, 0.02) : bodySpot(b, h, dirTo(a, b, h), Math.min(0.3, Math.max(-0.2, (a.build.hip + a.build.leg * 0.55 - b.build.hip) / b.build.torso)), 0.02)),
  perform: (a, b, t, c) => {
    const go = c.hit - 3;
    const H = a.build.hip;
    const bent = b.value('lean', c.hit) > 0.5;
    const back = a.mark();
    let gap = c.gap;
    const joint = () => { const k = a.bones(c.hit); return add(k.hips, mul(k.pelvis.r, (a.side('back') === 'R' ? 1 : -1) * a.build.waist * 0.45)); };
    for (let i = 0; ; i++) {
      lunge(a, b, t, { ...c, gap }, { stay: 'back', land: 2 });
      a.key('alive', t, t + 3, 0);
      a.set(t, go - 1, { hip: -0.45, twist: 0, lean: bent ? 0.24 : 0.0, h: H - 0.16, sway: 0 }, 'out').set(go - 1, c.hit, { hip: 0.3, lean: -0.3, h: H + 0.0, shiftF: 0.12 }, 'in');
      // The foot is off the ground by then, so it does not hold the hips down.
      a.foot('back', go - 1, c.hit, a.legAt('back', 0.05, -0.3, 0.2), { ease: 'fall' });
      // The thigh lies along the way: how far the knee is before the hip decides the distance.
      const j = joint();
      const ahead1 = (c.at[0] - j[0]) * c.dir[0] + (c.at[2] - j[2]) * c.dir[2];
      const up = c.at[1] - j[1];
      const want = Math.sqrt(Math.max(0.03, (a.build.leg * 0.99) ** 2 - up * up));
      if (Math.abs(ahead1 - want) < 0.008 || i > 6) break;
      gap = Math.min(1.5, Math.max(0.42, gap - (ahead1 - want)));
      back();
    }
    // The knee is the spot; the shin hangs under it.
    const toes = norm(add([0, -1, 0], mul(c.dir, 0.3)));
    const ankle = add(c.at, mul(norm(add([0, -1, 0], mul(c.dir, -0.3))), a.build.leg * 0.99));
    // Bent exactly so that the knee, and not the shin, is where he is hit.
    const j = joint();
    const out = add(c.at, mul(add(j, ankle), -0.5));
    const k = a.bones(c.hit).pelvis;
    const to = (v: Vec3) => out[0] * v[0] + out[1] * v[1] + out[2] * v[2];
    a.foot('back', go - 1, c.hit, { p: add(ankle, mul(toes, a.build.foot)), d: toes, g: 0 }, { ease: 'fall', knee: norm([to(k.r) * (a.side('back') === 'R' ? 1 : -1), to(k.u), to(k.f)]) });
    for (const h of HALVES) {
      const s = sideOf(h) * a.m;
      // One claw on each side of his neck, and down.
      const on = (f: number): Vec3 => { const k = b.bones(f); return add(k.headBase, add(mul(rightOfDir(c.dir), 0.16 * s), add([0, bent ? b.build.head * 0.7 : 0, 0], mul(c.dir, bent ? 0.05 : -b.build.head * 0.7)))); };
      if (c.missed) a.hand(h, t, go, { right: sideOf(h) * 0.2, up: 0.66, forward: 0.34 }); else a.hand(h, t, go - 1, on, { ease: 'out', elbow: [1, 0.3, 0] });
      a.hand(h, go, c.hit + 1, { right: sideOf(h) * 0.24, up: 0.24, forward: 0.2 }, { ease: 'in', elbow: [1, 0.1, -0.4] });
    }
    a.pivot('front', go, c.hit, yawOf(c.dir), 0.5);
    const e = spot(a, 'back', a.rootAt(c.hit + 1), yawOf(c.dir));
    a.foot('back', c.hit + 3, c.hit + 10, a.stand(e.at[0], e.at[1], a.value('yaw', c.hit) - 0.7 * a.m, e.heel), { knee: [0.25, 0.2, 1] });
    guard(a, c.hit + 4, c.hit + 14);
    return { at: c.at, end: c.hit + 12 };
  },
});
defineAct('bares the claws', { words: ['tiger pose', 'growls', 'claws the air'], perform: (f, _o, t) => {
  const H = f.build.hip;
  f.set(t, t + 9, { h: H - 0.08, lean: -0.22, hip: -0.9, twist: -0.1, alive: 0, shiftF: -0.06 }, 'out').set(t + 11, t + 16, { lean: 0.5, hip: -0.1, twist: 0.2, h: H - 0.24, shiftF: 0.08, headPitch: -0.15 }, 'in');
  plant(f, t, 10, { wide: 1.15 });
  f.hand('front', t, t + 9, { right: -0.16, up: 0.82, forward: 0.34 }, { elbow: [1, 0.2, 0.3] }).hand('back', t, t + 9, { right: 0.2, up: 0.72, forward: -0.4 }, { elbow: [1, 0.3, -0.4] });
  f.hand('front', t + 11, t + 16, { right: -0.12, up: 0.66, forward: 0.48 }, { ease: 'in', elbow: [1, 0.6, 0] }).hand('back', t + 11, t + 16, { right: 0.16, up: 0.12, forward: 0.44 }, { ease: 'in', elbow: [1, 0, 0] });
  f.face('angry', t + 11, 1.2).face('angry', t + 34, 0);
  for (let i = 0; i < 4; i++) f.pulse('headYaw', t + 18 + i * 3, i % 2 ? 0.08 : -0.08, 1.5, 0, 1.5, 'inOut');
  guard(f, t + 32, t + 42);
  return t + 38;
} });

// ---------------------------------------------------------------- crane
/** Both arms are wings, one knee is up, nothing happens; then a hop, and the standing leg goes straight up under the chin. */
defineMove('crane kick', {
  styles: ['crane', 'karate'], words: ['crane technique', 'karate kid kick', 'wing kick'], needs: 0.33, stretch: [0.85, 1.5], distance: 0.8, frames: { wind: 24, recover: 18 }, zone: 'chin', direction: [0, 0.85, 0.5], power: 0.85, kind: 'kick', part: 'end',
  answers: { hit: ['snap', 'down', 'fly'], avoid: ['lean', 'back', 'sidestep', 'block'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0, 0.85, 0.055), 'foot', { hop: 0.05, off: 0.03 }),
  perform: fitted({ foot: 'back' }, (a, b, t, c) => {
    const W = c.hit - t;
    const go = c.hit - 5;
    const H = a.build.hip;
    const r = b.rootAt(c.hit);
    const to: Spot = [r[0] - c.dir[0] * c.gap, r[2] - c.dir[2] * c.gap];
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const back: Spot = [to[0] - c.dir[0] * 0.14, to[1] - c.dir[2] * 0.14];
    a.key('alive', t, t + 3, 0).key('yaw', t, t + W * 0.3, yaw);
    a.go(t, t + W * 0.36, back).go(go, c.hit, to, 'inOut');
    // The pose. The body is turned to the side, so that both wings are seen.
    a.step('back', t, t + W * 0.34, ahead([back[0], 0, back[1]], c.dir, -0.01), yaw - 0.9 * a.m, { height: 0.05 });
    a.foot('front', t + W * 0.2, t + W * 0.46, a.legAt('front', 0.0, -0.27, 0.22, [0, -1, 0.35]), { knee: [0.1, 0.9, 1] });
    a.set(t, t + W * 0.45, { hip: -1.1, twist: 0, lean: -0.05, h: H - 0.01, sway: 0 }, 'inOut');
    for (const h of HALVES) a.hand(h, t, t + W * 0.3, { right: sideOf(h) * 0.08, up: 0.12, forward: -sideOf(h) * 0.36 }, { elbow: [0, 1, 0] }).hand(h, t + W * 0.3, t + W * 0.58, { right: sideOf(h) * 0.08, up: 0.72, forward: -sideOf(h) * 0.4 }, { ease: 'out', elbow: [0, 1, 0] });
    // Down for a moment, and up.
    a.key('h', go - 3, go, H - 0.12, 'inOut').key('h', go, c.hit, H + 0.03, 'out').pulse('h', go + 1, 0.07, 3, 0, 5);
    a.set(go, c.hit, { hip: 0.35, lean: -0.36, shiftF: 0.08, twist: -0.25 }, 'in');
    const base = ahead([to[0], 0, to[1]], c.dir, 0.02);
    a.step('front', go, c.hit - 0.5, base, yaw - 0.5 * a.m, { height: 0.02, ease: 'in' });
    const d = norm(add(mul(c.dir, 0.3), UP));
    const on = (q: Vec3): FootAt => ({ p: add(q, mul(d, a.build.foot * 0.5)), d, g: 0 });
    a.foot('back', go + 0.5, c.hit - 2.2, a.legAt('back', 0.03, -0.3, 0.26, [0, -0.3, 1]), { knee: [0.05, 0.9, 1] }).foot('back', c.hit - 2.2, c.hit, on(c.at), { ease: 'in', knee: [0.05, 1, 0.5] });
    a.foot('back', c.hit, c.hit + 3, on(add(c.at, add(mul(c.dir, c.missed ? 0.12 : 0.02), [0, c.missed ? 0.22 : 0.11, 0]))), { ease: 'out', knee: [0.05, 1, 0.5] });
    // The wings beat down as the leg goes up.
    for (const h of HALVES) a.hand(h, go, c.hit, { right: sideOf(h) * 0.16, up: 0.12, forward: -sideOf(h) * 0.32 }, { ease: 'in', elbow: [0.6, 0.4, -0.2] });
    const down = c.hit + 7;
    a.foot('back', c.hit + 3, down, a.legAt('back', 0.03, -0.3, 0.24, [0, -0.6, 0.8]), { ease: 'inOut', knee: [0.05, 0.9, 1] });
    for (const h of HALVES) a.hand(h, c.hit + 4, down + 2, { right: sideOf(h) * 0.08, up: 0.56, forward: -sideOf(h) * 0.42 }, { elbow: [0, 1, 0] });
    a.set(c.hit + 3, down, { lean: -0.05, hip: -0.4, h: H - 0.02 });
    const e = spot(a, 'back', to, yaw);
    a.foot('back', down + 2, down + 8, a.stand(e.at[0], e.at[1], e.yaw, e.heel), { knee: [0.25, 0, 1] });
    guard(a, down + 2, down + 11);
    plant(a, down + 9, 8, { at: to, yaw });
    return { at: c.at, end: down + 9 };
  }),
});
/** The back of the wrist, thrown up from the hip with a high elbow, like a wing; the other wing opens behind. */
const wing: Perform = fitted({ hand: 'front', reach: 0.4 }, (a, b, t, c) => {
  const go = c.hit - 3;
  const H = a.build.hip;
  lunge(a, b, t, c);
  a.key('alive', t, t + 3, 0);
  const back = t + (go - t) * 0.7;
  a.set(t, back, { hip: -0.5, twist: 0.2, lean: 0.24, h: H - 0.17 }, 'out');
  for (const h of HALVES) a.hand(h, t, back, { right: sideOf(h) * 0.05, up: 0.0, forward: h === 'front' ? 0.2 : 0.02 }, { ease: 'out', elbow: [0.5, 1, 0] });
  a.set(go - 1, c.hit, { hip: -1.1, twist: -0.15, lean: -0.1, h: H - 0.005, shiftF: 0.06 }, 'in');
  a.hand('front', go, c.hit - 1.3, add(c.at, add([0, -0.24, 0], mul(c.dir, -0.1))), { ease: 'in', elbow: [0.3, 1, 0] }).hand('front', c.hit - 1.3, c.hit, c.at, { ease: 'linear', elbow: [0.2, 1, -0.1] });
  a.hand('front', c.hit, c.hit + 4, add(c.at, add([0, c.missed ? 0.3 : 0.24, 0], mul(c.dir, -0.03))), { ease: 'out', elbow: [0, 1, -0.2] });
  a.hand('back', go, c.hit + 1, { right: 0.12, up: 0.68, forward: -0.4 }, { ease: 'in', elbow: [0, 1, 0] });
  a.pivot('back', go - 1, c.hit, yawOf(c.dir) - 0.5 * a.m, 0.8);
  guard(a, c.hit + 6, c.hit + 14);
  return { at: c.at, end: c.hit + 11 };
});
defineMove('wing strike', {
  styles: ['crane'], words: ['wing', 'crane wing', 'wrist strike'], needs: 0.2, distance: 0.72, frames: { wind: 10, recover: 11 }, zone: 'chin', direction: [-0.25, 0.75, 0.6], power: 0.45, kind: 'punch',
  answers: { hit: ['flinch', 'snap', 'stagger'], avoid: ['lean', 'back', 'block', 'parry', 'karate block'] },
  // Under the chin, or before the face of somebody who is bent over: there the arm would have to go through his head.
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), -0.3 * a.m, b.value('lean', h) > 0.38 ? 0.2 : 0.75), 'hand'),
  perform: wing,
});
/** The wing goes up from below and takes the blow along, over his head; the knee is up as if nothing had been. */
defineAnswer('wing parry', {
  avoids: true, own: true, kind: 'block', words: ['crane block', 'lifts it away', 'wing block'], needs: 0.3, time: 5,
  against: (m) => !m.holds && m.kind === 'punch' && (m.zone === 'head' || m.zone === 'chin' || m.zone === 'body') && m.power < 0.8,
  meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.14)),
  perform: (b, a, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 6, b.start);
    b.cut(t);
    const d = flat(hit.dir);
    b.set(t, h, { hip: -1.0, lean: -0.16, twist: 0, h: b.build.hip - 0.02, alive: 0 }, 'out');
    b.hand('front', t, h - 2, add(hit.at, [0, -0.3, 0]), { ease: 'out', elbow: [0.3, -0.3, 0] }).hand('front', h - 2, h, add(hit.at, [0, -0.02, 0]), { ease: 'in', elbow: [0.2, 0.6, 0] }).hand('front', h, h + 5, { right: -0.08, up: 0.8, forward: 0.4 }, { ease: 'out', elbow: [0, 1, 0] });
    b.hand('back', t, h + 3, { right: 0.08, up: 0.6, forward: -0.42 }, { elbow: [0, 1, 0] });
    b.foot('front', t + 1, h + 1, b.legAt('front', 0, -0.28, 0.21, [0, -1, 0.35]), { knee: [0.1, 0.9, 1] });
    const k = handOf(a, h, hit.at);
    a.hand(k, h, h + 5, add(hit.at, add([0, 0.3, 0], mul(d, 0.04))), { ease: 'out' });
    a.pulse('lean', h, 0.12, 4, 2, 8);
    b.face('smug', h + 2, 0.2).face('angry', h + 18, 0);
    const s = spot(b, 'front', b.rootAt(h), b.value('yaw', h));
    b.step('front', h + 7, h + 12, s.at, s.yaw, { heel: s.heel, height: 0.02 });
    guard(b, h + 7, h + 15);
    return { free: h + 7 };
  },
});
/** Whatever comes for the leg finds none. */
defineAnswer('lifts the leg', {
  avoids: true, own: true, words: ['raises the leg', 'crane step', 'pulls the leg up'], needs: 0.2, time: 5,
  against: (m) => m.zone === 'legs' && !m.holds,
  perform: (b, _a, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 7, b.start);
    b.cut(t);
    const P = b.rootAt(t);
    const yaw = b.value('yaw', t);
    const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    // The whole weight goes to the back foot, which takes a small step away.
    const to = ahead(P, f, -0.16);
    b.go(t, h - 1, to, 'out').step('back', t, t + 4, ahead(P, f, -0.2), yaw - 0.8 * b.m, { height: 0.03 });
    b.foot('front', t, h - 1, b.legAt('front', 0.0, -0.2, 0.22, [0, -1, 0.35]), { ease: 'out', knee: [0.1, 1, 1] });
    b.set(t, h - 1, { hip: -0.9, lean: -0.08, twist: 0, h: b.build.hip - 0.01, alive: 0 }, 'out');
    for (const q of HALVES) b.hand(q, t, h, { right: sideOf(q) * 0.08, up: 0.62, forward: -sideOf(q) * 0.42 }, { ease: 'out', elbow: [0, 1, 0] });
    b.face('smug', h + 3, 0.2).face('angry', h + 18, 0);
    guard(b, h + 8, h + 17);
    plant(b, h + 8, 9, { at: to, yaw });
    return { free: h + 9 };
  },
});
defineAct('spreads the wings', { words: ['crane pose', 'opens the wings'], perform: (f, _o, t) => {
  const H = f.build.hip;
  f.set(t, t + 12, { h: H - 0.05, lean: 0.2, hip: -1.0, twist: 0, alive: 0 });
  for (const h of HALVES) f.hand(h, t, t + 10, { right: sideOf(h) * 0.06, up: 0.02, forward: -sideOf(h) * 0.2 }, { elbow: [0.3, 1, 0] }).hand(h, t + 10, t + 24, { right: sideOf(h) * 0.08, up: 0.74, forward: -sideOf(h) * 0.42 }, { ease: 'inOut', elbow: [0, 1, 0] });
  f.foot('front', t + 8, t + 22, f.legAt('front', 0, -0.24, 0.24, [0, -1, 0.35]), { knee: [0.1, 0.95, 1] });
  f.set(t + 11, t + 24, { h: H + 0.0, lean: -0.1 });
  for (let i = 0; i < 2; i++) for (const h of HALVES) f.nudge(h, t + 30 + i * 12, [0, -0.14, 0], 5, 0, 6);
  f.face('neutral', t + 4, 0).face('angry', t + 52, 0);
  guard(f, t + 52, t + 60);
  plant(f, t + 50, 10);
  return t + 58;
} });

// ---------------------------------------------------------------- monkey
/** Springs up out of the crouch and slaps him left, right, left, and then both ears at once. */
defineMove('monkey slaps', {
  styles: ['monkey'], words: ['slaps like a monkey', 'monkey storm', 'slaps left and right'], needs: 0.17, holds: true, distance: 0.72, frames: { wind: 11, recover: 34 }, zone: 'head', direction: [-0.9, 0, 0.3], power: 0.5, kind: 'punch',
  answers: { hit: ['dizzy'], avoid: ['back', 'lean'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 1.05 * a.m, 0.15),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const beats = c.missed ? [0] : [0, 5, 10, 17];
    const last = H + beats[beats.length - 1];
    const R = mul(rightOfDir(c.dir), a.m);
    if (!c.missed) {
      b.cut(H);
      b.set(H, H + 3, { alive: 0, hip: -0.2, twist: 0, look: 0.2 });
      beats.slice(0, 3).forEach((k, i) => { snapHead(b, H + k, norm(add(mul(R, i % 2 ? 0.95 : -0.95), mul(c.dir, 0.25))), 0.62, 1); b.pulse('sway', H + k, i % 2 ? 0.13 : -0.13, 2, 0, 5); });
      for (const h of HALVES) b.hand(h, H, H + 4, { right: sideOf(h) * 0.34, up: 0.3, forward: 0.2 }, { ease: 'out' });
      b.face(OUCH, H, 1.3).face('dizzy', last + 5, 0.5).face('angry', last + 44, 0);
      b.pulse('squash', last - 0.5, -0.06, 1.5, 2, 6);
      const wave = (k: number, p: number) => (f: number) => k * Math.sin((f - last) * 0.22 + p) * smooth((f - last) / 9);
      b.key('sway', last + 2, last + 9, wave(0.2, 0)).key('lean', last + 2, last + 9, wave(0.12, 1.4)).key('neckR', last + 2, last + 9, wave(0.28, -0.7)).key('headRoll', last + 2, last + 9, wave(0.3, -1));
      guard(b, last + 36, last + 46);
      plant(b, last + 36, 9);
    }
    // The taller the other one, the higher he jumps.
    const high = Math.min(0.75, Math.max(0, c.at[1] - a.rootAt(H)[1] - a.build.hip * 0.84 - a.build.shoulder - 0.36));
    const back = a.mark();
    let gap = c.gap;
    const write = () => {
      lunge(a, b, t, { ...c, gap }, { land: 3.6 });
      a.key('alive', t, t + 3, 0);
      a.set(t, H - 4, { h: a.build.hip * 0.42, lean: 0.75, hip: -0.5, twist: -0.3 }, 'out').set(H - 4, H, { h: a.build.hip * 0.84, lean: 0.3, hip: 0.1, twist: 0.35, neckF: -0.2 }, 'in');
      // A hop with every slap, the knees wide: he strikes from above and is down again.
      for (const k of beats) { a.pulse('h', H + k - 3, 0.13 + high, 2.6, 0.6, 3); for (const q of HALVES) { const p = a.footAt(q, H + k - 3); a.foot(q, H + k - 3, H + k + 3, { ...p, p: [p.p[0] + 1e-4, a.actor.groundAt(p.p[0], p.p[2]) + 0.022, p.p[2]] }, { arc: 0.16, ease: 'linear', knee: [1, 0.3, 0.7] }); } }
    };
    write();
    // High enough and near enough for two short arms: the distance is found from the shoulder.
    for (let i = 0; i < 6; i++) { const s = a.shoulder(H, 'back'); const miss = Math.hypot(c.at[0] - s[0], c.at[1] - s[1], c.at[2] - s[2]) - a.build.arm * 2.05; if (Math.abs(miss) < 0.012 || (miss < 0 && gap >= 0.72)) break; gap = Math.max(0.56, gap - miss); back(); write(); }
    a.hand('back', t, H - 4, { right: 0.4, up: 0.5, forward: 0.02 }, { ease: 'out', elbow: [1, 0, -0.4] }).hand('front', t, H - 4, { right: -0.3, up: 0.3, forward: 0.1 }, { ease: 'out' });
    beats.slice(0, 3).forEach((k, i) => {
      const h = i % 2 ? 'front' : 'back';
      const s = i % 2 ? -1 : 1;
      const at = H + k;
      // The spot goes with the head: the hand is on it exactly on its frame.
      const spotAt = i ? headSpot(b, at, c.dir, 1.05 * a.m * s, 0.15) : c.at;
      a.hand(h, at - (i ? 4 : 4), at - 2, add(spotAt, add(mul(R, 0.3 * s), mul(c.dir, -0.12))), { ease: 'inOut', elbow: [1, 0, 0] }).hand(h, at - 2, at, spotAt, { ease: 'in', elbow: [1, 0, 0] }).hand(h, at, at + 3, add(spotAt, add(mul(R, -0.3 * s), mul(c.dir, -0.14))), { ease: 'out', elbow: [1, 0, 0] });
      a.key('twist', at - 3, at, 0.35 * -s * -1, 'in');
    });
    if (c.missed) { a.set(H + 3, H + 9, { h: a.build.hip * 0.6, lean: 0.6 }); guard(a, H + 6, H + 15); return { at: c.at, end: H + 13 }; }
    const hits: Hit[] = beats.slice(1).map((k, i) => ({ frame: H + k, at: headSpot(b, H + k, c.dir, i === 2 ? 0 : (i % 2 ? 1.05 : -1.05) * a.m, 0.1), dir: norm(add(mul(R, i === 2 ? 0 : i % 2 ? -0.9 : 0.9), mul(c.dir, 0.4))), power: i === 2 ? 0.65 : 0.4, kind: 'punch', by: a.name, on: b.name }));
    // Both arms wide, and the clap.
    for (const h of HALVES) {
      const s = sideOf(h);
      const ear = headSpot(b, last, c.dir, 1.15 * a.m * s, 0.1);
      a.hand(h, last - 6, last - 2, add(ear, add(mul(R, 0.3 * s), mul(c.dir, -0.16))), { ease: 'out', elbow: [1, 0, 0] }).hand(h, last - 2, last, ear, { ease: 'in', elbow: [1, 0, 0] }).hand(h, last, last + 3, ear, { elbow: [1, 0, 0] });
    }
    hits[2] = { ...hits[2], at: headSpot(b, last, c.dir, 1.15 * a.m, 0.1) };
    a.key('twist', last - 5, last, 0);
    // Off again, down into the crouch, and a look at the work.
    const off = ahead(a.rootAt(last), c.dir, -0.42);
    const yaw = a.value('yaw', last);
    a.go(last + 4, last + 11, off, 'inOut').pulse('h', last + 4, 0.12, 4, 0, 4);
    for (const h of HALVES) { const q = spot(a, h, off, yaw); a.step(h, last + 5, last + 11, q.at, q.yaw, { heel: q.heel, height: 0.14 }); }
    guard(a, last + 5, last + 14);
    a.face('laugh', last + 6, 0.8).face('angry', last + 34, 0);
    a.pulse('headRoll', last + 14, 0.4, 3, 8, 3);
    return { at: c.at, end: last + 20, free: last + 40, open: last + 12, hits };
  },
});
/**
 * Round him in one leap, a hand on his shoulder, and up on his back like a rucksack: one hand over the eyes, the other one drums on the
 * head. He staggers about, and in the end two feet push off from his back.
 */
defineMove('monkey ride', {
  styles: ['monkey'], words: ['jumps on his back', 'rides on his back', 'on his back', 'sits on his back'], needs: 0.33, holds: true, distance: 0.72, start: 1.45, frames: { wind: 22, recover: 78 }, zone: 'head', direction: [0, -0.6, 0.6], power: 0.7, kind: 'throw', part: 'end',
  answers: { hit: ['down'], avoid: ['sidestep', 'duck', 'back'] },
  contact: (_a, b, h) => add(b.headAt(h), [0, b.build.head * 0.9, 0]),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const up = t + (H - t) * 0.4;
    const HB = b.build.hip;
    const P = b.rootAt(H);
    const A = a.rootAt(t);
    const near0 = ahead(P, c.dir, -c.gap - 0.36);
    a.key('alive', t, t + 3, 0);
    a.go(t, up, near0, 'inOut').set(t, up, { h: a.build.hip * 0.42, lean: 0.8, hip: 0, twist: 0, shiftF: 0 }, 'inOut');
    HALVES.forEach((h, i) => { const s = spot(a, h, near0, a.value('yaw', t)); a.step(h, t + i * (up - t) * 0.4, t + (0.55 + i * 0.4) * (up - t), s.at, s.yaw, { heel: 0.5, height: 0.06 }); a.hand(h, t, up, { right: sideOf(h) * 0.24, up: 0.05, forward: -0.2 }); });
    if (c.missed) {
      // Past him on the far side, and down on all fours.
      const S = rightOfDir(c.dir);
      const to = ahead(add(P, mul(S, S[0] * a.view[0] + S[2] * a.view[2] >= 0 ? -0.85 : 0.85)), c.dir, 0.0);
      a.go(up, H + 5, to, 'linear');
      arc(a, up, H + 5 - up, a.build.hip * 0.5, G * 1.3);
      for (const h of HALVES) { const s = spot(a, h, to, a.value('yaw', t)); a.foot(h, up, up + 5, a.legAt(h, 0.16, -0.24, 0.12, [0.3, -0.6, 0.7]), { knee: [0.9, 0.5, 0.8] }).foot(h, H - 2, H + 5, a.stand(s.at[0], s.at[1], s.yaw, s.heel)); a.hand(h, up, up + 5, { right: sideOf(h) * 0.3, up: 0.7, forward: 0.3 }); }
      guard(a, H + 9, H + 18);
      return { end: H + 18 };
    }
    // The side that the viewer sees.
    const R = rightOfDir(c.dir);
    const q = R[0] * a.view[0] + R[2] * a.view[2] >= 0 ? 1 : -1;
    const N = 42;
    const out = H + N;
    // He staggers: a small wandering way, and turns a little to and fro.
    b.cut(H - 1);
    const yb = b.value('yaw', H - 1);
    const w = (f: number) => smooth((f - H) / 8);
    const way = (f: number): Spot => { const x = f - H; return [P[0] + (Math.sin(x * 0.16) * 0.2 * c.dir[0] + (1 - Math.cos(x * 0.11)) * 0.1 * R[0] * q) * w(f), P[2] + (Math.sin(x * 0.16) * 0.2 * c.dir[2] + (1 - Math.cos(x * 0.11)) * 0.1 * R[2] * q) * w(f)]; };
    b.go(H - 1, H, way, 'linear');
    b.key('yaw', H - 1, H, (f) => yb + 0.42 * Math.sin((f - H) * 0.13) * w(f), 'linear');
    b.set(H - 1, H + 4, { hip: 0, twist: 0, shiftF: 0, shiftR: 0, alive: 0, look: 0, h: HB - 0.12 }, 'out').key('lean', H - 1, H + 5, (f) => 0.34 + 0.12 * Math.sin((f - H) * 0.2)).key('sway', H - 1, H + 5, (f) => 0.2 * Math.sin((f - H) * 0.17));
    b.face('shock', H, 1.4).face('worried', H + 12, 0.4);
    for (let i = 0, f = H + 1; f < out - 4; i++, f += 7) {
      const h = i % 2 ? 'front' : 'back';
      const at = way(f + 7);
      const s = (b.side(h) === 'R' ? 1 : -1) * 0.14;
      const y = yb + 0.42 * Math.sin((f + 7 - H) * 0.13);
      b.step(h, f, f + 6.4, [at[0] - Math.cos(y) * s, at[1] + Math.sin(y) * s], y, { height: 0.07 });
      b.pulse('h', f + 5, -0.03, 2, 0, 4);
    }
    // His hands look for the one up there and never find him.
    HALVES.forEach((h, i) => b.hand(h, H + 2, H + 8, (f) => { const k = b.bones(f); const s = b.side(h, f) === 'R' ? 1 : -1; const x = (f - H) * 0.42 + i * 2.4; return add(b.shoulder(f, h), add(mul(k.trunk.r, s * (0.36 + 0.06 * Math.sin(x))), add(mul(k.trunk.u, 0.2 + 0.18 * Math.cos(x)), mul(k.trunk.f, 0.08 + 0.14 * Math.sin(x * 0.8))))); }, { elbow: [1, 0.2, -0.3] }));
    // Round him: an open half circle, always facing him, and then his seat goes with the back of the other one.
    const seat = (f: number): Vec3 => { const k = b.bones(f); return add(k.hips, add(mul(k.trunk.u, b.build.torso * 0.98), mul(k.trunk.f, -b.build.depth - 0.125))); };
    const turn = near(a.value('yaw', t), yawOf(c.dir));
    const a0 = Math.atan2(near0[0] - P[0], near0[1] - P[2]);
    const land = seat(H);
    const goal = Math.atan2(land[0] - P[0], land[2] - P[2]);
    // From before him to behind him on the side of the viewer.
    const side = Math.atan2(R[0] * q, R[2] * q);
    const half = near(0, side - a0) + near(0, goal - side);
    const R0 = Math.hypot(near0[0] - P[0], near0[1] - P[2]);
    const R1 = Math.hypot(land[0] - P[0], land[2] - P[2]);
    const u = (f: number) => Math.min(1, Math.max(0, (f - up) / (H - up)));
    const round = (f: number): Spot => { const x = u(f); const an = a0 + half * x; const rr = R0 + (0.74 - R0) * smooth(x / 0.4) + (R1 - 0.74) * smooth((x - 0.72) / 0.28); return [P[0] + Math.sin(an) * rr, P[2] + Math.cos(an) * rr]; };
    a.go(up, up + 0.01, (f) => { if (f <= H) return round(f); const s = seat(f); return [s[0], s[2]]; }, 'linear');
    const h0 = a.bones(up).hips[1] - a.rootAt(up)[1];
    a.key('h', up, up + 0.01, (f) => { const s = seat(Math.max(f, H))[1] - P[1]; const x = u(f); return f <= H ? h0 + (s - h0) * x + 0.34 * Math.sin(Math.PI * x) : seat(f)[1] - a.actor.groundAt(seat(f)[0], seat(f)[2]); }, 'linear');
    a.key('yaw', up, up + 0.01, (f) => (f <= H ? turn + half * smooth(u(f)) : near(turn + half, b.value('yaw', f))), 'linear');
    // Straight over the seat: a lean would push the hips away from it.
    const L = 0.2;
    a.set(up, up + 4, { lean: -0.05, hip: 0, twist: 0, shiftF: 0 }).set(H - 5, H, { lean: L, shiftF: 0.17 * L * (1 - 0.3 * L), look: 0.6 });
    for (const h of HALVES) {
      const s = a.side(h) === 'R' ? 1 : -1;
      a.foot(h, up, up + 5, a.legAt(h, 0.17, -0.2, 0.14, [0.3, -0.6, 0.7]), { ease: 'out', knee: [0.9, 0.4, 0.8] });
      // Both legs round his ribs.
      a.foot(h, H - 5, H, (f) => { const k = b.bones(f); return { p: add(k.hips, add(mul(k.trunk.u, 0.17), add(mul(k.trunk.f, b.build.depth + 0.07), mul(k.trunk.r, s * 0.1)))), d: norm(add(mul(k.trunk.r, -s * 0.5), add(mul(k.trunk.f, 0.6), mul(k.trunk.u, -0.5)))), g: 0 }; }, { knee: [1, 0.35, 0.5] });
    }
    // One hand takes his shoulder on the way round, then lies over his eyes; the other one drums.
    const head = (f: number, r: number, uu: number, ff: number): Vec3 => { const k = b.bones(f); return add(k.headBase, add(mul(k.body.r, r * b.build.head), add(mul(k.neck, uu * b.build.head), mul(k.body.f, ff * b.build.head)))); };
    a.hand('front', up, up + 5, (f) => b.shoulder(f, 'front'), { ease: 'out' }).hand('front', H - 5, H + 2, (f) => head(f, -0.42 * a.mAt(f), 0.3, 0.95), { elbow: [1, 0, 0] });
    a.hand('back', up, H - 2, { right: 0.3, up: 0.8, forward: 0.1 }, { elbow: [1, 0.3, 0] }).hand('back', H - 2, H, (f) => head(f, 0.2 * a.mAt(f), 1.02, 0.1), { ease: 'in', elbow: [1, 0.3, 0] });
    const drums = [9, 17, 25, 33].map((k) => H + k);
    for (const k of drums) a.hand('back', k - 6, k - 2, (f) => head(f, 0.55 * a.mAt(f), 1.75, -0.1), { ease: 'out', elbow: [1, 0.3, 0] }).hand('back', k - 2, k, (f) => head(f, 0.2 * a.mAt(f), 1.02, 0.1), { ease: 'in', elbow: [1, 0.3, 0] });
    for (const k of [H, ...drums]) b.pulse('squash', k, -0.05, 1.5, 0, 5).pulse('headPitch', k, 0.22, 2, 0, 5).pulse('neckF', k, 0.08, 2, 0, 5);
    a.face('laugh', H + 2, 1).face('smug', out + 14, 0.4).face('angry', out + 40, 0);
    // Both feet in his back, and away.
    const soles = (f: number, s: number): FootAt => { const k = b.bones(f); return { p: add(k.hips, add(mul(k.trunk.u, 0.34), add(mul(k.trunk.f, -b.build.depth - 0.03), mul(k.trunk.r, s * 0.09)))), d: norm(add(mul(k.trunk.u, 1), mul(k.trunk.f, 0.1))), g: 0 }; };
    b.cut(out);
    const f0 = b.bones(out).body.f;
    const fall = topple(b, out, flat(f0), { frames: 13, driven: true, power: 0.6, by: a.name });
    b.face(OUCH, out, 1.4).face('dizzy', fall.land + 3, 0);
    const from0 = a.rootAt(out);
    const yaw = a.value('yaw', out);
    const y0 = a.bones(out).hips[1] - from0[1];
    const T = 17;
    a.cut(out - 4);
    for (const h of HALVES) { const s = a.side(h) === 'R' ? 1 : -1; a.foot(h, out - 5, out - 1, (f) => soles(Math.min(f, out), s), { knee: [0.7, 0.8, 0.5] }); }
    a.set(out - 5, out - 1, { lean: 0.5, shiftF: 0.05 });
    const to = ahead(from0, flat(f0), -0.95);
    a.go(out, out + T, to, 'linear').key('yaw', out - 4, out, yaw);
    const h1 = a.build.hip * 0.42;
    a.key('h', out, out + 0.01, (f) => { const x = Math.min(T, Math.max(0, f - out)); return y0 + (h1 - y0) * (x / T) + (G * 0.62) * x * (T - x); }, 'linear');
    a.key('flip', out, out + 0.01, (f) => -Math.PI * 2 * smooth((f - out) / (T - 1)), 'linear').key('flip', out + T, out + T + 0.01, 0, 'linear');
    a.set(out, out + 5, { lean: 0.7, look: 0, neckF: 0.2 }).set(out + T - 4, out + T, { lean: 0.8, look: 1, neckF: 0 });
    for (const h of HALVES) { const s = spot(a, h, to, yaw, 1.2); a.foot(h, out + 0.5, out + 5, a.legAt(h, 0.12, -0.18, 0.2, [0, -0.6, 0.7]), { knee: [0.6, 0.6, 1] }).foot(h, out + T - 6, out + T, a.stand(s.at[0], s.at[1], s.yaw, s.heel), { ease: 'inOut' }); a.hand(h, out, out + 5, { right: sideOf(h) * 0.2, up: 0.2, forward: 0.3 }).hand(h, out + T - 5, out + T, { right: sideOf(h) * 0.4, up: 0.4, forward: 0.2 }); }
    guard(a, out + T + 2, out + T + 11);
    plant(a, out + T + 3, 8, { at: to, yaw });
    const hits: Hit[] = [...drums.map((k): Hit => ({ frame: k, at: head(k, 0.2 * a.mAt(k), 1.02, 0.1), dir: [0, -1, 0], power: 0.3, kind: 'punch', by: a.name, on: b.name })), { frame: out, at: soles(out, 1).p, dir: flat(f0), power: 0.7, kind: 'kick', by: a.name, on: b.name }, ...fall.hits];
    void A;
    return { at: head(H, 0.2 * a.mAt(H), 1.02, 0.1), end: out + T + 10, free: fall.still, hits };
  },
});
/** Straight off the ground from the crouch, a big hop away, and down on all fours with the head on one side. */
defineAnswer('hops off', {
  avoids: true, own: true, words: ['monkey hop', 'springs away', 'jumps off'], needs: 0.15, time: 6, sized: true,
  against: (m) => !m.holds || m.kind === 'throw',
  perform: (b, a, hit, _move, size = 1) => {
    const h = hit.frame;
    const t = Math.max(h - 8, b.start);
    b.cut(t);
    const P = b.rootAt(t);
    const d = dirTo(a, b, h);
    const D = 0.3 + 0.28 * size;
    const [up, T] = [t + 3, 11];
    const yaw = near(b.value('yaw', t), yawOf(mul(d, -1)));
    const to = ahead(P, d, D);
    b.set(t, up, { h: b.build.hip * 0.42, lean: 0.75, hip: 0, twist: 0, alive: 0 }, 'out');
    b.go(up, up + T, to, 'linear');
    arc(b, up, T, b.build.hip * 0.48, G * 1.1);
    b.set(up, up + 4, { lean: 0.3 }).set(up + T - 4, up + T, { lean: 0.95 });
    for (const q of HALVES) {
      const s = spot(b, q, to, yaw, 1.2);
      b.foot(q, up, up + 5, b.legAt(q, 0.16, -0.24, 0.12, [0.3, -0.6, 0.7]), { ease: 'out', knee: [0.9, 0.5, 0.8] }).foot(q, up + 5, up + T, b.stand(s.at[0], s.at[1], s.yaw, s.heel), { ease: 'in', knee: [0.9, 0.2, 0.8] });
      b.hand(q, t, up + 4, { right: sideOf(q) * 0.4, up: 0.66, forward: 0.1 }, { ease: 'out', elbow: [1, 0.2, 0] });
      const g = ahead([to[0], 0, to[1]], d, -0.3);
      const k = sideOf(q) * b.m * 0.15;
      b.hand(q, up + T - 4, up + T + 1, [g[0] - Math.cos(yaw) * k, b.actor.groundAt(g[0], g[1]) + 0.04, g[1] + Math.sin(yaw) * k], { ease: 'in', elbow: [1, 0.3, 0] });
    }
    b.key('yaw', t, up + T, yaw);
    b.pulse('headRoll', up + T, 0.45, 3, 6, 4);
    b.face('shock', t, 0.6).face('smug', up + T, 0.4).face('angry', up + T + 18, 0);
    guard(b, up + T + 6, up + T + 14);
    return { free: up + T + 5 };
  },
});
defineAct('scratches', { words: ['scratches himself', 'monkey plays'], perform: (f, _o, t) => {
  f.face('smug', t + 2, 0.4).face('angry', t + 44, 0);
  f.hand('back', t, t + 6, (q) => { const c = f.bones(q); const w = Math.sin(q * 1.6) * 0.035; return add(c.hips, add(mul(c.trunk.u, 0.24 + w), add(mul(c.trunk.r, 0.22 * f.mAt(q)), mul(c.trunk.f, 0.04)))); }, { elbow: [1, 0.4, -0.2] });
  f.pulse('headRoll', t + 4, 0.5, 3, 12, 3).pulse('headRoll', t + 24, -0.5, 3, 10, 3);
  // Two hops on the spot, because he likes it.
  for (const k of [22, 32]) { f.pulse('h', t + k, 0.14, 4, 0, 4); for (const h of HALVES) { const p = f.footAt(h, t + k); f.foot(h, t + k, t + k + 8, { ...p }, { arc: 0.12, ease: 'linear' }); } }
  guard(f, t + 42, t + 50);
  return t + 46;
} });

defineArt('tiger', {
  words: ['tiger style', 'tiger kung fu', 'hung gar', 'bagh'],
  about: 'Low and heavy: tears the guard down, and pushes with everything he has',
  stance: 'tiger', keepsHands: true,
  moves: { 'tiger claw': 3, 'double palm': 1.6, 'tiger knee': 1.4, 'body blow': 0.8, 'front kick': 0.6, push: 0.5, headbutt: 0.2 },
  answers: { block: 2, 'karate block': 1.2, sidestep: 0.8, back: 0.5 },
  combos: [['tiger claw', 'tiger knee', 'double palm'], ['tiger claw', 'double palm'], ['tiger claw', 'tiger knee'], ['body blow', 'tiger claw']],
  finishes: ['double palm', 'tiger claw'],
  distance: 1.5, rest: [16, 30], circles: 0.45,
  acts: { opens: ['bares the claws'], between: ['circles', 'bares the claws'], teases: ['bares the claws'], wins: ['bares the claws'] },
  weak: { legs: 1.3, far: 1.2, body: 0.8 },
});
defineArt('crane', {
  words: ['crane style', 'crane kung fu', 'white crane'],
  about: 'Upright on one leg: gives way like a wing, and answers from below',
  stance: 'crane', keepsHands: true,
  moves: { 'wing strike': 3, 'crane kick': 1.2, 'front kick': 1.4, 'side kick': 0.8, slap: 0.4 },
  answers: { 'wing parry': 3, 'lifts the leg': 3, lean: 1.5, back: 1.2, sidestep: 1 },
  combos: [['wing strike', 'front kick'], ['wing strike', 'wing strike', 'crane kick'], ['front kick', 'wing strike']],
  finishes: ['crane kick', 'side kick'],
  distance: 1.6, rest: [18, 34], circles: 0.4,
  acts: { opens: ['spreads the wings', 'bows'], between: ['waits', 'circles'], teases: ['spreads the wings'], wins: ['spreads the wings', 'bows'] },
  weak: { throw: 1.15, near: 1.25, legs: 0.7, punch: 0.9 },
});
defineArt('monkey', {
  words: ['monkey style', 'monkey kung fu', 'bandar'],
  about: 'Low, restless, never where he was; makes fun of everybody, and it hurts all the same',
  stance: 'monkey', keepsHands: true,
  moves: { 'monkey slaps': 2.5, 'monkey ride': 0.7, sweep: 1.2, stomp: 0.8, headbutt: 0.5, 'body blow': 1, 'flying kick': 0.4 },
  answers: { 'hops off': 3, roll: 1.8, duck: 2, hop: 1, 'flips away': 0.6 },
  combos: [['stomp', 'monkey slaps'], ['body blow', 'sweep'], ['monkey slaps', 'sweep']],
  finishes: ['monkey ride', 'flying kick', 'sweep'],
  distance: 1.5, rest: [8, 20], circles: 0.8,
  acts: { opens: ['scratches'], between: ['circles', 'scratches'], teases: ['scratches'], wins: ['scratches', 'cheers'] },
  weak: { head: 0.8, kick: 1.3, body: 1.1 },
});
