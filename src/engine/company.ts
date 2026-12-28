/**
 * Who is there together, so that people and animals see each other. Only for those who are made in `together()` of
 * scene.ts: `walkTo`, `gallopTo` and the like then go round standing people and solid things in a soft curve, and nobody ends inside somebody.
 * Whoever is made alone has no company, and not one step changes. Whoever is told to go later gives way to those who have their way already.
 */
import type { Actor } from './actor.ts';
import { isBeast, widthOf, type Being } from './bodies.ts';
import { clamp, wrapPi, type Vec3 } from './math.ts';

/** A solid thing of the place, seen from above: as `World.solids` tells it. */
export interface Block { name?: string; at: readonly number[]; size: readonly number[]; turn?: number }
export interface Company { beings: Being[]; blocks: () => readonly Block[]; /** The ground as it is drawn: a street may lie a little above the plain one. */ on: (ground: (x: number, z: number) => number) => (x: number, z: number) => number; /** Is a seat of this height under a place? Undefined when no seat is known at all. */ seat?: (x: number, y: number, z: number) => boolean }
let now: Company | null = null;
/** The company that a new person or animal joins. `null`: made alone, everybody goes straight on. */
export const company = (): Company | null => now;
export const join = (x: Being): Company | null => { now?.beings.push(x); return now; };
const FILMS = new Set<string>();
/** For whoever keeps scenes in groups, `Group-1A`, `Group-1B`: says once that the bodies of the whole group are solid. */
export const solidFilm = (film: string): void => { FILMS.add(film); };
export const isSolid = (spec: { id?: string; solid?: boolean }): boolean => spec.solid ?? FILMS.has((spec.id ?? '').split('-')[0]);
/** Everybody who is made in `run` is there together. */
export function together<T>(blocks: () => readonly Block[], run: () => T, raised?: (x: number, z: number) => number, seat?: Company['seat']): T {
  const before = now;
  let known: readonly Block[] | null = null;
  now = { seat, beings: [], blocks: () => { if (!known) { try { known = blocks(); } catch { known = []; } } return known; }, on: (ground) => (raised ? (x, z) => { const [g, r] = [ground(x, z), raised(x, z)]; return r > g ? r : g; } : ground) };
  try { return run(); } finally { now = before; }
}

// ---------------------------------------------------------------- touches that are wanted

interface Touch { who: Being; from: number; until: number }
const wanted = new WeakMap<Being, Touch[]>();
/** These two touch on purpose between two frames: a bump, a pass between the legs. The check for bodies says nothing about it. */
export function letTouch(a: Being, b: Being, from: number, until: number): void {
  for (const [x, who] of [[a, b], [b, a]]) wanted.set(x, [...(wanted.get(x) ?? []), { who, from, until }]);
}
export const mayTouch = (a: Being, b: Being, f: number): boolean => (wanted.get(a) ?? []).some((q) => q.who === b && f >= q.from && f <= q.until);

// ---------------------------------------------------------------- room between two bodies

export type P2 = [number, number];
/** Metres of air that somebody polite leaves. */
const AIR = 0.1;
/** Metres between the middles of two bodies that just touch, when `me` goes along `dir` (or stands and looks there) and the other is seen in direction `to`. */
function touching(me: Being, dir: number, other: Being, t: number, to: number): number {
  const own = widthOf(me);
  const across = (w: { wide: number; long: number }, a: number) => (w.wide * w.long) / Math.max(1e-6, Math.hypot(w.long * Math.sin(a), w.wide * Math.cos(a)));
  const yaw = isBeast(other) ? other.yawAt(t) : other.bodyAt(t).torsoYaw;
  const theirs = isBeast(other) ? other.roomFor([other.rootAt(t)[0] - Math.sin(to), 0, other.rootAt(t)[2] - Math.cos(to)], t) : across(widthOf(other), wrapPi(to - yaw));
  return across(own, wrapPi(to - dir)) + theirs;
}
/** Large heads need more room than the bodies under them. */
const heads = (a: Being, b: Being): number => (isBeast(a) || isBeast(b) ? 0 : (a.build.head + b.build.head) * 0.92);
/** Is this one in the way at all: not carried, not in a vehicle, not on another floor. */
function counts(me: Being, o: Being, t: number, y: number, skip: readonly unknown[]): boolean {
  if (o === me || skip.includes(o)) return false;
  if (!isBeast(o) && ((o as Actor).rides.length > 0 || o.isCarried(t))) return false;
  if (isBeast(me) && me.riders.some((r) => r.who === o) || isBeast(o) && o.riders.some((r) => r.who === me)) return false;
  return Math.abs(o.rootAt(t)[1] - y) < 0.9;
}

export interface Going { /** Where it is on a frame. */ at: (f: number) => P2; from: number; until: number }
/** The deepest place on a way, or null when it is free. `off`: how far the way has to move there, to its right (+) or left (-), for each side. */
export interface Clash { who: Being | Block; f: number; at: P2; dir: number; deep: number; right: number; left: number }
const isBlock = (x: Being | Block): x is Block => 'size' in x && Array.isArray((x as Block).size);

/** Goes a way in thought and looks whom it meets. */
export function clash(me: Being, c: Company, g: Going, skip: readonly unknown[] = [], polite = AIR): Clash | null {
  const n = clamp(Math.ceil((g.until - g.from) / 2), 2, 160);
  const y = me.rootAt(g.from)[1];
  const way = Array.from({ length: n + 1 }, (_, i) => { const f = g.from + ((g.until - g.from) * i) / n; return { f, p: g.at(f) }; });
  const [a, b] = [way[0].p, way[n].p];
  const long = way.slice(1).reduce((s, w, i) => s + Math.hypot(w.p[0] - way[i].p[0], w.p[1] - way[i].p[1]), 0);
  if (long < 0.05) return null;
  const dirAt = (i: number) => { const [p, q] = [way[Math.max(0, i - 1)].p, way[Math.min(n, i + 1)].p]; return Math.atan2(q[0] - p[0], q[1] - p[1]); };
  let worst: Clash | null = null;
  const take = (k: Clash) => { if (!worst || k.deep > worst.deep) worst = k; };
  for (const o of c.beings) {
    if (!counts(me, o, g.from, y, skip)) continue;
    const [s, e] = [o.rootAt(g.from), o.rootAt(g.until)];
    // Too far away for the whole time.
    const reach = 1.2 + (isBeast(o) ? widthOf(o).long : 0) + (isBeast(me) ? widthOf(me).long * 0.3 : 0);
    // Who goes along with me, beside or behind, is no obstacle: a team of oxen, two friends, a chase.
    const [mx, mz, ox, oz] = [b[0] - a[0], b[1] - a[1], e[0] - s[0], e[2] - s[2]];
    if (Math.hypot(ox, oz) > 0.3 && Math.hypot(ox - mx, oz - mz) < 0.4 * long) continue;
    let left = false;
    for (let i = 0; i <= n; i++) {
      const { f, p } = way[i];
      const q = o.rootAt(f);
      const [dx, dz] = [q[0] - p[0], q[2] - p[1]];
      const d = Math.hypot(dx, dz);
      if (d > reach) { left = true; continue; }
      const dir = dirAt(i);
      const to = Math.atan2(dx, dz);
      const touch = touching(me, dir, o, f, to);
      // A goal close beside somebody is meant so: then they need not come from further away than it lies.
      const goal = Math.hypot(e[0] - b[0], e[2] - b[1]);
      const need = Math.max(touch, Math.min(Math.max(touch + polite, heads(me, o)), goal + 0.02));
      // Who begins beside somebody goes away from there first.
      if (d >= need * 0.86) { left = true; continue; }
      if (!left || i === n && d >= touch * 0.85) continue;
      // The place of the other as metres to my right.
      const side = dx * -Math.cos(dir) + dz * Math.sin(dir);
      const ahead = dx * Math.sin(dir) + dz * Math.cos(dir);
      const wide = Math.sqrt(Math.max(0, need * need - ahead * ahead));
      take({ who: o, f, at: p, dir, deep: need - d, right: side + wide, left: side - wide });
    }
  }
  for (const k of c.blocks()) {
    const [w, h, l] = k.size;
    const foot = k.at[1] - h / 2 - y;
    if (foot > (isBeast(me) ? 0.35 : 1.5) || k.at[1] + h / 2 - y < 0.35 || Math.min(w, l) > 5) continue;
    const own = widthOf(me).wide + 0.05;
    const [cs, sn] = [Math.cos(k.turn ?? 0), Math.sin(k.turn ?? 0)];
    const local = (p: P2): P2 => { const [x, z] = [p[0] - k.at[0], p[1] - k.at[2]]; return [x * cs - z * sn, x * sn + z * cs]; };
    const inside = (p: P2, more: number) => { const [x, z] = local(p); return Math.min(w / 2 + more - Math.abs(x), l / 2 + more - Math.abs(z)); };
    // Who begins or ends in there belongs there: behind a counter, on a step.
    if (inside(a, own) > 0 || inside(b, own) > 0) continue;
    for (let i = 1; i < n; i++) {
      const deep = inside(way[i].p, own);
      if (deep <= 0.02) continue;
      const dir = dirAt(i);
      const p = way[i].p;
      const sides = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P2[]).map(([u, v]) => { const [x, z] = [u * (w / 2 + own), v * (l / 2 + own)]; const [dx, dz] = [k.at[0] + x * cs + z * sn - p[0], k.at[2] - x * sn + z * cs - p[1]]; return dx * -Math.cos(dir) + dz * Math.sin(dir); });
      take({ who: k, f: way[i].f, at: p, dir, deep, right: Math.max(...sides), left: Math.min(...sides) });
    }
  }
  return worst;
}
/** The point beside a clash that is free: on its right (1) or left (-1). */
export const beside = (k: Clash, side: number, more = 1): P2 => { const off = (side > 0 ? k.right : k.left) * more; return [k.at[0] - Math.cos(k.dir) * off, k.at[1] + Math.sin(k.dir) * off]; };
/** How much a way turns in all, in radians: of two ways round somebody the one with the softer curve looks right. */
function bends(g: Going): number { let [sum, was] = [0, NaN]; for (let i = 1; i <= 24; i++) { const [p, q] = [g.at(g.from + ((g.until - g.from) * (i - 1)) / 24), g.at(g.from + ((g.until - g.from) * i) / 24)]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.01) continue; const d = Math.atan2(q[0] - p[0], q[1] - p[1]); if (!Number.isNaN(was)) sum += Math.abs(wrapPi(d - was)); was = d; } return sum; }
/** More of a detour than this is no detour any more: then the maker has to say the way. */
const MOST = 1.7;

/**
 * Finds a way that is free. `make` builds the way through some points between start and end; points are put in or moved until nobody is met.
 * `via`: the points the maker gave, the last one is the goal and stays. Gives back the points, or null when the first way is free already.
 */
export function round(me: Being, c: Company, via: P2[], make: (points: P2[]) => Going, skip: readonly unknown[] = []): P2[] | null {
  const first = clash(me, c, make(via), skip);
  if (!first) return null;
  let best: { points: P2[]; cost: number } = { points: via, cost: first.deep * 10 };
  const start = make(via).at(-1e9);
  const order = (points: P2[], p: P2): number => {
    // Between which two points it lies.
    let [at, least] = [0, Infinity];
    let a = start;
    points.forEach((b, i) => { const [dx, dz] = [b[0] - a[0], b[1] - a[1]]; const u = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / Math.max(1e-9, dx * dx + dz * dz), 0, 1); const d = Math.hypot(a[0] + dx * u - p[0], a[1] + dz * u - p[1]); if (d < least - 1e-6) [at, least] = [i, d]; a = b; });
    return at;
  };
  const go = (points: P2[], k: Clash, moved: number, deep: number): void => {
    for (const side of Math.abs(k.right) <= Math.abs(k.left) ? [1, -1] : [-1, 1]) {
      const off = Math.abs(side > 0 ? k.right : k.left);
      if (off > MOST || moved + off >= best.cost) continue;
      const p = beside(k, side, 1.04);
      const next = [...points];
      const near = next.findIndex((q, i) => i < next.length - 1 && Math.hypot(q[0] - k.at[0], q[1] - k.at[1]) < 0.45);
      if (near >= 0) next[near] = p; else next.splice(order(points, k.at), 0, p);
      const again = clash(me, c, make(next), skip);
      const cost = moved + off + 0.25 * bends(make(next)) + (again ? again.deep * 10 : 0);
      if (cost < best.cost) best = { points: next, cost };
      if (again && deep < 4) go(next, again, moved + off, deep + 1);
    }
  };
  go(via, first, 0, 0);
  return best.points === via ? null : best.points;
}

/** A goal that lies inside somebody moves out of them, to where the two just do not touch. The same goal when there is room. */
export function freeGoal(me: Being, c: Company, from: P2, goal: P2, t: number, skip: readonly unknown[] = []): P2 {
  let [x, z] = goal;
  for (let n = 0; n < 4; n++) {
    let moved = false;
    for (const o of c.beings) {
      if (!counts(me, o, t, me.rootAt(t)[1], skip)) continue;
      const q = o.rootAt(t);
      let [dx, dz] = [x - q[0], z - q[2]];
      let d = Math.hypot(dx, dz);
      const dir = Math.atan2(x - from[0], z - from[1]);
      const need = touching(me, dir, o, t, d < 0.02 ? dir : Math.atan2(-dx, -dz));
      if (d >= need * 0.8) continue;
      // Right in the middle of them: back to where they came from.
      if (d < 0.05) [dx, dz, d] = [from[0] - q[0], from[1] - q[2], Math.max(1e-6, Math.hypot(from[0] - q[0], from[1] - q[2]))];
      [x, z] = [q[0] + (dx / d) * (need + 0.03), q[2] + (dz / d) * (need + 0.03)];
      moved = true;
    }
    if (!moved) break;
  }
  return [x, z];
}

/** A soft curve through points, walked at an even pace. The same as `wayOf` of actor.ts gives for corners. */
export interface Curve { length: number; at: (d: number) => Vec3; dir: (d: number) => number; part: (d: number) => [Vec3, Vec3[]]; line: P2[] }
export function curveOf(points: P2[]): Curve {
  const n = points.length;
  // Tangents of a Catmull-Rom curve by distance: no loops, however uneven the points lie. Straight off at the start and straight in at the end.
  const len = points.slice(1).map((p, i) => Math.max(1e-6, Math.hypot(p[0] - points[i][0], p[1] - points[i][1])));
  const slope = points.map((p, i): P2 => {
    if (n < 3) return [(points[n - 1][0] - points[0][0]) / len[0], (points[n - 1][1] - points[0][1]) / len[0]];
    if (i === 0 || i === n - 1) { const [a, b] = [points[0], points[n - 1]]; const l = Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1])); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
    const [a, b] = [len[i - 1], len[i]];
    return [0, 1].map((k) => (((p[k] - points[i - 1][k]) / a) * b + ((points[i + 1][k] - p[k]) / b) * a) / (a + b)) as P2;
  });
  const line: P2[] = [points[0]];
  for (let i = 0; i < n - 1; i++) { const m = Math.max(2, Math.ceil(len[i] / 0.06)); for (let j = 1; j <= m; j++) { const u = j / m; const [u2, u3] = [u * u, u * u * u]; line.push([0, 1].map((k) => (2 * u3 - 3 * u2 + 1) * points[i][k] + (u3 - 2 * u2 + u) * len[i] * slope[i][k] + (3 * u2 - 2 * u3) * points[i + 1][k] + (u3 - u2) * len[i] * slope[i + 1][k]) as P2); } }
  return lineOf(line);
}
/** A line of many points as it is. */
export function lineOf(line: P2[]): Curve {
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const length = far[far.length - 1];
  const find = (d: number) => { let [lo, hi] = [0, line.length - 1]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (far[m] <= d) lo = m; else hi = m; } return lo; };
  const at = (d: number): Vec3 => { d = clamp(d, 0, length); const i = find(d); const u = clamp((d - far[i]) / Math.max(1e-9, far[i + 1] - far[i]), 0, 1); return [line[i][0] + (line[i + 1][0] - line[i][0]) * u, 0, line[i][1] + (line[i + 1][1] - line[i][1]) * u]; };
  return {
    length, at, line,
    dir: (d) => { const [p, q] = [at(Math.max(0, d - 0.05)), at(Math.min(length, d + 0.05))]; return Math.atan2(q[0] - p[0], q[2] - p[2]); },
    part: (d) => { const i = find(d); const end = at(d); return [end, line.slice(1, i + 1).map(([x, z]): Vec3 => [x, 0, z])]; },
  };
}
