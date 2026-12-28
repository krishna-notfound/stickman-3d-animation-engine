/**
 * The room somebody has inside something: a cockpit, a car, a cabin. The thing gives its own parts as triangles; nobody writes a number
 * for it by hand. The head counts with everything on it: hair, hat, helmet, goggles. Only geometry, one frame at a time, and in the
 * metres of the thing. `actor.sit()` keeps legs out of a seat (seat.ts); this keeps the whole body inside.
 */
import type { Build, Pose } from './actor.ts';
import type { Look } from './draw.ts';
import { limbPath } from './bands.ts';
import { clamp, type Vec3 } from './math.ts';
import { partSculpt, wornParts } from './shape.ts';
import { buildGear, buildSkull } from './solid/head.ts';
import { dressedArt } from './wear.ts';

/** A piece of a thing: corners one after the other, and three numbers for each triangle. */
export interface Piece { name: string; pos: ArrayLike<number>; index: ArrayLike<number>; /** It gives way: a cushion, a curtain. */ soft?: boolean }
/** Points on everything solid near a seat, closer together than a bar is thick. */
export interface Room { at: Float32Array; of: Uint8Array; names: string[]; count: number; /** Metres its points may lie beside the real parts: that much more always stays free. */ rough?: number }
export interface Box { x: [number, number]; y: [number, number]; z: [number, number] }

/** What of these pieces lies in the box, as points `step` metres apart. */
export function roomOf(pieces: Piece[], box: Box, step = 0.024): Room {
  const at: number[] = []; const of: number[] = []; const names: string[] = [];
  // One number instead of a text for each cell: the same points, many times faster. A room of an own design is measured in every program anew.
  const seen = new Set<number>(); const [ox, oy, oz] = [Math.round(box.x[0] / step) - 1, Math.round(box.y[0] / step) - 1, Math.round(box.z[0] / step) - 1]; const [wy, wz] = [Math.round(box.y[1] / step) - oy + 2, Math.round(box.z[1] / step) - oz + 2];
  const put = (x: number, y: number, z: number, n: number) => { if (x < box.x[0] || x > box.x[1] || y < box.y[0] || y > box.y[1] || z < box.z[0] || z > box.z[1]) return; const key = (((Math.round(x / step) - ox) * wy + Math.round(y / step) - oy) * wz + Math.round(z / step) - oz) * 256 + n; if (seen.has(key)) return; seen.add(key); at.push(x, y, z); of.push(n); };
  for (const p of pieces) {
    let n = names.indexOf(p.name); if (n < 0) n = names.push(p.name) - 1;
    for (let i = 0; i < p.index.length; i += 3) {
      const [a, b, c] = [p.index[i] * 3, p.index[i + 1] * 3, p.index[i + 2] * 3]; const q = (k: number, j: number) => p.pos[k + j];
      if ([0, 1, 2].some((j) => { const [lo, hi] = [box.x, box.y, box.z][j]; return Math.max(q(a, j), q(b, j), q(c, j)) < lo || Math.min(q(a, j), q(b, j), q(c, j)) > hi; })) continue;
      const long = (k: number, l: number) => Math.hypot(q(k, 0) - q(l, 0), q(k, 1) - q(l, 1), q(k, 2) - q(l, 2)); const m = Math.max(1, Math.ceil(Math.max(long(a, b), long(b, c), long(a, c)) / step));
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [p.pos[a], p.pos[a + 1], p.pos[a + 2], p.pos[b], p.pos[b + 1], p.pos[b + 2], p.pos[c], p.pos[c + 1], p.pos[c + 2]];
      for (let u = 0; u <= m; u++) {
        const r = u / m; let v0 = 0, v1 = m - u;
        // Only the part of this row that crosses the box, and one point more at both ends: a long wall has a million points elsewhere.
        const row = (p0: number, p1: number, p2: number, lo: number, hi: number) => { const at0 = p0 * (1 - r) + p1 * r, by = (p2 - p0) / m; if (Math.abs(by) < 1e-12) { if (at0 < lo - 1e-6 || at0 > hi + 1e-6) v1 = -1; return; } const [e, f] = by > 0 ? [(lo - at0) / by, (hi - at0) / by] : [(hi - at0) / by, (lo - at0) / by]; v0 = Math.max(v0, Math.floor(e) - 1); v1 = Math.min(v1, Math.ceil(f) + 1); };
        row(ax, bx, cx, box.x[0], box.x[1]); row(ay, by, cy, box.y[0], box.y[1]); row(az, bz, cz, box.z[0], box.z[1]);
        for (let v = v0; v <= v1; v++) { const s = v / m; const t = 1 - r - s; put(ax * t + bx * r + cx * s, ay * t + by * r + cy * s, az * t + bz * r + cz * s, n); }
      }
    }
  }
  return { at: Float32Array.from(at), of: Uint8Array.from(of), names, count: of.length };
}

// ---------------------------------------------------------------- the outline of a head

const AZ = 48; const EL = 24;
export interface Outline { r: Float32Array; most: number }
const outlines = new WeakMap<object, Map<string, Outline>>();
/** How far a head reaches in every direction from its middle, with hair, hat, helmet and glasses. */
export function headOutline(look: Look, b: Build): Outline {
  const key = [b.head, b.headWide, b.headTall, b.headSquare].join(); let m = outlines.get(look); if (!m) outlines.set(look, (m = new Map())); let o = m.get(key); if (o) return o;
  const r = new Float32Array(AZ * EL); const art = dressedArt(look);
  const lists: ArrayLike<number>[] = [buildSkull(b) as unknown, buildGear(look, b, art, 0) as unknown].flatMap((s) => (s ? [(s as { getAttribute: (n: string) => { array: ArrayLike<number> } }).getAttribute('position').array] : []));
  for (const w of wornParts(look, b)) if (w.on === 'head') { const s = partSculpt(w, b); if (s) lists.push(s.mesh().pos); }
  for (const l of lists) for (let i = 0; i < l.length; i += 3) { const [x, y, z] = [l[i], l[i + 1], l[i + 2]]; const d = Math.hypot(x, y, z); if (d < 1e-6) continue; const u = ((Math.atan2(x, z) / (Math.PI * 2) + 1) % 1) * AZ; const v = clamp((Math.asin(clamp(y / d, -1, 1)) / Math.PI + 0.5) * EL, 0, EL - 1e-6);
    // A corner speaks for its neighbours too: between two corners there is a surface.
    for (const du of [0, 1]) for (const dv of [0, 1]) { const k = ((Math.floor(u - 0.5) + du + AZ) % AZ) + AZ * clamp(Math.floor(v - 0.5) + dv, 0, EL - 1); if (d > r[k]) r[k] = d; } }
  let most = 0; for (const v of r) most = Math.max(most, v); o = { r, most }; m.set(key, o); return o;
}
const reach = (o: Outline, x: number, y: number, z: number, d: number): number => o.r[Math.min(AZ - 1, Math.floor(((Math.atan2(x, z) / (Math.PI * 2) + 1) % 1) * AZ)) + AZ * clamp(Math.floor((Math.asin(clamp(y / d, -1, 1)) / Math.PI + 0.5) * EL), 0, EL - 1)];

/** Turned as a head is drawn: up and down, then left and right, then to the shoulder. World = R * own. */
export type Turned = Pick<Pose, 'headYaw' | 'headPitch' | 'headRoll'>;
const turning = (h: Turned): number[] => { const [a, b, c, d, e, f] = [Math.cos(h.headPitch), Math.sin(h.headPitch), Math.cos(h.headYaw), Math.sin(h.headYaw), Math.cos(h.headRoll), Math.sin(h.headRoll)]; return [c * e + d * b * f, d * b * e - c * f, d * a, a * f, a * e, -b, c * b * f - d * e, d * f + c * b * e, c * a]; };

export interface Touch { /** Metres it is in; below 0 the room that is left. */ deep: number; name: string; at: Vec3 }
/** The points of a room sorted into small cubes, made once for each room: who asks about a place looks only at what lies near it. */
interface Grid { lo: Vec3; n: [number, number, number]; start: Uint32Array; list: Uint32Array }
const CUBE = 0.12; const grids = new WeakMap<Room, Grid>();
function gridOf(room: Room): Grid {
  let g = grids.get(room); if (g) return g; const P = room.at; const lo: Vec3 = [Infinity, Infinity, Infinity]; const hi: Vec3 = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < room.count * 3; i++) { const c = i % 3; if (P[i] < lo[c]) lo[c] = P[i]; if (P[i] > hi[c]) hi[c] = P[i]; }
  const n = [0, 1, 2].map((c) => (room.count ? Math.floor((hi[c] - lo[c]) / CUBE) + 1 : 1)) as Grid['n']; const cell = (i: number) => Math.floor((P[i * 3] - lo[0]) / CUBE) + n[0] * (Math.floor((P[i * 3 + 1] - lo[1]) / CUBE) + n[1] * Math.floor((P[i * 3 + 2] - lo[2]) / CUBE));
  const start = new Uint32Array(n[0] * n[1] * n[2] + 1); for (let i = 0; i < room.count; i++) start[cell(i) + 1]++; for (let i = 1; i < start.length; i++) start[i] += start[i - 1]; const at = start.slice(); const list = new Uint32Array(room.count); for (let i = 0; i < room.count; i++) list[at[cell(i)]++] = i;
  g = { lo, n, start, list }; grids.set(room, g); return g;
}
/** Calls `see` with every point that can lie within `far` of a place, and a few more. */
function around(room: Room, at: Vec3, far: number, see: (i: number) => void): void {
  if (!room.count) return; const g = gridOf(room); const [a, b] = [-far, far].map((d) => [0, 1, 2].map((c) => Math.min(g.n[c] - 1, Math.max(0, Math.floor((at[c] + d - g.lo[c]) / CUBE))))); if ([0, 1, 2].some((c) => at[c] + far < g.lo[c] || at[c] - far > g.lo[c] + g.n[c] * CUBE)) return;
  for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) { const row = g.n[0] * (y + g.n[1] * z); for (let k = g.start[row + a[0]]; k < g.start[row + b[0] + 1]; k++) see(g.list[k]); }
}
/** How deep something is in a head, or how much room is left around it. Of two equally deep places the first in the room counts. */
export function headIn(room: Room, o: Outline, at: Vec3, h: Turned, far = 0.12): Touch {
  const R = turning(h); let [best, who] = [-far, -1]; const lim = o.most + far; const P = room.at;
  around(room, at, lim, (i) => {
    const [x, y, z] = [P[i * 3] - at[0], P[i * 3 + 1] - at[1], P[i * 3 + 2] - at[2]]; const d2 = x * x + y * y + z * z; if (d2 > lim * lim) return; const d = Math.sqrt(d2) || 1e-6; if (o.most - d < best) return;
    const deep = reach(o, R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z, d) - d; if (deep > best || (deep === best && who >= 0 && i < who)) { best = deep; who = i; }
  });
  return who < 0 ? { deep: -far, name: '', at } : { deep: best, name: room.names[room.of[who]], at: [P[who * 3], P[who * 3 + 1], P[who * 3 + 2]] };
}
/** The rest of a body as balls along its limbs: name, middle, radius. */
export function bodyBalls(p: Pose): { part: string; at: Vec3; r: number }[] {
  const b = p.build; const out: { part: string; at: Vec3; r: number }[] = []; const put = (part: string, l: Vec3[], r: number) => l.forEach((at) => out.push({ part, at, r }));
  for (const [arm, side] of [[p.armL, 'left'], [p.armR, 'right']] as const) { const path = limbPath(arm, 14); put(`the ${side} elbow`, path.slice(4, 12), 0.027); put(`the ${side} hand`, [arm.end], 0.04); }
  for (const [leg, foot, side] of [[p.legL, p.footL, 'left'], [p.legR, p.footR, 'right']] as const) { const path = limbPath(leg, 14); put(`the ${side} knee`, path.slice(4, 11), 0.03); put(`the ${side} foot`, [foot.toe], 0.03); }
  for (const k of [0.75, 0.92]) out.push({ part: 'the shoulders', at: p.hips.map((v, i) => v + (p.torsoTop[i] - v) * k) as Vec3, r: b.chest });
  return out;
}
/** The same for a ball. What is further away than `far` is not looked for: then `deep` is -far. */
export function ballIn(room: Room, at: Vec3, r: number, not?: (name: string) => boolean, far = 1): Touch {
  let [best, who] = [-far, -1]; const P = room.at; const skip = not ? room.names.map((n) => Boolean(not(n))) : null;
  around(room, at, r + far, (i) => { if (skip?.[room.of[i]]) return; const deep = r - Math.hypot(P[i * 3] - at[0], P[i * 3 + 1] - at[1], P[i * 3 + 2] - at[2]); if (deep > best || (deep === best && who >= 0 && i < who)) { best = deep; who = i; } });
  return who < 0 ? { deep: -far, name: '', at } : { deep: best, name: room.names[room.of[who]], at: [P[who * 3], P[who * 3 + 1], P[who * 3 + 2]] };
}

/** The part of a room around a place, so that it is quick to ask again and again. */
export function near(room: Room, at: Vec3, far: number): Room { const [p, of]: [number[], number[]] = [[], []]; for (let i = 0; i < room.count; i++) { const [x, y, z] = [room.at[i * 3], room.at[i * 3 + 1], room.at[i * 3 + 2]]; if (Math.hypot(x - at[0], y - at[1], z - at[2]) <= far) { p.push(x, y, z); of.push(room.of[i]); } } return { at: Float32Array.from(p), of: Uint8Array.from(of), names: room.names, count: of.length }; }

// ---------------------------------------------------------------- staying inside

/** Metres that always stay between a head and what is around it. */
export const SPARE = 0.012;
/** What moves when somebody is thrown: kept from before, so that the way there can be shortened. */
export interface Stood { headCenter: Vec3; torsoTop: Vec3; hips: Vec3; arms: Vec3[] }
export const stoodAt = (p: Pose): Stood => ({ headCenter: [...p.headCenter], torsoTop: [...p.torsoTop], hips: [...p.hips], arms: [p.armL, p.armR].flatMap((l) => [[...l.a], [...l.mid], [...l.end]] as Vec3[]) });
const between = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** How far somebody who does not fit bends: down, and to the front, for the head. The trunk goes half of the way. */
export interface Bow { down: number; ahead: number }
/** Bends a body that is too tall for its place, in the metres of the thing, nose to +x. */
export function bowed(p: Pose, b: Bow, dir: Vec3): void { if (!b.down && !b.ahead) return; const d: Vec3 = [dir[0] * b.ahead, -b.down, dir[2] * b.ahead]; const go = (v: Vec3, k: number): Vec3 => between(v, [v[0] + d[0], v[1] + d[1], v[2] + d[2]], k); p.headCenter = go(p.headCenter, 1); p.torsoTop = go(p.torsoTop, 0.7); for (const l of [p.armL, p.armR]) { l.a = go(l.a, 0.7); l.mid = go(l.mid, 0.35); } }
/** The smallest bow with which a head has room, or null. */
export function bowFor(room: Room, o: Outline, at: Vec3, h: Turned, dir: Vec3): { bow: Bow; left: number } {
  const want = SPARE * 2 + (room.rough ?? 0);
  let best = { bow: { down: 0, ahead: 0 }, left: -headIn(room, o, at, h).deep }; if (best.left >= want) return best;
  for (const down of [0, 0.03, 0.06, 0.09, 0.12]) for (const ahead of [0, 0.03, 0.06, 0.09]) { const left = -headIn(room, o, [at[0] + dir[0] * ahead, at[1] - down, at[2] + dir[2] * ahead], h).deep; if (left >= want) return { bow: { down, ahead }, left }; if (left > best.left + 0.004) best = { bow: { down, ahead }, left }; }
  return best;
}
/**
 * Takes back as much of a movement as is needed, so that the head stops softly before the roof, the glass or a bar. `was` is where the
 * body would sit without being thrown. What it answers is how much of the movement was left, 0 to 1.
 */
export function heldInside(p: Pose, was: Stood, room: Room, o: Outline): number {
  const spare = SPARE + (room.rough ?? 0);
  const way = p.headCenter.map((v, i) => v - was.headCenter[i]) as Vec3; const long = Math.hypot(...way); const at = (s: number): Vec3 => was.headCenter.map((v, i) => v + way[i] * s) as Vec3; // Shoulders and elbows count too. What touches a cushion while it sits still may go on touching it.
  const ends = [[0, 0], [3, 1]].map(([i, n]) => ({ from: was.arms[i], to: (n ? p.armR : p.armL).a, mid: was.arms[i + 1], bent: (n ? p.armR : p.armL).mid })); const trunk = (s: number, u: number): Vec3 => between(between(was.hips, p.hips, s), between(was.torsoTop, p.torsoTop, s), u); const balls = (s: number): number[] => [...[0.75, 0.92].map((u) => ballIn(room, trunk(s, u), p.build.chest, undefined, 0.01).deep), ...ends.flatMap((e) => [ballIn(room, between(e.from, e.to, s), 0.05, undefined, 0.01).deep, ballIn(room, between(e.mid, e.bent, s), 0.03, undefined, 0.01).deep])]; let rest: number[] = [];
  // The same question is asked up to 18 times along one short way: only the points near that way are looked at, and one that is too near is enough.
  const lim = o.most + spare * 2; const R = turning(p); const P = room.at; const beside: number[] = [];
  const free = (s: number): boolean => {
    const c = at(s);
    for (const i of beside) { const [x, y, z] = [P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]]; const d2 = x * x + y * y + z * z; if (d2 > lim * lim) continue; const d = Math.sqrt(d2) || 1e-6; if (o.most - d <= -spare) continue; if (reach(o, R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z, d) - d > -spare) return false; }
    return balls(s).every((d, i) => d <= rest[i]);
  };
  let k = 1;
  if (long > 1e-4) {
    rest = balls(0).map((d) => Math.max(0, d) + 0.004); const wide = lim + long * 3 + 1e-6; const w = was.headCenter; around(room, w, wide, (i) => { const [x, y, z] = [P[i * 3] - w[0], P[i * 3 + 1] - w[1], P[i * 3 + 2] - w[2]]; if (x * x + y * y + z * z <= wide * wide) beside.push(i); });
    // How far it could go, up to three times as far as asked. Softly: it slows down before it arrives.
    let [lo, hi] = [0, 3]; let shut = false; for (let s = 0.25; s <= 3; s += 0.25) if (!free(s)) { hi = s; shut = true; break; } else lo = s; if (shut) for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (free(m)) lo = m; else hi = m; } k = shut ? lo * Math.tanh(1 / Math.max(0.02, lo)) : 1; }
  const put = (v: Vec3, to: Vec3) => between(v, to, k); const A = was.arms; p.headCenter = at(k); p.torsoTop = put(was.torsoTop, p.torsoTop); p.hips = put(was.hips, p.hips); [p.armL, p.armR].forEach((l, i) => { l.a = put(A[i * 3], l.a); l.mid = put(A[i * 3 + 1], l.mid); l.end = put(A[i * 3 + 2], l.end); });
  // A turned head with a wide hat may touch where the straight one did not: it goes away from what touches it, a hand's breadth at most: nobody is pushed out through a wall. Who does not fit is told (`insideOf`).
  let gone = 0; for (let i = 0; i < 8 && gone < 0.05; i++) { const t = headIn(room, o, p.headCenter, p, spare * 2); const over = Math.min(t.deep + spare, 0.05 - gone); if (t.deep + spare <= 0) break; gone += over; const d = p.headCenter.map((v, c) => v - t.at[c]) as Vec3; const l = Math.hypot(...d) || 1; const go = (v: Vec3, s: number): Vec3 => [v[0] + (d[0] / l) * over * s, v[1] + (d[1] / l) * over * s, v[2] + (d[2] / l) * over * s]; p.headCenter = go(p.headCenter, 1.05); p.torsoTop = go(p.torsoTop, 0.6); for (const arm of [p.armL, p.armR]) arm.a = go(arm.a, 0.6); }
  return k;
}

// ---------------------------------------------------------------- looking at a face

/** Eyes, nose and mouth of a head that looks along `dir`, and a little around them. */
const facePoints = (b: Build, at: Vec3, dir: Vec3): Vec3[] => { const R = b.head; const side: Vec3 = [dir[2], 0, -dir[0]]; return ([[0.42, 0.1], [-0.42, 0.1], [0, -0.12], [0, -0.42], [0.26, -0.42], [-0.26, -0.42], [0.42, -0.12], [-0.42, -0.12], /* from here on only for the edge of a glass: chin, forehead, cheeks */ [0, -0.86], [0, 0.62], [0.72, -0.35], [-0.72, -0.35], [0.7, 0.3], [-0.7, 0.3]] as const).map(([x, y]) => { const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)); return at.map((v, i) => v + (dir[i] * z + side[i] * x + (i === 1 ? y : 0)) * R) as Vec3; }); };
/** How much crosses the face, seen from a place: points of bars, frames and boards before eyes, nose or mouth; and those of glass. */
export function crossing(room: Room, from: Vec3, face: Vec3[], wide = 0.03): { solid: number; glass: number; /** The glass covers a part of the face only: its edge runs over it. */ edge: boolean; near: number } {
  let [solid, glass, close] = [0, 0, 9]; const behind = new Set<number>(); const clear = room.names.map((n) => /glass/.test(n)); const lines = face.map((q) => { const d = [q[0] - from[0], q[1] - from[1], q[2] - from[2]]; const l = Math.hypot(...d); return { d: d.map((v) => v / l), l }; });
  for (let i = 0; i < room.count; i++) { const v = [room.at[i * 3] - from[0], room.at[i * 3 + 1] - from[1], room.at[i * 3 + 2] - from[2]]; const g = clear[room.of[i]]; const h = Math.hypot(v[0], v[1], v[2]); if (h < close) close = h; if (h > 2) continue; for (const [n, { d, l }] of lines.entries()) { if (n > 7 && !g) break; const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (t < 0.02 || t > l - 0.02) continue; if (Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) < (g ? 0.024 : wide)) { if (g) { glass++; behind.add(n); } else { solid++; break; } } } }
  return { solid, glass, edge: behind.size > 0 && behind.size < face.length, near: close };
}
/**
 * Where a camera stands inside, so that no bar, frame or edge crosses eyes, nose or mouth: metres from the middle of the head. `heads` are
 * places where the head is during the shot. Whole glass alone is no reason to go nearer, it is left out before a face; a nearer camera cuts the head. `clear` false: there is no such place, then the bars are left out for this shot. `glass`: one looks through it, and its shine would lie on the face.
 */
export function faceSpot(room: Room, b: Build, heads: Vec3[], dir: Vec3, o: { size?: number; side?: 1 | -1 } = {}): { from: Vec3; clear: boolean; glass: boolean } {
  const small = near(room, heads[0], 2.1); const side = o.side ?? 1; const out: Vec3 = [-dir[2], 0, dir[0]]; const faces = heads.map((h) => facePoints(b, h, dir)); let best: { from: Vec3; cost: number; solid: number; glass: boolean } | null = null; const n = o.size ?? 1;
  for (const [i, far] of [1.02, 0.92, 1.14, 0.82, 0.7, 0.6].entries()) for (const [j, turn] of [0.25, 0.1, 0.42, -0.1, 0.62, -0.3, 0.85].entries()) for (const [k, up] of [0.16, 0.28, 0.05, 0.4, -0.08, 0.6, 0.85].entries()) {
    const f = far * n; const from: Vec3 = [dir[0] * Math.cos(turn) * f + out[0] * Math.sin(turn) * side * f, up * f, dir[2] * Math.cos(turn) * f + out[2] * Math.sin(turn) * side * f]; let [solid, glass, close, edge] = [0, 0, 9, 0]; heads.forEach((h, q) => { const c = crossing(small, [h[0] + from[0], h[1] + from[1], h[2] + from[2]], faces[q]); solid += c.solid; glass += c.glass; edge += c.edge ? 1 : 0; close = Math.min(close, c.near); });
    const cost = (solid ? 100 + solid : 0) + (edge ? 4 : glass ? 0.3 : 0) + (close < 0.1 ? 40 : 0) + [0, 0.4, 0.8, 1.4, 12, 20][i] + j * 0.5 + k * 0.4; if (!best || cost < best.cost) best = { from, cost, solid: solid + (close < 0.05 ? 1 : 0), glass: glass > 0 };
  }
  return { from: best!.from, clear: best!.solid === 0, glass: best!.glass };
}
/** Who sits in what: known to cameras and checks. */
export interface Aboard { room: Room; /** From the world into the metres of the thing. */ into: (p: Vec3, f: number) => Vec3; on: (f: number) => boolean; leans: (f: number) => boolean }
const aboardOf = new WeakMap<object, Aboard>();
export const sitsIn = (who: object, a?: Aboard): Aboard | undefined => { if (a) aboardOf.set(who, a); return aboardOf.get(who); };
/** A room with flat walls for a vehicle of your own: from its lowest, hindmost, left corner to its highest, foremost, right one, inside measures. */
export function cabin(from: Vec3, to: Vec3): Room {
  const pos: number[] = []; const index: number[] = []; const lo = from.map((v, i) => Math.min(v, to[i])); const hi = from.map((v, i) => Math.max(v, to[i])); const corner = (n: number): Vec3 => [n & 1 ? hi[0] : lo[0], n & 2 ? hi[1] : lo[1], n & 4 ? hi[2] : lo[2]];
  for (const [a, b, c, d] of [[2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) { const k = pos.length / 3; for (const n of [a, b, c, d]) pos.push(...corner(n)); index.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  return roomOf([{ name: 'a wall or the roof', pos, index }], { x: [lo[0], hi[0]], y: [lo[1], hi[1]], z: [lo[2], hi[2]] });
}
