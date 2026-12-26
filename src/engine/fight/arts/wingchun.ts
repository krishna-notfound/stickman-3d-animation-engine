/** Wing Chun: narrow, on the middle line, the elbows in, a storm of short fists. */
import { handOf, OUCH, snapHead } from '../answers.ts';
import { launch, topple } from '../falls.ts';
import { defineAct, defineAnswer, defineMove, defineStyle, type Hit } from '../moves.ts';
import { flat, yawOf } from '../space.ts';
import { defineStance } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { bodySpot, dirTo, fitted, headSpot, lunge, rightOfDir } from '../strikes.ts';
import { defineArt } from '../skill/arts.ts';
import { add, ahead, gait, guard, HALVES, mul, norm, reachable, smooth, trunkSpot, type Spot } from './kit.ts';
import type { Vec3 } from '../../math.ts';

const IN: Vec3 = [0.05, -1, 0];
defineStance('wing chun', {
  front: [-0.1, 0.05, -0.35, 0], back: [0.1, -0.05, 0.35, 0], low: 0.1, turn: 0.06, lean: -0.06,
  hands: { front: [0.0, 0.52, 0.46], back: [0.0, 0.4, 0.2] }, elbows: { front: IN, back: [0.05, -1, 0.1] }, alive: 0.12,
  // Short steps, the back foot is pulled after, and above the hips nothing happens.
  goes: gait({ length: 0.2, lift: 0.015 }),
});
defineStyle('wing chun', { stance: 'wing chun', tempo: 0.85 });

/** The fist lies nearly on the chest. Nobody breathes. Then only the hip turns, and the other one is gone. */
defineMove('one-inch punch', {
  styles: ['wing chun'], words: ['one inch punch', 'inch punch', 'short punch'], needs: 0.5, stretch: [1, 1.3], distance: 0.64, frames: { wind: 28, recover: 24 }, zone: 'body', direction: [0, 0.18, 1], power: 0.95, kind: 'punch', part: 'end', often: 0.5,
  answers: { hit: ['slides back', 'fly', 'fly'], avoid: ['sidestep'] },
  contact: (a, b, h) => reachable(a, b, h, trunkSpot(b, h, dirTo(a, b, h), 0.66), 'hand', { hop: -0.12 }),
  perform: fitted({ hand: 'front', reach: 0.385 }, (a, b, t, c) => {
    const H = a.build.hip;
    const W = c.hit - t;
    // Close, before anything else.
    lunge(a, b, t, { ...c, hit: t + W * 0.5 }, { land: 1, close: 4 });
    a.go(t, t + W * 0.5, ahead(b.rootAt(c.hit), c.dir, -c.gap), 'inOut');
    a.key('alive', t, t + 3, 0);
    const touch = add(c.at, mul(c.dir, -0.055));
    a.set(t, t + W * 0.5, { hip: 0.05, twist: 0, lean: -0.02, h: H - 0.07, sway: 0, shiftF: 0 });
    a.hand('front', t, t + W * 0.42, touch, { ease: 'inOut', elbow: IN }).hand('back', t, t + W * 0.4, { right: 0.14, up: 0.14, forward: 0.06 }, { elbow: [0.5, -0.4, -1] });
    // One breath in; the shoulders come up a finger.
    a.pulse('squash', t + W * 0.55, 0.02, W * 0.2, 0, W * 0.16, 'inOut');
    // Heel, knee, hip, shoulder, fist: all of it within two frames.
    a.set(c.hit - 2.2, c.hit - 0.4, { hip: -0.62, h: H - 0.13, shiftF: 0.07 }, 'in').set(c.hit - 1.6, c.hit, { twist: -0.3, lean: 0.08 }, 'in');
    a.pivot('back', c.hit - 2.4, c.hit, yawOf(c.dir) - 0.1 * a.m, 0.7);
    a.hand('front', c.hit - 1.6, c.hit, c.at, { ease: 'in', elbow: IN }).hand('front', c.hit, c.hit + 3, add(c.at, mul(c.dir, c.missed ? 0.24 : 0.2)), { ease: 'out', elbow: IN });
    // And stays there, longer than the other one is in the air.
    guard(a, c.hit + 16, c.hit + 28);
    plant(a, c.hit + 17, 9);
    return { at: c.at, end: c.hit + 22 };
  }),
});

/** Seven fists on one line, one rolls over the other, and with each he is a hand further. The last one decides. */
defineMove('chain punches', {
  styles: ['wing chun'], words: ['chain punch', 'storm of fists', 'straight blast', 'many fists', 'rolling fists'], needs: 0.25, holds: true, distance: 0.72, frames: { wind: 8, recover: 48 }, zone: 'body', direction: [0, 0.05, 1], power: 0.6, kind: 'punch', part: 'end',
  answers: { hit: ['stagger', 'down', 'fly'], avoid: ['back', 'sidestep'] },
  contact: (a, b, h) => reachable(a, b, h, trunkSpot(b, h, dirTo(a, b, h), 0.72), 'hand', { hop: -0.12 }),
  perform: (a, b, t, c) => {
    const H = c.hit;
    const n = c.missed ? 3 : 7;
    const E = 4;
    const last = H + (n - 1) * E;
    const ht = a.build.hip;
    const step = 0.085;
    const P = b.rootAt(H);
    const yb = b.value('yaw', H);
    const far = (f: number) => { const x = Math.max(0, (f - H) / E); return step * Math.min(n - 1, x); };
    if (!c.missed) {
      // Driven back a hand with every fist; the feet can only just follow.
      b.cut(H);
      b.go(H, H + 0.01, (f) => ahead(P, c.dir, far(f) + 0.02), 'linear');
      b.set(H, H + 3, { lean: -0.06, hip: -0.1, twist: 0, h: b.build.hip - 0.06, alive: 0, look: 0.6 }, 'out');
      for (const h of HALVES) b.hand(h, H, H + 4, { right: (h === 'front' ? -1 : 1) * 0.3, up: 0.44, forward: 0.22 }, { ease: 'out' });
      for (let i = 0, f = H + 1; f < last; i++, f += 6) { const h = i % 2 ? 'front' : 'back'; const s = spot(b, h, ahead(P, c.dir, far(f + 6) + 0.05), yb); b.step(h, f, f + 5.5, s.at, s.yaw, { height: 0.04 }); }
      b.face(OUCH, H, 1.2);
    }
    const targets: Vec3[] = [];
    for (let i = 0; i < n; i++) {
      const f = H + i * E;
      const up = i % 3 === 2 && i < n - 1;
      // Belly, chest, and now and then the chin.
      const p = c.missed || !i ? add(c.at, mul(c.dir, step * i)) : reachable(a, b, f, up ? headSpot(b, f, c.dir, 0, 0.6) : bodySpot(b, f, c.dir, i % 2 ? 0.62 : 0.72), 'hand', { hop: -0.12 });
      targets.push(p);
      if (!c.missed && i && i < n - 1) { if (up) snapHead(b, f, norm(add(c.dir, [0, 0.3, 0])), 0.45, 0); else b.pulse('lean', f, 0.13, 1.4, 0, 3.2).pulse('shiftF', f, -0.03, 1.4, 0, 3); }
    }
    const back = a.mark();
    let gap = c.gap;
    // Whoever was bent forward comes up under the first fist, and he closes in on the chest.
    const usual = c.gap * (0.5 + (0.5 * a.build.arm) / 0.265) + (b.build.waist - 0.165) * 0.5;
    const place = (f: number): Spot => ahead(P, c.dir, far(f) - (c.missed ? gap : gap + (Math.min(gap, usual) - gap) * smooth((f - H) / 4)));
    const write = () => {
      lunge(a, b, t, { ...c, gap }, { land: 2 });
      a.go(H, H + 0.01, place, 'linear');
      a.key('alive', t, t + 3, 0).set(t, H, { hip: 0, twist: 0, lean: 0.03, h: ht - 0.09, sway: 0, shiftF: 0 });
    };
    write();
    // The elbow never gets quite straight: more fists in less time.
    for (let i = 0; i < 12; i++) { const s = a.shoulder(H, 'front'); const m = Math.hypot(c.at[0] - s[0], c.at[1] - s[1], c.at[2] - s[2]) - a.build.arm * 1.9; if (Math.abs(m) < 0.01) break; gap = Math.min(1.5, Math.max(0.56, gap - m)); back(); write(); }
    const yaw = a.value('yaw', H);
    for (let i = 0, f = H + 2; f < last; i++, f += 4) { const h = i % 2 ? 'back' : 'front'; const s = spot(a, h, ahead([place(f + 5)[0], 0, place(f + 5)[1]], c.dir, 0.02), yaw); a.step(h, f, f + 3.8, s.at, s.yaw, { heel: s.heel, height: 0.015 }); }
    targets.forEach((p, i) => {
      const f = H + i * E;
      const h = i % 2 ? 'back' : 'front';
      const end = i === n - 1;
      const w = end ? 0.3 : 0.16;
      a.key('hip', f - 2.4, f, (h === 'front' ? -1 : 1) * w, 'in');
      // Low back to the chest, up over the other fist, and out: a wheel.
      const wait = { right: 0.0, up: 0.42, forward: 0.17 };
      a.hand(h, i < 2 ? t : f - E - 1.6, f - 2.6, wait, { ease: 'inOut', elbow: IN }).hand(h, f - 2.6, f, p, { ease: 'in', elbow: IN }).hand(h, f, f + 1.2, add(p, mul(c.dir, 0.025)), { ease: 'out', elbow: IN });
      if (!end) a.hand(h, f + 1.2, f + 4, { right: 0, up: 0.26, forward: 0.24 }, { ease: 'inOut', elbow: IN });
    });
    a.set(last - 2, last, { lean: 0.14, h: ht - 0.13 }, 'in');
    guard(a, last + 9, last + 18);
    plant(a, last + 6, 9, { at: place(last), yaw });
    if (c.missed) return { at: c.at, end: last + 9 };
    const hits: Hit[] = targets.slice(1).map((p, i) => ({ frame: H + (i + 1) * E, at: p, dir: c.dir, power: i === n - 2 ? Math.max(0.7, c.power) : 0.25, kind: 'punch', by: a.name, on: b.name }));
    b.cut(last);
    b.face(OUCH, last, 1.5).face('dizzy', last + 16, 0);
    const fall = c.power > 0.75 ? launch(b, last, c.dir, { dist: 1.5, air: 17, shape: 'fold', power: 0.8, by: a.name }) : topple(b, last, c.dir, { driven: true, soft: true, frames: 14, power: 0.6, by: a.name });
    return { at: c.at, end: last + 15, free: fall.still, hits: [...hits, ...fall.hits] };
  },
});

/** One hand slaps the guard down and stays on it, the fist comes over it at once. */
defineMove('trap and hit', {
  styles: ['wing chun'], words: ['traps the hand', 'slaps the guard down', 'trap', 'pak sau'], needs: 0.33, distance: 0.72, frames: { wind: 11, recover: 9 }, zone: 'head', direction: [0, 0.05, 1], power: 0.5, kind: 'punch',
  answers: { hit: ['snap', 'snap', 'stagger'], avoid: ['back', 'lean'] },
  contact: (a, b, h) => reachable(a, b, h, headSpot(b, h, dirTo(a, b, h), 0, 0.5), 'hand'),
  perform: fitted({ hand: 'back', reach: 0.5 }, (a, b, t, c) => {
    const H = a.build.hip;
    const slap = c.hit - 4;
    lunge(a, b, t, c, { land: 3 });
    a.key('alive', t, t + 3, 0);
    a.set(t, slap - 1, { hip: 0.1, twist: 0, lean: -0.03, h: H - 0.1 });
    // Down on his front hand, wherever it is. The hand he hits with waits behind it.
    const his = b.handAt(slap, 'front');
    a.hand('front', t, slap - 2, { right: 0.02, up: 0.62, forward: 0.3 }, { elbow: IN });
    if (c.missed) a.hand('front', slap - 2, slap + 1, { right: 0, up: 0.3, forward: 0.42 }, { ease: 'in', elbow: IN });
    else {
      a.hand('front', slap - 2, slap, add(his, [0, 0.05, 0]), { ease: 'in', elbow: IN });
      const down = add(his, add([0, -0.19, 0], mul(c.dir, 0.05)));
      b.hand('front', slap, slap + 2.5, down, { ease: 'out' });
      a.hand('front', slap, slap + 2.5, add(down, [0, 0.05, 0]), { ease: 'out', elbow: IN });
    }
    a.hand('back', t, slap, { right: 0.03, up: 0.42, forward: 0.16 }, { elbow: IN }).hand('back', c.hit - 3, c.hit, c.at, { ease: 'in', elbow: IN }).hand('back', c.hit, c.hit + 2, add(c.at, mul(c.dir, c.missed ? 0.14 : 0.05)), { ease: 'out', elbow: IN });
    a.set(c.hit - 3, c.hit, { hip: 0.45, twist: 0.1, lean: 0.1, h: H - 0.12, shiftF: 0.05 }, 'in');
    guard(a, c.hit + 3, c.hit + 10);
    return { at: c.at, end: c.hit + 7 };
  }),
});

/** Forearm on forearm, round and round, slowly; each feels what the other one wants. Then one of them has felt enough. */
defineMove('sticky hands', {
  styles: ['wing chun'], words: ['chi sao', 'sticky arms', 'feels his arms'], needs: 0.5, holds: true, distance: 0.8, frames: { wind: 12, recover: 74 }, zone: 'body', direction: [0, 0.1, 1], power: 0.55, kind: 'block', often: 0.4,
  answers: { hit: ['slides back'], avoid: ['back'] },
  contact: (a, b, h) => { const [p, q] = [a.rootAt(h), b.rootAt(h)]; return [(p[0] * 0 + q[0]) - dirTo(a, b, h)[0] * 0.4, b.shoulder(h, 'front')[1] - 0.05, q[2] - dirTo(a, b, h)[2] * 0.4]; },
  perform: (a, b, t, c) => {
    const H = c.hit;
    const F = 50;
    const go = H + F;
    lunge(a, b, t, c, { land: 1 });
    a.key('alive', t, t + 3, 0).set(t, H, { hip: 0, twist: 0, lean: 0.03, h: a.build.hip - 0.1 });
    if (c.missed) { for (const h of HALVES) a.hand(h, t, H, { right: h === 'front' ? -0.05 : 0.05, up: 0.46, forward: 0.42 }, { elbow: IN }); guard(a, H + 3, H + 11); return { end: H + 9 }; }
    const P = b.rootAt(H);
    const mid = add(P, mul(c.dir, -c.gap / 2));
    const R = rightOfDir(c.dir);
    const y0 = Math.min(a.shoulder(H, 'front')[1], b.shoulder(H, 'front')[1]) - 0.04;
    b.cut(H - 6);
    b.set(H - 6, H, { hip: 0, twist: 0, lean: 0.03, h: b.build.hip - 0.1, alive: 0, sway: 0 });
    // Two circles, one hand up while the other one is down; quicker and quicker, forward and back.
    const phase = (f: number) => { const x = Math.max(0, f - H); return x * 0.17 + x * x * 0.0032; };
    const push = (f: number) => 0.06 * Math.sin((f - H) * 0.19) * smooth((f - H) / 8);
    const meet = (k: number) => (f: number): Vec3 => { const q = phase(f) + (k > 0 ? 0 : Math.PI); return add(mid, add(mul(R, k * 0.1 + 0.035 * Math.cos(q)), add([0, y0 + 0.13 * Math.sin(q), 0], mul(c.dir, push(f) + 0.03 * Math.cos(q))))); };
    for (const k of [1, -1]) {
      const [s, o] = k > 0 ? (['R', 'L'] as const) : (['L', 'R'] as const);
      // His right wrist lies on the left wrist of the other one: both hands of a pair are on the same side.
      const m = meet(k);
      a.hand(s, H - 6, H, (f) => add(m(f), mul(c.dir, 0.05)), { elbow: IN });
      b.hand(o, H - 6, H, (f) => add(m(f), add(mul(c.dir, -0.05), [0, 0.035, 0])), { elbow: IN });
    }
    a.key('shiftF', H, H + 6, (f) => push(f) * 0.9).key('hip', H, H + 6, (f) => 0.12 * Math.sin(phase(f)) * a.mAt(f));
    b.key('shiftF', H, H + 6, (f) => -push(f) * 0.9).key('hip', H, H + 6, (f) => 0.12 * Math.sin(phase(f)) * b.mAt(f));
    // Through: one palm presses both arms down, the other one is on the chest.
    const hit = go + 5;
    b.cut(go);
    const his = HALVES.map((h) => b.handAt(go, h));
    for (const [i, h] of HALVES.entries()) b.hand(h, go, go + 4, add(his[i], add([0, -0.24, 0], mul(c.dir, 0.06))), { ease: 'out' });
    const lowest = add(mid, add([0, y0 - 0.15, 0], mul(c.dir, 0.04)));
    a.hand('front', go, go + 4, lowest, { ease: 'out', elbow: [0.6, -0.2, 0] });
    b.key('shiftF', go, go + 3, 0);
    const spotB = reachable(a, b, hit, bodySpot(b, hit, c.dir, 0.74), 'hand', { hop: -0.12 });
    a.hand('back', go, hit - 3, { right: 0.03, up: 0.42, forward: 0.14 }, { elbow: IN }).hand('back', hit - 3, hit, spotB, { ease: 'in', elbow: IN }).hand('back', hit, hit + 3, add(spotB, mul(c.dir, 0.08)), { ease: 'out', elbow: IN });
    a.key('shiftF', go, hit, 0.13, 'in').set(go, hit, { lean: 0.2, hip: 0.35, h: a.build.hip - 0.14 }, 'in');
    b.cut(hit);
    b.face('shock', hit, 1.4);
    const fall = launch(b, hit, c.dir, { dist: 1.0 + 0.7 * c.power, air: 14, shape: 'fold', power: 0.6, by: a.name });
    b.face(OUCH, fall.land, 1).face('dizzy', fall.land + 8, 0);
    a.face('neutral', H, 0).face('effort', go, 0.6).face('angry', hit + 12, 0); b.face('neutral', H, 0);
    guard(a, hit + 10, hit + 20);
    plant(a, hit + 10, 9);
    return { at: add(meet(1)(H), mul(c.dir, 0.05)), end: hit + 18, free: fall.still, hits: [{ frame: hit, at: spotB, dir: c.dir, power: 0.65, kind: 'punch', by: a.name, on: b.name }, ...fall.hits] };
  },
});

/** The elbow goes up, the hand hangs down like a broken wing, and the blow slides along it past the shoulder. */
defineAnswer('wing arm', {
  avoids: true, own: true, kind: 'block', words: ['bong sau', 'elbow up', 'lets it slide off'], needs: 0.25, time: 4,
  against: (m) => !m.holds && m.kind === 'punch' && m.zone !== 'legs' && m.power < 0.85,
  meet: (_b, _a, at, d) => add(at, mul(flat(d), -0.15)),
  perform: (b, a, hit) => {
    const h = hit.frame;
    const t = Math.max(h - 5, b.start);
    b.cut(t);
    const d = flat(hit.dir);
    const R = mul(rightOfDir(d), -b.m);
    // Only the hip turns away; the feet stay where they are.
    b.set(t, h, { hip: 0.55, twist: 0.1, lean: -0.05, h: b.build.hip - 0.11, alive: 0 }, 'in');
    b.hand('front', t, h, add(hit.at, add(mul(R, -0.07), [0, -0.07, 0])), { ease: 'in', elbow: [0.7, 1, 0] });
    const past = add(hit.at, add(mul(R, 0.2), mul(d, 0.06)));
    b.hand('front', h, h + 4, add(past, [0, -0.05, 0]), { ease: 'out', elbow: [0.7, 1, 0] });
    b.hand('back', t, h, { right: 0.02, up: 0.5, forward: 0.2 }, { elbow: IN });
    a.hand(handOf(a, h, hit.at), h, h + 4, add(past, mul(R, 0.05)), { ease: 'out' });
    a.pulse('lean', h, 0.08, 3, 1, 7);
    guard(b, h + 4, h + 10);
    return { free: h + 3 };
  },
});
defineAct('rolls the fists', { words: ['shows the fists', 'warms up the fists', 'fists in the air'], perform: (f, _o, t) => {
  f.set(t, t + 5, { alive: 0, lean: 0.0, hip: 0, h: f.build.hip - 0.1 });
  const n = 8;
  for (let i = 0; i < n; i++) {
    const h = i % 2 ? 'back' : 'front';
    const q = t + 7 + i * 3.6;
    f.hand(h, i < 2 ? t : q - 4.6, q - 2.4, { right: 0, up: 0.42, forward: 0.17 }, { elbow: IN }).hand(h, q - 2.4, q, { right: 0, up: 0.56, forward: 0.48 }, { ease: 'in', elbow: IN }).hand(h, q + 0.4, q + 3, { right: 0, up: 0.3, forward: 0.24 }, { elbow: IN });
    f.pulse('hip', q - 2, h === 'front' ? -0.12 : 0.12, 2, 0, 3);
  }
  const e = t + 7 + n * 3.6;
  guard(f, e, e + 5);
  plant(f, t, 6);
  return e + 12;
} });

defineArt('wing chun', {
  words: ['wingchun', 'ving tsun', 'yong chun', 'ip man style'],
  about: 'Narrow and still on the middle line, then a storm of short fists from very near',
  stance: 'wing chun', keepsHands: true,
  moves: { 'trap and hit': 3, 'chain punches': 1.4, 'one-inch punch': 0.4, 'sticky hands': 0.5, 'double palm': 0.6, elbow: 1.2, stomp: 0.8, jab: 0.6 },
  answers: { 'wing arm': 3, parry: 2.2, block: 0.6, sidestep: 0.8 },
  combos: [['trap and hit', 'elbow'], ['trap and hit', 'chain punches'], ['stomp', 'trap and hit'], ['jab', 'trap and hit', 'double palm']],
  finishes: ['chain punches', 'one-inch punch', 'double palm'],
  distance: 1.3, rest: [14, 28], circles: 0.1,
  acts: { opens: ['rolls the fists', 'waits'], between: ['waits'], teases: ['waits'], wins: ['waits', 'bows'] },
  weak: { kick: 1.4, far: 1.4, throw: 1.3, near: 0.7, punch: 0.75 },
});
