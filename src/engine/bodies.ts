/**
 * What a body fills: people and animals as a few simple solid pieces that follow the pose. Legs, trunk with its clothes and head of a person;
 * trunk, neck, head and legs of an animal. For whoever has to know whether two bodies touch: a check, ways that go
 * round somebody (company.ts) and a bump that really meets (bump.ts). Pure numbers, metres of the world.
 */
import type { Actor, Pose } from './actor.ts';
import type { Creature } from './animals/creature.ts';
import { add, clamp, dot, lerp, lerp3, mul, norm, rightOf, sub, type Vec3 } from './math.ts';
import { hemRadius, legRadius } from './seat.ts';
import { partSculpt, wornParts } from './shape.ts';

export type BodyPart = 'legs' | 'clothes' | 'trunk' | 'head' | 'neck';
/** A piece between two points with a radius at each end. `side` and `thin`: across it is as wide as said, along the look only `thin` of that. */
export interface Piece { part: BodyPart; a: Vec3; b: Vec3; ra: number; rb: number; side?: Vec3; thin?: number }
export type Being = Actor | Creature;
export const isBeast = (x: Being): x is Creature => 'bite' in x;

interface Dress { leg: number; /** Radius of the hem and how far it hangs below the hips; 0 without a skirt. */ hem: number; falls: number }
const dresses = new WeakMap<Actor, Dress>();
/** Legs with trousers, and a skirt as wide and as long as it is drawn. */
function dressOf(a: Actor): Dress {
  let d = dresses.get(a);
  if (d) return d;
  let falls = 0;
  for (const w of wornParts(a.look, a.build)) {
    const s = w.on === 'body' ? (partSculpt(w, a.build) as unknown as { pieces: { hang?: boolean; v0: number; v1: number }[]; pos: number[] } | null) : null;
    // The end of a scarf hangs too, but it is no skirt: that goes all the way round.
    if (s) s.pieces.forEach((p) => { if (!p.hang) return; let [x0, x1] = [0, 0]; for (let i = p.v0; i < p.v1; i++) { x0 = Math.min(x0, s.pos[i * 3]); x1 = Math.max(x1, s.pos[i * 3]); } if (Math.min(-x0, x1) > a.build.waist * 0.5) for (let i = p.v0; i < p.v1; i++) falls = Math.max(falls, -s.pos[i * 3 + 1]); });
  }
  const hem = falls > 0.12 ? hemRadius(a.look, a.build) : 0;
  dresses.set(a, (d = { leg: legRadius(a.look, a.build), hem, falls: Math.min(falls, a.build.hip * 0.97) }));
  return d;
}
function person(a: Actor, p: Pose): Piece[] {
  const d = dressOf(a);
  const b = p.build;
  const side = rightOf(p.torsoYaw);
  // As thick as the figure is built: `depth` is that of a waist of 16.5 cm.
  const thin = clamp(b.depth / 0.165, 0.4, 1.25);
  const out: Piece[] = [
    { part: 'trunk', a: p.hips, b: lerp3(p.hips, p.torsoTop, 0.92), ra: b.waist, rb: b.chest, side, thin },
    { part: 'head', a: p.headCenter, b: p.headCenter, ra: b.head * 0.94, rb: b.head * 0.94 },
  ];
  for (const [l, foot] of [[p.legL, p.footL], [p.legR, p.footR]] as const) out.push({ part: 'legs', a: l.a, b: l.mid, ra: d.leg, rb: d.leg }, { part: 'legs', a: l.mid, b: l.end, ra: d.leg, rb: d.leg }, { part: 'legs', a: foot.ankle, b: foot.toe, ra: 0.03, rb: 0.03 });
  if (d.hem) {
    const feet = lerp3(p.legL.end, p.legR.end, 0.5);
    const k = clamp(d.falls / Math.max(0.1, p.hips[1] - feet[1]), 0, 1);
    out.push({ part: 'clothes', a: p.hips, b: lerp3(p.hips, feet, k), ra: b.waist, rb: Math.max(b.waist, d.hem * 0.92), side, thin: 0.85 });
  }
  return out;
}
function beast(c: Creature, f: number): Piece[] {
  const p = c.pose(f);
  const ring = (s: { at: Vec3; y: Vec3; up: number; down: number }): Vec3 => add(s.at, mul(s.y, (s.up - s.down) / 2));
  const size = (s: { half: number; up: number; down: number }) => (s.half + (s.up + s.down) / 2) / 2;
  const out: Piece[] = [];
  const line = (part: BodyPart, l: { at: Vec3; y: Vec3; half: number; up: number; down: number }[], at: number[]) => at.slice(1).forEach((q, i) => { const [u, v] = [l[Math.round(at[i] * (l.length - 1))], l[Math.round(q * (l.length - 1))]]; out.push({ part, a: ring(u), b: ring(v), ra: size(u), rb: size(v) }); });
  line('trunk', p.trunk, [0.12, 0.5, 0.88]);
  line('neck', p.neck, [0.2, 1]);
  const long = p.build.head.length * p.size;
  const wide = Math.max(...p.build.head.rings.map((r) => (r[2] + (r[3] + r[4]) / 2) / 2)) * p.size;
  out.push({ part: 'head', a: add(p.head.at, mul(p.head.z, long * 0.12)), b: add(p.head.at, mul(p.head.z, long * 0.85)), ra: wide, rb: wide * 0.5 });
  const [fore, hind] = [p.build.foreThick, p.build.hindThick];
  for (const l of p.legs) { const t = (l.name[1] === 'F' ? fore : hind)[2] * p.size; for (let i = 1; i < l.joints.length; i++) out.push({ part: 'legs', a: l.joints[i - 1], b: l.joints[i], ra: t, rb: t }); }
  return out;
}
/** The solid pieces of a person or an animal on a frame. `pose`: that of a person, when somebody has worked it out already. */
export const piecesOf = (x: Being, f: number, pose?: Pose): Piece[] => (isBeast(x) ? beast(x, f) : person(x, pose ?? x.pose(f)));

/** How far a piece reaches from its line in a direction. */
function reach(p: Piece, k: number, d: Vec3): number {
  const r = lerp(p.ra, p.rb, k);
  if (!p.side) return r;
  const s = dot(d, p.side);
  const t = Math.max(0, 1 - s * s);
  return r / Math.sqrt(s * s + t / (p.thin! * p.thin!));
}
/** Where two lines come nearest: how far along each, 0 to 1. */
function nearest(p: Piece, q: Piece): [number, number] {
  const [u, v, w] = [sub(p.b, p.a), sub(q.b, q.a), sub(p.a, q.a)];
  const [a, b, c, d, e] = [dot(u, u), dot(u, v), dot(v, v), dot(u, w), dot(v, w)];
  const n = a * c - b * b;
  let s = a < 1e-9 ? 0 : n > 1e-9 ? clamp((b * e - c * d) / n, 0, 1) : 0.5;
  const t = c < 1e-9 ? 0 : clamp((b * s + e) / c, 0, 1);
  if (a >= 1e-9) s = clamp((b * t - d) / a, 0, 1);
  return [s, t];
}
export interface Meeting { /** Metres one is inside the other. Less than 0: the room between them. */ deep: number; at: Vec3; /** From the first to the second. */ way: Vec3; parts: [BodyPart, BodyPart]; /** Radius of the thinner one there. */ small: number }
/** The place where two bodies are deepest in each other, or nearest to it. */
export function meeting(a: readonly Piece[], b: readonly Piece[]): Meeting {
  let best: Meeting = { deep: -Infinity, at: [0, 0, 0], way: [1, 0, 0], parts: ['trunk', 'trunk'], small: 0 };
  for (const p of a) for (const q of b) {
    const [s, t] = nearest(p, q);
    const [x, y] = [lerp3(p.a, p.b, s), lerp3(q.a, q.b, t)];
    const d = sub(y, x);
    const l = Math.hypot(...d);
    const way: Vec3 = l > 1e-5 ? mul(d, 1 / l) : norm([p.b[2] - p.a[2] || 1, 0, p.a[0] - p.b[0]]);
    const [ra, rb] = [reach(p, s, way), reach(q, t, way)];
    const deep = ra + rb - l;
    if (deep > best.deep) best = { deep, at: lerp3(x, y, clamp((ra + l - rb) / 2 / Math.max(1e-5, l), 0, 1)), way, parts: [p.part, q.part], small: Math.min(ra, rb) };
  }
  return best;
}
/** How far somebody reaches to the side and to the front from the middle, on the ground, standing or going: for keeping clear of each other. */
export function widthOf(x: Being): { wide: number; long: number; /** Radius of one leg with what is worn, and of a skirt at its hem: 0 without one. */ leg: number; hem: number } {
  if (isBeast(x)) {
    const b = x.look.build;
    return { wide: Math.max(...b.trunk.map((r) => r[2]), b.track[0]) * x.size, long: (b.length * 0.5 + b.neck.at[0] + b.neck.length * 0.7 + b.head.length * 0.8) * x.size, leg: b.foreThick[2] * x.size, hem: 0 };
  }
  const d = dressOf(x);
  const wide = Math.max(x.build.waist + (x.build.belly ?? 0), d.hem * 0.92, x.build.chest + 0.03);
  return { wide, long: Math.max((x.build.depth * x.build.waist) / 0.165 + (x.build.belly ?? 0), d.hem * 0.8), leg: d.leg, hem: d.hem };
}
