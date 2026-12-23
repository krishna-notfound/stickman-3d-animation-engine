/**
 * Lying in or on something, and the blanket over it. Pure functions of sizes and points: `actor.lieOn()` and
 * `actor.blanket()` use them, `Bedding.tsx` draws what they return.
 */
import type { Build, Pose } from './actor.ts';
import { add, clamp, dist, dot, forwardOf, lerp, lerp3, mul, norm, ramp, rightOf, seeded, sub, wrapPi, type Vec3 } from './math.ts';

/** Something long enough to lie on, in world points. */
export interface Berth {
  /** The end for the head, on the upper side of the mattress. */
  head: Vec3;
  /** The end for the feet, on the upper side of the mattress. */
  foot: Vec3;
  width: number;
  /** Where the back of the head rests. Leave out when there is no pillow. */
  pillow?: Vec3;
  /** How far the back part is raised, in radians. */
  rise?: number;
  /** No pillow at either end, so the head may lie left or right. */
  either?: boolean;
  /** A leg that is held up hangs in a sling. Otherwise it rests on a cushion. */
  sling?: boolean;
  /** How far a blanket hangs down at the sides, in metres. */
  hang?: number;
  /** Colour of its blanket. */
  color?: string;
}
export interface LieOptions {
  /** Side of the picture where the head lies. A bed with a pillow decides that by itself. */
  head?: 'left' | 'right';
  /** One leg held up. */
  leg?: 'up';
  /** What holds that leg. Left out: a sling over a hospital bed, a cushion elsewhere. */
  hold?: 'sling' | 'cushion';
  /** A plaster cast on that leg. */
  cast?: boolean;
  /** Frame of getting up again. Left out, they stay. */
  until?: number;
  /** Direction from which the viewer sees the bed, as in FACE. The face turns there. */
  toward?: number;
}
/** Where the upper edge of a blanket is. */
export const COVERS = { off: -0.6, knees: -0.36, waist: 0.1, chest: 0.39, chin: 0.47, nose: 0.68, over: 1.02 } as const;
export type Cover = keyof typeof COVERS;

const UP: Vec3 = [0, 1, 0];
const gauss = (x: number) => Math.exp(-x * x);
/** Half the thickness of a lying body. */
export const thick = (b: Build) => Math.max(0.1, b.depth * (b.waist / 0.165) * 1.12 - 0.01);
const headR = (b: Build) => b.head * Math.max(b.headTall ?? 1, b.headWide ?? 1);

/** A body lying still: every point it needs, worked out from the bed and the size of the person. */
export interface Lying {
  /** Along the bed from the head to the feet, across it toward the viewer, and from the hips to the head. */
  D: Vec3; V: Vec3; axis: Vec3;
  /** The back lies lower than the straight line to the head on its pillow: direction of the back, and from its end to the head. */
  back: Vec3; neck: Vec3;
  hips: Vec3; head: Vec3; ankle: Record<'L' | 'R', Vec3>; toe: Record<'L' | 'R', Vec3>;
  top: number; width: number; rise: number; pillow: Vec3; footEnd: number; hang: number;
  /** Sitting on the edge, and standing beside the bed. */
  edge: Vec3; stand: Vec3; yawStand: number; yawLie: number; roll: number;
  /** Where the face looks when nothing else is asked. */
  face: Vec3; up?: 'L' | 'R'; hold?: 'sling' | 'cushion'; cast?: boolean; color: string;
}
/** Tips a flat direction over the shortest way, together with the body. */
export function tip(y: Vec3, v: Vec3): Vec3 {
  const k = 1 / Math.max(1e-4, 1 + y[1]);
  const d = y[0] * v[0] + y[2] * v[2];
  return [v[0] - k * d * y[0], -d, v[2] - k * d * y[2]];
}
/** A place on the bare floor, with the body around `at`. */
export const floorBerth = (at: Vec3, along: Vec3): Berth => ({ head: add(at, mul(along, -1)), foot: add(at, mul(along, 1.3)), width: 0.7, either: true, hang: 0 });

export function lying(b: Build, given: Berth, o: LieOptions, from: Vec3): Lying {
  const toward = o.toward ?? 0;
  const right = mul(rightOf(toward), -1);
  let bed = given;
  const flat = (v: Vec3): Vec3 => norm([v[0], 0, v[2]]);
  if (bed.either) {
    const side = dot(flat(sub(bed.head, bed.foot)), right);
    // Along the view, the feet come toward the viewer.
    const wrong = Math.abs(side) > 0.2 ? side > 0 !== (o.head === 'right') : dot(sub(bed.head, bed.foot), forwardOf(toward)) > 0;
    if (wrong) bed = { ...bed, head: bed.foot, foot: bed.head, ...(bed.pillow ? { pillow: add(add(bed.head, bed.foot), [-bed.pillow[0], bed.pillow[1] - bed.head[1] - bed.foot[1], -bed.pillow[2]]) } : {}) };
  }
  const D = flat(sub(bed.foot, bed.head));
  let V: Vec3 = [-D[2], 0, D[0]];
  const open = dot(V, forwardOf(toward));
  if (Math.abs(open) > 0.2 ? open < 0 : dot(V, sub(from, bed.head)) < 0) V = mul(V, -1);
  const r = thick(b);
  const R = headR(b);
  const rise = bed.rise ?? 0;
  const top = bed.foot[1];
  const pillow = bed.pillow ?? add(bed.head, mul(D, Math.min(R, 0.3)));
  const head = add(pillow, add(mul(UP, Math.cos(rise) * R * 0.88), mul(D, Math.sin(rise) * R * 0.88)));
  const span = b.torso + b.head * 0.84;
  const dy = clamp(head[1] - top - r, -span * 0.9, span * 0.9);
  const hips = add(add([head[0], 0, head[2]], mul(D, Math.sqrt(span * span - dy * dy))), [0, head[1] - dy, 0]);
  const axis = norm(sub(head, hips));
  const straight = add(hips, mul(axis, b.torso));
  const above = norm(sub(UP, mul(axis, axis[1])));
  const back = norm(sub(sub(straight, mul(above, rise > 0.2 ? 0.14 : 0.05)), hips));
  const neck = sub(head, add(hips, mul(back, b.torso)));
  const footEnd = dot(sub(bed.foot, hips), D);
  const yawLie = Math.atan2(D[0], D[2]);
  const mine = rightOf(yawLie);
  // The leg on the side of the viewer is the one that is held up: nothing hides it.
  const near: 'L' | 'R' = dot(mine, V) > 0 ? 'R' : 'L';
  const up = o.leg === 'up' || o.cast ? near : undefined;
  const lift = o.leg === 'up' ? ((o.hold ?? (bed.sling ? 'sling' : 'cushion')) === 'sling' ? 0.62 : 0.4) : 0;
  const ankle = {} as Lying['ankle'];
  const toe = {} as Lying['toe'];
  for (const s of ['L', 'R'] as const) {
    const out = mul(mine, s === 'R' ? 1 : -1);
    const a = s === up ? lift : 0;
    const hip = add(hips, mul(out, b.waist * 0.45));
    const long = b.leg * 1.97;
    if (a) {
      ankle[s] = add(hip, add(mul(D, Math.cos(a) * long), [0, Math.sin(a) * long, 0]));
      toe[s] = add(ankle[s], add(mul(UP, Math.cos(a) * b.foot), mul(D, -Math.sin(a) * b.foot * 0.8)));
    } else {
      const at = add(hip, add(mul(D, Math.min(long, Math.max(0.2, footEnd - 0.05))), mul(out, 0.02)));
      ankle[s] = [at[0], top + 0.035, at[2]];
      toe[s] = add(ankle[s], norm3(add(mul(UP, 0.95), add(mul(D, 0.22), mul(out, 0.22))), b.foot));
    }
  }
  const beside = (by: number): Vec3 => { const p = add(hips, mul(V, by)); return [p[0], 0, p[2]]; };
  const edge = beside(bed.width / 2 - 0.1);
  const roll = 0.35 * (dot(mine, V) > 0 ? -1 : 1);
  return {
    D, V, axis, back, neck, hips, head, ankle, toe, top, width: bed.width, rise, pillow, footEnd, hang: bed.hang ?? 0.16, roll,
    edge: [edge[0], top + r, edge[2]], stand: beside(bed.width / 2 + 0.2), yawStand: Math.atan2(V[0], V[2]), yawLie,
    face: norm(add(mul(forwardOf(toward), 0.86), [0, 0.42, 0])),
    ...(up ? { up } : {}), ...(o.leg === 'up' ? { hold: o.hold ?? (bed.sling ? 'sling' : 'cushion') } : {}), ...(o.cast ? { cast: true } : {}), color: bed.color ?? '#5b7fb8',
  };
}
const norm3 = (v: Vec3, l: number): Vec3 => mul(norm(v), l);

/** How far somebody has come: 0 stands beside the bed, then sits on its edge, 1 lies. */
export const sitting = (p: number) => ramp(p, 0, 0.42);
export const settled = (p: number) => ramp(p, 0.4, 1);
/** A foot on its way from the floor onto the bed: first up, then in. */
export function footOnBed(l: Lying, s: 'L' | 'R', from: { ankle: Vec3; toe: Vec3 }, p: number, long: number): { ankle: Vec3; toe: Vec3 } {
  const w = settled(p);
  const [high, over] = [ramp(w, 0, 0.62), ramp(w, 0.12, 1)];
  const [a, b] = [from.ankle, l.ankle[s]];
  const ankle: Vec3 = [lerp(a[0], b[0], over), lerp(a[1], b[1], high) + 0.12 * Math.sin(Math.PI * w), lerp(a[2], b[2], over)];
  return { ankle, toe: add(ankle, norm3(lerp3(sub(from.toe, a), sub(l.toe[s], b), high), long)) };
}
export const bedYaw = (l: Lying, p: number) => l.yawStand + wrapPi(l.yawLie - l.yawStand) * settled(p);

// ---------------------------------------------------------------- a head in any position

/** Where a face looks and where the top of the head points. */
export interface HeadFrame { F: Vec3; U: Vec3 }
/** From the three angles of a pose (turn, then nod, then roll). */
export function headFrame(yaw: number, pitch: number, roll: number): HeadFrame {
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)];
  return { F: [sy * cp, -sp, cy * cp], U: [-cy * sr + sy * cr * sp, cr * cp, sy * sr + cy * cr * sp] };
}
export function headAngles({ F, U }: HeadFrame): { yaw: number; pitch: number; roll: number } {
  const yaw = Math.atan2(F[0], F[2]);
  const pitch = -Math.asin(clamp(F[1], -1, 1));
  const x = U[0] * Math.cos(yaw) - U[2] * Math.sin(yaw);
  const z = U[0] * Math.sin(yaw) + U[2] * Math.cos(yaw);
  return { yaw, pitch, roll: Math.atan2(-x, U[1] * Math.cos(pitch) + z * Math.sin(pitch)) };
}
/** Right angles again, giving way half and half when the face wants to look along the body. */
export function squared(F: Vec3, U: Vec3, give = 0.35): HeadFrame {
  const f = norm(sub(F, mul(U, dot(F, U) * give)));
  return { F: f, U: norm(sub(U, mul(f, dot(U, f)))) };
}
export const mixHeads = (a: HeadFrame, b: HeadFrame, w: number): HeadFrame => squared(lerp3(a.F, b.F, w), lerp3(a.U, b.U, w), 0);
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const sideOfHead = (h: HeadFrame) => cross(h.U, h.F);
/** The head turned, nodded and rolled as its owner feels it. */
export function turned(h: HeadFrame, yaw: number, pitch: number, roll: number): HeadFrame {
  let { F, U } = h;
  const X = cross(U, F);
  F = add(mul(F, Math.cos(yaw)), mul(X, Math.sin(yaw)));
  const X2 = cross(U, F);
  [F, U] = [sub(mul(F, Math.cos(pitch)), mul(U, Math.sin(pitch))), add(mul(U, Math.cos(pitch)), mul(F, Math.sin(pitch)))];
  return { F, U: sub(mul(U, Math.cos(roll)), mul(X2, Math.sin(roll))) };
}
/** A direction at most `most` radians away from `home`. */
export function within(home: Vec3, d: Vec3, most: number): Vec3 {
  const a = Math.acos(clamp(dot(home, d), -1, 1));
  return a <= most ? d : norm(add(mul(home, Math.sin(a - most)), mul(d, Math.sin(most))));
}
/** The same head as somebody sees it who looks from `view`: turned, nodded, and tipped in the picture. */
export function headSeen(yaw: number, pitch: number, roll: number, view: number): { turn: number; nod: number; tip: number } {
  const { F, U } = headFrame(yaw - view, pitch, roll);
  const X = cross(U, F);
  return { turn: Math.atan2(-X[2], F[2] < 0 ? -Math.hypot(U[2], F[2]) : Math.hypot(U[2], F[2])), nod: F[2] < 0 ? Math.atan2(-U[2], -F[2]) : Math.atan2(U[2], F[2]), tip: F[2] < 0 ? Math.atan2(-X[1], -X[0]) : Math.atan2(X[1], X[0]) };
}

// ---------------------------------------------------------------- the blanket

export interface Sheet {
  pos: Float32Array; color: Float32Array; idx: number[]; rows: number; cols: number;
  /** Whether a piece lies in front of the body for somebody who looks from direction `n`. */
  core: Vec3[];
}
export interface Blanket { color: string; edge: number; /** The head is wholly under it. */ hides: boolean; /** Arms under it. 'fist': the arm is under it and the hand holds its edge. */ under: { L: boolean | 'fist'; R: boolean | 'fist' }; sheet: Sheet }

/** Distances from the upper edge at which the cloth has a row: a turned-down band, then two woven stripes, then even steps. */
const NEAR_EDGE = [0, 0.004, 0.03, 0.06, 0.09, 0.105, 0.108, 0.135, 0.15, 0.153, 0.172, 0.175, 0.195, 0.198, 0.206, 0.209];
const EVEN = 34;
const COLS = 40;
const BAND = 0.107;
const shade = (hex: string, k: number): Vec3 => {
  const n = parseInt(hex.slice(1).length === 3 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), 16);
  // Colours of a vertex are linear.
  return [16, 8, 0].map((s) => (((n >> s) & 255) / 255) ** 2.2 * k) as Vec3;
};
/** Soft folds that belong to the cloth: they travel with its edge. */
function folds(seed: number) {
  const r = seeded(seed * 131 + 7);
  const p = Array.from({ length: 5 }, () => r() * 6.283);
  return (m: number, q: number) => 0.42 * Math.sin(m * 15 + q * 10 + p[0]) + 0.3 * Math.sin(q * 27 - m * 7 + p[1]) + 0.28 * Math.sin(m * 36 + q * 13 + 1.4 * Math.sin(q * 9 + p[4]) + p[2]);
}
function build(edge: number, start: number, color: string, at: (s: number, m: number, k: number, first: boolean) => { p: Vec3; light: number }, core: (s: number) => Vec3): Sheet {
  const long = Math.max(0.12, edge - start);
  const ms = NEAR_EDGE.filter((m) => m < long * 0.8);
  const last = ms[ms.length - 1];
  for (let i = 1; i <= EVEN; i++) ms.push(last + ((long - last) * i) / EVEN);
  const pos: number[] = [];
  const col: number[] = [];
  const mid: Vec3[] = [];
  for (const [i, m] of ms.entries()) {
    mid.push(core(edge - m));
    for (let j = 0; j <= COLS; j++) {
      const { p, light } = at(edge - m, m, (j / COLS) * 2 - 1, i === 0);
      pos.push(...p);
      const stripe = (m > 0.151 && m < 0.1735) || (m > 0.1965 && m < 0.2075);
      col.push(...(m < BAND ? shade('#fbf6ea', light) : shade(color, light * (stripe ? 0.5 : 1))));
    }
  }
  const idx: number[] = [];
  const n = COLS + 1;
  for (let i = 0; i < ms.length - 1; i++) for (let j = 0; j < COLS; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  return { pos: new Float32Array(pos), color: new Float32Array(col), idx, rows: ms.length, cols: n, core: mid };
}

/**
 * The blanket over a lying body: a height above the mattress for every spot of the bed. It lies on what is highest, slopes
 * down beside it, and hangs over the sides. `w` 0 is the empty bed, `moving` 0 to 1 makes the folds deeper while it is pulled.
 */
export function bedSheet(b: Build, l: Lying, o: { edge: number; w: number; moving: number; seed: number; breath: number; color?: string }): Sheet & { at: (s: number, v: number) => Vec3 } {
  const [R, r] = [headR(b) * 1.1, thick(b)];
  const cos = Math.hypot(l.axis[0], l.axis[2]);
  const tan = l.back[1] / Math.max(0.2, Math.hypot(l.back[0], l.back[2]));
  const s0 = b.torso + b.head * 0.84;
  const other: 'L' | 'R' = l.up === 'L' && l.hold ? 'R' : l.up === 'R' && l.hold ? 'L' : 'L';
  const leg = l.ankle[other];
  const legLong = dot(sub(leg, l.hips), l.D);
  const legV = l.hold ? dot(sub(leg, l.hips), l.V) : 0;
  /** The thigh of a leg that is held up lifts the cloth, which ends above the knee. */
  const raised = l.up && l.hold ? sub(l.ankle[l.up], l.hips) : null;
  const lift = raised ? raised[1] / Math.max(0.1, dot(raised, l.D)) : 0;
  const knee = Math.sqrt(Math.max(0, b.leg * b.leg - (Math.hypot(legLong, l.hips[1] - leg[1]) / 2) ** 2));
  const up = dot(sub(l.pillow, l.hips), l.D);
  const slope = Math.max(Math.tan(l.rise), 0.55);
  /** Upper side of the mattress and the pillow. `u` runs from the hips to the feet. */
  const bedAt = (u: number) => Math.min(l.pillow[1], Math.max(l.top, l.pillow[1] - (u - up - 0.02) * slope));
  const along = (s: number) => (s > 0 ? -s * cos : -s);
  /** Highest thing under the cloth. */
  const raw = (s: number) => {
    const u = along(s);
    let h = bedAt(u) + 0.02;
    if (s > -0.12 && s < b.torso) h = Math.max(h, l.hips[1] + Math.max(0, s) * cos * tan + r * (1 + o.breath) + 0.045);
    if (s <= 0 && -s < legLong + 0.06) {
      const k = clamp(-s / legLong, 0, 1);
      h = Math.max(h, lerp(l.hips[1] + r * 0.85, l.top + 0.1, ramp(k, 0, 0.35)) + knee * Math.sin(Math.PI * k) + b.foot * 0.95 * gauss((-s - legLong + 0.015) / 0.075));
    }
    const q = s - s0;
    // The head lifts the cloth only where the cloth already is.
    if (Math.abs(q) < R && s < o.edge + 0.03) h = Math.max(h, l.head[1] + Math.sqrt(R * R - q * q));
    return h;
  };
  const grid = 0.03;
  const [lo, n] = [-1.4, 90];
  const tent = Array.from({ length: n }, (_, i) => raw(lo + i * grid));
  // Cloth does not follow a hollow: it spans it.
  for (let i = 1; i < n; i++) tent[i] = Math.max(tent[i], tent[i - 1] - 1.6 * grid);
  for (let i = n - 2; i >= 0; i--) tent[i] = Math.max(tent[i], tent[i + 1] - 1.6 * grid);
  const soft = tent.map((_, i) => (tent[Math.max(0, i - 1)] + 2 * tent[i] + tent[Math.min(n - 1, i + 1)]) / 4);
  const high = (s: number) => { const x = clamp((s - lo) / grid, 0, n - 1.001); const i = Math.floor(x); return lerp(soft[i], soft[i + 1], x - i); };
  const half = (s: number) => { const legs = lerp(l.hold ? 0.075 : 0.12, 0.225, ramp(s, -0.34, -0.12)); return lerp(legs, R * 0.92, ramp(s, s0 - R - 0.1, s0 - R * 0.4)); };
  const beside = (s: number) => legV * (1 - ramp(s, -0.34, -0.12));
  const fold = folds(o.seed);
  const W = l.width / 2;
  const place = (s: number, m: number, q: number, lip = false): { p: Vec3; light: number } => {
    const u = along(s);
    const side = Math.sign(q);
    const out = Math.max(0, Math.abs(q) - W);
    const v = clamp(q, -W, W);
    const c = beside(s);
    const bed = bedAt(u) + 0.022;
    const a = half(s);
    const g = gauss(Math.max(0, Math.abs(v - c) - a * 0.82) / (a * 0.34 + 0.06)) * o.w;
    // Out from under the cloth comes the leg that is held up.
    const thigh = raised && s < 0.12 ? (l.hips[1] + 0.07 + Math.min(0.24, Math.max(0, u)) * lift - bed) * gauss(Math.max(0, u - 0.2) / 0.1) * ramp(s, 0.12, 0) * gauss(Math.max(0, Math.abs(v - dot(raised, l.V)) - 0.05) / 0.075) * o.w : 0;
    const f = fold(m, q);
    const deep = 0.006 + 0.012 * (1 - Math.abs(2 * g - 1)) + 0.012 * o.moving;
    // A blanket pushed down to the feet lies there in a heap.
    const heap = 0.09 * ramp(-o.edge, 0.42, 0.6) * Math.sin(Math.PI * clamp(m / Math.max(0.1, o.edge + l.footEnd), 0, 1));
    const round = Math.min(out, 0.035);
    const y = Math.max(lerp(bed, Math.max(bed, high(s)), g), bed + thigh) + f * deep + heap * (1 + 0.5 * f) + (m < BAND ? 0.012 : 0) - 0.03 * o.w * (1 - ramp(m, 0, 0.14)) - (lip ? 0.02 : 0) - out + round * 0.35;
    const sway = out > 0 ? side * (round * 0.6 + 0.012 + 0.016 * Math.sin(m * 24 + o.seed) * Math.min(1, out / 0.1)) : 0;
    const p = add(add([l.hips[0], 0, l.hips[2]], mul(l.D, u)), add(mul(l.V, v + sway), [0, y, 0]));
    return { p, light: clamp(0.93 + 0.13 * f, 0.74, 1.06) };
  };
  const full = W + l.hang;
  const start = -(l.footEnd - 0.01);
  const sheet = build(Math.max(o.edge, start + 0.14), start, o.color ?? l.color, (s, m, k, first) => place(s, m, k * full, first), (s) => { const p = add(l.hips, add(mul(l.D, along(s)), mul(l.V, beside(s)))); return [p[0], bedAt(along(s)), p[2]]; });
  return Object.assign(sheet, { at: (s: number, v: number) => place(s, o.edge - s, v).p });
}

/** The blanket over somebody who sits: over the lap and the shins, up the front of the body. */
export function lapSheet(pose: Pick<Pose, 'build' | 'hips' | 'torsoTop' | 'legL' | 'legR' | 'footL' | 'footR' | 'torsoYaw' | 'headCenter' | 'yaw'>, o: { edge: number; moving: number; seed: number; color: string }): Sheet & { at: (s: number, v: number) => Vec3 } {
  const b = pose.build;
  const mid = (a: Vec3, c: Vec3) => lerp3(a, c, 0.5);
  const F = forwardOf(pose.yaw);
  const V = mul(rightOf(pose.yaw), 1);
  const knee = add(mid(pose.legL.mid, pose.legR.mid), mul(F, 0.03));
  const foot = mid(pose.legL.end, pose.legR.end);
  const [thigh, shin] = [dist(pose.hips, knee), Math.max(0.1, dist(knee, foot))];
  const long = dist(pose.hips, pose.torsoTop);
  const y = norm(sub(pose.torsoTop, pose.hips));
  const front = tip(y, forwardOf(pose.torsoYaw));
  const s0 = long + b.head * 0.84;
  const R = headR(b) * 1.1;
  const fold = folds(o.seed);
  const smooth = (s: number, at: number) => ramp(s, at - 0.13, at + 0.13);
  const core = (s: number): Vec3 => (s > long ? lerp3(pose.torsoTop, pose.headCenter, clamp((s - long) / (s0 - long), 0, 3)) : s > 0 ? add(pose.hips, mul(y, s)) : -s < thigh ? lerp3(pose.hips, knee, -s / thigh) : lerp3(knee, foot, clamp((-s - thigh) / shin, 0, 1)));
  // How far the cloth stands off the middle of the body, to the front and to the sides. It spans the neck and closes over the head.
  const ballAt = (s: number) => (Math.abs(s - s0) < R && s < o.edge + 0.03 ? Math.sqrt(R * R - (s - s0) ** 2) : 0);
  const [lo, grid, n] = [-1, 0.03, 80];
  const spread = (raw: (s: number) => number) => {
    const h = Array.from({ length: n }, (_, i) => raw(lo + i * grid));
    for (let i = n - 2; i >= 0; i--) if (lo + i * grid < s0) h[i] = Math.max(h[i], h[i + 1] - 1.1 * grid);
    return (s: number) => { const x = clamp((s - lo) / grid, 0, n - 1.001); const i = Math.floor(x); return lerp(h[i], h[i + 1], x - i); };
  };
  const top = (s: number, body: number) => (s > s0 && o.edge > s0 ? Math.max(0.02, ballAt(s)) : Math.max(body, ballAt(s)));
  const deepAt = spread((s) => top(s, lerp(lerp(b.depth * 1.12 + 0.065, 0.085, 1 - smooth(s, 0.06)), 0.07, 1 - smooth(s, -thigh))));
  const wideAt = spread((s) => top(s, lerp(b.waist + 0.055, 0.21, 1 - smooth(s, 0.06))));
  const place = (s: number, m: number, k: number, lip = false): { p: Vec3; light: number } => {
    const lap = 1 - smooth(s, 0.06);
    const down = 1 - smooth(s, -thigh);
    const face = norm(lerp3(lerp3(front, UP, lap), F, down));
    // Round over the belly, where the body bends.
    const deep = deepAt(s) + 0.015 + 0.06 * gauss((s - 0.05) / 0.16) + 0.1 * gauss((s + 0.12) / 0.12);
    const wide = wideAt(s) + 0.01;
    const Q = k * (wide + lerp(0.14, 0.24, lap));
    const f = fold(m, Q);
    const a = Math.min(1, Math.abs(Q) / wide);
    const over = Math.max(0, Math.abs(Q) - wide);
    const c = core(s);
    // Over the knees the cloth turns outward in a round bend.
    const bend = 0.05 * Math.sin(Math.PI * smooth(s, -thigh));
    const p = add(add(c, mul(V, Math.sign(Q) * (Math.min(Math.abs(Q), wide) + 0.012 * Math.sin(m * 24) * Math.min(1, over * 10)))), add(mul(face, deep * Math.sqrt(1 - 0.72 * a * a) - over + f * (0.008 + 0.01 * o.moving) + (m < BAND ? 0.01 : 0) - (lip ? 0.03 : 0)), mul(F, bend)));
    return { p, light: clamp(0.93 + 0.13 * f, 0.74, 1.06) };
  };
  const start = -(thigh + shin * 0.82);
  const sheet = build(Math.max(o.edge, start + 0.2), start, o.color, place, core);
  return Object.assign(sheet, { at: (s: number, v: number) => place(s, o.edge - s, v / (b.waist + 0.15)).p });
}
