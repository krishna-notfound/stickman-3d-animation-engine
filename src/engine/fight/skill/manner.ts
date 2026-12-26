/**
 * How a level looks. The same jab, written once in `strikes.ts`, comes from far behind with the eyes shut, or is simply there.
 *
 *   beginner   arms before the face, body turned away, feet beside each other; a huge wind-up; falls after the own fist
 *   basic      square and forward, chin out, the fist comes from behind the ear, the other hand falls
 *   trained    as in the book: wide, deep and tense, the guard high; a full lunge with a straight back, held for a moment, and back
 *   expert     never still: on his toes, the front hand low; a feint, then the head dives under the line, and he has hopped out again
 *   master     narrow and upright, one hand low, one behind the back; the arm goes, the body stays, and he stands as before while the other one still falls
 *   legend     a round back and dangling arms, as if he waited for a bus
 *   godlike    both hands behind the back, and nothing moves but one arm; with `power`: deep, wide, and the ground feels it
 *
 * Nothing here chooses a move. That is `skill/mind.ts`.
 */
import { defineExpression } from '../../actor.ts';
import { clamp, dot, lerp, mul, sub, type Vec3 } from '../../math.ts';
import type { Hit, Move, MoveCall } from '../moves.ts';
import type { Fighter, Half, Part, Ways } from '../rig.ts';
import { between, inFrame } from '../space.ts';
import { dirTo } from '../strikes.ts';
import { stanceOf, standing, type Stance } from '../stances.ts';
import { plant, spot } from '../steps.ts';
import { inHand } from '../blades/arm.ts';
import type { Tool } from '../blades/tool.ts';
import { ableIn, type Able } from './able.ts';

/** Eyes pressed shut while he strikes himself. */
const BLIND = defineExpression('blind swing', { eyes: 'closed', mouth: 'grit', brow: 0.5, tilt: -0.7 });
const STEADY = defineExpression('steady', { eyes: 'normal', mouth: 'flat', brow: -0.15, tilt: 0.12 });
const SHARP = defineExpression('sharp', { eyes: 'squint', mouth: 'flat', brow: -0.3, tilt: 0.45 });

/** He does not even look. */
const SERENE = defineExpression('serene', { eyes: 'closed', mouth: 'smile', brow: 0.15, tilt: 0 });

type Shape = Pick<Stance, 'front' | 'back' | 'low' | 'turn' | 'lean' | 'hands' | 'alive'> & { twist?: number; elbows?: Stance['elbows']; idle?: Stance['idle'] };
/** The stance of the art itself, as in the book: wider and deeper, the back straight, the heels down, and hands that guard guard higher. */
const SCHOOL = (s: Stance): Shape => {
  const up = (h: Vec3): Vec3 => (h[1] > 0.3 ? [h[0] * 0.8, h[1] + 0.08, h[2] + 0.1] : h);
  // An art that stands wide by itself does not stand wider.
  const wide = 0.1 * clamp((0.62 - s.front[1] + s.back[1]) / 0.1, 0, 1);
  return { ...s, front: [s.front[0] * 1.15, s.front[1] + wide, s.front[2], 0], back: [s.back[0] * 1.15, s.back[1] - wide, s.back[2], 0], low: s.low + 0.05, lean: s.lean * 0.3, hands: { front: up(s.hands.front), back: up(s.hands.back) } };
};
/** Feet that never stand: both off the ground for a moment, a little further on each time. */
const SPRING: Stance['idle'] = (t, seed) => { const T = 13; const q = t / T + seed * 0.37; const u = q - Math.floor(q); const up = Math.max(0, Math.sin(u * Math.PI * 1.7)); return { hop: u < 1 / 1.7 ? 0.05 * up : 0, body: { h: u < 1 / 1.7 ? 0.05 * up : -0.045 * Math.sin(((u * 1.7 - 1) / 0.7) * Math.PI), shiftF: 0.04 * Math.sin(q * Math.PI) } }; };
/** Side-on and high on his toes, the feet close, the head back, the front hand hanging low: come on. */
const LIGHT = (s: Stance): Shape => ({ ...s, front: [s.front[0], s.front[1] * 0.75, s.front[2], Math.max(s.front[3], 0.5)], back: [s.back[0], s.back[1] * 0.75, s.back[2] + 0.12, Math.max(s.back[3], 0.95)], low: s.low * 0.6, turn: s.turn + 0.3, lean: s.lean - 0.12, hands: { front: [-0.16, 0.08, 0.27], back: [0.1, 0.5, 0.2] }, elbows: { front: [0.6, -0.4, -0.6], back: [0.7, -0.9, 0] }, idle: SPRING });
/** Afraid: the arms before the face, the body turned away, the feet beside each other. */
const AFRAID: Shape = { front: [-0.09, 0.06, -0.15, 0], back: [0.1, -0.05, 0.35, 0], low: 0.015, turn: 0.75, lean: -0.13, twist: 0.1, hands: { front: [-0.04, 0.66, 0.27], back: [0.1, 0.62, 0.2] }, alive: 1, elbows: { front: [1, -0.4, 0.2], back: [1, -0.4, 0.2] } };
/** Square and forward, hands wide and low. */
const ROUGH: Shape = { front: [-0.16, 0.1, -0.1, 0], back: [0.17, -0.1, 0.35, 0], low: 0.05, turn: 0.1, lean: 0.2, hands: { front: [-0.3, 0.32, 0.27], back: [0.32, 0.26, 0.2] }, alive: 1, elbows: { front: [1, -0.3, -0.4], back: [1, -0.3, -0.4] } };
/** Upright and narrow, one hand behind the back, the other one low and open before him. */
const SAGE: Shape = { front: [-0.03, 0.08, -0.1, 0], back: [0.04, -0.06, 0.85, 0], low: 0.005, turn: 0.55, lean: -0.06, hands: { front: [-0.08, 0.24, 0.42], back: [0.02, 0.12, -0.21] }, alive: 0.2, elbows: { front: [0.5, -0.9, 0], back: [1, -0.1, -0.5] } };
/** Lazy: a round back, the arms dangle before him, the knees are soft. Nobody would be afraid of that. */
const EASY: Shape = { front: [-0.1, 0.1, -0.2, 0], back: [0.1, -0.08, 0.5, 0], low: 0.045, turn: 0.15, lean: 0.24, hands: { front: [-0.15, -0.03, 0.26], back: [0.17, -0.05, 0.2] }, alive: 0.2, elbows: { front: [0.3, -0.6, -0.6], back: [0.3, -0.6, -0.6] } };
/** Both hands behind the back, the feet together, the chin a little up. */
const STILL: Shape = { front: [-0.06, 0.015, -0.25, 0], back: [0.06, -0.015, 0.3, 0], low: -0.004, turn: 0.1, lean: -0.055, hands: { front: [-0.03, 0.06, -0.2], back: [0.04, 0.09, -0.21] }, alive: 0.1, elbows: { front: [1, -0.1, -0.5], back: [1, -0.1, -0.5] } };
/** Deep and wide, the fists low, the head before the body: the air stands still around him. */
const MIGHTY: Shape = { front: [-0.27, 0.24, -0.25, 0], back: [0.27, -0.24, 0.75, 0], low: 0.2, turn: 0.35, lean: 0.24, hands: { front: [-0.36, 0.1, 0.16], back: [0.37, 0.08, -0.06] }, alive: 0.25, elbows: { front: [1, 0.2, -0.6], back: [1, 0.2, -0.6] } };
type Body = Partial<Record<Part, number>>;
/**
 * The pictures between which a level stands. `body` and the two hands say how much of the picture replaces that of the art. The other three are what
 * his body does on top of every punch, kick and dodge at the moment that counts, whatever art and whatever blow it is.
 */
const LOOKS: { at: number; shape: Shape | ((s: Stance) => Shape); body: number; front: number; back: number; punch?: Body; kick?: Body; dodge?: Body }[] = [
  { at: 0, shape: AFRAID, body: 1, front: 1, back: 1 }, { at: 1 / 6, shape: ROUGH, body: 0.85, front: 0.85, back: 0.85 },
  { at: 1 / 3, shape: SCHOOL, body: 1, front: 1, back: 1, punch: { h: -0.05, lean: -0.3 }, kick: { lean: 0.2, h: -0.03 }, dodge: { h: -0.16, lean: 0.14 } },
  { at: 0.5, shape: LIGHT, body: 1, front: 1, back: 1, punch: { h: -0.12, lean: 0.12, sway: -0.3, neckF: 0.22 }, kick: { lean: -0.36 }, dodge: { h: -0.22, lean: -0.3 } },
  { at: 2 / 3, shape: SAGE, body: 0.9, front: 0.9, back: 0.95, punch: { lean: -0.1 }, kick: { lean: 0.3 }, dodge: { neckF: -0.35, lean: 0.18 } },
  { at: 5 / 6, shape: EASY, body: 0.85, front: 0.95, back: 0.95, punch: { neckF: 0.12 }, kick: { lean: -0.2 }, dodge: { neckF: 0.25, lean: -0.1 } }, { at: 1, shape: STILL, body: 1, front: 1, back: 1, kick: { lean: 0.38 }, dodge: { lean: 0.3, shiftF: -0.14 } },
];
/** An art that lives in the depth (tiger, wrestling, kalari) stays there: the levels change its feet and hands, not the height and the back. 0 upright, 1 deep. */
const depthOf = (s: Stance) => clamp(Math.max((s.low - 0.15) / 0.06, (Math.abs(s.lean) - 0.2) / 0.12), 0, 1);
const near = (rank: number, at: number) => clamp(1 - Math.abs(clamp(rank, 0, 1) - at) * 6, 0, 1);
/**
 * What the body of this level does on top, from four frames before `hit` on. Written before the blow, so that the blow still finds its place. `quiet` is
 * how much of his guard is left in a blow: an art that waits in the depth comes up for it, a tiger who is a master strikes standing. `room` is less
 * than 1 for a blow from near.
 */
function carries(f: Fighter, rank: number, what: 'punch' | 'kick' | 'dodge', hit: number, quiet = 0, room = 1): void {
  const s = stanceOf(f.stance); const deep = depthOf(s) * quiet;
  for (const l of LOOKS) {
    const w = near(rank, l.at) * room; if (w <= 0) continue;
    const by: Body = { ...l[what] };
    if (deep > 0 && typeof l.shape !== 'function') { by.h = (by.h ?? 0) + deep * (s.low - l.shape.low); by.lean = (by.lean ?? 0) + deep * (l.shape.lean - s.lean); }
    for (const [k, v] of Object.entries(by) as [Part, number][]) f.pulse(k, hit - 4, v * w, 4, 2, 6, 'inOut');
  }
}
/** Hands that have nothing to do in a kick or a dodge are where his level has them in the guard: high, hanging, or behind the back. */
function keeps(f: Fighter, b: Fighter, hit: number): void {
  const s = standing(f);
  for (const h of ['front', 'back'] as const) { const [right, up, forward] = s.hands[h]; const c = b.bones(hit); const p = f.handAt(hit, h); if (Math.min(between(p, p, c.hips, c.top).d, between(p, p, c.headBase, c.headBase).d - b.build.head) > 0.2) f.hand(h, hit - 5, hit - 1, { right, up, forward }, { ease: 'out', elbow: s.elbows?.[h] }); }
}
const mix = (a: readonly number[], b: readonly number[], w: number) => a.map((v, i) => lerp(v, b[i], w));
/** A stance with a part of another picture in it. */
const toward = (s: Shape, o: Shape, w: number, front = w, back = w): Stance => ({
  front: mix(s.front, o.front, w) as Stance['front'], back: mix(s.back, o.back, w) as Stance['back'], low: lerp(s.low, o.low, w), turn: lerp(s.turn, o.turn, w), lean: lerp(s.lean, o.lean, w), twist: lerp(s.twist ?? 0, o.twist ?? 0, w),
  hands: { front: mix(s.hands.front, o.hands.front, front) as Vec3, back: mix(s.hands.back, o.hands.back, back) as Vec3 }, elbows: { front: front > 0.5 ? o.elbows?.front ?? s.elbows?.front : s.elbows?.front, back: back > 0.5 ? o.elbows?.back ?? s.elbows?.back : s.elbows?.back }, alive: s.alive,
});
const armedIn = (f: Fighter) => !!inHand(f, Math.max(f.free, f.start));
export function standAs(f: Fighter, able: Able, s: Stance): Stance {
  const n = able.hands; const r = clamp(n.rank, 0, 1); const armed = armedIn(f); let q = s;
  const deep = depthOf(s);
  for (const l of LOOKS) {
    const w = near(r, l.at); if (w <= 0) continue;
    const is = able.godlike === 'power' && l.at > 0.8 ? MIGHTY : typeof l.shape === 'function' ? l.shape(s) : l.shape; const d = l.at > 0.3 ? deep : 0;
    const shape = d > 0 ? { ...is, ...toward(is, s, d * 0.5, 0), low: lerp(is.low, s.low, d), lean: lerp(is.lean, s.lean, d) } : is;
    // An art that is known by its hands keeps them, until he does not need any art any more.
    const hands = armed || (able.art.keepsHands && l.at < 0.9 && l.at > 0.4) ? 0 : w * (l.at > 0.9 ? 1 - deep : 1);
    q = toward(q, shape, l.body * w, l.front * hands, l.back * hands);
    if (is.idle && w > 0.5) q.idle = is.idle;
  }
  return { ...q, alive: s.alive * n.nerves };
}
/** What a level does while nothing happens, on top of what the art does. Only small things that a blow may interrupt. */
export function idleAs(f: Fighter, able: Able, t0: number, t1: number): void {
  const r = able.hands.rank; const F = t1 - t0; if (F < 12) return;
  if (r < 0.1) for (let t = t0; t < t1 - 5; t += 5) f.pulse('sway', t, Math.round((t - t0) / 5) % 2 ? 0.035 : -0.035, 2, 0, 3).nudge('front', t, [0, Math.round((t - t0) / 5) % 2 ? 0.02 : -0.02, 0], 2, 0, 3);
  else if (r < 0.25) { f.pulse('neckR', t0, 0.28, 5, 2, 6).pulse('twist', t0 + 2, 0.18, 6, 1, 7, 'inOut'); if (F > 26) f.pulse('neckR', t0 + 13, -0.28, 5, 2, 6); }
  else if (r > 0.6 && F > 24) f.pulse('squash', t0 + 2, 0.03, F * 0.42, 0, F * 0.42, 'inOut');
}

/** What the body and the hands do in the guard, as numbers for a manner. */
function rests(a: Fighter): { body: Partial<Record<Part, number>>; hand: (h: Half) => (t: number) => Vec3 } {
  const s = standing(a);
  const m = a.m;
  const body: Partial<Record<Part, number>> = { hip: -s.turn * m, twist: (s.twist ?? 0) * m, lean: s.lean, sway: 0, shiftF: 0, shiftR: 0, h: a.build.hip - s.low * (a.build.hip / 0.67), neckF: 0, neckR: 0 };
  return { body, hand: (h) => { const [r, u, f] = s.hands[h]; return (t) => { const c = a.bones(t); return inFrame(c.hips, c.trunk, r * m, u * c.squash, f); }; } };
}
/** Blows that stand on the ground may be done quicker or slower. Leaps, throws and long preparations are written frame by frame. */
const stretch = (m: Move): [number, number] => m.stretch ?? (m.holds || m.start || m.frames.wind >= 15 ? [1, 1.35] : [0.6, 1.7]);
const plain = (m: Move): boolean => !m.asWritten && !m.holds && !m.start && (m.kind === 'punch' || m.kind === 'kick' || m.kind === 'blade') && m.frames.wind < 20;

/** Frames from the first sign of a blow to the contact, for somebody of this level. */
export const windOf = (able: Able, m: Move, frames: number): number => { const [lo, hi] = stretch(m); const least = m.with ? 8 : m.kind === 'kick' ? 9 : m.frames.wind <= 7 ? 5 : 7; return Math.max(Math.min(least, m.frames.wind), Math.round(frames * clamp(able.hands.wind, lo, hi))); };
/** Least room between the limb that strikes and the skin of the one who gets out of the way, in metres. */
export function clearance(a: Fighter, b: Fighter, hit: number, move: Move): number {
  let least = 9;
  const kick = move.kind === 'kick';
  for (let f = hit - 3; f <= hit + 3; f += 1) {
    const c = b.bones(f); const c0 = a.bones(f);
    const [from, to]: [Vec3, Vec3] = kick
      ? (() => { const l = (['L', 'R'] as const).map((s) => ({ s, p: a.footAt(s, f) })).sort((x, y) => x.p.g - y.p.g || y.p.p[1] - x.p.p[1])[0]; return [c0.hips, l.p.p] as [Vec3, Vec3]; })()
      : (() => { const l = (['L', 'R'] as const).map((s) => ({ s, p: a.handAt(f, s) })); const way = sub(b.rootAt(f), a.rootAt(f)); const x = l.sort((q, w) => dot(sub(w.p, c0.root), way) - dot(sub(q.p, c0.root), way))[0]; const sh = a.shoulder(f, x.s); const d = sub(x.p, sh); const L = Math.hypot(...d); const R = Math.min(L, a.reach); return [sh, [0, 1, 2].map((i) => sh[i] + (d[i] / Math.max(1e-6, L)) * R) as Vec3] as [Vec3, Vec3]; })();
    const head = between(from, to, c.headBase, c.headBase).d - b.build.head * Math.min(b.build.headWide ?? 1, b.build.headTall ?? 1) - 0.03;
    const body = between(from, to, c.hips, c.top).d - b.build.chest - 0.02;
    least = Math.min(least, head, body);
  }
  return least;
}
/** How deep the head of `a` is in the head, the trunk or a standing leg of `b`, in metres. */
function into(a: Fighter, b: Fighter, f: number): number {
  const p = a.headAt(f); const c = b.bones(f); const r = a.build.head * Math.min(a.build.headWide ?? 1, a.build.headTall ?? 1);
  const head = (r + b.build.head) * 0.985 - Math.hypot(p[0] - c.headBase[0], p[1] - c.headBase[1], p[2] - c.headBase[2]);
  const trunk = r + b.build.waist * 0.8 - between(p, p, c.hips, c.top).d;
  const leg = Math.max(...(['L', 'R'] as const).map((s) => r - 0.02 - between(p, p, c.hips, c.feet[s].p).d));
  return Math.max(head, trunk, leg);
}
/** The deepest place between two frames. */
function heads(a: Fighter, b: Fighter, from: number, to: number): { over: number; at: number } {
  let over = -9; let at = from;
  for (let f = from; f <= to; f++) { const x = into(a, b, f); if (x > over) { over = x; at = f; } }
  return { over, at };
}
/** Room between a blade and the body and legs it passes. Legs count too, and a robe hangs a hand wide around them: so steel keeps 15 cm from everybody. */
function edge(tool: Tool, b: Fighter, hit: number): number {
  let least = 9;
  for (let f = hit - 3; f <= hit + 5; f++) { const s = tool.at(f); const tip: Vec3 = [0, 1, 2].map((i) => s.at[i] + s.y[i] * tool.long) as Vec3; const c = b.bones(f); for (const [p, q, r] of [[c.headBase, c.headBase, b.build.head], [c.hips, c.top, b.build.waist], [c.hips, c.feet.L.p, 0.07], [c.hips, c.feet.R.p, 0.07]] as const) least = Math.min(least, between(s.at, tip, p, q).d - r); }
  return least;
}
const SIZES = [0.14, 0.21, 0.3, 0.42, 0.55, 0.68, 0.82, 1, 1.2, 1.4];

export function waysOf(f: Fighter): Ways {
  const able = () => ableIn(f)!;
  return {
    get rank() { return able().hands.rank; }, get force() { return able().hands.force; },
    wind: (m, frames) => windOf(able(), m, frames),
    stand: (s) => standAs(f, able(), s),
    face: (when) => faceOf(able(), when),
    strike: (a, b, m, t, c, perform) => {
      const n = able().hands; const eye = able().eye;
      if (!plain(m)) { const d = perform(); if (d.end && !m.holds) d.end = Math.round(c.hit + (d.end - c.hit) * lerp(1, n.recover, 0.5)); return d; }
      const r = rests(a);
      const end = c.hit + m.frames.recover * 0.8;
      // A straight back is for the hands. A leg only comes up high when the trunk goes the other way: there a master saves nothing.
      const leg = m.kind === 'kick'; const least = (v: number) => (leg && v < 1 ? lerp(v, 1, 0.9) : v);
      // And nobody strikes a child without bending down to him.
      const down = clamp((a.rootAt(t)[1] + a.build.hip + a.build.shoulder - c.at[1] - 0.15) / 0.3, 0, 1); const land = Math.max(n.land, lerp(n.land, 1, down));
      const manner = { t0: t, go: c.hit - 3, hit: c.hit, end, wind: least(n.swing), land: least(land), after: least(n.after), rest: r.body } as Parameters<Fighter['manner']>[0];
      a.manner(manner); carries(a, n.rank, leg ? 'kick' : 'punch', c.hit, leg ? 0 : clamp(1 - land, 0, 1), leg ? 1 : clamp((m.distance - 0.7) / 0.18, 0.2, 1));
      const d = perform();
      const hits: Half = m.kind === 'punch' && dist2(a.handAt(c.hit, 'front'), c.at) < dist2(a.handAt(c.hit, 'back'), c.at) ? 'front' : 'back';
      if (m.kind === 'punch') manner.hand = { side: a.side(hits), rest: r.hand(hits) };
      const over = (d.end ?? c.hit + m.frames.recover) - c.hit;
      d.end = Math.round(c.hit + over * n.recover);
      if (leg) keeps(a, b, c.hit);
      // Learnt: the last picture is held, and then he is back at once. The higher he is, the sooner it looks as if nothing had been.
      if (n.recover < 1.2 && !a.along.length) a.pace(c.hit + 2, clamp((over * n.recover - 2 - n.holds) / Math.max(1, over - 2), 0.5, 1), n.holds);
      // What has been learnt least shows most: the fist goes far behind him before it comes.
      const far = n.swing - 1;
      if (far > 0 && m.kind === 'punch') { const g = c.hit - 4; const k = a.bones(g); const v = sub(a.handAt(g, hits), k.hips); const room = clamp((dot(v, k.body.f) + 0.3) / (0.6 * far), 0, 1); a.nudge(hits, t, [0.12 * far * room, 0.16 * far * room, -0.6 * far * room], Math.max(3, (c.hit - t) * 0.45), Math.max(0, (c.hit - t) * 0.55 - 5), 4).pulse('twist', t, -0.4 * far * room * (hits === 'front' ? -1 : 1), 4, Math.max(0, c.hit - t - 8), 4); }
      // The hand that does not strike falls, the more the less he has learnt.
      const open = 1 - n.guard;
      // Unless both do the work, as in a push.
      const both = m.kind === 'punch' && dist2(a.handAt(c.hit, hits === 'front' ? 'back' : 'front'), c.at) < 0.09;
      if (open > 0.1 && !m.with && !both) a.nudge(m.kind === 'punch' ? (hits === 'front' ? 'back' : 'front') : 'front', t + 1, [0.1 * open * (hits === 'front' ? 1 : -1), -0.3 * open, -0.2 * open], 4, c.hit - t + 2, 9);
      const fear = clamp(1 - n.rank * 7, 0, 1); const chin = clamp(1 - Math.abs(n.rank - 1 / 6) * 7, 0, 1);
      // He does not look where he strikes. The one above him sticks his chin out.
      if (fear > 0) a.pulse('headYaw', c.hit - 6, 0.75 * fear * (hits === 'front' ? -1 : 1), 4, 5, 8).pulse('headPitch', c.hit - 6, 0.35 * fear, 4, 5, 8).pulse('neckF', c.hit - 6, -0.3 * fear, 4, 3, 7);
      if (chin > 0) a.pulse('neckF', t, 0.22 * chin, 5, c.hit - t, 8).pulse('headPitch', t, -0.24 * chin, 5, c.hit - t, 8);
      if (n.balance < 0.6) d.end = stumble(a, b, c, d.end, (0.6 - n.balance) * (c.missed ? 1.7 : 0.8));
      if (eye.calm > 0.55) a.key('alive', t, t + 2, 0);
      // In and out: a feint with the other hand, and an expert is not there any more when the answer comes.
      const out = near(n.rank, 0.5); const free = hits === 'front' ? 'back' : 'front';
      if (out > 0.3 && m.kind === 'punch' && !m.with) { if (!both) a.nudge(free, t, [0, 0.26 * out, 0.24 * out], 2, 1, 3).pulse('shiftF', t, 0.07 * out, 2, 1, 3); hops(a, c.hit + 3, mul(c.dir, -0.36 * out)); }
      // A master brings his feet with him: no lunge, he simply stands there.
      if (n.rank > 0.6 && m.kind === 'punch' && !m.with && able().godlike !== 'power') { const p = spot(a, 'back', a.rootAt(c.hit), a.value('yaw', c.hit)); a.step('back', c.hit - 3.4, c.hit - 0.6, p.at, p.yaw, { heel: p.heel, height: 0.02 }); }
      // Power: the ground gives way under him, and what he hits goes on for a while.
      if (able().godlike === 'power' && n.rank > 0.9) { const p = a.rootAt(c.hit); d.hits = [...(d.hits ?? []), { frame: c.hit, at: [p[0], p[1] + 0.03, p[2]], dir: [0, -1, 0], power: 0.95, kind: 'blast', by: a.name }]; a.pulse('h', t, -0.07, 4, Math.max(0, c.hit - t - 5), 8, 'inOut'); }
      return d;
    },
    apart: (a, b, hit, until) => {
      for (let i = 0; i < 5; i++) {
        let over = 0.015; let at = 0;
        for (let f = hit - 7; f <= until; f++) { if ((a.down && a.bones(f).trunk.u[1] < 0.6) || (b.down && b.bones(f).trunk.u[1] < 0.6)) break; const x = into(a, b, f); if (x > over) { over = x; at = f; } }
        if (!at) return;
        if (i < 2) a.calmer(0.45);
        // The one who strikes takes the head back, the other one the hips.
        const t = Math.max(at - 5, hit - 6); const k = Math.min(0.5, over * 1.6);
        // Before the contact his way is fixed: then only the other one gives room.
        const mine = at > hit + 1 || missed(b, hit);
        if (mine) a.pulse('lean', t, -k * 0.75, 4, at - t + 1, 8, 'inOut').pulse('neckF', t, -k * 0.7, 4, at - t + 1, 8, 'inOut');
        if (mine || missed(b, hit)) b.pulse('shiftF', t, i ? -Math.min(0.12, over * 0.6) : 0, 4, at - t + 1, 8, 'inOut');
        if (i || !mine) b.pulse('lean', t, -k * 0.3, 4, at - t + 1, 8, 'inOut');
      }
    },
    answer: (b, a, m, hit, answer, perform) => {
      const n = able().hands;
      if (answer.avoids && !answer.kind) b.gear.passed = hit.frame;
      if (!answer.avoids) return perform(1);
      const quiet = able().eye.calm;
      let r;
      if (answer.sized && !hit.kind.startsWith('blast')) {
        // Just as far as it has to be: a beginner jumps, a master lets it pass by a hand.
        const undo = b.mark(); const free = a.free;
        const steel = m.with ? inHand(a, hit.frame) : undefined;
        const list = SIZES.concat(steel ? [1.7, 2] : []).filter((x) => x >= (steel ? 0.68 : n.rank < 0.25 ? 0.95 : n.rank < 0.6 ? 0.4 : 0.14));
        let best = { size: 1, room: -9 };
        const go = (size: number) => { const r = perform(size); carries(b, n.rank, 'dodge', hit.frame); keeps(b, a, hit.frame); return r; };
        for (const size of list) { go(size); const room = Math.min(steel ? edge(steel, b, hit.frame) : clearance(a, b, hit.frame, m), (steel ? 0.15 : n.margin) + 0.02 - 2 * Math.max(0, heads(a, b, hit.frame - 6, hit.frame + 6).over)); undo(); a.free = free; if (room > best.room) best = { size, room }; if (room >= (steel ? 0.15 : n.margin)) { best = { size, room }; break; } }
        r = go(best.size);
        if (near(n.rank, 0.5) > 0.3) r.free = Math.max(r.free ?? 0, hops(b, hit.frame + 3, mul(dirTo(a, b, hit.frame), 0.2)));
      } else r = perform(answer.kind === 'block' ? lerp(1.7, 0.45, n.rank) : 1);
      const over = (r.free ?? hit.frame + 9) - hit.frame;
      r = { ...r, free: Math.round(hit.frame + over * clamp(n.recover, 0.7, 1.7)) };
      if (quiet > 0.55) b.recast(hit.frame - 12, hit.frame + 20, (e) => (e === 'shock' || e === 'smug' || e === 'angry' || e === 'effort' ? (able().temper === 'playful' ? 'smug' : quiet > 0.8 ? STEADY : SHARP) : e));
      else if (n.rank < 0.12) b.face(BLIND, hit.frame - 6, 0.8).face('worried', hit.frame + 9, 0);
      return r;
    },
  };
}
/** Both feet leave the ground, and he is somewhere else. */
function hops(f: Fighter, t: number, by: Vec3): number {
  const p = f.rootAt(t); const to: [number, number] = [p[0] + by[0], p[2] + by[2]]; const yaw = f.value('yaw', t);
  f.go(t, t + 7, to, 'out').pulse('h', t, 0.07, 3, 0, 4, 'inOut');
  for (const h of ['front', 'back'] as const) { const s = spot(f, h, to, yaw); f.step(h, t + (h === 'front' ? 0 : 1), t + 7, s.at, s.yaw, { heel: s.heel, height: 0.1 }); }
  return t + 7;
}
/** Nothing of the blow touches him. */
const missed = (b: Fighter, hit: number) => !!b.gear.passed && b.gear.passed === hit;
const dist2 = (a: Vec3, b: Vec3) => { const d = sub(a, b); return dot(d, d); };
/** He falls behind his own fist: a step or two that nobody planned, the arms rowing. */
function stumble(a: Fighter, b: Fighter, c: MoveCall, end: number, k: number): number {
  if (k < 0.12) return end;
  const go = c.hit + 4; const p = a.rootAt(go); const F = 8 + Math.round(6 * k);
  // As far as there is room before the other one.
  const q = b.rootAt(go); const room = Math.max(0, Math.hypot(q[0] - p[0], q[2] - p[2]) - 0.82);
  const way = mul(c.dir, Math.min(room, 0.12 + (c.missed ? 0.22 : 0.05) * k));
  const to: [number, number] = [p[0] + way[0], p[2] + way[2]];
  a.go(go, go + F, to, 'out');
  plant(a, go, F, { at: to, yaw: a.value('yaw', go), first: 'back', height: 0.07 });
  a.pulse('sway', go, 0.3 * k, 4, 1, 6, 'inOut').pulse('sway', go + 8, -0.22 * k, 4, 0, 7, 'inOut').pulse('lean', go - 2, 0.3 * k, 4, 2, 9, 'inOut').pulse('h', go + 2, -0.05 * k, 4, 1, 7, 'inOut');
  a.nudge('front', go, [-0.22 * k, 0.12 * k, 0], 4, 4, 9).nudge('back', go + 2, [0.24 * k, 0.16 * k, -0.08 * k], 4, 4, 9);
  return Math.max(end, go + F + 1);
}
/** What the face shows. The temper has the last word where it says something. */
export function faceOf(a: Able, when: 'ready' | 'strike' | 'after'): [string, number] {
  const { calm, rank } = a.eye;
  if (a.temper === 'playful' && rank > 0.3) return [when === 'strike' ? SHARP : 'smug', 0.3];
  if (a.temper === 'afraid' || rank < 0.12) return when === 'strike' ? [BLIND, 0.8] : ['worried', 0.4];
  if (a.temper === 'hot' || rank < 0.25) return when === 'strike' ? ['effort', 0.9] : ['angry', 0.5];
  if (calm < 0.5) return when === 'strike' ? ['effort', 0.4] : ['angry', 0.3];
  if (calm < 0.75) return [when === 'strike' ? 'angry' : SHARP, 0.2];
  // Whoever knows a blow before it begins can wait for it with closed eyes.
  if (rank > 0.95 && a.godlike !== 'power') return when === 'strike' ? [STEADY, 0] : [SERENE, 0];
  return [when === 'strike' && rank < 0.9 && a.godlike !== 'still' ? SHARP : a.temper === 'proud' ? 'smug' : STEADY, 0];
}
export type { Hit, Stance };
export { stanceOf };
