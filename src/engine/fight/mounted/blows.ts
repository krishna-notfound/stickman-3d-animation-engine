/**
 * Blows from the saddle. A blow is solved backwards from its contact: the point is given, the trunk leans out as far as it must,
 * hand and weapon form a triangle that ends on that point on the frame of the hit, and the swing before and after it follows.
 */
import type { Creature } from '../../animals/creature.ts';
import { add, clamp, dist, dot, len, lerp, mul, norm, ramp, sub, twoBone, type Vec3 } from '../../math.ts';
import type { Tool } from '../blades/tool.ts';
import type { Beside, Carry, Rider } from './rider.ts';

/** `down` from above, `up` swung from below like a polo stick, `back` behind the saddle, `thrust` straight, `shield` a push with it. */
export type BlowWay = 'down' | 'up' | 'back' | 'thrust' | 'shield';
export interface BlowOptions {
  way?: BlowWay;
  /** Where on the weapon it meets, in metres from the grip. Without it two thirds of its length. */
  along?: number;
  /** Frames of preparation. */
  wind?: number;
  /** Blades that meet stop each other: the weapon stays in the world for these frames while the animals run on. */
  stops?: number;
  /** Do not go back to carrying afterwards. */
  stay?: boolean;
  /** How it is carried afterwards. */
  then?: Carry;
}
export interface MountedBlow { hit: number; at: Vec3; start: number; end: number; /** Metres between the weapon and the point on the frame of the hit. */ miss: number; along: number }

const WIND: Record<BlowWay, { hand: Beside; far: number; blade: Beside }> = {
  down: { hand: [0.42, 0.88, -0.22], far: 0.52, blade: [0.05, 0.62, -0.78] },
  up: { hand: [0.45, 0.3, -0.85], far: 0.5, blade: [0.2, 0.25, -0.95] },
  back: { hand: [0.2, 0.75, 0.62], far: 0.46, blade: [-0.3, 0.85, 0.42] },
  thrust: { hand: [0.62, -0.1, -0.35], far: 0.3, blade: [0, 0.05, 1] },
  shield: { hand: [-0.4, -0.1, 0.45], far: 0.3, blade: [0, 1, 0] },
};
/** The place of a point in the frame of the rider: out to the side of the weapon, up, forward. */
export const beside = (r: Rider, t: number, v: Vec3): Beside => { const q = r.bones(t).body; return [dot(v, q.r) * r.m, v[1], dot(v, q.f)]; };
const turn = (a: Vec3, b: Vec3, u: number): Vec3 => {
  const [p, q] = [norm(a), norm(b)];
  const w = Math.acos(clamp(dot(p, q), -1, 1));
  if (w < 1e-3) return q;
  if (w > 3) return norm(add(mul(p, 1 - u), add(mul(q, u), [0, 0.4 * Math.sin(Math.PI * u), 0.4 * Math.sin(Math.PI * u)])));
  return add(mul(p, Math.sin((1 - u) * w) / Math.sin(w)), mul(q, Math.sin(u * w) / Math.sin(w)));
};
/** The nearest frame at which the body of the animal comes down: then a blow has its weight. Within `most` frames. */
export function beatNear(h: Creature, t: number, most = 6): number {
  let [best, least] = [Math.round(t), Infinity];
  for (let f = Math.round(t) - most; f <= t + most; f++) { const d = offBeat(h, f) * 8 + Math.abs(f - t) * 0.25; if (d < least) [best, least] = [f, d]; }
  return best;
}
/** How far a frame is from the falling body: 0 is right on it, 1 is the opposite. */
export function offBeat(h: Creature, t: number): number {
  const { g, k, phase } = h.stride(t);
  if (k < 0.3) return 0;
  // A quarter of a wave after its top.
  const x = g.bob[0] * (phase - g.bob[2]) - 0.3;
  return 2 * Math.abs(x - Math.round(x));
}

/** One blow of a rider at a point of the world on the frame `hit`. */
export function blow(r: Rider, hit: number, P: Vec3, o: BlowOptions = {}): MountedBlow {
  const w = r.weapon;
  if (!w) throw new Error(`${r.name}: a blow needs a weapon. Give one: { weapon: 'sword' }.`);
  const spear = w.weapon.as === 'spear';
  const way = o.way ?? (spear ? 'thrust' : 'down');
  let along = o.along ?? (spear ? w.long : w.weapon.as === 'mace' ? 0.56 : w.long * 0.72);
  // A blow that follows another one quickly has a shorter preparation.
  const t0 = Math.max(hit - (o.wind ?? 14), Math.min(r.busy, hit - 7));
  const tw = hit - (way === 'thrust' ? 4 : 5);
  const W = WIND[way];
  r.key('alive', t0, t0 + 4, 0);

  // ---- the trunk: turned away first, then into the blow, and out as far as the point asks for it
  const first = beside(r, hit, sub(P, r.bones(hit).hips));
  const side = clamp(first[0], -1, 1);
  const behind = first[2] < -0.15;
  const twist = way === 'thrust' ? 0.35 : behind ? -0.85 : 0.4 - side * 0.35;
  r.key('twist', t0, tw, way === 'thrust' ? -0.45 : behind ? 0.1 : -0.5).key('sway', t0, tw, -0.12 * Math.sign(side || 1)).key('lean', t0, tw, way === 'thrust' ? -0.05 : -0.12);
  const arm = r.build.arm * 2;
  const most = arm * 0.97 + along * 0.985;
  let [sway, fwd] = [0, 0];
  const start = r.mark();
  const lean = () => { r.key('twist', tw, hit, twist, 'in').key('sway', tw, hit, sway, 'in').key('lean', tw, hit, fwd, 'in').key('shiftR', tw, hit, -0.05 * sway); };
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    sway = Math.sign(side) * Math.min(Math.abs(side) * (way === 'thrust' ? 0.08 : 0.35) + k * 0.75, 0.85);
    fwd = behind ? -0.15 - 0.35 * k : (way === 'thrust' ? 0.04 : 0.12) + 0.5 * k * clamp(first[2], 0, 1);
    start();
    lean();
    if (dist(r.shoulder(hit, 'back'), P) < most * (way === 'thrust' ? 0.95 : 0.93)) break;
  }

  // ---- hand and weapon on the frame of the contact
  const S = r.shoulder(hit, 'back');
  const D = dist(S, P);
  // Something near is met with the lower part of the blade: no wrist folds back on its own arm.
  if (way !== 'thrust') along = Math.min(along, Math.max(0.28, D * 0.66));
  const pole = way === 'up' ? r.dir(hit, [0.2, -1, -0.2]) : way === 'back' ? r.dir(hit, [0.3, 1, 0.3]) : r.dir(hit, [0.25 * Math.sign(side || 1), 1, behind ? 0.4 : -0.35]);
  let goal = P;
  const hold = clamp(way === 'thrust' ? Math.max(0.26, D - along) : D * 0.6, 0.3, arm * 0.96);
  const solve = (p: Vec3): { hand: Vec3; blade: Vec3 } => {
    const q = twoBone(S, p, clamp(Math.max(hold, dist(S, p) - along * 0.985), 0.2, arm * 0.98), along, pole, 1);
    const y = norm(sub(p, q.mid));
    return { hand: sub(p, mul(y, along)), blade: y };
  };
  const path = (q: { hand: Vec3; blade: Vec3 }) => {
    const h1 = beside(r, hit, sub(q.hand, S));
    const y1 = beside(r, hit, q.blade);
    const [l0, l1] = [W.far, len(h1)];
    const from = { h: W.hand, y: W.blade };
    // On through the point, past the flank of the animal and up behind.
    const past: Record<BlowWay, { h: Beside; y: Beside }> = {
      down: side < -0.1 ? { h: [-0.35, -0.1, 0.75], y: [-0.9, 0.05, -0.15] } : { h: [0.75, -0.45, -0.5], y: [0.55, -0.3, -0.8] },
      up: { h: [0.4, 0.75, 0.55], y: [0.1, 0.9, 0.4] },
      back: { h: [0.6, -0.1, -0.75], y: [0.6, 0.1, -0.8] },
      thrust: { h: h1, y: y1 }, shield: { h: h1, y: y1 },
    };
    const to = past[way];
    const at = (t: number): { h: Beside; l: number; y: Beside } => {
      if (t <= hit) { const u = ramp(t, tw, hit, 'linear'); const e = u ** 1.6; return { h: turn(from.h, h1, e), l: lerp(l0, l1, e), y: turn(from.y, y1, u ** 2.4) }; }
      if (way === 'thrust') { const u = ramp(t, hit, hit + 5, 'out'); return { h: norm(h1), l: lerp(l1, 0.3, u), y: turn(y1, [y1[0] * 0.7, y1[1] + 0.12, y1[2]], u) }; }
      const u = ramp(t, hit, hit + 7, 'out');
      return { h: turn(h1, to.h, u), l: lerp(l1, 0.5, u), y: turn(y1, to.y, u) };
    };
    const n = o.stops ?? 0;
    /** Stopped by another weapon: it stays where it met while the animal runs on, as long as the arm allows. */
    const stuck = (t: number): { hand: Vec3; y: Vec3 } | null => {
      if (!n || t <= hit) return null;
      const f = Math.min(t, hit + n);
      const back = beside(r, f, sub(q.hand, r.shoulder(f, 'back')));
      const far = Math.min(len(back), arm * 0.97);
      // The tip gives way first: the weapon is thrown back over the arm.
      const u = (f - hit) / n;
      const y = turn(y1, norm([Math.max(0.35, Math.abs(y1[0])) * Math.sign(y1[0] || 1), 0.75, -0.75]), 0.75 * u ** 0.7);
      if (t <= hit + n) return { hand: r.besideShoulder(t, 'back', norm(back), far), y: r.dir(t, y) };
      const e = ramp(t, hit + n, hit + n + 6);
      return { hand: r.besideShoulder(t, 'back', turn(norm(back), W.hand, e), lerp(far, 0.5, e)), y: r.dir(t, turn(y, [0.1, 0.9, -0.3], e)) };
    };
    const hand = (t: number): Vec3 => { const s = stuck(t); if (s) return s.hand; const a = at(t); return r.besideShoulder(t, 'back', norm(a.h), a.l); };
    const blade = (t: number): Vec3 => stuck(t)?.y ?? r.dir(t, at(t).y);
    const tip = (t: number): Vec3 => sub(add(hand(t), mul(blade(t), along)), r.bones(t).hips);
    r.hand('back', t0, tw - 1, (t) => r.besideShoulder(t, 'back', norm(W.hand), W.far), { arc: way === 'thrust' ? 0 : 0.08 }).hand('back', tw, tw + 0.01, hand, { ease: 'linear', elbow: [0.6, way === 'thrust' ? -0.2 : 0.1, -0.7] });
    r.aimAt(w, t0, tw - 1, W.blade).aimAt(w, tw, tw + 0.01, blade, (t) => sub(tip(t + 0.4), tip(t - 0.4)), 'linear');
  };
  const reach = (t: number): Vec3 => { const q = w.at(t); return add(q.at, mul(q.y, along)); };
  let miss = Infinity;
  for (let i = 0; i < 4; i++) {
    // What the wrist, the own body or somebody else pushes away is asked for a little further.
    start();
    lean();
    path(solve(goal));
    const e = sub(P, reach(hit));
    miss = len(e);
    if (miss < 0.004) break;
    goal = add(goal, mul(e, 0.9));
  }
  const end = hit + (o.stops ? 8 + o.stops : 8);
  if (!o.stay) {
    r.set(hit + 2, end + 6, { twist: 0, sway: 0, lean: 0, shiftR: 0 });
    r.carry(end, end + 9, o.then ?? 'rest');
  }
  r.busy = end;
  return { hit, at: P, start: t0, end: end + 6, miss, along };
}
