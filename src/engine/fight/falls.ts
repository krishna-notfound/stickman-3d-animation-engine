/** What a blow does to a body: flying, landing, lying, kneeling, and getting up again. */
import { add, clamp, dot, len, lerp, mul, norm, sub, type Vec3 } from '../math.ts';
import type { Hit } from './moves.ts';
import type { FootAt, Half } from './rig.ts';
import { toward, type Fighter } from './rig.ts';
import { flat, inFrame, yawOf } from './space.ts';
import { guard, stanceOf } from './stances.ts';
import { facing, plant, travel } from './steps.ts';

/** Gravity in metres per frame squared: a little lighter than real, so that a flight can be read. */
export const G = (9.8 / 900) * 0.85;
const HALVES: Half[] = ['front', 'back'];
const near = (now: number, goal: number) => now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
export const lies = (b: Fighter) => b.build.depth * (b.build.waist / 0.165) * 1.12 - 0.005;
const spotOf = (p: Vec3): [number, number] => [p[0], p[2]];
export const ahead = (p: Vec3, d: Vec3, k: number): [number, number] => [p[0] + d[0] * k, p[2] + d[2] * k];

/** Arms and legs hang behind the movement, like cloth. `legs` and `arms` say how far they spread. */
export function limp(b: Fighter, t0: number, t1: number, o: { arms?: number; legs?: number; ease?: 'out' | 'inOut' } = {}): void {
  const spread = o.arms ?? 0.6;
  const way = (f: number): Vec3 => { const v = sub(b.bones(f).hips, b.bones(f - 2).hips); const l = len(v); return l < 0.004 ? [0, 0, 0] : mul(v, -Math.min(1, l / 0.09) / l); };
  for (const h of HALVES) {
    const k = b.side(h) === 'R' ? 1 : -1;
    b.hand(h, t0, t1, (f) => { const c = b.bones(f); const d = norm(add(mul(way(f), 1), add(mul(c.chest.r, k * spread), mul(c.trunk.u, 0.25 + 0.12 * k * b.mAt(f))))); return add(b.shoulder(f, h), mul(d, b.build.arm * 1.78)); }, { ease: o.ease ?? 'out', elbow: [0.5, -0.2, -0.8] });
    b.foot(h, t0, t1, (f): FootAt => { const c = b.bones(f); const d = norm(add(mul(way(f), 0.75), add(mul(c.body.r, k * 0.16 * (o.legs ?? 1)), mul(c.body.u, h === 'front' ? -0.75 : -1)))); const p = add(c.hips, mul(d, b.build.leg * (h === 'front' ? 1.62 : 1.85))); return { p, d: norm(add(d, mul(c.body.f, 0.5))), g: 0 }; }, { ease: o.ease ?? 'out', knee: [0.25, 0.2, 1] });
  }
}
/** Flat on the ground from `t0` to `t1`, on the back or on the front. */
export function lieFlat(b: Fighter, t0: number, t1: number, back: boolean): void {
  HALVES.forEach((h, i) => {
    b.hand(h, t0 + i, t1 + i * 2, { right: h === 'front' ? -0.4 : 0.36, up: h === 'front' ? 0.56 : 0.3, forward: back ? -0.09 : 0.09 }, { ease: 'in', elbow: [0.4, -0.2, back ? -1 : 0.6] });
    b.foot(h, t0 + i * 2, t1 + i * 2, back ? b.legAt(h, h === 'front' ? 0.17 : 0.1, h === 'front' ? -0.6 : -0.68, 0.02, [0.5, -0.3, 1]) : b.legAt(h, 0.12, -0.66, 0.03, [0.35, -1, 0.35]), { ease: 'in', knee: back ? [0.5, 0, 1] : [0.6, 0, -0.2] });
  });
}
const fall = (b: Fighter, frame: number, dir: Vec3, power: number, by?: string): Hit => ({ frame, at: [b.rootAt(frame)[0], b.rootAt(frame)[1] + 0.02, b.rootAt(frame)[2]], dir: norm(add(dir, [0, -1, 0])), power, kind: 'fall', by, on: b.name });

export interface FlyOptions {
  dist: number; air?: number;
  /** Whole extra turns in the air, and how high they land (a table, for example). */
  turns?: number; onto?: number;
  /** Folded round the blow, as after one in the belly, or arched. */
  shape?: 'fold' | 'arch';
  slide?: number; bounce?: number; power?: number; by?: string;
  /** Turn round their own length on the way. */
  twist?: number;
}
/** Thrown through the air from wherever they are, landing on the back (or the front, when hit from behind). */
export function launch(b: Fighter, t: number, dir: Vec3, o: FlyOptions): { land: number; still: number; hits: Hit[] } {
  const d = flat(dir);
  const c = b.bones(t);
  const P = c.root;
  const air = Math.round(o.air ?? 12 + o.dist * 4);
  const land = t + air;
  const power = o.power ?? 0.7;
  const front = dot(d, c.body.f) <= 0.15;
  const y0 = c.hips[1] - P[1];
  const hip = o.onto ?? 0;
  const y1 = lies(b) + hip;
  b.go(t, land, ahead(P, d, o.dist), 'linear');
  // Whatever was turning them has let go.
  const yaw0 = b.value('yaw', t);
  b.key('yaw', t, t + 0.01, yaw0, 'linear');
  b.key('h', t, t + 0.01, (f) => { const u = clamp(f - t, 0, air); return lerp(y0, y1, u / air) + (G / 2) * u * (air - u); }, 'linear');
  b.key('yaw', t + 0.01, t + air * 0.6, near(yaw0, front ? yawOf(mul(d, -1)) : yawOf(d)));
  const flat90 = (front ? -1 : 1) * (Math.PI / 2);
  const now = b.value('flip', t);
  const goal = flat90 + (front ? -1 : 1) * Math.PI * 2 * (o.turns ?? 0);
  b.key('flip', t, t + 0.01, (f) => { const u = clamp((f - t) / air, 0, 1); return lerp(now, goal, o.turns ? u : 0.35 * u + 0.65 * u * (2 - u)); }, 'linear').key('flip', land, land + 0.01, flat90, 'linear');
  if (o.twist) b.key('spin', t, land, o.twist, 'linear').key('spin', land, land + 0.01, 0, 'linear');
  else b.key('spin', t, t + 4, 0);
  const bend = o.shape === 'fold' ? 0.75 : -0.28;
  b.set(t, t + 4, { lean: front ? bend : -bend * 0.5, sway: 0, twist: 0, hip: 0, shiftF: 0, shiftR: 0, tilt: 0, alive: 0, look: 0 }, 'out');
  b.set(t, t + 3, { neckF: front ? 0.3 : -0.2, headPitch: 0, headYaw: 0, headRoll: 0 }, 'out');
  limp(b, t, t + 4, { arms: o.turns ? 0.9 : 0.55 });
  b.set(land - 4, land, { lean: 0, neckF: 0 }, 'in');
  const still = settleDown(b, land, d, { bounce: o.bounce ?? 0.35 + power * 0.4, slide: o.slide ?? o.dist * 0.22, high: hip, back: front });
  b.down = true;
  const hits = [fall(b, land, d, power * 0.8, o.by)];
  if (still.second) hits.push(fall(b, still.second, d, power * 0.3, o.by));
  return { land, still: still.end, hits };
}
/** The moment of landing: squashed, up again once, limbs flopping late, then a slide that dies away. */
function settleDown(b: Fighter, land: number, d: Vec3, o: { bounce: number; slide: number; high: number; back: boolean }): { end: number; second?: number } {
  const y = lies(b) + o.high;
  const hop = o.bounce > 0.2 ? Math.round(5 + 6 * o.bounce) : 0;
  b.pulse('squash', land - 0.5, -0.14, 1.5, 1, 6);
  if (hop) b.key('h', land, land + 0.01, (f) => { const u = clamp(f - land, 0, hop); return y + (G / 2) * u * (hop - u) * 1.5; }, 'linear');
  else b.key('h', land, land + 1, y);
  const P = b.rootAt(land);
  const n = hop + 8 + o.slide * 10;
  if (o.slide > 0.02) b.go(land, land + n, ahead(P, d, o.slide), 'out');
  const up = o.back ? 1 : -1;
  if (hop) {
    b.pulse('lean', land, 0.32 * up, hop * 0.5, 0, hop * 0.6);
    for (const [i, h] of HALVES.entries()) {
      b.foot(h, land - 1, land + hop * 0.6 + i, b.legAt(h, 0.14, -0.55, 0.3 * up, [0.2, 0.2, 1]), { ease: 'out', knee: [0.4, 0, up] });
      b.hand(h, land - 1, land + hop * 0.6 + i, { right: h === 'front' ? -0.42 : 0.42, up: 0.6, forward: 0.25 * up }, { ease: 'out' });
    }
    lieFlat(b, land + hop * 0.6 + 1, land + hop + 3, o.back);
  } else lieFlat(b, land - 2, land + 3, o.back);
  return { end: land + n, second: hop ? land + hop : undefined };
}
/** Falls like a tree, stiff over the heels, or sits down hard and tips back (`soft`). */
export function topple(b: Fighter, t: number, dir: Vec3, o: { frames?: number; soft?: boolean; /** Knocked over: it begins fast. */ driven?: boolean; power?: number; by?: string; bounce?: number; slide?: number } = {}): { land: number; still: number; hits: Hit[] } {
  const F = o.frames ?? 15;
  const land = t + F;
  const c = b.bones(t);
  const d = flat(dir);
  const front = dot(d, c.body.f) <= 0.15;
  const y0 = c.hips[1] - c.root[1];
  const y1 = lies(b);
  const s = front ? -1 : 1;
  // Hips go round the feet on a quarter circle: slowly at first, then with all the weight.
  const turn = (f: number) => { const u = clamp((f - t) / F, 0, 1); return o.driven ? 0.4 * u + 0.6 * u ** 2.4 : u ** 2.1; };
  const reach = b.build.leg * 1.75;
  const P = c.root;
  b.key('yaw', t, t + F * 0.7, near(b.value('yaw', t), front ? yawOf(mul(d, -1)) : yawOf(d)));
  b.go(t, t + 0.01, (f) => ahead(P, d, reach * Math.sin((turn(f) * Math.PI) / 2)), 'linear');
  b.key('h', t, t + 0.01, (f) => { const w = turn(f); return o.soft ? lerp(y0, y1, Math.min(1, w * 1.25)) : y1 + (y0 - y1) * Math.cos((w * Math.PI) / 2); }, 'linear');
  const f0 = b.value('flip', t);
  b.key('flip', t, t + 0.01, (f) => { const u = clamp((f - t) / F, 0, 1); return lerp(f0, (s * Math.PI) / 2, o.soft ? u ** 3 : turn(f)); }, 'linear');
  b.set(t, t + F * 0.5, { lean: o.soft ? 0.35 : 0, sway: 0, twist: 0, hip: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, alive: 0, look: 0, neckF: front ? 0.2 : 0, neckR: 0, headPitch: 0, headYaw: 0, headRoll: 0 });
  b.set(land - 3, land, { lean: 0, neckF: 0 });
  HALVES.forEach((h, i) => {
    // Hands fly up, looking for something to hold. Heels stay until the legs are pulled out straight.
    b.hand(h, t, t + F * 0.55, { right: h === 'front' ? -0.36 : 0.36, up: 0.74, forward: 0.22 }, { ease: 'out' });
    const p = b.footAt(h, t);
    const heel = sub(p.p, mul(p.d, b.build.foot));
    b.foot(h, t, t + F * 0.6 + i, front ? { p: add(heel, [0, b.build.foot * 0.95, 0]), d: norm(add([0, 1, 0], mul(d, -0.25))), g: 0 } : { p: p.p, d: [0, -1, 0], g: 0 }, { knee: [0.3, 0.2, 1] });
  });
  const still = settleDown(b, land, d, { bounce: o.bounce ?? 0.3, slide: o.slide ?? 0.08, high: 0, back: front });
  b.down = true;
  const hits = [fall(b, land, d, o.power ?? 0.55, o.by)];
  return { land, still: still.end, hits };
}
/** Both feet are swept away: the body hangs flat in the air for a moment, and drops. */
export function tripped(b: Fighter, t: number, dir: Vec3, o: { by?: string; power?: number } = {}): { land: number; still: number; hits: Hit[] } {
  const d = flat(dir);
  const c = b.bones(t);
  const F = 15;
  const land = t + F;
  const P = c.root;
  const y0 = c.hips[1] - P[1];
  const y1 = lies(b);
  // Feet go with the leg that took them, the head goes the other way: across the view, wherever they looked.
  const away = mul(d, -1);
  b.key('yaw', t, t + 7, near(b.value('yaw', t), yawOf(d)), 'out');
  b.key('flip', t, land - 3, -Math.PI / 2, 'out');
  b.key('h', t, t + 0.01, (f) => { const u = clamp(f - t, 0, F); return lerp(y0, y1, (u / F) ** 1.5) + G * 0.62 * u * (F - u); }, 'linear');
  b.go(t, land, ahead(P, away, 0.12), 'linear');
  b.set(t, t + 4, { lean: 0.3, sway: 0, twist: 0, hip: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, alive: 0, look: 0, neckF: 0.15, neckR: 0, headPitch: 0, headYaw: 0, headRoll: 0 }, 'out').set(land - 3, land, { lean: 0, neckF: 0 });
  HALVES.forEach((h, i) => {
    b.foot(h, t + i, t + 4 + i, b.legAt(h, 0.12, -0.5, 0.42 - i * 0.12, [0.2, 0.3, 1]), { ease: 'out', knee: [0.3, 0, 1] });
    b.hand(h, t, t + 6, { right: h === 'front' ? -0.44 : 0.44, up: 0.62, forward: 0.2 }, { ease: 'out' });
  });
  const still = settleDown(b, land, away, { bounce: 0.35, slide: 0.05, high: 0, back: true });
  b.down = true;
  return { land, still: still.end, hits: [fall(b, land, away, o.power ?? 0.5, o.by)] };
}
/** Down on both knees. Returns the frame when kneeling. */
export function kneel(b: Fighter, t: number, F = 12): number {
  const c = b.bones(t);
  const f = c.body.f;
  const [fx, fz] = [Math.sin(b.value('yaw', t)), Math.cos(b.value('yaw', t))];
  void f;
  const at = b.rootAt(t);
  b.set(t, t + F, { h: b.build.leg * 1.04, hip: 0, twist: 0, shiftF: 0, shiftR: 0, tilt: 0, spin: 0, alive: 0 }, 'in');
  b.go(t, t + F, ahead(at, [fx, 0, fz], 0.05));
  HALVES.forEach((h, i) => {
    const k = b.side(h) === 'R' ? 1 : -1;
    const q = ahead(at, [fx, 0, fz], 0.05 - b.build.leg * 0.92 - b.build.foot);
    const p: Vec3 = [q[0] - Math.cos(b.value('yaw', t)) * k * 0.1, b.actor.groundAt(q[0], q[1]) + 0.022, q[1] + Math.sin(b.value('yaw', t)) * k * 0.1];
    b.foot(h, t + i * 2, t + F + i, { p, d: norm([-fx, -0.12, -fz]), g: 0 }, { ease: 'inOut', knee: [0.15, -0.35, 1] });
  });
  b.pulse('h', t + F, -0.03, 2, 0, 5);
  return t + F + 1;
}
/** Up from wherever they lie or kneel, back into the guard. `how`: a slow and painful one, a normal one, or a leap from the back. */
export function getUp(b: Fighter, t: number, how: 'slow' | 'normal' | 'quick' | 'kip' = 'normal', o: { guard?: boolean } = {}): number {
  const flip = b.value('flip', t);
  const kneels = Math.abs(flip) < 0.5;
  const back = flip < 0;
  const D = { slow: 58, normal: 34, quick: 24, kip: 22 }[how] * (kneels ? 0.6 : 1);
  const s = stanceOf(b.stance);
  const yaw = b.value('yaw', t);
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const P = b.rootAt(t);
  const side = (h: Half) => (h === 'front' ? -1 : 1);
  b.down = false;
  const footSpot = (h: Half, k: number, wide = 0.1) => { const q = ahead(P, f, k); const w = (b.side(h) === 'R' ? 1 : -1) * wide; return [q[0] - Math.cos(yaw) * w, q[1] + Math.sin(yaw) * w] as [number, number]; };
  if (how === 'kip' && back && !kneels) {
    // Knees to the chest, a whip of both legs, and the hips fly up over the feet.
    b.set(t, t + 8, { flip: flip - 0.75, lean: 0.5, h: 0.2 }, 'inOut');
    for (const h of HALVES) { b.foot(h, t, t + 8, b.legAt(h, 0.09, 0.05, 0.42, [0, 0.6, 0.6])); b.hand(h, t, t + 7, { right: side(h) * 0.2, up: 0.66, forward: -0.12 }, { elbow: [0.6, 0.8, 0.3] }); }
    const T = 11;
    const up = t + 9;
    b.set(up, up + 4, { lean: -0.45 }, 'out').key('flip', up, up + T, 0, 'out');
    b.key('h', up, up + 0.01, (q) => { const u = clamp(q - up, 0, T); return lerp(0.2, b.build.hip * 0.62, u / T) + G * 0.55 * u * (T - u); }, 'linear');
    b.go(up, up + T, ahead(P, f, 0.42));
    for (const h of HALVES) {
      b.foot(h, up, up + 5, b.legAt(h, 0.12, -0.62, 0.12, [0, -0.6, 0.6]), { ease: 'out' });
      const q = footSpot(h, 0.42 + (h === 'front' ? 0.14 : -0.12), 0.13);
      b.foot(h, up + 5, up + T, b.stand(q[0], q[1], yaw, 0), { ease: 'in' });
      b.hand(h, up, up + 7, { right: side(h) * 0.42, up: 0.5, forward: 0.2 }, { ease: 'out' });
    }
    b.set(up + T - 3, up + T + 1, { lean: 0.42 }).pulse('h', up + T, -0.08, 2, 1, 6);
    const e = up + T + 3;
    guard(b, e, e + 9);
    return plant(b, e + 1, 8, { at: ahead(P, f, 0.42), yaw: facing(b, e + 9) }) + 1;
  }
  let stand = P;
  if (!kneels && back) {
    // Sit up, feet flat, roll forward over them with a hand on the ground, and rise.
    const [A, B] = [t + D * 0.36, t + D * 0.64];
    b.set(t, A, { flip: -0.42, lean: 0.42, h: lies(b) + 0.01, neckF: 0.2 });
    b.key('look', t + D * 0.2, A, 0.7);
    b.step('back', t + D * 0.06, t + D * 0.24, footSpot('back', 0.3), yaw, { height: 0.06 }).step('front', t + D * 0.14, t + D * 0.34, footSpot('front', 0.36), yaw, { height: 0.08 });
    b.hand('back', t, A, { right: 0.3, up: 0.04, forward: -0.24 }, { elbow: [0.4, 0.3, -1] }).hand('front', t + D * 0.08, A, { right: -0.24, up: 0.16, forward: 0.26 });
    b.set(A, B, { flip: 0, lean: 0.85, h: b.build.hip * 0.5, neckF: 0 }, 'inOut').go(A - 1, B, ahead(P, f, 0.24));
    b.hand('back', A + 2, B, { right: 0.2, up: 0.02, forward: 0.38 }).hand('front', A + 2, B, (q) => { const l = b.bones(q); return add(l.hips, add(mul(l.body.f, 0.22), add(mul(l.body.r, side('front') * 0.1 * b.mAt(q)), [0, -0.02, 0]))); });
    stand = [...ahead(P, f, 0.3), 0] as unknown as Vec3;
    stand = [stand[0], 0, stand[1]];
    return rise(b, B, t + D, stand, s.lean, how, o);
  }
  if (!kneels) {
    // From the front: hands under the shoulders, push, one foot forward, rise and turn round.
    const [A, B] = [t + D * 0.36, t + D * 0.64];
    for (const h of HALVES) b.hand(h, t, t + D * 0.16, { right: side(h) * 0.2, up: 0.4, forward: 0.14 }, { elbow: [0.6, 0, -1] });
    const palms = HALVES.map((h) => { const c = b.bones(t); const p = inFrame(c.hips, c.trunk, side(h) * 0.2 * b.m, 0.42, 0); return [p[0], b.actor.groundAt(p[0], p[2]) + 0.036, p[2]] as Vec3; });
    HALVES.forEach((h, i) => b.hand(h, t + D * 0.16, t + D * 0.2, palms[i], { elbow: [0.6, 0.3, -1] }));
    b.set(t + D * 0.16, A, { flip: 1.05, lean: 0.1, h: 0.3 });
    b.step('back', t + D * 0.18, A, footSpot('back', -0.12), yaw, { heel: 0.9 }).step('front', A - 2, B - 1, footSpot('front', 0.22), yaw, { height: 0.08 });
    b.set(A, B, { flip: 0, lean: 0.9, h: b.build.hip * 0.58 }).go(A, B, ahead(P, f, 0.05)).key('look', A, B, 0.5);
    b.hand('back', A + 2, B, { right: 0.18, up: 0.06, forward: 0.3 }).hand('front', A + 2, B, { right: -0.12, up: 0.0, forward: 0.26 });
    return rise(b, B, t + D, [P[0] + f[0] * 0.05, 0, P[2] + f[2] * 0.05], s.lean, how, o);
  }
  b.step('front', t, t + D * 0.4, footSpot('front', 0.2), yaw, { height: 0.08 }).step('back', t + D * 0.3, t + D * 0.6, footSpot('back', -0.12), yaw, { heel: 0.7 });
  b.set(t, t + D * 0.4, { lean: 0.55, h: b.build.hip * 0.62 });
  return rise(b, t + D * 0.4, t + D, P, s.lean, how, o);
}
function rise(b: Fighter, t0: number, t1: number, at: Vec3, _lean: number, how: string, o: { guard?: boolean }): number {
  if (how === 'slow') {
    // Shakes the stars out of the head before the last part.
    for (let i = 0; i < 3; i++) b.pulse('headYaw', t0 + i * 6, i % 2 ? -0.5 : 0.5, 3, 0, 4, 'inOut');
    t0 += 8;
    t1 += 8;
  }
  b.go(t0, t1, [at[0], at[2]]);
  const yaw = facing(b, t1);
  b.key('yaw', t0, t1 - 1, yaw);
  if (o.guard !== false) guard(b, t0, t1);
  return Math.max(t1, plant(b, t1 - (t1 - t0) * 0.7, Math.max(9, (t1 - t0) * 0.7), { at: [at[0], at[2]], yaw })) + 1;
}
export { spotOf, travel, toward };
