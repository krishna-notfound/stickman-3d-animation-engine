/**
 * Gatka, the stick and shield play of the Punjab: a short stick high beside the head, a small round shield before the chest, and
 * feet that never stop springing. Large turning cuts, the shield always between the two. Shown as sport and skill, with respect.
 */
import { add, mul, norm, type Vec3 } from '../../math.ts';
import { defineArmedStance, inHand, shieldOf } from '../blades/arm.ts';
import { defineCut, swing, type CutDef } from '../blades/cuts.ts';
import { defineWeapon } from '../blades/weapons.ts';
import { G } from '../falls.ts';
import { arc } from '../leaps.ts';
import { defineAct, defineMove, type Hit } from '../moves.ts';
import { defineArt } from '../skill/arts.ts';
import { cross, yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, shuffle, spot } from '../steps.ts';
import { bodySpot, dirTo, lunge } from '../strikes.ts';
import { curve, tone } from '../../solid/sculpt.ts';
import { armShort, ground, HALVES, reached } from './indian.ts';
import { atEnd, wheels } from './silambam.ts';

defineWeapon('gatka stick', { as: 'sword', long: 0.8, end: 0.11, blunt: true, thick: 0.015, words: ['gatka', 'soti', 'fencing stick'], color: '#b9803f', accent: '#a8443a', sculpt: (s, c) => {
  s.tube([[0, -0.1, 0], [0, 0.35, 0], [0, 0.79, 0]], (t) => 0.0175 - 0.003 * t, { color: c.color, ink: 1 }, { sides: 11 });
  // A small bowl of leather over the fingers.
  s.lathe([[0.017, 0.034], [0.05, 0.03], [0.066, 0.012], [0.07, 0.016], [0.053, 0.042], [0.017, 0.048]], { color: c.accent, ink: 1, shine: 0.2 }, { sides: 20 });
  for (const y of [-0.075, 0.76]) s.tube([[0, y - 0.016, 0], [0, y + 0.016, 0]], 0.0195, { color: tone(c.accent, -0.15), ink: 0.7 }, { sides: 11 });
} });
defineWeapon('small shield', { as: 'shield', long: 0.17, end: 0.17, face: [0.17, 0.17], blunt: true, words: ['pharri', 'fari', 'gatka shield', 'little shield'], color: '#8a4b2c', accent: '#e4b43f', sculpt: (s, c) => {
  const bowl = (r0: number, r1: number, p: { color: string; ink: number; shine: number }, z = 0) => { const f = (r: number) => 0.05 + 0.05 * (1 - (r / 0.17) ** 2) + z; const a: [number, number][] = []; for (let i = 0; i <= 7; i++) { const r = Math.max(0.001, r0 + ((r1 - r0) * i) / 7); a.push([r, f(r) + 0.007]); } for (let i = 7; i >= 0; i--) { const r = Math.max(0.001, r0 + ((r1 - r0) * i) / 7); a.push([r, f(r) - 0.007]); } s.lathe(a, p, { sides: 30, warp: (q) => [q[0], q[2], q[1]], loop: r0 > 0.01 }); };
  bowl(0, 0.155, { color: c.color, ink: 1, shine: 0.2 });
  bowl(0.145, 0.17, { color: c.accent, ink: 1, shine: 0.6 }, 0.003);
  s.ball([0, 0, 0.108], [0.034, 0.034, 0.02], { color: c.accent, ink: 0.9, shine: 0.7 }, { detail: 14 });
  s.tube(curve(8, (t) => [0, 0.05 - 0.1 * t, 0.075 - 0.07 * Math.sin(t * Math.PI)]), 0.011, { color: '#5a3a28', ink: 1 });
} });
defineArmedStance('gatka', { front: [-0.07, 0.19, 0.1, 0.35], back: [0.09, -0.21, 0.75, 0.5], low: 0.09, turn: 0.3, lean: 0.08, twist: 0, hands: { front: [-0.08, 0.36, 0.43], back: [0.36, 0.72, -0.02] }, elbows: { front: [0.8, -0.7, -0.1], back: [1, 0.1, -0.6] }, alive: 0.8 }, ['sword'], { y: [-0.35, 0.62, 0.7] }, { y: [0, 1, 0.05], x: [1, 0, -0.3] });

/** Frames of one turn of the short stick. */
const TURN = 8;
/** The steps before the bout: the stick whirls on both sides, the feet spring round a small square, the shield stays in front. */
defineAct('gatka steps', { words: ['pentra', 'paintra', 'springs and whirls the stick', 'stick play'], styles: ['gatka'], perform: (f, o, t, n) => {
  const tool = inHand(f, t);
  if (!tool) return t;
  const turns = n ?? 4;
  const t1 = t + 4 + turns * TURN;
  const d = dirTo(f, o, t);
  const p = f.rootAt(t);
  const yaw = f.value('yaw', t);
  wheels(f, tool, t, t1, (q) => -0.6 + ((q - t) / TURN) * Math.PI * 2, { one: true });
  f.set(t, t + 6, { lean: 0.04, neckF: 0 });
  const corners: [number, number][] = [[0.22, 0.16], [0.22, -0.16], [0, -0.16], [0, 0]];
  for (let i = 0; i < turns; i++) {
    const [a, r] = i === turns - 1 ? [0, 0] : corners[i % 4];
    const s = t + 2 + i * TURN;
    shuffle(f, s, ground(p, d, a, r * f.m), TURN - 1, { yaw, height: 0.09 });
    // Off the ground for a moment with every step.
    f.pulse('h', s, 0.045, 3, 0, 3, 'inOut').pulse('h', s + TURN - 2, -0.05, 2, 0, 3, 'inOut');
  }
  guard(f, t1, t1 + 8);
  return plant(f, t1 - 1, 9, { at: [p[0], p[2]], yaw }) + 2;
} });
/** The stick beats twice on the own shield: let us begin. */
defineAct('taps the shield', { words: ['beats the shield', 'knocks on the shield', 'stick on the shield'], styles: ['gatka', 'sword'], perform: (f, _o, t) => {
  const tool = inHand(f, t);
  const sh = shieldOf(f, t);
  if (!tool || !sh) return t;
  const m = tool.k * f.m;
  f.set(t, t + 7, { lean: 0.02, h: f.build.hip - 0.05, hip: 0, twist: 0 }).key('alive', t, t + 3, 0);
  f.hand(sh.hand, t, t + 7, { right: -0.06 * m, up: 0.42, forward: 0.3 }, { elbow: [0.9, -0.6, 0] });
  sh.turn(t, t + 7, { y: [0, 1, 0.1], x: [0.8, 0, -0.6] });
  const hits: Hit[] = [];
  // Asked from the planned hand, not from the finished picture: that one waits for this hand.
  const on = (q: number): Vec3 => { const s = sh.planned(q); return add(f.handAt(q, sh.hand), mul(cross(s.x, s.y), 0.125)); };
  for (const [i, h] of [t + 13, t + 22].entries()) {
    const y = (q: number): Vec3 => { const c = f.bones(q).body; return norm(add(mul(c.r, -0.75 * tool.k), add([0, 0.5, 0], mul(c.f, 0.45)))); };
    const back = (q: number): Vec3 => { const c = f.bones(q).body; return norm(add(mul(c.r, 0.1 * tool.k), add([0, 1, 0], mul(c.f, 0.1)))); };
    f.hand(tool.hand, i ? h - 6 : t, h - 3, { right: 0.4 * m, up: 0.4, forward: 0.3 }, { ease: 'out', elbow: [1, -0.4, -0.2] });
    tool.turn(i ? h - 6 : t, h - 3, (q) => ({ y: back(q), x: f.bones(q).body.f }), 'out').turn(h - 3, h, (q) => ({ y: y(q), x: f.bones(q).body.f }), 'in');
    f.hand(tool.hand, h - 3, h, (q) => add(on(Math.min(q, h)), mul(y(q), -0.52)), { ease: 'in', elbow: [1, -0.4, -0.2] });
    f.pulse('squash', h, -0.025, 1, 0, 4);
    hits.push({ frame: h, at: on(h), dir: norm(mul(y(h), -1)), power: 0.35, kind: 'block', by: f.name });
  }
  guard(f, t + 26, t + 35);
  return { end: t + 34, hits };
} });

const play = { styles: ['gatka'], with: ['sword'], often: 0 };
/** Springs up, turns once in the air, and the stick comes down with the whole turn. */
const LEAP: CutDef = { y: [-0.24, 0.3, 0.92], v: [-0.7, -0.7, 0.2], swing: 2.2, load: [0.38, 0.72, 0.02], elbow: [1, 0.2, -0.4], spin: 1, strike: 4, wind: { hip: -0.4, twist: -0.4, lean: 0.02 }, land: { lean: 0.24, hip: 0.1, twist: 0.4, h: -0.16, shiftF: 0.08 }, spot: [0.1, 0.7, 0.46] };
defineCut('springing turn', LEAP, {
  ...play, words: ['gatka turn', 'leaping turn cut', 'jumps and turns', 'turning leap cut'], needs: 0.3, distance: 1.3, frames: { wind: 20, recover: 15 }, power: 0.8, direction: [-0.75, -0.5, 0.4], answers: { hit: ['spin', 'down', 'fly'], avoid: ['parry', 'block', 'duck', 'back'] },
  perform: (a, b, t, c) => {
    const r = swing(atEnd(LEAP, c))(a, b, t, c);
    // The same cut, but both feet leave the ground for the turn.
    const off = c.hit - 12;
    const T = 13;
    const k = a.build.hip / 0.67;
    a.set(t, off - 1, { h: a.build.hip - 0.2, lean: 0.16 }, 'out');
    arc(a, off, T, a.build.hip - 0.17 * k, G * 2.0);
    const to = a.rootAt(c.hit);
    const yaw = yawOf(c.dir);
    HALVES.forEach((h, i) => {
      a.foot(h, off, off + 5, a.legAt(h, 0.1, -0.4 + 0.1 * i, h === 'front' ? 0.12 : -0.22, [0, -0.8, 0.5]), { ease: 'out', knee: [0.3, 0.2, 1] });
      const s = spot(a, h, to, yaw, 1.2);
      a.foot(h, c.hit - 5, c.hit + 1 + i, a.stand(s.at[0], s.at[1], s.yaw, 0), { ease: 'inOut' });
    });
    a.set(c.hit + 1, c.hit + 4, { h: a.build.hip - 0.24 * k }, 'out');
    return r;
  },
});
/** The shield is not only a wall: it goes straight into the chest, and the way for the stick is open. */
defineMove('shield push', {
  ...play, words: ['pushes with the shield', 'shield bash', 'shield in the chest'], kind: 'slam', distance: 0.95, frames: { wind: 11, recover: 11 }, zone: 'body', direction: [0, 0.12, 1], power: 0.45,
  answers: { hit: ['stagger', 'stagger', 'down'], avoid: ['back', 'sidestep', 'block'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.72, shieldOf(a, h) ? 0.1 : 0.02),
  perform: (a, b, t, c) => {
    const go = c.hit - 4;
    const sh = shieldOf(a, t);
    const tool = inHand(a, t);
    return reached(a, c.gap, (gap) => {
      lunge(a, b, t, { ...c, gap }, { wide: 1.15 });
      a.key('alive', t, t + 3, 0);
      a.set(t, go, { hip: 0.1, twist: 0.25, lean: -0.05, h: a.build.hip - 0.14, shiftF: -0.05 }, 'out').set(go, c.hit, { hip: -0.55, twist: -0.3, lean: 0.34, h: a.build.hip - 0.13, shiftF: 0.12 }, 'in');
      a.hand('front', t, go, { right: -0.1, up: 0.42, forward: 0.2 }, { ease: 'out', elbow: [0.8, -0.7, -0.3] }).hand('front', go, c.hit, c.at, { ease: 'in', elbow: [0.8, -0.6, -0.2] }).hand('front', c.hit, c.hit + 3, add(c.at, mul(c.dir, c.missed ? 0.14 : 0.06)), { ease: 'out' });
      a.hand('back', t, c.hit, { right: 0.38, up: 0.7, forward: -0.14 }, { elbow: [1, 0.1, -0.6] });
      const face = () => { const x: Vec3 = [-c.dir[2], 0, c.dir[0]]; return { y: [0, 1, 0] as Vec3, x: cross([0, 1, 0], c.dir)[0] * x[0] + cross([0, 1, 0], c.dir)[2] * x[2] > 0 ? x : mul(x, -1) }; };
      sh?.turn(go - 1, c.hit - 0.5, face);
      tool?.turn(t, c.hit, { y: [0.2, 0.7, -0.65] });
      guard(a, c.hit + 4, c.hit + 13);
      return { at: c.at, end: c.hit + 11 };
    }, () => armShort(a, c.hit, 'front', c.at, 2.0), { least: 0.5, most: 1.6 });
  },
});

defineArt('gatka', {
  words: ['stick and shield', 'punjabi stick', 'gatkabaaz'],
  about: 'A short stick, a small round shield, springing turns: always moving, never close',
  stance: 'gatka', keepsHands: true,
  moves: { cut: 1.6, 'backhand cut': 1.5, 'overhead cut': 1.1, 'middle cut': 0.9, 'low cut': 1, 'springing turn': 1.5, 'shield push': 1.2, 'spinning cut': 0.6, 'front kick': 1, 'side kick': 0.8, push: 0.9, sweep: 0.7 },
  answers: { block: 3, parry: 2, hop: 1.4, sidestep: 1.2, back: 1, duck: 1 },
  combos: [['cut', 'backhand cut', 'springing turn'], ['shield push', 'overhead cut'], ['low cut', 'backhand cut', 'cut'], ['backhand cut', 'shield push', 'springing turn']],
  finishes: ['springing turn', 'spinning cut', 'overhead cut'],
  distance: 1.8, rest: [6, 16], circles: 0.9,
  acts: { opens: ['taps the shield', 'gatka steps'], between: ['circles', 'gatka steps'], teases: ['taps the shield'], wins: ['gatka steps', 'breathes'] },
  // On the balls of the feet all the time.
  idle: (f, t0, t1) => { for (let t = t0; t < t1 - 9; t += 11) f.pulse('h', t, 0.03, 3, 0, 4, 'inOut').pulse('h', t + 5, -0.03, 3, 0, 4, 'inOut').nudge('front', t, [0, 0.02, 0.03], 4, 0, 5); },
  weapons: ['sword', 'staff'],
  weak: { near: 1.3, legs: 1.2, blade: 0.7, throw: 1.3 },
});
