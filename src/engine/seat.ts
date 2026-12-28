/**
 * Sitting on something solid. A seat is a block: its top, and the line where it ends in front. The hips rest on the top, the
 * thighs lie on it as far as the edge, the knees are in front of it and the shins go down before it. Only geometry, for one
 * frame at a time: `actor.sit()` uses it, and the edge of a bed.
 */
import { LEG, limbPath, trouserRadius } from './bands.ts';
import type { Build, FootPose, LimbPose } from './actor.ts';
import type { Look } from './draw.ts';
import { add, clamp, dot, lerp3, mul, norm, sub, twoBone, type Vec3 } from './math.ts';
import type { Lying } from './rest.ts';
import { partSculpt, wornParts } from './shape.ts';
import { dressedArt } from './wear.ts';

/** `n` points out of the seat to where the knees go, `edge` is where it ends along `n`, `top` its height. World metres. */
export interface Block { n: Vec3; edge: number; top: number }
/** What a set knows about a seat: metres from the hips to its front edge, and the direction it faces. */
export interface SeatFront { front: number; facing: number }

/** A leg may get this much longer than it is before the foot leaves the floor. */
const REACH = 1.1;
/** The most the hips slide forward on a seat that is too high, and what stays under them. */
const SLIDE = 0.18;
const KEEP = 0.07;

const radii = new WeakMap<object, number>();
/** Half the thickness of a leg with what is worn on it: trousers, or the cloth of a skirt or a long coat. */
export function legRadius(look: Look, b: Build): number {
  let r = radii.get(look);
  if (r === undefined) {
    const art = dressedArt(look);
    const legs = trouserRadius(art);
    r = Math.max(LEG * (art.limb ?? 1), legs) + 0.005;
    if (look.hair && wornParts(look, b).some((w) => partSculpt(w, b)?.hangs)) r = Math.max(r, 0.038, legs + 0.014);
    radii.set(look, r);
  }
  return r;
}
const hems = new WeakMap<object, number>();
/** Half the width of the body where it is widest. */
export const girth = (b: Build): number => b.waist + (b.belly ?? 0) * 0.8;
/** How far a skirt, dress or coat stands out from the middle at its hem, in metres. Without one: the waist. */
export function hemRadius(look: Look, b: Build): number {
  let r = hems.get(look);
  if (r === undefined) hems.set(look, (r = Math.max(girth(b), ...wornParts(look, b).filter((w) => w.on === 'body').map((w) => partSculpt(w, b)?.extent().skirt ?? 0))));
  return r;
}
/** How far the cloth stands out from the middle at the height of a hand that hangs, in metres. */
export const clothBeside = (look: Look, b: Build): number => girth(b) + (hemRadius(look, b) - girth(b)) * 0.2;
/** How far the hip joint is above a seat: under it is the thigh, and the round end of the body, which goes lower when it leans. */
export const hipAbove = (r: number, b: Build, lean = 0, sway = 0): number => Math.max(r + 0.004, 0.038 + 0.075 * Math.min(1, Math.hypot(Math.sin(lean), Math.sin(sway))) * (b.waist / 0.165));
/** Room for a heel in front of the edge. */
export const heelRoom = (r: number): number => r + 0.02;

/** Distance of a point from the block, below zero inside. */
export function fromBlock(k: Block, p: Vec3): number {
  const [a, b] = [dot(k.n, p) - k.edge, p[1] - k.top];
  return a > 0 || b > 0 ? Math.hypot(Math.max(a, 0), Math.max(b, 0)) : Math.max(a, b);
}
/** How much hips, or a hand beside them, have to rise so that they are `need` metres from the top, and from the edge on their way past it. */
export function hipsOut(k: Block, hips: Vec3, need: number): number {
  const off = Math.max(0, dot(k.n, hips) - k.edge);
  return off < need ? Math.max(0, k.top + Math.sqrt(need * need - off * off) - hips[1]) : 0;
}
/** The side of a bed on which somebody gets in. */
export const edgeOf = (on: Lying): Block => ({ n: on.V, edge: dot(on.V, on.hips) + on.width / 2, top: on.top });
/** The shortest way of a leg from the hip over the edge to the ankle: where it bends, and both parts. */
function over(k: Block, hip: Vec3, ankle: Vec3, r: number): { pivot: Vec3; first: number; second: number } {
  const [h, e] = [dot(k.n, hip), dot(k.n, ankle)];
  const [a, y] = [k.edge + r, k.top + r];
  const u = clamp((a - h) / Math.max(1e-4, e - h), 0, 1);
  if (h >= a || e <= a || hip[1] + (ankle[1] - hip[1]) * u >= y) return { pivot: hip, first: 0, second: Math.hypot(...sub(ankle, hip)) };
  const on = lerp3(hip, ankle, u);
  // On the way up to a high seat the hips are still below its top: nothing lies over the edge yet.
  const pivot = lerp3(hip, [on[0], y, on[2]], clamp((hip[1] - k.top) / r, 0, 1));
  return { pivot, first: Math.hypot(...sub(pivot, hip)), second: Math.hypot(...sub(ankle, pivot)) };
}
/** How much further the hips slide to the front so that a foot reaches the floor, when they have come `done` metres. */
export function slideFor(k: Block, hip: Vec3, ankle: Vec3, r: number, leg: number, done = 0): number {
  const way = over(k, hip, ankle, r);
  return clamp(way.first + way.second - leg * 2 * REACH, 0, clamp(k.edge - dot(k.n, hip) - KEEP, 0, SLIDE - done));
}
/** The foot of somebody who sits: in front of the edge, and hanging where the leg is too short for the floor. `w` 0 to 1: how far they sit. */
export function seatedFoot(k: Block, hip: Vec3, foot: FootPose, r: number, leg: number, w: number): FootPose {
  const inside = Math.max(0, k.edge + heelRoom(r) - dot(k.n, foot.ankle));
  // A small step, not a slide.
  const step = add(mul(k.n, inside * w), [0, Math.min(0.04, inside) * Math.sin(Math.PI * w), 0]);
  let ankle = add(foot.ankle, step);
  const way = over(k, hip, ankle, r);
  const long = Math.max(0.05, leg * 2 * REACH - way.first);
  let droop = 0;
  if (way.second > long) {
    const to = add(way.pivot, mul(sub(ankle, way.pivot), long / way.second));
    droop = 0.35 * clamp((to[1] - ankle[1]) / 0.05, 0, 1);
    ankle = to;
  }
  if (!droop && inside * w < 1e-4) return foot;
  const along = sub(foot.toe, foot.ankle);
  const size = Math.hypot(...along);
  const toe = add(ankle, mul(norm(add(along, [0, -size * droop, 0])), size));
  return { ...foot, ankle, toe, planted: foot.planted && !droop && (w >= 1 || inside < 1e-4) };
}
/** Up and out over the edge. */
const outward = (k: Block): Vec3 => norm(add(mul(k.n, 0.55), [0, 0.8, 0]));
/** A foot on its way up onto a bed goes round the edge. */
export function footRound(k: Block, foot: FootPose, r: number): FootPose {
  const out = outward(k);
  const by = Math.max(0, Math.min((k.edge + r - dot(k.n, foot.ankle)) / dot(k.n, out), (k.top + r - foot.ankle[1]) / out[1]));
  return by ? { ...foot, ankle: add(foot.ankle, mul(out, by)), toe: add(foot.toe, mul(out, by)) } : foot;
}
/** The leg of somebody who sits: the usual bend, and the knee as much further up and out as the edge of the seat asks for. */
export function seatedLeg(k: Block, hip: Vec3, ankle: Vec3, pole: Vec3, r: number, leg: number, hold = 1): LimbPose {
  const ik = twoBone(hip, ankle, leg, leg, pole, 1.2);
  const out = outward(k);
  const bent = (s: number): LimbPose => ({ a: hip, mid: add(ik.mid, mul(out, s)), end: ik.end });
  // Somebody whose foot stands in the seat, before and after sitting, gets out of it gradually.
  const room = Math.min(r, fromBlock(k, ankle), fromBlock(k, hip)) - 0.0005;
  const w = hold * clamp(room / r / 0.7, 0, 1);
  const clear = (s: number) => limbPath(bent(s), 20).every((p) => fromBlock(k, p) >= room);
  if (w <= 0 || clear(0)) return bent(0);
  let [lo, hi] = [0, leg];
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (clear(m)) hi = m; else lo = m; }
  return bent(hi * w);
}
