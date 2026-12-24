/**
 * Where the animals run, planned from the moment that matters. A copy of the animal runs first; from its way the start is chosen
 * so that two riders meet on a whole frame, in the moment of the stride in which a blow has weight.
 */
import type { Creature } from '../../animals/creature.ts';
import type { P2 } from '../../animals/track.ts';
import { forwardOf, rightOf, type Vec3 } from '../../math.ts';
import { offBeat } from './blows.ts';

export type Pace = 'walk' | 'trot' | 'canter' | 'gallop';
/** An animal that can be sent somewhere without changing the real one. */
export function ghost(h: Creature): Creature {
  const c = Object.assign(Object.create(Object.getPrototypeOf(h)), h) as Record<string, unknown>;
  for (const [k, v] of Object.entries(c)) {
    if (Array.isArray(v)) c[k] = [...v];
    else if (v instanceof Map) c[k] = new Map();
    else if (v && typeof v === 'object' && (k === 'keys' || k === 'pulses')) c[k] = Object.fromEntries(Object.entries(v).map(([n, l]) => [n, Array.isArray(l) ? [...l] : l]));
  }
  c.moves = (c.moves as object[]).map((m) => ({ ...m, ...('pace' in m ? { pace: { ...(m.pace as object) } } : {}) }));
  return c as unknown as Creature;
}
export function send(h: Creature, points: P2[], t: number, gait: Pace, o: { facing?: number; speed?: number } = {}): number {
  const go = { walk: 'walkTo', trot: 'trotTo', canter: 'canterTo', gallop: 'gallopTo' } as const;
  return (h as Creature)[go[gait]](points, t, o);
}
/** The gait for a distance of run-up: nobody gallops over six metres. */
export const paceFor = (long: number): Pace => (long > 6.5 ? 'gallop' : long > 4 ? 'canter' : long > 2 ? 'trot' : 'walk');

export interface Meeting {
  /** Frame at which one is `ahead` metres before the other. */ hit: number;
  a: { start: number; end: number; way: P2[] }; b: { start: number; end: number; way: P2[] };
  /** Direction of a, and the frame at which they are side by side. */ dir: Vec3; side: number;
}
export interface MeetOptions {
  from: number;
  /** Metres between the two lines, and which shoulders pass: the right ones for swords, the left ones for lances and shields. */
  lane: number; pass: 'right' | 'left';
  /** Metres between the riders along the way on the frame of the hit. */
  ahead: number;
  gait?: Pace;
  /** Metres that each runs on after the meeting. */
  beyond?: number;
}
/** Two riders run at each other and meet. Both animals get their way. */
export function meet(A: Creature, B: Creature, o: MeetOptions): Meeting {
  const [p, q] = [A.rootAt(o.from), B.rootAt(o.from)];
  const [dx, dz] = [q[0] - p[0], q[2] - p[2]];
  const D = Math.hypot(dx, dz);
  if (D < 3.4) throw new Error(`The two animals stand ${D.toFixed(1)} m apart at frame ${Math.round(o.from)}. They need at least 3.4 m, and 14 m for a gallop.`);
  const dir: Vec3 = [dx / D, 0, dz / D];
  const right = rightOf(Math.atan2(dir[0], dir[2]));
  const k = o.pass === 'right' ? 1 : -1;
  const beyond = o.beyond ?? 7;
  const gait = o.gait ?? paceFor(D / 2);
  const way = (from: Vec3, d: Vec3, s: number): P2[] => {
    // On its own line before they meet, straight on it as long as they pass, and out.
    const on = (u: number): P2 => [from[0] + d[0] * u - right[0] * s * k * (o.lane / 2), from[2] + d[2] * u - right[2] * s * k * (o.lane / 2)];
    return [on(D * 0.26), on(D * 0.62), on(D / 2 + beyond)];
  };
  const [wa, wb] = [way(p, dir, 1), way(q, [-dir[0], 0, -dir[2]], -1)];
  const [ga, gb] = [ghost(A), ghost(B)];
  const T = o.from + 1;
  const [ea, eb] = [send(ga, wa, T, gait), send(gb, wb, T, gait)];
  const along = (h: Creature, t: number) => { const r = h.rootAt(t); return (r[0] - p[0]) * dir[0] + (r[2] - p[2]) * dir[2]; };
  const n = Math.ceil(Math.max(ea, eb) - T) + 2;
  const sa = Array.from({ length: n }, (_, i) => along(ga, T + i));
  const sb = Array.from({ length: n }, (_, i) => along(gb, T + i));
  const beat = (h: Creature) => { const m: number[] = []; return (i: number) => (m[i] ??= offBeat(h, T + i)); };
  const [oa, ob] = [beat(ga), beat(gb)];
  let best = { score: Infinity, da: 0, db: 0, hit: 0 };
  for (let da = 0; da <= 14; da++) for (let db = 0; db <= 14; db++) {
    if (da && db) continue;
    const gap = (i: number) => sb[Math.max(0, i - db)] - sa[Math.max(0, i - da)];
    let i = 0;
    while (i < n - 1 && gap(i) > o.ahead) i++;
    if (i > 0 && gap(i - 1) - o.ahead < o.ahead - gap(i)) i--;
    const score = Math.abs(gap(i) - o.ahead) * 2.2 + oa(Math.max(0, i - da)) + ob(Math.max(0, i - db)) + (da + db) * 0.012;
    if (score < best.score) best = { score, da, db, hit: T + i };
  }
  const a = send(A, wa, T + best.da, gait);
  const b = send(B, wb, T + best.db, gait);
  let side = best.hit;
  while (side < best.hit + 60 && along(B, side) - along(A, side) > 0) side++;
  return { hit: best.hit, a: { start: T + best.da, end: a, way: wa }, b: { start: T + best.db, end: b, way: wb }, dir, side };
}
/** The frame at which an animal that runs along its way is nearest to a place, with the distance then. */
export function nearestTo(h: Creature, at: [number, number], from: number, to: number, ahead = 0): { frame: number; far: number } {
  let [frame, far] = [from, Infinity];
  for (let t = Math.ceil(from); t <= to; t++) {
    const r = h.rootAt(t);
    const f = forwardOf(h.yawAt(t));
    const d = Math.hypot(r[0] + f[0] * ahead - at[0], r[2] + f[2] * ahead - at[1]);
    if (d < far) [frame, far] = [t, d];
  }
  return { frame, far };
}
/** The first frame at which it comes past a place on its way. */
export function passing(h: Creature, at: P2, from: number, to: number): number {
  const far = (t: number) => { const r = h.rootAt(t); return Math.hypot(r[0] - at[0], r[2] - at[1]); };
  for (let t = Math.ceil(from); t < to; t++) if (far(t) < 0.45 && far(t + 1) >= far(t)) return t;
  return nearestTo(h, at, from, to).frame;
}
