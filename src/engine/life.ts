/**
 * A body never freezes. What people and animals do by themselves when nothing is asked of them: a movement swings out, weight goes from one foot to
 * the other, they breathe, look at whoever acts, and carry their mood. It is added to the channels of the plan and is gone while an act runs, so no
 * hand misses and no step slides. Only for those who are made in `together()` (scene.ts): everybody else keeps every frame.
 * Pure: every number depends on the frame, the plan and the seed.
 */
import { isSolid } from './company.ts';
import { clamp, lerp, ramp, wrapPi, type Vec3 } from './math.ts';

/** On while `together()` plans a scene: movements then join each other (`walkTo` in actor.ts). */
export const LIFE = { on: false };
/** Does nothing stand still in this scene? `flow: false` switches it off where bodies are solid. */
export const isLiving = (s: { id?: string; flow?: boolean; solid?: boolean }): boolean => s.flow ?? isSolid(s);

/** Frames in which something else moves the body. `much`: how far its own life goes back for it, 0 to 1. */
export interface Busy { from: number; to: number; much: number }
/** The end of a movement: how fast they went (metres a frame), how far they turned (radians, to the left above 0), which hand came back. */
export interface Ending { t: number; speed: number; turn: number; hand?: 'L' | 'R'; /** Frames they ran before. */ ran?: number }
export type Feeling = 'calm' | 'glad' | 'sad' | 'tense';
/** What the life of a body has to know about its plan. */
export interface Plan {
  seed: number; energy: number; child: boolean;
  busy: Busy[]; ends: Ending[];
  /** They sit, lie or are carried: from, to. */
  sits: [number, number][]; lies: [number, number][];
  /** Poses held on purpose: only the breath goes on. */
  holds: [number, number][];
  /** In the order of time. */
  moods: { t: number; is: Feeling }[];
}

/** A fixed random number, 0 to 1. */
const chance = (n: number, seed: number) => { const x = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); };
/** Wanders between -1 and 1 without ever repeating, softly: about every `every` frames to a new goal on the other side, so it never rests for long. */
export function drift(t: number, every: number, seed: number): number {
  const n = Math.floor(t / every); const u = t / every - n; const w = u * u * (3 - 2 * u); const goal = (k: number) => (k % 2 ? 1 : -1) * (0.3 + 0.7 * chance(k, seed));
  return lerp(goal(n), goal(n + 1), w);
}
/** From one side to the other and staying there a while, each time for another time: -1 to 1. */
function sides(t: number, every: number, seed: number): number {
  const at = (n: number) => (n + 0.15 + 0.5 * chance(n, seed + 3)) * every;
  const goal = (n: number) => (n % 2 ? 1 : -1) * (0.45 + 0.55 * chance(n, seed + 7));
  let n = Math.floor(t / every); if (t < at(n)) n--;
  return lerp(goal(n - 1), goal(n), ramp(t, at(n), at(n) + 30));
}
const within = (l: [number, number][], t: number, soft = 10) => l.reduce((w, [a, b]) => Math.max(w, ramp(t, a - soft, a + soft) * (1 - ramp(t, b - soft, b + soft))), 0);

/** How free the body is for its own life, 0 to 1. It comes back before an act is quite over, so that between two acts nothing stops. */
export function freeAt(busy: Busy[], t: number): number {
  let most = 0;
  for (const b of busy) if (t > b.from - 8 && t < b.to + 10) most = Math.max(most, b.much * ramp(t, b.from - 8, b.from + 1) * (1 - ramp(t, b.to - 5, b.to + 10)));
  return 1 - most;
}
/** Spans that touch become one: a dance has hundreds. */
export function joined(busy: Busy[]): Busy[] {
  const out: Busy[] = []; const last = new Map<number, Busy>();
  for (const b of [...busy].filter((q) => q.to > q.from && q.much > 0).sort((p, q) => p.from - q.from)) { const l = last.get(b.much); if (l && b.from <= l.to + 1) l.to = Math.max(l.to, b.to); else { const n = { ...b }; last.set(b.much, n); out.push(n); } }
  return out;
}

const HOW: Record<Feeling, { size: number; lean: number; head: number; breath: number }> = {
  calm: { size: 1.2, lean: 0, head: 0, breath: 1 }, glad: { size: 1.35, lean: 0, head: -0.03, breath: 1 },
  sad: { size: 0.9, lean: 0.035, head: 0.08, breath: 1.25 }, tense: { size: 0.8, lean: 0.01, head: 0, breath: 1.5 },
};
/** What a body adds to its channels on a frame. */
export type Extra = Record<string, number>;

/** People. `alive` is measured in the channels of actor.ts. */
export function personLife(p: Plan, t: number): Extra {
  let i = p.moods.length - 1; while (i >= 0 && p.moods[i].t > t) i--;
  const [now, was] = [HOW[p.moods[i]?.is ?? 'calm'], HOW[p.moods[i - 1]?.is ?? 'calm']]; const k = i < 0 ? 1 : ramp(t, p.moods[i].t, p.moods[i].t + 40);
  const how = (key: keyof (typeof HOW)['calm']) => lerp(was[key], now[key], k);
  const held = within(p.holds, t), sits = within(p.sits, t), lies = within(p.lies, t);
  const free = freeAt(p.busy, t); const up = 1 - lies; const w = free * up * (1 - held);
  // The tempo is that of the person, not of the moment: a clock that changes its speed would jump.
  const pace = (0.85 + 0.3 * chance(1, p.seed)) * (p.child ? 0.8 : 1) / clamp(0.6 + 0.4 * p.energy, 0.7, 1.35);
  const size = how('size') * clamp(0.7 + 0.3 * p.energy, 0.7, 1.25) * w; const s = p.seed * 1.37;
  const stands = 1 - sits; const leg = sides(t, 96 * pace, s) * stands; const air = Math.sin(t * (0.078 / Math.sqrt(pace)) + p.seed * 1.7);
  const out: Extra = {
    squash: 0.011 * air * how('breath') * (1 - 0.5 * (1 - free)),
    shiftR: 0.026 * leg * size, sway: (0.016 * leg + 0.026 * drift(t, 47 * pace, s + 11) * (1 + 0.5 * sits)) * size,
    shiftF: 0.011 * drift(t, 66 * pace, s + 13) * stands * size, crouch: 0.006 * (1 - Math.abs(leg)) * stands * size,
    lean: (0.02 * drift(t, 58 * pace, s + 17) + 0.004 * air) * size + how('lean') * w, twist: 0.055 * drift(t, 71 * pace, s + 19) * size,
    headRoll: (0.045 * drift(t, 53 * pace, s + 23) - 0.02 * leg) * size, headYaw: 0.09 * drift(t, 61 * pace, s + 29) * size, headPitch: 0.045 * drift(t, 43 * pace, s + 31) * size + how('head') * w,
    // Eyes rest, then jump a little: that alone keeps a face alive.
    gazeX: 0.22 * (Math.round(1.4 * drift(t - (t % 9), 38, s + 37)) / 1.4) * w, brow: 0.05 * drift(t, 80, s + 41) * w,
  };
  for (const [side, n] of [['L', 43], ['R', 47]] as const) { out[`swing${side}`] = 0.055 * drift(t, 49 * pace, s + n) * size; out[`bend${side}`] = 0.09 * (0.5 + 0.5 * drift(t, 77 * pace, s + n + 1)) * size; out[`out${side}`] = 0.022 * drift(t, 63 * pace, s + n + 2) * size; }
  // A glad or lively child cannot stand still: two or three small bounces, then rest.
  if (p.child && stands > 0) {
    const n = Math.floor(t / 74), u = t - n * 74 - 20 * chance(n, s + 51); const glad = p.moods[i]?.is === 'glad' || p.energy >= 1.15;
    if (glad && u > 0 && u < 36 && chance(n, s + 53) < 0.7) { const b = Math.sin((u / 36) * Math.PI * 3) ** 2 * w * stands; out.crouch += 0.035 * b; out.swingL += 0.1 * b; out.swingR += 0.1 * b; }
  }
  // Nothing ends in one frame: the trunk goes on a little, the arms more, then all of it settles.
  for (const e of p.ends) {
    const u = t - e.t; if (u < 0 || u > 110) continue;
    const swing = Math.exp(-u / 8) * Math.sin(u * 0.3) * up * (1 - held); const go = clamp(e.speed / 0.1, 0, 1.4), turn = clamp(e.turn, -1.6, 1.6);
    if (e.hand) { out[`swing${e.hand}`] += 0.16 * swing; continue; }
    out.lean += 0.085 * go * swing; out.twist += 0.1 * turn * swing; out.headPitch += 0.09 * go * swing * free;
    out.swingL += 0.42 * go * swing; out.swingR += 0.3 * go * Math.exp(-u / 9) * Math.sin(u * 0.26) * up; out.outL += 0.1 * Math.abs(turn) * swing; out.outR += 0.1 * Math.abs(turn) * swing;
    // Out of breath after a run.
    if (e.speed > 0.075 && (e.ran ?? 0) > 24) { const pant = ramp(u, 2, 14) * Math.exp(-u / 45) * (1 - held); out.squash += 0.018 * Math.sin(u * 0.29) * pant; out.lean += 0.05 * pant * free; }
  }
  return out;
}

/** Four legs and birds, in the channels of creature.ts. `mouth`: something is in it, so the tongue stays inside. */
export function animalLife(p: Plan & { mouth: boolean }, t: number): Extra {
  let i = p.moods.length - 1; while (i >= 0 && p.moods[i].t > t) i--;
  const how = HOW[p.moods[i]?.is ?? 'calm']; const s = p.seed * 1.37 + 5; const held = within(p.holds, t);
  const w = freeAt(p.busy, t) * (1 - held); const size = clamp(0.7 + 0.3 * p.energy, 0.7, 1.3); const lies = within(p.lies, t);
  const out: Extra = {
    breath: 1.6 * how.breath * (1 - 0.5 * (1 - w)), neck: 0.09 * drift(t, 44, s) * w * size, side: 0.17 * drift(t, 57, s + 3) * w * size, face: 0.11 * drift(t, 39, s + 5) * w * size, tilt: 0.07 * drift(t, 71, s + 7) * w,
    aside: 0.012 * sides(t, 110, s) * w * (1 - lies), bend: 0.05 * drift(t, 83, s + 9) * w, ears: 0.14 * drift(t, 31, s + 11) * w,
    // The tail is never quite still, also while it runs.
    tailSide: 0.4 * drift(t, 26, s + 13) * (0.35 + 0.65 * w) * size, tail: 0.16 * drift(t, 47, s + 17) * w,
  };
  // Now and then the nose finds something in the air, or the tongue goes round the mouth.
  const n = Math.floor(t / 130), u = t - n * 130 - 60 * chance(n, s + 19); const which = chance(n, s + 23);
  if (u > 0 && u < 40) { const b = Math.sin((u / 40) * Math.PI) ** 2 * w; if (which < 0.45) { out.face += (-0.2 + 0.05 * Math.sin(u * 1.1)) * b; out.neck += 0.08 * b; } else if (which < 0.8 && !p.mouth) { out.jaw = 0.16 * b * Math.max(0, Math.sin(u * 0.55)); out.face += 0.14 * b; } }
  for (const e of p.ends) { const u2 = t - e.t; if (u2 < 0 || u2 > 60) continue; const q = Math.exp(-u2 / 9) * Math.sin(u2 * 0.3) * (1 - held); out.neck += 0.22 * clamp(e.speed / 0.12, 0, 1.3) * q; out.tail += 0.5 * clamp(e.speed / 0.12, 0, 1.3) * q; if (e.speed > 0.08) out.breath += 2.5 * Math.exp(-u2 / 30) * ramp(u2, 0, 8); }
  return out;
}

/** Somebody or something worth a look: while `from` to `to`, the head at `at`. */
export interface Matter { from: number; to: number; rank: number; at: (f: number) => Vec3; who: unknown }
/**
 * Where somebody without an order of the scene looks: at whoever acts or speaks, each a little later than the next one, not all the time and never
 * over the shoulder. When nothing happens, now and then at a neighbour. Returns the looks from `from` up to `until`. `short`: they have something of
 * their own to look at, and only glance up from it.
 */
export function smallLooks(me: { seed: number; here: (f: number) => { at: Vec3; yaw: number }; talks: (f: number) => boolean }, matters: Matter[], near: { who: unknown; at: (f: number) => Vec3 }[], until: number, from = 0, short = false): { t: number; at: ((f: number) => Vec3) | null }[] {
  const s = me.seed * 1.91, late = 5 + Math.round(13 * chance(3, s)); const out: { t: number; at: ((f: number) => Vec3) | null }[] = [];
  const seen = (at: (f: number) => Vec3, f: number) => { const { at: p, yaw } = me.here(f); const q = at(f); const d = Math.hypot(q[0] - p[0], q[2] - p[2]); return d < 9 && d > 0.25 && Math.abs(wrapPi(Math.atan2(q[0] - p[0], q[2] - p[2]) - yaw)) < 1.3; };
  let who: unknown = null, since = -99, rest = short ? from + 40 + 40 * chance(from, s) : from, n = 0;
  for (let f = from + late; f < until; f += 6) {
    n++;
    const best = me.talks(f) ? undefined : matters.filter((m) => f - late >= m.from && f - late < m.to && seen(m.at, f)).sort((a, b) => b.rank - a.rank)[0];
    const look = (w: unknown, at: ((f: number) => Vec3) | null) => { if (w === who) return; who = w; since = f; out.push({ t: f, at }); };
    if (best && f >= rest) { if (who !== best.who && f - since > 14) look(best.who, best.at); else if (who === best.who && f - since > (short ? 24 : 60 + 50 * chance(n, s)) && (short || best.rank < 4)) { look(null, null); rest = f + 24 + (short ? 70 : 30) * chance(n, s + 1); } }
    else if (!best && who && f - since > 26) { look(null, null); rest = f + 60 + 80 * chance(n, s + 2); }
    else if (!best && !who && f > Math.max(rest, from + 20 + 60 * chance(1, s)) && near.length && !me.talks(f)) { const b = near[Math.floor(chance(n, s + 4) * near.length)]; if (seen(b.at, f)) look(b.who, b.at); else rest = f + 24; }
  }
  return out;
}
