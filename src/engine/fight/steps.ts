/** Footwork. The middle of the body travels, and every foot is planned to land under it and then stays. */
import { clamp, EASE, lerp, wrapPi, type EaseName, type Vec3 } from '../math.ts';
import type { Fighter, Half } from './rig.ts';
import { toward } from './rig.ts';
import { flatDist, yawOf } from './space.ts';
import { guard, standing, stanceOf } from './stances.ts';

type Spot = [number, number];
/** Where a foot of the stance stands, for a body at `at` that faces `yaw`. */
export function spot(a: Fighter, h: Half, at: Spot | Vec3, yaw: number, wide = 1): { at: Spot; yaw: number; heel: number } {
  const [r, f, turn, heel] = standing(a)[h];
  const k = (a.build.leg / 0.345) * wide;
  const [x, z] = [at[0], at.length === 3 ? at[2] : at[1]];
  return { at: [x + (-Math.cos(yaw) * r * a.m + Math.sin(yaw) * f) * k, z + (Math.sin(yaw) * r * a.m + Math.cos(yaw) * f) * k], yaw: yaw - turn * a.m, heel };
}
const near = (now: number, goal: number) => now + wrapPi(goal - now);
/** The direction in which `a` faces the other one at `t`, as the nearest turn from where it looks. */
export const facing = (a: Fighter, t: number): number => near(a.value('yaw', t), a.foe ? yawOf(toward(a, a.foe, t)) : a.value('yaw', t));

/** Both feet go to their places in the stance, where they are not there already. Returns when they stand. */
export function plant(a: Fighter, t: number, F = 10, o: { at?: Spot; yaw?: number; first?: Half; height?: number; wide?: number } = {}): number {
  const root = o.at ?? (() => { const r = a.rootAt(t + F); return [r[0], r[2]] as Spot; })();
  const yaw = o.yaw ?? a.value('yaw', t + F);
  const off = (h: Half) => { const s = spot(a, h, root, yaw, o.wide); const p = a.footAt(h, t).p; return Math.hypot(p[0] - s.at[0], p[2] - s.at[1]) + Math.abs(p[1] - 0.022 - a.actor.groundAt(p[0], p[2])); };
  const [f, b] = [off('front'), off('back')];
  const first: Half = o.first ?? (f >= b ? 'front' : 'back');
  const second: Half = first === 'front' ? 'back' : 'front';
  let end = t;
  [first, second].forEach((h, i) => {
    const s = spot(a, h, root, yaw, o.wide);
    const [t0, t1] = i ? [t + F * 0.48, t + F] : [t, t + F * 0.55];
    if ((h === 'front' ? f : b) < 0.02) { if (Math.abs(wrapPi(yawOf(a.footAt(h, t).d) - s.yaw)) > 0.15) a.pivot(h, t0, t1, s.yaw, s.heel); return; }
    a.step(h, t0, t1, s.at, s.yaw, { heel: s.heel, height: o.height ?? 0.045 });
    end = t1;
  });
  return end;
}
/** Glide in the guard: the foot on the side of the way goes first, the other one closes. For up to about 0.6 m. */
export function shuffle(a: Fighter, t: number, to: Spot, F = 9, o: { yaw?: number; ease?: EaseName; height?: number } = {}): number {
  const yaw = near(a.value('yaw', t), o.yaw ?? (a.foe ? Math.atan2(a.foe.rootAt(t + F)[0] - to[0], a.foe.rootAt(t + F)[2] - to[1]) : a.value('yaw', t)));
  const from = a.rootAt(t);
  const own = standing(a).goes;
  if (own && Math.hypot(to[0] - from[0], to[1] - from[2]) > 0.12) return own(a, t, to, F, { yaw, from: [from[0], from[2]] });
  const ahead = (to[0] - from[0]) * Math.sin(yaw) + (to[1] - from[2]) * Math.cos(yaw);
  a.go(t, t + F, to, o.ease ?? 'inOut');
  a.key('yaw', t, t + F, yaw);
  // Lower while moving, never bobbing up.
  const glide = stanceOf(a.stance).glide;
  a.pulse('h', t, -(glide?.dip ?? 0.02), F * 0.4, 0, F * 0.6, 'inOut');
  return plant(a, t, F, { at: to, yaw, first: ahead >= 0 ? 'front' : 'back', height: o.height ?? glide?.height ?? 0.04 });
}
/** Real steps for longer ways: a stalk, a run or a dash. Ends in the stance, facing the other one. */
export function travel(a: Fighter, t: number, to: Spot, o: { style?: 'stalk' | 'walk' | 'run' | 'dash'; frames?: number; yaw?: number; /** Turn the body into the way, for running past or away. */ turn?: boolean; settle?: boolean } = {}): number {
  const style = o.style ?? 'walk';
  const from = a.rootAt(t);
  const D = Math.hypot(to[0] - from[0], to[1] - from[2]);
  if (D < 0.03) return t;
  const own = standing(a).goes;
  if (own && !o.turn && (style === 'stalk' || style === 'walk')) {
    // His own way to go, at the usual speed.
    const F = o.frames ?? Math.max(12, Math.round(D * (style === 'stalk' ? 27 : 21)));
    const yaw = near(a.value('yaw', t), o.yaw ?? (a.foe ? Math.atan2(a.foe.rootAt(t + F)[0] - to[0], a.foe.rootAt(t + F)[2] - to[1]) : Math.atan2(to[0] - from[0], to[1] - from[2])));
    const e = own(a, t, to, F, { yaw, from: [from[0], from[2]] });
    guard(a, e - 6, e + 2);
    return e;
  }
  const g = { stalk: { step: 0.42, f: 11, lift: 0.05, lean: 0.12, low: 0.07 }, walk: { step: 0.55, f: 11, lift: 0.06, lean: 0.05, low: 0.02 }, run: { step: 0.85, f: 6, lift: 0.18, lean: 0.3, low: 0.06 }, dash: { step: 1.15, f: 4.5, lift: 0.16, lean: 0.55, low: 0.13 } }[style];
  const n = Math.max(2, Math.ceil(D / g.step - 0.1) + 1);
  const F = o.frames ? o.frames / n : g.f;
  const end = t + n * F;
  const dir = Math.atan2(to[0] - from[0], to[1] - from[2]);
  const final = near(a.value('yaw', t), o.yaw ?? (a.foe && !o.turn ? Math.atan2(a.foe.rootAt(end)[0] - to[0], a.foe.rootAt(end)[2] - to[1]) : dir));
  // Backwards when the way leads away from where one looks.
  const back = Math.abs(wrapPi(dir - final)) > 2 && !o.turn && (style === 'stalk' || style === 'walk');
  const yaw = back ? final : near(a.value('yaw', t), dir);
  a.go(t, end, to, 'inOut');
  a.key('yaw', t, t + F * 1.2, yaw);
  a.key('yaw', end - F * 1.4, end, final);
  const s = standing(a);
  a.set(t, t + F, { lean: back ? -0.04 : g.lean, h: a.build.hip - g.low, hip: style === 'stalk' ? -s.turn * 0.6 : 0, twist: 0, alive: 0.2 });
  const at = (f: number): Spot => { const u = EASE.inOut(clamp((f - t) / (end - t), 0, 1)); return [lerp(from[0], to[0], u), lerp(from[2], to[1], u)]; };
  const ahead = (h: Half) => { const p = a.footAt(h, t).p; return (p[0] - from[0]) * Math.sin(dir) + (p[2] - from[2]) * Math.cos(dir); };
  let h: Half = ahead('front') <= ahead('back') ? 'front' : 'back';
  const sideOf = (q: Half) => (a.side(q) === 'R' ? 1 : -1);
  for (let k = 1; k <= n; k++) {
    const land = t + k * F;
    const lift = land - F * (style === 'run' || style === 'dash' ? 1.3 : 0.95);
    if (k >= n - 1) {
      const p = spot(a, h, to, final);
      a.step(h, Math.max(t, lift), land, p.at, p.yaw, { heel: p.heel, height: g.lift * 0.6 });
    } else {
      // Lands where the body will be half a step later.
      const p = at(land + F * 0.55);
      a.step(h, Math.max(t, lift), land, [p[0] - Math.cos(yaw) * sideOf(h) * 0.055, p[1] + Math.sin(yaw) * sideOf(h) * 0.055], yaw, { height: g.lift, heel: style === 'dash' ? 0.5 : 0 });
    }
    // Arms swing against the legs.
    if (style !== 'stalk') {
      const big = style === 'walk' ? 0.12 : 0.28;
      for (const q of ['front', 'back'] as const) { const fwd = (q === h) ? -1 : 1; a.hand(q, land - F, land, { right: (a.side(q) === a.lead ? -1 : 1) * 0.19, up: style === 'walk' ? 0.02 : 0.24 + (fwd > 0 ? 0.12 : 0), forward: 0.08 + fwd * big }, { elbow: [0.3, -0.5, -1] }); }
    }
    h = h === 'front' ? 'back' : 'front';
  }
  return end;
}
/** Circle round the other one by an angle, always facing them. Positive goes to the right. */
export function circle(a: Fighter, t: number, angle: number, o: { gap?: number; frames?: number } = {}): number {
  if (!a.foe) return t;
  const c = a.foe.rootAt(t);
  const r0 = a.rootAt(t);
  const from = Math.atan2(r0[0] - c[0], r0[2] - c[2]);
  const R0 = flatDist(r0, c);
  const R1 = o.gap ?? R0;
  const n = Math.max(1, Math.ceil((Math.abs(angle) * Math.max(R0, R1)) / 0.42));
  const F = (o.frames ?? n * 11) / n;
  for (let i = 1; i <= n; i++) {
    const w = i / n;
    const q = from + angle * w;
    const R = lerp(R0, R1, w);
    const to: Spot = [c[0] + Math.sin(q) * R, c[2] + Math.cos(q) * R];
    shuffle(a, t + (i - 1) * F, to, F, { yaw: Math.atan2(c[0] - to[0], c[2] - to[1]) });
  }
  return t + n * F;
}
