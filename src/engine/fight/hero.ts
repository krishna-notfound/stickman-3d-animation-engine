/**
 * Heroes: landing on one knee, leaps, dashes, a punch that sends people far away, a fist in the ground, energy from the hands,
 * stopping something heavy with one hand, hovering and flying. Fire and light are not drawn here: `bolts` says where they are.
 */
import { add, clamp, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import { OUCH, drift } from './answers.ts';
import { ahead, G, launch } from './falls.ts';
import { arc, landOn } from './leaps.ts';
import { defineAct, defineAnswer, defineMove, type Hit, type MoveCall, type Performed } from './moves.ts';
import type { Half } from './rig.ts';
import type { Fighter } from './rig.ts';
import { yawOf } from './space.ts';
import { guard } from './stances.ts';
import { plant, spot } from './steps.ts';
import { bodySpot, dirTo, headSpot, lunge } from './strikes.ts';

const HALVES: Half[] = ['front', 'back'];
const side = (h: Half) => (h === 'front' ? -1 : 1);
const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));

/** Something that leaves the hands: gathered between them, thrown at `release`, there at `arrive`. */
export interface Bolt {
  kind: 'energy' | 'fire'; by: string;
  /** First and last frame of gathering. */
  charge: [number, number]; release: number; arrive: number;
  /** Where it is on a frame: between the hands, then on its way. */
  at: (f: number) => Vec3;
  /** 0 to 1 while it grows, then 1. */
  size: (f: number) => number;
  dir: Vec3; power: number;
  /** It stays in the hands and reaches from there to the target, like a flame thrower, instead of flying off. */
  beam: boolean;
}
export const boltsOf = (f: Fighter): Bolt[] => (f.gear.bolts as Bolt[]) ?? [];

/** One knee and one fist on the ground, the other arm back like a wing, the head low, then up. */
export function kneelDown(a: Fighter, t0: number, t1: number, at: [number, number], yaw: number): void {
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const s = a.side('back') === 'R' ? 1 : -1;
  const P: Vec3 = [at[0], 0, at[1]];
  const wide = (q: [number, number], w: number): [number, number] => [q[0] - Math.cos(yaw) * w, q[1] + Math.sin(yaw) * w];
  a.set(t0, t1, { h: a.build.leg * 1.08, lean: 0.98, hip: 0, twist: 0.2, shiftF: 0, sway: 0, flip: 0, spin: 0, tilt: 0, neckF: 0.1, alive: 0 }, 'in');
  const front = wide(ahead(P, f, 0.3), -s * 0.13);
  a.foot('front', t0, t1, a.stand(front[0], front[1], yaw + 0.15 * a.m), { ease: 'in' });
  const back = wide(ahead(P, f, -0.33), s * 0.1);
  a.foot('back', t0, t1, { p: [back[0], a.actor.groundAt(back[0], back[1]) + 0.03, back[1]], d: norm([f[0] * 0.5, -0.85, f[2] * 0.5]), g: 0 }, { ease: 'in', knee: [0.1, -0.5, 1] });
  const fist = wide(ahead(P, f, 0.3), s * 0.12);
  a.hand('back', t0, t1, [fist[0], a.actor.groundAt(fist[0], fist[1]) + 0.036, fist[1]], { ease: 'in', elbow: [0.6, 0.2, -0.6] });
  a.hand('front', t0, t1 + 2, { right: -0.5, up: 0.28, forward: -0.26 }, { ease: 'out', elbow: [0.4, 0.2, -0.9] });
  a.set(t0, t1, { headPitch: 0.35, look: 0 });
}
/** Slowly up from the knee: the eyes first. */
function riseUp(a: Fighter, t: number, at: [number, number], yaw: number, F = 22): number {
  a.set(t, t + 10, { headPitch: -0.1, look: 1 });
  a.set(t + 8, t + 8 + F, { h: a.build.hip, lean: 0, twist: 0, neckF: 0 });
  a.set(t + 8, t + 8 + F, { headPitch: 0 });
  a.hand('back', t + 8, t + 6 + F, { right: 0.21, up: 0.0, forward: 0.06 }).hand('front', t + 8, t + 8 + F, { right: -0.21, up: 0.0, forward: 0.06 });
  const p = spot(a, 'back', at, yaw);
  a.step('back', t + 12, t + 8 + F * 0.8, p.at, p.yaw, { height: 0.04 });
  const q = spot(a, 'front', at, yaw);
  a.step('front', t + 8 + F * 0.8, t + 8 + F * 1.2, q.at, q.yaw, { height: 0.03 });
  a.key('alive', t + 8 + F, t + 16 + F, 0.3);
  return t + 9 + F * 1.2;
}

/** Comes down from the sky, or from far away, onto one knee. `from` is where the leap begins, seen from the landing. */
export function heroLanding(a: Fighter, t: number, o: { at?: [number, number]; from?: { back: number; high: number }; frames?: number; hold?: number } = {}): { hit: number; end: number; hits: Hit[] } {
  const yaw = a.value('yaw', t);
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const here = a.rootAt(t);
  const at = o.at ?? [here[0], here[2]];
  const from = o.from ?? { back: 1.6, high: 4.6 };
  const T = o.frames ?? 17;
  const hit = t + T;
  const P = ahead([at[0], 0, at[1]], f, -from.back);
  a.key('alive', t - 0.5, t - 0.49, 0, 'linear');
  a.go(t - 0.5, t - 0.49, (q) => { const u = clamp((q - t) / T, 0, 1); return [lerp(P[0], at[0], u), lerp(P[1], at[1], u)]; }, 'linear').go(hit, hit + 0.01, at, 'linear');
  a.key('h', t - 0.5, t - 0.49, (q) => { const u = clamp((q - t) / T, 0, 1); return lerp(from.high, a.build.leg * 1.08, u * (0.35 + 0.65 * u)); }, 'linear');
  a.set(t - 0.5, t - 0.48, { lean: 0.1, hip: 0, twist: 0, flip: 0.15 }, 'linear');
  for (const h of HALVES) { a.hand(h, t - 0.5, t - 0.48, { right: side(h) * 0.42, up: 0.66, forward: -0.12 }, { elbow: [0.3, 0, -1] }); a.foot(h, t - 0.5, t - 0.48, a.legAt(h, 0.07, h === 'front' ? -0.42 : -0.58, h === 'front' ? 0.2 : -0.14, [0, -1, 0.3])); }
  kneelDown(a, hit - 5, hit, at, yaw);
  a.key('flip', hit - 5, hit, 0);
  a.pulse('h', hit, -0.05, 2, 1, 7).pulse('squash', hit, -0.08, 2, 1, 7);
  const end = riseUp(a, hit + (o.hold ?? 20), at, yaw);
  return { hit, end, hits: [{ frame: hit, at: a.handAt(hit, 'back'), dir: [0, -1, 0], power: 0.9, kind: 'slam', by: a.name }] };
}
defineAct('lands', { enters: 'air', words: ['hero landing', 'lands from the sky', 'drops from the sky'], styles: ['hero'], perform: (f, _o, t) => heroLanding(f, t) });

/** A leap over the whole scene, a landing in the knees. */
export function superJump(a: Fighter, t: number, to: [number, number], o: { high?: number; knee?: boolean } = {}): { hit: number; end: number; hits: Hit[] } {
  const p = a.rootAt(t);
  const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
  const yaw = near(a.value('yaw', t), Math.atan2(to[0] - p[0], to[1] - p[2]));
  const up = t + 10;
  const T = Math.round(17 + D * 2.4 + (o.high ?? 0) * 6);
  const land = up + T;
  a.key('alive', t, t + 3, 0).key('yaw', t, t + 6, yaw);
  // Deep first: the lower, the higher it looks.
  a.set(t, up - 2, { h: a.build.hip * 0.46, lean: 0.75, hip: 0, twist: 0, look: 0.4 }, 'out');
  plant(a, t, 7, { at: [p[0], p[2]], yaw, wide: 1.1 });
  for (const h of HALVES) a.hand(h, t, up - 2, { right: side(h) * 0.3, up: 0.1, forward: -0.36 }, { ease: 'out' }).hand(h, up - 2, up + 4, { right: side(h) * 0.22, up: 0.9, forward: 0.22 }, { ease: 'out' }).hand(h, up + 6, up + 14, { right: side(h) * 0.44, up: 0.5, forward: -0.16 });
  a.go(up, land, to, 'linear');
  arc(a, up, T, o.knee === false ? a.build.hip * 0.6 : a.build.leg * 1.08, G * 1.7);
  a.set(up, up + 4, { lean: 0.15, flip: 0.25 }, 'out').set(land - 8, land - 2, { flip: 0, lean: 0.25 });
  a.foot('front', up, up + 6, a.legAt('front', 0.06, -0.36, 0.24, [0, -0.8, 0.6]), { ease: 'out' }).foot('back', up, up + 6, a.legAt('back', 0.08, -0.56, -0.32, [0, -0.6, -1]), { ease: 'out' });
  if (o.knee === false) {
    landOn(a, land, to, yaw, { low: 0.5 });
    guard(a, land + 6, land + 16);
    return { hit: land, end: plant(a, land + 7, 9, { at: to, yaw }) + 1, hits: [{ frame: land, at: [to[0], a.actor.groundAt(to[0], to[1]) + 0.02, to[1]], dir: [0, -1, 0], power: 0.55, kind: 'step', by: a.name }] };
  }
  kneelDown(a, land - 5, land, to, yaw);
  a.pulse('h', land, -0.05, 2, 1, 7);
  return { hit: land, end: riseUp(a, land + 12, to, yaw, 18), hits: [{ frame: land, at: a.handAt(land, 'back'), dir: [0, -1, 0], power: 0.8, kind: 'slam', by: a.name }] };
}
defineAct('leaps', { enters: true, words: ['super jump', 'jumps across', 'leaps across'], styles: ['hero'], perform: (f, o, t, n) => { const d = dirTo(f, o, t); const p = f.rootAt(t); const D = n ?? Math.max(0.25, Math.hypot(o.rootAt(t)[0] - p[0], o.rootAt(t)[2] - p[2]) - 1.15); return superJump(f, t, ahead(p, d, D)); } });

/** Faster than the eye: a deep start, a few long steps, stopping with a slide. */
export function dash(a: Fighter, t: number, to: [number, number]): number {
  const p = a.rootAt(t);
  const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
  const d: Vec3 = [(to[0] - p[0]) / D, 0, (to[1] - p[2]) / D];
  const yaw = near(a.value('yaw', t), yawOf(d));
  const go = t + 9;
  const F = Math.max(6, D * 2.6);
  const end = go + F;
  a.key('alive', t, t + 3, 0).key('yaw', t, t + 5, yaw);
  a.set(t, go - 2, { h: a.build.hip * 0.62, lean: 0.85, hip: -0.3, twist: 0, look: 1 }, 'out');
  plant(a, t, 7, { at: [p[0], p[2]], yaw, wide: 1.35 });
  a.hand('front', t, go - 2, { right: -0.2, up: 0.3, forward: 0.34 }).hand('back', t, go - 2, { right: 0.24, up: 0.14, forward: -0.36 });
  a.go(go, end, to, (u) => u * (2 - u)).set(go, go + 3, { lean: 0.95, h: a.build.hip * 0.72, hip: 0 });
  for (const h of HALVES) a.hand(h, go, go + 4, { right: side(h) * 0.24, up: 0.2, forward: -0.42 }, { ease: 'out', elbow: [0.2, 0, -1] });
  const n = Math.max(2, Math.round(D / 1.15));
  const w = (u: number) => u * (2 - u);
  for (let i = 0; i < n; i++) {
    const h: Half = i % 2 ? 'front' : 'back';
    const land = go + ((i + 1) / n) * F;
    const q = ahead(p, d, i === n - 1 ? D + (h === 'front' ? 0.24 : 0.1) : D * w(Math.min(1, (i + 1.6) / n)));
    const s = (a.side(h) === 'R' ? 1 : -1) * 0.07;
    a.step(h, Math.max(go - 1, land - (F / n) * 1.5), land, [q[0] - Math.cos(yaw) * s, q[1] + Math.sin(yaw) * s], yaw, { height: 0.12, heel: 0.4 });
  }
  a.set(end - 3, end + 3, { lean: -0.2, h: a.build.hip * 0.78 }, 'out');
  guard(a, end + 3, end + 13);
  plant(a, end + 2, 10, { at: to, yaw });
  return end + 10;
}
defineAct('dashes', { enters: true, words: ['dash', 'zooms in', 'rushes in'], styles: ['hero'], perform: (f, o, t, n) => { const d = dirTo(f, o, t); const p = f.rootAt(t); const D = n ?? Math.max(0.3, Math.hypot(o.rootAt(t)[0] - p[0], o.rootAt(t)[2] - p[2]) - 1.2); return dash(f, t, ahead(p, d, D)); } });

// ---------------------------------------------------------------- blows
defineAnswer('fly far', { down: true, words: ['is sent flying', 'flies far', 'flies away'], perform: (b, a, hit) => {
  const t = hit.frame;
  b.cut(t);
  b.face(OUCH, t, 2.2);
  const r = launch(b, t, drift(b, a, hit), { dist: 3.4, air: 27, turns: 1, power: 1, by: hit.by, shape: 'arch', slide: 0.9, bounce: 0.8 });
  b.face('dizzy', r.land + 6, 0);
  return { free: r.still, hits: r.hits };
} });
defineMove('mega punch', {
  needs: 0.3,
  styles: ['hero', 'mass'], words: ['super punch', 'one punch', 'power punch', 'hero punch'], distance: 0.9, frames: { wind: 26, recover: 22 }, zone: 'head', direction: [0, 0.18, 1], power: 1, kind: 'punch', part: 'end', often: 0.7,
  answers: { hit: ['fly far'], avoid: ['roll', 'sidestep', 'back'] },
  contact: (a, b, h) => headSpot(b, h, dirTo(a, b, h), 0, 0.3),
  perform: (a, b, t, c) => {
    const go = c.hit - 3;
    const undo = a.mark();
    let gap = c.gap;
    for (let i = 0; i < 8; i++) {
      undo();
      lunge(a, b, t, { ...c, gap }, { from: go - 2, wide: 1.4 });
      a.key('alive', t, t + 3, 0);
      // A long gathering: the whole body turns away and sinks, and nothing moves for a moment.
      a.set(t, t + 14, { hip: -1.15, twist: -0.85, lean: -0.16, sway: 0.14, h: a.build.hip * 0.74, shiftF: -0.14 }, 'inOut');
      a.hand('back', t, t + 13, { right: 0.36, up: 0.36, forward: -0.36 }, { elbow: [1, 0.1, -0.8] }).hand('front', t, t + 12, { right: -0.16, up: 0.5, forward: 0.46 });
      a.set(go - 2, c.hit - 0.6, { hip: 0.35, h: a.build.hip * 0.8, shiftF: 0.16 }, 'in').set(go - 0.5, c.hit, { twist: 0.7, lean: 0.34, sway: 0 }, 'in');
      a.hand('front', go - 1, c.hit, { right: -0.3, up: 0.2, forward: -0.2 });
      const v = sub(c.at, a.shoulder(c.hit, 'back'));
      const miss = Math.hypot(...v) - a.build.arm * 2.06;
      if (Math.abs(miss) < 0.02) break;
      gap = clamp(gap - miss, 0.45, 1.4);
    }
    for (let i = 0; i < 5; i++) a.pulse('sway', t + 13 + i * 2, i % 2 ? 0.02 : -0.02, 1, 0, 1);
    a.hand('back', go, c.hit, c.at, { ease: 'in', elbow: [0.5, -0.3, -0.6] }).hand('back', c.hit, c.hit + 4, add(c.at, mul(c.dir, c.missed ? 0.16 : 0.08)), { ease: 'out', elbow: [0.5, -0.3, -0.6] });
    a.pivot('back', go - 1, c.hit, yawOf(c.dir) - 0.1 * a.m, 0.95);
    // He stays in the blow and looks after him.
    guard(a, c.hit + 16, c.hit + 30);
    plant(a, c.hit + 17, 12, { yaw: yawOf(c.dir) });
    return { at: c.at, end: c.hit + 26 };
  },
});

/** A fist into the ground. Whoever stands within `radius` is thrown off their feet. */
export function groundPunch(a: Fighter, t: number, all: Fighter[], o: { radius?: number; power?: number } = {}): { hit: number; end: number; hits: Hit[]; free: Map<Fighter, number> } {
  const yaw = a.value('yaw', t);
  const p = a.rootAt(t);
  const at: [number, number] = [p[0], p[2]];
  const up = t + 10;
  const T = 15;
  const hit = up + T;
  a.cut(t);
  a.key('alive', t, t + 3, 0);
  a.set(t, up - 1, { h: a.build.hip * 0.55, lean: 0.5, hip: 0, twist: 0, look: 0.3 }, 'out');
  plant(a, t, 7, { at, yaw });
  a.hand('back', t, up, { right: 0.3, up: 0.1, forward: -0.3 }).hand('front', t, up, { right: -0.3, up: 0.2, forward: 0.3 });
  arc(a, up, T, a.build.leg * 1.08, G * 1.6);
  a.set(up, up + 6, { lean: -0.3, twist: -0.4 }, 'out');
  a.hand('back', up, up + 7, { right: 0.24, up: 0.92, forward: -0.2 }, { ease: 'out', elbow: [1, 0.4, -0.4] }).hand('front', up, up + 7, { right: -0.3, up: 0.5, forward: 0.34 }, { ease: 'out' });
  for (const h of HALVES) a.foot(h, up, up + 6, a.legAt(h, 0.09, -0.34, h === 'front' ? 0.14 : -0.24, [0, -0.7, h === 'front' ? 0.7 : -0.7]), { ease: 'out' });
  kneelDown(a, hit - 4, hit, at, yaw);
  a.pulse('h', hit, -0.06, 2, 2, 8);
  a.face('angry', t, 1);
  const fist = a.handAt(hit, 'back');
  const hits: Hit[] = [{ frame: hit, at: fist, dir: [0, -1, 0], power: 1, kind: 'blast', by: a.name }];
  const free = new Map<Fighter, number>();
  for (const b of all) {
    if (b === a || b.down) continue;
    const q = b.rootAt(hit);
    const D = Math.hypot(q[0] - fist[0], q[2] - fist[2]);
    if (D > (o.radius ?? 3)) continue;
    // The wave runs over the ground: nearer ones first, and further.
    const f = Math.round(hit + 1 + D * 1.5);
    const d = dirTo(a, b, hit);
    b.cut(f);
    b.face('shock', hit, 1).face(OUCH, f + 4, 1);
    const k = 1 - D / ((o.radius ?? 3) * 1.6);
    const r = launch(b, f, d, { dist: 0.9 + 1.5 * k, air: Math.round(17 + 9 * k), power: 0.7 + 0.3 * k, by: a.name, shape: 'arch', turns: k > 0.62 ? 1 : 0 });
    b.face('dizzy', r.land + 6, 0);
    b.free = r.still;
    free.set(b, r.still);
    hits.push({ frame: f, at: [q[0], q[1] + 0.1, q[2]], dir: norm(add(d, [0, 0.8, 0])), power: 0.6 + 0.4 * k, kind: 'blast', by: a.name, on: b.name }, ...r.hits);
  }
  const end = riseUp(a, hit + 22, at, yaw);
  a.free = end;
  return { hit, end, hits, free };
}
defineAct('ground punch', { words: ['punches the ground', 'hits the ground', 'shockwave'], styles: ['hero'], perform: (f, o, t) => { const all = [o, ...f.others.filter((q) => q !== o)]; const r = groundPunch(f, t, all); return { end: Math.max(r.end, 0), hits: r.hits }; } });

// ---------------------------------------------------------------- energy and fire
function shoot(kind: 'energy' | 'fire') {
  return (a: Fighter, b: Fighter, t: number, c: MoveCall): Performed => {
    const D = c.gap;
    const beam = kind === 'fire';
    const fly = Math.max(3, Math.round(D * (beam ? 1.6 : 2)));
    const release = c.hit - fly;
    const yaw = near(a.value('yaw', t), yawOf(c.dir));
    const p = a.rootAt(t);
    a.key('alive', t, t + 3, 0).key('yaw', t, t + 6, yaw);
    plant(a, t, 9, { at: [p[0], p[2]], yaw, wide: 1.4 });
    // Gathered at the hip between both palms, then thrown out with the whole body.
    a.set(t, t + 8, { h: a.build.hip * 0.8, hip: -0.8, twist: -0.6, lean: 0.12, sway: 0.08 });
    const ball = (f: number): Vec3 => { const q = a.bones(f); return add(add(q.hips, mul(q.trunk.u, 0.16)), add(mul(q.trunk.r, 0.3 * a.mAt(f)), mul(q.trunk.f, 0.02))); };
    a.hand('front', t, t + 9, (f) => add(ball(f), [0, 0.1, 0]), { elbow: [0.8, 0, 0.6] }).hand('back', t, t + 8, (f) => add(ball(f), [0, -0.1, 0]), { elbow: [0.6, -0.4, -1] });
    for (let i = t + 12; i < release - 3; i += 2) a.pulse('sway', i, i % 4 < 2 ? 0.018 : -0.018, 1, 0, 1);
    a.set(release - 3, release, { hip: 0, twist: 0, lean: 0.3, h: a.build.hip * 0.82, shiftF: 0.08 }, 'in');
    const out = (f: number): Vec3 => { const s = mul(add(a.shoulder(f, 'front'), a.shoulder(f, 'back')), 0.5); return add(s, mul(norm(sub(c.at, s)), a.build.arm * 1.9)); };
    for (const h of HALVES) { const s = a.side(h) === 'R' ? 1 : -1; a.hand(h, release - 3, release, (f) => add(out(f), add(mul(a.bones(f).body.r, 0.05 * s), [0, 0.03 * side(h), 0])), { ease: 'in', elbow: [0.8, -0.5, 0] }); }
    const stay = beam ? 18 : 8;
    a.pulse('lean', release, -0.22, 3, 1, 9).pulse('shiftF', release, -0.06, 3, 1, 9);
    guard(a, release + stay, release + stay + 13);
    plant(a, release + stay + 2, 10);
    const from = out(release);
    const to = c.missed ? add(c.at, mul(c.dir, 2.5)) : c.at;
    const last = c.missed ? c.hit + Math.round(fly * (2.5 / Math.max(0.5, D))) : c.hit;
    const bolt: Bolt = { kind, by: a.name, charge: [t + 6, release], release, arrive: last, dir: c.dir, power: c.power, beam, size: (f) => clamp((f - t - 6) / Math.max(1, release - t - 9), 0, 1), at: (f) => { if (f <= release) return mul(add(a.handAt(f, 'front'), a.handAt(f, 'back')), 0.5); const w = clamp((f - release) / (last - release), 0, 1); return add(mul(from, 1 - w), mul(to, w)); } };
    // An interrupted or rewritten plan may not leave two of them.
    a.gear.bolts = [...boltsOf(a).filter((q) => q.release !== release), bolt];
    a.face('effort', t + 4, 0.4).face('angry', release, 1);
    return { at: c.at, end: release + stay + 10 };
  };
}
const FAR = { hit: ['stagger', 'fly', 'fly', 'fly far'], avoid: ['roll', 'sidestep', 'hop'] };
defineMove('energy blast', { styles: ['hero'], words: ['energy', 'blasts', 'shoots energy', 'power blast', 'energy ball'], distance: 2.6, start: 2.6, frames: { wind: 34, recover: 20 }, zone: 'body', direction: [0, 0.12, 1], power: 0.9, kind: 'blast', part: 'end', often: 0.8, answers: FAR, contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.6, 0.03), perform: shoot('energy') });
defineMove('fire', { styles: ['hero'], words: ['fire blast', 'throws fire', 'shoots fire', 'breathes fire', 'fireball'], distance: 2.3, start: 2.3, frames: { wind: 32, recover: 26 }, zone: 'body', direction: [0, 0.1, 1], power: 0.8, kind: 'burn', often: 0.6, answers: FAR, contact: (a, b, h) => bodySpot(b, h, dirTo(a, b, h), 0.6, 0.03), perform: shoot('fire') });

/**
 * Stops something heavy that comes along `dir`, a car for example, with one hand. `front(f)` is where its front is on every
 * frame: draw it there. He is pushed back a little, and his feet plough the ground.
 */
export function stopHeavy(a: Fighter, t: number, o: { dir: Vec3; speed?: number; height?: number; slide?: number; hold?: number }): { hit: number; end: number; hits: Hit[]; front: (f: number) => Vec3 } {
  const d = norm([o.dir[0], 0, o.dir[2]]);
  const speed = o.speed ?? 0.28;
  const slide = o.slide ?? 0.55;
  const hit = t + 16;
  const T = Math.max(6, Math.round((slide * 2.6) / speed));
  const stop = hit + T;
  const p = a.rootAt(t);
  const yaw = near(a.value('yaw', t), yawOf(mul(d, -1)));
  const w = (f: number) => { const u = clamp((f - hit) / T, 0, 1); return slide * (1 - (1 - u) ** 2.6); };
  a.key('alive', t, t + 3, 0).key('yaw', t, t + 8, yaw).set(t, hit - 3, { hip: -0.7, twist: -0.1, lean: 0.1, h: a.build.hip * 0.82, look: 0 });
  plant(a, t, 11, { at: [p[0], p[2]], yaw, wide: 1.6 });
  a.hand('front', t + 4, hit - 2, { right: -0.06, up: o.height ?? 0.34, forward: 0.52 }, { ease: 'inOut' }).hand('back', t + 2, hit - 4, { right: 0.24, up: 0.08, forward: -0.06 });
  // Shoulder, hip and back leg stand in one line against it.
  a.set(hit, hit + 3, { lean: 0.42, h: a.build.hip * 0.7 }, 'out');
  a.go(hit, hit + 0.01, (f) => ahead(p, d, w(f)), 'linear');
  const feet = HALVES.map((h) => a.footAt(h, hit));
  HALVES.forEach((h, i) => a.foot(h, hit, hit + 0.01, (f) => ({ ...feet[i], p: add(feet[i].p, mul(d, w(f))), g: 0.999 }), { ease: 'linear' }));
  const palm = a.handAt(hit, 'front');
  const front = (f: number): Vec3 => (f < hit ? add(palm, mul(d, (f - hit) * speed)) : add(palm, mul(d, w(f))));
  a.hand('front', hit, hit + 0.01, front, { ease: 'linear', elbow: [0.4, -0.6, 0] });
  a.face('angry', t, 1).face('effort', hit, 0.6).face('smug', stop + 8, 0.4);
  const e = stop + (o.hold ?? 22);
  const at = ahead(p, d, slide);
  a.hand('front', stop, stop + 1, front(stop));
  HALVES.forEach((h, i) => a.foot(h, stop, stop + 0.01, { ...feet[i], p: add(feet[i].p, mul(d, slide)), g: 1 }, { ease: 'linear' }));
  a.go(stop, stop + 0.01, at, 'linear');
  guard(a, e, e + 14);
  plant(a, e + 2, 12, { at, yaw });
  a.free = e + 14;
  return { hit, end: e + 14, front, hits: [{ frame: hit, at: palm, dir: d, power: 1, kind: 'crash', by: a.name, on: a.name }] };
}

// ---------------------------------------------------------------- in the air
/** Rises and stays in the air until `down`: one knee a little up, toes hanging, arms a little open. */
export function hover(a: Fighter, t: number, o: { high?: number; until: number; arms?: 'open' | 'fists' | 'crossed' }): number {
  const high = o.high ?? 0.8;
  const h0 = a.build.hip;
  a.key('alive', t, t + 3, 0).set(t, t + 5, { h: h0 * 0.8, lean: 0.2, hip: 0, twist: 0 }, 'out');
  const up = t + 6;
  const wave = (f: number) => 0.045 * Math.sin((f - up) * 0.1);
  a.key('h', up, up + 18, (f) => h0 + high + wave(f)).set(up, up + 10, { lean: -0.06, look: 0.8 });
  a.foot('front', up, up + 12, a.legAt('front', 0.05, -0.5, 0.16, [0, -1, 0.35]), { ease: 'out' }).foot('back', up, up + 14, a.legAt('back', 0.05, -0.66, -0.06, [0, -1, 0.12]), { ease: 'out' });
  for (const h of HALVES) {
    if (o.arms === 'crossed') a.hand(h, up, up + 14, { right: side(h) * -0.12, up: 0.32 + (h === 'front' ? 0.03 : 0), forward: 0.24 }, { elbow: [1, -0.3, 0.2] });
    else a.hand(h, up, up + 14, (f) => { const c = a.bones(f); const s = a.side(h, f) === 'R' ? 1 : -1; return add(add(c.hips, mul(c.trunk.u, (o.arms === 'fists' ? 0.1 : 0.16) + 0.02 * Math.sin(f * 0.1 + s))), add(mul(c.trunk.r, (o.arms === 'fists' ? 0.23 : 0.4) * s), mul(c.trunk.f, 0.06))); }, { elbow: [0.6, -0.3, -0.8] });
  }
  const down = Math.max(o.until, up + 20);
  const p = a.rootAt(down);
  const yaw = a.value('yaw', down);
  a.key('h', down, down + 16, h0 * 0.72, 'inOut');
  HALVES.forEach((h, i) => { const s = spot(a, h, [p[0], p[2]], yaw); a.foot(h, down + 6 + i * 2, down + 16 + i, a.stand(s.at[0], s.at[1], s.yaw), { ease: 'inOut' }); });
  guard(a, down + 17, down + 27);
  a.free = down + 26;
  return down + 26;
}
/** Flies to a place, one fist ahead, the body flat in the air. It begins and ends standing. */
export function flyTo(a: Fighter, t: number, to: [number, number], o: { high?: number; frames?: number } = {}): number {
  const high = o.high ?? 1.4;
  const p = a.rootAt(t);
  const D = Math.hypot(to[0] - p[0], to[1] - p[2]);
  const d: Vec3 = [(to[0] - p[0]) / D, 0, (to[1] - p[2]) / D];
  const yaw = near(a.value('yaw', t), yawOf(d));
  const up = t + 9;
  const F = o.frames ?? Math.round(26 + D * 3.5);
  const end = up + F;
  a.key('alive', t, t + 3, 0).key('yaw', t, t + 7, yaw).set(t, up - 1, { h: a.build.hip * 0.55, lean: 0.5, hip: 0, twist: 0 }, 'out');
  plant(a, t, 7, { at: [p[0], p[2]], yaw });
  a.go(up - 1, end, to, 'inOut').key('h', up - 1, up + F * 0.45, a.build.hip + high, 'out').key('h', up + F * 0.55, end, a.build.hip * 0.66, 'inOut');
  a.set(up, up + F * 0.35, { flip: 1.25, lean: -0.08, look: 0.3, neckF: -0.55 }, 'inOut').set(end - F * 0.35, end - 1, { flip: 0, lean: 0.3, neckF: 0 }, 'inOut').key('look', end - 8, end, 1);
  a.hand('back', t, up - 1, { right: 0.26, up: 0.1, forward: -0.2 }).hand('back', up - 1, up + 7, { right: 0.08, up: 0.98, forward: 0.14 }, { ease: 'out' }).hand('front', t, up + 6, { right: -0.2, up: 0.06, forward: 0.0 }, { elbow: [0.6, 0, -1] });
  a.foot('front', up - 1, up + 8, a.legAt('front', 0.05, -0.56, 0.14, [0, -1, -0.1]), { ease: 'out' }).foot('back', up - 1, up + 9, a.legAt('back', 0.05, -0.68, -0.02, [0, -1, -0.15]), { ease: 'out' });
  for (const h of HALVES) a.hand(h, end - 10, end, { right: side(h) * 0.36, up: 0.4, forward: 0.16 });
  landOn(a, end, to, yaw, { from: end - 10, low: 0.62 });
  guard(a, end + 5, end + 15);
  a.free = plant(a, end + 6, 9, { at: to, yaw }) + 1;
  return a.free;
}
defineAct('hovers', { words: ['rises into the air', 'floats'], styles: ['hero'], perform: (f, _o, t, n) => hover(f, t, { until: t + Math.round((n ?? 2) * 30) }) });
defineAct('flies over', { enters: true, words: ['flies to', 'flies across'], styles: ['hero'], perform: (f, o, t, n) => { const d = dirTo(f, o, t); const p = f.rootAt(t); const q = o.rootAt(t); const D = n ?? Math.hypot(q[0] - p[0], q[2] - p[2]) + 1.2; return flyTo(f, t, ahead(p, d, D)); } });
/** How fast the chest moves, metres per frame: for a cape, hair or loose cloth that has to follow. */
export const motionOf = (a: Fighter, f: number): Vec3 => mul(sub(a.bones(f + 1).top, a.bones(f - 1).top), 0.5);
export type { Fighter };
