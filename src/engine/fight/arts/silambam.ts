/**
 * Silambam, the long bamboo of Tamil Nadu: a turning disc with a dancer inside. The staff is as high as the forehead, held in its
 * middle by both hands, and never stands still; the feet go in a pattern under it. Whoever comes near meets the disc first.
 */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../../math.ts';
import { answerOf, defineAct, defineAnswer, defineMove, type MoveCall } from '../moves.ts';
import { defineCut, meet, meetingPoint, swing, type CutDef } from '../blades/cuts.ts';
import { defineArmedStance, inHand } from '../blades/arm.ts';
import { square } from '../blades/space.ts';
import type { Tool } from '../blades/tool.ts';
import { defineWeapon } from '../blades/weapons.ts';
import { arc } from '../leaps.ts';
import type { Fighter, FootAt } from '../rig.ts';
import { defineArt } from '../skill/arts.ts';
import { yawOf } from '../space.ts';
import { guard } from '../stances.ts';
import { plant, shuffle, spot } from '../steps.ts';
import { bodySpot, dirTo, rightOfDir } from '../strikes.ts';
import { curve, tone } from '../../solid/sculpt.ts';
import { ground, HALVES, legShort, near, reached, smooth, UP } from './indian.ts';

defineWeapon('bamboo staff', { as: 'staff', long: 0.88, end: 0.78, grip2: 0.32, blunt: true, thick: 0.015, words: ['silambam staff', 'silambam', 'kambu', 'long bamboo', 'bamboo'], color: '#d9b25c', accent: '#8a5a2a', sculpt: (s, c) => {
  s.tube(curve(12, (t) => [0.004 * Math.sin(t * 9), lerp(-0.77, 0.87, t), 0.003 * Math.sin(t * 7 + 1)]), 0.0165, { color: c.color, ink: 1 }, { sides: 12 });
  // The knots of the bamboo, and a wrapped grip in the middle.
  for (let i = 0; i < 8; i++) { const y = lerp(-0.68, 0.8, i / 7); s.tube(curve(14, (t) => [Math.cos(t * Math.PI * 2) * 0.0165, y, Math.sin(t * Math.PI * 2) * 0.0165]).slice(0, 14), 0.0045, { color: tone(c.color, -0.25), ink: 0.5 }, { loop: true, sides: 7 }); }
  for (const y of [-0.75, 0.85]) s.tube([[0, y - 0.018, 0], [0, y + 0.018, 0]], 0.0185, { color: c.accent, ink: 0.8 }, { sides: 12 });
} });
/** The staff lies aslant before the body, one hand at the forehead, one at the belt; the point looks at the feet of the other one. */
defineArmedStance('silambam', { front: [-0.1, 0.3, 0.1, 0], back: [0.12, -0.28, 1.0, 0.1], low: 0.14, turn: 0.55, lean: 0.06, twist: 0, hands: { front: [-0.12, 0.3, 0.42], back: [0.36, 0.7, 0.1] }, elbows: { front: [0.6, -0.8, 0], back: [1, 0.1, -0.5] }, alive: 0.55 }, ['staff', 'spear'], { y: [-0.55, -0.5, 0.67] });

// ---------------------------------------------------------------- the wheel
/** Frames of one turn. */
const TURN = 10;
/**
 * The figure of eight: a wheel at the side of the leading hand, one on the other side, and always on. The chest turns with it, and so
 * both hands stay on the wood. It changes sides when the staff stands upright, before the face.
 * `angle` is how far it has turned on a frame: 0 upright, a quarter points forward.
 */
export function wheels(f: Fighter, tool: Tool, t0: number, t1: number, angle: (t: number) => number, o: { over?: number; /** In one hand: the other one holds a shield. */ one?: boolean } = {}): { at: (t: number) => Vec3; way: (t: number) => { y: Vec3; x: Vec3 } } {
  const stop = t1 + (o.over ?? 3);
  /** 1 at the side of the leading hand, -1 at the other one. */
  const sideAt = (t: number) => clamp(1.7 * Math.sin(angle(Math.min(t, stop)) / 2), -1, 1);
  const tall = f.build.torso / 0.5;
  const at = (t: number): Vec3 => {
    const s = sideAt(t);
    const c = f.bones(t);
    const k = f.build.arm / 0.265;
    const up = Math.max(0.44 * tall, 0.93 - (c.hips[1] - c.root[1]));
    return add(c.hips, add(mul(c.body.r, tool.k * lerp(-0.3, 0.38, (s + 1) / 2) * k), add(mul(c.body.u, up), mul(c.body.f, (0.2 + 0.24 * (1 - s * s)) * k))));
  };
  const way = (t: number) => {
    const c = f.bones(t).body;
    const axis = norm(add(mul(c.r, tool.k), mul(c.f, 0.26 * sideAt(t))));
    const F = norm(square(c.f, axis));
    const q = angle(Math.min(t, stop));
    return { y: add(mul(UP, Math.cos(q)), mul(F, Math.sin(q))), x: add(mul(UP, -Math.sin(q)), mul(F, Math.cos(q))) };
  };
  const turning = (k: number) => (t: number) => k * sideAt(t);
  f.key('alive', t0, t0 + 3, 0).key('hip', t0, t0 + 6, turning(-0.42)).key('twist', t0, t0 + 6, turning(-0.42)).key('sway', t0, t0 + 6, turning(-0.05));
  f.hand(tool.hand, t0, t0 + 5, at, { elbow: [0.8, -0.5, 0.1] });
  if (!o.one) { f.hand(tool.hand === 'L' ? 'R' : 'L', t0, t0 + 5, at, { elbow: [0.8, -0.6, 0.1] }); tool.both(t0, t0 + 3, 1); }
  tool.turn(t0, t0 + 6, way);
  tool.rolls.push({ t0: t0 + 1, t1: t1 + 2, near: 0.12 });
  return { at, way };
}
/** Where it has to begin, so that it changes sides at the right moments and comes out of the guard without a jump. */
const START = -1.05;
/** The dancer in the disc: the staff turns, the feet go to the corners of a triangle and back. `amount` is the number of turns. */
defineAct('figure of eight', { words: ['silambam form', 'whirls the staff', 'plays the staff', 'spins the staff in both hands', 'silambam steps'], styles: ['silambam'], perform: (f, o, t, n) => {
  const tool = inHand(f, t);
  if (!tool) return t;
  const turns = n ?? 4;
  const [t0, t1] = [t, t + 4 + turns * TURN];
  const d = dirTo(f, o, t);
  const p = f.rootAt(t);
  wheels(f, tool, t0, t1, (q) => START + ((q - t0) / TURN) * Math.PI * 2);
  f.set(t0, t0 + 6, { lean: 0.05, h: f.build.hip - 0.09, neckF: 0 });
  // The pattern: forward on one side, forward on the other one, back to where it began. Always on the balls of the feet.
  const yaw = f.value('yaw', t);
  const corners: [number, number][] = [[0.3, 0.2], [0.3, -0.2], [0, 0]];
  for (let i = 0; i < turns; i++) {
    const [a, r] = i === turns - 1 ? [0, 0] : corners[i % 3];
    const s = t0 + 2 + i * TURN;
    shuffle(f, s, ground(p, d, a, r * f.m), TURN - 1, { yaw, height: 0.06 });
    f.pulse('h', s + TURN - 3, -0.035, 3, 0, 4, 'inOut');
  }
  guard(f, t1, t1 + 9);
  return plant(f, t1 - 1, 9, { at: [p[0], p[2]], yaw }) + 2;
} });

const WOOD = { hit: ['stagger', 'spin', 'down', 'fly'], avoid: ['parry', 'back', 'roll', 'sidestep'] };
const long = { styles: ['silambam'], with: ['staff'], often: 0 };
/** Two sides, one after the other, coming closer all the time; whatever is in the way is thrown aside by the end of the wood. */
defineMove('staff wheel', {
  ...long, words: ['wheel', 'silambam wheel', 'comes in with the wheel', 'advancing wheel'], needs: 0.25, kind: 'slam', distance: 1.05, start: 2.3, frames: { wind: 32, recover: 20 }, zone: 'body', direction: [0.35, -0.75, 0.75], power: 0.8, answers: WOOD,
  contact: (a, b, h, ans) => meetingPoint(a, b, h, [0.04, 0.5, 0.4], !ans?.avoids),
  misses: (_a, _b, _h, ans) => !!ans.avoids && !ans.kind,
  perform: (a, b, t, c) => {
    const tool = inHand(a, t)!;
    // On the frame of the contact it points forward and a little up, on the side of the leading hand, and is on its way down.
    const at0 = Math.PI * 0.42;
    const angle = (q: number) => at0 + ((q - c.hit) / TURN) * Math.PI * 2;
    const end = c.hit + TURN * 0.75;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const p = a.rootAt(t);
    return reached(a, c.gap, (gap) => {
      const r = b.rootAt(c.hit);
      const to: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
      a.key('yaw', t, t + 8, yaw);
      const w = wheels(a, tool, t, end, angle);
      a.set(t, t + 7, { lean: 0.1, h: a.build.hip - 0.1, neckF: 0 }).set(c.hit - 4, c.hit, { lean: 0.22, h: a.build.hip - 0.13 }, 'in');
      // Three steps, each with a change of sides.
      const n = 3;
      const F = (c.hit - 1 - t) / n;
      a.go(t + 1, c.hit, to, 'inOut');
      for (let i = 0; i < n; i++) {
        const h = (n - i) % 2 ? 'front' : 'back';
        const u = i === n - 1 ? 1 : smooth(Math.min(1, (i + 1.5) / n));
        const q: [number, number] = [lerp(p[0], to[0], u), lerp(p[2], to[1], u)];
        const s = spot(a, h, q, yaw);
        a.step(h, t + i * F + 0.5, t + (i + 1) * F, s.at, s.yaw, { height: 0.06 });
      }
      const e = spot(a, 'back', to, yaw);
      a.step('back', c.hit + 1, c.hit + 9, e.at, e.yaw, { height: 0.04, heel: 0.1 });
      // The end of the wood is on him.
      const y = w.way(c.hit).y;
      const H = sub(c.at, mul(y, tool.long));
      a.hand(tool.hand, c.hit - 4, c.hit, H, { ease: 'in', elbow: [0.8, -0.4, 0.1] }).hand(tool.hand, c.hit + 1, c.hit + 6, w.at, { elbow: [0.8, -0.5, 0.1] });
      tool.cutting = { hit: c.hit, at: c.at, y, v: w.way(c.hit).x };
      guard(a, end + 1, end + 11);
      return { at: c.at, end: Math.round(end + 9) };
    }, () => {
      // With its end, not with a hand's width of it inside of him.
      const H = sub(c.at, mul(tool.at(c.hit).y, tool.long));
      const v = sub(H, a.shoulder(c.hit, tool.hand));
      return Math.hypot(...v) - 0.47 * (a.build.arm / 0.265);
    }, { least: 0.7, most: 2 });
  },
});
/** The staff stands on the ground, the body flies round it, and both feet arrive together. */
defineMove('staff vault', {
  ...long, words: ['vaults on the staff', 'pole kick', 'staff kick', 'swings round the staff'], needs: 0.4, kind: 'kick', distance: 1.12, start: 2.2, frames: { wind: 25, recover: 24 }, zone: 'body', direction: [0, 0.2, 1], power: 0.95, part: 'end',
  answers: { hit: ['fly', 'fly', 'fly far'], avoid: ['sidestep', 'roll'] },
  contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.72, 0.02),
  perform: (a, b, t, c) => {
    const tool = inHand(a, t)!;
    const E = tool.weapon.end;
    const p = a.rootAt(t);
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const k = a.build.hip / 0.67;
    const off = c.hit - 9;
    const T = 20;
    const land = off + T;
    const out = reached(a, c.gap, (gap) => {
      const r = b.rootAt(c.hit);
      const on: [number, number] = [r[0] - c.dir[0] * gap, r[2] - c.dir[2] * gap];
      // It is planted a step before the place where he leaves the ground.
      const D = Math.hypot(on[0] - p[0], on[1] - p[2]);
      const jump = Math.max(0.12, D - 0.62);
      const R = rightOfDir(c.dir);
      const out1 = (a.side('back') === 'R' ? 1 : -1) * 0.36;
      const foot = ground(p, c.dir, D - 0.2, out1);
      const G0: Vec3 = [foot[0], a.actor.groundAt(foot[0], foot[1]) + 0.012, foot[1]];
      a.key('alive', t, t + 3, 0).key('yaw', t, t + 6, yaw).key('hip', t, t + 6, 0).key('twist', t, t + 6, 0);
      // Two quick steps, and the end of the staff goes into the ground.
      a.go(t, off, ground(p, c.dir, jump), 'fall').set(t, off - 3, { lean: 0.32, h: a.build.hip - 0.1 }).set(off - 3, off, { h: a.build.hip - 0.17, lean: 0.2 });
      const F = (off - t) / 2;
      a.step('back', t, t + F, ground(p, c.dir, jump * 0.62, 0.07 * a.m), yaw, { height: 0.09, heel: 0.3 }).step('front', t + F * 0.9, off - 1, ground(p, c.dir, jump + 0.12, -0.07 * a.m), yaw, { height: 0.08, heel: 0.4 });
      // The hand is beside the hip, and always as far from the foot of the staff as the wood is long.
      const hold = (q: number): Vec3 => { const g = add(a.shoulder(q, tool.hand), add(mul(R, out1 * 0.68), add([0, -0.34, 0], mul(c.dir, 0.12)))); return add(G0, mul(norm(sub(g, G0)), E)); };
      const stick = (q: number) => ({ y: norm(sub(hold(q), G0)), x: c.dir });
      a.hand(tool.hand, t, off - 3, hold, { elbow: [0.7, -0.6, -0.3] });
      tool.both(t, t + 3, 1).turn(t, off - 3, stick);
      tool.rolls.push({ t0: t, t1: land - 2, near: 0.13 });
      // Up, back, and both legs straight at him.
      a.go(off, c.hit, on, 'linear').go(c.hit, land, ground(on, c.dir, c.missed ? 0.3 : -0.02), 'linear');
      const y0 = a.build.hip - 0.17; const y1 = 0.42 * k; const top = Math.max(0.86 * k, c.at[1] - a.actor.groundAt(on[0], on[1]) - 0.06);
      arc(a, off, T, y1, (8 * (top - (y0 + y1) / 2)) / (T * T));
      a.set(off, c.hit - 3, { lean: -0.3, flip: -0.2 }, 'out').set(c.hit - 3, c.hit, { lean: -0.6, flip: -0.42 }, 'in').set(c.hit + 3, land - 3, { flip: 0, lean: 0.35 });
      for (const h of HALVES) {
        const s = (a.side(h) === 'R' ? 1 : -1) * 0.05;
        const d = norm(add(mul(c.dir, 0.3), add([0, 0.95, 0], mul(R, s * 1.2))));
        const sole = (q: Vec3): FootAt => ({ p: add(q, mul(d, a.build.foot * 0.5)), d, g: 0 });
        a.foot(h, off, c.hit - 3, a.legAt(h, 0.08, -0.12, 0.3, [0, 0.2, 1]), { knee: [0.3, 1, 0.6] });
        a.foot(h, c.hit - 3, c.hit, sole(add(c.at, mul(R, s))), { ease: 'in', knee: [0.2, 1, 0.4] }).foot(h, c.hit, c.hit + 2, sole(add(c.at, add(mul(R, s), mul(c.dir, c.missed ? 0.18 : 0.05)))), { knee: [0.2, 1, 0.4] });
        const e = spot(a, h, ground(on, c.dir, c.missed ? 0.3 : -0.02), yaw, 1.15);
        a.foot(h, c.hit + 4, land + (h === 'front' ? 0 : 1), a.stand(e.at[0], e.at[1], e.yaw, 0), { ease: 'inOut', knee: [0.4, 0.3, 1] });
      }
      a.set(land, land + 3, { h: 0.42 * k, lean: 0.4 }, 'out');
      guard(a, land + 5, land + 17);
      plant(a, land + 6, 10, { yaw });
      return { at: add(c.at, mul(R, 0.05)), end: Math.round(land + 14) };
    }, () => legShort(a, c.hit, 'front'), { least: 0.6, most: 1.6 });
    return out;
  },
});
/** From above with both hands, the staff bends the ground; then the other end comes up from below. */
/** With the last hand's width of the wood when it lands on somebody: what goes further would be inside of him, and be turned aside. */
export const atEnd = (cut: CutDef, c: MoveCall): CutDef => (c.missed || answerOf(c.answer).avoids ? cut : { ...cut, at: 0.99 });
// The staff goes from behind the own shoulder past the head: what stands out behind the hands is as long as what is before them.
const both = (cut: CutDef) => (a: Fighter, b: Fighter, t: number, c: MoveCall) => { inHand(a, t)?.rolls.push({ t0: t, t1: c.hit + 6, near: 0.17 }); 
  // Arms that have to go round a big belly: the wood stays nearer to the middle.
  const own = a.build.waist > 0.2 && !cut.thrust ? { ...cut, load: [cut.load[0] * 0.45, cut.load[1] - 0.06, Math.max(0.12, cut.load[2])] as Vec3 } : cut;
  return swing(atEnd(own, c))(a, b, t, c); };
const STRIKE: CutDef = { y: [-0.3, 0.32, 0.9], v: [-0.35, -0.9, 0.2], swing: 2.4, through: 1.3, load: [0.34, 0.72, -0.06], elbow: [1, 0.1, -0.3], wind: { hip: -0.85, twist: -0.4, lean: -0.08, h: -0.1 }, land: { hip: -0.1, twist: 0.35, lean: 0.3, h: -0.17, shiftF: 0.1 }, spot: [0.05, 0.8, 0.42] };
defineCut('bamboo strike', STRIKE,
  { ...long, perform: both(STRIKE), distance: 1.45, words: ['silambam strike', 'bamboo down'], frames: { wind: 13, recover: 11 }, power: 0.6, direction: [-0.35, -0.8, 0.45], answers: { hit: ['stagger', 'spin', 'down'], avoid: ['parry', 'sidestep', 'back', 'duck'] } });
const THRUST: CutDef = { y: [-0.33, 0.3, 0.9], v: [0, 0, 1], load: [0.3, 0.18, -0.2], elbow: [0.8, -0.2, -0.9], thrust: true, wind: { hip: -1.0, twist: -0.4, lean: 0.0, h: -0.17, shiftF: -0.1 }, land: { hip: -0.05, twist: 0.4, lean: 0.34, h: -0.22, shiftF: 0.14 }, spot: [0, 0.42, 0.42] };
defineCut('bamboo thrust', THRUST,
  { ...long, perform: both(THRUST), distance: 1.45, words: ['silambam thrust', 'long thrust'], frames: { wind: 12, recover: 11 }, power: 0.55, direction: [0, 0, 1], answers: { hit: ['stagger', 'fold', 'fly'], avoid: ['parry', 'sidestep', 'back'] } });
/** The disc takes it: a blow, a blade, a star, whatever comes bounces off the turning wood. */
defineAnswer('wheels it away', { avoids: true, own: true, kind: 'clash', words: ['the wheel takes it', 'wheel guard', 'spins it away', 'bounces off the wheel'], time: 7, needs: 0.33, against: (m) => m.zone !== 'legs' && !m.holds && m.kind !== 'throw' && (m.with?.length ?? 0) > 0, meet: (_b, _a, at) => at, perform: (b, a, hit, m) => {
  const h = hit.frame;
  const tool = inHand(b, h);
  if (!tool || !meet(b, a, hit, { give: 0.6 })) return { free: h + 8 };
  // It has stopped the blow: the staff takes the force up and makes a wheel of it.
  const t = h + 1;
  wheels(b, tool, t, t + TURN, (q) => -2.2 + ((q - t) / TURN) * Math.PI * 2);
  b.pulse('h', h, -0.03, 2, 1, 6);
  void m;
  guard(b, t + TURN, t + TURN + 9);
  return { free: t + TURN + 4, open: h + 6 };
} });

defineArt('silambam', {
  words: ['tamil staff', 'silambattam', 'bamboo staff fighting', 'staff dance', 'kambu'],
  about: 'A turning disc of bamboo with a dancer inside, always on its way, feet in a pattern',
  stance: 'silambam', keepsHands: true,
  moves: { 'bamboo strike': 2, 'staff swing': 1.2, 'staff backswing': 1.2, 'staff sweep': 1.2, 'bamboo thrust': 1.6, 'staff wheel': 1.8, 'staff vault': 0.8, 'whirling staff': 0.8, 'front kick': 0.6, sweep: 0.5 },
  answers: { 'wheels it away': 3, parry: 2, hop: 1.5, back: 1, sidestep: 1 },
  combos: [['staff swing', 'staff backswing', 'bamboo strike'], ['staff wheel', 'staff sweep'], ['bamboo strike', 'bamboo thrust'], ['staff backswing', 'staff sweep', 'bamboo thrust']],
  finishes: ['staff wheel', 'staff vault', 'whirling staff'],
  distance: 1.95, rest: [6, 16], circles: 0.9,
  acts: { opens: ['figure of eight'], between: ['figure of eight', 'circles'], teases: ['figure of eight'], wins: ['figure of eight', 'leans on it'] },
  idle: (f, t0, t1) => { for (let t = t0; t < t1 - 12; t += 13) f.pulse('h', t, -0.035, 4, 0, 6, 'inOut'); },
  weapons: ['staff', 'spear'],
  weak: { near: 1.5, throw: 1.3, far: 0.6 },
});
